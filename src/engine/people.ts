import {
  type AnimationAction,
  type AnimationClip,
  AnimationMixer,
  type Bone,
  LoopOnce,
  LoopRepeat,
  type Material,
  type Mesh,
  Object3D,
  type SkinnedMesh,
  Sphere,
  Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

const BASE = import.meta.env.BASE_URL;

/**
 * Rigged low-poly people (scripts/build-people.sh -> public/3d/people/people.glb): five skinned meshes on one
 * shared armature, with the clips below. A person faces +Z with the feet at y = 0 (metres). The walk clips are
 * in place: move the root yourself at CLIP_SPEED to keep the feet planted.
 */
export type PersonKind = "cleaner" | "lookout" | "cop" | "guard" | "office";
export type PersonClip = "idle" | "walk" | "search" | "torch_idle" | "phone" | "look_back";

export const PERSON_KINDS: readonly PersonKind[] = ["cleaner", "lookout", "cop", "guard", "office"];
/** ground speed (m/s) the in-place locomotion cycles were authored for */
export const CLIP_SPEED: Readonly<Record<"walk" | "search", number>> = { walk: 1.0, search: 0.7 };

export interface PlayOptions {
  /** play once and hold the last frame (default: loop) */
  once?: boolean;
  timeScale?: number;
  /** start time in seconds, e.g. a random offset so a crowd doesn't step in sync */
  at?: number;
}

export interface Person {
  readonly kind: PersonKind;
  /** add this to the scene; position / rotate it to place the person */
  readonly root: Object3D;
  readonly mesh: SkinnedMesh;
  readonly mixer: AnimationMixer;
  readonly head: Bone;
  readonly neck: Bone;
  readonly handR: Bone;
  readonly handL: Bone;
  /**
   * Prop mounts in the right / left fist. Add a prop as a child: its -Z axis is where the prop points (a torch
   * beam, the top of a phone), +Y is the thumb side. In torch_idle and search the right mount aims forward and
   * slightly down; in phone it sits at the right ear.
   */
  readonly propR: Object3D;
  readonly propL: Object3D;
  readonly current: PersonClip | null;
  play(clip: PersonClip, fade?: number, opts?: PlayOptions): AnimationAction;
  bone(name: string): Bone | undefined;
  /** advance the animation; adjust bones (e.g. turn the head toward a noise) after this call */
  update(dt: number): void;
  dispose(): void;
}

interface Library {
  scene: Object3D;
  clips: Map<string, AnimationClip>;
}

let lib: Library | null = null;
let loading: Promise<Library> | null = null;

/** Fetch and parse people.glb once; spawnPerson needs this to have resolved. */
export function loadPeople(): Promise<void> {
  if (!loading) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loading = loader.loadAsync(`${BASE}3d/people/people.glb`).then((gltf) => {
      lib = { scene: gltf.scene, clips: new Map(gltf.animations.map((c) => [c.name, c])) };
      return lib;
    });
  }
  return loading.then(() => undefined);
}

export function peopleLoaded(): boolean {
  return lib !== null;
}

const tmpBones = new Map<string, Bone>();

export function spawnPerson(kind: PersonKind): Person {
  if (!lib) throw new Error("spawnPerson before loadPeople() resolved");
  const { clips } = lib;
  const root = cloneSkinned(lib.scene);
  root.name = `person_${kind}`;
  let mesh: SkinnedMesh | null = null;
  const drop: Object3D[] = [];
  root.traverse((o) => {
    if ((PERSON_KINDS as readonly string[]).includes(o.name)) {
      if (o.name === kind && (o as SkinnedMesh).isSkinnedMesh) mesh = o as SkinnedMesh;
      else if (o.name !== kind) drop.push(o);
    }
  });
  for (const o of drop) o.removeFromParent();
  if (!mesh) throw new Error(`people.glb has no mesh "${kind}"`);
  const m: SkinnedMesh = mesh;
  m.castShadow = true;
  m.receiveShadow = true;
  // the pose moves the mesh far from its bind-pose bounds; a fixed sphere around the body keeps culling honest
  m.boundingSphere = new Sphere(new Vector3(0, 0.95, 0), 1.25);

  tmpBones.clear();
  root.traverse((o) => {
    if ((o as Bone).isBone) tmpBones.set(o.name, o as Bone);
  });
  const bones = new Map(tmpBones);
  const need = (n: string): Bone => {
    const b = bones.get(n);
    if (!b) throw new Error(`people.glb has no bone "${n}"`);
    return b;
  };
  // prop_* bones point (+Y) where the held prop points, with +Z on the thumb side; turn that into -Z / +Y
  const mount = (bone: Bone): Object3D => {
    const o = new Object3D();
    o.name = `${bone.name}_mount`;
    o.rotation.x = Math.PI / 2;
    bone.add(o);
    return o;
  };

  const mixer = new AnimationMixer(root);
  let action: AnimationAction | null = null;
  let current: PersonClip | null = null;

  return {
    kind,
    root,
    mesh: m,
    mixer,
    head: need("head"),
    neck: need("neck"),
    handR: need("hand_R"),
    handL: need("hand_L"),
    propR: mount(need("prop_R")),
    propL: mount(need("prop_L")),
    get current() {
      return current;
    },
    play(name, fade = 0.3, opts = {}) {
      const clip = clips.get(name);
      if (!clip) throw new Error(`people.glb has no clip "${name}"`);
      const next = mixer.clipAction(clip);
      next.timeScale = opts.timeScale ?? 1;
      if (next === action && opts.at === undefined) return next;
      next.reset();
      next.setLoop(opts.once ? LoopOnce : LoopRepeat, Infinity);
      next.clampWhenFinished = !!opts.once;
      if (opts.at !== undefined) next.time = opts.at % clip.duration;
      next.play();
      if (action && action !== next && fade > 0) next.crossFadeFrom(action, fade, true);
      else if (action && action !== next) action.stop();
      action = next;
      current = name;
      return next;
    },
    bone: (n) => bones.get(n),
    update(dt) {
      mixer.update(dt);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      m.skeleton.dispose();
      root.removeFromParent();
    },
  };
}

/** Release the shared geometry and material (after every spawned person is disposed). */
export function disposePeople(): void {
  if (!lib) return;
  lib.scene.traverse((o) => {
    const mm = o as Mesh;
    if (!mm.isMesh) return;
    mm.geometry.dispose();
    const mats: Material[] = Array.isArray(mm.material) ? mm.material : [mm.material];
    for (const mt of mats) mt.dispose();
  });
  lib = null;
  loading = null;
}
