import * as THREE from 'three';
import { Person } from '../entities/person.js';
import { Heli } from '../entities/heli.js';
import { Boat } from '../entities/boat.js';
import { stepPerson } from './shoot.js';
import { angleDelta, clamp, damp, dampAngle, hdr } from '../core/util.js';
import { SEA } from '../world/layout.js';

/** Small pieces the Luz missions and the business jobs are built from. */

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
// Coral Court, the gang that holds Marisol: the body they wear and the colour of the ring at their feet
export const CORAL = { model: 'Male_Adult_01', ring: 0xff5fb0 };
export const REDLINE = { model: 'Male_Adult_18', ring: 0xff4d5e };

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();

/** One round fired by somebody the game does not otherwise track, from `from` at `to`: the flash, the tracer and the sound. */
export function fireAt(g, from, to, quiet = false) {
  _d.subVectors(to, from).normalize();
  g.fx.flash(from, _d);
  g.fx.tracer(from, to, 0.35);
  if (!quiet) g.audio.shot(clamp(1 - from.distanceTo(g.camera.position) / 90, 0.12, 0.8));
}

/**
 * Two cars that are not yours, kept apart: they push off each other and lose speed along the line between them.
 * Returns how hard they met, in metres a second, or 0.
 */
export function bump(a, b, e = 0.55) {
  const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, d = Math.hypot(dx, dz), R = 3.3;
  if (d >= R || d < 0.01 || Math.abs(a.pos.y - b.pos.y) > 2) return 0;
  const nx = dx / d, nz = dz / d, push = (R - d) / 2;
  a.pos.x += nx * push; a.pos.z += nz * push;
  b.pos.x -= nx * push; b.pos.z -= nz * push;
  const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (vn >= 0) return 0;
  a.vx -= nx * vn * e; a.vz -= nz * vn * e;
  b.vx += nx * vn * e; b.vz += nz * vn * e;
  return -vn;
}

/** How hard car `a` is driving into car `b` this moment (before the game pushes them apart), or 0. */
export function impact(a, b) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
  if (d >= 3.5 || d < 0.01 || Math.abs(a.pos.y - b.pos.y) > 2) return 0;
  const vn = (a.vx - b.vx) * (dx / d) + (a.vz - b.vz) * (dz / d);
  return vn > 0 ? vn : 0;
}

/** A ring of light lying on the ground, for a place to drop something on or stand in. */
export function groundRing(scene, color, r) {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.9, r, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: hdr(color, 1.6), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  );
  m.userData.noAO = true;
  m.renderOrder = 6;
  scene.add(m);
  return m;
}

/** A wooden crate, with a canopy that can be shown once it is falling. */
export function crateMesh(scene) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 0.8 }));
  box.castShadow = true;
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.12, 0.94), new THREE.MeshStandardMaterial({ color: 0xff7a3d, roughness: 0.6 }));
  const chute = new THREE.Mesh(new THREE.SphereGeometry(2.2, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.42), new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.7, side: THREE.DoubleSide }));
  chute.position.y = 2.2;
  chute.visible = false;
  g.add(box, band, chute);
  g.userData.chute = chute;
  scene.add(g);
  return g;
}

// ---------------------------------------------------------------- somebody on foot
/**
 * A person the game does not otherwise know about: somebody to meet, to follow or to look after.
 * Walks a path of points at a pace, or stands and turns to look; bullets pass them by.
 */
export class Figure {
  constructor(g, look, x, z, yaw = 0, y = null) {
    this.g = g;
    const p = (this.p = new Person(g.world, look));
    p.x = x;
    p.z = z;
    p.y = y ?? g.world.physics.groundAt(x, z, 2);
    p.yaw = this.want = yaw;
    p.speed = 0;
    this.path = null;
    this.i = 0;
    this.pace = 1.4;
    this.pose = 'walk';
    this.paused = false; // stands where they are, path and all, until let go
    this.place();
  }

  get x() { return this.p.x; }
  get z() { return this.p.z; }
  get pos() { return this.p.c.root.position; }
  get yaw() { return this.p.yaw; }

  /** Walk through the points in turn, at `pace` metres a second. */
  walk(path, pace = 1.4) {
    this.path = path;
    this.i = 0;
    this.pace = pace;
  }

  stop() { this.path = null; }

  get arrived() { return !this.path || this.i >= this.path.length; }

  face(x, z) { this.want = Math.atan2(x - this.p.x, z - this.p.z); }

  show(on) { this.p.c.root.visible = on; }

  update(dt) {
    const p = this.p;
    if (p.fall) { p.fallen(dt, 3); this.place(false); return; }
    let speed = 0;
    if (this.path && this.i < this.path.length && !this.paused) {
      const t = this.path[this.i], dx = t.x - p.x, dz = t.z - p.z;
      if (Math.hypot(dx, dz) < 0.9) this.i++;
      else { this.want = Math.atan2(dx, dz); speed = this.pace; }
    }
    p.yaw = dampAngle(p.yaw, this.want, 7, dt);
    p.speed = damp(p.speed, speed, 6, dt);
    stepPerson(this.g.world.physics, p, dt);
    this.place();
    p.c.update(dt, p.speed, this.pose, 0);
  }

  place(all = true) {
    const p = this.p;
    if (!all) return;
    p.c.root.position.set(p.x, p.y, p.z);
    p.c.root.rotation.set(0, p.yaw, 0);
  }

  dispose() {
    this.p.c.root.removeFromParent();
  }
}

// ---------------------------------------------------------------- a helicopter somebody else flies
/**
 * A helicopter flown by one of Luz's people, with you at the door gun on the left side. The flying
 * is the game's own helicopter, steered by keys pressed here instead of by you. While you are aboard
 * the mouse aims the gun, click or F fires it, and it gets hot if you hold it down too long.
 */
export class Gunship {
  constructor(g, x, z, yaw, pilotLook) {
    this.g = g;
    const h = (this.h = new Heli(g.world, x, z, yaw, { color: 0x1d2228, trim: 0xff7a3d, name: 'Ferreira Kestrel' }));
    this.keys = {
      f: 0, t: 0, s: 0, u: 0,
      axis(neg, pos) { return pos[0] === 'KeyW' ? this.f : pos[0] === 'KeyA' ? this.t : pos[0] === 'ArrowLeft' ? this.s : 0; },
      down(...codes) { return codes.includes('Space') ? this.u > 0 : codes.includes('ShiftLeft') ? this.u < 0 : false; },
    };
    this.cruise = 20;
    this.heat = 0;
    this.cool = 0;
    this.jam = false;
    this.aboard = false;
    // the gunner's place in the left door, facing out
    this.door = new THREE.Group();
    this.door.position.set(-0.45, 0.69, 0.1);
    this.door.rotation.y = -Math.PI / 2;
    h.body.add(this.door);
    // the gun on its post
    const dark = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.45, metalness: 0.6 });
    this.pivot = new THREE.Group();
    this.pivot.position.set(-1.05, 1.45, 0.55);
    h.body.add(this.pivot);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.2, 8).rotateX(Math.PI / 2), dark);
    barrel.position.z = 0.55;
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.45), dark);
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.z = 1.18;
    this.pivot.add(barrel, box, this.muzzle);
    // the pilot
    this.pilot = new Person(g.world, pilotLook);
    h.seat.add(this.pilot.c.root);
    this.pilot.c.root.position.set(0, 0, 0);
    // what the gauge at the bottom right shows
    h.gauge = () => [Math.round(this.heat * 100), '% heat', [[this.jam ? 'Gun too hot: let it cool' : 'Door gun', ''], ['Altitude', Math.round(h.altitude) + ' m']]];
    // you cannot step out in mid-air, and Odile does not crash: bullets meant for you and the odd
    // brush with a roof do not bring her down
    h.control = (game) => game.hud.prompt(null);
    h.hit = () => false;
    h.hurt = () => {};
    this.sight = document.createElement('div');
    this.sight.className = 'gunsight';
    g.hud.root.append(this.sight);
  }

  get pos() { return this.h.pos; }

  board() {
    const g = this.g;
    g.enter(this.h, this.door, 'sit');
    this.aboard = true;
    g.hud.toast('Mouse to aim the door gun, click or F to fire. Short bursts: it gets hot.');
  }

  /** Off at once, beside it, wherever it is standing. */
  alight() {
    const g = this.g;
    if (g.vehicle === this.h) { const e = this.h.exit(); g.leave(e.x, e.z, e.yaw, e.y); }
    this.aboard = false;
    g.hud.cache && (g.hud.cache.keys = null);
  }

  /** Steer for a point at `alt` metres over whatever is below; `land` brings it straight down there. */
  steer(goal, alt, land = false) {
    const h = this.h, k = this.keys, ph = this.g.world.physics;
    const dx = goal.x - h.pos.x, dz = goal.z - h.pos.z, d = Math.hypot(dx, dz);
    if (h.landed && !land) { k.u = h.rotor > 0.95 ? 1 : 0; k.f = k.t = 0; return; }
    // the highest thing below, roofs included, here and a little way ahead
    const top = (x, z) => Math.max(ph.groundAt(x, z, 400, 0.6), SEA);
    const under = top(h.pos.x, h.pos.z), ahead = Math.max(top(h.pos.x + Math.sin(h.yaw) * 25, h.pos.z + Math.cos(h.yaw) * 25), top(h.pos.x + Math.sin(h.yaw) * 50, h.pos.z + Math.cos(h.yaw) * 50));
    const wantY = land && d < 8 ? -99 : Math.max(under, ahead) + alt;
    k.u = h.pos.y < wantY - 1.5 ? 1 : h.pos.y > wantY + 1.5 ? -1 : 0;
    const err = angleDelta(h.yaw, Math.atan2(dx, dz));
    k.t = d > 3 ? clamp(err * 1.8, -1, 1) : 0;
    const want = land ? Math.min(this.cruise, d * 0.35) : Math.min(this.cruise, Math.max(4, d * 0.5));
    k.f = d > (land ? 2 : 5) && Math.abs(err) < 0.7 && h.vf < want ? 1 : 0;
    k.s = 0;
  }

  update(dt, input) {
    const g = this.g, h = this.h;
    h.update(dt, this.keys, true, g.time);
    this.pilot.c.update(dt, 0, 'drive');
    this.heat = Math.max(0, this.heat - dt * (this.jam ? 0.28 : 0.2));
    if (this.jam && this.heat < 0.35) this.jam = false;
    const on = this.aboard && g.vehicle === h;
    this.sight.classList.toggle('on', on && !g.combat.drawn);
    this.sight.classList.toggle('hot', this.jam);
    if (!on) return;
    g.rig.gun = true; // the view lifts and stops swinging round behind
    // the key list at the bottom left says what the gunner does, not what a pilot would
    if (g.hud.cache?.keys === 'heli' && !this.hinted) {
      this.hinted = true;
      g.hud.el.keys.innerHTML = [['Mouse', 'Aim the door gun'], ['Click or F', 'Fire, in bursts'], ['Wheel', 'Closer, further']].map(([a, b]) => `<li><kbd>${a}</kbd>${b}</li>`).join('');
    }
    // the gun follows where you look
    g.camera.getWorldDirection(_d);
    _a.copy(g.camera.position).addScaledVector(_d, 400);
    this.pivot.lookAt(_a);
    this.cool -= dt;
    const pull = input && !g.combat.drawn && ((input.locked && input.mouseDown(0)) || input.down('KeyF'));
    if (pull && !this.jam && this.cool <= 0) this.fire();
  }

  fire() {
    const g = this.g, C = g.combat;
    this.cool = 0.075;
    this.heat = Math.min(1, this.heat + 0.032);
    if (this.heat >= 1) { this.jam = true; g.hud.toast('The gun is too hot. Let it cool.'); g.audio.click(); }
    g.camera.getWorldDirection(_d);
    // from level with the door, along the line of sight, so nothing between the camera and the gun is struck
    _b.copy(this.h.pos);
    _a.copy(g.camera.position).addScaledVector(_d, Math.max(0, _b.sub(g.camera.position).dot(_d)));
    const s = 0.012;
    _d.x += (Math.random() - 0.5) * s; _d.y += (Math.random() - 0.5) * s; _d.z += (Math.random() - 0.5) * s;
    _d.normalize();
    const R = C.trace(_a, _d, 320);
    this.muzzle.getWorldPosition(_b);
    g.fx.flash(_b, _d);
    if ((this.shots = (this.shots || 0) + 1) % 2 === 0) g.fx.tracer(_b, R.point);
    if (this.shots % 3 === 0) g.audio.shot(0.7);
    C.strike(R, _d, 26, this.shots % 3 !== 0);
    g.rig.shake = Math.max(g.rig.shake, 0.02);
  }

  dispose() {
    const g = this.g;
    if (g.vehicle === this.h) this.alight();
    this.h.group.removeFromParent();
    this.sight.remove();
  }
}

// ---------------------------------------------------------------- a boat somebody else steers
/**
 * One of the fleet's speedboats with somebody else at the helm: it follows a line of points, or
 * runs at a moving target, at a speed of its choosing. It can be shot, sunk and boarded like any other.
 */
export class Skipper {
  constructor(g, x, z, yaw, o = {}) {
    this.g = g;
    // start in water deep enough to float in, the nearest there is to where it was asked for
    const h = g.world.physics.h;
    for (let k = 0; k < 60 && h(x, z) > SEA - 1.6; k++) { const a = k * 2.4, r = 4 + k * 3; if (h(x + Math.cos(a) * r, z + Math.sin(a) * r) <= SEA - 1.6) { x += Math.cos(a) * r; z += Math.sin(a) * r; } }
    const b = (this.b = g.fleet.addBoat(x, z, yaw, { color: o.color ?? 0x15171b, trim: o.trim ?? 0xff5fb0, name: o.name || 'Coral Court speedboat' }));
    b.lost = true; // once she sinks she stays down
    b.hp = b.full = o.hp ?? b.full;
    this.ctl = { gas: 0, turn: 0 };
    this.path = null;
    this.i = 0;
    this.top = o.top ?? 18;
    this.target = null; // a function giving a point to run at
    this.near = 14;
    this.shootT = 2;
    this.r = Math.random;
    b.update = (dt, keys, aboard, t) => Boat.prototype.update.call(b, dt, keys, aboard, t, aboard && keys ? null : this.ctl);
  }

  get pos() { return this.b.pos; }
  get sunk() { return this.b.sinking > 0 || this.b.down > 0; }
  get arrived() { return !!this.path && this.i >= this.path.length; }

  follow(path, top = this.top) { this.path = path; this.i = 0; this.top = top; this.target = null; }
  hunt(target, top = this.top, near = 14) { this.target = target; this.top = top; this.near = near; this.path = null; }
  hold() { this.path = null; this.target = null; }

  update(dt) {
    const b = this.b, c = this.ctl, h = this.g.world.physics.h;
    if (this.sunk) { c.gas = c.turn = 0; return; }
    let goal = null, slow = false;
    if (this.path && this.i < this.path.length) {
      goal = this.path[this.i];
      if (flat(goal, b.pos) < 16) { this.i++; goal = this.path[this.i] || null; slow = !goal; }
    } else if (this.target) {
      goal = this.target();
      slow = goal && flat(goal, b.pos) < this.near;
    }
    if (!goal || slow) { c.gas = b.speed > 1 ? -1 : 0; c.turn = 0; return; }
    let want = Math.atan2(goal.x - b.pos.x, goal.z - b.pos.z);
    // keep off the shallows: if the water ahead is thin, bear away toward the deeper side
    const look = (a, d) => h(b.pos.x + Math.sin(a) * d, b.pos.z + Math.cos(a) * d);
    if (look(want, 14) > SEA - 1.3) want += look(want + 0.6, 14) < look(want - 0.6, 14) ? 0.6 : -0.6;
    const err = angleDelta(b.yaw, want);
    c.turn = clamp(err * 1.8, -1, 1);
    c.gas = b.speed < this.top * (Math.abs(err) > 1 ? 0.5 : 1) ? 1 : 0;
  }

  /** Gone: out of the world and out of the fleet. */
  dispose() {
    const g = this.g, b = this.b;
    if (g.vehicle === b) return; // somebody is aboard: it is theirs now
    const i = g.fleet.rides.indexOf(b);
    if (i >= 0) g.fleet.rides.splice(i, 1);
    b.group.removeFromParent();
  }
}
