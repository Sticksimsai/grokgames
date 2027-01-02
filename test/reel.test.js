// The moving picture on a game's tile: which game is filmed next, and how the finished clip is served.
import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, writeFileSync, chmodSync } from 'node:fs'; import { tmpdir } from 'node:os';
const dir = mkdtempSync(tmpdir() + '/reel'); writeFileSync(dir + '/nochrome', '#!/bin/sh\nexit 1\n'); chmodSync(dir + '/nochrome', 0o755);
Object.assign(process.env, { DATA_DIR: mkdtempSync(tmpdir() + '/reeldb'), DATABASE_URL: '', CHROME_PATH: dir + '/nochrome', WALLET_SECRET: 'test', SESSION_SECRET: 's'.repeat(40), PORT: '4871', SITE_URL: 'http://localhost:4871', X_LISTEN: '0', OPENROUTER_API_KEY: '' });
const { q, one } = await import('../lib/db.js'), { filmNext, canFilm, pickTake, pictures } = await import('../lib/reel.js');
const add = (id, more = {}) => q(`insert into coins(id,mint,name,ticker,prompt,world,ride,creator,agent,agent_secret,status,version,clip_v) values($1,$1,$1,'T','p','mars','rover','w','a','s',$2,$3,$4)`, id, more.status || 'live', more.version ?? 2, more.clip ?? 0);
test('a game that is building, has no version or already has its clip is left alone', async () => {
  await add('00000000000a', { status: 'building' }); await add('00000000000b', { version: 0 }); await add('00000000000c', { clip: 2 }); assert.equal(await filmNext('http://x'), null);
  for (const c of await q('select clip_try from coins')) assert.equal(c.clip_try, null);
});
test('nothing is filmed while something is being built, and a failed try waits', { skip: !canFilm() && 'no ffmpeg here' }, async () => {
  await add('00000000000d'); assert.equal(await filmNext('http://x', () => false), null); assert.equal((await one(`select clip_try from coins where id='00000000000d'`)).clip_try, null);
  assert.equal(await filmNext('http://x'), null); const c = await one(`select clip_try, clip_v from coins where id='00000000000d'`); assert.ok(c.clip_try); assert.equal(c.clip_v, 0);
});
test('a game that fails twice keeps its still picture until it has a new version', { skip: !canFilm() && 'no ffmpeg here' }, async () => {
  const id = '00000000000d', again = async () => { await q('update coins set clip_try=null where id=$1', id); await filmNext('http://x'); return one('select clip_try, clip_fails from coins where id=$1', id); };
  assert.equal((await again()).clip_fails, 2); assert.equal((await again()).clip_try, null); await q('update coins set version=3 where id=$1', id); assert.equal((await again()).clip_fails, 1);
});
test('a slow machine films smaller, then fewer frames, then says it is too heavy', async () => {
  const at = ms => pickTake(async t => ms * (t.w * t.h) / (960 * 540)); assert.deepEqual([(await at(300)).w, (await at(300)).every], [960, 1]); assert.deepEqual([(await at(1500)).w, (await at(1500)).every], [640, 1]); const slow = await at(3500); assert.equal(slow.every, 2); for (const ms of [300, 1500, 3500, 6000]) { const t = await at(ms); assert.ok(t.ms * pictures(t) <= 150_000); assert.equal(pictures(t) % 1, 0); } await assert.rejects(at(60_000), /too heavy/);
});
test('the feed names the clip and the server hands it over in parts, as phones ask for it', async () => {
  await q(`insert into clips(coin,version,video) values('00000000000c',2,$1)`, Buffer.from('0123456789').toString('base64')); await import('../server.js'); await new Promise(r => setTimeout(r, 2500));
  const f = await (await fetch('http://localhost:4871/api/feed')).json(), at = id => f.coins.find(c => c.id === id).clip; assert.equal(at('00000000000c'), '/clip/00000000000c-2.mp4'); assert.equal(at('00000000000d') ?? null, null);
  const r = await fetch('http://localhost:4871/clip/00000000000c-2.mp4', { headers: { range: 'bytes=2-4' } }); assert.equal(r.status, 206); assert.equal(r.headers.get('content-type'), 'video/mp4'); assert.equal(await r.text(), '234');
  assert.equal((await fetch('http://localhost:4871/clip/00000000000c-9.mp4')).status, 404); setTimeout(() => process.exit(), 300).unref();
});
