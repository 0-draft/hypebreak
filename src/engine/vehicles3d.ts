import { Color, type Material, type Mesh, MeshStandardMaterial, type Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

const BASE = import.meta.env.BASE_URL;

/**
 * The C3 vehicles (scripts/build-vehicles.sh): one glb, one root node per model, all at the origin.
 * Cars face -Z with +Y up; their origin is the chassis centre at axle height, so the ground sits at -wheel radius
 * (kei 0.28, sedan 0.33). Wheels are separate models with the hub at the origin, the axle along X and the
 * outer face toward +X: put one at each `<car>_wheel_fl/fr/rl/rr` empty and turn the left ones by PI about Y.
 *
 * Roots: kei_body, kei_wheel, sedan_body, sedan_wheel, police_car, barrier, cone.
 * Glowing parts (children): kei_/sedan_ headlights, taillights, brakelights; police_lightbar_red/blue,
 * police_headlights/taillights; barrier_lamp. kei_steering turns about its local Z (positive = left);
 * kei_phone is a screen with 0..1 UVs (set the texture's flipY = false, glTF convention); kei_cam_driver is
 * the driver's eye point.
 */
export type VehicleName = "kei_body" | "kei_wheel" | "sedan_body" | "sedan_wheel" | "police_car" | "barrier" | "cone";

export interface VehicleModels {
  /** a deep copy of a model with its own materials, so per-instance glow and tint don't leak */
  clone(name: VehicleName): Object3D;
  dispose(): void;
}

let pending: Promise<VehicleModels> | null = null;

export function loadVehicles(): Promise<VehicleModels> {
  if (pending) return pending;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  pending = loader.loadAsync(`${BASE}3d/vehicles/vehicles.glb`).then((gltf) => {
    const roots = new Map<string, Object3D>();
    for (const o of gltf.scene.children) roots.set(o.name, o);
    const owned = new Set<Material>();
    return {
      clone(name) {
        const src = roots.get(name);
        if (!src) throw new Error(`vehicles.glb has no ${name}`);
        const copy = src.clone(true);
        const seen = new Map<Material, Material>();
        copy.traverse((o) => {
          const m = o as Mesh;
          if (!m.isMesh) return;
          const one = (mat: Material): Material => {
            let c = seen.get(mat);
            if (!c) {
              c = mat.clone();
              if (c instanceof MeshStandardMaterial) c.userData.glow = c.emissive.clone();
              seen.set(mat, c);
              owned.add(c);
            }
            return c;
          };
          m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material);
        });
        copy.position.set(0, 0, 0);
        return copy;
      },
      dispose() {
        for (const m of owned) m.dispose();
        owned.clear();
        gltf.scene.traverse((o) => {
          const m = o as Mesh;
          if (!m.isMesh) return;
          m.geometry.dispose();
          for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose();
        });
        pending = null;
      },
    };
  });
  return pending;
}

const off = new Color(0, 0, 0);

/**
 * Switch an emissive part of a cloned model. `part` is the node name ("kei_brakelights") or its suffix
 * after the model prefix ("brakelights"); `intensity` scales the exported glow colour (1 = as modelled).
 */
export function glow(obj: Object3D, part: string, on: boolean, intensity = 1): void {
  let node: Object3D | undefined;
  obj.traverse((o) => {
    if (!node && (o.name === part || o.name.endsWith(`_${part}`))) node = o;
  });
  if (!node) return;
  node.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (!(mat instanceof MeshStandardMaterial)) continue;
      const base = (mat.userData.glow as Color | undefined) ?? mat.emissive;
      mat.emissive.copy(on ? base : off);
      mat.emissiveIntensity = on ? intensity : 0;
    }
  });
}
