import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Fog,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Scene,
  SRGBColorSpace,
  Vector3,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { glow } from "../engine/fx3d";
import { loadLevel } from "../engine/level";
import { Mannequin } from "../engine/mannequin";
import { loadPeople, PERSON_KINDS, type PersonKind } from "../engine/people";
import { Player } from "../engine/player";
import type { Stage } from "../engine/stage";
import { WarzoneHud } from "../engine/warzone-hud";
import { setSpot, uni } from "../view3d/materials";
import type { Chapter } from "./director";
import { S } from "./text";

/**
 * C8 "BREAKOUT": the game changes its name. A live-service shooter's HUD slides in (battle pass, kill feed, a daily
 * challenge, a HYPE meter that charges `sudo`), and the verbs are a proper FPS: sprint, crouch, aim down sights,
 * reload, two weapons named after commands. Vendor troopers take cover, peek and flank; the last fight in the loading
 * dock is the prison's security drone, voiced by the keynote. No blood: hits are flashes, knock-backs and sound.
 *
 * Feel, borrowed from the shooters that do it well: hitscan with a visible tracer, a hit marker that turns red on a
 * kill, recoil that kicks and settles, a crosshair that opens with spread, damage arcs that point at the shooter,
 * regenerating health so cover matters more than pickups, and enemies that telegraph before they fire.
 */

type WeaponId = "rifle" | "shotgun";
interface Weapon {
  id: WeaponId;
  mag: number;
  size: number;
  spare: number;
  rpm: number;
  dmg: number;
  pellets: number;
  spread: number;
  reload: number;
  auto: boolean;
  model: Group;
}

interface Trooper {
  m: Mannequin;
  hp: number;
  state: "idle" | "move" | "fight" | "down";
  target: Vector3 | null;
  cool: number;
  burst: number;
  flash: number;
  name: string;
  manager: boolean;
  muzzle: Object3D;
  knock: Vector3;
}

const EYE = 1.55;
const R_BODY = 0.34;

function kindOf(...want: string[]): PersonKind {
  for (const k of want) if ((PERSON_KINDS as readonly string[]).includes(k)) return k as PersonKind;
  return "guard";
}

/** ray vs. vertical capsule (feet at p, height h): distance along the ray or -1 */
function hitCapsule(o: Vector3, d: Vector3, p: Vector3, h: number, r: number): number {
  // closest approach in the horizontal plane, then check the height there
  const ox = o.x - p.x;
  const oz = o.z - p.z;
  const a = d.x * d.x + d.z * d.z;
  const b = 2 * (ox * d.x + oz * d.z);
  const c = ox * ox + oz * oz - r * r;
  const disc = b * b - 4 * a * c;
  if (a < 1e-8 || disc < 0) return -1;
  const tt = (-b - Math.sqrt(disc)) / (2 * a);
  if (tt < 0) return -1;
  const y = o.y + d.y * tt;
  return y > p.y && y < p.y + h ? tt : -1;
}

export const c8: Chapter = {
  id: "c8",
  grade: "warzone",
  async start(ctx, cp) {
    const { world, hud, input, audio } = ctx;
    const u = S();
    const c = u.c8;
    const scene = new Scene();
    scene.background = new Color(0.02, 0.018, 0.02);
    scene.fog = new Fog(0x0a0808, 30, 140);
    const cam = new PerspectiveCamera(74, world.canvas.width / Math.max(1, world.canvas.height), 0.03, 400);
    scene.add(cam);
    const [level, phys] = await Promise.all([loadLevel("prison", world.renderer), ctx.physics(), loadPeople().catch(() => undefined)]);
    scene.add(level.root);
    uni(level.material, "uAmbient").value = new Color(0.01, 0.009, 0.01);
    uni(level.material, "uFogCol").value = new Color(0.02, 0.018, 0.02);
    uni(level.material, "uFogDen").value = 0.006;
    phys.addStatic(level.root, level.solid);
    scene.add(new HemisphereLight(0xb0a8a0, 0x201810, 1.0));
    const pmrem = new PMREMGenerator(world.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.35;

    const mk = (n: string): Vector3 => level.markers.get(n)?.pos.clone() ?? new Vector3();
    const yawOf = (n: string): number => level.markers.get(n)?.yaw ?? 0;
    const list = (prefix: string): string[] =>
      [...level.markers.keys()].filter((n) => n.startsWith(prefix)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    const start = mk("mk_c8_start");
    const laundry = mk("mk_trolley");
    const dronePt = mk("mk_drone");
    const exit = mk("mk_exit");
    const covers = list("mk_cover_").map(mk);
    const dist0 = (p: Vector3): number => p.distanceTo(start);
    const cp2At = covers.length ? covers.reduce((b, p) => (p.distanceTo(laundry.clone().lerp(dronePt.clone().setY(laundry.y), 0.6)) < b.distanceTo(laundry.clone().lerp(dronePt.clone().setY(laundry.y), 0.6)) ? p : b)) : laundry;
    const spawn = cp === 0 ? start : cp === 1 ? laundry : cp2At;
    const player = new Player(phys, cam, spawn, cp === 0 ? yawOf("mk_c8_start") : Math.atan2(-(dronePt.x - spawn.x), -(dronePt.z - spawn.z)), { walk: 3.6, sprint: 6.2, crouchSpeed: 1.8 });
    player.onStep = (run) => audio.play("step", run ? 0.45 : 0.25);

    /* ---------------- the takeover HUD ---------------- */
    const wz = new WarzoneHud(c.brand, c.season);
    let kills = 0;
    let managers = 0;
    let xp = cp * 250;
    let hype = 0;
    let overdrive = 0;
    let hp = 100;
    let hurtT = 0;
    const passLv = (): number => 1 + Math.floor(xp / 300);
    function hudAll(): void {
      wz.pass(c.pass(passLv()), (xp % 300) / 300);
      wz.daily(c.daily(managers), managers >= 3);
      wz.health(hp);
      wz.hype(overdrive > 0 ? c.overdrive : hype >= 1 ? `${c.hype} · ${c.hypeReady}` : c.hype, overdrive > 0 ? overdrive / 6 : hype, hype >= 1 || overdrive > 0);
    }

    /* ---------------- weapons: built, not loaded ---------------- */
    const metal = new MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.45, metalness: 0.7 });
    const polymer = new MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.8, metalness: 0.05 });
    const accent = new MeshStandardMaterial({ color: 0xffe14d, emissive: 0xffe14d, emissiveIntensity: 0.6, roughness: 0.4 });
    const owned: { dispose(): void }[] = [metal, polymer, accent];
    const part = (g: BufferGeometry, m: MeshStandardMaterial, parent: Group, x: number, y: number, z: number, rx = 0): Mesh => {
      owned.push(g);
      const mesh = new Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.rotation.x = rx;
      parent.add(mesh);
      return mesh;
    };
    function rifleModel(): Group {
      const g = new Group();
      part(new RoundedBoxGeometry(0.06, 0.08, 0.36, 2, 0.01), metal, g, 0, 0, 0);
      part(new CylinderGeometry(0.012, 0.012, 0.3, 10), metal, g, 0, 0.012, -0.32, Math.PI / 2);
      part(new RoundedBoxGeometry(0.05, 0.05, 0.2, 2, 0.008), polymer, g, 0, -0.005, -0.24);
      part(new BoxGeometry(0.035, 0.14, 0.06), polymer, g, 0, -0.1, -0.06, 0.2);
      part(new BoxGeometry(0.03, 0.1, 0.04), polymer, g, 0, -0.08, 0.08, -0.3);
      part(new RoundedBoxGeometry(0.045, 0.07, 0.18, 2, 0.01), polymer, g, 0, -0.01, 0.25);
      part(new BoxGeometry(0.03, 0.035, 0.08), metal, g, 0, 0.06, -0.02);
      part(new BoxGeometry(0.004, 0.006, 0.004), accent, g, 0, 0.08, -0.02);
      part(new BoxGeometry(0.062, 0.01, 0.12), accent, g, 0, 0.02, 0.06);
      return g;
    }
    function shotgunModel(): Group {
      const g = new Group();
      part(new RoundedBoxGeometry(0.065, 0.085, 0.3, 2, 0.012), metal, g, 0, 0, 0);
      part(new CylinderGeometry(0.02, 0.02, 0.5, 12), metal, g, 0, 0.018, -0.38, Math.PI / 2);
      part(new CylinderGeometry(0.016, 0.016, 0.42, 10), metal, g, 0, -0.022, -0.34, Math.PI / 2);
      part(new RoundedBoxGeometry(0.06, 0.06, 0.16, 2, 0.01), polymer, g, 0, -0.024, -0.3);
      part(new BoxGeometry(0.035, 0.12, 0.05), polymer, g, 0, -0.09, 0.04, -0.25);
      part(new RoundedBoxGeometry(0.05, 0.08, 0.22, 2, 0.012), polymer, g, 0, -0.02, 0.25);
      part(new BoxGeometry(0.067, 0.012, 0.1), accent, g, 0, 0.03, 0.02);
      return g;
    }
    const weapons: Weapon[] = [
      { id: "rifle", mag: 30, size: 30, spare: 150, rpm: 620, dmg: 26, pellets: 1, spread: 0.012, reload: 1.6, auto: true, model: rifleModel() },
      { id: "shotgun", mag: 6, size: 6, spare: 30, rpm: 80, dmg: 13, pellets: 9, spread: 0.06, reload: 2.2, auto: false, model: shotgunModel() },
    ];
    const vm = new Group();
    cam.add(vm);
    for (const w of weapons) {
      w.model.visible = false;
      vm.add(w.model);
    }
    const muzzle = glow(0xffd27a, 0.35, 0);
    vm.add(muzzle);
    const muzzleLight = new PointLight(0xffc070, 0, 6, 2);
    vm.add(muzzleLight);
    let wi = 0;
    let fireCool = 0;
    let reloading = 0;
    let swapT = 0;
    let adsT = 0;
    let bloom = 0;
    let bob = 0;
    const W = (): Weapon => weapons[wi] as Weapon;
    W().model.visible = true;

    /* ---------------- tracers and sparks (pooled) ---------------- */
    const MAXT = 48;
    const tPos = new Float32Array(MAXT * 6);
    const tGeo = new BufferGeometry();
    tGeo.setAttribute("position", new BufferAttribute(tPos, 3));
    const tMat = new LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false });
    const tracers = new LineSegments(tGeo, tMat);
    tracers.frustumCulled = false;
    scene.add(tracers);
    const tLife = new Float32Array(MAXT);
    let tNext = 0;
    function tracer(a: Vector3, b: Vector3): void {
      const i = tNext++ % MAXT;
      tPos.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
      tLife[i] = 0.06;
    }
    const sparks = Array.from({ length: 24 }, () => {
      const s = glow(0xffc070, 0.25, 0);
      scene.add(s);
      return { s, life: 0 };
    });
    let sNext = 0;
    function spark(p: Vector3, color = 0xffc070, size = 0.25): void {
      const k = sparks[sNext++ % sparks.length];
      if (!k) return;
      k.s.position.copy(p);
      k.s.material.color.setHex(color);
      k.s.scale.setScalar(size);
      k.life = 0.12;
    }

    /* ---------------- troopers ---------------- */
    const trooperKind = kindOf("trooper", "guard");
    const gunGeo = new BoxGeometry(0.05, 0.07, 0.5);
    owned.push(gunGeo);
    const troopers: Trooper[] = [];
    const spawns = list("mk_enemy_");
    const cutoff = cp === 0 ? -1 : dist0(spawn) - 4;
    for (const [i, n] of spawns.entries()) {
      const p = mk(n);
      if (dist0(p) < cutoff) continue;
      const m = new Mannequin({ kind: trooperKind, torch: false });
      m.root.position.copy(p);
      m.root.rotation.y = yawOf(n);
      const gun = new Mesh(gunGeo, metal);
      const holder = m.person?.propR ?? m.root;
      gun.position.set(0, 0, m.person ? -0.2 : -0.3);
      if (!m.person) gun.position.y = 1.3;
      holder.add(gun);
      const muz = new Group();
      muz.position.set(0, 0, -0.27);
      gun.add(muz);
      m.hold = "aim";
      scene.add(m.root);
      const nm = c.names[i % c.names.length] as string;
      troopers.push({ m, hp: 100, state: "idle", target: null, cool: 1 + Math.random(), burst: 0, flash: 0, name: nm, manager: i % c.names.length === 0, muzzle: muz, knock: new Vector3() });
    }

    /* ---------------- the drone ---------------- */
    const drone = new Group();
    const droneHp = { v: 1400, max: 1400 };
    let droneOn = false;
    let droneDead = false;
    let droneFall = 0;
    {
      const shell = new MeshStandardMaterial({ color: 0xe9eaec, roughness: 0.35, metalness: 0.2 });
      const dark = new MeshStandardMaterial({ color: 0x15171a, roughness: 0.5, metalness: 0.6 });
      const eye = new MeshBasicMaterial({ color: new Color(3, 0.2, 0.15) });
      owned.push(shell, dark, eye);
      const add = (g: BufferGeometry, m: MeshStandardMaterial | MeshBasicMaterial, x: number, y: number, z: number): Mesh => {
        owned.push(g);
        const me = new Mesh(g, m);
        me.position.set(x, y, z);
        drone.add(me);
        return me;
      };
      add(new RoundedBoxGeometry(1.4, 0.5, 1.0, 4, 0.18), shell, 0, 0, 0);
      add(new RoundedBoxGeometry(0.9, 0.25, 0.7, 3, 0.1), dark, 0, -0.32, 0);
      add(new CylinderGeometry(0.16, 0.16, 0.08, 20), eye, 0, -0.1, -0.52).rotation.x = Math.PI / 2;
      for (const [x, z] of [
        [-0.95, -0.7],
        [0.95, -0.7],
        [-0.95, 0.7],
        [0.95, 0.7],
      ] as const) {
        add(new BoxGeometry(0.7, 0.06, 0.08), dark, x * 0.55, 0.12, z * 0.55).rotation.y = Math.atan2(z, x);
        add(new CylinderGeometry(0.1, 0.1, 0.12, 12), dark, x, 0.16, z);
        const rotor = add(new BoxGeometry(0.9, 0.015, 0.07), dark, x, 0.24, z);
        rotor.name = "rotor";
      }
      // the logo plate: the vendor's name on the drone's flank
      const cv = document.createElement("canvas");
      cv.width = 256;
      cv.height = 64;
      const g = cv.getContext("2d") as CanvasRenderingContext2D;
      g.fillStyle = "#e9eaec";
      g.fillRect(0, 0, 256, 64);
      g.fillStyle = "#15171a";
      g.font = '900 40px "Inter", system-ui, sans-serif';
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("VENDOR", 128, 34);
      const lt = new CanvasTexture(cv);
      lt.colorSpace = SRGBColorSpace;
      const lm = new MeshBasicMaterial({ map: lt });
      owned.push(lt, lm);
      const plate = add(new BoxGeometry(0.9, 0.22, 0.01), lm as unknown as MeshStandardMaterial, 0, 0.02, 0.505);
      plate.rotation.y = 0;
      const eyeLight = new PointLight(0xff3020, 3, 10, 2);
      eyeLight.position.set(0, -0.1, -0.7);
      drone.add(eyeLight);
      drone.position.copy(dronePt);
      drone.visible = false;
      scene.add(drone);
    }
    const laserGeo = new BufferGeometry();
    const laserPos = new Float32Array(6);
    laserGeo.setAttribute("position", new BufferAttribute(laserPos, 3));
    const laserMat = new LineBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
    const laser = new LineSegments(laserGeo, laserMat);
    laser.frustumCulled = false;
    scene.add(laser);
    let dPhase: "idle" | "aim" | "fire" = "idle";
    let dT = 3;
    let dShots = 0;
    const dAim = new Vector3();
    let dLine = 0;
    let adds = 0;

    /* ---------------- the roller door ---------------- */
    const roller = level.dyn.get("dyn_roller_door");
    const rollerY = roller?.position.y ?? 0;
    const rollerCol = roller
      ? (() => {
          roller.geometry.computeBoundingBox();
          const bb = roller.geometry.boundingBox;
          const s = bb ? bb.getSize(new Vector3()) : new Vector3(4, 4, 0.1);
          const ctr = roller.getWorldPosition(new Vector3());
          return phys.box(Math.max(0.05, s.x / 2), s.y / 2, Math.max(0.05, s.z / 2), ctr.x, ctr.y, ctr.z);
        })()
      : null;
    let rollerUp = 0;

    /* ---------------- state ---------------- */
    let t = 0;
    let ended = false;
    let stage2 = cp >= 2;
    const bed = audio.bed(0.08, 0.5);
    const tmp = new Vector3();
    const tmp2 = new Vector3();

    async function lines(ls: readonly (readonly string[])[], gap = 2000): Promise<void> {
      for (const [who, text] of ls) {
        if (!ctx.alive()) return;
        ctx.say(who as "tanaka", text as string);
        await ctx.wait(Math.max(gap, (text as string).length * 55));
      }
    }

    async function intro(): Promise<void> {
      hud.crosshair(false);
      hud.hint(input.touch ? "" : u.ui.controlsShoot);
      input.setTouchButtons([
        { b: "fire", label: "FIRE" },
        { b: "aim", label: "ADS" },
        { b: "reload", label: "R" },
        { b: "swap", label: "SWAP" },
        { b: "special", label: "sudo" },
        { b: "crouch", label: "C" },
      ]);
      hudAll();
      wz.weapon(c.weapons[W().id], W().mag, W().spare, null);
      if (cp === 0) {
        audio.play("whoosh", 0.8);
        wz.big(c.brand, 2200);
      }
      wz.show(true);
      hud.objective(cp === 0 ? c.objFight : cp === 1 ? c.objLaundry : c.objDock);
      if (cp === 0) await lines(c.intro);
    }

    /** the player's shot: hitscan against troopers, the drone and the level */
    function shoot(): void {
      const w = W();
      const origin = cam.getWorldPosition(new Vector3());
      const fwd = player.forward(new Vector3());
      const ads = adsT > 0.6;
      const spread = w.spread * (ads ? 0.35 : 1) + bloom * (ads ? 0.4 : 1) + (player.speed > 0.5 ? 0.012 : 0);
      let anyHit = false;
      let anyKill = false;
      for (let p = 0; p < w.pellets; p++) {
        const d = fwd
          .clone()
          .add(new Vector3((Math.random() - 0.5) * 2 * spread, (Math.random() - 0.5) * 2 * spread, (Math.random() - 0.5) * 2 * spread))
          .normalize();
        const wall = phys.ray(origin, d, 120, player.collider);
        let best = wall ? wall.toi : 120;
        let who: Trooper | null = null;
        for (const tr of troopers) {
          if (tr.state === "down") continue;
          const h = hitCapsule(origin, d, tr.m.root.position, 1.8, R_BODY);
          if (h > 0 && h < best) {
            best = h;
            who = tr;
          }
        }
        let onDrone = false;
        if (droneOn && !droneDead) {
          const oc = origin.clone().sub(drone.position);
          const b = oc.dot(d);
          const cc = oc.lengthSq() - 1.0;
          const disc = b * b - cc;
          if (disc > 0) {
            const h = -b - Math.sqrt(disc);
            if (h > 0 && h < best) {
              best = h;
              who = null;
              onDrone = true;
            }
          }
        }
        const at = origin.clone().addScaledVector(d, best);
        if (p < 3) tracer(vm.localToWorld(tmp.set(0, 0.02, -0.75)).clone(), at);
        const dmg = w.dmg * (overdrive > 0 ? 2 : 1);
        if (who) {
          anyHit = true;
          const head = at.y - who.m.root.position.y > 1.5;
          who.hp -= dmg * (head ? 2 : 1);
          who.flash = 0.08;
          who.knock.addScaledVector(d.clone().setY(0), w.pellets > 1 ? 0.5 : 0.25);
          who.state = "fight";
          spark(at, 0xffffff, head ? 0.4 : 0.28);
          hype = Math.min(1, hype + 0.015);
          if (who.hp <= 0) {
            anyKill = true;
            down(who);
          }
        } else if (onDrone) {
          anyHit = true;
          droneHp.v -= dmg;
          spark(at, 0x9fd8ff, 0.4);
          hype = Math.min(1, hype + 0.01);
          if (droneHp.v <= 0) killDrone();
        } else if (wall) spark(at);
      }
      if (anyHit) {
        wz.hitmark(anyKill);
        audio.play(anyKill ? "kill" : "hit", anyKill ? 0.6 : 0.35);
      }
      // the noise brings everyone close enough into the fight
      for (const tr of troopers) if (tr.state === "idle" && tr.m.root.position.distanceTo(player.position) < 30) tr.state = "fight";
    }

    function down(tr: Trooper): void {
      tr.state = "down";
      tr.m.hold = "down";
      kills++;
      if (tr.manager) managers++;
      xp += 100;
      hype = Math.min(1, hype + 0.14);
      wz.feed(`<b>${c.you}</b> ${c.by(c.weapons[W().id])} ${c.downed(tr.name)}`);
      if (tr.manager && managers === 3) {
        wz.big(c.daily(3), 1800);
        xp += 300;
      }
      hudAll();
    }

    function killDrone(): void {
      droneDead = true;
      droneFall = 0.01;
      kills++;
      xp += 1000;
      audio.play("crash", 1);
      audio.play("shotFar", 0.8, 0, 0.2);
      hud.flash("#fff", 200);
      wz.boss(null);
      wz.feed(`<b>${c.you}</b> ${c.by("sudo")} ${c.downed("CEO")}`);
      hudAll();
      void lines(c.droneDown).then(() => {
        if (ctx.alive()) hud.objective(c.objExit);
      });
    }

    function hurt(from: Vector3, dmg: number): void {
      if (ended) return;
      hp -= dmg * (player.crouched ? 0.8 : 1);
      hurtT = 3.5;
      const to = from.clone().sub(player.position);
      const ang = Math.atan2(-to.x, -to.z) - player.yaw;
      wz.damage(-ang);
      audio.play("hurt", 0.35);
      player.kick.pitch += 0.01;
      if (hp <= 0) {
        if (ctx.assist.god) hp = 1;
        else {
          ended = true;
          ctx.fail(c.dead);
        }
      }
      hud.hurt(Math.max(0, 1 - hp / 60) * 0.8);
      wz.health(hp);
    }

    /** can `from` see the player's head (or chest) through the level? */
    function sees(from: Vector3): boolean {
      for (const y of [1.45, 0.9]) {
        const head = player.position.clone().setY(player.position.y + (player.crouched ? y * 0.6 : y));
        const v = head.sub(from);
        const d = v.length();
        v.divideScalar(d);
        const hit = phys.ray(from, v, d, player.collider);
        if (!hit || hit.toi > d - 0.2) return true;
      }
      return false;
    }

    function clearPath(a: Vector3, b: Vector3): boolean {
      const from = a.clone().setY(a.y + 0.9);
      const v = b.clone().setY(b.y + 0.9).sub(from);
      const d = v.length();
      if (d < 0.05) return true;
      const hit = phys.ray(from, v.divideScalar(d), d, player.collider);
      return !hit || hit.toi > d - 0.35;
    }

    function stepTrooper(tr: Trooper, dt: number): void {
      const m = tr.m;
      const pos = m.root.position;
      tr.flash = Math.max(0, tr.flash - dt);
      if (tr.state === "down") {
        m.animate(dt, 0);
        m.root.position.y -= dt * 0.05;
        return;
      }
      const toP = player.position.clone().sub(pos);
      const dist = toP.length();
      const eye = pos.clone().setY(pos.y + EYE);
      const canSee = dist < 45 && sees(eye);
      if (tr.state === "idle") {
        if ((canSee && dist < 28) || dist < 8) tr.state = "fight";
        m.animate(dt, 0);
        return;
      }
      // knock-back
      if (tr.knock.lengthSq() > 1e-4) {
        pos.addScaledVector(tr.knock, Math.min(1, dt * 8));
        tr.knock.multiplyScalar(1 - Math.min(1, dt * 8));
      }
      // pick a cover point: near me, a fair distance from the player, reachable in a straight line, flanking a bit
      tr.cool -= dt;
      if (!tr.target || pos.distanceTo(tr.target) < 0.4) {
        if (tr.target) tr.state = "fight";
        if (tr.cool < -2.5 || !tr.target || (canSee && dist < 6)) {
          let best: Vector3 | null = null;
          let score = Infinity;
          for (const cv of covers) {
            const dp = cv.distanceTo(player.position);
            const dm = cv.distanceTo(pos);
            if (dm < 1 || dm > 14 || dp < 7 || dp > 26) continue;
            if (troopers.some((o) => o !== tr && o.state !== "down" && o.target && o.target.distanceTo(cv) < 1.2)) continue;
            if (!clearPath(pos, cv)) continue;
            // flank: prefer points to the side of the player's view
            const side = Math.abs(player.forward(tmp2).setY(0).normalize().dot(cv.clone().sub(player.position).setY(0).normalize()));
            const s = dm * 0.6 + Math.abs(dp - 13) * 0.5 + side * 3 + Math.random() * 2;
            if (s < score) {
              score = s;
              best = cv;
            }
          }
          if (best) {
            tr.target = best.clone();
            tr.state = "move";
            tr.cool = 2 + Math.random() * 2;
          }
        }
      }
      let stride = 0;
      if (tr.state === "move" && tr.target) {
        const v = tr.target.clone().sub(pos).setY(0);
        const d = v.length();
        if (d > 0.3) {
          const sp = 2.8 * dt;
          pos.addScaledVector(v.divideScalar(d), Math.min(sp, d));
          pos.y = tr.target.y;
          stride = 1;
          m.root.rotation.y = Math.atan2(-v.x, -v.z);
        } else tr.state = "fight";
      }
      if (stride === 0) {
        const want = Math.atan2(-toP.x, -toP.z);
        m.root.rotation.y += Math.atan2(Math.sin(want - m.root.rotation.y), Math.cos(want - m.root.rotation.y)) * Math.min(1, dt * 6);
      }
      m.speed = 2.8;
      m.hold = "aim";
      m.animate(dt, stride);

      // shooting: bursts, with a beat before the first shot when they acquire you
      if (canSee && dist < 40) {
        if (tr.burst <= 0 && tr.cool <= 0) {
          tr.burst = 3;
          tr.cool = 1.4 + Math.random() * 1.2;
        }
        if (tr.burst > 0) {
          tr.burst -= dt * 8;
          if (Math.floor(tr.burst + dt * 8) !== Math.floor(tr.burst)) {
            const from = tr.muzzle.getWorldPosition(new Vector3());
            const moving = player.speed > 2 ? 0.55 : 1;
            const p = Math.max(0.06, 0.42 * (1 - dist / 45) * moving * (player.crouched ? 0.75 : 1) * (stride ? 0.6 : 1));
            const aimAt = cam.getWorldPosition(new Vector3()).add(new Vector3(0, -0.2, 0));
            const miss = Math.random() > p;
            if (miss) aimAt.add(new Vector3((Math.random() - 0.5) * 1.6, (Math.random() - 0.3) * 1.0, (Math.random() - 0.5) * 1.6));
            tracer(from, aimAt);
            spark(from, 0xffd27a, 0.3);
            audio.play("shotFar", Math.min(0.5, 6 / (dist + 4)), 0);
            if (!miss) hurt(pos, 7);
          }
        }
      }
    }

    function stepDrone(dt: number): void {
      if (!droneOn) return;
      for (const ch of drone.children) if (ch.name === "rotor") ch.rotation.y += dt * 40;
      if (droneDead) {
        droneFall += dt;
        drone.position.y = Math.max(dronePt.y - 5.5, drone.position.y - droneFall * droneFall * 6);
        drone.rotation.z += dt * 2;
        if (Math.random() < 0.3) spark(drone.position.clone().add(new Vector3((Math.random() - 0.5) * 1.5, Math.random(), (Math.random() - 0.5) * 1.5)), 0xff8040, 0.6);
        return;
      }
      const tt = t * 0.35;
      drone.position.set(dronePt.x + Math.sin(tt) * 7, dronePt.y + Math.sin(tt * 2.3) * 0.8, dronePt.z + Math.sin(tt * 2) * 4);
      const to = player.position.clone().sub(drone.position);
      drone.rotation.y = Math.atan2(-to.x, -to.z);
      drone.rotation.z = Math.sin(t * 1.3) * 0.08;
      wz.boss(c.drone, droneHp.v / droneHp.max);
      // the keynote, again
      dLine -= dt;
      if (dLine <= 0) {
        dLine = 9;
        const ls = c.droneLines;
        ctx.say("ceo", ls[Math.floor(t / 9) % ls.length] as string, 2600);
      }
      // reinforcements at two thirds and one third
      const frac = droneHp.v / droneHp.max;
      if ((adds === 0 && frac < 0.66) || (adds === 1 && frac < 0.33)) {
        adds++;
        let n = 0;
        for (const tr of troopers) if (tr.state === "idle" && n < 3) {
          tr.state = "fight";
          n++;
        }
      }
      const eye = drone.localToWorld(tmp.set(0, -0.1, -0.6)).clone();
      dT -= dt;
      if (dPhase === "idle" && dT <= 0 && sees(eye)) {
        dPhase = "aim";
        dT = 0.9;
        dAim.copy(cam.getWorldPosition(new Vector3())).add(new Vector3(0, -0.25, 0));
        audio.play("beep", 0.5);
      } else if (dPhase === "aim") {
        // the telegraph: a red line that tracks for a moment, then locks
        if (dT > 0.35) dAim.lerp(cam.getWorldPosition(new Vector3()).add(new Vector3(0, -0.25, 0)), Math.min(1, dt * 4));
        laserPos.set([eye.x, eye.y, eye.z, dAim.x, dAim.y, dAim.z]);
        laserGeo.attributes.position!.needsUpdate = true;
        laserMat.opacity = 0.4 + Math.sin(t * 40) * 0.3;
        if (dT <= 0) {
          dPhase = "fire";
          dShots = 10;
          dT = 0;
        }
      } else if (dPhase === "fire") {
        laserMat.opacity = 0;
        dT -= dt;
        if (dT <= 0 && dShots > 0) {
          dShots--;
          dT = 0.07;
          const dir = dAim.clone().sub(eye).normalize();
          const end = eye.clone().addScaledVector(dir, 60);
          const wall = phys.ray(eye, dir, 60, player.collider);
          if (wall) end.copy(eye).addScaledVector(dir, wall.toi);
          tracer(eye, end);
          audio.play("smg", 0.35);
          // anyone standing on the locked line gets hit; sidestepping out of it is the answer
          const head = cam.getWorldPosition(new Vector3());
          const along = head.clone().sub(eye).dot(dir);
          const off = head.clone().sub(eye).addScaledVector(dir, -along).length();
          if (along > 0 && (!wall || along < wall.toi) && off < 0.7) hurt(drone.position, 6);
        }
        if (dShots <= 0) {
          dPhase = "idle";
          dT = 2.2 + Math.random() * 1.5;
        }
      }
    }

    async function theEnd(): Promise<void> {
      ended = true;
      hud.prompt(null);
      wz.show(false);
      await hud.fade(1, 1.4);
      if (!ctx.alive()) return;
      const route = String(ctx.memory.route ?? "kiosk");
      await hud.card("", c.end, c.stats(kills, passLv(), !!ctx.memory.confessed, route), 4200);
      for (const l of c.credits) {
        if (!ctx.alive()) return;
        await hud.card("", l, "", 2400);
      }
      if (ctx.alive()) ctx.done({ c8: true, kills, pass: passLv() });
    }

    void intro();
    if (import.meta.env.DEV)
      (window as unknown as { __c8?: unknown }).__c8 = {
        player,
        troopers,
        drone,
        droneHp,
        level,
        phys,
        get hp() {
          return hp;
        },
        get kills() {
          return kills;
        },
      };

    const stage: Stage = {
      scene,
      camera: cam,
      update(dt: number) {
        t += dt;
        player.update(dt, input);
        phys.step(dt);
        wz.tick(dt);
        const pos = player.position;
        const w = W();

        // the alarm: the fluorescents pulse red
        const pulse = 0.5 + 0.5 * Math.sin(t * 4);
        level.tint(new Color(0.5 + pulse * 0.6, 0.2, 0.2), new Color(0.9, 1, 1.1), new Color(1.1, 0.85, 0.55));

        /* weapon handling */
        fireCool -= dt;
        if (input.hit("swap") && reloading <= 0) {
          w.model.visible = false;
          wi = (wi + 1) % weapons.length;
          W().model.visible = true;
          swapT = 0.35;
          audio.play("reload", 0.3);
        }
        swapT = Math.max(0, swapT - dt);
        const ads = input.down("aim") && reloading <= 0 && swapT <= 0;
        adsT += ((ads ? 1 : 0) - adsT) * Math.min(1, dt * 12);
        if ((input.hit("reload") || (w.mag === 0 && w.spare > 0 && input.hit("fire"))) && reloading <= 0 && w.mag < w.size && (w.spare > 0 || overdrive > 0)) {
          reloading = w.reload;
          audio.play("reload", 0.5);
        }
        if (reloading > 0) {
          reloading -= dt;
          if (reloading <= 0) {
            const take = overdrive > 0 ? w.size - w.mag : Math.min(w.size - w.mag, w.spare);
            w.mag += take;
            if (overdrive <= 0) w.spare -= take;
          }
        }
        const trigger = w.auto ? input.down("fire") : input.hit("fire");
        if (trigger && fireCool <= 0 && reloading <= 0 && swapT <= 0 && !ended) {
          if (w.mag > 0) {
            if (overdrive <= 0) w.mag--;
            fireCool = 60 / w.rpm;
            shoot();
            audio.play(w.id === "shotgun" ? "shotgun" : "smg", w.id === "shotgun" ? 0.8 : 0.5);
            const kick = w.id === "shotgun" ? 0.05 : 0.012;
            player.kick.pitch += kick * (ads ? 0.6 : 1);
            player.kick.yaw += (Math.random() - 0.5) * kick * 0.6;
            player.pitch += kick * 0.25;
            bloom = Math.min(0.05, bloom + (w.id === "shotgun" ? 0.02 : 0.004));
            muzzle.material.opacity = 1;
            muzzleLight.intensity = 6;
          } else if (input.hit("fire")) audio.play("empty", 0.5);
        }
        bloom = Math.max(0, bloom - dt * 0.06);
        muzzle.material.opacity *= 0.5;
        muzzleLight.intensity *= 0.4;
        wz.weapon(c.weapons[w.id], w.mag, overdrive > 0 ? "∞" : w.spare, reloading > 0 ? c.reload : null);
        wz.spread((w.spread + bloom) * 900 * (1 - adsT * 0.6) + (player.speed > 0.5 ? 8 : 0), adsT < 0.8);

        // sudo
        if (input.hit("special") && hype >= 1 && overdrive <= 0) {
          overdrive = 6;
          hype = 0;
          wz.big(c.overdrive, 1400);
          audio.play("whoosh", 0.9);
          hud.flash("#ffe14d", 160);
        }
        overdrive = Math.max(0, overdrive - dt);

        // viewmodel: sway, bob, ADS, reload dip, swap raise
        bob += dt * player.speed * 1.6;
        const sway = Math.sin(bob) * 0.012 * (1 - adsT);
        vm.position.set(0.16 * (1 - adsT) + sway, -0.16 + adsT * 0.05 - Math.abs(Math.cos(bob)) * 0.01 * (1 - adsT) - (reloading > 0 ? 0.12 : 0) - swapT * 0.4, -0.32 + adsT * 0.08);
        vm.rotation.x = player.kick.pitch * 2 + (reloading > 0 ? -0.5 : 0);
        muzzle.position.set(0, 0.02, w.id === "shotgun" ? -0.65 : -0.5);
        muzzleLight.position.copy(muzzle.position);
        cam.fov += ((ads ? 54 : 74) - cam.fov) * Math.min(1, dt * 12);
        cam.updateProjectionMatrix();

        /* health */
        hurtT -= dt;
        if (hurtT <= 0 && hp < 100) {
          hp = Math.min(100, hp + dt * 14);
          hud.hurt(Math.max(0, 1 - hp / 60) * 0.8);
          wz.health(hp);
        }

        /* enemies: overdrive slows them */
        const edt = overdrive > 0 ? dt * 0.4 : dt;
        for (const tr of troopers) stepTrooper(tr, edt);
        stepDrone(edt);
        for (let i = 0; i < MAXT; i++) {
          if ((tLife[i] as number) > 0) {
            tLife[i] = (tLife[i] as number) - dt;
            if ((tLife[i] as number) <= 0) tPos.fill(0, i * 6, i * 6 + 6);
          }
        }
        tGeo.attributes.position!.needsUpdate = true;
        for (const k of sparks) {
          k.life -= dt;
          k.s.material.opacity = Math.max(0, k.life / 0.12);
        }

        /* progress */
        if (cp < 1 && pos.distanceTo(laundry) < 6 && !stage2) {
          ctx.checkpoint(1);
          hud.objective(c.objLaundry);
        }
        if (!stage2 && Math.hypot(pos.x - dronePt.x, pos.z - dronePt.z) < 20) {
          stage2 = true;
          ctx.checkpoint(2);
          hud.objective(c.objDock);
        }
        if (stage2 && !droneOn) {
          droneOn = true;
          drone.visible = true;
          audio.play("whoosh", 0.8);
        }
        if (droneDead) {
          rollerUp = Math.min(1, rollerUp + dt * 0.25);
          if (roller) roller.position.y = rollerY + rollerUp * 3.6;
          if (rollerUp > 0.6) rollerCol?.setEnabled(false);
          if (!ended && rollerUp > 0.6 && Math.hypot(pos.x - exit.x, pos.z - exit.z) < 3) void theEnd();
        }
        setSpot(level.material, 0, drone.position, new Vector3(0, -1, 0), droneOn && !droneDead ? new Color(1.5, 0.2, 0.15) : new Color(0, 0, 0), Math.cos(0.5));
      },
      resize(w, h) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      },
      dispose() {
        bed.stop(0.4);
        wz.dispose();
        for (const tr of troopers) tr.m.dispose();
        for (const o of owned) o.dispose();
        for (const k of sparks) k.s.material.dispose();
        muzzle.material.dispose();
        tGeo.dispose();
        tMat.dispose();
        laserGeo.dispose();
        laserMat.dispose();
        level.dispose();
        env.dispose();
        pmrem.dispose();
        player.dispose();
        input.setTouchButtons([]);
        hud.clear();
      },
    };
    await world.renderer.compileAsync(scene, cam);
    return stage;
  },
};
