// Builds a static preview of the site (no server, no chain) into dist/.
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { composeGame } from './lib/compose.js';
const { version } = JSON.parse(readFileSync('node_modules/three/package.json')), cdn = process.env.THREE_BASE || `https://cdn.jsdelivr.net/npm/three@${version}/`;
rmSync('dist', { recursive: true, force: true }); cpSync('public', 'dist', { recursive: true }); mkdirSync('dist/games'); mkdirSync('dist/fonts');
for (const f of readdirSync('samples')) writeFileSync(`dist/games/${f.replace('.js', '.html')}`, composeGame(readFileSync(`samples/${f}`, 'utf8'), f.slice(0, -3), cdn));
for (const [pkg, w] of [['barlow', 400], ['barlow', 600], ['barlow-condensed', 600]]) cpSync(`node_modules/@fontsource/${pkg}/files/${pkg}-latin-${w}-normal.woff2`, `dist/fonts/${pkg}-latin-${w}-normal.woff2`);
// Preview hosts may need the page's own origin to load its files. These games are ours, so that is fine here. The live site never does this.
writeFileSync('dist/index.html', readFileSync('dist/index.html', 'utf8').replace('sandbox="allow-scripts"', 'sandbox="allow-scripts allow-same-origin"'));
