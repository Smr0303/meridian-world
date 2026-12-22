import * as THREE from 'three';
import './story.css';
import { TOWER } from '../world/layout.js';
import { Driver } from './driver.js';
import { Heists } from './heists.js';
import { freeSpot, lightColumn } from './storykit.js';
import { angleDelta, clamp, hdr, rng } from '../core/util.js';
import { Person } from '../entities/person.js';
import { randomLook } from '../entities/character.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const _d = new THREE.Vector3();
const VIOLET = 0xb48cff;

// who is who. Ines talks in short orders, Noor explains too much, Dario calls everyone friend, Amadi never raises her voice.
export const INES = 'Ines', NOOR = 'Noor', DARIO = 'Dario', AMADI = 'Detective Amadi', KAI = 'Kai';
// what each of them looks like, standing by their light (Kai is your brother, at home already)
const CAST = { [INES]: ['Business_Female_04', true], [NOOR]: ['Female_Adult_17', true], [DARIO]: ['Business_Male_05', false], [AMADI]: ['Female_Adult_02', true] };

/**
 * The story: twelve chapters, taken in order, from somebody with a nice house and no name to the
 * person both cities answer to. One violet light marks where the next chapter starts. Each chapter
 * is a job like any other, so it runs, fails and pays through `game.jobs`.
 */
export class Story {
  constructor(game) {
    const g = (this.g = game), w = g.world;
    this.chapter = 0; // how many are done
    this.over = false;
    this.paid = 0; // the day the cities last paid their respects
    this.lines = []; // things about to be said: { t, text }
    this.calls = []; // calls about to come in: { t, from, text }
    this.cast = {}; // the people who give chapters, made the first time they are needed
    this.finaleAt = 0;
    this.yard(w);
    this.list = this.build();
    this.list.forEach((j, i) => {
      j.story = true;
      j.chapter = i + 1;
      j.id = 'story' + (i + 1);
      j.title = `Chapter ${i + 1} of ${this.list.length}`;
      j.after = () => this.advance(j);
      j.failed = () => { this.lines.length = 0; }; // nobody finishes their sentence once it has gone wrong
    });
    // the one place the story goes on from
    this.at = V(0, 0, 0);
    this.beam = lightColumn(w.scene, VIOLET);
    this.mark = { kind: 'dot', color: '#b48cff', pos: null };
    this.onMap = false; // the map's list of marks is made after this is; the mark joins it on the first frame
    w.spots.push({
      pos: this.at, r: 2.8, first: true, when: () => this.ready,
      label: () => `Chapter ${this.chapter + 1}: ${this.next.name} · ${this.next.who}`,
      act: () => this.begin(),
    });
    // a place in the help sheet, a line on screen once it is all over, and lights on both skylines
    this.help = document.createElement('div');
    g.hud.root.querySelector('.help-grid')?.append(this.help);
    this.badge = document.createElement('div');
    this.badge.className = 'story-badge';
    this.badge.textContent = 'Both cities are yours';
    g.hud.root.append(this.badge);
    const P = w.places;
    this.crowns = [[TOWER.x, P.towerTop, TOWER.z], [P.hotelDesk.x, 30, P.hotelDesk.z]].map(([x, y, z]) => {
      const m = lightColumn(w.scene, 0xffc23a, 1.1, 260);
      m.position.set(x, y, z);
      m.visible = false;
      return m;
    });
    this.heists = game.heists = new Heists(game, this);
    g.saves.push({ key: 'story', get: () => ({ chapter: this.chapter, over: this.over, paid: this.paid }), set: (d) => { Object.assign(this, { chapter: d.chapter || 0, over: !!d.over, paid: d.paid || 0 }); this.place(); } });
    this.place();
  }

  get next() {
    return this.list[this.chapter] || null;
  }

  /** Can the next chapter be started right now? */
  get ready() {
    const g = this.g;
    return !!this.next && !g.jobs.active && !g.jobs.cab && !g.heat.level;
  }

  /** Move the light to where the next chapter starts, and bring the help sheet up to date. */
  place() {
    const j = this.next, n = this.list.length;
    if (j) this.at.copy(j.at);
    this.beam.position.copy(this.at);
    this.badge.classList.toggle('on', this.over);
    for (const m of this.crowns) m.visible = this.over;
    const where = j ? `Chapter ${this.chapter + 1} of ${n}: ${j.name}. ${j.who} is waiting at the violet light ${j.where}.` : 'All twelve chapters are done. Both cities pay you every morning.';
    this.help.innerHTML = `<h5>Story</h5><ul><li>${where}</li>${this.heists.helpLines()}</ul>`;
  }

  /** Say some lines one after another along the bottom of the screen. */
  speak(lines, wait = 0.5, gap = 3.9) {
    lines.forEach((text, i) => this.lines.push({ t: this.g.time + wait + i * gap, text }));
  }

  /** A call: through the phone if there is one, otherwise simply said. */
  call(from, text, wait = 8) {
    this.calls.push({ t: this.g.time + wait, from, text });
  }

  begin() {
    const j = this.next;
    if (!this.ready) return;
    this.lines.length = 0;
    this.g.jobs.start(j); // its intro plays as a scene: see cutscene.js
  }

  /** A chapter has been finished. Its outro plays as a scene once things are calm (see jobs.finish). */
  advance(j) {
    const g = this.g;
    this.chapter = Math.max(this.chapter, j.chapter);
    this.lines.length = 0;
    if (j.ring) for (const [from, text, wait] of j.ring) this.call(from, text, wait);
    if (this.chapter >= this.list.length) this.finale();
    this.place();
    if (g.canSave) g.save();
  }

  /** The end: a last scene, and the world shows that it happened. It waits for the last outro to be over. */
  finale() {
    const g = this.g;
    this.over = true;
    this.paid = g.sky.day;
    this.finaleAt = g.time + 6;
  }

  playFinale() {
    const g = this.g;
    this.finaleAt = 0;
    g.life.scene('Both cities', 'Meridian and Marisol answer to you now', 0, () => {
      g.heat.reset();
      g.life.health = 100;
      g.life.add('mood', 100);
    }).then(() => {
      this.speak([
        `${INES}: “Two cities. Try not to break them in the first week.”`,
        `${AMADI}: “Congratulations. I will be watching the new management.”`,
        'Both cities now pay you every morning. The lights on the tower and the Aurelia are yours.',
      ], 1.2);
    });
  }

  /**
   * The person who gives chapter j, standing beside its violet light, or null for anyone who is
   * not kept here (Kai is at home already). Made the first time; shown from now on.
   */
  actorFor(j) {
    const who = CAST[j?.who];
    if (!j?.story || !who || !j.at) return null;
    let a = this.cast[j.who];
    if (!a) {
      a = this.cast[j.who] = new Person(this.g.world, { ...randomLook(rng(j.who.length * 977 + 13), who[1]), model: who[0] });
      a.c.root.visible = false;
    }
    if (a.at !== j) {
      const spot = (j.stand ||= freeSpot(this.g.world, j.at.x + 2.2, j.at.z + 1.3, j.at.y));
      Object.assign(a, { x: spot.x, y: spot.y, z: spot.z, at: j });
      a.c.root.position.copy(spot);
    }
    a.c.root.visible = true;
    return a;
  }

  /** Whoever gives the next chapter waits by the light, turning to you; they stay for the scene, and are gone once you leave. */
  stageCast(dt) {
    const g = this.g, J = g.jobs, cut = g.cut?.playing, me = g.focusPos;
    if (this.ready && this.next && CAST[this.next.who] && flat(me, this.next.at) < 140) this.actorFor(this.next);
    for (const a of Object.values(this.cast)) {
      let on = false;
      if (cut && cut.j === a.at) on = true;
      else if (J.active && J.active === a.at) on = flat(me, a) < 60;
      else if (!J.active && this.ready && this.next === a.at) on = flat(me, a) < 140;
      a.c.root.visible = on;
      if (!on || cut) continue;
      const want = Math.atan2(me.x - a.x, me.z - a.z);
      a.yaw = (a.yaw || 0) + angleDelta(a.yaw || 0, want) * Math.min(1, dt * 3);
      a.c.root.rotation.set(0, a.yaw, 0);
      a.c.update(dt, 0, 'walk');
    }
  }

  update(dt, t) {
    const g = this.g;
    if (!this.onMap && g.marks) { this.onMap = true; g.marks.push(this.mark); }
    this.beam.visible = this.ready;
    this.beam.material.opacity = 0.2 + Math.sin(t * 2.2) * 0.06;
    this.mark.pos = this.ready ? this.at : null;
    this.stageCast(dt);
    if (this.finaleAt && g.time > this.finaleAt && !g.life.busy && !g.cut?.waiting && !g.jobs.active) this.playFinale();
    // nothing is said over a scene or a fade: it waits until they are over
    while (this.lines.length && this.lines[0].t <= g.time && !g.life.busy) g.hud.toast(this.lines.shift().text);
    if (this.calls.length && this.calls[0].t <= g.time && !g.life.busy) {
      const c = this.calls.shift();
      if (g.phone?.ring) g.phone.ring({ from: c.from, text: c.text });
      else g.hud.toast(`${c.from}, on the phone: “${c.text}”`);
    }
    // once it is over, the cities pay their respects each morning
    if (this.over && g.sky.day > this.paid && g.sky.hours >= 8 && !g.life.busy) {
      this.paid = g.sky.day;
      g.life.money += 4000;
      g.hud.toast('Meridian and Marisol paid their respects: + $4,000');
    }
    for (const m of this.crowns) if (m.visible) m.material.opacity = 0.1 + g.sky.night * 0.16;
    this.heists.update(dt, t);
  }

  // ---------------------------------------------------------------- the customs yard at the airport
  /** Three containers on the apron west of the terminal. Chapter five and one of the scores happen among them. */
  yard(w) {
    const ph = w.physics, colors = [0x2f6b4f, 0xb3261e, 0x23395d];
    this.tags = [];
    this.posts = [];
    [-70, -48, -26].forEach((z, i) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.44, 2.6, 6.1), new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.7, metalness: 0.2 }));
      box.position.set(514, 1.3, z);
      box.castShadow = box.receiveShadow = true;
      w.scene.add(box);
      ph.addBox(514 - 1.22, 0, z - 3.05, 514 + 1.22, 2.6, z + 3.05);
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.7), new THREE.MeshStandardMaterial({ color: 0x9a7650, roughness: 0.8 }));
      crate.position.set(514, 0.35, z + 3.6);
      crate.castShadow = true;
      w.scene.add(crate);
      ph.addBox(513.55, 0, z + 3.25, 514.45, 0.7, z + 3.95);
      this.tags.push(V(514, 0, z + 4.9));
      this.posts.push([524, z]);
    });
  }

  // ---------------------------------------------------------------- the twelve chapters
  build() {
    const g = this.g, w = g.world, P = w.places, J = g.jobs, F = g.foes, ph = w.physics;
    const free = (x, z, hint) => freeSpot(w, x, z, hint);
    const inCar = () => !!g.vehicle && g.vehicle === g.car;
    const onFoot = () => !g.vehicle;
    const near = (p, d) => flat(g.focusPos, p) < d;
    const count = (tag) => F.count(tag);
    const foeAt = (tag) => () => { const f = F.list.find((o) => o.tag === tag && !o.dead); return f ? V(f.x, f.y, f.z) : null; };
    const boat = () => (g.vehicle && g.vehicle.kind === 'boat' ? g.vehicle : null);
    const heli = () => (g.vehicle && g.vehicle.kind === 'heli' ? g.vehicle : null);
    const nearest = (kind) => () => {
      let best = null, bd = Infinity;
      for (const r of g.fleet.rides) {
        const d = r.pos.distanceTo(g.focusPos);
        if (r.kind === kind && !(r.down > 0) && d < bd) { bd = d; best = r; }
      }
      return best ? best.pos : null;
    };
    /** Put hostile people at the given spots. Each is [x, z, weapon, hp, y]. Returns how many came. */
    const gang = (tag, spots, o = {}) => {
      let n = 0;
      for (const [x, z, weapon = 'pistol', hp = 100, y] of spots) {
        const p = free(x, z, y), q = g.focusPos;
        if (F.spawn(p.x, p.y, p.z, Math.atan2(q.x - p.x, q.z - p.z), { weapon, hp, tag, ...o })) n++;
      }
      return n;
    };
    /** Take away the fallen with this tag so the shared pool does not run dry. */
    const tidy = (tag) => { for (const f of [...F.list]) if (f.tag === tag && f.dead && f.gone > 3) F.retire(f); };
    const meeting = () => gang('ch7', [[plaza.x - 10, plaza.z - 8, 'smg', 120], [plaza.x + 8, plaza.z - 10], [plaza.x + 12, plaza.z + 6], [plaza.x - 8, plaza.z + 10], [plaza.x, plaza.z + 16, 'pistol', 110]]);
    const cool = { text: 'Lose the police: get out of their sight until the stars go out', at: () => null, skip: () => !g.heat.level, until: () => !g.heat.level };
    const hot = { ...cool, checkpoint: true, hot: true };
    const quayLine = () => gang('ch12', [[-1082, 288, 'smg', 120], [-1070, 292], [-1052, 290, 'rifle', 130], [-1040, 286], [-1094, 292], [-1062, 296, 'smg', 120]]);

    const H = free(16, 252); // Ines, on the harbour front
    const apron = free(520, 84), lockup = free(-100, 152), yardGate = free(496, -30);
    const quay = free(P.marinaQuay.x + 7, P.marinaQuay.z - 3), plaza = P.city2Center;
    const home = free(P.homeFront.x + 2, P.homeFront.z + 3), station = free(P.policeFront.x - 14, P.policeFront.z + 4);
    const pad = free(496, 74), bankOut = free(58, 11), landing = free(P.city2Door.x - 4, P.city2Door.z + 3);
    const berth = V(P.marinaBerths[0].x, -2, P.marinaBerths[0].z + 12), buoy = V(-1000, -2.4, 560);
    const towerTop = V(TOWER.x, P.towerTop + 14, TOWER.z), hotelTop = V(P.hotelDesk.x, 62, P.hotelDesk.z);

    // a red buoy for chapter four, kept out of sight until it is wanted
    const float = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 1.2, 12), new THREE.MeshStandardMaterial({ color: 0xb3261e, roughness: 0.5 }));
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), new THREE.MeshStandardMaterial({ color: 0x15171b }));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: hdr(0xffc23a, 3) }));
    mast.position.y = 1.6;
    lamp.position.y = 2.9;
    float.add(drum, mast, lamp);
    float.position.set(buoy.x, -2.2, buoy.z);
    float.visible = false;
    w.scene.add(float);

    return [
      // 1 ------------------------------------------------------------ a timed delivery
      {
        name: 'Small Favours', who: INES, where: 'on the harbour front, by Velvet', pay: 1500, at: H,
        brief: 'An envelope to the airport and an answer back, both against the clock.',
        fails: 'the clock runs out on either leg', par: 150,
        intro: [`${INES}: “You have a car and nothing to do. I have an envelope and no time.”`, `${INES}: “Airport, the private stand, a pilot called Okafor. Do not open it.”`],
        outro: [`${INES}: “On time. People notice that. Come back tomorrow, or sooner.”`],
        steps: [
          { text: 'Get into a car: walk up to one and press E', at: () => g.jobs.carNear(), until: inCar },
          { text: 'Drive the envelope to the private stand at the airport, far east of downtown, and stop', at: () => apron, timed: 100, late: 'The pilot has gone.', until: () => inCar() && near(apron, 10) && g.car.kmh < 20 },
          { checkpoint: true, text: 'Bring the answer back to Ines on the harbour front, by Velvet', at: () => H, timed: 110, late: 'Ines does not wait.', until: () => near(H, 9) && (onFoot() || g.car.kmh < 20) },
        ],
      },
      // 2 ------------------------------------------------------------ a tail
      {
        name: 'Eyes Open', who: INES, where: 'on the harbour front, by Velvet', pay: 2000, at: H,
        brief: 'Follow the bank courier home without being noticed.',
        fails: 'the courier sees you, you lose him, or sirens start', par: 140,
        intro: [`${INES}: “A courier leaves Meridian Bank every day with somebody else’s money.”`, `${INES}: “Grey saloon, Park Street. Follow it. Not close. I want to know where he stops.”`],
        outro: [`${INES}: “A lock-up behind the harbour market. Good. Now we know where the week’s money sleeps.”`],
        begin: (j) => {
          j.d = new Driver(g, 56, -3, -Math.PI / 2, { style: 'sedan', color: 0x8a9199 });
          j.sus = j.far = 0;
          j.why = null;
        },
        end: (j) => { j.d?.dispose(); j.d = null; },
        lost: (j) => j.why || ((j.d.car.wrecked || j.d.car.burn > 0) && 'The saloon is a wreck, and so is the plan.'),
        tick: (j, dt) => {
          const c = j.d.car;
          j.d.update(dt);
          if (J.step < 1) return;
          const d = flat(g.focusPos, c.pos);
          j.sus = clamp(j.sus + dt * (d < 11 ? 0.35 : d < 19 ? 0.09 : -0.12), 0, 1);
          j.far = d > 100 ? j.far + dt : 0;
          if (j.sus > 0.03) J.prog = { label: d < 19 ? 'He is watching his mirror' : 'He is settling down', k: j.sus };
          if (j.sus >= 1) j.why = 'He made you. He will take another road home for a month.';
          else if (j.far > 8) j.why = 'You lost him.';
          else if (g.vehicle === c) j.why = 'That was not following.';
          else if (g.heat.level >= 2) j.why = 'Sirens. He is long gone.';
        },
        steps: [
          { text: 'Get into a car and find the grey saloon on Park Street, by the bank', at: (j) => j.d.car.pos, until: (j) => inCar() && flat(g.car.pos, j.d.car.pos) < 42, then: (j) => { j.d.goTo(-100, 127, 11.5); g.hud.toast('He is pulling out. Stay back, but keep him in sight.'); } },
          { text: 'Follow the grey saloon: stay between 15 and 60 m behind it, and do not get out', at: (j) => j.d.car.pos, until: (j) => j.d.arrived },
        ],
      },
      // 3 ------------------------------------------------------------ an ambush
      {
        name: 'Collection Day', who: INES, where: 'on the harbour front, by Velvet', pay: 3000, at: H,
        brief: 'The courier’s crew are counting money at the lock-up by the harbour market. Take their ledger.',
        intro: [`${INES}: “They count the week at that lock-up tonight. Seven of them, and none of them yours.”`, `${INES}: “Bring me the ledger. Anything green you find on the floor is your business.”`],
        outro: [`${INES}: “Every name in here owes somebody. Most of them owe a man in Marisol.”`],
        ring: [[AMADI, 'Seven men at the harbour market. I am not asking. I am telling you that I noticed.', 9]],
        par: 200,
        begin: () => gang('ch3', [[-108, 148, 'smg', 120], [-98, 147], [-91, 151], [-104, 158], [-95, 160, 'smg', 120], [-112, 155], [-88, 144]], { calm: true }),
        resume: (j, k) => { if (k >= 1) F.clear('ch3'); }, // the crew are already down
        end: () => F.clear('ch3'),
        tick: () => { if (near(lockup, 42)) F.rouse('ch3'); },
        steps: [
          { text: () => `Clear the lock-up crew · ${count('ch3')} left`, at: foeAt('ch3'), until: () => count('ch3') === 0 },
          { checkpoint: true, text: 'Walk to the ledger on the table in the lock-up', at: () => lockup, until: () => onFoot() && near(lockup, 2.4) },
          hot,
          { checkpoint: true, text: 'Take the ledger to Ines', at: () => H, until: () => near(H, 7) },
        ],
      },
      // 4 ------------------------------------------------------------ a boat job, and the first meeting with Dario
      {
        name: 'Across the Water', who: INES, where: 'on the harbour front, by Velvet', pay: 3500, at: H,
        brief: 'Cross to Marisol by speedboat and do a small thing for the man who owns the marina.',
        fails: 'the clock runs out on the way back with the crate', par: 260,
        intro: [`${INES}: “The man in Marisol is Dario Castellan. Boats, mostly. He has asked to meet you.”`, `${INES}: “Go by water, from the end of the pier. He respects that.”`],
        outro: [`${DARIO}: “You see, friend? Already we are making money together.”`],
        begin: () => { float.visible = true; },
        resume: (j, k) => { if (k >= 3) float.visible = false; }, // the crate is already aboard
        end: () => { float.visible = false; },
        tick: (j, dt) => {
          float.position.y = -2.25 + Math.sin(g.time * 1.4) * 0.12;
          float.rotation.z = Math.sin(g.time * 0.9) * 0.08;
          if (J.step !== 2) return;
          const b = boat();
          j.haul = b && flat(b.pos, buoy) < 15 && b.kmh < 22 ? (j.haul || 0) + dt / 2.5 : 0;
          if (j.haul > 0) J.prog = { label: 'Hauling the crate aboard', k: j.haul };
        },
        steps: [
          { text: 'Get into a speedboat at the end of the harbour pier', at: nearest('boat'), until: () => !!boat() },
          { text: 'Cross to the marina at Marisol', at: () => berth, until: () => !!boat() && flat(boat().pos, berth) < 36, then: () => this.speak([`${DARIO}: “So you are the one Ines trusts. Come, friend, earn your lunch.”`, `${DARIO}: “A crate of mine is tied to the red buoy, south of here. Bring it in before the patrol comes round.”`], 0.3) },
          { checkpoint: true, text: 'Take the boat to the red buoy south of the marina and stop beside it', at: () => buoy, until: (j) => j.haul >= 1 },
          { checkpoint: true, text: 'Bring the crate back to the marina', at: () => berth, timed: 80, late: 'The harbour patrol has the crate.', until: () => !!boat() && flat(boat().pos, berth) < 36, then: () => { float.visible = false; } },
        ],
      },
      // 5 ------------------------------------------------------------ done quietly, or not at all
      {
        name: 'Quiet Hands', who: NOOR, where: 'at the airport, west of the terminal', pay: 4000, at: yardGate,
        brief: 'Read three crate tags in the customs yard. Nobody sees you. Nobody fires a gun.',
        fails: 'a guard sees you, a gun goes off, or the police come', par: 150,
        intro: [`${NOOR}: “I work customs. I should not be talking to you. I am talking to you, which is the problem.”`, `${NOOR}: “Three crates carry Castellan’s paperwork. Wait until each guard looks away, read the tag, and walk.”`],
        outro: [`${NOOR}: “He moves cash through the airport, the marina and the bank. I did not tell you that.”`],
        ring: [[AMADI, 'Somebody was in the customs yard last night. Nothing is missing. That worries me more.', 9]],
        begin: (j) => {
          j.seen = 0;
          j.read = [0, 0, 0];
          j.why = null;
          this.posts.forEach(([x, z], i) => {
            const f = F.spawn(x, 0, z, -Math.PI / 2, { kind: 'guard', weapon: 'pistol', hp: 120, tag: 'ch5', calm: true, hold: true }) || F.spawn(x, 0, z, -Math.PI / 2, { weapon: 'pistol', hp: 120, tag: 'ch5', calm: true, hold: true });
            if (f) { f.base = -Math.PI / 2; f.phase = i * 2.1; }
          });
        },
        resume: (j, k) => { for (let i = 0; i < Math.min(k, 3); i++) j.read[i] = 1; }, // the tags already read stay read
        end: () => F.clear('ch5'),
        lost: (j) => j.why,
        tick: (j, dt) => {
          const p = g.player.pos, k = J.step;
          let seeing = false;
          for (const f of F.list) {
            if (f.tag !== 'ch5' || f.dead) continue;
            if (!f.calm) { j.why = 'A gun went off. Quiet was the whole point.'; return; }
            f.yaw = f.base + Math.sin(g.time * 0.45 + f.phase) * 0.85; // each one sweeps their side of the yard
            const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz);
            if (d > 15 || Math.abs(p.y - f.y) > 3) continue;
            if (d > 2 && Math.abs(angleDelta(f.yaw, Math.atan2(dx, dz))) > 0.62) continue;
            _d.set(dx / d, 0, dz / d);
            if (d > 1 && ph.raycast(f.x, f.y + 1.55, f.z, _d.x, 0, _d.z, d) < d - 0.5) continue;
            seeing = true;
          }
          j.seen = clamp(j.seen + (seeing ? dt / 1.3 : -dt / 3), 0, 1);
          if (j.seen >= 1) j.why = 'They saw you. Quiet was the whole point.';
          else if (g.heat.level) j.why = 'Sirens at an airport. That is the end of that.';
          const reading = k < 3 && onFoot() && flat(p, this.tags[k]) < 2.4;
          if (reading) j.read[k] += dt / 2.5;
          J.prog = j.seen > 0.04 ? { label: 'A guard is looking your way', k: j.seen } : reading ? { label: 'Reading the tag', k: j.read[k] } : null;
        },
        steps: [
          ...[0, 1, 2].map((k) => ({ checkpoint: k > 0, text: `Read the tag on crate ${k + 1} of 3 while its guard looks away`, at: () => this.tags[k], until: (j) => j.read[k] >= 1 })),
          { checkpoint: true, text: 'Walk out of the yard, back to Noor at the gate', at: () => yardGate, until: () => near(yardGate, 5) },
        ],
      },
      // 6 ------------------------------------------------------------ an escort over the causeway
      {
        name: 'The Convoy', who: DARIO, where: 'on the quay at Marisol marina', pay: 5000, at: quay,
        brief: 'Dario’s truck is going to the Meridian harbour. See that it gets there.',
        fails: 'the truck is destroyed or you leave it on its own', par: 330,
        intro: [`${DARIO}: “My truck goes to your harbour tonight. Some people would prefer that it did not arrive.”`, `${DARIO}: “Ride beside it, friend. If it burns, so does our friendship.”`],
        outro: [`${DARIO}: “You are good at this. Almost too good. I will remember it.”`],
        begin: (j) => {
          j.d = new Driver(g, -790, 133, Math.PI / 2, { style: 'suv', color: 0x2f4a3a });
          j.d.car.name = 'Dario’s truck';
          j.hp = 100;
          j.away = 0;
          j.why = null;
          j.traps = [[-610, 130], [-330, 130], [-110, 130]].map(([x, z]) => ({ x, z, sprung: false }));
        },
        end: (j) => { j.d?.dispose(); j.d = null; F.clear('ch6'); },
        lost: (j) => j.why || ((j.d.car.wrecked || j.d.car.burn > 0) && 'The truck is burning. So is the friendship.'),
        tick: (j, dt) => {
          const c = j.d.car;
          j.d.update(dt);
          if (J.step < 1) return;
          tidy('ch6');
          for (const t of j.traps) {
            if (t.sprung || Math.hypot(t.x - c.pos.x, t.z - c.pos.z) > 95) continue;
            t.sprung = true;
            gang('ch6', [[t.x - 4, t.z - 5, 'smg', 110], [t.x + 3, t.z + 5], [t.x + 8, t.z - 3]]);
            g.hud.toast('They are waiting for the truck. Clear the road.');
          }
          // while anyone is shooting near it the driver stops, and the truck takes it
          let close = 0;
          for (const f of F.list) if (f.tag === 'ch6' && !f.dead && !f.fall && Math.hypot(f.x - c.pos.x, f.z - c.pos.z) < 62) close++;
          if (close && g.vehicle !== c) { j.d.wait(); j.hp -= close * 1.5 * dt; }
          else if (j.d.mode === 'wait' && !j.d.arrived) j.d.goTo(-3, 240, 10.5);
          J.prog = { label: 'Dario’s truck', k: Math.max(0, j.hp) / 100 };
          if (j.hp <= 0) g.combat.hitCar('own', c, 999);
          j.away = flat(g.focusPos, c.pos) > 220 ? j.away + dt : 0;
          if (j.away > 10) j.why = 'You left the truck on its own.';
        },
        steps: [
          { text: 'Meet the truck where the causeway leaves Marisol', at: (j) => j.d.car.pos, until: (j) => near(j.d.car.pos, 26), then: (j) => { j.d.goTo(-3, 240, 10.5); g.hud.toast('The truck is moving. Stay with it.'); } },
          { text: 'Keep Dario’s truck alive all the way to the Meridian harbour', at: (j) => j.d.car.pos, until: (j) => j.d.arrived },
        ],
      },
      // 7 ------------------------------------------------------------ not alone
      {
        name: 'Bring Friends', who: INES, where: 'on the harbour front, by Velvet', pay: 6000, at: H,
        brief: 'Ten armed lenders meet at Plaza del Sol in Marisol. Do not go alone.',
        intro: [`${INES}: “The lenders in that ledger meet at Plaza del Sol. Ten of them. Dario says they are a problem for us both.”`, `${INES}: “Take two friends. Dev at the gym, Luis at the pumps, Nika at the market, your brother at home.”`],
        outro: [`${INES}: “That was every lender in Marisol that Dario does not own. Think about who that helps.”`],
        ring: [[DARIO, 'You cleared my competition and never once asked why. Thank you, friend. We are finished, you and I.', 9], [INES, 'He has my office and two of my people. Do not come to the harbour. Go home, now.', 17]],
        par: 320,
        begin: (j) => { j.second = false; },
        resume: (j, k) => { if (k === 2) meeting(); }, // you are back in the square: the first of them are waiting
        end: () => { F.clear('ch7'); },
        tick: (j) => {
          if (J.step < 2) return;
          tidy('ch7');
          if (!j.second && count('ch7') <= 2) {
            j.second = true;
            gang('ch7', [[plaza.x - 30, plaza.z - 6, 'smg', 120], [plaza.x - 32, plaza.z + 6], [plaza.x - 26, plaza.z + 14], [plaza.x + 28, plaza.z + 10, 'rifle', 130], [plaza.x + 30, plaza.z - 8]]);
            g.hud.toast('More of them, from both sides of the square.');
          }
        },
        steps: [
          { text: () => `Bring two friends: call them on your phone (N), or walk up to them and press E · ${Math.min(2, g.crew.fighters)} of 2`, at: () => { const me = g.focusPos; let best = null, bd = Infinity; for (const p of g.social?.people || []) { if ((p.role !== 'friend' && p.role !== 'brother') || !p.person || g.crew.has(p.person)) continue; const d = flat(p.pos, me); if (d < bd) { bd = d; best = p.pos; } } return best; }, until: () => g.crew.fighters >= 2 },
          { text: 'Go to Plaza del Sol in Marisol', at: () => plaza, until: () => near(plaza, 64), then: () => meeting() },
          { checkpoint: true, text: (j) => `Break up the meeting · ${count('ch7') + (j.second ? 0 : 5)} left`, at: foeAt('ch7'), until: (j) => j.second && count('ch7') === 0 },
        ],
      },
      // 8 ------------------------------------------------------------ the turn: they come to the house
      {
        name: 'Burned', who: KAI, where: 'at your own front door', pay: 6000, at: home,
        brief: 'Dario’s people are at the wall. Hold the house.',
        fails: 'you leave the house', par: 200,
        intro: [`${KAI}: “There are cars outside the wall and nobody is getting out of them.”`, `${KAI}: “Whoever they are, they are not here for me.”`],
        outro: [`${KAI}: “Is that all of them? Tell me that is all of them.”`],
        ring: [[AMADI, 'Gunfire at your address. I could arrest you, or I could tell you where Castellan’s bagman drinks. Come and see me.', 9]],
        end: () => F.clear('ch8'),
        lost: () => flat(g.focusPos, P.homeCenter) > 140 && 'You left the house to them.',
        tick: () => tidy('ch8'),
        steps: [
          [[-276, 31, 'smg', 110], [-276, 42], [-279, 50], [-281, 36]],
          [[-288, 22, 'smg', 110], [-285, 27], [-276, 36, 'rifle', 120], [-279, 46], [-283, 52]],
          [[-324, 42, 'rifle', 120], [-330, 28], [-336, 50, 'smg', 110], [-345, 40], [-352, 30], [-340, 60, 'smg', 110]],
        ].map((wave, k) => ({
          checkpoint: k > 0,
          text: () => `Hold the house · wave ${k + 1} of 3 · ${count('ch8')} left`, at: foeAt('ch8'),
          enter: () => { gang('ch8', wave); if (k) g.hud.toast(k === 1 ? 'More of them, through the motor court.' : 'They are over the back wall.'); },
          until: () => count('ch8') === 0,
        })),
      },
      // 9 ------------------------------------------------------------ a car chase
      {
        name: 'Paper Trail', who: AMADI, where: 'outside Meridian Police', pay: 7000, at: station,
        brief: 'Dario’s bagman is leaving the Galleria with the books. Stop his car and take them.',
        fails: 'Rook gets away with the books', par: 220,
        intro: [`${AMADI}: “I cannot touch Castellan. His bagman, Rook, leaves the Galleria at this hour with the week’s books.”`, `${AMADI}: “If those books were to fall into the street, I would pick them up. That is all I am saying.”`],
        outro: [`${AMADI}: “I never saw you. Go and finish what you started.”`],
        begin: (j) => {
          j.d = new Driver(g, 257, -60, 0, { style: 'coupe', color: 0x15171b });
          j.d.car.name = 'Rook’s coupé';
          j.still = j.far = 0;
          j.why = null;
        },
        end: (j) => { j.d?.dispose(); j.d = null; },
        lost: (j) => j.why,
        tick: (j, dt) => {
          const c = j.d.car, d = flat(g.focusPos, c.pos);
          j.d.update(dt);
          if (J.step !== 1) return;
          j.still = c.kmh < 7 && d < 10 ? j.still + dt : 0;
          j.far = d > 480 ? j.far + dt : 0;
          if (j.far > 12) j.why = 'Rook got away with the books.';
          if (j.still > 0.2) J.prog = { label: 'Boxing him in', k: j.still / 2.5 };
        },
        steps: [
          { text: 'Find Rook’s black coupé on the avenue outside the Galleria', at: (j) => j.d.car.pos, until: (j) => near(j.d.car.pos, 58), then: (j) => { j.d.flee(23); g.hud.toast('He has seen you. He is running.'); } },
          { text: 'Stop the coupé: ram it, wreck it, or box it in', at: (j) => j.d.car.pos, timed: 240, late: 'Rook got away with the books.', until: (j) => { const c = j.d.car; return c.wrecked || c.burn > 0 || g.vehicle === c || j.still > 2.5; }, then: (j) => j.d.wait() },
          { text: 'Take the books from the coupé', at: (j) => j.d.car.pos, untimed: true, until: (j) => g.vehicle === j.d.car || (onFoot() && near(j.d.car.pos, 4)) },
          { checkpoint: true, text: 'Bring the books to Detective Amadi', at: () => station, until: () => near(station, 8) },
        ],
      },
      // 10 ----------------------------------------------------------- from the air
      {
        name: 'High Ground', who: NOOR, where: 'by the helicopter pad at the airport', pay: 8000, at: pad,
        brief: 'Put a relay on Meridian Tower, then get over the Hotel Aurelia before Dario changes channel.',
        fails: 'the clock runs out over the Aurelia', par: 260,
        intro: [`${NOOR}: “Castellan talks to his people by radio from the roof of the Aurelia. I checked. Twice.”`, `${NOOR}: “Hold over Meridian Tower while the relay sets, then get over his roof, and I will hear everything.”`],
        outro: [`${NOOR}: “I have him. Tomorrow all his cash goes into one box at Meridian Bank. One box. All of it.”`],
        begin: (j) => { j.hold = [0, 0]; },
        // the relay is already on the tower: back in the helicopter on the airport pad, with the clock fresh
        resume: (j, k) => { j.hold[0] = 1; J.put(pad); J.board('heli'); },
        tick: (j, dt) => {
          const h = heli(), k = J.step - 1;
          if (!h || k < 0 || k > 1) return;
          const over = k === 0 ? flat(h.pos, towerTop) < 30 && h.pos.y > P.towerTop + 2 : flat(h.pos, hotelTop) < 42 && h.altitude > 18;
          j.hold[k] = over ? j.hold[k] + dt / 4 : Math.max(0, j.hold[k] - dt / 4);
          if (j.hold[k] > 0) J.prog = { label: k ? 'Listening in' : 'Setting the relay', k: j.hold[k] };
        },
        steps: [
          { text: 'Get into a helicopter', at: nearest('heli'), until: () => !!heli() },
          { text: 'Hold above the top of Meridian Tower', at: () => towerTop, high: true, until: (j) => j.hold[0] >= 1 },
          { checkpoint: true, text: 'Get over the Hotel Aurelia in Marisol and hold there', at: () => hotelTop, high: true, timed: 150, late: 'He changed channel. Noor heard nothing.', until: (j) => j.hold[1] >= 1 },
          { text: 'Land the helicopter anywhere in Marisol, across the water to the west', at: () => P.city2Center, untimed: true, until: () => !!heli() && heli().landed && heli().pos.x < -740 },
        ],
      },
      // 11 ----------------------------------------------------------- the bank, for one box
      {
        name: 'One Box', who: INES, where: 'outside Meridian Bank on Park Street', pay: 15000, at: bankOut,
        brief: 'Dario’s war chest is in the vault at Meridian Bank. Open it and take the black box.',
        intro: [`${INES}: “I am out. Do not ask how. Castellan’s whole war chest is in the vault behind that counter.”`, `${INES}: “Drill the lock or blow it. Take the black box. Nothing else in there matters.”`],
        outro: [`${INES}: “His money, his books, his radio. All he has left is the marina and whoever still believes him.”`],
        par: 260,
        resume: (j) => { j.box = 1; j.loud = true; J.heist = null; }, // the box is already in your hands
        begin: (j) => {
          j.box = 0;
          j.loud = false;
          J.heist ||= { t: 0, drill: 0, tills: true }; // the lock can be drilled without emptying the tills first
        },
        tick: (j, dt) => {
          if (J.heist?.drilling && !j.loud) {
            j.loud = true;
            g.heat.alarm(3);
            F.rouse('bank');
            g.hud.toast('The alarm is ringing. Stay on the drill.');
          }
          if (J.step !== 1) return;
          j.box = onFoot() && flat(g.player.pos, P.vault.inside) < 4 ? j.box + dt / 3 : j.box;
          if (j.box > 0 && j.box < 1) J.prog = { label: 'Finding the black box', k: j.box };
        },
        steps: [
          { text: 'Open the vault at Meridian Bank: drill the lock, or use a rocket', at: () => P.vault.at, until: () => P.vault.open },
          { text: 'Take the black box from the vault', at: () => P.vault.inside, until: (j) => j.box >= 1 },
          hot,
          { checkpoint: true, text: 'Meet Ines on the harbour front', at: () => H, until: () => near(H, 8) },
        ],
      },
      // 12 ----------------------------------------------------------- the end of Dario
      {
        name: 'Last Light', who: INES, where: 'where the causeway lands in Marisol', pay: 100000, at: landing,
        brief: 'Dario is at the marina with everyone he has left and a boat warming up. End it.',
        fails: 'Dario’s boat leaves before you stop him', par: 330,
        intro: [`${INES}: “He is at the marina with everyone he has left, and a boat warming up.”`, `${INES}: “If that boat leaves the dock we do all of this again next year. Go.”`],
        outro: [`${DARIO}: “We could have… been friends.”`],
        resume: (j, k) => { if (k === 1) quayLine(); }, // his line is still on the quay
        end: () => { F.clear('ch12'); F.clear('dario'); },
        tick: () => tidy('ch12'),
        steps: [
          { text: 'Get to the marina at Marisol', at: () => P.marinaQuay, until: () => near(P.marinaQuay, 75), then: () => quayLine() },
          { checkpoint: true, text: () => `Break his line on the quay · ${count('ch12')} left`, at: foeAt('ch12'), until: () => count('ch12') === 0 },
          { checkpoint: true, text: () => `Clear the docks · ${count('ch12')} left`, at: foeAt('ch12'), enter: () => gang('ch12', [[-1150, 332, 'smg', 120, -1.3], [-1150, 372, 'pistol', 100, -1.3], [-990, 334, 'rifle', 130, -1.3], [-990, 366, 'pistol', 100, -1.3], [-1070, 338, 'smg', 120, -1.3]]), until: () => count('ch12') === 0 },
          {
            checkpoint: true,
            text: 'Stop Dario Castellan before his boat leaves', at: foeAt('dario'), timed: 150, late: 'The boat is gone, and Dario with it.',
            enter: () => { gang('dario', [[P.marina.x, P.marina.z - 4, 'rifle', 420, -1.3]], { hold: true }); this.speak([`${DARIO}: “You should have stayed a delivery boy, friend.”`], 0.2); },
            until: () => !F.list.some((f) => f.tag === 'dario' && !f.dead),
          },
        ],
      },
    ];
  }
}
