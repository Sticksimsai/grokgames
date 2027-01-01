boot({ title: 'Glass Orchard', world: { like: 'ice', sky: ['#0b0620', '#4a1d6e'], sun: '#ff9be0', sunHeight: .16, sunTurn: 200, sunPower: 2.6, ambient: 1.5, fog: 300, ground: ['#160f2e', '#2b1d52', '#5b3a8a'], hills: 5, dust: '#9af7ff', stars: true, water: { level: -2.2, color: '#1b2f6b' }, props: [{ kind: 'crystals', count: 60, color: '#58f0ff', size: 1.5 }, { kind: 'trees', count: 40, color: '#b14cff', size: 1.7 }, { kind: 'pillars', count: 10, color: '#24183f', size: 1.3 }] }, unit: 'seeds', hint: 'Gather the glowing seeds before the orchard goes dark.' }, g => {
  const p = g.add(g.models.runner('#ffe26b'), 0, g.heightAt(0, 0), 0); g.drive(p, { speed: 14 }); g.chase(p, { dist: 8, height: 3.2 }); g.trail(p, '#ffe26b', .45); g.light(p, '#ffd9a0', 60, 26); g.score = 0;
  const seeds = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 14 + i * 4.2, x = Math.sin(a) * d * .55, z = -d; const s = g.add(g.models.gem(i % 3 ? '#7dffb0' : '#ff7ad9'), x, g.heightAt(x, z) + 1.2, z); seeds.push(s); }
  const wisps = []; for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 9, z = -30 - i * 11; wisps.push(g.add(g.models.drone('#b14cff'), x, g.heightAt(x, z) + 5, z)); }
  g.tick((dt, t) => { p.userData.step(dt); g.objective(`${seeds.length} seeds left`);
    for (let i = seeds.length - 1; i >= 0; i--) { const s = seeds[i]; s.rotation.y = t * 2 + i; if (g.near(p, s, 2.4)) { g.burst(s, '#7dffb0', 26, 9); g.pop(s, '+1', '#7dffb0'); g.sound('pick'); g.remove(s); seeds.splice(i, 1); g.score++; } }
    wisps.forEach((w, i) => { w.position.x += Math.sin(t * .9 + i) * dt * 4; w.position.y = g.heightAt(w.position.x, w.position.z) + 4.5 + Math.sin(t * 2 + i) * 1.2; w.rotation.y = t * 2; });
    if (!seeds.length) g.win('The orchard is lit.'); });
});
