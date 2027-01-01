// Lobbies: players of the same game see each other move. The server only passes positions along; each browser still runs its own game,
// so nobody can cheat anyone else's score, and a game needs no new code to have lobbies.
// Games are sealed off from the network, so the page around the game carries the messages: game <-> page by postMessage, page <-> here by WebSocket.
import { WebSocketServer } from 'ws';
import { randomBytes } from 'node:crypto';

export const ROOM_MAX = +(process.env.LOBBY_SIZE || 8);
const PER_IP = 6, TOTAL = 3000, SEND_HZ = 10, rooms = new Map(), perIp = new Map(); let total = 0;
const KINDS = ['rover', 'car', 'pickup', 'kart', 'buggy', 'ship', 'sub', 'runner', 'hero', 'drone'];
const num = (v, lim) => typeof v === 'number' && Number.isFinite(v) ? Math.max(-lim, Math.min(lim, Math.round(v * 100) / 100)) : 0;
export const cleanName = s => String(s || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14);
export const cleanRoom = s => /^[a-z0-9]{4,10}$/.test(String(s || '')) ? String(s) : null;
// what a browser may say about itself: where it is, which way it faces, and which kit model it is driving
export function cleanState(m) { if (!m || typeof m !== 'object' || !Array.isArray(m.p) || m.p.length !== 3) return null; return { p: [num(m.p[0], 5000), num(m.p[1], 5000), num(m.p[2], 5000)], r: num(m.r, 100), m: KINDS.includes(m.m) ? m.m : 'runner' }; }
const keyOf = (game, room) => `${game}:${room}`;
function place(game, want) { // a named lobby if asked for and not full, else the fullest public one with a seat, else a new public one
  if (want) { const r = rooms.get(keyOf(game, want)); if (!r) return { game, code: want, open: false, who: new Map() }; if (r.who.size < ROOM_MAX) return r; }
  let best = null; for (const r of rooms.values()) if (r.game === game && r.open && r.who.size < ROOM_MAX && (!best || r.who.size > best.who.size)) best = r; if (best) return best;
  for (let n = 1; ; n++) if (!rooms.has(keyOf(game, `lobby${n}`))) return { game, code: `lobby${n}`, open: true, who: new Map() };
}
export const lobbiesOf = game => { const list = []; let online = 0; for (const r of rooms.values()) if (r.game === game) { online += r.who.size; if (r.open) list.push({ room: r.code, players: r.who.size, max: ROOM_MAX }); } return { online, lobbies: list.sort((a, b) => b.players - a.players) }; };
export const onlineNow = () => total;
export function attachLobbies(server, { exists, origins }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 400, perMessageDeflate: false });
  server.on('upgrade', async (req, sock, head) => {
    try {
      const url = new URL(req.url, 'http://x'), m = /^\/mp\/([0-9a-f]{12})$/.exec(url.pathname), ip = req.headers['cf-connecting-ip'] || (req.headers['x-forwarded-for'] || '').split(',').at(-1).trim() || req.socket.remoteAddress, from = req.headers.origin;
      // a game inside a post on X runs in a frame with no origin of its own, so "null" is let in alongside the site itself
      if (!m || (from && from !== 'null' && !origins.includes(from)) || total >= TOTAL || (perIp.get(ip) || 0) >= PER_IP || !await exists(m[1])) { sock.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return sock.destroy(); }
      wss.handleUpgrade(req, sock, head, ws => join(ws, m[1], cleanRoom(url.searchParams.get('room')), cleanName(url.searchParams.get('name')), url.searchParams.get('new') === '1', ip));
    } catch { sock.destroy(); }
  });
  function join(ws, game, want, name, fresh, ip) {
    const room = fresh ? { game, code: randomBytes(3).toString('hex'), open: false, who: new Map() } : place(game, want), id = randomBytes(4).toString('hex'), me = { ws, id, name: name || `Player ${100 + Math.floor(Math.random() * 900)}`, s: null, n: 0, at: Date.now() };
    rooms.set(keyOf(game, room.code), room); room.who.set(id, me); total++; perIp.set(ip, (perIp.get(ip) || 0) + 1);
    ws.gone = false; ws.on('pong', () => { ws.gone = false; });
    ws.send(JSON.stringify({ t: 'hi', you: id, name: me.name, room: room.code, open: room.open, max: ROOM_MAX }));
    ws.on('message', (data, binary) => { if (binary) return; const now = Date.now(); if (now - me.at > 1000) { me.at = now; me.n = 0; } if (++me.n > 25) return; let msg; try { msg = JSON.parse(String(data)); } catch { return; } const s = cleanState(msg); if (s) me.s = s; });
    const leave = () => { if (!room.who.delete(id)) return; total--; const k = (perIp.get(ip) || 1) - 1; if (k > 0) perIp.set(ip, k); else perIp.delete(ip); if (!room.who.size) rooms.delete(keyOf(game, room.code)); };
    ws.on('close', leave); ws.on('error', leave);
  }
  const beat = setInterval(() => { for (const r of rooms.values()) { const peers = []; for (const p of r.who.values()) if (p.s) peers.push([p.id, p.name, ...p.s.p, p.s.r, p.s.m]); const out = JSON.stringify({ t: 's', n: r.who.size, peers }); for (const p of r.who.values()) if (p.ws.readyState === 1 && p.ws.bufferedAmount < 20_000) p.ws.send(out); } }, 1000 / SEND_HZ); beat.unref();
  // a browser that stops answering pings is dropped, so a closed laptop does not leave a statue behind
  const sweep = setInterval(() => { for (const c of wss.clients) { if (c.gone) { c.terminate(); continue; } c.gone = true; try { c.ping(); } catch {} } }, 30_000); sweep.unref();
  return wss;
}
