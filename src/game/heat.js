import * as THREE from 'three';
import { Person } from '../entities/person.js';
import { POLICE_LOOK, SWAT_LOOK, ARMY_LOOK } from '../entities/character.js';
import { Car, charCar } from '../entities/car.js';
import { Chopper } from '../entities/chopper.js';
import { Boat } from '../entities/boat.js';
import { createGun } from './combat.js';
import { Army } from './army.js';
import { shootAtPlayer, shootFrom, stepPerson } from './shoot.js';
import { SEA } from '../world/layout.js';
import { angleDelta, clamp, damp, dampAngle, rng, hdr } from '../core/util.js';

export const MAX_HEAT = 6;
const ADD = { shots: 0.34, fight: 0.4, hurt: 0.7, kill: 1, ram: 0.7, theft: 0.6, blast: 1.2, wreck: 1, cop: 0.7 };
const GAP = { shots: 2.5, hurt: 0.7, fight: 0.7, ram: 0.7 }; // seconds before the same thing counts again
const LOSE = [0, 14, 22, 30, 38, 46, 58]; // seconds out of sight before each level lets go
const NOTE = ['', 'Officers are looking for you', 'Patrol cars are on you', 'Every unit in the city is on you', 'Tactical teams are moving in', 'Every tactical team is out', 'The army is here: trucks, a tank, gunships'];
const CALL = ['', 'Someone has called the police.', 'Patrol cars are coming for you.', 'A helicopter is up. Every unit is on you.', 'Tactical teams are moving in.', 'Every tactical team in the city is coming for you.', 'They have called in the army.'];
// who comes on foot and how they fight
const UNITS = {
  police: { look: POLICE_LOOK, n: 8, hp: 100, weapon: 'pistol', gap: [0.75, 1.5], burst: 1, dmg: [9, 14], skill: 1, reach: 26 },
  swat: { look: SWAT_LOOK, n: 10, hp: 190, weapon: 'smg', gap: [1.0, 1.8], burst: 4, dmg: [5, 8], skill: 0.7, reach: 32 },
  army: { look: ARMY_LOOK, n: 12, hp: 230, weapon: 'rifle', gap: [1.0, 1.7], burst: 3, dmg: [8, 12], skill: 0.8, reach: 40 },
};
// what they arrive in
const MOTOR = {
  police: { name: 'patrol car', style: 'sedan', color: 0xf2f2ee, n: 5, crew: 2, hp: 180, perf: { name: 'Patrol car', power: 10, top: 54, grip: 20 } },
  swat: { name: 'tactical truck', style: 'suv', color: 0x15171b, n: 3, crew: 4, hp: 320, perf: { name: 'Tactical truck', power: 9, top: 50, grip: 18 } },
  army: { name: 'army truck', style: 'truck', color: 0x4a5236, n: 3, crew: 4, hp: 420, perf: { name: 'Army truck', power: 8.5, top: 46, grip: 17 } },
};
// each level: who walks in, how many vehicles of each kind, what the helicopter does (1 watches, 2
// shoots), and at six the army's gunships and its tank
const PLAN = [
  null,
  { foot: 2, kind: 'police', cars: {}, heli: 0 },
  { foot: 2, kind: 'police', cars: { police: 2 }, heli: 0 },
  { foot: 3, kind: 'police', cars: { police: 3 }, heli: 1 },
  { foot: 2, kind: 'swat', cars: { police: 2, swat: 2 }, heli: 2 },
  { foot: 3, kind: 'swat', cars: { police: 2, swat: 3 }, heli: 2 },
  { foot: 3, kind: 'army', cars: { swat: 1, army: 3 }, heli: 2, gunships: 2 },
];
const AWAY = 1e5;
const LAUNCHES = [0, 0, 1, 2, 3, 3, 3]; // police boats on the water at each level, when you are afloat
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Vector3(), _t = new THREE.Vector3(), _v = new THREE.Vector3();
const RED = [hdr(0xff2a1a, 3.2), new THREE.Color(0x3a0806)], BLUE = [hdr(0x2a55ff, 3.4), new THREE.Color(0x070c3a)];

/**
 * The island's answer to violence, in six steps: officers on foot, patrol cars, every unit and a
 * helicopter, tactical teams, every tactical team, and the army with its trucks, a tank (army.js)
 * and two gunships. What you do where someone can see it raises the heat; stay out of everybody's
 * sight long enough and it passes.
 */
export class Heat {
  constructor(game, graph) {
    this.g = game;
    this.nodes = graph.nodes;
    this.r = rng(77);
    this.points = 0;
    this.level = 0;
    this.unseen = 0;
    this.grab = 0;
    this.clock = 0;
    this.siren = 0;
    this.downed = 0; // officers killed in this chase
    this.last = {};
    this.craftT = 0;
    this.cops = [];
    this.cars = [];
    this.chopper = new Chopper(game.world);
    // the army's two gunships, circling wider and higher than the police
    this.gunships = [new Chopper(game.world, { army: true, radius: 58, lift: 14, side: -16 }), new Chopper(game.world, { army: true, radius: 75, lift: 26, side: 30 })];
    for (const gs of this.gunships) gs.rocketT = 5;
    this.army = new Army(game, this);
    // launches for when you take to the water, kept out of sight like everything else
    this.craft = [];
    this.dock = [0, 1, 2].map(() => {
      const b = new Boat(game.world, AWAY, AWAY, 0, { color: 0xf2f2ee, trim: 0x1f2c4d, name: 'Police launch' });
      b.lost = true; // a sunk launch is not replaced at a mooring; it is sent again when wanted
      b.full = b.hp = 320;
      b.bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.26), new THREE.MeshBasicMaterial());
      b.bar.position.set(0, 1.0, 0.95);
      b.hull.add(b.bar);
      b.group.visible = false;
      b.unit = { on: false };
      return b;
    });
    this.afloat = 0; // seconds since you were last in a boat
    // a block across the road ahead of you, and the spikes laid in front of it
    this.block = null;
    this.blockT = 6;
    this.strip = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.07, 0.42), new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.5, metalness: 0.6 }));
    for (let i = 0; i < 24; i++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 4), this.strip.material);
      tooth.position.set(-5.5 + i * 0.48, 0.09, (i % 2 ? 0.1 : -0.1));
      this.strip.add(tooth);
    }
    this.strip.visible = false;
    game.world.scene.add(this.strip);
    // everyone is made once and kept out of sight until called, so nothing is built mid-chase
    this.idle = { police: [], swat: [], army: [] };
    for (const [kind, U] of Object.entries(UNITS)) {
      for (let i = 0; i < U.n; i++) {
        const c = new Person(game.world, U.look(this.r));
        c.kind = kind;
        c.gun = createGun(U.weapon);
        c.c.hold(c.gun);
        c.c.root.visible = false;
        this.idle[kind].push(c);
      }
    }
    this.garage = [];
    for (const [kind, M] of Object.entries(MOTOR)) {
      for (let i = 0; i < M.n; i++) {
        const car = new Car(game.world, AWAY, 0, 0, { style: M.style, color: M.color, police: kind !== 'army', perf: M.perf });
        car.bars = [];
        if (kind !== 'army') {
          const y = car.S.roof[1];
          const bar = (x, pair) => {
            const m = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.26), new THREE.MeshBasicMaterial());
            m.position.set(x, y + 0.195, car.S.roof[0] + 0.1);
            m.pair = pair;
            car.body.add(m);
            return m;
          };
          car.bars = [bar(-0.34, RED), bar(0.34, BLUE)];
        }
        car.group.visible = false;
        car.unit = { kind, state: 'off', crew: M.crew };
        this.garage.push(car);
      }
    }
  }

  /** Something you did. It only counts if somebody was there to see it. */
  crime(kind) {
    const g = this.g, at = g.focusPos;
    if (g.life.busy || g.state !== 'play') return;
    if (!this.chopper.on && !this.cops.some((c) => !c.fall) && !g.npcs.witness(at.x, at.z, 75)) return;
    // a burst of fire is one offence, not thirty; and noise alone only brings the patrol cars
    const gap = GAP[kind];
    if (gap) {
      if (g.time - (this.last[kind] ?? -9) < gap) return;
      this.last[kind] = g.time;
      if (kind === 'shots' && this.points >= 2) return this.raise(this.points);
    }
    // past five stars it takes keeping it up to bring the army
    this.raise(this.points + ADD[kind] * (this.points >= 5 ? 0.5 : 1));
  }

  /** An alarm that needs no witness: the heat is at least `level` from now on. */
  alarm(level) {
    this.raise(Math.max(this.points, level));
  }

  raise(points) {
    this.points = Math.min(points, MAX_HEAT + 0.99);
    this.unseen = 0;
    const level = Math.min(MAX_HEAT, Math.floor(this.points));
    if (level <= this.level) return;
    this.level = level;
    this.clock = 0.6;
    this.g.hud.toast(CALL[level]);
  }

  /** An officer is struck. Returns 'killed', 'down' or 'hurt'. */
  shot(c, damage, dir, at, shove = 2.2) {
    c.hp -= damage;
    this.raise(Math.max(this.points, 2));
    if (c.hp > 45) return 'hurt';
    return this.fell(c, _v.set(dir.x * 0.5, 0.3, dir.z * 0.5), _t.copy(dir).multiplyScalar(c.hp <= 0 ? shove * 1.5 : shove), at);
  }

  fell(c, vel, push, at) {
    c.dead = c.hp <= 0;
    c.gone = 0;
    c.knock(vel, push, at);
    if (!c.dead) return 'down';
    this.downed++;
    this.raise(Math.max(this.points, 2) + ADD.cop);
    this.g.combat.drop(c.x, c.y, c.z, 0);
    return 'killed';
  }

  ray(ox, oy, oz, dx, dy, dz, max, out) {
    out.t = max;
    out.n = null;
    for (const c of this.cops) {
      const t = c.ray(ox, oy, oz, dx, dy, dz, out.t);
      if (t < out.t) { out.t = t; out.n = c; out.head = c.head; }
    }
    return out;
  }

  /** A moving car against the officers on foot. */
  sweep(car) {
    const v = Math.hypot(car.vx, car.vz);
    if (v < 2.5) return;
    const fx = Math.sin(car.yaw) * 1.25, fz = Math.cos(car.yaw) * 1.25;
    for (const c of this.cops) {
      if (c.fall) continue;
      const dx = c.x - car.pos.x, dz = c.z - car.pos.z;
      if (Math.hypot(dx - fx, dz - fz) > 1.25 && Math.hypot(dx + fx, dz + fz) > 1.25) continue;
      c.hp -= (v - 2) * 8.5;
      this.raise(Math.max(this.points, 2));
      this.fell(c, _v.set(car.vx * 1.05, 1.6 + v * 0.14, car.vz * 1.05), _t.set(dx, 0, dz).normalize().multiplyScalar(1.5), new THREE.Vector3(c.x, c.y + 0.9, c.z));
      this.g.audio.thud(0.8);
    }
  }

  /** Damage to the helicopter. Returns true when this brings it down. */
  hitChopper(damage) {
    this.raise(Math.max(this.points, 3));
    if (!this.chopper.hit(damage)) return false;
    this.raise(this.points + ADD.wreck);
    this.g.hud.toast('The helicopter is going down.');
    return true;
  }

  /** Damage to an army gunship. Returns true when this brings it down. */
  hitGunship(gs, damage) {
    if (!gs.hit(damage)) return false;
    this.raise(this.points + ADD.wreck * 0.5);
    this.g.hud.toast('A gunship is going down.');
    return true;
  }

  /** Damage to a police launch. Returns true when this sinks it. */
  hitCraft(b, damage) {
    this.raise(Math.max(this.points, 2));
    if (!b.hit(damage)) return false;
    this.raise(this.points + ADD.wreck);
    this.g.hud.toast('The launch is going down.');
    return true;
  }

  /** Send a launch after you from open water some way off. */
  launch() {
    const g = this.g, P = g.focusPos, h = g.world.physics.h, b = this.dock.find((o) => !o.unit.on);
    if (!b) return;
    for (let k = 0; k < 14; k++) {
      const a = this.r() * 6.283, R = this.r.range(170, 240), x = P.x + Math.cos(a) * R, z = P.z + Math.sin(a) * R;
      // deep water there, and deep water all the way to you
      let clear = true;
      for (let u = 0; u <= 1 && clear; u += 0.125) clear = h(P.x + (x - P.x) * u, P.z + (z - P.z) * u) < SEA - 1.3 || u < 0.1;
      if (!clear) continue;
      b.home = { x, z, yaw: Math.atan2(P.x - x, P.z - z) };
      b.reset();
      Object.assign(b.unit, { on: true, leaving: false, shootT: 2, burst: 0, gone: 0 });
      this.craft.push(b);
      return;
    }
  }

  stow(b) {
    b.unit.on = false;
    b.group.visible = false;
    b.pos.set(AWAY, SEA, AWAY);
    const i = this.craft.indexOf(b);
    if (i >= 0) this.craft.splice(i, 1);
  }

  updateCraft(dt, t, quiet) {
    const g = this.g, P = g.focusPos, v = g.vehicle, onWater = !!v && v.kind === 'boat';
    this.afloat = onWater ? 0 : this.afloat + dt;
    const want = this.level && this.afloat < 12 && !quiet ? LAUNCHES[this.level] : 0;
    if (this.craft.filter((b) => !b.unit.leaving && !(b.sinking > 0) && !(b.down > 0)).length < want && (this.craftT -= dt) <= 0) {
      this.craftT = 4;
      this.launch();
    }
    const on = Math.floor(t * 5) % 2;
    for (const b of [...this.craft]) {
      const u = b.unit, dx = P.x - b.pos.x, dz = P.z - b.pos.z, d = Math.hypot(dx, dz);
      b.bar.material.color.copy(on ? BLUE[0] : RED[0]);
      if (b.down > 0 && !b.group.visible) { this.stow(b); continue; }
      if (b.sinking > 0 || b.down > 0) { b.update(dt, null, false, t); continue; }
      if (!this.level || this.afloat > 12) u.leaving = true;
      let ctl;
      if (u.leaving) {
        // away from you, and gone once nobody could be watching
        ctl = { gas: 1, turn: clamp(angleDelta(b.yaw, Math.atan2(-dx, -dz)) * 1.6, -1, 1) };
        if ((u.gone += dt) > 25 || d > 280) { this.stow(b); continue; }
      } else {
        // run at where you will be, ease off alongside, and never quite stop
        const lead = onWater ? clamp(d / 40, 0, 1.2) : 0, tx = P.x + (onWater ? v.vx * lead : 0), tz = P.z + (onWater ? v.vz * lead : 0);
        const err = angleDelta(b.yaw, Math.atan2(tx - b.pos.x, tz - b.pos.z));
        ctl = { gas: quiet ? 0 : d > 26 ? 1 : d > 13 ? 0.35 : -0.2, turn: clamp(err * 1.7, -1, 1) };
        if (!quiet && this.level >= 2 && d < 60 && (u.shootT -= dt) <= 0) {
          if (u.burst > 0) {
            u.burst--;
            u.shootT = u.burst ? 0.13 : this.r.range(1.6, 2.8);
            shootFrom(g, this.r, _m.set(b.pos.x, b.pos.y + 1.5, b.pos.z), b.pos.x, b.pos.z, d, { skill: 0.8, reach: 46, dmg: [6, 10] });
          } else if (this.sees(b.pos.x, b.pos.y + 1.5, b.pos.z, 70)) u.burst = 3;
          else u.shootT = 0.5;
        }
      }
      b.update(dt, null, false, t, ctl);
    }
  }

  // ---------------------------------------------------------------- roadblocks and spikes
  /** Put two cars across the street some way ahead of you, with a strip of spikes in front of them. */
  barricade() {
    const g = this.g, car = g.car, P = g.focusPos;
    if (this.block || this.level < 3 || !g.vehicle || g.vehicle !== car) return;
    const sp = Math.hypot(car.vx, car.vz);
    if (sp < 6) return;
    // the streets run square to each other: which way are you going, and which crossing is next but one?
    const ax = Math.abs(car.vx) > Math.abs(car.vz) ? { x: Math.sign(car.vx), z: 0 } : { x: 0, z: Math.sign(car.vz) };
    let node = null, best = Infinity;
    for (const n of this.nodes) {
      const along = (n.x - P.x) * ax.x + (n.z - P.z) * ax.z, off = Math.abs((n.x - P.x) * ax.z - (n.z - P.z) * ax.x);
      if (along < 95 || along > 260 || off > 7 || along >= best) continue;
      best = along;
      node = n;
    }
    if (!node) return;
    const free = this.garage.filter((c) => c.unit.kind === 'police' && c.unit.state === 'off' && !c.wrecked && !(c.burn > 0)).slice(0, 2);
    if (!free.length) return;
    const bx = node.x - ax.x * 26, bz = node.z - ax.z * 26, px = -ax.z, pz = ax.x;
    free.forEach((c, i) => {
      const s = free.length === 1 ? 0 : i ? 2.5 : -2.5;
      c.pos.set(bx + px * s, 0, bz + pz * s);
      c.yaw = Math.atan2(px, pz) + (i ? Math.PI : 0);
      c.vx = c.vz = c.spin = c.pitch = c.roll = 0;
      c.air = c.settle = c.over = null;
      c.hp = MOTOR.police.hp;
      c.mend();
      c.place();
      c.group.visible = true;
      Object.assign(c.unit, { state: 'block', crew: 2, repath: 0, stuck: 0, rev: 0, at: node, next: node, wait: 0, gone: 0 });
      this.cars.push(c);
    });
    const sx = bx - ax.x * 38, sz = bz - ax.z * 38;
    this.strip.position.set(sx, g.world.physics.groundAt(sx, sz, 1) + 0.04, sz);
    this.strip.rotation.y = ax.x ? Math.PI / 2 : 0;
    this.strip.visible = true;
    this.block = { cars: free, x: bx, z: bz, ax, sx, sz, t: 0, manned: false };
    g.hud.toast('Roadblock ahead.');
  }

  /** Take the block away: the cars join the chase or go home. */
  lift(join) {
    const B = this.block;
    if (!B) return;
    this.block = null;
    this.strip.visible = false;
    this.blockT = 14;
    for (const c of B.cars) {
      if (c.unit.state !== 'block') continue;
      for (const o of [...this.cops]) if (o.car === c && !o.fall) this.retire(o);
      if (join && this.level) Object.assign(c.unit, { state: 'drive', repath: 0, at: this.nearest(c.pos.x, c.pos.z), next: this.nearest(c.pos.x, c.pos.z) });
      else this.parkCar(c);
    }
  }

  updateBlock(dt) {
    const g = this.g, B = this.block, P = g.focusPos, car = g.car;
    if (!B) {
      if (this.level >= 3 && (this.blockT -= dt) <= 0) {
        this.blockT = 3;
        this.barricade();
      }
      return;
    }
    B.t += dt;
    const along = (P.x - B.x) * B.ax.x + (P.z - B.z) * B.ax.z, d = Math.hypot(P.x - B.x, P.z - B.z);
    // you are through, or went another way, or it has stood long enough to be in everybody's way
    if (this.level < 3 || along > 60 || d > 300 || B.t > 45) return this.lift(along > 0);
    if (!B.manned && d < 90) {
      B.manned = true;
      for (const c of B.cars) {
        if (c.unit.state !== 'block') continue;
        for (let k = 0; k < 2 && c.unit.crew > 0; k++) {
          const s = k ? 2.2 : -2.2, x = c.pos.x + B.ax.x * 2.6 - B.ax.z * s, z = c.pos.z + B.ax.z * 2.6 + B.ax.x * s;
          if (this.officer('police', x, c.pos.y, z, c)) c.unit.crew--;
        }
      }
    }
    // the spikes: any wheel of yours that crosses the strip goes flat
    if (this.strip.visible && g.vehicle && g.vehicle === car) {
      const s = Math.sin(car.yaw), k = Math.cos(car.yaw);
      let popped = false;
      car.wheels.forEach((w, i) => {
        const p = w.parent.position, wx = car.pos.x + s * p.z + k * p.x, wz = car.pos.z + k * p.z - s * p.x;
        const a = (wx - B.sx) * B.ax.x + (wz - B.sz) * B.ax.z, l = Math.abs((wx - B.sx) * B.ax.z - (wz - B.sz) * B.ax.x);
        if (Math.abs(a) < 0.5 && l < 5.9 && car.pump(i, true)) popped = true;
      });
      if (popped) {
        g.audio.thud(0.8);
        g.hud.toast('Spikes. She will not steer the same on the rims.');
      }
    }
  }

  /** A police vehicle has burnt out: whoever was still aboard is lost with it. */
  wreck(car) {
    car.unit.state = 'dead';
    car.unit.crew = 0;
    car.vx = car.vz = 0;
    charCar(car.body, true);
    for (const b of car.bars) b.visible = false;
  }

  /** The wreck has been cleared away. */
  clear(car) {
    charCar(car.body, false);
    for (const b of car.bars) b.visible = true;
    if (this.cars.includes(car)) this.parkCar(car);
  }

  /** Can someone at (x, y, z) see you? */
  sees(x, y, z, range) {
    const P = this.g.focusPos;
    _d.set(P.x - x, P.y + 1.2 - y, P.z - z);
    const d = _d.length();
    if (d > range) return false;
    _d.divideScalar(d);
    return this.g.world.physics.raycast(x, y, z, _d.x, _d.y, _d.z, d) >= d - 0.7;
  }

  nearest(x, z) {
    let best = null, bd = Infinity;
    for (const n of this.nodes) {
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  /** The crossing to make for after `a` on the way to `b`. */
  route(a, b) {
    if (a === b) return b;
    const prev = new Map([[b, null]]), queue = [b];
    while (queue.length) {
      const n = queue.shift();
      if (n === a) break;
      for (const m of n.links) if (!prev.has(m)) { prev.set(m, n); queue.push(m); }
    }
    return prev.get(a) || b;
  }

  /** A place to stand near you, out of the camera's sight if there is one. */
  spot() {
    const g = this.g, P = g.focusPos, ph = g.world.physics, r = this.r, cam = g.camera;
    cam.getWorldDirection(_d);
    for (let i = 0; i < 16; i++) {
      const a = r() * 6.283, R = r.range(36, 58);
      const x = P.x + Math.cos(a) * R, z = P.z + Math.sin(a) * R;
      if (i < 11 && (x - cam.position.x) * _d.x + (z - cam.position.z) * _d.z > 0) continue;
      if (ph.h(x, z) < SEA + 0.3) continue;
      const y = ph.groundAt(x, z, P.y, 0.6);
      if (Math.abs(y - P.y) > 2.5) continue;
      if (ph.query(x - 0.5, z - 0.5, x + 0.5, z + 0.5).some((b) => b.y0 < y + 1.7 && b.y1 > y + 0.6)) continue;
      return _p.set(x, y, z);
    }
    return null;
  }

  officer(kind, x, y, z, car = null) {
    const c = this.idle[kind].pop();
    if (!c) return null;
    c.restore();
    c.hp = UNITS[kind].hp;
    Object.assign(c, { x, y, z, yaw: Math.atan2(this.g.focusPos.x - x, this.g.focusPos.z - z), speed: 0, shootT: this.r.range(0.8, 1.6), burst: 0, veer: 0, veerT: 0, stuck: 0, leaving: false, gone: 0, car });
    c.c.root.position.set(x, y, z);
    c.c.root.visible = true;
    this.cops.push(c);
    return c;
  }

  retire(c) {
    c.c.root.visible = false;
    this.cops.splice(this.cops.indexOf(c), 1);
    this.idle[c.kind].push(c);
    if (c.car && !c.dead && c.car.unit.state !== 'off' && c.car.unit.state !== 'dead') c.car.unit.crew++;
  }

  sendCar(kind) {
    const car = this.garage.find((c) => c.unit.kind === kind && c.unit.state === 'off' && !c.wrecked && !(c.burn > 0));
    if (!car) return;
    const P = this.g.focusPos;
    const far = this.nodes.filter((n) => Math.hypot(n.x - P.x, n.z - P.z) > 150).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
    const n = far[this.r.int(0, Math.min(3, far.length - 1))];
    if (!n) return;
    const next = this.route(n, this.nearest(P.x, P.z));
    car.pos.set(n.x, 0, n.z);
    car.yaw = Math.atan2(next.x - n.x, next.z - n.z);
    car.vx = car.vz = car.spin = car.pitch = car.roll = 0;
    car.air = car.settle = car.over = null;
    car.mend();
    car.hp = MOTOR[kind].hp;
    car.place();
    car.group.visible = true;
    Object.assign(car.unit, { state: 'drive', crew: MOTOR[kind].crew, repath: 0, stuck: 0, rev: 0, at: n, next, wait: 0, gone: 0 });
    this.cars.push(car);
  }

  parkCar(car) {
    car.group.visible = false;
    car.unit.state = 'off';
    car.pos.x = AWAY;
    const i = this.cars.indexOf(car);
    if (i >= 0) this.cars.splice(i, 1);
  }

  /** The heat has passed: everyone turns for home. */
  standDown(text) {
    this.level = this.points = this.unseen = this.downed = 0;
    this.g.hud.toast(text);
    for (const c of this.cops) { c.leaving = true; c.gone = 0; }
    this.lift(false);
    for (const car of this.cars) if (car.unit.state !== 'dead') { car.unit.state = 'leave'; car.unit.gone = 0; }
    for (const b of this.craft) b.unit.leaving = true;
    this.chopper.leaving = true;
    for (const gs of this.gunships) gs.leaving = true;
    this.army.stand(true);
    this.g.jobs.escaped();
  }

  /** Clear everything at once, as when you are taken away. */
  reset() {
    this.level = this.points = this.unseen = this.grab = this.downed = 0;
    for (const c of [...this.cops]) { c.car = null; this.retire(c); }
    this.lift(false);
    for (const car of [...this.cars]) if (car.unit.state !== 'dead') this.parkCar(car);
    for (const b of [...this.craft]) this.stow(b);
    this.chopper.away();
    for (const gs of this.gunships) gs.away();
    this.army.reset();
  }

  bust() {
    const g = this.g, P = g.world.places;
    if (g.life.busy) return;
    const fine = Math.min(80 + g.jobs.loot, g.life.money);
    g.life.scene('Booked', `Fine and takings · $${fine.toLocaleString('en-US')} · ammunition taken`, 2, () => {
      if (g.vehicle) g.eject();
      this.reset();
      g.jobs.fail('Arrested.');
      g.life.money -= fine;
      g.combat.confiscate();
      g.player.teleport(P.policeFront.x, P.policeFront.z, 0);
      g.rig.snap(g.focus());
    });
  }

  note() {
    return !this.level ? '' : this.unseen > 2.5 ? 'Out of sight. Stay hidden.' : NOTE[this.level];
  }

  update(dt, t) {
    const g = this.g, quiet = g.combat.dead || g.life.busy || g.state !== 'play', plan = PLAN[this.level], heli = this.chopper;
    if (this.level) {
      let seen = heli.on && !heli.falling && !heli.leaving && this.sees(heli.pos.x, heli.pos.y - 1.5, heli.pos.z, 130);
      if (!seen) for (const c of this.cops) if (!c.fall && !c.leaving && this.sees(c.x, c.y + 1.6, c.z, 60)) { seen = true; break; }
      if (!seen) for (const car of this.cars) if (car.unit.state !== 'leave' && car.unit.state !== 'dead' && this.sees(car.pos.x, car.pos.y + 1.3, car.pos.z, 70)) { seen = true; break; }
      if (!seen) for (const b of this.craft) if (!b.unit.leaving && !(b.sinking > 0) && this.sees(b.pos.x, b.pos.y + 1.5, b.pos.z, 90)) { seen = true; break; }
      if (!seen) for (const gs of this.gunships) if (gs.on && !gs.falling && !gs.leaving && this.sees(gs.pos.x, gs.pos.y - 1.5, gs.pos.z, 140)) { seen = true; break; }
      const T = this.army.tank;
      if (!seen && T.state === 'block' && this.sees(T.pos.x, T.pos.y + 2.2, T.pos.z, 190)) seen = true;
      this.unseen = seen ? 0 : this.unseen + dt;
      if (this.unseen > LOSE[this.level]) this.standDown('You lost them.');
    }
    if (this.level && !quiet && (this.clock -= dt) <= 0) {
      this.clock = this.level >= 4 ? 1.6 : 2.5;
      if (this.cops.filter((c) => !c.dead && !c.leaving && !c.car).length < plan.foot) {
        const s = this.spot();
        if (s) this.officer(plan.kind, s.x, s.y, s.z);
      }
      for (const kind in plan.cars) {
        if (this.cars.filter((c) => c.unit.kind === kind && c.unit.state !== 'leave' && c.unit.state !== 'dead').length < plan.cars[kind]) this.sendCar(kind);
      }
      if (plan.heli && !heli.on && heli.rest <= 0) heli.launch(g.focusPos);
      for (let i = 0; i < (plan.gunships || 0); i++) {
        const gs = this.gunships[i];
        if (gs.on || gs.rest > 0) continue;
        gs.launch(g.focusPos);
        gs.hp = 900;
      }
    }
    this.updateCops(dt, quiet);
    this.updateCars(dt, t, quiet);
    this.updateCraft(dt, t, quiet);
    this.updateBlock(dt);
    this.army.update(dt, t, quiet);
    // the helicopter: when you fly it flies with you
    const mine = g.vehicle, flying = mine && (mine.kind === 'heli' || mine === g.plane) && (mine.altitude ?? 0) > 8;
    const air = flying ? { yaw: mine.yaw, speed: Math.abs(mine.speed ?? mine.v ?? 0) } : null;
    if (heli.update(dt, t, g.focusPos, g.sky.night, air) === 'crash') g.combat.blast(heli.pos.x, heli.pos.y, heli.pos.z, 10, false);
    this.rotor = heli.on ? clamp(1.1 - heli.pos.distanceTo(g.camera.position) / 150, 0, 1) : 0;
    this.updateGunships(dt, t, quiet, air);
    if (heli.on && !heli.falling && !heli.leaving && !quiet && plan && plan.heli > 1) {
      const d = heli.pos.distanceTo(g.focusPos);
      if ((heli.shootT -= dt) <= 0) {
        if (heli.burst > 0) {
          heli.burst--;
          heli.shootT = heli.burst ? 0.11 : this.r.range(2, 3.4);
          shootFrom(g, this.r, _m.copy(heli.pos).setY(heli.pos.y - 0.9), heli.pos.x, heli.pos.z, d, { skill: 0.42, reach: 60, dmg: [5, 8] });
        } else if (d < 75 && this.sees(heli.pos.x, heli.pos.y - 1.5, heli.pos.z, 90)) heli.burst = 5;
        else heli.shootT = 0.5;
      }
    }
  }

  /** The army's gunships: they circle, rake you with their guns and now and then send a rocket. */
  updateGunships(dt, t, quiet, air) {
    const g = this.g, P = g.focusPos;
    for (const gs of this.gunships) {
      if (gs.update(dt, t, P, g.sky.night, air) === 'crash') g.combat.blast(gs.pos.x, gs.pos.y, gs.pos.z, 10, false);
      if (!gs.on) continue;
      this.rotor = Math.max(this.rotor, clamp(1.1 - gs.pos.distanceTo(g.camera.position) / 150, 0, 1));
      if (gs.falling || gs.leaving || quiet) continue;
      if (this.level < 6) { gs.leaving = true; continue; }
      const d = gs.pos.distanceTo(P), sees = () => d < 120 && this.sees(gs.pos.x, gs.pos.y - 1.5, gs.pos.z, 130);
      if ((gs.shootT -= dt) <= 0) {
        if (gs.burst > 0) {
          gs.burst--;
          gs.shootT = gs.burst ? 0.09 : this.r.range(1.8, 3);
          shootFrom(g, this.r, _m.copy(gs.pos).setY(gs.pos.y - 0.9), gs.pos.x, gs.pos.z, d, { skill: 0.45, reach: 70, dmg: [6, 9] });
        } else if (sees()) gs.burst = 6;
        else gs.shootT = 0.5;
      }
      if ((gs.rocketT -= dt) <= 0) {
        gs.rocketT = this.r.range(9, 14);
        if (d > 25 && sees()) {
          const v = g.vehicle, lead = d / 75;
          _t.set(P.x + (v?.vx ?? 0) * lead + this.r.range(-5, 5), P.y + 0.5, P.z + (v?.vz ?? 0) * lead + this.r.range(-5, 5));
          this.army.shoot(_m.copy(gs.pos).setY(gs.pos.y - 0.5), _t, { speed: 75, radius: 5.5, rocket: true });
          g.audio.whoosh();
        }
      }
    }
  }

  updateCops(dt, quiet) {
    const g = this.g, P = g.focusPos, ph = g.world.physics, r = this.r, cam = g.camera.position;
    let close = false, firing = 0;
    const most = this.level + 1; // however many are here, only so many shoot at once
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const c = this.cops[i], U = UNITS[c.kind];
      if (c.fall) {
        if (c.dead) {
          c.rag.step(dt);
          if ((c.gone += dt) > 30 && (c.x - cam.x) ** 2 + (c.z - cam.z) ** 2 > 45 * 45) this.retire(c);
          continue;
        }
        if (c.fallen(dt, 3.5)) continue;
      }
      const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz);
      let face = Math.atan2(dx, dz), speed = 0, pose = 'walk', aim = 0;
      if (c.leaving) {
        face += Math.PI;
        speed = 2.4;
        if ((c.gone += dt) > 9 || d > 70) { this.retire(c); continue; }
      } else if (!quiet) {
        const los = d < 60 && this.sees(c.x, c.y + 1.55, c.z, 60);
        if (this.level >= 2 && los && d < U.reach) {
          pose = 'aim';
          aim = Math.atan2(P.y + 1.1 - (c.y + 1.4), d);
          if (c.burst > 0) {
            firing++;
            if ((c.shootT -= dt) <= 0) { c.shootT = 0.1; c.burst--; shootAtPlayer(g, r, c, d, U); if (!c.burst) c.shootT = r.range(U.gap[0], U.gap[1]); }
          } else if ((c.shootT -= dt) <= 0) {
            if (firing < most) { c.burst = U.burst; c.shootT = 0; firing++; }
            else c.shootT = r.range(0.2, 0.6);
          }
        } else if (d > 1.7) {
          speed = d > 6 ? 5.9 : 3;
          face += c.veer;
          if (los && d < 12) pose = 'aim';
        } else pose = 'aim';
        if (this.level === 1 && d < 2.1 && Math.abs(P.y - c.y) < 1.5 && Math.abs(g.speedNow) < 2.5) close = true;
      }
      c.yaw = dampAngle(c.yaw, face, 9, dt);
      c.speed = damp(c.speed, speed, 8, dt);
      // boxed in by a wall: go round it for a moment
      c.stuck = stepPerson(ph, c, dt) ? c.stuck + dt : 0;
      if (c.stuck > 0.35) { c.veer = (r.chance(0.5) ? 1 : -1) * 1.35; c.veerT = 1.3; c.stuck = 0; }
      if (c.veerT > 0 && (c.veerT -= dt) <= 0) c.veer = 0;
      c.c.root.position.set(c.x, c.y, c.z);
      c.c.root.rotation.set(0, c.yaw, 0);
      c.c.update(dt, c.speed, pose, aim);
    }
    this.grab = close ? this.grab + dt : 0;
    if (this.grab > 0.9) this.bust();
  }

  updateCars(dt, t, quiet) {
    const g = this.g, P = g.focusPos, fleeing = !!g.vehicle && Math.abs(g.speedNow) > 5;
    let loud = 0;
    for (const car of [...this.cars]) {
      const u = car.unit, d = Math.hypot(P.x - car.pos.x, P.z - car.pos.z);
      const on = Math.floor(t * 5) % 2;
      if (car.bars.length) {
        car.bars[0].material.color.copy(RED[on]);
        car.bars[1].material.color.copy(BLUE[1 - on]);
      }
      if (u.state === 'dead' || u.state === 'block') { car.update(dt, null); continue; }
      if (u.state === 'stopped') {
        car.update(dt, null);
        // you got away from this crew: back in the car and after you
        if (d > 80 && (u.wait += dt) > 1.2) {
          for (const c of [...this.cops]) if (c.car === car && !c.fall) this.retire(c);
          u.state = u.crew ? 'drive' : 'leave';
          u.gone = u.repath = 0;
        }
        continue;
      }
      let tx, tz, final = false;
      if (u.state === 'leave') {
        if ((u.gone += dt) > 30 || d > 190) { this.parkCar(car); continue; }
        // away from you, by whichever street leads furthest
        if ((u.repath -= dt) <= 0) {
          u.repath = 1.5;
          u.at = this.nearest(car.pos.x, car.pos.z);
          u.next = u.at.links.reduce((a, b) => (Math.hypot(a.x - P.x, a.z - P.z) > Math.hypot(b.x - P.x, b.z - P.z) ? a : b));
        }
      } else if (!quiet && d < 45 && this.sees(car.pos.x, car.pos.y + 1.3, car.pos.z, 45)) {
        // straight at you; if you are driving, at where you are about to be
        const lead = fleeing ? clamp(d / 30, 0, 0.8) : 0, c = g.car;
        tx = P.x + (fleeing ? c.vx * lead : 0);
        tz = P.z + (fleeing ? c.vz * lead : 0);
        final = true;
      } else if ((u.repath -= dt) <= 0) {
        u.repath = 0.5;
        u.at = this.nearest(car.pos.x, car.pos.z);
        u.next = this.route(u.at, this.nearest(P.x, P.z));
      }
      if (!final) {
        // keep to the street: reach the crossing first, then turn for the next one, on the right-hand side
        const a = u.at, b = u.next, ex = b.x - a.x, ez = b.z - a.z, L = Math.hypot(ex, ez);
        if (L < 1) { tx = P.x; tz = P.z; final = u.state !== 'leave'; }
        else {
          const off = Math.abs((car.pos.x - a.x) * ez - (car.pos.z - a.z) * ex) / L;
          const n = off > 7 ? a : b;
          tx = n.x - (ez / L) * 3;
          tz = n.z + (ex / L) * 3;
        }
      }
      const err = angleDelta(car.yaw, Math.atan2(tx - car.pos.x, tz - car.pos.z)), v = car.speed;
      const reach = Math.hypot(tx - car.pos.x, tz - car.pos.z);
      let cruise = final ? (fleeing ? clamp(Math.abs(g.speedNow) + 7, 14, 40) : clamp(d * 0.9, 0, 24)) : reach < 24 ? 11 : 23;
      if (Math.abs(err) > 0.5) cruise = Math.min(cruise, 9);
      const ctl = { turn: clamp(err * 2.2, -1, 1), gas: v < cruise - 1 ? 1 : v > cruise + 2 ? -1 : 0, hand: false };
      if (final && d < 13 && !fleeing) {
        ctl.gas = v > 1 ? -1 : 0;
        ctl.hand = v <= 1;
        if (Math.abs(v) < 1.5) {
          // out they get, from both sides
          u.state = 'stopped';
          u.wait = 0;
          for (let k = 0; k < 4 && u.crew > 0; k++) {
            const s = k % 2 ? -1.7 : 1.7, back = k > 1 ? -1.6 : 0.4;
            const x = car.pos.x + Math.cos(car.yaw) * s + Math.sin(car.yaw) * back, z = car.pos.z - Math.sin(car.yaw) * s + Math.cos(car.yaw) * back;
            if (this.officer(u.kind, x, car.pos.y, z, car)) u.crew--;
          }
        }
      }
      u.stuck = Math.abs(v) < 0.8 && ctl.gas > 0 ? u.stuck + dt : Math.max(0, u.stuck - dt);
      if (u.stuck > 1.4) { u.rev = 1.3; u.stuck = 0; u.revTurn = -Math.sign(err) || 1; }
      if (u.rev > 0) { u.rev -= dt; ctl.gas = -1; ctl.turn = u.revTurn; }
      car.update(dt, ctl);
      if (u.state === 'drive') loud = Math.max(loud, clamp(1 - d / 220, 0, 1));
    }
    this.siren = loud;
  }
}
