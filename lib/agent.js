// The build loop. One job per coin at a time: write, check, play-test, fix, ship, pay for it.
import { q, one, lead } from './db.js';
import { ask, hasKey, current } from './grok.js';
import { checkGame } from './compose.js';
import { playtest, canPlaytest } from './playtest.js';
import { scout } from './scout.js';
import { draw, saveArt, artOf, stageAsk } from './art.js';
import { SYSTEM, firstBuild, update, critic, layoutNote, CHAT, chatContext, sceneAsk, titleAsk, itemAsk, musicAsk, STYLE, planAsk, remixBrief, focusOf, ORIGINAL, FIGHT } from './prompts.js';
import { liveOf, liveNote, readJson, tidyItem, tidyMusic, slugOf, VIEWS, MAX_ITEMS } from './live.js';
import { sweep, reveal } from './solana.js';
import { hasHiggs, cutscene, SCENE_USD } from './higgs.js';
import { hasVideo, makeClip, CLIP_USD } from './video.js';
import { prepOf, trailerOf } from './prep.js';
import { cardFor } from './card.js';
import { filmNext } from './reel.js';

const MAX_BUILD = +(process.env.MAX_BUILD_USD || 4);       // hard stop for one build
const MIN_BUILD = +(process.env.MIN_BUILD_USD || 1);       // an agent sleeps below this
// While this is on, games that already have a coin keep their current version and every builder is free for games asked for on X.
// A newly launched coin still gets its first version. Set COIN_UPDATES=on to start updates again.
export const COINS_PAUSED = process.env.COIN_UPDATES !== 'on';
const EVERY_H = +(process.env.UPDATE_EVERY_HOURS || 6);    // updates with no player request
const GAP_MIN = +(process.env.REQUEST_GAP_MINUTES || 10);  // soonest a request can trigger the next build
const FAST_MIN = +(process.env.FASTEST_UPDATE_MINUTES || 10); // how soon a well-funded agent starts its next version
// The more fuel an agent holds, the sooner it builds again. A thin tank stretches the wait so a quiet coin is not drained.
const PLAN = process.env.BUILD_PLAN !== '0'; // the design-lead step before each build
export const waitMinutes = balance => balance >= 20 ? FAST_MIN : balance >= 8 ? FAST_MIN * 3 : balance >= 3 ? 120 : EVERY_H * 60;
const PARALLEL = +(process.env.MAX_PARALLEL_BUILDS || 2);
// Grok spends its whole reply thinking at higher settings and never reaches the code, so builds think lightly by default.
const EFFORT = process.env.GROK_EFFORT || 'low';

export const LIMITS = { cutscenes: hasVideo(), sceneUsd: CLIP_USD(), maxBuild: MAX_BUILD, minBuild: MIN_BUILD, coinsPaused: COINS_PAUSED, everyHours: EVERY_H, gapMinutes: GAP_MIN, fastMinutes: FAST_MIN, parallel: PARALLEL, sweepMinutes: +(process.env.SWEEP_MINUTES || 5), playtest: canPlaytest() };

const watchers = new Map(), pending = new Map(), busy = new Set();
export const drafts = pending; // `${coin}` -> code being play-tested, served at /draft/:id
export function watch(id, fn) { if (!watchers.has(id)) watchers.set(id, new Set()); watchers.get(id).add(fn); const f = frames.get(id); const d = desks.get(id); if (d) fn('desk', { file: d.file, text: d.text, from: d.from, reel: { research: d.Claude, play: d.Grok } }); if (f && Date.now() - f.at < 20_000) fn('frame', f); return () => watchers.get(id)?.delete(fn); }
// what a build has shown so far, so someone who opens the page halfway sees it at once: the file being written and a few pictures from each browser
const desks = new Map(), deskOf = id => { let d = desks.get(id); if (!d) { if (desks.size > 40) desks.delete(desks.keys().next().value); d = { file: '', text: '', from: 0, next: '', Claude: [], Grok: [], at: 0 }; desks.set(id, d); } return d; };
// the next words that stream in belong to a new file
const opens = (id, file) => { deskOf(id).next = file; };
const typed = (id, t) => { const d = deskOf(id); if (d.next) { Object.assign(d, { file: d.next, text: '', from: 0, next: '' }); emit(id, 'file', d.file); } d.text += t; if (d.text.length > 16_000) { const cut = d.text.indexOf('\n', 6000) + 1 || 6000; d.from += d.text.slice(0, cut).split('\n').length - 1; d.text = d.text.slice(cut); } emit(id, 'code', t); };
const emit = (id, kind, data) => watchers.get(id)?.forEach(f => f(kind, data));
// the live picture of whichever browser is working on a game: Claude's while it researches, Grok's while it play-tests
const frames = new Map(), screen = (id, who) => (jpeg, url) => { if (jpeg.length < 9000) return; /* a page that is still blank */ const f = { who, url: String(url || '').slice(0, 200), img: jpeg, at: Date.now() }; frames.set(id, f); const d = deskOf(id); if (f.at - d.at > 900) { d.at = f.at; d[who].push({ img: jpeg, url: f.url }); if (d[who].length > 14) d[who].shift(); } emit(id, 'frame', f); };
let remixDone = null; export const onRemixDone = fn => { remixDone = fn; };
export async function log(id, kind, body) { const e = await one('insert into events(coin,kind,body) values($1,$2,$3) returning *', id, kind, String(body).slice(0, 600)); emit(id, 'event', e); return e; }

export function readReply(text) {
  const code = (text.match(/```(?:js|javascript)?\s*\n([\s\S]*?)```/)?.[1] ?? text.match(/```(?:js|javascript)?\s*\n([\s\S]{200,})$/)?.[1])?.trim();
  const note = text.match(/^\s*NOTE:\s*(.+)$/m)?.[1]?.trim().slice(0, 200), head = text.split('```')[0], plan = head.match(/^\s*NEXT:\s*(.+)$/m)?.[1]?.trim().slice(0, 300), scene = head.match(/^\s*SCENE:\s*(.+)$/m)?.[1]?.trim().slice(0, 400);
  return { code, note, plan, scene };
}

export async function build(c, base) {
  let spent = 0, code, note, plan, scene, poster;
  const budget = Math.min(MAX_BUILD, c.balance_usd), version = c.version + 1;
  const req = version > 1 ? await one(`select r.*, count(v.wallet)::int n from requests r left join votes v on v.request=r.id where r.coin=$1 and r.done is null group by r.id order by r.dev desc, n desc, r.id limit 1`, c.id) : null;
  let laid = []; try { if (c.layout && c.layout_v === c.version) laid = JSON.parse(c.layout); } catch {}
  const last = version > 1 ? await one('select code, plan from builds where coin=$1 and version=$2', c.id, c.version) : null, old = last?.code;
  // a recreation starts from the newest version of the game it copies
  const src = c.remix_of && version === 1 ? await one('select code from builds where coin=$1 order by version desc limit 1', c.remix_of) : null;
  const pay = async usd => { spent += usd; await q('update coins set spent_usd=spent_usd+$2, balance_usd=balance_usd-$2 where id=$1', c.id, usd); };
  let lead = '', checks = '', chat = [];
  const call = async opts => {
    if (spent >= budget) throw new Error('Out of budget for this build.');
    // never ask for more output than the money left can buy
    const max = Math.max(4000, Math.min(40_000, Math.floor((budget - spent) / current().output * 1e6)));
    opens(c.id, 'game.js');
    try { const r = await ask(chat, { max, effort: EFFORT, onText: t => typed(c.id, t), ...opts }); await pay(r.cost); chat.push({ role: 'assistant', content: r.text }); return r.text; }
    catch (e) { if (e.cost) await pay(e.cost); throw e; }
  };
  try {
    // a recreation that starts from a post: Claude studies it first and writes the idea the build starts from
    if (c.remix_src && version === 1 && c.world === 'custom' && !c.world_idea) {
      await log(c.id, 'stage', 'scout:1'); let post = {}; try { post = JSON.parse(c.remix_src) || {}; } catch {}
      const r = await scout(post, c.remix_ask, { budget: Math.min(.4, budget / 3), say: (step, text) => log(c.id, 'scout', JSON.stringify({ step, text })), frame: (jpeg, url, who) => screen(c.id, who)(jpeg, url) }).catch(async e => { if (e.cost) await pay(e.cost); throw e; });
      await pay(r.cost); if (c.name !== 'New game') r.name = c.name; /* the first reply on X already gave it this name */ Object.assign(c, { name: r.name, prompt: r.prompt, world: r.world, world_idea: r.world_idea, ride: r.ride });
      await q('update coins set name=$2, prompt=$3, world=$4, world_idea=$5, ride=$6 where id=$1', c.id, r.name, r.prompt, r.world, r.world_idea, r.ride); 
      // a fighting game uses the kit's drawn fighters, and gets its own stage drawn before a line of code is written
      if (r.stage) { await log(c.id, 'stage', 'art:1'); for (const k of ['kira', 'dax']) await log(c.id, 'art', JSON.stringify({ slot: k, name: k === 'kira' ? 'Kira, from the art kit' : 'Dax, from the art kit' }));
        try { const a = await draw(stageAsk(r.stage), '21:9'); await pay(a.cost); await saveArt(c.id, 'stage', a); await log(c.id, 'art', JSON.stringify({ slot: 'stage', name: 'The stage, drawn for this game' })); } catch (e) { console.error('art', c.id, e.message); if (/out of credit/i.test(e.message)) throw e; }
        c.prompt += '\nKind: fighter.'; await q('update coins set prompt=$2 where id=$1', c.id, c.prompt); }
    }
    const arts = await artOf(c.id), art = arts.length ? Object.fromEntries(arts.map(s => [s, `/art/${c.id}/${s}`])) : null, fight = /\nKind: fighter\.$/.test(c.prompt);
    // the plan comes first: a short design note the build has to follow and the review checks against. A prepared game already has one.
    if (PLAN && !(version === 1 && c.prep)) { await log(c.id, 'stage', `plan:${version}`); opens(c.id, 'plan.md'); try { const r = await ask([{ role: 'user', content: planAsk(c, version, old ? focusOf(c.version) : null, src ? c.remix_ask : req?.body, last?.plan) }], { max: 1200, effort: 'low', onText: t => typed(c.id, t) }); await pay(r.cost); lead = r.text.trim().slice(0, 1600); checks = lead.match(/^\s*CHECKS:\s*(.+)$/m)?.[1]?.trim().slice(0, 400) || '';  } catch (e) { if (e.cost) await pay(e.cost); if (/out of credit|API key/i.test(e.message)) throw e; } }
    const planned = lead ? `\nYour build plan for this version, written as design lead. Build all of it:\n<request>${lead}</request>` : '';
    const brief = src ? remixBrief(c, src.code, lead) : old ? update({ ...c, devAsked: !!req?.dev }, old, req?.body, last.plan, [layoutNote(laid), liveNote(liveOf(c))].filter(Boolean).join('\n')) + planned : firstBuild(c) + (c.remix_src ? ORIGINAL : '') + (fight ? FIGHT : '') + planned;
    // a look the launcher showed us goes in with the brief, when the model can see pictures
    chat = [{ role: 'system', content: SYSTEM }, { role: 'user', content: c.style && current().sees ? [{ type: 'text', text: brief + STYLE }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${c.style}`, detail: 'low' } }] : brief }];
    await log(c.id, 'stage', `write:${version}`);
    // a coin launched with a prepared game starts on it: no Grok call, no rewrite by the critic
    const prep = version === 1 ? prepOf(c.prep) : null;
    let got = prep ? { code: prep.code, note: prep.note, plan: prep.plan, scene: prep.scene } : readReply(await call());
    for (let tries = 0; ; tries++) {
      const problem = checkGame(got.code); if (!problem) break;
      if (tries === 2) throw new Error(problem);
      await log(c.id, 'stage', `fix:${problem}`); chat.push({ role: 'user', content: got.code ? `${problem}\nReturn the NOTE line and the complete fixed file.` : 'Your reply had no finished ```js block, most likely because it ran out of room. Plan briefly, then return the NOTE line and the complete file, kept compact.' }); got = readReply(await call(got.code ? {} : { effort: 'low' }));
    }
    ({ code, note, plan, scene } = got);
    let clean = !canPlaytest();
    if (prep) { if (canPlaytest()) { await log(c.id, 'stage', 'test:1'); pending.set(c.id, { code, title: c.name, art }); const t = await playtest(`${base}/draft/${c.id}`, screen(c.id, "Grok"), !!c.remix_by).catch(() => ({ errors: ['x'], shots: [] })); if (!t.errors.length) poster = t.shots[1]; } clean = true; }
    for (let round = 0; round < 3 && !prep; round++) {
      let t = { errors: [], shots: [] };
      if (canPlaytest()) { await log(c.id, 'stage', `test:${round + 1}`); pending.set(c.id, { code, title: c.name, art }); t = await playtest(`${base}/draft/${c.id}`, screen(c.id, "Grok"), !!c.remix_by); clean = !t.errors.length; if (clean) poster = t.shots[1]; }
      if (round === 2 || (round && clean) || spent > budget * .8) break;
      const show = t.shots.length > 0 && current().sees, say = critic(t.errors, show, round === 0 ? checks : '');
      chat.push({ role: 'user', content: show ? [{ type: 'text', text: say }, ...t.shots.map(url => ({ type: 'image_url', image_url: { url, detail: 'low' } }))] : say });
      const reply = await call(); if (/^\s*LGTM/.test(reply)) break;
      const fix = readReply(reply); if (checkGame(fix.code)) break;
      code = fix.code; note = note || fix.note; plan = fix.plan || plan; scene = fix.scene || scene; clean = !canPlaytest(); await log(c.id, 'stage', `polish:${round + 1}`);
    }
    if (!clean) { // the last fix was never run, so run it before anyone plays it
      pending.set(c.id, { code, title: c.name, art }); const t = await playtest(`${base}/draft/${c.id}`, screen(c.id, "Grok"), !!c.remix_by); if (t.errors.length) throw new Error(`Play-test failed: ${t.errors[0]}`); poster = t.shots[1];
    }
    await q('insert into builds(coin,version,code,note,cost,plan,scene) values($1,$2,$3,$4,$5,$6,$7)', c.id, version, code, note, spent, plan || null, scene || null);
    if (req) await q('update requests set done=$2 where id=$1', req.id, version);
    if (laid.length) await q('update coins set layout=null, layout_v=null where id=$1 and layout_v=$2', c.id, c.version); // now written into the code
    await q(`update coins set status='live', version=$2, poster=coalesce($3,poster), error=null, fails=0, next_build=now()+$4*interval '1 minute' where id=$1`, c.id, version, poster || null, prep ? 360 : waitMinutes(c.balance_usd - spent));
    desks.delete(c.id); frames.delete(c.id);
    if (c.remix_by && !c.image && poster) await q('update coins set image=$2 where id=$1', c.id, String(poster).replace(/^data:[^,]+,/, ''));
    if (c.remix_by) { await q('update coins set balance_usd=0 where id=$1', c.id); remixDone?.({ ...c, version }).catch(() => {}); } // a recreation gets one build
    await log(c.id, 'ship', JSON.stringify({ version, note: note || `Version ${version} is up.`, cost: +spent.toFixed(2) }));
    cardFor(c.id).catch(e => console.error('card', c.id, e.message)); // the link preview for this version
    // a game gets its opening cutscene with version 1, and a new one each time the Look focus comes round
    const reel = prep ? trailerOf(prep) : null;
    if (reel) { await q('insert into cutscenes(coin,video) values($1,$2) on conflict (coin) do update set video=$2, created=now()', c.id, reel.toString('base64')); await q('update coins set cutscene_v=cutscene_v+1, cut_line=$2 where id=$1', c.id, prep.line || null); await log(c.id, 'scene', JSON.stringify({ version, state: 'done' })); }
    else if (scene && !c.prep && !c.remix_by && (!c.cutscene_v || version % 5 === 4)) film({ ...c, version }, scene).catch(e => console.error('cutscene', c.id, e.message));
  } catch (e) {
    // an empty OpenRouter account is the site's problem, not this game's: no strike against the coin, and it tries again soon
    const ours = /out of credit|API key/i.test(e.message), fails = ours ? c.fails : c.fails + 1;
    await q(`update coins set status=$2, error=$3, fails=$4, next_build=now()+$5*interval '1 minute' where id=$1`, c.id, c.version ? 'live' : 'queued', e.message.slice(0, 300), fails, ours ? 15 : 5 * 4 ** Math.min(fails, 4));
    await log(c.id, 'fail', e.message); console.error('build failed', c.id, e.message.slice(0, 200));
  } finally { pending.delete(c.id); }
}

// ---- the Studio's instant work: nothing here waits for a build ----
const charge = (id, usd) => q('update coins set spent_usd=spent_usd+$2, balance_usd=balance_usd-$2 where id=$1', id, usd);
const needFuel = c => { if (c.balance_usd < .1) throw Object.assign(new Error(c.hidden && c.mint_secret ? 'The agent is out of fuel. Send SOL to its wallet to fill it back up.' : 'The agent is out of fuel. Trading fills it back up.'), { status: 402 }); };
// Ask for JSON, check it, and try once more if it does not pass.
async function askJson(c, prompt, tidy, max) { let cost = 0; for (let i = 0; i < 2; i++) { const r = await ask([{ role: 'user', content: i ? `${prompt}\nYour last reply was not valid JSON in that shape. Reply with the JSON object only.` : prompt }], { effort: 'low', max }); cost += r.cost; const v = tidy(readJson(r.text)); if (v) { await charge(c.id, cost); return { v, cost }; } } await charge(c.id, cost); throw Object.assign(new Error('The agent could not draw that one. Try describing it another way.'), { status: 502 }); }
const saveLive = (id, live) => q('update coins set live=$2 where id=$1', id, JSON.stringify(live));
// One prop from a sentence. With a slug it reworks an item that already exists, and every copy in the level changes with it.
export async function makeItem(c, want, slug = null) {
  needFuel(c); let live = liveOf(c); const old = slug && live.items[slug] ? live.items[slug] : null; if (!old && Object.keys(live.items).length >= MAX_ITEMS) throw Object.assign(new Error(`A game can hold ${MAX_ITEMS} made items. Remove one first.`), { status: 409 });
  const { v: item, cost } = await askJson(c, itemAsk(c, want, old), tidyItem, 3500);
  live = liveOf(await one('select live from coins where id=$1', c.id)); let key = old ? slug : slugOf(item.name) || 'item'; if (!old) { const base = key; for (let n = 2; live.items[key]; n++) key = `${base.slice(0, 21)}-${n}`; }
  live.items[key] = item; await saveLive(c.id, live); return { slug: key, item, cost };
}
export async function makeMusic(c, want) { needFuel(c); const { v: music, cost } = await askJson(c, musicAsk(c, want), tidyMusic, 2500), live = liveOf(await one('select live from coins where id=$1', c.id)); live.music = music; await saveLive(c.id, live); return { music, cost }; }
// The Studio chat. One short Grok call per message, paid from the coin's fuel. Action lines at the end are carried out: ITEM, CHANGE, CAMERA and MUSIC on the spot, BUILD as the launcher's next request.
const ACTS = /^\s*(BUILD|ITEM|CHANGE|CAMERA|MUSIC|PLACE|SELECTED|LEVEL|SHOW):\s*(.*)$/, KIT_THINGS = ['rock', 'tree', 'gem', 'cell', 'gate', 'dome', 'rocket', 'finish'], HANDS = { SELECTED: ['remove', 'bigger', 'smaller', 'turn', 'copy'], LEVEL: ['new', 'next', 'back'], SHOW: ['play', 'edit'] }, LIMIT = { PLACE: 4, SELECTED: 3, LEVEL: 1, SHOW: 1 };
export const readChat = text => { const acts = { items: [], hands: [] }, keep = []; for (const l of text.trim().split('\n')) { const m = ACTS.exec(l); if (!m) { keep.push(l); continue; } const v = m[2].trim().slice(0, 280);
    // things done with the editor's own hands: placing, changing the selection, levels, play or edit
    if (LIMIT[m[1]]) { if (acts.hands.filter(h => h.kind === m[1]).length >= LIMIT[m[1]]) continue; if (m[1] === 'PLACE') { const p = /^(\d{1,2})?\s*(?:x|×)?\s*(.{2,60})$/i.exec(v); if (p) acts.hands.push({ kind: 'PLACE', n: Math.max(1, Math.min(12, +p[1] || 1)), thing: p[2].toLowerCase().replace(/[^a-z0-9 -]/g, '').trim() }); } else { const w = v.toLowerCase().split(/[^a-z]/)[0]; if (HANDS[m[1]].includes(w)) acts.hands.push({ kind: m[1], do: w }); } continue; }
    if (m[1] === 'ITEM') { if (v.length > 3 && acts.items.length < 2) acts.items.push(v); } else if (m[1] === 'CAMERA') { const w = v.toLowerCase().split(/[^a-z]/)[0]; if (VIEWS.includes(w)) acts.camera = w; } else if (v.length > 3) acts[{ BUILD: 'order', CHANGE: 'change', MUSIC: 'music' }[m[1]]] = v; }
  const order = acts.order && acts.order.length > 8 ? acts.order : null, did = acts.items.length || acts.change || acts.camera || acts.music || acts.hands.length; return { reply: keep.join('\n').trim().slice(0, 1200) || (order ? 'Queued for the next version.' : did ? 'Done.' : 'Say that again?'), ...acts, order }; };
const studioNote = (live, picked) => [liveNote(live) || 'Nothing made in the Studio yet.', `Camera: ${live.camera.view} view.`, picked?.model ? `The launcher has this selected in the editor: ${picked.model.startsWith('x:') && live.items[picked.model.slice(2)] ? `their item "${live.items[picked.model.slice(2)].name}"` : `a ${picked.model} from the game`}.` : 'Nothing is selected in the editor.'].join('\n');
export async function chat(c, message, picked = null) {
  needFuel(c); const live = liveOf(c), sel = typeof picked?.model === 'string' ? { model: picked.model.slice(0, 40) } : null;
  const last = c.version ? await one('select code, plan from builds where coin=$1 and version=$2', c.id, c.version) : null, past = (await q('select role, body from chat where coin=$1 order by id desc limit 12', c.id)).reverse();
  const r = await ask([{ role: 'system', content: CHAT }, { role: 'user', content: chatContext(c, last?.code, last?.plan, studioNote(live, sel)) }, { role: 'assistant', content: 'Got it. I have the game open.' }, ...past.map(m => ({ role: m.role === 'dev' ? 'user' : 'assistant', content: m.body })), { role: 'user', content: message }], { effort: 'low', max: 1500 });
  await charge(c.id, r.cost); let cost = r.cost;
  const a = readChat(r.text), did = { items: [], notes: [], ops: [] }; let request = null;
  if (a.order) { request = await one('insert into requests(coin,wallet,body,dev) values($1,$2,$3,true) returning id,wallet,body,done,created', c.id, c.creator, a.order); await q('insert into votes values($1,$2)', request.id, c.creator); }
  await q(`insert into chat(coin,role,body) values($1,'dev',$2),($1,'agent',$3)`, c.id, message, a.reply);
  const fresh = async () => ({ ...c, ...(await one('select live, balance_usd from coins where id=$1', c.id)) });
  try {
    if (a.camera) { const l = liveOf(await fresh()); l.camera = { ...l.camera, view: a.camera }; await saveLive(c.id, l); did.camera = l.camera; }
    const slug = sel?.model.startsWith('x:') ? sel.model.slice(2) : null;
    if (a.change && slug && live.items[slug]) { const m = await makeItem(await fresh(), a.change, slug); cost += m.cost; did.items.push({ slug: m.slug, item: m.item, place: false }); }
    for (const want of a.items) { const m = await makeItem(await fresh(), want); cost += m.cost; did.items.push({ slug: m.slug, item: m.item, place: true }); }
    if (a.music) { const m = await makeMusic(await fresh(), a.music); cost += m.cost; did.music = m.music; }
    // the editor carries these out in front of the launcher; every one is a word from a short list or an item this game owns
    const made = Object.entries(liveOf(await fresh()).items), named = t => made.find(([, i]) => i.name.toLowerCase() === t) || made.find(([, i]) => i.name.toLowerCase().includes(t) || t.includes(i.name.toLowerCase()));
    for (const h of a.hands) {
      if (h.kind === 'PLACE') { const kit = KIT_THINGS.find(k => h.thing === k || h.thing === k + 's' || h.thing.split(' ').includes(k) || h.thing.split(' ').includes(k + 's')), own = named(h.thing); if (own || kit) did.ops.push({ op: 'add', model: own ? 'x:' + own[0] : kit, n: h.n, name: own ? own[1].name : kit }); else did.notes.push(`Nothing called "${h.thing}" is in this game yet.`); }
      else if (h.kind === 'SELECTED') { if (sel) did.ops.push({ op: h.do }); else did.notes.push('Nothing is selected, so there was nothing to change.'); }
      else did.ops.push({ op: h.kind === 'LEVEL' ? 'level' : 'show', v: h.do });
    }
  } catch (e) { did.notes.push(e.message); }
  return { reply: a.reply, request: request && { ...request, votes: 1 }, did, cost };
}
const filming = new Set(); let keyBadUntil = 0;
export async function film(c, scene, asked = false) {
  if (!hasVideo() || filming.has(c.id) || (!asked && Date.now() < keyBadUntil)) return; await q('update coins set cutscene_try=now() where id=$1', c.id); const left = (await one('select balance_usd from coins where id=$1', c.id)).balance_usd; if (left < CLIP_USD() + MIN_BUILD) return;
  filming.add(c.id);
  try {
    await log(c.id, 'scene', JSON.stringify({ version: c.version, state: 'filming' }));
    const world = c.world === 'custom' ? c.world_idea : { meadow: 'rolling green hills with tall grass, oak trees and a windmill under a blue sky', mars: 'a red desert planet', neon: 'a rain-slick neon city at night', reef: 'a deep coral reef', ice: 'an ice moon under an aurora', orbit: 'open space above a planet' }[c.world];
    // the words on screen are laid over the clip by the site, so the film itself stays clean
    let line = ''; try { const r = await ask([{ role: 'user', content: titleAsk(c) }], { effort: 'low', max: 400 }); await q('update coins set spent_usd=spent_usd+$2, balance_usd=balance_usd-$2 where id=$1', c.id, r.cost); line = r.text.trim().split('\n')[0].replace(/^["“'`]+|["”'`.]+$/g, '').replace(/[<>]/g, '').slice(0, 60); } catch {}
    const { buf, cost, by } = await makeClip(`Opening shot of a video game trailer. Setting: ${world}. ${scene} One continuous take with a slow, deliberate camera move that ends on the hero framed large. Wide cinematic lens, shallow depth of field, volumetric light, haze and particles in the air, strong rim light, rich contrast. Stylised high-end 3D game cinematic look. No text, no captions, no logos, no watermarks, no interface.`, `${c.id}-${c.version}`);
    await q('insert into cutscenes(coin,video) values($1,$2) on conflict (coin) do update set video=$2, created=now()', c.id, buf.toString('base64'));
    await q('update coins set cutscene_v=cutscene_v+1, cut_line=$3, spent_usd=spent_usd+$2, balance_usd=balance_usd-$2 where id=$1', c.id, cost, line || null);
    await log(c.id, 'scene', JSON.stringify({ version: c.version, state: 'done', cost: +cost.toFixed(2), by }));
  } catch (e) {
    // a bad API key is the site's problem, not this coin's: say so in the server log, pause all filming for a while, and leave the coin free to try again
    if (/API key/.test(e.message)) { keyBadUntil = Date.now() + 20 * 60_000; console.error('cutscene', e.message); await q('update coins set cutscene_try=null where id=$1', c.id); if (asked) await log(c.id, 'fail', 'Cutscene: the video service is not connected properly yet.'); }
    else await log(c.id, 'fail', `Cutscene: ${e.message}`);
  } finally { filming.delete(c.id); }
}

// Games that shipped before cutscenes existed get one too: one coin at a time, and a failed try waits six hours before the next.
async function backfill() {
  if (!hasVideo() || !hasKey() || filming.size || Date.now() < keyBadUntil) return;
  const c = await one(`select c.* from coins c where c.version>0 and c.cutscene_v=0 and c.status in ('live','asleep','building') and c.balance_usd>=$1 and (c.cutscene_try is null or c.cutscene_try<now()-interval '6 hours') order by c.balance_usd desc limit 1`, CLIP_USD() + MIN_BUILD + .1); if (!c) return;
  await q('update coins set cutscene_try=now() where id=$1', c.id);
  const last = await one('select scene, note from builds where coin=$1 and version=$2', c.id, c.version); let scene = last?.scene;
  if (!scene) { const r = await ask([{ role: 'user', content: sceneAsk(c, last?.note) }], { effort: 'low', max: 800 }); await q('update coins set spent_usd=spent_usd+$2, balance_usd=balance_usd-$2 where id=$1', c.id, r.cost); scene = r.text.trim().replace(/^SCENE:\s*/i, '').replace(/^["“]|["”]$/g, '').slice(0, 400); }
  if (scene.length > 20) await film(c, scene);
}

export function startAgents(base) {
  let leader = false;
  const tick = async () => {
    const now = await lead();
    // a restart kills running builds, so the new leader puts them back in the queue
    if (now && !leader) await q(`update coins set status=case when version>0 then 'live' else 'queued' end where status='building'`);
    leader = now; if (!leader || !hasKey() || busy.size > PARALLEL) return;
    const due = await q(`select c.* from coins c where c.status in ('queued','live','asleep') and (not $4 or c.remix_by is not null or c.version=0) and (
        (c.status='queued' and (c.next_build is null or c.next_build<now())) or
        (c.version>0 and c.fails>0 and c.next_build<now()) or
        (c.version>0 and c.fails=0 and (c.error is null or c.next_build is null or c.next_build<now()) and c.remix_by is null and not (c.hidden and c.mint_secret is not null) and not exists(select 1 from builds b where b.coin=c.id and b.created>now()-(case when c.balance_usd>=20 then $2::float8 when c.balance_usd>=8 then $2::float8*3 when c.balance_usd>=3 then 120 else $3::float8 end)*interval '1 minute')) or
        (c.version>0 and c.fails=0 and (c.error is null or c.next_build is null or c.next_build<now()) and c.remix_by is null and exists(select 1 from requests r where r.coin=c.id and r.done is null and r.dev) and not exists(select 1 from builds b where b.coin=c.id and b.created>now()-interval '2 minutes')) or
        (c.version>0 and c.fails=0 and (c.error is null or c.next_build is null or c.next_build<now()) and c.remix_by is null and exists(select 1 from requests r where r.coin=c.id and r.done is null) and not exists(select 1 from builds b where b.coin=c.id and b.created>now()-$1*interval '1 minute')))
      order by (c.status='queued' and c.remix_by is not null) desc, (c.status='queued') desc, c.next_build nulls first limit 20`, GAP_MIN, FAST_MIN, EVERY_H * 60, COINS_PAUSED);
    for (const c of due) {
      // a request from X gets a place of its own, so nobody waits for the coin games to finish
      if (busy.size > PARALLEL) break; if (busy.has(c.id) || (!c.remix_by && busy.size >= (COINS_PAUSED ? 1 : PARALLEL))) continue;
      // a prepared first version costs nothing, so it ships even before the agent has fuel
      if (c.balance_usd < MIN_BUILD && !(c.prep && c.version === 0)) { if (c.status === 'live') { await q(`update coins set status='asleep' where id=$1`, c.id); await log(c.id, 'sleep', c.hidden && c.mint_secret ? 'Out of fuel. Send SOL to the agent wallet to wake it up.' : 'Out of fuel. Trading wakes it up.'); } continue; }
      busy.add(c.id); await q(`update coins set status='building' where id=$1`, c.id);
      build({ ...c, status: 'building' }, base).catch(e => console.error('build', c.id, e)).finally(() => busy.delete(c.id));
    }
  };
  const loop = (fn, ms, name) => { const go = () => fn().catch(e => console.error(name, e.message)).finally(() => setTimeout(go, ms)); go(); };
  loop(tick, 10_000, 'agents'); loop(async () => { if (leader) await sweep(log); }, +(process.env.SWEEP_MINUTES || 5) * 60_000, 'fees'); loop(async () => { if (leader && !COINS_PAUSED) await backfill(); }, 45_000, 'cutscenes'); loop(async () => { if (leader) await reveal(log); }, 20_000, 'reveal');
  setTimeout(() => loop(async () => { if (leader && !busy.size) await filmNext(base, () => !busy.size); }, 15_000, 'clips'), 60_000).unref(); // after a start, visitors come first
}
