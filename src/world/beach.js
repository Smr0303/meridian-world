import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { SEA, CITY2 } from './layout.js';

// bikinis, and the two party outfits with short shorts
const MODELS = ['Sports_Female_01', 'Female_Party_01', 'Sports_Female_01', 'Female_Party_02'];

/**
 * People out on the sand: groups by the parasols on Marisol Beach and round the Tide Bar on
 * Harbor Beach, some standing about, some dancing. They are townspeople like any other: they
 * scatter from gunfire and can be talked past, but they keep to their spot.
 */
export function buildBeachCrowd(world) {
  const ph = world.physics;
  let k = 0;
  const put = (x, z, yaw, pose, model = MODELS[k++ % MODELS.length]) => {
    const y = heightAt(x, z);
    if (y < SEA + 0.7) return false; // wet sand or sea
    if (ph.query(x - 0.45, z - 0.45, x + 0.45, z + 0.45).some((b) => !b.off && b.y1 > y + 0.3 && b.y0 < y + 1.7)) return false;
    world.standers.push({ pos: new THREE.Vector3(x, y, z), yaw, look: 'party', female: true, model, pose });
    return true;
  };
  // Marisol Beach: the sea is to the west, so most face that way (yaw -π/2 looks along -x)
  const xw = CITY2.x0;
  for (const z of [-116, -78, -40, 8, 118, 156, 194, 232]) {
    const x = xw - 33;
    put(x, z + 2.2, -Math.PI / 2, 'walk');
    put(x - 1.3, z + 3.4, -Math.PI / 2 + 0.6, k % 3 ? 'walk' : 'dance');
  }
  // a knot of dancers on the sand in front of Salt & Lime
  for (const [dx, dz, ry] of [[-14, 6, 0.4], [-15.5, 8, 2.6], [-17, 5.5, -1.2], [-13, 9.5, 3.4], [-16, 11, -2.2]]) put(xw - 40 + dx, 62 + dz, ry, 'dance');
  // beside every parasol on Marisol Beach, in a bikini
  for (const z of [-116, -78, -40, 8, 118, 156, 194, 232]) {
    for (let p = 0; p < 3; p++) {
      const x = xw - 28 - p * 9, pz = z + (p % 2) * 4;
      put(x + 2.4, pz - 1.6, -Math.PI / 2 + (p - 1) * 0.5, p === 1 ? 'dance' : 'walk', 'Sports_Female_01');
      if ((p + Math.round(z)) % 2) put(x - 2.2, pz + 1.8, -Math.PI / 2 - 0.4, 'walk', 'Sports_Female_01');
    }
  }
  // along the water's edge on Marisol Beach
  for (let z = -140; z <= 250; z += 26) put(xw - 62 + ((z / 26) % 2) * 3, z, -Math.PI / 2 + ((z / 13) % 3 - 1) * 0.4, 'walk', 'Sports_Female_01');
  // all along Harbor Beach, in pairs, between the promenade and the sea
  for (let x = -330; x <= 330; x += 34) {
    if (x > 30 && x < 120) continue; // the Tide Bar has its own crowd
    for (const z of [362, 374, 386]) {
      if (put(x, z, (x % 3) * 0.3, 'walk', 'Sports_Female_01')) {
        put(x + 1.4, z + 0.9, Math.PI + 0.6, (x / 34) % 2 ? 'dance' : 'walk', 'Sports_Female_01');
        break;
      }
    }
  }
  // Harbor Beach, round the Tide Bar: the sea is to the south (+z)
  for (const [x, z, ry, pose] of [[60, 369, 0.2, 'walk'], [63.5, 370.5, -0.5, 'walk'], [76, 369.5, 0.4, 'dance'], [79.5, 370, -2.6, 'dance'], [82, 368.5, 2.2, 'walk'],
    [92, 371, 0, 'walk'], [94, 372.5, -0.8, 'dance'], [48, 371, 0.6, 'walk'], [45.5, 372, 2.8, 'dance'], [110, 370, 0, 'walk'], [112.5, 371.5, -2.4, 'dance']]) put(x, z, ry, pose);
}
