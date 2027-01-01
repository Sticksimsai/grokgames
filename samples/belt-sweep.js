boot({ title: 'Belt Sweep', world: 'orbit', unit: 'points', hint: 'Clear the drones out of the belt. Steer with WASD, hold F or click to fire.' }, g => {
  const s = g.add(g.models.ship()); g.drive(s, { speed: 38 }); g.chase(s, { dist: 11, height: 3.4 }); s.userData.onCrash = () => {}; g.health = 100; g.score = 0;
  const rocks = Array.from({ length: 60 }, () => { const p = g.spot(30, 190), r = g.rand(1.5, 6.5), o = g.add(g.models.rock(r, '#77706a'), p.x, p.y, p.z); o.userData.r = r; o.userData.hp = Math.ceil(r); return o; });
  const drones = []; let gun = 0, wave = 0, hurt = 0; const spawn = () => { wave++; for (let i = 0; i < 2 + wave; i++) { const d = new g.THREE.Vector3().randomDirection().setY(g.rand(-.15, .15)).normalize().multiplyScalar(85).add(s.position), m = g.add(g.models.drone(), d.x, d.y, d.z); m.userData.cd = g.rand(1, 3); drones.push(m); } g.sound('gate'); }; spawn();
  g.tick((dt, t) => {
    s.userData.step(dt); gun -= dt; hurt -= dt; if (g.input.fire && gun <= 0) { gun = .13; g.shoot(s, { speed: 150 }); } g.objective(`Wave ${wave}   ${drones.length} drones left`);
    for (const r of rocks) { if (!r.parent) continue; r.rotation.x += dt * .2; if (g.hit(r, r.userData.r + .6)) { g.burst(r, '#c9b8a4', 8); if (--r.userData.hp <= 0) { g.burst(r, '#ffb06a', 36, 20); g.sound('boom'); g.remove(r); g.score += 10; } } else if (hurt <= 0 && g.near(r, s, r.userData.r + 1.2)) { hurt = .8; g.health -= 20; g.sound('hit'); } }
    for (let i = drones.length - 1; i >= 0; i--) { const d = drones[i], to = s.position.clone().sub(d.position), L = to.length(); d.lookAt(s.position); d.rotateY(Math.PI); d.position.addScaledVector(to.normalize(), (L > 24 ? 21 : -6) * dt); d.position.y += Math.sin(t * 2 + i) * dt * 3; d.position.x += Math.cos(t + i * 2) * dt * 7;
      if ((d.userData.cd -= dt) < 0 && L < 75) { d.userData.cd = g.rand(1.4, 3); g.shoot(d, { dir: to, speed: 62, color: '#ff5a3c', team: 'enemy', y: 0 }); }
      if (g.hit(d, 2.6)) { g.burst(d, '#ff8a5c', 44, 22); g.sound('boom'); g.remove(d); drones.splice(i, 1); g.score += 50; } }
    if (g.hit(s, 1.9, 'enemy')) { g.health -= 9; g.sound('hit'); g.burst(s, '#ff5a3c', 10); } if (!drones.length && g.playing) { g.health = Math.min(100, g.health + 20); spawn(); }
  });
});
