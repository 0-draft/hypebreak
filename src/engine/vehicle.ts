import type RAPIER_NS from "@dimforge/rapier3d-compat";
import { MathUtils, Quaternion, Vector3 } from "three";
import type { Input } from "./input";
import type { Physics } from "./physics";

/**
 * A kei car on Rapier's ray-cast vehicle controller. Forward is -Z in the chassis frame (like the camera).
 * Arcade on purpose (Burnout, Driver): plenty of grip, speed-sensitive steering, a handbrake that lets the rear go,
 * and an assist that counter-steers and keeps the nose on the road. The numbers are tuned for a 1:1 scale city.
 */

export interface VehicleOptions {
  /** top speed, m/s */
  top?: number;
  /** engine force per driven wheel, N */
  force?: number;
  /** max front wheel angle at a standstill, rad */
  steer?: number;
  /** wheel radius, m */
  radius?: number;
  /** wheel hubs in the chassis frame at rest (x, z, front); the chassis origin is at axle height */
  wheels?: [number, number, boolean][];
  /** chassis half extents (x, y, z) and the box centre's height above the axle */
  box?: [number, number, number, number];
}

const KEI_WHEELS: [number, number, boolean][] = [
  // x, z, front
  [-0.62, -1.08, true],
  [0.62, -1.08, true],
  [-0.62, 1.05, false],
  [0.62, 1.05, false],
];

export class Vehicle {
  readonly body: RAPIER_NS.RigidBody;
  readonly collider: RAPIER_NS.Collider;
  private ctl: RAPIER_NS.DynamicRayCastVehicleController;
  readonly o: Required<VehicleOptions>;
  steer = 0;
  throttle = 0;
  /** 0..1: driver assist (counter-steer, yaw damping) */
  assist = 1;
  /** locks controls (cutscenes, crashes) */
  frozen = false;
  private q = new Quaternion();
  private readonly W: [number, number, boolean][];
  /** suspension mount height above the axle: the wheel hangs SUSP below it at rest */
  private static readonly MOUNT = 0.26;

  constructor(
    private phys: Physics,
    pos: Vector3,
    yaw: number,
    opts: VehicleOptions = {},
  ) {
    this.o = { top: 28, force: 2000, steer: 0.55, radius: 0.28, wheels: KEI_WHEELS, box: [0.72, 0.4, 1.65, 0.32], ...opts };
    this.W = this.o.wheels;
    const [bx, by, bz, bc] = this.o.box;
    const R = phys.R;
    const rot = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
    this.body = phys.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y + this.o.radius + 0.05, pos.z)
        .setRotation({ x: rot.x, y: rot.y, z: rot.z, w: rot.w })
        .setLinearDamping(0.05)
        .setAngularDamping(0.6)
        .setCanSleep(false),
    );
    // a low box with the mass down near the axles: it shouldn't roll on a hard turn
    this.collider = phys.world.createCollider(R.ColliderDesc.cuboid(bx, by, bz).setTranslation(0, bc, 0).setDensity((800 / (8 * bx * by * bz)) | 0).setFriction(0.3), this.body);
    this.body.setAdditionalMassProperties(0, { x: 0, y: -0.1, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, true);
    this.ctl = phys.world.createVehicleController(this.body);
    for (const [x, z] of this.W) {
      this.ctl.addWheel({ x, y: Vehicle.MOUNT, z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, Vehicle.MOUNT, this.o.radius);
    }
    for (let i = 0; i < this.W.length; i++) {
      this.ctl.setWheelSuspensionStiffness(i, 28);
      this.ctl.setWheelSuspensionCompression(i, 2.6);
      this.ctl.setWheelSuspensionRelaxation(i, 3.2);
      this.ctl.setWheelMaxSuspensionTravel(i, 0.22);
      this.ctl.setWheelFrictionSlip(i, 2.4);
      this.ctl.setWheelSideFrictionStiffness(i, 1.1);
      this.ctl.setWheelMaxSuspensionForce(i, 12000);
    }
    this.ctl.indexUpAxis = 1;
    this.ctl.setIndexForwardAxis = 2;
  }

  /** signed forward speed, m/s */
  get speed(): number {
    return -this.ctl.currentVehicleSpeed();
  }

  get position(): Vector3 {
    const t = this.body.translation();
    return new Vector3(t.x, t.y, t.z);
  }

  get quaternion(): Quaternion {
    const r = this.body.rotation();
    return this.q.set(r.x, r.y, r.z, r.w);
  }

  forward(out = new Vector3()): Vector3 {
    return out.set(0, 0, -1).applyQuaternion(this.quaternion);
  }

  get yaw(): number {
    const f = this.forward();
    return Math.atan2(-f.x, -f.z);
  }

  /** world transform of wheel i for the visual mesh (suspension and spin included) */
  wheel(i: number, pos: Vector3, rot: Quaternion): void {
    const [x, z, front] = this.W[i] as [number, number, boolean];
    const len = this.ctl.wheelSuspensionLength(i) ?? Vehicle.MOUNT;
    pos.set(x, Vehicle.MOUNT - len, z).applyQuaternion(this.quaternion).add(this.position);
    const spin = this.ctl.wheelRotation(i) ?? 0;
    const st = front ? this.steer * this.o.steer * this.steerScale() : 0;
    rot.copy(this.quaternion).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), st)).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -spin));
  }

  grounded(): number {
    let n = 0;
    for (let i = 0; i < this.W.length; i++) if (this.ctl.wheelIsInContact(i)) n++;
    return n;
  }

  private steerScale(): number {
    // less lock at speed: 1 at rest, ~0.35 at top speed
    return MathUtils.lerp(1, 0.35, MathUtils.clamp(Math.abs(this.speed) / this.o.top, 0, 1));
  }

  update(dt: number, input: Input): void {
    const wantSteer = this.frozen ? 0 : -input.move.x;
    const wantThrottle = this.frozen ? 0 : input.move.y;
    // keyboard steering is digital: ease it in, snap it back
    const rate = Math.sign(wantSteer) !== Math.sign(this.steer) ? 6 : 3.2;
    this.steer += MathUtils.clamp(wantSteer - this.steer, -rate * dt, rate * dt);
    this.throttle = wantThrottle;
    const v = this.speed;
    const hand = !this.frozen && input.down("jump");
    let engine = 0;
    let brake = 0;
    if (wantThrottle > 0.05) {
      if (v < -0.5) brake = 40;
      else engine = this.o.force * wantThrottle * MathUtils.clamp(1 - v / this.o.top, 0, 1);
    } else if (wantThrottle < -0.05) {
      if (v > 0.5) brake = 45;
      else engine = this.o.force * 0.55 * wantThrottle * MathUtils.clamp(1 + v / 8, 0, 1);
    } else brake = 3; // engine braking
    const angle = this.steer * this.o.steer * this.steerScale();
    for (let i = 0; i < this.W.length; i++) {
      const front = (this.W[i] as [number, number, boolean])[2];
      // four-wheel drive split evenly: the most forgiving arcade feel; the handbrake still frees the rear
      // the controller pushes along +Z; the car faces -Z
      this.ctl.setWheelEngineForce(i, -engine * 0.5);
      this.ctl.setWheelSteering(i, front ? angle : 0);
      this.ctl.setWheelBrake(i, hand && !front ? 60 : brake);
      this.ctl.setWheelSideFrictionStiffness(i, hand && !front ? 0.45 : 1.1);
    }
    // assist: damp yaw that the driver isn't asking for (keeps a slide from becoming a spin)
    if (this.assist > 0) {
      const av = this.body.angvel();
      const want = (angle * v) / 2.2; // bicycle model yaw rate
      const err = av.y - want;
      this.body.setAngvel({ x: av.x * 0.98, y: av.y - err * Math.min(1, dt * 4 * this.assist), z: av.z * 0.98 }, true);
    }
    this.ctl.updateVehicle(dt, undefined, undefined, (c) => c.handle !== this.collider.handle);
  }

  /** put the car back on its wheels at a spot (after a crash, or a checkpoint) */
  reset(pos: Vector3, yaw: number): void {
    const rot = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
    this.body.setTranslation({ x: pos.x, y: pos.y + this.o.radius + 0.05, z: pos.z }, true);
    this.body.setRotation({ x: rot.x, y: rot.y, z: rot.z, w: rot.w }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.steer = 0;
  }

  dispose(): void {
    this.phys.world.removeVehicleController(this.ctl);
    this.phys.world.removeRigidBody(this.body);
  }
}
