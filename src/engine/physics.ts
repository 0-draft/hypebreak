import type RAPIER_NS from "@dimforge/rapier3d-compat";
import type { Mesh, Object3D } from "three";
import { Matrix4, Vector3 } from "three";

export type Rapier = typeof RAPIER_NS;
let lib: Rapier | null = null;

/** Rapier is ~2 MB of WASM: load it only when the first 3D chapter needs it. */
export async function rapier(): Promise<Rapier> {
  if (lib) return lib;
  const mod = (await import("@dimforge/rapier3d-compat")).default;
  await mod.init();
  lib = mod;
  return mod;
}

export class Physics {
  readonly world: RAPIER_NS.World;
  constructor(readonly R: Rapier) {
    this.world = new R.World({ x: 0, y: -9.81, z: 0 });
  }

  /** every mesh under `root` (filtered) becomes a static triangle-mesh collider, in world space */
  addStatic(root: Object3D, filter: (m: Mesh) => boolean = () => true): number {
    const R = this.R;
    let n = 0;
    root.updateMatrixWorld(true);
    const v = new Vector3();
    root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || !filter(m)) return;
      const g = m.geometry;
      const pos = g.getAttribute("position");
      if (!pos) return;
      const verts = new Float32Array(pos.count * 3);
      const mw: Matrix4 = m.matrixWorld;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mw);
        verts[i * 3] = v.x;
        verts[i * 3 + 1] = v.y;
        verts[i * 3 + 2] = v.z;
      }
      let idx: Uint32Array;
      if (g.index) idx = new Uint32Array(g.index.array);
      else idx = Uint32Array.from({ length: pos.count }, (_, i) => i);
      const body = this.world.createRigidBody(R.RigidBodyDesc.fixed());
      const col = this.world.createCollider(R.ColliderDesc.trimesh(verts, idx), body);
      col.setFriction(0.8);
      m.userData.collider = col.handle;
      n++;
    });
    return n;
  }

  box(hx: number, hy: number, hz: number, x: number, y: number, z: number, rotY = 0): RAPIER_NS.Collider {
    const R = this.R;
    const body = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) }));
    return this.world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz), body);
  }

  /** first hit along a ray; `exclude` skips the shooter's own collider */
  ray(from: Vector3, dir: Vector3, max: number, exclude?: RAPIER_NS.Collider): { point: Vector3; normal: Vector3; collider: RAPIER_NS.Collider; toi: number } | null {
    const R = this.R;
    const ray = new R.Ray({ x: from.x, y: from.y, z: from.z }, { x: dir.x, y: dir.y, z: dir.z });
    const hit = this.world.castRayAndGetNormal(ray, max, true, undefined, undefined, exclude);
    if (!hit) return null;
    const t = hit.timeOfImpact;
    return {
      point: new Vector3(from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t),
      normal: new Vector3(hit.normal.x, hit.normal.y, hit.normal.z),
      collider: hit.collider,
      toi: t,
    };
  }

  step(dt: number): void {
    this.world.timestep = Math.min(dt, 1 / 30);
    this.world.step();
  }

  dispose(): void {
    this.world.free();
  }
}
