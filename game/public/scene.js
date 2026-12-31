import * as T from './vendor/three.module.js';
import { drawIcon } from './icons.js';
import { needleAt } from './shared/game.mjs';
import { spots } from './shared/xray.mjs';

export const HEX = { red: '#cf3a2c', blue: '#2b69cf', yellow: '#f2bd22', green: '#3c9a4c', white: '#f4efe2', purple: '#7a43ad' };
const LET = { red: 'R', blue: 'B', yellow: 'Y', green: 'G', white: 'W', purple: 'P' };
const V = (x, y, z) => new T.Vector3(x, y, z);
const UP = V(0, 1, 0);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
const text = (c, s, x, y, px, col = '#2a211b', font = '"Bowlby One", Impact, sans-serif') => { c.font = `${px}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y); };
function rbox(w, h, d, r = .06, mat) {
  const s = new T.Shape(), x = w / 2, y = h / 2; r = Math.min(r, x * .99, y * .99);
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const b = Math.min(.025, d / 4), g = new T.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 5 }); g.translate(0, 0, b);
  return shade(new T.Mesh(g, mat));
}
const shade = m => { m.castShadow = m.receiveShadow = true; return m; };
const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .75, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const q = shade(new T.Mesh(g, m)); q.position.set(x, y, z); return q; };
const HIT = new T.MeshBasicMaterial({ visible: false });

/* ---------- people ---------- */
const LOOKS = {
  blink: { skin: '#a9683f', top: '#e0a32a', trim: '#7d4a17', hair: '#2a1b16' },
  muffle: { skin: '#f0b992', top: '#1f7a78', trim: '#f2e3c4', hair: '#c8552a' },
  hush: { skin: '#d99b6c', top: '#74406f', trim: '#e9c36a', hair: '#8f86a8' },
};
class Person {
  constructor(role) {
    this.role = role; const L = LOOKS[role], g = this.g = new T.Group(), skin = std(L.skin), top = std(L.top), trim = std(L.trim), hair = std(L.hair, { roughness: .95 }), dark = std('#241d1b', { roughness: .4 }), white = std('#fffaf0', { roughness: .35 });
    const wide = role === 'muffle' ? 1.18 : role === 'blink' ? .86 : 1; this.wide = wide; this.tall = role === 'blink' ? .22 : role === 'hush' ? -.16 : 0;
    const body = mesh(new T.CapsuleGeometry(.52, .9, 6, 20), top, 0, .42 + this.tall, 0); body.scale.set(wide, 1, .8); g.add(body);
    g.add(mesh(new T.CylinderGeometry(.17, .2, .3, 14), skin, 0, 1.36 + this.tall, 0));
    const h = this.head = new T.Group(); h.position.set(0, 1.86 + this.tall, .02); g.add(h);
    const skull = mesh(new T.SphereGeometry(.5, 28, 22), skin); skull.scale.set(role === 'muffle' ? 1.06 : .94, 1.06, .95); h.add(skull);
    h.add(mesh(new T.SphereGeometry(role === 'muffle' ? .13 : .1, 14, 12), std(L.skin).clone(), 0, -.04, .5));
    for (const s of [-1, 1]) h.add(mesh(new T.SphereGeometry(.11, 12, 10), skin, s * (role === 'muffle' ? .5 : .47), -.02, 0));
    this.pupils = []; const gear = this.gear = new T.Group(), eyes = this.eyes = new T.Group(); h.add(gear, eyes);
    for (const s of [-1, 1]) {
      const e = mesh(new T.SphereGeometry(.125, 16, 14), white, s * .18, .11, .4); eyes.add(e); const p = mesh(new T.SphereGeometry(.06, 12, 10), dark, s * .18, .11, .5); this.pupils.push(p); eyes.add(p);
      const b = mesh(new T.CapsuleGeometry(.03, .16, 4, 8), hair, s * .19, .31, .43); b.rotation.z = Math.PI / 2 + s * .18; if (role !== 'blink') h.add(b);
    }
    this.mouth = mesh(new T.SphereGeometry(.12, 16, 12), dark, 0, -.24, .43); this.mouth.scale.set(1, .18, .4);
    if (role === 'blink') {
      // Sleep mask with stitched lashes, curls and a station cap
      const band = mesh(new T.SphereGeometry(.515, 28, 8, 0, 7, 1.22, .42), std('#3a3f78')); band.scale.set(.96, 1.06, .97); gear.add(band);
      for (const s of [-1, 1]) { const m = mesh(new T.SphereGeometry(.19, 18, 14), std('#4b52a0'), s * .19, .1, .38); m.scale.set(1.05, .8, .55); gear.add(m); const l = mesh(new T.TorusGeometry(.09, .014, 6, 16, Math.PI), std('#f2e3c4'), s * .19, .11, .487); l.rotation.z = Math.PI; gear.add(l); for (const k of [-1, 0, 1]) { const q = mesh(new T.CapsuleGeometry(.011, .05, 3, 6), std('#f2e3c4'), s * .19 + k * .07, k ? .02 : -.005, .485); q.rotation.z = k * .5; gear.add(q); } }
      for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; if (Math.sin(a) > .55) continue; h.add(mesh(new T.SphereGeometry(.17, 10, 8), hair, Math.cos(a) * .46, .12 + (i % 2) * .16, Math.sin(a) * .4 - .04)); }
      const cap = mesh(new T.CylinderGeometry(.56, .46, .24, 26), std('#8f2f28'), 0, .5, -.02); cap.rotation.x = -.1; h.add(cap); const brim = mesh(new T.CylinderGeometry(.4, .4, .04, 22), dark, 0, .39, .25); brim.scale.z = .8; h.add(brim); h.add(mesh(new T.SphereGeometry(.07, 12, 10), trim, 0, .5, .5));
      h.add(this.mouth); g.add(mesh(new T.TorusGeometry(.24, .08, 8, 22), trim, 0, 1.24 + this.tall, 0)).children.at(-1).rotation.x = Math.PI / 2;
    }
    if (role === 'muffle') {
      // Enormous ear defenders, moustache, dungarees
      const arc = mesh(new T.TorusGeometry(.6, .055, 8, 26, Math.PI), dark, 0, .06, 0); gear.add(arc);
      for (const s of [-1, 1]) { const c = mesh(new T.CylinderGeometry(.25, .28, .24, 22), std('#d8432f', { roughness: .4 }), s * .6, .0, 0); c.rotation.z = Math.PI / 2; gear.add(c); const f = mesh(new T.SphereGeometry(.17, 12, 10), std('#f6eedb', { roughness: 1 }), s * .45, -.02, 0); gear.add(f); }
      const tuft = mesh(new T.SphereGeometry(.46, 18, 12, 0, 7, 0, 1.0), hair, 0, .1, -.03); tuft.scale.set(1.08, 1.1, 1.05); h.add(tuft); for (const k of [-1, 0, 1]) { const q = mesh(new T.ConeGeometry(.1, .26, 8), hair, k * .14, .66, .05); q.rotation.z = -k * .5; h.add(q); }
      for (const s of [-1, 1]) { const m = mesh(new T.CapsuleGeometry(.075, .2, 5, 10), hair, s * .14, -.15, .47); m.rotation.z = Math.PI / 2 - s * .4; h.add(m); }
      this.mouth.position.y = -.3; h.add(this.mouth);
      const bib = rbox(.62, .7, .08, .08, trim); bib.position.set(0, .28, .4); g.add(bib); for (const s of [-1, 1]) g.add(mesh(new T.SphereGeometry(.05, 10, 8), std('#e0a32a', { metalness: .5, roughness: .3 }), s * .24, .56, .5));
    }
    if (role === 'hush') {
      // Scarf wound right up over the mouth, round glasses, silver bob
      for (let i = 0; i < 3; i++) { const t = mesh(new T.TorusGeometry(.44 - i * .02, .13, 10, 30), std(i % 2 ? '#f2e3c4' : '#d8432f', { roughness: 1 }), 0, -.23 - i * .17, .06); t.rotation.x = Math.PI / 2 + .12; gear.add(t); }
      h.add(this.mouth);
      const tail = rbox(.26, .9, .1, .05, std('#d8432f', { roughness: 1 })); tail.position.set(.24, .62 + this.tall, .4); tail.rotation.z = -.1; g.add(tail); for (const y of [.35, .62]) { const s = rbox(.27, .1, .11, .03, std('#f2e3c4')); s.position.set(.25, y + this.tall, .405); s.rotation.z = -.1; g.add(s); }
      const bob = mesh(new T.SphereGeometry(.56, 24, 16, 0, 7, 0, 1.95), hair, 0, .08, -.1); bob.scale.set(1.04, 1, .95); h.add(bob); const fringe = mesh(new T.SphereGeometry(.5, 18, 10, 0, 7, 0, .8), hair, 0, .16, .06); h.add(fringe, mesh(new T.SphereGeometry(.2, 16, 12), hair, 0, .78, -.12), mesh(new T.TorusGeometry(.13, .035, 8, 18), std('#d8432f'), 0, .64, -.1)); h.children.at(-1).rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) h.add(mesh(new T.TorusGeometry(.155, .02, 8, 24), std('#e0a32a', { metalness: .6, roughness: .3 }), s * .18, .11, .5)); h.add(mesh(new T.CapsuleGeometry(.014, .06, 3, 6), std('#e0a32a'), 0, .13, .53)).children.at(-1).rotation.z = Math.PI / 2;
    }
    // arms: shoulder, elbow, hand
    this.arms = [-1, 1].map(s => {
      const a = { s, up: mesh(new T.CylinderGeometry(.115, .13, 1, 12), top), lo: mesh(new T.CylinderGeometry(.095, .115, 1, 12), top), el: mesh(new T.SphereGeometry(.12, 12, 10), top), hand: new T.Group(), at: V(0, 0, 0) };
      a.hand.add(mesh(new T.SphereGeometry(.15, 14, 12), skin)); a.fingers = [0, 1, 2, 3].map(i => { const f = mesh(new T.CapsuleGeometry(.04, .13, 4, 8), skin, (i - 1.5) * .075, .17, 0); a.hand.add(f); return f; }); const th = mesh(new T.CapsuleGeometry(.045, .1, 4, 8), skin, -s * .16, .05, .03); th.rotation.z = s * .8; a.hand.add(th);
      a.at.copy(this.rest(s)); g.add(a.up, a.lo, a.el, a.hand); return a;
    });
    if (role === 'hush') {
      const p = this.paddle = new T.Group(); p.add(mesh(new T.CylinderGeometry(.03, .03, .7, 8), std('#8a5a33'), 0, .2, 0)); const disc = mesh(new T.CylinderGeometry(.42, .42, .05, 32), std('#f6eedb'), 0, .85, 0); disc.rotation.x = Math.PI / 2; p.add(disc);
      p.add(mesh(new T.TorusGeometry(.42, .045, 8, 32), std('#cf3a2c'), 0, .85, 0)); this.paint = () => { this.faces = [1, 2, 3, 4, 5, 6].map(n => canvasTex(128, 128, c => text(c, n, 64, 70, 92))); }; this.paint();
      this.face = new T.Mesh(new T.PlaneGeometry(.66, .66), new T.MeshStandardMaterial({ transparent: true, map: this.faces[0] })); this.face.position.set(0, .85, .03); p.add(this.face); p.visible = false; g.add(p);
      const b = this.book = new T.Group(); for (const s of [-1, 1]) { const c = rbox(.5, .68, .06, .03, std('#8f2f28')); c.position.x = s * .25; c.rotation.y = s * .25; b.add(c); } b.position.set(-.12, .72, .72); b.rotation.x = -.5; g.add(b);
    }
    this.talk = 0; this.ges = null; this.until = 0; this.look = V(0, 1.5, 4); this.free = null; this.reach = null;
  }
  ease(on) { const r = this.role; this.eyes.visible = on || r !== 'blink'; this.gear.position.set(0, !on ? 0 : r === 'blink' ? .3 : r === 'muffle' ? -.68 : -.3, on && r === 'muffle' ? .12 : on ? .03 : 0); if (r === 'muffle') { this.gear.rotation.x = on ? 1.1 : 0; } if (r === 'hush') this.mouth.visible = on; }
  rest(s) { return this.role === 'hush' && s === -1 ? V(-.42, .52, .78) : V(s * .78 * this.wide, .12 + this.tall, .42); }
  gesture(g, t) { this.ges = g; this.until = t + (/\d/.test(g) ? 4 : 2.6); }
  update(t, dt) {
    if (t > this.until) this.ges = null;
    const g = this.ges, y = this.tall, w = Math.sin(t * 9), goal = [this.rest(-1), this.rest(1)], h = this.head.rotation; let hx = Math.sin(t * .9 + this.wide * 5) * .03, hy = Math.sin(t * .5 + this.wide * 9) * .08, hop = 0; const point = [false, false];
    if (this.free) { goal[1].set(this.free.x * 1.3 + .3, 1.5 + this.free.y * 1.1 + y, .75); point[1] = true; }
    else if (g) switch (g) {
      case 'left': goal[0].set(-1.55, 1.25 + y + w * .04, .45); point[0] = true; hy = -.5; break;   // the performer's own right-hand side is mirrored in labels
      case 'right': goal[1].set(1.55, 1.25 + y + w * .04, .45); point[1] = true; hy = .5; break;
      case 'up': goal[1].set(.75, 2.65 + y + w * .05, .35); point[1] = true; hx = -.3; break;
      case 'down': goal[1].set(.55, .15 + y + w * .08, .95); point[1] = true; hx = .35; break;
      case 'yes': hx = Math.sin(t * 11) * .32; break;
      case 'no': hy = Math.sin(t * 11) * .5; break;
      case 'stop': goal[0].set(-.3, 1.4 + y, 1.05); goal[1].set(.3, 1.4 + y, 1.05); break;
      case 'hurry': goal[1].set(.7 + Math.cos(t * 14) * .28, 1.5 + y + Math.sin(t * 14) * .28, .7); break;
      case 'again': goal[1].set(.6 + Math.cos(t * 5) * .5, 1.6 + y + Math.sin(t * 5) * .5, .75); point[1] = true; break;
      case 'cheer': goal[0].set(-.8, 2.45 + y + w * .15, .2); goal[1].set(.8, 2.45 + y - w * .15, .2); hop = Math.abs(w) * .18; break;
      case 'panic': goal[0].set(-.55, 1.95 + y + w * .1, .3); goal[1].set(.55, 1.95 + y - w * .1, .3); hy = Math.sin(t * 17) * .3; break;
      default: goal[1].set(.55, 1.3 + y, .95);
    }
    if (this.paddle) { this.paddle.visible = !!g && /\d/.test(g) && !this.free; if (this.paddle.visible) this.face.material.map = this.faces[g - 1]; }
    if (this.reach) { goal[1].copy(this.g.worldToLocal(this.reach.clone())); point[1] = true; }
    const k = 1 - Math.exp(-dt * 13);
    h.x += (hx - h.x) * k; h.y += (hy - h.y) * k; this.g.position.y += (hop - this.g.position.y) * k;
    this.talk = Math.max(0, this.talk - dt * 5); this.mouth.scale.y += ((.18 + this.talk * 1.1) - this.mouth.scale.y) * k; if (this.role === 'muffle') h.z = Math.sin(t * 20) * .04 * this.talk;
    const l = this.g.worldToLocal(this.look.clone()).sub(this.head.position).normalize(); this.pupils.forEach((p, i) => { p.position.x = (i ? 1 : -1) * .18 + l.x * .06; p.position.y = .11 + l.y * .06; });
    this.arms.forEach((a, i) => {
      a.at.lerp(goal[i], this.reach && i ? Math.min(1, k * 1.8) : k); const S = V(a.s * .5 * this.wide, 1.0 + y, 0), H = a.at, E = S.clone().lerp(H, .5); const slack = Math.max(0, 1.5 - S.distanceTo(H)); E.y -= slack * .38; E.x += a.s * slack * .28;
      for (const [m, p, q] of [[a.up, S, E], [a.lo, E, H]]) { const d = q.clone().sub(p); m.position.copy(p).addScaledVector(d, .5); m.scale.y = d.length(); m.quaternion.setFromUnitVectors(UP, d.normalize()); }
      a.el.position.copy(E); a.hand.position.copy(H); a.hand.quaternion.setFromUnitVectors(UP, H.clone().sub(E).normalize()); a.fingers.forEach((f, j) => { f.scale.y = point[i] && j !== 1 ? .35 : 1; });
      if (i && this.paddle) { this.paddle.position.copy(H); this.paddle.rotation.z = Math.sin(t * 5) * .05; }
    });
  }
}

/* ---------- suitcase modules ---------- */
const CELLS = [-1, 0, 1].flatMap(x => [[x * 1.2, .59]]).concat([-1, 0, 1].map(x => [x * 1.2, -.59]));
function buildModule(v, m, o) {
  const G = new T.Group(), clay = o.clay, M = (c, p) => clay || std(c, p), parts = [];
  const label = (w, h, pw, draw, x, y, z) => { if (clay) return null; const q = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: canvasTex(pw, Math.round(pw * h / w), draw), transparent: true, roughness: .8 })); q.position.set(x, y, z); q.receiveShadow = true; G.add(q); return q; };
  const part = (w, h, x, y, a, i, feel, move) => { const q = new T.Mesh(new T.BoxGeometry(w, h, .3), HIT); q.position.set(x, y, .15); q.userData.part = { m, a, i, feel, move }; G.add(q); parts.push(q); return q; };
  const add = (...q) => { G.add(...q); return q[0]; };
  add(rbox(1.12, 1.08, .06, .07, M({ straps: '#c99b62', dial: '#e9d9b4', stickers: '#5d8b86', hum: '#8f5a3a', pump: '#d8c9a3', pockets: '#5a6a93' }[v.type])));
  if (!clay) for (const [x, y] of [[-.5, -.48], [.5, -.48], [-.5, .48], [.5, .48]]) add(mesh(new T.SphereGeometry(.022, 8, 6), M('#6b563c', { metalness: .6, roughness: .4 }), x, y, .06));
  let sync = () => {}, anim = () => {};
  if (v.type === 'straps') {
    const lows = [];
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * .2, c = v.straps?.[i] || 'white', cm = M(HEX[c], { roughness: .6 }), bm = M(v.metal === 'steel' ? '#c3ccd4' : '#d9a02c', { metalness: .75, roughness: .28 });
      const up = rbox(.13, .46, .05, .02, cm); up.position.set(x, .25, .07); const lo = new T.Group(); lo.position.set(x, 0, .07); const s = rbox(.13, .46, .05, .02, cm); s.position.y = -.24; lo.add(s); add(up, lo);
      const b = mesh(new T.TorusGeometry(.085, .022, 6, 4), bm, x, .02, .13); b.rotation.z = Math.PI / 4; b.scale.set(1.1, 1.1, 1); add(b); lows.push({ lo, b, open: 0 });
      if (o.letters && !clay) label(.11, .11, 48, k => { k.fillStyle = '#fff'; k.fillRect(0, 0, 48, 48); text(k, LET[c], 24, 26, 34); }, x, .36, .13);
      part(.19, .96, x, 0, 'press', i, 'A strap with a buckle');
    }
    sync = n => n.open.forEach((q, i) => { lows[i].goal = q ? 1 : 0; const p = parts[i].userData.part; p.feel = q ? 'A loose strap, already undone' : 'A strap with a buckle'; });
    anim = k => lows.forEach(l => { l.open += ((l.goal || 0) - l.open) * k; l.lo.rotation.x = l.open * .9; l.lo.scale.y = 1 - l.open * .45; l.b.position.y = .02 + l.open * .12; l.b.rotation.x = l.open * 1.1; });
  }
  if (v.type === 'dial') {
    label(1.0, .18, 512, c => { c.fillStyle = '#1d3b52'; c.beginPath(); c.roundRect(0, 0, 512, 92, 16); c.fill(); text(c, v.station, 256, 49, v.station.length > 14 ? 47 : 52, '#fff8e6'); }, 0, .43, .07);
    const D = new T.Group(); D.position.set(0, -.13, .06); add(D); D.add(mesh(new T.TorusGeometry(.26, .045, 10, 40), M(HEX[v.ring] || '#999', { roughness: .4 }), 0, 0, .05));
    const knob = new T.Group(); const disc = mesh(new T.CylinderGeometry(.225, .24, .1, 32), M('#3b332e', { roughness: .4 }), 0, 0, .06); disc.rotation.x = Math.PI / 2; knob.add(disc); const tip = mesh(new T.ConeGeometry(.055, .15, 4), M('#fff3d8'), 0, .2, .125); knob.add(tip); D.add(knob);
    const btn = mesh(new T.CylinderGeometry(.09, .1, .1, 24), M('#e4602b', { roughness: .35 }), 0, 0, .14); btn.rotation.x = Math.PI / 2; D.add(btn);
    for (let n = 1; n <= 6; n++) { const a = (n - 1) * Math.PI / 3; label(.13, .13, 64, c => text(c, n, 32, 35, 52), Math.sin(a) * .42, -.13 + Math.cos(a) * .4, .066); }
    if (o.letters) label(.12, .12, 48, k => { k.fillStyle = '#fff'; k.fillRect(0, 0, 48, 48); text(k, LET[v.ring], 24, 26, 34); }, .46, -.45, .07);
    part(.3, .7, -.24, -.13, 'turn', -1, 'The left side of a dial. Click to turn it one click back'); part(.3, .7, .24, -.13, 'turn', 1, 'The right side of a dial. Click to turn it one click on'); const p = part(.2, .2, 0, -.13, 'press', 0, 'A button in the middle of the dial', btn); p.scale.z = 1.3;
    let goal = 0, cur = null; sync = n => { if (n.pos) { const a = -(n.pos - 1) * Math.PI / 3; if (cur === null) cur = goal = a; goal += Math.atan2(Math.sin(a - goal), Math.cos(a - goal)); } }; anim = k => { if (cur !== null) { cur += (goal - cur) * k; knob.rotation.z = cur; } };
  }
  if (v.type === 'stickers') for (let i = 0; i < 6; i++) {
    const x = (i % 3 - 1) * .345, y = i < 3 ? .245 : -.245, q = new T.Group(); q.position.set(x, y, .06); const c = rbox(.31, .43, .03, .05, M('#fbf4e2')); q.add(c); add(q); q.rotation.z = Math.sin(i * 5 + m) * .05;
    if (v.icons) { const f = new T.Mesh(new T.PlaneGeometry(.29, .29), new T.MeshStandardMaterial({ transparent: true, map: canvasTex(200, 200, k => drawIcon(k, v.icons[i], 0, 0, 200)) })); f.position.z = .035; q.add(f); }
    part(.33, .46, x, y, 'press', i, 'A sticker, slightly lifted at one corner', q);
  }
  if (v.type === 'hum') {
    const bell = mesh(new T.SphereGeometry(.2, 24, 14, 0, 7, 0, Math.PI / 2), M('#e0a93a', { metalness: .8, roughness: .25 }), 0, .27, .06); bell.rotation.x = Math.PI / 2; const nub = mesh(new T.SphereGeometry(.045, 10, 8), M('#5a3a22'), 0, .27, .28); add(bell, nub); part(.44, .42, 0, .27, 'press', -1, 'A small brass bell', bell);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * .265, L = new T.Group(); L.position.set(x, -.12, .06); add(rbox(.07, .22, .03, .03, M('#33261d'))).position.set(x, -.12, .06); const st = mesh(new T.CylinderGeometry(.022, .022, .24, 8), M('#cfd5da', { metalness: .7, roughness: .3 }), 0, .04, .1); st.rotation.x = 1.1; const kn = mesh(new T.SphereGeometry(.06, 14, 12), M('#cf3a2c', { roughness: .3 }), 0, .09, .21); L.add(st, kn); add(L);
      if (v.levers) label(.22, .2, 110, c => { c.fillStyle = '#f4e3b8'; c.beginPath(); c.roundRect(4, 4, 102, 92, 14); c.fill(); c.fillStyle = '#2a211b'; const n = v.levers[i], pos = [[], [[55, 50]], [[33, 50], [77, 50]], [[30, 32], [80, 32], [55, 70]], [[32, 30], [78, 30], [32, 70], [78, 70]]][n]; for (const [a, b] of pos) { c.beginPath(); c.arc(a, b, 11, 0, 7); c.fill(); } }, x, -.4, .07);
      part(.25, .5, x, -.24, 'press', i, 'A lever with a round knob', L);
    }
  }
  if (v.type === 'pump') {
    label(1.0, .55, 640, c => {
      const cx = 320, cy = 318; for (let z = 0; z < 5; z++) { c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, 295, Math.PI + z * Math.PI / 5, Math.PI + (z + 1) * Math.PI / 5); c.closePath(); c.fillStyle = z % 2 ? '#fdf6e3' : '#f0d9a4'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#3b2c20'; c.stroke(); const a = Math.PI + (z + .5) * Math.PI / 5; text(c, z + 1, cx + Math.cos(a) * 235, cy + Math.sin(a) * 235, 78); }
    }, 0, .22, .066);
    const nd = new T.Group(); nd.position.set(0, -.045, .085); const n = rbox(.03, .42, .02, .012, M('#cf3a2c')); n.position.y = .2; nd.add(n); add(nd); add(mesh(new T.SphereGeometry(.05, 12, 10), M('#33261d'), 0, -.045, .08));
    const bulbs = mesh(new T.SphereGeometry(.21, 22, 16), M('#7a2f3a', { roughness: .5 }), 0, -.31, .13); bulbs.scale.set(1.15, .85, .8); add(bulbs); const lm = clay || std('#fff', { emissiveIntensity: 1.1 }), lamp = mesh(new T.SphereGeometry(.085, 16, 12), lm, -.4, -.29, .09); add(lamp); add(mesh(new T.TorusGeometry(.095, .02, 8, 20), M('#33261d'), -.4, -.29, .07));
    const st = [0, 1].map(i => add(mesh(new T.SphereGeometry(.045, 12, 10), clay || std('#4b4036'), .37 + i * .1, -.29, .08))); const lt = o.letters && !clay ? label(.13, .13, 48, () => {}, -.4, -.46, .07) : null;
    part(.52, .4, 0, -.31, 'hold', 0, 'A rubber bulb. Hold it down to squeeze'); let start = null;
    sync = n => { if (clay) return; lm.color.set(HEX[n.lamp]); lm.emissive.set(HEX[n.lamp]); st.forEach((s, i) => { s.material.color.set(i < n.stage || n.solved ? '#6fd06a' : '#4b4036'); }); start = n.held === null ? null : performance.now() - n.held * 1000; if (lt) { lt.material.map = canvasTex(48, 48, k => { k.fillStyle = '#fff'; k.fillRect(0, 0, 48, 48); text(k, LET[n.lamp], 24, 26, 34); }); } };
    anim = k => { const p = start === null ? 0 : needleAt((performance.now() - start) / 1000); nd.rotation.z += ((.5 - p) * Math.PI - nd.rotation.z) * Math.min(1, k * 3); const sq = start === null && !G.userData.held ? .85 : .6; bulbs.scale.y += (sq - bulbs.scale.y) * k; };
  }
  if (v.type === 'pockets') {
    for (let i = 0; i < 4; i++) { const x = (i % 2 ? .27 : -.27), y = i < 2 ? .26 : -.26, q = new T.Group(); q.position.set(x, y, .05); const b = mesh(new T.SphereGeometry(.22, 18, 14), M('#7d8fbd', { roughness: 1 })); b.scale.set(1, .95, .4); q.add(b); const f = rbox(.42, .15, .05, .05, M('#46557e', { roughness: 1 })); f.position.set(0, .13, .05); q.add(f, mesh(new T.SphereGeometry(.028, 10, 8), M('#e0a93a', { metalness: .7, roughness: .3 }), 0, .1, .115)); add(q); part(.46, .46, x, y, 'press', i, `A pocket with something ${v.textures?.[i] || ''} inside`, q); }
    if (v.tag) { const g = rbox(.2, .28, .05, .05, M(HEX[v.tag])); g.position.set(0, -.02, .13); g.rotation.z = .12; add(g, mesh(new T.TorusGeometry(.028, .01, 6, 14), M('#fff'), .01, .075, .19)); if (o.letters) label(.12, .12, 48, k => { k.fillStyle = '#fff'; k.fillRect(0, 0, 48, 48); text(k, LET[v.tag], 24, 26, 34); }, -.01, -.06, .19); }
  }
  // A shutter rolls down over anything finished.
  const cover = new T.Group(); const pl = rbox(1.12, 1.08, .04, .07, M('#2f6a4a')); cover.add(pl); for (let i = 0; i < 6; i++) { const s = rbox(1.0, .03, .02, .01, M('#24543a')); s.position.set(0, .42 - i * .168, .04); cover.add(s); }
  if (!clay) { const s = new T.Mesh(new T.PlaneGeometry(.86, .34), new T.MeshStandardMaterial({ transparent: true, map: canvasTex(344, 136, c => { c.strokeStyle = '#f4e7c8'; c.lineWidth = 9; c.strokeRect(8, 8, 328, 120); text(c, 'CLEARED', 172, 73, 60, '#f4e7c8'); }) })); s.position.z = .066; s.rotation.z = .12; cover.add(s); }
  cover.position.z = .3; cover.scale.y = .001; cover.visible = false; G.add(cover); let shut = 0, solved = false; const sy = sync, an = anim;
  sync = n => { solved = n.solved; if (solved) parts.forEach(p => { p.userData.part.feel = 'A smooth shutter. This one is finished'; p.userData.part.done = true; }); sy(n); };
  return { G, parts, sync, anim: (k, t) => { an(k, t); shut += ((solved ? 1 : 0) - shut) * k * .6; cover.visible = shut > .02; cover.scale.y = Math.max(.001, shut); cover.position.y = (1 - shut) * .54; for (const p of parts) { const mv = p.userData.part.move; if (mv) { mv.userData.z0 ??= mv.position.z; const push = p === o.pressed() ? .05 : 0; mv.position.z += (mv.userData.z0 - push - mv.position.z) * Math.min(1, k * 2); } } } };
}

/* ---------- X-ray mode: one big stage on the suitcase front ---------- */
function buildX(v, role, o) {
  const G = new T.Group(), parts = [], M = std, anims = [];
  const label = (w, h, pw, draw, x, y, z, r = 0) => { const q = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: canvasTex(pw, Math.round(pw * h / w), draw), transparent: true, roughness: .8 })); q.position.set(x, y, z); q.rotation.z = r; q.receiveShadow = true; G.add(q); return q; };
  const part = (w, h, x, y, a, i, feel, move) => { const q = new T.Mesh(new T.BoxGeometry(w, h, .3), HIT); q.position.set(x, y, .15); q.userData.part = { m: 0, a, i, feel, move }; G.add(q); parts.push(q); };
  const put = (m, x, y, z) => { m.position.set(x, y, z); G.add(m); return m; };
  const tag = (t, x, y, w, col, ink) => label(w, .27, 420, (c, W, H) => { c.fillStyle = col; c.beginPath(); c.roundRect(3, 3, W - 6, H - 6, 16); c.fill(); text(c, t, W / 2, H / 2 + 3, Math.min(H * .62, W / t.length * 1.25), ink); }, x, y, .075);
  let sync = () => {}, anim = () => {};
  if (role === 'muffle') {
    const W = 1080, H = 720, t = canvasTex(W, H, () => {}), c = t.image.getContext('2d'), f = new T.Mesh(new T.PlaneGeometry(3.6, 2.4), new T.MeshBasicMaterial({ map: t, toneMapped: false })); f.position.z = .03; G.add(f); let view = v; const PX = x => (x + 1.8) * 300, PY = y => (1.2 - y) * 300;
    sync = n => { view = n; };
    anim = () => {
      const L = o.lens, now = performance.now(), on = L.on && !view.flat; c.fillStyle = '#071820'; c.fillRect(0, 0, W, H); c.strokeStyle = '#12313c'; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= W; x += 60) { c.moveTo(x, 0); c.lineTo(x, H); } for (let y = 0; y <= H; y += 60) { c.moveTo(0, y); c.lineTo(W, y); } c.stroke();
      const pts = spots(view.type, view.n), wire = view.type === 'wires';
      const bones = (a, lw) => { c.strokeStyle = a; c.lineWidth = lw; for (const [x, y] of pts) { c.beginPath(); if (wire) { c.moveTo(PX(x), PY(.55)); c.bezierCurveTo(PX(x) + 22, PY(.2), PX(x) - 22, PY(-.4), PX(x), PY(-.8)); } else c.arc(PX(x), PY(y), 92, 0, 7); c.stroke(); } };
      bones('#1f5262', 9); pts.forEach(([x], i) => { if (wire) text(c, i + 1, PX(x), PY(-.98), 44, '#4f93a5'); });
      const lx = PX(L.x), ly = PY(L.y), R = 112; c.save(); c.beginPath(); c.arc(lx, ly, R, 0, 7); c.clip(); c.fillStyle = on ? '#0f5063' : '#0b2731'; c.fillRect(lx - R, ly - R, 2 * R, 2 * R);
      if (on) {
        bones('#bdeef5', 13);
        for (const s of view.seen) {
          if (s.text) continue; const [x, y] = pts[s.i];
          if (wire) { if (s.good) { c.fillStyle = '#ffd84d'; for (let k = -1; k < 6; k++) { const q = PY(.55) + ((k * 70 + now * .22) % 420); c.beginPath(); c.moveTo(PX(x) - 20, q); c.lineTo(PX(x) + 8, q - 26); c.lineTo(PX(x) + 2, q - 4); c.lineTo(PX(x) + 22, q - 6); c.lineTo(PX(x) - 6, q + 24); c.lineTo(PX(x), q + 4); c.fill(); } } else { c.strokeStyle = '#ff7a5c'; c.lineWidth = 9; const q = PY(-.12); c.beginPath(); c.moveTo(PX(x) - 24, q - 24); c.lineTo(PX(x) + 24, q + 24); c.moveTo(PX(x) + 24, q - 24); c.lineTo(PX(x) - 24, q + 24); c.stroke(); } }
          else if (s.good) { c.strokeStyle = '#ffd84d'; c.lineWidth = 10; c.beginPath(); for (let k = 0; k <= 8; k++) c.lineTo(PX(x) + (k % 2 ? 34 : -34), PY(y) - 56 + k * 14); c.stroke(); } else text(c, 'FAKE', PX(x), PY(y), 52, '#ff7a5c');
        }
      }
      c.restore();
      for (const s of on ? view.seen : []) if (s.text) { const x = Math.min(W - 330, Math.max(330, PX(s.at[0]))), y = PY(s.at[1]), words = s.text.split(' '), lines = []; let l = ''; for (const w of words) { if ((l + w).length > 24) { lines.push(l.trim()); l = ''; } l += w + ' '; } lines.push(l.trim()); c.fillStyle = '#f8edd0'; c.fillRect(x - 320, y - 20 - lines.length * 30, 640, 40 + lines.length * 60); lines.forEach((q, i) => text(c, q, x, y + (i - (lines.length - 1) / 2) * 60, 42)); }
      c.strokeStyle = on ? '#ffd84d' : '#6aa9b8'; c.lineWidth = 12; c.beginPath(); c.arc(lx, ly, R, 0, 7); c.stroke(); t.needsUpdate = true;
    };
    return { G, parts, sync, anim };
  }
  put(rbox(3.62, 2.42, .06, .1, M('#c7ad78', { metalness: .25, roughness: .55 })), 0, 0, 0); put(rbox(3.4, 1.72, .03, .08, M('#6f5637')), 0, -.24, .05);
  tag('SN ' + v.sn, -1.05, 1.0, 1.3, '#26323a', '#f3efe4'); if (v.key) tag('Page key ' + v.key, 1.05, 1.0, 1.3, '#8f2f28', '#fff4d8');
  v.stages.forEach((_, i) => { const on = i < v.stage; put(mesh(new T.SphereGeometry(.055, 14, 12), M(on ? '#7ce06f' : i === v.stage ? '#ffc23d' : '#4b4036', { emissive: on ? '#3f9a36' : i === v.stage ? '#a86a00' : '#000' })), (i - (v.stages.length - 1) / 2) * .16, 1.0, .08); });
  if (v.type === 'wires') {
    const ws = []; spots('wires', v.wires.length).forEach(([x, y], i) => {
      for (const q of [.5, -.76]) put(rbox(.2, .16, .12, .03, M('#2b2521')), x, q, .06); const mt = M(HEX[v.wires[i]], { roughness: .45 }), g = new T.Group(); g.position.set(x, 0, .13);
      const half = (a, b) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(a), 14, .05, 8), mt); const top = half([V(0, .5, 0), V(.05, .2, .12), V(.01, -.12, .15)]), bot = half([V(.01, -.12, .15), V(-.05, -.45, .12), V(0, -.76, 0)]); g.add(top, bot); G.add(g); ws.push({ top, bot, cut: 0, go: 0 });
      label(.22, .22, 64, c => text(c, i + 1, 32, 35, 46, '#fff4d8'), x, -.98, .09); if (o.letters) label(.16, .16, 48, k => { k.fillStyle = '#fff'; k.fillRect(0, 0, 48, 48); text(k, LET[v.wires[i]], 24, 26, 34); }, x + .15, .3, .2); part(.42, 1.3, x, y, 'cut', i, `Cut wire ${i + 1}`);
    });
    sync = n => n.cut.forEach(i => { ws[i].go = 1; }); anim = k => ws.forEach(w => { w.cut += (w.go - w.cut) * k; w.top.rotation.z = w.cut * .35; w.bot.rotation.z = w.cut * -.35; });
  }
  if (v.type === 'symbols') {
    const bs = spots('symbols').map(([x, y], i) => { const g = new T.Group(); put(g, x, y, .08); const b = mesh(new T.CylinderGeometry(.35, .37, .14, 36), M('#f8f0dc', { roughness: .4 }), 0, 0, .06); b.rotation.x = Math.PI / 2; const f = new T.Mesh(new T.PlaneGeometry(.52, .52), new T.MeshStandardMaterial({ transparent: true, map: canvasTex(256, 256, c => drawIcon(c, v.icons[i], 0, 0, 256)) })); f.position.z = .137; g.add(b, f); const rm = M('#3b2c20'); put(mesh(new T.TorusGeometry(.38, .035, 8, 36), rm), x, y, .08); part(.74, .74, x, y, 'press', i, `Press button ${i + 1}`, g); return { rm, g }; });
    sync = n => bs.forEach((b, i) => { const on = n.pressed.includes(i); b.rm.color.set(on ? '#7ce06f' : '#3b2c20'); b.g.userData.z0 = on ? .03 : .08; });
  }
  if (v.type === 'sync') { const m = M('#ffc23d', { emissive: '#a86a00' }), b = put(mesh(new T.SphereGeometry(.42, 28, 20), m), 0, -.2, .1); b.scale.z = .6; put(mesh(new T.TorusGeometry(.5, .07, 10, 40), M('#2b2521')), 0, -.2, .08); anim = (k, t) => { m.emissiveIntensity = 1 + Math.sin(t * 4) * .7; }; }
  if (v.type === 'code') {
    label(1.3, .62, 390, c => { c.fillStyle = '#101c14'; c.beginPath(); c.roundRect(0, 0, 390, 186, 18); c.fill(); text(c, v.digits.join(' '), 195, 98, 128, '#8dff8a'); }, -.92, .18, .09); const t = canvasTex(390, 186, () => {}), f = new T.Mesh(new T.PlaneGeometry(1.3, .62), new T.MeshBasicMaterial({ map: t })); f.position.set(-.92, -.62, .09); G.add(f);
    o.entry = s => { const c = t.image.getContext('2d'); c.fillStyle = '#1c1310'; c.fillRect(0, 0, 390, 186); text(c, s.padEnd(3, '_').split('').join(' '), 195, 98, 118, '#ffc23d'); t.needsUpdate = true; }; o.entry('');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'].forEach((k, i) => { const x = .32 + (i % 3) * .43, y = .36 - Math.floor(i / 3) * .41, g = new T.Group(); put(g, x, y, .07); g.add(rbox(.37, .35, .1, .06, M(k === 'OK' ? '#3c9a4c' : k === 'C' ? '#cf3a2c' : '#f4ead0')).translateZ(0)); const q = new T.Mesh(new T.PlaneGeometry(.32, .32), new T.MeshStandardMaterial({ transparent: true, map: canvasTex(96, 96, c => text(c, k, 48, 52, k === 'OK' ? 42 : 58, /\d/.test(k) ? '#2a211b' : '#fff')) })); q.position.z = .105; g.add(q); part(.41, .39, x, y, 'key', k, k === 'OK' ? 'Enter the code' : k === 'C' ? 'Clear' : `Digit ${k}`, g); });
  }
  if (v.valve) { const g = new T.Group(); put(g, 2.12, -.3, .1); g.add(mesh(new T.TorusGeometry(.2, .045, 10, 26), M('#f2bd22', { roughness: .35 }))); for (const a of [0, 1.05, 2.1]) { const r = rbox(.38, .04, .04, .015, M('#f2bd22')); r.rotation.z = a; g.add(r); } const st = put(mesh(new T.CylinderGeometry(.07, .07, .4, 12), M('#8b9298', { metalness: .7, roughness: .35 })), 2.02, -.3, -.08); st.rotation.z = Math.PI / 2; part(.55, .55, 2.12, -.3, 'valve', 0, 'Reset the pressure valve', g); let turn = 0; o.spin = () => { turn += 3; }; const a0 = anim; anim = (k, t) => { a0(k, t); g.rotation.z += (turn - g.rotation.z) * k * .5; }; }
  return { G, parts, sync, anim: (k, t) => { anim(k, t); for (const p of parts) { const mv = p.userData.part.move; if (mv) { mv.userData.z0 ??= mv.position.z; mv.position.z += (mv.userData.z0 - (p === o.pressed() ? .05 : 0) - mv.position.z) * Math.min(1, k * 2); } } } };
}

/* ---------- the whole stage ---------- */
export function createStage(canvas) {
  const R = new T.WebGLRenderer({ canvas, antialias: true }); R.setPixelRatio(Math.min(devicePixelRatio, 1.75)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.toneMapping = T.NeutralToneMapping; R.toneMappingExposure = 1;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(45, 1, .1, 60), room = new T.Group(); S.add(room);
  const hemi = new T.HemisphereLight('#bcd9e8', '#5a3b28', .85), lamp = new T.SpotLight('#ffe3b8', 62, 20, 1.05, .55, 1.6), fill = new T.DirectionalLight('#8fb8ff', .55), front = new T.DirectionalLight('#fff3e2', .8);
  lamp.position.set(.4, 5.6, 2.2); lamp.target.position.set(0, .8, 0); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.0006; lamp.shadow.normalBias = .03; fill.position.set(-6, 4, 3); front.position.set(1, 3, 8); S.add(hemi, lamp, lamp.target, fill, front);
  const touch = new T.PointLight('#a8c8ff', 0, .72, 1); S.add(touch);
  // walls: green tiles below, cream above
  const wall = (w, x, z, ry) => { const t = canvasTex(1024, 512, c => { c.fillStyle = '#d9c799'; c.fillRect(0, 0, 1024, 512); c.fillStyle = '#103a33'; c.fillRect(0, 250, 1024, 262); for (let y = 0; y < 6; y++) for (let i = -1; i < 17; i++) { c.fillStyle = ['#1c5a4e', '#1f6355', '#194f45'][(i * 7 + y * 3 + 9) % 3]; c.beginPath(); c.roundRect(i * 64 + (y % 2) * 32 + 2, 268 + y * 41, 60, 37, 5); c.fill(); } c.fillStyle = '#8f2f28'; c.fillRect(0, 244, 1024, 18); }); const m = new T.Mesh(new T.PlaneGeometry(w, 8), std('#fff', { map: t })); m.position.set(x, 2, z); m.rotation.y = ry; m.receiveShadow = true; room.add(m); };
  wall(16, 0, -4, 0); wall(16, -7.5, 3, Math.PI / 2); wall(16, 7.5, 3, -Math.PI / 2); wall(16, 0, 9, Math.PI);
  const fl = mesh(new T.PlaneGeometry(16, 14), std('#5b3a27'), 0, -2, 2.5); fl.rotation.x = -Math.PI / 2; room.add(fl);
  const desk = rbox(9.4, 3.1, .22, .12, std('#8a5230', { roughness: .55 })); desk.rotation.x = -Math.PI / 2; desk.position.set(0, -.23, .55); room.add(desk); const edge = rbox(9.2, .5, .2, .05, std('#63371f')); edge.position.set(0, -.5, 1.9); room.add(edge);
  // shelves of unclaimed things
  const cols = ['#a8452f', '#2d6a74', '#d39a3a', '#6b4a7a', '#4d7a4a', '#8c6a4a', '#c2694a', '#35506f']; let k = 3; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  const shelf = (cx, z, w, ry) => { const g = new T.Group(); g.position.set(cx, 0, z); g.rotation.y = ry; for (let r = 0; r < 3; r++) { const y = .55 + r * 1.4; const b = rbox(w, .1, .8, .03, std('#6a3f25')); b.position.set(0, y, -.4); g.add(b); let x = -w / 2 + .1; while (x < w / 2 - .5) { const bw = .45 + rnd() * .75, bh = .45 + rnd() * .6, c = std(cols[Math.floor(rnd() * cols.length)]); if (x + bw > w / 2) break; const s = rbox(bw, bh, .5, .08, c); s.position.set(x + bw / 2, y + .1 + bh / 2, -.25); g.add(s); if (rnd() > .4) { const h = mesh(new T.TorusGeometry(.1, .022, 6, 14, Math.PI), std('#33241a'), x + bw / 2, y + .1 + bh, 0); g.add(h); } for (const q of [-.28, .28]) { const st = rbox(.05, bh + .02, .52, .02, std('#33241a')); st.position.set(x + bw / 2 + q * bw, y + .1 + bh / 2, -.25); g.add(st); } x += bw + .08; } } room.add(g); };
  shelf(-4.3, -3.6, 4.4, 0); shelf(4.3, -3.6, 4.4, 0); shelf(-7.2, 3, 7, Math.PI / 2); shelf(2, 8.7, 8, Math.PI);
  let signTex, signDraw; document.fonts?.ready.then(() => document.fonts.load('20px "Bowlby One"')).then(() => { signDraw(signTex.image.getContext('2d')); signTex.needsUpdate = true; people.hush.paint(); });
  const sign = new T.Mesh(new T.PlaneGeometry(3.7, .95), std('#fff', { map: signTex = canvasTex(925, 238, signDraw = c => { c.fillStyle = '#f4e7c8'; c.beginPath(); c.roundRect(4, 4, 917, 230, 34); c.fill(); c.lineWidth = 12; c.strokeStyle = '#8f2f28'; c.stroke(); text(c, 'LOST PROPERTY', 462, 124, 92, '#8f2f28'); }), transparent: true })); sign.position.set(0, 4.15, -3.9); room.add(sign);
  // window onto the platform
  const win = new T.Mesh(new T.PlaneGeometry(2.7, 1.9), new T.MeshBasicMaterial({ map: canvasTex(540, 380, c => { const g = c.createLinearGradient(0, 0, 0, 380); g.addColorStop(0, '#16264a'); g.addColorStop(1, '#4a6a8c'); c.fillStyle = g; c.fillRect(0, 0, 540, 380); c.fillStyle = '#f7eecb'; c.beginPath(); c.arc(430, 80, 30, 0, 7); c.fill(); c.fillStyle = '#0f1b30'; c.fillRect(0, 290, 540, 90); for (let i = 0; i < 5; i++) { c.fillRect(30 + i * 120, 130, 10, 170); c.fillStyle = '#ffd98a'; c.beginPath(); c.arc(35 + i * 120, 128, 15, 0, 7); c.fill(); c.fillStyle = '#0f1b30'; } }) })); win.position.set(0, 2.45, -3.95); room.add(win); for (const [w, h, x, y] of [[2.9, .12, 0, 3.42], [2.9, .12, 0, 1.48], [.12, 2, -1.4, 2.45], [.12, 2, 1.4, 2.45], [.08, 1.9, 0, 2.45]]) { const f = rbox(w, h, .12, .02, std('#f4e7c8')); f.position.set(x, y, -3.95); room.add(f); }
  const train = new T.Mesh(new T.PlaneGeometry(9, 1), new T.MeshBasicMaterial({ map: canvasTex(900, 100, c => { c.fillStyle = '#7a2320'; c.fillRect(0, 0, 900, 100); for (let i = 0; i < 12; i++) { c.fillStyle = '#ffe2a0'; c.fillRect(14 + i * 75, 18, 52, 38); } }) })); const clip = [new T.Plane(V(1, 0, 0), 1.35), new T.Plane(V(-1, 0, 0), 1.35)]; train.material.clippingPlanes = clip; R.localClippingEnabled = true; train.position.set(0, 2.1, -3.93); train.visible = false; room.add(train);
  const shadeM = mesh(new T.ConeGeometry(.75, .5, 28, 1, true), std('#1f6355', { side: T.DoubleSide }), 0, 4.75, .8), bulb = mesh(new T.SphereGeometry(.15, 14, 12), new T.MeshBasicMaterial({ color: '#fff0c8' }), 0, 4.6, .8); bulb.castShadow = shadeM.castShadow = false; room.add(shadeM, bulb, mesh(new T.CylinderGeometry(.015, .015, 3, 6), std('#222'), 0, 6.4, .8));
  const people = Object.fromEntries(['blink', 'muffle', 'hush'].map(r => [r, new Person(r)])); for (const p of Object.values(people)) S.add(p.g);
  // little closed suitcase for the lobby
  const small = new T.Group(); { const b = rbox(1.9, 1.15, .62, .14, std('#b5402c', { roughness: .6 })); b.position.set(0, .6, -.3); small.add(b); for (const x of [-.6, .6]) { const s = rbox(.13, 1.18, .66, .02, std('#e9d2a0')); s.position.set(x, .6, -.32); small.add(s); } const h = mesh(new T.TorusGeometry(.2, .045, 8, 20, Math.PI), std('#4a2a1a'), 0, 1.18, 0); small.add(h); const c = mesh(new T.CylinderGeometry(.33, .33, .1, 32), std('#f6eedb'), 0, .6, .37); c.rotation.x = Math.PI / 2; small.add(c, mesh(new T.TorusGeometry(.33, .05, 8, 32), std('#e0a32a', { metalness: .6, roughness: .3 }), 0, .6, .4)); const hd = rbox(.035, .25, .02, .01, std('#241d1b')); const p = new T.Group(); p.position.set(0, .6, .43); hd.position.y = .1; p.add(hd); small.add(p); small.userData.hand = p; small.position.set(0, 0, 1.15); } S.add(small);

  let mods = [], CG = null, role = 'lobby', key = '', state = null, pressed = null, letters = false, hand = V(0, 0, 0), hover = null, clockT = null, lamps = [], dark = false, shake = 0, trainOn = false, boom = 0, handSeen = false, last = performance.now(), T0 = 0, xr = false; const xo = { lens: { x: 0, y: 0, on: false }, pressed: () => pressed }; let share = { x: 0, w: 1, h: 1 };
  const clay = std('#8e97a8', { roughness: .9 }), glove = new T.Group(); { const s = new T.MeshBasicMaterial({ color: '#dfe7f7' }); glove.add(mesh(new T.SphereGeometry(.09, 14, 12), s, .05, -.16, .1)); const f = mesh(new T.CapsuleGeometry(.032, .16, 4, 8), s, 0, -.04, .08); f.rotation.z = .3; glove.add(f); glove.visible = false; }
  function drawClock(sec, strikes, max) {
    if (!clockT) return; const c = clockT.image.getContext('2d'); c.fillStyle = '#17120f'; c.fillRect(0, 0, 512, 128); const s = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    [...s].forEach((ch, i) => { const x = 40 + i * 78 - (i > 1 ? 34 : i ? 17 : 0); if (ch !== ':') { c.fillStyle = '#2c2520'; c.beginPath(); c.roundRect(x - 34, 8, 70, 112, 10); c.fill(); } text(c, ch, x, 68, 92, sec <= 30 ? '#ff6a4d' : '#fff1cf'); c.fillStyle = '#17120f'; c.fillRect(x - 34, 63, 70, 3); });
    for (let i = 0; i < max; i++) { c.beginPath(); c.arc(478 - (max - 1 - i) * 45, 64, 18, 0, 7); c.fillStyle = i < strikes ? '#ff4a30' : '#40352d'; c.fill(); if (i < strikes) { c.strokeStyle = '#17120f'; c.lineWidth = 6; c.beginPath(); const x = 478 - (max - 1 - i) * 45; c.moveTo(x - 8, 56); c.lineTo(x + 8, 72); c.moveTo(x + 8, 56); c.lineTo(x - 8, 72); c.stroke(); } }
    clockT.needsUpdate = true;
  }
  function buildCase(views) {
    if (CG) { S.remove(CG); CG.traverse(o => { o.geometry?.dispose(); if (o.material?.map) { o.material.map.dispose(); } }); }
    CG = new T.Group(); CG.position.set(0, 1.5, .1); CG.rotation.x = role === 'hush' ? .12 : -.3; if (role === 'hush') { CG.rotation.y = Math.PI; CG.position.set(0, 1.12, -.5); CG.scale.setScalar(.8); } const g = role === 'blink' && !xr ? clay : null, M = c => g || std(c, { roughness: .6 });
    const back = rbox(3.95, 2.72, .8, .22, M('#a83c29')); back.position.z = -.86; CG.add(back); const lining = rbox(3.72, 2.5, .06, .14, M('#e6cf9c')); lining.position.z = -.07; CG.add(lining);
    for (const [w, h, x, y] of [[3.95, .11, 0, 1.31], [3.95, .11, 0, -1.31], [.11, 2.7, 1.92, 0], [.11, 2.7, -1.92, 0]]) { const r = rbox(w, h, .3, .05, M('#7c2a1d')); r.position.set(x, y, -.12); CG.add(r); }
    if (!g) for (const [x, y] of [[-1.8, 1.2], [1.8, 1.2], [-1.8, -1.2], [1.8, -1.2]]) { const c = mesh(new T.SphereGeometry(.13, 12, 10), std('#e0a32a', { metalness: .6, roughness: .3 }), x, y, .1); c.scale.z = .5; CG.add(c); }
    if (role === 'hush') mods = []; else if (xr) { xo.letters = letters; xo.entry = xo.spin = null; const b = buildX(views, role, xo); CG.add(b.G); mods = [b]; } else mods = (views.modules || []).map((v, i) => { const b = buildModule(v, i, { clay: g, letters, pressed: () => pressed }); b.G.position.set(CELLS[i][0], CELLS[i][1], 0); CG.add(b.G); return b; });
    if (!xr && role !== 'hush') for (let i = mods.length; i < 6; i++) { const q = new T.Group(); q.position.set(CELLS[i][0], CELLS[i][1], 0); const c = cols[(i * 3 + 1) % 8]; for (let j = 0; j < 3; j++) { const r = rbox(1.0 - j * .08, .3, .12, .1, M(c)); r.position.set(0, .32 - j * .32, 0); q.add(r); } CG.add(q); }
    clockT = null; if (role !== 'blink' || xr) { const b = rbox(1.95, .56, .3, .1, std('#e0a32a', { metalness: .4, roughness: .4 })); b.position.set(0, 1.62, -.2); CG.add(b); clockT = canvasTex(512, 128, () => {}); const f = new T.Mesh(new T.PlaneGeometry(1.76, .44), new T.MeshBasicMaterial({ map: clockT, toneMapped: false })); f.position.set(0, 1.62, .115); CG.add(f); }
    CG.add(glove); S.add(CG); CG.updateMatrixWorld(true);
  }
  function layout() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1; R.setSize(w, h, false); cam.aspect = w / h; share.w = w; share.h = h;
    const small = w < 760, P = people, put = (p, x, z, ry) => { p.g.position.x = x; p.g.position.z = z; p.g.rotation.y = ry; };
    let need, off = [0, 0]; const inGame = role !== 'lobby';
    if (inGame) { if (role === 'hush') { put(P.blink, -2.75, -.4, .55); put(P.muffle, 2.75, -.4, -.55); } else if (xr && role === 'blink') { put(P.muffle, -2.95, -.35, .62); put(P.hush, 2.95, -.7, -.42); } else { put(P.blink, -2.95, -.35, .62); put(P.hush, 2.95, -.7, -.42); put(P.muffle, 0, 4.6, Math.PI); } } else { put(P.blink, -2.05, -.6, .18); put(P.muffle, 0, -1.35, 0); put(P.hush, 2.05, -.6, -.18); }
    if (role === 'muffle' || (xr && role === 'blink')) { cam.position.set(0, 2.55, 6.6); cam.lookAt(0, 1.45, 0); need = small ? 5.0 : 8.6; }
    else if (role === 'blink') { cam.position.set(0, 2.55, 5.4); cam.lookAt(0, 1.45, 0); need = 4.6; }
    else if (role === 'hush') { cam.position.set(0, 2.75, 7.4); cam.lookAt(0, 1.5, 0); need = small ? 7.6 : 8.4; off = small ? [0, .27] : [.255, 0]; }
    else { cam.position.set(0, 2.3, 8.2); cam.lookAt(0, 1.35, 0); need = small ? 6.4 : 11; off = small ? [0, .24] : [.17, 0]; }
    const d = cam.position.length(), usable = role === 'hush' && !small ? .5 : 1; const minV = role === 'blink' && !xr ? 3.3 : role === 'muffle' ? 4.4 : 4.4; const v = Math.max(minV * (1 + 0), need / cam.aspect / usable); cam.fov = 2 * Math.atan(v / 2 / d) * 180 / Math.PI;
    if (off[0] || off[1]) cam.setViewOffset(w, h, off[0] * w, off[1] * h, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); base.copy(cam.position);
  }
  const base = V(0, 0, 0); new ResizeObserver(layout).observe(canvas);
  const ray = new T.Raycaster(), plane = new T.Plane(), n2 = new T.Vector2(), hit = V(0, 0, 0);
  function pointer(x, y) { // canvas pixels to suitcase panel position and part
    n2.set(x / share.w * 2 - 1, 1 - y / share.h * 2); ray.setFromCamera(n2, cam); if (!CG) return null; CG.updateMatrixWorld(); const nrm = V(0, 0, 1).transformDirection(CG.matrixWorld); plane.setFromNormalAndCoplanarPoint(nrm, CG.localToWorld(V(0, 0, .1)));
    if (!ray.ray.intersectPlane(plane, hit)) return null; const l = CG.worldToLocal(hit.clone()); const p = ray.intersectObjects(mods.flatMap(m => m.parts), false)[0]?.object || null; hover = p; return { x: l.x, y: l.y, part: p?.userData.part || null };
  }
  function setHand(x, y, down) { hand.set(x, y, down ? .12 : .24); handSeen = true; }
  function update(s, r) {
    state = s; const views = s.views?.[r]; const show = views && s.phase !== 'lobby' ? r : 'lobby'; const nk = show === 'lobby' ? 'lobby' : [show, s.no, s.title, s.epoch, letters, views.stage].join('|'); const wasX = xr; xr = !!s.xray && show !== 'lobby'; for (const p of Object.values(people)) p.ease(show === 'lobby' ? s.setup?.mode === 'xray' : xr);
    if (nk !== key) { key = nk; role = show; handSeen = false; if (role === 'lobby') { if (CG) S.remove(CG); CG = null; mods = []; } else buildCase(views); layout(); boom = 0; for (const p of Object.values(people)) { p.free = null; p.reach = null; } }
    dark = !!views?.hazards?.dark; trainOn = !!views?.hazards?.train; if (views) { mods.forEach((m, i) => m.sync(xr ? views : views.modules[i])); if (views.time !== undefined) drawClock(views.time, views.strikes, views.max); }
  }
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now; T0 += dt; const t = T0, kk = 1 - Math.exp(-dt * 12), blind = role === 'blink' && !xr;
    room.visible = !blind; small.visible = role === 'lobby'; hemi.intensity += ((blind ? 0 : dark ? .05 : .85) - hemi.intensity) * kk; lamp.intensity = blind || dark ? 0 : 62; fill.intensity = blind ? 0 : dark ? .1 : .55; front.intensity = blind || dark ? 0 : .8; bulb.visible = !dark; S.background = new T.Color(blind ? '#05060a' : '#0e2a26');
    for (const [r, p] of Object.entries(people)) { p.g.visible = !blind && r !== role; p.look.copy(role === 'lobby' ? V(Math.sin(t * .4) * 3, 1.6, 7) : r === 'muffle' ? V(Math.sin(t * .6) * 2.6, 1.5, 0) : cam.position); if (r === 'blink') p.reach = CG && handSeen && !blind && role === 'muffle' ? CG.localToWorld(V(hand.x - .04, hand.y - .02, hand.z + .06)) : null; if (p.g.visible) p.update(t, dt); }
    glove.visible = blind && handSeen; glove.position.lerp(hand, Math.min(1, kk * 3)); if (blind && CG) { touch.intensity = handSeen ? 2.2 : 0; touch.position.copy(CG.localToWorld(V(hand.x, hand.y, .34))); } else touch.intensity = 0;
    mods.forEach(m => m.anim(kk, t)); small.userData.hand.rotation.z = -Math.floor(t) * Math.PI / 6; small.rotation.z = Math.sin(t * 25) * .006 * (Math.floor(t * 2) % 5 === 0 ? 1 : 0);
    train.visible = trainOn; if (trainOn) train.position.x = -((t * 14) % 1.5);
    shake = Math.max(0, shake - dt * 1.6); const q = shake * .16 + (trainOn && !reduced ? .025 : 0); cam.position.copy(base).add(V((Math.random() - .5) * q, (Math.random() - .5) * q, 0));
    if (boom > 0) { boom = Math.max(0, boom - dt); }
    R.render(S, cam); raf = requestAnimationFrame(frame);
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; let raf = requestAnimationFrame(frame); layout();
  return {
    update, pointer, setHand, people, layout, time: () => T0, setLetters(v) { letters = v; }, clock: (s, a, b) => drawClock(s, a, b), press(on) { pressed = on ? hover : null; }, lens(l) { Object.assign(xo.lens, l); }, entry(s) { xo.entry?.(s); }, spin() { xo.spin?.(); }, held(m, on) { if (mods[m]) mods[m].G.userData.held = on; },
    gesture: (r, g) => people[r].gesture(g, T0), talk: (r, l = .7) => { if (people[r]) people[r].talk = Math.max(people[r].talk, l); }, arm: a => { people.hush.free = a.on ? a : null; }, shake: n => { shake = reduced ? 0 : n; },
    project(r) { const p = people[r], v = p.head.getWorldPosition(V(0, 0, 0)); v.y += .85; v.project(cam); return { x: (v.x + 1) / 2 * share.w, y: (1 - v.y) / 2 * share.h }; }, spotAt: (x, y) => { const v = CG.localToWorld(V(x, y, .1)).project(cam); return [(v.x + 1) / 2 * share.w, (1 - v.y) / 2 * share.h]; }, partAt: (m, i) => { const q = mods[m].parts.find(p => p.userData.part.i === i || p.userData.part.a === i); const v = q.getWorldPosition(V(0, 0, 0)).project(cam); return { x: (v.x + 1) / 2 * share.w, y: (1 - v.y) / 2 * share.h }; },
  };
}
