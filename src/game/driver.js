import { Car } from '../entities/car.js';
import { angleDelta, clamp } from '../core/util.js';

/**
 * Somebody else at the wheel. The car is one of the fleet's, so it can be rammed, shot and
 * taken like any other; while nobody has taken it, it follows the streets to a place, or
 * away from you, by walking the road graph from crossing to crossing on the right-hand side.
 */
export class Driver {
  constructor(game, x, z, yaw, o = {}) {
    this.g = game;
    const car = (this.car = game.fleet.add(x, z, yaw, o));
    car.job = true; // not to be tidied away with the strays
    this.ctl = { gas: 0, turn: 0, hand: true };
    this.mode = 'wait'; // wait | go | flee
    this.cruise = 12;
    this.goal = null; // the exact place to stop
    this.dest = null; // the crossing nearest to it
    this.from = this.to = null;
    this.arrived = false;
    this.stuck = 0;
    this.rev = 0;
    this.revTurn = 1;
    // the fleet moves every car it holds each frame; this one takes its orders from here unless you are in it
    car.update = (dt, ctl) => Car.prototype.update.call(car, dt, ctl ?? this.ctl);
  }

  /** Drive by road to (x, z) and stop there. */
  goTo(x, z, cruise = 12) {
    this.mode = 'go';
    this.goal = { x, z };
    this.dest = this.g.heat.nearest(x, z);
    this.cruise = cruise;
    this.arrived = false;
    this.from = this.to = null;
  }

  /** Drive away from you, by whichever street leads furthest. */
  flee(cruise = 22) {
    this.mode = 'flee';
    this.cruise = cruise;
    this.from = this.to = null;
  }

  wait() {
    this.mode = 'wait';
  }

  /** How far it is by road from one crossing to another, in metres. */
  road(a, b) {
    const far = new Map([[a, 0]]), open = [a];
    while (open.length) {
      let i = 0;
      for (let k = 1; k < open.length; k++) if (far.get(open[k]) < far.get(open[i])) i = k;
      const n = open.splice(i, 1)[0];
      if (n === b) return far.get(n);
      for (const m of n.links) {
        const d = far.get(n) + Math.hypot(m.x - n.x, m.z - n.z);
        if (!far.has(m) || d < far.get(m)) {
          if (!far.has(m)) open.push(m);
          far.set(m, d);
        }
      }
    }
    return Infinity;
  }

  /** Find the street the car is standing on and which end of it to make for. */
  join() {
    const c = this.car, P = this.g.focusPos;
    let a = null, b = null, bd = Infinity;
    for (const n of this.g.heat.nodes) {
      for (const m of n.links) {
        const ex = m.x - n.x, ez = m.z - n.z, u = clamp(((c.pos.x - n.x) * ex + (c.pos.z - n.z) * ez) / (ex * ex + ez * ez), 0, 1);
        const d = Math.hypot(n.x + ex * u - c.pos.x, n.z + ez * u - c.pos.z);
        if (d < bd) { bd = d; a = n; b = m; }
      }
    }
    // the better end is the one that is nearer the goal by road, or when running, further from you
    const cost = (n) => (this.mode === 'go' ? Math.hypot(n.x - c.pos.x, n.z - c.pos.z) + this.road(n, this.dest) : -Math.hypot(n.x - P.x, n.z - P.z));
    if (cost(a) < cost(b)) [a, b] = [b, a];
    this.from = a;
    this.to = b;
  }

  /** The crossing to make for after `node`, having come from `prev`. */
  choose(node, prev) {
    const H = this.g.heat;
    if (this.mode === 'go') return H.route(node, this.dest);
    const P = this.g.focusPos, opts = node.links.filter((n) => n !== prev);
    if (!opts.length) return prev || node;
    let best = opts[0], bs = -Infinity;
    for (const n of opts) {
      const s = Math.hypot(n.x - P.x, n.z - P.z) + Math.random() * 60;
      if (s > bs) { bs = s; best = n; }
    }
    return best;
  }

  update(dt) {
    const c = this.car, ctl = this.ctl, H = this.g.heat;
    if (this.mode === 'wait' || c.wrecked || c.burn > 0) {
      ctl.gas = 0; ctl.turn = 0; ctl.hand = true;
      return;
    }
    if (!this.to) this.join();
    // close enough to see the place: stop making for crossings and go straight to it
    const by = this.mode === 'go' && Math.hypot(this.goal.x - c.pos.x, this.goal.z - c.pos.z) < 16;
    let last = by || (this.mode === 'go' && this.from === this.dest);
    if (!last && Math.hypot(this.to.x - c.pos.x, this.to.z - c.pos.z) < 11) {
      const prev = this.from;
      this.from = this.to;
      this.to = this.choose(this.from, prev);
      last = by || (this.mode === 'go' && this.from === this.dest);
    }
    let tx, tz;
    if (last) {
      tx = this.goal.x;
      tz = this.goal.z;
    } else {
      const ex = this.to.x - this.from.x, ez = this.to.z - this.from.z, L = Math.hypot(ex, ez) || 1;
      // well off the street it should be on: make for the crossing it has just left before turning down it
      const off = Math.abs((c.pos.x - this.from.x) * ez - (c.pos.z - this.from.z) * ex) / L;
      const n = off > 8 ? this.from : this.to;
      tx = n.x - (ez / L) * 3;
      tz = n.z + (ex / L) * 3;
    }
    const reach = Math.hypot(tx - c.pos.x, tz - c.pos.z);
    if (last && reach < 7) {
      this.arrived = true;
      this.mode = 'wait';
      return;
    }
    const err = angleDelta(c.yaw, Math.atan2(tx - c.pos.x, tz - c.pos.z)), v = c.speed;
    let cruise = this.cruise;
    if (reach < 24) cruise = Math.min(cruise, last ? clamp(reach * 0.7, 3, 9) : 10);
    if (Math.abs(err) > 0.5) cruise = Math.min(cruise, 8);
    ctl.turn = clamp(err * 2.2, -1, 1);
    ctl.gas = v < cruise - 1 ? 1 : v > cruise + 2 ? -1 : 0;
    ctl.hand = false;
    // nose against something: back off and try another line
    this.stuck = Math.abs(v) < 0.8 && ctl.gas > 0 ? this.stuck + dt : Math.max(0, this.stuck - dt);
    if (this.stuck > 1.4) { this.rev = 1.3; this.stuck = 0; this.revTurn = -Math.sign(err) || 1; }
    if (this.rev > 0) { this.rev -= dt; ctl.gas = -1; ctl.turn = this.revTurn; }
  }

  /** Done with: the car goes, unless you are sitting in it, in which case it is simply yours. */
  dispose() {
    const c = this.car;
    delete c.update;
    c.job = false;
    // out of sight it is simply taken away; close by it is left standing, and one that is burning burns out
    if (this.g.vehicle !== c && !c.wrecked && !(c.burn > 0) && c.pos.distanceTo(this.g.focusPos) > 70) this.g.fleet.remove(c);
  }
}
