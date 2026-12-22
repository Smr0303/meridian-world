import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep } from '../core/util.js';
import { wear, modelFor } from './avatar.js';

// colour slots: every vertex of the figure names the part of the outfit it belongs to
const SKIN = 0, SHIRT = 1, PANTS = 2, SHOES = 3, HAIR = 4, DARK = 5, TRIM = 6, SLEEVE = 7, SHIN = 8, LIP = 9, WHITE = 10, BROW = 11;

/** A closed tube through elliptical rings [y, halfWidth, halfDepth, zOffset], listed bottom to top. */
function loft(rings, seg = 10) {
  const pos = [], idx = [], n = rings.length;
  for (const [y, rx, rz, cz = 0] of rings) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(Math.sin(a) * rx, y, Math.cos(a) * rz + cz);
    }
  }
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * seg + i, b = j * seg + ((i + 1) % seg), c = a + seg, d = b + seg;
      idx.push(a, b, d, a, d, c);
    }
  }
  const bottom = pos.length / 3;
  pos.push(0, rings[0][0], rings[0][3] || 0, 0, rings[n - 1][0], rings[n - 1][3] || 0);
  for (let i = 0; i < seg; i++) {
    idx.push(bottom, (i + 1) % seg, i, bottom + 1, (n - 1) * seg + i, (n - 1) * seg + ((i + 1) % seg));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Join [geometry, slot] pairs into one geometry that remembers each vertex's slot. */
function merge(parts) {
  const pos = [], nor = [], slot = [];
  for (const [g0, s] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) slot.push(s);
  }
  return { position: new THREE.Float32BufferAttribute(pos, 3), normal: new THREE.Float32BufferAttribute(nor, 3), slot };
}

const ball = (r, sx, sy, sz, x, y, z, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz).translate(x, y, z);
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

const HEAD = [
  [loft([[-0.122, 0.028, 0.03, 0.03], [-0.105, 0.05, 0.055, 0.026], [-0.075, 0.07, 0.078, 0.014], [-0.035, 0.083, 0.094, 0.004], [0.01, 0.089, 0.102], [0.055, 0.088, 0.104, -0.004], [0.092, 0.076, 0.094, -0.008], [0.116, 0.052, 0.068, -0.01], [0.128, 0.016, 0.022, -0.01]], 14), SKIN],
  [ball(0.016, 0.85, 1.3, 1, 0, -0.022, 0.102, 6, 5), SKIN],
  [ball(0.022, 0.4, 1, 0.7, 0.089, -0.002, -0.004, 6, 5), SKIN],
  [ball(0.022, 0.4, 1, 0.7, -0.089, -0.002, -0.004, 6, 5), SKIN],
  [ball(0.012, 1.3, 0.72, 0.5, 0.035, 0.012, 0.0925, 8, 5), WHITE],
  [ball(0.012, 1.3, 0.72, 0.5, -0.035, 0.012, 0.0925, 8, 5), WHITE],
  [ball(0.0062, 1, 1, 0.6, 0.035, 0.012, 0.0975, 6, 4), DARK],
  [ball(0.0062, 1, 1, 0.6, -0.035, 0.012, 0.0975, 6, 4), DARK],
  [box(0.03, 0.0045, 0.008, 0.035, 0.031, 0.0985).rotateZ(0.06), BROW],
  [box(0.03, 0.0045, 0.008, -0.035, 0.031, 0.0985).rotateZ(-0.06), BROW],
  [box(0.04, 0.007, 0.008, 0, -0.064, 0.088), LIP],
];
// a shell just outside the skull, tipped back so the hairline rises at the front and falls to the nape
const CAP = loft([[-0.02, 0.086, 0.1, -0.03], [0.03, 0.096, 0.113, -0.012], [0.062, 0.095, 0.114, -0.014], [0.096, 0.083, 0.103, -0.016], [0.121, 0.058, 0.076, -0.016], [0.137, 0.018, 0.026, -0.014]], 14).rotateX(-0.2);
const HAIRS = {
  short: [[CAP, HAIR]],
  long: [[CAP, HAIR], [loft([[-0.17, 0.08, 0.045, -0.062], [-0.07, 0.1, 0.062, -0.056], [0.04, 0.1, 0.072, -0.044]], 10), HAIR]],
  bun: [[CAP, HAIR], [ball(0.045, 1, 1, 1, 0, 0.1, -0.085), HAIR]],
  cap: [[CAP, HAIR], [new THREE.SphereGeometry(0.105, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.46).scale(0.96, 0.95, 1.1).rotateX(-0.2).translate(0, 0.045, -0.008), TRIM], [box(0.13, 0.012, 0.09, 0, 0.062, 0.135), TRIM]],
  police: [[CAP, HAIR], [new THREE.CylinderGeometry(0.118, 0.1, 0.05, 12).translate(0, 0.108, -0.008), TRIM], [new THREE.CylinderGeometry(0.1, 0.1, 0.03, 12).translate(0, 0.074, -0.008), DARK], [box(0.13, 0.01, 0.08, 0, 0.062, 0.12), DARK]],
};
const TORSO = {
  m: loft([[0, 0.148, 0.102], [0.1, 0.14, 0.098], [0.24, 0.155, 0.108], [0.38, 0.18, 0.118, 0.004], [0.47, 0.2, 0.108], [0.515, 0.188, 0.094], [0.548, 0.115, 0.074], [0.57, 0.066, 0.06]], 12),
  f: loft([[0, 0.15, 0.105], [0.1, 0.124, 0.092], [0.22, 0.134, 0.098], [0.36, 0.158, 0.122, 0.012], [0.46, 0.176, 0.102], [0.51, 0.166, 0.088], [0.542, 0.1, 0.07], [0.562, 0.06, 0.055]], 12),
};
const NECK = loft([[0.53, 0.052, 0.054], [0.66, 0.046, 0.05]], 8);
const PELVIS = loft([[-0.13, 0.05, 0.05], [-0.1, 0.12, 0.09], [-0.03, 0.155, 0.106], [0.03, 0.15, 0.104]], 12);
const BELT = new THREE.CylinderGeometry(0.153, 0.153, 0.034, 12).scale(1, 1, 0.69).translate(0, 0.015, 0);
const UPPER = loft([[-0.29, 0.038, 0.04], [-0.2, 0.044, 0.046], [-0.08, 0.053, 0.056], [-0.01, 0.058, 0.06], [0.03, 0.05, 0.052], [0.052, 0.026, 0.028]], 10);
const FORE = loft([[-0.27, 0.027, 0.03], [-0.2, 0.032, 0.035], [-0.07, 0.044, 0.046], [0, 0.042, 0.044], [0.025, 0.032, 0.034]], 8);
const HAND = ball(0.04, 0.6, 1.25, 0.95, 0, -0.315, 0.004);
const THIGH = loft([[-0.46, 0.05, 0.052], [-0.4, 0.056, 0.058], [-0.22, 0.07, 0.074], [-0.06, 0.082, 0.088], [0, 0.08, 0.086], [0.04, 0.06, 0.066]], 10);
const CALF = loft([[-0.43, 0.036, 0.04], [-0.36, 0.04, 0.044], [-0.16, 0.056, 0.062, -0.006], [-0.04, 0.052, 0.056], [0.02, 0.046, 0.05]], 8);
const SHOE = loft([[-0.47, 0.044, 0.115, 0.045], [-0.455, 0.048, 0.125, 0.045], [-0.42, 0.044, 0.105, 0.035], [-0.395, 0.036, 0.05, 0]], 8);

const templates = new Map();
function template(key, parts) {
  let t = templates.get(key);
  if (!t) templates.set(key, (t = merge(parts())));
  return t;
}
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
const _c = new THREE.Color(), _box = new THREE.Box3();

// what you can wear: `model` is the whole avatar that goes with the clothes, the colours dress the drawn figure
export const OUTFITS = [
  { shirt: 0xf2efe8, pants: 0x26303f, shoes: 0xf4f1ea, model: 'Business_Male_06' },
  { shirt: 0x23395d, pants: 0xcbb894, shoes: 0x6b4a2e, model: 'Male_Adult_16' },
  { shirt: 0xc4572e, pants: 0x30343b, shoes: 0x1c1d20, model: 'Male_Adult_20' },
  { shirt: 0x2f6b4f, pants: 0xe2d8c3, shoes: 0x8a5a36, model: 'Male_Adult_11' },
  { shirt: 0x15171b, pants: 0x15171b, shoes: 0xe9e4d8, model: 'Business_Male_01' },
];

const POSES = {
  air: { hipL: -0.55, hipR: 0.25, kneeL: 0.9, kneeR: 0.5, shL: -0.5, shR: 0.4, elL: -0.7, elR: -0.7, lean: 0.08, spL: 0.35, spR: 0.35 },
  sit: { hipL: -1.5, hipR: -1.5, kneeL: 1.5, kneeR: 1.5, shL: -0.5, shR: -0.5, elL: -0.55, elR: -0.55, lean: -0.06, y: 0.48, spL: 0.1, spR: 0.1 },
  drive: { hipL: -1.42, hipR: -1.42, kneeL: 0.75, kneeR: 0.75, shL: -1.12, shR: -1.12, elL: -0.3, elR: -0.3, lean: -0.1, y: 0.14, spL: -0.08, spR: -0.08 },
  lie: { elL: -0.1, elR: -0.1, spL: 0.12, spR: 0.12 },
  cower: { hipL: -1.5, hipR: -1.45, kneeL: 2.3, kneeR: 2.25, shL: -2.6, shR: -2.6, elL: -2.0, elR: -2.0, lean: 0.9, y: 0.42, spL: 0.25, spR: 0.25, head: 0.4 },
  hands: { shL: -2.9, shR: -2.9, elL: -0.3, elR: -0.3, spL: 0.4, spR: 0.4 },
};
const REST = { hipL: 0, hipR: 0, kneeL: 0, kneeR: 0, shL: 0, shR: 0, elL: -0.15, elR: -0.15, lean: 0, y: 0.93, spL: 0.06, spR: 0.06, twist: 0, sway: 0, head: 0 };
const KEYS = Object.keys(REST);
const PUNCH = 0.42;

/**
 * A jointed figure, about 1.76 m tall, facing +z with its origin at the feet.
 * `update` blends the joints toward the pose for the current speed and stance.
 * look: { skin, hair, shirt, pants, shoes, style, female, sleeves, shorts, trim, height, unit, model }
 *
 * The joints are the figure's skeleton for everything the game does to it. What you see is a realistic
 * avatar (avatar.js) that follows them, chosen by `look.model` or, without one, from the look's sex and
 * `unit`; until it has loaded, or with `model: null`, you see the drawn figure built here instead.
 */
export function createCharacter(look) {
  const root = new THREE.Group();
  if (look.height) root.scale.setScalar(look.height);
  const parts = [], drawn = [];
  const mesh = (t, parent) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', t.position);
    g.setAttribute('normal', t.normal);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(t.slot.length * 3), 3));
    const m = new THREE.Mesh(g, material);
    m.castShadow = true;
    parent.add(m);
    parts.push([g, t.slot]);
    drawn.push(m);
    return m;
  };
  const sex = look.female ? 'f' : 'm', style = look.style || 'short';
  const hips = new THREE.Group();
  hips.position.y = 0.93;
  root.add(hips);
  mesh(template('pelvis', () => [[PELVIS, PANTS], [BELT, TRIM]]), hips);
  const chest = new THREE.Group();
  hips.add(chest);
  mesh(template('torso' + sex, () => [[TORSO[sex], SHIRT], [NECK, SKIN]]), chest);
  const head = new THREE.Group();
  head.position.y = 0.72;
  chest.add(head);
  mesh(template('head' + style, () => [...HEAD, ...HAIRS[style]]), head);

  const limb = (parent, x, y, t1, t2, drop) => {
    const a = new THREE.Group();
    a.position.set(x, y, 0);
    parent.add(a);
    mesh(t1, a);
    const b = new THREE.Group();
    b.position.y = drop;
    a.add(b);
    mesh(t2, b);
    return { a, b };
  };
  const upper = template('upper', () => [[UPPER, SHIRT]]), fore = template('fore', () => [[FORE, SLEEVE], [HAND, SKIN]]);
  const thigh = template('thigh', () => [[THIGH, PANTS]]), calf = template('calf', () => [[CALF, SHIN], [SHOE, SHOES]]);
  const sw = look.female ? 0.2 : 0.224;
  const armL = limb(chest, sw, 0.5, upper, fore, -0.28), armR = limb(chest, -sw, 0.5, upper, fore, -0.28);
  const legL = limb(hips, 0.095, -0.02, thigh, calf, -0.44), legR = limb(hips, -0.095, -0.02, thigh, calf, -0.44);

  const cur = { ...REST }, tgt = { ...REST };
  const dress = (name) => wear(c, name, (skin) => {
    if (c.skin) c.skin.dispose();
    c.skin = skin;
    root.add(skin.group, skin.grip);
    for (const m of drawn) m.visible = false;
    if (c.held) skin.grip.add(c.held);
  });
  const c = {
    root, head, hips, chest, armL, armR, legL, legR, look,
    phase: Math.random() * 6, time: Math.random() * 10, held: null,
    skin: null, // the avatar body, once it has loaded
    wanted: null, // the avatar asked for
    striking: 0, // seconds left of a punch
    /** Repaint the figure; any of the look's colours may be overridden, and a `model` changes the whole avatar. */
    setOutfit(o) {
      Object.assign(look, o);
      if (o.model && o.model !== c.wanted) dress(o.model);
      const pal = [];
      pal[SKIN] = look.skin; pal[SHIRT] = look.shirt; pal[PANTS] = look.pants; pal[SHOES] = look.shoes; pal[HAIR] = look.hair;
      pal[DARK] = 0x17181c; pal[TRIM] = look.trim ?? 0x2a2420;
      pal[SLEEVE] = look.sleeves ? look.shirt : look.skin;
      pal[SHIN] = look.shorts ? look.skin : look.pants;
      pal[LIP] = _c.set(look.skin).multiplyScalar(0.68).getHex();
      pal[WHITE] = 0xe6e2da;
      pal[BROW] = _c.set(look.hair).lerp(new THREE.Color(look.skin), 0.3).getHex();
      const rgb = pal.map((hex) => _c.set(hex).toArray());
      for (const [g, slot] of parts) {
        const a = g.attributes.color.array;
        for (let i = 0; i < slot.length; i++) a.set(rgb[slot[i]], i * 3);
        g.attributes.color.needsUpdate = true;
      }
    },
    /** Put something in the right hand, or take it away with null. */
    hold(item) {
      if (c.held) c.held.removeFromParent();
      c.held = item;
      if (!item) return;
      if (!item.userData.support) {
        // where the other hand steadies it: under the barrel of a long gun, around the grip of a short one
        item.removeFromParent();
        item.updateMatrixWorld(true);
        const reach = _box.setFromObject(item).min.y;
        item.userData.support = reach < -0.62 ? new THREE.Vector3(0, Math.max(reach + 0.1, -0.62), -0.035) : new THREE.Vector3(0.03, -0.335, -0.04);
      }
      (c.skin ? c.skin.grip : armR.b).add(item);
    },
    /** Throw a right-hand punch: about 0.4 s, on top of whatever the figure is doing. */
    strike() {
      if (c.striking <= 0) c.striking = PUNCH;
    },
    /** Straighten every joint, as after a fall. */
    reset() {
      for (const j of [hips, chest, head, armL.a, armL.b, armR.a, armR.b, legL.a, legL.b, legR.a, legR.b]) j.rotation.set(0, 0, 0);
      hips.position.set(0, 0.93, 0);
      head.position.set(0, 0.72, 0);
      Object.assign(cur, REST);
    },
    /** pose: 'walk' | 'swim' | 'aim' | 'air' | 'sit' | 'drive' | 'lie' | 'cower' | 'hands' | 'dance'. `aim` is the pitch of the gun arm. */
    update(dt, speed = 0, pose = 'walk', aim = 0) {
      c.time += dt;
      const breathe = Math.sin(c.time * 1.7);
      Object.assign(tgt, REST);
      const moving = pose === 'walk' || pose === 'swim' || pose === 'aim';
      if (moving) {
        const run = clamp((speed - 3.2) / 3.5, 0, 1);
        const amp = clamp(speed / 1.6, 0, 1) * lerp(0.42, 0.95, run);
        if (speed > 0.15) c.phase += dt * (4.6 + speed * 0.82);
        const s = Math.sin(c.phase), k = Math.cos(c.phase);
        tgt.hipL = -s * amp;
        tgt.hipR = s * amp;
        tgt.kneeL = 0.04 + Math.max(0, k) * amp * lerp(1.0, 1.7, run);
        tgt.kneeR = 0.04 + Math.max(0, -k) * amp * lerp(1.0, 1.7, run);
        tgt.shL = s * amp * 0.85 + breathe * 0.012;
        tgt.shR = -s * amp * 0.85 - breathe * 0.012;
        tgt.elL = -(0.16 + run * 1.15 + amp * 0.12 + Math.max(0, s) * amp * 0.3);
        tgt.elR = -(0.16 + run * 1.15 + amp * 0.12 + Math.max(0, -s) * amp * 0.3);
        tgt.lean = run * 0.17 + amp * 0.03;
        tgt.y = 0.93 - amp * 0.025 + Math.abs(k) * amp * 0.035;
        tgt.spL = tgt.spR = 0.06 + run * 0.06;
        // the pelvis follows the leading leg, the shoulders answer the other way
        tgt.sway = -s * amp * 0.11;
        tgt.twist = s * amp * 0.26;
        tgt.head = -tgt.lean * 0.6;
        if (speed < 0.15) tgt.head = Math.sin(c.time * 0.31) * 0.03;
        if (pose === 'swim') {
          tgt.shL = -1.9 + s * 0.9; tgt.shR = -1.9 - s * 0.9; tgt.elL = tgt.elR = -0.3; tgt.lean = 0.5;
        } else if (pose === 'aim') {
          tgt.shR = -1.5 - aim; tgt.elR = -0.06; tgt.spR = -0.17;
          tgt.shL = -1.32 - aim * 0.9; tgt.elL = -0.58; tgt.spL = -0.62;
          tgt.twist = 0; tgt.lean = 0.05; tgt.head = -aim * 0.5;
        }
      } else if (pose === 'dance') {
        const b = c.time * 5.2 + c.phase, s = Math.sin(b), k = Math.sin(b * 0.5);
        tgt.hipL = -0.12 - Math.max(0, s) * 0.2; tgt.hipR = -0.12 - Math.max(0, -s) * 0.2;
        tgt.kneeL = 0.3 + Math.max(0, s) * 0.32; tgt.kneeR = 0.3 + Math.max(0, -s) * 0.32;
        tgt.shL = -1.1 + k * 0.9; tgt.shR = -1.1 - k * 0.9; tgt.elL = tgt.elR = -1.2 + s * 0.3;
        tgt.spL = tgt.spR = 0.35; tgt.sway = k * 0.35; tgt.twist = -k * 0.3; tgt.y = 0.9 - Math.abs(s) * 0.04; tgt.lean = 0.04;
      } else {
        Object.assign(tgt, POSES[pose]);
        if (pose === 'sit') tgt.lean += breathe * 0.008;
      }
      const sharp = pose === 'walk' || pose === 'swim' ? 22 : pose === 'aim' ? 16 : 9;
      for (const key of KEYS) cur[key] = damp(cur[key], tgt[key], sharp, dt);
      // a punch: the fist is drawn back beside the ribs, thrown out at shoulder height, and brought home
      let hit = 0;
      if (c.striking > 0) {
        const t = PUNCH - c.striking, out = smoothstep(0.1, 0.17, t);
        c.striking = Math.max(0, c.striking - dt);
        hit = Math.min(smoothstep(0, 0.07, t), 1 - smoothstep(0.27, PUNCH, t));
        cur.shR = lerp(cur.shR, lerp(0.6, -1.5, out), hit);
        cur.elR = lerp(cur.elR, lerp(-2.15, -0.1, out), hit);
        cur.spR = lerp(cur.spR, lerp(0.32, -0.14, out), hit);
        cur.twist = lerp(cur.twist, lerp(-0.42, 0.5, out), hit);
        cur.lean = lerp(cur.lean, lerp(0, 0.13, out), hit);
      }
      legL.a.rotation.x = cur.hipL;
      legR.a.rotation.x = cur.hipR;
      legL.b.rotation.x = cur.kneeL;
      legR.b.rotation.x = cur.kneeR;
      armL.a.rotation.x = cur.shL;
      armR.a.rotation.x = cur.shR;
      armL.b.rotation.x = cur.elL;
      armR.b.rotation.x = cur.elR;
      armL.a.rotation.z = cur.spL;
      armR.a.rotation.z = -cur.spR;
      hips.rotation.y = cur.sway;
      chest.rotation.set(cur.lean, cur.twist - cur.sway, 0);
      head.rotation.x = cur.head;
      hips.position.y = cur.y;
      chest.scale.y = 1 + breathe * 0.006;
      if (c.skin) {
        c.skin.strike = hit;
        c.skin.advance(dt, speed, pose);
      }
    },
  };
  c.setOutfit({});
  if (look.model !== null && !c.wanted) dress(look.model || modelFor(look));
  return c;
}

/** A pistol to hold: the barrel runs along the forearm, the grip hangs below it. */
export function createPistol() {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.42, metalness: 0.6 });
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.19, 0.046), dark);
  slide.position.set(0, -0.4, 0.03);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.05, 0.11), dark);
  grip.position.set(0, -0.325, -0.02);
  grip.rotation.x = 0.2;
  g.add(slide, grip);
  slide.castShadow = true;
  g.muzzle = new THREE.Object3D();
  g.muzzle.position.set(0, -0.51, 0.03);
  g.add(g.muzzle);
  return g;
}

const SKINS = [0xf1c9a5, 0xe0ac82, 0xc68e62, 0xa56c43, 0x7a4a2c, 0x5a3520];
const HAIR_COLORS = [0x1a1512, 0x2e1f16, 0x5a3a22, 0x8a6a3a, 0xb8b2aa, 0x1c1c22, 0x6e2f1c];
const SHIRTS = [0xf2efe8, 0x23395d, 0xb3261e, 0x2f6b4f, 0xe8b130, 0x5b3a8c, 0x2a8fb8, 0xd98a9a, 0x30343b, 0xe2632a, 0x8fb8a8, 0x7c8794, 0x3c4a3a];
const PANTS_COLORS = [0x2b3442, 0x30343b, 0xcbb894, 0x4a5a78, 0x6b5a4a, 0x1c1d20, 0x8a9199];
const SHOE_COLORS = [0xf4f1ea, 0x1c1d20, 0x6b4a2e, 0xb3261e];
const CAPS = [0x23395d, 0xb3261e, 0x1c1d20, 0xe9e4d8];

export function randomLook(r, female = r.chance(0.5)) {
  return {
    skin: r.pick(SKINS), hair: r.pick(HAIR_COLORS), shirt: r.pick(SHIRTS), pants: r.pick(PANTS_COLORS), shoes: r.pick(SHOE_COLORS),
    female, style: female ? r.pick(['long', 'long', 'bun', 'short']) : r.pick(['short', 'short', 'short', 'cap']),
    sleeves: r.chance(0.45), shorts: r.chance(0.22), trim: r.pick(CAPS), height: (female ? 0.94 : 1) * r.range(0.96, 1.05),
  };
}

export const POLICE_LOOK = (r) => ({
  skin: r.pick(SKINS), hair: r.pick(HAIR_COLORS), shirt: 0x1f2c4d, pants: 0x151a26, shoes: 0x121316,
  female: r.chance(0.35), style: 'police', sleeves: false, trim: 0x151a26, height: r.range(0.99, 1.05), unit: 'police',
});

/** The heavier units that come once things are out of hand. */
export const SWAT_LOOK = (r) => ({
  skin: r.pick(SKINS), hair: 0x1a1512, shirt: 0x14171c, pants: 0x14171c, shoes: 0x0e0f11,
  female: false, style: 'police', sleeves: true, trim: 0x0e0f11, height: r.range(1.02, 1.07), unit: 'swat',
});
export const ARMY_LOOK = (r) => ({
  skin: r.pick(SKINS), hair: 0x1a1512, shirt: 0x4a5236, pants: 0x3d452d, shoes: 0x1c1d20,
  female: false, style: 'cap', sleeves: true, trim: 0x3d452d, height: r.range(1.0, 1.06), unit: 'army',
});
/** A guard on a door, and someone dressed for a night out. */
export const GUARD_LOOK = (r) => ({
  skin: r.pick(SKINS), hair: r.pick(HAIR_COLORS), shirt: 0xe4e0d6, pants: 0x1c1d20, shoes: 0x121316,
  female: false, style: 'police', sleeves: false, trim: 0x1c1d20, height: r.range(1.0, 1.06), unit: 'guard',
});
export const PARTY_LOOK = (r, female = true) => ({
  skin: r.pick(SKINS), hair: r.pick(HAIR_COLORS), shirt: r.pick([0xb3261e, 0x15171b, 0xd98a9a, 0x5b3a8c, 0xe8b130, 0x2a8fb8]), pants: r.pick([0x15171b, 0x30343b, 0x4a5a78]), shoes: r.pick([0x1c1d20, 0xb3261e, 0xf4f1ea]),
  female, style: female ? r.pick(['long', 'long', 'bun']) : 'short', sleeves: !female && r.chance(0.5), shorts: female, trim: 0x15171b, height: (female ? 0.95 : 1) * r.range(0.97, 1.04), unit: 'party',
});
