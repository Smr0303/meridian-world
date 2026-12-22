import * as THREE from 'three';
import { wall } from '../core/builder.js';
import { CURB, CAFE } from './layout.js';
import { hdr } from '../core/util.js';
import { blockBase, windowBox, windowAt, highrise, apartmentSlab, PLAZA, LAWN } from './city.js';
import { tree, sign, bench, lampPost, lightPool, planter, umbrellaTable } from './props.js';
import { staticCar, CAR_STYLES, CAR_COLORS } from '../entities/car.js';
import { CH } from './facades.js';

const STONE = 0xe6dfd0, CHAR = 0x30343b, WHITE = 0xf4f1ea, NAVY = 0x23395d, APRICOT = 0xe2632a;

/** A tube of neon, lit only after dark. */
function tube(b, x, y, z, w, h, d, color, k = 2.6) {
  b.box(x, y, z, w, h, d, hdr(color, k), { mat: 'night' });
}

/** Note a bright light for the sea to reflect after dark (see neon.js). */
function shine(world, pos, color, k = 1.4, sharp = 200) {
  (world.glows ||= []).push({ pos, color, k, sharp });
}

/** A small shopfront. Local frame: the window faces +z. */
function shop(world, x, z, quarter, w, d, h, wallC, awnC, name, o = {}) {
  const b = world.b;
  b.push(x, CURB, z, quarter);
  b.box(0, 0, 0, w, h, d, wallC, { solid: true });
  b.box(0, h, 0, w + 0.3, 0.3, d + 0.3, 0x8d8a84);
  b.box(-0.9, 0.35, d / 2 + 0.02, w - 3.4, 2.2, 0.06, 0x16202b, { mat: 'darkglass' });
  b.box(-0.9, 0.35, d / 2 + 0.07, w - 3.4, 2.2, 0.01, hdr(o.light || 0xffcf8f, 0.75), { mat: 'night' });
  b.box(w / 2 - 1.3, 0, d / 2 + 0.02, 1.1, 2.3, 0.07, o.door || CHAR);
  b.box(0, 2.85, d / 2 + 0.95, w - 0.6, 0.1, 2.0, awnC, { rot: [0.2, 0, 0] });
  sign(world, name, 0, h - 0.8, d / 2 + 0.05, Math.min(w - 1, name.length * 0.52 + 1.2), 0.74, 0, { fg: o.fg || '#f6efe2', bg: o.bg, glow: 1.9, track: 0.16, serif: o.serif });
  if (h > 6) for (const sx of [-0.28, 0.28]) windowAt(world, sx * w, 4.6, d / 2, 1.5, 1.4, 0, 0.6);
  lightPool(b, 0, 0.03, d / 2 + 2.2, 5, 0xffcf8f, 0.4);
  b.pop();
}

function parkingRow(world, x, z, count, quarter, r, alongX = true, fill = 0.7) {
  for (let k = 0; k < count; k++) {
    const px = alongX ? x + k * 3.1 : x, pz = alongX ? z : z + k * 3.1;
    if (r.chance(fill)) staticCar(world, px, CURB + 0.03, pz, quarter, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
    world.b.box(alongX ? px - 1.55 : px, CURB + 0.02, alongX ? pz : pz - 1.55, alongX ? 0.14 : 5, 0.012, alongX ? 5 : 0.14, 0xe9e5d6, { mat: 'mark' });
  }
}

/** Halyard Arms: a gun shop you can walk into. Local frame: the shopfront faces +z. */
function gunShop(world, x, z, quarter) {
  const b = world.b, P = world.places, H = 4.2, wallC = 0x3b4046, steel = 0x17191d;
  b.push(x, CURB, z, quarter);
  b.box(0, 0.02, 0, 14, 0.02, 12, 0x6f6a63, { mat: 'mark' });
  wall(b, 'x', 6, -7, 7, 0, H, 0.24, wallC, [{ a: -6.2, b: 1.6, y0: 0.9, y1: 3.0, glass: true }, { a: 3.2, b: 4.8, y1: 2.4 }]);
  wall(b, 'x', -6, -7, 7, 0, H, 0.24, wallC);
  wall(b, 'z', -7, -6, 6, 0, H, 0.24, wallC);
  wall(b, 'z', 7, -6, 6, 0, H, 0.24, wallC);
  b.box(0, H, 0, 14.6, 0.35, 12.6, 0x2a2d32, { solid: true });
  for (let k = 0; k < 13; k++) b.box(-6.1 + k * 0.63, 0.9, 6.16, 0.045, 2.1, 0.045, steel, { mat: 'metal' });
  sign(world, 'HALYARD ARMS', -2.3, 3.62, 6.15, 7.2, 0.7, 0, { fg: '#e9e2d2', bg: '#1b1d21', glow: 1.9, track: 0.26, weight: 700 });
  b.box(4, 2.75, 6.6, 2.2, 0.08, 1.1, steel);
  // counter, with a glass case of pistols
  b.box(0, 0, -3.2, 9, 1.05, 0.9, 0x2b2f35, { solid: true });
  b.box(0, 1.05, -3.2, 9.2, 0.05, 1.05, 0x8a8f96, { mat: 'metal' });
  b.box(-2.2, 1.1, -3.2, 3.2, 0.3, 0.75, 0xbfe2ee, { mat: 'glass' });
  for (let k = 0; k < 5; k++) {
    b.box(-3.4 + k * 0.6, 1.12, -3.2, 0.26, 0.05, 0.1, steel, { mat: 'metal' });
    b.box(-3.48 + k * 0.6, 1.12, -3.12, 0.08, 0.05, 0.16, steel);
  }
  b.box(3, 1.1, -3.25, 0.5, 0.36, 0.42, 0x30343b);
  // long guns on the back wall
  b.box(0, 1.35, -5.83, 10.4, 2.4, 0.06, 0x4a4039);
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 5; k++) {
      const gx = -4 + k * 2 + (row % 2) * 0.5, gy = 1.65 + row * 0.52;
      b.box(gx + 0.15, gy, -5.77, 1.05, 0.07, 0.05, steel, { mat: 'metal' });
      b.box(gx - 0.5, gy - 0.05, -5.77, 0.36, 0.15, 0.05, row % 2 ? 0x5a3d26 : 0x22252a);
      b.box(gx + 0.05, gy - 0.13, -5.77, 0.08, 0.2, 0.05, steel);
    }
  }
  // shelves of ammunition, and a target on the far wall
  const tins = [0xb3261e, 0x2f6b4f, 0xe8b130, 0x23395d];
  for (let row = 0; row < 3; row++) {
    b.box(-6.58, 0.85 + row * 0.6, 0.6, 0.5, 0.05, 6.6, 0x5a4a3a);
    for (let k = 0; k < 11; k++) b.box(-6.58, 0.9 + row * 0.6, -2.4 + k * 0.6, 0.34, 0.2 + ((k + row) % 3) * 0.06, 0.42, tins[(k + row) % 4]);
  }
  b.box(6.85, 1.3, 0.5, 0.03, 1.5, 1.0, 0xe9e4d8);
  for (const [s, c] of [[0.36, 0x17191d], [0.24, 0xe9e4d8], [0.12, 0xb3261e]]) b.cyl(6.82 - s * 0.02, 2.05 - s, 0.5, s, s * 2, c, { seg: 16, rot: [0, 0, Math.PI / 2], top: s });
  for (const lx of [-3.2, 3.2]) b.box(lx, H - 0.12, 0.3, 0.3, 0.06, 5, hdr(0xfff4e2, 1.5), { mat: 'glow' });
  world.lights.push({ pos: b.toWorld(0, 3.4, 0), color: 0xfff1dc, intensity: 34, range: 16, day: 0.6 });
  world.standers.push({ pos: b.toWorld(0.8, 0, -4.4), yaw: b.yaw(0) });
  world.spots.push({ pos: b.toWorld(0.8, 0, -2.1), r: 1.5, label: (game) => game.combat.ammoLabel(), act: (game) => game.combat.buyAmmo() });
  world.spots.push({ pos: b.toWorld(-2.6, 0, -2.1), r: 1.5, label: (game) => game.combat.launcherLabel(), act: (game) => game.combat.buyLauncher() });
  world.spots.push({ pos: b.toWorld(3.6, 0, -2.1), r: 1.3, label: (game) => game.combat.armourLabel(), act: (game) => game.combat.buyArmour() });
  b.box(-2.6, 1.1, -3.2, 1.3, 0.16, 0.16, 0x4a5236);
  b.box(3.6, 1.1, -3.2, 0.5, 0.6, 0.3, 0x23262b);
  lightPool(b, 3, 0.03, 8.5, 6, 0xfff1dc, 0.4);
  P.gunCounter = b.toWorld(0.8, 0, -2.1);
  P.gunDoor = b.toWorld(4, 0, 9);
  b.pop();
}

/** Meridian Bank: a banking hall, a counter, and a vault behind it. Local frame: the front faces +z. */
function bank(world, x, z, quarter) {
  const b = world.b, P = world.places, H = 5, gold = 0xd9b45a, marble = 0xe9e4d8;
  b.push(x, CURB, z, quarter);
  b.box(0, 0.02, -2, 14, 0.02, 16, 0xcfc9bd, { mat: 'mark' });
  for (let k = 0; k < 7; k++) b.box(-6 + k * 2, 0.035, 2.6, 0.9, 0.006, 6.4, 0x8a8478, { mat: 'mark' });
  wall(b, 'x', 6, -7, 7, 0, H, 0.3, STONE, [{ a: -6, b: -1.6, y0: 0.7, y1: 3.6, glass: true }, { a: -1.1, b: 1.1, y1: 2.6 }, { a: 1.6, b: 6, y0: 0.7, y1: 3.6, glass: true }]);
  wall(b, 'x', -10, -7, 7, 0, H, 0.3, STONE);
  wall(b, 'z', -7, -10, 6, 0, H, 0.3, STONE);
  wall(b, 'z', 7, -10, 6, 0, H, 0.3, STONE);
  b.box(0, H, -2, 14.8, 0.5, 16.8, 0xcfc7b6, { solid: true });
  for (const sx of [-5.4, -1.8, 1.8, 5.4]) {
    b.cyl(sx, 0, 6.9, 0.38, H, STONE, { seg: 12, top: 0.33 });
    b.collider(sx, 0, 6.9, 0.7, H, 0.7);
  }
  b.box(0, H - 0.5, 7.0, 14.6, 0.5, 1.4, 0xcfc7b6);
  sign(world, 'MERIDIAN BANK', 0, H - 0.26, 7.72, 9, 0.62, 0, { fg: '#23395d', serif: true, track: 0.3, glow: 1.4, weight: 600 });
  // the counter, with a brass rail and glass above it
  b.box(-1.6, 0, -1.4, 10.8, 1.1, 0.8, 0x5a3d26, { solid: true });
  b.box(-1.6, 1.1, -1.4, 11, 0.06, 1.0, marble);
  b.box(-1.6, 1.16, -1.4, 10.8, 1.2, 0.04, 0xbfe2ee, { mat: 'glass' });
  b.box(-1.6, 2.36, -1.4, 10.8, 0.05, 0.08, gold, { mat: 'metal' });
  for (const sx of [-5.6, -2.9, -0.2, 2.5]) b.box(sx, 1.16, -1.25, 0.9, 0.03, 0.4, gold, { mat: 'metal' });
  for (const sx of [-4.3, -1.5]) {
    world.standers.push({ pos: b.toWorld(sx, 0, -2.6), yaw: b.yaw(0) });
    b.box(sx, 1.16, -1.75, 0.5, 0.3, 0.3, 0x30343b);
  }
  // rope posts, a writing desk, plants
  for (const sx of [-3, 0]) for (const sz of [1.2, 3.4]) {
    b.cyl(sx, 0, sz, 0.045, 0.95, gold, { seg: 8, mat: 'metal' });
    b.ball(sx, 0.98, sz, 0.07, gold, { mat: 'metal', detail: 1 });
  }
  for (const sz of [1.2, 3.4]) b.box(-1.5, 0.84, sz, 3, 0.04, 0.04, 0x7a1512);
  b.box(-6.3, 0, 3.4, 0.9, 1.05, 2.6, 0x5a3d26, { solid: true });
  for (const [px, pz] of [[6.2, 5.2], [-6.2, 5.3]]) {
    b.cyl(px, 0, pz, 0.3, 0.55, 0xb5b0a6, { seg: 10 });
    b.ball(px, 1.0, pz, 0.55, 0x3f7d3a, { scale: [1, 1.2, 1] });
  }
  // the wall in front of the vault, and the vault itself
  wall(b, 'x', -5, -7, 7, 0, H, 0.5, 0x8a8f96, [{ a: 3.6, b: 5.8, y1: 2.5 }], { mat: 'metal' });
  b.box(0, 0.03, -7.5, 13.4, 0.01, 4.6, 0x6f747b, { mat: 'mark' });
  for (let row = 0; row < 3; row++) {
    b.box(-2, 0.5 + row * 0.7, -9.5, 9, 0.05, 0.7, 0x8a8f96, { mat: 'metal' });
    for (let k = 0; k < 12; k++) {
      const cash = (k + row) % 3;
      b.box(-6 + k * 0.72, 0.55 + row * 0.7, -9.5, 0.5, cash ? 0.22 : 0.16, 0.42, cash ? 0x5c9a63 : gold, { mat: cash ? 'solid' : 'metal' });
    }
  }
  for (const sx of [-5.5, -3.5]) b.box(sx, 0, -6.4, 1.2, 0.8, 0.9, 0x4a4d53, { solid: true });
  // the door: a slab of steel on a hinge, with its own collision box that goes when it opens
  const door = new THREE.Group();
  door.position.copy(b.toWorld(3.6, 0, -4.7));
  door.rotation.y = b.yaw(0);
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.3, metalness: 0.9 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.5, 0.3), steel);
  slab.position.set(1.1, 1.25, 0);
  slab.castShadow = true;
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 20), new THREE.MeshStandardMaterial({ color: gold, roughness: 0.3, metalness: 0.9 }));
  wheel.position.set(1.1, 1.3, 0.2);
  door.add(slab, wheel);
  world.scene.add(door);
  P.vault = { door, shut: b.collider(4.7, 0, -4.7, 2.2, 2.5, 0.5), open: false, yaw: door.rotation.y, at: b.toWorld(4.7, 0, -4.7), inside: b.toWorld(0, 0, -7.6) };
  for (const lx of [-3.4, 3.4]) b.box(lx, H - 0.1, 2.4, 0.3, 0.06, 5, hdr(0xfff4e2, 1.4), { mat: 'glow' });
  b.box(0, H - 0.1, -7.5, 5, 0.06, 0.3, hdr(0xdfeaff, 1.4), { mat: 'glow' });
  world.lights.push({ pos: b.toWorld(0, 3.8, 2.2), color: 0xfff1dc, intensity: 38, range: 17, day: 0.6 });
  world.lights.push({ pos: b.toWorld(0, 3.6, -7.5), color: 0xdfeaff, intensity: 22, range: 11, day: 0.8 });
  world.spots.push({ pos: b.toWorld(-1.6, 0, 0.1), r: 2.6, label: (game) => game.jobs.tillLabel(), act: (game) => game.jobs.holdUp() });
  world.spots.push({ pos: b.toWorld(4.7, 0, -3.4), r: 1.9, when: () => !P.vault.open, label: (game) => game.jobs.vaultLabel(), act: (game) => game.jobs.drill() });
  lightPool(b, 0, 0.03, 8.6, 6, 0xfff1dc, 0.4);
  P.bankCounter = b.toWorld(-1.6, 0, 0.1);
  P.bankDoor = b.toWorld(0, 0, 9.5);
  P.bankGuard = { pos: b.toWorld(5.6, 0, 3.6), yaw: b.yaw(-2.2) };
  b.pop();
}

/** Velvet: a nightclub with a floor, a bar and people worth meeting. Local frame: the front faces +z. */
function club(world, x, z, quarter) {
  const b = world.b, P = world.places, H = 6, night = 0x1b1220, plum = 0x3a1f3f;
  b.push(x, CURB, z, quarter);
  b.box(0, 0.02, 0, 26, 0.02, 16, 0x17121c, { mat: 'mark' });
  wall(b, 'x', 8, -13, 13, 0, H, 0.3, night, [{ a: 7.6, b: 9.8, y1: 2.6 }]);
  wall(b, 'x', -8, -13, 13, 0, H, 0.3, night);
  wall(b, 'z', -13, -8, 8, 0, H, 0.3, night);
  wall(b, 'z', 13, -8, 8, 0, H, 0.3, night);
  b.box(0, H, 0, 26.6, 0.4, 16.6, 0x121016, { solid: true });
  sign(world, 'VELVET', -3, 4.5, 8.2, 9, 1.6, 0, { fg: '#ff5fb0', glow: 3.6, track: 0.4, serif: true, weight: 500 });
  b.box(-3, 3.5, 8.19, 12, 0.06, 0.06, hdr(0xff5fb0, 3), { mat: 'night' });
  // after dark the whole front is outlined: violet along the roof and down the corners, pink round the door
  tube(b, 0, H + 0.42, 8.36, 26.7, 0.09, 0.06, 0xa06bff, 2.8);
  tube(b, 0, H - 0.05, 8.36, 26.7, 0.06, 0.06, 0xff4fa8, 2.4);
  for (const sx of [-13.18, 13.18]) tube(b, sx, 0.1, 8.2, 0.08, H + 0.3, 0.08, 0xa06bff, 2.8);
  for (const sx of [7.55, 9.85]) tube(b, sx, 0, 8.24, 0.06, 2.65, 0.05, 0xff4fa8, 3);
  tube(b, 8.7, 2.62, 8.24, 2.4, 0.06, 0.05, 0xff4fa8, 3);
  // a blade sign on the corner, seen from the street both ways
  b.box(-12.2, 1.6, 9.0, 0.16, 4.9, 1.4, 0x15171b);
  for (const s of [1, -1]) {
    const m = sign(world, 'VELVET', -12.2 + s * 0.1, 4.05, 9.0, 4.4, 1.05, s > 0 ? Math.PI / 2 : -Math.PI / 2, { fg: '#c9a6ff', glow: 3.8, track: 0.3, serif: true, weight: 600 });
    m.rotation.z = -Math.PI / 2;
  }
  for (const s of [-0.72, 0.72]) tube(b, -12.2, 1.6, 9.0 + s, 0.2, 4.9, 0.04, 0xff4fa8, 2.6);
  sign(world, 'OPEN LATE', 8.7, 3.55, 8.2, 3.0, 0.45, 0, { fg: '#54ffd0', glow: 3.4, track: 0.24, weight: 700 });
  shine(world, b.toWorld(-3, 4.5, 8.4), 0xff5fb0, 1.8);
  shine(world, b.toWorld(-12.2, 4.0, 9.0), 0xa06bff, 1.4);
  b.box(8.7, 2.9, 8.9, 3.4, 0.1, 1.8, plum);
  for (const sx of [7.3, 10.1]) b.cyl(sx, 0, 9.3, 0.05, 1.0, 0xd9b45a, { seg: 6, mat: 'metal' });
  lightPool(b, 8.7, 0.03, 10, 5, 0xff5fb0, 0.5);
  // the dance floor is lit from below; its tiles are drawn by the game so they can change colour
  b.box(-5, 0, -1, 13, 0.12, 9.4, 0x0d0b10, { solid: true });
  P.clubFloor = { at: b.toWorld(-5, 0.13, -1), w: 12, d: 8.4, yaw: b.yaw(0) };
  // DJ booth
  b.box(-5, 0, -7, 5, 1.15, 1.2, plum, { solid: true });
  b.box(-5, 1.15, -7, 5.2, 0.06, 1.4, 0x0d0b10);
  for (const sx of [-6, -4]) b.cyl(sx, 1.21, -7, 0.34, 0.04, 0x15171b, { seg: 16 });
  for (const sx of [-8.4, -1.6]) b.box(sx, 0, -7.2, 1.2, 2.6, 1.0, 0x0d0b10, { solid: true });
  world.standers.push({ pos: b.toWorld(-5, 0, -7.75), yaw: b.yaw(0), look: 'party', female: false, pose: 'dance' });
  // the bar down the right-hand side
  b.box(9.4, 0, -2, 0.9, 1.12, 10, plum, { solid: true });
  b.box(9.4, 1.12, -2, 1.1, 0.06, 10.2, 0xd9b45a, { mat: 'metal' });
  b.box(12.6, 0.9, -2, 0.5, 3.2, 10, 0x0d0b10);
  for (let row = 0; row < 3; row++) for (let k = 0; k < 14; k++) {
    b.cyl(12.3, 1.3 + row * 0.85, -6.4 + k * 0.68, 0.06, 0.34, [0x2f6b4f, 0xb3261e, 0xe8b130, 0x2a8fb8, 0xf4f1ea][(k + row) % 5], { seg: 6, mat: 'gloss' });
  }
  b.box(12.34, 1.25, -2, 0.02, 2.6, 9.8, hdr(0x8a5cff, 0.8), { mat: 'night' });
  for (const sz of [-5.6, -3.2, -0.8, 1.6]) {
    b.cyl(8.3, 0, sz, 0.05, 0.75, 0xc9ced6, { seg: 6, mat: 'metal' });
    b.cyl(8.3, 0.75, sz, 0.2, 0.07, 0x7a1512, { seg: 10 });
  }
  world.standers.push({ pos: b.toWorld(11, 0, -2), yaw: b.yaw(-Math.PI / 2), look: 'party', female: false });
  world.spots.push({ pos: b.toWorld(8.3, 0, 2.6), r: 1.5, label: 'Buy a drink · $12', act: (game) => game.social.drink() });
  // booths along the front and left walls
  for (const [sx, sz, ry] of [[-11.6, 4.5, Math.PI / 2], [-11.6, 0.5, Math.PI / 2], [-6.5, 6.9, Math.PI], [-1.5, 6.9, Math.PI]]) {
    b.box(sx, 0, sz, ry === Math.PI ? 3.4 : 1.1, 0.45, ry === Math.PI ? 1.1 : 3.4, 0x5a1f3a, { solid: true });
    b.box(sx + (ry === Math.PI ? 0 : -0.45), 0.45, sz + (ry === Math.PI ? 0.45 : 0), ry === Math.PI ? 3.4 : 0.2, 0.6, ry === Math.PI ? 0.2 : 3.4, 0x5a1f3a);
  }
  for (const [sx, sz] of [[-10, 4.5], [-10, 0.5], [-6.5, 5.3], [-1.5, 5.3]]) b.cyl(sx, 0, sz, 0.4, 0.55, 0x0d0b10, { seg: 10 });
  // who is here tonight
  const floor = [[-8.6, -2.6, 0.6], [-6.2, 0.9, 2.2], [-3.4, -3.2, -0.8], [-1.6, 0.4, 3.6], [-9.2, 1.6, 1.4], [-5.4, -1.2, -2.2], [-2.6, 2.2, 2.8], [-7.4, -4.2, 0.2]];
  floor.forEach(([sx, sz, ry], k) => world.standers.push({ pos: b.toWorld(sx, 0.12, sz), yaw: b.yaw(ry), look: 'party', female: k % 4 !== 3, pose: 'dance', model: k % 4 !== 3 ? (k % 2 ? 'Female_Party_01' : 'Female_Party_02') : undefined }));
  const dates = [['Maya', 7.4, -5.6, -Math.PI / 2, 'Female_Party_01'], ['Sofia', 7.4, -3.2, -Math.PI / 2, 'Female_Party_02'], ['Elena', 7.4, -0.8, -Math.PI / 2, 'Female_Adult_13'], ['Zara', 2.4, 5.4, Math.PI, 'Female_Adult_01']];
  for (const [name, sx, sz, ry, model] of dates) world.standers.push({ pos: b.toWorld(sx, 0, sz), yaw: b.yaw(ry), look: 'party', female: true, name, model });
  world.spots.push({ pos: b.toWorld(-5, 0.12, 2.6), r: 1.6, label: 'Dance', act: (game) => game.social.dance() });
  for (const [lx, lz, c] of [[-8, -3, 0xff3fa0], [-2, 1, 0x3fd0ff], [0, 6, 0xff7a3f]]) world.lights.push({ pos: b.toWorld(lx, 4.4, lz), color: c, intensity: 70, range: 16, day: 1 });
  for (const [lx, lz] of [[7.2, -3.4], [7.2, 1.6], [-9.5, 3]]) world.lights.push({ pos: b.toWorld(lx, 3.2, lz), color: 0xffd9c0, intensity: 34, range: 11, day: 1 });
  P.clubDoor = b.toWorld(8.7, 0, 11);
  P.club = b.toWorld(0, 1.5, 0);
  b.pop();
}

// ------------------------------------------------------------ civic quarter
export function civicBlock(world, R) {
  const b = world.b;
  blockBase(world, R, PLAZA);
  b.push(-65, CURB, -200, 0);
  b.box(0, 0, 0, 44, 13, 22, STONE, { solid: true });
  b.box(0, 13, 0, 45, 0.8, 23, 0xcfc7b6);
  b.box(0, 0, 12.8, 30, 0.75, 4.2, 0xcfc7b6, { solid: true });
  b.box(0, 0, 15.5, 30, 0.5, 1.2, 0xc6beae, { solid: true });
  b.box(0, 0, 16.7, 30, 0.25, 1.2, 0xbdb5a5, { solid: true });
  for (let x = -12.25; x <= 12.3; x += 3.5) {
    b.cyl(x, 0.75, 13.6, 0.72, 10.5, STONE, { seg: 12, top: 0.62 });
    b.collider(x, 0.75, 13.6, 1.2, 10, 1.2);
    b.box(x, 11.0, 13.6, 1.7, 0.3, 1.7, 0xcfc7b6);
  }
  b.box(0, 11.3, 12.9, 30, 1.5, 4.6, STONE);
  const ped = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-15.4, 0), new THREE.Vector2(15.4, 0), new THREE.Vector2(0, 4.4)]), { depth: 4.6, bevelEnabled: false });
  b.geom(ped, 0, 12.8, 10.6, 0xdcd4c3);
  sign(world, 'TOWN HALL', 0, 12.05, 15.25, 13, 0.95, 0, { fg: '#5a5244', serif: true, track: 0.36, glow: 0.5, weight: 500 });
  b.box(0, 0.75, 11.06, 3.2, 5, 0.1, 0x4a3a2c);
  for (const sx of [-1, 1]) for (const k of [0, 1]) for (const f of [0, 1]) windowAt(world, sx * (17 + k * 3.2), 2.2 + f * 5, 11, 1.7, 3, 0, 0.5);
  // clock tower: the hands keep Meridian time
  b.box(0, 13.8, -2, 9, 23, 9, STONE);
  b.box(0, 36.8, -2, 10.4, 0.9, 10.4, 0xcfc7b6);
  b.cyl(0, 37.7, -2, 7, 8, 0x3d4654, { top: 0, seg: 4, rot: [0, Math.PI / 4, 0] });
  b.ball(0, 46, -2, 0.4, hdr(0xffd9a0, 4), { mat: 'night', detail: 0 });
  const hands = [];
  const handMat = new THREE.MeshBasicMaterial({ color: 0x1c1f24 });
  for (let f = 0; f < 4; f++) {
    const a = (f * Math.PI) / 2, nx = Math.sin(a), nz = Math.cos(a);
    b.cyl(nx * 4.52, 28.5, -2 + nz * 4.52, 3.1, 0.1, 0xfbf7ec, { seg: 28, rot: [Math.PI / 2, a, 0] });
    b.cyl(nx * 4.56, 28.52, -2 + nz * 4.56, 3.1, 0.02, hdr(0xfff1c9, 0.9), { seg: 28, rot: [Math.PI / 2, a, 0], mat: 'night' });
    for (let k = 0; k < 12; k++) {
      const t = (k / 12) * Math.PI * 2, rr = 2.65;
      const g = new THREE.BoxGeometry(0.16, k % 3 ? 0.36 : 0.62, 0.04);
      b.geom(g, nx * 4.6 + Math.cos(a) * Math.sin(t) * rr, 28.55 + Math.cos(t) * rr, -2 + nz * 4.6 - Math.sin(a) * Math.sin(t) * rr, 0x1c1f24, { rot: [0, a, -t] });
    }
    const face = new THREE.Group();
    face.position.copy(b.toWorld(nx * 4.66, 28.55, -2 + nz * 4.66));
    face.rotation.y = b.yaw(a);
    const hour = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.7, 0.04).translate(0, 0.7, 0), handMat);
    const minute = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.5, 0.04).translate(0, 1.1, 0.03), handMat);
    face.add(hour, minute);
    world.scene.add(face);
    hands.push([hour, minute]);
  }
  world.tick.push(() => {
    const h = world.sky.hours;
    for (const [hour, minute] of hands) {
      hour.rotation.z = -((h % 12) / 12) * Math.PI * 2;
      minute.rotation.z = -(h % 1) * Math.PI * 2;
    }
  });
  // forecourt
  for (const x of [-18, 18]) {
    b.cyl(x, 0, 24, 0.07, 11, 0xdfe2e6, { seg: 6, mat: 'metal', solid: true });
    b.box(x + 0.9, 9.4, 24, 1.8, 1.2, 0.03, x < 0 ? APRICOT : NAVY);
    for (const z of [26, 38, 50]) tree(world, 'cypress', x * 1.15, z, 1.3, 0);
    bench(world, x * 0.72, 0, 32, x > 0 ? -Math.PI / 2 : Math.PI / 2);
    bench(world, x * 0.72, 0, 44, x > 0 ? -Math.PI / 2 : Math.PI / 2, 0x8a5a36, true);
    lampPost(world, x * 0.5, 0, 22);
  }
  b.cyl(0, 0, 40, 2.2, 1.6, 0xb5b0a6, { seg: 12, solid: true });
  b.cyl(0, 1.6, 40, 0.5, 3.2, 0x7d8f8a, { seg: 8, mat: 'metal', top: 0.3 });
  b.ball(0, 5.2, 40, 0.6, 0x7d8f8a, { mat: 'metal' });
  b.pop();
  // library
  b.push(-103, CURB, -232, 0);
  b.box(0, 0, 0, 30, 9, 16, 0xdad4c7, { solid: true });
  b.box(0, 9, 0, 32, 0.6, 18, CHAR);
  b.box(0, 0.5, 8.03, 24, 7, 0.08, 0x16202b, { mat: 'darkglass' });
  b.box(0, 0.5, 8.09, 24, 7, 0.01, hdr(0xffd9a0, 0.6), { mat: 'night' });
  for (let x = -12; x <= 12; x += 3) b.box(x, 0, 8.4, 0.3, 9, 0.5, WHITE);
  sign(world, 'PUBLIC LIBRARY', 0, 9.9, 9.05, 12, 0.8, 0, { fg: '#f6efe2', serif: true, track: 0.22, glow: 1.6 });
  lightPool(b, 0, 0.03, 12, 10, 0xffd9a0, 0.4);
  b.pop();
  // school and its yard
  b.push(-30, CURB, -226, 0);
  windowBox(world, 0, 0, 0, 27, 10.8, 42, 'brick');
  sign(world, 'MERIDIAN SCHOOL', -13.6, 9.4, 0, 16, 0.9, -Math.PI / 2, { fg: '#f6efe2', track: 0.2, glow: 1.2 });
  b.box(0, 0, 42, 24, 0.03, 34, 0x4f7f8f, { mat: 'decal' });
  b.box(0, 0, 42, 23, 0.035, 0.14, WHITE, { mat: 'mark' });
  for (const s of [-1, 1]) {
    b.cyl(0, 0, 42 + s * 16, 0.09, 3.05, CHAR, { seg: 6, solid: true });
    b.box(0, 2.6, 42 + s * 15.5, 1.8, 1.1, 0.05, WHITE);
  }
  b.pop();
  // police station: where you are brought when they catch you
  b.push(-105, CURB, -169, 0);
  b.box(0, 0, 0, 26, 7.6, 14, 0xdcd8d0, { solid: true });
  b.box(0, 7.6, 0, 27, 0.5, 15, NAVY);
  b.box(0, 0.4, 7.03, 12, 3.2, 0.08, 0x16202b, { mat: 'darkglass' });
  b.box(0, 0.4, 7.09, 12, 3.2, 0.01, hdr(0xdfeaff, 0.6), { mat: 'night' });
  b.box(0, 3.9, 8.2, 14, 0.25, 2.6, NAVY);
  for (const sx of [-6.6, 6.6]) {
    b.cyl(sx, 0, 9.2, 0.12, 3.9, 0xdfe2e6, { seg: 8, mat: 'metal', solid: true });
    b.ball(sx, 3.3, 7.3, 0.24, hdr(0x3a6aff, 2.4), { mat: 'glow', detail: 1 });
    windowAt(world, sx * 1.55, 1.5, 7, 1.7, 1.8, 0, 0.7);
    windowAt(world, sx * 1.55, 4.9, 7, 1.7, 1.6, 0, 0.5);
  }
  sign(world, 'MERIDIAN POLICE', 0, 5.6, 7.06, 12, 0.95, 0, { fg: '#ffffff', bg: '#1f2c4d', glow: 2.0, track: 0.24, weight: 700 });
  b.box(0, 0, 14.5, 24, 0.03, 9, 0x4a4d53, { mat: 'decal' });
  for (const sx of [-7.5, 7.5]) staticCar(world, sx, 0.03, 14.5, 1, 'sedan', 0xf2f2ee, true);
  lightPool(b, 0, 0.03, 10.5, 9, 0xdfeaff, 0.4);
  world.places.policeFront = b.toWorld(0, 0, 12);
  b.pop();
}

// ------------------------------------------------------------ hospital
export function hospitalBlock(world, R, r) {
  const b = world.b;
  const { cx } = blockBase(world, R, PLAZA);
  world.places.hospitalFront = new THREE.Vector3(cx + 9, CURB, -167);
  windowBox(world, cx + 4, CURB, -214, 78, 28.8, 24, 'white');
  windowBox(world, cx + 30, CURB, -178, 26, 18, 48, 'white');
  b.box(cx - 8, CURB, -190, 44, 5.5, 24, 0xe9eef0, { solid: true });
  b.box(cx - 8, CURB + 5.5, -190, 45, 0.4, 25, 0xcfd6da);
  b.box(cx - 8, CURB + 3.6, -174.5, 26, 0.3, 7, 0xb3261e);
  for (const sx of [-12, 12]) b.cyl(cx - 8 + sx, CURB, -171.5, 0.16, 3.6, WHITE, { seg: 8, solid: true });
  sign(world, 'EMERGENCY', cx - 8, CURB + 4.5, -177.95, 11, 1.0, 0, { fg: '#ffffff', bg: '#b3261e', glow: 2.2, track: 0.26, weight: 700 });
  sign(world, 'MERIDIAN GENERAL', cx + 4, CURB + 26.4, -201.9, 30, 1.7, 0, { fg: '#23395d', track: 0.24, glow: 2.0, weight: 600 });
  for (const [x, z, ry] of [[cx - 34.95, -214, -Math.PI / 2], [cx + 4, -226.05, Math.PI]]) sign(world, '+', x, CURB + 24.5, z, 5, 5, ry, { fg: '#d92b20', bg: '#ffffff', glow: 2.4, weight: 800 });
  b.cyl(cx + 4, CURB + 29.3, -214, 9, 0.2, 0x3a3d43, { seg: 24 });
  b.cyl(cx + 4, CURB + 29.5, -214, 8.2, 0.02, 0xd9d4c8, { seg: 24, mat: 'decal' });
  b.cyl(cx + 4, CURB + 29.52, -214, 7.6, 0.02, 0x3a3d43, { seg: 24, mat: 'mark' });
  sign(world, 'H', cx + 4, CURB + 29.62, -214, 7, 7, 0, { flat: true, fg: '#f4f1ea', weight: 800, glow: 0.6 });
  b.box(cx - 14, CURB, -160, 62, 0.03, 30, 0x4a4d53, { mat: 'decal' });
  parkingRow(world, cx - 42, -150, 16, 0, r);
  parkingRow(world, cx - 42, -165, 12, 2, r);
  // an ambulance waits under the canopy
  b.box(cx - 8, CURB + 0.4, -168, 2.2, 2.3, 5.6, WHITE, { ry: Math.PI / 2, solid: true });
  b.box(cx - 8, CURB + 1.2, -166.88, 5.6, 0.35, 0.03, 0xb3261e);
  b.box(cx - 8, CURB + 2.7, -168, 1.2, 0.18, 0.4, hdr(0xff3524, 2), { mat: 'night' });
  for (const sx of [-1.8, 1.8]) for (const sz of [-1, 1]) b.cyl(cx - 8 + sx, CURB + 0.05, -168 + sz * 1.1, 0.38, 0.28, 0x15171b, { seg: 10, rot: [Math.PI / 2, 0, 0] });
  for (const [x, z] of [[cx - 50, -246], [cx - 30, -246], [cx + 50, -146], [cx - 50, -146]]) tree(world, 'oak', x, z, 1.2, CURB);
}

// ------------------------------------------------------------ galleria and cinema
export function mallBlock(world, R, r) {
  const b = world.b;
  blockBase(world, R, PLAZA);
  const x = 340, z = -65;
  b.box(x, CURB, z, 76, 13, 102, 0xe9e4d8, { solid: true });
  b.box(x, CURB + 13, z, 77, 0.6, 103, 0x8d8a84);
  const fins = [APRICOT, 0xf2c230, 0x2a8fb8, NAVY, 0x2f6b4f];
  for (let k = 0; k < 16; k++) b.box(x - 38.3, CURB + 3.6, z - 46 + k * 6.1, 0.5, 9.2, 1.6, fins[k % fins.length]);
  b.box(x - 40.5, CURB, z, 5, 16, 22, 0x18212b, { mat: 'darkglass', solid: true });
  b.box(x - 43.05, CURB + 0.4, z, 0.02, 14.6, 20, hdr(0xffe3b8, 0.5), { mat: 'night' });
  sign(world, 'GALLERIA', x - 43.12, CURB + 12.6, z, 16, 2.0, -Math.PI / 2, { fg: '#fff4d9', glow: 2.6, track: 0.42, weight: 400, serif: true });
  b.box(x - 46, CURB + 4.4, z, 6, 0.3, 24, CHAR);
  lightPool(b, x - 47, CURB + 0.03, z, 12, 0xffd9a0, 0.5);
  // cinema on the south side
  b.box(x - 6, CURB + 4.6, z + 53.5, 34, 0.5, 5, 0xb3261e);
  sign(world, 'CINEMA', x - 6, CURB + 7.4, z + 56.05, 16, 2.6, 0, { fg: '#ffd27a', bg: '#1b1220', glow: 2.8, track: 0.4, weight: 700 });
  for (let k = 0; k < 22; k++) b.ball(x - 22.3 + k * 1.55, CURB + 4.9, z + 56.1, 0.13, hdr(0xffd27a, 4), { mat: 'night', detail: 0 });
  const posters = [0x2a8fb8, 0xb3261e, 0xe8b130, 0x5b3a8c];
  posters.forEach((c, k) => {
    b.box(x - 18 + k * 8, CURB + 0.8, z + 51.12, 4.4, 3.2, 0.06, c);
    b.box(x - 18 + k * 8, CURB + 0.8, z + 51.17, 4.4, 3.2, 0.01, hdr(c, 0.8), { mat: 'night' });
  });
  for (const [dx, dz] of [[-20, -30], [5, 10], [20, -20], [-10, 34]]) b.box(x + dx, CURB + 13.6, z + dz, 5, 1.6, 4, 0x9a968f);
  b.box(x, CURB + 13.6, z, 8, 0.5, 60, 0x9fd0e0, { mat: 'glass' });
  // car park along the avenue
  b.box(284, CURB, z, 22, 0.03, 100, 0x4a4d53, { mat: 'decal' });
  parkingRow(world, 279, z - 46, 30, 3, r, false);
  parkingRow(world, 289.5, z - 46, 30, 1, r, false, 0.5);
}

// ------------------------------------------------------------ Café Sol and its street
export function cafeBlock(world, R, r) {
  const b = world.b, P = world.places;
  blockBase(world, R, PLAZA);
  b.push(CAFE.x, CURB, CAFE.z, CAFE.quarter);
  const H = 4.2, wallC = 0xf1e3c6;
  b.box(0, 0.02, 0, 14, 0.02, 10, 0xc9a273, { mat: 'mark' });
  wall(b, 'x', 5, -7, 7, 0, H, 0.24, wallC, [{ a: -6.4, b: -1.5, y0: 0.5, y1: 3.0, glass: true }, { a: -0.75, b: 0.75, y1: 2.4 }, { a: 1.5, b: 6.4, y0: 0.5, y1: 3.0, glass: true }]);
  wall(b, 'x', -5, -7, 7, 0, H, 0.24, wallC);
  wall(b, 'z', -7, -5, 5, 0, H, 0.24, wallC, [{ a: -2, b: 2.5, y0: 1.0, y1: 2.8, glass: true }]);
  wall(b, 'z', 7, -5, 5, 0, H, 0.24, wallC);
  b.box(0, H, 0, 14.8, 0.35, 10.8, 0x8d8a84, { solid: true });
  for (let k = 0; k < 7; k++) b.box(-6 + k * 2, 3.15, 6.1, 2, 0.09, 2.3, k % 2 ? WHITE : APRICOT, { rot: [0.22, 0, 0] });
  sign(world, 'CAFÉ SOL', 0, 3.72, 5.16, 6, 0.8, 0, { fg: '#e2632a', serif: true, track: 0.2, glow: 2.4, weight: 600 });
  b.ball(-3.7, 3.72, 5.2, 0.3, hdr(0xffb54a, 2), { mat: 'glow', detail: 2, scale: [1, 1, 0.3] });
  // counter, machine, pastries, menu
  b.box(-1.5, 0, -3.1, 8, 1.05, 0.85, 0x8a5a36, { solid: true });
  b.box(-1.5, 1.05, -3.1, 8.2, 0.06, 1.0, WHITE, { mat: 'gloss' });
  b.box(-4.2, 1.11, -3.2, 0.9, 0.55, 0.55, 0xc9ced6, { mat: 'metal' });
  b.box(1.0, 1.11, -3.1, 1.8, 0.5, 0.6, 0xbfe2ee, { mat: 'glass' });
  for (let k = 0; k < 6; k++) b.ball(0.35 + k * 0.26, 1.24, -3.1, 0.09, [0xd9a35a, 0xb3261e, 0xf2e2b8][k % 3], { detail: 0 });
  sign(world, 'ESPRESSO 4 · FLAT WHITE 5 · LUNCH PLATE 12', -1.5, 3.0, -4.84, 8.4, 0.5, 0, { fg: '#f1e3c6', bg: '#2b2520', glow: 1.3, track: 0.1 });
  world.standers.push({ pos: b.toWorld(-1.5, 0, -4.0), yaw: b.yaw(0) });
  world.spots.push({ pos: b.toWorld(-1.5, 0, -1.9), r: 1.8, label: 'Order lunch and a coffee · $14', act: (game) => game.life.eat('cafe') });
  P.cafeCounter = b.toWorld(-1.5, 0, -1.9);
  // tables
  for (const [x, z] of [[-4.6, 2.8], [-1.6, 3.0], [4.2, 2.8], [4.6, -1.6]]) {
    b.cyl(x, 0, z, 0.05, 0.72, CHAR, { seg: 6 });
    b.cyl(x, 0.72, z, 0.42, 0.05, 0xe9e2d2, { seg: 12 });
    b.collider(x, 0, z, 0.8, 0.75, 0.8);
    for (const s of [-1, 1]) {
      b.cyl(x + s * 0.75, 0, z, 0.19, 0.45, 0x5a3d26, { seg: 8 });
      b.box(x + s * 0.93, 0.45, z, 0.06, 0.42, 0.36, 0x5a3d26);
    }
  }
  world.sitters.push({ pos: b.toWorld(4.2 - 0.75, 0.5, 2.8), yaw: b.yaw(Math.PI / 2) });
  world.spots.push({ pos: b.toWorld(-1.6, 0, 2.1), r: 1.3, label: 'Take a table', act: (game) => game.player.sit(p0(-1.6 + 0.75, 0.5, 3.0), yw - Math.PI / 2, p0(-1.6, 0, 2.0)) });
  const tf = b.tf.clone(), yw = b.yaw(0);
  function p0(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(tf); }
  for (const x of [-4, -1, 2, 5]) {
    b.box(x, H - 1.0, 1, 0.02, 1.0, 0.02, CHAR);
    b.cyl(x, H - 1.3, 1, 0.2, 0.3, 0xf1c27a, { top: 0.06, seg: 10 });
    b.cyl(x, H - 1.31, 1, 0.21, 0.31, hdr(0xffc27a, 1.5), { top: 0.07, seg: 10, mat: 'night' });
  }
  world.lights.push({ pos: b.toWorld(0, 3.3, 0.5), color: 0xffd9a8, intensity: 34, range: 16, day: 0.5 });
  // terrace
  umbrellaTable(world, -4.4, 0, 9.4, APRICOT);
  umbrellaTable(world, 0, 0, 10.6, WHITE);
  umbrellaTable(world, 4.4, 0, 9.4, APRICOT);
  for (const x of [-7.4, 7.4]) planter(world, x, 0, 12.6, 1, 0xf2c230);
  lightPool(b, 0, 0.03, 9.5, 9, 0xffcf8f, 0.4);
  P.cafeDoor = b.toWorld(0, 0, 7.4);
  b.pop();
  // the rest of Park Avenue East, then the side street
  const row = [['PAGE & SPINE', 0x2f4a3a, 0xe9e2d2, true], ['BLOOM', 0xf1d9d2, 0xd98a9a, true], ['OVEN BAKERY', 0xe9d7b2, 0xb3261e, false], ['THREADS', 0x23395d, WHITE, false], ['PHARMACY', WHITE, 0x2f6b4f, false]];
  row.forEach(([name, wallC2, awn, serif], k) => {
    const dark = wallC2 === 0x2f4a3a || wallC2 === 0x23395d;
    shop(world, 24, 51 + k * 14, 3, 13, 12, k % 2 ? 7.6 : 5.2, wallC2, awn, name, { serif, fg: dark ? '#f6efe2' : '#30343b' });
  });
  // Threads keeps a rail outside its door: the same clothes Marea sells in Marisol
  world.places.threads = new THREE.Vector3(16.4, CURB, 98.2);
  world.b.box(16.9, CURB, 96.4, 0.5, 1.5, 1.6, 0x8a6a4a);
  for (let k = 0; k < 5; k++) world.b.box(16.9, CURB + 0.5, 95.8 + k * 0.3, 0.52, 0.9, 0.08, [0x23395d, 0xb3261e, 0xe9e4d8, 0x2f6b4f, 0x15171b][k]);
  world.spots.push({ pos: world.places.threads, r: 1.7, label: 'Look through the rail at Threads', act: (game) => game.shops.open('clothes') });
  gunShop(world, 80, 24, 2);
  bank(world, 50, 24, 2);
  shop(world, 65, 24, 2, 14, 12, 5.4, 0xb3261e, 0xf2c230, 'NOODLE BAR', { fg: '#fff4d9' });
  highrise(world, 92, 92, 30, 30, 61.2, r, 'ribbon');
  apartmentSlab(world, 92, 50, 36, 15, 8, 'brick');
  for (const [x, z] of [[52, 60], [62, 100], [46, 112], [60, 42]]) tree(world, 'oak', x, z, 1.15, CURB);
  parkingRow(world, 44, 74, 6, 1, r, false);
  world.b.box(46, CURB, 82, 12, 0.03, 26, 0x4a4d53, { mat: 'decal' });
}

// ------------------------------------------------------------ harbour market
export function marketBlock(world, R, r) {
  const b = world.b;
  const { cx, cz } = blockBase(world, R, PLAZA);
  const colors = [APRICOT, 0x2a8fb8, 0xf2c230, 0x2f6b4f, 0xb3261e];
  const fruit = [0xe2632a, 0xf2c230, 0xb3261e, 0x6fa64c, 0x8a3a8c, 0xf4f1ea];
  for (let row = 0; row < 2; row++) {
    for (let k = 0; k < 5; k++) {
      const x = cx - 32 + k * 16, z = cz - 14 + row * 28, c = colors[(k + row * 2) % colors.length];
      for (const [dx, dz] of [[-2.6, -1.7], [2.6, -1.7], [-2.6, 1.7], [2.6, 1.7]]) b.cyl(x + dx, CURB, z + dz, 0.06, 2.7, 0xf4f1ea, { seg: 6 });
      for (let s = 0; s < 6; s++) b.box(x - 2.5 + s * 1.0, CURB + 2.75, z, 1.0, 0.08, 4.2, s % 2 ? WHITE : c, { rot: [0, 0, 0] });
      b.box(x, CURB, z, 4.6, 0.85, 1.6, 0x9a7650, { solid: true });
      for (let s = 0; s < 4; s++) {
        b.box(x - 1.65 + s * 1.1, CURB + 0.85, z, 0.95, 0.22, 1.3, 0x6b4a2e);
        const f = fruit[(s + k + row) % fruit.length];
        for (let q = 0; q < 6; q++) b.ball(x - 1.95 + s * 1.1 + (q % 3) * 0.3, CURB + 1.16, z - 0.3 + Math.floor(q / 3) * 0.55, 0.15, f, { detail: 0 });
      }
      world.standers.push({ pos: new THREE.Vector3(x, CURB, z + (row ? -1.5 : 1.5)), yaw: row ? Math.PI : 0 });
      lightPool(b, x, CURB + 0.03, z + (row ? 2 : -2), 5, 0xffcf8f, 0.4);
    }
  }
  // string lights across the square
  for (const z of [cz - 28, cz, cz + 28]) {
    for (const x of [cx - 44, cx + 44]) b.cyl(x, CURB, z, 0.08, 5.2, CHAR, { seg: 6, solid: true });
    for (let k = 0; k <= 40; k++) {
      const u = k / 40;
      b.ball(cx - 44 + u * 88, CURB + 5.1 - Math.sin(u * Math.PI) * 0.9, z, 0.09, hdr([0xffd9a0, 0xff9a6a, 0xa8e8ff][k % 3], 3.4), { mat: 'night', detail: 0 });
    }
  }
  sign(world, 'HARBOR MARKET', cx, CURB + 5.4, cz - 46, 20, 1.5, Math.PI, { fg: '#f6efe2', bg: '#2a6f6a', serif: true, track: 0.24, glow: 1.8 });
  for (const sx of [-10.5, 10.5]) b.cyl(cx + sx, CURB, cz - 46, 0.2, 6.2, 0x2a6f6a, { seg: 8, solid: true });
  // food trucks
  for (const [x, z, c, name] of [[cx + 40, cz + 44, APRICOT, 'TACOS'], [cx + 26, cz + 44, 0x2a8fb8, 'GELATO']]) {
    b.box(x, CURB + 0.5, z, 6, 2.6, 2.4, c, { solid: true });
    b.box(x - 0.5, CURB + 1.5, z - 1.22, 3, 1.1, 0.03, hdr(0xffe3b8, 1.0), { mat: 'glow' });
    b.box(x - 0.5, CURB + 2.7, z - 1.9, 3.6, 0.06, 1.4, WHITE, { rot: [-0.25, 0, 0] });
    sign(world, name, x - 0.5, CURB + 2.75, z - 1.23, 2.6, 0.45, Math.PI, { fg: '#ffffff', glow: 1.6, weight: 800, track: 0.2 });
    for (const sx of [-2, 2]) b.cyl(x + sx, CURB + 0.05, z - 1.05, 0.4, 0.3, 0x15171b, { seg: 10, rot: [Math.PI / 2, 0, 0] });
  }
  for (const [x, z] of [[cx - 46, cz - 44], [cx + 46, cz - 44], [cx - 46, cz + 46], [cx, cz + 46], [cx - 20, cz + 46]]) tree(world, 'palm', x, z, 1.1, CURB);
  for (const x of [cx - 16, cx, cx + 16]) bench(world, x, CURB, cz + 40, Math.PI, 0x8a5a36, x === cx);
  world.walkLoops.push({ y: CURB, pts: [{ x: cx - 38, z: cz }, { x: cx + 38, z: cz }, { x: cx + 38, z: cz + 34 }, { x: cx - 38, z: cz + 34 }] });
  world.standers.push({ pos: new THREE.Vector3(cx + 10, CURB, cz - 40), yaw: Math.PI, name: 'Nika', role: 'friend', model: 'Female_Adult_02', female: true });
}

// ------------------------------------------------------------ hotel and harbour shops
export function harborBlock(world, R, r) {
  const b = world.b;
  const { cx, cz } = blockBase(world, R, PLAZA);
  apartmentSlab(world, cx + 22, cz + 22, 46, 18, 12, 'white', 0xfff6ea);
  sign(world, 'HOTEL MERIDIAN', cx + 22, CURB + 45.4, cz + 31.2, 26, 2.2, 0, { fg: '#ffd9a0', glow: 2.8, track: 0.34, serif: true, weight: 500 });
  // a gold line round its roof, and the patio by Velvet under a string of lights
  for (const [gx, gz, gw, gd] of [[0, 9.24, 46.5, 0.08], [0, -9.24, 46.5, 0.08], [23.24, 0, 0.08, 18.5], [-23.24, 0, 0.08, 18.5]]) tube(b, cx + 22 + gx, CURB + 12 * CH + 0.3, cz + 22 + gz, gw, 0.14, gd, 0xffc46a, 2.2);
  for (let k = 0; k <= 24; k++) {
    const x = cx - 46 + k * 1.1, sag = Math.sin((k / 24) * Math.PI) * 0.6;
    b.ball(x, CURB + 3.3 - sag, cz + 50.5, 0.07, hdr([0xffd9a0, 0xff4fa8, 0x3fe0ff][k % 3], 3), { mat: 'night', detail: 0 });
  }
  for (const x of [cx - 46, cx - 19.6]) b.cyl(x, CURB, cz + 50.5, 0.05, 3.4, CHAR, { seg: 6 });
  shine(world, new THREE.Vector3(cx + 22, CURB + 45.4, cz + 31.2), 0xffd9a0, 1.6);
  b.box(cx + 22, CURB + 4.2, cz + 36, 16, 0.3, 9, CHAR);
  for (const sx of [-7, 7]) b.cyl(cx + 22 + sx, CURB, cz + 39.5, 0.16, 4.2, 0xc9ced6, { seg: 8, mat: 'metal', solid: true });
  lightPool(b, cx + 22, CURB + 0.03, cz + 36, 9, 0xffd9a0, 0.5);
  staticCar(world, cx + 22, CURB + 0.03, cz + 38, 1, 'sedan', 0x1d2228);
  club(world, cx - 34, cz + 36, 0);
  for (const x of [-44, -38, -30, -24]) umbrellaTable(world, cx + x, CURB, cz + 48, x % 4 ? WHITE : 0x2a6f6a);
  [['SURF SHOP', 0x8fd6d0, APRICOT], ['ICE CREAM', 0xf7d6e0, 0xd98a9a], ['DELI', 0xe9e2d2, 0x2f6b4f], ['RECORDS', 0x30343b, 0xf2c230]].forEach(([name, wallC, awn], k) => {
    shop(world, cx - 42 + k * 15, R.z0 + 18, 2, 14, 12, k % 2 ? 5.2 : 7.4, wallC, awn, name, { fg: wallC === 0x30343b ? '#f6efe2' : '#30343b' });
  });
  highrise(world, cx + 34, cz - 22, 27, 27, 50.4, r, 'stone');
  for (const [x, z] of [[cx - 8, cz + 6], [cx - 30, cz + 4], [cx + 2, cz + 44], [cx - 10, cz - 14]]) tree(world, 'palm', x, z, 1.15, CURB);
  bench(world, cx - 18, CURB, cz + 4, 0);
}

// ------------------------------------------------------------ sports and fuel
export function sportsBlock(world, R, r) {
  const b = world.b;
  const { cx, cz } = blockBase(world, R, LAWN);
  // pitch
  const px = cx, pz = cz + 20, W = 66, D = 42, Y = CURB + 0.03;
  b.box(px, CURB, pz, W + 8, 0.03, D + 8, 0x4f9440, { mat: 'decal' });
  for (let k = 0; k < 6; k++) b.box(px - W / 2 + (k + 0.5) * (W / 6), Y, pz, W / 6, 0.012, D, k % 2 ? 0x5aa64a : 0x4f9a42, { mat: 'mark' });
  const line = (x, z, w, d) => b.box(x, Y + 0.012, z, w, 0.012, d, 0xf4f1ea, { mat: 'mark' });
  line(px, pz - D / 2, W, 0.2);
  line(px, pz + D / 2, W, 0.2);
  line(px - W / 2, pz, 0.2, D);
  line(px + W / 2, pz, 0.2, D);
  line(px, pz, 0.2, D);
  for (const s of [-1, 1]) {
    line(px + s * (W / 2 - 8), pz, 0.2, 22);
    line(px + s * (W / 2 - 4), pz - 11, 8, 0.2);
    line(px + s * (W / 2 - 4), pz + 11, 8, 0.2);
    for (const gz of [-3.6, 3.6]) b.cyl(px + s * W / 2, CURB, pz + gz, 0.07, 2.5, WHITE, { seg: 6, solid: true });
    b.box(px + s * W / 2, CURB + 2.44, pz, 0.12, 0.12, 7.3, WHITE);
    b.box(px + s * (W / 2 + 1), CURB, pz, 0.03, 2.4, 7.2, 0xe9eef0, { mat: 'glass' });
  }
  const ring = new THREE.RingGeometry(5.9, 6.1, 32).rotateX(-Math.PI / 2);
  b.geom(ring, px, Y + 0.02, pz, 0xf4f1ea, { mat: 'mark' });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = px + sx * (W / 2 + 5), z = pz + sz * (D / 2 + 5);
    b.cyl(x, CURB, z, 0.2, 16, 0x8a8f96, { seg: 6, mat: 'metal', solid: true });
    b.box(x, CURB + 16, z, 2.4, 1.2, 0.4, CHAR, { ry: Math.atan2(px - x, pz - z) });
    b.box(x - sx * 0.3, CURB + 16.1, z - sz * 0.3, 2.0, 1.0, 0.1, hdr(0xf2f6ff, 4), { ry: Math.atan2(px - x, pz - z), mat: 'night' });
    lightPool(b, px + sx * W * 0.25, Y + 0.03, pz + sz * D * 0.24, 22, 0xe6f0ff, 0.4);
  }
  for (let k = 0; k < 3; k++) b.box(px, CURB + k * 0.45, pz - D / 2 - 5 - k * 0.9, 40, 0.45, 0.9, k % 2 ? 0x8a9199 : 0x9aa2ab, { solid: true });
  // gym
  b.box(cx + 26, CURB, R.z0 + 20, 52, 8.4, 24, 0x18212b, { mat: 'darkglass', solid: true });
  b.box(cx + 26, CURB + 8.4, R.z0 + 20, 53, 0.5, 25, CHAR);
  b.box(cx + 26, CURB + 0.4, R.z0 + 32.06, 50, 7.4, 0.02, hdr(0xe6f0ff, 0.42), { mat: 'night' });
  b.box(cx + 26, CURB + 0.4, R.z0 + 7.94, 50, 7.4, 0.02, hdr(0xe6f0ff, 0.42), { mat: 'night' });
  sign(world, 'PULSE GYM', cx + 26, CURB + 6.6, R.z0 + 7.9, 14, 1.4, Math.PI, { fg: '#e2632a', glow: 2.8, track: 0.3, weight: 800 });
  // fuel
  const fx = R.x0 + 24, fz = R.z0 + 22;
  b.box(fx, CURB, fz, 30, 0.03, 26, 0x4a4d53, { mat: 'decal' });
  b.box(fx, CURB + 5, fz, 18, 0.6, 11, WHITE);
  b.box(fx, CURB + 5, fz, 18.2, 0.24, 11.2, APRICOT);
  b.box(fx, CURB + 4.96, fz, 16, 0.03, 9, hdr(0xfff4e2, 1.6), { mat: 'night' });
  lightPool(b, fx, CURB + 0.04, fz, 12, 0xfff4e2, 0.55);
  for (const [dx, dz] of [[-7, -4], [7, -4], [-7, 4], [7, 4]]) b.cyl(fx + dx, CURB, fz + dz, 0.2, 5, 0xdfe2e6, { seg: 8, mat: 'metal', solid: true });
  for (const dz of [-3, 3]) {
    b.box(fx, CURB, fz + dz, 5, 0.2, 1.2, 0xbdb9b0);
    for (const dx of [-1.4, 1.4]) {
      b.box(fx + dx, CURB + 0.2, fz + dz, 0.7, 1.6, 0.5, WHITE, { solid: true });
      b.box(fx + dx, CURB + 1.2, fz + dz + 0.26, 0.5, 0.3, 0.02, hdr(0x9fd8ff, 1.2), { mat: 'glow' });
    }
  }
  shop(world, fx + 0, fz + 15.5, 2, 12, 6, 3.6, WHITE, APRICOT, 'FUEL & GO', { fg: '#30343b' });
  world.places.fuel = new THREE.Vector3(fx, CURB, fz - 9);
  world.places.gym = new THREE.Vector3(cx + 26, CURB, R.z0 + 3);
  // Fresh Coat: drive in wanted, drive out in another colour
  b.push(fx + 22, CURB, fz, 2);
  b.box(0, 0.02, 0, 9.4, 0.02, 12, 0x55585e, { mat: 'mark' });
  wall(b, 'x', -6, -5, 5, 0, 4.4, 0.25, 0xd9dde2);
  wall(b, 'z', -5, -6, 6, 0, 4.4, 0.25, 0xd9dde2);
  wall(b, 'z', 5, -6, 6, 0, 4.4, 0.25, 0xd9dde2);
  b.box(0, 4.4, 0, 10.6, 0.3, 12.6, 0x30343b, { solid: true });
  b.box(0, 3.5, 6, 10, 0.9, 0.3, 0x30343b);
  sign(world, 'FRESH COAT', 0, 3.62, 6.17, 7.4, 0.66, 0, { fg: '#ffffff', bg: '#e2632a', glow: 2.2, track: 0.24, weight: 800 });
  for (let k = 0; k < 5; k++) b.box(-4.86, 0.6 + k * 0.55, 0, 0.03, 0.34, 11, [0xb3261e, 0xf2c230, 0x2f6b4f, 0x1f4e8c, 0x5b3a8c][k], { mat: 'gloss' });
  for (let k = 0; k < 6; k++) b.cyl(3.9 + (k % 2) * 0.5, 0, -5.2 + Math.floor(k / 2) * 0.6, 0.2, 0.5, [0xb3261e, 0xf2c230, 0x2a8fb8, 0xe9e4d8, 0x2f6b4f, 0x15171b][k], { seg: 10, mat: 'gloss' });
  b.box(0, 4.3, 0, 6, 0.06, 0.3, hdr(0xfff4e2, 1.6), { mat: 'glow' });
  world.lights.push({ pos: b.toWorld(0, 3.6, 0), color: 0xfff1dc, intensity: 30, range: 14, day: 0.5 });
  world.driveSpots.push({ pos: b.toWorld(0, 0, -0.5), r: 3.6, label: (game) => game.empire.sprayLabel(), act: (game) => game.empire.spray() });
  world.places.spray = b.toWorld(0, 0, 10);
  b.pop();
  // two people worth knowing: one trains here, one works the pumps
  world.standers.push({ pos: new THREE.Vector3(cx + 14, CURB, R.z0 + 5.2), yaw: Math.PI, name: 'Dev', role: 'friend', model: 'Male_Adult_17', female: false });
  world.standers.push({ pos: new THREE.Vector3(fx + 3.5, CURB, fz + 11.2), yaw: Math.PI, name: 'Luis', role: 'friend', model: 'Delivery_Male_01', female: false });
  b.box(R.x0 + 8, CURB, R.z0 + 8, 1.6, 9, 0.5, CHAR, { solid: true });
  sign(world, 'FUEL', R.x0 + 8, CURB + 7.4, R.z0 + 7.72, 1.5, 1.1, Math.PI, { fg: '#ffffff', bg: '#e2632a', glow: 2.6, weight: 800 });
  sign(world, 'FUEL', R.x0 + 8, CURB + 7.4, R.z0 + 8.28, 1.5, 1.1, 0, { fg: '#ffffff', bg: '#e2632a', glow: 2.6, weight: 800 });
  for (const [x, z] of [[cx - 44, cz + 50], [cx + 44, cz + 50], [cx + 50, cz - 6]]) tree(world, 'oak', x, z, 1.2, CURB);
}
