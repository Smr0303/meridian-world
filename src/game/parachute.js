import * as THREE from 'three';
import './airwater.css';
import { clamp, damp, dampAngle, hdr, lerp, smoothstep } from '../core/util.js';
import { SEA, AIRPORT2 } from '../world/layout.js';
import { freeSpot, lightColumn } from './storykit.js';

const _v = new THREE.Vector3();
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;
const RING = 11; // radius of a sky ring, metres
const NEXT = hdr(0xffd36a, 2.2), LATER = hdr(0x7fd6ff, 1.1);

// what the keys do while you are up there, in the list at the bottom left
const LISTS = {
  fall: [['Space', 'Open your parachute'], ['W', 'Dive: faster, and forward'], ['S', 'Spread out: slower'], ['A D', 'Slide sideways'], ['Mouse', 'Turn']],
  canopy: [['A D', 'Turn'], ['W', 'Faster, sinking faster'], ['S', 'Brake: flare just before the ground'], ['Mouse', 'Look around']],
  'plane-air': [['W S', 'Throttle'], ['A D', 'Bank'], ['↓', 'Climb'], ['↑', 'Dive'], ['E', 'Jump out with a parachute']],
  'heli-air': [['W S', 'Forward, back'], ['A D', 'Turn'], ['Space', 'Climb'], ['Shift', 'Descend'], ['← →', 'Slide sideways'], ['E', 'Jump out with a parachute']],
};

/** A ram-air canopy of nine cells in an arc, with its lines running down to the risers at your shoulders. Origin at your feet. */
function buildCanopy() {
  const g = new THREE.Group(), wing = new THREE.Group();
  g.rotation.order = 'YXZ'; // so that once it is let go it can fall over forward, whichever way it faced
  const cells = 9, span = 8.4, chord = 2.9, R = 7.4, up = 6.6, half = span / R / 2;
  const mats = [0xe2632a, 0xf4f1ea, 0x2a8fb8].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.72, side: THREE.DoubleSide }));
  const ends = [];
  for (let i = 0; i < cells; i++) {
    const a = -half + (i + 0.5) * ((2 * half) / cells);
    const geo = new THREE.BoxGeometry((span / cells) * 1.04, 0.46, chord, 1, 1, 4);
    // thick at the leading edge, thin at the tail, like a wing
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const z = pos.getZ(k), f = smoothstep(-chord / 2, chord * 0.3, z);
      pos.setY(k, pos.getY(k) * lerp(0.18, 1, f) + (1 - f) * 0.08);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mats[i === 4 ? 2 : i % 2]);
    m.position.set(Math.sin(a) * R, up + Math.cos(a) * R - R, 0);
    m.rotation.z = -a;
    m.castShadow = true;
    m.userData.noAO = true;
    wing.add(m);
    ends.push([m.position.x, m.position.y - 0.2]);
  }
  g.add(wing);
  const pts = [];
  for (const [x, y] of ends) {
    for (const z of [chord * 0.36, -chord * 0.05, -chord * 0.4]) pts.push(x, y, z, x < 0 ? -0.24 : 0.24, 1.48, 0.04);
  }
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color: 0xd9d4ca, transparent: true, opacity: 0.55 }));
  lines.userData.noAO = true;
  g.add(lines);
  g.visible = false;
  return g;
}

/**
 * Parachutes. In a plane or helicopter in flight, E jumps you out (see `bail`); Space opens the
 * canopy; the landing is judged here: a canopy brings you down on your feet, a flare softens it,
 * no canopy at all is a fall like any other. An altimeter shows while you are up, and warns as the
 * ground comes. Also the Sky Rings challenge: a jump over Marisol Field through six rings onto a
 * target on the runway, run by the jobs runner.
 */
export class Parachute {
  constructor(game) {
    const g = (this.g = game), w = g.world, hud = g.hud;
    game.parachute = this;
    this.canopy = buildCanopy();
    w.scene.add(this.canopy);
    this.fold = 0; // seconds since the canopy was let go
    this.left = null; // the aircraft you jumped from, until it has come to grief
    this.fire = null; // { pos, t } a wreck still burning
    this.zoom = null; // the camera's zoom before you jumped, to go back to
    this.beep = 0;
    this.taught = false;
    this.best = {}; // best times, by challenge
    // the altimeter
    this.el = document.createElement('div');
    this.el.className = 'aw-alt';
    this.el.innerHTML = '<small>Altitude</small><b>0</b><em></em>';
    hud.root.append(this.el);
    this.altEl = this.el.querySelector('b');
    this.altNote = this.el.querySelector('em');
    this.shown = '';
    // the key list at the bottom left gets its own lines up here
    const keys = hud.keys.bind(hud);
    hud.keys = (mode) => {
      const m = this.keyMode(mode);
      if (!m) return keys(mode);
      if (hud.cache.keys === m) return;
      hud.cache.keys = m;
      hud.el.keys.innerHTML = LISTS[m].map(([k, label]) => `<li><kbd>${k}</kbd>${label}</li>`).join('');
    };
    const help = document.createElement('div');
    help.innerHTML = '<h5>Parachutes</h5><ul><li><kbd>E</kbd> In a plane or helicopter in flight: jump out</li><li><kbd>Space</kbd> Open your parachute</li><li>Falling: <kbd>W</kbd> dive, <kbd>S</kbd> slow down, <kbd>A D</kbd> slide</li><li>Under the canopy: <kbd>A D</kbd> turn, <kbd>S</kbd> flare to land soft</li><li>Sky Rings: the sky-blue light at Marisol Field</li></ul>';
    hud.root.querySelector('.help-grid')?.append(help);
    g.saves.push({ key: 'chute', get: () => ({ best: this.best, taught: this.taught }), set: (d) => { this.best = d.best || {}; this.taught = !!d.taught; } });
    this.rings = this.skyRings();
  }

  /** Which of our own key lists applies, if any. */
  keyMode(mode) {
    const g = this.g, p = g.player, v = g.vehicle;
    if (p.mode === 'sky') return p.chute ? 'canopy' : 'fall';
    if (mode === 'plane' && v && v.airborne && v.altitude > 40) return 'plane-air';
    if (mode === 'heli' && v && !v.landed && v.altitude > 15) return 'heli-air';
    return null;
  }

  /** Height over whatever is under you: ground, roof or sea. */
  agl() {
    const p = this.g.player.pos;
    return p.y - Math.max(this.g.world.physics.groundAt(p.x, p.z, p.y + 0.2, 0.3), SEA);
  }

  /** Out of the plane or helicopter `v`, which carries on without you. */
  bail(v) {
    const g = this.g, p = v.pos, yaw = v.yaw, plane = !!g.planes?.includes(v);
    let vx, vy, vz;
    if (plane) {
      const cp = Math.cos(v.pitch);
      vx = Math.sin(yaw) * cp * v.v;
      vz = Math.cos(yaw) * cp * v.v;
      vy = v.sink;
    } else {
      const s = Math.sin(yaw), c = Math.cos(yaw);
      vx = s * v.vf + c * v.vl;
      vz = c * v.vf - s * v.vl;
      vy = v.vy;
    }
    // out of the door on the left, a little below the cabin
    const lx = Math.cos(yaw), lz = -Math.sin(yaw), side = plane ? 3 : 1.8;
    g.leave(p.x + lx * side, p.z + lz * side, yaw, p.y - (plane ? 1.2 : 1.7));
    g.player.skydive(_v.set(vx * 0.85, Math.min(vy, 0) - 1, vz * 0.85));
    this.left = v;
    this.jumped();
  }

  /** A fall from the sky has begun: set the camera back for it and say how it works, once. */
  jumped() {
    const g = this.g, rig = g.rig;
    if (this.zoom === null) this.zoom = rig.zoom;
    rig.zoom = 2;
    rig.pitch = 0.5;
    this.beep = 0;
    g.combat.draw(false);
    g.audio.whoosh();
    if (!this.taught) {
      this.taught = true;
      g.hud.toast('Free fall. Space opens your parachute. W dives, S slows you, A D slide.');
    }
  }

  /** Back on the ground (or in the sea): what the landing costs. */
  land(td) {
    const g = this.g, p = g.player, fx = g.fx, x = p.pos.x, z = p.pos.z;
    const course = this.course;
    if (td.wet) {
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * 6.283, s = 1 + Math.random() * (td.chute ? 1.5 : 4);
        fx.emit({ x, y: SEA + 0.1, z, vx: Math.cos(a) * s, vy: 3 + Math.random() * (td.chute ? 3 : 8), vz: Math.sin(a) * s, life: 0.8 + Math.random() * 0.6, size: 0.5, grow: 1.6, r: 0.92, g: 0.96, b: 1, a: 0.6, drag: 1.2, lift: -9 });
      }
      g.audio.thud(0.5);
      if (!td.chute && td.v > 30) g.combat.hurtPlayer(20, x, z);
      if (course) course.why = 'You came down in the sea, not on the target.';
      return;
    }
    let hurt = 0;
    if (td.chute) {
      // a canopy lands you on your feet unless you came in fast: W all the way down, or no flare into a wind of your own making
      if (td.v > 7.6 || td.h > 13.5) hurt = (td.v - 7.6) * 6 + Math.max(0, td.h - 13.5) * 3;
      else g.hud.toast(td.v < 4.5 ? 'A soft landing. Nicely flared.' : 'Down on your feet.');
    } else if (td.v > 14) hurt = (td.v - 12) * 7; // no canopy: a fall like any other
    if (hurt > 0) {
      g.combat.hurtPlayer(hurt, x - p.vel.x, z - p.vel.z);
      g.rig.shake = Math.max(g.rig.shake, clamp(hurt / 60, 0.2, 0.7));
      g.audio.thud(clamp(hurt / 40, 0.4, 1));
      fx.dust(x, p.pos.y + 0.1, z, 0, 1, 0, 1.2);
      if (!g.combat.dead) {
        const fx0 = Math.sin(p.yaw), fz0 = Math.cos(p.yaw);
        p.pos.y += 0.3;
        p.tumble(_v.set(fx0 * (2 + td.h * 0.5), 2, fz0 * (2 + td.h * 0.5)), new THREE.Vector3(fx0, 0.3, fz0).multiplyScalar(2), new THREE.Vector3(x, p.pos.y + 1.2, z), 1.4);
      }
    }
    if (course && !g.combat.dead) {
      const d = Math.hypot(x - this.target.x, z - this.target.z);
      course.took = g.time - (course.t0 ?? g.time);
      if (d <= 25) course.landed = d;
      else course.why = `You came down ${Math.round(d)} m off the target.`;
    }
  }

  update(dt, t, input) {
    const g = this.g, p = g.player, sky = p.mode === 'sky';
    if (sky) {
      if (g.combat.armed) g.combat.draw(false);
      if (!p.chute && input && input.hit('Space') && p.openChute()) {
        g.audio.whoosh();
        g.audio.thud(0.45);
        g.rig.shake = Math.max(g.rig.shake, 0.25);
        g.rig.pitch = 0.22;
      }
      const h = this.agl();
      if (!p.chute) g.hud.prompt(h < 150 ? 'Open your parachute now' : 'Open your parachute', 'Space');
      else g.hud.prompt(null);
      // under the canopy the view swings round behind you, unless you have just looked about
      if (p.chute && input && input.now - input.lastLook > 1.2) g.rig.yaw = dampAngle(g.rig.yaw, p.yaw, 1.6, dt);
      if (!p.chute && h < 150 && dt > 0 && (this.beep -= dt) <= 0 && g.audio.ctx) { // (no beeping while photo mode holds the world still)
        this.beep = h < 70 ? 0.18 : 0.42;
        g.audio.tone(h < 70 ? 1980 : 1480, 0.05, 0.1, g.audio.ctx.currentTime);
      }
      this.meter(h, p);
    } else if (this.shown) {
      this.shown = '';
      this.el.className = 'aw-alt';
    }
    if (p.touchdown) {
      const td = p.touchdown;
      p.touchdown = null;
      this.land(td);
    }
    // back to the zoom you had, gently
    if (!sky && this.zoom !== null) {
      g.rig.zoom = damp(g.rig.zoom, this.zoom, 2.5, dt);
      if (Math.abs(g.rig.zoom - this.zoom) < 0.02) { g.rig.zoom = this.zoom; this.zoom = null; }
    } else if (sky && p.chute && this.zoom !== null) g.rig.zoom = damp(g.rig.zoom, 2.4, 2, dt);
    this.drawCanopy(dt, sky);
    this.watch(dt);
    this.ringsFrame(t);
  }

  /** The altimeter: the height, and what to do about it. */
  meter(h, p) {
    const state = p.chute ? 'open' : h < 90 ? 'now' : h < 250 ? 'low' : 'high';
    const text = `${Math.max(0, Math.round(h))} m`;
    if (this.altEl.textContent !== text) this.altEl.textContent = text;
    if (this.shown !== state) {
      this.shown = state;
      this.el.className = 'aw-alt on ' + state;
      this.altNote.textContent = { high: 'Space: open your parachute', low: 'Open your parachute soon: Space', now: 'Pull now: Space', open: 'Canopy open · S to flare as you land' }[state];
    }
  }

  /** The canopy grows out of the pack when it opens and folds away once you are down. */
  drawCanopy(dt, sky) {
    const c = this.canopy, p = this.g.player;
    if (sky && p.chute) {
      if (c.parent !== p.root) {
        p.root.add(c);
        c.position.set(0, 0, 0);
        c.rotation.set(0, 0, 0);
        c.visible = true;
      }
      const k = p.chute, flap = Math.sin(this.g.time * 7) * 0.012 * smoothstep(1, 2, k);
      c.scale.set(lerp(0.1, 1, smoothstep(0.25, 1.15, k)), lerp(0.06, 1, smoothstep(0, 0.8, k)) + flap, lerp(0.2, 1, smoothstep(0.05, 0.95, k)));
      this.fold = 0;
    } else if (c.visible) {
      if (c.parent !== this.g.world.scene) this.g.world.scene.attach(c);
      this.fold += dt;
      const k = Math.min(1, this.fold / 1.8);
      c.scale.y = Math.max(0.04, c.scale.y - dt * 0.7);
      c.rotation.x = damp(c.rotation.x, 1.35, 1.6, dt); // the wing settles over forward
      c.position.y = Math.max(c.position.y - dt * 0.6 * k, this.g.world.physics.h(c.position.x, c.position.z) - 1);
      if (this.fold > 5) c.visible = false;
    }
  }

  /** The aircraft you left flies on until it hits something; a plane that does is set burning. */
  watch(dt) {
    const g = this.g, v = this.left;
    if (v && g.vehicle === v) this.left = null;
    else if (v && g.planes?.includes(v)) {
      if (v.event === 'crashed' || v.event === 'ditched') {
        this.left = null;
        const p = v.pos;
        g.fx.blast(p.x, p.y + 1, p.z, 1.4);
        g.audio.boom(clamp(1.15 - p.distanceTo(g.camera.position) / 400, 0.15, 1));
        if (v.event === 'crashed') this.fire = { pos: p.clone(), t: 14 };
      } else if (!v.airborne) this.left = null;
    } else if (v && (v.down > 0 || v.landed)) this.left = null; // a helicopter sees to its own end
    if (this.fire && (this.fire.t -= dt) > 0) g.fx.fire(this.fire.pos.x, this.fire.pos.y + 0.8, this.fire.pos.z, 1.6);
    else this.fire = null;
  }

  // ---------------------------------------------------------------- Sky Rings
  /** Six rings stacked over Marisol Field, a target on its runway, and the job that strings them together. */
  skyRings() {
    const g = this.g, w = g.world, P = w.places, ph = w.physics, A = AIRPORT2;
    const tx = -1080, tz = A.runway.z, ty = ph.groundAt(tx, tz, 5);
    this.target = new THREE.Vector3(tx, ty, tz);
    // the target, painted on the runway
    const paint = new THREE.Group();
    [[25, 0xf4f1ea], [19, 0xe2632a], [13, 0xf4f1ea], [7, 0xe2632a], [2.5, 0xf4f1ea]].forEach(([r, color], i) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 - i, polygonOffsetUnits: -2 - i }));
      m.position.y = 0.03 + i * 0.004;
      m.receiveShadow = true;
      paint.add(m);
    });
    paint.position.copy(this.target);
    w.scene.add(paint);
    // rings, falling away west toward the target: [east of it, height over it, north or south]
    const geo = new THREE.TorusGeometry(RING, 0.55, 8, 48).rotateX(Math.PI / 2);
    const rings = [[250, 820, 30], [215, 700, 5], [178, 580, -20], [138, 460, 0], [98, 350, 20], [58, 250, 0]].map(([dx, dy, dz]) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: hdr(0x7fd6ff, 1.6), transparent: true, opacity: 0.85, fog: false }));
      m.position.set(tx + dx, ty + dy, tz + dz);
      m.visible = false;
      m.userData.noAO = true;
      w.scene.add(m);
      return m;
    });
    this.drop = new THREE.Vector3(tx + 272, ty + 900, tz + 42);
    const start = freeSpot(w, P.field2Apron.x - 24, P.field2Apron.z);
    this.ringStart = start;
    this.beam = lightColumn(w.scene, 0x7fd6ff);
    this.beam.position.copy(start);
    this.mark = { kind: 'dot', color: '#7fd6ff', pos: start };
    g.marks.push(this.mark);
    (w.pins ||= []).push(['Sky Rings', start.x, start.z]);
    const idle = () => !g.jobs.active && !g.jobs.cab && !g.heat.level;
    const j = (this.ringJob = {
      id: 'skyrings', name: 'Sky Rings', title: 'Sky Rings', pay: 1200, par: 42, at: start,
      brief: 'A jump from 900 m over Marisol Field. Fall through six rings, open your parachute, and land on the target painted on the runway.',
      fails: 'you fall past a ring without going through it, or come down off the target',
      begin: (j) => this.ringsBegin(j),
      end: () => { this.course = null; for (const r of rings) r.visible = false; },
      lost: (j) => j.why,
      tick: (j) => this.ringsTick(j),
      note: (j) => this.ringsNote(j),
      after: (j) => this.ringsAfter(j),
      steps: [
        ...rings.map((r, i) => ({
          text: i === 0 ? 'Fall through ring 1 of 6, below you. W dives, S slows you, A D slide, the mouse turns you' : `Fall through ring ${i + 1} of 6`,
          at: () => r.position, high: true, timed: i === 0 ? 150 : 0, until: (j) => j.passed > i,
        })),
        { text: 'Open your parachute: press Space', at: () => this.target, skip: () => g.player.chute > 0, until: () => g.player.chute > 0 },
        { text: 'Land on the target painted on the runway. A D steer, S brakes just before the ground', at: () => this.target, until: (j) => j.landed !== null },
      ],
    });
    this.course = null;
    w.spots.push({
      pos: start, r: 2.6, first: true, when: idle,
      label: () => `Start: Sky Rings · pays ${money(j.pay)}${this.best.skyrings ? ' · best ' + clock(this.best.skyrings) : ''}`,
      act: () => g.jobs.start(j),
    });
    (g.offers ||= []).push(() => (g.jobs.done.skyrings || !idle() ? null : {
      title: 'Skydive', text: 'Go to the sky-blue light on the apron at Marisol Field and press E: a jump from 900 m through six rings',
      target: start, name: 'Sky Rings', more: 'From any plane or helicopter in flight, E jumps you out.',
    }));
    this.idle = idle;
    return rings;
  }

  ringsBegin(j) {
    const g = this.g;
    j.passed = 0;
    j.why = null;
    j.landed = null;
    j.t0 = null;
    j.last = this.drop.y;
    this.course = j;
    this.rings.forEach((r) => (r.visible = true));
    g.life.scene('Sky Rings', '900 m over Marisol Field', 0, () => {
      if (g.vehicle) g.eject();
      const yaw = -Math.PI / 2; // facing west, down the line of rings
      g.player.teleport(this.drop.x, this.drop.z, yaw, this.drop.y);
      g.player.skydive(_v.set(-7, 0, -2));
      this.jumped();
      g.rig.snap(g.focus());
      g.rig.pitch = 0.62;
      j.last = g.player.pos.y;
    }).then(() => { j.t0 = g.time; });
  }

  /** Each frame of the jump: has the next ring been passed, or fallen past? */
  ringsTick(j) {
    const g = this.g, p = g.player.pos, r = this.rings[j.passed];
    if (j.t0 === null) return;
    if (r && p.y < r.position.y && j.last >= r.position.y) {
      // where the fall crossed the ring's height
      if (Math.hypot(p.x - r.position.x, p.z - r.position.z) <= RING) {
        j.passed++;
        r.visible = false;
        g.audio.chime();
      } else j.why = `You fell past ring ${j.passed + 1} without going through it.`;
    }
    j.last = p.y;
  }

  ringsFrame(t) {
    const j = this.course, on = this.idle();
    this.mark.pos = on ? this.ringStart : null;
    this.beam.visible = on;
    if (on) this.beam.material.opacity = 0.18 + Math.sin(t * 2.2) * 0.05;
    if (!j) return;
    this.rings.forEach((r, i) => {
      if (!r.visible) return;
      const next = i === j.passed;
      r.material.color.copy(next ? NEXT : LATER);
      r.material.opacity = next ? 0.9 + Math.sin(t * 6) * 0.1 : 0.35;
    });
  }

  /** What the finish banner says: the time, against the best and the par. */
  ringsNote(j) {
    const took = j.took, best = this.best.skyrings;
    return `${clock(took)}${!best || took < best ? ' · a new best' : ' · best ' + clock(best)}${took <= j.par ? ' · under par, + $800' : ' · par ' + clock(j.par)} · ${Math.round(j.landed)} m from the centre`;
  }

  ringsAfter(j) {
    if (!this.best.skyrings || j.took < this.best.skyrings) this.best.skyrings = j.took;
    if (j.took <= j.par) this.g.life.money += 800;
  }
}
