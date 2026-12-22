import * as THREE from 'three';
import { RAIL, RAIL_LEN, PLATFORM_Y, STATIONS, CAUSEWAY, ROUTE9, railAt } from './layout.js';
import { hdr } from '../core/util.js';
import { sign, bench, lightPool } from './props.js';

/** Sweep a closed cross-section [left, up] (counter-clockwise seen from ahead) along track samples. */
function sweep(b, profile, samples, color, mat) {
  const pos = [], nor = [];
  const P = (s, l, y) => [s.x + s.tz * l, RAIL.y + y, s.z - s.tx * l];
  for (let i = 0; i < samples.length - 1; i++) {
    const s0 = samples[i], s1 = samples[i + 1];
    for (let k = 0; k < profile.length; k++) {
      const [la, ya] = profile[k], [lb, yb] = profile[(k + 1) % profile.length];
      const A0 = P(s0, la, ya), B0 = P(s0, lb, yb), A1 = P(s1, la, ya), B1 = P(s1, lb, yb);
      // outward normal of this strip: the profile edge turned a quarter turn
      const dl = lb - la, dy = yb - ya, n = Math.hypot(dl, dy) || 1;
      const nx = (s0.tz * dy) / n, ny = -dl / n, nz = (-s0.tx * dy) / n;
      pos.push(...A0, ...B0, ...B1, ...A0, ...B1, ...A1);
      for (let q = 0; q < 6; q++) nor.push(nx, ny, nz);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  b.add(g, color, mat);
}

export function buildRail(world) {
  const b = world.b;
  const deck = [[-2.3, 0.45], [-2.3, -0.35], [-0.9, -1.3], [0.9, -1.3], [2.3, -0.35], [2.3, 0.45], [2.1, 0.45], [2.1, 0], [-2.1, 0], [-2.1, 0.45]];
  const railL = [[0.68, 0], [0.82, 0], [0.82, 0.13], [0.68, 0.13]];
  const railR = railL.map(([l, y]) => [-l, y]).reverse();
  const STEP = 9, CHUNK = 6;
  const n = Math.ceil(RAIL_LEN / STEP);
  for (let i = 0; i < n; i += CHUNK) {
    const samples = [];
    for (let k = i; k <= Math.min(i + CHUNK, n); k++) samples.push(railAt((k / n) * RAIL_LEN, {}));
    sweep(b, deck, samples, 0xcbc7be);
    sweep(b, railL, samples, 0x4a4e55, 'metal');
    sweep(b, railR, samples, 0x4a4e55, 'metal');
  }
  // piers
  const p = {};
  for (let s = 18; s < RAIL_LEN; s += 36) {
    railAt(s, p);
    if (Math.abs(p.x - RAIL.x1) < 1 && Math.abs(p.z + 130) < 12) continue; // leave the airport road clear
    if (Math.abs(p.x - RAIL.x0) < 1 && Math.abs(p.z - CAUSEWAY.z) < 12) continue; // and the road to the causeway
    if (p.x > 380 && Math.abs(p.z - ROUTE9.z) < 13) continue; // and Route 9, where it passes under the north-east curve
    const ry = Math.atan2(p.tx, p.tz);
    b.box(p.x, 0, p.z, 1.5, RAIL.y - 1.9, 1.5, 0xbfbbb2, { ry, solid: true });
    b.box(p.x, RAIL.y - 1.9, p.z, 3.4, 0.6, 1.9, 0xb5b1a8, { ry });
  }
  for (const st of STATIONS) buildStation(world, st);
}

function buildStation(world, st) {
  const b = world.b, Y = PLATFORM_Y;
  b.push(st.x, 0, st.z, st.quarter);
  // platform on the city side of the track (local -z), track along local x
  b.box(0, Y - 0.4, -4.1, 48, 0.4, 5, 0xd2cdc3, { solid: true });
  b.box(0, Y, -1.85, 48, 0.012, 0.3, 0xf2c230, { mat: 'mark' });
  for (const x of [-18, -6, 6, 18]) b.box(x, 0, -4.1, 0.9, Y - 0.4, 0.9, 0xbfbbb2, { solid: true });
  // canopy
  for (let x = -22; x <= 22; x += 8.8) b.cyl(x, Y, -6.2, 0.11, 3.5, 0xe9e6df, { seg: 8, mat: 'metal' });
  b.box(0, Y + 3.5, -3.9, 50, 0.2, 6.6, 0xf3f0e8, { rot: [0, 0, 0] });
  b.box(0, Y + 3.42, -7.25, 50, 0.36, 0.12, 0xe2632a);
  b.box(0, Y + 3.42, -3.9, 46, 0.05, 0.35, hdr(0xffe3b8, 2.4), { mat: 'night' });
  lightPool(b, -12, Y + 0.03, -4.1, 9, 0xffd9a0, 0.3);
  lightPool(b, 12, Y + 0.03, -4.1, 9, 0xffd9a0, 0.3);
  // glass balustrade, with a gap for the stair landing
  const rail = (x0, x1) => {
    b.box((x0 + x1) / 2, Y, -6.6, x1 - x0, 1.15, 0.05, 0xa8d4e2, { mat: 'glass' });
    b.box((x0 + x1) / 2, Y + 1.15, -6.6, x1 - x0, 0.05, 0.09, 0x8a8f96, { mat: 'metal' });
    b.collider((x0 + x1) / 2, Y, -6.6, x1 - x0, 1.2, 0.16);
  };
  rail(-24, 14);
  rail(17.2, 24);
  for (const x of [-24, 24]) {
    b.box(x, Y, -4.1, 0.05, 1.15, 5, 0xa8d4e2, { mat: 'glass' });
    b.collider(x, Y, -4.1, 0.16, 1.2, 5);
  }
  // stairs down to the street
  b.box(15.6, Y - 0.4, -7.9, 3.2, 0.4, 2.6, 0xd2cdc3, { solid: true });
  b.box(15.6, 0, -7.9, 0.8, Y - 0.4, 0.8, 0xbfbbb2, { solid: true });
  b.collider(17.3, Y, -7.9, 0.16, 1.2, 2.6);
  b.box(17.3, Y, -7.9, 0.05, 1.15, 2.6, 0xa8d4e2, { mat: 'glass' });
  const run = 0.42, rise = 0.25, steps = Math.round(Y / rise);
  for (let i = 0; i < steps - 1; i++) {
    const top = Y - (i + 1) * rise, x = 14 - (i + 0.5) * run;
    b.box(x, top - 0.22, -7.9, run, 0.22, 2.4, i % 2 ? 0xc6c1b7 : 0xd2cdc3);
    b.collider(x, 0, -7.9, run, top, 2.4);
  }
  const len = steps * run, slope = Math.atan2(Y, len);
  for (const z of [-6.68, -9.12]) {
    b.box(14 - len / 2, Y / 2 + 0.95, z, Math.hypot(len, Y), 0.06, 0.07, 0x8a8f96, { rot: [0, 0, slope], mat: 'metal' });
    b.collider(14 - len / 2, 0, z + (z < -8 ? -0.06 : 0.02), len, Y + 1.1, 0.14);
  }
  b.box(15.6, Y, -9.18, 3.2, 1.15, 0.05, 0xa8d4e2, { mat: 'glass' });
  b.collider(15.6, Y, -9.2, 3.2, 1.2, 0.16);
  // paved forecourt
  b.box(4, 0, -9, 30, 0.03, 12, 0xc9c5bb, { mat: 'decal' });
  // furniture and lettering
  bench(world, -10, Y, -5.9, 0, 0x7a5232);
  bench(world, 6, Y, -5.9, 0, 0x7a5232);
  b.box(-17, Y, -6.1, 1.1, 1.9, 0.7, 0x23395d, { solid: true });
  b.box(-17, Y + 1.0, -5.74, 0.8, 0.6, 0.02, hdr(0x9fe3ff, 1.4), { mat: 'glow' });
  const title = st.name.toUpperCase();
  sign(world, title, 0, Y + 2.72, -7.33, 11, 1.05, Math.PI, { bg: '#14233b', fg: '#f6efe2', glow: 1.7, track: 0.22 });
  sign(world, title, -12, Y + 2.9, -6.45, 6, 0.6, 0, { bg: '#14233b', fg: '#f6efe2', glow: 1.5, track: 0.22 });
  sign(world, 'SKYLINE', 12, Y + 2.9, -6.45, 4.2, 0.6, 0, { bg: '#e2632a', fg: '#14233b', glow: 1.5, track: 0.3, weight: 800 });
  st.platform = b.toWorld(0, Y, -4.2);
  st.yaw = b.yaw(Math.PI);
  b.pop();
}
