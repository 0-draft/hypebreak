import { gsap } from "gsap";
import { BlendFunction, BloomEffect, ChromaticAberrationEffect, EffectComposer, EffectPass, NoiseEffect, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import {
  CanvasTexture,
  Color,
  HalfFloatType,
  LinearFilter,
  type Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  NoColorSpace,
  type Object3D,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Scene,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { EraId } from "../game/era";
import { buildCity, type City } from "./city";
import type { Stage } from "../engine/stage";
import { GradeEffect } from "./grade";
import { bakedMaterial, screenMaterial, uni } from "./materials";

/** Physical display sizes (m) per era, mirrored from scripts/blender/room.py SCREENS. */
export const SCREENS: Record<EraId, { main: [number, number]; side: [number, number]; crt: boolean }> = {
  "2026": { main: [0.62, 0.3875], side: [0.3, 0.48], crt: false },
  "2016": { main: [0.6, 0.3375], side: [0.29, 0.465], crt: false },
  "2008": { main: [0.47, 0.294], side: [0.25, 0.4], crt: false },
  "1999": { main: [0.36, 0.27], side: [0.24, 0.18], crt: true },
};

export type View = "screen" | "desk" | "window" | "room" | "title" | "outside";
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** where each screen's picture lives inside the shared UI canvas (logical px) */
export interface CanvasLayout {
  w: number;
  h: number;
  main: Rect;
  side: Rect | null;
}
export type Hit = { kind: "screen"; x: number; y: number } | { kind: "object"; name: string } | null;

const EYE = new Vector3(0, 1.18, 0.55);
const BASE = import.meta.env.BASE_URL;

interface Pose {
  pos: Vector3;
  look: Vector3;
  fov: number;
}

/**
 * The 3D room. Owns the WebGL renderer behind (or instead of) the Pixi canvas, the camera rig, the baked room,
 * the city outside and the post-processing. It never touches the game; main.ts forwards game events to it.
 */
export class World3D {
  readonly renderer: WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(48, 1, 0.02, 4000);
  private renderPass: RenderPass;
  private effectPass: EffectPass;
  readonly grade = new GradeEffect();
  private stage: Stage | null = null;
  private composer: EffectComposer;
  private bloom: BloomEffect;
  private chroma: ChromaticAberrationEffect;
  private city: City;
  private baked: ReturnType<typeof bakedMaterial> | null = null;
  private screens: { main?: Mesh; side?: Mesh; phone?: Mesh } = {};
  private screenMats: { main: ReturnType<typeof screenMaterial>; side: ReturnType<typeof screenMaterial> };
  private uiTex: CanvasTexture;
  private dyn = new Map<string, Object3D>();
  private leds: Mesh[] = [];
  private ray = new Raycaster();
  private pickables: Object3D[] = [];
  private t = 0;
  private quality: "high" | "low";
  /** software rasteriser (CI): the room renders at a low rate so the game itself keeps its frame budget */
  private soft = false;
  private skip = 0;
  readonly ready: Promise<void>;
  loaded = false;

  // world state driven by the game
  private heat = 0;
  private alarm = 0;
  private dawn = 0;
  private dawnTarget = 0;
  private flash = 0;
  private lampOn = 1;
  private monitorOn = 1;
  private era: EraId;
  private phosphor = new Color();
  private phoneBuzz = 0;
  private phoneLit = 0;
  private routerFlash = 0;
  private clockMin = 0;
  private shakeAmp = 0;

  // camera rig
  view: View = "title";
  private pose: Pose = { pos: new Vector3(), look: new Vector3(), fov: 48 };
  private from: Pose | null = null;
  private blend = 1;
  private blendDur = 1;
  private parallax = new Vector2();
  private parallaxTarget = new Vector2();
  private screenPose: Pose | null = null;
  private calm = 0;
  private roomRoot: Object3D | null = null;

  constructor(
    host: HTMLElement,
    ui: HTMLCanvasElement,
    era: EraId,
    phosphor: number,
  ) {
    this.era = era;
    this.phosphor.setHex(phosphor);
    const soft = isSoftwareGL();
    this.quality = soft || matchMedia("(max-width: 820px)").matches ? "low" : "high";
    this.renderer = new WebGLRenderer({ antialias: false, powerPreference: "high-performance", stencil: false, depth: true });
    this.soft = soft;
    this.renderer.setPixelRatio(soft ? 0.5 : Math.min(devicePixelRatio, this.quality === "high" ? 2 : 1.5));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.canvas = this.renderer.domElement;
    this.canvas.id = "world";
    host.prepend(this.canvas);

    this.composer = new EffectComposer(this.renderer, { frameBufferType: HalfFloatType, multisampling: soft ? 0 : 4 });
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.55, luminanceSmoothing: 0.25, intensity: 0.9, radius: 0.7 });
    this.chroma = new ChromaticAberrationEffect({ offset: new Vector2(0, 0), radialModulation: true, modulationOffset: 0.3 });
    const grain = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
    grain.blendMode.opacity.value = 0.12;
    const vignette = new VignetteEffect({ offset: 0.32, darkness: 0.62 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
    this.effectPass = soft ? new EffectPass(this.camera, tone, this.grade) : new EffectPass(this.camera, this.bloom, this.chroma, grain, vignette, tone, this.grade);
    this.composer.addPass(this.effectPass);

    this.uiTex = new CanvasTexture(ui);
    this.uiTex.colorSpace = SRGBColorSpace;
    this.uiTex.generateMipmaps = false;
    this.uiTex.minFilter = LinearFilter;
    this.uiTex.magFilter = LinearFilter;
    this.uiTex.flipY = false;
    const crt = SCREENS[era].crt;
    this.screenMats = { main: screenMaterial(this.uiTex, crt), side: screenMaterial(this.uiTex, crt) };
    for (const m of [this.screenMats.main, this.screenMats.side]) (uni(m, "uTint").value as Color).copy(this.phosphor);

    this.city = buildCity();
    this.scene.add(this.city.group);
    this.ready = this.load().then(() => {
      this.loaded = true;
    });
    this.setView("outside", 0);
  }

  private async load(): Promise<void> {
    const dir = `${BASE}3d/${this.era}/`;
    const tl = new TextureLoader();
    const tex = (f: string, srgb: boolean): Promise<Texture> =>
      tl.loadAsync(dir + f).then((t) => {
        t.flipY = false;
        t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
        t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        return t;
      });
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const [meta, gltf, albedo, light] = await Promise.all([
      fetch(dir + "bake.json").then((r) => r.json() as Promise<{ light_max: [number, number, number] }>),
      loader.loadAsync(dir + "room.glb"),
      tex("albedo.webp", true),
      tex("light.webp", false),
    ]);
    this.baked = bakedMaterial(albedo, light, meta.light_max);
    const root = gltf.scene;
    root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      const n = nameOf(m);
      if (n === "screen_main" || n === "screen_side") {
        m.material = n === "screen_main" ? this.screenMats.main : this.screenMats.side;
        this.screens[n === "screen_main" ? "main" : "side"] = m;
        this.pickables.push(m);
      } else if (n === "screen_phone") {
        m.material = new MeshBasicMaterial({ color: new Color(0, 0, 0) });
        this.screens.phone = m;
      } else if (n.startsWith("led_")) {
        const src = m.material as MeshBasicMaterial & { emissive?: Color };
        const c = src.emissive ? src.emissive.clone() : new Color(0.2, 1, 0.4);
        m.material = new MeshBasicMaterial({ color: c.multiplyScalar(3) });
        m.userData.base = c.clone();
        this.leds.push(m);
      } else {
        m.material = this.baked as Material;
      }
      if (n.startsWith("dyn_")) {
        this.dyn.set(n, m);
        m.userData.rest = { pos: m.position.clone(), rot: m.quaternion.clone(), scale: m.scale.clone() };
        if (n === "dyn_cat" || n === "dyn_phone" || n === "dyn_router") this.pickables.push(m);
      }
    });
    this.scene.add(root);
    this.roomRoot = root;
    // the phone's screen rides along when it buzzes
    const ph = this.dyn.get("dyn_phone");
    if (ph && this.screens.phone) ph.attach(this.screens.phone);
    this.applyLights(true);
    // compile every shader up front so the first fly-in doesn't hitch
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  /* ---------------- layout ---------------- */

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.stage && this.stage.camera !== this.camera) {
      this.stage.camera.aspect = w / h;
      this.stage.camera.updateProjectionMatrix();
    }
    this.stage?.resize?.(w, h);
    this.screenPose = null;
    if (this.view === "screen") this.setView("screen", 0);
  }

  /** Corners of a screen mesh in world space: bottom-left, bottom-right, top-right, top-left as seen from the front. */
  private corners(which: "main" | "side"): Vector3[] {
    const m = this.screens[which];
    if (!m) return [];
    m.updateWorldMatrix(true, false);
    const pos = m.geometry.getAttribute("position");
    const uv = m.geometry.getAttribute("uv");
    if (!uv) return [];
    // glTF flips V: Blender's bottom row (v = 0) arrives as v = 1
    const want: [number, number][] = [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ];
    return want.map(([u, v]) => {
      let best = 0;
      let bd = Infinity;
      for (let i = 0; i < uv.count; i++) {
        const d = Math.abs(uv.getX(i) - u) + Math.abs(uv.getY(i) - v);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return new Vector3().fromBufferAttribute(pos, best).applyMatrix4(m.matrixWorld);
    });
  }

  /**
   * The seated pose that fits both screens into the viewport, and the on-screen pixel rectangles they then cover.
   * main.ts sizes the UI canvas from these so terminal text lands on the screen at its native size.
   */
  fitScreens(w: number, h: number): { main: Rect; side: Rect | null } | null {
    if (!this.screens.main) return null;
    const pts = [...this.corners("main"), ...this.corners("side")];
    const centre = pts.reduce((a, p) => a.add(p), new Vector3()).multiplyScalar(1 / pts.length);
    const cam = new PerspectiveCamera(this.camera.fov, w / h, 0.02, 100);
    // look slightly down at the screens from eye height, then back off until they fit
    const dir = new Vector3(centre.x - EYE.x * 0.4, centre.y - EYE.y, centre.z - EYE.z).normalize();
    let lo = 0.3;
    let hi = 3;
    for (let i = 0; i < 24; i++) {
      const d = (lo + hi) / 2;
      cam.position.copy(centre).addScaledVector(dir, -d);
      cam.lookAt(centre);
      cam.updateMatrixWorld();
      const fits = pts.every((p) => {
        const q = p.clone().project(cam);
        return Math.abs(q.x) < 0.95 && q.y < 0.86 && q.y > -0.9;
      });
      if (fits) hi = d;
      else lo = d;
    }
    cam.position.copy(centre).addScaledVector(dir, -hi);
    cam.lookAt(centre);
    cam.updateMatrixWorld();
    // nudge the picture up a touch: the chips row sits under the monitor
    this.screenPose = { pos: cam.position.clone(), look: centre.clone(), fov: this.camera.fov };
    const rect = (which: "main" | "side"): Rect | null => {
      const c = this.corners(which);
      if (!c.length) return null;
      const s = c.map((p) => {
        const q = p.clone().project(cam);
        return new Vector2((q.x * 0.5 + 0.5) * w, (0.5 - q.y * 0.5) * h);
      });
      const [bl, br, tr, tl] = s as [Vector2, Vector2, Vector2, Vector2];
      // width along the top/bottom edges, height along the sides (the side screen is turned, so use its far edge)
      const ww = Math.max(bl.distanceTo(br), tl.distanceTo(tr));
      const hh = Math.max(bl.distanceTo(tl), br.distanceTo(tr));
      return { x: Math.min(tl.x, bl.x), y: Math.min(tl.y, tr.y), w: ww, h: hh };
    };
    return { main: rect("main") as Rect, side: rect("side") };
  }

  setCanvasLayout(l: CanvasLayout): void {
    const set = (m: ReturnType<typeof screenMaterial>, r: Rect | null) => {
      if (!r) return;
      uni(m, "uRect").value.set(r.x / l.w, r.y / l.h, r.w / l.w, r.h / l.h);
      uni(m, "uRes").value.set(r.w, r.h, 0, 0);
    };
    set(this.screenMats.main, l.main);
    set(this.screenMats.side, l.side);
    this.setIdle(false);
    this.uiTex.dispose();
  }

  /** idle = the locked screen (before sitting down, or when play is drawn flat over the room) */
  setIdle(on: boolean): void {
    uni(this.screenMats.main, "uIdle").value = on ? 1 : 0;
    uni(this.screenMats.side, "uIdle").value = on ? 1 : 0;
  }

  /* ---------------- camera ---------------- */

  private poseFor(v: View): Pose {
    switch (v) {
      case "screen":
        return this.screenPose ?? { pos: EYE.clone(), look: new Vector3(0.1, 1.12, -0.42), fov: 48 };
      case "desk":
        return { pos: new Vector3(0.05, 1.22, 0.42), look: new Vector3(-0.05, 0.74, -0.3), fov: 52 };
      case "window":
        return { pos: new Vector3(0.1, 1.25, 0.3), look: new Vector3(-0.6, 1.95, -3), fov: 50 };
      case "room":
        return { pos: new Vector3(1.0, 1.65, 1.9), look: new Vector3(-0.25, 0.95, -0.45), fov: 62 };
      case "title":
        return { pos: new Vector3(0.9, 1.6, 1.75), look: new Vector3(-0.3, 1.05, -0.5), fov: 58 };
      case "outside":
        return { pos: new Vector3(5.5, 2.6, -16), look: new Vector3(-0.4, 1.4, -1), fov: 42 };
    }
  }

  setView(v: View, seconds = 1.1): void {
    this.view = v;
    this.from = { pos: this.pose.pos.clone(), look: this.pose.look.clone(), fov: this.pose.fov };
    const to = this.poseFor(v);
    if (seconds <= 0 || reduced()) {
      this.pose = to;
      this.from = null;
      this.blend = 1;
      return;
    }
    this.target = to;
    this.blend = 0;
    this.blendDur = seconds;
  }
  private target: Pose | null = null;

  /** mouse position in the window, -1..1; the camera follows it a little (not while typing) */
  look(nx: number, ny: number): void {
    this.parallaxTarget.set(nx, ny);
  }
  typed(): void {
    this.calm = 1.5;
  }

  /* ---------------- picking ---------------- */

  private ndc(clientX: number, clientY: number): Vector2 {
    const r = this.canvas.getBoundingClientRect();
    return new Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  }

  /** what's under the pointer: a point on a screen (in UI canvas px) or a named prop */
  pick(clientX: number, clientY: number, layout: CanvasLayout | null): Hit {
    if (!this.loaded) return null;
    this.ray.setFromCamera(this.ndc(clientX, clientY), this.camera);
    const hits = this.ray.intersectObjects(this.pickables, false);
    const h = hits[0];
    if (!h) return null;
    const n = nameOf(h.object);
    if ((n === "screen_main" || n === "screen_side") && h.uv && layout) {
      const r = n === "screen_main" ? layout.main : layout.side;
      if (!r) return null;
      return { kind: "screen", x: r.x + h.uv.x * r.w, y: r.y + h.uv.y * r.h };
    }
    return { kind: "object", name: n };
  }

  /** UI canvas point → client px (for placing the hidden text input over the prompt) */
  project(x: number, y: number, layout: CanvasLayout): { x: number; y: number } | null {
    const m = this.screens.main;
    if (!m) return null;
    const c = this.corners("main");
    if (c.length < 4) return null;
    const [bl, br, , tl] = c as [Vector3, Vector3, Vector3, Vector3];
    const u = (x - layout.main.x) / layout.main.w;
    const v = (y - layout.main.y) / layout.main.h;
    const p = tl.clone().addScaledVector(br.clone().sub(bl), u).addScaledVector(bl.clone().sub(tl), v);
    p.project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (0.5 - p.y * 0.5) * r.height };
  }

  /* ---------------- game → world ---------------- */

  setHeat(v: number): void {
    this.heat = v;
  }
  /** 0..1 across the night: 0 at the first mission, 1 at the 05:00 all-hands */
  setDawn(v: number, now = false): void {
    this.dawnTarget = v;
    if (now) this.dawn = v;
  }
  setClock(hh: number, mm: number): void {
    this.clockMin = hh * 60 + mm;
  }
  advanceClock(minutes: number): void {
    this.clockMin += minutes;
  }
  phone(lifeMs: number): void {
    this.phoneBuzz = 0.9;
    this.phoneLit = Math.max(this.phoneLit, lifeMs / 1000);
  }
  bounce(): void {
    this.routerFlash = 2.2;
  }
  boss(visible: boolean, looking: boolean): void {
    this.city.setBoss(visible, looking);
  }
  shake(power: number): void {
    if (reduced()) return;
    this.shakeAmp = Math.max(this.shakeAmp, 0.004 + power * 0.01);
  }
  glitch(): void {
    if (reduced()) return;
    gsap.fromTo(uni(this.screenMats.main, "uSplit"), { value: 6 }, { value: 0, duration: 0.45 });
  }
  /** the broadcast: the tower's LED wall and every screen in town show the truth */
  broadcast(lines: string[]): void {
    const c = this.city.wall;
    const g = c.getContext("2d") as CanvasRenderingContext2D;
    g.fillStyle = "#000";
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = `#${this.phosphor.getHexString()}`;
    g.font = "bold 34px 'JetBrains Mono', monospace";
    g.textBaseline = "top";
    let y = 24;
    for (const l of lines) {
      for (const part of wrap(g, l, c.width - 48)) {
        g.fillText(part, 24, y);
        y += 42;
      }
    }
    this.city.refreshWall();
    gsap.to(this, { flash: 1, duration: 1.6, ease: "power2.out" });
  }
  lightsOut(): void {
    gsap.to(this, { lampOn: 0, duration: 0.25, ease: "steps(2)" });
    gsap.to(this, { monitorOn: 0, duration: 0.6, delay: 0.7 });
  }
  lightsOn(): void {
    this.lampOn = 1;
    this.monitorOn = 1;
    this.flash = 0;
    const g = this.city.wall.getContext("2d") as CanvasRenderingContext2D;
    g.fillStyle = "#000";
    g.fillRect(0, 0, this.city.wall.width, this.city.wall.height);
    this.city.refreshWall();
  }

  /* ---------------- frame ---------------- */

  private applyLights(force = false): void {
    if (!this.baked) return;
    // window: cold city glow → warm dawn; with trace, police lights sweep red/blue through the blinds
    const win = new Color(0.2, 0.26, 0.45).lerp(new Color(0.85, 0.6, 0.45), this.dawn).multiplyScalar(0.07 + this.dawn * 0.5);
    if (this.alarm > 0.01 && !reduced()) {
      const s = Math.sin(this.t * 5.5);
      const police = s > 0 ? new Color(1.6, 0.08, 0.06) : new Color(0.1, 0.25, 2.0);
      win.lerp(police.multiplyScalar(Math.abs(s)), this.alarm * 0.85);
    }
    (uni(this.baked, "uWindow").value as Color).copy(win).multiplyScalar(this.windowBoost);
    const flicker = reduced() ? 1 : 0.94 + 0.06 * Math.sin(this.t * 31) * Math.sin(this.t * 7.3);
    (uni(this.baked, "uMonitor").value as Color).copy(this.phosphor).multiplyScalar(1.1 * this.monitorOn * flicker);
    (uni(this.baked, "uLamp").value as Color).setRGB(1, 0.62, 0.32).multiplyScalar(0.9 * this.lampOn);
    const on = this.monitorOn;
    uni(this.screenMats.main, "uOn").value = on;
    uni(this.screenMats.side, "uOn").value = on;
    if (force) {
      for (const l of this.leds) (l.material as MeshBasicMaterial).color.copy(l.userData.base as Color).multiplyScalar(3);
    }
  }

  private animate(dt: number): void {
    // dawn and alarm ease
    this.dawn += (this.dawnTarget - this.dawn) * Math.min(1, dt * 0.6);
    const target = this.heat >= 85 ? 1 : this.heat >= 60 ? 0.35 : 0;
    this.alarm += (target - this.alarm) * Math.min(1, dt * 2);
    this.chroma.offset.set((0.0004 + this.alarm * 0.0025) * (reduced() ? 0 : 1), 0);
    uni(this.screenMats.main, "uSplit").value = Math.max(uni(this.screenMats.main, "uSplit").value * 0.9, this.alarm * 1.6);
    uni(this.screenMats.main, "uTime").value = this.t;
    uni(this.screenMats.side, "uTime").value = this.t;
    this.city.update(this.t, this.dawn, this.flash, this.phosphor);
    this.applyLights();

    // cat breathing
    const cat = this.dyn.get("dyn_cat");
    if (cat) {
      const k = 1 + Math.sin(this.t * 1.9) * 0.012;
      const rest = cat.userData.rest as { scale: Vector3 };
      cat.scale.set(rest.scale.x * (1 + (k - 1) * 0.5), rest.scale.y * k, rest.scale.z * (1 + (k - 1) * 0.5));
    }
    // phone buzz on intercepted messages
    const ph = this.dyn.get("dyn_phone");
    if (ph) {
      const rest = ph.userData.rest as { pos: Vector3; rot: Quaternion };
      this.phoneBuzz = Math.max(0, this.phoneBuzz - dt);
      const b = this.phoneBuzz > 0 && !reduced() ? Math.sin(this.t * 90) * 0.0015 * (this.phoneBuzz % 0.3 > 0.12 ? 1 : 0) : 0;
      ph.position.set(rest.pos.x + b, rest.pos.y, rest.pos.z + b * 0.5);
    }
    this.phoneLit = Math.max(0, this.phoneLit - dt);
    if (this.screens.phone) {
      const lit = Math.min(1, this.phoneLit * 2);
      (this.screens.phone.material as MeshBasicMaterial).color.copy(this.phosphor).multiplyScalar(0.05 + lit * 1.4);
    }
    // LEDs: traffic blink, router reboot flash after bounce
    this.routerFlash = Math.max(0, this.routerFlash - dt);
    for (const l of this.leds) {
      const n = nameOf(l);
      const base = l.userData.base as Color;
      const mat = l.material as MeshBasicMaterial;
      if (n.startsWith("led_router")) {
        const i = Number(n.slice(-1));
        const on = this.routerFlash > 0 ? (Math.floor(this.t * 6) % 2 === 0 ? 1 : 0) : Math.sin(this.t * (3 + i * 2.3) + i) > -0.2 || i === 0 ? 1 : 0.1;
        mat.color.copy(this.routerFlash > 0 ? new Color(1, 0.55, 0.1) : base).multiplyScalar(3 * on);
      } else if (n === "led_rgb" || n.startsWith("led_fan")) {
        mat.color.setHSL((this.t * 0.05) % 1, 0.9, 0.5).multiplyScalar(2.5);
      } else if (n === "led_lampbulb") {
        mat.color.setRGB(4, 3, 1.8).multiplyScalar(this.lampOn);
      }
    }
    // wall clock: the mission's clock time, advancing with play
    const hm = this.dyn.get("dyn_clock_m");
    const hh = this.dyn.get("dyn_clock_h");
    const min = this.clockMin;
    if (hm) setClockHand(hm, (min % 60) / 60);
    if (hh) setClockHand(hh, ((min / 60) % 12) / 12);
  }

  private updateCamera(dt: number): void {
    if (this.target && this.from) {
      this.blend = Math.min(1, this.blend + dt / this.blendDur);
      const k = easeInOut(this.blend);
      this.pose.pos.lerpVectors(this.from.pos, this.target.pos, k);
      this.pose.look.lerpVectors(this.from.look, this.target.look, k);
      this.pose.fov = MathUtils.lerp(this.from.fov, this.target.fov, k);
      if (this.blend >= 1) {
        this.pose = this.target;
        this.target = null;
        this.from = null;
      }
    } else if (this.view === "screen" && this.screenPose && !this.target) {
      // resize while seated: snap to the new fit
      this.pose = { pos: this.screenPose.pos.clone(), look: this.screenPose.look.clone(), fov: this.screenPose.fov };
    }
    this.calm = Math.max(0, this.calm - dt);
    const still = this.calm > 0 || reduced();
    // seated at the screen the camera holds still: text you are reading must not swim
    const amt = this.view === "screen" ? 0 : 0.05;
    this.parallax.lerp(still ? new Vector2() : this.parallaxTarget, Math.min(1, dt * 2.5));
    const c = this.camera;
    c.position.copy(this.pose.pos);
    // breathing sway in the wide shots
    if (this.view !== "screen" && !reduced()) c.position.y += Math.sin(this.t * 0.8) * 0.004;
    if (this.shakeAmp > 0) {
      c.position.x += (Math.random() - 0.5) * this.shakeAmp;
      c.position.y += (Math.random() - 0.5) * this.shakeAmp;
      this.shakeAmp *= Math.pow(0.02, dt);
      if (this.shakeAmp < 0.0005) this.shakeAmp = 0;
    }
    const look = this.pose.look.clone();
    const dist = look.distanceTo(c.position);
    look.x += this.parallax.x * amt * dist * 4;
    look.y += this.parallax.y * amt * dist * 2.5;
    c.lookAt(look);
    if (c.fov !== this.pose.fov) {
      c.fov = this.pose.fov;
      c.updateProjectionMatrix();
    }
  }

  /** draw a frame; `uiDirty` uploads the UI canvas to the screens; `backdrop` = only a backdrop behind flat UI */
  frame(dtMs: number, uiDirty: boolean, backdrop = false): boolean {
    if (this.soft) {
      // software GL: a frame can cost hundreds of ms, which starves the game loop sharing this thread
      this.skip += dtMs;
      if (this.skip < (backdrop && !this.stage ? 1000 : 120)) return false;
      dtMs = this.skip;
      this.skip = 0;
    }
    const dt = Math.min(dtMs, 100) / 1000;
    this.t += dt;
    this.grade.tick(dt);
    const st = this.stage;
    if (st) st.update(dt * this.timeScale);
    if (!st || st.scene === this.scene) this.animate(dt);
    if (!st) this.updateCamera(dt);
    if (uiDirty) this.uiTex.needsUpdate = true;
    this.composer.render(dt);
    return true;
  }

  /** chapters that play in the room in the dark turn the city glow up so the floor stays readable */
  windowBoost = 1;

  /** assist game speed (and hitstop): scales stage time, not the room's ambience */
  timeScale = 1;

  /** hand rendering to a chapter (null = back to the room's own camera rig) */
  present(stage: Stage | null): void {
    if (this.stage && this.stage !== stage) this.stage.dispose();
    this.stage = stage;
    const scene = stage?.scene ?? this.scene;
    const cam = stage?.camera ?? this.camera;
    cam.aspect = this.camera.aspect;
    cam.updateProjectionMatrix();
    this.renderPass.mainScene = scene;
    this.renderPass.mainCamera = cam;
    this.effectPass.mainCamera = cam;
  }

  get presenting(): Stage | null {
    return this.stage;
  }

  /** the room's moving props, for chapters that act on them (the sniper shoots the lamp, the cat runs) */
  prop(name: string): Object3D | undefined {
    return this.dyn.get(name);
  }

  /** the loaded room (baked meshes, screens, props), for collision */
  get room(): Object3D | null {
    return this.roomRoot;
  }

  setLamp(on: boolean): void {
    this.lampOn = on ? 1 : 0;
    this.applyLights(true);
    for (const l of this.leds) if (nameOf(l) === "led_lampbulb") (l.material as MeshBasicMaterial).color.multiplyScalar(this.lampOn);
  }

  setMonitors(on: boolean): void {
    this.monitorOn = on ? 1 : 0;
    this.applyLights(true);
  }

  get isLow(): boolean {
    return this.quality === "low";
  }
}

function nameOf(o: Object3D): string {
  // the exporter puts the Blender object name on the node; meshes may be children of it
  return o.name || o.parent?.name || "";
}

function setClockHand(o: Object3D, frac: number): void {
  const rest = o.userData.rest as { rot: Quaternion } | undefined;
  if (!rest) return;
  // the hands rotate around the wall's normal (+X in three space: the clock hangs on the left wall)
  const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -frac * Math.PI * 2);
  o.quaternion.copy(rest.rot).premultiply(q);
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const ch of text) {
    if (g.measureText(line + ch).width > max && line) {
      out.push(line);
      line = "";
    }
    line += ch;
  }
  if (line) out.push(line);
  return out;
}

export function reduced(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** headless/CI software rasterisers: keep the 3D but skip the expensive passes */
export function isSoftwareGL(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /swiftshader|llvmpipe|software|basic render/i.test(name);
  } catch {
    return true;
  }
}

export function webgl2(): boolean {
  try {
    const c = document.createElement("canvas");
    const ok = !!c.getContext("webgl2");
    return ok;
  } catch {
    return false;
  }
}
