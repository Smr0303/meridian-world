import * as THREE from 'three';

/** How wet the streets are (0..1) and the clock the water moves by; set every frame by the wet-streets system in roads.js. */
export const WET = { uWet: { value: 0 }, uWetTime: { value: 0 } };

/**
 * Where puddles lie on wet asphalt, in world x/z: 0 dry, 1 standing water. Shared by the road
 * surfaces and the light streaks drawn over them, so a streak brightens exactly where a puddle is.
 */
export const PUDDLE_GLSL = /* glsl */ `
float wetHash(vec2 p) {
  vec2 q = fract(p * vec2(0.1031, 0.103));
  q += dot(q, q.yx + 33.33);
  return fract((q.x + q.y) * q.x);
}
float wetNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wetHash(i), wetHash(i + vec2(1.0, 0.0)), f.x), mix(wetHash(i + vec2(0.0, 1.0)), wetHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float wetPuddle(vec2 xz, float wet) {
  float n = wetNoise(xz * 0.17) * 0.62 + wetNoise(xz * 0.53 + 7.3) * 0.38;
  float edge = 0.6 - 0.1 * wet; // the wetter it is, the more the puddles join up
  return smoothstep(edge, edge + 0.05, n);
}
`;

// the city's asphalt, as the builder stores it (linear); wet asphalt shines and holds puddles, nothing else does
const ASPHALT_LINEAR = '0.0423, 0.0467, 0.0561';

/** Teach a vertex-coloured standard material to shine and pool water when the streets are wet. */
function wettable(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWet = WET.uWet;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWetPos;\nvarying float vWetUp;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
  vec4 wetWp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wetWp = instanceMatrix * wetWp;
  #endif
  wetWp = modelMatrix * wetWp;
  vWetPos = wetWp.xyz;
  vWetUp = normalize(mat3(modelMatrix) * objectNormal).y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uWet;\nvarying vec3 vWetPos;\nvarying float vWetUp;\n${PUDDLE_GLSL}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  float wetPool = 0.0;
  if (uWet > 0.01 && vWetUp > 0.8 && vWetPos.y < 3.0) {
    float asphalt = 1.0 - smoothstep(0.008, 0.02, distance(vColor.rgb, vec3(${ASPHALT_LINEAR})));
    if (asphalt > 0.0) {
      wetPool = wetPuddle(vWetPos.xz, uWet) * asphalt * uWet;
      roughnessFactor = mix(roughnessFactor, 0.3, asphalt * uWet * 0.8);
      // no smoother than this: a true mirror focuses the moon into more light than the frame can hold, and it all goes black
      roughnessFactor = mix(roughnessFactor, 0.13, wetPool);
      diffuseColor.rgb *= 1.0 - 0.4 * wetPool;
    }
  }`)
      // seen at a low angle, standing water shows the sky at the horizon
      .replace('#include <opaque_fragment>', `#ifdef USE_FOG
  if (wetPool > 0.0) {
    float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    float f = 1.0 - facing;
    outgoingLight = mix(outgoingLight, fogColor, f * f * f * f * wetPool * 0.85);
  }
  #endif
  #include <opaque_fragment>`);
  };
  return material;
}

/**
 * The shared material table. Nearly every static surface is one of these, coloured per
 * vertex, so the whole world renders in a few dozen draw calls.
 */
export function createMaterials() {
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const m = {
    solid: { material: std({ roughness: 0.9, metalness: 0 }), cast: true, receive: true },
    gloss: { material: std({ roughness: 0.3, metalness: 0.12 }), cast: true, receive: true },
    metal: { material: std({ roughness: 0.28, metalness: 0.9 }), cast: true, receive: true },
    paint: { material: std({ roughness: 0.22, metalness: 0.55 }), cast: true, receive: true },
    glass: {
      material: std({ roughness: 0.04, metalness: 0.85, transparent: true, opacity: 0.3, depthWrite: false }),
      receive: false, order: 5, noAO: true,
    },
    darkglass: { material: std({ roughness: 0.08, metalness: 0.9 }), cast: true, receive: true },
    water: {
      // drawn above ground paving, below painted markings
      material: std({ roughness: 0.05, metalness: 0.75, transparent: true, opacity: 0.88, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -9 }),
      receive: true, order: 2, noAO: true,
    },
    // lies on top of another flat surface
    decal: {
      material: std({ roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }),
      receive: true,
    },
    mark: {
      material: std({ roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 }),
      receive: true,
    },
    // always lit: screens, signal lamps
    glow: { material: new THREE.MeshBasicMaterial({ vertexColors: true }) },
    // lit only after dark; additive, so it vanishes when its colour is black
    night: {
      material: new THREE.MeshBasicMaterial({
        vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8,
      }),
      order: 6, noAO: true,
    },
  };
  m.night.material.color.setScalar(0);
  wettable(m.solid.material); // the asphalt slab under each city
  wettable(m.decal.material); // the roads laid across open country
  return m;
}
