// One small client for the xAI Responses API. Switch models with GROK_MODEL, and set the GROK_PRICE_* values to match.
const BASE = process.env.XAI_BASE_URL || 'https://api.x.ai/v1';
export const MODEL = process.env.GROK_MODEL || 'grok-4.7';
const PRICE = { input: +(process.env.GROK_PRICE_IN || 2), cached: +(process.env.GROK_PRICE_CACHED || .5), output: +(process.env.GROK_PRICE_OUT || 6) };
export const hasKey = () => !!process.env.XAI_API_KEY;

export function costOf(u = {}) {
  const cached = u.input_tokens_details?.cached_tokens || 0, input = (u.input_tokens || 0) - cached;
  const long = (u.input_tokens || 0) >= 200_000 ? 2 : 1;
  return long * (input * PRICE.input + cached * PRICE.cached + (u.output_tokens || 0) * PRICE.output) / 1e6;
}

// input: array of {role, content}. Returns { text, cost }. onText gets text as it streams in.
export async function ask(input, { effort = 'high', max = 32_000, cacheKey, onText } = {}) {
  const body = { model: MODEL, input, reasoning: { effort }, max_output_tokens: max, stream: true, store: false, ...(cacheKey && { prompt_cache_key: cacheKey }) };
  let res;
  for (let i = 0; ; i++) {
    res = await fetch(`${BASE}/responses`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.XAI_API_KEY}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(15 * 60_000) });
    if (res.ok) break;
    const why = (await res.text()).slice(0, 300);
    if (i < 3 && (res.status === 429 || res.status >= 500)) { await new Promise(r => setTimeout(r, (+res.headers.get('retry-after') || 4 * 2 ** i) * 1000)); continue; }
    throw new Error(`Grok API ${res.status}: ${why}`);
  }
  let text = '', usage = null, buf = '', failed = null;
  const dec = new TextDecoder();
  for await (const chunk of res.body) {
    buf += dec.decode(chunk, { stream: true });
    let cut; while ((cut = buf.search(/\r?\n\r?\n/)) >= 0) {
      const block = buf.slice(0, cut); buf = buf.slice(cut).replace(/^\r?\n\r?\n/, '');
      const data = block.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('');
      if (!data || data === '[DONE]') continue;
      const e = JSON.parse(data);
      if (e.type === 'response.output_text.delta') { text += e.delta; onText?.(e.delta); }
      if (e.type === 'response.completed' || e.type === 'response.incomplete') usage = e.response?.usage;
      if (e.type === 'response.failed' || e.type === 'error') failed = e.response?.error?.message || e.message || 'unknown error';
    }
  }
  // No usage means the stream died part way. Charge an estimate so a broken stream is never free.
  const cost = usage ? costOf(usage) : (JSON.stringify(input).length / 4 * PRICE.input + text.length / 3 * PRICE.output) / 1e6;
  if (failed || !usage) throw Object.assign(new Error(`Grok stream ended early: ${failed || 'connection dropped'}`), { cost });
  return { text, cost };
}
