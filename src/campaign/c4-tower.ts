import {
  AdditiveBlending,
  Box3,
  Color,
  ConeGeometry,
  DoubleSide,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Quaternion,
  Scene,
  Vector3,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { glow } from "../engine/fx3d";
import { loadLevel } from "../engine/level";
import { Mannequin, Route } from "../engine/mannequin";
import { loadPeople, PERSON_KINDS, type PersonKind } from "../engine/people";
import { Player } from "../engine/player";
import type { Stage } from "../engine/stage";
import { buildCity } from "../view3d/city";
import { setSpot, uni } from "../view3d/materials";
import type { Chapter, Ctx } from "./director";
import { S } from "./text";

/**
 * C4 "05:02": Deadline Tower. The lobby first: a night guard asleep at the desk, badge gates that scream, ceiling
 * cameras on a slow sweep with a red footprint you can read on the floor. One gate by the wall is broken. Then the
 * staff door and a cut to the 41st floor, where one guard walks a loop with a torch. At the end of the floor the
 * "server room" is a call centre: rows of people in headsets typing what the product says. Haruki's desk is at
 * the back and his terminal is still logged in; sitting down hands the night back to the terminal for M5.
 *
 * Reads taken from stealth games: the camera cones are drawn on the floor (Mark of the Ninja's "you can see what
 * sees you"), noise is distance-graded (Thief's running vs. sneaking), and every detection is a meter that fills
 * and drains so a mistake is visible before it's fatal.
 */

const CAM_HALF = 0.34;
const CAM_RANGE = 12;
const CAM_PITCH = -0.6;
const TORCH_CONE = Math.cos(0.42);
const RED = new Color(1.6, 0.12, 0.08);
const OFF = new Color(0, 0, 0);
const DOWN = new Vector3(0, -1, 0);

interface Cam {
  pos: Vector3;
  yaw: number;
  dir: Vector3;
  cone: Mesh;
  dot: ReturnType<typeof glow>;
  phase: number;
}

interface Door {
  mesh: Mesh | undefined;
  col: ReturnType<Awaited<ReturnType<Ctx["physics"]>>["box"]> | null;
  center: Vector3;
  slide: Vector3;
  home: Vector3;
  open: number;
}

interface Worker {
  m: Mannequin;
  glance: number;
}

/** kinds people.glb may or may not have yet: use the first that exists */
function kindOf(...want: string[]): PersonKind {
  for (const k of want) if ((PERSON_KINDS as readonly string[]).includes(k)) return k as PersonKind;
  return "office";
}

export const c4: Chapter = {
  id: "c4",
  grade: "tower",
  handover: true,
  async start(ctx: Ctx, cp: number): Promise<Stage> {
    const { world, hud, input, audio } = ctx;
    const u = S();
    const scene = new Scene();
    scene.background = new Color(0.01, 0.013, 0.025);
    scene.fog = new Fog(0x05070d, 40, 220);
    const cam = new PerspectiveCamera(72, world.canvas.width / Math.max(1, world.canvas.height), 0.05, 500);
    const [level, phys] = await Promise.all([loadLevel("tower", world.renderer), ctx.physics(), loadPeople().catch(() => undefined)]);
    scene.add(level.root);
    // a = ceiling lights at night levels, b = the screens (the call centre's real light), c = city, exits, LED wall
    level.tint(new Color(0.28, 0.3, 0.34), new Color(0.75, 0.9, 1.25), new Color(1.0, 0.85, 0.7));
    uni(level.material, "uAmbient").value = new Color(0.006, 0.007, 0.012);
    uni(level.material, "uFogCol").value = new Color(0.01, 0.013, 0.025);
    uni(level.material, "uFogDen").value = 0.008;
    phys.addStatic(level.root, level.solid);
    scene.add(new HemisphereLight(0x8090b0, 0x1a1612, 0.8));
    const pmrem = new PMREMGenerator(world.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.16;
    const city = buildCity();
    city.group.rotation.y = Math.PI;
    city.group.position.set(0, -6, 40);
    scene.add(city.group);

    const mk = (n: string): Vector3 => level.markers.get(n)?.pos.clone() ?? new Vector3();
    const yawOf = (n: string): number => level.markers.get(n)?.yaw ?? 0;
    const list = (prefix: string): string[] =>
      [...level.markers.keys()].filter((n) => n.startsWith(prefix)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));

    /* ---------------- doors ---------------- */
    const door = (name: string): Door => {
      const mesh = level.dyn.get(name);
      const box = new Box3();
      if (mesh) box.setFromObject(mesh);
      const size = box.getSize(new Vector3());
      const center = box.getCenter(new Vector3());
      const col = mesh ? phys.box(Math.max(0.03, size.x / 2), size.y / 2, Math.max(0.03, size.z / 2), center.x, center.y, center.z) : null;
      // a sliding leaf: along its wide side
      const slide = size.x > size.z ? new Vector3(size.x * 0.95, 0, 0) : new Vector3(0, 0, size.z * 0.95);
      return { mesh, col, center, slide, home: mesh?.position.clone() ?? new Vector3(), open: 0 };
    };
    const service = door("dyn_service_door");
    const server = door("dyn_server_door");
    const servicePos = level.markers.has("mk_service") ? mk("mk_service") : service.center.clone().setY(0);

    /* ---------------- where things are ---------------- */
    const seats = list("mk_seat_");
    const roomC = new Vector3();
    for (const s of seats) roomC.add(mk(s));
    if (seats.length) roomC.divideScalar(seats.length);
    // inside the server room: a step from the door toward the desks
    const inside = server.center.clone().setY(roomC.y).add(roomC.clone().sub(server.center).setY(0).normalize().multiplyScalar(1.6));
    const terminal = mk("mk_terminal");
    const floor41 = level.markers.has("mk_41f_start") ? "mk_41f_start" : "mk_cp_41f";

    const spawn = cp === 0 ? mk("mk_start") : cp === 1 ? mk(floor41) : inside;
    const yaw0 = cp === 0 ? yawOf("mk_start") : cp === 1 ? yawOf(floor41) : Math.atan2(-(roomC.x - inside.x), -(roomC.z - inside.z));
    const player = new Player(phys, cam, spawn, yaw0, { crouchSpeed: 1.3 });
    player.onStep = (run) => audio.play("step", run ? 0.5 : 0.25);

    /* ---------------- lobby: cameras ---------------- */
    const coneMat = new MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.05, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
    const coneGeo = new ConeGeometry(Math.tan(CAM_HALF) * CAM_RANGE * 0.6, CAM_RANGE * 0.6, 24, 1, true);
    coneGeo.translate(0, -CAM_RANGE * 0.3, 0);
    const cams: Cam[] = list("mk_cam_").map((n, i) => {
      const cone = new Mesh(coneGeo, coneMat);
      const pos = mk(n);
      cone.position.copy(pos);
      scene.add(cone);
      const dot = glow(0xff2010, 0.18, 0.9);
      dot.position.copy(pos).add(new Vector3(0, -0.12, 0));
      scene.add(dot);
      return { pos, yaw: yawOf(n), dir: new Vector3(), cone, dot, phase: i * 1.7 };
    });
    const q = new Quaternion();
    function aimCams(): void {
      for (const c of cams) {
        const y = c.yaw + Math.sin(t * 0.42 + c.phase) * 0.7;
        c.dir.set(-Math.sin(y) * Math.cos(CAM_PITCH), Math.sin(CAM_PITCH), -Math.cos(y) * Math.cos(CAM_PITCH));
        c.cone.quaternion.copy(q.setFromUnitVectors(DOWN, c.dir));
        c.dot.visible = Math.sin(t * 3 + c.phase) > -0.2;
      }
    }

    /* ---------------- lobby: the guard ---------------- */
    const guard = new Mannequin({ kind: kindOf("guard"), torch: true });
    guard.root.position.copy(mk("mk_guard"));
    guard.root.rotation.y = yawOf("mk_guard");
    guard.hold = "sit_sleep";
    guard.setTorch(false);
    scene.add(guard.root);
    let drowsy = 0;
    let awake = 0;
    let snoreT = 3;

    /* ---------------- 41F: the patrol ---------------- */
    const loop = list("mk_patrol_").map(mk);
    if (loop.length) loop.push((loop[0] as Vector3).clone());
    const patrol = loop.length > 1 ? new Mannequin({ kind: kindOf("guard"), torch: true }) : null;
    let route = patrol ? new Route(loop, 1.0) : null;
    let corner = 0;
    let pause = 0;
    let palert = 0;
    if (patrol && route) {
      // start him on the far side of the loop from the stairs
      route.update(cp === 1 ? 0 : 0.01);
      for (let i = 0; i < 400 && route.pos.distanceTo(mk(floor41)) < 9; i++) route.update(0.2);
      if (route.done) route = new Route(loop, 1.0);
      scene.add(patrol.root);
    }

    /* ---------------- the call centre ---------------- */
    const workers: Worker[] = [];
    const harukiSeat = seats.reduce<string | null>((best, s) => (!best || mk(s).distanceTo(terminal) < mk(best).distanceTo(terminal) ? s : best), null);
    for (const s of seats) {
      if (s === harukiSeat) continue;
      const m = new Mannequin({ kind: kindOf("worker", "office"), torch: false });
      m.root.position.copy(mk(s));
      m.root.rotation.y = yawOf(s);
      m.hold = "sit_type";
      m.person?.root.getObjectByName("headset")?.position.set(0, 0, 0);
      scene.add(m.root);
      workers.push({ m, glance: 0 });
    }
    let glanced = false;
    const racks = level.leds.filter((l) => /rack|server|blink/.test(l.name));
    const rackT = racks.map(() => Math.random() * 2);

    /* ---------------- state ---------------- */
    let t = 0;
    let suspicion = 0;
    let lastSeen = u.c4.seenCam;
    let gateCool = 0;
    let busy = false;
    let inRoom = cp >= 2;
    let onTop = cp >= 1;
    let leaving = false;
    const gates = [...level.glass.entries()].filter(([n]) => n.startsWith("glass_gate"));
    const tmp = new Vector3();
    const bed = audio.bed(0.07, 0.2);
    if (cp >= 2) {
      server.open = 1;
      server.col?.setEnabled(false);
    }

    function pan(p: Vector3): number {
      const to = p.clone().sub(cam.position);
      const a = Math.atan2(-to.x, -to.z) - player.yaw;
      return Math.max(-1, Math.min(1, -Math.sin(a)));
    }

    async function lines(ls: readonly (readonly string[])[], gap = 2200): Promise<void> {
      for (const [who, text] of ls) {
        if (!ctx.alive()) return;
        ctx.say(who as "haruki", text as string);
        await ctx.wait(Math.max(gap, (text as string).length * 60));
      }
    }

    async function intro(): Promise<void> {
      if (cp === 0) {
        await hud.card(u.c4.kicker, u.c4.title, u.c4.sub, 1600);
        hud.objective(u.c4.objLobby);
        hud.hint(input.touch ? "" : u.ui.controlsWalk);
        await lines(u.c4.lines);
        if (ctx.alive() && !onTop) hud.objective(u.c4.objStairs);
      } else if (cp === 1) {
        hud.objective(u.c4.objFloor);
      } else {
        hud.objective(u.c4.objDesk);
      }
    }

    async function goUp(): Promise<void> {
      busy = true;
      hud.prompt(null);
      audio.play("door", 0.8);
      await hud.fade(1, 0.8);
      if (!ctx.alive()) return;
      hud.say("", u.c4.climb, 2000);
      player.teleport(mk(floor41), yawOf(floor41));
      onTop = true;
      suspicion = 0;
      ctx.checkpoint(1);
      await ctx.wait(1400);
      if (!ctx.alive()) return;
      void hud.fade(0, 0.8);
      busy = false;
      hud.objective(u.c4.objFloor);
      await lines(u.c4.floor);
    }

    async function enterRoom(): Promise<void> {
      inRoom = true;
      ctx.checkpoint(2);
      ctx.say("", u.c4.typing, 2400);
      await ctx.wait(1800);
      await lines(u.c4.room, 2400);
      if (ctx.alive()) hud.objective(u.c4.objDesk);
    }

    /** how strongly a torch sees the player's head this frame */
    function torchSees(m: Mannequin, head: Vector3): number {
      if (!m.light?.visible) return 0;
      const from = m.torchPos(tmp);
      const v = head.clone().sub(from);
      const d = v.length();
      if (d > 12) return 0;
      v.divideScalar(d);
      const close = d < 1.3;
      if (v.dot(m.aim) < TORCH_CONE && !close) return 0;
      const hit = phys.ray(from, v, d, player.collider);
      if (hit && hit.toi < d - 0.15) return 0;
      return (d < 5 ? 1.9 : 1.1) * (player.crouched ? 0.6 : 1) * (close ? 1.6 : 1);
    }

    function camSees(c: Cam, head: Vector3): number {
      const v = head.clone().sub(c.pos);
      const d = v.length();
      if (d > CAM_RANGE) return 0;
      v.divideScalar(d);
      if (v.dot(c.dir) < Math.cos(CAM_HALF)) return 0;
      const hit = phys.ray(c.pos.clone().addScaledVector(v, 0.3), v, d - 0.3, player.collider);
      if (hit && hit.toi < d - 0.45) return 0;
      return 1.3 * (player.crouched ? 0.7 : 1);
    }

    function turnTo(m: Mannequin, target: Vector3, dt: number): void {
      const to = target.clone().sub(m.root.position);
      const want = Math.atan2(-to.x, -to.z) - m.root.rotation.y;
      m.look += (Math.atan2(Math.sin(want), Math.cos(want)) - m.look) * Math.min(1, dt * 3);
    }

    function lobby(dt: number, head: Vector3): number {
      const pos = player.position;
      let see = 0;
      aimCams();
      // the three cameras nearest the player paint their footprint on the floor; the fourth slot is the guard's torch
      const near = [...cams].sort((a, b) => a.pos.distanceToSquared(pos) - b.pos.distanceToSquared(pos));
      for (let i = 0; i < 3; i++) {
        const c = near[i];
        if (c && !onTop) setSpot(level.material, i, c.pos, c.dir, RED, Math.cos(CAM_HALF));
        else setSpot(level.material, i, new Vector3(), DOWN, OFF);
      }
      if (onTop) return 0;
      for (const c of cams) {
        const s = camSees(c, head);
        if (s > 0) {
          see = Math.max(see, s);
          lastSeen = u.c4.seenCam;
        }
      }

      // noise: running carries across the lobby, walking only close by, crouching not at all
      const gd = guard.root.position.distanceTo(pos);
      const loud = player.speed > 4 ? Math.max(0, 1 - gd / 10) * 0.7 : player.speed > 1.6 && !player.crouched ? Math.max(0, 1 - gd / 3.5) * 0.35 : 0;
      gateCool -= dt;
      for (const [, g] of gates) {
        if (gateCool > 0) break;
        if (Math.hypot(g.position.x - pos.x, g.position.z - pos.z) < 0.55 && Math.abs(g.position.y - pos.y) < 1.5) {
          gateCool = 3;
          audio.play("buzz", 0.7, pan(g.position));
          audio.play("buzz", 0.6, pan(g.position), 0.35);
          hud.say("", u.c4.gate, 1400);
          hud.flash("#600", 140);
          drowsy += 0.75;
        }
      }
      if (awake > 0) {
        awake -= dt;
        guard.hold = "sit_look";
        guard.setTorch(true);
        turnTo(guard, head, dt);
        guard.lookPitch = -0.15;
        const s = torchSees(guard, head);
        if (s > 0) {
          see = Math.max(see, s);
          lastSeen = u.c4.seenGuard;
        }
        if (awake <= 0) {
          drowsy = 0.3;
          guard.hold = "sit_sleep";
          guard.setTorch(false);
        }
      } else {
        drowsy = Math.max(0, drowsy + dt * loud - dt * 0.06);
        guard.look *= 1 - Math.min(1, dt * 2);
        guard.lookPitch = -0.5;
        if (drowsy >= 1) {
          awake = 7;
          drowsy = 0;
          ctx.say("guard", u.c4.stir, 1800);
        }
        snoreT -= dt;
        if (snoreT <= 0) {
          snoreT = 4.5;
          if (gd < 7) hud.say("", u.c4.snore, 1200);
        }
      }
      guard.animate(dt, 0);
      if (guard.light?.visible) setSpot(level.material, 3, guard.torchPos(), guard.aim, new Color(1, 0.93, 0.8).multiplyScalar(2.6), Math.cos(0.42));
      else setSpot(level.material, 3, new Vector3(), DOWN, OFF);
      hud.gauge(drowsy > 0.05 && awake <= 0 ? "z" : null, drowsy, drowsy > 0.6);

      // the staff door
      const atDoor = Math.hypot(pos.x - servicePos.x, pos.z - servicePos.z) < 1.7 && Math.abs(pos.y - servicePos.y) < 1.5;
      hud.prompt(atDoor && !busy ? "E" : null, u.c4.service, "c4svc");
      if (atDoor && !busy && input.hit("interact")) void goUp();
      return see;
    }

    function floor(dt: number, head: Vector3): number {
      const pos = player.position;
      let see = 0;
      if (patrol && route) {
        let stride = 0;
        if (palert > 0.35) {
          turnTo(patrol, head, dt);
          patrol.lookPitch = -0.1;
        } else if (pause > 0) {
          pause -= dt;
          patrol.look = Math.sin(t * 1.2) * 0.9;
          patrol.lookPitch = -0.25;
        } else {
          route.update(dt);
          stride = 1;
          patrol.look = Math.sin(t * 0.6) * 0.3;
          patrol.lookPitch = -0.3;
          if (route.segment !== corner) {
            corner = route.segment;
            pause = 1.6;
          }
          if (route.done) {
            route = new Route(loop, 1.0);
            corner = 0;
          }
        }
        patrol.root.position.copy(route.pos);
        patrol.root.rotation.y = route.heading;
        patrol.animate(dt, stride);
        setSpot(level.material, 3, patrol.torchPos(), patrol.aim, new Color(1, 0.93, 0.8).multiplyScalar(2.6), Math.cos(0.42));
        const s = torchSees(patrol, head);
        if (s > 0) {
          palert = Math.min(1, palert + dt * s * 0.8);
          see = s;
          lastSeen = u.c4.seenPatrol;
          if (palert > 0.35 && palert - dt * s * 0.8 <= 0.35) ctx.say("guard", u.c4.huh, 1400);
        } else palert = Math.max(0, palert - dt * 0.25);
      }

      // the server-room door
      if (server.mesh) {
        const atReader = server.center.distanceTo(tmp.copy(pos).setY(server.center.y)) < 1.8 && server.open === 0;
        hud.prompt(atReader && !busy ? "E" : null, u.c4.reader, "c4rd");
        if (atReader && input.hit("interact")) {
          audio.play("beep", 0.5, pan(server.center));
          audio.play("door", 0.5, pan(server.center), 0.2);
          server.open = 0.001;
        }
        if (server.open > 0 && server.open < 1) {
          server.open = Math.min(1, server.open + dt * 1.4);
          server.mesh.position.copy(server.home).addScaledVector(server.slide, server.open);
          if (server.open > 0.6) server.col?.setEnabled(false);
        }
      } else if (!inRoom && server.open === 0) server.open = 1;
      if (!inRoom && server.open > 0.6 && pos.distanceTo(roomC) < server.center.distanceTo(roomC) - 0.8) void enterRoom();
      return see;
    }

    function room(dt: number): void {
      const pos = player.position;
      const near = Math.abs(pos.y - roomC.y) < 3;
      for (const w of workers) {
        w.m.root.visible = near || onTop;
        if (!w.m.root.visible) continue;
        // one of them looks up as you pass. then back to the screen
        if (!glanced && inRoom && w.m.root.position.distanceTo(pos) < 1.4) {
          glanced = true;
          w.glance = 2.6;
          ctx.say("", u.c4.glance, 2600);
        }
        if (w.glance > 0) {
          w.glance -= dt;
          w.m.hold = "sit_look";
          turnTo(w.m, pos, dt);
        } else {
          w.m.hold = "sit_type";
          w.m.look *= 1 - Math.min(1, dt * 2);
        }
        w.m.animate(dt, 0);
      }
      for (let i = 0; i < racks.length; i++) {
        rackT[i] = (rackT[i] as number) - dt;
        if ((rackT[i] as number) <= 0) {
          rackT[i] = 0.08 + Math.random() * 0.9;
          (racks[i] as Mesh).visible = Math.random() > 0.35;
        }
      }
      const atDesk = inRoom && Math.hypot(pos.x - terminal.x, pos.z - terminal.z) < 1.3 && Math.abs(pos.y - terminal.y) < 1.5;
      hud.prompt(atDesk && !leaving ? "E" : null, u.c4.desk, "c4desk");
      if (atDesk && !leaving && input.hit("interact")) {
        leaving = true;
        hud.prompt(null);
        hud.gauge(null);
        audio.play("thud", 0.3);
        void hud.fade(1, 1.2).then(() => ctx.done({ c4: true }));
      }
    }

    void intro();
    if (import.meta.env.DEV)
      (window as unknown as { __c4?: unknown }).__c4 = {
        player,
        guard,
        patrol,
        workers,
        level,
        phys,
        get suspicion() {
          return suspicion;
        },
        get drowsy() {
          return drowsy;
        },
      };

    const stage: Stage = {
      scene,
      camera: cam,
      update(dt: number) {
        t += dt;
        if (!busy) player.update(dt, input);
        phys.step(dt);
        const head = cam.position.clone();
        let see = 0;
        if (!onTop) see = lobby(dt, head);
        else {
          lobby(dt, head);
          see = floor(dt, head);
        }
        room(dt);

        if (!leaving && !busy) {
          if (see > 0) {
            if (suspicion < 0.02) audio.play("beep", 0.25);
            suspicion += dt * see * 0.5;
          } else suspicion = Math.max(0, suspicion - dt * 0.3);
          if (suspicion > 0.02) hud.gauge("!", suspicion, suspicion > 0.5);
          if (suspicion >= 1) {
            suspicion = 0;
            palert = 0;
            awake = 0;
            audio.play("buzz", 0.8);
            ctx.fail(lastSeen);
          }
        }
        city.update(t, 0, 0, OFF);
      },
      resize(w, h) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      },
      dispose() {
        bed.stop(0.5);
        guard.dispose();
        patrol?.dispose();
        for (const w of workers) w.m.dispose();
        for (const c of cams) {
          c.cone.removeFromParent();
          c.dot.removeFromParent();
          c.dot.material.dispose();
        }
        coneGeo.dispose();
        coneMat.dispose();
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
