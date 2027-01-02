import { Readable } from 'node:stream';
import http from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHmac, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import path from 'node:path';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import { q, one, dropLead } from './lib/db.js';
import { composeGame } from './lib/compose.js';
import { liveOf, liveEmpty, tidyLive } from './lib/live.js';
import { prepOf, prepList, prepWallets, mayPrep, prepToken, trailerOf } from './lib/prep.js';
import { tidyMusic } from './lib/live.js';
// a prepared game can bring its own soundtrack; it goes into the coin's live layer at launch, checked like any other
const prepLive = p => { const music = p?.live?.music ? tidyMusic(p.live.music) : null; return music ? JSON.stringify({ items: {}, music, camera: { view: 'third', zoom: 1 }, levels: [] }) : null; };
import { ask, hasKey, current, claude, refreshModel } from './lib/grok.js';
import { screen, styleCheck } from './lib/prompts.js';
import { startAgents, watch, log, onRemixDone, drafts, LIMITS, chat, film, makeItem, makeMusic } from './lib/agent.js';
import { hasHiggs, checkKey } from './lib/higgs.js';
import { cardFor, warmCards } from './lib/card.js';
import { attachLobbies, lobbiesOf, onlineNow } from './lib/mp.js';
import { xReady, xState, X_HANDLE, beginConnect, finishConnect, startListener, queueReply } from './lib/x.js';
import { loadPics } from './lib/scout.js';
import { makeRemix, REMIX } from './lib/remix.js';
import { makeApi, makeRecover, previewOf, projectGame, projectCard, watchMake } from './lib/make.js';
import { PRICES } from './lib/credits.js';
import { mayBuild, mayPrompt } from './lib/gate.js';
import * as community from './lib/community.js';
import { artOf, artFile } from './lib/art.js';
import { hasVideo, CLIP_USD, viaGrok, VIDEO_MODEL } from './lib/video.js';
import { newWallet, launchTx, fundTx, sendLaunch, landed, solPrice, launchesLive, validKey, LAUNCH_SOL } from './lib/solana.js';

const PORT = +(process.env.PORT || 3000), SITE = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const SECRET = process.env.SESSION_SECRET || randomBytes(32).toString('hex'), ROOT = import.meta.dirname;
const WORLDS = ['mars', 'neon', 'reef', 'ice', 'orbit', 'meadow', 'custom'], RIDES = ['rover', 'car', 'ship', 'runner'];
const SAMPLES = JSON.parse(readFileSync(`${ROOT}/public/samples.json`, 'utf8'));
const MIME = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', json: 'application/json', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', woff2: 'font/woff2', mp4: 'video/mp4', glb: 'model/gltf-binary', webp: 'image/webp' };
const fail = (status, message) => Object.assign(new Error(message), { status });

// ---- sessions: sign a short message with the wallet, get a token ----
const mac = s => createHmac('sha256', SECRET).update(s).digest('base64url');
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const signIn = (wallet, at) => `Sign in to Grok Games Studios\nWallet: ${wallet}\nTime: ${at}\nThis does not send a transaction.`;
function who(req) { const [w, exp, m] = (req.headers.authorization || '').replace('Bearer ', '').split('.'); return m && +exp > Date.now() && same(m, mac(`${w}.${exp}`)) ? w : null; }
const must = req => who(req) || (() => { throw fail(401, 'Connect your wallet first.'); })();

// ---- rate limits, per wallet or per address ----
const hits = new Map(); setInterval(() => { for (const [k, v] of hits) if (v.until < Date.now()) hits.delete(k); }, 60_000).unref();
function limit(k, max, ms) { const h = hits.get(k); if (!h || h.until < Date.now()) return void hits.set(k, { n: 1, until: Date.now() + ms }); if (++h.n > max) throw fail(429, 'Slow down a second, then try again.'); }
const ip = req => req.headers['cf-connecting-ip'] || (req.headers['x-forwarded-for'] || '').split(',').at(-1).trim() || req.socket.remoteAddress;

const COLS = `c.id,c.mint,c.name,c.ticker,c.prompt,c.world,c.ride,c.creator,c.agent,c.status,c.version,c.spent_usd,c.fees_usd,c.balance_usd,c.plays,c.created,c.launch_sig,c.x,c.telegram,c.world_idea,c.cutscene_v,c.clip_v,c.cut_line,(c.prep is not null) cut_own,c.remix_of,c.remix_by,c.remix_ask,c.remix_src,(select s.name from coins s where s.id=c.remix_of) remix_name,c.hidden,(c.hidden and c.mint_secret is not null) draft,c.layout_v,(c.live is not null) has_live,(c.poster is not null) has_poster,(select count(*)::int from likes l where l.coin=c.id) likes,(select count(*)::int from requests r where r.coin=c.id) requests`;
const SHOWN = `c.status not in ('draft','sending','dropped')`;
// a game still in the Studio, before its coin exists: unlisted, and its coin address is still ours to sign with
const DRAFT = `(c.hidden and c.mint_secret is not null)`, isDraft = c => !!(c.hidden && c.mint_secret);
// the picture from the post a game was asked for under, fetched once from X's own picture host
const postPics = new Map();
const postPic = id => { if (!postPics.has(id)) { if (postPics.size > 60) postPics.delete(postPics.keys().next().value); postPics.set(id, (async () => { let urls = []; try { urls = JSON.parse((await one('select remix_src from coins where id=$1 and remix_by is not null', id))?.remix_src).pics || []; } catch {} const [d] = await loadPics(urls.slice(0, 1)); if (!d) { setTimeout(() => postPics.delete(id), 60_000).unref(); return null; } return { type: d.slice(5, d.indexOf(';')), buf: Buffer.from(d.split(',')[1], 'base64') }; })().catch(() => null)); } return postPics.get(id); };
const postOfCoin = c => { try { const p = JSON.parse(c.remix_src); return { by: p.by ? String(p.by).slice(0, 20) : null, text: String(p.text || '').slice(0, 280), id: /^\d{5,25}$/.test(p.id) ? p.id : null, pic: p.pics?.length ? `/postpic/${c.id}` : null }; } catch { return null; } };
const shape = c => ({ ...c, remix_src: undefined, remix_post: c.remix_src ? postOfCoin(c) : null, mint: c.hidden ? null : c.mint, launch_sig: c.hidden ? null : c.launch_sig, prelaunch: !!c.hidden && !c.remix_by, ...(c.remix_by ? { ticker: undefined, agent: undefined, creator: undefined } : {}), hidden: undefined, image: `/img/${c.id}.jpg`, poster: c.has_poster ? `/poster/${c.id}-${c.version}.jpg` : null, clip: c.clip_v ? `/clip/${c.id}-${c.clip_v}.mp4` : null, clip_v: undefined, cutscene: c.cutscene_v ? `/cutscene/${c.id}-${c.cutscene_v}.mp4` : null });
const unsafe = s => /[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(s);
const clean = (v, max, name) => { const s = String(v ?? '').trim(); if (!s) throw fail(400, `${name} is empty.`); if (s.length > max) throw fail(400, `${name} is over ${max} characters.`); if (unsafe(s)) throw fail(400, `${name} has characters we can't use.`); return s; };

// "@name", "x.com/name" or a full link become one clean address. Anything else is refused.
const social = (v, kind) => { const s = String(v || '').trim(); if (!s) return null; const m = (kind === 'x' ? /^(?:@|(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\/)?(\w{1,15})\/?$/ : /^(?:@|(?:https?:\/\/)?t\.me\/)?(\+?[\w-]{3,40})\/?$/).exec(s); if (!m) throw fail(400, kind === 'x' ? "That X account doesn't look right. Use @name." : "That Telegram link doesn't look right. Use t.me/name."); return (kind === 'x' ? 'https://x.com/' : 'https://t.me/') + m[1]; };

// what a launcher types in, checked the same way for a launch and for a Studio opened before launch
const picOf = v => { const pic = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(v || ''); if (!pic || pic[1].length > 900_000) throw fail(400, 'Add a picture under 600 KB.'); if (Buffer.from(pic[1], 'base64').readUInt16BE(0) !== 0xffd8) throw fail(400, 'That picture is not a JPEG.'); return pic[1]; };
const styleOf = v => { if (!v) return null; const pic = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(v); if (!pic || pic[1].length > 700_000) throw fail(400, 'The look picture is too big. Use one under 500 KB.'); if (Buffer.from(pic[1], 'base64').readUInt16BE(0) !== 0xffd8) throw fail(400, 'The look picture is not a JPEG.'); return pic[1]; };
// the idea is checked by Grok before anything is created; a look picture is checked with it when the model can see
const vet = async (text, style) => { const r = await ask([{ role: 'user', content: style && current().sees ? [{ type: 'text', text: text + styleCheck }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${style}`, detail: 'low' } }] : text }], { effort: 'low', max: 2000 }); return r.text.trim(); };
const tickerOf = v => { const t = clean(v, 10, 'Ticker').toUpperCase(); if (!/^[A-Z0-9]{2,10}$/.test(t)) throw fail(400, 'Use 2 to 10 letters or numbers for the ticker.'); return t; };
async function readCoin(b, wallet) {
  const name = clean(b.name, 32, 'Name'), ticker = tickerOf(b.ticker), prompt = clean(b.prompt, 1500, 'Your idea'); if (prompt.length < 20) throw fail(400, 'Tell the agent a bit more about the game.');
  if (!WORLDS.includes(b.world) || !RIDES.includes(b.ride)) throw fail(400, 'Pick a world and a player.');
  const x = social(b.x, 'x'), telegram = social(b.telegram, 'telegram'), worldIdea = b.world === 'custom' ? clean(b.worldIdea, 400, 'Your world') : null; if (worldIdea !== null && worldIdea.length < 10) throw fail(400, 'Describe your world in a sentence.');
  const image = picOf(b.image), style = styleOf(b.style), prep = b.prep ? prepOf(b.prep) : null; if (b.prep && (!prep || !mayPrep(wallet))) throw fail(403, 'That prepared game is not available to this wallet.');
  const verdict = prep ? 'OK' : await vet(screen(name, ticker, prompt, worldIdea || ''), style); if (!/^OK\b/.test(verdict)) throw fail(422, verdict.replace(/^NO:?\s*/, '').slice(0, 200) || 'Try a different idea.');
  return { name, ticker, prompt, world: b.world, ride: b.ride, x, telegram, worldIdea, image, prep, style: prep ? null : style };
}
const api = {
  'GET /api/community': async () => ({ games: await community.list() }),
  'POST /api/community/:id/play': async (req, id) => { limit('cp' + ip(req), 30, 600_000); limit('cp1' + ip(req) + id, 1, 1800_000); const plays = await community.played(id); if (plays === null) throw fail(404, 'No game here.'); return { plays }; },
  'GET /api/config': async req => ({ signed: !!who(req), build: mayBuild(who(req)), prompt: mayBuild(who(req)) && mayPrompt(who(req)), studio: { change: PRICES.change, fresh: PRICES.fresh }, remix: { on: xReady && xState.connected, handle: X_HANDLE, day: REMIX.day, each: REMIX.each }, live: launchesLive() && hasKey(), model: current().name, modelId: current().id, limits: LIMITS, launchSol: LAUNCH_SOL, token: process.env.MAIN_TOKEN || null, notice: (process.env.SITE_NOTICE ?? '').trim().slice(0, 240) || null, noticeUrl: /^https:\/\/[\w.-]+\/[\w\/.-]*$/.test(process.env.SITE_NOTICE_URL ?? 'https://x.com/GGame_Studio') ? (process.env.SITE_NOTICE_URL ?? 'https://x.com/GGame_Studio') : null }),
  'GET /api/feed': async () => {
    const coins = (await q(`select ${COLS} from coins c where ${SHOWN} and not c.hidden order by c.created desc limit 60`)).map(shape);
    const posts = await q(`select e.id,e.coin,e.kind,e.body,e.created from events e join coins c on c.id=e.coin where ${SHOWN} and not c.hidden and e.kind in ('ship','sleep','wake','launch') order by e.id desc limit 60`);
    const stats = await one(`select (select count(*)::int from coins c where ${SHOWN} and not c.hidden) coins, (select count(*)::int from builds) builds, (select coalesce(sum(spent_usd),0) from coins) spent, (select count(*)::int from coins where status='building') building`);
    return { coins, posts, samples: SAMPLES, stats };
  },
  'GET /api/coins/:id': async (req, id) => {
    const c = await one(`select ${COLS} from coins c where c.id=$1 and ${SHOWN}`, id); if (!c) throw fail(404, 'No coin here.');
    const requests = await q(`select r.id,r.wallet,r.body,r.done,r.created,count(v.wallet)::int votes from requests r left join votes v on v.request=r.id where r.coin=$1 group by r.id order by (r.done is null) desc, votes desc, r.id desc limit 50`, id);
    const remixes = c.remix_of ? [] : await q(`select id, remix_by, remix_ask, version from coins where remix_of=$1 and status not in ('draft','sending','dropped') order by created desc limit 12`, id);
    const tag = c.remix_by ? (await one('select tweet from remixes where coin=$1 order by created limit 1', id))?.tweet : null;
    return { coin: { ...shape(c), remix_tweet: /^\d{5,25}$/.test(tag) ? tag : null }, remixes, requests, events: await q('select id,kind,body,created from events where coin=$1 order by id desc limit 60', id), builds: await q('select version,note,cost,created from builds where coin=$1 order by version desc limit 30', id) };
  },
  'POST /api/session': async (req, _, b) => {
    limit('s' + ip(req), 20, 60_000); const at = +b.at; if (!validKey(b.wallet) || Math.abs(Date.now() - at) > 5 * 60_000) throw fail(400, 'That sign-in expired. Try again.');
    let ok = false; try { ok = nacl.sign.detached.verify(Buffer.from(signIn(b.wallet, at)), Buffer.from(b.signature, 'base64'), bs58.decode(b.wallet)); } catch {} if (!ok) throw fail(401, "The signature doesn't match.");
    const exp = Date.now() + 7 * 864e5; return { token: `${b.wallet}.${exp}.${mac(`${b.wallet}.${exp}`)}` };
  },
  'POST /api/launch': async (req, _, b) => {
    const wallet = must(req); if (!launchesLive() || !hasKey()) throw fail(503, 'Launches are not open yet.'); limit('l' + wallet, 6, 3600_000); limit('li' + ip(req), 12, 3600_000);
    const d = await readCoin(b, wallet);
    const id = randomBytes(6).toString('hex'), agent = newWallet(), mint = newWallet();
    await q(`insert into coins(id,mint,mint_secret,name,ticker,prompt,world,ride,creator,agent,agent_secret,image,x,telegram,world_idea,prep,live,style) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`, id, mint.address, mint.secret, d.name, d.ticker, d.prompt, d.world, d.ride, wallet, agent.address, agent.secret, d.image, d.x, d.telegram, d.worldIdea, d.prep ? d.prep.key : null, prepLive(d.prep), d.style);
    const { tx, message } = await launchTx({ name: d.name, ticker: d.ticker, uri: `${SITE}/meta/${id}.json`, mint: mint.address, creator: wallet, agent: agent.address }); await q('update coins set tx_message=$2 where id=$1', id, message);
    return { id, tx, mint: mint.address, launchSol: LAUNCH_SOL };
  },
  // a prepared game, shown only to a wallet allowed to launch with it
  'GET /api/prep/:id': async (req, key) => { const w = must(req), p = prepOf(key); if (!p || !mayPrep(w)) throw fail(404, 'No prepared game here.'); const t = prepToken(key, SECRET); return { key: p.key, name: p.name, ticker: p.ticker, prompt: p.prompt, world: p.world, worldIdea: p.worldIdea || '', ride: p.ride, line: p.line || '', image: p.image ? `data:image/jpeg;base64,${p.image}` : null, play: `/prep/${p.key}-${t}`, trailer: p.trailer ? `/prep/${p.key}-${t}.mp4` : null }; },
  'POST /api/launch/:id': async (req, id, b) => {
    const wallet = must(req), c = await one(`update coins set status='sending' where id=$1 and creator=$2 and status='draft' and not hidden returning *`, id, wallet); if (!c) throw fail(404, 'That launch has already been sent or has expired.');
    let sig; try { sig = await sendLaunch(b.tx, c.tx_message, c.mint_secret); } catch (e) { await q(`update coins set status='dropped' where id=$1`, id); throw fail(400, `The launch didn't go through: ${e.message.slice(0, 160)}`); }
    await q('update coins set launch_sig=$2 where id=$1', id, sig); settleLaunch(id, sig); return { id, sig };
  },
  // ---- the Studio before launch: pay the agent's fuel, build and shape the game, launch the coin when it is ready ----
  'POST /api/studio': async (req, _, b) => {
    const wallet = must(req); if (!launchesLive() || !hasKey()) throw fail(503, 'The Studio is not open yet.'); limit('l' + wallet, 6, 3600_000); limit('li' + ip(req), 12, 3600_000);
    if (b.prep) throw fail(400, 'A prepared game launches straight away.'); const d = await readCoin(b, wallet), id = randomBytes(6).toString('hex'), agent = newWallet(), mint = newWallet();
    await q(`insert into coins(id,mint,mint_secret,name,ticker,prompt,world,ride,creator,agent,agent_secret,image,x,telegram,world_idea,hidden,style) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,true,$16)`, id, mint.address, mint.secret, d.name, d.ticker, d.prompt, d.world, d.ride, wallet, agent.address, agent.secret, d.image, d.x, d.telegram, d.worldIdea, d.style);
    const { tx, message } = await fundTx({ creator: wallet, agent: agent.address }); await q('update coins set tx_message=$2 where id=$1', id, message); return { id, tx, fuelSol: LAUNCH_SOL };
  },
  'POST /api/studio/:id': async (req, id, b) => {
    const wallet = must(req), c = await one(`update coins set status='sending' where id=$1 and creator=$2 and status='draft' and hidden and mint_secret is not null returning *`, id, wallet); if (!c) throw fail(404, 'That Studio has already been opened or has expired.');
    let sig; try { sig = await sendLaunch(b.tx, c.tx_message, null); } catch (e) { await q(`update coins set status='dropped' where id=$1`, id); throw fail(400, `The payment didn't go through: ${e.message.slice(0, 160)}`); }
    await q('update coins set launch_sig=$2 where id=$1', id, sig); settleLaunch(id, sig); return { id, sig };
  },
  // games this wallet is still building in the Studio
  'GET /api/mine': async req => { const w = must(req); return { drafts: (await q(`select ${COLS} from coins c where c.creator=$1 and ${DRAFT} and ${SHOWN} order by c.created desc limit 12`, w)).map(shape) }; },
  // launching from the Studio: the name, ticker, picture and links can still change, then the launcher signs the Pump.fun create
  'POST /api/coins/:id/golive': async (req, id, b) => {
    const c = await own(req, id); if (!isDraft(c)) throw fail(409, 'This coin has already launched.'); if (!launchesLive()) throw fail(503, 'Launches are not open yet.'); if (!c.version) throw fail(409, 'Version 1 has to ship before the coin can launch.'); limit('g' + c.creator, 10, 3600_000);
    const name = clean(b.name ?? c.name, 32, 'Name'), ticker = tickerOf(b.ticker ?? c.ticker), x = b.x === undefined ? c.x : social(b.x, 'x'), telegram = b.telegram === undefined ? c.telegram : social(b.telegram, 'telegram'), image = b.image ? picOf(b.image) : null;
    if (name !== c.name || ticker !== c.ticker) { if (!hasKey()) throw fail(503, 'The agent is offline, so the name cannot be checked right now.'); const verdict = (await ask([{ role: 'user', content: screen(name, ticker, c.prompt, c.world_idea || '') }], { effort: 'low', max: 2000 })).text.trim(); if (!/^OK\b/.test(verdict)) throw fail(422, verdict.replace(/^NO:?\s*/, '').slice(0, 200) || 'Try a different name.'); }
    const { tx, message } = await launchTx({ name, ticker, uri: `${SITE}/meta/${id}.json`, mint: c.mint, creator: c.creator, agent: c.agent, fuel: 0 });
    await q('update coins set name=$2, ticker=$3, x=$4, telegram=$5, image=coalesce($6,image), tx_message=$7 where id=$1', id, name, ticker, x, telegram, image, message); return { tx, mint: c.mint };
  },
  'POST /api/coins/:id/golive-send': async (req, id, b) => {
    const c = await own(req, id); if (!isDraft(c) || !c.tx_message || !c.version) throw fail(409, 'This coin has already launched.'); limit('g' + c.creator, 10, 3600_000);
    let sig; try { sig = await sendLaunch(b.tx, c.tx_message, c.mint_secret); } catch (e) { throw fail(400, `The launch didn't go through: ${e.message.slice(0, 160)}`); }
    goLive(id, sig); return { id, sig };
  },
  // who is playing this game together right now
  'GET /api/coins/:id/lobbies': async (req, id) => lobbiesOf(id),
  'POST /api/coins/:id/like': async (req, id) => { const w = must(req); limit('k' + w, 60, 60_000); const gone = await q('delete from likes where coin=$1 and wallet=$2 returning 1', id, w); if (!gone.length) await q('insert into likes(coin,wallet) select id,$2 from coins where id=$1 on conflict do nothing', id, w); return { liked: !gone.length }; },
  'POST /api/coins/:id/requests': async (req, id, b) => {
    const w = must(req); limit('r' + w, 5, 600_000); const body = clean(b.body, 280, 'Your request'), c = await one(`select id, creator from coins c where id=$1 and ${SHOWN}`, id); if (!c) throw fail(404, 'No coin here.');
    const r = await one('insert into requests(coin,wallet,body,dev) values($1,$2,$3,$4) returning id,wallet,body,done,created,dev', id, w, body, w === c.creator); await q('insert into votes values($1,$2)', r.id, w); return { ...r, votes: 1 };
  },
  // ---- the Studio: only the wallet that launched the coin gets in ----
  'GET /api/coins/:id/studio': async (req, id) => { const c = await own(req, id), last = c.version ? await one('select scene, plan from builds where coin=$1 and version=$2', id, c.version) : null;
    return { draft: isDraft(c), agent: c.agent, launchOpen: launchesLive(), style: c.style ? `data:image/jpeg;base64,${c.style}` : null, sees: current().sees, chat: (await q('select role, body, created from chat where coin=$1 order by id desc limit 40', id)).reverse(), layout: layoutOf(c), live: liveOf(c), scene: last?.scene || '', plan: last?.plan || '', cutscenes: hasVideo(), sceneUsd: CLIP_USD() }; },
  'POST /api/coins/:id/chat': async (req, id, b) => { const c = await own(req, id); limit('c' + c.creator, 30, 600_000); if (!hasKey()) throw fail(503, 'The agent is offline right now.'); return chat(c, clean(b.message, 600, 'Your message'), b.picked); },
  'POST /api/coins/:id/layout': async (req, id, b) => { const c = await own(req, id); limit('y' + c.creator, 300, 600_000); if (!c.version) throw fail(409, 'There is no game to arrange yet.'); const ops = tidyLayout(b.ops);
    await q('update coins set layout=$2, layout_v=$3 where id=$1', id, ops.length ? JSON.stringify(ops) : null, ops.length ? c.version : null); return { saved: ops.length }; },
  // the live layer: levels, camera, made items and music. Saved here, in front of players within a minute, no build.
  'POST /api/coins/:id/live': async (req, id, b) => { const c = await own(req, id); limit('y' + c.creator, 300, 600_000); if (!c.version) throw fail(409, 'There is no game to change yet.'); const live = tidyLive(liveOf(c), b || {}); await q('update coins set live=$2 where id=$1', id, liveEmpty(live) ? null : JSON.stringify(live)); return { live }; },
  'POST /api/coins/:id/item': async (req, id, b) => { const c = await own(req, id); limit('i' + c.creator, 20, 600_000); if (!hasKey()) throw fail(503, 'The agent is offline right now.'); if (!c.version) throw fail(409, 'Items come after version 1.'); return makeItem(c, clean(b.prompt, 300, 'The item'), typeof b.slug === 'string' ? b.slug.slice(0, 24) : null); },
  'POST /api/coins/:id/music': async (req, id, b) => { const c = await own(req, id); limit('m' + c.creator, 10, 600_000); if (!hasKey()) throw fail(503, 'The agent is offline right now.'); if (!c.version) throw fail(409, 'Music comes after version 1.'); return makeMusic(c, clean(b.prompt, 300, 'The soundtrack')); },
  // the look picture: add one, swap it or take it away. The agent uses it from its next version.
  'POST /api/coins/:id/style': async (req, id, b) => { const c = await own(req, id); limit('t' + c.creator, 6, 3600_000); const style = styleOf(b.style); if (style) { if (!hasKey()) throw fail(503, 'The agent is offline, so the picture cannot be checked right now.'); const verdict = await vet('A game launcher is adding a picture to their game as a reference for its look. Reply with OK, or NO: followed by one short plain sentence telling them what to change.', style); if (!/^OK\b/.test(verdict)) throw fail(422, verdict.replace(/^NO:?\s*/, '').slice(0, 200) || 'Try a different picture.'); } await q('update coins set style=$2 where id=$1', id, style); return { style: !!style }; },
  'POST /api/coins/:id/cutscene': async (req, id, b) => { const c = await own(req, id); if (!hasVideo()) throw fail(503, 'Cutscenes are not switched on yet.'); if (!c.version) throw fail(409, 'The cutscene comes after version 1.'); if (c.balance_usd < CLIP_USD() + LIMITS.minBuild) throw fail(402, 'Not enough fuel for a cutscene right now.'); limit('h' + id, 3, 3600_000);
    const scene = clean(b.scene, 300, 'The scene'); film(c, scene, true).catch(e => console.error('cutscene', id, e.message)); return { started: true }; },
  'POST /api/requests/:id/vote': async (req, id) => { const w = must(req); limit('v' + w, 60, 60_000); if (!/^\d{1,15}$/.test(id)) throw fail(400, 'No request here.'); const gone = await q('delete from votes where request=$1 and wallet=$2 returning 1', id, w); if (!gone.length) await q('insert into votes(request,wallet) select id,$2 from requests where id=$1 on conflict do nothing', id, w); return { voted: !gone.length }; },
  'POST /api/coins/:id/play': async (req, id) => { const k = `p${id}${ip(req)}`; if (!hits.has(k)) { limit(k, 1, 600_000); await q('update coins set plays=plays+1 where id=$1', id); } return {}; },
};
const building = makeApi({ must, fail, limit, ip, clean, vet, tidyLayout, at: `http://localhost:${PORT}` });
for (const route in building) api[route] = route === 'GET /api/made/:id' ? building[route] : (req, id, b) => { if (!mayBuild(who(req))) throw fail(403, 'Build is being tested. It opens to everyone soon.'); return building[route](req, id, b); };
// A prepared game can name a coin address that its launcher will create on Pump.fun themselves. The coin page, game and agent are set up ahead of time;
// the page stays unlisted and keeps the address to itself until the coin exists on chain.
async function adoptPrepared() {
  for (const p of prepList()) { const mint = p.adopt?.mint; if (!mint) continue;
    if (!validKey(mint)) { console.error('adopt: bad address for', p.key); continue; }
    if (await one('select 1 from coins where mint=$1', mint)) continue; if (!process.env.WALLET_SECRET || !p.image) { console.error('adopt: not ready for', p.key); continue; }
    const id = createHash('sha256').update(`adopt:${mint}`).digest('hex').slice(0, 12), agent = newWallet(), creator = p.adopt.creator || prepWallets()[0];
    await q(`insert into coins(id,mint,name,ticker,prompt,world,ride,creator,agent,agent_secret,image,status,world_idea,prep,live,hidden,launch_sig) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'queued',$12,$13,$14,true,'adopted') on conflict do nothing`, id, mint, p.name, p.ticker, p.prompt, p.world, p.ride, creator, agent.address, agent.secret, p.image, p.worldIdea || null, p.key, prepLive(p));
    console.log(`adopted ${p.key} as /coin/${id}`); }
}
async function own(req, id) { const w = must(req), c = await one(`select c.* from coins c where c.id=$1 and ${SHOWN}`, id); if (!c) throw fail(404, 'No coin here.'); if (c.creator !== w) throw fail(403, 'Only the wallet that launched this coin can use its studio.'); return c; }
const PALETTE = ['rock', 'tree', 'gem', 'cell', 'gate', 'dome', 'rocket'];
// Layouts are drawn by the launcher's browser, so every field is checked before it is stored or shown to anyone else.
function tidyLayout(ops) {
  if (!Array.isArray(ops) || ops.length > 200) throw fail(400, 'That layout is too big.');
  const n = (v, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw fail(400, 'That layout has a bad number in it.'); return Math.round(v * 100) / 100; }, p = v => { if (!Array.isArray(v) || v.length !== 3) throw fail(400, 'That layout has a bad position in it.'); return [n(v[0], -400, 400), n(v[1], -200, 400), n(v[2], -400, 400)]; }, kind = v => typeof v === 'string' && /^[a-z]{2,12}$/.test(v) ? v : null;
  return ops.map(o => { if (!o || typeof o !== 'object') throw fail(400, 'Bad layout.');
    if (o.add !== undefined) { if (!PALETTE.includes(o.add)) throw fail(400, 'That object is not in the kit.'); return { add: o.add, c: /^#[0-9a-f]{6}$/i.test(o.c || '') ? o.c : null, p: p(o.p), r: n(o.r ?? 0, -100, 100), s: n(o.s ?? 1, .1, 12) }; }
    const i = n(o.i, 0, 2000); if (!Number.isInteger(i)) throw fail(400, 'Bad layout.'); if (o.del) return { i, del: 1, m: kind(o.m) };
    return { i, m: kind(o.m), from: Array.isArray(o.from) && o.from.length === 2 ? [n(o.from[0], -400, 400), n(o.from[1], -400, 400)] : undefined, p: p(o.p), r: n(o.r ?? 0, -100, 100), s: n(o.s ?? 1, .1, 12) }; });
}
async function settleLaunch(id, sig) {
  try {
    const ok = await landed(sig); if (!ok) return void (ok === false && await q(`update coins set status='dropped' where id=$1`, id));
    const usd = LAUNCH_SOL * await solPrice(); // a Studio opened before launch keeps its coin address unsigned and unannounced until its launcher launches it
    const [c] = await q(`update coins set status='queued', mint_secret=case when hidden then mint_secret else null end, balance_usd=$2 where id=$1 and status='sending' returning *`, id, usd); if (c && !c.hidden) await log(id, 'launch', c.prompt);
  } catch (e) { console.error('launch', id, e.message); }
}
// The coin made in the Studio is on Pump.fun: show it. If the confirmation times out, the reveal loop does the same when the coin appears on chain.
async function goLive(id, sig) {
  try { if (!await landed(sig)) return; const [c] = await q(`update coins set hidden=false, mint_secret=null, launch_sig=$2, created=now() where id=$1 and hidden returning prompt`, id, sig); if (c) await log(id, 'launch', c.prompt); } catch (e) { console.error('golive', id, e.message); }
}
// launches that were mid-flight when the server stopped, or whose confirmation timed out
setInterval(async () => { try { for (const c of await q(`select id,launch_sig from coins where status='sending' and launch_sig is not null and created<now()-interval '3 minutes'`)) { const ok = await landed(c.launch_sig, 1); if (ok) await settleLaunch(c.id, c.launch_sig); else if (ok === false || (await one(`select created<now()-interval '15 minutes' old from coins where id=$1`, c.id)).old) await q(`update coins set status='dropped' where id=$1`, c.id); } } catch (e) { console.error('recheck', e.message); } }, 60_000).unref();

// ---- games run with no access to the site, the wallet or the network ----
// The site can be reached on its own domain and on Render's. Games may load the kit from either.
const ORIGINS = [...new Set([SITE, process.env.RENDER_EXTERNAL_URL, `http://localhost:${PORT}`].filter(Boolean))].join(' '), OLD_HOST = process.env.PUBLIC_URL && process.env.RENDER_EXTERNAL_URL ? new URL(process.env.RENDER_EXTERNAL_URL).host : null;
// games may fetch the site's own hosted art under /assets and nothing else
const ART = ORIGINS.split(' ').flatMap(o => [`${o}/assets/`, `${o}/art/`]).join(' ');
const GAME_CSP = `sandbox allow-scripts allow-pointer-lock; default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' ${ORIGINS}; style-src 'unsafe-inline'; font-src data:; img-src data: blob: ${ART}; media-src data: blob:; connect-src blob: ${ART}; form-action 'none'; base-uri 'none'`;
const WSS = ORIGINS.split(' ').map(o => o.replace(/^http/, 'ws')).join(' ');
const SITE_CSP = `default-src 'self'; media-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'self' https://dexscreener.com ${community.FRAMES}; connect-src 'self' ${WSS}; object-src 'none'; base-uri 'self'; frame-ancestors 'self'`;
const game = (res, code, title, extra = null) => { res.writeHead(200, { 'content-type': MIME.html, 'content-security-policy': GAME_CSP, 'cache-control': 'public, max-age=60' }); res.end(composeGame(code, title, '/vendor/three/', extra)); };
const layoutOf = c => { try { return c.layout && c.layout_v === c.version ? JSON.parse(c.layout) : []; } catch { return []; } };
const page = readFileSync(`${ROOT}/public/index.html`, 'utf8').replace('<meta charset="utf-8">', '<meta charset="utf-8"><base href="/">').replaceAll('content="share.jpg"', `content="${SITE}/share.jpg"`);
const sampleCode = Object.fromEntries(readdirSync(`${ROOT}/samples`).map(f => [f.slice(0, -3), readFileSync(`${ROOT}/samples/${f}`, 'utf8')]));
// ---- a coin's link posted on X plays the game inside the post: the coin page names a small player page, and X puts that page in a frame ----
const attr = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shotOf = c => `${SITE}/${c.has_poster ? `poster/${c.id}-${c.version}.jpg` : `img/${c.id}.jpg`}`, cardOf = c => `${SITE}/card/${c.id}-${c.version}.jpg`;
const cardCoin = id => one(`select c.id,c.name,c.ticker,c.prompt,c.version,c.remix_by,c.remix_ask,(c.poster is not null) has_poster from coins c where c.id=$1 and ${SHOWN}`, id);
const titleOf = c => c.name !== 'New game' ? c.name : c.remix_ask || 'A new game';
async function communityPage(slug) { const g = (await community.list()).find(x => x.slug === slug); if (!g) return page; const t = attr(`${g.name} by ${g.maker}`), d = attr(g.line), set = (h, re, v) => h.replace(re, () => v); let h = set(page, '<title>Grok Games Studios</title>', `<title>${t} | Grok Games Studios</title>`); h = set(h, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${t}">`); h = set(h, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${d}">`); if (g.pic) { const i = `${SITE}/community-pic/${g.slug}`; h = set(h, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${i}">`); h = set(h, /<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${i}">`); } return h; }
async function coinPage(id) {
  const c = await cardCoin(id).catch(() => null); if (!c) return page;
  const title = attr(c.remix_by ? titleOf(c) : `${c.name} ($${c.ticker})`), desc = attr(c.remix_by ? `${c.version ? 'Play it right here.' : 'Being built right now. Watch it live.'} Asked for by @${c.remix_by} on X.` : c.version ? `Play it right here. ${c.prompt}`.slice(0, 190) : c.prompt.slice(0, 190)), img = attr(cardOf(c)), tag = (re, v) => h => h.replace(re, v);
  return [tag('<title>Grok Games Studios</title>', `<title>${title} on Grok Games Studios</title>`), tag(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${title}">`), tag(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${desc}">`), tag(/<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${img}">`), tag(/<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${img}"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${desc}">`),
    tag('<meta name="twitter:card" content="summary_large_image">', c.version ? `<meta name="twitter:card" content="player"><meta name="twitter:player" content="${SITE}/embed/${c.id}"><meta name="twitter:player:width" content="480"><meta name="twitter:player:height" content="480">` : '<meta name="twitter:card" content="summary_large_image">')].reduce((h, f) => f(h), page);
}
const EMBED_CSP = `default-src 'none'; script-src 'unsafe-inline' ${ORIGINS.split(' ').map(o => o + '/mp.js').join(' ')}; style-src 'unsafe-inline'; img-src 'self'; frame-src 'self'; connect-src 'self' ${WSS};` + " base-uri 'none'; form-action 'none'; frame-ancestors 'self' https://x.com https://*.x.com https://twitter.com https://*.twitter.com" + (/^[\w:/.* -]{1,300}$/.test(process.env.EMBED_ANCESTORS || '') ? ' ' + process.env.EMBED_ANCESTORS : '');
const embedPage = c => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><link rel="canonical" href="${SITE}/${c.remix_by ? 'game' : 'coin'}/${c.id}"><title>${attr(c.remix_by ? titleOf(c) : c.name)}</title>
<style>html,body{margin:0;height:100%;background:#000;color:#fff;font:600 15px/1.3 system-ui,"Segoe UI",Arial,sans-serif;overflow:hidden}#s{position:fixed;inset:0;display:grid;place-content:center;justify-items:center;gap:12px;text-align:center;padding:16px;margin:0;border:0;width:100%;color:#fff;font:inherit;cursor:pointer;background:#000 center/cover no-repeat}#s::before{content:"";position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.2),rgba(0,0,0,.72))}#s>*{position:relative}h1{margin:0;font-size:clamp(20px,7vw,34px);line-height:1.05;text-transform:uppercase}.b{border:2px solid #fff;padding:12px 30px;font-size:13px;letter-spacing:.09em;text-transform:uppercase}#s:hover .b,#s:focus-visible .b{background:#fff;color:#000}small{font-weight:500;opacity:.85}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}#n{position:fixed;left:8px;bottom:5px;z-index:2;font-size:11px;font-weight:500;opacity:.85;text-shadow:0 1px 4px #000}a{position:fixed;left:50%;bottom:4px;transform:translateX(-50%);z-index:2;color:#fff;font-size:11px;font-weight:500;opacity:.8;text-decoration:none;text-shadow:0 1px 4px #000}</style></head><body>
<button id="s" style="background-image:url(${attr(shotOf(c))})"><small>${c.remix_by ? `Asked for by @${attr(c.remix_by)}` : `$${attr(c.ticker)}, version ${c.version}, built by Grok`}</small><h1>${attr(c.remix_by ? titleOf(c) : c.name)}</h1><span class="b">Play</span></button><a href="${SITE}/coin/${c.id}" target="_blank" rel="noopener">grokgames.studio</a>
<span id="n"></span><script src="/mp.js"></script>
<script>const s=document.getElementById('s');s.onclick=()=>{const f=document.createElement('iframe');f.title=s.querySelector('h1').textContent;f.setAttribute('sandbox','allow-scripts allow-pointer-lock');f.allow='autoplay; fullscreen';f.src='/play/${c.id}?from=x#auto';document.body.insertBefore(f,s);s.remove();try{GGMP.attach(f,'${c.id}',{onState:t=>{document.getElementById('n').textContent=t.n>1?t.n+' playing together':''}})}catch(e){}};if(/[?&]autoplay=1/.test(location.search))s.click();</script></body></html>`;
const picture = (res, b64) => { if (!b64) throw fail(404, 'No picture.'); res.writeHead(200, { 'content-type': MIME.jpg, 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' }); res.end(Buffer.from(b64, 'base64')); };
const json = (res, status, body) => { res.writeHead(status, { 'content-type': MIME.json, 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
function file(req, res, root, rel, headers = {}) {
  const f = path.resolve(root, '.' + path.posix.normalize('/' + rel)); if (!f.startsWith(path.resolve(root) + path.sep) || !existsSync(f) || !statSync(f).isFile()) throw fail(404, 'Not found.');
  const size = statSync(f).size, h = { 'content-type': MIME[path.extname(f).slice(1)] || 'application/octet-stream', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes', ...headers }, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) { const start = m[1] ? +m[1] : Math.max(0, size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1; if (start > end || start >= size) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); } res.writeHead(206, { ...h, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 }); return createReadStream(f, { start, end }).pipe(res); }
  res.writeHead(200, { ...h, 'content-length': size }); createReadStream(f).pipe(res);
}
async function readBody(req) { let s = '', n = 0; for await (const c of req) { if ((n += c.length) > 1_400_000) throw fail(413, 'That is too big.'); s += c; } try { const b = JSON.parse(s || '{}'); return b && typeof b === 'object' ? b : {}; } catch { throw fail(400, 'Bad request.'); } }

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url.replace(/^\/+/, '/'), SITE), p = decodeURIComponent(url.pathname); let m;
    // pages on the old Render address move to the official domain. Files and coin metadata stay reachable on both.
    if (OLD_HOST && req.headers.host === OLD_HOST && req.method === 'GET' && /^\/(launch|feed|games|community|studio|docs(\/[a-z-]+)?|(coin|game|community|studio|make|made)\/[\w-]+|make)?$/.test(p)) { res.writeHead(301, { location: SITE + url.pathname + url.search }); return res.end(); }
    if (p === '/healthz') return json(res, 200, { ok: true });
    if ((m = /^\/api\/coins\/([0-9a-f]{12})\/stream$/.exec(p))) {
      limit('e' + ip(req), 60, 60_000); res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); res.write(':ok\n\n');
      const off = watch(m[1], (kind, d) => res.write(`event: ${kind}\ndata: ${JSON.stringify(d)}\n\n`)), beat = setInterval(() => res.write(':\n\n'), 25_000); return void req.on('close', () => { off(); clearInterval(beat); });
    }
    if ((m = /^\/api\/projects\/([0-9a-f]{12})\/stream$/.exec(p))) { limit('e' + ip(req), 60, 60_000); res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); res.write(':ok\n\n'); const off = watchMake(m[1], (kind, d) => res.write(`event: ${kind}\ndata: ${JSON.stringify(d)}\n\n`)), beat = setInterval(() => res.write(':\n\n'), 25_000); return void req.on('close', () => { off(); clearInterval(beat); }); }
    if (p.startsWith('/api/')) {
      for (const route in api) { const [method, pat] = route.split(' '), r = new RegExp('^' + pat.replace(/:id/, '([\\w-]+)') + '$').exec(p); if (r && method === req.method) return json(res, 200, await api[route](req, r[1], method === 'POST' ? await readBody(req) : null)); }
      throw fail(404, 'Not found.');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw fail(405, 'Not allowed.');
    // connecting the site's X account, once. Only that account's sign-in is kept.
    if (p === '/x/connect') { if (!xReady) throw fail(404, 'X is not set up on this site.'); res.writeHead(302, { location: beginConnect(`${SITE}/x/callback`), 'cache-control': 'no-store' }); return res.end(); }
    if (p === '/x/callback') { let say; try { say = `Connected as @${await finishConnect(url.searchParams.get('state') || '', url.searchParams.get('code') || '')}. Replies that tag the account and say "recreate" now start a build.`; } catch (e) { say = e.message; } res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" }); return res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>X</title><body style="margin:0;background:#000;color:#fff;font:18px/1.5 system-ui,sans-serif;display:grid;place-content:center;min-height:100vh;padding:24px;text-align:center"><p style="max-width:44ch">${attr(say)}</p><p><a style="color:#fff" href="/">Back to the site</a></p>`); }
    if ((m = /^\/preview\/([0-9a-f]{18})$/.exec(p))) { const v = previewOf(m[1]); if (!v) throw fail(404, 'That preview has expired.'); return game(res, v.code, v.name, { live: v.live || undefined, layout: v.layout || undefined }); }
    if ((m = /^\/made-play\/([0-9a-f]{12})$/.exec(p))) { const v = await projectGame(m[1]); if (!v) throw fail(404, 'Nothing to play yet.'); const k = `mp${m[1]}${ip(req)}`; if (!hits.has(k)) { limit(k, 1, 600_000); await q('update projects set plays=plays+1 where id=$1', m[1]); } return game(res, v.code, v.name, { live: v.live || undefined, layout: v.layout || undefined }); }
    if ((m = /^\/games\/([\w-]+)\.html$/.exec(p)) && sampleCode[m[1]]) return game(res, sampleCode[m[1]], m[1]);
    if ((m = /^\/play\/([0-9a-f]{12})$/.exec(p))) { const b = await one(`select b.code,c.name,c.layout,c.layout_v,c.version,c.live from coins c join builds b on b.coin=c.id and b.version=c.version where c.id=$1 and ${SHOWN}`, m[1]); if (!b) throw fail(404, 'Nothing to play yet.'); if (url.searchParams.get('from') === 'x') { const k = `p${m[1]}${ip(req)}`; if (!hits.has(k)) { hits.set(k, { n: 1, until: Date.now() + 600_000 }); q('update coins set plays=plays+1 where id=$1', m[1]).catch(() => {}); } } const arts = await artOf(m[1]), art = arts.length ? Object.fromEntries(arts.map(s => [s, `/art/${m[1]}/${s}`])) : null; const lay = layoutOf(b), live = b.live ? liveOf(b) : null; return game(res, b.code, b.name, lay.length || live || art ? { ...(lay.length ? { layout: lay } : {}), ...(live ? { live } : {}), ...(art ? { art } : {}) } : null); }
    if ((m = /^\/prep\/([a-z0-9-]{3,40})-([0-9a-f]{24})(\.mp4)?$/.exec(p))) { const pr = prepOf(m[1]); if (!pr || m[2] !== prepToken(m[1], SECRET)) throw fail(404, 'Not found.'); if (!m[3]) return game(res, pr.code, pr.name); const reel = trailerOf(pr); if (!reel) throw fail(404, 'Not found.'); res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': reel.length, 'cache-control': 'private, max-age=60', 'accept-ranges': 'none' }); return res.end(reel); }
    if ((m = /^\/card\/([0-9a-f]{12})-\d{1,6}\.jpg$/.exec(p))) { limit('cd' + ip(req), 40, 60_000); const buf = await cardFor(m[1]).catch(e => (console.error('card', m[1], e.message), null)); if (buf) { res.writeHead(200, { 'content-type': MIME.jpg, 'content-length': buf.length, 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' }); return res.end(buf); } const c = await one(`select image, poster from coins c where c.id=$1 and ${SHOWN}`, m[1]); return picture(res, c?.poster?.split(',')[1] || c?.image); }
    if ((m = /^\/embed\/([0-9a-f]{12})$/.exec(p))) { const c = await cardCoin(m[1]); if (!c || !c.version) throw fail(404, 'Nothing to play yet.'); res.writeHead(200, { 'content-type': MIME.html, 'cache-control': 'public, max-age=60', 'content-security-policy': EMBED_CSP, 'x-content-type-options': 'nosniff' }); return res.end(embedPage(c)); }
    if ((m = /^\/draft\/([0-9a-f]{12})$/.exec(p))) { const d = drafts.get(m[1]); if (!d || !/^(::1|::ffff:127|127)/.test(req.socket.remoteAddress) || req.headers['x-forwarded-for']) throw fail(404, 'Not found.'); return game(res, d.code, d.title, d.art ? { art: d.art } : null); }
    if ((m = /^\/img\/([0-9a-f]{12})\.jpg$/.exec(p))) return picture(res, (await one('select image from coins where id=$1', m[1]))?.image);
    if ((m = /^\/community-(clip|film|pic|face)\/([a-z0-9-]{2,40})$/.exec(p))) { limit('cm' + ip(req), 900, 600_000); const range = /^bytes=\d*-\d*$/.test(req.headers.range || '') ? req.headers.range : null, r = await community.media(m[2], m[1], range).catch(() => null); if (!r) throw fail(404, 'No clip.'); const h = { 'content-type': /^(video\/mp4|image\/(jpeg|png|webp))/.exec(r.headers.get('content-type') || '')?.[0] || (/clip|film/.test(m[1]) ? 'video/mp4' : 'image/jpeg'), 'cache-control': 'public, max-age=21600', 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes' }; for (const k of ['content-length', 'content-range']) if (r.headers.get(k)) h[k] = r.headers.get(k); res.writeHead(r.status, h); const flow = Readable.fromWeb(r.body); flow.on('error', () => res.destroy()); res.on('close', () => flow.destroy()); return void flow.pipe(res); }
    if ((m = /^\/postpic\/([0-9a-f]{12})$/.exec(p))) { const d = await postPic(m[1]); if (!d) throw fail(404, 'No picture.'); res.writeHead(200, { 'content-type': d.type, 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' }); return void res.end(d.buf); }
    if ((m = /^\/poster\/([0-9a-f]{12})-\d+\.jpg$/.exec(p))) return picture(res, (await one('select poster from coins where id=$1', m[1]))?.poster?.split(',')[1]);
    if ((m = /^\/cutscene\/([0-9a-f]{12})-(\d{1,6})\.mp4$/.exec(p))) { const dir = path.join(tmpdir(), 'ggs-cut'), f = `${m[1]}-${m[2]}.mp4`; if (!existsSync(path.join(dir, f))) { const c = await one(`select s.video from coins c join cutscenes s on s.coin=c.id where c.id=$1 and c.cutscene_v=$2 and ${SHOWN}`, m[1], +m[2]); if (!c?.video) throw fail(404, 'No cutscene.'); mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, f), Buffer.from(c.video, 'base64')); } return file(req, res, dir, f, { 'content-security-policy': "default-src 'none'", 'cache-control': 'public, max-age=86400' }); }
    if ((m = /^\/clip\/([0-9a-f]{12})-(\d{1,6})\.mp4$/.exec(p))) { const dir = path.join(tmpdir(), 'ggs-clip'), f = `${m[1]}-${m[2]}.mp4`; if (!existsSync(path.join(dir, f))) { const c = await one(`select k.video from coins c join clips k on k.coin=c.id where c.id=$1 and k.version=$2 and ${SHOWN}`, m[1], +m[2]); if (!c) throw fail(404, 'No clip.'); mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, f), Buffer.from(c.video, 'base64')); } return file(req, res, dir, f, { 'content-security-policy': "default-src 'none'", 'cache-control': 'public, max-age=86400' }); }
    if ((m = /^\/art\/([0-9a-f]{12})\/(a|b|stage)$/.exec(p))) { const a = await artFile(m[1], m[2]); if (!a) throw fail(404, 'No picture.'); res.writeHead(200, { 'content-type': a.mime, 'cache-control': 'public, max-age=86400', 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' }); return res.end(Buffer.from(a.image, 'base64')); }
    if ((m = /^\/meta\/([0-9a-f]{12})\.json$/.exec(p))) { const c = await one('select id,name,ticker,prompt,x,telegram from coins where id=$1', m[1]); if (!c) throw fail(404, 'Not found.'); res.setHeader('access-control-allow-origin', '*'); return json(res, 200, { name: c.name, symbol: c.ticker, description: c.prompt, image: `${SITE}/img/${c.id}.jpg`, website: `${SITE}/coin/${c.id}`, ...(c.x && { twitter: c.x }), ...(c.telegram && { telegram: c.telegram }), showName: true }); }
    if (p === '/vendor/web3.js') return file(req, res, `${ROOT}/node_modules/@solana/web3.js/lib`, 'index.iife.min.js');
    if (/^\/assets\/[a-z0-9-]{1,40}\.(glb|jpg|png|webp)$/.test(p)) return file(req, res, `${ROOT}/assets`, p.slice('/assets'.length), { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=86400' });
    if (/^\/vendor\/three\/(build|examples\/jsm)\//.test(p)) return file(req, res, `${ROOT}/node_modules/three`, p.slice('/vendor/three'.length), { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=604800' });
    if ((m = /^\/fonts\/((barlow(?:-condensed)?)-latin-\d00-normal\.woff2)$/.exec(p))) return file(req, res, `${ROOT}/node_modules/@fontsource/${m[2]}/files`, m[1], { 'cache-control': 'public, max-age=604800' });
    if (p === '/index.html') { res.writeHead(301, { location: '/' }); return res.end(); }
    if (/^\/video\//.test(p)) return file(req, res, `${ROOT}/public`, p, { 'cache-control': 'public, max-age=86400' });
    if (/^\/(launch|feed|games|community|studio|docs(\/[a-z-]+)?|(coin|game|community|studio|make|made)\/[\w-]+|make)?$/.test(p)) { res.writeHead(200, { 'content-type': MIME.html, 'cache-control': 'no-cache', 'content-security-policy': SITE_CSP, 'referrer-policy': 'strict-origin-when-cross-origin' }); return res.end((m = /^\/(?:coin|game)\/([0-9a-f]{12})$/.exec(p)) ? await coinPage(m[1]) : (m = /^\/community\/([a-z0-9-]{2,40})$/.exec(p)) ? await communityPage(m[1]) : page); }
    return file(req, res, `${ROOT}/public`, p, { 'content-security-policy': SITE_CSP, 'referrer-policy': 'strict-origin-when-cross-origin' });
  } catch (e) { if (!e.status) console.error(req.method, req.url, e); if (!res.headersSent) json(res, e.status || 500, { error: e.status ? e.message : 'Something broke on our side. Try again.' }); else res.end(); }
}).listen(PORT, async () => { await refreshModel(true); console.log(`Grok Games Studios on ${SITE}  model=${current().id}  grok=${hasKey()}  launches=${launchesLive()}`); await adoptPrepared().catch(e => console.error('adopt', e.message)); await makeRecover().catch(e => console.error('make', e.message)); startAgents(`http://localhost:${PORT}`); onRemixDone(async c => { const r = await one('select tweet from remixes where coin=$1', c.id); if (r && !/^t?\D/.test(r.tweet)) await queueReply(r.tweet, `${c.name === 'New game' ? 'Your game' : c.name} is ready. Play it here: ${SITE}/game/${c.id}`); }); startListener(async tag => { const text = await makeRemix(tag, { site: SITE, vet, log, ready: hasKey }); if (text) await queueReply(tag.tweet, text); }, SITE).catch(e => console.error('x', e.message)); community.startCommunity(SITE, async () => true); attachLobbies(server, { exists: id => one(`select 1 from coins c where c.id=$1 and c.version>0 and ${SHOWN}`, id).then(Boolean), origins: ORIGINS.split(' ') }); setTimeout(() => warmCards().catch(e => console.error('cards', e.message)), 20_000).unref(); });
console.log(`cutscenes: ${viaGrok() ? `Grok video (${VIDEO_MODEL()})` : hasHiggs() ? 'Higgsfield' : 'off'}`); if (hasHiggs()) checkKey().then(r => console.log('higgsfield key:', r));
process.on('SIGTERM', () => { setTimeout(() => process.exit(0), 3000).unref(); dropLead().catch(() => {}).finally(() => process.exit(0)); });
