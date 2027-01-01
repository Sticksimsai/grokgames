// Grok Games Studios game kit. Every game is this file plus one short script that calls boot(config, setup).
// The server puts both in the same <script type="module">, so games never import anything.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const WORLDS = {
  mars:  { top: '#3b1a14', low: '#e39a5f', sun: '#ffd2a0', sunPos: [-.55, .32, -.75], fog: [40, 290], ground: ['#7c3218', '#c8683a', '#e9a066'], amb: 1.1, sunI: 3.2, hill: 9, dust: '#ffc59a' },
  neon:  { top: '#05030f', low: '#3a1145', sun: '#8fa8ff', sunPos: [.4, .7, .3], fog: [30, 230], ground: ['#2a2440', '#2d2746', '#332c50'], amb: 2.2, sunI: 1.3, hill: 0, dust: '#ff4fa3' },
  reef:  { top: '#0d6f94', low: '#04283f', sun: '#a8f6ff', sunPos: [.1, 1, .1], fog: [12, 130], ground: ['#124a55', '#2b7a78', '#d9c48f'], amb: 1.3, sunI: 2.1, hill: 7, dust: '#d5fbff' },
  ice:   { top: '#071a36', low: '#8fc4dd', sun: '#e6f4ff', sunPos: [.6, .25, -.6], fog: [30, 250], ground: ['#7fb0cf', '#d3e8f4', '#ffffff'], amb: 1.15, sunI: 2.3, hill: 11, dust: '#ffffff' },
  orbit: { top: '#000003', low: '#05070f', sun: '#fff3dd', sunPos: [-.6, .35, .5], fog: [400, 2000], ground: null, amb: .35, sunI: 3.4, hill: 0, dust: null },
};
const SIZE = 260;
const col = c => new THREE.Color(c);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => {
  const ix = Math.floor(x), iy = Math.floor(y), f = t => t * t * (3 - 2 * t), u = f(x - ix), v = f(y - iy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const say = (type, data = {}) => { try { parent.postMessage({ ggs: type, ...data }, '*'); } catch {} };
addEventListener('error', e => say('error', { message: String(e.message).slice(0, 300) }));
addEventListener('unhandledrejection', e => say('error', { message: String(e.reason).slice(0, 300) }));

function makeHud() {
  const el = document.createElement('div');
  el.innerHTML = `<style>
  html,body{margin:0;height:100%;background:#000;overflow:hidden;font:600 15px/1.2 "Barlow","DIN Alternate","Bahnschrift",Arial,sans-serif;color:#fff;touch-action:none;user-select:none;-webkit-user-select:none}
  canvas{display:block;position:fixed;inset:0}
  .hud{position:fixed;inset:0;pointer-events:none;text-shadow:0 1px 6px rgba(0,0,0,.55)}
  .obj{position:absolute;left:18px;top:16px;max-width:55%;font-size:clamp(13px,2.4vw,17px)}
  .score{position:absolute;right:18px;top:10px;font-size:clamp(26px,6vw,44px);font-variant-numeric:tabular-nums;text-align:right}
  .score small{display:block;font-size:13px;opacity:.75}
  .hp{position:absolute;left:18px;bottom:18px;width:min(180px,34vw)} .hp i{display:block;height:4px;background:#fff;transition:width .2s} .hp b{display:block;height:4px;background:rgba(255,255,255,.25)}
  .hp span{display:block;margin-bottom:6px;font-size:13px}
  .msg{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;text-align:center;gap:10px;padding:20px;background:linear-gradient(transparent,rgba(0,0,0,.55));pointer-events:auto;cursor:pointer}
  .msg h1{margin:0;font-size:clamp(28px,6vw,56px);line-height:1.05;text-transform:uppercase;font-weight:700}
  .msg p{margin:0;max-width:34ch;font-weight:500} .msg button{margin-top:8px;border:2px solid #fff;background:transparent;color:#fff;font:inherit;font-size:14px;letter-spacing:.09em;text-transform:uppercase;padding:15px 34px;cursor:pointer}
  .msg button:hover,.msg button:focus-visible{background:#fff;color:#000;text-shadow:none}
  .pad{position:absolute;bottom:22px;pointer-events:auto;border:1.5px solid rgba(255,255,255,.5);border-radius:50%;display:none}
  .stick{left:22px;width:116px;height:116px} .stick i{position:absolute;left:36px;top:36px;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.7)}
  .fire{right:24px;width:78px;height:78px} .jump{right:112px;width:58px;height:58px}
  .pad span{position:absolute;inset:0;display:grid;place-items:center;font-size:13px}
  @media(pointer:coarse){.playing .pad{display:block}.hp{bottom:auto;top:64px}}
  .bare .hud{display:none}
  </style><div class="hud"><div class="obj"></div><div class="score"></div><div class="hp" hidden><span>Hull</span><b><i></i></b></div>
  <div class="pad stick"><i></i></div><div class="pad jump"><span>Boost</span></div><div class="pad fire"><span>Fire</span></div><div class="msg"></div></div>`;
  document.body.append(el);
  return el.querySelector('.hud');
}

function makeInput(hud) {
  const keys = new Set(), once = new Set(), touch = { x: 0, y: 0, fire: false, jump: false };
  const map = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD' };
  addEventListener('keydown', e => { const k = map[e.code] || e.code; if (!keys.has(k)) once.add(k); keys.add(k); if (/Arrow|Space/.test(e.code)) e.preventDefault(); });
  addEventListener('keyup', e => keys.delete(map[e.code] || e.code));
  addEventListener('blur', () => keys.clear());
  let mouse = false;
  addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.target.tagName === 'CANVAS') mouse = true; });
  addEventListener('pointerup', () => { mouse = false; });
  const stick = hud.querySelector('.stick'), nub = stick.firstElementChild;
  const move = e => {
    const r = stick.getBoundingClientRect();
    touch.x = clamp((e.clientX - r.left - 58) / 44, -1, 1); touch.y = clamp(-(e.clientY - r.top - 58) / 44, -1, 1);
    nub.style.transform = `translate(${touch.x * 34}px,${-touch.y * 34}px)`;
  };
  stick.onpointerdown = e => { stick.setPointerCapture(e.pointerId); move(e); stick.onpointermove = move; };
  stick.onpointerup = stick.onpointercancel = () => { touch.x = touch.y = 0; nub.style.transform = ''; stick.onpointermove = null; };
  for (const b of ['fire', 'jump']) {
    const p = hud.querySelector('.' + b);
    p.onpointerdown = () => { touch[b] = true; once.add(b === 'fire' ? 'KeyF' : 'Space'); };
    p.onpointerup = p.onpointercancel = p.onpointerleave = () => { touch[b] = false; };
  }
  const k = c => keys.has(c) ? 1 : 0;
  return {
    get x() { return clamp(k('KeyD') - k('KeyA') + touch.x, -1, 1); },
    get y() { return clamp(k('KeyW') - k('KeyS') + touch.y, -1, 1); },
    get fire() { return !!k('KeyF') || mouse || touch.fire; },
    get boost() { return !!k('Space') || !!k('ShiftLeft') || touch.jump; },
    down: c => keys.has(c),
    pressed: c => once.has(c),
    _flush: () => once.clear(),
  };
}

function makeSound() {
  let ac, out, engine;
  const on = () => {
    if (ac) return ac.resume();
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = .25; out.connect(ac.destination); } catch {}
  };
  const tone = (type, f0, f1, len, vol = .5) => {
    if (!ac) return; const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(a).connect(out); o.start(); o.stop(t + len);
  };
  const boom = (len, vol, cut) => {
    if (!ac) return; const n = ac.sampleRate * len, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); f.frequency.value = cut; g.gain.value = vol; s.buffer = b; s.connect(f).connect(g).connect(out); s.start();
  };
  const play = name => ({
    shoot: () => tone('square', 880, 160, .12, .25), hit: () => boom(.18, .7, 1800), boom: () => boom(.9, 1.4, 700),
    pick: () => { tone('sine', 660, 990, .1, .5); setTimeout(() => tone('sine', 990, 1480, .14, .5), 70); },
    gate: () => { tone('triangle', 440, 880, .2, .6); }, jump: () => tone('sine', 220, 520, .2, .4),
    win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone('triangle', f, f, .35, .5), i * 110)),
    lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => tone('sawtooth', f, f * .9, .35, .3), i * 150)),
  }[name] || (() => {}))();
  const motor = v => {
    if (!ac) return;
    if (!engine) { const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; f.frequency.value = 320; g.gain.value = 0; o.connect(f).connect(g).connect(out); o.start(); engine = { o, g }; }
    engine.o.frequency.setTargetAtTime(45 + v * 90, ac.currentTime, .08); engine.g.gain.setTargetAtTime(v > .02 ? .1 + v * .12 : 0, ac.currentTime, .1);
  };
  return { on, play, motor };
}

// ---- models: all face -Z, sit with their base at y = 0 ----
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .55, metalness: .15, flatShading: true, ...o });
const glow = (c, i = 2.2) => new THREE.MeshStandardMaterial({ color: '#000', emissive: c, emissiveIntensity: i });
function part(g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const p = new THREE.Mesh(geo, m); p.position.set(x, y, z); p.rotation.set(rx, ry, rz); p.castShadow = true; g.add(p); return p; }
const box = (a, b, c) => new THREE.BoxGeometry(a, b, c), cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const models = {
  rover(c = '#f2f2ee') {
    const g = new THREE.Group(), dark = mat('#22252a'), w = [];
    part(g, box(1.9, .5, 3), mat(c), 0, 1.05, 0); part(g, box(1.5, .7, 1.2), mat('#15181c', { metalness: .6, roughness: .15 }), 0, 1.6, -.5); part(g, box(1.7, .12, 1.5), mat('#1b2c55', { metalness: .5, roughness: .25 }), 0, 1.75, .9, -.12);
    for (const x of [-1.15, 1.15]) for (const z of [-1.15, 0, 1.15]) w.push(part(g, cyl(.48, .48, .4, 14), dark, x, .48, z, 0, 0, Math.PI / 2));
    part(g, cyl(.04, .04, 1.3), dark, .7, 2.3, .9); part(g, ball(.1), glow('#ff5a3c'), .7, 3, .9); for (const x of [-.6, .6]) part(g, box(.32, .16, .08), glow('#fff2cf', 4), x, 1.1, -1.53);
    g.userData.wheels = w; return g;
  },
  car(c = '#e8ecf5') {
    const g = new THREE.Group(), dark = mat('#101116'), w = [], paint = mat(c, { metalness: .6, roughness: .25 });
    part(g, box(1.9, .42, 4.1), paint, 0, .55, 0); part(g, box(1.55, .1, 1.3), paint, 0, .8, -1.3, .1); const cab = part(g, cyl(.85, 1.25, .55, 4), mat('#0a0d14', { metalness: .9, roughness: .08 }), 0, 1, .25, 0, Math.PI / 4); cab.scale.z = 1.35;
    part(g, box(1.9, .07, .4), paint, 0, 1.15, 1.85); for (const x of [-1, 1]) for (const z of [-1.3, 1.3]) w.push(part(g, cyl(.38, .38, .3, 16), dark, x * .92, .38, z, 0, 0, Math.PI / 2));
    for (const x of [-.65, .65]) part(g, box(.45, .09, .06), glow('#dff1ff', 5), x, .62, -2.06); part(g, box(1.7, .07, .06), glow('#ff2a4d', 5), 0, .68, 2.06); part(g, box(1.6, .03, 3.4), glow('#ff3d9a', 2), 0, .2, 0);
    g.userData.wheels = w; return g;
  },
  ship(c = '#eef0f4') {
    const g = new THREE.Group(), hull = mat(c, { metalness: .5, roughness: .3 }), dark = mat('#1a1d24', { metalness: .7 });
    part(g, new THREE.ConeGeometry(.75, 3.4, 8), hull, 0, 1, -1.3, -Math.PI / 2); part(g, cyl(.75, .6, 2, 8), hull, 0, 1, 1.4, Math.PI / 2); part(g, ball(.5), mat('#0c1b33', { metalness: .9, roughness: .05 }), 0, 1.45, -.5).scale.set(.8, .7, 1.7);
    for (const s of [-1, 1]) { part(g, box(2.2, .1, 1.3), hull, s * 1.5, .95, 1.1, 0, s * .35, s * .08); part(g, cyl(.24, .3, 1.5, 8), dark, s * 2.35, .95, 1.1, Math.PI / 2); part(g, ball(.2), glow('#7cc7ff', 5), s * 2.35, .95, 1.95); }
    part(g, box(.1, 1, .9), hull, 0, 1.9, 1.9, -.4); g.userData.jet = part(g, new THREE.ConeGeometry(.42, 1.8, 8), glow('#8fd0ff', 4), 0, 1, 3.2, Math.PI / 2); return g;
  },
  runner(c = '#f4f4f0') {
    const g = new THREE.Group(), suit = mat(c), dark = mat('#20242b'), l = [];
    part(g, new THREE.CapsuleGeometry(.36, .55, 4, 10), suit, 0, 1.3, 0); part(g, ball(.34, 2), suit, 0, 2.05, 0); part(g, ball(.27, 2), mat('#0b1220', { metalness: 1, roughness: .05 }), 0, 2.07, -.13); part(g, box(.55, .7, .3), dark, 0, 1.4, .36);
    for (const s of [-1, 1]) { const leg = new THREE.Group(); leg.position.set(s * .18, .85, 0); part(leg, new THREE.CapsuleGeometry(.14, .5, 3, 8), suit, 0, -.35, 0); part(leg, box(.24, .16, .4), dark, 0, -.76, -.06); g.add(leg); const arm = new THREE.Group(); arm.position.set(s * .46, 1.62, 0); part(arm, new THREE.CapsuleGeometry(.11, .5, 3, 8), suit, 0, -.32, 0); g.add(arm); l.push(leg, arm); }
    g.userData.limbs = l; return g;
  },
  drone(c = '#ff4a3a') { const g = new THREE.Group(); part(g, new THREE.OctahedronGeometry(.9), mat('#1a1c22', { metalness: .8, roughness: .25 })).scale.y = .6; part(g, ball(.34, 2), glow(c, 5), 0, 0, -.5); part(g, new THREE.TorusGeometry(1.35, .09, 6, 24), glow(c, 2), 0, 0, 0, Math.PI / 2); return g; },
  rock(r = 1.5, c = '#8d4a2c') { const geo = ball(r, 1), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const k = .75 + hash(Math.round(p.getX(i) * 9), Math.round((p.getY(i) * 7 + p.getZ(i) * 13))) * .5; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } geo.computeVertexNormals(); const g = new THREE.Group(); part(g, geo, mat(c, { roughness: .95, metalness: 0 })); return g; },
  gem(c = '#7fe9ff') { const g = new THREE.Group(); part(g, new THREE.OctahedronGeometry(.8), glow(c, 2.6)).scale.y = 1.5; return g; },
  cell(c = '#ffd27a') { const g = new THREE.Group(); part(g, cyl(.5, .5, 1.3, 14), mat('#f4f4f0', { metalness: .5 })); part(g, cyl(.53, .53, .5, 14), glow(c, 3)); part(g, new THREE.TorusGeometry(1.15, .05, 6, 28), glow(c, 2), 0, 0, 0, Math.PI / 2); return g; },
  gate(c = '#ffffff', r = 5) { const g = new THREE.Group(); part(g, new THREE.TorusGeometry(r, .22, 8, 40), glow(c, 3), 0, r * .8, 0); return g; },
  tree(c = '#2f7f5f') { const g = new THREE.Group(); part(g, cyl(.15, .25, 1.6, 6), mat('#4a3424'), 0, .8, 0); for (let i = 0; i < 3; i++) part(g, new THREE.ConeGeometry(1.5 - i * .38, 1.7, 7), mat(c), 0, 2 + i * 1.05, 0); return g; },
  dome() { const g = new THREE.Group(); part(g, new THREE.SphereGeometry(5, 20, 10, 0, 7, 0, Math.PI / 2), mat('#dfe6ea', { metalness: .3 })); part(g, cyl(5.15, 5.3, .8, 24), mat('#33363c'), 0, .4, 0); part(g, cyl(5.18, 5.18, .18, 24), glow('#ffd9a0', 3), 0, 1, 0); part(g, box(2.4, 2.4, 2), mat('#c9d0d4'), 0, 1.2, -5); return g; },
  rocket(h = 26) { const g = new THREE.Group(), s = mat('#dfe2e6', { metalness: .8, roughness: .25 }), d = mat('#1b1d22'); part(g, cyl(1.5, 1.5, h * .8, 24), s, 0, h * .4, 0); part(g, new THREE.ConeGeometry(1.5, h * .2, 24), s, 0, h * .9, 0); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; part(g, box(.2, 4, 2.2), d, Math.cos(a) * 1.9, 2, Math.sin(a) * 1.9, 0, -a + Math.PI / 2, 0); } return g; },
};

function buildWorld(name) {
  const w = WORLDS[name] || WORLDS.mars, root = new THREE.Group(), solids = [], spin = [];
  const heightAt = (x, z) => {
    if (name === 'orbit') return -1e4; if (name === 'neon') return 0;
    const flat = clamp(Math.hypot(x, z) / 40, .12, 1), edge = Math.max(0, Math.hypot(x, z) - SIZE * .8) * .35;
    return ((noise(x * .018 + 9, z * .018 + 4) - .5) * 2.2 + (noise(x * .06, z * .06) - .5) * .55) * w.hill * flat + edge;
  };
  // sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: col(w.top) }, b: { value: col(w.low) }, s: { value: col(w.sun) }, d: { value: new THREE.Vector3(...w.sunPos).normalize() }, k: { value: name === 'ice' ? 1 : 0 }, t: { value: 0 } },
    vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 v;uniform vec3 a,b,s,d;uniform float k,t;void main(){float h=clamp(v.y*1.6+.06,0.,1.);vec3 c=mix(b,a,pow(h,.55));float m=max(dot(normalize(v),d),0.);
      c+=s*(pow(m,900.)*6.+pow(m,24.)*.28+pow(m,5.)*.1);float q=sin(v.x*9.+t*.15+sin(v.z*5.+t*.1)*2.)*.5+.5;c+=k*vec3(.1,.9,.6)*q*smoothstep(.12,.32,v.y)*smoothstep(.75,.3,v.y)*.45;gl_FragColor=vec4(c,1.);}` }));
  sky.renderOrder = -1; root.add(sky);
  const hemi = new THREE.HemisphereLight(col(w.top).lerp(col('#ffffff'), .45), w.ground ? col(w.ground[1]) : col('#223'), w.amb); root.add(hemi);
  const sun = new THREE.DirectionalLight(w.sun, w.sunI); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 220 }); sun.shadow.bias = -.0008; root.add(sun, sun.target);

  if (w.ground) {
    const geo = new THREE.PlaneGeometry(SIZE * 2.4, SIZE * 2.4, 150, 150).rotateX(-Math.PI / 2), p = geo.attributes.position, c = new Float32Array(p.count * 3), [g0, g1, g2] = w.ground.map(col);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = heightAt(x, z); p.setY(i, y); const k = clamp(y / (w.hill || 1) * .5 + .5 + (hash(x, z) - .5) * .12, 0, 1), q = k < .5 ? g0.clone().lerp(g1, k * 2) : g1.clone().lerp(g2, k * 2 - 1); q.toArray(c, i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: name === 'neon' ? .6 : .95, metalness: 0 })); ground.receiveShadow = true; root.add(ground);
  }
  const scatter = (n, make, r = 1, min = 22, solid = true) => { for (let i = 0; i < n; i++) { const a = hash(i, n) * 6.283, d = min + Math.sqrt(hash(n, i * 3)) * (SIZE * .85 - min), x = Math.cos(a) * d, z = Math.sin(a) * d, o = make(i), s = .6 + hash(i * 7, n) * 1.3; o.position.set(x, heightAt(x, z), z); o.rotation.y = a * 5; o.scale.multiplyScalar(s); root.add(o); if (solid) solids.push({ x, z, r: r * s }); } };
  if (name === 'mars') { scatter(70, i => models.rock(1.2 + hash(i, 2) * 2, '#8a4526'), 1.9); const d = models.dome(); d.position.set(-46, heightAt(-46, -60) - .4, -60); root.add(d); solids.push({ x: -46, z: -60, r: 6.4 }); const r = models.rocket(); r.position.set(34, heightAt(34, -78), -78); root.add(r); solids.push({ x: 34, z: -78, r: 3 }); }
  if (name === 'ice') { scatter(46, i => { const g = new THREE.Group(); for (let j = 0; j < 3; j++) part(g, new THREE.ConeGeometry(.7, 4 + hash(i, j) * 5, 5), mat('#a9dcf5', { roughness: .1, metalness: .3, emissive: '#1b5f8f', emissiveIntensity: .4 }), (j - 1) * .9, 1.5, hash(j, i), (hash(i, j) - .5) * .5, 0, (hash(j, i) - .5) * .7); return g; }, 1.8); scatter(50, () => models.tree('#dcecf5'), .6); }
  if (name === 'reef') {
    scatter(130, i => { const g = new THREE.Group(), c = ['#ff6f7d', '#ffb057', '#c77dff', '#ff9fc6'][i % 4]; for (let j = 0; j < 6; j++) part(g, new THREE.CapsuleGeometry(.22, 1.4 + hash(i, j) * 1.6, 3, 7), mat(c, { roughness: .8 }), Math.cos(j) * .6, 1, Math.sin(j) * .6, Math.sin(j) * .45, 0, -Math.cos(j) * .45); return g; }, 1.2, 14);
    scatter(70, i => { const g = new THREE.Group(); for (let j = 0; j < 7; j++) part(g, box(.45, 1.5, .07), mat('#2f8f5b'), Math.sin(j * .9) * .35, .7 + j * 1.35, 0, 0, j * .5, Math.sin(j) * .2); g.userData.sway = i; spin.push(g); return g; }, .5, 22, false);
  }
  let boxes = false;
  if (name === 'neon') {
    boxes = true; const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 16; i++) for (let j = 0; j < 40; j++) if (hash(i, j) > .6) { x.fillStyle = ['#ffcf8a', '#8fd3ff', '#ff7ac0', '#ffe9c9'][Math.floor(hash(j, i) * 4)]; x.globalAlpha = .35 + hash(i + 3, j) * .65; x.fillRect(i * 8 + 2, j * 6.4 + 1.5, 4, 3); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
    const list = []; for (let i = -6; i <= 5; i++) for (let j = -6; j <= 5; j++) list.push([i * 40 + 20, j * 40 + 20, 14 + hash(i, j) ** 2 * 62]);
    const m = new THREE.InstancedMesh(box(1, 1, 1).translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: '#1d1b30', emissive: '#fff', emissiveMap: tex, emissiveIntensity: 1.25, roughness: .4, metalness: .4 }), list.length), trim = new THREE.InstancedMesh(box(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), list.length), o = new THREE.Object3D();
    list.forEach(([a, b, h], i) => { o.position.set(a, 0, b); o.scale.set(23, h, 23); o.updateMatrix(); m.setMatrixAt(i, o.matrix); o.position.y = h; o.scale.set(23.6, .35, 23.6); o.updateMatrix(); trim.setMatrixAt(i, o.matrix); trim.setColorAt(i, col(['#ff2f8e', '#3fb8ff', '#ffb13d'][i % 3]).multiplyScalar(2)); }); root.add(m, trim);
    const kerb = new THREE.InstancedMesh(box(26, .3, 26), new THREE.MeshStandardMaterial({ color: '#4a4468', roughness: .8 }), list.length), edge = new THREE.InstancedMesh(box(26.5, .12, 26.5), new THREE.MeshBasicMaterial({ toneMapped: false }), list.length); list.forEach(([a, b], i) => { o.scale.set(1, 1, 1); o.position.set(a, .1, b); o.updateMatrix(); kerb.setMatrixAt(i, o.matrix); o.position.y = .05; o.updateMatrix(); edge.setMatrixAt(i, o.matrix); edge.setColorAt(i, col(['#ff2f8e', '#3fb8ff', '#ffb13d'][i % 3]).multiplyScalar(1.5)); }); root.add(kerb, edge);
    const line = new THREE.InstancedMesh(box(.22, .03, 3), new THREE.MeshBasicMaterial({ color: '#8a8fa8' }), 13 * 70 * 2); let n = 0; for (let i = -6; i <= 6; i++) for (let j = -35; j < 35; j++) { o.scale.set(1, 1, 1); o.rotation.y = 0; o.position.set(i * 40, .02, j * 7); o.updateMatrix(); line.setMatrixAt(n++, o.matrix); o.rotation.y = Math.PI / 2; o.position.set(j * 7, .02, i * 40); o.updateMatrix(); line.setMatrixAt(n++, o.matrix); } root.add(line);
  }
  if (name === 'orbit') {
    const n = 2600, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) new THREE.Vector3().randomDirection().multiplyScalar(820).toArray(p, i * 3); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3)); root.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#fff', size: 1.7, sizeAttenuation: false, fog: false })));
    const pl = new THREE.Mesh(new THREE.SphereGeometry(210, 64, 40), new THREE.ShaderMaterial({ uniforms: { d: { value: new THREE.Vector3(...w.sunPos).normalize() } }, vertexShader: 'varying vec3 n,p;void main(){n=normalize(position);p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 n,p;uniform vec3 d;float h(vec3 q){return fract(sin(dot(q,vec3(12.9,78.2,37.7)))*43758.5);}float N(vec3 q){vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
      void main(){float q=N(n*3.)*.5+N(n*7.)*.3+N(n*17.)*.2;vec3 c=mix(vec3(.02,.09,.24),vec3(.24,.3,.2),smoothstep(.5,.58,q));float cl=N(n*6.+4.)*.6+N(n*20.)*.4;c=mix(c,vec3(.95),smoothstep(.52,.75,cl));float l=max(dot(n,d),0.);gl_FragColor=vec4(c*(l*1.3+.012)+vec3(.15,.4,.9)*pow(1.-abs(dot(n,vec3(0,0,1))),3.)*l*.6,1.);}` })); pl.position.set(150, -150, -480); root.add(pl);
  }
  let dust = null;
  if (w.dust) { const n = 420, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = rand(-45, 45); p[i * 3 + 1] = rand(0, 26); p[i * 3 + 2] = rand(-45, 45); } const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(p, 3)); dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: w.dust, size: name === 'ice' ? .2 : .12, transparent: true, opacity: .7, depthWrite: false })); dust.frustumCulled = false; root.add(dust); }
  const collide = (p, r = 1.2) => {
    let hit = false;
    if (boxes) { const lx = ((p.x % 40) + 40) % 40 - 20, lz = ((p.z % 40) + 40) % 40 - 20, h = 11.6 + r; if (Math.abs(lx) < h && Math.abs(lz) < h && p.y < 12 && Math.abs(p.x) < 240 && Math.abs(p.z) < 240) { hit = true; if (Math.abs(lx) > Math.abs(lz)) p.x += Math.sign(lx) * (h - Math.abs(lx)); else p.z += Math.sign(lz) * (h - Math.abs(lz)); } }
    for (const s of solids) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + r; if (d < m && d > .001 && p.y - heightAt(s.x, s.z) < s.r * 2) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; hit = true; } }
    const d = Math.hypot(p.x, p.z), lim = name === 'orbit' ? SIZE * 1.5 : name === 'neon' ? 238 : SIZE; if (d > lim) { p.x *= lim / d; p.z *= lim / d; } return hit;
  };
  const tick = (t, dt, at) => {
    sky.position.copy(at); sky.material.uniforms.t.value = t; sun.target.position.copy(at); sun.position.copy(at).addScaledVector(new THREE.Vector3(...w.sunPos).normalize(), 110);
    if (dust) { const p = dust.geometry.attributes.position, vy = name === 'reef' ? 1.1 : name === 'ice' ? -3 : .1, vx = name === 'mars' ? 5 : 1; for (let i = 0; i < p.count; i++) { p.setX(i, ((p.getX(i) + vx * dt + 45) % 90 + 90) % 90 - 45); p.setY(i, ((p.getY(i) + vy * dt) % 26 + 26) % 26); } p.needsUpdate = true; dust.position.set(at.x, Math.max(at.y - 8, 0), at.z); }
    for (const s of spin) s.rotation.z = Math.sin(t * .8 + s.userData.sway) * .09;
  };
  const dispose = () => root.traverse(o => { o.geometry?.dispose(); o.material?.emissiveMap?.dispose?.(); o.material?.dispose?.(); });
  return { name, w, root, heightAt, collide, tick, dispose };
}

function boot(cfg, setup) {
  const hud = makeHud(), input = makeInput(hud), sound = makeSound(), $ = s => hud.querySelector(s);
  const q = location.hash.slice(1).split('-'), auto = q.includes('auto'), bare = q.includes('bare'); if (bare) document.body.classList.add('bare');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .1, 2000), comp = new EffectComposer(renderer), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .5, .6, .92);
  comp.addPass(new RenderPass(scene, camera)); comp.addPass(bloom); comp.addPass(new OutputPass());
  let fw = 0, fh = 0; const fit = () => { const w = innerWidth || 640, h = innerHeight || 360; fw = innerWidth; fh = innerHeight; renderer.setSize(w, h); comp.setSize(w, h); camera.aspect = w / h; camera.fov = w < h ? 76 : 62; camera.updateProjectionMatrix(); }; addEventListener('resize', fit); fit();

  let world, state = 'idle', ticks = [], t = 0, score = 0, hp = 100, chase = null, shake = 0, shots = [], bits = [], owned = new THREE.Group(), follow = new THREE.Vector3();
  const setWorld = n => { if (world) { scene.remove(world.root); world.dispose(); } world = buildWorld(n); scene.add(world.root); scene.fog = new THREE.Fog(world.w.low, ...world.w.fog); bloom.strength = n === 'neon' ? .6 : .38; };
  setWorld(cfg.world || 'mars');

  const g = {
    THREE, scene: owned, camera, input, rand, clamp, models, size: SIZE,
    get t() { return t; }, get world() { return world.name; }, setWorld,
    heightAt: (x, z) => world.heightAt(x, z), collide: (p, r) => world.collide(p, r),
    add: (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); owned.add(o); return o; },
    remove: o => owned.remove(o),
    spot(min = 20, max = SIZE * .7) { for (let i = 0; i < 40; i++) { const a = rand(6.283), d = rand(min, max), p = new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d); if (world.name === 'neon') { if (Math.random() < .5) p.x = Math.round(p.x / 40) * 40; else p.z = Math.round(p.z / 40) * 40; } const c = p.clone(); if (!world.collide(c, 2)) { p.y = world.name === 'orbit' ? rand(-25, 25) : world.heightAt(p.x, p.z); return p; } } return new THREE.Vector3(0, world.name === 'orbit' ? 0 : world.heightAt(0, min), min); },
    tick: fn => ticks.push(fn),
    chase: (o, opt = {}) => { chase = { o, dist: 9, height: 4, look: 1.5, ...opt }; follow.set(0, 0, 0); },
    drive(o, opt = {}) {
      const ud = o.userData, kind = opt.kind || (ud.jet ? 'fly' : ud.limbs ? 'walk' : 'wheels'), max = opt.speed || { fly: 34, walk: 11, wheels: 30 }[kind], turn = opt.turn || { fly: 1.5, walk: 2.8, wheels: 1.9 }[kind];
      const s = ud.drive ||= { v: 0, h: o.rotation.y, vy: 0, pitch: 0, kind, max };
      return ud.step = dt => {
        const boost = input.boost, top = max * (boost && kind !== 'walk' ? 1.6 : 1);
        if (kind === 'fly') {
          s.v += (top * (boost ? 1 : .7) - s.v) * Math.min(1, dt * 1.6); s.h -= input.x * turn * dt; s.pitch += (input.y * .75 - s.pitch) * Math.min(1, dt * 3);
          o.position.x -= Math.sin(s.h) * Math.cos(s.pitch) * s.v * dt; o.position.z -= Math.cos(s.h) * Math.cos(s.pitch) * s.v * dt; o.position.y += Math.sin(s.pitch) * s.v * dt;
          const gy = world.heightAt(o.position.x, o.position.z); if (world.name !== 'orbit') o.position.y = clamp(o.position.y, gy + 1.5, gy + 46); else o.position.y = clamp(o.position.y, -60, 60);
          o.rotation.set(s.pitch, s.h, -input.x * .6 * Math.min(1, s.v / max), 'YXZ'); if (ud.jet) ud.jet.scale.y = .7 + s.v / max + Math.random() * .25;
        } else {
          s.v += (input.y * (input.y < 0 ? top * .45 : top) - s.v) * Math.min(1, dt * (input.y ? 1.8 : 1.3)); const grip = kind === 'walk' ? 1 : clamp(Math.abs(s.v) / 9, 0, 1) * (Math.sign(s.v) || 1); s.h -= input.x * turn * dt * grip;
          o.position.x -= Math.sin(s.h) * s.v * dt; o.position.z -= Math.cos(s.h) * s.v * dt; const gy = world.heightAt(o.position.x, o.position.z), air = o.position.y > gy + .06;
          if (kind === 'walk' && input.pressed('Space') && !air) { s.vy = 11; sound.play('jump'); } s.vy -= 22 * dt; const ny = o.position.y + s.vy * dt; if (ny <= gy) { s.vy = clamp((gy - o.position.y) / Math.max(dt, .008) * .55, 0, 9); o.position.y = gy; } else o.position.y = ny;
          const e = 1.4, fx = Math.sin(s.h), fz = Math.cos(s.h), pitch = Math.atan2(world.heightAt(o.position.x - fx * e, o.position.z - fz * e) - world.heightAt(o.position.x + fx * e, o.position.z + fz * e), e * 2), roll = Math.atan2(world.heightAt(o.position.x + fz * e, o.position.z - fx * e) - world.heightAt(o.position.x - fz * e, o.position.z + fx * e), e * 2);
          s.pitch += (pitch * (kind === 'walk' ? 0 : 1) - s.pitch) * Math.min(1, dt * 9); s.roll = (s.roll || 0) + (roll * (kind === 'walk' ? 0 : 1) - (s.roll || 0)) * Math.min(1, dt * 9); o.rotation.set(s.pitch, s.h, s.roll, 'YXZ');
          ud.wheels?.forEach(w => w.rotateY(-s.v * dt * 2)); ud.limbs?.forEach((l, i) => { l.rotation.x = Math.sin(t * 11 + (i === 0 || i === 3 ? 0 : Math.PI)) * clamp(Math.abs(s.v) / 9, 0, 1) * .85; });
          if (kind === 'wheels' && Math.abs(s.v) > 12 && !air && world.name !== 'neon' && Math.random() < .5) g.burst(o.position, world.w.dust, 1, 2);
        }
        if (world.collide(o.position, kind === 'walk' ? .6 : 1.5)) { if (Math.abs(s.v) > 14) { g.shake(.4); sound.play('hit'); ud.onCrash?.(Math.abs(s.v)); } s.v *= .55; }
        sound.motor(kind === 'walk' ? 0 : clamp(Math.abs(s.v) / (max * 1.6), 0, 1));
      };
    },
    speed: o => Math.abs(o.userData.drive?.v || 0),
    forward: o => new THREE.Vector3(0, 0, -1).applyQuaternion(o.quaternion),
    shoot(o, opt = {}) { const d = opt.dir?.clone().normalize() || g.forward(o), m = new THREE.Mesh(new THREE.CapsuleGeometry(.11, 1.5, 3, 6).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: col(opt.color || '#9fe0ff').multiplyScalar(2.4), toneMapped: false })); m.position.copy(o.position).addScaledVector(d, 3); m.position.y += opt.y ?? 1; m.lookAt(m.position.clone().add(d)); owned.add(m); shots.push({ m, d, v: (opt.speed || 110), life: opt.life || 1.8, team: opt.team || 'player' }); if (opt.team !== 'enemy') sound.play('shoot'); },
    hit(target, r = 1.6, team = 'player') { const p = target.position || target; for (const s of shots) if (s.team === team && s.life > 0 && s.m.position.distanceTo(p) < r) { s.life = 0; return true; } return false; },
    near: (a, b, r) => (a.position || a).distanceTo(b.position || b) < r,
    burst(p, c = '#ffb06a', n = 24, v = 12) { for (let i = 0; i < n && bits.length < 260; i++) { const m = new THREE.Mesh(BIT, new THREE.MeshBasicMaterial({ color: col(c).multiplyScalar(n > 2 ? 1.8 : 1), transparent: true })); m.position.copy(p.position || p); m.position.y += n > 2 ? .6 : .15; owned.add(m); bits.push({ m, v: new THREE.Vector3().randomDirection().multiplyScalar(rand(v * .3, v)), life: rand(.4, 1) }); } },
    shake: (k = .5) => { shake = Math.max(shake, k); }, sound: n => sound.play(n),
    objective: s => { $('.obj').textContent = s; },
    get score() { return score; }, set score(v) { score = v; $('.score').textContent = ''; $('.score').append(String(Math.round(v))); if (cfg.unit) { const s = document.createElement('small'); s.textContent = cfg.unit; $('.score').append(s); } },
    get health() { return hp; }, set health(v) { if (v < hp) { shake = Math.max(shake, .5); } hp = clamp(v, 0, 100); $('.hp').hidden = false; $('.hp i').style.width = hp + '%'; if (hp <= 0 && state === 'playing') g.lose('Hull gone.'); },
    win: m => end('win', m), lose: m => end('lose', m), get playing() { return state === 'playing'; },
  };
  const BIT = new THREE.TetrahedronGeometry(.2);
  const overlay = (h, p, b) => { const m = $('.msg'); m.hidden = false; m.style.display = ''; m.innerHTML = '<h1></h1><p></p><button></button>'; m.children[0].textContent = h; m.children[1].textContent = p; m.children[2].textContent = b; m.onclick = () => { sound.on(); play(); }; };
  function end(kind, m) { if (state !== 'playing') return; state = 'over'; sound.motor(0); sound.play(kind); hud.classList.remove('playing'); say('over', { result: kind, score }); overlay(kind === 'win' ? 'You made it' : 'Game over', `${m || ''} ${score ? `Score ${Math.round(score)}.` : ''}`.trim(), 'Go again'); }
  function reset() { ticks = []; shots = []; bits = []; scene.remove(owned); owned.clear(); scene.add(owned); score = 0; hp = 100; chase = null; $('.score').textContent = ''; $('.obj').textContent = ''; $('.hp').hidden = true; $('.hp i').style.width = '100%'; if (world.name !== (cfg.world || 'mars') && !cfg.keepWorld) setWorld(cfg.world || 'mars'); setup(g); }
  function play() { reset(); state = 'playing'; hud.classList.add('playing'); $('.msg').style.display = 'none'; say('start'); window.focus(); }
  addEventListener('keydown', e => { if (state !== 'playing' && (e.code === 'Enter')) { sound.on(); play(); } });
  addEventListener('pointerdown', () => sound.on(), { once: true });

  reset(); if (auto) play(); else overlay(cfg.title || 'Ready', cfg.hint || 'WASD or arrows to move. Space to boost. F or click to fire.', 'Play');
  let last = performance.now(), visible = true, frames = 0; const at = new THREE.Vector3(), eye = new THREE.Vector3();
  addEventListener('message', e => { const d = e.data || {}; if (d.ggs === 'pause') visible = !d.value; if (d.ggs === 'shot') say('shot', { data: renderer.domElement.toDataURL('image/jpeg', .82) }); if (d.ggs === 'set' && cfg.onSet) cfg.onSet(d, g, play); });
  renderer.setAnimationLoop(now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now; if (!visible || document.hidden) return; if (innerWidth !== fw || innerHeight !== fh) fit(); t += dt;
    if (state === 'playing') for (const f of ticks) { f(dt, t); if (state !== 'playing') break; }
    for (const s of shots) { s.life -= dt; s.m.position.addScaledVector(s.d, s.v * dt); if (s.life <= 0 || s.m.position.y < world.heightAt(s.m.position.x, s.m.position.z)) { s.life = 0; owned.remove(s.m); } } shots = shots.filter(s => s.life > 0);
    for (const b of bits) { b.life -= dt; b.m.position.addScaledVector(b.v, dt); b.v.multiplyScalar(1 - dt * 2); b.m.rotation.x += dt * 9; b.m.material.opacity = clamp(b.life * 2, 0, 1); if (b.life <= 0) { owned.remove(b.m); b.m.material.dispose(); } } bits = bits.filter(b => b.life > 0);
    if (chase) {
      at.copy(chase.o.position); at.y += chase.look; const h = state === 'playing' ? chase.o.rotation.y : chase.o.rotation.y + .7 + t * .12; eye.set(at.x + Math.sin(h) * chase.dist, at.y + chase.height, at.z + Math.cos(h) * chase.dist);
      eye.y = Math.max(eye.y, world.heightAt(eye.x, eye.z) + 1.4); if (follow.lengthSq() === 0) follow.copy(eye); follow.lerp(eye, 1 - Math.exp(-dt * (state === 'playing' ? 7 : 2))); camera.position.copy(follow); if (shake > 0) { camera.position.add(new THREE.Vector3().randomDirection().multiplyScalar(shake * .5)); shake = Math.max(0, shake - dt * 1.6); } camera.lookAt(at);
    } else at.copy(camera.position);
    world.tick(t, dt, at); comp.render(); input._flush(); if (++frames === 3) say('ready');
  });
}
