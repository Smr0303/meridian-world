import * as THREE from 'three';
import { Driver } from './driver.js';
import { freeSpot, lightColumn } from './storykit.js';
import { V, flat, money, CORAL, REDLINE, Figure, Skipper, fireAt, impact } from './chain-kit.js';
import { randomLook } from '../entities/character.js';
import { clamp, hdr, rng } from '../core/util.js';
import { SEA } from '../world/layout.js';

const LIME = 0xb8ff5a;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

// who runs each place, and how they talk
const STAFF = {
  velvet: 'Desi', // Desi Laurent manages Velvet: everything is “darling”, nothing is a problem until it is
  arms: 'Gus', // Gus Mallory runs Halyard Arms: twenty years in uniform, four words where one would do
  cafe: 'Rosa', // Rosa Delgado runs Café Sol: warm, bossy, keeps a tab on everyone
  fuel: 'Benny', // Benny Szabo runs Fuel & Go: worries out loud
  hotel: 'Ottavia', // Ottavia Reyes is the night manager at the Aurelia: formal, unshockable
  bar: 'Kofi', // Kofi Baptiste runs Salt & Lime: nothing hurries him
  marina: 'Captain Demir', // the harbourmaster at Marisol Marina: salt, weather, opinions
};

/**
 * Work from the businesses you own. Each one, once it is yours, has three jobs of its own, offered
 * one after another from a small lime light beside its gold marker, by whoever runs the place.
 * They run, fail and pay through `game.jobs` like any other job.
 */
export class BizJobs {
  constructor(game) {
    const g = (this.g = game), w = g.world;
    this.r = rng(777);
    this.done = {}; // business id -> how many of its jobs are finished
    this.places = [];
    const sets = this.build();
    for (const a of g.empire.list) {
      const list = sets[a.id];
      if (!list) continue;
      const at = freeSpot(w, a.at.x + 2.8, a.at.z + 1.4);
      const beam = lightColumn(w.scene, LIME, 0.75, 12);
      beam.position.copy(at);
      const b = { id: a.id, name: a.name, at, beam, list, who: STAFF[a.id] };
      list.forEach((j, i) => {
        j.id = `biz-${a.id}-${i + 1}`;
        j.n = i + 1;
        j.biz = a.id;
        j.who = b.who;
        j.at = at;
        j.title = `${a.name} · ${i + 1} of 3`;
        j.where = `at ${a.name}`;
        j.again = `Go back to the lime light at ${a.name} and press E to try again.`;
        j.after = () => this.advance(j);
      });
      this.places.push(b);
      this.done[a.id] = 0;
      w.spots.push({
        pos: at, r: 2.2, first: true, when: () => this.ready(b),
        label: () => { const j = this.next(b); return `${b.who} at ${b.name}: ${j.name} · pays ${money(j.pay)}`; },
        act: () => this.ready(b) && g.jobs.start(this.next(b)),
      });
    }
    this.help = document.createElement('div');
    g.hud.root.querySelector('.help-grid')?.append(this.help);
    g.saves.push({ key: 'bizjobs', get: () => ({ done: this.done }), set: (d) => { Object.assign(this.done, d.done || {}); for (const id in this.done) if (this.done[id] >= 3) this.bonus(id); this.place(); } });
    (g.offers ||= []).push(() => this.offer());
    this.place();
  }

  next(b) { return b.list[this.done[b.id] || 0] || null; }

  ready(b) {
    const g = this.g;
    return g.empire.owns(b.id) && !!this.next(b) && !g.jobs.active && !g.jobs.cab && !g.heat.level;
  }

  /** The nearest business of yours with a job waiting, for the coach to point at when nothing else is asked. */
  offer() {
    const g = this.g, me = g.focusPos;
    let best = null, bd = Infinity;
    for (const b of this.places) if (this.ready(b) && flat(b.at, me) < bd) { bd = flat(b.at, me); best = b; }
    if (!best) return null;
    const j = this.next(best);
    return {
      title: `${best.name} has work`,
      text: bd < 4 && !g.vehicle ? `Press E to start ${j.name}` : `${g.vehicle ? 'Drive' : 'Go'} to the lime light at ${best.name} and press E: ${best.who} has a job for you`,
      target: best.at, name: `${best.name}: ${j.name}`, more: `Pays ${money(j.pay)}.`,
    };
  }

  place() {
    const g = this.g, mine = this.places.filter((b) => g.empire.owns(b.id));
    const lines = !mine.length ? ['Each business you buy has three jobs of its own, offered at a lime light beside its marker.']
      : mine.map((b) => { const j = this.next(b); return j ? `${b.name}: ${j.name} (${(this.done[b.id] || 0) + 1} of 3), from ${b.who}.` : `${b.name}: all three jobs done.`; });
    this.help.innerHTML = `<h5>Your businesses</h5><ul>${lines.map((l) => `<li>${l}</li>`).join('')}</ul>`;
  }

  advance(j) {
    const g = this.g;
    this.done[j.biz] = Math.max(this.done[j.biz] || 0, j.n);
    g.jobs.prog = null;
    this.place();
    if (this.done[j.biz] >= 3) {
      const a = this.bonus(j.biz);
      if (a) g.hud.toast(`${a.name} is doing better for it: it now pays ${money(a.daily)} a day.`);
    }
    if (g.canSave) g.save();
  }

  /** A business whose three jobs are done pays a quarter more each day. */
  bonus(id) {
    const a = this.g.empire.list.find((o) => o.id === id);
    if (!a) return null;
    a.base ??= a.daily;
    a.daily = Math.round(a.base * 1.25);
    return a;
  }

  update(dt, t) {
    const g = this.g;
    for (const b of this.places) {
      const on = this.ready(b);
      b.beam.visible = on;
      if (on) b.beam.material.opacity = 0.2 + Math.sin(t * 2.6 + b.at.x) * 0.06;
    }
    const owned = this.places.filter((b) => g.empire.owns(b.id)).length;
    if (owned !== this.owned) { this.owned = owned; this.place(); }
  }

  // ---------------------------------------------------------------- the jobs, by kind
  build() {
    const g = this.g, w = g.world, P = w.places, J = g.jobs, F = g.foes, ph = w.physics, r = this.r;
    const free = (x, z, hint) => freeSpot(w, x, z, hint);
    const inCar = () => !!g.vehicle && g.vehicle === g.car;
    const onFoot = () => !g.vehicle;
    const near = (p, d) => flat(g.focusPos, p) < d;
    const count = (tag) => F.count(tag);
    const standing = (tag) => F.list.some((o) => o.tag === tag && !o.fall && !o.dead);
    const foeAt = (tag) => () => { const f = F.list.find((o) => o.tag === tag && !o.dead); return f ? V(f.x, f.y, f.z) : null; };
    const bar = (label, k) => { J.prog = { label, k: clamp(k, 0, 1) }; };
    const tidy = (tag) => { for (const f of [...F.list]) if (f.tag === tag && f.dead && f.gone > 4) F.retire(f); };
    const look = (female, model, o = {}) => ({ ...randomLook(r, female), model, ...o });
    const boatNow = () => (g.vehicle && g.vehicle.kind === 'boat' ? g.vehicle : null);
    const spawn = (tag, spots, side, o = {}) => {
      let n = 0;
      for (const [x, z, weapon = 'pistol', hp = 100, y] of spots) {
        const p = free(x, z, y), q = g.focusPos;
        if (F.spawn(p.x, p.y, p.z, Math.atan2(q.x - p.x, q.z - p.z), { weapon, hp, tag, ...(side || {}), ...o })) n++;
      }
      return n;
    };
    const home = (biz) => () => this.places.find((b) => b.id === biz)?.at || P.homeFront;
    const back = (biz, who, name) => ({ text: `Go back to ${who} at ${name}`, at: home(biz), until: () => near(home(biz)(), 8) && (onFoot() || g.speedNow < 6) });
    const shotAt = (p) => ({ at: V(p.x + 16, (p.y || 0) + 6, p.z + 14), look: V(p.x, (p.y || 0) + 1.5, p.z) });
    let uid = 0;

    // ---- a delivery by road: one stop or several, against the clock, sometimes fragile, sometimes slow
    const rush = (o) => {
      const tag = 'rush' + uid++;
      const ride = () => o.ride ? o._car : g.car;
      return {
        ...o.meta,
        begin: (j) => {
          j.why = null; j.over = 0;
          if (o.ride) { const c = (o._car = g.fleet.add(o.ride.x, o.ride.z, o.ride.yaw, { style: o.ride.style, color: o.ride.color })); c.name = o.ride.name; c.hp = c.full = o.ride.hp || 140; c.job = true; }
        },
        end: () => { if (o._car) { o._car.job = false; if (g.vehicle !== o._car) g.fleet.remove(o._car); o._car = null; } J.prog = null; },
        lost: (j) => j.why,
        tick: (j, dt) => {
          const c = ride(), aboard = c && g.vehicle === c;
          if (!aboard || J.step < (o.ride ? 1 : 0)) return;
          if (o.ride && (c.wrecked || c.burn > 0)) j.why = o.fragile?.why || 'The van is a wreck.';
          if (o.fragile) { const k = clamp((c.health - o.fragile.min) / (1 - o.fragile.min), 0, 1); bar(o.cargo, k); if (k <= 0) j.why = o.fragile.why; }
          if (o.cap) {
            j.over = c.kmh > o.cap.kmh ? j.over + dt : Math.max(0, j.over - dt);
            if (!o.fragile || c.kmh > o.cap.kmh * 0.9) bar(c.kmh > o.cap.kmh ? `Too fast: under ${o.cap.kmh} km/h` : `Speed · keep under ${o.cap.kmh} km/h`, c.kmh / o.cap.kmh);
            if (j.over > 2.5) j.why = o.cap.why;
          }
        },
        steps: [
          ...(o.ride ? [{ text: `Get into ${o.ride.name} by the door`, at: () => o._car?.pos, until: () => g.vehicle === o._car }] : [{ text: 'Get into a car: walk up to one and press E', at: () => J.carNear(), until: inCar, skip: inCar }]),
          ...o.stops.map((s, i) => ({
            text: s.text, at: () => s.at, timed: s.timed, late: s.late || 'Too late.', checkpoint: i > 0,
            until: () => (o.ride ? g.vehicle === o._car : inCar()) && near(s.at, 10) && g.speedNow < 4,
            then: () => s.done && g.hud.toast(s.done),
          })),
        ],
      };
    };

    // ---- somebody to collect and drive somewhere, gently
    const chauffeur = (o) => {
      return {
        ...o.meta,
        begin: (j) => {
          j.guest = new Figure(g, o.guest.look, o.pick.x, o.pick.z, o.guest.yaw || 0);
          j.comfort = 1; j.why = null; j.away = 0; j.car = null; j.paps = [];
        },
        end: (j) => { j.guest?.dispose(); for (const d of j.paps || []) d.dispose(); J.prog = null; },
        lost: (j) => j.why,
        tick: (j, dt) => {
          const G = j.guest;
          G.update(dt);
          if (J.step === 1 && j.car) { G.walk([V(j.car.pos.x + Math.cos(j.car.yaw) * 1.8, 0, j.car.pos.z - Math.sin(j.car.yaw) * 1.8)], 1.6); }
          if (J.step !== 2) return;
          const c = j.car;
          if (g.vehicle !== c) { j.away += dt; if (j.away > 10) j.why = `You left ${o.guest.name} sitting in the car.`; } else j.away = 0;
          if (c.bump > 0.15) j.comfort -= c.bump * 0.2;
          if (c.drift > 0.4) j.comfort -= dt * 0.1;
          for (const d of j.paps) {
            if (d.car.wrecked || d.car.burn > 0) continue;
            if ((d.t = (d.t ?? 0) - dt) <= 0) { d.t = 0.6; d.goTo(c.pos.x, c.pos.z, 30); }
            d.update(dt);
            const dd = flat(d.car.pos, c.pos);
            if (dd < 26) { j.comfort -= dt * 0.045; if (Math.random() < dt * 2) g.fx.emit({ x: d.car.pos.x, y: d.car.pos.y + 1.6, z: d.car.pos.z, life: 0.12, size: 1.6, grow: 1, r: 4, g: 4, b: 4, a: 0.9, drag: 0, lift: 0 }); }
            d.lose = dd > 160 ? (d.lose || 0) + dt : 0;
            if (d.lose > 5 && !d.gave) { d.gave = true; d.wait(); g.hud.toast('One of the photographers has given up.'); }
          }
          bar(`${o.guest.name}’s mood`, j.comfort);
          if (j.comfort <= 0) j.why = `${o.guest.name} has had enough and got out at the lights.`;
        },
        steps: [
          { text: o.pickText, at: () => o.pick, until: (j) => inCar() && near(o.pick, 14) && g.speedNow < 3, then: (j) => { j.car = g.car; g.hud.toast(`${o.guest.name} is coming out to the car.`); } },
          { text: `Wait for ${o.guest.name} to get in`, at: (j) => j.guest.pos, until: (j) => j.guest.arrived || flat(j.guest.pos, j.car.pos) < 2.4, then: (j) => {
            j.guest.show(false);
            if (o.paps) for (let k = 0; k < o.paps; k++) { const d = new Driver(g, o.pick.x - 30 - k * 8, o.pick.z + 10, 0, { style: 'bike', color: [0xe9e4d8, 0x2a8fb8][k % 2] }); d.car.name = 'photographer’s bike'; j.paps.push(d); }
            if (o.paps) g.hud.toast('Photographers on bikes. They upset her. Lose them, or stop them.');
          } },
          { text: o.dropText, at: () => o.drop, timed: o.timed, late: `${o.guest.name} is late, and says so.`, checkpoint: false, until: (j) => g.vehicle === j.car && near(o.drop, 11) && g.speedNow < 3, then: (j) => {
            const G = j.guest, c = j.car;
            G.p.x = c.pos.x + Math.cos(c.yaw) * 1.8; G.p.z = c.pos.z - Math.sin(c.yaw) * 1.8; G.p.y = ph.groundAt(G.p.x, G.p.z, c.pos.y + 1);
            G.show(true); G.walk([o.door || o.drop], 1.5); J.prog = null;
          } },
        ],
      };
    };

    // ---- a car that has something of yours: catch it, stop it, take it back
    const thief = (o) => {
      return {
        ...o.meta,
        begin: (j) => {
          j.d = new Driver(g, o.car.x, o.car.z, o.car.yaw, { style: o.car.style, color: o.car.color });
          j.d.car.name = o.car.name;
          j.d.car.hp = j.d.car.full = o.car.hp || 200;
          j.far = 0; j.take = 0; j.why = null;
        },
        resume: (j, k) => { if (k === 1) j.d.flee(o.flee || 20); },
        end: (j) => { j.d?.dispose(); J.prog = null; },
        lost: (j) => j.why,
        tick: (j, dt) => {
          const c = j.d.car;
          j.d.update(dt);
          if (J.step === 1) {
            const mine = inCar() ? g.car : null, hit = mine ? impact(mine, c) : 0;
            if (hit > 2.5 && c.hp > 0) { c.hp -= (hit - 2) * 10; g.fx.sparks(c.pos.x, c.pos.y + 0.7, c.pos.z, 0, 1, 0, 12); }
            if (c.hp <= 0 && !(c.burn > 0)) { c.hp = 0; j.d.wait(); }
            bar(o.car.name, c.health);
            j.far = flat(g.focusPos, c.pos) > 360 ? j.far + dt : 0;
            if (j.far > 10) j.why = 'He got away.';
          }
          if (J.step === 2) {
            j.take = onFoot() && flat(g.player.pos, c.pos) < 3.4 ? j.take + dt / 2 : 0;
            if (j.take > 0) bar(`Taking ${o.prize}`, j.take);
          }
        },
        steps: [
          { text: o.findText, at: (j) => j.d.car.pos, until: (j) => !!g.vehicle && near(j.d.car.pos, 65), then: (j) => { j.d.flee(o.flee || 20); g.hud.toast('He has seen you and he is off. Ram him until he stops.'); } },
          { text: `Stop the ${o.car.name}: ram it until it gives up, or shoot it`, at: (j) => j.d.car.pos, checkpoint: true, timed: 200, late: 'He got away.', until: (j) => j.d.car.hp <= 0 || j.d.car.burn > 0 || j.d.car.wrecked, then: (j) => { j.d.wait(); J.prog = null; g.hud.toast(`Stopped. Now get ${o.prize}.`); } },
          { text: `Get out and take ${o.prize} from the ${o.car.name}`, at: (j) => j.d.car.pos, until: (j) => j.take >= 1, then: () => { J.prog = null; } },
          o.back,
        ],
      };
    };

    // ---- they come to you: hold the place, wave after wave
    const defend = (o) => {
      const tag = 'def' + uid++;
      return {
        ...o.meta,
        begin: (j) => { j.why = null; j.van = null; },
        end: (j) => { F.clear(tag); if (j.van) { j.van.job = false; if (g.vehicle !== j.van) g.fleet.remove(j.van); } J.prog = null; },
        lost: (j) => j.why || (J.step >= 1 && flat(g.focusPos, o.at) > (o.r || 100) && o.leave),
        tick: () => tidy(tag),
        steps: [
          { text: o.goText, at: () => o.at, until: () => near(o.at, 40), skip: () => near(o.at, 40) },
          ...o.waves.map((wave, k) => ({
            text: () => `${o.waveText(k)} · ${count(tag)} left`, at: foeAt(tag), checkpoint: k > 0, timed: o.timed && k === 0 ? o.timed : 0, late: o.late,
            enter: (j) => {
              spawn(tag, wave, o.side, o.calm ? { calm: true } : {});
              if (o.van && k === 0) { const v = (j.van = g.fleet.add(o.van.x, o.van.z, o.van.yaw, { style: 'suv', color: 0x30343b })); v.name = 'getaway van'; v.job = true; }
              if (o.say?.[k]) g.hud.toast(o.say[k]);
            },
            until: () => count(tag) === 0,
          })),
        ],
      };
    };

    // ---- fists only
    const brawl = (o) => {
      const tag = 'fist' + uid++;
      return {
        ...o.meta,
        begin: () => g.combat.draw(false),
        end: () => { F.clear(tag); J.prog = null; },
        lost: () => g.combat.drawn && 'You pulled a gun. That is the end of that job.',
        tick: () => tidy(tag),
        steps: o.rounds.map((round, k) => ({
          text: () => `${o.roundText(k)} · ${F.list.filter((f) => f.tag === tag && !f.fall && !f.dead).length} standing`, at: foeAt(tag), checkpoint: k > 0,
          enter: () => {
            for (const f of [...F.list]) if (f.tag === tag) F.retire(f);
            for (const [x, z, hp = 90, punch = 6] of round) { const p = free(x, z); F.spawn(p.x, p.y, p.z, 0, { weapon: 'fists', hp, punch, tag, model: o.model }); }
            if (o.say?.[k]) g.hud.toast(o.say[k]);
          },
          until: () => !standing(tag),
        })),
      };
    };

    // ---- things to burn or sink
    const torch = (o) => {
      const tag = 'torch' + uid++;
      const gone = (t) => (t.boat ? t.boat.sunk : t.car.wrecked || t.car.burn > 0);
      return {
        ...o.meta,
        begin: (j) => {
          j.targets = o.targets.map((t) => {
            if (t.boat) { const s = new Skipper(g, t.x, t.z, t.yaw || 0, { hp: 150, top: 12 }); if (t.path) s.follow(t.path); return { boat: s, path: t.path }; }
            const c = g.fleet.add(t.x, t.z, t.yaw || 0, { style: t.style || 'suv', color: t.color ?? 0xff4d5e });
            c.name = t.name || 'van'; c.hp = c.full = t.hp || 120; c.job = true; c.parked = true;
            return { car: c };
          });
          spawn(tag, o.guards || [], o.side, { calm: true });
        },
        end: (j) => { for (const t of j.targets || []) { if (t.boat) t.boat.dispose(); else { t.car.job = false; if (!t.car.wrecked && !(t.car.burn > 0) && g.vehicle !== t.car) g.fleet.remove(t.car); } } F.clear(tag); J.prog = null; },
        left: (j) => j.targets.filter((t) => !gone(t)).length,
        tick: (j, dt) => {
          tidy(tag);
          for (const t of j.targets) if (t.boat) {
            t.boat.update(dt);
            if (t.path && t.boat.arrived) t.boat.follow(t.path);
            if (!t.boat.sunk && (t.boat.shootT -= dt) <= 0) {
              t.boat.shootT = 1.4 + Math.random() * 1.6;
              if (flat(t.boat.pos, g.focusPos) < 60) { fireAt(g, _v.set(t.boat.pos.x, t.boat.pos.y + 1.5, t.boat.pos.z), _w.set(g.focusPos.x, g.focusPos.y + 1, g.focusPos.z)); if (Math.random() < 0.25) g.combat.hurtPlayer(5, t.boat.pos.x, t.boat.pos.z); }
            }
          }
          for (const f of F.list) if (f.tag === tag && f.calm && flat(f, g.focusPos) < 40) F.rouse(tag);
        },
        steps: [{ text: (j) => `${o.text} · ${j.left(j)} left`, at: (j) => { const t = j.targets.find((x) => !gone(x)); return t ? (t.boat ? t.boat.pos : t.car.pos) : null; }, timed: o.timed || 0, late: o.late, until: (j) => j.left(j) === 0 }, ...(o.after ? [o.after] : [])],
      };
    };

    // ---- rings on the water, against the clock or against other boats
    const course = (o) => {
      const torus = new THREE.TorusGeometry(6, 0.35, 8, 36);
      return {
        ...o.meta,
        begin: (j) => {
          j.boat = g.fleet.addBoat(o.start.x, o.start.z, o.start.yaw || 0, { color: 0xe9e4d8, trim: LIME, name: o.boatName });
          j.rings = o.rings.map((p) => { const m = new THREE.Mesh(torus, new THREE.MeshBasicMaterial({ color: hdr(LIME, 2), transparent: true, opacity: 0.85 })); m.position.set(p.x, SEA + 3, p.z); m.userData.noAO = true; w.scene.add(m); return m; });
          j.rivals = (o.rivals || []).map((c, k) => { const s = new Skipper(g, o.start.x + (k + 1) * 7, o.start.z + 4, o.start.yaw || 0, { color: c, trim: 0xf4f1ea, top: o.rivalTop || 23, name: 'rival boat' }); return s; });
          j.next = 0; j.why = null;
        },
        end: (j) => {
          for (const m of j.rings || []) m.removeFromParent();
          for (const s of j.rivals || []) s.dispose();
          if (j.boat && g.vehicle !== j.boat) { const i = g.fleet.rides.indexOf(j.boat); if (i >= 0) g.fleet.rides.splice(i, 1); j.boat.group.removeFromParent(); }
          J.prog = null;
        },
        lost: (j) => j.why,
        tick: (j, dt) => {
          j.rings.forEach((m, i) => { m.visible = i >= j.next; m.rotation.y = Math.atan2((o.rings[i + 1] || o.rings[i]).x - o.rings[i].x, (o.rings[i + 1] || o.rings[i]).z - o.rings[i].z) + Math.PI / 2; m.material.opacity = i === j.next ? 0.95 : 0.35; });
          for (const s of j.rivals) {
            s.update(dt);
            if (J.step >= 1 && !s.path && !s.done) s.follow(o.rings.map((p) => V(p.x, SEA, p.z)));
            if (s.arrived && !s.done) { s.done = true; if (j.next < o.rings.length) j.why = 'A rival boat crossed the line first.'; }
          }
          if (o.melt && J.step >= 1) bar(o.melt, J.clock / o.timed);
        },
        steps: [
          { text: `Get into the ${o.boatName} at the ${o.startName}`, at: (j) => j.boat.pos, until: (j) => g.vehicle === j.boat, then: () => o.go && g.hud.toast(o.go) },
          ...o.rings.map((p, i) => ({
            text: i === o.rings.length - 1 ? o.lastText : `${o.ringText} · ring ${i + 1} of ${o.rings.length}`, at: () => V(p.x, SEA + 3, p.z), timed: i === 0 ? o.timed : 0, late: o.late,
            until: (j) => g.vehicle === j.boat && flat(j.boat.pos, p) < 11, then: (j) => { j.next = i + 1; g.audio.chime(); },
          })),
        ],
      };
    };

    // ---- stop by the buoys and haul up what is underneath
    const haul = (o) => {
      const tag = 'haul' + uid++;
      return {
        ...o.meta,
        begin: (j) => {
          j.buoys = o.buoys.map((p) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 1.2, 12), new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.5, emissive: 0x332200 })); m.position.set(p.x, SEA + 0.2, p.z); w.scene.add(m); return m; });
          j.haul = 0; j.why = null;
          j.raider = o.raider ? new Skipper(g, o.raider.x, o.raider.z, 0, { hp: 170, top: 19 }) : null;
        },
        // the buoys before the checkpoint have already given up their crates
        resume: (j, k) => { for (let i = 0; i < k - 1; i++) j.buoys[i].visible = false; },
        end: (j) => { for (const m of j.buoys || []) m.removeFromParent(); j.raider?.dispose(); J.prog = null; },
        lost: (j) => j.why,
        tick: (j, dt) => {
          j.buoys.forEach((m, i) => { m.position.y = SEA + 0.2 + Math.sin(g.time * 1.4 + i) * 0.12; });
          const k = J.step - 1, b = boatNow();
          if (k >= 0 && k < o.buoys.length) {
            j.haul = b && flat(b.pos, o.buoys[k]) < 9 && b.kmh < 15 ? j.haul + dt / 3 : 0;
            if (j.haul > 0) bar('Hauling it up', j.haul);
          }
          const R = j.raider;
          if (R) {
            R.update(dt);
            if (J.step >= 2 && !R.target && !R.sunk) { R.hunt(() => g.focusPos, 20, 16); g.hud.toast('A Coral Court boat wants your salvage. Sink it or outrun it.'); }
            if (!R.sunk && R.target && (R.shootT -= dt) <= 0) { R.shootT = 1.4 + Math.random() * 1.5; if (flat(R.pos, g.focusPos) < 65) { fireAt(g, _v.set(R.pos.x, R.pos.y + 1.5, R.pos.z), _w.set(g.focusPos.x, g.focusPos.y + 1, g.focusPos.z)); if (Math.random() < 0.28) { g.combat.hurtPlayer(5, R.pos.x, R.pos.z); b?.hit(6, false); } } }
          }
        },
        steps: [
          { text: o.boatText, at: () => { const s = g.fleet.rides.find((x) => x.kind === 'boat' && !x.lost && !(x.down > 0)); return s ? s.pos : null; }, until: () => !!boatNow() && !boatNow().lost },
          ...o.buoys.map((p, i) => ({ text: `Stop beside yellow buoy ${i + 1} of ${o.buoys.length} and haul up the crate`, at: () => V(p.x, SEA, p.z), checkpoint: i > 0, until: (j) => j.haul >= 1, then: (j) => { j.haul = 0; j.buoys[i].visible = false; J.prog = null; g.audio.chime(); } })),
          { text: o.backText, at: () => o.backAt, until: () => !!boatNow() && flat(boatNow().pos, o.backAt) < 24 },
        ],
      };
    };

    // ---- a man on foot who runs
    const footchase = (o) => {
      return {
        ...o.meta,
        begin: (j) => { j.runner = new Figure(g, o.runner.look, o.runner.at.x, o.runner.at.z, o.runner.yaw || 0); j.far = 0; j.why = null; },
        end: (j) => { j.runner?.dispose(); J.prog = null; },
        lost: (j) => j.why,
        tick: (j, dt) => {
          const R = j.runner;
          R.update(dt);
          if (J.step !== 1) return;
          if (R.arrived) R.walk(o.route.slice().reverse(), 6.1);
          const d = flat(g.focusPos, R.pos);
          j.far = d > 85 ? j.far + dt : 0;
          if (j.far > 6) j.why = `${o.runner.name} got away.`;
          bar(`${o.runner.name} · ${Math.round(d)} m ahead`, 1 - d / 85);
        },
        steps: [
          { text: o.findText, at: (j) => j.runner.pos, until: (j) => near(j.runner.pos, 22), then: (j) => { j.runner.walk(o.route, 6.1); g.hud.toast(`${o.runner.name} has seen you. He is running: Shift to sprint after him.`); } },
          { text: `Catch ${o.runner.name}: run him down on foot and get right up to him`, at: (j) => j.runner.pos, checkpoint: false, until: (j) => onFoot() && flat(g.player.pos, j.runner.pos) < 1.7, then: (j) => { const R = j.runner; R.stop(); R.p.knock(V(Math.sin(g.player.yaw) * 2, 0.6, Math.cos(g.player.yaw) * 2)); g.audio.punch(); J.prog = null; g.hud.toast(o.caught); } },
          o.back,
        ],
      };
    };

    // ---- stops to call at, standing by each for a moment
    const collect = (o) => {
      const tag = 'col' + uid++;
      return {
        ...o.meta,
        begin: (j) => { j.k = 0; j.why = null; },
        end: () => { F.clear(tag); J.prog = null; },
        lost: (j) => j.why,
        tick: (j, dt) => {
          tidy(tag);
          const s = o.stops[J.step - (o.car ? 1 : 0)];
          if (!s) return;
          j.k = near(s.at, 3.2) && (o.car ? true : onFoot()) && g.speedNow < 2 ? j.k + dt / (o.hold || 2.5) : 0;
          if (j.k > 0) bar(s.doing, j.k);
        },
        steps: [
          ...(o.car ? [{ text: 'Get into a car: walk up to one and press E', at: () => J.carNear(), until: inCar, skip: inCar }] : []),
          ...o.stops.map((s, i) => ({
            text: s.text, at: () => s.at, timed: i === 0 ? o.timed || 0 : 0, late: o.late, checkpoint: i > 0,
            until: (j) => j.k >= 1, then: (j) => { j.k = 0; J.prog = null; if (s.fight) { spawn(tag, s.fight, o.side); g.hud.toast(s.fightSay); } else g.audio.chime(); },
          })),
          ...(o.stops.some((s) => s.fight) ? [{ text: () => `He would rather fight: ${count(tag)} left`, at: foeAt(tag), until: () => count(tag) === 0 }] : []),
          o.back,
        ],
      };
    };

    // ---- bottles on a fence
    const range = (o) => {
      return {
        ...o.meta,
        begin: (j) => {
          const mat = new THREE.MeshStandardMaterial({ color: 0x2f6b4f, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.85 });
          const glass = new THREE.CylinderGeometry(0.07, 0.08, 0.32, 8);
          const post = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.9 });
          j.bottles = o.targets.map(([x, z]) => {
            const y = ph.groundAt(x, z, 4);
            const stand = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.1, 0.3), post);
            stand.position.set(x, y + 0.55, z);
            const m = new THREE.Mesh(glass, mat);
            m.position.set(x, y + 1.26, z);
            w.scene.add(stand, m);
            return { m, stand, hit: false };
          });
          j.slot = null; j.why = null;
        },
        end: (j) => { for (const b of j.bottles || []) { b.m.removeFromParent(); b.stand.removeFromParent(); } J.prog = null; },
        lost: (j) => j.why,
        left: (j) => j.bottles.filter((b) => !b.hit).length,
        tick: (j) => {
          if (J.step !== 1) return;
          if (!onFoot() || flat(g.player.pos, o.stand) > 6) { bar('Stay at the firing line', 0); return; }
          // a round has gone: the camera's line of sight is where it went
          const C = g.combat;
          if (C.slot === j.slot && C.mags[C.slot] < j.mag) {
            g.camera.getWorldDirection(_v);
            const o0 = g.camera.position, W = C.weapon, wide = W.pellets ? 0.06 : 0.025;
            for (const b of j.bottles) {
              if (b.hit) continue;
              _w.subVectors(b.m.position, o0);
              const along = _w.dot(_v);
              if (along < 0) continue;
              const miss = _w.addScaledVector(_v, -along).length();
              if (miss < 0.2 + along * wide) {
                b.hit = true; b.m.visible = false;
                g.fx.sparks(b.m.position.x, b.m.position.y, b.m.position.z, 0, 1, 0, 10);
                if (!W.pellets) break;
              }
            }
          }
          j.slot = C.slot; j.mag = C.mags[C.slot];
          bar(`Bottles left: ${j.left(j)}`, j.left(j) / o.targets.length);
        },
        steps: [
          { text: o.goText, at: () => o.stand, until: () => onFoot() && near(o.stand, 4), then: () => g.hud.toast(o.go) },
          { text: (j) => `${o.shootText} · ${j.left(j)} left`, at: () => o.stand, timed: o.timed, late: o.late, until: (j) => j.left(j) === 0 },
          o.back,
        ],
      };
    };

    // ---- take back what they took, from under their noses
    const stealback = (o) => {
      const tag = 'steal' + uid++;
      return {
        ...o.meta,
        begin: (j) => {
          const v = (j.van = g.fleet.add(o.van.x, o.van.z, o.van.yaw, { style: o.van.style || 'suv', color: o.van.color }));
          v.name = o.van.name; v.hp = v.full = 220; v.job = true; v.parked = true;
          spawn(tag, o.guards, o.side, { calm: true });
          j.why = null;
        },
        end: (j) => { F.clear(tag); if (j.van) { j.van.job = false; if (g.vehicle !== j.van && flat(j.van.pos, g.focusPos) > 50) g.fleet.remove(j.van); } J.prog = null; },
        lost: (j) => j.why || ((j.van.wrecked || j.van.burn > 0) && o.wreck),
        tick: (j) => { tidy(tag); if (flat(j.van.pos, g.focusPos) < 45) F.rouse(tag); if (g.vehicle === j.van) bar(o.van.name, j.van.health); },
        steps: [
          { text: o.findText, at: (j) => j.van.pos, until: (j) => near(j.van.pos, 45), then: () => g.hud.toast(o.seen) },
          { text: `Take the ${o.van.name}: get in and drive`, at: (j) => j.van.pos, checkpoint: true, until: (j) => g.vehicle === j.van },
          { text: o.backText, at: () => o.backAt, until: (j) => g.vehicle === j.van && near(o.backAt, 12) && g.speedNow < 4 },
        ],
      };
    };

    const meta = (biz, name, pay, par, brief, fails, intro, outro, near0) => ({ meta: { name, pay, par, brief, fails, intro, outro, retry: true, shot: shotAt(near0 || this.g.empire.list.find((a) => a.id === biz).at) } });
    const W = (p, dx = 0, dz = 0) => free(p.x + dx, p.z + dz);
    const D = STAFF;

    // ================================================================ Velvet
    const club = P.clubDoor;
    const velvet = [
      brawl({
        ...meta('velvet', 'Velvet Rope', 1800, 90, 'A stag party has decided the queue outside Velvet is theirs. Fists only: nobody draws a gun at the door of a club.', 'you draw a gun',
          [`${D.velvet}: “Darling, there is a stag party in my queue, and they have started singing.”`, `${D.velvet}: “Persuade them to go home. Gently. With your hands. No guns at my door, ever.”`],
          [`${D.velvet}: “The queue is beautiful again. Have a drink on the house. Have three.”`]),
        model: 'Male_Adult_16',
        rounds: [[[club.x - 6, club.z + 8, 85, 6], [club.x + 3, club.z + 10, 85, 6], [club.x + 8, club.z + 6, 85, 6]], [[club.x - 4, club.z + 9, 170, 10], [club.x + 5, club.z + 11, 95, 7]]],
        roundText: (k) => (k ? 'The best man wants a go: knock him down, fists only (F or click)' : 'Knock down the stag party in Velvet’s queue, fists only (F or click)'),
        say: [null, 'The best man has taken his jacket off.'],
      }),
      chauffeur({
        ...meta('velvet', 'The Headliner', 2600, 200, 'Velvet’s headline DJ lands at Meridian International in ten minutes. Fetch her, and get her there smooth: she hates being thrown about.', 'she has had enough of your driving, or you are too late',
          [`${D.velvet}: “Sola is on the decks at midnight and on a plane right now. Bring her from the airport, darling.”`, `${D.velvet}: “Drive like you are carrying a wedding cake. She will tell me if you don’t.”`],
          [`Sola: “That was the smoothest ride I have had in this city. Tell Desi I said so.”`, `${D.velvet}: “She said so. Twice. You are a treasure.”`]),
        guest: { name: 'Sola', look: look(true, 'Female_Party_02') },
        pick: W(P.terminal, 0, 14), door: club, drop: W(club, 0, 8),
        pickText: 'Drive to the terminal at Meridian International and stop by the kerb for Sola', dropText: 'Drive Sola to Velvet on the harbour front, smoothly: no knocks, no sliding', timed: 210,
      }),
      thief({
        ...meta('velvet', 'Bad Press', 3200, 160, 'A photographer got pictures of a city councillor dancing on Velvet’s bar. Stop his car and bring Desi the camera.', 'he gets away with the pictures',
          [`${D.velvet}: “A councillor danced on my bar last night. Beautifully. A photographer saw it, less beautifully.”`, `${D.velvet}: “Yellow hatchback, by the Galleria. I want that camera, darling. I don’t care how.”`],
          [`${D.velvet}: “Oh, these are lovely. I shall frame one for the office and burn the rest.”`]),
        car: { x: 263, z: -30, yaw: 0, style: 'hatch', color: 0xf2c230, name: 'yellow hatchback', hp: 200 }, prize: 'the camera',
        findText: 'Find the photographer’s yellow hatchback parked outside the Galleria, Eastside', back: back('velvet', 'Desi', 'Velvet'),
      }),
    ];

    // ================================================================ Halyard Arms
    const gun = P.gunDoor;
    const beachRange = V(122, 0, 356);
    const arms = [
      rush({
        ...meta('arms', 'Live Rounds', 3500, 230, 'The sheriff in Cinder Springs has ordered ammunition and does not like waiting. Drive the van up Route 9: fast, but every knock could set it off.', 'the van takes too many knocks, or the clock runs out',
          [`${D.arms}: “Ammunition. Sheriff, Cinder Springs. Up Route 9.”`, `${D.arms}: “Drive fast. Don’t hit anything. Both matter.”`],
          [`${D.arms}: “Sheriff called. Said thanks. Rare.”`]),
        ride: { x: gun.x + 6, z: gun.z - 6, yaw: Math.PI / 2, style: 'suv', color: 0x4a5236, name: 'the Halyard Arms van', hp: 160 },
        cargo: 'The crates', fragile: { min: 0.45, why: 'One knock too many: the crates are all over the road, and so is the sheriff’s patience.' },
        stops: [{ text: 'Drive the van up Route 9 to the town hall in Cinder Springs, Sundown Valley, and stop outside', at: W(P.cinderHall, 0, 10), timed: 300, late: 'The sheriff has stopped waiting.' }],
      }),
      collect({
        ...meta('arms', 'Recall Notice', 3000, 220, 'Three pistols Gus sold last month have a fault. Get them back from their owners. The last owner may not want to give it up.', 'you die or are arrested',
          [`${D.arms}: “Bad batch. Three pistols. Firing pins.”`, `${D.arms}: “Get them back. Addresses on the list. Last fellow’s trouble.”`],
          [`${D.arms}: “Three back. One owner fewer. Fine.”`]),
        car: true, hold: 2.5,
        stops: [
          { at: W(V(-65, 0, 175)), text: 'Collect the first pistol from the stallholder at the Harbor Market: stand by his stall', doing: 'Swapping the pistol' },
          { at: W(V(-325, 0, -100)), text: 'Collect the second from a house in Westwood: stand at the door', doing: 'Knocking' },
          { at: W(V(325, 0, 72)), text: 'Collect the last one from a flat in the Eastside Blocks: stand at the door', doing: 'Knocking', fight: [[332, 78, 'pistol', 110], [318, 80, 'pistol', 90]], fightSay: 'He does not want to give it back, and he has a friend.' },
        ],
        side: REDLINE, back: back('arms', 'Gus', 'Halyard Arms'),
      }),
      range({
        ...meta('arms', 'Range Day', 2200, 70, 'A customer bet Gus that nobody could break twelve bottles on the beach in a minute. Gus bet on you.', 'the minute runs out with bottles still standing',
          [`${D.arms}: “Customer says twelve bottles, one minute, can’t be done.”`, `${D.arms}: “I said you could. Beach, east of the pier. Any gun.”`],
          [`${D.arms}: “Customer paid. I paid you. Everybody’s happy except the bottles.”`], beachRange),
        stand: beachRange, timed: 60, late: 'The minute is up.',
        targets: [...Array(12)].map((_, i) => [102 + i * 3.6, 372 + (i % 3) * 3]),
        goText: 'Go to the firing line on Harbor Beach, east of the pier, on foot', go: 'Draw any gun (2 to 9) and break all twelve bottles. The clock starts now.',
        shootText: 'Break every bottle on the fence from the firing line',
        back: back('arms', 'Gus', 'Halyard Arms'),
      }),
    ];

    // ================================================================ Café Sol
    const cafe = P.cafeDoor;
    const cafeSol = [
      rush({
        ...meta('cafe', 'Hot Delivery', 1500, 170, 'Three standing orders, three offices, and coffee that goes cold in a minute. Rosa does not serve cold coffee.', 'the coffee goes cold before a stop',
          [`${D.cafe}: “The tower, the police and the hospital, every morning, hot. My boy is off sick.”`, `${D.cafe}: “You have a car and nothing better to do. Go. Hot!”`],
          [`${D.cafe}: “All three hot? Sit down, you are having breakfast.”`]),
        stops: [
          { text: 'Drive the coffee to the door of Meridian Tower, downtown, and stop', at: W(P.towerDoor, -6, 0), timed: 70, late: 'The coffee went cold.', done: 'Tower done. Next, the police.' },
          { text: 'Now drive the coffee to the police station in the Civic Quarter, and stop outside', at: W(P.policeFront, 0, 8), timed: 75, late: 'The coffee went cold.', done: 'Last one: the hospital.' },
          { text: 'Last one: drive it to Meridian General on the east side, and stop at the front', at: W(P.hospitalFront, 0, 8), timed: 90, late: 'The coffee went cold.' },
        ],
      }),
      defend({
        ...meta('cafe', 'Protection', 2800, 120, 'The Redline Crew have decided Café Sol owes them money. It does not. Be there when they come to collect.', 'you leave the café to them',
          [`${D.cafe}: “Three boys in red came in yesterday and said I owe them. I owe the bank and my mother. That is all.”`, `${D.cafe}: “They come back at noon. You will be here at noon.”`],
          [`${D.cafe}: “They will not be back. You, you can come back any time.”`]),
        at: cafe, r: 90, side: REDLINE, leave: 'You left the café to them.',
        goText: 'Wait outside Café Sol for the Redline Crew',
        waves: [[[cafe.x + 20, cafe.z + 16, 'pistol', 100], [cafe.x + 26, cafe.z + 8], [cafe.x + 22, cafe.z - 6, 'smg', 100]], [[cafe.x - 24, cafe.z + 14, 'smg', 110], [cafe.x - 28, cafe.z + 4, 'pistol', 100], [cafe.x - 20, cafe.z - 10, 'rifle', 110], [cafe.x - 30, cafe.z - 2]]],
        waveText: (k) => (k ? 'More of them, from the other side of the square' : 'The Redline Crew are here: see them off'),
        say: ['Here they come, three of them.', 'They brought friends.'],
      }),
      collect({
        ...meta('cafe', 'Morning Rush', 2000, 200, 'Rosa’s beans came in on three different deliveries, to three different places. Fetch all three sacks before the morning rush.', 'the morning rush starts without beans',
          [`${D.cafe}: “My beans came by boat, by train and by plane, because the world is mad. Three sacks.”`, `${D.cafe}: “Market, pier, airport. The rush starts in four minutes.”`],
          [`${D.cafe}: “Smell that. That is the smell of you being useful.”`]),
        car: true, hold: 2, timed: 240, late: 'The rush has started without beans.',
        stops: [
          { at: W(V(-80, 0, 160)), text: 'Pick up the first sack at the Harbor Market: stand by the stall', doing: 'Lifting the sack' },
          { at: W(V(P.pierEnd.x, 0, 342)), text: 'The second is at the foot of the harbour pier: stand by it', doing: 'Lifting the sack' },
          { at: W(V(520, 0, 84)), text: 'The third is on the apron at Meridian International: stand by it', doing: 'Lifting the sack' },
        ],
        back: { text: 'Bring the beans back to Rosa at Café Sol', at: home('cafe'), until: () => near(home('cafe')(), 8) },
      }),
    ];

    // ================================================================ Fuel & Go
    const fuel = P.fuel;
    const fuelGo = [
      thief({
        ...meta('fuel', 'Pump and Run', 1600, 140, 'Somebody filled a black Brawler to the brim and drove off without paying. Benny wants his money, and an apology would be nice.', 'he gets away',
          [`${D.fuel}: “He filled up, smiled, and drove off. Smiled! A black Brawler, going north.”`, `${D.fuel}: “Seventy-two dollars. And I want him to say sorry. Actually just the money.”`],
          [`${D.fuel}: “He paid? And a tip? You must be very persuasive. Don’t tell me how.”`]),
        car: { x: 257, z: 110, yaw: Math.PI, style: 'muscle', color: 0x15171b, name: 'black Brawler', hp: 220 }, prize: 'Benny’s money', flee: 21,
        findText: 'Find the black Brawler heading north from Fuel & Go', back: back('fuel', 'Benny', 'Fuel & Go'),
      }),
      rush({
        ...meta('fuel', 'Tanker', 3000, 260, 'Marisol Field has run dry. Drive Benny’s tanker over the causeway without spilling it: slowly, and without a scratch.', 'you drive too fast or knock the tanker about',
          [`${D.fuel}: “The airfield in Marisol is out of fuel. Out! The tanker has to go over today.”`, `${D.fuel}: “Under seventy-five, please. It sloshes. And if it sloshes and you hit something…”`],
          [`${D.fuel}: “They called. It arrived. All of it. I need to sit down.”`]),
        ride: { x: fuel.x + 8, z: fuel.z - 6, yaw: -Math.PI / 2, style: 'suv', color: 0xe9e4d8, name: 'the Fuel & Go tanker', hp: 180 },
        cargo: 'The tank', cap: { kmh: 75, why: 'Too fast. The load shifted and the tanker went over.' }, fragile: { min: 0.55, why: 'The tank split. There is fuel all over the road.' },
        stops: [{ text: 'Drive the tanker over the causeway to the apron at Marisol Field, under 75 km/h', at: W(P.field2Apron, 20, 0), timed: 340, late: 'The airfield gave up and closed.' }],
      }),
      torch({
        ...meta('fuel', 'Bootleg', 3800, 180, 'The Redline Crew sell stolen fuel from the backs of three vans on Eastside corners, at half Benny’s price. Put them out of business.', 'you die or are arrested',
          [`${D.fuel}: “Three red vans, selling fuel off the back for half what I charge. Stolen fuel!”`, `${D.fuel}: “I don’t want to know what you do to them. I just want them gone.”`],
          [`${D.fuel}: “Business is up. I don’t know why. I’m not asking.”`]),
        side: REDLINE, text: 'Wreck the Redline Crew’s three red fuel vans on the Eastside',
        targets: [{ x: 325, z: 205, yaw: 0, name: 'fuel van' }, { x: 278, z: -58, yaw: Math.PI / 2, name: 'fuel van' }, { x: 195, z: 186, yaw: 0, name: 'fuel van' }],
        guards: [[330, 210, 'pistol'], [283, -52, 'smg'], [200, 190, 'pistol']],
        after: back('fuel', 'Benny', 'Fuel & Go'),
      }),
    ];

    // ================================================================ Hotel Aurelia
    const hotel = P.hotelDoor;
    const aurelia = [
      chauffeur({
        ...meta('hotel', 'Guest of Honour', 3400, 160, 'A film star lands at Marisol Field and wants to reach the Aurelia unseen. Photographers on bikes have other ideas.', 'she is upset beyond repair, or you are too late',
          [`${D.hotel}: “Miss Celestine Ash arrives at Marisol Field shortly. She would prefer not to be photographed.”`, `${D.hotel}: “The photographers would prefer otherwise. Please bring her here, calmly.”`],
          [`Celestine: “Not one picture. I could kiss you. I won’t, there might be a camera.”`, `${D.hotel}: “The suite is ready. Thank you. The Aurelia remembers.”`]),
        guest: { name: 'Celestine', look: look(true, 'Female_Adult_13') }, paps: 2,
        pick: W(P.field2, 0, 14), door: hotel, drop: W(hotel, 8, 0),
        pickText: 'Drive to the terminal at Marisol Field, north of Marisol, and stop for Miss Ash', dropText: 'Drive Celestine to the Hotel Aurelia on Coral Parade: lose the photographers, and drive gently', timed: 220,
      }),
      footchase({
        ...meta('hotel', 'Checkout Time', 2600, 120, 'A guest in the penthouse left without paying twelve thousand dollars. He is playing the machines at the Pixel Palace. He runs.', 'he gets away',
          [`${D.hotel}: “Mr Pell has left us without settling his bill. Twelve thousand dollars of room service.”`, `${D.hotel}: “He is at the Pixel Palace arcade. He was a sprinter once. Please collect.”`],
          [`${D.hotel}: “Paid in full, with a little extra for the inconvenience. How civilised.”`]),
        runner: { name: 'Pell', look: look(false, 'Business_Male_01'), at: W(P.arcadeDoor, 3, 4), yaw: Math.PI / 2 },
        route: [W(V(-1070, 0, 124)), W(V(-1000, 0, 124)), W(V(-958, 0, 124)), W(V(-958, 0, 20)), W(V(-1070, 0, 8)), W(V(-1200, 0, 8)), W(V(-1205, 0, 124)), W(V(-1080, 0, 124))],
        findText: 'Find Mr Pell outside the Pixel Palace arcade in Marisol, on foot', caught: 'Down he goes. He has found his wallet after all.',
        back: back('hotel', 'Ottavia', 'the Hotel Aurelia'),
      }),
      defend({
        ...meta('hotel', 'Night Shift', 4200, 100, 'Coral Court are emptying the Aurelia’s safe into a van at the front door. Stop them before the van leaves.', 'the van leaves with the safe, or you leave',
          [`${D.hotel}: “There are men with guns in my lobby. They are taking the safe. I am telling you very calmly.”`, `${D.hotel}: “The van leaves in a little under two minutes. I would rather it did not.”`],
          [`${D.hotel}: “The safe is back where it belongs. I shall have the carpet cleaned. Thank you.”`]),
        at: hotel, r: 80, side: CORAL, timed: 110, late: 'The van pulled away with the safe.', leave: 'You left the Aurelia to them.',
        van: { x: hotel.x - 12, z: hotel.z + 6, yaw: 0 },
        goText: 'Get to the Hotel Aurelia on Coral Parade, quickly',
        waves: [[[hotel.x - 4, hotel.z + 6, 'smg', 110], [hotel.x - 6, hotel.z - 6, 'pistol', 100], [hotel.x - 14, hotel.z + 2, 'rifle', 110], [hotel.x - 16, hotel.z + 10], [hotel.x - 10, hotel.z - 12, 'smg', 110]]],
        waveText: () => 'Stop the robbers at the Aurelia’s door before the van leaves',
        say: ['Five of them, and the van is running.'],
      }),
    ];

    // ================================================================ Salt & Lime
    const bar0 = P.beachBarDoor, marinaBerth = P.marinaBerths[2];
    const salt = [
      course({
        ...meta('bar', 'Ice Run', 2400, 110, 'Salt & Lime’s ice machine has died on the hottest day of the year. Bring ice round from the marina by boat before it melts.', 'the ice melts before you get there',
          [`${D.bar}: “The ice machine has died. On today. Of all days.”`, `${D.bar}: “The marina has ice. Boat it round, through the markers, before it is water.”`],
          [`${D.bar}: “Cold drinks again. The beach thanks you. I thank you. Sit, sit.”`]),
        boatName: 'Salt & Lime skiff', startName: 'Marisol marina', start: { x: marinaBerth.x, z: marinaBerth.z + 14, yaw: Math.PI },
        rings: [V(-1080, 0, 480), V(-1260, 0, 470), V(-1420, 0, 410), V(-1490, 0, 280), V(-1500, 0, 140), V(-1500, 0, 66)],
        ringText: 'Steer through the markers round the south-west tip', lastText: 'Bring the ice in to the beach below Salt & Lime',
        timed: 140, late: 'The ice is water now.', melt: 'The ice',
      }),
      brawl({
        ...meta('bar', 'Beach Brawl', 1700, 80, 'Five sunburnt tourists have decided to fight everyone at Salt & Lime. Fists only: these are customers, technically.', 'you draw a gun',
          [`${D.bar}: “Five gentlemen from somewhere cold are fighting the furniture.”`, `${D.bar}: “They are customers. So: hands. No guns on my sand.”`],
          [`${D.bar}: “Quiet again. The furniture forgives you. So do I.”`]),
        model: 'Male_Adult_20',
        rounds: [[[bar0.x + 5, bar0.z + 6, 80, 5], [bar0.x + 8, bar0.z - 2, 80, 5], [bar0.x + 3, bar0.z - 8, 80, 5], [bar0.x + 10, bar0.z + 3, 80, 5], [bar0.x + 6, bar0.z + 12, 110, 7]]],
        roundText: () => 'Knock down the sunburnt tourists on the sand, fists only (F or click)',
        say: ['All five at once. Keep moving.'],
      }),
      stealback({
        ...meta('bar', 'Sound System', 2900, 150, 'Coral Court took Salt & Lime’s sound system “for safekeeping”. It is in the back of their van in the Village. Bring the van.', 'the van is wrecked',
          [`${D.bar}: “Coral Court took my speakers. For safekeeping, they said. Safe from me.”`, `${D.bar}: “It is all in the back of their van in the Village. Bring the whole van. Keep it.”`],
          [`${D.bar}: “Music! And a van! Today is a good day.”`]),
        side: CORAL, van: { x: -1152, z: 188, yaw: 0, color: 0xff5fb0, name: 'Coral Court van' }, wreck: 'The van is a wreck, and so are the speakers.',
        guards: [[-1146, 192, 'pistol'], [-1158, 182, 'smg'], [-1150, 198, 'pistol']],
        findText: 'Find the Coral Court van in the Village, Marisol', seen: 'Three of them minding it. They have seen you.',
        backText: 'Drive the van back to Salt & Lime on Marisol Beach', backAt: W(bar0, 14, 0),
      }),
    ];

    // ================================================================ Marisol Marina
    const quay = P.marinaQuay, berth0 = P.marinaBerths[0];
    const harbour = [
      course({
        ...meta('marina', 'Regatta', 3000, 120, 'The Marisol regatta: three boats, a ring of markers out to sea and back, and the harbourmaster’s honour.', 'another boat finishes first',
          [`${D.marina}: “Regatta today. Three of the old crowd think they own it.”`, `${D.marina}: “Take the club boat. Through every marker. First home, or don’t come home.”`],
          [`${D.marina}: “First! The old crowd are furious. Best day I’ve had in years.”`]),
        boatName: 'club boat', startName: 'Marisol marina', start: { x: berth0.x, z: berth0.z + 14, yaw: Math.PI }, rivals: [0x2a8fb8, 0xb3261e, 0xf2c230], rivalTop: 21,
        rings: [V(-1068, 0, 470), V(-1180, 0, 560), V(-1000, 0, 640), V(-860, 0, 560), V(-960, 0, 480), V(-1068, 0, 430)],
        ringText: 'Race through the markers ahead of the other boats', lastText: 'Back into the marina mouth to finish',
        go: 'Three, two, one, go!',
      }),
      haul({
        ...meta('marina', 'Salvage', 3600, 190, 'A cargo of good brandy went over the side in last week’s storm. Three crates lie under yellow buoys off the marina. Finders keepers.', 'you die or are arrested',
          [`${D.marina}: “Last week’s storm put three crates of brandy over the side. Good brandy.”`, `${D.marina}: “Yellow buoys mark them. Haul them up, bring them in. Coral Court will have heard too.”`],
          [`${D.marina}: “Three crates. One for you, one for me, one for the next storm.”`]),
        buoys: [V(-1140, 0, 520), V(-1300, 0, 560), V(-920, 0, 590)], raider: V(-800, 0, 600),
        boatText: 'Get into a speedboat at Marisol marina', backText: 'Bring the brandy back into Marisol marina', backAt: V(berth0.x, SEA, berth0.z + 10),
      }),
      torch({
        ...meta('marina', 'Raiders', 4500, 150, 'Three Coral Court boats are cruising the marina basin, shooting up the moorings of anyone who won’t pay them. Sink them.', 'you die or are arrested',
          [`${D.marina}: “Three boats in my basin, shooting holes in the hulls of anyone who hasn’t paid them.”`, `${D.marina}: “Sink them. From the quay, from a boat, I don’t care. Sink them.”`],
          [`${D.marina}: “Quiet water. That’s what a harbour should be.”`]),
        text: 'Sink the three Coral Court boats in Marisol marina',
        targets: [{ boat: true, x: -1120, z: 360, path: [V(-1120, SEA, 360), V(-1010, SEA, 350), V(-1000, SEA, 420), V(-1120, SEA, 430)] }, { boat: true, x: -1010, z: 400, path: [V(-1010, SEA, 400), V(-1120, SEA, 420), V(-1120, SEA, 350), V(-1010, SEA, 350)] }, { boat: true, x: -1060, z: 440, path: [V(-1060, SEA, 440), V(-1060, SEA, 350), V(-1140, SEA, 390)] }],
        after: back('marina', 'Captain Demir', 'the marina quay'),
      }),
    ];

    return { velvet, arms, cafe: cafeSol, fuel: fuelGo, hotel: aurelia, bar: salt, marina: harbour };
  }
}
