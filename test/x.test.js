// The X listener against a stand-in for X's API: a tag comes in, it is read once, and the answer goes out as a reply.
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os';
const seen = [], sent = []; let served = 0;
const post = { id: '2000000000000000100', author_id: '5', created_at: new Date().toISOString(), text: '@GGame_Studio recreate it with lava rivers', referenced_tweets: [{ type: 'replied_to', id: '2000000000000000001' }] };
const post2 = { id: '2000000000000000101', author_id: '6', created_at: new Date().toISOString(), text: '@GGame_Studio remake this but on ice', referenced_tweets: [{ type: 'replied_to', id: '2000000000000000002' }] };
const fake = http.createServer(async (req, res) => { let b = ''; for await (const c of req) b += c; const u = new URL(req.url, 'http://x'); seen.push(`${req.method} ${u.pathname}${u.searchParams.get('since_id') ? ' since ' + u.searchParams.get('since_id') : ''}`); res.setHeader('content-type', 'application/json');
  if (req.headers.authorization !== 'Bearer tok') { res.statusCode = 401; return res.end('{}'); }
  if (u.pathname === '/2/users/me') return res.end(JSON.stringify({ data: { id: '1', username: 'GGame_Studio' } }));
  if (u.pathname === '/2/users/1/mentions') return res.end(JSON.stringify(served++ ? { data: [] } : { data: [post, post2], includes: { tweets: [{ id: '2000000000000000001', author_id: '9', text: 'play it https://t.co/z', entities: { urls: [{ expanded_url: 'https://grokgames.studio/coin/0123456789ab' }] } }], users: [{ id: '5', username: 'sam' }, { id: '6', username: 'kim' }] } }));
  if (u.pathname === '/2/tweets/2000000000000000002') return res.end(JSON.stringify({ data: { id: '2000000000000000002', author_id: '8', text: 'my drift game is out https://t.co/q', attachments: { media_keys: ['m1'] } }, includes: { media: [{ media_key: 'm1', type: 'video', preview_image_url: 'https://pbs.twimg.com/a.jpg' }], users: [{ id: '8', username: 'dev' }] } }));
  if (u.pathname === '/2/tweets' && req.method === 'POST') { sent.push(JSON.parse(b)); return res.end(JSON.stringify({ data: { id: '3' } })); }
  res.statusCode = 404; res.end('{}'); });
await new Promise(r => fake.listen(0, r));
Object.assign(process.env, { X_API_BASE: `http://localhost:${fake.address().port}`, X_CLIENT_ID: 'cid', X_POLL_SECONDS: '.3', DATA_DIR: mkdtempSync(tmpdir() + '/hx'), DATABASE_URL: '' });
const { q } = await import('../lib/db.js'), x = await import('../lib/x.js');
test('a tag on X is read once and answered as a reply', async () => {
  assert.ok(x.xReady); await q(`insert into kv(k,v) values('x-auth',$1),('x-since','"2000000000000000000"')`, JSON.stringify({ client: 'cid', access: 'tok', refresh: 'r', until: Date.now() + 3600_000 }));
  const tags = []; await x.startListener(async tag => { tags.push(tag); await x.queueReply(tag.tweet, `Recreating now: https://grokgames.studio/coin/${tag.game}`); }, 'https://grokgames.studio');
  for (let i = 0; i < 40 && (sent.length < 2 || served < 3); i++) await new Promise(r => setTimeout(r, 100));
  assert.deepEqual(tags, [{ game: '0123456789ab', ask: 'lava rivers', post: null, tweet: post.id, author: '5', handle: 'sam' }, { game: null, ask: 'on ice', post: { id: '2000000000000000002', text: 'my drift game is out', by: 'dev', pics: ['https://pbs.twimg.com/a.jpg'] }, tweet: post2.id, author: '6', handle: 'kim' }], 'read once: a game of ours from the post above, or any other post with its pictures');
  assert.equal(sent.length, 2); assert.deepEqual(sent[0], { text: 'Recreating now: https://grokgames.studio/coin/0123456789ab', reply: { in_reply_to_tweet_id: post.id } });
  assert.ok(seen.includes(`GET /2/users/1/mentions since ${post2.id}`), 'later looks start after the tag that was handled'); assert.equal(x.xState.handle, 'GGame_Studio');
  fake.close(); fake.closeAllConnections?.();
});
test.after(() => setTimeout(() => process.exit(), 300).unref()); // the listener would otherwise keep this file running
