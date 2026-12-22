import * as THREE from 'three';
import { Builder } from '../core/builder.js';
import { clamp, damp, hdr, smoothstep } from '../core/util.js';
import { SEA, AIRPORT } from '../world/layout.js';
import { POOL } from '../world/props.js';

function lathe(profile, seg = 14) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  g.rotateX(Math.PI / 2); // spin axis becomes the length of the aircraft, nose toward +z
  return g;
}

/** A flat lifting surface from a plan outline of [span, aft] points on the +x side, mirrored for the other. */
function surface(b, outline, thick, x, y, z, color, o = {}) {
  for (const sx of [1, -1]) {
    const pts = outline.map(([px, pa]) => new THREE.Vector2(px * sx, pa));
    if (sx < 0) pts.reverse();
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: thick, bevelEnabled: false });
    g.translate(0, 0, -thick / 2);
    g.rotateX(-Math.PI / 2);
    b.geom(g, sx * x, y, z, color, { mat: o.mat || 'paint', rot: [0, 0, sx * (o.dihedral || 0)] });
  }
}

function fin(b, outline, thick, y, z, color) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([a, h]) => new THREE.Vector2(-a, h))), { depth: thick, bevelEnabled: false });
  g.translate(0, 0, -thick / 2);
  g.rotateY(-Math.PI / 2);
  b.geom(g, 0, y, z, color, { mat: 'paint' });
}

function buildLightPlane(materials, trim = 0xe2632a) {
  const g = new THREE.Group();
  const b = new Builder(null, materials, { chunked: false });
  const white = 0xf4f1ea, dark = 0x1c1f24, Y = 1.2;
  b.geom(lathe([[0.02, -3.7], [0.15, -3.3], [0.3, -2.1], [0.5, -0.7], [0.57, 0.4], [0.55, 1.4], [0.46, 2.2], [0.34, 2.62]]), 0, Y, 0, white, { mat: 'paint', scale: [0.92, 1.06, 1] });
  b.geom(lathe([[0.345, 2.6], [0.3, 2.78], [0.02, 3.12]], 10), 0, Y, 0, dark, { mat: 'paint' });
  for (const sx of [-1, 1]) b.box(sx * 0.5, Y - 0.04, -0.4, 0.03, 0.12, 4.2, trim);
  surface(b, [[0.3, -0.75], [4.9, -0.35], [5.05, 0.25], [4.9, 0.6], [0.3, 0.85]], 0.15, 0, Y - 0.42, 0.25, white, { dihedral: 0.07 });
  surface(b, [[0, -0.4], [1.7, -0.2], [1.75, 0.3], [0, 0.45]], 0.08, 0, Y + 0.12, -3.2, white);
  fin(b, [[-0.5, 0], [0.75, 0], [0.95, 1.35], [0.45, 1.4]], 0.09, Y + 0.12, -3.1, trim);
  for (const sx of [-1, 1]) b.box(sx * 4.75, Y - 0.1, 0.38, 0.5, 0.16, 0.9, trim, { mat: 'paint', rot: [0, 0, sx * 0.07] });
  // canopy and cockpit
  b.ball(0, Y + 0.42, 0.35, 0.5, 0xbfe2f0, { scale: [0.98, 0.78, 2.2], detail: 2, mat: 'glass' });
  b.box(0, Y + 0.1, 0.1, 0.5, 0.42, 0.12, 0x8a5a3c, { rot: [-0.2, 0, 0] });
  b.box(0, Y + 0.26, 1.25, 0.8, 0.12, 0.2, dark);
  // undercarriage
  const leg = (x, z, lean) => {
    b.cyl(x * 0.8, 0.3, z, 0.035, Y - 0.6, 0xc2c7cf, { seg: 6, mat: 'metal', rot: [0, 0, lean] });
    b.cyl(x, 0.16, z, 0.23, 0.14, dark, { seg: 12, rot: [0, 0, Math.PI / 2] });
  };
  leg(0, 2.0, 0);
  leg(1.25, -0.2, -0.45);
  leg(-1.25, -0.2, 0.45);
  // navigation lights
  b.ball(4.98, Y - 0.02, 0.4, 0.07, hdr(0xff3020, 3), { mat: 'glow', detail: 0 });
  b.ball(-4.98, Y - 0.02, 0.4, 0.07, hdr(0x30ff60, 3), { mat: 'glow', detail: 0 });
  b.ball(0, Y + 1.5, -3.75, 0.06, hdr(0xffffff, 3), { mat: 'glow', detail: 0 });
  b.geom(POOL, 0, 0.08, 9, hdr(0xfff0d2, 0.5), { mat: 'night', scale: [3.4, 1, 7] });
  b.build(g);
  const prop = new THREE.Group();
  prop.position.set(0, Y, 3.02);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.1, 0.035), new THREE.MeshStandardMaterial({ color: dark, roughness: 0.4 }));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.05, 24), new THREE.MeshBasicMaterial({ color: 0x9aa2ac, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  prop.add(blade, disc);
  g.add(prop);
  const seat = new THREE.Group();
  seat.position.set(0, Y - 0.38, 0.22);
  g.add(seat);
  return { g, prop, blade, disc, seat };
}

const STALL = 21, TAKEOFF = 27;

/**
 * A light aircraft. W/S throttle, A/D bank, arrows pitch.
 * `home` is the stand it starts on and is brought back to: { x, z, yaw }. `trim` is its stripe colour.
 */
export class Plane {
  constructor(world, home = AIRPORT.plane, trim = 0xe2632a) {
    Object.assign(this, buildLightPlane(world.materials, trim));
    this.world = world;
    this.home = home;
    this.pos = this.g.position;
    this.g.rotation.order = 'YXZ';
    this.flown = false;
    this.maxAlt = 0;
    world.scene.add(this.g);
    this.reset();
  }

  reset() {
    const p = this.home;
    this.pos.set(p.x, 0, p.z);
    this.yaw = p.yaw;
    this.pitch = 0;
    this.bank = 0;
    this.v = 0;
    this.throttle = 0;
    this.airborne = false;
    this.sink = 0;
    this.event = null;
    this.g.rotation.set(0, this.yaw, 0);
  }

  get kmh() { return this.v * 3.6; }
  get altitude() { return Math.max(0, this.pos.y - SEA); }

  update(dt, input) {
    const h = this.world.physics.h;
    const driven = !!input;
    const thr = driven ? input.axis(['KeyS'], ['KeyW']) : 0;
    const pull = driven ? input.axis(['ArrowUp'], ['ArrowDown']) : 0;
    const roll = driven ? input.axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) : 0;
    this.throttle = clamp(this.throttle + thr * 0.6 * dt, 0, 1);
    if (!driven) this.throttle = 0;
    const ground = Math.max(h(this.pos.x, this.pos.z), SEA);
    let v = this.v;
    v += (this.throttle * 10.5 - 0.0029 * v * v - 9.8 * Math.sin(this.pitch) * 0.75) * dt;

    if (!this.airborne) {
      const brake = !driven || input.down('Space');
      v -= (brake ? 11 : this.throttle > 0.02 ? 0.3 : 1.6) * dt;
      v = Math.max(0, v);
      this.yaw += (roll * clamp(v / 6, 0, 1) * 0.75 * dt) / (1 + v * 0.09); // nose-wheel steering fades with speed
      this.pitch = damp(this.pitch, pull > 0 && v > TAKEOFF - 6 ? 0.17 : 0, 2.2, dt);
      this.bank = damp(this.bank, 0, 6, dt);
      this.pos.x += Math.sin(this.yaw) * v * dt;
      this.pos.z += Math.cos(this.yaw) * v * dt;
      this.pos.y = ground;
      if (v > TAKEOFF && this.pitch > 0.09) {
        this.airborne = true;
        this.flown = true;
      }
      if (ground <= SEA + 0.05 && v > 1) this.event = 'ditched';
    } else {
      const auth = clamp(v / 26, 0.25, 1);
      this.pitch += pull * 0.8 * auth * dt;
      if (!pull) this.pitch = damp(this.pitch, 0.02, 0.35, dt);
      this.pitch = clamp(this.pitch, -1.0, 1.0);
      this.bank += roll * 1.5 * auth * dt;
      if (!roll) this.bank = damp(this.bank, 0, 1.1, dt);
      this.bank = clamp(this.bank, -1.15, 1.15);
      this.yaw += ((9.8 * Math.tan(this.bank)) / Math.max(v, 18)) * dt;
      const lift = smoothstep(STALL - 5, STALL + 4, v);
      if (lift < 1) this.pitch = damp(this.pitch, -0.45, 1.2 * (1 - lift), dt);
      v = Math.max(8, v);
      const cp = Math.cos(this.pitch);
      this.sink = Math.sin(this.pitch) * v - (1 - lift) * 16 - Math.abs(Math.sin(this.bank)) * 2.2;
      this.pos.x += Math.sin(this.yaw) * cp * v * dt;
      this.pos.z += Math.cos(this.yaw) * cp * v * dt;
      this.pos.y += this.sink * dt;
      this.pos.y = Math.min(this.pos.y, 1500);
      if (this.pos.y <= ground) {
        this.pos.y = ground;
        const gentle = this.sink > -7.5 && Math.abs(this.bank) < 0.4 && ground > SEA + 0.05;
        if (gentle) {
          this.airborne = false;
          this.event = 'landed';
        } else {
          this.event = ground <= SEA + 0.05 ? 'ditched' : 'crashed';
        }
      }
    }
    // buildings are solid to aircraft too
    const hits = this.world.physics.query(this.pos.x, this.pos.z, this.pos.x, this.pos.z);
    for (const b of hits) {
      if (b.y1 - b.y0 > 3 && this.pos.y + 1.2 > b.y0 && this.pos.y < b.y1) {
        if (this.airborne) this.event = 'crashed';
        else v = 0;
      }
    }
    this.v = v;
    // left to itself and wrecked, it is brought back to its stand after a while
    if (!driven && this.event && this.event !== 'landed') {
      if ((this.lost = (this.lost || 0) + dt) > 20) { this.lost = 0; this.reset(); }
    } else this.lost = 0;
    this.maxAlt = Math.max(this.maxAlt, this.altitude);
    this.g.rotation.set(-this.pitch, this.yaw, -this.bank);
    const spin = 4 + this.throttle * 60 + v * 0.5;
    this.prop.rotation.z += spin * dt;
    const blur = clamp((spin - 14) / 20, 0, 1);
    this.disc.material.opacity = blur * 0.28;
    this.blade.visible = blur < 0.9;
  }
}

function buildAirliner(materials) {
  const g = new THREE.Group();
  const b = new Builder(null, materials, { chunked: false });
  const white = 0xf4f2ee, trim = 0xe2632a, navy = 0x1b2a44, Y = 4.4;
  b.geom(lathe([[0.05, -19], [0.9, -17], [1.7, -12], [2.05, -6], [2.05, 11], [1.8, 15], [1.2, 17.6], [0.35, 19]], 18), 0, Y, 0, white, { mat: 'paint' });
  for (const sx of [-1, 1]) {
    b.box(sx * 2.03, Y + 0.45, 0, 0.06, 0.34, 25, navy);
    b.box(sx * 1.75, Y + 0.72, 16.3, 0.5, 0.42, 1.5, 0x10151c, { mat: 'darkglass', rot: [0, sx * -0.42, 0] });
  }
  b.box(0, Y - 1.95, 0, 1.6, 0.2, 27, trim);
  surface(b, [[1.6, -4.2], [17.5, 5.6], [17.5, 7.6], [1.6, 3.8]], 0.5, 0, Y - 1.1, 0, white, { dihedral: 0.1 });
  surface(b, [[0.8, -2.2], [6.4, 1.9], [6.4, 3.3], [0.8, 1.6]], 0.3, 0, Y + 0.5, -15.2, white, { dihedral: 0.08 });
  fin(b, [[-3.4, 0], [3.0, 0], [5.6, 7.0], [3.0, 7.0]], 0.4, Y + 1.6, -14.5, trim);
  for (const sx of [-1, 1]) {
    // engine: the cylinder is laid along the fuselage, so its base height is its centre minus half its length
    b.cyl(sx * 6.2, Y - 2.6 - 1.95, 2.0, 1.15, 3.9, 0xdfe2e6, { seg: 14, mat: 'paint', rot: [Math.PI / 2, 0, 0], top: 1.0 });
    b.cyl(sx * 6.2, Y - 2.66, 3.92, 0.95, 0.12, 0x15171b, { seg: 14, rot: [Math.PI / 2, 0, 0] });
    b.box(sx * 6.2, Y - 1.9, 1.2, 0.3, 0.9, 2.6, white, { mat: 'paint' });
    b.box(sx * 2.9, 0.5, -1.2, 0.4, Y - 2.2, 0.4, 0x8a8f96, { mat: 'metal' });
    b.cyl(sx * 2.9, 0.1, -1.2, 0.55, 0.9, 0x15171b, { seg: 12, rot: [0, 0, Math.PI / 2] });
    b.ball(sx * 17.6, Y + 0.7, -6.6, 0.16, hdr(sx > 0 ? 0xff3020 : 0x30ff60, 3.5), { mat: 'glow', detail: 0 });
  }
  b.box(0, 0.5, 14.5, 0.3, Y - 2.3, 0.3, 0x8a8f96, { mat: 'metal' });
  b.cyl(0, 0.15, 14.5, 0.45, 0.6, 0x15171b, { seg: 12, rot: [0, 0, Math.PI / 2] });
  b.ball(0, Y + 2.2, 2, 0.18, hdr(0xff3020, 4), { mat: 'glow', detail: 0 });
  b.geom(POOL, 0, 0.1, 34, hdr(0xfff0d2, 0.55), { mat: 'night', scale: [7, 1, 16] });
  b.build(g);
  return g;
}

/** Add a parked airliner to the static world. */
export function parkedAirliner(world, x, z, quarter) {
  const g = buildAirliner(world.materials);
  g.position.set(x, 0.06, z);
  g.rotation.y = (quarter * Math.PI) / 2;
  world.scene.add(g);
  world.physics.addBox(x - 3, 0, z - 19, x + 3, 7, z + 19);
}

/** A scheduled airliner flying one long circuit: takes off east, circles the island, lands from the east. */
export class Airliner {
  constructor(world) {
    this.g = buildAirliner(world.materials);
    this.g.rotation.order = 'YXZ';
    world.scene.add(this.g);
    const Z = AIRPORT.runway.z;
    const pts = [
      [640, 0, Z], [850, 0, Z], [1150, 38, Z], [1800, 230, 20], [2300, 400, -500], [1800, 520, -1350], [300, 560, -1650],
      [-1300, 540, -1350], [-1900, 470, -300], [-1600, 400, 800], [-300, 360, 1250], [1400, 300, 1300], [2700, 220, 900],
      [3000, 150, 300], [2500, 96, Z], [1700, 46, Z], [1180, 9, Z], [990, 0, Z], [800, 0, Z], [640, 0, Z],
    ].map(([x, y, z]) => new THREE.Vector3(x, y + 0.06, z));
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.curve.arcLengthDivisions = 800;
    this.len = this.curve.getLength();
    this.d = 0;
    this.hold = 6;
    this.yaw = Math.PI / 2;
    this.bank = 0;
    this.p = new THREE.Vector3();
    this.t = new THREE.Vector3();
    this.pos = this.g.position;
    this.place(0);
  }

  /** Begin the take-off roll now (used by the opening film). */
  depart() {
    this.d = 0;
    this.hold = 0;
    this.yaw = Math.PI / 2;
    this.bank = 0;
  }

  place(dt) {
    const u = clamp(this.d / this.len, 0, 1);
    this.curve.getPointAt(u, this.p);
    this.curve.getTangentAt(u, this.t);
    this.p.y = Math.max(this.p.y, 0.06);
    const yaw = Math.atan2(this.t.x, this.t.z);
    let dy = yaw - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    if (dt > 0) this.bank = damp(this.bank, clamp((dy / dt) * 6, -0.55, 0.55), 1.5, dt);
    this.yaw = yaw;
    const air = this.p.y > 0.5;
    const pitch = air ? Math.asin(clamp(this.t.y, -1, 1)) + 0.05 : this.d < 600 && this.v > 62 ? 0.12 : 0;
    this.g.position.copy(this.p);
    this.g.rotation.set(-pitch, yaw, -this.bank);
  }

  update(dt) {
    if (this.hold > 0) {
      // at the western end: turn round and wait for the next departure
      this.hold -= dt;
      this.g.rotation.y = damp(this.g.rotation.y, Math.PI / 2, 0.5, dt);
      if (this.hold <= 0) {
        this.d = 0;
        this.yaw = Math.PI / 2;
      }
      return;
    }
    const left = this.len - this.d;
    this.v = this.d < 420 ? Math.max(4, Math.sqrt(2 * 7 * this.d)) : left < 360 ? Math.max(4, Math.sqrt(2 * 5.5 * left)) : left < 3200 ? 68 : 96;
    this.d += this.v * dt;
    if (this.d >= this.len) {
      this.d = this.len;
      this.hold = 34;
      return;
    }
    this.place(dt);
  }
}
