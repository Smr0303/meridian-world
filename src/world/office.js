import * as THREE from 'three';
import { wall } from '../core/builder.js';
import { CURB, TOWER } from './layout.js';
import { hdr } from '../core/util.js';
import { windowBox, highrise } from './city.js';
import { tree, sign, bench, lightPool, planter } from './props.js';

const STONE = 0xd9d4c8, CHAR = 0x30343b, OAK = 0xc9a273, APRICOT = 0xe2632a, NAVY = 0x23395d;
const HALF = 21, LOBBY = 6, FLOOR = 3.6;

function desk(world, x, y, z, ry, sitter = false) {
  const b = world.b;
  const c = Math.cos(ry), s = Math.sin(ry);
  const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  b.box(x, y + 0.72, z, 1.7, 0.05, 0.8, 0xf4f1ea, { ry, mat: 'gloss' });
  for (const lx of [-0.78, 0.78]) {
    const [px, pz] = at(lx, 0);
    b.box(px, y, pz, 0.05, 0.72, 0.7, CHAR, { ry });
  }
  const [mx, mz] = at(0, -0.22);
  b.box(mx, y + 0.9, mz, 0.72, 0.42, 0.03, 0x0b0d10, { ry });
  const [gx, gz] = at(0, -0.2);
  b.box(gx, y + 0.92, gz, 0.66, 0.36, 0.01, hdr(0x9fd8ff, 0.85), { ry, mat: 'glow' });
  b.box(mx, y + 0.77, mz, 0.06, 0.14, 0.06, CHAR, { ry });
  b.collider(x, y, z, 1.7, 0.8, 0.8, 0, ry);
  const [cx, cz] = at(0, 0.75);
  b.cyl(cx, y, cz, 0.24, 0.05, CHAR, { seg: 8 });
  b.cyl(cx, y, cz, 0.03, 0.44, CHAR, { seg: 6 });
  b.box(cx, y + 0.44, cz, 0.46, 0.07, 0.46, 0x4a5a78, { ry });
  const [bx, bz] = at(0, 0.98);
  b.box(bx, y + 0.5, bz, 0.44, 0.5, 0.06, 0x4a5a78, { ry });
  if (sitter) world.sitters.push({ pos: b.toWorld(cx, y + 0.5, cz), yaw: b.yaw(ry + Math.PI) });
  return { chair: [cx, cz] };
}

export function buildTower(world) {
  const b = world.b, P = world.places, r = world.rnd;
  const YO = LOBBY + 31 * FLOOR; // the office floor
  const YR = YO + 5.0; // the sky deck
  b.push(TOWER.x, CURB, TOWER.z, TOWER.quarter);

  // ---- lobby: a glass box with a stone floor and the lift core in the middle
  b.box(0, 0.02, 0, HALF * 2, 0.02, HALF * 2, 0xe6e1d6, { mat: 'mark' });
  const glassWall = (axis, fixed, door) => {
    const ops = door
      ? [{ a: -HALF + 0.5, b: -2.2, y0: 0, y1: 5.3, glass: true }, { a: -2.2, b: 2.2, y1: 3.2 }, { a: 2.2, b: HALF - 0.5, y0: 0, y1: 5.3, glass: true }]
      : [{ a: -HALF + 0.5, b: HALF - 0.5, y0: 0, y1: 5.3, glass: true }];
    wall(b, axis, fixed, -HALF, HALF, 0, LOBBY, 0.3, CHAR, ops);
  };
  glassWall('x', HALF, true);
  glassWall('x', -HALF, false);
  glassWall('z', HALF, false);
  glassWall('z', -HALF, false);
  for (let t = -HALF + 6; t < HALF; t += 6) {
    for (const s of [-HALF, HALF]) {
      if (Math.abs(t) > 3) b.box(t, 0, s, 0.14, 5.3, 0.34, CHAR);
      b.box(s, 0, t, 0.34, 5.3, 0.14, CHAR);
    }
  }
  b.box(0, 0, 0, 10, LOBBY, 10, 0x4a4038, { solid: true });
  b.box(0, 0.4, 5.03, 9.4, 4.6, 0.04, 0x8a6a4a);
  for (const x of [-2.2, 2.2]) {
    b.box(x, 0, 5.06, 1.8, 2.5, 0.05, 0xc9ced6, { mat: 'metal' });
    b.box(x, 0, 5.09, 0.03, 2.5, 0.02, CHAR);
    b.box(x, 2.6, 5.08, 0.5, 0.16, 0.02, hdr(0xffb677, 1.6), { mat: 'glow' });
  }
  // reception
  b.box(-11, 0, 9, 5.2, 1.1, 1.0, OAK, { solid: true });
  b.box(-11, 1.1, 9, 5.4, 0.06, 1.2, 0xf4f1ea, { mat: 'gloss' });
  world.sitters.push({ pos: b.toWorld(-11, 0.6, 7.9), yaw: b.yaw(0) });
  b.box(-11, 0, 7.9, 0.5, 0.5, 0.5, CHAR);
  sign(world, 'MERIDIAN', -11, 3.4, 5.6, 6.4, 1.0, 0, { fg: '#f6efe2', serif: true, track: 0.34, glow: 1.2, weight: 400 });
  b.box(-11, 2.6, 5.5, 8, 1.8, 0.1, NAVY);
  // waiting area
  for (const [x, z, ry] of [[11, 12, 0], [11, 16, Math.PI]]) {
    b.box(x, 0, z, 3.4, 0.42, 1.0, 0x5d6f80, { solid: true });
    b.box(x, 0.42, z - Math.cos(ry) * 0.4, 3.4, 0.4, 0.2, 0x55677a);
  }
  b.box(11, 0, 14, 1.6, 0.34, 0.8, OAK, { solid: true });
  for (const [x, z] of [[17, 17], [-17, 17], [17, -17], [-17, -17], [5, 17], [-5, 17]]) {
    b.cyl(x, 0, z, 0.4, 0.7, 0xe9e4d8, { top: 0.5, seg: 12, solid: true });
    b.ball(x, 1.7, z, 0.9, 0x3f8a45, { scale: [1, 1.4, 1] });
  }
  for (const [x, z] of [[-11, 12], [11, 14], [0, 13], [-11, -12], [11, -12]]) b.box(x, LOBBY - 0.06, z, 3, 0.04, 0.4, hdr(0xfff1d8, 1.5), { mat: 'glow' });
  world.lights.push({ pos: b.toWorld(0, 5, 13), color: 0xffe6c4, intensity: 60, range: 30, day: 0.6 });
  // entrance canopy and name
  b.box(0, 3.4, HALF + 2.4, 12, 0.25, 5, CHAR);
  for (const x of [-5.5, 5.5]) b.cyl(x, 0, HALF + 4.4, 0.1, 3.4, 0xc9ced6, { seg: 8, mat: 'metal', solid: true });
  sign(world, 'MERIDIAN TOWER', 0, 4.05, HALF + 4.92, 10, 0.75, 0, { fg: '#f6efe2', track: 0.3, glow: 2.2, weight: 500 });
  lightPool(b, 0, 0.04, HALF + 3, 8, 0xffd9a0, 0.5);

  // ---- shaft
  windowBox(world, 0, LOBBY, 0, HALF * 2, YO - LOBBY, HALF * 2, 'curtain', 0xeaf2f8, false);
  b.box(0, LOBBY - 0.5, 0, HALF * 2 + 1.2, 0.5, HALF * 2 + 1.2, 0xd8d4cb);
  b.collider(0, LOBBY, 0, HALF * 2, YO - LOBBY, HALF * 2);

  // ---- your office, floor 34
  const Y = YO + 0.45, CEIL = 4.2;
  b.box(0, YO, 0, HALF * 2, 0.45, HALF * 2, 0x55514b, { solid: true });
  b.box(0, Y, 0, HALF * 2 - 0.6, 0.015, HALF * 2 - 0.6, 0x7b8794, { mat: 'decal' });
  for (const [axis, fixed] of [['x', HALF - 0.15], ['x', -HALF + 0.15], ['z', HALF - 0.15], ['z', -HALF + 0.15]]) {
    wall(b, axis, fixed, -HALF, HALF, Y, CEIL, 0.2, CHAR, [{ a: -HALF + 0.3, b: HALF - 0.3, y0: 0, y1: CEIL - 0.3, glass: true }]);
  }
  for (let t = -HALF + 3; t < HALF; t += 3) {
    for (const s of [-HALF + 0.15, HALF - 0.15]) {
      b.box(t, Y, s, 0.1, CEIL, 0.26, CHAR);
      b.box(s, Y, t, 0.26, CEIL, 0.1, CHAR);
    }
  }
  b.box(0, Y + CEIL, 0, HALF * 2 + 1, 0.55, HALF * 2 + 1, 0xdedad2, { solid: true });
  b.box(0, Y, 0, 10, CEIL, 10, 0xe9e4d8, { solid: true });
  for (const x of [-2.2, 2.2]) {
    b.box(x, Y, 5.03, 1.8, 2.5, 0.05, 0xc9ced6, { mat: 'metal' });
    b.box(x, Y + 2.6, 5.05, 0.5, 0.16, 0.02, hdr(0xffb677, 1.6), { mat: 'glow' });
  }
  sign(world, '34', 0, Y + 2.9, 5.08, 0.9, 0.5, 0, { fg: '#30343b', serif: true, glow: 0.6 });
  for (let x = -15; x <= 15; x += 10) for (let z = -15; z <= 15; z += 10) {
    if (Math.abs(x) < 6 && Math.abs(z) < 6) continue;
    b.box(x, Y + CEIL - 0.05, z, 4.5, 0.04, 0.3, hdr(0xfff4e2, 1.5), { mat: 'glow' });
  }
  // the team's desks along the north windows
  let n = 0;
  for (const z of [-15.5, -11.5]) {
    for (let x = -15; x <= 4; x += 3.75) desk(world, x, Y, z, z < -13 ? 0 : Math.PI, n++ % 3 !== 1);
  }
  // your corner: a desk facing the park and the sea beyond
  b.box(13.5, Y + 0.74, 15.5, 2.6, 0.06, 1.0, OAK, { mat: 'gloss' });
  b.box(15.4, Y + 0.74, 13.6, 1.0, 0.06, 2.8, OAK, { mat: 'gloss' });
  for (const [x, z] of [[12.3, 15.9], [15.8, 15.9], [15.8, 12.4], [12.3, 15.1]]) b.box(x, Y, z, 0.06, 0.74, 0.06, CHAR);
  b.collider(13.5, Y, 15.5, 2.6, 0.8, 1.0);
  b.collider(15.4, Y, 13.6, 1.0, 0.8, 2.8);
  b.box(13.5, Y + 0.8, 15.75, 1.2, 0.5, 0.03, 0x0b0d10);
  b.box(13.5, Y + 0.83, 15.73, 1.12, 0.42, 0.01, hdr(0x9fd8ff, 0.9), { mat: 'glow' });
  b.box(15.6, Y + 0.8, 13.2, 0.3, 0.3, 0.2, APRICOT);
  b.ball(15.5, Y + 1.0, 14.4, 0.2, 0x3f8a45);
  b.cyl(15.5, Y + 0.8, 14.4, 0.1, 0.14, 0xe9e4d8, { seg: 8 });
  b.box(13.5, Y, 14.3, 0.5, 0.48, 0.5, NAVY);
  b.box(13.5, Y + 0.48, 14.05, 0.5, 0.55, 0.08, NAVY);
  P.desk = b.toWorld(13.5, Y, 14.3);
  P.deskSeat = b.toWorld(13.5, Y + 0.5, 14.3);
  P.deskYaw = b.yaw(0);
  world.spots.push({ pos: b.toWorld(13.5, Y, 13.5), r: 1.7, label: 'Work at your desk', act: (game) => game.life.work() });
  // meeting room behind glass
  wall(b, 'z', 7, -19, -8, Y, CEIL, 0.1, CHAR, [{ a: -18.8, b: -12, y0: 0, y1: CEIL - 0.3, glass: true }, { a: -12, b: -10.6 }, { a: -10.6, b: -8.2, y0: 0, y1: CEIL - 0.3, glass: true }]);
  wall(b, 'x', -8, 7, 20.6, Y, CEIL, 0.1, CHAR, [{ a: 7.2, b: 20.4, y0: 0, y1: CEIL - 0.3, glass: true }]);
  b.box(14, Y + 0.72, -14, 7, 0.06, 2.2, OAK, { mat: 'gloss' });
  b.box(14, Y, -14, 5.5, 0.72, 0.5, CHAR);
  b.collider(14, Y, -14, 7, 0.8, 2.2);
  for (let x = 11.5; x <= 16.6; x += 1.7) {
    for (const s of [-1, 1]) {
      b.box(x, Y, -14 + s * 1.7, 0.5, 0.46, 0.5, 0x4a5a78);
      b.box(x, Y + 0.46, -14 + s * 1.92, 0.5, 0.5, 0.07, 0x4a5a78);
    }
  }
  b.box(20.3, Y + 1.2, -14, 0.04, 1.6, 3.2, hdr(0x6fb8ff, 0.5), { mat: 'glow' });
  // pantry and lounge by the west windows
  b.box(-17, Y, 16.5, 5.4, 0.92, 0.7, 0xf2efe8, { solid: true });
  b.box(-17, Y + 0.92, 16.5, 5.5, 0.05, 0.76, CHAR, { mat: 'gloss' });
  b.box(-18.4, Y + 0.97, 16.6, 0.4, 0.5, 0.4, CHAR, { mat: 'gloss' });
  b.box(-18.4, Y + 1.25, 16.38, 0.2, 0.08, 0.02, hdr(0xff8a4a, 1.6), { mat: 'glow' });
  b.box(-15.2, Y + 0.97, 16.5, 0.6, 0.34, 0.45, 0xc9ced6, { mat: 'metal' });
  world.spots.push({ pos: b.toWorld(-18.2, Y, 15.5), r: 1.4, label: 'Pour a coffee', act: (game) => game.life.coffee(false) });
  for (const [x, z, ry] of [[-16, 10, 0], [-16, 6, Math.PI]]) {
    b.box(x, Y, z, 3.2, 0.42, 1.0, APRICOT, { solid: true });
    b.box(x, Y + 0.42, z - Math.cos(ry) * 0.4, 3.2, 0.4, 0.2, 0xc4572e);
  }
  b.box(-16, Y, 8, 1.4, 0.34, 0.7, OAK, { solid: true });
  for (const [x, z] of [[-19, 19], [19, 19], [19, -19], [-19, -19], [8, 18.5], [-9, 12]]) {
    b.cyl(x, Y, z, 0.3, 0.55, 0xe9e4d8, { top: 0.38, seg: 10, solid: true });
    b.ball(x, Y + 1.3, z, 0.7, 0x3f8a45, { scale: [1, 1.4, 1] });
  }
  world.lights.push({ pos: b.toWorld(12, Y + 3.6, 12), color: 0xfff0dc, intensity: 70, range: 30, day: 0.5 });
  world.lights.push({ pos: b.toWorld(-12, Y + 3.6, -10), color: 0xfff0dc, intensity: 70, range: 30, day: 0.5 });

  // ---- sky deck and crown
  const D = Y + CEIL + 0.55;
  b.box(0, D, 0, HALF * 2 - 1, 0.02, HALF * 2 - 1, 0xb48a5c, { mat: 'decal' });
  for (const [x, z, w, d] of [[0, HALF, HALF * 2, 0.06], [0, -HALF, HALF * 2, 0.06], [HALF, 0, 0.06, HALF * 2], [-HALF, 0, 0.06, HALF * 2]]) {
    b.box(x, D, z, w, 1.3, d, 0xa8d4e2, { mat: 'glass' });
    b.box(x, D + 1.3, z, w + 0.1, 0.06, d + 0.1, 0xc9ced6, { mat: 'metal' });
    b.collider(x, D, z, Math.max(w, 0.2), 1.4, Math.max(d, 0.2));
  }
  b.box(0, D, 0, 12, 6, 12, 0xd9d6cf, { solid: true });
  for (const x of [-2.2, 2.2]) b.box(x, D, 6.03, 1.8, 2.5, 0.05, 0xc9ced6, { mat: 'metal' });
  b.cyl(0, D + 6, 0, 3.2, 9, 0xc9ced6, { top: 0.5, seg: 8, mat: 'metal' });
  b.cyl(0, D + 15, 0, 0.3, 24, 0xdfe2e6, { top: 0.06, seg: 6, mat: 'metal' });
  b.ball(0, D + 39.3, 0, 0.5, hdr(0xff3524, 5), { mat: 'night', detail: 0 });
  const crown = hdr(0xffb677, 2.0);
  for (const [x, z, w, d] of [[0, HALF + 0.55, HALF * 2 + 1, 0.04], [0, -HALF - 0.55, HALF * 2 + 1, 0.04], [HALF + 0.55, 0, 0.04, HALF * 2 + 1], [-HALF - 0.55, 0, 0.04, HALF * 2 + 1]]) {
    b.box(x, D - 0.5, z, w, 0.42, d, crown, { mat: 'night' });
    b.box(x, YO - 0.2, z, w, 0.2, d, crown, { mat: 'night' });
  }
  bench(world, 0, D, 17.5, Math.PI);
  bench(world, 17.5, D, 0, -Math.PI / 2);
  bench(world, -17.5, D, 0, Math.PI / 2);
  planter(world, 16, D, 16, 1.3, 0xf2c230);
  planter(world, -16, D, 16, 1.3, 0xd98a9a);
  planter(world, 16, D, -16, 1.3);
  planter(world, -16, D, -16, 1.3);
  lightPool(b, 0, D + 0.04, 13, 9, 0xffd9a0, 0.3);

  // ---- the lift links lobby, office and sky deck
  const stops = [
    // arrive a few steps clear of the doors, so the camera has room behind you
    { name: 'the lobby', at: b.toWorld(2.2, 0, 10) },
    { name: 'your office · 34', at: b.toWorld(2.2, Y, 10) },
    { name: 'the sky deck', at: b.toWorld(2.2, D, 11.5) },
  ];
  const yawOut = b.yaw(0);
  const lift = (from, to, x, z, y) => world.spots.push({
    pos: b.toWorld(x, y, z), r: 1.5, label: `Lift to ${stops[to].name}`,
    act: (game) => game.life.lift(stops[to].at, yawOut, stops[to].name),
  });
  lift(0, 1, 2.2, 6.2, 0);
  lift(0, 2, -2.2, 6.2, 0);
  lift(1, 2, 2.2, 6.2, Y);
  lift(1, 0, -2.2, 6.2, Y);
  lift(2, 1, 2.2, 7.2, D);
  lift(2, 0, -2.2, 7.2, D);
  P.towerDoor = b.toWorld(0, 0, HALF + 7);
  P.lobbyLift = b.toWorld(2.2, 0, 6.6);
  P.deck = b.toWorld(0, D, 15);
  P.towerTop = D;

  // ---- forecourt: the Meridian arc, flags, shade
  b.box(0, 0.02, 39, 44, 0.015, 34, 0xd6d0c3, { mat: 'mark' });
  for (let z = 26; z < 56; z += 6) b.box(0, 0.035, z, 44, 0.012, 0.25, 0xb9b3a6, { mat: 'mark' });
  const arc = new THREE.TorusGeometry(7, 0.22, 8, 40, Math.PI);
  b.geom(arc, 0, 0, 42, 0xe2632a, { mat: 'paint' });
  b.ball(0, 7, 42, 0.8, hdr(0xffc27a, 1.4), { mat: 'glow', detail: 2 });
  b.cyl(0, 0, 42, 9, 0.3, 0xb5b0a6, { seg: 28 });
  b.cyl(0, 0.3, 42, 8.6, 0.03, 0x4fa8c8, { seg: 28, mat: 'water' });
  b.collider(-7, 0, 42, 0.7, 2, 0.7);
  b.collider(7, 0, 42, 0.7, 2, 0.7);
  lightPool(b, 0, 0.36, 42, 10, 0xffb677, 0.45);
  for (const x of [-16, 16]) {
    for (const z of [28, 40, 52]) tree(world, 'oak', x, z, 1.1, 0);
    bench(world, x * 0.8, 0, 34, x > 0 ? -Math.PI / 2 : Math.PI / 2);
    bench(world, x * 0.8, 0, 48, x > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  for (const x of [-20, -17, -14]) {
    b.cyl(x, 0, 24.5, 0.06, 9, 0xdfe2e6, { seg: 6, mat: 'metal' });
    b.box(x + 0.75, 7.6, 24.5, 1.5, 1.0, 0.03, [APRICOT, NAVY, 0xf4f1ea][(x + 20) / 3]);
  }
  b.pop();

  // neighbours on the same block
  highrise(world, TOWER.x + 38, TOWER.z - 36, 24, 30, 64.8, r, 'bronze');
  highrise(world, TOWER.x + 38, TOWER.z + 36, 24, 30, 86.4, r, 'teal');
}
