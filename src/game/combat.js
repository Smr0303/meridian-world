import * as THREE from 'three';
import { createPistol } from '../entities/character.js';
import { rollFor } from '../entities/car.js';
import { heightAt } from '../world/terrain.js';
import { SEA } from '../world/layout.js';
import { clamp } from '../core/util.js';
import './arms.css';

// rounds: what one box holds; price: what a box costs; cost: what the weapon itself costs; start: what you begin with
export const WEAPONS = {
  fists: { name: 'Fists', melee: true, damage: 34, reach: 1.75, gap: 0.5, shove: 1.5 },
  bat: { name: 'Baseball bat', melee: true, damage: 62, reach: 2.25, gap: 0.62, shove: 3.4 },
  knife: { name: 'Knife', melee: true, damage: 56, reach: 1.85, gap: 0.36, shove: 1.2 },
  pistol: { name: 'P9 pistol', mag: 12, damage: 36, gap: 0.16, reload: 1.2, spread: 0.012, kick: 0.016, range: 170, rounds: 36, price: 30, start: 72, loud: 1 },
  smg: { name: 'Wasp SMG', mag: 30, damage: 21, gap: 0.075, auto: true, reload: 1.6, spread: 0.026, kick: 0.006, range: 120, rounds: 90, price: 60, start: 180, loud: 0.8 },
  shotgun: { name: 'Bulldog 12', mag: 6, damage: 16, pellets: 9, gap: 0.72, reload: 2.0, spread: 0.065, kick: 0.05, range: 46, rounds: 18, price: 50, start: 36, loud: 1.25 },
  rifle: { name: 'AR-7 rifle', mag: 30, damage: 34, gap: 0.1, auto: true, reload: 1.9, spread: 0.013, kick: 0.009, range: 260, rounds: 90, price: 90, start: 150, loud: 1.1 },
  launcher: { name: 'Lance launcher', mag: 1, gap: 0.6, reload: 2.4, rocket: true, range: 320, rounds: 3, price: 600, cost: 2500, kick: 0.07, start: 0, loud: 1 },
  sniper: { name: 'Longbow sniper rifle', mag: 5, damage: 175, gap: 1.25, reload: 2.6, spread: 0.03, scoped: 0.0005, kick: 0.03, range: 700, rounds: 10, price: 80, cost: 3500, start: 0, loud: 1.4, scope: true },
  minigun: { name: 'Hailstorm minigun', mag: 200, damage: 16, gap: 0.035, auto: true, spin: 0.7, heavy: true, reload: 4.2, spread: 0.017, kick: 0.0018, range: 150, rounds: 200, price: 260, cost: 9000, start: 0, loud: 0.65 },
  grenade: { name: 'Grenades', mag: 1, gap: 0.8, reload: 0.5, thrown: true, range: 60, rounds: 4, price: 220, cost: 220, kick: 0, start: 0 },
};
export const ORDER = ['fists', 'pistol', 'smg', 'shotgun', 'rifle', 'launcher', 'sniper', 'minigun', 'grenade'];
const MELEE = ['fists', 'bat', 'knife'];
const GUNS = ORDER.slice(1);
const BOXED = GUNS.filter((k) => !WEAPONS[k].rocket && !WEAPONS[k].thrown); // what "a box for each gun" covers
const ARMOUR = 300;
// what can be used from where: one hand on the wheel leaves one for a pistol or an SMG
const FROM = { car: ['pistol', 'smg'], boat: ['pistol', 'smg', 'rifle'], heli: ['smg', 'rifle', 'launcher'] };
const GRAVITY = 17; // what a thrown grenade falls at
const CAR_BOX = [0.95, 2.25, 0.22, 1.45], BIKE_BOX = [0.42, 1.05, 0.15, 1.55];

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Vector3(), _c = new THREE.Vector3(), _e = new THREE.Vector3();
const _s = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _a = new THREE.Vector3();
const who = { t: 0, n: null, head: false };

/** Something to hold, built like the pistol: the barrel runs along the forearm (-y), the top of the gun is +z. */
export function createGun(kind) {
  if (kind === 'pistol') return createPistol();
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.42, metalness: 0.6 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3d26, roughness: 0.6 });
  const olive = new THREE.MeshStandardMaterial({ color: 0x4a5236, roughness: 0.6 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xaab0b8, roughness: 0.3, metalness: 0.85 });
  const part = (w, len, h, y, z, m = dark, tilt = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, len, h), m);
    mesh.position.set(0, y, z);
    mesh.rotation.x = tilt;
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  const rod = (r, len, y, z, m = dark, r2 = r) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, 10), m);
    mesh.position.set(0, y, z);
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  let muzzle = -0.7, mz = 0.04;
  if (kind === 'smg') {
    part(0.042, 0.3, 0.062, -0.42, 0.035);
    part(0.026, 0.14, 0.028, -0.63, 0.04);
    part(0.03, 0.055, 0.17, -0.42, -0.07);
    part(0.032, 0.05, 0.1, -0.3, -0.03, dark, 0.2);
    part(0.028, 0.18, 0.035, -0.19, 0.03);
  } else if (kind === 'shotgun') {
    part(0.046, 0.3, 0.072, -0.38, 0.03);
    part(0.034, 0.52, 0.034, -0.76, 0.045);
    part(0.05, 0.18, 0.05, -0.68, 0.0, wood);
    part(0.04, 0.27, 0.08, -0.11, 0.01, wood);
    part(0.032, 0.05, 0.09, -0.3, -0.035, dark, 0.2);
    muzzle = -1.02;
  } else if (kind === 'rifle') {
    part(0.042, 0.34, 0.076, -0.4, 0.03);
    part(0.046, 0.26, 0.056, -0.69, 0.035);
    part(0.022, 0.2, 0.022, -0.9, 0.04);
    part(0.03, 0.07, 0.2, -0.47, -0.09, dark, 0.2);
    part(0.032, 0.05, 0.1, -0.3, -0.035, dark, 0.2);
    part(0.036, 0.27, 0.07, -0.11, 0.02);
    part(0.012, 0.1, 0.03, -0.4, 0.085);
    muzzle = -1.0;
  } else if (kind === 'sniper') {
    part(0.044, 0.36, 0.07, -0.4, 0.03, wood);
    rod(0.014, 0.62, -0.88, 0.045);
    rod(0.022, 0.1, -1.2, 0.045);
    part(0.04, 0.3, 0.075, -0.1, 0.015, wood);
    part(0.03, 0.06, 0.12, -0.45, -0.06);
    rod(0.026, 0.3, -0.42, 0.11); // the scope, on two rings
    part(0.02, 0.02, 0.04, -0.33, 0.085);
    part(0.02, 0.02, 0.04, -0.51, 0.085);
    muzzle = -1.25;
    mz = 0.045;
  } else if (kind === 'minigun') {
    part(0.12, 0.3, 0.13, -0.3, -0.02);
    const drum = rod(0.055, 0.56, -0.72, -0.02, steel);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283, b = rod(0.012, 0.6, -0.74, -0.02, dark);
      b.position.x = Math.cos(a) * 0.04;
      b.position.z = -0.02 + Math.sin(a) * 0.04;
    }
    g.barrels = drum;
    part(0.03, 0.05, 0.1, -0.2, 0.09);
    part(0.09, 0.16, 0.2, -0.24, -0.18, olive);
    muzzle = -1.04;
    mz = -0.02;
  } else if (kind === 'grenade') {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), olive);
    ball.scale.y = 1.25;
    ball.position.set(0, -0.36, 0.03);
    g.add(ball);
    part(0.02, 0.03, 0.02, -0.3, 0.03, steel);
    muzzle = -0.36;
  } else if (kind === 'bat') {
    // held at the knob, lying forward out of the fist
    const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.02, 0.84, 10).rotateX(Math.PI / 2), wood);
    bat.position.set(0, -0.36, 0.38);
    bat.rotation.x = -0.3;
    bat.castShadow = true;
    g.add(bat);
  } else if (kind === 'knife') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.032, 0.2), steel);
    blade.position.set(0, -0.37, 0.16);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.03, 0.1), dark);
    grip.position.set(0, -0.36, 0.02);
    g.add(blade, grip);
  } else {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 1.05, 10), olive);
    tube.position.set(0, -0.36, 0.075);
    tube.castShadow = true;
    g.add(tube);
    part(0.032, 0.05, 0.1, -0.3, -0.02, dark, 0.2);
    part(0.02, 0.07, 0.07, -0.5, 0.16);
    part(0.14, 0.04, 0.14, 0.17, 0.075, dark);
    muzzle = -0.9;
    mz = 0.075;
  }
  g.muzzle = new THREE.Object3D();
  g.muzzle.position.set(0, muzzle, mz);
  g.add(g.muzzle);
  return g;
}

/** Distance along a ray to the ground or the sea, or max. */
function groundRay(o, d, max) {
  const under = (t) => o.y + d.y * t < Math.max(heightAt(o.x + d.x * t, o.z + d.z * t), SEA);
  let prev = 0;
  for (let t = Math.min(1.5, max); ; t = Math.min(max, t + (t > 40 ? 3 : 1.5))) {
    if (under(t)) {
      let a = prev, b = t;
      for (let i = 0; i < 6; i++) {
        const m = (a + b) / 2;
        if (under(m)) b = m;
        else a = m;
      }
      return b;
    }
    if (t >= max) return max;
    prev = t;
  }
}

/** Distance along a ray to a box turned to heading `yaw`: box is [half width, half length, bottom, top]. Or Infinity. */
function boxRay(x, y, z, yaw, o, d, max, box) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const rx = o.x - x, rz = o.z - z;
  const lo = [rx * c - rz * s, o.y - y, rx * s + rz * c], ld = [d.x * c - d.z * s, d.y, d.x * s + d.z * c];
  const mn = [-box[0], box[2], -box[1]], mx = [box[0], box[3], box[1]];
  let t0 = 0, t1 = max;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(ld[a]) < 1e-9) {
      if (lo[a] < mn[a] || lo[a] > mx[a]) return Infinity;
      continue;
    }
    let ta = (mn[a] - lo[a]) / ld[a], tb = (mx[a] - lo[a]) / ld[a];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return Infinity;
  }
  return t0 > 0.001 ? t0 : Infinity;
}

/** Distance along a ray to a ball, or Infinity. */
function ballRay(c, r, o, d, max, lift = 0) {
  const px = o.x - c.x, py = o.y - c.y - lift, pz = o.z - c.z;
  const b = px * d.x + py * d.y + pz * d.z, disc = b * b - (px * px + py * py + pz * pz - r * r);
  if (disc < 0) return Infinity;
  const t = -b - Math.sqrt(disc);
  return t > 0 && t < max ? t : Infinity;
}

/** What you carry, what happens when you use it, and what happens when you are the one hit. */
export class Combat {
  constructor(game) {
    const g = (this.g = game);
    this.owned = { fists: true, bat: true, knife: true, pistol: true, smg: true, shotgun: true, rifle: true, launcher: false, sniper: false, minigun: false, grenade: false };
    this.mags = {};
    this.ammo = {};
    this.guns = {};
    for (const k of GUNS) {
      this.mags[k] = WEAPONS[k].start || !WEAPONS[k].cost ? WEAPONS[k].mag : 0;
      this.ammo[k] = WEAPONS[k].start;
      this.guns[k] = createGun(k);
    }
    this.tools = { bat: createGun('bat'), knife: createGun('knife') };
    this.slot = 'pistol'; // the gun Q brings out
    this.hand = 'fists'; // what you hit with when no gun is out: fists, bat or knife
    this.drawn = false;
    this.cool = 0;
    this.reloading = 0;
    this.swing = 0;
    this.spinUp = 0; // the minigun's barrels, 0 at rest to 1 at speed
    this.shots = 0;
    this.dead = false;
    this.dying = 0;
    this.kills = 0;
    this.shop = false;
    this.hinted = false;
    this.res = { t: 0, kind: null, who: null, car: null, carKind: null, ride: null, head: false, point: new THREE.Vector3(), nx: 0, ny: 1, nz: 0 };
    // rockets in flight, grenades in the air, cars on fire, wrecks left smoking, and things lying on the ground to pick up
    const shell = new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8).rotateX(Math.PI / 2);
    this.rockets = [0, 1, 2].map(() => {
      const mesh = new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ color: 0x30343b }));
      mesh.visible = false;
      g.world.scene.add(mesh);
      return { mesh, dir: new THREE.Vector3(), life: 0 };
    });
    const egg = new THREE.SphereGeometry(0.06, 8, 6);
    this.nades = [0, 1, 2, 3].map(() => {
      const mesh = new THREE.Mesh(egg, new THREE.MeshStandardMaterial({ color: 0x3d452d, roughness: 0.6 }));
      mesh.visible = false;
      mesh.castShadow = true;
      g.world.scene.add(mesh);
      return { mesh, vel: new THREE.Vector3(), fuse: 0 };
    });
    this.burning = [];
    this.wrecks = [];
    const bill = new THREE.BoxGeometry(0.36, 0.07, 0.19);
    this.drops = [...Array(18)].map(() => {
      const mesh = new THREE.Mesh(bill, new THREE.MeshBasicMaterial());
      mesh.visible = false;
      mesh.userData.noAO = true;
      g.world.scene.add(mesh);
      return { mesh, life: 0, cash: 0, y: 0 };
    });
    this.nextDrop = 0;
    // on the screen: the view through the scope, and the counter at Halyard Arms
    this.scopeEl = document.createElement('div');
    this.scopeEl.className = 'scope';
    this.scopeEl.innerHTML = '<i></i><i></i>';
    this.shopEl = document.createElement('div');
    this.shopEl.className = 'arms';
    g.hud.root.append(this.scopeEl, this.shopEl);
  }

  get weapon() {
    return WEAPONS[this.slot];
  }
  get mag() {
    return this.mags[this.slot];
  }
  get spare() {
    return this.ammo[this.slot];
  }
  get gun() {
    return this.guns[this.slot];
  }

  /** Gun in hand on your own two feet, and in a state to use it. */
  get armed() {
    const p = this.g.player;
    return this.drawn && !this.g.vehicle && p.mode === 'foot' && !p.swimming && !this.g.life.busy;
  }

  /** Gun out at the wheel, the helm or the controls. */
  get riding() {
    return this.drawn && !!this.g.vehicle && !this.g.life.busy && this.allowed().includes(this.slot);
  }

  /** Able to fire, wherever you are. */
  get ready() {
    return this.armed || this.riding;
  }

  /** The guns that can be used where you are now. */
  allowed() {
    const g = this.g, v = g.vehicle;
    if (!v) return GUNS;
    return FROM[v === g.car ? 'car' : v.kind] || [];
  }

  /** What the weapon readout should say: a gun, a bat or knife in the hand, or null for nothing. */
  get shown() {
    if (this.ready) return this.weapon.name;
    const p = this.g.player;
    return this.hand !== 'fists' && !this.drawn && !this.g.vehicle && p.mode === 'foot' && !p.swimming ? WEAPONS[this.hand].name : null;
  }

  // ---------------------------------------------------------------- the counter at Halyard Arms
  ammoLabel() {
    return this.shop ? 'Step back from the counter' : 'See what Halyard Arms sells';
  }
  ammoPrice() {
    if (this.g.empire.owns('arms')) return 0;
    return BOXED.reduce((sum, k) => sum + (this.owned[k] ? WEAPONS[k].price : 0), 0);
  }
  /** The counter spot: opens the list of what is for sale, or closes it. */
  buyAmmo() {
    this.shop = !this.shop;
    this.shopAt = this.g.player.pos.clone();
    if (this.shop) this.list();
    this.shopEl.classList.toggle('on', this.shop);
  }
  restock() {
    for (const k of BOXED) if (this.owned[k]) this.ammo[k] += WEAPONS[k].rounds;
    return 'A box for each gun.';
  }
  /** Everything on sale, as { label, price, buy }. `buy` returns what to say afterwards. */
  stock() {
    const L = this.g.life, items = [{ label: 'Ammunition for every gun you own', price: this.ammoPrice(), buy: () => this.restock() }];
    for (const k of ['launcher', 'sniper', 'minigun']) {
      const W = WEAPONS[k];
      if (!this.owned[k]) {
        items.push({ label: `${W.name}${W.rocket ? `, with ${W.rounds} rockets` : `, with ${W.rounds} rounds`}`, price: W.cost, buy: () => {
          this.owned[k] = true;
          this.mags[k] = W.mag;
          this.ammo[k] += W.rounds - W.mag;
          return `Yours. Press ${ORDER.indexOf(k) + 1} to bring it out.`;
        } });
      } else if (W.rocket) items.push({ label: `${W.rounds} rockets`, price: W.price, buy: () => { this.ammo[k] += W.rounds; return `${W.rounds} more rockets.`; } });
    }
    const G = WEAPONS.grenade;
    items.push({ label: `${G.rounds} grenades`, price: G.price, buy: () => {
      this.ammo.grenade += this.owned.grenade ? G.rounds : G.rounds - 1;
      if (!this.owned.grenade) this.mags.grenade = 1;
      this.owned.grenade = true;
      return 'Press 9 to take one in your hand. They go off three seconds after you throw.';
    } });
    items.push({ label: 'Body armour', price: ARMOUR, buy: () => {
      if (L.armor >= 100) return null;
      L.armor = 100;
      return 'Vest on. It takes the hits before you do.';
    } });
    return items;
  }
  list() {
    this.items = this.stock();
    this.shopEl.innerHTML = `<h4>Halyard Arms</h4><ol>${this.items.map((it, i) => `<li><kbd>${i + 1}</kbd><span>${it.label}</span><b>${it.price ? '$' + it.price.toLocaleString('en-US') : 'On the house'}</b></li>`).join('')}</ol><p>Press a number to buy. Walk away to finish.</p>`;
  }
  /** While the counter is open the number keys buy instead of drawing guns. */
  browse(input) {
    const g = this.g, L = g.life, p = g.player.pos;
    if (Math.hypot(p.x - this.shopAt.x, p.z - this.shopAt.z) > 2.2 || input.hit('Escape')) return this.buyAmmo();
    this.items.forEach((it, i) => {
      if (!input.hit('Digit' + (i + 1))) return;
      if (L.money < it.price) return g.hud.toast(`You are $${(it.price - L.money).toLocaleString('en-US')} short.`);
      const said = it.buy();
      if (said === null) return g.hud.toast('You are already wearing a fresh vest.');
      L.money -= it.price;
      g.audio.chime();
      g.hud.toast(said);
      this.list();
    });
  }
  launcherLabel() {
    const W = WEAPONS.launcher;
    return this.owned.launcher ? `Buy ${W.rounds} rockets · $${W.price}` : `Buy the ${W.name}, with ${W.rounds} rockets · $${W.cost.toLocaleString('en-US')}`;
  }
  buyLauncher() {
    const g = this.g, W = WEAPONS.launcher, cost = this.owned.launcher ? W.price : W.cost;
    if (g.life.money < cost) return g.hud.toast(`You are $${(cost - g.life.money).toLocaleString('en-US')} short.`);
    g.life.money -= cost;
    this.ammo.launcher += this.owned.launcher ? W.rounds : W.rounds - 1;
    if (!this.owned.launcher) {
      this.owned.launcher = true;
      this.mags.launcher = 1;
      g.hud.toast('Yours. Press 6 to shoulder it. Stand well back from what you hit.');
    } else g.hud.toast(`${W.rounds} more rockets.`);
    g.audio.chime();
  }
  armourLabel() {
    return `Buy body armour · $${ARMOUR}`;
  }
  buyArmour() {
    const g = this.g;
    if (g.life.armor >= 100) return g.hud.toast('You are already wearing a fresh vest.');
    if (g.life.money < ARMOUR) return g.hud.toast(`You are $${ARMOUR - g.life.money} short.`);
    g.life.money -= ARMOUR;
    g.life.armor = 100;
    g.audio.chime();
    g.hud.toast('Vest on. It takes the hits before you do.');
  }

  /** Everything you carry is taken off you when you are booked. */
  confiscate() {
    for (const k of GUNS) {
      this.ammo[k] = 0;
      this.mags[k] = k === 'pistol' ? WEAPONS.pistol.mag : 0;
    }
    this.draw(false);
  }

  // ---------------------------------------------------------------- in the hand
  draw(on) {
    this.drawn = on;
    this.reloading = 0;
    this.spinUp = 0;
    this.hold();
  }

  /** Put the right thing in the right hand: the gun that is out, the bat or knife when on foot, or nothing. */
  hold() {
    const g = this.g, p = g.player;
    const onFoot = !g.vehicle && p.mode !== 'riding';
    const want = this.drawn && (onFoot || this.allowed().includes(this.slot)) ? this.gun : !this.drawn && onFoot && this.hand !== 'fists' ? this.tools[this.hand] : null;
    if (p.char.held !== want) p.char.hold(want);
  }

  select(key) {
    const g = this.g;
    if (key === 'fists') {
      // key 1 puts a gun away; pressed again it steps through what you can hit with
      if (this.drawn) return this.draw(false);
      const mine = MELEE.filter((k) => this.owned[k]);
      this.hand = mine[(mine.indexOf(this.hand) + 1) % mine.length];
      this.hold();
      return g.hud.toast(this.hand === 'fists' ? 'Bare hands.' : `${WEAPONS[this.hand].name} in hand. F or click to swing.`);
    }
    const W = WEAPONS[key];
    if (!this.owned[key]) return g.hud.toast(`You do not own ${W.thrown ? 'any grenades' : 'the ' + W.name}. Halyard Arms on Park Street sells ${W.thrown ? 'them' : 'it'}.`);
    if (!g.vehicle && g.player.mode !== 'foot') return;
    if (g.vehicle && !this.allowed().includes(key)) {
      const can = this.allowed();
      return g.hud.toast(can.length ? `Not from here. ${can.map((k) => WEAPONS[k].name).join(', ')} only.` : 'You need your hands for this.');
    }
    this.slot = key;
    this.draw(true);
    g.audio.click();
    if (g.vehicle && !this.hinted) {
      this.hinted = true;
      g.hud.toast('Look round with the mouse to aim. Click or F fires. 1 puts it away.');
    }
  }

  reload() {
    const W = this.weapon;
    if (this.reloading > 0 || this.mag === W.mag || !this.spare) return;
    this.reloading = W.reload;
    if (!W.thrown) this.g.audio.click(true);
  }

  update(dt, input) {
    const g = this.g, W = this.weapon, rig = g.rig, p = g.player;
    this.cool -= dt;
    if (this.reloading > 0 && (this.reloading -= dt) <= 0) {
      const n = Math.min(W.mag - this.mag, this.spare);
      this.mags[this.slot] += n;
      this.ammo[this.slot] -= n;
    }
    if (this.swing > 0 && (this.swing -= dt) <= 0) this.land();
    this.fly(dt);
    this.lob(dt);
    this.upturned(dt);
    this.burn(dt);
    this.gather(dt);
    // what the camera and the body should know about what is in your hands
    const act = !!input && !this.dead;
    rig.gun = this.riding;
    rig.scope = act && this.armed && !!W.scope && input.mouseDown(2);
    p.heavy = this.armed && !!W.heavy;
    this.scopeEl.classList.toggle('on', rig.scope);
    this.hold();
    const pull = act && this.ready && !this.shop && ((input.locked && input.mouseDown(0)) || input.down('KeyF'));
    if (W.spin) {
      this.spinUp = clamp(this.spinUp + (pull ? dt / W.spin : -dt * 1.6), 0, 1);
      if (this.gun.barrels) this.gun.barrels.rotation.y += this.spinUp * 40 * dt;
    }
    if (!act) return;
    if (this.shop) return this.browse(input);
    ORDER.forEach((k, i) => { if (input.hit('Digit' + (i + 1))) this.select(k); });
    if (input.hit('Tab')) {
      const mine = GUNS.filter((k) => this.owned[k] && this.allowed().includes(k));
      if (mine.length) this.select(mine[(mine.indexOf(this.slot) + (this.drawn ? 1 : 0) + mine.length) % mine.length]);
    }
    if (input.hit('KeyQ')) {
      if (this.drawn) this.draw(false);
      else this.select(this.slot);
    }
    if (!this.ready) return;
    if (input.hit('KeyR')) this.reload();
    if (W.spin ? pull && this.spinUp >= 1 : W.auto ? pull : input.mouseHit(0) || input.hit('KeyF')) {
      this.fire();
      for (let more = 2; W.auto && more > 0 && this.cool <= 0 && this.mag > 0 && this.reloading <= 0; more--) this.fire();
    }
  }

  /** Follow a ray through the world: walls, ground, people, cars, boats and aircraft. The result object is reused. */
  trace(o, d, range) {
    const g = this.g, ph = g.world.physics, R = this.res, mine = g.vehicle;
    R.t = ph.raycast(o.x, o.y, o.z, d.x, d.y, d.z, range, true);
    R.kind = R.t < range ? 'wall' : null;
    R.nx = ph.nx; R.ny = ph.ny; R.nz = ph.nz;
    const tg = groundRay(o, d, R.t);
    if (tg < R.t) {
      R.t = tg;
      R.kind = o.y + d.y * tg <= SEA + 0.05 ? 'water' : 'ground';
      R.nx = 0; R.ny = 1; R.nz = 0;
    }
    for (const [src, kind] of [[g.npcs, 'person'], [g.heat, 'cop'], [g.foes, 'foe']]) {
      src.ray(o.x, o.y, o.z, d.x, d.y, d.z, R.t, who);
      if (who.n) { R.t = who.t; R.kind = kind; R.who = who.n; R.head = who.head; }
    }
    const car = (kind, c, x, y, z, yaw, box) => {
      const t = boxRay(x, y, z, yaw, o, d, R.t, box);
      if (t < R.t) { R.t = t; R.kind = 'car'; R.car = c; R.carKind = kind; }
    };
    for (const c of g.traffic.cars) if (!(c.away > 0)) car('traffic', c, c.x, 0, c.z, c.yaw, CAR_BOX);
    for (const c of g.heat.cars) car('police', c, c.pos.x, c.pos.y, c.pos.z, c.yaw, CAR_BOX);
    for (const c of g.fleet.cars) if (c !== mine) car('own', c, c.pos.x, c.pos.y, c.pos.z, c.yaw, c.S.bike ? BIKE_BOX : CAR_BOX);
    // boats and helicopters, yours and theirs
    const ride = (kind, r) => {
      if (r === mine || r.down > 0 || !r.group.visible) return;
      const t = r.kind === 'boat' ? boxRay(r.pos.x, r.pos.y, r.pos.z, r.yaw, o, d, R.t, r.box) : ballRay(r.pos, 2.3, o, d, R.t, 1.3);
      if (t < R.t) { R.t = t; R.kind = kind; R.ride = r; }
    };
    for (const r of g.fleet.rides) ride('ride', r);
    for (const r of g.heat.craft) ride('craft', r);
    const heli = g.heat.chopper;
    if (heli.on) {
      const t = ballRay(heli.pos, 2.6, o, d, R.t);
      if (t < R.t) { R.t = t; R.kind = 'chopper'; }
    }
    for (const gs of g.heat.gunships) {
      if (!gs.on) continue;
      const t = ballRay(gs.pos, 2.6, o, d, R.t);
      if (t < R.t) { R.t = t; R.kind = 'gunship'; R.ride = gs; }
    }
    const tank = g.heat.army.tank;
    if (tank.on) {
      const t = boxRay(tank.pos.x, tank.pos.y, tank.pos.z, tank.yaw, o, d, R.t, tank.box);
      if (t < R.t) { R.t = t; R.kind = 'tank'; }
    }
    R.point.copy(o).addScaledVector(d, R.t);
    return R;
  }

  fire() {
    const g = this.g, W = this.weapon, p = g.player, v = g.vehicle, P = g.focusPos;
    if (this.cool > 0 || this.reloading > 0) return;
    if (!this.mag) {
      if (this.spare) return this.reload();
      this.cool = 0.3;
      g.audio.click();
      return g.hud.toast(W.thrown ? 'No grenades left.' : 'Out of ammunition. Halyard Arms sells more.');
    }
    this.mags[this.slot]--;
    this.cool = (W.auto ? Math.max(this.cool, -0.06) : 0) + W.gap; // a fast gun keeps its rate however slowly the frames come
    g.camera.getWorldDirection(_e);
    // start level with the shooter, so nothing between the camera and your shoulder is struck
    _s.set(P.x, P.y + (v ? (v.kind === 'heli' ? 1.0 : 1.15) : 1.4), P.z);
    _o.copy(g.camera.position);
    _o.addScaledVector(_e, Math.max(0, _s.sub(_o).dot(_e)));
    // where the shot leaves from: the muzzle if it can be seen, else beside whatever you are sitting in
    const seen = p.root.visible && !g.rig.firstPerson && !g.rig.scope;
    if (seen) {
      p.root.updateWorldMatrix(true, true);
      this.gun.muzzle.getWorldPosition(_m);
    } else if (v) _m.set(P.x + Math.cos(v.yaw) * 0.9, P.y + 1.05, P.z - Math.sin(v.yaw) * 0.9);
    else _m.copy(_o).addScaledVector(_e, 0.5).y -= 0.12;
    // in a vehicle the gun is not at your eye: send the shot from the gun at whatever the crosshair is on
    let from = _o, base = _e;
    if (v || W.rocket || W.thrown) {
      _a.copy(this.trace(_o, _e, W.range || 200).point);
      _b.subVectors(_a, _m);
      if (_b.lengthSq() > 9 && _b.normalize().dot(_e) > 0.3) base = _b;
      from = _m;
    }
    if (!W.thrown) g.fx.flash(_m, base);
    g.rig.pitch -= W.kick;
    g.rig.shake = Math.max(g.rig.shake, W.pellets || W.scope ? 0.07 : W.spin ? 0.012 : 0.03);
    g.npcs.alarm(P.x, P.z, W.thrown ? 0 : 60);
    if (!W.thrown) {
      g.traffic.scare(P.x, P.z, 45);
      g.heat.crime('shots');
    }
    if (W.thrown) {
      const n = this.nades.find((x) => x.fuse <= 0);
      if (n) {
        // thrown to come down where the crosshair is, as far as an arm can send it
        n.mesh.position.copy(_m);
        const reach = Math.min(Math.hypot(_a.x - _m.x, _a.z - _m.z), 42), air = clamp(reach / 15, 0.55, 2.2), flat = Math.hypot(base.x, base.z) || 1;
        n.vel.set((base.x / flat) * (reach / air), (_a.y - _m.y) * Math.min(1, 42 / Math.max(reach, 1)) / air + 0.5 * GRAVITY * air, (base.z / flat) * (reach / air));
        n.fuse = 3;
        n.mesh.visible = true;
      }
      p.char.strike?.();
      if (!this.mag && this.spare) this.reload();
      return;
    }
    if (W.rocket) {
      const r = this.rockets.find((x) => x.life <= 0);
      if (r) {
        r.mesh.position.copy(_m);
        r.dir.copy(base);
        r.mesh.lookAt(_c.copy(_m).add(r.dir));
        r.mesh.visible = true;
        r.life = 5;
      }
      g.audio.whoosh();
      if (!this.mag && this.spare) this.reload();
      return;
    }
    if (!W.spin || this.shots++ % 3 === 0) g.audio.shot(W.loud);
    // steadier standing than running; from a seat, a little worse than standing however fast you go
    const wide = g.rig.scope ? W.scoped : W.spread * (v ? 1.15 : Math.abs(g.speedNow) < 1 ? 1 : 1.6) * (g.rig.zoomed ? 0.45 : 1);
    for (let k = 0; k < (W.pellets || 1); k++) {
      _d.set(base.x + (Math.random() - 0.5) * 2 * wide, base.y + (Math.random() - 0.5) * 2 * wide, base.z + (Math.random() - 0.5) * 2 * wide).normalize();
      const R = this.trace(from, _d, W.range);
      if (W.spin ? this.shots % 2 === 0 : k % 3 === 0) g.fx.tracer(_m, R.point);
      this.strike(R, _d, W.damage, k > 0 || (W.spin && this.shots % 3 !== 0));
    }
    if (!this.mag && this.spare && W.scope) this.reload();
  }

  /** Whatever a bullet does where it lands. */
  strike(R, d, damage, quiet = false) {
    const g = this.g, fx = g.fx, P = R.point;
    if (R.kind === 'person' || R.kind === 'cop' || R.kind === 'foe') {
      const dmg = damage * (R.head ? 3 : 1);
      const out = R.kind === 'cop' ? g.heat.shot(R.who, dmg, d, P) : R.kind === 'foe' ? g.foes.shot(R.who, dmg, d, P) : g.npcs.hurt(R.who, dmg, d, P);
      fx.dust(P.x, P.y, P.z, -d.x, 0.2, -d.z, 0.78, 0.72, 0.68);
      g.hud.hitMark(out === 'killed');
      if (!quiet) g.audio.thud(0.5);
      if (R.kind === 'person') g.heat.crime(out === 'killed' ? 'kill' : 'hurt');
      if (out === 'killed') this.reap(R.kind, R.who);
    } else if (R.kind === 'car') {
      const c = R.car;
      fx.sparks(P.x, P.y, P.z, -d.x, -d.y, -d.z, quiet ? 3 : 7);
      if (!quiet) g.audio.thud(0.3);
      // low and close to a wheel is a tyre, not bodywork
      if (R.carKind !== 'traffic') {
        const s = Math.sin(c.yaw), k = Math.cos(c.yaw), rx = P.x - c.pos.x, rz = P.z - c.pos.z;
        const i = c.wheelAt(rx * k - rz * s, P.y - c.pos.y, rx * s + rz * k);
        if (i >= 0 && c.pump(i, true)) {
          fx.dust(P.x, P.y, P.z, -d.x, 0.4, -d.z, 0.2, 0.2, 0.2);
          g.audio.thud(0.6);
          g.hud.hitMark(false);
        }
      }
      this.hitCar(R.carKind, c, damage * 0.3);
    } else if (R.kind === 'ride' || R.kind === 'craft') {
      fx.sparks(P.x, P.y, P.z, -d.x, -d.y, -d.z, quiet ? 3 : 6);
      if (!quiet) g.audio.thud(0.3);
      g.hud.hitMark(R.kind === 'craft' ? g.heat.hitCraft(R.ride, damage) : R.ride.hit(damage, true));
    } else if (R.kind === 'chopper') {
      fx.sparks(P.x, P.y, P.z, -d.x, -d.y, -d.z, 5);
      g.hud.hitMark(g.heat.hitChopper(damage));
    } else if (R.kind === 'gunship') {
      fx.sparks(P.x, P.y, P.z, -d.x, -d.y, -d.z, 5);
      g.hud.hitMark(g.heat.hitGunship(R.ride, damage));
    } else if (R.kind === 'tank') {
      // bullets ring off armour: it takes rockets and grenades
      fx.sparks(P.x, P.y, P.z, -d.x, -d.y, -d.z, quiet ? 2 : 5);
      if (!quiet) g.audio.thud(0.25);
      g.heat.army.hit(damage * 0.04);
      g.hud.hitMark(false);
    } else if (R.kind === 'water') {
      fx.dust(P.x, P.y, P.z, 0, 2, 0, 0.9, 0.95, 1);
    } else if (R.kind) {
      if (R.kind === 'wall' && g.breakables?.shot(P, d, damage)) return;
      if (R.kind === 'wall') fx.sparks(P.x, P.y, P.z, R.nx, R.ny, R.nz, 4);
      fx.dust(P.x, P.y, P.z, R.nx, R.ny, R.nz);
      fx.hole(P.x, P.y, P.z, R.nx, R.ny, R.nz);
    }
  }

  // ---------------------------------------------------------------- fists, bat and knife
  punch() {
    const g = this.g, p = g.player, M = WEAPONS[this.hand];
    if (this.cool > 0 || this.swing > 0 || p.mode !== 'foot' || p.swimming) return;
    this.cool = M.gap;
    this.swing = this.hand === 'knife' ? 0.12 : 0.17;
    p.char.strike?.();
  }

  /** The moment a blow arrives: whoever stands closest in front of you takes it. */
  land() {
    const g = this.g, p = g.player, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), M = WEAPONS[this.hand], fist = this.hand === 'fists';
    let best = null, bd = M.reach, kind = null;
    for (const [list, k] of [[g.npcs.list, 'person'], [g.heat.cops, 'cop'], [g.foes.list, 'foe']]) {
      for (const n of list) {
        if (n.fall || n.dead || !n.c.root.visible || Math.abs(n.y - p.pos.y) > 1.2) continue;
        const dx = n.x - p.pos.x, dz = n.z - p.pos.z, d = Math.hypot(dx, dz);
        if (d < bd && dx * fx + dz * fz > d * 0.45) { best = n; bd = d; kind = k; }
      }
    }
    if (!best) return;
    _d.set(best.x - p.pos.x, 0, best.z - p.pos.z).normalize();
    _c.set(best.x, best.y + 1.45, best.z);
    const out = kind === 'cop' ? g.heat.shot(best, M.damage * 0.9, _d, _c, M.shove) : kind === 'foe' ? g.foes.shot(best, M.damage, _d, _c, M.shove) : g.npcs.hurt(best, M.damage, _d, _c, M.shove, fist);
    g.audio.punch();
    g.hud.hitMark(out === 'killed');
    g.rig.shake = Math.max(g.rig.shake, fist ? 0.04 : 0.07);
    g.fx.dust(_c.x, _c.y, _c.z, -_d.x, 0.2, -_d.z, 0.8, 0.76, 0.72);
    if (kind === 'person') {
      g.npcs.alarm(p.pos.x, p.pos.z, fist ? 14 : 22);
      g.heat.crime(out === 'killed' ? 'kill' : fist ? 'fight' : 'hurt');
    }
    if (out === 'killed') this.reap(kind, best);
  }

  /** A bike has hit something hard: whoever is on it goes over the bars, and may get up again. */
  unseat(bike, hard) {
    const g = this.g, p = g.player, vx = bike.vx, vz = bike.vz, v = Math.hypot(vx, vz), fx = Math.sin(bike.yaw), fz = Math.cos(bike.yaw);
    if (g.vehicle !== bike || this.dead) return;
    g.eject();
    p.pos.y += 0.5;
    p.tumble(_m.set(fx * (3 + hard * 4) + vx * 0.8, 2.8 + hard * 2.2, fz * (3 + hard * 4) + vz * 0.8), _c.set(fx, 0.3, fz).multiplyScalar(2.2), _o.set(p.pos.x, p.pos.y + 1.3, p.pos.z), 1.5);
    bike.vx *= 0.3;
    bike.vz *= 0.3;
    g.audio.thud(1);
    g.rig.shake = Math.max(g.rig.shake, 0.3);
    this.hurtPlayer(10 + hard * 22 + v * 0.5, p.pos.x - fx, p.pos.z - fz);
  }

  // ---------------------------------------------------------------- rockets, grenades, fire and wreckage
  fly(dt) {
    const g = this.g;
    for (const r of this.rockets) {
      if (r.life <= 0) continue;
      const step = 75 * dt, P = r.mesh.position;
      const R = this.trace(P, r.dir, step);
      r.life -= dt;
      if (R.kind || r.life <= 0) {
        r.life = 0;
        r.mesh.visible = false;
        // a rocket that strikes a hull or an airframe finishes it, whatever the blast would have done
        if (R.kind === 'chopper') g.heat.hitChopper(1000);
        else if (R.kind === 'gunship') g.heat.hitGunship(R.ride, 1000);
        else if (R.kind === 'tank') g.heat.army.hit(520);
        else if (R.kind === 'ride') R.ride.hit(1000, true);
        else if (R.kind === 'craft') g.heat.hitCraft(R.ride, 1000);
        this.blast(R.point.x, R.point.y, R.point.z, 8.5);
        continue;
      }
      g.fx.emit({ x: P.x, y: P.y, z: P.z, life: 0.9, size: 0.5, grow: 1.6, r: 0.8, g: 0.8, b: 0.8, a: 0.5, drag: 1, lift: 0.5 });
      g.fx.emit({ x: P.x, y: P.y, z: P.z, life: 0.08, size: 0.9, r: 3.4, g: 2, b: 0.6, add: true, drag: 0 });
      P.addScaledVector(r.dir, step);
    }
  }

  /** Grenades in the air and on the ground: they fall, bounce off what they meet, and go off when the fuse runs out. */
  lob(dt) {
    const g = this.g, ph = g.world.physics;
    for (const n of this.nades) {
      if (n.fuse <= 0) continue;
      const P = n.mesh.position, V = n.vel;
      n.fuse -= dt;
      if (n.fuse <= 0) {
        n.mesh.visible = false;
        this.blast(P.x, P.y + 0.2, P.z, 8);
        continue;
      }
      V.y -= GRAVITY * dt;
      const sp = V.length(), step = sp * dt;
      if (step > 1e-4) {
        _n.copy(V).divideScalar(sp);
        const t = ph.raycast(P.x, P.y, P.z, _n.x, _n.y, _n.z, step + 0.08, true);
        if (t < step + 0.08) {
          // off a wall, a roof or a kerb: it keeps under half its speed
          const dot = V.x * ph.nx + V.y * ph.ny + V.z * ph.nz;
          V.x -= 2 * dot * ph.nx; V.y -= 2 * dot * ph.ny; V.z -= 2 * dot * ph.nz;
          V.multiplyScalar(0.42);
        } else P.addScaledVector(V, dt);
      }
      const floor = Math.max(heightAt(P.x, P.z), SEA - 0.4) + 0.07;
      if (P.y < floor) {
        P.y = floor;
        if (V.y < 0) V.y *= -0.38;
        V.x *= 0.62;
        V.z *= 0.62;
        if (Math.abs(V.y) < 0.9) V.y = 0;
      }
      n.mesh.rotation.x += sp * dt * 3;
    }
  }

  /**
   * An explosion at a point: everything within `radius` is burnt or wrecked, and the shock beyond it
   * throws cars over, knocks people off their feet and brings down whatever stands loose.
   */
  blast(x, y, z, radius = 8, own = true) {
    const g = this.g, cam = g.camera.position, far = Math.hypot(cam.x - x, cam.y - y, cam.z - z), shock = radius * 1.7;
    g.fx.blast(x, y, z, radius / 8);
    g.audio.boom(clamp(1.15 - far / 160, 0.12, 1));
    g.rig.shake = Math.max(g.rig.shake, clamp(0.75 - far / 80, 0, 0.6));
    const each = (list, kind, hurt) => {
      for (const n of list) {
        if (n.fall || n.dead || !n.c.root.visible) continue;
        const d = Math.hypot(n.x - x, n.y + 0.9 - y, n.z - z);
        if (d > shock) continue;
        _d.set(n.x - x, 0, n.z - z).normalize();
        if (d > radius) {
          // outside the fire but not the shock: off their feet, and up again in a moment
          const k = 1 - (d - radius) / (shock - radius);
          n.knock(_m.set(_d.x * (3 + 6 * k), 1.5 + 3 * k, _d.z * (3 + 6 * k)), _n.copy(_d).multiplyScalar(2 + 3 * k), _c.set(n.x, n.y + 0.9, n.z));
          if (kind === 'person') n.state = n.fixed ? n.state : 'walk';
          continue;
        }
        _d.y = 0.7;
        const out = hurt(n, 240 * (1 - d / radius) + 20, _d, _c.set(n.x, n.y + 0.8, n.z));
        if (kind === 'person' && own) g.heat.crime(out === 'killed' ? 'kill' : 'hurt');
        if (out === 'killed' && own) this.reap(kind, n);
      }
    };
    each(g.npcs.list, 'person', (n, dmg, dir, at) => g.npcs.hurt(n, dmg, dir, at, 6));
    each(g.heat.cops, 'cop', (n, dmg, dir, at) => g.heat.shot(n, dmg, dir, at, 6));
    each(g.foes.list, 'foe', (n, dmg, dir, at) => g.foes.shot(n, dmg, dir, at, 6));
    // cars: burnt near the middle, thrown over further out; one that catches goes up soon after, so they go off in a chain
    const car = (kind, c, cx, cy, cz) => {
      const d = Math.hypot(cx - x, cy - y, cz - z);
      if (d >= shock) return;
      // the car you are in gives you a moment to get out; others go up in a quick chain
      if (d < radius) this.hitCar(kind, c, 190 * (1 - d / radius) + 30, kind === 'own' && g.vehicle === c ? 3.2 : 0.9 + Math.random() * 1.4);
      const k = 1 - d / shock;
      if (k < 0.22 || c.air || (kind === 'own' && c.S.bike && g.vehicle === c)) {
        if (kind === 'own' && c.S.bike && g.vehicle === c && k > 0.2) this.unseat(c, k);
        return;
      }
      const ax = (cx - x) / (d || 1), az = (cz - z) / (d || 1), side = (ax * Math.cos(c.yaw) - az * Math.sin(c.yaw)) >= 0 ? 1 : -1;
      const out = 4 + 11 * k, up = 3 + 10 * k * (c.S.truck ? 0.6 : 1);
      const spin = { p: (Math.random() - 0.5) * 2 * k, r: rollFor(up, side, 0.25 + 0.5 * k), y: (Math.random() - 0.5) * 4 * k };
      if (kind === 'traffic') g.traffic.toss(c, ax * out, up, az * out, spin);
      else c.launch(c.vx + ax * out, up, c.vz + az * out, spin);
    };
    for (const c of g.traffic.cars) if (!(c.away > 0)) car('traffic', c, c.x, 0.6, c.z);
    for (const c of g.heat.cars) car('police', c, c.pos.x, c.pos.y + 0.6, c.pos.z);
    for (const c of g.fleet.cars) car('own', c, c.pos.x, c.pos.y + 0.6, c.pos.z);
    const hull = (r) => {
      const d = Math.hypot(r.pos.x - x, r.pos.y + 0.8 - y, r.pos.z - z);
      return d < radius + 1.5 && !(r.down > 0) ? 230 * (1 - d / (radius + 1.5)) + 40 : 0;
    };
    for (const r of g.fleet.rides) { const dmg = hull(r); if (dmg) r.hit(dmg, own); }
    for (const r of [...g.heat.craft]) { const dmg = hull(r); if (dmg) g.heat.hitCraft(r, dmg); }
    const heli = g.heat.chopper;
    if (heli.on && heli.pos.distanceTo(_c.set(x, y, z)) < radius + 3) g.heat.hitChopper(1000);
    for (const gs of g.heat.gunships) if (gs.on && gs.pos.distanceTo(_c.set(x, y, z)) < radius + 3) g.heat.hitGunship(gs, 1000);
    g.heat.army.blast(x, y, z, radius);
    g.breakables?.blast(x, y, z, radius);
    const P = g.focusPos, dp = Math.hypot(P.x - x, P.y + 1 - y, P.z - z);
    if (dp < radius) this.hurtPlayer(120 * (1 - dp / radius), x, z);
    else if (dp < shock && !g.vehicle && g.player.mode === 'foot' && !this.dead) {
      // the shock throws you down too, as it does everybody
      const k = 1 - (dp - radius) / (shock - radius), p = g.player;
      _d.set(P.x - x, 0, P.z - z).normalize();
      if (k > 0.35 && p.tumble) p.tumble(_m.set(_d.x * (3 + 5 * k), 2 + 3 * k, _d.z * (3 + 5 * k)), _n.copy(_d).multiplyScalar(2), _o.set(P.x, P.y + 1.2, P.z), 1.2);
    }
    g.npcs.alarm(x, z, 90);
    g.traffic.scare(x, z, 70);
    g.jobs.blastAt(x, y, z);
    if (own) g.heat.crime('blast');
  }

  /**
   * Damage to a car. kind: 'traffic' | 'police' | 'own'. Enough of it and the car catches fire, and
   * goes up `fuse` seconds later.
   */
  hitCar(kind, c, damage, fuse = 2.8) {
    if (c.burn > 0 || c.wrecked) return;
    c.hp -= damage;
    if (c.hp > 0) return;
    c.burn = fuse;
    this.burning.push({ kind, c });
    if (kind === 'own' && this.g.vehicle === c) this.g.hud.toast('She is on fire. Get out.');
  }

  /** Cars left on their side or their roof catch fire after a few seconds, as cars do in films. */
  upturned(dt) {
    const g = this.g;
    const check = (kind, c) => {
      if (c.over == null || c.burn > 0 || c.wrecked) { c.overT = 0; return; }
      c.overT = (c.overT || 0) + dt;
      if (kind === 'own' && g.vehicle === c && !c.warned) {
        c.warned = true;
        g.hud.toast(`${Math.abs(c.over) > 2 ? 'She is on her roof' : 'She is on her side'}. Press E to get out before she goes up.`);
      }
      if (c.overT > (kind === 'own' && g.vehicle === c ? 7 : 5)) this.hitCar(kind, c, 1e4, 2.2);
    };
    for (const c of g.fleet.cars) check('own', c);
    for (const c of g.heat.cars) check('police', c);
    for (const c of g.traffic.cars) if (!(c.away > 0)) check('traffic', c);
  }

  burn(dt) {
    const g = this.g, at = (e) => (e.kind === 'traffic' ? _c.set(e.c.x, e.c.group.position.y, e.c.z) : _c.copy(e.c.pos));
    // many fires at once share the smoke between them, so no one of them goes thin
    const flames = clamp(5 / (this.burning.length + this.wrecks.length * 0.5 + 1), 0.35, 1);
    for (let i = this.burning.length - 1; i >= 0; i--) {
      const e = this.burning[i], P = at(e);
      g.fx.fire(P.x, P.y + 1.0, P.z, 1.5 * flames);
      if ((e.c.burn -= dt) > 0) continue;
      this.burning.splice(i, 1);
      e.c.burn = 0;
      e.c.wrecked = true;
      (e.kind === 'traffic' ? g.traffic : e.kind === 'police' ? g.heat : g.fleet).wreck(e.c);
      this.wrecks.push({ ...e, t: 28 });
      // the shell jumps with its own blast, and pieces of it come down all round
      if (e.c.S && !e.c.air) {
        const ang = Math.random() * 6.283;
        const vy = 6 + Math.random() * 3, spin = { p: (Math.random() - 0.5) * 2, r: rollFor(vy, Math.random() < 0.5 ? -1 : 1, 0.5), y: (Math.random() - 0.5) * 2 };
        if (e.kind === 'traffic') g.traffic.toss(e.c, Math.cos(ang) * 1.5, vy, Math.sin(ang) * 1.5, spin);
        else if (!(e.kind === 'own' && g.vehicle === e.c)) e.c.launch(Math.cos(ang) * 1.5, vy, Math.sin(ang) * 1.5, spin);
      }
      g.breakables?.debris(P.x, P.y + 1, P.z, 10, e.c.color ?? 0x8a9199);
      this.blast(P.x, P.y + 0.8, P.z, 8, e.kind !== 'own');
      if (e.kind === 'police') g.heat.crime('wreck');
    }
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const e = this.wrecks[i], P = at(e);
      if (e.kind === 'own' && e.c.upset) e.c.update(dt, null); // a burnt shell of yours still lands where it was thrown
      if (e.t > 12) g.fx.fire(P.x, P.y + 0.9, P.z, 0.7 * flames);
      const cam = g.camera.position;
      if ((e.t -= dt) > 0 || Math.hypot(P.x - cam.x, P.z - cam.z) < 30) continue;
      this.wrecks.splice(i, 1);
      e.c.wrecked = false;
      (e.kind === 'traffic' ? g.traffic : e.kind === 'police' ? g.heat : g.fleet).clear(e.c);
    }
  }

  // ---------------------------------------------------------------- what the fallen leave behind
  reap(kind, n) {
    this.kills++;
    const cash = kind === 'cop' ? 0 : kind === 'foe' ? 60 + Math.floor(Math.random() * 180) : 8 + Math.floor(Math.random() * 70);
    this.drop(n.x, n.y, n.z, cash);
  }

  /** Leave a bundle on the ground: cash, or with cash 0 a box of ammunition. */
  drop(x, y, z, cash) {
    const d = this.drops[this.nextDrop];
    this.nextDrop = (this.nextDrop + 1) % this.drops.length;
    d.cash = cash;
    d.life = 60;
    d.y = this.g.world.physics.groundAt(x, z, y + 0.5) + 0.4;
    d.mesh.position.set(x + (Math.random() - 0.5) * 1.6, d.y, z + (Math.random() - 0.5) * 1.6);
    d.mesh.material.color.setRGB(...(cash ? [0.5, 2.4, 0.9] : [0.7, 1.2, 3.0]));
    d.mesh.visible = true;
  }

  gather(dt) {
    const g = this.g, P = g.player.pos, t = g.time;
    for (const d of this.drops) {
      if (d.life <= 0) continue;
      d.life -= dt;
      d.mesh.rotation.y = t * 2.4;
      d.mesh.position.y = d.y + Math.sin(t * 3 + d.y) * 0.08;
      const near = !g.vehicle && Math.hypot(d.mesh.position.x - P.x, d.mesh.position.z - P.z) < 1.3 && Math.abs(d.mesh.position.y - P.y - 0.4) < 1.6;
      if (near) {
        if (d.cash) {
          g.life.money += d.cash;
          g.hud.toast(`+ $${d.cash}`);
        } else {
          for (const k of BOXED) if (this.owned[k]) this.ammo[k] += Math.round(WEAPONS[k].rounds / 3);
          g.hud.toast('Ammunition.');
        }
        g.audio.chime();
      }
      if (near || d.life <= 0) { d.life = 0; d.mesh.visible = false; }
    }
  }

  // ---------------------------------------------------------------- when it is you
  /** You are hit. (fromX, fromZ) is where it came from. */
  hurtPlayer(damage, fromX, fromZ) {
    const g = this.g, L = g.life;
    if (this.dead || L.busy || g.state !== 'play' || g.godmode) return;
    const soak = Math.min(L.armor, damage * 0.8);
    L.armor -= soak;
    L.health = Math.max(0, L.health - (damage - soak));
    g.hud.pain();
    g.rig.shake = Math.max(g.rig.shake, 0.09);
    g.audio.thud(0.7);
    if (L.health > 0) return;
    // down: the world slows, then you wake up in hospital
    this.dead = true;
    this.dying = 2.6;
    this.draw(false);
    if (this.shop) this.buyAmmo();
    if (g.vehicle) g.eject();
    const p = g.player;
    _c.set(p.pos.x - fromX, 0, p.pos.z - fromZ).normalize();
    p.fall(_m.set(_c.x * 1.5 + p.vel.x, 1.2, _c.z * 1.5 + p.vel.z), _c.multiplyScalar(2.5), _o.set(p.pos.x, p.pos.y + 1.3, p.pos.z));
  }

  /** Called every frame; counts down the moment after you fall. */
  afterlife(dt) {
    if (!this.dead || this.dying <= 0) return;
    this.dying -= dt;
    if (this.dying > 0) return;
    const g = this.g, P = g.world.places, bill = Math.min(150, g.life.money);
    g.life.scene('Meridian General', bill ? `Patched up · $${bill}` : 'Patched up, on the house', 5, () => {
      g.heat.reset();
      g.jobs.fail('You did not make it.');
      g.life.money -= bill;
      g.life.health = 100;
      g.player.revive();
      g.player.teleport(P.hospitalFront.x, P.hospitalFront.z, 0);
      g.rig.snap(g.focus());
      this.dead = false;
    });
  }
}
