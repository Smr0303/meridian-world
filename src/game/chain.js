import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import './chain.css';
import { Driver } from './driver.js';
import { freeSpot, lightColumn } from './storykit.js';
import { V, flat, money, CORAL, Figure, Gunship, Skipper, fireAt, impact, bump, groundRing, crateMesh } from './chain-kit.js';
import { randomLook } from '../entities/character.js';
import { angleDelta, clamp, hdr, rng } from '../core/util.js';
import { SEA, AIRPORT } from '../world/layout.js';

const ORANGE = 0xff7a3d;
// who is who. Luz says little and means all of it; Odile flies and talks about the weather; Arlo apologises; Vass never shouts.
export const LUZ = 'Luz', ODILE = 'Odile', PIM = 'Pim', ARLO = 'Arlo', TOMAS = 'Tomás', NICO = 'Nico Brask', VASS = 'Vass';
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

/**
 * Luz Ferreira's work: eight jobs, taken in order, from the night desk at Redline Works in Marisol.
 * Luz keeps cars for people who cannot keep them at home and drives for people who cannot be seen
 * driving; Coral Court want her business, and these eight jobs are how she says no. The first opens
 * once chapter three of the story is done. An orange light marks where the next one starts. Each is
 * a job like any other, so it runs, fails and pays through `game.jobs`.
 */
export class Chain {
  constructor(game) {
    const g = (this.g = game), w = g.world, P = w.places;
    this.done = 0; // how many are finished
    this.r = rng(4242);
    this.at = freeSpot(w, P.tuning.x + 11, P.tuning.z - 0.6);
    this.beam = lightColumn(w.scene, ORANGE);
    this.beam.position.copy(this.at);
    this.luz = new Figure(g, { ...randomLook(this.r, true), model: 'Business_Female_04', shirt: 0x15171b, pants: 0x30343b }, this.at.x + 1.6, this.at.z + 0.6, -Math.PI / 2);
    this.perch = this.tower(w, -104, 78, 24);
    this.list = this.build();
    this.list.forEach((j, i) => {
      j.id = 'luz' + (i + 1);
      j.n = i + 1;
      j.title = `Luz · ${i + 1} of ${this.list.length}`;
      j.who = LUZ;
      j.at ||= this.at;
      j.where = 'at Redline Works in Marisol';
      j.again = 'Go back to Luz’s orange light at Redline Works in Marisol, and press E to try again.';
      j.after = () => this.advance(j);
    });
    w.spots.push({
      pos: this.at, r: 2.8, first: true, when: () => this.ready,
      label: () => `Luz ${this.done + 1} of ${this.list.length}: ${this.next.name} · pays ${money(this.next.pay)}`,
      act: () => this.begin(),
    });
    (w.pins ||= []).push(['Luz Ferreira', this.at.x, this.at.z]);
    this.mark = { kind: 'dot', color: '#ff7a3d', pos: null };
    this.onMap = false;
    this.help = document.createElement('div');
    g.hud.root.querySelector('.help-grid')?.append(this.help);
    g.saves.push({ key: 'chain', get: () => ({ done: this.done }), set: (d) => { this.done = Math.min(this.list.length, d.done || 0); this.place(); } });
    (g.offers ||= []).push(() => this.offer());
    this.place();
  }

  /** The first job opens after chapter three of the story. */
  get open() {
    const s = this.g.story;
    return !s || s.chapter >= 3 || s.over;
  }

  get next() {
    return this.list[this.done] || null;
  }

  get ready() {
    const g = this.g;
    return this.open && !!this.next && !g.jobs.active && !g.jobs.cab && !g.heat.level;
  }

  /** What the coach says when nothing else is asked of you. */
  offer() {
    if (!this.ready) return null;
    const j = this.next, near = flat(this.at, this.g.focusPos) < 4 && !this.g.vehicle;
    return {
      title: `Luz Ferreira · ${this.done + 1} of ${this.list.length}`,
      text: near ? `Press E to start ${j.name}` : `${this.g.vehicle ? 'Drive' : 'Go'} to the orange light at Redline Works in Marisol, and press E: Luz has work for you`,
      target: this.at, name: `Luz: ${j.name}`, more: near ? j.brief : `Pays ${money(j.pay)}.`,
    };
  }

  place() {
    const j = this.next;
    const line = !this.open ? 'Luz Ferreira, at Redline Works in Marisol, has work once chapter 3 of the story is done.'
      : j ? `Luz ${this.done + 1} of ${this.list.length}: ${j.name}. Luz is at the orange light outside Redline Works in Marisol.`
      : 'Every one of Luz’s jobs is done. Coral Court are finished in Marisol.';
    this.help.innerHTML = `<h5>Luz Ferreira</h5><ul><li>${line}</li></ul>`;
  }

  begin() {
    if (!this.ready) return;
    this.g.jobs.start(this.next);
  }

  advance(j) {
    const g = this.g;
    this.done = Math.max(this.done, j.n);
    g.jobs.prog = null;
    this.place();
    if (this.done >= this.list.length) {
      g.life.money += 20000;
      g.hud.toast('Luz: “That’s all of them. Your cut of the night desk is yours for good: + $20,000.”');
    }
    if (g.canSave) g.save();
  }

  update(dt, t) {
    const g = this.g;
    if (!this.onMap && g.marks) { this.onMap = true; g.marks.push(this.mark); }
    const ready = this.ready;
    this.beam.visible = ready;
    this.beam.material.opacity = 0.2 + Math.sin(t * 2.2) * 0.06;
    this.mark.pos = ready ? this.at : null;
    if (this.wasOpen !== this.open) { this.wasOpen = this.open; this.place(); }
    // Luz stands by her light; she looks at you when you come close
    const L = this.luz, mine = g.jobs.active && g.jobs.active.id?.startsWith('luz');
    L.show(!mine || g.jobs.active.id !== 'luz8');
    if (flat(L.pos, g.camera.position) < 120) {
      if (flat(L.pos, g.focusPos) < 9) L.face(g.focusPos.x, g.focusPos.z);
      L.update(dt);
    }
  }

  /**
   * A lighting tower put up in Central Park for a concert: four steel legs and a platform with
   * no rail to speak of, climbed from a ladder at its foot. Somewhere high to watch the fountain from.
   */
  tower(w, x, z, h) {
    const ph = w.physics, y0 = ph.groundAt(x, z, 2), top = y0 + h, S = 2.5;
    const steel = new THREE.MeshStandardMaterial({ color: 0x30343b, roughness: 0.5, metalness: 0.7 });
    const g = new THREE.Group();
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, h, 0.22), steel);
      leg.position.set(sx * (S - 0.3), h / 2, sz * (S - 0.3));
      leg.castShadow = true;
      g.add(leg);
      ph.addBox(x + sx * (S - 0.3) - 0.15, y0, z + sz * (S - 0.3) - 0.15, x + sx * (S - 0.3) + 0.15, top - 0.3, z + sz * (S - 0.3) + 0.15);
    }
    // cross braces up each face, every four metres
    for (let k = 0; k < h - 3; k += 4) {
      for (const [ax, rot] of [[0, 0], [1, Math.PI / 2]]) for (const side of [-1, 1]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.07, Math.hypot(4, S * 2 - 0.6), 0.07), steel);
        brace.position.set(ax ? side * (S - 0.3) : 0, k + 2, ax ? 0 : side * (S - 0.3));
        brace.rotation.set(0, rot, Math.atan2(S * 2 - 0.6, 4) * (k % 8 ? 1 : -1));
        g.add(brace);
      }
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(S * 2, 0.25, S * 2), new THREE.MeshStandardMaterial({ color: 0x5a5e66, roughness: 0.8, metalness: 0.4 }));
    deck.position.y = h - 0.12;
    deck.castShadow = deck.receiveShadow = true;
    g.add(deck);
    ph.addBox(x - S, top - 0.25, z - S, x + S, top, z + S);
    // a rail at knee height, and the lamps it is for, turned toward the fountain
    for (const [sx, sz, w0, d0] of [[0, -S, S * 2, 0.05], [0, S, S * 2, 0.05], [-S, 0, 0.05, S * 2], [S, 0, 0.05, S * 2]]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w0, 0.05, d0), steel);
      rail.position.set(sx, h + 0.55, sz);
      g.add(rail);
    }
    const lampMat = new THREE.MeshBasicMaterial({ color: hdr(0xfff1d6, 2.2) });
    for (const k of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.3), lampMat);
      lamp.position.set(S - 0.2, h + 1.6, k * 1.2);
      lamp.rotation.y = -0.7;
      g.add(lamp);
    }
    const ladder = new THREE.Mesh(new THREE.BoxGeometry(0.5, h, 0.05), steel);
    ladder.position.set(0, h / 2, S - 0.25);
    g.add(ladder);
    // the steelwork is drawn as one piece
    const parts = g.children.filter((m) => m.material === steel);
    for (const m of parts) m.updateMatrix();
    const frame = new THREE.Mesh(mergeGeometries(parts.map((m) => m.geometry.clone().applyMatrix4(m.matrix))), steel);
    frame.castShadow = true;
    for (const m of parts) { g.remove(m); m.geometry.dispose(); }
    g.add(frame);
    g.position.set(x, y0, z);
    w.scene.add(g);
    const base = new THREE.Vector3(x, y0, z + S + 0.9), up = new THREE.Vector3(x, top, z);
    w.spots.push({ pos: base, r: 1.8, label: 'Climb the lighting tower', act: (game) => game.life.scene('', '', 0, () => { game.player.teleport(x, z, 2.3, top + 0.05); game.rig.snap(game.focus()); }) });
    w.spots.push({ pos: up, r: 2.2, label: 'Climb down', act: (game) => game.life.scene('', '', 0, () => { game.player.teleport(base.x, base.z + 0.8, 0, y0); game.rig.snap(game.focus()); }) });
    (w.pins ||= []).push(['Lighting tower', x, z]);
    return { at: up, base, top, group: g };
  }

  // ---------------------------------------------------------------- the eight jobs
  build() {
    const g = this.g, w = g.world, P = w.places, J = g.jobs, F = g.foes, ph = w.physics, chain = this;
    const free = (x, z, hint) => freeSpot(w, x, z, hint);
    const inCar = () => !!g.vehicle && g.vehicle === g.car;
    const onFoot = () => !g.vehicle;
    const near = (p, d) => flat(g.focusPos, p) < d;
    const count = (tag) => F.count(tag);
    const foeAt = (tag) => () => { const f = F.list.find((o) => o.tag === tag && !o.dead); return f ? V(f.x, f.y, f.z) : null; };
    const bar = (label, k) => { J.prog = { label, k: clamp(k, 0, 1) }; };
    /** Coral Court at the given spots: [x, z, weapon, hp, y]. Returns how many came. */
    const gang = (tag, spots, o = {}) => {
      let n = 0;
      for (const [x, z, weapon = 'pistol', hp = 100, y] of spots) {
        const p = free(x, z, y), q = g.focusPos;
        if (F.spawn(p.x, p.y, p.z, Math.atan2(q.x - p.x, q.z - p.z), { weapon, hp, tag, model: CORAL.model, ring: CORAL.ring, ...o })) n++;
      }
      return n;
    };
    const tidy = (tag) => { for (const f of [...F.list]) if (f.tag === tag && f.dead && f.gone > 4) F.retire(f); };
    /** Out of whatever you are in, and standing (or sitting) somewhere else. */
    const put = (x, z, yaw, y = null) => { g.eject(); g.player.teleport(x, z, yaw, y); g.rig.snap(g.focus()); };
    const look = (female, model, o = {}) => ({ ...randomLook(this.r, female), model, ...o });
    const coralCar = (x, z, yaw, o = {}) => { const d = new Driver(g, x, z, yaw, { style: 'suv', color: 0x2b2f36, ...o }); d.car.name = o.name || 'Coral Court car'; return d; };

    // ------------------------------------------------------------ 1 · ram a car until it stops
    const pinkHome = V(-1077, 0, 40);
    const m1 = {
      name: 'Pink Slip', pay: 3000, par: 150,
      brief: 'A Coral Court runner drove a client’s pink Kestrel GT off Luz’s floor. She does not want it back. She wants it rammed until it stops.',
      fails: 'the pink Kestrel gets away or Luz’s Brawler is wrecked before it is done',
      intro: [`${LUZ}: “I keep cars for people who can’t keep them at home. Somebody from Coral Court just drove one off my floor.”`, `${LUZ}: “Pink Kestrel, by Plaza del Sol. I don’t want it back. I want it to stop. Take the Brawler. It has a steel nose.”`],
      outro: [`${LUZ}: “That will be the talk of Coral Parade by dinner. Good. Let them talk.”`, `${LUZ}: “You drive like you’ve got nothing to lose. I can use that.”`],
      shot: { at: V(P.tuning.x + 18, 5, P.tuning.z - 18), look: V(P.tuning.x, 2, P.tuning.z + 4) },
      begin: (j) => {
        // the one left over from last time, if it is still about, or a fresh one at the kerb
        j.ride = g.fleet.cars.find((c) => c.name === 'Luz’s Brawler' && !c.wrecked && !(c.burn > 0));
        if (!j.ride) {
          j.ride = g.fleet.add(P.tuning.x - 9, P.tuning.z - 3.2, Math.PI / 2, { style: 'muscle', color: ORANGE });
          j.ride.name = 'Luz’s Brawler';
          j.ride.hp = j.ride.full = 320;
        }
        j.ride.job = true;
        j.d = new Driver(g, pinkHome.x, pinkHome.z, 0, { style: 'coupe', color: 0xff6fb8 });
        j.d.car.name = 'pink Kestrel';
        j.d.car.hp = j.d.car.full = 300;
        j.far = 0;
        j.why = null;
        j.hurt = 0;
      },
      resume: (j, k) => { if (k >= 2) j.d.flee(21); },
      end: (j) => {
        j.d?.dispose();
        j.d = null;
        if (j.ride) { j.ride.job = false; if (g.vehicle !== j.ride && flat(j.ride.pos, g.focusPos) > 60) g.fleet.remove(j.ride); }
        F.clear('luz1');
        J.prog = null;
      },
      lost: (j) => j.why || (J.step < 3 && (j.ride.wrecked || j.ride.burn > 0) && 'Luz’s Brawler is a wreck.'),
      tick: (j, dt) => {
        const c = j.d.car;
        j.d.update(dt);
        tidy('luz1');
        if (J.step !== 2) return;
        // a hard knock from whatever you are driving takes it out of him
        const mine = g.vehicle && g.vehicle === g.car ? g.car : null;
        const hit = mine ? impact(mine, c) : 0;
        if (hit > 2.5 && c.hp > 0) {
          c.hp -= (hit - 2) * 10;
          g.fx.sparks((c.pos.x + mine.pos.x) / 2, c.pos.y + 0.7, (c.pos.z + mine.pos.z) / 2, 0, 1, 0, 14);
          if (c.hp > 0 && (j.hurt = (j.hurt || 0) + 1) % 2 === 1) g.hud.toast(['That hurt him. Again.', 'He is slowing. Keep at it.', 'Smoke from the bonnet. Once more.'][Math.min(2, Math.floor(j.hurt / 2))]);
        }
        if (c.hp <= 0 && c.burn <= 0 && !c.wrecked) { c.hp = 0; j.d.wait(); }
        bar('The pink Kestrel', c.health);
        j.far = flat(g.focusPos, c.pos) > 380 ? j.far + dt : 0;
        if (j.far > 10) j.why = 'He got clean away.';
      },
      steps: [
        { text: 'Get into Luz’s orange Brawler V8 at the kerb outside Redline Works', at: (j) => j.ride.pos, until: (j) => g.vehicle === j.ride },
        { text: 'Find the pink Kestrel GT on the avenue by Plaza del Sol', at: (j) => j.d.car.pos, until: (j) => !!g.vehicle && near(j.d.car.pos, 70), then: (j) => { j.d.flee(21); g.hud.toast('He has seen you. He is running. Ram him!'); } },
        {
          text: 'Ram the pink Kestrel until it stops: hit it hard, again and again', at: (j) => j.d.car.pos, checkpoint: true, timed: 200, late: 'He got clean away.',
          until: (j) => j.d.car.hp <= 0 || j.d.car.burn > 0 || j.d.car.wrecked,
          then: (j) => {
            j.d.wait();
            const c = j.d.car, a = Math.atan2(g.focusPos.x - c.pos.x, g.focusPos.z - c.pos.z);
            gang('luz1', [[c.pos.x + Math.sin(a + 1.6) * 22, c.pos.z + Math.cos(a + 1.6) * 22, 'smg', 110], [c.pos.x + Math.sin(a - 1.6) * 22, c.pos.z + Math.cos(a - 1.6) * 22], [c.pos.x + Math.sin(a + Math.PI) * 26, c.pos.z + Math.cos(a + Math.PI) * 26], [c.pos.x + Math.sin(a + 2.4) * 30, c.pos.z + Math.cos(a + 2.4) * 30, 'pistol', 100]]);
            J.prog = null;
            g.hud.toast('It is finished. And here come his friends.');
          },
        },
        { text: () => `His friends want a word: deal with them · ${count('luz1')} left`, at: foeAt('luz1'), until: () => count('luz1') === 0 },
        { text: 'Drive back to Luz at Redline Works in Marisol', at: () => chain.at, until: () => near(chain.at, 10) && (onFoot() || g.speedNow < 6) },
      ],
    };

    // ------------------------------------------------------------ 2 · a sniper on the tower
    const fountain = V(-46, 0, 30);
    const deal = free(fountain.x + 4, fountain.z - 5);
    const gate = free(-14, 36);
    const perch = this.perch;
    const onPerch = () => !g.vehicle && g.player.pos.y > perch.top - 1.5 && flat(g.player.pos, perch.at) < 6;
    const WAVES2 = [
      [[-36, 14, 'smg', 90], [-24, 36, 'pistol', 80], [-58, 8, 'pistol', 80]],
      [[-28, -2, 'rifle', 90], [-12, 24, 'smg', 90], [-70, 14, 'pistol', 80], [-40, 2, 'pistol', 80]],
      [[-18, 8, 'smg', 90], [-50, -8, 'rifle', 90], [-26, 50, 'smg', 90], [-64, 20, 'pistol', 80]],
    ];
    const m2 = {
      name: 'Overwatch', pay: 4500, par: 210,
      brief: 'Pim is selling a car to new buyers by the fountain in Central Park. Luz does not trust the buyers. Watch over him from the concert lighting tower with a sniper rifle.',
      fails: 'Pim is killed or you come down off the tower',
      intro: [`${LUZ}: “Pim sells a car to new buyers at the fountain in Central Park today. New buyers make me nervous.”`, `${LUZ}: “They’ve put up a lighting tower for the concert. There’s a Longbow at the top. If they so much as reach for a pocket, you know what to do.”`],
      outro: [`${PIM}: “I owe you a drink. I owe you about forty drinks.”`, `${LUZ}: “Coral Court sent eleven men to buy one car. They wanted Pim, not the Kestrel. Now they know that I know.”`],
      shot: { at: V(perch.at.x - 8, perch.top + 5, perch.at.z + 8), look: fountain },
      begin: (j) => {
        j.drawn = () => { gang('luz2', WAVES2[0], { calm: true, hold: true }); for (const f of F.list) if (f.tag === 'luz2') f.c.hold(f.gun); g.hud.toast('They are drawing on him. It is a set-up. Shoot!'); };
        j.pim = new Figure(g, look(false, 'Male_Adult_14', { shirt: 0xff7a3d }), gate.x, gate.z, -Math.PI / 2);
        j.pim.hp = 100;
        j.wave = 0;
        j.shootT = 0;
        j.why = null;
        const C = g.combat;
        if (!C.owned.sniper) { C.owned.sniper = true; C.mags.sniper = 5; }
        C.ammo.sniper = Math.max(C.ammo.sniper, 25);
      },
      resume: (j, k) => {
        if (k < 2) return;
        j.pim.p.x = deal.x; j.pim.p.z = deal.z;
        j.pim.walk([deal]);
        if (k === 2) j.drawn();
      },
      end: (j) => { j.pim?.dispose(); F.clear('luz2'); J.prog = null; },
      lost: (j) => j.why,
      tick: (j, dt) => {
        const pim = j.pim;
        pim.update(dt);
        tidy('luz2');
        if (J.step >= 1 && J.step <= 4 && !onPerch() && !g.combat.dead) j.why = 'You came down off the tower and left Pim on his own.';
        if (J.step < 2 || J.step > 4) return;
        // the gunmen keep their eyes on Pim, not on a tower two hundred metres away
        pim.pose = 'cower';
        for (const f of F.list) {
          if (f.tag !== 'luz2' || f.dead || f.fall) continue;
          f.calm = true;
          f.yaw = Math.atan2(pim.x - f.x, pim.z - f.z);
          if ((f.shootT = (f.shootT ?? Math.random()) - dt) > 0) continue;
          f.shootT = 1.3 + Math.random() * 1.4;
          f.c.root.updateWorldMatrix(true, true);
          const from = f.gun ? f.gun.muzzle.getWorldPosition(new THREE.Vector3()) : V(f.x, f.y + 1.4, f.z);
          const hit = Math.random() < 0.2;
          fireAt(g, from, _v.set(pim.x + (hit ? 0 : (Math.random() - 0.5) * 3), pim.p.y + 0.9, pim.z + (hit ? 0 : (Math.random() - 0.5) * 3)), flat(from, g.camera.position) > 60);
          if (hit) pim.hp -= 3 + Math.random() * 2.5;
        }
        bar('Pim', pim.hp / 100);
        if (pim.hp <= 0) j.why = 'They got Pim.';
      },
      steps: [
        { text: 'Go to the concert lighting tower in Central Park, and press E at its foot to climb to the top', at: () => perch.base, until: () => onPerch() },
        {
          text: 'Draw the Longbow (7) and hold the right mouse button for the scope. Pim is walking to the fountain, south-east of the tower', at: (j) => j.pim.pos,
          enter: (j) => { j.pim.walk([V(gate.x - 12, 0, gate.z - 2), deal], 1.3); g.hud.toast('The Longbow is yours. Press 7, then hold the right mouse button.'); },
          until: (j) => j.pim.arrived,
          then: (j) => j.drawn(),
        },
        ...[0, 1, 2].map((k) => ({
          text: () => `Shoot the gunmen around Pim before they get him · wave ${k + 1} of 3 · ${count('luz2')} left`, at: foeAt('luz2'), checkpoint: k === 0,
          enter: () => { if (k) { gang('luz2', WAVES2[k], { calm: true, hold: true }); for (const f of F.list) if (f.tag === 'luz2') f.c.hold(f.gun); g.hud.toast(k === 1 ? 'More of them, out of the trees.' : 'A last few. Keep him breathing.'); } },
          until: () => count('luz2') === 0,
        })),
        { text: 'Pim is getting clear: watch him back to the east gate of the park', at: (j) => j.pim.pos, enter: (j) => { j.pim.pose = 'walk'; j.pim.walk([gate, V(gate.x + 10, 0, gate.z)], 2.6); }, until: (j) => j.pim.arrived },
      ],
    };

    // ------------------------------------------------------------ 3 · the door gun
    const apron = free(P.field2Apron.x + 30, P.field2Apron.z + 8);
    const loopSea = [V(-1010, SEA, 470), V(-1150, SEA, 480), V(-1260, SEA, 540), V(-1120, SEA, 580), V(-960, SEA, 530)];
    const CARS3 = [[-1083, -60, 0], [-1213, 70, Math.PI], [-953, 190, 0], [-1337, -100, Math.PI]];
    const m3 = {
      name: 'Rotor Wash', pay: 5000, par: 200, at: apron, retry: true,
      brief: 'Coral Court move their money round Marisol in four cars and three boats tonight. Odile flies; you sit in the door with the gun.',
      fails: 'the helicopter goes down or the clock runs out',
      intro: [`${LUZ}: “Coral Court move their cash round Marisol by car and by boat. Tonight they lose some.”`, `${ODILE}: “I fly, you shoot. Short bursts, please. The gun gets hot and so do I.”`],
      outro: [`${ODILE}: “Lovely evening for it. Bit of a crosswind on the way home.”`, `${LUZ}: “Seven vehicles and a lot of their money. Coral Court will come looking for whoever did that.”`],
      shot: { at: V(apron.x - 18, 6, apron.z - 14), look: apron },
      begin: (j) => {
        j.gs = new Gunship(g, apron.x, apron.z, Math.PI, look(true, 'Female_Adult_01', { shirt: 0x2a8fb8 }));
        j.cars = CARS3.map(([x, z, yaw], i) => { const d = coralCar(x, z, yaw, { style: i % 2 ? 'sedan' : 'suv', color: [0x2b2f36, 0xff5fb0, 0x15171b, 0x8a9199][i] }); d.car.hp = d.car.full = 140; return d; });
        j.boats = [0, 1, 2].map((i) => { const s = new Skipper(g, loopSea[i].x, loopSea[i].z, 0, { hp: 160, top: 13 }); s.follow([...loopSea.slice(i), ...loopSea, ...loopSea, ...loopSea]); return s; });
        j.orbit = 0;
        j.why = null;
        j.spot = { pos: j.gs.pos, r: 4.5, first: true, label: 'Take the door gun in Odile’s helicopter', when: () => J.active === j && J.step === 0, act: () => j.gs.board() };
        w.spots.push(j.spot);
      },
      end: (j) => {
        const gs = j.gs;
        if (gs) {
          if (g.vehicle === gs.h) {
            // still in the air: you are set down on the apron rather than dropped
            g.leave(apron.x + 6, apron.z, Math.PI);
          }
          gs.dispose();
        }
        for (const d of j.cars || []) d.dispose();
        for (const s of j.boats || []) s.dispose();
        w.spots.splice(w.spots.indexOf(j.spot), 1);
        J.prog = null;
      },
      lost: (j) => j.why,
      left: (j) => j.cars.filter((d) => !d.car.wrecked && !(d.car.burn > 0)).length + j.boats.filter((s) => !s.sunk).length,
      tick: (j, dt) => {
        const gs = j.gs, input = g.state === 'play' && !g.life.busy && !g.hud.sheetOpen ? g.input : null;
        gs.update(dt, input);
        if (gs.h.event === 'ditched' || gs.h.event === 'wrecked' || gs.h.shot) j.why = 'The helicopter went down.';
        for (const d of j.cars) {
          d.update(dt);
          const c = d.car;
          if (c.wrecked || c.burn > 0) continue;
          if (J.step === 1 && d.mode === 'wait') d.flee(13);
          // somebody leans out of the window and fires back
          if (J.step === 1 && (d.shootT = (d.shootT ?? 2) - dt) <= 0) {
            d.shootT = 1.6 + Math.random() * 1.5;
            if (c.pos.distanceTo(gs.pos) < 80) {
              fireAt(g, _v.set(c.pos.x, c.pos.y + 1.4, c.pos.z), gs.pos);
              if (Math.random() < 0.25) g.combat.hurtPlayer(4 + Math.random() * 4, c.pos.x, c.pos.z);
            }
          }
        }
        for (const s of j.boats) {
          s.update(dt);
          if (s.sunk || J.step !== 1) continue;
          if ((s.shootT -= dt) <= 0) {
            s.shootT = 1.4 + Math.random() * 1.6;
            if (s.pos.distanceTo(gs.pos) < 80) { fireAt(g, _v.set(s.pos.x, s.pos.y + 1.5, s.pos.z), gs.pos); if (Math.random() < 0.25) g.combat.hurtPlayer(4 + Math.random() * 4, s.pos.x, s.pos.z); }
          }
        }
        // Odile: up off the pad, then round whichever target is nearest, then home
        if (J.step === 1) {
          const tgt = j.target();
          if (tgt) {
            j.orbit += dt * 0.32;
            const R = 46;
            gs.steer(_v.set(tgt.x + Math.cos(j.orbit) * R, 0, tgt.z + Math.sin(j.orbit) * R), 34);
          } else gs.steer(apron, 40);
        } else if (J.step === 2) gs.steer(apron, 40, flat(gs.pos, apron) < 30);
        else gs.steer(apron, 0, true);
      },
      target() {
        const me = this.gs.pos;
        let best = null, bd = Infinity;
        for (const d of this.cars) if (!d.car.wrecked && !(d.car.burn > 0)) { const k = flat(d.car.pos, me); if (k < bd) { bd = k; best = d.car.pos; } }
        for (const s of this.boats) if (!s.sunk) { const k = flat(s.pos, me); if (k < bd) { bd = k; best = s.pos; } }
        return best;
      },
      steps: [
        { text: 'Go to Odile’s helicopter on the apron at Marisol Field, north of Marisol, and press E to take the door gun', at: (j) => j.gs.pos, until: (j) => j.gs.aboard && g.vehicle === j.gs.h },
        { text: (j) => `Shoot the Coral Court cars and boats Odile circles · ${j.left(j)} left`, at: (j) => j.target(), timed: 300, late: 'They have scattered. The money is gone.', until: (j) => j.left(j) === 0, then: () => g.hud.toast(`${ODILE}: “That’s the lot. Taking us home.”`) },
        { text: 'Sit tight: Odile is flying you back to Marisol Field', at: () => apron, untimed: true, until: (j) => j.gs.h.landed && flat(j.gs.pos, apron) < 12, then: (j) => j.gs.alight() },
      ],
    };

    // ------------------------------------------------------------ 4 · a boat chase across the water
    const run4 = [V(60, SEA, 505), V(-200, SEA, 525), V(-520, SEA, 520), V(-820, SEA, 500), V(-1010, SEA, 478), V(-1068, SEA, 440), V(-1068, SEA, 405)];
    const beachDrop = V(-1500, SEA, 62);
    const m4 = {
      name: 'Wake', pay: 5500, par: 200,
      brief: 'Coral Court lifted a crate of Luz’s parts off the harbour pier and are running it to the Marisol marina by boat. Sink the boat before it gets there, then bring the crate to Tomás on Marisol Beach.',
      fails: 'the boat reaches the Marisol marina with the crate',
      intro: [`${LUZ}: “A crate of mine was on the Meridian pier this morning. Now it is on a Coral Court boat, and the boat is leaving.”`, `${LUZ}: “Take a speedboat from the end of the pier. If it reaches their marina, it’s gone for good.”`],
      outro: [`${TOMAS}: “Is that it? Is it dry? She’ll want to know if it’s dry.”`, `${LUZ}: “Dry enough. You have a feel for the water. That’s rarer than you’d think.”`],
      shot: { at: V(P.pierEnd.x + 30, 9, P.pierEnd.z + 30), look: V(P.pierEnd.x, 0, P.pierEnd.z + 20) },
      begin: (j) => {
        j.cargo = new Skipper(g, 70, 498, -Math.PI / 2, { hp: 280, top: 15.5, name: 'Coral Court launch' });
        j.escorts = [new Skipper(g, 85, 520, -Math.PI / 2, { hp: 150, top: 22 }), new Skipper(g, 95, 486, -Math.PI / 2, { hp: 150, top: 22 })];
        j.crate = crateMesh(w.scene);
        j.crate.visible = false;
        j.haul = 0;
        j.tomas = new Figure(g, look(false, 'Delivery_Male_01'), beachDrop.x + 36, beachDrop.z, -Math.PI / 2);
        j.why = null;
        j.go = () => { j.cargo.follow(run4.slice(1), 14); for (const s of j.escorts) s.hunt(() => g.focusPos, 21, 18); };
      },
      resume: (j, k) => { if (k >= 1) j.go(); },
      end: (j) => {
        j.cargo?.dispose();
        for (const s of j.escorts || []) s.dispose();
        j.crate?.removeFromParent();
        j.tomas?.dispose();
        J.prog = null;
      },
      lost: (j) => j.why,
      tick: (j, dt) => {
        const me = g.vehicle && g.vehicle.kind === 'boat' ? g.vehicle : null;
        j.cargo.update(dt);
        for (const s of j.escorts) {
          s.update(dt);
          if (s.sunk || J.step < 1) continue;
          const d = flat(s.pos, g.focusPos);
          if ((s.shootT -= dt) <= 0) {
            s.shootT = 1.3 + Math.random() * 1.5;
            if (d < 70) {
              fireAt(g, _v.set(s.pos.x, s.pos.y + 1.5, s.pos.z), _w.set(g.focusPos.x + (Math.random() - 0.5) * 3, g.focusPos.y + 1, g.focusPos.z + (Math.random() - 0.5) * 3));
              if (Math.random() < 0.3) { g.combat.hurtPlayer(5 + Math.random() * 4, s.pos.x, s.pos.z); if (me) me.hit(6, false); }
            }
          }
        }
        j.tomas.update(dt);
        if (J.step === 1) {
          bar('The Coral Court launch', j.cargo.b.hp / j.cargo.b.full);
          if (j.cargo.arrived) j.why = 'The launch made the marina. The crate is in Coral Court’s hands now.';
        }
        if (J.step === 2) {
          const c = j.crate;
          c.position.y = SEA + 0.15 + Math.sin(g.time * 1.6) * 0.08;
          c.rotation.z = Math.sin(g.time * 0.9) * 0.1;
          j.haul = me && flat(me.pos, c.position) < 9 && me.kmh < 18 ? j.haul + dt / 2.5 : 0;
          if (j.haul > 0) bar('Hauling the crate aboard', j.haul);
        }
      },
      steps: [
        { text: 'Get into a speedboat at the end of the harbour pier in Meridian', at: () => { const b = g.fleet.rides.find((r) => r.kind === 'boat' && !r.lost && !(r.down > 0)); return b ? b.pos : null; }, until: () => !!g.vehicle && g.vehicle.kind === 'boat' && !g.vehicle.lost, then: (j) => { j.go(); g.hud.toast('There it goes, west. Shoot it from the helm: 2 to 5 for a gun.'); } },
        { text: 'Sink the Coral Court launch before it reaches the Marisol marina: shoot it from your boat', at: (j) => j.cargo.pos, checkpoint: true, until: (j) => j.cargo.sunk, then: (j) => { j.crate.position.set(j.cargo.pos.x, SEA, j.cargo.pos.z); j.crate.visible = true; J.prog = null; g.hud.toast('She is going down. The crate floats. Go and get it.'); } },
        { text: 'Pick up the floating crate: stop your boat right beside it', at: (j) => j.crate.position, until: (j) => j.haul >= 1, then: (j) => { j.crate.visible = false; J.prog = null; } },
        { text: 'Take the crate round to Tomás on Marisol Beach, on the far side of Marisol', at: () => beachDrop, until: () => !!g.vehicle && g.vehicle.kind === 'boat' && flat(g.vehicle.pos, beachDrop) < 22 },
      ],
    };

    // ------------------------------------------------------------ 5 · crates from the air
    const ZONES = [['Broken Wheel Ranch', 1350, -612], ['Tall Shadow Ranch', 1850, -575], ['Dust Devil Farm', 2492, -1029], ['the hay land by the valley road', 2472, -852]];
    const m5 = {
      name: 'Low and Slow', pay: 6000, par: 260,
      brief: 'Luz keeps cars in barns up Sundown Valley, and Coral Court watch Route 9. Feed and parts for four ranches go in by air: low, slow, and right on the rings.',
      fails: 'the clock runs out before four crates are down, or the plane is lost',
      intro: [`${LUZ}: “The ranchers up the valley keep my cars in their barns. Coral Court sit on Route 9 and watch who drives up.”`, `${LUZ}: “So we don’t drive. Crates are in your plane. Under eighty metres over each ring and press Z. Then bring her home.”`],
      outro: [`${LUZ}: “Four crates, four happy farmers, nobody on Route 9 any the wiser.”`, `${LUZ}: “Somebody at the casino wants out of Marisol. I may need you for that.”`],
      shot: { at: V(AIRPORT.plane.x - 30, 8, AIRPORT.plane.z - 26), look: V(AIRPORT.plane.x, 1, AIRPORT.plane.z) },
      begin: (j) => {
        j.zones = ZONES.map(([name, x, z]) => {
          const y = ph.h(x, z), ring = groundRing(w.scene, ORANGE, 24);
          ring.position.set(x, y + 0.3, z);
          const col = lightColumn(w.scene, ORANGE, 2.2, 90);
          col.position.set(x, y, z);
          return { name, pos: V(x, y, z), ring, col, hit: false };
        });
        j.crates = [];
        j.left = 10;
        j.ghost = groundRing(w.scene, 0xffffff, 3.5);
        j.ghost.visible = false;
        j.why = null;
      },
      resume: (j, k) => {
        if (k < 1) return;
        const pl = g.planes[0];
        pl.reset();
        put(pl.pos.x - 3, pl.pos.z - 3, 0);
        g.plane = pl;
        g.enter(pl, pl.seat, 'drive');
        g.hud.toast('Back on the stand with ten crates. Fly low over each orange ring and press Z.');
      },
      end: (j) => {
        for (const z of j.zones || []) { z.ring.removeFromParent(); z.col.removeFromParent(); }
        for (const c of j.crates || []) c.mesh.removeFromParent();
        j.ghost?.removeFromParent();
        J.prog = null;
      },
      lost: (j) => j.why,
      hits: (j) => j.zones.filter((z) => z.hit).length,
      tick: (j, dt) => {
        const pl = g.vehicle && g.planes.includes(g.vehicle) ? g.vehicle : null;
        for (const z of j.zones) { z.ring.visible = z.col.visible = !z.hit; z.col.material.opacity = 0.14 + Math.sin(g.time * 2) * 0.05; }
        // crates in the air: they keep the plane's speed, then the canopy opens and they drift down
        for (const c of j.crates) {
          if (c.down) continue;
          c.t += dt;
          if (c.t > 0.7) { c.mesh.userData.chute.visible = true; c.v.x *= Math.exp(-1.1 * dt); c.v.z *= Math.exp(-1.1 * dt); c.v.y = Math.max(c.v.y - 9.8 * dt, -8); }
          else c.v.y -= 9.8 * dt;
          c.mesh.position.addScaledVector(c.v, dt);
          const gy = Math.max(ph.h(c.mesh.position.x, c.mesh.position.z), SEA);
          if (c.mesh.position.y <= gy + 0.35) {
            c.down = true;
            c.mesh.position.y = gy + 0.35;
            c.mesh.userData.chute.visible = false;
            const z = j.zones.find((o) => !o.hit && flat(o.pos, c.mesh.position) < 24);
            g.fx.dust(c.mesh.position.x, gy + 0.3, c.mesh.position.z, 0, 1, 0, 0.7, 0.62, 0.5);
            if (z) { z.hit = true; g.audio.chime(true); g.hud.toast(`Right on ${z.name}. ${4 - m5.hits(j)} to go.`); }
            else g.hud.toast(c.high ? 'Too high: the wind took it.' : 'Missed the ring. Lead it more: the crate carries on forward.');
          }
        }
        if (!pl || J.step !== 1) { j.ghost.visible = false; return; }
        // the key list at the bottom left gains the drop
        if (g.hud.cache?.keys === 'plane' && !g.hud.el.keys.textContent.includes('Drop a crate')) g.hud.el.keys.insertAdjacentHTML('afterbegin', '<li><kbd>Z</kbd>Drop a crate</li>');
        // where a crate let go now would come down, drawn on the ground while a ring is close
        const cp = Math.cos(pl.pitch || 0), v = _v.set(Math.sin(pl.yaw) * cp * pl.v, pl.airborne ? pl.sink : 0, Math.cos(pl.yaw) * cp * pl.v);
        const land = m5.predict(pl.pos, v);
        const close = j.zones.some((z) => !z.hit && flat(z.pos, pl.pos) < 420);
        j.ghost.visible = close && !!land;
        if (land) j.ghost.position.set(land.x, ph.h(land.x, land.z) + 0.35, land.z);
        const sheet = g.hud.sheetOpen || g.life.busy;
        if (!sheet && g.input.hit('KeyZ')) {
          if (j.left <= 0) return g.hud.toast('No crates left.');
          j.left--;
          const mesh = crateMesh(w.scene);
          mesh.position.set(pl.pos.x - v.x * 0.05, pl.pos.y - 1.5, pl.pos.z - v.z * 0.05);
          const agl = pl.pos.y - Math.max(ph.h(pl.pos.x, pl.pos.z), SEA);
          j.crates.push({ mesh, v: v.clone(), t: 0, down: false, high: agl > 95 });
          g.audio.thud(0.4);
          if (agl > 95) g.hud.toast('That is high. Come down under eighty metres.');
        }
        bar(`Crates left: ${j.left}`, j.left / 10);
        if (j.left <= 0 && j.crates.every((c) => c.down) && m5.hits(j) < 4) j.why = 'Out of crates before every ranch had one.';
      },
      predict: (p, v) => {
        const q = p.clone(), u = v.clone();
        for (let t = 0, k = 0; k < 400; k++, t += 0.05) {
          if (t > 0.7) { u.x *= Math.exp(-1.1 * 0.05); u.z *= Math.exp(-1.1 * 0.05); u.y = Math.max(u.y - 9.8 * 0.05, -8); } else u.y -= 9.8 * 0.05;
          q.addScaledVector(u, 0.05);
          if (q.y <= Math.max(ph.h(q.x, q.z), SEA) + 0.35) return q;
        }
        return null;
      },
      steps: [
        { text: 'Get into your plane on the private stand at Meridian International', at: () => g.planes[0].pos, until: () => !!g.vehicle && g.planes.includes(g.vehicle), then: () => g.hud.toast('Ten crates aboard. Fly low over each orange ring and press Z.') },
        { text: (j) => `Drop a crate in the orange ring at each of the four ranches up Sundown Valley: fly in under 80 m and press Z · ${m5.hits(j)} of 4`, at: (j) => { const me = g.focusPos; let best = null, bd = Infinity; for (const z of j.zones) if (!z.hit && flat(z.pos, me) < bd) { bd = flat(z.pos, me); best = z.pos; } return best; }, high: false, checkpoint: true, timed: 420, late: 'Too slow. The ranchers have gone to bed.', until: (j) => m5.hits(j) >= 4, then: () => { J.prog = null; g.hud.toast('All four. Now bring her home.'); } },
        { text: 'Land on the runway at Meridian International and come to a stop', at: () => V(AIRPORT.runway.x0 + 120, 0.2, AIRPORT.runway.z), untimed: true, until: () => g.vehicle && g.planes.includes(g.vehicle) && !g.vehicle.airborne && g.vehicle.v < 3 && g.vehicle.pos.x > AIRPORT.x0 },
      ],
    };

    // ------------------------------------------------------------ 6 · lead a car to safety
    const casino = free(P.casinoDoor.x - 9, P.casinoDoor.z - 6);
    const dest6 = V(P.terminal.x, 0, P.terminal.z + 12);
    const m6 = {
      name: 'Lead the Way', pay: 7000, par: 300,
      brief: 'Arlo keeps the books at the Silver Reef Casino and wants out of Marisol before Coral Court notice. His driver follows you to Meridian International. Lead, and keep him alive.',
      fails: 'Arlo’s car is destroyed or you leave him behind',
      intro: [`${LUZ}: “Arlo keeps the casino’s books. He has decided he would rather keep breathing. He has a flight at six.”`, `${LUZ}: “His driver will follow you, not the other way round. Lead him over the causeway to the airport. Coral Court will try to stop it.”`],
      outro: [`${ARLO}: “I am so sorry about your car. And the causeway. And, well. Thank you.”`, `${LUZ}: “Arlo left me a present: where Coral Court’s bookkeeper takes his lunch. Next time, we listen.”`],
      shot: { at: V(casino.x + 20, 6, casino.z + 16), look: casino },
      begin: (j) => {
        j.vip = new Driver(g, casino.x, casino.z, 0, { style: 'sedan', color: 0x8a9199 });
        j.vip.car.name = 'Arlo’s car';
        j.vip.car.hp = j.vip.car.full = 420;
        j.chasers = [];
        j.sprung = [false, false, false];
        j.follow = 0;
        j.away = 0;
        j.why = null;
      },
      end: (j) => { j.vip?.dispose(); for (const d of j.chasers || []) d.dispose(); F.clear('luz6'); J.prog = null; },
      lost: (j) => j.why || ((j.vip.car.wrecked || j.vip.car.burn > 0) && 'They got Arlo.'),
      tick: (j, dt) => {
        const vip = j.vip, c = vip.car, me = g.focusPos;
        vip.update(dt);
        tidy('luz6');
        if (J.step !== 1) return;
        // he follows: to a point a little behind you, and stops when he is there
        if ((j.follow -= dt) <= 0) {
          j.follow = 0.7;
          const mine = g.vehicle && g.vehicle === g.car ? g.car : null;
          const d = flat(c.pos, me);
          if (d > 20 && !(c.hp <= 0)) vip.goTo(me.x - (mine ? Math.sin(mine.yaw) * 9 : 0), me.z - (mine ? Math.cos(mine.yaw) * 9 : 0), clamp((mine ? Math.abs(mine.speed) : 6) + (d > 60 ? 8 : 3), 9, 30));
          else vip.wait();
        }
        // three ambushes on the way: at the casino, on the causeway, and in Meridian
        const ahead = (k) => { const n = vip.to || vip.from || g.heat.nearest(c.pos.x, c.pos.z); return n ? V(n.x, 0, n.z) : V(c.pos.x, 0, c.pos.z); };
        if (!j.sprung[0] && flat(c.pos, casino) > 30) {
          j.sprung[0] = true;
          gang('luz6', [[casino.x - 6, casino.z + 30, 'smg', 100], [casino.x + 8, casino.z + 36], [casino.x - 10, casino.z - 30]]);
          g.hud.toast('Gunmen outside the casino. Keep moving.');
        }
        if (!j.sprung[1] && c.pos.x > -880) {
          j.sprung[1] = true;
          for (const [dx, dz] of [[-70, -3], [-90, 3]]) { const d = coralCar(c.pos.x + dx, c.pos.z + dz, Math.PI / 2, { style: 'muscle', color: 0xff5fb0 }); d.car.hp = d.car.full = 160; j.chasers.push(d); }
          g.hud.toast('Two cars coming up behind him. They mean to ram him. Stop them.');
        }
        if (!j.sprung[2] && c.pos.x > -150) {
          j.sprung[2] = true;
          const a = ahead();
          gang('luz6', [[a.x + 9, a.z + 9, 'rifle', 110], [a.x - 9, a.z + 9], [a.x + 9, a.z - 9, 'smg', 100], [a.x - 9, a.z - 9]]);
          g.hud.toast('A roadblock at the next crossing. Clear it before he drives into it.');
        }
        for (const d of j.chasers) {
          if (d.car.wrecked || d.car.burn > 0) continue;
          if ((d.t = (d.t ?? 0) - dt) <= 0) { d.t = 0.5; d.goTo(c.pos.x, c.pos.z, 30); }
          d.update(dt);
          const hit = bump(d.car, c);
          if (hit > 2.5) { c.hp -= (hit - 2) * 9; g.fx.sparks(c.pos.x, c.pos.y + 0.7, c.pos.z, 0, 1, 0, 10); g.audio.thud(0.6); }
        }
        // gunmen within reach pour fire into his car
        for (const f of F.list) {
          if (f.tag !== 'luz6' || f.dead || f.fall) continue;
          const d = flat(f, c.pos);
          if (d > 42 || (f.vipT = (f.vipT ?? Math.random() * 1.5) - dt) > 0) continue;
          f.vipT = 1 + Math.random() * 1.2;
          fireAt(g, _v.set(f.x, f.y + 1.4, f.z), c.pos.clone().setY(c.pos.y + 0.9));
          if (Math.random() < 0.45) { c.hp -= 6 + Math.random() * 6; g.fx.sparks(c.pos.x, c.pos.y + 0.9, c.pos.z, 0, 1, 0, 4); }
        }
        if (c.hp <= 0 && !(c.burn > 0)) g.combat.hitCar('own', c, 1);
        bar('Arlo’s car', c.health);
        j.away = flat(me, c.pos) > 260 ? j.away + dt : 0;
        if (j.away > 14) j.why = 'You left Arlo behind. Coral Court found him first.';
      },
      steps: [
        { text: 'Get into a car and pull up by Arlo’s grey saloon outside the Silver Reef Casino on Coral Parade', at: (j) => j.vip.car.pos, until: (j) => inCar() && near(j.vip.car.pos, 24), then: () => g.hud.toast(`${ARLO}: “You lead, I follow. Not too fast, please. I get carsick.”`) },
        { text: 'Lead Arlo’s car to the terminal at Meridian International, over the causeway: he follows you, so keep him close and keep him alive', at: () => dest6, checkpoint: true, until: (j) => flat(j.vip.car.pos, dest6) < 40 },
      ],
    };

    // ------------------------------------------------------------ 7 · follow a man on foot through the crowds
    const diner = free(P.dinerDoor.x - 6, P.dinerDoor.z);
    const meet = free(P.casinoDoor.x - 3, P.casinoDoor.z + 6);
    const route7 = [V(-1331, 0, 214), V(-1331, 0, 140), V(-1331, 0, 60), V(-1331, 0, 9), V(-1331, 0, -22), meet].map((p) => free(p.x, p.z));
    const m7 = {
      name: 'Shadow', pay: 6500, par: 240,
      brief: 'Nico Brask keeps Coral Court’s books and walks to every meeting. Follow him through Marisol on foot to whoever he is meeting, and hear what they say. He looks back.',
      fails: 'Nico sees you following him, or you lose him',
      intro: [`${LUZ}: “Nico Brask counts Coral Court’s money and hates cars. He walks everywhere. Today he walks to a meeting.”`, `${LUZ}: “Follow him. When he turns round, be somebody else: be in a crowd, be still, be far. I want to know who he meets.”`],
      outro: [`${LUZ}: “Vass himself. Tomorrow night, at the villa on the north shore where my people sleep. In an armoured car, with everyone he has.”`, `${LUZ}: “Good. Then we know where he will be.”`],
      shot: { at: V(diner.x + 14, 4, diner.z - 12), look: diner },
      begin: (j) => {
        j.nico = new Figure(g, look(false, 'Business_Male_05', { shirt: 0xe9e4d8 }), diner.x, diner.z, Math.PI);
        j.sal = new Figure(g, look(false, 'Male_Adult_01'), meet.x + 1.6, meet.z + 0.8, -Math.PI / 2);
        j.sus = 0;
        j.far = 0;
        j.glance = 6;
        j.looking = 0;
        j.listen = 0;
        j.why = null;
      },
      resume: (j, k) => { if (k >= 1) j.nico.walk(route7, 1.45); },
      end: (j) => { j.nico?.dispose(); j.sal?.dispose(); J.prog = null; },
      lost: (j) => j.why,
      tick: (j, dt) => {
        const n = j.nico, me = g.focusPos;
        n.update(dt);
        j.sal.face(n.x, n.z);
        j.sal.update(dt);
        if (J.step < 1) return;
        const d = flat(me, n.pos);
        // now and then he stops and looks back the way he came
        if (J.step === 1) {
          if (j.looking > 0) {
            if ((j.looking -= dt) <= 0) n.paused = false;
          } else if ((j.glance -= dt) <= 0 && !n.arrived) {
            j.glance = 7 + Math.random() * 5;
            j.looking = 2.4;
            n.paused = true;
            n.want = n.yaw + Math.PI;
          }
        }
        const watching = j.looking > 0 || J.step === 2;
        let rise = 0;
        if (watching && d < 24) {
          const off = Math.abs(angleDelta(n.yaw, Math.atan2(me.x - n.x, me.z - n.z)));
          _v.set(me.x - n.x, 0, me.z - n.z).normalize();
          const seen = off < 1.2 && ph.raycast(n.x, n.pos.y + 1.6, n.z, _v.x, 0, _v.z, d) >= d - 0.6;
          if (seen) {
            const crowd = g.npcs.list.filter((o) => !o.fall && o.c.root.visible && Math.hypot(o.x - me.x, o.z - me.z) < 4).length;
            rise = (1.3 - d / 24) * (crowd >= 2 ? 0.25 : crowd ? 0.55 : 1) * (g.speedNow > 1 ? 1.3 : 0.7) * 0.6;
          }
        }
        if (d < 5) rise += 0.22;
        if (g.vehicle) rise += 0.35;
        j.sus = clamp(j.sus + (rise ? rise * dt : -0.06 * dt), 0, 1);
        if (j.sus > 0.02) bar(j.sus > 0.6 ? 'He is very nearly sure' : watching ? 'He is looking your way' : 'He is uneasy', j.sus);
        else J.prog = null;
        if (j.sus >= 1) j.why = 'He made you. He has gone to ground, and so has the meeting.';
        j.far = d > 70 ? j.far + dt : 0;
        if (j.far > 8) j.why = 'You lost him.';
        if (J.step === 2) {
          if (d < 16 && j.sus < 1) j.listen += dt / 7;
          if (j.listen > 0 && j.sus < 0.03) bar('Listening', j.listen);
          n.face(j.sal.x, j.sal.z);
        }
      },
      steps: [
        { text: 'Go on foot to the Moonrise Diner on Coral Parade, Marisol, and wait near the door for Nico Brask', at: () => diner, until: () => onFoot() && near(diner, 35), then: (j) => { j.nico.walk(route7, 1.45); g.hud.toast('There he is, in the white shirt. Give him room.'); } },
        { text: 'Follow Nico on foot. When he looks back, be in a crowd, be still, or be far away', at: (j) => j.nico.pos, checkpoint: true, until: (j) => j.nico.arrived },
        { text: 'Creep up behind Nico outside the Silver Reef Casino, within 15 m, and listen: stay out of his sight', at: (j) => j.nico.pos, until: (j) => j.listen >= 1 },
      ],
    };

    // ------------------------------------------------------------ 8 · hold the villa
    const V8 = P.villa, villaGate = V8.gate, front = V8.front;
    const yard = free(V8.gate.x - 8, V8.gate.z - 14);
    const jetty = V(V8.moorings[0].x + 4, 0, V8.moorings[0].z + 22);
    const m8 = {
      name: 'Corallina', pay: 25000, par: 360, passed: 'Marisol is quiet',
      brief: 'Vass is coming for Luz’s people at Villa Corallina, by road, by sea, and in his armoured car. Hold the villa and end Coral Court.',
      fails: 'you leave the villa to them',
      intro: [`${LUZ}: “My people sleep at Corallina when the owner is away. Vass knows that now. He’s coming tonight with everyone he has left.”`, `${LUZ}: “There’s a Lance launcher by the pool with four rockets. Save them for the armoured car.”`],
      outro: [`${LUZ}: “That’s the end of Coral Court. Marisol can sleep.”`, `${LUZ}: “The night desk is half yours, for as long as you want it. Come and find me when you’re bored.”`],
      shot: { at: V(villaGate.x + 26, 8, villaGate.z + 22), look: front },
      begin: (j) => {
        j.luz = new Figure(g, { ...randomLook(chain.r, true), model: 'Business_Female_04', shirt: 0x15171b }, front.x + 1.5, front.z + 1.5, 0);
        j.cars = [];
        j.boats = [];
        j.boss = null;
        j.why = null;
        const C = g.combat;
        if (!C.owned.launcher) { C.owned.launcher = true; C.mags.launcher = 1; C.ammo.launcher += 3; } else C.ammo.launcher += 4;
        g.life.armor = 100;
      },
      end: (j) => {
        j.luz?.dispose();
        for (const d of j.cars || []) d.dispose();
        for (const s of j.boats || []) s.dispose();
        j.boss?.dispose();
        F.clear('luz8');
        F.clear('vass');
        J.prog = null;
      },
      lost: (j) => j.why || (J.step >= 1 && flat(g.focusPos, front) > 150 && 'You left the villa to them.'),
      tick: (j, dt) => {
        j.luz.face(g.focusPos.x, g.focusPos.z);
        j.luz.update(dt);
        tidy('luz8');
        for (const d of j.cars) {
          d.update(dt);
          if (!d.unloaded && (d.arrived || (d.t = (d.t || 0) + dt) > 26 || d.car.wrecked || d.car.burn > 0 || flat(d.car.pos, villaGate) < 14)) {
            d.unloaded = true;
            d.wait();
            const c = d.car;
            if (!c.wrecked) gang('luz8', [[c.pos.x + 3, c.pos.z + 2, 'smg', 110], [c.pos.x - 3, c.pos.z + 2], [c.pos.x, c.pos.z - 4, 'rifle', 110]]);
          }
        }
        for (const s of j.boats) {
          s.update(dt);
          if (!s.unloaded && (s.arrived || s.sunk)) {
            s.unloaded = true;
            if (!s.sunk) gang('luz8', [[jetty.x, jetty.z - 4, 'smg', 110, 0.3], [jetty.x, jetty.z - 9, 'pistol', 100, 0.3], [jetty.x, jetty.z - 14, 'rifle', 110, 0.3]]);
          }
        }
        if (j.boss) {
          const B = j.boss, c = B.car;
          B.update(dt);
          if (!(c.burn > 0) && !c.wrecked) {
            // the man on the roof hatch: a machine gun aimed at you
            if ((B.t = (B.t ?? 1.5) - dt) <= 0) {
              B.t = 0.18;
              const d = flat(c.pos, g.focusPos);
              if (d < 60) {
                B.burst = ((B.burst || 0) + 1) % 8;
                if (B.burst < 5) {
                  _v.set(c.pos.x, c.pos.y + 2.1, c.pos.z);
                  fireAt(g, _v, g.focusPos.clone().setY(g.focusPos.y + 1 + (Math.random() - 0.5)), B.burst % 2 === 1);
                  if (Math.random() < 0.16) g.combat.hurtPlayer(5 + Math.random() * 4, c.pos.x, c.pos.z);
                } else B.t = 1.2;
              }
            }
            if (B.arrived && (B.lap = (B.lap || 0) + dt) > 6) { B.lap = 0; const p = [villaGate, yard, free(villaGate.x - 30, villaGate.z - 10)][Math.floor(Math.random() * 3)]; B.goTo(p.x, p.z, 7); }
            bar('Vass’s armoured car', c.health);
          }
        }
      },
      steps: [
        { text: 'Get to Villa Corallina on Marisol’s north shore before Coral Court do', at: () => villaGate, until: () => near(villaGate, 30) || near(front, 40), then: () => g.hud.toast('Luz is at the door. Rockets: press 6. Here they come.') },
        {
          text: (j) => (j.cars.some((d) => !d.unloaded) && !count('luz8') ? 'Two Coral Court cars are coming for the gate: be ready' : `Hold the villa: they are out of the cars · ${count('luz8')} left`), at: (j) => foeAt('luz8')() || j.cars.find((d) => !d.unloaded)?.car.pos || villaGate, checkpoint: true,
          enter: (j) => { for (const [x, z, yaw] of [[villaGate.x + 40, villaGate.z + 120, Math.PI], [-1337, -40, Math.PI]]) { const d = coralCar(x, z, yaw); d.goTo(villaGate.x + (j.cars.length ? -6 : 6), villaGate.z + 8, 16); j.cars.push(d); } },
          until: (j) => j.cars.every((d) => d.unloaded) && count('luz8') === 0,
        },
        {
          text: (j) => (j.boats.some((s) => !s.unloaded) && !count('luz8') ? 'Two boats are making for the jetty: stop them, or meet them there' : `Hold the jetty · ${count('luz8')} left`), at: (j) => foeAt('luz8')() || j.boats.find((s) => !s.sunk)?.pos || jetty, checkpoint: true,
          enter: (j) => { for (const [x, z, side] of [[-1480, -300, -5], [-1490, -330, 5]]) { const s = new Skipper(g, x, z, Math.PI / 2, { hp: 160, top: 14 }); s.follow([V(jetty.x + side, SEA, jetty.z - 24)]); j.boats.push(s); } g.hud.toast('Boats, round the point from the west. They are making for the jetty.'); },
          until: (j) => j.boats.every((s) => s.unloaded) && count('luz8') === 0,
        },
        {
          text: 'Vass is here in his armoured car: stop it. Rockets work best (6)', at: (j) => j.boss?.car.pos, checkpoint: true,
          enter: (j) => {
            const B = (j.boss = coralCar(villaGate.x + 20, villaGate.z + 160, Math.PI, { style: 'suv', color: 0x0e0f11, name: 'Vass’s armoured car' }));
            B.car.hp = B.car.full = 900;
            B.goTo(villaGate.x, villaGate.z + 6, 14);
            gang('luz8', [[villaGate.x + 18, villaGate.z + 16, 'smg', 110], [villaGate.x - 18, villaGate.z + 18, 'rifle', 110]]);
            g.hud.toast('An armoured car with a gun on the roof. Rockets.');
          },
          until: (j) => j.boss.car.burn > 0 || j.boss.car.wrecked,
          then: (j) => {
            const c = j.boss.car;
            J.prog = null;
            gang('vass', [[c.pos.x + 4, c.pos.z + 3, 'rifle', 480]], { hold: false });
            g.hud.toast(`${VASS} is out of the car, and he is not running.`);
          },
        },
        { text: () => `Finish ${VASS}`, at: foeAt('vass'), until: () => count('vass') === 0 && count('luz8') === 0 },
      ],
    };

    return [m1, m2, m3, m4, m5, m6, m7, m8];
  }
}
