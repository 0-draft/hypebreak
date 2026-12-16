/**
 * One input layer for the 3D chapters: keyboard + mouse (pointer lock), touch (virtual stick + look pad + buttons)
 * and gamepads all feed the same action state. Chapters read `move`, `look` and the buttons; nothing else touches DOM events.
 */

export type Button = "jump" | "crouch" | "interact" | "fire" | "aim" | "reload" | "sprint" | "brake" | "pause" | "skip" | "swap" | "special";

type Dir = "up" | "down" | "left" | "right" | "turnL" | "turnR";
const DEFAULT_KEYS: Record<string, Button | Dir> = {
  KeyW: "up",
  ArrowUp: "up",
  KeyS: "down",
  ArrowDown: "down",
  KeyA: "left",
  // arrows turn instead of strafing, so the whole game can be played on a keyboard alone
  ArrowLeft: "turnL",
  KeyD: "right",
  ArrowRight: "turnR",
  Space: "jump",
  KeyC: "crouch",
  ControlLeft: "crouch",
  KeyE: "interact",
  KeyF: "interact",
  KeyR: "reload",
  KeyQ: "swap",
  KeyX: "special",
  ShiftLeft: "sprint",
  ShiftRight: "sprint",
  Escape: "pause",
  Tab: "skip",
};

export interface InputOptions {
  /** mouse sensitivity, radians per pixel */
  sens?: number;
  invertY?: boolean;
}

export class Input {
  /** -1..1 on each axis; x = strafe right, y = forward */
  readonly move = { x: 0, y: 0 };
  /** accumulated look delta since the last frame (radians) */
  readonly look = { x: 0, y: 0 };
  private held = new Set<Button>();
  private pressed = new Set<Button>();
  private dirs = { up: false, down: false, left: false, right: false, turnL: false, turnR: false };
  private touchMove = { x: 0, y: 0, active: false };
  enabled = false;
  sens = 0.0022;
  invertY = false;
  /** whether the pointer is captured (desktop) — chapters show a "click to look" hint otherwise */
  locked = false;
  touch = matchMedia("(pointer: coarse)").matches;
  private keys = { ...DEFAULT_KEYS };
  /** the pointer has been captured at least once (so losing it means Esc, not "never clicked") */
  wasLocked = false;
  /** R restarts the checkpoint, except where it reloads a weapon */
  reloadRestarts = true;
  private ui: HTMLElement | null = null;
  private padIndex: number | null = null;

  constructor(private el: HTMLElement) {
    addEventListener("keydown", this.onKey, true);
    addEventListener("keyup", this.onKey, true);
    el.addEventListener("mousedown", this.onMouseDown);
    addEventListener("mouseup", this.onMouseUp);
    // the wheel swaps weapons (only while the pointer is ours)
    el.addEventListener(
      "wheel",
      (e) => {
        if (!this.enabled || !this.locked || Math.abs(e.deltaY) < 4) return;
        this.pressed.add("swap");
      },
      { passive: true },
    );
    addEventListener("mousemove", this.onMouseMove);
    document.addEventListener("pointerlockchange", () => {
      this.locked = document.pointerLockElement === this.el;
    });
    addEventListener("gamepadconnected", (e) => (this.padIndex = (e as GamepadEvent).gamepad.index));
    addEventListener("blur", () => this.clear());
    try {
      const saved = JSON.parse(localStorage.getItem("loe-input") ?? "{}") as InputOptions;
      if (saved.sens) this.sens = saved.sens;
      if (saved.invertY) this.invertY = true;
    } catch {
      /* ignore */
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.clear();
    if (!on && document.pointerLockElement) document.exitPointerLock();
    this.showTouch(on && this.touch);
  }

  /** request pointer lock (must run inside a user gesture) */
  lock(): void {
    if (this.touch || document.pointerLockElement === this.el) return;
    // raw input when available: no OS acceleration on the look
    const p = (this.el.requestPointerLock as (o?: { unadjustedMovement?: boolean }) => Promise<void> | void).call(this.el, { unadjustedMovement: true });
    // retry without raw input where unsupported; a refusal (no user gesture, document not focused) is not an error
    const retry = (): void => {
      const q = this.el.requestPointerLock() as Promise<void> | void;
      if (q && typeof q.catch === "function") q.catch(() => undefined);
    };
    if (p && typeof (p as Promise<void>).catch === "function") (p as Promise<void>).catch(retry);
  }

  down(b: Button): boolean {
    return this.held.has(b);
  }
  /** true once per press */
  hit(b: Button): boolean {
    if (!this.pressed.has(b)) return false;
    this.pressed.delete(b);
    return true;
  }
  /** call at the end of each frame */
  endFrame(): void {
    this.look.x = 0;
    this.look.y = 0;
    this.pressed.clear();
  }
  /** call at the start of each frame: folds keys, touch and gamepad into `move` */
  poll(): void {
    // keyboard turning: about 130°/s at 60 fps
    this.look.x += ((this.dirs.turnR ? 1 : 0) - (this.dirs.turnL ? 1 : 0)) * 0.038;
    let x = (this.dirs.right ? 1 : 0) - (this.dirs.left ? 1 : 0);
    let y = (this.dirs.up ? 1 : 0) - (this.dirs.down ? 1 : 0);
    if (this.touchMove.active) {
      x = this.touchMove.x;
      y = this.touchMove.y;
    }
    const pad = this.padIndex != null ? navigator.getGamepads?.()[this.padIndex] : null;
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : v);
      const lx = dz(pad.axes[0] ?? 0);
      const ly = dz(pad.axes[1] ?? 0);
      if (lx || ly) {
        x = lx;
        y = -ly;
      }
      const rx = dz(pad.axes[2] ?? 0);
      const ry = dz(pad.axes[3] ?? 0);
      this.look.x += rx * 0.045;
      this.look.y += ry * 0.045 * (this.invertY ? -1 : 1);
      const map: [number, Button][] = [
        [0, "jump"],
        [1, "crouch"],
        [2, "interact"],
        [3, "reload"],
        [4, "swap"],
        [5, "special"],
        [7, "fire"],
        [6, "aim"],
        [10, "sprint"],
        [9, "pause"],
      ];
      for (const [i, b] of map) {
        const on = !!pad.buttons[i]?.pressed;
        if (on && !this.held.has(b)) this.pressed.add(b);
        if (on) this.held.add(b);
        else if (this.padHeld.has(b)) this.held.delete(b);
        if (on) this.padHeld.add(b);
        else this.padHeld.delete(b);
      }
    }
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    this.move.x = x;
    this.move.y = y;
  }
  private padHeld = new Set<Button>();

  private clear(): void {
    this.held.clear();
    this.pressed.clear();
    this.dirs = { up: false, down: false, left: false, right: false, turnL: false, turnR: false };
    this.move.x = this.move.y = 0;
  }

  private onKey = (e: KeyboardEvent): void => {
    if (!this.enabled) return;
    const a = this.keys[e.code];
    if (!a) return;
    // the game's own text input must not see these while a 3D chapter runs
    e.preventDefault();
    e.stopPropagation();
    const on = e.type === "keydown";
    if (a === "up" || a === "down" || a === "left" || a === "right" || a === "turnL" || a === "turnR") {
      this.dirs[a] = on;
      return;
    }
    if (on && !e.repeat) this.pressed.add(a);
    if (on) this.held.add(a);
    else this.held.delete(a);
  };
  private onMouseDown = (e: MouseEvent): void => {
    if (!this.enabled || this.touch) return;
    if (!this.locked) {
      this.lock();
      return;
    }
    const b: Button = e.button === 2 ? "aim" : "fire";
    this.pressed.add(b);
    this.held.add(b);
  };
  private onMouseUp = (e: MouseEvent): void => {
    this.held.delete(e.button === 2 ? "aim" : "fire");
  };
  private onMouseMove = (e: MouseEvent): void => {
    if (!this.enabled || !this.locked) return;
    this.look.x += e.movementX * this.sens;
    this.look.y += e.movementY * this.sens * (this.invertY ? -1 : 1);
  };

  /* ---------------- touch ---------------- */

  /** buttons shown on touch screens; chapters pick which ones make sense */
  setTouchButtons(list: { b: Button; label: string }[]): void {
    if (!this.ui) return;
    const bar = this.ui.querySelector(".tbtns") as HTMLElement;
    bar.replaceChildren();
    for (const { b, label } of list) {
      const el = document.createElement("button");
      el.className = "tbtn";
      el.textContent = label;
      el.setAttribute("aria-label", label);
      const on = (ev: Event) => {
        ev.preventDefault();
        this.pressed.add(b);
        this.held.add(b);
      };
      const off = (ev: Event) => {
        ev.preventDefault();
        this.held.delete(b);
      };
      el.addEventListener("touchstart", on, { passive: false });
      el.addEventListener("touchend", off, { passive: false });
      el.addEventListener("touchcancel", off, { passive: false });
      bar.appendChild(el);
    }
  }

  private showTouch(on: boolean): void {
    if (!on) {
      this.ui?.remove();
      this.ui = null;
      return;
    }
    if (this.ui) return;
    const ui = document.createElement("div");
    ui.className = "touchui";
    ui.innerHTML = `<div class="tstick"><div class="tknob"></div></div><div class="tlook"></div><div class="tbtns"></div>`;
    document.body.appendChild(ui);
    this.ui = ui;
    const stick = ui.querySelector(".tstick") as HTMLElement;
    const knob = ui.querySelector(".tknob") as HTMLElement;
    const lookPad = ui.querySelector(".tlook") as HTMLElement;
    let stickId: number | null = null;
    let cx = 0;
    let cy = 0;
    const R = 52;
    stick.addEventListener(
      "touchstart",
      (e) => {
        e.preventDefault();
        const t = e.changedTouches[0];
        if (!t) return;
        stickId = t.identifier;
        const r = stick.getBoundingClientRect();
        cx = r.left + r.width / 2;
        cy = r.top + r.height / 2;
        this.touchMove.active = true;
        moveStick(t.clientX, t.clientY);
      },
      { passive: false },
    );
    const moveStick = (x: number, y: number) => {
      let dx = x - cx;
      let dy = y - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        dx = (dx / d) * R;
        dy = (dy / d) * R;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.touchMove.x = dx / R;
      this.touchMove.y = -dy / R;
      // past 85% of the throw counts as sprint
      if (Math.hypot(dx, dy) / R > 0.92) this.held.add("sprint");
      else this.held.delete("sprint");
    };
    let lookId: number | null = null;
    let lx = 0;
    let ly = 0;
    lookPad.addEventListener(
      "touchstart",
      (e) => {
        e.preventDefault();
        const t = e.changedTouches[0];
        if (!t) return;
        lookId = t.identifier;
        lx = t.clientX;
        ly = t.clientY;
      },
      { passive: false },
    );
    addEventListener(
      "touchmove",
      (e) => {
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === stickId) moveStick(t.clientX, t.clientY);
          if (t.identifier === lookId) {
            this.look.x += (t.clientX - lx) * 0.006;
            this.look.y += (t.clientY - ly) * 0.006 * (this.invertY ? -1 : 1);
            lx = t.clientX;
            ly = t.clientY;
          }
        }
      },
      { passive: false },
    );
    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === stickId) {
          stickId = null;
          this.touchMove = { x: 0, y: 0, active: false };
          knob.style.transform = "";
          this.held.delete("sprint");
        }
        if (t.identifier === lookId) lookId = null;
      }
    };
    addEventListener("touchend", end);
    addEventListener("touchcancel", end);
  }
}
