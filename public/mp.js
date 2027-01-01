// Carries lobby messages between a game (sealed in its frame, with no network of its own) and the site.
// GGMP.attach(frame, gameId, { room, fresh, name, onState }) -> { close() }
window.GGMP = { attach(frame, game, o = {}) {
  let ws = null, shut = false, tries = 0, last = 0, info = { n: 0, room: null, you: null, open: true, name: null };
  const tell = d => { try { frame.contentWindow?.postMessage(d, '*'); } catch {} }, state = () => o.onState?.({ ...info });
  const open = () => { if (shut) return; const q = new URLSearchParams(); if (o.room) q.set('room', o.room); if (o.fresh) q.set('new', '1'); if (o.name) q.set('name', o.name);
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/mp/${game}?${q}`);
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'hi') { tries = 0; o.fresh = false; o.room = m.room; info = { ...info, you: m.you, room: m.room, open: m.open, name: m.name, max: m.max }; tell({ ggs: 'net', you: m.you }); state(); } else if (m.t === 's') { if (m.n !== info.n) { info.n = m.n; state(); } tell({ ggs: 'peers', you: info.you, n: m.n, peers: m.peers }); } };
    ws.onclose = () => { ws = null; info.n = 0; state(); tell({ ggs: 'peers', you: info.you, n: 0, peers: [] }); if (!shut && tries++ < 6) setTimeout(open, 1500 * tries); }; ws.onerror = () => {}; };
  const hear = e => { if (e.source !== frame.contentWindow || e.data?.ggs !== 'mp' || !ws || ws.readyState !== 1) return; const now = Date.now(); if (now - last < 80) return; last = now; const d = e.data; try { ws.send(JSON.stringify({ p: d.p, r: d.r, m: d.m })); } catch {} };
  addEventListener('message', hear); open();
  return { close() { shut = true; removeEventListener('message', hear); try { ws?.close(); } catch {} } };
} };
