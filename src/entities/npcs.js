import * as THREE from 'three';
import { randomLook, createPistol, PARTY_LOOK, GUARD_LOOK } from './character.js';
import { Person } from './person.js';
import { shootAtPlayer, stepPerson } from '../game/shoot.js';
import { damp, dampAngle, rng } from '../core/util.js';

const _v = new THREE.Vector3(), _push = new THREE.Vector3(), _d = new THREE.Vector3();

/**
 * Townspeople. Walkers follow closed loops (sidewalk rings, park paths); sitters hold a bench;
 * standers mind a counter or a stall. They run or cower from gunfire, fall when struck, and
 * get up again if they can. Only those near the camera are drawn and animated.
 */
export class NPCs {
  constructor(world, count) {
    const r = (this.r = rng(4242));
    this.world = world;
    this.list = [];
    const loops = world.walkLoops;
    for (let i = 0; i < count && loops.length; i++) {
      const loop = loops[(i * 7 + r.int(0, 3)) % loops.length];
      const n = new Person(world, loop.beach && r.chance(0.75) ? { ...randomLook(r, true), model: 'Sports_Female_01' } : randomLook(r));
      const jog = loop.park && r.chance(0.3);
      Object.assign(n, {
        loop, seg: r.int(0, loop.pts.length - 1), u: r(), dir: r.chance(0.5) ? 1 : -1,
        pace: jog ? r.range(2.9, 3.6) : r.range(1.15, 1.7), run: r.range(5.2, 6.8), speed: 0, side: r.range(-0.7, 0.7),
        state: 'walk', timer: 0, ox: 0, oz: 0, gone: 0,
        // not everyone runs: some carry a pistol, some would rather hit back
        armed: !n.c.look.female && r.chance(0.16), tough: r.chance(n.c.look.female ? 0.08 : 0.3), shootT: 1, hitT: 0.6, swing: 0, stuck: 0, veer: 0,
      });
      n.speed = n.pace;
      this.list.push(n);
      this.advance(n, 0);
      n.yaw = n.want;
    }
    const fixed = (s, pose, drop) => {
      const look = s.look === 'party' ? PARTY_LOOK(r, s.female ?? true) : s.look === 'guard' ? GUARD_LOOK(r) : randomLook(r, s.female);
      if (s.model) look.model = s.model;
      const n = new Person(world, look);
      Object.assign(n, { fixed: s.pose || pose, post: s, drop, away: false, state: 'stay', timer: 0, gone: 0, name: s.name || null });
      this.toPost(n);
      this.list.push(n);
      s.person = n;
    };
    for (const s of world.standers) fixed(s, 'walk', 0);
    for (const s of world.sitters) fixed(s, 'sit', 0.38);
    // drivers, who only exist once they have been pulled out of their cars
    this.spare = [];
    for (let i = 0; i < 6; i++) {
      const n = new Person(world, randomLook(r));
      Object.assign(n, {
        loop: loops[0], seg: 0, u: 0, dir: 1, pace: r.range(1.3, 1.7), run: r.range(5.4, 6.6), speed: 0, side: 0, state: 'walk', timer: 0, ox: 0, oz: 0, gone: 0,
        armed: r.chance(0.2), tough: r.chance(0.4), shootT: 1, hitT: 0.6, swing: 0, stuck: 0, veer: 0, driver: true,
      });
      n.c.root.visible = false;
      this.spare.push(n);
    }
  }

  /** Someone leaves their post to go with you: they are no longer a townsperson until `adopt` brings them back. */
  release(n) {
    const i = this.list.indexOf(n);
    if (i >= 0) this.list.splice(i, 1);
    n.away = true;
  }

  adopt(n) {
    if (!this.list.includes(n)) this.list.push(n);
    n.restore();
    n.state = 'stay';
    this.toPost(n);
  }

  /** A driver is thrown out of a car at (x, y, z), away from it along (dx, dz). */
  eject(x, y, z, dx, dz) {
    let n = this.spare.pop();
    if (!n) {
      // nobody left in reserve: take back the driver who has been out the longest
      n = this.list.find((o) => o.driver && !o.fall && !o.c.root.visible);
      if (!n) return null;
      this.list.splice(this.list.indexOf(n), 1);
    }
    n.restore();
    let best = Infinity;
    for (const loop of this.world.walkLoops) {
      for (const p of loop.pts) {
        const d = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d < best) { best = d; n.loop = loop; }
      }
    }
    Object.assign(n, { x, y, z, yaw: Math.atan2(dx, dz), state: 'walk', timer: 0, tx: x - dx * 3, tz: z - dz * 3, gone: 0, age: 0, angry: true });
    n.c.root.position.set(x, y, z);
    n.c.root.rotation.set(0, n.yaw, 0);
    n.knock(_v.set(dx * 3.2, 1.6, dz * 3.2), _push.set(dx, 0.2, dz).multiplyScalar(1.8), new THREE.Vector3(x, y + 1.2, z));
    this.list.push(n);
    return n;
  }

  toPost(n) {
    const s = n.post;
    n.x = s.pos.x;
    n.y = s.pos.y - n.drop;
    n.z = s.pos.z;
    n.yaw = s.yaw;
    n.away = false;
    n.c.root.position.set(n.x, n.y, n.z);
    n.c.root.rotation.set(0, n.yaw, 0);
  }

  advance(n, dist) {
    const pts = n.loop.pts, L = pts.length;
    let a = pts[n.seg], b = pts[(n.seg + n.dir + L) % L];
    let len = Math.hypot(b.x - a.x, b.z - a.z);
    n.u += dist / len;
    while (n.u >= 1) {
      n.u -= 1;
      n.seg = (n.seg + n.dir + L) % L;
      a = pts[n.seg];
      b = pts[(n.seg + n.dir + L) % L];
      const nl = Math.hypot(b.x - a.x, b.z - a.z);
      n.u *= len / nl;
      len = nl;
    }
    const dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
    n.lx = a.x + (b.x - a.x) * n.u - dz * n.side;
    n.lz = a.z + (b.z - a.z) * n.u + dx * n.side;
    n.want = Math.atan2(dx, dz);
  }

  /** Turn a walker round on the spot. */
  reverse(n) {
    const L = n.loop.pts.length;
    n.seg = (n.seg + n.dir + L) % L;
    n.u = 1 - n.u;
    n.dir = -n.dir;
    n.side = -n.side;
    this.advance(n, 0);
  }

  /** Put a walker back on the nearest stretch of their loop; the gap closes as they walk. */
  rejoin(n) {
    const pts = n.loop.pts, L = pts.length;
    let best = Infinity;
    for (let i = 0; i < L; i++) {
      const a = pts[i], b = pts[(i + 1) % L];
      const ex = b.x - a.x, ez = b.z - a.z;
      const u = Math.min(1, Math.max(0, ((n.x - a.x) * ex + (n.z - a.z) * ez) / (ex * ex + ez * ez)));
      const d = Math.hypot(a.x + ex * u - n.x, a.z + ez * u - n.z);
      if (d >= best) continue;
      best = d;
      n.seg = n.dir > 0 ? i : (i + 1) % L;
      n.u = n.dir > 0 ? u : 1 - u;
    }
    n.u = Math.min(n.u, 0.999);
    this.advance(n, 0);
    n.ox = n.x - n.lx;
    n.oz = n.z - n.lz;
  }

  /** Run so that the threat at (x, z) falls behind. */
  flee(n, x, z, seconds) {
    n.state = 'flee';
    n.timer = seconds;
    if (Math.sin(n.want) * (n.lx - x) + Math.cos(n.want) * (n.lz - z) < 0) this.reverse(n);
  }

  /** Gunfire or worse at (x, z): everyone within `radius` runs or cowers. */
  alarm(x, z, radius) {
    const r = this.r;
    for (const n of this.list) {
      if (n.fall || n.dead) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d > radius) continue;
      n.tx = x;
      n.tz = z;
      if (n.fixed) {
        if (n.fixed !== 'sit') { n.state = 'cower'; n.timer = 6 + r() * 6; }
      } else if (n.state === 'fight' || n.state === 'brawl') {
        n.timer = Math.max(n.timer, 6);
      } else if (n.armed && d < 34 && !n.spent) {
        this.fight(n, 14 + r() * 8);
      } else if (n.state === 'walk' && d < 11 && r.chance(0.3)) {
        n.state = 'cower';
        n.timer = 2.5 + r() * 4;
      } else if (n.state !== 'cower') {
        this.flee(n, x, z, 9 + r() * 6);
      }
    }
  }

  /** Draw and shoot back for a while. */
  fight(n, seconds) {
    n.state = 'fight';
    n.timer = seconds;
    n.gun ||= createPistol();
    n.c.hold(n.gun);
  }

  /** Come at you with fists. */
  brawl(n, seconds) {
    n.state = 'brawl';
    n.timer = seconds;
    n.hitT = 0.4;
  }

  /** Back to an ordinary walk from a fight. */
  calm(n) {
    if (n.state === 'fight') n.c.hold(null);
    n.state = 'walk';
    this.rejoin(n);
  }

  /** Is anyone on their feet within `radius` to see what happens at (x, z)? */
  witness(x, z, radius) {
    for (const n of this.list) if (!n.fall && !n.dead && n.c.root.visible && Math.hypot(n.x - x, n.z - z) < radius) return true;
    return false;
  }

  /** The nearest townsperson along a ray: { t, n } with n null when nobody is hit before `max`. */
  ray(ox, oy, oz, dx, dy, dz, max, out) {
    out.t = max;
    out.n = null;
    for (const n of this.list) {
      const t = n.ray(ox, oy, oz, dx, dy, dz, out.t);
      if (t < out.t) { out.t = t; out.n = n; out.head = n.head; }
    }
    return out;
  }

  /** Wound someone. dir is the way the blow travels. Returns 'killed', 'down' or 'hurt'. */
  hurt(n, damage, dir, at, shove = 2.2, fist = false) {
    n.hp -= damage;
    n.tx = at.x - dir.x * 8;
    n.tz = at.z - dir.z * 8;
    if (n.state === 'fight') n.c.hold(null);
    if (n.hp <= 0) {
      n.dead = true;
      n.gone = 0;
      n.state = 'walk';
      n.knock(_v.set(dir.x * 0.6, 0.4, dir.z * 0.6), _push.copy(dir).multiplyScalar(shove * 1.6), at);
      return 'killed';
    }
    if (n.hp < 45) {
      n.state = n.fixed ? n.state : 'walk';
      n.knock(_v.set(dir.x * 0.4, 0.2, dir.z * 0.4), _push.copy(dir).multiplyScalar(shove), at);
      return 'down';
    }
    if (n.fixed) return 'hurt';
    if (n.armed && !n.spent) this.fight(n, 16);
    else if (fist && n.tough) this.brawl(n, 20);
    else this.flee(n, n.tx, n.tz, 12);
    return 'hurt';
  }

  /**
   * A moving car against everyone on foot. car: { pos, vx, vz, yaw }. Calls hit(n, result) for
   * each person it strikes.
   */
  sweep(car, hit) {
    const v = Math.hypot(car.vx, car.vz);
    if (v < 2.5) return;
    const fx = Math.sin(car.yaw) * 1.25, fz = Math.cos(car.yaw) * 1.25;
    for (const n of this.list) {
      if (n.fall || n.dead || Math.abs(n.y - car.pos.y) > 1.5) continue;
      const dx = n.x - car.pos.x, dz = n.z - car.pos.z;
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
      if (Math.hypot(dx - fx, dz - fz) > 1.25 && Math.hypot(dx + fx, dz + fz) > 1.25) continue;
      n.hp -= (v - 2) * 8.5;
      n.dead = n.hp <= 0;
      n.gone = 0;
      n.tx = car.pos.x;
      n.tz = car.pos.z;
      n.knock(_v.set(car.vx * 1.05, 1.6 + v * 0.14, car.vz * 1.05), _push.set(dx, 0, dz).normalize().multiplyScalar(1.5), new THREE.Vector3(n.x, n.y + 0.9, n.z));
      hit(n, n.dead ? 'killed' : 'down');
    }
  }

  update(dt, cam, player) {
    const r = this.r;
    for (const n of this.list) {
      const far = (n.x - cam.x) ** 2 + (n.z - cam.z) ** 2, near = far < 150 * 150 && cam.y < 220;
      // only people close by throw a shadow
      const skin = n.c.skin, shade = far < 50 * 50;
      if (skin && skin.shade !== shade) {
        skin.shade = shade;
        for (const m of skin.group.children) m.castShadow = shade;
      }
      if (n.fall) {
        n.c.root.visible = near;
        if (n.dead) {
          n.gone += dt;
          // the fallen are taken away once nobody is looking closely
          if (n.gone > 40 && (n.x - cam.x) ** 2 + (n.z - cam.z) ** 2 > 45 * 45) this.replace(n);
          else if (near) n.rag.step(dt);
          continue;
        }
        if (n.fallen(dt, n.hp < 45 ? 4.5 : 2.4)) continue;
        if (n.fixed) { n.away = true; n.gone = 0; continue; }
        this.rejoin(n);
        n.speed = 0;
        // someone dragged out of their own car may want a word about it
        if (n.angry && n.hp >= 45 && n.armed) this.fight(n, 14);
        else if (n.angry && n.hp >= 45 && n.tough) this.brawl(n, 18);
        else this.flee(n, n.tx ?? n.x, n.tz ?? n.z, 12);
        n.angry = false;
      }
      if (n.driver && (n.age += dt) > 50 && !near) {
        // out of sight for long enough: the driver goes back into reserve
        n.c.root.visible = false;
        this.list.splice(this.list.indexOf(n), 1);
        this.spare.push(n);
        continue;
      }
      if (n.state === 'fight' || n.state === 'brawl') {
        n.c.root.visible = near;
        n.timer -= dt;
        const P = this.world.game.focusPos, g = this.world.game;
        const dx = P.x - n.x, dz = P.z - n.z, d = Math.hypot(dx, dz), level = Math.abs(P.y - n.y) < 2.2;
        const over = n.timer <= 0 || d > 60 || !near || g.combat.dead || g.life.busy;
        if (over) { if (n.state === 'fight') n.spent = true; this.calm(n); this.flee(n, P.x, P.z, 8); continue; }
        let speed = 0, pose = 'walk', aim = 0;
        if (n.state === 'fight') {
          _d.set(dx, P.y + 1.2 - (n.y + 1.5), dz).normalize();
          const los = this.world.physics.raycast(n.x, n.y + 1.5, n.z, _d.x, _d.y, _d.z, d) >= d - 0.7;
          pose = 'aim';
          aim = Math.atan2(P.y + 1.1 - (n.y + 1.4), d);
          if (los && d < 36 && (n.shootT -= dt) <= 0) {
            n.shootT = r.range(0.9, 1.7);
            shootAtPlayer(g, r, n, d, { skill: 0.55, dmg: [7, 11] });
          }
        } else if (d > 1.2) speed = d > 4 ? n.run * 0.85 : 3.2;
        else if ((n.hitT -= dt) <= 0 && level) {
          n.hitT = r.range(0.8, 1.3);
          n.swing = 0.17;
          n.c.strike?.();
        }
        if (n.swing > 0 && (n.swing -= dt) <= 0 && d < 1.7 && level && !g.vehicle) {
          g.combat.hurtPlayer(7, n.x, n.z);
          g.audio.punch();
        }
        n.yaw = dampAngle(n.yaw, Math.atan2(dx, dz) + n.veer, 9, dt);
        n.speed = damp(n.speed, speed, 8, dt);
        n.stuck = stepPerson(this.world.physics, n, dt) ? n.stuck + dt : 0;
        if (n.stuck > 0.4) { n.veer = (r.chance(0.5) ? 1 : -1) * 1.3; n.stuck = -1; }
        else if (n.stuck < 0 && (n.stuck += dt) >= 0) n.veer = 0;
        n.c.root.position.set(n.x, n.y, n.z);
        n.c.root.rotation.set(0, n.yaw, 0);
        n.c.update(dt, n.speed, pose, aim);
        continue;
      }
      n.c.root.visible = near;
      n.timer -= dt;
      if (n.fixed && n.post.show && !n.post.show()) {
        // this post is only filled some of the time: a party guest, somebody who lives with you
        n.c.root.visible = false;
        continue;
      }
      if (n.fixed) {
        // knocked from their post, they stay down on the floor until they can slip back unseen
        if (n.away && (n.gone += dt) > 30 && !near) this.replace(n);
        if (n.state === 'cower' && n.timer <= 0) n.state = 'stay';
        if (near) n.c.update(dt, 0, n.away || n.state === 'cower' ? 'cower' : n.fixed);
        continue;
      }
      let v = n.pace, pose = 'walk';
      if (n.state === 'cower') {
        v = 0;
        pose = 'cower';
        if (n.timer <= 0) this.flee(n, n.tx, n.tz, 7 + r() * 4);
      } else if (n.state === 'flee') {
        v = n.hp < 45 ? n.run * 0.55 : n.run;
        if (n.timer <= 0) n.state = 'walk';
      }
      n.speed = damp(n.speed, v, 5, dt);
      this.advance(n, n.speed * dt);
      const k = Math.exp(-1.6 * dt);
      n.ox *= k;
      n.oz *= k;
      n.x = n.lx + n.ox;
      n.z = n.lz + n.oz;
      n.y = n.loop.y;
      // people are solid: nobody walks through you
      if (player && near) {
        const dx = player.x - n.x, dz = player.z - n.z, d = Math.hypot(dx, dz);
        if (d < 0.56 && d > 0.01 && Math.abs(player.y - n.y) < 1.2) {
          player.x += (dx / d) * (0.56 - d);
          player.z += (dz / d) * (0.56 - d);
        }
      }
      if (!near) continue;
      n.yaw = dampAngle(n.yaw, n.want, n.state === 'flee' ? 11 : 7, dt);
      n.c.root.position.set(n.x, n.y, n.z);
      n.c.root.rotation.set(0, n.yaw, 0);
      n.c.update(dt, n.speed, pose);
    }
  }

  /** Someone new takes the place of one who died. */
  replace(n) {
    n.restore();
    if (n.state === 'fight') n.c.hold(null);
    n.state = n.fixed ? 'stay' : 'walk';
    n.gone = 0;
    n.spent = false;
    if (n.fixed) return this.toPost(n);
    if (n.driver) { n.age = 99; return; }
    n.seg = this.r.int(0, n.loop.pts.length - 1);
    n.u = this.r();
    n.ox = n.oz = 0;
    this.advance(n, 0);
    n.yaw = n.want;
  }
}
