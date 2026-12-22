import * as THREE from 'three';
import { CURB } from './layout.js';
import { hdr } from '../core/util.js';
import { CW, CH } from './facades.js';
import { tree, bench, lightPool } from './props.js';
import { staticCar, CAR_STYLES, CAR_COLORS } from '../entities/car.js';

export const PAVING = 0xbdb9b0, LAWN = 0x6fa64c, PLAZA = 0xcbc5b8, CONCRETE = 0x8d8a84;

/** Four walls, mapped so every wall shows a whole number of windows. */
function wallsGeo(w, h, d, r) {
  const P = [], N = [], U = [];
  // texture coordinates count window bays, starting from a random bay so no two buildings match
  const u0 = r.int(0, 40), v0 = r.int(0, 40);
  const nv = Math.max(1, Math.round(h / CH));
  const face = (ax, az, bx, bz, nx, nz, len) => {
    const nu = Math.max(1, Math.round(len / CW));
    P.push(ax, 0, az, bx, 0, bz, bx, h, bz, ax, 0, az, bx, h, bz, ax, h, az);
    for (let i = 0; i < 6; i++) N.push(nx, 0, nz);
    U.push(u0, v0, u0 + nu, v0, u0 + nu, v0 + nv, u0, v0, u0 + nu, v0 + nv, u0, v0 + nv);
  };
  const x = w / 2, z = d / 2;
  face(-x, z, x, z, 0, 1, w);
  face(x, z, x, -z, 1, 0, d);
  face(x, -z, -x, -z, 0, -1, w);
  face(-x, -z, -x, z, -1, 0, d);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}

/** A windowed box with a roof cap. Coordinates are in the builder's frame; y is the base. */
export function windowBox(world, x, y, z, w, h, d, kind, tint = 0xffffff, solid = true) {
  const b = world.b;
  b.geom(wallsGeo(w, h, d, world.rnd), x, y, z, tint, { mat: 'f_' + kind });
  b.box(x, y + h, z, w + 0.4, 0.45, d + 0.4, CONCRETE);
  if (solid) b.collider(x, y, z, w, h + 0.45, d);
}

/** The paved slab of a block, its street trees and the sidewalk loop people walk. */
export function blockBase(world, R, ground = null, trees = true) {
  const b = world.b;
  const w = R.x1 - R.x0, d = R.z1 - R.z0, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2;
  b.box(cx, -0.2, cz, w, 0.2 + CURB, d, PAVING, { solid: true });
  if (ground) b.box(cx, CURB, cz, w - 8, 0.02, d - 8, ground, { mat: 'decal' });
  if (trees) {
    // `trees` may name the kind to plant: Marisol's streets are lined with palms
    const kind = trees === true ? 'oak' : trees, s = kind === 'palm' ? 1.05 : 0.8;
    for (let t = 30; t < w - 20; t += 29.5) {
      tree(world, kind, R.x0 + t, R.z0 + 1.6, s, CURB);
      tree(world, kind, R.x0 + t, R.z1 - 1.6, s, CURB);
    }
    for (let t = 30; t < d - 20; t += 29.5) {
      tree(world, kind, R.x0 + 1.6, R.z0 + t, s, CURB);
      tree(world, kind, R.x1 - 1.6, R.z0 + t, s, CURB);
    }
  }
  const m = 2.7;
  world.walkLoops.push({
    y: CURB,
    pts: [{ x: R.x0 + m, z: R.z0 + m }, { x: R.x1 - m, z: R.z0 + m }, { x: R.x1 - m, z: R.z1 - m }, { x: R.x0 + m, z: R.z1 - m }],
  });
  return { cx, cz, w, d };
}

const snap = (v, s) => Math.max(s, Math.round(v / s) * s);

export function highrise(world, x, z, w, d, h, r, kind = null) {
  const b = world.b, y = CURB;
  kind = kind || r.pick(['curtain', 'curtain', 'bronze', 'teal', 'stone', 'ribbon']);
  const tint = r.pick([0xffffff, 0xe6eef5, 0xf5ece0, 0xdfe9e6]);
  // street level: a glazed lobby that glows after dark
  b.box(x, y, z, w + 3, 4.6, d + 3, 0x18212b, { mat: 'darkglass' });
  b.box(x, y + 4.6, z, w + 4.2, 0.5, d + 4.2, 0xd8d4cb);
  const glow = hdr(0xffcf8f, 0.5);
  b.box(x, y + 0.5, z + d / 2 + 1.53, w + 2, 3.5, 0.02, glow, { mat: 'night' });
  b.box(x, y + 0.5, z - d / 2 - 1.53, w + 2, 3.5, 0.02, glow, { mat: 'night' });
  b.box(x + w / 2 + 1.53, y + 0.5, z, 0.02, 3.5, d + 2, glow, { mat: 'night' });
  b.box(x - w / 2 - 1.53, y + 0.5, z, 0.02, 3.5, d + 2, glow, { mat: 'night' });
  b.collider(x, y, z, w + 3, 5.1, d + 3);
  b.collider(x, y, z, w, h + 5, d);
  let yy = y + 5.1, ww = w, dd = d, left = h;
  const tiers = r.chance(0.55) ? r.int(2, 3) : 1;
  for (let t = 0; t < tiers; t++) {
    const th = t === tiers - 1 ? left : snap(left * r.range(0.45, 0.65), CH);
    windowBox(world, x, yy, z, ww, th, dd, kind, tint, false);
    yy += th;
    left -= th;
    ww = Math.max(9, ww - r.pick([3, 6]));
    dd = Math.max(9, dd - r.pick([3, 6]));
  }
  ww += 3;
  dd += 3;
  // rooftop plant, mast and beacon
  b.box(x + r.range(-2, 2), yy + 0.45, z + r.range(-2, 2), ww * 0.45, 2.4, dd * 0.4, 0x9a968f);
  b.box(x - ww * 0.28, yy + 0.45, z + dd * 0.28, 2.6, 1.4, 2.6, 0x7d7a74);
  if (h > 70) {
    const mh = r.range(10, 24);
    b.cyl(x, yy + 0.45, z, 0.16, mh, 0xb9bec6, { seg: 6, mat: 'metal', top: 0.05 });
    b.ball(x, yy + 0.6 + mh, z, 0.4, hdr(0xff3524, 4), { mat: 'night', detail: 0 });
  }
  if (r.chance(0.6)) {
    const c = hdr(r.pick([0x7fd6ff, 0xffb677, 0xff7f9a, 0xa5ffc0, 0xfff1c9]), 1.5);
    b.box(x, yy - 0.5, z + dd / 2 + 0.24, ww + 0.5, 0.5, 0.03, c, { mat: 'night' });
    b.box(x, yy - 0.5, z - dd / 2 - 0.24, ww + 0.5, 0.5, 0.03, c, { mat: 'night' });
    b.box(x + ww / 2 + 0.24, yy - 0.5, z, 0.03, 0.5, dd + 0.5, c, { mat: 'night' });
    b.box(x - ww / 2 - 0.24, yy - 0.5, z, 0.03, 0.5, dd + 0.5, c, { mat: 'night' });
  }
}

export function pocketPark(world, x, z, size) {
  const b = world.b;
  b.box(x, CURB, z, size, 0.03, size, LAWN, { mat: 'decal' });
  b.box(x, CURB, z, size, 0.035, 3, PLAZA, { mat: 'mark' });
  b.box(x, CURB, z, 3, 0.035, size, PLAZA, { mat: 'mark' });
  b.cyl(x, CURB, z, 3.2, 0.5, 0xb5b0a6, { seg: 16 });
  b.cyl(x, CURB + 0.5, z, 2.8, 0.03, 0x4fa8c8, { seg: 16, mat: 'water' });
  b.collider(x, CURB, z, 6, 0.6, 6);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    tree(world, 'oak', x + dx * size * 0.3, z + dz * size * 0.3, 1.05, CURB);
    bench(world, x + dx * 5.5, CURB, z + dz * 2.4, dx > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
}

export function downtownBlock(world, R, tall, r) {
  const { cx, cz } = blockBase(world, R, PLAZA);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = cx + sx * 27.5, lz = cz + sz * 27.5;
      if (r.chance(0.13)) pocketPark(world, lx, lz, 40);
      else highrise(world, lx, lz, snap(r.range(26, 39), CW), snap(r.range(26, 39), CW), snap(tall * r.range(0.5, 1), CH), r);
    }
  }
}

// ---------------------------------------------------------------- houses

function gableGeo(w, d, h) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
}

/** A framed window on a wall. face: 0 front (+z), 1 right (+x), 2 back, 3 left. */
export function windowAt(world, x, y, z, w, h, face, lit = 0.5) {
  const b = world.b, alongX = face % 2 === 0, out = face === 0 || face === 1 ? 1 : -1;
  const put = (grow, off, thick, color, mat) => {
    const ox = alongX ? 0 : out * off, oz = alongX ? out * off : 0;
    b.box(x + ox, y - grow, z + oz, alongX ? w + grow * 2 : thick, h + grow * 2, alongX ? thick : w + grow * 2, color, { mat });
  };
  put(0.08, 0.01, 0.06, 0xf4f1ea);
  put(0, 0.03, 0.06, 0x16202b, 'darkglass');
  if (world.rnd() < lit) put(0, 0.075, 0.01, hdr(world.rnd() < 0.8 ? 0xffc77a : 0xcfe6ff, 1.25), 'night');
}

const WALLS = [0xf2ede4, 0xe9dcc4, 0xd3dce0, 0xdcbd9f, 0xb9654b, 0xa6b5a8, 0xe7c9b2, 0xf5f2ec];
const ROOFS = [0x5a4a42, 0x74402f, 0x3d4654, 0x7a4a3a, 0x444a50];
const DOORS = [0xb3261e, 0x23395d, 0x2f6b4f, 0xe2632a, 0x3a2a20, 0xf2c230];

/** A family house on its lot. Local frame: the front door faces +z. */
export function house(world, x, z, quarter, r) {
  const b = world.b;
  b.push(x, CURB + 0.02, z, quarter);
  const w = r.pick([9, 10.5, 12]), d = r.pick([8, 9]), floors = r.chance(0.55) ? 2 : 1, h = floors * 2.9 + 0.35;
  const wallC = r.pick(WALLS), roofC = r.pick(ROOFS);
  b.box(0, 0, 0, w, h, d, wallC, { solid: true });
  b.box(0, 0, 0, w + 0.2, 0.35, d + 0.2, 0x8f8a80);
  if (r.chance(0.78)) {
    const alongX = r.chance(0.5);
    b.geom(alongX ? gableGeo(d + 1, w + 1, 2.3) : gableGeo(w + 1, d + 1, 2.5), 0, h, 0, roofC, { ry: alongX ? Math.PI / 2 : 0 });
    b.box(w * 0.28, h + 0.6, -d * 0.2, 0.8, 2.2, 0.8, 0x8a5a48);
  } else {
    b.box(0, h, 0, w + 1.3, 0.3, d + 1.3, 0xe9e6df);
  }
  const dx = r.pick([-1, 1]) * w * 0.18;
  b.box(dx, 0.35, d / 2 + 0.03, 1.0, 2.1, 0.08, r.pick(DOORS));
  b.box(dx, 0, d / 2 + 0.8, 2.4, 0.3, 1.5, 0xa8a399, { solid: true });
  b.box(dx, 2.62, d / 2 + 0.75, 2.6, 0.12, 1.6, roofC);
  b.box(dx, 0, d / 2 + 6.4, 1.3, 0.02, 9.6, 0xb9b5ab, { mat: 'decal' });
  for (let f = 0; f < floors; f++) {
    const wy = 1.15 + f * 2.9;
    for (const sx of [-0.32, 0.32]) {
      if (f > 0 || Math.abs(sx * w - dx) > 1.6) windowAt(world, sx * w, wy, d / 2, 1.3, 1.25, 0);
      windowAt(world, sx * w, wy, -d / 2, 1.3, 1.25, 2);
    }
    windowAt(world, -w / 2, wy, 0, 1.3, 1.25, 3);
    if (f > 0) windowAt(world, w / 2, wy, 0, 1.3, 1.25, 1);
  }
  // garage, drive, and sometimes the family car
  const gx = w / 2 + 1.9;
  b.box(gx, 0, -0.6, 3.8, 2.7, 6, wallC, { solid: true });
  b.box(gx, 2.7, -0.6, 4.1, 0.2, 6.3, 0xe9e6df);
  b.box(gx, 0.05, 2.43, 3.0, 2.2, 0.06, 0xdcd8cf);
  for (let k = 0; k < 4; k++) b.box(gx, 0.5 + k * 0.5, 2.47, 3.0, 0.03, 0.02, 0xb5b1a8);
  b.box(gx, 0, 8.2, 3.3, 0.02, 11.5, 0xa9a59c, { mat: 'decal' });
  if (r.chance(0.6)) staticCar(world, gx, 0, 6.5, r.chance(0.5) ? 0 : 2, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
  // garden
  for (const sx of [-1, 1]) b.box(sx * 17.2, 0, 0.5, 0.7, 1.1, 27, 0x3f7d3a, { solid: true });
  tree(world, r.pick(['oak', 'cypress', 'oak']), -w / 2 - 3.5, d / 2 + 5, r.range(0.8, 1.1), 0);
  tree(world, r.pick(['oak', 'pine']), r.range(-8, 8), -d / 2 - 7, r.range(0.9, 1.2), 0);
  tree(world, 'bush', dx + 2.2, d / 2 + 1.4, 1, 0);
  tree(world, 'bush', -w * 0.4, d / 2 + 1.2, 0.9, 0);
  b.box(dx - 1.6, 0, d / 2 + 11, 0.1, 1.0, 0.1, 0x3a3d42);
  b.box(dx - 1.6, 1.0, d / 2 + 11, 0.5, 0.26, 0.24, r.pick(DOORS));
  if (r.chance(0.3)) {
    b.box(-3, 0, -d / 2 - 9, 7.4, 0.14, 4.4, 0xd9d4c8);
    b.box(-3, 0.14, -d / 2 - 9, 6.6, 0.02, 3.6, 0x3fb4d0, { mat: 'water' });
    b.collider(-3, 0, -d / 2 - 9, 7.4, 0.6, 4.4);
  }
  lightPool(b, dx, 0.33, d / 2 + 0.9, 3.2, 0xffc77a, 0.5);
  b.pop();
}

export function residentialBlock(world, R, r) {
  blockBase(world, R, LAWN);
  for (let k = 0; k < 3; k++) {
    const x = R.x0 + 4 + (k + 0.5) * ((R.x1 - R.x0 - 8) / 3);
    house(world, x, R.z0 + 20, 2, r);
    house(world, x, R.z1 - 20, 0, r);
  }
}

// ---------------------------------------------------------------- apartments

export function apartmentSlab(world, x, z, w, d, floors, kind, tint = 0xffffff) {
  const b = world.b, h = floors * CH, y = CURB;
  windowBox(world, x, y, z, w, h, d, kind, tint);
  const alongX = w >= d;
  const len = alongX ? w : d, bays = Math.floor(len / 6);
  for (let f = 1; f < floors; f++) {
    for (let k = 0; k < bays; k++) {
      if ((k + f) % 2) continue;
      const t = -len / 2 + (k + 0.5) * (len / bays);
      for (const s of [-1, 1]) {
        const off = (alongX ? d : w) / 2 + 0.7;
        const bx = alongX ? x + t : x + s * off, bz = alongX ? z + s * off : z + t;
        b.box(bx, y + f * CH - 0.1, bz, alongX ? 3.2 : 1.4, 0.14, alongX ? 1.4 : 3.2, 0xdedad2);
        b.box(alongX ? bx : bx + s * 0.68, y + f * CH, alongX ? bz + s * 0.68 : bz, alongX ? 3.2 : 0.05, 1.0, alongX ? 0.05 : 3.2, 0xa8d4e2, { mat: 'glass' });
      }
    }
  }
  b.box(x, y + h + 0.45, z, Math.min(w, d) * 0.4, 1.8, Math.min(w, d) * 0.4, 0x9a968f);
  // entrance canopy
  const ex = alongX ? x : x - w / 2 - 1, ez = alongX ? z + d / 2 + 1 : z;
  b.box(ex, y + 2.8, ez, alongX ? 5 : 2.2, 0.16, alongX ? 2.2 : 5, 0x30343b);
  lightPool(b, ex, y + 0.03, ez, 4, 0xffd7a0, 0.45);
}

export function apartmentBlock(world, R, r) {
  const { cx, cz } = blockBase(world, R, LAWN);
  const kinds = ['brick', 'white', 'ribbon', 'stone'];
  apartmentSlab(world, cx, R.z0 + 20, 72, 15, r.int(6, 9), r.pick(kinds));
  apartmentSlab(world, cx, R.z1 - 20, 72, 15, r.int(5, 8), r.pick(kinds));
  apartmentSlab(world, R.x1 - 20, cz, 15, 36, r.int(7, 11), r.pick(kinds));
  // shared courtyard: play area, benches, a row of parked cars
  playground(world, cx - 8, cz);
  for (let k = 0; k < 5; k++) tree(world, r.pick(['oak', 'cypress']), cx - 34 + r.range(-6, 40), cz + r.range(-12, 12), r.range(0.9, 1.25), CURB);
  bench(world, cx + 6, CURB, cz - 9, 0);
  bench(world, cx - 20, CURB, cz + 9, Math.PI);
  world.b.box(R.x0 + 14, CURB, cz, 12, 0.03, 44, 0x4a4d53, { mat: 'decal' });
  for (let k = 0; k < 6; k++) {
    if (r.chance(0.75)) staticCar(world, R.x0 + 14, CURB + 0.03, cz - 17 + k * 6.6, 1, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
    world.b.box(R.x0 + 14, CURB + 0.02, cz - 20.3 + k * 6.6, 5, 0.012, 0.14, 0xe9e5d6, { mat: 'mark' });
  }
}

export function playground(world, x, z) {
  const b = world.b, y = CURB;
  b.box(x, y, z, 12, 0.03, 9, 0xd9b36c, { mat: 'decal' });
  // swings
  for (const sx of [-1.6, 1.6]) {
    b.cyl(x - 3 + sx, y, z - 2, 0.06, 2.4, 0xe2632a, { seg: 6, rot: [0, 0, sx > 0 ? 0.25 : -0.25] });
  }
  b.box(x - 3, y + 2.3, z - 2, 3.6, 0.1, 0.1, 0xe2632a);
  for (const sx of [-0.6, 0.6]) {
    b.box(x - 3 + sx, y + 0.5, z - 2, 0.5, 0.05, 0.22, 0x23395d);
    b.box(x - 3 + sx - 0.22, y + 0.5, z - 2, 0.02, 1.8, 0.02, 0x8a8f96);
    b.box(x - 3 + sx + 0.22, y + 0.5, z - 2, 0.02, 1.8, 0.02, 0x8a8f96);
  }
  // slide
  b.box(x + 3, y, z + 1.5, 1.4, 1.7, 1.4, 0x2a8fb8, { solid: true });
  b.box(x + 4.9, y + 0.75, z + 1.5, 3.0, 0.08, 0.9, 0xf2c230, { rot: [0, 0, -0.52] });
  b.cyl(x - 1, y, z + 2.5, 1.4, 0.3, 0xb3261e, { seg: 12 });
}
