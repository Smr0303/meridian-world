import * as THREE from 'three';
import { CITY2, LAND2, MARINA, SEA } from './layout.js';
import { sea, seaLights, heightAt } from './terrain.js';

const PALETTE = [0xff4fa8, 0x3fe0ff, 0xa06bff]; // pink, teal, violet

/** Light that glows by itself and adds to what is behind it: a wash up a trunk, a pool on the ground, a glow in the fronds. */
function glowMaterial(mode) {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vC;
      varying float vA;
      void main() {
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vec3 n = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        float facing = abs(dot(n, normalize(cameraPosition - wp.xyz)));
        ${mode === 'trunk' ? 'vA = pow(clamp(1.0 - position.y / 7.2, 0.0, 1.0), 1.6) * facing * facing * 0.4;'
        : mode === 'pool' ? 'float r = clamp(1.0 - length(position.xz) / 1.8, 0.0, 1.0); vA = r * r * 0.45;'
        : 'vA = pow(clamp(facing, 0.0, 1.0), 3.0) * 0.1;'}
        vC = instanceColor;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying vec3 vC;
      varying float vA;
      void main() { gl_FragColor = vec4(min(vC * max(vA, 0.0) * uNight, vec3(4.0)), 1.0); }`,
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: mode === 'pool' ? THREE.FrontSide : THREE.DoubleSide,
  });
}

/**
 * After dark the waterfronts glow. Palms along the promenades (Coral Parade and its beach, Harbor
 * Beach, the marina quay) are lit from below in pink, teal and violet, and the sea picks up the lamps,
 * the neon and anything bright in the sky. The signs and tubes themselves are built with the places
 * they belong to (marisol.js, landmarks.js, coast.js), which list their brightest lights in
 * `world.glows` for the sea to reflect.
 */
export class Neon {
  constructor(game) {
    const g = (this.g = game), w = g.world;
    const lit = (t) => t.kind === 'palm' && (
      (t.x > CITY2.x0 - 26 && t.x < CITY2.x0 + 6 && t.z > CITY2.z0 - 20 && t.z < CITY2.z1 + 10) ||
      (t.x > CITY2.x0 && t.x < CITY2.x0 + 130 && t.z > CITY2.z0 && t.z < CITY2.z1 && t.y > 0.1) ||
      (t.z > 338 && t.z < 382 && Math.abs(t.x) < 400) ||
      (Math.abs(t.z - LAND2.z1) < 10 && t.x > MARINA.x0 - 40 && t.x < MARINA.x1 + 40)
    );
    const palms = w.trees.filter(lit);
    // one set for each city, so the one out of sight is not drawn
    this.sets = [palms.filter((t) => t.x < -600), palms.filter((t) => t.x >= -600)].filter((l) => l.length).map((list) => this.uplights(w.scene, list));

    // what the sea can reflect: lights listed by the places along the water, and outdoor lamps near it
    const wet = (p) => {
      for (let a = 0; a < 6.28; a += 0.785) for (const d of [40, 90, 150]) if (heightAt(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d) < SEA - 0.5) return true;
      return false;
    };
    for (const L of w.lights) if (!L.day && wet(L.pos)) sea.sources.push({ pos: L.pos, color: new THREE.Color(L.color).multiplyScalar(0.8), k: 1, sharp: 240 });
    for (const G of w.glows || []) if (wet(G.pos)) sea.sources.push({ pos: G.pos, color: new THREE.Color(G.color).multiplyScalar(G.k ?? 1.4), k: 1, sharp: G.sharp || 200 });
  }

  /** Light washing up each trunk, a pool at its foot and a glow under the fronds, one instance per palm. */
  uplights(scene, list) {
    // the trunk bends as a palm's does in props.js: six lengths, each leaning a little more
    const pts = [new THREE.Vector3()];
    for (let i = 0, x = 0, y = 0; i < 6; i++) {
      const lean = 0.05 + i * 0.035;
      x += Math.sin(lean) * 1.2;
      y += Math.cos(lean) * 1.2;
      pts.push(new THREE.Vector3(x, y, 0));
    }
    const top = pts[6];
    const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.3, 8, false);
    const pool = new THREE.CircleGeometry(1.8, 16).rotateX(-Math.PI / 2);
    const halo = new THREE.IcosahedronGeometry(1, 1).scale(2.4, 0.7, 2.4).translate(top.x, top.y - 0.2, 0);
    const mats = [glowMaterial('trunk'), glowMaterial('pool'), glowMaterial('halo')];
    const m = new THREE.Matrix4(), c = new THREE.Color(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
    let cx = 0, cz = 0;
    const meshes = [trunk, pool, halo].map((geo, k) => {
      const mesh = new THREE.InstancedMesh(geo, mats[k], list.length);
      list.forEach((t, i) => {
        if (k === 1) m.makeTranslation(t.x, t.y + 0.07, t.z);
        else m.compose(p.set(t.x, t.y, t.z), q.setFromAxisAngle(up, t.ry), s.set(t.s, t.s, t.s));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c.setHex(PALETTE[i % 3]).multiplyScalar(1.1));
      });
      mesh.frustumCulled = false;
      mesh.renderOrder = 7;
      mesh.userData.noAO = true;
      mesh.visible = false;
      scene.add(mesh);
      return mesh;
    });
    for (const t of list) { cx += t.x / list.length; cz += t.z / list.length; }
    return { meshes, mats, cx, cz };
  }

  update() {
    const g = this.g, night = g.sky.night, cam = g.camera.position;
    for (const S of this.sets) {
      const on = night > 0.03 && Math.hypot(S.cx - cam.x, S.cz - cam.z) < 1100;
      for (const mesh of S.meshes) mesh.visible = on;
      if (on) for (const mat of S.mats) mat.uniforms.uNight.value = night;
    }
    seaLights(cam, night);
  }
}
