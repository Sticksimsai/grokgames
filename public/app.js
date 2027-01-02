import { arc, docsHtml, startLoop } from './docs.js';
import * as Make from './make.js';
import * as Com from './community.js';
// Grok Games Studios front end. Talks to the API when there is one. Without it, runs as a labelled preview with the sample games.
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Clean paths on the live site (/docs, /coin/abc). The static preview can only use #names.
const U = r => preview ? '#' + r : r === 'home' ? '/' : '/' + r.replace(/^(coin|game|community|docs|studio|make|made)-/, '$1/');
const here = () => preview ? location.hash.slice(1) || 'home' : location.pathname.slice(1).replace(/^(coin|game|community|docs|studio|make|made)\//, '$1-') || 'home';
const go = r => { if (preview) location.hash = r; else { history.pushState(null, '', U(r)); route(); } };
const store = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const WORLDS = { mars: 'Mars', neon: 'Neon city', reef: 'Deep reef', ice: 'Ice moon', orbit: 'Orbit', meadow: 'Meadow' }, RIDES = { rover: 'Rover', car: 'Car', ship: 'Ship', runner: 'On foot' };
const IDEAS = [
  ['ice', 'runner', 'I want to outrun an avalanche with a flare gun and a backpack that gets heavier every time I pick something up'],
  ['neon', 'car', 'Getaway driver. Three drops across the city, and the cops get smarter after each one'],
  ['mars', 'rover', 'Tow broken rovers back to base before their batteries die. Towing makes me slow and the storm is coming'],
  ['reef', 'ship', 'A salvage sub with a tiny air tank. The good loot is always deeper than I should go'],
  ['orbit', 'ship', 'Clean up space junk, but every piece I shoot splits into faster pieces'],
  ['mars', 'runner', 'Alone at the base at night. Keep six lamps lit while something keeps putting them out'],
  ['neon', 'runner', 'Courier on foot. Jump the traffic, deliver the noodles, never let the soup go cold'],
];
const GG = '<svg viewBox="0 0 60 30" aria-hidden="true"><g transform="translate(3.500 1) skewX(-8)"><path d="M26 2.700H9.500L4.700 7.500v13L9.500 25.300H23.300V14H14"/><path d="M54 2.700H37.500l-4.800 4.800v13l4.800 4.800H51.300V18.600"/><path d="M54 14H42"/></g></svg>';
const I = {
  back: '<svg viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>', find: '<svg viewBox="0 0 24 24"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.500 4.500"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>', like: '<svg viewBox="0 0 24 24"><path d="M12 20S4 15 4 9a4 4 0 0 1 8-1.500A4 4 0 0 1 20 9c0 6-8 11-8 11z"/></svg>',
  ask: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11h-9l-4 4v-4H4z"/></svg>', pad: '<svg viewBox="0 0 24 24"><path d="M7 7h10a4 4 0 0 1 4 4v3a3 3 0 0 1-5.500 1.500h-7A3 3 0 0 1 3 14v-3a4 4 0 0 1 4-4zM8 10v3M6.500 11.500h3M16 11v.1"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M12 20V5M5.500 11.500L12 5l6.500 6.500"/></svg>',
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
let onPage = null; // a game asked for on X is not in the feed, so its page keeps it here
const find = id => (onPage?.id === id ? onPage : null) || [...mine, ...feed.coins, ...feed.samples].find(c => c.id === id);
const cover = c => c.poster || c.image || posterOf(c.world);
const gameOf = c => c.game || (c.version ? `play/${c.id}` : `games/roam.html#${c.world}-${c.ride}`);

// ---- wallet ----
const wallet = () => window.phantom?.solana || window.solflare || window.solana;
function setMe(s) { me = s; store.set('hf-session', s); $('#wallet').classList.toggle('on', !!s); $('#wallet span').textContent = s ? `${s.wallet.slice(0, 4)}...${s.wallet.slice(-4)}` : 'Connect wallet'; access(); }
// which pages this wallet may see, asked again whenever the wallet changes
let allowed = null, seenAs; async function access() { if (preview) return; try { cfg = await api('config'); } catch { return; } if (me && !cfg.signed) return setMe(null); const now = !!cfg.build, was = allowed, who = me?.wallet || '', moved = seenAs !== undefined && seenAs !== who; seenAs = who; allowed = now; document.body.classList.toggle('can-build', now); if (was !== null && (was !== now && /^(home|feed)$|^make-/.test(here()) || moved && here() === 'studio' || $('#gate-in') && moved)) route(); }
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

// ---- hero: five world clips, each with an idea typed into the prompt box ----
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, wait = ms => new Promise(r => setTimeout(r, ms));
const posterOf = w => `posters/${w in WORLDS ? w : 'mars'}.jpg`, clipOf = w => `video/${w in WORLDS ? w : 'mars'}.mp4`;
// a coin's own game, filmed; until its clip is ready, the still from its last play-test. Sample worlds have their own films.
const media = c => c.clip && !c.sample ? `<video muted loop playsinline preload="none" poster="${esc(c.poster || posterOf(c.world))}" data-src="${esc(c.clip)}"></video>` : c.poster && !c.sample ? `<img src="${esc(c.poster)}" alt="" loading="lazy">` : `<video muted loop playsinline preload="none" poster="${posterOf(c.world)}" data-src="${clipOf(c.world)}"></video>`;
const HERO = [['mars', 'rover', 'Tow broken rovers home before the storm hits'], ['neon', 'car', 'Getaway driver with cops that learn my routes'], ['orbit', 'ship', 'Shoot space junk that splits into faster junk'], ['reef', 'ship', 'A salvage sub with a tiny air tank'], ['ice', 'runner', 'Outrun an avalanche with a flare gun']];
let eg = 0, typing = 0;
// the composer at the top of the feed types out one idea after another
async function showWorld(i) {
  eg = (i + HERO.length) % HERO.length; const [w, , s] = HERO[eg], my = ++typing, el = $('#hero-idea'); if (!el) return; $$('#cmp-w button').forEach(b => b.setAttribute('aria-pressed', b.dataset.w === w));
  if (calm) { el.placeholder = s; return; }
  for (let k = 1; k <= s.length && my === typing && el.isConnected; k++) { el.placeholder = s.slice(0, k); await wait(32); }
  await wait(3400); if (my === typing && el.isConnected && !el.value && !document.hidden) showWorld(eg + 1);
}
const heroShow = () => {};
// every other clip on the site loads and plays only while it is on screen
const films = new IntersectionObserver(es => es.forEach(({ target: v, isIntersecting }) => { if (calm || v.closest('.playing')) return; if (!isIntersecting) return v.pause(); if (!v.getAttribute('src')) v.src = v.dataset.src; v.play().catch(() => {}); }), { threshold: .15 });
new MutationObserver(() => $$('#view video[data-src]:not([data-seen])').forEach(v => { v.dataset.seen = 1; films.observe(v); })).observe($('#view'), { childList: true, subtree: true });

// ---- launch page ----
const draft = () => ({ name: '', ticker: '', prompt: '', x: '', telegram: '', worldIdea: '', ...store.get('gg-draft') }), save = d => store.set('gg-draft', { ...draft(), ...d });
// a look reference: any shape, shrunk to fit 768 px so it is cheap for the agent to look at
const shrink = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => { const k = Math.min(1, 768 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .8)); }; i.onerror = () => rej(new Error("That picture couldn't be read. Try a JPG or PNG.")); i.src = src; });
let look = null;
const square = (src, cx = .5) => new Promise((res, rej) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'), n = c.width = c.height = 512, s = Math.min(i.width, i.height); c.getContext('2d').drawImage(i, Math.min(i.width - s, Math.max(0, i.width * cx - s / 2)), (i.height - s) / 2, s, s, 0, 0, n, n); res(c.toDataURL('image/jpeg', .86)); }; i.onerror = () => rej(new Error("That picture couldn't be read. Try a JPG or PNG.")); i.src = src; });
function setPic(p) { pic = p; $$('[data-pic]').forEach(i => { i.src = p; }); }
async function autoPic() { if (ownPic) return; const w = pad.world, p = await square(posterOf(w), .68).catch(() => null); if (p && !ownPic && w === pad.world) setPic(p); }
const prepKey = new URLSearchParams(location.search).get('prep'); let prepInfo = null, prepTried = false;
async function loadPrep() { if (!prepKey || prepInfo || !me || prepTried) return false; prepTried = true; try { const p = await api(`prep/${prepKey}`); prepInfo = p; store.set('gg-draft', { ...draft(), name: p.name, ticker: p.ticker, prompt: p.prompt, worldIdea: p.worldIdea }); pad = { world: p.world, ride: p.ride }; if (p.image) { pic = p.image; ownPic = true; } return true; } catch { return false; } }
// The wallet signs a transaction the site prepared. The site sends it, so a tampered one is refused there.
async function signTx(b64) {
  if (!window.solanaWeb3) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/web3.js'; s.onload = ok; s.onerror = () => no(new Error("The wallet library didn't load. Reload and try again.")); document.head.append(s); });
  const w = wallet(); if (!w.publicKey) await w.connect(); if (w.publicKey.toString() !== me.wallet) throw new Error('Your wallet switched accounts. Disconnect and connect again.');
  const tx = solanaWeb3.Transaction.from(Uint8Array.from(atob(b64), x => x.charCodeAt(0))), signed = await w.signTransaction(tx), raw = signed.serialize({ requireAllSignatures: false, verifySignatures: false });
  return btoa(String.fromCharCode(...raw));
}
function launch() {
  if (prepKey && !prepInfo && me && !prepTried) loadPrep().then(ok => { if (ok && here() === 'launch') launch(); });
  const d = draft(), sol = esc(cfg.launchSol ?? .05), field = (id, label, attrs) => `<label class="field"><span>${label}</span><input id="${id}" autocomplete="off" ${attrs}></label>`, clip = id => `<video id="${id}" muted loop playsinline preload="none" poster="${posterOf(pad.world)}" data-src="${clipOf(pad.world)}"></video>`;
  $('#view').innerHTML = `${head('Launch a game', 'One coin, one Grok agent')}
  <div class="launch"><form id="coin-form" novalidate><p class="st-hint" id="mine" hidden></p>${prepKey ? `<p class="st-hint" id="prep-note">${prepInfo ? `Prepared game loaded: <b>${esc(prepInfo.name)}</b>. Version 1 and its trailer are already made and go live with this launch. <a href="${esc(prepInfo.play)}" target="_blank" rel="noopener" style="text-decoration:underline">Play it first</a>${prepInfo.trailer ? ` or <a href="${esc(prepInfo.trailer)}" target="_blank" rel="noopener" style="text-decoration:underline">watch the trailer</a>` : ''}. You can still change the name, ticker and picture.` : me ? (prepTried ? 'This wallet has no prepared game waiting. Connect the wallet it was prepared for.' : 'Loading your prepared game.') : 'Connect the wallet this game was prepared for to load it.'}</p>` : ''}
    <section><h3>The game</h3><label class="field"><span class="sr">What's the game?</span><textarea id="idea" maxlength="1500" placeholder="Tow broken rovers back to base before their batteries die. Towing makes me slow and the storm is coming."></textarea><small><span>Say what the player does and what goes wrong.</span><button type="button" class="link" id="dice">Give me an idea</button></small></label>
      <span class="lab">A look you like <i style="font-style:normal;color:var(--mute)">(optional)</i></span><label class="drop look" id="look-drop"><img id="look-img" alt="" ${look ? `src="${look}"` : 'hidden'}><p><b id="look-t">${look ? 'Look reference added' : 'Add a picture'}</b>A screenshot, a piece of art or a photo with the colours and mood you want. The agent matches its palette, light and scenery. It does not copy characters or logos from it.</p><input type="file" id="look-pic" accept="image/png,image/jpeg,image/webp" aria-label="Look reference picture"></label><button type="button" class="link" id="unlook" style="justify-self:start" ${look ? '' : 'hidden'}>Remove the look picture</button></section>
    <section id="picks"><h3>World</h3><fieldset class="tiles"><legend class="sr">World</legend>${Object.entries(WORLDS).map(([k, v]) => `<label class="tile"><input type="radio" name="world" value="${k}" ${pad.world === k ? 'checked' : ''}><img src="${posterOf(k)}" alt="">${v}</label>`).join('')}<label class="tile"><input type="radio" name="world" value="custom" ${pad.world === 'custom' ? 'checked' : ''}><b class="own" aria-hidden="true"><i></i></b>Your own</label></fieldset>
      <label class="field" id="own-world" ${pad.world === 'custom' ? '' : 'hidden'}><span>Describe your world</span><textarea id="world-idea" maxlength="400" style="min-height:84px" placeholder="A flooded jungle at dusk. Green fog, glowing crystals, ruined stone pillars."></textarea><small><span>Sky, ground, weather, time of day and what is scattered around. Grok builds it for your game.</span></small></label>
      <h3>Player</h3><fieldset class="opts"><legend class="sr">Player</legend>${Object.entries(RIDES).map(([k, v]) => `<label class="opt"><input type="radio" name="ride" value="${k}" ${pad.ride === k ? 'checked' : ''}>${v}</label>`).join('')}</fieldset></section>
    <section><h3>The coin</h3><div class="two">${field('coin-name', 'Name', 'maxlength="32" placeholder="Last Tow"')}${field('coin-ticker', 'Ticker', 'maxlength="10" placeholder="TOW" style="text-transform:uppercase"')}</div>
      <span class="lab">Image</span><label class="drop" id="drop"><img data-pic alt=""><p><b id="pic-t">A shot of your world</b>Drop your own image here or tap to pick one. JPG, PNG or WebP. It gets cropped to a square.</p><input type="file" id="coin-pic" accept="image/png,image/jpeg,image/webp" aria-label="Coin image"></label><button type="button" class="link" id="unpic" style="justify-self:start" ${ownPic ? '' : 'hidden'}>Use the world shot instead</button>
      <details class="more" style="margin-top:14px" ${d.x || d.telegram ? 'open' : ''}><summary>Add social links</summary><div class="two">${field('coin-x', 'X account', 'maxlength="60" placeholder="@lasttow"')}${field('coin-tg', 'Telegram', 'maxlength="60" placeholder="t.me/lasttow"')}</div></details></section>
  </form>
  <aside class="card" aria-label="Preview"><div class="screen">${clip('pv')}</div><div>
    <div class="ticket"><img data-pic alt=""><div><b id="t-name"></b><span id="t-tick"></span></div></div><p id="t-idea"></p>
    <dl class="spec"><div><dt>Built and run by</dt><dd>${esc(cfg.model || 'Grok 4.7')}</dd></div><div><dt>Fuel for the agent</dt><dd>${sol} SOL</dd></div><div><dt>Creator fees go to</dt><dd>The game's agent</dd></div></dl>
    ${preview || prepKey ? '' : '<button class="btn solid" form="coin-form" id="fire-studio">Build it in the Studio first</button>'}<button class="btn ${preview || prepKey ? 'solid' : ''}" form="coin-form" id="fire">${preview ? 'Preview the launch' : prepKey ? 'Launch coin' : 'Launch coin now'}</button><p class="err" role="alert"></p><small>${preview ? 'This is a preview. No coin is created and no agent is called.' : prepKey ? `You approve one transaction. Network and Pump.fun costs are on top of the ${sol} SOL.` : `Studio first: you send the agent its ${sol} SOL of fuel, it builds version 1, and you shape the game and launch the coin from the Studio when you are happy with it. Launch now: the coin goes live straight away and the agent builds while it trades. Either way the fuel is the same, and network and Pump.fun costs are on top.`}</small></div></aside>
  <section class="made"><h2>Made here</h2><p>Every one of these started as a few sentences on this page.</p><div class="wall">${all().slice(0, 9).map(c => `<a class="wall-tile" href="${U(`coin-${esc(c.id)}`)}">${media(c)}<span class="wall-who"><img class="ava" src="${esc(avaOf(c))}" alt=""><span><b>${esc(c.name)}</b><small>${esc((c.prompt || '').slice(0, 90))}</small></span></span></a>`).join('')}</div></section></div>`;
  if (me && !preview) api('mine').then(r => { const el = $('#mine'); if (!el || !r.drafts?.length) return; el.hidden = false; el.innerHTML = `Still in the Studio, not launched yet: ${r.drafts.map(d => `<a href="${U('studio-' + d.id)}" style="text-decoration:underline">${esc(d.name)}</a>`).join(', ')}.`; }).catch(() => {});
  const err = $('.err'), ids = { prompt: '#idea', name: '#coin-name', ticker: '#coin-ticker', x: '#coin-x', telegram: '#coin-tg', worldIdea: '#world-idea' };
  const ticket = () => { $('#t-name').textContent = $('#coin-name').value.trim() || 'Your coin'; $('#t-tick').textContent = '$' + ($('#coin-ticker').value.trim().toUpperCase() || 'TICKER'); $('#t-idea').textContent = $('#idea').value.trim() || 'Your game idea shows up here.'; };
  for (const [k, sel] of Object.entries(ids)) { $(sel).value = d[k]; $(sel).oninput = () => { save({ [k]: $(sel).value }); err.textContent = ''; ticket(); }; } ticket();
  const setPad = (w, r) => { const changed = w !== pad.world; pad = { world: w, ride: r }; $('#own-world').hidden = w !== 'custom'; if (changed && w === 'custom') $('#world-idea').focus(); for (const [n, v] of Object.entries(pad)) $(`input[name=${n}][value=${v}]`).checked = true; if (changed) { for (const v of [$('#lv'), $('#pv')].filter(Boolean)) { v.poster = posterOf(w); v.dataset.src = clipOf(w); if (!calm) { v.src = clipOf(w); v.play().catch(() => {}); } } autoPic(); } };
  $('#picks').onchange = () => setPad($('input[name=world]:checked').value, $('input[name=ride]:checked').value);
  let die = Math.floor(Math.random() * IDEAS.length); $('#dice').onclick = () => { const [w, r, s] = IDEAS[die++ % IDEAS.length]; $('#idea').value = s; save({ prompt: s }); setPad(w, r); ticket(); };
  const take = async f => { if (!f) return; const u = URL.createObjectURL(f); try { const p = await square(u); ownPic = true; setPic(p); $('#pic-t').textContent = 'Your image'; $('#unpic').hidden = false; err.textContent = ''; } catch (x) { err.textContent = x.message; } URL.revokeObjectURL(u); };
  const setLook = v => { look = v; const im = $('#look-img'); im.hidden = !v; if (v) im.src = v; $('#look-t').textContent = v ? 'Look reference added' : 'Add a picture'; $('#unlook').hidden = !v; };
  $('#look-pic').onchange = async e => { const f = e.target.files[0]; if (!f) return; const u = URL.createObjectURL(f); try { setLook(await shrink(u)); err.textContent = ''; } catch (x) { err.textContent = x.message; } URL.revokeObjectURL(u); e.target.value = ''; }; $('#unlook').onclick = () => setLook(null);
  $('#coin-pic').onchange = e => take(e.target.files[0]); const drop = $('#drop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over'); drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files[0]); };
  $('#unpic').onclick = () => { ownPic = false; $('#pic-t').textContent = 'A shot of your world'; $('#unpic').hidden = true; autoPic(); };
  if (ownPic && pic) { setPic(pic); $('#pic-t').textContent = 'Your image'; } else autoPic();
  $('#coin-form').onsubmit = async e => {
    e.preventDefault(); const first = e.submitter?.id === 'fire-studio', btn = first ? $('#fire-studio') : $('#fire'), was = btn.textContent, c = { ...draft(), ...pad, image: pic, ...(look && !prepInfo ? { style: look } : {}), ...(prepInfo ? { prep: prepInfo.key } : {}) }; for (const k of ['name', 'ticker', 'prompt', 'x', 'telegram', 'worldIdea']) c[k] = c[k].trim(); c.ticker = c.ticker.toUpperCase(); if (c.world !== 'custom') delete c.worldIdea;
    const bad = c.prompt.length < 20 ? ['#idea', 'Tell the agent a bit more about the game. One or two sentences is plenty.'] : c.world === 'custom' && c.worldIdea.length < 10 ? ['#world-idea', 'Describe your world in a sentence, or pick one of the five.'] : !c.name ? ['#coin-name', 'Give your coin a name.'] : !/^[A-Z0-9]{2,10}$/.test(c.ticker) ? ['#coin-ticker', 'Use 2 to 10 letters or numbers for the ticker.'] : !pic ? ['#coin-pic', 'Add an image for your coin.'] : null;
    if (bad) { err.textContent = bad[1]; return $(bad[0]).focus(); }
    err.textContent = ''; if (preview) return rehearse(c);
    if (!cfg.live) { err.textContent = 'Launches are not open yet. Your draft is saved in this browser.'; return; }
    const both = [$('#fire'), $('#fire-studio')].filter(Boolean); both.forEach(b => { b.disabled = true; });
    try {
      if (!me) { btn.textContent = 'Waiting for your wallet'; if (!await connect()) throw new Error('Connect a wallet to launch.'); }
      btn.textContent = 'Grok is checking your idea';
      if (first) { // no coin yet: the fuel goes to the agent, the game gets built, and the Studio opens on it
        const r = await api('studio', c); btn.textContent = 'Approve the fuel in your wallet'; const tx = await signTx(r.tx);
        btn.textContent = 'Sending'; await api(`studio/${r.id}`, { tx }); store.set('gg-draft', {}); ownPic = false; look = null; btn.textContent = 'Opening your Studio';
        let open = false; for (let i = 0; i < 60 && !open; i++) { try { await api(`coins/${r.id}`); open = true; } catch { await wait(1500); } } if (!open) throw new Error('The payment is taking a while to confirm. Reload this page in a minute and your game will be listed at the top.'); return go(`studio-${r.id}`);
      }
      const r = await api('launch', c); btn.textContent = 'Approve in your wallet'; const tx = await signTx(r.tx);
      btn.textContent = 'Sending'; await api(`launch/${r.id}`, { tx }); store.set('gg-draft', {}); ownPic = false; look = null; await countdown(c.name);
      for (let i = 0; i < 40; i++) { try { await api(`coins/${r.id}`); break; } catch { await wait(1500); } } go(`coin-${r.id}`);
    } catch (x) { err.textContent = x.message || 'Cancelled.'; both.forEach(b => { b.disabled = false; }); btn.textContent = was; }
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
function screenHtml(c) { return c.sample ? `<div class="screen">${media(c)}</div>` : `<div class="screen" data-game="${esc(gameOf(c))}" data-id="${esc(c.id)}"><button class="cover" aria-label="Play ${esc(c.name)}">${media(c)}<span class="btn">Play</span></button></div>`; }
const fuel = c => c.sample || c.local ? '' : c.status === 'asleep' ? 'Agent asleep' : c.status === 'building' ? 'Building now' : c.status === 'queued' ? 'In the queue' : `${usd(c.balance_usd)} fuel`;
const acts = c => `<div class="acts"><a href="${U(`coin-${esc(c.id)}`)}" aria-label="Requests">${I.ask}${c.requests || ''}</a><button class="like" data-like="${esc(c.id)}" aria-label="Like" aria-pressed="${liked.has(c.id)}">${I.like}<span>${(c.likes || 0) + ((c.sample || c.local) && liked.has(c.id) ? 1 : 0) || ''}</span></button>${c.plays ? `<a href="${U(`coin-${esc(c.id)}`)}" aria-label="Plays">${I.pad}${c.plays}</a>` : ''}<button data-share="${esc(c.id)}" aria-label="Copy link">${I.link}</button>${c.sample || c.local || !c.version ? '' : `<a href="https://x.com/intent/post?text=${encodeURIComponent(`Play ${c.name} ($${c.ticker}) right here in the post. Built by a Grok agent on @GGame_Studio`)}&url=${encodeURIComponent(new URL(U(`coin-${c.id}`), location.href).href + `?v=${c.version}`)}" target="_blank" rel="noopener" aria-label="Post this game on X, playable in the post">Post on X</a>`}${c.mint ? `<a href="https://pump.fun/coin/${esc(c.mint)}" target="_blank" rel="noopener">${I.trade}Trade</a>` : ''}</div>`;
function post(c, p = {}) {
  let text = c.note || c.prompt, pre = ''; if (p.kind === 'ship') { try { const s = JSON.parse(p.body); text = s.note; pre = `v${s.version}`; } catch {} } else if (p.body) text = p.body;
  return `<article class="post"><a href="${U(`coin-${esc(c.id)}`)}" tabindex="-1" aria-hidden="true"><img class="ava" src="${esc(c.image || cover(c))}" alt=""></a><div><div class="who"><a href="${U(`coin-${esc(c.id)}`)}">${esc(c.name)}</a><span>$${esc(c.ticker)}</span>${pre ? `<span>${esc(pre)}</span>` : ''}${p.created || c.created ? `<span>${ago(p.created || c.created)}</span>` : ''}<span class="tag">${c.sample ? 'Sample' : c.local ? 'Preview' : fuel(c)}</span></div><p>${esc(text)}</p>${/sleep|wake/.test(p.kind) ? '' : screenHtml(c)}${acts(c)}</div></article>`;
}
function feedList() {
  const by = Object.fromEntries(feed.coins.map(c => [c.id, c])), list = mine.map(c => post(c));
  if (tab === 'new') list.push(...feed.posts.filter(p => by[p.coin]).map(p => post(by[p.coin], p)));
  if (tab === 'top') list.push(...[...feed.coins].sort((a, b) => b.plays + b.likes * 3 - a.plays - a.likes * 3).map(c => post(c)));
  if (tab === 'building') return list.concat(feed.coins.filter(c => /building|queued/.test(c.status)).map(c => post(c))).join('') || '<p class="note">No agent is building right now.</p>';
  return (preview ? list : Com.mix(list)).join('') + (feed.coins.length < 5 ? feed.samples.map(c => post(c)).join('') : '');
}
function scene(c, line) { return `<section class="scene" ${c.sample ? '' : `data-game="${esc(gameOf(c))}" data-id="${esc(c.id)}"`}>${media(c)}<div class="words"><p>${esc(line)}</p><h2>${esc(c.name)}</h2><p>${esc(c.note || c.prompt)}</p>${c.sample ? '' : '<button class="btn cover-btn">Play</button>'}</div></section>`; }
const shotOf = c => c.poster && !c.sample ? c.poster : posterOf(c.world), avaOf = c => c.image || cover(c);
const all = () => [...feed.coins.filter(c => c.version).sort((a, b) => b.plays - a.plays), ...feed.coins.filter(c => !c.version), ...feed.samples];
const tile = c => `<a class="srs-c" href="${U(`coin-${esc(c.id)}`)}"><img src="${esc(shotOf(c))}" alt="" loading="lazy"><span class="srs-a"><img src="${esc(avaOf(c))}" alt=""></span><span class="srs-t"><b>${esc(c.name)}</b><small>${c.sample ? 'Sample world' : c.version ? `${c.plays || 0} plays` : 'Building'}</small></span></a>`;
const head = (t, sub) => `<header class="head"><button class="back" data-back aria-label="Back">${I.back}</button><div><h1>${esc(t)}</h1>${sub ? `<small>${esc(sub)}</small>` : ''}</div></header>`;
function home() {
  $('#view').innerHTML = `${preview ? '' : Make.ctaHtml()}${preview ? '' : Com.rowsHtml()}<div class="tabs" role="tablist">${[['new', 'For you'], ['top', 'Most played'], ['building', 'Building now']].map(([k, v]) => `<button class="tab" role="tab" data-tab="${k}" aria-selected="${tab === k}">${v}</button>`).join('')}</div>
  <form id="ask-hero" class="cmp"><span class="cmp-av" aria-hidden="true">${GG}</span><div class="cmp-b"><label class="sr" for="hero-idea">Describe your game</label><textarea id="hero-idea" rows="2" maxlength="300" enterkeyhint="go"></textarea><div class="cmp-f"><div class="cmp-k" id="cmp-w">${HERO.map(([w], i) => `<button type="button" data-w="${w}" data-i="${i}" aria-pressed="false">${WORLDS[w]}</button>`).join('')}</div><button class="btn white">Launch</button></div></div></form>
  <div class="srs" aria-label="Games">${all().slice(0, 14).map(tile).join('')}</div>
  ${feed.coins.length ? '' : '<p class="note">No coins have launched yet. These are sample worlds from the game kit. Games you can play show up here once coins launch.</p>'}<div id="list">${feedList()}</div>`;
  const f = $('#ask-hero'), box = $('#hero-idea'); f.onsubmit = e => { e.preventDefault(); const [w, r, s] = HERO[eg]; pad = { world: w, ride: r }; save({ prompt: box.value.trim() || s }); go('launch'); };
  box.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } }; $('#cmp-w').onclick = e => { const b = e.target.closest('button'); if (b) showWorld(+b.dataset.i); };
  showWorld(eg); if (!preview) { Make.ctaStart(); Com.rows(); Com.ready().then(ok => { if (ok && $('#list') && !playing()) $('#list').innerHTML = feedList(); }); }
}
// the side column: search, the games people are playing, what the agents are doing
function rail() {
  const st = feed.stats, busy = feed.coins.filter(c => /building|queued/.test(c.status)).slice(0, 4), top = all().slice(0, 5), row = c => `<div class="wtf"><a href="${U(`coin-${esc(c.id)}`)}"><img class="ava" src="${esc(avaOf(c))}" alt=""><span><b>${esc(c.name)}</b><small>$${esc(c.ticker)}${c.sample ? '' : `, ${fuel(c)}`}</small></span></a><a class="btn white" href="${U(`coin-${esc(c.id)}`)}">${c.version ? 'Play' : 'View'}</a></div>`;
  $('#rail').innerHTML = `<form class="rail-s" role="search" id="find">${I.find}<input id="find-q" placeholder="Search games" aria-label="Search games and tickers" autocomplete="off" value="${esc(query)}"></form>
  ${top.length ? `<section class="rail-card"><h2>${feed.coins.some(c => c.version) ? 'Most played' : 'Sample worlds'}</h2>${top.map(row).join('')}<a class="rail-more" href="${U('games')}">Show all games</a></section>` : ''}
  ${busy.length ? `<section class="rail-card"><h2>Building now</h2>${busy.map(c => `<a class="tg" href="${U(`coin-${esc(c.id)}`)}"><span class="tg-t"><small>$${esc(c.ticker)}, ${fuel(c)}</small><b>${esc(c.name)}</b></span><img src="${esc(shotOf(c))}" alt="" loading="lazy"></a>`).join('')}</section>` : ''}
  ${st?.builds ? `<section class="rail-card"><h2>So far</h2><dl class="nums"><div><dd>${st.coins}</dd><dt>Coins</dt></div><div><dd>${st.builds}</dd><dt>Builds shipped</dt></div><div><dd>${usd(feed.coins.reduce((n, c) => n + (c.fees_usd || 0), 0))}</dd><dt>Fees to agents</dt></div><div><dd>${usd(st.spent)}</dd><dt>Grok time</dt></div></dl></section>` : ''}
  <section class="rail-card"><h2>Run by Grok</h2><p>Every coin has one Grok agent with its own wallet. It writes the game, plays its own build, fixes what is broken and ships the next version. Creator fees pay for its time.</p><a class="rail-more" href="${U('docs')}">How it runs</a></section>
  <p class="rail-ft"><a href="${U('docs')}">Docs</a><a href="${U('launch')}">Launch</a><a href="https://x.com/GGame_Studio" target="_blank" rel="noopener">@GGame_Studio</a><span>Independent project. Not made by or connected to xAI or SpaceX.</span></p>`;
  $('#find').onsubmit = e => { e.preventDefault(); query = $('#find-q').value.trim(); go('games'); if (here() === 'games') games(); };
}
let query = '', gamesKind = 'All';
const gameTile = (c, cls) => `<a class="cw-t ${cls}" href="${U(`coin-${esc(c.id)}`)}" aria-label="${esc(c.name)}, ${c.sample ? 'sample world' : 'play'}">${media(c)}<span class="cw-k">${c.sample ? 'Sample world' : c.version ? '<i aria-hidden="true">▶</i>Play' : 'Building'}</span><span class="cw-w"><img src="${esc(avaOf(c))}" alt="" loading="lazy"><span><b>${esc(c.name)}</b><small>$${esc(c.ticker)}${c.sample ? '' : c.version ? `, v${esc(c.version)}, ${c.plays || 0} plays` : ''}</small></span></span></a>`;
function games() {
  const q = query.toLowerCase(), list = all().filter(c => !q || `${c.name} ${c.ticker} ${c.prompt || ''} ${WORLDS[c.world] || ''}`.toLowerCase().includes(q));
  const kinds = ['All', 'Coins', 'Sample worlds'], shown = list.filter(c => gamesKind === 'All' || !!c.sample === (gamesKind === 'Sample worlds')), made = feed.coins.filter(c => c.version).length;
  $('#view').innerHTML = `<div class="cw-head gm-head"><h1>Games</h1><p>${made ? `${made} ${made === 1 ? 'game' : 'games'} with a coin and a Grok agent. Press one to play.` : 'Every coin here has a Grok agent that builds its game.'}</p><div class="cg-k" role="group" aria-label="Kind of game">${kinds.map(k => `<button type="button" aria-pressed="${k === gamesKind}" data-gk="${k}">${k}</button>`).join('')}</div><form class="rail-s in-page" role="search" id="find2">${I.find}<input id="find2-q" placeholder="Search games" aria-label="Search games and tickers" autocomplete="off" value="${esc(query)}"></form></div><div class="cw" id="gw"></div><p class="cg-ft cw-ft">Sample worlds show what the kit can do. They have no coin and can't be played.</p>`;
  const moving = shown.filter(c => c.clip && !c.sample), box = $('#gw');
  if (!shown.length) box.outerHTML = `<p class="note">Nothing matches${query ? ` "${esc(query)}"` : ''}.</p>`; else if (q || gamesKind !== 'All') Com.plainWall(box, shown.map(c => gameTile(c, ''))); else Com.starWall(box, shown, moving.length ? moving.slice(0, 6) : shown.slice(0, 1), gameTile);
  $$('[data-gk]').forEach(b => { b.onclick = () => { gamesKind = b.dataset.gk; games(); }; });
  $('#find2').onsubmit = e => { e.preventDefault(); query = $('#find2-q').value.trim(); games(); }; $('#find2-q').oninput = e => { query = e.target.value.trim(); clearTimeout(games.t); games.t = setTimeout(() => { const at = e.target.selectionStart; games(); const n = $('#find2-q'); n.focus(); n.setSelectionRange(at, at); }, 220); };
}
// the Studio's front door: the games this wallet can open
async function coinGames() {
  if (!me) return []; let drafts = []; try { drafts = preview ? [] : (await api('mine')).drafts || []; } catch {}
  const row = (c, sub) => ({ id: c.id, pic: c.image || posterOf(c.world), name: c.name, ticker: c.ticker, sub }); return [...drafts.map(c => row(c, 'not launched yet')), ...feed.coins.filter(c => c.creator === me.wallet).map(c => row(c, `live, version ${c.version || 0}`))];
}

// one game runs at a time
const playing = () => $('.playing');
function stopGames() { lobby?.close(); lobby = null; $$('.lobby').forEach(b => b.remove()); $$('.loading').forEach(s => { s.classList.remove('loading'); $$('iframe,.gl', s).forEach(e => e.remove()); });
  $$('.cutting').forEach(s => { s.classList.remove('cutting'); $('.cut', s)?.remove(); $('.skip', s)?.remove(); $('iframe', s)?.remove(); }); $$('.playing').forEach(s => { s.classList.remove('playing'); $('iframe', s)?.remove(); $('.shut', s)?.remove(); if ($('.cover', s)) $('.cover', s).hidden = false; }); }
// ---- lobbies: everyone playing the same game sees each other. The site carries positions between the sealed game and the lobby server. ----
let lobby = null, roamOn = false;
const needMp = () => window.GGMP ? Promise.resolve() : new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'mp.js'; sc.onload = ok; sc.onerror = no; document.head.append(sc); });
function joinLobby(s, f, c, o = {}) {
  lobby?.close(); $('.lobby', s)?.remove(); const bar = document.createElement('div'); bar.className = 'lobby'; bar.innerHTML = '<span id="lb-n">Joining a lobby</span><button class="link" id="lb-inv">Copy invite link</button><button class="link" id="lb-new">Private lobby</button><button class="link" id="lb-roam"></button>'; s.append(bar);
  let room = null; $('#lb-roam', bar).textContent = roamOn ? 'Free roam: on' : 'Free roam: off';
  needMp().then(() => { if (!f.isConnected) return; lobby = GGMP.attach(f, c.id, { room: o.room, fresh: o.fresh, name: me ? `${me.wallet.slice(0, 4)}..${me.wallet.slice(-3)}` : '', onState: t => { room = t.room; const el = $('#lb-n', bar); if (el) el.textContent = t.n ? `${t.open ? 'Public' : 'Private'} lobby, ${t.n} of ${t.max || 8} here` : 'Lobby offline'; } }); }).catch(() => { $('#lb-n', bar).textContent = 'Lobby offline'; });
  $('#lb-inv', bar).onclick = async () => { if (!room) return; const link = new URL(U(`coin-${c.id}`), location.href).href + `?room=${room}`; try { await navigator.clipboard.writeText(link); toast('Invite link copied. Anyone who opens it lands in your lobby.'); } catch { toast(link); } };
  $('#lb-new', bar).onclick = () => { joinLobby(s, f, c, { fresh: true }); toast('Private lobby made. Copy the invite link to bring people in.'); };
  $('#lb-roam', bar).onclick = () => { roamOn = !roamOn; toast(roamOn ? 'Free roam: no win or lose, just the world and whoever is in it.' : 'Back to the game rules.'); playIn(s); };
}
let gl3d = null; const has3d = () => gl3d ??= (() => { try { const c = document.createElement('canvas').getContext('webgl2'); c?.getExtension('WEBGL_lose_context')?.loseContext(); return !!c; } catch { return false; } })();
function playIn(s) {
  if (!has3d()) return toast("This browser can't show 3D games. Update it, or turn on hardware acceleration in its settings."); stopGames(); heroShow(false); const c = find(s.dataset.id) || { name: 'Game' }, f = document.createElement('iframe'); f.title = c.name; f.setAttribute('sandbox', `allow-scripts allow-pointer-lock${preview ? ' allow-same-origin' : ''}`); f.src = s.dataset.game + (roamOn && !preview && !c.sample && c.version ? '#roam' : ''); f.style.opacity = 0; f.style.pointerEvents = 'none'; f.style.transition = 'opacity .5s'; s.append(f);
  const open = () => { if (!f.isConnected) return; f.style.opacity = 1; f.style.pointerEvents = ''; s.classList.add('playing'); $$('video', s).forEach(v => v.pause()); if ($('.cover', s)) $('.cover', s).hidden = true; if (s.matches('.scene')) { scrollTo({ top: s.offsetTop + s.offsetParent.offsetTop * (s.offsetParent !== document.body), behavior: 'instant' }); const x = document.createElement('button'); x.className = 'link shut'; x.textContent = 'Close game'; x.onclick = stopGames; s.append(x); } f.focus({ preventScroll: true }); };
  // a game with an opening cutscene plays it while the game loads underneath; Skip or the end of the clip drops you in
  let cut = null, ready = false; if (c.cutscene && !calm && !preview) { cut = document.createElement('video'); cut.className = 'cut'; cut.src = c.cutscene; cut.playsInline = true; const sk = document.createElement('button'); sk.className = 'link skip'; sk.textContent = 'Skip'; const ti = document.createElement('div'); ti.className = 'cut-title'; if (c.cut_own) ti.hidden = true; ti.innerHTML = `<i></i><i></i><p class="ct-pre">Grok Games Studios presents</p><h2>${esc(c.name)}</h2>${c.cut_line ? `<p class="ct-line">${esc(c.cut_line)}</p>` : ''}<p class="ct-by">$${esc(c.ticker)}, version ${esc(c.version)}. Built and filmed by Grok.</p>`; const done = () => { if (!cut) return; cut.remove(); sk.remove(); ti.remove(); cut = null; s.classList.remove('cutting'); if (ready) open(); }; cut.onended = cut.onerror = sk.onclick = done; cut.ontimeupdate = () => { if (cut && cut.duration && cut.currentTime > cut.duration - .9) ti.classList.add('out'); }; let stop = setTimeout(done, 25_000); cut.onloadedmetadata = () => { clearTimeout(stop); stop = setTimeout(done, (Math.min(120, cut.duration || 20) + 4) * 1000); }; s.append(cut, ti, sk); s.classList.add('cutting'); $$('video:not(.cut)', s).forEach(v => v.pause()); cut.play().catch(done); }
  // the game says so on screen while it loads, so nobody presses Play twice, and one press only ever starts one copy
  const wait3d = document.createElement('div'); let broke = ''; wait3d.className = 'gl'; wait3d.setAttribute('role', 'status'); wait3d.innerHTML = `<i></i><b>Loading ${c.name === 'Game' ? 'the game' : esc(c.name)}</b><small></small><button type="button" class="link">Cancel</button>`; wait3d.querySelector('button').onclick = stopGames; s.append(wait3d); s.classList.add('loading');
  const slow = setTimeout(() => { if (wait3d.isConnected) wait3d.querySelector('small').textContent = 'The first time takes longer, especially on a phone.'; }, 6000);
  const over = () => { removeEventListener('message', on); clearTimeout(slow); clearTimeout(late); wait3d.remove(); }, on = e => { if (!f.isConnected) return over(); if (e.source !== f.contentWindow) return; if (e.data?.ggs === 'error') broke ||= String(e.data.message || ''); if (e.data?.ggs === 'ready') { over(); s.classList.remove('loading'); ready = true; if (!cut) open(); } }; addEventListener('message', on);
  const late = setTimeout(() => { const mine = f.isConnected && !ready; over(); if (!mine) return; stopGames(); toast(broke ? 'This game hit an error while loading. Try another one while we look at it.' : "The game didn't load. Check your connection and try again."); }, 60_000);
  if (!preview && !c.sample && c.version) { api(`coins/${c.id}/play`, {}).catch(() => {}); joinLobby(s, f, c, { room: new URLSearchParams(location.search).get('room') || undefined }); }
}

// ---- coin page ----
const STAGES = ['Write', 'Play-test', 'Review', 'Live'];
const stageOf = (c, ev) => { if (c.local) return c.stage; if (c.status === 'live' || c.status === 'asleep') return 3; const s = ev.find(e => e.kind === 'stage')?.body || ''; return /^test/.test(s) ? 1 : /^polish/.test(s) ? 2 : 0; };
function logLine(e) {
  let t = esc(e.body), small = ''; if (e.kind === 'ship') { try { const s = JSON.parse(e.body); t = `<b>v${esc(s.version)}</b> ${esc(s.note)}`; small = `Cost ${usd(s.cost)} of Grok time`; } catch {} }
  if (e.kind === 'stage') { const [a, b] = [e.body.split(':')[0], e.body.split(':').slice(1).join(':')]; t = { scout: 'Studying the post before anything is built', art: 'Picking the fighters and drawing the stage', plan: `Planning version ${esc(b)}`, write: `Writing version ${esc(b)}`, test: 'Playing its own build', fix: 'Fixing a mistake before testing', polish: 'Changing things after the play-test' }[a] || esc(e.body); }
  if (e.kind === 'fail') { t = 'That attempt failed. It will try again.'; small = esc(e.body); } if (e.kind === 'scene') { try { const s = JSON.parse(e.body); t = s.state === 'done' ? 'New opening cutscene is in' : 'Filming the opening cutscene'; if (s.cost) small = `Cost ${usd(s.cost)} of video time`; } catch {} } if (e.kind === 'launch') t = `Launched. The brief: ${esc(e.body)}`; if (e.kind === 'remix') { try { const s = JSON.parse(e.body); t = `Recreation of ${esc(s.of)} asked for by @${esc(s.by)} on X${s.ask ? `: “${esc(s.ask)}”` : ''}`; } catch {} } if (e.kind === 'scout') { try { const s = JSON.parse(e.body), x = esc(s.text); t = { see: x, saw: `What it sees: ${x}`, search: `Searching the web: “${x}”`, read: `Reading ${x}`, found: `Found: ${x}`, brief: x }[s.step] || x; } catch {} } if (e.kind === 'art') { try { t = esc(JSON.parse(e.body).name); } catch {} } if (e.kind === 'named') t = `The game has a name: ${esc(e.body)}`; if (e.kind === 'fuel') t = `Fuelled up with ${esc(e.body)}`;
  return `<li><time>${ago(e.created)}</time><div>${t}${small ? `<br><small>${small}</small>` : ''}</div></li>`;
}
const reqHtml = r => `<div class="req" ${r.done ? 'data-done' : ''}><button data-vote="${esc(r.id)}" ${r.done ? 'disabled' : ''} aria-label="Vote">${I.up}<span>${esc(r.votes)}</span></button><div><p>${esc(r.body)}</p><small>${r.done ? `Built in v${esc(r.done)}` : r.local ? 'Only on your screen' : `${esc(r.wallet.slice(0, 4))}...${esc(r.wallet.slice(-4))}, ${ago(r.created)}`}</small></div></div>`;
const castHtml = (id, e) => { try { const s = JSON.parse(e.body); return /^(kira|dax|stage)$/.test(s.slot) ? `<figure class="${s.slot === 'stage' ? 'wide' : ''}"><img src="${s.slot === 'stage' ? `art/${esc(id)}/stage` : `assets/kit-${s.slot}.jpg`}" alt=""><figcaption>${esc(s.name)}</figcaption></figure>` : ''; } catch { return ''; } };
// the build as it happens: code, the live browser, and each step
function follow(id) {
  if (window.EventSource) {
    stream = new EventSource(`api/coins/${id}/stream`); let buf = '';
    stream.addEventListener('desk', e => { const d = JSON.parse(e.data); dk?.load(d); const el = $('#code'); if (el && d.text && !buf) { buf = d.text.slice(-4000); el.hidden = false; el.textContent = buf; } });
    stream.addEventListener('file', e => dk?.file(JSON.parse(e.data)));
    stream.addEventListener('code', e => { dk?.type(JSON.parse(e.data)); const el = $('#code'); if (!el) return; buf = (buf + JSON.parse(e.data)).slice(-4000); el.hidden = false; el.textContent = buf; if (!$('#arc animate')) $('#arc').innerHTML = arc(0, STAGES, true); });
    stream.addEventListener('frame', e => dk?.frame(JSON.parse(e.data)));
    stream.addEventListener('event', e => { const d = JSON.parse(e.data); dk?.event(d); if (d.kind === 'art' && $('#cast')) $('#cast').insertAdjacentHTML('beforeend', castHtml(id, d)); if (!$('#log')) return void route(); $('#log').insertAdjacentHTML('afterbegin', logLine(d)); if (d.kind === 'stage' && $('#arc')) $('#arc').innerHTML = arc(stageOf({ status: 'building' }, [d]), STAGES, true); if (d.kind === 'ship') { if ($('#arc')) $('#arc').innerHTML = arc(3, STAGES); toast('It is ready. Press play.'); if (!playing()) route(); } });
  }
}
// The desk: one window that always shows the work. Live when something is live: the browser GG reads in, the file it is writing, the build it is playing.
// While the model thinks there is nothing new to show, so it goes back over the real work so far and says it is a replay.
let dk = null;
const DESK = [['research', 'Research', 'Reads the post and the web'], ['plan', 'Plan', 'Turns it into a game'], ['code', 'Code', 'Writes the game'], ['play', 'Play-test', 'Plays its own build']];
const DOING = { scout: 'research', art: 'plan', plan: 'plan', write: 'code', fix: 'code', polish: 'code', test: 'play' };
const deskHtml = () => `<div class="dk" id="dk"><div class="bw-bar"><i></i><i></i><i></i><span id="dk-url"></span><b id="dk-tag"></b></div><div class="dk-in"><div class="dk-main"><img id="dk-img" alt="Live view of the browser GG is using" hidden><pre id="dk-code" hidden></pre><div class="dk-wait" id="dk-wait">${Array.from({ length: 34 }, (_, i) => `<i style="--i:${i};--x:${(i * 37) % 100};--y:${(i * 53) % 100};--d:${3 + (i % 7) * .6}s"></i>`).join('')}</div></div>
  <div class="dk-rail">${DESK.map(([k, t, d]) => `<button type="button" class="dk-t" data-dk="${k}" aria-pressed="false"><span class="dk-th"><img alt="" hidden><pre hidden></pre></span><span><b>${t}</b><small>${d}</small></span></button>`).join('')}</div></div></div>`;
// keywords, text and comments in three greys, nothing more
const ink = l => { let out = '', at = 0; for (const m of l.matchAll(/(\/\/.*$)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`)|\b(const|let|function|return|if|else|for|while|new|class|export|import|async|await|of|in|true|false|null)\b/g)) { out += esc(l.slice(at, m.index)) + `<${m[1] ? 'i' : m[2] ? 'q' : 'b'}>${esc(m[0])}</${m[1] ? 'i' : m[2] ? 'q' : 'b'}>`; at = m.index + m[0].length; } return out + esc(l.slice(at)); };
function desk(c, ev) {
  dk?.end(); const root = $('#dk'), main = $('#dk-code'), img = $('#dk-img'), reel = { research: [], play: [] }, log = [...ev].reverse(), at = { frame: 0, code: 0 }, step = { research: 0, play: 0 }, ok = s => typeof s === 'string' && /^[A-Za-z0-9+/=]+$/.test(s);
  let text = '', from = 0, file = '', plan = '', who = 'research', liveUrl = '', pin = null, scroll = 0, drawn = '', seen = null, since = Date.now(), beat = 0;
  const first = log.filter(e => e.kind === 'stage').pop(); if (first) since = Date.parse(first.created) || since;
  const now = () => { const s = log.filter(e => e.kind === 'stage').pop(); return s ? s.body.split(':')[0] : null; };
  // the plan pane is made of what GG has really written down so far
  const notes = () => { const out = ['# ' + (c.name && c.name !== 'New game' ? c.name : 'New game'), '']; if (c.remix_ask) out.push('Asked for: ' + c.remix_ask, ''); const got = k => log.filter(e => e.kind === 'scout').map(e => { try { return JSON.parse(e.body); } catch { return {}; } }).filter(e => e.step === k).map(e => e.text);
    const uniq = a => [...new Set(a)]; if (got('saw').length) out.push('## What the post shows', got('saw').pop(), ''); if (got('found').length) out.push('## What it found', ...uniq(got('found')).map(x => '- ' + x), ''); if (plan.trim()) out.push('## Build plan', ...plan.trim().split('\n')); return out; };
  const put = (el, lines, n, num) => { const h = lines.slice(-n).map((l, i) => `<span${num == null ? '' : ` data-n="${num + Math.max(0, lines.length - n) + i + 1}"`}>${num == null ? (/^#/.test(l) ? `<b>${esc(l)}</b>` : esc(l)) : ink(l)}</span>`).join('\n'); if (el.innerHTML !== h) el.innerHTML = h; };
  const codeLines = () => text.split('\n').filter(l => !/^```/.test(l));
  const has = k => k === 'plan' ? notes().length > 4 : k === 'code' ? !!text && file === 'game.js' : reel[k].length > 0;
  const timer = setInterval(() => {
    if (!root.isConnected) return dk?.end(); beat++; const t = Date.now(), stage = now(), isLive = t - at.frame < 3500 ? who : t - at.code < 2500 ? (file === 'plan.md' ? 'plan' : 'code') : null;
    // what to show: the person's pick, else whatever is live, else a turn through the work so far
    const pool = ['code', 'play', 'research', 'plan'].filter(has), view = pin && has(pin) ? pin : isLive || (pool.length ? pool[Math.floor(t / 9000) % pool.length] : null);
    if (view !== seen) { seen = view; scroll = 0; drawn = ''; img.hidden = view !== 'research' && view !== 'play'; main.hidden = view !== 'plan' && view !== 'code'; $('#dk-wait').hidden = !!view; main.classList.toggle('doc', view === 'plan'); root.querySelectorAll('.dk-t').forEach(b => b.classList.toggle('on', b.dataset.dk === view)); }
    const onAir = view && view === isLive;
    if (view === 'research' || view === 'play') { if (!onAir && beat % 6 === 0 || !img.src) { const r = reel[view], f = r[step[view]++ % r.length]; if (f) { img.src = 'data:image/jpeg;base64,' + f.img; if (view === 'research') liveUrl = f.url; } } }
    else if (view === 'code' || view === 'plan') { const lines = view === 'code' ? codeLines() : notes(), fit = Math.max(8, Math.floor((main.clientHeight - 24) / 20));
      if (view === 'code' && !onAir && lines.length > fit) { if (beat % 3 === 0) scroll = (scroll + 1) % (lines.length - fit + 12); const s = Math.min(scroll, lines.length - fit); put(main, lines.slice(s, s + fit), fit, from + s); } else put(main, lines, view === 'code' ? fit : 400, view === 'code' ? from : null); if (view === 'plan' && plan && onAir) main.scrollTop = main.scrollHeight; }
    main.classList.toggle('typing', !!onAir && view !== 'research' && view !== 'play');
    $('#dk-url').textContent = view === 'research' ? liveUrl || 'Reading' : view === 'play' ? 'Test build of ' + (c.name === 'New game' ? 'the game' : c.name) : view === 'code' ? 'game.js' : view === 'plan' ? 'plan.md' : 'Getting ready';
    $('#dk-tag').textContent = !view ? '' : onAir ? 'Live' : view === 'plan' ? '' : 'Replay'; $('#dk-tag').classList.toggle('live', !!onAir);
    if (beat % 5 === 0) { const s = Math.max(0, Math.round((t - since) / 1000)), clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, n = from + codeLines().length;
      const say = !stage ? 'In line. GG starts as soon as a builder is free' : isLive ? (isLive === 'code' ? `Writing the code, line ${n}` : isLive === 'play' ? 'Playing its own build' : isLive === 'plan' ? 'Writing the plan' : 'Researching') : stage === 'test' && has('play') ? 'Judging what it just played' : stage === 'write' ? 'Thinking through the code' : STEP[stage] || 'Building';
      $('#mk-now span').textContent = stage ? `${say}, ${clock}` : say; const act = isLive || DOING[stage];
      root.querySelectorAll('.dk-t').forEach(b => { const k = b.dataset.dk, im = b.querySelector('img'), pr = b.querySelector('pre'), last = reel[k]?.at(-1); b.classList.toggle('busy', k === act); b.disabled = !has(k); b.setAttribute('aria-pressed', String(pin === k));
        if (last) { const src = 'data:image/jpeg;base64,' + last.img; if (im.src !== src) im.src = src; im.hidden = false; } else if (k === 'code' && has('code')) { pr.hidden = false; pr.textContent = codeLines().slice(-9).join('\n'); } else if (k === 'plan' && has('plan')) { pr.hidden = false; pr.textContent = notes().slice(-9).join('\n'); } }); }
  }, 150);
  root.onclick = e => { const b = e.target.closest('.dk-t'); if (b && !b.disabled) pin = pin === b.dataset.dk ? null : b.dataset.dk; };
  dk = { end: () => { clearInterval(timer); dk = null; },
    load: d => { for (const k of ['research', 'play']) reel[k] = (d.reel?.[k] || []).filter(f => ok(f.img)); if (d.file === 'plan.md') { plan = d.text; file = d.file; } else if (d.text) { text = d.text; from = d.from || 0; file = d.file; } },
    file: f => { file = f; if (f === 'plan.md') plan = ''; else { text = ''; from = 0; } at.code = Date.now(); },
    type: t => { at.code = Date.now(); if (file === 'plan.md') plan = (plan + t).slice(-5000); else { text += t; if (text.length > 24000) { const cut = text.indexOf('\n', 8000) + 1; from += text.slice(0, cut).split('\n').length - 1; text = text.slice(cut); } } },
    frame: d => { if (!ok(d.img)) return; who = d.who === 'Grok' ? 'play' : 'research'; const t = Date.now(), r = reel[who]; if (!r.length || t - (r.t || 0) > 700) { r.push({ img: d.img, url: d.url }); r.t = t; if (r.length > 30) r.shift(); } at.frame = t; if (who === 'research') liveUrl = d.url; if (seen === who) img.src = 'data:image/jpeg;base64,' + d.img; },
    event: d => { log.push(d); if (d.kind === 'stage') since = Date.parse(d.created) || Date.now(); } };
}
// A game someone asked for in a reply on X. It is a game, not a coin: what they asked, the build as it happens, then the game.
const STEP = { scout: 'Studying the post', art: 'Drawing the cast and the stage', plan: 'Planning the game', write: 'Writing the code', test: 'Playing its own build', fix: 'Fixing a mistake', polish: 'Improving it after the play-test' };
function made(c, ev) {
  if (!preview && location.pathname.startsWith('/coin/')) history.replaceState(null, '', U('game-' + c.id) + location.search);
  onPage = c; const live = c.version > 0, st = stageOf(c, ev), ask = c.remix_ask || (c.remix_of ? 'Make it better' : 'A game like this one'), stage = live ? null : ev.find(e => e.kind === 'stage'), now = stage ? STEP[stage.body.split(':')[0]] || 'Building' : 'Starting', from = c.remix_post, url = new URL(U(`game-${c.id}`), location.href).href;
  const title = c.name && c.name !== 'New game' ? c.name : ask, acct = u => /^\w{1,20}$/.test(u || '') ? `https://x.com/${u}` : null, out = (u, t, cls = 'in') => u ? `<a class="${cls}" href="${esc(u)}" target="_blank" rel="noopener">${t}</a>` : t;
  const post = (by, id) => id && /^\d+$/.test(id) ? `${acct(by) || 'https://x.com/i'}/status/${id}` : null, asked = post(c.remix_by, c.remix_tweet), src = from && post(from.by, from.id);
  document.title = `${title} | Grok Games Studios`;
  $('#view').innerHTML = `${head(live ? 'Ready to play' : 'Building now', 'Asked for on X')}
  <section class="mk"><h2 class="mk-ask">${esc(title)}</h2><p class="mk-who">${out(acct(c.remix_by), `@${esc(c.remix_by)}`, 'mk-at')} asked for this${c.remix_ask ? `: “${esc(c.remix_ask)}”` : ''}${asked ? ` ${out(asked, 'See the request')}` : ''}</p>
  ${from?.text || from?.by || from?.pic ? `<${src ? `a href="${esc(src)}" target="_blank" rel="noopener"` : 'div'} class="mk-post">${from.pic ? `<img src="${esc(from.pic)}" alt="Picture from the post">` : ''}<span><small>${from.by ? `The post by @${esc(from.by)}` : 'The post on X'}</small>${from.text ? `<span class="mk-t">${esc(from.text)}</span>` : ''}${src ? '<b>Open on X</b>' : ''}</span></${src ? 'a' : 'div'}>` : c.remix_of ? `<a class="mk-post" href="${U('coin-' + esc(c.remix_of))}"><span><small>Starting from</small><span class="mk-t">${esc(c.remix_name || 'a game on this site')}</span></span></a>` : ''}
  ${live ? `<div class="prof-stage mk-play">${scene({ ...c, name: title, note: '' }, '').replace('<button class="btn cover-btn">Play', `<button class="btn white cover-btn">${I.play}Play`)}</div><div class="mk-do"><a class="btn white" href="https://x.com/intent/post?text=${encodeURIComponent(`I asked @${cfg.remix?.handle || 'GGame_Studio'} for a game and got ${title} back. Play it:`)}&url=${encodeURIComponent(url + `?v=${c.version}`)}" target="_blank" rel="noopener">Post on X</a><button class="btn ghost" data-copy="${esc(url)}">Copy link</button></div>`
    : `<p class="mk-now" id="mk-now"><i></i><span>${esc(now)}</span></p>${deskHtml()}`}
  <div class="cast" id="cast">${ev.filter(e => e.kind === 'art').reverse().map(e => castHtml(c.id, e)).join('')}</div>
  ${ev.length ? `<h3>${live ? 'How it was made' : 'What is happening'}</h3><ol class="log" id="log">${ev.map(logLine).join('')}</ol>` : ''}
  <div class="mk-own"><h3>Want your own?</h3><p>Reply to any game clip on X, tag @${esc(cfg.remix?.handle || 'GGame_Studio')}, say recreate and what you would change. ${esc(cfg.remix?.day ?? 10)} a day, ${esc(cfg.remix?.each ?? 1)} per person.</p></div></section>`;
  const pic = $('.mk-post img'); if (pic) pic.onerror = () => pic.remove();
  if (!live) desk(c, ev);
  follow(c.id);
}
async function coin(id) {
  let c = find(id), ev = [], reqs = []; const local = c?.sample || c?.local;
  let mixes = []; if (!local) { try { const d = await api(`coins/${id}`); c = d.coin; ev = d.events; reqs = d.requests; mixes = d.remixes || []; } catch { $('#view').innerHTML = `<div class="how"><h1>No coin here</h1><p>The link may be wrong, or the launch never landed. <a href="${U('home')}" style="text-decoration:underline">Back to the feed</a></p></div>`; return; } }
  if (!/^(coin|game)-/.test(here()) || here().slice(5) !== id) return;
  if (c.remix_by) return made(c, ev);
  const st = c.sample ? 3 : stageOf(c, ev);
  const mineToo = !c.sample && me?.wallet === c.creator, stat = (n, t) => `<span><b>${n}</b> ${t}</span>`;
  $('#view').innerHTML = `${head(c.name, c.sample ? 'Sample world' : c.version ? `Version ${c.version}, ${c.plays || 0} plays` : 'Building version 1')}
  <div class="prof-stage">${scene({ ...c, note: '' }, '').replace('<button class="btn cover-btn">Play', `<button class="btn white cover-btn">${I.play}${c.version || c.sample ? 'Play' : 'Roam the empty world'}`)}</div>
  <section class="prof"><img class="prof-av" src="${esc(avaOf(c))}" alt=""><div class="prof-acts">${mineToo ? `<a class="btn ghost" href="${U('studio-' + c.id)}">Open the Studio</a>` : ''}${c.sample || c.local || !c.version ? '' : `<a class="btn ghost" href="https://x.com/intent/post?text=${encodeURIComponent(`Play ${c.name} ($${c.ticker}) right here in the post. Built by a Grok agent on @GGame_Studio`)}&url=${encodeURIComponent(new URL(U(`coin-${c.id}`), location.href).href + `?v=${c.version}`)}" target="_blank" rel="noopener">Post on X</a>`}${c.mint ? `<a class="btn white" href="https://pump.fun/coin/${esc(c.mint)}" target="_blank" rel="noopener">Trade</a>` : ''}</div>
    <h2>${esc(c.name)}</h2><p class="prof-h">$${esc(c.ticker)}${c.sample ? ', sample world' : `, built and run by ${esc(cfg.model || 'Grok')}`}</p><p class="prof-bio">${esc(c.prompt)}</p>
    ${c.sample ? '' : `<p class="prof-st">${stat(c.plays || 0, 'plays')}${stat(c.version || 0, 'versions')}${stat(usd(c.fees_usd), 'fees in')}${stat(usd(c.balance_usd), 'fuel left')}</p>`}</section>
  <div class="coin">${c.sample ? '' : `<section class="wide"><h2>${st === 3 ? `Version ${esc(c.version)} is live` : 'Build in progress'}</h2><div id="arc">${arc(st, STAGES, st < 3)}</div>${c.local ? '<p style="color:var(--mute);margin-top:16px">This is a rehearsal. On the live site, the code streams in here as the agent writes it.</p>' : `<pre class="code" id="code" ${st === 3 ? 'hidden' : ''}></pre>`}</section>`}
  <div>${c.sample ? '<section><h2>About this one</h2><p style="max-width:56ch">A sample world that shows what the game kit can do. There is no coin behind it, and it is not a playable game.</p></section>' : `<section><h2>What should it add next?</h2>${cfg.limits?.coinsPaused ? '<p style="color:var(--mute);margin:-4px 0 12px;max-width:56ch">Updates to launched games are paused while the builders work on games asked for on X. Requests are saved and get built when updates start again.</p>' : ''}<form class="ask-box" id="ask"><label class="sr" for="ask-i">Your request</label><input id="ask-i" maxlength="280" placeholder="Add a boss every five waves" autocomplete="off"><button class="btn">Ask</button></form><div id="reqs">${reqs.map(reqHtml).join('') || '<p style="color:var(--mute)">No requests yet. The most voted one goes into the next build.</p>'}</div></section>`}</div>
  <div><section><h2>${c.sample ? 'Setup' : 'Fuel'}</h2><dl class="spec">${(c.sample ? [] : [['Creator fees in', usd(c.fees_usd)], ['Spent on Grok', usd(c.spent_usd)], ['Left', usd(c.balance_usd)]]).concat([['World', WORLDS[c.world] || 'Its own'], ['Player', RIDES[c.ride]]]).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>${c.mint ? `<div class="spec"><button data-copy="${esc(c.mint)}"><span>Coin address</span><b>${esc(c.mint.slice(0, 5))}...${esc(c.mint.slice(-5))}</b></button><button data-copy="${esc(c.agent)}"><span>Agent wallet</span><b>${esc(c.agent.slice(0, 5))}...${esc(c.agent.slice(-5))}</b></button></div><a class="btn" style="margin-top:26px" href="https://pump.fun/coin/${esc(c.mint)}" target="_blank" rel="noopener">Trade on Pump.fun</a>` : c.prelaunch ? `<p style="color:var(--mute);margin-top:18px">${`${c.draft ? 'This game is still being built in the Studio. Its launcher has not launched the coin yet.' : 'The coin is not live yet.'} Its address and chart show here the moment it launches on Pump.fun.`}</p><div class="spec"><button data-copy="${esc(c.agent)}"><span>Agent wallet</span><b>${esc(c.agent.slice(0, 5))}...${esc(c.agent.slice(-5))}</b></button></div>` : ''}${c.x || c.telegram ? `<div class="spec">${[['X', c.x], ['Telegram', c.telegram]].filter(l => /^https:\/\/(x\.com|t\.me)\//.test(l[1] || '')).map(([a, b]) => `<a href="${esc(b)}" target="_blank" rel="noopener nofollow ugc"><span>${a}</span><b>${esc(b.split('/').pop())}</b></a>`).join('')}</div>` : ''}${acts({ ...c, mint: null })}</section></div>
  ${c.mint ? `<section class="wide"><h2>Chart</h2><iframe class="chart" title="Price chart" loading="lazy" src="https://dexscreener.com/solana/${esc(c.mint)}?embed=1&theme=dark&trades=0&info=0"></iframe></section>` : ''}${mixes.length ? `<section class="wide"><h2>Recreations</h2><p style="color:var(--mute);margin-bottom:10px">Versions of this game that people asked for on X.</p>${mixes.map(m => `<a class="wtf" href="${U('game-' + esc(m.id))}"><span><b>@${esc(m.remix_by)}</b><small>${esc(m.remix_ask || 'Improved as the agent saw fit')}</small></span><span class="btn ghost">${m.version ? 'Play' : 'Building'}</span></a>`).join('')}</section>` : ''}${ev.length ? `<section class="wide"><h2>Flight log</h2><ol class="log" id="log">${ev.map(logLine).join('')}</ol></section>` : ''}</div>`;
  const av = $('.prof-av'); if (av) av.onerror = () => { av.onerror = null; av.src = posterOf(c.world); };
  if ($('#ask')) $('#ask').onsubmit = async e => { e.preventDefault(); const i = $('#ask-i'), body = i.value.trim(); if (!body) return; try { let r; if (c.local) r = { id: 'x' + Date.now(), body, votes: 1, local: true }; else { if (!me && !await connect()) return; r = await api(`coins/${id}/requests`, { body }); } i.value = ''; if (!$('#reqs .req')) $('#reqs').innerHTML = ''; $('#reqs').insertAdjacentHTML('afterbegin', reqHtml(r)); } catch (x) { toast(x.message); } };
  if (!local) follow(id);
}

function docs() { $('#view').innerHTML = docsHtml(cfg, U, esc); startLoop($('#loop'), calm, cfg); }

// ---- events and routing ----
document.addEventListener('click', async e => {
  const t = e.target.closest('button,a'); if (!t) return;
  const to = t.matches('a') && !t.target && !e.metaKey && !e.ctrlKey && !e.shiftKey && t.getAttribute('href'); if (!preview && to && to[0] === '/' ) { e.preventDefault(); if (to !== location.pathname) history.pushState(null, '', to); return route(); }
  if (t.dataset.back !== undefined) return history.length > 1 ? history.back() : go('home');
  if (t.matches('.cover,.cover-btn')) return playIn(t.closest('[data-game]'));
  if (t.dataset.tab) { tab = t.dataset.tab; stopGames(); $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); $('#list').innerHTML = feedList(); return; }
  if (t.dataset.copy || t.dataset.share) { const v = t.dataset.copy || new URL(U(`coin-${t.dataset.share}`), location.href).href; try { await navigator.clipboard.writeText(v); toast('Copied.'); } catch { toast(v); } }
  if (t.dataset.like) { const id = t.dataset.like, c = find(id); if (!c?.sample && !c?.local) { if (!me && !await connect()) return; try { const r = await api(`coins/${id}/like`, {}); r.liked ? liked.add(id) : liked.delete(id); if (c) c.likes = Math.max(0, c.likes + (r.liked ? 1 : -1)); } catch (x) { return toast(x.message); } } else liked.has(id) ? liked.delete(id) : liked.add(id); store.set('hf-likes', [...liked]); t.setAttribute('aria-pressed', liked.has(id)); const n = (c?.likes || 0) + ((c?.sample || c?.local) && liked.has(id) ? 1 : 0); $('span', t).textContent = n || ''; }
  if (t.dataset.vote) { if (String(t.dataset.vote).startsWith('x')) return; if (!me && !await connect()) return; try { const r = await api(`requests/${t.dataset.vote}/vote`, {}); $('span', t).textContent = +$('span', t).textContent + (r.voted ? 1 : -1); } catch (x) { toast(x.message); } }
});
// ---- the Studio: the launcher talks to the agent, arranges levels by hand, makes items from a sentence, sets the camera and the music, films the opening ----
const PALETTE = { rock: 'Rock', tree: 'Tree', gem: 'Gem', cell: 'Fuel cell', gate: 'Gate', dome: 'Dome', rocket: 'Rocket', finish: 'Finish line' };
const VIEW_NAMES = { third: 'Third person', first: 'First person', top: 'Top down', side: 'Side on', far: 'Far back' }, DOES = { collect: n => `gives ${n} points`, heal: n => `heals ${n}`, hurt: n => `takes ${n} health`, boost: () => 'throws you forward', finish: () => 'ends the level' };
let st = null;
addEventListener('message', e => { const f = $('#st-view iframe'), d = e.data || {}; if (!f || !st || e.source !== f.contentWindow) return;
  if (d.ggs === 'layout' && Array.isArray(d.ops) && st.mode === 'edit') { st.seen = (st.seen || 0) + 1; if (d.level !== st.level) return void st.post({ op: 'level', n: st.level }); const after = st.after; st.after = null; st.ops = d.ops; st.levels[st.level].adds = Array.isArray(d.adds) ? d.adds : []; st.changed(); after?.(); }
  if (d.ggs === 'picked') { st.picked = d.model ? d : null; const name = d.label || PALETTE[d.model] || (d.model ? d.model[0].toUpperCase() + d.model.slice(1) : ''), does = DOES[d.does]?.(d.amount); $('#st-sel').textContent = d.model ? `${name}${does ? `, ${does}` : ''}. Drag it, or use the buttons.` : 'Click something to select it. Drag to move it.'; $('#st-change').disabled = !(d.model || '').startsWith('x:'); } });
async function studio(id) {
  const v = $('#view'), back = `<a class="link" style="display:inline-flex;align-items:center" href="${U('coin-' + id)}">Back to the coin</a>`; let c, s; st = null;
  try { c = (await api(`coins/${id}`)).coin; } catch { v.innerHTML = `<div class="how"><h1>No coin here</h1><p><a href="${U('home')}" style="text-decoration:underline">Back to the feed</a></p></div>`; return; }
  if (!me || me.wallet !== c.creator) { v.innerHTML = `<div class="how"><h1>Studio</h1><p>Only the wallet that launched ${esc(c.name)} can open its studio.${me ? ' You are connected with a different wallet.' : ''}</p><p style="display:flex;gap:24px;align-items:center;flex-wrap:wrap">${me ? '' : '<button class="btn" id="st-in">Connect wallet</button>'}${back}</p></div>`; if ($('#st-in')) $('#st-in').onclick = async () => { if (await connect()) route(); }; return; }
  try { s = await api(`coins/${id}/studio`); } catch (x) { v.innerHTML = `<div class="how"><h1>Studio</h1><p>${esc(x.message)}</p>${back}</div>`; return; }
  if (here() !== `studio-${id}`) return;
  const L = s.live || {}, snap = () => JSON.stringify([st.ops, st.levels, st.camera]);
  st = { id, mode: 'edit', ops: s.layout, levels: L.levels?.length ? L.levels : [{ name: 'Level 1', adds: [] }], level: 0, camera: { view: 'third', zoom: 1, ...(L.camera || {}) }, items: L.items || {}, music: L.music || null, picked: null, after: null, timer: 0, saved: '' }; st.saved = snap();
  const bubble = (role, body) => `<p class="st-b ${role === 'dev' ? 'me' : ''}">${esc(body)}</p>`;
  v.innerHTML = `<div class="studio"><header class="st-top"><b>Studio</b><a href="${U('coin-' + id)}">${esc(c.name)}</a><span>$${esc(c.ticker)}</span><span class="st-r">${c.version ? `Version ${esc(c.version)}` : 'Building version 1'}</span><span id="st-fuel">Fuel ${usd(c.balance_usd)}</span>${s.draft ? '<span class="st-gap"></span><span>Not launched yet</span><button class="chip solid" id="st-go">Launch coin</button>' : ''}</header>
  ${s.draft ? `<section class="st-launch" id="st-launch" hidden><h3>Launch ${esc(c.name)} on Pump.fun</h3><p>The coin is created with this game already attached. The agent's wallet is the coin's creator, so trading fees keep paying for new versions. Once it is sent it cannot be undone.</p>
    <div class="two"><label class="field"><span>Name</span><input id="go-name" maxlength="32" autocomplete="off" value="${esc(c.name)}"></label><label class="field"><span>Ticker</span><input id="go-ticker" maxlength="10" autocomplete="off" style="text-transform:uppercase" value="${esc(c.ticker)}"></label></div>
    <div class="two"><label class="field"><span>X account</span><input id="go-x" maxlength="60" autocomplete="off" placeholder="@name" value="${esc(c.x || '')}"></label><label class="field"><span>Telegram</span><input id="go-tg" maxlength="60" autocomplete="off" placeholder="t.me/name" value="${esc(c.telegram || '')}"></label></div>
    <div class="st-row"><button class="btn solid" id="go-fire" ${c.version && s.launchOpen ? '' : 'disabled'}>Launch coin</button><button class="chip" id="go-shut">Not yet</button><button class="chip" data-copy="${esc(s.agent)}">Copy the agent wallet</button></div><p class="err" id="go-err" role="alert"></p>
    <small>${c.version ? 'You approve one transaction. Pump.fun and network costs apply. The fuel is already paid.' : 'Version 1 has to ship before the coin can launch.'} Running low on fuel before launch? Send SOL to the agent wallet and it shows up within a few minutes.</small></section>` : ''}
  <section class="st-stage"><div class="st-screen"><div class="st-view" id="st-view">${c.version ? '' : '<p class="st-wait" id="st-wait">Grok is building version 1. The editor opens here by itself when it ships, usually in a few minutes. You can already talk to the agent.</p>'}</div><p class="st-cap" id="st-cap" role="status" hidden></p></div>
    <div class="st-tools" ${c.version ? '' : 'hidden'}><div class="st-row"><button class="chip on" data-mode="edit">Arrange</button><button class="chip" data-mode="play">Play it</button><span id="st-sel">Click something to select it. Drag to move it.</span><span class="st-gap"></span><span id="st-state" role="status">Live</span></div>
    <div class="st-row" id="st-levels"></div>
    <div class="st-row st-tabs" role="tablist"><button class="tab on" data-pane="objects" role="tab">Objects</button><button class="tab" data-pane="make" role="tab">Make an item</button><button class="tab" data-pane="camera" role="tab">Camera</button><button class="tab" data-pane="music" role="tab">Music</button></div>
    <div class="st-panel" data-panel="objects"><div class="st-row"><label class="sr" for="st-add">Object to add</label><select id="st-add"></select><input type="color" id="st-col" value="#ffffff" aria-label="Colour of the new object"><button class="chip" data-op="add">Add</button><button class="chip" data-op="rotate">Turn</button><button class="chip" data-op="scale" data-k="1">Bigger</button><button class="chip" data-op="scale" data-k="-1">Smaller</button><button class="chip" data-op="copy">Copy</button><button class="chip" data-op="delete">Remove</button></div>
      <div class="st-row"><span class="st-lab">Look from</span><button class="chip" data-op="view" data-v="angle">Angle</button><button class="chip" data-op="view" data-v="top">Above</button><button class="chip" data-op="view" data-v="side">Side</button><button class="chip" data-op="view" data-v="front">Front</button><span class="st-gap"></span><button class="chip" id="st-undo">Put moved things back</button></div>
      <small>Drag empty ground to look around, scroll to zoom, WASD to pan. C copies the selected thing, F centres on it. Things you add belong to the level you are on.</small></div>
    <div class="st-panel" data-panel="make" hidden><form class="st-line" id="st-make"><label class="sr" for="st-want">Describe an item</label><input id="st-want" maxlength="300" placeholder="A crashed satellite with a blinking red light" autocomplete="off"><button class="chip solid">Make it</button><button class="chip" type="button" id="st-change" disabled>Change selected</button></form>
      <div class="st-row" id="st-items"></div><small>The agent models it from your sentence and drops it where you are looking. Say what it does and it will: a pickup worth points, a health pack, a hazard, a boost pad. It is in the game for players as soon as it lands. Each one costs the agent a few cents of fuel.</small></div>
    <div class="st-panel" data-panel="camera" hidden><div class="st-row" id="st-views">${Object.entries(VIEW_NAMES).map(([k, n]) => `<button class="chip" data-view="${k}">${n}</button>`).join('')}</div>
      <div class="st-row"><label class="st-lab" for="st-zoom">Distance</label><input type="range" id="st-zoom" min="0.5" max="2.5" step="0.1"><label class="st-lab" for="st-fov">Lens</label><input type="range" id="st-fov" min="45" max="95" step="1"></div><small>This is the view players get. They can still press V to switch between third person, first person and top down. Open Play it to see it.</small></div>
    <div class="st-panel" data-panel="music" hidden><form class="st-line" id="st-score"><label class="sr" for="st-tune">Describe the soundtrack</label><input id="st-tune" maxlength="300" placeholder="Tense synth chase with a heavy kick, gets under your skin" autocomplete="off"><button class="chip solid">Write it</button></form>
      <div class="st-row" id="st-track"></div><small>The agent writes a looping score for this game and the game plays it from the first second. Open Play it to hear it.</small></div>
    <p class="st-hint" id="st-hint" hidden></p></div></section>
  <aside class="st-side"><section><h3>Agent</h3><div class="st-chat" id="st-chat" aria-live="polite">${s.chat.length ? s.chat.map(m => bubble(m.role, m.body)).join('') : `<p class="st-b">I'm the agent on ${esc(c.name)}. Type or talk. Tell me to make something, place five of it, remove what you have selected, add a level, switch the camera or write a soundtrack, and I do it in front of you. Anything that needs new code I put at the front of the next version.</p>`}</div>
    <form class="ask-box" id="st-say"><label class="sr" for="st-msg">Message to the agent</label><input id="st-msg" maxlength="600" placeholder="Add a health pack and switch to first person" autocomplete="off"><button type="button" class="chip" id="st-mic" aria-pressed="false">Talk</button><button class="btn">Send</button></form><small id="st-mic-note">Press Talk and say what you want. The agent hears each sentence and acts on it until you press Talk again. Each message costs the agent a little fuel.</small></section>
  <section><h3>Look reference</h3>${s.style ? `<img class="st-look" id="st-look" src="${esc(s.style)}" alt="The picture this game's look is based on">` : '<p class="st-none" id="st-nolook">No picture yet.</p>'}<div class="st-row"><label class="chip st-file">${s.style ? 'Swap the picture' : 'Add a picture'}<input type="file" id="st-look-pic" accept="image/png,image/jpeg,image/webp"></label>${s.style ? '<button class="chip" id="st-unlook">Remove</button>' : ''}</div><small>${s.sees ? 'Show the agent a look you like: a screenshot, art or a photo. From its next version it matches the palette, light and scenery. It does not copy characters or logos.' : 'The current model cannot look at pictures, so this is saved for when it can.'}</small></section>
  <section><h3>Opening cutscene</h3>${c.cutscene ? `<video class="st-cut" src="${esc(c.cutscene.slice(1))}" controls playsinline muted preload="metadata"></video>` : '<p class="st-none">No cutscene yet.</p>'}
    <label class="field"><span>The shot, in a sentence</span><textarea id="st-scene" maxlength="300" style="min-height:96px;font-size:18px" placeholder="The rover crests a dune at dusk as the storm wall rolls in behind it.">${esc(s.scene)}</textarea></label>
    <button class="btn" id="st-film" ${s.cutscenes && c.version ? '' : 'disabled'}>Film it</button><p class="err" id="st-err" role="alert"></p><small>${s.cutscenes ? `A short clip filmed by Grok's video model that plays before the game, with the title over it and a Skip button. Costs the agent about ${usd(s.sceneUsd)} of fuel and takes a few minutes.` : 'Cutscenes are not switched on yet.'}</small></section></aside></div>`;
  const chatBox = $('#st-chat'), view = $('#st-view'), frame = () => $('iframe', view)?.contentWindow, state = t => { $('#st-state').textContent = t; }; chatBox.scrollTop = chatBox.scrollHeight;
  st.post = d => frame()?.postMessage({ ggs: 'edit', ...d }, '*'); const tell = d => frame()?.postMessage({ ggs: 'live', ...d }, '*'), fuel = cost => { c.balance_usd -= cost || 0; $('#st-fuel').textContent = `Fuel ${usd(c.balance_usd)}`; };
  const mount = mode => { if (!c.version) return; st.mode = mode; st.picked = null; view.innerHTML = ''; const f = document.createElement('iframe'); f.title = `${c.name} in the editor`; f.setAttribute('sandbox', 'allow-scripts allow-pointer-lock'); f.src = `play/${id}?t=${Date.now()}#${mode === 'edit' ? 'edit' : 'auto'}`; view.append(f); $$('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === mode)); $('#st-sel').hidden = mode !== 'edit'; $('#st-change').disabled = true; };
  // every change is saved a moment after it is made, and players get it with no build
  const save = async () => { clearTimeout(st.timer); st.timer = 0; const now = snap(); if (now === st.saved) return; const [ops] = JSON.parse(st.saved); state('Saving');
    try { if (JSON.stringify(ops) !== JSON.stringify(st.ops)) await api(`coins/${id}/layout`, { ops: st.ops }); await api(`coins/${id}/live`, { levels: st.levels, camera: st.camera }); st.saved = now; state('Live'); } catch (x) { state('Not saved'); toast(x.message); } };
  st.changed = () => { hint(); if (snap() === st.saved) return; state('Saving'); clearTimeout(st.timer); st.timer = setTimeout(save, 900); };
  // work for the editor waits in line until the editor is open, so several jobs from one request all run
  const inEdit = fn => { if (st.mode === 'edit' && frame() && !st.after) return fn(); const before = st.after; st.after = () => { before?.(); fn(); }; if (!before) mount('edit'); };
  const hint = () => { const h = $('#st-hint'), miss = st.levels.length > 1 ? st.levels.findIndex(l => !l.adds.some(a => a.add === 'finish')) : -1; h.hidden = miss < 0; if (miss >= 0) h.textContent = `${st.levels[miss].name} has no finish line yet. Add one from Objects so players can move on.`; };
  const drawLevels = () => { $('#st-levels').innerHTML = `<span class="st-lab">Levels</span>${st.levels.map((l, i) => `<button class="chip ${i === st.level ? 'on' : ''}" data-level="${i}">${esc(l.name)}</button>`).join('')}${st.levels.length < 8 ? '<button class="chip" id="st-more">Add a level</button>' : ''}<span class="st-gap"></span><label class="sr" for="st-lname">Name of this level</label><input id="st-lname" maxlength="30" value="${esc(st.levels[st.level].name)}">${st.levels.length > 1 ? '<button class="chip" id="st-less">Remove last level</button>' : ''}`; hint(); };
  const drawItems = () => { const made = Object.entries(st.items); $('#st-add').innerHTML = Object.entries(PALETTE).map(([k, n]) => `<option value="${k}">${n}</option>`).join('') + (made.length ? `<optgroup label="Made for this game">${made.map(([k, i]) => `<option value="x:${esc(k)}">${esc(i.name)}</option>`).join('')}</optgroup>` : '');
    $('#st-items').innerHTML = made.length ? made.map(([k, i]) => `<span class="st-item"><b>${esc(i.name)}</b>${DOES[i.does] ? `<i>${esc(DOES[i.does](i.amount))}</i>` : ''}<button class="x" data-place="${esc(k)}" aria-label="Place another ${esc(i.name)}">Place</button><button class="x" data-drop="${esc(k)}" aria-label="Delete ${esc(i.name)}">Delete</button></span>`).join('') : '<span class="st-none">Nothing made yet.</span>'; };
  const drawCam = () => { $$('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === st.camera.view)); $('#st-zoom').value = st.camera.zoom || 1; $('#st-fov').value = st.camera.fov || 62; };
  const drawTrack = () => { const m = st.music; $('#st-track').innerHTML = m ? `<span class="st-item"><b>${esc(m.name)}</b><i>${esc(m.bpm)} bpm, ${esc(m.scale)}, ${esc(m.tone)}</i><button class="x" id="st-mute">Remove</button></span>` : '<span class="st-none">No soundtrack yet. The game uses its sound effects only.</span>'; };
  const landed = (slug, item, place) => { st.items[slug] = item; drawItems(); inEdit(() => st.post({ op: 'item', slug, spec: item, place })); };
  drawLevels(); drawItems(); drawCam(); drawTrack(); mount('edit');
  $('.st-tools').onclick = async e => { const t = e.target.closest('button'); if (!t) return;
    try {
      if (t.dataset.pane) { $$('.tab').forEach(b => { b.classList.toggle('on', b === t); b.setAttribute('aria-selected', b === t); }); return $$('.st-panel').forEach(p => { p.hidden = p.dataset.panel !== t.dataset.pane; }); }
      if (t.dataset.mode) { if (t.dataset.mode === 'play') await save(); return mount(t.dataset.mode); }
      if (t.dataset.op) return inEdit(() => st.post({ op: t.dataset.op, k: +t.dataset.k || 1, v: t.dataset.v, model: $('#st-add').value, color: $('#st-col').value }));
      if (t.dataset.level) { st.level = +t.dataset.level; drawLevels(); return inEdit(() => st.post({ op: 'level', n: st.level })); }
      if (t.id === 'st-more') { st.levels.push({ name: `Level ${st.levels.length + 1}`, adds: [] }); st.level = st.levels.length - 1; drawLevels(); st.changed(); return inEdit(() => st.post({ op: 'level', n: st.level })); }
      if (t.id === 'st-less') { st.levels.pop(); st.level = Math.min(st.level, st.levels.length - 1); drawLevels(); st.changed(); return inEdit(() => st.post({ op: 'level', n: st.level, cut: st.levels.length })); }
      if (t.id === 'st-undo') { st.ops = []; await save(); mount('edit'); return toast('Back to where the agent put things.'); }
      if (t.dataset.view) { st.camera = { ...st.camera, view: t.dataset.view }; drawCam(); tell({ camera: st.camera }); return st.changed(); }
      if (t.dataset.place) { $('#st-add').value = 'x:' + t.dataset.place; return inEdit(() => st.post({ op: 'add', model: 'x:' + t.dataset.place })); }
      if (t.dataset.drop) { const k = t.dataset.drop; await save(); st.levels = st.levels.map(l => ({ ...l, adds: l.adds.filter(a => a.add !== 'x:' + k) })); delete st.items[k]; await api(`coins/${id}/live`, { dropItems: [k], levels: st.levels, camera: st.camera }); st.saved = snap(); drawItems(); mount('edit'); return toast('Deleted.'); }
      if (t.id === 'st-mute') { await api(`coins/${id}/live`, { music: null }); st.music = null; drawTrack(); tell({ music: null }); return toast('Soundtrack removed.'); }
      if (t.id === 'st-change') { const want = $('#st-want').value.trim(), slug = st.picked?.model?.slice(2); if (!slug) return; if (want.length < 4) { toast('Say what to change about it.'); return $('#st-want').focus(); } t.disabled = true; t.textContent = 'Changing'; try { const r = await api(`coins/${id}/item`, { prompt: want, slug }); fuel(r.cost); $('#st-want').value = ''; landed(r.slug, r.item, false); toast(`${r.item.name} changed. Players see it now.`); } finally { t.textContent = 'Change selected'; t.disabled = !st.picked?.model?.startsWith('x:'); } }
    } catch (x) { toast(x.message); } };
  $('.st-tools').oninput = e => { if (e.target.id === 'st-zoom' || e.target.id === 'st-fov') { st.camera = { ...st.camera, zoom: +$('#st-zoom').value, fov: +$('#st-fov').value }; tell({ camera: st.camera }); st.changed(); } };
  $('.st-tools').onchange = e => { if (e.target.id === 'st-lname') { st.levels[st.level].name = e.target.value.trim().slice(0, 30) || `Level ${st.level + 1}`; drawLevels(); st.changed(); } };
  $('#st-make').onsubmit = async e => { e.preventDefault(); const i = $('#st-want'), want = i.value.trim(), b = $('#st-make button'); if (want.length < 4) return i.focus(); b.disabled = true; b.textContent = 'Making';
    try { const r = await api(`coins/${id}/item`, { prompt: want }); fuel(r.cost); i.value = ''; landed(r.slug, r.item, true); toast(`${r.item.name} is in ${st.levels[st.level].name}. Players see it now.`); } catch (x) { toast(x.message); } b.disabled = false; b.textContent = 'Make it'; };
  $('#st-score').onsubmit = async e => { e.preventDefault(); const i = $('#st-tune'), want = i.value.trim(), b = $('#st-score button'); if (want.length < 4) return i.focus(); b.disabled = true; b.textContent = 'Writing';
    try { const r = await api(`coins/${id}/music`, { prompt: want }); fuel(r.cost); i.value = ''; st.music = r.music; drawTrack(); tell({ music: r.music }); toast(`"${r.music.name}" is the game's soundtrack now.`); } catch (x) { toast(x.message); } b.disabled = false; b.textContent = 'Write it'; };
  // what the agent is doing, in large type over the game, so you can keep your eyes on it while you talk
  const cap = (t, ms = 0) => { const el = $('#st-cap'); if (!el) return; clearTimeout(cap.t); el.textContent = t; el.hidden = !t; if (t && ms) cap.t = setTimeout(() => { el.hidden = true; }, ms); };
  const HAND = { remove: ['delete', 'Removed it'], bigger: ['scale', 'Made it bigger'], smaller: ['scale', 'Made it smaller'], turn: ['rotate', 'Turned it'], copy: ['copy', 'Copied it'] };
  const toLevel = n => { st.level = n; drawLevels(); inEdit(() => st.post({ op: 'level', n: st.level })); };
  let talking = false, working = false; const editor = () => new Promise(done => inEdit(done));
  // do something in the editor, then wait until it has reported back that many times (or three seconds), so the next job starts from what is really there
  const settled = async (n, fn) => { const want = (st.seen || 0) + n; fn(); for (let i = 0; i < 60 && (st.seen || 0) < want; i++) await wait(50); };
  const say = async m => { if (st?.id !== id) return; working = true; chatBox.insertAdjacentHTML('beforeend', bubble('dev', m) + '<p class="st-b wait">Thinking</p>'); chatBox.scrollTop = chatBox.scrollHeight; const w = $('.wait', chatBox), note = t => chatBox.insertAdjacentHTML('beforeend', `<p class="st-note">${esc(t)}</p>`); cap('On it');
    try { const r = await api(`coins/${id}/chat`, { message: m, picked: st.picked ? { model: st.picked.model } : null }), d = r.did || {}; w.classList.remove('wait'); w.textContent = r.reply; fuel(r.cost); cap(r.reply, 7000);
      for (const it of d.items || []) { await settled(1, () => landed(it.slug, it.item, it.place)); note(it.place ? `Made ${it.item.name} and put it in ${st.levels[st.level].name}. Live now.` : `Changed ${it.item.name}. Live now.`); }
      if (d.camera) { st.camera = d.camera; drawCam(); tell({ camera: st.camera }); st.saved = snap(); note(`Camera set to ${VIEW_NAMES[d.camera.view].toLowerCase()}. Live now.`); }
      if (d.music) { st.music = d.music; drawTrack(); tell({ music: d.music }); note(`Wrote the soundtrack "${d.music.name}". Live now.`); }
      for (const o of d.ops || []) {
        if (o.op !== 'show') await editor(); if (o.op === 'add') { await settled(o.n, () => { for (let k = 0; k < o.n; k++) st.post({ op: 'add', model: o.model, color: '#ffffff' }); }); note(`Placed ${o.n} ${o.name} in ${st.levels[st.level].name}. Live now.`); }
        else if (HAND[o.op]) { if (st.mode === 'edit' && st.picked) { await settled(1, () => st.post({ op: HAND[o.op][0], k: o.op === 'smaller' ? -1 : 1 })); note(`${HAND[o.op][1]}. Live now.`); } else note('Select something in Arrange first, then ask again.'); }
        else if (o.op === 'level') { if (o.v === 'new') { if (st.levels.length < 8) { st.levels.push({ name: `Level ${st.levels.length + 1}`, adds: [] }); st.changed(); await settled(1, () => toLevel(st.levels.length - 1)); note(`Added ${st.levels[st.level].name}. It needs a finish line in the level before it.`); } else note('A game can hold 8 levels.'); } else { const n = st.level + (o.v === 'next' ? 1 : -1); if (st.levels[n]) { await settled(1, () => toLevel(n)); note(`Now on ${st.levels[n].name}.`); } else note('There is no level that way.'); } }
        else if (o.op === 'show') { if (o.v === 'play') await save(); mount(o.v === 'play' ? 'play' : 'edit'); note(o.v === 'play' ? 'Opened the game. Click it to play.' : 'Back to arranging.'); }
      }
      for (const n of d.notes || []) note(n);
      if (r.request) note(`Queued for the next version: ${r.request.body}`); }
    catch (x) { w.classList.remove('wait'); w.classList.add('st-note'); w.textContent = x.message; cap(x.message, 6000); } working = false; chatBox.scrollTop = chatBox.scrollHeight; };
  $('#st-say').onsubmit = e => { e.preventDefault(); const i = $('#st-msg'), m = i.value.trim(); if (!m || working) return; i.value = ''; say(m); };
  // Talk: the browser turns speech into text, one sentence at a time, and each sentence goes to the agent like a typed message
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, mic = $('#st-mic'); let rec = null;
  const micOff = why => { talking = false; mic.classList.remove('on'); mic.setAttribute('aria-pressed', 'false'); mic.textContent = 'Talk'; try { rec?.abort(); } catch {} rec = null; if (why) toast(why); };
  const listen = () => { if (!talking || st?.id !== id || here() !== `studio-${id}`) return micOff(); let heard = ''; rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = true; rec.continuous = false;
    rec.onresult = e => { heard = [...e.results].map(r => r[0].transcript).join(' ').trim(); cap(heard); $('#st-msg').value = heard; };
    rec.onerror = e => { if (/not-allowed|service-not-allowed|audio-capture/.test(e.error)) micOff('Allow the microphone for this site to talk to the agent.'); };
    rec.onend = async () => { if (!talking) return; const m = heard.slice(0, 600); $('#st-msg').value = ''; if (m.length > 2) await say(m); else cap(''); setTimeout(listen, 250); };
    try { rec.start(); if ($('#st-cap').hidden) cap('Listening'); } catch { micOff("The microphone didn't start. Try again."); } };
  if (!SR) { mic.hidden = true; $('#st-mic-note').textContent = 'Each message costs the agent a little fuel. Talking to the agent needs Chrome, Edge or Safari.'; }
  mic.onclick = () => { if (talking) return micOff(); talking = true; mic.classList.add('on'); mic.setAttribute('aria-pressed', 'true'); mic.textContent = 'Listening'; listen(); };
  st.stop = () => micOff();
  // before version 1 exists, follow the build and open the editor the moment it ships
  if (!c.version && !preview) { const STEP = { write: 'Grok is writing version 1.', fix: 'Grok found a problem in its own code and is fixing it.', test: 'Play-testing version 1 in a real browser.', polish: 'Polishing after the play-test.' };
    stream = new EventSource(`api/coins/${id}/stream`); stream.addEventListener('event', e => { let d; try { d = JSON.parse(e.data); } catch { return; } if (here() !== `studio-${id}`) return; if (d.kind === 'ship') { stream.close(); return studio(id); } const el = $('#st-wait'); if (!el) return; if (d.kind === 'stage') el.textContent = `${STEP[String(d.body).split(':')[0]] || 'Building version 1.'} The editor opens here by itself when it ships.`; if (d.kind === 'fail') el.textContent = 'That build hit a problem. The agent is trying again in a few minutes.'; }); }
  // launching from the Studio
  if (s.draft) { const pane = $('#st-launch'), er = $('#go-err'); $('#st-go').onclick = () => { pane.hidden = !pane.hidden; if (!pane.hidden) $('#go-name').focus(); }; $('#go-shut').onclick = () => { pane.hidden = true; };
    $('#go-fire').onclick = async () => { const b = $('#go-fire'), name = $('#go-name').value.trim(), ticker = $('#go-ticker').value.trim().toUpperCase(); er.textContent = ''; if (!name) { er.textContent = 'Give your coin a name.'; return $('#go-name').focus(); } if (!/^[A-Z0-9]{2,10}$/.test(ticker)) { er.textContent = 'Use 2 to 10 letters or numbers for the ticker.'; return $('#go-ticker').focus(); }
      b.disabled = true; try { await save(); b.textContent = 'Preparing the launch'; const r = await api(`coins/${id}/golive`, { name, ticker, x: $('#go-x').value.trim(), telegram: $('#go-tg').value.trim() }); b.textContent = 'Approve in your wallet'; const tx = await signTx(r.tx);
        b.textContent = 'Sending'; await api(`coins/${id}/golive-send`, { tx }); b.textContent = 'Waiting for Pump.fun';
        let live = false; for (let i = 0; i < 60 && !live; i++) { await wait(1500); try { live = !(await api(`coins/${id}`)).coin.prelaunch; } catch {} }
        if (!live) throw new Error('The launch was sent but has not confirmed yet. Give it a minute and reload. If the coin page still says not launched, try again.'); st.stop(); await countdown(name); go(`coin-${id}`); }
      catch (x) { er.textContent = x.message || 'Cancelled.'; b.disabled = false; b.textContent = 'Launch coin'; } }; }
  $('#st-look-pic').onchange = async e => { const f = e.target.files[0]; if (!f) return; const u = URL.createObjectURL(f); try { toast('Checking the picture'); await api(`coins/${id}/style`, { style: await shrink(u) }); toast('Saved. The agent uses it from its next version.'); studio(id); } catch (x) { toast(x.message); } URL.revokeObjectURL(u); };
  if ($('#st-unlook')) $('#st-unlook').onclick = async () => { try { await api(`coins/${id}/style`, { style: null }); toast('Look picture removed.'); studio(id); } catch (x) { toast(x.message); } };
  $('#st-film').onclick = async () => { const b = $('#st-film'), er = $('#st-err'), scene = $('#st-scene').value.trim(); er.textContent = ''; if (scene.length < 12) { er.textContent = 'Describe the shot in a sentence.'; return $('#st-scene').focus(); } b.disabled = true;
    try { await api(`coins/${id}/cutscene`, { scene }); b.textContent = 'Filming'; toast('Filming. It shows up here in a few minutes.'); } catch (x) { er.textContent = x.message; b.disabled = false; } };
}
// the corner logo opens once after it has been written in, then rests until someone points at it
if (!calm) setTimeout(() => { const b = $('.side .brand'); b.classList.add('open'); setTimeout(() => b.classList.remove('open'), 2600); }, 1700);
function route() {
  const h = here(); stream?.close(); stream = null; stopGames(); st?.stop?.(); Make.stop();
  const wide = /^(coin-|game-|studio|launch|docs|games|community|make|made)/.test(h), sh = $('.shell'), key = /^(coin|game)-/.test(h) ? 'games' : /^(home|feed)$/.test(h) ? 'home' : h.split('-')[0].replace(/^(made|make)$/, 'studio'); sh.classList.toggle('wide', wide); sh.classList.toggle('app', /^(studio|make)-/.test(h)); if (!wide) rail();
  $$('[data-nav]').forEach(a => a.dataset.nav === key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  onPage = null; if (/^(coin|game)-/.test(h)) coin(h.slice(5)); else if (h.startsWith('studio-')) studio(h.slice(7)); else if (h === 'community') Com.page(); else if (h.startsWith('community-')) Com.game(h.slice(10)); else if (h === 'make') { if (!preview) history.replaceState(null, '', '/studio' + location.hash); Make.studioHome(); } else if (h.startsWith('make-')) Make.editor(h.slice(5)); else if (h.startsWith('made-')) Make.made(h.slice(5)); else if (/^docs/.test(h)) docs(); else if (h === 'launch') launch(); else if (h === 'games') games(); else if (h === 'studio') Make.studioHome(); else home();
  const spot = /^docs-/.test(h) && document.getElementById(h); if (spot) spot.scrollIntoView({ behavior: 'instant' }); else scrollTo({ top: 0, behavior: 'instant' });
}
Com.setup({ calm, may: () => !!cfg.build, api, esc, U, go, here, head, store, idea: s => save({ prompt: s }) });
Make.setup({ ask: () => !!cfg.prompt,  kitRow: Com.kitRow, coinGames, idea: s => save({ prompt: s }), may: () => !!cfg.build, api, esc, U, go, here, head, store, toast, connect, signTx, calm, I, me: () => me });
addEventListener('hashchange', () => preview && route());
addEventListener('popstate', () => preview || route());
async function load() { const f = await api('feed'); f.samples = f.samples.map(s => ({ ...s, sample: true })); return f; }
(async () => {
  try { for (let n = 0; ; n++) try { [cfg, feed] = await Promise.all([api('config'), load()]); break; } catch (e) { if (n === 3 || !/^https?:$/.test(location.protocol)) throw e; await wait(700 * 2 ** n); } // a dropped connection or a restart gets another try before the offline version shows
    preview = false; allowed = !!cfg.build; document.body.classList.toggle('can-build', !!cfg.build); }
  catch { feed.samples = (await (await fetch('samples.json')).json()).map(s => ({ ...s, sample: true })); $('#strip').textContent = 'Preview. Nothing goes on chain here.'; }
  if (cfg.notice && !$('.notice')) { const n = document.createElement(cfg.noticeUrl ? 'a' : 'div'), part = `<span>${esc(cfg.notice)}</span>`.repeat(3); n.className = 'notice'; if (cfg.noticeUrl) { n.href = cfg.noticeUrl; n.target = '_blank'; n.rel = 'noopener'; } else n.setAttribute('role', 'status'); n.setAttribute('aria-label', cfg.notice); n.innerHTML = `<div aria-hidden="true">${part}${part}</div>`; document.body.prepend(n); document.body.classList.add('noticed'); }
  if (!preview) { setMe(me); setInterval(async () => { // new posts drop in at the top without touching a game that is running
    if (document.hidden) return; try { const last = feed.posts[0]?.id || 0; feed = await load(); if ($('#rail') && !$('.shell').classList.contains('wide') && document.activeElement?.id !== 'find-q') rail(); if (!$('#list') || tab !== 'new' || playing()) return; const fresh = feed.posts.filter(p => +p.id > +last); if (fresh.length) { $('#list').innerHTML = feedList(); $$('#list .post').slice(0, fresh.length).forEach(p => p.classList.add('new')); } } catch {} }, 15_000); }
  $$('.side a:not([target]), .tabbar a').forEach(a => a.setAttribute('href', U(a.getAttribute('href').slice(1)))); route();
})();
