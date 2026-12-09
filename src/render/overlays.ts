import { gsap } from "gsap";
import { Assets, Container, Graphics, Sprite, Text, type Texture } from "pixi.js";
import type { ModalAction } from "../game/game";
import { T } from "../i18n";
import type { Qte, Toast } from "../game/types";

import { ART_URLS, C, dot, mono, reducedMotion } from "./theme";

const CEO_ASCII = String.raw`      _______
     /       \
    |  o   o  |
    |    ^    |
    |  \___/  |
     \_______/
   ___|     |___
  /    C E O    ${"\\"}`;

/** stop every tween on a display object and its descendants before destroying it */
export function killDeep(c: Container): void {
  gsap.killTweensOf([c, c.position, c.scale]);
  for (const ch of c.children) killDeep(ch);
}

async function art(key: string): Promise<Texture | null> {
  const url = ART_URLS[key];
  if (!url) return null;
  try {
    return await Assets.load<Texture>(url);
  } catch {
    return null;
  }
}

/** Clickable bordered text button. */
export class Button extends Container {
  private bg = new Graphics();
  readonly txt: Text;
  constructor(text: string, onTap: () => void, size = 13, color: number = C.g) {
    super();
    this.txt = new Text({ text, style: mono(size, color) });
    this.txt.position.set(10, 5);
    this.addChild(this.bg, this.txt);
    this.eventMode = "static";
    this.cursor = "pointer";
    this.draw(false, color);
    this.on("pointerover", () => this.draw(true, color));
    this.on("pointerout", () => this.draw(false, color));
    this.on("pointertap", onTap);
  }
  private draw(hover: boolean, color: number): void {
    const w = this.txt.width + 20;
    const h = this.txt.height + 10;
    this.bg.clear().rect(0, 0, w, h).fill({ color, alpha: hover ? 0.18 : 0 }).stroke({ color, width: 1, alpha: hover ? 1 : 0.5 });
  }
}

/* ------------------------------------------------------------------ */
export class Toasts extends Container {
  private items = new Map<number, Container>();
  constructor(private onTap: (id: number) => void) {
    super();
  }

  add(id: number, t: Toast, lifeMs: number, width: number): void {
    const c = new Container();
    const w = Math.min(300, width);
    const bg = new Graphics().rect(0, 0, w, 74).fill({ color: 0x0a0e0b, alpha: 0.95 }).stroke({ color: C.amber, width: 1 });
    const icon = new Container();
    icon.position.set(10, 10);
    icon.addChild(new Graphics().rect(0, 0, 42, 42).stroke({ color: C.amber, width: 1 }));
    const fallback = new Text({ text: t.who.replace(/^\[[^\]]*\]\s*/, "").slice(0, 1), style: dot(20, C.amber) });
    fallback.position.set(11, 7);
    icon.addChild(fallback);
    if (t.icon) {
      void art(t.icon).then((tex) => {
        if (!tex || c.destroyed) return;
        const s = new Sprite(tex);
        const k = 42 / Math.max(tex.width, tex.height);
        s.scale.set(k);
        s.position.set((42 - tex.width * k) / 2, 0);
        const m = new Graphics().rect(0, 0, 42, 42).fill(0xffffff);
        icon.addChild(m, s);
        s.mask = m;
        fallback.visible = false;
      });
    }
    const who = new Text({ text: t.who, style: mono(10, C.amber) });
    who.alpha = 0.8;
    who.position.set(62, 9);
    const msg = new Text({ text: t.msg, style: mono(13, C.amber, { wordWrap: true, breakWords: true, wordWrapWidth: w - 72 }) });
    msg.position.set(62, 24);
    const life = new Graphics().rect(0, 0, w - 72, 2).fill(C.amber);
    life.position.set(62, 64);
    c.addChild(bg, icon, who, msg, life);
    c.eventMode = "static";
    c.cursor = "pointer";
    c.on("pointertap", () => this.onTap(id));
    this.addChild(c);
    this.items.set(id, c);
    gsap.to(life.scale, { x: 0, duration: lifeMs / 1000, ease: "none" });
    gsap.from(c, { x: w + 40, alpha: 0, duration: reducedMotion ? 0 : 0.35, ease: "back.out(1.6)" });
    this.stack();
  }

  close(id: number, ignored: boolean): void {
    const c = this.items.get(id);
    if (!c) return;
    this.items.delete(id);
    c.eventMode = "none";
    const done = () => {
      killDeep(c);
      c.destroy({ children: true });
      this.stack();
    };
    if (reducedMotion) return done();
    gsap
      .timeline({ onComplete: done })
      .to(c, { x: ignored ? -10 : 0, alpha: 0.6, duration: 0.08 })
      .to(c.scale, { y: 0.1, duration: 0.12 }, ">")
      .to(c, { x: 340, alpha: 0, duration: 0.15 }, ">");
  }

  private stack(): void {
    let y = 0;
    for (const c of this.items.values()) {
      gsap.to(c, { y, duration: 0.2 });
      y += 82;
    }
  }
}

/* ------------------------------------------------------------------ */
export class Stamp extends Container {
  private txt = new Text({ text: "", style: dot(84, C.g) });
  private frame = new Graphics();
  constructor() {
    super();
    this.txt.anchor.set(0.5);
    this.addChild(this.frame, this.txt);
    this.visible = false;
  }
  show(text: string, ok: boolean, cx: number, cy: number, scale: number): void {
    const col = ok ? C.g : C.red;
    this.txt.text = text;
    this.txt.style.fill = col;
    this.txt.style.fontSize = Math.round(84 * scale);
    const w = this.txt.width + 40;
    const h = this.txt.height + 16;
    this.frame.clear().rect(-w / 2, -h / 2, w, h).stroke({ color: col, width: 5 });
    this.position.set(cx, cy);
    this.visible = true;
    gsap.killTweensOf(this);
    gsap.killTweensOf(this.scale);
    this.rotation = -0.1;
    gsap
      .timeline({ onComplete: () => (this.visible = false) })
      .fromTo(this.scale, { x: 3, y: 3 }, { x: 1, y: 1, duration: reducedMotion ? 0 : 0.45, ease: "back.out(2.2)" })
      .fromTo(this, { alpha: 0 }, { alpha: 1, duration: 0.2 }, 0)
      .to(this, { alpha: 0, duration: 0.3 }, 1.3);
  }
}

/* ------------------------------------------------------------------ */
export class QteBox extends Container {
  private bg = new Graphics();
  private q = new Text({ text: "", style: mono(14, C.amber) });
  private want = new Text({ text: "", style: dot(28, C.g) });
  private bar = new Graphics();
  private start = 0;
  private ms = 1;
  private w = 400;
  constructor() {
    super();
    this.addChild(this.bg, this.q, this.want, this.bar);
    this.visible = false;
  }
  show(q: Qte | null, w: number): void {
    this.w = w;
    if (!q) {
      this.visible = false;
      return;
    }
    this.visible = true;
    this.q.text = q.question;
    this.want.text = `> ${q.want}`;
    this.q.position.set(14, 10);
    this.want.position.set(14, 34);
    this.bg.clear().rect(0, 0, w, 96).fill({ color: 0x0a0c06, alpha: 0.96 }).stroke({ color: C.amber, width: 2 });
    this.start = performance.now();
    this.ms = q.ms;
    if (!reducedMotion) gsap.fromTo(this, { alpha: 0 }, { alpha: 1, duration: 0.15, repeat: 1, yoyo: false });
  }
  tick(): void {
    if (!this.visible) return;
    const p = Math.max(0, 1 - (performance.now() - this.start) / this.ms);
    this.bar.clear().rect(14, 80, (this.w - 28) * p, 4).fill(p < 0.3 ? C.red : C.amber);
  }
}

/* ------------------------------------------------------------------ */
export class BossBox extends Container {
  private frame = new Graphics();
  private face = new Container();
  private eye = new Text({ text: "…", style: dot(14, C.g) });
  private busy = new Graphics();
  private busyLbl = new Text({ text: T().ui.busy, style: mono(11, C.g2) });
  private size = 200;
  private ready = false;
  constructor() {
    super();
    this.addChild(this.frame, this.face, this.eye, this.busyLbl, this.busy);
    this.visible = false;
  }
  private async build(): Promise<void> {
    if (this.ready) return;
    this.ready = true;
    const tex = await art("boss");
    if (tex) {
      const s = new Sprite(tex);
      s.label = "img";
      this.face.addChild(s);
    } else {
      const t = new Text({ text: CEO_ASCII, style: mono(10, C.g2, { lineHeight: 11 }) });
      t.label = "ascii";
      this.face.addChild(t);
    }
    this.layout(this.size);
  }
  layout(size: number): void {
    this.size = size;
    const img = this.face.children[0];
    if (img) {
      const k = (size - 16) / Math.max(img.width / img.scale.x, 1);
      img.scale.set(Math.min(k, 1.6));
      img.position.set((size - img.width) / 2, 8);
    }
    const fh = Math.max(img ? img.height + 16 : 120, 100);
    this.frame.clear().rect(0, 0, size, fh).fill({ color: C.bg, alpha: 0.88 }).stroke({ color: C.g3, width: 1 });
    this.eye.position.set(0, fh + 4);
    this.busyLbl.position.set(0, fh + 24);
    this.busy.position.set(44, fh + 28);
  }
  set(v: { visible: boolean; looking: boolean; busy: number }): void {
    if (v.visible && !this.visible) void this.build();
    this.visible = v.visible;
    if (!v.visible) return;
    this.eye.text = v.looking ? T().ui.stare : "…";
    this.eye.style.fill = v.looking ? C.red : C.g;
    this.frame.tint = v.looking ? C.red : 0xffffff;
    const target = v.looking ? 1.06 : 1;
    if (this.scale.x !== target) gsap.to(this.scale, { x: target, y: target, duration: 0.15 });
    const n = Math.round(v.busy / 5);
    const g = this.busy.clear();
    const sw = (this.size - 44) / 20;
    for (let i = 0; i < 20; i++) g.rect(i * sw, 0, sw - 2, 8).fill(i < n ? (v.busy < 40 ? C.amber : C.g) : C.g4);
  }
}

/* ------------------------------------------------------------------ */
export class Modal extends Container {
  private dim = new Graphics();
  private box = new Graphics();
  private title = new Text({ text: "", style: dot(28, C.g) });
  private body = new Text({ text: "", style: mono(14, C.g, { wordWrap: true, breakWords: true, lineHeight: 22 }) });
  private acts = new Container();
  actions: ModalAction[] = [];
  constructor(private onAction: (id: string) => void) {
    super();
    this.addChild(this.dim, this.box, this.title, this.body, this.acts);
    this.visible = false;
    this.eventMode = "static";
  }
  show(m: { title: string; body: string; actions: ModalAction[] } | null, W: number, H: number): void {
    this.actions = m?.actions ?? [];
    if (!m) {
      this.visible = false;
      return;
    }
    this.visible = true;
    const w = Math.min(640, W - 32);
    this.body.style.wordWrapWidth = w - 44;
    this.title.text = m.title;
    this.body.text = m.body;
    this.acts.removeChildren().forEach((c) => {
      killDeep(c);
      c.destroy({ children: true });
    });
    let x = 0;
    for (const a of m.actions) {
      const b = new Button(a.label, () => this.onAction(a.id), 14);
      b.x = x;
      x += b.width + 10;
      this.acts.addChild(b);
    }
    const h = 22 + this.title.height + 10 + this.body.height + 22 + 40 + 22;
    const x0 = (W - w) / 2;
    const y0 = Math.max(16, (H - h) / 2);
    this.dim.clear().rect(0, 0, W, H).fill({ color: 0x020403, alpha: 0.85 });
    this.box.clear().rect(x0, y0, w, h).fill(C.bg).stroke({ color: C.g2, width: 1 });
    this.title.position.set(x0 + 22, y0 + 22);
    this.body.position.set(x0 + 22, this.title.y + this.title.height + 10);
    this.acts.position.set(x0 + 22, this.body.y + this.body.height + 22);
    if (!reducedMotion) gsap.fromTo([this.box, this.title, this.body, this.acts], { alpha: 0 }, { alpha: 1, duration: 0.25, stagger: 0.05 });
  }
}
