import { Box3, Color, Fog, HemisphereLight, PerspectiveCamera, PMREMGenerator, Scene, Vector3 } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { loadLevel } from "../engine/level";
import { Mannequin, Route } from "../engine/mannequin";
import { loadPeople, PERSON_KINDS, type PersonKind } from "../engine/people";
import { Player } from "../engine/player";
import type { Stage } from "../engine/stage";
import { setSpot, uni } from "../view3d/materials";
import type { Chapter } from "./director";
import { S } from "./text";

/**
 * C7 "UNIT 7": a private prison run by the same vendor as the AI. The day is compressed into beats the player
 * walks through: count, breakfast (the spoon), the yard (Tanaka-san, the battery, three ways out), a cell search
 * with twenty seconds to hide what you carry (The Escapists), lights out. Each way out uses something from
 * before (MGS3's cell): the kiosk takes the service login from the detective's printout, Tanaka starts a fight
 * on cue in the yard (A Way Out), or the laundry trolley leaves at 22:00.
 */

type Phase = "count" | "meal" | "yard" | "search" | "night" | "fight" | "out";

function kindOf(...want: string[]): PersonKind {
  for (const k of want) if ((PERSON_KINDS as readonly string[]).includes(k)) return k as PersonKind;
  return "office";
}

export const c7: Chapter = {
  id: "c7",
  grade: "prison",
  async start(ctx, cp) {
    const { world, hud, input, audio } = ctx;
    const u = S();
    const c = u.c7;
    const scene = new Scene();
    scene.background = new Color(0.02, 0.025, 0.035);
    scene.fog = new Fog(0x080a0e, 30, 160);
    const cam = new PerspectiveCamera(72, world.canvas.width / Math.max(1, world.canvas.height), 0.05, 400);
    const [level, phys] = await Promise.all([loadLevel("prison", world.renderer), ctx.physics(), loadPeople().catch(() => undefined)]);
    scene.add(level.root);
    const day = { a: new Color(0.7, 0.75, 0.78), b: new Color(0.9, 1, 1.1), c: new Color(1.1, 1.0, 0.9) };
    const lightsOut = { a: new Color(0.06, 0.07, 0.1), b: new Color(0.6, 0.7, 0.9), c: new Color(0.7, 0.55, 0.4) };
    uni(level.material, "uAmbient").value = new Color(0.008, 0.009, 0.012);
    uni(level.material, "uFogCol").value = new Color(0.02, 0.025, 0.035);
    uni(level.material, "uFogDen").value = 0.006;
    phys.addStatic(level.root, level.solid);
    const hemi = new HemisphereLight(0xa0b0c8, 0x201c18, 0.9);
    scene.add(hemi);
    const pmrem = new PMREMGenerator(world.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.18;

    const mk = (n: string): Vector3 => level.markers.get(n)?.pos.clone() ?? new Vector3();
    const yawOf = (n: string): number => level.markers.get(n)?.yaw ?? 0;
    const list = (prefix: string): string[] =>
      [...level.markers.keys()].filter((n) => n.startsWith(prefix)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    const near = (p: Vector3, r: number): boolean => Math.hypot(player.position.x - p.x, player.position.z - p.z) < r && Math.abs(player.position.y - p.y) < 1.6;

    const cell = mk("mk_cell_player");
    const bunk = level.markers.has("mk_bunk") ? mk("mk_bunk") : cell;
    const mess = mk("mk_mess");
    const yard = mk("mk_yard_start");
    const fightAt = mk("mk_yard_fight");
    const kioskAt = mk("mk_kiosk");
    const trolleyAt = mk("mk_trolley");
    const dock = mk("mk_dock_door");

    const spawnAt = cp >= 2 ? bunk : cell;
    const player = new Player(phys, cam, spawnAt, yawOf("mk_cell_player"), { crouchSpeed: 1.3 });
    player.onStep = (run) => audio.play("step", run ? 0.45 : 0.22);

    /* the cell door: open by day, shut for the search, jammed by the spoon at night */
    const doorMesh = level.dyn.get("dyn_cell_07");
    const doorBox = doorMesh ? new Box3().setFromObject(doorMesh) : null;
    const doorSize = doorBox?.getSize(new Vector3()) ?? new Vector3();
    const doorC = doorBox?.getCenter(new Vector3()) ?? new Vector3();
    const doorCol = doorMesh ? phys.box(Math.max(0.03, doorSize.x / 2), doorSize.y / 2, Math.max(0.03, doorSize.z / 2), doorC.x, doorC.y, doorC.z) : null;
    const doorHome = doorMesh?.position.clone() ?? new Vector3();
    const doorSlide = doorSize.x > doorSize.z ? new Vector3(doorSize.x * 0.95, 0, 0) : new Vector3(0, 0, doorSize.z * 0.95);
    let doorWant = 1;
    let doorNow = 1;

    /* people */
    const tanaka = new Mannequin({ kind: kindOf("tanaka", "inmate"), torch: false });
    tanaka.root.position.copy(mk("mk_cell_tanaka"));
    tanaka.root.rotation.y = yawOf("mk_cell_tanaka");
    scene.add(tanaka.root);
    const extras: Mannequin[] = [];
    const extra = (p: Vector3, yaw: number, kind: PersonKind, hold: string | null = null): Mannequin => {
      const m = new Mannequin({ kind, torch: false });
      m.root.position.copy(p);
      m.root.rotation.y = yaw;
      m.hold = hold;
      scene.add(m.root);
      extras.push(m);
      return m;
    };
    const inmate = kindOf("inmate");
    for (let i = 0; i < 5; i++) extra(mess.clone().add(new Vector3((i % 3) * 1.4 - 1.4, 0, i < 3 ? 1.2 : -1.2)), i < 3 ? Math.PI : 0, inmate, "sit_idle");
    for (let i = 0; i < 6; i++) extra(yard.clone().add(new Vector3(Math.cos(i) * (4 + i), 0, Math.sin(i * 1.7) * (3 + i * 0.5))), i * 1.1, inmate);
    const loopA = list("mk_patrol_a_").map(mk);
    if (loopA.length) loopA.push((loopA[0] as Vector3).clone());
    const guard = new Mannequin({ kind: kindOf("guard"), torch: true });
    guard.root.position.copy(loopA[0] ?? mess.clone().add(new Vector3(3, 0, 0)));
    guard.setTorch(false);
    scene.add(guard.root);
    let route: Route | null = null;
    let alert = 0;
    let suspicion = 0;

    /* state */
    let phase: Phase = cp >= 2 ? "night" : cp === 1 ? "search" : "count";
    let t = 0;
    let hold = 0;
    let searchLeft = 20;
    let hidden = false;
    let busy = false;
    let unlocked = false;
    let talked = cp >= 1;
    const items = new Set<string>(cp >= 2 ? [] : cp === 1 ? ["spoon", "battery"] : []);
    let spoonJam = cp >= 2;
    let shellState: "off" | "login" | "pw" | "in" = "off";
    const pw = (ctx.memory.password as string | undefined) ?? null;
    const bed = audio.bed(0.06, 0.18);

    function showItems(): void {
      hud.hint([...items].map((i) => `[${c.items[i as "spoon"]}]`).join(" ") || (input.touch ? "" : u.ui.controlsWalk));
    }

    async function lines(ls: readonly (readonly string[])[], gap = 2200): Promise<void> {
      for (const [who, text] of ls) {
        if (!ctx.alive()) return;
        ctx.say(who as "tanaka", text as string);
        await ctx.wait(Math.max(gap, (text as string).length * 60));
      }
    }

    async function begin(): Promise<void> {
      if (cp === 0) {
        await hud.card(c.kicker, c.title, c.sub, 1800);
        if (!ctx.alive()) return;
        hud.objective(c.objCount);
        void lines(c.count);
      } else if (cp === 1) startSearch();
      else void night();
      showItems();
    }

    function startSearch(): void {
      phase = "search";
      searchLeft = 20;
      hidden = false;
      void lines(c.search, 2600);
      audio.play("buzz", 0.5);
    }

    async function night(): Promise<void> {
      phase = "night";
      doorWant = spoonJam ? 0.25 : 0;
      hud.objective(c.objNight);
      await lines(c.night);
      if (spoonJam && ctx.alive()) hud.say("", c.jam, 2400);
      if (loopA.length > 1) route = new Route(loopA, 0.9);
      guard.setTorch(true);
    }

    function kioskLine(line: string): void {
      const v = line.trim();
      if (shellState === "login") {
        if (v === "svc") {
          shellState = "pw";
          hud.shellPrint(c.pw, "dim");
        } else hud.shellPrint(c.badLogin, "err");
        return;
      }
      if (shellState === "pw") {
        if (v === "unit7-ops-0417") {
          shellState = "in";
          audio.play("beep", 0.4);
          hud.shellPrint(c.shellHelp, "ok");
        } else {
          shellState = "login";
          hud.shellPrint(c.badLogin, "err");
          hud.shellPrint(c.login, "dim");
        }
        return;
      }
      const [cmd, a, z] = v.toLowerCase().split(/\s+/);
      if (cmd === "exit") return closeKiosk();
      if (cmd === "cams") return hud.shellPrint(c.cams);
      if (cmd === "doors" && a === "open" && z) {
        if (!["cellblock", "library", "laundry", "dock"].includes(z)) return hud.shellPrint(c.zones, "dim");
        hud.shellPrint(c.opened(z), "ok");
        audio.play("clank", 0.6);
        if (z === "laundry" || z === "dock") {
          unlocked = true;
          ctx.memory.route = "kiosk";
          setTimeout(() => {
            closeKiosk();
            hud.objective(c.objDock);
          }, 900);
        }
        return;
      }
      if (cmd === "doors") return hud.shellPrint(c.zones, "dim");
      hud.shellPrint(c.shellHelp, "dim");
    }

    function openKiosk(): void {
      shellState = "login";
      input.wasLocked = false;
      input.setEnabled(false);
      hud.shell(true);
      hud.shellWords = ["svc", "doors", "open", "laundry", "dock", "cellblock", "library", "cams", "exit"];
      hud.onShell = kioskLine;
      hud.shellPrint(c.login, "dim");
    }

    function closeKiosk(): void {
      shellState = "off";
      hud.shell(false);
      hud.onShell = null;
      input.setEnabled(true);
      input.lock();
    }

    async function leave(route: string): Promise<void> {
      phase = "out";
      busy = true;
      hud.prompt(null);
      ctx.memory.route = route;
      await hud.fade(1, 1.0);
      if (ctx.alive()) ctx.done({ c7: true, route });
    }

    void begin();
    if (import.meta.env.DEV)
      (window as unknown as { __c7?: unknown }).__c7 = {
        player,
        level,
        get phase() {
          return phase;
        },
      };

    const stage: Stage = {
      scene,
      camera: cam,
      update(dt: number) {
        t += dt;
        if (!busy && shellState === "off") player.update(dt, input);
        phys.step(dt);
        const head = cam.position.clone();
        const dark = phase === "night" || phase === "out";
        const L = dark ? lightsOut : day;
        level.tint(L.a, L.b, L.c);
        hemi.intensity = dark ? 0.25 : 0.9;

        // the door
        doorNow += (doorWant - doorNow) * Math.min(1, dt * 3);
        if (doorMesh) doorMesh.position.copy(doorHome).addScaledVector(doorSlide, doorNow);
        doorCol?.setEnabled(doorNow < 0.2 && !(phase === "night" && spoonJam));

        // the beats of the day
        let prompt: [string, string] | null = null;
        switch (phase) {
          case "count":
            if (near(cell, 1.1)) {
              hold += dt;
              if (hold > 1.6) {
                hold = 0;
                phase = "meal";
                audio.play("beep", 0.4);
                hud.objective(c.objMeal);
                void lines(c.meal);
              }
            }
            break;
          case "meal":
            if (near(mess, 1.8)) {
              prompt = ["E", c.tray];
              if (input.hit("interact")) {
                items.add("spoon");
                showItems();
                audio.play("clank", 0.4);
                hud.say("", c.spoon, 1800);
                phase = "yard";
                tanaka.root.position.copy(fightAt);
                hud.objective(c.objYard);
                void lines(c.yard);
              }
            }
            break;
          case "yard":
            if (near(tanaka.root.position, 1.8) && !busy) {
              prompt = ["E", talked ? c.fightAsk : c.talk];
              if (input.hit("interact")) {
                if (!talked) {
                  talked = true;
                  busy = true;
                  items.add("battery");
                  showItems();
                  void lines(pw ? c.tanaka : [...c.tanaka, ...c.tanakaPw]).then(() => {
                    busy = false;
                    // with nothing chosen, the day goes on: the search comes
                    setTimeout(() => {
                      if (ctx.alive() && phase === "yard") {
                        ctx.checkpoint(1);
                        startSearch();
                      }
                    }, 9000);
                  });
                } else {
                  phase = "fight";
                  void lines(c.fight).then(() => {
                    hud.say("", c.fightNow, 2400);
                    audio.play("crash", 0.5);
                    audio.play("buzz", 0.6, 0, 0.3);
                    hud.objective(c.objGate);
                  });
                }
              }
            }
            break;
          case "search": {
            searchLeft -= dt;
            doorWant = searchLeft < 4 ? 0 : 1;
            hud.objective(c.objSearch(Math.max(0, Math.ceil(searchLeft))));
            if (!hidden && near(bunk, 1.2)) {
              prompt = ["E", c.hide];
              if (input.hit("interact")) {
                hidden = true;
                spoonJam = items.has("spoon");
                items.clear();
                showItems();
                hud.say("", c.hidden, 1600);
                audio.play("thud", 0.3);
              }
            }
            if (searchLeft <= 0) {
              if (items.size && !hidden && !ctx.assist.god) ctx.fail(c.confiscated);
              else {
                ctx.checkpoint(2);
                void night();
              }
            }
            break;
          }
          case "night": {
            if (route && !busy) {
              let stride = 0;
              if (alert > 0.35) {
                const to = head.clone().sub(guard.root.position);
                const want = Math.atan2(-to.x, -to.z) - guard.root.rotation.y;
                guard.look += (Math.atan2(Math.sin(want), Math.cos(want)) - guard.look) * Math.min(1, dt * 3);
              } else {
                route.update(dt);
                if (route.done) route = new Route(loopA, 0.9);
                stride = 1;
                guard.look = Math.sin(t * 0.8) * 0.5;
              }
              guard.lookPitch = -0.25;
              guard.root.position.copy(route.pos);
              guard.root.rotation.y = route.heading;
              guard.animate(dt, stride);
              setSpot(level.material, 0, guard.torchPos(), guard.aim, new Color(1, 0.93, 0.8).multiplyScalar(2.6), Math.cos(0.42));
              // out of the cell at night and in his light
              const from = guard.torchPos();
              const v = head.clone().sub(from);
              const d = v.length();
              v.divideScalar(d);
              let s = 0;
              if (d < 12 && (v.dot(guard.aim) > Math.cos(0.42) || d < 1.3)) {
                const hit = phys.ray(from, v, d, player.collider);
                if (!hit || hit.toi > d - 0.15) s = (d < 5 ? 1.9 : 1.1) * (player.crouched ? 0.6 : 1);
              }
              if (s > 0) {
                alert = Math.min(1, alert + dt * s * 0.8);
                suspicion += dt * s * 0.5;
                if (alert > 0.35 && alert - dt * s * 0.8 <= 0.35) ctx.say("guard", c.huh, 1400);
              } else {
                alert = Math.max(0, alert - dt * 0.25);
                suspicion = Math.max(0, suspicion - dt * 0.25);
              }
              hud.gauge(suspicion > 0.02 ? "!" : null, suspicion, suspicion > 0.5);
              if (suspicion >= 1) {
                suspicion = 0;
                alert = 0;
                ctx.fail(c.seen);
              }
            }
            if (near(kioskAt, 1.3) && !unlocked) {
              prompt = ["E", c.kiosk];
              if (input.hit("interact")) openKiosk();
            }
            if (near(trolleyAt, 1.5)) {
              prompt = ["E", c.trolley];
              if (input.hit("interact")) {
                hud.say("", c.trolleyGo, 2400);
                void leave("trolley");
              }
            }
            if (unlocked && near(dock, 3)) void leave("kiosk");
            break;
          }
          case "fight":
            if (near(dock, 3)) void leave("fight");
            break;
        }
        hud.prompt(prompt && !busy ? prompt[0] : null, prompt?.[1] ?? "", prompt?.[1] ?? "");
        tanaka.look = Math.sin(t * 0.5) * 0.3;
        tanaka.animate(dt, 0);
        for (const [i, m] of extras.entries()) {
          m.root.visible = !dark;
          if (!dark && (i + Math.floor(t * 60)) % 2 === 0) m.animate(dt * 2, 0);
        }
        if (!dark) {
          guard.animate(dt, 0);
          setSpot(level.material, 0, new Vector3(), new Vector3(0, -1, 0), new Color(0, 0, 0));
        }
      },
      resize(w, h) {
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
      },
      dispose() {
        bed.stop(0.4);
        tanaka.dispose();
        guard.dispose();
        for (const m of extras) m.dispose();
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
