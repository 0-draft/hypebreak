import { Assets, CanvasTextMetrics, Container, Graphics, Sprite, Text, type TextStyle, type Texture } from "pixi.js";
import type { Line, LineStyle } from "../game/types";
import { ART_URLS, C, LINE_COLOR, mono } from "./theme";

const MAX_LINES = 400;

/** a caret between characters: output line, wrapped row inside it, column in that row */
export interface Pos {
  line: number;
  row: number;
  col: number;
}
const cmp = (p: Pos, q: Pos): number => p.line - q.line || p.row - q.row || p.col - q.col;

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
  private sel: { a: Pos; b: Pos } | null = null;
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
        if (this.sel) {
          const { a, b } = this.sel;
          this.sel = a.line > 0 ? { a: { ...a, line: a.line - 1 }, b: { ...b, line: b.line - 1 } } : null;
        }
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

  /** wrapped rows of a line as drawn, so a point maps to the character under it */
  private rows(v: LineView): { rows: string[]; lh: number } {
    const st = v.txt.style;
    const m = CanvasTextMetrics.measureText(v.txt.text, st);
    return { rows: m.lines, lh: m.lineHeight || st.lineHeight || this.fs * 1.5 };
  }
  private colAt(row: string, x: number, st: TextStyle): number {
    // closest caret position: past the middle of a glyph means after it
    let prev = 0;
    for (let i = 0; i < row.length; i++) {
      const w = CanvasTextMetrics.measureText(row.slice(0, i + 1), st).width;
      if (x < (prev + w) / 2) return i;
      prev = w;
    }
    return row.length;
  }
  /** caret position (line, wrapped row, column) under a local point */
  posAt(x: number, y: number): Pos | null {
    if (!this.lines.length) return null;
    let i = this.lines.length - 1;
    for (; i > 0; i--) if (y >= (this.lines[i] as { view: LineView }).view.y) break;
    const v = (this.lines[i] as { view: LineView }).view;
    const { rows, lh } = this.rows(v);
    const ry = y - v.y - v.txt.y;
    if (ry < 0) return { line: i, row: 0, col: 0 };
    const row = Math.min(rows.length - 1, Math.max(0, Math.floor(ry / lh)));
    if (ry >= rows.length * lh) return { line: i, row, col: (rows[row] ?? "").length };
    return { line: i, row, col: this.colAt(rows[row] ?? "", x, v.txt.style) };
  }
  /** true if a local point is over the output area (not the prompt) */
  inOutput(x: number, y: number): boolean {
    return x >= -6 && x <= this.w + 6 && y >= 0 && y < this.h - this.promptH();
  }
  select(a: Pos | null, b: Pos | null): void {
    if (!a || !b) this.sel = null;
    else this.sel = cmp(a, b) <= 0 ? { a, b } : { a: b, b: a };
    if (this.sel && cmp(this.sel.a, this.sel.b) === 0) this.sel = null;
    this.drawSel();
  }
  /** grow a caret to the word (2 clicks) or the whole line (3 clicks) around it */
  selectUnit(p: Pos, unit: "word" | "line"): void {
    const v = this.lines[p.line]?.view;
    if (!v) return;
    const { rows } = this.rows(v);
    if (unit === "line") {
      this.select({ line: p.line, row: 0, col: 0 }, { line: p.line, row: rows.length - 1, col: (rows.at(-1) ?? "").length });
      return;
    }
    const r = rows[p.row] ?? "";
    const isWord = (ch: string) => /[^\s]/.test(ch) && !/[()[\]{}<>"'`,;|]/.test(ch);
    let a = p.col;
    let b = p.col;
    while (a > 0 && isWord(r[a - 1] as string)) a--;
    while (b < r.length && isWord(r[b] as string)) b++;
    this.select({ ...p, col: a }, { ...p, col: b });
  }
  clearSelection(): void {
    this.sel = null;
    this.drawSel();
  }
  get hasSelection(): boolean {
    return this.sel != null;
  }
  selectionText(): string {
    const s = this.sel;
    if (!s) return "";
    const out: string[] = [];
    for (let i = s.a.line; i <= s.b.line; i++) {
      const v = this.lines[i]?.view;
      if (!v) continue;
      const { rows } = this.rows(v);
      let t = "";
      rows.forEach((r, ri) => {
        const from = i === s.a.line && ri < s.a.row ? null : i === s.a.line && ri === s.a.row ? s.a.col : 0;
        const to = i === s.b.line && ri > s.b.row ? null : i === s.b.line && ri === s.b.row ? s.b.col : r.length;
        if (from == null || to == null) return;
        t += r.slice(from, to);
      });
      out.push(t);
    }
    return out.join("\n");
  }
  private drawSel(): void {
    this.selG.clear();
    const s = this.sel;
    if (!s) return;
    for (let i = s.a.line; i <= s.b.line; i++) {
      const v = this.lines[i]?.view;
      if (!v?.visible) continue;
      const { rows, lh } = this.rows(v);
      const st = v.txt.style;
      rows.forEach((r, ri) => {
        const from = i === s.a.line && ri < s.a.row ? null : i === s.a.line && ri === s.a.row ? s.a.col : 0;
        const to = i === s.b.line && ri > s.b.row ? null : i === s.b.line && ri === s.b.row ? s.b.col : r.length;
        if (from == null || to == null) return;
        const x0 = CanvasTextMetrics.measureText(r.slice(0, from), st).width;
        const x1 = CanvasTextMetrics.measureText(r.slice(0, to), st).width;
        // a selected line break shows as a small tail, like a real terminal
        const tail = (i < s.b.line || ri < (i === s.b.line ? s.b.row : rows.length - 1)) && to === r.length ? 6 : 0;
        if (x1 + tail > x0) this.selG.rect(x0, v.y + v.txt.y + ri * lh, x1 - x0 + tail, lh).fill({ color: C.g, alpha: 0.35 });
      });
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
