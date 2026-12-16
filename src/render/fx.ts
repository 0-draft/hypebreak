import { gsap } from "gsap";
import { AdvancedBloomFilter, CRTFilter, GlitchFilter, RGBSplitFilter } from "pixi-filters";
import type { Container } from "pixi.js";
import { reducedMotion } from "./theme";

/**
 * Whole-screen GPU post-processing: phosphor bloom → RGB split → CRT (scanlines, curvature, noise, vignette),
 * plus a glitch filter that is only enabled for short bursts.
 */
/** `?capture` turns off per-frame noise so recorded GIFs compress (scripts/hero.sh) */
const CAPTURE = typeof location !== "undefined" && new URLSearchParams(location.search).has("capture");

export class PostFx {
  readonly crt = new CRTFilter({
    curvature: 2.2,
    lineWidth: 1.4,
    lineContrast: 0.28,
    noise: 0.12,
    noiseSize: 1.2,
    vignetting: 0.32,
    vignettingAlpha: 0.85,
    vignettingBlur: 0.35,
  });
  readonly split = new RGBSplitFilter({ red: [-1, 0], green: [0, 0], blue: [1, 0] });
  readonly bloom = new AdvancedBloomFilter({ threshold: 0.5, bloomScale: 0.6, brightness: 1.0, blur: 5, quality: 5 });
  readonly glitch = new GlitchFilter({ slices: 12, offset: 40, direction: 0, fillMode: 2, average: false, red: [3, 0], blue: [-3, 0] });
  private t = 0;
  private alarm = 0;

  constructor(private root: Container) {
    this.glitch.enabled = false;
    root.filters = [this.glitch, this.bloom, this.split, this.crt];
  }

  update(dtMs: number, heat: number): void {
    this.t += dtMs / 1000;
    if (!reducedMotion && !CAPTURE) {
      this.crt.time = this.t * 6;
      this.crt.seed = Math.random();
    }
    // the hotter it gets, the more the image tears apart
    const target = heat >= 85 ? 1 : heat >= 60 ? 0.4 : 0;
    this.alarm += (target - this.alarm) * Math.min(1, dtMs / 300);
    const s = 1 + this.alarm * 2.5 + (reducedMotion ? 0 : Math.sin(this.t * 9) * this.alarm);
    this.split.red = { x: -s, y: 0 };
    this.split.blue = { x: s, y: 0 };
    this.crt.noise = CAPTURE ? 0 : 0.12 + this.alarm * 0.1;
    if (!reducedMotion && this.alarm > 0.6 && Math.random() < 0.015) this.burst(0.12);
  }

  /** drawn onto the 3D monitors: the room's own post-processing and the screen shader do bloom, split and scanlines */
  setDiegetic(on: boolean): void {
    this.root.filters = on ? [this.glitch] : [this.glitch, this.bloom, this.split, this.crt];
  }

  /** the CRT vignette is sized for landscape; on tall phone screens it swallows most of the text */
  resize(w: number, h: number): void {
    const portrait = h > w;
    this.crt.vignetting = portrait ? 0 : 0.32;
    this.crt.curvature = portrait ? 0 : 2.2;
    this.crt.lineContrast = portrait ? 0 : 0.28;
  }

  burst(seconds = 0.35): void {
    if (reducedMotion) return;
    const g = this.glitch;
    g.enabled = true;
    const tl = gsap.timeline({ onComplete: () => (g.enabled = false) });
    for (let i = 0; i < 4; i++) {
      tl.call(() => {
        g.seed = Math.random();
        g.offset = 20 + Math.random() * 60;
        g.refresh();
      });
      tl.to({}, { duration: seconds / 4 });
    }
  }

  shake(power: number): void {
    if (reducedMotion) return;
    const r = this.root;
    gsap.killTweensOf(r.position);
    const amp = 4 + power * 10;
    gsap
      .timeline()
      .to(r.position, { x: -amp, y: amp / 2, duration: 0.04 })
      .to(r.position, { x: amp * 0.8, y: -amp / 2, duration: 0.05 })
      .to(r.position, { x: -amp / 2, y: -amp / 3, duration: 0.05 })
      .to(r.position, { x: 0, y: 0, duration: 0.08, ease: "power2.out" });
  }
}
