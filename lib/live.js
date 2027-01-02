// The Studio's live layer: prompted items, levels, camera and music. None of it needs a build, so it ships the moment it is saved.
// Everything here is drawn by a browser or written by a model, so every field is checked before it is stored or shown to players.
const fail = (status, m) => Object.assign(new Error(m), { status });
export const PALETTE = ['rock', 'tree', 'gem', 'cell', 'gate', 'dome', 'rocket', 'kai', 'ren', 'aoi', 'rei', 'ranger', 'raider', 'falcon', 'car', 'pickup', 'kart', 'buggy', 'rover', 'ship', 'drone', 'torii', 'sakura', 'shrine', 'stonelamp', 'paperlamp', 'container', 'crate', 'barrel', 'barrier', 'sandbags', 'watchtower', 'floodlight', 'streetlamp', 'billboard', 'tyres', 'grandstand', 'gantry', 'tower', 'oak', 'bush', 'palm', 'mushroom', 'house', 'windmill', 'lantern'], VIEWS = ['third', 'first', 'top', 'side', 'far'], MAX_ITEMS = 24, MAX_LEVELS = 8;
const isHex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c), fin = v => typeof v === 'number' && Number.isFinite(v), r2 = v => Math.round(v * 100) / 100, cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const vec = (v, d, lo, hi) => Array.isArray(v) && v.length === 3 && v.every(fin) ? v.map(n => r2(cl(n, lo, hi))) : d;
export const slugOf = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
// first {...} in a model's reply, fenced or not
export function readJson(text) { const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0 || b <= a) return null; try { const v = JSON.parse(s.slice(a, b + 1)); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; } }

export function tidyItem(v) {
  if (!v || typeof v !== 'object' || !Array.isArray(v.parts)) return null;
  const parts = v.parts.filter(p => p && typeof p === 'object').slice(0, 40).map(p => ({ shape: ['box', 'sphere', 'cyl', 'cone', 'torus', 'capsule'].includes(p.shape) ? p.shape : 'box', size: vec(p.size, [1, 1, 1], .02, 60), at: vec(p.at, [0, 0, 0], -60, 60), rot: vec(p.rot, [0, 0, 0], -360, 360), color: isHex(p.color) ? p.color.toLowerCase() : '#b8bcc4', look: ['matte', 'metal', 'glow'].includes(p.look) ? p.look : 'matte' }));
  if (!parts.length) return null;
  const name = String(v.name || 'Item').replace(/[^\w '-]/g, '').trim().slice(0, 30) || 'Item', does = ['collect', 'heal', 'hurt', 'boost'].includes(v.does) ? v.does : 'none';
  return { name, parts, spin: fin(v.spin) ? r2(cl(v.spin, -360, 360)) : 0, bob: fin(v.bob) ? r2(cl(v.bob, 0, 3)) : 0, light: isHex(v.light) ? v.light.toLowerCase() : null, does, amount: does === 'none' || does === 'boost' ? 0 : Math.round(cl(fin(v.amount) ? v.amount : does === 'collect' ? 10 : 20, 1, does === 'collect' ? 1000 : 100)) };
}
export function tidyMusic(v) {
  if (!v || typeof v !== 'object') return null;
  const row = s => { s = String(s || '').replace(/[^x.]/gi, '').toLowerCase().slice(0, 16); return s.padEnd(16, '.'); }, degs = (a, n) => Array.isArray(a) && a.length ? Array.from({ length: n }, (_, i) => { const d = a[i % a.length]; return Number.isInteger(d) ? cl(d, -14, 21) : null; }) : Array(n).fill(null);
  const m = { name: String(v.name || 'Theme').replace(/[^\w '-]/g, '').trim().slice(0, 30) || 'Theme', bpm: Math.round(cl(fin(v.bpm) ? v.bpm : 110, 60, 180)), root: Math.round(cl(fin(v.root) ? v.root : 45, 28, 60)), scale: ['minor', 'major', 'dorian', 'phrygian', 'pentatonic'].includes(v.scale) ? v.scale : 'minor', tone: ['soft', 'bright', 'dark'].includes(v.tone) ? v.tone : 'soft', kick: row(v.kick), snare: row(v.snare), hat: row(v.hat), bass: degs(v.bass, 16), lead: degs(v.lead, 32), pad: degs(v.pad, 4) };
  return m.bass.some(d => d !== null) || m.lead.some(d => d !== null) || m.kick.includes('x') ? m : null;
}
const tidyAdd = (o, items) => { if (!o || typeof o !== 'object' || typeof o.add !== 'string') throw fail(400, 'Bad level.'); const ok = PALETTE.includes(o.add) || o.add === 'finish' || (o.add.startsWith('x:') && Object.hasOwn(items, o.add.slice(2))); if (!ok) throw fail(400, 'That object is not in this game.'); const p = vec(o.p, null, -400, 400); if (!p) throw fail(400, 'That level has a bad position in it.'); return { add: o.add, c: isHex(o.c) ? o.c : null, p, r: fin(o.r) ? r2(cl(o.r, -100, 100)) : 0, s: fin(o.s) ? r2(cl(o.s, .1, 12)) : 1 }; };
// what the launcher's browser may change: levels, the camera, and dropping items or the music. Items and music themselves only come from the agent.
export function tidyLive(old, b) {
  const live = { items: { ...(old.items || {}) }, music: old.music || null, camera: old.camera || { view: 'third', zoom: 1 }, levels: old.levels || [] };
  if (Array.isArray(b.dropItems)) for (const s of b.dropItems.slice(0, MAX_ITEMS)) if (typeof s === 'string') delete live.items[s];
  if (b.music === null) live.music = null;
  if (b.camera && typeof b.camera === 'object') { const c = { view: VIEWS.includes(b.camera.view) ? b.camera.view : 'third', zoom: fin(b.camera.zoom) ? r2(cl(b.camera.zoom, .4, 3)) : 1 }; if (fin(b.camera.fov)) c.fov = Math.round(cl(b.camera.fov, 40, 100)); live.camera = c; }
  if (Array.isArray(b.levels)) { if (b.levels.length > MAX_LEVELS) throw fail(400, `A game can have up to ${MAX_LEVELS} levels.`); live.levels = b.levels.map((l, i) => { if (!l || typeof l !== 'object' || !Array.isArray(l.adds) || l.adds.length > 80) throw fail(400, 'That level is too big.'); return { name: String(l.name || '').replace(/[<>]/g, '').trim().slice(0, 30) || `Level ${i + 1}`, adds: l.adds.map(a => tidyAdd(a, live.items)) }; }); }
  else live.levels = live.levels.map(l => ({ ...l, adds: l.adds.filter(a => !a.add.startsWith('x:') || Object.hasOwn(live.items, a.add.slice(2))) }));
  return live;
}
export const liveOf = c => { try { const v = c.live ? JSON.parse(c.live) : null; return v && typeof v === 'object' ? { items: v.items || {}, music: v.music || null, camera: v.camera || { view: 'third', zoom: 1 }, levels: Array.isArray(v.levels) ? v.levels : [] } : { items: {}, music: null, camera: { view: 'third', zoom: 1 }, levels: [] }; } catch { return { items: {}, music: null, camera: { view: 'third', zoom: 1 }, levels: [] }; } };
export const liveEmpty = l => !Object.keys(l.items).length && !l.music && !l.levels.some(x => x.adds.length) && l.levels.length < 2 && l.camera.view === 'third' && (l.camera.zoom || 1) === 1 && !l.camera.fov;
// a sentence or two for the agent about what the launcher has set up in the Studio
export const liveNote = l => { const bits = []; const items = Object.values(l.items); if (items.length) bits.push(`Items the launcher made in the Studio (the kit adds them, do not recreate them): ${items.map(i => `${i.name}${i.does !== 'none' ? ` (${i.does}${i.amount ? ' ' + i.amount : ''})` : ''}`).join(', ')}.`); if (l.levels.length > 1) bits.push(`The game has ${l.levels.length} levels set up in the Studio (${l.levels.map(x => x.name).join(', ')}). g.level says which one the player is on; scale difficulty with it.`); else if (l.levels.some(x => x.adds.some(a => a.add === 'finish'))) bits.push('The launcher placed a finish line; reaching it wins the game.'); if (l.camera.view !== 'third') bits.push(`The launcher set the camera to ${l.camera.view} view. Keep using g.chase; the kit handles the view.`); if (l.music) bits.push(`The game has its own soundtrack ("${l.music.name}").`); return bits.join('\n'); };
