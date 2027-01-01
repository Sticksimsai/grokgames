// The picture a coin's link shows on X and anywhere else links unfurl: a square card with the game's own shot, its coin picture and its name.
// Drawn once per version in the same headless Chrome the play-test uses, then kept in the database.
import { readFileSync } from 'node:fs';
import { one, q } from './db.js';
import { solo, chromeAt } from './playtest.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FONT = (() => { try { return readFileSync(new URL('../node_modules/@fontsource/barlow/files/barlow-latin-700-normal.woff2', import.meta.url)).toString('base64'); } catch { return ''; } })();
const MARK = '<svg viewBox="0 0 60 30" width="132" height="66"><g transform="translate(3.5 1) skewX(-8)" fill="none" stroke="#fff" stroke-width="5.4" stroke-miterlimit="10"><path d="M26 2.7H9.5L4.7 7.5v13L9.5 25.3H23.3V14H14"/><path d="M54 2.7H37.5l-4.8 4.8v13l4.8 4.8H51.3V18.6"/><path d="M54 14H42"/></g></svg>';
export const cardHtml = c => { const name = String(c.name).trim(), n = name.length, px = n <= 9 ? 128 : n <= 14 ? 100 : n <= 20 ? 80 : 62, icon = `data:image/jpeg;base64,${c.image}`, back = c.poster || icon;
  return `<!doctype html><meta charset="utf-8"><style>${FONT ? `@font-face{font-family:B;font-weight:700;src:url(data:font/woff2;base64,${FONT})}` : ''}*{box-sizing:border-box}body{margin:0;width:800px;height:800px;overflow:hidden;background:#000;color:#fff;font:700 40px/1 B,"Arial Black",Arial,sans-serif;position:relative}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;${c.poster ? 'transform:scale(1.5);transform-origin:50% 58%' : 'filter:blur(14px) brightness(.8);transform:scale(1.15)'}}.sh{position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.28),rgba(0,0,0,0) 30%,rgba(0,0,0,.25) 52%,rgba(0,0,0,.93) 82%)}
.ic{position:absolute;left:44px;top:44px;width:216px;height:216px;border-radius:50%;object-fit:cover;border:7px solid #fff;box-shadow:0 10px 40px rgba(0,0,0,.55)}.gg{position:absolute;right:44px;top:52px;filter:drop-shadow(0 2px 10px rgba(0,0,0,.6))}
.tx{position:absolute;left:44px;right:44px;bottom:44px}.nm{font-size:${px}px;line-height:.96;letter-spacing:-.02em;text-transform:uppercase;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;text-shadow:0 4px 24px rgba(0,0,0,.6)}.tk{margin-top:22px;font-size:34px;letter-spacing:.08em;text-transform:uppercase;display:flex;gap:18px;align-items:center}.tk i{font-style:normal;background:#fff;color:#000;padding:8px 16px}</style>
<img class="bg" src="${esc(back)}"><div class="sh"></div><img class="ic" src="${esc(icon)}"><div class="gg">${MARK}</div><div class="tx"><div class="nm">${esc(name)}</div><div class="tk"><i>$${esc(c.ticker)}</i><span>Play in this post</span></div></div>`; };
async function render(c) {
  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: chromeAt(), args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
  try { const page = await browser.newPage(); await page.setViewport({ width: 800, height: 800 }); await page.setJavaScriptEnabled(false);
    await page.setRequestInterception(true); page.on('request', r => /^data:/.test(r.url()) || r.isNavigationRequest() ? r.continue() : r.abort()); // the card is built from what is already on the page; nothing is fetched
    await page.setContent(cardHtml(c), { waitUntil: 'load', timeout: 30_000 }); await new Promise(r => setTimeout(r, 250));
    return Buffer.from(await page.screenshot({ type: 'jpeg', quality: 86 })); } finally { await browser.close(); }
}
const keyOf = c => `${c.version}:${c.name}:${c.ticker}`;
// The finished card for a coin, drawing it first if this version has none yet. Null when there is no browser to draw with.
export async function cardFor(id, draw = true) {
  const c = await one(`select id,name,ticker,version,image,poster,card,card_key from coins where id=$1 and status not in ('draft','sending','dropped')`, id); if (!c || !c.image) return null;
  if (c.card && c.card_key === keyOf(c)) return Buffer.from(c.card, 'base64'); if (!draw || !chromeAt()) return null;
  const buf = await solo(() => render(c)); await q('update coins set card=$2, card_key=$3 where id=$1', id, buf.toString('base64'), keyOf(c)); return buf;
}
// after a restart, draw the cards that are missing, one at a time, so a crawler never has to wait for one
export async function warmCards() { if (!chromeAt()) return; for (const c of await q(`select id from coins where status not in ('draft','sending','dropped') and version>0 and image is not null and (card is null or card_key is distinct from (version || ':' || name || ':' || ticker)) order by created desc limit 60`)) await cardFor(c.id).catch(e => console.error('card', c.id, e.message)); }
