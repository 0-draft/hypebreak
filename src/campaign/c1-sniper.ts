import { Color, Group, type Mesh, Vector3 } from "three";
import { Player } from "../engine/player";
import type { Stage } from "../engine/stage";
import { Beam, Decals, glow, Sparks } from "../engine/fx3d";
import type { Chapter, Ctx } from "./director";
import { S } from "./text";

/**
 * C1 "03:47": a laser dot crawls across the room; get down when told, then crawl to the door while a sniper in
 * the building opposite hunts for your head through the window. The dot is the only information, like The End
 * in MGS3: read where he is looking and move when he looks away. Cover is real (desk, bed): the sniper's ray is
 * cast through the room's own collision.
 */

const SNIPER = new Vector3(-6, 20, -40);
const DOOR = new Vector3(1.0, 0, 2.05);
const SEAT = new Vector3(0, 0, 0.62);
const CRAWL_START = new Vector3(0.15, 0, 0.75);
// points the dot walks over during the opening (poster → desk → keyboard → monitor)
const OPENING = [new Vector3(1.7, 1.6, 0.1), new Vector3(1.2, 1.2, -0.3), new Vector3(0.6, 0.76, -0.45), new Vector3(0.1, 0.76, -0.3), new Vector3(0, 1.13, -0.41)];

export const c1: Chapter = {
  id: "c1",
  grade: "sniper",
  async start(ctx: Ctx, cp: number): Promise<Stage> {
    const { world, hud, input, audio } = ctx;
    const u = S();
    const scene = world.scene;
    const cam = world.camera;
    const phys = await ctx.physics();
    const room = world.room;
    if (room) phys.addStatic(room, (m) => !m.name.startsWith("led_") && !m.name.startsWith("screen_"));

    const fx = new Group();
    scene.add(fx);
    const sparks = new Sparks(300, 0.025);
    fx.add(sparks.points);
    const decals = new Decals(fx);
    const dot = glow(0xff1a10, 0.06);
    const halo = glow(0xff2a20, 0.22, 0.35);
    const beam = new Beam(0xff2015, 0.0025, 0.35);
    const glint = glow(0xfff2dd, 3.5, 0);
    glint.position.copy(SNIPER);
    fx.add(dot, halo, beam.mesh, glint);
    dot.visible = halo.visible = beam.mesh.visible = false;

    const opening = cp === 0;
    const player = new Player(phys, cam, opening ? SEAT : CRAWL_START, opening ? 0 : Math.atan2(-(DOOR.x - CRAWL_START.x), -(DOOR.z - CRAWL_START.z)), { eye: 1.18, crouchEye: 0.42, crouchSpeed: 0.95, canJump: false, canSprint: false });
    player.pitch = opening ? -0.1 : -0.15;
    player.frozen = opening;
    if (!opening) {
      player.pinned = true;
      afterFirstShot(true);
    }
    player.onStep = () => audio.play("step", 0.35);
    world.setClock(3, 47);

    // sniper state
    const aim = (opening ? (OPENING[0] as Vector3) : new Vector3(-0.8, 1.0, 0.6)).clone();
    let target = aim.clone();
    let mode: "off" | "script" | "hunt" = "off";
    let lock = 0;
    let nextPick = 0;
    let nextSuppress = 7;
    let t = 0;
    let lastSeen: Vector3 | null = null;
    let qteLeft = 0;
    let firstShotDone = !opening;
    let exiting = false;
    const tmp = new Vector3();

    function afterFirstShot(instant: boolean): void {
      world.windowBoost = 1.35;
      world.setMonitors(false);
      world.setLamp(true);
      const cat = world.prop("dyn_cat");
      if (cat) cat.visible = false;
      if (instant) decals.crack(new Vector3(-0.15, 1.38, -0.955), new Vector3(0, 0, 1), 0.55);
    }

    /** where the sniper's ray lands, ignoring the player's own capsule */
    function land(at: Vector3): { point: Vector3; normal: Vector3 } | null {
      const dir = tmp.copy(at).sub(SNIPER).normalize();
      const hit = phys.ray(SNIPER, dir, 120, player.collider);
      return hit ? { point: hit.point, normal: hit.normal } : null;
    }

    function head(): Vector3 {
      return cam.position.clone();
    }

    /** can the sniper see this point (nothing solid between the window and it)? */
    function visible(p: Vector3): boolean {
      const d = p.clone().sub(SNIPER);
      const len = d.length();
      const hit = phys.ray(SNIPER, d.divideScalar(len), len, player.collider);
      return !hit || hit.toi > len - 0.06;
    }

    function fire(at: Vector3, kill: boolean): void {
      const hit = land(at);
      audio.play("shotFar", 1, -0.3);
      glint.material.opacity = 1;
      // the round crosses the glass first: new crack where it went through
      const dir = at.clone().sub(SNIPER).normalize();
      const k = (-0.955 - SNIPER.z) / dir.z;
      const onGlass = SNIPER.clone().addScaledVector(dir, k);
      if (Math.abs(onGlass.x) < 1.05 && onGlass.y > 0.98 && onGlass.y < 2.2) {
        decals.crack(onGlass, new Vector3(0, 0, 1), 0.35 + Math.random() * 0.25);
        audio.play("glass", 0.7, -0.2, 0.01);
        sparks.burst(onGlass, new Vector3(0, 0, 1), 30, 1.8, new Color(0.7, 0.85, 1), 0.7);
      }
      if (kill) {
        hud.flash("#ff2010", 200);
        audio.play("hurt", 1);
        player.kick.pitch += 0.25;
        player.kick.roll += 0.3;
        return ctx.fail(u.c1.hit);
      }
      if (hit) {
        decals.hole(hit.point, hit.normal);
        sparks.burst(hit.point, hit.normal, 22, 2.8);
        audio.play("ricochet", 0.5, 0.2, 0.02);
        world.shake(0.6);
        // what got hit breaks for real
        if (hit.point.distanceTo(new Vector3(-0.44, 1.21, -0.42)) < 0.35) world.setLamp(false);
      }
    }

    // opening script
    async function script(): Promise<void> {
      await hud.card(u.c1.kicker, u.c1.title, u.c1.sub, 1800);
      if (!ctx.alive()) return;
      world.phone(4000);
      audio.play("buzz", 0.8, 0.4);
      hud.objective(u.c1.buzz);
      await ctx.wait(1200);
      for (const [i, [who, text]] of u.c1.lines.entries()) {
        if (!ctx.alive()) return;
        if (i === 1) {
          mode = "script";
          dot.visible = halo.visible = beam.mesh.visible = true;
        }
        ctx.say(who as "haruki", text as string);
        await ctx.wait(Math.max(1900, (text as string).length * 60));
      }
      if (!ctx.alive()) return;
      // the dot reaches the monitor in front of your face
      qteLeft = 2.4;
      hud.qte(input.touch ? "▼" : "C", u.c1.getDown);
      audio.play("heart", 1);
      input.setTouchButtons([{ b: "crouch", label: "▼" }]);
    }

    async function afterShot(): Promise<void> {
      hud.qte(null);
      player.pinned = true;
      // the dive turns you toward the door
      player.yaw = Math.atan2(-(DOOR.x - SEAT.x), -(DOOR.z - SEAT.z));
      player.pitch = -0.1;
      player.frozen = false;
      // the shot that would have hit you takes out the monitor instead
      fire(new Vector3(0.02, 1.2, -0.41), false);
      afterFirstShot(false);
      sparks.burst(new Vector3(0, 1.13, -0.4), new Vector3(0, 0, 1), 60, 3.2, new Color(0.6, 0.9, 1), 0.6);
      audio.play("glass", 1, 0, 0.05);
      hud.flash("#fff", 90);
      firstShotDone = true;
      input.setTouchButtons([{ b: "interact", label: "E" }]);
      await ctx.wait(900);
      for (const [who, text] of u.c1.afterShot) {
        if (!ctx.alive()) return;
        ctx.say(who as "haruki", text as string);
        await ctx.wait(Math.max(1700, (text as string).length * 55));
      }
      if (!ctx.alive()) return;
      ctx.checkpoint(1);
      startHunt();
    }

    function startHunt(): void {
      mode = "hunt";
      dot.visible = halo.visible = beam.mesh.visible = true;
      hud.objective(u.c1.objCrawl);
      hud.hint(input.touch ? "" : u.ui.controlsCrawl);
      nextPick = 0;
    }

    if (opening) void script();
    else {
      input.setTouchButtons([{ b: "interact", label: "E" }]);
      ctx.say("", u.c1.cat, 2600);
      startHunt();
    }

    const stage: Stage = {
      scene,
      camera: cam,
      update(dt: number) {
        t += dt;
        // the player only looks while seated; down on the floor they crawl
        if (qteLeft > 0) {
          qteLeft -= dt;
          if (input.hit("crouch")) {
            qteLeft = 0;
            audio.play("whoosh", 0.6);
            void afterShot();
          } else if (qteLeft <= 0) {
            hud.qte(null);
            fire(head(), true);
            hud.say("", u.c1.tooSlow, 1500);
          }
        }
        player.update(dt, input);
        phys.step(dt);

        // sniper aim
        if (mode === "script") {
          const leg = Math.min(OPENING.length - 1, Math.floor(t / 2.2));
          target = (OPENING[leg] as Vector3).clone();
        } else if (mode === "hunt") {
          nextPick -= dt;
          if (nextPick <= 0) {
            nextPick = 1.4 + Math.random() * 1.8;
            const near = lastSeen && Math.random() < 0.55;
            const base = near ? (lastSeen as Vector3) : new Vector3(-1.5 + Math.random() * 3.1, 0.25 + Math.random() * 1.1, -0.6 + Math.random() * 2.9);
            target = base.clone().add(new Vector3((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.9));
          }
          nextSuppress -= dt;
          if (nextSuppress <= 0 && lock <= 0) {
            nextSuppress = 6 + Math.random() * 5;
            fire(aim, false);
          }
        }
        if (mode !== "off") {
          const sp = mode === "script" ? 0.9 : lock > 0 ? 0.55 : 1.3;
          const d = target.clone().sub(aim);
          const step = Math.min(d.length(), sp * dt);
          if (step > 1e-5) aim.addScaledVector(d.normalize(), step);
          // a small tremor: a person is holding this rifle
          const wob = new Vector3(Math.sin(t * 3.1) * 0.006, Math.sin(t * 4.3) * 0.006, 0);
          const hit = land(aim.clone().add(wob));
          if (hit) {
            dot.position.copy(hit.point).addScaledVector(hit.normal, 0.004);
            halo.position.copy(dot.position);
            beam.set(SNIPER.clone().lerp(hit.point, 0.985), hit.point);
          }
          const pulse = 0.8 + 0.2 * Math.sin(t * (lock > 0 ? 30 : 8));
          dot.scale.setScalar(0.05 * pulse);
          halo.scale.setScalar(0.2 * pulse);
        }
        glint.material.opacity = Math.max(0, glint.material.opacity - dt * 3);
        // detection: the dot near your head with a clear line through the window
        if (mode === "hunt" && !exiting) {
          const h = head();
          const near = dot.position.distanceTo(h) < 0.45 || aim.distanceTo(h) < 0.4;
          const seen = visible(h);
          if (seen) lastSeen = h.clone();
          if (near && seen) {
            if (lock <= 0) audio.play("beep", 0.6);
            lock += dt;
            target = h.clone();
          } else lock = Math.max(0, lock - dt * 0.6);
          hud.gauge(lock > 0 ? "◎" : null, lock / 0.75, true);
          if (lock > 0) hud.hurt(lock * 0.6);
          else hud.hurt(0);
          if (lock >= 0.75) {
            lock = 0;
            fire(h, true);
          }
          // the door
          const p = player.position;
          const atDoor = Math.hypot(p.x - DOOR.x, p.z - DOOR.z) < 0.75;
          hud.prompt(atDoor ? (input.touch ? "E" : "E") : null, u.c1.door, "c1door");
          if (atDoor && input.hit("interact")) {
            exiting = true;
            hud.prompt(null);
            hud.gauge(null);
            audio.play("door", 1);
            ctx.say("haruki", u.c1.out[1] as string, 2600);
            void hud.fade(1, 1.2).then(() => ctx.done({ c1: true }));
          }
        }
        sparks.update(dt);
        void firstShotDone;
      },
      dispose() {
        decals.dispose();
        fx.removeFromParent();
        sparks.points.geometry.dispose();
        beam.mesh.geometry.dispose();
        player.dispose();
        world.windowBoost = 1;
        world.setMonitors(true);
        world.setLamp(true);
        const cat = world.prop("dyn_cat") as Mesh | undefined;
        if (cat) cat.visible = true;
        hud.clear();
      },
    };
    return stage;
  },
};
