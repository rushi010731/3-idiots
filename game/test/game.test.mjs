import test from 'node:test'; import assert from 'node:assert/strict';
import { Room, rngFrom, makeManual, makeModule, act, answer, MODULE_TYPES, needleAt, LEVELS } from '../public/shared/game.mjs';
const diff = (a, b) => a.filter((x, i) => x !== b[i]).length;

function solve(m, man, r, clock, hit) {
  for (let n = 0; n < 40 && !m.solved; n++) {
    const a = answer(m, man); assert.ok(a >= 0, m.type);
    if (m.type === 'dial') hit(m.pos === a ? 'press' : 'turn', 1);
    else if (m.type === 'pump') { hit('down'); clock.t += ((a - .5) / 5) * 3500; hit('up'); }
    else hit('press', a);
  }
  assert.ok(m.solved, m.type);
}
test('2000 random suitcases are all solvable and unambiguous', () => {
  for (let s = 0; s < 2000; s++) {
    const r = rngFrom(s), man = makeManual(r), clock = { t: 1000 };
    for (const type of MODULE_TYPES) {
      const m = makeModule(type, r, man);
      if (type === 'stickers') { const near = man.stickers.map(q => diff(q, m.icons)).sort(); assert.equal(near[0], 1); assert.ok(near[1] > 1); }
      if (type === 'hum') assert.equal(new Set(man.hum.map(h => h.contour.join())).size, 6);
      solve(m, man, r, clock, (a, i = 0) => { const o = act(m, man, a, i, clock.t, r); assert.notEqual(o.r, 'strike', type); });
    }
  }
});
function trio() {
  const clock = { t: 0 }, room = new Room('TEST', { now: () => clock.t, seed: 7 }), box = {};
  const ps = ['A', 'B', 'C'].map(n => { box[n] = []; return room.join({ name: n, token: 't' + n, send: m => box[n].push(structuredClone(m)) }).player; });
  const run = s => { for (let i = 0; i < s * 10; i++) { clock.t += 100; room.tick(); } };
  return { clock, room, box, ps, run };
}
test('a full three-player round can be won, only Blink can act', () => {
  const { clock, room, ps, run } = trio(); room.handle(ps[1], { t: 'start' }); assert.equal(room.phase, 'lobby');
  room.handle(ps[0], { t: 'start' }); run(10); assert.equal(room.phase, 'play');
  const g = room.round; room.handle(ps[1], { t: 'act', m: 0, a: 'press', i: 0 }); assert.equal(g.strikes, 0); assert.ok(!g.modules[0].open.some(Boolean));
  g.modules.forEach((m, k) => solve(m, g.manual, null, clock, (a, i = 0) => room.handle(ps[0], { t: 'act', m: k, a, i })));
  assert.equal(room.phase, 'end'); assert.equal(g.result, 'win');
  room.handle(ps[0], { t: 'start', next: true }); assert.equal(room.setup.level, 1);
});
test('strikes and time both blow up; dropped player pauses and can return', () => {
  let { room, ps, run } = trio(); room.handle(ps[0], { t: 'start' }); run(10);
  const m = room.round.modules[0]; for (let i = 0; i < 3; i++) room.handle(ps[0], { t: 'act', m: 0, a: 'press', i: (answer(m, room.round.manual) + 1) % 5 });
  assert.equal(room.round.result, 'boom');
  ({ room, ps, run } = trio()); room.handle(ps[0], { t: 'start' }); run(10); room.leave(ps[2]); const t = room.round.time; run(20); assert.equal(room.round.time, t);
  room.join({ name: 'C', token: 'tC', send() {} }); run(5); assert.ok(room.round.time < t); assert.equal(room.players.length, 3);
  run(300); assert.equal(room.round.reason, 'time');
});
test('each role only receives what it can sense', () => {
  const { room, box, ps, run } = trio(); room.setup.level = 6; room.handle(ps[0], { t: 'start' }); run(10);
  const last = n => box[n].filter(x => x.t === 'state').at(-1).views;
  const d = JSON.stringify(last('A')), f = last('B'), u = last('C');
  assert.deepEqual(Object.keys(last('A')), ['blink']); assert.ok(!/red|blue|Dripping|"time"|manual/.test(d)); assert.ok(!f.muffle.manual && !JSON.stringify(f).includes('textures'));
  assert.ok(u.hush.manual && u.hush.time === undefined && !u.hush.modules.some(m => m.station || m.straps));
  box.B.length = box.C.length = 0; room.handle(ps[0], { t: 'chat', text: 'hi' }); assert.equal(box.B.length, 0); assert.equal(box.C.length, 1);
  room.handle(ps[2], { t: 'chat', text: 'no' }); assert.equal(box.C.length, 1);
  const got = []; ps.forEach((p, i) => { p.sendRaw = () => got.push(i); }); room.audio(ps[0], [1], () => 0); assert.deepEqual(got, [2]); room.audio(ps[2], [1], () => 0); assert.deepEqual(got, [2]);
});
test('endless carries on to the next suitcase', () => {
  const { clock, room, ps, run } = trio(); room.handle(ps[0], { t: 'setup', setup: { mode: 'endless' } }); room.handle(ps[0], { t: 'start' }); run(10);
  for (let n = 1; n < 8; n++) { const g = room.round; g.hazards = []; g.modules.forEach((m, k) => solve(m, g.manual, null, clock, (a, i = 0) => room.handle(ps[0], { t: 'act', m: k, a, i }))); assert.equal(room.round.no, n + 1); run(5); }
  assert.equal(room.round.modules.length, 5);
});
test('junk input is ignored', () => {
  const { room, ps, run } = trio(); room.handle(ps[0], { t: 'start' }); run(10);
  for (const m of [null, 5, {}, { t: 'act' }, { t: 'act', m: -1 }, { t: 'act', m: 0, a: 'press', i: 'length' }, { t: 'act', m: 0, a: 'press', i: 99 }, { t: 'hand', x: 'a' }, { t: 'gesture', g: '__proto__' }, { t: 'chat', text: { a: 1 } }]) for (const p of ps) room.handle(p, m);
  assert.equal(room.round.strikes, 0);
});
