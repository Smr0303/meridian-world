import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt } from './terrain.js';
import { SEA, CITY2 } from './layout.js';
import { rng, damp, clamp, canvasTex } from '../core/util.js';

/**
 * Life in the sky: gulls wheel over the beaches and the harbours and stand about on the wet sand
 * (walk or drive at them and they take off), flocks of small birds cross both cities, and by day a
 * little plane tows an advertising banner up and down the beaches. Everything is instanced; birds far
 * from the camera are neither moved nor drawn.
 */

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _r = new THREE.Vector3(), _a = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _s = new THREE.Vector3();
const _m = new THREE.Matrix4(), _quat = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

/** Give a geometry one colour and say how far each vertex is out along a wing (0 for the body). */
function part(geo, color, wing = false) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), w = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    col.set([c.r, c.g, c.b], i * 3);
    w[i] = wing ? g.attributes.position.getX(i) : 0;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aWing', new THREE.BufferAttribute(w, 1));
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

/** Flat panels from a list of quads [a, b, c, d] (corners in order), for wings; mirrored to the other side too. */
function panels(quads, color) {
  const out = [];
  for (const s of [1, -1]) {
    const pos = [];
    for (const [a, b, c, d] of quads) {
      const v = [a, b, c, d].map(([x, y, z]) => [x * s, y, z]);
      pos.push(...v[0], ...v[1], ...v[2], ...v[0], ...v[2], ...v[3]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    out.push(part(g, color, true));
  }
  return out;
}

const sphere = (r, sx, sy, sz, x, y, z) => new THREE.SphereGeometry(r, 6, 4).scale(sx, sy, sz).translate(x, y, z);

/** A gull in flight, facing +z, wings out along x with the bend of a gull's wing. */
function gullGeometry() {
  return mergeGeometries([
    part(sphere(0.1, 0.95, 0.9, 2.7, 0, 0, 0), 0xf4f4f2),
    part(sphere(0.07, 1, 1, 1.1, 0, 0.05, 0.27), 0xf6f6f4),
    part(new THREE.ConeGeometry(0.018, 0.09, 5).rotateX(Math.PI / 2).translate(0, 0.04, 0.36), 0xf2c230),
    part(new THREE.BoxGeometry(0.15, 0.02, 0.17).translate(0, 0.01, -0.33), 0xdfe2e5),
    ...panels([[[0.05, 0.02, 0.1], [0.42, 0.09, 0.06], [0.42, 0.09, -0.1], [0.05, 0.02, -0.13]], [[0.42, 0.09, 0.06], [0.68, 0.05, -0.02], [0.66, 0.05, -0.13], [0.42, 0.09, -0.1]]], 0xc3c9cf),
    ...panels([[[0.68, 0.05, -0.02], [0.88, 0.02, -0.1], [0.86, 0.02, -0.14], [0.66, 0.05, -0.13]]], 0x24272b),
  ]);
}

/** A gull standing on the sand, wings folded. */
function standingGeometry() {
  return mergeGeometries([
    part(sphere(0.1, 0.95, 0.95, 2.3, 0, 0, 0).rotateX(-0.3).translate(0, 0.24, 0), 0xf4f4f2),
    part(sphere(0.068, 1, 1, 1.1, 0, 0.37, 0.16), 0xf6f6f4),
    part(new THREE.ConeGeometry(0.017, 0.085, 5).rotateX(Math.PI / 2).translate(0, 0.36, 0.25), 0xf2c230),
    part(new THREE.BoxGeometry(0.05, 0.08, 0.34).rotateX(-0.25).translate(0.085, 0.27, -0.06), 0xb9c0c7),
    part(new THREE.BoxGeometry(0.05, 0.08, 0.34).rotateX(-0.25).translate(-0.085, 0.27, -0.06), 0xb9c0c7),
    part(new THREE.BoxGeometry(0.09, 0.04, 0.12).rotateX(-0.3).translate(0, 0.2, -0.27), 0x24272b),
    part(new THREE.CylinderGeometry(0.012, 0.012, 0.17, 4).translate(0.04, 0.085, 0), 0xe39a7c),
    part(new THREE.CylinderGeometry(0.012, 0.012, 0.17, 4).translate(-0.04, 0.085, 0), 0xe39a7c),
  ]);
}

/** A small dark bird: a swift's shape, seen against the sky. */
function swiftGeometry() {
  return mergeGeometries([
    part(sphere(0.045, 1, 0.9, 2.4, 0, 0, 0), 0x2a2b30),
    ...panels([[[0.02, 0, 0.05], [0.12, 0.02, 0.0], [0.2, 0.0, -0.08], [0.02, 0, -0.04]]], 0x2a2b30),
  ]);
}

/** A material whose wings beat: each instance has aFlap = (phase, beat size, rest angle). */
function flapMaterial(time, rate) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFlapT = time;
    sh.vertexShader = 'uniform float uFlapT;\nattribute float aWing;\nattribute vec3 aFlap;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float wx = abs(aWing);
      if (wx > 0.0) {
        float th = aFlap.z + aFlap.y * sin(uFlapT * ${rate.toFixed(1)} + aFlap.x);
        th *= 1.0 + 0.45 * smoothstep(0.3, 0.8, wx);
        float wr = max(wx - 0.03, 0.0);
        transformed.x = sign(aWing) * (0.03 + wr * cos(th));
        transformed.y += wr * sin(th);
      }`);
  };
  m.customProgramCacheKey = () => 'flap' + rate;
  return m;
}

function flock(scene, geo, mat, n) {
  const g = geo.clone();
  const flap = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  g.setAttribute('aFlap', flap);
  const mesh = new THREE.InstancedMesh(g, mat, n);
  mesh.frustumCulled = false;
  mesh.userData.noAO = true;
  mesh.count = 0; // only the birds in view are written, at the front, and only they are drawn
  scene.add(mesh);
  return { mesh, flap };
}

/** Say the first k instances of a flock have been written this frame. */
function done(f, k) {
  f.mesh.count = k;
  f.mesh.instanceMatrix.needsUpdate = true;
  if (f.flap) f.flap.needsUpdate = true;
}

/** The matrix for a body at p, nose along velocity v, banked by acceleration a (as much as `lean` of it), at scale k. */
function frame(p, v, a, k = 1, lean = 0.6) {
  _z.copy(v).normalize();
  _y.copy(a).multiplyScalar(lean).add(_s.set(0, 9.8, 0)).normalize(); // lean into the turn
  _x.crossVectors(_y, _z).normalize();
  _y.crossVectors(_z, _x);
  return _m.makeBasis(_x, _y, _z).scale(_s.set(k, k, k)).setPosition(p);
}

function pose(mesh, i, p, v, a, k = 1) {
  mesh.setMatrixAt(i, frame(p, v, a, k));
}

// where gulls circle: [x, z, how far the circling drifts, height]
const GULL_SKIES = [
  [-230, 395, 60, 14], [30, 410, 70, 16], [250, 425, 60, 18], [300, 470, 30, 26],
  [-1420, -70, 70, 14], [-1420, 160, 70, 15], [-1070, 395, 40, 18],
];

export class Birds {
  constructor(game) {
    const g = (this.g = game), scene = g.world.scene, r = rng(919);
    this.t = 0;
    this.time = { value: 0 };
    const gullMat = flapMaterial(this.time, 13), swiftMat = flapMaterial(this.time, 38);

    // ---- gulls circling over the water's edge
    this.gulls = [];
    for (const [x, z, drift, h] of GULL_SKIES) {
      for (let k = 0; k < 6; k++) {
        this.gulls.push({
          sky: [x, z], bx: x + r.range(-25, 25), bz: z + r.range(-15, 15), ax: r.range(0.5, 1) * drift, az: r.range(0.2, 0.5) * drift,
          w1: r.range(0.008, 0.02), w2: r.range(0.01, 0.025), rad: r.range(16, 46), dir: r.chance(0.5) ? 1 : -1, v: r.range(8, 12),
          h: h + r.range(-5, 9), ha: r.range(1, 4), p: [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28], beat: 0, phase: r() * 6.28,
        });
      }
    }
    this.fly = flock(scene, gullGeometry(), gullMat, this.gulls.length);

    // ---- gulls standing about on the wet sand, and the same birds once they take off
    this.standers = [];
    const shore = (x0, z0, dx, dz) => {
      // walk toward the sea until the sand is nearly wet
      let x = x0, z = z0;
      for (let k = 0; k < 400 && heightAt(x, z) > SEA + 1.0; k++) { x += dx; z += dz; }
      return heightAt(x, z) > SEA + 0.4 ? [x - dx * r.range(2, 9), z - dz * r.range(2, 9)] : null;
    };
    const cluster = (at) => {
      if (!at) return;
      for (let k = r.int(2, 5); k > 0; k--) {
        const x = at[0] + r.range(-3, 3), z = at[1] + r.range(-3, 3);
        this.standers.push({ home: new THREE.Vector3(x, heightAt(x, z), z), pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: r() * 6.28, aim: 0, next: 0, state: 0, t: 0, phase: r() * 6.28 });
      }
    };
    for (let x = -340; x < 340; x += r.range(40, 75)) cluster(shore(x, 360, 0, 1)); // Harbor Beach: the sea is to the south
    for (let z = -170; z < 270; z += r.range(40, 70)) cluster(shore(CITY2.x0 - 20, z, -1, 0)); // Marisol beach: the sea is to the west
    const stand = new THREE.InstancedMesh(standingGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), this.standers.length);
    stand.frustumCulled = false;
    stand.userData.noAO = true;
    stand.count = 0;
    scene.add(stand);
    this.stand = { mesh: stand, flap: null };
    this.flee = flock(scene, gullGeometry(), gullMat, this.standers.length);
    this.standers.forEach((s) => { s.pos.copy(s.home); s.aim = s.yaw; });

    // ---- swifts in loose flocks crossing the cities: [centre x, z, reach x, z, height, speed]
    this.flocks = [[-150, 0, 260, 180, 40, 0.042], [150, -90, 230, 150, 72, 0.05], [-1080, 70, 210, 160, 48, 0.046]].map(([x, z, rx, rz, h, w], f) => {
      const birds = [];
      for (let k = 0; k < 26; k++) birds.push({ a: r.range(0.3, 0.8), b: r.range(0.3, 0.9), c: r.range(0.3, 0.8), p: r() * 6.28, q: r() * 6.28, u: r() * 6.28, sx: r.range(6, 16), sy: r.range(2, 5), sz: r.range(6, 14) });
      return { x, z, rx, rz, h, w, ph: f * 2.1, birds };
    });
    this.swifts = flock(scene, swiftGeometry(), swiftMat, this.flocks.length * 26);

    this.plane = new BannerPlane(game, scene);
  }

  /** Where gull o is at time t. */
  gullAt(o, t, out) {
    const cx = o.bx + o.ax * Math.sin(t * o.w1 + o.p[0]), cz = o.bz + o.az * Math.sin(t * o.w2 + o.p[1]);
    const a = o.p[2] + (o.dir * o.v * t) / o.rad;
    return out.set(cx + o.rad * Math.cos(a), SEA + o.h + o.ha * Math.sin(t * 0.37 + o.p[3]), cz + o.rad * Math.sin(a));
  }

  update(dt) {
    const g = this.g, cam = g.camera.position, me = g.focusPos;
    this.t += dt;
    this.time.value = this.t;
    const t = this.t, near = (x, z, d) => (x - cam.x) ** 2 + (z - cam.z) ** 2 < d * d;

    // circling gulls: drawn within 650 m of the camera
    const fly = this.fly;
    let k = 0;
    for (const o of this.gulls) {
      if (!near(o.sky[0], o.sky[1], 650)) continue;
      const h = 0.08;
      this.gullAt(o, t - h, _q);
      this.gullAt(o, t, _p);
      this.gullAt(o, t + h, _r);
      _a.copy(_r).add(_q).addScaledVector(_p, -2).divideScalar(h * h);
      pose(fly.mesh, k, _p, _s.subVectors(_r, _q), _a);
      // now and then a few beats of the wings, then a long glide
      o.beat = damp(o.beat, Math.sin(t * 0.29 + o.p[3] * 3) > 0.5 ? 0.55 : 0.03, 3, dt);
      fly.flap.setXYZ(k++, o.phase, o.beat, 0.12);
    }
    done(fly, k);

    // standing gulls: they turn about, and take off when somebody comes close
    const st = this.stand.mesh, fl = this.flee.mesh;
    let ks = 0, kf = 0;
    this.standers.forEach((s) => {
      if (!near(s.home.x, s.home.z, 260)) return;
      const d = Math.hypot(me.x - s.pos.x, me.z - s.pos.z);
      if (s.state === 0) {
        if (d < 7 && Math.abs(me.y - s.pos.y) < 4) {
          s.state = 1;
          s.t = 0;
          const a = Math.atan2(s.pos.x - me.x, s.pos.z - me.z) + (Math.random() - 0.5);
          s.vel.set(Math.sin(a) * 8, 3.2, Math.cos(a) * 8);
        } else if (t > s.next) {
          s.next = t + 2 + Math.random() * 6;
          s.aim = s.yaw + (Math.random() - 0.5) * 2.4;
        }
        s.yaw = damp(s.yaw, s.aim, 4, dt);
        _m.makeRotationY(s.yaw).setPosition(s.pos);
        st.setMatrixAt(ks++, _m);
      } else if (s.state === 1) {
        s.t += dt;
        s.vel.y = Math.max(0.6, s.vel.y - dt * 0.6);
        s.pos.addScaledVector(s.vel, dt);
        pose(fl, kf, s.pos, s.vel, _a.set(0, 0, 0));
        this.flee.flap.setXYZ(kf++, s.phase, 0.6, 0.15);
        if (s.t > 7) s.state = 2;
      } else if (Math.hypot(me.x - s.home.x, me.z - s.home.z) > 45) {
        // gone until nobody is near the spot, then back as if it had never left
        s.state = 0;
        s.pos.copy(s.home);
      }
    });
    done(this.stand, ks);
    done(this.flee, kf);

    // swifts: each flock follows a figure of eight, each bird weaving about the middle of it
    const sw = this.swifts;
    let kw = 0;
    this.flocks.forEach((f) => {
      const ang = t * f.w + f.ph, cx = f.x + f.rx * Math.sin(ang), cz = f.z + f.rz * Math.sin(2 * ang + 1);
      if (!near(cx, cz, 700)) return;
      const vx = f.rx * f.w * Math.cos(ang), vz = 2 * f.rz * f.w * Math.cos(2 * ang + 1);
      f.birds.forEach((b) => {
        const i = kw++;
        const ox = b.sx * Math.sin(t * b.a + b.p), oy = b.sy * Math.sin(t * b.b + b.q), oz = b.sz * Math.cos(t * b.c + b.u);
        _p.set(cx + ox, SEA + f.h + oy, cz + oz);
        _r.set(vx + b.sx * b.a * Math.cos(t * b.a + b.p), b.sy * b.b * Math.cos(t * b.b + b.q), vz - b.sz * b.c * Math.sin(t * b.c + b.u));
        pose(sw.mesh, i, _p, _r, _a.set(-ox, 0, -oz).multiplyScalar(0.3), 1.2);
        sw.flap.setXYZ(i, b.q, Math.sin(t * 0.7 + b.p) > -0.3 ? 0.8 : 0.05, 0.1);
      });
    });
    done(sw, kw);

    this.plane.update(dt);
  }
}

// ---------------------------------------------------------------- the banner plane

const ADS = [
  ['SALT & LIME', 'SUNSET HAPPY HOUR ON MARISOL BEACH'],
  ['SILVER REEF CASINO', 'FEELING LUCKY TONIGHT?'],
  ['PIXEL PALACE', 'TWO GAMES FOR THE PRICE OF ONE'],
  ['TIDE BAR', 'COLD DRINKS ON HARBOR BEACH'],
];
const BANNER = 22; // metres of banner

/** A small high-wing plane, nose along +z. */
function planeGeometry() {
  const W = 0xf6f4ef, RED = 0xd4342c, DARK = 0x1c2228;
  const p = (geo, c) => part(geo, c);
  return mergeGeometries([
    p(new THREE.CylinderGeometry(0.55, 0.52, 2.4, 10).rotateX(Math.PI / 2).translate(0, 0, 0.4), W),
    p(new THREE.CylinderGeometry(0.52, 0.14, 3.8, 10).rotateX(Math.PI / 2).translate(0, 0.05, -2.7), W),
    p(new THREE.CylinderGeometry(0.34, 0.55, 1.0, 10).rotateX(Math.PI / 2).translate(0, 0, 2.1), RED),
    p(new THREE.ConeGeometry(0.15, 0.35, 8).rotateX(Math.PI / 2).translate(0, 0, 2.75), DARK),
    p(new THREE.BoxGeometry(1.02, 0.42, 1.3).translate(0, 0.34, 0.75), DARK),
    p(new THREE.BoxGeometry(1.14, 0.12, 4.4).translate(0, -0.05, -0.7), RED),
    p(new THREE.BoxGeometry(10.6, 0.13, 1.45).translate(0, 0.62, 0.55), W),
    p(new THREE.BoxGeometry(0.9, 0.14, 1.46).translate(4.9, 0.62, 0.55), RED),
    p(new THREE.BoxGeometry(0.9, 0.14, 1.46).translate(-4.9, 0.62, 0.55), RED),
    p(new THREE.BoxGeometry(0.06, 1.0, 0.1).rotateZ(0.75).translate(0.8, 0.12, 0.7), DARK),
    p(new THREE.BoxGeometry(0.06, 1.0, 0.1).rotateZ(-0.75).translate(-0.8, 0.12, 0.7), DARK),
    p(new THREE.BoxGeometry(0.1, 1.25, 1.1).translate(0, 0.72, -4.1), RED),
    p(new THREE.BoxGeometry(3.4, 0.08, 0.8).translate(0, 0.12, -4.15), W),
    p(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 10).rotateZ(Math.PI / 2).translate(0.85, -0.82, 1.0), DARK),
    p(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 10).rotateZ(Math.PI / 2).translate(-0.85, -0.82, 1.0), DARK),
    p(new THREE.BoxGeometry(1.7, 0.06, 0.1).translate(0, -0.6, 1.0), DARK),
  ]);
}

/** The banner: two faces back to back, each reading the right way from its own side, rippling as it is dragged. */
function bannerMesh(time) {
  const tex = canvasTex(1024, 128, () => {});
  const draw = (ad) => {
    const c = tex.image, x = c.getContext('2d');
    x.fillStyle = '#fbf8f0';
    x.fillRect(0, 0, 1024, 128);
    x.strokeStyle = '#d4342c';
    x.lineWidth = 6;
    x.strokeRect(5, 5, 1014, 118);
    x.textBaseline = 'middle';
    x.font = '800 54px "Hanken Grotesk Variable", system-ui, sans-serif';
    const head = ad[0] + '  ·  ', w1 = x.measureText(head).width;
    x.font = '600 40px "Hanken Grotesk Variable", system-ui, sans-serif';
    const w2 = x.measureText(ad[1]).width, k = Math.min(1, 960 / (w1 + w2));
    x.save();
    x.translate(512 - ((w1 + w2) * k) / 2, 66);
    x.scale(k, 1);
    x.fillStyle = '#d4342c';
    x.font = '800 54px "Hanken Grotesk Variable", system-ui, sans-serif';
    x.fillText(head, 0, 0);
    x.fillStyle = '#1c2a44';
    x.font = '600 40px "Hanken Grotesk Variable", system-ui, sans-serif';
    x.fillText(ad[1], w1, 2);
    x.restore();
    tex.needsUpdate = true;
  };
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFlapT = time;
    sh.vertexShader = 'uniform float uFlapT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.x += sin(position.z * 0.7 + uFlapT * 9.0) * 0.32 * smoothstep(-1.0, -${BANNER.toFixed(1)}, position.z);`);
  };
  mat.customProgramCacheKey = () => 'banner';
  const a = new THREE.PlaneGeometry(BANNER, 2.8, 40, 1).translate(-BANNER / 2, 0, 0).rotateY(-Math.PI / 2);
  const b = new THREE.PlaneGeometry(BANNER, 2.8, 40, 1).translate(BANNER / 2, 0, 0).rotateY(Math.PI / 2);
  const mesh = new THREE.Mesh(mergeGeometries([a, b]), mat);
  mesh.userData.noAO = true;
  return { mesh, draw };
}

class BannerPlane {
  constructor(game, scene) {
    this.g = game;
    // out over the water off Harbor Beach, round the lighthouse, across to Marisol, up and down its beach, and back
    const pts = [[-500, 440], [0, 448], [430, 480], [560, 580], [420, 650], [0, 610], [-520, 560], [-950, 430], [-1300, 360], [-1480, 250], [-1490, 0],
      [-1480, -210], [-1560, -310], [-1640, -170], [-1620, 140], [-1520, 430], [-1120, 530], [-760, 490]];
    this.path = new THREE.CatmullRomCurve3(pts.map(([x, z], i) => new THREE.Vector3(x, 62 + (i % 3) * 5, z)), true, 'centripetal');
    this.len = this.path.getLength();
    this.s = 0;
    this.v = 36;
    this.lap = 0;
    this.time = { value: 0 };
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 });
    this.body = new THREE.Mesh(planeGeometry(), mat);
    this.body.matrixAutoUpdate = false;
    this.prop = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.9, 0.05), new THREE.MeshStandardMaterial({ color: 0x1c2228 }));
    this.prop.position.set(0, 0, 2.95);
    this.body.add(this.prop);
    this.banner = bannerMesh(this.time);
    this.banner.draw(ADS[0]);
    this.pole = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.1, 0.08), mat);
    this.pole.position.set(0, 0, 0.05);
    this.flag = new THREE.Group();
    this.flag.add(this.banner.mesh, this.pole);
    const rope = new THREE.BufferGeometry();
    rope.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.rope = new THREE.Line(rope, new THREE.LineBasicMaterial({ color: 0x2b2f35 }));
    this.rope.frustumCulled = false;
    for (const o of [this.body, this.flag, this.rope]) { o.userData.noAO = true; scene.add(o); }
    this.sound = null;
  }

  at(s, out) {
    return this.path.getPointAt((((s / this.len) % 1) + 1) % 1, out);
  }

  update(dt) {
    const g = this.g, sky = g.sky;
    // it flies by day, in fair weather
    const up = sky.dayLight > 0.4 && sky.wx.rain < 0.4 && sky.wx.fog < 0.5;
    this.body.visible = this.flag.visible = this.rope.visible = up;
    this.hum(up);
    if (!up) return;
    this.time.value += dt;
    const was = Math.floor(this.s / this.len);
    this.s += this.v * dt;
    const lap = Math.floor(this.s / this.len);
    if (lap !== was) this.banner.draw(ADS[lap % ADS.length]);
    const h = 0.4, d = this.v * h;
    this.at(this.s - d, _q);
    this.at(this.s, _p);
    this.at(this.s + d, _r);
    _a.copy(_r).add(_q).addScaledVector(_p, -2).divideScalar(h * h);
    this.body.matrix.copy(frame(_p, _s.subVectors(_r, _q), _a, 1, 1));
    this.body.matrixWorldNeedsUpdate = true;
    this.prop.rotation.z += dt * 70;
    // the banner follows the same line, twenty-odd metres behind, hanging straight
    const back = this.s - 14;
    this.at(back - 1, _q);
    this.at(back, _r);
    _z.subVectors(_r, _q).normalize();
    _x.crossVectors(UP, _z).normalize();
    _y.crossVectors(_z, _x);
    this.flag.matrixAutoUpdate = false;
    this.flag.matrix.makeBasis(_x, _y, _z).setPosition(_r.x, _r.y - 1.2, _r.z);
    this.flag.matrixWorldNeedsUpdate = true;
    const rp = this.rope.geometry.attributes.position;
    _a.set(0, 0, -4.4).applyMatrix4(this.body.matrix);
    rp.setXYZ(0, _a.x, _a.y, _a.z);
    rp.setXYZ(1, _r.x, _r.y, _r.z);
    rp.needsUpdate = true;
    this.dist = g.camera.position.distanceTo(_p);
  }

  /** A faint engine drone, louder as it passes. */
  hum(up) {
    const A = this.g.audio, ctx = A.ctx;
    if (!ctx) return;
    if (!this.sound) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), gain = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = 88;
      o2.type = 'square';
      o2.frequency.value = 131;
      f.type = 'lowpass';
      f.frequency.value = 650;
      gain.gain.value = 0;
      o.connect(f);
      o2.connect(f);
      f.connect(gain).connect(A.sfx || A.master);
      o.start();
      o2.start();
      this.sound = { gain, o };
    }
    const k = up && this.dist ? clamp(1 - this.dist / 420, 0, 1) : 0;
    this.sound.gain.gain.setTargetAtTime(0.045 * k * k, ctx.currentTime, 0.2);
  }
}
