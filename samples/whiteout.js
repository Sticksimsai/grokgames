boot({ title: 'Whiteout', world: 'ice', unit: 'seconds', hint: 'Stay alive. WASD to run, Space to jump, F to throw flares at the drones.' }, g => {
  const p = g.add(g.models.runner('#ff7a3d'), 0, g.heightAt(0, 0), 0); g.drive(p, { speed: 13 }); g.chase(p, { dist: 7.5, height: 3 }); g.health = 100; g.score = 0;
  const dr = []; let next = 1, cd = 0, hurt = 0, alive = 0;
  g.tick((dt, t) => {
    p.userData.step(dt); alive += dt; if (Math.floor(alive) !== g.score) g.score = Math.floor(alive); next -= dt; cd -= dt; hurt -= dt; g.objective(`${dr.length} drones on you`);
    if (next < 0 && dr.length < 14) { next = Math.max(1, 4 - alive * .04); const a = Math.random() * 6.3, x = p.position.x + Math.cos(a) * 42, z = p.position.z + Math.sin(a) * 42; dr.push(g.add(g.models.drone('#ff3a5c'), x, g.heightAt(x, z) + 6, z)); }
    const near = dr.slice().sort((a, b) => a.position.distanceTo(p.position) - b.position.distanceTo(p.position))[0];
    if (g.input.fire && cd < 0) { cd = .38; const dir = near && near.position.distanceTo(p.position) < 40 ? near.position.clone().sub(p.position).setY(near.position.y - p.position.y - 1.2) : undefined; g.shoot(p, { dir, color: '#ffb13d', speed: 70, y: 1.3 }); }
    for (let i = dr.length - 1; i >= 0; i--) { const d = dr[i], to = p.position.clone().add(new g.THREE.Vector3(0, 1.3, 0)).sub(d.position), L = to.length(); d.position.addScaledVector(to.normalize(), dt * (7 + Math.min(5, alive * .06))); d.position.x += Math.sin(t * 2 + i * 2) * dt * 5; d.position.y = Math.max(d.position.y, g.heightAt(d.position.x, d.position.z) + 1.3); d.rotation.y = t * 3; if (g.hit(d, 1.9)) { g.burst(d, '#ff6a5c', 36, 16); g.sound('boom'); g.remove(d); dr.splice(i, 1); continue; } if (L < 1.7 && hurt < 0) { hurt = .7; g.health -= 20; g.sound('hit'); g.burst(d, '#ff3a5c', 14); } }
  });
});
