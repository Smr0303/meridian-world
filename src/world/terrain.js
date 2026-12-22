import * as THREE from 'three';
import { clamp, lerp, smoothstep, fbm, sdRect } from '../core/util.js';
import { SEA, CITY, CITY2, LAND2, MARINA, DECKS, LIGHTHOUSE, OBSERVATORY, VALLEY, CANYON, AIRPORT2 } from './layout.js';

const CELL = 8, TILE = 64;
// the ground mesh covers this rectangle: 576 by 320 cells, cut into tiles of 64
const X0 = -1640, X1 = 2968, Z0 = -2000, Z1 = 560;
let obsH = null;

// flat ground at height 0, as [x0, x1, z0, z1]: the shore falls away from the nearest of these
const LANDS = [
  [-480, 480, -340, 340], // Meridian's island
  [440, 1050, -192, 192], // the airport
  [LAND2.x0, LAND2.x1, LAND2.z0, LAND2.z1], // Marisol
  [AIRPORT2.x0, AIRPORT2.x1, AIRPORT2.z0, AIRPORT2.bay], // Marisol Field
  [AIRPORT2.neck, AIRPORT2.x1, AIRPORT2.bay - 4, LAND2.z0 + 4], // the neck of land that joins it to Marisol
  [440, 1340, -330, -188], // the shelf Route 9 runs along, north of the airport
  [1140, 1340, -430, -188], // where Route 9 turns north
  [VALLEY.x0, VALLEY.x1, VALLEY.z0, VALLEY.z1], // Sundown Valley
];
// lone rocks standing on the valley floor: [x, z, radius, height]
const BUTTES = [
  [1690, -735, 78, 62], [2285, -770, 92, 88], [1400, -1212, 62, 46], [2630, -700, 44, 38], [2010, -455, 40, 30],
  [1178, -1180, 40, 34], [2640, -1150, 46, 52], [1180, -700, 36, 26],
];

/** Rock standing above the valley floor at (x, z). Every road, the town and the ranches lie where this is 0. */
function valleyRock(x, z) {
  let h = 0;
  const C = CANYON;
  // Hollow Rock Canyon: full height along its middle, tapering to the floor at both mouths
  const ex = smoothstep(C.x0 - 60, C.x0 + 90, x) * smoothstep(C.x1 + 60, C.x1 - 90, x);
  if (ex > 0) {
    const n = fbm(x * 0.012 + 4.2, z * 0.012 + 1.7, 3);
    const wob = (fbm(x * 0.02 + 9.1, 0.5, 2) - 0.5) * 10; // the walls wander a few metres
    const dn = C.z - C.half - wob - z; // metres into the north wall
    if (dn > 0) {
      const back = smoothstep(VALLEY.z0 + 6, VALLEY.z0 + 80, z);
      h = (92 + 26 * n) * smoothstep(0, 30, dn) * back * ex;
    }
    // the south wall is Lookout Mesa: a cliff at the canyon, a lip, then a long back slope to the valley road
    const ds = z - (C.z + C.half + wob);
    if (ds > 0) h = Math.max(h, (60 + 12 * n) * Math.min(smoothstep(0, 26, ds), clamp((360 - ds) / 300, 0, 1)) * ex);
  }
  for (const [bx, bz, R, H] of BUTTES) {
    const d = Math.hypot(x - bx, z - bz);
    if (d > R + 12) continue;
    const n = fbm(x * 0.03 + bx, z * 0.03 + bz, 2);
    h = Math.max(h, H * (0.86 + 0.14 * n) * smoothstep(R + (n - 0.5) * 18, R * 0.62, d));
  }
  return h;
}

function rawHeight(x, z) {
  let d = Infinity;
  for (const L of LANDS) d = Math.min(d, sdRect(x, z, L[0], L[1], L[2], L[3]));
  if (d === 0) return x > VALLEY.x0 && z < VALLEY.z1 ? valleyRock(x, z) : 0;
  // far out, with nothing near, the seabed is simply deep
  if (d > 300 && (x > 720 || x < -660 || z > -180) && Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) > 110) return -8.5;
  // the shore: a gentle slope into the sea, widest along the southern beach
  const n = fbm(x * 0.006 + 3.1, z * 0.006 + 8.7, 3);
  const w = lerp(95, 200, smoothstep(300, 430, z)) * (0.65 + 0.7 * n);
  const t = clamp((d - 14) / w, 0, 1);
  let h = -8.5 * t * t * (3 - 2 * t);
  // the northern hills
  const dh = sdRect(x, z, -500, 440, -960, -480);
  const m = smoothstep(140, 0, dh) * smoothstep(0, 60, d);
  if (m > 0) {
    const di = Math.max(0, Math.min(x + 500, 440 - x, z + 960, -480 - z));
    const pk = smoothstep(0, 240, di);
    const n1 = fbm(x * 0.0045 + 7.1, z * 0.0045 + 1.3, 4);
    const n2 = fbm(x * 0.017 + 3.3, z * 0.017 + 9.2, 3);
    h = lerp(h, 6 + 26 * n1 + 10 * n2 + pk * (40 + 300 * n1 * n1) * (0.7 + 0.3 * n2), m);
  }
  // the lighthouse islet
  const dl = Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z);
  if (dl < 110) {
    h = Math.max(h, Math.min(2.6, 7 * Math.exp(-(dl * dl) / 1296) - 3.2 - 6 * smoothstep(60, 110, dl)));
  }
  // Marisol's marina: a basin dredged out of the shallows, deep right up to the quay
  const dm = sdRect(x, z, MARINA.x0, MARINA.x1, MARINA.z0 + 4, MARINA.z1);
  if (dm < 26) h = lerp(Math.min(h, -7), h, smoothstep(0, 26, dm));
  return h;
}

/** Ground height at (x, z), counting the causeway deck and the marina quay as ground. */
export function heightAt(x, z) {
  const h = seabed(x, z);
  if (h < 0) for (const [x0, x1, z0, z1] of DECKS) if (x > x0 && x < x1 && z > z0 && z < z1) return 0;
  return h;
}

/** The height of the earth itself, under whatever has been built over the water. */
function seabed(x, z) {
  let h = rawHeight(x, z);
  const dob = Math.hypot(x - OBSERVATORY.x, z - OBSERVATORY.z);
  if (dob < 50) {
    if (obsH === null) obsH = rawHeight(OBSERVATORY.x, OBSERVATORY.z);
    h = lerp(obsH, h, smoothstep(18, 50, dob));
  }
  return h;
}

/** The height of the drawn ground at (x, z): the surface of heightAt, but flat between the points the mesh is made of. */
export function meshHeightAt(x, z) {
  const fx = (x - X0) / CELL, fz = (z - Z0) / CELL, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const h = (a, b) => seabed(X0 + a * CELL, Z0 + b * CELL);
  // each cell is two triangles, split along the diagonal from (i + 1, j) to (i, j + 1)
  if (u + v <= 1) return h(i, j) + (h(i + 1, j) - h(i, j)) * u + (h(i, j + 1) - h(i, j)) * v;
  return h(i + 1, j + 1) + (h(i, j + 1) - h(i + 1, j + 1)) * (1 - u) + (h(i + 1, j) - h(i + 1, j + 1)) * (1 - v);
}

/** How dry the ground is at (x, z): 0 the green of the islands, 1 the ochre of the valley. */
export function dryness(x, z) {
  if (z > -186) return 0;
  return smoothstep(1010, 1250, x) * smoothstep(-186, -230, z);
}

export function createTerrain(scene) {
  const nx = (X1 - X0) / CELL, nz = (Z1 - Z0) / CELL, W = nx + 1;
  // every height once; slopes and normals come from neighbours in this grid
  const H = new Float32Array(W * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) H[j * W + i] = seabed(X0 + i * CELL, Z0 + j * CELL);
  const at = (i, j) => H[clamp(j, 0, nz) * W + clamp(i, 0, nx)];

  const c = new THREE.Color(), c2 = new THREE.Color(), c3 = new THREE.Color();
  const sandDry = new THREE.Color(0xead9ac), sandWet = new THREE.Color(0xbfae82);
  const grassA = new THREE.Color(0x77a850), grassB = new THREE.Color(0x4f8c3e);
  const forestA = new THREE.Color(0x4a8040), forestB = new THREE.Color(0x2f6634);
  const rock = new THREE.Color(0x857f74), rockHi = new THREE.Color(0xa8a297);
  // the valley: ochre flats, pale washes, dry grass, red rock in bands
  const dustA = new THREE.Color(0xd9b684), dustB = new THREE.Color(0xc59762), wash = new THREE.Color(0xe8d6ae), straw = new THREE.Color(0xb5a362);
  const redA = new THREE.Color(0xb05f3e), redB = new THREE.Color(0x8c4a33), cap = new THREE.Color(0xc48e62);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;

  for (let tj = 0; tj < nz; tj += TILE) {
    for (let ti = 0; ti < nx; ti += TILE) {
      const mi = Math.min(TILE, nx - ti), mj = Math.min(TILE, nz - tj);
      // a tile that never breaks the surface is never seen: the sea is opaque
      let top = -Infinity;
      for (let j = 0; j <= mj; j++) for (let i = 0; i <= mi; i++) top = Math.max(top, H[(tj + j) * W + ti + i]);
      if (top < SEA - 0.2) continue;
      const count = (mi + 1) * (mj + 1);
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
      for (let j = 0; j <= mj; j++) {
        for (let i = 0; i <= mi; i++) {
          const gi = ti + i, gj = tj + j, x = X0 + gi * CELL, z = Z0 + gj * CELL, o = (j * (mi + 1) + i) * 3;
          const h = H[gj * W + gi];
          // each city sits on its own slab, so the ground beneath it is dropped out of sight
          const under = (x > CITY.x0 && x < CITY.x1 && z > CITY.z0 && z < CITY.z1) || (x > CITY2.x0 && x < CITY2.x1 && z > CITY2.z0 && z < CITY2.z1);
          // Marisol's ocean front is sand all the way up to the sea wall
          const dune = x < CITY2.x0 + 6 && x > LAND2.x0 - 60 && z > LAND2.z0 - 40 && z < LAND2.z1 + 60;
          pos[o] = x; pos[o + 1] = under ? -1.5 : h; pos[o + 2] = z;
          const gx = (at(gi + 1, gj) - at(gi - 1, gj)) / (2 * CELL), gz = (at(gi, gj + 1) - at(gi, gj - 1)) / (2 * CELL);
          const steep = Math.hypot(gx, gz), inv = 1 / Math.hypot(gx, 1, gz);
          nor[o] = under ? 0 : -gx * inv; nor[o + 1] = under ? 1 : inv; nor[o + 2] = under ? 0 : -gz * inv;
          const n = fbm(x * 0.021, z * 0.021, 3);
          if (h < -0.3) {
            c.copy(sandDry).lerp(sandWet, smoothstep(-1.6, -2.7, h));
          } else if (h < 3) {
            c.copy(grassA).lerp(grassB, n);
            c.lerp(sandDry, dune ? 1 - n * 0.12 : smoothstep(0.1, -0.3, h));
          } else {
            c.copy(forestA).lerp(forestB, n);
            c.lerp(c2.copy(grassA).lerp(grassB, n), smoothstep(14, 3, h));
            c.lerp(c2.copy(rock).lerp(rockHi, smoothstep(120, 220, h)), smoothstep(0.5, 0.85, steep));
          }
          const dry = dryness(x, z);
          if (dry > 0 && h > -0.3) {
            const n2 = fbm(x * 0.006 + 2.2, z * 0.006 + 5.1, 3);
            c2.copy(dustA).lerp(dustB, n);
            c2.lerp(straw, smoothstep(0.52, 0.64, n2) * 0.7);
            // a dry river bed winds across the floor
            c2.lerp(wash, smoothstep(26, 6, Math.abs(z + 760 + 70 * Math.sin(x * 0.006) + 40 * Math.sin(x * 0.017))) * 0.8);
            if (h > 2) {
              // standing rock: pale on the flat tops, red in bands where it is steep
              c2.lerp(cap, 0.5);
              c2.lerp(c3.copy(redA).lerp(redB, 0.5 + 0.5 * Math.sin(h * 0.42 + n * 4)), smoothstep(0.2, 0.55, steep));
            }
            c.lerp(c2, dry);
          }
          col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
        }
      }
      const idx = [];
      for (let j = 0; j < mj; j++) {
        for (let i = 0; i < mi; i++) {
          const a = j * (mi + 1) + i, b = a + 1, d = a + mi + 1, e = d + 1;
          idx.push(a, d, b, b, d, e);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(idx);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, material);
      mesh.receiveShadow = true;
      mesh.castShadow = top > 4; // only ground that stands up throws a shadow worth drawing
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
  }
  scene.add(group);

  // a coarse height map tells the sea how deep it is, for shallows and surf
  const tw = 1152, th = 640;
  const data = new Uint8Array(tw * th);
  for (let j = 0; j < th; j++) {
    for (let i = 0; i < tw; i++) {
      const h = seabed(X0 + ((i + 0.5) / tw) * (X1 - X0), Z0 + ((j + 0.5) / th) * (Z1 - Z0));
      data[j * tw + i] = clamp(Math.round(((h + 10) / 14) * 255), 0, 255);
    }
  }
  const heightMap = new THREE.DataTexture(data, tw, th, THREE.RedFormat, THREE.UnsignedByteType);
  heightMap.magFilter = heightMap.minFilter = THREE.LinearFilter;
  heightMap.needsUpdate = true;
  return { mesh: group, heightMap, bounds: new THREE.Vector4(X0, Z0, 1 / (X1 - X0), 1 / (Z1 - Z0)) };
}

const OCEAN_VERT = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// how many lights by the water the sea can reflect at once (see seaLights)
const SEA_LIGHTS = 10;

const OCEAN_FRAG = /* glsl */ `
uniform float uTime, uSea, uFogDensity, uLight;
uniform vec3 uSunDir, uSunColor, uTop, uHorizon, uFog, uDeep, uShallow;
uniform sampler2D uHeight;
uniform vec4 uBounds;
uniform int uLights;
uniform vec4 uLPos[${SEA_LIGHTS}];
uniform vec4 uLCol[${SEA_LIGHTS}];
varying vec3 vW;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// value noise, with its slope in .yz
vec3 noised(vec2 x) {
  vec2 i = floor(x), f = fract(x);
  vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = hash12(i), b = hash12(i + vec2(1.0, 0.0)), c = hash12(i + vec2(0.0, 1.0)), d = hash12(i + vec2(1.0, 1.0));
  float k = a - b - c + d;
  return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx));
}

// the slope of one train of waves a * sin(p.dir * f + t * sp)
vec2 wave(vec2 p, vec2 dir, float f, float sp, float a) {
  return dir * (cos(dot(p, dir) * f + uTime * sp) * a * f);
}

void main() {
  vec3 toCam = cameraPosition - vW;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  float fine = 1.0 / (1.0 + dist * 0.012);
  float calm = 0.35 + 0.65 / (1.0 + dist * 0.0022);
  vec2 p = vW.xz;
  // long swell, then the chop riding on it, then ripples that never repeat
  vec2 g = vec2(0.0);
  g += wave(p, vec2(0.80, 0.60), 0.045, 0.9, 0.50);
  g += wave(p, vec2(-0.35, 0.94), 0.062, 1.0, 0.40);
  g += wave(p, vec2(0.96, -0.28), 0.031, 0.7, 0.55);
  g += wave(p, vec2(-0.71, -0.70), 0.110, 1.3, 0.24);
  g += wave(p, vec2(0.21, 0.98), 0.083, 1.15, 0.20);
  g *= calm;
  g += wave(p, vec2(0.30, -0.95), 0.210, 1.7, 0.16) * fine;
  g += wave(p, vec2(-0.90, -0.40), 0.470, 2.3, 0.07) * fine;
  g += wave(p, vec2(0.62, 0.78), 1.100, 3.1, 0.028) * fine * fine;
  vec3 n1 = noised(p * 0.32 + uTime * vec2(0.21, 0.13));
  vec3 n2 = noised(p * 0.9 - uTime * vec2(0.17, 0.31));
  g += (n1.yz * 0.05 + n2.yz * 0.045) * fine;
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  float night = clamp((1.0 - uLight) / 0.93, 0.0, 1.0);

  vec2 uv = (p - uBounds.xy) * uBounds.zw;
  float ground = -10.0;
  if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) ground = texture2D(uHeight, uv).r * 14.0 - 10.0;
  float depth = uSea - ground;

  // the water itself: sand showing through at the edge, turquoise shallows, blue, then deep blue
  vec3 body = mix(vec3(0.78, 0.80, 0.62), uShallow, smoothstep(0.0, 1.1, depth));
  body = mix(body, vec3(0.07, 0.55, 0.70), smoothstep(1.2, 3.4, depth));
  body = mix(body, uDeep, smoothstep(3.2, 6.2, depth));
  // sunlight playing on the sand under the shallows
  float caustic = smoothstep(0.6, 1.05, n1.x * 0.6 + n2.x * 0.55) * smoothstep(2.6, 0.3, depth);
  body = (body + uShallow * caustic * 0.35 * uLight) * uLight;

  float fres = 0.03 + 0.97 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
  vec3 R = reflect(-V, N);
  vec3 sky = mix(uHorizon, uTop, pow(clamp(R.y, 0.0, 1.0), 0.45));
  vec3 col = mix(body, sky, fres * 0.9);
  // the sun by day, the moon by night: a hard highlight, a broad path, and glitter where facets catch it
  // every highlight is capped: anything far brighter than white overflows the frame and the glow
  // spreads it over the whole screen
  vec3 H = normalize(uSunDir + V + vec3(0.0, 1e-4, 0.0));
  float nh = clamp(dot(N, H), 0.0, 1.0);
  col += uSunColor * min(pow(nh, 420.0) * 6.0 + pow(nh, 40.0) * (0.12 + 0.5 * night), 8.0);
  float cs = 0.2 + dist * 0.0022;
  vec2 cell = floor(p / cs);
  float tw = hash12(cell + floor(uTime * 6.0 + hash12(cell + 17.0) * 6.0));
  col += uSunColor * min(step(0.965, tw) * pow(nh, 110.0) * (12.0 + 14.0 * night) * (0.4 + 0.6 * fine), 8.0);

  // lights by the water (neon, lamps, fireworks), each broken into a shimmering streak by the waves;
  // most of the sea is nowhere near a light's gleam, so the costly part is only done where it is
  for (int i = 0; i < ${SEA_LIGHTS}; i++) {
    if (i >= uLights) break;
    vec3 L = uLPos[i].xyz - vW;
    float c = dot(R, L), d2 = dot(L, L);
    if (c > 0.0 && c * c > uLCol[i].w * d2) {
      float dl = sqrt(d2);
      col += uLCol[i].rgb * min(pow(clamp(c / dl, 0.0, 1.0), uLPos[i].w) / (1.0 + dl * 0.006), 4.0);
    }
  }

  // surf: a bright edge where the water meets the sand, and lines of foam rolling in over the shallows
  float edge = smoothstep(0.45, 0.0, depth - n1.x * 0.3);
  float roll = 0.5 + 0.5 * sin((depth * 1.35 + uTime * 0.3) * 6.2832 + n1.x * 2.4 + sin(p.x * 0.045 + p.y * 0.037) * 1.3);
  float lines = smoothstep(0.80, 0.97, roll) * smoothstep(2.8, 0.5, depth) * smoothstep(0.2, 0.6, n2.x + 0.1);
  float foam = clamp(edge + lines * 0.8, 0.0, 1.0) * (0.55 + 0.45 * fine);
  col = mix(col, vec3(0.95, 0.98, 1.0) * (0.05 + 0.95 * uLight), foam * 0.85);

  col = clamp(col, 0.0, 12.0);
  float f = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  gl_FragColor = vec4(mix(col, uFog, f), 1.0);
}`;

/**
 * What the sea reflects besides the sky. `sources` are lights by the water that shine after dark,
 * `flares` bright things in the sky that come and go (fireworks): each is
 * { pos: Vector3, color: Color (already as bright as it should look), sharp: how tight its gleam is, k }.
 */
export const sea = { uniforms: null, sources: [], flares: [], next: 0, picked: [] };

/** Choose which lights the sea reflects this frame: every flare, then the sources that matter most from here. */
export function seaLights(cam, night) {
  const u = sea.uniforms;
  if (!u) return;
  const now = performance.now(); // by the real clock, so the choice still follows the camera while the world is held still
  if (now >= sea.next) {
    sea.next = now + 250;
    sea.picked = night > 0.02 ? sea.sources
      .map((s) => ({ s, w: s.k / (1 + s.pos.distanceToSquared(cam) / 40000) }))
      .sort((a, b) => b.w - a.w)
      .slice(0, SEA_LIGHTS)
      .map((e) => e.s) : [];
  }
  let n = 0;
  const put = (s, k) => {
    if (n >= SEA_LIGHTS || k < 0.01) return;
    // a tight gleam, so the waves break it into a streak rather than a blob; .w of the colour is the square
    // of the smallest cosine worth drawing, where the gleam has fallen to 2% of its peak
    const sharp = (s.sharp || 220) * 2.5, c = s.color;
    u.uLPos.value[n].set(s.pos.x, s.pos.y, s.pos.z, sharp);
    u.uLCol.value[n].set(c.r * k * 1.8, c.g * k * 1.8, c.b * k * 1.8, Math.exp((2 * Math.log(0.02)) / sharp));
    n++;
  };
  for (const f of sea.flares) put(f, f.k);
  for (const s of sea.picked) put(s, s.k * night);
  u.uLights.value = n;
}

export function createOcean(scene, terrain) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: OCEAN_VERT,
    fragmentShader: OCEAN_FRAG,
    // seen from the air, flat land kilometres off is only a hair above the sea in the depth buffer: let the land win
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 24,
    uniforms: {
      uTime: { value: 0 }, uSea: { value: SEA }, uFogDensity: { value: 0.0005 }, uLight: { value: 1 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() },
      uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uFog: { value: new THREE.Color() },
      uDeep: { value: new THREE.Color(0x0a3f78) }, uShallow: { value: new THREE.Color(0x3fe0cc) },
      uHeight: { value: terrain.heightMap }, uBounds: { value: terrain.bounds },
      uLights: { value: 0 },
      uLPos: { value: Array.from({ length: SEA_LIGHTS }, () => new THREE.Vector4()) },
      uLCol: { value: Array.from({ length: SEA_LIGHTS }, () => new THREE.Vector4()) },
    },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), mat);
  mesh.userData.noAO = true;
  mesh.position.y = SEA;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1; // after the land, so wherever land stands in front the sea is not shaded for nothing
  scene.add(mesh);
  sea.uniforms = mat.uniforms;
  return { mesh, uniforms: mat.uniforms };
}
