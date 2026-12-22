import * as THREE from 'three';
import { wall } from '../core/builder.js';
import { CURB } from './layout.js';
import { hdr } from '../core/util.js';
import { windowAt } from './city.js';
import { tree, sign, bench, lampPost, lightPool, planter } from './props.js';
import { staticCar } from '../entities/car.js';

/**
 * The places in Marisol that you walk into and do something in: the Silver Reef casino, the
 * Pixel Palace arcade, the Moonrise diner, the Pelican motel, Marea menswear, Costa Motors,
 * Redline Works, the stadium, and Villa Corallina on the north shore. What happens at each
 * counter lives in src/game/casino.js and src/game/shops.js; this file only builds the rooms.
 */
const WHITE = 0xf6f2ea, CHAR = 0x30343b, STEEL = 0xdfe2e6, GOLD = 0xd9b45a, WOOD = 0x9a7650;
const NEON = { pink: 0xff4fa8, aqua: 0x3fe0ff, amber: 0xffb03a, violet: 0xa06bff, mint: 0x54ffb0, coral: 0xff6a4a, lemon: 0xffe45a };
const css = (hex) => '#' + hex.toString(16).padStart(6, '0');

/** A tube of light: it shows only after dark. */
function glow(b, x, y, z, w, h, d, color, k = 2.6, o = {}) {
  b.box(x, y, z, w, h, d, hdr(color, k), { ...o, mat: 'night' });
}
/** A lamp that is always lit, for rooms with no daylight. */
function lit(b, x, y, z, w, h, d, color, k = 1.6) {
  b.box(x, y, z, w, h, d, hdr(color, k), { mat: 'glow' });
}
/** A ring of small lamps hanging from a ceiling. */
function chandelier(b, x, y, z, r = 1.3, n = 10, color = 0xffe2b0) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.283;
    b.ball(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0.12, hdr(color, 3), { mat: 'glow', detail: 0 });
  }
  b.cyl(x, y, z, 0.03, 1.1, CHAR, { seg: 6 });
}

// ------------------------------------------------------------ Silver Reef casino
/** A gaming hall with slots, two blackjack tables, a roulette table and a bar. Front faces +z. */
export function casino(world, x, z, quarter) {
  const b = world.b, P = world.places, W = 44, D = 28, H = 6.4, wallC = 0x2a1230, felt = 0x1f6b4a, dark = 0x1b0d20;
  b.push(x, CURB, z, quarter);
  b.box(0, 0.02, 0, W, 0.02, D, 0x5a1424, { mat: 'mark' });
  for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) b.box(-19.8 + i * 4.4, 0.035, -11.5 + j * 4.6, 1.5, 0.006, 1.5, 0x7a2434, { mat: 'mark', ry: Math.PI / 4 });
  wall(b, 'x', D / 2, -W / 2, W / 2, 0, H, 0.4, wallC, [{ a: -3, b: 3, y1: 3.2 }]);
  wall(b, 'x', -D / 2, -W / 2, W / 2, 0, H, 0.4, wallC);
  wall(b, 'z', -W / 2, -D / 2, D / 2, 0, H, 0.4, wallC);
  wall(b, 'z', W / 2, -D / 2, D / 2, 0, H, 0.4, wallC);
  b.box(0, H, 0, W + 1, 0.5, D + 1, dark, { solid: true });
  // the front: a tall parapet with the name in lights, a canopy of bulbs, a red carpet
  b.box(0, H + 0.5, D / 2 + 0.1, W + 1, 4.4, 0.8, dark);
  sign(world, 'SILVER REEF', 0, H + 2.7, D / 2 + 0.54, 25, 2.5, 0, { fg: css(NEON.lemon), glow: 3.8, weight: 700, track: 0.16, serif: true });
  sign(world, 'CASINO', 0, H + 1.05, D / 2 + 0.54, 10, 0.95, 0, { fg: css(NEON.pink), glow: 3.4, track: 0.6, weight: 700 });
  for (let k = 0; k < 23; k++) b.ball(-22 + k * 2, H + 4.95, D / 2 + 0.5, 0.12, hdr([NEON.lemon, NEON.pink, NEON.aqua][k % 3], 2.6), { mat: 'night', detail: 0 });
  for (const sx of [-22.3, 22.3]) glow(b, sx, 0.4, D / 2 + 0.52, 0.16, H + 4.2, 0.04, NEON.pink, 3);
  for (const sx of [-11, 11]) glow(b, sx, 0.4, D / 2 + 0.24, 0.12, H - 0.4, 0.04, NEON.violet, 2.4);
  b.box(0, 3.5, D / 2 + 3, 11, 0.35, 5.6, dark);
  for (const sx of [-5, 5]) b.cyl(sx, 0, D / 2 + 5.3, 0.1, 3.5, GOLD, { seg: 8, mat: 'metal', solid: true });
  for (let k = 0; k < 6; k++) for (const sz of [1.4, 4.4]) b.ball(-5 + k * 2, 3.44, D / 2 + sz, 0.09, hdr(0xffe2b0, 2.2), { mat: 'night', detail: 0 });
  glow(b, 0, 3.52, D / 2 + 5.82, 11, 0.14, 0.04, NEON.lemon, 3);
  b.box(0, 0.02, D / 2 + 4, 4, 0.012, 8, 0x8a1a2a, { mat: 'mark' });
  lightPool(b, 0, 0.03, D / 2 + 4, 8, NEON.lemon, 0.5);
  for (const sx of [-16, 16]) { planter(world, sx, 0, D / 2 + 1.4, 1, 0xff8fb0); lightPool(b, sx, 0.03, D / 2 + 2.5, 5, NEON.pink, 0.35); }
  world.lights.push({ pos: b.toWorld(0, 3, D / 2 + 4), color: NEON.lemon, intensity: 34, range: 16, day: 0 });
  // inside: pillars, lamps
  for (const [px, pz] of [[-9, -6], [9, -6], [-9, 6], [9, 6]]) {
    b.cyl(px, 0, pz, 0.36, H, 0x3a1a44, { seg: 10 });
    b.collider(px, 0, pz, 0.7, H, 0.7);
    b.cyl(px, 1.2, pz, 0.39, 0.08, GOLD, { seg: 10, mat: 'metal' });
    lit(b, px, H - 0.5, pz, 0.9, 0.08, 0.9, NEON.amber, 1.4);
  }
  for (const cx of [-13, 0, 13]) chandelier(b, cx, H - 1.3, 0, 1.5, 12);
  for (const lx of [-13, 0, 13]) world.lights.push({ pos: b.toWorld(lx, 4.4, 0), color: 0xffd9a8, intensity: 46, range: 20, day: 1 });
  world.lights.push({ pos: b.toWorld(0, 3.6, -9), color: 0xffc98f, intensity: 30, range: 16, day: 1 });
  // slot machines: a row down the left wall and a back-to-back island
  const slot = (sx, sz, ry, c) => {
    b.box(sx, 0, sz, 0.86, 1.25, 0.8, 0x23162b, { ry });
    b.box(sx, 1.25, sz, 0.86, 0.75, 0.62, 0x2d1c38, { ry });
    const fx = Math.sin(ry), fz = Math.cos(ry);
    b.box(sx + fx * 0.33, 1.32, sz + fz * 0.33, Math.abs(fz) * 0.62 + 0.03, 0.5, Math.abs(fx) * 0.62 + 0.03, hdr(c, 1.5), { mat: 'glow' });
    b.box(sx + fx * 0.42, 0.95, sz + fz * 0.42, Math.abs(fz) * 0.7 + 0.1, 0.06, Math.abs(fx) * 0.7 + 0.1, GOLD, { mat: 'metal' });
    b.box(sx, 2.0, sz, 0.8, 0.26, 0.5, hdr(c, 1.1), { ry, mat: 'glow' });
    b.collider(sx, 0, sz, 0.9, 2.2, 0.9);
  };
  const tints = [NEON.pink, NEON.aqua, NEON.lemon, NEON.mint, NEON.violet, NEON.coral];
  for (let k = 0; k < 9; k++) slot(-21, -11 + k * 2.4, Math.PI / 2, tints[k % 6]);
  for (let k = 0; k < 5; k++) { slot(-15.2, -9 + k * 2.4, -Math.PI / 2, tints[(k + 2) % 6]); slot(-14.2, -9 + k * 2.4, Math.PI / 2, tints[(k + 4) % 6]); }
  for (const sz of [-8.6, -1.4, 5.8]) world.spots.push({ pos: b.toWorld(-19.3, 0, sz), r: 1.7, label: 'Play the slots', act: (game) => game.casino.open('slots') });
  for (const sz of [-6.6, 0.6]) world.spots.push({ pos: b.toWorld(-12.4, 0, sz), r: 1.5, label: 'Play the slots', act: (game) => game.casino.open('slots') });
  world.standers.push({ pos: b.toWorld(-19.6, 0, 3.3), yaw: b.yaw(-Math.PI / 2), look: 'party', female: true });
  world.standers.push({ pos: b.toWorld(-12.6, 0, -4.2), yaw: b.yaw(-Math.PI / 2), look: 'party', female: false });
  // blackjack: two half-round tables, the dealer behind, stools in front
  for (const [tx, tz, model] of [[-3, -6.5, 'Business_Female_04'], [-3, 4.5, 'Business_Male_06']]) {
    b.cyl(tx, 0, tz, 0.3, 0.92, 0x3a1a44, { seg: 8 });
    b.cyl(tx, 0.92, tz, 1.7, 0.1, 0x5a3d26, { seg: 20 });
    b.cyl(tx, 1.02, tz, 1.55, 0.02, felt, { seg: 20 });
    b.collider(tx, 0, tz, 3.0, 1.05, 2.6);
    for (let k = 0; k < 5; k++) b.box(tx - 0.9 + k * 0.45, 1.045, tz + 0.5, 0.2, 0.004, 0.3, 0xf6f2ea, { mat: 'mark' });
    for (let k = 0; k < 4; k++) b.cyl(tx + 0.9, 1.04, tz - 0.6 + k * 0.14, 0.06, 0.05 + k * 0.02, [0xb3261e, 0x1f4e8c, 0x15171b, GOLD][k], { seg: 8 });
    for (const sx of [-1.3, 0, 1.3]) { b.cyl(tx + sx, 0, tz + 2.0, 0.05, 0.7, STEEL, { seg: 6, mat: 'metal' }); b.cyl(tx + sx, 0.7, tz + 2.0, 0.22, 0.08, 0x7a1512, { seg: 10 }); }
    world.standers.push({ pos: b.toWorld(tx, 0, tz - 1.9), yaw: b.yaw(0), model, female: /Female/.test(model) });
    world.spots.push({ pos: b.toWorld(tx, 0, tz + 2.5), r: 1.5, label: 'Sit down to blackjack', act: (game) => game.casino.open('blackjack') });
    lit(b, tx, H - 0.12, tz, 1.4, 0.06, 1.4, 0xfff1dc, 1.6);
  }
  // roulette: a long table, the wheel at one end
  {
    const tx = 8.5, tz = -1;
    b.box(tx, 0, tz, 5.4, 0.9, 2.1, 0x5a3d26, { solid: true });
    b.box(tx, 0.9, tz, 5.2, 0.04, 1.9, felt);
    b.cyl(tx - 1.8, 0.94, tz, 0.72, 0.12, 0x3a2416, { seg: 20 });
    b.cyl(tx - 1.8, 1.0, tz, 0.6, 0.08, 0x15171b, { seg: 20 });
    b.cyl(tx - 1.8, 1.06, tz, 0.14, 0.22, GOLD, { seg: 8, mat: 'metal', top: 0.03 });
    for (let k = 0; k < 12; k++) for (let r = 0; r < 3; r++) b.box(tx - 0.55 + k * 0.26, 0.945, tz - 0.42 + r * 0.42, 0.22, 0.004, 0.36, (k + r) % 2 ? 0x8a1a1a : 0x15171b, { mat: 'mark' });
    world.standers.push({ pos: b.toWorld(tx, 0, tz - 2.0), yaw: b.yaw(0), model: 'Business_Male_01', female: false });
    world.spots.push({ pos: b.toWorld(tx + 0.4, 0, tz + 1.9), r: 1.7, label: 'Play roulette', act: (game) => game.casino.open('roulette') });
    lit(b, tx, H - 0.12, tz, 3.6, 0.06, 1.2, 0xfff1dc, 1.6);
    world.standers.push({ pos: b.toWorld(tx + 2.2, 0, tz + 1.9), yaw: b.yaw(Math.PI), look: 'party', female: true });
  }
  // the cashier's cage on the back wall, and a bar down the right-hand side
  b.box(-2, 0, -12.8, 9, 1.1, 1.0, 0x3a1a44, { solid: true });
  b.box(-2, 1.1, -12.8, 9.2, 0.06, 1.2, GOLD, { mat: 'metal' });
  for (let k = 0; k < 19; k++) b.cyl(-6.5 + k * 0.5, 1.16, -12.4, 0.025, 1.5, GOLD, { seg: 5, mat: 'metal' });
  b.box(-2, 2.66, -12.4, 9.2, 0.08, 0.1, GOLD, { mat: 'metal' });
  sign(world, 'CASHIER', -2, 3.3, -13.7, 4.2, 0.6, 0, { fg: css(NEON.lemon), glow: 2.6, track: 0.4, weight: 700 });
  world.standers.push({ pos: b.toWorld(-2, 0, -13.5), yaw: b.yaw(0), female: true });
  b.box(19.6, 0, 1, 0.9, 1.12, 14, 0x3a1a44, { solid: true });
  b.box(19.6, 1.12, 1, 1.1, 0.06, 14.2, GOLD, { mat: 'metal' });
  lit(b, 21.72, 1.3, 1, 0.02, 2.4, 13.6, NEON.violet, 0.5);
  for (let row = 0; row < 3; row++) for (let k = 0; k < 18; k++) b.cyl(21.5, 1.4 + row * 0.8, -5.4 + k * 0.76, 0.06, 0.34, [0x2f6b4f, 0xb3261e, 0xe8b130, 0x2a8fb8, 0xf4f1ea][(k + row) % 5], { seg: 6, mat: 'gloss' });
  for (let k = 0; k < 6; k++) { b.cyl(18.5, 0, -4.5 + k * 2.2, 0.05, 0.75, STEEL, { seg: 6, mat: 'metal' }); b.cyl(18.5, 0.75, -4.5 + k * 2.2, 0.2, 0.07, 0x7a1512, { seg: 10 }); }
  world.standers.push({ pos: b.toWorld(20.8, 0, 1), yaw: b.yaw(-Math.PI / 2), look: 'party', female: false });
  world.spots.push({ pos: b.toWorld(18.4, 0, 5.6), r: 1.5, label: 'Buy a drink · $12', act: (game) => game.social.drink() });
  // somewhere to sit by the door
  for (const sx of [-9.5, 9.5]) { b.box(sx, 0, 12.6, 5, 0.45, 1.1, 0x5a1f3a, { solid: true }); b.box(sx, 0.45, 13.1, 5, 0.6, 0.2, 0x5a1f3a); }
  P.casinoDoor = b.toWorld(0, 0, D / 2 + 6.5);
  P.casinoFloor = b.toWorld(2, 0, 8);
  b.pop();
}

// ------------------------------------------------------------ Pixel Palace arcade
/** A dark hall of glowing cabinets, two of which can be played. Front faces +z. */
export function arcade(world, x, z, quarter) {
  const b = world.b, P = world.places, W = 30, D = 22, H = 9.5, wallC = 0x2a1f3d, dark = 0x1b1528;
  b.push(x, CURB, z, quarter);
  b.box(0, 0.02, 0, W, 0.02, D, 0x1f1830, { mat: 'mark' });
  for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) b.box(-12.6 + i * 4.2, 0.035, -8.6 + j * 4.3, 0.9, 0.006, 0.9, [0x5b3a8c, 0x2a8fb8, 0xb3266e][(i + j) % 3], { mat: 'mark', ry: Math.PI / 4 });
  wall(b, 'x', D / 2, -W / 2, W / 2, 0, H, 0.4, wallC, [{ a: -2.4, b: 2.4, y1: 2.9 }]);
  wall(b, 'x', -D / 2, -W / 2, W / 2, 0, H, 0.4, wallC);
  wall(b, 'z', -W / 2, -D / 2, D / 2, 0, H, 0.4, wallC);
  wall(b, 'z', W / 2, -D / 2, D / 2, 0, H, 0.4, wallC);
  b.box(0, H, 0, W + 0.6, 0.5, D + 0.6, dark, { solid: true });
  b.box(0, 4.2, 0, W - 0.8, 0.12, D - 0.8, 0x15101f); // a low black ceiling over the machines
  // the marquee outside
  b.box(0, 3.4, D / 2 + 2.2, 20, 0.5, 4.6, dark);
  for (let k = 0; k < 21; k++) b.ball(-9.5 + k * 0.95, 3.32, D / 2 + 4.4, 0.13, hdr([NEON.lemon, NEON.pink, NEON.aqua][k % 3], 3.4), { mat: 'night', detail: 0 });
  glow(b, 0, 3.92, D / 2 + 4.52, 20, 0.12, 0.04, NEON.violet, 3);
  sign(world, 'PIXEL PALACE', 0, 6.3, D / 2 + 0.24, 17, 2.4, 0, { fg: css(NEON.aqua), glow: 3.8, weight: 800, track: 0.12 });
  sign(world, 'ARCADE · PICTURES · ALL NIGHT', 0, 4.25, D / 2 + 4.53, 15, 0.5, 0, { fg: css(NEON.lemon), glow: 3, track: 0.2 });
  for (const sx of [-12.6, 12.6]) {
    b.box(sx, 0, D / 2 + 0.4, 1.0, 12.5, 1.0, dark);
    glow(b, sx, 0.4, D / 2 + 0.94, 0.14, 11.8, 0.04, NEON.pink, 3);
  }
  for (const [px, c] of [[-8, NEON.amber], [8, NEON.mint]]) {
    b.box(px, 0.6, D / 2 + 0.22, 3.2, 2.2, 0.05, 0x101114);
    glow(b, px, 0.7, D / 2 + 0.26, 3.0, 2.0, 0.01, c, 0.55);
  }
  lightPool(b, 0, 0.03, D / 2 + 4, 10, NEON.violet, 0.45);
  world.lights.push({ pos: b.toWorld(0, 3, D / 2 + 4.5), color: NEON.violet, intensity: 30, range: 16, day: 0 });
  world.standers.push({ pos: b.toWorld(4.2, 0, D / 2 + 2.4), yaw: b.yaw(0) });
  // cabinets: a screen that glows, a control shelf, a lit header
  const cab = (cx, cz, ry, c) => {
    const fx = Math.sin(ry), fz = Math.cos(ry), wide = Math.abs(fz), deep = Math.abs(fx);
    b.box(cx, 0, cz, 0.8, 1.75, 0.8, 0x18122a, { ry });
    b.box(cx + fx * 0.41, 1.02, cz + fz * 0.41, wide * 0.62 + 0.02, 0.5, deep * 0.62 + 0.02, hdr(c, 1.6), { mat: 'glow' });
    b.box(cx + fx * 0.5, 0.82, cz + fz * 0.5, wide * 0.76 + deep * 0.3, 0.07, deep * 0.76 + wide * 0.3, 0x2a2440);
    b.box(cx + fx * 0.3, 1.75, cz + fz * 0.3, wide * 0.8 + deep * 0.2, 0.3, deep * 0.8 + wide * 0.2, hdr(c, 0.9), { mat: 'glow' });
    b.collider(cx, 0, cz, 0.85, 1.9, 0.85);
  };
  const tints = [NEON.pink, NEON.aqua, NEON.lemon, NEON.mint, NEON.violet, NEON.coral, NEON.amber];
  for (let k = 0; k < 10; k++) cab(-13.4 + k * 1.25, -10.4, 0, tints[k % 7]);
  for (let k = 0; k < 7; k++) cab(-14.4, -8.2 + k * 1.35, Math.PI / 2, tints[(k + 3) % 7]);
  for (let k = 0; k < 7; k++) cab(14.4, -8.2 + k * 1.35, -Math.PI / 2, tints[(k + 5) % 7]);
  for (let k = 0; k < 6; k++) { cab(-6.5 + k * 1.3, -2.4, Math.PI, tints[(k + 1) % 7]); cab(-6.5 + k * 1.3, -1.5, 0, tints[(k + 4) % 7]); }
  // two machines stand apart near the door: these are the ones that take your coin
  for (const [gx, c, id, name] of [[-9.5, NEON.aqua, 'dash', 'Neon Dash'], [9.5, NEON.pink, 'dash', 'Neon Dash']]) {
    cab(gx, 4.6, 0, c);
    lit(b, gx, 2.3, 4.6, 0.9, 0.04, 0.9, c, 1.2);
    world.spots.push({ pos: b.toWorld(gx, 0, 5.9), r: 1.4, label: `Play ${name} · $1`, act: (game) => game.shops.open('arcade', id) });
  }
  // the prize counter
  b.box(8.5, 0, -6.2, 6, 1.05, 0.9, 0x3a2a5a, { solid: true });
  b.box(8.5, 1.05, -6.2, 6.2, 0.05, 1.1, 0x15101f);
  for (let k = 0; k < 9; k++) b.ball(6 + k * 0.62, 1.32, -6.3, 0.2, [0xff8fb0, 0x6fd6ff, 0xffe45a, 0x8affc0][k % 4], { detail: 1 });
  world.standers.push({ pos: b.toWorld(8.5, 0, -7.4), yaw: b.yaw(0) });
  world.standers.push({ pos: b.toWorld(-3.2, 0, 0.1), yaw: b.yaw(Math.PI) });
  world.standers.push({ pos: b.toWorld(-12.9, 0, -3.5), yaw: b.yaw(-Math.PI / 2) });
  for (const [lx, lz, c] of [[-8, -5, NEON.violet], [8, -4, NEON.pink], [0, 5, NEON.aqua]]) world.lights.push({ pos: b.toWorld(lx, 3.4, lz), color: c, intensity: 44, range: 17, day: 1 });
  for (const sz of [-10.7, 10.7]) lit(b, 0, 3.9, sz, W - 2, 0.06, 0.06, NEON.violet, 1.1);
  P.arcadeDoor = b.toWorld(0, 0, D / 2 + 6);
  P.arcadeGame = b.toWorld(-9.5, 0, 5.9);
  b.pop();
}

// ------------------------------------------------------------ Moonrise diner
/** A polished roadside diner under a band of red light: a counter, stools and booths. Front faces +z. */
export function diner(world, x, z, quarter) {
  const b = world.b, P = world.places, W = 18, D = 8, H = 3.6, red = 0xb3261e;
  b.push(x, CURB, z, quarter);
  b.box(0, 0.02, 0, W, 0.02, D, 0xe9e4d8, { mat: 'mark' });
  for (let i = 0; i < 18; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) b.box(-8.5 + i, 0.035, -3.5 + j, 1, 0.006, 1, 0x30343b, { mat: 'mark' });
  const o = { mat: 'metal' };
  wall(b, 'x', D / 2, -W / 2, W / 2, 0, H, 0.24, 0xdfe3e8, [{ a: -8.2, b: 6.2, y0: 1.0, y1: 2.6, glass: true }, { a: 6.7, b: 7.9, y1: 2.3 }], o);
  wall(b, 'x', -D / 2, -W / 2, W / 2, 0, H, 0.24, 0xdfe3e8, [], o);
  wall(b, 'z', -W / 2, -D / 2, D / 2, 0, H, 0.24, 0xdfe3e8, [{ a: -2.2, b: 2.2, y0: 1.0, y1: 2.6, glass: true }], o);
  wall(b, 'z', W / 2, -D / 2, D / 2, 0, H, 0.24, 0xdfe3e8, [], o);
  b.box(0, H, 0, W + 1, 0.5, D + 1, red, { solid: true });
  glow(b, 0, H + 0.1, D / 2 + 0.56, W + 1, 0.16, 0.05, NEON.coral, 3);
  glow(b, 0, 0.55, D / 2 + 0.16, 14.4, 0.08, 0.04, NEON.aqua);
  b.ball(-7.2, 5.3, 3.4, 0.85, 0xf4f1ea, { detail: 1 });
  b.ball(-7.2, 5.3, 3.4, 0.9, hdr(0xfff1c0, 0.45), { mat: 'night', detail: 1 });
  sign(world, 'MOONRISE DINER', 1.2, 5.1, 3.4, 12.5, 1.4, 0, { fg: css(NEON.lemon), glow: 3.6, weight: 700, track: 0.14 });
  b.box(1.2, 4.1, 3.4, 12.8, 0.14, 0.14, CHAR);
  lightPool(b, 0, 0.03, 6.2, 8, NEON.coral, 0.4);
  world.lights.push({ pos: b.toWorld(0, 3, 6), color: NEON.coral, intensity: 26, range: 14, day: 0 });
  // the counter, the pass behind it, stools
  b.box(-1.5, 0, -1.7, 13, 1.05, 0.7, 0xc9ced6, { mat: 'metal', solid: true });
  b.box(-1.5, 1.05, -1.7, 13.2, 0.05, 0.9, red);
  b.box(-1.5, 0, -3.6, 13, 0.9, 0.6, 0xc9ced6, { mat: 'metal' });
  b.box(-1.5, 2.0, -3.85, 13, 0.9, 0.1, 0x15171b);
  lit(b, -1.5, 2.1, -3.78, 5, 0.6, 0.02, 0xffe3b8, 0.9);
  for (let k = 0; k < 5; k++) b.cyl(-6 + k * 0.5, 0.9, -3.6, 0.09, 0.3, [0xf4f1ea, red, 0xe8b130][k % 3], { seg: 8, mat: 'gloss' });
  for (let k = 0; k < 8; k++) { b.cyl(-7 + k * 1.55, 0, -0.85, 0.05, 0.7, STEEL, { seg: 6, mat: 'metal' }); b.cyl(-7 + k * 1.55, 0.7, -0.85, 0.22, 0.08, red, { seg: 10 }); }
  // booths under the windows
  for (let k = 0; k < 4; k++) {
    const bx = -7.2 + k * 3.5;
    b.box(bx, 0.72, 2.7, 1.3, 0.05, 1.5, 0xe9e4d8);
    b.cyl(bx, 0, 2.7, 0.06, 0.72, STEEL, { seg: 6, mat: 'metal' });
    for (const s of [-1, 1]) { b.box(bx + s * 1.05, 0, 2.7, 0.6, 0.45, 1.5, red, { solid: true }); b.box(bx + s * 1.3, 0.45, 2.7, 0.12, 0.6, 1.5, red); }
  }
  world.sitters.push({ pos: b.toWorld(-7.2 + 1.05, 0.83, 2.7), yaw: b.yaw(-Math.PI / 2) });
  world.standers.push({ pos: b.toWorld(-2, 0, -2.7), yaw: b.yaw(0), female: true });
  for (const lx of [-5, 3]) lit(b, lx, H - 0.1, 0.4, 3, 0.06, 0.3, 0xfff4e2, 1.5);
  world.lights.push({ pos: b.toWorld(0, 2.8, 0), color: 0xffe2c0, intensity: 34, range: 13, day: 0.6 });
  world.spots.push({ pos: b.toWorld(-1.5, 0, -0.4), r: 1.9, label: (game) => game.shops.dinerLabel(), act: (game) => game.shops.dinerEat() });
  P.dinerDoor = b.toWorld(7.3, 0, D / 2 + 2.6);
  P.dinerCounter = b.toWorld(-1.5, 0, -0.4);
  b.pop();
}

// ------------------------------------------------------------ Pelican motel
/** A two-storey motel with a gallery along the front and an office you can walk into. Front faces +z. */
export function motel(world, x, z, quarter) {
  const b = world.b, P = world.places, W = 34, body = 0xbfe6dc, OX = 13.5;
  b.push(x, CURB, z, quarter);
  b.box(-3.5, 0, 0, 27, 6.4, 8, body, { solid: true });
  b.box(OX, 3.2, 0, 7, 3.2, 8, body, { solid: true });
  b.box(0, 6.4, 0.7, W + 1, 0.3, 10.2, WHITE);
  b.box(0, 3.1, 4.9, W, 0.16, 1.8, WHITE);
  b.box(0, 3.26, 5.75, W, 0.9, 0.05, 0xa8d4e2, { mat: 'glass' });
  for (let k = 0; k <= 4; k++) b.cyl(-W / 2 + 0.3 + k * ((W - 0.6) / 4), 0, 5.7, 0.07, 6.4, STEEL, { seg: 6, mat: 'metal' });
  const doors = [0xff6a8a, 0x3fb8c8, 0xffc24a, 0x7f8cf0];
  for (let k = 0; k < 6; k++) {
    const dx = -W / 2 + 3 + k * 5.6;
    for (const fy of [0, 3.26]) {
      if (!fy && k > 3) continue; // the office takes the end of the ground floor
      b.box(dx, fy, 4.03, 0.95, 2.1, 0.07, doors[(k + (fy ? 1 : 0)) % 4]);
      windowAt(world, dx + 2.2, fy + 1.0, 4, 1.4, 1.1, 0, 0.6);
    }
  }
  // the office: a desk, a board of keys, a chair for whoever is waiting
  b.box(OX, 0.02, 0, 7, 0.02, 8, 0xd9d3c7, { mat: 'mark' });
  wall(b, 'x', 4, 10, 17, 0, 3.2, 0.24, body, [{ a: 10.6, b: 11.9, y1: 2.2 }, { a: 12.6, b: 16.4, y0: 0.9, y1: 2.3, glass: true }]);
  wall(b, 'x', -4, 10, 17, 0, 3.2, 0.24, body);
  wall(b, 'z', 17, -4, 4, 0, 3.2, 0.24, body);
  b.box(14.6, 0, -1.6, 4.2, 1.05, 0.8, 0x5a3d26, { solid: true });
  b.box(14.6, 1.05, -1.6, 4.4, 0.05, 1.0, 0xe9e4d8);
  b.box(14.6, 1.3, -3.82, 3.6, 1.5, 0.06, 0x2b2f35);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) b.box(13.2 + i * 0.55, 1.6 + j * 0.6, -3.77, 0.1, 0.2, 0.04, GOLD, { mat: 'metal' });
  b.box(10.9, 0, -2.6, 0.9, 0.45, 2.2, 0x3fb8c8, { solid: true });
  lit(b, OX, 3.1, 0, 2.4, 0.06, 0.3, 0xfff4e2, 1.5);
  sign(world, 'OFFICE', 14.5, 2.62, 4.16, 2.4, 0.42, 0, { fg: css(NEON.pink), glow: 3, weight: 700, track: 0.3 });
  world.standers.push({ pos: b.toWorld(14.6, 0, -2.7), yaw: b.yaw(0) });
  world.spots.push({ pos: b.toWorld(14.4, 0, -0.3), r: 1.7, label: 'Take a room for the night · $60', act: (game) => game.shops.motelRoom() });
  world.lights.push({ pos: b.toWorld(OX, 2.6, 0), color: 0xffe2c0, intensity: 26, range: 10, day: 0.6 });
  glow(b, 0, 6.46, 5.82, W + 1, 0.12, 0.05, NEON.pink);
  glow(b, 0, 3.12, 5.82, W, 0.08, 0.04, NEON.aqua, 1.8);
  lightPool(b, 0, 0.03, 7.5, 12, NEON.pink, 0.3);
  P.motelDoor = b.toWorld(11.2, 0, 7);
  P.motelDesk = b.toWorld(14.4, 0, -0.3);
  b.pop();
}

// ------------------------------------------------------------ Marea menswear
/** A clothes shop: rails down both sides, a counter at the back. Front faces +z. */
export function boutique(world, x, z, quarter) {
  const b = world.b, P = world.places, W = 24, D = 12, H = 5.4, wallC = 0xfff3c8;
  b.push(x, CURB, z, quarter);
  b.box(0, 0.02, 0, W, 0.02, D, 0xcfc4ae, { mat: 'mark' });
  wall(b, 'x', D / 2, -W / 2, W / 2, 0, H, 0.24, wallC, [{ a: -11, b: 6.6, y0: 0.4, y1: 3.0, glass: true }, { a: 8.2, b: 9.9, y1: 2.5 }]);
  wall(b, 'x', -D / 2, -W / 2, W / 2, 0, H, 0.24, wallC);
  wall(b, 'z', -W / 2, -D / 2, D / 2, 0, H, 0.24, wallC);
  wall(b, 'z', W / 2, -D / 2, D / 2, 0, H, 0.24, wallC);
  b.box(0, H, 0, W + 0.5, 0.5, D + 0.5, WHITE, { solid: true });
  b.box(0, H - 1.75, D / 2 + 0.3, W + 0.5, 0.22, 1.0, WHITE);
  b.box(0, H - 1.38, D / 2 + 0.13, 11, 1.2, 0.05, 0x1b1d21);
  sign(world, 'MAREA · MENSWEAR', 0, H - 0.78, D / 2 + 0.18, 10.4, 0.9, 0, { fg: css(NEON.amber), glow: 3.2, track: 0.14, weight: 700 });
  glow(b, 0, H - 1.7, D / 2 + 0.82, W + 0.5, 0.1, 0.04, NEON.amber);
  lightPool(b, 0, 0.03, D / 2 + 2.4, 6, NEON.amber, 0.35);
  // rails of clothes: a bar on two posts, garments hanging from it
  const cloth = [0x23395d, 0xb3261e, 0xe9e4d8, 0x2f6b4f, 0x15171b, 0xe8b130, 0x8a9199, 0x5b3a8c, 0xc4572e];
  const rail = (rx, rz, len, along) => {
    const ex = along === 'x' ? len / 2 : 0, ez = along === 'z' ? len / 2 : 0;
    for (const s of [-1, 1]) b.cyl(rx + ex * s, 0, rz + ez * s, 0.03, 1.7, STEEL, { seg: 6, mat: 'metal' });
    b.box(rx, 1.68, rz, along === 'x' ? len : 0.04, 0.04, along === 'z' ? len : 0.04, STEEL, { mat: 'metal' });
    for (let k = 0; k < len / 0.3 - 1; k++) {
      const t = -len / 2 + 0.3 + k * 0.3;
      b.box(rx + (along === 'x' ? t : 0), 0.78, rz + (along === 'z' ? t : 0), along === 'x' ? 0.08 : 0.5, 0.88, along === 'z' ? 0.08 : 0.5, cloth[(k * 5 + Math.abs(Math.round(rx + rz))) % 9]);
    }
    b.collider(rx, 0, rz, along === 'x' ? len : 0.6, 1.7, along === 'z' ? len : 0.6);
  };
  rail(-10.9, -1, 8, 'z');
  rail(-5, -4.9, 8, 'x');
  rail(-5.5, 0.4, 6, 'x');
  rail(1.5, 0.4, 5, 'x');
  // shelves of folded things, a mirror, the counter
  for (let row = 0; row < 4; row++) {
    b.box(11.6, 0.5 + row * 0.7, -1.5, 0.5, 0.05, 7, 0x8a6a4a);
    for (let k = 0; k < 9; k++) b.box(11.6, 0.55 + row * 0.7, -4.6 + k * 0.75, 0.4, 0.22, 0.5, cloth[(k + row * 2) % 9]);
  }
  b.box(-1, 0.3, -5.8, 1.4, 2.2, 0.05, 0xbfe6f2, { mat: 'glass' });
  b.box(-1, 0.25, -5.84, 1.56, 2.3, 0.04, GOLD, { mat: 'metal' });
  b.box(6, 0, -4, 4.2, 1.0, 0.9, 0x5a3d26, { solid: true });
  b.box(6, 1.0, -4, 4.4, 0.05, 1.1, 0xefe9df);
  b.box(7.4, 1.05, -4, 0.4, 0.3, 0.36, 0x30343b);
  world.standers.push({ pos: b.toWorld(6, 0, -5.1), yaw: b.yaw(0), model: 'Business_Male_05', female: false });
  world.spots.push({ pos: b.toWorld(5.6, 0, -2.6), r: 1.8, label: 'Look through the rails', act: (game) => game.shops.open('clothes') });
  for (const lx of [-6, 5]) lit(b, lx, H - 0.1, 0, 4, 0.06, 0.3, 0xfff4e2, 1.5);
  world.lights.push({ pos: b.toWorld(0, 3.8, 0), color: 0xfff1dc, intensity: 38, range: 16, day: 0.6 });
  P.boutiqueDoor = b.toWorld(9, 0, D / 2 + 3);
  P.boutiqueCounter = b.toWorld(5.6, 0, -2.6);
  b.pop();
}

// ------------------------------------------------------------ Costa Motors
/** A car showroom: glass along the front, cars on the floor, a desk. Front faces +z. */
export function dealer(world, x, z, quarter) {
  const b = world.b, P = world.places, W = 78, D = 16, H = 6, wallC = 0xf6f2ea;
  b.push(x, CURB, z, quarter);
  b.box(0, 0.02, 0, W, 0.02, D, 0x2b2f35, { mat: 'mark' });
  for (let k = 0; k < 6; k++) b.box(-33 + k * 13.2, 0.035, 0.5, 9.5, 0.006, 6.5, 0x3a3f47, { mat: 'mark' });
  wall(b, 'x', D / 2, -W / 2, W / 2, 0, H, 0.3, wallC, [{ a: -37.6, b: -3, y0: 0.25, y1: 4.4, glass: true }, { a: -1.6, b: 1.6, y1: 2.9 }, { a: 3, b: 37.6, y0: 0.25, y1: 4.4, glass: true }]);
  wall(b, 'x', -D / 2, -W / 2, W / 2, 0, H, 0.3, wallC);
  wall(b, 'z', -W / 2, -D / 2, D / 2, 0, H, 0.3, wallC);
  wall(b, 'z', W / 2, -D / 2, D / 2, 0, H, 0.3, wallC);
  b.box(0, H, 0, W + 1, 0.5, D + 1, 0xe9e4d8, { solid: true });
  b.box(0, H + 0.5, D / 2 - 0.2, 30, 2.4, 0.5, 0x15171b);
  sign(world, 'COSTA MOTORS', 0, H + 1.7, D / 2 + 0.1, 26, 1.9, 0, { fg: css(NEON.coral), glow: 3.6, weight: 800, track: 0.18 });
  glow(b, 0, H + 0.3, D / 2 + 0.56, W + 1, 0.12, 0.05, NEON.coral);
  for (const sx of [-30, -10, 10, 30]) lightPool(b, sx, 0.03, D / 2 + 3, 7, 0xfff1dc, 0.4);
  // what is on the floor: four cars on show. The bikes and the boat are put out by the game.
  [['super', 0xf2c230, -30], ['coupe', 0x1f4e8c, -17], ['muscle', 0xb3261e, 11], ['roadster', 0xe9e4d8, 24]].forEach(([style, color, sx]) => staticCar(world, sx, 0.04, 0.5, 1, style, color));
  for (const lx of [-30, -17, -4, 11, 24]) lit(b, lx, H - 0.1, 0.5, 6, 0.06, 0.4, 0xfff4e2, 1.6);
  for (const lx of [-26, 0, 26]) world.lights.push({ pos: b.toWorld(lx, 4.6, 1), color: 0xfff4e2, intensity: 46, range: 22, day: 0.5 });
  // the desk, by the door
  b.box(-4.2, 0, -5.2, 5, 1.0, 0.9, 0x15171b, { solid: true });
  b.box(-4.2, 1.0, -5.2, 5.2, 0.05, 1.1, 0xe9e4d8);
  b.box(-2.6, 1.05, -5.2, 0.5, 0.34, 0.06, 0x30343b);
  for (let k = 0; k < 4; k++) b.box(-6 + k * 0.6, 1.3, -7.82, 0.4, 0.55, 0.04, [0xf2c230, 0x1f4e8c, 0xb3261e, 0xe9e4d8][k]);
  world.standers.push({ pos: b.toWorld(-4.2, 0, -6.4), yaw: b.yaw(0), model: 'Business_Male_01', female: false });
  world.spots.push({ pos: b.toWorld(-4.2, 0, -3.7), r: 1.9, label: 'See what is for sale', act: (game) => game.shops.open('dealer') });
  for (const [px, pz] of [[36, 6.6], [-36, 6.6]]) planter(world, px, 0, pz, 0.9, 0xffc24a);
  P.dealerDoor = b.toWorld(0, 0, D / 2 + 3.5);
  P.dealerDesk = b.toWorld(-4.2, 0, -3.7);
  // where the game stands the two bikes and the boat: { pos, yaw }
  P.dealerStands = {
    bikes: [{ pos: b.toWorld(-5.5, 0, 2.6), yaw: b.yaw(0.5) }, { pos: b.toWorld(3.2, 0, 2.6), yaw: b.yaw(-0.5) }],
    boat: { pos: b.toWorld(34, 0.55, -2.5), yaw: b.yaw(Math.PI / 2) },
  };
  // a cradle for the boat
  for (const sx of [32, 36]) b.box(sx, 0, -2.5, 0.3, 0.5, 2.2, 0x30343b, { solid: true });
  b.pop();
}

// ------------------------------------------------------------ Redline Works
/** A tuning garage you drive into. The open front faces +z. */
export function tuning(world, x, z, quarter) {
  const b = world.b, P = world.places, H = 4.6, wallC = 0x2a2d33;
  b.push(x, CURB, z, quarter);
  b.box(0, 0.02, 0, 22, 0.02, 12, 0x55585e, { mat: 'mark' });
  for (const s of [-1, 1]) b.box(s * 1.0, 0.035, 0, 0.5, 0.006, 9, 0xf2c230, { mat: 'mark' });
  wall(b, 'x', -6, -11, 11, 0, H, 0.25, wallC);
  wall(b, 'z', -11, -6, 6, 0, H, 0.25, wallC);
  wall(b, 'z', 11, -6, 6, 0, H, 0.25, wallC);
  wall(b, 'x', 6, -11, -5.4, 0, H, 0.25, wallC);
  wall(b, 'x', 6, 5.4, 11, 0, H, 0.25, wallC, [{ a: 6.4, b: 10, y0: 0.9, y1: 2.6, glass: true }]);
  b.box(0, H, 0, 22.6, 0.4, 12.6, 0x1b1d21, { solid: true });
  b.box(0, 3.6, 6, 10.8, 1.0, 0.3, 0x1b1d21);
  sign(world, 'REDLINE WORKS', 0, 3.72, 6.17, 9.6, 0.72, 0, { fg: css(NEON.coral), glow: 3.4, track: 0.2, weight: 800 });
  glow(b, 0, H + 0.42, 6.3, 22.6, 0.1, 0.04, NEON.coral, 3);
  glow(b, 0, 3.52, 6.18, 10.8, 0.06, 0.04, NEON.lemon, 3);
  // benches, a tool chest, tyres, an engine on a stand
  b.box(-8.6, 0, -4.9, 4.2, 0.95, 1.2, 0x8a6a4a, { solid: true });
  b.box(-10.2, 0, 1.2, 1.0, 1.5, 2.2, 0xb3261e, { solid: true });
  for (let k = 0; k < 4; k++) b.box(-9.68, 0.2 + k * 0.34, 1.2, 0.03, 0.24, 2.0, 0x15171b);
  for (const [tx, tz, n] of [[8.6, -4.8, 4], [9.9, -4.2, 3], [8.4, -3.2, 2]]) for (let k = 0; k < n; k++) b.cyl(tx, k * 0.26, tz, 0.36, 0.24, 0x15171b, { seg: 12 });
  b.collider(9, 0, -4, 2.6, 1.1, 2.6);
  b.box(7.6, 0, 2.2, 1.0, 0.7, 1.0, 0x30343b, { solid: true });
  b.box(7.6, 0.7, 2.2, 0.8, 0.6, 0.7, 0x8a9199, { mat: 'metal' });
  for (let k = 0; k < 4; k++) b.cyl(-9.6 + k * 0.6, 0.95, -4.9, 0.14, 0.34, [NEON.coral, 0x1f4e8c, 0xf2c230, 0x2f6b4f][k], { seg: 8, mat: 'gloss' });
  for (const lx of [-5, 5]) lit(b, lx, H - 0.1, 0, 0.3, 0.06, 8, 0xfff4e2, 1.6);
  world.lights.push({ pos: b.toWorld(0, 3.6, 0), color: 0xfff1dc, intensity: 34, range: 15, day: 0.5 });
  world.standers.push({ pos: b.toWorld(-7.4, 0, -3.4), yaw: b.yaw(0.6), model: 'Delivery_Male_01', female: false });
  world.driveSpots.push({ pos: b.toWorld(0, 0, -0.5), r: 3.8, label: (game) => game.shops.tuneLabel(), act: (game) => game.shops.open('tune') });
  lightPool(b, 0, 0.03, 8.5, 7, NEON.coral, 0.4);
  P.tuning = b.toWorld(0, 0, 11);
  b.pop();
}

// ------------------------------------------------------------ Estadio Marisol
/** A football ground filling one block: pitch, four stands you can climb, floodlights. */
export function stadium(world, R) {
  const b = world.b, P = world.places, cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2, Y = CURB + 0.03;
  const hx = 32, hz = 20, tiers = 12, rise = 0.45, run = 0.9, seat = [0xff6a4a, 0x3fb8c8];
  // pitch and track
  b.box(cx, CURB, cz, 2 * hx + 16, 0.03, 2 * hz + 16, 0xb5604a, { mat: 'decal' });
  for (let k = 0; k < 8; k++) b.box(cx - hx + (k + 0.5) * 8, Y, cz, 8, 0.012, 2 * hz, k % 2 ? 0x5aa64a : 0x4f9a42, { mat: 'mark' });
  const ln = (x, z, w, d) => b.box(x, Y + 0.012, z, w, 0.012, d, 0xf4f1ea, { mat: 'mark' });
  ln(cx, cz - hz, 2 * hx, 0.2); ln(cx, cz + hz, 2 * hx, 0.2); ln(cx - hx, cz, 0.2, 2 * hz); ln(cx + hx, cz, 0.2, 2 * hz); ln(cx, cz, 0.2, 2 * hz);
  for (const s of [-1, 1]) { ln(cx + s * (hx - 8), cz, 0.2, 22); ln(cx + s * (hx - 4), cz - 11, 8, 0.2); ln(cx + s * (hx - 4), cz + 11, 8, 0.2); }
  for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.283; b.box(cx + Math.cos(a) * 6, Y + 0.012, cz + Math.sin(a) * 6, 1.6, 0.012, 0.2, 0xf4f1ea, { mat: 'mark', ry: -a + Math.PI / 2 }); }
  for (const s of [-1, 1]) {
    const gx = cx + s * hx;
    for (const dz of [-3.6, 3.6]) b.cyl(gx, CURB, cz + dz, 0.07, 2.44, WHITE, { seg: 6, solid: true });
    b.box(gx, CURB + 2.44, cz, 0.14, 0.14, 7.34, WHITE);
    b.box(gx + s * 1.0, CURB + 1.2, cz, 0.03, 2.4, 7.2, 0xf4f1ea, { mat: 'glass' });
  }
  // the stands: steps of seats rising away from the pitch, open at the four corners
  const stand = (along, s, len) => {
    for (let k = 0; k < tiers; k++) {
      const off = (along === 'x' ? hz : hx) + 5 + k * run + run / 2, h = (k + 1) * rise;
      if (along === 'x') b.box(cx, CURB, cz + s * off, len, h, run, k % 3 === 2 ? 0xd9d3c7 : seat[(k >> 1) % 2], { solid: true });
      else b.box(cx + s * off, CURB, cz, run, h, len, k % 3 === 2 ? 0xd9d3c7 : seat[((k >> 1) + 1) % 2], { solid: true });
    }
    const back = (along === 'x' ? hz : hx) + 5 + tiers * run + 0.3, top = tiers * rise;
    if (along === 'x') b.box(cx, CURB, cz + s * back, len + 1, top + 2.2, 0.6, WHITE, { solid: true });
    else b.box(cx + s * back, CURB, cz, 0.6, top + 2.2, len + 1, WHITE, { solid: true });
    return back;
  };
  const bz = stand('x', -1, 60), bx = stand('z', -1, 36);
  stand('x', 1, 60);
  stand('z', 1, 36);
  // a roof over the two long stands, and the name on the outside
  for (const s of [-1, 1]) {
    b.box(cx, CURB + 9.2, cz + s * (bz - 5), 62, 0.3, 11.5, WHITE, { rot: [s * 0.1, 0, 0] });
    for (const dx of [-30, -15, 0, 15, 30]) b.cyl(cx + dx, CURB, cz + s * (bz + 0.2), 0.14, 9.7, STEEL, { seg: 6, mat: 'metal' });
    glow(b, cx, CURB + 8.5, cz + s * (bz - 10.4), 62, 0.12, 0.05, s < 0 ? NEON.aqua : NEON.coral, 3);
  }
  sign(world, 'ESTADIO MARISOL', cx, CURB + 5.6, cz + bz + 0.34, 30, 2.2, 0, { fg: css(NEON.aqua), glow: 3.4, weight: 800, track: 0.2 });
  sign(world, 'ESTADIO MARISOL', cx, CURB + 5.6, cz - bz - 0.34, 30, 2.2, Math.PI, { fg: css(NEON.aqua), glow: 3.4, weight: 800, track: 0.2 });
  // a scoreboard at the east end
  b.box(cx + bx + 0.5, CURB + 8, cz, 0.5, 4.2, 12, 0x15171b);
  for (const dz of [-5, 5]) b.cyl(cx + bx + 0.5, CURB, cz + dz, 0.2, 8, STEEL, { seg: 6, mat: 'metal' });
  sign(world, 'MARISOL 2 · 1 MERIDIAN', cx + bx + 0.22, CURB + 10.1, cz, 10.6, 1.3, -Math.PI / 2, { fg: css(NEON.lemon), glow: 3.2, weight: 700, track: 0.1 });
  // floodlights on four masts: they come on after dark
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const mx = cx + sx * (bx + 2), mz = cz + sz * (bz + 2), ry = Math.atan2(cx - mx, cz - mz);
    b.cyl(mx, CURB, mz, 0.42, 26, 0x8a8f96, { seg: 8, mat: 'metal', solid: true });
    b.box(mx, CURB + 26, mz, 5, 3, 0.5, CHAR, { ry });
    b.box(mx + Math.sin(ry) * 0.3, CURB + 26.2, mz + Math.cos(ry) * 0.3, 4.6, 2.6, 0.1, hdr(0xf2f6ff, 4), { ry, mat: 'night' });
    world.lights.push({ pos: new THREE.Vector3(cx + sx * 14, CURB + 12, cz + sz * 9), color: 0xf2f6ff, intensity: 90, range: 46, day: 0 });
  }
  for (const [dx, dz] of [[-16, -9], [16, -9], [-16, 9], [16, 9], [0, 0]]) lightPool(b, cx + dx, Y + 0.02, cz + dz, 16, 0xf2f6ff, 0.3);
  // gates at the corners, lamps and palms round the outside
  for (const [sx, sz] of [[-1, 1], [1, 1]]) {
    const gx = cx + sx * (hx + 9), gz = cz + sz * (hz + 9.5);
    for (const d of [-2.2, 2.2]) b.box(gx + d * sx, CURB, gz + 2 * sz, 0.5, 4, 0.5, WHITE, { solid: true });
    b.box(gx, CURB + 4, gz + 2 * sz, 5.4, 0.5, 0.6, WHITE);
    glow(b, gx, CURB + 3.86, gz + 2.34 * sz, 5.4, 0.1, 0.04, NEON.coral, 3);
  }
  for (const [dx, dz] of [[-50, 50], [50, 50], [-50, -50], [50, -50]]) { lampPost(world, cx + dx, CURB, cz + dz, 5, NEON.aqua); tree(world, 'palm', cx + dx * 0.92, cz + dz * 1.06, 1.2, CURB); }
  bench(world, cx - 20, CURB, cz + hz + 2.6, Math.PI, 0x8a5a36, true);
  bench(world, cx + 20, CURB, cz + hz + 2.6, Math.PI, 0x8a5a36, false);
  // people run laps on the track; somebody looks after the grass
  world.walkLoops.push({ y: CURB, park: true, pts: [{ x: cx - hx - 3, z: cz - hz - 3 }, { x: cx + hx + 3, z: cz - hz - 3 }, { x: cx + hx + 3, z: cz + hz + 3 }, { x: cx - hx - 3, z: cz + hz + 3 }] });
  world.standers.push({ pos: new THREE.Vector3(cx - 10, CURB, cz - hz - 2.2), yaw: 0.4, model: 'Delivery_Male_01', female: false });
  b.ball(cx, CURB + 0.14, cz, 0.12, 0xf4f1ea, { detail: 1 });
  world.spots.push({ pos: new THREE.Vector3(cx, CURB, cz), r: 2.4, label: 'Take a few shots at goal', act: (game) => game.shops.kickabout() });
  P.stadium = new THREE.Vector3(cx, CURB, cz + 6);
  P.stadiumGate = new THREE.Vector3(cx - hx - 9, CURB, cz + hz + 16);
}

// ------------------------------------------------------------ Villa Corallina
export const VILLA = { x: -1296, z: -186, lot: { x0: -1342, x1: -1256, z0: -234, z1: -150 } };

/** A beach house on the north shore: bought, not given. The door stays shut until it is yours. */
export function villa(world) {
  const b = world.b, P = world.places, F = 0.3, H = 3.4, T = 0.24, wallC = 0xf6f2ea, coral = 0xff8f7a;
  b.push(VILLA.x, 0, VILLA.z, 0);
  // the lot: a low wall on three sides, open to the beach
  const low = (x, z, w, d) => { b.box(x, 0, z, w, 1.0, d, 0xefe9df, { solid: true }); b.box(x, 1.0, z, w + 0.12, 0.1, d + 0.12, coral); };
  low(-44, -10, 0.4, 68);
  low(38, -10, 0.4, 68);
  low(-14, 24, 60.4, 0.4);
  low(31.5, 24, 13.4, 0.4);
  for (const gx of [16.4, 24.6]) { b.box(gx, 0, 24, 0.7, 2.3, 0.7, 0xefe9df, { solid: true }); b.ball(gx, 2.5, 24, 0.22, hdr(0xffe2b0, 2.6), { mat: 'glow', detail: 1 }); }
  sign(world, 'VILLA CORALLINA', 9, 0.56, 24.24, 5.6, 0.42, 0, { fg: '#b3564a', serif: true, track: 0.24, glow: 0.8, weight: 500 });
  // drive and forecourt
  b.box(20.5, 0, 37, 7.4, 0.02, 26, 0xa9a59c, { mat: 'decal' });
  b.box(20, 0, 2, 30, 0.02, 44, 0xa9a59c, { mat: 'decal' });
  // the garage: a roof on posts, six bays for cars, two for bikes
  b.box(31, 3.0, -0.5, 9.6, 0.22, 27.6, CHAR, { solid: true });
  b.box(35.6, 0, -0.5, 0.3, 3.0, 27.6, 0x8a6a4a, { solid: true });
  for (let k = 0; k <= 6; k++) {
    const z = -13.1 + k * 4.2;
    b.box(32.2, 0, z, 6.4, 3.0, 0.18, 0xefe9df, { solid: true });
    if (k < 6) { b.box(31, 2.94, z + 2.1, 5, 0.04, 0.3, hdr(0xfff4e2, 1.5), { mat: 'glow' }); b.box(30.6, 0.022, z + 2.1, 6, 0.006, 3.5, 0x8f8b83, { mat: 'mark' }); }
  }
  for (const z of [16, 18.6]) b.box(9.5, 0.022, z, 2.6, 0.006, 1.2, 0x8f8b83, { mat: 'mark' });
  world.lights.push({ pos: b.toWorld(27, 2.6, 0), color: 0xfff1dc, intensity: 28, range: 18, day: 0.2 });
  // the house: one floor, glass to the sea
  b.box(-8, 0, -7, 25, F, 15, 0xcfc9bd, { solid: true });
  b.box(-13, F, -7, 13.6, 0.015, 13.6, 0xc9a273, { mat: 'decal' });
  b.box(-1, F, -7, 9.6, 0.015, 13.6, 0xbfa07a, { mat: 'decal' });
  const W = (axis, fixed, from, to, ops, c = wallC) => wall(b, axis, fixed, from, to, F, H, T, c, ops);
  W('x', 0, -20, 4, [{ a: -18.6, b: -11.2, y0: 0.5, y1: 2.5, glass: true }, { a: -9.6, b: -8.4 }, { a: -5, b: 2.6, y0: 0.9, y1: 2.4, glass: true }]);
  W('x', -14, -20, 4, [{ a: -19, b: -13.6, y0: 0, y1: 2.6, glass: true }, { a: -12.6, b: -10.4, y1: 2.5 }, { a: -9.4, b: -6.8, y0: 0, y1: 2.6, glass: true }, { a: -4.6, b: 2.8, y0: 0.9, y1: 2.5, glass: true }]);
  W('z', -20, -14, 0, [{ a: -11, b: -3, y0: 0.9, y1: 2.4, glass: true }]);
  W('z', 4, -14, 0, [{ a: -10, b: -5, y0: 1.1, y1: 2.3, glass: true }]);
  W('z', -6, -14, 0, [{ a: -4.6, b: -3.4 }], 0xefe9df);
  b.box(-8, F + H, -7, 26.4, 0.3, 16.4, WHITE, { solid: true });
  b.box(-8, F + H + 0.3, -7, 26.6, 0.1, 16.6, coral);
  b.box(-9, 0, 1.3, 3.4, F, 2.4, 0xb9b4a9, { solid: true });
  b.box(-9, F + 2.5, 1.4, 3.8, 0.14, 2.7, CHAR);
  lightPool(b, -9, F + 0.02, 1.4, 3.4, 0xffcf8f, 0.5);
  // living room
  b.box(-15, F, -9.5, 4.6, 0.42, 1.2, 0x5d6f80, { solid: true });
  b.box(-15, F + 0.42, -8.95, 4.6, 0.45, 0.2, 0x55677a);
  b.box(-15, F, -11.6, 2.2, 0.34, 1.0, WOOD, { solid: true });
  b.box(-15, F + 0.012, -10.4, 6.4, 0.012, 5, 0x2a6f6a, { mat: 'mark' });
  b.box(-19.72, F + 1.0, -7, 0.06, 1.1, 2.2, 0x101114);
  b.box(-12.5, F, -1.3, 4.4, 0.92, 0.7, 0xe9e4d8, { solid: true });
  b.box(-12.5, F + 0.92, -1.3, 4.6, 0.05, 0.9, 0x30343b);
  b.box(-10.3, F, -0.7, 0.8, 1.9, 0.8, 0xdfe2e6, { mat: 'metal', solid: true });
  // bedroom: the bed, a wardrobe
  b.box(0.6, F, -11.2, 2.2, 0.5, 2.6, 0xe9e4d8, { solid: true });
  b.box(0.6, F + 0.5, -11.2, 2.0, 0.14, 2.4, 0xf6f2ea);
  b.box(0.6, F + 0.64, -12.1, 1.6, 0.14, 0.5, coral);
  b.box(0.6, F, -12.62, 2.4, 1.2, 0.14, WOOD);
  b.box(3.3, F, -3.2, 0.9, 2.3, 3.2, WOOD, { solid: true });
  b.box(2.82, F + 0.2, -3.2, 0.03, 1.9, 0.03, 0x30343b);
  for (const [lx, lz, k] of [[-13, -7, 1], [-1, -7, 0.8]]) world.lights.push({ pos: b.toWorld(lx, F + 1.9, lz), color: 0xffdcae, intensity: 28 * k, range: 13, day: 0.6 });
  // the deck and the pool, facing north to the water
  b.box(-8, 0, -18, 25, 0.14, 7, 0xb48a5c, { solid: true });
  b.box(-8, 0, -28, 15, 0.18, 8, 0xdcd7cb);
  b.box(-8, 0.18, -28, 13, 0.02, 6, 0x35b6d4, { mat: 'water' });
  b.collider(-8, 0, -28, 13.6, 0.7, 6.6);
  lightPool(b, -8, 0.22, -28, 8, 0x6fe3ff, 0.55);
  for (let k = 0; k < 3; k++) { b.box(-15 + k * 2.2, 0.36, -17.6, 0.65, 0.07, 1.7, WHITE); b.box(-15 + k * 2.2, 0.44, -16.7, 0.65, 0.07, 0.6, WHITE, { rot: [0.7, 0, 0] }); }
  // the jetty: out over the shallows to where a boat can lie
  b.box(-30, -0.5, -72, 2.8, 0.8, 62, 0xa9825a, { solid: true });
  for (let z = -46; z >= -102; z -= 8) for (const s of [-1.3, 1.3]) b.cyl(-30 + s, -9, z, 0.16, 9.2, 0x5a3d26, { seg: 6 });
  for (const z of [-90, -98]) for (const s of [-1.5, 1.5]) b.cyl(-30 + s, 0.3, z, 0.1, 0.7, 0x5a3d26, { seg: 6 });
  lampPost(world, -28.4, 0.3, -100, 3.2, NEON.aqua);
  b.box(-30, 0, -40, 2.8, 0.02, 4, 0xa9825a, { mat: 'decal' });
  for (const [x, z, k, sc] of [[-38, 18, 'palm', 1.3], [-30, 4, 'palm', 1.15], [-36, -22, 'palm', 1.25], [8, -30, 'palm', 1.2], [14, -20, 'palm', 1.1], [-24, -32, 'palm', 1.2], [2, 18, 'palm', 1.15], [-22, 12, 'bush', 1], [-16, 6, 'bush', 0.9]]) tree(world, k, x, z, sc, 0);
  for (const [x, z] of [[12, 22], [-20, 20], [-22, -22], [6, -22]]) lampPost(world, x, 0, z, 3.4, 0xffd9a0);
  // the front door: a leaf on a hinge with its own collision box, which goes when the house is bought
  const door = new THREE.Group();
  door.position.copy(b.toWorld(-9.6, F, 0));
  door.rotation.y = b.yaw(0);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.15, 0.07), new THREE.MeshStandardMaterial({ color: coral, roughness: 0.5 }));
  leaf.position.set(0.6, 1.075, 0);
  leaf.castShadow = true;
  door.add(leaf);
  world.scene.add(door);
  P.villa = {
    door, shut: b.collider(-9, F, 0, 1.3, 2.2, 0.3), yaw: door.rotation.y,
    front: b.toWorld(-9, 0, 5), inside: b.toWorld(-9, F, -3),
    bed: b.toWorld(0.6, F + 0.56, -11.2), bedside: b.toWorld(-1.4, F, -10.6), bedYaw: b.yaw(Math.PI / 2), wardrobe: b.toWorld(2.2, F, -3.2),
    gate: b.toWorld(20.5, 0, 30),
    bays: [0, 1, 2, 3, 4, 5].map((k) => ({ pos: b.toWorld(30.6, 0, -11 + k * 4.2), yaw: b.yaw(-Math.PI / 2) })),
    bikeBays: [{ pos: b.toWorld(9.5, 0, 16), yaw: b.yaw(Math.PI / 2) }, { pos: b.toWorld(9.5, 0, 18.6), yaw: b.yaw(Math.PI / 2) }],
    moorings: [{ x: VILLA.x - 34, z: VILLA.z - 96, yaw: Math.PI }, { x: VILLA.x - 26, z: VILLA.z - 96, yaw: Math.PI }],
  };
  P.villaDoor = P.villa.front;
  b.pop();
}
