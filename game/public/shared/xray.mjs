// X-ray mode: Defuser (blink), Scanner (muffle) and Expert (hush) each see one part of the truth.
import { ICONS, ROLES, pick, int, shuffle } from './game.mjs';

export const TWISTS = ['rules', 'valve', 'radio', 'swap'];
export const SIGNALS = ['triangle', 'circle', 'square', 'star'];
export const X_LEVELS = [
  { name: 'First scan', stages: ['wires', 'code'], twists: [] },
  { name: 'Moon with a tail', stages: ['wires', 'symbols', 'code'], twists: [] },
  { name: 'On three', stages: ['wires', 'symbols', 'sync', 'code'], twists: [] },
  { name: 'Second edition', stages: ['wires', 'symbols', 'sync', 'code'], twists: ['rules'] },
  { name: 'Letting off steam', stages: ['wires', 'symbols', 'sync', 'code'], twists: ['valve'] },
  { name: 'Bad reception', stages: ['wires', 'symbols', 'wires', 'sync', 'code'], twists: ['radio', 'valve'] },
  { name: 'Musical chairs', stages: ['wires', 'symbols', 'wires', 'sync', 'code'], twists: ['swap', 'rules'] },
  { name: 'Everything at once', stages: ['wires', 'symbols', 'sync', 'wires', 'code'], twists: TWISTS },
];
const WIRE = ['red', 'blue', 'yellow', 'green', 'white'];
export const VALVE_SECONDS = 40, SYNC_WINDOW = 500, LENS = .34;

const pairOf = w => { const seen = {}; for (const i of w.live) { if (seen[w.wires[i]] !== undefined) return i; seen[w.wires[i]] = i; } return -1; };
export const COND = {
  odd: ['The serial number ends in an odd digit', w => w.serial % 2 === 1],
  even: ['The serial number ends in an even digit', w => w.serial % 2 === 0],
  evenpair: ['The serial number ends in an even digit, and two live wires share a colour', w => w.serial % 2 === 0 && pairOf(w) >= 0],
  pair: ['Two live wires share a colour', w => pairOf(w) >= 0],
  red: ['A red wire is live', w => w.live.some(i => w.wires[i] === 'red')],
  blue: ['A blue wire is live', w => w.live.some(i => w.wires[i] === 'blue')],
  three: ['Exactly three wires are live', w => w.live.length === 3],
  first: ['Wire 1 is live', w => w.live[0] === 0],
  noyellow: ['There is no yellow wire at all', w => !w.wires.includes('yellow')],
};
export const DO = {
  first: ['Cut the first live wire', w => w.live[0]],
  second: ['Cut the second live wire', w => w.live[1]],
  last: ['Cut the last live wire', w => w.live.at(-1)],
  pair: ['Cut the second wire of that pair', w => pairOf(w)],
  dead: ['Cut the first wire that is not live', w => w.wires.findIndex((_, i) => !w.live.includes(i))],
};
export const SCAN = {
  add1: ['Add 1 to each digit', d => d.map(n => n + 1)], add2: ['Add 2 to each digit', d => d.map(n => n + 2)], add3: ['Add 3 to each digit', d => d.map(n => n + 3)],
  sub1: ['Take 1 from each digit', d => d.map(n => n - 1)], steps: ['Add 1 to the first digit, 2 to the second and 3 to the third', d => d.map((n, i) => n + i + 1)],
};
export const LAST = {
  revlast: ['Do what the X-ray says. Reverse the digits last', d => [...d].reverse(), 1], revfirst: ['Reverse the digits first. Then do what the X-ray says', d => [...d].reverse(), 0],
  swap: ['Do what the X-ray says. Swap the first two digits last', ([a, b, c]) => [b, a, c], 1], move: ['Do what the X-ray says. Move the first digit to the end last', ([a, b, c]) => [b, c, a], 1],
};
const wrap = d => d.map(n => (n + 10) % 10);

function makeBook(r, plain) {
  let rules;
  if (plain) rules = [{ c: 'odd', d: 'first' }, { c: 'evenpair', d: 'pair' }];
  else rules = shuffle(r, Object.keys(COND).filter(c => c !== 'even' || r() < .5)).slice(0, 3).map(c => ({ c, d: /pair/.test(c) && r() < .6 ? 'pair' : pick(r, ['first', 'second', 'last', 'dead']) }));
  return { wires: { rules, other: plain ? 'last' : pick(r, ['first', 'second', 'last']) }, symbols: shuffle(r, ICONS), code: plain ? 'revlast' : pick(r, Object.keys(LAST)) };
}
function makeStage(type, r) {
  const s = { type, serial: int(r, 10) };
  if (type === 'wires') {
    const n = 5 + int(r, 2);
    for (;;) { // at most one pair of matching live wires, so "that pair" is never ambiguous
      s.wires = Array.from({ length: n }, () => pick(r, WIRE)); s.live = shuffle(r, s.wires.map((_, i) => i)).slice(0, 2 + int(r, 3)).sort((a, b) => a - b);
      const c = {}; for (const i of s.live) c[s.wires[i]] = (c[s.wires[i]] || 0) + 1; const v = Object.values(c); if (v.filter(x => x > 1).length <= 1 && Math.max(...v) <= 2) break;
    }
    s.cut = [];
  }
  if (type === 'symbols') { s.icons = shuffle(r, ICONS).slice(0, 6); s.fake = shuffle(r, [0, 1, 2, 3, 4, 5]).slice(0, 2); s.pressed = []; }
  if (type === 'sync') { s.target = Object.fromEntries(ROLES.map(q => [q, pick(r, SIGNALS)])); s.taps = {}; }
  if (type === 'code') { s.digits = [0, 0, 0].map(() => 1 + int(r, 9)); if (s.digits[0] === s.digits[2]) s.digits[2] = s.digits[2] % 9 + 1; s.op = pick(r, Object.keys(SCAN)); s.at = [(r() - .5) * 2.6, (r() - .5) * 1.1 - .1]; }
  s.sn = pick(r, ['KX', 'LB', 'TR', 'PN']) + '-' + (100 + int(r, 900)) + s.serial; s.key = String(100 + int(r, 900));
  return s;
}
export function xMake(r, stages, twists, level) {
  return { stages: stages.map(t => makeStage(t, r)), i: 0, books: [makeBook(r, level < 2), makeBook(r, false)], ver: 0, open: { sync: true }, jam: 0, battery: 100, flat: false, scan: { x: 0, y: 0, on: false }, twists, valve: 0, radio: null, radioLeft: 0, nextRadio: 35 + r() * 15, swapped: false, note: null, traitor: null, exposed: false, votes: {} };
}
export function wireAnswer(s, book) { for (const { c, d } of book.wires.rules) if (COND[c][1](s)) { const a = DO[d][1](s); if (a >= 0) return a; } return DO[book.wires.other][1](s); }
export function symbolAnswer(s, book) { return book.symbols.map(n => s.icons.indexOf(n)).filter(i => i >= 0 && !s.fake.includes(i) && !s.pressed.includes(i))[0]; }
export function codeAnswer(s, book) { const [, f, after] = LAST[book.code], op = d => wrap(SCAN[s.op][1](d)); return (after ? f(op(s.digits)) : op(f(s.digits))).join(''); }
export const cur = x => x.stages[x.i], book = x => x.books[x.ver];

// Item centres on the suitcase front, shared by the server (what the lens reveals) and the screens.
export function spots(type, n) {
  if (type === 'wires') return Array.from({ length: n }, (_, i) => [(i - (n - 1) / 2) * .54, -.12]);
  if (type === 'symbols') return Array.from({ length: 6 }, (_, i) => [(i % 3 - 1) * .95, i < 3 ? .27 : -.58]);
  return [];
}
export function xView(x, role) {
  const s = cur(x), v = { stage: x.i, stages: x.stages.map(q => q.type), type: s.type, twists: x.twists, radio: x.radio, warn: x.warn || null, exposed: x.exposed, sync: null };
  if (role === 'blink') {
    Object.assign(v, { sn: s.sn, key: s.type === 'sync' ? null : s.key, valve: x.twists.includes('valve') });
    if (s.type === 'wires') Object.assign(v, { wires: s.wires, cut: s.cut }); if (s.type === 'symbols') Object.assign(v, { icons: s.icons, pressed: s.pressed }); if (s.type === 'code') v.digits = s.digits;
  }
  if (role === 'muffle') {
    Object.assign(v, { battery: Math.round(x.battery), flat: x.flat, n: s.wires?.length || (s.icons ? 6 : 0), scan: x.scan, seen: [], pressure: x.twists.includes('valve') ? x.valve / VALVE_SECONDS : null });
    if (x.scan.on && !x.flat) {
      const near = ([a, b], tall) => Math.hypot(a - x.scan.x, tall ? Math.max(0, Math.abs(b - x.scan.y) - .5) : b - x.scan.y) < LENS;
      if (s.type === 'code') { if (near(s.at)) v.seen.push({ at: s.at, text: SCAN[s.op][0] }); } else spots(s.type, v.n).forEach((p, i) => { if (near(p, s.type === 'wires')) v.seen.push({ i, good: s.type === 'wires' ? s.live.includes(i) : !s.fake.includes(i) }); });
    }
  }
  if (role === 'hush') {
    const b = book(x), pages = {}; for (const t of new Set(x.stages.map(q => q.type))) pages[t] = !x.open[t] ? null : t === 'wires' ? { rules: b.wires.rules.map(q => [COND[q.c][0], DO[q.d][0]]), other: DO[b.wires.other][0] } : t === 'symbols' ? b.symbols : t === 'code' ? LAST[b.code][0] : true;
    Object.assign(v, { pages, ver: x.ver + 1, jam: x.jam > 0 });
  }
  if (s.type === 'sync') { const live = ROLES.filter(q => q !== x.exposedRole), i = live.indexOf(role), other = live[(i + 1) % live.length]; v.sync = i < 0 ? null : { other, signal: s.target[other], tapped: Object.keys(s.taps), msg: s.msg || null }; }
  return v;
}
// Returns { r: 'ok' | 'solved' | 'strike', s: sound }
export function xAct(x, role, msg, now, solo) {
  const s = cur(x), b = book(x);
  if (role === 'blink') {
    if (msg.a === 'valve') { if (!x.twists.includes('valve')) return {}; x.valve = 0; return { r: 'ok', s: 'hiss' }; }
    if (s.type === 'wires' && msg.a === 'cut' && msg.i in s.wires && !s.cut.includes(msg.i)) { const right = msg.i === wireAnswer(s, b); if (right) s.cut.push(msg.i); return right ? { r: 'solved' } : { r: 'strike' }; }
    if (s.type === 'symbols' && msg.a === 'press' && msg.i in s.icons && !s.pressed.includes(msg.i)) { if (msg.i !== symbolAnswer(s, b)) return { r: 'strike' }; s.pressed.push(msg.i); return s.pressed.length === 4 ? { r: 'solved' } : { r: 'ok', s: 'clip' }; }
    if (s.type === 'code' && msg.a === 'code' && /^\d{3}$/.test(msg.v)) return msg.v === codeAnswer(s, b) ? { r: 'solved' } : { r: 'strike' };
  }
  if (role === 'hush' && msg.a === 'unlock' && x.jam <= 0 && !x.open[msg.page]) {
    if (!x.stages.some(q => q.type === msg.page)) return {};
    if (s.type === msg.page && String(msg.v) === s.key) { x.open[msg.page] = true; return { r: 'ok', s: 'clip' }; }
    x.jam = 3; return { r: 'ok', s: 'tick' };
  }
  if (msg.a === 'sync' && s.type === 'sync' && !s.taps[role] && role !== x.exposedRole) {
    if (!SIGNALS.includes(msg.v)) return {};
    if (msg.v !== s.target[role]) { s.taps = {}; s.msg = 'Wrong signal pressed.'; return { r: 'strike' }; }
    // Trust the sender's own clock (synchronised with ours) by up to 400 ms, so a slow connection isn't punished.
    s.taps[role] = Math.min(now, Math.max(now - 400, Number.isFinite(msg.at) ? msg.at : now)); s.firstAt ??= now; s.msg = null;
    const need = ROLES.filter(q => q !== x.exposedRole);
    if (need.every(q => s.taps[q])) { const t = Object.values(s.taps), d = Math.max(...t) - Math.min(...t); s.firstAt = null; if (d <= (solo ? 10000 : SYNC_WINDOW)) return { r: 'solved' }; s.taps = {}; s.msg = `Too far apart: ${(d / 1000).toFixed(2)} seconds. Count down together.`; return { r: 'ok', s: 'tick' }; }
    return { r: 'ok', s: 'clip' };
  }
  return {};
}
// Runs every tick. Returns the events that happened.
export function xTick(x, g, dt, r, now, solo) {
  const ev = [], s = cur(x);
  if (x.jam > 0 && (x.jam -= dt) <= 0) ev.push('sync');
  const b0 = Math.round(x.battery); if (x.scan.on && !x.flat) { x.battery = Math.max(0, x.battery - 11 * dt); if (!x.battery) { x.flat = true; ev.push('sync'); } } else { x.battery = Math.min(100, x.battery + 5 * dt); if (x.flat && x.battery >= 15) { x.flat = false; ev.push('sync'); } } if (Math.round(x.battery) !== b0) ev.push('battery');
  if (s.type === 'sync' && s.firstAt && now - s.firstAt > (solo ? 10000 : 2000)) { s.firstAt = null; s.taps = {}; s.msg = 'Not everyone pressed in time. Count down together.'; ev.push('sync'); }
  if (x.twists.includes('valve')) { x.valve += dt; if (x.valve >= VALVE_SECONDS) { x.valve = 0; ev.push('valve'); } else if (x.valve > VALVE_SECONDS - 8 && Math.floor(x.valve) !== Math.floor(x.valve - dt)) ev.push('whistle'); }
  if (x.radio && (x.radioLeft -= dt) <= 0) { x.radio = null; x.nextRadio = 30 + r() * 20; ev.push('sync'); }
  if (x.twists.includes('radio') && !x.radio && !solo && s.type !== 'sync' && (x.nextRadio -= dt) <= 0) { x.radio = pick(r, ROLES); x.radioLeft = 10; ev.push('radio'); }
  const warn = x.twists.includes('rules') && !x.ver && g.time <= 130 ? 'rules' : x.twists.includes('swap') && !solo && !x.swapped && g.time <= g.total / 2 + 6 ? 'swap' : null; if (warn !== (x.warn || null)) { x.warn = warn; ev.push('warn'); }
  if (x.twists.includes('rules') && !x.ver && g.time <= 120) { x.ver = 1; x.warn = null; if (s.type === 'symbols') s.pressed = []; ev.push('rules'); }
  if (x.twists.includes('swap') && !solo && !x.swapped && g.time <= g.total / 2) { x.swapped = true; x.warn = null; ev.push('swap'); }
  return ev;
}
