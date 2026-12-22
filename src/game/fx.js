import * as THREE from 'three';

const MAXP = 640, MAXQ = 1600, MAXT = 14;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();

/** Short-lived things: smoke, sparks, muzzle flashes, bullet tracers, and marks left on the ground. */
export class Fx {
  constructor(scene) {
    // ---- particles: one draw call; additive ones write no alpha
    this.pp = new Float32Array(MAXP * 3);
    this.pc = new Float32Array(MAXP * 4);
    this.ps = new Float32Array(MAXP * 2);
    this.parts = [];
    for (let i = 0; i < MAXP; i++) this.parts.push({ life: 0 });
    this.next = 0;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pp, 3));
    pg.setAttribute('aColor', new THREE.BufferAttribute(this.pc, 4));
    pg.setAttribute('aSize', new THREE.BufferAttribute(this.ps, 2));
    this.points = new THREE.Points(pg, new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: /* glsl */ `
        attribute vec4 aColor; attribute vec2 aSize; uniform float uScale;
        varying vec4 vColor; varying float vAdd;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize.x * uScale / max(0.1, -mv.z);
          vColor = aColor; vAdd = aSize.y;
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vColor; varying float vAdd;
        void main() {
          float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
          a *= a * vColor.a;
          gl_FragColor = vec4(vColor.rgb * a, a * (1.0 - vAdd));
        }`,
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    scene.add(this.points);

    // ---- marks: skid strips and bullet holes share one ring of quads
    this.qp = new Float32Array(MAXQ * 18);
    this.qc = new Float32Array(MAXQ * 24);
    this.q = 0;
    const qg = new THREE.BufferGeometry();
    qg.setAttribute('position', new THREE.BufferAttribute(this.qp, 3));
    qg.setAttribute('color', new THREE.BufferAttribute(this.qc, 4));
    this.marks = new THREE.Mesh(qg, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -14,
    }));
    this.marks.frustumCulled = false;
    this.marks.renderOrder = 3;
    scene.add(this.marks);

    // ---- tracers: thin bright strips that face the camera
    this.tp = new Float32Array(MAXT * 18);
    this.tc = new Float32Array(MAXT * 18);
    this.tracers = [];
    for (let i = 0; i < MAXT; i++) this.tracers.push({ life: 0, a: new THREE.Vector3(), b: new THREE.Vector3() });
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(this.tp, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(this.tc, 3));
    this.lines = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 8;
    scene.add(this.lines);

    // one lamp, always present, that flashes with each shot
    this.flashLight = new THREE.PointLight(0xffc27a, 0, 14, 1.6);
    scene.add(this.flashLight);
    this.daylight = 1;
    for (const o of [this.points, this.marks, this.lines]) o.userData.noAO = true;
  }

  /** o: { x, y, z, vx, vy, vz, life, size, grow, r, g, b, a, add, drag, lift } */
  emit(o) {
    const p = this.parts[this.next];
    this.next = (this.next + 1) % MAXP;
    const k = o.add ? 1 : this.daylight;
    p.x = o.x; p.y = o.y; p.z = o.z;
    p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.life = p.max = o.life;
    p.size = o.size; p.grow = o.grow || 0;
    p.r = o.r * k; p.g = o.g * k; p.b = o.b * k; p.a = o.a ?? 1;
    p.add = o.add ? 1 : 0; p.drag = o.drag ?? 1.5; p.lift = o.lift ?? 0;
  }

  smoke(x, y, z, vx, vz, amount = 1) {
    const s = 0.5 + Math.random() * 0.5;
    this.emit({ x, y, z, vx: vx + (Math.random() - 0.5) * 1.2, vy: 0.6 + Math.random() * 0.8, vz: vz + (Math.random() - 0.5) * 1.2, life: 1.2 + Math.random() * 1.0, size: 1.1 * s, grow: 2.8, r: 0.84, g: 0.84, b: 0.86, a: 0.3 * amount, drag: 1.8, lift: 0.5 });
  }

  dust(x, y, z, nx, ny, nz, r = 0.62, g = 0.58, b = 0.52) {
    for (let i = 0; i < 5; i++) {
      this.emit({ x, y, z, vx: nx * 1.6 + (Math.random() - 0.5) * 1.6, vy: ny * 1.6 + Math.random() * 1.4, vz: nz * 1.6 + (Math.random() - 0.5) * 1.6, life: 0.5 + Math.random() * 0.4, size: 0.24, grow: 1.1, r, g, b, a: 0.7, drag: 3 });
    }
  }

  sparks(x, y, z, nx, ny, nz, count = 7) {
    for (let i = 0; i < count; i++) {
      this.emit({ x, y, z, vx: nx * 4 + (Math.random() - 0.5) * 7, vy: ny * 4 + Math.random() * 4, vz: nz * 4 + (Math.random() - 0.5) * 7, life: 0.18 + Math.random() * 0.25, size: 0.11, r: 3.2, g: 2.0, b: 0.8, add: true, drag: 1, lift: -9.8 });
    }
  }

  /** A fireball with rolling smoke, sparks and a scorch on the ground. */
  blast(x, y, z, size = 1) {
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.283, v = (1.5 + Math.random() * 6.5) * size;
      this.emit({ x, y: y + 0.4, z, vx: Math.cos(a) * v, vy: 1.5 + Math.random() * 7 * size, vz: Math.sin(a) * v, life: 0.35 + Math.random() * 0.5, size: 1.5 * size, grow: 5 * size, r: 3.6, g: 1.8 + Math.random() * 0.9, b: 0.5, add: true, drag: 2.6, lift: 2 });
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * 6.283, v = (1 + Math.random() * 4) * size;
      this.emit({ x, y: y + 0.7, z, vx: Math.cos(a) * v, vy: 2.5 + Math.random() * 4, vz: Math.sin(a) * v, life: 2.2 + Math.random() * 2.4, size: 2.2 * size, grow: 3.2, r: 0.15, g: 0.14, b: 0.14, a: 0.75, drag: 1.2, lift: 1.2 });
    }
    this.sparks(x, y + 0.5, z, 0, 2.2, 0, 22);
    this.flashLight.position.set(x, y + 2.5, z);
    this.flashLight.distance = 48;
    this.flashLight.intensity = 1300 * size;
    const R = 2.7 * size, Y = y + 0.04;
    this.quad(new THREE.Vector3(x - R, Y, z - R * 0.4), new THREE.Vector3(x - R * 0.4, Y, z + R), new THREE.Vector3(x + R, Y, z + R * 0.4), new THREE.Vector3(x + R * 0.4, Y, z - R), 0.62);
  }

  /** Flames and black smoke from something burning; call every frame while it burns. */
  fire(x, y, z, amount = 1) {
    if (Math.random() < 0.55 * amount) this.emit({ x: x + (Math.random() - 0.5) * 1.6, y, z: z + (Math.random() - 0.5) * 1.6, vy: 1.4 + Math.random() * 2, life: 0.3 + Math.random() * 0.35, size: 0.9, grow: 1.7, r: 3.2, g: 1.5, b: 0.35, add: true, drag: 1, lift: 3 });
    if (Math.random() < 0.3 * amount) this.emit({ x: x + (Math.random() - 0.5), y: y + 0.6, z: z + (Math.random() - 0.5), vx: (Math.random() - 0.5) * 0.8, vy: 2 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 0.8, life: 2.4 + Math.random() * 1.6, size: 1.1, grow: 2.2, r: 0.13, g: 0.12, b: 0.12, a: 0.6, drag: 0.6, lift: 1.4 });
  }

  flash(p, dir) {
    this.emit({ x: p.x + dir.x * 0.12, y: p.y + dir.y * 0.12, z: p.z + dir.z * 0.12, life: 0.05, size: 0.8, r: 3.4, g: 2.3, b: 1.0, add: true, drag: 0 });
    this.emit({ x: p.x + dir.x * 0.3, y: p.y + dir.y * 0.3, z: p.z + dir.z * 0.3, vx: dir.x * 2, vy: dir.y * 2 + 0.4, vz: dir.z * 2, life: 0.4, size: 0.12, grow: 0.8, r: 0.7, g: 0.7, b: 0.7, a: 0.3, drag: 3 });
    this.flashLight.position.copy(p);
    this.flashLight.distance = 14;
    this.flashLight.intensity = 30;
  }

  /** A streak of light along a bullet's path. `k` dims it: other people's fire is drawn fainter than yours. */
  tracer(from, to, k = 1) {
    let t = this.tracers[0];
    for (const o of this.tracers) if (o.life < t.life) t = o;
    t.a.copy(from);
    t.b.copy(to);
    t.life = 0.09;
    t.k = k;
  }

  /** A flat quad on the ground or a wall, given its four corners in order. alpha 0..1. */
  quad(a, b, c, d, alpha) {
    const i = this.q;
    this.q = (this.q + 1) % MAXQ;
    const p = this.qp, o = i * 18;
    const set = (k, v) => { p[o + k * 3] = v.x; p[o + k * 3 + 1] = v.y; p[o + k * 3 + 2] = v.z; };
    set(0, a); set(1, b); set(2, c); set(3, a); set(4, c); set(5, d);
    for (let k = 0; k < 6; k++) this.qc.set([0.035, 0.035, 0.04, alpha], i * 24 + k * 4);
    this.dirtyQ = true;
  }

  /** A bullet hole on a surface whose normal is (nx, ny, nz). */
  hole(x, y, z, nx, ny, nz) {
    _n.set(nx, ny, nz);
    _a.set(Math.abs(ny) > 0.9 ? 1 : 0, Math.abs(ny) > 0.9 ? 0 : 1, 0).cross(_n).normalize().multiplyScalar(0.045);
    _b.crossVectors(_n, _a);
    const at = _c.set(x, y, z).addScaledVector(_n, 0.012);
    const v = (sa, sb) => new THREE.Vector3().copy(at).addScaledVector(_a, sa).addScaledVector(_b, sb);
    this.quad(v(-1, -1), v(1, -1), v(1, 1), v(-1, 1), 0.85);
  }

  update(dt, camera, height) {
    this.points.material.uniforms.uScale.value = height * 0.5 * camera.projectionMatrix.elements[5];
    const pp = this.pp, pc = this.pc, ps = this.ps;
    for (let i = 0; i < MAXP; i++) {
      const p = this.parts[i];
      if (p.life <= 0) { ps[i * 2] = 0; continue; }
      p.life -= dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vz *= k;
      p.vy = p.vy * k + p.lift * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const f = Math.max(0, p.life / p.max);
      pp[i * 3] = p.x; pp[i * 3 + 1] = p.y; pp[i * 3 + 2] = p.z;
      pc[i * 4] = p.r; pc[i * 4 + 1] = p.g; pc[i * 4 + 2] = p.b; pc[i * 4 + 3] = p.a * f;
      ps[i * 2] = p.size + p.grow * (p.max - p.life);
      ps[i * 2 + 1] = p.add;
    }
    const g = this.points.geometry.attributes;
    g.position.needsUpdate = g.aColor.needsUpdate = g.aSize.needsUpdate = true;
    if (this.dirtyQ) {
      this.dirtyQ = false;
      this.marks.geometry.attributes.position.needsUpdate = this.marks.geometry.attributes.color.needsUpdate = true;
    }
    // tracers
    const tp = this.tp, tc = this.tc;
    for (let i = 0; i < MAXT; i++) {
      const t = this.tracers[i], o = i * 18;
      if (t.life <= 0) { tp.fill(0, o, o + 18); continue; }
      t.life -= dt;
      const f = Math.max(0, t.life / 0.09);
      _a.subVectors(t.b, t.a);
      _b.subVectors(camera.position, t.a);
      _c.crossVectors(_a, _b).normalize().multiplyScalar((0.018 + 0.0012 * _b.length()) * (t.k < 1 ? 0.6 : 1));
      const put = (k, v, s) => { tp[o + k * 3] = v.x + _c.x * s; tp[o + k * 3 + 1] = v.y + _c.y * s; tp[o + k * 3 + 2] = v.z + _c.z * s; };
      put(0, t.a, -1); put(1, t.b, -1); put(2, t.b, 1); put(3, t.a, -1); put(4, t.b, 1); put(5, t.a, 1);
      for (let k = 0; k < 6; k++) tc.set([3.0 * f * t.k, 2.3 * f * t.k, 1.3 * f * t.k], o + k * 3);
    }
    this.lines.geometry.attributes.position.needsUpdate = this.lines.geometry.attributes.color.needsUpdate = true;
    this.flashLight.intensity *= Math.exp(-(this.flashLight.distance > 20 ? 9 : 40) * dt);
  }
}
