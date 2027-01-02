// Grok Games Studios game kit. Every game is this file plus one short script that calls boot(config, setup).
// The server puts both in the same <script type="module">, so games never import anything.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

const WORLDS = {
  mars:  { top: '#4a2418', low: '#dd9058', sun: '#ffd9ae', sunPos: [-.62, .3, -.72], fog: [50, 340], ground: ['#7a3419', '#b55c31', '#d98a55'], amb: 1.1, sunI: 4.2, env: .55, hill: 9, dust: '#ffc59a' },
  neon:  { top: '#06050f', low: '#2b1038', sun: '#8fa8ff', sunPos: [.4, .7, .3], fog: [35, 260], ground: ['#1b1b24', '#1b1b24', '#1b1b24'], amb: 1.3, sunI: .5, env: 1.3, hill: 0, dust: '#ff4fa3' },
  reef:  { top: '#1186a8', low: '#063247', sun: '#b8f8ff', sunPos: [.15, 1, .2], fog: [10, 105], ground: ['#1d4f52', '#4f7768', '#a3936a'], amb: 1.6, sunI: 2.4, env: .8, hill: 7, dust: '#d5fbff' },
  ice:   { top: '#050f26', low: '#5f93b5', sun: '#ffe3c4', sunPos: [.7, .2, -.5], fog: [40, 330], ground: ['#9dbfd6', '#dbe8f1', '#ffffff'], amb: 1.1, sunI: 2.9, env: .7, hill: 11, dust: '#ffffff' },
  meadow: { top: '#2a78d4', low: '#a8d6f2', sun: '#ffe9bf', sunPos: [-.55, .5, -.62], fog: [90, 760], ground: ['#3a6f2c', '#568c34', '#78a544'], amb: 1.05, sunI: 4.1, env: .7, hill: 8, dust: '#fff6c8' },
  orbit: { top: '#000002', low: '#010206', sun: '#fff3e0', sunPos: [-.6, .35, .5], fog: [400, 2000], ground: null, amb: .5, sunI: 4.4, env: 1.2, hill: 0, dust: null },
};
const SIZE = 260, LOW = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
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
  .net{position:absolute;left:50%;top:14px;transform:translateX(-50%);font-size:13px;padding:5px 12px;border:1.5px solid rgba(255,255,255,.55);background:rgba(0,0,0,.35);white-space:nowrap}
  .vs{position:absolute;left:50%;top:46px;transform:translateX(-50%);width:min(780px,88vw);display:flex;gap:14px;align-items:flex-end}.vs div{flex:1}.vs span{display:block;font-size:clamp(13px,2.2vw,17px);margin-bottom:5px}.vs div:last-child span{text-align:right}.vs b{display:block;height:14px;border:2px solid #fff;background:rgba(0,0,0,.45)}.vs i{display:block;height:100%;width:100%;background:#fff;transition:width .15s}.vs div:first-child i{margin-left:auto}.vs em{font-style:normal;font-size:18px;line-height:18px}
  .bare .hud{display:none}
  </style><div class="hud"><div class="obj"></div><div class="net" hidden></div><div class="score"></div><div class="hp" hidden><span>Hull</span><b><i></i></b></div>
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
  const k = c => keys.has(c) || bot?.keys.has(c) ? 1 : 0; let bot = null;
  return {
    // a game can play itself: for clips and for testing. bot = { x, y, fire, keys }
    get bot() { return bot; }, set bot(v) { bot = v; if (bot) bot.keys ||= new Set(); },
    get x() { return clamp(k('KeyD') - k('KeyA') + touch.x + (bot?.x || 0), -1, 1); },
    get y() { return clamp(k('KeyW') - k('KeyS') + touch.y + (bot?.y || 0), -1, 1); },
    get fire() { return !!k('KeyF') || mouse || touch.fire || !!bot?.fire; },
    get boost() { return !!k('Space') || !!k('ShiftLeft') || touch.jump; },
    down: c => !!k(c),
    pressed: c => once.has(c) || !!bot?.tap?.has(c),
    _flush: () => { once.clear(); bot?.tap?.clear(); },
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
  // ---- a written score: a tiny step sequencer, sixteen steps to the bar ----
  const SC = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], pentatonic: [0, 3, 5, 7, 10] }; let mu = null, want = null, hiss = null;
  const stop = () => { if (!mu) return; clearInterval(mu.id); const b = mu.bus; b.gain.setTargetAtTime(0, ac.currentTime, .15); setTimeout(() => b.disconnect(), 900); mu = null; };
  const music = m => { want = m && typeof m === 'object' ? m : null; if (!ac) return; stop(); if (!want) return; m = want;
    const sc = SC[m.scale] || SC.minor, L = sc.length, f = (d, up) => 440 * 2 ** ((m.root + up + sc[((d % L) + L) % L] + 12 * Math.floor(d / L) - 69) / 12), step = 60 / m.bpm / 4, bus = ac.createGain(), lp = ac.createBiquadFilter(); bus.gain.value = 0; bus.gain.setTargetAtTime(.55, ac.currentTime, .4); lp.frequency.value = m.tone === 'dark' ? 1500 : m.tone === 'bright' ? 6500 : 3200; bus.connect(lp).connect(out);
    const note = (type, fr, t, len, vol) => { const o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.value = fr; a.gain.setValueAtTime(.0001, t); a.gain.linearRampToValueAtTime(vol, t + .012); a.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(a).connect(bus); o.start(t); o.stop(t + len + .03); };
    if (!hiss) { hiss = ac.createBuffer(1, ac.sampleRate * .3, ac.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const noise = (t, len, vol, hp) => { const n = ac.createBufferSource(), fl = ac.createBiquadFilter(), a = ac.createGain(); n.buffer = hiss; fl.type = 'highpass'; fl.frequency.value = hp; a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(.001, t + len); n.connect(fl).connect(a).connect(bus); n.start(t); n.stop(t + len + .02); };
    const lead = m.tone === 'bright' ? 'square' : m.tone === 'dark' ? 'sawtooth' : 'triangle', on = (row, i) => typeof row === 'string' && row[i % 16] === 'x', deg = (row, i) => Array.isArray(row) && Number.isInteger(row[i % row.length]) ? row[i % row.length] : null;
    const me = mu = { bus, n: 0, next: ac.currentTime + .1 }; me.id = setInterval(() => { if (mu !== me) return; if (me.next < ac.currentTime - .5) me.next = ac.currentTime + .05; while (me.next < ac.currentTime + .18) { const i = me.n, t = me.next;
      if (on(m.kick, i)) { const o = ac.createOscillator(), a = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .16); a.gain.setValueAtTime(.9, t); a.gain.exponentialRampToValueAtTime(.001, t + .22); o.connect(a).connect(bus); o.start(t); o.stop(t + .24); }
      if (on(m.snare, i)) noise(t, .16, .4, 1400); if (on(m.hat, i)) noise(t, .045, .16, 7000);
      const b = deg(m.bass, i); if (b !== null) note('sawtooth', f(b, 0), t, step * 1.7, .26); const l = deg(m.lead, i); if (l !== null) note(lead, f(l, 24), t, step * 2.4, lead === 'triangle' ? .2 : .085);
      if (i % 8 === 0) { const c = deg(m.pad, i / 8 | 0); if (c !== null) [0, 2, 4].forEach(k => note('sine', f(c + k, 12), t, step * 8.4, .07)); }
      me.n++; me.next += step; } }, 40); };
  const on2 = () => { const r = on(); if (ac && want && !mu) music(want); return r; };
  return { on: on2, play, motor, music };
}

// ---- materials: smooth, lit by the sky, with detail drawn in the shader so nothing needs to download ----
const NOISE = `float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return n3(p)*.52+n3(p*2.03)*.26+n3(p*4.1)*.14+n3(p*8.3)*.08;}`;
const clock = { value: 0 };
// H is a GLSL height expression of vW, used for both bumps and shading. C edits diffuseColor, E adds light. All in world space, for things that stand still.
function detail(m, { H = '0.', bump = 1, C = '', E = '', R = '' }) {
  m.onBeforeCompile = s => {
    s.uniforms.uT = clock;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', `#include <project_vertex>
      vec4 wp=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      wp=instanceMatrix*wp;
      #endif
      vW=(modelMatrix*wp).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform float uT;${NOISE}\nfloat Hf(vec3 vW){return ${H};}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat dist=length(vViewPosition);float near=1.-smoothstep(18.,130.,dist);float H=Hf(vW);${C}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${R}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {float e=.02+dist*.0016,k=${bump.toFixed(3)}*near;if(k>.001){vec3 gw=vec3(Hf(vW+vec3(e,0.,0.)),Hf(vW+vec3(0.,e,0.)),Hf(vW+vec3(0.,0.,e)))-H;vec3 gv=(viewMatrix*vec4(gw/e,0.)).xyz;gv-=normal*dot(gv,normal);normal=normalize(normal-gv*k);}}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${RIM}${E}`);
  };
  m.customProgramCacheKey = () => H + bump + C + E + R; return m;
}
const RIM = '{float rf=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);totalEmissiveRadiance+=diffuseColor.rgb*rf*.2;}';
const mat = (c, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: .5, metalness: .1, ...o }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${RIM}`); }; m.customProgramCacheKey = () => 'rim'; return m; };
const metal = (c = '#8d9299', r = .32) => mat(c, { metalness: .9, roughness: r }), rubber = () => mat('#17181a', { roughness: .92 }), glass = (c = '#0a1018') => mat(c, { metalness: .95, roughness: .06, envMapIntensity: 1.6 });
const glow = (c, i = 2.2) => new THREE.MeshStandardMaterial({ color: '#000', emissive: c, emissiveIntensity: i });
function part(g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const p = new THREE.Mesh(geo, m); p.position.set(x, y, z); p.rotation.set(rx, ry, rz); p.castShadow = p.receiveShadow = true; g.add(p); return p; }
const box = (a, b, c) => new THREE.BoxGeometry(a, b, c), rbox = (a, b, c, r = .08) => new RoundedBoxGeometry(a, b, c, 3, Math.min(r, a / 2.01, b / 2.01, c / 2.01)), cyl = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, d = 4) => new THREE.IcosahedronGeometry(r, d);
const soft = (() => { let t; return () => { if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); t = new THREE.CanvasTexture(c); return t; }; })();
const extrude = (pts, depth, bevel) => { const s = new THREE.Shape(); pts.forEach(([x, y, cx, cy], i) => i ? (cx === undefined ? s.lineTo(x, y) : s.quadraticCurveTo(cx, cy, x, y)) : s.moveTo(x, y)); const e = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 10 }); e.translate(0, 0, -depth / 2); return e; };
const lathe = (pts, n = 32) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
const flame = (c, r, h) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 20, 1, true).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ color: col(c).multiplyScalar(2.6), transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); return m; };
const beam = (c, r, h, o = .1) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 24, 1, true).translate(0, -h / 2, 0).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: col(c) }, o: { value: o }, h: { value: h } }, vertexShader: 'varying float d;uniform float h;void main(){d=-position.z/h;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float d;uniform vec3 c;uniform float o;void main(){gl_FragColor=vec4(c,o*pow(1.-clamp(d,0.,1.),2.));}' })); return m; };
const rocky = (r, c, seed = 0, d = 4) => { const geo = ball(r, d), p = geo.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const f = (a, k) => noise((v.x + v.z * .7) * a + seed * 7 + 20, (v.y - v.z * .6) * a + seed * 3 + 20) * k, e = .62 + f(1.5, .55) + f(3.4, .26) + f(8, .09); v.multiplyScalar(r * e); p.setXYZ(i, v.x, v.y, v.z); } geo.computeVertexNormals(); return geo; };
const rockMat = c => detail(mat(c, { roughness: .95, metalness: 0 }), { H: 'fbm(vW*1.7)+.35*abs(n3(vW*vec3(.9,3.4,.9))-.5)', bump: .55, C: 'diffuseColor.rgb*=.55+H*.85;' });

const LEAF = new Map(), BARK = new Map(), BLOB = [];
const leafMat = c => { let m = LEAF.get(c); if (!m) LEAF.set(c, m = detail(mat(c, { roughness: .9, metalness: 0 }), { H: 'fbm(vW*2.4)', bump: .4, C: 'diffuseColor.rgb*=.6+H*.8;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.3,1.22,.7),smoothstep(.5,.8,n3(vW*.7+2.)));', E: 'totalEmissiveRadiance+=diffuseColor.rgb*.1*clamp(normal.y*.5+.5,0.,1.);' })); return m; };
const barkMat = (c = '#5a4030') => { let m = BARK.get(c); if (!m) BARK.set(c, m = detail(mat(c, { roughness: 1, metalness: 0 }), { H: 'fbm(vW*vec3(5.,1.2,5.))', bump: .6, C: 'diffuseColor.rgb*=.6+H*.7;' })); return m; };
const blob = i => BLOB[i % 8] ||= rocky(1, '', (i % 8) + 11, 3);
// ---- models: all face -Z, sit with their base at y = 0 ----
function wheel(r, w, hub) { const g = part(new THREE.Group(), cyl(r, r, w, 30), rubber()); part(g, cyl(r * .62, r * .62, w * 1.04, 20), hub || metal()); part(g, cyl(r * .2, r * .2, w * 1.16, 12), metal('#50545a')); return g; }
const models = {
  rover(c = '#f2f2ee') {
    const g = new THREE.Group(), body = mat(c, { roughness: .42, metalness: .15 }), dark = mat('#25282d', { roughness: .6, metalness: .5 }), w = [];
    part(g, rbox(1.55, .34, 3.1, .1), dark, 0, .92, 0); part(g, rbox(1.86, .44, 2.9, .14), body, 0, 1.24, 0); part(g, rbox(1.9, .07, 2.3, .03), mat('#e2622f', { roughness: .5 }), 0, 1.1, 0);
    part(g, rbox(1.56, .78, 1.3, .22), glass(), 0, 1.74, -.55); for (const x of [-.74, .74]) for (const z of [-1.1, 0]) part(g, rbox(.07, .8, .07, .03), body, x, 1.75, z); part(g, rbox(1.66, .1, 1.45, .05), body, 0, 2.16, -.52);
    const deck = part(g, rbox(1.72, .06, 1.25, .02), mat('#101d44', { metalness: .7, roughness: .22 }), 0, 1.86, .86, -.14); for (let i = -2; i <= 2; i++) part(deck, box(.012, .012, 1.22), metal('#9db0d8'), i * .33, .036, 0); for (let i = -1; i <= 1; i++) part(deck, box(1.68, .012, .012), metal('#9db0d8'), 0, .036, i * .38);
    for (const x of [-1, 1]) { part(g, rbox(.1, .12, 2.3, .04), metal('#6a6f76'), x * .95, .78, 0); for (const z of [-1.16, 0, 1.16]) { part(g, cyl(.045, .045, .42, 10), metal(), x * .98, .68, z, 0, 0, .5 * x); const k = wheel(.48, .4); k.position.set(x * 1.2, .48, z); k.rotation.z = Math.PI / 2; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; part(k, box(.07, .42, .05), rubber(), Math.cos(a) * .49, 0, Math.sin(a) * .49, 0, -a, 0); } g.add(k); w.push(k); } }
    part(g, cyl(.025, .035, 1.25, 8), metal(), .72, 2.75, .2); part(g, ball(.075), glow('#ff5a3c', 4), .72, 3.4, .2); part(g, lathe([[0, 0], [.16, .02], [.32, .1], [.4, .2]]), body, -.5, 2.34, .1, -.5, 0, .3).material.side = THREE.DoubleSide; part(g, rbox(.5, .3, .42, .05), dark, -.5, 1.62, 1.3);
    for (const x of [-.62, .62]) { part(g, cyl(.15, .17, .12, 20), dark, x, 1.28, -1.47, Math.PI / 2); part(g, cyl(.12, .12, .13, 20), glow('#fff2cf', 5), x, 1.28, -1.48, Math.PI / 2); part(g, box(.3, .07, .04), glow('#ff3b2a', 2.5), x, 1.3, 1.46); } part(g, rbox(1.1, .07, .1, .03), glow('#fff2cf', 3), 0, 2.24, -1.18);
    g.userData.wheels = w; return g;
  },
  car(c = '#dfe5ee') {
    const g = new THREE.Group(), paint = mat(c, { metalness: .75, roughness: .2, envMapIntensity: 1.5 }), dark = mat('#0c0d11', { roughness: .45, metalness: .5 }), w = [], turn = Math.PI / 2;
    part(g, extrude([[-2.1, .3], [-2.16, .82], [-1.5, .96], [-.3, .9], [.9, .74, .4, .86], [2.05, .42, 1.7, .62], [2.1, .28], [1.7, .2], [-1.8, .2]], 1.5, .17), paint, 0, 0, 0, 0, turn);
    part(g, extrude([[-1.45, .92], [-.62, 1.24, -1.1, 1.18], [.05, 1.24, -.2, 1.27], [1.05, .78]], 1.02, .12), glass('#06080d'), 0, 0, 0, 0, turn); part(g, rbox(1.04, .035, .9, .015), paint, 0, 1.36, .28);
    part(g, rbox(1.96, .1, 3.5, .04), dark, 0, .22, 0); part(g, rbox(1.84, .05, .42, .02), dark, 0, 1.2, 1.98, -.06); for (const x of [-.7, .7]) part(g, rbox(.05, .28, .24, .02), dark, x, 1.05, 1.96); part(g, rbox(1.9, .07, .4, .03), dark, 0, .2, -2.1);
    for (const x of [-1, 1]) { part(g, rbox(.06, .2, 1.3, .03), dark, x * .93, .55, .2); part(g, rbox(.2, .12, .22, .05), paint, x * 1.02, .98, -.55); for (const z of [-1.32, 1.32]) { const k = wheel(.39, .3, metal('#3a3d43', .25)); k.position.set(x * .9, .39, z); k.rotation.z = turn; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; part(k, box(.28, .33, .055), metal('#cfd3da', .2), Math.cos(a) * .13, 0, Math.sin(a) * .13, 0, -a, 0); } g.add(k); w.push(k); } }
    part(g, rbox(1.5, .035, .05, .015), glow('#eaf4ff', 6), 0, .6, -2.2); for (const x of [-.68, .68]) part(g, rbox(.36, .07, .08, .02), glow('#eaf4ff', 7), x, .52, -2.24); part(g, rbox(1.72, .05, .05, .02), glow('#ff2038', 7), 0, .78, 2.33); part(g, box(1.5, .02, 3), glow('#ff3d9a', 2.4), 0, .15, 0);
    g.userData.wheels = w; return g;
  },
  ship(c = '#e8ebf0') {
    const g = new THREE.Group(), hull = mat(c, { metalness: .35, roughness: .34 }), dark = metal('#2b2f37', .4), red = mat('#d8432b', { roughness: .45 }), b = new THREE.Group(); b.position.y = 1; g.add(b);
    part(b, lathe([[.02, 3.3], [.12, 3.05], [.3, 2.3], [.46, 1.2], [.58, 0], [.6, -1.2], [.5, -2], [.4, -2.15]]), hull, 0, 0, 0, -Math.PI / 2).scale.set(1.15, 1, .82); part(b, lathe([[.475, .1], [.47, 1.15], [.44, 1.3]]), red, 0, 0, 0, -Math.PI / 2).scale.set(1.17, 1, .86);
    part(b, ball(.42, 5), glass('#0b1626'), 0, .32, -.75).scale.set(.72, .62, 1.9); part(b, rbox(.16, .2, 2, .06), hull, 0, .46, .9);
    for (const s of [-1, 1]) {
      const wing = part(b, extrude([[0, 0], [2.3, 1.35], [2.3, 1.95], [.1, 1.75]], .05, .035), hull, s * .42, -.05, .15, Math.PI / 2, 0, 0); wing.scale.x = s; wing.rotation.y = s * -.07; const tip = part(b, extrude([[1.75, 1.03], [2.3, 1.35], [2.3, 1.95], [1.75, 1.9]], .062, .036), red, s * .42, -.05, .15, Math.PI / 2, 0, 0); tip.scale.x = s; tip.rotation.y = s * -.07;
      const n = part(b, lathe([[.2, 1.1], [.27, .95], [.31, .2], [.3, -.7], [.23, -1.05], [.16, -1.05]]), dark, s * 1.28, -.12, 1.15, -Math.PI / 2); part(n, cyl(.19, .12, .3, 24), metal('#111', .6), 0, .98, 0); const j = flame('#6fb6ff', .17, 1.5); j.position.y = -1.02; j.rotation.x = Math.PI; n.add(j); part(n, cyl(.16, .16, .06, 24), glow('#a9d8ff', 6), 0, -1.06, 0); part(b, cyl(.035, .035, 1.5, 10), dark, s * 2.68, -.13, .95, Math.PI / 2);
      part(b, extrude([[0, 0], [.95, .78], [1.3, .78], [1.15, 0]], .04, .025), hull, s * .4, .3, 1.1, 0, -Math.PI / 2, s * -.42);
    }
    part(b, cyl(.34, .42, .3, 28), dark, 0, 0, 2.2, Math.PI / 2); part(b, cyl(.3, .3, .05, 28), glow('#bfe2ff', 7), 0, 0, 2.34, Math.PI / 2); const jet = flame('#7fc0ff', .32, 2.3); jet.rotation.x = Math.PI / 2; jet.position.z = 2.34; b.add(jet); g.userData.jet = jet; return g;
  },
  sub(c = '#ffc72e') {
    const g = new THREE.Group(), hull = mat(c, { roughness: .38, metalness: .1 }), dark = metal('#33383f', .45), b = new THREE.Group(); b.position.y = 1.1; g.add(b);
    part(b, new THREE.CapsuleGeometry(.85, 1.9, 10, 32), hull, 0, 0, .2, Math.PI / 2); part(b, ball(.8, 6), glass('#0c2733'), 0, .03, -.95).scale.set(.98, .98, .95); part(b, new THREE.TorusGeometry(.82, .07, 12, 40), dark, 0, 0, -.72); for (const z of [.2, 1.1]) part(b, new THREE.TorusGeometry(.86, .035, 10, 40), dark, 0, 0, z);
    part(b, rbox(.7, .5, 1, .18), hull, 0, .95, .35); part(b, cyl(.05, .05, .7, 10), dark, .1, 1.45, .3); part(b, cyl(.2, .2, .1, 20), dark, 0, 1.22, .55); for (const s of [-1, 1]) { part(b, rbox(.9, .07, .55, .03), hull, s * 1.05, 0, 1.25, 0, 0, s * .1); part(b, new THREE.CapsuleGeometry(.17, 1.5, 6, 16), dark, s * .78, -.8, .1, Math.PI / 2); const th = part(b, cyl(.26, .26, .34, 24), dark, s * 1.5, .02, 1.25, Math.PI / 2); part(th, cyl(.19, .19, .36, 20), glow('#6fe9ff', 1.4)); for (const y of [.2, .95]) part(b, ball(.13, 3), glow('#f4fbff', 6), s * .48, -y * .55 - .1, -1.45 + y * .2); const l = beam('#cfefff', 2, 11, .07); l.position.set(s * .5, -.35, -1.5); l.rotation.set(-.12, s * -.07, 0); b.add(l); }
    part(b, rbox(.07, 1, .6, .03), hull, 0, .55, 1.75); const j = part(b, new THREE.TorusGeometry(.42, .05, 10, 28), dark, 0, 0, 2.05); for (let i = 0; i < 4; i++) part(j, rbox(.1, .4, .03, .01), metal('#c9b26a'), Math.cos(i * 1.571) * .2, Math.sin(i * 1.571) * .2, 0, .3, 0, i * 1.571 - 1.571); g.userData.jet = j; return g;
  },
  // A chunky stylised person: big head, readable face, outfit colors and a hat of your choice. Walks like the runner.
  hero(o = {}) {
    const q = typeof o === 'string' ? { top: o } : o || {}, pick = (v, d) => isHex(v) ? v : d, skin = pick(q.skin, '#f2c49b'), top = pick(q.top, '#e2553d'), legs = pick(q.legs, '#2f3a55'), hair = pick(q.hair, '#3b2a1e'), hat = String(q.hat || 'none');
    const g = new THREE.Group(), l = [], cloth = c => mat(c, { roughness: .82, metalness: 0 }), sk = mat(skin, { roughness: .62, metalness: 0 }), dark = mat('#26221f', { roughness: .7 }), gold = metal('#e0b85a', .3);
    part(g, new THREE.CapsuleGeometry(.34, .34, 8, 22), cloth(top), 0, 1.02, 0).scale.set(1.08, 1, .84); part(g, cyl(.365, .38, .11, 22), dark, 0, .76, 0).scale.set(1.05, 1, .82); part(g, rbox(.13, .1, .05, .02), gold, 0, .76, -.315); part(g, cyl(.16, .2, .12, 14), sk, 0, 1.38, 0);
    if (q.pack) { part(g, rbox(.5, .56, .24, .09), cloth(pick(q.pack, '#6b4a32')), 0, 1.06, .36); for (const x of [-.2, .2]) part(g, rbox(.07, .5, .5, .03), dark, x, 1.12, .06); }
    const head = new THREE.Group(); head.position.y = 1.78; g.add(head); part(head, ball(.43, 5), sk).scale.set(1, .93, .96);
    for (const x of [-.15, .15]) { part(head, ball(.075, 3), mat('#17171b', { roughness: .15 }), x, .02, -.375).scale.set(1, 1.3, .55); part(head, ball(.02, 2), mat('#ffffff', { roughness: .3, emissive: '#ffffff', emissiveIntensity: .35 }), x + .022, .06, -.418); part(head, rbox(.13, .03, .03, .012), cloth(hair), x, .17, -.39, 0, 0, x * .5); }
    part(head, ball(.05, 3), sk, 0, -.07, -.415); for (const x of [-.415, .415]) part(head, ball(.09, 3), sk, x, -.02, .01).scale.set(.55, 1, 1); part(head, new THREE.TorusGeometry(.085, .017, 6, 16, Math.PI), mat('#7a3b2e', { roughness: .6 }), 0, -.16, -.385, 0, 0, Math.PI);
    const locks = () => { part(head, new THREE.SphereGeometry(.455, 26, 14, 0, 7, 0, Math.PI * .5), cloth(hair), 0, .03, .04); part(head, new THREE.SphereGeometry(.46, 20, 10, -Math.PI * .02, Math.PI * 1.04, Math.PI * .28, Math.PI * .45), cloth(hair), 0, .02, .05); };
    if (hat === 'cap') { for (const x of [-.4, .4]) part(head, ball(.1, 3), cloth(hair), x, -.02, .12).scale.set(.5, 1.5, 1.2); part(head, new THREE.SphereGeometry(.47, 26, 12, 0, 7, 0, Math.PI * .52), cloth(pick(q.hatColor, top)), 0, .05, .03); part(head, ball(.05, 2), cloth(pick(q.hatColor, top)), 0, .53, .03); part(head, rbox(.5, .04, .34, .018), cloth(pick(q.hatColor, top)), 0, .17, -.5, .12); }
    else if (hat === 'helmet') { part(head, new THREE.SphereGeometry(.48, 28, 14, 0, 7, 0, Math.PI * .56), metal(pick(q.hatColor, '#aeb4bd'), .35), 0, .04, .02); part(head, rbox(.1, .5, .08, .03), metal(pick(q.hatColor, '#aeb4bd'), .35), 0, .02, -.45); part(head, rbox(.06, .3, .5, .03), cloth('#c2342f'), 0, .58, .06); }
    else if (hat === 'crown') { locks(); part(head, cyl(.3, .32, .16, 20, 1, true), gold, 0, .42, 0); for (let i = 0; i < 6; i++) part(head, new THREE.ConeGeometry(.06, .16, 6), gold, Math.cos(i * 1.047) * .3, .56, Math.sin(i * 1.047) * .3); part(head, ball(.05, 2), glow('#ff4a6a', 2), 0, .44, -.31); }
    else if (hat === 'hood') { const hm = cloth(pick(q.hatColor, top)); hm.side = THREE.DoubleSide; part(head, new THREE.SphereGeometry(.5, 28, 16, Math.PI * 1.8, Math.PI * 1.4, 0, Math.PI * .74), hm, 0, .02, .05); part(head, new THREE.SphereGeometry(.46, 20, 8, Math.PI * 1.25, Math.PI * .5, Math.PI * .2, Math.PI * .16), cloth(hair), 0, .03, .0); part(head, new THREE.ConeGeometry(.16, .4, 12), cloth(pick(q.hatColor, top)), 0, .38, .34, -1.1); }
    else if (hat === 'ears') { locks(); for (const x of [-.27, .27]) { part(head, new THREE.ConeGeometry(.13, .3, 10), cloth(hair), x, .47, 0, 0, 0, -x * .8); part(head, new THREE.ConeGeometry(.07, .18, 8), cloth('#f5b3b8'), x, .45, -.05, 0, 0, -x * .8); } }
    else if (hat === 'straw') { locks(); part(head, cyl(.75, .78, .035, 28), cloth('#e0c27a'), 0, .3, 0); part(head, new THREE.SphereGeometry(.4, 22, 10, 0, 7, 0, Math.PI * .45), cloth('#e0c27a'), 0, .3, 0); part(head, cyl(.405, .405, .07, 22, 1, true), cloth(top), 0, .34, 0); }
    else locks();
    for (const s of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(s * .17, .7, 0); part(leg, new THREE.CapsuleGeometry(.145, .2, 6, 16), cloth(legs), 0, -.16, 0); part(leg, rbox(.25, .2, .42, .08), dark, 0, -.5, -.06); g.add(leg);
      const arm = new THREE.Group(); arm.position.set(s * .47, 1.26, 0); arm.rotation.z = s * .2; part(arm, ball(.14, 4), cloth(top)); part(arm, new THREE.CapsuleGeometry(.105, .24, 6, 16), cloth(top), 0, -.2, 0); part(arm, ball(.12, 4), sk, 0, -.46, 0); g.add(arm); l.push(leg, arm);
    }
    g.userData.limbs = l; return g;
  },
  pickup(c = '#c8402f') {
    const g = new THREE.Group(), paint = mat(c, { metalness: .6, roughness: .28, envMapIntensity: 1.3 }), dark = mat('#141518', { roughness: .6, metalness: .3 }), chrome = metal('#c9cdd3', .18), w = [], turn = Math.PI / 2;
    part(g, extrude([[-2.5, .62], [-2.5, 1.32], [-.5, 1.32], [-.42, 1.5], [1.25, 1.46, .5, 1.52], [2.45, 1.2, 2.1, 1.38], [2.5, .62]], 1.84, .12), paint, 0, 0, 0, 0, turn);
    part(g, extrude([[-.38, 1.5], [-.2, 2.16, -.34, 2.1], [1.02, 2.16, .5, 2.2], [1.5, 1.5]], 1.56, .1), glass('#0a0f16'), 0, 0, 0, 0, turn); part(g, rbox(1.62, .07, 1.3, .03), paint, 0, 2.25, -.42);
    part(g, rbox(1.66, .55, 1.86, .05), dark, 0, 1.38, 1.5); part(g, rbox(2, .12, 5, .04), dark, 0, .6, 0); for (const x of [-1, 1]) part(g, rbox(.1, .16, 2.1, .04), chrome, x * 1.04, .55, -.1);
    part(g, rbox(2.06, .22, .2, .06), chrome, 0, .72, -2.62); part(g, rbox(2.06, .2, .18, .06), chrome, 0, .72, 2.6); part(g, rbox(1.3, .42, .08, .03), dark, 0, 1.02, -2.56); for (let i = 0; i < 5; i++) part(g, rbox(1.24, .03, .04, .01), chrome, 0, .88 + i * .07, -2.61);
    for (const x of [-.78, .78]) { part(g, rbox(.34, .2, .08, .04), glow('#fff2d6', 6), x, 1.04, -2.58); part(g, rbox(.24, .3, .06, .03), glow('#ff2a2a', 5), x * 1.08, 1.05, 2.56); part(g, rbox(.16, .12, .22, .04), dark, x * 1.3, 1.62, -.5); }
    for (let i = 0; i < 4; i++) part(g, rbox(.22, .12, .16, .04), glow('#fff2d6', 5), -.54 + i * .36, 2.38, -.7); part(g, rbox(1.5, .05, .05, .02), dark, 0, 2.3, -.7);
    for (const x of [-1, 1]) for (const z of [-1.62, 1.62]) { const k = wheel(.62, .46, metal('#2c2e33', .4)); k.position.set(x * .98, .62, z); k.rotation.z = turn; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; part(k, box(.34, .5, .07), chrome, Math.cos(a) * .2, 0, Math.sin(a) * .2, 0, -a, 0); } g.add(k); w.push(k); part(g, new THREE.TorusGeometry(.7, .09, 8, 20, Math.PI), dark, x * .98, .66, z, 0, turn, 0); }
    g.userData.wheels = w; return g;
  },
  kart(c = '#ffcc2e') {
    const g = new THREE.Group(), paint = mat(c, { metalness: .4, roughness: .3 }), dark = mat('#17181b', { roughness: .6, metalness: .3 }), chrome = metal('#c9cdd3', .2), w = [], turn = Math.PI / 2;
    part(g, rbox(1.1, .12, 2.5, .05), dark, 0, .3, 0); part(g, extrude([[-1.25, .3], [-1.3, .55], [-.55, .62, -.9, .68], [.1, .42], [1.2, .36], [1.25, .3]], .78, .08), paint, 0, 0, 0, 0, turn); part(g, rbox(1.5, .1, .34, .05), paint, 0, .4, -1.32); for (const x of [-.72, .72]) part(g, rbox(.34, .16, 1.1, .07), paint, x, .42, .1);
    part(g, rbox(.62, .12, .6, .06), dark, 0, .52, .5); part(g, rbox(.62, .66, .14, .06), paint, 0, .86, .84, -.16); part(g, rbox(.5, .34, .5, .08), chrome, 0, .62, 1.18); part(g, cyl(.07, .07, .5, 10), chrome, .34, .7, 1.42, turn); part(g, cyl(.03, .03, .62, 8), chrome, 0, .72, -.22, -.9); part(g, new THREE.TorusGeometry(.2, .035, 8, 22), dark, 0, .98, -.02, -.9);
    part(g, rbox(1.6, .08, .1, .03), chrome, 0, .34, 1.48); part(g, rbox(.5, .04, .06, .02), glow('#fff2d6', 5), 0, .5, -1.5);
    for (const x of [-1, 1]) for (const z of [-.98, 1]) { const r = z > 0 ? .34 : .28, k = wheel(r, z > 0 ? .4 : .3, metal(c, .3)); k.position.set(x * (z > 0 ? .86 : .8), r, z); k.rotation.z = turn; g.add(k); w.push(k); }
    g.userData.wheels = w; return g;
  },
  buggy(c = '#3f8fd6') {
    const g = new THREE.Group(), paint = mat(c, { metalness: .5, roughness: .32 }), dark = mat('#141518', { roughness: .65, metalness: .3 }), tube = metal('#d6d9de', .25), w = [], turn = Math.PI / 2, bar = (x1, y1, z1, x2, y2, z2) => { const a = new THREE.Vector3(x1, y1, z1), b = new THREE.Vector3(x2, y2, z2), m = part(g, cyl(.055, .055, a.distanceTo(b), 10), tube); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); return m; };
    part(g, extrude([[-1.7, .7], [-1.8, 1.02], [-.9, 1.16, -1.4, 1.2], [.3, 1], [1.7, .98], [1.78, .7]], 1.3, .1), paint, 0, 0, 0, 0, turn); part(g, rbox(1.5, .14, 3.6, .05), dark, 0, .66, 0); part(g, rbox(1.2, .5, .6, .1), dark, 0, 1.1, 1.5);
    for (const x of [-.66, .66]) { bar(x, 1, -.7, x, 2, -.1); bar(x, 2, -.1, x, 2, 1); bar(x, 2, 1, x, 1, 1.7); bar(x, 1, .3, x, 2, 1); } bar(-.66, 2, -.1, .66, 2, -.1); bar(-.66, 2, 1, .66, 2, 1); bar(-.66, 2, -.1, .66, 2, 1);
    for (const x of [-.34, .34]) { part(g, rbox(.5, .14, .5, .06), dark, x, 1, .45); part(g, rbox(.5, .62, .14, .06), dark, x, 1.34, .72, -.14); } part(g, new THREE.TorusGeometry(.19, .035, 8, 22), dark, -.34, 1.42, -.18, -.8);
    for (let i = 0; i < 4; i++) part(g, rbox(.24, .14, .14, .04), glow('#fff2d6', 6), -.54 + i * .36, 2.12, -.12); for (const x of [-.5, .5]) { part(g, ball(.14, 3), glow('#fff2d6', 5), x, 1, -1.78).scale.set(1, 1, .5); part(g, rbox(.2, .12, .06, .03), glow('#ff2a2a', 5), x, 1.1, 1.82); }
    for (const x of [-1, 1]) for (const z of [-1.35, 1.4]) { const k = wheel(.7, .5, metal('#2c2e33', .4)); k.position.set(x * 1.12, .7, z); k.rotation.z = turn; g.add(k); w.push(k); bar(x * .6, .8, z, x * .98, .7, z); }
    g.userData.wheels = w; return g;
  },
  runner(c = '#f4f4f0') {
    const g = new THREE.Group(), suit = detail(mat(c, { roughness: .78, metalness: 0 }), {}), dark = mat('#2a2e35', { roughness: .6, metalness: .3 }), l = [];
    part(g, new THREE.CapsuleGeometry(.3, .42, 8, 20), suit, 0, 1.34, 0).scale.set(1.12, 1, .86); part(g, rbox(.42, .26, .16, .05), dark, 0, 1.42, -.26); part(g, box(.07, .05, .02), glow('#5cff9d', 3), -.1, 1.45, -.345); part(g, box(.07, .05, .02), glow('#ff5a3c', 3), .08, 1.45, -.345); part(g, new THREE.TorusGeometry(.21, .05, 10, 28), dark, 0, 1.76, 0, Math.PI / 2); part(g, new THREE.TorusGeometry(.31, .035, 10, 28), dark, 0, 1.06, 0, Math.PI / 2);
    part(g, ball(.3, 5), mat(c, { roughness: .35 }), 0, 2, 0); part(g, ball(.26, 5), glass('#1a0f06'), 0, 2.01, -.085).scale.set(.98, .82, 1); part(g, rbox(.06, .1, .2, .02), dark, .31, 2, 0); part(g, box(.03, .05, .05), glow('#dff1ff', 6), .31, 2.05, -.13);
    part(g, rbox(.54, .74, .28, .08), mat('#d9dcde', { roughness: .5 }), 0, 1.45, .36); for (const x of [-.14, .14]) part(g, new THREE.CapsuleGeometry(.1, .4, 6, 14), dark, x, 1.45, .53); part(g, box(.3, .05, .02), glow('#ff8a3c', 3), 0, 1.76, .51);
    for (const s of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(s * .17, .95, 0); part(leg, new THREE.CapsuleGeometry(.135, .25, 6, 16), suit, 0, -.18, 0); const shin = new THREE.Group(); shin.position.y = -.4; shin.rotation.x = -.28; leg.add(shin); part(shin, new THREE.TorusGeometry(.12, .03, 8, 20), dark, 0, 0, 0, Math.PI / 2); part(shin, new THREE.CapsuleGeometry(.115, .24, 6, 16), suit, 0, -.2, 0); part(shin, rbox(.22, .17, .4, .06), dark, 0, -.44, -.06); g.add(leg);
      const arm = new THREE.Group(); arm.position.set(s * .42, 1.62, 0); arm.rotation.z = s * .14; part(arm, ball(.15, 4), suit); part(arm, new THREE.CapsuleGeometry(.1, .22, 6, 16), suit, 0, -.2, 0); const fore = new THREE.Group(); fore.position.y = -.38; fore.rotation.x = .9; arm.add(fore); part(fore, new THREE.TorusGeometry(.09, .025, 8, 18), dark, 0, 0, 0, Math.PI / 2); part(fore, new THREE.CapsuleGeometry(.09, .2, 6, 16), suit, 0, -.17, 0); part(fore, ball(.11, 3), dark, 0, -.36, 0); g.add(arm); l.push(leg, arm);
    }
    g.userData.limbs = l; return g;
  },
  drone(c = '#ff4a3a') { const g = new THREE.Group(), d = metal('#23262c', .35); part(g, ball(.62, 5), d).scale.set(1, .72, 1.1); part(g, new THREE.TorusGeometry(.33, .07, 12, 32), metal('#60656d'), 0, 0, -.56); part(g, ball(.27, 4), glow(c, 6), 0, 0, -.52); part(g, rbox(1.25, .09, .5, .04), d, 0, .22, .1); for (const s of [-1, 1]) { const r = new THREE.Group(); r.position.set(s * 1.12, .1, .05); part(r, new THREE.TorusGeometry(.46, .06, 12, 36), d, 0, 0, 0, Math.PI / 2); part(r, new THREE.TorusGeometry(.41, .018, 8, 36), glow(c, 3), 0, .05, 0, Math.PI / 2); part(r, rbox(.8, .02, .07, .01), d); part(r, rbox(.07, .02, .8, .01), d); g.add(r); part(g, cyl(.05, .05, .8, 8), d, s * .35, -.42, -.25, Math.PI / 2); } return g; },
  rock(r = 1.5, c = '#8d4a2c') { const g = new THREE.Group(); part(g, rocky(r, c, Math.floor(Math.random() * 40)), rockMat(c)); return g; },
  gem(c = '#7fe9ff') { const g = new THREE.Group(); part(g, new THREE.OctahedronGeometry(.8), mat(c, { emissive: c, emissiveIntensity: 1.3, roughness: .08, metalness: .3, flatShading: true })).scale.y = 1.5; return g; },
  cell(c = '#ffd27a') { const g = new THREE.Group(); part(g, cyl(.5, .5, 1.3, 32), mat('#eef0f1', { metalness: .5, roughness: .3 })); for (const y of [-.62, .62]) part(g, cyl(.56, .56, .14, 32), metal('#4a4f57')); part(g, cyl(.52, .52, .55, 32), glow(c, 3)); part(g, new THREE.TorusGeometry(1.1, .03, 8, 48), glow(c, 2.5), 0, 0, 0, Math.PI / 2); return g; },
  gate(c = '#ffffff', r = 5) { const g = new THREE.Group(), y = r * .8; part(g, new THREE.TorusGeometry(r, .09, 12, 90), glow(c, 5), 0, y, 0); part(g, new THREE.TorusGeometry(r + .3, .2, 12, 90), metal('#2a2d33', .3), 0, y, 0); for (let i = 0; i < 8; i++) { const a = i * .785 + .39; part(g, rbox(.7, .9, .6, .08), metal('#3b4048', .35), Math.cos(a) * (r + .35), y + Math.sin(a) * (r + .35), 0, 0, 0, a); } return g; },
  oak(c = '#4f9a3f') { const g = new THREE.Group(), lm = leafMat(c), bark = barkMat(); part(g, cyl(.24, .46, 3.4, 10), bark, 0, 1.7, 0); part(g, cyl(.1, .2, 1.7, 8), bark, .55, 3.2, 0, 0, 0, -.75); part(g, cyl(.09, .17, 1.4, 8), bark, -.45, 3.4, .2, .3, 0, .7);
    [[0, 4.9, 0, 2.15], [1.45, 4.3, .4, 1.5], [-1.3, 4.4, -.3, 1.6], [.2, 5.9, -.6, 1.35], [-.4, 4.2, 1.3, 1.3], [.6, 4, -1.3, 1.25]].forEach(([x, y, z, r], i) => part(g, blob(i), lm, x, y, z).scale.set(r, r * .86, r)); return g; },
  bush(c = '#4a8f3a') { const g = new THREE.Group(), lm = leafMat(c); [[0, .55, 0, .85], [.7, .45, .2, .6], [-.6, .42, -.25, .62], [.1, .4, .7, .5]].forEach(([x, y, z, r], i) => part(g, blob(i + 2), lm, x, y, z).scale.set(r, r * .8, r)); return g; },
  palm(c = '#3f9a4a') { const g = new THREE.Group(), bark = barkMat('#8a6a48'), lm = leafMat(c); for (let i = 0; i < 7; i++) part(g, cyl(.2 - i * .012, .24 - i * .012, .95, 9), bark, Math.sin(i * .22) * .5 * i / 3, .45 + i * .88, 0, 0, 0, -Math.cos(i * .22) * .16 * (i > 0));
    const top = [Math.sin(1.32) * 1, 6.3, 0], fr = new THREE.ConeGeometry(.55, 3.6, 5, 4).scale(1, 1, .14).translate(0, 1.8, 0), fp = fr.attributes.position; for (let j = 0; j < fp.count; j++) { const k = fp.getY(j) / 3.6; fp.setZ(j, fp.getZ(j) - k * k * 1.5); } fr.computeVertexNormals();
    for (let i = 0; i < 8; i++) { const f = part(g, fr, lm, top[0], top[1], top[2], 0, 0, 0); f.rotation.set(1.05 + (i % 2) * .25, i * .785, 0, 'YXZ'); } for (let i = 0; i < 3; i++) part(g, ball(.2, 2), mat('#6a4a2a', { roughness: .8 }), top[0] + Math.cos(i * 2.1) * .3, 6.05, Math.sin(i * 2.1) * .3); return g; },
  mushroom(c = '#d8432f') { const g = new THREE.Group(); part(g, lathe([[.32, 0], [.24, .5], [.2, 1.1], [.26, 1.3], [0, 1.32]], 18), mat('#efe6d2', { roughness: .8 }), 0, 0, 0); part(g, new THREE.SphereGeometry(1, 28, 14, 0, 7, 0, Math.PI / 2).scale(1, .62, 1), detail(mat(c, { roughness: .45 }), { C: 'float sp=smoothstep(.62,.7,n3(vW*3.1+7.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.98,.95,.88),sp);' }), 0, 1.2, 0); part(g, cyl(.96, .96, .06, 28), mat('#e8dcc4', { roughness: .9 }), 0, 1.2, 0); return g; },
  house(c = '#f1e6cf', roof = '#c2503a') { const g = new THREE.Group(), wall = detail(mat(c, { roughness: .9, metalness: 0 }), { H: 'fbm(vW*1.4)', bump: .25, C: 'diffuseColor.rgb*=.86+H*.24;' }), rf = detail(mat(roof, { roughness: .8, metalness: 0 }), { C: 'diffuseColor.rgb*=.78+.22*step(.12,fract(vW.y*2.2+n3(vW*3.)*.15));' }), wood = barkMat('#6b4a32');
    part(g, rbox(5.2, 3, 4.2, .12), wall, 0, 1.5, 0); part(g, extrude([[-3, 0], [3, 0], [0, 2.3]], 4.8, .08), rf, 0, 3, 0); part(g, rbox(.8, 1.9, .5, .05), wall, 1.5, 4.1, -.6); part(g, rbox(1, 1.9, .14, .06), wood, 0, .95, -2.12); part(g, ball(.07, 1), metal('#d8b46a', .3), .32, .95, -2.22);
    for (const x of [-1.7, 1.7]) { part(g, rbox(1.1, 1, .1, .05), glow('#ffe2a8', 1.1), x, 1.8, -2.1); part(g, rbox(1.28, .12, .2, .03), wood, x, 1.24, -2.14); part(g, rbox(.08, 1, .14, .02), wood, x, 1.8, -2.14); } part(g, rbox(5.5, .3, 4.5, .08), rockMat('#8a8378'), 0, .12, 0); return g; },
  windmill() { const g = new THREE.Group(), wall = detail(mat('#efe4cc', { roughness: .9, metalness: 0 }), { H: 'fbm(vW*1.2)', bump: .3, C: 'diffuseColor.rgb*=.84+H*.26;' }), wood = barkMat('#6b4a32'); part(g, cyl(1.7, 2.7, 9, 10), wall, 0, 4.5, 0); part(g, new THREE.ConeGeometry(2.1, 2.2, 10), detail(mat('#9a4a34', { roughness: .8 }), { C: 'diffuseColor.rgb*=.8+.2*step(.15,fract(vW.y*2.4));' }), 0, 10.1, 0); part(g, rbox(1, 1.8, .2, .06), wood, 0, .9, -2.62); part(g, rbox(.8, .8, .12, .05), glow('#ffe2a8', 1), 0, 5.2, -2.02);
    const hub = new THREE.Group(); hub.position.set(0, 8.6, -2.25); g.add(hub); part(hub, cyl(.28, .28, 1, 12), wood, 0, 0, .3, Math.PI / 2, 0, 0); for (let i = 0; i < 4; i++) { const b = new THREE.Group(); b.rotation.z = i * Math.PI / 2; hub.add(b); part(b, rbox(.16, 6, .12, .04), wood, 0, 3, 0); part(b, rbox(1.25, 4.4, .05, .02), mat('#f3ead6', { roughness: .95, side: THREE.DoubleSide }), .7, 3.6, 0); for (let j = 0; j < 5; j++) part(b, rbox(1.3, .07, .09, .02), wood, .7, 1.6 + j, 0); } g.userData.spin = hub; return g; },
  lantern(c = '#ffd27a') { const g = new THREE.Group(), iron = metal('#2a2c30', .5); part(g, cyl(.07, .1, 2.6, 8), iron, 0, 1.3, 0); part(g, rbox(.5, .08, .08, .02), iron, .2, 2.55, 0); part(g, rbox(.34, .46, .34, .04), glow(c, 3.2), .42, 2.25, 0); part(g, new THREE.ConeGeometry(.3, .2, 4), iron, .42, 2.58, 0, 0, Math.PI / 4, 0); part(g, cyl(.24, .3, .12, 8), iron, 0, .06, 0); return g; },
  tree(c = '#2f6f55') { const g = new THREE.Group(), snow = /^#[c-f]/i.test(c); part(g, cyl(.1, .2, 1.6, 10), mat('#3d2c1f', { roughness: 1 }), 0, .8, 0); for (let i = 0; i < 5; i++) { const r = 1.45 - i * .26, geo = new THREE.ConeGeometry(r, 1.25, 18, 1), p = geo.attributes.position; for (let j = 0; j < p.count; j++) if (p.getY(j) < 0) { const k = .8 + hash(j, i) * .35; p.setX(j, p.getX(j) * k); p.setZ(j, p.getZ(j) * k); } geo.computeVertexNormals(); part(g, geo, mat(snow ? '#2f4d4a' : c, { roughness: .95 }), 0, 1.5 + i * .74, 0); if (snow) part(g, geo.clone().scale(.93, .96, .93), mat('#e9f1f7', { roughness: .9 }), 0, 1.585 + i * .74, 0); } return g; },
  dome() { const g = new THREE.Group(), m = mat('#dfe3e5', { metalness: .2, roughness: .5 }); part(g, new THREE.SphereGeometry(5, 40, 20, 0, 7, 0, Math.PI / 2), m); for (let i = 0; i < 8; i++) part(g, new THREE.TorusGeometry(5.03, .07, 8, 40, Math.PI), metal('#8f969d'), 0, 0, 0, 0, i * .3927, 0); part(g, cyl(5.15, 5.3, .8, 48), mat('#3a3e44'), 0, .4, 0); part(g, cyl(5.18, 5.18, .12, 48), glow('#ffd9a0', 4), 0, 1, 0); part(g, rbox(2.4, 2.4, 2.4, .3), m, 0, 1.2, -5); part(g, rbox(1.3, 1.7, .1, .05), glow('#ffe2b8', 1.6), 0, 1, -6.2); return g; },
  rocket(h = 26) { const g = new THREE.Group(), s = detail(mat('#cfd3d8', { metalness: .92, roughness: .27 }), { C: 'diffuseColor.rgb*=.86+.14*step(.03,fract(vW.y*.55));' }), d = mat('#16181c', { roughness: .6 }); part(g, lathe([[1.5, 0], [1.5, h * .78], [1.46, h * .82], [1.28, h * .88], [.9, h * .94], [.4, h * .985], [0, h]], 48), s, 0, 1, 0); part(g, lathe([[1.53, h * .55], [1.53, h * .78], [1.49, h * .82], [1.3, h * .88], [.92, h * .94], [.42, h * .985], [.02, h * 1.001]], 32), d, 0, 1, 0).geometry.scale(1, 1, 1); for (const a of [.7, -.7 + Math.PI]) part(g, extrude([[0, 0], [1.6, 0], [1.6, 1.6], [0, 4.2]], .1, .05), d, Math.cos(a) * 1.4, 1.6, Math.sin(a) * 1.4, 0, -a, 0); for (const a of [.7, Math.PI + .7]) part(g, extrude([[0, 0], [1, .5], [1, 2], [0, 2.8]], .1, .05), d, Math.cos(a) * 1.35, h * .8, Math.sin(a) * 1.35, 0, -a, 0); for (let i = 0; i < 5; i++) part(g, cyl(.22, .42, .9, 20), metal('#3a3d42'), Math.cos(i * 1.257) * .8, .6, Math.sin(i * 1.257) * .8); return g; },
};

// A world is a preset name, or an object that starts from a preset ({ like }) and changes its sky, light, ground and scenery.
const isHex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c), hex = (c, d) => isHex(c) ? c : d, num = (n, d, lo, hi) => typeof n === 'number' && Number.isFinite(n) ? clamp(n, lo, hi) : d;
function worldSpec(v) {
  if (!v || typeof v !== 'object') return { name: WORLDS[v] ? v : 'mars', w: WORLDS[v] || WORLDS.mars, own: null, back: v === 'reef' ? null : WORLDS[v] ? v : 'mars' };
  const name = WORLDS[v.like] ? v.like : 'mars', b = WORLDS[name], sky = Array.isArray(v.sky) ? v.sky : [], gr = Array.isArray(v.ground) ? v.ground : [], w = { ...b };
  w.top = hex(sky[0], b.top); w.low = hex(sky[1], b.low); w.sun = hex(v.sun, b.sun); w.sunI = num(v.sunPower, b.sunI, 0, 6); w.amb = num(v.ambient, b.amb, .2, 3);
  if (typeof v.sunHeight === 'number' || typeof v.sunTurn === 'number') { const el = num(v.sunHeight, .3, .03, 1) * 1.45, az = num(v.sunTurn, 220, -720, 720) * Math.PI / 180; w.sunPos = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)]; }
  if (typeof v.fog === 'number') { const f = num(v.fog, 300, 40, 2000); w.fog = [f * .14, f]; }
  if (b.ground) { w.ground = [hex(gr[0], b.ground[0]), hex(gr[1], b.ground[1]), hex(gr[2], b.ground[2])]; if (name !== 'neon') w.hill = num(v.hills, b.hill, 0, 22); }
  if (v.dust === null || v.dust === false) w.dust = null; else if (b.dust) w.dust = hex(v.dust, b.dust);
  const props = Array.isArray(v.props) ? v.props.filter(q => q && typeof q === 'object').slice(0, 8).map(q => ({ kind: String(q.kind), count: Math.round(num(q.count, 24, 1, 90)), color: isHex(q.color) ? q.color : null, size: num(q.size, 1, .3, 4) })) : null;
  return { name, w, back: v.backdrop === false ? null : BACKS.includes(v.backdrop) ? v.backdrop : name === 'reef' ? null : name, own: { props, litter: v.litter !== false, glow: num(v.glow, 1, 0, 2), stars: !!v.stars, water: v.water && typeof v.water === 'object' ? { level: num(v.water.level, 0, -30, 30), color: hex(v.water.color, '#1c6f8c') } : null, signs: Array.isArray(v.signs) ? v.signs.filter(isHex).slice(0, 5) : [] } };
}
function starField(n = 3200) { const p = new Float32Array(n * 3), c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { new THREE.Vector3().randomDirection().multiplyScalar(820).toArray(p, i * 3); const b = .25 + Math.random() ** 5 * 1.6, k = Math.random(); c.set([b * (k > .8 ? 1.1 : .9), b * .95, b * (k < .3 ? 1.25 : .95)], i * 3); } const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3)); sg.setAttribute('color', new THREE.BufferAttribute(c, 3)); return new THREE.Points(sg, new THREE.PointsMaterial({ vertexColors: true, size: 2.1, map: soft(), transparent: true, depthWrite: false, sizeAttenuation: false, fog: false })); }
// the art kit: detailed models the site hosts. A built-in model that has one is drawn first as usual, then swapped for the detailed one when it has arrived,
// at the same size and heading, so every game that uses the built-in name gets the better model without a line of its code changing.
const ART = { rover: { file: 'kit-rover', turn: Math.PI, grow: 1.12 } }, artFiles = {}; let artOn = true;
function dress(o, kind) {
  const a = ART[kind]; if (!a || !artOn || typeof document === 'undefined') return;
  (artFiles[kind] ||= new Promise((ok, no) => { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); l.load(`${BACK_AT}${a.file}.glb`, ok, undefined, no); })).then(gl => {
    const was = new THREE.Box3(), inv = new THREE.Matrix4().copy(o.matrixWorld).invert(); o.updateWorldMatrix(true, true); inv.copy(o.matrixWorld).invert(); o.traverse(n => { if (n.isMesh && n.geometry) { n.geometry.computeBoundingBox(); was.union(n.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, n.matrixWorld))); } });
    const body = cloneRig(gl.scene), bb = new THREE.Box3().setFromObject(body), sz = bb.getSize(new THREE.Vector3()), ws = was.getSize(new THREE.Vector3()), k = Math.max(ws.x, ws.z) / (Math.max(sz.x, sz.z) || 1) * a.grow, wrap = new THREE.Group();
    body.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); wrap.add(body); wrap.scale.setScalar(k); wrap.rotation.y = a.turn; wrap.position.set((was.min.x + was.max.x) / 2, was.min.y, (was.min.z + was.max.z) / 2);
    body.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; if (n.material) n.material.envMapIntensity = 1.1; } });
    o.children.forEach(c => { c.visible = false; }); wrap.userData.art = true; o.add(wrap); o.userData.art = kind;
  }).catch(() => {});
}
for (const k of Object.keys(models)) { const make = models[k]; models[k] = (...a) => { const o = make(...a); o.userData.model = k; dress(o, k); return o; }; }
// painted horizons: a wide picture wrapped round the far distance, behind everything the game builds. One per preset; a custom world keeps its preset's or names another.
const BACKS = ['mars', 'neon', 'reef', 'ice', 'orbit', 'meadow'], BACK_AT = typeof self !== 'undefined' && typeof self.__ggs?.assets === 'string' ? self.__ggs.assets : '/assets/';
function backdrop(name, w) {
  const u = { m: { value: null }, k: { value: 0 }, f: { value: col(w.low) }, top: { value: { mars: .5, neon: .6, reef: .5, ice: .72, meadow: .48 }[name] ?? .5 }, hz: { value: { mars: .3, neon: .12, reef: .7, ice: .28, meadow: .16 }[name] ?? .25 } }, space = name === 'orbit';
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(840, 840, space ? 1500 : 680, 72, 1, true), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: u, blending: space ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;uniform sampler2D m;uniform vec3 f;uniform float k,top,hz;void main(){vec4 c=texture2D(m,vec2(u.x*2.,u.y));float a=${space ? 'smoothstep(.0,.25,u.y)*(1.-smoothstep(.75,1.,u.y))' : 'smoothstep(.0,.07,u.y)*(1.-smoothstep(top,.98,u.y))'};c.rgb=mix(c.rgb,f,${space ? '0.' : 'hz+.3*(1.-smoothstep(.0,.3,u.y))'});gl_FragColor=vec4(c.rgb*${space ? 'a*k*.8' : '1.'},${space ? '1.' : 'a*k'});}` }));
  ring.renderOrder = -1; ring.frustumCulled = false; if (!space) ring.position.y = name === 'reef' ? 205 : 322;
  new THREE.ImageLoader().setCrossOrigin('anonymous').load(`${BACK_AT}backdrop-${name}.jpg`, im => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; u.m.value = t; u.k.value = 1; }, undefined, () => { ring.visible = false; });
  return ring;
}
function buildWorld(spec) {
  const { name, w, own, back } = worldSpec(spec), root = new THREE.Group(), solids = [], anim = [];
  const ridge = (x, z) => 1 - Math.abs(noise(x, z) * 2 - 1);
  const heightAt = (x, z) => {
    if (name === 'orbit') return -1e4; if (name === 'neon') return 0;
    const d = Math.hypot(x, z), flat = clamp(d / 40, .12, 1), far = Math.max(0, d - SIZE * .8);
    return ((noise(x * .018 + 9, z * .018 + 4) - .5) * 2.1 + (noise(x * .06, z * .06) - .5) * .5 + (name === 'mars' ? (ridge(x * .021 + 3, z * .013) ** 2 - .4) * .5 : 0)) * w.hill * flat + far * (name === 'ice' ? .12 + ridge(x * .012, z * .012) ** 2 * .55 + ridge(x * .05, z * .05) * .12 : .1 + noise(x * .02, z * .02) * .28);
  };
  const sunDir = new THREE.Vector3(...w.sunPos).normalize();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, defines: { [name.toUpperCase()]: 1 },
    uniforms: { a: { value: col(w.top) }, b: { value: col(w.low) }, s: { value: col(w.sun) }, d: { value: sunDir }, gw: { value: own ? own.glow : 1 }, uT: clock },
    vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 v;uniform vec3 a,b,s,d;uniform float uT,gw;${NOISE}
      void main(){vec3 n=normalize(v);float h=clamp(n.y*1.5+.05,0.,1.),m=max(dot(n,d),0.);vec3 c=mix(b,a,pow(h,.55));
      #if defined(MARS)||defined(ICE)
      vec2 q=n.xz/(n.y+.16);float cl=fbm(vec3(q*.9+uT*.006,uT*.008));cl=smoothstep(.45,.85,cl)*smoothstep(.02,.3,n.y);c=mix(c,mix(b,s,.35),cl*.4);
      #endif
      #ifdef MEADOW
      {vec2 q=n.xz/(n.y+.1);float f1=fbm(vec3(q*.55+uT*.004,uT*.006)),f2=fbm(vec3(q*.55+d.xz*.16+uT*.004,uT*.006));float cl=smoothstep(.56,.68,f1)*smoothstep(.0,.22,n.y);vec3 lit=mix(vec3(.72,.8,.92),vec3(1.,.98,.94),smoothstep(-.12,.12,f1-f2)+.35);c=mix(c,lit*mix(vec3(1.),s*.5+b*.6,clamp(1.-min(b.b,1.)*.9+.0,0.,1.)),cl*.8);}
      #endif
      #ifndef REEF
      c+=s*gw*(smoothstep(.99955,.9998,m)*9.+pow(m,420.)*1.3+pow(m,28.)*.24+pow(m,5.)*.09);
      #else
      c+=s*pow(max(n.y,0.),5.)*.9*(.7+.5*fbm(vec3(n.xz*7.,uT*.25)));
      #endif
      #ifdef ICE
      float w1=n.x*4.+fbm(vec3(n.xz*2.2,uT*.05))*3.2,cu=pow(.5+.5*sin(w1*2.3+uT*.12),5.)*(.55+.45*n3(vec3(w1*16.,uT*.4,0.)));c+=vec3(.12,1.,.62)*cu*smoothstep(.1,.24,n.y)*exp(-max(n.y-.24,0.)*4.2)*1.05+vec3(.5,.2,.9)*cu*smoothstep(.24,.5,n.y)*exp(-max(n.y-.4,0.)*4.)*.5;c+=step(.9975,h3(floor(n*260.)))*smoothstep(.2,.6,n.y)*.8;
      #endif
      #ifdef ORBIT
      float mw=exp(-pow(dot(n,normalize(vec3(.3,.8,.5)))*3.2,2.));c+=vec3(.16,.17,.26)*mw*pow(fbm(n*5.),2.)*1.5+vec3(.28,.16,.12)*mw*pow(fbm(n*9.+4.),4.)*2.;
      #endif
      #ifdef NEON
      c+=vec3(.55,.12,.38)*pow(1.-abs(n.y),9.)*.55;
      #endif
      gl_FragColor=vec4(c,1.);}` }));
  sky.renderOrder = -1; root.add(sky);
  const hemi = new THREE.HemisphereLight(col(w.top).lerp(col('#ffffff'), .5), w.ground ? col(w.ground[1]).lerp(col('#ffffff'), .25) : col('#223'), w.amb * .62); root.add(hemi);
  const fill = new THREE.DirectionalLight(col(w.sun).lerp(col('#ffffff'), .5), Math.min(1.1, .3 + w.amb * .32)); root.add(fill, fill.target);
  const sun = new THREE.DirectionalLight(w.sun, w.sunI); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 220 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.shadow.radius = 3; root.add(sun, sun.target);

  if (w.ground) {
    const seg = name === 'neon' ? 1 : 260, geo = new THREE.PlaneGeometry(SIZE * 2.5, SIZE * 2.5, seg, seg).rotateX(-Math.PI / 2), p = geo.attributes.position, c = new Float32Array(p.count * 3), [g0, g1, g2] = w.ground.map(col), q = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = heightAt(x, z); p.setY(i, y); const k = clamp(y / (w.hill || 1) * .5 + .5, 0, 1); (k < .5 ? q.copy(g0).lerp(g1, k * 2) : q.copy(g1).lerp(g2, k * 2 - 1)).toArray(c, i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.computeVertexNormals();
    const base = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0 });
    const look = {
      mars: { H: '(.5+.5*sin(vW.x*2.6+vW.z*1.1+fbm(vW*.35)*9.))*.075+fbm(vW*2.2)*.1+fbm(vW*.25)*.4', bump: 1, C: `float gr=fbm(vW*.11);diffuseColor.rgb*=.74+gr*.42+(H-.3)*.45;diffuseColor.rgb=mix(diffuseColor.rgb,${own ? 'diffuseColor.rgb*.3' : 'vec3(.16,.06,.035)'},smoothstep(.57,.7,fbm(vW*.055+7.))*.3);` },
      ice: { H: 'fbm(vW*vec3(.5,1.,1.4))*.35+fbm(vW*3.)*.05', bump: 1, C: `float st=1.-smoothstep(.55,.85,normalize(cross(dFdx(vW),dFdy(vW))).y*sign(normalize(cross(dFdx(vW),dFdy(vW))).y));diffuseColor.rgb=mix(diffuseColor.rgb*(.8+H*.5),${own ? 'diffuseColor.rgb*.4' : 'vec3(.14,.2,.27)'}*(.5+fbm(vW*.5)),st*.85);`, E: 'totalEmissiveRadiance+=vec3(.8,.95,1.)*step(.9965,h3(floor(vW*70.)))*smoothstep(30.,6.,dist)*.8;', R: 'roughnessFactor=.55+H*.6;' },
      reef: { H: '(.5+.5*sin(vW.x*3.4+fbm(vW*.5)*7.))*.07+fbm(vW*1.5)*.14', bump: 1, C: 'diffuseColor.rgb*=.6+fbm(vW*.3)*.75;', E: 'vec2 cq=vW.xz*.42;float ca=0.;for(int i=0;i<3;i++){float fi=float(i);cq+=vec2(sin(cq.y*1.7+uT*(.7+fi*.2)),cos(cq.x*1.5-uT*(.6+fi*.15)))*.55;ca+=abs(sin(cq.x+cq.y+fi));}ca=pow(1.-ca/3.,3.)*3.4;totalEmissiveRadiance+=vec3(.4,.9,.85)*ca*near*.32;' },
      meadow: { H: 'fbm(vW*1.1)*.16+fbm(vW*.22)*.3', bump: .7, C: 'float gr=fbm(vW*.08);diffuseColor.rgb*=.8+gr*.36+(H-.22)*.5;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.22,1.08,.62),smoothstep(.52,.74,fbm(vW*.035+3.))*.55);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.3,.18),smoothstep(.7,.78,fbm(vW*.06+11.))*.55);' },
      neon: { H: 'fbm(vW*vec3(3.,1.,3.))*.02', bump: 1, C: 'float pud=smoothstep(.44,.62,fbm(vW*.13+3.));diffuseColor.rgb*=.5+fbm(vW*6.)*.5;diffuseColor.a=mix(.955,.66,pud);', R: 'roughnessFactor=mix(.55,.07,pud);' },
    }[name];
    if (name === 'neon') Object.assign(base, { transparent: true, metalness: .25 });
    const ground = new THREE.Mesh(geo, detail(base, look)); ground.receiveShadow = true; ground.renderOrder = 1; root.add(ground);
  }
  const put = (o, x, z, s, a, r, solid = true) => { o.position.set(x, heightAt(x, z), z); o.rotation.y = a; o.scale.multiplyScalar(s); root.add(o); if (solid) solids.push({ x, z, r: r * s }); };
  const scatter = (n, make, r = 1, min = 22, solid = true, seed = 0) => { for (let i = 0; i < n; i++) { const a = hash(i + seed * 57, n) * 6.283, d = min + Math.sqrt(hash(n + seed * 13, i * 3)) * (SIZE * .85 - min); put(make(i), Math.cos(a) * d, Math.sin(a) * d, .6 + hash(i * 7, n) * 1.3, a * 5, r, solid); } };
  // small stuff, drawn in one call per kind
  const litter = (n, geo, m, lo, hi, reach = SIZE * .8, sink = .2, tint) => { const im = new THREE.InstancedMesh(geo, m, n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { const a = hash(i, 5) * 6.283, d = 3 + hash(i, 9) ** .7 * reach, x = Math.cos(a) * d, z = Math.sin(a) * d, s = lo + hash(i, 3) ** 4 * (hi - lo); o.position.set(x, heightAt(x, z) - s * sink, z); o.rotation.set(hash(i, 1) * 3 * (tint ? .1 : 1), hash(i, 2) * 6, hash(i, 8) * 3 * (tint ? .1 : 1)); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (tint) im.setColorAt(i, col(tint[i % tint.length])); } im.castShadow = im.receiveShadow = true; im.frustumCulled = false; root.add(im); return im; };
  const sharedRock = (c, n) => { const m = rockMat(c), gs = Array.from({ length: n }, (_, i) => rocky(1, c, i + 1, 5)); return (i, s) => { const g = new THREE.Group(); part(g, gs[i % n], m, 0, s * .2, 0).scale.set(s, s * .8, s); return g; }; };
  const stock = !own?.props, crystal = (c, e) => { const ic = mat(c, { roughness: .08, metalness: .1, emissive: e, emissiveIntensity: .55, flatShading: true }); return i => { const g = new THREE.Group(); for (let j = 0; j < 5; j++) part(g, new THREE.ConeGeometry(.35 + hash(j, i) * .5, 3 + hash(i, j) * 5, 6), ic, (j - 2) * .6, 1.3, hash(j, i) - .5, (hash(i, j) - .5) * .7, j, (hash(j, i) - .5) * .8); return g; }; };
  // ---- living ground: grass that sways, flowers, drifting clouds. One draw call each. ----
  const wind = h => s => { s.uniforms.uT = clock; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat kk=position.y/${h.toFixed(2)};vec4 kb=instanceMatrix*vec4(0.,0.,0.,1.);float gu=sin(uT*.55+kb.x*.045+kb.z*.03)*.5+.5;transformed.x+=(sin(uT*1.7+kb.x*.37+kb.z*.21)*.16+gu*.3)*kk*kk;transformed.z+=(cos(uT*1.3+kb.z*.31)*.12+gu*.14)*kk*kk;`); };
  const shade = (c, k) => { const q = col(c), h = {}; q.getHSL(h); return new THREE.Color().setHSL((h.h + k[0] + 1) % 1, clamp(h.s * k[1], 0, 1), clamp(h.l * k[2], 0, 1)); };
  const under = y => own?.water && y < own.water.level + .15;
  const grass = (n, c = '#6fb244', size = 1, reach = 125) => { n = Math.round(n * (LOW ? .3 : 1)); const parts = []; for (let b = 0; b < 9; b++) { const w = .03 + hash(b, 3) * .025, h = .3 + hash(b, 7) * .4, lean = (hash(b, 5) - .5) * .9, geo = new THREE.BufferGeometry(), P = [], C = [], N = [], at = (x, y) => { P.push(x + lean * y * y, y, 0); const k = .45 + .75 * (y / h); C.push(k, k * (1 + .08 * y / h), k * .85); N.push(0, 1, 0); };
      for (const [a, c2, e] of [[[-w, 0], [w, 0], [-w * .62, h * .55]], [[w, 0], [w * .62, h * .55], [-w * .62, h * .55]], [[-w * .62, h * .55], [w * .62, h * .55], [0, h]]]) { at(...a); at(...c2); at(...e); }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.rotateY(b * .7 + hash(b, 1)); geo.translate((hash(b, 2) - .5) * .62, 0, (hash(b, 4) - .5) * .62); parts.push(geo); }
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .85, metalness: 0 }); m.onBeforeCompile = wind(.7);
    const im = new THREE.InstancedMesh(mergeGeometries(parts), m, n), o = new THREE.Object3D(), tones = [[0, 1, 1], [.02, 1.05, 1.1], [-.02, .95, .88], [.05, .85, 1.16], [0, 1.1, .95]].map(k => shade(c, k));
    for (let i = 0; i < n; i++) { const a = hash(i, 15) * 6.283, d = 1.5 + hash(i, 19) ** .58 * reach, x = Math.cos(a) * d, z = Math.sin(a) * d, y = heightAt(x, z), patch = noise(x * .06 + 40, z * .06 + 9), bare = noise(x * .035 + 3, z * .035 + 11) > .76 ? .4 : 1, s = under(y) ? 0 : size * 1.5 * (.8 + hash(i, 13) * .5) * (.78 + patch * .55) * bare; o.position.set(x, y - .02, z); o.rotation.set(0, hash(i, 12) * 6.283, 0); o.scale.set(s * 1.3, s * (.8 + patch * .7), s * 1.3); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, tones[Math.floor(hash(i, 17) * 5)]); }
    im.receiveShadow = true; im.frustumCulled = false; root.add(im); return im; };
  const flowers = (n, hues = ['#ffffff', '#ffd84a', '#ff7fa8', '#b28cff', '#ff9a4a'], size = 1) => { n = Math.round(n * (LOW ? .4 : 1)); const stem = cyl(.012, .016, .5, 5).translate(0, .25, 0), head = new THREE.IcosahedronGeometry(.085, 1).scale(1, .55, 1).translate(0, .52, 0), tint = (g2, k) => { g2.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g2.attributes.position.count * 3).fill(k), 3)); return g2.toNonIndexed(); };
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: 0 }); m.onBeforeCompile = wind(.55); const im = new THREE.InstancedMesh(mergeGeometries([tint(stem, .22), tint(head, 1)]), m, n), o = new THREE.Object3D();
    for (let i = 0; i < n; i++) { const k = Math.floor(hash(i, 31) * 40), a = hash(k, 33) * 6.283, d = 6 + hash(k, 35) ** .7 * 130, x = Math.cos(a) * d + (hash(i, 37) - .5) * 9, z = Math.sin(a) * d + (hash(i, 39) - .5) * 9, y = heightAt(x, z), s = under(y) ? 0 : size * (.8 + hash(i, 41) * .8); o.position.set(x, y, z); o.rotation.set(0, hash(i, 43) * 6, 0); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col(hues[k % hues.length])); }
    im.frustumCulled = false; root.add(im); return im; };
  const clouds = (n, c = '#ffffff') => { const puff = mergeGeometries([[0, 0, 0, 1], [1.1, -.1, .2, .75], [-1.15, -.12, -.1, .8], [.45, .45, -.3, .7], [-.5, .35, .35, .62], [1.9, -.25, -.1, .5], [-1.95, -.28, .15, .48]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 2).translate(x, y, z))).scale(1, .62, 1);
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: 1, metalness: 0, emissive: c, emissiveIntensity: .32, fog: false }), im = new THREE.InstancedMesh(puff, m, n), o = new THREE.Object3D(), ring = new THREE.Group();
    for (let i = 0; i < n; i++) { const a = hash(i, 51) * 6.283, d = 140 + hash(i, 53) * 520, s = 9 + hash(i, 55) * 16; o.position.set(Math.cos(a) * d, 62 + hash(i, 57) * 70 + d * .05, Math.sin(a) * d); o.rotation.set(0, hash(i, 59) * 6, 0); o.scale.set(s * (1 + hash(i, 61) * .8), s, s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
    im.frustumCulled = false; ring.add(im); root.add(ring); anim.push(t => { ring.rotation.y = t * .0035; }); return im; };
  const turning = o => { if (o.userData.spin) { const h = o.userData.spin, k = .5 + hash(anim.length, 3) * .4; anim.push(t => { h.rotation.z = t * k; }); } return o; };
  if (stock && name === 'meadow') {
    grass(42000); flowers(1800); clouds(26); scatter(44, () => models.oak(), 1.3, 26); scatter(70, i => models.bush(['#4a8f3a', '#5f9f3a', '#3f7f4a'][i % 3]), .7, 18, false, 2);
    const rk = sharedRock('#8d8a80', 5); scatter(22, i => rk(i, 1 + hash(i, 2) * 1.8), 1.6, 24, true, 3); litter(500, rocky(1, '', 3, 2), rockMat('#8a857a'), .05, .4);
    put(turning(models.windmill()), 46, -64, 1.5, -.5, 4); put(models.house(), -38, -52, 1.25, .5, 4.5); put(models.house('#e8d9c0', '#5f7a8a'), -50, -40, 1.1, 1.3, 4.5); for (let i = 0; i < 6; i++) put(models.lantern(), -30 + i * 3, -36 - i * 2.2, 1, i, .3);
  }
  if (stock && name === 'mars') { const rk = sharedRock('#9a5634', 6); scatter(64, i => rk(i, 1.3 + hash(i, 2) * 2.6), 2.1); litter(1500, rocky(1, '', 3, 2), rockMat('#8f4c2d'), .06, .7); put(models.dome(), -46, -60, 1, .6, 6.4); put(models.dome(), -62, -50, .7, 1.4, 6.4); put(models.rocket(34), 34, -78, 1, 0, 3); }
  if (stock && name === 'ice') { scatter(40, crystal('#a5d8f2', '#0d4a78'), 1.8); scatter(70, () => models.tree('#dcecf5'), .6, 26); const rk = sharedRock('#4d5a68', 4); scatter(26, i => rk(i, 1.4 + hash(i, 4) * 2), 2); }
  if (stock && name === 'reef') {
    const pal = ['#ff5f70', '#ffa04a', '#b56bff', '#ff86b8', '#ffd35c'].map(c => detail(mat(c, { roughness: .75, emissive: c, emissiveIntensity: .12 }), { H: 'n3(vW*9.)', bump: .05, C: 'diffuseColor.rgb*=.65+H*.6;' }));
    const tube = new THREE.CapsuleGeometry(.14, 1, 5, 12), fan = new THREE.CylinderGeometry(1, .15, .5, 24, 1);
    scatter(120, i => { const g = new THREE.Group(), m = pal[i % 5], k = i % 3; if (k === 0) for (let j = 0; j < 11; j++) { const a = j * 2.4, q = .15 + j * .055, t = part(g, tube, m, Math.cos(a) * q, .5 + hash(i, j) * .4, Math.sin(a) * q, Math.sin(a) * .5, 0, -Math.cos(a) * .5); t.scale.y = .7 + hash(j, i) * 1.1; } else if (k === 1) for (let j = 0; j < 4; j++) part(g, fan, m, hash(i, j) - .5, .3 + j * .42, hash(j, i) - .5, .1, j, .1).scale.setScalar(.9 - j * .15); else part(g, rocky(1, '', i % 7, 4), m, 0, .3, 0).scale.set(1.1, .8, 1.1); return g; }, 1.2, 12);
    const rk = sharedRock('#4c6a68', 5); scatter(34, i => rk(i, 1.6 + hash(i, 6) * 3), 2.1); litter(700, rocky(1, '', 5, 2), rockMat('#8fa08a'), .06, .45);
    const blade = new THREE.PlaneGeometry(.55, 9, 1, 12).translate(0, 4.5, 0), km = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#1c5a33', emissiveIntensity: .7, side: THREE.DoubleSide, roughness: .7 }); km.onBeforeCompile = s => { s.uniforms.uT = clock; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat kk=position.y/9.;vec4 kb=instanceMatrix*vec4(0.,0.,0.,1.);transformed.x+=sin(uT*.9+kb.x+kk*4.)*kk*.9;transformed.z+=cos(uT*.7+kb.z+kk*3.)*kk*.7;'); }; litter(420, blade, km, .5, 1.5, 150, 0, ['#3f9a55', '#5fae4a', '#2c7f5c']);
    const fish = new THREE.InstancedMesh(new THREE.ConeGeometry(.13, .62, 8).rotateX(-Math.PI / 2).scale(.55, 1.3, 1), mat('#dfeaf2', { metalness: .7, roughness: .25 }), 260), fo = new THREE.Object3D(); fish.frustumCulled = false; for (let i = 0; i < 260; i++) fish.setColorAt(i, col(['#ffd35c', '#9fd8ff', '#ff8a5c'][Math.floor(i / 90)])); root.add(fish);
    anim.push(t => { for (let i = 0; i < 260; i++) { const k = Math.floor(i / 52), a = t * (.16 + k * .02) + k * 1.9 + hash(i, 1) * .5, R = 15 + k * 7 + hash(i, 2) * 3, x = Math.cos(a) * R, z = Math.sin(a) * R; fo.position.set(x, heightAt(x, z) + 4 + k * 1.4 + hash(i, 3) * 2.6 + Math.sin(t * 2 + i) * .15, z); fo.rotation.set(0, -a + Math.PI + Math.sin(t * 9 + i) * .16, 0); fo.updateMatrix(); fish.setMatrixAt(i, fo.matrix); } fish.instanceMatrix.needsUpdate = true; });
    for (let i = 0; i < 9; i++) { const s = beam('#9ff4ff', 4 + hash(i, 1) * 4, 60, .075), a = i * .7; s.rotation.x = -Math.PI / 2 + .22; s.rotation.z = .15; s.position.set(Math.cos(a) * (14 + i * 4), 44, Math.sin(a) * (14 + i * 4)); root.add(s); anim.push(t => { s.material.uniforms.o.value = .05 + .05 * Math.sin(t * .6 + i * 2); }); }
  }
  if (own?.props && w.ground && name !== 'neon') own.props.forEach((q, k) => { // scenery a game asked for
    const c = q.color, s = q.size, sized = make => i => { const o = make(i); o.scale.setScalar(s); return o; };
    if (q.kind === 'rocks') { const rk = sharedRock(c || '#80705f', 5); scatter(q.count, i => rk(i, (1.3 + hash(i, k) * 2.4) * s), 2.1 * s, 22, true, k + 1); }
    else if (q.kind === 'pillars') { const m = rockMat(c || '#80705f'), gs = [1, 2, 3].map(j => rocky(1, '', j + k * 3, 4)); scatter(q.count, i => { const g = new THREE.Group(), h = (5 + hash(i, k) * 9) * s; part(g, gs[i % 3], m, 0, h * .45, 0).scale.set(1.5 * s, h, 1.5 * s); return g; }, 1.6 * s, 26, true, k + 1); }
    else if (q.kind === 'trees') scatter(q.count, sized(() => models.tree(c || '#2f6f55')), .6 * s, 24, true, k + 1);
    else if (q.kind === 'crystals') scatter(q.count, sized(crystal(c || '#a5d8f2', c || '#0d4a78')), 1.8 * s, 22, true, k + 1);
    else if (q.kind === 'coral') { const m = detail(mat(c || '#ff5f70', { roughness: .75, emissive: c || '#ff5f70', emissiveIntensity: .14 }), { H: 'n3(vW*9.)', bump: .05, C: 'diffuseColor.rgb*=.65+H*.6;' }), tube = new THREE.CapsuleGeometry(.14, 1, 5, 12), fan = new THREE.CylinderGeometry(1, .15, .5, 24, 1); scatter(q.count, sized(i => { const g = new THREE.Group(); if (i % 2) for (let j = 0; j < 11; j++) { const a = j * 2.4, d = .15 + j * .055; part(g, tube, m, Math.cos(a) * d, .5 + hash(i, j) * .4, Math.sin(a) * d, Math.sin(a) * .5, 0, -Math.cos(a) * .5).scale.y = .7 + hash(j, i) * 1.1; } else for (let j = 0; j < 4; j++) part(g, fan, m, hash(i, j) - .5, .3 + j * .42, hash(j, i) - .5, .1, j, .1).scale.setScalar(.9 - j * .15); return g; }), 1.2 * s, 14, true, k + 1); }
    else if (q.kind === 'grass') grass(q.count * 480, c || '#6fb244', s);
    else if (q.kind === 'flowers') flowers(q.count * 22, c ? [c, '#ffffff'] : undefined, s);
    else if (q.kind === 'clouds') clouds(Math.min(q.count, 40), c || '#ffffff');
    else if (q.kind === 'oaks') scatter(q.count, sized(() => models.oak(c || '#4f9a3f')), 1.3 * s, 24, true, k + 1);
    else if (q.kind === 'bushes') scatter(q.count, sized(() => models.bush(c || '#4a8f3a')), .7 * s, 18, false, k + 1);
    else if (q.kind === 'palms') scatter(q.count, sized(() => models.palm(c || '#3f9a4a')), .5 * s, 24, true, k + 1);
    else if (q.kind === 'mushrooms') scatter(q.count, sized(() => models.mushroom(c || '#d8432f')), .9 * s, 20, true, k + 1);
    else if (q.kind === 'houses') scatter(Math.min(q.count, 12), sized(() => models.house(c || '#f1e6cf')), 3.4 * s, 40, true, k + 1);
    else if (q.kind === 'windmills') scatter(Math.min(q.count, 4), sized(() => turning(models.windmill())), 2.8 * s, 50, true, k + 1);
    else if (q.kind === 'lanterns') scatter(q.count, sized(() => models.lantern(c || '#ffd27a')), .3 * s, 18, true, k + 1);
    else if (q.kind === 'domes') scatter(Math.min(q.count, 10), sized(() => models.dome()), 6.4 * s, 40, true, k + 1);
    else if (q.kind === 'rocket') put(models.rocket(34 * s), 34, -78, 1, 0, 3);
  });
  if (own?.props && own.litter && name !== 'neon' && name !== 'orbit' && w.ground) litter(900, rocky(1, '', 3, 2), rockMat(w.ground[0]), .06, .6);
  if (own?.stars && name !== 'orbit') root.add(starField(2200));
  if (own?.water && w.ground) { const wm = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 6, SIZE * 6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: own.water.color, transparent: true, opacity: .78, roughness: .06, metalness: .55 })); wm.position.y = own.water.level; wm.renderOrder = 2; root.add(wm); }
  let boxes = false;
  if (name === 'neon') {
    boxes = true; const list = [], o = new THREE.Object3D(); for (let i = -6; i <= 5; i++) for (let j = -6; j <= 5; j++) list.push([i * 40 + 20, j * 40 + 20, 16 + hash(i, j) ** 2 * 70]);
    const skin = () => detail(mat('#20222e', { roughness: .35, metalness: .55, side: THREE.DoubleSide }), { E: `vec3 wn=abs(normalize(cross(dFdx(vW),dFdy(vW))));float ax=step(.5,wn.x),wu=mix(vW.x,vW.z,ax),wy=abs(vW.y);vec2 blk=floor(vW.xz/40.);float st=h3(vec3(blk,3.));vec2 gd=vec2(wu/(1.3+st),wy/2.7),id=floor(gd),f=fract(gd);float rr=h3(vec3(id,blk.x*7.+blk.y*3.+ax*5.)),on=step(.6,rr)*smoothstep(.1,.16,f.x)*smoothstep(.9,.84,f.x)*smoothstep(.2,.26,f.y)*smoothstep(.84,.78,f.y);on=mix(on,.16,smoothstep(90.,230.,dist))*step(wn.y,.5)*step(3.2,wy);vec3 wc=mix(vec3(1.,.72,.42),vec3(.45,.75,1.),step(.45,fract(rr*17.)));wc=mix(wc,vec3(1.,.3,.62),step(.9,fract(rr*31.)));wc*=1.-.6*smoothstep(.03,.015,abs(f.x-.5));wc*=.75+.35*f.y;totalEmissiveRadiance+=wc*on*(.16+pow(fract(rr*53.),2.)*.8)*mix(.55,1.,smoothstep(8.,40.,dist));float bay=floor(wu/4.2),bf=fract(wu/4.2),sh=h3(vec3(bay,blk));vec3 sc=mix(vec3(1.,.62,.32),vec3(.25,.7,1.),step(.45,sh));sc=mix(sc,vec3(1.,.2,.55),step(.78,sh));float shop=step(wn.y,.5)*step(wy,2.6)*step(.5,wy)*step(.06,bf)*step(bf,.94)*step(.25,sh);totalEmissiveRadiance+=sc*shop*(.1+.3*n3(vec3(wu*2.2,wy*1.7,sh*9.))+.25*step(2.25,wy))*step(.03,abs(bf-.5));totalEmissiveRadiance+=sc*step(wn.y,.5)*step(2.95,wy)*step(wy,3.08)*1.6;` });
    const geo = box(1, 1, 1).translate(0, .5, 0);
    for (const up of [1, -1]) { const m = new THREE.InstancedMesh(geo, skin(), list.length * 2); list.forEach(([a, b, h], i) => { o.rotation.y = 0; o.position.set(a, 0, b); o.scale.set(23, h * up, 23); o.updateMatrix(); m.setMatrixAt(i * 2, o.matrix); o.scale.set(14, (h + 9) * up, 14); o.updateMatrix(); m.setMatrixAt(i * 2 + 1, o.matrix); }); m.frustumCulled = false; root.add(m); }
    const N = list.length * 3, signs = [1, -1].map(() => new THREE.InstancedMesh(box(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), N)), hues = own?.signs?.length ? own.signs : ['#ff2f8e', '#29b6ff', '#ffb13d', '#8b5bff', '#2dffb3'];
    signs.forEach((m, q) => { let n = 0; list.forEach(([a, b, h], i) => { for (let k = 0; k < 3; k++) { const s = hash(i, k), side = (i + k) % 4, x = a + (side === 0 ? 11.9 : side === 1 ? -11.9 : (s - .5) * 15), z = b + (side === 2 ? 11.9 : side === 3 ? -11.9 : (s - .5) * 15), y = 7 + s * Math.min(h - 12, 20), tall = hash(k, i) > .45; o.rotation.y = 0; o.position.set(x, q ? -y : y, z); o.scale.set(side < 2 ? .35 : tall ? 1.1 : 5, tall ? 6.5 : 1.2, side < 2 ? (tall ? 1.1 : 5) : .35); o.updateMatrix(); m.setMatrixAt(n, o.matrix); m.setColorAt(n++, col(hues[(i + k * 2) % hues.length]).multiplyScalar(1.7)); } }); m.frustumCulled = false; root.add(m); });
    const kerb = new THREE.InstancedMesh(rbox(27, .26, 27, .1), detail(mat('#3a3c48', { roughness: .5 }), { C: 'vec2 tl=abs(fract(vW.xz/1.5)-.5);diffuseColor.rgb*=.75+.3*h3(vec3(floor(vW.xz/1.5),1.))-.4*step(.47,max(tl.x,tl.y));' }), list.length); list.forEach(([a, b], i) => { o.scale.set(1, 1, 1); o.position.set(a, .08, b); o.updateMatrix(); kerb.setMatrixAt(i, o.matrix); }); kerb.receiveShadow = true; root.add(kerb);
    const poles = new THREE.InstancedMesh(cyl(.07, .1, 7, 8).translate(0, 3.5, 0), metal('#3b3f47'), list.length * 2), lamps = new THREE.InstancedMesh(rbox(1.5, .12, .3, .05), new THREE.MeshBasicMaterial({ color: col('#ffe3bd').multiplyScalar(3), toneMapped: false }), list.length * 2), pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft(), color: '#ffcf96', transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false }), list.length * 2); let pn = 0;
    list.forEach(([a, b]) => { for (const s of [-1, 1]) { o.rotation.y = 0; o.position.set(a + s * 12.9, 0, b - s * 6); o.updateMatrix(); poles.setMatrixAt(pn, o.matrix); o.position.set(a + s * 13.6, 7, b - s * 6); o.updateMatrix(); lamps.setMatrixAt(pn, o.matrix); o.position.set(a + s * 15, .24, b - s * 6); o.updateMatrix(); pools.setMatrixAt(pn++, o.matrix); } }); pools.renderOrder = 2; root.add(poles, lamps, pools);
    const line = new THREE.InstancedMesh(box(.16, .02, 2.6), new THREE.MeshStandardMaterial({ color: '#c9ccd6', roughness: .6 }), 13 * 70 * 2); let n = 0; for (let i = -6; i <= 6; i++) for (let j = -35; j < 35; j++) { o.scale.set(1, 1, 1); o.rotation.y = 0; o.position.set(i * 40, .015, j * 7); o.updateMatrix(); line.setMatrixAt(n++, o.matrix); o.rotation.y = Math.PI / 2; o.position.set(j * 7, .015, i * 40); o.updateMatrix(); line.setMatrixAt(n++, o.matrix); } line.renderOrder = 2; root.add(line);
  }
  if (name === 'orbit') {
    root.add(starField());
    const pl = new THREE.Group(); pl.position.set(150, -150, -480); root.add(pl); const vs = 'varying vec3 n,vv;void main(){n=normalize(position);vec4 m=modelViewMatrix*vec4(position,1.);vv=normalize((vec4(-m.xyz,0.)*viewMatrix).xyz);gl_Position=projectionMatrix*m;}';
    const ball1 = new THREE.Mesh(new THREE.SphereGeometry(210, 96, 64), new THREE.ShaderMaterial({ uniforms: { d: { value: sunDir }, uT: clock }, vertexShader: vs, fragmentShader: `varying vec3 n,vv;uniform vec3 d;uniform float uT;${NOISE}
      void main(){vec3 N=normalize(n);float e=fbm(N*2.6+3.)*.7+fbm(N*9.)*.3,land=smoothstep(.505,.53,e),l=dot(N,d),day=smoothstep(-.08,.3,l);vec3 sea=mix(vec3(.006,.035,.11),vec3(.02,.13,.24),smoothstep(.4,.5,e)),gnd=mix(vec3(.1,.13,.05),vec3(.36,.27,.15),smoothstep(.5,.68,fbm(N*6.+9.)));gnd=mix(gnd,vec3(.85),smoothstep(.78,.9,abs(N.y)+fbm(N*8.)*.12));vec3 c=mix(sea,gnd,land);
      vec3 w=N*4.5+vec3(uT*.004,0.,0.);w+=fbm(N*3.+uT*.003)*1.6;float cl=smoothstep(.47,.74,fbm(w)*.72+fbm(w*3.1)*.28);float hl=pow(max(dot(reflect(-d,N),vv),0.),40.)*(1.-land)*(1.-cl);c=mix(c,vec3(.93,.95,.98),cl*.94);c=c*(max(l,0.)*1.5+.004)+vec3(1.,.85,.6)*hl*.9*day;
      c+=vec3(1.,.62,.25)*land*(1.-cl)*(1.-day)*smoothstep(.62,.75,n3(N*70.))*.7;float rim=pow(1.-max(dot(N,vv),0.),3.2);c+=vec3(.2,.5,1.)*rim*smoothstep(-.25,.5,l)*1.25;gl_FragColor=vec4(c,1.);}` })); pl.add(ball1);
    pl.add(new THREE.Mesh(new THREE.SphereGeometry(221, 96, 64), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { d: { value: sunDir } }, vertexShader: vs, fragmentShader: 'varying vec3 n,vv;uniform vec3 d;void main(){vec3 N=normalize(n);float r=pow(clamp(-dot(N,vv)*2.6,0.,1.),2.4);gl_FragColor=vec4(vec3(.25,.55,1.)*r*smoothstep(-.3,.5,dot(N,d))*.85,1.);}' })));
  }
  if (w.dust) {
    const n = name === 'ice' ? 1100 : 380, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = rand(-40, 40); p[i * 3 + 1] = rand(0, 26); p[i * 3 + 2] = rand(-40, 40); } const dg = new THREE.BufferGeometry(); let dust; 
    if (name === 'neon') { const q = new Float32Array(1400 * 6); for (let i = 0; i < 1400; i++) { const x = rand(-28, 28), y = rand(0, 26), z = rand(-28, 28); q.set([x, y, z, x + .03, y + .75, z], i * 6); } dg.setAttribute('position', new THREE.BufferAttribute(q, 3)); dust = new THREE.LineSegments(dg, new THREE.LineBasicMaterial({ color: '#b9c8ff', transparent: true, opacity: .26, depthWrite: false })); }
    else { dg.setAttribute('position', new THREE.BufferAttribute(p, 3)); dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: w.dust, size: { ice: .17, mars: .1, reef: .13 }[name], map: soft(), transparent: true, opacity: .75, depthWrite: false })); }
    dust.frustumCulled = false; dust.renderOrder = 3; root.add(dust); const vy = { reef: .5, ice: -2.6, neon: -24, mars: .1 }[name], vx = { mars: 7, ice: 3 }[name] || .4;
    anim.push((t, dt, at) => { const a = dg.attributes.position, s = name === 'neon' ? 2 : 1; for (let i = 0; i < a.count; i += s) { let x = a.getX(i) + vx * dt, y = a.getY(i) + vy * dt; x = ((x + 40) % 80 + 80) % 80 - 40; y = (y % 26 + 26) % 26; a.setX(i, x); a.setY(i, y); if (s === 2) { a.setX(i + 1, x + .03); a.setY(i + 1, y + .75); } } a.needsUpdate = true; dust.position.set(at.x, name === 'neon' ? 0 : Math.max(at.y - 8, 0), at.z); });
  }
  const collide = (p, r = 1.2) => {
    let hit = false;
    if (boxes) { const lx = ((p.x % 40) + 40) % 40 - 20, lz = ((p.z % 40) + 40) % 40 - 20, h = 11.6 + r; if (Math.abs(lx) < h && Math.abs(lz) < h && p.y < 12 && Math.abs(p.x) < 240 && Math.abs(p.z) < 240) { hit = true; if (Math.abs(lx) > Math.abs(lz)) p.x += Math.sign(lx) * (h - Math.abs(lx)); else p.z += Math.sign(lz) * (h - Math.abs(lz)); } }
    for (const s of solids) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + r; if (d < m && d > .001 && p.y - heightAt(s.x, s.z) < s.r * 2) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; hit = true; } }
    const d = Math.hypot(p.x, p.z), lim = name === 'orbit' ? SIZE * 1.5 : name === 'neon' ? 238 : SIZE; if (d > lim) { p.x *= lim / d; p.z *= lim / d; } return hit;
  };
  const far = back ? backdrop(back, w) : null, farY = far ? far.position.y : 0; if (far) root.add(far);
  const tick = (t, dt, at, eye) => { clock.value = t; sky.position.copy(at); if (far) far.position.set(at.x, at.y + farY, at.z); sun.target.position.copy(at); sun.position.copy(at).addScaledVector(sunDir, 110); fill.target.position.copy(at); if (eye) fill.position.set(eye.x, eye.y + 14, eye.z); for (const f of anim) f(t, dt, at); };
  const dispose = () => { far?.material.uniforms.m.value?.dispose(); root.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); o.dispose?.(); }); };
  return { name, w, root, sky, heightAt, collide, tick, dispose };
}

function boot(cfg, setup) {
  const hud = makeHud(), input = makeInput(hud), sound = makeSound(), $ = s => hud.querySelector(s);
  const q = location.hash.slice(1).split('-'), START_Q = Math.min(4, +(q.find(x => /^q[0-4]$/.test(x)) || 'q0')[1]), auto = q.includes('auto'), bare = q.includes('bare'), lite = q.includes('lite'); if (bare) document.body.classList.add('bare');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .1, 2000), comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: lite ? 0 : 4 })), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .5, .6, .92);
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: clock, uK: { value: 0 } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D tDiffuse;uniform float uT,uK;varying vec2 vUv;void main(){vec2 d=vUv-.5;float r=dot(d,d);vec2 o=d*r*(.006+uK*.028);vec3 c=vec3(texture2D(tDiffuse,vUv-o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv+o).b);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.12);c*=1.-r*(.62+uK*.5);c+=(fract(sin(dot(vUv*vec2(1920.,1080.)+uT,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;gl_FragColor=vec4(max(c,0.),1.);}' });
  comp.addPass(new RenderPass(scene, camera));
  let ao = null; if (!LOW && !lite) try { ao = new GTAOPass(scene, camera, 320, 180); ao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 10 }); ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 }); ao.blendIntensity = .85;
    const size = ao.setSize.bind(ao); ao.setSize = (w, h) => size(Math.max(2, w >> 1), Math.max(2, h >> 1));
    // see-through things (flames, beams, water, the sky) must not cast occlusion, so they sit out of its depth pass
    const draw = ao.render.bind(ao); ao.render = (...a) => { const off = []; scene.traverse(o => { const m = o.material; if (o.visible && m && (o.isPoints || o.isSprite || m.transparent || m.isShaderMaterial || m.isMeshBasicMaterial || m.fog === false)) { o.visible = false; off.push(o); } }); try { draw(...a); } finally { for (const o of off) o.visible = true; } };
    comp.addPass(ao); } catch { ao = null; }
  comp.addPass(bloom); comp.addPass(grade); comp.addPass(new OutputPass());
  // How much work a frame is, from 0 (everything) to 4 (least). Play starts where this machine last settled and steps down in about a second if it can't keep up.
  // how much of the scene has arrived, for the loading screen around the game
  let arriving = false, arrived = () => {}; { const lm = THREE.DefaultLoadingManager; lm.onStart = (u, n, of) => { arriving = true; say('load', { n, of }); }; lm.onProgress = (u, n, of) => { say('load', { n, of }); arrived(); }; lm.onLoad = () => { arriving = false; arrived(); say('loaded'); }; }
  let level_q = 0; const fullRatio = renderer.getPixelRatio(), quality = n => { level_q = n; if (ao) ao.enabled = n < 1; renderer.setPixelRatio(Math.min(fullRatio, [9, 9, 1.25, 1, .75][n])); for (const rt of [comp.renderTarget1, comp.renderTarget2]) { const k = lite || n >= 3 ? 0 : n ? 2 : 4; if (rt.samples !== k) { rt.samples = k; rt.dispose(); } } bloom.enabled = n < 4; renderer.shadowMap.autoUpdate = n < 3; fw = 0; };
  let fw = 0, fh = 0, baseFov = 62, pace = []; const fit = () => { const w = innerWidth || 640, h = innerHeight || 360; fw = innerWidth; fh = innerHeight; renderer.setSize(w, h); comp.setPixelRatio(renderer.getPixelRatio()); comp.setSize(w, h); camera.aspect = w / h; baseFov = w < h ? 76 : 62; camera.fov = baseFov; camera.updateProjectionMatrix(); }; addEventListener('resize', fit); fit();

  let env, world, worldKey, lights = 0, live = [], state = 'idle', ticks = [], t = 0, score = 0, hp = 100, chase = null, shake = 0, shots = [], bits = [], owned = new THREE.Group(), follow = new THREE.Vector3();
  const keyOf = n => typeof n === 'object' && n ? JSON.stringify(n) : String(n), setWorld = n => { if (world) { scene.remove(world.root); world.dispose(); } try { world = buildWorld(n); } catch (e) { world = buildWorld(typeof n === 'object' && n ? n.like : 'mars'); } worldKey = keyOf(n); const sc = new THREE.Scene(); sc.add(world.sky); scene.environment?.dispose?.(); env ||= new THREE.PMREMGenerator(renderer); scene.environment = env.fromScene(sc, .03, .1, 2000).texture; scene.environmentIntensity = world.w.env; world.root.add(world.sky); scene.add(world.root); scene.fog = q.includes('edit') ? null : new THREE.Fog(world.w.low, ...world.w.fog); bloom.strength = world.name === 'neon' ? .6 : .42; };
  artOn = cfg.art !== false;
  setWorld(cfg.world || 'mars');

  // ---- the Studio: a saved layout moves, removes and adds things after setup; #edit turns the page into a level editor ----
  const LIVE = self.__ggs?.live && typeof self.__ggs.live === 'object' ? self.__ggs.live : {}, ITEMS = { ...(LIVE.items || {}) }, LEVELS = Array.isArray(LIVE.levels) ? LIVE.levels.map(l => ({ name: l?.name, adds: Array.isArray(l?.adds) ? l.adds : [] })) : [], cam = { view: 'third', zoom: 1, ...(LIVE.camera || {}) }, VIEWS = ['third', 'first', 'top', 'side', 'far'];
  let level = 0, startAt = null, camHook = null, camBody = null, slowK = 1, slowT = 0; const D = Math.PI / 180, three = (v, d, lo, hi) => Array.isArray(v) && v.length === 3 && v.every(n => typeof n === 'number' && Number.isFinite(n)) ? v.map(n => clamp(n, lo, hi)) : d;
  const SHAPES = { box: s => new THREE.BoxGeometry(s[0], s[1], s[2]), sphere: s => new THREE.SphereGeometry(.5, 20, 14).scale(s[0], s[1], s[2]), cyl: s => new THREE.CylinderGeometry(.5, .5, 1, 20).scale(s[0], s[1], s[2]), cone: s => new THREE.ConeGeometry(.5, 1, 20).scale(s[0], s[1], s[2]), torus: s => new THREE.TorusGeometry(s[0] / 2, clamp(s[1] / 2, .02, s[0] / 2), 10, 30), capsule: s => new THREE.CapsuleGeometry(.5, 1, 4, 12).scale(s[0], s[1] / 2, s[2]) };
  // an item the launcher asked for in words: Grok wrote it as a list of simple parts, the kit builds it
  function buildItem(slug) { const spec = ITEMS[slug] || {}, o = new THREE.Group(), inner = new THREE.Group(); o.add(inner);
    for (const p of (Array.isArray(spec.parts) ? spec.parts : []).slice(0, 40)) { if (!p || typeof p !== 'object') continue; const sz = three(p.size, [1, 1, 1], .02, 60), c = hex(p.color, '#b8bcc4'), m = new THREE.Mesh((SHAPES[p.shape] || SHAPES.box)(sz), p.look === 'glow' ? glow(c, 2.4) : p.look === 'metal' ? metal(c) : mat(c, { roughness: .72 })), r = three(p.rot, [0, 0, 0], -360, 360); m.position.fromArray(three(p.at, [0, 0, 0], -60, 60)); m.rotation.set(r[0] * D, r[1] * D, r[2] * D); m.castShadow = true; m.receiveShadow = true; inner.add(m); }
    if (!inner.children.length) inner.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), mat('#b8bcc4')));
    const spin = num(spec.spin, 0, -360, 360) * D, bob = num(spec.bob, 0, 0, 3); if (spin || bob) live.push(tt => { if (!o.parent) return false; inner.rotation.y = tt * spin; inner.position.y = bob ? bob + Math.sin(tt * 2.2) * bob : 0; });
    if (isHex(spec.light)) g.light(o, spec.light, 34, 18); const bb = new THREE.Box3().setFromObject(inner); Object.assign(o.userData, { model: 'x:' + slug, does: ['collect', 'heal', 'hurt', 'boost'].includes(spec.does) ? spec.does : null, amount: num(spec.amount, 0, 0, 1000), reach: Math.max(1.8, Math.hypot(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * .5 + 1.1), label: String(spec.name || slug).slice(0, 30) }); return o; }
  const finishLine = () => { const o = new THREE.Group(), gate = models.gate('#7dffb0'), b = g.beacon('#7dffb0', 44); o.add(gate, b); Object.assign(o.userData, { model: 'finish', does: 'finish', reach: 4.5, label: 'Finish line' }); return o; };
  const saved = Array.isArray(self.__ggs?.layout) ? self.__ggs.layout : [], editing = q.includes('edit'), ed = { base: [], orig: [], extra: [], sel: null, target: new THREE.Vector3(), yaw: .6, pitch: .75, dist: 46, drag: null, tool: 'move', hover: null, busy: 0, shade: true, shaded: 0, wake(ms = 400) { this.busy = Math.max(this.busy, performance.now() + ms); } };
  const spawn = (name, c) => name === 'finish' ? finishLine() : name.startsWith('x:') ? buildItem(name.slice(2)) : name === 'rock' ? models.rock(2, isHex(c) ? c : '#8a8f96') : name === 'rocket' ? models.rocket(22) : name === 'dome' ? models.dome() : models[name](isHex(c) ? c : undefined);
  const PALETTE = ['rock', 'tree', 'gem', 'cell', 'gate', 'dome', 'rocket', ...KIT_TRAY], known = n => typeof n === 'string' && (PALETTE.includes(n) || n === 'finish' || (n.startsWith('x:') && !!ITEMS[n.slice(2)])), fin = n => typeof n === 'number' && Number.isFinite(n);
  const place = (o, op) => { if (Array.isArray(op.p) && op.p.every(fin)) o.position.set(clamp(op.p[0], -400, 400), clamp(op.p[1], -200, 400), clamp(op.p[2], -400, 400)); if (fin(op.r)) o.rotation.y = op.r; if (fin(op.s)) o.scale.setScalar(clamp(op.s, .1, 12)); };
  function applyLayout() {
    ed.base = [...owned.children]; ed.orig = ed.base.map(o => ({ p: o.position.toArray(), r: o.rotation.y, s: o.scale.x })); ed.extra = []; ed.sel = null;
    for (const op of saved.slice(0, 300)) { if (!op || typeof op !== 'object') continue; if (typeof op.add === 'string') { if (!PALETTE.includes(op.add) || ed.extra.length >= 60) continue; const o = spawn(op.add, op.c); place(o, op); owned.add(o); if (o.userData.solid) P.solid(o); ed.extra.push({ o, add: op.add, c: isHex(op.c) ? op.c : null }); continue; } const o = ed.base[op.i]; if (!o) continue; if (op.del) owned.remove(o); else place(o, op); }
    loadLevel(editing ? level : 0);
  }
  // levels: each one is a set of things the launcher placed. Reaching the finish line swaps in the next set.
  // level things are stored by height above the ground, so they still sit right when a new version reshapes the land
  const ground = (x, z) => { let y = world.name === 'orbit' ? 0 : world.heightAt(x, z); for (const d of DECKS) if (d[0] > y && Math.hypot(x - d[2], z - d[3]) < d[1]) y = d[0]; return y; };
  function loadLevel(n) { for (const e of ed.extra) if (e.lv) owned.remove(e.o); ed.extra = ed.extra.filter(e => !e.lv); level = clamp(n | 0, 0, Math.max(0, LEVELS.length - 1)); for (const op of (LEVELS[level]?.adds || []).slice(0, 80)) { if (!op || !known(op.add)) continue; const o = spawn(op.add, op.c); place(o, op); o.position.y += ground(o.position.x, o.position.z); owned.add(o); if (o.userData.solid) P.solid(o); ed.extra.push({ o, add: op.add, c: isHex(op.c) ? op.c : null, lv: 1 }); } }
  const banner = document.createElement('div'); banner.style.cssText = 'position:fixed;left:0;right:0;top:22%;text-align:center;font:700 clamp(28px,6vw,64px) Barlow,sans-serif;color:#fff;text-shadow:0 2px 24px rgba(0,0,0,.7);letter-spacing:-.02em;pointer-events:none;opacity:0;transition:opacity .35s;z-index:3'; document.body.append(banner); let bannerOff = 0;
  const announce = s => { banner.textContent = s; banner.style.opacity = '1'; clearTimeout(bannerOff); bannerOff = setTimeout(() => { banner.style.opacity = '0'; }, 2400); };
  function nextLevel() { if (level + 1 >= LEVELS.length) return g.win(LEVELS.length > 1 ? 'Every level cleared.' : 'You reached the finish.'); loadLevel(level + 1); const o = chase?.o; if (o && startAt) { o.position.copy(startAt.p); o.rotation.y = startAt.r; if (o.userData.drive) Object.assign(o.userData.drive, { v: 0, h: startAt.r, vy: 0 }); follow.set(0, 0, 0); } sound.play('win'); g.flash('#ffffff', .4); announce(`Level ${level + 1}${LEVELS[level]?.name ? ': ' + String(LEVELS[level].name).slice(0, 30) : ''}`); say('level', { n: level + 1 }); try { cfg.onLevel?.(level + 1, g); } catch {} }
  // what a placed thing does when the player touches it
  function touch(dt) { const pl = chase?.o || camBody; if (!pl) return; for (const e of ed.extra) { const o = e.o, u = o.userData; if (!u.does || o.parent !== owned) continue; u.cool = Math.max(0, (u.cool || 0) - dt); if (u.cool > 0 || (world.name === 'orbit' ? pl.position.distanceTo(o.position) : Math.hypot(pl.position.x - o.position.x, pl.position.z - o.position.z)) > u.reach || Math.abs(pl.position.y - o.position.y) > u.reach + 8) continue;
    if (u.does === 'finish') { u.cool = 2; return nextLevel(); }
    if (u.does === 'collect') { const n = u.amount || 10; g.score = score + n; g.burst(o.position, '#ffe08a', 26, 10); g.pop(o.position, '+' + n, '#ffe08a'); sound.play('pick'); owned.remove(o); }
    if (u.does === 'heal') { g.health = hp + (u.amount || 25); g.burst(o.position, '#7dffb0', 26, 9); g.pop(o.position, '+' + (u.amount || 25) + ' HP', '#7dffb0'); sound.play('pick'); owned.remove(o); }
    if (u.does === 'hurt') { u.cool = 1; g.burst(o.position, '#ff6a4a', 24, 12); sound.play('hit'); g.health = hp - (u.amount || 15); }
    if (u.does === 'boost') { u.cool = 1.5; const dv = pl.userData.drive; if (dv) dv.v = dv.max * 1.9; g.burst(o.position, '#9fe0ff', 24, 14); sound.play('gate'); g.shake(.3); } } }
  const r3 = v => Math.round(v * 100) / 100, layoutNow = () => { const ops = []; ed.base.forEach((o, i) => { const a = ed.orig[i]; if (o.parent !== owned) return void ops.push({ i, del: 1, m: o.userData.model || null }); if (o.position.distanceTo(new THREE.Vector3(...a.p)) > .02 || Math.abs(o.rotation.y - a.r) > .002 || Math.abs(o.scale.x - a.s) > .002) ops.push({ i, m: o.userData.model || null, from: [r3(a.p[0]), r3(a.p[2])], p: o.position.toArray().map(r3), r: r3(o.rotation.y), s: r3(o.scale.x) }); }); for (const e of ed.extra) if (e.o.parent === owned && !e.lv) ops.push({ add: e.add, c: e.c, p: e.o.position.toArray().map(r3), r: r3(e.o.rotation.y), s: r3(e.o.scale.x) }); return ops; };
  const levelAdds = () => ed.extra.filter(e => e.lv && e.o.parent === owned).map(e => ({ add: e.add, c: e.c, p: [r3(e.o.position.x), r3(e.o.position.y - ground(e.o.position.x, e.o.position.z)), r3(e.o.position.z)], r: r3(e.o.rotation.y), s: r3(e.o.scale.x) }));
  const halo = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .95, depthTest: false, fog: false, toneMapped: false, side: THREE.DoubleSide })); halo.renderOrder = 10; halo.visible = false; if (editing) scene.add(halo);
  const told = () => { say('layout', { ops: layoutNow(), adds: levelAdds(), level }); const o = ed.sel; say('picked', o ? { model: o.userData.model || 'object', label: o.userData.label || null, does: o.userData.does || null, amount: o.userData.amount || 0, x: r3(o.position.x), z: r3(o.position.z) } : { model: null }); };
  const pick = o => { ed.sel = o; told(); };
  if (editing) {
    // The editor only draws when something changes, plus a few frames a second so the cast keeps breathing. It leaves out the costliest effect and redraws shadows when things move.
    quality(Math.max(1, START_Q)); renderer.setPixelRatio(Math.min(fullRatio, START_Q > 2 ? 1 : 1.25)); fw = 0; renderer.shadowMap.autoUpdate = false; ed.wake(2500); arrived = () => { ed.wake(1200); ed.shade = true; boxes = new WeakMap(); };
    const ray = new THREE.Raycaster(), ndc = e => new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), cv = renderer.domElement, UP = new THREE.Vector3(0, 1, 0), V3 = THREE.Vector3; let boxes = new WeakMap();
    // what the pointer is on. Each piece is tested by its box first and then by its real shape, and floors, light pools and glows are not pieces.
    const boxOf = o => { const k = `${o.position.x},${o.position.y},${o.position.z},${o.rotation.y},${o.scale.x},${o.children.length}`, c = boxes.get(o); if (c?.k === k) return c; let real = false; o.traverse(n => { if (n.isMesh && !(n.material?.transparent && n.material.depthWrite === false)) real = true; }); const b = o.userData.hd ? new THREE.Box3(new V3(o.position.x - .55, o.position.y, o.position.z - .55), new V3(o.position.x + .55, o.position.y + 2, o.position.z + .55)) : new THREE.Box3().setFromObject(o), z = b.getSize(new V3()), e = { k, b, ok: real && !b.isEmpty() && !(Math.max(z.x, z.z) > 16 && z.y < 2.6) && Math.max(z.x, z.z) < 90 }; boxes.set(o, e); return e; };
    const under = e => { ray.setFromCamera(ndc(e), camera); let best = null, near = Infinity; const list = []; for (const o of owned.children) { if (!o.visible || o.isSprite || o.isLight) continue; const b = boxOf(o); if (!b.ok) continue; const p = ray.ray.intersectBox(b.b, new V3()); if (p) list.push([p.distanceTo(ray.ray.origin), o]); } list.sort((a, b) => a[0] - b[0]); for (const [d, o] of list) { if (d >= near) break; if (o.userData.hd) { best = o; near = d; continue; } const h = ray.intersectObject(o, true).find(x => x.object.isMesh && x.object.visible); if (h && h.distance < near) { best = o; near = h.distance; } } return best; };
    const ring = halo.clone(); ring.material = halo.material.clone(); ring.material.opacity = .45; scene.add(ring); ed.ring = ring; const cursor = () => { const d = ed.drag; cv.style.cursor = d?.moved ? 'grabbing' : ed.tool === 'look' ? 'grab' : ed.hover ? ed.tool === 'move' && ed.hover === ed.sel ? 'move' : 'pointer' : 'default'; }; ed.cursor = cursor;
    const seen = () => say('eye', { eye: [r3(ed.yaw), r3(ed.pitch), r3(ed.dist), r3(ed.target.x), r3(ed.target.z)] }), flat = (e, y) => { ray.setFromCamera(ndc(e), camera); return ray.ray.intersectPlane(new THREE.Plane(UP, -y), new V3()); }, zoom = k => { ed.dist = clamp(ed.dist * k, 8, 260); }, fingers = new Map(); let hovering = null;
    // A click picks. A drag looks around, whatever is under the pointer. Only the Move tool moves a piece, and only the one that is already picked.
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => { ed.wake(); cv.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e); if (fingers.size === 2) { const [a, b] = [...fingers.values()]; ed.drag = { kind: 'pinch', moved: true, gap: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; return; }
      const hit = ed.tool === 'look' ? null : under(e), pan = e.button === 1 || e.button === 2 || e.shiftKey, mine = !pan && ed.tool === 'move' && hit && hit === ed.sel, at = mine ? flat(e, hit.position.y) : null; if (e.button === 1) e.preventDefault(); ed.drag = { kind: pan ? 'pan' : at ? 'move' : 'look', hit, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, dx: at ? hit.position.x - at.x : 0, dz: at ? hit.position.z - at.z : 0, lift: mine && world.name !== 'orbit' ? hit.position.y - ground(hit.position.x, hit.position.z) : 0, ly: hit?.position.y }; });
    const slide = (dx, dy) => { const k = ed.dist * .0016; ed.target.x -= (Math.cos(ed.yaw) * dx + Math.sin(ed.yaw) * dy) * k; ed.target.z -= (-Math.sin(ed.yaw) * dx + Math.cos(ed.yaw) * dy) * k; ed.target.x = clamp(ed.target.x, -300, 300); ed.target.z = clamp(ed.target.z, -300, 300); };
    cv.addEventListener('pointermove', e => { const d = ed.drag; if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e);
      if (!d) { if (e.pointerType === 'touch' || hovering) { hovering = e; return; } hovering = e; requestAnimationFrame(() => { const h = hovering; hovering = null; if (!h || ed.drag) return; const o = ed.tool === 'look' ? null : under(h); if (o !== ed.hover) { ed.hover = o; ed.wake(120); } cursor(); }); return; }
      ed.wake(); if (d.kind === 'pinch') { if (fingers.size < 2) return; const [a, b] = [...fingers.values()], gap = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x = (a.clientX + b.clientX) / 2, y = (a.clientY + b.clientY) / 2; zoom(d.gap / Math.max(20, gap)); slide(x - d.x, y - d.y); d.gap = Math.max(20, gap); d.x = x; d.y = y; return; }
      if (!d.moved) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < (e.pointerType === 'touch' ? 9 : 5)) return; d.moved = true; ed.hover = null; d.x = e.clientX; d.y = e.clientY; cursor(); }
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; if (d.kind === 'look') { ed.yaw -= dx * .006; ed.pitch = clamp(ed.pitch + dy * .005, .12, 1.45); return; } if (d.kind === 'pan') return slide(dx, dy);
      const o = ed.sel, p = o && flat(e, d.ly); if (!p) return; o.position.x = clamp(p.x + d.dx, -300, 300); o.position.z = clamp(p.z + d.dz, -300, 300); if (world.name !== 'orbit') o.position.y = ground(o.position.x, o.position.z) + d.lift; ed.shade = true; });
    const drop = e => { fingers.delete(e.pointerId); const d = ed.drag; if (!d) return; ed.drag = null; ed.wake(); if (e.type === 'pointerup' && !d.moved && d.kind !== 'pan' && ed.tool !== 'look') { if (d.hit !== ed.sel) pick(d.hit); } else if (d.moved && d.kind === 'move') told(); else if (d.moved) seen(); cursor(); }; cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop); cv.addEventListener('pointerleave', () => { if (ed.hover) { ed.hover = null; ed.wake(120); } });
    let wheeled = 0; cv.addEventListener('wheel', e => { e.preventDefault(); ed.wake(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * .0011)); clearTimeout(wheeled); wheeled = setTimeout(seen, 250); }, { passive: false });
    const drop3 = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.5, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, fog: false, toneMapped: false })); drop3.visible = false; drop3.renderOrder = 9; scene.add(drop3);
    const groundAt = () => { const p = ray.ray.origin.clone(), d = ray.ray.direction; if (world.name === 'orbit') { const v = new THREE.Vector3(); return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v) ? v : null; } for (let i = 0; i < 600; i++) { p.addScaledVector(d, .5 + i * .004); if (p.y <= ground(p.x, p.z)) return Math.abs(p.x) < 300 && Math.abs(p.z) < 300 ? p : null; } return null; };
    const putNew = (model, color, x, z) => { const n = spawn(model, color); n.position.set(x, ground(x, z), z); owned.add(n); ed.extra.push({ o: n, add: model, c: isHex(color) ? color : null, lv: 1 }); return n; };
    const act = (op, d = {}) => { const o = ed.sel; ed.wake(700); ed.shade = true;
      if (op === 'tool') { ed.tool = ['select', 'move', 'look'].includes(d.v) ? d.v : 'move'; ed.hover = null; return cursor(); }
      if (op === 'eye') { if (Array.isArray(d.eye) && d.eye.length === 5 && d.eye.every(fin)) { ed.yaw = d.eye[0]; ed.pitch = clamp(d.eye[1], .12, 1.45); ed.dist = clamp(d.eye[2], 8, 260); ed.target.x = clamp(d.eye[3], -300, 300); ed.target.z = clamp(d.eye[4], -300, 300); } return; }
      // puts every piece back to a state the Studio kept: this is how undo and redo work
      if (op === 'restore') { ed.sel = null; ed.hover = null; ed.base.forEach((b, i) => { const w = ed.orig[i]; if (b.parent !== owned) owned.add(b); b.position.fromArray(w.p); b.rotation.y = w.r; b.scale.setScalar(w.s); }); for (const op2 of (Array.isArray(d.ops) ? d.ops : []).slice(0, 300)) { const b = op2 && typeof op2.add !== 'string' && ed.base[op2.i]; if (!b) continue; if (op2.del) owned.remove(b); else place(b, op2); } if (!LEVELS.length) LEVELS.push({ adds: [] }); LEVELS[level].adds = Array.isArray(d.adds) ? d.adds : []; loadLevel(level); return told(); }
      if (op === 'item' && typeof d.slug === 'string' && d.spec && typeof d.spec === 'object') { ITEMS[d.slug] = d.spec; for (const e of ed.extra) if (e.add === 'x:' + d.slug && e.o.parent === owned) { const n = buildItem(d.slug); n.position.copy(e.o.position); n.rotation.y = e.o.rotation.y; n.scale.copy(e.o.scale); owned.remove(e.o); owned.add(n); if (ed.sel === e.o) ed.sel = n; e.o = n; } if (!d.place) return told(); d = { ...d, model: 'x:' + d.slug }; op = 'add'; }
      if (op === 'add') { if (!known(d.model) || ed.extra.filter(e => e.lv).length >= 80) return; if (!LEVELS.length) LEVELS.push({ adds: [] }); const far = Math.min(14, ed.dist * .3), busy = (x, z) => ed.extra.some(e => e.o.parent === owned && Math.hypot(e.o.position.x - x, e.o.position.z - z) < 3); let x = ed.target.x - Math.sin(ed.yaw) * far, z = ed.target.z - Math.cos(ed.yaw) * far; for (let i = 0; i < 12 && busy(x, z); i++) { x += Math.cos(ed.yaw) * 5; z -= Math.sin(ed.yaw) * 5; } return pick(putNew(d.model, d.color, x, z)); }
      if (op === 'drop-at') { if (!known(d.model)) return; ray.setFromCamera(new THREE.Vector2(d.x * 2 - 1, -d.y * 2 + 1), camera); const w = groundAt(); if (!w || ed.extra.filter(e => e.lv).length >= 80) return; if (!LEVELS.length) LEVELS.push({ adds: [] }); const n = putNew(d.model, d.color, w.x, w.z); return pick(n); }
      // several pieces at once, laid out around the player: the Studio's agent places things with this
      if (op === 'spread' && Array.isArray(d.list)) { if (!LEVELS.length) LEVELS.push({ adds: [] }); const cx = ed.target.x, cz = ed.target.z, fx = -Math.sin(ed.yaw), fz = -Math.cos(ed.yaw), rx = -fz, rz = fx, taken = ed.extra.filter(e => e.o.parent === owned).map(e => [e.o.position.x, e.o.position.z, 1.6]); let last = null;
        for (const it of d.list.slice(0, 5)) { if (!known(it.model)) continue; const n = clamp(it.n | 0, 1, 10); for (let i = 0; i < n; i++) { if (ed.extra.filter(e => e.lv).length >= 80) break; const o = putNew(it.model, it.color, cx, cz), b = new THREE.Box3().setFromObject(o), w = clamp(o.userData.hd ? 1.4 : o.userData.wide || Math.max(b.max.x - b.min.x, b.max.z - b.min.z) || 0, 1.4, 16), r = Math.max(w * .55, it.big || 0), gap = r * 2 + .8, mid = i - (n - 1) / 2;
            let a = 0, f = 9 + r, s = 0; if (it.where === 'around') { const R = Math.max(11 + r, n * gap / 6.283), t = i / n * 6.283 + .4; f = Math.cos(t) * R; s = Math.sin(t) * R; } else if (it.where === 'left' || it.where === 'right') { f = mid * gap + 3; s = (it.where === 'left' ? -1 : 1) * (8 + r); } else if (it.where === 'behind') { f = -(8 + r); s = mid * gap; } else if (it.where === 'scattered') { const t = rand(6.283), R = rand(7 + r, 22 + r); f = Math.cos(t) * R; s = Math.sin(t) * R; } else s = mid * gap;
            let x, z; for (let k = 0; k < 40; k++) { x = cx + fx * f + rx * s; z = cz + fz * f + rz * s; if (!taken.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + r)) break; if (it.where === 'scattered') { const t = rand(6.283), R = rand(7 + r, 24 + k * .5 + r); f = Math.cos(t) * R; s = Math.sin(t) * R; } else { const l = Math.hypot(f, s) || 1; f += f / l * 1.5; s += s / l * 1.5; } }
            taken.push([x, z, r]); o.position.set(x, ground(x, z), z); o.rotation.y = Math.atan2(x - cx, z - cz); last = o; } } return last ? pick(last) : told(); }
      if (op === 'hover') { ray.setFromCamera(new THREE.Vector2(d.x * 2 - 1, -d.y * 2 + 1), camera); const w = d.off ? null : groundAt(); drop3.visible = !!w; if (w) drop3.position.set(w.x, ground(w.x, w.z) + .08, w.z); return; }
      if (op === 'level') { if (LEVELS[level]) LEVELS[level].adds = levelAdds(); const n = clamp(d.n | 0, 0, 7); while (LEVELS.length <= n) LEVELS.push({ adds: [] }); if (d.cut) LEVELS.length = Math.max(1, Math.min(LEVELS.length, d.cut | 0)); ed.sel = null; loadLevel(n); return told(); }
      if (op === 'view') { const v = { top: [ed.yaw, 1.45], side: [Math.PI / 2, .16], front: [0, .16], angle: [.6, .75] }[d.v]; if (v) { ed.yaw = v[0]; ed.pitch = v[1]; } return; }
      if (!o) return; const mine = ed.extra.find(e => e.o === o);
      if (op === 'copy') { if (!mine || ed.extra.filter(e => e.lv).length >= 80) return; const n = putNew(mine.add, mine.c, o.position.x + 4, o.position.z + 4); n.rotation.y = o.rotation.y; n.scale.copy(o.scale); return pick(n); }
      if (op === 'paint' && mine && isHex(d.color)) { const n = spawn(mine.add, d.color); n.position.copy(o.position); n.rotation.y = o.rotation.y; n.scale.copy(o.scale); owned.remove(o); owned.add(n); mine.o = n; mine.c = d.color; drop3.visible = false; return pick(n); } if (op === 'focus') { ed.target.copy(o.position); return; } if (op === 'rotate') o.rotation.y += Math.PI / 12 * (d.k || 1); if (op === 'scale') o.scale.setScalar(clamp(o.scale.x * (d.k > 0 ? 1.15 : .87), .1, 12)); if (op === 'delete') { owned.remove(o); ed.sel = null; } if (op === 'drop') ed.sel = null; told(); };
    addEventListener('message', e => { const d = e.data || {}; if (d.ggs === 'edit') act(d.op, d); });
    addEventListener('keydown', e => { ed.wake(); if (e.ctrlKey || e.metaKey) { if (e.code === 'KeyZ' || e.code === 'KeyY') { e.preventDefault(); say('key', { k: e.code === 'KeyY' || e.shiftKey ? 'redo' : 'undo' }); } return; } const tl = { KeyV: 'select', KeyM: 'move', KeyH: 'look' }[e.code]; if (tl) { act('tool', { v: tl }); return say('key', { k: tl }); } if (e.code === 'KeyR') act('rotate', { k: e.shiftKey ? -1 : 1 }); if (e.code === 'Equal' || e.code === 'NumpadAdd') act('scale', { k: 1 }); if (e.code === 'Minus' || e.code === 'NumpadSubtract') act('scale', { k: -1 }); if (e.code === 'Delete' || e.code === 'Backspace') act('delete'); if (e.code === 'Escape') act('drop'); if (e.code === 'KeyC') act('copy'); if (e.code === 'KeyF') act('focus'); });
  }
  const ASSETS = typeof self.__ggs?.assets === 'string' ? self.__ggs.assets : '/assets/', gltfs = {};
  // pictures a game can show: art made for this game comes first, then the shared assets
  const ARTS = self.__ggs?.art && typeof self.__ggs.art === 'object' ? self.__ggs.art : {}, artUrl = n => /^[a-z0-9-]{1,40}$/.test(String(n)) ? (typeof ARTS[n] === 'string' ? ARTS[n] : `${ASSETS}${n}.png`) : null; let stageCam = null;
  // removes the flat background a character was drawn on (whatever colour its corners are) and trims the picture to the character
  const cutOut = im => { const k = Math.min(1, 900 / im.height), w = Math.round(im.width * k), h = Math.round(im.height * k), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h); const d = x.getImageData(0, 0, w, h), p = d.data, key = [0, 0, 0];
    for (const [cx, cy] of [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]]) { const i = (cy * w + cx) * 4; key[0] += p[i] / 4; key[1] += p[i + 1] / 4; key[2] += p[i + 2] / 4; }
    let x0 = w, y0 = h, x1 = 0, y1 = 0; for (let i = 0, n = 0; i < p.length; i += 4, n++) { const dist = Math.hypot(p[i] - key[0], p[i + 1] - key[1], p[i + 2] - key[2]); if (p[i + 3] < 40 || dist < 70) p[i + 3] = 0; else { if (dist < 110) p[i + 3] = Math.round(255 * (dist - 70) / 40); const px = n % w, py = (n / w) | 0; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; } }
    if (x1 <= x0 || y1 <= y0) { x.putImageData(d, 0, 0); return c; } const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; x.putImageData(d, 0, 0); o.getContext('2d').drawImage(c, -x0, -y0); return o; };
  const labels = new Map(), veil = document.createElement('div'); veil.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;z-index:1'; document.body.append(veil);
  const ringGeo = new THREE.RingGeometry(.82, 1, 48).rotateX(-Math.PI / 2);
  const g = {
    THREE, scene: owned, camera, input, rand, clamp, models, size: SIZE,
    get t() { return t; }, demo: q.includes('demo'), get world() { return world.name; }, setWorld,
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
          o.rotation.set(s.pitch, s.h, -input.x * .6 * Math.min(1, s.v / max), 'YXZ'); if (ud.jet) { if (ud.jet.geometry.type === 'TorusGeometry') ud.jet.rotation.z += s.v * dt; else ud.jet.scale.y = .5 + s.v / max * .7 + Math.random() * .2; }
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
    burst(p, c = '#ffb06a', n = 24, v = 12) { const smoke = n <= 2; for (let i = 0; i < n && bits.length < 320; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft(), color: col(c).multiplyScalar(smoke ? .8 : 2.6), transparent: true, depthWrite: false, opacity: smoke ? .32 : 1, blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: smoke })); m.position.copy(p.position || p); m.position.y += smoke ? .2 : .6; const s = smoke ? rand(.7, 1.4) : rand(.15, .55); m.scale.setScalar(s); owned.add(m); const life = smoke ? rand(.8, 1.6) : rand(.35, 1); bits.push({ m, s, smoke, life, full: life, v: new THREE.Vector3().randomDirection().multiplyScalar(rand(v * .3, v)) }); if (smoke) bits.at(-1).v.y = Math.abs(bits.at(-1).v.y) * .5; } if (n > 20) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft(), color: col(c).multiplyScalar(3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); m.position.copy(p.position || p); owned.add(m); bits.push({ m, s: n * .12, flash: true, life: .22, full: .22, v: new THREE.Vector3() }); if (world.name !== 'orbit') { const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col(c).multiplyScalar(2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })), q = p.position || p; r.position.set(q.x, world.heightAt(q.x, q.z) + .3, q.z); owned.add(r); bits.push({ m: r, s: 1, ring: true, life: .45, full: .45, v: new THREE.Vector3(), keep: true }); } } },
    shake: (k = .5) => { shake = Math.max(shake, k); }, sound: n => sound.play(n),
    // looks
    mat: (c = '#cccccc', o) => mat(c, o && typeof o === 'object' ? { roughness: num(o.roughness, .5, 0, 1), metalness: num(o.metalness, .1, 0, 1) } : {}), metal: (c, r) => metal(c, r), glow: (c = '#ffffff', power = 2.2) => glow(c, clamp(+power || 2.2, .2, 8)),
    beacon(c = '#ffd27a', h = 46) { const o = new THREE.Group(), k = col(c).multiplyScalar(1.5), b = { color: k, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide, toneMapped: false }, pole = new THREE.Mesh(new THREE.CylinderGeometry(.14, .34, h, 12, 1, true).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ ...b, opacity: .3 })), halo = new THREE.Mesh(new THREE.CylinderGeometry(.5, 1.1, h * .4, 12, 1, true).translate(0, h / 5, 0), new THREE.MeshBasicMaterial({ ...b, opacity: .045 })), ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...b, opacity: .8 })); ring.position.y = .25; o.add(pole, halo, ring); live.push(tt => { if (!o.parent) return false; const q = (tt * .8) % 1; ring.scale.setScalar(1 + q * 1.8); ring.material.opacity = .6 * (1 - q); pole.material.opacity = .24 + .07 * Math.sin(tt * 3); }); return o; },
    pop(p, s, c = '#ffffff', k = 1) { const key = String(s).slice(0, 18) + c; let tex = labels.get(key); if (!tex) { if (labels.size > 60) { labels.forEach(x => x.dispose()); labels.clear(); } const cv = document.createElement('canvas'); cv.width = 384; cv.height = 96; const x = cv.getContext('2d'); x.font = '700 64px Barlow, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 9; x.strokeStyle = 'rgba(0,0,0,.55)'; x.strokeText(String(s).slice(0, 18), 192, 50); x.fillStyle = hex(c, '#ffffff'); x.fillText(String(s).slice(0, 18), 192, 50); tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; labels.set(key, tex); } if (bits.length > 330) return; const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false })); m.position.copy(p.position || p); m.position.y += 2.4 * k; m.renderOrder = 9; owned.add(m); bits.push({ m, s: k, label: true, life: 1.1, full: 1.1, v: new THREE.Vector3(0, 3.2 * k, 0) }); },
    trail(o, c = '#9fe0ff', size = .5) { const last = new THREE.Vector3(NaN), k = col(c).multiplyScalar(2.2); live.push(() => { if (!o.parent) return false; if (!(last.distanceTo(o.position) < .7 * size + .35) && bits.length < 300) { last.copy(o.position); const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft(), color: k, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); m.position.copy(o.position); m.position.y += .5; m.scale.setScalar(size); owned.add(m); bits.push({ m, s: size, life: .55, full: .55, v: new THREE.Vector3() }); } }); return o; },
    light(o, c = '#ffffff', power = 40, reach = 22) { if (lights >= 5) return o; lights++; const l = new THREE.PointLight(c, clamp(+power || 40, 1, 400) * .3, clamp(+reach || 22, 2, 80), 1.2); l.position.y = 3.2; o.add(l); return o; },
    flash(c = '#ffffff', k = .35) { veil.style.transition = 'none'; veil.style.background = hex(c, '#ffffff'); veil.style.opacity = String(clamp(+k || .35, 0, .8)); requestAnimationFrame(() => { veil.style.transition = 'opacity .45s'; veil.style.opacity = '0'; }); },
    // prepared art: detailed models and pictures the site hosts under /assets. The group comes back at once and fills in when the file arrives.
    // ---- fighting games: drawn characters on a side-on stage, high above the world so nothing else is in view ----
    // sprite(name, height): a drawn character standing at y = 0, facing right. Its plain background is cut out when the picture loads.
    sprite(name, h = 4) { const holder = new THREE.Group(), url = artUrl(name); holder.userData.model = 'sprite:' + name; if (!url) return holder;
      const mat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: .35, side: THREE.DoubleSide, toneMapped: false, fog: false, opacity: 0 }), m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), mat); m.scale.set(h * .6, h, 1); holder.add(m); holder.userData.body = m;
      new THREE.ImageLoader().setCrossOrigin('anonymous').load(url, im => { try { const c = cutOut(im), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; mat.map = t; mat.opacity = 1; mat.needsUpdate = true; m.scale.set(h * c.width / c.height, h, 1); holder.userData.loaded = true; } catch {} }, undefined, () => {});
      return holder; },
    // fighter(name, height): one of the kit's drawn fighters ('kira', 'dax'), facing right, with a picture for each move. act('punch' | 'kick' | 'hit' | 'ko') plays a move, step(dt) animates it every tick, face(-1) turns it round.
    fighter(name, h = 5.4) { const holder = new THREE.Group(), rig = new THREE.Group(), tex = {}, POSES = ['idle', 'punch', 'kick', 'hit'], who = ['kira', 'dax'].includes(name) ? name : 'kira', geo = new THREE.PlaneGeometry(1.6, 1).translate(0, .5, 0), skin = () => new THREE.MeshBasicMaterial({ transparent: true, alphaTest: .05, side: THREE.DoubleSide, toneMapped: false, fog: false, opacity: 0, depthWrite: false });
      const mat = skin(), body = new THREE.Mesh(geo, mat), shade = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .45, depthWrite: false, fog: false })), S = h * 1.28; body.scale.set(S, S, 1); shade.scale.set(h * .3, 1, h * .09); shade.position.y = .03; body.renderOrder = 4; shade.renderOrder = 3; rig.add(body); holder.add(shade, rig); holder.userData.model = 'fighter:' + who;
      const LEN = { punch: .3, kick: .46, hit: .32, ko: 1.1 }, trail = []; let move = '', left = 0, clock = Math.random() * 6, dir = 1;
      const show = p => { if (tex[p] && mat.map !== tex[p]) { mat.map = tex[p]; mat.opacity = 1; mat.needsUpdate = true; } };
      for (const p of POSES) new THREE.ImageLoader().setCrossOrigin('anonymous').load(`${ASSETS}fighter-${who}-${p}.webp`, im => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; tex[p] = t; if (p === 'idle' && !move) show('idle'); }, undefined, () => {});
      const ghost = () => { if (!mat.map) return; const m = new THREE.Mesh(geo, skin()); m.material.map = mat.map; m.material.opacity = .4; m.material.color.set(who === 'dax' ? '#58b8ff' : '#ff6a6a'); m.scale.copy(body.scale); m.position.copy(rig.position); m.position.z = -.05; m.renderOrder = 3; m.rotation.copy(rig.rotation); holder.add(m); trail.push(m); };
      holder.face = d => { dir = d < 0 ? -1 : 1; holder.scale.x = dir; return holder; };
      holder.act = m => { if (!LEN[m]) return holder; move = m; left = LEN[m]; if (m !== 'hit') ghost(); return holder; };
      Object.defineProperty(holder, 'busy', { get: () => left > 0 }); Object.defineProperty(holder, 'striking', { get: () => (move === 'punch' || move === 'kick') && left > 0 && left < LEN[move] * .72 && left > LEN[move] * .3 });
      holder.step = dt => { clock += dt; for (let i = trail.length; i--;) { const m = trail[i]; m.material.opacity -= dt * 2.4; if (m.material.opacity <= 0) { holder.remove(m); m.material.dispose(); trail.splice(i, 1); } }
        if (left > 0) left -= dt; else if (move && move !== 'ko') move = ''; const k = move ? clamp(1 - left / LEN[move], 0, 1) : 0; let px = 0, py = 0, rz = 0, sx = 1, sy = 1;
        if (!move) { const b = Math.sin(clock * 7); show('idle'); py = Math.abs(b) * .07; sy = 1 + b * .012; sx = 1 - b * .01; }
        else if (move === 'hit') { const e = Math.sin(Math.PI * Math.min(1, k * 1.2)); show('hit'); px = -.5 * e; rz = .1 * e; sx = 1 + .05 * e; }
        else if (move === 'ko') { const e = Math.min(1, k * 1.5); show('hit'); px = -2.2 * e; py = Math.sin(Math.PI * e) * 1.3; rz = e * 1.45; }
        else { const wind = k < .2, e = wind ? k / .2 : k < .75 ? 1 : 1 - (k - .75) / .25; show(wind || k > .86 ? 'idle' : move); if (wind) { px = -.45 * e; sx = 1 - .07 * e; sy = 1 + .04 * e; rz = .06 * e; } else { const pop = Math.max(0, 1 - (k - .2) / .18); px = (move === 'kick' ? .7 : 1) * e; sx = 1 + .12 * pop; sy = 1 - .05 * pop; rz = -.03 * e; if (k < .5 && trail.length < 4 && Math.random() < .5) ghost(); } }
        rig.position.set(px, py, 0); rig.rotation.z = rz; rig.scale.set(sx, sy, 1); };
      return holder; },
    // stage(name): a fighting stage with a painted backdrop and a fixed side-on camera. add(object, x) puts something on the fight line, follow(x) moves the camera, at(x, y) is a point in the world for effects.
    stage(name, o = {}) { const Y = 320, root = new THREE.Group(), half = num(o.half, 9, 4, 14), H = 17.5, W = H * 21 / 9, url = artUrl(name); root.position.set(0, Y, 0);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: '#15131d', toneMapped: false, fog: false })); back.position.set(0, 3.78, -6); root.add(back); const under = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, 20), new THREE.MeshBasicMaterial({ color: '#07060b', toneMapped: false, fog: false })); under.position.set(0, 3.78 - H / 2 - 9.9, -6.02); root.add(under);
      if (url) new THREE.ImageLoader().setCrossOrigin('anonymous').load(url, im => { const t = new THREE.Texture(im); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; back.material.map = t; back.material.color.set('#fff'); back.material.needsUpdate = true; }, undefined, () => {});
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: o.floor || '#17151f', roughness: .28, metalness: .55, transparent: true, opacity: .7, fog: false })); floor.position.set(0, 0, 5); floor.receiveShadow = true; root.add(floor);
      for (const [c, x] of [[o.glowA || '#4fd8ff', -9], [o.glowB || '#ff4fa3', 9]]) { const l = new THREE.PointLight(c, 26, 40, 1.6); l.position.set(x, 6, 5); root.add(l); } const key = new THREE.DirectionalLight('#fff4e6', .3); key.position.set(3, 10, 12); key.target.position.set(0, 2, 0); root.add(key, key.target);
      owned.add(root); stageCam = { x: 0, want: 0, y: Y, half, t: 0, bloom: bloom.strength }; bloom.strength = Math.min(bloom.strength, .22);
      return { half, add(ob, x = 0, y = 0) { ob.position.set(x, y, 0); root.add(ob); return ob; }, remove(ob) { root.remove(ob); }, follow(x) { stageCam.want = clamp(num(x, 0, -99, 99), -4.5, 4.5); }, at(x, y = 2) { return new THREE.Vector3(x, Y + y, .4); } }; },
    // versus('Kira', 'Dax') puts two health bars on screen and returns a function: set(left, right), each 0..100.
    versus(a, b) { let el = $('.vs'); if (!el) { el = document.createElement('div'); el.className = 'vs'; el.innerHTML = '<div><span></span><b><i></i></b></div><em>VS</em><div><span></span><b><i></i></b></div>'; ($('.hud') || hud).append(el); } const [l, r] = el.querySelectorAll('div'); l.querySelector('span').textContent = String(a).slice(0, 16); r.querySelector('span').textContent = String(b).slice(0, 16); return (x, y) => { l.querySelector('i').style.width = clamp(num(x, 0, 0, 100), 0, 100) + '%'; r.querySelector('i').style.width = clamp(num(y, 0, 0, 100), 0, 100) + '%'; }; },
    asset(name, o = {}) { const holder = new THREE.Group(); holder.userData.model = 'asset:' + name; if (!/^[a-z0-9-]{1,40}$/.test(String(name))) return holder;
      (gltfs[name] ||= new Promise((ok, no) => { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); l.load(typeof ARTS[name] === 'string' ? ARTS[name] : `${ASSETS}${name}.glb`, ok, undefined, no); })).then(gl => { const body = cloneRig(gl.scene), clips = gl.animations || []; if (clips.length) { body.traverse(n => { if (n.isSkinnedMesh) n.frustumCulled = false; }); }
        const bb = new THREE.Box3().setFromObject(body), sz = bb.getSize(new THREE.Vector3()), k = o.height ? o.height / (sz.y || 1) : (o.size || 4) / (Math.max(sz.x, sz.y, sz.z) || 1), wrap = new THREE.Group(); body.position.set(-(bb.min.x + bb.max.x) / 2, o.center ? -(bb.min.y + bb.max.y) / 2 : -bb.min.y, -(bb.min.z + bb.max.z) / 2); wrap.add(body); wrap.scale.setScalar(k); wrap.rotation.y = num(o.turn, 0, -7, 7); body.traverse(n => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; if (n.material) n.material.envMapIntensity = 1.1; } }); holder.add(wrap); holder.userData.loaded = true;
        if (clips.length) { const mx = new THREE.AnimationMixer(body), act = mx.clipAction(clips[0]); act.play(); holder.userData.pace = 1; live.push((tt, dt) => { if (!holder.parent) return false; mx.update(dt * (holder.userData.pace ?? 1)); }); } o.ready?.(holder); }).catch(() => { holder.userData.failed = true; o.fallback?.(holder); }); return holder; },
    picture(name, data = false) { const t = new THREE.Texture(); if (!/^[a-z0-9-]{1,40}\.(jpg|png|webp)$/.test(String(name))) return t; new THREE.ImageLoader().setCrossOrigin('anonymous').load(ASSETS + name, im => { t.image = im; t.needsUpdate = true; }); if (!data) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; },
    objective: s => { $('.obj').textContent = s; },
    get score() { return score; }, set score(v) { score = v; $('.score').textContent = ''; $('.score').append(String(Math.round(v))); if (cfg.unit) { const s = document.createElement('small'); s.textContent = cfg.unit; $('.score').append(s); } },
    get health() { return hp; }, set health(v) { if (v < hp) { shake = Math.max(shake, .5); } hp = clamp(v, 0, 100); $('.hp').hidden = false; $('.hp i').style.width = hp + '%'; if (hp <= 0 && state === 'playing') g.lose('Hull gone.'); },
    get level() { return level + 1; }, get levels() { return Math.max(1, LEVELS.length); }, nextLevel: () => { if (state === 'playing') nextLevel(); }, get view() { return cam.view; },
    win: m => end('win', m), lose: m => end('lose', m), get playing() { return state === 'playing'; },
  };
  // placed and added kit pieces are solid by themselves
  const P = pro(g, { input, camera, hud, sound, canvas: renderer.domElement, editing: () => editing, playing: () => state === 'playing', wantLook: () => !!camHook, setCam: (f, b) => { camHook = f; camBody = b; }, live: f => live.push((tt, dt) => f(dt)), slow: (k, s) => { slowK = clamp(k, .02, 1); slowT = s; },
    shake: (p, k) => { if (shake > 0) { p.add(new THREE.Vector3().randomDirection().multiplyScalar(shake * .5 * k)); shake = Math.max(0, shake - 1.6 / 60); } }, fov: (v, dt) => { const w = innerWidth < innerHeight ? v + 12 : v; if (Math.abs(camera.fov - w) > .02) { camera.fov += (w - camera.fov) * Math.min(1, dt * 11); camera.updateProjectionMatrix(); } } });
  for (const k of Object.keys(P)) if (k[0] !== '_') g[k] = P[k]; const plain = g.add; g.add = (o, x, y, z) => { plain(o, x, y, z); if (o.userData.solid) P.solid(o); return o; };
  const overlay = (h, p, b) => { const m = $('.msg'); m.hidden = false; m.style.display = ''; m.innerHTML = '<h1></h1><p></p><button></button>'; m.children[0].textContent = h; m.children[1].textContent = p; m.children[2].textContent = b; m.onclick = () => { sound.on(); play(); }; };
  function end(kind, m) { if (state !== 'playing' || roam) return; state = 'over'; sound.motor(0); sound.play(kind); hud.classList.remove('playing'); say('over', { result: kind, score }); overlay(kind === 'win' ? 'You made it' : 'Game over', `${m || ''} ${score ? `Score ${Math.round(score)}.` : ''}`.trim(), 'Go again'); }
  function reset() { DECKS.length = 0; ticks = []; shots = []; bits = []; scene.remove(owned); owned.clear(); scene.add(owned); P._reset(); camHook = camBody = null; slowK = 1; slowT = 0; for (const a of ALIVE) ALIVE.delete(a); score = 0; hp = 100; chase = null; if (stageCam) bloom.strength = stageCam.bloom; stageCam = null; $('.vs')?.remove(); $('.score').textContent = ''; $('.obj').textContent = ''; $('.hp').hidden = true; $('.hp i').style.width = '100%'; lights = 0; live = []; if (worldKey !== keyOf(cfg.world || 'mars') && !cfg.keepWorld) setWorld(cfg.world || 'mars'); level = 0; setup(g); mow(); if (saved.length || editing || LEVELS.length) applyLayout(); startAt = chase ? { p: chase.o.position.clone(), r: chase.o.rotation.y } : null; }
  // grass and pebbles don't grow through a paved yard
  function mow() { if (!DECKS.length) return; const m = new THREE.Matrix4(); world.root.traverse(n => { if (!n.isInstancedMesh) return; let cut = false; for (let i = 0; i < n.count; i++) { n.getMatrixAt(i, m); const e = m.elements; if (e[13] > -900 && DECKS.some(d => Math.hypot(e[12] - d[2], e[14] - d[3]) < d[1] - .4)) { e[13] = -999; n.setMatrixAt(i, m); cut = true; } } if (cut) n.instanceMatrix.needsUpdate = true; }); }
  function play() { reset(); state = 'playing'; hud.classList.add('playing'); $('.msg').style.display = 'none'; say('start'); window.focus(); sound.music(LIVE.music || null); if (LEVELS.length > 1) announce(`Level 1${LEVELS[0]?.name ? ': ' + String(LEVELS[0].name).slice(0, 30) : ''}`); }
  addEventListener('keydown', e => { if (e.code === 'KeyV' && state === 'playing' && !editing) { cam.view = VIEWS[(VIEWS.indexOf(cam.view) + 1) % 3]; announce({ third: 'Third person', first: 'First person', top: 'Top down' }[cam.view]); } });
  addEventListener('keydown', e => { if (state !== 'playing' && (e.code === 'Enter')) { sound.on(); play(); } });
  addEventListener('pointerdown', () => sound.on(), { once: true });

  reset(); if (editing) { hud.style.display = 'none'; if (chase) ed.target.copy(chase.o.position); told(); } else if (auto) play(); else overlay(cfg.title || 'Ready', cfg.hint || 'WASD or arrows to move. Space to boost. F or click to fire.', 'Play');
  if (!editing && START_Q) quality(START_Q); let last = performance.now(), visible = true, frames = 0; const at = new THREE.Vector3(), eye = new THREE.Vector3();
  addEventListener('message', e => { const d = e.data || {}; if (d.ggs === 'pause') visible = !d.value; if (d.ggs === 'shot') say('shot', { data: renderer.domElement.toDataURL('image/jpeg', .82) }); if (d.ggs === 'set' && cfg.onSet) cfg.onSet(d, g, play); if (d.ggs === 'live') { if (d.camera && typeof d.camera === 'object') Object.assign(cam, d.camera); if ('music' in d) { LIVE.music = d.music; if (state === 'playing') sound.music(d.music); } } });
  // ---- lobbies: the other players of this game, shown where they are. The page around the game passes their positions in; nothing else comes with them. ----
  const roam = q.includes('roam'), NETKINDS = ['rover', 'car', 'pickup', 'kart', 'buggy', 'ship', 'sub', 'runner', 'hero', 'drone'], net = { on: false, you: null, peers: new Map(), t: 0, n: 0 }, ghosts = new THREE.Group(); scene.add(ghosts);
  const nameTag = s => { const c = document.createElement('canvas'); c.width = 384; c.height = 80; const x = c.getContext('2d'); x.font = '600 38px Barlow,Arial,sans-serif'; const w = Math.min(360, x.measureText(s).width + 36); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(192 - w / 2, 10, w, 60); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, 192, 41, 340); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); m.scale.set(3.6, .75, 1); return m; };
  const pill = () => { const el = hud.querySelector('.net'), others = Math.max(0, net.n - 1); el.hidden = !net.on || (!others && !roam); el.textContent = [roam ? 'Free roam' : '', others ? `${others} other${others > 1 ? 's' : ''} here` : ''].filter(Boolean).join(', '); };
  addEventListener('message', e => { const d = e.data; if (!d || e.source !== parent) return;
    if (d.ggs === 'net') { net.on = true; net.you = typeof d.you === 'string' ? d.you : null; pill(); }
    if (d.ggs === 'peers' && Array.isArray(d.peers)) { net.on = true; if (typeof d.you === 'string') net.you = d.you; net.n = d.n | 0; const seen = new Set();
      for (const p of d.peers.slice(0, 16)) { if (!Array.isArray(p) || p[0] === net.you) continue; const id = String(p[0]).slice(0, 12), kind = NETKINDS.includes(p[6]) ? p[6] : 'runner', at = [num(p[2], 0, -5000, 5000), num(p[3], 0, -5000, 5000), num(p[4], 0, -5000, 5000)]; seen.add(id); let gh = net.peers.get(id);
        if (!gh || gh.kind !== kind) { if (gh) ghosts.remove(gh.o); const o = models[kind](), tag = nameTag(String(p[1] || 'Player').replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 14) || 'Player'); tag.position.y = o.userData.limbs ? 2.9 : 3.6; o.add(tag); o.position.set(...at); ghosts.add(o); gh = { o, kind, to: new THREE.Vector3(...at), r: 0, was: new THREE.Vector3(...at), v: 0 }; net.peers.set(id, gh); }
        gh.to.set(...at); gh.r = num(p[5], 0, -100, 100); }
      for (const [id, gh] of net.peers) if (!seen.has(id)) { ghosts.remove(gh.o); net.peers.delete(id); } pill(); } });
  const netTick = (dt, t) => { if (!net.on) return; net.t += dt; const o = chase?.o || camBody; if (net.t > .1 && o) { net.t = 0; say('mp', { p: [r3(o.position.x), r3(o.position.y), r3(o.position.z)], r: r3(o.rotation.y), m: o.userData.model || 'runner' }); }
    for (const gh of net.peers.values()) { const k = 1 - Math.exp(-dt * 10); gh.was.copy(gh.o.position); gh.o.position.lerp(gh.to, k); gh.o.rotation.y += Math.atan2(Math.sin(gh.r - gh.o.rotation.y), Math.cos(gh.r - gh.o.rotation.y)) * k; gh.v += (gh.o.position.distanceTo(gh.was) / Math.max(dt, .001) - gh.v) * Math.min(1, dt * 6); const sp = clamp(gh.v / 9, 0, 1); gh.o.userData.limbs?.forEach((l, i) => { l.rotation.x = Math.sin(t * 11 + (i === 0 || i === 3 ? 0 : Math.PI)) * sp * .85; }); gh.o.userData.wheels?.forEach(w => w.rotateY(-gh.v * dt * 2)); } };
  const film = q.includes('film'); if (film) addEventListener('message', e => { if (e.data?.ggs === 'step') { for (let i = 0, n = e.data.n || 1; i < n; i++) frame(0, 1 / 30, e.data.quick && i < n - 1); say('stepped', { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }); } });
  if (!film) renderer.setAnimationLoop(now => frame(now));
  function frame(now, fixed, blind) {
    if (editing && !fixed) { if (input.x || input.y) ed.wake(200); if (now > ed.busy && now - last < 90 || !visible || document.hidden) return; if (ed.shade || now - ed.shaded > 700) { renderer.shadowMap.needsUpdate = true; ed.shade = false; ed.shaded = now; } }
    const wall = now - last, raw = fixed || Math.min(editing ? .1 : .05, wall / 1000), dt = raw * slowK; last = now; if (slowT > 0) slowT -= raw; else slowK = 1; if (!visible || document.hidden) return; if (innerWidth !== fw || innerHeight !== fh) fit(); t += dt;
    if (state === 'playing') for (const f of ticks) { f(dt, t); if (state !== 'playing') break; }
    if (state === 'playing' && ed.extra.length) touch(dt);
    for (const a of ALIVE) { let n = a; while (n.parent) n = n.parent; if (n === scene) a.userData.live(dt); } P._tick(dt);
    if (live.length) live = live.filter(f => f(t, dt) !== false);
    for (const s of shots) { s.life -= dt; s.m.position.addScaledVector(s.d, s.v * dt); if (s.life <= 0 || s.m.position.y < world.heightAt(s.m.position.x, s.m.position.z)) { s.life = 0; owned.remove(s.m); } } shots = shots.filter(s => s.life > 0);
    for (const b of bits) { b.life -= dt; const k = clamp(b.life / b.full, 0, 1); b.m.position.addScaledVector(b.v, dt); b.v.multiplyScalar(1 - dt * (b.smoke ? 1.4 : 2)); b.m.material.opacity = b.smoke ? k * .32 : b.ring ? k * .7 : b.label ? Math.min(1, k * 2.2) : k; if (b.label) b.m.scale.set(4.4, 1.1, 1).multiplyScalar(b.s).multiplyScalar(1 + follow.distanceTo(b.m.position) * .035); else b.m.scale.setScalar(b.smoke ? b.s * (1 + (1 - k) * 2.6) : b.flash ? b.s * (1.3 - k * .3) : b.ring ? 1 + (1 - k) * 9 : b.s * k); if (b.life <= 0) { owned.remove(b.m); b.m.material.dispose(); } } bits = bits.filter(b => b.life > 0);
    if (stageCam) { stageCam.x += (stageCam.want - stageCam.x) * Math.min(1, dt * 5); stageCam.t += dt; const sw = Math.sin(stageCam.t * .45) * .16; camera.position.set(stageCam.x + Math.sin(sw) * 16, stageCam.y + 3 + Math.sin(stageCam.t * .3) * .25, Math.cos(sw) * 16); if (shake > 0) { camera.position.add(new THREE.Vector3().randomDirection().multiplyScalar(shake * .5)); shake = Math.max(0, shake - dt * 1.6); } follow.copy(camera.position); camera.lookAt(stageCam.x, stageCam.y + 3, 0); if (camera.fov !== 38) { camera.fov = 38; camera.updateProjectionMatrix(); } }
    else if (camHook && !editing && state !== 'idle') camHook(dt);
    else if (chase) {
      const view = state === 'playing' && !editing && VIEWS.includes(cam.view) ? cam.view : 'third', zoom = num(cam.zoom, 1, .4, 3), first = view === 'first'; if (chase.o.visible === first) chase.o.visible = !first;
      at.copy(chase.o.position); at.y += chase.look; const h = state === 'playing' ? chase.o.rotation.y : chase.o.rotation.y + .7 + t * .12;
      if (first) { const fw = g.forward(chase.o); eye.copy(chase.o.position); eye.y += Math.max(1.6, chase.look + .5); eye.addScaledVector(fw, .8); at.copy(eye).addScaledVector(fw, 14); follow.copy(eye); }
      else if (view === 'top') eye.set(at.x, at.y + chase.dist * 3.4 * zoom, at.z + chase.dist * .5);
      else if (view === 'side') eye.set(at.x + chase.dist * 1.8 * zoom, at.y + chase.height * .6, at.z);
      else if (view === 'far') eye.set(at.x + Math.sin(h) * chase.dist * 2.4 * zoom, at.y + chase.height * 2.3 * zoom, at.z + Math.cos(h) * chase.dist * 2.4 * zoom);
      else eye.set(at.x + Math.sin(h) * chase.dist * zoom, at.y + chase.height * zoom, at.z + Math.cos(h) * chase.dist * zoom);
      eye.y = Math.max(eye.y, world.heightAt(eye.x, eye.z) + 1.4); if (follow.lengthSq() === 0) follow.copy(eye); follow.lerp(eye, 1 - Math.exp(-dt * (state === 'playing' ? 7 : 2))); camera.position.copy(follow); if (shake > 0) { camera.position.add(new THREE.Vector3().randomDirection().multiplyScalar(shake * .5)); shake = Math.max(0, shake - dt * 1.6); } camera.lookAt(at);
      const dv = chase.o.userData.drive, kick = dv && state === 'playing' ? clamp((Math.abs(dv.v) / dv.max - .75) / .85, 0, 1) : 0; grade.uniforms.uK.value += (kick - grade.uniforms.uK.value) * Math.min(1, dt * 4); const fov = (num(cam.fov, 0, 40, 100) || baseFov) + grade.uniforms.uK.value * 13; if (Math.abs(fov - camera.fov) > .05) { camera.fov = fov; camera.updateProjectionMatrix(); }
    } else at.copy(camera.position);
    if (editing) { const pan = 26 * dt * ed.dist / 46; ed.target.x += (Math.cos(ed.yaw) * input.x - Math.sin(ed.yaw) * input.y) * pan; ed.target.z += (-Math.sin(ed.yaw) * input.x - Math.cos(ed.yaw) * input.y) * pan; if (world.name !== 'orbit') ed.target.y = world.heightAt(ed.target.x, ed.target.z); const ch = Math.cos(ed.pitch) * ed.dist; camera.position.set(ed.target.x + Math.sin(ed.yaw) * ch, ed.target.y + Math.sin(ed.pitch) * ed.dist, ed.target.z + Math.cos(ed.yaw) * ch); camera.lookAt(ed.target); at.copy(ed.target); for (const [m, o] of [[halo, ed.sel], [ed.ring, ed.hover === ed.sel ? null : ed.hover]]) { if (!m) continue; m.visible = !!o && o.parent === owned; if (!m.visible) continue; const hd = o.userData.hd, bb = hd ? null : new THREE.Box3().setFromObject(o), r = hd ? 1.2 : Math.max(1.2, Math.hypot(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * .62), low = hd ? o.position.y : bb.min.y; m.position.set(o.position.x, Math.max(low, world.name === 'orbit' ? low : ground(o.position.x, o.position.z)) + .15, o.position.z); m.scale.setScalar(r); } }
    netTick(dt, t); world.tick(t, dt, at, camera.position); if (!blind) { renderer.info.autoReset = false; renderer.info.reset(); comp.render(); } input._flush(); if (++frames === 3) say('ready', { busy: arriving });
    if (!fixed && !editing && state === 'playing') { if (level_q >= 3) renderer.shadowMap.needsUpdate = frames % 2 === 0; pace.push(wall); if (pace.length >= 26) { const mid = pace.sort((a, b) => a - b)[13]; pace = []; if (mid > 21.5 && level_q < 4) { quality(level_q + (mid > 34 && level_q < 3 ? 2 : 1)); say('quality', { n: level_q }); } } }
  }
}
