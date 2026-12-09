import { Assets, CanvasTextMetrics, Container, Graphics, Sprite, Text, type TextStyle, type Texture } from "pixi.js";
import type { Line, LineStyle } from "../game/types";
import { ART_URLS, C, LINE_COLOR, mono } from "./theme";

const MAX_LINES = 400;

class LineView extends Container {
  private bg: Graphics | null = null;
  readonly txt: Text;
  private img: Sprite | null = null;

  constructor(
    line: Line,
    style: TextStyle,
    private width_: () => number,
  ) {
    super();
    if (line.style === "inv") {
      this.bg = new Graphics();
      this.addChild(this.bg);
    }
    this.txt = new Text({ text: line.text, style });
    this.addChild(this.txt);
    if (line.image && ART_URLS[line.image]) {
      void Assets.load<Texture>(ART_URLS[line.image] as string).then((tex) => {
        if (this.destroyed) return;
        this.img = new Sprite(tex);
        this.addChildAt(this.img, 0);
        this.relayout();
        this.emit("resized");
      });
    }
    this.relayout();
  }

  setText(t: string): void {
    this.txt.text = t;
    this.relayout();
  }

  relayout(): void {
    let y = 0;
    if (this.img) {
      const w = Math.min(260, this.width_() * 0.6);
      this.img.width = w;
      this.img.height = (w / this.img.texture.width) * this.img.texture.height;
      y = this.img.height + 6;
    }
    this.txt.y = y;
    if (this.bg) {
      this.bg.clear().rect(-4, y + 2, this.txt.width + 8, this.txt.height - 4).fill({ color: C.g2, alpha: 0.9 });
    }
  }

  get h(): number {
    return this.txt.y + Math.max(this.txt.height, this.txt.style.lineHeight);
  }
}

/** Scrolling terminal: output lines + prompt line. Lines are laid out bottom-up and culled when off-screen. */
export class TerminalView extends Container {
  private lines: { id: number; view: LineView }[] = [];
  private byId = new Map<number, LineView>();
  private content = new Container();
  private maskG = new Graphics();
  private styles: Record<LineStyle, TextStyle>;
  private promptText: Text;
  private ghostText: Text;
  private ghost = "";
  private selG = new Graphics();
  private sel: { a: number; b: number } | null = null;
  private ps1 = "";
  private input = "";
  private password = false;
  private enabled = false;
  private blink = 0;
  private w = 600;
  private h = 400;
  private fs: number;
  scroll = 0;

  constructor(fontSize = 14) {
    super();
    this.fs = fontSize;
    this.styles = this.makeStyles(fontSize);
    this.content.addChild(this.selG);
    this.addChild(this.content, this.maskG);
    this.content.mask = this.maskG;
    this.promptText = new Text({ text: "", style: mono(fontSize, C.g, { wordWrap: true, breakWords: true }) });
    this.ghostText = new Text({ text: "", style: mono(fontSize, C.g3) });
    this.addChild(this.promptText, this.ghostText);
  }

  private makeStyles(fs: number): Record<LineStyle, TextStyle> {
    const s = {} as Record<LineStyle, TextStyle>;
    for (const k of Object.keys(LINE_COLOR) as LineStyle[]) {
      s[k] =
        k === "ascii"
          ? mono(fs - 3, LINE_COLOR[k], { lineHeight: Math.round((fs - 3) * 1.1), wordWrap: false })
          : mono(fs, LINE_COLOR[k], { wordWrap: true, breakWords: true, wordWrapWidth: this.w });
    }
    return s;
  }

  setFontSize(fs: number): void {
    if (fs === this.fs) return;
    this.fs = fs;
    const next = this.makeStyles(fs);
    for (const k of Object.keys(next) as LineStyle[]) Object.assign(this.styles[k], { fontSize: next[k].fontSize, lineHeight: next[k].lineHeight });
    this.promptText.style.fontSize = fs;
    this.promptText.style.lineHeight = Math.round(fs * 1.5);
    this.ghostText.style.fontSize = fs;
    this.ghostText.style.lineHeight = Math.round(fs * 1.5);
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    for (const s of Object.values(this.styles)) if (s.wordWrap) s.wordWrapWidth = w;
    this.promptText.style.wordWrapWidth = w;
    this.maskG.clear().rect(-6, 0, w + 12, h).fill(0xffffff);
    for (const l of this.lines) l.view.relayout();
    this.layout();
  }

  add(id: number, line: Line): void {
    const v = new LineView(line, this.styles[line.style], () => this.w);
    v.on("resized", () => this.layout());
    this.content.addChild(v);
    this.lines.push({ id, view: v });
    this.byId.set(id, v);
    while (this.lines.length > MAX_LINES) {
      const old = this.lines.shift();
      if (old) {
        this.byId.delete(old.id);
        old.view.destroy({ children: true });
        if (this.sel) this.sel = this.sel.a > 0 ? { a: this.sel.a - 1, b: Math.max(0, this.sel.b - 1) } : null;
      }
    }
    this.scroll = 0;
    this.layout();
  }

  update(id: number, text: string): void {
    const v = this.byId.get(id);
    if (!v) return;
    v.setText(text);
    this.layout();
  }

  clear(): void {
    for (const l of this.lines) l.view.destroy({ children: true });
    this.lines = [];
    this.byId.clear();
    this.sel = null;
    this.scroll = 0;
    this.layout();
  }

  setPrompt(ps1: string, password: boolean, enabled: boolean): void {
    this.ps1 = ps1;
    this.password = password;
    this.enabled = enabled;
    this.renderPrompt();
  }
  /** dim predictive text drawn after the caret */
  setGhost(g: string): void {
    this.ghost = g;
    this.renderPrompt(true);
  }
  setInput(v: string): void {
    this.input = v;
    this.blink = 0;
    this.renderPrompt();
  }

  scrollBy(dy: number): void {
    const total = this.lines.reduce((a, l) => a + l.view.h, 0);
    this.scroll = Math.max(0, Math.min(Math.max(0, total - this.h + this.promptH()), this.scroll + dy));
    this.layout();
  }

  tick(dtMs: number): void {
    this.blink += dtMs;
    if (this.enabled) this.renderPrompt();
  }

  private renderPrompt(force = false): void {
    const cursor = this.enabled && Math.floor(this.blink / 530) % 2 === 0 ? "█" : " ";
    const shown = this.password ? "*".repeat(this.input.length) : this.input;
    const t = this.enabled ? `${this.ps1} ${shown}${cursor}` : this.ps1 ? `${this.ps1}` : "";
    if (this.promptText.text !== t || force) {
      this.promptText.text = t;
      this.promptText.alpha = this.enabled ? 1 : 0.4;
      this.layout();
    }
  }
  /** park the ghost right after the typed text (the cursor block sits on its first char, like fish) */
  private placeGhost(): void {
    const g = this.enabled && !this.password ? this.ghost : "";
    this.ghostText.text = g;
    if (!g) return;
    const m = CanvasTextMetrics.measureText(`${this.ps1} ${this.input}`, this.promptText.style);
    const lw = m.lineWidths.at(-1) ?? 0;
    const lh = this.promptText.style.lineHeight || this.fs * 1.5;
    this.ghostText.position.set(lw, this.promptText.y + (m.lines.length - 1) * lh);
    // a ghost that would spill off the line is trimmed rather than wrapped
    const room = Math.max(0, Math.floor((this.w - lw) / Math.max(1, CanvasTextMetrics.measureText("M", this.promptText.style).width)));
    if (g.length > room) this.ghostText.text = `${g.slice(0, Math.max(0, room - 1))}…`;
  }

  /* ---------------- selection (copy) ---------------- */

  /** index of the output line under a local y, clamped to the visible range */
  lineAt(y: number): number {
    if (!this.lines.length) return -1;
    for (let i = this.lines.length - 1; i >= 0; i--) {
      const v = (this.lines[i] as { view: LineView }).view;
      if (y >= v.y) return i;
    }
    return 0;
  }
  /** true if a local point is over the output area (not the prompt) */
  inOutput(x: number, y: number): boolean {
    return x >= -6 && x <= this.w + 6 && y >= 0 && y < this.h - this.promptH();
  }
  select(a: number, b: number): void {
    this.sel = a < 0 ? null : { a: Math.min(a, b), b: Math.max(a, b) };
    this.drawSel();
  }
  clearSelection(): void {
    this.sel = null;
    this.drawSel();
  }
  get hasSelection(): boolean {
    return this.sel != null;
  }
  selectionText(): string {
    if (!this.sel) return "";
    return this.lines
      .slice(this.sel.a, this.sel.b + 1)
      .map((l) => l.view.txt.text)
      .join("\n");
  }
  private drawSel(): void {
    this.selG.clear();
    if (!this.sel) return;
    for (let i = this.sel.a; i <= this.sel.b; i++) {
      const v = this.lines[i]?.view;
      if (!v?.visible) continue;
      this.selG.rect(-4, v.y + v.txt.y, this.w + 8, Math.max(v.txt.height, 4)).fill({ color: C.g, alpha: 0.18 });
    }
  }

  private promptH(): number {
    return Math.max(this.promptText.height, this.fs * 1.5) + 8;
  }

  /** bounds of the prompt line in local coordinates (used to place the hidden <input> for IME) */
  promptRect(): { x: number; y: number; w: number; h: number } {
    return { x: 0, y: this.promptText.y, w: this.w, h: this.promptH() };
  }

  private layout(): void {
    const ph = this.promptH();
    this.promptText.y = this.h - ph + 4;
    let y = this.h - ph + this.scroll;
    for (let i = this.lines.length - 1; i >= 0; i--) {
      const v = (this.lines[i] as { view: LineView }).view;
      const lh = v.h;
      y -= lh;
      v.y = y;
      v.visible = y + lh > 0 && y < this.h - ph;
    }
    this.drawSel();
    this.placeGhost();
  }
}
