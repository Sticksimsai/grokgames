// Runs the whole build loop against a fake Grok, and the launch transaction offline. No network, no keys, no chain.
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import { readFileSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { createRequire } from 'node:module';
const need = createRequire(import.meta.url), { Transaction, Keypair, SystemProgram, ComputeBudgetProgram } = need('@solana/web3.js');
const good = readFileSync(new URL('../samples/dust-run.js', import.meta.url), 'utf8'), asked = [];
const script = ['NOTE: first go\n```js\nimport x from "y";\n' + good + '\n```', 'NOTE: Rover, dunes, ten cells.\n```js\n' + good + '\n```', 'LGTM', 'NOTE: Added a boss.\n```js\n' + good.replace('time = 95', 'time = 80') + '\n```', 'LGTM'];
const m = (id, created, out = 6e-6) => ({ id, name: 'xAI: ' + id.split('/')[1], created, context_length: 5e5, architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] }, pricing: { prompt: '0.000002', completion: String(out), input_cache_read: '0.0000005' } });
const LIST = [m('x-ai/grok-4.20', 10), m('x-ai/grok-4.7', 30), m('x-ai/grok-4.7-fast', 40), m('openai/gpt-9', 99), { ...m('anthropic/claude-sonnet-5.6', 50, 15e-6), name: 'Anthropic: Claude Sonnet 5.6' }, m('anthropic/claude-sonnet-5.6-fast', 60)];
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', drawn = [];
const fake = http.createServer(async (req, res) => { if (req.url === '/models') return res.end(JSON.stringify({ data: LIST })); if (req.url === '/images/models') return res.end(JSON.stringify({ data: [{ id: 'other/painter' }, { id: 'x-ai/grok-imagine-image' }] })); if (req.url === '/images') { let b = ''; for await (const c of req) b += c; drawn.push(JSON.parse(b)); return res.end(JSON.stringify({ data: [{ b64_json: PNG, media_type: 'image/png' }], usage: { cost: .04 } })); } let b = ''; for await (const c of req) b += c; asked.push(JSON.parse(b)); const t = script.shift(); res.writeHead(200, { 'content-type': 'text/event-stream' }); for (let i = 0; i < t.length; i += 500) res.write(`: OPENROUTER PROCESSING\n\ndata: ${JSON.stringify({ choices: [{ delta: { content: t.slice(i, i + 500) } }] })}\n\n`); res.end(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 20000, completion_tokens: 5000, cost: .055 } })}\n\ndata: [DONE]\n\n`); });
await new Promise(r => fake.listen(0, r));
Object.assign(process.env, { OPENROUTER_BASE_URL: `http://localhost:${fake.address().port}`, OPENROUTER_API_KEY: 'test', WALLET_SECRET: 'test-secret', BUILD_PLAN: '0', DATA_DIR: mkdtempSync(tmpdir() + '/hf'), DATABASE_URL: '', CHROME_PATH: '/nope' });
const { q, one } = await import('../lib/db.js'), { build, watch } = await import('../lib/agent.js'), { checkGame, composeGame } = await import('../lib/compose.js'), { costOf, newest, current } = await import('../lib/grok.js'), sol = await import('../lib/solana.js');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
process.env.CHROME_PATH = '';

test('game checks', () => {
  assert.equal(checkGame(good), null); assert.match(checkGame('boot({}, g => { ' + ' '.repeat(200) + 'fetch("/x") })'), /fetch/); assert.match(checkGame('boot({}, g => {' + ' '.repeat(220)), /Syntax/);
  assert.ok(!composeGame('const a = "</script><script>x";').includes('</script><script>x'));
});
test('cost of a call', () => near(costOf({ prompt_tokens: 50000, completion_tokens: 5000, prompt_tokens_details: { cached_tokens: 40000 } }), .02 + .02 + .03));
test('picks the newest flagship Grok and moves up by itself', () => { assert.equal(newest(LIST).id, 'x-ai/grok-4.7'); assert.equal(newest([...LIST, m('x-ai/grok-5', 50)]).id, 'x-ai/grok-5'); });
test('agent fixes a bad script, ships, then builds the top request', async () => {
  await q(`insert into coins(id,name,ticker,prompt,world,ride,creator,agent,agent_secret,status,balance_usd) values('aaaaaaaaaaaa','Dust','DUST','rover game','mars','rover','w','a','s','queued',5)`);
  let streamed = ''; watch('aaaaaaaaaaaa', (k, d) => { if (k === 'code') streamed += d; });
  await build(await one('select * from coins'), 'http://x'); let c = await one('select * from coins'); assert.equal(c.error, null); assert.equal(asked[0].model, 'x-ai/grok-4.7'); assert.equal(c.version, 1); assert.equal(c.status, 'live'); near(c.spent_usd, 3 * .055); near(c.balance_usd, 5 - 3 * .055); assert.ok(streamed.includes('boot(')); assert.match(asked[1].messages.at(-1).content, /Syntax|import/);
  const r = await one(`insert into requests(coin,wallet,body) values('aaaaaaaaaaaa','w','add a boss') returning *`); await build(c, 'http://x'); c = await one('select * from coins'); assert.equal(c.version, 2); assert.equal((await one('select done from requests where id=$1', r.id)).done, 2); assert.match(asked[3].messages[1].content, /add a boss/);
});
test('a build stops at its budget', async () => {
  script.push('NOTE: x\n```js\nbroken(\n```', 'NOTE: y\n```js\n' + good + '\n```'); await q(`update coins set balance_usd=.05`); await build(await one('select * from coins'), 'http://x'); const c = await one('select * from coins'); assert.match(c.error, /budget/); assert.equal(c.version, 2); assert.equal(script.length, 1);
});
test('launch transaction: fits, pays the agent, and refuses tampering', async () => {
  const user = Keypair.generate(), mint = sol.newWallet(), agent = sol.newWallet(), args = { name: 'X'.repeat(32), ticker: 'ABCDEFGHIJ', uri: 'https://grok-games-studios.onrender.com/meta/aaaaaaaaaaaa.json', mint: mint.address, creator: user.publicKey.toBase58(), agent: agent.address };
  const { tx, message } = await sol.launchTx(args, Keypair.generate().publicKey.toBase58()), sign = t => { t.partialSign(user); return t.serialize({ requireAllSignatures: false }).toString('base64'); };
  const done = sol.finishTx(sign(Transaction.from(Buffer.from(tx, 'base64'))), message, mint.secret); assert.ok(done.serialize().length <= 1232); assert.equal(done.instructions[3].keys[1].pubkey.toBase58(), agent.address);
  const extra = Transaction.from(Buffer.from(tx, 'base64')); extra.add(ComputeBudgetProgram.setLoadedAccountsDataSizeLimit?.({ bytes: 1e6 }) || SystemProgram.transfer({ fromPubkey: user.publicKey, toPubkey: user.publicKey, lamports: 1 })); assert.ok(sol.finishTx(sign(extra), message, mint.secret));
  const bad = Transaction.from(Buffer.from(tx, 'base64')); bad.instructions[3] = SystemProgram.transfer({ fromPubkey: user.publicKey, toPubkey: Keypair.generate().publicKey, lamports: 1 }); assert.throws(() => sol.finishTx(sign(bad), message, mint.secret), /not the one/);
});
test('the agent loop picks up a queued coin by itself', async () => {
  const { startAgents } = await import('../lib/agent.js'); script.length = 0; script.push('NOTE: Auto.\n```js\n' + good + '\n```', 'LGTM');
  await q(`insert into coins(id,name,ticker,prompt,world,ride,creator,agent,agent_secret,status,balance_usd) values('bbbbbbbbbbbb','Auto','AUTO','rover game','mars','rover','w','a','s','queued',5)`);
  startAgents('http://x'); let c; for (let i = 0; i < 40; i++) { c = await one(`select * from coins where id='bbbbbbbbbbbb'`); if (c.version) break; await new Promise(r => setTimeout(r, 250)); }
  assert.equal(c.version, 1); assert.equal(c.status, 'live');
});
test.after(() => { fake.close(); setTimeout(() => process.exit(), 200); });

test('updates: the agent carries its own plan forward, rotates focus, and builds sooner with more fuel', async () => {
  const { readReply, waitMinutes } = await import('../lib/agent.js'), { update, focusOf } = await import('../lib/prompts.js');
  const r = readReply('NOTE: added drones\nNEXT: give the drones a boss\n```js\n' + 'x'.repeat(300) + '\n```');
  assert.equal(r.note, 'added drones'); assert.equal(r.plan, 'give the drones a boss');
  assert.notEqual(focusOf(1)[0], focusOf(2)[0]); assert.equal(focusOf(1)[0], focusOf(6)[0]);
  const p = update({ version: 3, prompt: 'rovers' }, 'boot()', null, 'give the drones a boss'); assert.match(p, /give the drones a boss/); assert.match(p, new RegExp(focusOf(3)[0]));
  assert.ok(waitMinutes(30) < waitMinutes(10) && waitMinutes(10) < waitMinutes(4) && waitMinutes(4) < waitMinutes(1));
});

test('cutscene: submits to Higgsfield, polls, downloads the MP4, and refuses a status link on another host', async () => {
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(4000)]); let polls = 0, seen = null, evil = false;
  const srv = http.createServer((req, res) => { const base = `http://127.0.0.1:${srv.address().port}`; let body = ''; req.on('data', d => body += d); req.on('end', () => {
    if (req.method === 'POST') { seen = { auth: req.headers.authorization, key: req.headers['idempotency-key'], body: JSON.parse(body), path: req.url }; return res.end(JSON.stringify({ status: 'queued', request_id: 'r1', status_url: evil ? 'http://example.invalid/requests/r1/status' : `${base}/requests/r1/status` })); }
    if (req.url === '/requests/r1/status') return res.end(JSON.stringify(++polls < 3 ? { status: 'in_progress' } : { status: 'completed', video: { url: `${base}/out.mp4` } }));
    res.end(mp4); }); }); await new Promise(r => srv.listen(0, r));
  Object.assign(process.env, { HIGGSFIELD_BASE: `http://127.0.0.1:${srv.address().port}`, HIGGSFIELD_KEY_ID: 'id', HIGGSFIELD_KEY_SECRET: 'sec', HIGGSFIELD_POLL_MS: '5' });
  const { cutscene, hasHiggs, SCENE_USD } = await import('../lib/higgs.js'); assert.ok(hasHiggs());
  const buf = await cutscene('A rover crests a dune at dusk.', 'abc-1'); assert.equal(buf.length, mp4.length); assert.equal(seen.auth, 'Key id:sec'); assert.equal(seen.key, 'abc-1'); assert.equal(seen.body.duration, 6); assert.equal(seen.path, '/meta/muse-video-2.0/text-to-video'); assert.ok(SCENE_USD > 0 && SCENE_USD < 2);
  evil = true; await assert.rejects(cutscene('x', 'abc-2'), /another host/); srv.close();
  const { readReply } = await import('../lib/agent.js'); assert.equal(readReply('NOTE: a\nNEXT: b\nSCENE: A rover crests a dune.\n```js\n' + 'x'.repeat(300) + '\n```').scene, 'A rover crests a dune.');
});

test('studio: chat replies split into talk and a build order, and a hand-made layout turns into instructions', async () => {
  const { readChat } = await import('../lib/agent.js'), { layoutNote, update } = await import('../lib/prompts.js');
  const a = readChat('Sure, drones get quicker.\nBUILD: Raise drone speed from 14 to 20 and add a shielded boss on wave five.'); assert.equal(a.reply, 'Sure, drones get quicker.'); assert.match(a.order, /shielded boss/);
  const b = readChat('They chase whatever you are towing.'); assert.equal(b.order, null); assert.match(b.reply, /towing/);
  const note = layoutNote([{ i: 0, m: 'rover', from: [0, 0], p: [10, 1, -12], r: 1, s: 2 }, { i: 3, del: 1, m: 'cell' }, { add: 'gate', c: '#ff5ad0', p: [4, 0, -30], r: 0, s: 1 }]);
  assert.match(note, /rover that is number 1/); assert.match(note, /remove the cell that is number 4/); assert.match(note, /add a gate colored #ff5ad0/); assert.equal(layoutNote([]), '');
  assert.match(update({ version: 2, prompt: 'x', devAsked: true }, 'boot()', 'faster drones', null, note), /comes from the launcher/);
});

test('studio v2: items, music and levels are checked before they are stored, and chat lines turn into instant actions', async () => {
  const { tidyItem, tidyMusic, tidyLive, readJson, liveOf, liveEmpty, liveNote } = await import('../lib/live.js'), { readChat } = await import('../lib/agent.js');
  const item = tidyItem(readJson('```json\n{"name":"Health <b>pack","parts":[{"shape":"box","size":[1,1,1],"at":[0,0.5,0],"color":"#FF0000","look":"glow"},{"shape":"blob","size":[9999,1,"x"],"color":"red"}],"spin":9000,"does":"heal","amount":500,"light":"javascript:1"}\n```'));
  assert.equal(item.name, 'Health bpack'); assert.equal(item.parts.length, 2); assert.equal(item.parts[1].shape, 'box'); assert.deepEqual(item.parts[1].size, [1, 1, 1]); assert.equal(item.parts[1].color, '#b8bcc4'); assert.equal(item.spin, 360); assert.equal(item.amount, 100); assert.equal(item.light, null);
  assert.equal(tidyItem({ parts: [] }), null); assert.equal(tidyItem(readJson('no json here')), null);
  const m = tidyMusic({ bpm: 999, root: 45, scale: 'jazz', kick: 'x...x...x...x...zzzz', bass: [0, null, 3, 'a'], lead: [], pad: [0, 5] }); assert.equal(m.bpm, 180); assert.equal(m.scale, 'minor'); assert.equal(m.kick.length, 16); assert.equal(m.bass.length, 16); assert.equal(m.bass[3], null); assert.equal(m.lead.length, 32); assert.equal(tidyMusic({}), null);
  const old = { items: { 'health-pack': item }, music: m, camera: { view: 'third', zoom: 1 }, levels: [] };
  const live = tidyLive(old, { camera: { view: 'first', zoom: 9, fov: 10 }, levels: [{ name: 'Canyon', adds: [{ add: 'x:health-pack', p: [1, 2, 3], r: 0, s: 1 }, { add: 'finish', p: [0, 0, -50] }] }, { adds: [] }] });
  assert.deepEqual(live.camera, { view: 'first', zoom: 3, fov: 40 }); assert.equal(live.levels[1].name, 'Level 2'); assert.equal(live.levels[0].adds[1].s, 1); assert.equal(liveEmpty(live), false);
  assert.throws(() => tidyLive(old, { levels: [{ adds: [{ add: 'x:nope', p: [0, 0, 0] }] }] }), /not in this game/); assert.throws(() => tidyLive(old, { levels: [{ adds: [{ add: 'rock', p: [0, 'a', 0] }] }] }), /bad position/);
  const dropped = tidyLive(live, { dropItems: ['health-pack'], music: null }); assert.equal(dropped.music, null); assert.equal(dropped.levels[0].adds.length, 1); assert.deepEqual(Object.keys(dropped.items), []);
  assert.match(liveNote(live), /2 levels/); assert.match(liveNote(live), /first view/); assert.equal(liveEmpty(liveOf({ live: null })), true); assert.equal(liveEmpty(liveOf({ live: '{bad' })), true);
  const a = readChat('Done, and the boss is queued.\nITEM: A floating health pack that heals 25.\nCAMERA: first person\nMUSIC: tense synth chase\nBUILD: Add a shielded boss on wave five.');
  assert.equal(a.reply, 'Done, and the boss is queued.'); assert.deepEqual(a.items, ['A floating health pack that heals 25.']); assert.equal(a.camera, 'first'); assert.match(a.music, /tense/); assert.match(a.order, /boss/);
  assert.equal(readChat('CAMERA: sideways').camera, undefined); assert.equal(readChat('ITEM: a\nITEM: rock pile\nITEM: cactus tall\nITEM: barrel red').items.length, 2);
});

test('cutscenes: Grok video is submitted, polled and downloaded through OpenRouter, and Higgsfield takes over when it fails', async () => {
  const { createServer } = await import('node:http'), mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(4000)]); let polls = 0, sent = null, broken = false;
  const srv = createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { const j = o => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(o)); };
    if (q.method === 'POST' && q.url === '/videos') { if (broken) { r.statusCode = 404; return r.end('no provider'); } sent = { ...JSON.parse(b), auth: q.headers.authorization }; r.statusCode = 202; return j({ id: 'job_1', polling_url: '/api/v1/videos/job_1', status: 'pending' }); }
    if (q.url === '/videos/job_1') return j(++polls < 2 ? { id: 'job_1', status: 'in_progress' } : { id: 'job_1', status: 'completed', unsigned_urls: ['https://elsewhere.example/x.mp4'], usage: { cost: .42 } });
    if (q.url === '/videos/job_1/content') { r.setHeader('content-type', 'video/mp4'); return r.end(mp4); }
    if (q.method === 'POST') return j({ status: 'completed', status_url: `http://localhost:${srv.address().port}/requests/1/status`, video: { url: `http://localhost:${srv.address().port}/videos/job_1/content` } });
    r.statusCode = 404; r.end(); }); }).listen(0); await new Promise(ok => srv.once('listening', ok));
  const old = { ...process.env }; Object.assign(process.env, { OPENROUTER_BASE_URL: `http://localhost:${srv.address().port}`, OPENROUTER_API_KEY: 'k1', CUTSCENE_POLL_MS: '5', HIGGSFIELD_API_URL: `http://localhost:${srv.address().port}`, HIGGSFIELD_BASE_URL: `http://localhost:${srv.address().port}` }); delete process.env.HIGGSFIELD_KEY_ID; delete process.env.HF_API_KEY_ID;
  try { const { makeClip, viaGrok, hasVideo } = await import('../lib/video.js'); assert.equal(viaGrok(), true); assert.equal(hasVideo(), true);
    const r = await makeClip('A rover crests a dune.', 'abc-1'); assert.equal(r.by, 'grok'); assert.equal(r.cost, .42); assert.equal(r.buf.length, mp4.length); assert.equal(sent.model, 'x-ai/grok-imagine-video'); assert.equal(sent.auth, 'Bearer k1'); assert.equal(sent.aspect_ratio, '16:9'); assert.ok(polls >= 2);
    broken = true; await assert.rejects(makeClip('x', 'abc-2'), /Grok video 404/);
  } finally { srv.close(); for (const k of Object.keys(process.env)) if (!(k in old)) delete process.env[k]; Object.assign(process.env, old); }
});

test('studio before launch: the fuel payment creates no coin, the later launch asks for no second payment, and spoken orders turn into editor jobs', async () => {
  const user = Keypair.generate(), mint = sol.newWallet(), agent = sol.newWallet(), bh = Keypair.generate().publicKey.toBase58(), sign = t => { t.partialSign(user); return t.serialize({ requireAllSignatures: false }).toString('base64'); };
  const fund = await sol.fundTx({ creator: user.publicKey.toBase58(), agent: agent.address }, bh), ft = sol.finishTx(sign(Transaction.from(Buffer.from(fund.tx, 'base64'))), fund.message, null);
  assert.equal(ft.instructions.length, 1); assert.ok(ft.instructions[0].programId.equals(SystemProgram.programId)); assert.equal(ft.instructions[0].keys[1].pubkey.toBase58(), agent.address);
  const away = Transaction.from(Buffer.from(fund.tx, 'base64')); away.instructions[0] = SystemProgram.transfer({ fromPubkey: user.publicKey, toPubkey: Keypair.generate().publicKey, lamports: 1 }); assert.throws(() => sol.finishTx(sign(away), fund.message, null), /not the one/);
  const args = { name: 'Last Tow', ticker: 'TOW', uri: 'https://grokgames.studio/meta/aaaaaaaaaaaa.json', mint: mint.address, creator: user.publicKey.toBase58(), agent: agent.address, fuel: 0 };
  const go = await sol.launchTx(args, bh), lt = sol.finishTx(sign(Transaction.from(Buffer.from(go.tx, 'base64'))), go.message, mint.secret); assert.equal(lt.instructions.length, 3); assert.ok(!lt.instructions.some(i => i.programId.equals(SystemProgram.programId)));
  assert.throws(() => sol.finishTx(sign(Transaction.from(Buffer.from(fund.tx, 'base64'))), go.message, mint.secret), /not the one/);
  const { readChat } = await import('../lib/agent.js'), a = readChat('On it.\nPLACE: 5 rocks\nPLACE: 40 x Lava Geyser!\nPLACE: tree\nSELECTED: remove it\nSELECTED: explode\nLEVEL: new\nLEVEL: next\nSHOW: play\nSHOW: wallet');
  assert.deepEqual(a.hands, [{ kind: 'PLACE', n: 5, thing: 'rocks' }, { kind: 'PLACE', n: 12, thing: 'lava geyser' }, { kind: 'PLACE', n: 1, thing: 'tree' }, { kind: 'SELECTED', do: 'remove' }, { kind: 'LEVEL', do: 'new' }, { kind: 'SHOW', do: 'play' }]); assert.equal(a.reply, 'On it.');
  assert.equal(readChat('PLACE: 2 rock\nPLACE: 2 rock\nPLACE: 2 rock\nPLACE: 2 rock\nPLACE: 2 rock').hands.length, 4); assert.equal(readChat('PLACE: 3 gem').reply, 'Done.');
});

test('lobbies: players of one game see each other, and only positions pass', async () => {
  const http = await import('node:http'), { WebSocket } = await import('ws'), mp = await import('../lib/mp.js');
  assert.equal(mp.cleanState({ p: [1, 2, 'x'], r: 1 }).p[2], 0); assert.equal(mp.cleanState({ p: [1e9, 0, 0], r: 0, m: 'tank<script>' }).p[0], 5000); assert.equal(mp.cleanState({ p: [1, 2, 3], m: 'tank' }).m, 'runner'); assert.equal(mp.cleanState({ p: [1, 2] }), null);
  assert.equal(mp.cleanName('<b>Sam</b> 🚀 the long named one'), 'bSamb  the lon'); assert.equal(mp.cleanRoom('../x'), null); assert.equal(mp.cleanRoom('ab12cd'), 'ab12cd');
  const server = http.createServer((q, s) => s.end()); mp.attachLobbies(server, { exists: async id => id === 'aaaaaaaaaaaa', origins: ['https://site.test'] }); await new Promise(r => server.listen(0, r)); const at = `ws://localhost:${server.address().port}/mp/`;
  const open = (path, origin) => new Promise(done => { const ws = new WebSocket(at + path, origin ? { origin } : {}), got = []; ws.on('message', d => got.push(JSON.parse(String(d)))); ws.on('open', () => done({ ws, got })); ws.on('error', () => done(null)); ws.on('unexpected-response', () => done(null)); });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  assert.equal(await open('bbbbbbbbbbbb'), null, 'no lobby for a game that is not there'); assert.equal(await open('aaaaaaaaaaaa', 'https://evil.test'), null, 'other sites are refused');
  const a = await open('aaaaaaaaaaaa?name=Ann', 'https://site.test'), b = await open('aaaaaaaaaaaa', 'null'); await wait(60);
  assert.equal(a.got[0].t, 'hi'); assert.equal(a.got[0].room, b.got[0].room, 'the second player joins the first one\'s public lobby'); assert.equal(a.got[0].name, 'Ann');
  a.ws.send(JSON.stringify({ p: [1.234, 2, 3], r: .5, m: 'kart', say: 'hello', html: '<img>' })); a.ws.send('not json'); a.ws.send(JSON.stringify({ p: 'x' })); await wait(260);
  const snap = b.got.filter(m => m.t === 's').at(-1); assert.equal(snap.n, 2); assert.deepEqual(snap.peers, [[a.got[0].you, 'Ann', 1.23, 2, 3, .5, 'kart']], 'only id, name, position, heading and model are passed on');
  const c = await open('aaaaaaaaaaaa?new=1', 'https://site.test'); await wait(60); assert.notEqual(c.got[0].room, a.got[0].room); assert.equal(c.got[0].open, false);
  const d = await open(`aaaaaaaaaaaa?room=${c.got[0].room}`, 'https://site.test'); await wait(160); assert.equal(d.got[0].room, c.got[0].room, 'an invite link lands in the private lobby'); assert.equal(d.got.filter(m => m.t === 's').at(-1).n, 2);
  assert.deepEqual(mp.lobbiesOf('aaaaaaaaaaaa'), { online: 4, lobbies: [{ room: a.got[0].room, players: 2, max: mp.ROOM_MAX }] }, 'private lobbies are not listed');
  for (const x of [a, b, c, d]) x.ws.close(); await wait(120); assert.equal(mp.onlineNow(), 0); assert.equal(mp.lobbiesOf('aaaaaaaaaaaa').online, 0); server.close(); server.closeAllConnections?.();
});

test('recreate from X: the tag is read, limits hold, and a recreation is built from the source game with the change', async () => {
  const x = await import('../lib/x.js'), { makeRemix, REMIX } = await import('../lib/remix.js'), { planAsk, remixBrief } = await import('../lib/prompts.js'), site = 'https://grokgames.studio', me = { id: '1', username: 'GGame_Studio' };
  assert.equal(x.askOf('@GGame_Studio recreate it at night with twice the drones https://t.co/x'), 'at night with twice the drones'); assert.equal(x.askOf('@GGame_Studio nice game'), null); assert.equal(x.askOf('@GGame_Studio remix this but underwater'), 'underwater'); assert.equal(x.askOf('@a @GGame_Studio recreate'), '');
  const parent = { id: '9', author_id: '7', text: 'play this https://t.co/a', entities: { urls: [{ expanded_url: 'https://grokgames.studio/coin/0123456789ab?v=3' }] } };
  assert.deepEqual(x.readTag({ id: '10', author_id: '5', text: '@GGame_Studio recreate with lava' }, parent, me, site), { game: '0123456789ab', ask: 'lava' });
  assert.equal(x.readTag({ id: '10', author_id: '1', text: '@x recreate' }, parent, me, site), null, 'our own posts are not requests'); assert.equal(x.readTag({ id: '11', author_id: '5', text: '@GGame_Studio love it' }, parent, me, site), null);
  assert.equal(x.gameIn({ text: 'https://evil.test/coin/0123456789ab' }, site), null, 'only links to this site count'); assert.equal(x.readTag({ id: '12', author_id: '5', text: '@GGame_Studio recreate with lava' }, null, me, site).game, null);
  assert.match(planAsk({ name: 'T', prompt: 'p' }, 1, null, null, null), /HOOK:[\s\S]*CHECKS:/); assert.match(remixBrief({ name: 'T remix', prompt: 'p', remix_ask: 'lava' }, 'CODE', ''), /<request>lava<\/request>[\s\S]*CODE/);
  const src = 'aaaa11112222'; await q(`insert into coins(id,name,ticker,prompt,world,ride,creator,agent,agent_secret,status,version) values($1,'Source','SRC','Drive','mars','rover','w','a','s','live',1)`, src); await q(`insert into builds(coin,version,code,note,cost) values($1,1,$2,'n',0)`, src, good);
  const events = [], deps = { site, vet: async () => 'OK', log: async (id, kind, body) => { events.push([id, kind, body]); }, ready: () => true };
  const said = await makeRemix({ game: src, ask: 'lava', handle: 'sam', author: '55', tweet: '100' }, deps); assert.match(said, /Recreating it with your change: "lava"[\s\S]*https:\/\/grokgames\.studio\/game\/[0-9a-f]{12}$/);
  const made = await one(`select * from coins where remix_of=$1`, src); assert.equal(made.hidden, true); assert.equal(made.status, 'queued'); assert.equal(made.remix_by, 'sam'); assert.equal(made.mint, null); near(made.balance_usd, REMIX.usd); assert.equal(events[0][1], 'remix');
  assert.equal(await makeRemix({ game: src, ask: 'lava', handle: 'sam', author: '55', tweet: '100' }, deps), null, 'the same tag is never handled twice');
  assert.match(await makeRemix({ game: src, ask: 'ice', handle: 'sam', author: '55', tweet: '101' }, deps), /One recreation per person per day/);
  assert.match(await makeRemix({ game: null, ask: '', handle: 'bo', author: '56', tweet: '102' }, deps), /shows a game/, 'nothing to go on: no game, no post, no ask');
  assert.match(await makeRemix({ game: src, ask: 'bad', handle: 'cy', author: '57', tweet: '103' }, { ...deps, vet: async () => 'NO: brand' }), /cannot build that change/);
  for (let i = 0; i < REMIX.day - 1; i++) await q(`insert into remixes(tweet,author,state) values($1,$2,'made')`, 't' + i, 'u' + i);
  assert.match(await makeRemix({ game: src, ask: 'more', handle: 'di', author: '58', tweet: '104' }, deps), /recreations are taken/, 'the daily cap holds');
  assert.equal((await one(`select count(*)::int n from coins where remix_of=$1`, src)).n, 1);
  // under any other post: a new game, studied by Claude first, then written by Grok
  await q(`delete from remixes where tweet like 't%'`);
  const post = { id: '9', text: 'my drift game is out, neon city at night', by: 'dev', pics: ['http://evil.test/a.jpg'] };
  assert.match((await makeRemix({ game: null, ask: 'cat and mouse', handle: 'amy', author: '61', tweet: '250', post: { id: '12', text: 'vibe coding', by: 'dev', pics: [] } }, { ...deps, vet: async t => /^Name a small/.test(t) ? 'Cheese Heist' : 'OK' })), /Cheese Heist/, 'the first reply names the game'); assert.equal((await one(`select name from coins where remix_by='amy'`)).name, 'Cheese Heist');
  const said2 = await makeRemix({ game: null, ask: 'but on ice', handle: 'zed', author: '60', tweet: '200', post }, deps); assert.match(said2, /https:\/\/grokgames\.studio\/game\/[0-9a-f]{12}$/); assert.match(said2, /Claude|live/);
  const fresh = await one(`select * from coins where remix_by='zed'`); assert.equal(fresh.remix_of, null); assert.equal(fresh.hidden, true); assert.equal(JSON.parse(fresh.remix_src).by, 'dev'); near(fresh.balance_usd, REMIX.usd + REMIX.scout);
  const { loadPics } = await import('../lib/scout.js'); assert.deepEqual(await loadPics(post.pics), [], 'pictures only come from X');
  script.length = 0; asked.length = 0; script.push('{"see":"A night drift racer seen from behind the car.","searches":["drift game scoring"]}', '```json\n{"name":"Frost <b>Drift</b>","idea":"Drift a car across a frozen city at night. Chain slides for score.","world":"ice","ride":"car","found":["Drift games score on angle and chain length"]}\n```', 'NOTE: Frost.\n```js\n' + good + '\n```', 'LGTM');
  await build(fresh, 'http://localhost:1');
  const done = await one('select name, prompt, world, ride, version, balance_usd from coins where id=$1', fresh.id); assert.equal(done.name, 'Frost bDrift/b'.replace(/[^\w '!-]/g, '')); assert.equal(done.world, 'ice'); assert.equal(done.ride, 'car'); assert.equal(done.version, 1); near(done.balance_usd, 0);
  assert.equal(asked[0].model, 'anthropic/claude-sonnet-5.6', 'Claude studies the post'); assert.equal(asked[2].model, 'x-ai/grok-4.7', 'Grok writes the game');
  const firstAsk = JSON.stringify(asked[2].messages[1].content); assert.match(firstAsk, /frozen city/); assert.match(firstAsk, /must be original/);
  const steps = (await q(`select body from events where coin=$1 and kind='scout' order by id`, fresh.id)).map(e => JSON.parse(e.body).step); assert.deepEqual(steps, ['see', 'saw', 'brief', 'found']);
  // a fighting game: the kit's 3D fighters, a stage drawn for this game, and a brief that tells Grok to build it side-on
  await q(`delete from remixes where author='60'`); const said3 = await makeRemix({ game: null, ask: 'a street fight', handle: 'zed', author: '60', tweet: '201', post: { id: '10', text: 'my dojo fighter', by: 'dev', pics: [] } }, deps), fid = said3.match(/game\/([0-9a-f]{12})/)[1], fg = await one('select * from coins where id=$1', fid);
  script.length = 0; asked.length = 0; drawn.length = 0; script.push('{"see":"A side-on fighting game.","searches":[]}', '{"name":"Neon Clash","idea":"A one-on-one street fight.","world":"neon","ride":"runner","kind":"fighter","stage":"A rain-wet street at night.","found":[]}', 'NOTE: Fight.\n```js\n' + good + '\n```', 'LGTM');
  await build(fg, 'http://localhost:1'); const { artOf, artFile } = await import('../lib/art.js');
  assert.deepEqual(await artOf(fid), ['stage']); assert.equal((await artFile(fid, 'stage')).mime, 'image/png'); assert.equal(drawn.length, 1); assert.equal(drawn[0].model, 'x-ai/grok-imagine-image', 'a Grok image model is preferred'); assert.match(drawn[0].prompt, /rain-wet street/); assert.equal(drawn[0].aspect_ratio, '21:9');
  const fb = JSON.stringify(asked[2].messages[1].content); assert.match(fb, /g\.stage\('stage'\)/); assert.match(fb, /g\.fighter\('kira'/); assert.match(fb, /must be original/);
  assert.deepEqual((await q(`select body from events where coin=$1 and kind='art' order by id`, fid)).map(e => JSON.parse(e.body).slot), ['kira', 'dax', 'stage']); assert.equal((await one('select version from coins where id=$1', fid)).version, 1);
  // the build itself: version 1 of the recreation is written from the source's code and the asked-for change
  script.length = 0; script.push('NOTE: Lava now.\n```js\n' + good + '\n```', 'LGTM'); asked.length = 0; await build(made, 'http://localhost:1');
  const after = await one('select version, status, balance_usd from coins where id=$1', made.id); assert.equal(after.version, 1); near(after.balance_usd, 0);
  const brief = JSON.stringify(asked[0].messages[1].content); assert.match(brief, /recreation of an existing game/); assert.match(brief, /<request>lava<\/request>/); assert.ok(brief.includes('Dust Run'), 'the source game\'s code is in the brief');
});
