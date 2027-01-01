import { arc, docsHtml, startLoop } from './docs.js';
// Grok Games Studios front end. Talks to the API when there is one. Without it, runs as a labelled preview with the sample games.
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Clean paths on the live site (/docs, /coin/abc). The static preview can only use #names.
const U = r => preview ? '#' + r : r === 'home' ? '/' : '/' + r.replace(/^(coin|docs)-/, '$1/');
const here = () => preview ? location.hash.slice(1) || 'home' : location.pathname.slice(1).replace(/^(coin|docs)\//, '$1-') || 'home';
const go = r => { if (preview) location.hash = r; else { history.pushState(null, '', U(r)); route(); } };
const store = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const WORLDS = { mars: 'Mars', neon: 'Neon city', reef: 'Deep reef', ice: 'Ice moon', orbit: 'Orbit' }, RIDES = { rover: 'Rover', car: 'Car', ship: 'Ship', runner: 'On foot' };
const IDEAS = [
  ['ice', 'runner', 'I want to outrun an avalanche with a flare gun and a backpack that gets heavier every time I pick something up'],
  ['neon', 'car', 'Getaway driver. Three drops across the city, and the cops get smarter after each one'],
  ['mars', 'rover', 'Tow broken rovers back to base before their batteries die. Towing makes me slow and the storm is coming'],
  ['reef', 'ship', 'A salvage sub with a tiny air tank. The good loot is always deeper than I should go'],
  ['orbit', 'ship', 'Clean up space junk, but every piece I shoot splits into faster pieces'],
  ['mars', 'runner', 'Alone at the base at night. Keep six lamps lit while something keeps putting them out'],
  ['neon', 'runner', 'Courier on foot. Jump the traffic, deliver the noodles, never let the soup go cold'],
];
const I = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>', like: '<svg viewBox="0 0 24 24"><path d="M12 20S4 15 4 9a4 4 0 0 1 8-1.500A4 4 0 0 1 20 9c0 6-8 11-8 11z"/></svg>',
  ask: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11h-9l-4 4v-4H4z"/></svg>', pad: '<svg viewBox="0 0 24 24"><path d="M7 7h10a4 4 0 0 1 4 4v3a3 3 0 0 1-5.500 1.500h-7A3 3 0 0 1 3 14v-3a4 4 0 0 1 4-4zM8 10v3M6.500 11.500h3M16 11v.1"/></svg>',
  trade: '<svg viewBox="0 0 24 24"><path d="M4 17l5-6 4 3 7-8M15 6h5v5"/></svg>', link: '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4M5 13v7h14v-7"/></svg>', up: '<svg viewBox="0 0 24 24"><path d="M6 14l6-6 6 6"/></svg>',
};
let cfg = { live: false }, preview = true, feed = { coins: [], posts: [], samples: [] }, mine = [], tab = 'new', me = store.get('hf-session'), stream = null, pad = { world: 'mars', ride: 'rover' }, pic = null, ownPic = false;
const liked = new Set(store.get('hf-likes') || []);
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); };
const ago = d => { const s = Math.max(1, (Date.now() - new Date(d)) / 1000); return s < 60 ? 'now' : s < 3600 ? `${s / 60 | 0}m` : s < 86400 ? `${s / 3600 | 0}h` : `${s / 86400 | 0}d`; };
const usd = n => `$${Math.max(0, n || 0).toFixed(2)}`;
async function api(path, body) {
  const r = await fetch('api/' + path, { method: body ? 'POST' : 'GET', headers: { ...(body && { 'content-type': 'application/json' }), ...(me && { authorization: 'Bearer ' + me.token }) }, body: body && JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) { if (r.status === 401) setMe(null); throw new Error(j.error); } return j;
}
const find = id => [...mine, ...feed.coins, ...feed.samples].find(c => c.id === id);
const cover = c => c.poster || c.image || posterOf(c.world);
const gameOf = c => c.game || (c.version ? `play/${c.id}` : `games/roam.html#${c.world}-${c.ride}`);

// ---- wallet ----
const wallet = () => window.phantom?.solana || window.solflare || window.solana;
function setMe(s) { me = s; store.set('hf-session', s); $('#wallet').textContent = s ? `${s.wallet.slice(0, 4)}...${s.wallet.slice(-4)}` : 'Connect wallet'; }
async function connect() {
  if (preview) { toast('Wallets work on the live site, not in this preview.'); return null; }
  const w = wallet(); if (!w) { toast('No Solana wallet found. Install Phantom or Solflare, then reload.'); return null; }
  try {
    await w.connect(); const address = w.publicKey.toString(); if (me?.wallet === address) return me;
    const at = Date.now(), msg = `Sign in to Grok Games Studios\nWallet: ${address}\nTime: ${at}\nThis does not send a transaction.`, out = await w.signMessage(new TextEncoder().encode(msg), 'utf8'), sig = out.signature || out;
    const { token } = await api('session', { wallet: address, at, signature: btoa(String.fromCharCode(...sig)) }); setMe({ wallet: address, token }); return me;
  } catch (e) { toast(e.message || 'Wallet connection cancelled.'); return null; }
}
$('#wallet').onclick = () => { if (me) { setMe(null); wallet()?.disconnect?.(); toast('Wallet disconnected.'); } else connect(); };

// ---- hero: types an idea, and the world behind it changes to match ----
const hero = $('#world'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, wait = ms => new Promise(r => setTimeout(r, ms));
const tell = (f, d) => f?.contentWindow?.postMessage(d, '*');
const posterOf = w => `posters/${({ mars: 'dust-run', neon: 'neon-toll', reef: 'quiet-reef', ice: 'whiteout', orbit: 'belt-sweep' })[w]}.jpg`;
addEventListener('message', e => { const f = $$('#world,#lw').find(x => x.contentWindow === e.source); if (f && e.data?.ggs === 'ready') { f.classList.add('ready'); if (f.id === 'lw') setTimeout(autoPic, 900); } });
const show = (f, w, r, jump = true) => { if (jump) f.classList.add('cut'); setTimeout(() => { tell(f, { ggs: 'set', world: w, ride: r }); f.classList.remove('cut'); }, jump ? 340 : 0); };
let eg = 0, heroOn = true;
(async function cycle() {
  const line = $('#eg'), mark = $('#mark'); await wait(900);
  for (;; eg = (eg + 1) % IDEAS.length) {
    const [w, r, s] = IDEAS[eg], prev = IDEAS[(eg + IDEAS.length - 1) % IDEAS.length][0];
    $('#pad').style.backgroundImage = `url(${posterOf(w)})`; show(hero, w, r, prev !== w);
    if (calm) { line.textContent = s; return; }
    for (let i = 1; i <= s.length; i++) { line.textContent = s.slice(0, i); mark.style.setProperty('--p', i / s.length); await wait(/[.,]/.test(s[i - 1]) ? 210 : 32); }
    await wait(4200); while (!heroOn || document.hidden) await wait(500);
  }
})();
$('#use').onclick = () => { const [w, r, s] = IDEAS[eg]; pad = { world: w, ride: r }; save({ prompt: s }); go('launch'); };

// ---- launch page ----
const draft = () => ({ name: '', ticker: '', prompt: '', x: '', telegram: '', ...store.get('gg-draft') }), save = d => store.set('gg-draft', { ...draft(), ...d });
const radios = (set, name, label) => `<fieldset><legend>${label}</legend>${Object.entries(set).map(([k, v]) => `<label class="pick"><input type="radio" name="${name}" value="${k}" ${pad[name] === k ? 'checked' : ''}>${v}</label>`).join('')}</fieldset>`;
const snap = f => new Promise(res => { const t = setTimeout(() => done(null), 1500), on = e => e.source === f.contentWindow && e.data?.ggs === 'shot' && done(e.data.data); function done(v) { clearTimeout(t); removeEventListener('message', on); res(/^data:image\/jpeg;base64,[\w+/=]+$/.test(v || '') ? v : null); } addEventListener('message', on); tell(f, { ggs: 'shot' }); });
const square = (src, cx = .5) => new Promise((res, rej) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'), n = c.width = c.height = 512, s = Math.min(i.width, i.height); c.getContext('2d').drawImage(i, Math.min(i.width - s, Math.max(0, i.width * cx - s / 2)), (i.height - s) / 2, s, s, 0, 0, n, n); res(c.toDataURL('image/jpeg', .86)); }; i.onerror = () => rej(new Error("That picture couldn't be read. Try a JPG or PNG.")); i.src = src; });
function setPic(p) { pic = p; $$('[data-pic]').forEach(i => { i.src = p; }); }
async function autoPic() { const f = $('#lw'); if (ownPic || !f) return; const shot = f.classList.contains('ready') && await snap(f); const p = await square(shot || posterOf(pad.world), shot ? .72 : .5).catch(() => null); if (p && !ownPic) setPic(p); }
function launch() {
  const d = draft(), sol = esc(cfg.launchSol ?? .05), field = (id, label, attrs, hint = '') => `<label class="field"><span>${label}</span><input id="${id}" autocomplete="off" ${attrs}>${hint}</label>`;
  $('#view').innerHTML = `<div class="launch"><header><h1>Launch a game</h1><p>One coin, one Grok agent. It starts building the moment your coin lands on Pump.fun.</p></header>
  <form id="coin-form" novalidate>
    <label class="field"><span>What's the game?</span><textarea id="idea" maxlength="1500" placeholder="Tow broken rovers back to base before their batteries die. Towing makes me slow and the storm is coming."></textarea><small><span>Say what the player does and what goes wrong.</span><button type="button" class="link" id="dice">Give me an idea</button></small></label>
    <div id="picks">${radios(WORLDS, 'world', 'World')}${radios(RIDES, 'ride', 'Player')}</div>
    <div class="two">${field('coin-name', 'Coin name', 'maxlength="32" placeholder="Last Tow"')}${field('coin-ticker', 'Ticker', 'maxlength="10" placeholder="TOW" style="text-transform:uppercase"')}</div>
    <div><span class="lab">Coin image</span><label class="drop" id="drop"><img data-pic alt=""><p><b id="pic-t">A shot of your world</b>Drop your own image here or tap to pick one. JPG, PNG or WebP. It gets cropped to a square.</p><input type="file" id="coin-pic" accept="image/png,image/jpeg,image/webp" aria-label="Coin image"></label><button type="button" class="link" id="unpic" ${ownPic ? '' : 'hidden'}>Use the world shot instead</button></div>
    <details class="more" ${d.x || d.telegram ? 'open' : ''}><summary>Add social links</summary><div class="two">${field('coin-x', 'X account', 'maxlength="60" placeholder="@lasttow"')}${field('coin-tg', 'Telegram', 'maxlength="60" placeholder="t.me/lasttow"')}</div></details>
  </form>
  <div class="side-view"><div class="screen"><img src="${posterOf(pad.world)}" alt="" id="lw-still"><iframe id="lw" title="Live view of the world you picked" src="games/roam.html#${pad.world}-${pad.ride}-auto-demo-bare" sandbox="allow-scripts${preview ? ' allow-same-origin' : ''}" tabindex="-1"></iframe></div>
    <div class="ticket"><img data-pic alt=""><div><b id="t-name"></b><span id="t-tick"></span></div></div>
    <dl class="spec"><div><dt>Built and run by</dt><dd>${esc(cfg.model || 'Grok 4.7')}</dd></div><div><dt>Fuel for version 1</dt><dd>${sol} SOL</dd></div><div><dt>Creator fees go to</dt><dd>The game's agent</dd></div></dl>
    <div class="send" style="margin-top:26px"><button class="btn" form="coin-form" id="fire">${preview ? 'Preview the launch' : 'Launch coin'}</button><p class="err" role="alert"></p><p style="color:var(--mute);font-size:15px">${preview ? 'This is a preview. No coin is created and no agent is called.' : `You approve one transaction. Network and Pump.fun costs are on top of the ${sol} SOL.`}</p></div></div></div>`;
  const lw = $('#lw'), err = $('.err'), ids = { prompt: '#idea', name: '#coin-name', ticker: '#coin-ticker', x: '#coin-x', telegram: '#coin-tg' };
  const ticket = () => { $('#t-name').textContent = $('#coin-name').value.trim() || 'Your coin'; $('#t-tick').textContent = '$' + ($('#coin-ticker').value.trim().toUpperCase() || 'TICKER'); };
  for (const [k, sel] of Object.entries(ids)) { $(sel).value = d[k]; $(sel).oninput = () => { save({ [k]: $(sel).value }); err.textContent = ''; ticket(); }; } ticket();
  const setPad = (w, r) => { const jump = w !== pad.world; pad = { world: w, ride: r }; for (const [n, v] of Object.entries(pad)) $(`input[name=${n}][value=${v}]`).checked = true; $('#lw-still').src = posterOf(w); show(lw, w, r, jump); setTimeout(autoPic, 1500); };
  $('#picks').onchange = () => setPad($('input[name=world]:checked').value, $('input[name=ride]:checked').value);
  $('#dice').onclick = () => { eg = (eg + 1) % IDEAS.length; const [w, r, s] = IDEAS[eg]; $('#idea').value = s; save({ prompt: s }); setPad(w, r); };
  const take = async f => { if (!f) return; const u = URL.createObjectURL(f); try { const p = await square(u); ownPic = true; setPic(p); $('#pic-t').textContent = 'Your image'; $('#unpic').hidden = false; err.textContent = ''; } catch (x) { err.textContent = x.message; } URL.revokeObjectURL(u); };
  $('#coin-pic').onchange = e => take(e.target.files[0]); const drop = $('#drop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over'); drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files[0]); };
  $('#unpic').onclick = () => { ownPic = false; $('#pic-t').textContent = 'A shot of your world'; $('#unpic').hidden = true; autoPic(); };
  if (ownPic && pic) { setPic(pic); $('#pic-t').textContent = 'Your image'; } else autoPic();
  $('#coin-form').onsubmit = async e => {
    e.preventDefault(); const btn = $('#fire'), c = { ...draft(), ...pad, image: pic }; for (const k of ['name', 'ticker', 'prompt', 'x', 'telegram']) c[k] = c[k].trim(); c.ticker = c.ticker.toUpperCase();
    const bad = c.prompt.length < 20 ? ['#idea', 'Tell the agent a bit more about the game. One or two sentences is plenty.'] : !c.name ? ['#coin-name', 'Give your coin a name.'] : !/^[A-Z0-9]{2,10}$/.test(c.ticker) ? ['#coin-ticker', 'Use 2 to 10 letters or numbers for the ticker.'] : null;
    if (bad) { err.textContent = bad[1]; return $(bad[0]).focus(); }
    err.textContent = ''; if (preview) return rehearse(c);
    if (!cfg.live) { err.textContent = 'Launches are not open yet. Your draft is saved in this browser.'; return; }
    btn.disabled = true;
    try {
      if (!me) { btn.textContent = 'Waiting for your wallet'; if (!await connect()) throw new Error('Connect a wallet to launch.'); }
      btn.textContent = 'Grok is checking your idea'; const r = await api('launch', c); btn.textContent = 'Approve in your wallet';
      if (!window.solanaWeb3) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/web3.js'; s.onload = ok; s.onerror = () => no(new Error("The wallet library didn't load. Reload and try again.")); document.head.append(s); });
      const w = wallet(); if (!w.publicKey) await w.connect(); if (w.publicKey.toString() !== me.wallet) throw new Error('Your wallet switched accounts. Disconnect and connect again.');
      const tx = solanaWeb3.Transaction.from(Uint8Array.from(atob(r.tx), x => x.charCodeAt(0))), signed = await w.signTransaction(tx), raw = signed.serialize({ requireAllSignatures: false, verifySignatures: false });
      btn.textContent = 'Sending'; await api(`launch/${r.id}`, { tx: btoa(String.fromCharCode(...raw)) }); store.set('gg-draft', {}); ownPic = false; await countdown(c.name);
      for (let i = 0; i < 40; i++) { try { await api(`coins/${r.id}`); break; } catch { await wait(1500); } } go(`coin-${r.id}`);
    } catch (x) { err.textContent = x.message || 'Cancelled.'; btn.disabled = false; btn.textContent = 'Launch coin'; }
  };
}
async function countdown(name) {
  const el = $('#count-down'); if (calm) return; el.className = ''; el.hidden = false; el.innerHTML = '<p></p><b></b>'; $('p', el).textContent = name;
  for (const n of ['T-00:00:03', 'T-00:00:02', 'T-00:00:01', 'T+00:00:00']) { $('b', el).textContent = n; await new Promise(r => setTimeout(r, 900)); }
  el.classList.add('up'); await new Promise(r => setTimeout(r, 900)); el.hidden = true;
}
async function rehearse(c) {
  const id = 'preview-' + Date.now().toString(36); mine.unshift({ ...c, id, local: true, version: 0, status: 'building', created: new Date(), plays: 0, likes: 0, requests: 0, note: c.prompt, stage: 0 });
  await countdown(c.name); go(`coin-${id}`);
  const me = mine.find(x => x.id === id); for (let s = 1; s < 4; s++) { await new Promise(r => setTimeout(r, 3600)); me.stage = s; if (here() === `coin-${id}`) { $('#arc').innerHTML = arc(s, STAGES, s < 3); } }
}

// ---- feed ----
function screenHtml(c) { return `<div class="screen" data-game="${esc(gameOf(c))}" data-id="${esc(c.id)}"><button class="cover" aria-label="Play ${esc(c.name)}"><img src="${esc(cover(c))}" alt="" loading="lazy"><span class="btn">Play</span></button></div>`; }
const fuel = c => c.sample || c.local ? '' : c.status === 'asleep' ? 'Agent asleep' : c.status === 'building' ? 'Building now' : c.status === 'queued' ? 'In the queue' : `${usd(c.balance_usd)} fuel`;
const acts = c => `<div class="acts"><a href="${U(`coin-${esc(c.id)}`)}" aria-label="Requests">${I.ask}${c.requests || ''}</a><button class="like" data-like="${esc(c.id)}" aria-label="Like" aria-pressed="${liked.has(c.id)}">${I.like}<span>${(c.likes || 0) + ((c.sample || c.local) && liked.has(c.id) ? 1 : 0) || ''}</span></button>${c.plays ? `<a href="${U(`coin-${esc(c.id)}`)}" aria-label="Plays">${I.pad}${c.plays}</a>` : ''}<button data-share="${esc(c.id)}" aria-label="Copy link">${I.link}</button>${c.mint ? `<a href="https://pump.fun/coin/${esc(c.mint)}" target="_blank" rel="noopener">${I.trade}Trade</a>` : ''}</div>`;
function post(c, p = {}) {
  let text = c.note || c.prompt, pre = ''; if (p.kind === 'ship') { try { const s = JSON.parse(p.body); text = s.note; pre = `v${s.version}`; } catch {} } else if (p.body) text = p.body;
  return `<article class="post"><a href="${U(`coin-${esc(c.id)}`)}" tabindex="-1" aria-hidden="true"><img class="ava" src="${esc(c.image || cover(c))}" alt=""></a><div><div class="who"><a href="${U(`coin-${esc(c.id)}`)}">${esc(c.name)}</a><span>$${esc(c.ticker)}</span>${pre ? `<span>${esc(pre)}</span>` : ''}${p.created || c.created ? `<span>${ago(p.created || c.created)}</span>` : ''}<span class="tag">${c.sample ? 'Sample' : c.local ? 'Preview' : fuel(c)}</span></div><p>${esc(text)}</p>${/sleep|wake/.test(p.kind) ? '' : screenHtml(c)}${acts(c)}</div></article>`;
}
function feedList() {
  const by = Object.fromEntries(feed.coins.map(c => [c.id, c])); let html = mine.map(c => post(c)).join('');
  if (tab === 'new') html += feed.posts.filter(p => by[p.coin]).map(p => post(by[p.coin], p)).join('');
  if (tab === 'top') html += [...feed.coins].sort((a, b) => b.plays + b.likes * 3 - a.plays - a.likes * 3).map(c => post(c)).join('');
  if (tab === 'building') html += feed.coins.filter(c => /building|queued/.test(c.status)).map(c => post(c)).join('') || '<p style="padding:20px 0">No agent is building right now.</p>';
  else if (feed.coins.length < 5) html += feed.samples.map(c => post(c)).join('');
  return html;
}
function scene(c, line) { return `<section class="scene" data-game="${esc(gameOf(c))}" data-id="${esc(c.id)}"><img src="${esc(cover(c))}" alt="" loading="lazy"><div class="words"><p>${esc(line)}</p><h2>${esc(c.name)}</h2><p>${esc(c.note || c.prompt)}</p><button class="btn cover-btn">Play</button></div></section>`; }
function home() {
  const st = feed.stats, busy = feed.coins.filter(c => /building|queued/.test(c.status)).slice(0, 5), rich = [...feed.coins].sort((a, b) => b.balance_usd - a.balance_usd).slice(0, 5), ready = feed.coins.filter(c => c.version).sort((a, b) => b.plays - a.plays);
  const row = (c, v) => `<a href="${U(`coin-${esc(c.id)}`)}"><span>${esc(c.name)}</span><b>${v}</b></a>`, top = [...ready.slice(0, 2).map(c => [c, `$${c.ticker}`]), ...['belt-sweep', 'neon-toll'].map(i => [find(i), 'Sample game'])].slice(0, 2);
  $('#view').innerHTML = `<section class="run"><div><h2>Run by Grok, start to finish</h2><p>Every coin gets its own Grok agent. Nobody here writes the games or decides when they update. Trading fills the agent's tank, players vote on what comes next, and Grok does the work.</p><a class="link" style="display:inline-flex;align-items:center" href="${U('docs')}">Read the docs</a></div><div id="loop"></div></section>${top.map(([c, l]) => scene(c, l)).join('')}<div class="wrap" id="feed"><div><h2>Games</h2><div class="tabs" role="tablist">${[['new', 'Latest'], ['top', 'Most played'], ['building', 'Building']].map(([k, v]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${v}</button>`).join('')}</div>${feed.coins.length ? '' : '<p style="padding:6px 0 26px;color:var(--mute)">No coins have launched yet. These samples were written by hand to show the game kit.</p>'}<div id="list">${feedList()}</div></div>
  <aside class="rail">${busy.length ? `<section><h3>On the pad</h3><div class="spec">${busy.map(c => row(c, fuel(c))).join('')}</div></section>` : ''}${rich.length ? `<section><h3>Most fuel</h3><div class="spec">${rich.map(c => row(c, usd(c.balance_usd))).join('')}</div></section>` : ''}${st?.builds ? `<section><h3>So far</h3><dl class="spec"><div><dt>Coins</dt><dd>${st.coins}</dd></div><div><dt>Builds shipped</dt><dd>${st.builds}</dd></div><div><dt>Grok time</dt><dd>${usd(st.spent)}</dd></div></dl></section>` : ''}
  <section><h3>Trading is the fuel</h3><p>Each coin has one Grok agent with its own wallet. Creator fees land there and pay for the next build.</p><a class="link" style="display:inline-flex;align-items:center;margin-top:6px" href="${U('docs')}">How it runs</a></section></aside></div>`;
  startLoop($('#loop'), calm, cfg);
}
new IntersectionObserver(([e]) => { heroOn = e.isIntersecting; tell(hero, { ggs: 'pause', value: !e.isIntersecting || !!playing() }); }).observe($('#pad'));

// one game runs at a time
const playing = () => $('.playing'), PAD = () => $('#pad');
function stopGames() { $$('.playing').forEach(s => { s.classList.remove('playing'); $('iframe', s)?.remove(); $('.shut', s)?.remove(); if ($('.cover', s)) $('.cover', s).hidden = false; }); }
function playIn(s) {
  stopGames(); tell(hero, { ggs: 'pause', value: true }); const c = find(s.dataset.id) || { name: 'Game' }, f = document.createElement('iframe'); f.title = c.name; f.setAttribute('sandbox', `allow-scripts allow-pointer-lock${preview ? ' allow-same-origin' : ''}`); f.src = s.dataset.game; f.style.opacity = 0; f.style.transition = 'opacity .5s'; s.append(f);
  const open = () => { if (!f.isConnected) return; f.style.opacity = 1; s.classList.add('playing'); if ($('.cover', s)) $('.cover', s).hidden = true; if (s.matches('.scene')) { scrollTo({ top: s.offsetTop + s.offsetParent.offsetTop * (s.offsetParent !== document.body), behavior: 'instant' }); const x = document.createElement('button'); x.className = 'link shut'; x.textContent = 'Close game'; x.onclick = stopGames; s.append(x); } f.focus({ preventScroll: true }); };
  s.classList.add('loading'); const on = e => { if (e.source === f.contentWindow && e.data?.ggs === 'ready') { removeEventListener('message', on); s.classList.remove('loading'); open(); } }; addEventListener('message', on); setTimeout(() => { if (s.classList.contains('loading')) { s.classList.remove('loading'); removeEventListener('message', on); f.remove(); toast("The game didn't load. Check your connection and try again."); } }, 25_000);
  if (!preview && !c.sample && c.version) api(`coins/${c.id}/play`, {}).catch(() => {});
}

// ---- coin page ----
const STAGES = ['Write', 'Play-test', 'Review', 'Live'];
const stageOf = (c, ev) => { if (c.local) return c.stage; if (c.status === 'live' || c.status === 'asleep') return 3; const s = ev.find(e => e.kind === 'stage')?.body || ''; return /^test/.test(s) ? 1 : /^polish/.test(s) ? 2 : 0; };
function logLine(e) {
  let t = esc(e.body), small = ''; if (e.kind === 'ship') { try { const s = JSON.parse(e.body); t = `<b>v${esc(s.version)}</b> ${esc(s.note)}`; small = `Cost ${usd(s.cost)} of Grok time`; } catch {} }
  if (e.kind === 'stage') { const [a, b] = [e.body.split(':')[0], e.body.split(':').slice(1).join(':')]; t = { write: `Writing version ${esc(b)}`, test: 'Playing its own build', fix: 'Fixing a mistake before testing', polish: 'Changing things after the play-test' }[a] || esc(e.body); }
  if (e.kind === 'fail') { t = 'That build failed. The agent will try again.'; small = esc(e.body); } if (e.kind === 'launch') t = `Launched. The brief: ${esc(e.body)}`; if (e.kind === 'fuel') t = `Fuelled up with ${esc(e.body)}`;
  return `<li><time>${ago(e.created)}</time><div>${t}${small ? `<br><small>${small}</small>` : ''}</div></li>`;
}
const reqHtml = r => `<div class="req" ${r.done ? 'data-done' : ''}><button data-vote="${esc(r.id)}" ${r.done ? 'disabled' : ''} aria-label="Vote">${I.up}<span>${esc(r.votes)}</span></button><div><p>${esc(r.body)}</p><small>${r.done ? `Built in v${esc(r.done)}` : r.local ? 'Only on your screen' : `${esc(r.wallet.slice(0, 4))}...${esc(r.wallet.slice(-4))}, ${ago(r.created)}`}</small></div></div>`;
async function coin(id) {
  let c = find(id), ev = [], reqs = []; const local = c?.sample || c?.local;
  if (!local) { try { const d = await api(`coins/${id}`); c = d.coin; ev = d.events; reqs = d.requests; } catch { $('#view').innerHTML = `<div class="how"><h1>No coin here</h1><p>The link may be wrong, or the launch never landed. <a href="${U('home')}" style="text-decoration:underline">Back to the feed</a></p></div>`; return; } }
  if (here() !== `coin-${id}`) return;
  const st = c.sample ? 3 : stageOf(c, ev);
  $('#view').innerHTML = `${scene({ ...c, note: c.prompt }, c.sample ? 'Sample game' : `$${c.ticker}${c.version ? `, version ${c.version}` : ''}`).replace('<button class="btn cover-btn">Play', `<button class="btn cover-btn">${c.version || c.sample ? 'Play' : 'Roam the empty world'}`)}
  <div class="coin">${c.sample ? '' : `<section class="wide"><h2>${st === 3 ? `Version ${esc(c.version)} is live` : 'Build in progress'}</h2><div id="arc">${arc(st, STAGES, st < 3)}</div>${c.local ? '<p style="color:var(--mute);margin-top:16px">This is a rehearsal. On the live site, the code streams in here as the agent writes it.</p>' : `<pre class="code" id="code" ${st === 3 ? 'hidden' : ''}></pre>`}</section>`}
  <div>${c.sample ? '<section><h2>About this one</h2><p style="max-width:56ch">A hand-written sample that shows what the game kit can do. There is no coin behind it, and Grok did not build it.</p></section>' : `<section><h2>What should it add next?</h2><form class="ask-box" id="ask"><label class="sr" for="ask-i">Your request</label><input id="ask-i" maxlength="280" placeholder="Add a boss every five waves" autocomplete="off"><button class="btn">Ask</button></form><div id="reqs">${reqs.map(reqHtml).join('') || '<p style="color:var(--mute)">No requests yet. The most voted one goes into the next build.</p>'}</div></section>`}</div>
  <div><section><h2>${c.sample ? 'Setup' : 'Fuel'}</h2><dl class="spec">${(c.sample ? [] : [['Creator fees in', usd(c.fees_usd)], ['Spent on Grok', usd(c.spent_usd)], ['Left', usd(c.balance_usd)]]).concat([['World', WORLDS[c.world]], ['Player', RIDES[c.ride]]]).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>${c.mint ? `<div class="spec"><button data-copy="${esc(c.mint)}"><span>Coin address</span><b>${esc(c.mint.slice(0, 5))}...${esc(c.mint.slice(-5))}</b></button><button data-copy="${esc(c.agent)}"><span>Agent wallet</span><b>${esc(c.agent.slice(0, 5))}...${esc(c.agent.slice(-5))}</b></button></div><a class="btn" style="margin-top:26px" href="https://pump.fun/coin/${esc(c.mint)}" target="_blank" rel="noopener">Trade on Pump.fun</a>` : ''}${c.x || c.telegram ? `<div class="spec">${[['X', c.x], ['Telegram', c.telegram]].filter(l => /^https:\/\/(x\.com|t\.me)\//.test(l[1] || '')).map(([a, b]) => `<a href="${esc(b)}" target="_blank" rel="noopener nofollow ugc"><span>${a}</span><b>${esc(b.split('/').pop())}</b></a>`).join('')}</div>` : ''}${acts({ ...c, mint: null })}</section></div>
  ${c.mint ? `<section class="wide"><h2>Chart</h2><iframe class="chart" title="Price chart" loading="lazy" src="https://dexscreener.com/solana/${esc(c.mint)}?embed=1&theme=dark&trades=0&info=0"></iframe></section>` : ''}${ev.length ? `<section class="wide"><h2>Flight log</h2><ol class="log" id="log">${ev.map(logLine).join('')}</ol></section>` : ''}</div>`;
  if ($('#ask')) $('#ask').onsubmit = async e => { e.preventDefault(); const i = $('#ask-i'), body = i.value.trim(); if (!body) return; try { let r; if (c.local) r = { id: 'x' + Date.now(), body, votes: 1, local: true }; else { if (!me && !await connect()) return; r = await api(`coins/${id}/requests`, { body }); } i.value = ''; if (!$('#reqs .req')) $('#reqs').innerHTML = ''; $('#reqs').insertAdjacentHTML('afterbegin', reqHtml(r)); } catch (x) { toast(x.message); } };
  if (!local && window.EventSource) {
    stream = new EventSource(`api/coins/${id}/stream`); let buf = '';
    stream.addEventListener('code', e => { const el = $('#code'); if (!el) return; buf = (buf + JSON.parse(e.data)).slice(-4000); el.hidden = false; el.textContent = buf; if (!$('#arc animate')) $('#arc').innerHTML = arc(0, STAGES, true); });
    stream.addEventListener('event', e => { const d = JSON.parse(e.data); if (!$('#log')) return void route(); $('#log').insertAdjacentHTML('afterbegin', logLine(d)); if (d.kind === 'stage') $('#arc').innerHTML = arc(stageOf({ status: 'building' }, [d]), STAGES, true); if (d.kind === 'ship') { $('#arc').innerHTML = arc(3, STAGES); toast('New version is up. Press play.'); if (!playing()) route(); } });
  }
}

function docs() { $('#view').innerHTML = docsHtml(cfg, U, esc); startLoop($('#loop'), calm, cfg); }

// ---- events and routing ----
document.addEventListener('click', async e => {
  const t = e.target.closest('button,a'); if (!t) return;
  const to = t.matches('a') && !t.target && !e.metaKey && !e.ctrlKey && !e.shiftKey && t.getAttribute('href'); if (!preview && to && to[0] === '/' ) { e.preventDefault(); if (to !== location.pathname) history.pushState(null, '', to); return route(); }
  if (t.matches('.cover,.cover-btn')) return playIn(t.closest('[data-game]'));
  if (t.dataset.tab) { tab = t.dataset.tab; stopGames(); $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); $('#list').innerHTML = feedList(); return; }
  if (t.dataset.copy || t.dataset.share) { const v = t.dataset.copy || new URL(U(`coin-${t.dataset.share}`), location.href).href; try { await navigator.clipboard.writeText(v); toast('Copied.'); } catch { toast(v); } }
  if (t.dataset.like) { const id = t.dataset.like, c = find(id); if (!c?.sample && !c?.local) { if (!me && !await connect()) return; try { const r = await api(`coins/${id}/like`, {}); r.liked ? liked.add(id) : liked.delete(id); if (c) c.likes = Math.max(0, c.likes + (r.liked ? 1 : -1)); } catch (x) { return toast(x.message); } } else liked.has(id) ? liked.delete(id) : liked.add(id); store.set('hf-likes', [...liked]); t.setAttribute('aria-pressed', liked.has(id)); const n = (c?.likes || 0) + ((c?.sample || c?.local) && liked.has(id) ? 1 : 0); $('span', t).textContent = n || ''; }
  if (t.dataset.vote) { if (String(t.dataset.vote).startsWith('x')) return; if (!me && !await connect()) return; try { const r = await api(`requests/${t.dataset.vote}/vote`, {}); $('span', t).textContent = +$('span', t).textContent + (r.voted ? 1 : -1); } catch (x) { toast(x.message); } }
});
function route() {
  const h = here(); stream?.close(); stream = null; stopGames();
  const onHome = /^(home|feed)$/.test(h); $('#pad').hidden = !onHome; $$('[data-nav]').forEach(a => a.dataset.nav === h.split('-')[0] ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (h.startsWith('coin-')) coin(h.slice(5)); else if (/^docs/.test(h)) docs(); else if (h === 'launch') launch(); else home();
  const spot = /^(docs-|feed$)/.test(h) && document.getElementById(h); if (spot) spot.scrollIntoView({ behavior: 'instant' }); else scrollTo({ top: 0, behavior: 'instant' }); tell(hero, { ggs: 'pause', value: !onHome }); $('.nav').classList.toggle('solid', h === 'launch' || scrollY > innerHeight * .55);
}
addEventListener('hashchange', () => preview && route()); addEventListener('scroll', () => $('.nav').classList.toggle('solid', here() === 'launch' || scrollY > innerHeight * .55), { passive: true });
addEventListener('popstate', () => preview || route());
async function load() { const f = await api('feed'); f.samples = f.samples.map(s => ({ ...s, sample: true })); return f; }
(async () => {
  try { [cfg, feed] = await Promise.all([api('config'), load()]); preview = false; }
  catch { feed.samples = (await (await fetch('samples.json')).json()).map(s => ({ ...s, sample: true })); $('#strip').textContent = 'Preview. Nothing goes on chain here.'; }
  if (!preview) { setMe(me); setInterval(async () => { // new posts drop in at the top without touching a game that is running
    if (document.hidden) return; try { const last = feed.posts[0]?.id || 0; feed = await load(); if (!$('#list') || tab !== 'new' || playing()) return; const fresh = feed.posts.filter(p => +p.id > +last); if (fresh.length) { $('#list').innerHTML = feedList(); $$('#list .post').slice(0, fresh.length).forEach(p => p.classList.add('new')); } } catch {} }, 15_000); }
  $$('.nav a,#pad a').forEach(a => a.setAttribute('href', U(a.getAttribute('href').slice(1)))); route();
})();
