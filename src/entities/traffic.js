import { createCarMesh, CAR_STYLES, CAR_COLORS, throwCar, tumble, charCar, rollFor } from './car.js';
import { signalState } from '../world/roads.js';
import { clamp, damp, dampAngle, rng } from '../core/util.js';

const LANE = 3, INNER = 8.5, STOP = 14.5, CRUISE = 11.5;
const SPORT_COLORS = [0xb3261e, 0xf2c230, 0x1d2228, 0xe9e4d8, 0x1f4e8c, 0x2f6b4f, 0xe2632a, 0x8a9199];

/** Cars that drive the street grid on the right, obey the signals and keep their distance. */
export class Traffic {
  constructor(world, graph, count) {
    this.world = world;
    this.graph = graph;
    this.cars = [];
    const r = (this.r = rng(99));
    for (let i = 0; i < count; i++) {
      const [a, b] = graph.edges[(i * 5 + 3) % graph.edges.length];
      const flip = r.chance(0.5);
      const style = r.pick(CAR_STYLES);
      const taxi = r.chance(0.16);
      const sporty = !taxi && r.chance(0.2);
      const st = taxi ? 'sedan' : sporty ? r.pick(['coupe', 'muscle', 'super', 'coupe', 'muscle']) : style, color = taxi ? 0xf2c230 : r.pick(sporty ? SPORT_COLORS : CAR_COLORS);
      const m = createCarMesh(world.materials, st, color);
      const c = {
        ...m, style: st, color, from: flip ? b : a, to: flip ? a : b, s: r.range(20, 100), v: CRUISE, cruise: r.range(9.5, 13) * (sporty ? 1.15 : 1),
        turn: null, x: 0, z: 0, yaw: 0, wait: 0, pass: 0, panic: 0, away: 0, hp: 100,
      };
      this.place(c);
      c.yaw = c.want;
      world.scene.add(c.group);
      this.cars.push(c);
    }
  }

  place(c) {
    if (c.turn) {
      const { p0, p1, p2 } = c.turn, t = c.turn.t, u = 1 - t;
      c.x = u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x;
      c.z = u * u * p0.z + 2 * u * t * p1.z + t * t * p2.z;
      c.want = Math.atan2(2 * u * (p1.x - p0.x) + 2 * t * (p2.x - p1.x), 2 * u * (p1.z - p0.z) + 2 * t * (p2.z - p1.z));
      return;
    }
    const dx = Math.sign(c.to.x - c.from.x), dz = Math.sign(c.to.z - c.from.z);
    c.x = c.from.x + dx * c.s - dz * LANE;
    c.z = c.from.z + dz * c.s + dx * LANE;
    c.want = Math.atan2(dx, dz);
  }

  /** Gunfire at (x, z): drivers within `radius` put their foot down and stop for nothing. */
  scare(x, z, radius) {
    for (const c of this.cars) if (Math.hypot(c.x - x, c.z - z) < radius) c.panic = 7;
  }

  /** The nearest car on the road within `reach` of (x, z) that is slow enough to pull a door open. */
  near(x, z, reach) {
    let best = null, bd = reach;
    for (const c of this.cars) {
      if (c.away > 0 || c.v > 7 || c.stalled) continue;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  /** Take a car off the road (stolen or wrecked). Another joins the traffic elsewhere after `seconds`. */
  remove(c, seconds = 30) {
    c.away = seconds;
    c.group.visible = false;
    c.x = c.z = 1e5;
    c.group.position.set(1e5, 0, 1e5);
  }

  /**
   * Knock a car off its lane: it is thrown with velocity (vx, vy, vz) and a spin, and from then on
   * lies where it lands until it has been out of sight for a while.
   */
  toss(c, vx, vy, vz, spin) {
    this.stall(c);
    throwCar(c, vx, vy, vz, spin);
  }

  /** The car stops where it is and its driver is gone: crashed, overturned or burnt out. */
  stall(c) {
    if (c.stalled) return;
    c.stalled = true;
    c.left = 0;
    c.v = 0;
    c.vx ??= 0;
    c.vz ??= 0;
  }

  /** A car has burnt out where it stands. */
  wreck(c) {
    this.stall(c);
    charCar(c.body, true);
  }

  /** The burnt shell is towed away; another car joins the traffic later. */
  clear(c) {
    this.remove(c, 20);
  }

  /** Put a car that was taken away back on a street far from (x, z). */
  rejoin(c, x, z) {
    const E = this.graph.edges, r = this.r;
    for (let k = 0; k < 12; k++) {
      const [a, b] = E[r.int(0, E.length - 1)];
      if (Math.hypot((a.x + b.x) / 2 - x, (a.z + b.z) / 2 - z) < 190) continue;
      const flip = r.chance(0.5);
      Object.assign(c, { from: flip ? b : a, to: flip ? a : b, s: r.range(20, 100), turn: null, v: c.cruise, panic: 0, wait: 0, away: 0, hp: 100, burn: 0 });
      Object.assign(c, { stalled: false, air: null, settle: null, over: null, pitch: 0, roll: 0, vx: 0, vz: 0, wrecked: false });
      charCar(c.body, false);
      this.place(c);
      c.yaw = c.want;
      c.group.rotation.set(0, c.yaw, 0);
      c.group.visible = true;
      return;
    }
    c.away = 5;
  }

  /** Keep a driven car and the traffic out of each other. Returns how hard they met, 0..1. */
  bump(car) {
    let hard = 0;
    for (const c of this.cars) {
      if (c.away > 0 || c.air) continue; // one thrown into the air is over your head, not in your way
      const dx = car.pos.x - c.x, dz = car.pos.z - c.z, d = Math.hypot(dx, dz), R = car.S && car.S.bike ? 2.4 : 3.4; // a bike can thread a gap a car cannot
      if (d >= R || d < 0.01) continue;
      car.pos.x += (dx / d) * (R - d);
      car.pos.z += (dz / d) * (R - d);
      const vn = (car.vx * dx + car.vz * dz) / d;
      if (vn < 0) {
        // hit hard enough, the other car is sent rolling and yours keeps some of its way
        const toss = vn < -14 && !c.air && !car.S?.bike;
        const keep = toss ? 0.55 : 1.1;
        car.vx -= (dx / d) * vn * keep;
        car.vz -= (dz / d) * vn * keep;
        hard = Math.max(hard, Math.min(1, -vn / 12));
        if (toss) {
          const k = Math.min(1, (-vn - 14) / 16), side = Math.sign((car.vx * Math.cos(c.yaw) - car.vz * Math.sin(c.yaw)) || 1);
          const vy = 3.5 + k * 5;
          this.toss(c, car.vx * 0.75, vy, car.vz * 0.75, { p: (Math.random() - 0.5) * 1.5, r: rollFor(vy, side, 0.3 + k * 0.4), y: (Math.random() - 0.5) * 3 });
          c.hp -= 40 + k * 50;
          hard = Math.max(hard, 0.8);
        }
      }
      if (!c.stalled) c.v *= 0.5;
    }
    return hard;
  }

  update(dt, t, obstacles, focus) {
    for (const c of this.cars) {
      if (c.away > 0) {
        if ((c.away -= dt) <= 0) this.rejoin(c, focus.x, focus.z);
        continue;
      }
      if (c.stalled) {
        // off the road: thrown, overturned or burnt; towed once nobody is near
        if (c.air || c.settle || c.over != null) tumble(c, c.group.position, dt, this.world.physics);
        c.x = c.group.position.x;
        c.z = c.group.position.z;
        if ((c.left += dt) > 25 && !(c.burn > 0) && !c.wrecked && Math.hypot(c.x - focus.x, c.z - focus.z) > 130) this.remove(c, 15);
        continue;
      }
      if (c.panic > 0) c.panic -= dt;
      // a car that has been shot up trails smoke
      if (c.hp < 50 && this.world.fx && Math.random() < (c.hp < 25 ? 20 : 7) * dt) {
        const k = c.hp < 25 ? 0.2 : 0.7;
        this.world.fx.emit({ x: c.x + Math.sin(c.yaw) * 1.5, y: 0.95, z: c.z + Math.cos(c.yaw) * 1.5, vx: (Math.random() - 0.5) * 0.6, vy: 1 + Math.random(), vz: (Math.random() - 0.5) * 0.6, life: 1.2 + Math.random(), size: c.hp < 25 ? 0.9 : 0.5, grow: 1.9, r: k, g: k, b: k, a: c.hp < 25 ? 0.55 : 0.3, drag: 1.2, lift: 0.9 });
      }
      let target = c.panic > 0 ? c.cruise * 1.7 : c.cruise;
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      // anything close ahead: other cars, the player, the player's car
      let held = false;
      const ahead = (ox, oz, reach) => {
        const rx = ox - c.x, rz = oz - c.z;
        const along = rx * fx + rz * fz, side = Math.abs(rx * fz - rz * fx);
        if (along > 0.5 && along < reach && side < 2.1) {
          target = Math.min(target, clamp((along - 6.5) * 1.3, 0, c.cruise * 1.7));
          held = true;
        }
      };
      // two cars can end up waiting on each other; after a while one simply goes
      if (c.pass > 0) c.pass -= dt;
      else for (const o of this.cars) if (o !== c && !(o.away > 0)) ahead(o.x, o.z, 17);
      c.wait = held && c.v < 0.3 ? c.wait + dt : 0;
      if (c.wait > 6) c.pass = 2.5;
      for (const o of obstacles) ahead(o.x, o.z, 15);

      if (c.turn) {
        target = Math.min(target, 7.5);
        c.v = damp(c.v, target, 2.5, dt);
        c.turn.t += (c.v * dt) / c.turn.len;
        if (c.turn.t >= 1) {
          c.from = c.to;
          c.to = c.turn.next;
          c.s = INNER;
          c.turn = null;
        }
      } else {
        const L = Math.abs(c.to.x - c.from.x) + Math.abs(c.to.z - c.from.z);
        const toLine = L - STOP - c.s;
        if (c.to.links.length >= 3 && toLine > -1) {
          const axis = c.to.x !== c.from.x ? 'ew' : 'ns';
          if (c.panic <= 0 && signalState(c.to, axis, t) !== 0 && toLine < 26) target = Math.min(target, clamp(toLine * 0.9, 0, c.cruise));
        }
        if (L - INNER - c.s < 22) target = Math.min(target, c.panic > 0 ? 11 : 8);
        c.v = damp(c.v, target, target < c.v ? 4.5 : 1.6, dt);
        if (c.v < 0.05 && target === 0) c.v = 0;
        c.s += c.v * dt;
        if (c.s >= L - INNER) {
          // choose the next street; never turn back unless there is no other way
          const opts = c.to.links.filter((n) => n !== c.from);
          const next = opts.length ? opts[Math.floor(Math.random() * opts.length)] : c.from;
          const dx = Math.sign(c.to.x - c.from.x), dz = Math.sign(c.to.z - c.from.z);
          const ex = Math.sign(next.x - c.to.x), ez = Math.sign(next.z - c.to.z);
          const p0 = { x: c.to.x - dx * INNER - dz * LANE, z: c.to.z - dz * INNER + dx * LANE };
          const p2 = { x: c.to.x + ex * INNER - ez * LANE, z: c.to.z + ez * INNER + ex * LANE };
          const k = (p2.x - p0.x) * dx + (p2.z - p0.z) * dz;
          const straight = dx === ex && dz === ez;
          const p1 = straight ? { x: (p0.x + p2.x) / 2, z: (p0.z + p2.z) / 2 } : { x: p0.x + dx * k, z: p0.z + dz * k };
          const len = Math.hypot(p1.x - p0.x, p1.z - p0.z) + Math.hypot(p2.x - p1.x, p2.z - p1.z);
          c.turn = { p0, p1, p2, t: 0, len: Math.max(len * 0.92, 1), next };
        }
      }
      this.place(c);
      c.yaw = dampAngle(c.yaw, c.want, 10, dt);
      c.group.position.set(c.x, 0.03, c.z);
      c.group.rotation.y = c.yaw;
      for (const w of c.wheels) w.rotation.x += (c.v / c.S.wr) * dt;
    }
  }
}
