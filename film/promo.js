// node film/promo.js main out.mp4            renders the whole film (no sound)
// node film/promo.js main sheet.jpg 10,70,150 saves the given frames side by side, for checking
import { createServer } from 'node:http'; import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'; import { spawn, execFileSync } from 'node:child_process'; import puppeteer from 'puppeteer-core';
const [which, out, picks] = process.argv.slice(2), FRAMES = process.env.FRAMES || '/tmp/p/f', FPSK = process.env.FPS === '60' ? 2 : 1;
const srv = createServer((q, r) => { const p = q.url.split('?')[0], f = p === '/' ? (process.env.PAGE || 'film/promo.html') : p.startsWith('/nu/') ? '/tmp/nu' + p.slice(3) : p.startsWith('/f/') ? FRAMES + p.slice(2) : p.startsWith('/fonts/') ? 'node_modules/@fontsource/barlow/files' + p.slice(6) : null; if (!f || !existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : f.endsWith('.jpg') ? 'image/jpeg' : 'font/woff2'); r.end(readFileSync(f)); }).listen(0);
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', protocolTimeout: 600000, args: ['--no-sandbox'] }), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto(`http://localhost:${srv.address().port}/?v=${which}`); await p.evaluate(() => ready); const N = await p.evaluate(() => frames), buf = s => Buffer.from(s.split(',')[1], 'base64');
if (out.endsWith('.png')) { await p.evaluate(n => renderFrame(n), +(picks || 0)); writeFileSync(out, buf(await p.evaluate(() => document.getElementById('c').toDataURL('image/png')))); }
else if (picks) { const files = []; for (const n of picks.split(',')) { const f = `/tmp/p/pick-${n}.jpg`; writeFileSync(f, buf(await p.evaluate(n => renderFrame(n), +n))); files.push(f); } execFileSync('montage', [...files, '-tile', '4x', '-geometry', '640x360+3+3', out]); }
else {
  const tmp = out.replace(/\.mp4$/, '.part.mp4'), ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(30 * FPSK), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', tmp], { stdio: ['pipe', 'inherit', 'inherit'] }), t0 = Date.now();
  for (let n = 0; n < N * FPSK; n++) { const s = await p.evaluate(n => renderFrame(n), n / FPSK); if (!ff.stdin.write(buf(s))) await new Promise(r => ff.stdin.once('drain', r)); if (n % 60 === 59) console.log(which, n + 1, ((Date.now() - t0) / (n + 1) | 0) + 'ms/frame'); }
  ff.stdin.end(); const code = await new Promise(r => ff.on('close', r)); if (code === 0) renameSync(tmp, out); else process.exitCode = 1;
}
await b.close(); srv.close();
