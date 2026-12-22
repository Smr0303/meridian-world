import * as THREE from 'three';

/**
 * Realistic bodies for the jointed figures in character.js.
 *
 * Each avatar is a skinned mesh from the Microsoft Rocketbox library (MIT, see public/models/people/SOURCES.md),
 * reduced to 23 bones. A figure keeps its simple jointed rig; the skin follows either that rig, bone for bone,
 * or a motion-capture clip, and the two are blended per part of the body. Nothing here needs the main loop:
 * the bones are brought up to date when the renderer is about to draw the figure.
 */

const BASE = import.meta.env.BASE_URL + 'models/people/';
const OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).has('procedural');

const NB = 23;
const PARENT = [-1, 0, 1, 2, 3, 4, 5, 5, 7, 8, 9, 5, 11, 12, 13, 2, 15, 16, 17, 2, 19, 20, 21];
const PELVIS = 1, HEAD = 6, L_UP = 8, L_FORE = 9, L_HAND = 10, R_UP = 12, R_FORE = 13, R_HAND = 14;
const L_THIGH = 15, L_CALF = 16, L_FOOT = 17, R_THIGH = 19, R_CALF = 20, R_FOOT = 21;
// the rig joint that steers each bone: 0 hips, 1 chest, 2 head, 3/4 left arm, 5/6 right arm, 7/8 left leg, 9/10 right leg, 11 halfway from hips to chest
const JOINT = [0, 0, 0, 11, 1, 1, 2, 1, 3, 4, 4, 1, 5, 6, 6, 7, 8, 8, 8, 9, 10, 10, 10];
// the part of the body each bone blends with: 0 legs and hips, 1 torso, 2 head, 3 left arm, 4 right arm
const PART = [0, 0, 0, 1, 1, 1, 2, 3, 3, 3, 3, 4, 4, 4, 4, 0, 0, 0, 0, 0, 0, 0, 0];
const LOWER = 0, TORSO = 1, ARM_R = 4;
// how much of each part the rig keeps, by pose; anything not listed is the rig's alone
const MASKS = {
  walk: [0, 0, 0, 0, 0],
  dance: [0, 0, 0, 0, 0],
  aim: [0, 0.75, 1, 1, 1],
  hands: [0, 0.5, 0.6, 1, 1],
};
const RIG = [1, 1, 1, 1, 1];
const FLAT = { pistol: 0x15161a, combat_knife: 0x2a2b2e }; // small parts that carry no texture of their own

// who wears what
const ROSTER = {
  m: ['Male_Adult_01', 'Male_Adult_10', 'Male_Adult_12', 'Male_Adult_14', 'Male_Adult_17', 'Male_Adult_18', 'Delivery_Male_01', 'Business_Male_05'],
  f: ['Female_Adult_01', 'Female_Adult_02', 'Female_Adult_13', 'Female_Adult_17', 'Business_Female_04', 'Female_Party_01', 'Female_Party_02'],
  police: { m: ['Police_Male_03', 'Police_Male_07'], f: ['Security_Female_01'] },
  guard: { m: ['Security_Male_01'], f: ['Security_Female_01'] },
  swat: { m: ['Police_Male_02'], f: ['Police_Male_02'] },
  army: { m: ['Military_Male_01', 'Military_Male_05'], f: ['Military_Male_05'] },
  party: { m: ['Male_Adult_10', 'Male_Adult_12', 'Business_Male_05'], f: ['Female_Party_01', 'Female_Party_02', 'Female_Adult_13', 'Female_Adult_01'] },
  beach: { m: ['Male_Adult_10', 'Male_Adult_12'], f: ['Sports_Female_01', 'Female_Party_01', 'Female_Party_02'] },
};
const FEMALE = /Female/;

/** The avatar a look should wear when it does not name one. The choice is fixed by the look itself, so nothing random is drawn. */
export function modelFor(look) {
  const sex = look.female ? 'f' : 'm';
  const list = look.unit && ROSTER[look.unit] ? ROSTER[look.unit][sex] : ROSTER[sex];
  const n = ((look.skin ?? 0) * 7 + (look.hair ?? 0) * 13 + (look.shirt ?? 0) * 3 + (look.pants ?? 0) * 5 + Math.round((look.height ?? 1) * 1000)) >>> 0;
  return list[n % list.length];
}

const ONE = new THREE.Vector3(1, 1, 1), DOWN = new THREE.Vector3(0, -1, 0), IDENTITY = new THREE.Matrix4();
const textures = new THREE.TextureLoader();
const defs = new Map();
let clips = null, clipsAsked = false;

async function fetchBin(file, magic) {
  const res = await fetch(BASE + file);
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  const buf = await res.arrayBuffer(), dv = new DataView(buf);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== magic) throw new Error(`${file}: not a ${magic} file`);
  const n = dv.getUint32(4, true);
  return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), buf, base: 8 + n };
}

function loadClips() {
  if (clipsAsked) return;
  clipsAsked = true;
  fetchBin('clips.bin', 'MCL1').then(({ head, buf, base }) => {
    const out = {};
    for (const [name, c] of Object.entries(head.clips)) {
      out[name] = {
        ...c, length: c.frames / c.fps,
        pos: new Float32Array(buf, base + c.at, c.frames * 3),
        rot: new Int16Array(buf, base + c.at + c.frames * 12, c.frames * NB * 4),
      };
    }
    clips = out;
  }).catch((err) => console.warn('Meridian: motion clips did not load, people will move by the rig alone.', err));
}

/** Everything shared by the people wearing one avatar. */
function getDef(name) {
  let def = defs.get(name);
  if (def) return def;
  def = { name, ready: false };
  defs.set(name, def);
  def.promise = (async () => {
    const { head, buf, base } = await fetchBin(name + '.bin', 'MAV1');
    const maps = await Promise.all(head.parts.map((p) => (p.name in FLAT ? null : textures.loadAsync(`${BASE}${name}_${p.name}.${p.name === 'opacity' ? 'png' : 'jpg'}`))));
    const at = head.at, nv = head.nv;
    const attrs = {
      position: new THREE.BufferAttribute(new Float32Array(buf, base + at.position, nv * 3), 3),
      uv: new THREE.BufferAttribute(new Float32Array(buf, base + at.uv, nv * 2), 2),
      normal: new THREE.BufferAttribute(new Int8Array(buf, base + at.normal, nv * 3), 3, true),
      skinIndex: new THREE.BufferAttribute(new Uint8Array(buf, base + at.skinIndex, nv * 4), 4),
      skinWeight: new THREE.BufferAttribute(new Uint8Array(buf, base + at.skinWeight, nv * 4), 4, true),
    };
    const index = new THREE.BufferAttribute(head.wide ? new Uint32Array(buf, base + at.index, head.ni) : new Uint16Array(buf, base + at.index, head.ni), 1);
    const geo = () => {
      const g = new THREE.BufferGeometry();
      for (const k in attrs) g.setAttribute(k, attrs[k]);
      g.setIndex(index);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3);
      return g;
    };
    // hair, lashes and the like are cut out by their alpha and kept apart so the ambient-shadow pass can skip them
    def.solid = geo();
    def.materials = [];
    head.parts.forEach((p, i) => {
      const map = maps[i];
      if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
      if (p.name === 'opacity') {
        def.sheer = geo();
        def.sheer.setDrawRange(p.start, p.count);
        def.sheerMaterial = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.7 });
      } else {
        def.solid.addGroup(p.start, p.count, def.materials.length);
        def.materials.push(new THREE.MeshStandardMaterial(map ? { map, roughness: p.name === 'head' ? 0.66 : 0.84 } : { color: FLAT[p.name], roughness: 0.5, metalness: 0.4 }));
      }
    });

    // the bind pose, and how each bone sits relative to the rig joint that steers it
    const bp = head.bones.map((b) => new THREE.Vector3().fromArray(b.p)), bq = head.bones.map((b) => new THREE.Quaternion().fromArray(b.q));
    def.lp = bp.map((p, i) => (i ? p.clone().sub(bp[PARENT[i]]).applyQuaternion(bq[PARENT[i]].clone().invert()) : p.clone()));
    def.inverses = bp.map((p, i) => new THREE.Matrix4().compose(p, bq[i], ONE).invert());
    def.C = bq.map((q) => q.clone());
    // the rig rests with straight limbs hanging down; the avatar was bound with its arms held out and its joints a little bent
    for (const [up, mid, end, hand] of [[L_UP, L_FORE, L_HAND, true], [R_UP, R_FORE, R_HAND, true], [L_THIGH, L_CALF, L_FOOT, false], [R_THIGH, R_CALF, R_FOOT, false]]) {
      const a1 = new THREE.Quaternion().setFromUnitVectors(bp[mid].clone().sub(bp[up]).normalize(), DOWN);
      const a2 = new THREE.Quaternion().setFromUnitVectors(bp[end].clone().sub(bp[mid]).normalize().applyQuaternion(a1), DOWN).multiply(a1);
      def.C[up].premultiply(a1);
      def.C[mid].premultiply(a2);
      if (hand) def.C[end].premultiply(a2);
    }
    def.Cinv = def.C[R_FORE].clone().invert();
    def.ks = 1.54 / bp[HEAD].y; // every avatar stands 1.76 m before the look's own height is applied
    def.hip = bp[PELVIS].y / 0.93;
    def.leg = bp[L_CALF].distanceTo(bp[L_THIGH]) + bp[L_FOOT].distanceTo(bp[L_CALF]) + bp[L_FOOT].y;
    def.female = FEMALE.test(name);
    def.ready = true;
    return def;
  })();
  def.promise.catch((err) => console.warn(`Meridian: avatar ${name} did not load, the drawn figure stays.`, err));
  return def;
}

// scratch space shared by every figure: one is brought up to date at a time
const _L = Array.from({ length: NB }, () => new THREE.Quaternion()), _W = Array.from({ length: NB }, () => new THREE.Quaternion());
const _P = Array.from({ length: NB }, () => new THREE.Vector3()), _J = Array.from({ length: 12 }, () => new THREE.Quaternion());
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _root = new THREE.Vector3(), _root2 = new THREE.Vector3();
const _t = new THREE.Vector3(), _e = new THREE.Vector3(), _n = new THREE.Vector3(), _pole = new THREE.Vector3();
const _a = new Float32Array(NB * 4), _b = new Float32Array(NB * 4);

/** One frame of a clip into `out` (x, y, z, w per bone) and the root's place into `pos`, in leg lengths. */
function sample(clip, t, out, pos) {
  const f = (((t * clip.fps) % clip.frames) + clip.frames) % clip.frames, i0 = Math.floor(f), i1 = (i0 + 1) % clip.frames, k = f - i0, R = clip.rot;
  let a = i0 * NB * 4, b = i1 * NB * 4;
  for (let o = 0; o < NB * 4; o += 4, a += 4, b += 4) {
    const ax = R[a], ay = R[a + 1], az = R[a + 2], aw = R[a + 3];
    let bx = R[b], by = R[b + 1], bz = R[b + 2], bw = R[b + 3];
    if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
    out[o] = ax + (bx - ax) * k; out[o + 1] = ay + (by - ay) * k; out[o + 2] = az + (bz - az) * k; out[o + 3] = aw + (bw - aw) * k;
  }
  const P = clip.pos, p0 = i0 * 3, p1 = i1 * 3;
  pos.set(P[p0] + (P[p1] - P[p0]) * k, P[p0 + 1] + (P[p1 + 1] - P[p0 + 1]) * k, P[p0 + 2] + (P[p1 + 2] - P[p0 + 2]) * k);
}

class Skin {
  constructor(def, c) {
    this.def = def;
    this.c = c;
    this.bones = Array.from({ length: NB }, () => new THREE.Bone());
    this.skeleton = new THREE.Skeleton(this.bones, def.inverses);
    this.group = new THREE.Group();
    this.group.scale.setScalar(def.ks);
    this.sphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3);
    const add = (geometry, material) => {
      const m = new THREE.SkinnedMesh(geometry, material);
      m.bindMode = THREE.DetachedBindMode;
      m.bind(this.skeleton, IDENTITY);
      m.boundingSphere = this.sphere;
      m.castShadow = true;
      this.group.add(m);
      return m;
    };
    // people are left out of the ambient-shadow pass: drawing every body a third time costs more than it shows
    add(def.solid, def.materials).userData.noAO = true;
    if (def.sheer) add(def.sheer, def.sheerMaterial).userData.noAO = true;
    // a held thing rides here, where the visible hand is
    this.grip = new THREE.Group();
    this.grip.matrixAutoUpdate = false;
    this.sex = def.female ? 'f' : 'm';
    this.k = new Float32Array(RIG); // how much of each part follows the rig rather than a clip
    this.want = RIG;
    this.clip = null;
    this.t = Math.random() * 10;
    this.old = null;
    this.oldT = 0;
    this.fade = 0;
    this.gait = '';
    this.second = Math.random() < 0.5;
    this.strike = 0;
    this.reach = 0; // how far the left hand has come over to steady the gun
    this.dirty = true; // the figure's own update has run since the bones were last set
    this.fresh = false; // the bones have been set since the renderer last took them
    this.sum = NaN;
    this.joints = [c.hips, c.chest, c.head, c.armL.a, c.armL.b, c.armR.a, c.armR.b, c.legL.a, c.legL.b, c.legR.a, c.legR.b];
    const skin = this, refresh = THREE.Skeleton.prototype.update;
    this.skeleton.update = function () { if (skin.settle()) refresh.call(this); };
  }

  /** Called from the figure's own update: choose and advance the motion, and decide who drives what. */
  advance(dt, speed, pose) {
    const mask = clips ? MASKS[pose] : null;
    this.want = mask || RIG;
    if (mask) {
      let gait = this.gait;
      if (pose === 'dance') gait = this.second ? '_dance2' : '_dance';
      else if (speed < (gait === '_idle' ? 0.3 : 0.2)) gait = '_idle';
      else if (speed < (gait === '_run' ? 1.9 : 2.2)) gait = '_walk';
      else gait = '_run';
      const clip = clips[this.sex + gait];
      if (clip !== this.clip) {
        const stride = this.clip && this.clip.speed && clip.speed; // carry the step across walk and run
        this.old = this.clip;
        this.oldT = this.t;
        this.fade = this.clip ? 1 : 0;
        this.t = stride ? (this.t / this.clip.length) * clip.length : Math.random() * clip.length;
        this.clip = clip;
        this.gait = gait;
      }
      const rate = clip.speed ? THREE.MathUtils.clamp(speed / clip.speed, 0.55, gait === '_run' ? 2.3 : 1.75) : 1; // feet keep pace with the ground
      this.t = (this.t + dt * rate) % clip.length;
      if (this.fade > 0) {
        this.fade = Math.max(0, this.fade - dt * 4.5);
        this.oldT += dt * (this.old.speed ? THREE.MathUtils.clamp(speed / this.old.speed, 0.6, 2.3) : 1);
      }
    }
    const ease = 1 - Math.exp(-(mask ? 9 : 14) * dt);
    for (let g = 0; g < 5; g++) this.k[g] += (this.want[g] - this.k[g]) * ease;
    const s = this.strike;
    if (s > 0) { this.k[ARM_R] = Math.max(this.k[ARM_R], s); this.k[TORSO] = Math.max(this.k[TORSO], s * 0.8); }
    this.dirty = true;
    this.reach += ((pose === 'aim' && this.c.held ? 1 : 0) - this.reach) * (1 - Math.exp(-10 * dt));
    if (this.c.held) this.pose(); // a gun's muzzle must be right before anything is drawn
  }

  /** A number that changes whenever a joint of the rig does. */
  stamp() {
    const p = this.c.hips.position, js = this.joints;
    let sum = p.x * 3.1 + p.y * 5.3 + p.z * 7.7;
    for (let i = 0; i < 11; i++) { const q = js[i].quaternion; sum += (q.x * 1.3 + q.y * 1.7 + q.z * 2.3 + q.w) * (i + 1); }
    return sum;
  }

  /** The renderer is about to draw the figure: bring the bones up to date. Returns whether they changed. */
  settle() {
    const sum = this.stamp();
    if (this.dirty || sum !== this.sum) {
      if (!this.dirty) this.k.set(RIG); // something outside the figure's own update moved the joints: a fall, or getting up
      this.pose(sum);
    }
    const fresh = this.fresh;
    this.fresh = false;
    return fresh;
  }

  pose(sum = this.stamp()) {
    const c = this.c, def = this.def, k = this.k, js = this.joints;
    this.dirty = false;
    this.fresh = true;
    this.sum = sum;
    const mocap = this.clip && (k[0] < 0.999 || k[1] < 0.999 || k[2] < 0.999 || k[3] < 0.999 || k[4] < 0.999);
    const rig = !mocap || k[0] > 0.001 || k[1] > 0.001 || k[2] > 0.001 || k[3] > 0.001 || k[4] > 0.001;
    if (mocap) {
      sample(this.clip, this.t, _a, _root);
      if (this.fade > 0 && this.old) {
        sample(this.old, this.oldT, _b, _root2);
        const f = this.fade * this.fade * (3 - 2 * this.fade);
        _root.lerp(_root2, f);
        for (let o = 0; o < NB * 4; o += 4) {
          const s = _a[o] * _b[o] + _a[o + 1] * _b[o + 1] + _a[o + 2] * _b[o + 2] + _a[o + 3] * _b[o + 3] < 0 ? -f : f, e = 1 - f;
          _a[o] = _a[o] * e + _b[o] * s; _a[o + 1] = _a[o + 1] * e + _b[o + 1] * s; _a[o + 2] = _a[o + 2] * e + _b[o + 2] * s; _a[o + 3] = _a[o + 3] * e + _b[o + 3] * s;
        }
      }
      for (let i = 0; i < NB; i++) {
        _L[i].set(_a[i * 4], _a[i * 4 + 1], _a[i * 4 + 2], _a[i * 4 + 3]).normalize();
        if (i) _L[i].premultiply(_L[PARENT[i]]); // local to model space, parents first
      }
      _root.multiplyScalar(def.leg);
    }
    if (rig) {
      _J[0].copy(js[0].quaternion);
      _J[1].multiplyQuaternions(_J[0], js[1].quaternion);
      _J[2].multiplyQuaternions(_J[1], js[2].quaternion);
      _J[3].multiplyQuaternions(_J[1], js[3].quaternion);
      _J[4].multiplyQuaternions(_J[3], js[4].quaternion);
      _J[5].multiplyQuaternions(_J[1], js[5].quaternion);
      _J[6].multiplyQuaternions(_J[5], js[6].quaternion);
      _J[7].multiplyQuaternions(_J[0], js[7].quaternion);
      _J[8].multiplyQuaternions(_J[7], js[8].quaternion);
      _J[9].multiplyQuaternions(_J[0], js[9].quaternion);
      _J[10].multiplyQuaternions(_J[9], js[10].quaternion);
      _J[11].copy(_J[0]).slerp(_J[1], 0.5);
    }
    for (let i = 0; i < NB; i++) {
      const w = k[PART[i]], W = _W[i];
      if (!mocap || w >= 0.999) W.multiplyQuaternions(_J[JOINT[i]], def.C[i]);
      else if (w <= 0.001) W.copy(_L[i]);
      else W.copy(_L[i]).slerp(_q.multiplyQuaternions(_J[JOINT[i]], def.C[i]), w);
      const P = _P[i];
      if (i) P.copy(def.lp[i]).applyQuaternion(_W[PARENT[i]]).add(_P[PARENT[i]]);
      else {
        P.set(c.hips.position.x / def.ks, c.hips.position.y * def.hip, c.hips.position.z / def.ks);
        if (mocap) P.lerp(_root, 1 - k[LOWER]);
      }
      this.bones[i].matrixWorld.compose(P, W, ONE);
    }
    this.sphere.center.copy(_P[PELVIS]);
    if (c.held) {
      // the frame the rig's forearm would have if it lay where the visible forearm lies, moved so the palms coincide
      const g = this.grip;
      g.quaternion.multiplyQuaternions(_W[R_FORE], def.Cinv);
      _v.subVectors(_P[R_HAND], _P[R_FORE]).normalize().multiplyScalar(0.035).add(_P[R_HAND]).multiplyScalar(def.ks);
      g.position.set(0, 0.315, 0).applyQuaternion(g.quaternion).add(_v);
      g.updateMatrix();
      g.updateMatrixWorld(true);
      if (this.reach > 0.01) this.steady(c.held.userData.support, this.reach);
    }
  }

  /** Bring the left hand to the point `at` of the held thing (in the thing's own space) by bending the arm at the elbow. */
  steady(at, weight) {
    const def = this.def, g = this.grip, S = _P[L_UP], a = def.lp[L_FORE].length(), b = def.lp[L_HAND].length() + 0.07;
    _t.copy(at).applyQuaternion(g.quaternion).add(g.position).divideScalar(def.ks).sub(S);
    const far = _t.length(), d = THREE.MathUtils.clamp(far, Math.abs(a - b) + 0.01, a + b - 0.004);
    _t.divideScalar(far);
    const along = (a * a + d * d - b * b) / (2 * a * d);
    _pole.set(0.45, -1, -0.25).addScaledVector(_t, -_pole.dot(_t)).normalize(); // the elbow hangs down and a little out
    _e.copy(_t).multiplyScalar(a * along).addScaledVector(_pole, a * Math.sqrt(Math.max(0, 1 - along * along)));
    // swing the upper arm onto the elbow, then the forearm (and the hand with it) onto the target
    _n.copy(def.lp[L_FORE]).normalize().applyQuaternion(_W[L_UP]);
    _q.setFromUnitVectors(_n, _v.copy(_e).normalize()).multiply(_W[L_UP]);
    _W[L_UP].slerp(_q, weight);
    _P[L_FORE].copy(def.lp[L_FORE]).applyQuaternion(_W[L_UP]).add(S);
    _v.copy(_t).multiplyScalar(d).add(S).sub(_P[L_FORE]).normalize();
    _n.copy(def.lp[L_HAND]).normalize().applyQuaternion(_W[L_FORE]);
    _q.setFromUnitVectors(_n, _v);
    const swing = _q.clone();
    _W[L_FORE].slerp(_q.multiply(_W[L_FORE]), weight);
    _W[L_HAND].slerp(swing.multiply(_W[L_HAND]), weight);
    _P[L_HAND].copy(def.lp[L_HAND]).applyQuaternion(_W[L_FORE]).add(_P[L_FORE]);
    for (const i of [L_UP, L_FORE, L_HAND]) this.bones[i].matrixWorld.compose(_P[i], _W[i], ONE);
  }

  dispose() {
    this.skeleton.dispose();
    this.group.removeFromParent();
    this.grip.removeFromParent();
  }
}

/**
 * Dress the figure `c` (from createCharacter) in the avatar called `name`. `ready(skin)` is called once the body
 * is loaded, unless the figure asked for a different one in the meantime; if loading fails it is never called.
 */
export function wear(c, name, ready) {
  if (OFF || !name) return;
  loadClips();
  const def = getDef(name);
  c.wanted = name;
  const go = () => { if (c.wanted === name) ready(new Skin(def, c)); };
  if (def.ready) go();
  else def.promise.then(go, () => {});
}
