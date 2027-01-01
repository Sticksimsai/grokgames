// node film/shoot.js mars 1280 720 240 out.mp4   Renders a clip frame by frame. Pass "still" and a frame number to get one picture.
import { createServer } from 'node:http'; import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'; import { spawn } from 'node:child_process'; import puppeteer from 'puppeteer-core'; import { composeGame } from '../lib/compose.js';
const [world, w, h, n, out, mode, at] = process.argv.slice(2), W = +w, H = +h, N = +n, HEAD = 45, page1 = composeGame(readFileSync('film/film.js', 'utf8'), 'film');
const srv = createServer((q, r) => { const p = q.url.split('?')[0]; if (p === '/f.html') { r.setHeader('content-type', 'text/html'); return r.end(page1); } const f = '.' + p.replace('/vendor/three', '/node_modules/three'); if (!existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', 'text/javascript'); r.end(readFileSync(f)); }).listen(0);
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', protocolTimeout: 600000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage(); await p.setViewport({ width: W, height: H }); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 400)));
await p.goto(`http://localhost:${srv.address().port}/f.html#${world}-auto-bare-film`); await p.waitForFunction('document.querySelector("canvas")');
await p.evaluate(() => { let go; addEventListener('message', e => e.data?.ggs === 'stepped' && go?.()); window.__step = (n, grab) => new Promise(r => { go = () => r(grab ? document.querySelector('canvas').toDataURL('image/jpeg', .95) : 0); postMessage({ ggs: 'step', n }, '*'); }); });
const buf = s => Buffer.from(s.split(',')[1], 'base64');
if (mode === 'still') { await p.evaluate(k => __step(k, 0), HEAD + +at - 1); writeFileSync(out, buf(await p.evaluate(() => __step(1, 1)))); }
else {
  const X = 15; // the last half second fades into the run-up, so the loop has no visible cut
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-filter_complex', `[0]split[a][b];[a]trim=start_frame=${X},setpts=PTS-STARTPTS[m];[b]trim=end_frame=${X},setpts=PTS-STARTPTS[h];[m][h]xfade=duration=${X / 30}:offset=${(N - X) / 30},format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  await p.evaluate(k => __step(k, 0), HEAD - X - 1); const t0 = Date.now();
  for (let i = 0; i < N + X; i++) { const s = await p.evaluate(() => __step(1, 1)); if (!ff.stdin.write(buf(s))) await new Promise(r => ff.stdin.once('drain', r)); if (i % 30 === 29) console.log(world, i + 1, ((Date.now() - t0) / (i + 1) | 0) + 'ms/frame'); }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
}
await b.close(); srv.close();
