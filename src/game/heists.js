import * as THREE from 'three';
import { LIGHTHOUSE } from '../world/layout.js';
import { freeSpot, lightColumn } from './storykit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const TEAL = 0x3fe0c8, REST = 3; // days before the same place can be hit again
const ODILE = 'Odile', NOOR = 'Noor'; // Odile buys what you take and knows where it is kept; Noor works customs

/**
 * The big scores. Each is planned at a marked place, where two lights stand for two ways of
 * doing it; the friends who are with you when you choose each bring something; and the take
 * stays hot, like bank money, until the police have lost you.
 */
export class Heists {
  constructor(game, story) {
    const g = (this.g = game), w = g.world;
    this.story = story;
    this.done = {}; // how many times each has been pulled off
    this.last = {}; // the day each was last hit
    this.list = this.build();
    for (const h of this.list) {
      // a restart part-way through: whatever the earlier steps set off (the alarm, the guards) happens again,
      // unless it is the getaway, where the police come back as they were instead
      for (const way of h.ways) way.resume ||= (j, k) => { if (k < way.steps.length - 1) for (let i = 0; i < k; i++) way.steps[i].then?.(j); };
      h.mark = { kind: 'dot', color: '#3fe0c8', pos: null };
      h.beams = [];
      h.ways.forEach((way, i) => {
        const at = freeSpot(w, h.plan.x + (i ? 2.4 : -2.4), h.plan.z);
        const beam = lightColumn(w.scene, i ? 0xe9f6ff : TEAL, 0.9, 20);
        beam.position.copy(at);
        h.beams.push(beam);
        w.spots.push({ pos: at, r: 2.1, first: true, when: () => this.open(h), label: () => this.label(h, way), act: () => this.start(h, way) });
      });
    }
    g.saves.push({ key: 'heists', get: () => ({ done: this.done, last: this.last }), set: (d) => { this.done = d.done || {}; this.last = d.last || {}; this.story.place(); } });
  }

  /** Is this score on the table at all: far enough into the story, and nothing else going on? */
  open(h) {
    const g = this.g;
    return this.story.chapter >= h.after && !g.jobs.active && !g.jobs.cab && !g.heat.level;
  }

  /** Days still to wait before this place can be hit again. */
  wait(h) {
    return this.last[h.id] === undefined ? 0 : Math.max(0, this.last[h.id] + REST - this.g.sky.day);
  }

  label(h, way) {
    const n = this.wait(h);
    if (n) return `${h.name}: too soon. Give it ${n} more day${n > 1 ? 's' : ''}.`;
    return `Plan ${h.name} · ${way.label} · about ${money(h.take * way.cut)}`;
  }

  /** What the people with you are good for. */
  crew() {
    const names = this.g.crew.list.filter((n) => n.crew && n.crew.fights).map((n) => n.name);
    const has = (n) => names.includes(n);
    return { names, nika: has('Nika'), luis: has('Luis'), kai: has('Kai'), dev: has('Dev'), alone: !names.length };
  }

  helpLines() {
    return this.list.map((h) => {
      if (this.story.chapter < h.after) return '';
      const n = this.done[h.id] || 0;
      return `<li>${h.name}: ${n ? `done ${n === 1 ? 'once' : n + ' times'}` : 'not yet tried'}. Plan it at the teal light ${h.where}.</li>`;
    }).join('');
  }

  /**
   * Begin a score. `o.replay` plays a passed one again for a quarter of the take, without the wait
   * or a mark against the place; `o.from` and `o.take` restart one at a checkpoint (see jobs.retry).
   */
  start(h, way, o = {}) {
    const g = this.g, c = this.crew();
    if (this.wait(h) && !o.replay && !o.quiet) return g.hud.toast(`${h.name} was hit too recently. The place is still full of police.`);
    const full = Math.round((h.take * way.cut * (c.nika ? 1.25 : 1) * (c.alone ? 0.75 : 1)) / 500) * 500;
    const take = o.take ?? (o.replay ? Math.round((full * 0.25) / 500) * 500 : full);
    const job = {
      id: 'heist-' + h.id, name: h.name, pay: 0, title: 'Score', brief: way.brief, fails: 'the police take you before you get clear',
      note: () => `${h.name} · ${money(take)} clean away`,
      intro: [...h.intro, way.line], outro: h.outro, shot: h.shot, par: way.par, resume: way.resume,
      take, crew: c, h, way,
      begin: (j) => { if (c.dev) g.life.armor = 100; way.begin?.(j); },
      end: (j) => { g.foes.clear('heist'); way.end?.(j); },
      lost: way.lost,
      tick: (j, dt) => {
        // Luis knows every back street: with him along the police lose you sooner
        if (c.luis && g.heat.level && g.heat.unseen > 0) g.heat.unseen += dt * 0.9;
        way.tick?.(j, dt);
      },
      steps: way.steps,
      after: () => {
        if (!g.heat.level) g.jobs.loot = 0; // nobody is looking for it: it is simply yours
        this.done[h.id] = (this.done[h.id] || 0) + 1;
        this.last[h.id] = g.sky.day;
        this.story.place();
        if (g.canSave) g.save();
      },
      failed: () => { this.last[h.id] = g.sky.day; },
    };
    g.jobs.start(job, o);
    if (o.from || o.quiet) return;
    const help = [c.nika && 'Nika knows a buyer: a quarter more', c.kai && 'Kai keeps watch: a slower alarm', c.luis && 'Luis drives: the police lose you sooner', c.dev && 'Dev brought you a vest and a shotgun'].filter(Boolean);
    this.story.speak([c.alone ? 'Nobody with you: three quarters of the take is all you can carry.' : help.join(' · ') + '.'], 4.2);
  }

  update(dt, t) {
    const g = this.g;
    if (!this.onMap && g.marks) { this.onMap = true; g.marks.push(...this.list.map((h) => h.mark)); }
    for (const h of this.list) {
      const on = this.open(h);
      h.mark.pos = on ? h.plan : null;
      h.beams.forEach((b, i) => {
        b.visible = on;
        b.material.opacity = 0.2 + Math.sin(t * 2.2 + i * 2) * 0.06;
      });
    }
  }

  // ---------------------------------------------------------------- the scores
  build() {
    const g = this.g, w = g.world, P = w.places, J = g.jobs, F = g.foes;
    const free = (x, z, hint) => freeSpot(w, x, z, hint);
    const inCar = () => !!g.vehicle && g.vehicle === g.car;
    const onFoot = () => !g.vehicle;
    const near = (p, d) => flat(g.focusPos, p) < d;
    const boat = () => (g.vehicle && g.vehicle.kind === 'boat' ? g.vehicle : null);
    const heli = () => (g.vehicle && g.vehicle.kind === 'heli' ? g.vehicle : null);
    const night = () => g.sky.hours >= 21 || g.sky.hours < 5;
    const nearest = (kind) => () => {
      let best = null, bd = Infinity;
      for (const r of g.fleet.rides) {
        const d = r.pos.distanceTo(g.focusPos);
        if (r.kind === kind && !(r.down > 0) && d < bd) { bd = d; best = r; }
      }
      return best ? best.pos : null;
    };
    /** Guards for a score: real guards while there are any to be had, hired hands after that. */
    const guards = (spots) => {
      for (const [x, z, weapon = 'pistol', hp = 130] of spots) {
        const p = free(x, z), q = g.focusPos, yaw = Math.atan2(q.x - p.x, q.z - p.z);
        F.spawn(p.x, p.y, p.z, yaw, { kind: 'guard', weapon, hp, tag: 'heist' }) || F.spawn(p.x, p.y, p.z, yaw, { weapon, hp, tag: 'heist' });
      }
    };
    const alarm = (j, level) => g.heat.alarm(j.crew.kai ? level - 1 : level);
    /** A step in which you stay close to a point while a bar fills. */
    const hold = (text, at, seconds, label, reach = 5, extra = {}) => ({
      text, at: () => at, ...extra,
      enter: (j) => { j.fill = 0; extra.enter?.(j); },
      until: (j, dt) => {
        if (onFoot() && Math.hypot(g.player.pos.x - at.x, g.player.pos.z - at.z) < reach && Math.abs(g.player.pos.y - at.y) < 3) j.fill += dt / seconds;
        if (j.fill > 0) J.prog = { label, k: j.fill };
        return j.fill >= 1;
      },
    });
    const grab = (text) => (j) => J.take(j.take, text);
    // the last step of every score; a restart there brings the police back as they were
    const cool = { text: 'Lose the police. The take is hot until you do', at: () => null, skip: () => !g.heat.level, until: () => !g.heat.level, checkpoint: true, hot: true };

    // the Galleria
    const door = free(286, -65), roof = V(340, P.gemsRoofY ?? 13.15, -65);
    // the Hotel Aurelia
    const desk = P.hotelDesk, shore = V(-1500, -2.4, 37), pier = V(P.pierEnd.x, -2.4, P.pierEnd.z - 6);
    // the customs yard
    const box = free(505, -48), stand = P.planeStand, out = V(LIGHTHOUSE.x, 120, LIGHTHOUSE.z);

    return [
      {
        id: 'gems', name: 'The Galleria Stones', take: 60000, after: 0, plan: free(46, 98), where: 'in the car park behind Café Sol',
        intro: [`${ODILE}: “The Galleria jeweller keeps the good stones in the front cases. Everybody walks straight past them.”`],
        outro: [`${ODILE}: “Pretty. I can move these by the weekend. Keep your head down until then.”`],
        ways: [
          {
            label: 'loud, a car through the front', cut: 0.85, par: 150,
            brief: 'Put a car through the front of the Galleria, empty the cases, and get lost.',
            line: `${ODILE}: “Through the glass in a car, fill a bag, and gone before the alarm finishes its first ring.”`,
            steps: [
              { text: 'Get into a car: walk up to one and press E', at: () => g.jobs.carNear(), until: inCar },
              { text: 'Drive up to the glass front of the Galleria, east of downtown, and stop there', at: () => door, until: () => inCar() && near(door, 9), then: (j) => { alarm(j, 3); guards([[294, -74, 'pistol'], [294, -56, 'smg'], [282, -80, 'pistol']]); g.npcs.alarm(door.x, door.z, 40); g.hud.toast('Glass everywhere, and the alarm with it. Out of the car and empty the cases.'); } },
              hold('Empty the cases at the front of the Galleria', door, 14, 'Emptying the cases', 7, { checkpoint: true }),
              { text: 'Get away: drive at least 120 m from the Galleria', at: () => null, enter: grab('in stones. They are hot until the police lose you.'), until: () => !near(door, 120) },
              cool,
            ],
          },
          {
            label: 'quiet, from the roof after dark', cut: 1, par: 260,
            brief: 'After nine at night, land a helicopter on the Galleria roof and go in through the skylight.',
            line: `${ODILE}: “After nine there is one guard and a skylight nobody looks at. Come in from the air.”`,
            steps: [
              { text: 'Wait until nine at night: sleep at home, or press ] to turn the clock forward', at: () => null, skip: night, until: night },
              { text: 'Get into a helicopter', at: nearest('heli'), until: () => !!heli() },
              { text: 'Land on the roof of the Galleria', at: () => roof, high: true, until: () => !!heli() && heli().landed && flat(heli().pos, roof) < 48 && heli().pos.y > 9 },
              hold('Get out and cut through the skylight', roof, 16, 'Cutting the skylight', 9),
              { text: 'Fly out: set down at your own pad or the airport', at: nearest('heli'), enter: grab('in stones, and nobody knows yet.'), until: () => !!heli() && heli().landed && (flat(heli().pos, heli().home) < 45 || flat(heli().pos, stand) < 80) },
              cool,
            ],
          },
        ],
      },
      {
        id: 'aurelia', name: 'The Aurelia Safe', take: 90000, after: 4, plan: free(P.marinaQuay.x - 16, P.marinaQuay.z + 2), where: 'on the quay at Marisol marina',
        intro: [`${ODILE}: “The Hotel Aurelia keeps a safe for guests who do not trust banks. The night manager knows the code.”`],
        outro: [`${ODILE}: “Cash, papers, and a watch nobody should own. A good night’s work.”`],
        ways: [
          {
            label: 'by road, out over the causeway', cut: 1, par: 200,
            brief: 'Walk into the Hotel Aurelia armed, hold the desk while the safe is opened, and run for the causeway.',
            line: `${ODILE}: “Walk in armed, hold the desk, then the causeway before Marisol closes it.”`,
            steps: [
              { text: 'Walk into the Hotel Aurelia with a gun in your hand', at: () => desk, until: () => onFoot() && near(desk, 6) && g.combat.armed, then: (j) => { alarm(j, 4); guards([[P.hotelDoor.x - 3, P.hotelDoor.z - 4, 'smg'], [P.hotelDoor.x - 4, P.hotelDoor.z + 5, 'pistol'], [desk.x + 6, desk.z + 6, 'pistol'], [P.hotelDoor.x - 12, P.hotelDoor.z, 'smg']]); g.npcs.alarm(desk.x, desk.z, 30); } },
              hold('Hold the desk while the night manager opens the safe', desk, 18, 'Opening the safe', 6, { checkpoint: true }),
              { text: 'Get back across the causeway to Meridian', at: () => P.bridgeA, enter: grab('from the Aurelia’s safe. Every car in Marisol is looking for you.'), until: () => near(P.bridgeA, 40) },
              cool,
            ],
          },
          {
            label: 'by water, a boat off the beach', cut: 0.9, par: 300,
            brief: 'Leave a speedboat off the beach behind the hotel, take the safe, and go out by sea where no car can follow.',
            line: `${ODILE}: “Leave a boat off the beach behind the hotel. No car follows you into the sea.”`,
            steps: [
              { text: 'Bring a speedboat to the water off the beach behind the Aurelia', at: () => shore, until: () => g.fleet.rides.some((r) => r.kind === 'boat' && flat(r.pos, shore) < 75) },
              { text: 'Walk into the Hotel Aurelia with a gun in your hand', at: () => desk, until: () => onFoot() && near(desk, 6) && g.combat.armed, then: (j) => { alarm(j, 3); guards([[P.hotelDoor.x - 3, P.hotelDoor.z - 4, 'smg'], [desk.x + 6, desk.z + 6, 'pistol'], [P.hotelDoor.x - 12, P.hotelDoor.z, 'pistol']]); g.npcs.alarm(desk.x, desk.z, 30); } },
              hold('Hold the desk while the night manager opens the safe', desk, 18, 'Opening the safe', 6, { checkpoint: true }),
              { text: 'Get back to your boat off the beach', at: nearest('boat'), enter: grab('from the Aurelia’s safe. Get to the water.'), until: () => !!boat() },
              { text: 'Take it out to sea and round to the Meridian pier', at: () => pier, until: () => !!boat() && flat(boat().pos, pier) < 45 },
              cool,
            ],
          },
        ],
      },
      {
        id: 'bonds', name: 'Flight Nine', take: 120000, after: 5, plan: free(478, -22), where: 'outside the airport, by the customs yard',
        intro: [`${NOOR}: “Flight Nine brings a strongbox of bearer bonds through my yard tonight. I did not tell you this.”`],
        outro: [`${NOOR}: “Bearer bonds. Whoever holds them owns them. Congratulations, I think.”`],
        shot: { at: V(470, 22, -96), look: V(510, 1, -48) },
        ways: [
          {
            label: 'by road, straight through the yard', cut: 0.8, par: 160,
            brief: 'Drive into the customs yard, break open the strongbox off Flight Nine, and drive out through whatever comes.',
            line: `${NOOR}: “Drive in, break it open, drive out. It will be loud. I will be on my lunch break.”`,
            steps: [
              { text: 'Get into the customs yard at the airport', at: () => box, until: () => near(box, 16), then: (j) => { alarm(j, 4); guards([[520, -58, 'smg'], [522, -36, 'rifle', 150], [508, -70, 'pistol'], [530, -48, 'smg'], [500, -28, 'pistol']]); } },
              hold('Break open the strongbox', box, 16, 'Breaking the strongbox', 5, { checkpoint: true }),
              { text: 'Get off the airport: drive at least 260 m from the yard', at: () => null, enter: grab('in bearer bonds, less what you dropped on the way out.'), until: () => !near(box, 260) },
              cool,
            ],
          },
          {
            label: 'by air, out in your own plane', cut: 1, par: 200,
            brief: 'Break open the strongbox off Flight Nine, get to your plane on the stand, and fly out past the lighthouse.',
            line: `${NOOR}: “Your plane is on the private stand. Nobody follows a plane out to sea.”`,
            steps: [
              { text: 'Get into the customs yard at the airport', at: () => box, until: () => near(box, 16), then: (j) => { alarm(j, 4); guards([[520, -58, 'smg'], [522, -36, 'rifle', 150], [508, -70, 'pistol'], [530, -48, 'smg']]); } },
              hold('Break open the strongbox', box, 16, 'Breaking the strongbox', 5, { checkpoint: true }),
              { text: 'Get to your plane on the private stand', at: () => g.plane.pos, enter: grab('in bearer bonds. Now get them off the ground.'), until: () => g.vehicle === g.plane },
              { text: 'Take off and fly out past the lighthouse', at: () => out, high: true, until: () => g.vehicle === g.plane && g.plane.airborne && flat(g.plane.pos, out) < 140, then: () => { if (g.heat.level) g.heat.standDown('Nobody follows a plane out to sea.'); } },
              cool,
            ],
          },
        ],
      },
    ];
  }
}
