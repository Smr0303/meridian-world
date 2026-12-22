import * as THREE from 'three';
import './toys.css';
import { hdr } from '../core/util.js';
import { WEAPONS } from './combat.js';
import { XS2, ZS2 } from '../world/layout.js';
import { freeSpot, lightColumn } from './storykit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const WORDS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const wind = (dx, dz) => WORDS[((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8];

/**
 * The frenzies: where each pickup is, the weapon it lends, what has to go down and how fast.
 * kind: 'gang' (they come for you), 'snipe' (targets far below, out of reach), 'drive' (gangs on the
 * street corners, from a car), 'cars' (anything with wheels). near/far: how far off the gang turns up.
 */
const FRENZIES = [
  { id: 'lance', name: 'Lance Rampage', area: 'Meridian', where: (P) => [-65, -170], weapon: 'launcher', ammo: 40, kind: 'gang', goal: 15, pay: 3000, par: 75, near: 26, far: 40, most: 5, brief: 'A rocket launcher and the Harbor crew in the civic square. Fifteen of them in two minutes. Keep your distance from the blasts.' },
  { id: 'scrap', name: 'Scrap Metal', area: 'Meridian', where: (P) => [196, -124], weapon: 'launcher', ammo: 40, kind: 'cars', goal: 10, pay: 3000, par: 70, brief: 'Ten cars wrecked in two minutes, downtown, with a rocket launcher. Expect the police.' },
  { id: 'hail', name: 'Hailstorm', area: 'Meridian', where: (P) => [610, 30], weapon: 'minigun', ammo: 1200, kind: 'gang', goal: 25, pay: 3500, par: 80, near: 18, far: 32, most: 6, brief: 'The minigun, the airport apron, and twenty-five of them coming at you. Hold the trigger: the barrels spin up first.' },
  { id: 'driveby', name: 'Drive-by', area: 'Marisol', where: (P) => [P.stripA.x + 8, P.stripA.z + 6], weapon: 'smg', ammo: 600, kind: 'drive', goal: 12, pay: 3000, par: 85, brief: 'A car, a Wasp SMG and gangs on the corners of Marisol. Twelve of them, and they only count from behind the wheel.' },
  { id: 'stand', name: 'Stadium Stand-off', area: 'Marisol', where: (P) => [P.stadiumGate.x + 10, P.stadiumGate.z + 6], weapon: 'rifle', ammo: 450, kind: 'gang', goal: 20, pay: 3000, par: 80, near: 20, far: 34, most: 5, brief: 'The AR-7 outside Estadio Marisol. Twenty of the Reef crew before the whistle.' },
  { id: 'fuse', name: 'Short Fuse', area: 'Marisol', where: (P) => [P.marinaQuay.x - 12, P.marinaQuay.z], weapon: 'grenade', ammo: 40, kind: 'gang', goal: 10, pay: 3000, par: 80, near: 16, far: 26, most: 4, brief: 'Grenades only, on the marina quay. Ten of them. They go off three seconds after they leave your hand.' },
  { id: 'longbow', name: 'Longbow Watch', area: 'Sundown Valley', where: (P) => [P.lookout.x + 6, P.lookout.z + 2, P.lookout.y], weapon: 'sniper', ammo: 60, kind: 'snipe', goal: 10, pay: 3500, par: 85, brief: 'From the Lookout, with the Longbow: ten of them on the canyon floor before they get away. Hold the right mouse button to look through the scope.' },
  { id: 'bulldog', name: 'Bulldog Bash', area: 'Sundown Valley', where: (P) => [P.valleyTown.x - 14, P.valleyTown.z + 4], weapon: 'shotgun', ammo: 160, kind: 'gang', goal: 15, pay: 2500, par: 75, near: 14, far: 24, most: 5, brief: 'The Bulldog 12 on Main Street in Sundown. Fifteen of them, up close.' },
];

const GOAL = { gang: 'take out', snipe: 'take out', drive: 'take out', cars: 'wreck' };

/**
 * Frenzies: glowing red pickups about the three regions. Each starts a two-minute challenge with a
 * weapon lent for the occasion (it goes back afterwards): rockets against a gang, a minigun, grenades,
 * a sniper rifle from the canyon rim, an SMG from a car, ten cars wrecked. Their targets are gang
 * members and cars, never people in the street. They run through the same mission runner as jobs, so
 * the coach briefs them, times them and says why one failed; each pays every time it is won.
 *
 * This module also puts the stunt jumps and the frenzies on the map and gives the coach something to
 * suggest when nothing else is going on.
 */
export class Frenzies {
  constructor(game) {
    const g = (this.g = game), w = g.world, P = w.places;
    this.list = FRENZIES.map((F) => {
      const [x, z, hint] = F.where(P), at = freeSpot(w, x, z, hint);
      const beam = lightColumn(w.scene, 0xff4a3a, 0.9, 7);
      beam.position.copy(at);
      const icon = new THREE.Group();
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), new THREE.MeshBasicMaterial({ color: hdr(0xff5a3a, 2.6) }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 8, 28), new THREE.MeshBasicMaterial({ color: hdr(0xffb04a, 2.2) }));
      icon.add(core, ring);
      icon.position.copy(at).y += 1.3;
      icon.traverse((m) => { m.userData.noAO = true; });
      w.scene.add(icon);
      const F2 = { ...F, at, beam, icon, ring };
      F2.job = this.job(F2);
      w.spots.push({ pos: at, r: 2.6, first: true, when: () => this.ready, label: () => `Start the frenzy ${F.name}: ${GOAL[F.kind]} ${F.goal} in 2:00 · pays ${money(F.pay)}${g.jobs.done[F2.job.id] ? ' · done before' : ''}`, act: () => g.jobs.start(F2.job) });
      return F2;
    });
    // the help sheet
    this.help = document.createElement('div');
    this.help.className = 'toys-help';
    g.hud.root.querySelector('.help-grid')?.append(this.help);
    this.helpT = 0;
    this.mapped();
    (g.offers ||= []).push(() => this.offer());
  }

  get ready() {
    const g = this.g;
    return !g.jobs.active && !g.jobs.cab && !g.heat.level;
  }

  get cleared() {
    return this.list.filter((F) => this.g.jobs.done[F.job.id]).length;
  }

  // ---------------------------------------------------------------- one frenzy, as a job
  job(F) {
    const g = this.g, tag = 'fz:' + F.id, J = g.jobs;
    const left = (j) => `${j.count} of ${F.goal}`;
    const nearestFoe = () => {
      let best = null, bd = Infinity;
      for (const o of g.foes.list) if (o.tag === tag && !o.dead) { const d = Math.hypot(o.x - g.focusPos.x, o.z - g.focusPos.z); if (d < bd) { bd = d; best = o; } }
      return best ? V(best.x, best.y + 1, best.z) : null;
    };
    const nearestCar = () => {
      let best = null, bd = Infinity;
      for (const c of g.traffic.cars) {
        if (c.away > 0 || c.burn > 0 || c.wrecked) continue;
        const d = Math.hypot(c.x - g.focusPos.x, c.z - g.focusPos.z);
        if (d < bd) { bd = d; best = c; }
      }
      return best ? best.group.position : null;
    };
    const what = { gang: `Take out the gang with the ${WEAPONS[F.weapon].name}`, snipe: 'Shoot the gang on the canyon floor below with the Longbow', drive: 'Drive about the streets and shoot the gangs on the corners with the SMG', cars: `Wreck cars with the ${WEAPONS[F.weapon].name}: aim at their bonnets` }[F.kind];
    const steps = [];
    if (F.kind === 'drive') steps.push({ text: 'Get into the car parked by the frenzy light: walk up and press E', at: (j) => j.car && j.car.pos, until: (j) => g.vehicle === j.car, then: (j) => { this.lend(F, j); g.combat.select(F.weapon); } });
    steps.push({
      text: (j) => `${what}: ${left(j)}`, timed: 120, late: 'Time is up.', until: (j) => j.count >= F.goal,
      at: () => (F.kind === 'cars' ? nearestCar() : nearestFoe()),
      enter: (j) => { if (F.kind !== 'drive') { this.lend(F, j); if (!g.vehicle) g.combat.select(F.weapon); } },
    });
    return {
      id: 'frenzy-' + F.id, name: F.name, title: 'Frenzy complete', pay: F.pay, par: F.par, at: F.at, brief: F.brief,
      fails: 'the two minutes run out',
      begin: (j) => this.begin(F, j), end: (j) => this.end(F, j), tick: (j, dt) => this.tick(F, j, dt), steps,
    };
  }

  begin(F, j) {
    const g = this.g;
    j.count = 0;
    j.next = 0;
    j.seen = new WeakSet();
    j.lent = null;
    if (F.kind === 'cars') for (const c of [...g.traffic.cars, ...g.heat.cars]) if (c.burn > 0 || c.wrecked) j.seen.add(c);
    if (F.kind === 'drive') {
      const P = F.at;
      j.car = g.fleet.add(P.x + 3.5, P.z + 3, Math.PI, { style: 'muscle', color: 0x15171b });
      j.car.job = true;
    }
  }

  /** Lend the weapon for the frenzy: owned, loaded, with plenty to spare. What was there before comes back afterwards. */
  lend(F, j) {
    const C = this.g.combat, k = F.weapon, W = WEAPONS[k];
    if (j.lent) return;
    j.lent = { owned: C.owned[k], mag: C.mags[k], ammo: C.ammo[k], slot: C.slot };
    C.owned[k] = true;
    C.mags[k] = W.mag;
    C.ammo[k] = F.ammo;
  }

  end(F, j) {
    const g = this.g, C = g.combat, k = F.weapon;
    g.foes.clear('fz:' + F.id);
    if (j.lent) {
      if (C.slot === k) {
        if (C.drawn) C.draw(false);
        C.slot = j.lent.slot === k ? 'pistol' : j.lent.slot;
      }
      C.owned[k] = j.lent.owned;
      C.mags[k] = j.lent.mag;
      C.ammo[k] = j.lent.ammo;
      j.lent = null;
    }
    if (j.car) {
      j.car.job = false;
      if (g.vehicle !== j.car) g.fleet.remove(j.car);
      j.car = null;
    }
  }

  tick(F, j, dt) {
    const g = this.g, tag = 'fz:' + F.id;
    if (F.kind === 'cars') {
      for (const c of [...g.traffic.cars, ...g.heat.cars]) if ((c.burn > 0 || c.wrecked) && !j.seen.has(c)) { j.seen.add(c); j.count++; }
      return;
    }
    // count the fallen, and take them away after a while so others can come
    for (const f of [...g.foes.list]) {
      if (f.tag !== tag) continue;
      if (f.dead && !f.counted) { f.counted = true; if (F.kind !== 'drive' || g.vehicle) j.count++; }
      if ((f.dead && f.gone > 5) || (F.kind === 'snipe' && !f.dead && g.time - f.born > 24)) g.foes.retire(f);
    }
    if (F.kind === 'drive' && g.vehicle !== j.car && !g.vehicle) return; // nothing new turns up until you are back in a car
    const alive = g.foes.list.filter((f) => f.tag === tag && !f.dead).length;
    if (g.time < j.next || alive >= (F.most || (F.kind === 'drive' ? 6 : 3))) return;
    j.next = g.time + (F.kind === 'drive' ? 2.5 : F.kind === 'snipe' ? 1.6 : 1.1);
    const spot = F.kind === 'snipe' ? this.canyonSpot() : F.kind === 'drive' ? this.cornerSpot() : this.ringSpot(F);
    if (!spot) return;
    const n = F.kind === 'drive' ? 3 : 1;
    for (let k = 0; k < n; k++) {
      const x = spot.x + (k ? Math.cos(k * 2.1) * 2 : 0), z = spot.z + (k ? Math.sin(k * 2.1) * 2 : 0), P = g.focusPos;
      const f = g.foes.spawn(x, g.world.physics.groundAt(x, z, spot.y + 0.6, 0.6), z, Math.atan2(P.x - x, P.z - z), { weapon: Math.random() < 0.35 ? 'smg' : 'pistol', hp: 90, tag, hold: F.kind !== 'gang' });
      if (f) { f.counted = false; f.born = g.time; }
    }
  }

  /** Somewhere 'near' to 'far' metres from you, on open ground at your level. */
  ringSpot(F) {
    const g = this.g, ph = g.world.physics, P = g.player.pos;
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * 6.283, d = F.near + Math.random() * (F.far - F.near), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, y = ph.groundAt(x, z, P.y + 0.6, 0.6);
      if (Math.abs(y - P.y) > 2 || ph.query(x - 0.5, z - 0.5, x + 0.5, z + 0.5).some((b) => !b.off && b.y0 < y + 1.7 && b.y1 > y + 0.5)) continue;
      return V(x, y, z);
    }
    return null;
  }

  /** A place on the canyon floor in sight of the Lookout. */
  canyonSpot() {
    const x = 1880 + Math.random() * 260, z = -1352 + Math.random() * 24;
    return V(x, this.g.world.physics.h(x, z), z);
  }

  /** A street corner in Marisol between 45 and 120 m from you, preferably ahead. */
  cornerSpot() {
    const g = this.g, ph = g.world.physics, P = g.focusPos, v = g.vehicle;
    const fx = v ? Math.sin(v.yaw) : 0, fz = v ? Math.cos(v.yaw) : 0;
    let best = null, bs = -Infinity;
    for (const x of XS2) {
      for (const z of ZS2) {
        for (const [ox, oz] of [[9, 9], [-9, 9], [9, -9], [-9, -9]]) {
          const cx = x + ox, cz = z + oz, dx = cx - P.x, dz = cz - P.z, d = Math.hypot(dx, dz);
          if (d < 45 || d > 120) continue;
          if (ph.query(cx - 0.6, cz - 0.6, cx + 0.6, cz + 0.6).some((b) => !b.off && b.y1 > 0.6)) continue;
          const s = (dx * fx + dz * fz) / d + Math.random() * 0.6;
          if (s > bs) { bs = s; best = V(cx, ph.groundAt(cx, cz, 1), cz); }
        }
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- the map and the coach
  /** Add the jumps and the frenzies to the list the map draws from. */
  mapped() {
    const g = this.g, A = g.atlas;
    if (!A || typeof A.collect !== 'function') return;
    const own = A.collect.bind(A);
    A.collect = () => {
      const items = own(), me = g.focusPos;
      const add = (kind, name, x, z, o) => items.push({ kind, name, x, z, key: kind + ':' + name, d: Math.hypot(x - me.x, z - me.z), wind: wind(x - me.x, z - me.z), ...o });
      for (const F of this.list) {
        const done = g.jobs.done[F.job.id];
        add('job', `Frenzy: ${F.name}`, F.at.x, F.at.z, { key: 'frenzy:' + F.id, pay: F.pay, brief: F.brief, does: 'Walk into the red light and press E. Two minutes, a weapon lent for it.', note: done ? 'Done before. It pays again.' : '' });
      }
      const S = g.stunts;
      if (S) {
        for (const J of S.list) {
          const done = S.done[J.id];
          add('fun', `Stunt jump: ${J.name}`, J.x, J.z, { key: 'stunt:' + J.id, does: `${J.how}. Hit the ramp at ${J.kmh} km/h or more.`, note: done ? `Cleared${S.best[J.id] ? ' · best ' + money(S.best[J.id]) : ''}` : `Not cleared yet · ${money(J.pay)} the first time` });
        }
      }
      return items;
    };
  }

  /** What the coach suggests when nothing else is going on: the nearest jump or frenzy not done yet. */
  offer() {
    const g = this.g, me = g.focusPos, S = g.stunts;
    let best = null, bd = Infinity;
    for (const F of this.list) {
      if (g.jobs.done[F.job.id]) continue;
      const d = Math.hypot(F.at.x - me.x, F.at.z - me.z);
      if (d < bd) { bd = d; best = { title: 'Something to do', text: `${g.vehicle ? 'Drive' : 'Go'} to the red light for the frenzy ${F.name}, and press E`, target: F.at, name: F.name, more: `${GOAL[F.kind]} ${F.goal} in two minutes · pays ${money(F.pay)}` }; }
    }
    if (S) {
      for (const J of S.list) {
        if (S.done[J.id]) continue;
        const d = Math.hypot(J.start.x - me.x, J.start.z - me.z);
        if (d < bd) { bd = d; best = { title: 'Something to do', text: `${g.vehicle ? 'Drive' : 'Get a car and drive'} at the stunt ramp ${J.name}, at ${J.kmh} km/h or more`, target: J.start, name: J.name, more: `${J.how} · ${S.cleared} of ${S.list.length} jumps cleared` }; }
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- every frame
  update(dt, t) {
    const g = this.g, on = this.ready, real = dt / Math.max(g.rate, 0.05);
    for (const F of this.list) {
      F.beam.visible = F.icon.visible = on;
      if (!on) continue;
      F.icon.rotation.y = t * 1.8;
      F.ring.rotation.x = t * 1.1;
      F.icon.position.y = F.at.y + 1.3 + Math.sin(t * 2.2) * 0.12;
      F.beam.material.opacity = 0.18 + Math.sin(t * 3) * 0.05;
    }
    if ((this.helpT -= real) <= 0) { this.helpT = 2; this.writeHelp(); }
  }

  writeHelp() {
    const g = this.g, S = g.stunts;
    let html = `<h5>Frenzies and stunts</h5><ul><li><span>Frenzies won: <b>${this.cleared} of ${this.list.length}</b>. Red lights on the map: two minutes, a weapon lent.</span></li>`;
    if (S) html += `<li><span>Stunt jumps cleared: <b>${S.cleared} of ${S.list.length}</b>. Hit a ramp fast; A and D spin the car in the air.</span></li>`;
    html += '</ul>';
    if (html !== this.helpHtml) this.help.innerHTML = this.helpHtml = html;
  }
}
