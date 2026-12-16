import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";
import { uni } from "./materials";

/*
 * Everything outside the window, built procedurally: sky, the apartment block's facade (with our window cut out),
 * the skyline, and the company tower with its LED wall. Three.js space: Y up, the window looks towards -Z,
 * our floor is at y = 0 on the fifth floor, so the street is at y = -15.
 */

const GROUND = -15;

export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Night sky that brightens to dawn: uDawn 0 (01:00) → 1 (05:00 sunrise). */
export function sky(): Mesh<SphereGeometry, ShaderMaterial> {
  const m = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { uDawn: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDawn;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main() {
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 zenith = mix(vec3(0.004, 0.006, 0.018), vec3(0.06, 0.12, 0.28), uDawn);
        vec3 horizon = mix(vec3(0.028, 0.02, 0.03), vec3(0.95, 0.5, 0.28), uDawn);
        vec3 c = mix(horizon, zenith, pow(max(h, 0.0), 0.45));
        // stars fade out at dawn
        vec3 q = floor(vDir * 420.0);
        float s = step(0.9975, hash(q)) * smoothstep(0.08, 0.4, h) * (1.0 - uDawn);
        c += vec3(s) * 0.5;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return new Mesh(new SphereGeometry(1800, 32, 16), m);
}

/**
 * Building faces with a window grid. UVs are in metres (u along the face, v up), so the shader can lay out floors.
 * aSeed varies the lit pattern per building; uNight thins out lit windows towards dawn.
 */
export function windowMaterial(cell: [number, number], win: [number, number], tint: Color, ground = GROUND): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uCell: { value: cell },
      uWin: { value: win },
      uWall: { value: tint },
      uLit: { value: 0.16 },
      uDawn: { value: 0 },
      uTime: { value: 0 },
      uFlash: { value: 0 },
      uFlashColor: { value: new Color(0.2, 1, 0.4) },
      // street light washing the lower floors (the room sees the city from far away; a street needs much less)
      uStreet: { value: new Color(0.05, 0.035, 0.03) },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying vec2 vUv;
      varying float vSeed;
      varying float vUp;
      varying float vH;
      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vec3 n = normalize(mat3(modelMatrix * instanceMatrix) * normal);
          vSeed = aSeed;
        #else
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vec3 n = normalize(mat3(modelMatrix) * normal);
          vSeed = aSeed + 0.05; // merged geometry carries a per-building seed; without the attribute it reads 0
        #endif
        vUp = n.y;
        vH = wp.y;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec2 uCell;
      uniform vec2 uWin;
      uniform vec3 uWall;
      uniform float uLit;
      uniform float uDawn;
      uniform float uTime;
      uniform float uFlash;
      uniform vec3 uFlashColor;
      uniform vec3 uStreet;
      varying vec2 vUv;
      varying float vSeed;
      varying float vUp;
      varying float vH;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + vSeed * 91.7) * 43758.5453); }
      void main() {
        vec3 wall = uWall * (0.55 + 0.45 * smoothstep(${ground.toFixed(1)}, 60.0, vH));
        wall += uStreet * (1.0 - smoothstep(${ground.toFixed(1)}, 20.0, vH)); // street light from below
        wall = mix(wall, wall * 4.0 + vec3(0.05, 0.04, 0.05), uDawn * 0.6);
        if (abs(vUp) > 0.5) { gl_FragColor = vec4(wall * 0.6, 1.0); return; }
        // two façade styles: punched windows, or ribbon glazing (narrow cells, almost no mullion)
        float ribbon = step(0.55, fract(vSeed * 7.31));
        vec2 cs = ribbon > 0.5 ? vec2(uCell.x * 0.5, uCell.y) : uCell;
        vec2 ws = ribbon > 0.5 ? vec2(cs.x * 0.9, uWin.y * 1.2) : uWin;
        vec2 cell = floor(vUv / cs);
        vec2 f = fract(vUv / cs) * cs;
        vec2 pad = (cs - ws) * 0.5;
        float inWin = step(pad.x, f.x) * step(f.x, cs.x - pad.x) * step(pad.y, f.y) * step(f.y, cs.y - pad.y);
        // offices light up in runs along a floor, not in random single windows
        float r = hash(vec2(floor(cell.x / (ribbon > 0.5 ? 5.0 : 2.0)), cell.y));
        float lit = step(1.0 - uLit * (1.0 - uDawn * 0.8), r);
        vec3 glass = mix(vec3(0.015, 0.02, 0.03), wall * 0.4, uDawn);
        vec3 warm = mix(vec3(1.0, 0.72, 0.42), vec3(0.75, 0.85, 1.0), step(0.7, hash(cell + 3.1)));
        vec3 lightc = warm * (0.18 + 0.4 * hash(cell + 7.7)) * (0.5 + 0.5 * step(0.15, hash(cell + 5.3)));
        // the broadcast: every screen in town flashes the truth
        float flash = uFlash * step(0.35, hash(cell + 11.0)) * (0.6 + 0.4 * sin(uTime * 9.0 + r * 30.0));
        vec3 win = mix(glass, lightc, lit) + uFlashColor * flash * 1.6;
        gl_FragColor = vec4(mix(wall, win, inWin), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Box with metre-scaled UVs on the side faces (BoxGeometry's per-face 0..1 UVs, rescaled). */
export function meterBox(w: number, h: number, d: number): BoxGeometry {
  const g = new BoxGeometry(w, h, d);
  const uv = g.getAttribute("uv") as BufferAttribute;
  // face order: +x, -x, +y, -y, +z, -z; 4 verts each
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    const [a, b] = dims[f] as [number, number];
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * a, uv.getY(k) * b);
    }
  }
  return g;
}

export interface City {
  group: Group;
  sky: Mesh<SphereGeometry, ShaderMaterial>;
  update(t: number, dawn: number, flash: number, flashColor: Color): void;
  /** the LED wall on the tower; draw on its canvas, then call refreshWall() */
  wall: HTMLCanvasElement;
  refreshWall(): void;
  /** the CEO's corner office at the top: lit while he's at his desk, a silhouette when he's looking */
  setBoss(visible: boolean, looking: boolean): void;
  towerTop: Vector3;
}

export function buildCity(): City {
  const group = new Group();
  const r = rng(7);
  const s = sky();
  group.add(s);

  // ---------------- skyline (instanced boxes)
  const mats: ShaderMaterial[] = [];
  // a few size classes, each an instanced mesh with metre UVs (instances only stretch height a little)
  const classes: [number, number, number, number][] = [
    [18, 40, 18, 70],
    [26, 70, 22, 45],
    [14, 25, 14, 90],
    [30, 110, 30, 18],
    [40, 18, 30, 40],
  ];
  for (const [w, h, d, n] of classes) {
    const g = meterBox(w, h, d);
    g.translate(0, h / 2, 0);
    const m = windowMaterial([3.2, 3.6], [2.2, 1.9], new Color(0.035, 0.038, 0.05));
    mats.push(m);
    const im = new InstancedMesh(g, m, n);
    const seeds = new Float32Array(n);
    const M = new Matrix4();
    let k = 0;
    for (let i = 0; i < n * 3 && k < n; i++) {
      const ang = (r() - 0.5) * Math.PI * 1.25;
      const dist = 60 + Math.pow(r(), 0.7) * 900;
      const x = Math.sin(ang) * dist;
      const z = -Math.cos(ang) * dist;
      // keep a corridor clear in front of the tower so it reads from the window
      if (Math.abs(x - TOWER.x) < 70 && z < -120 && z > TOWER.z - 40) continue;
      const sy = 0.8 + r() * 0.45;
      M.makeScale(1, sy, 1).setPosition(x, GROUND, z);
      im.setMatrixAt(k, M);
      seeds[k] = r();
      k++;
    }
    im.count = k;
    g.setAttribute("aSeed", new InstancedBufferAttribute(seeds, 1));
    group.add(im);
  }

  // ground: dark with a faint sodium glow
  const ground = new Mesh(new PlaneGeometry(4000, 4000), new MeshBasicMaterial({ color: new Color(0.012, 0.01, 0.01) }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = GROUND - 0.01;
  group.add(ground);

  // ---------------- the tower
  const tower = new Group();
  const towerMat = windowMaterial([3.0, 4.0], [2.6, 3.1], new Color(0.03, 0.035, 0.05));
  uni(towerMat, "uLit").value = 0.45;
  mats.push(towerMat);
  const tiers: [number, number, number][] = [
    [64, 120, 48],
    [52, 70, 40],
    [38, 40, 30],
  ];
  let y = GROUND;
  for (const [w, h, d] of tiers) {
    const g = meterBox(w, h, d);
    g.translate(0, y + h / 2, 0);
    tower.add(new Mesh(g, towerMat));
    y += h;
  }
  // crown, mast and the red beacon
  const crown = new Mesh(new BoxGeometry(30, 8, 22), new MeshBasicMaterial({ color: new Color(0.02, 0.022, 0.03) }));
  crown.position.y = y + 4;
  tower.add(crown);
  const mast = new Mesh(new BoxGeometry(0.8, 40, 0.8), new MeshBasicMaterial({ color: new Color(0.03, 0.03, 0.035) }));
  mast.position.y = y + 8 + 20;
  tower.add(mast);
  const beacon = new Mesh(new SphereGeometry(1.4, 12, 8), new MeshBasicMaterial({ color: new Color(4, 0.2, 0.15) }));
  beacon.position.y = y + 8 + 40;
  tower.add(beacon);
  const top = new Vector3(TOWER.x, y, TOWER.z);

  // logo sign on the crown
  const sign = document.createElement("canvas");
  sign.width = 1024;
  sign.height = 128;
  const sg = sign.getContext("2d") as CanvasRenderingContext2D;
  sg.fillStyle = "#000";
  sg.fillRect(0, 0, 1024, 128);
  sg.font = "bold 84px 'JetBrains Mono', monospace";
  sg.textAlign = "center";
  sg.textBaseline = "middle";
  sg.fillStyle = "#e8f4ff";
  sg.fillText("DEADLINE INDUSTRIES", 512, 68);
  const signTex = new CanvasTexture(sign);
  signTex.colorSpace = SRGBColorSpace;
  const signMesh = new Mesh(new PlaneGeometry(30, 3.75), new MeshBasicMaterial({ map: signTex, color: new Color(2.2, 2.2, 2.4) }));
  signMesh.position.set(0, y + 4, 11.05);
  tower.add(signMesh);

  // the LED wall facing us (the all-hands goes up here)
  const wall = document.createElement("canvas");
  wall.width = 512;
  wall.height = 320;
  const wallTex = new CanvasTexture(wall);
  wallTex.colorSpace = SRGBColorSpace;
  const wallMat = new MeshBasicMaterial({ map: wallTex, color: new Color(1.6, 1.6, 1.6) });
  const wallMesh = new Mesh(new PlaneGeometry(48, 30), wallMat);
  wallMesh.position.set(0, GROUND + 120 + 70 * 0.45, 20.1);
  tower.add(wallMesh);

  // CEO's office: a strip of glass at the top tier, and his silhouette
  const office = new Mesh(new PlaneGeometry(14, 3.2), new MeshBasicMaterial({ color: new Color(0, 0, 0) }));
  office.position.set(8, GROUND + 190 + 40 - 6, 15.06);
  tower.add(office);
  const ceo = new Mesh(new PlaneGeometry(1.4, 2.6), new MeshBasicMaterial({ color: new Color(0, 0, 0) }));
  ceo.position.set(8, office.position.y - 0.2, 15.08);
  ceo.visible = false;
  tower.add(ceo);

  tower.position.set(TOWER.x, 0, TOWER.z);
  // face the tower towards our window
  tower.rotation.y = Math.atan2(-TOWER.x, -TOWER.z);
  group.add(tower);

  // ---------------- our own building's facade, with the window cut out
  const facade = new Group();
  const fm = windowMaterial([3.74, 2.9], [2.1, 1.22], new Color(0.018, 0.017, 0.018));
  uni(fm, "uLit").value = 0.25;
  mats.push(fm);
  const FZ = -1.022;
  const W0 = -1.05;
  const W1 = 1.05;
  const H0 = 0.98;
  const H1 = 2.2;
  // the cell grid is aligned so our window is the cell at u ∈ [0, 3.74), v ∈ [0, 2.9) (offset applied below)
  const X0 = -30;
  const X1 = 30;
  const Y0 = GROUND;
  const Y1 = 14;
  const pieces: [number, number, number, number][] = [
    [X0, Y0, X1, H0],
    [X0, H1, X1, Y1],
    [X0, H0, W0, H1],
    [W1, H0, X1, H1],
  ];
  // u/v in metres; our window's cell starts at (W0 - pad, H0 - pad)
  const cellU0 = W0 - (3.74 - 2.1) / 2;
  const cellV0 = H0 - (2.9 - 1.22) / 2;
  for (const [x0, y0, x1, y1] of pieces) {
    const g = new BufferGeometry();
    const pos = new Float32Array([x0, y0, FZ, x1, y0, FZ, x1, y1, FZ, x0, y1, FZ]);
    // facing -Z (outwards): u runs towards -x when seen from outside, but the grid is symmetric, so plain x works
    // offset by whole cells to keep everything positive without moving the grid
    const ou = 3.74 * 300 - cellU0;
    const ov = 2.9 * 300 - cellV0;
    const uv = new Float32Array([x0 + ou, y0 + ov, x1 + ou, y0 + ov, x1 + ou, y1 + ov, x0 + ou, y1 + ov]);
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("uv", new BufferAttribute(uv, 2));
    g.setAttribute("normal", new BufferAttribute(new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]), 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    facade.add(new Mesh(g, fm));
  }
  // window reveal (the wall's thickness seen from outside) and a slab per floor
  for (let f = -5; f <= 4; f++) {
    const slab = new Mesh(new BoxGeometry(60, 0.18, 0.5), new MeshBasicMaterial({ color: new Color(0.03, 0.03, 0.034) }));
    slab.position.set(0, cellV0 + f * 2.9 - 0.09, FZ - 0.25);
    facade.add(slab);
  }
  group.add(facade);

  // glass in our window: faint reflection tint, both sides
  const glass = new Mesh(
    new PlaneGeometry(W1 - W0, H1 - H0),
    new MeshBasicMaterial({ color: new Color(0.25, 0.32, 0.45), transparent: true, opacity: 0.06, side: DoubleSide, depthWrite: false }),
  );
  glass.position.set(0, (H0 + H1) / 2, -0.96);
  group.add(glass);

  return {
    group,
    sky: s,
    wall,
    towerTop: top,
    refreshWall: () => {
      wallTex.needsUpdate = true;
    },
    setBoss: (visible, looking) => {
      (office.material as MeshBasicMaterial).color.setRGB(visible ? 1.8 : 0.02, visible ? 1.5 : 0.02, visible ? 1.1 : 0.03);
      ceo.visible = visible && looking;
    },
    update: (t, dawn, flash, flashColor) => {
      uni(s.material, "uDawn").value = dawn;
      for (const m of mats) {
        uni(m, "uDawn").value = dawn;
        uni(m, "uTime").value = t;
        uni(m, "uFlash").value = flash;
        (uni(m, "uFlashColor").value as Color).copy(flashColor);
      }
      (beacon.material as MeshBasicMaterial).color.setRGB(Math.sin(t * 2.4) > 0.3 ? 4 : 0.15, 0.1, 0.08);
    },
  };
}

const TOWER = { x: -55, z: -330 };
