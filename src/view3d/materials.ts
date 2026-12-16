import { Color, type IUniform, ShaderMaterial, type Texture, Vector3, Vector4 } from "three";

/** a uniform that the material is known to have (the shaders below define them all) */
export function uni(m: ShaderMaterial, name: string): IUniform {
  const u = m.uniforms[name];
  if (!u) throw new Error(`no uniform ${name}`);
  return u;
}

/**
 * The room is lit by three baked light groups packed into one lightmap (R = window/city, G = monitors, B = desk lamp),
 * each stored as normalised irradiance with a 1/2.2 encode. Tinting and scaling them here is what lets the trace,
 * the era phosphor and the dawn change the room's lighting at no cost.
 */
export const SPOTS = 4;

export function bakedMaterial(albedo: Texture, light: Texture, lightMax: [number, number, number]): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uAlbedo: { value: albedo },
      uLight: { value: light },
      uMax: { value: new Vector3(...lightMax) },
      uWindow: { value: new Color(0.3, 0.38, 0.6) },
      uMonitor: { value: new Color(0.2, 1, 0.4) },
      uLamp: { value: new Color(1, 0.72, 0.45) },
      uAmbient: { value: new Color(0.004, 0.005, 0.008) },
      // moving lights the bake can't know about: flashlights, headlights, muzzle flashes (colour 0 = off)
      uSpotPos: { value: Array.from({ length: SPOTS }, () => new Vector3()) },
      uSpotDir: { value: Array.from({ length: SPOTS }, () => new Vector3(0, -1, 0)) },
      uSpotCol: { value: Array.from({ length: SPOTS }, () => new Color(0, 0, 0)) },
      uSpotCos: { value: Array.from({ length: SPOTS }, () => 0.8) },
      uFogCol: { value: new Color(0, 0, 0) },
      uFogDen: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vNormal;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      #define SPOTS ${SPOTS}
      uniform sampler2D uAlbedo;
      uniform sampler2D uLight;
      uniform vec3 uMax;
      uniform vec3 uWindow;
      uniform vec3 uMonitor;
      uniform vec3 uLamp;
      uniform vec3 uAmbient;
      uniform vec3 uSpotPos[SPOTS];
      uniform vec3 uSpotDir[SPOTS];
      uniform vec3 uSpotCol[SPOTS];
      uniform float uSpotCos[SPOTS];
      uniform vec3 uFogCol;
      uniform float uFogDen;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vNormal;
      void main() {
        vec3 a = texture2D(uAlbedo, vUv).rgb;
        vec3 l = pow(texture2D(uLight, vUv).rgb, vec3(2.2)) * uMax;
        vec3 irr = l.r * uWindow + l.g * uMonitor + l.b * uLamp + uAmbient;
        vec3 n = normalize(vNormal);
        for (int i = 0; i < SPOTS; i++) {
          if (uSpotCol[i].r + uSpotCol[i].g + uSpotCol[i].b <= 0.0) continue;
          vec3 L = uSpotPos[i] - vWorld;
          float d = length(L);
          vec3 dl = L / max(d, 1e-4);
          float c = dot(-dl, uSpotDir[i]);
          float cone = smoothstep(uSpotCos[i], mix(uSpotCos[i], 1.0, 0.45), c);
          irr += uSpotCol[i] * cone * max(dot(n, dl), 0.0) / (1.0 + d * d * 0.35);
        }
        vec3 col = a * irr;
        if (uFogDen > 0.0) {
          float f = 1.0 - exp(-pow(uFogDen * length(vWorld - cameraPosition), 2.0));
          col = mix(col, uFogCol, f);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** point moving light `i` of a baked material (colour 0 switches it off) */
export function setSpot(m: ShaderMaterial, i: number, pos: Vector3, dir: Vector3, color: Color, cosOuter = 0.85): void {
  (uni(m, "uSpotPos").value as Vector3[])[i]?.copy(pos);
  (uni(m, "uSpotDir").value as Vector3[])[i]?.copy(dir).normalize();
  (uni(m, "uSpotCol").value as Color[])[i]?.copy(color);
  (uni(m, "uSpotCos").value as number[])[i] = cosOuter;
}

/**
 * A display. Samples a rectangle of the shared UI canvas (offset.xy, scale.zw in UV space) and adds what a real panel does:
 * slight scanlines and RGB mask, a soft edge falloff, a glow floor so black isn't pure black, and the trace's colour split.
 */
export function screenMaterial(map: Texture | null, crt: boolean): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uRect: { value: new Vector4(0, 0, 1, 1) },
      uOn: { value: 1 },
      uGain: { value: 1.35 },
      uSplit: { value: 0 },
      uTime: { value: 0 },
      uCrt: { value: crt ? 1 : 0 },
      uFloor: { value: new Color(0.004, 0.006, 0.005) },
      uRes: { value: new Vector4(1000, 600, 0, 0) },
      uIdle: { value: 1 },
      uTint: { value: new Color(0.2, 1, 0.4) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec4 uRect;
      uniform float uOn;
      uniform float uGain;
      uniform float uSplit;
      uniform float uTime;
      uniform float uCrt;
      uniform vec3 uFloor;
      uniform vec4 uRes;
      uniform float uIdle;
      uniform vec3 uTint;
      varying vec2 vUv;
      vec3 tap(vec2 uv) {
        uv = clamp(uv, vec2(0.0005), vec2(0.9995));
        return texture2D(uMap, uRect.xy + uv * uRect.zw).rgb;
      }
      void main() {
        vec2 uv = vUv;
        vec3 c;
        if (uIdle > 0.5) {
          // locked screen before you sit down: a dim prompt and a blinking block cursor
          vec2 p = uv * vec2(uRes.x / uRes.y, 1.0);
          float cursor = step(abs(p.x - 0.12), 0.018) * step(abs(uv.y - 0.14), 0.035) * step(0.0, sin(uTime * 5.0));
          float line = step(abs(uv.y - 0.14), 0.012) * step(0.03, p.x) * step(p.x, 0.09);
          c = uTint * (0.025 + (cursor + line * 0.5) * 0.9);
        } else if (uSplit > 0.0) {
          float s = uSplit / uRes.x;
          c = vec3(tap(uv + vec2(-s, 0.0)).r, tap(uv).g, tap(uv + vec2(s, 0.0)).b);
        } else {
          c = tap(uv);
        }
        // CRT: visible scanlines; flat panels only get a whisper of them
        float line = 0.5 + 0.5 * sin(uv.y * uRes.y * 3.14159);
        c *= mix(1.0, 0.78 + 0.22 * line, uCrt > 0.5 ? 1.0 : 0.25);
        // edge falloff (backlight bleed for LCDs, tube vignette for CRTs)
        vec2 e = abs(uv - 0.5) * 2.0;
        float edge = 1.0 - pow(max(e.x, e.y), uCrt > 0.5 ? 3.0 : 12.0) * (uCrt > 0.5 ? 0.55 : 0.12);
        c = (c * uGain * edge + uFloor) * uOn;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
