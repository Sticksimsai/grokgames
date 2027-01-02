// The Studio's Grok agent: what it may do on the spot, what it may only offer, and what it can never slip through.
import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, existsSync } from 'node:fs'; import { tmpdir } from 'node:os';
Object.assign(process.env, { DATA_DIR: mkdtempSync(tmpdir() + '/gd'), DATABASE_URL: '', WALLET_SECRET: 't' });
const { readGuide, GUIDE } = await import('../lib/guide.js'), { PRESETS, TRAY, cleanCfg } = await import('../lib/presets.js'), { PALETTE } = await import('../lib/live.js'), { checkGame } = await import('../lib/compose.js');
const say = o => JSON.stringify(o);
test('it sets up a game from the start page with known settings and pieces only', () => {
  const r = readGuide('```json\n' + say({ say: 'Done <b>it</b>', preset: 'crypt', title: 'Night <Keep>', set: { hero: 'mage', time: 'noon', waves: 99, admin: true, __proto__: 1 }, place: [{ what: 'torch', n: 400, where: 'moon' }, { what: 'constructor', n: 2 }, { what: 'x:evil' }], usd: 0 }) + '\n```', null, null);
  assert.equal(r.preset, 'crypt'); assert.deepEqual(r.set, { hero: 'mage', waves: 8, title: 'Night Keep' }); assert.deepEqual(r.place, [{ what: 'torch', n: 10, where: 'ahead' }]); assert.equal(r.build, undefined); assert.equal(r.usd, undefined);
  assert.equal(readGuide(say({ say: 'x', preset: 'toString' }), null, null).preset, undefined);
});
test('it cannot change the open game to another, and only lists what really changed', () => {
  const cfg = cleanCfg('blade', {}), r = readGuide(say({ say: 'ok', preset: 'race', set: { hero: 'kai', time: 'night', blade: 'red', boss: false } }), 'blade', cfg); assert.equal(r.preset, undefined); assert.deepEqual(r.set, { time: 'night', boss: false }); assert.deepEqual(r.did, ['Time of day: Night', 'Boss at the end: off']);
});
test('new code is only ever an offer, and broken replies do nothing', () => {
  const r = readGuide(say({ say: 'That needs code.', build: 'Archers stand on the shrine roof and shoot.' }), 'blade', null); assert.match(r.build, /Archers/); assert.equal(r.set, undefined);
  assert.deepEqual(readGuide('{"say": broken', 'blade', null).did, []); assert.equal(readGuide('Hello there.', 'blade', null).say, 'Hello there.'); assert.equal(readGuide(say({ title: 'My Own' }), '', null).set.title, 'My Own');
});
test('every piece in the tray exists: picture, name on the server, and a place in the prompt', () => {
  for (const [, set] of TRAY) for (const k of Object.keys(set)) { assert.ok(existsSync(new URL(`../public/tray/${k}.webp`, import.meta.url)), k + ' picture'); assert.ok(k === 'finish' || PALETTE.includes(k), k); assert.ok(GUIDE.includes(k), k); }
  assert.equal(TRAY.reduce((n, t) => n + Object.keys(t[1]).length, 0), 110);
  for (const p of Object.values(PRESETS)) { assert.equal(checkGame(p.code), null, p.id); for (const v of ['mp4', 'jpg']) assert.ok(existsSync(new URL(`../public/video/preset-${p.id}.${v}`, import.meta.url))); }
});
