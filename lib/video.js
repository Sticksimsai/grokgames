// Cutscenes are filmed by Grok's own video model through OpenRouter's Video API, on the same key the agents already use.
// Higgsfield stays as the fallback when Grok video is switched off or refuses a job.
import { hasHiggs, cutscene as higgsClip, SCENE_SECONDS } from './higgs.js';
const base = () => (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/$/, ''), key = () => process.env.OPENROUTER_API_KEY;
export const VIDEO_MODEL = () => process.env.GROK_VIDEO_MODEL || 'x-ai/grok-imagine-video', RES = () => (process.env.CUTSCENE_RES === '480p' ? '480p' : '720p');
export const viaGrok = () => !!key() && process.env.CUTSCENE_VIA !== 'higgsfield', hasVideo = () => viaGrok() || hasHiggs();
export const CLIP_USD = () => viaGrok() ? SCENE_SECONDS * +(process.env.GROK_VIDEO_USD_PER_SECOND || (RES() === '480p' ? .05 : .07)) : SCENE_SECONDS * +(process.env.HIGGSFIELD_USD_PER_SECOND || .08);
const MAX_BYTES = 24 * 1024 * 1024, WAIT_MS = +(process.env.CUTSCENE_WAIT_MS || 12 * 60_000), auth = () => ({ authorization: `Bearer ${key()}` });
async function grokClip(prompt) {
  const sub = await fetch(`${base()}/videos`, { method: 'POST', headers: { ...auth(), 'content-type': 'application/json', 'x-title': 'Grok Games Studios' }, body: JSON.stringify({ model: VIDEO_MODEL(), prompt: prompt.slice(0, 3500), duration: SCENE_SECONDS, resolution: RES(), aspect_ratio: '16:9' }), signal: AbortSignal.timeout(60_000) });
  if (sub.status === 401 || sub.status === 403) throw new Error('Grok video did not accept the API key.'); if (sub.status === 402) throw new Error('OpenRouter is out of credit.'); if (!sub.ok) throw new Error(`Grok video ${sub.status}: ${(await sub.text()).slice(0, 200)}`);
  let r = await sub.json(); const id = String(r.id || ''); if (!/^[\w.:-]{4,200}$/.test(id)) throw new Error('Grok video sent no job id.'); const until = Date.now() + WAIT_MS;
  while (r.status === 'pending' || r.status === 'in_progress' || r.status === 'queued') { if (Date.now() > until) throw new Error('The cutscene took too long.'); await new Promise(ok => setTimeout(ok, +(process.env.CUTSCENE_POLL_MS || 5000))); const p = await fetch(`${base()}/videos/${encodeURIComponent(id)}`, { headers: auth(), signal: AbortSignal.timeout(30_000) }); if (p.status >= 500 || p.status === 429) continue; if (!p.ok) throw new Error(`Grok video ${p.status} on status.`); r = await p.json(); }
  if (r.status !== 'completed') throw new Error(`The cutscene ${r.status || 'failed'}${r.error ? ': ' + String(r.error.message || r.error).slice(0, 140) : ''}.`);
  const file = await fetch(`${base()}/videos/${encodeURIComponent(id)}/content`, { headers: auth(), signal: AbortSignal.timeout(180_000) }); if (!file.ok) throw new Error(`The cutscene download failed (${file.status}).`);
  const buf = Buffer.from(await file.arrayBuffer()); if (buf.length > MAX_BYTES) throw new Error('The cutscene file is too large.'); if (buf.length < 2000 || buf.toString('latin1', 4, 8) !== 'ftyp') throw new Error('The cutscene file is not an MP4.');
  return { buf, cost: typeof r.usage?.cost === 'number' && r.usage.cost > 0 ? r.usage.cost : CLIP_USD(), by: 'grok' };
}
// Returns { buf, cost, by }. idem keeps a retried Higgsfield submit from paying twice.
export async function makeClip(prompt, idem) {
  if (viaGrok()) { try { return await grokClip(prompt); } catch (e) { if (!hasHiggs() || /credit/.test(e.message)) throw e; console.error('grok video, falling back to higgsfield:', e.message); } }
  return { buf: await higgsClip(prompt, idem), cost: SCENE_SECONDS * +(process.env.HIGGSFIELD_USD_PER_SECOND || .08), by: 'higgsfield' };
}
