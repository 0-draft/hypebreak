import { Color, type Material, type Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NoColorSpace, type Object3D, SRGBColorSpace, type Texture, TextureLoader, Vector3, type WebGLRenderer } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { bakedMaterial, uni } from "../view3d/materials";

const BASE = import.meta.env.BASE_URL;

export interface Marker {
  pos: Vector3;
  /** Player-style yaw (0 looks down -Z) of the empty's +X axis, so a marker's arrow is where you face */
  yaw: number;
}

/**
 * A baked chapter level (scripts/build-level.sh): one glb with lightmap UVs, an albedo atlas, and a lightmap
 * holding three light groups (R/G/B). Meshes named led_* glow, glass_* are drawn as glass and left to the
 * chapter, dyn_* are kept by name, and empties named mk_* become markers.
 */
export interface Level {
  root: Object3D;
  material: ReturnType<typeof bakedMaterial>;
  markers: Map<string, Marker>;
  dyn: Map<string, Mesh>;
  glass: Map<string, Mesh>;
  leds: Mesh[];
  /** group tints: a, b, c of the bake (each multiplies that group's baked light) */
  tint(a: Color, b: Color, c: Color): void;
  /** meshes that should collide: everything except glow, glass and dynamic props */
  solid(m: Mesh): boolean;
  dispose(): void;
}

export async function loadLevel(name: string, renderer: WebGLRenderer): Promise<Level> {
  const dir = `${BASE}3d/levels/${name}/`;
  const tl = new TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = (f: string, srgb: boolean): Promise<Texture> =>
    tl.loadAsync(dir + f).then((t) => {
      t.flipY = false;
      t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
      t.anisotropy = aniso;
      return t;
    });
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const [meta, gltf, albedo, light] = await Promise.all([
    fetch(dir + "bake.json").then((r) => r.json() as Promise<{ light_max: [number, number, number] }>),
    loader.loadAsync(dir + "level.glb"),
    tex("albedo.webp", true),
    tex("light.webp", false),
  ]);
  const material = bakedMaterial(albedo, light, meta.light_max);
  const markers = new Map<string, Marker>();
  const dyn = new Map<string, Mesh>();
  const glass = new Map<string, Mesh>();
  const leds: Mesh[] = [];
  const owned: Material[] = [material];
  const glassMat = new MeshPhysicalMaterial({ color: new Color(0.55, 0.65, 0.7), roughness: 0.05, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false });
  owned.push(glassMat);
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const ax = new Vector3();
  root.traverse((o) => {
    const n = o.name;
    if (n.startsWith("mk_")) {
      ax.set(1, 0, 0).transformDirection(o.matrixWorld);
      markers.set(n, { pos: o.getWorldPosition(new Vector3()), yaw: Math.atan2(-ax.z, ax.x) - Math.PI / 2 });
      return;
    }
    const m = o as Mesh;
    if (!m.isMesh) return;
    if (n.startsWith("led_")) {
      const src = m.material as MeshBasicMaterial & { emissive?: Color };
      const c = src.emissive ? src.emissive.clone() : new Color(1, 1, 1);
      const mat = new MeshBasicMaterial({ color: c.multiplyScalar(2.5) });
      owned.push(mat);
      m.material = mat;
      leds.push(m);
    } else if (n.startsWith("glass_")) {
      m.material = glassMat;
      m.renderOrder = 2;
      glass.set(n, m);
    } else {
      m.material = material;
    }
    if (n.startsWith("dyn_")) dyn.set(n, m);
  });
  const solid = (m: Mesh): boolean => !m.name.startsWith("led_") && !m.name.startsWith("glass_") && !m.name.startsWith("dyn_");
  return {
    root,
    material,
    markers,
    dyn,
    glass,
    leds,
    solid,
    tint(a, b, c) {
      (uni(material, "uWindow").value as Color).copy(a);
      (uni(material, "uMonitor").value as Color).copy(b);
      (uni(material, "uLamp").value as Color).copy(c);
    },
    dispose() {
      root.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
      for (const m of owned) m.dispose();
      albedo.dispose();
      light.dispose();
      root.removeFromParent();
    },
  };
}
