// node film/shoot-game.js game.js 1600 900 100 /tmp/p/f/name   Steps a game frame by frame and saves JPEG frames 0..n-1.
import { createServer } from 'node:http'; import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'; import puppeteer from 'puppeteer-core'; import { composeGame } from '../lib/compose.js';
const [game, w, h, n, out] = process.argv.slice(2), page1 = composeGame(readFileSync(game, 'utf8'), 'film'); mkdirSync(out, { recursive: true });
const srv = createServer((q, r) => { const p = q.url.split('?')[0]; if (p === '/f.html') { r.setHeader('content-type', 'text/html'); return r.end(page1); } const f = '.' + p.replace('/vendor/three', '/node_modules/three'); if (!existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', 'text/javascript'); r.end(readFileSync(f)); }).listen(0);
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', protocolTimeout: 600000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage(); await p.setViewport({ width: +w, height: +h }); p.on('pageerror', e => console.log('ERR', e.message));
await p.goto(`http://localhost:${srv.address().port}/f.html#auto-bare-film`); await p.waitForFunction('document.querySelector("canvas")');
await p.evaluate(() => { let go; addEventListener('message', e => e.data?.ggs === 'stepped' && go?.()); window.__step = (n, grab) => new Promise(r => { go = () => r(grab ? document.querySelector('canvas').toDataURL('image/jpeg', .93) : 0); postMessage({ ggs: 'step', n }, '*'); }); });
await p.evaluate(() => __step(50, 0));
for (let i = 0; i < +n; i++) writeFileSync(`${out}/${i}.jpg`, Buffer.from((await p.evaluate(k => __step(k, 1), +(process.env.STEP || 1))).split(',')[1], 'base64'));
await b.close(); srv.close(); console.log('done', out);
