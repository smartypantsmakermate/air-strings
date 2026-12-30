// Sends raw microphone samples, stamped with the audio clock, to the page.
class Tap extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; }
  process(inputs) {
    const x = inputs[0][0];
    if (x) { if (!this.n) this.t = currentTime; this.b.set(x, this.n); this.n += x.length; if (this.n >= 2048) { this.port.postMessage({t: this.t, d: this.b}); this.b = new Float32Array(2048); this.n = 0; } }
    return true;
  }
}
registerProcessor('tap', Tap);
