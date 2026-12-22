import * as THREE from 'three';
import { hdr } from '../core/util.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const PAINT = [0xb3261e, 0x1f4e8c, 0x2f6b4f, 0x15171b, 0xe9e4d8, 0xf2c230, 0x5b3a8c, 0xe2632a, 0x2a8fb8, 0x8a9199, 0xd98a9a];
const SPRAY = 250;

/**
 * What you own besides the house: businesses bought with what you have made, each paying into
 * its own till for you to collect. Also the paint shop, where a wanted car becomes somebody else's.
 */
export class Empire {
  constructor(game) {
    const g = (this.g = game), P = g.world.places;
    this.list = [];
    this.owned = {};
    this.till = {};
    const beside = (p, dx, dz) => new THREE.Vector3(p.x + dx, p.y, p.z + dz);
    this.add('velvet', 'Velvet', 40000, 2600, beside(P.clubDoor, 3.2, 0.5));
    this.add('arms', 'Halyard Arms', 30000, 1500, beside(P.gunDoor, -3.4, -1.6), 'ammunition is on the house');
    this.add('cafe', 'Café Sol', 12000, 700, beside(P.cafeDoor, 0, 4.5));
    this.add('fuel', 'Fuel & Go', 9000, 500, beside(P.fuel, 9, 16));
    this.add('hotel', 'Hotel Aurelia', 60000, 3600, beside(P.hotelDoor, 3, 2));
    this.add('bar', 'Salt & Lime', 18000, 1000, beside(P.beachBarDoor, 3, 2));
    this.add('marina', 'Marisol Marina', 35000, 2000, beside(P.marinaQuay, 4, 0));
  }

  /**
   * Put a business on the market. `at` is where its sign stands; `perk` is a line about what owning it gives.
   * o.home marks a house: it pays nothing and has no till, it is simply yours.
   */
  add(id, name, price, daily, at, perk = '', o = {}) {
    const g = this.g, ph = g.world.physics, a = { id, name, price, daily, at, perk, home: !!o.home };
    // if a wall or a planter stands where the sign was meant to go, step aside until the spot is clear
    const x0 = at.x, z0 = at.z;
    for (let k = 1; k < 30 && ph.query(at.x - 0.5, at.z - 0.5, at.x + 0.5, at.z + 0.5).some((b) => b.y0 < at.y + 1.6 && b.y1 > at.y + 0.4); k++) {
      at.x = x0 + Math.cos(k * 2.4) * k * 0.45;
      at.z = z0 + Math.sin(k * 2.4) * k * 0.45;
    }
    // a marker over the spot: green while it is for sale, gold once it is yours
    a.mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.34), new THREE.MeshBasicMaterial({ color: hdr(0x4be08a, 1.8) }));
    a.mark.position.set(at.x, at.y + 2.3, at.z);
    a.mark.userData.noAO = true;
    g.world.scene.add(a.mark);
    this.list.push(a);
    this.till[id] = 0;
    g.world.spots.push({ pos: at, r: 2.2, label: () => this.label(a), act: () => this.use(a) });
    return a;
  }

  owns(id) {
    return !!this.owned[id];
  }

  label(a) {
    if (a.home) return this.owned[a.id] ? `${a.name} is yours` : `Buy ${a.name} · ${money(a.price)}`;
    if (!this.owned[a.id]) return `Buy ${a.name} · ${money(a.price)} · pays ${money(a.daily)} a day`;
    const t = Math.floor(this.till[a.id]);
    return t >= 1 ? `Collect ${money(t)} from ${a.name}` : `${a.name} is yours · pays ${money(a.daily)} a day`;
  }

  use(a) {
    const g = this.g, L = g.life;
    if (this.owned[a.id] && a.home) return g.hud.toast(`${a.name} is yours. The door is open.`);
    if (this.owned[a.id]) {
      const t = Math.floor(this.till[a.id]);
      if (t < 1) return g.hud.toast(`Nothing in the till yet. ${a.name} pays ${money(a.daily)} a day.`);
      this.till[a.id] -= t;
      L.money += t;
      g.audio.chime();
      return g.hud.toast(`+ ${money(t)} from ${a.name}`);
    }
    if (L.money < a.price) return g.hud.toast(`${a.name} costs ${money(a.price)}. You are ${money(a.price - L.money)} short.`);
    L.money -= a.price;
    this.owned[a.id] = true;
    this.paint(a);
    g.audio.chime(true);
    g.hud.banner(a.name, a.home ? `Yours now${a.perk ? ' · ' + a.perk : ''}` : `Yours now · ${money(a.daily)} a day${a.perk ? ' · ' + a.perk : ''}`);
  }

  paint(a) {
    a.mark.material.color.copy(hdr(this.owned[a.id] ? 0xffc23a : 0x4be08a, 1.8));
  }

  /** Time passes: every till fills, up to three days' worth. */
  tick(hours) {
    for (const a of this.list) if (this.owned[a.id]) this.till[a.id] = Math.min(a.daily * 3, this.till[a.id] + (a.daily * hours) / 24);
  }

  update(dt, t) {
    for (const a of this.list) {
      a.mark.rotation.y = t * 1.6;
      a.mark.position.y = a.at.y + 2.3 + Math.sin(t * 2 + a.at.x) * 0.12;
    }
  }

  // ---------------------------------------------------------------- the paint shop
  sprayLabel() {
    return `Respray · $${SPRAY} · the police lose the car`;
  }

  spray() {
    const g = this.g, L = g.life, old = g.vehicle, h = g.heat;
    if (!old || !g.fleet.cars.includes(old)) return;
    if (L.money < SPRAY) return g.hud.toast(`A respray is $${SPRAY}.`);
    if (h.level > 3) return g.hud.toast('“Not with half the army outside. Come back when it is quieter.”');
    if (h.level && h.unseen < 2) return g.hud.toast('“Not while they can see you drive in.”');
    return L.scene('Fresh Coat', 'New paint, new plates', 0, () => {
      L.money -= SPRAY;
      const color = PAINT.filter((c) => c !== old.color)[Math.floor(Math.random() * (PAINT.length - 1))];
      const car = g.fleet.add(old.pos.x, old.pos.z, old.yaw, { style: old.style, color, owned: old.owned });
      car.home = old.home;
      g.shops?.swap(old, car); // whatever was fitted to the old shell goes with the new one
      g.eject();
      g.drive(car);
      g.fleet.remove(old);
      if (h.level) h.standDown('Fresh paint. Nobody is looking for this car.');
    });
  }
}
