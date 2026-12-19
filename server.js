/* Hidden Fleet: host for two-device play on any web host (Render, Railway, Fly.io, your own PC).
   Serves the game files and relays messages between the two players in a room.
   Run:  npm install && npm start      (set PORT to change the port, default 3000) */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const ROOT = __dirname;
const PORT = process.env.PORT || 3000;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
};
const PUBLIC = new Set(['index.html', 'style.css', 'engine.js', 'ai.js', 'render.js', 'net.js', 'game.js']);

const server = http.createServer((req, res) => {
  let name = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
  if (name === 'healthz') { res.writeHead(200); res.end('ok'); return; }
  if (!PUBLIC.has(name)) { res.writeHead(404); res.end('Not found'); return; }
  fs.readFile(path.join(ROOT, name), (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(name)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
const rooms = new Map(); // code -> [client, client]

function send(c, obj) { try { if (c && c.readyState === 1) c.send(JSON.stringify(obj)); } catch (e) { /* ignore */ } }

wss.on('connection', (ws) => {
  ws.alive = true;
  ws.room = null;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch (e) { return; }
    if (m.t === 'join' && !ws.room) {
      const code = String(m.room || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
      if (!code) { ws.close(); return; }
      const list = rooms.get(code) || [];
      if (list.length >= 2) { send(ws, { t: 'full' }); ws.close(); return; }
      ws.room = code;
      ws.sid = String(m.sid || '').slice(0, 24);
      ws.host = list.length === 0;
      list.push(ws);
      rooms.set(code, list);
      send(ws, { t: 'joined', host: ws.host });
      const other = list.find((c) => c !== ws);
      if (other) { send(other, { t: 'peer', sid: ws.sid }); send(ws, { t: 'peer', sid: other.sid }); }
    } else if (m.t === 'm' && ws.room) {
      const other = (rooms.get(ws.room) || []).find((c) => c !== ws);
      send(other, { t: 'm', m: m.m });
    }
  });
  ws.on('close', () => {
    if (!ws.room) return;
    const list = (rooms.get(ws.room) || []).filter((c) => c !== ws);
    if (list.length) { rooms.set(ws.room, list); list.forEach((c) => { c.host = true; send(c, { t: 'left' }); }); }
    else rooms.delete(ws.room);
  });
});

setInterval(() => {
  wss.clients.forEach((c) => {
    if (!c.alive) { c.terminate(); return; }
    c.alive = false;
    try { c.ping(); } catch (e) { /* ignore */ }
  });
}, 30000);

server.listen(PORT, () => console.log('Hidden Fleet on http://localhost:' + PORT));
