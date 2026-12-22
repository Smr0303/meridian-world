import * as THREE from 'three';
import { Builder } from '../core/builder.js';
import { TREE_SHAPES } from '../world/props.js';
import { heightAt } from '../world/terrain.js';
import { SEA, CURB, onOpenRoad } from '../world/layout.js';
import { clamp, hdr } from '../core/util.js';

const CELL = 6;
const key = (x, z) => (Math.floor(x / CELL) + 8192) * 16384 + (Math.floor(z / CELL) + 8192);
// how each kind behaves when a car meets it: the speed it takes (m/s), how much of the car's way
// it keeps, whether it tips over at its foot or is thrown, and how far it reaches from its centre
const KINDS = {
  lamp: { need: 8, slow: 0.86, mode: 'tip', r: 0.22, metal: true },
  post: { need: 6, slow: 0.9, mode: 'tip', r: 0.14, metal: true },
  palm: { need: 9, slow: 0.8, mode: 'tip', r: 0.3, leaves: 0x4bab52 },
  cypress: { need: 9, slow: 0.82, mode: 'tip', r: 0.3, leaves: 0x2f6e3c },
  snag: { need: 6, slow: 0.88, mode: 'tip', r: 0.25 },
  cactus: { need: 4, slow: 0.93, mode: 'tip', r: 0.3, leaves: 0x5f8f4c },
  bench: { need: 5, slow: 0.9, mode: 'fly', r: 0.8, mid: 0.45, rest: 0.3 },
  hydrant: { need: 3, slow: 0.93, mode: 'fly', r: 0.22, mid: 0.35, rest: 0.16, metal: true },
  bin: { need: 3, slow: 0.95, mode: 'fly', r: 0.32, mid: 0.45, rest: 0.3 },
  fence: { need: 4, slow: 0.93, mode: 'fly', r: 0.15, mid: 0.55, rest: 0.1 },
  pump: { need: 9, slow: 0.7, mode: 'blow', r: 0.45 },
};
const TREES = ['palm', 'cypress', 'snag', 'cactus'];
const BACK = 45; // seconds before something knocked down may be put back, once nobody can see it
const REBUILD = 180; // the same for the fuel station
const DEBRIS = 64, DROPS = 260;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color();

/**
 * Street furniture that gives way: lamp posts, park lamps, benches, palms, hydrants, bins and
 * fences go over when a fast car hits them or a blast goes off near them; the pumps at Fuel & Go go
 * up in a chain of explosions. What falls lies where it fell and is put back once it has been out of
 * sight for a while. Also the loose pieces that fly out of explosions, and the water from a broken
 * hydrant.
 *
 * The world's own merged geometry for each lamp, bench and pump is found once at the start, and
 * hidden by folding its triangles to nothing while a stand-in lies on the ground.
 */
export class Breakables {
  constructor(game) {
    const g = (this.g = game), w = g.world;
    this.list = [];
    this.grid = new Map();
    this.falling = []; // stand-ins in motion
    this.down = []; // everything knocked over, waiting to be put back
    this.stations = [];
    this.fountains = [];
    this.clock = 0;
    const M = w.materials;
    this.M = M;
    // ---- what the world already has: road lamps and fuel pumps by their collision boxes, the rest as recorded when built
    this.findStatic();
    for (const t of w.trees) if (TREES.includes(t.kind) && t.mesh && t.box) this.add({ kind: t.kind, x: t.x, y: t.y, z: t.z, tree: t, box: t.box, h: 6 * t.s });
    // ---- what this adds: hydrants and bins along the city streets, rail fences along the country roads
    this.shapes = this.makeShapes();
    this.furnish();
    // ---- pieces thrown out of explosions, and water
    this.debrisInit();
    this.waterInit();
    this.restT = 0;
  }

  // ---------------------------------------------------------------- finding things
  add(rec) {
    Object.assign(rec, KINDS[rec.kind], rec);
    rec.down = false;
    rec.t = 0;
    this.list.push(rec);
    const k = key(rec.x, rec.z);
    if (!this.grid.has(k)) this.grid.set(k, []);
    this.grid.get(k).push(rec);
    return rec;
  }

  /** Call fn for every record in the cells around (x, z) within `reach`. */
  near(x, z, reach, fn) {
    const c0 = Math.floor((x - reach) / CELL), c1 = Math.floor((x + reach) / CELL), r0 = Math.floor((z - reach) / CELL), r1 = Math.floor((z + reach) / CELL);
    for (let i = c0; i <= c1; i++) for (let j = r0; j <= r1; j++) {
      const arr = this.grid.get((i + 8192) * 16384 + (j + 8192));
      if (arr) for (const r of arr) fn(r);
    }
  }

  /** The lamps along the roads and the pumps at the fuel station, and the merged triangles that draw them. */
  findStatic() {
    const g = this.g, w = g.world, ph = w.physics, fuel = w.places.fuel;
    const seen = new Set(), shaped = [];
    for (const arr of ph.cells.values()) for (const b of arr) {
      if (seen.has(b)) continue;
      seen.add(b);
      const wx = b.x1 - b.x0, wz = b.z1 - b.z0, h = b.y1 - b.y0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
      if (Math.abs(wx - 0.3) < 0.01 && Math.abs(wz - 0.3) < 0.01 && Math.abs(h - 4) < 0.01) {
        // a road lamp: a pole 6.6 m tall, an arm along one axis and a lamp head at its end
        const y0 = b.y0, top = y0 + 6.62;
        const inside = (px, py, pz) => {
          const dx = px - x, dz = pz - z;
          if (py < y0 - 0.02 || py > top + 0.15) return false;
          if (py <= top && dx * dx + dz * dz <= 0.0256) return true;
          return py >= y0 + 6.25 && ((Math.abs(dz) <= 0.42 && Math.abs(dx) <= 2.45) || (Math.abs(dx) <= 0.42 && Math.abs(dz) <= 2.45));
        };
        shaped.push(this.add({ kind: 'lamp', x, y: y0, z, box: b, h: 6.6, inside, ax: 0, az: 0 }));
      } else if (fuel && Math.abs(h - 1.6) < 0.01 && Math.hypot(x - fuel.x, z - fuel.z) < 30 && ((Math.abs(wx - 0.7) < 0.01 && Math.abs(wz - 0.5) < 0.01) || (Math.abs(wx - 0.5) < 0.01 && Math.abs(wz - 0.7) < 0.01))) {
        const inside = (px, py, pz) => px >= b.x0 - 0.06 && px <= b.x1 + 0.06 && pz >= b.z0 - 0.06 && pz <= b.z1 + 0.06 && py >= b.y0 - 0.02 && py <= b.y1 + 0.05;
        shaped.push(this.add({ kind: 'pump', x, y: b.y0, z, box: b, hp: 45, inside }));
      }
    }
    for (const r of w.breakables || []) {
      const p = r.pos;
      if (r.kind === 'post') {
        const y0 = p.y, h = r.h;
        const inside = (px, py, pz) => {
          const d = Math.hypot(px - p.x, pz - p.z);
          return py >= y0 - 0.02 && ((d <= 0.1 && py <= y0 + h + 0.02) || (d <= 0.3 && py >= y0 + h - 0.12 && py <= y0 + h + 0.45));
        };
        shaped.push(this.add({ kind: 'post', x: p.x, y: y0, z: p.z, box: r.box, h, color: r.color, inside, built: r }));
      } else if (r.kind === 'bench') {
        const c = Math.cos(r.yaw), s = Math.sin(r.yaw);
        const inside = (px, py, pz) => {
          const dx = px - p.x, dz = pz - p.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
          return Math.abs(lx) <= 0.9 && Math.abs(lz) <= 0.42 && py >= p.y - 0.02 && py <= p.y + 1.0;
        };
        shaped.push(this.add({ kind: 'bench', x: p.x, y: p.y, z: p.z, yaw: r.yaw, color: r.color, box: r.box, inside, built: r }));
      }
    }
    // every merged mesh in the world: a triangle belongs to whatever wholly contains it
    const t0 = performance.now(), sgrid = new Map();
    for (const r of shaped) {
      r.parts = [];
      const k = key(r.x, r.z);
      for (const kk of [k, k - 16384, k + 16384, k - 1, k + 1, k - 16385, k - 16383, k + 16383, k + 16385]) {
        if (!sgrid.has(kk)) sgrid.set(kk, []);
        sgrid.get(kk).push(r);
      }
    }
    w.scene.traverse((o) => {
      if (!o.isMesh || o.matrixAutoUpdate || o.isInstancedMesh || o.geometry.index || !o.geometry.attributes.color) return;
      const attr = o.geometry.attributes.position, a = attr.array;
      let found = null;
      for (let i = 0; i < a.length; i += 9) {
        const arr = sgrid.get(key(a[i], a[i + 2]));
        if (!arr) continue;
        for (const r of arr) {
          if (!r.inside(a[i], a[i + 1], a[i + 2]) || !r.inside(a[i + 3], a[i + 4], a[i + 5]) || !r.inside(a[i + 6], a[i + 7], a[i + 8])) continue;
          found ||= new Map();
          if (!found.has(r)) found.set(r, []);
          found.get(r).push(i);
          if (r.kind === 'lamp' && a[i + 1] > r.y + 6.2) { r.ax += a[i] - r.x; r.az += a[i + 2] - r.z; }
          break;
        }
      }
      if (found) for (const [r, starts] of found) r.parts.push({ attr, starts: Int32Array.from(starts), lo: starts[0], hi: starts[starts.length - 1] + 9 });
    });
    // a pole with no arm was not a lamp after all; one with nothing found is left alone
    for (const r of shaped) {
      if (r.kind === 'lamp') {
        const L = Math.hypot(r.ax, r.az);
        if (!r.parts.length || L < 0.01) { r.gone = true; continue; }
        if (Math.abs(r.ax) > Math.abs(r.az)) { r.ax = Math.sign(r.ax); r.az = 0; } else { r.az = Math.sign(r.az); r.ax = 0; }
      } else if (!r.parts.length) r.gone = true;
      delete r.inside;
    }
    this.list = this.list.filter((r) => !r.gone);
    for (const [k, arr] of this.grid) this.grid.set(k, arr.filter((r) => !r.gone));
    this.scanMs = Math.round(performance.now() - t0);
    // the pumps make one station, which goes up as one
    const pumps = this.list.filter((r) => r.kind === 'pump');
    if (pumps.length) {
      const st = { pumps, x: fuel.x, z: fuel.z + 9, y: pumps[0].y, state: 'ok', t: 0, queue: [] };
      for (const p of pumps) p.station = st;
      this.stations.push(st);
    }
  }

  /** Fold a thing's world triangles to nothing, or give them back. */
  fold(r, hide) {
    for (const p of r.parts) {
      const a = p.attr.array;
      if (hide) {
        p.saved ||= new Float32Array(p.starts.length * 9);
        p.starts.forEach((s, k) => {
          p.saved.set(a.subarray(s, s + 9), k * 9);
          a[s + 3] = a[s + 6] = a[s];
          a[s + 4] = a[s + 7] = a[s + 1];
          a[s + 5] = a[s + 8] = a[s + 2];
        });
      } else p.starts.forEach((s, k) => a.set(p.saved.subarray(k * 9, k * 9 + 9), s));
      p.attr.addUpdateRange(p.lo, p.hi - p.lo);
      p.attr.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------- what this adds to the streets
  makeShapes() {
    const M = this.M, make = (fn) => {
      const b = new Builder(null, M, { chunked: false });
      fn(b);
      const meshes = b.build(new THREE.Group());
      return { geo: meshes[0].geometry, mat: meshes[0].material };
    };
    return {
      hydrant: make((b) => {
        const red = 0xb3261e;
        b.cyl(0, 0, 0, 0.17, 0.1, 0x7d1a15, { seg: 8, mat: 'paint' });
        b.cyl(0, 0.1, 0, 0.12, 0.5, red, { seg: 8, mat: 'paint' });
        b.ball(0, 0.62, 0, 0.13, red, { detail: 0, mat: 'paint', scale: [1, 0.8, 1] });
        b.cyl(0, 0.7, 0, 0.035, 0.08, 0xd9c27a, { seg: 6, mat: 'paint' });
        b.cyl(0, 0.38, 0, 0.05, 0.42, 0xd9c27a, { seg: 6, mat: 'paint', rot: [0, 0, Math.PI / 2] });
        b.cyl(0, 0.38, 0, 0.065, 0.16, red, { seg: 6, mat: 'paint', rot: [Math.PI / 2, 0, 0] });
      }),
      bin: make((b) => {
        b.cyl(0, 0, 0, 0.27, 0.86, 0x2f4a3a, { seg: 10, mat: 'gloss', top: 0.29 });
        b.cyl(0, 0.86, 0, 0.31, 0.06, 0x1c2a22, { seg: 10, mat: 'gloss' });
        b.cyl(0, 0.9, 0, 0.2, 0.02, 0x0c0d0e, { seg: 10, mat: 'gloss' });
        b.box(0, 0.5, 0.28, 0.18, 0.12, 0.02, 0xe9e4d8, { mat: 'gloss' });
      }),
      fence: make((b) => {
        const wood = 0x8b6b4a;
        for (const x of [-1.95, 1.95]) b.box(x, 0, 0, 0.13, 1.15, 0.13, 0x7a5c3e);
        for (const y of [0.35, 0.66, 0.97]) b.box(0, y, 0.07, 4.0, 0.1, 0.05, wood);
      }),
    };
  }

  /** Hydrants and bins on the city pavements, and short runs of rail fence beside the country roads. */
  furnish() {
    const g = this.g, w = g.world, ph = w.physics, E = g.graph.edges, put = { hydrant: [], bin: [], fence: [] };
    const clear = (x, z, r) => !ph.query(x - r, z - r, x + r, z + r).some((b) => b.y1 > CURB + 0.25 && b.y0 < 2.2);
    const spot = (kind, x, z, yaw, y) => {
      if (!clear(x, z, kind === 'fence' ? 0.4 : 0.7)) return false;
      put[kind].push({ x, y, z, yaw });
      return true;
    };
    for (const e of E) {
      const [a, c] = e, L = Math.hypot(c.x - a.x, c.z - a.z);
      if (L < 70) continue;
      const ux = (c.x - a.x) / L, uz = (c.z - a.z) / L, nx = -uz, nz = ux;
      if (!e.kind) {
        // a city street: a hydrant near one end on one side, a bin near the other end on the other
        for (const [kind, s0, side, out] of [['hydrant', 37, -1, 7.5], ['bin', L - 43, 1, 7.7], ['hydrant', L * 0.5 + 9, 1, 7.5], ['bin', L * 0.5 - 6, -1, 7.7]]) {
          if (L < 120 && s0 > 40 && s0 < L - 46) continue;
          for (let k = 0; k < 4; k++) {
            const s = s0 + k * 3.5, x = a.x + ux * s + nx * side * out, z = a.z + uz * s + nz * side * out, y = ph.groundAt(x, z, 1);
            if (y < CURB - 0.05 || y > CURB + 0.3) continue;
            if (spot(kind, x, z, Math.atan2(-uz, ux), y)) break;
          }
        }
      } else if (e.kind === 'open' && (Math.abs(ux) > 0.995 || Math.abs(uz) > 0.995)) {
        // a run of fence now and then beside the open road
        for (let s = 70, k = 0; s < L - 70; s += 170, k++) {
          const side = k % 2 ? 1 : -1, off = 6.5 + 4.2;
          for (let n = 0; n < 7; n++) {
            const ss = s + n * 4, x = a.x + ux * ss + nx * side * off, z = a.z + uz * ss + nz * side * off, y = heightAt(x, z);
            if (y < SEA + 0.8 || onOpenRoad(x, z, 1.5) || Math.abs(heightAt(x + ux * 2, z + uz * 2) - heightAt(x - ux * 2, z - uz * 2)) > 1.2) continue;
            spot('fence', x, z, Math.atan2(-uz, ux), y);
          }
        }
      }
    }
    // one instanced mesh per kind per patch of ground, so those out of view are not drawn; each
    // piece is a record with a solid box of its own
    this.meshes = [];
    for (const kind of ['hydrant', 'bin', 'fence']) {
      const S = this.shapes[kind], patches = new Map();
      for (const p of put[kind]) {
        const k = Math.floor(p.x / 200) + ',' + Math.floor(p.z / 200);
        if (!patches.has(k)) patches.set(k, []);
        patches.get(k).push(p);
      }
      for (const list of patches.values()) {
        const mesh = new THREE.InstancedMesh(S.geo, S.mat, list.length);
        mesh.receiveShadow = true; // too small to be worth a shadow of their own
        list.forEach((p, i) => {
          mesh.setMatrixAt(i, _m.compose(_p.set(p.x, p.y, p.z), _q.setFromAxisAngle(UP, p.yaw), _s.set(1, 1, 1)));
          const half = kind === 'fence' ? [2, 0.12] : kind === 'bin' ? [0.3, 0.3] : [0.18, 0.18];
          const along = Math.abs(Math.cos(p.yaw)) > 0.7, hx = along ? half[0] : half[1], hz = along ? half[1] : half[0];
          const box = ph.addBox(p.x - hx, p.y, p.z - hz, p.x + hx, p.y + (kind === 'fence' ? 1.1 : kind === 'bin' ? 0.9 : 0.72), p.z + hz);
          this.add({ kind, x: p.x, y: p.y, z: p.z, yaw: p.yaw, box, inst: { mesh, index: i }, ux: Math.cos(p.yaw), uz: -Math.sin(p.yaw) });
        });
        mesh.computeBoundingSphere();
        w.scene.add(mesh);
        this.meshes.push(mesh);
      }
    }
    this.counts = Object.fromEntries(Object.keys(KINDS).map((k) => [k, this.list.filter((r) => r.kind === k).length]));
  }

  // ---------------------------------------------------------------- knocking over
  /** Take the standing thing out of the world and put a stand-in in motion in its place. */
  knock(r, dx, dz, v, flung = false) {
    const g = this.g;
    if (r.down || r.kind === 'pump') return;
    r.down = true;
    r.t = 0;
    if (r.box) r.box.off = true;
    if (r.parts) this.fold(r, true);
    if (r.inst) { r.inst.mesh.setMatrixAt(r.inst.index, ZERO); r.inst.mesh.instanceMatrix.needsUpdate = true; }
    if (r.tree) { r.tree.mesh.setMatrixAt(r.tree.index, ZERO); r.tree.mesh.instanceMatrix.needsUpdate = true; }
    if (r.built) r.built.down = true; // a bench seat cannot be sat on lying in the road
    const obj = this.standIn(r);
    g.world.scene.add(obj);
    const f = { r, obj, dx, dz, t: 0 };
    if (r.mode === 'tip') {
      // it goes over at its foot, in the direction it was struck, the foot pushed along a little
      f.angle = 0;
      f.w = clamp(v / (r.h || 5), 0.4, 3) * (flung ? 1.3 : 0.9);
      f.slide = v * 0.18;
      f.base = new THREE.Vector3(r.x, r.y, r.z);
      f.yaw = obj.quaternion.clone();
    } else {
      // small things are thrown, turning over as they go
      f.pos = new THREE.Vector3(r.x, r.y + r.mid, r.z);
      f.vel = new THREE.Vector3(dx * v * 0.8, (flung ? 4 : 2.2) + v * 0.12, dz * v * 0.8);
      f.axis = new THREE.Vector3(dz, (Math.random() - 0.5) * 0.6, -dx).normalize();
      f.spin = 4 + v * 0.35;
      f.q = obj.quaternion.clone();
      obj.position.copy(f.pos);
    }
    this.falling.push(f);
    this.down.push(r);
    r.fall = f;
    // what it throws off as it goes
    const fx = g.fx, top = r.y + (r.h || 0.8) * 0.9;
    if (r.metal) fx.sparks(r.x, r.y + 0.6, r.z, -dx, 0.4, -dz, 8);
    if (r.leaves) for (let i = 0; i < 14; i++) fx.emit({ x: r.x + (Math.random() - 0.5) * 2, y: top - Math.random() * 1.5, z: r.z + (Math.random() - 0.5) * 2, vx: dx * 2 + (Math.random() - 0.5) * 3, vy: Math.random() * 2, vz: dz * 2 + (Math.random() - 0.5) * 3, life: 1.6 + Math.random(), size: 0.22, r: 0.25, g: 0.5, b: 0.22, a: 0.9, drag: 2.2, lift: -2.5 });
    if (r.kind === 'bench' || r.kind === 'fence') this.debris(r.x, r.y + 0.5, r.z, 3, r.kind === 'fence' ? 0x8b6b4a : r.color || 0x8a5a36, 0.5);
    if (r.kind === 'lamp' || r.kind === 'post') this.debris(r.x + dx * 2, r.y + (r.h || 4), r.z + dz * 2, 3, 0xdfe6ee, 0.3);
    if (r.kind === 'hydrant') this.spout(r);
    const near = Math.hypot(r.x - g.camera.position.x, r.z - g.camera.position.z);
    if (near < 60) g.audio.thud(clamp(0.6 - near / 120, 0.1, 0.5));
  }

  /** A mesh to stand in for a thing while it falls and lies there. Its origin is its foot. */
  standIn(r) {
    const M = this.M, grp = new THREE.Group();
    const build = (fn) => {
      const b = new Builder(null, M, { chunked: false });
      fn(b);
      b.build(grp);
      grp.userData.owned = true; // its geometry is its own, to be thrown away later
    };
    if (r.kind === 'lamp') {
      build((b) => {
        b.cyl(0, 0, 0, 0.1, 6.6, 0x2c3036, { seg: 6, mat: 'metal', top: 0.07 });
        b.box(1.0, 6.47, 0, 2.2, 0.09, 0.1, 0x2c3036, { mat: 'metal' });
        b.box(2.0, 6.35, 0, 0.7, 0.12, 0.34, 0x30343a);
        b.box(2.0, 6.31, 0, 0.6, 0.04, 0.26, 0x77736b); // the lamp is out
      });
      grp.rotation.y = Math.atan2(-r.az, r.ax);
    } else if (r.kind === 'post') {
      build((b) => {
        b.cyl(0, 0, 0, 0.06, r.h, 0x2b2f35, { seg: 6, mat: 'metal' });
        b.ball(0, r.h + 0.16, 0, 0.2, 0xe9e4d6, { detail: 1 });
        b.ball(0, r.h + 0.16, 0, 0.24, 0x8f8a80, { detail: 1 });
      });
    } else if (r.kind === 'bench') {
      const inner = new THREE.Group();
      const b = new Builder(null, M, { chunked: false });
      b.box(0, 0.4, 0, 1.7, 0.07, 0.5, r.color);
      b.box(0, 0.5, -0.24, 1.7, 0.45, 0.06, r.color, { rot: [-0.18, 0, 0] });
      for (const lx of [-0.7, 0.7]) b.box(lx, 0, 0, 0.07, 0.4, 0.45, 0x2b2f35, { mat: 'metal' });
      b.build(inner);
      inner.position.y = -r.mid;
      grp.add(inner);
      grp.userData.owned = true;
      grp.rotation.y = r.yaw;
    } else if (r.tree) {
      const t = r.tree, m = new THREE.Mesh(TREE_SHAPES.geo[t.kind], TREE_SHAPES.mat);
      m.scale.set(t.s, t.s * t.k, t.s);
      m.castShadow = true;
      grp.add(m);
      grp.rotation.y = t.ry;
    } else {
      const S = this.shapes[r.kind], m = new THREE.Mesh(S.geo, S.mat);
      m.position.y = -r.mid;
      m.castShadow = true;
      grp.add(m);
      grp.rotation.y = r.yaw;
    }
    grp.position.set(r.x, r.y, r.z);
    grp.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.userData.noAO = false; } });
    return grp;
  }

  /** Put a thing back where it stood. */
  restore(r) {
    const f = r.fall;
    if (f) {
      this.g.world.scene.remove(f.obj);
      if (f.obj.userData.owned) f.obj.traverse((m) => m.isMesh && m.geometry.dispose());
      const i = this.falling.indexOf(f);
      if (i >= 0) this.falling.splice(i, 1);
      r.fall = null;
    }
    if (r.box) r.box.off = false;
    if (r.parts) this.fold(r, false);
    if (r.inst) {
      r.inst.mesh.setMatrixAt(r.inst.index, _m.compose(_p.set(r.x, r.y, r.z), _q.setFromAxisAngle(UP, r.yaw), _s.set(1, 1, 1)));
      r.inst.mesh.instanceMatrix.needsUpdate = true;
    }
    if (r.tree) {
      const t = r.tree;
      r.tree.mesh.setMatrixAt(t.index, _m.compose(_p.set(t.x, t.y, t.z), _q.setFromAxisAngle(UP, t.ry), _s.set(t.s, t.s * t.k, t.s)));
      r.tree.mesh.instanceMatrix.needsUpdate = true;
    }
    if (r.built) r.built.down = false;
    r.down = false;
    r.t = 0;
  }

  /** Step what is falling or flying. */
  fall(dt) {
    const ph = this.g.world.physics;
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i], r = f.r, o = f.obj;
      f.t += dt;
      if (r.mode === 'tip') {
        if (f.done) continue;
        // a pole going over: the further it leans the faster it goes, until it meets the ground
        const lie = Math.PI / 2 - 0.04;
        f.w += (14 / Math.max(2, r.h || 5)) * Math.sin(f.angle + 0.05) * dt;
        f.angle += f.w * dt;
        if (f.slide > 0) {
          f.base.x += f.dx * f.slide * dt;
          f.base.z += f.dz * f.slide * dt;
          f.slide = Math.max(0, f.slide - 9 * dt);
        }
        if (f.angle >= lie) {
          f.angle = lie;
          if (f.w > 1.2) { f.w *= -0.22; this.g.fx.dust(f.base.x + f.dx * (r.h || 5) * 0.7, f.base.y + 0.2, f.base.z + f.dz * (r.h || 5) * 0.7, 0, 1, 0); }
          else { f.w = 0; if (f.slide <= 0) f.done = true; }
        }
        _a.set(f.dz, 0, -f.dx).normalize();
        o.quaternion.copy(_r.setFromAxisAngle(_a, f.angle)).multiply(f.yaw);
        o.position.copy(f.base);
      } else {
        if (f.done) continue;
        f.vel.y -= 15 * dt;
        f.pos.addScaledVector(f.vel, dt);
        _a.copy(f.axis);
        f.q.premultiply(_r.setFromAxisAngle(_a, f.spin * dt));
        const floor = Math.max(ph.groundAt(f.pos.x, f.pos.z, f.pos.y + 0.3, 0.5), SEA - 0.2);
        if (f.pos.y < floor + r.rest && f.vel.y < 0) {
          f.pos.y = floor + r.rest;
          f.vel.y *= -0.3;
          f.vel.x *= 0.55;
          f.vel.z *= 0.55;
          f.spin *= 0.5;
          if (Math.abs(f.vel.y) < 1.2 && Math.hypot(f.vel.x, f.vel.z) < 1.5) {
            // at rest: lying on its side (or the bench on its back)
            f.done = true;
            _a.set(f.dz, 0, -f.dx).normalize();
            f.q.copy(_r.setFromAxisAngle(_a, Math.PI / 2)).multiply(_q.setFromAxisAngle(UP, r.yaw ?? 0));
          }
        }
        o.position.copy(f.pos);
        o.quaternion.copy(f.q);
      }
    }
  }

  // ---------------------------------------------------------------- cars, blasts and bullets
  /** A moving car against everything standing ahead of it. */
  ram(car, dt, mine) {
    const v = Math.hypot(car.vx, car.vz);
    if (v < 3 || car.air) return;
    const ux = car.vx / v, uz = car.vz / v, S = car.S, half = S.half || 1.25, rad = S.rad || 1.0;
    const cx = car.pos.x + Math.sin(car.yaw) * half, cz = car.pos.z + Math.cos(car.yaw) * half, look = v * Math.max(0.09, dt * 3);
    this.near(cx, cz, rad + look + 2.2, (r) => {
      if (r.down || v < r.need) return;
      let along, side;
      if (r.kind === 'fence') {
        // the nearest point of the rail to the car
        const px = cx - r.x, pz = cz - r.z, s = clamp(px * r.ux + pz * r.uz, -2, 2), qx = r.x + r.ux * s - cx, qz = r.z + r.uz * s - cz;
        along = qx * ux + qz * uz;
        side = Math.abs(qx * uz - qz * ux);
      } else {
        const qx = r.x - cx, qz = r.z - cz;
        along = qx * ux + qz * uz;
        side = Math.abs(qx * uz - qz * ux);
      }
      if (along < -rad || along > rad + look || side > rad * 0.9 + r.r) return;
      if (r.kind === 'pump') return this.hurtPump(r, v * 12, mine);
      this.knock(r, ux, uz, v);
      car.vx *= r.slow;
      car.vz *= r.slow;
      if (mine) this.g.rig.shake = Math.max(this.g.rig.shake, r.kind === 'palm' || r.kind === 'lamp' ? 0.16 : 0.07);
    });
  }

  /** An explosion: what stands near goes over, away from it; pumps take the blast. */
  blast(x, y, z, radius) {
    const R = radius * 1.3;
    this.near(x, z, R, (r) => {
      if (r.down) return;
      const d = Math.hypot(r.x - x, r.y + 1 - y, r.z - z);
      if (d > R) return;
      if (r.kind === 'pump') return this.hurtPump(r, 260 * (1 - d / R) + 20, true);
      const dx = (r.x - x) / (d || 1), dz = (r.z - z) / (d || 1);
      this.knock(r, dx, dz, 6 + 12 * (1 - d / R), true);
    });
  }

  /** A bullet striking something solid at P. Returns true if it was one of these. */
  shot(P, d, damage) {
    let hit = false;
    this.near(P.x, P.z, 1, (r) => {
      if (hit || r.down || !r.box || (!r.metal && r.kind !== 'pump')) return;
      const b = r.box;
      if (P.x < b.x0 - 0.08 || P.x > b.x1 + 0.08 || P.z < b.z0 - 0.08 || P.z > b.z1 + 0.08 || P.y < b.y0 - 0.05 || P.y > b.y1 + 0.08) return;
      hit = true;
      this.g.fx.sparks(P.x, P.y, P.z, -d.x, 0.3, -d.z, 5);
      if (r.kind === 'pump') this.hurtPump(r, damage, true);
    });
    return hit;
  }

  // ---------------------------------------------------------------- the fuel station
  hurtPump(r, damage, mine) {
    const st = r.station;
    if (!st || st.state !== 'ok') return;
    r.hp -= damage;
    if (r.hp > 0) {
      if (Math.random() < 0.5) this.g.fx.fire(r.x, r.y + 1.2, r.z, 0.6);
      return;
    }
    // the first goes up at once and the rest follow it, one after another
    st.state = 'going';
    st.mine = mine;
    st.t = 0;
    const order = [...st.pumps].sort((a, b) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z));
    st.queue = order.map((p, i) => ({ p, at: i * 0.35 }));
    this.g.hud.toast('The fuel station is going up.');
  }

  stationStep(st, dt) {
    const g = this.g, fx = g.fx;
    st.t += dt;
    if (st.state === 'going') {
      while (st.queue.length && st.queue[0].at <= st.t) {
        const { p } = st.queue.shift();
        p.down = true;
        if (p.box) p.box.off = true;
        this.fold(p, true);
        fx.blast(p.x, p.y + 1.5, p.z, 1.9);
        this.debris(p.x, p.y + 1.2, p.z, 8, Math.random() < 0.5 ? 0xe9e4d8 : 0xe2632a, 0.6);
        g.combat.blast(p.x, p.y + 0.8, p.z, 9.5, st.mine && st.queue.length === st.pumps.length - 1); // the police count it once
      }
      if (!st.queue.length) {
        // one last fireball over the whole forecourt, and the fire goes on burning
        fx.blast(st.x, st.y + 3, st.z - 9, 2.6);
        g.rig.shake = Math.max(g.rig.shake, 0.4);
        st.state = 'burning';
        st.t = 0;
        st.scorch = true;
      }
    } else if (st.state === 'burning') {
      const k = st.t < 60 ? 1 : 0;
      if (k) for (const p of st.pumps) fx.fire(p.x, p.y + 0.5, p.z, 1.6);
      if (st.t > REBUILD && this.unseen(st.x, st.z, 90)) {
        for (const p of st.pumps) {
          p.down = false;
          p.hp = 45;
          if (p.box) p.box.off = false;
          this.fold(p, false);
        }
        st.state = 'ok';
      }
    }
  }

  // ---------------------------------------------------------------- loose pieces and water
  debrisInit() {
    const geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.3 });
    this.bits = new THREE.InstancedMesh(geo, mat, DEBRIS);
    this.bits.castShadow = true;
    this.bits.frustumCulled = false;
    this.bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < DEBRIS; i++) { this.bits.setMatrixAt(i, ZERO); this.bits.setColorAt(i, _c.set(0x888888)); }
    this.g.world.scene.add(this.bits);
    this.pieces = [...Array(DEBRIS)].map(() => ({ life: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), axis: new THREE.Vector3(), spin: 0, size: new THREE.Vector3(), rest: false }));
    this.nextBit = 0;
    this.bitsMoving = 0;
  }

  /** Throw `n` pieces out from (x, y, z) in a colour, `size` metres across or so. */
  debris(x, y, z, n, color, size = 0.55) {
    for (let k = 0; k < n; k++) {
      const i = this.nextBit, p = this.pieces[i];
      this.nextBit = (i + 1) % DEBRIS;
      const a = Math.random() * 6.283, v = 3 + Math.random() * 8;
      p.pos.set(x, y, z);
      p.vel.set(Math.cos(a) * v, 4 + Math.random() * 8, Math.sin(a) * v);
      p.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      p.spin = 6 + Math.random() * 10;
      p.q.identity();
      p.size.set(size * (0.4 + Math.random() * 0.8), size * (0.06 + Math.random() * 0.14), size * (0.3 + Math.random() * 0.7));
      p.life = 40;
      p.rest = false;
      this.bits.setColorAt(i, _c.set(k % 3 === 2 ? 0x1b1c1f : color));
    }
    this.bits.instanceColor.needsUpdate = true;
  }

  debrisStep(dt) {
    const ph = this.g.world.physics;
    let moved = false, live = 0;
    for (let i = 0; i < DEBRIS; i++) {
      const p = this.pieces[i];
      if (p.life <= 0) continue;
      live++;
      p.life -= dt;
      if (p.life <= 0 && this.unseen(p.pos.x, p.pos.z, 40)) { this.bits.setMatrixAt(i, ZERO); moved = true; continue; }
      if (p.life <= 0) p.life = 3;
      if (p.rest) continue;
      p.vel.y -= 15 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.q.premultiply(_r.setFromAxisAngle(p.axis, p.spin * dt));
      const floor = Math.max(ph.groundAt(p.pos.x, p.pos.z, p.pos.y + 0.3, 0.4), SEA - 0.3) + p.size.y / 2;
      if (p.pos.y < floor) {
        p.pos.y = floor;
        p.vel.y *= -0.3;
        p.vel.x *= 0.5;
        p.vel.z *= 0.5;
        p.spin *= 0.4;
        if (Math.abs(p.vel.y) < 1) {
          p.rest = true;
          // flat on the ground at whatever heading it ended up
          _a.set(0, 0, 1).applyQuaternion(p.q).setY(0);
          p.q.setFromAxisAngle(UP, Math.atan2(_a.x, _a.z));
        }
      }
      this.bits.setMatrixAt(i, _m.compose(p.pos, p.q, p.size));
      moved = true;
    }
    if (moved) this.bits.instanceMatrix.needsUpdate = true;
    this.bits.visible = live > 0; // nothing to draw most of the time
  }

  waterInit() {
    // the drops: one draw call of soft white points
    this.wp = new Float32Array(DROPS * 3);
    this.wa = new Float32Array(DROPS);
    this.drops = [...Array(DROPS)].map(() => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.wp, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.wa, 1));
    this.water = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uLight: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aAlpha; uniform float uScale; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = 0.15 * uScale / max(0.1, -mv.z);
          vA = aAlpha;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLight; varying float vA;
        void main() {
          float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vA;
          gl_FragColor = vec4(vec3(0.82, 0.9, 0.97) * uLight * a, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.water.frustumCulled = false;
    this.water.userData.noAO = true;
    this.water.renderOrder = 8;
    this.g.world.scene.add(this.water);
    this.nextDrop = 0;
    // a white column for the jet itself, and a dark pool spreading under it
    this.columnGeo = new THREE.CylinderGeometry(0.34, 0.09, 1, 12, 1, true).translate(0, 0.5, 0);
    this.columnMat = new THREE.MeshBasicMaterial({ color: 0xdfeaf2, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
    this.puddleGeo = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
    this.puddleMat = new THREE.MeshStandardMaterial({ color: 0x1c2328, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  }

  /** A broken hydrant: water straight up for half a minute. */
  spout(r) {
    if (this.fountains.length >= 3) this.dry(this.fountains[0]);
    const col = new THREE.Mesh(this.columnGeo, this.columnMat), pool = new THREE.Mesh(this.puddleGeo, this.puddleMat);
    col.position.set(r.x, r.y + 0.1, r.z);
    pool.position.set(r.x, r.y + 0.025, r.z);
    for (const m of [col, pool]) { m.userData.noAO = true; this.g.world.scene.add(m); }
    this.fountains.push({ r, col, pool, t: 0, acc: 0 });
  }

  dry(f) {
    this.g.world.scene.remove(f.col, f.pool);
    this.fountains.splice(this.fountains.indexOf(f), 1);
  }

  waterStep(dt) {
    const camH = this.g.renderer.domElement.height, cam = this.g.camera;
    this.water.material.uniforms.uScale.value = camH * 0.5 * cam.projectionMatrix.elements[5];
    this.water.material.uniforms.uLight.value = this.g.fx.daylight ?? 1;
    for (const f of [...this.fountains]) {
      f.t += dt;
      const strong = clamp(1 - (f.t - 24) / 6, 0, 1), r = f.r;
      f.col.scale.set(1, (5.5 + Math.sin(f.t * 23) * 0.25) * strong + 0.01, 1);
      f.col.visible = strong > 0.02;
      const R = Math.min(3.6, 0.6 + f.t * 0.35);
      f.pool.scale.set(R, 1, R);
      if (f.t > 75 || (!r.down && f.t > 30)) { this.dry(f); continue; }
      // a steady supply of drops from the top of the jet, falling back round it
      f.acc += dt * 150 * strong;
      while (f.acc >= 1) {
        f.acc--;
        const d = this.drops[this.nextDrop];
        this.nextDrop = (this.nextDrop + 1) % DROPS;
        const a = Math.random() * 6.283, s = 0.3 + Math.random() * 1.4;
        Object.assign(d, { life: 2, x: r.x, y: r.y + 0.3, z: r.z, vx: Math.cos(a) * s, vy: 8.5 + Math.random() * 2.2, vz: Math.sin(a) * s, floor: r.y });
      }
    }
    let any = false;
    for (let i = 0; i < DROPS; i++) {
      const d = this.drops[i];
      if (d.life <= 0) { if (this.wa[i]) { this.wa[i] = 0; any = true; } continue; }
      d.life -= dt;
      d.vy -= 15 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < d.floor) d.life = 0;
      this.wp[i * 3] = d.x; this.wp[i * 3 + 1] = d.y; this.wp[i * 3 + 2] = d.z;
      this.wa[i] = d.life > 0 ? 0.5 : 0;
      any = true;
    }
    if (any) {
      const a = this.water.geometry.attributes;
      a.position.needsUpdate = a.aAlpha.needsUpdate = true;
    }
    this.water.visible = any;
  }

  // ---------------------------------------------------------------- every frame
  /** Is (x, z) somewhere the camera is not looking, or at least `far` metres away? */
  unseen(x, z, far) {
    const cam = this.g.camera;
    cam.getWorldDirection(_d);
    const dx = x - cam.position.x, dz = z - cam.position.z, d = Math.hypot(dx, dz);
    return d > Math.max(far, 160) || (d > far && (dx * _d.x + dz * _d.z) / d < 0.3) || (d > 25 && (dx * _d.x + dz * _d.z) / d < -0.2);
  }

  update(dt) {
    const g = this.g;
    if (g.state !== 'play') return;
    // anything moving fast enough goes through what stands in its way: your car, and the police's
    if (g.vehicle && g.vehicle === g.car) this.ram(g.car, dt, true);
    for (const c of g.heat.cars) if (c.unit.state === 'drive') this.ram(c, dt, false);
    this.fall(dt);
    for (const st of this.stations) if (st.state !== 'ok') this.stationStep(st, dt);
    this.debrisStep(dt);
    this.waterStep(dt);
    // put back what has lain long enough where nobody can see it
    if ((this.restT -= dt) > 0) return;
    this.restT = 0.5;
    for (let i = this.down.length - 1; i >= 0; i--) {
      const r = this.down[i];
      r.t += 0.5;
      if ((r.t > BACK || this.down.length > 40) && this.unseen(r.x, r.z, 70)) {
        this.restore(r);
        this.down.splice(i, 1);
      }
    }
  }
}
