import puppeteer from 'puppeteer-core'; import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
const sess = JSON.parse(readFileSync('/tmp/g/sess2.json', 'utf8')), wait = ms => new Promise(r => setTimeout(r, ms)), out = '/tmp/p/f/ui'; mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage(); await p.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 2 }); p.on('pageerror', e => /localStorage/.test(e.message) || console.log('ERR', e.message));
await p.evaluateOnNewDocument(s => { try { localStorage.setItem('hf-session', JSON.stringify(s)); } catch {} }, sess);
const shot = async n => { await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 92 }); console.log('shot', n); }, rect = s => p.evaluate(s => { const q = document.querySelector(s).getBoundingClientRect(); return [q.x, q.y, q.width, q.height].map(v => Math.round(v * 10) / 10); }, s);
const open = async id => { await p.goto(`http://localhost:4790/studio/${id}`); await wait(9000); };
await open('aaaaaaaaaaaa');
const geo = { view: await rect('#st-view'), chat: await rect('#st-chat'), msg: await rect('#st-msg'), send: await rect('#st-say .btn'), last: await p.evaluate(() => { const q = [...document.querySelectorAll('#st-chat .st-b')].at(-1).getBoundingClientRect(); return [q.x, q.y, q.width, q.height]; }), tools: await rect('.st-tools'), top: await rect('.st-top') };
writeFileSync('/tmp/g/geo.json', JSON.stringify(geo)); console.log(JSON.stringify(geo)); await shot(20);
await open('bbbbbbbbbbbb'); await shot(21);
const r = geo.view, cx = r[0] + r[2] * .5, cy = r[1] + r[3] * .5;
// pick the nearest crystal-ish thing right of centre, drag it, then add a gate
let sel = ''; for (const [dx, dy] of [[0, 6], [120, -40], [-140, 30], [200, 60], [-60, -90], [60, 110]]) { await p.mouse.click(cx + dx, cy + dy); await wait(500); await p.mouse.click(cx + dx, cy + dy); await wait(800); sel = await p.evaluate(() => document.querySelector('#st-sel').textContent); if (!/^Click/.test(sel)) { console.log('picked', dx, dy, sel); writeFileSync('/tmp/g/pick.json', JSON.stringify([cx + dx, cy + dy])); await shot(22); await p.mouse.move(cx + dx, cy + dy); await p.mouse.down(); await p.mouse.move(cx + dx + 170, cy + dy - 90, { steps: 12 }); await p.mouse.up(); await wait(900); await shot(23); break; } }
await p.select('#st-add', 'gate'); await p.evaluate(() => { document.querySelector('#st-col').value = '#ffb25a'; }); await p.click('[data-op=add]'); await wait(500); await p.click('[data-op=scale][data-k="1"]'); await wait(900); await shot(24);
await p.click('#st-undo'); await wait(6000); await p.click('[data-mode=play]'); await wait(8000); await p.mouse.click(cx, cy); await p.keyboard.down('KeyW'); await wait(3000); await shot(25); await p.keyboard.down('KeyD'); await wait(1800); await shot(26); await p.keyboard.up('KeyW'); await p.keyboard.up('KeyD');
await b.close();
