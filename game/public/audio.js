// Every sound is synthesised here: effects, music and the voice relay's coding.
let ac, master, music, sfx, voice, muff, musicOn = false, timer, step = 0, tense = false, next = 0;
export const levels = { music: .5, sfx: .8, voice: 1 };
export function unlock() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    master = ac.createDynamicsCompressor(); master.connect(ac.destination);
    muff = ac.createBiquadFilter(); muff.type = 'lowpass'; muff.frequency.value = 20000; muff.connect(master);
    music = ac.createGain(); sfx = ac.createGain(); voice = ac.createGain();
    music.connect(muff); sfx.connect(muff); voice.connect(master); setLevels();
    next = ac.currentTime + .1; timer = setInterval(playMusic, 60); musicOn = true;
  }
  ac.resume?.(); return ac;
}
export function pause(on) { if (on) ac?.suspend(); else ac?.resume(); }
export function setLevels(l = {}) { Object.assign(levels, l); if (!ac) return; music.gain.value = levels.music * .32; sfx.gain.value = levels.sfx; voice.gain.value = levels.voice; }
export function setMuffled(on) { if (muff) muff.frequency.setTargetAtTime(on ? 170 : 20000, ac.currentTime, .15); }
export function setTrain(on) { if (voice) voice.gain.setTargetAtTime(on ? levels.voice * .12 : levels.voice, ac.currentTime, .3); }
export function setLoud(on) { if (music) music.gain.setTargetAtTime(levels.music * (on ? 1.1 : .32), ac.currentTime, .2); } // drowns out friends in the same room
export function setTense(on) { tense = on; }
function tone(f, at, len, { type = 'triangle', v = .25, to, out = sfx, a = .005 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + a); g.gain.exponentialRampToValueAtTime(.0008, at + len);
  o.connect(g).connect(out); o.start(at); o.stop(at + len + .02);
}
let nbuf;
function noise(at, len, { f = 1000, to, q = 1, v = .3, type = 'bandpass', out = sfx } = {}) {
  if (!nbuf) { nbuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nbuf; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, at); if (to) b.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(.0008, at + len); s.connect(b).connect(g).connect(out); s.start(at, Math.random()); s.stop(at + len);
}
const N = n => 220 * 2 ** (n / 12);
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21];
export function fx(name, m = {}) {
  if (!ac) return; const t = ac.currentTime + .01;
  switch (name) {
    case 'beep': tone(m.hot ? 1180 : 880, t, .09, { type: 'square', v: m.hot ? .07 : .035 }); break;
    case 'tick': noise(t, .04, { f: 2600, q: 4, v: .5 }); tone(340, t, .04, { v: .15 }); break;
    case 'clip': noise(t, .06, { f: 1800, q: 2, v: .6 }); tone(520, t + .03, .1, { v: .2 }); break;
    case 'pump': noise(t, .5, { f: 300, to: 900, v: .4 }); break;
    case 'hiss': noise(t, .35, { f: 3500, to: 900, v: .3 }); break;
    case 'touch': noise(t, .025, { f: 900, q: 2, v: .12 }); break;
    case 'solved': [0, 4, 7, 12].forEach((n, i) => tone(N(n + 12), t + i * .07, .3, { v: .2 })); break;
    case 'strike': tone(160, t, .5, { type: 'sawtooth', v: .3, to: 60 }); noise(t, .3, { f: 500, v: .4 }); break;
    case 'hum': (m.notes || []).forEach((n, i) => { tone(N(SCALE[Math.max(0, n)] ?? 24), t + i * .55, .5, { type: 'sine', v: .4, a: .04 }); tone(N((SCALE[Math.max(0, n)] ?? 24) + 12), t + i * .55, .4, { type: 'sine', v: .08, a: .04 }); }); break;
    case 'whistle': tone(1500, t, .5, { type: 'sine', v: .12, to: 2100 }); noise(t, .5, { f: 4000, v: .12 }); break;
    case 'event': [12, 19, 24].forEach((n, i) => tone(N(n), t + i * .09, .3, { type: 'square', v: .08 })); break;
    case 'boom': noise(t, 2.2, { f: 900, to: 40, type: 'lowpass', v: 1.1 }); tone(110, t, 1.4, { type: 'sine', v: .8, to: 28 }); break;
    case 'win': [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => tone(N(n + 7), t + i * .12, .45, { type: 'square', v: .09 })); break;
    case 'hazard':
      if (m.h === 'train') { noise(t, 9, { f: 160, q: .6, v: .9 }); for (let i = 0; i < 22; i++) noise(t + .5 + i * .36 + (i % 2) * -.1, .1, { f: 320, v: .7 }); tone(415, t, 1.4, { type: 'sawtooth', v: .1 }); tone(523, t, 1.4, { type: 'sawtooth', v: .1 }); }
      if (m.h === 'dark') { tone(500, t, .5, { type: 'square', v: .12, to: 50 }); noise(t, .1, { f: 3000, v: .4 }); }
      if (m.h === 'steam') noise(t, 2.5, { f: 2500, to: 5000, q: .5, v: .35 });
      if (m.h === 'pages') for (let i = 0; i < 6; i++) noise(t + i * .09, .1, { f: 2200, v: .25 }); break;
  }
}
// A small shuffling waltz in the office, which turns into a nervous walk while a suitcase is ticking.
const BASS = [[0, 7, 4], [-3, 4, 0], [5, 0, -3], [-5, 2, -1]], TUNE = [12, , 16, 19, , 16, 9, , 12, 16, , 14, 17, , 12, 9, 12, , 11, , 14, 7, , ,];
const WALK = [-12, -12, -9, -12, -7, -12, -6, -7];
function playMusic() {
  if (ac.state !== 'running') { next = ac.currentTime + .1; return; }
  if (next < ac.currentTime) next = ac.currentTime + .05;
  while (next < ac.currentTime + .2) {
    if (tense) {
      tone(N(WALK[step % 8]), next, .22, { v: .5, out: music }); if (step % 2) noise(next, .04, { f: 7000, v: .12, out: music });
      if (step % 16 === 6) tone(N(15), next, .5, { type: 'sine', v: .12, out: music }); if (step % 16 === 14) tone(N(14), next, .6, { type: 'sine', v: .12, out: music }); next += .24;
    } else {
      const b = Math.floor(step / 6) % 4, k = step % 6;
      if (k === 0) tone(N(BASS[b][0] - 12), next, .5, { v: .5, out: music }); if (k === 2 || k === 4) for (const n of BASS[b]) tone(N(n), next, .16, { v: .12, out: music });
      const n = TUNE[step % 24]; if (n !== undefined && Math.floor(step / 24) % 3) tone(N(n), next, .38, { type: 'sine', v: .3, out: music, a: .02 }); next += .19;
    }
    step++;
  }
}
// Voice: 8-bit mu-law at 16 kHz.
const enc = x => { const s = x < 0 ? 0 : 128, m = Math.min(1, Math.abs(x)); return s | Math.round(127 * Math.log1p(255 * m) / Math.log(256)); };
const DEC = new Float32Array(256).map((_, i) => ((i & 127 ? (256 ** ((i & 127) / 127) - 1) / 255 : 0) * (i & 128 ? 1 : -1)));
let stream, node, hang = 0;
export let micOn = false;
export async function startMic(onFrame, onLevel) {
  unlock();
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This page needs an https link or localhost before the browser allows a microphone.');
  stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  await ac.audioWorklet.addModule(new URL('./worklet.js', import.meta.url));
  node = new AudioWorkletNode(ac, 'mic', { numberOfOutputs: 0 });
  node.port.onmessage = ({ data }) => {
    let e = 0; for (const v of data) e += v * v; const lvl = Math.sqrt(e / data.length);
    if (lvl > .008) hang = 10; else if (hang > 0) hang--;
    onLevel(hang ? Math.min(1, lvl * 7) : 0);
    if (hang) { const b = new Uint8Array(data.length); for (let i = 0; i < b.length; i++) b[i] = enc(data[i]); onFrame(b); }
  };
  ac.createMediaStreamSource(stream).connect(node); micOn = true;
}
export function stopMic() { stream?.getTracks().forEach(t => t.stop()); node?.disconnect(); if (node) node.port.onmessage = null; node = stream = null; micOn = false; }
const heads = {};
export function playVoice(id, bytes) {
  if (!ac || ac.state !== 'running') return 0;
  const buf = ac.createBuffer(1, bytes.length, 16000), d = buf.getChannelData(0); let e = 0;
  for (let i = 0; i < d.length; i++) { d[i] = DEC[bytes[i]]; e += d[i] * d[i]; }
  const now = ac.currentTime; let at = heads[id] || 0;
  if (at < now + .01) at = now + .12; if (at > now + .7) return 0; // late frames are dropped, not queued
  const s = ac.createBufferSource(); s.buffer = buf; s.connect(voice); s.start(at); heads[id] = at + buf.duration;
  return Math.min(1, Math.sqrt(e / d.length) * 7);
}
