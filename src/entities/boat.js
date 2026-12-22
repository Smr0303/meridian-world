import * as THREE from 'three';
import { Builder } from '../core/builder.js';
import { clamp, damp } from '../core/util.js';
import { SEA } from '../world/layout.js';
import { SPECS, buildJetski } from './jetski.js';

const _p = new THREE.Vector3();

function buildBoat(materials, color, trim) {
  const group = new THREE.Group(), hull = new THREE.Group();
  group.add(hull);
  const b = new Builder(null, materials, { chunked: false });
  // the hull: a pointed plan pulled up into a tub, then a deck with a well cut out of it for the crew
  const plan = [[0, 3.5], [0.62, 2.5], [1.02, 1.2], [1.18, -0.4], [1.12, -2.7], [-1.12, -2.7], [-1.18, -0.4], [-1.02, 1.2], [-0.62, 2.5]];
  const solid = (pts, y0, y1, c, mat) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: y1 - y0, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    b.geom(g, 0, y0, 0, c, { mat });
  };
  solid(plan, -0.45, 0.42, color, 'paint');
  solid(plan.map(([x, z]) => [x * 1.03, z * 1.01]), 0.16, 0.26, trim, 'paint');
  solid([[0, 3.3], [0.56, 2.4], [0.94, 1.3], [0.94, 1.0], [-0.94, 1.0], [-0.94, 1.3], [-0.56, 2.4]], 0.42, 0.5, 0xe9e4d8, 'paint'); // foredeck
  b.box(0, 0.1, -0.85, 1.9, 0.04, 3.5, 0x9a7650); // cockpit sole
  for (const sx of [-1.06, 1.06]) b.box(sx, 0.42, -0.85, 0.2, 0.09, 3.6, 0xe9e4d8, { mat: 'paint' });
  b.box(0, 0.42, -2.6, 2.3, 0.09, 0.22, 0xe9e4d8, { mat: 'paint' });
  // screen, dash and wheel
  b.box(0, 0.5, 0.92, 1.9, 0.5, 0.04, 0xbfe0ee, { mat: 'glass', rot: [-0.5, 0, 0] });
  b.box(0, 0.14, 0.86, 1.86, 0.34, 0.3, 0x23262b);
  b.geom(new THREE.TorusGeometry(0.16, 0.022, 6, 14), 0.42, 0.62, 0.66, 0x17191d, { rot: [-0.5, 0, 0] });
  // two seats forward, a bench aft
  for (const sx of [-0.42, 0.42]) {
    b.box(sx, 0.14, -0.1, 0.56, 0.3, 0.52, 0xf4f1ea);
    b.box(sx, 0.44, -0.4, 0.56, 0.5, 0.12, 0xf4f1ea, { rot: [-0.14, 0, 0] });
  }
  b.box(0, 0.14, -2.1, 1.8, 0.3, 0.5, 0xf4f1ea);
  // outboard
  b.box(0, 0.1, -2.95, 0.46, 0.74, 0.5, 0x17191d, { mat: 'gloss' });
  b.box(0, -0.5, -3.0, 0.1, 0.62, 0.2, 0x23262b);
  b.box(0, 0.84, -2.95, 0.5, 0.05, 0.56, trim, { mat: 'paint' });
  // rail and lights
  for (const sx of [-0.5, 0.5]) b.cyl(sx, 0.5, 2.3, 0.02, 0.28, 0xc9ced6, { seg: 6, mat: 'metal' });
  b.box(0, 0.78, 2.3, 1.04, 0.03, 0.03, 0xc9ced6, { mat: 'metal' });
  b.box(0, 0.5, 3.2, 0.12, 0.08, 0.1, 0xffffff, { mat: 'headlight' });
  b.build(hull);
  const seat = new THREE.Group();
  seat.position.set(0.42, 0.34, -0.2);
  hull.add(seat);
  return { group, hull, seat };
}

/**
 * A speedboat, or with `style: 'jetski'` a jet ski (see SPECS in jetski.js). W/S throttle, A/D helm.
 * It planes at speed, slides a little in a turn, and takes the ground wherever the water runs out.
 */
export class Boat {
  constructor(world, x, z, yaw, { color = 0xf4f1ea, trim = 0x1f4e8c, name, style = 'boat' } = {}) {
    const S = (this.S = SPECS[style]);
    Object.assign(this, style === 'jetski' ? buildJetski(world.materials, color, trim) : buildBoat(world.materials, color, trim));
    this.world = world;
    this.kind = 'boat';
    this.style = style;
    this.pose = S.pose;
    this.name = name || S.name;
    this.pos = this.group.position;
    this.pos.set(x, SEA, z);
    this.yaw = yaw;
    this.home = { x, z, yaw };
    this.vx = this.vz = this.speed = this.spin = this.accel = 0;
    this.aground = 0;
    this.hp = this.full = S.hp;
    this.sinking = 0; // seconds left afloat once holed
    this.down = 0; // seconds until a new one lies at the mooring
    this.phase = Math.random() * 6;
    this.group.rotation.y = yaw;
    world.scene.add(this.group);
  }

  get kmh() {
    return Math.hypot(this.vx, this.vz) * 3.6;
  }

  reset() {
    this.pos.set(this.home.x, SEA, this.home.z);
    this.yaw = this.home.yaw;
    this.vx = this.vz = this.speed = this.spin = 0;
    this.hp = this.full;
    this.sinking = this.down = 0;
    this.group.visible = true;
    this.hull.rotation.set(0, 0, 0);
  }

  /** Damage to the hull. Returns true when this is what sinks her. */
  hit(damage) {
    if (this.sinking > 0 || this.down > 0) return false;
    this.hp -= damage;
    if (this.hp > 0) return false;
    this.sinking = 5;
    return true;
  }

  /** A box in the boat's own frame for bullets to strike: half width, half length, bottom, top. */
  get box() {
    return this.S.box;
  }

  /** The highest ground under the hull if it lay at (x, z) heading `yaw`. */
  shoal(x, z, yaw) {
    const h = this.world.physics.h, s = Math.sin(yaw), c = Math.cos(yaw), [f, a, w] = this.S.reach;
    return Math.max(h(x + s * f, z + c * f), h(x, z), h(x - s * a, z - c * a), h(x + c * w, z - s * w), h(x - c * w, z + s * w));
  }

  /**
   * keys: the input to steer by, or null to drift. aboard: someone is at the helm. t: the clock.
   * ctl: { gas, turn } from whoever else is driving her, used instead of the keys.
   */
  update(dt, keys, aboard, t, ctl = null) {
    const ph = this.world.physics, fx0 = this.world.fx, S = this.S, TOP = S.top;
    if (this.down > 0) {
      // gone to the bottom: after a while a new one lies at the mooring
      if ((this.down -= dt) <= 0 && !this.lost) this.reset();
      return;
    }
    if (this.sinking > 0) {
      // holed and burning: she settles by the stern and goes under
      this.sinking -= dt;
      this.vx *= Math.max(0, 1 - 2 * dt);
      this.vz *= Math.max(0, 1 - 2 * dt);
      this.pos.x += this.vx * dt;
      this.pos.z += this.vz * dt;
      this.pos.y -= 0.34 * dt;
      this.hull.rotation.x = damp(this.hull.rotation.x, -0.5, 0.8, dt);
      this.hull.rotation.z = damp(this.hull.rotation.z, 0.3, 0.6, dt);
      if (fx0) fx0.fire(this.pos.x, this.pos.y + 0.6, this.pos.z, 1.2);
      if (this.sinking <= 0) {
        this.group.visible = false;
        this.down = 30;
        this.speed = 0;
      }
      return;
    }
    const gas = ctl ? ctl.gas : keys ? keys.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) : 0;
    const turn = ctl ? ctl.turn : keys ? keys.axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) : 0;
    aboard ||= !!ctl;
    if (fx0 && this.hp < this.full * 0.5 && Math.random() < 10 * dt) {
      const dark = this.hp < this.full * 0.25 ? 0.18 : 0.6;
      fx0.emit({ x: this.pos.x - Math.sin(this.yaw) * 2.6, y: this.pos.y + 0.9, z: this.pos.z - Math.cos(this.yaw) * 2.6, vx: (Math.random() - 0.5) * 0.6, vy: 1.2 + Math.random(), vz: (Math.random() - 0.5) * 0.6, life: 1.4 + Math.random(), size: 0.7, grow: 2, r: dark, g: dark, b: dark, a: 0.45, drag: 1, lift: 0.9 });
    }
    let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let vf = this.vx * fx + this.vz * fz, vl = this.vx * fz - this.vz * fx;
    const before = vf;
    if (gas > 0) vf += S.push * (1 - (Math.max(vf, 0) / TOP) ** 2) * dt;
    else if (gas < 0) vf += (vf > 0.5 ? -10 : -3.2 * (1 + vf / 6)) * dt;
    // the water takes speed off quickly once the throttle is shut, and resists going sideways
    vf -= vf * (gas ? 0.1 : aboard ? 0.5 : 1.4) * dt;
    if (!gas && Math.abs(vf) < 0.1) vf = 0;
    vl -= vl * S.slip * dt;
    this.accel = damp(this.accel, (vf - before) / Math.max(dt, 1e-4), 5, dt);
    // a rudder only bites with way on
    this.spin = damp(this.spin, turn * clamp(vf / 7, -1, 1) * S.turn, S.grip, dt);
    this.yaw += this.spin * dt;
    this.vx = fx * vf + fz * vl;
    this.vz = fz * vf - fx * vl;
    const x0 = this.pos.x, z0 = this.pos.z, was = this.shoal(x0, z0, this.yaw);
    let x = x0 + this.vx * dt, z = z0 + this.vz * dt;
    // piles, quays and anything else that stands in the water
    fx = Math.sin(this.yaw);
    fz = Math.cos(this.yaw);
    let hit = false, nx = 0, nz = 0;
    for (const k of S.probes) {
      _p.set(x + fx * k, SEA - 0.3, z + fz * k);
      const bx = _p.x, bz = _p.z;
      if (ph.resolve(_p, S.radius, 1.5, 0.25)) { hit = true; nx += _p.x - bx; nz += _p.z - bz; }
    }
    if (hit) {
      x += nx / 2;
      z += nz / 2;
      const k = Math.max(0, 1 - 4 * dt);
      this.vx *= k;
      this.vz *= k;
    }
    // where the bottom comes up she stops, but can always back off toward deeper water
    const now = this.shoal(x, z, this.yaw);
    if (now > SEA - S.draft && now >= was - 0.001) {
      x = x0;
      z = z0;
      this.vx *= Math.max(0, 1 - 9 * dt);
      this.vz *= Math.max(0, 1 - 9 * dt);
      this.aground = 0.6;
    } else if (this.aground > 0) this.aground -= dt;
    this.pos.x = x;
    this.pos.z = z;
    this.speed = this.vx * fx + this.vz * fz;

    // attitude: bow up as she climbs onto the plane, heel into the turn, and a little chop
    // a jet ski skips over the chop where a hull would cut through it
    const ski = this.style === 'jetski', plane = clamp(Math.abs(this.speed) / TOP, 0, 1);
    const chop = (Math.sin(t * 9.5 + this.phase) * 0.035 + (ski ? Math.max(0, Math.sin(t * 4.3 + this.phase)) ** 6 * 0.16 : 0)) * plane;
    this.pos.y = SEA + 0.02 + Math.sin(t * 1.6 + this.phase) * 0.045 + plane * (ski ? 0.1 : 0.14) + chop;
    this.group.rotation.y = this.yaw;
    this.hull.rotation.x = damp(this.hull.rotation.x, -0.02 - clamp(this.accel, -4, 8) * 0.012 - Math.sin(plane * Math.PI) * 0.07 - plane * 0.035 + chop * (ski ? 1.4 : 0.7), 4, dt);
    this.hull.rotation.z = damp(this.hull.rotation.z, clamp(-this.spin * S.heel * (0.3 + plane), -S.heel - 0.06, S.heel + 0.06) + Math.sin(t * 1.1 + this.phase) * 0.02, ski ? 6 : 4, dt);

    // wake and spray
    const v = Math.abs(this.speed);
    if (fx0 && v > 1.5) {
      const n = v * dt * (ski ? 1.4 : 2.2), lx = fz, lz = -fx;
      for (let i = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); i > 0; i--) {
        const side = Math.random() < 0.5 ? 1 : -1, back = S.stern + Math.random() * 0.6;
        fx0.emit({ x: this.pos.x - fx * back + lx * side * (0.2 + Math.random() * 0.6), y: SEA + 0.1, z: this.pos.z - fz * back + lz * side * (0.2 + Math.random() * 0.6), vx: lx * side * (0.6 + plane * 1.6) - fx * v * 0.05, vy: 0.4 + Math.random() * 1.4 * plane, vz: lz * side * (0.6 + plane * 1.6) - fz * v * 0.05, life: 1.3 + Math.random() * 1.0, size: (0.8 + plane * 0.7) * (ski ? 0.55 : 1), grow: 1.3, r: 0.9, g: 0.95, b: 0.98, a: 0.5, drag: 2.2, lift: -1.0 });
        // the jet's plume: a rooster tail thrown up and back from the stern
        if (ski && plane > 0.2) fx0.emit({ x: this.pos.x - fx * 1.7, y: SEA + 0.3, z: this.pos.z - fz * 1.7, vx: fx * v * 0.55 - fx * (1.5 + plane * 2.5) + lx * (Math.random() - 0.5) * 1.2, vy: 2.5 + plane * 4 + Math.random() * 1.5, vz: fz * v * 0.55 - fz * (1.5 + plane * 2.5) + lz * (Math.random() - 0.5) * 1.2, life: 0.55 + Math.random() * 0.3, size: 0.2 + plane * 0.2, grow: 1.8, r: 0.95, g: 0.98, b: 1.0, a: 0.4, drag: 1.5, lift: -9 });
        if (plane > 0.35 && Math.random() < 0.5) fx0.emit({ x: this.pos.x + fx * (1.0 + Math.random()) + lx * side * 0.95, y: SEA + 0.15, z: this.pos.z + fz * (1.0 + Math.random()) + lz * side * 0.95, vx: lx * side * (2.5 + Math.random() * 2) + fx * v * 0.3, vy: 1.5 + Math.random() * 2.2, vz: lz * side * (2.5 + Math.random() * 2) + fz * v * 0.3, life: 0.5 + Math.random() * 0.4, size: 0.3, grow: 1.2, r: 0.95, g: 0.98, b: 1.0, a: 0.5, drag: 1.4, lift: -6 });
      }
    }
  }

  /** Somewhere dry to step onto within a few metres, else the water alongside. */
  exit() {
    const ph = this.world.physics;
    let best = null, bd = Infinity;
    for (const R of [2.0, 2.8, 3.6, 4.4]) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * 6.283, x = this.pos.x + Math.cos(a) * R, z = this.pos.z + Math.sin(a) * R;
        const y = ph.groundAt(x, z, SEA + 3.2, 0.5);
        if (y < SEA + 0.25 || R >= bd) continue;
        if (ph.query(x - 0.35, z - 0.35, x + 0.35, z + 0.35).some((b) => b.y0 < y + 1.6 && b.y1 > y + 0.4)) continue;
        best = { x, z, y, yaw: Math.atan2(x - this.pos.x, z - this.pos.z) };
        bd = R;
      }
      if (best) return best;
    }
    const lx = Math.cos(this.yaw), lz = -Math.sin(this.yaw), out = this.S.out;
    return { x: this.pos.x + lx * out, z: this.pos.z + lz * out, y: SEA - 1.38, yaw: this.yaw };
  }

  /** Each frame while you are at the helm: the prompt, and getting out. */
  control(game, use, leave) {
    if (this.sinking > 0 || this.down > 0) {
      // she is going down under you: into the water
      const lx = Math.cos(this.yaw), lz = -Math.sin(this.yaw), out = this.S.out;
      game.hud.toast('She is going down. Swim for it.');
      return leave(this.pos.x + lx * out, this.pos.z + lz * out, this.yaw, SEA - 1.38);
    }
    const slow = Math.abs(this.speed) <= 4;
    game.hud.prompt(slow ? 'Step off' : null);
    if (!use || !slow) return;
    const e = this.exit();
    leave(e.x, e.z, e.yaw, e.y);
  }

  gauge() {
    return [Math.round(this.kmh), 'km/h', [[this.name, ''], [this.aground > 0 ? 'Aground' : this.kmh > 45 ? 'Planing' : 'Afloat', '']]];
  }

  engine() {
    if (this.style === 'jetski') return { gain: 0.04 + Math.min(0.05, Math.abs(this.accel) * 0.005), freq: 74 + this.kmh * 1.35, cutoff: 420 + this.kmh * 9 };
    return { gain: 0.045 + Math.min(0.05, Math.abs(this.accel) * 0.006), freq: 52 + this.kmh * 0.9, cutoff: 300 + this.kmh * 7 };
  }
}
