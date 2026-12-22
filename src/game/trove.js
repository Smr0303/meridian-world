import * as THREE from 'three';
import './toys.css';
import { CARS } from '../entities/car.js';
import { STATIONS, LAKE, AIRPORT, AIRPORT2 } from '../world/layout.js';
import { hdr } from '../core/util.js';
import { WEAPONS, ORDER } from './combat.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const GOLD = { ...CARS.super, name: 'Vento Oro', power: 14, top: 80, grip: 25 };

// what every ten packages bring
const REWARDS = [
  { at: 10, title: 'A first-aid kit and a vest at home', text: 'Health and armour are full. A green case by your garage refills both once a day.' },
  { at: 20, title: 'Every gun, fully loaded', text: 'All nine weapons are yours with full ammunition. A gun locker by your garage fills them up once a day.' },
  { at: 30, title: 'A gold Vento Oro', text: 'A gold supercar is waiting on your drive. Faster than anything for sale.' },
  { at: 40, title: 'The police give up faster', text: 'From now on the stars go out much sooner once you are out of sight.' },
  { at: 50, title: 'Gold Hunter', text: 'Every package in all three regions. Another $25,000, and the title is yours.' },
];

/**
 * Twenty-five more hidden packages, in Sundown Valley, Marisol and the corners of Meridian the
 * first twenty-five do not reach, added to the ones jobs.js hides so there are fifty in all. Every
 * ten found brings something: at ten a first-aid case at home, at twenty every gun and a locker to
 * refill them, at thirty a gold car on the drive, at forty the police lose interest faster, and
 * at fifty a title. What has been given is kept with the saved game.
 */
export class Trove {
  constructor(game) {
    const g = (this.g = game), w = g.world, P = w.places, J = g.jobs, ph = w.physics;
    this.given = []; // the reward counts already handed out
    this.queue = [];
    this.cardT = 0;
    this.gold = null;
    this.stash = { med: -1, guns: -1 }; // the day each case was last emptied
    // along the platform: the east and west stations run north to south, the others east to west
    const st = (i, ox, oz) => STATIONS[i] && [STATIONS[i].platform.x + ox, STATIONS[i].platform.z + oz, STATIONS[i].platform.y];
    const at = [
      // Sundown Valley
      [P.valleyTown.x + 6, P.valleyTown.z + 5], [P.cinderDinerDoor.x + 5, P.cinderDinerDoor.z + 6], [2400, -600],
      [P.sundownMotel.x + 9, P.sundownMotel.z + 1], [2180, -1340], [P.lookout.x + 12, P.lookout.z + 5, P.lookout.y], [P.ranchSouth.x + 10, P.ranchSouth.z - 8],
      [930, -302], [P.valleyGate.x + 6, P.valleyGate.z + 6], [P.canyonWest.x - 12, P.canyonWest.z],
      // Marisol
      [P.stadiumGate.x + 6, P.stadiumGate.z - 4], [P.casinoDoor.x - 5, P.casinoDoor.z + 6], [P.hotelDoor.x + 8, P.hotelDoor.z + 4], [P.villaDoor.x + 6, P.villaDoor.z - 6],
      [P.planeStand2.x + 6, P.planeStand2.z + 10], [AIRPORT2.terminal.x, AIRPORT2.terminal.z + 24], [P.arcadeDoor.x + 4, P.arcadeDoor.z - 6], [-610, 125.4, 0.2],
      // Meridian: the island in the lake, two Skyline platforms, the ridge, the airport
      [LAKE.x + 2, LAKE.z + 1, 0.4], st(1, 0, 6), st(2, 6, 0), [250, -620], [AIRPORT.tower.x + 9, AIRPORT.tower.z], [522, -58], [P.gym.x - 6, P.gym.z + 8],
    ].filter(Boolean);
    const first = J.packs[0];
    const geo = first ? first.mesh.geometry : new THREE.OctahedronGeometry(0.3), mat = first ? first.mesh.material : new THREE.MeshBasicMaterial({ color: hdr(0xffc23a, 2.2) });
    at.forEach(([x, z, hint], k) => {
      // the same care jobs.js takes: step off anything solid that stands there
      let px = x, pz = z, y = ph.groundAt(px, pz, (hint ?? ph.h(px, pz)) + 1);
      for (let n = 1; n < 24 && ph.query(px - 0.4, pz - 0.4, px + 0.4, pz + 0.4).some((b) => !b.off && b.y0 < y + 1.5 && b.y1 > y + 0.4); n++) {
        px = x + Math.cos(n * 2.4) * n * 0.5;
        pz = z + Math.sin(n * 2.4) * n * 0.5;
        y = ph.groundAt(px, pz, (hint ?? ph.h(px, pz)) + 1);
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(px, y + 0.8, pz);
      mesh.userData.noAO = true;
      w.scene.add(mesh);
      J.packs.push({ i: 25 + k, mesh, y: y + 0.8, found: false });
    });
    this.total = J.packs.length;
    // the two cases by the garage: shown once earned
    const G = P.garage[0].pos, side = (dx, color) => {
      const box = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.55), new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.3 }));
      body.position.y = 0.35;
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.57), new THREE.MeshBasicMaterial({ color: hdr(0xffffff, 2) }));
      glow.position.y = 0.5;
      box.add(body, glow);
      box.position.set(G.x + dx, ph.groundAt(G.x + dx, G.z + 3.2, 1), G.z + 3.2);
      box.visible = false;
      body.castShadow = true;
      w.scene.add(box);
      return box;
    };
    this.medBox = side(-3.6, 0x2f8f5a);
    this.gunBox = side(-5, 0x30343b);
    w.spots.push(
      { pos: this.medBox.position, r: 1.8, when: () => this.has(10), label: () => (this.stash.med === g.sky.day ? 'First-aid case: empty until tomorrow' : 'Take a vest and a first-aid kit'), act: () => this.med() },
      { pos: this.gunBox.position, r: 1.8, when: () => this.has(20), label: () => (this.stash.guns === g.sky.day ? 'Gun locker: empty until tomorrow' : 'Fill every gun from the locker'), act: () => this.guns(true) },
    );
    // the card that announces a reward
    this.card = document.createElement('div');
    this.card.className = 'trove-card';
    this.card.innerHTML = '<small></small><h4></h4><p></p>';
    g.hud.root.append(this.card);
    // a line in the help sheet
    this.help = document.createElement('div');
    this.help.className = 'toys-help';
    g.hud.root.querySelector('.help-grid')?.append(this.help);
    this.helpT = 0;
    g.saves.push({ key: 'trove', get: () => ({ given: this.given, stash: this.stash }), set: (d) => { this.given = [...(d.given || [])]; Object.assign(this.stash, d.stash || {}); this.restore(); } });
    this.found = this.count();
  }

  count() {
    return this.g.jobs.packs.filter((p) => p.found).length;
  }

  has(n) {
    return this.given.includes(n);
  }

  /** After loading: put back what was already earned, without announcing it again. */
  restore() {
    this.found = -1; // look again on the next frame: rewards earned before this feature existed are handed out then
    if (this.has(30)) this.car();
    this.medBox.visible = this.has(10);
    this.gunBox.visible = this.has(20);
  }

  // ---------------------------------------------------------------- the rewards
  med() {
    const g = this.g;
    if (this.stash.med === g.sky.day) return g.hud.toast('Empty. It is refilled every morning.');
    this.stash.med = g.sky.day;
    g.life.health = 100;
    g.life.armor = 100;
    g.audio.chime();
    g.hud.toast('Health and armour full.');
  }

  /** Own every gun and fill it to the top. From the locker, once a day. */
  guns(fromLocker = false) {
    const g = this.g, C = g.combat;
    if (fromLocker && this.stash.guns === g.sky.day) return g.hud.toast('Empty. It is refilled every morning.');
    if (fromLocker) this.stash.guns = g.sky.day;
    for (const k of ORDER.slice(1)) {
      const W = WEAPONS[k];
      C.owned[k] = true;
      C.mags[k] = W.mag;
      C.ammo[k] = Math.max(C.ammo[k] || 0, W.rounds * (W.rocket || W.thrown ? 3 : 4));
    }
    g.audio.chime();
    if (fromLocker) g.hud.toast('Every gun is full.');
  }

  car() {
    const g = this.g, P = g.world.places;
    if (this.gold) return;
    // on the drive, nose to tail ahead of the roadster
    const H = P.homeCar, x = H.pos.x + Math.sin(H.yaw) * 8.5, z = H.pos.z + Math.cos(H.yaw) * 8.5;
    this.gold = g.fleet.add(x, z, H.yaw, { style: 'super', color: 0xd9a92b, perf: GOLD, owned: true });
  }

  give(n) {
    const g = this.g;
    if (this.has(n)) return;
    this.given.push(n);
    if (n === 10) { g.life.health = 100; g.life.armor = 100; this.stash.med = g.sky.day; this.medBox.visible = true; }
    if (n === 20) { this.guns(); this.stash.guns = g.sky.day; this.gunBox.visible = true; }
    if (n === 30) this.car();
    if (n === 50) g.life.money += 25000;
    this.queue.push(REWARDS.find((r) => r.at === n));
  }

  show(r) {
    this.card.querySelector('small').textContent = `${r.at} hidden packages found · reward`;
    this.card.querySelector('h4').textContent = r.title;
    this.card.querySelector('p').textContent = r.text;
    this.card.classList.add('on');
    this.cardT = 6;
    this.g.audio.chime(true);
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const g = this.g, real = dt / Math.max(g.rate, 0.05);
    const n = this.count();
    if (n !== this.found) {
      this.found = n;
      for (const r of REWARDS) if (n >= r.at && !this.has(r.at)) { this.give(r.at); this.wait = 2.8; } // after the package's own banner
    }
    if (this.cardT > 0 && (this.cardT -= real) <= 0) this.card.classList.remove('on');
    if (this.queue.length && this.cardT <= 0 && (this.wait = (this.wait || 0) - real) <= 0) { this.show(this.queue.shift()); this.wait = 0.6; }
    // the police lose interest faster: being out of their sight counts for more
    if (this.has(40) && g.heat.level && g.heat.unseen > 0) g.heat.unseen += dt * 0.7;
    if ((this.helpT -= real) <= 0) {
      this.helpT = 2;
      this.writeHelp();
      // the packages added here are only drawn within a few hundred metres: from further off they are a speck
      const P = g.focusPos;
      for (const p of g.jobs.packs) if (p.i >= 25 && !p.found) p.mesh.visible = Math.abs(p.mesh.position.x - P.x) < 400 && Math.abs(p.mesh.position.z - P.z) < 400;
    }
  }

  writeHelp() {
    const next = REWARDS.find((r) => !this.has(r.at));
    const html = `<h5>Hidden packages</h5><ul><li><span>Found <b>${this.found} of ${this.total}</b>, in all three regions. Gold, and spinning.</span></li>${next ? `<li><span>At ${next.at}: ${next.title.toLowerCase()}.</span></li>` : '<li><span>Every one found. You are the Gold Hunter.</span></li>'}${this.has(10) ? '<li><span>By your garage: a first-aid case' + (this.has(20) ? ' and a gun locker, refilled each morning.' : ', refilled each morning.') + '</span></li>' : ''}</ul>`;
    if (html !== this.helpHtml) this.help.innerHTML = this.helpHtml = html;
  }
}
