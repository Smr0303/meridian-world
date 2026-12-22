import * as THREE from 'three';
import { Car } from '../entities/car.js';
import { XS, ZS, XS2, ZS2, CITY, CITY2, SEA } from '../world/layout.js';
import { angleDelta, clamp, hdr } from '../core/util.js';

/**
 * Things shared by everything that puts its own cars and markers on the street: a driver for a
 * car that nobody is sitting in, somewhere clear to stand or park, and a column of light.
 */

/** Hand a fleet car to a driver of ours: whoever updates the fleet now applies `car.ai.ctl` instead of leaving it to coast. */
export function automate(car) {
  car.job = true; // the fleet leaves job cars alone when it tidies up
  car.ai = { ctl: { gas: 0, turn: 0, hand: true }, stuck: 0, rev: 0, revTurn: 1 };
  car.update = function (dt, ctl) {
    return Car.prototype.update.call(this, dt, ctl || (this.ai ? this.ai.ctl : null));
  };
  return car;
}

/**
 * Steer an automated car toward (tx, tz) at `cruise` metres a second. Backs out when it is stuck
 * against something. Returns the distance left to the target.
 */
export function steerTo(car, tx, tz, cruise, dt) {
  const A = car.ai, ctl = A.ctl;
  const err = angleDelta(car.yaw, Math.atan2(tx - car.pos.x, tz - car.pos.z)), v = car.speed;
  if (Math.abs(err) > 0.55) cruise = Math.min(cruise, 9);
  else if (Math.abs(err) > 0.25) cruise = Math.min(cruise, 17);
  ctl.turn = clamp(err * 2.4, -1, 1);
  ctl.gas = v < cruise - 1 ? 1 : v > cruise + 2.5 ? -1 : 0;
  ctl.hand = false;
  A.stuck = Math.abs(v) < 0.8 && ctl.gas > 0 ? A.stuck + dt : Math.max(0, A.stuck - dt);
  if (A.stuck > 1.3) { A.rev = 1.2; A.stuck = 0; A.revTurn = -Math.sign(err) || 1; }
  if (A.rev > 0) { A.rev -= dt; ctl.gas = -1; ctl.turn = A.revTurn; }
  return Math.hypot(tx - car.pos.x, tz - car.pos.z);
}

const ROAD_LANES = [3.2, 0, -3.2], WALK_LANES = [6.8, -6.8]; // either lane and the crown of the road; either pavement
const _aim = { x: 0, z: 0, left: 0 };
/**
 * Where an automated car should steer to follow the street from (ax, az) to (bx, bz), keeping
 * `base` metres to the right of its centre line. It looks a short way ahead for traffic and other
 * cars and moves over, onto the pavement if it must, rather than drive into the back of them.
 * Returns { x, z, left }: the point to aim for, and the metres still to run to the end of the street.
 */
export function follow(game, car, ax, az, bx, bz, base, dt) {
  const A = car.ai, ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez) || 1, ux = ex / L, uz = ez / L, nx = -uz, nz = ux;
  const left = Math.max(0, (bx - car.pos.x) * ux + (bz - car.pos.z) * uz);
  if (A.lane === undefined) A.lane = A.shift = base;
  if ((A.laneT = (A.laneT || 0) - dt) <= 0) {
    A.laneT = 0.25;
    const reach = 24 + Math.abs(car.speed) * 0.9, taken = [];
    const see = (x, z) => {
      const rx = x - car.pos.x, rz = z - car.pos.z, along = rx * ux + rz * uz, lat = (x - bx) * nx + (z - bz) * nz;
      // what is coming the other way closes much faster, so it is seen from further off
      if (along > -3 && along < (lat < -1 ? reach * 2.2 : reach) && along < left + 6) taken.push(lat);
    };
    for (const c of game.traffic.cars) if (!(c.away > 0)) see(c.x, c.z);
    for (const c of game.fleet.cars) if (c !== car) see(c.pos.x, c.pos.z);
    for (const c of game.heat.cars) see(c.pos.x, c.pos.z);
    // a pavement is only a way through if nothing is planted on it for the next few car lengths
    const ph = game.world.physics, far = Math.min(left + 4, 19);
    const open = (o) => {
      if (Math.abs(o) < 5) return true;
      for (let d = 3; d <= far; d += 2.5) {
        const x = car.pos.x + ux * d + nx * (o - A.shift), z = car.pos.z + uz * d + nz * (o - A.shift);
        if (ph.query(x - 1.3, z - 1.3, x + 1.3, z + 1.3).some((b) => b.y0 < 1.3 && b.y1 > 0.45)) return false;
      }
      return true;
    };
    const free = (o) => !taken.some((lat) => Math.abs(lat - o) < 3.7) && open(o);
    // stay where it is if that is clear, go back to its own line when that is, otherwise the nearest clear one
    const nearest = (list) => list.sort((p, q) => Math.abs(p - A.lane) - Math.abs(q - A.lane)).find(free);
    if (A.rev > 0 || free(base)) A.lane = base;
    else if (!free(A.lane)) {
      // another part of the road first; the pavement only when the road is shut and the car is down to a crawl
      const road = nearest(ROAD_LANES.slice());
      if (road !== undefined) A.lane = road;
      else if (Math.abs(car.speed) < 7) A.lane = nearest(WALK_LANES.slice()) ?? A.lane;
    }
  }
  A.shift += (A.lane - A.shift) * (1 - Math.exp(-4 * dt));
  const ahead = Math.min(left, 13 + Math.abs(car.speed) * 0.4);
  _aim.x = bx - ux * (left - ahead) + nx * A.shift;
  _aim.z = bz - uz * (left - ahead) + nz * A.shift;
  _aim.left = left;
  return _aim;
}

/** Bring an automated car to a halt. */
export function halt(car) {
  const ctl = car.ai.ctl;
  ctl.turn = 0;
  ctl.gas = Math.abs(car.speed) > 1 ? -Math.sign(car.speed) : 0;
  ctl.hand = Math.abs(car.speed) <= 1.5;
}

/** Two cars may not share the same piece of road. Returns how hard they met, 0..1. */
export function collide(a, b) {
  const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, d = Math.hypot(dx, dz);
  if (d >= 3.3 || d < 0.01) return 0;
  const nx = dx / d, nz = dz / d, push = (3.3 - d) / 2;
  a.pos.x += nx * push; a.pos.z += nz * push;
  b.pos.x -= nx * push; b.pos.z -= nz * push;
  const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (vn >= 0) return 0;
  a.vx -= nx * vn * 0.55; a.vz -= nz * vn * 0.55;
  b.vx += nx * vn * 0.55; b.vz += nz * vn * 0.55;
  return Math.min(1, -vn / 12);
}

/** Is (x, z) on the carriageway of either city? */
export function onRoad(x, z) {
  const grid = (xs, zs, C) => x > C.x0 - 14 && x < C.x1 + 14 && z > C.z0 - 14 && z < C.z1 + 14 && (xs.some((a) => Math.abs(x - a) < 7.5) || zs.some((a) => Math.abs(z - a) < 7.5));
  return grid(XS, ZS, CITY) || grid(XS2, ZS2, CITY2);
}

/** Is there room for a person (r 0.5) or a car (r 2.4) on level ground at (x, z)? Returns the ground height, or null. */
export function clearAt(world, x, z, r = 0.5, road = false) {
  const ph = world.physics;
  if (ph.h(x, z) < SEA + 0.4) return null;
  if (!road && onRoad(x, z)) return null;
  const y = ph.groundAt(x, z, 1.2, 0.6);
  if (y < -0.3 || y > 0.9) return null;
  if (ph.query(x - r, z - r, x + r, z + r).some((b) => b.y0 < y + 1.7 && b.y1 > y + 0.35)) return null;
  return y;
}

/** A clear spot within `R` metres of (cx, cz), tried from a seeded spiral so it is the same every time. */
export function clearNear(world, cx, cz, R, r = 0.5, k0 = 0, road = false) {
  for (let k = k0; k < k0 + 90; k++) {
    const a = k * 2.399963, d = R * Math.sqrt(((k * 37) % 90) / 90);
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = clearAt(world, x, z, r, road);
    if (y !== null) return new THREE.Vector3(x, y, z);
  }
  return null;
}

/** The crossing nearest to (x, z). */
export function nearestNode(nodes, x, z) {
  let best = null, bd = Infinity;
  for (const n of nodes) {
    const d = (n.x - x) ** 2 + (n.z - z) ** 2;
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

const COLUMN = new THREE.CylinderGeometry(1.3, 1.3, 26, 18, 1, true).translate(0, 13, 0);
/** A column of light to mark a place. */
export function beacon(scene, color, opacity = 0.2) {
  const m = new THREE.Mesh(COLUMN, new THREE.MeshBasicMaterial({ color: hdr(color, 1.5), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.userData.noAO = true;
  m.visible = false;
  scene.add(m);
  return m;
}

export const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
export const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
