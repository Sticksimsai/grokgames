import puppeteer from 'puppeteer-core'; import { readFileSync, writeFileSync } from 'node:fs';
const b64 = p => 'data:image/jpeg;base64,' + readFileSync(p).toString('base64'), font = w => 'data:font/woff2;base64,' + readFileSync(`node_modules/@fontsource/barlow/files/barlow-latin-${w}-normal.woff2`).toString('base64');
const cards = [['Doge Mission', '/tmp/p/f/d0/80.jpg', '50% 50%', 0], ['Mars', 'public/posters/mars.jpg', '74% 50%', 34], ['Neon city', 'public/posters/neon.jpg', '72% 50%', -18], ['Moon walk', '/tmp/p/f/d4/100.jpg', '55% 50%', 26], ['Meadow', '/tmp/p/f/mead/5.jpg', '50% 50%', -8]];
const GG = c => `<svg viewBox="0 0 60 30" style="overflow:visible"><g transform="translate(3.5 1) skewX(-8)" fill="none" stroke="${c}" stroke-width="5.6" stroke-linejoin="miter"><path d="M26 2.7H9.5L4.7 7.5v13L9.5 25.3H23.3V14H14"/><path d="M54 2.7H37.5l-4.8 4.8v13l4.8 4.8H51.3V18.6"/><path d="M54 14H42"/></g></svg>`;
const html = `<style>@font-face{font-family:B;font-weight:400;src:url(${font(400)})}@font-face{font-family:B;font-weight:700;src:url(${font(700)})}
*{box-sizing:border-box;margin:0}body{width:1500px;height:600px;background:#000;color:#fff;font-family:B;overflow:hidden;position:relative}
.row{position:absolute;left:-46px;top:96px;display:flex;gap:14px}.c{position:relative;width:176px;height:400px;border-radius:18px;overflow:hidden;background:#111;flex:none;border:1px solid #2a2a2a}
.c>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.c::after{content:"";position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.3),transparent 30%,transparent 55%,rgba(0,0,0,.88))}
.a{position:absolute;z-index:1;left:10px;top:10px;width:40px;height:40px;border-radius:50%;border:2px solid #fff;overflow:hidden}.a img{width:100%;height:100%;object-fit:cover}
.t{position:absolute;z-index:1;left:12px;right:10px;bottom:12px}.t b{display:block;font-size:19px;line-height:1.15}.t small{font-size:14px;color:#cfcfcf}
.fade{position:absolute;left:800px;top:0;width:170px;height:100%;background:linear-gradient(90deg,transparent,rgba(0,0,0,.55))}
.w{position:absolute;left:985px;right:40px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;align-items:flex-start}
.w svg{width:112px;height:56px;margin-bottom:34px}.w h1{font-size:45px;line-height:1.1;white-space:nowrap;font-weight:700;letter-spacing:-.01em}.w p{margin-top:20px;font-size:22px;line-height:1.35;color:#a9a9a9;max-width:410px}
.w span{margin-top:28px;display:inline-flex;align-items:center;height:48px;padding:0 26px;border-radius:999px;background:#fff;color:#000;font-weight:700;font-size:20px}</style>
<div class="row">${cards.map(([n, p, pos, dy]) => `<div class="c" style="margin-top:${dy}px"><img src="${b64(p)}" style="object-position:${pos}"><i class="a"><img src="${b64(p)}" style="object-position:${pos}"></i><div class="t"><b>${n}</b><small>Built by Grok</small></div></div>`).join('')}</div><div class="fade"></div>
<div class="w">${GG('#fff')}<h1>You describe the game.<br>Grok builds it.</h1><p>Every coin gets its own Grok agent. Play the games right in the post.</p><span>grokgames.studio</span></div>`;
const br = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), p = await br.newPage(); await p.setViewport({ width: 1500, height: 600, deviceScaleFactor: 2 }); await p.setContent(html); await p.evaluate(() => document.fonts.ready); await new Promise(r => setTimeout(r, 400));
await p.screenshot({ path: '/mnt/user-data/outputs/gg-x-banner-new-look.png' }); await br.close();
