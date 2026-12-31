import http from 'node:http';
import https from 'node:https';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomInt } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { WebSocketServer } from 'ws';
import { Room } from './public/shared/game.mjs';
import { addresses, certFor } from './lan.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, 'public');
const PORT = +(process.env.PORT || 3000);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' };
const cache = new Map();
const WIFI = process.argv.includes('--wifi'), SHARE = process.argv.includes('--share'), HOME = WIFI || SHARE; // HOME: run by one of the players
let lan = null; // { http, https } addresses for the same Wi-Fi
let publicUrl = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || null;

const listRooms = () => [...rooms.values()].filter(r => r.phase === 'lobby' && r.players.length && r.players.length < 3).map(r => ({ code: r.code, host: r.host.name, n: r.players.length }));
const handler = async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/info') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ online: true, publicUrl, lan, wifi: WIFI, rooms: HOME ? listRooms() : [] })); }
    const file = path.normalize(path.join(root, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)));
    if (!file.startsWith(root + path.sep) || !(await stat(file)).isFile()) throw 0;
    if (file.endsWith('.mp4')) return await video(req, res, file);
    const { mtimeMs } = await stat(file); let hit = cache.get(file);
    if (hit?.mtimeMs !== mtimeMs) { const raw = await readFile(file); cache.set(file, hit = { mtimeMs, raw, gz: gzipSync(raw) }); }
    const zip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache', ...(zip && { 'content-encoding': 'gzip' }) });
    res.end(zip ? hit.gz : hit.raw);
  } catch { res.writeHead(404); res.end('Not found'); }
};
// Browsers ask for a video in pieces, so that you can jump around in it.
async function video(req, res, file) {
  const { size } = await stat(file), m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ''), head = { 'content-type': TYPES['.mp4'], 'accept-ranges': 'bytes', 'cache-control': 'max-age=3600' };
  let from = 0, to = size - 1;
  if (m && (m[1] || m[2])) { if (m[1]) { from = +m[1]; if (m[2]) to = Math.min(to, +m[2]); } else from = Math.max(0, size - +m[2]); if (from > to) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); } head['content-range'] = `bytes ${from}-${to}/${size}`; }
  res.writeHead(head['content-range'] ? 206 : 200, { ...head, 'content-length': to - from + 1 }); if (req.method === 'HEAD') return res.end();
  const s = createReadStream(file, { start: from, end: to }); s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); s.pipe(res);
}
const server = http.createServer(handler);

const rooms = new Map();
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
const newCode = () => { let c; do c = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(c)); return c; };
const wrap = (id, bytes) => Buffer.concat([Buffer.from([id & 255]), bytes]);

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
const upgrade = (req, socket, head) => { socket.on('error', () => {}); wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req)); };
server.on('upgrade', upgrade);
wss.on('connection', ws => {
  let room = null, me = null, budget = 200;
  const refill = setInterval(() => { budget = 200; }, 1000);
  ws.alive = true; ws.on('pong', () => { ws.alive = true; });
  const send = m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  ws.on('message', (data, binary) => {
    if (budget-- <= 0) return;
    if (binary) { if (me && data.length <= 2048) room.audio(me, data, wrap); return; }
    let m; try { m = JSON.parse(data); } catch { return; }
    if (me) return room.handle(me, m);
    if (m?.t !== 'join') return;
    const code = String(m.code || '').toUpperCase();
    if (code) { room = rooms.get(code); if (!room) return send({ t: 'error', text: `There is no open room called ${code.slice(0, 4)}. Check the code, or start a new room.` }); }
    else { if (rooms.size >= 500) return send({ t: 'error', text: 'The station is full. Try again later.' }); room = new Room(newCode()); rooms.set(room.code, room); }
    const out = room.join({ name: m.name, token: String(m.token || '').slice(0, 64), send });
    if (out.error) { room = null; return send({ t: 'error', text: out.error }); }
    me = out.player; me.ws = ws; me.replaced = () => ws.close(4001, 'opened elsewhere');
    me.sendRaw = b => { if (ws.readyState === 1 && ws.bufferedAmount < 60000) ws.send(b); };
  });
  ws.on('close', () => { clearInterval(refill); if (me && me.ws === ws) { room.leave(me); room.emptyAt = Date.now(); } });
  ws.on('error', () => {});
});
setInterval(() => { for (const r of rooms.values()) r.tick(); }, 100);
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } }
  for (const [c, r] of rooms) if (!r.players.some(p => p.connected) && Date.now() - (r.emptyAt || 0) > 5 * 60e3) rooms.delete(c);
}, 15000);

server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Is the game already running in another window?` : e); process.exit(1); });
// Over the internet only this computer and the tunnel need to reach the server. On Wi-Fi the whole network does.
server.listen(PORT, SHARE && !WIFI ? '127.0.0.1' : '0.0.0.0', async () => {
  console.log(`\n  Lost & Boom is running.\n\n  You, on this computer:   http://localhost:${PORT}`);
  if (WIFI) await wifi();
  if (SHARE) share(); else if (WIFI) openBrowser();
});
async function wifi() {
  const ips = await addresses();
  if (!ips.length) return console.log('\n  No Wi-Fi or network found. Connect this computer to the Wi-Fi, then start again.');
  const secure = PORT + 443; lan = { http: `http://${ips[0]}:${PORT}`, https: null };
  try {
    const s = https.createServer(certFor(ips, path.join(here, 'data')), handler).on('upgrade', upgrade);
    await new Promise((ok, no) => { s.once('error', no); s.listen(secure, '0.0.0.0', ok); }); lan.https = `https://${ips[0]}:${secure}`;
  } catch (e) { console.log(`  Voice chat over Wi-Fi is off (${e.code || e.message}).`); }
  console.log(`  Friends, same Wi-Fi:     ${lan.http}`);
  if (ips.length > 1) console.log(`  If that doesn't open:    ${ips.slice(1, 4).map(ip => `http://${ip}:${PORT}`).join('   ')}`);
  console.log('\n  If Windows asks about the firewall, tick both boxes and choose Allow.\n  Keep this window open while you play. Close it to stop the game.\n');
}

function openBrowser() { if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', `http://localhost:${PORT}`], { stdio: 'ignore' }); }
function share() {
  const local = path.join(here, 'tools', 'cloudflared.exe');
  const t = spawn(existsSync(local) ? local : 'cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${PORT}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  console.log('  Getting a link for your friends...');
  const read = d => { const m = !publicUrl && String(d).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/); if (m) { publicUrl = m[0]; console.log(`  For your friends:  ${publicUrl}\n\n  Keep this window open while you play. Close it to stop the game.\n`); openBrowser(); } };
  t.stdout.on('data', read); t.stderr.on('data', read);
  const failed = () => { if (!publicUrl) { console.log('  Could not make a link for friends. You can still play on this computer.'); openBrowser(); } else { publicUrl = null; console.log('  The link for friends has stopped working. Close this window and start again.'); } };
  let once = false; const f = () => { if (!once) { once = true; failed(); } };
  t.on('error', f); t.on('exit', f); process.on('exit', () => t.kill());
}
