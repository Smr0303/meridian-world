import { clamp } from '../core/util.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** What a day asks of you: rest, food, good spirits and a living. */
export class Life {
  constructor(game) {
    this.g = game;
    this.health = 100;
    this.armor = 0;
    this.energy = 82;
    this.food = 58;
    this.mood = 72;
    this.money = 600;
    this.busy = false;
    this.married = false; // somebody to come home to: good spirits last twice as long, and you tire more slowly
    this.did = {};
    this.warned = {};
  }

  add(key, v) {
    this[key] = clamp(this[key] + v, 0, 100);
  }

  update(dt, hoursPassed) {
    const g = this.g, p = g.player;
    this.add('energy', -3.4 * hoursPassed * (this.married ? 0.85 : 1));
    this.add('food', -4.6 * hoursPassed);
    this.add('mood', -1.2 * hoursPassed * (this.married ? 0.5 : 1));
    // rest and good places lift the spirits
    if (p.mode === 'seated') {
      this.add('mood', 0.5 * dt);
      this.add('energy', 0.12 * dt);
    }
    if (g.area === 'Central Park' || g.area === 'Harbor Beach' || g.area === 'Northern Hills') this.add('mood', 0.12 * dt);
    if (g.world.tv.on && p.mode === 'seated') this.add('mood', 0.5 * dt);
    if (g.world.tv.on && p.mode !== 'seated') g.world.tv.on = false;
    for (const [key, text] of [['energy', 'You are running on empty. Home and bed.'], ['food', 'You are hungry. Find something to eat.'], ['mood', 'A walk in the park would do you good.']]) {
      if (this[key] < 14 && !this.warned[key]) {
        this.warned[key] = true;
        g.hud.toast(text);
      } else if (this[key] > 30) this.warned[key] = false;
    }
  }

  /** Fade out, let time pass, apply the change, fade back in. */
  async scene(title, sub, hours, apply) {
    if (this.busy) return;
    this.busy = true;
    const g = this.g, p = g.player, was = p.mode;
    if (was === 'foot') p.mode = 'busy';
    p.pose = 'walk';
    await g.hud.fade(true, title, sub);
    if (hours) g.sky.setTime(g.sky.hours + hours);
    apply?.();
    await wait(hours > 2 ? 1500 : 800);
    if (p.mode === 'busy') p.mode = 'foot';
    await g.hud.fade(false);
    this.busy = false;
  }

  meal() {
    const h = this.g.sky.hours;
    return h < 10.5 ? 'Breakfast' : h < 15.5 ? 'Lunch' : h < 21.5 ? 'Dinner' : 'A late snack';
  }

  eat(where) {
    const g = this.g;
    if (where === 'cafe') {
      if (this.money < 14) return g.hud.toast(`You are $${14 - this.money} short of lunch.`);
      return this.scene(this.meal() + ' at Café Sol', 'Lunch plate and a flat white', 0.6, () => {
        this.money -= 14;
        this.add('health', 60);
        this.add('food', 62);
        this.add('energy', 12);
        this.add('mood', 9);
        this.did.cafe = true;
        g.audio.chime();
      });
    }
    return this.scene(this.meal(), 'Cooked in your own kitchen', 0.5, () => {
      this.add('health', 35);
      this.add('food', 55);
      this.add('energy', 5);
      this.add('mood', 4);
      this.did.ate = true;
    });
  }

  drink() {
    const g = this.g;
    if (this.money < 5) return g.hud.toast('Not enough for a drink.');
    this.money -= 5;
    this.add('health', 8);
    this.add('mood', 9);
    this.add('food', 6);
    g.audio.chime();
    g.hud.toast('Something cold, with the sea in front of you.');
  }

  coffee() {
    this.add('energy', 14);
    this.add('mood', 3);
    this.g.sky.setTime(this.g.sky.hours + 0.1);
    this.g.audio.chime();
    this.g.hud.toast('Coffee. Energy up.');
  }

  shower() {
    return this.scene('A long shower', null, 0.3, () => {
      this.add('mood', 11);
      this.add('energy', 4);
    });
  }

  read() {
    return this.scene('An hour with a book', null, 1, () => {
      this.add('mood', 15);
      this.add('energy', -2);
    });
  }

  watchTV(seat, yaw, exit) {
    const w = this.g.world;
    w.tv.on = !w.tv.on;
    if (w.tv.on) this.g.player.sit(seat, yaw, exit);
    else this.g.player.stand();
  }

  changeClothes() {
    this.g.player.nextOutfit();
    this.add('mood', 2);
    this.g.hud.toast('A change of clothes.');
  }

  work() {
    const g = this.g, h = g.sky.hours, P = g.world.places;
    if (h < 6.5 || h > 20) return g.hud.toast('The office is quiet at this hour. Come back in the day.');
    if (this.energy < 16) return g.hud.toast('Too tired to work well. Rest first.');
    return this.scene('Three hours of good work', '+ $180', 3, () => {
      this.money += 180;
      this.add('energy', -18);
      this.add('food', -6);
      this.add('mood', -3);
      this.did.worked = true;
      g.player.sit(P.deskSeat, P.deskYaw, P.desk);
      g.audio.chime();
    });
  }

  sleep() {
    const g = this.g, sky = g.sky, P = g.world.places;
    const toMorning = sky.hours < 7 ? 7 - sky.hours : 31 - sky.hours;
    return this.scene(`Day ${sky.day + (sky.hours < 7 ? 0 : 1)}`, 'Good morning', toMorning, () => {
      this.energy = this.health = 100;
      this.add('food', -22);
      this.add('mood', 12);
      this.did.slept = true;
      g.player.teleport(P.bedside.x, P.bedside.z, P.bedYaw, P.bedside.y);
      if (g.fleet.recall()) g.hud.toast('Your cars were brought home overnight.');
    });
  }

  lift(at, yaw, name) {
    const g = this.g;
    return this.scene(name[0].toUpperCase() + name.slice(1), null, 0, () => {
      g.player.teleport(at.x, at.z, yaw, at.y);
      g.rig.snap(g.focus());
      g.audio.chime();
    });
  }
}
