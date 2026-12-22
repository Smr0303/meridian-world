import * as THREE from 'three';
import { AIRPORT2 } from './layout.js';
import { hdr } from '../core/util.js';
import { windowBox } from './city.js';
import { tree, sign, lightPool, bench, lampPost } from './props.js';
import { staticCar, CAR_STYLES, CAR_COLORS } from '../entities/car.js';
import { Builder } from '../core/builder.js';

const TARMAC = 0x2f3237, TAXI = 0x474a50, APRON = 0x9f9c95, WHITE = 0xf2efe8, YELLOW = 0xf2c230;

/** Marisol Field: one runway, a small terminal, a hangar and a stand for a light aircraft, north of Marisol. */
export function buildAirfield(world) {
  // a small place: one mesh for each material, not one for each 220 m square
  const shared = world.b;
  world.b = new Builder(world.physics, world.materials, { chunked: false });
  world.signRange = 100;
  field(world);
  world.b.build(world.scene);
  world.b = shared;
  world.signRange = 0;
}

function field(world) {
  const b = world.b, r = world.rnd, A = AIRPORT2, R = A.runway, P = world.places;
  const flat = (x0, x1, z0, z1, color, mat = 'decal', y = 0.03) => b.box((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, 0.015, z1 - z0, color, { mat });

  // ---- runway 09/27
  const rz0 = R.z - R.w / 2, rz1 = R.z + R.w / 2;
  flat(R.x0, R.x1, rz0, rz1, TARMAC);
  for (let x = R.x0 + 70; x < R.x1 - 70; x += 50) flat(x, x + 30, R.z - 0.45, R.z + 0.45, WHITE, 'mark', 0.045);
  for (const s of [-1, 1]) flat(R.x0 + 4, R.x1 - 4, R.z + s * (R.w / 2 - 1.2) - 0.3, R.z + s * (R.w / 2 - 1.2) + 0.3, WHITE, 'mark', 0.045);
  for (const [x0, dir] of [[R.x0 + 8, 1], [R.x1 - 8, -1]]) {
    for (let k = -4; k <= 4; k++) if (k) flat(Math.min(x0, x0 + dir * 26), Math.max(x0, x0 + dir * 26), R.z + k * 3.2 - 0.9, R.z + k * 3.2 + 0.9, WHITE, 'mark', 0.045);
  }
  sign(world, '09', R.x0 + 52, 0.07, R.z, 16, 9, -Math.PI / 2, { flat: true, fg: '#f2efe8', weight: 700, glow: 0.5 });
  sign(world, '27', R.x1 - 52, 0.07, R.z, 16, 9, Math.PI / 2, { flat: true, fg: '#f2efe8', weight: 700, glow: 0.5 });
  for (let x = R.x0; x <= R.x1; x += 40) {
    for (const s of [-1, 1]) {
      b.cyl(x, 0, R.z + s * (R.w / 2 + 1.5), 0.08, 0.3, 0x30343b, { seg: 5 });
      b.ball(x, 0.4, R.z + s * (R.w / 2 + 1.5), 0.22, hdr(0xfff3d6, 4), { mat: 'night', detail: 0 });
    }
  }
  for (let k = -5; k <= 5; k++) {
    b.ball(R.x0 - 2, 0.35, R.z + k * 3, 0.2, hdr(0x40ff80, 4), { mat: 'night', detail: 0 });
    b.ball(R.x1 + 2, 0.35, R.z + k * 3, 0.2, hdr(0xff3524, 4), { mat: 'night', detail: 0 });
  }
  // the stand at the west end, in line with the runway
  flat(R.x0 - 46, R.x0, rz0, rz1, APRON);
  flat(R.x0 - 40, R.x0, R.z - 0.15, R.z + 0.15, YELLOW, 'mark', 0.045);
  sign(world, 'STAND 1', A.plane.x, 0.07, R.z + 12, 9, 1.5, -Math.PI / 2, { flat: true, fg: '#f2c230', weight: 700, glow: 0.4 });

  // ---- taxiway, links and apron
  const tz0 = A.taxi.z - A.taxi.w / 2, tz1 = A.taxi.z + A.taxi.w / 2;
  flat(R.x0, R.x1, tz0, tz1, TAXI);
  flat(R.x0 + 4, R.x1 - 4, A.taxi.z - 0.15, A.taxi.z + 0.15, YELLOW, 'mark', 0.045);
  for (const x of [R.x0 + 16, -1100, R.x1 - 16]) {
    flat(x - 8, x + 8, rz1, tz0, TAXI);
    flat(x - 0.15, x + 0.15, rz1, tz0, YELLOW, 'mark', 0.045);
  }
  for (let x = R.x0; x <= R.x1; x += 40) {
    b.ball(x, 0.3, tz0 - 1, 0.16, hdr(0x3a7dff, 4), { mat: 'night', detail: 0 });
    b.ball(x, 0.3, tz1 + 1, 0.16, hdr(0x3a7dff, 4), { mat: 'night', detail: 0 });
  }
  const T = A.terminal, tz = T.z, half = T.w / 2;
  flat(-1190, -940, tz1, tz - T.d / 2 - 2, APRON);
  for (const x of [-1060, -1000]) flat(x - 0.2, x + 0.2, tz1 + 6, tz - T.d / 2 - 8, YELLOW, 'mark', 0.045);

  // ---- terminal: the airside is north, the road side south
  windowBox(world, T.x, 0.03, tz, T.w, 7.6, T.d, 'curtain', 0xe8f1f6);
  b.box(T.x, 8.0, tz, T.w + 8, 0.5, T.d + 12, WHITE, { rot: [-0.03, 0, 0] });
  for (let x = T.x - half + 4; x <= T.x + half - 3; x += 13) b.box(x, 0, tz + T.d / 2 + 5, 0.5, 8.2, 0.5, WHITE, { solid: true });
  b.box(T.x, 3.4, tz + T.d / 2 + 2.8, T.w - 14, 0.25, 5, 0x30343b);
  for (let x = T.x - 20; x <= T.x + 20; x += 20) lightPool(b, x, 0.2, tz + T.d / 2 + 3.4, 7, 0xffd9a0, 0.45);
  sign(world, 'MARISOL FIELD', T.x, 9.8, tz + T.d / 2 + 6.2, 34, 2.0, 0, { fg: '#ff9a5a', track: 0.3, glow: 2.8, weight: 500 });
  sign(world, 'MARISOL FIELD', T.x, 9.8, tz - T.d / 2 - 6.2, 34, 2.0, Math.PI, { fg: '#ff9a5a', track: 0.3, glow: 2.8, weight: 500 });
  sign(world, 'DEPARTURES · ARRIVALS', T.x, 4.3, tz + T.d / 2 + 5.4, 16, 1.0, 0, { bg: '#14233b', fg: '#f6efe2', track: 0.2, glow: 1.5 });
  world.lights.push({ pos: new THREE.Vector3(T.x, 3.2, tz + T.d / 2 + 4), color: 0xffe2c0, intensity: 30, range: 20, day: 0.3 });
  bench(world, T.x - 12, 0.03, tz + T.d / 2 + 7.6, 0);
  bench(world, T.x + 12, 0.03, tz + T.d / 2 + 7.6, 0, 0x8a5a36, true);
  world.standers.push({ pos: new THREE.Vector3(T.x + 4, 0, tz + T.d / 2 + 4.2), yaw: 0 });
  world.walkLoops.push({ y: 0, pts: [{ x: T.x - half + 4, z: tz + T.d / 2 + 8.6 }, { x: T.x + half - 4, z: tz + T.d / 2 + 8.6 }, { x: T.x + half - 4, z: tz + T.d / 2 + 10 }, { x: T.x - half + 4, z: tz + T.d / 2 + 10 }] });

  // ---- hangar and tower
  const hx = -1150, hz = tz - 14;
  b.box(hx, 0, hz, 40, 11, 28, 0xc9ccd0, { solid: true });
  const roof = new THREE.CylinderGeometry(20.6, 20.6, 28.6, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
  b.geom(roof, hx, 11, hz, 0xdfe2e6, { scale: [1, 0.3, 1] });
  b.box(hx, 0, hz - 14.1, 31, 9, 0.2, 0x8a9199);
  for (let i = -3; i <= 3; i++) b.box(hx + i * 4.2, 0, hz - 14.25, 0.12, 9, 0.1, 0x6b727a);
  sign(world, 'HANGAR', hx, 10, hz - 14.3, 9, 1.3, Math.PI, { fg: '#23395d', weight: 700, track: 0.25, glow: 0.4 });
  lightPool(b, hx, 0.06, hz - 20, 13, 0xffd9a0, 0.35);
  const cx = -932, cz = tz - 24;
  b.cyl(cx, 0, cz, 2.4, 17, 0xe9e6df, { seg: 10, top: 1.9, solid: true });
  b.cyl(cx, 17, cz, 3.2, 0.9, 0xd9d6cf, { seg: 10, top: 4.6 });
  b.cyl(cx, 17.9, cz, 4.6, 2.8, 0x1b2733, { seg: 10, top: 5.0, mat: 'darkglass' });
  b.cyl(cx, 18.2, cz, 4.8, 2.0, hdr(0x8fd0ff, 0.35), { seg: 10, top: 5.1, mat: 'night' });
  b.cyl(cx, 20.7, cz, 5.3, 0.4, WHITE, { seg: 10 });
  b.ball(cx, 22.4, cz, 0.36, hdr(0xff3524, 5), { mat: 'night', detail: 0 });
  // windsock
  b.cyl(R.x0 + 30, 0, R.z + 34, 0.07, 6, 0xdfe2e6, { seg: 6 });
  const sock = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.6, 8).rotateZ(Math.PI / 2).translate(1.3, 0, 0), new THREE.MeshStandardMaterial({ color: 0xe2632a, roughness: 0.8 }));
  sock.position.set(R.x0 + 30, 6, R.z + 34);
  world.scene.add(sock);
  world.tick.push((dt, t) => (sock.rotation.y = 0.3 * Math.sin(t * 0.7) + 0.1 * Math.sin(t * 2.3)));

  // ---- landside: a car park between the terminal and Airfield Road
  const road = A.road, pz0 = tz + T.d / 2 + 13, pz1 = road.z - 6;
  flat(T.x - 44, T.x + 44, pz0, pz1, 0x45484e);
  for (let x = T.x - 40; x <= T.x + 40.1; x += 3.1) {
    flat(x - 0.07, x + 0.07, pz0 + 1.5, pz0 + 7.5, WHITE, 'mark', 0.045);
    flat(x - 0.07, x + 0.07, pz1 - 8.5, pz1 - 2.5, WHITE, 'mark', 0.045);
  }
  for (let x = T.x - 38.45; x < T.x + 40; x += 3.1) {
    if (r.chance(0.4)) staticCar(world, x, 0.04, pz0 + 4.5, 0, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
    if (r.chance(0.4)) staticCar(world, x, 0.04, pz1 - 5.5, 2, r.pick(CAR_STYLES), r.pick(CAR_COLORS));
  }
  for (let x = road.x0 + 14; x < road.x1 - 8; x += 22) tree(world, 'palm', x, road.z - 9.5, r.range(0.95, 1.25), 0);
  for (const x of [T.x - 46, T.x + 46]) lampPost(world, x, 0, (pz0 + pz1) / 2, 5);
  P.field2 = new THREE.Vector3(T.x, 0, tz + T.d / 2 + 9);
  P.planeStand2 = new THREE.Vector3(A.plane.x, 0, A.plane.z);
  P.field2Apron = new THREE.Vector3(-1030, 0, A.taxi.z + 20);
  (world.pins ||= []).push(['Marisol Field', T.x, tz]);
}
