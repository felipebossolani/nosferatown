// Code-generated sound, off until asked for: stone, bell, liquid.
export class Sound {
  constructor() { this.on = false; this.lastStone = 0; }

  async toggle() {
    this.on = !this.on;
    if (this.on && !this.audio) {
      this.audio = new AudioContext();
      this.out = this.audio.createGain();
      this.out.gain.value = 0.5;
      this.out.connect(this.audio.destination);
      const n = this.audio.sampleRate * 2;
      this.noise = this.audio.createBuffer(1, n, this.audio.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.audio) await (this.on ? this.audio.resume() : this.audio.suspend());
    if (!this.on) this.stopFlow();
    return this.on;
  }

  hiss(type, freq, q, gain, length, at = 0) {
    const { audio } = this;
    const t = audio.currentTime + at;
    const src = audio.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = audio.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = audio.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(f).connect(g).connect(this.out);
    src.start(t, Math.random());
    src.stop(t + length + 0.05);
  }

  tone(freq, gain, length, type = 'sine', bend = 1) {
    const { audio } = this;
    const t = audio.currentTime;
    const o = audio.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (bend !== 1) o.frequency.exponentialRampToValueAtTime(freq * bend, t + length);
    const g = audio.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  stone() {
    if (!this.on) return;
    const now = this.audio.currentTime;
    if (now - this.lastStone < 0.045) return;
    this.lastStone = now;
    this.tone(120 + Math.random() * 70, 0.2, 0.09, 'triangle', 0.55);
    this.hiss('bandpass', 900 + Math.random() * 900, 1.4, 0.16, 0.05);
  }

  bell() {
    if (!this.on) return;
    // Partials of a church bell: hum, prime, minor third, fifth, octave and above.
    for (const [ratio, gain, length] of [[0.5, 0.22, 5], [1, 0.26, 4], [1.19, 0.16, 3], [1.5, 0.1, 2.4], [2, 0.14, 2], [2.67, 0.06, 1.2], [4.1, 0.03, 0.7]]) {
      this.tone(196 * ratio, gain, length);
    }
  }

  startFlow() {
    if (!this.on || this.flow) return;
    const { audio } = this;
    const src = audio.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = audio.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 420;
    f.Q.value = 0.8;
    const wobble = audio.createOscillator();
    wobble.frequency.value = 2.3;
    const depth = audio.createGain();
    depth.gain.value = 170;
    wobble.connect(depth).connect(f.frequency);
    const g = audio.createGain();
    g.gain.setValueAtTime(0.0001, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.13, audio.currentTime + 0.6);
    src.connect(f).connect(g).connect(this.out);
    src.start();
    wobble.start();
    const drops = setInterval(() => this.tone(260 + Math.random() * 420, 0.05, 0.11, 'sine', 1.7), 130);
    this.flow = { src, wobble, g, drops };
  }

  stopFlow() {
    if (!this.flow) return;
    const { src, wobble, g, drops } = this.flow;
    this.flow = null;
    clearInterval(drops);
    const t = this.audio.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    src.stop(t + 1);
    wobble.stop(t + 1);
  }
}
