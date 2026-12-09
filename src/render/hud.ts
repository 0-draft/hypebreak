import { T } from "../i18n";
import { gsap } from "gsap";
import { Container, Graphics, Text } from "pixi.js";
import type { NetDef } from "../game/types";
import { C, dot, mono, reducedMotion } from "./theme";

function label(t: string): Text {
  return new Text({ text: t, style: mono(10, C.g2, { letterSpacing: 3 }) });
}

/** Animated network map: nodes, dashed links, ambient packets, a big packet per ssh hop. */
export class NetView extends Container {
  private g = new Graphics();
  private labels = new Container();
  private net: NetDef = { nodes: [], edges: [] };
  private cur = "";
  private packets: { from: string; to: string; t: number; big: boolean }[] = [];
  private w = 260;
  private h = 160;
  private time = 0;
  heat = 0;

  constructor() {
    super();
    this.addChild(this.g, this.labels);
  }

  load(net: NetDef, current: string): void {
    this.net = net;
    this.cur = current;
    this.packets = [];
    this.labels.removeChildren().forEach((c) => c.destroy());
    for (const n of net.nodes) {
      const t = new Text({ text: n.id, style: mono(10, C.g) });
      t.anchor.set(0.5, 0);
      t.label = n.id;
      this.labels.addChild(t);
    }
    this.place();
  }
  hop(from: string, to: string): void {
    this.packets.push({ from, to, t: 0, big: true });
    this.cur = to;
  }
  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.place();
  }
  private pos(id: string): [number, number] {
    const n = this.net.nodes.find((x) => x.id === id);
    return n ? [12 + n.x * (this.w - 24), 10 + n.y * (this.h - 34)] : [0, 0];
  }
  private place(): void {
    for (const t of this.labels.children as Text[]) {
      const [x, y] = this.pos(t.label);
      t.position.set(x, y + 11);
    }
  }
  tick(dtMs: number): void {
    const dt = dtMs / 1000;
    this.time += dt;
    const col = this.heat >= 85 ? C.red : this.heat >= 60 ? C.amber : C.g;
    const g = this.g.clear();
    g.rect(0, 0, this.w, this.h).stroke({ color: C.g4, width: 1 });
    for (const [a, b] of this.net.edges) {
      const [x1, y1] = this.pos(a);
      const [x2, y2] = this.pos(b);
      // dashed line
      const len = Math.hypot(x2 - x1, y2 - y1);
      for (let d = 0; d < len; d += 7) {
        const s = d / len;
        const e = Math.min(1, (d + 3) / len);
        g.moveTo(x1 + (x2 - x1) * s, y1 + (y2 - y1) * s).lineTo(x1 + (x2 - x1) * e, y1 + (y2 - y1) * e);
      }
      g.stroke({ color: col, width: 1, alpha: 0.4 });
    }
    if (!reducedMotion && this.net.edges.length && Math.random() < 0.08) {
      const [a, b] = this.net.edges[Math.floor(Math.random() * this.net.edges.length)] as [string, string];
      this.packets.push(Math.random() < 0.5 ? { from: a, to: b, t: 0, big: false } : { from: b, to: a, t: 0, big: false });
    }
    this.packets = this.packets.filter((p) => (p.t += dt * (p.big ? 1.6 : 0.8)) < 1);
    for (const p of this.packets) {
      const [x1, y1] = this.pos(p.from);
      const [x2, y2] = this.pos(p.to);
      const s = p.big ? 6 : 3;
      g.rect(x1 + (x2 - x1) * p.t - s / 2, y1 + (y2 - y1) * p.t - s / 2, s, s).fill({ color: p.big ? C.cyan : col });
    }
    for (const n of this.net.nodes) {
      const [x, y] = this.pos(n.id);
      const on = n.id === this.cur;
      const pulse = on && !reducedMotion ? 3 + Math.sin(this.time * 5) * 2 : 0;
      g.rect(x - 7 - pulse / 2, y - 7 - pulse / 2, 14 + pulse, 14 + pulse)
        .fill({ color: on ? col : C.bg, alpha: on ? 0.3 : 1 })
        .stroke({ color: n.lock ? C.amber : col, width: 1, alpha: on ? 1 : 0.6 });
      if (n.lock) g.rect(x - 3, y - 2, 6, 5).fill(C.amber);
    }
  }
}

/** Side panel: objectives, heat meter, network map, tool cooldowns. Collapses to a top bar on phones. */
export class Hud extends Container {
  private objTitle = label(T().ui.objectives);
  private objs = new Container();
  private heatTitle = label("TRACE");
  private heatNum = new Text({ text: "0%", style: dot(28, C.g) });
  private heatBar = new Graphics();
  private netTitle = label(T().ui.network);
  readonly net = new NetView();
  private toolTitle = label(T().ui.tools);
  private tools = new Text({ text: "", style: mono(11, C.g2, { lineHeight: 19 }) });
  private border = new Graphics();
  private heatV = 0;
  private shown = 0;
  private w = 300;
  private compact = false;

  constructor() {
    super();
    this.addChild(this.border, this.objTitle, this.objs, this.heatTitle, this.heatNum, this.heatBar, this.netTitle, this.net, this.toolTitle, this.tools);
  }

  setObjectives(items: { text: string; done: boolean }[], justDone?: number): void {
    this.objs.removeChildren().forEach((c) => {
      gsap.killTweensOf(c);
      c.destroy();
    });
    let y = 0;
    items.forEach((it, i) => {
      const t = new Text({
        text: `${it.done ? "[x]" : "[ ]"} ${it.text}`,
        style: mono(this.compact ? 11 : 12.5, it.done ? C.g : C.g2, { wordWrap: true, breakWords: true, wordWrapWidth: this.objW() }),
      });
      t.y = y;
      y += t.height + 2;
      this.objs.addChild(t);
      if (i === justDone && !reducedMotion) gsap.fromTo(t, { alpha: 0.2, x: 12 }, { alpha: 1, x: 0, duration: 0.4, ease: "back.out(3)" });
    });
  }
  private objW(): number {
    return this.compact ? this.w - 150 : this.w - 28;
  }

  setHeat(v: number, labelText: string): void {
    this.heatV = v;
    this.heatTitle.text = labelText;
  }
  setTools(coffee: number, dnd: number, dndOn: number): void {
    const u = T().ui;
    const c = coffee ? `${coffee}s` : u.ready;
    const d = dndOn ? u.on(dndOn) : dnd ? `${dnd}s` : u.ready;
    this.tools.text = u.toolsText(c, d);
  }

  layout(w: number, h: number, compact: boolean): void {
    this.w = w;
    this.compact = compact;
    const b = this.border.clear();
    if (compact) {
      b.moveTo(0, h).lineTo(w, h).stroke({ color: C.g3, width: 1 });
      this.objTitle.position.set(16, 8);
      this.objs.position.set(16, 24);
      this.heatTitle.position.set(w - 124, 8);
      this.heatNum.position.set(w - 124, 22);
      this.heatNum.style.fontSize = 22;
      this.heatBar.position.set(w - 124, 52);
      this.toolTitle.visible = this.tools.visible = false;
      const roomy = h >= 180;
      this.net.visible = this.netTitle.visible = roomy;
      if (roomy) {
        this.netTitle.position.set(16, 118);
        this.net.position.set(16, 134);
        this.net.resize(w - 32, h - 142);
      }
    } else {
      b.moveTo(0, 0).lineTo(0, h).stroke({ color: C.g3, width: 1 });
      this.objTitle.position.set(14, 14);
      this.objs.position.set(14, 32);
      this.net.visible = this.netTitle.visible = this.toolTitle.visible = this.tools.visible = true;
      this.heatNum.style.fontSize = 28;
      const y = 170;
      this.heatTitle.position.set(14, y);
      this.heatNum.position.set(14, y + 16);
      this.heatBar.position.set(14, y + 52);
      this.netTitle.position.set(14, y + 76);
      this.net.position.set(14, y + 94);
      this.net.resize(w - 28, 170);
      this.toolTitle.position.set(14, y + 280);
      this.tools.position.set(14, y + 298);
    }
  }

  tick(dtMs: number): void {
    this.shown += (this.heatV - this.shown) * Math.min(1, dtMs / 120);
    const v = this.shown;
    const col = v >= 85 ? C.red : v >= 60 ? C.amber : C.g;
    this.heatNum.text = `${Math.floor(v)}%`;
    this.heatNum.style.fill = col;
    this.heatNum.alpha = v >= 85 && !reducedMotion ? (Math.floor(performance.now() / 250) % 2 ? 0.45 : 1) : 1;
    const bw = this.compact ? 108 : this.w - 28;
    const segs = 20;
    const sw = bw / segs;
    const on = Math.round(v / 5);
    const g = this.heatBar.clear();
    for (let i = 0; i < segs; i++) g.rect(i * sw, 0, sw - 2, 8).fill({ color: i < on ? col : C.g4 });
    this.net.heat = v;
    this.net.tick(dtMs);
  }
}
