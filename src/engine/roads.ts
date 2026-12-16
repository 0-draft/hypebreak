import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  CylinderGeometry,
  BoxGeometry,
  DoubleSide,
  ShaderMaterial,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { meterBox, rng, windowMaterial } from "../view3d/city";
import type { Physics } from "./physics";

/**
 * A night city built at runtime around a driving route: road ribbons with a wet-asphalt shader that draws its own
 * lamp pools and lane lines, kerbs and pavements, blocks of lit office and apartment buildings, sodium street lamps,
 * and the Rapier colliders for all of it. Procedural because a 1 km drive doesn't fit a lightmap, and a road lit by
 * a regular row of lamps is exactly what a shader can compute (no lights needed).
 *
 * The route is a polyline on the ground (x, z). Roads are WIDTH wide; junction squares join the segments.
 */

export const ROAD = { width: 12, pavement: 3.5, lampEvery: 24, kerb: 0.14 };

function roadMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      uLamp: { value: new Color(1.0, 0.6, 0.28) },
      uEvery: { value: ROAD.lampEvery },
      uHalf: { value: ROAD.width / 2 },
      uFogCol: { value: new Color(0.02, 0.025, 0.04) },
      uFogDen: { value: 0.006 },
      uHead: { value: new Vector3(0, -100, 0) },
      uHeadDir: { value: new Vector3(0, 0, -1) },
    },
    vertexShader: /* glsl */ `
      attribute vec2 aRoad;     // x: across (m, 0 = centre), y: along (m)
      attribute float aKind;    // 0 road, 1 pavement, 2 junction
      varying vec2 vRoad;
      varying float vKind;
      varying vec3 vWorld;
      void main() {
        vRoad = aRoad;
        vKind = aKind;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLamp;
      uniform float uEvery;
      uniform float uHalf;
      uniform vec3 uFogCol;
      uniform float uFogDen;
      uniform vec3 uHead;
      uniform vec3 uHeadDir;
      varying vec2 vRoad;
      varying float vKind;
      varying vec3 vWorld;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      void main() {
        vec2 r = vRoad;
        float n = noise(vWorld.xz * 1.7) * 0.6 + noise(vWorld.xz * 9.0) * 0.4;
        vec3 base = vKind > 0.5 && vKind < 1.5 ? vec3(0.075, 0.072, 0.07) : vec3(0.032, 0.034, 0.038);
        base *= 0.75 + 0.5 * n;
        // puddles: darker and glossier patches
        float wet = smoothstep(0.55, 0.75, noise(vWorld.xz * 0.18 + 3.0));
        base *= 1.0 - wet * 0.45;
        // lamp pools: lamps alternate sides every uEvery metres, 1.5 m inside the kerb
        float along = mod(r.y, uEvery * 2.0);
        float light = 0.0;
        for (int k = -1; k <= 2; k++) {
          float ly = float(k) * uEvery;
          float side = mod(float(k), 2.0) < 0.5 ? -1.0 : 1.0;
          vec2 lp = vec2(side * (uHalf - 1.5), ly);
          vec2 d = vec2(r.x, along) - lp;
          light += exp(-dot(d, d) / 70.0) * 1.3 + exp(-dot(d, d) / 600.0) * 0.25;
        }
        if (vKind > 1.5) light = 0.35 + 0.25 * n; // junctions: lit from all corners
        // wet glare: a stretched highlight toward the camera from each lamp
        float glare = wet * light * 0.9;
        vec3 col = base * (0.12 + uLamp * light * 1.4) + uLamp * glare * 0.12;
        // markings on the road only
        if (vKind < 0.5) {
          float centre = step(abs(r.x), 0.07) * step(mod(r.y, 9.0), 5.0);
          float edge = step(abs(abs(r.x) - (uHalf - 0.45)), 0.07);
          float mark = max(centre, edge) * (0.7 + 0.3 * n);
          col = mix(col, vec3(0.75, 0.74, 0.7) * (0.12 + light * 0.8), mark * 0.85);
        }
        // the car's own headlights
        vec3 L = vWorld - uHead;
        float dl = length(L);
        float cone = smoothstep(0.82, 0.95, dot(L / max(dl, 0.001), uHeadDir));
        col += base * vec3(1.0, 0.95, 0.85) * cone * 22.0 / (1.0 + dl * dl * 0.02) * (1.0 + wet);
        float f = 1.0 - exp(-pow(uFogDen * length(vWorld - cameraPosition), 2.0));
        gl_FragColor = vec4(mix(col, uFogCol, f), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

interface Strip {
  pos: number[];
  road: number[];
  kind: number[];
  idx: number[];
}

function quad(s: Strip, a: Vector3, b: Vector3, c: Vector3, d: Vector3, ra: number[], rb: number[], rc: number[], rd: number[], kind: number): void {
  const o = s.pos.length / 3;
  for (const [p, r] of [
    [a, ra],
    [b, rb],
    [c, rc],
    [d, rd],
  ] as [Vector3, number[]][]) {
    s.pos.push(p.x, p.y, p.z);
    s.road.push(r[0] as number, r[1] as number);
    s.kind.push(kind);
  }
  s.idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
}

export interface Roads {
  group: Group;
  material: ShaderMaterial;
  /** total route length in metres and a point/heading at distance d along it */
  length: number;
  at(d: number, out?: Vector3): { pos: Vector3; dir: Vector3 };
  /** distance along the route of the closest point to p, and the lateral offset (+ = right) */
  project(p: Vector3): { d: number; lateral: number };
  dispose(): void;
}

export function buildRoads(route: Vector3[], phys: Physics, seed = 11): Roads {
  const group = new Group();
  const W = ROAD.width / 2;
  const P = ROAD.pavement;
  const s: Strip = { pos: [], road: [], kind: [], idx: [] };
  const segLen: number[] = [];
  const R = phys.R;
  const solid = (hx: number, hy: number, hz: number, x: number, y: number, z: number, yaw: number): void => {
    const q = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
    const body = phys.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(q));
    phys.world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.6), body);
  };
  // one big ground slab under everything
  solid(2000, 0.5, 2000, 0, -0.5, 0, 0);

  const rand = rng(seed);
  const buildings: BufferGeometry[] = [];
  const lampMats: Matrix4[] = [];
  const headMats: Matrix4[] = [];
  let along = 0;
  const up = new Vector3(0, 1, 0);
  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i] as Vector3;
    const b = route[i + 1] as Vector3;
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.divideScalar(len);
    const right = new Vector3().crossVectors(dir, up).normalize();
    // the segment runs between junction squares (W from each end)
    const a0 = a.clone().addScaledVector(dir, W);
    const b0 = b.clone().addScaledVector(dir, -W);
    const l0 = along + W;
    const l1 = along + len - W;
    const yaw = Math.atan2(-dir.x, -dir.z);
    const mid = a0.clone().add(b0).multiplyScalar(0.5);
    const segL = len - 2 * W;
    // road
    quad(s, a0.clone().addScaledVector(right, -W), a0.clone().addScaledVector(right, W), b0.clone().addScaledVector(right, -W), b0.clone().addScaledVector(right, W), [-W, l0], [W, l0], [-W, l1], [W, l1], 0);
    // pavements, raised by the kerb
    for (const side of [-1, 1]) {
      const inner = W * side;
      const outer = (W + P) * side;
      const y = ROAD.kerb;
      const p = (o: Vector3, off: number) => o.clone().addScaledVector(right, off).setY(y);
      if (side < 0) quad(s, p(a0, outer), p(a0, inner), p(b0, outer), p(b0, inner), [outer, l0], [inner, l0], [outer, l1], [inner, l1], 1);
      else quad(s, p(a0, inner), p(a0, outer), p(b0, inner), p(b0, outer), [inner, l0], [outer, l0], [inner, l1], [outer, l1], 1);
      const c = mid.clone().addScaledVector(right, (W + P / 2) * side);
      solid(P / 2, ROAD.kerb / 2, segL / 2, c.x, ROAD.kerb / 2, c.z, yaw);
      // lamps, alternating sides, matching the shader's pools
      // lamps stand at multiples of lampEvery along the route, alternating sides (the shader's pools assume this)
      for (let k = Math.ceil(l0 / ROAD.lampEvery); k * ROAD.lampEvery <= l1; k++) {
        const dist = k * ROAD.lampEvery;
        const sideOf = k % 2 === 0 ? -1 : 1;
        if (sideOf !== side) continue;
        const lp = a.clone().addScaledVector(dir, dist - along).addScaledVector(right, (W + 0.4) * side);
        lampMats.push(new Matrix4().makeTranslation(lp.x, 3.5, lp.z));
        const hp = a.clone().addScaledVector(dir, dist - along).addScaledVector(right, (W - 1.5) * side);
        headMats.push(new Matrix4().makeRotationY(yaw).setPosition(hp.x, 7.0, hp.z));
      }
      // buildings: a row of blocks behind the pavement
      let t = 2;
      while (t < segL - 4) {
        const w = 10 + rand() * 18;
        const ww = Math.min(w, segL - 2 - t);
        if (ww < 6) break;
        const d = 12 + rand() * 14;
        const h = 9 + Math.pow(rand(), 2) * 70;
        const g = meterBox(ww, h, d);
        // place: centre along t + ww/2, set back from the pavement
        const cAlong = t + ww / 2;
        const cc = a0.clone().addScaledVector(dir, cAlong).addScaledVector(right, (W + P + 1 + d / 2) * side);
        const m = new Matrix4().makeRotationY(yaw + Math.PI / 2).setPosition(cc.x, h / 2, cc.z);
        g.applyMatrix4(m);
        const seedAttr = new Float32Array(g.getAttribute("position").count).fill(rand());
        g.setAttribute("aSeed", new BufferAttribute(seedAttr, 1));
        buildings.push(g);
        // same frame as the mesh: width along the road, depth away from it
        solid(ww / 2, h / 2, d / 2, cc.x, h / 2, cc.z, yaw + Math.PI / 2);
        t += ww + 1 + rand() * 6;
      }
    }
    segLen.push(len);
    along += len;
  }
  // junction squares at every route vertex
  for (let i = 0; i < route.length; i++) {
    const c = route[i] as Vector3;
    const E = W;
    quad(s, new Vector3(c.x - E, 0, c.z - E), new Vector3(c.x + E, 0, c.z - E), new Vector3(c.x - E, 0, c.z + E), new Vector3(c.x + E, 0, c.z + E), [-E, 0], [E, 0], [-E, E * 2], [E, E * 2], 2);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(s.pos, 3));
  g.setAttribute("aRoad", new Float32BufferAttribute(s.road, 2));
  g.setAttribute("aKind", new Float32BufferAttribute(s.kind, 1));
  g.setIndex(s.idx);
  g.computeVertexNormals();
  const material = roadMaterial();
  const roadMesh = new Mesh(g, material);
  group.add(roadMesh);

  const bGeo = mergeGeometries(buildings, false);
  for (const b of buildings) b.dispose();
  // street-scale facades: 2.4 m bays, 3.4 m floors, 1.5 m windows
  const bMat = windowMaterial([2.4, 3.4], [1.5, 1.6], new Color(0.016, 0.017, 0.021), 0);
  (bMat.uniforms.uStreet as { value: Color }).value.setRGB(0.018, 0.011, 0.006);
  (bMat.uniforms.uLit as { value: number }).value = 0.22;
  const bMesh = new Mesh(bGeo, bMat);
  group.add(bMesh);

  const pole = new InstancedMesh(new CylinderGeometry(0.08, 0.1, 7, 8), new MeshBasicMaterial({ color: 0x15161a }), lampMats.length);
  lampMats.forEach((m, i) => pole.setMatrixAt(i, m));
  const head = new InstancedMesh(new BoxGeometry(0.35, 0.12, 0.7), new MeshBasicMaterial({ color: new Color(1.0, 0.62, 0.3).multiplyScalar(3) }), headMats.length);
  headMats.forEach((m, i) => head.setMatrixAt(i, m));
  group.add(pole, head);

  const cum: number[] = [0];
  for (const l of segLen) cum.push((cum[cum.length - 1] as number) + l);
  const total = cum[cum.length - 1] as number;

  return {
    group,
    material,
    length: total,
    at(d, out = new Vector3()) {
      const dd = Math.max(0, Math.min(total - 1e-3, d));
      let i = 0;
      while (i < segLen.length - 1 && (cum[i + 1] as number) < dd) i++;
      const a = route[i] as Vector3;
      const b = route[i + 1] as Vector3;
      const dir = b.clone().sub(a).normalize();
      out.copy(a).addScaledVector(dir, dd - (cum[i] as number));
      return { pos: out, dir };
    },
    project(p) {
      let best = { d: 0, lateral: 0, dist: Infinity };
      for (let i = 0; i < route.length - 1; i++) {
        const a = route[i] as Vector3;
        const b = route[i + 1] as Vector3;
        const ab = b.clone().sub(a);
        const len = ab.length();
        const dir = ab.divideScalar(len);
        const t = Math.max(0, Math.min(len, p.clone().sub(a).dot(dir)));
        const q = a.clone().addScaledVector(dir, t);
        const dist = Math.hypot(p.x - q.x, p.z - q.z);
        if (dist < best.dist) {
          const right = new Vector3().crossVectors(dir, up);
          best = { d: (cum[i] as number) + t, lateral: p.clone().sub(q).dot(right), dist };
        }
      }
      return { d: best.d, lateral: best.lateral };
    },
    dispose() {
      group.removeFromParent();
      g.dispose();
      material.dispose();
      bGeo.dispose();
      bMat.dispose();
      pole.geometry.dispose();
      head.geometry.dispose();
      (pole.material as MeshBasicMaterial).dispose();
      (head.material as MeshBasicMaterial).dispose();
    },
  };
}
