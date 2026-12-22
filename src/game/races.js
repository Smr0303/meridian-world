import * as THREE from 'three';
import { CARS } from '../entities/car.js';
import { automate, steerTo, follow, halt, collide, beacon, money, clock } from './streetdriver.js';
import { streetPanel } from './streethud.js';
import { clamp, lerp, rng } from '../core/util.js';

// each route is the corners it turns at; a loop comes back to its first corner
const ROUTES = [
  { id: 'harbor', name: 'Harbor Loop', laps: 2, loop: true, path: [[-130, 260], [260, 260], [260, 130], [-260, 130], [-260, 260]] },
  { id: 'downtown', name: 'Downtown Sprint', laps: 1, path: [[-260, -130], [130, -130], [130, 0], [390, 0], [390, -260], [0, -260]] },
  { id: 'causeway', name: 'Causeway Dash', laps: 1, path: [[0, 130], [-390, 130], [-820, 130], [-1340, 130], [-1340, -130], [-820, -130]] },
  { id: 'coral', name: 'Coral Circuit', laps: 2, loop: true, path: [[-1080, 260], [-1340, 260], [-1340, -130], [-820, -130], [-820, 260]] },
];
const STAKES = [100, 500, 1000, 2500, 5000, 10000];
const SHARE = [2.5, 1, 0.5, 0]; // of your stake, by finishing place: the four stakes are shared out
const PLACE = ['1st', '2nd', '3rd', '4th'];
const FIELD = [
  [['hatch', 0xe2632a], ['sedan', 0x1f4e8c], ['muscle', 0x2f6b4f]],
  [['coupe', 0xb3261e], ['muscle', 0x15171b], ['roadster', 0x2a8fb8]],
  [['super', 0xf2c230], ['coupe', 0xe9e4d8], ['super', 0x5b3a8c]],
];
const GRID = [[-2.7, -7], [2.7, -7], [-2.7, -14.5], [2.7, -14.5]]; // across, and back from the line
const PINK = '#ff7ad9';

/**
 * Street races for money. Drive up to a start, set a stake, and run a marked course against three
 * other drivers; the four stakes are shared out by finishing place.
 */
export class Races {
  constructor(game) {
    this.g = game;
    this.r = rng(2718);
    this.race = null;
    this.stake = 1;
    this.best = {};
    this.wins = 0;
    this.ready = false;
    this.routes = ROUTES.map((R) => {
      // lay a checkpoint at every corner and every 130 m or so between, and note how sharply each turns
      const corners = R.path.map(([x, z]) => new THREE.Vector3(x, 0.1, z)), n = corners.length, pts = [];
      for (let i = 0; i < (R.loop ? n : n - 1); i++) {
        const a = corners[i], b = corners[(i + 1) % n], steps = Math.max(1, Math.round(a.distanceTo(b) / 130));
        for (let k = 1; k <= steps; k++) pts.push({ at: a.clone().lerp(b, k / steps), turn: 0 });
      }
      for (let i = 0; i < pts.length; i++) {
        const prev = i ? pts[i - 1].at : corners[0], next = pts[(i + 1) % pts.length].at, here = pts[i].at;
        const last = i === pts.length - 1 && !R.loop;
        pts[i].turn = last ? 0 : Math.abs(Math.atan2((here.x - prev.x) * (next.z - here.z) - (here.z - prev.z) * (next.x - here.x), (here.x - prev.x) * (next.x - here.x) + (here.z - prev.z) * (next.z - here.z)));
        pts[i].len = here.distanceTo(prev);
      }
      // the line is drawn a little way down the first street, clear of the crossing
      const dir = corners[1].clone().sub(corners[0]).normalize(), line = corners[0].clone().addScaledVector(dir, 42);
      pts[0].len = pts[0].at.distanceTo(line);
      return { ...R, pts, line, dir, yaw: Math.atan2(dir.x, dir.z), start: line.clone().addScaledVector(dir, -11), length: pts.reduce((s, p) => s + p.len, 0) * R.laps };
    });
    game.sideJobs.unshift({ toggle: (car) => this.onT(car) });
    game.saves.push({ key: 'races', get: () => ({ best: this.best, wins: this.wins }), set: (d) => { this.best = d.best || {}; this.wins = d.wins || 0; } });
  }

  setup() {
    const g = this.g, w = g.world;
    this.ready = true;
    this.panel = streetPanel(g);
    this.count = document.createElement('div');
    this.count.className = 'race-count';
    g.hud.root.insertBefore(this.count, g.hud.root.querySelector('.sheet'));
    this.next = beacon(w.scene, 0x49e0ff, 0.24);
    this.after = beacon(w.scene, 0x49e0ff, 0.09);
    this.mark = { kind: 'goal', pos: null };
    g.marks.splice(Math.max(0, g.marks.length - 2), 0, this.mark);
    for (const R of this.routes) {
      R.beam = beacon(w.scene, 0xff7ad9, 0.18);
      R.beam.position.copy(R.start);
      R.mark = { kind: 'dot', color: PINK, pos: R.start };
      g.marks.splice(Math.max(0, g.marks.length - 2), 0, R.mark);
      (w.pins ||= []).push([R.name, R.start.x, R.start.z + 18]);
      w.driveSpots.push({ pos: R.start, r: 7, label: () => this.label(R), act: () => this.enter(R) });
    }
  }

  /** The stakes you can cover. */
  stakes() {
    return STAKES.filter((s) => s <= this.g.life.money);
  }

  idle() {
    const g = this.g;
    return !this.race && !g.jobs.active && !g.jobs.cab && !(g.sidejobs && g.sidejobs.job) && !(g.gangs && (g.gangs.war || g.gangs.raid));
  }

  label(R) {
    const can = this.stakes();
    if (this.race) return null;
    if (!can.length) return `${R.name} · you need ${money(STAKES[0])} to enter`;
    const s = can[Math.min(this.stake, can.length - 1)], best = this.best[R.id];
    return `Race the ${R.name} · stake ${money(s)}, a win pays ${money(s * SHARE[0])} · T changes the stake${best ? ` · best ${clock(best)}` : ''}`;
  }

  /** Called by tests and by anything else that must end a race at once. */
  abandon() {
    if (this.race && !this.race.over) this.finish(null, 'You pulled out.');
  }

  /** T at a start changes the stake; T in a race pulls out of it. */
  onT(car) {
    if (this.race) {
      // only from a standstill, so a slip of the finger at speed does not cost the stake
      if (this.race.over) return true;
      if (car && car.kmh > 12) this.g.hud.toast('Stop the car, then press T to pull out of the race.');
      else this.finish(null, 'You pulled out.');
      return true;
    }
    if (!this.ready || !car) return false;
    const R = this.routes.find((o) => Math.hypot(o.start.x - car.pos.x, o.start.z - car.pos.z) < 7);
    if (!R) return false;
    const can = this.stakes();
    if (can.length) this.stake = (Math.min(this.stake, can.length - 1) + 1) % can.length;
    return true;
  }

  enter(R) {
    const g = this.g, can = this.stakes(), car = g.vehicle;
    if (this.race) return;
    if (!this.idle()) return g.hud.toast('Finish what you are doing first.');
    if (!can.length) return g.hud.toast(`The stake is ${money(STAKES[0])} at least.`);
    if (g.heat.level > 1) return g.hud.toast('Nobody will race with the police on you.');
    const stake = can[Math.min(this.stake, can.length - 1)];
    g.life.money -= stake;
    const field = FIELD[stake <= 500 ? 0 : stake <= 2500 ? 1 : 2], s = Math.sin(R.yaw), c = Math.cos(R.yaw);
    const slot = (k) => ({ x: R.line.x + c * GRID[k][0] + s * GRID[k][1], z: R.line.z - s * GRID[k][0] + c * GRID[k][1] });
    const rivals = field.map(([style, color], k) => {
      const at = slot(k), v = automate(g.fleet.add(at.x, at.z, R.yaw, { style, color }));
      const skill = 0.84 + this.r() * 0.1 + (stake >= 2500 ? 0.04 : 0);
      v.run = { i: 0, done: 0, lane: [3.2, 0, 3.2][k], pace: Math.min(CARS[style].top * 0.72, 39) * skill, slip: this.r.range(10, 22), off: 0, name: CARS[style].name, place: 0 };
      return v;
    });
    const me = slot(3);
    car.pos.set(me.x, car.pos.y, me.z);
    car.yaw = R.yaw;
    car.vx = car.vz = car.spin = 0;
    car.place();
    g.rig.snap(g.focus());
    this.race = { R, stake, car, rivals, i: 0, t: 0, go: 3.4, hold: me, placed: 0, mess: 0, v0: 0, cool: 0, out: 0, over: 0, total: R.pts.length * R.laps };
    g.hud.banner(R.name, `${money(stake)} each · ${R.laps > 1 ? R.laps + ' laps' : Math.round(R.length) + ' m'} · first home takes ${money(stake * SHARE[0])}`);
  }

  /** How far round a car is, in metres: whole checkpoints done, plus the part of the next already covered. */
  progress(R, i, pos) {
    const n = R.pts.length, p = R.pts[i % n];
    let d = 0;
    for (let k = 0; k < Math.min(i, n * R.laps); k++) d += R.pts[k % n].len;
    return i >= n * R.laps ? d : d + clamp(p.len - Math.hypot(p.at.x - pos.x, p.at.z - pos.z), 0, p.len);
  }

  /** End it. place: 0..3, or null when you pulled out or could not go on. */
  finish(place, why = '') {
    const g = this.g, X = this.race, R = X.R;
    X.over = 0.01;
    X.result = place;
    this.count.classList.remove('on');
    this.next.visible = this.after.visible = false;
    this.mark.pos = null;
    if (place === null) {
      g.hud.banner('Out of the race', `${why} ${money(X.stake)} lost`);
      return;
    }
    const pay = Math.round(X.stake * SHARE[place]);
    g.life.money += pay;
    if (place === 0) this.wins++;
    if (!this.best[R.id] || X.t < this.best[R.id]) this.best[R.id] = Math.round(X.t * 10) / 10;
    g.audio.chime(place === 0);
    g.hud.banner(`${PLACE[place]} · ${R.name}`, `${clock(X.t)} · ${pay ? 'you take ' + money(pay) : 'nothing for last place'}`);
  }

  /** Take the other cars away once it is over. */
  clear() {
    const g = this.g, X = this.race;
    for (const v of X.rivals) if (g.fleet.cars.includes(v) && g.vehicle !== v && !(v.burn > 0) && !v.wrecked) g.fleet.remove(v);
    this.race = null;
    this.panel.hide('race');
  }

  update(dt) {
    const g = this.g;
    if (!this.ready) {
      if (g.state !== 'play' || !g.marks) return;
      this.setup();
    }
    const X = this.race, free = this.idle();
    for (const R of this.routes) {
      R.beam.visible = free && !g.heat.level;
      R.mark.pos = free && R.start.distanceTo(g.focusPos) < 700 ? R.start : null;
    }
    if (!X) return;
    const R = X.R, car = X.car, n = R.pts.length;
    if (X.over > 0) {
      // the others roll to a stop, then they are gone
      for (const v of X.rivals) if (v.ai) halt(v);
      this.panel.show('race', R.name, X.result === null ? 'Out of the race' : `${PLACE[X.result]} of 4`, X.result === null ? '' : clock(X.t));
      if ((X.over += dt) > 6) this.clear();
      return;
    }
    if (g.combat.dead) return this.finish(null, 'You went down.');
    if (!g.fleet.cars.includes(car) || car.wrecked || car.burn > 0) return this.finish(null, 'Your car is finished.');
    X.out = g.vehicle === car ? 0 : X.out + dt;
    if (X.out > 8) return this.finish(null, 'You left your car.');
    // the line-up: everybody is held until the count is done
    if (X.go > 0) {
      X.go -= dt;
      for (const v of X.rivals) halt(v);
      if (X.go > 0.4) {
        car.pos.x = X.hold.x; car.pos.z = X.hold.z;
        car.vx = car.vz = 0;
      }
      this.count.textContent = X.go > 0.4 ? String(Math.ceil(X.go - 0.4)) : 'Go';
      this.count.classList.toggle('on', X.go > 0);
      if (X.go > 0.4) return this.panel.show('race', R.name, 'Wait for the count, then go: drive through every blue light', `${money(X.stake)} each`, '', R.pts[0].at, 'First blue light');
    }
    X.t += dt;
    // you
    let wp = R.pts[X.i % n];
    if (Math.hypot(wp.at.x - car.pos.x, wp.at.z - car.pos.z) < 16) {
      X.i++;
      g.audio.chime();
      if (X.i >= X.total) return this.finish(X.placed);
      wp = R.pts[X.i % n];
    }
    const mine = this.progress(R, X.i, car.pos);
    // them
    let ahead = 0;
    for (const v of X.rivals) {
      const A = v.run;
      if (!g.fleet.cars.includes(v) || v.wrecked || v.burn > 0 || !v.ai) continue;
      if (A.done) { halt(v); ahead++; continue; }
      const p = R.pts[A.i % n], nextTurn = p.turn, d = Math.hypot(p.at.x - v.pos.x, p.at.z - v.pos.z);
      // aim a little to one side of the mark, slow for the corner in time, and now and then get it wrong
      const prev = A.i ? R.pts[(A.i - 1) % n].at : R.line;
      const corner = nextTurn < 0.25 ? 99 : lerp(17, 11.5, clamp((nextTurn - 0.5) / 1.1, 0, 1));
      const sp = Math.abs(v.speed);
      let cruise = A.pace;
      A.slip -= dt;
      if (A.slip < 0) { A.off = this.r.chance(0.5) ? 1.3 : -1; A.slip = this.r.range(14, 30); }
      if (A.off > 0) { A.off -= dt; } // braking too late: the corner speed is ignored for a moment
      else if (A.off < 0) { A.off = Math.min(0, A.off + dt); cruise *= 0.62; } // or lifting off for no reason
      if (!(A.off > 0) && d < (sp * sp - corner * corner) / 20 + 9) cruise = Math.min(cruise, corner);
      const gap = this.progress(R, A.i, v.pos) - mine;
      cruise *= gap > 70 ? 0.88 : gap < -70 ? 1.1 : 1;
      const aim = follow(g, v, prev.x, prev.z, p.at.x, p.at.z, A.lane, dt);
      steerTo(v, aim.x, aim.z, Math.min(cruise, v.P.top), dt);
      if (d < 13 || aim.left < 2) {
        A.i++;
        if (A.i >= X.total) { A.done = X.t; A.place = X.placed++; }
      }
      g.traffic.bump(v);
      if (this.progress(R, A.i, v.pos) > mine) ahead++;
    }
    for (let a = 0; a < X.rivals.length; a++) for (let b = a + 1; b < X.rivals.length; b++) collide(X.rivals[a], X.rivals[b]);
    // it gets noticed if you keep hitting things
    const v = Math.hypot(car.vx, car.vz);
    X.cool -= dt;
    if (X.cool <= 0 && (car.bump > 0.35 || X.v0 - v > 7)) {
      X.cool = 1.2;
      X.mess++;
      if (X.mess === 3) { g.heat.alarm(1); g.hud.toast('Somebody has reported the racing.'); }
      else if (X.mess === 6) g.heat.alarm(2);
    }
    X.v0 = v;
    // the last one home: if the other three are in, you have a minute
    if (X.placed >= 3 && (X.late = (X.late || 0) + dt) > 60) return this.finish(3);
    const lap = Math.min(R.laps, Math.floor(X.i / n) + 1), place = Math.min(3, Math.max(ahead, X.placed));
    this.next.visible = true;
    this.next.position.copy(wp.at);
    const then = X.i + 1 < X.total ? R.pts[(X.i + 1) % n] : null;
    this.after.visible = !!then;
    if (then) this.after.position.copy(then.at);
    this.mark.pos = wp.at;
    this.panel.show('race', R.laps > 1 ? `${R.name} · lap ${lap} of ${R.laps}` : R.name, X.out > 0.5 ? 'Get back in your car, now' : `Drive through blue light ${Math.min(X.i + 1, X.total)} of ${X.total} · you are ${PLACE[place].toLowerCase()} of 4`, `${PLACE[place]} of 4 · ${clock(X.t)}`, '', X.out > 0.5 ? car.pos : wp.at, X.out > 0.5 ? 'Your car' : `Blue light ${Math.min(X.i + 1, X.total)}`);
  }
}
