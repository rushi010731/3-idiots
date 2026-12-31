// Turns the microphone into small 16 kHz frames for the voice relay.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.out = new Float32Array(640); this.n = 0; this.pos = 0; this.sum = 0; this.k = 0; }
  process([input]) {
    const x = input[0]; if (!x) return true;
    const step = sampleRate / 16000;
    for (let i = 0; i < x.length; i++) {
      this.sum += x[i]; this.k++; this.pos++;
      if (this.pos >= step) {
        this.pos -= step; this.out[this.n++] = this.sum / this.k; this.sum = 0; this.k = 0;
        if (this.n === 640) { this.port.postMessage(this.out.slice()); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
