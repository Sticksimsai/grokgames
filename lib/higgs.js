// Opening cutscenes from the Higgsfield API. One short text-to-video clip per game, paid from the agent's fuel.
// Set HIGGSFIELD_KEY_ID and HIGGSFIELD_KEY_SECRET to turn it on. Requests are asynchronous: submit, poll, download.
const base = () => process.env.HIGGSFIELD_BASE || 'https://api.higgsfield.ai';
const MODEL = process.env.HIGGSFIELD_MODEL || 'meta/muse-video-2.0/text-to-video';
export const SCENE_SECONDS = Math.max(4, Math.min(12, +(process.env.CUTSCENE_SECONDS || 5)));
export const SCENE_USD = SCENE_SECONDS * +(process.env.HIGGSFIELD_USD_PER_SECOND || .08);
const MAX_BYTES = 14_000_000, WAIT_MS = 12 * 60_000;
export const hasHiggs = () => !!(process.env.HIGGSFIELD_KEY_ID && process.env.HIGGSFIELD_KEY_SECRET);
const auth = () => ({ authorization: `Key ${process.env.HIGGSFIELD_KEY_ID}:${process.env.HIGGSFIELD_KEY_SECRET}` });
const sameSite = url => { const u = new URL(url), b = new URL(base()); if (u.protocol !== b.protocol || u.host !== b.host) throw new Error('Higgsfield sent a status link on another host.'); return u; };

// Returns the finished clip as a Buffer. key makes a retried submit return the same request instead of paying twice.
export async function cutscene(prompt, key) {
  const sub = await fetch(`${base()}/${MODEL}`, { method: 'POST', headers: { ...auth(), 'content-type': 'application/json', 'idempotency-key': key, 'hf-expires-after': '86400' }, body: JSON.stringify({ prompt: prompt.slice(0, 1800), duration: SCENE_SECONDS, resolution: '720p', aspect_ratio: '16:9' }), signal: AbortSignal.timeout(60_000) });
  if (!sub.ok) throw new Error(`Higgsfield ${sub.status}: ${(await sub.text()).slice(0, 200)}`);
  let r = await sub.json(); const status = sameSite(r.status_url), until = Date.now() + WAIT_MS;
  while (r.status === 'queued' || r.status === 'in_progress') {
    if (Date.now() > until) throw new Error('The cutscene took too long.');
    await new Promise(ok => setTimeout(ok, +(process.env.HIGGSFIELD_POLL_MS || 6000)));
    const p = await fetch(status, { headers: auth(), signal: AbortSignal.timeout(30_000) }); if (p.status >= 500 || p.status === 429) continue; if (!p.ok) throw new Error(`Higgsfield ${p.status} on status.`); r = await p.json();
  }
  if (r.status !== 'completed' || !r.video?.url) throw new Error(r.status === 'nsfw' ? 'Higgsfield turned the scene down.' : `The cutscene ${r.status || 'failed'}${r.error ? ': ' + String(r.error.message || r.error).slice(0, 120) : ''}.`);
  const v = new URL(r.video.url); if (v.protocol !== 'https:' && new URL(base()).protocol === 'https:') throw new Error('The cutscene link is not https.');
  const file = await fetch(v, { signal: AbortSignal.timeout(120_000) }); if (!file.ok) throw new Error(`The cutscene download failed (${file.status}).`);
  const buf = Buffer.from(await file.arrayBuffer()); if (buf.length > MAX_BYTES) throw new Error('The cutscene file is too large.'); if (buf.length < 2000 || buf.toString('latin1', 4, 8) !== 'ftyp') throw new Error('The cutscene file is not an MP4.');
  return buf;
}
