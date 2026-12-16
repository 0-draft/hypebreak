import { gsap } from "gsap";
import { Assets, Container, Graphics, type Renderer, Sprite, Text, type Texture } from "pixi.js";
import { type EraId, ERAS, era, eraPack } from "../game/era";
import { locale, T } from "../i18n";
import { Button } from "./overlays";
import { ART_URLS, C, dot, mono, reducedMotion } from "./theme";

const PACK = eraPack(locale());
const WORDS = PACK.rain;
const GLYPH = "!<>-_\\/[]{}—=+*^?#01アイウエオカキクケコｱｲｳｴｵ";
const BOOT_COLOR = { dim: C.g2, amber: C.amber, err: C.red } as const;

/** Text that decodes from random glyphs into its final string. */
export function scramble(t: Text, final: string, ms = 600): Promise<void> {
  if (reducedMotion) {
    t.text = final;
    return Promise.resolve();
  }
  const o = { p: 0 };
  return new Promise((res) => {
    gsap.to(o, {
      p: 1,
      duration: ms / 1000,
      ease: "none",
      onUpdate: () => {
        const n = Math.floor(final.length * o.p);
        let s = final.slice(0, n);
        for (let i = n; i < final.length; i++) s += final[i] === " " ? " " : GLYPH[Math.floor(Math.random() * GLYPH.length)];
        t.text = s;
      },
      onComplete: () => {
        t.text = final;
        res();
      },
    });
  });
}

/** Falling engineer-words, rendered as sprites from a cached glyph atlas (no per-frame text rasterising). */
class Rain extends Container {
  private glyphs = new Map<string, Texture>();
  private cols: { y: number; word: string; i: number; speed: number; trail: Sprite[] }[] = [];
  private acc = 0;
  private fs = 16;
  private h = 0;

  constructor(private renderer: Renderer) {
    super();
    const chars = new Set(WORDS.join(""));
    for (const ch of chars) {
      const t = new Text({ text: ch, style: mono(this.fs, 0xffffff) });
      this.glyphs.set(ch, this.renderer.generateTexture(t));
      t.destroy();
    }
  }
  resize(w: number, h: number): void {
    this.h = h;
    this.removeChildren().forEach((c) => c.destroy());
    this.cols = [];
    const n = Math.ceil(w / (this.fs + 2));
    for (let x = 0; x < n; x++) {
      const trail: Sprite[] = [];
      for (let k = 0; k < 12; k++) {
        const s = new Sprite();
        s.x = x * (this.fs + 2);
        s.tint = k === 0 ? 0xd8ffe3 : C.g;
        s.alpha = 1 - k / 12;
        this.addChild(s);
        trail.push(s);
      }
      this.cols.push({ y: -Math.random() * h, word: WORDS[Math.floor(Math.random() * WORDS.length)] as string, i: 0, speed: 1, trail });
    }
    this.step(true);
  }
  private step(still = false): void {
    for (const c of this.cols) {
      if (!still) {
        c.y += this.fs + 2;
        c.i++;
      }
      c.trail.forEach((s, k) => {
        const idx = c.i - k;
        const ch = c.word[((idx % c.word.length) + c.word.length) % c.word.length] as string;
        s.texture = this.glyphs.get(ch) as Texture;
        s.y = c.y - k * (this.fs + 2);
        s.visible = s.y > -this.fs && s.y < this.h;
      });
      if (c.y - 12 * (this.fs + 2) > this.h + Math.random() * 300) {
        c.y = -Math.random() * 200;
        c.word = WORDS[Math.floor(Math.random() * WORDS.length)] as string;
        c.i = 0;
      }
    }
  }
  tick(dtMs: number): void {
    if (reducedMotion) return;
    this.acc += dtMs;
    while (this.acc > 60) {
      this.acc -= 60;
      this.step();
    }
  }
}

export class TitleScene extends Container {
  private rain: Rain;
  private art: Sprite | null = null;
  private panel = new Graphics();
  private logo = new Text({ text: "HYPEBREAK", style: dot(64, C.g) });
  private sub = new Text({ text: `// ${PACK.label} · ${PACK.tag}`, style: dot(26, C.amber, { letterSpacing: 2 }) });
  private picker = new Container();
  private boot = new Container();
  private start: Button;
  private note = new Text({
    text: T().ui.note,
    style: mono(12, C.g2, { wordWrap: true, breakWords: true, lineHeight: 20 }),
  });

  private w = 0;
  private h = 0;
  /** tapped the logo (seven taps make you a developer) */
  onLogo: (() => void) | null = null;

  constructor(renderer: Renderer, onStart: () => void, onEra: (e: EraId) => void, onLang: () => void) {
    super();
    this.rain = new Rain(renderer);
    this.start = new Button(T().ui.start, onStart, 18);
    const u = T().ui;
    const eraLbl = new Text({ text: `${u.era}:`, style: mono(12, C.g2) });
    this.picker.addChild(eraLbl);
    let x = eraLbl.width + 8;
    for (const e of ERAS) {
      const b = new Button(e === era() ? `[${e}]` : ` ${e} `, () => onEra(e), 13, e === era() ? C.amber : C.g2);
      b.x = x;
      x += b.width + 4;
      this.picker.addChild(b);
    }
    const langLbl = new Text({ text: `${u.language}:`, style: mono(12, C.g2) });
    langLbl.x = x + 14;
    const lang = new Button(u.lang, onLang, 13, C.g2);
    lang.x = langLbl.x + langLbl.width + 8;
    this.picker.addChild(langLbl, lang);
    eraLbl.y = langLbl.y = 6;
    this.logo.eventMode = "static";
    this.logo.on("pointertap", () => this.onLogo?.());
    this.addChild(this.rain, this.panel, this.logo, this.sub, this.boot, this.picker, this.start, this.note);
    if (ART_URLS.title) {
      void Assets.load<Texture>(ART_URLS.title).then((tex) => {
        this.art = new Sprite(tex);
        this.art.alpha = 0;
        this.addChildAt(this.art, 1);
        this.layout(this.w, this.h);
        gsap.to(this.art, { alpha: 0.75, duration: 1.2 });
      });
    }
    void this.playBoot();
    if (!reducedMotion) gsap.to(this.start, { alpha: 0.35, duration: 0.55, repeat: -1, yoyo: true, ease: "steps(1)" });
  }

  private async playBoot(): Promise<void> {
    for (const [line, col] of PACK.boot) {
      const t = new Text({ text: "", style: mono(12.5, BOOT_COLOR[col], { wordWrap: true, breakWords: true, wordWrapWidth: this.textW, lineHeight: 18 }) });
      this.boot.addChild(t);
      this.stackBoot();
      await scramble(t, line, 260);
      this.stackBoot();
      if (this.w > 0) this.layout(this.w, this.h);
    }
  }
  private textW = 600;
  /** boot lines wrap on phones, so each sits under the real height of the one above */
  private stackBoot(): void {
    let y = 0;
    for (const t of this.boot.children as Text[]) {
      t.style.wordWrapWidth = this.textW;
      t.y = y;
      y += Math.max(20, t.height + 2);
    }
  }

  private scenic = false;
  /** the 3D street shot is behind the title: dim the rain and keep the panel to the right, clear of the window */
  setScenic(on: boolean): void {
    if (on === this.scenic) return;
    this.scenic = on;
    this.rain.alpha = on ? 0.22 : 1;
    if (this.w > 0) this.layout(this.w, this.h);
  }

  layout(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.rain.resize(w, h);
    const narrow = w < 820;
    const pw = Math.min(720, w - 32);
    let px = (w - pw) / 2;
    if (this.art) {
      // the art keeps its empty right side free for the title panel
      const k = Math.max(w / this.art.texture.width, h / this.art.texture.height);
      this.art.scale.set(k);
      this.art.position.set((w - this.art.texture.width * k) / 2, (h - this.art.texture.height * k) / 2);
      if (!narrow) px = Math.max(16, w - pw - 48);
    }
    if (this.scenic && !narrow) px = Math.max(16, w - pw - 48);
    this.textW = pw - 52;
    this.sub.style.wordWrap = true;
    this.sub.style.breakWords = true;
    this.sub.style.wordWrapWidth = this.textW;
    this.stackBoot();
    // measure the content first, then size the panel around it
    const bootH = Math.max(130, this.boot.height + 14);
    const est = 26 + 70 + 8 + 40 + 18 + bootH + 48 + 56 + 100;
    const py = Math.max(16, (h - Math.max(520, est)) / 2);
    this.logo.style.fontSize = Math.max(30, Math.min(64, pw / 10.5));
    this.logo.position.set(px + 26, py + 26);
    this.sub.style.fontSize = Math.round(this.logo.style.fontSize * 0.42);
    this.sub.position.set(px + 26, this.logo.y + this.logo.height + 8);
    this.boot.position.set(px + 26, this.sub.y + this.sub.height + 18);
    this.picker.position.set(px + 26, this.boot.y + bootH);
    this.picker.scale.set(Math.min(1, (pw - 52) / Math.max(1, this.picker.width / this.picker.scale.x)));
    this.start.position.set(px + 26, this.picker.y + 48);
    this.note.style.wordWrapWidth = pw - 52;
    this.note.position.set(px + 26, this.start.y + 56);
    const ph = Math.max(520, this.note.y + this.note.height + 26 - py);
    this.panel.clear().rect(px, py, pw, ph).fill({ color: C.bg, alpha: 0.9 }).stroke({ color: C.g3, width: 1 });
  }

  tick(dtMs: number): void {
    this.rain.tick(dtMs);
  }
}
