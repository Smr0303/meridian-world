import * as THREE from 'three';
import { Builder, wall } from '../core/builder.js';
import { CURB, SEA, ROAD, CITY, CITY2, LAND2, CAUSEWAY, MARINA, BLOCKS2, block2Rect } from './layout.js';
import { hdr, rng } from '../core/util.js';
import { blockBase, windowBox, windowAt, highrise, apartmentSlab, house, PAVING, PLAZA, LAWN } from './city.js';
import { CH } from './facades.js';
import { tree, sign, bench, lampPost, lightPool, planter, umbrellaTable } from './props.js';
import { staticCar, CAR_STYLES, CAR_COLORS } from '../entities/car.js';
import { casino, arcade, diner, motel, boutique, dealer, tuning, stadium, villa, VILLA } from './resort.js';

/**
 * Marisol: a resort city on its own shore west of Meridian. Hotels in ice-cream colours line
 * Coral Parade above the beach, a small downtown sits behind them, the marina lies to the south,
 * and the Halcyon Causeway carries Third Street across the channel. After dark it is all neon.
 */
const WHITE = 0xf6f2ea, CHAR = 0x30343b, ASPHALT = 0x3a3d43, DECK = 0x9a968f, WOOD = 0x9a7650, STEEL = 0xdfe2e6;
const NEON = { pink: 0xff4fa8, aqua: 0x3fe0ff, amber: 0xffb03a, violet: 0xa06bff, mint: 0x54ffb0, coral: 0xff6a4a, lemon: 0xffe45a };
const PASTEL = [0xffd6bc, 0xc4eedb, 0xcbdcff, 0xffeab4, 0xf6cfe2];
const css = (hex) => '#' + hex.toString(16).padStart(6, '0');
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** A tube of light: it shows only after dark. */
function glow(b, x, y, z, w, h, d, color, k = 2.6, o = {}) {
  b.box(x, y, z, w, h, d, hdr(color, k), { ...o, mat: 'night' });
}

/** Note a bright light for the sea to reflect after dark (see neon.js). */
function shine(world, pos, color, k = 1.4, sharp = 200) {
  (world.glows ||= []).push({ pos, color, k, sharp });
}

/** Neon up the four corners of a tower, from the lobby roof to `h1`, and round the lobby roof. */
function edges(world, x, z, w, d, h1, color) {
  const b = world.b, y0 = CURB + 5.1;
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) glow(b, x + sx * (w / 2 + 0.06), y0, z + sz * (d / 2 + 0.06), 0.16, h1 - y0, 0.16, color, 2.4);
  for (const [gx, gz, gw, gd] of [[0, d / 2 + 2.15, w + 4.3, 0.08], [0, -d / 2 - 2.15, w + 4.3, 0.08], [w / 2 + 2.15, 0, 0.08, d + 4.3], [-w / 2 - 2.15, 0, 0.08, d + 4.3]]) glow(b, x + gx, CURB + 5.0, z + gz, gw, 0.12, gd, color, 2.6);
}

/** Neon round the edge of a flat roof at height y. */
function roofline(world, x, z, w, d, y, color) {
  for (const [gx, gz, gw, gd] of [[0, d / 2 + 0.24, w + 0.5, 0.08], [0, -d / 2 - 0.24, w + 0.5, 0.08], [w / 2 + 0.24, 0, 0.08, d + 0.5], [-w / 2 - 0.24, 0, 0.08, d + 0.5]]) glow(world.b, x + gx, y, z + gz, gw, 0.14, gd, color, 2.4);
}

/** A lit arch across Coral Parade at z, its name on both faces. */
function arch(world, z, name, neon, edge) {
  const b = world.b, xa = CITY2.x0 + 10.8, xb = CITY2.x0 + 25.2, cx = (xa + xb) / 2, w = xb - xa, H = 8.2;
  for (const x of [xa, xb]) {
    b.cyl(x, CURB, z, 0.24, H, CHAR, { seg: 10, solid: true });
    glow(b, x, CURB + 0.3, z + 0.26, 0.07, H - 0.6, 0.04, NEON[edge], 2.6);
    glow(b, x, CURB + 0.3, z - 0.26, 0.07, H - 0.6, 0.04, NEON[edge], 2.6);
  }
  b.box(cx, CURB + H - 1.6, z, w + 0.6, 1.6, 0.36, 0x15171b);
  for (const s of [1, -1]) {
    sign(world, name, cx, CURB + H - 0.8, z + s * 0.2, w - 1.2, 1.1, s > 0 ? 0 : Math.PI, { fg: css(NEON[neon]), glow: 3.6, weight: 700, track: 0.22 });
    glow(b, cx, CURB + H - 0.06, z + s * 0.2, w + 0.6, 0.08, 0.04, NEON[edge], 2.8);
    glow(b, cx, CURB + H - 1.62, z + s * 0.2, w + 0.6, 0.08, 0.04, NEON[edge], 2.8);
  }
  shine(world, V(cx, CURB + H - 0.8, z), NEON[neon], 1.6);
}

/** A sign standing out from a wall, letters running down it, readable from both ways along the street. Local frame; y0 is its foot. */
function blade(world, x, y0, z, text, neon) {
  const b = world.b, h = text.length * 0.72 + 0.8, y = y0 + 0.15 + h / 2;
  b.box(x, y0, z, 0.16, h + 0.3, 1.3, 0x15171b);
  for (const s of [1, -1]) {
    const m = sign(world, text, x + s * 0.1, y, z, h, 0.95, s > 0 ? Math.PI / 2 : -Math.PI / 2, { fg: css(NEON[neon]), glow: 3.6, weight: 800, track: 0.2 });
    m.rotation.z = -Math.PI / 2;
  }
  glow(b, x, y0, z + 0.66, 0.2, h + 0.3, 0.04, NEON[neon], 2.2);
  glow(b, x, y0, z - 0.66, 0.2, h + 0.3, 0.04, NEON[neon], 2.2);
  shine(world, b.toWorld(x, y, z), NEON[neon], 1.2);
}

/** A swimming pool set into paving, lit from below at night. */
function pool(world, x, y, z, w, d) {
  const b = world.b;
  b.box(x, y, z, w + 2, 0.18, d + 2, 0xdcd7cb);
  b.box(x, y + 0.18, z, w, 0.02, d, 0x35b6d4, { mat: 'water' });
  b.collider(x, y, z, w + 2, 0.6, d + 2);
  lightPool(b, x, y + 0.22, z, Math.max(w, d) * 0.6, 0x6fe3ff, 0.55);
}

function lounger(b, x, y, z, ry = 0) {
  b.box(x, y + 0.22, z, 0.65, 0.07, 1.7, WHITE, { ry });
  b.box(x - Math.sin(ry) * 0.95, y + 0.3, z - Math.cos(ry) * 0.95, 0.65, 0.07, 0.6, WHITE, { rot: [-0.7, ry, 0] });
}

/** A parasol with a lounger either side. */
function parasol(b, x, y, z, color) {
  b.cyl(x, y, z, 0.04, 2.2, 0xdddddd, { seg: 5 });
  b.cyl(x, y + 2.0, z, 1.7, 0.5, color, { top: 0.05, seg: 8 });
  for (const s of [-1, 1]) lounger(b, x + s * 1.1, y, z + 0.3);
}

// ------------------------------------------------------------ the Halcyon Causeway
function causeway(world) {
  const b = world.b, P = world.places, z = CAUSEWAY.z, x0 = CAUSEWAY.x0, x1 = CAUSEWAY.x1;
  const len = x1 - x0, cx = (x0 + x1) / 2, hw = CAUSEWAY.w / 2, walk = ROAD / 2 + 1.2;
  // on land at either end the road is laid straight on the ground
  for (const [a, c] of [[CITY2.x1, x0], [x1, CITY.x0]]) {
    b.box((a + c) / 2, -0.3, z, c - a, 0.33, ROAD, ASPHALT, { solid: true });
    for (const s of [-1, 1]) b.box((a + c) / 2, -0.3, z + s * walk, c - a, 0.3 + CURB, 2.4, PAVING, { solid: true });
  }
  // the deck: a slab on piers, a walkway and a parapet each side
  b.box(cx, -1.4, z, len, 1.4, CAUSEWAY.w, DECK, { solid: true });
  b.box(cx, 0, z, len, 0.03, ROAD, ASPHALT, { solid: true });
  for (const s of [-1, 1]) {
    b.box(cx, 0, z + s * walk, len, CURB, 2.4, PAVING, { solid: true });
    b.box(cx, CURB, z + s * (hw - 0.15), len, 0.9, 0.3, 0xe9e4d8, { solid: true });
    b.box(cx, CURB + 0.9, z + s * (hw - 0.15), len, 0.08, 0.42, STEEL, { mat: 'metal' });
    glow(b, cx, 0.62, z + s * (hw + 0.03), len, 0.16, 0.04, NEON.aqua, 2.2); // seen from the water and both shores
    glow(b, cx, CURB + 0.2, z + s * (hw - 0.32), len, 0.07, 0.03, NEON.pink, 1.6); // seen from the road
    for (let x = x0 + 20; x < x1; x += 44) shine(world, V(x, 0.62, z + s * (hw + 0.1)), NEON.aqua, 1.1, 320);
  }
  for (let x = x0 + 13; x < x1; x += 26) b.box(x, -10, z, 2.2, 8.6, 13, 0xb5b1a8);
  // two pairs of towers with stays, picked out in light
  for (const px of [cx - 65, cx + 65]) {
    for (const s of [-1, 1]) {
      const pz = z + s * (hw + 1.3);
      b.box(px, -10, pz, 2.0, 46, 2.0, 0xe9e4d8, { solid: true });
      glow(b, px - 1.03, 1, pz, 0.05, 34, 0.5, NEON.aqua, 2.4);
      glow(b, px + 1.03, 1, pz, 0.05, 34, 0.5, NEON.aqua, 2.4);
      b.ball(px, 36.6, pz, 0.45, hdr(0xff3524, 4), { mat: 'night', detail: 0 });
      shine(world, V(px, 20, pz), NEON.aqua, 1.2, 160);
      for (const dir of [-1, 1]) {
        for (let k = 1; k <= 4; k++) {
          const xb = px + dir * k * 15, ya = 34.5 - k * 1.2, yb = 1.1, L = Math.hypot(xb - px, yb - ya);
          b.box((px + xb) / 2, (ya + yb) / 2 - 0.06, z + s * (hw + 0.5), L, 0.12, 0.12, STEEL, { rot: [0, 0, Math.atan2(yb - ya, xb - px)], mat: 'metal' });
        }
      }
    }
    b.box(px, 31, z, 2.0, 2.4, CAUSEWAY.w + 4.6, 0xe9e4d8);
    b.box(px, 14, z, 1.6, 1.4, CAUSEWAY.w + 4.6, 0xe9e4d8);
    glow(b, px, 31.9, z, 2.1, 0.18, CAUSEWAY.w + 4.6, NEON.pink, 2.2);
  }
  // westbound traffic keeps to the north lane, eastbound to the south
  P.bridgeA = V(x1 + 4, 0.03, z - 3);
  P.bridgeB = V(x0 - 4, 0.03, z + 3);
}

// ------------------------------------------------------------ buildings
/**
 * A resort hotel. Local frame: the entrance faces +z.
 * o: { name, w (frontage), d, floors, tint (wall wash), trim, neon (a NEON key), serif }
 */
function hotel(world, x, z, quarter, o) {
  const b = world.b, { w, d, floors, tint, trim } = o, nc = NEON[o.neon];
  const podium = 4.6, H = floors * CH, top = podium + H;
  b.push(x, CURB, z, quarter);
  // a glazed ground floor under a deep white eyebrow
  b.box(0, 0, 0, w + 1.6, podium - 0.4, d + 1.6, 0x18212b, { mat: 'darkglass' });
  b.box(0, 0.5, d / 2 + 0.83, w, 3.2, 0.02, hdr(0xffcf8f, 0.55), { mat: 'night' });
  b.box(0, podium - 0.4, 0.9, w + 4.4, 0.4, d + 4.4, WHITE);
  glow(b, 0, podium - 0.33, d / 2 + 3.13, w + 4.4, 0.14, 0.05, nc);
  // the tower, with three fins up the front and a stepped crown
  windowBox(world, 0, podium, 0, w, H, d, 'white', tint, false);
  b.collider(0, 0, 0, w + 1.6, top + 1, d + 1.6);
  for (const fx of [-w * 0.3, 0, w * 0.3]) {
    const fh = H + (fx === 0 ? 4.4 : 1.8);
    b.box(fx, podium, d / 2 + 0.36, 0.9, fh, 0.72, trim);
    glow(b, fx, podium + 0.4, d / 2 + 0.74, 0.12, fh - 0.8, 0.04, nc, 2.8);
  }
  for (let f = 1; f < floors; f++) b.box(0, podium + f * CH - 0.12, d / 2 + 0.5, w - 1.2, 0.12, 1.0, WHITE);
  b.box(0, top + 0.45, 0, w * 0.5, 2.2, d * 0.6, 0xe9e4d8);
  for (const [gx, gz, gw, gd] of [[0, d / 2 + 0.24, w + 0.5, 0.04], [0, -d / 2 - 0.24, w + 0.5, 0.04], [w / 2 + 0.24, 0, 0.04, d + 0.5], [-w / 2 - 0.24, 0, 0.04, d + 0.5]]) {
    glow(b, gx, top - 0.3, gz, gw, 0.4, gd, nc, 1.7);
  }
  // the name in lights on the roof
  const sw = Math.min(w * 0.9, o.name.length * 2.2 + 2);
  b.box(0, top + 0.45, d / 2 - 0.5, sw, 0.16, 0.16, CHAR);
  for (const sx of [-sw / 2 + 0.3, 0, sw / 2 - 0.3]) b.box(sx, top + 0.45, d / 2 - 0.5, 0.14, 3.4, 0.14, CHAR);
  sign(world, o.name, 0, top + 2.5, d / 2 - 0.38, sw, 2.8, 0, { fg: css(nc), glow: 3.6, track: 0.16, weight: 700, serif: o.serif });
  shine(world, b.toWorld(0, top + 2.5, d / 2), nc, 2.2, 160);
  if (o.blade) blade(world, w / 2 - 1.2, podium + 0.3, d / 2 + 0.75, o.blade[0], o.blade[1]);
  // a canopy over the door, and warm light under it (the Aurelia has its own pavilion instead)
  if (!o.back) {
    b.box(0, 3.25, d / 2 + 3.9, 8, 0.2, 4.6, trim);
    for (const sx of [-3.6, 3.6]) b.cyl(sx, 0, d / 2 + 5.8, 0.09, 3.25, STEEL, { seg: 8, mat: 'metal', solid: true });
    glow(b, 0, 3.2, d / 2 + 6.18, 8, 0.1, 0.04, nc, 3);
    lightPool(b, 0, 0.03, d / 2 + 4.4, 7, nc, 0.4);
  }
  b.pop();
}

/** A shopfront with a deep eyebrow and its name in neon. Local frame: the window faces +z. */
function store(world, x, z, quarter, w, d, h, wallC, name, neon) {
  const b = world.b, nc = NEON[neon];
  b.push(x, CURB, z, quarter);
  b.box(0, 0, 0, w, h, d, wallC, { solid: true });
  b.box(0, h, 0, w + 0.5, 0.5, d + 0.5, WHITE);
  b.box(0, h - 1.75, d / 2 + 0.3, w + 0.5, 0.22, 1.0, WHITE);
  b.box(-1, 0.35, d / 2 + 0.02, w - 4, 2.3, 0.06, 0x16202b, { mat: 'darkglass' });
  b.box(-1, 0.35, d / 2 + 0.07, w - 4, 2.3, 0.01, hdr(0xffd9a8, 0.8), { mat: 'night' });
  b.box(w / 2 - 1.4, 0, d / 2 + 0.02, 1.1, 2.3, 0.07, CHAR);
  const sw = Math.min(w - 1.5, name.length * 0.62 + 1.6);
  b.box(0, h - 1.38, d / 2 + 0.03, sw + 0.5, 1.2, 0.05, 0x1b1d21);
  sign(world, name, 0, h - 0.78, d / 2 + 0.08, sw, 0.9, 0, { fg: css(nc), glow: 3.2, track: 0.14, weight: 700 });
  glow(b, 0, h - 1.7, d / 2 + 0.82, w + 0.5, 0.1, 0.04, nc);
  glow(b, 0, h + 0.4, d / 2 + 0.27, w + 0.5, 0.1, 0.04, nc, 1.8);
  lightPool(b, 0, 0.03, d / 2 + 2.4, 5, nc, 0.35);
  b.pop();
}

/** A name on a pole by the roadside, readable from both directions along `yaw`. */
function pylonSign(world, x, z, yaw, name, neon, h = 9) {
  const b = world.b, nc = NEON[neon], w = name.length * 0.6 + 1.6;
  b.cyl(x, CURB, z, 0.16, h, CHAR, { seg: 8, solid: true });
  b.box(x, CURB + h - 2.3, z, Math.abs(Math.cos(yaw)) * w + 0.3, 2.0, Math.abs(Math.sin(yaw)) * w + 0.3, 0x15171b);
  for (const s of [1, -1]) sign(world, name, x + Math.sin(yaw) * 0.17 * s, CURB + h - 1.3, z + Math.cos(yaw) * 0.17 * s, w, 1.3, yaw + (s > 0 ? 0 : Math.PI), { fg: css(nc), glow: 3.4, weight: 700, track: 0.12 });
  b.ball(x, CURB + h + 0.1, z, 0.5, hdr(nc, 0.9), { mat: 'night', detail: 1 });
}

/** The Aurelia's lobby: a pavilion in front of the tower that you can walk into. Front faces +z. */
function hotelLobby(world, x, z, quarter) {
  const b = world.b, P = world.places, H = 4.8, wallC = 0xffdbe6, gold = 0xd9b45a;
  b.push(x, CURB, z, quarter);
  b.box(0, 0.02, 0, 16, 0.02, 13, 0xefe9df, { mat: 'mark' });
  for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) b.box(-7 + i * 2, 0.035, -5 + j * 2, 2, 0.006, 2, 0xcfc6b8, { mat: 'mark' });
  wall(b, 'x', 6.5, -8, 8, 0, H, 0.3, wallC, [{ a: -7.2, b: -1.8, y0: 0.4, y1: 3.6, glass: true }, { a: -1.3, b: 1.3, y1: 2.8 }, { a: 1.8, b: 7.2, y0: 0.4, y1: 3.6, glass: true }]);
  wall(b, 'x', -6.5, -8, 8, 0, H, 0.3, wallC);
  wall(b, 'z', -8, -6.5, 6.5, 0, H, 0.3, wallC, [{ a: -4, b: 4, y0: 0.9, y1: 3.4, glass: true }]);
  wall(b, 'z', 8, -6.5, 6.5, 0, H, 0.3, wallC, [{ a: -4, b: 4, y0: 0.9, y1: 3.4, glass: true }]);
  b.box(0, H, 0, 17.4, 0.45, 14.4, WHITE, { solid: true });
  b.box(0, 3.1, 8.3, 6.4, 0.2, 3.4, WHITE);
  for (const sx of [-2.9, 2.9]) b.cyl(sx, 0, 9.7, 0.08, 3.1, gold, { seg: 8, mat: 'metal', solid: true });
  glow(b, 0, H + 0.12, 7.25, 17.4, 0.14, 0.05, NEON.pink);
  glow(b, 0, 3.08, 10.02, 6.4, 0.08, 0.04, NEON.pink, 3);
  b.box(0, H + 0.45, 6.6, 11, 0.14, 0.14, CHAR);
  sign(world, 'HOTEL AURELIA', 0, H + 1.25, 6.7, 10.4, 1.2, 0, { fg: css(NEON.pink), glow: 3.4, serif: true, track: 0.22 });
  // the desk, with the key rack behind it
  b.box(4.4, 0, -3.2, 5.8, 1.1, 0.9, 0x5a3d26, { solid: true });
  b.box(4.4, 1.1, -3.2, 6.0, 0.06, 1.1, 0xefe9df);
  b.box(4.4, 1.3, -6.28, 5.8, 2.1, 0.08, 0x2b2f35);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) b.box(2.0 + i * 0.6, 1.6 + j * 0.55, -6.22, 0.12, 0.22, 0.04, gold, { mat: 'metal' });
  b.box(2.2, 1.16, -3.0, 0.26, 0.2, 0.26, gold, { mat: 'metal' });
  world.standers.push({ pos: b.toWorld(4.4, 0, -4.5), yaw: b.yaw(0), female: true });
  world.spots.push({
    pos: b.toWorld(4.4, 0, -1.9), r: 1.9, label: 'Take a room for the night · $120',
    act: (game) => {
      const L = game.life, sky = game.sky;
      if (L.money < 120) return game.hud.toast(`A room is $120. You are $${120 - L.money} short.`);
      return L.scene('A night at the Aurelia', 'Room 412 · facing the sea', sky.hours < 7 ? 7 - sky.hours : 31 - sky.hours, () => {
        L.money -= 120;
        L.energy = L.health = 100;
        L.add('mood', 14);
        L.add('food', -20);
        game.audio.chime();
      });
    },
  });
  // somewhere to sit, the lifts, and a ring of lamps overhead
  for (const [sx, sz, sw, sd] of [[-4.6, -2.2, 4.2, 1.1], [-6.6, 0.8, 1.1, 4.2]]) {
    b.box(sx, 0, sz, sw, 0.42, sd, 0x2f6b6a, { solid: true });
    b.box(sx + (sd > sw ? -0.45 : 0), 0.42, sz + (sd > sw ? 0 : -0.45), sd > sw ? 0.22 : sw, 0.5, sd > sw ? sd : 0.22, 0x2a5f5e);
  }
  b.box(-4.3, 0, 0.8, 1.6, 0.36, 1.0, 0x5a3d26, { solid: true });
  b.box(-4.6, 0.012, 0, 6.4, 0.012, 6.2, 0x8a2f4a, { mat: 'mark' });
  for (const lx of [-4.4, -2.0]) {
    b.box(lx, 0, -6.3, 1.6, 2.5, 0.1, 0xc9ced6, { mat: 'metal' });
    b.box(lx, 0, -6.24, 0.03, 2.5, 0.03, 0x6f747b);
    b.box(lx, 2.62, -6.26, 0.5, 0.14, 0.03, hdr(NEON.amber, 1.4), { mat: 'glow' });
  }
  for (const [px, pz] of [[7, 5.4], [-7, 5.4], [7.1, -5.6]]) planter(world, px, 0, pz, 0.9, 0xff8fb0);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * 6.283;
    b.ball(Math.cos(a) * 1.5, H - 1.1, 0.5 + Math.sin(a) * 1.5, 0.13, hdr(0xffe2b0, 3), { mat: 'glow', detail: 1 });
  }
  b.cyl(0, H - 1.0, 0.5, 0.03, 1.0, CHAR, { seg: 6 });
  world.lights.push({ pos: b.toWorld(0, 3.4, 0), color: 0xffe2c0, intensity: 40, range: 17, day: 0.6 });
  lightPool(b, 0, 0.03, 9, 6, NEON.pink, 0.45);
  P.hotelDoor = b.toWorld(0, 0, 10.5);
  P.hotelDesk = b.toWorld(4.4, 0, -1.9);
  b.pop();
}

/** Salt & Lime: a bar on the sand, open to the sea on three sides. The entrance faces +z. */
function beachBar(world, x, z, quarter) {
  const b = world.b, P = world.places, F = 0.32, H = 3.0;
  b.push(x, 0, z, quarter);
  b.box(0, 0, 0, 13.4, F, 10.4, 0xb48a5c, { solid: true });
  b.box(0, 0, 5.8, 5, F * 0.5, 1.2, 0xa9825a, { solid: true });
  const W = (axis, fixed, from, to, ops) => wall(b, axis, fixed, from, to, F, H, 0.16, WHITE, ops);
  W('x', 5, -6.5, 6.5, [{ a: -6.1, b: -3.2, y0: 1.05, y1: 2.5 }, { a: -2.4, b: 2.4, y1: 2.6 }, { a: 3.2, b: 6.1, y0: 1.05, y1: 2.5 }]);
  W('x', -5, -6.5, 6.5, [{ a: -6.1, b: 6.1, y0: 1.05, y1: 2.5 }]);
  W('z', -6.5, -5, 5, [{ a: -4.5, b: 4.5, y0: 1.05, y1: 2.5 }]);
  W('z', 6.5, -5, 5, [{ a: -4.5, b: 4.5, y0: 1.05, y1: 2.5 }]);
  b.cyl(0, F + H, 0, 9.4, 2.4, 0xc9a85a, { top: 1.2, seg: 8 });
  b.cyl(0, F + H - 0.1, 0, 9.5, 0.14, 0x8a6b45, { seg: 8 });
  // the bar along the seaward side
  b.box(0, F, -2.5, 8, 1.08, 0.8, 0x5a3d26, { solid: true });
  b.box(0, F + 1.08, -2.5, 8.3, 0.06, 1.0, 0xc9a273);
  glow(b, 0, F + 0.12, -2.08, 7.8, 0.06, 0.04, NEON.pink, 3);
  b.box(0, F + 1.0, -4.5, 6, 0.05, 0.4, 0x5a3d26);
  for (let k = 0; k < 11; k++) b.cyl(-2.7 + k * 0.54, F + 1.05, -4.5, 0.055, 0.32, [0x2f6b4f, 0xb3261e, 0xe8b130, 0x2a8fb8, 0xf4f1ea][k % 5], { seg: 6, mat: 'gloss' });
  for (const sx of [-3, -1.5, 0, 1.5, 3]) {
    b.cyl(sx, F, -1.5, 0.05, 0.72, STEEL, { seg: 6, mat: 'metal' });
    b.cyl(sx, F + 0.72, -1.5, 0.2, 0.07, 0x2a8fb8, { seg: 10 });
  }
  for (const [tx, tz] of [[-4.2, 2.4], [4.2, 2.4]]) {
    b.cyl(tx, F, tz, 0.06, 0.72, CHAR, { seg: 6 });
    b.cyl(tx, F + 0.72, tz, 0.5, 0.05, 0xe9e2d2, { seg: 12 });
    b.collider(tx, F, tz, 0.9, 0.75, 0.9);
  }
  world.standers.push({ pos: b.toWorld(0, F, -3.5), yaw: b.yaw(0) });
  world.spots.push({ pos: b.toWorld(0, F, -1.2), r: 2, label: 'Order a cold drink · $5', act: (game) => game.life.drink() });
  sign(world, 'SALT & LIME', 0, F + H + 0.55, 5.3, 7.6, 1.0, 0, { fg: css(NEON.mint), glow: 3.4, track: 0.2, weight: 700 });
  shine(world, b.toWorld(0, F + H + 0.55, 5.3), NEON.mint, 1.6);
  for (let k = 0; k < 13; k++) b.ball(-6 + k, F + H - 0.25, 5.2, 0.08, hdr([0xffd9a0, 0xff8a6a, 0x8fe0ff][k % 3], 3), { mat: 'night', detail: 0 });
  lightPool(b, 0, 0.04, 8, 7, NEON.mint, 0.4);
  world.lights.push({ pos: b.toWorld(0, F + 2.4, 0), color: 0xffc27a, intensity: 30, range: 14, day: 0.2 });
  umbrellaTable(world, -9.5, 0, 3, 0x2a8fb8);
  umbrellaTable(world, 9.5, 0, 3, 0xff6a8a);
  umbrellaTable(world, 9.5, 0, -3.5, WHITE);
  P.beachBarDoor = b.toWorld(0, 0, 8.5);
  P.beachBarCounter = b.toWorld(0, F, -1.2);
  b.pop();
}

// ------------------------------------------------------------ blocks
const STRIP = [
  [{ name: 'THE PALMERA', floors: 9, tint: 0xbff0dc, trim: 0x5fc9a6, neon: 'mint', w: 42, d: 22, blade: ['COCKTAILS', 'aqua'] }, { casino: true, neon: 'lemon' }],
  [{ name: 'AURELIA', floors: 12, tint: 0xffc4d6, trim: 0xee6f9c, neon: 'pink', w: 40, d: 22, back: 14, serif: true, blade: ['DANCING', 'violet'] }, { name: 'LAGUNA', floors: 7, tint: 0xbfdcff, trim: 0x5fa4ee, neon: 'aqua', w: 42, d: 22, blade: ['POOL BAR', 'pink'] }],
  [{ name: 'THE HELIOS', floors: 10, tint: 0xffe9a4, trim: 0xf0bc2e, neon: 'amber', w: 42, d: 22, blade: ['OPEN LATE', 'pink'] }, null],
];

/** A block on Coral Parade: hotels face the sea, their pools and cars are behind. */
function stripBlock(world, R, j, r) {
  const b = world.b, { cx, cz } = blockBase(world, R, PLAZA, false);
  // palms all round, but none standing in a hotel's doorway
  for (const z of [cz - 52, cz - 9, cz + 9, cz + 52]) tree(world, 'palm', R.x0 + 1.6, z, 1.15, CURB);
  for (let t = 30; t < 100; t += 29.5) {
    tree(world, 'palm', R.x0 + t, R.z0 + 1.6, 1.05, CURB);
    tree(world, 'palm', R.x0 + t, R.z1 - 1.6, 1.05, CURB);
    tree(world, 'palm', R.x1 - 1.6, R.z0 + t, 1.05, CURB);
  }
  STRIP[j].forEach((h, k) => {
    const z = cz + (k ? 30 : -30);
    if (!h) return;
    if (h.casino) {
      casino(world, R.x0 + 26, z, 3);
      b.box(R.x0 + 62, CURB, z, 30, 0.03, 40, 0x4a4d53, { mat: 'decal' });
      for (let i = 0; i < 6; i++) if (r.chance(0.7)) staticCar(world, R.x0 + 52 + (i % 3) * 9, CURB + 0.03, z + (i < 3 ? -11 : 11), i < 3 ? 0 : 2, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
      return;
    }
    const hx = R.x0 + 12 + (h.back || 0) + h.d / 2;
    hotel(world, hx, z, 3, h);
    pool(world, hx + h.d / 2 + 22, CURB, z, 18, 9);
    for (let i = 0; i < 4; i++) lounger(b, hx + h.d / 2 + 15 + i * 4.6, CURB, z - 8, 0);
    for (const [dx, dz] of [[9, -9], [35, -9], [9, 9], [35, 9]]) tree(world, 'palm', hx + h.d / 2 + dx, z + dz, r.range(1, 1.3), CURB);
    for (const dz of [-14, 14]) lightPool(b, R.x0 + 6, CURB + 0.03, z + dz, 4, NEON[h.neon], 0.3);
    world.lights.push({ pos: V(R.x0 + 3, CURB + 4, z), color: NEON[h.neon], intensity: 30, range: 18, day: 0 });
  });
  if (j === 1) {
    // the Aurelia is entered through its own pavilion on the parade
    hotelLobby(world, R.x0 + 10.5, cz - 30, 3);
    b.box(R.x0 + 21.5, CURB, cz - 30, 9, 3.4, 6, 0x18212b, { mat: 'darkglass', solid: true });
  }
  if (j === 2) {
    diner(world, R.x0 + 16, cz + 22, 3);
    motel(world, R.x0 + 62, cz + 40, 2);
    pylonSign(world, R.x0 + 5, cz + 44, Math.PI / 2, 'PELICAN MOTEL', 'aqua');
    b.box(R.x0 + 62, CURB, cz + 22, 34, 0.03, 14, 0x4a4d53, { mat: 'decal' });
    for (let k = 0; k < 6; k++) if (r.chance(0.6)) staticCar(world, R.x0 + 48 + k * 5.6, CURB + 0.03, cz + 24, 0, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
  }
  // cars along the back of the block
  b.box(R.x1 - 12, CURB, cz, 12, 0.03, 80, 0x4a4d53, { mat: 'decal' });
  for (let k = 0; k < 11; k++) {
    if (r.chance(0.6)) staticCar(world, R.x1 - 12, CURB + 0.03, cz - 34 + k * 6.6, 1, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
    b.box(R.x1 - 12, CURB + 0.02, cz - 37.3 + k * 6.6, 5, 0.012, 0.14, 0xe9e5d6, { mat: 'mark' });
  }
}

function aptsBlock(world, R, r) {
  const { cx, cz } = blockBase(world, R, LAWN, 'palm');
  const floors = r.int(5, 8);
  apartmentSlab(world, cx, R.z0 + 20, 72, 15, floors, 'white', r.pick(PASTEL));
  roofline(world, cx, R.z0 + 20, 72, 15, CURB + floors * CH + 0.3, cx < -1100 ? NEON.violet : NEON.aqua);
  apartmentSlab(world, cx, R.z1 - 20, 72, 15, r.int(4, 7), 'white', r.pick(PASTEL));
  apartmentSlab(world, R.x1 - 20, cz, 15, 36, r.int(6, 9), 'white', r.pick(PASTEL));
  pool(world, cx - 6, CURB, cz, 20, 9);
  for (let i = 0; i < 4; i++) lounger(world.b, cx - 14 + i * 4.6, CURB, cz - 8, 0);
  for (const [dx, dz] of [[-20, -10], [10, -10], [-20, 10], [10, 10]]) tree(world, 'palm', cx + dx, cz + dz, r.range(1, 1.3), CURB);
  bench(world, cx + 8, CURB, cz + 8, Math.PI, 0x8a5a36, true);
  world.b.box(R.x0 + 14, CURB, cz, 12, 0.03, 44, 0x4a4d53, { mat: 'decal' });
  for (let k = 0; k < 6; k++) if (r.chance(0.7)) staticCar(world, R.x0 + 14, CURB + 0.03, cz - 17 + k * 6.6, 1, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
}

function resBlock(world, R, r) {
  blockBase(world, R, LAWN, 'palm');
  for (let k = 0; k < 3; k++) {
    const x = R.x0 + 4 + (k + 0.5) * ((R.x1 - R.x0 - 8) / 3);
    house(world, x, R.z0 + 20, 2, r);
    house(world, x, R.z1 - 20, 0, r);
  }
}

/** Plaza del Sol: the town square, a round basin ringed with light under two towers. */
function plazaBlock(world, R, r) {
  const b = world.b, P = world.places, { cx, cz } = blockBase(world, R, PLAZA, 'palm');
  highrise(world, cx - 29, R.z0 + 30, 27, 27, 50.4, r, 'teal');
  highrise(world, cx + 29, R.z0 + 30, 30, 27, 64.8, r, 'curtain');
  edges(world, cx - 29, R.z0 + 30, 27, 27, CURB + 23, NEON.pink);
  edges(world, cx + 29, R.z0 + 30, 30, 27, CURB + 24, NEON.aqua);
  const fz = cz + 24;
  b.cyl(cx, CURB, fz, 7.2, 0.55, 0xd9d2c2, { seg: 28 });
  b.cyl(cx, CURB + 0.5, fz, 6.7, 0.06, 0x35b6d4, { seg: 28, mat: 'water' });
  b.collider(cx, CURB, fz, 12.6, 0.7, 12.6);
  b.cyl(cx, CURB + 0.5, fz, 0.7, 7.5, WHITE, { seg: 8, top: 0.3 });
  glow(b, cx, CURB + 1, fz + 0.52, 0.1, 6.4, 0.04, NEON.pink, 3);
  glow(b, cx, CURB + 1, fz - 0.52, 0.1, 6.4, 0.04, NEON.aqua, 3);
  b.ball(cx, CURB + 8.4, fz, 0.6, hdr(NEON.lemon, 2.6), { mat: 'night', detail: 1 });
  b.ball(cx, CURB + 8.4, fz, 0.55, 0xf2c84a, { detail: 1 });
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * 6.283;
    b.box(cx + Math.cos(a) * 7.35, CURB + 0.3, fz + Math.sin(a) * 7.35, 1.45, 0.1, 0.05, hdr(k % 2 ? NEON.aqua : NEON.pink, 2.6), { mat: 'night', ry: -a + Math.PI / 2 });
  }
  lightPool(b, cx, CURB + 0.6, fz, 9, 0x6fe3ff, 0.5);
  for (const [dx, dz, ry, taken] of [[-11, 0, Math.PI / 2, true], [11, 0, -Math.PI / 2, false], [0, 11.5, Math.PI, true], [-8, -8.6, 0.8, false], [8, -8.6, -0.8, true]]) bench(world, cx + dx, CURB, fz + dz, ry, 0x8a5a36, taken);
  for (const [dx, dz] of [[-17, -8], [17, -8], [-17, 12], [17, 12]]) {
    lampPost(world, cx + dx, CURB, fz + dz, 4.6, dx < 0 ? NEON.pink : NEON.aqua);
    tree(world, 'palm', cx + dx * 1.5, fz + dz * 0.7, 1.25, CURB);
  }
  // two kiosks with tables
  for (const [kx, name, c] of [[cx - 36, 'HELADOS', 'pink'], [cx + 36, 'CAFÉ SOL Y MAR', 'amber']]) {
    b.box(kx, CURB, fz + 10, 5, 2.7, 3.2, kx < cx ? 0xffdbe6 : 0xfff3c8, { solid: true });
    b.box(kx, CURB + 2.7, fz + 9.6, 5.8, 0.14, 4.6, WHITE);
    b.box(kx, CURB + 1.1, fz + 8.38, 3.4, 1.1, 0.03, hdr(0xffe3b8, 1.0), { mat: 'glow' });
    sign(world, name, kx, CURB + 3.25, fz + 8.3, 4.6, 0.6, Math.PI, { fg: css(NEON[c]), bg: '#1b1d21', glow: 3, weight: 700, track: 0.16 });
    world.standers.push({ pos: V(kx, CURB, fz + 7.4), yaw: 0 });
    umbrellaTable(world, kx - 3, CURB, fz + 2.5, kx < cx ? 0xff8fb0 : 0xf2c84a);
    umbrellaTable(world, kx + 3, CURB, fz + 1, WHITE);
  }
  const ring = [];
  for (let k = 0; k < 12; k++) ring.push({ x: cx + Math.cos(k * 0.5236) * 13.5, z: fz + Math.sin(k * 0.5236) * 13.5 });
  world.walkLoops.push({ y: CURB, pts: ring });
  world.lights.push({ pos: V(cx, CURB + 5, fz), color: 0xbfe9ff, intensity: 34, range: 22, day: 0 });
  P.city2Center = V(cx, CURB, fz + 15);
}

function downBlock(world, R, r) {
  const { cx, cz } = blockBase(world, R, PLAZA, 'palm');
  highrise(world, cx + 28, cz - 28, 30, 30, 86.4, r, 'curtain');
  highrise(world, cx + 28, cz + 28, 27, 33, 57.6, r, 'bronze');
  highrise(world, cx - 28, cz - 28, 33, 27, 43.2, r, 'ribbon');
  edges(world, cx + 28, cz - 28, 30, 30, CURB + 40, NEON.violet);
  edges(world, cx - 28, cz - 28, 33, 27, CURB + 20, NEON.pink);
  arcade(world, cx - 34, cz + 26, 3);
}

/** The marina village: chandlers and a fish restaurant facing the quay, flats behind. */
function villageBlock(world, R, r) {
  const b = world.b, { cx, cz } = blockBase(world, R, PLAZA, 'palm');
  [['ROPE & ANCHOR', 0xd9ecff, 'aqua'], ['THE HULL · SEAFOOD', 0xffe2cc, 'coral'], ['TIDEWATER BAIT', 0xd8f5e8, 'mint']].forEach(([name, wallC, nc], k) => {
    store(world, R.x0 + 20 + k * 27, R.z1 - 12, 0, 24, 12, k % 2 ? 5.4 : 7.2, wallC, name, nc);
  });
  // the harbour master keeps a lamp lit for boats coming in
  const tx = R.x1 - 13, tz = R.z1 - 13;
  b.cyl(tx, CURB, tz, 3, 13, WHITE, { seg: 12, top: 2.4 });
  b.collider(tx, CURB, tz, 5.4, 13, 5.4);
  b.cyl(tx, CURB + 13, tz, 3.2, 0.3, 0x23395d, { seg: 12 });
  b.cyl(tx, CURB + 13.3, tz, 1.5, 2.2, 0xbfe6f2, { seg: 10, mat: 'glass' });
  b.ball(tx, CURB + 14.4, tz, 0.6, hdr(0xfff1c0, 4), { mat: 'glow', detail: 1 });
  shine(world, V(tx, CURB + 14.4, tz), 0xfff1c0, 1.6, 260);
  b.cyl(tx, CURB + 15.5, tz, 1.9, 1.3, 0x23395d, { top: 0.1, seg: 10 });
  sign(world, 'MARISOL MARINA', tx, CURB + 4.2, tz + 2.95, 5.2, 0.6, 0, { fg: '#23395d', track: 0.2, weight: 700, glow: 1.4 });
  apartmentSlab(world, cx, R.z0 + 20, 72, 15, 5, 'white', 0xd9ecff);
  b.box(cx, CURB, cz - 6, 70, 0.03, 16, 0x4a4d53, { mat: 'decal' });
  for (let k = 0; k < 11; k++) if (r.chance(0.55)) staticCar(world, cx - 30 + k * 6, CURB + 0.03, cz - 6, 0, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
  for (const dx of [-40, -13, 14]) tree(world, 'palm', cx + dx, cz + 22, 1.2, CURB);
}

function shopsBlock(world, R, r) {
  const b = world.b, P = world.places, { cx, cz } = blockBase(world, R, PLAZA, 'palm');
  boutique(world, R.x0 + 18, R.z0 + 12, 2);
  [['GELATO SOL', 0xffdbe6, 'pink'], ['FARMACIA MAR', 0xd8f5e8, 'mint']].forEach(([name, wallC, nc], k) => {
    store(world, R.x0 + 18 + (k + 1) * 27.2, R.z0 + 12, 2, 24, 12, k % 2 ? 5.4 : 7.2, wallC, name, nc);
  });
  tuning(world, R.x0 + 18 + 3 * 27.2, R.z0 + 12, 2);
  dealer(world, R.x0 + 45, R.z1 - 13, 0);
  b.box(cx, CURB, cz - 4, 88, 0.03, 40, 0x4a4d53, { mat: 'decal' });
  for (const dz of [-16, 8]) {
    for (let k = 0; k < 13; k++) {
      // the six bays nearest the showroom are for cars waiting to be collected
      if (!(dz > 0 && k < 6) && r.chance(0.5)) staticCar(world, cx - 36 + k * 6, CURB + 0.03, cz + dz, dz < 0 ? 0 : 2, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
      b.box(cx - 39 + k * 6, CURB + 0.02, cz + dz, 0.14, 0.012, 5, 0xe9e5d6, { mat: 'mark' });
    }
  }
  for (let k = 0; k < 6; k++) b.box(cx - 36 + k * 6, CURB + 0.024, cz + 8, 5.2, 0.006, 4.6, 0x3d5a78, { mat: 'mark' });
  P.dealerBays = [0, 1, 2, 3, 4, 5].map((k) => ({ pos: V(cx - 36 + k * 6, CURB, cz + 8), yaw: Math.PI }));
  for (const dx of [-46, 46]) lampPost(world, cx + dx, CURB, cz - 4, 5, NEON.amber);
  for (const [dx, dz] of [[R.x1 - cx - 14, 30], [R.x1 - cx - 14, 42]]) tree(world, 'palm', cx + dx, cz + dz, 1.2, CURB);
}

// ------------------------------------------------------------ Coral Parade and the beach
function parade(world, r) {
  const b = world.b, P = world.places, xw = CITY2.x0;
  // a low sea wall with ways through, palms and coloured lamps along the pavement
  for (let z = CITY2.z0 + 4; z < CITY2.z1 - 30; z += 40) b.box(xw - 0.2, 0, z + 16.5, 0.4, 0.75, 33, WHITE, { solid: true });
  for (let z = -140, k = 0; z <= 270; z += 13, k++) {
    if (k % 2) lampPost(world, xw + 2.2, CURB, z, 4.6, k % 4 === 1 ? NEON.pink : NEON.aqua);
    else tree(world, 'palm', xw + 3.4, z, r.range(1.1, 1.3), CURB);
  }
  for (const z of [-96, -34, 34, 96, 164, 226]) bench(world, xw + 1.2, CURB, z, Math.PI / 2, 0x8a5a36, r.chance(0.5));
  world.walkLoops.push({ y: CURB, pts: [{ x: xw + 5.6, z: -142 }, { x: xw + 5.6, z: 272 }, { x: xw + 8.6, z: 272 }, { x: xw + 8.6, z: -142 }] });
  // the beach: a path along the top of the sand, rows of parasols, lifeguards, a net
  world.walkLoops.push({ y: 0, beach: true, pts: [{ x: xw - 9, z: -150 }, { x: xw - 9, z: 264 }, { x: xw - 12, z: 264 }, { x: xw - 12, z: -150 }] });
  const shade = [0xff6a8a, WHITE, 0x3fb8c8, 0xffc24a];
  for (const z of [-116, -78, -40, 8, 118, 156, 194, 232]) {
    for (let k = 0; k < 3; k++) parasol(b, xw - 28 - k * 9, 0, z + (k % 2) * 4, shade[(k + Math.round(z / 38) + 8) % 4]);
  }
  for (const z of [-60, 176]) {
    const x = xw - 60;
    for (const [dx, dz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) b.box(x + dx, 0, z + dz, 0.14, 2.6, 0.14, WOOD);
    b.box(x, 2.6, z, 3.0, 0.14, 3.0, WOOD, { solid: true });
    b.box(x, 2.74, z, 2.5, 1.6, 2.5, 0xff6a8a);
    b.box(x, 4.34, z, 3.2, 0.14, 3.2, WHITE);
  }
  for (const s of [-1, 1]) b.cyl(xw - 26, 0, 96 + s * 4.5, 0.06, 2.5, CHAR, { seg: 6 });
  b.box(xw - 26, 1.5, 96, 0.03, 0.9, 9, WHITE, { mat: 'glass' });
  for (let i = 0; i < 26; i++) tree(world, 'palm', xw - r.range(3, 20), r.range(-150, 270), r.range(0.95, 1.35), 0);
  beachBar(world, xw - 40, 62, 1);
  arch(world, -65, 'WELCOME TO MARISOL', 'pink', 'aqua');
  arch(world, 195, 'CORAL PARADE', 'aqua', 'violet');
  P.stripA = V(xw + 7, CURB, 10);
  P.stripB = V(xw + 7, CURB, 110);
}

// ------------------------------------------------------------ the marina
function marina(world, r) {
  const b = world.b, P = world.places, M = MARINA, cx = (M.x0 + M.x1) / 2, top = -1.3;
  // the quay: a broad stone apron along the south of town, with a wall dropping into the basin
  const qx0 = M.x0 - 34, qx1 = M.x1 + 34, qz0 = CITY2.z1, qz1 = M.z0 + 10;
  b.box((qx0 + qx1) / 2, -0.4, (qz0 + qz1) / 2, qx1 - qx0, 0.4 + CURB, qz1 - qz0, 0xcfc8b8, { solid: true });
  b.box((qx0 + qx1) / 2, -9, qz1 - 0.3, qx1 - qx0, 8.7, 0.8, 0xa8a297);
  for (let x = qx0 + 8, k = 0; x < qx1; x += 22, k++) {
    lampPost(world, x, CURB, qz1 - 2.2, 4.4, k % 2 ? NEON.amber : NEON.aqua);
    shine(world, V(x, CURB + 4.5, qz1 - 2.2), k % 2 ? NEON.amber : NEON.aqua, 1.0, 300);
    if (k % 3 === 1) bench(world, x + 8, CURB, qz0 + 3, 0, 0x8a5a36, r.chance(0.5));
    if (k % 2 === 0) tree(world, 'palm', x + 11, qz0 + 2.2, 1.15, CURB);
  }
  world.walkLoops.push({ y: CURB, pts: [{ x: qx0 + 4, z: qz0 + 6 }, { x: qx1 - 4, z: qz0 + 6 }, { x: qx1 - 4, z: qz0 + 11 }, { x: qx0 + 4, z: qz0 + 11 }] });
  // three docks reach out into the basin; steps lead down to each
  const docks = [M.x0 + 40, cx, M.x1 - 40], z0 = qz1, z1 = M.z0 + 104;
  const rail = (x, z, w, d) => {
    b.box(x, CURB + 0.95, z, w, 0.07, d, STEEL, { mat: 'metal' });
    b.collider(x, CURB, z, Math.max(w, 0.14), 1.05, Math.max(d, 0.14));
  };
  let from = qx0;
  for (const dx of docks) {
    rail((from + dx - 2.4) / 2, qz1 - 0.5, dx - 2.4 - from, 0.07);
    from = dx + 2.4;
    for (let k = 0; k < 4; k++) b.box(dx, top, z0 + 0.45 + k * 0.9, 3.6, CURB - top - k * 0.36, 0.9, 0xb5b0a6, { solid: true });
    b.box(dx, top - 0.3, (z0 + 3.6 + z1) / 2, 3.2, 0.3, z1 - z0 - 3.6, 0xa9825a, { solid: true });
    for (let z = z0 + 8, k = 0; z < z1; z += 12, k++) {
      for (const s of [-1.5, 1.5]) b.cyl(dx + s, -9, z, 0.16, 9 + top + 0.5, 0x5a3d26, { seg: 6 });
      // a short finger on alternate sides for a boat to lie against
      if (k % 2 === 0 && z < z1 - 14) {
        const s = (k / 2) % 2 ? -1 : 1;
        b.box(dx + s * 6.1, top - 0.25, z + 4, 9, 0.25, 1.3, 0x9a7650, { solid: true });
        b.cyl(dx + s * 10.3, -9, z + 4, 0.14, 9 + top + 0.4, 0x5a3d26, { seg: 6 });
      }
      if (k % 3 === 1) {
        b.cyl(dx - 1.4, top, z, 0.05, 1.1, CHAR, { seg: 6 });
        b.ball(dx - 1.4, top + 1.2, z, 0.14, hdr(0xffd9a0, 3), { mat: 'night', detail: 0 });
        lightPool(b, dx, top + 0.03, z, 3.4, 0xffd9a0, 0.4);
      }
    }
    b.ball(dx, top + 1.4, z1 - 0.4, 0.2, hdr(dx === cx ? 0x40ff80 : 0xff3524, 4), { mat: 'night', detail: 0 });
    shine(world, V(dx, top + 1.4, z1 - 0.4), dx === cx ? 0x40ff80 : 0xff3524, 1.6, 400);
    b.cyl(dx, top, z1 - 0.4, 0.06, 1.3, CHAR, { seg: 6 });
    world.walkLoops.push({ y: top, pts: [{ x: dx - 0.8, z: z0 + 6 }, { x: dx - 0.8, z: z1 - 3 }, { x: dx + 0.8, z: z1 - 3 }, { x: dx + 0.8, z: z0 + 6 }] });
  }
  rail((from + qx1) / 2, qz1 - 0.5, qx1 - from, 0.07);
  // boats at their moorings
  const hullShape = new THREE.Shape([[-1.3, 0], [-1.5, 0.9], [1.5, 0.9], [1.3, 0]].map(([px, py]) => new THREE.Vector2(px, py)));
  // fingers lie east of each dock at z0 + 12 and z0 + 60, west at z0 + 36 and z0 + 84
  const moored = [[docks[0] + 6.4, z0 + 14.6, 0xf4f1ea, true], [docks[0] - 6.4, z0 + 38.6, 0x23395d, false], [docks[1] + 6.4, z0 + 14.6, 0xb3261e, true], [docks[2] - 6.4, z0 + 38.6, 0x2a6f6a, false], [docks[2] + 6.4, z0 + 62.6, 0xf2c230, true]];
  for (const [x, z, c, sail] of moored) {
    const g = new THREE.Group(), mb = new Builder(null, world.materials, { chunked: false });
    const hull = new THREE.ExtrudeGeometry(hullShape, { depth: 6, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 1.6, bevelSegments: 2 });
    hull.translate(0, -0.35, -3);
    mb.add(hull, c, 'paint');
    mb.box(0, 0.55, 0, 2.6, 0.06, 6.4, 0xc9a273);
    mb.box(0, 0.6, -0.6, 1.6, 0.7, 2.4, WHITE);
    if (sail) mb.cyl(0, 0.6, 0.9, 0.06, 8.5, STEEL, { seg: 6 });
    else mb.box(0, 1.3, -0.4, 1.7, 0.08, 2.8, 0x23395d);
    mb.build(g);
    g.position.set(x, SEA, z);
    g.rotation.y = Math.PI / 2;
    world.scene.add(g);
    const ph = r() * 6;
    world.tick.push((dt, t) => {
      g.position.y = SEA + 0.05 + Math.sin(t * 1.1 + ph) * 0.1;
      g.rotation.z = Math.sin(t * 0.9 + ph) * 0.04;
    });
  }
  world.lights.push({ pos: V(cx, CURB + 4, qz1 - 4), color: 0xffd9a0, intensity: 28, range: 22, day: 0 });
  P.marina = V(docks[1], top, z1 - 6);
  P.marinaYaw = 0; // south, toward the open sea
  P.marinaQuay = V(cx + 8, CURB, qz0 + 8);
  // free water beside the docks where a boat can be kept: { x, z, yaw }
  P.marinaBerths = [
    { x: docks[1], z: z1 + 22, yaw: 0 }, // off the end of the middle dock, clear water all round
    { x: docks[1] - 6.4, z: z0 + 38.6, yaw: -Math.PI / 2 }, { x: docks[1] + 6.4, z: z0 + 62.6, yaw: Math.PI / 2 },
    { x: docks[0] + 6.4, z: z0 + 62.6, yaw: Math.PI / 2 }, { x: docks[2] + 6.4, z: z0 + 14.6, yaw: Math.PI / 2 },
  ];
}

/** Palms and scrub on the ground between the streets and the shore. */
function outskirts(world, r) {
  const L = LAND2, C = CITY2;
  for (let i = 0, n = 0; i < 700 && n < 90; i++) {
    const x = r.range(C.x0 + 4, L.x1 - 4), z = r.range(L.z0 + 4, L.z1 - 4);
    if (x > C.x0 - 3 && x < C.x1 + 3 && z > C.z0 - 3 && z < C.z1 + 3) continue;
    if (Math.abs(z - CAUSEWAY.z) < 14 || (z > C.z1 && x > MARINA.x0 - 40 && x < MARINA.x1 + 40)) continue;
    if (x > VILLA.lot.x0 && x < VILLA.lot.x1 && z > VILLA.lot.z0 && z < C.z0 + 14) continue;
    tree(world, r.chance(0.7) ? 'palm' : 'bush', x, z, r.range(0.9, 1.4), 0);
    n++;
  }
}

export function buildMarisol(world) {
  const r = rng(4711), P = world.places;
  causeway(world);
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 4; i++) {
      const R = block2Rect(i, j), t = BLOCKS2[j][i];
      if (i === 3 && j === 0) { blockBase(world, R, PLAZA, false); stadium(world, R); }
      else if (t === 'strip') stripBlock(world, R, j, r);
      else if (t === 'apts') aptsBlock(world, R, r);
      else if (t === 'res') resBlock(world, R, r);
      else if (t === 'plaza') plazaBlock(world, R, r);
      else if (t === 'down') downBlock(world, R, r);
      else if (t === 'village') villageBlock(world, R, r);
      else if (t === 'shops') shopsBlock(world, R, r);
    }
  }
  parade(world, r);
  marina(world, r);
  villa(world);
  outskirts(world, r);
  // the pavement where the causeway comes ashore
  P.city2Door = V(CITY2.x1 - 6, CURB, CAUSEWAY.z + 12);
  (world.pins ||= []).push(
    ['Hotel Aurelia', P.hotelDoor.x, P.hotelDoor.z], ['Salt & Lime', P.beachBarDoor.x, P.beachBarDoor.z], ['Marisol Marina', P.marina.x, P.marina.z - 60],
    ['Plaza del Sol', P.city2Center.x, P.city2Center.z], ['Pixel Palace', P.arcadeDoor.x, P.arcadeDoor.z],
    ['Silver Reef Casino', P.casinoDoor.x, P.casinoDoor.z], ['Estadio Marisol', P.stadium.x, P.stadium.z], ['Costa Motors', P.dealerDoor.x, P.dealerDoor.z],
    ['Redline Works', P.tuning.x, P.tuning.z], ['Marea Menswear', P.boutiqueDoor.x, P.boutiqueDoor.z], ['Moonrise Diner', P.dinerDoor.x, P.dinerDoor.z],
    ['Pelican Motel', P.motelDoor.x, P.motelDoor.z], ['Villa Corallina', P.villaDoor.x, P.villaDoor.z],
  );
}
