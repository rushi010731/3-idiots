import test from 'node:test'; import assert from 'node:assert/strict'; import { X509Certificate } from 'node:crypto';
import { addresses, makeCert } from '../lan.mjs'; import { Room } from '../public/shared/game.mjs';
const v4 = (address, internal = false) => [{ family: 'IPv4', address, internal }];
test('picks the Wi-Fi address over virtual adapters', async () => {
  assert.equal((await addresses({ 'vEthernet (WSL)': v4('172.28.16.1'), 'VirtualBox Host-Only Network': v4('192.168.56.1'), 'Wi-Fi': v4('192.168.1.23'), 'Loopback': v4('127.0.0.1', true) }))[0], '192.168.1.23');
  assert.equal((await addresses({ Tailscale: v4('100.90.1.2'), Ethernet: v4('10.0.0.7'), 'Bluetooth Network Connection': v4('169.254.3.4') }))[0], '10.0.0.7'); assert.deepEqual(await addresses({}), []);
});
test('makes a valid certificate for the address', () => { const c = makeCert(['192.168.1.23']), x = new X509Certificate(c.cert); assert.ok(x.verify(x.publicKey)); assert.equal(x.checkIP('192.168.1.23'), '192.168.1.23'); assert.equal(x.checkIP('192.168.1.24'), undefined); assert.ok(new Date(x.validTo) > new Date()); });
test('a friend who closed the tab gets the empty seat back; nobody else can enter', () => {
  const t = { n: 0 }, room = new Room('T', { now: () => t.n, seed: 1 }), j = (name, token) => room.join({ name, token, send() {} }); const a = j('A', '1').player, b = j('B', '2').player; j('C', '3'); room.handle(a, { t: 'start' });
  assert.ok(j('D', '4').error); const role = b.role; room.leave(b); const back = j('B', 'new').player; assert.equal(back.role, role); assert.equal(room.players.length, 3); assert.deepEqual(room.missing, []); assert.ok(j('D', '4').error);
});
test('same-room mode sends no voice', () => { const room = new Room('T', { now: () => 0 }); const p = ['A', 'B'].map(n => room.join({ name: n, token: n, send() {} }).player); let n = 0; p[1].sendRaw = () => n++; room.audio(p[0], [1], () => 0); assert.equal(n, 1); room.handle(p[0], { t: 'setup', setup: { ...room.setup, near: true } }); room.audio(p[0], [1], () => 0); assert.equal(n, 1); });
