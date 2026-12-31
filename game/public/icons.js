// Twelve odd luggage stickers, drawn in a 100 x 100 box.
const INK = '#26201c';
const P = (c, d, fill) => { const p = new Path2D(d); if (fill) { c.fillStyle = fill; c.fill(p); } c.stroke(p); };
const dot = (c, x, y, r, f = INK) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = f; c.fill(); };
const ring = (c, x, y, r, f) => { c.beginPath(); c.arc(x, y, r, 0, 7); if (f) { c.fillStyle = f; c.fill(); } c.stroke(); };
const D = {
  eyecup(c) { P(c, 'M20 38H70V62Q70 82 45 82Q20 82 20 62Z', '#8ec5c0'); P(c, 'M70 46Q88 46 86 58Q84 68 69 66'); P(c, 'M29 58Q45 42 61 58Q45 73 29 58Z', '#fff'); dot(c, 45, 58, 6); P(c, 'M34 28Q30 20 36 14M50 28Q46 20 52 14'); },
  wingboot(c) { P(c, 'M34 16H56V58L82 66Q86 82 78 84H34Z', '#c9743b'); P(c, 'M34 36Q10 18 8 34Q14 34 12 44Q20 42 18 52Q28 50 34 56Z', '#fff'); P(c, 'M34 76H82M44 26H56M44 36H56'); },
  squidbrella(c) { P(c, 'M12 46Q16 12 50 12Q84 12 88 46Q78 38 69 46Q60 38 50 46Q40 38 31 46Q22 38 12 46Z', '#d9576a'); P(c, 'M31 47Q24 66 32 84M43 47Q40 70 46 88M57 47Q62 70 55 88M69 47Q78 66 68 84'); dot(c, 41, 31, 4); dot(c, 59, 31, 4); },
  moonfish(c) { P(c, 'M62 14Q20 16 20 50Q20 84 62 86Q40 70 40 50Q40 30 62 14Z', '#f0c95a'); P(c, 'M41 50Q58 34 74 50Q58 66 41 50Z', '#7fb2d8'); P(c, 'M74 50L90 38V62Z', '#7fb2d8'); dot(c, 53, 47, 3); },
  keysnail(c) { ring(c, 46, 42, 24, '#e2a94c'); ring(c, 46, 42, 11, '#fff'); P(c, 'M12 80H84Q90 62 80 54V40M80 54L90 42', ''); P(c, 'M12 80Q20 66 34 64M46 66V80M58 63V74H66V62'); dot(c, 80, 38, 3); dot(c, 91, 40, 3); },
  cactusclock(c) { P(c, 'M38 86V26Q38 12 50 12Q62 12 62 26V86Z', '#6aa66a'); P(c, 'M38 62H24Q18 62 18 54V42M62 56H76Q82 56 82 48V34'); ring(c, 50, 42, 15, '#fff'); P(c, 'M50 32V42L58 47'); },
  hatghost(c) { P(c, 'M26 88V52Q26 30 50 30Q74 30 74 52V88L66 78L58 88L50 78L42 88L34 78Z', '#fff'); P(c, 'M22 32H78M34 32V10H66V32Z', '#4a4458'); dot(c, 42, 52, 4); dot(c, 58, 52, 4); ring(c, 50, 65, 5); },
  cometpear(c) { P(c, 'M62 34Q66 48 78 58Q88 74 72 84Q54 92 44 76Q40 62 48 52Q52 42 50 32Q54 24 62 34Z', '#a9c25a'); P(c, 'M55 28Q54 18 62 12M40 46L14 18M36 58L8 40M38 70L12 62'); dot(c, 60, 66, 3); dot(c, 70, 70, 3); },
  knotworm(c) { c.save(); c.lineWidth = 17; c.lineCap = 'round'; const s = 'M14 70Q34 84 48 56Q62 22 38 24Q18 28 38 52Q58 78 84 62'; P(c, s); c.strokeStyle = '#ee9aa5'; c.lineWidth = 9; P(c, s); c.restore(); dot(c, 84, 60, 3); },
  bellcrab(c) { P(c, 'M26 66Q28 28 50 26Q72 28 74 66Z', '#e4823f'); P(c, 'M20 66H80'); dot(c, 50, 74, 6); P(c, 'M28 48Q10 44 12 26L22 34L26 20Q34 32 24 42M72 48Q90 44 88 26L78 34L74 20Q66 32 76 42'); dot(c, 42, 48, 4); dot(c, 58, 48, 4); P(c, 'M30 72L22 86M70 72L78 86'); },
  lampleaf(c) { P(c, 'M50 88V54'); P(c, 'M50 58Q14 52 22 16Q52 14 50 58Z', '#79b069'); P(c, 'M50 58Q86 52 78 16Q48 14 50 58Z', '#f3d46b'); P(c, 'M50 58L30 26M50 58L70 26M36 88H64'); },
  toothtrain(c) { P(c, 'M18 26Q32 16 50 24Q68 16 82 26Q88 44 78 62H22Q12 44 18 26Z', '#fff'); ring(c, 32, 74, 11, '#b9483f'); ring(c, 68, 74, 11, '#b9483f'); P(c, 'M32 74H68M28 36H44V48H28ZM56 36H72V48H56Z'); },
};
export function drawIcon(c, name, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100); c.lineWidth = 4; c.lineJoin = c.lineCap = 'round'; c.strokeStyle = INK; D[name]?.(c); c.restore();
}
