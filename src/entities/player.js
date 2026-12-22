import * as THREE from 'three';
import { createCharacter, OUTFITS } from './character.js';
import { Ragdoll } from './ragdoll.js';
import { damp, dampAngle } from '../core/util.js';
import { SEA } from '../world/layout.js';

const HEIGHT = 1.76, RADIUS = 0.32, STEP = 0.5;
const ID = new THREE.Quaternion(), HIPS = new THREE.Vector3(0, 0.93, 0), HEAD = new THREE.Vector3(0, 0.72, 0);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _l = new THREE.Vector3();

// Poses the figure has no clip for, laid over the joints after its own update. `base` is the pose it updates in first.
// Free fall is belly to earth: back arched, arms out and bent, shins up. A dive sweeps the arms back. Under the canopy
// the hands are up on the steering toggles. On a jet ski you kneel on the saddle, leaning over the bars.
const EXTRA = {
  fall: { base: 'air', hipL: 0.34, hipR: 0.3, kneeL: 1.4, kneeR: 1.3, shL: -0.45, shR: -0.45, elL: -1.5, elR: -1.5, lean: -0.28, y: 0.93, spL: 1.2, spR: 1.2, head: -0.65 },
  dive: { base: 'air', hipL: 0.06, hipR: 0.04, kneeL: 0.2, kneeR: 0.16, shL: 0.3, shR: 0.3, elL: -0.12, elR: -0.12, lean: 0.04, y: 0.93, spL: 0.32, spR: 0.32, head: -0.95 },
  canopy: { base: 'air', hipL: -0.34, hipR: -0.2, kneeL: 0.38, kneeR: 0.26, shL: -2.75, shR: -2.75, elL: -0.42, elR: -0.42, lean: 0.06, y: 0.93, spL: 0.32, spR: 0.32, head: 0.1 },
  jetski: { base: 'drive', hipL: 0.1, hipR: 0.04, kneeL: 1.55, kneeR: 1.5, shL: -1.42, shR: -1.42, elL: -0.2, elR: -0.2, lean: 1.0, y: 0.47, spL: 0.22, spR: 0.22, head: -0.8 },
};
const XKEYS = ['hipL', 'hipR', 'kneeL', 'kneeR', 'shL', 'shR', 'elL', 'elR', 'lean', 'y', 'spL', 'spR', 'head'];
const G = 9.8; // gravity out of an aircraft: real, unlike the brisk 23 that keeps jumps on foot snappy

/**
 * The person you are. On foot it walks, runs, jumps, swims and sits; in a vehicle it rides along.
 * Out of an aircraft in flight it is in mode 'sky': free fall, then the canopy once `openChute()`
 * is called, until it touches down. Each touchdown leaves `touchdown` = { v, chute, wet } for
 * whoever deals with what the landing costs (game/parachute.js).
 */
export class Player {
  constructor(world) {
    this.world = world;
    this.outfit = 0;
    this.char = createCharacter({ skin: 0xc68e62, hair: 0x1a1512, sleeves: true, ...OUTFITS[0] });
    this.root = this.char.root;
    this.pos = this.root.position;
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.speed = 0;
    this.grounded = true;
    this.swimming = false;
    this.mode = 'foot'; // foot | seated | riding | busy | down
    this.pose = 'walk';
    this.armed = false; // gun in hand: you face where the camera looks
    this.heavy = false; // carrying something that slows you to a walk
    this.rise = 0; // seconds to lie where you were thrown before getting up; 0 when a fall is for good
    this.stage = 0; // 1 thrown and tumbling, 2 getting up
    this.clock = 0;
    this.aim = 0; // how far the gun is raised or lowered
    this.body = new THREE.Vector3(); // where you lie once you have fallen
    this.seat = null;
    this.walked = 0;
    this.chute = 0; // in the sky: 0 falling free, otherwise seconds since the canopy opened
    this.dive = 0; // in free fall, 0 spread out .. 1 head down
    this.turn = 0; // under the canopy, -1 .. 1 how hard you are steering
    this.touchdown = null;
    this.xk = null; // the joints of an EXTRA pose, as they are now
    world.scene.add(this.root);
  }

  /** Out of an aircraft: falling, carrying the velocity `vel` it had. */
  skydive(vel) {
    this.mode = 'sky';
    this.chute = 0;
    this.dive = 0;
    this.turn = 0;
    this.grounded = false;
    this.swimming = false;
    this.vel.copy(vel);
    this.touchdown = null;
  }

  /** Pull the canopy. Returns whether it opened. */
  openChute() {
    if (this.mode !== 'sky' || this.chute) return false;
    this.chute = 1e-4;
    return true;
  }

  teleport(x, z, yaw = this.yaw, y = null) {
    this.pos.set(x, y ?? this.world.physics.groundAt(x, z, 2), z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.root.rotation.set(0, yaw, 0);
  }

  sit(seat, yaw, exit) {
    this.mode = 'seated';
    this.seat = { exit: exit.clone() };
    this.pos.set(seat.x, seat.y - 0.38, seat.z);
    this.yaw = yaw;
    this.vel.set(0, 0, 0);
  }

  stand() {
    if (this.mode !== 'seated') return;
    this.mode = 'foot';
    this.teleport(this.seat.exit.x, this.seat.exit.z, this.yaw);
    this.seat = null;
  }

  /** Ride inside a vehicle: the figure becomes a child of `anchor`. */
  mount(anchor, pose) {
    anchor.add(this.root);
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.mode = 'riding';
    this.pose = pose;
    this.root.visible = true;
  }

  dismount(x, z, yaw, y = null) {
    this.world.scene.add(this.root);
    this.mode = 'foot';
    this.root.visible = true;
    this.teleport(x, z, yaw, y);
  }

  /** Knocked off your feet for good: the body goes limp. */
  fall(vel, push, at) {
    if (!this.rag) this.rag = new Ragdoll(this.char, this.world.physics);
    this.rag.start(vel, push, at);
    this.mode = 'down';
    this.speed = 0;
    this.rise = 0;
    this.stage = 1;
    this.body.copy(this.pos);
  }

  /** Thrown, but not finished: you tumble, lie there for `lie` seconds, then get up and can go on. */
  tumble(vel, push, at, lie = 1.4) {
    this.fall(vel, push, at);
    this.rise = lie;
    this.clock = 0;
  }

  revive() {
    this.char.reset();
    this.rise = this.stage = 0;
    this.mode = 'foot';
    this.root.visible = true;
  }

  nextOutfit() {
    this.outfit = (this.outfit + 1) % OUTFITS.length;
    this.char.setOutfit(OUTFITS[this.outfit]);
  }

  update(dt, input, camYaw) {
    if (this.mode === 'down') {
      const c = this.char, root = this.root;
      this.clock += dt;
      if (this.stage === 1) {
        this.rag.step(dt);
        this.rag.centre(this.body).y -= 0.9;
        if (!this.rise || ((!this.rag.asleep || this.clock < this.rise) && this.clock < 6)) return;
        // stand the figure's root where the body lies, without moving the body
        root.updateWorldMatrix(true, true);
        c.hips.getWorldPosition(_v);
        c.hips.getWorldQuaternion(_q);
        _l.set(1, 0, 0).applyQuaternion(_q);
        if (Math.hypot(_l.x, _l.z) > 0.3) this.yaw = Math.atan2(-_l.z, _l.x);
        this.pos.set(_v.x, this.world.physics.groundAt(_v.x, _v.z, _v.y + 0.3), _v.z);
        root.rotation.set(0, this.yaw, 0);
        root.updateMatrixWorld(true);
        c.hips.position.copy(root.worldToLocal(_v));
        c.hips.quaternion.copy(root.getWorldQuaternion(_r).invert().multiply(_q));
        this.stage = 2;
        this.clock = 0;
        return;
      }
      const k = 1 - Math.exp(-4.5 * dt);
      for (const j of [c.hips, c.chest, c.head, c.armL.a, c.armL.b, c.armR.a, c.armR.b, c.legL.a, c.legL.b, c.legR.a, c.legR.b]) j.quaternion.slerp(ID, k);
      c.hips.position.lerp(HIPS, k);
      c.head.position.lerp(HEAD, k);
      this.body.copy(this.pos);
      if (this.clock < 1.1) return;
      c.reset();
      this.mode = 'foot';
      this.rise = this.stage = 0;
      this.vel.set(0, 0, 0);
      this.grounded = true;
      return;
    }
    if (this.mode === 'sky') return this.sky(dt, input, camYaw);
    if (this.mode === 'riding') {
      if (EXTRA[this.pose]) return this.posed(dt, this.pose);
      this.xk = null;
      return this.char.update(dt, 0, this.pose);
    }
    if (this.mode === 'seated') {
      this.root.rotation.set(0, this.yaw, 0);
      this.char.update(dt, 0, 'sit');
      if (input && (input.axis(['KeyS'], ['KeyW']) || input.axis(['KeyA'], ['KeyD']) || input.hit('Space'))) this.stand();
      return;
    }
    if (this.mode === 'busy') return this.char.update(dt, 0, this.pose);
    this.xk = null;

    const ph = this.world.physics, p = this.pos;
    const mx = input ? input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) : 0;
    const mz = input ? input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) : 0;
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    let dx = fx * mz - fz * mx, dz = fz * mz + fx * mx;
    const len = Math.hypot(dx, dz);
    const sprint = input && input.down('ShiftLeft', 'ShiftRight');
    const armed = this.armed && !this.swimming;
    const top = (this.swimming ? 2.3 : sprint ? (armed ? 5.6 : 7.4) : 3.7) * (this.heavy && !this.swimming ? 0.5 : 1);
    if (len > 0) {
      dx /= len;
      dz /= len;
      if (!armed) this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 12, dt);
    }
    if (armed) this.yaw = dampAngle(this.yaw, camYaw, 20, dt);
    const grip = this.grounded || this.swimming ? 11 : 2.5;
    this.vel.x = damp(this.vel.x, dx * (len ? top : 0), grip, dt);
    this.vel.z = damp(this.vel.z, dz * (len ? top : 0), grip, dt);
    if (this.grounded && input && input.hit('Space')) {
      this.vel.y = 7.2;
      this.grounded = false;
    }
    this.vel.y -= 23 * dt;
    p.x += this.vel.x * dt;
    p.z += this.vel.z * dt;
    p.y += this.vel.y * dt;

    const was = this.grounded;
    ph.resolve(p, RADIUS, HEIGHT, STEP);
    const ground = ph.ground;
    if (p.y <= ground || (was && this.vel.y <= 0 && p.y - ground < STEP)) {
      p.y = ground > p.y ? damp(p.y, ground, 26, dt) : ground;
      if (ground - p.y < 0.02) p.y = ground;
      this.vel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }
    if (p.y + HEIGHT > ph.ceil) {
      p.y = ph.ceil - HEIGHT;
      this.vel.y = Math.min(this.vel.y, 0);
    }
    // deep water holds you up
    const float = SEA - 1.38;
    this.swimming = ground < float && p.y <= float + 0.05;
    if (ground < float && p.y < float) {
      p.y = float;
      this.vel.y = 0;
    }

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.walked += this.speed * dt;
    this.root.rotation.set(this.swimming ? 1.15 : 0, this.yaw, 0, 'YXZ');
    this.char.update(dt, this.speed, this.swimming ? 'swim' : armed ? 'aim' : this.grounded ? 'walk' : 'air', this.aim);
  }

  /**
   * Out of an aircraft. Free fall: you face where the camera looks; W dives head down and tracks
   * forward, S spreads out and slows the fall, A D slide. Under the canopy: A D turn, W trades height
   * for speed, S brakes (a flare just before the ground makes a soft landing).
   */
  sky(dt, input, camYaw) {
    const ph = this.world.physics, p = this.pos, v = this.vel;
    const mx = input ? input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) : 0;
    const mz = input ? input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) : 0;
    let tilt, roll;
    if (!this.chute) {
      this.yaw = dampAngle(this.yaw, camYaw, 2.2, dt);
      this.dive = damp(this.dive, mz > 0 ? 1 : 0, 2.5, dt);
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), fwd = mz > 0 ? 24 : mz < 0 ? -5 : 3, side = mx * 9;
      v.x = damp(v.x, fx * fwd - fz * side, 0.7, dt);
      v.z = damp(v.z, fz * fwd + fx * side, 0.7, dt);
      // the air holds you to a top speed: spread out about 190 km/h, head down about 250
      const top = mz < 0 ? 44 : 52 + 18 * this.dive;
      v.y += (-G - Math.sign(v.y) * G * (v.y / top) ** 2) * dt;
      tilt = 1.35 + 0.7 * this.dive;
      roll = -mx * 0.35;
    } else {
      this.chute += dt;
      this.turn = damp(this.turn, mx, 3, dt);
      const open = Math.min(1, this.chute / 1.3);
      this.yaw -= this.turn * 0.95 * open * dt;
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const fwd = mz > 0 ? 14 : mz < 0 ? 4.5 : 10, sink = mz > 0 ? 8.5 : mz < 0 ? 3.6 : 5.8;
      v.x = damp(v.x, fx * fwd, 2.2, dt);
      v.z = damp(v.z, fz * fwd, 2.2, dt);
      v.y = damp(v.y, -sink, this.chute < 1.5 ? 3.2 : 1.8, dt);
      tilt = 0.05 + mz * 0.12;
      roll = -this.turn * 0.28;
    }
    p.x += v.x * dt;
    p.y += v.y * dt;
    p.z += v.z * dt;
    ph.resolve(p, RADIUS, HEIGHT, STEP);
    const ground = ph.ground, float = SEA - 1.38, wet = ground < float && p.y <= float;
    if (wet || p.y <= ground) {
      // down: on your feet (or not: the landing is judged elsewhere), or swimming
      this.touchdown = { v: -v.y, h: Math.hypot(v.x, v.z), chute: !!this.chute, wet };
      p.y = wet ? float : ground;
      v.y = 0;
      if (!this.chute || wet) v.x = v.z = 0;
      this.mode = 'foot';
      this.chute = this.dive = this.turn = 0;
      this.grounded = !wet;
      this.swimming = wet;
      this.xk = null;
      this.char.hips.position.set(0, 0.93, 0);
      this.root.rotation.set(wet ? 1.15 : 0, this.yaw, 0, 'YXZ');
      return this.char.update(dt, 0, wet ? 'swim' : 'walk');
    }
    this.tilt = damp(this.tilt ?? tilt, tilt, this.chute ? 2.4 : 3, dt);
    this.root.rotation.set(this.tilt, this.yaw, roll, 'YXZ');
    this.speed = v.length();
    if (this.chute) {
      // a hand comes down on the side you steer to, both of them for the brakes
      const T = (this.xt ||= { ...EXTRA.canopy }), flare = mz < 0 ? 1.7 : 0;
      T.shL = EXTRA.canopy.shL + Math.max(0, -this.turn) * 1.4 + flare;
      T.shR = EXTRA.canopy.shR + Math.max(0, this.turn) * 1.4 + flare;
      this.posed(dt, 'canopy', T);
    } else this.posed(dt, this.dive > 0.5 ? 'dive' : 'fall');
    // the figure turns about its middle rather than its feet, so a body lying flat stays where the camera looks
    this.char.hips.position.set(0, 0.93, 0).applyQuaternion(_q.setFromEuler(this.root.rotation).invert());
  }

  /** One of the EXTRA poses (or `T`, a variant of one), eased into from wherever the joints are. */
  posed(dt, name, T = EXTRA[name]) {
    const c = this.char;
    c.update(dt, 0, EXTRA[name].base);
    let k = this.xk;
    if (!k) {
      k = this.xk = {
        hipL: c.legL.a.rotation.x, hipR: c.legR.a.rotation.x, kneeL: c.legL.b.rotation.x, kneeR: c.legR.b.rotation.x,
        shL: c.armL.a.rotation.x, shR: c.armR.a.rotation.x, elL: c.armL.b.rotation.x, elR: c.armR.b.rotation.x,
        lean: c.chest.rotation.x, y: c.hips.position.y, spL: c.armL.a.rotation.z, spR: -c.armR.a.rotation.z, head: c.head.rotation.x,
      };
    }
    for (const key of XKEYS) k[key] = damp(k[key], T[key], 7, dt);
    c.legL.a.rotation.x = k.hipL;
    c.legR.a.rotation.x = k.hipR;
    c.legL.b.rotation.x = k.kneeL;
    c.legR.b.rotation.x = k.kneeR;
    c.armL.a.rotation.x = k.shL;
    c.armR.a.rotation.x = k.shR;
    c.armL.b.rotation.x = k.elL;
    c.armR.b.rotation.x = k.elR;
    c.armL.a.rotation.z = k.spL;
    c.armR.a.rotation.z = -k.spR;
    c.hips.rotation.y = 0;
    c.chest.rotation.set(k.lean, 0, 0);
    c.head.rotation.x = k.head;
    c.hips.position.y = k.y;
  }
}
