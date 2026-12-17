import { Audio3D } from "../engine/audio3d";
import { Hud3D } from "../engine/hud3d";
import { Input } from "../engine/input";
import { Physics, rapier } from "../engine/physics";
import type { Stage } from "../engine/stage";
import type { GradeId } from "../view3d/grade";
import type { World3D } from "../view3d/world";
import { S } from "./text";

export type ChapterId = "c1" | "c2" | "c3" | "c4" | "c5" | "c6" | "c7" | "c8";
export const CHAPTERS: ChapterId[] = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"];

export interface Assist {
  speed: number;
  aim: boolean;
  steer: boolean;
  god: boolean;
  subs: number;
  dither: boolean;
}

/** What a chapter gets to work with. */
export interface Ctx {
  world: World3D;
  hud: Hud3D;
  input: Input;
  audio: Audio3D;
  assist: Assist;
  physics(): Promise<Physics>;
  /** record progress inside the chapter; restarts come back here */
  checkpoint(n: number): void;
  /** the player failed; the chapter is rebuilt from the last checkpoint after a short beat */
  fail(why: string): void;
  /** the chapter is over; carry `data` to the next one */
  done(data?: Record<string, unknown>): void;
  /** carried data from earlier chapters (confessed, evidence, kills…) */
  memory: Record<string, unknown>;
  say(who: keyof ReturnType<typeof S>["names"] | "", text: string, ms?: number): void;
  wait(ms: number): Promise<void>;
  /** true while this chapter instance is still the live one (guards async scripts after a restart) */
  alive(): boolean;
}

export interface Chapter {
  readonly id: ChapterId;
  readonly grade: GradeId;
  /** after this chapter the night goes back to the terminal (M5); the campaign picks up again on "carry on" */
  readonly handover?: boolean;
  /** build the stage for `checkpoint`; scripts may keep running on `ctx` until it is no longer alive */
  start(ctx: Ctx, checkpoint: number): Promise<Stage>;
}

type Factory = () => Promise<Chapter>;

const SAVE = "loe-campaign";
const ASSIST = "loe-assist";

/**
 * Runs the 3D chapters: builds each chapter's stage, presents it on the World3D, keeps checkpoints and the
 * retry/skip loop, owns the pause menu and the assist options. The terminal game only hands over and takes back.
 */
export class Director {
  readonly hud = new Hud3D();
  readonly input: Input;
  readonly audio: Audio3D;
  assist: Assist = { speed: 1, aim: false, steer: true, god: false, subs: 1, dither: true };
  memory: Record<string, unknown> = {};
  active = false;
  private chapter: Chapter | null = null;
  private cp = 0;
  private fails = 0;
  private token = 0;
  /** a chapter's stage is being built: its start() still holds the physics world, so skip/restart must wait */
  private building = false;
  private phys: Physics | null = null;
  private paused = false;
  private failing = false;
  /** called when the last chapter ends, a chapter hands the night to the terminal, or the player quits */
  onExit: ((how: "end" | "quit" | "terminal") => void) | null = null;
  private factories: Partial<Record<ChapterId, Factory>> = {};

  constructor(
    private world: World3D,
    ctx: () => AudioContext | null,
    soundOn: () => boolean,
  ) {
    this.input = new Input(world.canvas);
    this.audio = new Audio3D(ctx, soundOn);
    try {
      Object.assign(this.assist, JSON.parse(localStorage.getItem(ASSIST) ?? "{}"));
    } catch {
      /* ignore */
    }
    this.applyAssist();
    this.hud.onResume = () => this.resume();
    this.hud.onPause = () => this.pause();
    document.addEventListener("pointerlockchange", () => {
      // Esc releases the pointer before any key event reaches us: that is the pause button on desktop
      if (this.active && !this.input.touch && !document.pointerLockElement && this.input.wasLocked) this.pause();
      if (document.pointerLockElement) this.input.wasLocked = true;
    });
  }

  register(id: ChapterId, f: Factory): void {
    this.factories[id] = f;
  }

  has(id: ChapterId): boolean {
    return !!this.factories[id];
  }

  /** a saved run to continue, if any */
  saved(): { id: ChapterId; cp: number } | null {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) ?? "null") as { id: ChapterId; cp: number; memory?: Record<string, unknown> } | null;
      return s && CHAPTERS.includes(s.id) ? s : null;
    } catch {
      return null;
    }
  }

  async play(id: ChapterId, cp = 0): Promise<void> {
    const f = this.factories[id];
    if (!f) return this.finish();
    this.active = true;
    this.fails = id === this.chapter?.id ? this.fails : 0;
    // loading the chapter's code counts as building: a skip now would race the build below
    this.building = true;
    this.chapter = await f().finally(() => {
      this.building = false;
    });
    this.cp = cp;
    this.save();
    this.hud.show(true);
    this.input.setEnabled(true);
    await this.build(true);
  }

  private async build(withCard: boolean): Promise<void> {
    this.building = true;
    try {
      await this.buildStage(withCard);
    } finally {
      this.building = false;
    }
  }

  private async buildStage(withCard: boolean): Promise<void> {
    const ch = this.chapter;
    if (!ch) return;
    const token = ++this.token;
    this.failing = false;
    this.hud.clear();
    // the old stage still holds the old physics world: retire it first
    this.world.present(null);
    if (this.phys) {
      this.phys.dispose();
      this.phys = null;
    }
    this.world.grade.set(ch.grade, withCard ? 1.5 : 0);
    // touch: use, crouch and jump unless the chapter asks for its own set
    this.input.setTouchButtons([
      { b: "interact", label: "E" },
      { b: "crouch", label: "▼" },
      { b: "jump", label: "▲" },
    ]);
    const ctx = this.ctx(token);
    const stage = await ch.start(ctx, this.cp);
    if (token !== this.token) {
      stage.dispose();
      return;
    }
    this.world.present(stage);
    void this.hud.fade(0, withCard ? 0.9 : 0.5);
  }

  private ctx(token: number): Ctx {
    const alive = () => token === this.token && this.active;
    return {
      world: this.world,
      hud: this.hud,
      input: this.input,
      audio: this.audio,
      assist: this.assist,
      memory: this.memory,
      physics: async () => {
        if (!this.phys) this.phys = new Physics(await rapier());
        return this.phys;
      },
      checkpoint: (n) => {
        if (!alive()) return;
        this.cp = n;
        this.fails = 0;
        this.save();
      },
      fail: (why) => {
        if (!alive() || this.failing) return;
        if (this.assist.god) return;
        this.failing = true;
        this.fails++;
        this.hud.say("", why, 1600);
        this.hud.flash("#a00", 300);
        void this.hud.fade(1, 0.9).then(async () => {
          if (!alive()) return;
          await this.build(false);
          void this.hud.fade(0, 0.6);
          if (this.fails >= 3) this.hud.say("", S().ui.offerSkip, 5000);
        });
      },
      done: (data) => {
        if (!alive()) return;
        Object.assign(this.memory, data ?? {});
        void this.next();
      },
      say: (who, text, ms) => this.hud.say(who ? S().names[who] : "", text, ms, who === "haruki" ? "phone" : who === "cop" ? "cop" : ""),
      wait: (ms) => new Promise((r) => setTimeout(r, ms / Math.max(0.3, this.assist.speed))),
      alive,
    };
  }

  private async next(): Promise<void> {
    const i = CHAPTERS.indexOf(this.chapter?.id ?? "c1");
    const nx = CHAPTERS[i + 1];
    this.token++;
    if (this.chapter?.handover) return this.finish("terminal");
    if (!nx || !this.factories[nx]) return this.finish();
    await this.play(nx, 0);
  }

  private finish(how: "end" | "terminal" = "end"): void {
    this.token++;
    this.active = false;
    this.chapter = null;
    this.input.setEnabled(false);
    this.hud.clear();
    this.hud.show(false);
    this.world.present(null);
    this.world.grade.set("room", 0);
    this.phys?.dispose();
    this.phys = null;
    try {
      localStorage.removeItem(SAVE);
    } catch {
      /* ignore */
    }
    this.onExit?.(how);
  }

  restart(): void {
    if (!this.active || this.building) return;
    this.resume();
    void this.hud.fade(1, 0.3).then(async () => {
      await this.build(false);
      void this.hud.fade(0, 0.4);
    });
  }

  skip(): void {
    if (!this.active || this.building) return;
    this.resume();
    void this.next();
  }

  pause(): void {
    if (!this.active || this.paused) return;
    this.paused = true;
    this.world.timeScale = 0;
    this.showPause();
  }

  private showPause(): void {
    const u = S().ui;
    const a = this.assist;
    const speeds = [1, 0.8, 0.6];
    const toggle = (k: "aim" | "steer" | "god" | "dither") => () => {
      a[k] = !a[k];
      this.applyAssist();
      this.showPause();
    };
    this.hud.pause(u.paused, u.pausedMsg, [
      { label: u.resume, act: () => this.resume() },
      { label: u.restart, act: () => this.restart() },
      { label: u.skip, act: () => this.skip() },
      {
        label: u.assistSpeed(Math.round(a.speed * 100)),
        act: () => {
          a.speed = speeds[(speeds.indexOf(a.speed) + 1) % speeds.length] ?? 1;
          this.applyAssist();
          this.showPause();
        },
      },
      { label: u.assistAim(a.aim), pressed: a.aim, act: toggle("aim") },
      { label: u.assistSteer(a.steer), pressed: a.steer, act: toggle("steer") },
      { label: u.assistGod(a.god), pressed: a.god, act: toggle("god") },
      {
        label: u.subSize(Math.round(a.subs * 100)),
        act: () => {
          a.subs = a.subs >= 2 ? 1 : a.subs + 0.5;
          this.applyAssist();
          this.showPause();
        },
      },
      { label: u.dither(a.dither), pressed: a.dither, act: toggle("dither") },
    ]);
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.world.timeScale = this.assist.speed;
    this.hud.pause(null);
    // the interview's shell keeps the keyboard; everything else wants the pointer back
    if (this.hud.shellOn) this.hud.shellFocus();
    else this.input.lock();
  }

  get isPaused(): boolean {
    return this.paused;
  }

  private applyAssist(): void {
    this.world.timeScale = this.paused ? 0 : this.assist.speed;
    this.world.grade.noDither = !this.assist.dither;
    this.hud.root.style.setProperty("--sub", String(this.assist.subs));
    try {
      localStorage.setItem(ASSIST, JSON.stringify(this.assist));
    } catch {
      /* ignore */
    }
  }

  private save(): void {
    try {
      localStorage.setItem(SAVE, JSON.stringify({ id: this.chapter?.id, cp: this.cp, memory: this.memory }));
    } catch {
      /* ignore */
    }
  }

  /** per frame, from the shell's loop (before the world renders) */
  tick(dtMs: number): void {
    if (!this.active) return;
    this.input.poll();
    if (this.input.hit("pause") && !this.paused) this.pause();
    if (this.input.hit("reload") && this.input.reloadRestarts && !this.paused) this.restart();
    this.hud.tick(this.paused ? 0 : dtMs * this.assist.speed);
    this.hud.hint(!this.input.touch && !this.input.locked && !this.paused ? S().ui.clickToLook : "");
  }

  /** after the world rendered: clear per-frame input */
  endFrame(): void {
    if (this.active) this.input.endFrame();
  }
}
