import * as THREE from 'three';
import { Builder } from '../core/builder.js';
import { canvasTex, hdr } from '../core/util.js';

/** A flat disc that fades from its centre to nothing: a pool of lamp light on the ground. */
export const POOL = (() => {
  const g = new THREE.CircleGeometry(1, 24);
  g.rotateX(-Math.PI / 2);
  const c = new Float32Array(g.attributes.position.count * 3);
  c[0] = c[1] = c[2] = 1;
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
})();

export function lightPool(b, x, y, z, r, color, k = 0.4) {
  b.geom(POOL, x, y, z, hdr(color, k), { mat: 'night', scale: [r, 1, r] });
}

/** Lettering on a flat panel. Position and yaw are in the builder's current frame. */
export function sign(world, text, x, y, z, w, h, yaw = 0, o = {}) {
  const W = 512, H = Math.max(32, Math.round((512 * h) / w));
  const tex = canvasTex(W, H, (g) => {
    if (o.bg) {
      g.fillStyle = o.bg;
      g.fillRect(0, 0, W, H);
    }
    g.fillStyle = o.fg || '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = H * 0.62;
    const font = (s) => `${o.weight || 600} ${s}px ${o.serif ? '"Fraunces Variable", Georgia, serif' : '"Hanken Grotesk Variable", system-ui, sans-serif'}`;
    g.font = font(size);
    const tw = g.measureText(text).width;
    if (tw > W * 0.9) g.font = font((size *= (W * 0.9) / tw));
    if ('letterSpacing' in g) g.letterSpacing = `${size * (o.track ?? 0.06)}px`;
    g.fillText(text, W / 2, H / 2 + size * 0.04);
  });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: !o.bg, depthWrite: !!o.bg });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.copy(world.b.toWorld(x, y, z));
  if (o.flat) {
    // painted on the ground, reading toward `yaw`
    mesh.rotation.set(-Math.PI / 2, 0, world.b.yaw(yaw));
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -6;
    mat.polygonOffsetUnits = -16;
  } else {
    mesh.rotation.y = world.b.yaw(yaw);
  }
  mesh.renderOrder = 4;
  mesh.userData.noAO = true;
  world.signs.push({ mat, glow: o.glow ?? 0.3 });
  if (world.signRange) {
    // out in the open a sign can be in view from kilometres off: leave it out where it is too small to see
    const lod = new THREE.LOD();
    lod.position.copy(mesh.position);
    mesh.position.set(0, 0, 0);
    lod.addLevel(mesh, 0);
    lod.addLevel(new THREE.Object3D(), Math.max(w, h * 3) * world.signRange);
    world.scene.add(lod);
  } else world.scene.add(mesh);
  return mesh;
}

export function tree(world, kind, x, z, s = 1, y = null) {
  const p = world.b.toWorld(x, y ?? 0, z);
  // roads laid across open ground after a place was first planted stay clear (see roads.js)
  if (world.keepClear && world.keepClear(p.x, p.z)) return;
  if (y === null) p.y = world.physics.groundAt(p.x, p.z, 1);
  const t = { kind, x: p.x, y: p.y, z: p.z, s, ry: world.rnd() * 6.283 };
  world.trees.push(t);
  if (kind !== 'bush' && kind !== 'scrub') t.box = world.physics.addBox(p.x - 0.22, p.y, p.z - 0.22, p.x + 0.22, p.y + 3, p.z + 0.22);
}

/**
 * Things a fast car can knock down, as they are built: { kind, pos, box, ... }. The world's own
 * geometry for each is found again after building (see game/breakables.js).
 */
function loose(world, rec) {
  (world.breakables ||= []).push(rec);
  return rec;
}

/** A park bench facing `ry`. A `taken` bench seats a townsperson instead of offering you the seat. */
export function bench(world, x, y, z, ry = 0, color = 0x8a5a36, taken = false) {
  const b = world.b;
  b.push(x, y, z, 0);
  const c = Math.cos(ry), s = Math.sin(ry);
  const at = (lx, lz) => [lx * c + lz * s, -lx * s + lz * c];
  b.box(0, 0.4, 0, 1.7, 0.07, 0.5, color, { ry });
  const [bx, bz] = at(0, -0.24);
  b.box(bx, 0.5, bz, 1.7, 0.45, 0.06, color, { rot: [-0.18, ry, 0] });
  for (const lx of [-0.7, 0.7]) {
    const [px, pz] = at(lx, 0);
    b.box(px, 0, pz, 0.07, 0.4, 0.45, 0x2b2f35, { ry, mat: 'metal' });
  }
  const box = b.collider(0, 0, 0, 1.7, 0.42, 0.55, 0, ry);
  const pos = b.toWorld(0, 0.47, 0);
  const [fx, fz] = at(0, 0.75);
  const front = b.toWorld(fx, 0, fz);
  const yaw = b.yaw(ry);
  const rec = loose(world, { kind: 'bench', pos: b.toWorld(0, 0, 0), yaw, color, box, taken });
  if (taken) world.sitters.push({ pos, yaw });
  else world.spots.push({ pos: front, r: 1.6, label: 'Sit down', when: () => !rec.down, act: (game) => game.player.sit(pos, yaw, front) });
  b.pop();
}

export function lampPost(world, x, y, z, h = 4.2, color = 0xffd9a0) {
  const b = world.b;
  b.cyl(x, y, z, 0.06, h, 0x2b2f35, { seg: 6, mat: 'metal' });
  loose(world, { kind: 'post', pos: b.toWorld(x, y, z), h, color, box: b.collider(x, y, z, 0.1, h, 0.1) });
  b.ball(x, y + h + 0.16, z, 0.2, 0xe9e4d6, { detail: 1 });
  b.ball(x, y + h + 0.16, z, 0.24, hdr(color, 2.2), { detail: 1, mat: 'night' });
  lightPool(b, x, y + 0.04, z, 7, color, 0.32);
}

export function planter(world, x, y, z, s = 1, flower = null) {
  const b = world.b;
  b.box(x, y, z, 1.1 * s, 0.5 * s, 1.1 * s, 0xb5b0a6, { solid: true });
  b.ball(x, y + 0.75 * s, z, 0.62 * s, 0x4f9440, { scale: [1, 0.8, 1] });
  if (flower) for (let i = 0; i < 5; i++) b.ball(x + Math.cos(i * 1.3) * 0.4 * s, y + 1.05 * s + (i % 2) * 0.08, z + Math.sin(i * 1.3) * 0.4 * s, 0.13 * s, flower, { detail: 0 });
}

export function umbrellaTable(world, x, y, z, color) {
  const b = world.b;
  b.cyl(x, y, z, 0.05, 0.72, 0x2b2f35, { seg: 6 });
  b.cyl(x, y + 0.72, z, 0.48, 0.05, 0xe9e2d2, { seg: 12 });
  b.cyl(x, y + 0.77, z, 0.03, 1.6, 0xdddddd, { seg: 5 });
  b.cyl(x, y + 2.2, z, 1.5, 0.45, color, { top: 0.05, seg: 8 });
  b.collider(x, y, z, 0.9, 0.75, 0.9);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    b.cyl(x + Math.cos(a) * 0.85, y, z + Math.sin(a) * 0.85, 0.2, 0.45, 0x3a3d42, { seg: 8 });
  }
}

const SWAY = { value: 0 };
export const swayTime = SWAY;
/** Each kind of tree's shape and the one material they share, for a tree that has been knocked down. */
export const TREE_SHAPES = { geo: {}, mat: null };

/** Build every tree as a handful of instanced meshes. */
export function buildTrees(scene, trees) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSway = SWAY;
    sh.vertexShader = 'uniform float uSway;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
       float swA = sin(uSway * 1.4 + instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23);
       float swB = cos(uSway * 1.1 + instanceMatrix[3].x * 0.17);
       transformed.x += swA * 0.035 * transformed.y * transformed.y * 0.2;
       transformed.z += swB * 0.025 * transformed.y * transformed.y * 0.2;
       #endif`,
    );
  };
  const table = { solid: { material: mat } };
  const make = (fn) => {
    const mb = new Builder(null, table, { chunked: false });
    fn(mb);
    const tmp = new THREE.Group();
    return mb.build(tmp)[0].geometry;
  };
  const kinds = {
    oak: make((b) => {
      b.cyl(0, 0, 0, 0.24, 2.6, 0x6b4a2e, { top: 0.15, seg: 6 });
      b.ball(0, 4.3, 0, 2.2, 0x4f9440, { scale: [1, 0.86, 1] });
      b.ball(1.2, 3.5, 0.5, 1.5, 0x5fa64a, { scale: [1, 0.85, 1] });
      b.ball(-1.0, 3.7, -0.7, 1.65, 0x46893a, { scale: [1, 0.85, 1] });
      b.ball(0.1, 3.4, -1.1, 1.3, 0x57a046, { scale: [1, 0.85, 1] });
    }),
    pine: make((b) => {
      b.cyl(0, 0, 0, 0.2, 1.8, 0x5c4028, { top: 0.14, seg: 6 });
      b.cyl(0, 1.3, 0, 2.1, 2.8, 0x2f6b3a, { top: 0, seg: 8 });
      b.cyl(0, 3.1, 0, 1.6, 2.5, 0x357541, { top: 0, seg: 8 });
      b.cyl(0, 4.8, 0, 1.1, 2.3, 0x3d7f48, { top: 0, seg: 8 });
    }),
    cypress: make((b) => {
      b.cyl(0, 0, 0, 0.14, 1.0, 0x5c4028, { seg: 6 });
      b.ball(0, 3.9, 0, 1.0, 0x2f6e3c, { scale: [0.85, 3.4, 0.85] });
    }),
    palm: make((b) => {
      let x = 0, y = 0;
      for (let i = 0; i < 6; i++) {
        const lean = 0.05 + i * 0.035;
        b.cyl(x, y, 0, 0.2 - i * 0.012, 1.25, i % 2 ? 0x8a6b45 : 0x7d6040, { top: 0.18 - i * 0.012, seg: 6, rot: [0, 0, -lean] });
        x += Math.sin(lean) * 1.2;
        y += Math.cos(lean) * 1.2;
      }
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.283;
        const g = new THREE.ConeGeometry(0.42, 3.4, 4);
        g.translate(0, 1.7, 0);
        g.scale(1, 1, 0.22);
        const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, a, -1.05 - (i % 3) * 0.22, 'YXZ')).setPosition(x, y + 0.1, 0);
        b.add(g, i % 2 ? 0x3f9a4a : 0x4bab52, 'solid', m);
      }
      b.ball(x + 0.15, y - 0.15, 0.1, 0.16, 0x6b4a2e, { detail: 0 });
      b.ball(x - 0.12, y - 0.2, -0.1, 0.15, 0x6b4a2e, { detail: 0 });
    }),
    bush: make((b) => {
      b.ball(0, 0.5, 0, 0.75, 0x4a8f3e, { scale: [1, 0.8, 1] });
      b.ball(0.55, 0.38, 0.2, 0.5, 0x58a048, { scale: [1, 0.8, 1] });
    }),
    // dry country: a tall cactus with arms, low grey-green scrub, and a tree long dead
    cactus: make((b) => {
      b.cyl(0, 0, 0, 0.26, 3.4, 0x5f8f4c, { top: 0.22, seg: 8 });
      b.ball(0, 3.4, 0, 0.22, 0x5f8f4c, { detail: 1 });
      b.cyl(0.5, 1.3, 0, 0.14, 0.7, 0x578546, { seg: 6, rot: [0, 0, -Math.PI / 2] });
      b.cyl(0.78, 1.3, 0, 0.15, 1.2, 0x578546, { top: 0.13, seg: 6 });
      b.ball(0.78, 2.5, 0, 0.13, 0x578546, { detail: 0 });
      b.cyl(-0.46, 1.9, 0, 0.13, 0.6, 0x67984f, { seg: 6, rot: [0, 0, Math.PI / 2] });
      b.cyl(-0.7, 1.9, 0, 0.14, 0.85, 0x67984f, { top: 0.12, seg: 6 });
      b.ball(-0.7, 2.75, 0, 0.12, 0x67984f, { detail: 0 });
    }),
    scrub: make((b) => {
      b.ball(0, 0.32, 0, 0.6, 0x8d9160, { scale: [1, 0.62, 1], detail: 0 });
      b.ball(0.5, 0.24, 0.25, 0.42, 0x9b9a66, { scale: [1, 0.6, 1], detail: 0 });
      b.ball(-0.35, 0.2, -0.4, 0.36, 0x7f8656, { scale: [1, 0.6, 1], detail: 0 });
    }),
    snag: make((b) => {
      b.cyl(0, 0, 0, 0.17, 2.6, 0x6e5f4e, { top: 0.08, seg: 6 });
      b.cyl(0.05, 1.5, 0, 0.07, 1.5, 0x6e5f4e, { top: 0.03, seg: 5, rot: [0, 0, -0.9] });
      b.cyl(-0.05, 1.9, 0, 0.06, 1.3, 0x7a6a58, { top: 0.03, seg: 5, rot: [0.3, 0, 0.8] });
      b.cyl(0, 2.3, 0.05, 0.05, 1.0, 0x7a6a58, { top: 0.02, seg: 5, rot: [-0.7, 0, 0.2] });
    }),
  };
  TREE_SHAPES.geo = kinds;
  TREE_SHAPES.mat = mat;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  // one instanced mesh per kind per patch of ground, so trees out of sight (the other city, the
  // far side of the hills) are not drawn at all
  const PATCH = 330;
  let n = 0;
  for (const kind of Object.keys(kinds)) {
    const patches = new Map();
    for (const t of trees) {
      if (t.kind !== kind) continue;
      const key = Math.floor(t.x / PATCH) + ',' + Math.floor(t.z / PATCH);
      if (!patches.has(key)) patches.set(key, []);
      patches.get(key).push(t);
    }
    for (const list of patches.values()) {
      const mesh = new THREE.InstancedMesh(kinds[kind], mat, list.length);
      list.forEach((t, i) => {
        const j = n + i;
        const k = 0.85 + ((j * 37) % 10) * 0.03;
        m.compose(p.set(t.x, t.y, t.z), q.setFromAxisAngle(up, t.ry), s.set(t.s, t.s * k, t.s));
        mesh.setMatrixAt(i, m);
        t.mesh = mesh; // where it is drawn, so that it can be taken out when it falls
        t.index = i;
        t.k = k;
        const v = 0.82 + ((j * 53) % 12) * 0.03;
        mesh.setColorAt(i, c.setRGB(v, v * (0.96 + ((j * 17) % 5) * 0.02), v * 0.92));
      });
      n += list.length;
      mesh.computeBoundingSphere();
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
}
