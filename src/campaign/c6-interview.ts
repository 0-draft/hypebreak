import { Box3, CanvasTexture, Color, Fog, HemisphereLight, type Mesh, MeshBasicMaterial, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, Vector3 } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { loadLevel } from "../engine/level";
import { Mannequin } from "../engine/mannequin";
import { loadPeople } from "../engine/people";
import type { Stage } from "../engine/stage";
import { setSpot, uni } from "../view3d/materials";
import type { Chapter } from "./director";
import { COMMANDS, EVIDENCE, findsKey, grep, judge, ORDER, THINGS } from "./interview-rules";
import { S } from "./text";

/**
 * C6 "07:40": the interview room. The detective asks; the player answers in a shell, with commands named after
 * what they do (L.A. Noire's later rename of Truth/Doubt/Lie): deny, explain <thing>, show <evidence>,
 * grep <word> through the player's own history (Her Story, the other way round), and confess, which is always
 * there (Ocelot's button in MGS1). Every miss says why it missed. The "torture" is the building's: the lamp,
 * the coffee, a training video, the AC. Whatever is typed, the last page is the player's own commit history.
 */

export const c6: Chapter = {
  id: "c6",
  grade: "interview",
  async start(ctx) {
    const { world, hud, input, audio } = ctx;
    const u = S();
    const c = u.c6;
    const scene = new Scene();
    scene.background = new Color(0.01, 0.012, 0.01);
    scene.fog = new Fog(0x050605, 8, 30);
    const cam = new PerspectiveCamera(62, world.canvas.width / Math.max(1, world.canvas.height), 0.05, 60);
    const [level] = await Promise.all([loadLevel("interview", world.renderer), loadPeople().catch(() => undefined)]);
    scene.add(level.root);
    const flu = new Color(0.55, 0.6, 0.55);
    const lampBase = new Color(1.0, 0.92, 0.78);
    const screens = new Color(0.8, 0.9, 1.0);
    let lampGain = 1;
    let cold = 0;
    const amb = new Color(0.008, 0.009, 0.008);
    uni(level.material, "uAmbient").value = amb;
    uni(level.material, "uFogCol").value = new Color(0.01, 0.012, 0.01);
    uni(level.material, "uFogDen").value = 0.01;
    scene.add(new HemisphereLight(0x9aa89a, 0x181410, 0.7));
    const pmrem = new PMREMGenerator(world.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.2;

    const mk = (n: string): Vector3 => level.markers.get(n)?.pos.clone() ?? new Vector3();
    const seat = mk("mk_player");
    const detPos = mk("mk_detective");
    const lampPos = level.markers.has("mk_lamp") ? mk("mk_lamp") : seat.clone().lerp(detPos, 0.5).setY(1.2);
    const eye = seat.clone().add(new Vector3(0, 1.18, 0));
    const look = detPos.clone().add(new Vector3(0, 1.2, 0));
    cam.position.copy(eye);
    cam.lookAt(look);

    const det = new Mannequin({ kind: "cop", torch: false });
    det.root.position.copy(detPos);
    det.root.rotation.y = level.markers.get("mk_detective")?.yaw ?? 0;
    det.hold = "sit_idle";
    scene.add(det.root);

    /* the TV: a canvas the training video plays on */
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 288;
    const g = canvas.getContext("2d") as CanvasRenderingContext2D;
    const tvTex = new CanvasTexture(canvas);
    tvTex.colorSpace = SRGBColorSpace;
    tvTex.flipY = false;
    const tvMat = new MeshBasicMaterial({ map: tvTex, color: new Color(1.3, 1.3, 1.3) });
    const tv = level.leds.find((l) => l.name.startsWith("led_tv")) as Mesh | undefined;
    const tvOld = tv?.material;
    let tvOn = false;
    function drawTv(): void {
      if (!tv) return;
      if (!tvOn) {
        g.fillStyle = "#050505";
        g.fillRect(0, 0, 512, 288);
      } else {
        const i = Math.floor(t / 3.2) % c.tvSlides.length;
        g.fillStyle = i % 2 ? "#e9f1ff" : "#1d4ed8";
        g.fillRect(0, 0, 512, 288);
        g.fillStyle = i % 2 ? "#1d2b55" : "#ffffff";
        g.font = '700 28px "Inter", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(c.tvSlides[i] as string, 256, 144, 480);
        g.fillStyle = "#f43";
        g.fillRect(0, 280, ((t % 3.2) / 3.2) * 512, 8);
      }
      tvTex.needsUpdate = true;
    }
    if (tv) tv.material = tvMat;

    /* the clock: hands spin around the wall's normal (the hand's thinnest side) */
    const hands = (["dyn_clock_hand_min", "dyn_clock_hand_hr"] as const).map((n) => {
      const m = level.dyn.get(n);
      if (!m) return null;
      const s = new Box3().setFromObject(m).getSize(new Vector3());
      const axis = s.x < s.z ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
      return { m, axis };
    });
    const coffee = level.dyn.get("dyn_coffee");

    /* ---------------- state ---------------- */
    let t = 0;
    let q = -1;
    let stress = 0;
    let found = false;
    let confirm = false;
    let over = false;
    let confessed = false;
    const bed = audio.bed(0.05, 0.12);

    async function lines(ls: readonly (readonly string[])[], gap = 2000): Promise<void> {
      for (const [who, text] of ls) {
        if (!ctx.alive()) return;
        ctx.say(who as "cop", text as string);
        await ctx.wait(Math.max(gap, (text as string).length * 55));
      }
    }

    async function torture(i: number): Promise<void> {
      if (i === 1) {
        lampGain = 2.2;
        audio.play("clank", 0.4);
        hud.say("", c.lamp, 1800);
      } else if (i === 2) {
        if (coffee) coffee.visible = false;
        hud.say("", c.coffee, 1800);
      } else if (i === 3) {
        tvOn = true;
        audio.play("beep", 0.3);
        hud.say("", c.tv, 2000);
      } else if (i === 4) {
        cold = 1;
        audio.play("beep", 0.4);
        audio.play("beep", 0.4, 0, 0.2);
        hud.say("", c.ac, 1800);
        await ctx.wait(2200);
        hud.say("", c.clock, 2200);
      }
    }

    async function ask(i: number): Promise<void> {
      q = i;
      confirm = false;
      const id = ORDER[i];
      if (!id) return void printout();
      if (i > 0) await torture(i);
      if (!ctx.alive()) return;
      await lines(c.qs[id].ask);
    }

    function addStress(v: number): void {
      stress = Math.max(0, Math.min(1, stress + v));
      hud.gauge(c.stress, stress, stress > 0.6);
      if (v > 0) {
        audio.play("heart", 0.4 + stress * 0.4);
        hud.flash("#300", 90);
      }
      if (stress >= 1 && !over) {
        confessed = true;
        hud.shellPrint(c.broke, "err");
        void printout();
      }
    }

    async function answer(kind: "deny" | "explain" | "show", arg: string): Promise<void> {
      const id = ORDER[q];
      if (!id || over) return;
      const v = judge(id, kind, arg, found);
      if (v === "things") {
        hud.shellPrint(c.things, "dim");
        return;
      }
      if (v === "evidence") {
        hud.shellPrint(c.evidence.join("\n"), "dim");
        return;
      }
      if (v === "locked") {
        hud.shellPrint(c.qs.key.locked, "err");
        addStress(0.08);
        return;
      }
      const ok = v === "ok";
      if (ok) {
        addStress(-0.06);
        audio.play("stamp", 0.25);
        busy = true;
        await lines(c.qs[id].ok);
        busy = false;
        if (ctx.alive()) void ask(q + 1);
      } else {
        const why = c.qs[id].miss[kind];
        hud.shellPrint(why || c.unknown, "err");
        addStress(0.24);
      }
    }

    async function printout(): Promise<void> {
      if (over) return;
      over = true;
      hud.prompt(null);
      if (confessed) await lines(c.confessed);
      await lines(c.printout, 2400);
      if (!ctx.alive()) return;
      audio.play("whoosh", 0.4);
      for (const l of c.page) {
        hud.shellPrint(l, l.startsWith("svc") ? "ok" : "");
        await ctx.wait(260);
      }
      hud.say("", c.memorise, 2600);
      await ctx.wait(2800);
      await lines(c.arrest, 2400);
      if (!ctx.alive()) return;
      hud.shell(false);
      // the booking photo
      audio.play("stamp", 0.8);
      hud.flash("#fff", 260);
      await hud.card("", c.booked, "", 1600);
      if (ctx.alive()) ctx.done({ confessed, password: "unit7-ops-0417" });
    }

    let busy = false;
    function run(line: string): void {
      const [cmd = "", ...rest] = line.toLowerCase().split(/\s+/);
      const arg = rest.join(" ").trim();
      if (over) return;
      if (busy) {
        hud.shellPrint("...", "dim");
        return;
      }
      if (cmd !== "confess") confirm = false;
      switch (cmd) {
        case "help":
          for (const h of c.help) hud.shellPrint(h, "dim");
          return;
        case "ls":
          hud.shellPrint(c.evidence.join("\n"), "dim");
          return;
        case "clear":
          hud.shellClear();
          return;
        case "whoami":
          hud.shellPrint(c.whoami);
          return;
        case "sudo":
          hud.shellPrint(c.sudo, "err");
          addStress(0.04);
          return;
        case "grep": {
          const hits = grep(c.history, arg);
          if (!hits.length) hud.shellPrint(c.grepNone, "dim");
          for (const h of hits) hud.shellPrint(h, "ok");
          if (findsKey(arg, hits)) found = true;
          return;
        }
        case "confess":
          if (!confirm) {
            confirm = true;
            ctx.say("cop", c.confirm, 1800);
            return;
          }
          confessed = true;
          void printout();
          return;
        case "deny":
          void answer("deny", "");
          return;
        case "explain":
          void answer("explain", arg);
          return;
        case "show":
          void answer("show", arg);
          return;
        default:
          hud.shellPrint(c.unknown, "err");
          addStress(0.04);
      }
    }

    async function intro(): Promise<void> {
      await hud.card(c.kicker, c.title, c.sub, 1800);
      if (!ctx.alive()) return;
      // the keyboard belongs to the shell here: drop the pointer without the director reading that as "pause"
      input.wasLocked = false;
      input.setEnabled(false);
      hud.shell(true);
      hud.shellWords = [...COMMANDS, ...THINGS, ...EVIDENCE];
      hud.onShell = run;
      for (const h of c.help) hud.shellPrint(h, "dim");
      await lines(c.intro);
      if (ctx.alive()) void ask(0);
    }
    void intro();

    if (import.meta.env.DEV)
      (window as unknown as { __c6?: unknown }).__c6 = {
        run,
        get q() {
          return q;
        },
        get stress() {
          return stress;
        },
      };

    let frame = 0;
    const stage: Stage = {
      scene,
      camera: cam,
      update(dt: number) {
        t += dt;
        frame++;
        // breathing, and the room leaning in as the stress rises
        cam.position.copy(eye).add(new Vector3(Math.sin(t * 0.7) * 0.01, Math.sin(t * 1.6) * 0.006, -stress * 0.08));
        cam.lookAt(look);
        cam.fov = 62 - stress * 8;
        cam.updateProjectionMatrix();
        det.look = Math.sin(t * 0.3) * 0.15;
        det.hold = over || stress > 0.5 ? "sit_lean" : "sit_idle";
        det.animate(dt, 0);

        const flick = lampGain > 1 && Math.random() < 0.02 ? 0.7 : 1;
        level.tint(flu.clone().lerp(new Color(0.45, 0.55, 0.75), cold), lampBase.clone().multiplyScalar(lampGain * flick), screens.clone().multiplyScalar(tvOn ? 1.6 : 0.6));
        amb.setRGB(0.008, 0.009 + cold * 0.002, 0.008 + cold * 0.006);
        setSpot(level.material, 0, lampPos, new Vector3(0, -1, 0).lerp(eye.clone().sub(lampPos).normalize(), 0.5), new Color(1, 0.9, 0.75).multiplyScalar(0.6 * lampGain), Math.cos(0.7));
        for (const [i, h] of hands.entries()) if (h) h.m.rotateOnWorldAxis(h.axis, -dt * (i === 0 ? 0.6 : 0.05) * (1 + cold * 4));
        if (frame % 4 === 0) drawTv();
      },
      resize(w, h) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      },
      dispose() {
        bed.stop(0.4);
        det.dispose();
        if (tv && tvOld) tv.material = tvOld;
        tvTex.dispose();
        tvMat.dispose();
        level.dispose();
        env.dispose();
        pmrem.dispose();
        // the director turns input back on for whatever comes next
        hud.clear();
      },
    };
    await world.renderer.compileAsync(scene, cam);
    return stage;
  },
};
