import * as THREE from 'three';
import { heightAt } from '../world/terrain.js';
import { SEA } from '../world/layout.js';
import { angleDelta, clamp, damp, hdr } from '../core/util.js';

const AWAY = 1e5;
const SHELLS = 6;
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Vector3(), _q = new THREE.Vector3();

/** A side profile ([z, y] pairs, nose toward +z) pushed out to `width`, centred on x = 0. */
function slab(pts, width) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: width, bevelEnabled: false });
  g.translate(0, 0, -width / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}

/** The tank, all in code: a hull on two tracks, a turret that turns, and a long gun that lifts. */
function buildTank() {
  const g = new THREE.Group(), olive = new THREE.MeshStandardMaterial({ color: 0x4a5236, roughness: 0.82, metalness: 0.12 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24271f, roughness: 0.92 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x3b3e37, roughness: 0.55, metalness: 0.55 });
  const add = (geo, mat, x, y, z, parent = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  add(slab([[-3.45, 0.55], [2.95, 0.55], [3.55, 1.12], [3.15, 1.62], [-3.25, 1.68], [-3.5, 1.2]], 2.7), olive, 0, 0, 0);
  for (const sx of [-1, 1]) {
    add(new THREE.BoxGeometry(0.66, 0.92, 7.0), dark, sx * 1.62, 0.47, 0);
    add(new THREE.BoxGeometry(0.1, 0.5, 6.7), olive, sx * 1.98, 1.06, 0.05); // the skirt over the track
    for (let k = 0; k < 6; k++) add(new THREE.CylinderGeometry(0.36, 0.36, 0.5, 12).rotateZ(Math.PI / 2), steel, sx * 1.62, 0.42, -2.6 + k * 1.04);
  }
  // turret on a ring, then the gun on the turret
  const turret = new THREE.Group();
  turret.position.set(0, 1.66, -0.35);
  g.add(turret);
  add(slab([[-1.7, 0], [1.25, 0], [1.75, 0.42], [1.2, 0.82], [-1.75, 0.82]], 2.4), olive, 0, 0, 0, turret);
  add(new THREE.CylinderGeometry(0.36, 0.4, 0.34, 12), olive, 0.62, 0.98, -0.5, turret); // the commander's hatch
  add(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 12), dark, 0.62, 1.17, -0.5, turret);
  add(new THREE.CylinderGeometry(0.02, 0.02, 2.4, 4), dark, -0.85, 2.0, -1.4, turret); // the aerial
  add(new THREE.BoxGeometry(2.0, 0.5, 0.6), dark, 0, 0.5, -1.95, turret); // stowage at the back
  const gun = new THREE.Group();
  gun.position.set(0, 0.45, 1.55);
  turret.add(gun);
  add(new THREE.BoxGeometry(0.9, 0.55, 0.5), olive, 0, 0, 0.1, gun);
  add(new THREE.CylinderGeometry(0.11, 0.13, 4.6, 12).rotateX(Math.PI / 2), steel, 0, 0, 2.6, gun);
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.45, 12).rotateX(Math.PI / 2), dark, 0, 0, 4.95, gun);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0, 5.25);
  gun.add(muzzle);
  g.rotation.order = 'YXZ';
  return { group: g, turret, gun, muzzle, mats: [olive, steel] };
}

/**
 * The army's heavy end, sent at the sixth level of heat: a tank that sets up across a street ahead
 * of you and shells you, and the rockets that tank and gunships fire. Owned by Heat.
 */
export class Army {
  constructor(game, heat) {
    this.g = game;
    this.heat = heat;
    const T = buildTank();
    const tank = (this.tank = {
      ...T, on: false, state: 'off', pos: T.group.position, yaw: 0, hp: 0, reload: 3, t: 0, kick: 0, box: [1.95, 3.6, 0, 2.75],
      phys: null, manned: false, behind: 0, burn: 0,
    });
    tank.group.visible = false;
    tank.pos.set(AWAY, 0, AWAY);
    game.world.scene.add(tank.group);
    this.charred = new THREE.MeshStandardMaterial({ color: 0x111110, roughness: 1 });
    this.wait = 4; // seconds before the tank is first sent
    // shells and rockets in flight
    const body = new THREE.CylinderGeometry(0.09, 0.09, 0.7, 8).rotateX(Math.PI / 2);
    this.shells = [...Array(SHELLS)].map(() => {
      const mesh = new THREE.Mesh(body, new THREE.MeshBasicMaterial({ color: hdr(0xffc27a, 2.4) }));
      mesh.visible = false;
      mesh.userData.noAO = true;
      game.world.scene.add(mesh);
      return { mesh, vel: new THREE.Vector3(), life: 0, radius: 7, rocket: false };
    });
    // on the map with the rest of the law: the tank and the two gunships
    this.mark = { kind: 'dot', color: '#6a9bff', pos: null };
    this.gunMarks = heat.gunships.map(() => ({ kind: 'dot', color: '#6a9bff', pos: null }));
    this.marked = false;
  }

  // ---------------------------------------------------------------- the roadblock
  /** Put the tank across a street ahead of you (or some way off if you are on foot), out of the camera's sight. */
  place() {
    const g = this.g, P = g.focusPos, ph = g.world.physics, cam = g.camera, v = g.vehicle;
    cam.getWorldDirection(_d);
    const vx = v?.vx ?? 0, vz = v?.vz ?? 0, sp = Math.hypot(vx, vz);
    let best = null, bs = -Infinity;
    for (const n of this.heat.nodes) {
      const dx = n.x - P.x, dz = n.z - P.z, d = Math.hypot(dx, dz);
      if (d < 75 || d > 210 || ph.h(n.x, n.z) < SEA + 0.4) continue;
      let s = -Math.abs(d - 125) + Math.random() * 20;
      if (sp > 6) s += ((dx * vx + dz * vz) / (d * sp)) * 140;
      const cx = n.x - cam.position.x, cz = n.z - cam.position.z;
      if ((cx * _d.x + cz * _d.z) / Math.hypot(cx, cz) > 0.55) s -= 70; // not appearing in plain view
      if (s > bs) { bs = s; best = n; }
    }
    if (!best || !best.links.length) return false;
    // on the street from that crossing that points most toward you, a little way along it
    const link = best.links.reduce((a, b) => {
      const ka = ((a.x - best.x) * (P.x - best.x) + (a.z - best.z) * (P.z - best.z)) / (Math.hypot(a.x - best.x, a.z - best.z) || 1);
      const kb = ((b.x - best.x) * (P.x - best.x) + (b.z - best.z) * (P.z - best.z)) / (Math.hypot(b.x - best.x, b.z - best.z) || 1);
      return kb > ka ? b : a;
    });
    const L = Math.hypot(link.x - best.x, link.z - best.z) || 1, ax = (link.x - best.x) / L, az = (link.z - best.z) / L, along = Math.min(16, L * 0.3);
    const T = this.tank, x = best.x + ax * along, z = best.z + az * along;
    T.yaw = Math.atan2(az, -ax); // nose across the street
    T.pos.set(x, ph.groundAt(x, z, heightAt(x, z) + 1, 1), z);
    T.group.rotation.set(0, T.yaw, 0);
    T.turret.rotation.y = 0;
    T.gun.rotation.x = 0;
    for (const m of T.group.children) if (m.isMesh && m.userData.paint) { m.material = m.userData.paint; m.userData.paint = null; }
    T.turret.traverse((m) => { if (m.isMesh && m.userData.paint) { m.material = m.userData.paint; m.userData.paint = null; } });
    T.turret.position.set(0, 1.66, -0.35);
    T.turret.rotation.set(0, 0, 0);
    T.group.visible = true;
    Object.assign(T, { on: true, state: 'block', hp: 2400, reload: 3.5, t: 0, kick: 0, manned: false, behind: 0, burn: 0 });
    // a solid box where it stands, so that it stops a car like a wall does
    const c = Math.abs(Math.cos(T.yaw)), s = Math.abs(Math.sin(T.yaw)), hx = 1.95 * c + 3.6 * s, hz = 1.95 * s + 3.6 * c;
    if (T.phys) T.phys.off = true;
    T.phys = ph.addBox(x - hx, T.pos.y, z - hz, x + hx, T.pos.y + 2.4, z + hz);
    g.hud.toast('A tank has closed the road ahead.');
    return true;
  }

  /** Gone from the street: at once, or (soft) as soon as the camera is looking elsewhere. */
  stand(soft) {
    const T = this.tank;
    if (!T.on) return;
    if (soft && T.state !== 'dead') { T.state = 'leave'; T.t = 0; return; }
    T.on = false;
    T.state = 'off';
    T.group.visible = false;
    T.pos.set(AWAY, 0, AWAY);
    if (T.phys) { T.phys.off = true; T.phys = null; }
  }

  /** Is the tank somewhere the camera cannot see it? */
  unseen() {
    const g = this.g, cam = g.camera, T = this.tank;
    cam.getWorldDirection(_d);
    const dx = T.pos.x - cam.position.x, dz = T.pos.z - cam.position.z, d = Math.hypot(dx, dz);
    return d > 260 || (dx * _d.x + dz * _d.z) / d < 0.35;
  }

  /** Damage to the tank. Returns true when this destroys it. */
  hit(damage) {
    const T = this.tank, g = this.g;
    if (!T.on || T.state === 'dead') return false;
    T.hp -= damage;
    this.heat.raise(this.heat.points + 0.05);
    if (T.hp > 0) return false;
    T.state = 'dead';
    T.t = 0;
    T.burn = 40;
    for (const m of [...T.group.children, ...T.turret.children, ...T.gun.children]) {
      if (m.isMesh && !m.userData.paint) { m.userData.paint = m.material; m.material = this.charred; }
    }
    T.pop = { vy: 7, spin: (Math.random() - 0.5) * 3 }; // the turret is blown off its ring
    g.combat.blast(T.pos.x, T.pos.y + 1.6, T.pos.z, 11, true);
    g.breakables?.debris(T.pos.x, T.pos.y + 2, T.pos.z, 14, 0x4a5236);
    g.hud.toast('The tank is out of the fight.');
    return true;
  }

  /** An explosion nearby: armour takes rockets and grenades, not much else. */
  blast(x, y, z, radius) {
    const T = this.tank;
    if (!T.on || T.state === 'dead') return;
    const d = Math.hypot(T.pos.x - x, T.pos.y + 1.2 - y, T.pos.z - z);
    if (d < radius + 3) this.hit(420 * (1 - d / (radius + 3)) + 60);
  }

  // ---------------------------------------------------------------- shells and rockets
  /** Fire a round from `from` toward `to`. o: { speed, radius, rocket } */
  shoot(from, to, o = {}) {
    const s = this.shells.find((x) => x.life <= 0);
    if (!s) return;
    const speed = o.speed || 110;
    s.mesh.position.copy(from);
    s.vel.subVectors(to, from).normalize().multiplyScalar(speed);
    s.life = 4;
    s.radius = o.radius || 7;
    s.rocket = !!o.rocket;
    s.mesh.lookAt(_q.copy(from).add(s.vel));
    s.mesh.visible = true;
    s.owner = o.owner || null;
  }

  flyShells(dt) {
    const g = this.g, ph = g.world.physics, P = g.focusPos, fx = g.fx;
    for (const s of this.shells) {
      if (s.life <= 0) continue;
      s.life -= dt;
      const p = s.mesh.position, step = s.vel.length() * dt;
      _d.copy(s.vel).normalize();
      if (!s.rocket) s.vel.y -= 2.5 * dt;
      let t = ph.raycast(p.x, p.y, p.z, _d.x, _d.y, _d.z, step, true);
      _m.copy(p).addScaledVector(_d, Math.min(t, step));
      let hit = t < step || s.life <= 0 || _m.y <= Math.max(heightAt(_m.x, _m.z), SEA);
      // close enough to you, or to any car, counts as a hit
      if (!hit && Math.hypot(_m.x - P.x, _m.y - P.y - 1, _m.z - P.z) < 2.2) hit = true;
      if (!hit) for (const c of g.fleet.cars) if (c !== s.owner && Math.hypot(_m.x - c.pos.x, _m.y - c.pos.y - 0.8, _m.z - c.pos.z) < 2.4) { hit = true; break; }
      if (!hit) for (const c of g.traffic.cars) if (!(c.away > 0) && Math.hypot(_m.x - c.x, _m.y - 0.8, _m.z - c.z) < 2.4) { hit = true; break; }
      if (hit) {
        s.life = 0;
        s.mesh.visible = false;
        g.combat.blast(_m.x, Math.max(_m.y, heightAt(_m.x, _m.z) + 0.3), _m.z, s.radius, false);
        continue;
      }
      // a glowing round with a thread of smoke behind it
      fx.emit({ x: p.x, y: p.y, z: p.z, life: s.rocket ? 1.1 : 0.5, size: s.rocket ? 0.55 : 0.3, grow: 1.5, r: 0.75, g: 0.74, b: 0.72, a: s.rocket ? 0.55 : 0.3, drag: 1, lift: 0.4 });
      if (s.rocket) fx.emit({ x: p.x, y: p.y, z: p.z, life: 0.07, size: 0.9, r: 3.4, g: 2, b: 0.6, add: true, drag: 0 });
      p.copy(_m);
      s.mesh.lookAt(_q.copy(p).add(s.vel));
    }
  }

  // ---------------------------------------------------------------- every frame
  update(dt, t, quiet) {
    const g = this.g, T = this.tank, heat = this.heat, P = g.focusPos;
    if (!this.marked && g.marks) { this.marked = true; g.marks.push(this.mark, ...this.gunMarks); }
    this.mark.pos = T.on && T.state !== 'dead' ? T.pos : null;
    heat.gunships.forEach((gs, i) => (this.gunMarks[i].pos = gs.on && !gs.falling ? gs.pos : null));
    this.flyShells(dt);
    if (T.state === 'off') {
      if (heat.level >= 6 && !quiet && (this.wait -= dt) <= 0) this.wait = this.place() ? 0 : 2;
      return;
    }
    T.t += dt;
    const d = Math.hypot(P.x - T.pos.x, P.z - T.pos.z);
    if (T.state === 'dead') {
      if (T.burn > 0) { T.burn -= dt; g.fx.fire(T.pos.x, T.pos.y + 1.8, T.pos.z, 1.2); }
      if (T.pop) {
        // the turret goes up off the hull and comes down askew
        T.pop.vy -= 15 * dt;
        T.turret.position.y = Math.max(1.66, T.turret.position.y + T.pop.vy * dt);
        T.turret.rotation.y += T.pop.spin * dt;
        if (T.turret.position.y <= 1.66 && T.pop.vy < 0) { T.turret.rotation.z = 0.12; T.turret.position.x = 0.4; T.pop = null; }
      }
      if (T.t > 45 && d > 60 && this.unseen()) { this.stand(false); this.wait = 40; }
      return;
    }
    if (T.state === 'leave') {
      if (this.unseen() || T.t > 25) { this.stand(false); this.wait = 6; }
      return;
    }
    // the roadblock: it stays put while you are coming; once you are past it or far away it is moved on
    if (heat.level < 6 || quiet) { this.stand(true); return; }
    const v = g.vehicle, sp = Math.hypot(v?.vx ?? 0, v?.vz ?? 0);
    const past = sp > 6 && ((T.pos.x - P.x) * (v.vx ?? 0) + (T.pos.z - P.z) * (v.vz ?? 0)) < 0 && d > 50;
    T.behind = past || d > 240 ? T.behind + dt : 0;
    if (T.behind > 8 || T.t > 100) { this.stand(true); return; }
    // two soldiers come out from behind it when you get near
    if (!T.manned && d < 100) {
      T.manned = true;
      for (const s of [-1, 1]) {
        const x = T.pos.x + Math.sin(T.yaw) * s * 4.6, z = T.pos.z + Math.cos(T.yaw) * s * 4.6;
        heat.officer('army', x, g.world.physics.groundAt(x, z, T.pos.y + 1, 1), z);
      }
    }
    // turn the turret to you, lift the gun, and fire when it is laid on
    const muzzleY = T.pos.y + 2.1, aim = Math.atan2(P.x - T.pos.x, P.z - T.pos.z) - T.yaw, err = angleDelta(T.turret.rotation.y, aim);
    T.turret.rotation.y += clamp(err, -0.9 * dt, 0.9 * dt);
    T.gun.rotation.x = damp(T.gun.rotation.x, -clamp(Math.atan2(P.y + 1 - muzzleY, d), -0.15, 0.35), 4, dt);
    T.kick = damp(T.kick, 0, 5, dt);
    T.gun.position.z = 1.55 - T.kick;
    T.reload -= dt;
    if (T.reload <= 0 && Math.abs(err) < 0.06 && d > 18 && d < 190) {
      T.muzzle.getWorldPosition(_v);
      if (heat.sees(_v.x, _v.y, _v.z, 200)) {
        T.reload = 5.5 + Math.random() * 2.5;
        T.kick = 0.6;
        // lay off for where you will be, and not quite perfectly
        const lead = d / 110, miss = 3 + d * 0.045;
        _m.set(P.x + (v?.vx ?? 0) * lead + (Math.random() - 0.5) * miss, P.y + 0.6, P.z + (v?.vz ?? 0) * lead + (Math.random() - 0.5) * miss);
        this.shoot(_v, _m, { speed: 110, radius: 6.5 });
        g.fx.flash(_v, _d.subVectors(_m, _v).normalize());
        for (let k = 0; k < 8; k++) g.fx.emit({ x: _v.x, y: _v.y, z: _v.z, vx: _d.x * 6 + (Math.random() - 0.5) * 3, vy: Math.random() * 1.5, vz: _d.z * 6 + (Math.random() - 0.5) * 3, life: 1.4 + Math.random(), size: 1.1, grow: 2.6, r: 0.7, g: 0.68, b: 0.64, a: 0.5, drag: 2, lift: 0.4 });
        const far = _v.distanceTo(g.camera.position);
        g.audio.boom(clamp(1 - far / 220, 0.15, 0.85));
        g.rig.shake = Math.max(g.rig.shake, clamp(0.25 - far / 400, 0, 0.2));
      } else T.reload = 0.6;
    }
  }

  /** Everything away at once, as when you are taken away or wake up in hospital. */
  reset() {
    this.stand(false);
    for (const s of this.shells) { s.life = 0; s.mesh.visible = false; }
    this.wait = 4;
  }
}
