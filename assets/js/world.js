/* =====================================================================
   The world: one long journey from the desert to the bottom of the sea.

   Scrolling moves you forward along a fixed path:
     dusk over the dunes → the shore → under the surface → the deep.
   Every thought is a landmark on the way. Its front matter decides where:
     place: desert   a standing stone among the dunes
     place: shore    a cairn of stones at the waterline (the default)
     place: ocean    a light drifting in the deep
     place: core     the one node at the very bottom, which holds it all
                     together (until a thought takes this place, it waits
                     there, unknown)

   The page underneath is ordinary: a tall, empty "track" you scroll
   through, and real links for every thought, so keyboards, screen
   readers and the browser's back button all keep working.
   ===================================================================== */

import * as THREE from "./lib/three.min.js";

const html = document.documentElement;

try {
  start();
} catch (err) {
  console.error(err);
  html.classList.add("world-failed");
  html.classList.remove("world-ready");
}

function start() {
  const canvas = document.querySelector(".world-canvas");
  const dataEl = document.getElementById("world-data");
  if (!canvas || !dataEl) return;

  const data = JSON.parse(dataEl.textContent);
  const thoughts = data.thoughts || [];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 640;

  /* -------------------------------------------------------------------
     Small maths
     ------------------------------------------------------------------- */

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ss = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  function hash2(ix, iy) {
    let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy), b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
    return mix(mix(a, b, ux), mix(c, d, ux), uy);
  }

  function fbm(x, y, octaves) {
    let sum = 0, amp = 0.5, freq = 1, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise(x * freq, y * freq);
      norm += amp;
      amp *= 0.5;
      freq *= 2.03;
    }
    return sum / norm;
  }

  function seeded(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* -------------------------------------------------------------------
     The land. Distances run forward along D (world z = -D).
     ------------------------------------------------------------------- */

  const SHORE = 720;
  const CORE_D = 3205; // where the bottom node rests
  const TRENCH_FLOOR = -1440;
  const shoreAt = (x) => SHORE + 18 * Math.sin(x * 0.011) + 9 * Math.sin(x * 0.027 + 1.3);

  function duneHeight(x, D) {
    const w = D * 0.016 + 2.4 * fbm(x * 0.0035 + 11, D * 0.003, 3) + x * 0.0025 + 0.6 * Math.sin(x * 0.006 + D * 0.002);
    const f = w - Math.floor(w);
    const crest = 0.74;
    let p = f < crest ? f / crest : 1 - (f - crest) / (1 - crest);
    p = p * p * (3 - 2 * p);
    const amp = 8 + 16 * fbm(x * 0.0025 + 5, D * 0.0025 + 9, 3);
    let h = amp * p;
    h += 26 * (fbm(x * 0.0012 + 3, D * 0.0012 + 1, 3) - 0.45);
    h += 1.4 * (fbm(x * 0.03, D * 0.03, 2) - 0.5);
    return h;
  }

  function seabed(x, D, ds) {
    const u = D - ds;
    let h = -u * 0.06 - Math.max(u - 40, 0) * 0.18;
    h = Math.max(h, -80 + 4 * Math.sin(x * 0.02));
    h += 7 * (fbm(x * 0.02 + 50, D * 0.02, 3) - 0.5) * ss(0, 120, u);
    const edge = 1060 + 25 * Math.sin(x * 0.013);
    h -= 480 * ss(edge, edge + 110, D);
    h += 40 * (fbm(x * 0.008, D * 0.008 + 20, 3) - 0.5) * ss(edge + 60, edge + 220, D);
    // the abyssal plain keeps sloping down...
    h -= Math.max(0, D - 1200) * 0.42;
    // ...until it splits open into a trench that leads to the bottom
    const open = ss(2380, 2620, D);
    if (open > 0) {
      const dx = Math.abs(x - pathX(D));
      const width = 78 + 22 * Math.sin(D * 0.009);
      const inside = 1 - ss(width * 0.5, width, dx);
      const floor = TRENCH_FLOOR + 8 * (fbm(x * 0.02 + 9, D * 0.02, 3) - 0.5);
      h += 30 * (fbm(x * 0.025 + 3, D * 0.025, 3) - 0.5) * open * (1 - inside);
      h = mix(h, Math.min(h, floor), inside * open);
      // the trench ends in a wall just beyond the bottom node
      h = mix(h, -1250 + 40 * (fbm(x * 0.02, D * 0.02, 2) - 0.5), ss(CORE_D + 40, CORE_D + 180, D));
    }
    return h;
  }

  function heightAt(x, D) {
    const ds = shoreAt(x);
    if (D > ds) return seabed(x, D, ds);
    const beach = (ds - D) * 0.06 + 0.8 * (fbm(x * 0.02, D * 0.02, 2) - 0.5);
    return mix(duneHeight(x, D), beach, ss(ds - 220, ds - 60, D));
  }

  /* -------------------------------------------------------------------
     The path. Progress (0–1, from scrolling) → distance → camera.
     ------------------------------------------------------------------- */

  const pathX = (D) => 26 * Math.sin(D * 0.0042) + 12 * Math.sin(D * 0.011 + 0.7);

  // How far along you are at each point of the scroll.
  const KEYS = [
    [0.0, -300],
    [0.035, -265],
    [0.28, 600],
    [0.365, 760],
    [0.405, 880],
    [0.965, 3060],
    [1.0, 3115],
  ];
  const D_MIN = -320, D_MAX = 3320, D_STEP = 2;
  const P_STEPS = 2000;

  const rawD = new Float32Array(P_STEPS + 1);
  for (let i = 0; i <= P_STEPS; i++) {
    const p = i / P_STEPS;
    let k = 0;
    while (k < KEYS.length - 2 && p > KEYS[k + 1][0]) k++;
    const [p0, d0] = KEYS[k], [p1, d1] = KEYS[k + 1];
    rawD[i] = mix(d0, d1, clamp((p - p0) / (p1 - p0), 0, 1));
  }
  const tableD = smooth(rawD, 40);

  // The height the camera keeps: just above the dunes, then down to the
  // water, under it, and finally down over the edge into the deep.
  const nD = Math.round((D_MAX - D_MIN) / D_STEP) + 1;
  const follow = new Float32Array(nD);
  for (let i = 0; i < nD; i++) {
    const D = D_MIN + i * D_STEP;
    const x = pathX(D);
    let m = -Infinity;
    for (let dx = -16; dx <= 16; dx += 8) {
      for (let dd = -30; dd <= 30; dd += 10) m = Math.max(m, heightAt(x + dx, D + dd));
    }
    follow[i] = m;
  }
  const followS = smooth(smooth(follow, 12), 12);
  const tableY = new Float32Array(nD);
  for (let i = 0; i < nD; i++) {
    const D = D_MIN + i * D_STEP;
    let y = followS[i] + 9;
    y = mix(92, y, ss(-300, -100, D));
    y = mix(y, 3.2, ss(600, 742, D));
    y = mix(y, -22, ss(772, 880, D));
    // then down, and down, and down
    if (D > 1080) y = Math.max(-22 - (D - 1080) * 0.66, -1368);
    tableY[i] = y;
  }
  {
    const soft = smooth(tableY, 50);
    for (let i = 0; i < nD; i++) {
      const D = D_MIN + i * D_STEP;
      tableY[i] = mix(tableY[i], soft[i], ss(900, 1000, D));
    }
  }

  function smooth(arr, radius) {
    const out = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i++) {
      let s = 0, n = 0;
      for (let k = -radius; k <= radius; k++) {
        const j = clamp(i + k, 0, arr.length - 1);
        s += arr[j];
        n++;
      }
      out[i] = s / n;
    }
    return out;
  }

  function sample(table, x0, step, x) {
    const f = clamp((x - x0) / step, 0, table.length - 1);
    const i = Math.floor(f);
    const j = Math.min(i + 1, table.length - 1);
    return mix(table[i], table[j], f - i);
  }

  const distanceAt = (p) => sample(tableD, 0, 1 / P_STEPS, p);
  const camYAt = (D) => sample(tableY, D_MIN, D_STEP, D);

  function progressFor(D) {
    let lo = 0, hi = P_STEPS;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tableD[mid] < D) lo = mid + 1;
      else hi = mid;
    }
    return lo / P_STEPS;
  }

  /* -------------------------------------------------------------------
     Renderer, camera and the light of the place
     ------------------------------------------------------------------- */

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(small ? 62 : 52, 1, 0.5, 9000);

  const C = (hex) => new THREE.Color(hex);
  const PAL = {
    zenith: C("#26324f"),
    horizon: C("#e9b98f"),
    sunGlow: C("#ff9e5e"),
    sun: C("#ffe2b8"),
    skyAmb: C("#7a84b6"),
    groundAmb: C("#b5734b"),
    sandLight: C("#e7b585"),
    sandDark: C("#c2835a"),
    rock: C("#5a4c48"),
    waterDeep: C("#0f3348"),
    waterShallow: C("#3a9aa2"),
    surfaceLight: C("#bff3ee"),
  };
  const WATER_STOPS = [
    [0, C("#1d7686")],
    [35, C("#0c4a63")],
    [140, C("#062b45")],
    [320, C("#03192c")],
    [520, C("#020c18")],
    [900, C("#01070f")],
    [1400, C("#010409")],
  ];

  const sunDir = new THREE.Vector3(-0.6, 0.15, -0.79).normalize();

  const U = {
    uTime: { value: 0 },
    uUnder: { value: 0 },
    uSunDir: { value: sunDir },
    uSunColor: { value: PAL.sun.clone() },
    uSunGlow: { value: PAL.sunGlow },
    uZenith: { value: PAL.zenith },
    uHorizon: { value: PAL.horizon },
    uAirDensity: { value: 1 / 1400 },
    uLamp: { value: 0 },
    uWaterFog: { value: WATER_STOPS[0][1].clone() },
    uWaterDensity: { value: 0.012 },
    uSkyAmb: { value: PAL.skyAmb },
    uGroundAmb: { value: PAL.groundAmb },
    uShore: { value: SHORE },
  };

  /* -------------------------------------------------------------------
     Shaders
     ------------------------------------------------------------------- */

  const COMMON = /* glsl */ `
    uniform float uTime;
    uniform float uUnder;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform vec3 uSunGlow;
    uniform vec3 uZenith;
    uniform vec3 uHorizon;
    uniform float uAirDensity;
    uniform vec3 uWaterFog;
    uniform float uWaterDensity;
    uniform float uShore;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
                 mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    float shoreAt(float x) {
      return uShore + 18.0 * sin(x * 0.011) + 9.0 * sin(x * 0.027 + 1.3);
    }
    vec3 skyColor(vec3 dir) {
      float h = dir.y;
      vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.42));
      col = mix(col, uSunGlow, pow(1.0 - abs(h), 14.0) * 0.28);
      float s = max(dot(dir, uSunDir), 0.0);
      col += uSunGlow * pow(s, 5.0) * 0.42;
      col += uSunColor * pow(s, 64.0) * 0.55;
      col += uSunColor * smoothstep(0.99985, 0.99991, s) * 1.6;
      col = mix(col, uHorizon * 0.95, clamp(-h * 4.0, 0.0, 1.0));
      return col;
    }
    vec3 waterTint(vec3 dir) {
      return uWaterFog * mix(0.45, 1.7, smoothstep(-0.75, 0.9, dir.y));
    }
    float fogAmount(vec3 wp) {
      float dist = length(wp - cameraPosition);
      if (uUnder > 0.5) return 1.0 - exp(-dist * uWaterDensity);
      return 1.0 - exp(-pow(dist * uAirDensity, 1.5));
    }
    vec3 atmos(vec3 col, vec3 wp) {
      vec3 d = wp - cameraPosition;
      float dist = length(d);
      vec3 dir = d / max(dist, 0.0001);
      if (uUnder > 0.5) {
        return mix(col, waterTint(dir), 1.0 - exp(-dist * uWaterDensity));
      }
      float f = 1.0 - exp(-pow(dist * uAirDensity, 1.5));
      vec3 haze = skyColor(normalize(vec3(dir.x, max(dir.y, 0.0) * 0.4, dir.z)));
      return mix(col, haze, f);
    }
  `;

  const litVertex = /* glsl */ `
    varying vec3 vWp;
    varying vec3 vN;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWp = w.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }
  `;

  const litFragment = /* glsl */ `
    ${COMMON}
    uniform vec3 uColorA;
    uniform vec3 uColorB;
    uniform vec3 uRock;
    uniform vec3 uSkyAmb;
    uniform vec3 uGroundAmb;
    uniform float uRipples;
    uniform float uGlow;
    uniform float uLamp;
    varying vec3 vWp;
    varying vec3 vN;

    float caustic(vec2 p, float t) {
      vec2 q = mod(p, 6.28318) - 250.0;
      vec2 i = q;
      float c = 1.0;
      for (int n = 0; n < 4; n++) {
        float tt = t * (1.0 - (3.5 / float(n + 1)));
        i = q + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
        c += 1.0 / length(vec2(q.x / (sin(i.x + tt) / 0.005), q.y / (cos(i.y + tt) / 0.005)));
      }
      c /= 4.0;
      c = 1.17 - pow(c, 1.4);
      return pow(abs(c), 8.0);
    }

    void main() {
      vec3 n = normalize(vN);
      float dist = length(vWp - cameraPosition);

      // Wind ripples in the sand, only close up.
      if (uRipples > 0.5) {
        float near = 1.0 - smoothstep(25.0, 160.0, dist);
        float w = vWp.z * 1.9 + vnoise(vWp.xz * 0.06) * 7.0 + vWp.x * 0.3;
        float r = sin(w) * near * smoothstep(0.6, 0.92, n.y);
        n = normalize(n + vec3(0.03, 0.0, 0.11) * r * (0.6 + 0.4 * vnoise(vWp.xz * 0.03)));
      }

      float variation = vnoise(vWp.xz * 0.012) * 0.7 + vnoise(vWp.xz * 0.09) * 0.3;
      vec3 base = mix(uColorA, uColorB, variation);
      float slope = 1.0 - n.y;
      base = mix(base, uRock, smoothstep(0.42, 0.72, slope));
      base *= 0.93 + 0.1 * hash21(floor(vWp.xz * 6.0)) * (1.0 - smoothstep(10.0, 60.0, dist));

      float ndl = dot(n, uSunDir);
      float diff = clamp(ndl * 0.9 + 0.1, 0.0, 1.0);
      vec3 amb = mix(uGroundAmb * 0.55, uSkyAmb, n.y * 0.5 + 0.5);
      vec3 col;

      float depth = -vWp.y;
      if (depth > 0.0) {
        // Under the water: light fades and turns blue-green; caustics dance.
        float light = exp(-depth * 0.035);
        vec3 tint = mix(vec3(1.0), vec3(0.28, 0.66, 0.74), smoothstep(0.0, 10.0, depth));
        col = base * tint * (uSunColor * diff * light + amb * mix(0.55, 0.18, smoothstep(0.0, 200.0, depth)));
        float c = caustic(vWp.xz * 0.11, uTime * 0.6) * exp(-depth * 0.06) * smoothstep(0.0, 1.5, depth);
        col += c * vec3(0.55, 0.85, 0.9) * 0.45 * max(n.y, 0.0);
        col *= exp(-max(depth - 120.0, 0.0) * 0.004);
        // the lamp you carry down into the dark
        vec3 toC = cameraPosition - vWp;
        float ld = length(toC);
        float lamp = uLamp * exp(-ld * 0.016) * (0.35 + 0.65 * max(dot(n, toC / ld), 0.0));
        col += base * vec3(0.5, 0.72, 0.8) * lamp * 1.4;
      } else {
        col = base * (uSunColor * diff + amb * 0.95);
        float wet = 1.0 - smoothstep(0.0, 1.6, vWp.y);
        col *= mix(1.0, 0.58, wet);
      }
      col += uColorA * uGlow;

      gl_FragColor = vec4(atmos(col, vWp), 1.0);
      #include <colorspace_fragment>
    }
  `;

  function litMaterial(opts) {
    return new THREE.ShaderMaterial({
      uniforms: {
        ...U,
        uColorA: { value: C(opts.a) },
        uColorB: { value: C(opts.b) },
        uRock: { value: C(opts.rock || opts.b) },
        uRipples: { value: opts.ripples ? 1 : 0 },
        uGlow: { value: 0 },
      },
      vertexShader: litVertex,
      fragmentShader: litFragment,
    });
  }

  /* -------------------------------------------------------------------
     Sky
     ------------------------------------------------------------------- */

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(7000, 48, 24),
    new THREE.ShaderMaterial({
      uniforms: U,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          vec4 w = modelMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewMatrix * w;
        }
      `,
      fragmentShader: /* glsl */ `
        ${COMMON}
        varying vec3 vDir;
        void main() {
          vec3 dir = normalize(vDir);
          vec3 col = uUnder > 0.5 ? waterTint(dir) : skyColor(dir);
          // a few early stars high above
          if (uUnder < 0.5 && dir.y > 0.25) {
            vec2 g = dir.xz / (dir.y + 0.4) * 160.0;
            vec2 cell = floor(g);
            float star = step(0.9965, hash21(cell));
            float d = length(fract(g) - 0.5);
            col += star * smoothstep(0.12, 0.0, d) * smoothstep(0.25, 0.7, dir.y) * 0.5;
          }
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    })
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  /* -------------------------------------------------------------------
     Land and seabed
     ------------------------------------------------------------------- */

  const X_HALF = 1100;
  const X_SEGS = small ? 150 : 200;
  const xs = [];
  for (let i = 0; i <= X_SEGS; i++) {
    const u = (i / X_SEGS) * 2 - 1;
    xs.push(X_HALF * (0.32 * u + 0.68 * u * u * u));
  }

  function grid(D0, D1, dSegs) {
    const nx = xs.length, nz = dSegs + 1;
    const pos = new Float32Array(nx * nz * 3);
    let k = 0;
    for (let j = 0; j < nz; j++) {
      const D = mix(D0, D1, j / dSegs);
      for (let i = 0; i < nx; i++) {
        pos[k++] = xs[i];
        pos[k++] = heightAt(xs[i], D);
        pos[k++] = -D;
      }
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    k = 0;
    for (let j = 0; j < nz - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
        idx[k++] = a; idx[k++] = b; idx[k++] = c;
        idx[k++] = b; idx[k++] = d; idx[k++] = c;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    return g;
  }

  const sandMat = litMaterial({ a: "#e7b585", b: "#c98a5e", rock: "#4d4446", ripples: true });
  const land = new THREE.Mesh(grid(-760, 790, small ? 220 : 300), sandMat);
  const bed = new THREE.Mesh(grid(790, 3560, small ? 240 : 330), sandMat);
  scene.add(land, bed);

  /* -------------------------------------------------------------------
     The sea surface
     ------------------------------------------------------------------- */

  const waterUniforms = {
    ...U,
    uDeep: { value: PAL.waterDeep },
    uShallow: { value: PAL.waterShallow },
    uSurfaceLight: { value: PAL.surfaceLight },
  };
  const WAVES = /* glsl */ `
    float waveH(vec2 p, float t) {
      float h = 0.0;
      h += 0.5 * sin(dot(p, vec2(0.06, 0.045)) + t * 0.8);
      h += 0.3 * sin(dot(p, vec2(-0.04, 0.09)) + t * 1.2);
      h += 0.18 * sin(dot(p, vec2(0.12, -0.06)) + t * 1.6);
      return h;
    }
  `;
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(9000, 9000, small ? 160 : 240, small ? 160 : 240).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      side: THREE.DoubleSide,
      transparent: true,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWp;
        ${WAVES}
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          w.y += waveH(w.xz, uTime);
          vWp = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }
      `,
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        uniform vec3 uSurfaceLight;
        varying vec3 vWp;

        vec3 waveNormal(vec2 p, float t, float detail) {
          vec2 g = vec2(0.0);
          g += 0.5 * cos(dot(p, vec2(0.06, 0.045)) + t * 0.8) * vec2(0.06, 0.045);
          g += 0.3 * cos(dot(p, vec2(-0.04, 0.09)) + t * 1.2) * vec2(-0.04, 0.09);
          g += 0.18 * cos(dot(p, vec2(0.12, -0.06)) + t * 1.6) * vec2(0.12, -0.06);
          g += detail * 0.05 * cos(dot(p, vec2(0.55, 0.33)) + t * 2.3) * vec2(0.55, 0.33);
          g += detail * 0.04 * cos(dot(p, vec2(-0.41, 0.69)) + t * 2.9) * vec2(-0.41, 0.69);
          g += detail * 0.03 * cos(dot(p, vec2(0.91, -0.23)) + t * 3.7) * vec2(0.91, -0.23);
          g += detail * 0.02 * cos(dot(p, vec2(-1.3, -0.87)) + t * 4.3) * vec2(-1.3, -0.87);
          return normalize(vec3(-g.x, 1.0, -g.y));
        }

        void main() {
          vec3 toCam = cameraPosition - vWp;
          float dist = length(toCam);
          vec3 V = toCam / dist;
          float detail = 1.0 - smoothstep(60.0, 700.0, dist);
          vec3 n = waveNormal(vWp.xz, uTime, detail);
          float offshore = -vWp.z - shoreAt(vWp.x);
          vec3 col;
          float alpha = 1.0;

          if (gl_FrontFacing) {
            float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
            vec3 R = reflect(-V, n);
            R.y = abs(R.y);
            vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 140.0, offshore));
            body *= 0.75 + 0.25 * max(dot(n, uSunDir), 0.0);
            col = mix(body, skyColor(R), clamp(fres, 0.0, 1.0));
            float sp = max(dot(R, uSunDir), 0.0);
            col += uSunColor * (pow(sp, 280.0) * 2.2 + pow(sp, 24.0) * 0.12);
            // foam where the sea meets the sand
            float swash = offshore + 2.5 * sin(uTime * 0.55 + vWp.x * 0.02);
            float band = 1.0 - smoothstep(0.0, 7.0, abs(swash - 2.0));
            float lace = smoothstep(0.42, 0.75, vnoise(vWp.xz * 0.22 + vec2(uTime * 0.15, 0.0)));
            col = mix(col, vec3(0.97, 0.94, 0.88), band * mix(0.35, 0.85, lace));
            alpha = mix(0.5, 1.0, smoothstep(-2.0, 30.0, offshore));
            alpha = max(alpha, max(band * 0.9, smoothstep(0.08, 0.4, fres)));
          } else {
            // seen from below: a bright, rippling ceiling
            float up = clamp(-V.y, 0.0, 1.0);
            float window = smoothstep(0.55, 0.85, up);
            float ripple = 0.5 + 0.5 * sin(dot(n.xz, vec2(40.0, 30.0)) + uTime);
            col = mix(uWaterFog * 1.4, uSurfaceLight, window * (0.65 + 0.35 * ripple));
            alpha = 1.0;
          }
          gl_FragColor = vec4(atmos(col, vWp), alpha);
          #include <colorspace_fragment>
        }
      `,
    })
  );
  water.frustumCulled = false;
  water.renderOrder = 1; // before the lights and drifting things
  scene.add(water);

  // A copy of the wave height for the camera, to know when it's under.
  const waveAt = (x, z, t) =>
    0.5 * Math.sin(x * 0.06 + z * 0.045 + t * 0.8) +
    0.3 * Math.sin(x * -0.04 + z * 0.09 + t * 1.2) +
    0.18 * Math.sin(x * 0.12 + z * -0.06 + t * 1.6);

  /* -------------------------------------------------------------------
     Drifting things: sand in the air, snow in the sea
     ------------------------------------------------------------------- */

  const DRIFT = small ? 700 : 1400;
  const driftGeo = new THREE.BufferGeometry();
  {
    const rnd = seeded(7);
    const pos = new Float32Array(DRIFT * 3);
    const seed = new Float32Array(DRIFT);
    for (let i = 0; i < DRIFT; i++) {
      pos[i * 3] = rnd();
      pos[i * 3 + 1] = rnd();
      pos[i * 3 + 2] = rnd();
      seed[i] = rnd();
    }
    driftGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    driftGeo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  }
  const driftUniforms = {
    ...U,
    uBox: { value: 110 },
    uScale: { value: 1 },
    uColor: { value: C("#fff0d6") },
    uOpacity: { value: 0.5 },
  };
  const drift = new THREE.Points(
    driftGeo,
    new THREE.ShaderMaterial({
      uniforms: driftUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uUnder;
        uniform float uBox;
        uniform float uScale;
        attribute float aSeed;
        varying float vAlpha;
        void main() {
          vec3 p = position * uBox;
          if (uUnder > 0.5) {
            p += vec3(sin(uTime * 0.2 + aSeed * 6.0) * 2.0, -uTime * 0.7 * (0.5 + aSeed), cos(uTime * 0.15 + aSeed * 4.0) * 2.0);
          } else {
            p += vec3(uTime * (5.0 + aSeed * 4.0), sin(uTime * 0.6 + aSeed * 10.0) * 0.8, uTime * 1.5);
          }
          p = mod(p - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5 + cameraPosition;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = -mv.z;
          gl_PointSize = uScale * (0.6 + aSeed * 1.2) * 60.0 / max(d, 1.0);
          vAlpha = (1.0 - smoothstep(uBox * 0.25, uBox * 0.5, length(p - cameraPosition))) * smoothstep(1.0, 5.0, d);
          vAlpha *= 0.4 + 0.6 * step(0.86, aSeed) + 0.25 * sin(uTime * 2.0 + aSeed * 40.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, r) * vAlpha * uOpacity;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    })
  );
  drift.frustumCulled = false;
  drift.renderOrder = 4;
  scene.add(drift);

  /* -------------------------------------------------------------------
     Light falling into the shallows
     ------------------------------------------------------------------- */

  const shafts = new THREE.Group();
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uOpacity: { value: 0.0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWp;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWp = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vWp;
      void main() {
        float edge = pow(sin(vUv.x * 3.14159), 2.0);
        float fall = pow(vUv.y, 2.2);
        float flicker = 0.65 + 0.35 * sin(uTime * 0.7 + vWp.x * 0.3 + vWp.z * 0.1);
        float fade = 1.0 - fogAmount(vWp);
        float a = edge * fall * flicker * fade * uOpacity;
        gl_FragColor = vec4(vec3(0.62, 0.92, 0.95), a);
      }
    `,
  });
  {
    const rnd = seeded(21);
    const geo = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
    for (let i = 0; i < (small ? 22 : 34); i++) {
      const D = mix(770, 1180, rnd());
      const m = new THREE.Mesh(geo, shaftMat);
      m.position.set(pathX(D) + (rnd() - 0.5) * 160, 0.5, -D);
      m.scale.set(mix(3, 14, rnd()), mix(60, 150, rnd()), 1);
      m.rotation.z = (rnd() - 0.5) * 0.25 + 0.18;
      m.rotation.order = "YXZ";
      shafts.add(m);
    }
  }
  shafts.children.forEach((m) => (m.renderOrder = 3));
  scene.add(shafts);

  /* -------------------------------------------------------------------
     Kelp on the shelf
     ------------------------------------------------------------------- */

  {
    const rnd = seeded(5);
    const strands = small ? 70 : 130;
    const segs = 14;
    const pos = [], base = [], along = [], idx = [];
    let v = 0;
    for (let s = 0; s < strands; s++) {
      const D = mix(850, 1055, rnd());
      const off = mix(10, 130, rnd());
      const x = pathX(D) + (rnd() < 0.5 ? -off : off);
      const y0 = heightAt(x, D);
      const tall = Math.min(mix(14, 42, rnd()), -y0 - 4);
      if (tall < 6) continue;
      const width = mix(0.9, 2.2, rnd());
      const ang = rnd() * Math.PI;
      const cx = Math.cos(ang) * width * 0.5, cz = Math.sin(ang) * width * 0.5;
      for (let k = 0; k <= segs; k++) {
        const t = k / segs;
        const taper = Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) * 0.8 + 0.2;
        for (const side of [-1, 1]) {
          pos.push(x + side * cx * taper, y0 + t * tall, -D + side * cz * taper);
          base.push(x, y0, -D);
          along.push(t);
        }
        if (k < segs) {
          idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        }
        v += 2;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aBase", new THREE.Float32BufferAttribute(base, 3));
    g.setAttribute("aT", new THREE.Float32BufferAttribute(along, 1));
    g.setIndex(idx);
    const kelp = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: U,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          uniform float uTime;
          attribute vec3 aBase;
          attribute float aT;
          varying vec3 vWp;
          varying float vT;
          void main() {
            vec3 p = position;
            float sway = sin(uTime * 0.5 + aBase.x * 0.07 + aBase.z * 0.05 + aT * 2.0);
            p.x += sway * aT * aT * 5.0;
            p.z += cos(uTime * 0.37 + aBase.x * 0.05) * aT * aT * 3.0;
            vT = aT;
            vWp = p;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          ${COMMON}
          varying vec3 vWp;
          varying float vT;
          void main() {
            vec3 col = mix(vec3(0.04, 0.05, 0.02), vec3(0.22, 0.2, 0.07), vT);
            col *= exp(vWp.y * 0.012);
            gl_FragColor = vec4(atmos(col, vWp), 1.0);
            #include <colorspace_fragment>
          }
        `,
      })
    );
    kelp.frustumCulled = false;
    scene.add(kelp);
  }

  /* -------------------------------------------------------------------
     Glow: a soft light that always faces you
     ------------------------------------------------------------------- */

  const glowGeo = new THREE.PlaneGeometry(2, 2);
  function glow(color, scale, strength) {
    const m = new THREE.Mesh(
      glowGeo,
      new THREE.ShaderMaterial({
        uniforms: {
          ...U,
          uColor: { value: C(color) },
          uScale: { value: scale },
          uStrength: { value: strength },
          uPulse: { value: Math.random() * 6.28 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          uniform float uScale;
          varying vec2 vUv;
          varying vec3 vCenter;
          void main() {
            vUv = position.xy;
            vec4 c = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            vCenter = c.xyz;
            vec4 mv = viewMatrix * c;
            mv.xy += position.xy * uScale;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          ${COMMON}
          uniform vec3 uColor;
          uniform float uStrength;
          uniform float uPulse;
          varying vec2 vUv;
          varying vec3 vCenter;
          void main() {
            float r = length(vUv);
            float core = smoothstep(0.16, 0.0, r);
            float halo = exp(-r * 4.5) * smoothstep(1.0, 0.6, r);
            float pulse = 0.85 + 0.15 * sin(uTime * 1.3 + uPulse);
            float fade = uUnder > 0.5
              ? exp(-length(vCenter - cameraPosition) * uWaterDensity * 0.3)
              : 1.0 - fogAmount(vCenter) * 0.7;
            float a = (core * 1.2 + halo * 0.7) * uStrength * pulse * fade;
            gl_FragColor = vec4(uColor, min(a, 1.0));
          }
        `,
      })
    );
    m.frustumCulled = false;
    m.renderOrder = 5;
    return m;
  }

  /* -------------------------------------------------------------------
     Landmarks: one for each thought
     ------------------------------------------------------------------- */

  const ZONES = {
    desert: { from: -110, to: 600 },
    shore: { from: 655, to: 745 },
    ocean: { from: 900, to: 2960 },
  };
  const byPlace = { desert: [], shore: [], ocean: [] };
  let coreThought = null;
  thoughts.forEach((t) => {
    if (t.place === "core" || t.place === "bottom") {
      if (!coreThought) {
        coreThought = t;
        return;
      }
      t.place = "ocean";
    }
    const place = byPlace[t.place] ? t.place : "shore";
    t.place = place;
    byPlace[place].push(t);
  });

  const stoneMat = litMaterial({ a: "#3c3330", b: "#5a4a43", rock: "#3c3330" });
  const cairnMat = litMaterial({ a: "#8b7d73", b: "#5e5550", rock: "#5e5550" });
  const markers = [];
  const rnd = seeded(42);

  function pebble(r) {
    const g = new THREE.IcosahedronGeometry(r, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i);
      const k = 1 + 0.12 * Math.sin(v.x * 7.1 + r) * Math.cos(v.z * 5.3);
      p.setXYZ(i, v.x * k, v.y * 0.55 * k, v.z * k);
    }
    g.computeVertexNormals();
    return g;
  }

  Object.entries(byPlace).forEach(([place, list]) => {
    const zone = ZONES[place];
    list.forEach((t, i) => {
      const D = mix(zone.from, zone.to, (i + 0.5) / list.length);
      const side = (markers.length % 2 === 0 ? -1 : 1);
      const group = new THREE.Group();
      let x, y, top, light, lead;

      if (place === "desert") {
        x = pathX(D) + side * mix(16, 26, rnd());
        y = heightAt(x, D);
        const stone = new THREE.Mesh(new THREE.BoxGeometry(2.2, 12, 1.1), stoneMat);
        stone.position.y = 5.2;
        stone.rotation.set((rnd() - 0.5) * 0.08, rnd() * Math.PI, (rnd() - 0.5) * 0.1);
        group.add(stone);
        light = glow("#ffd49a", 2.4, 0.9);
        light.position.y = 13.6;
        top = 14.5;
        lead = 70;
      } else if (place === "shore") {
        x = pathX(D) + side * mix(12, 20, rnd());
        y = Math.max(heightAt(x, D), -0.6);
        let h = 0;
        const sizes = [2.2, 1.7, 1.3, 0.95, 0.65];
        sizes.forEach((r) => {
          const s = new THREE.Mesh(pebble(r), cairnMat);
          h += r * 0.55;
          s.position.set((rnd() - 0.5) * 0.3, h, (rnd() - 0.5) * 0.3);
          s.rotation.y = rnd() * 6.28;
          h += r * 0.5;
          group.add(s);
        });
        light = glow("#fff0d0", 1.6, 0.75);
        light.position.y = h + 1.6;
        top = h + 2.4;
        lead = 45;
      } else {
        x = pathX(D) + side * mix(9, 16, rnd());
        y = camYAt(D) + mix(-5, 3, rnd());
        light = glow("#8fe3ff", 7, 1.0);
        group.add(glow("#f2fdff", 1.4, 1.0), glow("#4fb8e6", 26, 0.16));
        top = 3.5;
        lead = 42;
      }
      group.add(light);
      group.position.set(x, y, -D);
      scene.add(group);

      markers.push({
        t,
        place,
        group,
        light,
        baseStrength: light.material.uniforms.uStrength.value,
        top,
        y0: y,
        D,
        focusP: progressFor(D - lead),
        hover: 0,
        el: null,
        hit: { x: 0, y: 0, r: 0, visible: false },
      });
    });
  });
  markers.sort((a, b) => a.D - b.D);

  /* -------------------------------------------------------------------
     The bottom: one node that holds it all together. Until a thought
     takes this place (place: core), it rests here dark and unknown.
     ------------------------------------------------------------------- */

  const known = coreThought ? 1 : 0;
  const coreInfo = data.core || {};
  const coreX = pathX(CORE_D);
  const coreY = heightAt(coreX, CORE_D) + 32;
  const core = new THREE.Group();
  core.position.set(coreX, coreY, -CORE_D);
  scene.add(core);

  const pearl = new THREE.Mesh(
    new THREE.SphereGeometry(5, 64, 40),
    new THREE.ShaderMaterial({
      uniforms: { ...U, uKnown: { value: known } },
      vertexShader: litVertex,
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform float uKnown;
        varying vec3 vWp;
        varying vec3 vN;
        void main() {
          vec3 V = normalize(cameraPosition - vWp);
          vec3 n = normalize(vN);
          float rim = pow(1.0 - max(dot(n, V), 0.0), 2.6);
          float bands = 0.5 + 0.5 * sin(vWp.y * 0.9 + uTime * 0.35 + sin(vWp.x * 0.6 + uTime * 0.2) * 2.0);
          vec3 tint = mix(vec3(0.5, 0.84, 0.96), vec3(0.74, 0.68, 1.0), bands);
          float breath = 0.7 + 0.3 * sin(uTime * 0.55);
          vec3 body = mix(vec3(0.006, 0.01, 0.016), vec3(0.55, 0.88, 1.0) * (0.6 + 0.4 * bands), uKnown);
          vec3 col = body + tint * rim * (1.1 + 0.8 * uKnown) * breath;
          float d = length(vWp - cameraPosition);
          col = mix(col, uWaterFog, (1.0 - exp(-d * uWaterDensity)) * 0.45);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    })
  );
  core.add(pearl);

  const ringMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uOpacity: { value: known ? 0.55 : 0.3 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vWp;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWp = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float travel = 0.55 + 0.45 * sin(vUv.x * 6.2832 * 2.0 - uTime * 0.7);
        gl_FragColor = vec4(vec3(0.7, 0.92, 1.0), uOpacity * travel);
      }
    `,
  });
  const rings = [];
  [[10.5, 1.2, 0.3], [14, -0.5, 1.1], [18, 0.4, -0.7]].forEach(([r, a, b]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, 220), ringMat);
    ring.rotation.set(a, b, 0);
    ring.renderOrder = 6;
    core.add(ring);
    rings.push(ring);
  });
  const coreLight = glow("#cfefff", 3, known ? 1.0 : 0.35);
  core.add(coreLight, glow("#6fbde6", 46, known ? 0.2 : 0.1));

  markers.push({
    t: coreThought || {
      id: "",
      numeral: "",
      title: coreInfo.name || "What holds it all together",
      excerpt: coreInfo.line || "Not yet known.",
      date: "",
      url: "",
    },
    place: "core",
    group: core,
    light: coreLight,
    baseStrength: coreLight.material.uniforms.uStrength.value,
    top: 21,
    y0: coreY,
    D: CORE_D,
    focusP: 1,
    hover: 0,
    el: null,
    hit: { x: 0, y: 0, r: 0, visible: false },
  });

  // Threads of light, from the bottom up to every other thought.
  const threadMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uOpacity: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aT;
      attribute float aSeed;
      varying float vT;
      varying float vSeed;
      varying vec3 vWp;
      void main() {
        vT = aT;
        vSeed = aSeed;
        vWp = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uWaterDensity;
      varying float vT;
      varying float vSeed;
      varying vec3 vWp;
      void main() {
        float fadeUp = pow(1.0 - vT, 1.6);
        float pulse = exp(-pow((fract(vT * 2.0 - uTime * 0.06 + vSeed) - 0.5) * 16.0, 2.0));
        float fog = exp(-length(vWp - cameraPosition) * uWaterDensity * 0.35);
        float a = fadeUp * (0.35 + 1.2 * pulse) * fog * uOpacity;
        gl_FragColor = vec4(vec3(0.62, 0.9, 1.0), a);
      }
    `,
  });
  {
    const pos = [], along = [], seeds = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c1 = new THREE.Vector3(), c2 = new THREE.Vector3();
    const point = (t, out) => {
      const u = 1 - t;
      return out.set(
        u * u * u * a.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * b.x,
        u * u * u * a.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * b.y,
        u * u * u * a.z + 3 * u * u * t * c1.z + 3 * u * t * t * c2.z + t * t * t * b.z
      );
    };
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
    markers.forEach((m, k) => {
      if (m.place === "core") return;
      a.copy(core.position);
      b.copy(m.group.position).add(new THREE.Vector3(0, m.top * 0.4, 0));
      c1.copy(a).add(new THREE.Vector3((k % 2 ? 1 : -1) * 30, 260, 0));
      c2.copy(b).add(new THREE.Vector3(0, -180, 60));
      const N = 90;
      for (let i = 0; i < N; i++) {
        const t0 = i / N, t1 = (i + 1) / N;
        point(t0, p0);
        point(t1, p1);
        pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
        along.push(t0, t1);
        seeds.push(k * 0.137, k * 0.137);
      }
    });
    if (pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("aT", new THREE.Float32BufferAttribute(along, 1));
      g.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 1));
      const threads = new THREE.LineSegments(g, threadMat);
      threads.frustumCulled = false;
      threads.renderOrder = 6;
      scene.add(threads);
    }
  }

  // Small living lights in the deep, drifting for no one.
  const wanderers = [];
  {
    const r2 = seeded(9);
    const tints = ["#9fe9ff", "#b7c8ff", "#8ff5dd"];
    for (let i = 0; i < (small ? 44 : 80); i++) {
      const D = mix(1000, CORE_D - 30, r2());
      const g = glow(tints[i % 3], mix(1.2, 3.2, r2()), mix(0.35, 0.7, r2()));
      const reach = D > 2450 ? 45 : 140;
      const x = pathX(D) + (r2() < 0.5 ? -1 : 1) * mix(20, reach, r2());
      const y = Math.max(camYAt(D) + mix(-70, 45, r2()), heightAt(x, D) + 6);
      g.position.set(x, y, -D);
      scene.add(g);
      wanderers.push({ g, x, y, seed: r2() * 100 });
    }
  }

  /* -------------------------------------------------------------------
     Labels (real links), the gauge, and the words along the way
     ------------------------------------------------------------------- */

  const beaconsEl = document.querySelector(".world-beacons");
  const leave = (href) => {
    html.classList.add("world-leaving");
    window.setTimeout(() => { window.location.href = href; }, reduceMotion ? 0 : 650);
  };

  markers.forEach((m) => {
    const a = document.createElement(m.t.url ? "a" : "div");
    a.className = "beacon beacon--" + m.place;
    if (m.t.url) a.href = m.t.url;
    a.innerHTML =
      '<span class="beacon-numeral"></span><span class="beacon-title"></span>' +
      '<span class="beacon-more"><span class="beacon-excerpt"></span><span class="beacon-date"></span></span>';
    a.querySelector(".beacon-numeral").textContent = m.t.numeral ? "No. " + m.t.numeral : "Unknown";
    a.querySelector(".beacon-title").textContent = m.t.title;
    a.querySelector(".beacon-excerpt").textContent = m.t.excerpt;
    a.querySelector(".beacon-date").textContent = m.t.date;
    if (m.t.url) a.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      leave(m.t.url);
    });
    a.addEventListener("focus", () => {
      if (a.matches(":focus-visible")) travelTo(m.focusP, true);
    });
    a.addEventListener("pointerenter", () => (m.hovered = true));
    a.addEventListener("pointerleave", () => (m.hovered = false));
    beaconsEl.appendChild(a);
    m.el = a;
  });

  const track = document.querySelector(".world-track");
  const gaugeFill = document.querySelector(".gauge-fill");
  const gaugeRail = document.querySelector(".gauge-rail");
  const gaugeLabel = document.querySelector(".gauge-label");
  const gaugeValue = document.querySelector(".gauge-value");

  // Where the camera first reaches a given depth (in the gauge's metres).
  function distanceForDepth(metres) {
    for (let D = 760; D < D_MAX; D += 2) if (camYAt(D) * 8 <= -metres) return D;
    return D_MAX;
  }
  const STOPS = {
    desert: progressFor(-120),
    shore: progressFor(640),
    ocean: progressFor(860),
    abyss: progressFor(distanceForDepth(4000)),
    bottom: 1,
  };
  document.querySelectorAll("[data-travel]").forEach((b) => {
    const p = STOPS[b.getAttribute("data-travel")];
    if (p == null) return;
    const li = b.closest("li");
    if (li) li.style.setProperty("--at", p);
    b.addEventListener("click", () => travelTo(p));
  });
  markers.forEach((m) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "gauge-dot gauge-dot--" + m.place;
    dot.style.setProperty("--at", m.focusP);
    dot.setAttribute("aria-label", "Travel to " + (m.place === "core" ? "the bottom" : m.t.title));
    dot.title = m.t.title;
    dot.tabIndex = -1;
    dot.addEventListener("click", () => travelTo(m.focusP));
    gaugeRail.appendChild(dot);
  });
  document.querySelectorAll("[data-rise]").forEach((b) =>
    b.addEventListener("click", () => travelTo(0))
  );

  const captions = [...document.querySelectorAll(".world-caption")].map((el) => {
    const depth = el.getAttribute("data-depth");
    if (depth) {
      const from = distanceForDepth(Number(depth));
      return { el, from, to: from + Number(el.getAttribute("data-span") || 240) };
    }
    const range = (el.getAttribute("data-range") || "0,0").split(",").map(Number);
    return { el, from: range[0], to: range[1] };
  });

  function scrollMax() {
    return Math.max(1, track.offsetTop + track.offsetHeight - window.innerHeight);
  }
  function targetProgress() {
    return clamp(window.scrollY / scrollMax(), 0, 1);
  }
  function travelTo(p, instant) {
    window.scrollTo({ top: p * scrollMax(), behavior: instant || reduceMotion ? "instant" : "smooth" });
  }

  /* -------------------------------------------------------------------
     Pointer: a little look-around, and clicking on landmarks
     ------------------------------------------------------------------- */

  const pointer = { x: 0, y: 0, px: -1, py: -1, inside: false };
  const look = { x: 0, y: 0 };
  window.addEventListener("pointermove", (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    pointer.px = e.clientX;
    pointer.py = e.clientY;
    pointer.inside = e.pointerType === "mouse";
  });
  document.addEventListener("pointerleave", () => {
    pointer.inside = false;
    pointer.x = pointer.y = 0;
  });

  let picked = null;
  canvas.addEventListener("click", (e) => {
    const m = pick(e.clientX, e.clientY);
    if (m && m.t.url) leave(m.t.url);
  });

  function pick(px, py) {
    let best = null, bestD = Infinity;
    for (const m of markers) {
      if (!m.hit.visible) continue;
      const d = Math.hypot(px - m.hit.x, py - m.hit.y);
      if (d < m.hit.r && d < bestD) {
        best = m;
        bestD = d;
      }
    }
    return best;
  }

  /* -------------------------------------------------------------------
     Size
     ------------------------------------------------------------------- */

  let W = 0, H = 0;
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    if (w === W && Math.abs(h - H) < 2) return;
    W = w;
    H = h;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = W / H < 0.8 ? 66 : 52;
    camera.updateProjectionMatrix();
    driftUniforms.uScale.value = (H / 900) * pixelRatio;
  }
  window.addEventListener("resize", resize);
  resize();

  /* -------------------------------------------------------------------
     Arriving: start where the reader left off, or at a named thought
     ------------------------------------------------------------------- */

  if ("scrollRestoration" in history) history.scrollRestoration = "auto";
  html.style.scrollBehavior = "auto";
  const wanted = decodeURIComponent((location.hash || "").slice(1));
  const arrival = wanted ? markers.find((m) => m.t.id === wanted) : null;
  if (arrival) {
    window.scrollTo({ top: arrival.focusP * scrollMax(), behavior: "instant" });
    history.replaceState(null, "", location.pathname + location.search);
  }

  let progress = targetProgress();
  window.addEventListener("pageshow", () => {
    html.classList.remove("world-leaving");
    progress = targetProgress();
  });

  /* -------------------------------------------------------------------
     Each frame
     ------------------------------------------------------------------- */

  const camPos = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const waterColor = new THREE.Color();
  const sunBase = PAL.sun.clone();
  let wasUnder = false;
  let last = performance.now();
  let clock = 0;
  let slowFrames = 0, frames = 0;
  let running = true;
  let firstFrame = true;

  document.addEventListener("visibilitychange", () => {
    running = !document.hidden;
    if (running) {
      last = performance.now();
      requestAnimationFrame(frame);
    }
  });

  function waterFogAt(depth, out) {
    let i = 0;
    while (i < WATER_STOPS.length - 2 && depth > WATER_STOPS[i + 1][0]) i++;
    const [d0, c0] = WATER_STOPS[i], [d1, c1] = WATER_STOPS[i + 1];
    return out.copy(c0).lerp(c1, ss(d0, d1, depth));
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    clock += dt * (reduceMotion ? 0.4 : 1);
    U.uTime.value = clock;

    // Watch the frame rate; lower the resolution if the device struggles.
    frames++;
    if (dt > 0.034) slowFrames++;
    if (frames === 120) {
      if (slowFrames > 60 && pixelRatio > 1) {
        pixelRatio = 1;
        renderer.setPixelRatio(1);
        W = 0;
        resize();
      }
      frames = 0;
      slowFrames = 0;
    }

    // Ease towards the scroll position.
    const target = targetProgress();
    progress = reduceMotion ? target : progress + (target - progress) * (1 - Math.exp(-dt * 3.2));
    if (Math.abs(target - progress) < 1e-5) progress = target;

    const D = distanceAt(progress);
    camPos.set(pathX(D), camYAt(D), -D);

    // Breathing, and a glance towards the pointer.
    const lookTarget = pointer.inside && !reduceMotion ? pointer : { x: 0, y: 0 };
    look.x += (lookTarget.x - look.x) * (1 - Math.exp(-dt * 2.5));
    look.y += (lookTarget.y - look.y) * (1 - Math.exp(-dt * 2.5));
    if (!reduceMotion) camPos.y += Math.sin(clock * 0.5) * 0.35;

    const ahead = D + 70;
    lookAt.set(pathX(ahead), mix(camPos.y, camYAt(ahead), 0.75), -ahead);
    // At the very end, look down at what lies on the bottom.
    lookAt.lerp(core.position, ss(2900, 3115, D));
    // At the very start, look out over the dunes to the sea.
    const introLook = 1 - ss(-290, -120, D);
    lookAt.y = mix(lookAt.y, camPos.y - 16, introLook);

    // The camera can't sit inside a wave or a dune.
    const surface = waveAt(camPos.x, camPos.z, clock);
    const ground = heightAt(camPos.x, D) + 2.5;
    if (camPos.y < ground) camPos.y = ground;
    if (Math.abs(camPos.y - surface) < 0.6) camPos.y = surface + (camPos.y > surface ? 0.6 : -0.6);

    camera.position.copy(camPos);
    camera.lookAt(lookAt);
    camera.rotateY(-look.x * 0.12);
    camera.rotateX(-look.y * 0.07);

    // Above or below the water.
    const under = camPos.y < surface;
    U.uUnder.value = under ? 1 : 0;
    if (under !== wasUnder) {
      html.classList.toggle("world-under", under);
      if (!reduceMotion && !firstFrame) {
        html.classList.remove("world-splash");
        void html.offsetWidth;
        html.classList.add("world-splash");
      }
      wasUnder = under;
    }
    const depth = Math.max(0, -camPos.y);
    waterFogAt(depth, waterColor);
    U.uWaterFog.value.copy(waterColor);
    U.uWaterDensity.value = mix(mix(0.014, 0.017, ss(0, 300, depth)), 0.012, ss(900, 1300, depth));
    U.uLamp.value = ss(120, 420, depth);
    renderer.setClearColor(under ? waterColor : PAL.horizon);
    U.uSunColor.value.copy(sunBase).multiplyScalar(under ? 1.0 : 1.0);

    sky.position.copy(camPos);
    water.position.set(Math.round(camPos.x / 40) * 40, 0, Math.round(camPos.z / 40) * 40);
    water.visible = camPos.y > -260;

    // Light shafts, only just below the surface.
    shafts.visible = under && depth < 220;
    if (shafts.visible) {
      shaftMat.uniforms.uOpacity.value = 0.16 * (1 - ss(20, 200, depth));
      for (const s of shafts.children) s.rotation.y = Math.atan2(camPos.x - s.position.x, camPos.z - s.position.z);
    }

    // Sand in the air; snow and sparks in the sea.
    if (under) {
      const deep = ss(150, 450, depth);
      driftUniforms.uColor.value.setRGB(mix(0.75, 0.45, deep), mix(0.88, 0.95, deep), mix(0.9, 1.0, deep));
      driftUniforms.uOpacity.value = mix(0.55, 0.95, deep);
    } else {
      driftUniforms.uColor.value.set("#ffe7c4");
      driftUniforms.uOpacity.value = 0.35;
    }

    // Labels follow their landmarks.
    const hoverPick = pointer.inside ? pick(pointer.px, pointer.py) : null;
    if (hoverPick !== picked) {
      picked = hoverPick;
      canvas.style.cursor = picked && picked.t.url ? "pointer" : "";
    }
    threadMat.uniforms.uOpacity.value = under ? ss(2250, 2950, D) * (known ? 0.9 : 0.6) : 0;
    if (!reduceMotion && D > 2600) {
      rings.forEach((r, i) => {
        r.rotation.x += dt * 0.05 * (i + 1);
        r.rotation.y += dt * 0.03 * (i % 2 ? -1 : 1);
      });
    }
    if (!reduceMotion && under) {
      for (const w of wanderers) {
        w.g.position.y = w.y + Math.sin(clock * 0.3 + w.seed) * 3;
        w.g.position.x = w.x + Math.cos(clock * 0.2 + w.seed) * 4;
      }
    }
    // Only one landmark at a time opens up: the one you point at, or the nearest.
    let focus = null;
    for (const m of markers) {
      const active = m.hovered || picked === m || document.activeElement === m.el;
      if (active) { focus = m; break; }
      if (m.lastVis > 0.3 && m.lastDist < (m.place === "core" ? 170 : 90) && (!focus || m.lastDist < focus.lastDist)) focus = m;
    }
    for (const m of markers) {
      if (m.place === "ocean" && !reduceMotion) {
        m.group.position.y = m.y0 + Math.sin(clock * 0.6 + m.D) * 1.2;
      }
      tmp.set(m.group.position.x, m.group.position.y + m.top, m.group.position.z);
      const dist = camPos.distanceTo(tmp);
      tmp.project(camera);
      const inFront = tmp.z < 1 && tmp.z > -1;
      const sx = (tmp.x * 0.5 + 0.5) * W;
      const sy = (-tmp.y * 0.5 + 0.5) * H;
      const far = m.place === "core" ? 260 : m.place === "ocean" ? 190 : m.place === "shore" ? 230 : 300;
      let vis = inFront ? ss(far, far * 0.55, dist) * ss(6, 18, dist) * ss(0.02, 0.045, progress) : 0;
      const sea = m.place === "ocean" || m.place === "core";
      if (!sea && under) vis = 0;
      if (sea && !under) vis = 0;
      const active = m.hovered || picked === m || document.activeElement === m.el;
      const near = focus === m;
      if (focus && !near) vis *= 0.55;
      m.lastVis = vis;
      m.lastDist = dist;
      m.hover += ((active ? 1 : 0) - m.hover) * (1 - Math.exp(-dt * 6));
      m.light.material.uniforms.uStrength.value = m.baseStrength * (1 + m.hover * 0.9);

      m.hit.visible = vis > 0.25;
      m.hit.x = sx;
      m.hit.y = sy;
      m.hit.r = clamp(1400 / Math.max(dist, 1), 24, 90);

      const el = m.el;
      if (frames % 20 === 0 || !m.half) m.half = el.offsetWidth / 2;
      const lx = clamp(sx, m.half + 8, Math.max(m.half + 8, W - m.half - (W < 640 ? 44 : 8)));
      el.style.opacity = vis.toFixed(3);
      el.style.transform = `translate3d(${lx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      el.classList.toggle("is-near", near && vis > 0.25);
      el.classList.toggle("is-active", active);
      el.style.pointerEvents = vis > 0.25 ? "auto" : "none";
      el.style.zIndex = String(1000 - Math.round(dist));
    }

    // The gauge and the words along the way.
    gaugeFill.style.transform = `scaleY(${progress.toFixed(4)})`;
    gaugeRail.style.setProperty("--p", progress.toFixed(4));
    const metres = camPos.y >= 0 ? Math.round(camPos.y) : Math.round(camPos.y * 8);
    gaugeLabel.textContent = metres >= 0 ? "Altitude" : "Depth";
    gaugeValue.textContent = (metres >= 0 ? "+" : "−") + Math.abs(metres).toLocaleString("en") + " m";

    for (const c of captions) {
      const v = ss(c.from, c.from + 70, D) * (1 - ss(c.to - 70, c.to, D));
      c.el.style.opacity = v.toFixed(3);
      c.el.style.visibility = v > 0.001 ? "visible" : "hidden";
    }
    html.classList.toggle("world-at-start", progress < 0.025);
    html.classList.toggle("world-at-end", progress > 0.985);
    html.style.setProperty("--intro", (1 - ss(0.0, 0.03, progress)).toFixed(3));

    renderer.render(scene, camera);

    if (firstFrame) {
      firstFrame = false;
      html.classList.add("world-ready");
      html.classList.remove("world-failed");
    }
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
