import type { Sfx } from "../game/game";

/** Tiny WebAudio synth. No sound files; the context is created on the first user gesture. */
export class Sound {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  on: boolean;

  constructor(on = true) {
    this.on = on;
  }

  unlock(): void {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      const n = Math.floor(this.ctx.sampleRate * 0.03);
      this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  /** the shared context, for the 3D chapters' own synth (null until the first gesture) */
  get context(): AudioContext | null {
    return this.ctx;
  }

  private tone(f: number, d = 0.08, type: OscillatorType = "square", v = 0.05, slide = 0, delay = 0): void {
    const c = this.ctx;
    if (!this.on || !c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    // 10ms attack avoids clicks
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + d + 0.02);
  }

  private key(): void {
    const c = this.ctx;
    if (!this.on || !c || !this.noise) return;
    const s = c.createBufferSource();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    f.type = "bandpass";
    f.frequency.value = 1800 + Math.random() * 1400;
    g.gain.value = 0.18 + Math.random() * 0.1;
    s.buffer = this.noise;
    s.playbackRate.value = 0.9 + Math.random() * 0.2;
    s.connect(f).connect(g).connect(c.destination);
    s.start();
  }

  play(s: Sfx): void {
    switch (s) {
      case "key":
        return this.key();
      case "ok":
        this.tone(660, 0.07);
        return this.tone(990, 0.12, "square", 0.05, 0, 0.07);
      case "err":
        return this.tone(140, 0.18, "sawtooth", 0.06, -60);
      case "win":
        return [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.14, "square", 0.05, 0, i * 0.09));
      case "lose":
        return [400, 300, 200, 110].forEach((f, i) => this.tone(f, 0.22, "sawtooth", 0.06, 0, i * 0.14));
      case "ping":
        this.tone(1320, 0.05, "sine", 0.06);
        return this.tone(1760, 0.08, "sine", 0.05, 0, 0.06);
      case "alarm":
        this.tone(880, 0.16, "square", 0.035);
        return this.tone(660, 0.16, "square", 0.035, 0, 0.17);
    }
  }
}
