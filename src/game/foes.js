import * as THREE from 'three';
import { Person } from '../entities/person.js';
import { randomLook, GUARD_LOOK } from '../entities/character.js';
import { createGun } from './combat.js';
import { shootAtPlayer, stepPerson } from './shoot.js';
import { damp, dampAngle, rng } from '../core/util.js';

const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3();
const DARK = [0x15171b, 0x30343b, 0x3c4a3a, 0x4a2a22, 0x23395d];
const RING = new THREE.RingGeometry(0.4, 0.56, 24).rotateX(-Math.PI / 2);

/**
 * People who mean you harm and are not the police: a gang holding a square, a guard on a vault,
 * a man who wants to settle it with his fists. They are made once and brought in when needed.
 */
export class Foes {
  constructor(game) {
    this.g = game;
    const r = (this.r = rng(909));
    this.list = [];
    this.pool = { thug: [], guard: [] };
    const make = (kind, look) => {
      const f = new Person(game.world, look);
      f.kind = kind;
      f.guns = {};
      f.model0 = f.c.wanted; // the body this one wears when nobody asks for another
      f.c.root.visible = false;
      this.pool[kind].push(f);
    };
    for (let i = 0; i < 18; i++) make('thug', { ...randomLook(r, false), shirt: r.pick(DARK), pants: 0x1c1d20, sleeves: r.chance(0.5), shorts: false, unit: 'thug' });
    for (let i = 0; i < 4; i++) make('guard', GUARD_LOOK(r));
  }

  /**
   * Bring someone in. o: { kind: 'thug' | 'guard', weapon: 'fists' | 'pistol' | 'smg' | 'rifle', hp, calm, tag, hold, punch, model, ring }.
   * calm: they mind their own business until roused; hold: they keep their post instead of closing in.
   * model: the avatar to wear this time (their own again next time); ring: a colour for a ring at their feet, to tell sides apart.
   */
  spawn(x, y, z, yaw, o = {}) {
    const f = this.pool[o.kind || 'thug'].pop();
    if (!f) return null;
    f.restore();
    const weapon = o.weapon || 'pistol';
    Object.assign(f, { x, y, z, yaw, speed: 0, weapon, calm: !!o.calm, tag: o.tag || '', hold: !!o.hold, punch: o.punch || 8, shootT: this.r.range(0.6, 1.4), hitT: 0.5, swing: 0, veer: 0, veerT: 0, stuck: 0, gone: 0 });
    f.hp = f.full = o.hp || 100;
    const model = o.model || f.model0;
    if (model && f.c.wanted !== model) f.c.setOutfit({ model });
    f.ringOn = o.ring != null;
    if (f.ringOn) {
      if (!f.ring) {
        f.ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }));
        f.ring.position.y = 0.05;
        f.ring.userData.noAO = true;
        f.c.root.add(f.ring);
      }
      f.ring.material.color.set(o.ring);
    }
    if (f.ring) f.ring.visible = f.ringOn;
    f.gun = weapon === 'fists' ? null : (f.guns[weapon] ||= createGun(weapon));
    f.c.hold(f.calm ? null : f.gun);
    f.c.root.position.set(x, y, z);
    f.c.root.rotation.set(0, yaw, 0);
    f.c.root.visible = true;
    this.list.push(f);
    return f;
  }

  retire(f) {
    if (!this.list.includes(f)) return;
    f.c.root.visible = false;
    if (f.ring) f.ring.visible = false;
    f.c.hold(null);
    this.list.splice(this.list.indexOf(f), 1);
    this.pool[f.kind].push(f);
  }

  /** Take away everyone with this tag (or everyone). */
  clear(tag) {
    for (const f of [...this.list]) if (!tag || f.tag === tag) this.retire(f);
  }

  /** How many with this tag are still a danger. */
  count(tag) {
    return this.list.filter((f) => f.tag === tag && !f.dead).length;
  }

  rouse(tag) {
    for (const f of this.list) if (f.tag === tag && f.calm) { f.calm = false; f.c.hold(f.gun); }
  }

  ray(ox, oy, oz, dx, dy, dz, max, out) {
    out.t = max;
    out.n = null;
    for (const f of this.list) {
      const t = f.ray(ox, oy, oz, dx, dy, dz, out.t);
      if (t < out.t) { out.t = t; out.n = f; out.head = f.head; }
    }
    return out;
  }

  /** One of them is struck. Returns 'killed', 'down' or 'hurt'. */
  shot(f, damage, dir, at, shove = 2.2) {
    f.hp -= damage;
    this.rouse(f.tag);
    if (f.hp > f.full * 0.3) return 'hurt';
    f.dead = f.hp <= 0;
    f.gone = 0;
    f.knock(_v.set(dir.x * 0.5, 0.3, dir.z * 0.5), _t.copy(dir).multiplyScalar(f.dead ? shove * 1.5 : shove), at);
    return f.dead ? 'killed' : 'down';
  }

  /** A moving car against them. */
  sweep(car) {
    const v = Math.hypot(car.vx, car.vz);
    if (v < 2.5) return;
    const fx = Math.sin(car.yaw) * 1.25, fz = Math.cos(car.yaw) * 1.25;
    for (const f of this.list) {
      if (f.fall) continue;
      const dx = f.x - car.pos.x, dz = f.z - car.pos.z;
      if (Math.hypot(dx - fx, dz - fz) > 1.25 && Math.hypot(dx + fx, dz + fz) > 1.25) continue;
      f.hp -= (v - 2) * 8.5;
      f.dead = f.hp <= 0;
      f.gone = 0;
      this.rouse(f.tag);
      f.knock(_v.set(car.vx * 1.05, 1.6 + v * 0.14, car.vz * 1.05), _t.set(dx, 0, dz).normalize().multiplyScalar(1.5), new THREE.Vector3(f.x, f.y + 0.9, f.z));
      this.g.audio.thud(0.8);
    }
  }

  update(dt) {
    const g = this.g, P = g.focusPos, ph = g.world.physics, r = this.r, cam = g.camera.position;
    const quiet = g.combat.dead || g.life.busy || g.state !== 'play';
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      if (f.ring) f.ring.visible = f.ringOn && !f.fall;
      if (f.fall) {
        if (f.dead) {
          f.rag.step(dt);
          if ((f.gone += dt) > 40 && (f.x - cam.x) ** 2 + (f.z - cam.z) ** 2 > 45 * 45) this.retire(f);
          continue;
        }
        if (f.fallen(dt, 2.6)) continue;
      }
      const dx = P.x - f.x, dz = P.z - f.z, d = Math.hypot(dx, dz), level = Math.abs(P.y - f.y) < 2.2;
      let face = f.yaw, speed = 0, pose = 'walk', aim = 0;
      if (!f.calm && !quiet) {
        face = Math.atan2(dx, dz);
        if (f.weapon === 'fists') {
          if (d > 1.2) speed = d > 4 ? 5.2 : 3.4;
          else if ((f.hitT -= dt) <= 0 && level) {
            f.hitT = r.range(0.8, 1.3);
            f.swing = 0.17;
            f.c.strike?.();
          }
          if (f.swing > 0 && (f.swing -= dt) <= 0 && d < 1.7 && level && !g.vehicle) {
            g.combat.hurtPlayer(f.punch, f.x, f.z);
            g.audio.punch();
          }
        } else {
          _d.set(dx, P.y + 1.2 - (f.y + 1.5), dz).normalize();
          const los = d < 46 && ph.raycast(f.x, f.y + 1.5, f.z, _d.x, _d.y, _d.z, d) >= d - 0.7;
          if (los && d < 34) {
            pose = 'aim';
            aim = Math.atan2(P.y + 1.1 - (f.y + 1.4), d);
            if ((f.shootT -= dt) <= 0) {
              f.shootT = f.weapon === 'pistol' ? r.range(0.8, 1.5) : r.range(0.22, 0.5);
              shootAtPlayer(g, r, f, d, { skill: f.weapon === 'pistol' ? 0.8 : 0.5, dmg: f.weapon === 'pistol' ? [8, 12] : [5, 8] });
            }
          } else if (!f.hold && d < 90) {
            speed = 4.6;
            face += f.veer;
          }
        }
      }
      f.yaw = dampAngle(f.yaw, face, 9, dt);
      f.speed = damp(f.speed, speed, 8, dt);
      const wall = stepPerson(ph, f, dt);
      f.stuck = wall ? f.stuck + dt : 0;
      if (f.stuck > 0.35) { f.veer = (r.chance(0.5) ? 1 : -1) * 1.35; f.veerT = 1.3; f.stuck = 0; }
      if (f.veerT > 0 && (f.veerT -= dt) <= 0) f.veer = 0;
      f.c.root.position.set(f.x, f.y, f.z);
      f.c.root.rotation.set(0, f.yaw, 0);
      f.c.update(dt, f.speed, pose, aim);
    }
  }
}
