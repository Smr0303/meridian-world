import * as THREE from 'three';
import { Builder } from '../core/builder.js';
import { clamp, damp, lerp, hdr, angleDelta } from '../core/util.js';
import { POOL } from '../world/props.js';
import { SEA } from '../world/layout.js';

// side profiles as [z, y] pairs, nose toward +z
const STYLES = {
  sedan: {
    w: 1.8, cabW: 1.5, wr: 0.33, wz: 1.36, wx: 0.8, front: 2.24, rear: -2.24, ly: 0.68,
    body: [[-2.15, 0.32], [2.15, 0.32], [2.22, 0.6], [2.05, 0.8], [0.95, 0.94], [-1.4, 0.97], [-2.12, 0.9], [-2.22, 0.6]],
    cabin: [[-1.45, 0.95], [0.98, 0.92], [0.3, 1.4], [-0.85, 1.42]],
    roof: [-0.28, 1.4, 1.2],
  },
  hatch: {
    w: 1.74, cabW: 1.46, wr: 0.32, wz: 1.22, wx: 0.78, front: 2.02, rear: -2.0, ly: 0.7,
    body: [[-1.93, 0.32], [1.93, 0.32], [2.0, 0.62], [1.82, 0.84], [0.9, 0.97], [-1.9, 1.0], [-1.98, 0.62]],
    cabin: [[-1.88, 0.98], [0.92, 0.95], [0.25, 1.46], [-1.5, 1.48]],
    roof: [-0.62, 1.46, 1.8],
  },
  suv: {
    w: 1.92, cabW: 1.62, wr: 0.39, wz: 1.42, wx: 0.86, front: 2.36, rear: -2.36, ly: 0.9,
    body: [[-2.3, 0.42], [2.3, 0.42], [2.34, 0.8], [2.16, 1.04], [1.0, 1.13], [-2.26, 1.16], [-2.34, 0.8]],
    cabin: [[-2.24, 1.14], [1.02, 1.11], [0.45, 1.7], [-2.02, 1.72]],
    roof: [-0.78, 1.7, 2.5],
  },
  roadster: {
    w: 1.86, wr: 0.34, wz: 1.36, wx: 0.84, front: 2.24, rear: -2.14, ly: 0.6, open: true,
    body: [[-2.05, 0.3], [2.12, 0.3], [2.22, 0.5], [2.08, 0.68], [0.85, 0.84], [-0.6, 0.86], [-0.78, 0.99], [-1.9, 0.93], [-2.12, 0.66]],
  },
  // a rear-engined coupé: low nose, a round roof that falls all the way to the tail
  coupe: {
    w: 1.84, cabW: 1.5, wr: 0.34, wz: 1.24, wx: 0.82, front: 2.2, rear: -2.2, ly: 0.62,
    body: [[-2.12, 0.3], [2.1, 0.3], [2.2, 0.5], [2.08, 0.66], [0.9, 0.82], [-1.1, 0.9], [-1.95, 0.84], [-2.2, 0.56]],
    cabin: [[-1.75, 0.86], [0.85, 0.8], [0.15, 1.24], [-0.55, 1.27]],
    roof: [-0.2, 1.24, 0.72],
  },
  // mid-engined and very low, a wedge from nose to tail
  super: {
    w: 1.96, cabW: 1.52, wr: 0.35, wz: 1.36, wx: 0.88, front: 2.3, rear: -2.2, ly: 0.5,
    body: [[-2.15, 0.28], [2.2, 0.28], [2.3, 0.42], [2.1, 0.56], [0.7, 0.74], [-0.9, 0.9], [-2.05, 0.92], [-2.2, 0.6]],
    cabin: [[-0.95, 0.88], [0.75, 0.72], [0.05, 1.12], [-0.6, 1.14]],
    roof: [-0.28, 1.12, 0.62], wing: true,
  },
  // long bonnet, short deck, a big engine up front
  muscle: {
    w: 1.9, cabW: 1.52, wr: 0.36, wz: 1.45, wx: 0.84, front: 2.45, rear: -2.4, ly: 0.66,
    body: [[-2.35, 0.34], [2.38, 0.34], [2.45, 0.62], [2.3, 0.84], [0.55, 0.92], [-1.5, 0.94], [-2.35, 0.88], [-2.42, 0.6]],
    cabin: [[-1.6, 0.92], [0.5, 0.9], [-0.1, 1.32], [-1.0, 1.34]],
    roof: [-0.55, 1.32, 0.88], stripe: true,
  },
  // two wheels: the rider sits in the open and the whole machine leans into a corner
  bike: {
    bike: true, open: true, w: 0.7, wr: 0.33, wz: 0.72, wx: 0.05, front: 1.02, rear: -1.0, ly: 0.86,
    rad: 0.55, half: 0.62, seat: [0, 0.66, -0.3],
  },
  // the army's troop carrier: a square cab and a canvas cover over the bed
  truck: {
    truck: true, w: 2.36, wr: 0.52, wz: 1.95, wx: 1.02, front: 3.25, rear: -3.2, ly: 1.12, rad: 1.25, half: 1.8, top: 2.7,
    seat: [0.5, 1.15, 0.9],
    body: [[-3.2, 0.62], [3.25, 0.62], [3.3, 1.3], [3.1, 1.42], [1.7, 1.48], [1.7, 1.2], [-3.2, 1.2]],
  },
};
// what each car is called and how it goes: power in m/s², top speed in m/s, grip in m/s² of sideways pull
export const CARS = {
  sedan: { name: 'Sedan', power: 7.5, top: 42, grip: 17 },
  hatch: { name: 'Hatchback', power: 7, top: 39, grip: 17.5 },
  suv: { name: 'SUV', power: 6.8, top: 40, grip: 16 },
  roadster: { name: 'Halyard Roadster', power: 9, top: 50, grip: 20 },
  coupe: { name: 'Kestrel GT', power: 10.5, top: 60, grip: 22 },
  super: { name: 'Vento S', power: 12.5, top: 72, grip: 23.5 },
  muscle: { name: 'Brawler V8', power: 10.5, top: 56, grip: 17.5 },
  bike: { name: 'Sirocco 750', power: 14.5, top: 66, grip: 25 },
};
export const CAR_STYLES = ['sedan', 'hatch', 'suv'];
export const CAR_COLORS = [0xd9dde2, 0x1d2228, 0x8a9199, 0xb3261e, 0x1f4e8c, 0xf2c230, 0x2f6b4f, 0xe9e4d8, 0x5b3a8c, 0x2a8fb8];

const cache = new Map();
function extrude(pts, width, bevel = 0.05) {
  const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(sh, {
    depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2,
  });
  g.translate(0, 0, -(width - 2 * bevel) / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}
function geos(style) {
  let g = cache.get(style);
  if (!g) {
    const S = STYLES[style];
    g = { body: extrude(S.body, S.w), cabin: S.cabin && extrude(S.cabin, S.cabW, 0.04) };
    cache.set(style, g);
  }
  return g;
}

let wheelCache = null;
function wheelGeo(materials) {
  if (wheelCache) return wheelCache;
  const mb = new Builder(null, materials, { chunked: false });
  const rot = [0, 0, Math.PI / 2];
  mb.cyl(0, -0.13, 0, 1, 0.26, 0x131519, { seg: 18, rot, mat: 'gloss' });
  mb.cyl(0, -0.14, 0, 0.6, 0.28, 0xc2c7cf, { seg: 10, rot, mat: 'gloss' });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283;
    mb.box(0, Math.cos(a) * 0.34 - 0.06, Math.sin(a) * 0.34, 0.3, 0.12, 0.12, 0x2a2d33, { mat: 'gloss' });
  }
  wheelCache = mb.build(new THREE.Group())[0].geometry;
  wheelCache.userData.shared = true; // every wheel in the game uses this one geometry
  return wheelCache;
}

export function initCarMaterials(materials) {
  materials.headlight = { material: new THREE.MeshBasicMaterial({ vertexColors: true }) };
  materials.taillight = { material: new THREE.MeshBasicMaterial({ vertexColors: true }) };
}

/** Emit a car at the builder's origin, nose toward +z. `lit` uses the live head/tail lamp materials. */
export function addCarParts(b, style, color, lit) {
  const S = STYLES[style], G = geos(style);
  b.add(G.body, color, 'paint');
  if (G.cabin) {
    b.add(G.cabin, 0x0f141b, 'darkglass');
    b.box(0, S.roof[1], S.roof[0], S.cabW - 0.1, 0.07, S.roof[2], color, { mat: 'paint' });
  }
  b.box(0, 0.3, S.front - 0.03, S.w - 0.16, 0.2, 0.1, 0x191b1f);
  b.box(0, 0.3, S.rear + 0.03, S.w - 0.16, 0.2, 0.1, 0x191b1f);
  for (const sx of [-1, 1]) {
    b.box(sx * (S.w / 2 - 0.3), S.ly, S.front, 0.38, 0.13, 0.07, lit ? 0xffffff : 0xdfe6ee, { mat: lit ? 'headlight' : 'gloss' });
    b.box(sx * (S.w / 2 - 0.28), S.ly + 0.12, S.rear, 0.4, 0.1, 0.07, lit ? 0xffffff : 0x8c1c18, { mat: lit ? 'taillight' : 'gloss' });
  }
  if (lit) b.geom(POOL, 0, 0.06, S.front + 5.2, hdr(0xfff0d2, 0.17), { mat: 'night', scale: [2.7, 1, 5.6] });
  if (S.wing) {
    b.box(0, 1.08, S.rear + 0.28, S.w - 0.2, 0.035, 0.34, 0x15171b);
    for (const sx of [-0.62, 0.62]) b.box(sx, 0.9, S.rear + 0.3, 0.05, 0.2, 0.22, 0x15171b);
  }
  if (S.stripe) for (const sx of [-0.2, 0.2]) b.box(sx, 0.925, 1.4, 0.2, 0.012, 1.8, 0xf4f1ea, { mat: 'paint', rot: [0.045, 0, 0] });
  if (S.truck) {
    const canvas = 0x59603f, dark = 0x17191d;
    b.box(0, 1.2, 1.05, 2.2, 1.25, 1.4, color, { mat: 'paint' }); // the cab
    b.box(0, 1.72, 1.76, 1.9, 0.6, 0.04, 0x0f141b, { mat: 'darkglass' });
    for (const sx of [-1, 1]) b.box(sx * 1.105, 1.78, 1.1, 0.03, 0.5, 0.8, 0x0f141b, { mat: 'darkglass' });
    b.box(0, 2.45, 1.05, 2.26, 0.06, 1.46, dark);
    b.box(0, 1.2, -1.43, 2.3, 0.45, 3.45, canvas); // the bed, then its cover
    b.geom(new THREE.CylinderGeometry(1, 1, 1, 12, 1, false, Math.PI / 2, Math.PI), 0, 1.65, -1.43, canvas, { rot: [Math.PI / 2, 0, 0], scale: [1.15, 3.45, 0.85] });
    for (const sx of [-1, 1]) b.box(sx * 1.12, 0.62, 1.5, 0.12, 0.45, 1.2, dark); // mudguards
    b.box(0, 0.5, 3.3, 2.4, 0.3, 0.14, dark);
    b.box(0, 1.4, 3.32, 1.4, 0.22, 0.05, dark); // grille
    b.box(0.6, 1.36, 3.34, 0.36, 0.2, 0.02, 0xe9e4d6, { mat: 'paint' }); // a white plate on the grille
  }
  if (S.open) {
    const tan = 0x9a623c, dark = 0x17191d;
    b.box(0, 0.855, 0.06, 1.42, 0.02, 1.22, dark);
    b.box(0, 0.86, 0.72, 1.44, 0.13, 0.26, dark);
    for (const sx of [-0.38, 0.38]) {
      b.box(sx, 0.84, -0.42, 0.5, 0.46, 0.14, tan, { rot: [-0.2, 0, 0] });
      b.box(sx, 1.26, -0.5, 0.26, 0.16, 0.1, tan);
      b.box(sx, 0.97, -0.78, 0.46, 0.2, 0.34, color, { mat: 'paint' });
    }
    const wheel = new THREE.TorusGeometry(0.17, 0.022, 6, 16);
    b.geom(wheel, 0.38, 1.02, 0.52, dark, { rot: [-0.45, 0, 0] });
    b.box(0, 0.88, 0.95, 1.5, 0.44, 0.035, 0xbfe0ee, { rot: [-0.55, 0, 0], mat: 'glass' });
    b.box(0, 1.25, 0.84, 1.54, 0.035, 0.05, dark, { rot: [-0.55, 0, 0] });
    for (const sx of [-0.8, 0.8]) b.box(sx, 0.92, 0.72, 0.18, 0.1, 0.08, color, { mat: 'paint' });
    b.box(0, 0.94, -2.0, 1.5, 0.05, 0.22, dark);
  }
}

/** Patrol-car trim: a dark band along the doors and a light bar on the roof. */
function addPoliceParts(b, S, bar) {
  for (const sx of [-1, 1]) b.box(sx * (S.w / 2 + 0.004), 0.5, -0.1, 0.02, 0.34, 2.5, 0x1f2c4d, { mat: 'paint' });
  b.box(0, S.roof[1] + 0.07, S.roof[0] + 0.1, 1.2, 0.07, 0.34, 0x1b1d22);
  if (!bar) return;
  b.box(-0.34, S.roof[1] + 0.14, S.roof[0] + 0.1, 0.46, 0.11, 0.26, 0x7a1512, { mat: 'gloss' });
  b.box(0.34, S.roof[1] + 0.14, S.roof[0] + 0.1, 0.46, 0.11, 0.26, 0x14246e, { mat: 'gloss' });
}

export function staticCar(world, x, y, z, quarter, style, color, police = false) {
  const b = world.b, S = STYLES[style];
  b.push(x, y, z, quarter);
  addCarParts(b, style, color, false);
  if (police) addPoliceParts(b, S, true);
  const wg = wheelGeo(world.materials);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.geom(wg, sx * S.wx, S.wr, sz * S.wz, 0xffffff, { mat: 'gloss', scale: [1, S.wr, S.wr] });
  }
  b.collider(0, 0, 0, S.w, 1.3, S.front * 2);
  b.pop();
}

/** A motorbike: everything, wheels included, hangs from `body` so that it can lean as one. */
function createBikeMesh(materials, color) {
  const S = STYLES.bike;
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const dark = 0x17191d, steel = 0xc2c7cf;
  const mb = new Builder(null, materials, { chunked: false });
  mb.box(0, 0.3, 0.02, 0.26, 0.36, 0.62, 0x2a2d33, { mat: 'metal' }); // engine
  mb.box(0, 0.26, 0.02, 0.3, 0.12, 0.46, dark);
  mb.ball(0, 0.86, 0.2, 0.2, color, { scale: [1.0, 0.82, 1.75], detail: 2, mat: 'paint' }); // tank
  mb.box(0, 0.78, -0.4, 0.25, 0.09, 0.52, dark); // seat
  mb.box(0, 0.8, -0.78, 0.2, 0.13, 0.34, color, { mat: 'paint', rot: [-0.22, 0, 0] });
  mb.ball(0, 0.9, 0.66, 0.2, color, { scale: [1.05, 1.15, 1.25], detail: 2, mat: 'paint' }); // fairing
  mb.box(0, 1.02, 0.66, 0.3, 0.22, 0.03, 0x9fd0e0, { mat: 'glass', rot: [-0.75, 0, 0] });
  mb.box(0, 0.5, -0.5, 0.07, 0.07, 0.62, dark, { rot: [0.12, 0, 0] }); // swing arm
  mb.cyl(-0.17, 0.4, -0.52, 0.05, 0.62, steel, { seg: 8, mat: 'metal', rot: [Math.PI / 2 - 0.16, 0, 0] });
  mb.box(0, 0.44, -0.1, 0.4, 0.035, 0.1, steel, { mat: 'metal' }); // foot pegs
  mb.box(0, 0.86, 0.9, 0.17, 0.08, 0.04, 0xffffff, { mat: 'headlight' });
  mb.box(0, 0.83, -0.95, 0.13, 0.05, 0.03, 0xffffff, { mat: 'taillight' });
  mb.geom(POOL, 0, 0.06, S.front + 4.6, hdr(0xfff0d2, 0.15), { mat: 'night', scale: [1.7, 1, 5] });
  mb.build(body);
  const wg = wheelGeo(materials), wheels = [];
  const wheel = (parent) => {
    const w = new THREE.Mesh(wg, materials.gloss.material);
    w.scale.set(0.5, S.wr, S.wr);
    w.castShadow = true;
    parent.add(w);
    wheels.push(w);
  };
  // the front wheel, the forks and the bars all turn together
  const pivot = new THREE.Group();
  pivot.position.set(0, S.wr, S.wz);
  body.add(pivot);
  wheel(pivot);
  const fb = new Builder(null, materials, { chunked: false });
  for (const sx of [-0.085, 0.085]) fb.cyl(sx, -0.035, -0.16, 0.026, 0.78, steel, { seg: 6, mat: 'metal', rot: [-0.42, 0, 0] });
  fb.box(0, 0.7, -0.32, 0.62, 0.035, 0.035, dark);
  for (const sx of [-0.31, 0.31]) fb.box(sx, 0.69, -0.33, 0.11, 0.05, 0.05, 0x101114);
  for (const sx of [-0.2, 0.2]) fb.box(sx, 0.74, -0.3, 0.02, 0.1, 0.02, steel, { mat: 'metal' }); // mirrors' stalks
  for (const sx of [-0.2, 0.2]) fb.box(sx, 0.83, -0.3, 0.11, 0.06, 0.015, dark);
  fb.box(0, 0.33, 0, 0.13, 0.03, 0.5, color, { mat: 'paint' }); // mudguard
  fb.build(pivot);
  const rear = new THREE.Group();
  rear.position.set(0, S.wr, -S.wz);
  body.add(rear);
  wheel(rear);
  return { group, body, wheels, pivots: [pivot], S };
}

/** A drivable or self-driving car: a group with a tilting body and four turning wheels. */
export function createCarMesh(materials, style, color, police = false) {
  const S = STYLES[style];
  if (S.bike) return createBikeMesh(materials, color);
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const mb = new Builder(null, materials, { chunked: false });
  addCarParts(mb, style, color, true);
  if (police) addPoliceParts(mb, S, false);
  mb.build(body);
  const wg = wheelGeo(materials), wheels = [], pivots = [];
  for (const sz of [1, -1]) {
    for (const sx of [1, -1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * S.wx, S.wr, sz * S.wz);
      const w = new THREE.Mesh(wg, materials.gloss.material);
      w.scale.set(1, S.wr, S.wr);
      w.castShadow = true;
      pivot.add(w);
      group.add(pivot);
      wheels.push(w);
      if (sz > 0) pivots.push(pivot);
    }
  }
  return { group, body, wheels, pivots, S };
}

const _p = new THREE.Vector3();

// ------------------------------------------------------------ thrown, rolled and overturned
const FALL = 15; // what a thrown car falls at, a little more than the truth so it does not float
const POSES = [-Math.PI, -Math.PI / 2, 0, Math.PI / 2, Math.PI];

/** The lowest point of a car's box, relative to its origin, for a given pitch and roll. */
function lowest(S, pitch, roll) {
  const sr = Math.sin(roll), cr = Math.cos(roll), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const hw = S.w / 2, top = S.top || (S.roof ? S.roof[1] + 0.07 : 1.0);
  let min = Infinity;
  for (const x of [-hw, hw]) for (const y of [0.04, top]) for (const z of [S.rear, S.front]) {
    const h = (x * sr + y * cr) * cp - z * sp;
    if (h < min) min = h;
  }
  return min;
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * A roll rate that turns a car thrown upward at `vy` onto its side or its roof by the time it comes
 * down: `roof` is the chance of the roof. `side` is +1 or -1.
 */
export function rollFor(vy, side, roof = 0.45) {
  const air = Math.max(0.35, (2 * vy) / FALL), turn = (Math.random() < roof ? Math.PI : Math.PI / 2) + (Math.random() - 0.5) * 0.5;
  return (side * turn) / air;
}

/**
 * Send something car-shaped into the air: { S, yaw, pitch, roll, vx, vz } gains a climb and a spin.
 * spin: { p, r, y } in radians a second (nose, side, heading). It lands where it lands.
 */
export function throwCar(c, vx, vy, vz, spin) {
  c.air = { vy, wp: spin.p || 0, wr: spin.r || 0, wy: spin.y || 0, hits: 0 };
  c.settle = null;
  c.over = null;
  c.vx = vx;
  c.vz = vz;
  c.pitch ??= 0;
  c.roll ??= 0;
  c.group.rotation.order = 'YXZ';
}

/**
 * One step for a car that has been thrown or has come down off its wheels: it flies, bounces,
 * slides along walls, and comes to rest on its wheels, its side or its roof (`over` is then
 * null, or the roll it lies at). Returns true while it is not simply on its wheels.
 */
export function tumble(c, pos, dt, ph) {
  const S = c.S;
  if (c.air) {
    const a = c.air;
    a.vy -= FALL * dt;
    pos.x += c.vx * dt;
    pos.y += a.vy * dt;
    pos.z += c.vz * dt;
    c.pitch += a.wp * dt;
    c.roll += a.wr * dt;
    c.yaw += a.wy * dt;
    // cars roll over sideways; end over end only a little
    if (Math.abs(c.pitch) > 0.7) a.wp -= Math.sign(c.pitch) * 9 * dt;
    _p.set(pos.x, pos.y, pos.z);
    if (ph.resolve(_p, S.rad || 1.1, 1.2, 0.3)) {
      const nx = _p.x - pos.x, nz = _p.z - pos.z, n = Math.hypot(nx, nz) || 1, vn = (c.vx * nx + c.vz * nz) / n;
      if (vn < 0) { c.vx -= (nx / n) * vn * 1.4; c.vz -= (nz / n) * vn * 1.4; }
      pos.x = _p.x;
      pos.z = _p.z;
      a.wy *= 0.6;
    }
    const floor = ph.groundAt(pos.x, pos.z, pos.y + 0.8, 0.8), low = lowest(S, c.pitch, c.roll);
    if (pos.y + low <= floor && a.vy < 0) {
      pos.y = floor - low;
      c.land = Math.min(1, -a.vy / 10); // how hard it came down, for whoever is watching
      a.vy = -a.vy * 0.3;
      a.hits++;
      c.vx *= 0.72;
      c.vz *= 0.72;
      a.wp *= 0.5;
      a.wy *= 0.5;
      // striking the ground on an edge tips it on toward the nearest face
      const r = wrap(c.roll), near = POSES.reduce((p, q) => (Math.abs(q - r) < Math.abs(p - r) ? q : p));
      a.wr = a.wr * 0.55 + (near - r) * 3;
      if (a.vy < 2.4 || a.hits > 4) {
        c.air = null;
        c.settle = { roll: near, pitch: 0 };
        c.roll = r;
      }
    }
  } else if (c.settle) {
    const T = c.settle;
    c.roll = damp(c.roll, T.roll, 7, dt);
    c.pitch = damp(c.pitch, T.pitch, 7, dt);
    if (Math.abs(c.roll - T.roll) < 0.01 && Math.abs(c.pitch) < 0.01) {
      c.roll = T.roll;
      c.pitch = 0;
      c.settle = null;
      c.over = Math.abs(T.roll) < 0.1 ? null : T.roll;
    }
  }
  if (!c.air) {
    // on the ground: friction takes the slide out of it
    const v = Math.hypot(c.vx, c.vz), slow = Math.max(0, v - (c.over != null || c.settle ? 9 : 4) * dt);
    if (v > 1e-4) { c.vx *= slow / v; c.vz *= slow / v; }
    pos.x += c.vx * dt;
    pos.z += c.vz * dt;
    _p.set(pos.x, pos.y, pos.z);
    if (ph.resolve(_p, S.rad || 1.1, 1.2, 0.3)) { pos.x = _p.x; pos.z = _p.z; c.vx *= 0.5; c.vz *= 0.5; }
    pos.y = ph.groundAt(pos.x, pos.z, pos.y + 0.8, 0.8) - lowest(S, c.pitch, c.roll);
  }
  c.group.rotation.set(c.pitch, c.yaw, c.roll);
  for (const w of c.wheels) w.rotation.x += (c.air ? 9 : 2) * dt; // wheels left spinning in the air
  return !!c.air || !!c.settle || c.over != null;
}

/**
 * A car that is driven, by you or by whoever supplies { gas, turn, hand }.
 * It carries a real velocity, so when the tyres cannot hold the line it slides: brake the
 * rear wheels into a corner, steer against the slide and keep the power on to hold a drift.
 */
export class Car {
  constructor(world, x, z, yaw, { style = 'roadster', color = 0xe2632a, police = false, perf = null } = {}) {
    Object.assign(this, createCarMesh(world.materials, style, color, police));
    this.world = world;
    this.style = style;
    this.color = color;
    this.police = police;
    this.P = perf || CARS[style];
    this.name = this.P.name;
    this.loose = false; // the tail has been broken loose and is being held out
    this.hp = this.full = 100;
    this.flat = this.wheels.map(() => false);
    this.pos = this.group.position;
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.vx = 0;
    this.vz = 0;
    this.speed = 0; // along the car, signed
    this.spin = 0; // yaw rate
    this.slip = 0; // sideways speed, positive to the car's left
    this.drift = 0; // 0..1: how hard the tyres are sliding
    this.steer = 0;
    this.accel = 0;
    this.pitch = 0;
    this.roll = 0;
    this.bump = 0;
    this.air = null; // { vy, wp, wr, wy } while thrown
    this.settle = null; // coming to rest after a throw
    this.over = null; // the roll it lies at when overturned: on its side or its roof
    this.home = { x, z, yaw };
    this.seat = new THREE.Group();
    this.seat.position.set(...(this.S.seat || [0.38, 0.5, -0.3]));
    this.body.add(this.seat);
    this.group.rotation.order = 'YXZ';
    world.scene.add(this.group);
    this.place();
  }

  get kmh() {
    return Math.hypot(this.vx, this.vz) * 3.6;
  }

  reset() {
    this.pos.set(this.home.x, 0, this.home.z);
    this.yaw = this.home.yaw;
    this.vx = this.vz = this.speed = this.spin = this.slip = this.drift = 0;
    this.pitch = this.roll = 0;
    this.air = this.settle = this.over = null;
    this.loose = false;
    this.mend();
    this.place();
  }

  /** Thrown by a blast or a hard hit: off the ground with a spin (see throwCar). */
  launch(vx, vy, vz, spin) {
    throwCar(this, vx, vy, vz, spin);
  }

  /** On its side or its roof, or still in the air: it cannot be driven. */
  get upset() {
    return !!this.air || !!this.settle || this.over != null;
  }

  /** As new: full health, four good tyres. */
  mend() {
    this.hp = this.full = Math.max(100, this.full || 0);
    for (let i = 0; i < this.wheels.length; i++) if (this.flat[i]) this.pump(i, false);
  }

  /** Let the air out of a wheel (0 and 1 are the front pair, left then right), or put it back. */
  pump(i, flat) {
    if (i < 0 || i >= this.wheels.length || this.flat[i] === flat) return false;
    this.flat[i] = flat;
    const w = this.wheels[i], r = this.S.wr * (flat ? 0.8 : 1);
    w.scale.y = w.scale.z = r;
    if (!this.S.bike) w.parent.position.y = r;
    return true;
  }

  /** The wheel nearest a point given in the car's own frame (x to its left, z ahead), or -1 if none is close. */
  wheelAt(lx, ly, lz) {
    if (ly > this.S.wr * 2 + 0.12) return -1;
    let best = -1, bd = 0.62;
    for (let i = 0; i < this.wheels.length; i++) {
      const p = this.wheels[i].parent.position, d = Math.hypot(p.x - lx, p.z - lz);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /** How much of its health is left, 0..1. */
  get health() {
    return Math.max(0, this.hp) / (this.full || 100);
  }

  place() {
    this.pos.y = this.world.physics.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5, 0.4);
    this.group.rotation.set(this.pitch, this.yaw, this.roll);
  }

  /** ctl: { gas: -1..1, turn: -1..1 (positive left), hand: bool }, or null when nobody is driving. */
  update(dt, ctl) {
    const ph = this.world.physics;
    if (this.upset) {
      // thrown or overturned: the wheel and the pedals do nothing
      const x0 = this.pos.x, z0 = this.pos.z;
      tumble(this, this.pos, dt, ph);
      this.moved = Math.hypot(this.pos.x - x0, this.pos.z - z0);
      this.speed = this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw);
      this.slip = this.drift = this.accel = this.bump = this.spin = 0;
      this.grounded = !this.air;
      this.locked = false;
      this.inWater = ph.h(this.pos.x, this.pos.z) < SEA - 0.9;
      return;
    }
    const gas = ctl ? ctl.gas : 0, hand = !ctl || ctl.hand;
    let turn = ctl ? ctl.turn : 0;
    let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let vf = this.vx * fx + this.vz * fz, vl = this.vx * fz - this.vz * fx;
    const sp = Math.hypot(vf, vl);

    // what state she is in: a hurt engine gives less, flat tyres drag, pull and let go sooner, rain takes grip away
    if (this.hp > this.full) this.full = this.hp;
    const hurt = this.health, flats = this.flat, nf = flats.reduce((n, f) => n + (f ? 1 : 0), 0);
    const weak = (hurt < 0.25 ? 0.55 : hurt < 0.5 ? 0.85 : 1) * (1 - 0.13 * nf);
    const wet = this.world.weather?.wet ?? 0;
    if (nf && sp > 3) turn = clamp(turn + ((flats[0] ? 0.07 : 0) - (flats[1] ? 0.07 : 0)) * (this.S.bike ? 0 : 1), -1, 1);

    // engine, brakes and drag act along the car
    const P = this.P, G = P.grip * (1 - 0.3 * wet) * (1 - 0.1 * nf), top = P.top * (0.55 + 0.45 * weak);
    let a = 0;
    if (gas > 0) a = vf >= -0.2 ? P.power * weak * gas * (1 - (vf / top) ** 2) : 18;
    else if (gas < 0) a = vf > 0.4 ? -20 : -7 * (1 + vf / 10);
    else a = -Math.sign(vf) * 1.4;
    if (hand) a = -Math.sign(vf) * (ctl ? 7 : 24);
    a += 9.8 * Math.sin(this.pitch) * 0.7; // pitch is negative nose-up, so a climb pulls the car back
    a -= (0.0016 + 0.004 * nf) * vf * Math.abs(vf) + Math.sign(vf) * nf * 0.9;
    const before = vf;
    vf += a * dt;
    if ((gas === 0 || hand) && Math.sign(vf) !== Math.sign(before) && before !== 0) vf = 0;
    if (gas === 0 && Math.abs(vf) < 0.12) vf = 0;
    this.accel = damp(this.accel, (vf - before) / Math.max(dt, 1e-4), 8, dt);

    // the tyres hold the car in line. Sliding is something you ask for: the handbrake breaks the
    // tail loose, and power with the wheel turned keeps it out until you lift or straighten up
    const angle = Math.atan2(Math.abs(vl), Math.abs(vf) + 0.5);
    if (hand && ctl && sp > 6) this.loose = true;
    else if (this.loose && (angle < 0.1 || gas <= 0 || sp < 5)) this.loose = false;
    const loose = this.loose;
    // past about thirty degrees of slide the tyres bite again, so a held drift settles instead of spinning
    const deep = Math.max(0, angle - 0.5);
    const grip = sp < 3 ? 30 : hand && ctl ? 3.2 + deep * 16 : loose ? 5.4 + deep * 30 : G;
    vl += clamp(-vl, -grip * dt, grip * dt);

    // steering turns the car as fast as the front tyres allow; sliding, it comes round faster
    const fast = clamp(Math.abs(vf) / 40, 0, 1);
    const maxSteer = Math.max(lerp(0.58, 0.07, fast ** 0.7), loose ? 0.3 : 0);
    this.steer = damp(this.steer, turn * maxSteer, lerp(9, 5, fast), dt);
    const limit = (loose ? 17 : G * 0.94) / Math.max(sp, 3.5);
    let want = clamp((vf / 2.7) * Math.tan(this.steer), -limit, limit);
    if (sp > 4) want += clamp(vl * 0.05, -0.5, 0.5) * (1 - Math.abs(turn)); // left alone, the nose swings back toward the way it is going
    if (loose && sp > 4) want += clamp(vl * 0.07, -0.9, 0.9) * clamp(deep * 3, 0, 1); // and in a deep slide the car steers into it for you
    this.spin = damp(this.spin, want, loose ? 6 : 11, dt);

    this.vx = fx * vf + fz * vl;
    this.vz = fz * vf - fx * vl;
    this.yaw += this.spin * dt;
    fx = Math.sin(this.yaw);
    fz = Math.cos(this.yaw);
    const x0 = this.pos.x, z0 = this.pos.z;
    this.pos.x += this.vx * dt;
    this.pos.z += this.vz * dt;

    // two circles, front and rear, slide the car along whatever it touches
    const y = this.pos.y;
    let hit = false;
    const S = this.S, rad = S.rad || 1.0, half = S.half || 1.25;
    _p.set(this.pos.x + fx * half, y, this.pos.z + fz * half);
    hit = ph.resolve(_p, rad, 1.3, 0.38) || hit;
    const ax = _p.x, az = _p.z;
    _p.set(this.pos.x - fx * half, y, this.pos.z - fz * half);
    hit = ph.resolve(_p, rad, 1.3, 0.38) || hit;
    this.bump = 0;
    if (hit) {
      const nx = (ax + _p.x) / 2 - this.pos.x, nz = (az + _p.z) / 2 - this.pos.z, push = Math.hypot(nx, nz);
      this.pos.x += nx;
      this.pos.z += nz;
      const turned = angleDelta(this.yaw, Math.atan2(ax - _p.x, az - _p.z));
      this.yaw += turned;
      this.spin *= 0.5;
      if (push > 1e-4) {
        const vn = (this.vx * nx + this.vz * nz) / push;
        if (vn < 0) {
          this.vx -= (nx / push) * vn * 1.15;
          this.vz -= (nz / push) * vn * 1.15;
          this.bump = Math.min(1, -vn / 12);
        }
      }
      const k = Math.max(0, 1 - 2.5 * dt);
      this.vx *= k;
      this.vz *= k;
    }
    this.moved = Math.hypot(this.pos.x - x0, this.pos.z - z0);
    fx = Math.sin(this.yaw);
    fz = Math.cos(this.yaw);
    this.speed = this.vx * fx + this.vz * fz;
    this.slip = this.vx * fz - this.vz * fx;

    // sit on the ground and lean with the slope
    const g = ph.groundAt(this.pos.x, this.pos.z, y, 0.4);
    this.pos.y = g > y ? damp(y, g, 18, dt) : Math.max(g, y - 12 * dt);
    this.grounded = this.pos.y - g < 0.1;
    const h = ph.h;
    const hf = h(this.pos.x + fx * 1.4, this.pos.z + fz * 1.4), hb = h(this.pos.x - fx * 1.4, this.pos.z - fz * 1.4);
    const hl = h(this.pos.x + fz * 0.9, this.pos.z - fx * 0.9), hr = h(this.pos.x - fz * 0.9, this.pos.z + fx * 0.9);
    this.pitch = damp(this.pitch, -Math.atan2(hf - hb, 2.8), 8, dt);
    this.roll = damp(this.roll, Math.atan2(hl - hr, 1.8), 8, dt);
    this.group.rotation.set(this.pitch, this.yaw, this.roll);
    this.inWater = h(this.pos.x, this.pos.z) < SEA - 0.9;
    if (h(this.pos.x, this.pos.z) < SEA - 0.2) {
      const k = Math.max(0, 1 - 3 * dt);
      this.vx *= k;
      this.vz *= k;
    }
    const v = Math.hypot(this.vx, this.vz);
    this.drift = v > 5 ? clamp((Math.abs(this.slip) - 1.8) / 6, 0, 1) : 0;
    this.locked = hand && !!ctl && v > 3;

    // body lean and wheels
    const lat = this.speed * this.spin + this.slip * 1.5;
    // a car rolls out of the corner on its springs; a bike is laid into it
    const lean = S.bike ? clamp(-Math.atan2(this.speed * this.spin, 9.8) * 0.92 - this.slip * 0.03, -0.72, 0.72) : clamp(lat * 0.007, -0.09, 0.09);
    this.body.rotation.z = damp(this.body.rotation.z, lean, S.bike ? 8 : 6, dt);
    this.body.rotation.x = damp(this.body.rotation.x, clamp(-this.accel * 0.004, -0.05, 0.05), 6, dt);
    const front = this.pivots.length;
    for (let i = 0; i < this.wheels.length; i++) if (i < front || !this.locked) this.wheels[i].rotation.x += (this.speed / S.wr) * dt;
    for (const p of this.pivots) p.rotation.y = this.steer * (S.bike ? 0.7 : 1);

    // a hurt engine shows it: thin grey from under the bonnet at first, then thick and dark
    const fxs = this.world.fx;
    if (fxs && hurt < 0.5 && !this.wrecked && !(this.burn > 0) && this.group.visible && Math.random() < (hurt < 0.25 ? 26 : 9) * dt) {
      const nose = S.bike ? 0.3 : S.front * 0.72, dark = hurt < 0.25 ? 0.2 : 0.74;
      fxs.emit({ x: this.pos.x + fx * nose, y: this.pos.y + (S.bike ? 0.7 : 0.95), z: this.pos.z + fz * nose, vx: this.vx * 0.3 + (Math.random() - 0.5) * 0.6, vy: 1 + Math.random() * 0.9, vz: this.vz * 0.3 + (Math.random() - 0.5) * 0.6, life: 1.1 + Math.random() * 0.9, size: hurt < 0.25 ? 0.9 : 0.5, grow: 1.9, r: dark, g: dark, b: dark, a: hurt < 0.25 ? 0.55 : 0.3, drag: 1.2, lift: 0.9 });
    }
    // a rim on the road throws sparks
    if (fxs && nf && v > 9 && Math.random() < 14 * dt) {
      const i = flats.indexOf(true), p = this.wheels[i].parent.position;
      fxs.sparks(this.pos.x + fx * p.z + fz * p.x, this.pos.y + 0.06, this.pos.z + fz * p.z - fx * p.x, -fx, 0.4, -fz, 2);
    }
  }

  /** Put a rider into the riding position: call after the figure's own update, every frame they are aboard. */
  sit(c) {
    c.hips.position.y = 0.3;
    c.chest.rotation.set(0.42, 0, 0);
    c.head.rotation.x = -0.34;
    for (const [arm, s] of [[c.armL, 1], [c.armR, -1]]) {
      arm.a.rotation.set(-1.32, 0, s * 0.1); // solved so that the hands land on the grips
      arm.b.rotation.x = -0.05;
    }
    for (const [leg, s] of [[c.legL, 1], [c.legR, -1]]) {
      leg.a.rotation.set(-1.05, 0, s * 0.24);
      leg.b.rotation.x = 1.75;
    }
  }

  /** Undo what `sit` leaves behind that the figure does not reset by itself. */
  unsit(c) {
    c.legL.a.rotation.z = c.legR.a.rotation.z = 0;
  }
}

const CHARRED = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 1 });
/** Burn a car's body black, or give it its paint back. */
export function charCar(body, on) {
  body.traverse((m) => {
    if (!m.isMesh) return;
    if (on && !m.userData.paint) { m.userData.paint = m.material; m.material = CHARRED; }
    else if (!on && m.userData.paint) { m.material = m.userData.paint; m.userData.paint = null; }
  });
}
