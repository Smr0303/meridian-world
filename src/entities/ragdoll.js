import * as THREE from 'three';

const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qr = new THREE.Quaternion();
const _p = new THREE.Vector3();

// particle order
const HL = 0, HR = 1, SL = 2, SR = 3, HEAD = 4, EL = 5, ER = 6, WL = 7, WR = 8, KL = 9, KR = 10, FL = 11, FR = 12;
const RADIUS = [0.1, 0.1, 0.1, 0.1, 0.11, 0.05, 0.05, 0.05, 0.05, 0.06, 0.06, 0.06, 0.06];
const STICKS = [[HL, HR], [SL, SR], [HL, SL], [HR, SR], [HL, SR], [HR, SL], [HEAD, SL], [HEAD, SR], [HEAD, HL], [HEAD, HR], [SL, EL], [EL, WL], [SR, ER], [ER, WR], [HL, KL], [KL, FL], [HR, KR], [KR, FR]];
// pairs that may not come closer than this many metres: joints only fold so far
const STOPS = [[SL, WL, 0.2], [SR, WR, 0.2], [HL, FL, 0.32], [HR, FR, 0.32], [SL, KL, 0.3], [SR, KR, 0.3], [KL, KR, 0.1], [FL, FR, 0.1], [HEAD, KL, 0.3], [HEAD, KR, 0.3]];

/**
 * A falling body: thirteen points joined by sticks, dropped onto the collision world, which
 * then pose the jointed figure they were taken from.
 */
export class Ragdoll {
  constructor(char, physics) {
    this.c = char;
    this.physics = physics;
    this.p = [];
    this.o = [];
    for (let i = 0; i < 13; i++) { this.p.push(new THREE.Vector3()); this.o.push(new THREE.Vector3()); }
    this.len = [];
    this.min = [];
    this.still = 0;
    this.asleep = false;
    this.acc = 0;
  }

  /** Take over from the figure's present pose. vel is in m/s; `push` is extra speed given to the part nearest `at`. */
  start(vel, push = null, at = null) {
    const c = this.c, p = this.p;
    c.root.updateWorldMatrix(true, true);
    c.legL.a.getWorldPosition(p[HL]);
    c.legR.a.getWorldPosition(p[HR]);
    c.armL.a.getWorldPosition(p[SL]);
    c.armR.a.getWorldPosition(p[SR]);
    c.head.getWorldPosition(p[HEAD]);
    c.armL.b.getWorldPosition(p[EL]);
    c.armR.b.getWorldPosition(p[ER]);
    c.legL.b.getWorldPosition(p[KL]);
    c.legR.b.getWorldPosition(p[KR]);
    c.armL.b.localToWorld(p[WL].set(0, -0.31, 0));
    c.armR.b.localToWorld(p[WR].set(0, -0.31, 0));
    c.legL.b.localToWorld(p[FL].set(0, -0.44, 0));
    c.legR.b.localToWorld(p[FR].set(0, -0.44, 0));
    this.scale = c.root.scale.x;
    this.len = STICKS.map(([i, j]) => p[i].distanceTo(p[j]));
    this.min = STOPS.map((st) => st[2] * this.scale);
    let near = -1, nd = Infinity;
    if (at) for (let i = 0; i < 13; i++) { const d = p[i].distanceToSquared(at); if (d < nd) { nd = d; near = i; } }
    const dt = 1 / 120;
    for (let i = 0; i < 13; i++) {
      _a.copy(vel);
      _a.x += (Math.random() - 0.5) * 0.8;
      _a.z += (Math.random() - 0.5) * 0.8;
      if (push) _a.addScaledVector(push, i === near ? 1 : 0.35);
      this.o[i].copy(p[i]).addScaledVector(_a, -dt);
    }
    this.still = 0;
    this.asleep = false;
    this.acc = 0;
    this.apply();
  }

  step(dt) {
    if (this.asleep) return;
    this.acc = Math.min(this.acc + dt, 0.05);
    const h = 1 / 120;
    let moved = 0;
    while (this.acc >= h) {
      this.acc -= h;
      moved = Math.max(moved, this.tick(h));
    }
    this.still = moved < 0.0022 ? this.still + dt : 0;
    if (this.still > 0.7) this.asleep = true;
    this.apply();
  }

  tick(h) {
    const p = this.p, o = this.o, ph = this.physics;
    let moved = 0;
    for (let i = 0; i < 13; i++) {
      const a = p[i], b = o[i];
      const vx = (a.x - b.x) * 0.992, vy = (a.y - b.y) * 0.992, vz = (a.z - b.z) * 0.992;
      b.copy(a);
      a.x += vx;
      a.y += vy - 9.8 * h * h;
      a.z += vz;
    }
    for (let it = 0; it < 4; it++) {
      for (let k = 0; k < STICKS.length; k++) {
        const a = p[STICKS[k][0]], b = p[STICKS[k][1]];
        _a.subVectors(b, a);
        const d = _a.length() || 1e-6, f = ((d - this.len[k]) / d) * 0.5;
        a.addScaledVector(_a, f);
        b.addScaledVector(_a, -f);
      }
      for (let k = 0; k < STOPS.length; k++) {
        const a = p[STOPS[k][0]], b = p[STOPS[k][1]];
        _a.subVectors(b, a);
        const d = _a.length() || 1e-6;
        if (d >= this.min[k]) continue;
        const f = ((d - this.min[k]) / d) * 0.5;
        a.addScaledVector(_a, f);
        b.addScaledVector(_a, -f);
      }
    }
    for (let i = 0; i < 13; i++) {
      const a = p[i], b = o[i], r = RADIUS[i];
      _p.set(a.x, a.y - r, a.z);
      ph.resolve(_p, r, 2 * r, 0.3);
      a.x = _p.x;
      a.z = _p.z;
      const floor = ph.ground + r;
      if (a.y < floor) {
        a.y = floor;
        // the ground drags at whatever slides across it
        b.x += (a.x - b.x) * 0.07;
        b.z += (a.z - b.z) * 0.07;
        if (b.y < a.y) b.y = a.y - (a.y - b.y) * 0.25;
      }
      moved = Math.max(moved, Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z));
    }
    return moved;
  }

  /** Where the body lies. */
  centre(out) {
    return out.addVectors(this.p[HL], this.p[HR]).multiplyScalar(0.5);
  }

  /** Turn the points back into joint rotations. */
  apply() {
    const c = this.c, p = this.p, s = this.scale;
    const root = c.root;
    root.updateWorldMatrix(true, false);
    _inv.copy(root.matrixWorld).invert();
    root.getWorldQuaternion(_qr).invert();
    // the trunk: left, up and forward from the four corner points
    _a.addVectors(p[HL], p[HR]).multiplyScalar(0.5);
    _b.addVectors(p[SL], p[SR]).multiplyScalar(0.5);
    _x.subVectors(p[SL], p[SR]).add(p[HL]).sub(p[HR]).normalize();
    _y.subVectors(_b, _a).normalize();
    _z.crossVectors(_x, _y).normalize();
    _y.crossVectors(_z, _x);
    const trunk = _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)).clone();
    c.hips.position.copy(_a).addScaledVector(_y, 0.02 * s).applyMatrix4(_inv);
    c.hips.quaternion.copy(_qr).multiply(trunk);
    c.chest.quaternion.identity();
    c.chest.scale.y = 1;
    const tInv = trunk.clone().invert();
    const hipsWorld = _a.clone().addScaledVector(_y, 0.02 * s);
    c.head.position.copy(p[HEAD]).sub(hipsWorld).applyQuaternion(tInv).divideScalar(s);
    c.head.quaternion.setFromUnitVectors(UP, _a.subVectors(p[HEAD], _b).normalize().applyQuaternion(tInv));
    const limb = (L, i0, i1, i2) => {
      _a.subVectors(p[i1], p[i0]).normalize().applyQuaternion(tInv);
      L.a.quaternion.setFromUnitVectors(DOWN, _a);
      _qa.copy(trunk).multiply(L.a.quaternion).invert();
      _a.subVectors(p[i2], p[i1]).normalize().applyQuaternion(_qa);
      L.b.quaternion.setFromUnitVectors(DOWN, _a);
    };
    limb(c.armL, SL, EL, WL);
    limb(c.armR, SR, ER, WR);
    limb(c.legL, HL, KL, FL);
    limb(c.legR, HR, KR, FR);
  }
}
