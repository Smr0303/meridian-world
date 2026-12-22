import * as THREE from 'three';
import { Car, CARS, charCar } from '../entities/car.js';
import { Person } from '../entities/person.js';
import { randomLook } from '../entities/character.js';
import { automate, steerTo, follow, halt, clearNear, nearestNode, beacon, money, clock } from './streetdriver.js';
import { streetPanel } from './streethud.js';
import { clamp, hdr, rng } from '../core/util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
const TITLE = { cop: 'Vigilante', medic: 'Paramedic', fire: 'Firefighter' };
const HINT = { cop: 'Press T to go after wanted drivers.', medic: 'Press T to start taking calls.', fire: 'Press T to go on call. Hold the mouse button to use the hose.' };
const RUNNERS = [['sedan', 0x1d2228, 'black saloon'], ['hatch', 0xb3261e, 'red hatchback'], ['coupe', 0x1f4e8c, 'blue coupé'], ['muscle', 0xe9e4d8, 'white muscle car'], ['sedan', 0x2f6b4f, 'green saloon'], ['coupe', 0x8a9199, 'grey coupé']];

const box = (parent, w, h, d, x, y, z, color, o = {}) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), o.basic ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.5, metalness: o.metal ?? 0.1 }));
  m.position.set(x, y, z);
  m.castShadow = !o.basic;
  if (o.basic) m.userData.noAO = true;
  parent.add(m);
  return m;
};

/**
 * Work done at the wheel of a borrowed emergency vehicle, started and stopped with T: running
 * down wanted drivers in a patrol car, carrying the hurt to hospital, putting out fires. Each has
 * levels that get harder and pay more.
 */
export class SideJobs {
  constructor(game) {
    this.g = game;
    this.r = rng(4711);
    this.job = null;
    this.best = { cop: 0, medic: 0, fire: 0 }; // the highest level finished in each
    this.rigs = {};
    this.ready = false;
    this.hinted = null;
    game.sideJobs.push({ toggle: (car) => this.toggle(car) });
    game.saves.push({ key: 'sidejobs', get: () => ({ best: this.best }), set: (d) => Object.assign(this.best, d.best || {}) });
  }

  setup() {
    const g = this.g, w = g.world, P = w.places;
    this.ready = true;
    this.panel = streetPanel(g);
    this.beam = beacon(w.scene, 0x49e0ff, 0.22);
    this.mark = { kind: 'goal', pos: null };
    g.marks.splice(Math.max(0, g.marks.length - 2), 0, this.mark);
    // where each vehicle is kept
    this.rigs = {
      cop: { home: [P.policeFront.x, P.policeFront.z + 12, Math.PI / 2], wait: 0 },
      medic: { home: [P.hospitalFront.x + 11, P.hospitalFront.z + 7, Math.PI / 2], wait: 0 },
      fire: { home: [P.policeFront.x + 44, P.policeFront.z + 12, Math.PI / 2], wait: 0 },
    };
    for (const kind in this.rigs) this.build(kind);
    (w.pins ||= []).push(['Ambulance', this.rigs.medic.at.x, this.rigs.medic.at.z + 12], ['Fire truck', this.rigs.fire.at.x, this.rigs.fire.at.z + 12]);
    // the hurt, waiting to be picked up
    this.patients = [0, 1, 2, 3].map(() => {
      const p = new Person(w, randomLook(this.r));
      p.c.root.visible = false;
      return p;
    });
  }

  /** Put a vehicle out at its place: a patrol car, the ambulance, the fire truck. */
  build(kind) {
    const g = this.g, rig = this.rigs[kind], [hx, hz, yaw] = rig.home;
    rig.at ||= clearNear(g.world, hx, hz, 12, 2.6) || new THREE.Vector3(hx, 0, hz);
    const spec = {
      cop: { style: 'sedan', color: 0xf2f2ee, police: true, perf: { name: 'Patrol car', power: 10, top: 54, grip: 20 } },
      medic: { style: 'suv', color: 0xf4f1ea, perf: { name: 'Ambulance', power: 8.6, top: 47, grip: 18 } },
      fire: { style: 'suv', color: 0xb3261e, perf: { name: 'Fire truck', power: 8, top: 44, grip: 17 } },
    }[kind];
    const car = (rig.car = g.fleet.add(rig.at.x, rig.at.z, yaw, spec));
    car.parked = true;
    car.lamps = [];
    const B = car.body, roof = car.S.roof[1], rz = car.S.roof[0];
    const lamp = (x, y, z, c) => car.lamps.push(Object.assign(box(B, 0.4, 0.12, 0.26, x, y, z, hdr(c, 0.4), { basic: true }), { tint: new THREE.Color(c) }));
    if (kind === 'cop') {
      lamp(-0.34, roof + 0.2, rz + 0.1, 0xff2a1a);
      lamp(0.34, roof + 0.2, rz + 0.1, 0x2a55ff);
    } else if (kind === 'medic') {
      car.medic = true;
      box(B, 1.86, 0.62, 2.7, 0, roof + 0.3, rz - 0.1, 0xf4f1ea);
      for (const sx of [-1, 1]) {
        box(B, 0.02, 0.2, 4.3, sx * 0.975, 0.88, 0, 0xb3261e);
        box(B, 0.02, 0.5, 0.16, sx * 0.945, roof + 0.3, rz - 0.6, 0xb3261e);
        box(B, 0.02, 0.16, 0.5, sx * 0.945, roof + 0.3, rz - 0.6, 0xb3261e);
      }
      lamp(-0.5, roof + 0.67, rz + 1.0, 0xff2a1a);
      lamp(0.5, roof + 0.67, rz + 1.0, 0xffffff);
    } else {
      car.fire = true;
      box(B, 1.96, 0.72, 3.1, 0, roof + 0.3, rz - 0.3, 0xb3261e, { rough: 0.3, metal: 0.4 });
      for (const sx of [-1, 1]) {
        box(B, 0.03, 0.5, 2.6, sx * 0.99, roof + 0.2, rz - 0.4, 0x8a8f96, { metal: 0.8, rough: 0.3 });
        box(B, 0.06, 0.06, 3.4, sx * 0.34, roof + 0.76, rz - 0.3, 0xc9ced6, { metal: 0.8, rough: 0.3 });
      }
      for (let k = 0; k < 8; k++) box(B, 0.68, 0.04, 0.05, 0, roof + 0.76, rz - 1.9 + k * 0.45, 0xc9ced6, { metal: 0.8, rough: 0.3 });
      const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.7, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x30343b, metalness: 0.7, roughness: 0.4 }));
      gun.position.set(0, roof + 0.86, rz + 1.2);
      B.add(gun);
      car.nozzle = gun;
      lamp(-0.5, roof + 0.72, rz + 1.5, 0xff2a1a);
      lamp(0.5, roof + 0.72, rz + 1.5, 0xff2a1a);
    }
    return car;
  }

  /** T at the wheel. Returns true when the key press was ours. */
  toggle(car) {
    const g = this.g;
    if (this.job) { this.stop('Off duty.'); return true; }
    if (!this.ready || !car) return false;
    const kind = car.medic ? 'medic' : car.fire ? 'fire' : car.police ? 'cop' : null;
    if (!kind) return false;
    if (g.jobs.active || g.jobs.cab || (g.races && g.races.race)) { g.hud.toast('Finish what you are doing first.'); return true; }
    this.job = { kind, car, level: 1, out: 0, gap: 0.3, on: false, earned: 0 };
    g.hud.banner(TITLE[kind], kind === 'cop' ? 'Stop wanted drivers. Ram them until they give up.' : kind === 'medic' ? 'Collect the hurt and get them to hospital in one piece.' : 'Get to each fire and put it out with the hose.');
    return true;
  }

  stop(text) {
    const g = this.g, J = this.job;
    if (!J) return;
    this.job = null;
    this.clearLevel(J);
    this.panel.hide('side');
    this.beam.visible = false;
    this.mark.pos = null;
    for (const l of J.car.lamps || []) l.material.color.copy(l.tint).multiplyScalar(0.4);
    g.hud.toast(J.earned ? `${text} ${money(J.earned)} earned over ${J.level - 1} level${J.level === 2 ? '' : 's'}.` : text);
  }

  /** Take away whatever the level put into the world. */
  clearLevel(J) {
    const g = this.g;
    const c = J.target;
    if (c && g.fleet.cars.includes(c)) {
      // out of sight it is simply gone; close by it is left where it stopped, an ordinary abandoned car
      if (g.vehicle !== c && !c.wrecked && !(c.burn > 0) && c.pos.distanceTo(g.focusPos) > 110) g.fleet.remove(c);
      else { delete c.update; c.ai = null; c.job = false; }
    }
    J.target = null;
    for (const s of J.sites || []) if (s.prop) { g.world.scene.remove(s.prop.group); s.prop.body.traverse((m) => m.isMesh && m.geometry.dispose()); }
    J.sites = null;
    for (const p of this.patients) p.c.root.visible = false;
    J.sick = null;
    J.on = false;
  }

  win(J, pay, text) {
    const g = this.g;
    g.life.money += pay;
    J.earned += pay;
    if (J.level > this.best[J.kind]) this.best[J.kind] = J.level;
    g.audio.chime(true);
    g.hud.toast(`Level ${J.level} done · ${text}${money(pay)}`);
    this.clearLevel(J);
    this.beam.visible = false;
    this.mark.pos = null;
    J.level++;
    J.gap = 3;
  }

  /** A kerb between `min` and `max` metres from (x, z), on the same side of the water. */
  kerb(x, z, min, max) {
    const loops = this.g.world.walkLoops.filter((l) => !l.park && l.y < 1), r = this.r;
    for (let k = 0; k < 80; k++) {
      const loop = loops[r.int(0, loops.length - 1)], p = loop.pts[r.int(0, loop.pts.length - 1)];
      const d = Math.hypot(p.x - x, p.z - z);
      if (d >= min && d <= max && (p.x < -600) === (x < -600)) return new THREE.Vector3(p.x, loop.y, p.z);
    }
    return null;
  }

  // ---------------------------------------------------------------- vigilante
  copLevel(J) {
    const g = this.g, P = g.focusPos, r = this.r;
    const ring = g.graph.nodes.filter((n) => { const d = Math.hypot(n.x - P.x, n.z - P.z); return d > 130 && d < 270 && n.links.length > 1; });
    const n = ring.length ? ring[r.int(0, ring.length - 1)] : nearestNode(g.graph.nodes, P.x + 200, P.z);
    const next = n.links.reduce((a, b) => (Math.hypot(a.x - P.x, a.z - P.z) > Math.hypot(b.x - P.x, b.z - P.z) ? a : b));
    const [style, color, words] = RUNNERS[r.int(0, RUNNERS.length - 1)];
    const c = automate(g.fleet.add(n.x, n.z, Math.atan2(next.x - n.x, next.z - n.z), { style, color }));
    c.hp = 85 + J.level * 25;
    c.P = { ...CARS[style], power: CARS[style].power * Math.min(1.2, 0.8 + 0.06 * J.level), top: Math.min(CARS[style].top, 25 + J.level * 3.2) };
    Object.assign(J, { target: c, from: n, to: next, t: 150 + J.level * 10, quit: false, done: 0, closing: 0, cool: 0, words, on: true, seen: false, calm: 16 });
    g.hud.toast(`Level ${J.level}: a wanted driver in a ${words}. Find it and stop it.`);
  }

  copUpdate(J, dt) {
    const g = this.g, c = J.target, pc = J.car, P = g.focusPos;
    const gone = !g.fleet.cars.includes(c) || c.wrecked || c.burn > 0;
    if (J.done > 0 || gone) {
      // stopped: a moment to see it, then on to the next
      if (!J.done) J.done = 0.01;
      if ((J.done += dt) > (gone ? 3.2 : 2.2)) this.win(J, 250 + J.level * 150 + Math.round(J.t * 2), gone ? 'the car is finished · ' : 'arrest made · ');
      else if (!gone) halt(c);
      return;
    }
    const dx = c.pos.x - pc.pos.x, dz = c.pos.z - pc.pos.z, d = Math.hypot(dx, dz) || 1;
    // a ram counts for what the two cars were closing at just before they met
    J.cool -= dt;
    if (d > 3.7) J.closing = ((pc.vx - c.vx) * dx + (pc.vz - c.vz) * dz) / d;
    else if (J.closing > 3.5 && J.cool <= 0 && g.vehicle === pc) {
      J.cool = 0.6;
      const hurt = Math.min(J.closing * 5.5, c.hp - 1);
      if (hurt > 0) g.combat.hitCar('own', c, hurt);
      g.fx.sparks(c.pos.x - (dx / d) * 1.6, c.pos.y + 0.6, c.pos.z - (dz / d) * 1.6, 0, 1, 0, 10);
      g.audio.thud(clamp(J.closing / 14, 0.4, 1));
      J.closing = 0;
    }
    if (c.hp < 40 && !J.quit) {
      J.quit = true;
      g.hud.toast('He has had enough. He is pulling over.');
    }
    // he drives like anybody else until he notices the patrol car behind him
    if (!J.seen && (d < 100 || (J.calm -= dt) <= 0)) {
      J.seen = true;
      g.hud.toast('He has seen you. He is running.');
    }
    if ((J.t -= dt) <= 0 || d > 540) return this.stop(d > 540 ? 'He lost you.' : 'He got away.');
    if (J.quit) {
      halt(c);
      if (Math.abs(c.speed) < 1.5) J.done = 0.01;
    } else {
      const aim = follow(g, c, J.from.x, J.from.z, J.to.x, J.to.z, 3, dt);
      steerTo(c, aim.x, aim.z, J.seen ? Math.min(c.P.top, 19 + J.level * 2.2) : 11, dt);
      if (aim.left < 12) {
        // at each crossing, whichever street leads furthest from the car behind
        const ways = J.to.links.filter((n) => n !== J.from);
        const pick = (ways.length ? ways : J.to.links).reduce((a, b) => (Math.hypot(a.x - P.x, a.z - P.z) + this.r() * 60 > Math.hypot(b.x - P.x, b.z - P.z) + this.r() * 60 ? a : b));
        J.from = J.to;
        J.to = pick;
      }
    }
    g.traffic.bump(c);
    this.aim(c.pos, `Chase down the ${J.words} and stop him: ram his car until he pulls over, or wreck it`, `${clock(J.t)} · ${Math.round(d)} m${c.hp < 70 ? ' · he is hurting' : ''}`, J);
  }

  // ---------------------------------------------------------------- paramedic
  medicLevel(J) {
    const g = this.g, H = g.world.places.hospitalFront, n = Math.min(J.level, 4);
    let from = J.car.pos, path = 0;
    J.sick = [];
    for (let k = 0; k < n; k++) {
      const at = this.kerb(H.x, H.z, 110, 520);
      if (!at || J.sick.some((s) => s.at.distanceTo(at) < 12)) continue;
      const who = this.patients[k];
      who.restore();
      Object.assign(who, { x: at.x, y: at.y, z: at.z, yaw: this.r() * 6.283 });
      who.c.root.position.copy(at);
      who.c.root.rotation.set(0, who.yaw, 0);
      who.c.root.visible = true;
      J.sick.push({ at, who, aboard: false });
      path += from.distanceTo(at);
      from = at;
    }
    if (!J.sick.length) return this.stop('No calls just now.');
    path += from.distanceTo(H);
    Object.assign(J, { t: 35 + J.sick.length * 20 + path / 8.5, state: 100, v0: 0, jolt: 0, on: true });
    g.hud.toast(`Level ${J.level}: ${J.sick.length === 1 ? 'one call' : J.sick.length + ' calls'}. Bring them in gently.`);
  }

  medicUpdate(J, dt) {
    const g = this.g, car = J.car, H = g.world.places.hospitalFront, slow = car.kmh < 10, aboard = J.sick.filter((s) => s.aboard).length;
    for (const s of J.sick) if (!s.aboard) s.who.c.update(dt, 0, 'cower');
    if ((J.t -= dt) <= 0) return this.stop('Too slow. The call went to somebody else.');
    // rough driving shakes whoever is in the back
    const v = Math.hypot(car.vx, car.vz), drop = J.v0 - v;
    J.v0 = v;
    J.jolt -= dt;
    if (aboard && J.jolt <= 0 && g.vehicle === car && (car.bump > 0.3 || drop > 6)) {
      J.jolt = 1;
      J.state -= 12 + clamp(Math.max(car.bump * 20, drop), 0, 22);
      if (J.state <= 0) return this.stop('They did not survive the ride.');
      g.hud.toast('Easy. That one hurt them.');
    }
    const next = J.sick.filter((s) => !s.aboard).sort((a, b) => a.at.distanceTo(car.pos) - b.at.distanceTo(car.pos))[0];
    if (next) {
      const d = Math.hypot(next.at.x - car.pos.x, next.at.z - car.pos.z);
      if (d < 9 && slow && g.vehicle === car) {
        next.aboard = true;
        next.who.c.root.visible = false;
        g.audio.chime();
        g.hud.toast(aboard + 1 < J.sick.length ? `Aboard. ${J.sick.length - aboard - 1} more to collect.` : 'Aboard. Hospital, and gently.');
      }
      return this.aim(next.at, `Drive to the patient and stop beside them${J.sick.length > 1 ? ` · ${aboard + 1} of ${J.sick.length}` : ''}`, `${clock(J.t)} · ${d > 9 ? Math.round(d) + ' m' : 'stop here'}${aboard ? ` · condition ${Math.round(J.state)}%` : ''}`, J);
    }
    const d = Math.hypot(H.x - car.pos.x, H.z - car.pos.z);
    if (d < 11 && slow && g.vehicle === car) return this.win(J, 220 * J.sick.length + Math.round(J.t * 1.5 + J.state * 1.5), `${J.sick.length === 1 ? 'patient' : 'patients'} delivered · `);
    this.aim(H, 'Drive them to Meridian General and stop at the emergency doors. Drive smoothly', `${clock(J.t)} · ${d > 11 ? Math.round(d) + ' m' : 'stop here'} · condition ${Math.round(J.state)}%`, J);
  }

  // ---------------------------------------------------------------- firefighter
  fireLevel(J) {
    const g = this.g, w = g.world, ph = w.physics, n = Math.min(J.level, 4), r = this.r;
    let from = J.car.pos, path = 0;
    J.sites = [];
    for (let k = 0; k < n; k++) {
      let kerb = this.kerb(from.x, from.z, 100, 420);
      if (!kerb || J.sites.some((s) => s.at.distanceTo(kerb) < 30)) continue;
      const site = { at: null, heat: 100, tall: 1.6, prop: null };
      // every other call is a shop or house front, if a wall can be found near a kerb; the rest are cars
      for (let tries = 0; tries < 12 && k % 2 === 1 && !site.at; tries++) {
        let best = 15;
        for (let a = 0; a < 8; a++) {
          const dx = Math.cos(a * 0.785), dz = Math.sin(a * 0.785), t = ph.raycast(kerb.x, kerb.y + 1.5, kerb.z, dx, 0, dz, 15, true);
          if (t < best && t > 2.5) { best = t; site.at = new THREE.Vector3(kerb.x + dx * (t - 0.5), kerb.y, kerb.z + dz * (t - 0.5)); site.tall = 4.5; }
        }
        if (!site.at) kerb = this.kerb(from.x, from.z, 100, 420) || kerb;
      }
      if (!site.at) {
        site.at = clearNear(w, kerb.x, kerb.z, 7, 2.2, k * 11) || kerb;
        const [style, color] = RUNNERS[r.int(0, RUNNERS.length - 1)];
        site.prop = new Car(w, site.at.x, site.at.z, r() * 6.283, { style, color });
        charCar(site.prop.body, true);
      }
      J.sites.push(site);
      path += from.distanceTo(site.at);
      from = site.at;
    }
    if (!J.sites.length) return this.stop('No calls just now.');
    Object.assign(J, { t: 45 + J.sites.length * 38 + path / 8.5, on: true });
    g.hud.toast(`Level ${J.level}: ${J.sites.length === 1 ? 'a fire' : J.sites.length + ' fires'}. Get close and hold the mouse button to use the hose.`);
  }

  fireUpdate(J, dt, input) {
    const g = this.g, car = J.car, cam = g.camera.position, live = J.sites.filter((s) => s.heat > 0);
    for (const s of live) {
      if (s.at.distanceTo(cam) > 130) continue;
      const k = 0.5 + s.heat / 100;
      g.fx.fire(s.at.x, s.at.y + 0.5, s.at.z, k);
      if (s.tall > 2) g.fx.fire(s.at.x, s.at.y + 0.6 + this.r() * s.tall, s.at.z, k * 0.7);
    }
    if (!live.length) return this.win(J, 260 * J.sites.length + Math.round(J.t * 1.5), `${J.sites.length === 1 ? 'fire' : 'fires'} out · `);
    if ((J.t -= dt) <= 0) return this.stop('Too late. It has burnt out.');
    const next = live.sort((a, b) => a.at.distanceTo(car.pos) - b.at.distanceTo(car.pos))[0], d = next.at.distanceTo(car.pos);
    // the hose throws where the camera looks
    const hosing = g.vehicle === car && input && input.mouseDown(0);
    if (hosing) {
      car.nozzle.getWorldPosition(_a);
      g.camera.getWorldDirection(_d);
      _d.y = Math.max(_d.y, -0.1) + 0.14;
      _d.normalize();
      car.nozzle.lookAt(_b.copy(_a).add(_d));
      for (let i = 0; i < 3; i++) g.fx.emit({ x: _a.x, y: _a.y, z: _a.z, vx: _d.x * 23 + (this.r() - 0.5) * 2, vy: _d.y * 23 + (this.r() - 0.5) * 1.5, vz: _d.z * 23 + (this.r() - 0.5) * 2, life: 0.95, size: 0.32, grow: 1.3, r: 0.72, g: 0.86, b: 1, a: 0.5, drag: 0.35, lift: -8 });
      const fx = _d.x, fz = _d.z, fl = Math.hypot(fx, fz) || 1;
      for (const s of live) {
        const sx = s.at.x - _a.x, sz = s.at.z - _a.z, sd = Math.hypot(sx, sz);
        if (sd > 36 || sd < 0.5 || (sx * fx + sz * fz) / (sd * fl) < 0.972) continue;
        s.heat -= dt * Math.max(14, 34 - J.level * 3);
        if (this.r() < 0.5) g.fx.emit({ x: s.at.x, y: s.at.y + 1, z: s.at.z, vy: 2.5, life: 1.2, size: 1, grow: 2.4, r: 0.9, g: 0.9, b: 0.92, a: 0.35, drag: 1, lift: 1 });
        if (s.heat <= 0) {
          g.audio.chime();
          g.hud.toast(live.length > 1 ? `Out. ${live.length - 1} still burning.` : 'Out.');
        }
      }
    }
    const out = J.sites.length - live.length;
    this.aim(next.at, d < 34 ? 'Hold the left mouse button and aim the hose at the fire' : `Drive to the fire${J.sites.length > 1 ? ` · ${out + 1} of ${J.sites.length}` : ''}`, `${clock(J.t)} · ${d < 34 ? Math.max(0, Math.round(next.heat)) + '% burning' : Math.round(d) + ' m'}`, J);
  }

  // ---------------------------------------------------------------- shared
  /** Point the player at where to go and say what to do there. */
  aim(at, text, sub, J) {
    this.beam.visible = true;
    this.beam.position.set(at.x, at.y ?? 0, at.z);
    this.mark.pos = at;
    this.panel.show('side', `${TITLE[J.kind]} · level ${J.level}`, text, sub, '', at, J.where || text.replace(/ ·.*/, ''));
  }

  update(dt, t, input) {
    const g = this.g;
    if (!this.ready) {
      if (g.state !== 'play' || !g.marks || !g.graph) return;
      this.setup();
    }
    // a vehicle that was wrecked is put back once nobody is there to see it
    for (const kind in this.rigs) {
      const rig = this.rigs[kind];
      if (g.fleet.cars.includes(rig.car)) {
        const c = rig.car, away = Math.hypot(c.pos.x - rig.at.x, c.pos.z - rig.at.z) > 60, far = c.pos.distanceTo(g.focusPos) > 160;
        // left somewhere across town and not in use: it finds its way back
        rig.wait = away && far && g.vehicle !== c && !(this.job && this.job.car === c) && !c.wrecked && !(c.burn > 0) ? rig.wait + dt : 0;
        if (rig.wait > 45 && rig.at.distanceTo(g.focusPos) > 80) { c.reset(); c.parked = true; rig.wait = 0; }
      } else if ((rig.wait += dt) > 20 && rig.at.distanceTo(g.focusPos) > 60) {
        rig.wait = 0;
        this.build(kind);
      }
    }
    const v = g.vehicle, J = this.job;
    // say once, on getting in, what T does here
    const mine = v && (v.medic ? 'medic' : v.fire ? 'fire' : v.police && g.fleet.cars.includes(v) ? 'cop' : null);
    if (mine && this.hinted !== v && !J && g.state === 'play') g.hud.toast(HINT[mine]);
    this.hinted = mine ? v : null;
    if (!J) return;
    const on = Math.floor(t * 5) % 2;
    (J.car.lamps || []).forEach((l, i) => l.material.color.copy(l.tint).multiplyScalar((i + on) % 2 ? 3 : 0.25));
    if (g.combat.dead) return this.stop('You went down.');
    if (!g.fleet.cars.includes(J.car) || J.car.wrecked || J.car.burn > 0) return this.stop(`The ${J.car.name.toLowerCase()} is finished.`);
    if (g.life.busy) return;
    // out of the vehicle: a few seconds to get back in
    J.out = v === J.car ? 0 : J.out + dt;
    if (J.out > 14) return this.stop('You left the job.');
    if (!J.on) {
      if (v !== J.car || (J.gap -= dt) > 0) return this.panel.show('side', `${TITLE[J.kind]} · level ${J.level}`, v === J.car ? 'Stand by: the next call is coming' : `Get back in the ${J.car.name.toLowerCase()}`, J.earned ? `${money(J.earned)} so far` : '', '', v === J.car ? null : J.car.pos, `Your ${J.car.name.toLowerCase()}`);
      if (J.kind === 'cop') this.copLevel(J);
      else if (J.kind === 'medic') this.medicLevel(J);
      else this.fireLevel(J);
      return;
    }
    if (J.kind === 'cop') this.copUpdate(J, dt);
    else if (J.kind === 'medic') this.medicUpdate(J, dt);
    else this.fireUpdate(J, dt, input);
    if (this.job === J && J.on && J.out > 0.5) this.panel.show('side', `${TITLE[J.kind]} · level ${J.level}`, `Get back in the ${J.car.name.toLowerCase()} within ${Math.ceil(14 - J.out)} seconds`, `${Math.ceil(14 - J.out)} s`, '', J.car.pos, `Your ${J.car.name.toLowerCase()}`);
  }
}
