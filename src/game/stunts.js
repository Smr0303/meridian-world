import * as THREE from 'three';
import './toys.css';
import { clamp, damp, ease, angleDelta, hdr, canvasTex } from '../core/util.js';
import { SEA } from '../world/layout.js';

const G = 11; // what a car in the air falls at: a touch more than real, so a jump reads quickly
const SLOW = 0.3; // how fast the world runs while a stunt is in the air
const SLOW_FOR = 3.4; // real seconds of slow motion at most; after that the world eases back to speed
const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

/**
 * The jumps. x, z: the foot of the ramp; dir: the way you drive up it; L, H, W: its length, height
 * and width in metres; y: where it stands, when that is not the ground (a deck); kmh: the speed it
 * wants for a stunt; clear: how far past the lip you must come down for it to count (or drop: how
 * far below the lip); pay: the bonus the first time; land: a ramp to come down on, { d: metres from
 * the lip to its top, L, H }; set: something to jump over.
 */
export const JUMPS = [
  // Meridian
  { id: 'skyline', name: 'Skyline Hop', area: 'Meridian', x: -130, z: 280, dir: 'S', L: 12, H: 4.8, W: 6, kmh: 95, clear: 48, pay: 1000, how: 'South down the avenue past the Harbor Market, over the Skyline track to the beach' },
  { id: 'lake', name: 'Lake Leap', area: 'Meridian', x: -150, z: 24, dir: 'N', L: 13, H: 4.2, W: 6, kmh: 110, clear: 72, pay: 1500, how: 'Cross Central Park northward and clear the whole lake' },
  { id: 'pier', name: 'Pier Vault', area: 'Meridian', x: -24, z: 352, dir: 'E', L: 10, H: 3.2, W: 6, kmh: 80, clear: 40, pay: 800, how: 'Run east along Harbor Beach and over the pier' },
  { id: 'light', name: 'Lighthouse Leap', area: 'Meridian', x: 300, z: 356, dir: 'S', L: 12, H: 2.8, W: 6, kmh: 90, clear: 46, pay: 1000, how: 'Off the beach toward the lighthouse' },
  { id: 'customs', name: 'Customs Run', area: 'Meridian', x: 514, z: 8, dir: 'N', L: 12, H: 4, W: 6, kmh: 115, clear: 68, pay: 1500, how: 'North across the apron and over all three containers in the customs yard' },
  { id: 'observatory', name: 'Observatory Plunge', area: 'Meridian', x: -124, z: -598, dir: 'S', L: 9, H: 1.6, W: 6, kmh: 60, drop: 25, pay: 1500, how: 'Off the edge of the hill by the Observatory, straight down the cliff' },
  { id: 'avenue', name: 'Avenue Leap', area: 'Meridian', x: -26, z: -112, dir: 'E', L: 10, H: 3, W: 6, kmh: 85, clear: 34, pay: 900, how: 'East out of Central Park, over the avenue by Meridian Tower and its traffic' },
  { id: 'ridge', name: 'Windmill Ridge', area: 'Meridian', x: 250, z: -566, dir: 'S', L: 10, H: 2, W: 6, kmh: 80, clear: 70, pay: 1500, how: 'Down off the ridge under the windmills, toward the city' },
  // Marisol
  { id: 'bay', name: 'Bay Leap', area: 'Marisol', x: -1210, z: -236, dir: 'N', L: 12, H: 5.2, W: 7, kmh: 125, clear: 100, pay: 2500, how: 'Flat out north up the avenue through Marisol and right across the bay to the airfield' },
  { id: 'causeway', name: 'Causeway Kicker', area: 'Marisol', x: -598, z: 130, dir: 'W', L: 12, H: 2.2, W: 4, y: 0, kmh: 90, clear: 34, pay: 1000, how: 'Westbound on the causeway, up the middle between the lanes: keep it straight or swim' },
  { id: 'taxiway', name: 'Taxiway Leap', area: 'Marisol', x: -940, z: -488, dir: 'W', L: 12, H: 3, W: 6, kmh: 95, clear: 38, pay: 1000, land: { d: 42, L: 15, H: 2.4 }, set: 'junk', how: 'At Marisol Field, west along the grass over a heap of scrapped cars' },
  { id: 'runway', name: 'Long Jump', area: 'Marisol', x: -1180, z: -590, dir: 'E', L: 14, H: 3.6, W: 7, kmh: 140, clear: 95, pay: 2000, land: { d: 100, L: 18, H: 3 }, set: 'boards', how: 'Down the Marisol Field runway as fast as it goes: reach the far ramp' },
  // the valley
  { id: 'canyon', name: 'Canyon Dive', area: 'Sundown Valley', x: 1991, z: -1281, dir: 'N', L: 9, H: 1.4, W: 6, kmh: 45, drop: 45, pay: 2000, how: 'Up the dirt road to the Lookout and off the rim into the canyon' },
  { id: 'trailers', name: 'Trailer Leap', area: 'Sundown Valley', x: 760, z: -302, dir: 'E', L: 14, H: 3.2, W: 6, kmh: 100, clear: 40, pay: 1200, land: { d: 44, L: 16, H: 2.6 }, set: 'trailers', how: 'Along the shelf beside Route 9, over four parked trailers' },
  { id: 'junkyard', name: 'Junkyard Jump', area: 'Sundown Valley', x: 1300, z: -800, dir: 'E', L: 12, H: 3, W: 6, kmh: 95, clear: 38, pay: 1000, land: { d: 42, L: 15, H: 2.4 }, set: 'junk', how: 'Behind Sundown, east over the scrap heap' },
  { id: 'ranch', name: 'Ranch Rodeo', area: 'Sundown Valley', x: 1890, z: -600, dir: 'E', L: 12, H: 2.6, W: 6, kmh: 85, clear: 32, pay: 1000, land: { d: 36, L: 14, H: 2.2 }, set: 'bales', how: 'Over the hay at the ranch' },
];

const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _look = new THREE.Vector3();

/**
 * Stunt jumps: ramps about the three regions. Take one fast enough and the world drops into slow
 * motion while a camera off to the side follows the car through the air. On landing the jump is
 * scored on distance, height and spin; the first clean clear of each pays a bonus, and the count of
 * jumps cleared is kept with the saved game.
 *
 * The ramps are not part of the collision world for cars: this module holds a car on a ramp's
 * surface itself and flies it off the lip, since the car's own physics knows no slopes but the
 * ground's. For people on foot each ramp is a short staircase of boxes, solid only while you walk.
 */
export class Stunts {
  constructor(game) {
    const g = (this.g = game), w = g.world;
    this.list = JUMPS;
    this.done = {}; // id -> true once cleared
    this.best = {}; // id -> best cash score
    this.wedges = [];
    this.boxes = [];
    this.solid = true;
    this.on = null; // the ramp under the car
    this.air = null; // the flight in progress
    this.cam = { on: false, pos: new THREE.Vector3(), blend: 0, last: new THREE.Vector3(), chase: false };
    this.prev = new THREE.Vector3();
    this.show = 0;
    const mats = this.materials();
    for (const J of JUMPS) this.build(J, mats);
    // the readout and the black bars
    this.el = document.createElement('div');
    this.el.className = 'stunt';
    this.el.innerHTML = '<small></small><h3></h3><div class="nums"><span>Distance<b class="d">0 m</b></span><span>Height<b class="h">0 m</b></span><span>Spin<b class="s">0°</b></span></div><div class="won"></div>';
    this.bars = document.createElement('div');
    this.bars.className = 'stunt-bars';
    g.hud.root.append(this.bars, this.el);
    this.$ = { k: this.el.querySelector('small'), name: this.el.querySelector('h3'), d: this.el.querySelector('.d'), h: this.el.querySelector('.h'), s: this.el.querySelector('.s'), won: this.el.querySelector('.won') };
    w.tick.push((dt) => this.film(dt));
    g.saves.push({ key: 'stunts', get: () => ({ done: this.done, best: this.best }), set: (d) => { this.done = { ...(d.done || {}) }; this.best = { ...(d.best || {}) }; } });
  }

  get cleared() {
    return JUMPS.filter((J) => this.done[J.id]).length;
  }

  // ---------------------------------------------------------------- the ramps
  materials() {
    // the deck: dark steel plate with a yellow edge; the sides: warning chevrons
    const deck = canvasTex(128, 256, (c, w, h) => {
      c.fillStyle = '#3a3d42';
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,0.05)';
      for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) c.fillRect(x + 3, y + 6, 8, 3);
      c.fillStyle = '#e8b62c';
      c.fillRect(0, 0, 9, h);
      c.fillRect(w - 9, 0, 9, h);
      c.fillStyle = 'rgba(0,0,0,0.18)';
      for (let y = 0; y < h; y += 64) c.fillRect(0, y, w, 2);
    }, { repeat: true });
    const side = canvasTex(256, 64, (c, w, h) => {
      c.fillStyle = '#16181c';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#f2c230';
      for (let x = -h; x < w + h; x += 48) {
        c.beginPath();
        c.moveTo(x, h);
        c.lineTo(x + 24, h);
        c.lineTo(x + 24 + h, 0);
        c.lineTo(x + h, 0);
        c.fill();
      }
    }, { repeat: true });
    return {
      deck: new THREE.MeshStandardMaterial({ map: deck, roughness: 0.55, metalness: 0.45 }),
      side: new THREE.MeshStandardMaterial({ map: side, roughness: 0.6, metalness: 0.2 }),
      leg: new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5, metalness: 0.6 }),
      lamp: new THREE.MeshBasicMaterial({ color: hdr(0xff8a3a, 3) }),
      trailer: new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.6, metalness: 0.3 }),
      stripe: new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.6 }),
      tyre: new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.9 }),
      bale: new THREE.MeshStandardMaterial({ color: 0xc9a85a, roughness: 1 }),
    };
  }

  build(J, mats) {
    const g = this.g, w = g.world, ph = w.physics, [ux, uz] = DIRS[J.dir];
    const base = (x, z) => (J.y ?? ph.h(x, z)) + 0.02;
    const y0 = base(J.x, J.z);
    J.ux = ux;
    J.uz = uz;
    J.y0 = y0;
    J.lip = new THREE.Vector3(J.x + ux * J.L, y0 + J.H, J.z + uz * J.L);
    J.start = new THREE.Vector3(J.x - ux * 6, y0, J.z - uz * 6);
    this.wedge(J, true, J.x, J.z, ux, uz, J.L, J.W, J.H, y0, mats);
    if (J.land) {
      // a down-ramp, its top facing the jump
      const d = J.L + J.land.d, tx = J.x + ux * d, tz = J.z + uz * d;
      const fx = tx + ux * J.land.L, fz = tz + uz * J.land.L;
      this.wedge(J, false, fx, fz, -ux, -uz, J.land.L, J.W + 1, J.land.H, base(fx, fz), mats);
    }
    if (J.set === 'trailers') this.trailers(J, mats);
    if (J.set === 'bales') this.bales(J, mats);
    if (J.set === 'junk') this.junk(J, mats);
    if (J.set === 'boards') this.boards(J, mats);
  }

  /** Scrapped cars, heaped two high in the middle, between the ramps. */
  junk(J, mats) {
    const w = this.g.world, ph = w.physics, px = -J.uz, pz = J.ux, mid = J.L + J.land.d / 2;
    const rust = [0x6b3d24, 0x4a4f55, 0x7a6a4a, 0x3b4a5c, 0x5e2a22].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0.25 }));
    const hull = new THREE.BoxGeometry(1.9, 1.0, 4.3), cab = new THREE.BoxGeometry(1.7, 0.6, 2.1);
    let n = 0;
    for (let row = -1; row <= 1; row++) {
      for (let k = -2; k <= 2; k++) {
        for (let up = 0; up < (row === 0 && Math.abs(k) < 2 ? 2 : 1); up++) {
          const a = mid + row * 2.2, c = k * 2.1 + (row % 2) * 0.6, cx = J.x + J.ux * a + px * c, cz = J.z + J.uz * a + pz * c, gy = ph.h(cx, cz);
          const car = new THREE.Group(), m = rust[n++ % rust.length];
          const body = new THREE.Mesh(hull, m), top = new THREE.Mesh(cab, m);
          body.position.y = 0.5;
          top.position.set(0, 1.3, -0.2);
          car.add(body, top);
          car.position.set(cx, gy + up * 1.6, cz);
          car.rotation.set(up ? 0.08 : 0, Math.atan2(J.ux, J.uz) + Math.PI / 2 + ((n * 37) % 7) * 0.05, up ? -0.06 : 0);
          car.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
          w.scene.add(car);
        }
      }
      const a = mid + row * 2.2, cx = J.x + J.ux * a, cz = J.z + J.uz * a, gy = ph.h(cx, cz), hx = Math.abs(px) * 5.4 + Math.abs(J.ux) * 1.1, hz = Math.abs(pz) * 5.4 + Math.abs(J.uz) * 1.1;
      ph.addBox(cx - hx, gy, cz - hz, cx + hx, gy + (row === 0 ? 3.2 : 1.6), cz + hz);
    }
  }

  /** Distance boards beside a long jump: how far you came, in metres from the lip. */
  boards(J, mats) {
    const w = this.g.world, ph = w.physics, px = -J.uz, pz = J.ux;
    for (const m of [40, 60, 80, 100]) {
      const tex = canvasTex(128, 64, (c, cw, ch) => {
        c.fillStyle = '#f3eee6';
        c.fillRect(0, 0, cw, ch);
        c.fillStyle = '#15171b';
        c.font = '700 40px "Hanken Grotesk Variable", sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(`${m} m`, cw / 2, ch / 2 + 2);
      });
      const board = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
      for (const s of [-1, 1]) {
        const a = J.L + m, c = s * (J.W / 2 + 5), x = J.x + J.ux * a + px * c, z = J.z + J.uz * a + pz * c, gy = ph.h(x, z);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 6), mats.leg);
        post.position.set(x, gy + 1.1, z);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), board);
        sign.position.set(x, gy + 2.4, z);
        sign.rotation.y = Math.atan2(-J.ux, -J.uz); // facing back up the runway, toward whoever is coming
        w.scene.add(post, sign);
      }
    }
  }

  /** One ramp: the mesh, the surface the car is held to, and boxes to climb on foot. */
  wedge(J, kick, x, z, ux, uz, L, W, H, y0, mats) {
    const g = this.g, w = g.world, ph = w.physics;
    const px = -uz, pz = ux, hw = W / 2;
    const ex = x + ux * L, ez = z + uz * L, foot = Math.min(y0, ph.h(ex, ez) - 0.1);
    const P = (a, c, y) => [x + ux * a + px * c, y, z + uz * a + pz * c];
    const A0 = P(0, -hw, y0), A1 = P(0, hw, y0), B0 = P(L, -hw, y0 + H), B1 = P(L, hw, y0 + H), C0 = P(L, -hw, foot), C1 = P(L, hw, foot);
    const pos = [], uv = [], groups = [];
    const tri = (a, b, c, ua, ub, uc) => { pos.push(...a, ...b, ...c); uv.push(...ua, ...ub, ...uc); };
    const quad = (a, b, c, d, ua, ub, uc, ud) => { tri(a, b, c, ua, ub, uc); tri(a, c, d, ua, uc, ud); };
    const len = Math.hypot(L, H) / 4; // the deck pattern repeats every four metres
    quad(A0, B0, B1, A1, [0, 0], [0, len], [1, len], [1, 0]);
    groups.push([0, pos.length / 3, 0]);
    const n0 = pos.length / 3, sl = L / 3, sh = Math.max(H, y0 - foot + H) / 1.4;
    tri(A0, C0, B0, [0, 0], [sl, 0], [sl, sh]);
    tri(A1, B1, C1, [0, 0], [sl, sh], [sl, 0]);
    quad(B0, C0, C1, B1, [0, sh], [0, 0], [W / 3, 0], [W / 3, sh]);
    quad(A0, A1, C1, C0, [0, 0], [0, 0], [0, 0], [0, 0]);
    groups.push([n0, pos.length / 3 - n0, 1]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    for (const [start, count, m] of groups) geo.addGroup(start, count, m);
    // make every face point outward: flip the whole thing if the deck came out facing down
    geo.computeVertexNormals();
    if (geo.attributes.normal.getY(0) < 0) {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i += 3) {
        const t = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)];
        p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2));
        p.setXYZ(i + 2, ...t);
        const q = geo.attributes.uv, tu = [q.getX(i + 1), q.getY(i + 1)];
        q.setXY(i + 1, q.getX(i + 2), q.getY(i + 2));
        q.setXY(i + 2, ...tu);
      }
      geo.computeVertexNormals();
    }
    const mesh = new THREE.Mesh(geo, [mats.deck, mats.side]);
    mesh.castShadow = mesh.receiveShadow = true;
    w.scene.add(mesh);
    // two posts with a lamp each at the lip, so it can be found at night
    if (kick) {
      for (const c of [-hw - 0.25, hw + 0.25]) {
        const [lx, , lz] = P(L - 0.3, c, 0), gy = ph.h(lx, lz);
        const top = y0 + H + 0.9, post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, top - gy, 6), mats.leg);
        post.position.set(lx, (top + gy) / 2, lz);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mats.lamp);
        lamp.position.set(lx, top + 0.1, lz);
        lamp.userData.noAO = true;
        w.scene.add(post, lamp);
      }
    }
    // on foot: a staircase of boxes under the deck, switched off while you drive
    const steps = Math.max(1, Math.ceil(H / 0.32));
    for (let i = 0; i < steps; i++) {
      const a0 = (L * i) / steps, top = y0 + (H * (i + 1)) / steps;
      const [x0, , z0] = P(a0, -hw, 0), [x1, , z1] = P(L, hw, 0);
      this.boxes.push(ph.addBox(x0, foot - 0.2, z0, x1, top, z1));
    }
    const wd = { J, kick, x, z, ux, uz, L, W, H, y0, cx: (x + ex) / 2, cz: (z + ez) / 2, r: L / 2 + W / 2 + 2 };
    this.wedges.push(wd);
    return wd;
  }

  /** Four flatbed trailers end to end across the gap, with boxes so a short jump stops on them. */
  trailers(J, mats) {
    const w = this.g.world, ph = w.physics, px = -J.uz, pz = J.ux;
    for (let k = 0; k < 4; k++) {
      const a = J.L + 12 + k * 6, cx = J.x + J.ux * a, cz = J.z + J.uz * a, gy = ph.h(cx, cz);
      const box = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.7, 12), mats.trailer);
      body.position.y = 1.35 + 1.0;
      const band = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.3, 12.02), mats.stripe);
      band.position.y = 1.4;
      box.add(body, band);
      for (const s of [-1, 1]) for (const f of [-3.8, -2.6]) {
        const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 12).rotateZ(Math.PI / 2), mats.tyre);
        tyre.position.set(s * 1.05, 0.5, f);
        box.add(tyre);
      }
      box.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
      box.position.set(cx, gy, cz);
      box.rotation.y = Math.atan2(px, pz);
      w.scene.add(box);
      const hx = Math.abs(px) * 6 + Math.abs(J.ux) * 1.25, hz = Math.abs(pz) * 6 + Math.abs(J.uz) * 1.25;
      ph.addBox(cx - hx, gy, cz - hz, cx + hx, gy + 3.7, cz + hz);
    }
  }

  /** Round hay bales in a stack between the ramps. */
  bales(J, mats) {
    const w = this.g.world, ph = w.physics, px = -J.uz, pz = J.ux, geo = new THREE.CylinderGeometry(0.9, 0.9, 1.3, 16).rotateZ(Math.PI / 2);
    const mid = J.L + J.land.d / 2;
    for (let row = -1; row <= 1; row++) {
      for (let k = -2; k <= 2; k++) {
        const a = mid + row * 2, c = k * 1.4, cx = J.x + J.ux * a + px * c, cz = J.z + J.uz * a + pz * c, gy = ph.h(cx, cz);
        for (let up = 0; up < (row === 0 ? 2 : 1); up++) {
          const b = new THREE.Mesh(geo, mats.bale);
          b.position.set(cx, gy + 0.9 + up * 1.7, cz);
          b.rotation.y = Math.atan2(px, pz) + Math.PI / 2;
          b.castShadow = b.receiveShadow = true;
          w.scene.add(b);
        }
      }
      const a = mid + row * 2, cx = J.x + J.ux * a, cz = J.z + J.uz * a, gy = ph.h(cx, cz), hx = Math.abs(px) * 3.6 + Math.abs(J.ux) * 0.9, hz = Math.abs(pz) * 3.6 + Math.abs(J.uz) * 0.9;
      ph.addBox(cx - hx, gy, cz - hz, cx + hx, gy + (row === 0 ? 3.5 : 1.8), cz + hz);
    }
  }

  /** The ramp surface under (x, z), as { wd, y, a }, or null. */
  under(x, z) {
    let best = null;
    for (const wd of this.wedges) {
      if (Math.abs(x - wd.cx) > wd.r || Math.abs(z - wd.cz) > wd.r) continue;
      const dx = x - wd.x, dz = z - wd.z, a = dx * wd.ux + dz * wd.uz, c = dx * -wd.uz + dz * wd.ux;
      if (a < 0 || a > wd.L || Math.abs(c) > wd.W / 2) continue;
      const y = wd.y0 + (wd.H * a) / wd.L;
      if (!best || y > best.y) best = { wd, y, a };
    }
    return best;
  }

  // ---------------------------------------------------------------- every frame
  update(dt, t, input) {
    const g = this.g, v = g.vehicle, car = v && g.fleet.cars.includes(v) ? v : null;
    const walking = !v;
    if (walking !== this.solid) {
      this.solid = walking;
      for (const b of this.boxes) b.off = !walking;
    }
    if (this.air) this.fly(dt, car, input);
    else if (car) this.drive(car, dt);
    else this.on = null;
    if (car) this.prev.copy(car.pos);
    if (this.show > 0 && (this.show -= dt / Math.max(g.rate, 0.05)) <= 0 && !this.air) this.el.classList.remove('on');
  }

  /** Hold a car to the ramp it is on, push it back from a ramp's side, and send it off the lip. */
  drive(car, dt) {
    const s = this.under(car.pos.x, car.pos.z);
    if (s) {
      if (this.on === s.wd || s.y - car.pos.y < 0.7) {
        car.pos.y = s.y;
        const wd = s.wd, slope = wd.H / wd.L, fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
        car.group.rotation.set(-Math.atan(slope * (wd.ux * fx + wd.uz * fz)), car.yaw, Math.atan(slope * (wd.ux * fz - wd.uz * fx)));
        car.grounded = true;
        this.on = s.wd;
      } else {
        // into the side or the high end: it is a wall
        car.pos.x = this.prev.x;
        car.pos.z = this.prev.z;
        car.vx *= -0.25;
        car.vz *= -0.25;
        car.bump = Math.max(car.bump, 0.6);
      }
      return;
    }
    const wd = this.on;
    this.on = null;
    if (!wd) return;
    // it has just come off the high end of the ramp it was on
    const a = (car.pos.x - wd.x) * wd.ux + (car.pos.z - wd.z) * wd.uz, along = car.vx * wd.ux + car.vz * wd.uz;
    if (a >= wd.L - 0.05 && along > 4) this.launch(car, wd, along);
  }

  launch(car, wd, along) {
    const g = this.g, J = wd.J, lipY = wd.y0 + wd.H, kmh = car.kmh;
    const f = (this.air = {
      car, J, x: car.pos.x, y: lipY, z: car.pos.z, vx: car.vx, vz: car.vz, vy: along * (wd.H / wd.L) * 1.06,
      from: new THREE.Vector3(car.pos.x, lipY, car.pos.z), top: 0, spin: 0, turn: 0, yaw: car.yaw, t: 0,
      stunt: wd.kick && kmh >= J.kmh * 0.8, crashed: false, real: performance.now(),
    });
    car.pos.y = lipY;
    if (!f.stunt) return;
    if (g.rate === 1) { g.rate = this.rate = SLOW; f.slowed = true; }
    this.shoot(f);
    this.$.k.textContent = `Stunt jump · ${this.cleared} of ${JUMPS.length} cleared`;
    this.$.name.textContent = J.name;
    this.$.won.textContent = '';
    this.$.won.classList.remove('bad');
    this.el.classList.add('on');
    this.bars.classList.add('on');
    g.audio.whoosh?.();
  }

  /** Carry the car through the air: gravity, a turn in the air with the steering keys, walls, and the landing. */
  fly(dt, car, input) {
    const g = this.g, f = this.air, ph = g.world.physics;
    if (!car || car !== f.car) return this.end(f, 'out');
    f.t += dt;
    // A and D spin the car in the air
    const turn = input ? input.axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) : 0;
    f.turn = damp(f.turn, turn * 4.4, 5, dt);
    f.yaw += f.turn * dt;
    f.spin += Math.abs(f.turn * dt);
    f.vy -= G * dt;
    const nx = f.x + f.vx * dt, nz = f.z + f.vz * dt, ny = f.y + f.vy * dt;
    // a building or a rock face in the way stops the car dead and it drops
    _p.set(nx, ny, nz);
    const wall = ph.resolve(_p, 1.0, 1.3, 0.38) || ph.h(nx, nz) > ny + 1.4;
    if (wall) {
      if (!f.crashed) {
        f.crashed = true;
        g.audio.thud(0.9);
        g.rig.shake = Math.max(g.rig.shake, 0.4);
        g.combat.hitCar('own', car, 18);
      }
      f.vx *= -0.15;
      f.vz *= -0.15;
      if (ph.h(nx, nz) <= ny + 1.4) { f.x = _p.x; f.z = _p.z; }
    } else {
      f.x = nx;
      f.z = nz;
    }
    f.y = ny;
    const ramp = this.under(f.x, f.z), ground = Math.max(ph.groundAt(f.x, f.z, f.y + 0.3, 0.4), ramp ? ramp.y : -Infinity);
    f.top = Math.max(f.top, f.y - ground);
    car.pos.set(f.x, Math.max(f.y, ground), f.z);
    car.vx = f.vx;
    car.vz = f.vz;
    car.yaw = f.yaw;
    car.spin = 0;
    car.grounded = false;
    if (f.y > SEA + 0.5) car.inWater = false; // over water is not in it
    const vh = Math.hypot(f.vx, f.vz);
    car.group.rotation.set(clamp(-Math.atan2(f.vy, Math.max(vh, 1)) * 0.6, -0.6, 0.6), f.yaw, Math.sin(f.t * 2.2) * 0.04);
    // the slow motion lasts a few seconds of real time, then the world comes back to speed
    // (only while the speed is still the one set here: photo mode, say, may have stopped the world)
    if (f.slowed && g.rate === this.rate && g.rate < 1) {
      const real = (performance.now() - f.real) / 1000;
      if (real > SLOW_FOR) g.rate = this.rate = Math.min(1, g.rate + (real - SLOW_FOR) * 0.08);
    }
    if (f.stunt) this.readout(f);
    if (f.y <= ground && f.vy < 0) {
      if (ramp) this.on = ramp.wd;
      this.land(f, car, ground);
    }
  }

  readout(f) {
    const d = Math.hypot(f.x - f.from.x, f.z - f.from.z);
    this.$.d.textContent = `${Math.round(d)} m`;
    this.$.h.textContent = `${Math.round(f.top)} m`;
    this.$.s.textContent = `${Math.round((f.spin * 180) / Math.PI / 10) * 10}°`;
  }

  land(f, car, ground) {
    const g = this.g, J = f.J, hit = -f.vy;
    car.pos.y = ground;
    car.vx = f.vx * 0.9;
    car.vz = f.vz * 0.9;
    car.yaw = f.yaw;
    g.audio.thud(clamp(hit / 18, 0.3, 1));
    g.rig.shake = Math.max(g.rig.shake, clamp(hit * 0.018, 0.08, 0.55));
    if (hit > 22) g.combat.hitCar('own', car, Math.min(35, (hit - 22) * 2.5));
    const facing = Math.abs(angleDelta(f.yaw, Math.atan2(f.vx, f.vz)));
    const clean = !f.crashed && (Math.hypot(f.vx, f.vz) < 4 || facing < 0.7);
    this.end(f, clean ? 'clean' : 'messy');
  }

  /** The flight is over: score it, pay for it, give the world its speed back. */
  end(f, how) {
    const g = this.g, J = f.J;
    this.air = null;
    if (f.slowed && g.rate === this.rate) g.rate = 1;
    if (!f.stunt) return;
    this.bars.classList.remove('on');
    this.cam.on = false;
    this.cam.hold = 0.9;
    this.cam.blend = 0.7;
    this.readout(f);
    const d = Math.hypot(f.x - f.from.x, f.z - f.from.z), drop = f.from.y - f.y;
    const made = how === 'clean' && (J.drop ? drop >= J.drop : d >= J.clear);
    const won = this.$.won;
    this.show = 4.2;
    if (how === 'out') { won.textContent = ''; this.el.classList.remove('on'); return; }
    if (!made) {
      won.classList.add('bad');
      won.textContent = f.crashed ? 'Crashed. Try it again.' : how === 'messy' ? 'Landed sideways. No score.' : J.drop ? 'Not far enough down. Try it again.' : `Short by ${Math.max(1, Math.round(J.clear - d))} m. Faster next time.`;
      return;
    }
    const spin = (f.spin * 180) / Math.PI, score = Math.round(d * 9 + f.top * 30 + Math.floor(spin / 90) * 120 + (J.drop ? drop * 10 : 0));
    const first = !this.done[J.id];
    this.done[J.id] = true;
    if (!(score <= (this.best[J.id] || 0))) this.best[J.id] = score;
    g.life.money += score + (first ? J.pay : 0);
    g.life.add?.('mood', 6);
    g.audio.chime(true);
    won.classList.remove('bad');
    won.textContent = first ? `Clean landing ${money(score)} · first time ${money(J.pay)} · ${this.cleared} of ${JUMPS.length} jumps` : `Clean landing ${money(score)}`;
    if (first && this.cleared === JUMPS.length) setTimeout(() => g.hud.banner('Every jump cleared', `All ${JUMPS.length} stunt jumps in all three regions`), 2500);
    if (g.canSave && !g.jobs.active && !g.heat.level) g.save?.();
  }

  // ---------------------------------------------------------------- the camera
  /** Choose where the camera stands for this flight: off to one side of the highest point, or by the landing for a long one. */
  shoot(f) {
    const g = this.g, ph = g.world.physics, c = this.cam;
    // where it will go, near enough
    let x = f.x, y = f.y, z = f.z, vy = f.vy, top = { x, y, z }, t = 0;
    while (t < 8) {
      t += 1 / 30;
      vy -= G / 30;
      x += f.vx / 30;
      z += f.vz / 30;
      y += vy / 30;
      if (y > top.y) top = { x, y, z };
      if (y < ph.groundAt(x, z, y + 0.3, 0.4) && vy < 0) break;
    }
    const vh = Math.hypot(f.vx, f.vz) || 1, dx = f.vx / vh, dz = f.vz / vh, far = Math.hypot(x - f.x, z - f.z);
    const tryAt = (px, py, pz, aimX, aimY, aimZ) => {
      const gy = Math.max(ph.h(px, pz), SEA) + 1.6;
      _p.set(px, Math.max(py, gy), pz);
      _q.set(aimX - _p.x, aimY - _p.y, aimZ - _p.z);
      const len = _q.length();
      _q.normalize();
      return ph.raycast(_p.x, _p.y, _p.z, _q.x, _q.y, _q.z, len) >= len - 1.5 ? _p.clone() : null;
    };
    const side = 14 + far * 0.18, s0 = (this.flip = !this.flip) ? 1 : -1;
    let at = null;
    if (far > 70) at = tryAt(x + dx * 18 - dz * 12 * s0, y + 3, z + dz * 18 + dx * 12 * s0, top.x, top.y, top.z);
    for (const s of [s0, -s0]) at ||= tryAt(top.x - dz * side * s - dx * 6, top.y - 1 + far * 0.04, top.z + dx * side * s - dz * 6, top.x, top.y, top.z);
    c.on = true;
    c.lastD = Infinity;
    c.chase = !at;
    c.pos.copy(at || f.from);
    c.hold = 0;
    c.blend = 0;
  }

  /** Runs after the camera rig each frame: while a stunt flies, the camera is ours. */
  film(dt) {
    const g = this.g, c = this.cam, cam = g.camera, f = this.air;
    if (g.camHeld && g.camHeld !== 'stunt') return; // a cutscene or photo mode has the camera
    const car = f ? f.car : g.vehicle && g.vehicle.pos ? g.vehicle : null;
    if (c.on && f && f.stunt) {
      _look.copy(f.car.pos);
      _look.y += 0.8;
      const d = c.pos.distanceTo(_look), away = d > (c.lastD ?? Infinity);
      c.lastD = d;
      if (c.chase || (d > 85 && away)) {
        c.chase = true;
        const vh = Math.hypot(f.vx, f.vz) || 1;
        _p.set(_look.x - (f.vx / vh) * 10, _look.y + 3.2, _look.z - (f.vz / vh) * 10);
        c.pos.lerp(_p, 1 - Math.exp(-6 * dt / Math.max(g.rate, 0.05)));
      }
      cam.position.copy(c.pos);
      cam.lookAt(_look);
      // a long lens from far off, so the car stays a good size in the frame
      cam.fov = clamp((2 * Math.atan(14 / Math.max(c.pos.distanceTo(_look), 1)) * 180) / Math.PI, 20, 55);
      cam.updateProjectionMatrix();
      c.last.copy(cam.position);
      g.camHeld = 'stunt';
      return;
    }
    // just landed: keep the shot a moment, then glide back to the usual camera
    const real = dt / Math.max(g.rate, 0.05);
    if (c.hold > 0 && car) {
      c.hold -= real;
      _look.copy(car.pos);
      _look.y += 0.8;
      cam.position.copy(c.last);
      cam.lookAt(_look);
      g.camHeld = 'stunt';
      return;
    }
    if (c.blend > 0 && car) {
      c.blend -= real;
      const k = ease(clamp(1 - c.blend / 0.7, 0, 1));
      _look.copy(car.pos);
      _look.y += 0.8;
      cam.position.lerpVectors(c.last, cam.position, k);
      cam.lookAt(_look);
      if (c.blend <= 0 && g.camHeld === 'stunt') g.camHeld = null;
      return;
    }
    if (g.camHeld === 'stunt') g.camHeld = null;
  }
}
