// Turns a game script into a playable page, and checks scripts before they run.
import { readFileSync } from 'node:fs';
import { parse } from 'acorn';
import { full } from 'acorn-walk';
const kit = readFileSync(new URL('../kit/kit.js', import.meta.url), 'utf8') + readFileSync(new URL('../kit/pro.js', import.meta.url), 'utf8');
const font = readFileSync(new URL('../node_modules/@fontsource/barlow/files/barlow-latin-700-normal.woff2', import.meta.url)).toString('base64');
export const MAX_CODE = 90_000;

export function composeGame(code, title = 'Game', three = '/vendor/three/', extra = null) {
  const safe = s => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  const map = JSON.stringify({ imports: { three: three + 'build/three.module.js', 'three/addons/': three + 'examples/jsm/' } });
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><title>${title.replace(/[<>&"]/g, '')}</title>
<meta name="color-scheme" content="dark"><style>html{background:#000}@font-face{font-family:Barlow;src:url(data:font/woff2;base64,${font}) format("woff2")}</style><script type="importmap">${map}</script></head><body><script type="module">
${extra ? `self.__ggs=${safe(JSON.stringify(extra))};` : ''}
${safe(kit)}
// ---- game ----
${safe(code)}
</script></body></html>`;
}

const BANNED = new Set(['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'eval', 'Function', 'importScripts', 'Worker', 'localStorage', 'sessionStorage', 'indexedDB', 'open', 'parent', 'top', 'opener', 'navigator', 'document', 'window', 'globalThis', 'self', 'location']);
// The sandbox is what keeps players safe. This only catches broken or off-brief scripts early.
export function checkGame(code) {
  if (!code || code.length < 200) return 'The script is empty or far too short.';
  if (code.length > MAX_CODE) return `The script is ${code.length} characters. Keep it under ${MAX_CODE}.`;
  let ast; try { ast = parse(code, { ecmaVersion: 2023, sourceType: 'module' }); } catch (e) { return `Syntax error: ${e.message}`; }
  const bad = new Set(), own = new Set(), bind = n => { if (!n) return; if (n.type === 'Identifier') own.add(n.name); else if (n.type === 'ObjectPattern') n.properties.forEach(p => bind(p.value || p.argument)); else if (n.type === 'ArrayPattern') n.elements.forEach(bind); else if (n.type === 'AssignmentPattern') bind(n.left); else if (n.type === 'RestElement') bind(n.argument); }; let boots = 0;
  // a game's own variable called parent or top is not the page's
  full(ast, n => { if (n.type === 'VariableDeclarator') bind(n.id); if (/Function/.test(n.type)) { n.params.forEach(bind); if (n.id) bind(n.id); } if (n.type === 'CatchClause') bind(n.param); });
  const props = new Set(); full(ast, n => { if (n.type === 'MemberExpression' && !n.computed) props.add(n.property); if (n.type === 'Property' && !n.shorthand) props.add(n.key); });
  full(ast, n => {
    if (/^Import|^Export/.test(n.type)) bad.add('import/export');
    if (n.type === 'Identifier' && !props.has(n) && BANNED.has(n.name) && !own.has(n.name)) bad.add(n.name);
    if (n.type === 'CallExpression' && n.callee.name === 'boot') boots++;
  });
  if (bad.size) return `Not available in games: ${[...bad].join(', ')}. Use the kit instead.`;
  if (boots !== 1) return `Call boot(config, setup) exactly once (found ${boots}).`;
  return null;
}
