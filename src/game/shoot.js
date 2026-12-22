import * as THREE from 'three';
import { clamp } from '../core/util.js';

const _m = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3();

/**
 * Somebody with a gun in their hand fires one round at you from `d` metres.
 * who: a Person with `.gun`; o: { skill, reach, dmg: [min, max] }. Returns true when it lands.
 */
export function shootAtPlayer(g, r, who, d, o = {}) {
  who.c.root.updateWorldMatrix(true, true);
  who.gun.muzzle.getWorldPosition(_m);
  return shootFrom(g, r, _m, who.x, who.z, d, o);
}

/** The same from any point in space, such as a helicopter's door. */
export function shootFrom(g, r, from, fromX, fromZ, d, o = {}) {
  const P = g.focusPos, inCar = !!g.vehicle, dmg = o.dmg || [9, 14];
  let chance = clamp(0.78 - d / (o.reach ? o.reach * 1.6 : 42), 0.12, 0.7) * (o.skill ?? 1);
  if (Math.abs(g.speedNow) > 5) chance *= 0.55;
  if (inCar) chance *= 0.6;
  _t.set(P.x, P.y + (inCar ? 0.9 : 1.2), P.z);
  const hit = r() < chance;
  if (!hit) {
    _t.x += (r() - 0.5) * 3.2;
    _t.y += (r() - 0.3) * 1.6;
    _t.z += (r() - 0.5) * 3.2;
  }
  _d.subVectors(_t, from).normalize();
  if (!hit) {
    const far = g.world.physics.raycast(from.x, from.y, from.z, _d.x, _d.y, _d.z, 90, true);
    _t.copy(from).addScaledVector(_d, far);
    if (far < 90) g.fx.sparks(_t.x, _t.y, _t.z, -_d.x, 0.3, -_d.z, 3);
  }
  g.fx.flash(from, _d);
  g.fx.tracer(from, _t, 0.3);
  g.audio.shot(clamp(1 - d / 70, 0.15, 0.8));
  if (hit) {
    // what you are sitting in takes it too: cars burn in the end, boats sink, aircraft come down
    const hurt = dmg[0] + r() * (dmg[1] - dmg[0]), v = g.vehicle;
    if (v && v.hit) v.hit(hurt * 1.3, false);
    else if (v && v === g.car) g.combat.hitCar('own', v, hurt * 0.45);
    g.combat.hurtPlayer(hurt * (inCar ? 0.5 : 1), fromX, fromZ);
  }
  return hit;
}

/** Walk a Person one step toward `face` at `speed`, sliding along walls. Returns true when a wall stopped them. */
export function stepPerson(ph, c, dt) {
  if (c.speed <= 0.05) return false;
  const step = c.speed * dt;
  _t.set(c.x + Math.sin(c.yaw) * step, c.y, c.z + Math.cos(c.yaw) * step);
  const wall = ph.resolve(_t, 0.32, 1.76, 0.5);
  const made = Math.hypot(_t.x - c.x, _t.z - c.z);
  c.x = _t.x;
  c.z = _t.z;
  c.y = ph.ground > c.y ? c.y + (ph.ground - c.y) * (1 - Math.exp(-20 * dt)) : Math.max(ph.ground, c.y - 9 * dt);
  return wall && made < step * 0.5;
}
