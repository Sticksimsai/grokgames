import { createServer } from 'node:http'; import { readFileSync, existsSync } from 'node:fs'; import puppeteer from 'puppeteer-core'; import { composeGame, checkGame } from '/home/claude/grokgames/lib/compose.js';
const files = process.argv.slice(2), pages = {};
files.forEach((f, i) => { const [path, like] = f.split('@'); let code = readFileSync(path, 'utf8'); if (like) code = code.replace('LIKE', like); const bad = checkGame(code); if (bad) console.log(f, 'CHECK', bad); pages['/p' + i + '.html'] = composeGame(code, 't'); });
const srv = createServer((q, r) => { const p = q.url.split('?')[0]; if (pages[p]) { r.setHeader('content-type', 'text/html'); return r.end(pages[p]); } const f = '/home/claude/grokgames' + p.replace('/vendor/three', '/node_modules/three'); if (!existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', 'text/javascript'); r.end(readFileSync(f)); }).listen(0);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const wait = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < files.length; i++) {
  const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 }); p.on('pageerror', e => console.log(files[i], 'ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log(files[i], 'console', m.text().slice(0, 300)));
  await p.goto(`http://localhost:${srv.address().port}/p${i}.html#auto-bare`); await wait(2500); await p.keyboard.down('KeyW'); await wait(3500); await p.screenshot({ path: `/tmp/g/s${i}.jpg`, type: 'jpeg', quality: 94 }); await p.close();
}
await b.close(); srv.close(); console.log('done');
