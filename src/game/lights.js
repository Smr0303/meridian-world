import * as THREE from 'three';
import { damp, lerp } from '../core/util.js';

/**
 * A fixed handful of real lamps shared by every lit place. They migrate to whichever
 * rooms are nearest, fading out before they move, so the lighting set-up never changes size.
 */
export class LightPool {
  constructor(scene, spots, count = 4) {
    this.spots = spots;
    this.clock = 0;
    this.near = [];
    this.lights = [];
    for (let i = 0; i < count; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 20, 1.5);
      scene.add(l);
      this.lights.push({ l, spot: null, k: 0 });
    }
  }

  update(dt, cam, night) {
    this.clock -= dt;
    if (this.clock <= 0) {
      this.clock = 0.3;
      this.near = this.spots
        .map((s) => ({ s, d: s.pos.distanceToSquared(cam) }))
        .filter((e) => e.d < 95 * 95)
        .sort((a, b) => a.d - b.d)
        .slice(0, this.lights.length)
        .map((e) => e.s);
    }
    for (const L of this.lights) {
      const keep = L.spot && this.near.includes(L.spot);
      L.k = damp(L.k, keep ? 1 : 0, 6, dt);
      if (!keep && L.k < 0.03) {
        L.spot = this.near.find((s) => !this.lights.some((o) => o.spot === s)) || null;
        if (L.spot) {
          L.l.position.copy(L.spot.pos);
          L.l.color.set(L.spot.color);
          L.l.distance = L.spot.range;
        }
      }
      L.l.intensity = L.spot ? L.spot.intensity * 0.2 * L.k * lerp(L.spot.day, 1, night) : 0;
    }
  }
}
