import * as THREE from 'three';
import { Builder } from '../core/builder.js';
import { hdr, damp } from '../core/util.js';
import { RAIL_LEN, PLATFORM_Y, STATIONS, railAt } from '../world/layout.js';

const CAR = 15.6, GAP = 0.7, PITCH = CAR + GAP, VMAX = 25;
const DOORS = [-3.9, 3.9];

function buildCar(materials, end) {
  const g = new THREE.Group();
  const b = new Builder(null, materials, { chunked: false });
  const white = 0xf1eee8, trim = 0xe2632a, floor = 0x484d55, fabric = 0x2a7f86, h = CAR / 2;
  b.box(0, -0.12, 0, 2.9, 0.12, CAR, floor);
  b.box(0, -0.52, 0, 2.4, 0.4, CAR - 1.4, 0x25282d);
  for (const z of [-5, 5]) b.box(0, -0.62, z, 2.1, 0.3, 2.6, 0x1b1d21);
  b.box(0, 2.5, 0, 2.9, 0.2, CAR, white, { mat: 'paint' });
  b.box(0, 2.7, 0, 2.2, 0.14, CAR - 2, 0xd9d6cf);
  b.box(0, 2.46, 0, 0.34, 0.035, CAR - 1.6, hdr(0xfff1d8, 1.7), { mat: 'glow' });
  // walls: the +x side faces the platform and has the doorways
  for (const sx of [-1, 1]) {
    const spans = sx > 0 ? [[-h, DOORS[0] - 0.65], [DOORS[0] + 0.65, DOORS[1] - 0.65], [DOORS[1] + 0.65, h]] : [[-h, h]];
    for (const [a, c] of spans) {
      const mid = (a + c) / 2, len = c - a;
      b.box(sx * 1.41, 0, mid, 0.08, 0.95, len, white, { mat: 'paint' });
      b.box(sx * 1.46, 0.56, mid, 0.02, 0.2, len, trim);
      b.box(sx * 1.41, 2.15, mid, 0.08, 0.35, len, white, { mat: 'paint' });
      b.box(sx * 1.41, 0.95, mid, 0.03, 1.2, len, 0x9fcfe0, { mat: 'glass' });
      for (let z = a; z <= c + 0.01; z += len / Math.max(1, Math.round(len / 2.6))) b.box(sx * 1.41, 0.95, z, 0.09, 1.2, 0.22, white, { mat: 'paint' });
      // bench seats facing the aisle
      b.box(sx * 1.08, 0.36, mid, 0.5, 0.09, len - 0.5, fabric);
      b.box(sx * 1.32, 0.45, mid, 0.08, 0.5, len - 0.5, fabric);
      b.box(sx * 1.08, 0, mid, 0.42, 0.36, len - 0.7, 0x30343b);
    }
  }
  for (const z of DOORS) for (const dz of [-0.75, 0.75]) b.cyl(0.95, 0, z + dz, 0.022, 2.46, 0xc9ced6, { seg: 6, mat: 'metal' });
  // end walls with a walk-through opening
  for (const sz of [-1, 1]) {
    if (end === sz) continue;
    for (const sx of [-1, 1]) b.box(sx * 1.0, 0, sz * (h - 0.04), 0.9, 2.5, 0.08, white, { mat: 'paint' });
    b.box(0, 2.05, sz * (h - 0.04), 1.1, 0.45, 0.08, white, { mat: 'paint' });
  }
  if (end) {
    // a raked nose with a wide windscreen
    const sh = new THREE.Shape([[0, -0.4], [2.5, -0.4], [2.9, 0.25], [2.2, 1.35], [1.0, 2.35], [0, 2.7]].map(([z, y]) => new THREE.Vector2(z, y)));
    const nose = new THREE.ExtrudeGeometry(sh, { depth: 2.66, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 2 });
    nose.translate(0, 0, -1.33);
    nose.rotateY(-Math.PI / 2);
    b.geom(nose, 0, 0, end * h, white, { mat: 'paint', ry: end > 0 ? 0 : Math.PI });
    b.box(0, 1.2, end * (h + 1.72), 2.3, 1.25, 0.06, 0x10151c, { mat: 'darkglass', rot: [end * -0.83, 0, 0] });
    b.box(0, 0.5, end * (h + 2.95), 2.3, 0.14, 0.1, trim);
    const lamp = end > 0 ? 'headlight' : 'taillight';
    for (const sx of [-1, 1]) b.box(sx * 0.95, 0.2, end * (h + 2.98), 0.4, 0.14, 0.08, 0xffffff, { mat: lamp });
  }
  b.build(g);
  // sliding door leaves on the platform side
  const leaves = [];
  const leafGeo = new THREE.BoxGeometry(0.05, 2.12, 1.32);
  for (const z of DOORS) {
    const leaf = new THREE.Mesh(leafGeo, materials.paint.material);
    leaf.geometry = leafGeo;
    leaf.position.set(1.43, 1.06, z);
    leaf.userData.z = z;
    g.add(leaf);
    leaves.push(leaf);
  }
  return { g, leaves };
}

const _a = {}, _b = {};

/** The Skyline: a three-car train circling the island, stopping at every station. */
export class Train {
  constructor(world) {
    this.world = world;
    const leafColor = new THREE.BufferAttribute(new Float32Array(24 * 3).fill(0.82), 3);
    this.cars = [1, 0, -1].map((end) => {
      const c = buildCar(world.materials, end);
      for (const l of c.leaves) l.geometry.setAttribute('color', leafColor);
      world.scene.add(c.g);
      return c;
    });
    this.s = STATIONS[3].s - 400;
    this.v = VMAX;
    this.next = 3;
    this.state = 'run';
    this.timer = 0;
    this.door = 0;
    this.seat = new THREE.Group();
    this.seat.position.set(-1.05, 0.02, 1.4);
    this.seat.rotation.y = Math.PI / 2; // face across the aisle, toward the city
    this.cars[0].g.add(this.seat);
    this.pos = this.cars[1].g.position;
    this.yaw = 0;
    this.update(0);
  }

  /** The station the train is standing at with its doors open, if any. */
  get docked() {
    return this.state === 'dwell' && this.door > 0.7 ? STATIONS[this.next] : null;
  }

  get nextStop() {
    return STATIONS[this.state === 'dwell' ? (this.next + 1) % STATIONS.length : this.next];
  }

  /** Jump to a point on the loop (used by the opening film). */
  warp(s, v = VMAX) {
    this.s = s;
    this.v = v;
    this.state = 'run';
    this.door = 0;
    let best = 0, bd = Infinity;
    STATIONS.forEach((st, i) => {
      const d = (((st.s - s) % RAIL_LEN) + RAIL_LEN) % RAIL_LEN;
      if (d < bd) { bd = d; best = i; }
    });
    this.next = best;
  }

  update(dt) {
    if (this.state === 'run') {
      const d = (((STATIONS[this.next].s - this.s) % RAIL_LEN) + RAIL_LEN) % RAIL_LEN;
      const want = Math.min(VMAX, Math.sqrt(2 * 1.25 * d) + 0.4);
      this.v = want < this.v ? want : Math.min(want, this.v + 1.5 * dt);
      this.s += this.v * dt;
      if (d < 0.35 || this.v * dt >= d) {
        this.s = STATIONS[this.next].s;
        this.v = 0;
        this.state = 'dwell';
        this.timer = 11;
      }
      this.door = damp(this.door, 0, 5, dt);
    } else {
      this.timer -= dt;
      this.door = damp(this.door, this.timer > 1.6 && this.timer < 10.4 ? 1 : 0, 4, dt);
      if (this.timer <= 0) {
        this.state = 'run';
        this.next = (this.next + 1) % STATIONS.length;
      }
    }
    this.cars.forEach((c, i) => {
      const s = this.s + (1 - i) * PITCH;
      railAt(s + 5.2, _a);
      railAt(s - 5.2, _b);
      c.g.position.set((_a.x + _b.x) / 2, PLATFORM_Y, (_a.z + _b.z) / 2);
      c.g.rotation.y = Math.atan2(_a.x - _b.x, _a.z - _b.z);
      for (const l of c.leaves) l.position.z = l.userData.z + this.door * 1.3 * Math.sign(l.userData.z);
    });
    this.yaw = this.cars[1].g.rotation.y;
  }
}
