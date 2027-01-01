// Local only: screenshots of the real Studio and launch pages at 2x, for the UI films.
import puppeteer from 'puppeteer-core'; import { readFileSync, mkdirSync } from 'node:fs';
const sess = JSON.parse(readFileSync('/tmp/g/sess.json', 'utf8')), wait = ms => new Promise(r => setTimeout(r, ms)), out = '/tmp/p/f/ui'; mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900, deviceScaleFactor: 2 }); p.on('pageerror', e => /localStorage/.test(e.message) || console.log('ERR', e.message));
await p.evaluateOnNewDocument(s => { try { localStorage.setItem('hf-session', JSON.stringify(s)); } catch {} }, sess);
const shot = async n => { await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 92 }); console.log('shot', n); };
await p.goto('http://localhost:4790/studio/aaaaaaaaaaaa'); await wait(9000); await p.evaluate(() => scrollTo(0, 60)); await wait(300);
const r = await p.evaluate(() => { const q = document.querySelector('#st-view').getBoundingClientRect(); return [q.x, q.y, q.width, q.height]; }), cx = r[0] + r[2] * .5, cy = r[1] + r[3] * .5;
console.log('view', r.map(Math.round).join(',')); await shot(0);
await p.mouse.click(cx, cy + 6); await wait(900); console.log(await p.evaluate(() => document.querySelector('#st-sel').textContent)); await shot(1);
await p.mouse.move(cx, cy + 6); await p.mouse.down(); await p.mouse.move(cx + 190, cy - 70, { steps: 12 }); await p.mouse.up(); await wait(900); console.log(await p.evaluate(() => document.querySelector('#st-sel').textContent)); await shot(2);
await p.select('#st-add', 'gate'); await p.evaluate(() => { const c = document.querySelector('#st-col'); c.value = '#ff5ad0'; }); await p.click('[data-op=add]'); await wait(500); await p.click('[data-op=scale][data-k="1"]'); await wait(900); await shot(3);
await p.type('#st-msg', 'Add a night mode with headlights'); await wait(300); await shot(4);
await p.evaluate(() => { const c = document.querySelector('#st-chat'); c.insertAdjacentHTML('beforeend', '<p class="st-b me">Add a night mode with headlights</p><p class="st-b">Sure. The sky goes dark after wave three and the rover gets headlights that light the wrecks.</p><p class="st-note">Queued for the next version: Add a night phase after wave three with rover headlights.</p>'); c.scrollTop = c.scrollHeight; document.querySelector('#st-msg').value = ''; }); await wait(300); await shot(5);
await p.click('#st-save'); await wait(700); await p.click('[data-mode=play]'); await wait(7000); const f = p.frames().find(x => x.url().includes('/play/')); await p.mouse.click(cx, cy); await p.keyboard.down('KeyW'); await wait(2500); await shot(6); await p.keyboard.up('KeyW');
// launch page
await p.goto('http://localhost:4790/launch'); await wait(2500); await p.evaluate(() => { document.querySelector('#coin-form').scrollIntoView(); scrollBy(0, -110); }); await wait(500); await shot(10);
await p.type('#idea', 'Salvage glowing crystals from a flooded jungle before the fog closes in. Each crystal slows you down.'); await wait(300); await shot(11);
await p.evaluate(() => document.querySelector('input[name=world][value=custom]').click()); await wait(400); await p.type('#world-idea', 'A flooded jungle at dusk. Green fog, glowing crystals, ruined stone pillars.'); await wait(300); await shot(12);
await p.type('#coin-name', 'Fogline'); await p.type('#coin-ticker', 'FOG'); await wait(400); await p.evaluate(() => { document.querySelector('#coin-name').scrollIntoView({ block: 'center' }); }); await wait(500); await shot(13);
await b.close();
