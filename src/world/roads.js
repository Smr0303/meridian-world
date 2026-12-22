import * as THREE from 'three';
import { XS, ZS, XS2, ZS2, ROAD, CURB, CITY, CITY2, CAUSEWAY, ROUTE9, VNODES, VEDGES, AIRPORT2, onOpenRoad } from './layout.js';
import { hdr, clamp, smoothstep } from '../core/util.js';
import { WET, PUDDLE_GLSL } from '../core/materials.js';
import { Builder } from '../core/builder.js';
import { lightPool } from './props.js';

const ASPHALT = 0x3a3d43, PAVING = 0xbdb9b0, PAINT = 0xe9e5d6, YELLOW = 0xe2b63a;
// what each kind of light throws on a wet road, before the wet and the dark are counted in
const LAMP_STREAK = [1.5, 1.05, 0.62];
const SIGNAL_STREAK = [[0.25, 1.6, 0.55], [1.7, 1.05, 0.2], [1.9, 0.22, 0.16]];
const HEAD_STREAK = [1.5, 1.42, 1.25], TAIL_STREAK = [1.7, 0.1, 0.07];
// how wide each kind of road outside the city grids is laid
const WIDTH = { highway: 14, open: 13, street: 12 };

/** 0 green, 1 amber, 2 red for traffic crossing `node` along `axis` ('ns' or 'ew'). */
export function signalState(node, axis, t) {
  const p = (t + node.offset) % 24;
  if (axis === 'ns') return p < 10 ? 0 : p < 12 ? 1 : 2;
  return p < 12 ? 2 : p < 22 ? 0 : 1;
}

export function buildRoads(world) {
  // roads across open country are long and thinly furnished: one mesh for each material, not one for each 220 m square
  const city = world.b, country = new Builder(world.physics, world.materials, { chunked: false });
  let b = city;
  const nodes = [], edges = [];
  // nothing is planted on a road laid across open ground
  const R2 = AIRPORT2.runway;
  world.keepClear = (x, z) => onOpenRoad(x, z, 2.5) || (x > R2.x0 - 40 && x < R2.x1 + 12 && Math.abs(z - R2.z) < R2.w / 2 + 6);
  /** A grid of crossings joined to their neighbours. `skip(i, j)` leaves a crossing out. */
  const lay = (xs, zs, skip, seed) => {
    const grid = {};
    for (let j = 0; j < zs.length; j++) {
      for (let i = 0; i < xs.length; i++) {
        if (skip && skip(i, j)) continue;
        const n = { i, j, x: xs[i], z: zs[j], links: [], offset: ((i * 7 + j * 13 + seed) % 4) * 6 };
        nodes.push((grid[i + ',' + j] = n));
      }
    }
    for (const n of Object.values(grid)) {
      for (const [di, dj] of [[1, 0], [0, 1]]) {
        const m = grid[n.i + di + ',' + (n.j + dj)];
        if (!m) continue;
        n.links.push(m);
        m.links.push(n);
        edges.push([n, m]);
      }
    }
    return grid;
  };
  /** Join two crossings with a road of the given kind; `a` is the western or northern end. */
  const join = (a, c, kind) => {
    a.links.push(c);
    c.links.push(a);
    const e = [a, c];
    e.kind = kind;
    edges.push(e);
  };
  const meridian = lay(XS, ZS, (i, j) => i === 2 && j === 2, 0); // the park swallows one crossing
  const marisol = lay(XS2, ZS2, null, 1);
  // the causeway: Third Street runs on west across the channel
  const landfall = marisol[XS2.length - 1 + ',' + ZS2.indexOf(CAUSEWAY.z)], shore = meridian['0,' + ZS.indexOf(CAUSEWAY.z)];
  join(landfall, shore);

  // Route 9 and the valley's roads
  const far = {};
  let seed = 3;
  for (const [name, [x, z]] of Object.entries(VNODES)) nodes.push((far[name] = { x, z, links: [], offset: (seed++ % 4) * 6, name }));
  join(meridian[XS.length - 1 + ',' + ZS.indexOf(ROUTE9.z)], far.turn, 'highway');
  for (const [a, c, kind] of VEDGES) join(far[a], far[c], kind);
  // Marisol Field: two avenues carried on north, joined by Airfield Road
  const AR = AIRPORT2.road, field = [];
  for (const x of [AR.x0, AR.x1]) {
    const n = { x, z: AR.z, links: [], offset: (seed++ % 4) * 6 };
    nodes.push(n);
    field.push(n);
    join(n, marisol[XS2.indexOf(x) + ',0'], 'street');
  }
  join(field[0], field[1], 'street');

  // one slab of asphalt under each grid; blocks sit on top of it
  const rim = (x0, x1, z0, z1) => { if (x1 - x0 > 0.01 && z1 - z0 > 0.01) b.box((x0 + x1) / 2, -0.2, (z0 + z1) / 2, x1 - x0, 0.2 + CURB, z1 - z0, PAVING, { solid: true }); };
  /** A strip of outer pavement, broken wherever a road passes out of the grid. `cuts` are centres along its length. */
  const band = (x0, x1, z0, z1, alongZ, cuts = []) => {
    let from = alongZ ? z0 : x0;
    const to = alongZ ? z1 : x1;
    for (const c of [...cuts].sort((p, q) => p - q)) {
      if (alongZ) rim(x0, x1, from, c - ROAD / 2);
      else rim(from, c - ROAD / 2, z0, z1);
      from = c + ROAD / 2;
    }
    if (alongZ) rim(x0, x1, from, to);
    else rim(from, to, z0, z1);
  };
  for (const [C, xs, zs, cut] of [
    [CITY, XS, ZS, { west: [CAUSEWAY.z], east: [ROUTE9.z] }],
    [CITY2, XS2, ZS2, { east: [CAUSEWAY.z], north: [AR.x0, AR.x1] }],
  ]) {
    b.box((C.x0 + C.x1) / 2, -1.6, (C.z0 + C.z1) / 2, C.x1 - C.x0, 1.63, C.z1 - C.z0, ASPHALT);
    const ix0 = xs[0] - ROAD / 2, ix1 = xs[xs.length - 1] + ROAD / 2, iz0 = zs[0] - ROAD / 2, iz1 = zs[zs.length - 1] + ROAD / 2;
    band(C.x0, ix0, C.z0, C.z1, true, cut.west);
    band(ix1, C.x1, C.z0, C.z1, true, cut.east);
    band(ix0, ix1, C.z0, iz0, false, cut.north);
    band(ix0, ix1, iz1, C.z1, false, cut.south);
  }

  // every street lamp and signal head, for the streaks they throw on a wet road
  const glints = (world.glints = { lamps: [], signals: [] });
  const lamp = (px, pz, ax, az, horiz) => {
    glints.lamps.push({ x: px + ax * 2.0, z: pz + az * 2.0, h: 6.46, color: LAMP_STREAK, y: null });
    b.cyl(px, CURB, pz, 0.1, 6.6, 0x2c3036, { seg: 6, mat: 'metal', top: 0.07 });
    b.collider(px, CURB, pz, 0.3, 4, 0.3);
    b.box(px + ax * 1.0, 6.62, pz + az * 1.0, horiz ? 0.1 : 2.2, 0.09, horiz ? 2.2 : 0.1, 0x2c3036, { mat: 'metal' });
    b.box(px + ax * 2.0, 6.5, pz + az * 2.0, horiz ? 0.34 : 0.7, 0.12, horiz ? 0.7 : 0.34, 0x30343a);
    b.box(px + ax * 2.0, 6.46, pz + az * 2.0, horiz ? 0.26 : 0.6, 0.04, horiz ? 0.6 : 0.26, hdr(0xffd7a0, 3.2), { mat: 'night' });
    lightPool(b, px + ax * 3.4, 0.06, pz + az * 3.4, 9, 0xffc27a, 0.24);
  };

  for (const e of edges) {
    const [a, c] = e, kind = e.kind;
    b = kind ? country : city;
    const horiz = a.z === c.z;
    const L = horiz ? c.x - a.x : c.z - a.z;
    // place a strip at distance s along the edge, offset sideways
    const strip = (s, side, len, wid, y, color, mat) => {
      if (horiz) b.box(a.x + s, y, a.z + side, len, 0.012, wid, color, { mat });
      else b.box(a.x + side, y, a.z + s, wid, 0.012, len, color, { mat });
    };
    if (kind) {
      // a road across open ground: its own asphalt, edge lines, and a centre line to suit
      const W = WIDTH[kind], inCity = a.i !== undefined ? ROAD / 2 : -W / 2; // start at the kerb of the city grid, or cover the crossing
      const endCity = c.i !== undefined ? ROAD / 2 : -W / 2;
      strip((inCity + L - endCity) / 2, 0, L - inCity - endCity, W, 0.03, ASPHALT, 'decal');
      for (const side of [-1, 1]) strip(L / 2, side * (W / 2 - 0.55), L - 14, 0.16, 0.035, PAINT, 'mark');
      if (kind === 'highway') for (const side of [-0.16, 0.16]) strip(L / 2, side, L - 24, 0.13, 0.035, YELLOW, 'mark');
      else for (let s = 14; s < L - 14; s += kind === 'street' ? 8 : 12) strip(s + 1.5, 0, kind === 'street' ? 3 : 4.5, 0.18, 0.035, kind === 'street' ? PAINT : YELLOW, 'mark');
    } else {
      for (let s = 14; s < L - 14; s += 8) strip(s + 1.5, 0, 3, 0.2, 0.035, PAINT, 'mark');
    }
    for (const [n, end] of [[a, 0], [c, L]]) {
      if (n.links.length < 3) continue;
      const dir = end === 0 ? 1 : -1;
      if (!kind || kind === 'street') for (let k = -4.5; k <= 4.5; k += 1.3) strip(end + dir * 8.6, k, 2.8, 0.55, 0.035, PAINT, 'mark');
      strip(end + dir * 11.2, dir * (horiz ? -3 : 3), 0.45, 5.4, 0.035, PAINT, 'mark'); // stop line, right-hand lane
    }
    // street lamps, staggered either side: close together in town, far apart on the highway, none on the open road
    const gap = !kind ? 29 : kind === 'street' ? 34 : kind === 'highway' ? 62 : 0, out = kind ? WIDTH[kind] / 2 + 1 : 6.9;
    for (let k = 0, s = 22; gap && s < L - 14; s += gap, k++) {
      const side = k % 2 ? 1 : -1;
      lamp(horiz ? a.x + s : a.x + side * out, horiz ? a.z + side * out : a.z + s, horiz ? 0 : -side, horiz ? -side : 0, horiz);
    }
    // reflector posts mark the verge where there are no lamps
    if (kind === 'open') {
      for (let s = 30; s < L - 20; s += 55) for (const side of [-1, 1]) {
        const px = horiz ? a.x + s : a.x + side * (out + 0.6), pz = horiz ? a.z + side * (out + 0.6) : a.z + s;
        b.box(px, 0, pz, 0.12, 0.9, 0.12, 0xe9e5d6);
        b.box(px, 0.62, pz, 0.14, 0.16, 0.14, 0xc0392b);
      }
    }
  }
  // a square of asphalt under each crossing in open country
  b = country;
  for (const n of Object.values(far)) b.box(n.x, 0.03, n.z, 14, 0.015, 14, ASPHALT, { mat: 'decal' });
  for (const n of field) b.box(n.x, 0.03, n.z, 12, 0.015, 12, ASPHALT, { mat: 'decal' });

  // traffic signals: one mast per approach, on the near right-hand corner
  const signals = [];
  const lampPos = [];
  for (const n of nodes) {
    if (n.links.length < 3) continue;
    b = n.i === undefined ? country : city;
    for (const m of n.links) {
      const dx = Math.sign(n.x - m.x), dz = Math.sign(n.z - m.z); // direction of travel into the junction
      const rx = -dz, rz = dx;
      const px = n.x - dx * 8.8 + rx * 7.3, pz = n.z - dz * 8.8 + rz * 7.3;
      b.cyl(px, CURB, pz, 0.11, 6.2, 0x23262b, { seg: 6, mat: 'metal' });
      b.collider(px, CURB, pz, 0.3, 4, 0.3);
      b.box(px - rx * 2.3, 6.1, pz - rz * 2.3, dx ? 0.12 : 4.6, 0.12, dx ? 4.6 : 0.12, 0x23262b, { mat: 'metal' });
      const hx = px - rx * 4.4, hz = pz - rz * 4.4;
      b.box(hx, 5.0, hz, dx ? 0.3 : 0.42, 1.3, dx ? 0.42 : 0.3, 0x15171a);
      const axis = dx ? 'ew' : 'ns';
      glints.signals.push({ x: hx - dx * 0.17, z: hz - dz * 0.17, h: 5.6, node: n, axis, y: null });
      for (let k = 0; k < 3; k++) {
        lampPos.push(hx - dx * 0.17, 6.05 - k * 0.4, hz - dz * 0.17);
        signals.push({ node: n, axis, kind: 2 - k });
      }
    }
  }
  country.build(world.scene);
  // the lamps are instanced in a few groups by place, so those far out of sight are not drawn
  const groups = new Map();
  signals.forEach((s, i) => {
    const key = Math.floor(s.node.x / 700) + ',' + Math.floor(s.node.z / 700);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  });
  const geo = new THREE.SphereGeometry(0.15, 6, 4), m4 = new THREE.Matrix4();
  const sets = [];
  for (const list of groups.values()) {
    const lamps = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), list.length);
    list.forEach((i, k) => lamps.setMatrixAt(k, m4.makeTranslation(lampPos[i * 3], lampPos[i * 3 + 1], lampPos[i * 3 + 2])));
    lamps.computeBoundingSphere();
    world.scene.add(lamps);
    sets.push({ lamps, list });
  }
  const ON = [hdr(0x35ff7a, 1.7), hdr(0xffc233, 1.8), hdr(0xff3a2e, 2.0)];
  const OFF = [new THREE.Color(0x0a1f12), new THREE.Color(0x221a08), new THREE.Color(0x260a08)];
  let last = -1;
  const paint = (dt, t) => {
    const step = Math.floor(t * 2);
    if (step === last) return;
    last = step;
    for (const { lamps, list } of sets) {
      list.forEach((i, k) => {
        const s = signals[i];
        lamps.setColorAt(k, signalState(s.node, s.axis, t) === s.kind ? ON[s.kind] : OFF[s.kind]);
      });
      lamps.instanceColor.needsUpdate = true;
    }
  };
  paint(0, 0);
  world.tick.push(paint);

  return { nodes, edges, far, field };
}

// ---------------------------------------------------------------- wet streets
const MAX_STREAKS = 160, REACH = 150;
const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _p4 = new THREE.Vector3(), _s4 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _col = new THREE.Color();

/** Is (x, z) on or beside a street, in either city or out on the open road? */
function byRoad(x, z) {
  const near = (v, list) => list.some((c) => Math.abs(v - c) < ROAD / 2 + 10);
  if (x > CITY.x0 && x < CITY.x1 && z > CITY.z0 && z < CITY.z1) return near(x, XS) || near(z, ZS);
  if (x > CITY2.x0 && x < CITY2.x1 && z > CITY2.z0 && z < CITY2.z1) return near(x, XS2) || near(z, ZS2);
  return onOpenRoad(x, z, 5);
}

/**
 * Wet streets. While the ground is wet (it stays wet for a while after the rain stops) the city's
 * asphalt shines and pools water (see `wettable` in materials.js), and after dark every street lamp,
 * traffic signal, lit shop front, headlight and tail light throws a long streak of its colour
 * across the road toward the camera, brightest where it crosses a puddle.
 * Each streak is one flat quad in a single instanced draw.
 */
export class WetStreets {
  constructor(game) {
    const g = (this.g = game), w = g.world;
    this.glints = w.glints || { lamps: [], signals: [] };
    // lit doorways and signs near a street, found the first time the streets are wet after dark
    this.shops = null;
    // a flat strip from z 0 (under the light) to z 1 (toward you), narrowing as it comes, so no pixel is shaded for nothing
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.2, 0, 1, 0.2, 0, 1], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    geo.setIndex([0, 2, 1, 1, 2, 3]);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uWet: WET.uWet, uWetTime: WET.uWetTime },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vCol;
        varying vec2 vXZ;
        void main() {
          vUv = uv;
          vCol = instanceColor;
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vXZ = wp.xz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uWet;
        uniform float uWetTime;
        varying vec2 vUv;
        varying vec3 vCol;
        varying vec2 vXZ;
        ${PUDDLE_GLSL}
        void main() {
          float across = clamp(1.0 - abs(vUv.x * 2.0 - 1.0), 0.0, 1.0);
          across *= across;
          // dim at the light's foot, strongest where the light's mirror image falls (three quarters along), gone at your feet
          float t = clamp(vUv.y, 0.0, 1.0), rise = smoothstep(0.0, 0.74, t);
          float along = (0.2 + 0.8 * rise * rise) * smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.74, 1.0, t));
          float pool = wetPuddle(vXZ, uWet);
          // the water is never still: the streak breaks up and shivers
          float ripple = 0.7 + 0.3 * sin(vXZ.x * 2.9 + vXZ.y * 3.3 + uWetTime * 4.7);
          gl_FragColor = vec4(max(vCol * across * along * mix(0.42 * ripple, 1.0, pool), 0.0), 1.0);
        }`,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -14,
    });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, MAX_STREAKS);
    this.mesh.setColorAt(0, _col.setRGB(0, 0, 0));
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 3;
    this.mesh.userData.noAO = true;
    w.scene.add(this.mesh);
    // candidates gathered each frame: [distance, x, y, z, height, r, g, b, width]
    this.cand = [];
    this.order = [];
    this.n = 0;
  }

  /** The lit places from world.lights that stand beside a street. */
  findShops() {
    const w = this.g.world;
    this.shops = [];
    for (const L of w.lights || []) {
      const p = L.pos;
      if (p.y > 9 || !byRoad(p.x, p.z)) continue;
      const c = new THREE.Color(L.color), k = Math.min(1.6, L.intensity / 32);
      this.shops.push({ x: p.x, z: p.z, h: Math.max(2.5, p.y), y: null, r: c.r * k * 1.3, gg: c.g * k * 1.3, b: c.b * k * 1.3, day: L.day });
    }
  }

  ground(L) {
    if (L.y === null) L.y = this.g.world.physics.groundAt(L.x, L.z, 0.5);
    return L.y;
  }

  add(x, y, z, h, r, gg, b, width) {
    const cam = this.g.camera.position, d = Math.hypot(cam.x - x, cam.z - z);
    if (d > REACH || d < 1.5) return;
    let c = this.cand[this.n];
    if (!c) c = this.cand[this.n] = new Float32Array(9);
    c[0] = d; c[1] = x; c[2] = y; c[3] = z; c[4] = h; c[5] = r; c[6] = gg; c[7] = b; c[8] = width;
    this.n++;
  }

  update() {
    const g = this.g, W = g.world.weather, wet = W ? W.wet : 0, sky = g.sky;
    WET.uWet.value = wet;
    WET.uWetTime.value = g.time;
    // under a roof (indoors, or under an awning) there is no wet road to see
    const dark = smoothstep(0.06, 0.55, sky.night), k = wet * dark * (1 - (g.weather?.sheltered || 0));
    this.mesh.visible = k > 0.02;
    if (!this.mesh.visible) return;
    if (!this.shops) this.findShops();
    this.n = 0;
    const L = this.glints;
    for (const p of L.lamps) this.add(p.x, this.ground(p), p.z, p.h, LAMP_STREAK[0], LAMP_STREAK[1], LAMP_STREAK[2], 0.5);
    for (const p of L.signals) {
      const c = SIGNAL_STREAK[signalState(p.node, p.axis, g.time)];
      this.add(p.x, this.ground(p), p.z, p.h, c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, 0.32);
    }
    for (const p of this.shops) this.add(p.x, this.ground(p), p.z, p.h, p.r, p.gg, p.b, 0.7);
    // cars: the headlights if it faces you, the tail lights if it is driving away
    const cam = g.camera.position;
    const car = (x, y, z, yaw, len) => {
      const fx = Math.sin(yaw), fz = Math.cos(yaw), tx = cam.x - x, tz = cam.z - z, d = Math.hypot(tx, tz) || 1;
      const face = (fx * tx + fz * tz) / d;
      if (face > 0.15) this.add(x + fx * len, y, z + fz * len, 0.7, HEAD_STREAK[0] * face, HEAD_STREAK[1] * face, HEAD_STREAK[2] * face, 1.1);
      else if (face < -0.15) this.add(x - fx * len, y, z - fz * len, 0.8, TAIL_STREAK[0] * -face, TAIL_STREAK[1] * -face, TAIL_STREAK[2] * -face, 1.0);
    };
    for (const c of g.traffic?.cars || []) if (!(c.away > 0) && c.group.visible && !c.wrecked) car(c.x, c.group.position.y, c.z, c.yaw, 2.3);
    for (const list of [g.fleet?.cars, g.heat?.cars]) for (const c of list || []) if (c.group?.visible && !c.wrecked && !(c.S && c.S.bike)) car(c.pos.x, c.pos.y, c.pos.z, c.yaw, 2.3);

    // the nearest, if there are more than can be drawn
    const n = this.n, order = this.order;
    order.length = n;
    for (let i = 0; i < n; i++) order[i] = i;
    if (n > MAX_STREAKS) order.sort((a, b) => this.cand[a][0] - this.cand[b][0]);
    const m = Math.min(n, MAX_STREAKS), mesh = this.mesh;
    for (let i = 0; i < m; i++) {
      const c = this.cand[order[i]], d = c[0];
      // lies on the road from under the light toward you, as far as just past where its mirror image falls:
      // that is most of the way for a street lamp, a short way for a headlight
      const yaw = Math.atan2(cam.x - c[1], cam.z - c[3]);
      const camH = Math.max(0.6, cam.y - c[2]), mirror = (d * c[4]) / (c[4] + camH);
      const len = Math.max(1.5, Math.min(mirror / 0.74, d - 1.2, 120));
      const width = c[8] * (1 + d * 0.012);
      const fade = k * (1 - smoothstep(REACH * 0.55, REACH, d));
      _q4.setFromAxisAngle(_up, yaw);
      _m4.compose(_p4.set(c[1], c[2] + 0.04, c[3]), _q4, _s4.set(width, 1, len));
      mesh.setMatrixAt(i, _m4);
      mesh.setColorAt(i, _col.setRGB(c[5] * fade, c[6] * fade, c[7] * fade));
    }
    mesh.count = m;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
