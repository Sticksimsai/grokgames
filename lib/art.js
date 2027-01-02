// Art made for one game: drawn characters and a stage backdrop, through OpenRouter's Image API on the key the agents already use.
// Pictures are stored with the game and served at /art/<coin>/<slot>. The kit cuts the flat background off characters in the browser.
import { q, one } from './db.js';
const base = () => (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/$/, ''), key = () => process.env.OPENROUTER_API_KEY, MAX = 7_000_000;
let model = null, checked = 0;
// the image model: ART_MODEL if set, else a Grok image model if OpenRouter lists one, else the first it lists
export async function artModel() {
  if (process.env.ART_MODEL) return process.env.ART_MODEL; if (Date.now() - checked < 3600_000) return model;
  try { const { data } = await (await fetch(`${base()}/images/models`, { signal: AbortSignal.timeout(15_000) })).json(), ids = (data || []).map(m => m.id).filter(Boolean); model = ids.find(i => /^x-ai\//.test(i)) || ids.find(i => /seedream/.test(i)) || ids[0] || null; } catch { model = null; }
  checked = Date.now(); return model;
}
const kind = b => b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' ? 'image/webp' : null;
// Returns { image (base64), mime, cost }.
export async function draw(prompt, ratio = '3:4') {
  const m = await artModel(); if (!m || !key()) throw new Error('No image model is available.');
  const res = await fetch(`${base()}/images`, { method: 'POST', headers: { authorization: `Bearer ${key()}`, 'content-type': 'application/json', 'x-title': 'Grok Games Studios' }, body: JSON.stringify({ model: m, prompt: String(prompt).slice(0, 1800), aspect_ratio: ratio, resolution: '1K', output_format: 'png', n: 1 }), signal: AbortSignal.timeout(180_000) });
  if (res.status === 402) throw new Error('OpenRouter is out of credit.'); if (!res.ok) throw new Error(`Image model ${res.status}: ${(await res.text()).slice(0, 160)}`);
  const j = await res.json(), b64 = j.data?.[0]?.b64_json; if (typeof b64 !== 'string' || b64.length > MAX * 1.4) throw new Error('The image model sent no picture.');
  const buf = Buffer.from(b64, 'base64'), mime = kind(buf); if (!mime || buf.length > MAX) throw new Error('The image model sent something that is not a picture.');
  return { image: buf.toString('base64'), mime, cost: typeof j.usage?.cost === 'number' ? j.usage.cost : .04 };
}
export const SLOTS = ['a', 'b', 'stage'];
export const saveArt = (coin, slot, a) => q('insert into art(coin,slot,image,mime) values($1,$2,$3,$4) on conflict (coin,slot) do update set image=$3, mime=$4', coin, slot, a.image, a.mime);
export const artOf = async coin => (await q('select slot from art where coin=$1', coin)).map(r => r.slot);
export const artFile = (coin, slot) => one('select image, mime from art where coin=$1 and slot=$2', coin, slot);
const LOOK = 'Bold clean cel shading, thick ink outlines, 2D fighting game character art. Plain flat solid pure green background, no shadow on the ground, no text, no logo, no border.';
export const fighterAsk = look => `Original anime fighting game character, full body head to toe, strict side view facing right, fighting stance with fists raised, knees bent. ${String(look).slice(0, 400)} ${LOOK}`;
export const stageAsk = look => `Anime background art for a 2D fighting game stage, wide side-on view, flat empty ground across the lower third. ${String(look).slice(0, 400)} No people, no characters, no readable writing, no logo.`;
