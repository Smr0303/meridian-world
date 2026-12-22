import * as THREE from 'three';
import { createCharacter } from './character.js';
import { Ragdoll } from './ragdoll.js';

const ID = new THREE.Quaternion(), HIPS = new THREE.Vector3(0, 0.93, 0), HEAD = new THREE.Vector3(0, 0.72, 0);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion();

/**
 * Somebody who can be struck, knocked off their feet and, if they live, get up again.
 * Townspeople and police officers are both built on this.
 */
export class Person {
  constructor(world, look) {
    this.world = world;
    this.c = createCharacter(look);
    this.x = this.y = this.z = this.yaw = 0;
    this.hp = 100;
    this.dead = false;
    this.fall = 0; // 0 on their feet, 1 falling or lying, 2 getting up
    this.clock = 0;
    this.rag = null;
    this.head = false;
    world.scene.add(this.c.root);
  }

  /** Distance along a ray to this person, or Infinity. Leaves `this.head` true when it struck the head. */
  ray(ox, oy, oz, dx, dy, dz, max) {
    if (this.fall || !this.c.root.visible) return Infinity;
    const px = ox - this.x, pz = oz - this.z;
    const a = dx * dx + dz * dz;
    if (a < 1e-8) return Infinity;
    const b = px * dx + pz * dz, disc = b * b - a * (px * px + pz * pz - 0.09);
    if (disc < 0) return Infinity;
    const t = (-b - Math.sqrt(disc)) / a;
    if (t < 0 || t > max) return Infinity;
    const top = (this.c.hips.position.y + 0.86) * this.c.root.scale.y, hy = oy + dy * t - this.y;
    if (hy < 0 || hy > top) return Infinity;
    this.head = hy > top - 0.28;
    return t;
  }

  /** Knock them off their feet. vel is the body's velocity; `push` is a further shove at the point `at`. */
  knock(vel, push = null, at = null) {
    if (!this.rag) this.rag = new Ragdoll(this.c, this.world.physics);
    this.c.root.visible = true;
    this.rag.start(vel, push, at);
    this.fall = 1;
    this.clock = 0;
  }

  /**
   * Runs the fall and the getting up. Returns true while the person is not in command of
   * themselves; the frame it returns false, x, y, z and yaw say where they now stand.
   */
  fallen(dt, lie = 2.4) {
    if (!this.fall) return false;
    this.clock += dt;
    const c = this.c, root = c.root;
    if (this.fall === 1) {
      this.rag.step(dt);
      if (this.dead || !this.rag.asleep || this.clock < lie) return true;
      // stand the figure's root where the body lies, without moving the body
      root.updateWorldMatrix(true, true);
      c.hips.getWorldPosition(_v);
      c.hips.getWorldQuaternion(_q);
      const left = new THREE.Vector3(1, 0, 0).applyQuaternion(_q);
      if (Math.hypot(left.x, left.z) > 0.3) this.yaw = Math.atan2(-left.z, left.x);
      this.x = _v.x;
      this.z = _v.z;
      this.y = this.world.physics.groundAt(_v.x, _v.z, _v.y + 0.3);
      root.position.set(this.x, this.y, this.z);
      root.rotation.set(0, this.yaw, 0);
      root.updateMatrixWorld(true);
      c.hips.position.copy(root.worldToLocal(_v));
      c.hips.quaternion.copy(root.getWorldQuaternion(_r).invert().multiply(_q));
      this.fall = 2;
      this.clock = 0;
      return true;
    }
    const k = 1 - Math.exp(-3.4 * dt);
    for (const j of [c.hips, c.chest, c.head, c.armL.a, c.armL.b, c.armR.a, c.armR.b, c.legL.a, c.legL.b, c.legR.a, c.legR.b]) j.quaternion.slerp(ID, k);
    c.hips.position.lerp(HIPS, k);
    c.head.position.lerp(HEAD, k);
    if (this.clock < 1.5) return true;
    c.reset();
    this.fall = 0;
    return false;
  }

  /** Back on their feet at once, unharmed: used when someone is put back into the world. */
  restore() {
    this.c.reset();
    this.fall = 0;
    this.dead = false;
    this.hp = 100;
  }
}
