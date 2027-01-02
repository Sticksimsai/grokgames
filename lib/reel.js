// The moving picture on a game's tile: five seconds of the real game being played, filmed here and kept with the coin.
// The game's own clock is stepped one frame at a time, so the clip is smooth however slowly this machine draws it.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url'; import { tmpdir } from 'node:os'; import path from 'node:path';
import { q, one } from './db.js';
import { solo, chromeAt, ARGS } from './playtest.js';

const FPS = 30, LEN = 150, FADE = 12, RUN_UP = 75;
// A busy little server draws far slower than a desktop, so a few frames are timed first and the first of these that fits the budget is filmed.
// w, h: what the game is drawn at. every: game frames per picture. len: length of the loop in game frames.
const TAKES = [{ w: 960, h: 540, every: 1, len: LEN }, { w: 640, h: 360, every: 1, len: LEN }, { w: 640, h: 360, every: 2, len: LEN }, { w: 640, h: 360, every: 2, len: 96 }, { w: 480, h: 270, every: 2, len: 96 }], BUDGET_MS = 150_000;
export const pictures = t => (t.len + FADE) / t.every;
export async function pickTake(time, budget = BUDGET_MS) { let size = '', ms = 0; for (const t of TAKES) { if (size !== `${t.w}`) { ms = await time(t); size = `${t.w}`; } if (ms * pictures(t) <= budget) return { ...t, ms }; } throw new Error(`too heavy to film here, ${Math.round(ms)} ms a picture`); }
let tools; export const canFilm = () => { if (tools === undefined) { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); tools = true; } catch { tools = false; } } return tools && !!chromeAt(); };
// what the hands do while the camera rolls: drive, lean one way then the other, and fire in bursts
const HANDS = [[0, 'down', 'KeyW'], [10, 'down', 'KeyD'], [30, 'up', 'KeyD'], [46, 'down', 'KeyF'], [58, 'up', 'KeyF'], [70, 'down', 'KeyA'], [92, 'up', 'KeyA'], [104, 'down', 'KeyF'], [118, 'up', 'KeyF'], [128, 'down', 'KeyD'], [140, 'up', 'KeyD']];

export const filmGame = (url, limitMs = 330_000) => solo(async () => {
  const { default: puppeteer } = await import('puppeteer-core'), dir = mkdtempSync(path.join(tmpdir(), 'ggs-reel-')), out = path.join(dir, 'a.mp4'), origin = new URL(url).origin;
  const browser = await puppeteer.launch({ executablePath: fileURLToPath(new URL('./quiet-chrome.sh', import.meta.url)), args: ARGS, env: { ...process.env, REEL_CHROME: chromeAt() }, protocolTimeout: 90_000 }); let ff, late = false, at = 'loading';
  const clock = setTimeout(() => { late = true; browser.close().catch(() => {}); }, limitMs);
  try {
    const page = await browser.newPage(); await page.setViewport({ width: TAKES[0].w, height: TAKES[0].h }); await page.setRequestInterception(true); // a game may only talk to this site
    page.on('request', r => r.url().startsWith(origin) || /^(data|blob):/.test(r.url()) ? r.continue() : r.abort());
    let broke = null; page.on('pageerror', e => { broke ||= String(e.message).slice(0, 200); });
    await page.evaluateOnNewDocument(() => { addEventListener('message', e => { if (e.data?.ggs === 'start') self.__started = true; if (e.data?.ggs === 'over') self.__over = true; if (e.data?.ggs === 'stepped') self.__go?.(); });
      self.__step = (n, quick, grab) => new Promise(ok => { self.__go = () => ok(grab ? document.querySelector('canvas').toDataURL('image/jpeg', .9) : 0); postMessage({ ggs: 'step', n, quick }, '*'); }); });
    await page.goto(`${url}#auto-film-lite-bare`, { waitUntil: 'load', timeout: 90_000 }); await page.waitForFunction(() => self.__started, { timeout: 75_000 });
    await page.evaluate(() => __step(2, false)); await page.waitForNetworkIdle({ idleTime: 1500, timeout: 30_000 }).catch(() => {}); // characters and sets arrive after the first frame
    at = 'timing'; const hands = async i => { for (const [at, way, key] of HANDS) if (i >= 0 && i % LEN === at) await page.keyboard[way](key); if (await page.evaluate(() => { const o = self.__over; self.__over = false; return o; })) await page.keyboard.press('Enter'); }; // a run that ends starts again
    for (let i = 0; i < RUN_UP; i += 15) { if (i === 0) await page.keyboard.down('KeyW'); await page.evaluate(() => __step(15, true)); }
    const take = await pickTake(async t => { await page.setViewport({ width: t.w, height: t.h }); await page.evaluate(() => __step(1, false, true)); const from = performance.now(); for (let i = 0; i < 3; i++) await page.evaluate(() => __step(1, false, true)); return (performance.now() - from) / 3; });
    const loop = pictures(take), fps = FPS / take.every, fade = FADE / take.every; at = `filming at ${take.w}x${take.h}, ${Math.round(take.ms)} ms a picture`;
    // the last moments melt into the first, so the loop has no visible cut
    const t = fade / fps; ff = spawn('nice', ['-n', '15', 'ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-filter_complex', `[0]scale=640:360:flags=${take.w > 640 ? 'area' : 'bicubic'},split[a][b];[a]trim=start_frame=${fade},setpts=PTS-STARTPTS[m];[b]trim=end_frame=${fade},setpts=PTS-STARTPTS[h];[m][h]xfade=duration=${t}:offset=${(take.len - FADE) / FPS},format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '1', '-crf', '27', '-maxrate', '1400k', '-bufsize', '2800k', '-movflags', '+faststart', out], { stdio: ['pipe', 'ignore', 'pipe'] });
    let said = ''; ff.stderr.on('data', d => { said += d; }); ff.stdin.on('error', () => {}); const done = new Promise((ok, no) => { ff.on('error', no); ff.on('close', code => code ? no(new Error(said.slice(0, 200) || 'ffmpeg failed')) : ok()); }); done.catch(() => {});
    const sizes = [];
    for (let i = 0; i < loop; i++) { for (let j = 0; j < take.every; j++) await hands(i * take.every + j); const buf = Buffer.from((await page.evaluate(n => __step(n, true, true), take.every)).split(',')[1], 'base64'); sizes.push(buf.length); if (!ff.stdin.write(buf)) await Promise.race([new Promise(r => ff.stdin.once('drain', r)), done]); }
    ff.stdin.end(); await done; if (broke) throw new Error(`the game broke while filming: ${broke}`);
    if (Math.max(...sizes) < 9000) throw new Error('the picture stayed empty'); // a black or single-colour screen
    return Object.assign(readFileSync(out), { take });
  } catch (e) { throw late ? new Error(`took too long while ${at}`) : e; } finally { clearTimeout(clock); ff?.kill('SIGKILL'); await browser.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});

// One game at a time, and only when nothing is being built. A game that got a new version is filmed again, at most every six hours.
// One that can't be filmed is tried twice and then left with its still picture until it gets a new version.
const TAPE = 2; // raise this when filming gets better, and games it gave up on are tried again
let rolling = false;
export async function filmNext(base, idle = () => true) {
  if (rolling || !idle() || !canFilm()) return null;
  const c = await one(`select id, version from coins where version>0 and clip_v<version and status in ('live','asleep') and not (hidden and mint_secret is not null) and (clip_bad<>version*10+$1 or clip_fails<2) and (clip_try is null or clip_try<now()-interval '6 hours') order by hidden, clip_v, plays desc limit 1`, TAPE); if (!c) return null;
  rolling = true;
  try { await q('update coins set clip_try=now() where id=$1', c.id); const mp4 = await filmGame(`${base}/play/${c.id}`); await q(`insert into clips(coin,version,video) values($1,$2,$3) on conflict (coin) do update set version=$2, video=$3`, c.id, c.version, mp4.toString('base64')); await q('update coins set clip_v=$2 where id=$1', c.id, c.version); console.log('clip', c.id, `v${c.version}`, `${Math.round(mp4.length / 1024)} KB`, `${mp4.take.w}x${mp4.take.h}`, `${Math.round(mp4.take.ms)} ms a picture`); return c.id; }
  catch (e) { console.error('clip', c.id, e.message); await q('update coins set clip_fails=case when clip_bad=$2 then clip_fails+1 else 1 end, clip_bad=$2 where id=$1', c.id, c.version * 10 + TAPE).catch(() => {}); return null; } finally { rolling = false; }
}
