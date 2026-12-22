import * as THREE from 'three';

const CHUNK = 220;
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const Y = new THREE.Vector3(0, 1, 0);
const _M = new THREE.Matrix4(), _L = new THREE.Matrix4(), _nm = new THREE.Matrix3();
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();

class FBuf {
  constructor() {
    this.a = new Float32Array(3072);
    this.n = 0;
  }
  push3(x, y, z) {
    if (this.n + 3 > this.a.length) {
      const b = new Float32Array(this.a.length * 2);
      b.set(this.a);
      this.a = b;
    }
    this.a[this.n++] = x;
    this.a[this.n++] = y;
    this.a[this.n++] = z;
  }
  done() {
    return this.a.slice(0, this.n);
  }
}

/**
 * Accumulates coloured geometry into a few merged meshes per material, and registers
 * matching collision boxes. Positions are given in the current local frame, which may be
 * translated and rotated in quarter turns so collision boxes stay axis-aligned.
 */
export class Builder {
  constructor(physics, materials, { chunked = true } = {}) {
    this.physics = physics;
    this.materials = materials;
    this.chunked = chunked;
    this.buckets = new Map();
    this.tf = new THREE.Matrix4();
    this.quarter = 0;
    this.stack = [];
  }

  push(x, y, z, quarter = 0) {
    this.stack.push([this.tf.clone(), this.quarter]);
    this.tf.multiply(_L.makeRotationY((quarter * Math.PI) / 2).setPosition(x, y, z));
    this.quarter = (this.quarter + quarter) & 3;
  }

  pop() {
    [this.tf, this.quarter] = this.stack.pop();
  }

  toWorld(x, y, z) {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.tf);
  }

  /** World yaw for a yaw given in the local frame. */
  yaw(local = 0) {
    return local + (this.quarter * Math.PI) / 2;
  }

  add(geom, color, mat = 'solid', local = null) {
    if (local) _M.multiplyMatrices(this.tf, local);
    else _M.copy(this.tf);
    const pos = geom.attributes.position, nor = geom.attributes.normal, uv = geom.attributes.uv;
    const col = geom.attributes.color, idx = geom.index;
    let key = mat;
    if (this.chunked) {
      if (!geom.boundingSphere) geom.computeBoundingSphere();
      _v.copy(geom.boundingSphere.center).applyMatrix4(_M);
      key += '|' + Math.floor(_v.x / CHUNK) + '|' + Math.floor(_v.z / CHUNK);
    }
    let bk = this.buckets.get(key);
    if (!bk) {
      const useUv = !!this.materials[mat].uv;
      this.buckets.set(key, (bk = { mat, p: new FBuf(), n: new FBuf(), c: new FBuf(), u: useUv ? [] : null }));
    }
    _nm.getNormalMatrix(_M);
    _c.set(color);
    const count = idx ? idx.count : pos.count;
    for (let i = 0; i < count; i++) {
      const k = idx ? idx.getX(i) : i;
      _v.fromBufferAttribute(pos, k).applyMatrix4(_M);
      bk.p.push3(_v.x, _v.y, _v.z);
      _n.fromBufferAttribute(nor, k).applyMatrix3(_nm).normalize();
      bk.n.push3(_n.x, _n.y, _n.z);
      if (col) bk.c.push3(_c.r * col.getX(k), _c.g * col.getY(k), _c.b * col.getZ(k));
      else bk.c.push3(_c.r, _c.g, _c.b);
      if (bk.u) bk.u.push(uv ? uv.getX(k) : 0, uv ? uv.getY(k) : 0);
    }
  }

  /** Place any geometry with its origin at (x, y, z). o: { mat, ry, rot:[x,y,z], scale:[x,y,z] } */
  geom(g, x, y, z, color, o = {}) {
    if (o.rot) _q.setFromEuler(_e.set(o.rot[0], o.rot[1], o.rot[2], 'YXZ'));
    else _q.setFromAxisAngle(Y, o.ry || 0);
    if (o.scale) _s.set(o.scale[0], o.scale[1], o.scale[2]);
    else _s.set(1, 1, 1);
    this.add(g, color, o.mat, new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s));
  }

  /** Box centred on (x, z) with its base at y. o: { mat, solid, flags, ry, rot } */
  box(x, y, z, w, h, d, color, o = {}) {
    if (o.rot) _q.setFromEuler(_e.set(o.rot[0], o.rot[1], o.rot[2], 'YXZ'));
    else _q.setFromAxisAngle(Y, o.ry || 0);
    this.add(UNIT_BOX, color, o.mat, new THREE.Matrix4().compose(_p.set(x, y + h / 2, z), _q, _s.set(w, h, d)));
    if (o.solid) this.collider(x, y, z, w, h, d, o.flags, o.ry);
  }

  /** Upright cylinder with its base at y. o: { top, seg, mat, solid, rot } */
  cyl(x, y, z, r, h, color, o = {}) {
    const g = new THREE.CylinderGeometry(o.top ?? r, r, h, o.seg || 10);
    if (o.rot) _q.setFromEuler(_e.set(o.rot[0], o.rot[1], o.rot[2], 'YXZ'));
    else _q.identity();
    this.add(g, color, o.mat, new THREE.Matrix4().compose(_p.set(x, y + h / 2, z), _q, _s.set(1, 1, 1)));
    if (o.solid) this.collider(x, y, z, r * 1.7, h, r * 1.7, o.flags);
    g.dispose();
  }

  /** Faceted ball centred at (x, y, z). o: { scale:[x,y,z], detail, mat } */
  ball(x, y, z, r, color, o = {}) {
    const g = new THREE.IcosahedronGeometry(r, o.detail ?? 1);
    const s = o.scale || [1, 1, 1];
    this.add(g, color, o.mat, new THREE.Matrix4().compose(_p.set(x, y, z), _q.identity(), _s.set(s[0], s[1], s[2])));
    g.dispose();
  }

  collider(x, y, z, w, h, d, flags = 0, ry = 0) {
    if (!this.physics) return null;
    let hw = w / 2, hd = d / 2;
    if (ry) {
      const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
      const nw = hw * c + hd * s, nd = hw * s + hd * c;
      hw = nw;
      hd = nd;
    }
    _v.set(x - hw, y, z - hd).applyMatrix4(this.tf);
    const ax = _v.x, ay = _v.y, az = _v.z;
    _v.set(x + hw, y + h, z + hd).applyMatrix4(this.tf);
    return this.physics.addBox(ax, ay, az, _v.x, _v.y, _v.z, flags);
  }

  /** Turn everything added so far into meshes under `parent`. */
  build(parent) {
    const meshes = [];
    for (const bk of this.buckets.values()) {
      const def = this.materials[bk.mat];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(bk.p.done(), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(bk.n.done(), 3));
      g.setAttribute('color', new THREE.BufferAttribute(bk.c.done(), 3));
      if (bk.u) g.setAttribute('uv', new THREE.Float32BufferAttribute(bk.u, 2));
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, def.material);
      mesh.castShadow = !!def.cast;
      mesh.receiveShadow = !!def.receive;
      mesh.renderOrder = def.order || 0;
      mesh.userData.noAO = !!def.noAO; // see-through and glowing surfaces cast no ambient shadow
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.buckets.clear();
    return meshes;
  }
}

/** Walls with openings, along one axis. openings: [{ a, b, y0, y1, glass }] in wall coordinates. */
export function wall(b, axis, fixed, from, to, y, h, t, color, openings = [], o = {}) {
  const put = (a, c, y0, y1, glass) => {
    if (c - a < 0.01 || y1 - y0 < 0.01) return;
    const mid = (a + c) / 2, len = c - a;
    const tt = glass ? 0.05 : t;
    const opts = glass ? { mat: 'glass' } : { mat: o.mat };
    if (axis === 'x') b.box(mid, y + y0, fixed, len, y1 - y0, tt, glass ? 0x9fd0e0 : color, opts);
    else b.box(fixed, y + y0, mid, tt, y1 - y0, len, glass ? 0x9fd0e0 : color, opts);
    if (axis === 'x') b.collider(mid, y + y0, fixed, len, y1 - y0, t);
    else b.collider(fixed, y + y0, mid, t, y1 - y0, len);
  };
  const ops = [...openings].sort((p, q) => p.a - q.a);
  let cur = from;
  for (const op of ops) {
    put(cur, op.a, 0, h);
    put(op.a, op.b, 0, op.y0 ?? 0);
    put(op.a, op.b, op.y1 ?? 2.15, h);
    if (op.glass) put(op.a, op.b, op.y0 ?? 0, op.y1 ?? 2.15, true);
    cur = op.b;
  }
  put(cur, to, 0, h);
}
