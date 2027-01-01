boot({ title: 'Neon Toll', world: 'neon', unit: 'gates', hint: 'Chain the gates. Every one buys you time, walls cost you speed.' }, g => {
  const c = g.add(g.models.car('#dfe6ff'), 0, 0, 60); g.drive(c, { speed: 42, turn: 2.1 }); g.chase(c, { dist: 9, height: 3 });
  let time = 16, dir = [0, -1], at = [0, 1], gate; const next = () => { const opts = [[0, -1], [0, 1], [1, 0], [-1, 0]].filter(d => !(d[0] === -dir[0] && d[1] === -dir[1]) && Math.abs(at[0] + d[0]) < 5 && Math.abs(at[1] + d[1]) < 5); dir = g.score ? opts[Math.floor(Math.random() * opts.length)] : [0, -1]; at = [at[0] + dir[0], at[1] + dir[1]]; if (gate) g.remove(gate); gate = g.add(g.models.gate(['#ff4fa3', '#4fc3ff', '#ffc14f'][g.score % 3], 5.5), at[0] * 40 - dir[0] * 20, 0, at[1] * 40 - dir[1] * 20); if (dir[0]) gate.rotation.y = Math.PI / 2; };
  g.score = 0; next();
  const arrow = g.add(new g.THREE.Mesh(new g.THREE.ConeGeometry(.35, 1.1, 4).rotateX(-Math.PI / 2), new g.THREE.MeshBasicMaterial({ color: '#fff' })));
  g.tick(dt => {
    c.userData.step(dt); time -= dt; g.objective(`${time.toFixed(1)}s   ${Math.round(g.speed(c) * 5)} km/h`); if (time <= 0) return g.lose('Meter ran out.');
    arrow.position.copy(c.position); arrow.position.y = 2.6; arrow.lookAt(arrow.position.clone().multiplyScalar(2).sub(gate.position).setY(2.6));
    if (g.near(c, gate.position, 6.5)) { g.sound('gate'); g.burst(gate.position.clone().setY(4), '#ff7ac0', 34, 18); g.score++; time = Math.min(20, time + Math.max(2.4, 5 - g.score * .12)); next(); }
  });
});
