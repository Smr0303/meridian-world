import * as THREE from 'three';
import { createGun } from './combat.js';
import { stepPerson } from './shoot.js';
import { SEA } from '../world/layout.js';
import { clamp, damp, dampAngle, rng } from '../core/util.js';

const _d = new THREE.Vector3(), _m = new THREE.Vector3(), _t = new THREE.Vector3(), _v = new THREE.Vector3();
const SLOTS = [[-1.3, -1.5], [1.3, -1.6], [0, -2.6], [-2.2, -2.8]];

/**
 * The people who are with you right now: friends who came along, and whoever you are out with.
 * They keep up on foot, ride with you when you drive, and those who came to fight shoot at
 * whatever is shooting at you. They can be put on the ground by gunfire; they always get up.
 */
export class Crew {
  constructor(game) {
    this.g = game;
    this.list = [];
    this.r = rng(31);
    this.riding = false;
  }

  has(n) {
    return this.list.includes(n);
  }

  get fighters() {
    return this.list.filter((n) => n.crew.fights).length;
  }

  /** Is there a fight going on round you? */
  get fighting() {
    const g = this.g, P = g.player.pos;
    return g.heat.level >= 2 || g.foes.list.some((f) => !f.calm && !f.dead && Math.hypot(f.x - P.x, f.z - P.z) < 45);
  }

  /** Take somebody along. o: { fights, weapon, from: where they turn up, if not where they stand now } */
  add(n, o = {}) {
    if (this.has(n)) return;
    this.g.npcs.release(n);
    n.crew = { fights: o.fights !== false, shootT: 1, veer: 0, veerT: 0, stuck: 0, hp: 100, hurtT: 2, together: 0 };
    n.speed = 0;
    if (n.crew.fights) n.gun ||= createGun(o.weapon || 'pistol');
    n.c.hold(null);
    if (o.from) {
      const P = this.g.player.pos;
      Object.assign(n, { x: o.from.x, y: o.from.y, z: o.from.z, yaw: Math.atan2(P.x - o.from.x, P.z - o.from.z) });
      n.c.root.position.set(n.x, n.y, n.z);
      n.c.root.rotation.set(0, n.yaw, 0);
    }
    this.list.push(n);
  }

  /** Send one of them, or with no argument all of them, back to where they belong. */
  drop(n) {
    const mid = this.fighting;
    for (const m of n ? [n] : [...this.list]) {
      this.g.social.left?.(m, mid);
      m.c.hold(null);
      m.c.root.visible = true;
      this.list.splice(this.list.indexOf(m), 1);
      m.crew = null;
      this.g.npcs.adopt(m);
    }
  }

  /** Stand them round a point, on free ground. */
  gather(x, y, z, yaw) {
    const ph = this.g.world.physics, s = Math.sin(yaw), c = Math.cos(yaw);
    this.list.forEach((n, i) => {
      const [sx, sz] = SLOTS[i % SLOTS.length];
      let px = x + c * sx + s * sz, pz = z - s * sx + c * sz;
      const gy = ph.groundAt(px, pz, y + 0.6, 0.6);
      if (Math.abs(gy - y) > 1.2 || ph.query(px - 0.3, pz - 0.3, px + 0.3, pz + 0.3).some((b) => b.y0 < gy + 1.6 && b.y1 > gy + 0.5)) { px = x; pz = z; }
      if (n.fall) n.restore();
      Object.assign(n, { x: px, z: pz, y: ph.groundAt(px, pz, y + 0.6, 0.6), yaw, speed: 0 });
      n.c.root.position.set(n.x, n.y, n.z);
    });
  }

  /** A patch of open ground between `min` and `max` metres from you, out of the camera's sight if there is one: somewhere to arrive from. */
  arrival(min = 26, max = 38) {
    const g = this.g, P = g.player.pos, ph = g.world.physics, r = this.r, cam = g.camera;
    cam.getWorldDirection(_d);
    for (let i = 0; i < 18; i++) {
      const a = r() * 6.283, R = r.range(min, max), x = P.x + Math.cos(a) * R, z = P.z + Math.sin(a) * R;
      if (i < 12 && (x - cam.position.x) * _d.x + (z - cam.position.z) * _d.z > 0) continue;
      if (ph.h(x, z) < SEA + 0.3) continue;
      const y = ph.groundAt(x, z, P.y + 0.6, 0.6);
      if (Math.abs(y - P.y) > 2.5) continue;
      if (ph.query(x - 0.5, z - 0.5, x + 0.5, z + 0.5).some((b) => b.y0 < y + 1.7 && b.y1 > y + 0.6)) continue;
      return new THREE.Vector3(x, y, z);
    }
    return null;
  }

  /** Whoever is the most pressing danger near (x, z): an officer once they are shooting, or anyone hostile. */
  threat(n) {
    const g = this.g, ph = g.world.physics;
    let best = null, bd = 36, kind = null;
    const scan = (list, k, ok) => {
      for (const o of list) {
        if (o.fall || o.dead || !o.c.root.visible || !ok(o)) continue;
        const d = Math.hypot(o.x - n.x, o.z - n.z);
        if (d >= bd) continue;
        _d.set(o.x - n.x, o.y - n.y, o.z - n.z).normalize();
        if (ph.raycast(n.x, n.y + 1.5, n.z, _d.x, _d.y, _d.z, d) < d - 0.7) continue;
        best = o; bd = d; kind = k;
      }
    };
    if (g.heat.level >= 2) scan(g.heat.cops, 'cop', (o) => !o.leaving);
    scan(g.foes.list, 'foe', (o) => !o.calm);
    return best && { who: best, d: bd, kind };
  }

  update(dt) {
    const g = this.g, p = g.player, ph = g.world.physics, r = this.r;
    if (!this.list.length) return;
    const riding = !!g.vehicle || p.mode === 'down' || g.life.busy;
    if (riding !== this.riding) {
      this.riding = riding;
      if (!riding) this.gather(p.pos.x, p.pos.y, p.pos.z, p.yaw);
    }
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    this.list.forEach((n, i) => {
      n.c.root.visible = !riding;
      const K = n.crew;
      // time spent together counts for something
      if ((K.together += dt) > 30) { K.together = 0; g.social.rate?.(n.name, 1, true); }
      if (riding) { n.x = p.pos.x; n.y = p.pos.y; n.z = p.pos.z; return; }
      const far = Math.hypot(p.pos.x - n.x, p.pos.z - n.z);
      // left behind: a lift, a long jump, a teleport. Catch up at once.
      if (far > 60 || Math.abs(p.pos.y - n.y) > 6) return this.gather(p.pos.x, p.pos.y, p.pos.z, p.yaw);
      // on the ground: they lie there a while, then get up shaken
      if (n.fall) {
        if (n.fallen(dt, 4)) return;
        K.hp = 60;
        K.hurtT = 4;
      }
      const [sx, sz] = SLOTS[i % SLOTS.length];
      const tx = p.pos.x + c * sx + s * sz, tz = p.pos.z - s * sx + c * sz;
      const d = Math.hypot(tx - n.x, tz - n.z);
      let face = n.yaw, speed = 0, pose = 'walk', aim = 0;
      const foe = K.fights && !g.combat.dead ? this.threat(n) : null;
      if (foe) {
        const o = foe.who, skill = g.social.skill ? g.social.skill(n) : 1;
        face = Math.atan2(o.x - n.x, o.z - n.z);
        pose = 'aim';
        aim = Math.atan2(o.y - n.y, foe.d);
        if (n.c.held !== n.gun) n.c.hold(n.gun);
        if ((K.shootT -= dt) <= 0) {
          K.shootT = r.range(0.9, 1.7) / skill;
          n.c.root.updateWorldMatrix(true, true);
          n.gun.muzzle.getWorldPosition(_m);
          const hit = r() < clamp(0.62 - foe.d / 55, 0.15, 0.5) * skill;
          _t.set(o.x + (hit ? 0 : (r() - 0.5) * 3), o.y + 1.2 + (hit ? 0 : r() * 1.2), o.z + (hit ? 0 : (r() - 0.5) * 3));
          _d.subVectors(_t, _m).normalize();
          g.fx.flash(_m, _d);
          g.fx.tracer(_m, _t, 0.5);
          g.audio.shot(clamp(1 - n.c.root.position.distanceTo(g.camera.position) / 60, 0.15, 0.7));
          if (hit) {
            const out = foe.kind === 'cop' ? g.heat.shot(o, 24, _d, _t) : g.foes.shot(o, 24, _d, _t);
            if (out === 'killed' && foe.kind === 'foe') g.combat.reap('foe', o);
          }
        }
        // whoever they are shooting at shoots back, and now and then it lands
        if ((K.hurtT -= dt) <= 0) {
          K.hurtT = r.range(1.4, 2.8);
          if (o.gun && r() < 0.34) {
            K.hp -= r.range(16, 34);
            g.fx.dust(n.x, n.y + 1.2, n.z, 0, 0.3, 0, 0.78, 0.72, 0.68);
            if (K.hp <= 0) {
              n.c.hold(null);
              _d.set(n.x - o.x, 0, n.z - o.z).normalize();
              n.knock(_v.set(_d.x * 0.6, 0.3, _d.z * 0.6), _d.clone().multiplyScalar(2.2), _t.set(n.x, n.y + 1.3, n.z).clone());
              g.social.down?.(n);
              return;
            }
          }
        }
      } else {
        if (n.c.held) n.c.hold(null);
        if (d > 1.4) {
          face = Math.atan2(tx - n.x, tz - n.z) + K.veer;
          speed = d > 7 ? 7.2 : d > 3 ? 4.6 : 2;
        } else face = dampAngle(n.yaw, p.yaw, 3, dt);
      }
      n.yaw = dampAngle(n.yaw, face, 9, dt);
      n.speed = damp(n.speed, speed, 8, dt);
      K.stuck = stepPerson(ph, n, dt) ? K.stuck + dt : 0;
      if (K.stuck > 0.4) { K.veer = (r.chance(0.5) ? 1 : -1) * 1.3; K.veerT = 1.1; K.stuck = 0; }
      if (K.veerT > 0 && (K.veerT -= dt) <= 0) K.veer = 0;
      n.c.root.position.set(n.x, n.y, n.z);
      n.c.root.rotation.set(0, n.yaw, 0);
      n.c.update(dt, n.speed, pose, aim);
    });
  }
}
