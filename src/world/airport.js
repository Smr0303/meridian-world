import * as THREE from 'three';
import { AIRPORT, XS, ZS, ROAD } from './layout.js';
import { hdr } from '../core/util.js';
import { windowBox } from './city.js';
import { tree, sign, lightPool, bench } from './props.js';
import { staticCar, CAR_STYLES, CAR_COLORS } from '../entities/car.js';
import { parkedAirliner } from '../entities/plane.js';

const TARMAC = 0x2f3237, TAXI = 0x474a50, APRON = 0x9f9c95, WHITE = 0xf2efe8, YELLOW = 0xf2c230;

export function buildAirport(world) {
  const b = world.b, r = world.rnd, A = AIRPORT, R = A.runway;
  const flat = (x0, x1, z0, z1, color, mat = 'decal', y = 0.03) => b.box((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 0.015, z1 - z0, color, { mat });

  // ---- runway 09/27
  const len = R.x1 - R.x0, rz0 = R.z - R.w / 2, rz1 = R.z + R.w / 2;
  flat(R.x0, R.x1, rz0, rz1, TARMAC);
  for (let x = R.x0 + 70; x < R.x1 - 70; x += 50) flat(x, x + 30, R.z - 0.45, R.z + 0.45, WHITE, 'mark', 0.045);
  for (const s of [-1, 1]) flat(R.x0 + 4, R.x1 - 4, R.z + s * (R.w / 2 - 1.2) - 0.3, R.z + s * (R.w / 2 - 1.2) + 0.3, WHITE, 'mark', 0.045);
  for (const [x0, dir] of [[R.x0 + 8, 1], [R.x1 - 8, -1]]) {
    for (let k = -4; k <= 4; k++) if (k) flat(Math.min(x0, x0 + dir * 26), Math.max(x0, x0 + dir * 26), R.z + k * 3.4 - 0.9, R.z + k * 3.4 + 0.9, WHITE, 'mark', 0.045);
    for (const d of [110, 160]) for (const s of [-1, 1]) flat(Math.min(x0 + dir * d, x0 + dir * (d + 22)), Math.max(x0 + dir * d, x0 + dir * (d + 22)), R.z + s * 6 - 1.5, R.z + s * 6 + 1.5, WHITE, 'mark', 0.045);
  }
  sign(world, '09', R.x0 + 52, 0.07, R.z, 16, 9, -Math.PI / 2, { flat: true, fg: '#f2efe8', weight: 700, glow: 0.5 });
  sign(world, '27', R.x1 - 52, 0.07, R.z, 16, 9, Math.PI / 2, { flat: true, fg: '#f2efe8', weight: 700, glow: 0.5 });
  // edge, threshold and end lights
  for (let x = R.x0; x <= R.x1; x += 31) {
    for (const s of [-1, 1]) {
      b.cyl(x, 0, R.z + s * (R.w / 2 + 1.5), 0.08, 0.3, 0x30343b, { seg: 5 });
      b.ball(x, 0.4, R.z + s * (R.w / 2 + 1.5), 0.22, hdr(0xfff3d6, 4), { mat: 'night', detail: 0 });
    }
  }
  for (let k = -5; k <= 5; k++) {
    b.ball(R.x0 - 2, 0.35, R.z + k * 3.2, 0.2, hdr(0x40ff80, 4), { mat: 'night', detail: 0 });
    b.ball(R.x1 + 2, 0.35, R.z + k * 3.2, 0.2, hdr(0xff3524, 4), { mat: 'night', detail: 0 });
  }

  // ---- taxiway, links and aprons
  const tz0 = A.taxi.z - A.taxi.w / 2, tz1 = A.taxi.z + A.taxi.w / 2;
  flat(R.x0, R.x1, tz0, tz1, TAXI);
  flat(R.x0 + 4, R.x1 - 4, A.taxi.z - 0.15, A.taxi.z + 0.15, YELLOW, 'mark', 0.045);
  for (const x of [R.x0 + 18, 784, R.x1 - 18]) {
    flat(x - 9, x + 9, tz1, rz0, TAXI);
    flat(x - 0.15, x + 0.15, tz1, rz0, YELLOW, 'mark', 0.045);
  }
  for (let x = R.x0; x <= R.x1; x += 31) {
    b.ball(x, 0.3, tz0 - 1, 0.16, hdr(0x3a7dff, 4), { mat: 'night', detail: 0 });
    b.ball(x, 0.3, tz1 + 1, 0.16, hdr(0x3a7dff, 4), { mat: 'night', detail: 0 });
  }
  flat(520, 880, -74, tz0, APRON);
  flat(490, R.x0, rz0, rz1, APRON); // your stand, in line with the runway
  flat(496, R.x0, R.z - 0.15, R.z + 0.15, YELLOW, 'mark', 0.045);
  sign(world, 'PRIVATE STAND', 512, 0.07, R.z + 13, 13, 1.6, -Math.PI / 2, { flat: true, fg: '#f2c230', weight: 700, glow: 0.4 });
  for (const x of [600, 690]) {
    flat(x - 0.2, x + 0.2, -70, -8, YELLOW, 'mark', 0.045);
    flat(x - 8, x + 8, -9, -8.5, YELLOW, 'mark', 0.045);
  }

  // ---- terminal
  const T = A.terminal, tz = T.z, half = T.w / 2;
  windowBox(world, T.x, 0.03, tz, T.w, 10.8, T.d, 'curtain', 0xe8f1f6);
  b.box(T.x, 11.2, tz, T.w + 10, 0.7, T.d + 14, WHITE, { rot: [0.035, 0, 0] });
  for (let x = T.x - half + 5; x <= T.x + half - 4; x += 20) {
    b.box(x, 0, tz - T.d / 2 - 5.6, 0.7, 11.2, 0.7, WHITE, { solid: true });
    b.box(x, 0, tz + T.d / 2 + 5.6, 0.7, 11.6, 0.7, WHITE, { solid: true });
  }
  b.box(T.x, 3.6, tz - T.d / 2 - 3.2, T.w - 20, 0.3, 6, 0x30343b);
  for (let x = T.x - half + 18; x < T.x + half - 10; x += 26) lightPool(b, x, 0.2, tz - T.d / 2 - 3.5, 8, 0xffd9a0, 0.45);
  sign(world, 'MERIDIAN INTERNATIONAL', T.x, 13.4, tz - T.d / 2 - 6.6, 62, 2.6, Math.PI, { fg: '#f6efe2', track: 0.3, glow: 2.4, weight: 500 });
  sign(world, 'MERIDIAN INTERNATIONAL', T.x, 13.4, tz + T.d / 2 + 6.8, 62, 2.6, 0, { fg: '#f6efe2', track: 0.3, glow: 2.4, weight: 500 });
  sign(world, 'DEPARTURES', T.x - 30, 4.6, tz - T.d / 2 - 6.25, 14, 1.2, Math.PI, { bg: '#14233b', fg: '#f6efe2', track: 0.3, glow: 1.5 });
  sign(world, 'ARRIVALS', T.x + 30, 4.6, tz - T.d / 2 - 6.25, 12, 1.2, Math.PI, { bg: '#14233b', fg: '#f6efe2', track: 0.3, glow: 1.5 });
  // jet bridges and the aircraft on stand
  for (const x of [600, 690]) {
    b.box(x + 4.6, 3.4, tz + T.d / 2 + 9, 3, 2.8, 18, 0xdfe2e6);
    b.box(x + 4.6, 0, tz + T.d / 2 + 16, 1.2, 3.4, 1.2, 0x8a8f96, { solid: true });
    b.cyl(x + 4.6, 3.2, tz + T.d / 2 + 19, 2.4, 3.2, 0xdfe2e6, { seg: 10 });
  }
  parkedAirliner(world, 600, -36, 2);
  // ground vehicles
  for (const [x, z, c] of [[628, -30, YELLOW], [660, -44, WHITE], [724, -26, 0xe2632a]]) {
    b.box(x, 0.35, z, 2, 1.3, 4.4, c, { solid: true });
    b.box(x, 1.65, z + 1.2, 1.9, 0.9, 1.8, 0x1b2733, { mat: 'darkglass' });
    for (const s of [-1, 1]) for (const t of [-1.4, 1.4]) b.cyl(x + s * 0.95, 0.05, z + t, 0.38, 0.3, 0x15171b, { seg: 10, rot: [0, 0, Math.PI / 2] });
  }
  for (let k = 0; k < 4; k++) b.box(640 + k * 2.6, 0.3, -20, 2.2, 1.0, 1.5, [0x23395d, 0xb3261e, 0x2f6b4f, 0x8a8f96][k]);

  // ---- control tower
  const C = A.tower;
  b.cyl(C.x, 0, C.z, 3.4, 33, 0xe9e6df, { seg: 12, top: 2.6, solid: true });
  b.cyl(C.x, 33, C.z, 4.4, 1.2, 0xd9d6cf, { seg: 12, top: 6.6 });
  b.cyl(C.x, 34.2, C.z, 6.6, 3.6, 0x1b2733, { seg: 12, top: 7.2, mat: 'darkglass' });
  b.cyl(C.x, 34.6, C.z, 6.9, 2.6, hdr(0x8fd0ff, 0.35), { seg: 12, top: 7.3, mat: 'night' });
  b.cyl(C.x, 37.8, C.z, 7.6, 0.5, WHITE, { seg: 12 });
  b.cyl(C.x, 38.3, C.z, 0.12, 8, 0xc9ced6, { seg: 6, mat: 'metal' });
  b.ball(C.x, 46.5, C.z, 0.4, hdr(0xff3524, 5), { mat: 'night', detail: 0 });
  const radar = new THREE.Mesh(new THREE.BoxGeometry(5, 1.4, 0.2), new THREE.MeshStandardMaterial({ color: 0xdfe2e6, roughness: 0.5 }));
  radar.position.set(C.x, 39.6, C.z);
  world.scene.add(radar);
  world.tick.push((dt) => (radar.rotation.y += dt * 1.6));

  // ---- hangars
  for (const [k, x] of [[1, 905], [2, 965]]) {
    b.box(x, 0, -58, 44, 13, 30, 0xc9ccd0, { solid: true });
    // a barrel vault: half a cylinder turned so its bulge is up and its length runs front to back
    const roof = new THREE.CylinderGeometry(22.6, 22.6, 30.6, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
    b.geom(roof, x, 13, -58, 0xdfe2e6, { scale: [1, 0.32, 1] });
    b.box(x, 0, -42.9, 34, 10.5, 0.2, 0x8a9199);
    for (let i = -3; i <= 3; i++) b.box(x + i * 4.6, 0, -42.75, 0.12, 10.5, 0.1, 0x6b727a);
    sign(world, 'HANGAR ' + k, x, 11.8, -42.7, 12, 1.4, 0, { fg: '#23395d', weight: 700, track: 0.25, glow: 0.4 });
    lightPool(b, x, 0.06, -36, 14, 0xffd9a0, 0.35);
  }
  // windsock
  b.cyl(540, 0, 132, 0.07, 6, 0xdfe2e6, { seg: 6 });
  const sock = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.6, 8).rotateZ(Math.PI / 2).translate(1.3, 0, 0), new THREE.MeshStandardMaterial({ color: 0xe2632a, roughness: 0.8 }));
  sock.position.set(540, 6, 132);
  world.scene.add(sock);
  world.tick.push((dt, t) => (sock.rotation.y = 0.3 * Math.sin(t * 0.7) + 0.1 * Math.sin(t * 2.3)));

  // ---- landside: approach road, drop-off, car park, walk from the station
  const rz = ZS[1];
  flat(XS[6] + ROAD / 2 + 12, 830, rz - 6, rz + 6, 0x3a3d43);
  for (let x = 424; x < 824; x += 8) flat(x, x + 3, rz - 0.1, rz + 0.1, 0xe9e5d6, 'mark', 0.045);
  flat(560, 780, -124, -121, 0xbdb9b0);
  flat(440, 566, -122, -119.4, 0xc9c5bb);
  flat(XS[6] + ROAD / 2, XS[6] + ROAD / 2 + 12, rz - 6, rz + 6, 0x3a3d43, 'decal', 0.16); // the road crosses the city's edge
  flat(440, 446, -121, -60, 0xc9c5bb);
  flat(540, 780, -188, -140, 0x45484e);
  for (let x = 546; x < 778; x += 3.1) {
    flat(x - 0.07, x + 0.07, -186, -180, WHITE, 'mark', 0.045);
    flat(x - 0.07, x + 0.07, -148, -142, WHITE, 'mark', 0.045);
  }
  for (let x = 547.5; x < 776; x += 3.1) {
    if (r.chance(0.42)) staticCar(world, x, 0.04, -183, 0, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
    if (r.chance(0.42)) staticCar(world, x, 0.04, -145, 2, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
  }
  for (let x = 470; x < 800; x += 22) {
    tree(world, 'palm', x, rz - 9.5, r.range(0.9, 1.2), 0);
    if (x < 540 || x > 786) tree(world, 'palm', x, rz + 9.5, r.range(0.9, 1.2), 0);
  }
  for (let x = 480; x < 800; x += 44) {
    b.cyl(x, 0, rz + 7.5, 0.1, 7, 0x2c3036, { seg: 6, mat: 'metal', solid: true });
    b.box(x, 6.9, rz + 6.3, 0.34, 0.12, 2.4, 0x30343a);
    b.box(x, 6.86, rz + 5.3, 0.26, 0.04, 0.6, hdr(0xffd7a0, 3.2), { mat: 'night' });
    lightPool(b, x, 0.06, rz + 3, 11, 0xffc27a, 0.36);
  }
  bench(world, 590, 0.03, -122.6, 0);
  bench(world, 700, 0.03, -122.6, 0);
  world.places.planeStand = new THREE.Vector3(A.plane.x, 0, A.plane.z);
  world.places.terminal = new THREE.Vector3(T.x, 0, tz - T.d / 2 - 8);
}
