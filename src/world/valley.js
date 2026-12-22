import * as THREE from 'three';
import { Builder, wall } from '../core/builder.js';
import { VALLEY, ROUTE9, TOWN, CANYON, LOOKOUT, VNODES, LOTS, onOpenRoad } from './layout.js';
import { hdr, rng } from '../core/util.js';
import { heightAt, meshHeightAt } from './terrain.js';
import { sign, bench, lampPost, lightPool } from './props.js';
import { house, windowAt } from './city.js';
import { staticCar, CAR_STYLES, CAR_COLORS } from '../entities/car.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const WOOD = 0x8a6a4a, DARKWOOD = 0x5a4030, TIN = 0xa9aeb2, DUST = 0xb9a57e, DIRT = 0xa98562, ROCK = 0xa85a3c, ROCK2 = 0x8c4a33, BARN = 0x9c3a2c, CREAM = 0xe9e0cc;
const MAIN = TOWN.z1, BACK = TOWN.z0; // Main Street and Back Street, both running east-west
const NF = MAIN - 12.8, SF = MAIN + 12.8; // where building fronts stand, north and south of Main Street
// ground that the scrub is kept off: the town, the farmyards and their fields, as [x0, x1, z0, z1]
const KEPT = [[TOWN.x0 - 6, TOWN.x1 + 12, BACK - 62, MAIN + 66], ...Object.values(LOTS).map((L) => [L.x0, L.x1, L.z0, L.z1])];

function gable(w, d, h) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
}

/** A building with a false front, a boardwalk and a porch roof. Local frame: the front faces +z. */
function front(world, x, z, quarter, w, d, h, name, o = {}) {
  const b = world.b, wallC = o.wall ?? 0xd8c7a8, trim = o.trim ?? DARKWOOD, rise = o.rise ?? 1.3, F = d / 2 + 0.2;
  b.push(x, 0, z, quarter);
  b.box(0, 0, 0, w, h, d, wallC, { solid: true });
  b.box(0, h, -0.4, w + 0.3, 0.22, d - 0.6, 0x6f6a62);
  b.box(0, 0, F - 0.15, w + 0.1, h + rise, 0.3, o.face ?? wallC); // the front stands taller than the roof behind it
  b.box(0, h + rise, F - 0.15, w + 0.4, 0.2, 0.5, trim);
  b.box(0, 0, F + 1.3, w, 0.18, 2.6, WOOD, { solid: true });
  b.box(0, 2.95, F + 1.3, w, 0.12, 2.9, trim, { rot: [0.1, 0, 0] });
  const posts = Math.max(2, Math.round(w / 4));
  for (let k = 0; k <= posts; k++) b.box(-w / 2 + 0.3 + (k * (w - 0.6)) / posts, 0.18, F + 2.45, 0.16, 2.65, 0.16, trim);
  const dx = o.door ?? 0;
  if (o.bay) {
    b.box(dx, 0.02, F + 0.02, 4.2, 3.0, 0.08, 0x4a4d53); // a roller door for a workshop
    for (let k = 0; k < 6; k++) b.box(dx, 0.4 + k * 0.45, F + 0.07, 4.2, 0.03, 0.02, 0x2f3237);
  } else b.box(dx, 0.18, F + 0.02, 1.1, 2.15, 0.08, o.doorC ?? 0x3a2a20);
  for (const sx of [-0.3, 0.3]) if (Math.abs(sx * w - dx) > (o.bay ? 3.2 : 1.5)) windowAt(world, sx * w, 1.1, F, Math.min(2.2, w * 0.2), 1.5, 0, 0.7);
  if (h > 5) for (const sx of [-0.28, 0, 0.28]) windowAt(world, sx * w, 4.2, F, 1.2, 1.5, 0, 0.5);
  sign(world, name, 0, h + rise - 0.72, F + 0.03, Math.min(w - 0.8, name.length * 0.5 + 1.4), 0.78, 0, { fg: o.fg ?? '#3a2a20', bg: o.bg, serif: o.serif ?? true, glow: o.glow ?? 1.2, track: 0.14, weight: 700 });
  lightPool(b, 0, 0.2, F + 1.6, Math.min(6, w * 0.45), 0xffc77a, 0.42);
  if (o.neon) b.box(0, h + rise - 1.25, F + 0.03, Math.min(w - 1.4, name.length * 0.5 + 0.8), 0.06, 0.06, hdr(o.neon, 3), { mat: 'night' });
  b.pop();
}

/** Post-and-rail fence round a rectangle, with a gap of `gate` metres in the middle of its south side. */
function fence(b, x0, z0, x1, z1, gate = 0) {
  const rail = (ax, az, cx, cz) => {
    const len = Math.hypot(cx - ax, cz - az), mx = (ax + cx) / 2, mz = (az + cz) / 2, alongX = az === cz;
    for (const y of [0.5, 0.95]) b.box(mx, y, mz, alongX ? len : 0.07, 0.09, alongX ? 0.07 : len, WOOD);
    for (let s = 0; s <= len + 0.01; s += len / Math.max(1, Math.round(len / 4))) b.box(alongX ? ax + s : ax, 0, alongX ? az : az + s, 0.14, 1.15, 0.14, DARKWOOD);
    b.collider(mx, 0, mz, alongX ? len : 0.2, 1.1, alongX ? 0.2 : len);
  };
  rail(x0, z0, x1, z0);
  rail(x0, z0, x0, z1);
  rail(x1, z0, x1, z1);
  if (gate) { const m = (x0 + x1) / 2; rail(x0, z1, m - gate / 2, z1); rail(m + gate / 2, z1, x1, z1); }
  else rail(x0, z1, x1, z1);
}

/** A ploughed field with its crop in rows running east-west. */
function field(b, x0, z0, x1, z1, crop) {
  KEPT.push([x0 - 3, x1 + 3, z0 - 3, z1 + 3]);
  b.box((x0 + x1) / 2, 0.02, (z0 + z1) / 2, x1 - x0, 0.012, z1 - z0, 0x8f6f4d, { mat: 'decal' });
  for (let z = z0 + 1.5, k = 0; z < z1 - 1; z += 3, k++) b.box((x0 + x1) / 2, 0.03, z, x1 - x0 - 2, 0.3, 1.2, k % 5 === 4 ? 0x8f6f4d : crop, { mat: k % 5 === 4 ? 'decal' : 'solid' });
}

function cattle(b, r, x0, z0, x1, z1, n) {
  for (let i = 0; i < n; i++) {
    const x = r.range(x0 + 3, x1 - 3), z = r.range(z0 + 3, z1 - 3), ry = r() * 6.283, c = r.pick([0x5a3d2a, 0x2a2420, 0xd9cdb8, 0x7a4a30]);
    const s = Math.sin(ry), k = Math.cos(ry), at = (lx, lz) => [x + lx * k + lz * s, z - lx * s + lz * k];
    b.box(x, 0.72, z, 0.75, 0.85, 2.0, c, { ry });
    const [hx, hz] = at(0, 1.25);
    b.box(hx, r.chance(0.5) ? 0.5 : 1.15, hz, 0.42, 0.45, 0.7, c, { ry });
    for (const [lx, lz] of [[-0.27, 0.75], [0.27, 0.75], [-0.27, -0.75], [0.27, -0.75]]) { const [px, pz] = at(lx, lz); b.box(px, 0, pz, 0.16, 0.75, 0.16, 0x2a2420); }
    b.collider(x, 0, z, 1.6, 1.5, 1.6);
  }
}

/** A barn with a gambrel roof. Local frame: the big doors face +z. */
function barn(world, x, z, quarter, w = 12, d = 17) {
  const b = world.b;
  b.push(x, 0, z, quarter);
  b.box(0, 0, 0, w, 5.2, d, BARN, { solid: true });
  b.geom(gable(w + 0.8, d + 0.8, 3.6), 0, 5.2, 0, 0x5a5550);
  b.box(0, 0, d / 2 + 0.03, 4.4, 4.2, 0.08, 0x7a2a20);
  for (const sx of [-1.1, 1.1]) b.box(sx, 0, d / 2 + 0.08, 0.14, 4.2, 0.04, CREAM);
  b.box(0, 4.2, d / 2 + 0.08, 4.6, 0.14, 0.04, CREAM);
  b.box(0, 6.2, d / 2 + 0.42, 1.2, 1.2, 0.08, 0x2a2420);
  for (const sx of [-w / 2 - 0.02, w / 2 + 0.02]) for (const sz of [-4, 0, 4]) b.box(sx, 2.2, sz, 0.05, 1.1, 1.2, CREAM);
  b.pop();
}

function silo(b, x, z, h = 13) {
  b.cyl(x, 0, z, 2.6, h, TIN, { seg: 14, mat: 'metal', solid: true });
  b.ball(x, h, z, 2.6, 0x9aa0a6, { scale: [1, 0.55, 1], detail: 1, mat: 'metal' });
  b.box(x + 2.65, 0, z, 0.1, h, 0.5, 0x6b727a);
}

/** A wind pump: a lattice tower with a wheel that turns. */
function windPump(world, x, z, phase = 0) {
  const b = world.b;
  b.cyl(x, 0, z, 1.25, 9.4, 0x8a8f96, { top: 0.22, seg: 4, mat: 'metal' });
  b.collider(x, 0, z, 1.8, 9, 1.8);
  b.box(x - 1.3, 9.3, z, 1.9, 0.9, 0.05, 0xb3261e);
  b.cyl(x + 3.2, 0, z + 2.4, 1.9, 1.1, TIN, { seg: 12, mat: 'metal', solid: true });
  const blade = new THREE.BoxGeometry(0.34, 1.5, 0.03).translate(0, 1.05, 0), mat = new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide });
  const wheel = new THREE.InstancedMesh(blade, mat, 12), m = new THREE.Object3D();
  m.rotation.order = 'ZYX';
  for (let k = 0; k < 12; k++) {
    m.rotation.set(0, 0.35, (k / 12) * 6.283);
    m.updateMatrix();
    wheel.setMatrixAt(k, m.matrix);
  }
  wheel.position.set(x + 0.45, 9.5, z);
  wheel.rotation.y = Math.PI / 2;
  world.scene.add(wheel);
  world.tick.push((dt, t, focus) => { if (Math.abs(focus.x - x) < 500 && Math.abs(focus.z - z) < 500) wheel.rotation.z = t * 1.7 + phase; });
}

/** A low ranch house with a long porch. Local frame: the porch faces +z. */
function ranchHouse(world, x, z, quarter, wallC = CREAM) {
  const b = world.b;
  b.push(x, 0, z, quarter);
  b.box(0, 0, 0, 15, 3.1, 8, wallC, { solid: true });
  b.geom(gable(9.4, 16, 2.2), 0, 3.1, 0, 0x74402f, { ry: Math.PI / 2 });
  b.box(0, 0, 5.2, 15, 0.22, 2.4, WOOD, { solid: true });
  b.box(0, 2.7, 5.3, 15.4, 0.12, 2.8, 0x74402f, { rot: [0.12, 0, 0] });
  for (let px = -7.2; px <= 7.3; px += 3.6) b.box(px, 0.22, 6.2, 0.15, 2.4, 0.15, DARKWOOD);
  b.box(-1.5, 0.22, 4.03, 1.0, 2.1, 0.08, 0x3a2a20);
  for (const sx of [-5, 2.5, 5.6]) windowAt(world, sx, 1.1, 4, 1.4, 1.3, 0, 0.7);
  windowAt(world, 7.5, 1.1, 0, 1.4, 1.3, 1, 0.5);
  b.box(4.6, 3.6, -1.5, 0.9, 2.3, 0.9, 0x8a5a48);
  b.box(3.4, 0.22, 5.4, 1.4, 0.5, 0.6, DARKWOOD); // a seat on the porch
  lightPool(b, -1.5, 0.25, 5.4, 4, 0xffc77a, 0.5);
  b.pop();
}

/** A hoarding on two posts beside the road, facing along +z of its own frame. */
function billboard(world, x, z, quarter, lines, bg, fg) {
  const b = world.b;
  b.push(x, 0, z, quarter);
  for (const sx of [-4.2, 4.2]) { b.box(sx, 0, 0, 0.3, 7.4, 0.3, DARKWOOD); b.collider(sx, 0, 0, 0.5, 7, 0.5); }
  b.box(0, 3.4, 0, 11.4, 4.4, 0.25, 0x30343b);
  sign(world, lines[0], 0, 6.3, 0.14, 10.6, 1.9, 0, { fg, bg, weight: 800, track: 0.08, glow: 1.1 });
  sign(world, lines[1], 0, 4.4, 0.14, 10.6, 1.5, 0, { fg, bg, weight: 500, track: 0.12, glow: 1.1, serif: true });
  b.box(0, 3.45, 0.135, 10.6, 0.36, 0.02, new THREE.Color(bg).getHex());
  for (const sx of [-3, 3]) b.box(sx, 8.0, 0.9, 0.5, 0.12, 0.3, hdr(0xffe2b0, 2.4), { mat: 'night' });
  b.pop();
}

// ---------------------------------------------------------------- Cinder Springs
/** The diner: counter, stools, booths by the window. Local frame: the front faces +z. */
function diner(world, x, z) {
  const b = world.b, P = world.places, H = 3.6, W = 16, D = 11, chrome = 0xc9ced6, red = 0xb3261e;
  b.push(x, 0, z, 0);
  b.box(0, 0.02, 0, W, 0.02, D, 0xe9e4d8, { mat: 'mark' });
  for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) b.box(-7 + i * 2, 0.035, -4.4 + j * 2.2, 2, 0.006, 2.2, 0x30343b, { mat: 'mark' });
  wall(b, 'x', D / 2, -W / 2, W / 2, 0, H, 0.24, CREAM, [{ a: -7.2, b: 3.6, y0: 0.9, y1: 2.8, glass: true }, { a: 4.8, b: 6.2, y1: 2.3 }]);
  wall(b, 'x', -D / 2, -W / 2, W / 2, 0, H, 0.24, CREAM);
  wall(b, 'z', -W / 2, -D / 2, D / 2, 0, H, 0.24, CREAM, [{ a: -1, b: 3.6, y0: 0.9, y1: 2.8, glass: true }]);
  wall(b, 'z', W / 2, -D / 2, D / 2, 0, H, 0.24, CREAM);
  b.box(0, H, 0, W + 1.4, 0.35, D + 1.4, 0xe9e4d8, { solid: true });
  b.box(0, H + 0.35, 0, W + 1.7, 0.1, D + 1.7, chrome, { mat: 'metal' });
  b.box(0, H - 0.5, D / 2 + 0.2, W + 0.6, 0.5, 0.2, red);
  sign(world, 'CINDER DINER', -1.5, H + 1.2, D / 2 + 0.5, 10, 1.5, 0, { fg: '#ff5a48', glow: 3.4, track: 0.2, weight: 800 });
  b.box(-1.5, H + 0.36, D / 2 + 0.5, 10.4, 0.08, 0.08, hdr(0x49e0ff, 3), { mat: 'night' });
  sign(world, 'OPEN ALL NIGHT', 5.5, 2.75, D / 2 + 0.14, 2.6, 0.34, 0, { fg: '#ffd27a', bg: '#1b1220', glow: 2.6, track: 0.2 });
  // counter with stools, the pass to the kitchen behind
  b.box(-2, 0, -2.3, 10, 1.05, 0.8, red, { solid: true });
  b.box(-2, 1.05, -2.3, 10.2, 0.06, 1.0, chrome, { mat: 'metal' });
  for (let k = 0; k < 7; k++) { b.cyl(-6.2 + k * 1.4, 0, -1.3, 0.05, 0.7, chrome, { seg: 6, mat: 'metal' }); b.cyl(-6.2 + k * 1.4, 0.7, -1.3, 0.22, 0.09, red, { seg: 10 }); }
  wall(b, 'x', -3.6, -W / 2, 4, 0, H, 0.2, 0xd9d3c7, [{ a: -5, b: 1, y0: 1.2, y1: 2.2 }]);
  b.box(-2, 1.2, -3.55, 6, 0.06, 0.5, chrome, { mat: 'metal' });
  for (let k = 0; k < 4; k++) b.cyl(-4 + k * 1.3, 1.26, -3.5, 0.16, 0.05, 0xf4f1ea, { seg: 10 });
  b.box(-5.5, 0, -4.7, 4, 0.9, 0.8, chrome, { mat: 'metal', solid: true });
  b.box(1.5, 0, -4.9, 1.2, 2.0, 0.7, chrome, { mat: 'metal', solid: true });
  // booths along the front window
  for (const sx of [-6, -2.6, 0.8]) {
    b.box(sx, 0, 3.9, 1.5, 0.74, 0.8, 0x8a5a36, { solid: true });
    b.box(sx, 0.74, 3.9, 1.6, 0.05, 0.9, CREAM);
    for (const s of [-1, 1]) { b.box(sx + s * 1.25, 0, 3.9, 0.6, 0.46, 1.5, red, { solid: true }); b.box(sx + s * 1.5, 0.46, 3.9, 0.12, 0.6, 1.5, red); }
  }
  world.sitters.push({ pos: b.toWorld(-6 - 1.25, 0.46, 3.9), yaw: b.yaw(Math.PI / 2) });
  world.sitters.push({ pos: b.toWorld(0.8 + 1.25, 0.46, 3.9), yaw: b.yaw(-Math.PI / 2) });
  // a jukebox, a pie case, pendant lamps
  b.box(7.3, 0, -1.5, 0.8, 1.5, 0.9, 0x5b3a8c, { solid: true });
  b.box(6.88, 0.9, -1.5, 0.03, 0.45, 0.7, hdr(0xffb23f, 1.6), { mat: 'glow' });
  b.box(1.5, 1.11, -2.3, 1.2, 0.4, 0.6, 0xbfe2ee, { mat: 'glass' });
  for (const sx of [-5.5, -2, 1.5]) { b.cyl(sx, H - 0.9, -2.3, 0.03, 0.9, 0x30343b, { seg: 5 }); b.ball(sx, H - 1.0, -2.3, 0.18, hdr(0xffe2b0, 2.6), { mat: 'glow', detail: 1 }); }
  world.lights.push({ pos: b.toWorld(-2, 2.9, 0.5), color: 0xffe2c0, intensity: 36, range: 16, day: 0.6 });
  world.standers.push({ pos: b.toWorld(-3, 0, -3.0), yaw: b.yaw(0), female: true });
  world.spots.push({
    pos: b.toWorld(-3, 0, -1.2), r: 1.9, label: 'Order the plate of the day · $9',
    act: (game) => {
      const L = game.life;
      if (L.money < 9) return game.hud.toast('The plate of the day is $9.');
      return L.scene(L.meal() + ' at the Cinder Diner', 'Eggs, hash and coffee that keeps coming', 0.5, () => {
        L.money -= 9;
        L.add('food', 64);
        L.add('health', 45);
        L.add('energy', 10);
        L.add('mood', 8);
        game.audio.chime();
      });
    },
  });
  lightPool(b, 5.5, 0.03, D / 2 + 2.4, 5, 0xffc27a, 0.45);
  P.cinderDinerDoor = b.toWorld(5.5, 0, D / 2 + 2.6);
  P.cinderDinerCounter = b.toWorld(-3, 0, -1.2);
  b.pop();
}

/** Hale & Sons Supply: shelves, a counter, a cold cabinet. Local frame: the front faces +z. */
function store(world, x, z) {
  const b = world.b, P = world.places, H = 3.8, W = 14, D = 11, wallC = 0xcbb894, goods = [0xb3261e, 0x2f6b4f, 0xe8b130, 0x23395d, 0xf4f1ea, 0xe2632a, 0x5b3a8c];
  b.push(x, 0, z, 0);
  b.box(0, 0.02, 0, W, 0.02, D, 0x9a7650, { mat: 'mark' });
  wall(b, 'x', D / 2, -W / 2, W / 2, 0, H, 0.24, wallC, [{ a: -6.2, b: -1.4, y0: 0.8, y1: 2.7, glass: true }, { a: -0.6, b: 0.8, y1: 2.3 }, { a: 1.6, b: 6.2, y0: 0.8, y1: 2.7, glass: true }]);
  wall(b, 'x', -D / 2, -W / 2, W / 2, 0, H, 0.24, wallC);
  wall(b, 'z', -W / 2, -D / 2, D / 2, 0, H, 0.24, wallC);
  wall(b, 'z', W / 2, -D / 2, D / 2, 0, H, 0.24, wallC);
  b.box(0, H, 0, W + 0.6, 0.3, D + 0.6, 0x6f6a62, { solid: true });
  b.box(0, H, D / 2 + 0.25, W + 0.2, 1.5, 0.3, wallC);
  b.box(0, H + 1.5, D / 2 + 0.25, W + 0.5, 0.2, 0.5, DARKWOOD);
  sign(world, 'HALE & SONS SUPPLY', 0, H + 0.72, D / 2 + 0.42, 11.4, 0.9, 0, { fg: '#3a2a20', serif: true, glow: 1.2, track: 0.12, weight: 700 });
  b.box(0, 0, D / 2 + 1.7, W, 0.18, 2.6, WOOD, { solid: true });
  b.box(0, 2.95, D / 2 + 1.7, W, 0.12, 2.9, DARKWOOD, { rot: [0.1, 0, 0] });
  for (let px = -6.7; px <= 6.8; px += 3.35) b.box(px, 0.18, D / 2 + 2.85, 0.16, 2.65, 0.16, DARKWOOD);
  for (const [bx, c] of [[-5.2, 0x7a5a3a], [-4.3, 0x6b4a2e], [4.6, 0x7a5a3a]]) b.cyl(bx, 0.18, D / 2 + 1.4, 0.36, 0.9, c, { seg: 10, solid: true });
  // three aisles of shelving
  for (const sx of [-3.6, 0, 3.6]) {
    b.box(sx, 0, -1.2, 0.5, 1.9, 5.6, 0x6b4a2e, { solid: true });
    for (let row = 0; row < 3; row++) for (let k = 0; k < 9; k++) for (const s of [-1, 1]) {
      b.box(sx + s * 0.33, 0.32 + row * 0.56, -3.7 + k * 0.62, 0.2, 0.3 + ((k + row) % 3) * 0.06, 0.44, goods[(k * 3 + row + (s > 0 ? 2 : 0)) % goods.length]);
    }
  }
  for (let k = 0; k < 9; k++) b.box(-6.72, 0.9 + (k % 3) * 0.7, -4.4 + k * 0.95, 0.12, 0.5, 0.7, [0x8a8f96, 0x5a4030, 0xb3261e][k % 3]); // tools on the wall
  // the counter by the door, and the cold cabinet
  b.box(5.2, 0, 2.6, 2.6, 1.0, 0.8, DARKWOOD, { solid: true });
  b.box(5.2, 1.0, 2.6, 2.8, 0.05, 1.0, 0x9a7650);
  b.box(4.6, 1.05, 2.6, 0.5, 0.36, 0.42, 0x30343b);
  b.box(6.3, 0, -3.6, 1.0, 2.0, 2.8, 0xdfe2e6, { solid: true });
  b.box(5.78, 0.3, -3.6, 0.03, 1.5, 2.5, hdr(0xbfe6ff, 1.1), { mat: 'glow' });
  for (let k = 0; k < 6; k++) b.cyl(5.7, 0.5 + (k % 2) * 0.6, -4.6 + k * 0.4, 0.06, 0.26, goods[k], { seg: 6, mat: 'gloss' });
  for (const [sx, sz] of [[-5.6, 3.8], [-4.6, 4.3]]) b.box(sx, 0, sz, 0.8, 0.55, 0.6, 0xd9c9a0, { rot: [0, 0.4, 0] }); // sacks
  for (const lx of [-3.5, 3.5]) b.box(lx, H - 0.12, -0.6, 0.3, 0.06, 5, hdr(0xfff4e2, 1.5), { mat: 'glow' });
  world.lights.push({ pos: b.toWorld(0, 3.0, 0), color: 0xfff1dc, intensity: 34, range: 15, day: 0.6 });
  world.standers.push({ pos: b.toWorld(5.2, 0, 1.5), yaw: b.yaw(0), female: false });
  world.spots.push({
    pos: b.toWorld(5.2, 0, 3.7), r: 1.7, label: 'Buy a cold drink and a sandwich · $6',
    act: (game) => {
      const L = game.life;
      if (L.money < 6) return game.hud.toast('That comes to $6.');
      L.money -= 6;
      L.add('food', 26);
      L.add('health', 12);
      L.add('mood', 5);
      game.audio.chime();
      game.hud.toast('Cold from the cabinet. The road looks shorter already.');
    },
  });
  lightPool(b, 0, 0.2, D / 2 + 2, 5, 0xffc27a, 0.42);
  P.supplyDoor = b.toWorld(0.1, 0, D / 2 + 3.6);
  P.supplyCounter = b.toWorld(5.2, 0, 3.7);
  b.pop();
}

function town(world, r) {
  const b = world.b, P = world.places, W1 = VNODES.main[0];
  // pavements either side of Main Street and along Back Street
  const walk = (x0, x1, z, w = 4) => b.box((x0 + x1) / 2, 0.025, z, x1 - x0, 0.012, w, 0xc9bfa8, { mat: 'decal' });
  walk(W1 + 8, TOWN.x1 - 7, MAIN - 8);
  walk(W1 + 8, TOWN.x1 - 7, MAIN + 8);
  walk(W1 + 8, TOWN.x1 - 7, BACK + 8, 3);
  const mid = (W1 + TOWN.x1) / 2;
  for (const [z, x0, x1] of [[MAIN - 8, W1 + 12, mid - 2], [MAIN - 8, mid + 2, TOWN.x1 - 10], [MAIN + 8, W1 + 12, mid - 2], [MAIN + 8, mid + 2, TOWN.x1 - 10]]) {
    world.walkLoops.push({ y: 0, pts: [{ x: x0, z: z - 0.9 }, { x: x1, z: z - 0.9 }, { x: x1, z: z + 0.9 }, { x: x0, z: z + 0.9 }] });
  }
  world.walkLoops.push({ y: 0, pts: [{ x: W1 + 12, z: BACK + 7.4 }, { x: TOWN.x1 - 10, z: BACK + 7.4 }, { x: TOWN.x1 - 10, z: BACK + 8.8 }, { x: W1 + 12, z: BACK + 8.8 }] });

  // ---- north side of Main Street, west to east
  // Longhaul Fuel on the corner
  b.box(1268, 0.02, MAIN - 30, 34, 0.012, 34, 0x55585e, { mat: 'decal' });
  b.box(1268, 5, MAIN - 26, 17, 0.5, 10, CREAM);
  b.box(1268, 4.96, MAIN - 26, 15, 0.03, 8, hdr(0xfff4e2, 1.5), { mat: 'night' });
  b.box(1268, 5.5, MAIN - 26, 17.2, 0.3, 10.2, 0xc0392b);
  for (const [dx, dz] of [[-7, -4], [7, -4], [-7, 4], [7, 4]]) b.cyl(1268 + dx, 0, MAIN - 26 + dz, 0.2, 5, 0xdfe2e6, { seg: 8, mat: 'metal', solid: true });
  for (const dz of [-2.6, 2.6]) {
    b.box(1268, 0, MAIN - 26 + dz, 6, 0.2, 1.2, 0xbdb9b0);
    for (const dx of [-1.6, 1.6]) { b.box(1268 + dx, 0.2, MAIN - 26 + dz, 0.7, 1.6, 0.5, 0xc0392b, { solid: true }); b.box(1268 + dx, 1.2, MAIN - 26 + dz + 0.26, 0.5, 0.3, 0.02, hdr(0x9fd8ff, 1.2), { mat: 'glow' }); }
  }
  lightPool(b, 1268, 0.04, MAIN - 26, 12, 0xfff4e2, 0.5);
  front(world, 1277, MAIN - 42, 0, 12, 7, 3.4, 'LONGHAUL FUEL', { wall: 0xf4f1ea, face: 0xf4f1ea, trim: 0xc0392b, fg: '#c0392b', serif: false, rise: 1.1 });
  b.box(1252, 0, MAIN - 13, 0.5, 8, 0.5, 0x30343b, { solid: true });
  sign(world, 'FUEL', 1252, 7.2, MAIN - 12.7, 3.4, 1.3, 0, { fg: '#ffffff', bg: '#c0392b', glow: 2.6, weight: 800 });
  sign(world, 'FUEL', 1252, 7.2, MAIN - 13.3, 3.4, 1.3, Math.PI, { fg: '#ffffff', bg: '#c0392b', glow: 2.6, weight: 800 });
  world.standers.push({ pos: V(1262, 0, MAIN - 20), yaw: 2.2, female: false });
  P.longhaulFuel = V(1268, 0, MAIN - 15);

  diner(world, 1312, NF - 5.5);
  store(world, 1333, NF - 5.5);
  front(world, 1350, NF - 4.7, 0, 10, 9, 3.6, 'SHERIFF', { wall: 0xb9a57e, fg: '#f4f1ea', bg: '#23395d', serif: false });
  staticCar(world, 1350, 0.03, MAIN - 28, 1, 'sedan', 0xf2f2ee, true);
  front(world, 1362, NF - 4.2, 0, 9, 8, 3.4, 'POST OFFICE', { wall: 0xa9b4a2 });
  front(world, 1378.5, NF - 6.2, 0, 15, 12, 6.6, 'THE LAST DROP', { wall: 0x8c4a33, face: 0x7a3a2a, fg: '#ffd9a0', neon: 0xff5a48, glow: 2.6, rise: 1.6 });
  b.box(1378.5, 3.3, NF + 1.6, 15, 0.14, 2.7, DARKWOOD);
  for (let px = 1371.4; px <= 1385.7; px += 1.19) b.box(px, 3.44, NF + 2.85, 0.08, 0.9, 0.08, DARKWOOD);
  b.box(1378.5, 4.34, NF + 2.85, 14.4, 0.08, 0.1, DARKWOOD);
  world.standers.push({ pos: V(1375, 0.18, NF + 1.5), yaw: 0.3, female: false });
  world.standers.push({ pos: V(1376.4, 0.18, NF + 1.9), yaw: -2.4, female: false });
  front(world, 1396, NF - 4.7, 0, 11, 9, 3.6, 'FEED & SEED', { wall: 0xc9a273 });
  front(world, 1408, NF - 4.2, 0, 9, 8, 3.4, 'BARBER', { wall: 0xe9e0cc, trim: 0x23395d, fg: '#23395d' });
  b.cyl(1403.2, 0.18, NF + 0.6, 0.12, 1.7, 0xf4f1ea, { seg: 8 });
  for (let k = 0; k < 4; k++) b.cyl(1403.2, 0.4 + k * 0.38, NF + 0.6, 0.125, 0.16, k % 2 ? 0xb3261e : 0x23395d, { seg: 8 });

  // Sundown Motel: an office, two wings of rooms round a court
  front(world, 1431, NF - 4.2, 0, 10, 8, 3.4, 'OFFICE', { wall: 0xf1d9d2, trim: 0x2a6f6a, fg: '#2a6f6a', neon: 0x49e0ff });
  b.box(1478, 0.02, MAIN - 34, 78, 0.012, 34, 0x55585e, { mat: 'decal' });
  const rooms = (x, z, quarter, n) => {
    b.push(x, 0, z, quarter);
    b.box(0, 0, 0, n * 6, 3.3, 7, 0xf1d9d2, { solid: true });
    b.box(0, 3.3, 1.2, n * 6 + 0.6, 0.25, 9.6, 0x2a6f6a);
    b.box(0, 0, 4.6, n * 6, 0.15, 2.2, 0xcfc8b8, { solid: true });
    for (let k = 0; k < n; k++) {
      const dx = -n * 3 + 3 + k * 6;
      b.box(dx - 1.6, 0.15, 3.53, 1.0, 2.1, 0.07, [0xe2632a, 0x2a6f6a, 0xf2c230][k % 3]);
      windowAt(world, dx + 0.9, 1.1, 3.5, 2.0, 1.3, 0, 0.6);
      b.box(dx - 1.6, 2.5, 3.6, 0.3, 0.12, 0.12, hdr(0xffe2b0, 2.2), { mat: 'night' });
      b.box(dx - 3, 0.15, 5.6, 0.14, 3.15, 0.14, 0xf4f1ea);
    }
    b.pop();
  };
  rooms(1478, MAIN - 58, 0, 9);
  rooms(1518, MAIN - 30, 3, 6);
  b.box(1466, 0, MAIN - 34, 13, 0.18, 7, 0xdcd7cb);
  b.box(1466, 0.18, MAIN - 34, 12, 0.02, 6, 0x35b6d4, { mat: 'water' });
  b.collider(1466, 0, MAIN - 34, 13, 0.7, 7);
  lightPool(b, 1466, 0.22, MAIN - 34, 7, 0x6fe3ff, 0.5);
  for (let k = 0; k < 7; k++) if (r.chance(0.6)) staticCar(world, 1452 + k * 6.2, 0.03, MAIN - 46, 0, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
  b.box(1421, 0, MAIN - 13.5, 0.6, 10, 0.6, 0x2a6f6a, { solid: true });
  for (const [yaw, dz] of [[0, 0.32], [Math.PI, -0.32]]) {
    sign(world, 'SUNDOWN', 1421, 9.2, MAIN - 13.5 + dz, 6.4, 1.3, yaw, { fg: '#ff9a5a', bg: '#1b1220', glow: 3.4, track: 0.22, weight: 800 });
    sign(world, 'MOTEL', 1421, 7.9, MAIN - 13.5 + dz, 6.4, 1.3, yaw, { fg: '#49e0ff', bg: '#1b1220', glow: 3.4, track: 0.3, weight: 800 });
    sign(world, 'VACANCY', 1421, 6.9, MAIN - 13.5 + dz, 4, 0.6, yaw, { fg: '#ff5a48', bg: '#1b1220', glow: 3.2, track: 0.2 });
  }
  world.standers.push({ pos: V(1431, 0.18, NF + 1.6), yaw: 0, female: true });
  P.sundownMotel = V(1431, 0.18, NF + 2.2);
  world.spots.push({
    pos: P.sundownMotel, r: 2, label: 'Take a room until morning · $45',
    act: (game) => {
      const L = game.life, sky = game.sky;
      if (game.heat.level) return game.hud.toast('“Not with the law on your tail. Try the next town.”');
      if (L.money < 45) return game.hud.toast('A room is $45.');
      return L.scene('The Sundown Motel', 'Room 6 · the ice machine hums all night', sky.hours < 7 ? 7 - sky.hours : 31 - sky.hours, () => {
        L.money -= 45;
        L.energy = L.health = 100;
        L.add('food', -18);
        L.add('mood', 8);
      });
    },
  });

  // the water tower, with the town's name on it
  for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) b.cyl(1543 + dx, 0, MAIN - 34 + dz, 0.22, 15, 0x8a8f96, { seg: 6, mat: 'metal', top: 0.16, rot: [dz * -0.02, 0, dx * 0.02] });
  b.collider(1543, 0, MAIN - 34, 6.6, 15, 6.6);
  b.cyl(1543, 15, MAIN - 34, 4.6, 6, 0xe9e4d8, { seg: 16, solid: true });
  b.cyl(1543, 21, MAIN - 34, 4.9, 2.2, 0xc0392b, { seg: 16, top: 0.3 });
  for (const [yaw, dx, dz] of [[0, 0, 4.66], [Math.PI, 0, -4.66], [Math.PI / 2, 4.66, 0], [-Math.PI / 2, -4.66, 0]]) {
    sign(world, 'CINDER SPRINGS', 1543 + dx, 18, MAIN - 34 + dz, 6.6, 1.0, yaw, { fg: '#30343b', weight: 800, track: 0.12, glow: 0.6 });
  }

  // ---- south side of Main Street, west to east
  // a white chapel with a steeple
  b.push(1272, 0, SF + 9, 2);
  b.box(0, 0, 0, 9, 5, 17, 0xf4f1ea, { solid: true });
  b.geom(gable(9.8, 17.6, 3.4), 0, 5, 0, 0x5a4a42);
  b.box(0, 0, 9.6, 4, 9, 4, 0xf4f1ea, { solid: true });
  b.cyl(0, 9, 9.6, 2.9, 5.4, 0x5a4a42, { seg: 4, top: 0, rot: [0, Math.PI / 4, 0] });
  b.box(0, 14.4, 9.6, 0.14, 1.5, 0.14, 0xd9b45a);
  b.box(0, 15.2, 9.6, 0.8, 0.14, 0.14, 0xd9b45a);
  b.box(0, 0.02, 11.63, 1.6, 2.6, 0.08, 0x5a4030);
  for (const sz of [-5, -1, 3]) for (const s of [-1, 1]) windowAt(world, s * 4.5, 1.6, sz, 1.0, 2.2, s > 0 ? 1 : 3, 0.5);
  b.pop();
  front(world, 1296, SF + 5.7, 2, 16, 11, 4.4, 'CINDER MOTORS', { wall: 0x9aa2ab, bay: true, door: -3.4, fg: '#f4f1ea', bg: '#30343b', serif: false });
  staticCar(world, 1303, 0.03, SF + 14, 1, 'muscle', 0x8a9199);
  front(world, 1316, SF + 5.2, 2, 14, 10, 3.6, 'VALLEY MARKET', { wall: 0xe2d8c3, trim: 0x2f6b4f, fg: '#2f6b4f' });
  front(world, 1331, SF + 4.2, 2, 10, 8, 3.4, 'SUNRISE BAKERY', { wall: 0xf7d6c0, trim: 0x8a5a36 });
  front(world, 1348, SF + 6.2, 2, 14, 12, 6.6, 'TOWN HALL', { wall: 0xd9d3c7, face: 0xe9e4d8, rise: 2.2 });
  b.box(1339, 0, SF - 3.4, 0.1, 9, 0.1, 0xc9ced6);
  b.box(1339.9, 7.9, SF - 3.4, 1.7, 1.0, 0.04, 0xc0392b);
  front(world, 1364, SF + 4.2, 2, 10, 8, 3.4, 'DRY GOODS', { wall: 0xb5a37e });
  bench(world, 1323, 0, MAIN + 7.2, Math.PI, WOOD, true);
  bench(world, 1356, 0, MAIN + 7.2, Math.PI);
  bench(world, 1390, 0, MAIN - 7.2, 0);
  for (const x of [1300, 1344, 1388, 1432, 1476, 1520]) lampPost(world, x, 0, MAIN + 10.4, 4.2);
  // homes on dusty lots: four along Main Street, four on Back Street
  for (const x of [1402, 1442, 1482, 1522]) {
    b.box(x, 0, MAIN + 27, 37, 0.17, 36, DUST, { solid: true });
    house(world, x, MAIN + 25.5, 2, r);
  }
  for (const x of [1272, 1312, 1352, 1392]) {
    b.box(x, 0, BACK + 24, 37, 0.17, 34, DUST, { solid: true });
    house(world, x, BACK + 21.5, 2, r);
  }
  // across Back Street: trailers and a yard of scrap
  for (const [x, c] of [[1280, 0xdfe2e6], [1300, 0xa9b4a2], [1322, 0xe9d7b2], [1344, 0xdfe2e6]]) {
    b.box(x, 0.5, BACK - 20, 11, 2.7, 3.4, c, { solid: true });
    b.box(x, 3.2, BACK - 20, 11.3, 0.12, 3.7, 0x8a8f96);
    b.box(x - 2.5, 0.5, BACK - 18.27, 0.9, 2.0, 0.06, 0x5a4030);
    windowAt(world, x + 2, 1.5, BACK - 18.3, 1.6, 1.0, 0, 0.6);
    b.box(x - 2.5, 0, BACK - 17.6, 1.4, 0.5, 1.2, 0x8a8f96, { solid: true });
  }
  fence(b, 1380, BACK - 44, 1440, BACK - 12, 6);
  for (let k = 0; k < 7; k++) staticCar(world, 1388 + (k % 4) * 13, 0.03, BACK - 36 + Math.floor(k / 4) * 13, r.int(0, 3), r.pick(['sedan', 'hatch', 'suv', 'muscle']), 0x6b5a4a);
  for (const s of [-4.7, 4.7]) b.box(1410 + s, 0, BACK - 12, 0.2, 3.2, 0.2, DARKWOOD);
  sign(world, 'CINDER SALVAGE', 1410, 2.6, BACK - 11.8, 9, 0.9, 0, { fg: '#f4f1ea', bg: '#6b4a2e', weight: 800, track: 0.14, glow: 0.8 });
  for (const x of [1290, 1350, 1410, 1470, 1530]) lampPost(world, x, 0, BACK + 10.2, 4.2);

  // the sign that greets you at each end of town
  for (const [x, z, yaw] of [[W1 - 11, MAIN + 40, 0], [W1 - 11, BACK - 30, Math.PI]]) {
    for (const s of [-2.6, 2.6]) b.box(x + s, 0, z, 0.2, 3.2, 0.2, DARKWOOD);
    sign(world, 'CINDER SPRINGS', x, 2.5, z, 6, 0.9, yaw, { fg: '#f4f1ea', bg: '#2f6b4f', weight: 800, track: 0.12, glow: 1 });
    sign(world, 'POP. 412 · ELEV. 9 M', x, 1.75, z, 6, 0.5, yaw, { fg: '#f4f1ea', bg: '#2f6b4f', track: 0.16, glow: 1 });
  }
  P.valleyTown = V(1366, 0, MAIN - 8);
  P.cinderHall = V(1348, 0, MAIN + 8);
}

// ---------------------------------------------------------------- ranches and fields
function ranches(world, r) {
  const b = world.b, P = world.places;
  const track = (x0, z0, x1, z1) => b.box((x0 + x1) / 2, 0.025, (z0 + z1) / 2, Math.abs(x1 - x0) + (x0 === x1 ? 5 : 0), 0.012, Math.abs(z1 - z0) + (z0 === z1 ? 5 : 0), DIRT, { mat: 'decal' });
  const gate = (x, z, alongX, name) => {
    for (const s of [-3.4, 3.4]) { b.box(alongX ? x + s : x, 0, alongX ? z : z + s, 0.3, 4.6, 0.3, DARKWOOD); b.collider(alongX ? x + s : x, 0, alongX ? z : z + s, 0.5, 4, 0.5); }
    b.box(x, 4.4, z, alongX ? 7.4 : 0.3, 0.3, alongX ? 0.3 : 7.4, DARKWOOD);
    for (const yaw of alongX ? [0, Math.PI] : [Math.PI / 2, -Math.PI / 2]) sign(world, name, x + (alongX ? 0 : Math.sin(yaw) * 0.17), 3.8, z + (alongX ? Math.cos(yaw) * 0.17 : 0), 6.2, 0.7, yaw, { fg: '#f4f1ea', bg: '#5a4030', serif: true, weight: 700, track: 0.1, glow: 0.8 });
  };
  const hay = (x, z, n) => { for (let k = 0; k < n; k++) b.cyl(x + (k % 3) * 1.7, 0.75 + Math.floor(k / 3) * 1.45, z, 0.75, 1.5, 0xd9b45a, { seg: 12, rot: [Math.PI / 2, 0, 0] }); b.collider(x + 1.7, 0, z, 5.2, 1.5 + Math.floor((n - 1) / 3) * 1.45, 1.6); };

  // Broken Wheel Ranch, off the west road
  KEPT.push([1246, 1530, -730, -590]);
  track(1247, -690, 1420, -690);
  gate(1262, -690, false, 'BROKEN WHEEL');
  b.box(1446, 0.02, -692, 76, 0.012, 52, DUST, { mat: 'decal' });
  ranchHouse(world, 1436, -712, 0);
  barn(world, 1474, -690, 3);
  silo(b, 1486, -672);
  windPump(world, 1412, -716, 0.4);
  hay(1452, -672, 5);
  fence(b, 1440, -660, 1520, -600, 8);
  cattle(b, r, 1440, -660, 1520, -600, 8);
  field(b, 1290, -664, 1410, -560, 0xb5a03a);
  field(b, 1424, -590, 1560, -544, 0x6f9a48);
  b.box(1402, 0, -640, 2.2, 1.6, 3.8, 0x2f6b4f, { solid: true }); // a tractor
  b.box(1402, 1.6, -640.8, 1.9, 1.3, 1.8, 0x1b2733, { mat: 'darkglass' });
  for (const [dx, dz, rr] of [[-1.2, -1.2, 0.85], [1.2, -1.2, 0.85], [-1.1, 1.3, 0.5], [1.1, 1.3, 0.5]]) b.cyl(1402 + dx, rr - 0.25, -640 + dz, rr, 0.5, 0x15171b, { seg: 12, rot: [0, 0, Math.PI / 2] });
  world.standers.push({ pos: V(1440, 0.22, -706.4), yaw: 0, female: false });
  P.ranchWest = V(1430, 0, -696);

  // Tall Shadow Ranch, north of the south road: cattle country
  KEPT.push([1900, 2120, -700, -528]);
  track(1960, -527, 1960, -626);
  gate(1960, -540, true, 'TALL SHADOW');
  b.box(1966, 0.02, -652, 84, 0.012, 56, DUST, { mat: 'decal' });
  ranchHouse(world, 1944, -664, 0, 0xd9c7a2);
  barn(world, 1992, -660, 0, 13, 19);
  silo(b, 2006, -676, 11);
  windPump(world, 2020, -640, 1.9);
  hay(1974, -636, 6);
  fence(b, 1990, -622, 2110, -546, 8);
  cattle(b, r, 1990, -622, 2110, -546, 13);
  b.box(2050, 0, -548.5, 6, 0.6, 1.2, TIN, { mat: 'metal', solid: true }); // a trough
  // a round pen
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * 6.283, a2 = ((k + 1) / 20) * 6.283, R = 13, mx = 1926 + Math.cos((a + a2) / 2) * R, mz = -606 + Math.sin((a + a2) / 2) * R;
    b.box(1926 + Math.cos(a) * R, 0, -606 + Math.sin(a) * R, 0.14, 1.3, 0.14, DARKWOOD);
    if (k !== 5) for (const y of [0.55, 1.05]) b.box(mx, y, mz, 4.2, 0.09, 0.07, WOOD, { ry: -(a + a2) / 2 + Math.PI / 2 });
    if (k !== 5) b.collider(mx, 0, mz, 2.6, 1.2, 2.6);
  }
  field(b, 1800, -604, 1900, -546, 0x9a9a52);
  world.standers.push({ pos: V(1986, 0, -640), yaw: -1.2, female: false });
  world.standers.push({ pos: V(1948, 0.22, -658.4), yaw: 0, female: true });
  P.ranchSouth = V(1960, 0, -634);

  // Dust Devil Farm, off the east road under the end of the mesa
  KEPT.push([2430, 2552, -1290, -960]);
  track(2553, -1130, 2508, -1130);
  gate(2542, -1130, false, 'DUST DEVIL');
  b.box(2488, 0.02, -1130, 56, 0.012, 60, DUST, { mat: 'decal' });
  ranchHouse(world, 2494, -1150, 1, 0xc9d6c0);
  barn(world, 2478, -1110, 1);
  silo(b, 2466, -1126, 10);
  windPump(world, 2510, -1104, 3.1);
  field(b, 2440, -1284, 2545, -1176, 0xc9a23a);
  field(b, 2440, -1086, 2545, -972, 0x6f9a48);
  P.ranchEast = V(2500, 0, -1130);
  // hay land south of the valley road
  KEPT.push([2396, 2548, -908, -796]);
  field(b, 2400, -904, 2545, -800, 0xd9b45a);
  barn(world, 2412, -784, 2, 10, 14);
  hay(2428, -790, 9);
}

// ---------------------------------------------------------------- the canyon and the lookout
function canyon(world) {
  const b = world.b, P = world.places, C = CANYON;
  // Hollow Rock: a span of stone left standing across the road
  const ax = 2000;
  b.box(ax, 21, C.z, 10, 7, 58, ROCK, { rot: [0, 0.06, 0] });
  b.collider(ax, 21, C.z, 10, 7, 58);
  for (const [dx, dy, dz, s] of [[1, 24, -14, 7], [-2, 23, 9, 8], [0, 25, 0, 6.4], [2, 20, 22, 9], [-1, 20, -24, 9.5], [3, 26, -6, 4.6]]) {
    b.ball(ax + dx, dy, C.z + dz, s, dz % 2 ? ROCK2 : ROCK, { scale: [1, 0.6, 1.3], detail: 1 });
  }
  for (const s of [-1, 1]) {
    for (const [dz, yy, rr] of [[26, 12, 11], [31, 5, 13]]) b.ball(ax, yy, C.z + s * dz, rr, ROCK2, { scale: [0.9, 1.2, 0.8], detail: 1 });
    b.collider(ax, 0, C.z + s * 27, 15, 21, 13);
  }
  // fallen rock at the foot of the walls
  const r = rng(909);
  for (let i = 0; i < 46; i++) {
    const x = r.range(C.x0 + 30, C.x1 - 30), side = r.chance(0.5) ? 1 : -1, z = C.z + side * r.range(13.5, 20), s = r.range(0.7, 2.4);
    if (Math.abs(x - ax) < 9) continue;
    b.ball(x, s * 0.35 + heightAt(x, z), z, s, r.chance(0.5) ? ROCK : ROCK2, { scale: [1, 0.75, r.range(0.8, 1.3)], detail: 0 });
    if (s > 1.3) b.collider(x, 0, z, s * 1.5, s, s * 1.5);
  }
  for (const [x, yaw] of [[C.x0 - 80, -Math.PI / 2], [C.x1 + 80, Math.PI / 2]]) {
    for (const s of [-3, 3]) b.box(x, 0, C.z - 11 + s, 0.22, 3.4, 0.22, DARKWOOD);
    sign(world, 'HOLLOW ROCK CANYON', x, 2.7, C.z - 11, 6.6, 0.8, yaw, { fg: '#f4f1ea', bg: '#6b4a2e', weight: 800, track: 0.1, glow: 1 });
    sign(world, 'WATCH FOR FALLEN ROCK', x, 2.0, C.z - 11, 6.6, 0.5, yaw, { fg: '#f2c230', bg: '#30343b', track: 0.14, glow: 1 });
  }
  P.canyonWest = V(C.x0 - 60, 0, C.z + 3);
  P.canyonEast = V(C.x1 + 60, 0, C.z - 3);
  P.hollowRock = V(ax, 0, C.z + 3);

  // the dirt road up the back of the mesa: a ribbon laid on the ground from the valley road to the lip
  const path = new THREE.CatmullRomCurve3([[1738, -936.5], [1741, -972], [1772, -1030], [1838, -1096], [1904, -1166], [1964, -1228], [1998, -1260], [2012, -1272]].map(([x, z]) => V(x, 0, z)));
  const pts = path.getSpacedPoints(220), pos = [], nor = [];
  const rim = (p, t, s) => { const x = p.x + t.z * s, z = p.z - t.x * s; return [x, meshHeightAt(x, z) + 0.09, z]; };
  for (let i = 0; i < pts.length - 1; i++) {
    const t0 = path.getTangentAt(i / (pts.length - 1)), t1 = path.getTangentAt((i + 1) / (pts.length - 1));
    for (const [s0, s1] of [[-3.2, 0], [0, 3.2]]) {
      const A = rim(pts[i], t0, s0), B = rim(pts[i], t0, s1), Cc = rim(pts[i + 1], t1, s0), D = rim(pts[i + 1], t1, s1);
      pos.push(...A, ...Cc, ...B, ...B, ...Cc, ...D);
      for (let q = 0; q < 6; q++) nor.push(0, 1, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  b.add(g, DIRT, 'decal');
  world.lookoutRoad = pts;
  for (const s of [-2.6, 2.6]) b.box(1738 + s, 0, -943, 0.2, 2.6, 0.2, DARKWOOD);
  sign(world, 'TO THE LOOKOUT', 1738, 2.0, -943, 5, 0.6, 0, { fg: '#f4f1ea', bg: '#6b4a2e', weight: 800, track: 0.1, glow: 1 });

  // the lip: somewhere to stop, a rail at the edge, a bench and a glass on a post
  const L = LOOKOUT, y = heightAt(L.x, L.z), edge = L.z - 9;
  for (let x = L.x - 14; x <= L.x + 14; x += 3.5) b.box(x, heightAt(x, edge) - 0.3, edge, 0.16, 1.5, 0.16, DARKWOOD);
  for (const yy of [0.5, 1.05]) b.box(L.x, y + yy - 0.1, edge, 28.4, 0.1, 0.08, WOOD);
  b.collider(L.x, y - 2, edge, 28.4, 3.3, 0.3);
  b.push(0, y, 0, 0);
  bench(world, L.x - 5, 0, edge + 2.2, Math.PI, WOOD);
  bench(world, L.x + 5, 0, edge + 2.2, Math.PI, WOOD, true);
  b.pop();
  b.cyl(L.x, y, edge + 1.2, 0.07, 1.25, 0x30343b, { seg: 6, solid: true });
  b.cyl(L.x, y + 1.25, edge + 0.9, 0.11, 0.7, 0xc9ced6, { seg: 8, mat: 'metal', rot: [1.35, 0, 0] });
  for (const s of [-2.6, 2.6]) b.box(L.x + 11 + s, y - 0.2, L.z + 14, 0.2, 3.2, 0.2, DARKWOOD);
  sign(world, 'THE LOOKOUT', L.x + 11, y + 2.3, L.z + 14, 5, 0.8, 0, { fg: '#f4f1ea', bg: '#6b4a2e', weight: 800, track: 0.14, glow: 1 });
  sign(world, 'HOLLOW ROCK CANYON BELOW', L.x + 11, y + 1.6, L.z + 14, 5, 0.42, 0, { fg: '#f4f1ea', bg: '#6b4a2e', track: 0.1, glow: 1 });
  lampPost(world, L.x - 13, y, L.z + 12, 4);
  P.lookout = V(L.x, y, L.z + 4);
  P.lookoutRoad = V(1738, 0, -939);
}

// ---------------------------------------------------------------- Route 9 and the open road
function roadside(world) {
  const b = world.b, P = world.places;
  // telegraph poles down the north side of Route 9 and up the turn
  const pole = (x, z, alongX) => {
    b.box(x, 0, z, 0.26, 8.6, 0.26, DARKWOOD);
    b.box(x, 7.7, z, alongX ? 0.14 : 2.4, 0.14, alongX ? 2.4 : 0.14, DARKWOOD);
    b.collider(x, 0, z, 0.4, 6, 0.4);
  };
  for (let x = 480; x < ROUTE9.x1 - 20; x += 46) pole(x, ROUTE9.z - 11, true);
  for (let z = ROUTE9.z - 40; z > -500; z -= 46) pole(ROUTE9.x1 + 11, z, false);
  for (let x = 1290; x < 2540; x += 52) pole(x, -520 + 10.5, true);
  // a shield for the route number, and hoardings to read at speed
  for (const [x, z, yaw] of [[470, ROUTE9.z + 9.4, -Math.PI / 2], [1210, ROUTE9.z - 9.4, Math.PI / 2], [1240 + 9, -470, 0]]) {
    b.box(x, 0, z, 0.12, 2.6, 0.12, 0x8a8f96);
    sign(world, '9', x, 2.3, z, 1.0, 1.0, yaw, { fg: '#30343b', bg: '#f4f1ea', weight: 800, glow: 1 });
  }
  // each faces the traffic coming toward it
  billboard(world, 640, ROUTE9.z - 17, 3, ['SUNDOWN VALLEY', 'Forty minutes from everything'], '#b3542e', '#fff4d9');
  billboard(world, 1010, ROUTE9.z - 17, 3, ['CINDER DINER', 'Pie worth the drive · Main Street'], '#1b1220', '#ff9a5a');
  billboard(world, 1240 + 17, -360, 0, ['SUNDOWN MOTEL', 'Clean rooms · Cold pool · Cinder Springs'], '#14233b', '#49e0ff');
  billboard(world, 1700, -520 + 17, 3, ['HALE & SONS SUPPLY', 'If we do not have it, you do not need it'], '#2f4a3a', '#f6efe2');
  billboard(world, 2560 + 17, -760, 0, ['HOLLOW ROCK CANYON', 'Drive under the stone · North road'], '#6b4a2e', '#f4f1ea');
  // the arch that says where you are, where Route 9 joins the loop
  for (const s of [-9, 9]) { b.box(1240 + s, 0, -436, 0.8, 7.6, 0.8, DARKWOOD); b.collider(1240 + s, 0, -436, 1, 7, 1); }
  b.box(1240, 7, -436, 19.6, 1.5, 0.5, DARKWOOD);
  for (const [yaw, dz] of [[0, 0.27], [Math.PI, -0.27]]) sign(world, 'SUNDOWN VALLEY', 1240, 7.2, -436 + dz, 14, 1.1, yaw, { fg: '#f6efe2', serif: true, weight: 700, track: 0.2, glow: 1.4 });
  // a radio mast on the big butte, to steer by at night
  const my = heightAt(2285, -770);
  b.box(2285, my, -770, 0.5, 44, 0.5, 0xc0392b);
  for (let k = 0; k < 5; k++) b.box(2285, my + 4 + k * 9, -770, 0.56, 4.4, 0.56, 0xf4f1ea);
  b.collider(2285, my, -770, 1, 44, 1);
  b.ball(2285, my + 44.4, -770, 0.5, hdr(0xff3524, 5), { mat: 'night', detail: 0 });
  b.ball(2285, my + 22, -770, 0.36, hdr(0xff3524, 4), { mat: 'night', detail: 0 });
  b.box(2281, my, -766, 4, 2.6, 3, 0xdfe2e6, { solid: true });
  // a lay-by on the south road with shade and a table
  b.box(2200, 0.025, -520 + 12, 46, 0.012, 9, 0x4a4d53, { mat: 'decal' });
  for (const [dx, dz] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) b.box(2200 + dx, 0, -520 + 22 + dz, 0.18, 2.8, 0.18, DARKWOOD);
  b.box(2200, 2.8, -520 + 22, 7.4, 0.16, 5.4, 0x74402f, { solid: true });
  b.box(2200, 0, -520 + 22, 2.4, 0.74, 0.9, WOOD, { solid: true });
  bench(world, 2200, 0, -520 + 20.6, 0, WOOD);
  P.route9A = V(430, 0, ROUTE9.z + 3);
  P.route9B = V(1243, 0, -480);
  P.valleyGate = V(1243, 0, -450);
  P.layBy = V(2200, 0, -520 + 12);
}

/** Cactus, scrub and dead wood wherever nothing else stands. */
function scatter(world, r) {
  const ph = world.physics;
  let n = 0;
  for (let i = 0; i < 9000 && n < 1250; i++) {
    const corridor = r.chance(0.07);
    const x = corridor ? r.range(1090, 1330) : r.range(VALLEY.x0 + 6, VALLEY.x1 - 6), z = corridor ? r.range(-425, -196) : r.range(VALLEY.z0 + 6, VALLEY.z1 - 6);
    if (onOpenRoad(x, z, 6)) continue;
    if (KEPT.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) continue;
    if (world.lookoutRoad.some((p) => Math.abs(p.x - x) < 7 && Math.abs(p.z - z) < 7)) continue;
    const h = heightAt(x, z);
    if (h < -0.05) continue;
    if (Math.abs(heightAt(x + 3, z) - h) + Math.abs(heightAt(x, z + 3) - h) > 1.6) continue; // nothing grows on a cliff
    if (ph.query(x - 1, z - 1, x + 1, z + 1).length) continue;
    const roll = r(), kind = roll < 0.66 ? 'scrub' : roll < 0.9 ? 'cactus' : 'snag';
    const s = kind === 'scrub' ? r.range(0.8, 1.9) : kind === 'cactus' ? r.range(0.8, 1.7) : r.range(0.9, 1.6);
    world.trees.push({ kind, x, y: h - 0.1, z, s, ry: r() * 6.283 });
    if (kind !== 'scrub') ph.addBox(x - 0.25, h, z - 0.25, x + 0.25, h + 2.6 * s, z + 0.25);
    n++;
  }
}

export function buildValley(world) {
  const r = rng(1909), P = world.places;
  // everything built here comes to some 60,000 triangles: one mesh for each material, not one for each 220 m square
  const shared = world.b;
  world.b = new Builder(world.physics, world.materials, { chunked: false });
  world.signRange = 100;
  town(world, r);
  ranches(world, r);
  canyon(world);
  roadside(world);
  world.b.build(world.scene);
  world.b = shared;
  world.signRange = 0;
  scatter(world, r);
  P.valleyCenter = P.valleyTown;
  P.lots = LOTS;
  (world.pins ||= []).push(
    ['Cinder Diner', P.cinderDinerDoor.x, P.cinderDinerDoor.z], ['Sundown Motel', 1478, TOWN.z1 - 34], ['Hollow Rock', P.hollowRock.x, P.hollowRock.z],
    ['Broken Wheel Ranch', 1446, -692], ['Tall Shadow Ranch', 1966, -652], ['Dust Devil Farm', 2488, -1130],
  );
}
