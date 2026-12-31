import test from 'node:test'; import assert from 'node:assert/strict';
import { Room, rngFrom, ROLES } from '../public/shared/game.mjs';
import { xMake, xAct, cur, book, wireAnswer, symbolAnswer, codeAnswer, X_LEVELS } from '../public/shared/xray.mjs';
function trio(x = {}) {
  const clock = { t: 0 }, room = new Room('TEST', { now: () => clock.t, seed: x.seed ?? 3 }), box = {};
  const ps = ['A', 'B', 'C'].map(n => { box[n] = []; return room.join({ name: n, token: 't' + n, send: m => box[n].push(structuredClone(m)) }).player; });
  const run = s => { for (let i = 0; i < s * 10; i++) { clock.t += 100; room.tick(); } };
  room.handle(ps[0], { t: 'setup', setup: { mode: 'xray', xray: { level: x.level ?? 0, twists: x.twists ?? [], traitor: x.traitor } } }); room.handle(ps[0], { t: 'start' }); run(13); assert.equal(room.phase, 'play');
  const by = r => ps.find(p => p.role === r), last = n => box[n].filter(m => m.t === 'state').at(-1);
  return { clock, room, box, ps, run, by, last, x: room.round.x };
}
function solveStage(k) {
  const { room, by, x, clock } = k, s = cur(x), b = book(x), go = (r, m) => room.handle(by(r), { t: 'act', as: r, ...m });
  if (s.type === 'wires') go('blink', { a: 'cut', i: wireAnswer(s, b) });
  if (s.type === 'symbols') for (let i = 0; i < 4; i++) go('blink', { a: 'press', i: symbolAnswer(s, book(x)) });
  if (s.type === 'sync') for (const r of ROLES) { if (r === x.exposedRole) continue; clock.t += 150; go(r, { a: 'sync', v: s.target[r], at: clock.t }); }
  if (s.type === 'code') go('blink', { a: 'code', v: codeAnswer(s, b) });
}
test('the worked example from the design gives wire 4 and code 385', () => {
  const x = xMake(rngFrom(1), ['wires', 'code'], [], 0), b = book(x);
  assert.equal(wireAnswer({ wires: ['red', 'blue', 'yellow', 'blue', 'white'], live: [1, 3, 4], serial: 4 }, b), 3);
  assert.equal(wireAnswer({ wires: ['red', 'blue', 'yellow', 'blue', 'white'], live: [1, 3, 4], serial: 5 }, b), 1);
  assert.equal(wireAnswer({ wires: ['red', 'blue', 'yellow', 'green', 'white'], live: [1, 3, 4], serial: 4 }, b), 4);
  assert.equal(codeAnswer({ digits: [4, 7, 2], op: 'add1' }, b), '385');
});
test('every random stage has exactly one valid answer in both rule books', () => {
  for (let n = 0; n < 3000; n++) { const x = xMake(rngFrom(n), ['wires', 'symbols', 'code'], [], n % 8); for (const b of x.books) { const [w, s, c] = x.stages; const a = wireAnswer(w, b); assert.ok(a >= 0 && a < w.wires.length); assert.ok(symbolAnswer(s, b) >= 0); assert.match(codeAnswer(c, b), /^\d{3}$/); } }
});
test('all eight levels can be won by three players', () => { for (let l = 0; l < 8; l++) for (let seed = 0; seed < 5; seed++) { const k = trio({ level: l, twists: X_LEVELS[l].twists, seed }); while (k.room.phase === 'play') { const i = k.x.i; solveStage(k); assert.ok(k.room.phase === 'end' || k.x.i > i, cur(k.x).type); } assert.equal(k.room.round.result, 'win'); assert.equal(k.room.round.strikes, 0); } });
test('each screen only gets its own part', () => {
  const { room, by, last, x, run } = trio(); const d = last('A').views.blink, s = last('B').views.muffle, e = last('C').views.hush;
  assert.ok(d.wires && !JSON.stringify(d).includes('live')); assert.ok(!s.wires && !s.sn && s.seen.length === 0); assert.ok(!e.wires && e.pages.wires === null);
  room.handle(by('muffle'), { t: 'scan', x: (0 - (x.stages[0].wires.length - 1) / 2) * .54, y: 0, on: true }); assert.equal(last('B').views.muffle.seen[0].good, x.stages[0].live.includes(0));
  run(12); assert.ok(x.flat); assert.equal(last('B').views.muffle.seen.length, 0); room.handle(by('muffle'), { t: 'scan', x: 0, y: 0, on: false }); run(5); assert.ok(!x.flat);
  room.handle(by('hush'), { t: 'act', a: 'unlock', page: 'wires', v: '000' }); assert.ok(!x.open.wires); run(4); room.handle(by('hush'), { t: 'act', a: 'unlock', page: 'wires', v: d.key }); assert.equal(last('C').views.hush.pages.wires.rules.length, 2);
});
test('sync lock needs all three within half a second', () => {
  const k = trio({ level: 2 }); solveStage(k); solveStage(k); const { room, by, clock, x, run } = k, s = cur(x); assert.equal(s.type, 'sync'); const tap = r => room.handle(by(r), { t: 'act', a: 'sync', v: s.target[r], at: clock.t });
  tap('blink'); clock.t += 300; tap('muffle'); clock.t += 300; tap('hush'); assert.equal(cur(x), s); assert.match(s.msg, /0\.60/); tap('blink'); run(3); assert.deepEqual(s.taps, {}); assert.equal(room.round.strikes, 0);
  tap('blink'); clock.t += 200; tap('muffle'); clock.t += 200; tap('hush'); assert.notEqual(cur(x), s);
});
test('twists: faster clock, new rule book, role swap, radio, valve', () => {
  let k = trio({ level: 3, twists: ['rules', 'swap'] }); assert.equal(k.ps[0].role, 'blink'); k.run(152); assert.equal(k.ps[0].role, 'muffle'); assert.equal(k.x.ver, 0); k.run(30); assert.equal(k.x.ver, 1);
  k.room.handle(k.by('blink'), { t: 'act', a: 'cut', i: (wireAnswer(cur(k.x), book(k.x)) + 1) % 5 }); const t = k.room.round.time; k.run(4); assert.ok(Math.abs(t - k.room.round.time - 5) < .01); k.run(200); assert.equal(k.room.phase, 'end'); k.room.handle(k.ps[0], { t: 'lobby' }); assert.equal(k.ps[0].role, 'blink');
  k = trio({ twists: ['valve'] }); k.run(30); k.room.handle(k.by('blink'), { t: 'act', a: 'valve' }); k.run(30); assert.equal(k.room.round.strikes, 0); k.run(11); assert.equal(k.room.round.strikes, 1);
  k = trio({ twists: ['radio'] }); k.run(51); const r = k.x.radio; assert.ok(r); assert.ok(!k.room.canSpeak(k.by(r))); k.run(10.5); assert.equal(k.x.radio, null); assert.ok(k.room.canSpeak(k.by(r)));
});
test('traitor: hidden, exposed by two votes, a wrong accusation costs a mistake', () => {
  const k = trio({ level: 2, traitor: true, twists: ['swap'] }), { room, ps, x, last } = k, bad = ps.find(p => p.id === x.traitor), good = ps.filter(p => p !== bad), other = good.find(p => p.role !== 'blink');
  assert.notEqual(bad.role, 'blink'); assert.equal(last(good[0].name).traitor, null); assert.equal(last(bad.name).youTraitor, true); assert.equal(last(good[0].name).youTraitor, false);
  room.handle(good[0], { t: 'accuse', id: other.id }); room.handle(bad, { t: 'accuse', id: other.id }); assert.equal(room.round.strikes, 1); assert.ok(!x.exposed);
  for (const g of good) room.handle(g, { t: 'accuse', id: bad.id }); assert.ok(x.exposed); assert.deepEqual(Object.keys(last('A').views).sort(), ['blink', bad.role].sort());
  while (room.phase === 'play') { const i = x.i; solveStage(k); assert.ok(room.phase === 'end' || x.i > i); } assert.equal(room.round.result, 'win');
});
