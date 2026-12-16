/**
 * Procedural sound for the 3D chapters, on the same AudioContext as the terminal's synth. No files: every effect is
 * noise and oscillators shaped with envelopes and filters, layered (transient + body + tail) and pitch-jittered ±5 %
 * so repeats don't sound copied. Loops (engine, room tone, drone, siren) return a handle to steer or stop them.
 */

export type Fx =
  | "shot"
  | "shotFar"
  | "smg"
  | "shotgun"
  | "glass"
  | "step"
  | "stepMetal"
  | "buzz"
  | "door"
  | "hit"
  | "kill"
  | "hurt"
  | "reload"
  | "empty"
  | "thud"
  | "ricochet"
  | "beep"
  | "stamp"
  | "crash"
  | "skid"
  | "clank"
  | "whoosh"
  | "applause"
  | "heart";

export interface Loop {
  set(param: number): void;
  stop(fadeS?: number): void;
}

const NOOP: Loop = { set() {}, stop() {} };

export class Audio3D {
  private noise: AudioBuffer | null = null;
  private brown: AudioBuffer | null = null;
  private out: GainNode | null = null;
  private live = new Map<Fx, number>();
  volume = 0.9;

  constructor(private get: () => AudioContext | null, private enabled: () => boolean) {}

  private ctx(): AudioContext | null {
    const c = this.get();
    if (!c || !this.enabled()) return null;
    if (!this.out) {
      this.out = c.createGain();
      // a gentle bus compressor keeps layered gunfire from clipping
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.out.connect(comp).connect(c.destination);
      const n = c.sampleRate * 2;
      this.noise = c.createBuffer(1, n, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.brown = c.createBuffer(1, n, c.sampleRate);
      const b = this.brown.getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        b[i] = last * 3.5;
      }
    }
    this.out.gain.value = this.volume;
    return c;
  }

  private env(c: AudioContext, t: number, peak: number, a: number, d: number): GainNode {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    return g;
  }

  private burst(c: AudioContext, t: number, opt: { type: BiquadFilterType; f: number; q?: number; v: number; a?: number; d: number; rate?: number; buf?: AudioBuffer | null; f2?: number }, pan = 0): void {
    const s = c.createBufferSource();
    s.buffer = opt.buf ?? this.noise;
    s.playbackRate.value = (opt.rate ?? 1) * (0.95 + Math.random() * 0.1);
    const f = c.createBiquadFilter();
    f.type = opt.type;
    f.frequency.setValueAtTime(opt.f, t);
    if (opt.f2) f.frequency.exponentialRampToValueAtTime(opt.f2, t + opt.d);
    f.Q.value = opt.q ?? 0.8;
    const g = this.env(c, t, opt.v, opt.a ?? 0.002, opt.d);
    const p = c.createStereoPanner();
    p.pan.value = pan;
    s.connect(f).connect(g).connect(p).connect(this.out as GainNode);
    s.start(t, Math.random() * 1.5);
    s.stop(t + (opt.a ?? 0.002) + opt.d + 0.05);
  }

  private osc(c: AudioContext, t: number, type: OscillatorType, f: number, f2: number, v: number, d: number, a = 0.004, pan = 0): void {
    const o = c.createOscillator();
    o.type = type;
    const j = 0.95 + Math.random() * 0.1;
    o.frequency.setValueAtTime(f * j, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2 * j), t + d);
    const g = this.env(c, t, v, a, d);
    const p = c.createStereoPanner();
    p.pan.value = pan;
    o.connect(g).connect(p).connect(this.out as GainNode);
    o.start(t);
    o.stop(t + a + d + 0.05);
  }

  /** `vol` 0..1 (distance), `pan` -1..1, `delay` seconds (a far shot's crack arrives before its boom) */
  play(fx: Fx, vol = 1, pan = 0, delay = 0): void {
    const c = this.ctx();
    if (!c || vol <= 0.01) return;
    // cap identical sounds at four voices per 60 ms
    const now = c.currentTime;
    const n = this.live.get(fx) ?? 0;
    if (n >= 4) return;
    this.live.set(fx, n + 1);
    setTimeout(() => this.live.set(fx, Math.max(0, (this.live.get(fx) ?? 1) - 1)), 60);
    const t = now + delay;
    const v = vol;
    switch (fx) {
      case "shot":
        this.burst(c, t, { type: "highpass", f: 2500, v: 0.9 * v, d: 0.03 }, pan);
        this.burst(c, t, { type: "lowpass", f: 1800, f2: 300, v: 0.9 * v, d: 0.22 }, pan);
        this.osc(c, t, "sine", 160, 45, 0.7 * v, 0.18, 0.002, pan);
        this.burst(c, t + 0.04, { type: "lowpass", f: 700, v: 0.18 * v, a: 0.02, d: 0.7, buf: this.brown }, pan);
        return;
      case "smg":
        this.burst(c, t, { type: "highpass", f: 3000, v: 0.6 * v, d: 0.02 }, pan);
        this.burst(c, t, { type: "bandpass", f: 1300, q: 0.7, v: 0.7 * v, d: 0.09 }, pan);
        this.osc(c, t, "sine", 190, 70, 0.4 * v, 0.08, 0.002, pan);
        return;
      case "shotgun":
        this.burst(c, t, { type: "highpass", f: 1800, v: 1 * v, d: 0.05 }, pan);
        this.burst(c, t, { type: "lowpass", f: 1200, f2: 150, v: 1 * v, d: 0.4 }, pan);
        this.osc(c, t, "sine", 120, 35, 0.9 * v, 0.3, 0.002, pan);
        this.burst(c, t + 0.05, { type: "lowpass", f: 500, v: 0.25 * v, a: 0.03, d: 1.1, buf: this.brown }, pan);
        return;
      case "shotFar":
        // supersonic crack first, the muzzle boom rolls in later and duller
        this.burst(c, t, { type: "highpass", f: 3500, v: 0.7 * v, d: 0.015 }, pan);
        this.burst(c, t + 0.35, { type: "lowpass", f: 420, f2: 120, v: 0.5 * v, a: 0.02, d: 1.4, buf: this.brown }, pan);
        return;
      case "glass":
        for (let i = 0; i < 14; i++) this.osc(c, t + Math.random() * 0.35, "triangle", 2500 + Math.random() * 4500, 2000 + Math.random() * 3000, 0.08 * v, 0.06 + Math.random() * 0.2, 0.001, pan + (Math.random() - 0.5) * 0.6);
        this.burst(c, t, { type: "highpass", f: 4000, v: 0.6 * v, d: 0.25 }, pan);
        this.burst(c, t + 0.2, { type: "bandpass", f: 6000, q: 2, v: 0.15 * v, d: 0.6 }, pan);
        return;
      case "step":
        this.burst(c, t, { type: "lowpass", f: 500 + Math.random() * 200, v: 0.22 * v, a: 0.004, d: 0.07 }, pan);
        this.burst(c, t + 0.01, { type: "bandpass", f: 2600, q: 1.5, v: 0.04 * v, d: 0.04 }, pan);
        return;
      case "stepMetal":
        this.burst(c, t, { type: "lowpass", f: 700, v: 0.2 * v, d: 0.06 }, pan);
        this.osc(c, t, "triangle", 420 + Math.random() * 120, 380, 0.05 * v, 0.18, 0.002, pan);
        return;
      case "buzz":
        for (let i = 0; i < 3; i++) this.osc(c, t + i * 0.11, "sawtooth", 150, 150, 0.06 * v, 0.08, 0.005, pan);
        return;
      case "door":
        this.burst(c, t, { type: "lowpass", f: 300, v: 0.5 * v, d: 0.25, buf: this.brown }, pan);
        this.osc(c, t, "triangle", 90, 60, 0.3 * v, 0.2, 0.004, pan);
        this.burst(c, t + 0.05, { type: "bandpass", f: 1800, q: 4, v: 0.06 * v, d: 0.1 }, pan);
        return;
      case "hit":
        this.osc(c, t, "square", 1800, 1600, 0.06 * v, 0.04, 0.001);
        return;
      case "kill":
        this.osc(c, t, "square", 1400, 2200, 0.08 * v, 0.07, 0.001);
        this.osc(c, t + 0.06, "square", 2200, 2200, 0.06 * v, 0.08, 0.001);
        return;
      case "hurt":
        this.burst(c, t, { type: "lowpass", f: 400, v: 0.6 * v, d: 0.25, buf: this.brown });
        this.osc(c, t, "sine", 90, 50, 0.5 * v, 0.2);
        return;
      case "reload":
        this.burst(c, t, { type: "bandpass", f: 2200, q: 3, v: 0.25 * v, d: 0.04 }, pan);
        this.burst(c, t + 0.35, { type: "bandpass", f: 1500, q: 3, v: 0.3 * v, d: 0.05 }, pan);
        this.burst(c, t + 0.6, { type: "bandpass", f: 2800, q: 4, v: 0.3 * v, d: 0.04 }, pan);
        return;
      case "empty":
        this.burst(c, t, { type: "bandpass", f: 3200, q: 5, v: 0.2 * v, d: 0.03 }, pan);
        return;
      case "thud":
        this.burst(c, t, { type: "lowpass", f: 220, v: 0.8 * v, d: 0.35, buf: this.brown }, pan);
        this.osc(c, t, "sine", 70, 40, 0.6 * v, 0.3);
        return;
      case "ricochet":
        this.osc(c, t, "sine", 3200, 900, 0.07 * v, 0.35, 0.002, pan);
        this.burst(c, t, { type: "highpass", f: 3000, v: 0.2 * v, d: 0.05 }, pan);
        return;
      case "beep":
        this.osc(c, t, "square", 980, 980, 0.04 * v, 0.07);
        return;
      case "stamp":
        this.burst(c, t, { type: "lowpass", f: 900, v: 0.7 * v, d: 0.12 }, pan);
        this.osc(c, t, "sine", 140, 60, 0.4 * v, 0.12);
        return;
      case "crash":
        this.burst(c, t, { type: "lowpass", f: 1500, f2: 200, v: 1 * v, d: 0.6 }, pan);
        this.burst(c, t, { type: "lowpass", f: 300, v: 0.7 * v, d: 0.8, buf: this.brown }, pan);
        for (let i = 0; i < 6; i++) this.osc(c, t + Math.random() * 0.3, "triangle", 500 + Math.random() * 1500, 300, 0.06 * v, 0.2, 0.002, pan);
        return;
      case "skid":
        this.burst(c, t, { type: "bandpass", f: 1100, q: 6, v: 0.18 * v, a: 0.05, d: 0.5 }, pan);
        return;
      case "clank":
        this.osc(c, t, "triangle", 300, 260, 0.3 * v, 0.5, 0.002, pan);
        this.osc(c, t, "triangle", 763, 700, 0.15 * v, 0.4, 0.002, pan);
        this.burst(c, t, { type: "bandpass", f: 2000, q: 2, v: 0.3 * v, d: 0.05 }, pan);
        return;
      case "whoosh":
        this.burst(c, t, { type: "bandpass", f: 400, f2: 1600, q: 1.2, v: 0.25 * v, a: 0.12, d: 0.35 }, pan);
        return;
      case "applause":
        for (let i = 0; i < 60; i++) this.burst(c, t + Math.random() * 2.5, { type: "bandpass", f: 1200 + Math.random() * 1600, q: 1.4, v: 0.05 * v, d: 0.03 }, (Math.random() - 0.5) * 1.6);
        return;
      case "heart":
        this.osc(c, t, "sine", 62, 45, 0.5 * v, 0.12);
        this.osc(c, t + 0.22, "sine", 55, 40, 0.35 * v, 0.14);
        return;
    }
  }

  /** a car engine: sawtooth pair through a lowpass, both opening with rpm (0..1) */
  engine(): Loop {
    const c = this.ctx();
    if (!c) return NOOP;
    const a = c.createOscillator();
    const b = c.createOscillator();
    a.type = b.type = "sawtooth";
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 3;
    const g = c.createGain();
    g.gain.value = 0;
    a.connect(f);
    b.connect(f);
    f.connect(g).connect(this.out as GainNode);
    a.start();
    b.start();
    g.gain.linearRampToValueAtTime(0.09, c.currentTime + 0.6);
    return {
      set: (rpm: number) => {
        const t = c.currentTime;
        const hz = 38 + rpm * 120;
        a.frequency.setTargetAtTime(hz, t, 0.05);
        b.frequency.setTargetAtTime(hz * 1.503, t, 0.05);
        f.frequency.setTargetAtTime(260 + rpm * 1500, t, 0.05);
      },
      stop: (s = 0.4) => {
        g.gain.setTargetAtTime(0, c.currentTime, s / 3);
        a.stop(c.currentTime + s + 0.1);
        b.stop(c.currentTime + s + 0.1);
      },
    };
  }

  /** filtered brown noise: room tone, AC hum, city wash, rain (param = lowpass 0..1) */
  bed(level = 0.12, colour = 0.3): Loop {
    const c = this.ctx();
    if (!c || !this.brown) return NOOP;
    const s = c.createBufferSource();
    s.buffer = this.brown;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 150 + colour * 3000;
    const g = c.createGain();
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.out as GainNode);
    s.start();
    g.gain.setTargetAtTime(level, c.currentTime, 0.4);
    return {
      set: (x: number) => f.frequency.setTargetAtTime(150 + x * 3000, c.currentTime, 0.2),
      stop: (sec = 0.6) => {
        g.gain.setTargetAtTime(0, c.currentTime, sec / 3);
        s.stop(c.currentTime + sec + 0.2);
      },
    };
  }

  /** a two-tone siren or alarm; param = volume 0..1 */
  siren(lo = 650, hi = 900, period = 1.4): Loop {
    const c = this.ctx();
    if (!c) return NOOP;
    const o = c.createOscillator();
    o.type = "square";
    const lfo = c.createOscillator();
    lfo.type = "square";
    lfo.frequency.value = 1 / period;
    const depth = c.createGain();
    depth.gain.value = (hi - lo) / 2;
    o.frequency.value = (hi + lo) / 2;
    lfo.connect(depth).connect(o.frequency);
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 1800;
    const g = c.createGain();
    g.gain.value = 0;
    o.connect(f).connect(g).connect(this.out as GainNode);
    o.start();
    lfo.start();
    return {
      set: (v: number) => g.gain.setTargetAtTime(0.05 * v, c.currentTime, 0.2),
      stop: (s = 0.5) => {
        g.gain.setTargetAtTime(0, c.currentTime, s / 3);
        o.stop(c.currentTime + s + 0.1);
        lfo.stop(c.currentTime + s + 0.1);
      },
    };
  }
}
