import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  type Texture,
  Vector3,
} from "three";

/** Small effects shared by the chapters: glow sprites, sparks, bullet holes, glass cracks, beams, tracers. */

const cache = new Map<string, Texture>();
function tex(key: string, draw: (g: CanvasRenderingContext2D, s: number) => void, size = 64): Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  draw(g, size);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  cache.set(key, t);
  return t;
}

export function glowTexture(): Texture {
  return tex("glow", (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.18, "rgba(255,255,255,0.85)");
    r.addColorStop(0.45, "rgba(255,255,255,0.18)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });
}

function holeTexture(): Texture {
  return tex("hole", (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    r.addColorStop(0, "rgba(0,0,0,1)");
    r.addColorStop(0.22, "rgba(10,8,6,0.95)");
    r.addColorStop(0.4, "rgba(40,30,20,0.5)");
    r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  });
}

function crackTexture(seed: number): Texture {
  return tex(
    `crack${seed}`,
    (g, s) => {
      let x = seed * 9301 + 49297;
      const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
      g.strokeStyle = "rgba(235,245,255,0.75)";
      g.lineCap = "round";
      const cx = s / 2;
      const cy = s / 2;
      // radial cracks, each a jittered polyline
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + rnd() * 0.3;
        let px = cx;
        let py = cy;
        const len = s * (0.22 + rnd() * 0.28);
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(px, py);
        for (let k = 1; k <= 6; k++) {
          const d = (len * k) / 6;
          px = cx + Math.cos(a + (rnd() - 0.5) * 0.25) * d;
          py = cy + Math.sin(a + (rnd() - 0.5) * 0.25) * d;
          g.lineTo(px, py);
        }
        g.stroke();
      }
      // concentric rings
      g.lineWidth = 1;
      for (const rr of [0.07, 0.13, 0.2]) {
        g.beginPath();
        for (let i = 0; i <= 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const r = s * rr * (0.85 + rnd() * 0.3);
          if (i === 0) g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          else g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        g.stroke();
      }
      g.fillStyle = "rgba(255,255,255,0.9)";
      g.beginPath();
      g.arc(cx, cy, s * 0.02, 0, Math.PI * 2);
      g.fill();
    },
    256,
  );
}

export function glow(color: number, size: number, opacity = 1): Sprite {
  const m = new SpriteMaterial({ map: glowTexture(), color, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity });
  const s = new Sprite(m);
  s.scale.setScalar(size);
  s.renderOrder = 10;
  return s;
}

/** a thin additive beam between two points (laser sights, searchlight cores, tracers) */
export class Beam {
  readonly mesh: Mesh;
  private up = new Vector3(0, 1, 0);
  constructor(color: number, radius: number, opacity = 0.5) {
    const g = new CylinderGeometry(radius, radius, 1, 6, 1, true);
    g.translate(0, 0.5, 0);
    this.mesh = new Mesh(g, new MeshBasicMaterial({ color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    this.mesh.frustumCulled = false;
  }
  set(a: Vector3, b: Vector3): void {
    const d = b.clone().sub(a);
    const len = d.length();
    this.mesh.position.copy(a);
    this.mesh.scale.set(1, Math.max(len, 1e-4), 1);
    this.mesh.quaternion.setFromUnitVectors(this.up, d.divideScalar(Math.max(len, 1e-6)));
  }
  set opacity(v: number) {
    (this.mesh.material as MeshBasicMaterial).opacity = v;
  }
}

interface Spark {
  p: Vector3;
  v: Vector3;
  life: number;
}

/** one pooled point cloud for all sparks, dust and glass bits in a scene */
export class Sparks {
  readonly points: Points;
  private list: Spark[] = [];
  private pos: Float32Array;
  private col: Float32Array;
  constructor(
    private max = 400,
    size = 0.02,
  ) {
    const g = new BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    g.setAttribute("position", new BufferAttribute(this.pos, 3));
    g.setAttribute("color", new BufferAttribute(this.col, 3));
    this.points = new Points(g, new PointsMaterial({ size, map: glowTexture(), vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
    this.points.frustumCulled = false;
  }
  burst(at: Vector3, normal: Vector3, n: number, speed = 2.5, color = new Color(1, 0.75, 0.35), life = 0.5): void {
    for (let i = 0; i < n; i++) {
      if (this.list.length >= this.max) this.list.shift();
      const v = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().add(normal.clone().multiplyScalar(1.2)).normalize().multiplyScalar(speed * (0.3 + Math.random()));
      this.list.push({ p: at.clone(), v, life: life * (0.5 + Math.random() * 0.8) });
      (this.list.at(-1) as Spark & { c?: Color }).c = color;
    }
  }
  update(dt: number): void {
    const keep: Spark[] = [];
    for (const s of this.list) {
      s.life -= dt;
      if (s.life <= 0) continue;
      s.v.y -= 9.8 * dt;
      s.p.addScaledVector(s.v, dt);
      keep.push(s);
    }
    this.list = keep;
    const n = keep.length;
    for (let i = 0; i < this.max; i++) {
      const s = keep[i];
      if (i < n && s) {
        const c = (s as Spark & { c?: Color }).c ?? new Color(1, 1, 1);
        const k = Math.min(1, s.life * 3);
        this.pos.set([s.p.x, s.p.y, s.p.z], i * 3);
        this.col.set([c.r * k, c.g * k, c.b * k], i * 3);
      } else {
        this.pos.set([0, -999, 0], i * 3);
      }
    }
    this.points.geometry.attributes.position!.needsUpdate = true;
    this.points.geometry.attributes.color!.needsUpdate = true;
  }
}

const Z = new Vector3(0, 0, 1);

/** ring buffer of bullet holes stuck to surfaces */
export class Decals {
  private list: Mesh[] = [];
  private geo = new PlaneGeometry(1, 1);
  constructor(
    private parent: Object3D,
    private max = 60,
  ) {}
  hole(p: Vector3, n: Vector3, size = 0.035): void {
    const m = new Mesh(this.geo, new MeshBasicMaterial({ map: holeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.position.copy(p).addScaledVector(n, 0.002);
    m.quaternion.copy(new Quaternion().setFromUnitVectors(Z, n));
    m.rotateZ(Math.random() * Math.PI);
    m.scale.setScalar(size * (0.8 + Math.random() * 0.4));
    this.parent.add(m);
    this.list.push(m);
    if (this.list.length > this.max) {
      const old = this.list.shift();
      old?.removeFromParent();
      (old?.material as MeshBasicMaterial | undefined)?.dispose();
    }
  }
  crack(p: Vector3, n: Vector3, size = 0.5): Mesh {
    const m = new Mesh(this.geo, new MeshBasicMaterial({ map: crackTexture(Math.floor(Math.random() * 4)), transparent: true, depthWrite: false, side: DoubleSide, opacity: 0.85 }));
    m.position.copy(p);
    m.quaternion.copy(new Quaternion().setFromUnitVectors(Z, n));
    m.rotateZ(Math.random() * Math.PI);
    m.scale.setScalar(size);
    this.parent.add(m);
    this.list.push(m);
    return m;
  }
  dispose(): void {
    for (const m of this.list) {
      m.removeFromParent();
      (m.material as MeshBasicMaterial).dispose();
    }
    this.list = [];
    this.geo.dispose();
  }
}
