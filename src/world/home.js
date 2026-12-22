import * as THREE from 'three';
import { wall } from '../core/builder.js';
import { CURB, HOME } from './layout.js';
import { hdr, damp } from '../core/util.js';
import { tree, sign, lightPool, umbrellaTable, planter, lampPost } from './props.js';

const WHITE = 0xf4f1ea, CHAR = 0x30343b, WOOD = 0xa9764a, OAK = 0xc9a273, NAVY = 0x23395d, APRICOT = 0xe2632a;

function chair(b, x, y, z, ry, color = WOOD) {
  const c = Math.cos(ry), s = Math.sin(ry);
  b.box(x, y + 0.42, z, 0.44, 0.05, 0.44, color, { ry });
  b.box(x - s * 0.2, y + 0.47, z - c * 0.2, 0.44, 0.45, 0.05, color, { ry });
  b.box(x, y, z, 0.38, 0.42, 0.38, 0x2b2f35, { ry });
  b.collider(x, y, z, 0.46, 0.5, 0.46);
}

function pottedPlant(b, x, y, z, s = 1) {
  b.cyl(x, y, z, 0.2 * s, 0.4 * s, 0xd8d2c6, { top: 0.26 * s, seg: 10 });
  b.ball(x, y + 0.95 * s, z, 0.45 * s, 0x3f8a45, { scale: [1, 1.25, 1] });
  b.ball(x + 0.2 * s, y + 0.7 * s, z + 0.15 * s, 0.3 * s, 0x4f9c52);
  b.collider(x, y, z, 0.5 * s, 1.2 * s, 0.5 * s);
}

function lounger(b, x, y, z, ry = 0) {
  b.box(x, y + 0.25, z, 0.7, 0.08, 1.5, 0xf4f1ea, { ry });
  b.box(x - Math.sin(ry) * 0.95, y + 0.3, z - Math.cos(ry) * 0.95, 0.7, 0.08, 0.6, 0xf4f1ea, { rot: [-0.7, ry, 0] });
  b.box(x, y, z, 0.6, 0.25, 1.3, 0x8a5a36, { ry });
  b.collider(x, y, z, 0.7, 0.35, 1.5, 0, ry);
}

export function buildHome(world) {
  const b = world.b;
  b.push(HOME.x, CURB + 0.02, HOME.z, HOME.quarter);
  const F = 0.3, H = 3.0, T = 0.24;
  const P = world.places;

  // ---- shell
  b.box(0, 0, 0, 16.5, F, 12.5, 0xcfc9bd, { solid: true });
  b.box(-3.25, F, 3, 9.3, 0.015, 5.8, OAK, { mat: 'decal' });
  b.box(4.75, F, 2.25, 6.3, 0.015, 7.3, 0xd9d3c7, { mat: 'decal' });
  b.box(-4.75, F, -3, 6.3, 0.015, 5.8, 0xbfa07a, { mat: 'decal' });
  b.box(0.35, F, -3.75, 3.5, 0.015, 4.3, 0xa9c2c9, { mat: 'decal' });
  b.box(5.1, F, -3.75, 5.6, 0.015, 4.3, OAK, { mat: 'decal' });
  b.box(0, F, -0.75, 2.8, 0.015, 1.4, OAK, { mat: 'decal' });
  const W = (axis, fixed, from, to, ops, color = WHITE) => wall(b, axis, fixed, from, to, F, H, T, color, ops);
  W('x', 6, -8, 8, [{ a: -7, b: -1.2, y0: 0, y1: 2.6, glass: true }, { a: 0, b: 1.1 }, { a: 2.6, b: 7.2, y0: 0.5, y1: 2.5, glass: true }]);
  W('x', -6, -8, 8, [{ a: -6.5, b: -3, y0: 0.95, y1: 2.3, glass: true }, { a: -0.1, b: 1.1, y0: 1.6, y1: 2.25, glass: true }, { a: 3.6, b: 6.8, y0: 0.95, y1: 2.3, glass: true }]);
  W('z', -8, -6, 6, [{ a: -4.5, b: -1.6, y0: 0.95, y1: 2.3, glass: true }, { a: 1.5, b: 4.5, y0: 0.4, y1: 2.5, glass: true }]);
  W('z', 8, -6, 6, [{ a: -5, b: -2.6, y0: 0.95, y1: 2.3, glass: true }, { a: 0.9, b: 4, y0: 1.15, y1: 2.25, glass: true }]);
  W('x', 0, -8, -1.5, [{ a: -3.3, b: -2.3 }], 0xe9e4d8);
  W('z', -1.5, -6, 0, [], 0xe9e4d8);
  W('x', -1.5, -1.5, 8, [{ a: -0.6, b: 0.4 }, { a: 3.1, b: 4.15 }], 0xe9e4d8);
  W('z', 2.2, -6, -1.5, [], 0xe9e4d8);
  for (let x = -7; x <= -1.2; x += 1.45) b.box(x, F, 6, 0.07, 2.6, 0.1, CHAR);
  b.box(-4.1, F + 2.6, 6, 5.9, 0.07, 0.1, CHAR);
  b.box(8.17, F, -0.9, 0.08, H, 3.0, 0x8a6a4a); // a timber panel beside the carport
  // roof slab doubles as the terrace floor
  const RY = F + H;
  b.box(0, RY, 0, 17.6, 0.3, 13.6, 0xeceae4, { solid: true });
  b.box(0, RY + 0.3, 0, 16.6, 0.02, 12.6, 0xb48a5c, { mat: 'decal' });

  // ---- porch and front door
  b.box(0.55, 0, 7.2, 3.6, F, 2.4, 0xb9b4a9, { solid: true });
  b.box(0.55, 0, 8.7, 3.6, 0.15, 0.6, 0xb9b4a9, { solid: true });
  b.box(0.55, F + 2.55, 7.3, 4, 0.14, 2.7, CHAR);
  for (const sx of [-1.2, 2.3]) b.cyl(sx, F, 8.4, 0.05, 2.55, CHAR, { seg: 6 });
  lightPool(b, 0.55, F + 0.02, 7.3, 3.6, 0xffcf8f, 0.55);
  b.box(1.75, F + 1.5, 6.14, 0.5, 0.36, 0.02, 0x14181d);
  sign(world, '12', 1.75, F + 1.68, 6.16, 0.42, 0.3, 0, { fg: '#f4f1ea', serif: true, glow: 1.2 });
  const door = new THREE.Group();
  door.position.copy(b.toWorld(0, F, 6));
  door.rotation.y = b.yaw(0);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.15, 0.06), new THREE.MeshStandardMaterial({ color: APRICOT, roughness: 0.5 }));
  leaf.position.set(0.55, 1.075, 0);
  leaf.castShadow = true;
  door.add(leaf);
  world.scene.add(door);
  const doorAt = b.toWorld(0.55, F, 6), base = door.rotation.y;
  world.tick.push((dt, t, p) => {
    const open = p.distanceTo(doorAt) < 3.2;
    door.rotation.y = damp(door.rotation.y, base + (open ? 1.45 : 0), 6, dt); // swings inward
  });

  // ---- living room
  b.box(-5, F + 0.015, 2.7, 4.4, 0.012, 3.0, 0xe2d7c2, { mat: 'mark' });
  b.box(-5, F, 4.0, 3.2, 0.42, 1.0, 0x5d6f80, { solid: true });
  b.box(-5, F + 0.42, 4.42, 3.2, 0.46, 0.2, 0x55677a);
  b.box(-6.5, F + 0.42, 4.0, 0.2, 0.3, 1.0, 0x55677a);
  b.box(-3.0, F, 3.1, 1.0, 0.42, 1.8, 0x5d6f80, { solid: true });
  for (const x of [-5.9, -4.9, -3.9]) b.box(x, F + 0.42, 3.9, 0.9, 0.12, 0.8, 0x6f8294);
  b.box(-5.5, F + 0.55, 4.25, 0.5, 0.4, 0.14, APRICOT, { rot: [-0.25, 0, 0] });
  b.box(-5, F, 2.45, 1.3, 0.34, 0.7, WOOD, { solid: true });
  b.box(-5.2, F + 0.34, 2.45, 0.3, 0.04, 0.22, NAVY);
  b.cyl(-4.7, F + 0.34, 2.5, 0.07, 0.1, 0xf4f1ea, { seg: 8 });
  b.box(-5.4, F, 0.4, 2.8, 0.5, 0.45, CHAR, { solid: true });
  b.box(-5.4, F + 0.78, 0.2, 1.9, 1.08, 0.06, 0x0b0d10);
  const tv = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.98), new THREE.MeshBasicMaterial({ color: 0x05070a }));
  tv.position.copy(b.toWorld(-5.4, F + 1.32, 0.235));
  tv.rotation.y = b.yaw(0);
  world.scene.add(tv);
  world.tv = { on: false, mesh: tv };
  world.tick.push((dt, t) => {
    if (world.tv.on) tv.material.color.setHSL((t * 0.07) % 1, 0.55, 0.5 + 0.2 * Math.sin(t * 2.3)).multiplyScalar(1.6);
    else tv.material.color.setHex(0x05070a);
  });
  // bookshelf
  b.box(-7.68, F, 5.25, 0.36, 2.1, 1.1, 0x8a6a4a, { solid: true });
  const spines = [NAVY, APRICOT, 0x2f6b4f, 0xe8b130, 0xf4f1ea, 0xb3261e, 0x5b3a8c];
  for (let s = 0; s < 4; s++) {
    for (let k = 0; k < 9; k++) b.box(-7.5, F + 0.2 + s * 0.48, 4.8 + k * 0.1, 0.2, 0.3 + ((k * 7 + s) % 3) * 0.035, 0.08, spines[(k + s * 3) % spines.length]);
  }
  b.cyl(-1.9, F, 5.3, 0.16, 0.03, CHAR, { seg: 10 });
  b.cyl(-1.9, F, 5.3, 0.02, 1.55, CHAR, { seg: 6 });
  b.cyl(-1.9, F + 1.5, 5.3, 0.24, 0.34, 0xf1e6cf, { top: 0.16, seg: 12 });
  b.cyl(-1.9, F + 1.5, 5.3, 0.25, 0.34, hdr(0xffcf8f, 1.3), { top: 0.17, seg: 12, mat: 'night' });
  pottedPlant(b, -7.3, F, 0.7, 1.3);
  pottedPlant(b, 0.9, F, 0.5, 1.0);
  world.spots.push({
    pos: b.toWorld(-5, F, 3.1), r: 1.5, label: () => (world.tv.on ? 'Switch off the TV and relax' : 'Sit and watch TV'),
    act: (game) => game.life.watchTV(b0(-5, F + 0.5, 3.75), yawBack, b0(-5, F, 3.0)),
  });
  // helpers bound to this frame, used by the spot above once the frame is popped
  const tf = b.tf.clone(), q = b.quarter;
  function b0(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(tf); }
  const yawBack = Math.PI + (q * Math.PI) / 2;

  // ---- kitchen and dining
  b.box(7.62, F, 1.3, 0.68, 0.9, 5.0, 0xf2efe8, { solid: true });
  b.box(7.6, F + 0.9, 1.3, 0.74, 0.05, 5.1, CHAR, { mat: 'gloss' });
  b.box(7.6, F + 0.955, 0.1, 0.6, 0.012, 0.8, 0x0b0d10, { mat: 'gloss' });
  for (const [dx, dz] of [[-0.15, -0.2], [0.15, -0.2], [-0.15, 0.2], [0.15, 0.2]]) b.cyl(7.6 + dx, F + 0.965, 0.1 + dz, 0.09, 0.01, 0x3a3d42, { seg: 10 });
  b.box(7.6, F + 0.9, 2.6, 0.5, 0.06, 0.8, 0xc9ced6, { mat: 'metal' });
  b.cyl(7.82, F + 0.96, 2.6, 0.02, 0.3, 0xc9ced6, { seg: 6, mat: 'metal' });
  b.box(7.28, F + 0.1, 0.1, 0.02, 0.6, 0.7, 0x15171b, { mat: 'gloss' });
  b.box(5.6, F, -1.12, 0.95, 1.98, 0.72, 0xc9ced6, { mat: 'metal', solid: true });
  b.box(5.6, F + 0.2, -0.75, 0.03, 1.6, 0.03, 0x8a8f96, { mat: 'metal' });
  b.box(6.95, F, -1.15, 1.6, 0.9, 0.66, 0xf2efe8, { solid: true });
  b.box(6.95, F + 0.9, -1.15, 1.66, 0.05, 0.7, CHAR, { mat: 'gloss' });
  b.box(6.6, F + 1.55, -1.3, 2.6, 0.7, 0.36, 0xf2efe8);
  b.box(5.3, F, 1.7, 1.0, 0.9, 2.3, WOOD, { solid: true });
  b.box(5.3, F + 0.9, 1.7, 1.12, 0.05, 2.45, 0xf4f1ea, { mat: 'gloss' });
  for (const z of [1.1, 2.3]) {
    b.cyl(4.45, F, z, 0.17, 0.66, CHAR, { seg: 8, top: 0.04 });
    b.cyl(4.45, F + 0.64, z, 0.19, 0.05, WOOD, { seg: 10 });
    b.box(5.3, F + 2.25, z, 0.02, 0.75, 0.02, CHAR);
    b.cyl(5.3, F + 2.0, z, 0.2, 0.25, 0xf1e6cf, { top: 0.06, seg: 10 });
    b.cyl(5.3, F + 1.99, z, 0.21, 0.26, hdr(0xffcf8f, 1.4), { top: 0.07, seg: 10, mat: 'night' });
  }
  b.box(4.6, F + 0.72, 4.3, 2.1, 0.06, 1.0, OAK, { mat: 'gloss' });
  for (const [dx, dz] of [[-0.9, -0.4], [0.9, -0.4], [-0.9, 0.4], [0.9, 0.4]]) b.box(4.6 + dx, F, 4.3 + dz, 0.06, 0.72, 0.06, CHAR);
  b.collider(4.6, F, 4.3, 2.1, 0.78, 1.0);
  chair(b, 4.0, F, 3.5, 0);
  chair(b, 5.2, F, 3.5, 0);
  chair(b, 4.0, F, 5.1, Math.PI);
  chair(b, 5.2, F, 5.1, Math.PI);
  b.cyl(4.6, F + 0.78, 4.3, 0.2, 0.07, 0xf4f1ea, { top: 0.26, seg: 10 });
  for (const [dx, dz, c] of [[0, 0, 0xe2632a], [0.1, 0.08, 0xf2c230], [-0.09, 0.06, 0xb3261e], [0.02, -0.1, 0x6fa64c]]) b.ball(4.6 + dx, F + 0.9, 4.3 + dz, 0.07, c, { detail: 1 });
  world.spots.push({ pos: b.toWorld(5.6, F, -0.4), r: 1.3, label: 'Make something to eat', act: (game) => game.life.eat('home') });

  // ---- bedroom
  b.box(-4.75, F, -4.75, 2.05, 0.3, 2.3, WOOD, { solid: true });
  b.box(-4.75, F + 0.3, -4.72, 1.92, 0.24, 2.2, 0xf4f1ea);
  b.box(-4.75, F + 0.5, -4.35, 1.98, 0.1, 1.5, NAVY);
  b.box(-4.75, F + 0.52, -3.75, 1.98, 0.09, 0.3, 0xf4f1ea);
  for (const sx of [-0.48, 0.48]) b.box(-4.75 + sx, F + 0.54, -5.45, 0.7, 0.14, 0.42, 0xfbf9f4);
  b.box(-4.75, F, -5.83, 2.2, 1.15, 0.1, 0x8a6a4a);
  b.collider(-4.75, F, -4.75, 2.05, 0.62, 2.3);
  for (const sx of [-1, 1]) {
    const x = -4.75 + sx * 1.42;
    b.box(x, F, -5.55, 0.5, 0.5, 0.45, 0x8a6a4a, { solid: true });
    b.cyl(x, F + 0.5, -5.55, 0.07, 0.22, CHAR, { seg: 8 });
    b.cyl(x, F + 0.7, -5.55, 0.15, 0.2, 0xf1e6cf, { top: 0.1, seg: 10 });
    b.cyl(x, F + 0.7, -5.55, 0.16, 0.2, hdr(0xffc27a, 1.5), { top: 0.11, seg: 10, mat: 'night' });
  }
  b.box(-4.75, F + 0.015, -2.6, 3.0, 0.012, 1.6, 0xd9cdb8, { mat: 'mark' });
  b.box(-1.95, F, -3.4, 0.62, 2.25, 2.6, 0xe9e2d2, { solid: true });
  b.box(-2.27, F + 0.1, -3.4, 0.02, 2.05, 0.02, 0x8a8f96);
  for (const dz of [-0.12, 0.12]) b.box(-2.28, F + 1.0, -3.4 + dz, 0.03, 0.3, 0.03, CHAR);
  pottedPlant(b, -7.4, F, -0.6, 1.1);
  b.box(-7.86, F + 1.25, -5.2, 0.03, 0.9, 0.7, 0xe2632a);
  b.box(-7.84, F + 1.33, -5.2, 0.03, 0.74, 0.54, 0xf2c98f);
  P.bed = b.toWorld(-4.75, F + 0.56, -4.5);
  P.bedYaw = b.yaw(0);
  P.bedside = b.toWorld(-4.75, F, -3.0);
  world.spots.push({ pos: P.bedside, r: 1.7, label: 'Sleep until morning', act: (game) => game.life.sleep() });
  world.spots.push({ pos: b.toWorld(-2.9, F, -3.4), r: 1.3, label: 'Change clothes', act: (game) => game.life.changeClothes() });

  // ---- bathroom
  b.box(-0.7, F, -5.2, 1.4, 0.08, 1.4, 0xe9eef0);
  b.box(0.02, F, -5.2, 0.04, 2.1, 1.4, 0xbfe2ee, { mat: 'glass' });
  b.box(-0.7, F, -4.5, 1.4, 2.1, 0.04, 0xbfe2ee, { mat: 'glass' });
  b.collider(-0.7, F, -4.5, 1.4, 2.1, 0.08);
  b.box(-1.3, F + 2.0, -5.2, 0.3, 0.04, 0.22, 0xc9ced6, { mat: 'metal' });
  b.box(1.75, F, -5.5, 0.42, 0.42, 0.6, 0xfbf9f4, { solid: true });
  b.box(1.75, F + 0.42, -5.78, 0.44, 0.4, 0.18, 0xfbf9f4);
  b.box(1.9, F, -3.2, 0.5, 0.85, 1.4, WOOD, { solid: true });
  b.box(1.9, F + 0.85, -3.2, 0.54, 0.05, 1.46, 0xf4f1ea, { mat: 'gloss' });
  b.cyl(1.9, F + 0.9, -3.2, 0.2, 0.07, 0xfbf9f4, { seg: 12 });
  b.box(2.07, F + 1.2, -3.2, 0.02, 0.9, 1.2, 0xdfe6ea, { mat: 'metal' });
  world.spots.push({ pos: b.toWorld(-0.3, F, -3.9), r: 1.2, label: 'Take a shower', act: (game) => game.life.shower() });

  // ---- study
  b.box(5.2, F + 0.74, -5.45, 2.3, 0.05, 0.8, OAK, { mat: 'gloss' });
  for (const [dx, dz] of [[-1.05, -0.3], [1.05, -0.3], [-1.05, 0.3], [1.05, 0.3]]) b.box(5.2 + dx, F, -5.45 + dz, 0.05, 0.74, 0.05, CHAR);
  b.collider(5.2, F, -5.45, 2.3, 0.8, 0.8);
  b.box(5.2, F + 0.79, -5.6, 0.25, 0.02, 0.18, CHAR);
  b.box(5.2, F + 0.8, -5.62, 0.04, 0.2, 0.04, CHAR);
  b.box(5.2, F + 0.98, -5.62, 0.86, 0.5, 0.03, 0x0b0d10);
  b.box(5.2, F + 1.0, -5.6, 0.8, 0.44, 0.01, hdr(0x8fd0ff, 0.9), { mat: 'glow' });
  b.box(5.2, F + 0.8, -5.25, 0.45, 0.015, 0.16, 0xdcdcdc);
  chair(b, 5.2, F, -4.75, 0, CHAR);
  b.box(7.72, F, -3.8, 0.32, 2.0, 2.2, 0x8a6a4a, { solid: true });
  for (let s = 0; s < 4; s++) for (let k = 0; k < 14; k++) b.box(7.6, F + 0.18 + s * 0.48, -4.75 + k * 0.14, 0.18, 0.3 + ((k * 5 + s) % 3) * 0.03, 0.1, spines[(k * 2 + s) % spines.length]);
  b.cyl(3.0, F, -5.3, 0.12, 0.7, CHAR, { seg: 8 });
  b.ball(3.0, F + 0.95, -5.3, 0.26, 0x2a8fb8, { detail: 2 });
  b.box(3.2, F, -2.5, 0.85, 0.42, 0.85, 0xa8553f, { solid: true });
  b.box(3.2, F + 0.42, -2.12, 0.85, 0.5, 0.16, 0x9a4a36);
  world.spots.push({ pos: b.toWorld(3.7, F, -3.3), r: 1.2, label: 'Read for a while', act: (game) => game.life.read() });

  // ---- lights that follow you from room to room
  for (const [x, z, k] of [[-4, 3, 1], [5, 2.4, 1], [-4.75, -3, 0.8], [5, -3.8, 0.8], [0.4, -3.8, 0.7]]) {
    world.lights.push({ pos: b.toWorld(x, F + 1.7, z), color: 0xffdcae, intensity: 26 * k, range: 13, day: 0.6 }); // mid-height, so no hot spot on the ceiling
  }

  // ---- carport, drive and paths
  b.box(11.5, 2.9, 0, 5.6, 0.16, 8.6, CHAR);
  for (const [x, z] of [[14.1, -4], [14.1, 4], [9.0, 4]]) b.cyl(x, 0, z, 0.07, 2.9, CHAR, { seg: 6, solid: true });
  b.box(11.5, 0, 14.5, 4.4, 0.02, 37, 0xa9a59c, { mat: 'decal' });
  for (let z = 10; z < 32; z += 1.5) b.box(0.55, 0, z, 1.5, 0.025, 1.1, 0xc9c5bb, { mat: 'mark' });
  P.homeCar = { pos: b.toWorld(11.5, 0, 11), yaw: b.yaw(0) };
  P.homeFront = b.toWorld(0.55, 0, 14);
  P.homeFrontYaw = b.yaw(0);
  P.homeDoor = b.toWorld(0.55, F, 4.6);
  P.fridge = b.toWorld(5.6, F, -0.4);
  P.homeCenter = b.toWorld(0, 0, 0);

  // ---- the estate wall, with a gate for the drive and one for the path
  const STONE = 0xd9d2c2, CAP = 0xbfb8a8;
  const estate = (x, z, w, d) => {
    b.box(x, 0, z, w, 2.3, d, STONE, { solid: true });
    b.box(x, 2.3, z, w + 0.16, 0.14, d + 0.16, CAP);
  };
  estate(-20.6, 27.5, 38.8, 0.5);
  estate(5.4, 27.5, 6.2, 0.5);
  estate(22.4, 27.5, 15.8, 0.5);
  estate(30.05, -25.25, 0.5, 105.5);
  estate(-40.05, -25.25, 0.5, 105.5);
  estate(-5, -78, 70.6, 0.5);
  for (const gx of [-1.2, 2.3, 8.5, 14.5]) {
    b.box(gx, 0, 27.5, 0.8, 2.9, 0.8, STONE, { solid: true });
    b.ball(gx, 3.1, 27.5, 0.24, hdr(0xffe2b0, 2.6), { mat: 'glow', detail: 1 });
  }
  sign(world, 'MERIDIAN HOUSE', 5.4, 1.5, 27.78, 4.6, 0.5, 0, { fg: '#5a5244', serif: true, track: 0.3, glow: 0.8, weight: 500 });
  b.box(-1.0, 0, 28.1, 0.1, 1.05, 0.1, CHAR);
  b.box(-1.0, 1.05, 28.1, 0.5, 0.28, 0.26, APRICOT);

  // ---- motor court: a paved yard and an open garage with a bay for each car
  b.box(21.5, 0, 14, 16.4, 0.02, 25.5, 0xa9a59c, { mat: 'decal' });
  b.box(26, 3.1, 14, 7.4, 0.22, 23.4, CHAR, { solid: true });
  b.box(29.55, 0, 14, 0.3, 3.1, 23.4, 0x8a6a4a, { solid: true });
  for (let k = 0; k <= 5; k++) {
    const z = 2.8 + k * 4.48;
    b.box(26.2, 0, z, 6.6, 3.1, 0.2, 0xe9e4d8, { solid: true });
    if (k < 5) {
      b.box(26, 3.04, z + 2.24, 5, 0.04, 0.3, hdr(0xfff4e2, 1.5), { mat: 'glow' });
      b.box(25.6, 0.022, z + 2.24, 6, 0.006, 3.6, 0x8f8b83, { mat: 'mark' });
    }
  }
  P.garage = [0, 1, 2, 3, 4].map((k) => ({ pos: b.toWorld(25.6, 0, 5.04 + k * 4.48), yaw: b.yaw(-Math.PI / 2) }));
  world.lights.push({ pos: b.toWorld(24, 2.7, 14), color: 0xfff1dc, intensity: 30, range: 17, day: 0.2 });

  // ---- the hall: one tall room for company, across the stair from the house
  {
    const X0 = -33.5, X1 = -11.6, Z0 = -7, Z1 = 9, HH = 6.2, cx = (X0 + X1) / 2;
    b.box(cx, 0, 1, X1 - X0 + 0.5, F, Z1 - Z0 + 0.5, 0xcfc9bd, { solid: true });
    b.box(cx, F, 1, X1 - X0 - 0.4, 0.015, Z1 - Z0 - 0.4, OAK, { mat: 'decal' });
    const W2 = (axis, fixed, from, to, ops) => wall(b, axis, fixed, from, to, F, HH, T, WHITE, ops);
    W2('x', Z1, X0, X1, [{ a: -31.5, b: -25.2, y0: 0.3, y1: 5.2, glass: true }, { a: -23.6, b: -21.4, y1: 2.5 }, { a: -19.8, b: -13.5, y0: 0.3, y1: 5.2, glass: true }]);
    W2('x', Z0, X0, X1, [{ a: -31.5, b: -24, y0: 0.3, y1: 5.2, glass: true }, { a: -23.4, b: -21.6, y1: 2.5 }, { a: -21, b: -13.5, y0: 0.3, y1: 5.2, glass: true }]);
    W2('z', X0, Z0, Z1, []);
    W2('z', X1, Z0, Z1, [{ a: 2.2, b: 3.6, y1: 2.3 }]);
    b.box(cx, F + HH, 1, X1 - X0 + 1.4, 0.35, Z1 - Z0 + 1.4, 0xeceae4, { solid: true });
    b.box(cx, 0, Z1 + 1.3, 5, F, 2.2, 0xb9b4a9, { solid: true });
    b.box(cx, 0, Z1 + 2.7, 5, 0.15, 0.6, 0xb9b4a9, { solid: true });
    b.box(cx, 0, Z0 - 1.3, 4, F, 2.2, 0xb9b4a9, { solid: true });
    // a long table set for twelve
    b.box(-17.5, F + 0.74, 1, 2.2, 0.08, 7.4, WOOD, { solid: false });
    b.collider(-17.5, F, 1, 2.2, 0.8, 7.4);
    for (const sz of [-2.2, 4.2]) b.box(-17.5, F, sz, 1.6, 0.74, 0.12, CHAR);
    for (let k = 0; k < 6; k++) for (const sx of [-1.55, 1.55]) chair(b, -17.5 + sx, F, -2 + k * 1.2, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
    for (let k = 0; k < 3; k++) b.cyl(-17.5, F + 0.82, -1.4 + k * 2.4, 0.07, 0.3, 0xd9b45a, { seg: 6, mat: 'metal' });
    // fireplace and sofas
    b.box(X0 + 0.5, F, 1, 0.8, HH, 3.4, 0x8d8a84);
    b.box(X0 + 0.92, F + 0.2, 1, 0.06, 1.2, 1.9, 0x14181d);
    b.box(X0 + 0.95, F + 0.24, 1, 0.02, 0.5, 1.5, hdr(0xff8a3a, 2.2), { mat: 'glow' });
    b.box(X0 + 1.0, F + 1.5, 1, 0.5, 0.1, 3.0, WOOD);
    for (const sz of [-2.4, 4.4]) {
      b.box(-28.2, F, sz, 4.2, 0.42, 1.2, 0x5d6f80, { solid: true });
      b.box(-28.2, F + 0.42, sz + (sz < 0 ? -0.5 : 0.5), 4.2, 0.45, 0.22, 0x55677a);
    }
    b.box(-28.2, F, 1, 2.2, 0.36, 1.2, WOOD, { solid: true });
    b.box(-28.2, F + 0.012, 1, 6.4, 0.012, 8.2, 0x7a2f2a, { mat: 'mark' });
    // a piano, a bar, and pictures
    b.box(-13.9, F + 0.72, -4.4, 1.6, 0.3, 2.3, 0x101114, { mat: 'gloss' });
    b.collider(-13.9, F, -4.4, 1.6, 1.05, 2.3);
    for (const [dx, dz] of [[-0.6, -1], [0.6, -1], [0, 0.9]]) b.cyl(-13.9 + dx, F, -4.4 + dz, 0.05, 0.72, 0x101114, { seg: 6 });
    b.box(-13.9, F + 0.76, -3.05, 1.4, 0.05, 0.3, 0xf4f1ea);
    b.box(-24.5, F, -6.2, 5, 1.1, 0.8, CHAR, { solid: true });
    b.box(-24.5, F + 1.1, -6.2, 5.2, 0.05, 1.0, 0xd9b45a, { mat: 'metal' });
    for (let k = 0; k < 9; k++) b.cyl(-26.5 + k * 0.5, F + 1.15, -6.3, 0.05, 0.3, [0x2f6b4f, 0xb3261e, 0xe8b130, 0x2a8fb8][k % 4], { seg: 6, mat: 'gloss' });
    for (const [pz, c1, c2] of [[-4.2, 0x23395d, 0xe2632a], [6.2, 0x2f6b4f, 0xf2c230]]) {
      b.box(X0 + 0.16, F + 2.6, pz, 0.05, 2.0, 2.6, 0xf4f1ea);
      b.box(X0 + 0.2, F + 2.8, pz - 0.4, 0.02, 1.4, 1.2, c1);
      b.box(X0 + 0.21, F + 3.0, pz + 0.5, 0.02, 0.9, 0.9, c2);
    }
    // a ring of lamps overhead
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * 6.283;
      b.ball(-22.5 + Math.cos(a) * 1.5, F + HH - 1.5, 1 + Math.sin(a) * 1.5, 0.13, hdr(0xffe2b0, 3), { mat: 'glow', detail: 1 });
    }
    b.cyl(-22.5, F + HH - 1.4, 1, 0.03, 1.4, CHAR, { seg: 6 });
    for (const lx of [-28, -17]) world.lights.push({ pos: b.toWorld(lx, F + 3.2, 1), color: 0xffdcae, intensity: 40, range: 18, day: 0.5 });
    lightPool(b, cx, 0.03, Z1 + 2.4, 4, 0xffcf8f, 0.5);
    P.hall = b.toWorld(cx, F, 4);
    P.hallDoor = b.toWorld(cx, 0, Z1 + 4);
  }

  // ---- the long pool, its house, and a court for tennis
  b.box(6, 0, -42, 28, 0.2, 15, 0xdcd7cb);
  b.box(6, 0.2, -42, 23, 0.02, 9, 0x35b6d4, { mat: 'water' });
  b.collider(6, 0, -42, 23.6, 0.7, 9.6);
  lightPool(b, 6, 0.24, -42, 12, 0x6fe3ff, 0.55);
  for (let k = 0; k < 5; k++) lounger(b, -4 + k * 2.4, 0.2, -35.6, Math.PI);
  umbrellaTable(world, 9.6, 0.2, -35.4, 0xf4f1ea);
  umbrellaTable(world, 14, 0.2, -35.4, APRICOT);
  b.box(6, 0, -54, 14, 0.3, 6, 0xcfc9bd, { solid: true });
  for (const [px, pz] of [[-0.6, -51.4], [12.6, -51.4], [-0.6, -56.6], [12.6, -56.6]]) b.cyl(px, 0.3, pz, 0.12, 2.9, WHITE, { seg: 8, solid: true });
  b.box(6, 3.2, -54, 15, 0.25, 7, WHITE);
  b.box(6, 0.3, -56.4, 13, 2.9, 0.2, 0x8a6a4a, { solid: true });
  b.box(6, 0.3, -55.4, 6, 0.9, 0.7, CHAR, { solid: true });
  for (let k = 0; k < 4; k++) b.cyl(4 + k * 1.3, 0.3, -54.2, 0.17, 0.7, 0x7a1512, { seg: 8 });
  world.lights.push({ pos: b.toWorld(6, 2.6, -54), color: 0xffdcae, intensity: 22, range: 14, day: 0.2 });
  {
    const tx = -24, tz = -52, TW = 10.97, TL = 23.77;
    b.box(tx, 0, tz, TW + 7, 0.03, TL + 9, 0x2f6b4f, { mat: 'decal' });
    b.box(tx, 0.03, tz, TW, 0.012, TL, 0x3a7fa8, { mat: 'mark' });
    const ln = (x, z, w, d) => b.box(x, 0.045, z, w, 0.008, d, 0xf4f1ea, { mat: 'mark' });
    ln(tx, tz - TL / 2, TW, 0.08); ln(tx, tz + TL / 2, TW, 0.08); ln(tx - TW / 2, tz, 0.08, TL); ln(tx + TW / 2, tz, 0.08, TL);
    ln(tx - 4.1, tz, 0.06, TL); ln(tx + 4.1, tz, 0.06, TL); ln(tx, tz - 6.4, 8.2, 0.06); ln(tx, tz + 6.4, 8.2, 0.06); ln(tx, tz, 0.06, 12.8);
    b.box(tx, 0.03, tz, TW + 1, 0.95, 0.05, 0xf4f1ea, { mat: 'glass' });
    b.collider(tx, 0, tz, TW + 1, 1.0, 0.1);
    for (const sx of [-1, 1]) b.cyl(tx + sx * (TW / 2 + 0.5), 0, tz, 0.05, 1.07, CHAR, { seg: 6 });
  }
  // a fountain in the front lawn
  b.cyl(-12, 0, 19, 2.6, 0.5, STONE, { seg: 20 });
  b.cyl(-12, 0.42, 19, 2.3, 0.1, 0x35b6d4, { seg: 20, mat: 'water' });
  b.collider(-12, 0, 19, 4.6, 0.6, 4.6);
  b.cyl(-12, 0.5, 19, 0.3, 1.3, STONE, { seg: 10 });
  b.cyl(-12, 1.8, 19, 0.9, 0.12, STONE, { seg: 14 });
  b.ball(-12, 2.2, 19, 0.3, 0xcfeef6, { mat: 'glass', detail: 1 });
  lightPool(b, -12, 0.55, 19, 3.4, 0x6fe3ff, 0.5);
  // ---- who lives here, and who comes when there is a party
  const social = () => world.game.social;
  const live = (x, y, z, ry, o) => world.standers.push({ pos: b.toWorld(x, y, z), yaw: b.yaw(ry), ...o });
  live(1.5, 0.12, -10.6, Math.PI, { name: 'Mum', role: 'mother', model: 'Business_Female_04', female: true });
  live(-24.5, F, -4.6, 0, { name: 'Dad', role: 'father', model: 'Business_Male_05', female: false });
  live(-17.6, 0, -46, -Math.PI / 2, { name: 'Mia', role: 'sister', model: 'Female_Adult_17', female: true });
  live(19.5, 0, 21, Math.PI / 2, { name: 'Kai', role: 'brother', model: 'Male_Adult_14', female: false });
  for (const [name, model] of [['Maya', 'Female_Party_01'], ['Sofia', 'Female_Party_02'], ['Elena', 'Female_Adult_13'], ['Zara', 'Female_Adult_01']]) {
    live(7.5, 0.2, -36.6, Math.PI, { name, role: 'partner', model, female: true, look: 'party', show: () => social().partner === name && world.game.sky.hours >= 8 && world.game.sky.hours < 20 });
  }
  const guests = [[-4, 0, -30, 0.4], [-1, 0, -28.5, 2.6], [2, 0, -30.5, -0.6], [5, 0, -28, 3.4], [8, 0, -30, 0.2], [11, 0, -28.5, 2.2], [14, 0, -30.5, -1.2], [0, 0.2, -48.3, 0], [4, 0.2, -48.3, 0.5], [9, 0.2, -48.3, -0.4], [13, 0.2, -48.3, 0.2], [2, 0.3, -52.8, 0.3], [6.5, 0.3, -52.4, -0.2], [10.5, 0.3, -52.8, 0.6], [17.5, 0.2, -40, -1.6], [-6.4, 0.2, -42, 1.6]];
  guests.forEach(([x, y, z, ry], k) => live(x, y, z, ry, { look: 'party', female: k % 3 !== 2, pose: k % 4 === 3 ? 'walk' : 'dance', show: () => social().party }));
  P.poolside = b.toWorld(6, 0.2, -42);
  world.spots.push({ pos: b.toWorld(6, 0.3, -54.1), r: 2.2, label: (game) => game.social.partyLabel(), act: (game) => game.social.throwParty() });
  world.spots.push({ pos: b.toWorld(6, 0.2, -49.2), r: 1.6, when: () => social().party, label: 'Dance', act: (game) => game.social.dance() });
  world.spots.push({ pos: b.toWorld(-17.5, F, 5.9), r: 1.8, label: (game) => game.social.dinnerLabel(), act: (game) => game.social.dinner() });
  for (const [lx, lz, c] of [[0, -44, 0xff3fa0], [12, -40, 0x3fd0ff], [6, -52, 0xffb23f]]) world.lights.push({ pos: b.toWorld(lx, 3.2, lz), color: c, intensity: 0, range: 18, day: 1, party: 46 });

  for (const [x, z, k, sc] of [[-36, 22, 'oak', 1.3], [-30, -14, 'cypress', 1.1], [-36, -30, 'oak', 1.35], [-10, -70, 'oak', 1.3], [20, -66, 'oak', 1.25], [26, -30, 'cypress', 1.1], [26, -18, 'cypress', 1.0], [-37, -72, 'pine', 1.2], [8, -68, 'cypress', 1.1], [-36, 4, 'cypress', 1.05], [24, -48, 'palm', 1.1], [-8, -34, 'palm', 1.15]]) tree(world, k, x, z, sc, 0);
  for (const [x, z] of [[18, 26], [-6, 26], [-30, 16], [-8, -24], [18, -34], [-10, -44], [-16, -66]]) lampPost(world, x, 0, z, 3.6);

  // ---- front garden
  tree(world, 'oak', -22, 21, 1.2, 0);
  for (let x = -7.6; x < -1; x += 0.9) b.ball(x, 0.25, 6.7, 0.32, [0xd98a9a, 0xf2c230, 0xf4f1ea, 0xe2632a][Math.round(x * 3 + 30) % 4], { detail: 1, scale: [1, 0.8, 1] });
  b.box(-4.3, 0, 6.7, 6.6, 0.16, 0.9, 0x5a4636);
  for (let x = 2.8; x < 7.4; x += 1.1) tree(world, 'bush', x, 6.9, 0.75, 0);

  // ---- back garden: deck, pool, shade and a place to cook
  b.box(1, 0, -9, 13, 0.12, 5.6, 0xb48a5c, { solid: true });
  b.box(2, 0, -16.5, 10, 0.18, 5.4, 0xdcd7cb);
  b.box(2, 0.18, -16.5, 9, 0.02, 4.4, 0x35b6d4, { mat: 'water' });
  b.collider(2, 0, -16.5, 10, 0.7, 5.4);
  lightPool(b, 2, 0.22, -16.5, 6, 0x6fe3ff, 0.5);
  lounger(b, -2.5, 0.12, -9.4, 0.25);
  lounger(b, -4.1, 0.12, -9.2, 0.1);
  umbrellaTable(world, 5.2, 0.12, -9.2, 0xf4f1ea);
  b.box(10.8, 0, -8, 0.9, 0.85, 0.55, CHAR, { solid: true });
  b.box(10.8, 0.85, -8, 0.95, 0.22, 0.6, 0x8a8f96, { mat: 'metal' });
  for (const [x, z, k, s] of [[-17, -27, 'oak', 1.35], [-8, -28.5, 'cypress', 1.1], [14, -27, 'oak', 1.2], [19, -14, 'cypress', 1], [-18, -12, 'pine', 1.1], [6, -28.5, 'cypress', 1.05]]) tree(world, k, x, z, s, 0);
  b.box(-13, 0, -19, 5.5, 0.22, 3, 0x5a4636);
  for (let i = 0; i < 12; i++) b.ball(-15.2 + (i % 6) * 0.9, 0.4, -19.7 + Math.floor(i / 6) * 1.4, 0.26, i % 3 ? 0x4f9c52 : 0xb3261e, { detail: 0 });

  // ---- outside stair up to the roof terrace
  const top = RY + 0.3, steps = 14, rise = top / steps;
  for (let i = 0; i < steps; i++) {
    const z = -2.2 + i * 0.42;
    b.box(-9.5, (i + 1) * rise - 0.14, z, 1.3, 0.14, 0.42, i % 2 ? 0x9a7650 : WOOD);
    b.collider(-9.5, 0, z, 1.3, (i + 1) * rise, 0.42);
  }
  b.box(-9.5, top - 0.3, 4.5, 1.5, 0.3, 2.2, 0xeceae4, { solid: true });
  b.box(-9.5, 0, 4.6, 0.2, top - 0.3, 0.2, CHAR);
  b.collider(-10.22, 0, 1.4, 0.12, top + 1.1, 8.4);
  b.box(-10.2, top / 2 + 0.9, 0.6, 0.05, 0.06, Math.hypot(5.9, top), CHAR, { rot: [-Math.atan2(top, 5.9), 0, 0] });
  // terrace
  const glassRail = (x, z, w, d) => {
    b.box(x, top, z, w, 1.05, d, 0xa8d4e2, { mat: 'glass' });
    b.collider(x, top, z, Math.max(w, 0.16), 1.1, Math.max(d, 0.16));
  };
  glassRail(0, 6.7, 17.4, 0.05);
  glassRail(0, -6.7, 17.4, 0.05);
  glassRail(8.7, 0, 0.05, 13.4);
  glassRail(-8.7, -1.9, 0.05, 9.6);
  glassRail(-8.7, 6.15, 0.05, 1.1);
  glassRail(-9.5, 5.65, 1.5, 0.05);
  lounger(b, 3, top + 0.02, 4.2, Math.PI);
  lounger(b, 4.8, top + 0.02, 4.2, Math.PI);
  planter(world, 7.6, top, 5.7, 1, 0xd98a9a);
  planter(world, -7.6, top, -5.7, 1, 0xf2c230);
  planter(world, 7.6, top, -5.7, 1, 0xf4f1ea);
  for (const [x, z] of [[-5, -4], [-1, -4], [-5, 0.5], [-1, 0.5]]) b.cyl(x, top, z, 0.06, 2.4, CHAR, { seg: 6 });
  b.box(-3, top + 2.4, -1.75, 4.6, 0.1, 5.1, CHAR);
  for (let x = -5; x <= -1; x += 0.5) b.ball(x, top + 2.32, 0.6 + Math.sin(x * 2) * 0.05, 0.06, hdr(0xffd9a0, 3), { mat: 'night', detail: 0 });
  b.box(-3, top, -1.9, 2.0, 0.42, 1.0, 0x5d6f80, { solid: true });
  b.box(-3, top + 0.42, -2.3, 2.0, 0.4, 0.2, 0x55677a);
  // a telescope for the night sky
  b.cyl(6, top, -2, 0.03, 1.2, CHAR, { seg: 6 });
  b.cyl(6, top + 1.2, -2, 0.07, 0.9, 0xf4f1ea, { seg: 8, rot: [1.0, 0.6, 0] });
  lightPool(b, -3, top + 0.03, -1.75, 5, 0xffcf8f, 0.4);
  P.terrace = b.toWorld(0, top, 3);
  world.spots.push({
    pos: b.toWorld(-3, top, -0.9), r: 1.4, label: 'Sit and take in the view',
    act: (game) => game.player.sit(b0(-3, top + 0.47, -1.8), yawFront, b0(-3, top, -0.9)),
  });
  const yawFront = (q * Math.PI) / 2;
  b.pop();
}
