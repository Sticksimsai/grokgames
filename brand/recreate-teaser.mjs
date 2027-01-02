import puppeteer from 'puppeteer-core'; import { readFileSync } from 'node:fs';
const b64 = p => 'data:image/jpeg;base64,' + readFileSync(p).toString('base64'), font = w => 'data:font/woff2;base64,' + readFileSync(`node_modules/@fontsource/barlow/files/barlow-latin-${w}-normal.woff2`).toString('base64');
const GG = c => `<svg viewBox="0 0 60 30" style="overflow:visible"><g transform="translate(3.5 1) skewX(-8)" fill="none" stroke="${c}" stroke-width="5.8" stroke-linejoin="miter"><path d="M26 2.7H9.5L4.7 7.5v13L9.5 25.3H23.3V14H14"/><path d="M54 2.7H37.5l-4.8 4.8v13l4.8 4.8H51.3V18.6"/><path d="M54 14H42"/></g></svg>`;
const dots = Array.from({ length: 46 }, (_, i) => `<i style="left:${(i * 37 + 11) % 100}%;top:${(i * 53 + 7) % 100}%;${i % 3 ? '' : 'width:4px;height:4px;opacity:.6'}"></i>`).join('');
const stages = ['Plan', 'Write', 'Play-test', 'Review', 'Live'];
const html = `<style>@font-face{font-family:B;font-weight:400;src:url(${font(400)})}@font-face{font-family:B;font-weight:700;src:url(${font(700)})}
*{box-sizing:border-box;margin:0}body{width:1600px;height:900px;background:#000;color:#fff;font-family:B;overflow:hidden;position:relative}
.l{position:absolute;left:70px;top:86px;width:760px}.p{display:flex;gap:16px;padding:22px 0}.p+.p{border-top:1px solid #2a2a2a}
.a{flex:none;width:58px;height:58px;border-radius:50%;background:#2b2b2b;display:grid;place-items:center}.a.gg{background:#fff}.a svg{width:36px;height:18px}
.a b{font-size:26px;color:#9a9a9a}.w{font-size:21px;color:#8b8b8b}.w b{color:#fff;font-size:23px;margin-right:8px}.t{font-size:29px;line-height:1.32;margin-top:4px}.t u{text-decoration:none;color:#9cc8ff}
.line{position:absolute;left:98px;top:166px;width:2px;height:78px;background:#2a2a2a}
.c{margin-top:16px;border:1px solid #2a2a2a;border-radius:20px;overflow:hidden}.s{position:relative;height:300px;background:#050505}.s img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.5}
.s i{position:absolute;width:6px;height:6px;border-radius:50%;background:#fff;opacity:.9}.s span{position:absolute;left:16px;bottom:14px;font-size:19px;background:rgba(0,0,0,.66);padding:5px 12px;border-radius:999px}
.st{display:flex;justify-content:space-between;padding:16px 22px 18px;font-size:19px;color:#6f6f6f;position:relative}.st::before{content:"";position:absolute;left:30px;right:30px;top:25px;height:1px;background:#3a3a3a}
.st b{position:relative;display:grid;justify-items:center;gap:8px;font-weight:400}.st b::before{content:"";width:13px;height:13px;border-radius:50%;border:2px solid #6f6f6f;background:#000;margin-top:3px}.st b.on{color:#fff;font-weight:700}.st b.on::before{background:#fff;border-color:#fff;width:17px;height:17px;margin-top:1px}.st b.done::before{background:#6f6f6f}
.r{position:absolute;left:920px;right:70px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;align-items:flex-start}
.r svg{width:120px;height:60px;margin-bottom:40px}.r h1{font-size:104px;line-height:.98;letter-spacing:-.02em}.r p{margin-top:30px;font-size:30px;line-height:1.35;color:#a9a9a9;max-width:560px}
.r span{margin-top:38px;display:inline-flex;align-items:center;height:56px;padding:0 30px;border-radius:999px;border:1px solid #5a5a5a;font-weight:700;font-size:23px}</style>
<div class="l"><div class="line"></div>
<div class="p"><div class="a"><b>P</b></div><div><div class="w"><b>Player</b>@player</div><div class="t"><u>@GGame_Studio</u> recreate it at night, with lava rivers and twice the drones</div></div></div>
<div class="p"><div class="a gg">${GG('#000')}</div><div style="flex:1"><div class="w"><b>Grok Games Studios</b>@GGame_Studio</div><div class="t">Recreating it with your change. Grok is building it now, watch it live:</div>
<div class="c"><div class="s"><img src="${b64('/tmp/p/f/k-mars/30.jpg')}">${dots}<span>The agent is recreating this game right now</span></div><div class="st">${stages.map((s, i) => `<b class="${i === 1 ? 'on' : i < 1 ? 'done' : ''}">${s}</b>`).join('')}</div></div></div></div></div>
<div class="r">${GG('#fff')}<h1>Reply.<br>Recreate.</h1><p>Tag us under any game post and say what to change. A Grok agent rebuilds it while you watch.</p><span>Coming soon</span></div>`;
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), p = await br.newPage(); await p.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.5 }); await p.setContent(html); await p.evaluate(() => document.fonts.ready); await new Promise(r => setTimeout(r, 400));
await p.screenshot({ path: '/mnt/user-data/outputs/gg-recreate-teaser.png' }); await br.close();
