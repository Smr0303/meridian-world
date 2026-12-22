import * as THREE from 'three';
import { rng } from '../core/util.js';

// one window bay of a wall: 3 m wide, one storey high
export const CW = 3, CH = 3.6;
const W = 512, H = 640;

/** Shared by every facade: how dark it is, and how much daylight reaches the rooms. */
export const FACADE = { night: { value: 0 }, day: { value: 1 } };

// win: the glazed part of a bay as [x, y from the top, w, h] fractions
const KINDS = {
  curtain: { win: [0.02, 0.03, 0.96, 0.8], frame: '#2a3440', glass: '#31506a', metal: 0.55, see: 0.34, lit: 0.34, depth: 6, paint: curtain },
  bronze: { win: [0.02, 0.03, 0.96, 0.8], frame: '#3a2f26', glass: '#6a5038', metal: 0.6, see: 0.3, lit: 0.3, depth: 6, paint: curtain },
  teal: { win: [0.025, 0.02, 0.95, 0.955], frame: '#1b3432', glass: '#2c6a66', metal: 0.5, see: 0.36, lit: 0.34, depth: 6, paint: curtain },
  stone: { win: [0.26, 0.2, 0.48, 0.6], wall: [42, 22, 76], see: 0.6, lit: 0.36, depth: 4.5, paint: stone },
  ribbon: { win: [0, 0.3, 1, 0.42], wall: [44, 14, 88], see: 0.55, lit: 0.42, depth: 5, paint: ribbon },
  brick: { win: [0.3, 0.24, 0.4, 0.52], wall: [13, 46, 45], see: 0.62, lit: 0.48, depth: 4, paint: brick },
  white: { win: [0.2, 0.24, 0.6, 0.54], wall: [42, 18, 92], see: 0.62, lit: 0.48, depth: 4, paint: plaster },
};

/** Three aligned canvases: colour, height (for the normal map) and glass/roughness/metalness. */
function layers() {
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c.getContext('2d', { willReadFrequently: true });
  };
  const col = mk(), hgt = mk(), orm = mk();
  /** x, y, w, h in bay fractions (y from the top); z is height 0..1; glass marks what the rooms show through. */
  const rect = (x, y, w, h, color, z, rough = 0.9, metal = 0, glass = 0) => {
    const a = [Math.round(x * W), Math.round(y * H), Math.max(1, Math.round(w * W)), Math.max(1, Math.round(h * H))];
    col.fillStyle = color;
    col.fillRect(...a);
    hgt.fillStyle = `rgb(${(z * 255) | 0},0,0)`;
    hgt.fillRect(...a);
    orm.fillStyle = `rgb(${glass * 255},${(rough * 255) | 0},${(metal * 255) | 0})`;
    orm.fillRect(...a);
  };
  return { col, hgt, orm, rect };
}

const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;

/** A window set into a masonry wall: surround, sill, frame, glass and glazing bars. */
function opening(L, k, o) {
  const [x, y, w, h] = k.win, f = o.frame;
  if (o.surround) L.rect(x - o.surround, y - o.surround, w + 2 * o.surround, h + 2 * o.surround, o.trim, 0.62);
  if (o.lintel) L.rect(x - 0.02, y - o.lintel, w + 0.04, o.lintel, o.trim, 0.58);
  L.rect(x - 0.025, y + h, w + 0.05, 0.022, o.trim, 0.72);
  L.rect(x, y, w, h, o.color, 0.42, 0.5, o.metal || 0);
  L.rect(x + f, y + f * 0.8, w - 2 * f, h - 1.6 * f, '#0c1117', 0.2, 0.06, 0, 1);
  for (const bx of o.bars || []) L.rect(x + w * bx - f * 0.4, y, f * 0.8, h, o.color, 0.4, 0.5, o.metal || 0);
  for (const by of o.rails || []) L.rect(x, y + h * by - f * 0.35, w, f * 0.7, o.color, 0.4, 0.5, o.metal || 0);
}

function brick(L, k, r) {
  const [hh, ss, ll] = k.wall, rows = 48, cols = 13;
  L.rect(0, 0, 1, 1, '#b3a593', 0.4, 0.95);
  for (let j = 0; j < rows; j++) {
    for (let i = -1; i < cols; i++) {
      const x = (i + (j % 2) * 0.5) / cols, tone = r(), dark = r() < 0.07;
      const c = hsl(hh + (r() - 0.5) * 7, ss + (r() - 0.5) * 10, ll + (tone - 0.5) * 9 - (dark ? 9 : 0));
      const mx = 1.4 / W, my = 1.4 / H;
      for (const xx of [x, x + 1]) if (xx < 1 && xx + 1 / cols > 0) L.rect(Math.max(0, xx + mx), j / rows + my, Math.min(1, xx + 1 / cols - mx) - Math.max(0, xx + mx), 1 / rows - 2 * my, c, 0.5 + tone * 0.06, 0.92);
    }
  }
  opening(L, k, { frame: 0.024, color: '#efe9dc', trim: '#d6cfbf', lintel: 0.04, bars: [0.5], rails: [0.42] });
}

function stone(L, k, r) {
  const [hh, ss, ll] = k.wall, rows = 12, cols = 5;
  L.rect(0, 0, 1, 1, hsl(hh, ss - 6, ll - 16), 0.36, 0.95);
  for (let j = 0; j < rows; j++) {
    for (let i = -1; i < cols; i++) {
      const x = (i + (j % 2) * 0.5) / cols, tone = r();
      const c = hsl(hh + (r() - 0.5) * 6, ss + (r() - 0.5) * 6, ll + (tone - 0.5) * 6);
      const mx = 1.6 / W, my = 1.6 / H;
      for (const xx of [x, x + 1]) if (xx < 1 && xx + 1 / cols > 0) L.rect(Math.max(0, xx + mx), j / rows + my, Math.min(1, xx + 1 / cols - mx) - Math.max(0, xx + mx), 1 / rows - 2 * my, c, 0.5 + tone * 0.05, 0.9);
    }
  }
  opening(L, k, { frame: 0.02, color: '#34373c', trim: hsl(hh, ss - 4, ll + 6), surround: 0.035, metal: 0.5, rails: [0.3] });
}

function plaster(L, k, r) {
  const [hh, ss, ll] = k.wall;
  L.rect(0, 0, 1, 1, hsl(hh, ss, ll), 0.5, 0.92);
  // a trowelled finish, and the line where one day's work met the next
  for (let i = 0; i < 2600; i++) {
    const t = r();
    L.rect(r(), r(), 0.004 + r() * 0.02, 0.003, hsl(hh, ss, ll + (t - 0.5) * 5), 0.5 + (t - 0.5) * 0.08, 0.92);
  }
  L.rect(0, 0, 1, 0.006, hsl(hh, ss - 4, ll - 12), 0.4, 0.92);
  opening(L, k, { frame: 0.016, color: '#43464b', trim: hsl(hh, ss - 6, ll - 8), metal: 0.6, bars: [0.5] });
}

function ribbon(L, k, r) {
  const [hh, ss, ll] = k.wall, [, y, , h] = k.win;
  L.rect(0, 0, 1, 1, hsl(hh, ss, ll), 0.5, 0.86);
  for (let i = 0; i < 1400; i++) {
    const t = r();
    L.rect(r(), r(), 0.01 + r() * 0.03, 0.004, hsl(hh, ss, ll + (t - 0.5) * 4), 0.5 + (t - 0.5) * 0.05, 0.86);
  }
  // panel joints
  for (const x of [0, 0.5]) L.rect(x - 0.004, 0, 0.008, 1, hsl(hh, ss, ll - 22), 0.3, 0.9);
  L.rect(0, 0.012, 1, 0.008, hsl(hh, ss, ll - 22), 0.3, 0.9);
  // the long window: glass between slim aluminium rails and posts
  L.rect(0, y, 1, h, '#3d4046', 0.44, 0.45, 0.7);
  L.rect(0, y + 0.012, 1, h - 0.024, '#0c1117', 0.22, 0.06, 0, 1);
  for (const x of [0, 0.5, 1]) L.rect(x - 0.008, y, 0.016, h, '#3d4046', 0.44, 0.45, 0.7);
  L.rect(0, y + h, 1, 0.014, hsl(hh, ss, ll - 9), 0.66, 0.86);
}

function curtain(L, k) {
  const [x, y, w, h] = k.win;
  // spandrel panels hide the floor slabs; clear glass fills the rest
  L.rect(0, 0, 1, 1, k.glass, 0.4, 0.2, k.metal + 0.2);
  L.col.fillStyle = 'rgba(0,0,0,0.38)';
  L.col.fillRect(0, 0, W, H);
  L.rect(x, y, w, h, k.glass, 0.34, 0.07, k.metal, 1);
  // mullions and transoms
  L.rect(0, 0, x, 1, k.frame, 0.62, 0.38, 0.85);
  L.rect(x + w, 0, 1 - x - w, 1, k.frame, 0.62, 0.38, 0.85);
  L.rect(0, y - 0.012, 1, 0.012, k.frame, 0.6, 0.38, 0.85);
  L.rect(0, y + h, 1, 0.012, k.frame, 0.6, 0.38, 0.85);
}

/** Turn a height field (red channel) into a tangent-space normal map that tiles. */
function normals(hgt, strength) {
  const src = hgt.getImageData(0, 0, W, H).data, out = hgt.createImageData(W, H), d = out.data;
  const at = (x, y) => src[(((y + H) % H) * W + ((x + W) % W)) * 4];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) / 255, dy = (at(x, y + 1) - at(x, y - 1)) / 255;
      const nx = -dx * strength, ny = dy * strength, l = Math.hypot(nx, ny, 1), o = (y * W + x) * 4;
      d[o] = (nx / l * 0.5 + 0.5) * 255;
      d[o + 1] = (ny / l * 0.5 + 0.5) * 255;
      d[o + 2] = (1 / l * 0.5 + 0.5) * 255;
      d[o + 3] = 255;
    }
  }
  hgt.putImageData(out, 0, 0);
}

const ROOMS = /* glsl */ `
float fHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** What is seen through the glass: a room one bay wide, found by following the eye's ray to its walls. */
vec3 fRoom(vec2 fuv, vec3 world, vec3 n, out vec3 lamp, out float sun) {
  vec2 cell = floor(fuv), f = fract(fuv);
  vec3 t = normalize(cross(vec3(0.0, 1.0, 0.0), n));
  vec3 r = normalize(world - cameraPosition);
  vec3 d = vec3(dot(r, t), r.y, -dot(r, n));
  d += (1.0 - step(1e-4, abs(d))) * 1e-4;
  vec3 p = vec3(f.x * fCell.x, f.y * fCell.y, 0.0);
  vec3 lo = vec3(0.0, 0.1, -1.0), hi = vec3(fCell.x, fCell.y - 0.4, fCell.z);
  vec3 far = max((lo - p) / d, (hi - p) / d);
  float k = min(min(far.x, far.y), far.z);
  vec3 h = p + d * k;
  float seed = fHash(cell + n.xz * vec2(13.0, 29.0) + fSeed);
  vec3 tint = mix(vec3(0.86, 0.82, 0.74), mix(vec3(0.62, 0.7, 0.76), vec3(0.8, 0.66, 0.5), fract(seed * 7.0)), fract(seed * 3.0) * 0.7);
  vec3 c;
  if (k == far.z) {
    c = tint * (0.7 + 0.3 * h.y / hi.y);
    // a door, a shelf or a picture on the far wall
    float what = fract(seed * 11.0), u = h.x / hi.x;
    if (what < 0.4) c *= 1.0 - 0.45 * step(abs(u - 0.3 - what) - 0.14, 0.0) * step(h.y, 2.1);
    else if (what < 0.75) c *= 1.0 - 0.35 * step(abs(u - 0.5) - 0.3, 0.0) * step(abs(h.y - 1.5) - 0.5, 0.0) * step(0.5, fract(h.y * 2.6));
  } else if (k == far.y) {
    c = d.y > 0.0 ? vec3(0.9) * (0.75 + 0.25 * smoothstep(1.6, 0.2, length(h.xz - hi.xz * 0.5))) : tint * vec3(0.5, 0.46, 0.42);
  } else {
    c = tint * 0.82;
  }
  c *= mix(1.0, 0.5, h.z / hi.z);
  // some blinds are part drawn; they hide the room and glow when the light is on
  vec2 w = (f - fWin.xy) / fWin.zw;
  float b = fHash(cell + 7.7 + fSeed), drawn = b > 0.68 ? 0.15 + fract(b * 13.0) * 0.7 : 0.0;
  sun = 1.0;
  if (w.y > 1.0 - drawn) {
    c = vec3(0.8, 0.78, 0.72) * (0.84 + 0.16 * step(0.5, fract(w.y * fWin.w * fCell.y * 14.0)));
    sun = 2.6; // a blind hangs in the daylight; the room behind it does not
  }
  float on = step(fHash(cell * 1.7 + 3.1 + fSeed), fLit);
  lamp = on * (0.75 + 0.5 * fract(seed * 5.0)) * mix(vec3(1.0, 0.8, 0.56), vec3(0.8, 0.9, 1.0), step(0.74, fract(seed * 17.0)));
  return c;
}`;

/** Build the wall materials: f_curtain, f_brick and the rest. */
export function initFacades(world) {
  let seed = 11;
  for (const [name, k] of Object.entries(KINDS)) {
    const L = layers(), s = seed++;
    k.paint(L, k, rng(s));
    normals(L.hgt, k.metal ? 2.2 : 3.2);
    const tex = (g, srgb) => {
      const t = new THREE.CanvasTexture(g.canvas);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      return t;
    };
    const orm = tex(L.orm, false);
    const material = new THREE.MeshStandardMaterial({
      map: tex(L.col, true), normalMap: tex(L.hgt, false), roughnessMap: orm, metalnessMap: orm,
      vertexColors: true, roughness: 1, metalness: 1,
    });
    const [x, y, w, h] = k.win;
    const uniforms = {
      fCell: { value: new THREE.Vector3(CW, CH, k.depth) }, fWin: { value: new THREE.Vector4(x, 1 - y - h, w, h) },
      fLit: { value: k.lit }, fSee: { value: k.see }, fSeed: { value: s * 3.7 }, fNight: FACADE.night, fDay: FACADE.day,
    };
    material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = 'varying vec3 vFWorld;\nvarying vec3 vFNormal;\nvarying vec2 vFuv;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vFWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vFNormal = normal;\n vFuv = uv;',
      );
      sh.fragmentShader = 'varying vec3 vFWorld;\nvarying vec3 vFNormal;\nvarying vec2 vFuv;\nuniform vec3 fCell;\nuniform vec4 fWin;\nuniform float fLit, fSee, fSeed, fNight, fDay;\n' + ROOMS + '\n' + sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         if (texelRoughness.r > 0.5) {
           vec3 fLamp;
           float fSun;
           vec3 fC = fRoom(vFuv, vFWorld, normalize(vFNormal), fLamp, fSun);
           totalEmissiveRadiance += fC * (fSee * 0.3 * fDay * fSun + fLamp * fNight * 0.62);
         }
         diffuseColor.rgb *= 0.93 + 0.14 * fHash(floor(vFuv) + fSeed);`,
      );
    };
    world.materials['f_' + name] = { material, cast: true, receive: true, uv: true };
  }
}
