boot({ title: 'Last Tow', world: { like: 'mars', sky: ['#070a1c', '#3a2054'], sun: '#9fb4ff', sunHeight: .3, sunTurn: 140, sunPower: 2.4, ambient: 1.7, fog: 340, ground: ['#241820', '#46303a', '#7a5548'], hills: 8, dust: '#ffd0a0', stars: true, props: [{ kind: 'rocks', count: 50, color: '#3a2a34' }, { kind: 'crystals', count: 22, color: '#ffb25a', size: 1.2 }, { kind: 'pillars', count: 12, color: '#2c2230', size: 1.2 }, { kind: 'domes', count: 2 }] }, unit: 'cells', hint: 'Grab 10 fuel cells before the storm lands. WASD to drive, Space to boost.' }, g => {
  const r = g.add(g.models.rover('#f2f2ee'), 0, g.heightAt(0, 0), 0); g.drive(r, { speed: 32 }); g.chase(r, { dist: 11, height: 4.2 }); g.light(r, '#ffe2b0', 90, 34); g.trail(r, '#ffb25a', .5);
  const cells = Array.from({ length: 10 }, (_, i) => { const p = g.spot(22 + i * 8, 44 + i * 13); const c = g.add(g.models.cell('#ffb25a'), p.x, p.y + 1.6, p.z); c.userData.mark = g.add(g.beacon('#ffb25a', 40), p.x, p.y, p.z); return c; });
  let time = 95; g.score = 0;
  g.tick((dt, t) => {
    r.userData.step(dt); time -= dt; g.objective(`Storm lands in ${Math.ceil(time)}s`); if (time <= 0) return g.lose('The storm got you.');
    cells.forEach(c => { if (!c.parent) return; c.rotation.y = t * 1.6; if (g.near(c, r, 3.4)) { g.burst(c, '#ffd27a', 30); g.pop(c, '+1', '#ffd27a'); g.sound('pick'); g.remove(c); g.remove(c.userData.mark); g.score++; time += 4; if (g.score === 10) g.win(`${Math.ceil(time)}s to spare.`); } });
  });
});
