// Finds this computer's Wi-Fi address and makes a certificate for it, so that browsers on the same network allow the microphone.
import os from 'node:os';
import dgram from 'node:dgram';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const VIRTUAL = /vethernet|virtual|vmware|vbox|docker|wsl|hyper-v|tailscale|zerotier|hamachi|vpn|tun|tap|loopback|bluetooth/i;
// Best guess first: the address used to reach the outside, then Wi-Fi, then cable. Virtual adapters come last.
export async function addresses(nets = os.networkInterfaces()) {
  const route = await new Promise(ok => { // asks the system which address it would use; nothing is sent
    const s = dgram.createSocket('udp4'); const end = v => { try { s.close(); } catch { /* closed */ } ok(v); };
    s.on('error', () => end(null)); try { s.connect(53, '192.0.2.1', () => end(s.address().address)); } catch { end(null); }
  });
  const list = Object.entries(nets).flatMap(([name, a]) => (a || []).filter(x => (x.family === 'IPv4' || x.family === 4) && !x.internal && !x.address.startsWith('169.254.')).map(x => ({ name, ip: x.address })));
  const score = a => (VIRTUAL.test(a.name) ? 100 : 0) + (a.ip === route ? 0 : 10) + (/wi-?fi|wlan|wireless|^wl/i.test(a.name) ? 0 : 5) + (/^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.ip) ? 0 : 20);
  return list.sort((a, b) => score(a) - score(b)).map(a => a.ip);
}

// A small DER writer: just enough X.509 for a self-signed certificate.
const der = (tag, ...parts) => { const b = Buffer.concat(parts), n = b.length, len = n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]; return Buffer.concat([Buffer.from([tag, ...len]), b]); };
const oid = hex => der(0x06, Buffer.from(hex, 'hex')), seq = (...p) => der(0x30, ...p);
const time = d => der(0x17, Buffer.from(d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z'));
export function makeCert(ips, now = new Date()) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), alg = seq(oid('2a8648ce3d040302'));
  const name = seq(der(0x31, seq(oid('550403'), der(0x0c, Buffer.from('Lost and Boom')))));
  const san = seq(der(0x82, Buffer.from('localhost')), ...['127.0.0.1', ...ips].map(ip => der(0x87, Buffer.from(ip.split('.').map(Number)))));
  const until = new Date(+now + 365 * 864e5), serial = randomBytes(12); serial[0] = serial[0] & 0x7f | 0x40;
  const tbs = seq(der(0xa0, der(0x02, Buffer.from([2]))), der(0x02, serial), alg, name, seq(time(new Date(+now - 864e5)), time(until)), name, publicKey.export({ type: 'spki', format: 'der' }), der(0xa3, seq(seq(oid('551d11'), der(0x04, san)))));
  const body = seq(tbs, alg, der(0x03, Buffer.from([0]), sign('sha256', tbs, privateKey)));
  return { ips, until: +until, key: privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: `-----BEGIN CERTIFICATE-----\n${body.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n` };
}
// Kept between starts, so friends don't have to accept a new certificate every time.
export function certFor(ips, dir) {
  const file = path.join(dir, 'wifi-certificate.json');
  try { const c = JSON.parse(readFileSync(file, 'utf8')); if (ips.every(ip => c.ips.includes(ip)) && c.until > Date.now() + 7 * 864e5) return c; } catch { /* none yet */ }
  const c = makeCert(ips); try { mkdirSync(dir, { recursive: true }); writeFileSync(file, JSON.stringify(c), { mode: 0o600 }); } catch { /* read-only folder: use it for this run */ }
  return c;
}
