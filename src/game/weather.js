import * as THREE from 'three';
import { clamp, rng } from '../core/util.js';
import './life-ui.css';

// what each kind of weather settles to: cloud cover, rain, fog and storm, 0..1 each
const KINDS = {
  clear: { name: 'Clear', cover: 0, rain: 0, fog: 0, storm: 0 },
  overcast: { name: 'Overcast', cover: 0.85, rain: 0, fog: 0.04, storm: 0 },
  rain: { name: 'Rain', cover: 1, rain: 0.7, fog: 0.1, storm: 0 },
  storm: { name: 'Storm', cover: 1, rain: 1, fog: 0.16, storm: 1 },
  fog: { name: 'Fog', cover: 0.5, rain: 0, fog: 1, storm: 0 },
};
// what tends to follow what; clear skies are the island's habit
const NEXT = {
  clear: ['clear', 'clear', 'clear', 'overcast', 'overcast'],
  overcast: ['clear', 'clear', 'rain', 'rain', 'overcast'],
  rain: ['overcast', 'overcast', 'storm', 'clear', 'rain'],
  storm: ['rain', 'rain', 'overcast'],
  fog: ['clear', 'clear', 'overcast'],
};
const DROPS = 1100, BOX = 34, TALL = 20, FALL = 24;
// the surfaces that darken and shine when wet: [name in the material table, dry roughness, wet roughness]
const WETTABLE = [['solid', 0.9, 0.62], ['decal', 0.92, 0.4], ['mark', 0.8, 0.46]];

/**
 * Weather that comes and goes over the days: clear, overcast, rain, storm and fog. It tells the sky
 * how grey to be, draws the rain near the camera, flashes and thunders, wets the ground, and
 * publishes itself as `world.weather = { rain, wet, fog, storm }` for anything that cares.
 */
export class Weather {
  constructor(game) {
    const g = (this.g = game);
    this.r = rng(8128);
    this.kind = 'clear';
    this.until = 0; // game hours (counted from day 1, hour 0) at which the weather next changes
    this.forced = KINDS[g.params?.get('weather')] ? g.params.get('weather') : null;
    this.now = g.world.weather = { rain: 0, wet: 0, fog: 0, storm: 0, cover: 0 };
    this.flash = 0;
    this.strike = this.r.range(4, 9);
    this.rumble = null; // { t, level }: thunder on its way
    this.sheltered = 0;
    this.shelterClock = 0;
    this.wetShown = -1;
    if (this.forced) {
      this.kind = this.forced;
      Object.assign(this.now, KINDS[this.kind], { wet: KINDS[this.kind].rain });
      delete this.now.name;
    }
    // rain: short streaks in a box that travels with the camera
    const pos = new Float32Array(DROPS * 6);
    this.drops = new Float32Array(DROPS * 3);
    for (let i = 0; i < DROPS; i++) this.drops.set([this.r() * BOX, this.r() * TALL, this.r() * BOX], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.streaks = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xc8d4e6, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.streaks.frustumCulled = false;
    this.streaks.visible = false;
    this.streaks.renderOrder = 7;
    g.world.scene.add(this.streaks);
    // a word beside the day and the district saying what the sky is doing
    const place = g.hud.root.querySelector('.place');
    this.chip = document.createElement('span');
    this.chip.className = 'wx';
    place?.append(this.chip);
    this.shown = '';
    g.saves.push({
      key: 'weather',
      get: () => ({ kind: this.kind, until: this.until, wet: this.now.wet }),
      set: (d) => {
        if (this.forced || !KINDS[d.kind]) return;
        this.kind = d.kind;
        this.until = d.until;
        Object.assign(this.now, KINDS[this.kind], { wet: d.wet || 0 });
        delete this.now.name;
      },
    });
  }

  /** Change to a kind of weather now; it eases in over a minute or so. */
  set(kind, hours = 4) {
    if (!KINDS[kind]) return;
    this.kind = kind;
    this.until = this.clock() + hours;
  }

  clock() {
    return this.g.sky.day * 24 + this.g.sky.hours;
  }

  update(dt) {
    const g = this.g, sky = g.sky, N = this.now, cam = g.camera.position;
    // the forecast
    if (!this.forced) {
      const now = this.clock();
      if (!this.until) this.until = now + this.r.range(5, 10);
      if (now >= this.until) {
        const dawn = sky.hours > 3 && sky.hours < 7;
        this.kind = dawn && this.kind === 'clear' && this.r.chance(0.35) ? 'fog' : this.r.pick(NEXT[this.kind]);
        this.until = now + (this.kind === 'clear' ? this.r.range(6, 14) : this.kind === 'storm' ? this.r.range(1, 2.5) : this.r.range(2, 5));
      }
    }
    // ease toward it: cloud gathers before rain falls, and the ground dries long after it stops
    const T = KINDS[this.kind], k = (rate) => 1 - Math.exp(-rate * dt);
    N.cover += (T.cover - N.cover) * k(0.05);
    N.rain += ((N.cover > 0.75 ? T.rain : 0) - N.rain) * k(0.045);
    N.fog += (T.fog - N.fog) * k(0.03);
    N.storm += ((N.rain > 0.6 ? T.storm : 0) - N.storm) * k(0.05);
    N.wet += N.rain > N.wet ? (N.rain - N.wet) * k(0.06) : -N.wet * k(0.012);
    for (const key of ['cover', 'rain', 'fog', 'storm', 'wet']) N[key] = clamp(N[key], 0, 1);

    // lightning: a double flash, then thunder after the time sound takes to arrive
    if (N.storm > 0.5 && (this.strike -= dt) <= 0) {
      this.strike = this.r.range(5, 15);
      this.flash = 1;
      this.again = 0.13;
      const far = this.r.range(0.2, 1);
      this.rumble = { t: 0.3 + far * 3, level: 1.1 - far * 0.6 };
    }
    if (this.again > 0 && (this.again -= dt) <= 0) this.flash = Math.max(this.flash, 0.75);
    this.flash *= Math.exp(-9 * dt);
    if (this.rumble && (this.rumble.t -= dt) <= 0) {
      g.audio.thunder?.(this.rumble.level * (1 - this.sheltered * 0.5));
      this.rumble = null;
    }
    Object.assign(sky.wx, { cover: N.cover, rain: N.rain, fog: N.fog, flash: this.flash > 0.02 ? this.flash : 0 });

    // under a roof the rain stops being drawn and is heard through the ceiling
    if ((this.shelterClock -= dt) <= 0) {
      this.shelterClock = 0.25;
      this.roofed = g.world.physics.raycast(cam.x, cam.y, cam.z, 0, 1, 0, 16, true) < 16;
    }
    this.sheltered += ((this.roofed ? 1 : 0) - this.sheltered) * k(4);
    g.audio.weather?.(N.rain * (1 - this.sheltered * 0.65));
    this.fall(dt, cam, N.rain * (1 - this.sheltered));
    this.soak(N.wet);
    const name = KINDS[this.kind].name, text = N.rain > 0.3 && this.kind !== 'storm' ? 'Rain' : N.cover < 0.2 && N.fog < 0.2 ? '' : name;
    if (text !== this.shown) {
      this.shown = text;
      this.chip.textContent = text ? ' · ' + text : '';
    }
  }

  /** Move the streaks: each falls, slants a little with the wind, and comes round again at the top. */
  fall(dt, cam, amount) {
    const S = this.streaks;
    S.visible = amount > 0.03;
    if (!S.visible) return;
    const n = Math.round(DROPS * clamp(amount * 1.15, 0, 1)), d = this.drops, p = S.geometry.attributes.position.array;
    const ox = cam.x - BOX / 2, oy = cam.y - TALL * 0.4, oz = cam.z - BOX / 2, wind = 3.2, len = 0.05;
    for (let i = 0; i < n; i++) {
      const j = i * 3;
      d[j + 1] -= FALL * dt;
      d[j] += wind * dt;
      if (d[j + 1] < 0) d[j + 1] += TALL;
      // the box wraps round the camera, so the same drops serve wherever you go
      const x = ox + ((((d[j] - ox) % BOX) + BOX) % BOX), y = oy + d[j + 1], z = oz + ((((d[j + 2] - oz) % BOX) + BOX) % BOX);
      p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z;
      p[i * 6 + 3] = x - wind * len; p[i * 6 + 4] = y + FALL * len; p[i * 6 + 5] = z;
    }
    S.geometry.setDrawRange(0, n * 2);
    S.geometry.attributes.position.needsUpdate = true;
    S.material.opacity = 0.2 + 0.2 * amount;
  }

  /** Wet ground is darker and throws the sky back. */
  soak(wet) {
    if (Math.abs(wet - this.wetShown) < 0.01) return;
    this.wetShown = wet;
    const M = this.g.world.materials;
    for (const [name, dry, soaked] of WETTABLE) {
      const m = M[name]?.material;
      if (!m) continue;
      m.roughness = dry + (soaked - dry) * wet;
      m.color.setScalar(1 - 0.24 * wet);
    }
  }
}
