import * as THREE from 'three';
import { Builder } from '../core/builder.js';
import { SEA, PIER, LIGHTHOUSE, OBSERVATORY } from './layout.js';
import { hdr, rng } from '../core/util.js';
import { tree, sign, bench, lampPost, lightPool, umbrellaTable } from './props.js';
import { heightAt } from './terrain.js';

const PINK = 0xff4fa8, TEAL = 0x3fe0ff, VIOLET = 0xa06bff, WARM = 0xffd9a0;

/** Note a bright light for the sea to reflect after dark (see neon.js). */
function shine(world, x, y, z, color, k = 1.4, sharp = 200) {
  (world.glows ||= []).push({ pos: new THREE.Vector3(x, y, z), color, k, sharp });
}

export function buildCoast(world) {
  const b = world.b, r = rng(77), P = world.places;

  // ---- promenade along the top of the beach
  b.box(0, 0.02, 344, 800, 0.015, 5, 0xcfc8b8, { mat: 'decal' });
  for (let x = -380; x <= 380; x += 40) {
    lampPost(world, x, 0, 347.5, 4.4);
    if (x % 80 === 0) bench(world, x + 12, 0, 347.2, 0, 0x8a5a36, (x / 80) % 3 === 0);
  }
  world.walkLoops.push({ y: 0, beach: true, pts: [{ x: -380, z: 343 }, { x: 380, z: 343 }, { x: 380, z: 345 }, { x: -380, z: 345 }] });
  // strings of coloured bulbs from lamp to lamp along the whole promenade, hung on a wire
  const wire = [];
  for (let x = -380; x < 380; x += 40) {
    for (let k = 0; k <= 20; k++) {
      const bx = x + k * 2, y = 4.25 - Math.sin((k / 20) * Math.PI) * 0.9;
      if (k > 0 && k < 20) b.ball(bx, y - 0.1, 347.5, 0.075, hdr([WARM, PINK, TEAL, WARM, VIOLET][k % 5], 3.2), { mat: 'night', detail: 0 });
      if (k > 0) wire.push(bx - 2, 4.25 - Math.sin(((k - 1) / 20) * Math.PI) * 0.9, 347.5, bx, y, 347.5);
    }
    shine(world, x + 20, 3.4, 347.5, WARM, 0.7, 260);
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  const wires = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x2b2f35 }));
  wires.userData.noAO = true;
  world.scene.add(wires);
  // the way onto the pier, under a lit arch
  {
    const z = PIER.z0 + 1.2, H = 5.6;
    for (const s of [-2.7, 2.7]) {
      b.cyl(PIER.x + s, 0, z, 0.18, H, 0x30343b, { seg: 8, solid: true });
      b.box(PIER.x + s, 0.2, z - 0.22, 0.06, H - 0.4, 0.04, hdr(TEAL, 2.6), { mat: 'night' });
      b.box(PIER.x + s, 0.2, z + 0.22, 0.06, H - 0.4, 0.04, hdr(TEAL, 2.6), { mat: 'night' });
    }
    b.box(PIER.x, H - 1.2, z, 6.2, 1.2, 0.3, 0x15171b);
    for (const s of [1, -1]) {
      sign(world, 'MERIDIAN PIER', PIER.x, H - 0.6, z + s * 0.17, 5.4, 0.8, s > 0 ? 0 : Math.PI, { fg: '#ff6fbf', glow: 3.6, track: 0.24, weight: 700 });
      b.box(PIER.x, H - 0.05, z + s * 0.17, 6.2, 0.07, 0.04, hdr(VIOLET, 2.8), { mat: 'night' });
      b.box(PIER.x, H - 1.25, z + s * 0.17, 6.2, 0.07, 0.04, hdr(VIOLET, 2.8), { mat: 'night' });
    }
    shine(world, PIER.x, H - 0.6, z, PINK, 1.6);
  }
  for (let x = -390; x <= 390; x += r.range(15, 26)) {
    if (Math.abs(x - PIER.x) < 9) continue;
    const z = r.range(352, 376);
    if (heightAt(x, z) > SEA + 1) tree(world, 'palm', x, z, r.range(0.9, 1.35));
  }
  // sun loungers, parasols, a net and a lifeguard
  for (const x of [-250, -170, -90, 110, 190, 270]) {
    for (let k = 0; k < 3; k++) {
      const px = x + k * 6, pz = 384 + (k % 2) * 3, y = heightAt(px, pz);
      if (y < SEA + 0.8) continue;
      b.cyl(px, y, pz, 0.04, 2.2, 0xdddddd, { seg: 5 });
      b.cyl(px, y + 2.0, pz, 1.7, 0.5, [0xe2632a, 0xf4f1ea, 0x2a8fb8][k], { top: 0.05, seg: 8 });
      for (const s of [-1, 1]) {
        b.box(px + s * 1.1, y + 0.22, pz + 0.3, 0.65, 0.07, 1.6, 0xf4f1ea);
        b.box(px + s * 1.1, y + 0.28, pz - 0.75, 0.65, 0.07, 0.6, 0xf4f1ea, { rot: [-0.7, 0, 0] });
      }
    }
  }
  const ny = heightAt(-40, 378);
  for (const s of [-1, 1]) b.cyl(-40 + s * 4.5, ny, 378, 0.06, 2.5, 0x30343b, { seg: 6 });
  b.box(-40, ny + 1.5, 378, 9, 0.9, 0.03, 0xf4f1ea, { mat: 'glass' });
  const gy = heightAt(150, 372);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(150 + dx, gy, 372 + dz, 0.14, 2.6, 0.14, 0x9a7650);
  b.box(150, gy + 2.6, 372, 2.8, 0.14, 2.8, 0x9a7650, { solid: true });
  b.box(150, gy + 2.74, 372, 2.4, 1.6, 2.4, 0xb3261e);
  b.box(150, gy + 4.34, 372, 3.0, 0.14, 3.0, 0xf4f1ea);
  // beach bar
  const by = heightAt(70, 360);
  b.box(70, by, 360, 6, 1.1, 3.2, 0x9a7650, { solid: true });
  b.box(70, by + 1.1, 360, 6.4, 0.08, 3.6, 0xc9a273);
  for (const [dx, dz] of [[-3.2, -1.8], [3.2, -1.8], [-3.2, 1.8], [3.2, 1.8]]) b.cyl(70 + dx, by, 360 + dz, 0.08, 3.1, 0x6b4a2e, { seg: 6 });
  b.cyl(70, by + 3.0, 360, 5.2, 1.6, 0xc9a85a, { top: 0.4, seg: 8 });
  sign(world, 'TIDE BAR', 70, by + 2.55, 361.95, 3.6, 0.5, 0, { fg: '#fff4d9', bg: '#2a6f6a', glow: 1.8, track: 0.3 });
  for (let i = 0; i < 9; i++) b.ball(66.4 + i * 0.9, by + 2.9, 362, 0.07, hdr([0xffd9a0, 0xff8a6a, 0x8fe0ff][i % 3], 3), { mat: 'night', detail: 0 });
  b.box(70, by + 2.25, 361.96, 6.4, 0.06, 0.05, hdr(TEAL, 2.8), { mat: 'night' });
  sign(world, 'OPEN', 72.6, by + 1.55, 361.84, 1.1, 0.4, 0, { fg: '#ff4fa8', glow: 3.6, weight: 800, track: 0.2 });
  shine(world, 70, by + 2.4, 362, TEAL, 1.4);
  lightPool(b, 70, by + 0.03, 363, 7, 0xffc27a, 0.5);
  world.spots.push({ pos: new THREE.Vector3(70, by, 362.6), r: 1.8, label: 'Order a cold drink · $5', act: (game) => game.life.drink() });
  umbrellaTable(world, 62, heightAt(62, 366), 366, 0xf4f1ea);
  umbrellaTable(world, 78, heightAt(78, 366), 366, 0xe2632a);

  // ---- the pier
  const X = PIER.x, top = 0.9;
  b.box(X, 0, PIER.z0 + 1, 4.4, 0.3, 2.2, 0x9a7650, { solid: true });
  b.box(X, 0, PIER.z0 + 3, 4.4, 0.6, 2.2, 0x9a7650, { solid: true });
  for (let z = PIER.z0 + 4, k = 0; z < PIER.z1; z += 8, k++) {
    b.box(X, top - 0.3, z + 4, 4.4, 0.3, 8, k % 2 ? 0x9a7650 : 0xa9825a, { solid: true });
    for (const s of [-1.9, 1.9]) b.cyl(X + s, -7, z + 4, 0.16, top + 6.8, 0x5a3d26, { seg: 6 });
    if (k % 3 === 1) { lampPost(world, X + 1.9, top, z + 4, 3.4); shine(world, X + 1.9, top + 3.5, z + 4, WARM, 1.1, 300); }
  }
  for (const s of [-2.25, 2.25]) {
    b.box(X + s, top + 0.95, (PIER.z0 + PIER.z1) / 2 + 2, 0.08, 0.08, PIER.z1 - PIER.z0 - 4, 0x6b4a2e);
    for (let z = PIER.z0 + 6; z < PIER.z1; z += 4) b.box(X + s, top, z, 0.08, 0.95, 0.08, 0x6b4a2e);
    b.collider(X + s, top, (PIER.z0 + PIER.z1) / 2 + 2, 0.14, 1.05, PIER.z1 - PIER.z0 - 4);
  }
  const ez = PIER.z1 + 6;
  b.box(X, top - 0.3, ez, 13, 0.3, 12, 0x9a7650, { solid: true });
  for (const [dx, dz] of [[-6, -5.6], [6, -5.6], [-6, 5.6], [6, 5.6]]) b.cyl(X + dx, -7, ez + dz, 0.2, top + 6.8, 0x5a3d26, { seg: 6 });
  for (const [x, z, w, d] of [[X, ez + 6, 13, 0.1], [X - 6.5, ez, 0.1, 12], [X + 6.5, ez, 0.1, 12], [X - 4.4, ez - 6, 4.3, 0.1], [X + 4.4, ez - 6, 4.3, 0.1]]) {
    b.box(x, top + 0.95, z, w, 0.08, d, 0x6b4a2e);
    b.collider(x, top, z, Math.max(w, 0.14), 1.05, Math.max(d, 0.14));
  }
  for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) b.cyl(X + dx, top, ez + dz, 0.1, 2.8, 0xf4f1ea, { seg: 6 });
  b.cyl(X, top + 2.8, ez, 6.6, 1.8, 0x2a6f6a, { top: 0.3, seg: 4, rot: [0, Math.PI / 4, 0] });
  bench(world, X, top, ez + 4.6, Math.PI);
  bench(world, X - 4.8, top, ez, Math.PI / 2, 0x8a5a36, true);
  lightPool(b, X, top + 0.03, ez, 7, 0xffd9a0, 0.45);
  P.pierEnd = new THREE.Vector3(X, top, ez);

  // ---- lighthouse
  const L = LIGHTHOUSE, ly = heightAt(L.x, L.z);
  for (let i = 0; i < 5; i++) {
    const y0 = ly + i * 4.4, r0 = 3.3 - i * 0.24;
    b.cyl(L.x, y0, L.z, r0, 4.4, i % 2 ? 0xb3261e : 0xf4f1ea, { top: r0 - 0.24, seg: 14 });
  }
  b.collider(L.x, ly, L.z, 6, 22, 6);
  const gy2 = ly + 22;
  b.cyl(L.x, gy2, L.z, 3.2, 0.35, 0x30343b, { seg: 14 });
  b.cyl(L.x, gy2 + 0.35, L.z, 1.7, 2.6, 0xbfe6f2, { seg: 10, mat: 'glass' });
  b.ball(L.x, gy2 + 1.6, L.z, 0.7, hdr(0xfff1c0, 5), { mat: 'glow', detail: 1 });
  shine(world, L.x, gy2 + 1.6, L.z, 0xfff1c0, 2.2, 300);
  b.cyl(L.x, gy2 + 2.95, L.z, 2.1, 1.7, 0xb3261e, { top: 0.1, seg: 10 });
  b.box(L.x + 8, ly, L.z - 2, 7, 3.2, 5, 0xf4f1ea, { solid: true });
  b.box(L.x + 8, ly + 3.2, L.z - 2, 7.6, 0.3, 5.6, 0xb3261e);
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.283, d = r.range(14, 30), x = L.x + Math.cos(a) * d, z = L.z + Math.sin(a) * d;
    b.ball(x, heightAt(x, z) + 0.2, z, r.range(1.2, 3), 0x5f5d59, { detail: 0, scale: [1, 0.6, 1] });
  }
  const beams = new THREE.Group();
  beams.position.set(L.x, gy2 + 1.6, L.z);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  for (const s of [1, -1]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(9, 240, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -120), beamMat);
    cone.rotation.y = s > 0 ? 0 : Math.PI;
    beams.add(cone);
  }
  world.scene.add(beams);
  world.tick.push((dt) => {
    beams.rotation.y += dt * 0.5;
    beamMat.opacity = 0.06 * world.sky.night;
  });

  // ---- boats at their moorings
  const boatTable = world.materials;
  for (const [x, z, c] of [[X + 26, 450, 0x23395d], [X + 44, 468, 0xf4f1ea], [X - 30, 462, 0xb3261e], [X + 62, 444, 0x2a6f6a]]) {
    const g = new THREE.Group();
    const mb = new Builder(null, boatTable, { chunked: false });
    const hull = new THREE.ExtrudeGeometry(new THREE.Shape([[-1.3, 0], [-1.5, 0.9], [1.5, 0.9], [1.3, 0]].map(([px, py]) => new THREE.Vector2(px, py))), { depth: 6, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 1.6, bevelSegments: 2 });
    hull.translate(0, -0.35, -3);
    mb.add(hull, c, 'paint');
    mb.box(0, 0.55, 0, 2.6, 0.06, 6.4, 0xc9a273);
    mb.box(0, 0.6, -0.6, 1.6, 0.7, 2.4, 0xf4f1ea);
    mb.cyl(0, 0.6, 0.9, 0.06, 8.5, 0xdfe2e6, { seg: 6 });
    const sail = new THREE.BufferGeometry();
    sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.4, 0.8, 0, 8.8, 0.9, 0, 1.4, -2.9, 0, 1.4, -2.9, 0, 8.8, 0.9, 0, 1.4, 0.8], 3));
    sail.computeVertexNormals();
    mb.add(sail, 0xfbf9f4, 'solid');
    mb.build(g);
    g.position.set(x, SEA, z);
    g.rotation.y = r() * 6.283;
    world.scene.add(g);
    const ph = r() * 6;
    world.tick.push((dt, t) => {
      g.position.y = SEA + 0.05 + Math.sin(t * 1.1 + ph) * 0.12;
      g.rotation.z = Math.sin(t * 0.9 + ph) * 0.05;
      g.rotation.x = Math.sin(t * 0.7 + ph * 2) * 0.03;
    });
  }

  // ---- the hills: forest, a trail, the observatory, a wind farm
  const turbineMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.5 });
  let pines = 0;
  for (let i = 0; i < 9000 && pines < 1150; i++) {
    const x = r.range(-640, 560), z = r.range(-1080, -352);
    const h = heightAt(x, z);
    if (h < 3.5 || h > 170) continue;
    if (Math.hypot(x - OBSERVATORY.x, z - OBSERVATORY.z) < 26) continue;
    const steep = Math.abs(heightAt(x + 3, z) - h) + Math.abs(heightAt(x, z + 3) - h);
    if (steep > 3.4) continue;
    world.trees.push({ kind: h < 12 && r.chance(0.5) ? 'oak' : 'pine', x, y: h - 0.2, z, s: r.range(1.2, 2.4), ry: r() * 6.283 });
    pines++;
  }
  const trail = new THREE.CatmullRomCurve3([[65, -344], [40, -385], [-10, -430], [-50, -480], [-70, -535], [-112, -575], [-128, -592]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const tp = trail.getSpacedPoints(90);
  for (let i = 0; i < tp.length - 1; i++) {
    const a = tp[i], c = tp[i + 1], ya = heightAt(a.x, a.z), yc = heightAt(c.x, c.z);
    const len = Math.hypot(c.x - a.x, c.z - a.z);
    b.box((a.x + c.x) / 2, (ya + yc) / 2 + 0.03, (a.z + c.z) / 2, 2.4, 0.05, len + 1, 0xb89a6c, { rot: [-Math.atan2(yc - ya, len), Math.atan2(c.x - a.x, c.z - a.z), 0], mat: 'decal' });
  }
  const O = OBSERVATORY, oy = heightAt(O.x, O.z);
  b.cyl(O.x, oy, O.z, 7.5, 6.5, 0xf2efe8, { seg: 18 });
  b.collider(O.x, oy, O.z, 13.4, 12, 13.4);
  b.geom(new THREE.SphereGeometry(7.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), O.x, oy + 6.5, O.z, 0xdfe2e6, { mat: 'paint' });
  b.box(O.x, oy + 9, O.z + 4.6, 2.2, 5.2, 5.4, 0x1b2733, { rot: [-0.7, 0.6, 0] });
  b.box(O.x + 11, oy, O.z + 3, 8, 3.6, 6, 0xf2efe8, { solid: true });
  b.box(O.x + 11, oy + 3.6, O.z + 3, 8.6, 0.3, 6.6, 0x30343b);
  b.cyl(O.x, oy - 0.3, O.z + 4, 21, 0.34, 0xcfc8b8, { seg: 28 });
  sign(world, 'HILLTOP OBSERVATORY', O.x + 11, oy + 2.6, O.z + 6.05, 6.6, 0.6, 0, { fg: '#23395d', track: 0.2, weight: 600 });
  bench(world, O.x - 6, oy + 0.04, O.z + 17, 0);
  bench(world, O.x + 4, oy + 0.04, O.z + 18.5, 0);
  lampPost(world, O.x - 12, oy + 0.04, O.z + 14, 3.6);
  P.observatory = new THREE.Vector3(O.x, oy, O.z + 16);
  for (const [x, z] of [[150, -700], [235, -655], [315, -640], [50, -745], [-310, -700], [-390, -640]]) {
    const y = heightAt(x, z);
    b.cyl(x, y - 1, z, 1.5, 49, 0xf2f2f2, { top: 0.8, seg: 10 });
    b.box(x, y + 47.2, z + 0.6, 1.8, 1.8, 5, 0xf2f2f2);
    const rotor = new THREE.Group();
    rotor.position.set(x, y + 48.1, z + 3.3);
    const blade = new THREE.BoxGeometry(0.9, 24, 0.22).translate(0, 12, 0);
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(blade, turbineMat);
      m.rotation.z = (k * Math.PI * 2) / 3;
      rotor.add(m);
    }
    rotor.rotation.z = r() * 6;
    world.scene.add(rotor);
    world.tick.push((dt) => (rotor.rotation.z += dt * 0.9));
    b.ball(x, y + 49.4, z, 0.3, hdr(0xff3524, 4), { mat: 'night', detail: 0 });
  }

  // ---- far islands, for somewhere to fly toward
  const isle = new THREE.MeshStandardMaterial({ color: 0x5f8a5a, roughness: 1, flatShading: true });
  for (const [x, z, rad, h] of [[-3600, 900, 520, 230], [3300, -2700, 700, 320], [900, 3900, 480, 170], [-2600, -3300, 640, 280], [4300, 1500, 380, 140]]) {
    const g = new THREE.ConeGeometry(rad, h, 9, 3);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.8 + r() * 0.4), p.getY(i) + r() * 12, p.getZ(i) * (0.8 + r() * 0.4));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, isle);
    m.position.set(x, SEA + h / 2 - 6, z);
    world.scene.add(m);
  }
}
