import * as THREE from 'three';
import { angleDelta, clamp, damp, hdr } from '../core/util.js';

const _t = new THREE.Vector3();

/**
 * The police helicopter: it circles above you, lights you up at night and, when told to, shoots.
 * o.army makes it an olive gunship with rocket pods and no searchlight; o.radius and o.lift set how
 * wide and how high it circles, so that several can share the sky.
 */
export class Chopper {
  constructor(world, o = {}) {
    this.world = world;
    this.army = !!o.army;
    this.radius = o.radius || 36;
    this.lift = o.lift || 0;
    this.side = o.side ?? 12; // how far off your tail it sits when you fly
    const g = (this.group = new THREE.Group());
    const navy = new THREE.MeshStandardMaterial({ color: o.army ? 0x3d4430 : 0x18233d, roughness: o.army ? 0.75 : 0.4, metalness: 0.3 });
    const white = new THREE.MeshStandardMaterial({ color: o.army ? 0x2e3326 : 0xe9e9e4, roughness: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.5 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0c1218, roughness: 0.1, metalness: 0.8 });
    const add = (geo, mat, x, y, z, parent = g) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    add(new THREE.SphereGeometry(1, 14, 10).scale(1.05, 1.0, 2.1), navy, 0, 0, 0);
    add(new THREE.SphereGeometry(0.86, 12, 8).scale(1.0, 0.86, 1.2), glass, 0, 0.12, 1.15);
    add(new THREE.BoxGeometry(2.14, 0.34, 2.2), white, 0, -0.1, -0.1);
    add(new THREE.BoxGeometry(0.3, 0.34, 3.9), navy, 0, 0.3, -3.5);
    add(new THREE.BoxGeometry(0.1, 1.1, 0.7), white, 0, 0.85, -5.2);
    add(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 8), dark, 0, 1.2, 0);
    for (const sx of [-0.85, 0.85]) {
      add(new THREE.BoxGeometry(0.09, 0.09, 3.2), dark, sx, -1.25, 0.2);
      for (const sz of [-0.8, 1.0]) add(new THREE.BoxGeometry(0.07, 0.5, 0.07), dark, sx * 0.92, -1.0, sz);
    }
    this.rotor = new THREE.Group();
    this.rotor.position.y = 1.46;
    g.add(this.rotor);
    for (const ry of [0, Math.PI / 2]) add(new THREE.BoxGeometry(8.2, 0.05, 0.24), dark, 0, 0, 0, this.rotor).rotation.y = ry;
    const disc = add(new THREE.CircleGeometry(4.1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x20242a, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), 0, 0.01, 0, this.rotor);
    disc.castShadow = false;
    disc.userData.noAO = true;
    this.tail = add(new THREE.BoxGeometry(0.05, 1.3, 0.14), dark, 0.18, 0.5, -5.25);
    this.blink = add(new THREE.SphereGeometry(0.12, 6, 5), new THREE.MeshBasicMaterial({ color: hdr(0xff2a1a, 4) }), 0, -0.62, 0.4);
    this.blink.castShadow = false;
    if (o.army) {
      // stub wings with a rocket pod under each, and a gun under the nose
      add(new THREE.BoxGeometry(3.6, 0.1, 0.7), white, 0, -0.2, -0.3);
      for (const sx of [-1.6, 1.6]) add(new THREE.CylinderGeometry(0.2, 0.2, 1.3, 10).rotateX(Math.PI / 2), dark, sx, -0.45, -0.2);
      add(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6).rotateX(Math.PI / 2), dark, 0, -0.85, 2.1);
    }
    // the searchlight: a cone of light in the air and a bright patch where it lands
    const beam = new THREE.CylinderGeometry(0.25, 4.2, 1, 18, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2);
    this.beam = new THREE.Mesh(beam, new THREE.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.pool = new THREE.Mesh(new THREE.CircleGeometry(4.6, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    for (const m of [this.beam, this.pool]) {
      m.userData.noAO = true;
      m.frustumCulled = false;
      m.visible = false;
      world.scene.add(m);
    }
    g.visible = false;
    g.rotation.order = 'YXZ';
    world.scene.add(g);
    this.pos = g.position;
    this.on = false;
    this.falling = false;
    this.hp = 0;
    this.yaw = 0;
    this.a = 0;
    this.vy = 0;
    this.rest = 0; // seconds before another can be sent
    this.shootT = 2;
    this.burst = 0;
  }

  /** Come in from far off, high up. */
  launch(P) {
    const a = Math.random() * 6.283;
    this.pos.set(P.x + Math.cos(a) * 320, P.y + 120, P.z + Math.sin(a) * 320);
    this.a = a;
    this.on = true;
    this.falling = false;
    this.leaving = false;
    this.hp = 600;
    this.group.visible = true;
  }

  away() {
    this.on = false;
    this.group.visible = this.beam.visible = this.pool.visible = false;
  }

  /**
   * Returns 'crash' on the frame a falling helicopter meets the ground.
   * air: { yaw, speed } when you are flying yourself, so that it sits on your tail instead of circling.
   */
  update(dt, t, P, night, air = null) {
    if (this.rest > 0) this.rest -= dt;
    if (!this.on) return null;
    const ph = this.world.physics, p = this.pos;
    this.rotor.rotation.y += dt * (this.falling ? 14 : 30);
    this.tail.rotation.x += dt * 40;
    this.blink.visible = Math.floor(t * 2) % 2 === 0;
    if (this.falling) {
      this.vy -= 12 * dt;
      p.y += this.vy * dt;
      p.x += this.vx * dt;
      p.z += this.vz * dt;
      this.yaw += 6 * dt;
      this.group.rotation.set(0.3, this.yaw, 0.5);
      this.beam.visible = this.pool.visible = false;
      this.world.fx.fire(p.x, p.y, p.z, 2);
      let floor = ph.h(p.x, p.z);
      for (const b of ph.query(p.x - 2, p.z - 2, p.x + 2, p.z + 2)) if (b.y1 < p.y + 1.5) floor = Math.max(floor, b.y1);
      if (p.y > floor + 1.2) return null;
      this.away();
      this.rest = 50;
      return 'crash';
    }
    // hold a circle round you, above whatever stands there
    this.a += dt * 0.2;
    const chase = air && !this.leaving;
    const R = this.leaving ? 500 : this.radius;
    // on your tail and a little to one side when you fly; a slow circle round you otherwise
    const x = chase ? P.x - Math.sin(air.yaw) * 34 + Math.cos(air.yaw) * this.side : P.x + Math.cos(this.a) * R;
    const z = chase ? P.z - Math.cos(air.yaw) * 34 - Math.sin(air.yaw) * this.side : P.z + Math.sin(this.a) * R;
    let top = Math.max(P.y, ph.h(x, z));
    for (const b of ph.query(p.x - 6, p.z - 6, p.x + 6, p.z + 6)) top = Math.max(top, b.y1 - 24);
    const y = chase ? Math.max(P.y + 9, top - 20) + this.lift * 0.5 : top + 34 + this.lift + (this.leaving ? 60 : 0);
    _t.set(x - p.x, y - p.y, z - p.z);
    const dist = _t.length(), v = chase ? Math.min(clamp(air.speed + 18, 46, 86), air.speed * 0.97 + dist * 1.1) : Math.min(46, dist * 1.4);
    if (dist > 0.01) p.addScaledVector(_t, (v * dt) / dist);
    if (this.leaving && Math.hypot(p.x - P.x, p.z - P.z) > 380) { this.away(); return null; }
    const want = Math.atan2(P.x - p.x, P.z - p.z);
    this.yaw += angleDelta(this.yaw, want) * (1 - Math.exp(-2.5 * dt));
    this.group.rotation.set(0.12, this.yaw, clamp(-angleDelta(this.yaw, want) * 0.6, -0.4, 0.4) + 0.08);
    // light
    const lit = night > 0.25 && !this.leaving && !this.army;
    this.beam.visible = this.pool.visible = lit;
    if (lit) {
      const gy = Math.max(ph.groundAt(P.x, P.z, P.y + 0.5), P.y) + 0.07;
      this.pool.position.set(damp(this.pool.position.x, P.x, 3, dt), gy, damp(this.pool.position.z, P.z, 3, dt));
      this.beam.position.copy(p);
      this.beam.position.y -= 0.7;
      this.beam.lookAt(this.pool.position);
      this.beam.scale.set(1, 1, this.beam.position.distanceTo(this.pool.position));
      this.beam.material.opacity = 0.07 * night;
      this.pool.material.opacity = 0.2 * night;
    }
    return null;
  }

  /** Returns true when this hit brings it down. */
  hit(damage) {
    if (!this.on || this.falling) return false;
    this.hp -= damage;
    if (this.hp > 0) return false;
    this.falling = true;
    this.vy = 0;
    this.vx = Math.sin(this.yaw) * 6;
    this.vz = Math.cos(this.yaw) * 6;
    return true;
  }
}
