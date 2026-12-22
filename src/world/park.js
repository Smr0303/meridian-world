import * as THREE from 'three';
import { CURB, PARK, LAKE, FOUNTAIN } from './layout.js';
import { hdr } from '../core/util.js';
import { blockBase, LAWN, PLAZA, playground } from './city.js';
import { tree, sign, bench, lampPost, planter, lightPool } from './props.js';

const SAND = 0xdccca4;

export function buildPark(world) {
  const b = world.b, r = world.rnd, Y = CURB, P = world.places;
  blockBase(world, PARK, LAWN);
  const samples = []; // every path point, so trees keep clear

  /** Lay a gravel path through the points; closed paths become walking loops. */
  const path = (pts, width = 3, closed = false) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), closed, 'centripetal');
    const n = Math.ceil(curve.getLength() / 3);
    const ps = curve.getSpacedPoints(n);
    for (let i = 0; i < ps.length - 1; i++) {
      const a = ps[i], c = ps[i + 1];
      const len = Math.hypot(c.x - a.x, c.z - a.z);
      b.box((a.x + c.x) / 2, Y + 0.02, (a.z + c.z) / 2, width, 0.015, len + 0.8, SAND, { ry: Math.atan2(c.x - a.x, c.z - a.z), mat: 'decal' });
      samples.push(a);
    }
    return ps;
  };

  // the lake, its island and the path that circles it
  const disc = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
  b.geom(disc, LAKE.x, Y + 0.03, LAKE.z, 0xcdbd95, { mat: 'decal', scale: [LAKE.rx + 2.5, 1, LAKE.rz + 2.5] });
  b.geom(disc, LAKE.x, Y + 0.06, LAKE.z, 0x3f9fc0, { mat: 'water', scale: [LAKE.rx, 1, LAKE.rz] });
  b.geom(disc, LAKE.x - 14, Y + 0.09, LAKE.z - 4, 0x5f9a48, { mat: 'mark', scale: [8, 1, 6] });
  tree(world, 'oak', LAKE.x - 15, LAKE.z - 4, 1.3, Y + 0.08);
  tree(world, 'bush', LAKE.x - 11, LAKE.z - 2, 1.1, Y + 0.08);
  const loop = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    loop.push([LAKE.x + Math.cos(a) * (LAKE.rx + 9), LAKE.z + Math.sin(a) * (LAKE.rz + 9)]);
  }
  const lakePath = path(loop, 3.4, true);
  world.walkLoops.push({ y: Y, park: true, pts: lakePath.filter((_, i) => i % 3 === 0) });
  world.walkLoops.push({ y: Y, park: true, pts: lakePath.filter((_, i) => i % 3 === 1).reverse() });

  // approaches from the four gates
  path([[-8, 30], [-30, 30], [-62, 30], [-82, 12], [-93, -12]], 4);
  path([[-252, 18], [-228, 6], [-212, -14]], 3.4);
  path([[-130, -122], [-134, -98], [-146, -74]], 3.4);
  path([[-130, 122], [-127, 92], [-138, 58], [-150, 17]], 3.4);
  path([[-138, 58], [-170, 66], [-198, 62]], 2.6);
  path([[-62, 30], [-66, 0], [-70, -40], [-72, -68]], 2.6);
  path([[-127, 92], [-100, 92], [-84, 90]], 2.6);

  // gates
  for (const [x, z, alongX] of [[-6.5, 30, false], [-253.5, 18, false], [-130, -123.5, true], [-130, 123.5, true]]) {
    for (const s of [-3.4, 3.4]) {
      const px = alongX ? x + s : x, pz = alongX ? z : z + s;
      b.box(px, Y, pz, 1.1, 3.2, 1.1, 0xb9b0a0, { solid: true });
      b.box(px, Y + 3.2, pz, 1.4, 0.3, 1.4, 0x9a9284);
      b.ball(px, Y + 3.85, pz, 0.38, hdr(0xffd9a0, 2), { mat: 'night' });
      b.ball(px, Y + 3.85, pz, 0.36, 0xf1e9d6);
    }
  }
  sign(world, 'CENTRAL PARK', -6.2, Y + 4.2, 30, 6.8, 0.8, Math.PI / 2, { fg: '#f6efe2', bg: '#2f5a3a', serif: true, track: 0.2, glow: 0.9 });
  b.box(-6.5, Y + 3.7, 30, 0.3, 1.0, 7.9, 0x2f5a3a);

  // fountain plaza
  const F = FOUNTAIN;
  b.cyl(F.x, Y + 0.01, F.z, 15, 0.02, PLAZA, { seg: 36, mat: 'decal' });
  b.cyl(F.x, Y + 0.02, F.z, 9, 0.02, 0xb9b3a6, { seg: 36, mat: 'mark' });
  b.cyl(F.x, Y, F.z, 5.6, 0.6, 0xb5b0a6, { seg: 24 });
  b.cyl(F.x, Y + 0.6, F.z, 5.2, 0.03, 0x4fa8c8, { seg: 24, mat: 'water' });
  b.cyl(F.x, Y, F.z, 1.2, 1.7, 0xc9c3b6, { seg: 12, top: 0.8 });
  b.cyl(F.x, Y + 1.7, F.z, 2.2, 0.25, 0xb5b0a6, { seg: 16, top: 2.4 });
  b.cyl(F.x, Y + 1.95, F.z, 0.4, 1.3, 0xc9c3b6, { seg: 10, top: 0.25 });
  b.collider(F.x, Y, F.z, 10.6, 0.7, 10.6);
  lightPool(b, F.x, Y + 0.66, F.z, 7, 0x7fd6ff, 0.6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    const x = F.x + Math.cos(a) * 11.5, z = F.z + Math.sin(a) * 11.5;
    if (i % 2) lampPost(world, x, Y, z);
    else bench(world, x, Y, z, Math.atan2(F.x - x, F.z - z), 0x8a5a36, i % 4 !== 0);
    planter(world, F.x + Math.cos(a + 0.39) * 14, Y, F.z + Math.sin(a + 0.39) * 14, 1, [0xd98a9a, 0xf2c230, 0xe2632a, 0xf4f1ea][i % 4]);
  }
  // water jets: beads of water thrown in arcs
  const JETS = 12, BEADS = 9;
  const jets = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 5), new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.85 }), JETS * BEADS + 14);
  jets.frustumCulled = false;
  world.scene.add(jets);
  const m4 = new THREE.Matrix4();
  world.tick.push((dt, t, p) => {
    if ((p.x - F.x) ** 2 + (p.z - F.z) ** 2 > 220 * 220) return;
    let k = 0;
    for (let j = 0; j < JETS; j++) {
      const a = (j / JETS) * Math.PI * 2;
      for (let i = 0; i < BEADS; i++) {
        const u = ((t * 0.9 + i / BEADS + j * 0.13) % 1);
        const rad = 4.6 - u * 3.4, h = 0.7 + 4 * u * (1 - u) * 2.4;
        jets.setMatrixAt(k++, m4.makeTranslation(F.x + Math.cos(a) * rad, Y + h, F.z + Math.sin(a) * rad));
      }
    }
    for (let i = 0; i < 14; i++) {
      const u = (t * 1.3 + i / 14) % 1;
      jets.setMatrixAt(k++, m4.makeTranslation(F.x + Math.sin(i * 2.4) * 0.3 * u, Y + 3.2 + 4 * u * (1 - u) * 2.2, F.z + Math.cos(i * 2.4) * 0.3 * u));
    }
    jets.instanceMatrix.needsUpdate = true;
  });

  // a jetty into the lake, with the best bench in town
  const jz = LAKE.z + LAKE.rz;
  b.box(LAKE.x, Y, jz - 6, 3.2, 0.3, 20, 0x9a7650, { solid: true });
  b.box(LAKE.x, Y, jz - 18, 8, 0.3, 6, 0x9a7650, { solid: true });
  for (const [x, z] of [[-1.5, 2], [1.5, 2], [-1.5, -8], [1.5, -8], [-3.8, -15.2], [3.8, -15.2], [-3.8, -20.8], [3.8, -20.8]]) b.cyl(LAKE.x + x, Y - 0.3, jz + z, 0.14, 1.0, 0x6b4a2e, { seg: 6 });
  bench(world, LAKE.x, Y + 0.3, jz - 16.4, Math.PI);
  P.lakeBench = b.toWorld(LAKE.x, Y + 0.3, jz - 15.4);
  lampPost(world, LAKE.x + 3.4, Y + 0.3, jz - 15.6, 3.2);

  // benches round the lake, some taken
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2;
    if (Math.abs(Math.sin(a) - 1) < 0.1) continue;
    const x = LAKE.x + Math.cos(a) * (LAKE.rx + 12.4), z = LAKE.z + Math.sin(a) * (LAKE.rz + 12.4);
    const ry = Math.atan2(LAKE.x - x, LAKE.z - z);
    bench(world, x, Y, z, ry, 0x8a5a36, i % 3 === 0);
    if (i % 2) lampPost(world, LAKE.x + Math.cos(a + 0.3) * (LAKE.rx + 12.8), Y, LAKE.z + Math.sin(a + 0.3) * (LAKE.rz + 12.8));
  }

  // bandstand
  const G = { x: -203, z: 62 };
  b.cyl(G.x, Y, G.z, 5.4, 0.45, 0xd9d4c8, { seg: 8, solid: true });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    b.cyl(G.x + Math.cos(a) * 4.7, Y + 0.45, G.z + Math.sin(a) * 4.7, 0.11, 3.2, 0xf4f1ea, { seg: 6 });
    b.ball(G.x + Math.cos(a) * 5.0, Y + 3.55, G.z + Math.sin(a) * 5.0, 0.09, hdr(0xffd9a0, 3.2), { mat: 'night', detail: 0 });
  }
  b.cyl(G.x, Y + 3.65, G.z, 6, 2.2, 0x2f5a3a, { seg: 8, top: 0.2 });
  lightPool(b, G.x, Y + 0.5, G.z, 6, 0xffd9a0, 0.5);

  // play, picnic and a court
  playground(world, -72, -82);
  b.box(-84, Y + 0.02, 90, 15, 0.015, 26, 0xc4674a, { mat: 'decal' });
  b.box(-84, Y + 0.025, 90, 14, 0.012, 0.14, 0xf4f1ea, { mat: 'mark' });
  for (const s of [-1, 1]) {
    b.box(-84, Y + 0.025, 90 + s * 12.9, 15, 0.012, 0.14, 0xf4f1ea, { mat: 'mark' });
    b.box(-84 + s * 7.4, Y + 0.025, 90, 0.14, 0.012, 26, 0xf4f1ea, { mat: 'mark' });
    b.cyl(-84, Y, 90 + s * 13.6, 0.09, 3.05, 0x30343b, { seg: 6, solid: true });
    b.box(-84, Y + 2.6, 90 + s * 13.1, 1.8, 1.1, 0.05, 0xf4f1ea);
    b.cyl(-84, Y + 2.95, 90 + s * 12.7, 0.24, 0.04, 0xe2632a, { seg: 10 });
  }
  for (const [x, z] of [[-205, -88], [-214, -78], [-196, -74]]) {
    b.box(x, Y + 0.72, z, 1.9, 0.06, 0.8, 0x8a5a36);
    for (const s of [-1, 1]) b.box(x, Y + 0.42, z + s * 0.72, 1.9, 0.05, 0.3, 0x8a5a36);
    b.box(x, Y, z, 0.1, 0.72, 1.5, 0x5a3d26);
    b.collider(x, Y, z, 1.9, 0.75, 1.8);
  }

  // flower beds
  const petals = [0xd98a9a, 0xf2c230, 0xe2632a, 0xf4f1ea, 0x9a7bd0];
  for (const [x, z] of [[-30, 18], [-30, 42], [-100, 40], [-235, -8], [-128, -100], [-180, 78], [-58, -20]]) {
    b.geom(disc, x, Y + 0.03, z, 0x5a4636, { mat: 'decal', scale: [3.4, 1, 2.2] });
    for (let i = 0; i < 16; i++) {
      const a = r() * 6.283, d = Math.sqrt(r());
      b.ball(x + Math.cos(a) * d * 3, Y + 0.28, z + Math.sin(a) * d * 1.9, 0.24, r.pick(petals), { detail: 0, scale: [1, 0.8, 1] });
    }
  }

  // trees, wherever nothing else is
  const clear = (x, z) => {
    const lx = (x - LAKE.x) / (LAKE.rx + 6), lz = (z - LAKE.z) / (LAKE.rz + 6);
    if (lx * lx + lz * lz < 1) return false;
    if ((x - F.x) ** 2 + (z - F.z) ** 2 < 18 * 18) return false;
    if ((x - G.x) ** 2 + (z - G.z) ** 2 < 8 * 8) return false;
    if (Math.abs(x + 84) < 10 && Math.abs(z - 90) < 16) return false;
    if (Math.abs(x + 72) < 9 && Math.abs(z + 82) < 7) return false;
    for (const s of samples) if ((x - s.x) ** 2 + (z - s.z) ** 2 < 14) return false;
    return true;
  };
  let placed = 0;
  for (let i = 0; i < 900 && placed < 210; i++) {
    const x = r.range(PARK.x0 + 7, PARK.x1 - 7), z = r.range(PARK.z0 + 7, PARK.z1 - 7);
    if (!clear(x, z)) continue;
    const k = r();
    tree(world, k < 0.72 ? 'oak' : k < 0.86 ? 'pine' : k < 0.94 ? 'cypress' : 'bush', x, z, r.range(0.9, 1.5), Y);
    placed++;
  }

  // ducks
  const duckGeo = new THREE.SphereGeometry(0.22, 8, 6).scale(1, 0.75, 1.5);
  const ducks = [];
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(duckGeo, new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf4f1ea : 0x8a6a3a, roughness: 0.8 }));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), d.material);
    head.position.set(0, 0.2, 0.28);
    d.add(head);
    world.scene.add(d);
    ducks.push({ d, a: i * 1.1, rad: 8 + i * 4.5, sp: 0.06 + (i % 3) * 0.02, cx: LAKE.x + 14 + (i % 2) * 8, cz: LAKE.z + 4 });
  }
  world.tick.push((dt, t) => {
    for (const k of ducks) {
      k.a += k.sp * dt;
      k.d.position.set(k.cx + Math.cos(k.a) * k.rad, Y + 0.1 + Math.sin(t * 2 + k.a) * 0.015, k.cz + Math.sin(k.a) * k.rad * 0.55);
      k.d.rotation.y = -k.a;
    }
  });
}
