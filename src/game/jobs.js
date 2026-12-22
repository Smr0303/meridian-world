import * as THREE from 'three';
import { AIRPORT, LIGHTHOUSE, OBSERVATORY, TOWER, LAKE, CURB, STATIONS, FOUNTAIN } from '../world/layout.js';
import { Person } from '../entities/person.js';
import { randomLook } from '../entities/character.js';
import { hdr, rng } from '../core/util.js';
import { Cutscene } from './cutscene.js';
import { Medals } from './medals.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const money = (n) => '$' + n.toLocaleString('en-US');
const TILLS = 4000, VAULT = 15000;
const REPLAY = 0.25; // a replay pays this share of the first time
const SAL = 'Sal', OKORO = 'Mrs Okoro', TESS = 'Tess', RUIZ = 'Coach Ruiz', OKAFOR = 'Okafor', VOICE = 'A voice on the phone', VALE = 'Mr Vale';

/**
 * Paid work, none of it honest. Each job is a list of steps; a step names what to do, where,
 * and how to tell that it is done. The bank is a job you can start any time you walk in armed.
 *
 * This is also what runs every mission, story chapters and heists included. A mission may carry:
 * `intro` and `outro` lines, played as short scenes (cutscene.js); `shot` ({ at, look }) for the
 * opening shot; `par`, the seconds for a gold time (medals.js); steps marked `checkpoint: true`,
 * where Y starts again after a failure; `resume(j, k)`, called on such a restart after `begin(j)`
 * and after the player has been put back where they were when the checkpoint was reached (in a
 * vehicle of the same kind), to set up whatever else step k needs; and steps marked `hot: true`,
 * whose restart brings back the police as they were.
 */
export class Jobs {
  constructor(game) {
    const g = (this.g = game), P = g.world.places;
    this.active = null;
    this.step = 0;
    this.clock = 0;
    this.timing = 0;
    this.loot = 0; // money taken that the police would like back
    this.done = {};
    this.heist = null;
    this.robbed = -1; // the day the tills were last emptied
    this.guardDay = 0;
    this.prog = null; // { label, k } for the bar on screen
    this.known = new Map(); // every mission started, by id, so a passed one can be replayed
    this.check = null; // the last checkpoint reached in the mission running now
    this.again = null; // after a failure, what Y would restart: { j, check, why, until, replay }
    this.replaying = false;
    this.resumed = false;
    this.restart = null; // 'checkpoint' or 'start' while a mission runs that Y began again
    this.cut = g.cut = new Cutscene(g);
    this.medals = g.medals = new Medals(g);
    this.list = this.build(P);
    // a column of light marks where each job starts, and one more marks where to go next
    const col = new THREE.CylinderGeometry(1.3, 1.3, 26, 18, 1, true).translate(0, 13, 0);
    const beam = (color) => {
      const m = new THREE.Mesh(col, new THREE.MeshBasicMaterial({ color: hdr(color, 1.5), transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      m.userData.noAO = true;
      g.world.scene.add(m);
      return m;
    };
    for (const j of this.list) {
      j.beam = beam(0xffc23a);
      j.beam.position.copy(j.at);
      g.world.spots.push({
        pos: j.at, r: 2.6, first: true, when: () => !this.active && !this.cab && !g.heat.level,
        label: () => `Start: ${j.name} · pays ${money(j.pay)}${this.done[j.id] ? ' · done before' : ''}`,
        act: () => this.start(j),
      });
    }
    this.goal = beam(0x49e0ff);
    this.goal.visible = false;
    this.guard();
    this.hide(P);
    // taxi work: somebody waiting at a kerb, shown until they get in
    this.r = rng(555);
    this.cab = null;
    this.cabBest = 0;
    this.fare = new Person(g.world, randomLook(this.r));
    this.fare.c.root.visible = false;
    // Y: after a failure, start again from the last checkpoint
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyY' || e.repeat || e.metaKey || e.ctrlKey || !this.again) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (g.cheats?.open || g.phone?.open || g.hud.sheetOpen) return;
      if (this.retry()) e.preventDefault();
    });
  }

  // ---------------------------------------------------------------- hidden packages
  /** Gold packages, tucked into corners of both cities. */
  hide(P) {
    const g = this.g, ph = g.world.physics;
    const at = [
      [P.pierEnd.x, P.pierEnd.z - 3, P.pierEnd.y], [P.observatory.x + 4, P.observatory.z + 3, P.observatory.y], [P.terrace.x + 5, P.terrace.z - 3, P.terrace.y], [P.deck.x + 3, P.deck.z + 3, P.deck.y],
      [P.lakeBench.x + 3, P.lakeBench.z + 2, P.lakeBench.y], [LIGHTHOUSE.x + 9, LIGHTHOUSE.z - 4], [522, 62], [-105, -190], [-116, 246], [P.hospitalFront.x + 22, P.hospitalFront.z + 2],
      [P.city2Center.x + 6, P.city2Center.z + 5], [P.stripB.x, P.stripB.z + 9], [P.marina.x, P.marina.z - 5, P.marina.y], [-1400, 60], [P.bridgeB.x - 40, P.bridgeB.z + 9],
      [-300, 352], [-40, -500], [271, -112], [STATIONS[0].platform.x + 6, STATIONS[0].platform.z, STATIONS[0].platform.y], [325, 215], [-352, 66], [47, 84], [-330, -200], [FOUNTAIN.x + 5, FOUNTAIN.z + 5], [P.vault.inside.x - 4, P.vault.inside.z, 0.3],
    ];
    const geo = new THREE.OctahedronGeometry(0.3), mat = new THREE.MeshBasicMaterial({ color: hdr(0xffc23a, 2.2) });
    this.packs = at.map(([x, z, hint], i) => {
      // step off anything solid that happens to stand there
      let px = x, pz = z, y = ph.groundAt(px, pz, (hint ?? ph.h(px, pz)) + 1);
      for (let k = 1; k < 24 && ph.query(px - 0.4, pz - 0.4, px + 0.4, pz + 0.4).some((b) => b.y0 < y + 1.5 && b.y1 > y + 0.4); k++) {
        px = x + Math.cos(k * 2.4) * k * 0.5;
        pz = z + Math.sin(k * 2.4) * k * 0.5;
        y = ph.groundAt(px, pz, (hint ?? ph.h(px, pz)) + 1);
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(px, y + 0.8, pz);
      mesh.userData.noAO = true;
      g.world.scene.add(mesh);
      return { i, mesh, y: y + 0.8, found: false };
    });
  }

  gatherPacks(t) {
    const g = this.g, p = g.player.pos;
    for (const k of this.packs) {
      if (k.found) continue;
      const m = k.mesh.position;
      if (Math.abs(m.x - p.x) > 60 || Math.abs(m.z - p.z) > 60) continue;
      k.mesh.rotation.y = t * 2;
      m.y = k.y + Math.sin(t * 2.4 + k.i) * 0.1;
      if (g.vehicle || Math.hypot(m.x - p.x, m.z - p.z) > 1.3 || Math.abs(k.y - 0.8 - p.y) > 2) continue;
      k.found = true;
      k.mesh.visible = false;
      const n = this.packs.filter((o) => o.found).length, all = n === this.packs.length;
      g.life.money += all ? 25300 : 300;
      if (n % 5 === 0) g.life.armor = 100;
      g.audio.chime(true);
      g.hud.banner(all ? 'Every package found' : `Package ${n} of ${this.packs.length}`, all ? '+ $25,000' : n % 5 === 0 ? '+ $300 · a fresh vest' : '+ $300');
    }
  }

  // ---------------------------------------------------------------- taxi fares
  /** Is this a cab? Yellow saloons taken off the road are. */
  isCab(v) {
    return !!v && v.style === 'sedan' && v.color === 0xf2c230;
  }

  /** A kerb somewhere between `min` and `max` metres from (x, z). */
  kerb(x, z, min, max) {
    const loops = this.g.world.walkLoops.filter((l) => !l.park && l.y < 1), r = this.r;
    for (let k = 0; k < 60; k++) {
      const loop = loops[r.int(0, loops.length - 1)], p = loop.pts[r.int(0, loop.pts.length - 1)];
      const d = Math.hypot(p.x - x, p.z - z);
      if (d >= min && d <= max) return V(p.x, loop.y, p.z);
    }
    return null;
  }

  toggleCab() {
    const g = this.g;
    if (this.cab) return this.endCab('Off duty.');
    if (this.active) return g.hud.toast('Finish the job you are on first.');
    this.cab = { stage: 'find', n: 0, earned: 0, at: null, t: 0, pay: 0 };
    this.nextFare();
    g.hud.toast('On duty. Stop beside the fare, then get them there before the clock runs out.');
  }

  nextFare() {
    const g = this.g, c = this.cab, P = g.focusPos;
    c.at = this.kerb(P.x, P.z, 110, 420) || this.kerb(P.x, P.z, 40, 900);
    if (!c.at) return this.endCab('Nobody wants a cab.');
    c.stage = 'find';
    const f = this.fare;
    f.restore();
    Object.assign(f, { x: c.at.x, y: c.at.y, z: c.at.z, yaw: Math.atan2(P.x - c.at.x, P.z - c.at.z) });
    f.c.root.position.copy(c.at);
    f.c.root.rotation.set(0, f.yaw, 0);
    f.c.root.visible = true;
  }

  endCab(text) {
    const c = this.cab;
    if (!c) return;
    this.cab = null;
    this.fare.c.root.visible = false;
    if (c.earned > this.cabBest) this.cabBest = c.earned;
    this.g.hud.toast(c.n ? `${text} ${c.n} fare${c.n > 1 ? 's' : ''}, ${money(c.earned)} earned.` : text);
  }

  updateCab(dt) {
    const g = this.g, c = this.cab, v = g.vehicle;
    if (!this.isCab(v)) return this.endCab('You left the cab.');
    const d = flat(v.pos, c.at), slow = v.kmh < 9;
    this.fare.c.update(dt, 0, 'walk');
    if (c.stage === 'find') {
      this.text = 'Pick up the fare';
      if (d < 9 && slow) {
        const to = this.kerb(c.at.x, c.at.z, 260, 800) || this.kerb(c.at.x, c.at.z, 120, 1600);
        if (!to) return this.endCab('Nowhere to take them.');
        const far = flat(c.at, to);
        Object.assign(c, { stage: 'drop', at: to, t: far / 8.5 + 22, pay: Math.round(far * 0.55 + 25) });
        this.fare.c.root.visible = false;
        g.audio.chime();
        g.hud.toast(`“${Math.round(far)} metres, and I am late.”`);
      }
    } else {
      c.t -= dt;
      this.text = 'Drop the fare off';
      this.sub = `${Math.floor(c.t / 60)}:${String(Math.max(0, Math.floor(c.t % 60))).padStart(2, '0')} · `;
      if (c.t <= 0) {
        g.hud.toast('“Forget it. I will walk.” No fare.');
        return this.nextFare();
      }
      if (d < 10 && slow) {
        const tip = Math.round(c.t * 2.5), streak = ++c.n % 5 === 0 ? 500 : 0, sum = c.pay + tip + streak;
        c.earned += sum;
        g.life.money += sum;
        g.audio.chime(true);
        g.hud.toast(`Fare ${money(c.pay)} · tip ${money(tip)}${streak ? ' · five in a row ' + money(streak) : ''}`);
        return this.nextFare();
      }
    }
    this.target = c.at;
    this.sub += d > 9 ? Math.round(d) + ' m' : 'stop here';
    this.goal.position.copy(c.at); // the coach draws the marker
    this.goal.scale.setScalar(1);
  }

  // ---------------------------------------------------------------- the jobs
  build(P) {
    const g = this.g;
    const inCar = (c) => g.vehicle === c;
    const race = [[0, -130], [-260, -130], [-260, 130], [-260, 260], [0, 260], [260, 260], [260, 0], [136, 0]].map(([x, z]) => V(x, 0.2, z));
    const rings = [V(LIGHTHOUSE.x, 95, LIGHTHOUSE.z), V(LAKE.x, 90, LAKE.z), V(OBSERVATORY.x, 170, OBSERVATORY.z), V(TOWER.x + 60, 190, TOWER.z)];
    return [
      {
        id: 'wheels', name: 'Hot Wheels', pay: 1500, at: V(P.fuel.x + 12, CURB, P.fuel.z - 6),
        brief: 'A buyer wants a red Vento S. There is one outside the Galleria.',
        intro: [`${SAL}: “Red Vento S, parked outside the Galleria. The owner thinks it is safe there.”`, `${SAL}: “Bring it to the Fuel & Go pumps without a scratch, and with nobody following.”`],
        outro: [`${SAL}: “Not a scratch on her. Pleasure doing business.”`],
        shot: { at: V(250, 9, -60), look: V(273, 1, -30) }, par: 110,
        begin: (j) => { j.car = g.fleet.add(273, -30, 0, { style: 'super', color: 0xb3261e }); j.car.job = true; },
        end: (j) => { if (j.car) { j.car.job = false; if (g.vehicle !== j.car) g.fleet.remove(j.car); j.car = null; } },
        lost: (j) => (j.car.wrecked || j.car.burn > 0) && 'The car is a wreck.',
        fails: 'the red Vento S is wrecked',
        steps: [
          { text: 'Steal the red Vento S parked outside the Galleria: walk up and press E', at: (j) => j.car.pos, until: (j) => inCar(j.car), then: () => { g.heat.alarm(2); g.hud.toast('The owner has seen you. Go.'); } },
          { text: 'Drive it to the Fuel & Go station on the east side and stop by the pumps', at: () => P.fuel, until: (j) => inCar(j.car) && flat(j.car.pos, P.fuel) < 7 && j.car.kmh < 12 },
          { text: 'Lose the police before you hand it over: get out of their sight until the stars go out', at: () => null, skip: () => !g.heat.level, until: () => !g.heat.level },
        ],
      },
      {
        id: 'sweep', name: 'Clean Sweep', pay: 2000, at: V(-65, CURB, 139.5),
        brief: 'A crew has taken over the harbour market. The stallholders will pay to have it back.',
        intro: [`${OKORO}: “Seven of them, sitting on our market as if they paid the rent.”`, `${OKORO}: “Every stall on the harbour will chip in if they are gone by tonight.”`],
        outro: [`${OKORO}: “Fruit is free for you this week. Next week, we will see.”`],
        shot: { at: V(-40, 12, 172), look: V(-65, 1, 205) }, par: 100,
        begin: () => {
          const spots = [[-95, 195, 'smg'], [-78, 197, 'pistol'], [-62, 193, 'pistol'], [-46, 196, 'smg'], [-34, 194, 'pistol'], [-70, 226, 'pistol'], [-52, 228, 'rifle']];
          for (const [x, z, weapon] of spots) g.foes.spawn(x, CURB, z, Math.PI, { weapon, hp: weapon === 'pistol' ? 100 : 130, tag: 'sweep', calm: true });
        },
        end: () => g.foes.clear('sweep'),
        tick: () => { if (flat(g.focusPos, V(-65, 0, 205)) < 46) g.foes.rouse('sweep'); },
        steps: [
          { text: () => `Kill the gang in the Harbor Market, south of the park: ${g.foes.count('sweep')} left`, at: () => { const f = g.foes.list.find((o) => o.tag === 'sweep' && !o.dead); return f ? V(f.x, f.y, f.z) : null; }, until: () => g.foes.count('sweep') === 0 },
        ],
      },
      {
        id: 'race', name: 'Fast Money', pay: 1200, at: V(P.towerDoor.x - 9, CURB, P.towerDoor.z + 6),
        brief: 'Eight corners of the city in two minutes. Bring something quick.',
        intro: [`${TESS}: “Eight corners, two minutes, and no excuses about traffic.”`, `${TESS}: “A ring of light marks each corner. Miss one and you are talking to me about money.”`],
        outro: [`${TESS}: “Under the clock. I bet against you, and I am glad I lost.”`],
        par: 95,
        steps: [
          { text: 'Get into a car: walk up to one and press E', at: () => this.carNear(), until: () => !!g.vehicle && g.vehicle === g.car },
          ...race.map((p, i) => ({ text: `Drive through checkpoint ${i + 1} of ${race.length}`, at: () => p, timed: i === 0 ? 120 : 0, until: () => !!g.vehicle && g.vehicle === g.car && flat(g.focusPos, p) < 14 })),
        ],
      },
      {
        id: 'fight', name: 'Fight Night', pay: 900, at: V(P.gym.x, CURB, P.gym.z),
        brief: 'Three men outside the gym think they can take you. Fists only: draw a gun and it is off.',
        intro: [`${RUIZ}: “Three of them, one at a time, out here where the cameras cannot see.”`, `${RUIZ}: “Fists only. Pull a gun and you are the one they talk about.”`],
        outro: [`${RUIZ}: “Three for three. Come back when your hands stop shaking.”`],
        par: 70,
        begin: () => g.combat.draw(false),
        end: () => g.foes.clear('ring'),
        lost: () => g.combat.drawn && 'You pulled a gun. Nobody pays for that.',
        fails: 'you draw a gun',
        steps: [0, 1, 2].map((k) => ({
          checkpoint: k > 0,
          text: `Round ${k + 1} of 3: knock him down with your fists (F or click)`, at: () => { const f = g.foes.list.find((o) => o.tag === 'ring' && !o.dead); return f ? V(f.x, f.y, f.z) : null; },
          enter: () => { g.foes.clear('ring'); g.foes.spawn(P.gym.x + 7, CURB, P.gym.z - 1 + k, -Math.PI / 2, { weapon: 'fists', hp: 110 + k * 45, punch: 7 + k * 2, tag: 'ring' }); },
          until: () => !g.foes.list.some((o) => o.tag === 'ring' && !o.fall && !o.dead),
        })),
      },
      {
        id: 'air', name: 'Air Mail', pay: 2500, at: V(AIRPORT.plane.x - 12, 0.2, AIRPORT.plane.z - 12),
        brief: 'Four drops from the air, then put her back on the runway in one piece.',
        intro: [`${OKAFOR}: “Four drops, four rings of light in the sky. Fly through each one and the parcel lands where it should.”`, `${OKAFOR}: “Then put her down on the runway. Gently. She is older than both of us.”`],
        outro: [`${OKAFOR}: “Not a bad landing. I have seen worse from people with a licence.”`],
        par: 170,
        steps: [
          { text: 'Get into your plane on the private stand at the airport: walk up and press E', at: () => g.plane.pos, until: () => g.vehicle === g.plane },
          ...rings.map((p, i) => ({ text: `Fly through drop ${i + 1} of ${rings.length}: the ring of light in the sky`, at: () => p, high: true, until: () => g.vehicle === g.plane && g.plane.pos.distanceTo(p) < 60 })),
          { text: 'Land on the runway at Meridian International and come to a stop', at: () => V(AIRPORT.runway.x0 + 120, 0.2, AIRPORT.runway.z), until: () => g.vehicle === g.plane && !g.plane.airborne && g.plane.v < 3 && g.plane.pos.x > AIRPORT.x0 },
        ],
      },
      {
        id: 'frenzy', name: 'Kill Frenzy', pay: 2500, at: V(47, CURB, 78),
        brief: 'The Harbor crew want you gone. Twelve of them in two minutes, and they come to you.',
        intro: [`${VOICE}: “The Harbor crew have your name. Twelve of them are on their way to you.”`, `${VOICE}: “Two minutes. Put every one of them down before they work out how.”`],
        outro: [`${VOICE}: “Twelve. The Harbor crew will be quiet for a while.”`],
        par: 75,
        begin: (j) => { j.kills = 0; j.next = 0; },
        end: () => g.foes.clear('frenzy'),
        tick: (j) => {
          const ph = g.world.physics, P = g.player.pos;
          for (const f of [...g.foes.list]) {
            if (f.tag !== 'frenzy' || !f.dead) continue;
            if (!f.counted) { f.counted = true; j.kills++; }
            if (f.gone > 5) g.foes.retire(f);
          }
          if (g.time < j.next || g.foes.list.filter((f) => f.tag === 'frenzy' && !f.dead).length >= 4) return;
          j.next = g.time + 1.2;
          const a = Math.random() * 6.283, d = 18 + Math.random() * 12, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, y = ph.groundAt(x, z, P.y + 0.6, 0.6);
          if (Math.abs(y - P.y) > 2 || ph.query(x - 0.5, z - 0.5, x + 0.5, z + 0.5).some((b) => b.y0 < y + 1.7 && b.y1 > y + 0.5)) return;
          const f = g.foes.spawn(x, y, z, a + Math.PI, { weapon: Math.random() < 0.3 ? 'smg' : 'pistol', hp: 90, tag: 'frenzy' });
          if (f) f.counted = false;
        },
        steps: [{ text: (j) => `Kill the Harbor crew as they come for you: ${j.kills} of 12`, at: () => { const f = g.foes.list.find((o) => o.tag === 'frenzy' && !o.dead); return f ? V(f.x, f.y, f.z) : null; }, timed: 120, until: (j) => j.kills >= 12 }],
      },
      {
        id: 'water', name: 'Blue Water', pay: 2200, at: V(P.pierEnd.x, P.pierEnd.y, P.pierEnd.z - 14),
        brief: 'A parcel has to be in Marisol before anyone asks about it. Take a speedboat from the pier.',
        intro: [`${SAL}: “A parcel has to be in Marisol before anybody asks what is in it.”`, `${SAL}: “Speedboat from the end of the pier, straight across to the marina. The clock is not my idea.”`],
        outro: [`${SAL}: “Delivered, and nobody asked. That is the whole job.”`],
        par: 80,
        steps: [
          { text: 'Get into a speedboat at the end of the harbour pier: walk up and press E', at: () => { const b = g.fleet.rides.find((r) => r.kind === 'boat'); return b ? b.pos : null; }, until: () => !!g.vehicle && g.vehicle.kind === 'boat' },
          { text: 'Take the boat west across the water to the marina at Marisol', at: () => V(P.marinaBerths[0].x, -2, P.marinaBerths[0].z + 14), timed: 110, until: () => !!g.vehicle && g.vehicle.kind === 'boat' && flat(g.vehicle.pos, P.marinaBerths[0]) < 34 },
        ],
      },
      {
        id: 'wanted', name: 'Most Wanted', pay: 5000, at: V(P.policeFront.x + 16, CURB, P.policeFront.z + 4),
        brief: 'Somebody is paying to see the police embarrassed. Hold out at four stars for ninety seconds.',
        intro: [`${VALE}: “I have a bet with a police captain. I say you can stay ahead of four stars.”`, `${VALE}: “Ninety seconds of it. Keep moving, and do not let them lose interest.”`],
        outro: [`${VALE}: “The captain is buying dinner. So am I, it seems.”`],
        begin: () => g.heat.alarm(4),
        lost: () => g.heat.level < 4 && 'You let them lose you.',
        fails: 'the heat drops below four stars',
        steps: [{ text: 'Stay alive with four stars until the clock runs out: keep moving', at: () => null, timed: -90, until: () => false }],
      },
    ];
  }

  /** Where the nearest car to get into is, for steps that ask for one. */
  carNear() {
    return this.g.guide?.carNear?.() || null;
  }

  /**
   * Run a mission. `o.replay` plays a passed one again for a smaller fee, without moving the story
   * on; `o.from` is a checkpoint to restart at (see `retry`).
   */
  start(j, o = {}) {
    const g = this.g;
    if (this.active) return;
    this.active = j;
    this.step = -1;
    this.clock = 0;
    this.timing = 0; // 1 a clock that must not run out, -1 one to outlast, 0 none
    this.check = null;
    this.again = null;
    this.replaying = !!o.replay;
    this.resumed = !!o.from; // the first checkpoint mark is the one restarted at: no need to announce it
    this.restart = o.from ? 'checkpoint' : o.quiet ? 'start' : null; // for the coach: a short call-out instead of the briefing card
    if (j.id) this.known.set(j.id, j);
    j.begin?.(j);
    this.medals.begin(j);
    if (o.from) return this.resume(j, o.from);
    this.next();
    if (!this.active) return; // it was over before it began
    // the opening scene: always for the story and for replays, the first time for anything else
    const first = j.story || o.replay || !this.done[j.id];
    if (first && !o.quiet && this.cut.play(j, 'intro')) return;
    g.audio.chime(true); // the coach shows the briefing card
  }

  /** Carry on from checkpoint `c` of a mission just begun again. */
  resume(j, c) {
    const g = this.g, k = c.k, s = j.steps[k];
    j.resume?.(j, k);
    if (s.hot && c.heat) g.heat.alarm(c.heat);
    // a clock that was running across steps carries on from where it stood
    if (!s.timed && c.timing) { this.clock = c.clock; this.timing = c.timing; }
    if (c.armed && g.combat.owned?.[c.armed]) { try { g.combat.select(c.armed); } catch { /* the gun has gone since: carry on bare-handed */ } }
    this.step = k - 1;
    this.next();
    g.audio.chime(true);
  }

  next() {
    const j = this.active;
    this.step++;
    while (this.step < j.steps.length && j.steps[this.step].skip?.(j)) this.step++;
    if (this.step >= j.steps.length) return this.finish();
    const s = j.steps[this.step];
    // a step with a time of its own starts the clock afresh; `untimed` stops it; otherwise it runs on
    if (s.timed) { this.clock = Math.abs(s.timed); this.timing = s.timed < 0 ? -1 : 1; }
    else if (s.untimed) this.timing = 0;
    s.enter?.(j);
    if (s.checkpoint && this.step > 0 && this.active === j) this.mark(j, this.step);
  }

  /** Remember how things stand at a checkpoint, so a failure later can start again from here. */
  mark(j, k) {
    const g = this.g, v = g.vehicle, C = g.combat;
    let ride = null;
    if (v && g.fleet.cars.includes(v)) ride = { kind: 'car', it: v, style: v.style, color: v.color };
    else if (v && (v.kind === 'boat' || v.kind === 'heli')) ride = { kind: v.kind, it: v };
    const p = v && ride ? v.pos : g.player.pos;
    const fresh = !this.check || this.check.j !== j || this.check.k !== k;
    this.check = { j, k, x: p.x, y: p.y, z: p.z, yaw: v && ride ? v.yaw : g.player.yaw, ride, clock: this.clock, timing: this.timing, heat: g.heat.level, loot: this.loot, armed: C.drawn ? C.slot : null };
    if (fresh && !this.resumed) g.hud.toast(this.told ? 'Checkpoint.' : 'Checkpoint. If this goes wrong, Y starts again from here.');
    this.told = true;
    this.resumed = false;
  }

  finish() {
    const g = this.g, j = this.active, replay = this.replaying;
    j.end?.(j);
    this.active = null;
    this.replaying = false;
    this.check = null;
    const first = !this.done[j.id];
    this.done[j.id] = true;
    const pay = replay ? Math.round(((j.pay || 0) * REPLAY) / 50) * 50 : j.pay || 0;
    g.life.money += pay;
    g.life.add('mood', 15);
    this.medals.finish(j, { pay: pay || j.take || 0, replay });
    if (!replay) j.after?.(j);
    if (j.story || replay || first) this.cut.queueOutro(j);
  }

  /** Call off whatever is running. */
  fail(why) {
    const g = this.g, j = this.active;
    this.heist = null;
    this.prog = null;
    this.endCab('Off duty.');
    if (!j) return;
    if (this.cut.playing?.j === j) this.cut.stop();
    j.end?.(j);
    this.active = null;
    const replay = this.replaying, check = this.check && this.check.j === j ? this.check : null;
    this.replaying = false;
    this.check = null;
    this.medals.end();
    // what Y would start again: from the last checkpoint, or from the start if it has a place to start from
    this.again = check || this.startOf(j) ? { j, check, why, until: g.time + 90, replay } : null;
    this.failed = { j, why, t: g.time, again: this.again }; // the coach shows the card: why, and how to go again
    if (!replay) j.failed?.(j, why);
  }

  /** Where a mission can be started again from scratch, or null if it cannot be. */
  startOf(j) {
    if (j.friend || j.noRetry) return null;
    const h = j.h ? j.h.plan : null, at = h || j.at;
    if (!at) return null;
    if (!(j.story || j.h || this.list.includes(j) || j.retry || j.steps.some((s) => s.checkpoint))) return null;
    return { x: at.x, y: at.y, z: at.z, yaw: this.g.player.yaw };
  }

  /** Y after a failure: fade out, put things back as they were at the last checkpoint (or the start), and go again. */
  retry() {
    const g = this.g, a = this.again;
    if (!a || this.active || this.cab || g.life.busy || g.combat.dead || g.state !== 'play' || g.time > a.until) return false;
    this.again = null;
    const j = a.j, c = a.check, start = c ? null : this.startOf(j);
    g.life.scene('Again', c ? `${j.name} · from the checkpoint` : `${j.name} · from the start`, 0, () => {
      g.heat.reset();
      g.life.health = 100;
      if (c) {
        // what was taken before the checkpoint is still yours to get away with, even if the police took it off you
        if (c.loot) { if (/arrest/i.test(a.why)) g.life.money += c.loot; this.loot = c.loot; }
        this.restore(c);
      } else this.put(start);
      g.rig.snap(g.focus());
      if (j.h && j.way) g.heists.start(j.h, j.way, { replay: a.replay, from: c, quiet: true, take: j.take });
      else this.start(j, { replay: a.replay, from: c, quiet: true });
    });
    return true;
  }

  /** Put the player at a place on foot, out of whatever they were in. */
  put(at) {
    const g = this.g;
    if (g.vehicle) g.eject();
    g.player.teleport(at.x, at.z, at.yaw ?? g.player.yaw, at.y);
  }

  /** Back where a checkpoint was reached: on foot, or in the car, boat or helicopter you were in. */
  restore(c) {
    const g = this.g, r = c.ride;
    if (g.vehicle) g.eject();
    if (!r) return g.player.teleport(c.x, c.z, c.yaw, c.y);
    if (r.kind === 'car') {
      let car = r.it;
      if (!g.fleet.cars.includes(car) || car.wrecked || car.burn > 0) car = g.fleet.add(c.x, c.z, c.yaw, { style: r.style, color: r.color });
      else {
        car.pos.set(c.x, 0, c.z);
        car.yaw = c.yaw;
        car.vx = car.vz = car.speed = car.spin = 0;
        car.mend?.();
        car.place();
      }
      g.player.teleport(c.x, c.z, c.yaw);
      g.drive(car);
    } else this.board(r.kind, c, r.it);
  }

  /**
   * Put the player in a boat or a helicopter, ready to go: `it`, or the nearest one of that kind,
   * set down at `at` ({ x, z, yaw }) or, without it, at its own berth or pad.
   */
  board(kind, at = null, it = null) {
    const g = this.g, me = at || g.player.pos;
    if (!it || !g.fleet.rides.includes(it)) {
      let bd = Infinity;
      for (const r of g.fleet.rides) if (r.kind === kind) { const d = flat(r.home, me); if (d < bd) { bd = d; it = r; } }
    }
    if (!it) return null;
    if (g.vehicle) g.eject();
    const home = it.home;
    if (at) it.home = { x: at.x, z: at.z, yaw: at.yaw ?? home.yaw };
    it.reset();
    it.home = home;
    g.player.teleport(it.pos.x, it.pos.z, it.yaw);
    g.enter(it, it.seat, it.pose);
    return it;
  }

  /** Play a passed mission again, from where it starts. */
  replay(e) {
    const g = this.g;
    if (this.active || this.cab || g.heat.level || g.life.busy || g.combat.dead) {
      g.hud.toast('Finish what you are doing first. Replays start when the police have lost you.');
      return false;
    }
    const j = e.j, start = e.h ? { x: e.h.plan.x, y: e.h.plan.y, z: e.h.plan.z } : this.startOf(j) || (j.at && { x: j.at.x, y: j.at.y, z: j.at.z });
    if (!start) return false;
    this.again = null;
    g.life.scene('Replay', e.name, 0, () => {
      this.put(start);
      g.rig.snap(g.focus());
    }).then(() => {
      if (this.active) return;
      if (e.h) g.heists.start(e.h, e.way, { replay: true });
      else this.start(j, { replay: true });
    });
    return true;
  }

  /** The police have given up on you: what you took is yours. */
  escaped() {
    if (this.loot) this.g.hud.banner('Clean away', `${money(this.loot)} is yours to keep`);
    this.loot = 0;
    this.heist = null;
  }

  // ---------------------------------------------------------------- the bank
  /** Put the guard on the door, if there is not one already. */
  guard() {
    const g = this.g, P = g.world.places;
    if (g.foes.list.some((f) => f.tag === 'bank')) return;
    g.foes.spawn(P.bankGuard.pos.x, P.bankGuard.pos.y, P.bankGuard.pos.z, P.bankGuard.yaw, { kind: 'guard', weapon: 'pistol', hp: 140, tag: 'bank', calm: true, hold: true });
  }

  tillLabel() {
    const g = this.g;
    if (this.robbed === g.sky.day) return 'The tills are empty until tomorrow';
    if (this.heist) return 'Stay here while they fill the bag';
    return g.combat.armed ? 'Hold up the bank' : 'Draw a gun to hold up the bank';
  }

  holdUp() {
    const g = this.g, P = g.world.places;
    if (this.heist || this.robbed === g.sky.day) return;
    if (!g.combat.armed) return g.hud.toast('Nobody hands money to empty hands. Press 2 to draw a pistol.');
    this.heist = { t: 0, drill: 0, tills: false };
    this.robbed = g.sky.day;
    g.heat.alarm(3);
    g.foes.rouse('bank');
    g.npcs.alarm(P.bankCounter.x, P.bankCounter.z, 22);
    g.hud.toast('The alarm is ringing. Stay at the counter while they fill the bag.');
  }

  vaultLabel() {
    return this.heist ? 'Drill the vault lock · stay close' : 'The vault. It will not open for asking.';
  }

  drill() {
    if (!this.heist) return this.g.hud.toast('Hold up the tellers first, or bring a rocket.');
    this.heist.drilling = true;
  }

  /** Called for every explosion: one close enough takes the vault door off its lock. */
  blastAt(x, y, z) {
    const vault = this.g.world.places.vault;
    if (!vault.open && Math.hypot(x - vault.at.x, z - vault.at.z) < 5 && y < 6) this.crack();
  }

  crack() {
    const g = this.g, vault = g.world.places.vault;
    vault.open = true;
    vault.shut.off = true;
    this.heist ||= { t: 0, drill: 0, tills: true };
    this.heist.vault = 0;
    this.robbed = g.sky.day;
    g.heat.alarm(4);
    g.foes.rouse('bank');
    g.hud.toast('The vault is open. Get inside and fill your bag.');
    g.audio.chime(true);
  }

  updateBank(dt) {
    const g = this.g, P = g.world.places, vault = P.vault, h = this.heist, p = g.player.pos;
    // the door swings when it is opened, and is shut again overnight
    const want = vault.open ? vault.yaw - 1.9 : vault.yaw;
    vault.door.rotation.y += (want - vault.door.rotation.y) * (1 - Math.exp(-3 * dt));
    if (vault.open && !h && g.sky.day !== this.robbed && flat(p, vault.at) > 80) { vault.open = false; vault.shut.off = false; }
    if (g.sky.day !== this.guardDay && flat(p, P.bankCounter) > 90) { this.guardDay = g.sky.day; this.guard(); }
    this.prog = null;
    if (!h || g.vehicle) return;
    if (!h.tills) {
      if (flat(p, P.bankCounter) < 4.2) h.t += dt;
      this.prog = { label: 'Filling the bag', k: h.t / 9 };
      if (h.t >= 9) {
        h.tills = true;
        this.take(TILLS, 'from the tills. The vault is through the gap on the right: drill it, or use a rocket.');
      }
    } else if (!vault.open && h.drilling) {
      if (flat(p, vault.at) < 3.4) h.drill += dt;
      else h.drilling = false;
      this.prog = { label: 'Drilling the lock', k: h.drill / 18 };
      if (h.drill >= 18) this.crack();
    } else if (vault.open && h.vault !== undefined && h.vault < 1) {
      if (flat(p, vault.inside) < 4.5) h.vault += dt / 5;
      this.prog = { label: 'Emptying the vault', k: h.vault };
      if (h.vault >= 1) this.take(VAULT, 'from the vault. Now get away with it.');
    }
  }

  take(sum, text) {
    const g = this.g;
    this.loot += sum;
    g.life.money += sum;
    g.hud.toast(`${money(sum)} ${text}`);
    g.audio.chime(true);
  }

  // ---------------------------------------------------------------- every frame
  update(dt, t) {
    const g = this.g, j = this.active;
    this.cut.update(dt);
    this.medals.update(dt);
    if (this.again && (g.time > this.again.until || j)) this.again = null;
    this.updateBank(dt);
    this.gatherPacks(t);
    const idle = !j && !g.heat.level && !this.cab;
    for (const m of this.list) {
      m.beam.visible = idle;
      m.beam.material.opacity = 0.16 + Math.sin(t * 2.2) * 0.05;
    }
    this.goal.visible = false;
    this.target = null;
    this.text = null;
    this.sub = '';
    if (this.cab && !g.life.busy) return this.updateCab(dt);
    if (!j || g.life.busy) return;
    const why = j.lost?.(j);
    if (why) return this.fail(why);
    j.tick?.(j, dt);
    const s = j.steps[this.step];
    if (s.until(j, dt)) {
      s.then?.(j);
      g.audio.chime();
      return this.next();
    }
    // a clock counts down: at zero a race is lost, a hold-out is won
    if (this.timing) {
      this.clock -= dt;
      if (this.clock <= 0) return this.timing < 0 ? this.finish() : this.fail(s.late || 'Out of time.');
      this.sub = `${Math.floor(this.clock / 60)}:${String(Math.floor(this.clock % 60)).padStart(2, '0')}`;
    }
    this.text = typeof s.text === 'function' ? s.text(j) : s.text;
    const at = s.at(j);
    if (!at) return;
    this.target = at;
    const d = Math.round(g.focusPos.distanceTo(at));
    this.sub = (this.sub ? this.sub + ' · ' : '') + (d > 9 ? d + ' m' : '');
    // the coach draws the one marker for the place; this column stays as it was made, unseen
    this.goal.position.set(at.x, s.high ? at.y - 13 : at.y, at.z);
    this.goal.scale.setScalar(s.high ? 3 : 1);
  }
}
