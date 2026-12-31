import { createStage, HEX } from './scene.js';
import { drawIcon } from './icons.js';
import * as A from './audio.js';
import { Room, ROLES, LEVELS, HAZARDS } from './shared/game.mjs';
import { X_LEVELS, TWISTS, SIGNALS } from './shared/xray.mjs';

const $ = s => document.querySelector(s), ui = $('#ui'), hud = $('#hud');
// Small DOM helper: text is always set as text, never as markup.
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'style') Object.assign(e.style, v); else if (k === 'aria') for (const [a, b] of Object.entries(v)) e.setAttribute('aria-' + a, b); else if (k in e) e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false)); return e;
}
const INFO = {
  blink: { name: 'Blink', col: '#e0a32a', short: 'Handles the bomb. Can\'t see.', can: 'You are the only one who can touch the suitcase. You can hear and talk.', cant: 'You can\'t see a thing. Feel around, then ask what you are holding.' },
  muffle: { name: 'Muffle', col: '#1f7a78', short: 'Sees everything. Can\'t hear.', can: 'You see the suitcase, the clock, Blink\'s hand and Hush\'s signals. You can talk.', cant: 'You can\'t hear anyone. Watch Hush for answers, then guide Blink\'s hand.' },
  hush: { name: 'Hush', col: '#74406f', short: 'Reads the manual. Can\'t speak.', can: 'You have the manual and hear everything. Signal to Muffle with numbers, pointing and miming.', cant: 'You can\'t talk and can\'t see inside the suitcase. Only Muffle can see you.' },
};
const XINFO = {
  blink: { ...INFO.blink, job: 'Defuser', short: 'Works on the outside: wires, buttons, dials.', can: 'You see the outside of the suitcase and are the only one who can cut, press and turn.', cant: 'You don\'t know what is real or what the rules are. Describe everything.' },
  muffle: { ...INFO.muffle, job: 'Scanner', short: 'Sees inside with the X-ray.', can: 'Hold the mouse button to X-ray the suitcase. You see live wires, fake parts and hidden notes.', cant: 'You can\'t see colours or symbols, and the battery runs down while you scan.' },
  hush: { ...INFO.hush, job: 'Expert', short: 'Reads the rule book.', can: 'You have the rule book. Ask the Defuser for the page key to unlock each page.', cant: 'You can\'t see the suitcase at all. Ask good questions.' },
};
const TW = { rules: 'New rule book at 2:00', valve: 'Pressure valve every 40 seconds', radio: 'Radio trouble', swap: 'Everyone changes role halfway' };
const about = r => (st?.xray || (st?.phase === 'lobby' && st.setup.mode === 'xray') ? XINFO : INFO)[r];
const HZ = { dark: 'Power cuts', steam: 'Steam leaks', train: 'Passing trains', pages: 'Gusts of wind' };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('lb.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('lb.' + k, JSON.stringify(v)); } catch { /* private window */ } } };
let token; try { token = sessionStorage.getItem('lb.token'); } catch { /* private window */ }
if (!token) { token = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); try { sessionStorage.setItem('lb.token', token); } catch { /* private window */ } }

const stage = createStage($('#stage'));
let lan = null, openRooms = [], st = null, me = null, net = null, view = 'blink', online = false, publicUrl = null, error = '', busy = false, myName = store.get('name', ''), tab = null, letters = store.get('letters', false), cover = '', micWant = false, micErr = '', down = null, squeeze = null;
stage.setLetters(letters); A.setLevels(store.get('levels', {}));
let offset = 0, entry = '', lens = { x: 0, y: 0 }, battery = null;
const mine = () => st?.players.find(p => p.id === me)?.role;
const screens = () => st?.solo ? ROLES : Object.keys(st?.views || {});
const role = () => st?.solo || (st?.xray && screens().length > 1 && screens().includes(view)) ? view : mine();
const isHost = () => st?.host === me, inRound = () => st && st.phase !== 'lobby';
const send = m => net?.send(m);
const hashCode = () => /^[A-Za-z]{4}$/.test(location.hash.slice(1)) ? location.hash.slice(1).toUpperCase() : '';

/* ---------- connections ---------- */
function connect(code) {
  busy = true; error = ''; render();
  let ws, tries = 0, closed = false, joined = false, room = code;
  const open = () => {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`); ws.binaryType = 'arraybuffer';
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', code: room, name: myName, token }));
    ws.onmessage = e => {
      if (typeof e.data !== 'string') { const b = new Uint8Array(e.data), p = st?.players.find(q => q.id === b[0]); const l = A.playVoice(b[0], b.subarray(1)); if (p) stage.talk(p.role, l); return; }
      const m = JSON.parse(e.data); if (m.t === 'you') { joined = true; tries = 0; room = m.code; const best = { rtt: 1e9 }; clockSync = best; for (let i = 0; i < 6; i++) setTimeout(() => net?.send({ t: 'clock', c: Date.now() }), 200 + i * 350); } if (m.t === 'error') { closed = true; ws.close(); drop(m.text); return; } receive(m);
    };
    ws.onclose = e => {
      if (closed) return; if (e.code === 4001) { closed = true; return drop('This seat was opened in another tab.'); }
      if (!joined && tries > 1) { closed = true; return drop('Could not reach the game server. Is it still running?'); }
      if (++tries > 8) { closed = true; return drop('The connection was lost.'); } line(null, 'Connection lost. Trying again...'); setTimeout(open, 600 * tries);
    };
  };
  net = { send: m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }, voice: b => { if (ws?.readyState === 1 && ws.bufferedAmount < 30000) ws.send(b); }, close() { closed = true; ws?.close(); } };
  open();
}
function practice() {
  const room = new Room('SOLO'), out = room.join({ name: myName || 'You', token, solo: true, send: m => queueMicrotask(() => receive(structuredClone(m))) }), id = setInterval(() => room.tick(), 100);
  room.setup = { ...room.setup, level: Math.min(store.get('done', 0), LEVELS.length - 1) }; room.sync();
  net = { send: m => room.handle(out.player, m), voice() {}, close: () => clearInterval(id), room };
}
function drop(text = '') { net?.close(); net = null; st = null; me = null; busy = false; error = text; cover = ''; A.stopMic(); micWant = false; A.setTense(false); A.setMuffled(false); if (location.hash) history.replaceState(null, '', location.pathname); stage.update({ phase: 'lobby' }, 'lobby'); render(); }

/* ---------- incoming ---------- */
let clockSync = { rtt: 1e9 }, lastPhase = '', lastEpoch = 0;
function receive(m) {
  if (m.t === 'you') { me = m.id; busy = false; if (m.code !== 'SOLO') history.replaceState(null, '', '#' + m.code); return; }
  if (m.t === 'clock') { const n = Date.now(), rtt = n - m.c; if (rtt < clockSync.rtt) { clockSync.rtt = rtt; offset = m.s - (m.c + n) / 2; } return; }
  if (m.t === 'battery') { battery = m; return bars(); }
  if (m.t === 'state') {
    if (m.xray && st?.xray && m.views[role()]?.stage !== st.views?.[role()]?.stage) { hudFeel(''); tab = null; } st = m; if (st.phase !== lastPhase || st.epoch !== lastEpoch) { if (st.phase === 'intro' && st.solo) view = 'muffle'; if (st.phase === 'intro') { tab = null; squeeze = null; entry = ''; battery = null; if (!st.solo) view = mine(); } if (st.phase === 'end' && st.result === 'win' && st.setup.mode === 'campaign') won('done', st.setup.level); if (st.phase === 'end' && st.result === 'win' && st.setup.mode === 'xray') won('xdone', st.setup.xray.level); if (st.phase === 'end' && st.setup.mode === 'endless') store.set('best', Math.max(store.get('best', 0), st.score)); }
    lastPhase = st.phase; lastEpoch = st.epoch; return apply();
  }
  if (m.for && !m.for.includes(role())) return;
  if (m.t === 'time' && st?.xray) { for (const v of Object.values(st.views)) v.time = m.time; const v = st.views[role()]; stage.clock(m.time, v.strikes, v.max); return bars(); }
  if (m.t === 'time') { const v = st?.views?.muffle; if (v) { v.time = m.time; if (role() === 'muffle') stage.clock(m.time, v.strikes, v.max); } }
  if (m.t === 'hand') stage.setHand(m.x, m.y, m.d);
  if (m.t === 'arm') stage.arm(m);
  if (m.t === 'gesture') { stage.gesture(m.role, m.g); if (m.ping) { line(INFO[m.role].name + ' pings', (GEST.find(g => g[0] === m.g) || [0, m.g])[1]); A.fx('tick'); } }
  if (m.t === 'talk') { const p = st?.players.find(q => q.id === m.id); if (p) stage.talk(p.role, .8); }
  if (m.t === 'chat') { line(st?.solo ? INFO[m.role].name : m.name, m.text); stage.talk(m.role, 1); }
  if (m.t === 'fx') {
    if (m.fx === 'event') { const t = { rules: 'New rule book! The old answers no longer count.', swap: null, radio: null, warn: null, caught: 'Traitor caught! The Defuser gets their screen, and 30 more seconds.', innocent: 'Wrong person. That one is innocent.' }[m.e]; if (m.e === 'warn') return; if (t) toast(t); if (m.e === 'swap') setTimeout(() => { const r = mine(); if (r) toast(`All change! You are now the ${XINFO[r].job}`); }, 60); }
    if (m.why) toast(m.why);
    if (m.fx === 'boom' || m.fx === 'win') setTimeout(() => ROLES.forEach(q => stage.gesture(q, m.fx === 'win' ? 'cheer' : 'panic')), 50);
    if (m.fx === 'boom') { stage.shake(1); flash(''); A.setMuffled(false); } if (m.fx === 'strike') { stage.shake(.45); flash('bad'); }
    A.fx(m.fx, m); if (m.fx === 'hazard') { if (m.h === 'pages') { tab = 'cover'; if (role() === 'hush') line(null, 'A gust of wind slams the manual shut!'); render(); } if (m.h === 'train' && role() !== 'muffle') line(null, 'A train thunders past. Nobody can hear a thing!'); }
  }
}
const won = (k, i) => store.set(k, [...new Set([...[].concat(store.get(k, [])), i])]);
function toast(t) { const e = h('div', { className: 'toast', role: 'status' }, t); document.body.append(e); setTimeout(() => e.remove(), 3200); }
function flash(c) { const f = $('#flash'); f.className = ''; void f.offsetWidth; f.className = 'on ' + c; }
function line(who, text) { const p = h('p', {}, who ? h('b', {}, who + ': ') : '', text); $('#lines').append(p); while ($('#lines').children.length > 5) $('#lines').firstChild.remove(); setTimeout(() => p.remove(), 7000); }
function apply() {
  const r = role(); stage.update(st, r); const live = st.phase === 'play' || st.phase === 'intro';
  A.setTense(live); A.setMuffled(live && r === 'muffle' && !st.xray && !st.setup.near); A.setLoud(live && r === 'muffle' && !st.xray && st.setup.near && !st.solo); if (r === 'blink' && st.xray) stage.entry(entry); A.setTrain(!!st.views?.[r]?.hazards.train); steam(!!st.views?.[r]?.hazards.steam && st.phase === 'play'); render();
}

/* ---------- screens ---------- */
let sig = '';
function render() {
  const r = role(), scr = !st ? 'home' : st.phase === 'lobby' ? 'lobby' : 'round';
  document.body.className = r && inRound() ? 'r-' + r : '';
  $('#bar').hidden = !st; const live = st && (st.phase === 'play' || st.phase === 'intro'); const cut = st?.xray && st.views[mine()]?.radio === mine(), mute = live && !st.solo && (st.xray ? cut : r === 'hush');
  const mb = $('#bMic'); mb.hidden = !!st?.solo || !!st?.setup.near; if (st?.setup.near && A.micOn) { micWant = false; A.stopMic(); } mb.textContent = mute ? st.xray ? 'Radio is down' : 'Scarf over your mouth' : A.micOn && micWant ? 'Mic is on' : 'Turn mic on'; mb.disabled = mute; mb.className = A.micOn && micWant && !mute ? 'on' : ''; $('#bChat').disabled = mute || (live && r === 'hush' && !st.xray);
  // Skip rebuilding when nothing visible changed, so that clicks and typing are never interrupted.
  const next = JSON.stringify([scr, st && { ...st, intro: 0, views: st.views?.[r] && { ...st.views[r], time: 0, battery: 0, scan: 0, seen: 0, pressure: 0 } }, r, tab, error, busy, online, publicUrl, lan, openRooms, letters, cover]); if ($('#count') && st) $('#count').textContent = st.intro; bars(); if (next === sig) return; sig = next;
  const f = document.activeElement, keep = f?.id && f.matches('#ui input,#hud input') ? [f.id, f.value] : null;
  if (scr === 'home') home(); else if (scr === 'lobby') lobby(); else round(r);
  if (keep && $('#' + keep[0])) { const e = $('#' + keep[0]); if (e.type === 'text') e.value = keep[1]; e.focus(); }
  $('#tags').hidden = scr === 'round'; if (scr !== 'round') { hud.hidden = true; hud.replaceChildren(); }
}
function home() {
  const code = hashCode(), begin = f => () => { myName = $('#name').value.trim(); store.set('name', myName); A.unlock(); f(); };
  const join = begin(() => { const c = $('#code').value.trim().toUpperCase(); if (c.length !== 4) { error = 'A room code has four letters.'; return render(); } connect(c); });
  ui.replaceChildren(h('section', { className: 'card' }, h('h1', {}, 'Lost & Boom'), h('p', {}, 'Somebody keeps handing in ticking suitcases. One of you can\'t see, one can\'t hear and one can\'t speak. Good luck.'),
    h('label', {}, 'Your name', h('input', { type: 'text', id: 'name', maxLength: 16, value: $('#name')?.value ?? myName, autocomplete: 'off' })),
    error && h('p', { className: 'err', role: 'alert' }, error),
    online && !code && openRooms.map(r => h('button', { className: 'go', 'data-room': r.code, disabled: busy, onclick: begin(() => connect(r.code)) }, `Join ${r.host}'s room (${r.n} of 3)`)),
    online && [code ? h('button', { className: 'go', disabled: busy, onclick: join }, `Join room ${code}`) : h('button', { className: openRooms.length ? '' : 'go', id: 'create', disabled: busy, onclick: begin(() => connect('')) }, 'Open a new room'),
      h('div', { className: 'row' }, h('input', { type: 'text', id: 'code', maxLength: 4, placeholder: 'Code', value: code, autocomplete: 'off', aria: { label: 'Room code' }, onkeydown: e => { if (e.key === 'Enter') join(); } }), h('button', { id: 'join', disabled: busy, onclick: join }, 'Join with code'))],
    h('button', { id: 'solo', className: online ? '' : 'go', onclick: begin(practice) }, 'Practise alone'), film !== false && h('button', { id: 'how', onclick: () => howTo() }, 'How to play (2 min video)'),
    h('p', { className: 'note' }, online ? 'You need three people to play together. In practice you play all three.' : 'This page is the practice version, where you play all three people. Playing with friends needs the downloaded game.')));
}
function lobby() {
  const host = isHost(), s = st.setup, done = [].concat(store.get('done', [])), xdone = [].concat(store.get('xdone', [])), set = o => send({ t: 'setup', setup: { ...s, ...o, custom: { ...s.custom, ...o.custom }, xray: { ...s.xray, ...o.xray } } });
  const local = /^(localhost|127\.|\[?::1)/.test(location.hostname), link = (local ? publicUrl || lan?.http || location.origin : location.origin.startsWith('https') && lan?.http && !publicUrl ? lan.http : location.origin) + '/#' + st.code;
  const seats = ROLES.map(r => { const p = st.players.find(q => q.role === r); return h('button', { className: 'seat' + (p?.id === me && !st.solo ? ' me' : ''), 'data-role': r, disabled: st.solo, onclick: () => send({ t: 'role', role: r }) }, h('i', { style: { background: INFO[r].col } }), h('span', {}, about(r).name + (about(r).job ? `, ${about(r).job}` : ''), h('small', {}, about(r).short)), h('span', {}, st.solo ? 'You' : p ? p.name + (p.id === me ? ' (you)' : '') : 'Free')); });
  const mode = { campaign: () => [h('div', { className: 'levels' }, LEVELS.map((l, i) => h('button', { disabled: !host, title: l.name, className: done.includes(i) ? 'won' : '', aria: { pressed: s.level === i, label: `Shift ${i + 1}, ${l.name}` }, onclick: () => set({ level: i }) }, i + 1))), h('p', {}, h('b', {}, LEVELS[s.level].name), `. ${LEVELS[s.level].modules.length} locks, ${Math.floor(LEVELS[s.level].time / 60)}:${String(LEVELS[s.level].time % 60).padStart(2, '0')} on the clock${LEVELS[s.level].hazards.length ? '. Expect ' + LEVELS[s.level].hazards.map(x => HZ[x].toLowerCase()).join(', ') : ''}.`)],
    endless: () => h('p', {}, `One suitcase after another, with the time you save carried over. Three mistakes and it's over. Your best: ${store.get('best', 0)}.`),
    xray: () => [h('div', { className: 'levels' }, X_LEVELS.map((l, i) => h('button', { disabled: !host, title: l.name, className: xdone.includes(i) ? 'won' : '', aria: { pressed: s.xray.level === i, label: `X-ray ${i + 1}, ${l.name}` }, onclick: () => set({ xray: { level: i, twists: l.twists } }) }, i + 1))), h('p', {}, h('b', {}, X_LEVELS[s.xray.level].name), `. ${X_LEVELS[s.xray.level].stages.length} stages, 5:00 on the clock.`), h('div', {}, TWISTS.map(z => h('label', { className: 'check' }, h('input', { type: 'checkbox', id: 't-' + z, disabled: !host, checked: s.xray.twists.includes(z), onchange: e => set({ xray: { twists: TWISTS.filter(q => q === z ? e.target.checked : s.xray.twists.includes(q)) } }) }), TW[z])), !st.solo && h('label', { className: 'check' }, h('input', { type: 'checkbox', id: 't-traitor', disabled: !host, checked: s.xray.traitor, onchange: e => set({ xray: { traitor: e.target.checked } }) }), 'Secret traitor (no role change)'))],
    custom: () => [[['count', 'Locks', 1, 6, 1], ['strikes', 'Mistakes allowed', 1, 5, 1], ['time', 'Seconds', 60, 600, 30]].map(([k, l, a, b, c]) => h('label', {}, `${l}: ${s.custom[k]}`, h('input', { type: 'range', id: 'c-' + k, min: a, max: b, step: c, value: s.custom[k], disabled: !host, onchange: e => set({ custom: { [k]: +e.target.value } }) }))), h('div', {}, HAZARDS.map(z => h('label', { className: 'check' }, h('input', { type: 'checkbox', id: 'z-' + z, disabled: !host, checked: s.custom.hazards.includes(z), onchange: e => set({ custom: { hazards: HAZARDS.filter(q => q === z ? e.target.checked : s.custom.hazards.includes(q)) } }) }), HZ[z])))] }[s.mode]();
  const n = st.players.length, ready = st.solo || n === 3;
  ui.replaceChildren(h('section', { className: 'card' },
    st.solo ? h('h2', {}, 'Practice shift') : [h('div', { className: 'row' }, h('div', { className: 'fix' }, h('div', {}, 'Room code'), h('div', { className: 'roomcode' }, st.code)), h('button', { onclick: async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(link); b.textContent = 'Link copied'; } catch { b.textContent = link; b.style.userSelect = 'text'; } } }, 'Copy link for friends')), lan && !publicUrl ? h('p', { className: 'addr' }, 'Friends on the same Wi-Fi open ', h('b', {}, lan.http.replace('http://', ''))) : local && !publicUrl && h('p', { className: 'note' }, 'No link for friends yet, so this only works on this computer.')],
    h('div', { className: 'seats' }, seats),
    !st.solo && h('label', { className: 'check' }, h('input', { type: 'checkbox', id: 'near', disabled: !host, checked: s.near, onchange: e => set({ near: e.target.checked }) }), 'We are all sitting in the same room'), !st.solo && host && h('button', { onclick: () => send({ t: 'shuffle' }) }, 'Shuffle who is who'),
    h('div', { className: 'tabs' }, [['campaign', 'Campaign'], ['endless', 'Endless'], ['custom', 'Custom'], ['xray', 'X-ray']].map(([k, l]) => h('button', { disabled: !host, aria: { pressed: s.mode === k }, onclick: () => set({ mode: k }) }, l))), h('div', { style: { display: 'grid', gap: '8px' } }, mode),
    host ? h('button', { className: 'go', id: 'start', disabled: !ready, onclick: () => send({ t: 'start' }) }, ready ? 'Start the shift' : `Waiting for ${3 - n} more`) : h('p', {}, h('b', {}, `${st.players.find(p => p.id === st.host)?.name || 'The host'} starts the game.`)),
    micErr && h('p', { className: 'err' }, micErr), h('p', { className: 'note' }, st.solo ? 'Swap between the three with keys 1, 2 and 3.' : s.near ? (s.mode === 'xray' ? 'Voice chat is off. Just talk, but don\'t look at each other\'s screens.' : 'Voice chat is off. Just talk. Muffle needs headphones with the sound turned up.') : s.mode === 'xray' ? 'Use the voice chat in the game, so radio trouble works.' : 'Use the voice chat in the game. A phone call or Discord would let Muffle hear.'), h('button', { onclick: () => drop() }, 'Leave')));
}
function round(r) {
  if (st.xray) return roundX(r);
  const v = st.views[r], I = INFO[r], live = st.phase === 'play'; hud.hidden = false; const kids = [];
  const feel = $('.feel')?.textContent;
  kids.push(h('div', { className: 'who' }, h('b', {}, I.name), live ? I.short : st.title));
  if (r === 'blink') kids.push(h('div', { className: 'feel' }, feel && live ? feel : 'Move around to feel the suitcase'));
  if (v.hazards.dark && live) kids.push(h('div', { className: 'alarm' }, r === 'hush' ? [h('div', {}, 'The lights are out!'), h('button', { id: 'lamp', onclick: () => send({ t: 'lamp' }) }, 'Pull the lamp cord')] : 'The lights are out! Tell Hush to pull the lamp cord.'));
  if (v.hazards.steam && live) kids.push(h('div', { className: 'alarm' }, 'Steam! Rub the glass to clear it.'));
  if (r === 'hush') kids.push(manual(v));
  if (st.solo) kids.push(h('div', { id: 'swap' }, ROLES.map((q, i) => h('button', { 'data-role': q, aria: { pressed: q === r }, onclick: () => swap(q) }, `${i + 1} ${INFO[q].name}`))));
  const scroll = $('.page')?.scrollTop, same = $('.page')?.dataset.tab === tab; hud.replaceChildren(...kids); if (same && $('.page')) $('.page').scrollTop = scroll;
  overlays(r);
}
function overlays(r) {
  const I = about(r);
  if (st.phase === 'intro') {
    ui.replaceChildren(st.no > 1 ? h('div', { className: 'cover' }, h('section', { className: 'card' }, h('h1', {}, st.title), h('p', {}, `Another one! ${st.count} locks, ${st.seconds} seconds. Starts in `, h('span', { id: 'count' }, st.intro))))
      : h('div', { className: 'cover' }, h('section', { className: 'card role' }, h('h2', {}, st.title), st.solo ? [h('h1', {}, 'You are all three'), h('p', {}, st.xray ? 'Describe with the Defuser, scan with the Scanner and look it up with the Expert. Switch with keys 1, 2 and 3. For the sync lock you get ten seconds, since you only have two hands.' : 'Look with Muffle, look it up with Hush, then act with Blink. Switch with keys 1, 2 and 3. After squeezing the pump, press Space to let go from any view.')] : [h('h1', { style: { color: I.col === '#e0a32a' ? '#9a6400' : I.col } }, I.job ? `You are the ${I.job}` : `You are ${I.name}`), st.youTraitor ? h('p', { className: 'err' }, 'Secretly, you are the traitor. You win if the suitcase explodes. Mislead the others, but don\'t get caught.') : st.hunt && h('p', {}, h('b', {}, 'One of you may be lying. '), 'If two people accuse the traitor, they are caught. Accuse an innocent person and it counts as a mistake. The Defuser is always loyal.'), h('div', { className: 'can' }, h('div', {}, h('b', {}, 'You can'), I.can), h('div', {}, h('b', {}, 'You can\'t'), I.cant))],
        st.setup.near && !st.solo && h('p', {}, h('b', {}, st.xray ? 'Look only at your own screen.' : { blink: 'Look only at your own screen.', muffle: 'Put your headphones on and turn the sound up, so you can\'t hear the others.', hush: 'Not a word! Only signal in the game.' }[r])),
        h('div', { className: 'row' }, h('p', {}, 'The clock starts in ', h('span', { id: 'count' }, st.intro)), isHost() && h('button', { id: 'skip', onclick: () => send({ t: 'skip' }) }, 'Start now')))));
  } else if (st.missing.length) ui.replaceChildren(h('div', { className: 'cover' }, h('section', { className: 'card' }, h('h2', {}, 'Clock stopped'), h('p', {}, `Waiting for ${st.missing.join(' and ')} to come back. They can open the same link again.`), isHost() && h('button', { onclick: () => send({ t: 'lobby' }) }, 'Back to the lobby'))));
  else if (st.phase === 'end') {
    const win = st.result === 'win', camp = ['campaign', 'xray'].includes(st.setup.mode), last = st.xray ? st.setup.xray.level === X_LEVELS.length - 1 : st.setup.level === LEVELS.length - 1, rat = st.traitor && st.players.find(p => p.id === st.traitor)?.name;
    ui.replaceChildren(h('div', { className: 'end ' + st.result }, h('section', { className: 'card' }, h('h1', {}, win ? 'Suitcase safe' : 'Boom'),
      h('p', {}, win ? `${st.title} done with ${st.left} seconds left.${camp && last ? ' That was the last shift. The office is yours.' : ''}` : st.setup.mode === 'endless' ? `You got through ${st.score} ${st.score === 1 ? 'suitcase' : 'suitcases'}. Best on this computer: ${store.get('best', 0)}.` : st.reason === 'time' ? 'The clock ran out.' : 'One mistake too many.'),
      rat && h('p', {}, h('b', {}, win ? `${rat} was the traitor, and lost.` : `${rat} was the traitor, and wins!`)),
      !st.solo && h('p', { className: 'note' }, 'Everyone can hear and speak again. Time to work out whose fault it was.'),
      isHost() ? [win && camp && !last && h('button', { className: 'go', id: 'next', onclick: () => send({ t: 'start', next: true }) }, 'Next shift'), h('button', { className: win && camp && !last ? '' : 'go', id: 'again', onclick: () => send({ t: 'start' }) }, win ? 'Play it again' : 'Try again'), h('button', { onclick: () => send({ t: 'lobby' }) }, 'Back to the lobby')] : h('p', {}, 'Waiting for the host.'))));
  } else ui.replaceChildren();
}
const sw = c => h('span', { className: 'sw', style: { background: HEX[c] } }), cap = s => s[0].toUpperCase() + s.slice(1);
const PAGES = {
  straps: ['Straps', d => [h('p', {}, 'Check the buckles: brass (gold) or steel (silver). Undo the straps in this order from the top, skipping any colour that isn\'t there. Leave the forbidden colour done up.'), h('div', { className: 'cols' }, ['brass', 'steel'].map(k => h('div', {}, h('h3', {}, cap(k) + ' buckles'), h('ol', {}, d[k].order.filter(c => c !== d[k].leave).map(c => h('li', {}, sw(c), cap(c))), h('li', { className: 'leave' }, sw(d[k].leave), `Never ${d[k].leave}`)))))]],
  dial: ['Dial', d => [h('p', {}, 'Find the station on the plate and the colour of the ring. Turn the dial to the number, then press the middle.'), h('table', {}, h('tr', {}, h('th', {}, 'Station'), h('th', {}, sw('red'), ' Red'), h('th', {}, sw('blue'), ' Blue')), Object.keys(d.red).map(s => h('tr', {}, h('td', {}, s), h('td', { className: 'n' }, d.red[s]), h('td', { className: 'n' }, d.blue[s]))))]],
  stickers: ['Stickers', d => [h('p', {}, 'One of these sheets matches the suitcase, except for a single sticker. Press the one that doesn\'t belong. Count 1 to 6 from the top left.'), h('div', { className: 'sheets' }, d.map(s => { const c = h('canvas', { width: 330, height: 226 }), x = c.getContext('2d'); s.forEach((n, i) => drawIcon(x, n, 10 + (i % 3) * 107, 8 + (i > 2) * 108, 98)); return c; }))]],
  hum: ['Bell', d => [h('p', {}, 'Ring the bell and listen to four notes. Match the shape of the tune, then pull the lever whose tag has that many dots.'), h('div', { className: 'sheets' }, d.map(t => { const c = h('canvas', { width: 330, height: 150 }), x = c.getContext('2d'); let y = 0; const ys = [0, ...t.contour.map(q => (y -= q))], lo = Math.min(...ys), hi = Math.max(...ys), Y = q => 75 + (q - (lo + hi) / 2) * 34; x.lineWidth = 6; x.strokeStyle = '#a8321f'; x.beginPath(); ys.forEach((q, i) => x.lineTo(28 + i * 54, Y(q))); x.stroke(); x.fillStyle = '#2a1d17'; ys.forEach((q, i) => { x.beginPath(); x.arc(28 + i * 54, Y(q), 13, 0, 7); x.fill(); }); x.font = '64px "Bowlby One",Impact'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t.lever, 274, 80); return c; }))]],
  pump: ['Pump', d => [h('p', {}, 'Look at the lamp colour. Hold the bulb until the needle is in the right part of the gauge, then let go. The needle swings up and back. Do it twice: the lamp changes in between.'), h('table', {}, h('tr', {}, h('th', {}, 'Lamp'), h('th', {}, 'Let go in part')), Object.keys(d).map(c => h('tr', {}, h('td', {}, sw(c), ' ', cap(c)), h('td', { className: 'n' }, d[c]))))]],
  pockets: ['Pockets', d => [h('p', {}, 'Feel all four pockets. Use the list for the tag colour, and press the pocket whose filling comes first on it. Pockets count 1 and 2 on top, 3 and 4 below.'), h('div', { className: 'cols' }, Object.keys(d).map(c => h('div', {}, h('h3', {}, sw(c), ' ', cap(c) + ' tag'), h('ol', {}, d[c].map((t, i) => h('li', {}, `${i + 1}. ${cap(t)}`))))))]],
};
const SIG = { triangle: 'M50 14L90 84H10Z', circle: 'M50 12A38 38 0 1 1 49.9 12Z', square: 'M16 16H84V84H16Z', star: 'M50 8L62 38L94 40L69 60L78 92L50 74L22 92L31 60L6 40L38 38Z' };
const sigIcon = s => { const n = 'http://www.w3.org/2000/svg', e = document.createElementNS(n, 'svg'), p = document.createElementNS(n, 'path'); e.setAttribute('viewBox', '0 0 100 100'); p.setAttribute('d', SIG[s]); p.setAttribute('fill', 'currentColor'); e.append(p); return e; };
const XP = { wires: 'Wires', symbols: 'Symbols', sync: 'Sync lock', code: 'Final code' };
const xsend = m => send({ t: 'act', as: role(), ...m });
function roundX(r) {
  const v = st.views[r], I = XINFO[r], live = st.phase === 'play', kids = [], my = mine(), feel = $('.feel')?.textContent; hud.hidden = false;
  kids.push(h('div', { className: 'who' }, h('b', {}, `${I.job}`), live ? `Stage ${v.stage + 1} of ${v.stages.length}: ${XP[v.type]}` : st.title, live && st.youTraitor && h('div', { className: 'rat' }, 'You are the traitor')));
  if (live) {
    if (r !== 'hush') kids.push(h('div', { className: 'feel' }, r === 'muffle' ? h('div', { className: 'meters' }, h('label', {}, 'Battery', h('meter', { id: 'mBat', min: 0, max: 100, low: 20, optimum: 100, value: v.battery })), v.pressure !== null && h('label', {}, 'Pressure', h('meter', { id: 'mPre', min: 0, max: 1, high: .75, optimum: 0, value: v.pressure })), h('span', { id: 'batText' })) : feel || 'Tell the others what you see'));
    const note = v.radio === my && !st.solo ? 'Your radio is dead for 10 seconds. Only pings get through!' : v.radio ? `${XINFO[v.radio].job}'s radio is down. Watch for pings.` : v.warn === 'rules' ? 'A new rule book is about to arrive...' : v.warn === 'swap' ? 'Everyone changes role in a few seconds!' : ''; if (note) kids.push(h('div', { className: 'alarm small' }, note));
    if (r !== 'hush' && !st.solo) kids.push(h('div', { className: 'pings' }, [...'123456', 'yes', 'no', 'stop'].map(g => h('button', { 'data-g': g, aria: { label: 'Ping ' + g }, onclick: () => gest(g) }, g))));
    if (st.hunt && !st.traitor) kids.push(h('div', { className: 'hunt' }, 'Who is lying?', st.players.filter(p => p.id !== me).map(p => h('button', { 'data-accuse': p.id, aria: { pressed: st.votes[me] === p.id }, onclick: () => send({ t: 'accuse', id: p.id }) }, `Accuse ${p.name}`)), Object.entries(st.votes).filter(([a, b]) => b && +a !== me).map(([a, b]) => h('small', {}, `${st.players.find(p => p.id === +a)?.name} accuses ${b === me ? 'you' : st.players.find(p => p.id === b)?.name}`))));
    if (v.sync) kids.push(h('div', { className: 'sync' }, h('div', { className: 'tell' }, h('span', {}, 'Tell the ', h('b', {}, XINFO[v.sync.other].job), ' to press'), sigIcon(v.sync.signal)), h('p', {}, v.sync.msg || (v.sync.tapped.includes(r) ? 'Pressed! Waiting for the others...' : 'All three must press within half a second. Count down together.')), h('div', { className: 'row' }, SIGNALS.map(q => h('button', { 'data-sig': q, disabled: v.sync.tapped.includes(r), aria: { label: q }, onpointerdown: () => xsend({ a: 'sync', v: q, at: Math.round(Date.now() + offset) }), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); xsend({ a: 'sync', v: q, at: Math.round(Date.now() + offset) }); } } }, sigIcon(q))))));
  }
  if (r === 'hush') kids.push(xbook(v));
  if (screens().length > 1) kids.push(h('div', { id: 'swap' }, ROLES.filter(q => screens().includes(q)).map((q, i) => h('button', { 'data-role': q, aria: { pressed: q === r }, onclick: () => swap(q) }, `${ROLES.indexOf(q) + 1} ${XINFO[q].job}`))));
  hud.replaceChildren(...kids); bars(); overlays(r);
}
function xbook(v) {
  const types = Object.keys(v.pages); if (!types.includes(tab)) tab = v.type; const p = v.pages[tab];
  const body = p === null ? [h('h2', {}, XP[tab]), h('p', {}, tab === v.type ? 'This page is sealed. The Defuser can see its key on the suitcase.' : 'This page is sealed until the suitcase reaches that stage.'), tab === v.type && h('form', { className: 'row', onsubmit: e => { e.preventDefault(); xsend({ a: 'unlock', page: tab, v: $('#pkey').value.trim() }); $('#pkey').value = ''; } }, h('input', { type: 'text', id: 'pkey', inputMode: 'numeric', maxLength: 3, autocomplete: 'off', placeholder: 'Page key', aria: { label: 'Page key' } }), h('button', { id: 'unlock', disabled: v.jam }, v.jam ? 'Jammed for 3 seconds' : 'Unlock page'))]
    : tab === 'wires' ? [h('h2', {}, 'Wires'), h('p', {}, 'Go down the list and use the first line that is true. The Scanner knows which wires are live. The serial number is on the outside.'), h('ol', { className: 'rules' }, p.rules.map(([c, d]) => h('li', {}, c + '. ', h('b', {}, d + '.'))), h('li', {}, 'Anything else. ', h('b', {}, p.other + '.')))]
    : tab === 'symbols' ? [h('h2', {}, 'Symbols'), h('p', {}, 'Four of the six buttons are real. Skip the two fakes that the Scanner finds, and press the rest in this order.'), h('div', { className: 'order' }, p.map((n, i) => { const c = h('canvas', { width: 160, height: 160 }); drawIcon(c.getContext('2d'), n, 6, 6, 148); return h('div', {}, h('b', {}, i + 1), c); }))]
    : tab === 'code' ? [h('h2', {}, 'Final code'), h('p', {}, 'The Defuser sees three digits. The Scanner can find a hidden note on how to change them.'), h('p', { className: 'bigrule' }, p + '.'), h('p', {}, 'Work with single digits: after 9 comes 0, and before 0 comes 9.')]
    : [h('h2', {}, 'Sync lock'), h('p', {}, 'Each of you can see which signal somebody else must press. Tell each other, then count down and press together, within half a second.')];
  return h('section', { className: 'manual' }, h('nav', {}, types.map(t => h('button', { 'data-tab': t, aria: { pressed: t === tab }, onclick: () => { tab = t; A.fx('touch'); render(); } }, XP[t]))), h('div', { className: 'page' }, h('p', { className: 'ed' + (v.ver > 1 ? ' new' : '') }, v.ver > 1 ? 'Second edition. All earlier rules are void.' : 'First edition'), body), !st.solo && h('div', { className: 'gest' }, h('p', {}, 'Pings'), GEST.map(([g, l]) => h('button', { 'data-g': g, className: /\d/.test(g) ? 'num' : '', onclick: () => gest(g) }, l))));
}
function bars() {
  const v = st?.views?.[role()]; if (!st?.xray || !v || st.phase !== 'play') { $('#clock').hidden = true; return; }
  const k = $('#clock'); k.hidden = role() !== 'hush'; k.textContent = `${Math.floor(v.time / 60)}:${String(v.time % 60).padStart(2, '0')}  ${v.strikes} of ${v.max} mistakes`;
  if (role() !== 'muffle') return; // the meters belong to the Scanner's screen
  const b = battery?.v ?? v.battery; if ($('#mBat')) { $('#mBat').value = b; $('#batText').textContent = v.flat ? 'Battery flat! Let go and wait.' : 'Hold the mouse button to scan'; } if ($('#mPre')) $('#mPre').value = battery?.p ?? v.pressure;
}
const GEST = [...'123456'].map(n => [n, n]).concat([['yes', 'Nod'], ['no', 'Shake head'], ['left', 'Point their left'], ['right', 'Point their right'], ['up', 'Up'], ['down', 'Down'], ['stop', 'Stop'], ['hurry', 'Hurry'], ['again', 'Again'], ['cheer', 'Cheer'], ['panic', 'Panic']]);
function manual(v) {
  const types = Object.keys(v.manual); if (tab !== 'cover' && !types.includes(tab)) tab = types.find((t, i) => !v.modules[i].solved) || types[0];
  const p = PAGES[tab];
  return h('section', { className: 'manual' }, h('nav', {}, types.map((t, i) => h('button', { 'data-tab': t, className: v.modules[i].solved ? 'done' : '', aria: { pressed: t === tab }, onclick: () => { tab = t; A.fx('touch'); render(); } }, PAGES[t][0]))),
    h('div', { className: 'page', 'data-tab': tab }, p ? [h('h2', {}, p[0]), p[1](v.manual[tab])] : [h('h2', {}, 'The manual blew shut'), h('p', {}, 'Find your page again.')]),
    h('div', { className: 'gest' }, h('p', {}, 'Signal to Muffle, or drag on the scene to wave your arm about.'), GEST.map(([g, l]) => h('button', { 'data-g': g, className: /\d/.test(g) ? 'num' : '', onclick: () => gest(g) }, l))));
}
const gest = g => { send({ t: 'gesture', g, as: role() }); };
function swap(r) { if (screens().length < 2 || !inRound() || !screens().includes(r)) return; if (st.xray && role() === 'muffle') scan(false); view = r; hudFeel(''); apply(); }
const hudFeel = t => { const f = $('.feel'); if (f && !f.querySelector('.meters') && f.textContent !== t) f.textContent = t || (st?.xray ? 'Tell the others what you see' : 'Nothing but leather and dust'); };

/* ---------- pointer: Blink's hand and Hush's arm ---------- */
const cv = $('#stage'); let lastHand = 0, lastPart = null;
function scan(on) { if (on === false) { down = null; stage.lens({ on: false }); } send({ t: 'scan', x: lens.x, y: lens.y, on: !!down && on !== false }); }
function press(q) {
  if (q.a !== 'key') { if (q.a === 'valve') stage.spin(); return xsend({ a: q.a, i: q.i }); }
  A.fx('tick'); if (q.i === 'C') entry = ''; else if (q.i === 'OK') { if (entry.length === 3) { xsend({ a: 'code', v: entry }); entry = ''; } } else if (entry.length < 3) entry += q.i; stage.entry(entry);
}
function move(e) {
  const r = role(); if (!inRound()) return;
  if (st.xray && r !== 'hush') {
    const p = stage.pointer(e.clientX, e.clientY); if (!p) return; const n = performance.now(), due = n - lastHand > 60;
    if (r === 'muffle') { cv.style.cursor = 'crosshair'; lens = { x: Math.max(-1.8, Math.min(1.8, p.x)), y: Math.max(-1.2, Math.min(1.2, p.y)) }; stage.lens({ ...lens, on: !!down }); if (down && due) { lastHand = n; scan(); } }
    else { cv.style.cursor = p.part ? 'pointer' : 'default'; const f = $('.feel'); if (f && st.phase === 'play') { const t = p.part?.feel || 'Tell the others what you see'; if (f.textContent !== t) f.textContent = t; } if (due) { lastHand = n; send({ t: 'hand', x: Math.max(-2.2, Math.min(2.2, p.x)), y: Math.max(-1.7, Math.min(1.7, p.y)), d: !!down }); } }
    return p;
  }
  if (r === 'blink') { const p = stage.pointer(e.clientX, e.clientY); if (!p) return; const j = st.views.blink.hazards.train ? .06 : 0, x = Math.max(-2.2, Math.min(2.2, p.x + (Math.random() - .5) * j)), y = Math.max(-1.7, Math.min(1.7, p.y + (Math.random() - .5) * j)); stage.setHand(x, y, !!down); hudFeel(p.part?.feel || ''); cv.style.cursor = 'none'; if (p.part && p.part !== lastPart) A.fx('touch'); lastPart = p.part; const n = performance.now(); if (n - lastHand > 45) { lastHand = n; send({ t: 'hand', x, y, d: !!down }); } return p; }
  cv.style.cursor = r === 'hush' ? 'grab' : 'default';
  if (r === 'hush' && down) { const n = performance.now(); if (n - lastHand > 45) { lastHand = n; const w = innerWidth * .5; send({ t: 'arm', on: true, x: Math.max(-1, Math.min(1, 1 - e.clientX / w * 2)), y: 1 - e.clientY / innerHeight * 2 }); } }
}
cv.addEventListener('pointermove', move);
cv.addEventListener('pointerdown', e => {
  A.unlock(); if (!inRound() || st.phase !== 'play') return; try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } down = {}; lastHand = 0; const p = move(e); if (st.xray) { if (role() === 'muffle') scan(); if (role() === 'blink' && p?.part) { stage.press(true); press(p.part); } return; } if (role() !== 'blink' || !p?.part || p.part.done) return; stage.press(true); const q = p.part;
  if (q.a === 'hold') { if (squeeze !== null) return release(); squeeze = q.m; stage.held(q.m, true); send({ t: 'act', m: q.m, a: 'down', i: 0 }); if (st.solo) hudFeel('Squeezing! Press 2 to watch the needle, and Space to let go'); } else send({ t: 'act', m: q.m, a: q.a, i: q.i });
});
const release = () => { if (squeeze === null) return; stage.held(squeeze, false); send({ t: 'act', m: squeeze, a: 'up', i: 0 }); squeeze = null; };
const up = () => { stage.press(false); if (st?.xray && role() === 'muffle' && down) return scan(false); if (role() === 'hush' && down) send({ t: 'arm', on: false, x: 0, y: 0 }); if (!st?.solo) release(); down = null; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); addEventListener('blur', up);
cv.addEventListener('contextmenu', e => e.preventDefault());

/* ---------- steam on the glass ---------- */
const sc = $('#steam'), sx = sc.getContext('2d', { willReadFrequently: true }); let steamOn = false, rub = 0;
function steam(on) {
  if (on && !steamOn) { sc.width = 320; sc.height = Math.max(100, Math.round(320 * innerHeight / innerWidth)); const { width: w, height: hh } = sc; sx.globalCompositeOperation = 'source-over'; sx.fillStyle = 'rgba(226,235,232,.93)'; sx.fillRect(0, 0, w, hh); for (let i = 0; i < 60; i++) { sx.fillStyle = `rgba(255,255,255,${Math.random() * .3})`; sx.beginPath(); sx.arc(Math.random() * w, Math.random() * hh, 10 + Math.random() * 30, 0, 7); sx.fill(); } rub = 0; }
  steamOn = on; sc.hidden = !on;
}
sc.addEventListener('pointermove', e => {
  const x = e.clientX / innerWidth * sc.width, y = e.clientY / innerHeight * sc.height; sx.globalCompositeOperation = 'destination-out'; const g = sx.createRadialGradient(x, y, 4, x, y, 26); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(1, 'transparent'); sx.fillStyle = g; sx.fillRect(x - 26, y - 26, 52, 52);
  if (++rub % 12 === 0) { const d = sx.getImageData(0, 0, sc.width, sc.height).data; let c = 0, n = 0; for (let i = 3; i < d.length; i += 160) { n++; if (d[i] < 110) c++; } if (c / n > .6) send({ t: 'wipe' }); }
});

/* ---------- keys, mic, chat, settings ---------- */
addEventListener('keydown', e => {
  if (e.target.matches('input,select')) { if (e.key === 'Escape') { $('#chat').hidden = true; e.target.blur(); } return; }
  if (e.key === 'Enter' && st && !e.target.matches('button')) { e.preventDefault(); return openChat(); }
  if (e.code === 'Space' && squeeze !== null) { e.preventDefault(); release(); stage.press(false); return; }
  if (st?.xray && role() === 'blink' && st.views.blink.type === 'code' && st.phase === 'play' && !st.solo && /^(\d|Backspace)$/.test(e.key)) return press({ a: 'key', i: e.key === 'Backspace' ? 'C' : e.key });
  if (screens().length > 1 && inRound() && '123'.includes(e.key)) return swap(ROLES[e.key - 1]);
  if (!st?.solo && role() === 'hush' && inRound() && /^[1-6]$/.test(e.key)) gest(e.key);
});
function openChat() { if ($('#bChat').disabled) return; $('#settings').hidden = true; $('#chat').hidden = false; $('#chatText').focus(); }
$('#bChat').onclick = openChat; $('#chat').onsubmit = e => { e.preventDefault(); const t = $('#chatText').value.trim(); if (t) send({ t: 'chat', text: t, as: role() }); $('#chatText').value = ''; $('#chat').hidden = true; };
$('#chatText').onblur = () => setTimeout(() => { $('#chat').hidden = true; }, 150);
$('#bMic').onclick = async () => {
  if (micWant) { micWant = false; A.stopMic(); return render(); }
  if (!window.isSecureContext && lan?.https) return micHelp();
  try { micErr = ''; await A.startMic(b => net?.voice(b), l => { const r = role(); if (r && l) stage.talk(r, l); }); micWant = true; }
  catch (e) { micErr = e.name === 'NotAllowedError' ? 'The browser blocked the microphone. Allow it next to the address bar, then try again.' : e.name === 'NotFoundError' ? 'No microphone found. You can type instead.' : e.message; line(null, micErr); } sig = ''; render();
};
$('#bSet').onclick = () => {
  const b = $('#settings'); if (!b.hidden) { b.hidden = true; return; } b.hidden = false; const sl = (k, l) => h('label', {}, l, h('input', { type: 'range', id: 's-' + k, min: 0, max: k === 'voice' ? 2 : 1, step: .05, value: A.levels[k], oninput: e => { A.setLevels({ [k]: +e.target.value }); store.set('levels', A.levels); } }));
  b.replaceChildren(h('div', { className: 'card' }, sl('voice', 'Voices'), sl('music', 'Music'), sl('sfx', 'Sounds'), h('label', { className: 'check' }, h('input', { type: 'checkbox', id: 's-letters', checked: letters, onchange: e => { letters = e.target.checked; store.set('letters', letters); stage.setLetters(letters); if (st) stage.update(st, role()); } }), 'Show colour letters'), h('button', { onclick: () => { b.hidden = true; drop(); } }, 'Leave the game')));
};
function tags() {
  const box = $('#tags'); if (!box.hidden) { const list = ROLES.map(r => [r, st?.solo ? INFO[r].name : st ? st.players.find(p => p.role === r)?.name || 'Free' : INFO[r].name]); while (box.children.length < 3) box.append(h('span')); list.forEach(([r, n], i) => { const p = stage.project(r), e = box.children[i]; if (e.textContent !== n) e.textContent = n; e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; }); }
  requestAnimationFrame(tags);
}
addEventListener('hashchange', () => { if (!st) { sig = ''; render(); } }); addEventListener('beforeunload', e => { if (st && !st.solo && st.phase === 'play') e.preventDefault(); });
async function info() {
  try { const r = await fetch('info'); const j = await r.json(); online = !!j.online; publicUrl = j.publicUrl; lan = j.lan || null; openRooms = j.rooms || []; } catch { if (!online) return render(); }
  render(); auto(); if (online) setTimeout(info, 2500);
}
// Browsers only allow a microphone on https pages, so voice over Wi-Fi moves to this computer's own https address and comes straight back to the room.
function micHelp() {
  const to = `${lan.https}/?name=${encodeURIComponent(myName)}&token=${token}#${st.code}`, box = h('div', { className: 'cover', style: { zIndex: 9 } }, h('section', { className: 'card' }, h('h2', {}, 'One step for the mic'),
    h('p', {}, 'The browser only allows the mic on a secure page. This game has one, but the browser doesn\'t know it, so it will show a warning. That is normal here: the page is on your friend\'s computer, on your own Wi-Fi.'),
    h('ol', { className: 'steps' }, h('li', {}, 'Press the red button below.'), h('li', {}, 'On the warning page, choose ', h('b', {}, 'Advanced'), ', then ', h('b', {}, 'Continue'), '.'), h('li', {}, 'You come back to this room. Turn the mic on again and choose Allow.')),
    h('button', { className: 'go', id: 'secure', onclick: () => { location.href = to; } }, 'Go to the secure page'), h('button', { onclick: () => box.remove() }, 'Not now, I\'ll type'))); document.body.append(box);
}
// The how-to-play video. It opens by itself the first time on each computer; after that there is a button for it.
let film = null;
function howTo() {
  if (film) return; const end = () => { v.pause(); v.removeAttribute('src'); v.load(); box.remove(); removeEventListener('keydown', esc); film = null; A.pause(false); store.set('seen', true); };
  const v = h('video', { controls: true, playsInline: true, preload: 'auto', poster: 'how-to-play.jpg', src: 'how-to-play.mp4', onplay: () => { big.hidden = true; }, onended: () => { skip.textContent = 'Start playing'; skip.className = 'go'; }, onerror: () => { if (!film) return; end(); film = false; render(); } });
  const play = () => v.play().catch(() => { big.hidden = false; }), big = h('button', { className: 'go big', id: 'filmPlay', hidden: true, onclick: play }, 'Play the video'), skip = h('button', { id: 'filmSkip', onclick: end }, 'Skip the video');
  const box = film = h('div', { className: 'cover film', role: 'dialog', aria: { label: 'How to play', modal: 'true' } }, h('section', { className: 'card' }, h('div', { className: 'row' }, h('h2', {}, 'How to play'), skip), h('div', { className: 'screen' }, v, big)));
  const esc = e => { if (e.key === 'Escape' && !document.fullscreenElement) end(); }; addEventListener('keydown', esc); document.body.append(box); A.pause(true); play(); // browsers block sound before the first click: then the big button shows
}
let autoDone = false;
function auto() { // arriving from micHelp: go back into the same room, in the same seat
  if (autoDone || !online) return; autoDone = true; const q = new URLSearchParams(location.search); if (!q.get('token') || !hashCode()) return;
  token = q.get('token').slice(0, 64); try { sessionStorage.setItem('lb.token', token); } catch { /* private window */ } myName = (q.get('name') || '').slice(0, 16); store.set('name', myName); const code = hashCode(); history.replaceState(null, '', location.pathname + '#' + code); connect(code);
}
document.fonts?.load('20px "Bowlby One"').finally(() => { stage.update({ phase: 'lobby' }, 'lobby'); render(); info(); }); render(); tags(); if (!store.get('seen') && !new URLSearchParams(location.search).get('token')) howTo();
window.__game = { stage, get st() { return st; }, get net() { return net; }, role };
