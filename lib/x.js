// X: someone replies under a post that links a game, tags our account and says "recreate" plus what to change.
// The account signs in once at /x/connect (OAuth 2.0 with PKCE). Its tokens live in the database, never in logs or on the site.
import crypto from 'node:crypto';
import { q, one } from './db.js';

const API = (process.env.X_API_BASE || 'https://api.x.com') + '/2';
const CLIENT = { id: (process.env.X_CLIENT_ID || '').trim(), secret: (process.env.X_CLIENT_SECRET || '').trim() };
export const X_HANDLE = (process.env.X_HANDLE || 'GGame_Studio').replace(/^@/, '');
const POLL_MS = Math.max(process.env.X_API_BASE ? .3 : 20, +(process.env.X_POLL_SECONDS || 45)) * 1000;
export const xReady = !!CLIENT.id && process.env.X_LISTEN !== '0';
export const xState = { handle: null, problem: null, connected: false };

const get = async k => { const r = await one('select v from kv where k=$1', k); try { return r ? JSON.parse(r.v) : null; } catch { return null; } };
const set = (k, v) => q('insert into kv(k,v) values($1,$2) on conflict (k) do update set v=$2', k, JSON.stringify(v));

let auth = null, me = null, resumeAt = 0, refreshing = null;
async function keep(t) { auth = { client: CLIENT.id, access: t.access_token, refresh: t.refresh_token || auth?.refresh, until: Date.now() + (+t.expires_in || 7200) * 1000 }; await set('x-auth', auth); xState.connected = true; }
async function token(form) {
  const headers = { 'content-type': 'application/x-www-form-urlencoded' }; if (CLIENT.secret) headers.authorization = 'Basic ' + Buffer.from(`${encodeURIComponent(CLIENT.id)}:${encodeURIComponent(CLIENT.secret)}`).toString('base64');
  const res = await fetch(API + '/oauth2/token', { method: 'POST', headers, body: new URLSearchParams({ client_id: CLIENT.id, ...form }), signal: AbortSignal.timeout(20_000) }), j = await res.json().catch(() => ({}));
  if (res.ok && j.access_token) return j;
  throw Object.assign(new Error(`X would not sign in (${res.status}): ${j.error_description || j.error || j.detail || 'no reason given'}`.slice(0, 220)), { status: res.status, expired: j.error === 'invalid_grant' || j.error === 'invalid_request' });
}
// each refresh token works once, so the new one is saved before it is needed
const refresh = () => (refreshing ||= (async () => { try { await keep(await token({ grant_type: 'refresh_token', refresh_token: auth.refresh })); } catch (e) { if (!e.expired) throw e; auth = null; xState.connected = false; await q(`delete from kv where k='x-auth'`); throw new Error('The X sign-in has run out. Open /x/connect and connect the account again.'); } finally { refreshing = null; } })());

const pending = new Map();
export function beginConnect(redirect) {
  for (const [k, v] of pending) if (Date.now() - v.at > 600_000) pending.delete(k);
  const state = crypto.randomBytes(24).toString('base64url'), verifier = crypto.randomBytes(48).toString('base64url'); pending.set(state, { verifier, redirect, at: Date.now() });
  return `https://x.com/i/oauth2/authorize?${new URLSearchParams({ response_type: 'code', client_id: CLIENT.id, redirect_uri: redirect, scope: 'tweet.read tweet.write users.read offline.access', state, code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' })}`;
}
// Only the site's own account may be connected: a sign-in by anyone else is thrown away.
export async function finishConnect(state, code) {
  const p = pending.get(state); pending.delete(state); if (!p || Date.now() - p.at > 600_000) throw new Error('That sign-in took too long. Start again.');
  const was = auth, t = await token({ grant_type: 'authorization_code', code, redirect_uri: p.redirect, code_verifier: p.verifier });
  auth = { client: CLIENT.id, access: t.access_token, refresh: t.refresh_token, until: Date.now() + (+t.expires_in || 7200) * 1000 }; me = null;
  let who; try { who = (await call('GET', '/users/me')).data; } catch (e) { auth = was; throw e; }
  if (who.username.toLowerCase() !== X_HANDLE.toLowerCase()) { auth = was; throw new Error(`That is @${who.username}. Only @${X_HANDLE} can be connected here.`); }
  await keep(t); me = { id: who.id, username: who.username }; xState.handle = who.username; xState.problem = null; resumeAt = 0;
  await set('x-since', fromNow()); // tags from before it was connected are not requests
  return who.username;
}
const fromNow = () => String((BigInt(Date.now()) - 1288834974657n) << 22n);

async function call(method, path, params = {}, body = null, again = true) {
  if (!auth) throw new Error('No X account is connected.'); if (Date.now() > auth.until - 300_000 && auth.refresh) await refresh();
  const qs = new URLSearchParams(params).toString(), res = await fetch(API + path + (qs ? '?' + qs : ''), { method, headers: { authorization: `Bearer ${auth.access}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000) });
  const j = await res.json().catch(() => ({})); if (res.ok) return j;
  if (res.status === 401 && again && auth.refresh) { await refresh(); return call(method, path, params, body, false); }
  if (res.status === 429) resumeAt = Math.min(Date.now() + 16 * 60_000, Math.max(Date.now() + 60_000, +(res.headers.get('x-rate-limit-reset') || 0) * 1000));
  throw Object.assign(new Error(`X answered ${res.status}: ${j.detail || j.title || 'request refused'}`.slice(0, 220)), { status: res.status });
}

// ---- reading a tag ----
const textOf = p => p?.note_tweet?.text || p?.text || '';
const linksOf = p => [...(p?.entities?.urls || []).map(u => u.unwound_url || u.expanded_url || ''), ...(textOf(p).match(/https?:\/\/\S+/g) || [])];
// the game a post links to: its page on this site, or the same page as a playable post
export const gameIn = (p, site) => { const host = new URL(site).host.replace(/^www\./, ''); for (const u of linksOf(p)) { try { const a = new URL(u), m = /^\/(?:coin|game|embed)\/([0-9a-f]{12})\b/.exec(a.pathname); if (m && a.host.replace(/^www\./, '') === host) return m[1]; } catch {} } return null; };
const WORD = /\b(recreate|re-create|remake|remix|rebuild|redo)\b/i;
// What the person wants changed: their own words, without the tags, links and the word that asked for it.
export function askOf(text) {
  const plain = String(text || '').replace(/^(?:\s*@\w+)+/, '').replace(/@\w+/g, '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim(); if (!WORD.test(plain)) return null;
  return plain.replace(WORD, '').replace(/^(?:hey|hi|yo|ok|pls|please|can you|could you|now|and|this|that|it|game|the game|but|with|[\s,:;.!?-])+/i, '').replace(/^(?:this|that|it)(?: game| one)?\b[\s,:;.!?-]*(?:but|with|and)?[\s,:;.!?-]*/i, '').trim().slice(0, 240);
}
// A post that tags us: null unless its author typed the tag themselves and asked to recreate a game that is linked in it or in the post above it.
export function readTag(post, parent, meNow, site) {
  if (post.author_id === meNow.id) return null;
  const text = textOf(post), ours = new RegExp(`@${meNow.username}\\b`, 'i'), lead = (text.match(/^(?:\s*@\w+)+/) || [''])[0], words = text.slice(lead.length);
  // X copies earlier tags into the start of every reply, so one copy there may not have been typed by this person
  const inherited = !!parent && (parent.author_id === meNow.id || ours.test(textOf(parent))), named = ours.test(words) || (lead.match(new RegExp(ours.source, 'gi')) || []).length > 1;
  const ask = askOf(text); if (ask === null) return null;
  const game = gameIn(post, site) || gameIn(parent, site); return game ? { game, ask } : { game: null, ask };
}

// The post someone replied under, with its pictures, for a recreation that starts from a post instead of one of our games.
export async function postOf(id, known) {
  try { const r = await call('GET', `/tweets/${id}`, { 'tweet.fields': 'author_id,text,note_tweet,attachments', expansions: 'attachments.media_keys,author_id', 'media.fields': 'type,url,preview_image_url', 'user.fields': 'username' }), inc = r.includes || {};
    return { id: String(id), text: textOf(r.data).replace(/https?:\/\/t\.co\/\S+/g, '').trim().slice(0, 1200), by: inc.users?.[0]?.username || null, pics: (inc.media || []).map(m => m.url || m.preview_image_url).filter(Boolean).slice(0, 3) }; }
  catch { return known ? { id: String(id), text: textOf(known).slice(0, 1200), by: null, pics: [] } : null; }
}

// Many posts at once, with their makers and clips. Says which ones no longer exist, so they can be taken off the site.
export async function postsWithMedia(ids) {
  if (!auth) auth = await get('x-auth'); if (auth && auth.client !== CLIENT.id) auth = null; if (!auth) throw new Error('X is not connected yet.');
  const posts = new Map(), users = new Map(), media = new Map(), missing = new Set(); for (let i = 0; i < ids.length; i += 50) { const some = ids.slice(i, i + 50), r = await call('GET', '/tweets', { ids: some.join(','), 'tweet.fields': 'author_id,text,note_tweet,attachments,conversation_id,referenced_tweets', expansions: 'attachments.media_keys,author_id', 'media.fields': 'type,url,preview_image_url,variants', 'user.fields': 'username,name,profile_image_url' }); for (const p of r.data || []) posts.set(p.id, p); for (const u of r.includes?.users || []) users.set(u.id, u); for (const m of r.includes?.media || []) media.set(m.media_key, m); for (const e of r.errors || []) { const id = String(e.resource_id || e.value || ''); if (some.includes(id) && !posts.has(id)) missing.add(id); } }
  return { posts, users, media, missing };
}

// ---- answering: replies wait in the database until X has taken them ----
export async function queueReply(to, text) { const box = (await get('x-outbox')) || []; box.push({ to, text: String(text).slice(0, 275), tries: 0 }); await set('x-outbox', box.slice(-60)); }
async function sendReplies() {
  const box = (await get('x-outbox')) || [];
  while (box.length && Date.now() >= resumeAt) {
    const r = box[0];
    try { await call('POST', '/tweets', {}, { text: r.text, reply: { in_reply_to_tweet_id: r.to } }); }
    catch (e) { r.tries++; console.error('[x] reply failed:', e.message); if ((!e.status || e.status === 429 || e.status >= 500) && r.tries < 20) { await set('x-outbox', box); return; } }
    box.shift(); await set('x-outbox', box);
  }
}

// ---- listening ----
let names = 'tweet'; // X is renaming its fields from tweet to post; follow whichever it accepts
const fields = more => ({ ...more, [`${names}.fields`]: 'author_id,created_at,entities,note_tweet,text,' + (names === 'tweet' ? 'referenced_tweets' : 'referenced_posts'), expansions: names === 'tweet' ? 'author_id,referenced_tweets.id' : 'author_id,referenced_posts', 'user.fields': 'username' });
export async function startListener(onTag, site, isLeader = async () => true) {
  if (!xReady) return;
  auth = await get('x-auth'); if (auth && auth.client !== CLIENT.id) auth = null; xState.connected = !!auth;
  const newer = (a, b) => (BigInt(a) > BigInt(b) ? a : b);
  const look = async () => {
    if (!me) { const d = (await call('GET', '/users/me')).data; me = { id: d.id, username: d.username }; xState.handle = d.username; console.log(`[x] listening for tags of @${d.username}`); }
    let since = (await get('x-since')) || fromNow(); const posts = [], parents = new Map(), users = new Map(); let page = null;
    for (let i = 0; i < 4; i++) {
      const ask = () => call('GET', `/users/${me.id}/mentions`, fields({ max_results: '50', since_id: since, ...(page ? { pagination_token: page } : {}) }));
      let r; try { r = await ask(); } catch (e) { if (e.status !== 400) throw e; names = names === 'tweet' ? 'post' : 'tweet'; r = await ask(); }
      const inc = r.includes || {}; for (const p of inc.tweets || inc.posts || []) parents.set(p.id, p); for (const u of inc.users || []) users.set(u.id, u.username); posts.push(...(r.data || [])); page = r.meta?.next_token; if (!page) break;
    }
    posts.sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
    for (const post of posts) {
      const ref = (post.referenced_tweets || post.referenced_posts || []).find(x => x.type === 'replied_to' || x.type === 'quoted'), parent = ref ? parents.get(ref.id) || null : null;
      const tag = readTag(post, parent, me, site);
      if (tag && Date.now() - Date.parse(post.created_at || new Date()) < 24 * 3600_000) { try { await onTag({ ...tag, post: !tag.game && ref && ref.id !== post.id ? await postOf(ref.id, parent) : null, tweet: post.id, author: post.author_id, handle: users.get(post.author_id) || null }); } catch (e) { console.error('[x] tag dropped:', e.message); } }
      since = newer(post.id, since); await set('x-since', since);
    }
  };
  const tick = async () => {
    try { if (auth && Date.now() >= resumeAt && await isLeader()) { await look(); await sendReplies(); xState.problem = null; } }
    catch (e) { if (xState.problem !== e.message) console.error('[x]', e.message); xState.problem = e.message; }
    setTimeout(tick, xState.problem ? Math.max(POLL_MS, process.env.X_API_BASE ? 0 : 60_000) : POLL_MS).unref();
  };
  tick();
}
