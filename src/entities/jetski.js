import * as THREE from 'three';
import { Builder } from '../core/builder.js';

/**
 * How each kind of boat handles. A jet ski is light and twitchy: quick to its top speed, turns on
 * the spot, leans hard into a turn, slides a little out of it, needs barely a foot of water, and
 * throws a rooster tail of spray behind it.
 * top m/s flat out; push acceleration; turn rudder authority; grip how fast the helm answers;
 * slip how hard the water resists going sideways; draft water needed under the hull; reach the
 * hull's extent forward, aft and to the side for finding the bottom; probes points along the keel
 * checked against piles and quays, with `radius`; box for bullets (half width, half length, bottom,
 * top); heel lean into a turn; stern where the wake starts; out how far to the side you step off.
 */
export const SPECS = {
  boat: { top: 27, push: 8.5, turn: 1.0, grip: 3.2, slip: 2.4, draft: 0.55, reach: [3.0, 2.6, 1.1], probes: [1.7, -1.5], radius: 1.15, box: [1.2, 3.3, -0.6, 1.05], heel: 0.34, stern: 2.9, out: 2.3, hp: 260, pose: 'drive', name: 'Marlin 21' },
  jetski: { top: 31, push: 15, turn: 2.2, grip: 6, slip: 1.5, draft: 0.3, reach: [1.6, 1.4, 0.55], probes: [0.7, -0.7], radius: 0.68, box: [0.62, 1.7, -0.4, 0.95], heel: 0.62, stern: 1.6, out: 1.5, hp: 120, pose: 'jetski', name: 'Wave Dart jet ski' },
};

/** The craft itself: hull, hood, saddle and bars, with `seat` on the saddle where the rider kneels. */
export function buildJetski(materials, color, trim) {
  const group = new THREE.Group(), hull = new THREE.Group();
  group.add(hull);
  const b = new Builder(null, materials, { chunked: false });
  const solid = (pts, y0, y1, c, mat) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: y1 - y0, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    b.geom(g, 0, y0, 0, c, { mat });
  };
  // a pointed hull, a band of the trim colour round its waist, and a white deck
  const plan = [[0, 1.68], [0.36, 1.3], [0.55, 0.55], [0.58, -0.85], [0.5, -1.55], [-0.5, -1.55], [-0.58, -0.85], [-0.55, 0.55], [-0.36, 1.3]];
  solid(plan, -0.28, 0.2, color, 'paint');
  solid(plan.map(([x, z]) => [x * 1.025, z * 1.01]), 0.05, 0.13, trim, 'paint');
  solid(plan.map(([x, z]) => [x * 0.98, z * 0.99]), 0.2, 0.27, 0xe9e4d8, 'paint');
  // the hood, raised over the engine at the front
  solid([[0, 1.5], [0.3, 1.2], [0.44, 0.5], [0.4, 0.3], [-0.4, 0.3], [-0.44, 0.5], [-0.3, 1.2]], 0.27, 0.5, color, 'paint');
  b.box(0, 0.5, 0.8, 0.5, 0.06, 0.62, trim, { mat: 'paint', rot: [0.18, 0, 0] });
  // the saddle, and the footwells either side of it
  b.box(0, 0.27, -0.42, 0.44, 0.3, 1.25, 0x17191d);
  b.box(0, 0.57, -0.42, 0.4, 0.05, 1.18, 0x23262b);
  for (const sx of [-0.4, 0.4]) b.box(sx, 0.27, -0.55, 0.26, 0.02, 1.4, 0x2b2e33);
  // steering column and bars
  b.box(0, 0.48, 0.42, 0.12, 0.34, 0.14, 0x23262b, { rot: [-0.45, 0, 0] });
  b.box(0, 0.84, 0.32, 0.66, 0.035, 0.035, 0xc9ced6, { mat: 'metal' });
  for (const sx of [-0.31, 0.31]) b.box(sx, 0.83, 0.32, 0.1, 0.05, 0.05, 0x17191d);
  b.box(0, 0.78, 0.4, 0.16, 0.06, 0.08, 0x23262b); // the dash between the bars
  // the jet nozzle under the stern, a grab handle on it, a light at the bow
  b.cyl(0, -0.2, -1.6, 0.11, 0.22, 0x17191d, { seg: 10, rot: [Math.PI / 2, 0, 0] });
  b.box(0, 0.27, -1.5, 0.36, 0.08, 0.06, 0xc9ced6, { mat: 'metal' });
  b.box(0, 0.36, 1.5, 0.14, 0.05, 0.06, 0xffffff, { mat: 'headlight' });
  b.build(hull);
  const seat = new THREE.Group(); // the rider kneels on the saddle: the knees go here
  seat.position.set(0, 0.6, -0.38);
  hull.add(seat);
  return { group, hull, seat };
}
