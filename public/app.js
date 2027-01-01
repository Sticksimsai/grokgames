// Hotfire front end. Talks to the API when there is one. Without it, runs as a labelled preview with the sample games.
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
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
let cfg = { live: false }, preview = true, feed = { coins: [], posts: [], samples: [] }, mine = [], tab = 'new', me = store.get('hf-session'), stream = null, pad = { world: 'mars', ride: 'rover' };
const liked = new Set(store.get('hf-likes') || []);
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); };
const ago = d => { const s = Math.max(1, (Date.now() - new Date(d)) / 1000); return s < 60 ? 'now' : s < 3600 ? `${s / 60 | 0}m` : s < 86400 ? `${s / 3600 | 0}h` : `${s / 86400 | 0}d`; };
const usd = n => `$${Math.max(0, n || 0).toFixed(2)}`;
async function api(path, body) {
  const r = await fetch('api/' + path, { method: body ? 'POST' : 'GET', headers: { ...(body && { 'content-type': 'application/json' }), ...(me && { authorization: 'Bearer ' + me.token }) }, body: body && JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) { if (r.status === 401) setMe(null); throw new Error(j.error); } return j;
}
const find = id => [...mine, ...feed.coins, ...feed.samples].find(c => c.id === id);
const cover = c => c.poster || c.image || `posters/${({ mars: 'dust-run', neon: 'neon-toll', reef: 'quiet-reef', ice: 'whiteout', orbit: 'belt-sweep' })[c.world]}.jpg`;
const gameOf = c => c.game || (c.version ? `play/${c.id}` : `games/roam.html#${c.world}-${c.ride}`);

// ---- wallet ----
const wallet = () => window.phantom?.solana || window.solflare || window.solana;
function setMe(s) { me = s; store.set('hf-session', s); $('#wallet span').textContent = s ? `${s.wallet.slice(0, 4)}...${s.wallet.slice(-4)}` : 'Connect wallet'; }
async function connect() {
  if (preview) { toast('Wallets work on the live site, not in this preview.'); return null; }
  const w = wallet(); if (!w) { toast('No Solana wallet found. Install Phantom or Solflare, then reload.'); return null; }
  try {
    await w.connect(); const address = w.publicKey.toString(); if (me?.wallet === address) return me;
    const at = Date.now(), msg = `Sign in to Hotfire\nWallet: ${address}\nTime: ${at}\nThis does not send a transaction.`, out = await w.signMessage(new TextEncoder().encode(msg), 'utf8'), sig = out.signature || out;
    const { token } = await api('session', { wallet: address, at, signature: btoa(String.fromCharCode(...sig)) }); setMe({ wallet: address, token }); return me;
  } catch (e) { toast(e.message || 'Wallet connection cancelled.'); return null; }
}
$('#wallet').onclick = () => { if (me) { setMe(null); wallet()?.disconnect?.(); toast('Wallet disconnected.'); } else connect(); };

// ---- launch screen ----
const world = $('#world'), idea = $('#idea');
addEventListener('message', e => { if (e.source === world.contentWindow && e.data?.hotfire === 'ready') world.classList.add('ready'); });
const tell = (f, d) => f?.contentWindow?.postMessage(d, '*');
const radios = (box, set, name) => box.insertAdjacentHTML('beforeend', Object.entries(set).map(([k, v]) => `<label class="pick"><input type="radio" name="${name}" value="${k}" ${pad[name] === k ? 'checked' : ''}>${v}</label>`).join(''));
radios($('#worlds'), WORLDS, 'world'); radios($('#rides'), RIDES, 'ride');
function setPad(w, r) { const changed = w !== pad.world; pad = { world: w, ride: r }; document.body.dataset.world = w; for (const [n, v] of Object.entries(pad)) $(`input[name=${n}][value=${v}]`).checked = true; if (changed) world.classList.add('cut'); setTimeout(() => { tell(world, { hotfire: 'set', world: w, ride: r }); world.classList.remove('cut'); }, changed ? 340 : 0); }
$('#setup').onchange = e => { if (e.target.type === 'radio') setPad($('input[name=world]:checked').value, $('input[name=ride]:checked').value); };
let ghostI = 0; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
(async function ghost() { // types example ideas into the empty box
  for (;; ghostI++) { const s = IDEAS[ghostI % IDEAS.length][2]; if (calm) { idea.placeholder = s; return; } for (let i = 1; i <= s.length; i++) { idea.placeholder = s.slice(0, i) + (i < s.length ? '|' : ''); await new Promise(r => setTimeout(r, 34)); } await new Promise(r => setTimeout(r, 2800)); }
})();
const count = () => { $('#count').textContent = idea.value ? `${idea.value.length} / 1500` : ''; store.set('hf-draft', idea.value); }; idea.value = store.get('hf-draft') || ''; idea.oninput = count; count();
let die = Math.floor(Math.random() * IDEAS.length);
$('#dice').onclick = () => { const [w, r, s] = IDEAS[die++ % IDEAS.length]; idea.value = s; count(); setPad(w, r); };
idea.onkeydown = e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('#setup').requestSubmit(); };
$('#setup').onsubmit = e => { e.preventDefault(); if (idea.value.trim().length < 20) { toast('Tell the agent a bit more. One or two sentences is plenty.'); return idea.focus(); } openSheet(); };
const snap = () => new Promise(res => { const t = setTimeout(() => done(null), 1500), on = e => e.source === world.contentWindow && e.data?.hotfire === 'shot' && done(e.data.data); function done(v) { clearTimeout(t); removeEventListener('message', on); res(/^data:image\/jpeg;base64,[\w+/=]+$/.test(v || '') ? v : null); } addEventListener('message', on); tell(world, { hotfire: 'shot' }); });
const square = (src, cx = .5) => new Promise((res, rej) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'), n = c.width = c.height = 512, s = Math.min(i.width, i.height); c.getContext('2d').drawImage(i, Math.min(i.width - s, Math.max(0, i.width * cx - s / 2)), (i.height - s) / 2, s, s, 0, 0, n, n); res(c.toDataURL('image/jpeg', .86)); }; i.onerror = () => rej(new Error("That picture couldn't be read. Try a JPG or PNG.")); i.src = src; });

async function openSheet() {
  const d = $('#sheet'), shot = await snap(); let pic = await square(shot || cover(pad), shot && innerWidth > 640 ? .7 : .5).catch(() => null);
  d.innerHTML = `<div class="sheet"><label class="pic"><img alt="Coin picture"><span>Change picture</span><input type="file" id="coin-pic" accept="image/png,image/jpeg,image/webp" aria-label="Change picture"></label>
  <form><h2 id="sheet-h">Name your coin</h2><blockquote></blockquote><div class="two"><label class="field">Name<input id="coin-name" maxlength="32" required autocomplete="off"></label><label class="field">Ticker<input id="coin-ticker" maxlength="10" required autocomplete="off" pattern="[A-Za-z0-9]{2,10}" title="2 to 10 letters or numbers"></label></div>
  <div class="cost"><span>Fuel for version 1. It goes to your coin's own agent wallet. Network and Pump.fun costs are on top.</span><b>${esc(cfg.launchSol ?? .05)} SOL</b></div><p class="err" role="alert"></p>
  <div class="foot"><button type="button" class="ghost" id="back">Back</button><button class="solid" id="fire">${preview ? 'Preview the launch' : 'Launch'}</button></div>${preview ? '<p style="margin:0;color:var(--mute);font-size:14px">This is a preview. No coin is created and no agent is called.</p>' : ''}</form></div>`;
  const img = $('.pic img', d); if (pic) img.src = pic; $('blockquote', d).textContent = idea.value.trim(); $('#back').onclick = () => d.close();
  $('.pic input', d).onchange = async e => { const f = e.target.files[0]; if (!f) return; const u = URL.createObjectURL(f); try { pic = await square(u); img.src = pic; } catch (x) { $('.err', d).textContent = x.message; } URL.revokeObjectURL(u); };
  $('form', d).onsubmit = async e => {
    e.preventDefault(); const btn = $('#fire'), err = $('.err', d); err.textContent = ''; const c = { name: $('#coin-name').value.trim(), ticker: $('#coin-ticker').value.trim().toUpperCase(), prompt: idea.value.trim(), ...pad, image: pic };
    if (preview) { d.close(); return rehearse(c); }
    if (!cfg.live) { err.textContent = 'Launches are not open yet. Check back soon.'; return; }
    btn.disabled = true;
    try {
      if (!me) { btn.textContent = 'Waiting for your wallet'; if (!await connect()) throw new Error('Connect a wallet to launch.'); }
      btn.textContent = 'Checking your idea'; const r = await api('launch', c); btn.textContent = 'Approve in your wallet';
      if (!window.solanaWeb3) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/web3.js'; s.onload = ok; s.onerror = () => no(new Error("The wallet library didn't load. Reload and try again.")); document.head.append(s); });
      const w = wallet(); if (!w.publicKey) await w.connect(); if (w.publicKey.toString() !== me.wallet) throw new Error('Your wallet switched accounts. Disconnect and connect again.');
      const tx = solanaWeb3.Transaction.from(Uint8Array.from(atob(r.tx), x => x.charCodeAt(0))), signed = await w.signTransaction(tx), raw = signed.serialize({ requireAllSignatures: false, verifySignatures: false });
      btn.textContent = 'Sending'; await api(`launch/${r.id}`, { tx: btoa(String.fromCharCode(...raw)) }); d.close(); idea.value = ''; count(); await countdown(c.name);
      for (let i = 0; i < 40; i++) { try { await api(`coins/${r.id}`); break; } catch { await new Promise(z => setTimeout(z, 1500)); } } location.hash = `coin-${r.id}`;
    } catch (x) { err.textContent = x.message || 'Cancelled.'; btn.disabled = false; btn.textContent = 'Launch'; }
  };
  d.showModal(); $('#coin-name').focus();
}
async function countdown(name) {
  const el = $('#count-down'); el.className = ''; el.hidden = false; if (calm) { el.hidden = true; return; }
  for (const n of [3, 2, 1]) { el.innerHTML = `<b>${n}</b><p></p>`; $('p', el).textContent = `${name} is going up`; await new Promise(r => setTimeout(r, 760)); }
  el.classList.add('up'); await new Promise(r => setTimeout(r, 1000)); el.hidden = true;
}
async function rehearse(c) {
  const id = 'preview-' + Date.now().toString(36); mine.unshift({ ...c, id, local: true, version: 0, status: 'building', created: new Date(), plays: 0, likes: 0, requests: 0, note: c.prompt, stage: 0 });
  await countdown(c.name); location.hash = `coin-${id}`;
  const me = mine.find(x => x.id === id); for (let s = 1; s < 4; s++) { await new Promise(r => setTimeout(r, 3600)); me.stage = s; if (location.hash === `#coin-${id}`) { $('#arc').innerHTML = arc(s); } }
}

// ---- feed ----
function screenHtml(c) { return `<div class="screen" data-game="${esc(gameOf(c))}" data-id="${esc(c.id)}"><button class="cover" aria-label="Play ${esc(c.name)}"><img src="${esc(cover(c))}" alt="" loading="lazy"><b>${esc(c.name)}</b><i>${I.play}</i></button></div>`; }
const gauge = c => c.sample ? '' : `<div class="gauge"><span>${c.status === 'asleep' ? 'Agent asleep' : c.status === 'building' ? 'Building' : 'Fuel'}</span><div><i style="width:${Math.min(100, (c.balance_usd || 0) / 10 * 100)}%"></i></div><b>${usd(c.balance_usd)}</b></div>`;
const acts = c => `<div class="acts"><a href="#coin-${esc(c.id)}" aria-label="Requests">${I.ask}${c.requests || ''}</a><button class="like" data-like="${esc(c.id)}" aria-label="Like" aria-pressed="${liked.has(c.id)}">${I.like}<span>${(c.likes || 0) + (preview && liked.has(c.id) ? 1 : 0) || ''}</span></button><a href="#coin-${esc(c.id)}" aria-label="Plays">${I.pad}${c.plays || ''}</a>${c.mint ? `<a href="https://pump.fun/coin/${esc(c.mint)}" target="_blank" rel="noopener" aria-label="Trade on Pump.fun">${I.trade}Trade</a>` : ''}<button data-share="${esc(c.id)}" aria-label="Copy link">${I.link}</button></div>`;
function post(c, p = {}) {
  let text = c.note || c.prompt, pre = ''; if (p.kind === 'ship') { try { const s = JSON.parse(p.body); text = s.note; pre = `v${s.version}`; } catch {} } else if (p.body) text = p.body;
  return `<article class="post" data-world="${esc(c.world)}"><a href="#coin-${esc(c.id)}" tabindex="-1" aria-hidden="true"><img class="ava" src="${esc(c.image || cover(c))}" alt=""></a><div><div class="who"><a href="#coin-${esc(c.id)}">${esc(c.name)}</a><span>$${esc(c.ticker)}</span>${pre ? `<span>${esc(pre)}</span>` : ''}${p.created || c.created ? `<span>${ago(p.created || c.created)}</span>` : ''}${c.sample ? '<span class="tag">Sample</span>' : c.local ? '<span class="tag">Preview</span>' : ''}</div><p>${esc(text)}</p>${/sleep|wake/.test(p.kind) ? '' : screenHtml(c) + gauge(c)}${acts(c)}</div></article>`;
}
function feedList() {
  const by = Object.fromEntries(feed.coins.map(c => [c.id, c])); let html = mine.map(c => post(c)).join('');
  if (tab === 'new') html += feed.posts.filter(p => by[p.coin]).map(p => post(by[p.coin], p)).join('');
  if (tab === 'top') html += [...feed.coins].sort((a, b) => b.plays + b.likes * 3 - a.plays - a.likes * 3).map(c => post(c)).join('');
  if (tab === 'building') html += feed.coins.filter(c => /building|queued/.test(c.status)).map(c => post(c)).join('') || '<div class="empty"><h2>Nothing on the pad</h2><p>No agent is building right now. Launch something and it shows up here while it gets written.</p></div>';
  if (tab !== 'building') html += (feed.coins.length || mine.length ? '' : `<div class="empty"><h2>First one up gets the feed</h2><p>No coins yet. These five sample games show what the game kit can do. They were written by hand, not by Grok.</p></div>`) + (feed.coins.length < 5 ? feed.samples.map(c => post(c)).join('') : '');
  return html;
}
function home() {
  const busy = feed.coins.filter(c => /building|queued/.test(c.status)).slice(0, 5), rich = [...feed.coins].sort((a, b) => b.balance_usd - a.balance_usd).slice(0, 5);
  const row = (c, r) => `<a class="row" href="#coin-${esc(c.id)}"><img class="ava" src="${esc(c.image || cover(c))}" alt=""><span><b>${esc(c.name)}</b><small>$${esc(c.ticker)}</small></span><span>${r}</span></a>`;
  $('#view').innerHTML = `<div class="feed"><div class="tabs" role="tablist">${[['new', 'Latest'], ['top', 'Most played'], ['building', 'Building']].map(([k, v]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k}">${v}</button>`).join('')}</div><div id="list">${feedList()}</div></div>
  <aside class="rail">${busy.length ? `<section><h2>On the pad</h2>${busy.map(c => row(c, c.status === 'building' ? 'Building' : 'Queued')).join('')}</section>` : ''}${rich.length ? `<section><h2>Most fuel</h2>${rich.map(c => row(c, usd(c.balance_usd))).join('')}</section>` : ''}
  <section><h2>Trading is the fuel</h2><p>Each coin has one agent with its own wallet. Creator fees land there and pay for its Grok time. No trading, no updates.</p></section><section><h2>Play the samples</h2>${feed.samples.map(c => row(c, WORLDS[c.world])).join('')}</section></aside>`;
  watchCovers();
}
const seen = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('inview', e.isIntersecting)), { threshold: .4 }); const watchCovers = () => $$('.screen').forEach(s => seen.observe(s));
new IntersectionObserver(([e]) => tell(world, { hotfire: 'pause', value: !e.isIntersecting || !!$('.screen iframe') })).observe($('#pad'));

// one game runs at a time
function stopGames() { $$('.screen iframe').forEach(f => { const s = f.closest('.screen'); f.remove(); $$('.door', s).forEach(d => d.remove()); s.classList.remove('open'); if ($('.cover', s)) $('.cover', s).hidden = false; }); }
function playIn(s) {
  stopGames(); tell(world, { hotfire: 'pause', value: true }); const c = find(s.dataset.id), cov = $('.cover', s), f = document.createElement('iframe'); f.title = c?.name || 'Game'; f.setAttribute('sandbox', `allow-scripts allow-pointer-lock${preview ? ' allow-same-origin' : ''}`); f.src = s.dataset.game; 
  const src = $('img', s).src; for (const k of ['t', 'b']) { const d = document.createElement('div'); d.className = 'door ' + k; d.style.backgroundImage = `url("${src}")`; s.append(d); }
  s.append(f); cov.hidden = true; const open = () => { s.classList.add('open'); f.focus(); }; const on = e => { if (e.source === f.contentWindow && e.data?.hotfire === 'ready') { removeEventListener('message', on); open(); } }; addEventListener('message', on); setTimeout(open, 9000);
  if (!preview && c && !c.sample && c.version) api(`coins/${c.id}/play`, {}).catch(() => {});
}

// ---- coin page ----
const STAGES = ['Writing', 'Play-testing', 'Polishing', 'Live'];
function arc(n) { const pt = t => { const x = 40 + t * 720, y = 92 - Math.sin(t * Math.PI) * 62; return [x, y]; }, path = (a, b) => { let d = ''; for (let i = 0; i <= 40; i++) { const [x, y] = pt(a + (b - a) * i / 40); d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; } return d; };
  return `<svg class="arc" viewBox="0 0 800 132" role="img" aria-label="Build stage: ${STAGES[n]}"><path d="${path(0, 1)}" fill="none" stroke="#3a3d41" stroke-width="2"/><path d="${path(0, n / 3)}" fill="none" stroke="#fff" stroke-width="3"/>${STAGES.map((s, i) => { const [x, y] = pt(i / 3); return `<circle cx="${x}" cy="${y}" r="${i === n ? 9 : 6}" fill="${i <= n ? '#fff' : '#000'}" stroke="${i <= n ? '#fff' : '#6a6e73'}" stroke-width="2">${i === n && n < 3 ? '<animate attributeName="r" values="7;11;7" dur="1.4s" repeatCount="indefinite"/>' : ''}</circle><text class="${i <= n ? 'on' : ''}" x="${clampX(x)}" y="${y + 32}">${s}</text>`; }).join('')}</svg>`; }
const clampX = x => Math.max(44, Math.min(750, x));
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
  if (!local) { try { const d = await api(`coins/${id}`); c = d.coin; ev = d.events; reqs = d.requests; } catch { $('#view').innerHTML = '<div class="how"><h1>No coin here</h1><p>The link may be wrong, or the launch never landed. <a href="#home" style="text-decoration:underline">Back to the feed</a></p></div>'; return; } }
  if (location.hash !== `#coin-${id}`) return;
  const st = c.sample ? 3 : stageOf(c, ev), max = Math.max(c.fees_usd || 0, c.spent_usd || 0, c.balance_usd || 0, 1); document.body.dataset.world = c.world;
  const bar = (n, v) => `<div class="gauge"><span>${n}</span><div><i style="width:${Math.max(0, v || 0) / max * 100}%"></i></div><b>${usd(v)}</b></div>`;
  $('#view').innerHTML = `<div class="coin"><div class="wide"><div class="screen stage" data-game="${esc(gameOf(c))}" data-id="${esc(c.id)}"><button class="cover" aria-label="Play ${esc(c.name)}"><img src="${esc(cover(c))}" alt=""><b>${c.version || c.sample ? 'Play' : 'Roam the empty world'}</b><i>${I.play}</i></button></div>
  <div class="top"><img class="ava" src="${esc(c.image || cover(c))}" alt=""><h1>${esc(c.name)}</h1><span>$${esc(c.ticker)}${c.version ? `, version ${c.version}` : ''}</span>${acts(c)}</div></div>
  <div class="main">${c.sample ? '' : `<section><h2>Build</h2><div id="arc">${arc(st)}</div>${c.local ? '<p style="margin:0;color:var(--mute)">This is a rehearsal. On the live site the code streams in here as the agent writes it, and the finished game replaces the empty world above.</p>' : `<pre class="code" id="code" ${st === 3 ? 'hidden' : ''}></pre>`}</section>`}
  <section><h2>The brief</h2><p style="margin:0;max-width:62ch">${esc(c.prompt)}</p></section>
  ${c.sample ? '' : `<section><h2>What should it add next?</h2><form class="ask-box" id="ask"><label class="sr" for="ask-i">Your request</label><input id="ask-i" maxlength="280" placeholder="Add a boss every five waves" autocomplete="off"><button class="ghost">Ask</button></form><div id="reqs">${reqs.map(reqHtml).join('') || '<p style="color:var(--mute);margin:8px 0 0">No requests yet. The most voted one goes into the next build.</p>'}</div></section>`}
  ${ev.length ? `<section><h2>Log</h2><ol class="log" id="log">${ev.map(logLine).join('')}</ol></section>` : ''}${c.mint ? `<section style="padding:0"><iframe class="chart" title="Price chart" loading="lazy" src="https://dexscreener.com/solana/${esc(c.mint)}?embed=1&theme=dark&trades=0&info=0"></iframe></section>` : ''}</div>
  <aside class="rail">${c.sample ? '<section><h2>Sample game</h2><p>Hand-written to show what the game kit can do. There is no coin behind it.</p></section>' : `<section class="tank"><h2 style="margin:0">Fuel</h2>${bar('Fees in', c.fees_usd)}${bar('Grok spend', c.spent_usd)}${bar('Left', c.balance_usd)}<p>${c.status === 'asleep' ? 'Asleep. Trading wakes it up.' : 'Creator fees land in the agent wallet and pay for its Grok time.'}</p></section>`}
  ${c.mint ? `<section style="display:grid;gap:10px"><button class="ca" data-copy="${esc(c.mint)}"><span>CA ${esc(c.mint.slice(0, 6))}...${esc(c.mint.slice(-6))}</span>Copy</button><button class="ca" data-copy="${esc(c.agent)}"><span>Agent ${esc(c.agent.slice(0, 6))}...${esc(c.agent.slice(-6))}</span>Copy</button><a class="solid" href="https://pump.fun/coin/${esc(c.mint)}" target="_blank" rel="noopener">Trade on Pump.fun</a></section>` : ''}<section><h2>World</h2><p>${WORLDS[c.world]}, ${RIDES[c.ride].toLowerCase()}</p></section></aside></div>`;
  watchCovers();
  if ($('#ask')) $('#ask').onsubmit = async e => { e.preventDefault(); const i = $('#ask-i'), body = i.value.trim(); if (!body) return; try { let r; if (c.local) r = { id: 'x' + Date.now(), body, votes: 1, local: true }; else { if (!me && !await connect()) return; r = await api(`coins/${id}/requests`, { body }); } i.value = ''; if (!$('#reqs .req')) $('#reqs').innerHTML = ''; $('#reqs').insertAdjacentHTML('afterbegin', reqHtml(r)); } catch (x) { toast(x.message); } };
  if (!local && window.EventSource) {
    stream = new EventSource(`api/coins/${id}/stream`); let buf = '';
    stream.addEventListener('code', e => { const el = $('#code'); if (!el) return; buf = (buf + JSON.parse(e.data)).slice(-4000); el.hidden = false; el.textContent = buf; if (!$('#arc svg circle animate')) $('#arc').innerHTML = arc(0); });
    stream.addEventListener('event', e => { const d = JSON.parse(e.data); if (!$('#log')) return void route(); $('#log').insertAdjacentHTML('afterbegin', logLine(d)); if (d.kind === 'stage') $('#arc').innerHTML = arc(stageOf({ status: 'building' }, [d])); if (d.kind === 'ship') { $('#arc').innerHTML = arc(3); toast('New version is up. Press play.'); if (!$('.stage iframe')) route(); } });
  }
}
function how() {
  $('#view').innerHTML = `<div class="how"><h1>Trading keeps the game building</h1><dl>${[
    ['You describe it', `Write the idea, pick a world and a player, name the coin. You pay ${esc(cfg.launchSol ?? .05)} SOL of fuel plus network costs.`],
    ['The coin goes up', "It launches on Pump.fun. The coin's creator is a wallet made for this agent, so creator fees go there and not to you."],
    ['An agent builds it', `The agent runs on ${esc(cfg.model || 'grok-4.7')}. It writes the game, plays it in a browser, looks at screenshots, fixes what's wrong and ships version 1. You can watch the code come in.`],
    ['Fees buy more builds', 'Creator fees are claimed every few minutes and pay for the next version. Holders and players ask for features, and the most voted one gets built.'],
    ['It can run dry', 'If trading stops, the agent sleeps. The game stays playable, and the agent wakes when fees come in again.']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
  <h2>Worth knowing</h2><dl>${[
    ['What you get', 'Small 3D browser games that get better over time. They work on phones. Some first versions will be rough.'],
    ['Who holds the keys', "Hotfire runs the agent wallets. They hold the coin's fuel and pay the AI bill. You can check any agent wallet on chain."],
    ['Is it safe to play', "Games run sealed off. They can't see your wallet, this site or the internet. If a game ever asks for your keys, it's a scam."],
    ['Risk', 'Coins can go to zero. Playing is free, so you never need to buy one.']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl></div>`;
}

// ---- events and routing ----
document.addEventListener('click', async e => {
  const t = e.target.closest('button,a'); if (!t) return;
  if (t.matches('.cover')) return playIn(t.closest('.screen'));
  if (t.dataset.tab) { tab = t.dataset.tab; stopGames(); $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); $('#list').innerHTML = feedList(); return watchCovers(); }
  if (t.dataset.copy || t.dataset.share) { const v = t.dataset.copy || `${location.href.split('#')[0]}#coin-${t.dataset.share}`; try { await navigator.clipboard.writeText(v); toast('Copied.'); } catch { toast(v); } }
  if (t.dataset.like) { const id = t.dataset.like, c = find(id); if (!c?.sample && !c?.local) { if (!me && !await connect()) return; try { const r = await api(`coins/${id}/like`, {}); r.liked ? liked.add(id) : liked.delete(id); if (c) c.likes = Math.max(0, c.likes + (r.liked ? 1 : -1)); } catch (x) { return toast(x.message); } } else liked.has(id) ? liked.delete(id) : liked.add(id); store.set('hf-likes', [...liked]); t.setAttribute('aria-pressed', liked.has(id)); const n = (c?.likes || 0) + ((c?.sample || c?.local) && liked.has(id) ? 1 : 0); $('span', t).textContent = n || ''; }
  if (t.dataset.vote) { if (String(t.dataset.vote).startsWith('x')) return; if (!me && !await connect()) return; try { const r = await api(`requests/${t.dataset.vote}/vote`, {}); $('span', t).textContent = +$('span', t).textContent + (r.voted ? 1 : -1); } catch (x) { toast(x.message); } }
});
function route() {
  const h = location.hash.slice(1) || 'home'; stream?.close(); stream = null; stopGames();
  const onHome = h === 'home' || h === 'launch'; $('#pad').hidden = !onHome; document.body.dataset.world = pad.world; $$('[data-nav]').forEach(a => a.dataset.nav === h ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (h.startsWith('coin-')) coin(h.slice(5)); else if (h === 'how') how(); else home();
  scrollTo({ top: 0, behavior: 'instant' }); if (h === 'launch') idea.focus({ preventScroll: true }); if (onHome) tell(world, { hotfire: 'pause', value: false });
}
addEventListener('hashchange', route);
async function load() { const f = await api('feed'); f.samples = f.samples.map(s => ({ ...s, sample: true })); return f; }
(async () => {
  try { [cfg, feed] = await Promise.all([api('config'), load()]); preview = false; }
  catch { feed.samples = (await (await fetch('samples.json')).json()).map(s => ({ ...s, sample: true })); $('#strip').textContent = 'Preview. Play the sample games and rehearse a launch. Nothing goes on chain here.'; $('#strip').hidden = false; document.body.classList.add('preview'); }
  if (!preview) { setMe(me); setInterval(async () => { // new posts drop in at the top without touching a game that is running
    if (document.hidden) return; try { const last = feed.posts[0]?.id || 0; feed = await load(); if (!$('#list') || tab !== 'new' || $('#list iframe')) return; const fresh = feed.posts.filter(p => +p.id > +last); if (fresh.length) { $('#list').innerHTML = feedList(); $$('#list .post').slice(0, fresh.length).forEach(p => p.classList.add('new')); watchCovers(); } } catch {} }, 15_000); }
  route();
})();
