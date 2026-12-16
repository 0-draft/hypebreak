/**
 * C8's HUD takeover: the moment the player leaves the cell block the game turns into a live-service shooter and
 * its HUD slides in from the edges. Brand and season top left, battle pass top centre, kill feed top right, daily
 * challenge under it, health bottom left, weapon and ammo bottom right, the HYPE meter above the ammo, a boss bar.
 * Its own DOM layer so the chapter can take it away whole. Hit markers and the damage arc live here too.
 */

const CSS = `
.wz { position: fixed; inset: 0; pointer-events: none; z-index: 21; font-family: "Inter", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif; color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.8); --acc: #ffe14d; }
.wz > * { position: absolute; transition: transform .7s cubic-bezier(.2,.9,.2,1.1), opacity .5s; }
.wz.off > .tl { transform: translateX(-120%); } .wz.off > .tr { transform: translateX(120%); }
.wz.off > .tc { transform: translateY(-160%); } .wz.off > .bl { transform: translateX(-120%); } .wz.off > .br { transform: translateX(120%); }
.wz .tl { left: 18px; top: 14px; }
.wz .brand { font: 900 italic 22px/1 "Inter", system-ui, sans-serif; letter-spacing: .02em; background: linear-gradient(90deg, #fff, var(--acc)); -webkit-background-clip: text; background-clip: text; color: transparent; }
.wz .season { font-size: 11px; letter-spacing: .25em; color: var(--acc); margin-top: 4px; }
.wz .tc { left: 50%; top: 14px; margin-left: -160px; width: 320px; text-align: center; font-size: 11px; letter-spacing: .14em; }
.wz .pass i { display: block; height: 6px; margin-top: 4px; background: rgba(255,255,255,.18); transform: skewX(-20deg); }
.wz .pass u { display: block; height: 100%; width: 0; background: linear-gradient(90deg, #ff4fd8, var(--acc)); transition: width .3s; }
.wz .boss { margin-top: 12px; display: none; }
.wz .boss.on { display: block; }
.wz .boss i { display: block; height: 8px; margin-top: 4px; background: rgba(255,255,255,.18); }
.wz .boss u { display: block; height: 100%; width: 100%; background: #ff3b3b; transition: width .15s; }
.wz .tr { right: 18px; top: 14px; width: 330px; text-align: right; font-size: 12px; }
.wz .feed div { margin: 0 0 4px; padding: 3px 8px; background: rgba(0,0,0,.45); display: inline-block; animation: wzin .25s ease-out; }
.wz .feed b { color: var(--acc); }
.wz .daily { margin-top: 10px; font-size: 11px; letter-spacing: .04em; opacity: .9; }
.wz .daily.done { color: var(--acc); }
.wz .bl { left: 18px; bottom: 18px; width: 240px; }
.wz .hp { font: 800 30px/1 "Inter", system-ui, sans-serif; }
.wz .hp i { display: block; height: 8px; margin-top: 6px; background: rgba(255,255,255,.18); transform: skewX(-20deg); }
.wz .hp u { display: block; height: 100%; width: 100%; background: #fff; transition: width .15s; }
.wz .hp.low u { background: #ff4a4a; }
.wz .br { right: 18px; bottom: 18px; text-align: right; }
.wz .wpn { font: 700 13px "JetBrains Mono", ui-monospace, monospace; letter-spacing: .06em; color: var(--acc); }
.wz .ammo { font: 800 34px/1 "Inter", system-ui, sans-serif; } .wz .ammo small { font-size: 16px; opacity: .6; }
.wz .hype { margin-bottom: 10px; font-size: 11px; letter-spacing: .2em; }
.wz .hype i { display: block; width: 180px; height: 6px; margin: 4px 0 0 auto; background: rgba(255,255,255,.18); }
.wz .hype u { display: block; height: 100%; width: 0; background: #ff4fd8; transition: width .2s; }
.wz .hype.ready u { background: var(--acc); box-shadow: 0 0 12px var(--acc); }
.wz .hit { left: 50%; top: 50%; width: 26px; height: 26px; margin: -13px; opacity: 0; transition: none; }
.wz .hit::before, .wz .hit::after { content: ""; position: absolute; left: 50%; top: 50%; width: 30px; height: 2px; margin: -1px -15px; background: #fff; transform: rotate(45deg); box-shadow: 0 0 2px #000; }
.wz .hit::after { transform: rotate(-45deg); }
.wz .hit.kill::before, .wz .hit.kill::after { background: #ff3b3b; }
.wz .dmg { left: 50%; top: 50%; width: 46vh; height: 46vh; margin: -23vh; border-radius: 50%; opacity: 0; transition: opacity .6s; border-top: 6px solid rgba(255,40,40,.85); }
.wz .big { left: 50%; top: 30%; transform: translateX(-50%); font: 900 italic clamp(22px, 4vw, 44px)/1 "Inter", system-ui, sans-serif; color: var(--acc); opacity: 0; transition: opacity .3s; white-space: nowrap; }
.wz .big.on { opacity: 1; }
.wz .xhair { left: 50%; top: 50%; width: 0; height: 0; transition: none; }
.wz .xhair span { position: absolute; background: #fff; box-shadow: 0 0 2px #000; }
.wz .xhair .h { width: 8px; height: 2px; margin-top: -1px; } .wz .xhair .v { width: 2px; height: 8px; margin-left: -1px; }
@keyframes wzin { from { transform: translateX(30px); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .wz > * { transition: none; } .wz .feed div { animation: none; } }
`;

export class WarzoneHud {
  readonly root: HTMLDivElement;
  private q = <T extends HTMLElement>(s: string): T => this.root.querySelector(s) as T;
  private hitT = 0;
  private bigT = 0;

  constructor(brand: string, season: string) {
    if (!document.getElementById("wz-css")) {
      const st = document.createElement("style");
      st.id = "wz-css";
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    const r = document.createElement("div");
    r.className = "wz off";
    r.innerHTML = `
      <div class="tl"><div class="brand"></div><div class="season"></div></div>
      <div class="tc"><div class="pass"><span></span><i><u></u></i></div><div class="boss"><span></span><i><u></u></i></div></div>
      <div class="tr"><div class="feed" aria-live="polite"></div><div class="daily"></div></div>
      <div class="bl"><div class="hp"><span>100</span><i><u></u></i></div></div>
      <div class="br"><div class="hype"><span></span><i><u></u></i></div><div class="wpn"></div><div class="ammo"></div></div>
      <div class="xhair"><span class="h"></span><span class="h"></span><span class="v"></span><span class="v"></span></div>
      <div class="hit"></div><div class="dmg"></div><div class="big"></div>`;
    (r.querySelector(".brand") as HTMLElement).textContent = brand;
    (r.querySelector(".season") as HTMLElement).textContent = season;
    document.body.appendChild(r);
    this.root = r;
  }

  /** slide everything in (or out) */
  show(on: boolean): void {
    // a frame later, so the transition runs from the off-screen state
    requestAnimationFrame(() => this.root.classList.toggle("off", !on));
  }

  pass(label: string, frac: number): void {
    this.q(".pass span").textContent = label;
    this.q(".pass u").style.width = `${Math.round(frac * 100)}%`;
  }

  boss(label: string | null, frac = 1): void {
    this.q(".boss").classList.toggle("on", !!label);
    if (label) {
      this.q(".boss span").textContent = label;
      this.q(".boss u").style.width = `${Math.max(0, frac) * 100}%`;
    }
  }

  feed(html: string): void {
    const f = this.q(".feed");
    const d = document.createElement("div");
    d.innerHTML = html;
    f.prepend(d, document.createElement("br"));
    while (f.childElementCount > 10) f.lastElementChild?.remove();
    setTimeout(() => {
      d.nextElementSibling?.remove();
      d.remove();
    }, 6000);
  }

  daily(text: string, done: boolean): void {
    const d = this.q(".daily");
    d.textContent = text;
    d.classList.toggle("done", done);
  }

  health(v: number): void {
    this.q(".hp span").textContent = String(Math.max(0, Math.round(v)));
    this.q(".hp u").style.width = `${Math.max(0, v)}%`;
    this.q(".hp").classList.toggle("low", v < 35);
  }

  weapon(name: string, mag: number, spare: number | string, reloading: string | null): void {
    this.q(".wpn").textContent = reloading ? `${name} · ${reloading}` : name;
    this.q(".ammo").innerHTML = `${mag} <small>/ ${spare}</small>`;
  }

  hype(label: string, frac: number, ready: boolean): void {
    this.q(".hype span").textContent = label;
    this.q(".hype u").style.width = `${Math.round(Math.min(1, frac) * 100)}%`;
    this.q(".hype").classList.toggle("ready", ready);
  }

  /** the crosshair opens with spread (pixels from the centre) */
  spread(px: number, visible: boolean): void {
    const x = this.q(".xhair");
    x.style.opacity = visible ? "1" : "0";
    const [a, b, c, d] = Array.from(x.children) as HTMLElement[];
    const g = 4 + px;
    if (a && b && c && d) {
      a.style.transform = `translate(${-g - 8}px, 0)`;
      b.style.transform = `translate(${g}px, 0)`;
      c.style.transform = `translate(0, ${-g - 8}px)`;
      d.style.transform = `translate(0, ${g}px)`;
    }
  }

  hitmark(kill: boolean): void {
    const h = this.q(".hit");
    h.classList.toggle("kill", kill);
    h.style.opacity = "1";
    this.hitT = kill ? 0.35 : 0.16;
  }

  /** a red arc pointing where the damage came from (radians, 0 = straight ahead, clockwise) */
  damage(angle: number): void {
    const d = this.q(".dmg");
    d.style.transition = "none";
    d.style.transform = `rotate(${angle}rad)`;
    d.style.opacity = "1";
    requestAnimationFrame(() => {
      d.style.transition = "";
      d.style.opacity = "0";
    });
  }

  big(text: string, ms = 1600): void {
    const b = this.q(".big");
    b.textContent = text;
    b.classList.add("on");
    this.bigT = ms / 1000;
  }

  tick(dt: number): void {
    if (this.hitT > 0) {
      this.hitT -= dt;
      if (this.hitT <= 0) this.q(".hit").style.opacity = "0";
    }
    if (this.bigT > 0) {
      this.bigT -= dt;
      if (this.bigT <= 0) this.q(".big").classList.remove("on");
    }
  }

  dispose(): void {
    this.root.remove();
  }
}
