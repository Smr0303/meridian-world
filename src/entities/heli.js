import * as THREE from 'three';
import { clamp, damp, lerp, hdr, canvasTex } from '../core/util.js';
import { SEA } from '../world/layout.js';

const _p = new THREE.Vector3();
const FAST = 48, CLIMB = 10, SINK = 9;

function buildHeli(color, trim) {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.25 });
  const stripe = new THREE.MeshStandardMaterial({ color: trim, roughness: 0.4, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.5 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc2c7cf, roughness: 0.3, metalness: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd0e0, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.32, depthWrite: false });
  const add = (geo, mat, x, y, z, parent = body) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = mat !== glass;
    if (mat === glass) m.userData.noAO = true;
    parent.add(m);
    return m;
  };
  const Y = 1.25; // the cabin's middle above the skids
  // cabin: a painted tub under a glass bubble, open enough to see who is flying
  add(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48).scale(1.02, 0.95, 1.75), paint, 0, Y, 0.25);
  add(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.53).scale(1.0, 0.95, 1.72), glass, 0, Y, 0.25).renderOrder = 4;
  add(new THREE.BoxGeometry(1.7, 0.06, 2.3), dark, 0, Y - 0.62, 0.2);
  add(new THREE.BoxGeometry(1.5, 1.25, 0.08), paint, 0, Y + 0.05, -1.05);
  add(new THREE.BoxGeometry(1.2, 0.3, 0.5), dark, 0, Y - 0.2, 1.25); // instrument panel
  for (const sx of [-0.42, 0.42]) {
    add(new THREE.BoxGeometry(0.5, 0.12, 0.5), dark, sx, Y - 0.5, 0.05);
    add(new THREE.BoxGeometry(0.5, 0.7, 0.1), dark, sx, Y - 0.14, -0.24);
  }
  add(new THREE.BoxGeometry(2.08, 0.16, 2.6), stripe, 0, Y - 0.2, 0.15);
  // engine housing, mast, boom and tail
  add(new THREE.BoxGeometry(1.1, 0.6, 1.9), paint, 0, Y + 0.95, -0.55);
  add(new THREE.CylinderGeometry(0.09, 0.09, 0.45, 8), steel, 0, Y + 1.45, -0.3);
  add(new THREE.CylinderGeometry(0.2, 0.34, 4.4, 10).rotateX(Math.PI / 2), paint, 0, Y + 0.55, -3.5);
  add(new THREE.BoxGeometry(0.09, 1.25, 0.75), stripe, 0, Y + 1.05, -5.5).rotation.x = -0.35;
  add(new THREE.BoxGeometry(1.5, 0.06, 0.42), paint, 0, Y + 0.6, -5.0);
  // skids
  for (const sx of [-0.95, 0.95]) {
    add(new THREE.CylinderGeometry(0.05, 0.05, 3.3, 6).rotateX(Math.PI / 2), steel, sx, 0.05, 0.25);
    for (const sz of [-0.6, 1.1]) add(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 6), steel, sx * 0.9, 0.36, sz).rotation.z = sx > 0 ? 0.28 : -0.28;
  }
  const rotor = new THREE.Group();
  rotor.position.set(0, Y + 1.7, -0.3);
  body.add(rotor);
  for (const ry of [0, Math.PI / 2]) add(new THREE.BoxGeometry(8.6, 0.05, 0.24), dark, 0, 0, 0, rotor).rotation.y = ry;
  const disc = add(new THREE.CircleGeometry(4.3, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x30343b, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), 0, 0.02, 0, rotor);
  disc.castShadow = false;
  disc.userData.noAO = true;
  const tail = add(new THREE.BoxGeometry(0.05, 1.35, 0.14), dark, 0.2, Y + 0.6, -5.55);
  const beacon = add(new THREE.SphereGeometry(0.1, 6, 5), new THREE.MeshBasicMaterial({ color: hdr(0xff2a1a, 4) }), 0, Y - 0.75, 0.6);
  beacon.castShadow = false;
  const seat = new THREE.Group();
  seat.position.set(0.42, Y - 0.56, -0.02);
  body.add(seat);
  return { group: g, body, rotorHub: rotor, disc, tail, beacon, seat };
}

let padTex = null;
/** A painted circle with an H in it, laid flat on the ground at (x, y, z). */
export function helipad(scene, x, y, z, yaw = 0, radius = 5) {
  padTex ||= canvasTex(256, 256, (c) => {
    c.clearRect(0, 0, 256, 256);
    c.fillStyle = '#3d4046';
    c.beginPath();
    c.arc(128, 128, 126, 0, 6.283);
    c.fill();
    c.strokeStyle = '#f2c230';
    c.lineWidth = 9;
    c.beginPath();
    c.arc(128, 128, 112, 0, 6.283);
    c.stroke();
    c.fillStyle = '#f4f1ea';
    c.font = '800 132px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('H', 128, 136);
  });
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 36).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: padTex, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  m.position.set(x, y + 0.03, z);
  m.rotation.y = yaw;
  m.receiveShadow = true;
  m.userData.noAO = true;
  scene.add(m);
  return m;
}

/**
 * A light helicopter. W/S fly forward and back, A/D turn, Space climbs, Shift or C descends,
 * left and right arrows slide sideways. Let go of everything and it holds a hover.
 */
export class Heli {
  constructor(world, x, z, yaw, { color = 0xf4f1ea, trim = 0x2a8f8a, name = 'Kestrel helicopter' } = {}) {
    Object.assign(this, buildHeli(color, trim));
    this.world = world;
    this.kind = 'heli';
    this.pose = 'drive';
    this.name = name;
    this.pos = this.group.position;
    this.home = { x, z, yaw };
    this.group.rotation.order = 'YXZ';
    world.scene.add(this.group);
    this.reset();
  }

  reset() {
    const ph = this.world.physics, h = this.home;
    this.pos.set(h.x, ph.groundAt(h.x, h.z, ph.h(h.x, h.z) + 1.2, 0.6), h.z);
    this.yaw = h.yaw;
    this.vf = this.vl = this.vy = this.spin = this.speed = 0;
    this.rotor = 0; // 0 stopped, 1 at flying speed
    this.landed = true;
    this.hp = this.full = 240;
    this.shot = false; // brought down by gunfire: the rotor has gone and it is falling
    this.event = null;
    this.tilt = this.bank = 0;
    this.down = 0;
    this.group.visible = true;
    this.group.rotation.set(0, this.yaw, 0);
  }

  get kmh() {
    return Math.hypot(this.vf, this.vl) * 3.6;
  }
  get altitude() {
    return Math.max(0, this.pos.y - Math.max(this.world.physics.h(this.pos.x, this.pos.z), SEA));
  }

  hurt(damage) {
    this.hp -= damage;
    if (this.hp <= 0 && !this.event) this.event = 'wrecked';
  }

  /** Damage from bullets and blasts. Returns true when this is what brings it down. */
  hit(damage) {
    if (this.down > 0 || this.shot) return false;
    this.hp -= damage;
    if (this.hp > 0) return false;
    this.shot = true;
    if (this.landed) this.event ||= 'wrecked';
    return true;
  }

  /** keys: the input to fly by, or null. aboard: a pilot is in the seat (hands off means hover). */
  update(dt, keys, aboard, t) {
    const ph = this.world.physics, p = this.pos;
    if (this.down > 0) {
      // burnt out: gone for a while, then a new one stands on the pad
      if ((this.down -= dt) <= 0) this.reset();
      return;
    }
    this.rotor = clamp(this.rotor + (this.shot ? -0.5 : aboard ? 0.42 : -0.22) * dt, 0, 1);
    const live = this.rotor > 0.92 && !this.shot;
    if (this.shot && !this.landed && this.world.fx) this.world.fx.fire(p.x, p.y + 1.6, p.z, 2);
    const fwd = keys ? keys.axis(['KeyS'], ['KeyW']) : 0, turn = keys ? keys.axis(['KeyD'], ['KeyA']) : 0;
    const side = keys ? keys.axis(['ArrowRight'], ['ArrowLeft']) : 0;
    const up = keys ? (keys.down('Space', 'ArrowUp') ? 1 : 0) - (keys.down('ShiftLeft', 'ShiftRight', 'KeyC', 'ArrowDown') ? 1 : 0) : 0;
    if (this.landed) {
      this.vf = this.vl = this.vy = 0;
      this.spin = damp(this.spin, 0, 6, dt);
      if (live && up > 0) { this.landed = false; this.vy = 1.5; }
    }
    if (!this.landed) {
      if (live) {
        // close to the ground the air under the blades cushions the descent, so setting down is never a crash
        const agl = p.y - Math.max(ph.groundAt(p.x, p.z, p.y + 0.3, 0.6), SEA), soft = 1.5 + agl * 1.15;
        this.vy = damp(this.vy, up > 0 ? CLIMB : up < 0 ? -Math.min(SINK, soft) : 0, 2.4, dt);
        if (this.vy < -soft) this.vy = damp(this.vy, -soft, 7, dt);
      } else this.vy -= 9.8 * (1 - this.rotor * 0.75) * dt; // no pilot, or the blades are still winding down
      const want = live ? (fwd > 0 ? FAST : fwd < 0 ? -14 : 0) : this.vf;
      const before = this.vf;
      this.vf = damp(this.vf, want, fwd ? 0.75 : 0.95, dt);
      this.vl = damp(this.vl, live ? side * 11 : this.vl, 1.7, dt);
      this.spin = this.shot ? damp(this.spin, 4.5, 1.5, dt) : damp(this.spin, live ? turn * lerp(1.3, 0.75, Math.min(1, Math.abs(this.vf) / FAST)) : 0, 4, dt);
      this.yaw += this.spin * dt;
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      p.x += (fx * this.vf + fz * this.vl) * dt;
      p.z += (fz * this.vf - fx * this.vl) * dt;
      p.y = Math.min(p.y + this.vy * dt, 900);
      const hs = Math.hypot(this.vf, this.vl);
      // walls
      _p.copy(p);
      if (ph.resolve(_p, 2.1, 2.6, 0.6)) {
        p.x = _p.x;
        p.z = _p.z;
        if (hs > 9) this.hurt((hs - 9) * 60 * dt + 4);
        const k = Math.max(0, 1 - 5 * dt);
        this.vf *= k;
        this.vl *= k;
      }
      // the ground, a roof, the sea
      const g = ph.groundAt(p.x, p.z, p.y + 0.3, 0.6);
      if (ph.h(p.x, p.z) < SEA && p.y <= SEA + 0.25) this.event ||= 'ditched';
      else if (p.y <= g + 0.02 && this.vy <= 0) {
        const hard = -this.vy;
        if (this.shot) this.event ||= 'wrecked';
        else if (hard > 6.5 || hs > 12) this.hurt(Math.max(0, hard - 6.5) * 24 + Math.max(0, hs - 12) * 7);
        p.y = g;
        this.landed = true;
        this.vf = this.vl = this.vy = 0;
      }
      // attitude: nose down to go, banked into the turn
      const push = (this.vf - before) / Math.max(dt, 1e-4);
      this.tilt = damp(this.tilt, clamp(push * 0.02 + this.vf * 0.0045, -0.3, 0.4), 4, dt);
      this.bank = damp(this.bank, clamp(-this.spin * this.vf * 0.012 - this.vl * 0.022, -0.5, 0.5), 4, dt);
    } else {
      this.tilt = damp(this.tilt, 0, 6, dt);
      this.bank = damp(this.bank, 0, 6, dt);
    }
    this.speed = this.vf;
    this.group.rotation.set(this.tilt, this.yaw, this.bank);
    this.rotorHub.rotation.y += this.rotor * 34 * dt;
    this.tail.rotation.x += this.rotor * 44 * dt;
    this.disc.material.opacity = clamp((this.rotor - 0.35) * 0.4, 0, 0.2);
    this.beacon.visible = this.rotor > 0.05 && Math.floor(t * 2) % 2 === 0;
    if (this.hp < this.full * 0.45 && this.rotor > 0.1 && this.world.fx) this.world.fx.fire(p.x, p.y + 2.2, p.z - 0.6, 0.5);
    else if (this.hp < this.full * 0.7 && this.rotor > 0.1 && this.world.fx && Math.random() < 9 * dt) this.world.fx.emit({ x: p.x, y: p.y + 2.2, z: p.z, vy: 1, life: 1.2, size: 0.6, grow: 1.8, r: 0.6, g: 0.6, b: 0.6, a: 0.35, drag: 1, lift: 0.8 });
    // nobody flying it when it came to grief: it burns where it fell and a new one is delivered
    if (this.event && !aboard) this.burnOut();
  }

  burnOut() {
    const game = this.world.game, p = this.pos;
    this.event = null;
    this.world.fx.blast(p.x, p.y + 0.8, p.z, 1);
    game.audio.boom(clamp(1.15 - p.distanceTo(game.camera.position) / 160, 0.12, 1));
    this.group.visible = false;
    this.down = 25;
    this.rotor = 0;
  }

  /** Where to stand on getting out: beside it, on the same roof or ground. */
  exit() {
    const ph = this.world.physics, p = this.pos, lx = Math.cos(this.yaw), lz = -Math.sin(this.yaw);
    for (const [sx, sz] of [[lx * 2.7, lz * 2.7], [-lx * 2.7, -lz * 2.7], [lz * 3.4, -lx * 3.4]]) {
      const x = p.x + sx, z = p.z + sz, y = ph.groundAt(x, z, p.y + 0.4, 0.6);
      if (y < p.y - 2.2 || ph.h(x, z) < SEA) continue;
      if (ph.query(x - 0.35, z - 0.35, x + 0.35, z + 0.35).some((b) => b.y0 < y + 1.6 && b.y1 > y + 0.4)) continue;
      return { x, z, y, yaw: this.yaw };
    }
    return { x: p.x + lx * 1.4, z: p.z + lz * 1.4, y: p.y, yaw: this.yaw };
  }

  /** Each frame while you are flying it: the prompt, getting out (or jumping, high enough up), and what follows a bad landing. */
  control(game, use, leave) {
    const still = this.landed && Math.abs(this.spin) < 0.4;
    const high = !this.landed && !this.shot && this.altitude > 15 && !!game.parachute;
    game.hud.prompt(still ? 'Get out' : high ? 'Jump out with a parachute' : null);
    if (use && still) {
      const e = this.exit();
      return leave(e.x, e.z, e.yaw, e.y);
    }
    if (use && high) return game.parachute.bail(this);
    if (!this.event) return;
    const wet = this.event === 'ditched', p = this.pos;
    if (this.shot && !wet) {
      // shot out of the sky with you in it: you are thrown clear, and the blast does the rest
      const e = this.exit();
      leave(e.x, e.z, e.yaw, e.y);
      this.burnOut();
      return game.combat.hurtPlayer(55 + Math.random() * 25, p.x, p.z);
    }
    this.event = null;
    if (!wet) {
      this.world.fx.blast(p.x, p.y + 0.8, p.z, 1);
      game.audio.boom(0.9);
      game.rig.shake = Math.max(game.rig.shake, 0.4);
    }
    game.life.scene(wet ? 'Into the sea' : this.landed ? 'A hard landing' : 'Into a wall', 'The helicopter is back on its pad', 0, () => {
      this.reset();
      game.rig.snap(game.focus());
    });
  }

  gauge() {
    return [Math.round(this.kmh), 'km/h', [[this.name, ''], ['Altitude', Math.round(this.altitude) + ' m'], [this.rotor < 0.92 ? `Rotor ${Math.round(this.rotor * 100)}%` : this.landed ? 'Ready: Space to lift' : 'Flying', '']]];
  }

  engine() {
    return { gain: 0.02 + this.rotor * 0.045, freq: 54 + this.rotor * 58 + Math.abs(this.vf) * 0.3, cutoff: 300 + this.rotor * 500 };
  }
}
