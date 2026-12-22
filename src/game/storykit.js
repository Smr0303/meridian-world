import * as THREE from 'three';
import { hdr } from '../core/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** A point on free, standable ground at or close to (x, z): steps aside from anything solid that stands there. */
export function freeSpot(world, x, z, hint) {
  const ph = world.physics, at = (px, pz) => ph.groundAt(px, pz, (hint ?? ph.h(px, pz)) + 1);
  let px = x, pz = z, y = at(px, pz);
  for (let k = 1; k < 30 && ph.query(px - 0.5, pz - 0.5, px + 0.5, pz + 0.5).some((b) => b.y0 < y + 1.6 && b.y1 > y + 0.4); k++) {
    px = x + Math.cos(k * 2.4) * k * 0.5;
    pz = z + Math.sin(k * 2.4) * k * 0.5;
    y = at(px, pz);
  }
  return V(px, y, pz);
}

/** A column of light, as the free jobs have, in a colour of your choosing. */
export function lightColumn(scene, color, radius = 1.3, height = 26) {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, 18, 1, true).translate(0, height / 2, 0),
    new THREE.MeshBasicMaterial({ color: hdr(color, 1.5), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  );
  m.userData.noAO = true;
  scene.add(m);
  return m;
}
