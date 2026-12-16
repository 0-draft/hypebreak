import { locale, T } from "../i18n";
import { EGG_IDS, type EggApi, type EggId, eggText, passwordEgg, tryEgg } from "./eggs";
import { era, eraPack } from "./era";
import { buildContent, type Content, type EndingId } from "./missions";
import type { Dir, FsNode, HostDef, Line, LineStyle, Mission, MissionCtx, NetDef, Qte, Toast } from "./types";

/* ------------------------------------------------------------------ */
/* events                                                              */
/* ------------------------------------------------------------------ */
export type Sfx = "key" | "ok" | "err" | "win" | "lose" | "ping" | "alarm";

export interface ModalAction {
  label: string;
  id: string;
}

export interface Events {
  line: { id: number; line: Line };
  lineUpdate: { id: number; text: string };
  clear: undefined;
  mission: { index: number; total: number; mission: Mission };
  objectives: { items: { text: string; done: boolean }[]; justDone?: number };
  heat: { value: number; label: string };
  prompt: { text: string; password: boolean; enabled: boolean };
  toast: { id: number; toast: Toast; lifeMs: number };
  toastClose: { id: number; ignored: boolean };
  stamp: { text: string; ok: boolean };
  shake: { power: number };
  glitch: undefined;
  net: { net: NetDef; current: string };
  hop: { from: string; to: string };
  qte: { qte: Qte | null };
  boss: { visible: boolean; looking: boolean; busy: number; left: number };
  modal: { title: string; body: string; actions: ModalAction[] } | null;
  clock: { text: string };
  tools: { coffee: number; dnd: number; dndOn: number };
  sfx: Sfx;
  secret: { id: EggId; n: number; total: number };
  /** the player chose to go on past an ending into the 3D chapters */
  continue: { ending: EndingId };
}
type Handler<K extends keyof Events> = (p: Events[K]) => void;

class Emitter {
  private map = new Map<keyof Events, Set<Handler<never>>>();
  on<K extends keyof Events>(k: K, h: Handler<K>): () => void {
    let s = this.map.get(k);
    if (!s) this.map.set(k, (s = new Set()));
    s.add(h as Handler<never>);
    return () => s?.delete(h as Handler<never>);
  }
  protected emit<K extends keyof Events>(k: K, p: Events[K]): void {
    for (const h of this.map.get(k) ?? []) (h as Handler<K>)(p);
  }
}

/* ------------------------------------------------------------------ */
/* game                                                                */
/* ------------------------------------------------------------------ */
type Phase = "idle" | "intro" | "play" | "password" | "breach" | "typerWait" | "typer" | "over";

interface Run {
  m: Mission;
  host: string;
  cwd: string[];
  heat: number;
  done: Set<string>;
  hosts: Record<string, HostDef>;
  stack: string[];
  unlocked: Set<string>;
  net: NetDef;
  breachLeft: number;
  pwHost: string;
  pwFails: number;
  coffeeAt: number;
  dndAt: number;
  dndUntil: number;
  t0: number;
  busy: boolean;
  deploying: boolean;
  qte: (Qte & { resolve(ok: boolean): void; deadline: number }) | null;
  typer: { busy: number; end: number; nextLook: number; looking: boolean; codeI: number; lineId: number } | null;
  lastAlarm: number;
  /** every objective done; waiting for clear() */
  cleared: boolean;
  /** the quit prompt is open: the world holds still */
  paused: boolean;
  /** one command typed while busy, run as soon as it frees up */
  queued: string | null;
  /** the konami code was used this mission */
  konami: boolean;
}

export const COMMANDS = [
  "help", "ls", "cd", "cat", "open", "scan", "connect", "ssh", "exit", "ps", "top", "kill", "grep", "get", "bounce", "jam", "clear",
  "pwd", "whoami", "hostname", "sudo", "rm", "vim", "unlock", "broadcast", "echo", "date", "uptime", "fortune", "history",
];
/** the player's own machine: trace barely moves here */
const HOME = "ghost";

export interface GameOptions {
  rng?: () => number;
  /** typewriter speed for briefings (ms per char); 0 = instant */
  typeMs?: number;
}

export class Game extends Emitter {
  index = 0;
  fails = 0;
  heats: number[] = [];
  phase: Phase = "idle";
  time = 0;
  history: string[] = [];
  /** content for the current locale and era, rebuilt at every mission start */
  content: Content = buildContent(locale(), era());
  private run!: Run;
  private timers: { at: number; fn: () => void }[] = [];
  private nextId = 1;
  private gen = 0;
  private rng: () => number;
  private typeMs: number;
  private logText = "";
  private skipIntro = false;
  private startedAt = 0;

  constructor(opts: GameOptions = {}) {
    super();
    this.rng = opts.rng ?? Math.random;
    this.typeMs = opts.typeMs ?? 16;
  }

  /* ---------------- public API ---------------- */

  get missions(): Mission[] {
    return this.content.missions;
  }
  get mission(): Mission {
    return this.run.m;
  }
  get heat(): number {
    return this.run?.heat ?? 0;
  }
  get objectivesDone(): string[] {
    return [...(this.run?.done ?? [])];
  }
  get currentQte(): Qte | null {
    return this.run?.qte ?? null;
  }
  /** 1 → 0 over the open QTE's window, in game time */
  get qteLeft(): number {
    const q = this.run?.qte;
    return q ? Math.max(0, Math.min(1, (q.deadline - this.time) / q.ms)) : 0;
  }

  newGame(start = 0): void {
    this.tampered = false;
    this.fails = 0;
    this.heats = [];
    this.startedAt = this.time;
    this.startMission(start);
  }

  startMission(i: number): void {
    this.content = buildContent(locale(), era());
    this.index = i;
    const m = this.missions[i] as Mission;
    const gen = ++this.gen;
    this.timers = [];
    this.emit("modal", null);
    this.run = {
      m,
      host: m.start,
      cwd: [],
      heat: 0,
      done: new Set(),
      hosts: structuredClone(m.hosts),
      stack: [],
      unlocked: new Set(),
      net: structuredClone(m.net),
      breachLeft: 0,
      pwHost: "",
      pwFails: 0,
      coffeeAt: 0,
      dndAt: 0,
      dndUntil: 0,
      t0: this.time,
      busy: false,
      deploying: false,
      qte: null,
      typer: null,
      lastAlarm: -1,
      cleared: false,
      paused: false,
      queued: null,
      konami: false,
    };
    this.logText = this.content.log(this.rng);
    const total = this.missions.length - 1;
    this.emit("clear", undefined);
    this.emit("qte", { qte: null });
    this.emit("boss", { visible: false, looking: false, busy: 0, left: 0 });
    this.emit("mission", { index: i, total, mission: m });
    this.emitNet();
    this.emitObjectives();
    this.emitHeat();
    this.emitTools();
    this.phase = "intro";
    this.skipIntro = false;
    this.prompt();
    this.out(T().cmd.mission(i, total), "inv");
    this.typeLines(m.brief, gen, () => {
      this.out("");
      this.out(m.special === "typer" ? T().cmd.pressAny : T().cmd.helpHint, "dim");
      this.phase = m.special === "typer" ? "typerWait" : "play";
      this.prompt();
    });
  }

  /** Enter in the command line */
  submit(raw: string): void {
    const r = this.run;
    if (!r) return;
    if (r.qte) {
      if (raw.trim().toLowerCase() === r.qte.want) r.qte.resolve(true);
      else {
        this.out(`✘ ${raw}`, "err");
        this.heatAdd(4);
        this.sfx("err");
      }
      return;
    }
    if (r.cleared) return;
    if (this.phase === "password") return this.password(raw);
    if (this.phase === "breach") return this.breachTry(raw);
    if (this.phase !== "play") return;
    if (r.busy) {
      if (raw.trim()) r.queued = raw;
      return;
    }
    this.exec(raw);
  }

  /** any key / tap: skips the briefing, drives the typer mission */
  poke(): void {
    if (this.phase === "intro") this.skipIntro = true;
    else if (this.phase === "typerWait") this.startTyper();
    else if (this.phase === "typer") this.typerKey();
  }

  dismissToast(id: number): void {
    this.emit("toastClose", { id, ignored: false });
    this.toastLive.delete(id);
  }

  modalAction(id: string): void {
    switch (id) {
      case "next":
        if (this.interject?.(this.index + 1)) {
          this.emit("modal", null);
          break;
        }
        this.startMission(this.index + 1);
        break;
      case "continue":
        this.emit("modal", null);
        if (this.lastEnding) this.emit("continue", { ending: this.lastEnding });
        break;
      case "retry":
        this.startMission(this.index);
        break;
      case "quit-yes":
        this.emit("modal", null);
        if (this.phase !== "over") this.finish("free");
        break;
      case "quit-no":
        this.emit("modal", null);
        if (this.run) this.run.paused = false;
        break;
      case "again":
        this.newGame(0);
        break;
    }
  }

  complete(value: string): { value: string; candidates: string[] } {
    const parts = value.split(" ");
    const pool = this.pool(parts);
    const last = parts.at(-1) ?? "";
    const hits = pool.filter((p) => p.startsWith(last));
    if (hits.length === 1) {
      parts[parts.length - 1] = hits[0] as string;
      return { value: parts.join(" ") + (hits[0]?.endsWith("/") ? "" : " "), candidates: [] };
    }
    return { value, candidates: hits.length > 1 ? hits : [] };
  }

  /**
   * Predictive input: `ghost` is the dim text shown after the caret (→ accepts it),
   * `options` are whole-line candidates for the suggestion bar. History wins, like fish.
   */
  suggest(value: string): { ghost: string; options: string[] } {
    if (!value.trim() || this.phase !== "play") return { ghost: "", options: [] };
    const seen = new Set<string>();
    const options: string[] = [];
    const push = (o: string) => {
      if (o !== value && o.startsWith(value) && !seen.has(o)) {
        seen.add(o);
        options.push(o);
      }
    };
    for (let i = this.history.length - 1; i >= 0; i--) push(this.history[i] as string);
    const fromHistory = options[0];
    const parts = value.split(" ");
    const last = parts.at(-1) ?? "";
    const head = parts.slice(0, -1).join(" ");
    const pool = this.pool(parts);
    for (const p of pool.filter((x) => x.startsWith(last))) push(`${head ? `${head} ` : ""}${p}`);
    const best = fromHistory ?? options[0] ?? "";
    return { ghost: best.slice(value.length), options: options.slice(0, 8) };
  }
  private pool(parts: string[]): string[] {
    if (parts.length === 1) return COMMANDS;
    if (parts[0] === "ssh" || parts[0] === "connect") return this.visibleNodes();
    if (parts[0] === "kill") return (this.host().procs ?? []).map((p) => String(p.pid));
    const d = this.dir();
    return Object.keys(d).map((k) => (typeof d[k] === "object" ? `${k}/` : k));
  }

  update(dtMs: number): void {
    this.time += dtMs;
    const due = this.timers.filter((t) => t.at <= this.time);
    if (due.length) {
      this.timers = this.timers.filter((t) => t.at > this.time);
      for (const t of due) t.fn();
    }
    const r = this.run;
    if (!r || this.phase === "over" || this.phase === "idle" || r.paused) return;
    if (r.queued != null && this.phase === "play" && !r.busy && !r.cleared) {
      const q = r.queued;
      r.queued = null;
      this.exec(q);
    }
    const dt = dtMs / 1000;
    if (this.phase === "typer") this.typerTick(dt);
    else if (this.phase === "play" || this.phase === "password" || this.phase === "breach") {
      // trace only really climbs while you're inside someone else's box
      if (r.m.rate && !r.qte && !r.cleared) this.heatAdd(r.m.rate * dt * (r.host === HOME ? 0.3 : 1), true);
      if (r.m.toastRate && !r.cleared && this.rng() < r.m.toastRate * dt) this.spawnToast();
      const sec = Math.floor((this.time - r.t0) / 1000);
      this.emit("clock", { text: T().ui.elapsed(String(Math.floor(sec / 60)).padStart(2, "0"), String(sec % 60).padStart(2, "0")) });
    }
    if (r.heat >= 85) {
      const slot = Math.floor(this.time / 1500);
      if (slot !== r.lastAlarm) {
        r.lastAlarm = slot;
        this.sfx("alarm");
      }
    }
    this.emitTools();
  }

  /* ---------------- helpers ---------------- */

  private after(ms: number, fn: () => void): void {
    this.timers.push({ at: this.time + ms, fn });
  }
  private sfx(s: Sfx): void {
    this.emit("sfx", s);
  }
  out(text = "", style: LineStyle = "normal", image?: string): number {
    const id = this.nextId++;
    this.emit("line", { id, line: { text, style, image } });
    return id;
  }
  private set(id: number, text: string): void {
    this.emit("lineUpdate", { id, text });
  }
  private prompt(): void {
    const r = this.run;
    const where = `${r.host}:${r.cwd.length ? `~/${r.cwd.join("/")}` : "~"}`;
    const secret = this.phase === "password";
    this.emit("prompt", {
      text: secret ? T().cmd.pwPrompt(r.pwHost) : this.phase === "breach" ? T().cmd.breachPrompt(r.breachLeft) : `ghost@${where}$`,
      password: secret,
      enabled: this.phase === "play" || this.phase === "password" || this.phase === "breach",
    });
  }
  private typeLines(lines: string[], gen: number, done: () => void): void {
    const step = (li: number): void => {
      if (gen !== this.gen) return;
      if (li >= lines.length) return done();
      const text = lines[li] as string;
      const style: LineStyle = text.startsWith("[") ? "err" : "normal";
      if (!this.typeMs || this.skipIntro) {
        this.out(text, style);
        return step(li + 1);
      }
      const id = this.out("", style);
      let n = 0;
      const tick = (): void => {
        if (gen !== this.gen) return;
        n = this.skipIntro ? text.length : n + 1;
        this.set(id, text.slice(0, n));
        if (n % 2 === 0) this.sfx("key");
        if (n >= text.length) this.after(120, () => step(li + 1));
        else this.after(this.typeMs, tick);
      };
      tick();
    };
    step(0);
  }

  private visibleNodes(): string[] {
    return this.run.net.nodes.filter((n) => !n.hidden).map((n) => n.id);
  }
  private emitNet(): void {
    const net = structuredClone(this.run.net);
    const shown = new Set(net.nodes.filter((n) => !n.hidden).map((n) => n.id));
    net.nodes = net.nodes.filter((n) => shown.has(n.id));
    net.edges = net.edges.filter(([a, b]) => shown.has(a) && shown.has(b));
    this.emit("net", { net, current: this.run.host });
  }
  private emitObjectives(justDone?: number): void {
    const r = this.run;
    this.emit("objectives", { items: r.m.objectives.map(([id, text]) => ({ text, done: r.done.has(id) })), justDone });
  }
  private emitHeat(): void {
    this.emit("heat", { value: this.run.heat, label: this.run.m.heatLabel });
  }
  private emitTools(): void {
    const r = this.run;
    const s = (t: number) => Math.max(0, Math.ceil((t - this.time) / 1000));
    this.emit("tools", { coffee: s(r.coffeeAt), dnd: s(r.dndAt), dndOn: s(r.dndUntil) });
  }

  private done(id: string): void {
    const r = this.run;
    if (r.done.has(id) || this.phase === "over") return;
    if (!r.m.objectives.some(([i]) => i === id)) return;
    r.done.add(id);
    const objs = r.m.objectives;
    // finishing the last objective clears the mission even if earlier steps were skipped
    if (objs.at(-1)?.[0] === id) for (const [i] of objs) r.done.add(i);
    this.sfx("ok");
    this.emitObjectives(objs.findIndex(([i]) => i === id));
    if (objs.every(([i]) => r.done.has(i))) {
      r.cleared = true;
      this.clearToasts();
      this.after(700, () => this.clear());
    }
  }

  private heatAdd(n: number, passive = false): void {
    const r = this.run;
    if (this.phase === "over" || r.cleared) return;
    r.heat = Math.max(0, Math.min(100, r.heat + n));
    if (!passive && n >= 10) {
      this.emit("shake", { power: Math.min(1, n / 30) });
      this.sfx("err");
    }
    this.emitHeat();
    if (r.heat >= 100) this.fail();
  }

  private toastLive = new Set<number>();
  private spawnToast(): void {
    const r = this.run;
    if (this.time < r.dndUntil || this.toastLive.size >= 3) return;
    const list = this.content.toasts;
    const toast = list[Math.floor(this.rng() * list.length)] as Toast;
    const id = this.nextId++;
    const lifeMs = 6500;
    this.toastLive.add(id);
    this.emit("toast", { id, toast, lifeMs });
    this.sfx("ping");
    const gen = this.gen;
    this.after(lifeMs, () => {
      if (gen !== this.gen || !this.toastLive.has(id)) return;
      this.toastLive.delete(id);
      this.emit("toastClose", { id, ignored: true });
      this.out(T().cmd.ignoredPing(toast.who), "dim");
      this.heatAdd(4);
    });
  }
  private clearToasts(): void {
    for (const id of this.toastLive) this.emit("toastClose", { id, ignored: false });
    this.toastLive.clear();
  }

  private host(): HostDef {
    return this.run.hosts[this.run.host] as HostDef;
  }
  private dir(): Dir {
    let d: Dir = this.host().fs;
    for (const c of this.run.cwd) d = d[c] as Dir;
    return d;
  }
  private readFile(path: string): FsNode | null {
    const abs = path.startsWith("~") || path.startsWith("/");
    const parts = path.replace(/^(~|\/home\/ghost)(\/|$)/, "").split("/").filter((p) => p && p !== ".");
    let d: FsNode | undefined = abs ? this.host().fs : this.dir();
    for (const p of parts) {
      if (d == null || typeof d !== "object") return null;
      d = d[p];
    }
    return d ?? null;
  }

  private progress(label: string, ms: number): Promise<void> {
    const r = this.run;
    r.busy = true;
    const id = this.out("", "cyan");
    const N = 24;
    const t0 = this.time;
    return new Promise((res) => {
      const f = (): void => {
        const p = Math.min(1, (this.time - t0) / ms);
        const n = Math.round(p * N);
        this.set(id, `${label} [${"█".repeat(n)}${"░".repeat(N - n)}] ${String(Math.round(p * 100)).padStart(3)}%`);
        if (this.rng() < 0.3) this.sfx("key");
        if (this.phase === "over" || this.run !== r) {
          r.busy = false;
          return;
        }
        if (p >= 1) {
          r.busy = false;
          res();
        } else this.after(50, f);
      };
      f();
    });
  }

  private ctx(): MissionCtx {
    return {
      out: (t, s, img) => this.out(t, s, img),
      done: (id) => this.done(id),
      heat: (n) => this.heatAdd(n),
      host: () => this.host(),
      hostName: () => this.run.host,
      cwd: () => this.run.cwd,
      readFile: (p) => this.readFile(p),
      progress: (l, ms) => this.progress(l, ms),
      startRelease: () => void this.release(),
      log: () => this.logText,
      shake: () => this.emit("shake", { power: 0.8 }),
      unlockNode: (id) => {
        for (const n of this.run.net.nodes) if (n.id === id) n.lock = false;
        this.emitNet();
      },
    };
  }

  /* ---------------- commands ---------------- */

  private password(raw: string): void {
    const r = this.run;
    const h = r.pwHost;
    const c = T().cmd;
    this.phase = "play";
    if (!raw.trim()) {
      this.out(c.breachAbort, "dim");
      return this.prompt();
    }
    this.out(`${c.pwPrompt(h)} ${"*".repeat(raw.length)}`, "dim");
    if (raw === r.hosts[h]?.password) {
      this.out(c.granted, "inv");
      this.sfx("ok");
      this.sshTo(h);
    } else {
      r.pwFails++;
      passwordEgg(this.eggApi(), raw);
      this.out(c.denied, "err");
      this.heatAdd(12);
      const hints = r.m.pwHints;
      if (hints && r.pwFails === 2) this.out(hints[0], "amber");
      if (hints && r.pwFails >= 3) this.out(hints[1], "amber");
    }
    this.prompt();
  }

  /** signature puzzle: each guess reports how many letters sit in the right place */
  private startBreach(h: string): void {
    const r = this.run;
    const b = r.hosts[h]?.breach;
    if (!b) return;
    const c = T().cmd;
    r.pwHost = h;
    r.breachLeft = b.tries;
    this.phase = "breach";
    this.out(c.breachIntro(h, b.answer.length), "amber");
    const junk = "!@#$%^&*<>[]{}()?/\\|=+-_;:";
    const rows: string[] = [];
    for (let i = 0; i < b.words.length; i += 2) {
      const cell = (w?: string) => {
        let s = "";
        for (let k = 0; k < 4; k++) s += junk[Math.floor(this.rng() * junk.length)];
        return w ? `${s}${w}${s.split("").reverse().join("")}` : "";
      };
      rows.push(`  0x${(0xf000 + i * 24).toString(16).toUpperCase()}  ${cell(b.words[i]).padEnd(18)}  0x${(0xf00c + i * 24).toString(16).toUpperCase()}  ${cell(b.words[i + 1])}`);
    }
    for (const row of rows) this.out(row, "cyan");
    this.out(c.breachHelp, "dim");
    this.prompt();
  }
  private breachTry(raw: string): void {
    const r = this.run;
    const h = r.pwHost;
    const b = r.hosts[h]?.breach;
    const c = T().cmd;
    const w = raw.trim().toUpperCase();
    if (!b) return;
    if (!w || w === "EXIT" || w === "ABORT") {
      this.phase = "play";
      this.out(c.breachAbort, "dim");
      return this.prompt();
    }
    this.out(`> ${w}`, "dim");
    if (!b.words.includes(w)) {
      this.out(c.breachNotListed, "err");
      this.heatAdd(2);
      return this.prompt();
    }
    if (w === b.answer) {
      this.phase = "play";
      this.out(c.granted, "inv");
      this.sfx("ok");
      this.emit("glitch", undefined);
      this.sshTo(h);
      return;
    }
    let like = 0;
    for (let i = 0; i < w.length; i++) if (w[i] === b.answer[i]) like++;
    r.breachLeft--;
    this.out(c.likeness(like, b.answer.length), "amber");
    this.sfx("err");
    this.heatAdd(6);
    if (this.phase === "over") return;
    if (r.breachLeft <= 0) {
      this.phase = "play";
      this.out(c.breachLocked, "err");
      this.heatAdd(18);
    }
    this.prompt();
  }

  private exec(raw: string): void {
    const r = this.run;
    const c = T().cmd;
    const line = raw.trim();
    this.out(`ghost@${r.host}$ ${line}`, "dim");
    if (!line) return;
    this.history.push(line);
    const [cmd = "", ...a] = line.split(/\s+/);
    if (r.m.hook?.(this.ctx(), cmd, a)) return;
    if (tryEgg(this.eggApi(), line, cmd, a)) return;
    const cur = this.dir();
    switch (cmd) {
      case "help":
        for (const [k, v] of c.help) this.out(`  ${k.padEnd(22)} ${v}`);
        this.out(c.helpMore, "dim");
        break;
      case "clear":
        this.emit("clear", undefined);
        break;
      case "ls": {
        const all = a.includes("-a");
        const target = a.find((x) => !x.startsWith("-"));
        const node = target ? this.readFile(target) : cur;
        if (node == null) {
          this.out(c.noFile(cmd, target ?? ""), "err");
          break;
        }
        if (typeof node !== "object") {
          this.out(target ?? "");
          break;
        }
        const ks = Object.keys(node).filter((k) => all || !k.startsWith("."));
        if (!ks.length) this.out(c.lsEmpty, "dim");
        else this.out(ks.map((k) => (typeof node[k] === "object" ? `${k}/` : k)).join("   "));
        if (!all && Object.keys(node).some((k) => k.startsWith("."))) this.out(c.lsHidden, "dim");
        break;
      }
      case "cd": {
        const t = (a[0] ?? "").replace(/\/$/, "");
        if (!t || t === "~") r.cwd = [];
        else if (t === "..") r.cwd.pop();
        else if (typeof cur[t] === "object") r.cwd.push(t);
        else {
          this.out(c.cdNo(t), "err");
          this.heatAdd(1);
        }
        this.prompt();
        break;
      }
      case "pwd":
        this.out(`/home/ghost${r.cwd.length ? `/${r.cwd.join("/")}` : ""}`);
        break;
      case "cat":
      case "open": {
        const p = a[0];
        if (!p) {
          this.out(c.usage(cmd), "err");
          break;
        }
        const f = this.readFile(p);
        if (f == null) {
          this.out(c.noFile(cmd, p), "err");
          this.heatAdd(1);
        } else if (typeof f === "object") this.out(c.isDir(cmd, p), "err");
        else if (f === "__IMG_MOCHI__") {
          if (cmd === "cat") this.out(c.binary, "dim");
          else {
            this.out(this.content.ascii.mochi, "ascii", "mochi");
            this.out(c.photoName, "dim");
          }
        } else if (f === "__SEALED__") this.out(c.sealed, "dim");
        else if (f === "__LOG__") this.out(this.logText);
        else this.out(f);
        break;
      }
      case "scan": {
        const list = r.m.scan;
        if (!list?.length) {
          this.out(c.scanNothing, "dim");
          break;
        }
        this.out(c.scanStart, "cyan");
        for (const [h, d] of list) this.out(`  ${h.padEnd(14)} ${d}`);
        for (const n of r.net.nodes) n.hidden = false;
        this.emitNet();
        this.sfx("ping");
        this.done("scan");
        break;
      }
      case "ssh":
      case "connect":
        this.ssh(a.find((x) => !x.startsWith("-")));
        break;
      case "exit":
      case "disconnect":
        if (r.stack.length) {
          const prev = r.stack.pop() as string;
          this.out(c.closed(r.host), "dim");
          this.emit("hop", { from: r.host, to: prev });
          r.host = prev;
          r.cwd = [];
          this.prompt();
        } else {
          r.paused = true;
          this.clearToasts();
          this.emit("modal", {
            title: c.quitTitle,
            body: c.quitBody,
            actions: [
              { label: c.quitYes, id: "quit-yes" },
              { label: c.quitNo, id: "quit-no" },
            ],
          });
        }
        break;
      case "ps":
      case "top": {
        const ps = this.host().procs;
        this.out("  PID USER     %CPU  COMMAND");
        if (!ps) {
          for (const [t, st] of c.psMine) this.out(t, st);
          break;
        }
        for (const p of ps) {
          this.out(`${String(p.pid).padStart(5)} ${p.user.padEnd(7)} ${p.cpu.toFixed(1).padStart(5)}  ${p.cmd}`, p.cpu > 50 ? "err" : "normal");
        }
        break;
      }
      case "kill":
        this.out(c.nothingToKill, "dim");
        break;
      case "grep":
        this.out(c.nothingToGrep, "dim");
        break;
      case "get": {
        const p = a[0];
        const f = p ? this.readFile(p) : null;
        if (!p) this.out(c.usage(cmd), "err");
        else if (f == null || typeof f === "object") this.out(c.noFile(cmd, p), "err");
        else if (r.host === HOME) this.out(c.getHome, "dim");
        else this.out(c.got(p), "amber");
        break;
      }
      case "bounce":
      case "coffee":
        if (this.time < r.coffeeAt) {
          this.out(c.bounceWait(Math.ceil((r.coffeeAt - this.time) / 1000)), "dim");
          break;
        }
        r.coffeeAt = this.time + 40000;
        this.heatAdd(-12);
        this.out(cmd === "coffee" ? c.coffee : c.bounce, "amber");
        this.sfx("ok");
        break;
      case "jam":
      case "dnd":
        if (this.time < r.dndAt) {
          this.out(c.jamWait(Math.ceil((r.dndAt - this.time) / 1000)), "dim");
          break;
        }
        r.dndUntil = this.time + 20000;
        r.dndAt = this.time + 45000;
        this.clearToasts();
        this.out(c.jam, "amber");
        break;
      case "whoami":
        this.out(c.whoami);
        break;
      case "hostname":
        this.out(r.host);
        break;
      case "date":
        this.out(c.date);
        break;
      case "uptime":
        this.out(c.uptime);
        break;
      case "echo":
        this.out(a.join(" "));
        break;
      case "history":
        this.history.forEach((h, i) => this.out(`${String(i + 1).padStart(4)}  ${h}`));
        break;
      case "fortune":
        this.out(c.fortune[Math.floor(this.rng() * c.fortune.length)] as string, "amber");
        break;
      case "vim":
      case "vi":
        this.out(c.vim, "err");
        this.after(900, () => {
          if (this.phase !== "over") this.out(c.vimOut, "dim");
        });
        this.heatAdd(3);
        break;
      case "sudo":
        if (/^rm -rf \/\*?$/.test(a.join(" "))) {
          this.emit("glitch", undefined);
          this.secret("rm-root");
          this.out(c.rmrfRoot, "err");
          this.heatAdd(30);
        } else {
          this.out(c.sudo, "err");
          this.heatAdd(5);
        }
        break;
      case "rm":
        if (a.join(" ").includes("node_modules")) {
          this.secret("node-modules");
          this.out(c.rmNodeModules, "amber");
          this.heatAdd(-3);
        } else if (a.includes("-rf")) {
          this.emit("glitch", undefined);
          this.out(c.rmrf, "err");
          this.heatAdd(8);
        } else this.out(c.rm, "dim");
        break;
      case "unlock":
        this.out(c.unlocked, "dim");
        break;
      case "broadcast":
        this.out(c.notYet, "dim");
        break;
      default:
        this.out(cmd.startsWith("./") ? c.noFile(cmd, cmd) : c.notFound(cmd), "err");
        this.heatAdd(cmd.startsWith("./") ? 1 : 2);
        this.sfx("err");
    }
  }

  private ssh(h: string | undefined): void {
    const r = this.run;
    const c = T().cmd;
    if (!h) return void this.out(c.sshUsage, "err");
    if (h === r.host) return void this.out(c.sshHere, "dim");
    const H = this.host();
    const deny = H.deny?.[h];
    if (deny) {
      this.out(deny, "err");
      this.heatAdd(4);
      return;
    }
    if (!r.hosts[h] || !(H.ssh ?? []).includes(h) || !this.visibleNodes().includes(h)) {
      this.out(c.sshResolve(h), "err");
      this.heatAdd(2);
      return;
    }
    this.out(c.sshConnecting(h), "dim");
    if (!r.unlocked.has(h)) {
      if (r.hosts[h]?.password) {
        this.phase = "password";
        r.pwHost = h;
        this.prompt();
        return;
      }
      if (r.hosts[h]?.breach) return this.startBreach(h);
    }
    r.busy = true;
    const gen = this.gen;
    this.after(350, () => {
      if (gen !== this.gen) return;
      r.busy = false;
      if (this.phase !== "over") this.sshTo(h);
    });
  }

  private sshTo(h: string): void {
    const r = this.run;
    r.unlocked.add(h);
    r.stack.push(r.host);
    this.emit("hop", { from: r.host, to: h });
    r.host = h;
    r.cwd = [];
    this.out(T().cmd.sshWelcome(h, r.hosts[h]?.lastLogin ?? T().cmd.lastYou), "dim");
    r.m.onSsh?.(this.ctx(), h);
    this.prompt();
  }

  /* ---------------- typer (M3) ---------------- */

  private startTyper(): void {
    this.phase = "typer";
    this.lineBuf = "";
    this.out(T().cmd.typerStart, "dim");
    this.run.typer = {
      busy: 0,
      end: this.time + 25000,
      nextLook: this.time + 2500 + this.rng() * 1500,
      looking: false,
      codeI: 0,
      lineId: this.out(""),
    };
    this.prompt();
  }
  private lineBuf = "";
  private typerKey(): void {
    const t = this.run.typer;
    if (!t) return;
    const src = this.content.fakeTraffic;
    const n = 3 + Math.floor(this.rng() * 4);
    for (let i = 0; i < n; i++) {
      const ch = src[t.codeI % src.length] as string;
      t.codeI++;
      if (ch === "\n") {
        t.lineId = this.out("");
        this.lineBuf = "";
      } else {
        this.lineBuf += ch;
        this.set(t.lineId, this.lineBuf);
      }
    }
    t.busy = Math.min(100, t.busy + 7);
    this.sfx("key");
  }
  private typerTick(dt: number): void {
    const t = this.run.typer;
    if (!t) return;
    t.busy = Math.max(0, t.busy - 24 * dt);
    if (!t.looking && this.time >= t.nextLook) {
      t.looking = true;
      this.sfx("alarm");
      const gen = this.gen;
      this.after(900, () => {
        if (gen !== this.gen || this.phase !== "typer") return;
        const pick = (xs: string[]) => xs[Math.floor(this.rng() * xs.length)] as string;
        if (t.busy < 40) {
          this.out(pick(this.content.bossBad), "err");
          this.heatAdd(26);
        } else {
          this.out(pick(this.content.bossOk), "amber");
        }
        t.looking = false;
        t.nextLook = this.time + 1800 + this.rng() * 2000;
      });
    }
    const left = Math.max(0, Math.ceil((t.end - this.time) / 1000));
    this.emit("boss", { visible: true, looking: t.looking, busy: t.busy, left });
    this.emit("clock", { text: T().ui.left(left) });
    if (this.time >= t.end && !t.looking && this.phase === "typer") {
      this.phase = "play";
      this.run.typer = null;
      this.emit("boss", { visible: false, looking: false, busy: 0, left: 0 });
      this.out(T().cmd.typerDone, "amber");
      this.done("survive");
    }
  }

  /* ---------------- broadcast QTE (M5) ---------------- */

  private async release(): Promise<void> {
    const r = this.run;
    if (r.deploying) return;
    r.deploying = true;
    const gen = this.gen;
    const alive = () => gen === this.gen && this.phase !== "over";
    const ids = r.net.nodes.map((n) => n.id);
    const mid = ids.slice(2, -1);
    const at = (i: number) => ids[i] ?? ids[0] ?? "";
    this.done("deploy");
    this.out(T().cmd.deployStart, "cyan");
    this.emit("hop", { from: at(0), to: at(1) });
    const list = [...this.content.qtes].sort(() => this.rng() - 0.5).slice(0, 5);
    for (let i = 0; i < list.length; i++) {
      await this.progress(`stream ${i + 1}/5`, 900);
      if (!alive()) return;
      const q = list[i] as Omit<Qte, "ms">;
      const ok = await this.qte({ ...q, ms: Math.max(4200, 7000 - i * 600) });
      if (!alive()) return;
      if (ok) {
        this.out(T().cmd.qteOk(q.want), "amber");
        this.sfx("ok");
        this.emit("hop", { from: at(1), to: mid[i % Math.max(1, mid.length)] ?? at(1) });
      } else {
        this.out(T().cmd.qteMiss(q.question.replace("[!] ", "")), "err");
        this.heatAdd(22);
        if (!alive()) return;
      }
    }
    this.done("qte");
    await this.progress("all-hands", 1400);
    if (!alive()) return;
    this.emit("hop", { from: mid[0] ?? at(1), to: ids.at(-1) ?? at(0) });
    this.out(this.content.ascii.leaked, "ascii");
    this.out(T().cmd.shipped, "amber");
    this.done("ship");
  }
  private qte(q: Qte): Promise<boolean> {
    const r = this.run;
    this.sfx("alarm");
    this.emit("shake", { power: 0.4 });
    return new Promise((res) => {
      // each QTE only closes itself: an earlier QTE's timeout must not cancel a later one
      const entry = { ...q, deadline: this.time + q.ms, resolve: (ok: boolean) => finish(ok) };
      const finish = (ok: boolean) => {
        if (r.qte !== entry) return;
        r.qte = null;
        this.emit("qte", { qte: null });
        res(ok);
      };
      r.qte = entry;
      this.emit("qte", { qte: q });
      this.after(q.ms, () => finish(false));
    });
  }

  /* ---------------- outcome ---------------- */

  private clear(): void {
    if (this.phase === "over") return;
    this.phase = "over";
    this.emit("modal", null);
    this.clearToasts();
    this.prompt();
    this.heats.push(Math.round(this.run.heat));
    this.emit("stamp", { text: this.index === 0 ? "UNSEALED" : "ACCESS", ok: true });
    this.sfx("win");
    const gen = this.gen;
    this.after(1500, () => {
      if (gen !== this.gen) return;
      if (this.index >= this.missions.length - 1) return this.finish(this.rank());
      const next = this.missions[this.index + 1] as Mission;
      const sec = Math.floor((this.time - this.run.t0) / 1000);
      const c = T().cmd;
      this.emit("modal", {
        title: c.clearTitle(this.run.m.code),
        body: c.clearBody(sec, Math.round(this.run.heat), next.code, next.title),
        actions: [{ label: c.next, id: "next" }],
      });
    });
  }

  private fail(): void {
    if (this.phase === "over") return;
    this.phase = "over";
    this.emit("modal", null);
    this.fails++;
    this.run.qte?.resolve(false);
    this.run.typer = null;
    this.clearToasts();
    this.prompt();
    this.emit("stamp", { text: "TRACED", ok: false });
    this.emit("glitch", undefined);
    this.sfx("lose");
    const gen = this.gen;
    this.after(1500, () => {
      if (gen !== this.gen) return;
      const c = T().cmd;
      this.emit("boss", { visible: false, looking: false, busy: 0, left: 0 });
      this.emit("modal", {
        title: c.burnedTitle,
        body: this.run.m.failText,
        actions: [
          { label: c.retry, id: "retry" },
          { label: c.restart, id: "again" },
        ],
      });
    });
  }

  rank(): EndingId {
    const avg = this.heats.reduce((a, b) => a + b, 0) / Math.max(1, this.heats.length);
    if (this.fails === 0 && avg < 45) return "legend";
    if (this.fails <= 2) return "pro";
    return "alive";
  }

  /** secrets found across all runs (the UI loads and saves this) */
  found = new Set<EggId>();
  /** the trace was edited from DevTools during this game */
  tampered = false;
  secret(id: EggId): boolean {
    if (this.found.has(id)) return false;
    this.found.add(id);
    this.emit("secret", { id, n: this.found.size, total: EGG_IDS.length });
    return true;
  }
  /** ↑↑↓↓←→←→BA: once per mission */
  konami(): void {
    const r = this.run;
    if (!r || this.phase !== "play" || r.cleared || r.konami) return;
    r.konami = true;
    this.secret("konami");
    this.out(eggText(locale()).konami, "amber");
    this.sfx("ok");
    this.heatAdd(-30);
  }
  /** DevTools: ghost.trace(n) */
  tamper(n: number): boolean {
    const r = this.run;
    if (!r || this.phase === "over" || this.phase === "idle" || !Number.isFinite(n)) return false;
    this.tampered = true;
    this.secret("memory-edit");
    r.heat = Math.max(0, Math.min(99, n));
    this.emitHeat();
    this.emit("glitch", undefined);
    return true;
  }
  private eggApi(): EggApi {
    const gen = this.gen;
    const pack = eraPack(locale(), era());
    return {
      out: (t, s) => this.out(t, s),
      set: (id, t) => this.set(id, t),
      heat: (n) => this.heatAdd(n),
      glitch: () => this.emit("glitch", undefined),
      shake: () => this.emit("shake", { power: 0.8 }),
      sfx: (s) => this.sfx(s),
      after: (ms, fn) => this.after(ms, () => {
        if (gen === this.gen && this.phase !== "over") fn();
      }),
      find: (id) => this.secret(id),
      rng: () => this.rng(),
      era: era(),
      locale: locale(),
      host: this.run?.host ?? HOME,
      product: pack.product,
      phrase: pack.phrase,
    };
  }

  /** emitted ending; the UI persists which endings were seen */
  lastEnding: EndingId | null = null;
  /** set by the shell: called before mission `next` starts; returning true hands the night to the 3D chapters */
  interject: ((next: number) => boolean) | null = null;
  /** set by the shell when the 3D chapters exist: endings then offer to carry on */
  canContinue = false;
  private finish(id: EndingId): void {
    this.gen++;
    this.phase = "over";
    this.lastEnding = id;
    this.clearToasts();
    const e = this.content.endings[id];
    const total = Math.round((this.time - this.startedAt) / 1000);
    const avg = this.heats.length ? Math.round(this.heats.reduce((a, b) => a + b, 0) / this.heats.length) : 0;
    if (id !== "free") this.sfx("win");
    const c = T().cmd;
    this.emit("modal", {
      title: e.title,
      body: `${e.text}\n\n${c.stats(Math.floor(total / 60), total % 60, this.fails, avg)}${this.tampered ? `\n${eggText(locale()).tampered}` : ""}`,
      actions: id !== "free" && this.canContinue ? [{ label: c.carryOn, id: "continue" }, { label: c.again, id: "again" }] : [{ label: c.again, id: "again" }],
    });
  }
}
