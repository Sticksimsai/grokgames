// Opens a build in headless Chrome, presses some keys, and reports errors plus screenshots for the critic.
import { existsSync } from 'node:fs';
const CHROME = process.env.CHROME_PATH ?? ['/usr/bin/chromium', '/usr/bin/google-chrome'].find(existsSync);
// Set CHROME_PATH to an empty string to turn play-testing off.
export const canPlaytest = () => !!CHROME && existsSync(CHROME);

// One browser at a time: two software-rendered games on one CPU starve each other until the page load times out.
let line = Promise.resolve();
export const chromeAt = () => canPlaytest() ? CHROME : null;
// anything else that needs the browser waits its turn in the same line
export function solo(fn) { const run = line.then(fn); line = run.catch(() => {}); return run; }
export function playtest(url, onFrame) { const run = line.then(() => once(url, onFrame).catch(e => /timeout|Target closed|Protocol error/i.test(e.message) ? once(url, onFrame) : Promise.reject(e))); line = run.catch(() => {}); return run; }
const ARGS = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--disable-dev-shm-usage'];
// Sends what the page shows, a few pictures a second, to whoever is watching the build.
export async function cast(page, onFrame, every = 300) {
  if (!onFrame) return; let at = 0;
  try { const cdp = await page.createCDPSession(); cdp.on('Page.screencastFrame', f => { cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); if (Date.now() - at < every) return; at = Date.now(); try { onFrame(f.data, page.url()); } catch {} }); await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 55, maxWidth: 960, maxHeight: 540, everyNthFrame: 1 }); } catch {}
}
// A browser for reading public pages. It waits its turn like everything else that needs Chrome.
export const browse = fn => solo(async () => { const { default: puppeteer } = await import('puppeteer-core'); const browser = await puppeteer.launch({ executablePath: CHROME, args: ARGS }); try { return await fn(browser); } finally { await browser.close(); } });
async function once(url, onFrame) {
  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: CHROME, args: ARGS });
  const origin = new URL(url).origin;
  try {
    const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
    await page.setRequestInterception(true); // a game may only talk to this site, even in the test browser
    page.on('request', r => r.url().startsWith(origin) || /^(data|blob):/.test(r.url()) ? r.continue() : r.abort());
    const errors = new Set(); page.on('pageerror', e => errors.add(String(e.message).slice(0, 300)));
    await page.evaluateOnNewDocument(() => addEventListener('message', e => { if (e.data?.ggs === 'start') self.__started = true; }));
    await cast(page, onFrame);
    await page.goto(url + '#auto', { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await page.waitForFunction(() => self.__started, { timeout: 75_000 }).catch(() => errors.add('The game never started.'));
    const wait = ms => new Promise(r => setTimeout(r, ms)), shots = [];
    const shot = async () => shots.push(`data:image/jpeg;base64,${await page.screenshot({ type: 'jpeg', quality: 76, encoding: 'base64' })}`);
    await wait(1500); await page.keyboard.down('KeyW'); await wait(2500); await shot();
    await page.keyboard.down('KeyD'); await page.keyboard.down('KeyF'); await wait(2500); await shot();
    for (const k of ['KeyD', 'KeyF', 'KeyW']) await page.keyboard.up(k);
    await wait(2500); await shot();
    return { errors: [...errors], shots };
  } finally { await browser.close(); }
}
