import { Color, Fog, HemisphereLight, PerspectiveCamera, PMREMGenerator, Scene, Vector3 } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { loadLevel } from "../engine/level";
import { Mannequin, Route } from "../engine/mannequin";
import { loadPeople, type PersonKind } from "../engine/people";
import { Player } from "../engine/player";
import type { Stage } from "../engine/stage";
import { glow } from "../engine/fx3d";
import { setSpot, uni } from "../view3d/materials";
import { buildCity } from "../view3d/city";
import type { Chapter, Ctx } from "./director";
import { S } from "./text";

/**
 * C2 "03:52": five floors down an open-corridor apartment block. Two cleaners climb the stairs with flashlights;
 * the only way past is to step off the stairs at 3F and let them go by (the stair core has one hall that's open).
 * Then a lookout at the entrance: the auto door chimes, so move while he is on the phone.
 *
 * Stealth reads (Thief, Mark of the Ninja, MGS): you watch the light, not the face. Detection is a meter that
 * fills in the cone with a clear line (rays through the level's own collision) and drains out of it; the person
 * holding the light stops and looks before the meter is full, so a mistake is readable and recoverable.
 */

const FH = 2.8;
const HIDE = new Vector3(-0.05, 2 * FH, -0.55);
const LOBBY = new Vector3(-1.5, 0, -1.0);
const DOOR = new Vector3(3.5, 0, 0.6);
const LOOKOUT = new Vector3(1.6, 0, 3.0);
const CONE = Math.cos(0.4);

interface Npc {
  m: Mannequin;
  route: Route | null;
  delay: number;
  pause: number;
  alert: number;
  stopped: boolean;
  stepAcc: number;
}

export const c2: Chapter = {
  id: "c2",
  grade: "stairs",
  async start(ctx: Ctx, cp: number): Promise<Stage> {
    const { world, hud, input, audio } = ctx;
    const u = S();
    const scene = new Scene();
    scene.background = new Color(0.012, 0.016, 0.03);
    scene.fog = new Fog(0x05070d, 30, 140);
    const cam = new PerspectiveCamera(72, world.canvas.width / Math.max(1, world.canvas.height), 0.05, 400);
    // the people are optional: without people.glb the chapter falls back to the primitive stand-ins
    const [level, phys] = await Promise.all([loadLevel("building", world.renderer), ctx.physics(), loadPeople().catch(() => undefined)]);
    scene.add(level.root);
    // fluorescents are the bake's brightest group: keep them low so the stairwell reads as 4 a.m., not an office
    level.tint(new Color(0.2, 0.23, 0.25), new Color(0.6, 2.2, 0.9), new Color(1.2, 0.8, 0.45));
    uni(level.material, "uAmbient").value = new Color(0.006, 0.007, 0.012);
    uni(level.material, "uFogCol").value = new Color(0.012, 0.016, 0.03);
    uni(level.material, "uFogDen").value = 0.012;
    phys.addStatic(level.root, level.solid);
    // the city behind the street: the room's skyline, turned round to face the corridor side
    const city = buildCity();
    city.group.rotation.y = Math.PI;
    city.group.position.set(4, -8, 30);
    scene.add(city.group);
    scene.add(new HemisphereLight(0x8090b0, 0x201a14, 0.9));
    // a faint studio environment so the people's clothes read as cloth, not cut-outs
    const pmrem = new PMREMGenerator(world.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.18;

    const mk = (n: string): Vector3 => level.markers.get(n)?.pos.clone() ?? new Vector3();
    const start = mk("mk_start");
    const car = mk("mk_car");
    const spawn = cp === 0 ? start : cp === 1 ? HIDE : LOBBY;
    const yaw0 = cp === 0 ? Math.PI / 2 : cp === 1 ? Math.PI / 2 : Math.atan2(-(DOOR.x - LOBBY.x), -(DOOR.z - LOBBY.z));
    const player = new Player(phys, cam, spawn, yaw0, { crouchSpeed: 1.3 });
    player.crouched = cp === 1;
    player.onStep = (run) => audio.play("step", run ? 0.5 : 0.28);

    // auto doors: a collider that switches off when the panes slide away
    const doorCol = phys.box(0.9, 1.15, 0.05, DOOR.x, 1.15, DOOR.z);
    const paneL = level.glass.get("glass_autodoor_l");
    const paneR = level.glass.get("glass_autodoor_r");
    const paneX = [paneL?.position.x ?? 0, paneR?.position.x ?? 0];
    let doorOpen = 0;

    // the two on the stairs: lobby → up the flights → along 5F to 504
    const climb: Vector3[] = [];
    for (let i = 0; ; i++) {
      const m = level.markers.get(`mk_npc_${String(i).padStart(2, "0")}`);
      if (!m) break;
      climb.push(m.pos.clone());
    }
    climb.unshift(new Vector3(3.5, 0, -1.5), new Vector3(-1.0, 0, -0.7));
    climb.push(new Vector3(-3.35, 4 * FH, -0.7), new Vector3(-1.3, 4 * FH, -0.5), new Vector3(10.6, 4 * FH, -0.55));
    const pauseAt = 2 + 2 * 6; // the 3F landing, next to the hall
    const npcs: Npc[] = [];
    const lights = [0, 1, 2];
    const mkNpc = (delay: number, body: Color, kind: PersonKind = "cleaner"): Npc => {
      const m = new Mannequin({ body, kind });
      scene.add(m.root);
      return { m, route: null, delay, pause: 0, alert: 0, stopped: false, stepAcc: 0 };
    };
    if (cp === 0) {
      npcs.push(mkNpc(7, new Color(0.11, 0.13, 0.17)), mkNpc(9.6, new Color(0.16, 0.15, 0.13)));
    }
    // the lookout outside (no route: he stands, turns, phones)
    const look = mkNpc(0, new Color(0.18, 0.12, 0.1), "lookout");
    look.m.root.position.copy(LOOKOUT);
    const phoneGlow = glow(0x9fc8ff, 0.25, 0.9);
    phoneGlow.position.set(0.12, 1.62, -0.08);
    // the phone glows in his hand when he has the modelled person, at the ear of the stand-in otherwise
    if (look.m.person) {
      phoneGlow.position.set(0, 0, 0);
      look.m.person.propR.add(phoneGlow);
    } else look.m.root.add(phoneGlow);
    let lkState: "phone" | "watch" = "phone";
    let lkT = 8;
    let lkGlance = 0;
    let lkSweep = 0;

    let t = 0;
    let suspicion = 0;
    let passed = cp >= 1;
    let lobbyDone = cp >= 2;
    let leaving = false;
    let knock = 0;
    const tmp = new Vector3();
    const bed = audio.bed(0.08, 0.25);

    function startClimb(): void {
      for (const n of npcs) n.route = new Route(climb, 0.95);
    }

    async function intro(): Promise<void> {
      if (cp === 0) {
        await hud.card(u.c2.kicker, u.c2.title, u.c2.sub, 1600);
        hud.objective(u.c2.objDown);
        hud.hint(input.touch ? "" : u.ui.controlsWalk);
        startClimb();
        for (const [i, [who, text]] of u.c2.lines.entries()) {
          if (!ctx.alive()) return;
          ctx.say(who as "haruki", text as string);
          await ctx.wait(Math.max(2200, (text as string).length * 60));
          if (i === 1) hud.objective(u.c2.objHide);
        }
      } else if (cp === 1) {
        hud.objective(u.c2.objDown);
        ctx.say("", u.c2.knock, 2400);
        knock = 1;
      } else {
        void lobbyTalk();
      }
    }

    async function lobbyTalk(): Promise<void> {
      hud.objective(u.c2.objOut);
      for (const [who, text] of u.c2.lobby) {
        if (!ctx.alive()) return;
        ctx.say(who as "haruki", text as string);
        await ctx.wait(Math.max(2200, (text as string).length * 60));
      }
    }

    async function onPassed(): Promise<void> {
      passed = true;
      for (const [who, text] of u.c2.passed) {
        if (!ctx.alive()) return;
        ctx.say(who as "haruki", text as string);
        await ctx.wait(1900);
      }
      if (!ctx.alive()) return;
      hud.objective(u.c2.objDown);
      ctx.checkpoint(1);
      knock = 1;
    }

    /** how much this light sees the player this frame (0 = not at all) */
    function seen(n: Npc, head: Vector3): number {
      const from = n.m.torchPos(tmp);
      const v = head.clone().sub(from);
      const d = v.length();
      if (d > 12) return 0;
      v.divideScalar(d);
      const inCone = (n.m.light?.visible ?? false) && v.dot(n.m.aim) > CONE;
      const close = d < 1.3;
      if (!inCone && !close) return 0;
      const hit = phys.ray(from, v, d, player.collider);
      if (hit && hit.toi < d - 0.15) return 0;
      return (d < 5 ? 1.9 : 1.1) * (player.crouched ? 0.6 : 1) * (close ? 1.6 : 1);
    }

    function stepNpc(n: Npc, dt: number, head: Vector3): void {
      const m = n.m;
      let stride = 0;
      if (n.route && !n.route.done) {
        if (n.delay > 0) n.delay -= dt;
        else if (n.alert > 0.35) n.stopped = true;
        else {
          n.stopped = false;
          if (n.pause > 0) n.pause -= dt;
          else {
            const seg = n.route.segment;
            n.route.update(dt);
            stride = 1;
            if (seg < pauseAt && n.route.segment === pauseAt) n.pause = 3.2;
          }
        }
        m.root.position.copy(n.route.pos);
        m.root.rotation.y = n.route.heading;
        m.root.visible = n.delay <= 0;
      }
      if (n.route?.done) {
        // at the door: knock-knock, torch on the door
        m.look = 0;
        m.lookPitch = -0.1;
      } else if (n.alert > 0.35) {
        // turn the torch toward what he thinks he saw
        const to = head.clone().sub(m.root.position);
        const want = Math.atan2(-to.x, -to.z) - m.root.rotation.y;
        m.look += (Math.atan2(Math.sin(want), Math.cos(want)) - m.look) * Math.min(1, dt * 3);
        m.lookPitch = -0.1;
      } else if (n.pause > 0) {
        // the 3F glance: sweep the hall
        m.look = -Math.PI / 2 + Math.sin(t * 1.3) * 0.55;
        m.lookPitch = -0.2;
      } else {
        // on the stairs the torch looks ahead and up the flight
        m.look = Math.sin(t * 0.7 + n.delay) * 0.35;
        m.lookPitch = n.route ? 0.15 : -0.2;
      }
      m.animate(dt, stride * 0.9);
      if (stride > 0) {
        n.stepAcc += dt;
        if (n.stepAcc > 0.55) {
          n.stepAcc = 0;
          const d = m.root.position.distanceTo(head);
          if (d < 18) audio.play("step", Math.min(0.6, 2.5 / (d + 1)), pan(m.root.position));
        }
      }
    }

    function pan(p: Vector3): number {
      const to = p.clone().sub(cam.position);
      const a = Math.atan2(-to.x, -to.z) - player.yaw;
      return Math.max(-1, Math.min(1, -Math.sin(a)));
    }

    function lookout(dt: number): void {
      const m = look.m;
      lkT -= dt;
      if (lkT <= 0) {
        lkState = lkState === "phone" ? "watch" : "phone";
        lkT = lkState === "phone" ? 7 + Math.random() * 2.5 : 4.5 + Math.random() * 1.5;
        if (lkState === "watch") audio.play("thud", 0.15, pan(m.root.position));
      }
      phoneGlow.visible = lkState === "phone";
      const onPhone = lkState === "phone" && lkGlance <= 0;
      m.pose = onPhone ? "phone" : "auto";
      // on the phone the torch is off and pointed at nothing: he only notices you if you walk into him
      m.setTorch(!onPhone);
      if (lkGlance > 0) lkGlance -= dt;
      // facing the street on the phone; facing the building while watching
      const face = lkState === "phone" && lkGlance <= 0 ? Math.PI : 0;
      m.root.rotation.y += (Math.atan2(Math.sin(face - m.root.rotation.y), Math.cos(face - m.root.rotation.y))) * Math.min(1, dt * 2.5);
      if (look.alert > 0.35) {
        const to = cam.position.clone().sub(m.root.position);
        const want = Math.atan2(-to.x, -to.z) - m.root.rotation.y;
        m.look += (Math.atan2(Math.sin(want), Math.cos(want)) - m.look) * Math.min(1, dt * 3);
      } else {
        lkSweep += dt;
        m.look = lkState === "watch" || lkGlance > 0 ? Math.sin(lkSweep * 0.9) * 0.75 : 0.2;
      }
      m.lookPitch = lkState === "phone" && lkGlance <= 0 ? -0.75 : -0.22;
      m.animate(dt, 0);
    }

    void intro();
    // dev-only handle for poking the chapter from the console / playwright
    if (import.meta.env.DEV) (window as unknown as { __c2?: unknown }).__c2 = { player, npcs, look, phys, level, get suspicion() { return suspicion; } };

    const stage: Stage = {
      scene,
      camera: cam,
      update(dt: number) {
        t += dt;
        player.update(dt, input);
        phys.step(dt);
        const head = cam.position.clone();
        const pos = player.position;

        for (const n of npcs) stepNpc(n, dt, head);
        lookout(dt);

        // flashlights on the baked surfaces
        const all = [...npcs, look];
        for (let i = 0; i < lights.length; i++) {
          const n = all[i];
          if (n && n.m.root.visible && n.m.light?.visible) setSpot(level.material, i, n.m.torchPos(), n.m.aim, new Color(1, 0.93, 0.8).multiplyScalar(2.6), Math.cos(0.42));
          else setSpot(level.material, i, new Vector3(), new Vector3(0, -1, 0), new Color(0, 0, 0));
        }

        // detection
        let worst = 0;
        if (!leaving) {
          for (const n of all) {
            if (!n.m.root.visible || n.delay > 0) continue;
            const s = seen(n, head);
            if (s > 0) {
              n.alert = Math.min(1, n.alert + dt * s * 0.8);
              suspicion += dt * s * 0.55;
              if (n.alert > 0.35 && n.alert - dt * s * 0.8 <= 0.35) ctx.say("", u.c2.huh, 1400);
            } else n.alert = Math.max(0, n.alert - dt * 0.25);
            worst = Math.max(worst, n.alert);
          }
          if (worst === 0) suspicion = Math.max(0, suspicion - dt * 0.3);
          hud.gauge(suspicion > 0.02 ? "!" : null, suspicion, suspicion > 0.5);
          if (suspicion >= 1) {
            // a fail rebuilds the chapter; with "can't die" on it doesn't, so start the meters over
            suspicion = 0;
            for (const n of all) n.alert = 0;
            audio.play("beep", 0.8);
            ctx.fail(u.c2.seen);
          }
        }

        // the cleaners pass 3F
        // the cleaners got past you: they're above 3F and you're on 3F or below
        if (!passed && npcs.length && pos.y < 2 * FH + 0.6 && npcs.every((n) => n.route && (n.route.pos.y > 2 * FH + 2.2 || n.route.done))) void onPassed();
        if (knock > 0 && npcs.every((n) => n.route?.done)) {
          knock -= dt;
          if (knock <= 0) {
            knock = 3.5;
            audio.play("thud", 0.4, 0, 0);
            audio.play("thud", 0.4, 0, 0.22);
            audio.play("thud", 0.4, 0, 0.44);
          }
        }

        // lobby
        if (!lobbyDone && pos.y < 0.8 && pos.x > -2.4) {
          lobbyDone = true;
          ctx.checkpoint(2);
          void lobbyTalk();
        }

        // auto doors
        const near = Math.hypot(pos.x - DOOR.x, pos.z - DOOR.z) < 2.0 && pos.y < 1;
        if (near && doorOpen === 0) {
          audio.play("beep", 0.35, pan(DOOR), 0);
          audio.play("beep", 0.3, pan(DOOR), 0.28);
          hud.say("", u.c2.chime, 1200);
          // the chime turns the lookout round, or makes him glance if he's on the phone
          if (lkState === "phone") lkGlance = 1.4;
          else look.alert = Math.max(look.alert, 0.2);
        }
        doorOpen = Math.max(0, Math.min(1, doorOpen + (near ? dt : -dt) * 2.2));
        if (paneL) paneL.position.x = (paneX[0] as number) - doorOpen * 0.85;
        if (paneR) paneR.position.x = (paneX[1] as number) + doorOpen * 0.85;
        doorCol.setEnabled(doorOpen < 0.7);

        // the car
        const atCar = Math.hypot(pos.x - car.x, pos.z - car.z) < 2.4;
        hud.prompt(atCar && !leaving ? "E" : null, u.c2.car, "c2car");
        if (atCar && !leaving && input.hit("interact")) {
          leaving = true;
          hud.prompt(null);
          hud.gauge(null);
          audio.play("door", 0.9);
          void hud.fade(1, 1.0).then(() => ctx.done({ c2: true }));
        }

        city.update(t, 0, 0, new Color(0, 0, 0));
      },
      resize(w, h) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      },
      dispose() {
        bed.stop(0.5);
        for (const n of [...npcs, look]) n.m.dispose();
        level.dispose();
        env.dispose();
        pmrem.dispose();
        city.group.removeFromParent();
        player.dispose();
        hud.clear();
      },
    };
    await world.renderer.compileAsync(scene, cam);
    return stage;
  },
};
