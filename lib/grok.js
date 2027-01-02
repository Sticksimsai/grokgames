// Talks to Grok through OpenRouter. Uses the newest flagship Grok listed there unless GROK_MODEL pins one.
const BASE = process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1';
export const hasKey = () => !!process.env.OPENROUTER_API_KEY;
let model = { id: 'x-ai/grok-4.7', name: 'Grok 4.7', input: 2, cached: .5, output: 6, sees: true }, checked = 0;
export const current = () => model;
// Claude studies a post and writes the brief for a recreation; Grok still writes every game. Also through OpenRouter, newest Sonnet unless CLAUDE_MODEL pins one.
let scoutModel = null;
export const claude = () => scoutModel;
const newestClaude = list => list.filter(m => /^anthropic\/claude-sonnet-[\d.]+$/.test(m.id) && +m.pricing?.completion > 0).sort((a, b) => b.created - a.created)[0];

// "x-ai/grok-4.7" or "x-ai/grok-5" count. Variants such as -fast, -code, -mini, -beta or :free do not.
export function newest(list) {
  return list.filter(m => /^x-ai\/grok-\d+(\.\d+)?$/.test(m.id) && (m.architecture?.output_modalities || ['text']).includes('text') && +m.pricing?.completion > 0 && (m.context_length || 0) >= 128_000).sort((a, b) => b.created - a.created)[0];
}
const shape = m => ({ id: m.id, name: (m.name || m.id).replace(/^.*?:\s*/, ''), input: m.pricing.prompt * 1e6, cached: (m.pricing.input_cache_read ?? m.pricing.prompt) * 1e6, output: m.pricing.completion * 1e6, sees: !!m.architecture?.input_modalities?.includes('image') });
export async function refreshModel(force) {
  if (!force && Date.now() - checked < 3600_000) return model;
  try {
    const { data } = await (await fetch(`${BASE}/models`, { signal: AbortSignal.timeout(15_000) })).json(), pin = process.env.GROK_MODEL;
    const pick = pin ? data.find(m => m.id === pin) : newest(data);
    const cl = process.env.CLAUDE_MODEL ? data.find(m => m.id === process.env.CLAUDE_MODEL) : newestClaude(data); scoutModel = cl ? shape(cl) : null;
    if (pick) { if (pick.id !== model.id) console.log(`Grok model: ${model.id} -> ${pick.id}`); model = shape(pick); } else if (pin) console.error(`GROK_MODEL ${pin} is not on OpenRouter, staying on ${model.id}`);
    checked = Date.now();
  } catch (e) { console.error('model list', e.message); checked = Date.now() - 3300_000; }
  return model;
}

// What a call cost. OpenRouter reports the real charge. Fall back to list price if it doesn't.
export function costOf(u = {}, m = model) {
  if (typeof u.cost === 'number') return u.cost;
  const cached = u.prompt_tokens_details?.cached_tokens || 0;
  return (((u.prompt_tokens || 0) - cached) * m.input + cached * m.cached + (u.completion_tokens || 0) * m.output) / 1e6;
}

// messages: array of {role, content}. Returns { text, cost }. onText gets text as it streams in.
export async function ask(messages, { effort = 'high', max = 32_000, onText, model: other } = {}) {
  const m = other || await refreshModel(), body = { model: m.id, messages, reasoning: { effort }, max_tokens: max, stream: true, stream_options: { include_usage: true }, usage: { include: true }, provider: { sort: 'price' } };
  let res;
  for (let i = 0; ; i++) {
    res = await fetch(`${BASE}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'x-title': 'Grok Games Studios' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15 * 60_000) });
    if (res.ok) break;
    const why = (await res.text()).slice(0, 300);
    if (i < 3 && (res.status === 429 || res.status >= 500)) { await new Promise(r => setTimeout(r, (+res.headers.get('retry-after') || 4 * 2 ** i) * 1000)); continue; }
    throw new Error(res.status === 402 ? 'OpenRouter is out of credit.' : `OpenRouter ${res.status}: ${why}`);
  }
  let text = '', usage = null, buf = '', failed = null, done = false, finish = null; const dec = new TextDecoder(), t0 = Date.now();
  try {
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true }); let cut;
      while ((cut = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, cut).trim(); buf = buf.slice(cut + 1); if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim(); if (data === '[DONE]') { done = true; continue; }
        const e = JSON.parse(data), c = e.choices?.[0]; if (e.error) failed = e.error.message || 'unknown error'; if (e.usage) usage = e.usage;
        if (c?.finish_reason) finish = c.finish_reason; if (c?.finish_reason === 'error') failed ||= 'provider error'; if (c?.delta?.content) { text += c.delta.content; onText?.(c.delta.content); }
      }
    }
  } catch (e) { failed = e.message; }
  // No usage means the stream died part way. Charge an estimate so a broken stream is never free. Pictures count as about 1,000 tokens.
  const words = messages.reduce((n, x) => n + (typeof x.content === 'string' ? x.content.length / 4 : x.content.reduce((k, p) => k + (p.text ? p.text.length / 4 : 1000), 0)), 0);
  const cost = usage ? costOf(usage, m) : (words * m.input + text.length / 3 * m.output) / 1e6;
  console.log(`${other ? 'claude' : 'grok'} ${m.id} effort=${effort} max=${max} ${Math.round((Date.now() - t0) / 1000)}s finish=${finish} out=${usage?.completion_tokens ?? '?'} thinking=${usage?.completion_tokens_details?.reasoning_tokens ?? '?'} chars=${text.length} cost=$${cost.toFixed(3)}${failed ? ' failed=' + failed : ''}`);
  if (failed || (!usage && !done)) throw Object.assign(new Error(`Grok stopped part way: ${failed || 'connection dropped'}`), { cost });
  return { text, cost };
}
