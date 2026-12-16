import { Effect } from "postprocessing";
import { Color, Uniform, Vector3 } from "three";

/** A chapter's colour grade: shadows/highlights tint, saturation, and an optional posterize + 4×4 Bayer dither. */
export interface Grade {
  shadows: number;
  highlights: number;
  saturation: number;
  /** 0 = off; otherwise levels per channel (16–32 reads as "low-colour" without banding mush) */
  posterize: number;
  /** lift applied before tint, 0..0.1 */
  lift: number;
}

export const GRADES = {
  room: { shadows: 0x1a1020, highlights: 0xffe2b8, saturation: 1.0, posterize: 0, lift: 0 },
  sniper: { shadows: 0x240608, highlights: 0xffd2b0, saturation: 1.05, posterize: 0, lift: 0 },
  stairs: { shadows: 0x06140c, highlights: 0xdaf5dc, saturation: 0.85, posterize: 28, lift: 0.01 },
  drive: { shadows: 0x041218, highlights: 0xffd9a0, saturation: 1.05, posterize: 0, lift: 0 },
  tower: { shadows: 0x0a0e18, highlights: 0xeef4ff, saturation: 0.8, posterize: 28, lift: 0.01 },
  allhands: { shadows: 0x100818, highlights: 0xfff0e0, saturation: 1.1, posterize: 0, lift: 0 },
  interview: { shadows: 0x0c140a, highlights: 0xf0ffd8, saturation: 0.7, posterize: 24, lift: 0.02 },
  prison: { shadows: 0x0a1018, highlights: 0xdde8f5, saturation: 0.65, posterize: 24, lift: 0.015 },
  warzone: { shadows: 0x18060a, highlights: 0xfff0dc, saturation: 1.3, posterize: 0, lift: 0 },
} satisfies Record<string, Grade>;
export type GradeId = keyof typeof GRADES;

const frag = /* glsl */ `
uniform vec3 uShadows;
uniform vec3 uHigh;
uniform float uSat;
uniform float uLevels;
uniform float uLift;
uniform float uMix;

float bayer4(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return m[i] / 16.0 - 0.5;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 g = mix(vec3(l), c, uSat);
  // split tone: shadows lean toward one hue and highlights toward another, at equal brightness
  vec3 lw = vec3(0.2126, 0.7152, 0.0722);
  vec3 sh = uShadows / max(dot(uShadows, lw), 1e-3);
  vec3 hi = uHigh / max(dot(uHigh, lw), 1e-3);
  vec3 tint = mix(vec3(1.0), mix(sh, hi, smoothstep(0.0, 0.6, l)), 0.28);
  g = g * tint + uLift;
  if (uLevels > 1.5) {
    g += bayer4(gl_FragCoord.xy) / uLevels;
    g = floor(g * uLevels + 0.5) / uLevels;
  }
  outputColor = vec4(mix(c, clamp(g, 0.0, 1.0), uMix), inputColor.a);
}
`;

export class GradeEffect extends Effect {
  private from: Grade = GRADES.room;
  private to: Grade = GRADES.room;
  private k = 1;
  private dur = 1;
  /** accessibility: no dither even where the chapter asks for it */
  noDither = false;

  constructor() {
    super("GradeEffect", frag, {
      uniforms: new Map<string, Uniform>([
        ["uShadows", new Uniform(new Vector3(0.25, 0.25, 0.25))],
        ["uHigh", new Uniform(new Vector3(1, 1, 1))],
        ["uSat", new Uniform(1)],
        ["uLevels", new Uniform(0)],
        ["uLift", new Uniform(0)],
        ["uMix", new Uniform(0)],
      ]),
    });
  }

  set(id: GradeId, seconds = 1.2): void {
    this.from = this.current();
    this.to = GRADES[id];
    this.k = seconds <= 0 ? 1 : 0;
    this.dur = Math.max(seconds, 1e-3);
    this.apply();
  }

  private current(): Grade {
    const k = this.k;
    const a = this.from;
    const b = this.to;
    const c = (x: number, y: number) => new Color(x).lerp(new Color(y), k).getHex();
    return { shadows: c(a.shadows, b.shadows), highlights: c(a.highlights, b.highlights), saturation: a.saturation + (b.saturation - a.saturation) * k, posterize: k < 0.5 ? a.posterize : b.posterize, lift: a.lift + (b.lift - a.lift) * k };
  }

  private apply(): void {
    const g = this.current();
    const u = this.uniforms;
    const sh = new Color(g.shadows);
    const hi = new Color(g.highlights);
    (u.get("uShadows")!.value as Vector3).set(sh.r, sh.g, sh.b);
    (u.get("uHigh")!.value as Vector3).set(hi.r, hi.g, hi.b);
    u.get("uSat")!.value = g.saturation;
    u.get("uLevels")!.value = this.noDither ? 0 : g.posterize;
    u.get("uLift")!.value = g.lift;
    // the room keeps its look untouched: the grade only exists once the chapters start
    u.get("uMix")!.value = this.to === GRADES.room && this.k >= 1 ? 0 : 1;
  }

  tick(dt: number): void {
    if (this.k >= 1) return;
    this.k = Math.min(1, this.k + dt / this.dur);
    this.apply();
  }
}
