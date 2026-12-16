import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, Fog, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, MeshLambertMaterial, type Object3D, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Quaternion, Scene, SpotLight, SRGBColorSpace, Vector3 } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type RAPIER_NS from "@dimforge/rapier3d-compat";
import { buildRoads, ROAD } from "../engine/roads";
import type { Stage } from "../engine/stage";
import { Vehicle, type VehicleOptions } from "../engine/vehicle";
import { glow, loadVehicles, type VehicleModels } from "../engine/vehicles3d";
import { meterBox, sky, windowMaterial } from "../view3d/city";
import type { Chapter, Ctx } from "./director";
import { S } from "./text";

/**
 * C3 "04:06": the drive to Deadline Tower. A procedural night city around a fixed route (roads.ts), the kei car on
 * Rapier's ray-cast vehicle, a chase cam (C toggles a hood cam). Two black sedans join after the second junction
 * and try to box you in; a fake police roadblock near the tower is gone through, not around (Driver, Burnout).
 *
 * Failing is never a long walk back: a box-in or a stop at the roadblock restarts at the last gate, and a car on
 * its roof is put back on the road where it was.
 */

// the route, in metres (three.js x/z), from the apartment lot to the tower plaza
const ROUTE = [
  new Vector3(0, 0, 0),
  new Vector3(0, 0, -200),
  new Vector3(180, 0, -200),
  new Vector3(180, 0, -480),
  new Vector3(-60, 0, -480),
  new Vector3(-60, 0, -760),
  new Vector3(160, 0, -760),
];
const FLIP = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
const GATES = [8, 385, 1090]; // checkpoint distances along the route
const CHASE_AT = 385;
const BLOCK_AT = 1270;
const END_AT = 1345;

interface Car {
  v: Vehicle;
  mesh: Object3D;
  wheels: Object3D[];
  /** wheel i is on the left (its model is turned round) */
  left: boolean[];
}

/** read the wheel hubs a body model marks with <prefix>_wheel_fl/fr/rl/rr empties */
function hubs(body: Object3D, prefix: string): [number, number, boolean][] | null {
  const out: [number, number, boolean][] = [];
  for (const k of ["fl", "fr", "rl", "rr"]) {
    const e = body.getObjectByName(`${prefix}_wheel_${k}`);
    if (!e) return null;
    out.push([e.position.x, e.position.z, k[0] === "f"]);
  }
  return out;
}

/** a stand-in car body until the modelled one is loaded (vehicles3d) */
function standIn(color: number, long = 3.4): { mesh: Group; wheels: Mesh[] } {
  const g = new Group();
  const paint = new MeshLambertMaterial({ color });
  const glass = new MeshLambertMaterial({ color: 0x0b0e12 });
  const body = new Mesh(new BoxGeometry(1.46, 0.75, long), paint);
  body.position.y = 0.1;
  const cab = new Mesh(new BoxGeometry(1.36, 0.7, long * 0.6), glass);
  cab.position.set(0, 0.8, long * 0.05);
  g.add(body, cab);
  const lightMat = new MeshBasicMaterial({ color: new Color(1, 0.95, 0.85).multiplyScalar(2) });
  const tailMat = new MeshBasicMaterial({ color: new Color(1, 0.05, 0.03).multiplyScalar(2) });
  for (const s of [-1, 1]) {
    const h = new Mesh(new BoxGeometry(0.3, 0.12, 0.05), lightMat);
    h.position.set(s * 0.5, 0.25, -long / 2 - 0.01);
    const t = new Mesh(new BoxGeometry(0.25, 0.15, 0.05), tailMat);
    t.position.set(s * 0.55, 0.3, long / 2 + 0.01);
    t.name = "tail";
    g.add(h, t);
  }
  const wheels: Mesh[] = [];
  const wg = new CylinderGeometry(0.28, 0.28, 0.2, 16);
  wg.rotateZ(Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const w = new Mesh(wg, new MeshLambertMaterial({ color: 0x111111 }));
    wheels.push(w);
  }
  return { mesh: g, wheels };
}

function ledWall(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  g.fillStyle = "#03060a";
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = "#38f";
  g.font = "bold 64px sans-serif";
  g.textAlign = "center";
  g.fillText("AI ENGINEER", 256, 120);
  g.fillStyle = "#9cf";
  g.font = "28px sans-serif";
  g.fillText("ship faster. hire never.", 256, 180);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export const c3: Chapter = {
  id: "c3",
  grade: "drive",
  async start(ctx: Ctx, cp: number): Promise<Stage> {
    const { world, hud, input, audio } = ctx;
    const u = S();
    const scene = new Scene();
    scene.background = new Color(0.01, 0.012, 0.02);
    scene.fog = new Fog(0x05070d, 60, 420);
    const s = sky();
    scene.add(s);
    scene.add(new HemisphereLight(0x6070a0, 0x201810, 0.5));
    const cam = new PerspectiveCamera(66, world.canvas.width / Math.max(1, world.canvas.height), 0.1, 2500);
    const [phys, models] = await Promise.all([ctx.physics(), loadVehicles().catch(() => null as VehicleModels | null)]);
    // a dim studio environment so the paint has something to reflect besides the lamps
    const pmrem = new PMREMGenerator(world.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.12;
    const roads = buildRoads(ROUTE, phys);
    scene.add(roads.group);

    // Deadline Tower at the end of the route, with its LED wall
    const end = ROUTE[ROUTE.length - 1] as Vector3;
    const towerMat = windowMaterial([3.0, 4.0], [2.6, 3.1], new Color(0.03, 0.035, 0.05), 0);
    const tower = new Mesh(meterBox(40, 190, 40), towerMat);
    tower.position.set(end.x + 50, 95, end.z - 40);
    const wallTex = ledWall();
    const wall = new Mesh(new PlaneGeometry(36, 18), new MeshBasicMaterial({ map: wallTex }));
    wall.position.set(end.x + 50 - 20.1, 60, end.z - 40);
    wall.rotation.y = -Math.PI / 2;
    scene.add(tower, wall);

    // the player's car
    const startD = GATES[Math.min(cp, GATES.length - 1)] as number;
    const at = roads.at(startD);
    const lane = new Vector3().crossVectors(at.dir, new Vector3(0, 1, 0)).multiplyScalar(-ROAD.width / 4);
    const yaw0 = Math.atan2(-at.dir.x, -at.dir.z);
    const mk = (kind: "kei" | "sedan" | "police", pos: Vector3, yaw: number): Car => {
      const big = kind !== "kei";
      const box: VehicleOptions["box"] = big ? [0.88, 0.42, 2.4, 0.4] : [0.71, 0.48, 1.66, 0.44];
      let mesh: Object3D;
      let wheels: Object3D[] = [];
      let at: [number, number, boolean][] | null = null;
      if (models) {
        mesh = models.clone(kind === "kei" ? "kei_body" : kind === "sedan" ? "sedan_body" : "police_car");
        // the police car is the sedan body in livery: same wheel hubs, same wheels
        at = hubs(mesh, kind);
        wheels = (at ?? []).map(() => models.clone(kind === "kei" ? "kei_wheel" : "sedan_wheel"));
      } else {
        const s = standIn(kind === "kei" ? 0xe8e6df : kind === "sedan" ? 0x0b0b0d : 0xf0f0f0, big ? 4.6 : 3.4);
        mesh = s.mesh;
        wheels = kind === "police" ? [] : s.wheels;
      }
      const v = new Vehicle(phys, pos, yaw, { radius: big ? 0.33 : 0.28, box, ...(at ? { wheels: at } : {}) });
      scene.add(mesh, ...wheels);
      return { v, mesh, wheels, left: [0, 1, 2, 3].map((i) => ((at ?? [])[i]?.[0] ?? (i % 2 === 0 ? -1 : 1)) < 0) };
    };
    const me = mk("kei", at.pos.clone().add(lane), yaw0);
    glow(me.mesh, "headlights", true, 2);
    glow(me.mesh, "taillights", true, 1.5);
    me.v.assist = ctx.assist.steer ? 1 : 0.25;
    const head = new SpotLight(0xfff2dd, 60, 90, 0.5, 0.5, 1.2);
    head.position.set(0, 0.3, -1.8);
    head.target.position.set(0, -1.5, -25);
    me.mesh.add(head, head.target);

    // the sedans
    const sedans: Car[] = [];
    let chasing = cp >= 1;
    function spawnSedans(): void {
      for (const k of [0, 1]) {
        const d = Math.max(0, roads.project(me.v.position).d - 45 - k * 14);
        const p = roads.at(d);
        const off = new Vector3().crossVectors(p.dir, new Vector3(0, 1, 0)).multiplyScalar((k === 0 ? -1 : 1) * 2.5);
        const c = mk("sedan", p.pos.clone().add(off), Math.atan2(-p.dir.x, -p.dir.z));
        glow(c.mesh, "headlights", true, 2.5);
        glow(c.mesh, "taillights", true, 1.5);
        c.v.o.top = 31;
        c.v.o.force = 1900;
        sedans.push(c);
      }
    }
    if (chasing) spawnSedans();

    // the roadblock: two police cars at the kerbs, barriers between them that come apart
    const block = roads.at(BLOCK_AT);
    const bRight = new Vector3().crossVectors(block.dir, new Vector3(0, 1, 0));
    const blockYaw = Math.atan2(-block.dir.x, -block.dir.z);
    const barriers: { body: RAPIER_NS.RigidBody; mesh: Object3D }[] = [];
    const R = phys.R;
    const stripe = new MeshLambertMaterial({ color: 0xd8b400 });
    for (let i = -1; i <= 1; i++) {
      const p = block.pos.clone().addScaledVector(bRight, i * 2.4);
      const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), blockYaw);
      const body = phys.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, 0.55, p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
      phys.world.createCollider(R.ColliderDesc.cuboid(1.15, 0.5, 0.12).setDensity(40), body);
      let m: Object3D;
      if (models) {
        // the barrier model stands on its base; the physics box is centred half a metre up
        m = new Group();
        const b = models.clone("barrier");
        b.position.y = -0.5;
        m.add(b);
      } else m = new Mesh(new BoxGeometry(2.3, 1.0, 0.24), stripe);
      scene.add(m);
      barriers.push({ body, mesh: m });
    }
    const beacons: PointLight[] = [];
    const police: Car[] = [];
    for (const side of [-1, 1]) {
      const p = block.pos.clone().addScaledVector(bRight, side * (ROAD.width / 2 - 1.2)).addScaledVector(block.dir, 3);
      const pc = mk("police", p, blockYaw + (side * Math.PI) / 2);
      pc.v.frozen = true;
      police.push(pc);
      const bl = new PointLight(side < 0 ? 0xff2030 : 0x2050ff, 0, 30, 1.5);
      bl.position.set(p.x, 2.2, p.z);
      scene.add(bl);
      beacons.push(bl);
    }

    let t = 0;
    let boxed = 0;
    let stopped = 0;
    let flipped = 0;
    let said = { chase: cp >= 1, block: cp >= 2, end: false };
    let hood = false;
    let leaving = false;
    let lastGate = cp;
    let prevSpeed = 0;
    const engine = audio.engine();
    const siren = audio.siren(620, 880, 1.1);
    siren.set(0);
    const wp = new Vector3();
    const wq = new Quaternion();
    const camPos = me.v.position.clone().add(new Vector3(0, 3, 7).applyAxisAngle(new Vector3(0, 1, 0), yaw0));
    cam.position.copy(camPos);

    async function talk(lines: (readonly string[])[]): Promise<void> {
      for (const [who, text] of lines) {
        if (!ctx.alive()) return;
        ctx.say(who as "haruki", text as string);
        await ctx.wait(Math.max(2200, (text as string).length * 58));
      }
    }

    async function intro(): Promise<void> {
      if (cp === 0) {
        me.v.frozen = true;
        await hud.card(u.c3.kicker, u.c3.title, u.c3.sub, 1700);
        me.v.frozen = false;
        hud.objective(u.c3.objDrive);
        hud.hint(input.touch ? "" : u.ui.controlsDrive);
        await talk(u.c3.lines);
      } else if (cp === 1) hud.objective(u.c3.objChase);
      else hud.objective(u.c3.objBlock);
    }
    void intro();

    function syncCar(c: Car): void {
      c.mesh.position.copy(c.v.position);
      c.mesh.quaternion.copy(c.v.quaternion);
      for (let i = 0; i < c.wheels.length; i++) {
        c.v.wheel(i, wp, wq);
        const w = c.wheels[i] as Object3D;
        w.position.copy(wp);
        w.quaternion.copy(wq);
        if (c.left[i]) w.quaternion.multiply(FLIP);
      }
    }

    /** sedan driver: aim at a point ahead on the route, beside the player, and ram from behind */
    function drive(c: Car, k: number, dt: number): void {
      const pr = roads.project(me.v.position);
      const mine = roads.project(c.v.position);
      const gap = pr.d - mine.d;
      const side = k === 0 ? -1 : 1;
      const aheadD = gap > 12 ? mine.d + 18 : pr.d + 4;
      const tgt = roads.at(aheadD).pos.clone();
      const right = new Vector3().crossVectors(roads.at(aheadD).dir, new Vector3(0, 1, 0));
      tgt.addScaledVector(right, gap > 12 ? pr.lateral * 0.8 : pr.lateral + side * 2.3);
      const to = tgt.sub(c.v.position);
      const want = Math.atan2(-to.x, -to.z);
      let err = want - c.v.yaw;
      err = Math.atan2(Math.sin(err), Math.cos(err));
      const fakeInput = {
        move: { x: MathUtils.clamp(-err * 2.2, -1, 1), y: gap > 6 ? 1 : MathUtils.clamp((me.v.speed - c.v.speed) * 0.4 + 0.5, -1, 1) },
        down: () => false,
      };
      c.v.update(dt, fakeInput as never);
    }

    function gate(n: number): void {
      if (n <= lastGate) return;
      lastGate = n;
      ctx.checkpoint(n);
    }

    const stage: Stage = {
      scene,
      camera: cam,
      update(dt: number) {
        t += dt;
        me.v.update(dt, input);
        for (const [k, c] of sedans.entries()) drive(c, k, dt);
        phys.step(dt);
        syncCar(me);
        for (const c of sedans) syncCar(c);
        for (const c of police) syncCar(c);
        // brake lights
        glow(me.mesh, "brakelights", me.v.throttle < -0.05 || input.down("jump"), 2.5);
        const flash = Math.sin(t * 9) > 0;
        for (const c of police) {
          glow(c.mesh, "lightbar_red", flash, 4);
          glow(c.mesh, "lightbar_blue", !flash, 4);
        }
        for (const b of barriers) {
          const p = b.body.translation();
          const r = b.body.rotation();
          b.mesh.position.set(p.x, p.y, p.z);
          b.mesh.quaternion.set(r.x, r.y, r.z, r.w);
        }

        const pos = me.v.position;
        const pr = roads.project(pos);
        const v = me.v.speed;

        // camera: chase behind and above, looking a little ahead; FOV opens with speed
        if (input.hit("crouch")) hood = !hood;
        const fwd = me.v.forward();
        fwd.y = 0;
        fwd.normalize();
        if (hood) {
          cam.position.copy(pos).addScaledVector(fwd, 0.3).add(new Vector3(0, 1.05, 0));
          cam.lookAt(cam.position.clone().addScaledVector(fwd, 10).add(new Vector3(0, -0.4, 0)));
        } else {
          const want = pos.clone().addScaledVector(fwd, -6.5).add(new Vector3(0, 2.6, 0));
          cam.position.lerp(want, 1 - Math.exp(-dt * 6));
          cam.lookAt(pos.clone().addScaledVector(fwd, 6).add(new Vector3(0, 0.8, 0)));
        }
        cam.fov = MathUtils.lerp(cam.fov, 64 + Math.min(18, Math.abs(v) * 0.6), 1 - Math.exp(-dt * 3));
        cam.updateProjectionMatrix();

        // headlights on the road shader
        (roads.material.uniforms.uHead as { value: Vector3 }).value.copy(pos).addScaledVector(fwd, -1.9).setY(0.7);
        (roads.material.uniforms.uHeadDir as { value: Vector3 }).value.copy(fwd).setY(-0.04).normalize();

        // GPS: the next turn as a marker on screen
        const next = roads.at(pr.d + 45).pos.clone().setY(1.5).project(cam);
        const onScreen = next.z < 1 && Math.abs(next.x) < 1.2;
        hud.marker("gps", "▲ " + u.c3.gps(Math.max(0, Math.round(END_AT - pr.d))), onScreen ? ((next.x + 1) / 2) * world.canvas.clientWidth : null, ((1 - next.y) / 2) * world.canvas.clientHeight);

        // sound
        engine.set(MathUtils.clamp(Math.abs(v) / 30 + Math.abs(me.v.throttle) * 0.15, 0, 1));
        if (input.down("jump") && Math.abs(v) > 6 && t % 0.3 < dt) audio.play("skid", 0.25);
        if (prevSpeed - Math.abs(v) > 5) {
          audio.play("crash", MathUtils.clamp((prevSpeed - Math.abs(v)) / 12, 0.3, 1));
          world.shake(0.5);
        }
        prevSpeed = Math.abs(v);

        // story beats by distance
        if (!chasing && pr.d > CHASE_AT) {
          chasing = true;
          gate(1);
          spawnSedans();
          hud.objective(u.c3.objChase);
          void talk(u.c3.chase);
        }
        if (!said.block && pr.d > BLOCK_AT - 180) {
          said.block = true;
          gate(2);
          hud.objective(u.c3.objBlock);
          void talk(u.c3.block);
        }
        const nearBlock = Math.abs(pr.d - BLOCK_AT);
        siren.set(MathUtils.clamp(1 - nearBlock / 220, 0, 0.5));
        for (const [i, b] of beacons.entries()) b.intensity = nearBlock < 250 ? (Math.sin(t * 9 + i * Math.PI) > 0 ? 40 : 0) : 0;

        if (!leaving) {
          // boxed in: both sedans close and you're crawling
          const close = sedans.filter((c) => c.v.position.distanceTo(pos) < 5.5).length;
          boxed = close >= 2 && Math.abs(v) < 4 ? boxed + dt : Math.max(0, boxed - dt);
          hud.gauge(boxed > 0.1 ? "⚠" : null, boxed / 2.5, true);
          if (boxed > 2.5) {
            boxed = 0;
            ctx.fail(u.c3.boxed);
          }
          // stopped at the roadblock
          stopped = nearBlock < 25 && Math.abs(v) < 2 ? stopped + dt : 0;
          if (stopped > 2.5) {
            stopped = 0;
            ctx.fail(u.c3.stopped);
          }
          // on its roof: put it back on the road where it was
          const up = new Vector3(0, 1, 0).applyQuaternion(me.v.quaternion);
          flipped = up.y < 0.35 ? flipped + dt : 0;
          if (flipped > 1.8) {
            flipped = 0;
            const back = roads.at(Math.max(0, pr.d - 5));
            me.v.reset(back.pos, Math.atan2(-back.dir.x, -back.dir.z));
            hud.say("", u.c3.wrecked, 1400);
          }
          if (pr.d > END_AT) {
            leaving = true;
            me.v.frozen = true;
            hud.gauge(null);
            hud.marker("gps", "", null);
            void talk(u.c3.arrive).then(() => hud.fade(1, 1.2)).then(() => ctx.done({ c3: true }));
          }
        }
        (s.material.uniforms.uTime as { value: number }).value = t;
      },
      resize(w, h) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      },
      dispose() {
        engine.stop(0.3);
        siren.stop(0.3);
        hud.marker("gps", "", null);
        me.v.dispose();
        for (const c of sedans) c.v.dispose();
        roads.dispose();
        env.dispose();
        pmrem.dispose();
        for (const c of police) c.v.dispose();
        towerMat.dispose();
        wallTex.dispose();
        hud.clear();
      },
    };
    if (import.meta.env.DEV) (window as unknown as { __c3?: unknown }).__c3 = { me, sedans, roads, phys };
    await world.renderer.compileAsync(scene, cam);
    return stage;
  },
};
