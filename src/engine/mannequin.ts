import {
  AdditiveBlending,
  type BufferGeometry,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  ShaderMaterial,
  SphereGeometry,
  SpotLight,
  Vector3,
} from "three";
import { glow } from "./fx3d";

/**
 * Faceless people built from primitives and animated in code (no rig, no licensed assets): a mannequin in work
 * clothes. Readable at a glance in the dark because of the silhouette and the flashlight, which is what matters
 * for a stealth read (Thief, Mark of the Ninja): you watch the light, not the face.
 */

const geo = {
  torso: new CapsuleGeometry(0.19, 0.42, 4, 10),
  head: new SphereGeometry(0.12, 14, 10),
  limb: new CapsuleGeometry(0.06, 0.36, 3, 8),
  leg: new CapsuleGeometry(0.08, 0.7, 3, 8),
  torch: new CylinderGeometry(0.022, 0.026, 0.2, 8),
  cone: new ConeGeometry(1, 1, 24, 1, true),
};

export interface MannequinLook {
  body?: Color;
  skin?: Color;
  cap?: boolean;
  torch?: boolean;
}

function beamMaterial(color: Color): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uCol: { value: color } },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      varying float vT;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vT = 0.5 - position.y;                  // 0 at the lamp, 1 at the far end
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCol;
      varying float vT;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float rim = pow(abs(dot(normalize(vN), normalize(vV))), 1.5);
        float a = (1.0 - vT) * (1.0 - vT) * rim * 0.16;
        gl_FragColor = vec4(uCol * a, a);
      }`,
  });
}

export class Mannequin {
  readonly root = new Group();
  readonly torch: Object3D;
  readonly light: SpotLight | null = null;
  private readonly armL: Object3D;
  private readonly armR: Object3D;
  private readonly legL: Object3D;
  private readonly legR: Object3D;
  private readonly upper: Object3D;
  private readonly beam: Mesh | null = null;
  private readonly mats: MeshLambertMaterial[] = [];
  private phase = Math.random() * 6;
  /** world-space heading the torch points along (the chapter reads this for detection) */
  readonly aim = new Vector3(0, 0, -1);
  /** extra yaw of the upper body and torch relative to the walking direction (glances, sweeps) */
  look = 0;
  lookPitch = -0.15;

  constructor(look: MannequinLook = {}) {
    const body = new MeshLambertMaterial({ color: look.body ?? new Color(0.13, 0.14, 0.16) });
    const skin = new MeshLambertMaterial({ color: look.skin ?? new Color(0.6, 0.57, 0.53) });
    this.mats.push(body, skin);
    const part = (g: BufferGeometry, m: MeshLambertMaterial, parent: Object3D, x: number, y: number, z: number): Mesh => {
      const mesh = new Mesh(g, m);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    const hip = new Group();
    hip.position.y = 0.92;
    this.root.add(hip);
    this.upper = new Group();
    hip.add(this.upper);
    part(geo.torso, body, this.upper, 0, 0.34, 0);
    const head = part(geo.head, skin, this.upper, 0, 0.78, 0);
    head.scale.set(1, 1.18, 1.05);
    if (look.cap !== false) {
      const cap = part(geo.head, body, this.upper, 0, 0.83, 0.01);
      cap.scale.set(1.06, 0.6, 1.08);
    }
    const limb = (parent: Object3D, x: number, y: number, g = geo.limb, m = body): Object3D => {
      const pivot = new Group();
      pivot.position.set(x, y, 0);
      parent.add(pivot);
      part(g, m, pivot, 0, -0.24, 0);
      return pivot;
    };
    this.armL = limb(this.upper, -0.25, 0.6);
    this.armR = limb(this.upper, 0.25, 0.6);
    this.legL = limb(hip, -0.1, 0, geo.leg);
    this.legR = limb(hip, 0.1, 0, geo.leg);
    this.legL.children[0]?.position.set(0, -0.47, 0);
    this.legR.children[0]?.position.set(0, -0.47, 0);
    // the torch hangs from the right hand and points where the head looks
    this.torch = new Group();
    this.torch.position.set(0.26, 0.42, -0.2);
    this.upper.add(this.torch);
    if (look.torch !== false) {
      const t = new Mesh(geo.torch, new MeshLambertMaterial({ color: 0x222326 }));
      t.rotation.x = Math.PI / 2;
      this.torch.add(t);
      const lens = glow(0xfff4dc, 0.35, 0.9);
      lens.position.z = -0.11;
      this.torch.add(lens);
      const sl = new SpotLight(0xfff1d8, 30, 14, 0.42, 0.45, 1.6);
      sl.position.set(0, 0, -0.1);
      sl.target.position.set(0, 0, -5);
      this.torch.add(sl, sl.target);
      this.light = sl;
      const len = 7;
      const beam = new Mesh(geo.cone, beamMaterial(new Color(1, 0.93, 0.8)));
      beam.scale.set(len * Math.tan(0.36), len, len * Math.tan(0.36));
      beam.rotation.x = Math.PI / 2;
      beam.position.z = -len / 2 - 0.1;
      this.torch.add(beam);
      this.beam = beam;
    }
  }

  /** stride 0..1 (0 = standing); call every frame */
  animate(dt: number, stride: number): void {
    this.phase += dt * (5.2 * Math.min(1.4, stride + 0.0001));
    const s = Math.sin(this.phase) * 0.5 * stride;
    this.legL.rotation.x = s;
    this.legR.rotation.x = -s;
    this.armL.rotation.x = -s * 0.8;
    // the torch arm stays raised: it follows the look, not the walk
    this.armR.rotation.x = -1.2 + this.lookPitch * 0.6;
    this.upper.rotation.y = this.look;
    this.upper.position.y = Math.abs(Math.cos(this.phase)) * 0.03 * stride;
    this.torch.rotation.x = this.lookPitch;
    this.root.updateMatrixWorld();
    this.aim.set(0, 0, -1).transformDirection(this.torch.matrixWorld);
  }

  torchPos(out = new Vector3()): Vector3 {
    return this.torch.getWorldPosition(out);
  }

  eye(out = new Vector3()): Vector3 {
    return out.set(0, 1.7, 0).applyMatrix4(this.root.matrixWorld);
  }

  setTorch(on: boolean): void {
    if (this.light) this.light.visible = on;
    if (this.beam) this.beam.visible = on;
    for (const c of this.torch.children) if (c.type === "Sprite") c.visible = on;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const m of this.mats) m.dispose();
    if (this.beam) (this.beam.material as ShaderMaterial).dispose();
  }
}

/** Walks a polyline at a given speed; reports position, heading and whether it reached the end. */
export class Route {
  private i = 0;
  private along = 0;
  done = false;
  readonly pos = new Vector3();
  heading = 0;
  constructor(
    readonly pts: Vector3[],
    public speed = 1,
  ) {
    this.pos.copy(pts[0] as Vector3);
    this.face();
  }

  private face(): void {
    const a = this.pts[this.i] as Vector3;
    const b = this.pts[Math.min(this.i + 1, this.pts.length - 1)] as Vector3;
    if (a.distanceToSquared(b) > 1e-6) this.heading = Math.atan2(-(b.x - a.x), -(b.z - a.z));
  }

  /** index of the segment being walked */
  get segment(): number {
    return this.i;
  }

  update(dt: number): void {
    if (this.done) return;
    let left = this.speed * dt;
    while (left > 0 && !this.done) {
      const a = this.pts[this.i] as Vector3;
      const b = this.pts[this.i + 1];
      if (!b) {
        this.done = true;
        break;
      }
      const seg = a.distanceTo(b);
      const take = Math.min(left, seg - this.along);
      this.along += take;
      left -= take;
      if (this.along >= seg - 1e-6) {
        this.i++;
        this.along = 0;
        if (this.i >= this.pts.length - 1) this.done = true;
        else this.face();
      }
    }
    const a = this.pts[this.i] as Vector3;
    const b = this.pts[Math.min(this.i + 1, this.pts.length - 1)] as Vector3;
    const seg = a.distanceTo(b);
    this.pos.copy(a).lerp(b, seg > 0 ? this.along / seg : 0);
  }
}
