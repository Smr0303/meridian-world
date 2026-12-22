import * as THREE from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, damp, lerp, smoothstep } from './util.js';
import { CITY, CITY2, onOpenRoad } from '../world/layout.js';
import { WetStreets } from '../world/roads.js';

/** The grading pass, once main.js has made it (null with &nograde). */
export const look = { pass: null };

/**
 * The last pass of the frame: tone mapping and sRGB, as OutputPass does, and in the same draw a
 * colour grade for the hour and the weather, a soft vignette, light film grain, and a radial blur
 * at speed. Doing it all in one pass means the grade costs almost nothing over the plain output.
 */
export class GradePass extends OutputPass {
  constructor() {
    super();
    Object.assign(this.uniforms, {
      uSlope: { value: new THREE.Vector3(1, 1, 1) },
      uOffset: { value: new THREE.Vector3() },
      uPower: { value: new THREE.Vector3(1, 1, 1) },
      uSat: { value: 1 },
      uPop: { value: 0 },
      uContrast: { value: 0 },
      uVignette: { value: 0.2 },
      uGrain: { value: 0.03 },
      uSeed: { value: 0 },
      uBlur: { value: 0 },
      uAspect: { value: 1.6 },
    });
    this.material.fragmentShader = FRAGMENT;
    this.material.needsUpdate = true;
    look.pass = this;
  }

  setSize(w, h) {
    this.uniforms.uAspect.value = w / Math.max(1, h);
  }

  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    this.uniforms.uSeed.value = (this.uniforms.uSeed.value + 0.6180339) % 1; // the grain moves every frame
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }
}

const FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D tDiffuse;
uniform vec3 uSlope;
uniform vec3 uOffset;
uniform vec3 uPower;
uniform float uSat;
uniform float uPop;
uniform float uContrast;
uniform float uVignette;
uniform float uGrain;
uniform float uSeed;
uniform float uBlur;
uniform float uAspect;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;

void main() {
  vec4 col = texture2D(tDiffuse, vUv);
  // at speed the edges of the picture stream toward the middle; the middle stays sharp
  if (uBlur > 0.002) {
    vec2 d = vUv - vec2(0.5, 0.52);
    float r = length(d * vec2(uAspect, 1.0)) / (0.5 * length(vec2(uAspect, 1.0)));
    vec2 step = d * (uBlur * smoothstep(0.18, 0.95, r) * 0.085 / 7.0);
    vec3 sum = col.rgb;
    for (int i = 1; i < 8; i++) sum += texture2D(tDiffuse, vUv - step * float(i)).rgb;
    col.rgb = sum / 8.0;
  }

  #ifdef LINEAR_TONE_MAPPING
    col.rgb = LinearToneMapping(col.rgb);
  #elif defined(REINHARD_TONE_MAPPING)
    col.rgb = ReinhardToneMapping(col.rgb);
  #elif defined(CINEON_TONE_MAPPING)
    col.rgb = CineonToneMapping(col.rgb);
  #elif defined(ACES_FILMIC_TONE_MAPPING)
    col.rgb = ACESFilmicToneMapping(col.rgb);
  #elif defined(AGX_TONE_MAPPING)
    col.rgb = AgXToneMapping(col.rgb);
  #elif defined(NEUTRAL_TONE_MAPPING)
    col.rgb = NeutralToneMapping(col.rgb);
  #endif
  #ifdef SRGB_TRANSFER
    col = sRGBTransferOETF(col);
  #endif

  // the grade, on the picture as it will be seen: slope, offset and power per channel
  vec3 c = clamp(col.rgb, 0.0, 1.0);
  c = pow(max(c * uSlope + uOffset, 0.0), uPower);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // colour: bright, saturated things (neon, tail lights) gain the most after dark
  c = mix(vec3(l), c, uSat + uPop * smoothstep(0.18, 0.7, l) * smoothstep(0.05, 0.3, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))));
  c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
  // a soft vignette
  float r = length((vUv - 0.5) * vec2(uAspect, 1.0)) / (0.5 * length(vec2(uAspect, 1.0)));
  c *= 1.0 - uVignette * smoothstep(0.42, 1.08, r);
  // film grain, stronger in the shadows
  float n = fract(sin(dot(gl_FragCoord.xy + uSeed * 517.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  c += n * uGrain * (1.0 - 0.7 * l);
  gl_FragColor = vec4(c, 1.0);
}`;

// ---------------------------------------------------------------- the looks of the day
// slope/offset/power in r, g, b; sat; pop (extra colour for bright saturated things); contrast; vignette; grain
const L = (slope, offset, power, sat, pop, contrast, vignette, grain) => ({ slope, offset, power, sat, pop, contrast, vignette, grain });
const NIGHT = L([0.96, 1.0, 1.1], [0.0, 0.006, 0.024], [1.04, 1.0, 0.95], 1.02, 0.55, 0.12, 0.3, 0.04);
const KEYS = [
  [0, NIGHT],
  [4.6, NIGHT],
  [5.6, L([1.03, 0.96, 1.02], [0.018, 0.004, 0.02], [1.0, 1.0, 1.0], 1.06, 0.2, 0.08, 0.26, 0.035)], // first light, rose and violet
  [7.0, L([1.13, 1.06, 0.95], [0.02, 0.012, 0.0], [0.88, 0.92, 0.99], 1.1, 0.0, 0.06, 0.15, 0.03)], // gold morning
  [9.5, L([1.05, 1.015, 0.95], [0.006, 0.003, 0.0], [0.97, 0.99, 1.01], 1.09, 0.0, 0.09, 0.17, 0.025)],
  [12.5, L([1.02, 1.01, 0.99], [0.0, 0.0, 0.004], [1.0, 1.0, 1.0], 1.07, 0.0, 0.1, 0.16, 0.025)], // clean midday
  [15.0, L([1.03, 1.01, 0.97], [0.002, 0.0, 0.002], [1.0, 1.0, 1.0], 1.08, 0.0, 0.1, 0.17, 0.025)],
  [16.9, L([1.09, 1.0, 0.86], [0.012, 0.004, 0.0], [0.96, 1.0, 1.05], 1.13, 0.0, 0.1, 0.2, 0.028)], // late gold
  [17.9, L([1.1, 0.97, 0.88], [0.016, 0.0, 0.01], [0.95, 1.0, 1.01], 1.14, 0.1, 0.1, 0.23, 0.03)], // orange and pink sunset
  [18.7, L([1.0, 0.96, 1.05], [0.008, 0.0, 0.024], [1.0, 1.01, 0.97], 1.06, 0.3, 0.1, 0.26, 0.035)], // purple dusk
  [19.8, L([0.99, 0.96, 1.09], [0.01, 0.004, 0.032], [1.02, 1.0, 0.95], 1.06, 0.5, 0.11, 0.3, 0.04)],
  [20.8, NIGHT],
  [24, NIGHT],
];
// grey weather: less colour, a little cooler, flatter
const GREY = L([0.98, 1.0, 1.03], [0.0, 0.003, 0.01], [1.02, 1.0, 0.98], 0.86, 0, 0.05, 0.22, 0.035);
const FIELDS = ['slope', 'offset', 'power'];

/** Blend the look for an hour, then pull it toward grey for cloud, rain and fog. */
function gradeFor(hours, wx, u) {
  let i = 0;
  while (i < KEYS.length - 2 && hours >= KEYS[i + 1][0]) i++;
  const [h0, a] = KEYS[i], [h1, b] = KEYS[i + 1];
  const t = smoothstep(0, 1, (hours - h0) / Math.max(0.001, h1 - h0));
  const grey = clamp(Math.max(wx.cover * 0.75, wx.fog * 0.9, wx.rain), 0, 1) * 0.85;
  for (const f of FIELDS) {
    const v = u[f === 'slope' ? 'uSlope' : f === 'offset' ? 'uOffset' : 'uPower'].value;
    v.set(lerp(a[f][0], b[f][0], t), lerp(a[f][1], b[f][1], t), lerp(a[f][2], b[f][2], t));
    v.lerp(_g.set(...GREY[f]), grey);
  }
  const mix = (k) => lerp(lerp(a[k], b[k], t), GREY[k], grey);
  u.uSat.value = mix('sat');
  u.uPop.value = lerp(a.pop, b.pop, t) * (1 - grey * 0.3); // neon still glows in the rain
  u.uContrast.value = mix('contrast') * (1 - wx.fog * 0.6);
  u.uVignette.value = mix('vignette');
  u.uGrain.value = mix('grain');
}
const _g = new THREE.Vector3();

// ---------------------------------------------------------------- the screen
/**
 * Everything about how the frame looks rather than what is in it: the grade for the hour and the
 * weather, wet streets (see WetStreets in roads.js), and the feel of speed: a radial blur, a wider
 * view on nitro and in a dive, and the camera trembling on nitro and rough ground. While a cutscene
 * or photo mode holds the camera (`game.camHeld`), the speed effects stand down.
 */
export class Screen {
  constructor(game) {
    this.g = game;
    this.pass = look.pass;
    this.wet = new WetStreets(game);
    this.blur = 0;
    this.lastY = null;
    this.lastVy = 0;
    this.bump = 0;
  }

  update(dt) {
    const g = this.g, rig = g.rig;
    if (this.pass) gradeFor(g.sky.hours, g.world.weather || { cover: 0, rain: 0, fog: 0 }, this.pass.uniforms);
    this.wet.update();

    // speed
    let blur = 0, boost = 0, rumble = 0;
    const v = g.vehicle;
    if (!g.camHeld && g.state === 'play' && dt > 0 && v) {
      if (v === g.car) {
        const s = Math.abs(v.speed);
        blur = smoothstep(31, 66, s) * 0.75;
        if (v.firing) { blur = Math.min(1, blur + 0.45); boost = 1; rumble = 0.035; }
        // rough ground: the jolt of the car's vertical speed changing, and off the made road
        // (a world held nearly still, or a car put somewhere new, is not a bump)
        const jump = this.lastY === null || dt < 0.004 || Math.abs(v.pos.y - this.lastY) > 2;
        const vy = jump ? this.lastVy : (v.pos.y - this.lastY) / dt;
        this.bump = Math.max(this.bump * Math.exp(-6 * dt), jump ? 0 : clamp(Math.abs(vy - this.lastVy) * 0.0045, 0, 0.09));
        this.lastY = v.pos.y;
        this.lastVy = vy;
        const x = v.pos.x, z = v.pos.z;
        const paved = (x > CITY.x0 && x < CITY.x1 && z > CITY.z0 && z < CITY.z1) || (x > CITY2.x0 && x < CITY2.x1 && z > CITY2.z0 && z < CITY2.z1) || onOpenRoad(x, z, 1);
        rumble = Math.max(rumble, this.bump, paved || !v.grounded ? 0 : smoothstep(4, 30, s) * 0.028);
      } else if (v === g.plane && v.airborne) {
        // a steep, fast dive
        const dive = smoothstep(0.12, 0.55, -v.pitch) * smoothstep(38, 70, v.v);
        blur = dive * 0.85;
        boost = dive * 0.7;
        rumble = dive * 0.03;
      } else if (v.kind === 'boat' || v.kind === 'heli') {
        const s = Math.abs(v.speed || 0);
        blur = smoothstep(26, 50, s) * 0.45;
      }
    } else {
      this.lastY = null;
    }
    if (v !== g.car) this.lastY = null;
    this.blur = damp(this.blur, blur, blur > this.blur ? 5 : 3, dt || 0.016);
    if (this.pass) this.pass.uniforms.uBlur.value = g.camHeld ? 0 : this.blur;
    rig.boost = g.camHeld ? 0 : boost;
    rig.rumble = g.camHeld ? 0 : rumble;
  }
}
