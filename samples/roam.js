// The empty world players can drive around while a coin's agent is still building. Also powers the launch screen.
const [w0, r0] = location.hash.slice(1).split('-');
const cfg = { title: 'Free roam', world: w0 || 'mars', ride: r0 || 'rover', keepWorld: true, hint: 'The agent is still building. Have a look around.',
  onSet(d, g, play) { if (d.ride) cfg.ride = d.ride; if (d.world && d.world !== cfg.world) { cfg.world = d.world; g.setWorld(d.world); } play(); } };
boot(cfg, g => {
  const fly = cfg.ride === 'ship' || cfg.world === 'orbit', make = cfg.world === 'reef' && cfg.ride === 'ship' ? g.models.sub : g.models[cfg.ride] || g.models.rover, o = g.add(make());
  const gy = g.world === 'orbit' ? 0 : g.heightAt(0, 0); o.position.y = gy + (fly ? 9 : 0);
  const demo = location.hash.includes('demo'); g.chase(o, { dist: cfg.ride === 'runner' ? 6 : 10, height: demo ? 3.4 : 3.6, look: demo ? (innerWidth < innerHeight ? -1.7 : 1.2) : 1.5 });
  g.drive(o, { kind: fly ? 'fly' : undefined });
  if (g.world === 'orbit') for (let i = 0; i < 46; i++) { const p = g.spot(25, 190), a = g.add(g.models.rock(g.rand(1.5, 6), '#6d6862'), p.x, p.y, p.z); a.userData.r = g.rand(.1, .5); g.tick(dt => { a.rotation.x += dt * a.userData.r; }); }
  let a = 0;
  g.tick((dt, t) => {
    if (!demo) { o.userData.step(dt); if (fly && g.input.pressed('KeyF')) g.shoot(o); return; }
    // launch screen: drive a slow loop by itself, off to the right so the headline stays clear
    if (innerWidth > innerHeight) g.camera.setViewOffset(innerWidth, innerHeight, -innerWidth * .22, 0, innerWidth, innerHeight); else g.camera.clearViewOffset();
    a += dt * (fly ? .16 : .11); const R = g.world === 'neon' ? 0 : 46, x = Math.sin(a) * R, z = g.world === 'neon' ? -((t * 13) % 220) + 110 : Math.cos(a) * R, y = fly ? (g.world === 'orbit' ? 0 : g.heightAt(x, z) + 8) : g.heightAt(x, z);
    const dx = x - o.position.x, dz = z - o.position.z; if (Math.hypot(dx, dz) < 20 && Math.hypot(dx, dz) > .001) { const e = Math.atan2(-dx, -dz); o.rotation.y = e; const h = 1.3; o.rotation.x = fly ? 0 : Math.atan2(g.heightAt(x - Math.sin(e) * h, z - Math.cos(e) * h) - g.heightAt(x + Math.sin(e) * h, z + Math.cos(e) * h), h * 2); o.rotation.order = 'YXZ'; }
    o.position.set(x, o.position.y + (y - o.position.y) * Math.min(1, dt * 9), z);
    o.userData.wheels?.forEach(w => w.rotateY(-dt * 14)); o.userData.limbs?.forEach((l, i) => { l.rotation.x = Math.sin(t * 9 + (i === 0 || i === 3 ? 0 : Math.PI)) * .7; });
  });
});
