import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sea } from './terrain.js';
import { SEA } from './layout.js';
import { hdr, rng } from '../core/util.js';

const POOL = 7000; // sparks alive at once, at most
const BARGE = new THREE.Vector3(-1565, SEA, 60); // moored off Marisol beach
const COLORS = [[1, 0.25, 0.62], [0.2, 0.95, 0.95], [0.66, 0.36, 1], [1, 0.74, 0.3], [1, 1, 1], [1, 0.22, 0.16], [0.35, 1, 0.45]];
const GOLD = [1, 0.72, 0.32];

/** Fireworks nights: two a week. */
export const showNight = (day) => day % 7 === 3 || day % 7 === 6;

const VERT = /* glsl */ `
uniform float uT, uScale, uFog;
attribute vec3 aV;
attribute vec4 aA; // born, life, drag, gravity
attribute vec4 aC; // colour, size
attribute vec2 aB; // random, flicker
varying vec3 vC;
varying float vK;
void main() {
  float age = uT - aA.x;
  if (age < 0.0 || age > aA.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  float e = aA.z > 0.0 ? (1.0 - exp(-aA.z * age)) / aA.z : age;
  vec3 p = position + aV * e - vec3(0.0, 4.9 * aA.w * age * age, 0.0);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float life = age / aA.y;
  float fade = pow(clamp(1.0 - life, 0.0, 1.0), 1.4) * (1.0 + 2.5 * exp(-age * 9.0));
  if (aB.y > 0.0) fade *= step(0.45, fract(sin(floor(age * 26.0) * 91.3 + aB.x * 431.7) * 4375.85)) * 1.6;
  float dist = -mv.z;
  float fog = exp(-uFog * uFog * dist * dist);
  vC = aC.rgb * fade * (0.4 + 0.6 * fog);
  vK = 1.0;
  gl_PointSize = clamp(aC.a * uScale / dist, 1.5, 48.0);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
varying vec3 vC;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(min(vC * a * a * 5.0, vec3(16.0)), 1.0); // capped: an overflowing pixel would blacken the screen through the glow
}`;

/**
 * Fireworks over Marisol beach two nights a week (days 3, 6, 10, 13 … of the calendar), from nine
 * till eleven: rockets from a barge off the beach, bursts of colour with trails, light on the sea
 * and on everything round about, and the bangs arriving late from far away. `&fireworks` on a
 * test link puts a show on whenever it is dark.
 */
export class Fireworks {
  constructor(game) {
    const g = (this.g = game), scene = g.world.scene;
    this.r = rng(31);
    this.t = 0;
    this.next = 0;
    this.queue = []; // bursts waiting for their rocket to get there: { at, pos, kind, color }
    this.flares = [];
    this.forced = g.params?.has('fireworks');
    this.told = -1;
    this.lastSpark = -100;

    const geo = new THREE.BufferGeometry();
    this.attr = {
      position: new THREE.BufferAttribute(new Float32Array(POOL * 3), 3),
      aV: new THREE.BufferAttribute(new Float32Array(POOL * 3), 3),
      aA: new THREE.BufferAttribute(new Float32Array(POOL * 4).fill(-1000), 4),
      aC: new THREE.BufferAttribute(new Float32Array(POOL * 4), 4),
      aB: new THREE.BufferAttribute(new Float32Array(POOL * 2), 2),
    };
    for (const [k, a] of Object.entries(this.attr)) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); }
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(BARGE.x, 150, BARGE.z), 600);
    this.uniforms = { uT: { value: 0 }, uScale: { value: 800 }, uFog: { value: 0.0005 } };
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG,
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    this.points.renderOrder = 8;
    this.points.userData.noAO = true;
    this.points.visible = false;
    scene.add(this.points);
    this.ptr = 0;
    this.dirty = null;

    // the barge they go up from: a dark hull, racks of tubes and a riding light
    const parts = [
      new THREE.BoxGeometry(26, 1.6, 9).translate(0, 0.5, 0),
      new THREE.BoxGeometry(24, 0.3, 7.6).translate(0, 1.45, 0),
      ...[-8, -3, 2, 7].map((x) => new THREE.BoxGeometry(3.6, 1.1, 4.6).translate(x, 2.1, 0)),
      new THREE.BoxGeometry(2.4, 2.4, 2.4).translate(11, 2.6, 2),
    ];
    this.barge = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: 0x2b2f35, roughness: 0.8 }));
    this.barge.position.copy(BARGE);
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: hdr(0xff3524, 4) }));
    this.lamp.position.set(11, 4.2, 2);
    this.barge.add(this.lamp);
    scene.add(this.barge);

    // a line in the help sheet
    this.help = document.createElement('div');
    g.hud.root.querySelector('.help-grid')?.append(this.help);
    this.helpDay = -1;
  }

  /** The show is on right now. */
  get on() {
    const s = this.g.sky;
    if (this.forced) return s.night > 0.6;
    return showNight(s.day) && s.hours >= 21 && s.hours < 23;
  }

  // ---------------------------------------------------------------- sparks
  spark(p, v, life, drag, grav, c, size, flick = 0, delay = 0) {
    const i = this.ptr, A = this.attr;
    A.position.setXYZ(i, p.x, p.y, p.z);
    A.aV.setXYZ(i, v.x, v.y, v.z);
    A.aA.setXYZW(i, this.t + delay, life, drag, grav);
    A.aC.setXYZW(i, c[0], c[1], c[2], size);
    A.aB.setXY(i, Math.random(), flick);
    if (!this.dirty) this.dirty = [i, i];
    else if (i < this.dirty[0]) this.dirty = [0, POOL - 1]; // went round the end
    else this.dirty[1] = i;
    this.ptr = (i + 1) % POOL;
  }

  /** A star and the trail of fainter copies that follow it along the same path. */
  star(p, v, life, drag, grav, c, size, trail, gap, flick = 0) {
    this.spark(p, v, life, drag, grav, c, size, flick);
    for (let j = 1; j <= trail; j++) {
      const k = 1 - j / (trail + 1);
      this.spark(p, v, life - gap * j * 0.6, drag, grav, [c[0] * k, c[1] * k, c[2] * k], size * (0.55 + 0.35 * k), flick, gap * j);
    }
  }

  // ---------------------------------------------------------------- one rocket
  launch(kind) {
    const r = this.r, rise = r.range(1.6, 2.4), top = r.range(115, 200);
    const from = new THREE.Vector3(BARGE.x + r.range(-10, 10), BARGE.y + 2.5, BARGE.z + r.range(-3, 3));
    const to = new THREE.Vector3(BARGE.x + r.range(-90, 70), BARGE.y + top, BARGE.z + r.range(-150, 150));
    // aimed so that after `rise` seconds, falling as it goes, it is at the top
    const v = to.clone().sub(from).divideScalar(rise);
    v.y += 0.5 * 9.8 * 0.25 * rise;
    this.star(from, v, rise, 0, 0.25, GOLD.map((x) => x * 0.8), 1.5, 6, 0.035);
    const color = r.pick(COLORS);
    this.queue.push({ at: this.t + rise, pos: to, kind, color, second: r.pick(COLORS) });
    this.queue.sort((a, b) => a.at - b.at);
    this.bang(from, 0.25, 'thump');
  }

  burst(b) {
    const r = this.r, p = b.pos, c = b.color, v = new THREE.Vector3();
    const n = { peony: 70, ring: 44, willow: 56, crackle: 80, double: 76 }[b.kind];
    const tilt = new THREE.Euler(r.range(-1, 1), r() * 6.28, r.range(-1, 1));
    for (let i = 0; i < n; i++) {
      if (b.kind === 'ring') v.set(Math.cos((i / n) * 6.283), 0, Math.sin((i / n) * 6.283)).applyEuler(tilt);
      else {
        const y = 1 - (2 * (i + 0.5)) / n, k = Math.sqrt(1 - y * y), a = i * 2.39996;
        v.set(Math.cos(a) * k, y, Math.sin(a) * k);
      }
      if (b.kind === 'willow') { v.multiplyScalar(r.range(24, 29)); this.star(p, v, r.range(3.4, 4.4), 0.9, 1.1, GOLD, 2.1, 5, 0.09, 0.3); }
      else if (b.kind === 'crackle') { v.multiplyScalar(r.range(26, 34)); this.star(p, v, r.range(1.2, 1.8), 1.3, 0.4, [1, 1, 0.9], 1.5, 1, 0.05, 1); }
      else { v.multiplyScalar(r.range(40, 46) * (b.kind === 'ring' ? 1.1 : 1)); this.star(p, v, r.range(1.9, 2.5), 1.35, 0.35, b.kind === 'double' && i % 2 ? b.second : c, 2.3, 4, 0.05); }
    }
    // the flash: on the sea below, and a little on everything for a moment
    const col = b.kind === 'willow' || b.kind === 'crackle' ? [1, 0.85, 0.6] : c;
    this.flares.push({ pos: p.clone(), color: new THREE.Color(col[0], col[1], col[2]).multiplyScalar(4), sharp: 70, k: 1, life: 0 });
    this.bang(p, 1, b.kind === 'crackle' ? 'crackle' : 'boom');
  }

  // ---------------------------------------------------------------- sound
  /** A bang at p, heard once the sound has crossed the distance. */
  bang(p, size, kind) {
    const A = this.g.audio, ctx = A.ctx;
    if (!ctx) return;
    const d = p.distanceTo(this.g.camera.position), when = ctx.currentTime + d / 343, loud = size / (1 + d / 260);
    if (loud < 0.01) return;
    const len = kind === 'crackle' ? 1.2 : kind === 'thump' ? 0.25 : 1.4;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / ctx.sampleRate;
      if (kind === 'crackle') data[i] = Math.random() < 0.004 * Math.exp(-t * 2) ? (Math.random() - 0.5) * 3 : (Math.random() - 0.5) * 0.08 * Math.exp(-t * 5);
      else data[i] = (Math.random() * 2 - 1) * Math.exp(-t * (kind === 'thump' ? 22 : 4.2));
    }
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = buf;
    f.type = 'lowpass';
    f.frequency.value = kind === 'crackle' ? 5000 : kind === 'thump' ? 380 : Math.max(180, 900 - d * 0.5);
    gain.gain.value = Math.min(0.6, loud * (kind === 'thump' ? 0.5 : 0.9));
    src.connect(f).connect(gain).connect(A.sfx || A.master);
    src.start(when);
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const g = this.g, sky = g.sky, cam = g.camera.position;
    this.t += dt;
    this.uniforms.uT.value = this.t;
    this.uniforms.uScale.value = g.renderer.domElement.height / (2 * Math.tan((g.camera.fov * Math.PI) / 360));
    this.uniforms.uFog.value = g.world.scene.fog.density;
    this.lamp.visible = sky.night > 0.3;
    this.barge.position.y = BARGE.y + Math.sin(this.t * 0.8) * 0.12;
    this.tell();

    const far = cam.distanceTo(BARGE) > 4000;
    if (this.on && !far && this.t >= this.next) {
      const r = this.r, finale = !this.forced && sky.hours > 22.9;
      const kinds = ['peony', 'peony', 'ring', 'willow', 'crackle', 'double'];
      const salvo = finale ? r.int(4, 7) : r.chance(0.3) ? r.int(2, 4) : 1;
      for (let k = 0; k < salvo; k++) this.launch(r.pick(kinds));
      this.next = this.t + (finale ? r.range(0.25, 0.6) : r.range(0.5, 1.8));
    }
    while (this.queue.length && this.queue[0].at <= this.t) this.burst(this.queue.shift());

    // flashes fade quickly; the sea reflects each one and the night is lit a little by all of them
    sky.flare.setRGB(0, 0, 0);
    for (const f of this.flares) {
      f.life += dt;
      f.k = Math.exp(-f.life * 2.6);
      const near = 0.5 / (1 + (f.pos.distanceTo(cam) / 450) ** 2);
      sky.flare.r += f.color.r * f.k * near * 0.12;
      sky.flare.g += f.color.g * f.k * near * 0.12;
      sky.flare.b += f.color.b * f.k * near * 0.12;
    }
    this.flares = this.flares.filter((f) => f.k > 0.02);
    sea.flares = this.flares;

    if (this.dirty) {
      const [a, b] = this.dirty;
      for (const at of Object.values(this.attr)) {
        at.clearUpdateRanges();
        at.addUpdateRange(a * at.itemSize, (b - a + 1) * at.itemSize);
        at.needsUpdate = true;
      }
      this.dirty = null;
    }
    this.points.visible = this.queue.length > 0 || this.on || this.t - this.lastSpark < 6;
    if (this.on) this.lastSpark = this.t;
  }

  /** Say so on the evening of a show, and keep the help sheet's line up to date. */
  tell() {
    const g = this.g, s = g.sky;
    if (g.state === 'play' && showNight(s.day) && s.hours >= 20.5 && s.hours < 21 && this.told !== s.day) {
      this.told = s.day;
      g.hud.toast('Fireworks over Marisol beach tonight, from nine till eleven. The beach and the causeway are the best places to watch.');
    }
    const key = s.day + (s.hours >= 23 ? 'late' : '');
    if (this.helpDay !== key) {
      this.helpDay = key;
      let d = s.day;
      while (!(showNight(d) && (d > s.day || s.hours < 23))) d++;
      this.help.innerHTML = `<h5>Fireworks</h5><ul><li>Over Marisol beach two nights a week, 21:00 to 23:00. ${d === s.day ? 'Tonight.' : `Next on day ${d}.`}</li></ul>`;
    }
  }
}
