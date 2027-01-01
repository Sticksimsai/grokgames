// Games prepared ahead of a launch. The launcher's coin starts on this version 1 and its trailer instead of waiting for the agent's first build.
// Only the wallets in PREP_WALLETS may launch with one, so nobody else can take a prepared game.
import { readFileSync, readdirSync, existsSync } from 'node:fs'; import { createHmac } from 'node:crypto';
const dir = new URL('../prepped/', import.meta.url), preps = new Map();
for (const f of existsSync(dir) ? readdirSync(dir) : []) if (f.endsWith('.json')) { try { const p = JSON.parse(readFileSync(new URL(f, dir), 'utf8')), at = n => new URL(`${p.key}.${n}`, dir); if (!/^[a-z0-9-]{3,40}$/.test(p.key || '') || !existsSync(at('js'))) continue; preps.set(p.key, { ...p, code: readFileSync(at('js'), 'utf8'), trailer: existsSync(at('mp4')) ? at('mp4') : null, image: existsSync(at('jpg')) ? readFileSync(at('jpg')).toString('base64') : null }); } catch (e) { console.error('prep', f, e.message); } }
export const prepList = () => [...preps.values()];
export const prepOf = key => (typeof key === 'string' && preps.get(key)) || null;
export const prepWallets = () => (process.env.PREP_WALLETS || 'J4anMtMscPogVDfu43xFiPYqfsRoJQpuEt7EbNPQ6XKK').split(',').map(s => s.trim()).filter(Boolean);
export const mayPrep = wallet => prepWallets().includes(wallet);
export const prepToken = (key, secret) => createHmac('sha256', String(secret)).update(`prep:${key}`).digest('hex').slice(0, 24);
export const trailerOf = p => (p?.trailer ? readFileSync(p.trailer) : null);
