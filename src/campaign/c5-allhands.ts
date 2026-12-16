import { CanvasTexture, Color, Fog, HemisphereLight, type Mesh, MeshBasicMaterial, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, Vector3 } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { glow } from "../engine/fx3d";
import { loadLevel } from "../engine/level";
import { Mannequin } from "../engine/mannequin";
import { loadPeople, PERSON_KINDS, type PersonKind } from "../engine/people";
import { Player } from "../engine/player";
import type { Stage } from "../engine/stage";
import { setSpot, uni } from "../view3d/materials";
import type { Chapter } from "./director";
import { S } from "./text";

/**
 * C5 "06:00": the all-hands. The player is in the control booth at the back of the auditorium while the CEO gives
 * the keynote on a twelve-metre LED wall. The console patches the broadcast onto the wall; the CEO calls it a
 * deepfake, then glitches: he is an avatar too, driven by an operator upstairs. The audience claps anyway.
 * Security comes through the booth door (hold it, you lose anyway) and the screen cuts on the PA's line.
 *
 * Mostly a played cut-scene (Half-Life's rule: never take the camera): the player keeps the view and can walk
 * the booth; the wall is the light of the room, so what it shows changes the hall's light.
 */

type Wall = "slides" | "live" | "glitch" | "operator" | "back" | "off";
const W = 1024;
const H = 576;

function kindOf(...want: string[]): PersonKind {
  for (const k of want) if ((PERSON_KINDS as readonly string[]).includes(k)) return k as PersonKind;
  return "office";
}

export const c5: Chapter = {
  id: "c5",
  grade: "allhands",
  async start(ctx, cp) {
    const { world, hud, input, audio } = ctx;
    const u = S();
    const scene = new Scene();
    scene.background = new Color(0.006, 0.006, 0.012);
    scene.fog = new Fog(0x040408, 30, 120);
    const cam = new PerspectiveCamera(70, world.canvas.width / Math.max(1, world.canvas.height), 0.05, 300);
    const [level, phys] = await Promise.all([loadLevel("hall", world.renderer), ctx.physics(), loadPeople().catch(() => undefined)]);
    scene.add(level.root);
    const houseLights = new Color(0.22, 0.2, 0.17);
    const stageWash = new Color(0.9, 0.95, 1.1);
    const exits = new Color(1, 0.9, 0.8);
    level.tint(houseLights, stageWash, exits);
    uni(level.material, "uAmbient").value = new Color(0.004, 0.004, 0.007);
    uni(level.material, "uFogCol").value = new Color(0.006, 0.006, 0.012);
    uni(level.material, "uFogDen").value = 0.006;
    phys.addStatic(level.root, level.solid);
    scene.add(new HemisphereLight(0x8088a0, 0x18120e, 0.7));
    const pmrem = new PMREMGenerator(world.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.14;

    const mk = (n: string): Vector3 => level.markers.get(n)?.pos.clone() ?? new Vector3();
    const yawOf = (n: string): number => level.markers.get(n)?.yaw ?? 0;
    const list = (prefix: string): string[] =>
      [...level.markers.keys()].filter((n) => n.startsWith(prefix)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));

    /* ---------------- the LED wall ---------------- */
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext("2d") as CanvasRenderingContext2D;
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.flipY = false;
    const screenMat = new MeshBasicMaterial({ map: tex, color: new Color(1.6, 1.6, 1.6) });
    const screen = level.leds.find((l) => l.name.startsWith("led_screen")) as Mesh | undefined;
    if (screen) screen.material = screenMat;
    let wall: Wall = "slides";
    let slide = 0;
    let wallT = 0;
    const font = (px: number, w = 800): string => `${w} ${px}px "Inter", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif`;

    function centre(text: string, y: number, px: number, color: string, w = 800): void {
      g.font = font(px, w);
      g.fillStyle = color;
      g.textAlign = "center";
      g.textBaseline = "middle";
      let size = px;
      while (g.measureText(text).width > W * 0.88 && size > 18) {
        size -= 4;
        g.font = font(size, w);
      }
      g.fillText(text, W / 2, y);
    }

    function drawWall(): void {
      wallT += 1;
      if (wall === "off") {
        g.fillStyle = "#000";
        g.fillRect(0, 0, W, H);
      } else if (wall === "slides" || wall === "back") {
        const grd = g.createLinearGradient(0, 0, W, H);
        grd.addColorStop(0, "#0b1030");
        grd.addColorStop(1, "#3a0d4a");
        g.fillStyle = grd;
        g.fillRect(0, 0, W, H);
        const s = wall === "back" ? (u.c5.slides[0] as string) : (u.c5.slides[slide % u.c5.slides.length] as string);
        const small = s.startsWith("*");
        centre(s, H / 2, small ? 34 : 84, small ? "#c9c3e8" : "#ffffff", small ? 500 : 800);
        g.font = font(22, 600);
        g.fillStyle = "#9aa3ff";
        g.textAlign = "left";
        g.fillText("DEADLINE AI · ALL-HANDS · Q4", 40, H - 36);
      } else if (wall === "live") {
        g.fillStyle = "#020a04";
        g.fillRect(0, 0, W, H);
        g.font = font(18, 500);
        g.fillStyle = "#1c5a2c";
        g.textAlign = "left";
        for (let i = 0; i < 22; i++) g.fillText(`> ${"█".repeat(((i * 7 + wallT) % 40) + 4)}`, 30, 30 + i * 24);
        const lines = u.c5.liveSlides;
        lines.forEach((l, i) => centre(l, H / 2 - 70 + i * 80, i === 0 ? 76 : 40, i === 0 ? "#6dff9a" : "#b8ffcf", i === 0 ? 800 : 600));
      } else if (wall === "glitch") {
        g.fillStyle = wallT % 4 < 2 ? "#000" : "#100";
        g.fillRect(0, 0, W, H);
        for (let i = 0; i < 14; i++) {
          const y = Math.random() * H;
          g.fillStyle = `rgba(${Math.random() > 0.5 ? "255,40,60" : "40,220,255"},${0.2 + Math.random() * 0.5})`;
          g.fillRect(0, y, W, 4 + Math.random() * 30);
        }
        centre(u.c5.ceoDown, H / 2, 54, "#ff4d5e");
      } else if (wall === "operator") {
        g.fillStyle = "#06080c";
        g.fillRect(0, 0, W, H);
        // a headset silhouette: the operator's camera feed, the one the avatar is built from
        g.fillStyle = "#1a2230";
        g.beginPath();
        g.arc(W / 2, H / 2 - 20, 110, 0, Math.PI * 2);
        g.fill();
        g.fillRect(W / 2 - 170, H / 2 + 80, 340, 200);
        g.strokeStyle = "#7d8da8";
        g.lineWidth = 12;
        g.beginPath();
        g.arc(W / 2, H / 2 - 30, 130, Math.PI * 1.05, Math.PI * 1.95);
        g.stroke();
        g.fillStyle = "#7d8da8";
        g.fillRect(W / 2 + 115, H / 2 - 50, 26, 60);
        g.fillRect(W / 2 - 141, H / 2 - 50, 26, 60);
        g.fillStyle = "#e33";
        g.beginPath();
        g.arc(60, 50, 12, 0, Math.PI * 2);
        g.fill();
        g.font = font(26, 700);
        g.textAlign = "left";
        g.fillStyle = "#dde";
        g.fillText(`REC  ${u.c5.operator}`, 84, 60);
      }
      tex.needsUpdate = true;
    }

    /* ---------------- people ---------------- */
    const ceo = new Mannequin({ kind: kindOf("ceo", "office"), torch: false });
    const ceoPos = mk("mk_ceo");
    ceo.root.position.copy(ceoPos);
    ceo.root.rotation.y = yawOf("mk_ceo");
    ceo.hold = "talk";
    scene.add(ceo.root);
    const ceoGlow = glow(0x6fe8ff, 1.2, 0);
    ceoGlow.position.copy(ceoPos).add(new Vector3(0, 1.1, 0));
    scene.add(ceoGlow);

    // the front of the hall fills first; a skinned crowd is costly, so the back rows stay empty ("remote today")
    const seats = list("mk_seat_").sort((a, b) => mk(a).distanceToSquared(ceoPos) - mk(b).distanceToSquared(ceoPos));
    const crowd: Mannequin[] = [];
    const budget = world.isLow ? 24 : 56;
    const kinds = ["office", "worker", "guard", "office"];
    for (let i = 0; i < Math.min(budget, seats.length); i++) {
      const s = seats[i] as string;
      const m = new Mannequin({ kind: kindOf(kinds[i % kinds.length] as string, "office"), torch: false });
      m.root.position.copy(mk(s));
      m.root.rotation.y = yawOf(s);
      m.hold = "sit_type";
      scene.add(m.root);
      crowd.push(m);
    }
    const guards = list("mk_guard_").map((n) => {
      const m = new Mannequin({ kind: kindOf("guard"), torch: true });
      m.root.position.copy(mk(n));
      m.root.rotation.y = yawOf(n);
      m.root.visible = false;
      scene.add(m.root);
      return m;
    });

    /* ---------------- the booth ---------------- */
    const start = level.markers.has("mk_start") ? "mk_start" : "mk_console";
    const player = new Player(phys, cam, mk(start), yawOf(start), { canJump: false, canSprint: false });
    player.onStep = () => audio.play("step", 0.2);
    const consolePos = mk("mk_console");
    const doorPos = mk("mk_booth_door");
    const doorMesh = level.dyn.get("dyn_booth_door");

    let t = 0;
    let phase: "keynote" | "live" | "door" | "out" = cp >= 1 ? "live" : "keynote";
    let crowdClip = "sit_type";
    let ceoGlitch = 0;
    let hold = 0;
    let bang = 0;
    const bed = audio.bed(0.05, 0.15);

    async function lines(ls: readonly (readonly string[])[], gap = 2200): Promise<void> {
      for (const [who, text] of ls) {
        if (!ctx.alive()) return;
        ctx.say(who as "haruki", text as string);
        await ctx.wait(Math.max(gap, (text as string).length * 65));
      }
    }

    function applause(ms: number): void {
      crowdClip = "sit_clap";
      audio.play("applause", 0.7);
      hud.say("", u.c5.applause, Math.min(ms, 2000));
      setTimeout(() => {
        crowdClip = "sit_type";
      }, ms);
    }

    async function keynote(): Promise<void> {
      await hud.card(u.c5.kicker, u.c5.title, u.c5.sub, 1600);
      if (!ctx.alive()) return;
      hud.hint(input.touch ? "" : u.ui.controlsWalk);
      applause(2600);
      for (const [i, [who, text]] of u.c5.keynote.entries()) {
        if (!ctx.alive() || phase !== "keynote") return;
        slide = i;
        ctx.say(who as "ceo", text as string);
        await ctx.wait(Math.max(2600, (text as string).length * 65));
        if (i === 1) void lines(u.c5.booth);
      }
      if (phase !== "keynote") return;
      applause(3000);
      hud.objective(u.c5.objConsole);
    }

    async function goLive(): Promise<void> {
      phase = "live";
      hud.prompt(null);
      hud.objective("");
      audio.play("clank", 0.5);
      audio.play("whoosh", 0.6, 0, 0.3);
      ctx.checkpoint(1);
      wall = "glitch";
      await ctx.wait(500);
      wall = "live";
      await ctx.wait(1500);
      await lines(u.c5.live);
      if (!ctx.alive()) return;
      // the avatar breaks
      ceoGlitch = 1;
      wall = "glitch";
      audio.play("buzz", 0.6);
      await lines(u.c5.glitch.slice(0, 1), 1800);
      if (!ctx.alive()) return;
      wall = "operator";
      ceoGlitch = 2;
      await lines(u.c5.glitch.slice(1), 2400);
      if (!ctx.alive()) return;
      // and the room claps anyway
      ceoGlitch = 0;
      wall = "back";
      applause(5000);
      await lines(u.c5.after, 2000);
      if (!ctx.alive()) return;
      // security
      phase = "door";
      hud.say("", u.c5.knock, 2400);
      hud.objective(u.c5.objDoor);
      bang = 0.1;
    }

    async function caught(): Promise<void> {
      phase = "out";
      hud.qte(null);
      hud.objective("");
      audio.play("crash", 0.8);
      hud.flash("#fff", 120);
      if (doorMesh) doorMesh.rotation.y += 1.3;
      for (const m of guards) m.root.visible = true;
      player.frozen = true;
      await lines(u.c5.burst, 1600);
      if (!ctx.alive()) return;
      wall = "off";
      await hud.fade(1, 0.15);
      ctx.say("pa", u.c5.last, 3200);
      await ctx.wait(3400);
      if (ctx.alive()) ctx.done({ c5: true });
    }

    if (cp === 0) void keynote();
    else {
      wall = "back";
      hud.objective(u.c5.objConsole);
      phase = "keynote";
    }

    if (import.meta.env.DEV) (window as unknown as { __c5?: unknown }).__c5 = { player, ceo, crowd, guards, level, get phase() { return phase; } };

    let frame = 0;
    const stage: Stage = {
      scene,
      camera: cam,
      update(dt: number) {
        t += dt;
        frame++;
        player.update(dt, input);
        phys.step(dt);
        const pos = player.position;
        if (frame % 3 === 0) drawWall();

        // the wall is the room's main light: what it shows is how the hall is lit
        const lum = wall === "off" ? 0 : wall === "glitch" ? (Math.random() > 0.5 ? 1.2 : 0.2) : wall === "live" ? 0.8 : 1;
        const tintB = wall === "live" ? new Color(0.4, 1.1, 0.55) : wall === "glitch" ? new Color(1.2, 0.3, 0.35) : wall === "operator" ? new Color(0.5, 0.55, 0.7) : stageWash;
        level.tint(houseLights, tintB.clone().multiplyScalar(lum), exits);
        screenMat.color.setScalar(1.6 * Math.max(0.15, lum));

        // the CEO
        if (ceoGlitch > 0) {
          const j = ceoGlitch === 2 ? 0.25 : 0.08;
          ceo.root.position.set(ceoPos.x + (Math.random() - 0.5) * j, ceoPos.y, ceoPos.z + (Math.random() - 0.5) * j);
          ceo.root.scale.set(1 + (Math.random() - 0.5) * j, 1, 1);
          ceo.root.visible = Math.random() > (ceoGlitch === 2 ? 0.55 : 0.15);
          ceoGlow.material.opacity = Math.random() * 0.6;
        } else {
          ceo.root.position.copy(ceoPos);
          ceo.root.scale.setScalar(1);
          ceo.root.visible = true;
          ceoGlow.material.opacity = 0;
        }
        ceo.look = Math.sin(t * 0.4) * 0.5;
        ceo.animate(dt, 0);
        setSpot(level.material, 0, ceoPos.clone().add(new Vector3(0, 7, 4)), new Vector3(0, -1, -0.5), new Color(1, 0.95, 0.85).multiplyScalar(ceoGlitch ? 0.5 : 1.6), Math.cos(0.25));

        // the crowd animates at a third of the rate each (staggered): they're far and many
        for (let i = 0; i < crowd.length; i++) {
          const m = crowd[i] as Mannequin;
          m.hold = crowdClip;
          if ((i + frame) % 3 === 0) m.animate(dt * 3, 0);
        }
        for (const m of guards) if (m.root.visible) {
          m.look = 0;
          m.animate(dt, 0);
        }

        // the console
        if (phase === "keynote") {
          const at = Math.hypot(pos.x - consolePos.x, pos.z - consolePos.z) < 1.3;
          hud.prompt(at ? "E" : null, u.c5.console, "c5go");
          if (at && input.hit("interact")) void goLive();
        }

        // the door: hold E against it; it gives anyway
        if (phase === "door") {
          const at = Math.hypot(pos.x - doorPos.x, pos.z - doorPos.z) < 1.6;
          hud.qte(at ? "E" : null, u.c5.brace);
          bang -= dt;
          if (bang <= 0) {
            bang = 1.1 + Math.random() * 0.6;
            audio.play("thud", 0.7);
            hud.flash("#300", 80);
            if (doorMesh) doorMesh.rotation.y = (at && input.down("interact") ? 0.02 : 0.1) * (Math.random() > 0.5 ? 1 : -1);
            hold += at && input.down("interact") ? 0.12 : 0.34;
          }
          if (hold >= 1) void caught();
        }
      },
      resize(w, h) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      },
      dispose() {
        bed.stop(0.4);
        ceo.dispose();
        for (const m of [...crowd, ...guards]) m.dispose();
        ceoGlow.removeFromParent();
        ceoGlow.material.dispose();
        tex.dispose();
        screenMat.dispose();
        level.dispose();
        env.dispose();
        pmrem.dispose();
        player.dispose();
        hud.clear();
      },
    };
    await world.renderer.compileAsync(scene, cam);
    return stage;
  },
};
