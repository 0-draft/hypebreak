import type RAPIER_NS from "@dimforge/rapier3d-compat";
import { MathUtils, type PerspectiveCamera, Vector3 } from "three";
import type { Input } from "./input";
import type { Physics } from "./physics";

export interface PlayerOptions {
  walk?: number;
  sprint?: number;
  crouchSpeed?: number;
  eye?: number;
  crouchEye?: number;
  canJump?: boolean;
  canSprint?: boolean;
}

/**
 * First-person walker on Rapier's kinematic character controller: capsule body, autostep for stairs,
 * snap-to-ground, crouch, sprint, head bob and footstep ticks. The camera follows the eye with a little lag on crouch.
 */
export class Player {
  readonly body: RAPIER_NS.RigidBody;
  readonly collider: RAPIER_NS.Collider;
  private kcc: RAPIER_NS.KinematicCharacterController;
  yaw = 0;
  pitch = 0;
  private vy = 0;
  private eyeNow: number;
  crouched = false;
  /** forced crouch (sniper scene): the player can't stand up */
  pinned = false;
  grounded = true;
  speed = 0;
  private bob = 0;
  private stepAcc = 0;
  onStep: ((run: boolean) => void) | null = null;
  readonly o: Required<PlayerOptions>;
  /** extra camera offsets other systems add (recoil, shake, lean) */
  readonly kick = { pitch: 0, yaw: 0, roll: 0 };
  frozen = false;
  private R = 0.3;
  private H = 0.9; // capsule half-height of the cylinder part (standing)

  constructor(
    private phys: Physics,
    private cam: PerspectiveCamera,
    start: Vector3,
    yaw: number,
    opts: PlayerOptions = {},
  ) {
    this.o = { walk: 3.0, sprint: 5.4, crouchSpeed: 1.4, eye: 1.62, crouchEye: 0.85, canJump: true, canSprint: true, ...opts };
    const R = phys.R;
    this.body = phys.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, start.y + this.R + this.H / 2, start.z));
    this.collider = phys.world.createCollider(R.ColliderDesc.capsule(this.H / 2, this.R), this.body);
    this.kcc = phys.world.createCharacterController(0.02);
    this.kcc.enableAutostep(0.35, 0.2, true);
    this.kcc.enableSnapToGround(0.4);
    this.kcc.setMaxSlopeClimbAngle(MathUtils.degToRad(50));
    this.kcc.setMinSlopeSlideAngle(MathUtils.degToRad(35));
    this.kcc.setApplyImpulsesToDynamicBodies(true);
    this.yaw = yaw;
    this.eyeNow = this.o.eye;
  }

  get position(): Vector3 {
    const t = this.body.translation();
    return new Vector3(t.x, t.y - this.R - this.H / 2, t.z);
  }

  teleport(p: Vector3, yaw?: number): void {
    this.body.setNextKinematicTranslation({ x: p.x, y: p.y + this.R + this.H / 2, z: p.z });
    this.body.setTranslation({ x: p.x, y: p.y + this.R + this.H / 2, z: p.z }, true);
    if (yaw != null) this.yaw = yaw;
    this.vy = 0;
  }

  update(dt: number, input: Input): void {
    // look
    this.yaw -= input.look.x;
    this.pitch = MathUtils.clamp(this.pitch - input.look.y, -1.45, 1.45);
    if (input.hit("crouch")) this.crouched = !this.crouched;
    const crouch = this.crouched || this.pinned;
    const run = !crouch && this.o.canSprint && input.down("sprint") && input.move.y > 0.3;
    const sp = this.frozen ? 0 : crouch ? this.o.crouchSpeed : run ? this.o.sprint : this.o.walk;
    // move in the yaw frame
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const fx = -sin * input.move.y + cos * input.move.x;
    const fz = -cos * input.move.y - sin * input.move.x;
    if (this.grounded && input.hit("jump") && this.o.canJump && !crouch && !this.frozen) this.vy = 4.6;
    this.vy = this.grounded && this.vy <= 0 ? -1 : this.vy - 9.81 * dt;
    const want = { x: fx * sp * dt, y: this.vy * dt, z: fz * sp * dt };
    this.kcc.computeColliderMovement(this.collider, want);
    const m = this.kcc.computedMovement();
    this.grounded = this.kcc.computedGrounded();
    const t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    this.speed = Math.hypot(m.x, m.z) / Math.max(dt, 1e-4);

    // footsteps and bob
    const moving = this.speed > 0.4 && this.grounded;
    if (moving) {
      this.bob += dt * (run ? 13 : crouch ? 6 : 9.5);
      this.stepAcc += this.speed * dt;
      const stride = run ? 1.25 : crouch ? 0.55 : 0.8;
      if (this.stepAcc > stride) {
        this.stepAcc = 0;
        this.onStep?.(run);
      }
    } else this.bob *= 0.9;
    const eye = crouch ? this.o.crouchEye : this.o.eye;
    this.eyeNow += (eye - this.eyeNow) * Math.min(1, dt * 10);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const bobAmt = reduced ? 0 : moving ? (run ? 0.045 : 0.025) : 0;
    const p = this.position;
    this.cam.position.set(p.x + Math.cos(this.bob * 0.5) * bobAmt * 0.5 * cos, p.y + this.eyeNow + Math.abs(Math.sin(this.bob)) * bobAmt, p.z - Math.cos(this.bob * 0.5) * bobAmt * 0.5 * sin);
    this.cam.rotation.order = "YXZ";
    this.cam.rotation.set(this.pitch + this.kick.pitch, this.yaw + this.kick.yaw, this.kick.roll);
    // kicks settle
    const k = Math.min(1, dt * 9);
    this.kick.pitch -= this.kick.pitch * k;
    this.kick.yaw -= this.kick.yaw * k;
    this.kick.roll -= this.kick.roll * k;
  }

  /** world-space forward of the view */
  forward(out = new Vector3()): Vector3 {
    return out.set(0, 0, -1).applyEuler(this.cam.rotation);
  }

  dispose(): void {
    this.phys.world.removeCharacterController(this.kcc);
  }
}
