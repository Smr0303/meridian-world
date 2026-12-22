import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/util.js';
import { SEA } from '../world/layout.js';

const VIEWS = {
  foot: { dist: 4.4, height: 1.52, pitch: 0.16, fov: 58, stiff: 16 },
  car: { dist: 7.6, height: 1.35, pitch: 0.2, fov: 62, stiff: 30 },
  plane: { dist: 16, height: 2.2, pitch: 0.14, fov: 64, stiff: 40 },
  boat: { dist: 10.5, height: 1.7, pitch: 0.2, fov: 62, stiff: 24 },
  heli: { dist: 15, height: 2.1, pitch: 0.24, fov: 62, stiff: 30 },
  train: { dist: 34, height: 3, pitch: 0.22, fov: 56, stiff: 40 },
};
const _dir = new THREE.Vector3(), _look = new THREE.Vector3();

/**
 * Third-person camera that orbits its subject, keeps clear of walls and falls in behind
 * vehicles. `seat` and `eye` views look out from a fixed point instead.
 */
export class CameraRig {
  constructor(camera, physics) {
    this.camera = camera;
    this.physics = physics;
    this.yaw = 0;
    this.pitch = 0.16;
    this.zoom = 1;
    this.dist = 4.4;
    this.target = new THREE.Vector3();
    this.firstPerson = false;
    this.shake = 0;
    this.kind = 'foot';
    this.armed = false; // over-the-shoulder view, for aiming
    this.zoomed = false;
    this.aimK = 0;
    this.zoomK = 0;
    this.gun = false; // a gun is out in a vehicle: the view lifts to look over it and stops swinging back behind
    this.gunK = 0;
    this.scope = false; // looking down a rifle scope
    // the feel of speed, asked for each frame by the screen (core/post.js): 0..1 for a wider view, and how hard to tremble
    this.boost = 0;
    this.rumble = 0;
    this.boostK = 0;
    this.rumbleK = 0;
    this.clock = 0;
  }

  /** Place the camera directly behind a subject facing `yaw`. */
  snap(focus) {
    this.yaw = focus.yaw;
    this.kind = focus.kind;
    const v = VIEWS[focus.kind] || VIEWS.foot;
    this.pitch = v.pitch;
    this.dist = v.dist * this.zoom;
    this.target.copy(focus.pos).y += v.height;
  }

  /**
   * focus: { kind, pos, yaw, speed, eye?, baseYaw? }. Writes to `cam` (the live camera by default).
   */
  update(dt, input, focus, cam = this.camera) {
    if (input) {
      const fine = this.scope ? 0.2 : 1; // a scope magnifies your hand as well as the view
      this.yaw -= input.dx * 0.0026 * fine;
      this.pitch = clamp(this.pitch + input.dy * 0.0022 * fine, -1.25, 1.35);
      if (input.wheel) this.zoom = clamp(this.zoom * (1 + input.wheel * 0.0012), 0.45, 2.4);
    }
    const eyeView = focus.kind === 'seat' || (focus.kind === 'foot' && (this.firstPerson || this.scope));
    if (eyeView) {
      if (focus.kind === 'seat') {
        if (this.kind !== 'seat') { this.yawOff = 0; this.pitch = 0; }
        this.yawOff = clamp((this.yawOff || 0) - (input ? input.dx * 0.0026 : 0), -2.6, 2.6);
        this.yaw = focus.baseYaw + this.yawOff;
        cam.position.copy(focus.eye);
      } else {
        cam.position.copy(focus.pos);
        cam.position.y += 1.64;
        cam.position.x += Math.sin(this.yaw) * 0.12;
        cam.position.z += Math.cos(this.yaw) * 0.12;
      }
      const p = clamp(this.pitch, -1.3, 1.3), cp = Math.cos(p);
      _look.set(cam.position.x + Math.sin(this.yaw) * cp, cam.position.y - Math.sin(p), cam.position.z + Math.cos(this.yaw) * cp);
      cam.lookAt(_look);
      cam.fov = damp(cam.fov, focus.kind === 'seat' ? 68 : this.scope ? 9 : this.armed && this.zoomed ? 48 : 72, this.scope ? 18 : 8, dt);
      cam.near = 0.08;
      cam.updateProjectionMatrix();
      this.kind = focus.kind;
      return;
    }

    const v = VIEWS[focus.kind] || VIEWS.foot;
    if (this.kind !== focus.kind) {
      this.kind = focus.kind;
      if (focus.kind !== 'foot') this.yaw = focus.yaw;
      this.pitch = v.pitch;
    }
    // vehicles pull the view back in line once you stop steering it
    // (a helicopter turns on the spot, so its view follows even at a hover)
    if (focus.kind !== 'foot' && !this.gun && input && input.now - input.lastLook > 1.6 && (Math.abs(focus.speed) > 1.5 || focus.kind === 'heli')) {
      this.yaw = dampAngle(this.yaw, focus.yaw, focus.kind === 'plane' ? 3.4 : 2.6, dt);
      this.pitch = damp(this.pitch, v.pitch, 1.4, dt);
    }
    // with a gun drawn the view moves in over the right shoulder
    const foot = focus.kind === 'foot';
    this.aimK = damp(this.aimK, foot && this.armed ? 1 : 0, 9, dt);
    this.zoomK = damp(this.zoomK, foot && this.armed && this.zoomed ? 1 : 0, 12, dt);
    const gun = this.gun && !foot;
    if (gun && !this.gunWas) this.pitch = Math.min(this.pitch, 0.07); // level the view, so the crosshair starts on the road ahead and not on your own roof
    this.gunWas = gun;
    this.gunK = damp(this.gunK, gun ? 1 : 0, 8, dt);
    _look.copy(focus.pos);
    _look.y += v.height + 0.1 * this.aimK + this.gunK * (focus.kind === 'heli' ? 0.3 : 1.0);
    if (this.aimK > 0.01) {
      const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
      const room = this.physics.raycast(_look.x, _look.y, _look.z, rx, 0, rz, 0.8) - 0.22;
      const side = Math.min(0.56, Math.max(0, room)) * this.aimK;
      _look.x += rx * side;
      _look.z += rz * side;
    }
    if (dt > 0) this.target.lerp(_look, 1 - Math.exp(-v.stiff * dt));
    else this.target.copy(_look);

    const cp = Math.cos(this.pitch);
    _dir.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    let want = v.dist * this.zoom * (focus.kind === 'car' ? 1 + Math.min(Math.abs(focus.speed), 40) * 0.006 : 1);
    want += (2.5 - 0.9 * this.zoomK - want) * this.aimK;
    want *= 1 - 0.18 * this.gunK;
    let d = want;
    if (focus.kind === 'foot' || focus.kind === 'car') {
      const hit = this.physics.raycast(this.target.x, this.target.y, this.target.z, _dir.x, _dir.y, _dir.z, want + 0.35);
      d = clamp(hit - 0.3, 0.45, want);
    }
    this.dist = d < this.dist || dt === 0 ? d : damp(this.dist, d, 5, dt);
    cam.position.copy(this.target).addScaledVector(_dir, this.dist);
    const floor = Math.max(this.physics.h(cam.position.x, cam.position.z), SEA) + 0.3;
    if (cam.position.y < floor) cam.position.y = floor;
    if (this.shake > 0.001) {
      cam.position.x += (Math.random() - 0.5) * this.shake;
      cam.position.y += (Math.random() - 0.5) * this.shake;
      this.shake = damp(this.shake, 0, 6, dt);
    }
    // a steady tremble (nitro, rough ground, a dive) that wanders rather than jitters
    this.clock += dt;
    this.rumbleK = damp(this.rumbleK, foot ? 0 : this.rumble, this.rumble > this.rumbleK ? 10 : 4, dt);
    if (this.rumbleK > 0.001) {
      const c = this.clock, a = this.rumbleK;
      cam.position.x += (Math.sin(c * 31.7) * 0.55 + Math.sin(c * 17.3 + 1.7) * 0.45) * a;
      cam.position.y += (Math.sin(c * 27.1 + 0.6) * 0.6 + Math.sin(c * 41.9 + 2.9) * 0.4) * a;
      cam.position.z += Math.sin(c * 23.3 + 4.1) * a * 0.5;
    }
    cam.lookAt(this.target);
    this.boostK = damp(this.boostK, foot ? 0 : this.boost, this.boost > this.boostK ? 6 : 2.2, dt);
    let fov = v.fov + (foot ? 0 : Math.min(Math.abs(focus.speed), 60) * 0.22) + this.boostK * 9;
    fov += (54 - 15 * this.zoomK - fov) * this.aimK;
    cam.fov = dt > 0 ? damp(cam.fov, fov, this.aimK > 0.01 ? 9 : 3, dt) : fov;
    cam.near = focus.kind === 'plane' ? 1.2 : focus.kind === 'foot' ? 0.12 : 0.3;
    cam.updateProjectionMatrix();
  }
}
