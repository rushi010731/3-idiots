// Lost & Boom: all rules live here. No browser or Node APIs, so the online server
// and the in-browser practice mode run exactly the same code.

import { xMake, xView, xAct, xTick, cur, X_LEVELS, TWISTS } from './xray.mjs';

export const ROLES = ['blink', 'muffle', 'hush'];
export const COLOURS = ['red', 'blue', 'yellow', 'green', 'white', 'purple'];
export const ICONS = ['eyecup', 'wingboot', 'squidbrella', 'moonfish', 'keysnail', 'cactusclock',
  'hatghost', 'cometpear', 'knotworm', 'bellcrab', 'lampleaf', 'toothtrain'];
export const TEXTURES = ['fuzzy', 'slimy', 'spiky', 'icy', 'warm', 'buzzing', 'crinkly', 'squishy'];
export const STATIONS = ['Little Dripping', 'Little Drippling', 'Great Dripping', 'Great Drooping',
  'Dropping-on-Sea', 'Drooping-on-Sea'];
export const MODULE_TYPES = ['straps', 'dial', 'stickers', 'hum', 'pump', 'pockets'];
export const HAZARDS = ['dark', 'steam', 'train', 'pages'];
export const GESTURES = ['1', '2', '3', '4', '5', '6', 'left', 'right', 'up', 'down', 'yes', 'no', 'stop', 'hurry', 'again', 'cheer', 'panic'];
const BLINK_GESTURES = ['yes', 'no', 'cheer', 'panic'];

export const LEVELS = [
  { name: 'First shift', time: 240, strikes: 3, modules: ['straps', 'dial'], hazards: [] },
  { name: 'Sticky fingers', time: 240, strikes: 3, modules: ['stickers', 'straps', 'dial'], hazards: [] },
  { name: 'Under pressure', time: 240, strikes: 3, modules: ['pump', 'stickers', 'dial'], hazards: ['dark'] },
  { name: 'Something in the pocket', time: 270, strikes: 3, modules: ['pockets', 'hum', 'straps'], hazards: ['dark'] },
  { name: 'The boiler room', time: 270, strikes: 3, modules: ['pump', 'hum', 'stickers', 'pockets'], hazards: ['steam'] },
  { name: 'Express service', time: 270, strikes: 3, modules: ['dial', 'straps', 'hum', 'pump', 'pockets'], hazards: ['train', 'steam'] },
  { name: 'Windy platform', time: 270, strikes: 3, modules: ['straps', 'dial', 'stickers', 'hum', 'pump', 'pockets'], hazards: ['pages', 'dark'] },
  { name: 'Last train out', time: 240, strikes: 2, modules: ['straps', 'dial', 'stickers', 'hum', 'pump', 'pockets'], hazards: HAZARDS },
];

export function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const int = (r, n) => Math.floor(r() * n);
export const pick = (r, a) => a[int(r, a.length)];
export function shuffle(r, a) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = int(r, i + 1); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
const diff = (a, b) => a.filter((x, i) => x !== b[i]).length;

// The manual is reshuffled for every suitcase, so nobody can learn it by heart.
export function makeManual(r) {
  const ladder = () => ({ order: shuffle(r, COLOURS), leave: pick(r, COLOURS) });
  const table = () => { const n = shuffle(r, [1, 2, 3, 4, 5, 6]); return Object.fromEntries(STATIONS.map((s, i) => [s, n[i]])); };
  const sheets = [];
  const base = shuffle(r, ICONS).slice(0, 7);
  while (sheets.length < 5) {
    const s = shuffle(r, base).slice(0, 6);
    if (sheets.every(o => diff(o, s) >= 3)) sheets.push(s);
  }
  const contours = shuffle(r, [0, 1, 2, 3, 4, 5, 6, 7]).slice(0, 6).map(n => [n & 4, n & 2, n & 1].map(b => (b ? 1 : -1)));
  const leverFor = shuffle(r, [1, 2, 3, 4, int(r, 4) + 1, int(r, 4) + 1]);
  return {
    straps: { brass: ladder(), steel: ladder() },
    dial: { red: table(), blue: table() },
    stickers: sheets,
    hum: contours.map((c, i) => ({ contour: c, lever: leverFor[i] })),

    pockets: { red: shuffle(r, TEXTURES), blue: shuffle(r, TEXTURES), yellow: shuffle(r, TEXTURES) },
    pump: Object.fromEntries(shuffle(r, [1, 2, 3, 4, 5]).slice(0, 4).map((z, i) => [['red', 'blue', 'yellow', 'green'][i], z])),
  };
}

const NEEDLE_PERIOD = 7; // seconds for the needle to sweep up and back
export const needleAt = held => { const p = (held % NEEDLE_PERIOD) / NEEDLE_PERIOD; return p < .5 ? p * 2 : 2 - p * 2; };

export function makeModule(type, r, manual) {
  const m = { type, solved: false };
  if (type === 'straps') {
    m.metal = pick(r, ['brass', 'steel']);
    m.straps = shuffle(r, COLOURS).slice(0, 5);
    m.open = m.straps.map(() => false);
  } else if (type === 'dial') {
    m.ring = pick(r, ['red', 'blue']); m.station = pick(r, STATIONS); m.pos = int(r, 6) + 1;
    if (manual.dial[m.ring][m.station] === m.pos) m.pos = m.pos % 6 + 1;
  } else if (type === 'stickers') {
    const s = [...pick(r, manual.stickers)];
    m.odd = int(r, 6);
    s[m.odd] = pick(r, ICONS.filter(x => !manual.stickers.some(q => q.includes(x))));
    m.icons = s;
  } else if (type === 'hum') {
    m.tune = int(r, manual.hum.length);
    let n = 4 + int(r, 3);
    m.notes = [n, ...manual.hum[m.tune].contour.map(d => (n += d * (1 + int(r, 2))))];
    m.levers = shuffle(r, [1, 2, 3, 4]);
  } else if (type === 'pump') {
    m.lamp = pick(r, Object.keys(manual.pump)); m.stage = 0; m.heldSince = null;
  } else if (type === 'pockets') {
    m.tag = pick(r, Object.keys(manual.pockets)); m.textures = shuffle(r, TEXTURES).slice(0, 4);
  }
  return m;
}

// What must be done next. Also used by the tests.
export function answer(m, manual) {
  switch (m.type) {
    case 'straps': { const l = manual.straps[m.metal]; return m.straps.indexOf(l.order.find(c => c !== l.leave && m.straps.includes(c) && !m.open[m.straps.indexOf(c)])); }
    case 'dial': return manual.dial[m.ring][m.station];
    case 'stickers': return m.odd;
    case 'hum': return m.levers.indexOf(manual.hum[m.tune].lever);
    case 'pump': return manual.pump[m.lamp];
    case 'pockets': return m.textures.indexOf(manual.pockets[m.tag].find(t => m.textures.includes(t)));
  }
}

// Returns 'ok' | 'solved' | 'strike' | null, plus an optional sound.
export function act(m, manual, a, i, now, r) {
  if (m.solved) return {};
  const done = () => { m.solved = true; return { r: 'solved' }; };
  const strike = { r: 'strike' };
  switch (m.type) {
    case 'straps':
      if (a !== 'press' || !(i in m.straps) || m.open[i]) return {};
      if (i !== answer(m, manual)) return strike;
      m.open[i] = true;
      return answer(m, manual) === -1 ? done() : { r: 'ok', s: 'clip' };
    case 'dial':
      if (a === 'turn') { m.pos = (m.pos - 1 + (i > 0 ? 1 : 5)) % 6 + 1; return { r: 'ok', s: 'tick' }; }
      if (a === 'press') return m.pos === answer(m, manual) ? done() : strike;
      return {};
    case 'stickers':
      if (a !== 'press' || !(i in m.icons)) return {};
      return i === m.odd ? done() : strike;
    case 'hum':
      if (a !== 'press') return {};
      if (i === -1) return { r: 'ok', hum: m.notes };
      if (!(i in m.levers)) return {};
      return i === answer(m, manual) ? done() : strike;
    case 'pump': {
      if (a === 'down') { m.heldSince = now; return { r: 'ok', s: 'pump' }; }
      if (a !== 'up' || m.heldSince === null) return {};
      const held = (now - m.heldSince) / 1000; m.heldSince = null;
      if (held < .35) return { r: 'ok', s: 'hiss' }; // a tap is only a feel, not an answer
      const n = needleAt(held), z = answer(m, manual);
      if (n < (z - 1) / 5 - .03 || n > z / 5 + .03) return strike;
      if (++m.stage === 2) return done();
      const old = m.lamp; m.lamp = pick(r, Object.keys(manual.pump).filter(c => c !== old));
      return { r: 'ok', s: 'hiss' };
    }
    case 'pockets':
      if (a !== 'press' || !(i in m.textures)) return {};
      return i === answer(m, manual) ? done() : strike;
  }
  return {};
}

// Each role is only ever sent what its robot can sense.
function moduleView(m, role, now) {
  const v = { type: m.type, solved: m.solved };
  if (role === 'hush') return v;
  if (m.type === 'straps') { v.open = m.open; if (role === 'muffle') { v.straps = m.straps; v.metal = m.metal; } }
  if (role === 'blink') { if (m.type === 'pockets') v.textures = m.textures; return v; }
  if (m.type === 'dial') Object.assign(v, { ring: m.ring, station: m.station, pos: m.pos });
  if (m.type === 'stickers') v.icons = m.icons;
  if (m.type === 'hum') v.levers = m.levers;
  if (m.type === 'pump') Object.assign(v, { lamp: m.lamp, stage: m.stage, held: m.heldSince === null ? null : (now - m.heldSince) / 1000 });
  if (m.type === 'pockets') v.tag = m.tag;
  return v;
}

const clamp = (n, a, b) => Math.min(b, Math.max(a, Number.isFinite(+n) ? +n : a));
const cleanText = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);

export class Room {
  constructor(code, { now = () => Date.now(), seed } = {}) {
    this.code = code; this.now = now; this.seed = seed;
    this.players = []; this.nextId = 1; this.phase = 'lobby'; this.round = null; this.epoch = 0;
    this.setup = { mode: 'campaign', level: 0, near: false, custom: { time: 240, strikes: 3, count: 3, hazards: [] }, xray: { level: 0, twists: [], traitor: false } };
    this.last = now();
  }
  get host() { return this.players.find(p => p.connected) || this.players[0]; }
  join({ name, token, send, solo = false }) {
    let p = token && this.players.find(q => q.token === token);
    // Someone who closed their tab has a new token: during a round, whoever joins takes the empty seat.
    if (!p && this.phase !== 'lobby') { const empty = this.players.filter(q => !q.connected); p = empty.find(q => q.name === cleanText(name, 16)) || empty[0]; if (p) { p.token = token; p.name = cleanText(name, 16) || p.name; } }
    if (p) { p.replaced?.(); p.send = send; p.connected = true; }
    else {
      if (this.phase === 'lobby') this.players = this.players.filter(q => q.connected);
      if (this.players.length >= 3) return { error: 'This room already has three people in it.' };
      const taken = this.players.map(q => q.role);
      p = { id: this.nextId++, name: cleanText(name, 16) || 'Porter', token, send, connected: true, solo, role: ROLES.find(r => !taken.includes(r)) };
      this.players.push(p);
    }
    p.send({ t: 'you', id: p.id, code: this.code });
    this.sync();
    return { player: p };
  }
  leave(p) {
    p.connected = false;
    if (this.phase === 'lobby') this.players = this.players.filter(q => q !== p);
    if (this.round) for (const m of this.round.modules) if (p.role === 'blink' && m.heldSince) m.heldSince = null;
    this.sync();
  }
  get solo() { return !!this.players[0]?.solo; }
  get missing() { return this.phase !== 'lobby' && this.players.some(p => !p.connected) ? this.players.filter(p => !p.connected).map(p => p.name) : []; }
  restricted() { return this.phase === 'play' || this.phase === 'intro'; }
  get x() { return this.round?.x || null; }
  canSpeak(p) { return !this.restricted() || (this.x ? this.x.radio !== p.role : p.role !== 'hush'); }
  canHear(p) { return !(this.restricted() && !this.x && p.role === 'muffle'); }
  rolesOf(p) { // an exposed traitor's screen is handed to the Defuser
    if (p.solo) return ROLES;
    const lost = this.x?.exposedRole; return lost && p.role === 'blink' ? ['blink', lost] : [p.role];
  }
  has(p, role) { return this.rolesOf(p).includes(role) && !(this.x?.exposed && p.id === this.x.traitor); }

  sync() { for (const p of this.players) if (p.connected) p.send(this.view(p)); }
  toRoles(roles, msg) { for (const p of this.players) if (p.connected && (p.solo || roles.includes(p.role))) p.send({ ...msg, for: roles }); }
  view(p) {
    const v = { t: 'state', phase: this.phase, code: this.code, setup: this.setup, host: this.host?.id, missing: this.missing, solo: this.solo,
      players: this.players.map(({ id, name, role, connected }) => ({ id, name, role, connected })) };
    const g = this.round;
    if (g) {
      v.epoch = this.epoch; v.title = g.title; v.result = g.result; v.no = g.no; v.score = g.score; v.intro = Math.ceil(g.intro);
      v.count = g.modules.length; v.seconds = g.total; v.reason = g.reason;
      v.left = this.phase === 'end' ? Math.ceil(g.time) : undefined;
      const views = {};
      if (g.x) {
        const x = g.x, over = this.phase === 'end'; v.xray = true; v.count = x.stages.length;
        v.traitor = x.traitor && (over || x.exposed) ? x.traitor : null; v.youTraitor = !!x.traitor && x.traitor === p.id; v.hunt = !!x.traitor; v.votes = x.votes;
        for (const role of this.rolesOf(p)) views[role] = { ...xView(x, role), time: Math.ceil(g.time), strikes: g.strikes, max: g.max, hazards: {} };
      } else for (const role of p.solo ? ROLES : [p.role]) {
        const w = views[role] = { modules: g.modules.map(m => moduleView(m, role, this.now())), hazards: { dark: g.dark && role !== 'blink', steam: g.steam > 0 && role === 'muffle', train: g.train > 0 } };
        if (role === 'muffle') Object.assign(w, { time: Math.ceil(g.time), strikes: g.strikes, max: g.max });
        if (role === 'hush') { w.manual = Object.fromEntries(g.modules.map(m => [m.type, g.manual[m.type]])); }
      }
      v.views = views;
    }
    return v;
  }

  start() {
    const s = this.setup; let cfg;
    if (this.home) { for (const q of this.players) q.role = this.home[q.id] || q.role; this.home = null; }
    if (s.mode === 'xray') return this.beginX();
    if (s.mode === 'campaign') cfg = { ...LEVELS[s.level], title: `Shift ${s.level + 1}: ${LEVELS[s.level].name}` };
    else if (s.mode === 'endless') cfg = this.endlessCfg(1);
    else cfg = { title: 'Custom suitcase', time: s.custom.time, strikes: s.custom.strikes, count: s.custom.count, hazards: s.custom.hazards };
    this.begin(cfg, 0, 1, 0);
  }
  endlessCfg(no) {
    return { title: `Suitcase ${no}`, time: 0, strikes: 3, count: Math.min(6, 2 + Math.floor((no - 1) / 2)), hazards: no < 3 ? [] : no < 5 ? ['dark', 'steam'] : HAZARDS };
  }
  begin(cfg, strikes, no, carry) {
    const r = rngFrom(this.seed ?? Math.floor(Math.random() * 2 ** 32));
    if (this.seed !== undefined) this.seed++;
    const types = cfg.modules || shuffle(r, MODULE_TYPES).slice(0, cfg.count);
    const manual = makeManual(r);
    const time = cfg.time || Math.min(300, carry + (no === 1 ? 150 : 35 + 20 * types.length));
    this.round = { title: cfg.title, r, manual, modules: types.map(t => makeModule(t, r, manual)), time, total: Math.round(time), strikes, max: cfg.strikes,
      hazards: cfg.hazards, nextHazard: 25 + r() * 15, dark: false, steam: 0, train: 0, intro: no > 1 ? 4 : 9, no, score: no - 1, result: null };
    this.phase = 'intro'; this.epoch++; this.last = this.now(); this.sync();
  }
  beginX() {
    const s = this.setup.xray, L = X_LEVELS[s.level], r = rngFrom(this.seed ?? Math.floor(Math.random() * 2 ** 32)); if (this.seed !== undefined) this.seed++;
    const traitor = s.traitor && !this.solo, x = xMake(r, L.stages, s.twists.filter(t => !(traitor && t === 'swap')), s.level);
    if (traitor) x.traitor = pick(r, this.players.filter(p => p.role !== 'blink')).id;
    this.home = Object.fromEntries(this.players.map(p => [p.id, p.role]));
    this.round = { x, title: `X-ray ${s.level + 1}: ${L.name}`, r, modules: [], hazards: [], time: 300, total: 300, strikes: 0, max: 3, steam: 0, train: 0, dark: false, intro: 12, no: 1, score: 0, result: null };
    this.phase = 'intro'; this.epoch++; this.last = this.now(); this.sync();
  }
  strike(why, m) {
    const g = this.round; g.strikes++; this.toRoles(ROLES, { t: 'fx', fx: 'strike', m, why });
    if (g.strikes >= g.max) { this.finish('boom', 'strikes'); return true; }
    return false;
  }
  tickX(dt) {
    const g = this.round, x = g.x; let dirty = false;
    for (const e of xTick(x, g, dt, g.r, this.now(), this.solo)) {
      if (e === 'battery') this.toRoles(['muffle'], { t: 'battery', v: Math.round(x.battery), p: x.twists.includes('valve') ? x.valve / 40 : null });
      else if (e === 'whistle') this.toRoles(ROLES, { t: 'fx', fx: 'whistle' });
      else if (e === 'valve') { if (this.strike('The pressure valve burst.')) return true; dirty = true; }
      else if (e === 'swap') { for (const p of this.players) p.role = ROLES[(ROLES.indexOf(p.role) + 1) % 3]; x.scan.on = false; const s = cur(x); if (s.taps) { s.taps = {}; s.firstAt = null; } this.toRoles(ROLES, { t: 'fx', fx: 'event', e }); dirty = true; }
      else { if (e !== 'sync') this.toRoles(ROLES, { t: 'fx', fx: 'event', e, role: x.radio, warn: x.warn }); dirty = true; }
    }
    return dirty;
  }
  handleX(p, msg) {
    const g = this.round, x = g.x;
    if (msg.t === 'scan') { if (!this.has(p, 'muffle')) return; const on = !!msg.on, was = JSON.stringify(xView(x, 'muffle').seen); x.scan = { x: clamp(msg.x, -1.9, 1.9), y: clamp(msg.y, -1.3, 1.3), on }; if (JSON.stringify(xView(x, 'muffle').seen) !== was) this.sync(); return; }
    if (msg.t === 'accuse') {
      if (!x.traitor || x.exposed || !this.players.some(q => q.id === msg.id && q !== p)) return;
      x.votes = { ...x.votes, [p.id]: x.votes[p.id] === msg.id ? null : msg.id };
      if (Object.values(x.votes).filter(v => v === msg.id).length === 2) {
        x.votes = {};
        if (msg.id === x.traitor) { x.exposed = true; x.exposedRole = this.players.find(q => q.id === msg.id).role; g.time += 30; g.total = Math.max(g.total, Math.ceil(g.time)); this.toRoles(ROLES, { t: 'fx', fx: 'event', e: 'caught' }); }
        else { this.toRoles(ROLES, { t: 'fx', fx: 'event', e: 'innocent' }); if (this.strike('You accused an innocent person.')) return; }
      }
      return this.sync();
    }
    const role = p.solo || x.exposed ? (this.has(p, msg.as) ? msg.as : p.role) : p.role; if (!this.has(p, role)) return;
    const out = xAct(x, role, msg, this.now(), this.solo); if (!out.r) return;
    if (out.s) this.toRoles(ROLES, { t: 'fx', fx: out.s });
    if (out.r === 'strike' && this.strike()) return;
    if (out.r === 'solved') { this.toRoles(ROLES, { t: 'fx', fx: 'solved' }); if (x.i === x.stages.length - 1) return this.finish('win'); x.i++; if (cur(x).type !== 'sync' && x.stages.slice(0, x.i).every(s => s.type !== cur(x).type)) x.open[cur(x).type] = false; }
    this.sync();
  }
  finish(result, reason) {
    const g = this.round; g.result = result; g.reason = reason; this.phase = 'end';
    if (result === 'win') g.score = g.no;
    for (const p of this.players) if (p.connected) p.send({ t: 'fx', fx: result === 'win' ? 'win' : 'boom' });
    this.sync();
  }

  tick() {
    const now = this.now(), dt = Math.min(1, (now - this.last) / 1000); this.last = now;
    const g = this.round;
    if (!g || this.missing.length) return;
    if (this.phase === 'intro') {
      const b = Math.ceil(g.intro); g.intro -= dt;
      if (g.intro <= 0) { this.phase = 'play'; this.sync(); } else if (Math.ceil(g.intro) !== b) this.sync();
      return;
    }
    if (this.phase !== 'play') return;
    const before = Math.ceil(g.time);
    g.time -= dt * (1 + .25 * g.strikes); // every mistake speeds the clock up by a quarter
    if (g.time <= 0) { g.time = 0; return this.finish('boom', 'time'); }
    const sec = Math.ceil(g.time);
    if (sec !== before) {
      this.toRoles(g.x ? ROLES : ['muffle'], { t: 'time', time: sec });
      if (sec <= 30 || sec % 2 === 0) this.toRoles(g.x ? ROLES : ['blink', 'hush'], { t: 'fx', fx: 'beep', hot: sec <= 30 });
    }
    if (g.x) { if (this.tickX(dt) && this.phase === 'play') this.sync(); return; }
    let dirty = false;
    if (g.steam > 0 && (g.steam -= dt) <= 0) dirty = true;
    if (g.train > 0 && (g.train -= dt) <= 0) dirty = true;
    if (g.hazards.length && !g.dark && g.steam <= 0 && g.train <= 0 && (g.nextHazard -= dt) <= 0) {
      const h = pick(g.r, g.hazards); g.nextHazard = 28 + g.r() * 18; this.hazard(h); dirty = true;
    }
    if (dirty) this.sync();
  }
  hazard(h) {
    const g = this.round;
    if (h === 'dark') g.dark = true;
    if (h === 'steam') g.steam = 25;
    if (h === 'train') g.train = 9;
    const who = { dark: ['blink', 'hush', 'muffle'], steam: ['blink', 'hush', 'muffle'], train: ROLES, pages: ['hush', 'blink'] }[h];
    this.toRoles(who, { t: 'fx', fx: 'hazard', h });
  }

  handle(p, msg) {
    if (!msg || typeof msg !== 'object') return;
    const g = this.round, isHost = p === this.host, playing = this.phase === 'play' && !this.missing.length;
    switch (msg.t) {
      case 'role': {
        if (this.phase !== 'lobby' || !ROLES.includes(msg.role) || p.solo) return;
        const other = this.players.find(q => q !== p && q.role === msg.role);
        if (other) other.role = p.role; // swap seats
        p.role = msg.role; return this.sync();
      }
      case 'shuffle': {
        if (this.phase !== 'lobby' || !isHost) return;
        const rs = shuffle(Math.random, ROLES); this.players.forEach((q, i) => { q.role = rs[i]; }); return this.sync();
      }
      case 'setup': {
        if (this.phase !== 'lobby' || !isHost) return;
        const s = msg.setup || {}, c = s.custom || {}, x = s.xray || {};
        this.setup = { mode: ['campaign', 'endless', 'custom', 'xray'].includes(s.mode) ? s.mode : 'campaign', level: Math.floor(clamp(s.level, 0, LEVELS.length - 1)), near: !!s.near,
          xray: { level: Math.floor(clamp(x.level, 0, X_LEVELS.length - 1)), twists: TWISTS.filter(t => Array.isArray(x.twists) && x.twists.includes(t)), traitor: !!x.traitor },
          custom: { time: Math.floor(clamp(c.time, 60, 600)), strikes: Math.floor(clamp(c.strikes, 1, 5)), count: Math.floor(clamp(c.count, 1, 6)), hazards: HAZARDS.filter(h => Array.isArray(c.hazards) && c.hazards.includes(h)) } };
        return this.sync();
      }
      case 'start':
        if (!isHost || !['lobby', 'end'].includes(this.phase)) return;
        if (!this.solo && this.players.filter(q => q.connected).length !== 3) return;
        if (this.phase === 'end' && msg.next && g.result === 'win' && this.setup.mode === 'campaign') this.setup.level = Math.min(LEVELS.length - 1, this.setup.level + 1);
        if (this.phase === 'end' && msg.next && g.result === 'win' && this.setup.mode === 'xray') { const x = this.setup.xray; x.level = Math.min(X_LEVELS.length - 1, x.level + 1); x.twists = [...X_LEVELS[x.level].twists]; }
        return this.start();
      case 'lobby':
        if (!isHost || (this.phase !== 'end' && !this.missing.length && !this.solo)) return;
        this.phase = 'lobby'; this.round = null; if (this.home) { for (const q of this.players) q.role = this.home[q.id] || q.role; this.home = null; } this.players = this.players.filter(q => q.connected); return this.sync();
      case 'skip': if (this.phase === 'intro' && (isHost)) { g.intro = 0; } return;
      case 'clock': return p.send({ t: 'clock', c: msg.c, s: this.now() });
      case 'scan': case 'accuse': if (playing && g.x) this.handleX(p, msg); return;
      case 'act': {
        if (g?.x) { if (playing) this.handleX(p, msg); return; }
        if (!playing || !this.has(p, 'blink') || !Number.isInteger(msg.m) || !g.modules[msg.m] || !Number.isInteger(msg.i ?? 0)) return;
        const m = g.modules[msg.m], out = act(m, g.manual, msg.a, msg.i ?? 0, this.now(), g.r);
        if (!out.r) return;
        if (out.s) this.toRoles(['blink', 'hush'], { t: 'fx', fx: out.s });
        if (out.hum) { this.toRoles(['blink', 'hush'], { t: 'fx', fx: 'hum', notes: out.hum }); return; }
        if (out.r === 'strike') {
          g.strikes++; this.toRoles(ROLES, { t: 'fx', fx: 'strike', m: msg.m });
          if (g.strikes >= g.max) return this.finish('boom', 'strikes');
        }
        if (out.r === 'solved') {
          this.toRoles(ROLES, { t: 'fx', fx: 'solved', m: msg.m });
          if (g.modules.every(q => q.solved)) {
            if (this.setup.mode !== 'endless') return this.finish('win');
            return this.begin(this.endlessCfg(g.no + 1), g.strikes, g.no + 1, g.time);
          }
        }
        return this.sync();
      }
      case 'hand': // Blink's hand, in suitcase panel units
        if (!playing || !this.has(p, 'blink')) return;
        return this.toRoles(['muffle'], { t: 'hand', x: clamp(msg.x, -2.2, 2.2), y: clamp(msg.y, -1.7, 1.7), d: !!msg.d });
      case 'arm': // Hush waving an arm freely
        if (!this.restricted() || !this.has(p, 'hush')) return;
        return this.toRoles(['muffle'], { t: 'arm', x: clamp(msg.x, -1, 1), y: clamp(msg.y, -1, 1), on: !!msg.on });
      case 'gesture': {
        if (!GESTURES.includes(msg.g) || !this.restricted()) return;
        const role = p.solo && ROLES.includes(msg.as) ? msg.as : p.role;
        if (g.x) return this.toRoles(ROLES, { t: 'gesture', role, g: msg.g, ping: true });
        if (role === 'blink' && !BLINK_GESTURES.includes(msg.g)) return;
        return this.toRoles(['muffle', 'hush'], { t: 'gesture', role, g: msg.g });
      }
      case 'lamp': if (playing && g.dark && this.has(p, 'hush')) { g.dark = false; this.toRoles(['blink', 'hush'], { t: 'fx', fx: 'clip' }); this.sync(); } return;
      case 'wipe': if (playing && g.steam > 0 && this.has(p, 'muffle')) { g.steam = 0; this.sync(); } return;
      case 'chat': {
        const text = cleanText(msg.text, 140); if (!text) return;
        const as = p.solo && ROLES.includes(msg.as) ? msg.as : p.role;
        if (p.solo ? this.restricted() && !g.x && as === 'hush' : !this.canSpeak(p)) return;
        for (const q of this.players) if (q.connected && (q === p || this.canHear(q))) q.send({ t: 'chat', name: p.name, id: p.id, role: as, text });
      }
    }
  }
  audio(p, bytes, wrap) { // relay one voice frame to everyone allowed to hear it
    if (this.setup.near || !this.canSpeak(p)) return;
    for (const q of this.players) if (q !== p && q.connected) {
      if (this.canHear(q)) q.sendRaw?.(wrap(p.id, bytes));
      else if (this.now() - (q.lastTalk?.[p.id] || 0) > 150) { (q.lastTalk ??= {})[p.id] = this.now(); q.send({ t: 'talk', id: p.id }); }
    }
  }
}
