import puppeteer from 'puppeteer-core'; import { readFileSync, writeFileSync } from 'node:fs';
const sess = JSON.parse(readFileSync('/tmp/g/sess2.json', 'utf8')), wait = ms => new Promise(r => setTimeout(r, ms)), out = '/tmp/p/f/ui';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage(); await p.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 2 }); await p.evaluateOnNewDocument(s => { try { localStorage.setItem('hf-session', JSON.stringify(s)); } catch {} }, sess);
await p.goto('http://localhost:4790/studio/aaaaaaaaaaaa'); await wait(9000);
await p.evaluate(() => { const c = document.querySelector('#st-chat'); c.style.maxHeight = 'none'; c.insertAdjacentHTML('beforeend', '<p class="st-b me" id="f-dev">Make it night, with headlights on the rover</p><p class="st-b" id="f-bot" style="color:transparent">Night it is. The sky goes dark, the cells get light beacons so you can still find them, and the rover gets headlights and a trail.</p><p class="st-note" id="f-note" style="visibility:hidden">Queued for the next version: Turn the map to night with beacons on the cells and headlights on the rover.</p>'); });
await wait(400); const rect = s => p.evaluate(s => { const q = document.querySelector(s).getBoundingClientRect(); return [q.x, q.y, q.width, q.height].map(v => Math.round(v * 10) / 10); }, s);
const geo = { dev: await rect('#f-dev'), bot: await rect('#f-bot'), note: await rect('#f-note'), msg: await rect('#st-msg'), send: await rect('#st-say .btn'), add: await rect('[data-op=add]') }; writeFileSync('/tmp/g/geo3.json', JSON.stringify(geo)); console.log(JSON.stringify(geo));
await p.screenshot({ path: `${out}/31.jpg`, type: 'jpeg', quality: 92 });
await p.evaluate(() => { document.querySelector('#f-bot').style.color = ''; document.querySelector('#f-note').style.visibility = ''; }); await wait(300); await p.screenshot({ path: `${out}/32.jpg`, type: 'jpeg', quality: 92 });
// the first state again, with the chat box sized the same way so nothing jumps between states
await p.evaluate(() => { for (const id of ['f-dev', 'f-bot', 'f-note']) document.getElementById(id).style.visibility = 'hidden'; }); await wait(300); await p.screenshot({ path: `${out}/30.jpg`, type: 'jpeg', quality: 92 });
await b.close(); console.log('done');
