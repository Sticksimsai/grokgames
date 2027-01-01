// Cinematic shots for the site's background videos, rendered with the same kit the games use. See film/shoot.js.
const [W] = location.hash.slice(1).split('-');
boot({ title: '', world: W, keepWorld: true }, g => {
  const T = g.THREE, V = (x, y, z) => new T.Vector3(x, y, z), cam = g.camera, L = 8; let f = -45; // 1.5 s run-up so dust and sparks are already flowing
  const shift = k => cam.setViewOffset(innerWidth, innerHeight, -innerWidth * k, 0, innerWidth, innerHeight), look = (p, l, fov) => { cam.fov = fov; cam.position.copy(p); cam.lookAt(l); cam.updateProjectionMatrix(); };
  const rim = (c, i, p) => { const l = new T.DirectionalLight(c, i); g.add(l, ...p); g.add(l.target); return l; };
  if (W === 'reef') for (let i = 0; i < 46; i++) { const a = .3 + i / 46 * 2, R = 27 + Math.sin(i * 7.7) * 7 + (Math.abs(Math.sin(i * 7.7)) < .35 ? 6 : 0), x = Math.cos(a) * R, z = Math.sin(a) * R, q = new T.Group(), m = new T.MeshStandardMaterial({ color: ['#ff5f70', '#ffa04a', '#b56bff', '#ff86b8'][i % 4], roughness: .8 }); for (let j = 0; j < 12; j++) { const b = j * 2.4, d = .12 + j * .05, c = new T.Mesh(new T.CapsuleGeometry(.1, .7 + Math.abs(Math.sin(i * 3 + j)) * .9, 5, 12), m); c.position.set(Math.cos(b) * d, .5, Math.sin(b) * d); c.rotation.set(Math.sin(b) * .5, 0, -Math.cos(b) * .5); c.castShadow = true; q.add(c); } q.scale.setScalar(.7 + Math.abs(Math.sin(i * 5)) * .8); g.add(q, x, g.heightAt(x, z) - .1, z); }
  const shake = (t, k) => V(Math.sin(t * 13) * k, Math.sin(t * 17 + 1) * k, 0);
  let step;
  if (W === 'mars') {
    const r = g.add(g.models.rover()), key = rim('#ffd9b0', .7, [0, 0, 0]); let y = null, vy = 0;
    const path = t => { const s = t * 15; return [-28 + Math.sin(s * .035) * 9, 52 - s]; };
    step = (t, dt) => {
      const [x, z] = path(t), [x2, z2] = path(t + .1), h = Math.atan2(-(x2 - x), -(z2 - z)), gy = g.heightAt(x, z); if (y === null) y = gy; vy -= 20 * dt; y += vy * dt; if (y < gy) { vy = Math.min(5.5, (gy - (y - vy * dt)) / dt * .7); y = gy; }
      const e = 1.3, s = Math.sin(h), c = Math.cos(h), pitch = Math.atan2(g.heightAt(x - s * e, z - c * e) - g.heightAt(x + s * e, z + c * e), e * 2); r.position.set(x, y, z); r.rotation.order = 'YXZ'; r.rotation.y = h; r.rotation.x += ((y > gy + .1 ? .12 : pitch) - r.rotation.x) * .2; r.rotation.z = Math.sin(t * 5) * .03; r.userData.wheels.forEach(w => w.rotateY(-dt * 26));
      if (y < gy + .15) for (const q of [-1, 1]) for (let i = 0; i < 2; i++) g.burst(V(x + c * q * 1.2 + s * (1.4 + i), y + .1, z - s * q * 1.2 + c * (1.4 + i)), '#e2a271', 1, 3);
      const a = h + 2.45 - t * .08, p = V(x - Math.sin(a) * 9.5, 0, z - Math.cos(a) * 9.5); p.y = Math.max(g.heightAt(p.x, p.z) + 1.25, y + 1.1); key.position.copy(p).add(V(0, 5, 0)); key.target.position.copy(r.position); look(p.add(shake(t, .025)), V(x, y + 1.5, z), 46); shift(.2);
    };
  }
  if (W === 'neon') {
    const r = g.add(g.models.car('#c9d4e6')), key = rim('#8fb4ff', 1.1, [0, 0, 0]), pink = rim('#ff4fa3', 1.2, [0, 0, 0]), others = ['#2b3350', '#5a1e33', '#1f3b3a'].map((c, i) => { const o = g.add(g.models.car(c), i % 2 ? 3.4 : -3.6, 0, 0); return o; });
    step = (t, dt) => {
      const z = 150 - t * 30, x = Math.sin(t * .785) * 2.6, dx = Math.cos(t * .785) * 2.6 * .785; r.position.set(x, 0, z); r.rotation.y = -dx / 30 * 2.2; r.rotation.z = dx * .012; r.userData.wheels.forEach(w => w.rotateY(-dt * 60));
      others.forEach((o, i) => { o.position.z = i === 1 ? 60 - t * 12 + 20 : 20 - i * 44 - t * 15; o.position.x = i === 1 ? 5 : -5.4; });
      if (Math.random() < .8) g.burst(V(x + (Math.random() - .5) * 1.6, .05, z + 2.4), '#8fa6d8', 1, 2.2);
      const k = t / L, p = V(x * .4 - 3.6 + k * 1.2, 1.15 + k * .5, z + 7.4 - k * .6); key.position.copy(p).add(V(-3, 5, 2)); key.target.position.copy(r.position); pink.position.copy(r.position).add(V(9, 3, -2)); pink.target.position.copy(r.position); look(p.add(shake(t, .018)), V(x + .2, 1.35, z - 3.2), 52); shift(.19);
    };
  }
  if (W === 'orbit') {
    const s = g.add(g.models.ship('#c3c9d1')), key = rim('#ffffff', .35, [0, 0, 0]), rocks = Array.from({ length: 46 }, (_, i) => { const q = g.add(g.models.rock(.8 + (i * 7 % 10) * .42, '#7c746c'), 0, 0, 0), h = n => { const k = Math.sin(i * 91.7 + n * 37.1) * 9999; return k - Math.floor(k); }; let x = (h(1) - .5) * 90, y = (h(2) - .5) * 46; if (Math.hypot(x, y) < 8) { x += 13 * Math.sign(x || 1); y += 7 * Math.sign(y || 1); } q.userData.p = [x, y, 60 - h(3) * 330]; q.userData.r = h(4) - .5; return q; }), foes = [2.2, 4.6, 6.6].map((at, i) => { const d = g.add(g.models.drone()); d.userData = { at, p: V([7, -8, 5][i], [3, 2, -4][i], 0) }; return d; });
    step = (t, dt) => {
      const z = -t * 24, x = Math.sin(t * .785) * 3.4, y = Math.sin(t * .785 * 2) * .9, b = -Math.cos(t * .785) * .62; s.position.set(x, y - 1, z); s.rotation.set(Math.cos(t * 1.57) * .07, -Math.cos(t * .785) * .16, b, 'YXZ'); s.userData.jet.scale.y = .62 + Math.random() * .12;
      rocks.forEach(q => { const [a, c, d] = q.userData.p; q.position.set(a, c, d); q.rotation.x = t * q.userData.r; q.rotation.y = t * q.userData.r * .7; });
      foes.forEach((d, i) => { const u = d.userData; if (!d.parent) return; d.position.set(u.p.x + Math.sin(t * 2 + i) * 1.5, u.p.y + Math.cos(t * 1.7 + i), z - 46 + t); d.lookAt(s.position); d.rotateY(Math.PI); if (t > u.at - .7 && t < u.at && Math.floor(t * 9) !== Math.floor((t - dt) * 9)) g.shoot(s, { dir: d.position.clone().sub(s.position), speed: 95, y: .8 }); if (t >= u.at) { g.burst(d, '#ff9a55', 46, 20); g.burst(d, '#ffd9a0', 24, 9); g.remove(d); } });
      const p = V(x * .35 - 3.8, y * .3 + 2, z + 10.5); key.position.copy(p); key.target.position.copy(s.position); look(p, V(x * .8 + .5, y * .5 - 3.4, z - 9), 50); shift(.17);
    };
  }
  if (W === 'reef') {
    const s = g.add(g.models.sub()), key = rim('#d8fbff', .9, [0, 0, 0]);
    step = (t, dt) => {
      const a = .55 + t * .125, R = 27, x = Math.cos(a) * R, z = Math.sin(a) * R, h = Math.atan2(Math.sin(a), -Math.cos(a)), y = Math.max(g.heightAt(x, z), g.heightAt(Math.cos(a + .12) * R, Math.sin(a + .12) * R)) + 2.5 + Math.sin(t * .785) * .3; s.position.set(x, y, z); s.rotation.set(Math.sin(t * 1.57) * .04, h, .07 + Math.sin(t * .785) * .04, 'YXZ'); s.userData.jet.rotation.z += dt * 9;
      if (Math.random() < .5) { const bk = g.forward(s).multiplyScalar(-2.2); g.burst(s.position.clone().add(bk).add(V(0, .9, 0)), '#9fd6e0', 1, 1); }
      const c = h + 2.25 - t * .05, p = V(x - Math.sin(c) * 9, 0, z - Math.cos(c) * 9); p.y = Math.max(g.heightAt(p.x, p.z) + 1.1, y - .6); key.position.copy(p).add(V(0, 7, 0)); key.target.position.copy(s.position); look(p, V(x, y + 1.3, z), 50); shift(.18);
    };
  }
  if (W === 'ice') {
    const r = g.add(g.models.runner('#ff7a3d')), key = rim('#ffe6cc', 1.5, [0, 0, 0]), ds = [0, 1, 2].map(() => g.add(g.models.drone('#ff3a5c')));
    step = (t, dt) => {
      const z = 34 - t * 7.4, x = 12 + Math.sin(t * .785) * 1.6, y = g.heightAt(x, z), l = r.userData.limbs, ph = t * 9.42; r.position.set(x, y + Math.abs(Math.sin(ph)) * .09, z); r.rotation.set(-.14, -Math.cos(t * .785) * .15, 0, 'YXZ'); l.forEach((q, i) => { q.rotation.x = Math.sin(ph + (i === 0 || i === 3 ? 0 : Math.PI)) * (i % 2 ? .75 : .95) + (i % 2 ? -.1 : .15); });
      if (Math.abs(Math.sin(ph)) < .35) g.burst(V(x, y, z + .3), '#eaf4ff', 2, 2.2);
      ds.forEach((d, i) => { d.position.set(x + [-4.5, 3.4, -.6][i] + Math.sin(t * 1.57 + i * 2) * .9, y + [4.2, 5.2, 7][i] + Math.cos(t * 1.57 + i) * .35, z + [9, 12, 17][i] - t * .35); d.lookAt(r.position.clone().setY(y + 1)); d.rotateY(Math.PI); });
      if (Math.floor(t * 1.5) !== Math.floor((t - dt) * 1.5)) { const d = ds[(Math.floor(t * 1.5) + 9) % 3], to = r.position.clone().add(V((Math.floor(t * 3) % 2 ? 1.6 : -1.7), 0, -1.5)).sub(d.position); g.shoot(d, { dir: to, speed: 34, color: '#ff4a5c', team: 'enemy', y: 0, life: .9 }); }
      const p = V(x - 2.3 + t * .1, 0, z - 6.2); p.y = Math.max(g.heightAt(p.x, p.z) + .9, y + .8); key.position.copy(p).add(V(-2, 4, 0)); key.target.position.copy(r.position); look(p.add(shake(t, .02)), V(x, y + 2.15, z), 50); shift(.19);
    };
  }
  g.tick(dt => { f++; step(f / 30, dt); });
});
