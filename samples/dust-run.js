boot({ title: 'Dust Run', world: 'mars', unit: 'cells', hint: 'Grab 10 fuel cells before the storm lands. WASD to drive, Space to boost.' }, g => {
  const r = g.add(g.models.rover(), 0, g.heightAt(0, 0), 0); g.drive(r, { speed: 32 }); g.chase(r, { dist: 11, height: 4.2 });
  const cells = Array.from({ length: 10 }, (_, i) => { const p = g.spot(25 + i * 9, 50 + i * 15); return g.add(g.models.cell(), p.x, p.y + 1.6, p.z); });
  const beam = cells.map(c => { const m = new g.THREE.Mesh(new g.THREE.CylinderGeometry(.18, .18, 60, 6), new g.THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: .35, fog: false })); return g.add(m, c.position.x, c.position.y + 30, c.position.z); });
  let time = 95; g.score = 0;
  g.tick((dt, t) => {
    r.userData.step(dt); time -= dt; g.objective(`Storm lands in ${Math.ceil(time)}s`); if (time <= 0) return g.lose('The storm got you.');
    cells.forEach((c, i) => { if (!c.parent) return; c.rotation.y = t * 1.6; if (g.near(c, r, 3.4)) { g.burst(c, '#ffd27a', 30); g.sound('pick'); g.remove(c); g.remove(beam[i]); g.score++; time += 4; if (g.score === 10) g.win(`${Math.ceil(time)}s to spare.`); } });
  });
});
