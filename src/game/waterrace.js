import * as THREE from 'three';
import './airwater.css';
import { hdr } from '../core/util.js';
import { SEA, PIER, CITY2 } from '../world/layout.js';
import { SPECS } from '../entities/jetski.js';
import { lightColumn } from './storykit.js';
import { clock } from './parachute.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const V = (x, z) => new THREE.Vector3(x, SEA, z);
const NEXT = hdr(0xffd36a, 2.4), LATER = hdr(0x7fd6ff, 1.2);

// The two courses, as gates in order: the first is the start line (the clock starts there), the last the finish.
const COURSES = [
  {
    id: 'harbordash', name: 'Harbor Dash', ride: 'jetski', pay: 900, par: 48, width: 18, color: 0xf2c230,
    where: 'off the end of the harbour pier',
    brief: 'A jet ski course off the harbour pier: west along the beach, out to sea, round the lighthouse point and back. Eleven gates.',
    gates: [[-20, 492], [-110, 480], [-200, 502], [-262, 562], [-180, 612], [-60, 582], [60, 622], [182, 592], [250, 548], [140, 522], [62, 500]],
  },
  {
    id: 'marinarun', name: 'Marina Run', ride: 'boat', pay: 1100, par: 68, width: 24, color: 0xe2632a,
    where: 'at the end of the middle dock in Marisol marina',
    brief: 'A speedboat course out of Marisol marina: east along the coast, a long loop to the west, and home. Twelve gates.',
    gates: [[-1070, 450], [-1040, 540], [-958, 622], [-850, 602], [-780, 520], [-860, 452], [-962, 472], [-1120, 562], [-1250, 642], [-1380, 562], [-1300, 462], [-1150, 432]],
  },
];


/**
 * Jet skis about the beaches and the marina, and two timed water courses: Harbor Dash for jet skis
 * off the harbour pier and Marina Run for speedboats out of Marisol marina. A course is started on
 * foot at its light (E), or from the right craft at its start gate (T). Gates are buoys with a bar
 * of light between them; the next one burns gold. Best times are kept with the saved game.
 */
export class WaterRace {
  constructor(game) {
    const g = (this.g = game), w = g.world, P = w.places;
    this.best = {};
    this.active = null; // the course being run
    // jet skis: beside the pier, off Harbor Beach, off Marisol Beach, at the marina
    const skis = [
      [PIER.x - 8, PIER.z1 - 30, 0, 1, 0xf2c230, 0x15171b], [PIER.x + 9, PIER.z1 - 30, 0, 1, 0x2a8fb8, 0xf4f1ea],
      [70, 440, 0, 1, 0xb3261e, 0xf4f1ea], [96, 442, 0, 1, 0x6fd08a, 0x15171b],
      [CITY2.x0 - 64, -40, -1, 0, 0xe2632a, 0xf4f1ea], [CITY2.x0 - 64, 150, -1, 0, 0xd98a9a, 0x15171b],
      [P.marinaBerths[0].x - 22, P.marinaBerths[0].z, -1, 0, 0xf2c230, 0x2a8fb8], [P.marinaBerths[0].x + 22, P.marinaBerths[0].z, 1, 0, 0xf4f1ea, 0xb3261e],
    ];
    this.skis = [];
    for (const [x, z, dx, dz, color, trim] of skis) {
      const at = this.afloat(x, z, dx, dz);
      if (at) this.skis.push(g.fleet.addBoat(at.x, at.z, dz < 0 || dx ? Math.atan2(dx, dz) : 0, { style: 'jetski', color, trim }));
    }
    // the courses
    // a gate is a spar buoy each side, orange below and white above, with a bar of light between their tops
    const sock = new THREE.CylinderGeometry(0.42, 0.5, 1.1, 12).translate(0, 0.25, 0);
    const spar = new THREE.CylinderGeometry(0.16, 0.22, 1.9, 8).translate(0, 1.7, 0);
    const paint = new THREE.MeshStandardMaterial({ color: 0xe2632a, roughness: 0.55 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.6 });
    this.courses = COURSES.map((C) => {
      const pts = C.gates.map(([x, z]) => V(x, z));
      const gates = pts.map((c, i) => {
        // square to the line from the gate before to the gate after
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1, sx = -dz / len, sz = dx / len;
        const grp = new THREE.Group();
        for (const s of [-1, 1]) {
          const m1 = new THREE.Mesh(sock, paint), m2 = new THREE.Mesh(spar, white);
          m1.position.set(sx * s * C.width / 2, 0, sz * s * C.width / 2);
          m2.position.copy(m1.position);
          m1.castShadow = m2.castShadow = true;
          grp.add(m1, m2);
        }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(C.width, 0.16, 0.16), new THREE.MeshBasicMaterial({ color: LATER, transparent: true, opacity: 0.8, fog: false }));
        bar.position.y = 2.75;
        bar.rotation.y = Math.atan2(-sz, sx);
        bar.userData.noAO = true;
        grp.add(bar);
        grp.position.copy(c);
        grp.visible = i === 0;
        w.scene.add(grp);
        return { c, grp, bar, ph: Math.random() * 6 };
      });
      const start = C.ride === 'jetski' ? P.pierEnd.clone() : P.marina.clone();
      const beam = lightColumn(w.scene, C.color);
      beam.position.copy(start);
      const mark = { kind: 'dot', color: '#' + C.color.toString(16).padStart(6, '0'), pos: start };
      g.marks.push(mark);
      (w.pins ||= []).push([C.name, gates[0].c.x, gates[0].c.z]);
      const course = { C, gates, start, beam, mark };
      course.job = this.job(course);
      w.spots.push({
        pos: start, r: 2.8, first: true, when: () => this.idle(),
        label: () => `Start: ${C.name} · pays ${money(C.pay)}${this.best[C.id] ? ' · best ' + clock(this.best[C.id]) : ''}`,
        act: () => g.jobs.start(course.job),
      });
      (g.offers ||= []).push(() => (g.jobs.done[C.id] || !this.idle() ? null : {
        title: 'On the water', text: `Go to the light ${C.where} and press E: ${C.name}, a ${C.ride === 'jetski' ? 'jet ski' : 'speedboat'} course`,
        target: start, name: C.name, more: 'Or ride up to the first gate and press T.',
      }));
      return course;
    });
    // the clock on the right while a course runs
    this.el = document.createElement('div');
    this.el.className = 'aw-race';
    this.el.innerHTML = '<small></small><b></b><em></em>';
    g.hud.root.append(this.el);
    const help = document.createElement('div');
    help.innerHTML = '<h5>On the water</h5><ul><li>Jet skis lie off Harbor Beach, Marisol Beach, the pier and the marina: <kbd>E</kbd> to climb on</li><li>Harbor Dash (jet ski) starts at the end of the pier</li><li>Marina Run (speedboat) starts on the middle dock in Marisol marina</li><li><kbd>E</kbd> at the light, or <kbd>T</kbd> at the first gate in the right craft</li></ul>';
    g.hud.root.querySelector('.help-grid')?.append(help);
    g.saves.push({ key: 'waterrace', get: () => ({ best: this.best }), set: (d) => { this.best = d.best || {}; } });
  }

  idle() {
    const g = this.g;
    return !g.jobs.active && !g.jobs.cab && !g.heat.level;
  }

  /** Clear water near (x, z) deep enough for a jet ski, looking further along (dx, dz) until there is some. */
  afloat(x, z, dx, dz) {
    const ph = this.g.world.physics, S = SPECS.jetski, len = Math.hypot(dx, dz);
    const ux = len ? dx / len : 0, uz = len ? dz / len : 0;
    for (let k = 0; k < 90; k++) {
      const px = x + ux * k * 2, pz = z + uz * k * 2, r = S.reach[0] + 0.6;
      let deep = true;
      for (let i = 0; i < 8 && deep; i++) deep = ph.h(px + Math.cos(i * 0.785) * r, pz + Math.sin(i * 0.785) * r) < SEA - S.draft - 0.25;
      if (!deep || ph.query(px - 2, pz - 2, px + 2, pz + 2).some((b) => b.y1 > SEA - 0.6)) continue;
      if (this.g.fleet.rides.some((o) => Math.hypot(o.pos.x - px, o.pos.z - pz) < 7)) continue;
      return { x: px, z: pz };
    }
    return null;
  }

  /** The right craft for course `C`, if that is what you are in. */
  craft(C) {
    const v = this.g.vehicle;
    return v && v.kind === 'boat' && v.style === C.ride && !(v.sinking > 0) ? v : null;
  }

  /** The nearest craft of the kind course `C` wants. */
  nearest(C) {
    const me = this.g.focusPos;
    let best = null, bd = Infinity;
    for (const r of this.g.fleet.rides) {
      if (r.kind !== 'boat' || r.style !== C.ride || r.down > 0 || r.sinking > 0) continue;
      const d = r.pos.distanceTo(me);
      if (d < bd) { bd = d; best = r; }
    }
    return best ? best.pos : null;
  }

  /** A course as a job the runner can run: get aboard, then each gate in turn. */
  job(course) {
    const C = course.C, n = course.gates.length, what = C.ride === 'jetski' ? 'jet ski' : 'speedboat';
    return {
      id: C.id, name: C.name, title: C.name, pay: C.pay, par: C.par, at: course.start,
      brief: C.brief, fails: `you leave the ${what}, or the clock runs out`,
      begin: (j) => { j.passed = 0; j.t0 = null; j.why = null; this.active = course; course.gates.forEach((q) => (q.grp.visible = true)); },
      end: () => { this.active = null; course.gates.forEach((q, i) => (q.grp.visible = i === 0)); this.el.classList.remove('on'); },
      lost: (j) => j.why || (j.passed > 0 && !this.craft(C) && `You left the ${what}.`),
      tick: (j) => this.tick(course, j),
      note: (j) => {
        const best = this.best[C.id];
        return `${clock(j.took)}${!best || j.took < best ? ' · a new best' : ' · best ' + clock(best)}${j.took <= C.par ? ' · under par, + $500' : ' · par ' + clock(C.par)}`;
      },
      after: (j) => {
        if (!this.best[C.id] || j.took < this.best[C.id]) this.best[C.id] = j.took;
        if (j.took <= C.par) this.g.life.money += 500;
      },
      steps: [
        { text: `Get on a ${what}: walk up to one and press E`, at: () => this.nearest(C), skip: () => !!this.craft(C), until: () => !!this.craft(C) },
        { text: `Ride through the start gate, ${C.ride === 'jetski' ? 'off the end of the pier' : 'just out of the marina'}: the clock starts there`, at: () => course.gates[0].c, until: (j) => j.passed > 0 },
        ...course.gates.slice(1).map((q, i) => ({
          text: i === n - 2 ? `Through the finish gate` : `Through gate ${i + 2} of ${n}: the gold one`,
          at: () => q.c, timed: i === 0 ? Math.round(C.par * 1.8) : 0, late: 'Out of time.', until: (j) => j.passed > i + 1,
        })),
      ],
    };
  }

  /** Every frame of a course: the next gate passed? */
  tick(course, j) {
    const g = this.g, v = this.craft(course.C), q = course.gates[j.passed];
    if (!v || !q) return;
    if (Math.hypot(v.pos.x - q.c.x, v.pos.z - q.c.z) < course.C.width / 2 + 1.5) {
      if (j.passed === 0) j.t0 = g.time;
      j.passed++;
      q.grp.visible = false;
      if (j.passed === course.gates.length) j.took = g.time - j.t0;
      g.audio.chime(j.passed === course.gates.length);
    }
  }

  update(dt, t, input) {
    const g = this.g, a = this.active, j = g.jobs.active;
    for (const course of this.courses) {
      const on = this.idle();
      course.beam.visible = on;
      course.mark.pos = on ? course.start : null;
      if (on) course.beam.material.opacity = 0.18 + Math.sin(t * 2.2) * 0.05;
      // in the right craft at the start gate: T starts it from there
      if (on && input && this.craft(course.C) && course.gates[0].c.distanceTo(g.focusPos) < 45) {
        g.hud.prompt(`Start ${course.C.name}${this.best[course.C.id] ? ' · best ' + clock(this.best[course.C.id]) : ''}`, 'T');
        if (input.hit('KeyT')) g.jobs.start(course.job);
      }
      // the gates bob, and the next one burns
      for (let i = 0; i < course.gates.length; i++) {
        const q = course.gates[i];
        if (!q.grp.visible) continue;
        q.grp.position.y = SEA + Math.sin(t * 1.3 + q.ph) * 0.12;
        const next = a === course && j && i === j.passed;
        q.bar.material.color.copy(next ? NEXT : LATER);
        q.bar.material.opacity = next ? 0.85 + Math.sin(t * 6) * 0.15 : a === course ? 0.35 : 0.6;
      }
    }
    // the race clock
    if (a && j && j.t0 !== null && j.passed < a.gates.length) {
      const C = a.C, best = this.best[C.id];
      this.el.classList.add('on');
      this.el.querySelector('small').textContent = `${C.name} · gate ${Math.min(j.passed + 1, a.gates.length)} of ${a.gates.length}`;
      this.el.querySelector('b').textContent = clock(g.time - j.t0);
      this.el.querySelector('em').textContent = best ? `best ${clock(best)} · par ${clock(C.par)}` : `par ${clock(C.par)}`;
    } else this.el.classList.remove('on');
  }
}
