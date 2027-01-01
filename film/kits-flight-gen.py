import json
W = {
 'mars':   dict(h0=11, h1=4.5, items=[('rover',-5,1.25,0),('dome',11,1.3,0),('rocket',-13,1.2,0),('buggy',6,1.2,0),('cell',-2,1.6,0),('hero',3.5,1.5,0),('rock',-9,2,0),('cell',2,1.6,0),('rover',8,1.25,0),('dome',-12,1.5,0)]),
 'meadow': dict(h0=12, h1=4, items=[('house',-11,1.3,0),('windmill',13,1.3,0),('oak',-6,1.4,0),('kart',4,1.3,0),('hero',-2.5,1.5,0),('mushroom',2.5,2.2,0),('oak',8,1.6,0),('lantern',-4,1.8,0),('bush',5,1.8,0),('house',11,1.2,0)]),
 'ice':    dict(h0=11, h1=4.5, items=[('tree',-7,1.5,0),('hero',3,1.5,0),('drone',-4,1.5,4),('dome',11,1.3,0),('tree',8,1.7,0),('gem',-2,2,1),('rocket',-13,1.2,0),('buggy',5,1.2,0),('gem',2.5,2,1),('tree',-10,1.4,0)]),
 'neon':   dict(h0=10, h1=3.6, items=[('car',-2.6,1.2,0),('kart',2.6,1.3,0),('drone',-3,1.4,5),('pickup',2.8,1.2,0),('gate',0,1.5,0),('lantern',-4,1.8,0),('car',2.6,1.2,0),('drone',3,1.4,6),('hero',-2.2,1.4,0),('gate',0,1.7,0)]),
 'reef':   dict(h0=11, h1=5, items=[('sub',-4,1.4,3),('gem',2,2,1.5),('rock',-8,2.2,0),('gate',0,1.4,1),('sub',6,1.2,4),('gem',-2.5,2,1.5),('dome',10,1.2,0),('rock',7,2,0),('gem',3,2,1.5),('sub',-7,1.3,5)]),
 'orbit':  dict(h0=3, h1=1, items=[('ship',-5,1.4,0),('drone',6,1.6,1),('rock',-9,2.4,2),('rocket',10,1.1,-4),('gem',-2,2.2,0),('rock',4,2,-2),('ship',7,1.3,2),('drone',-6,1.6,-1),('rock',11,3,3),('gem',2.5,2.2,1)]),
}
for w, c in W.items():
    items = [dict(m=m, x=x, s=s, dy=dy, z=22 - i * 11) for i, (m, x, s, dy) in enumerate(c['items'])]
    src = """boot({ title: 'Kit flight', world: '%s', unit: '', hint: '' }, g => {
  const N = 96, IT = %s, space = g.world === 'orbit', gy = (x, z) => space ? 0 : g.heightAt(x, z), back = p => { p = Math.min(1, Math.max(0, p)); const s = 2.2; return 1 + (s + 1) * (p - 1) ** 3 + s * (p - 1) ** 2; }; let f = 0;
  const made = IT.map(i => { const o = g.add(g.models[i.m](), i.x, gy(i.x, i.z) + i.dy, i.z); o.rotation.y = i.x * .35 + 2.6; o.scale.setScalar(.0001); return { o, ...i }; });
  g.tick(() => { f++; const u = Math.min(1.2, Math.max(0, (f - 50) / N)), e = u * u * (3 - 2 * Math.min(1, u)), z = 52 - 96 * u, x = Math.sin(u * 3.1) * 3.2, h = %s + (%s - %s) * Math.min(1, e), y = gy(x, z) + h;
    g.camera.position.set(x, Math.max(y, gy(x, z - 6) + 2.2), z); g.camera.lookAt(Math.sin((u + .12) * 3.1) * 2.4, gy(0, z - 34) + (space ? 0 : 2.4), z - 34); g.camera.rotation.z += Math.cos(u * 3.1) * -.07;
    for (const i of made) { const at = 50 + (52 - i.z - 34) / 96 * N, p = (f - at) / 11; i.o.scale.setScalar(p <= 0 ? .0001 : back(p) * i.s); if (i.m === 'drone' || i.m === 'gem' || i.m === 'ship') i.o.rotation.y += .05; } });
});
""" % (w, json.dumps(items), c['h0'], c['h1'], c['h0'])
    open(f'/tmp/dr/{w}.js', 'w').write(src)
