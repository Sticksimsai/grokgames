// The preset games people build from. Each one is an ordinary game script whose first line holds its settings,
// so the Studio can change them with no AI call, and Grok can rewrite the rest later.
import { readFileSync } from 'node:fs';
const c = (key, label, def) => ({ key, label, type: 'color', def }), pick = (key, label, def, options, art) => ({ key, label, type: 'pick', def, options, ...(art ? { art } : {}) }), num = (key, label, def, min, max, step = 1, unit = '') => ({ key, label, type: 'range', def, min, max, step, unit }), on = (key, label, def) => ({ key, label, type: 'switch', def });
const LEVEL = pick('level', 'Difficulty', 2, { 1: 'Easy', 2: 'Normal', 3: 'Hard' });
export const PRESETS = {
  blade: { name: 'Petal Blade', kind: 'Anime action', line: 'Sword combos, dodge rolls and a boss in a shrine courtyard.', groups: [
    ['Hero', [pick('hero', 'Character', 'kai', { kai: 'Kai', ren: 'Ren', aoi: 'Aoi', rei: 'Rei' }, 'cast'), c('blade', 'Blade colour', '#7fe9ff')]],
    ['World', [pick('time', 'Time of day', 'dusk', { dusk: 'Dusk', night: 'Night', dawn: 'Dawn' }), c('petals', 'Blossom', '#ffb3cf')]],
    ['Rules', [num('waves', 'Waves', 4, 1, 8), num('foes', 'Enemies per wave', 4, 1, 7), on('boss', 'Boss at the end', true), LEVEL]]] },
  race: { name: 'Midnight Falcon', kind: 'Street racing', line: 'Drift a concept car round a neon circuit against up to seven rivals.', groups: [
    ['Car', [c('paint', 'Paint', '#e01b2f'), num('top', 'Top speed', 250, 160, 360, 10, ' km/h')]],
    ['World', [pick('track', 'Circuit', 'loop', { loop: 'City loop', harbour: 'Harbour', ridge: 'The ridge' }), pick('time', 'Time of day', 'night', { night: 'Night', sunset: 'Sunset', day: 'Day' }), c('neon', 'Track lights', '#4fd8ff')]],
    ['Rules', [num('laps', 'Laps', 3, 1, 8), num('rivals', 'Rivals', 5, 0, 7), LEVEL]]] },
  ops: { name: 'Iron Dock', kind: 'First-person shooter', line: 'Clear a container yard, wave by wave, from cover to cover.', groups: [
    ['Weapon', [c('gun', 'Rifle finish', '#2a2d31'), num('rpm', 'Fire rate', 650, 200, 1000, 50, ' rpm'), num('mag', 'Magazine', 30, 8, 80, 2)]],
    ['World', [pick('time', 'Time of day', 'dawn', { dawn: 'Dawn', noon: 'Noon', night: 'Night' }), pick('enemy', 'Enemy squad', 'raider', { raider: 'Raiders', ranger: 'Rangers' }, 'cast')]],
    ['Rules', [num('waves', 'Waves', 5, 1, 10), num('squad', 'Squad size', 5, 1, 9), LEVEL]]] },
};
for (const [id, p] of Object.entries(PRESETS)) { p.id = id; p.code = readFileSync(new URL(`../presets/${id}.js`, import.meta.url), 'utf8'); p.fields = p.groups.flatMap(g => g[1]); p.def = Object.fromEntries([['title', p.name], ...p.fields.map(f => [f.key, f.def])]); }
// the tray of ready-made pieces, in the order the Studio shows them. Names are the kit's own.
export const TRAY = [['Characters', { kai: 'Kai', ren: 'Ren', aoi: 'Aoi', rei: 'Rei', ranger: 'Ranger', raider: 'Raider' }], ['Vehicles', { falcon: 'Falcon', car: 'Coupe', pickup: 'Pickup', buggy: 'Buggy', kart: 'Kart', rover: 'Rover', ship: 'Ship', drone: 'Drone' }], ['Shrine', { torii: 'Gate', sakura: 'Blossom tree', shrine: 'Shrine', stonelamp: 'Stone lantern', paperlamp: 'Paper lantern' }], ['Circuit', { gantry: 'Start gantry', grandstand: 'Grandstand', streetlamp: 'Street lamp', billboard: 'Billboard', tyres: 'Tyre wall', tower: 'Tower block' }], ['Yard', { container: 'Container', crate: 'Crate', barrel: 'Barrel', barrier: 'Barrier', sandbags: 'Sandbags', watchtower: 'Watchtower', floodlight: 'Floodlight' }], ['Nature', { oak: 'Oak', palm: 'Palm', bush: 'Bush', rock: 'Rock', mushroom: 'Mushroom', house: 'Cottage', windmill: 'Windmill' }], ['Play pieces', { gem: 'Gem', cell: 'Power cell', gate: 'Ring gate', finish: 'Finish line' }]];
const HEX = /^#[0-9a-f]{6}$/i, LINE = /\/\*cfg\*\/.*?\/\*cfg\*\//;
// keeps only known settings, each inside its limits. Anything else falls back to the preset's own value.
export function cleanCfg(id, raw = {}) { const p = PRESETS[id]; if (!p) return null; const out = { title: String(raw?.title ?? p.name).replace(/[^\p{L}\p{N} '!&:.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 28) || p.name };
  for (const f of p.fields) { const v = raw?.[f.key]; out[f.key] = f.type === 'color' ? (HEX.test(v) ? v.toLowerCase() : f.def) : f.type === 'switch' ? (typeof v === 'boolean' ? v : f.def) : f.type === 'range' ? (Number.isFinite(+v) && v !== null && v !== '' && v !== undefined ? Math.min(f.max, Math.max(f.min, Math.round(+v / f.step) * f.step)) : f.def) : Object.hasOwn(f.options, String(v)) ? (typeof f.def === 'number' ? +v : String(v)) : f.def; } return out; }
// puts settings into a script. Works on the preset's own script and on any version Grok made from it that kept the settings line.
export const withCfg = (code, cfg) => LINE.test(code) ? code.replace(LINE, () => `/*cfg*/${JSON.stringify(cfg).replace(/</g, '\\u003c').replace(/\*\//g, '')}/*cfg*/`) : code;
export const publicPresets = () => ({ presets: Object.values(PRESETS).map(({ id, name, kind, line, groups, def }) => ({ id, name, kind, line, groups, def })), tray: TRAY });
