/* =====================================================================
   The world: a night on the dunes, between the sky and the sea.

   The page opens in the middle of its scroll. Scrolling up, you rise into
   the night sky; scrolling down, you walk to the shore and sink into the
   sea, all the way to the treasure at the bottom.
   Every thought has a place on the way. Its front matter decides where:
     place: sky      a star to reach for (desert means the same)
     place: shore    a cairn of stones on the beach (the default)
     place: ocean    a light drifting in the deep
     place: core     the very bottom, in place of the treasure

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

  // The scroll runs from the top of the sky (0), down through the dunes
  // where the page opens (P_SHORE), to the bottom of the sea (1).
  const P_SHORE = 0.24;
  const SKY_TOP = 520; // how high the sky goes, above the dunes
  const START_D = 560; // where you stand at first: on the dunes, facing the sea

  // How far forward you are at each point of the scroll, on the way down.
  const KEYS = [
    [P_SHORE, START_D],
    [P_SHORE + 0.085, 760],
    [P_SHORE + 0.125, 880],
    [0.965, 3060],
    [1.0, 3115],
  ];
  const D_MIN = 400, D_MAX = 3320, D_STEP = 2;
  const P_STEPS = 2000;

  const rawD = new Float32Array(P_STEPS + 1);
  for (let i = 0; i <= P_STEPS; i++) {
    const p = Math.max(i / P_STEPS, P_SHORE);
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
    let y = followS[i] + 10;
    y = mix(y, 3.2, ss(620, 742, D));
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

  // The way up. u runs from 0 at the dunes to 1 at the top of the sky.
  const skyU = (p) => clamp((P_SHORE - p) / P_SHORE, 0, 1);
  const skyHeight = (u) => SKY_TOP * u * u * (3 - 2 * u);
  const skyDrift = (u) => 120 * ss(0, 1, u); // you drift out over the sea as you rise
  const skyPitch = (u) => 0.62 * ss(0.04, 0.75, u); // and look further up
  function uForHeight(h) {
    let lo = 0, hi = 1;
    for (let k = 0; k < 30; k++) {
      const mid = (lo + hi) / 2;
      if (skyHeight(mid) < h) lo = mid;
      else hi = mid;
    }
    return lo;
  }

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
     Renderer and camera

     The world is drawn like a print: a few flat inks per place, light in
     hard bands, distance as stacked layers of paper, and a fine grain
     over everything. It is also kept light, so it runs on phones: no
     antialiasing (the grain hides the edges), a modest resolution that
     drops further if a device struggles, and simple shaders.
     ------------------------------------------------------------------- */

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  const MAX_RATIO = Math.min(window.devicePixelRatio || 1, 1.5);
  let pixelRatio = MAX_RATIO;
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.5, 9000);

  /* -------------------------------------------------------------------
     The inks
     ------------------------------------------------------------------- */

  const C = (hex) => new THREE.Color(hex);
  const INK = {
    // the night sky, from the horizon up
    skyLow: C("#4a4a78"),
    skyMid: C("#30386a"),
    skyHigh: C("#222a57"),
    skyTop: C("#161c41"),
    haze: C("#353d6c"),
    milk: C("#3d4680"),
    star: C("#f4ead8"),
    moon: C("#f3e4c4"),
    moonShade: C("#d9c6a4"),
    moonRing: C("#414b80"),
    // moonlit sand: shadow, middle, light
    sandA: C("#2e2944"),
    sandB: C("#5a4d6a"),
    sandC: C("#a3909a"),
    // sea floor: shadow, middle, light
    bedA: C("#1f3550"),
    bedB: C("#355f72"),
    bedC: C("#5f948f"),
    // the sea at night, seen from above
    seaNear: C("#1b2b4b"),
    seaMid: C("#25395f"),
    seaFar: C("#384a78"),
    seaLine: C("#5b6d9b"),
    glint: C("#f3e4c4"),
    foam: C("#c9c6cf"),
    surface: C("#6fa7a6"),
    cream: C("#f4ead8"),
    gold: C("#ecc77f"),
  };
  // The colour of the water around you, by depth (in world units).
  const WATER_STOPS = [
    [0, C("#235a6a")],
    [35, C("#1c4a63")],
    [140, C("#183a5b")],
    [320, C("#162a4d")],
    [520, C("#131e3d")],
    [900, C("#0e1530")],
    [1400, C("#0a0f24")],
  ];

  // The moon hangs low over the sea, a little to the left.
  const moonDir = new THREE.Vector3(-0.3, 0.17, -0.94).normalize();

  const U = {
    uTime: { value: 0 },
    uUnder: { value: 0 },
    uHigh: { value: 0 },
    uSunDir: { value: moonDir },
    uSkyLow: { value: INK.skyLow },
    uSkyMid: { value: INK.skyMid },
    uSkyHigh: { value: INK.skyHigh },
    uSkyTop: { value: INK.skyTop },
    uHaze: { value: INK.haze },
    uMilk: { value: INK.milk },
    uStar: { value: INK.star },
    uMoon: { value: INK.moon },
    uMoonShade: { value: INK.moonShade },
    uMoonRing: { value: INK.moonRing },
    uAirFar: { value: 900 },
    uWaterFog: { value: WATER_STOPS[0][1].clone() },
    uWaterDensity: { value: 0.012 },
    uLamp: { value: 0 },
    uShore: { value: SHORE },
  };

  /* -------------------------------------------------------------------
     Shared shader pieces
     ------------------------------------------------------------------- */

  const COMMON = /* glsl */ `
    uniform float uTime;
    uniform float uUnder;
    uniform float uHigh;
    uniform vec3 uSunDir;
    uniform vec3 uSkyLow;
    uniform vec3 uSkyMid;
    uniform vec3 uSkyHigh;
    uniform vec3 uSkyTop;
    uniform vec3 uHaze;
    uniform float uAirFar;
    uniform vec3 uWaterFog;
    uniform float uWaterDensity;
    uniform float uShore;

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    // Paper: a fixed grain on the page, and a ragged edge where inks meet.
    float grain() { return hash21(floor(gl_FragCoord.xy)); }
    float poster(float x, float n) {
      return clamp(floor(x * n + 0.5 + (grain() - 0.5) * 0.2) / n, 0.0, 1.0);
    }
    vec3 paper(vec3 col) { return col * (0.97 + 0.05 * grain()); }

    float shoreAt(float x) {
      return uShore + 18.0 * sin(x * 0.011) + 9.0 * sin(x * 0.027 + 1.3);
    }
    vec3 skyBands(vec3 dir) {
      float t = poster(pow(clamp(dir.y, 0.0, 1.0), 0.55), 4.0);
      vec3 col = t < 0.125 ? uSkyLow : t < 0.375 ? uSkyMid : t < 0.625 ? uSkyHigh : uSkyTop;
      return dir.y < 0.0 ? uHaze : col;
    }
    vec3 waterTint(vec3 dir) {
      float t = poster(smoothstep(-0.8, 0.9, dir.y), 3.0);
      return uWaterFog * mix(0.72, 1.5, t);
    }
    float fogAmount(vec3 wp) {
      float dist = length(wp - cameraPosition);
      if (uUnder > 0.5) return 1.0 - exp(-dist * uWaterDensity);
      return 1.0 - exp(-pow(dist / uAirFar, 1.4));
    }
    // Distance comes in layers, like sheets of paper one behind another.
    vec3 atmos(vec3 col, vec3 wp) {
      vec3 d = wp - cameraPosition;
      float dist = length(d);
      float f = poster(fogAmount(wp), 4.0);
      if (uUnder > 0.5) return mix(col, waterTint(d / max(dist, 0.0001)), f);
      return mix(col, uHaze, f);
    }
    vec3 tone3(float t, vec3 a, vec3 b, vec3 c) {
      return t < 0.25 ? a : (t < 0.75 ? b : c);
    }
  `;

  const OUT = /* glsl */ `#include <colorspace_fragment>`;

  /* -------------------------------------------------------------------
     Land, stones and sea floor: three flat inks, picked by the light
     ------------------------------------------------------------------- */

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
    uniform vec3 uA;
    uniform vec3 uB;
    uniform vec3 uC;
    uniform vec3 uBedA;
    uniform vec3 uBedB;
    uniform vec3 uBedC;
    uniform float uLines;
    uniform float uLamp;
    varying vec3 vWp;
    varying vec3 vN;

    void main() {
      vec3 n = normalize(vN);
      float dist = length(vWp - cameraPosition);
      float depth = -vWp.y;
      vec3 col;

      if (depth <= 0.0) {
        float light = clamp(dot(n, uSunDir) * 1.25 + 0.2, 0.0, 1.0);
        col = tone3(poster(light, 2.0), uA, uB, uC);
        // engraved wind lines in the sand, close up
        if (uLines > 0.5) {
          float w = vWp.z * 0.9 + sin(vWp.x * 0.05) * 3.0 + vWp.x * 0.15;
          float line = step(0.86, sin(w)) * step(0.55, n.y);
          float near = step(grain() * 0.5 + 0.35, 1.0 - dist / 160.0);
          col *= 1.0 - 0.13 * line * near;
        }
        // wet sand at the water's edge
        if (vWp.y < 1.2) col *= 0.82;
      } else {
        vec3 L = normalize(vec3(-0.3, 1.0, -0.25));
        float light = clamp(dot(n, L) * 1.1 + 0.05, 0.0, 1.0);
        col = tone3(poster(light, 2.0), uBedA, uBedB, uBedC);
        // deeper is darker, in steps
        col *= mix(0.3, 1.0, poster(exp(-depth * 0.003), 4.0));
        // the lamp you carry, as rings of light on the floor
        float lamp = uLamp * exp(-dist * 0.013);
        col = mix(col, uBedC * 1.1, poster(lamp, 3.0) * 0.75);
      }

      gl_FragColor = vec4(paper(atmos(col, vWp)), 1.0);
      ${OUT}
    }
  `;

  function litMaterial(a, b, c, lines) {
    return new THREE.ShaderMaterial({
      uniforms: {
        ...U,
        uA: { value: C(a) },
        uB: { value: C(b) },
        uC: { value: C(c) },
        uBedA: { value: INK.bedA },
        uBedB: { value: INK.bedB },
        uBedC: { value: INK.bedC },
        uLines: { value: lines ? 1 : 0 },
      },
      vertexShader: litVertex,
      fragmentShader: litFragment,
    });
  }

  /* -------------------------------------------------------------------
     Sky
     ------------------------------------------------------------------- */

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(7000, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: U,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform vec3 uMilk;
        uniform vec3 uStar;
        uniform vec3 uMoon;
        uniform vec3 uMoonShade;
        uniform vec3 uMoonRing;
        varying vec3 vDir;

        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
                     mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
        }

        // One layer of stars: a grid over the sky with at most one star per cell.
        float stars(vec3 dir, float k, float seed, float density, float size, out float bright) {
          float el = asin(clamp(dir.y, -1.0, 1.0));
          float az = atan(dir.z, dir.x);
          vec2 g = vec2(az * cos(el), el) * k;
          vec2 cell = floor(g);
          vec2 f = fract(g) - 0.5;
          float h = hash21(cell + seed);
          vec2 off = (vec2(hash21(cell + seed + 3.1), hash21(cell + seed + 7.7)) - 0.5) * 0.6;
          float r = size * mix(0.6, 1.4, hash21(cell + seed + 1.3));
          bright = hash21(cell + seed + 5.9);
          vec2 d = f - off;
          float dotted = step(length(d), r);
          // the brightest ones get a small printed cross
          float plus = step(0.8, bright) * (step(abs(d.x), r * 0.22) * step(abs(d.y), r * 2.6) + step(abs(d.y), r * 0.22) * step(abs(d.x), r * 2.6));
          return step(h, density) * max(dotted, plus);
        }

        void main() {
          vec3 dir = normalize(vDir);
          if (uUnder > 0.5) {
            gl_FragColor = vec4(paper(waterTint(dir)), 1.0);
            ${OUT}
            return;
          }
          vec3 col = skyBands(dir);
          float up = clamp(dir.y, 0.0, 1.0);
          if (dir.y < 0.0) {
            // below the horizon, past the edge of the sea: only haze
            gl_FragColor = vec4(paper(uHaze), 1.0);
            ${OUT}
            return;
          }

          // the Milky Way, a pale band printed across the sky
          vec3 bandN = normalize(vec3(0.62, 0.42, 0.66));
          float across = dot(dir, bandN);
          float cloud = vnoise(dir.xz * 6.0 + dir.y * 4.0) * 0.6 + vnoise(dir.zy * 17.0 + 3.0) * 0.4;
          float band = exp(-across * across / 0.02) * (0.45 + 0.75 * cloud);
          band *= smoothstep(0.03, 0.3, up) * mix(0.7, 1.05, uHigh);
          col = mix(col, uMilk, step(0.55 + (grain() - 0.5) * 0.3, band));

          // the moon, and the rings of light around it
          float m = dot(dir, uSunDir);
          if (m > 0.975) col = mix(col, uMoonRing, 0.45);
          if (m > 0.9935) col = uMoonRing;
          float disc = step(0.99925, m);

          // stars: many small ones, a few bright ones; more as you rise
          float twinkle = 0.0;
          float b1, b2;
          float show = smoothstep(0.02, 0.12, up) * (1.0 - disc) * step(m, 0.9935);
          float s1 = stars(dir, 95.0, 0.0, mix(0.16, 0.42, uHigh) + band * 0.4, 0.09, b1);
          float s2 = stars(dir, 28.0, 31.0, mix(0.12, 0.3, uHigh), 0.07, b2);
          float blink = step(0.25, sin(uTime * (1.0 + b2 * 2.0) + b2 * 40.0) + 1.0);
          col = mix(col, uStar, s1 * show * mix(0.55, 1.0, b1));
          col = mix(col, uStar, s2 * show * mix(0.75, 1.0, blink));

          if (disc > 0.5) {
            vec3 rgt = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)));
            vec3 upv = cross(rgt, uSunDir);
            vec2 q = vec2(dot(dir - uSunDir, rgt), dot(dir - uSunDir, upv)) / 0.0387;
            float shade = step(length(q - vec2(-0.25, 0.22)), 0.34) + step(length(q - vec2(0.33, -0.2)), 0.22) + step(length(q - vec2(0.12, 0.52)), 0.13);
            col = mix(uMoon, uMoonShade, clamp(shade, 0.0, 1.0));
          }
          gl_FragColor = vec4(paper(col), 1.0);
          ${OUT}
        }
      `,
    })
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  /* -------------------------------------------------------------------
     Land and sea floor
     ------------------------------------------------------------------- */

  const X_HALF = 1100;
  const X_SEGS = small ? 100 : 140;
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

  const sandMat = litMaterial("#2e2944", "#5a4d6a", "#a3909a", true);
  const land = new THREE.Mesh(grid(150, 790, small ? 130 : 170), sandMat);
  const bed = new THREE.Mesh(grid(790, 3560, small ? 190 : 260), sandMat);
  scene.add(land, bed);

  /* -------------------------------------------------------------------
     The sea surface: flat ink and printed strokes for waves
     ------------------------------------------------------------------- */

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(9000, 9000, 1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: {
        ...U,
        uSeaNear: { value: INK.seaNear },
        uSeaMid: { value: INK.seaMid },
        uSeaFar: { value: INK.seaFar },
        uSeaLine: { value: INK.seaLine },
        uGlint: { value: INK.glint },
        uFoam: { value: INK.foam },
        uSurface: { value: INK.surface },
      },
      side: THREE.DoubleSide,
      transparent: true,
      vertexShader: /* glsl */ `
        varying vec3 vWp;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWp = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }
      `,
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform vec3 uSeaNear;
        uniform vec3 uSeaMid;
        uniform vec3 uSeaFar;
        uniform vec3 uSeaLine;
        uniform vec3 uGlint;
        uniform vec3 uFoam;
        uniform vec3 uSurface;
        varying vec3 vWp;

        void main() {
          vec3 toP = vWp - cameraPosition;
          float dist = length(toP);
          float offshore = -vWp.z - shoreAt(vWp.x);

          // strokes for waves, drawn in rows that drift
          float row = (vWp.z + 1.8 * sin(vWp.x * 0.035 + uTime * 0.5)) / 6.5 + uTime * 0.04;
          float stroke = step(0.86, fract(row));
          float dash = step(0.55, fract(vWp.x * (0.03 + 0.02 * hash21(vec2(floor(row), 3.0))) + floor(row) * 0.618));
          float strokes = stroke * dash * step(dist, 260.0 + 120.0 * grain());

          vec3 col;
          float alpha = 1.0;
          if (gl_FrontFacing) {
            float t = poster(smoothstep(30.0, 1100.0, dist), 2.0);
            col = tone3(t, uSeaNear, uSeaMid, uSeaFar);
            col = mix(col, uSeaLine, strokes * 0.85);
            // the sun's path on the water, as bright dashes
            // (where the moon's reflection would be on rippled water)
            vec3 bounce = normalize(vec3(toP.x, -toP.y, toP.z));
            float spec = dot(bounce, uSunDir);
            float path = step(0.988, spec + 0.012 * (hash21(floor(vWp.xz / 6.0)) - 0.5)) * smoothstep(60.0, 140.0, dist);
            float glints = step(0.55, fract(row * 1.0)) * step(0.3, fract(vWp.x * 0.08 + floor(row) * 0.37));
            col = mix(col, uGlint, path * glints);
            // foam where the sea meets the sand
            float swash = offshore + 2.2 * sin(uTime * 0.6 + vWp.x * 0.03);
            float foam = step(abs(swash - 1.5), 3.2) + step(abs(swash - 11.0), 0.9) * step(0.4, fract(vWp.x * 0.04));
            col = mix(col, uFoam, clamp(foam, 0.0, 1.0));
            alpha = offshore < 14.0 ? 0.72 : 1.0;
            alpha = max(alpha, clamp(foam, 0.0, 1.0));
            col = atmos(col, vWp);
          } else {
            // seen from below: a bright ceiling with rippling strokes
            col = mix(uSurface, uSurface * 1.12, strokes);
            col = atmos(col, vWp);
          }
          gl_FragColor = vec4(paper(col), alpha);
          ${OUT}
        }
      `,
    })
  );
  water.frustumCulled = false;
  water.renderOrder = 1; // before the lights and drifting things
  scene.add(water);

  /* -------------------------------------------------------------------
     Drifting things: grains of sand in the air, snow in the sea
     ------------------------------------------------------------------- */

  const DRIFT = small ? 320 : 600;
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
    uColor: { value: C("#6e3a2e") },
    uOpacity: { value: 0.35 },
  };
  const drift = new THREE.Points(
    driftGeo,
    new THREE.ShaderMaterial({
      uniforms: driftUniforms,
      transparent: true,
      depthWrite: false,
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
          gl_PointSize = uScale * (0.8 + aSeed * 1.4) * 55.0 / max(d, 1.0);
          vAlpha = step(length(p - cameraPosition), uBox * 0.45) * step(4.0, d);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          if (length(gl_PointCoord - 0.5) > 0.5) discard;
          gl_FragColor = vec4(uColor, vAlpha * uOpacity);
          #include <colorspace_fragment>
        }
      `,
    })
  );
  drift.frustumCulled = false;
  drift.renderOrder = 4;
  scene.add(drift);

  /* -------------------------------------------------------------------
     Light falling into the shallows: pale printed stripes
     ------------------------------------------------------------------- */

  const shafts = new THREE.Group();
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uOpacity: { value: 0 }, uColor: { value: INK.cream } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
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
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vWp;
      void main() {
        float a = poster(vUv.y, 3.0) * step(0.15, vUv.x) * step(vUv.x, 0.85);
        a *= 1.0 - poster(fogAmount(vWp), 3.0);
        gl_FragColor = vec4(uColor, a * uOpacity);
        ${OUT}
      }
    `,
  });
  {
    const rnd = seeded(21);
    const geo = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
    for (let i = 0; i < (small ? 14 : 22); i++) {
      const D = mix(770, 1180, rnd());
      const m = new THREE.Mesh(geo, shaftMat);
      m.position.set(pathX(D) + (rnd() - 0.5) * 160, 0.5, -D);
      m.scale.set(mix(3, 14, rnd()), mix(60, 150, rnd()), 1);
      m.rotation.order = "YXZ";
      m.rotation.z = (rnd() - 0.5) * 0.25 + 0.18;
      m.renderOrder = 3;
      shafts.add(m);
    }
  }
  scene.add(shafts);

  /* -------------------------------------------------------------------
     Kelp on the shelf: dark cut-out ribbons
     ------------------------------------------------------------------- */

  {
    const rnd = seeded(5);
    const strands = small ? 50 : 90;
    const segs = 10;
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
        if (k < segs) idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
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
            vec3 col = vT > 0.55 ? vec3(0.07, 0.16, 0.16) : vec3(0.03, 0.08, 0.1);
            gl_FragColor = vec4(paper(atmos(col, vWp)), 1.0);
            ${OUT}
          }
        `,
      })
    );
    kelp.frustumCulled = false;
    scene.add(kelp);
  }

  /* -------------------------------------------------------------------
     Dots of light: a solid centre, a thin ring, a pale halo
     ------------------------------------------------------------------- */

  const dotGeo = new THREE.PlaneGeometry(2, 2);
  function dot(color, scale, opts = {}) {
    const m = new THREE.Mesh(
      dotGeo,
      new THREE.ShaderMaterial({
        uniforms: {
          ...U,
          uColor: { value: C(color) },
          uHalo: { value: C(opts.halo || color) },
          uScale: { value: scale },
          uRing: { value: opts.ring ? 1 : 0 },
          uHaloAlpha: { value: opts.haloAlpha ?? 0.18 },
          uStrength: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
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
          uniform vec3 uHalo;
          uniform float uRing;
          uniform float uHaloAlpha;
          uniform float uStrength;
          varying vec2 vUv;
          varying vec3 vCenter;
          void main() {
            float r = length(vUv);
            if (r > 1.0) discard;
            float core = step(r, 0.2 + 0.04 * uStrength);
            float ring = uRing * step(abs(r - 0.58), 0.025);
            float fade = 1.0 - poster(fogAmount(vCenter), 3.0) * (uUnder > 0.5 ? 0.45 : 0.8);
            vec3 col = core + ring > 0.0 ? uColor : uHalo;
            float a = max(max(core, ring * 0.9), uHaloAlpha * uStrength * step(r, 0.95));
            gl_FragColor = vec4(col, a * fade);
            ${OUT}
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

  // Where the camera is, and where it looks, at any point of the scroll.
  const CORE_POS = new THREE.Vector3(pathX(CORE_D), heightAt(pathX(CORE_D), CORE_D) + 32, -CORE_D);
  function cameraAt(p, pos, look) {
    const D = distanceAt(p);
    pos.set(pathX(D), camYAt(D), -D);
    const ahead = D + 70;
    look.set(pathX(ahead), mix(pos.y, camYAt(ahead), 0.75), -ahead);
    // At the very end, look down at what lies on the bottom.
    look.lerp(CORE_POS, ss(2900, 3115, D));
    const u = skyU(p);
    if (u > 0) {
      // On the way up: rise, drift out over the sea, and tip your head back.
      const basePitch = Math.atan2(look.y - pos.y, 70);
      const Ds = D + skyDrift(u);
      pos.set(pathX(Ds), pos.y + skyHeight(u), -Ds);
      const pitch = mix(basePitch, skyPitch(1), ss(0, 0.75, u));
      look.set(pathX(Ds + 70), pos.y + Math.tan(pitch) * 70, -(Ds + 70));
    }
  }

  const ZONES = {
    shore: { from: 655, to: 745 },
    ocean: { from: 900, to: 2960 },
  };
  const byPlace = { sky: [], shore: [], ocean: [] };
  let coreThought = null;
  thoughts.forEach((t) => {
    if (t.place === "desert" || t.place === "star" || t.place === "stars") t.place = "sky";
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

  const cairnMat = litMaterial("#1d1a2c", "#3b3650", "#79708a", false);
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

  function addMarker(m) {
    markers.push({
      hover: 0,
      el: null,
      hit: { x: 0, y: 0, r: 0, visible: false },
      lastVis: 0,
      lastDist: Infinity,
      shown: false,
      baseScale: m.light.material.uniforms.uScale.value,
      ...m,
    });
  }

  // Thoughts in the sky are stars you rise up to, one after another.
  {
    const pos = new THREE.Vector3(), look = new THREE.Vector3(), fwd = new THREE.Vector3();
    const right = new THREE.Vector3(), upv = new THREE.Vector3();
    const list = byPlace.sky;
    list.forEach((t, i) => {
      const h = mix(70, SKY_TOP - 25, list.length === 1 ? 0.45 : i / (list.length - 1));
      const focusP = P_SHORE * (1 - uForHeight(h));
      cameraAt(focusP, pos, look);
      fwd.subVectors(look, pos).normalize();
      right.crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      upv.crossVectors(right, fwd);
      const side = i % 2 === 0 ? -1 : 1;
      const group = new THREE.Group();
      group.position
        .copy(pos)
        .addScaledVector(fwd, mix(80, 95, rnd()))
        .addScaledVector(right, side * mix(8, 20, rnd()))
        .addScaledVector(upv, mix(2, 8, rnd()));
      const light = dot("#fff4da", 2.4, { ring: true, halo: "#ecc77f", haloAlpha: 0.2 });
      group.add(light);
      scene.add(group);
      addMarker({ t, place: "sky", group, light, top: 1.2, y0: group.position.y, D: -h, focusP });
    });
  }

  Object.entries(ZONES).forEach(([place, zone]) => {
    const list = byPlace[place];
    list.forEach((t, i) => {
      const D = mix(zone.from, zone.to, (i + 0.5) / list.length);
      const side = markers.length % 2 === 0 ? -1 : 1;
      const group = new THREE.Group();
      let x, y, top, light, lead;

      if (place === "shore") {
        x = pathX(D) + side * mix(12, 20, rnd());
        y = Math.max(heightAt(x, D), -0.6);
        let h = 0;
        [2.2, 1.7, 1.3, 0.95, 0.65].forEach((r) => {
          const s = new THREE.Mesh(pebble(r), cairnMat);
          h += r * 0.55;
          s.position.set((rnd() - 0.5) * 0.3, h, (rnd() - 0.5) * 0.3);
          s.rotation.y = rnd() * 6.28;
          h += r * 0.5;
          group.add(s);
        });
        light = dot("#fff4da", 1.3, { halo: "#ecc77f", haloAlpha: 0.3 });
        light.position.y = h + 1.6;
        top = h + 2.4;
        lead = 45;
      } else {
        x = pathX(D) + side * mix(9, 16, rnd());
        y = camYAt(D) + mix(-5, 3, rnd());
        light = dot("#f7efe0", 5, { ring: true, halo: "#7fc2c2", haloAlpha: 0.16 });
        top = 3.5;
        lead = 42;
      }
      group.add(light);
      group.position.set(x, y, -D);
      scene.add(group);
      addMarker({ t, place, group, light, top, y0: y, D, focusP: progressFor(D - lead) });
    });
  });
  markers.sort((a, b) => a.focusP - b.focusP);

  /* -------------------------------------------------------------------
     The bottom: the treasure. On the way down it rests dark and unknown;
     only when you reach it does it open. A thought can also take this
     place (place: core), and then it is lit from the start.
     ------------------------------------------------------------------- */

  const known = coreThought ? 1 : 0;
  const coreInfo = data.core || {};
  const coreX = CORE_POS.x;
  const coreY = CORE_POS.y;
  const core = new THREE.Group();
  core.position.copy(CORE_POS);
  scene.add(core);
  const reveal = { value: known };

  core.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(5, 40, 24),
      new THREE.ShaderMaterial({
        uniforms: { ...U, uKnown: reveal, uCream: { value: INK.cream }, uGold: { value: INK.gold } },
        vertexShader: litVertex,
        fragmentShader: /* glsl */ `
          ${COMMON}
          uniform float uKnown;
          uniform vec3 uCream;
          uniform vec3 uGold;
          varying vec3 vWp;
          varying vec3 vN;
          void main() {
            vec3 V = normalize(cameraPosition - vWp);
            float rim = 1.0 - max(dot(normalize(vN), V), 0.0);
            float breath = 0.5 + 0.5 * sin(uTime * 0.55);
            float lit = poster(uKnown, 3.0);
            vec3 body = mix(vec3(0.008, 0.01, 0.03), uCream, lit);
            vec3 edge = mix(uCream, uGold, lit);
            vec3 col = body;
            if (rim > 0.72 - 0.04 * breath) col = edge;
            if (rim > 0.5 && rim < 0.54) col = mix(body, edge, 0.4);
            gl_FragColor = vec4(paper(col), 1.0);
            ${OUT}
          }
        `,
      })
    )
  );

  // Rays, printed like the ones around a treasure in an old map. They
  // only appear once it is found.
  const rays = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { ...U, uReveal: reveal, uGold: { value: INK.gold } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = position.xy;
          vec4 mv = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += position.xy * 40.0;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        ${COMMON}
        uniform float uReveal;
        uniform vec3 uGold;
        varying vec2 vUv;
        void main() {
          float r = length(vUv);
          if (r > 1.0 || r < 0.16) discard;
          float a = atan(vUv.y, vUv.x) / 6.2832 + uTime * 0.004;
          float wedge = step(0.62, fract(a * 18.0));
          float fade = 1.0 - poster(r, 3.0);
          gl_FragColor = vec4(uGold, wedge * fade * 0.38 * uReveal);
          ${OUT}
        }
      `,
    })
  );
  rays.frustumCulled = false;
  rays.renderOrder = 4;
  core.add(rays);

  const ringMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uOpacity: { value: known ? 0.8 : 0.5 }, uColor: { value: INK.cream } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float dash = step(0.35, fract(vUv.x * 48.0 - uTime * 0.15));
        gl_FragColor = vec4(uColor, uOpacity * dash);
        #include <colorspace_fragment>
      }
    `,
  });
  const rings = [];
  [[10.5, 1.2, 0.3], [14, -0.5, 1.1], [18, 0.4, -0.7]].forEach(([r, a, b]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 4, 160), ringMat);
    ring.rotation.set(a, b, 0);
    ring.renderOrder = 6;
    core.add(ring);
    rings.push(ring);
  });
  const coreLight = dot("#fff4da", 2.2, { halo: "#ecc77f", haloAlpha: 0.14 });
  coreLight.material.uniforms.uStrength.value = known ? 1 : 0.6;
  core.add(coreLight);

  const unknownWords = {
    numeral: "Unknown",
    title: coreInfo.name || "What holds it all together",
    excerpt: coreInfo.line || "Not yet known.",
  };
  const foundWords = {
    numeral: coreInfo.found_label || "Found",
    title: coreInfo.found || "The treasure",
    excerpt: coreInfo.reveal || "Perhaps our last invention?",
  };
  addMarker({
    t: coreThought || { id: "", numeral: "", date: "", url: "", ...unknownWords },
    place: "core",
    found: !!known,
    group: core,
    light: coreLight,
    top: 21,
    y0: coreY,
    D: CORE_D,
    focusP: 1,
  });

  // Threads, from the bottom up to every other thought.
  const threadMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uOpacity: { value: 0 }, uColor: { value: INK.cream } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aT;
      attribute float aSeed;
      varying float vT;
      varying float vSeed;
      void main() {
        vT = aT;
        vSeed = aSeed;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying float vT;
      varying float vSeed;
      void main() {
        float fadeUp = 1.0 - smoothstep(0.0, 0.85, vT);
        float pulse = step(abs(fract(vT * 2.0 - uTime * 0.06 + vSeed) - 0.5), 0.04);
        gl_FragColor = vec4(uColor, (fadeUp * 0.45 + pulse * fadeUp) * uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
  {
    const pos = [], along = [], seeds = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c1 = new THREE.Vector3(), c2 = new THREE.Vector3();
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
    const point = (t, out) => {
      const u = 1 - t;
      const k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
      return out.set(
        k0 * a.x + k1 * c1.x + k2 * c2.x + k3 * b.x,
        k0 * a.y + k1 * c1.y + k2 * c2.y + k3 * b.y,
        k0 * a.z + k1 * c1.z + k2 * c2.z + k3 * b.z
      );
    };
    markers.forEach((m, k) => {
      if (m.place === "core") return;
      a.copy(core.position);
      b.copy(m.group.position);
      b.y += m.top * 0.4;
      c1.copy(a).add(new THREE.Vector3((k % 2 ? 1 : -1) * 30, 260, 0));
      c2.copy(b).add(new THREE.Vector3(0, -180, 60));
      const N = 70;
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
    const tints = ["#f4ead8", "#a9d6cf", "#c9c3ec"];
    for (let i = 0; i < (small ? 26 : 46); i++) {
      const D = mix(1000, CORE_D - 30, r2());
      const g = dot(tints[i % 3], mix(0.9, 2.2, r2()), { haloAlpha: 0.14 });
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
    remember();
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
    if (m.t.url) {
      a.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        leave(m.t.url);
      });
    }
    a.addEventListener("focus", () => {
      if (a.matches(":focus-visible")) travelTo(m.focusP, true);
    });
    a.addEventListener("pointerenter", () => (m.hovered = true));
    a.addEventListener("pointerleave", () => (m.hovered = false));
    beaconsEl.appendChild(a);
    m.el = a;
  });
  const coreMarker = markers.find((m) => m.place === "core");
  function setWords(m, w) {
    m.el.querySelector(".beacon-numeral").textContent = w.numeral;
    m.el.querySelector(".beacon-title").textContent = w.title;
    m.el.querySelector(".beacon-excerpt").textContent = w.excerpt;
    m.half = 0;
  }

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
    sky: 0,
    shore: P_SHORE,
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
    const d = document.createElement("button");
    d.type = "button";
    d.className = "gauge-dot gauge-dot--" + m.place;
    d.style.setProperty("--at", m.focusP);
    d.setAttribute("aria-label", "Travel to " + (m.place === "core" ? "the bottom" : m.t.title));
    d.title = m.t.title;
    d.tabIndex = -1;
    d.addEventListener("click", () => travelTo(m.focusP));
    gaugeRail.appendChild(d);
  });
  document.querySelectorAll("[data-rise]").forEach((b) => b.addEventListener("click", () => travelTo(P_SHORE)));

  const captions = [...document.querySelectorAll(".world-caption")].map((el) => {
    const sky = el.getAttribute("data-sky");
    if (sky) {
      const [from, to] = sky.split(",").map(Number);
      return { el, from, to, sky: true, v: -1 };
    }
    const depth = el.getAttribute("data-depth");
    if (depth) {
      const from = distanceForDepth(Number(depth));
      return { el, from, to: from + Number(el.getAttribute("data-span") || 240), v: -1 };
    }
    const range = (el.getAttribute("data-range") || "0,0").split(",").map(Number);
    return { el, from: range[0], to: range[1], v: -1 };
  });

  // Measured once (and again on resize), never in the middle of a frame.
  let maxScroll = 1;
  function measure() {
    maxScroll = Math.max(1, track.offsetTop + track.offsetHeight - window.innerHeight);
  }
  measure();
  const targetProgress = () => clamp(window.scrollY / maxScroll, 0, 1);
  function travelTo(p, instant) {
    window.scrollTo({ top: p * maxScroll, behavior: instant || reduceMotion ? "instant" : "smooth" });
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
  }, { passive: true });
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
  function resize(force) {
    const w = window.innerWidth, h = window.innerHeight;
    if (!force && w === W && Math.abs(h - H) < 2) return;
    W = w;
    H = h;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = W / H < 0.8 ? 66 : 52;
    camera.updateProjectionMatrix();
    driftUniforms.uScale.value = (H / 900) * pixelRatio;
    measure();
    markers.forEach((m) => (m.half = 0));
  }
  window.addEventListener("resize", () => resize());
  resize(true);

  /* -------------------------------------------------------------------
     Arriving: start where the reader left off, or at a named thought
     ------------------------------------------------------------------- */

  // The page opens on the dunes, halfway between the sky and the sea. Coming
  // back (with the back button, or a reload) puts you where you were.
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  html.style.scrollBehavior = "auto";
  const wanted = decodeURIComponent((location.hash || "").slice(1));
  const arrival = wanted ? markers.find((m) => m.t.id === wanted) : null;
  const navEntry = performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null;
  const returning = navEntry && (navEntry.type === "back_forward" || navEntry.type === "reload");
  let saved = NaN;
  try {
    saved = parseFloat(sessionStorage.getItem("world-progress"));
  } catch (e) {}
  const startP = arrival ? arrival.focusP : returning && saved >= 0 && saved <= 1 ? saved : P_SHORE;
  window.scrollTo({ top: startP * maxScroll, behavior: "instant" });
  if (arrival) history.replaceState(null, "", location.pathname + location.search);
  const remember = () => {
    try {
      sessionStorage.setItem("world-progress", String(targetProgress()));
    } catch (e) {}
  };
  window.addEventListener("pagehide", remember);

  let progress = targetProgress();
  window.addEventListener("pageshow", () => {
    html.classList.remove("world-leaving");
    measure();
    progress = targetProgress();
  });

  /* -------------------------------------------------------------------
     Each frame
     ------------------------------------------------------------------- */

  const camPos = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const waterColor = new THREE.Color();
  let wasUnder = false;
  let last = performance.now();
  let clock = 0;
  let slowFrames = 0, frames = 0;
  let running = true;
  let firstFrame = true;
  let shownIntro = -1, shownMetres = null, shownFill = -1;
  const toggles = new Map();
  const setClass = (key, on) => {
    if (toggles.get(key) === on) return;
    toggles.set(key, on);
    html.classList.toggle(key, on);
  };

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
    if (dt > 0.03) slowFrames++;
    if (frames % 90 === 0) {
      if (slowFrames > 40 && pixelRatio > 0.75) {
        pixelRatio = Math.max(0.75, pixelRatio - 0.25);
        renderer.setPixelRatio(pixelRatio);
        resize(true);
      }
      slowFrames = 0;
    }

    // Ease towards the scroll position.
    const target = targetProgress();
    progress = reduceMotion ? target : progress + (target - progress) * (1 - Math.exp(-dt * 4.5));
    if (Math.abs(target - progress) < 1e-5) progress = target;

    const D = distanceAt(progress);
    const skyH = skyHeight(skyU(progress));
    cameraAt(progress, camPos, lookAt);

    // Breathing, and a glance towards the pointer.
    const lx0 = pointer.inside && !reduceMotion ? pointer.x : 0;
    const ly0 = pointer.inside && !reduceMotion ? pointer.y : 0;
    look.x += (lx0 - look.x) * (1 - Math.exp(-dt * 2.5));
    look.y += (ly0 - look.y) * (1 - Math.exp(-dt * 2.5));
    if (!reduceMotion) camPos.y += Math.sin(clock * 0.5) * 0.35;

    // The camera can't sit inside a dune, or exactly on the water.
    const ground = heightAt(camPos.x, -camPos.z) + 2.5;
    if (camPos.y < ground) camPos.y = ground;
    if (Math.abs(camPos.y) < 0.6) camPos.y = camPos.y >= 0 ? 0.6 : -0.6;

    camera.position.copy(camPos);
    camera.lookAt(lookAt);
    camera.rotateY(-look.x * 0.12);
    camera.rotateX(-look.y * 0.07);

    // Above or below the water.
    const under = camPos.y < 0;
    U.uUnder.value = under ? 1 : 0;
    U.uHigh.value = ss(0, SKY_TOP, camPos.y);
    if (under !== wasUnder) {
      setClass("world-under", under);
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
    U.uWaterDensity.value = mix(mix(0.014, 0.017, ss(0, 300, depth)), 0.011, ss(900, 1300, depth));
    U.uLamp.value = ss(120, 420, depth);

    sky.position.copy(camPos);
    water.position.set(Math.round(camPos.x / 40) * 40, 0, Math.round(camPos.z / 40) * 40);
    water.visible = camPos.y > -260;

    shafts.visible = under && depth < 220;
    if (shafts.visible) {
      shaftMat.uniforms.uOpacity.value = 0.09 * (1 - ss(20, 200, depth));
      for (const s of shafts.children) s.rotation.y = Math.atan2(camPos.x - s.position.x, camPos.z - s.position.z);
    }

    if (under) {
      driftUniforms.uColor.value.copy(INK.cream);
      driftUniforms.uOpacity.value = mix(0.45, 0.7, ss(150, 450, depth));
    } else {
      driftUniforms.uColor.value.copy(INK.cream);
      driftUniforms.uOpacity.value = 0.22 + 0.2 * ss(20, 200, camPos.y);
    }

    // The treasure opens when you reach it (and closes again if you leave).
    if (!known) {
      const want = progress > 0.975 ? 1 : 0;
      reveal.value = reduceMotion ? want : reveal.value + (want - reveal.value) * (1 - Math.exp(-dt * 1.6));
      const found = reveal.value > 0.5;
      if (found !== coreMarker.found) {
        coreMarker.found = found;
        setWords(coreMarker, found ? foundWords : unknownWords);
      }
      coreLight.material.uniforms.uStrength.value = mix(0.6, 1, reveal.value);
      coreLight.material.uniforms.uHaloAlpha.value = mix(0.14, 0.3, reveal.value);
    }
    threadMat.uniforms.uOpacity.value = under ? ss(2250, 2950, D) * mix(0.75, 1, reveal.value) : 0;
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

    // Labels follow their landmarks. Only one at a time opens up: the one
    // you point at, or the nearest.
    const hoverPick = pointer.inside ? pick(pointer.px, pointer.py) : null;
    if (hoverPick !== picked) {
      picked = hoverPick;
      canvas.style.cursor = picked && picked.t.url ? "pointer" : "";
    }
    // While a place's name is up, labels low on the screen step aside for it.
    let captionUp = 0;
    for (const c of captions) captionUp = Math.max(captionUp, c.v);
    let focus = null;
    for (const m of markers) {
      if (m.hovered || picked === m || document.activeElement === m.el) { focus = m; break; }
      if (m.lastVis > 0.3 && m.lastDist < (m.place === "core" ? 170 : 90) && (!focus || m.lastDist < focus.lastDist)) focus = m;
    }
    for (const m of markers) {
      if (m.place === "ocean" && !reduceMotion) m.group.position.y = m.y0 + Math.sin(clock * 0.6 + m.D) * 1.2;
      if (m.place === "sky") m.light.material.uniforms.uStrength.value = 0.8 + 0.2 * Math.sin(clock * 1.4 + m.D);
      tmp.set(m.group.position.x, m.group.position.y + m.top, m.group.position.z);
      const dist = camPos.distanceTo(tmp);
      const sea = m.place === "ocean" || m.place === "core";
      const far = m.place === "core" ? 260 : m.place === "ocean" ? 190 : 230;
      let vis = 0, sx = 0, sy = 0;
      if (dist < far && sea === under) {
        tmp.project(camera);
        if (tmp.z < 1 && tmp.z > -1) {
          sx = (tmp.x * 0.5 + 0.5) * W;
          sy = (-tmp.y * 0.5 + 0.5) * H;
          vis = ss(far, far * 0.55, dist) * ss(6, 18, dist) * ss(0.008, 0.03, Math.abs(progress - P_SHORE));
          vis *= 1 - Math.min(1, captionUp * 1.6) * ss(H * 0.5, H * 0.62, sy);
        }
      }
      const active = m.hovered || picked === m || document.activeElement === m.el;
      const near = focus === m;
      if (focus && !near) {
        vis *= 0.55;
        // and almost vanish where they would sit under the open one
        const f = focus.hit;
        const mx = clamp(sx, (m.half || 80) + 8, W - (m.half || 80) - 8);
        if (focus.half && Math.abs(mx - (focus.lx ?? f.x)) < (m.half || 80) + focus.half && sy > f.y - (focus.tall || 120) - 30 && sy < f.y + 60) vis *= 0.2;
      }
      m.lastVis = vis;
      m.lastDist = dist;
      m.hover += ((active ? 1 : 0) - m.hover) * (1 - Math.exp(-dt * 6));
      m.light.material.uniforms.uScale.value = m.baseScale * (1 + m.hover * 0.3);
      m.hit.visible = vis > 0.25;
      m.hit.x = sx;
      m.hit.y = sy;
      m.hit.r = clamp(1400 / Math.max(dist, 1), 24, 90);

      const el = m.el;
      if (vis <= 0.001) {
        if (m.shown) {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
          m.shown = false;
        }
        continue;
      }
      if (!m.half || frames % 30 === 0) {
        m.half = el.offsetWidth / 2;
        m.tall = el.offsetHeight;
      }
      const lx = clamp(sx, m.half + 8, Math.max(m.half + 8, W - m.half - (W < 640 ? 44 : 8)));
      m.lx = lx;
      el.style.opacity = vis.toFixed(2);
      el.style.transform = `translate3d(${lx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      el.style.pointerEvents = vis > 0.25 ? "auto" : "none";
      el.style.zIndex = String(1000 - Math.round(dist));
      el.classList.toggle("is-near", near && vis > 0.25);
      el.classList.toggle("is-active", active);
      m.shown = true;
    }

    // The gauge and the words along the way (only touched when they change).
    const fill = Math.round(progress * 2000) / 2000;
    if (fill !== shownFill) {
      shownFill = fill;
      gaugeFill.style.transform = `scaleY(${fill})`;
      gaugeRail.style.setProperty("--p", fill);
    }
    // (The sky is measured generously: at the top you are up among the stars.)
    const metres = camPos.y >= 0
      ? Math.round(camPos.y + Math.pow(Math.max(0, camPos.y - 20) / 500, 2) * 9500)
      : Math.round(camPos.y * 8);
    if (metres !== shownMetres) {
      shownMetres = metres;
      gaugeLabel.textContent = metres >= 0 ? "Altitude" : "Depth";
      gaugeValue.textContent = (metres >= 0 ? "+" : "−") + Math.abs(metres).toLocaleString("en") + " m";
    }
    for (const c of captions) {
      const at = c.sky ? skyH : D;
      const edge = c.sky ? 40 : 70;
      const v = Math.round(ss(c.from, c.from + edge, at) * (1 - ss(c.to - edge, c.to, at)) * 100) / 100;
      if (v === c.v) continue;
      c.v = v;
      c.el.style.opacity = v;
      c.el.style.visibility = v > 0 ? "visible" : "hidden";
    }
    setClass("world-at-start", Math.abs(progress - P_SHORE) < 0.012);
    setClass("world-at-end", progress > 0.985);
    const intro = Math.round((1 - ss(0.004, 0.028, Math.abs(progress - P_SHORE))) * 100) / 100;
    if (intro !== shownIntro) {
      shownIntro = intro;
      html.style.setProperty("--intro", intro);
    }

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
