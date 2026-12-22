import { Overlay, money } from './overlay.js';
import { Arcade } from './arcade.js';
import { OUTFITS } from '../entities/character.js';
import { CARS, createCarMesh } from '../entities/car.js';
import { Boat } from '../entities/boat.js';
import './shops.css';

// what Marea sells: each is a whole look, head to foot
const WEAR = [
  { model: 'Male_Adult_01', name: 'Striped polo and shorts', price: 180, note: 'For the promenade.', shirt: 0xe9e4d8, pants: 0xcbb894, shoes: 0x8a9199 },
  { model: 'Male_Adult_18', name: 'Grey hoodie', price: 220, note: 'Hood up, nobody looks twice.', shirt: 0x8a9199, pants: 0x15171b, shoes: 0x3c4a3a },
  { model: 'Male_Adult_10', name: 'Red track jacket', price: 260, note: 'White stripes down the sleeve.', shirt: 0xb3261e, pants: 0x30343b, shoes: 0xf4f1ea },
  { model: 'Male_Adult_12', name: 'Denim jacket and jeans', price: 340, note: 'Worn in already.', shirt: 0x4a5a78, pants: 0x4a5a78, shoes: 0xf4f1ea },
  { model: 'Security_Male_01', name: 'Guard’s uniform', price: 600, note: 'Grey shirt, black tie, peaked cap.', shirt: 0x8a9199, pants: 0x15171b, shoes: 0x15171b },
  { model: 'Military_Male_01', name: 'Field fatigues', price: 1200, note: 'Surplus. Helmet included.', shirt: 0x4a5236, pants: 0x3d452d, shoes: 0xcbb894 },
  { model: 'Police_Male_03', name: 'Patrol uniform', price: 1500, note: 'It fools nobody who is looking for you.', shirt: 0x1f2c4d, pants: 0x151a26, shoes: 0x121316 },
];
const HAVE = { Business_Male_06: 'White shirt, dark trousers', Male_Adult_16: 'Blue print T-shirt', Male_Adult_20: 'Brown hoodie', Male_Adult_11: 'Dark shirt and jeans', Business_Male_01: 'Black suit, red tie' };
// what Costa Motors sells
const SALE = [
  { kind: 'car', style: 'hatch', price: 6000, note: 'Cheap, light, easy to park.' },
  { kind: 'car', style: 'sedan', price: 8000, note: 'Four doors. Nobody notices it.' },
  { kind: 'car', style: 'suv', price: 12000, note: 'Tall and heavy; shrugs off kerbs.' },
  { kind: 'car', style: 'roadster', price: 18000, note: 'Open top, quick on its feet.' },
  { kind: 'car', style: 'muscle', price: 22000, note: 'A big engine and a loose tail.' },
  { kind: 'car', style: 'coupe', price: 28000, note: 'Rear engine, 216 km/h.' },
  { kind: 'car', style: 'super', price: 65000, note: 'The fastest thing on the road.' },
  { kind: 'bike', style: 'bike', price: 9000, note: 'Quicker off the line than any of them.' },
  { kind: 'boat', style: 'boat', price: 35000, name: 'Marlin 21', note: 'Twenty-one feet, kept afloat for you.' },
];
const PAINTS = [0xb3261e, 0x1f4e8c, 0x2f6b4f, 0x15171b, 0xe9e4d8, 0xf2c230, 0x5b3a8c, 0xe2632a, 0x2a8fb8, 0x8a9199];
// tuning: each engine stage multiplies power and top speed, each set of tyres multiplies grip
const ENGINE = [{ k: 1, t: 1 }, { k: 1.12, t: 1.05, price: 900 }, { k: 1.25, t: 1.1, price: 2200 }, { k: 1.4, t: 1.18, price: 4800 }];
const TYRES = [{ g: 1 }, { g: 1.12, price: 700 }, { g: 1.25, price: 1800 }];
const NITRO = 1500, PAINT = 200, BURN = 2.6, REFILL = 9;
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

/**
 * The things you pay for in Marisol besides the casino: clothes at Marea, cars, bikes and a boat
 * at Costa Motors, tuning and nitro at Redline Works, the diner, the motel, the arcade, and
 * Villa Corallina with its bed, garage and mooring.
 */
export class Shops {
  constructor(game) {
    const g = (this.g = game), w = g.world, P = w.places, V = P.villa;
    this.arcade = new Arcade(game);
    this.o = new Overlay(game, 'side shop');
    this.o.el.innerHTML = '<div class="card"></div>';
    this.card = this.o.el.firstChild;
    this.kind = null;
    this.sel = 0;
    this.paint = 0;
    this.note = '';
    this.wear = new Set(); // models bought
    this.bought = []; // { sid, kind, style, color, ref }
    this.tunes = {}; // sid -> { engine, tyres, nitro }
    this.serial = 0;
    this.villaOpen = false;
    this.boosted = null;
    this.o.onKey = (code) => this.key(code);
    this.o.onClose = () => this.closed();
    this.card.addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]');
      if (el && !el.disabled) this.act(el.dataset.act, el.dataset.arg);
    });
    // the cars you start with keep the same name from one day to the next, so that what is done to them can be saved
    g.fleet.cars.filter((c) => c.owned).forEach((c, i) => { c.sid = 'own' + i; });
    // the showroom's two bikes and its boat
    const S = P.dealerStands;
    S.bikes.forEach((s, i) => {
      const m = createCarMesh(w.materials, 'bike', [0xb3261e, 0x1f4e8c][i]).group;
      m.position.copy(s.pos);
      m.rotation.y = s.yaw;
      w.scene.add(m);
    });
    const show = new Boat(w, S.boat.pos.x, S.boat.pos.z, S.boat.yaw);
    show.pos.y = S.boat.pos.y;
    // the nitro gauge
    this.meter = document.createElement('div');
    this.meter.className = 'nitro';
    this.meter.innerHTML = '<small>Nitro <kbd>X</kbd></small><span><i></i></span>';
    g.hud.root.appendChild(this.meter);
    this.bar = this.meter.querySelector('i');
    // Villa Corallina
    g.empire.add('villa', 'Villa Corallina', 85000, 0, V.front.clone(), 'a bed, a garage and a mooring', { home: true });
    const mine = () => g.empire.owns('villa');
    w.spots.push({ pos: V.bedside, r: 1.7, when: mine, label: 'Sleep until morning', act: () => this.sleep() });
    w.spots.push({ pos: V.wardrobe, r: 1.5, when: mine, label: 'Change clothes', act: () => g.life.changeClothes() });
    g.saves.push({ key: 'shops', get: () => this.data(), set: (d) => this.restore(d) });
  }

  open(kind, arg) {
    const g = this.g;
    if (kind === 'arcade') return this.arcade.open(arg);
    if (kind === 'tune' && !this.tunable(g.vehicle)) return;
    this.kind = kind;
    this.sel = 0;
    this.note = '';
    if (kind === 'clothes') {
      this.sel = Math.max(0, this.rail().findIndex((o) => o.model === OUTFITS[g.player.outfit].model));
      g.player.root.rotation.set(0, g.rig.yaw + Math.PI, 0); // turn to face the mirror
    }
    if (kind === 'tune') this.paint = Math.max(0, PAINTS.indexOf(g.vehicle.color));
    this.o.show();
    this.draw();
  }

  closed() {
    const p = this.g.player;
    if (this.kind === 'clothes') p.char.setOutfit(OUTFITS[p.outfit]); // anything tried on and not bought goes back on the rail
    this.kind = null;
  }

  // ---------------------------------------------------------------- clothes
  /** Everything on the rail: what you own first, then what is for sale. */
  rail() {
    return [...OUTFITS.map((o) => ({ ...o, name: o.name || HAVE[o.model] || 'Your own clothes', mine: true })), ...WEAR.filter((o) => !this.wear.has(o.model))];
  }

  stock(o) {
    OUTFITS.push({ shirt: o.shirt, pants: o.pants, shoes: o.shoes, model: o.model, name: o.name });
    this.wear.add(o.model);
  }

  dress() {
    const g = this.g, p = g.player, o = this.rail()[this.sel];
    if (o.mine) {
      p.outfit = OUTFITS.findIndex((x) => x.model === o.model);
      this.note = 'You are wearing it.';
    } else if (g.life.money < o.price) this.note = `That is ${money(o.price)}. You are ${money(o.price - g.life.money)} short.`;
    else {
      g.life.money -= o.price;
      this.stock(o);
      p.outfit = OUTFITS.length - 1;
      this.sel = p.outfit;
      g.life.add('mood', 6);
      g.audio.chime();
      this.note = 'Yours. It will be in the wardrobe at home too.';
    }
    p.char.setOutfit(OUTFITS[p.outfit]);
  }

  // ---------------------------------------------------------------- cars, bikes, a boat
  /** Where bought machines of this kind are kept: the villa once it is yours, the showroom's bays and the marina until then. */
  homes(kind) {
    const P = this.g.world.places, V = P.villa, own = this.g.empire.owns('villa');
    if (kind === 'boat') return (own ? V.moorings : P.marinaBerths.slice(3, 5)).map((m) => ({ x: m.x, z: m.z, yaw: m.yaw }));
    const bays = own ? (kind === 'bike' ? V.bikeBays : V.bays) : P.dealerBays;
    return bays.map((b) => ({ x: b.pos.x, z: b.pos.z, yaw: b.yaw }));
  }

  /** A free place for one more, or null when there is no room. */
  room(kind) {
    const share = kind === 'boat' || this.g.empire.owns('villa') ? (b) => b.kind === kind : (b) => b.kind !== 'boat';
    const taken = this.bought.filter(share).map((b) => b.ref.home);
    return this.homes(kind).find((h) => !taken.some((t) => Math.hypot(t.x - h.x, t.z - h.z) < 1)) || null;
  }

  /** Put a bought machine into the world at `home`. */
  spawn(rec, home) {
    const f = this.g.fleet;
    const ref = rec.kind === 'boat' ? f.addBoat(home.x, home.z, home.yaw, { color: rec.color, trim: 0x1f4e8c })
      : rec.kind === 'bike' ? f.addBike(home.x, home.z, home.yaw, { color: rec.color, owned: true })
        : f.add(home.x, home.z, home.yaw, { style: rec.style, color: rec.color, owned: true });
    ref.owned = true;
    ref.home = { ...home };
    ref.sid = rec.sid;
    rec.ref = ref;
    if (rec.kind !== 'boat') this.tune(ref);
    return ref;
  }

  buy() {
    const g = this.g, item = SALE[this.sel], color = PAINTS[this.paint], home = this.room(item.kind);
    const name = item.name || CARS[item.style].name;
    if (!home) return (this.note = item.kind === 'boat' ? 'There is no mooring free for another boat.' : g.empire.owns('villa') ? 'Your garage at the villa is full.' : 'The six bays outside are full. Villa Corallina has a garage of its own.');
    if (g.life.money < item.price) return (this.note = `The ${name} is ${money(item.price)}. You are ${money(item.price - g.life.money)} short.`);
    g.life.money -= item.price;
    const rec = { sid: 'buy' + this.serial++, kind: item.kind, style: item.style, color };
    this.bought.push(rec);
    this.spawn(rec, home);
    g.audio.chime(true);
    this.note = `The ${name} is yours. ${item.kind === 'boat' ? (g.empire.owns('villa') ? 'It is on the mooring at your jetty.' : 'It is afloat at the marina.') : g.empire.owns('villa') ? 'It has been taken round to the villa.' : 'It is in a bay behind the showroom.'}`;
  }

  /** The villa has just become yours: what you bought earlier moves to its garage and jetty. */
  rehome() {
    const done = [];
    for (const rec of this.bought) {
      const taken = done.filter((d) => (d.kind === 'boat') === (rec.kind === 'boat') && (rec.kind === 'boat' || d.kind === rec.kind)).map((d) => d.ref.home);
      const home = this.homes(rec.kind).find((h) => !taken.some((t) => Math.hypot(t.x - h.x, t.z - h.z) < 1));
      done.push(rec);
      if (!home) continue;
      const here = Math.hypot(rec.ref.pos.x - rec.ref.home.x, rec.ref.pos.z - rec.ref.home.z) < 12;
      rec.ref.home = { ...home };
      if (here && this.g.vehicle !== rec.ref) rec.ref.reset();
    }
  }

  // ---------------------------------------------------------------- tuning
  tunable(v) {
    return !!v && this.g.fleet.cars.includes(v) && v === this.g.car;
  }

  tuneLabel() {
    const v = this.g.vehicle;
    return this.tunable(v) ? `Tune the ${v.name}` : 'Redline Works';
  }

  /** Work out a car's figures from what has been fitted. The car keeps its own copy, so nothing else changes. */
  tune(car) {
    car.base ||= { ...car.P };
    car.tune ||= (car.sid && this.tunes[car.sid]) || { engine: 0, tyres: 0, nitro: false };
    if (car.sid) this.tunes[car.sid] = car.tune;
    const e = ENGINE[car.tune.engine], t = TYRES[car.tune.tyres];
    car.tuned = { ...car.base, power: car.base.power * e.k, top: car.base.top * e.t, grip: car.base.grip * t.g };
    car.boost = { ...car.tuned, power: car.tuned.power * 2.2, top: car.tuned.top * 1.3 };
    car.P = car.tuned;
    car.nos ??= 1;
  }

  /** A car has been replaced by a fresh one (new paint): what was fitted to the old one goes with it. */
  swap(old, car) {
    for (const k of ['sid', 'base', 'tune', 'nos']) if (old[k] !== undefined) car[k] = old[k];
    if (car.tune) this.tune(car);
    const rec = this.bought.find((b) => b.ref === old);
    if (rec) { rec.ref = car; rec.color = car.color; }
  }

  parts() {
    const car = this.g.vehicle, T = car.tune || { engine: 0, tyres: 0, nitro: false };
    const e = ENGINE[T.engine + 1], t = TYRES[T.tyres + 1];
    return [
      { id: 'engine', name: e ? `Engine, stage ${T.engine + 1}` : 'Engine', price: e && e.price, note: e ? `Power up ${Math.round((e.k / ENGINE[T.engine].k - 1) * 100)}%, top speed up ${Math.round((e.t / ENGINE[T.engine].t - 1) * 100)}%.` : 'Stage 3 is fitted. There is nothing more to find.' },
      { id: 'tyres', name: t ? (T.tyres ? 'Track tyres' : 'Sport tyres') : 'Tyres', price: t && t.price, note: t ? `Grip up ${Math.round((t.g / TYRES[T.tyres].g - 1) * 100)}%: later braking, faster corners.` : 'Track tyres are fitted.' },
      { id: 'nitro', name: 'Nitro', price: T.nitro ? null : NITRO, note: T.nitro ? 'Fitted. Hold X for a burst; it refills by itself.' : 'Hold X for two and a half seconds of everything.' },
      { id: 'paint', name: 'New paint', price: PAINT, note: 'Pick a colour below.' },
    ];
  }

  fit() {
    const g = this.g, car = g.vehicle, part = this.parts()[this.sel];
    if (!part.price) return (this.note = 'Nothing more to fit there.');
    if (g.life.money < part.price) return (this.note = `That is ${money(part.price)}. You are ${money(part.price - g.life.money)} short.`);
    if (part.id === 'paint') {
      if (PAINTS[this.paint] === car.color) return (this.note = 'It is that colour already.');
      g.life.money -= part.price;
      this.repaint(PAINTS[this.paint]);
      this.note = 'Fresh paint.';
    } else {
      g.life.money -= part.price;
      this.tune(car);
      if (part.id === 'nitro') car.tune.nitro = true;
      else car.tune[part.id]++;
      this.tune(car);
      this.note = part.id === 'nitro' ? 'Fitted. Hold X once you are rolling.' : 'Fitted.';
    }
    g.audio.chime();
  }

  repaint(color) {
    const g = this.g, old = g.vehicle, f = g.fleet;
    const car = old.style === 'bike' ? f.addBike(old.pos.x, old.pos.z, old.yaw, { color, owned: old.owned }) : f.add(old.pos.x, old.pos.z, old.yaw, { style: old.style, color, owned: old.owned, perf: old.base || old.P });
    car.home = old.home;
    car.hp = old.hp;
    this.swap(old, car);
    g.eject();
    g.drive(car);
    f.remove(old);
  }

  // ---------------------------------------------------------------- the side panel
  key(code) {
    const n = this.kind === 'clothes' ? this.rail().length : this.kind === 'dealer' ? SALE.length : this.parts().length;
    if (code === 'ArrowDown' || code === 'KeyS') this.pick((this.sel + 1) % n);
    else if (code === 'ArrowUp' || code === 'KeyW') this.pick((this.sel + n - 1) % n);
    else if (code === 'ArrowRight' || code === 'KeyD') this.act('paint', String((this.paint + 1) % PAINTS.length));
    else if (code === 'ArrowLeft' || code === 'KeyA') this.act('paint', String((this.paint + PAINTS.length - 1) % PAINTS.length));
    else if (code === 'Enter' || code === 'Space' || code === 'KeyE') this.act('take');
  }

  pick(i) {
    this.sel = i;
    this.note = '';
    if (this.kind === 'clothes') this.g.player.char.setOutfit({ model: this.rail()[i].model }); // hold it up against yourself
    this.draw();
  }

  act(what, arg) {
    if (what === 'leave') return this.o.hide();
    if (what === 'pick') return this.pick(Number(arg));
    if (what === 'paint') this.paint = Number(arg);
    else if (what === 'take') (this.kind === 'clothes' ? this.dress() : this.kind === 'dealer' ? this.buy() : this.fit());
    this.draw();
  }

  draw() {
    if (!this.kind) return;
    const g = this.g, k = this.kind;
    const row = (i, name, tag, mine, note) => `<li class="${i === this.sel ? 'sel' : ''}" data-act="pick" data-arg="${i}"><b>${name}</b><em class="${mine ? 'mine' : ''}">${tag}</em>${i === this.sel && note ? `<small>${note}</small>` : ''}</li>`;
    const swatches = `<div class="swatches">${PAINTS.map((c, i) => `<i class="${i === this.paint ? 'sel' : ''}" style="background:${hex(c)}" data-act="paint" data-arg="${i}"></i>`).join('')}</div>`;
    let head, rows, extra = '', go, keys = '↑ ↓ choose · Enter takes it';
    if (k === 'clothes') {
      head = ['Marea menswear', 'On the rail', 'Each of these is a whole outfit. Choose one to hold it up against yourself.'];
      rows = this.rail().map((o, i) => row(i, o.name, o.mine ? 'Yours' : money(o.price), o.mine, o.note));
      go = this.rail()[this.sel].mine ? 'Wear it' : 'Buy it';
    } else if (k === 'dealer') {
      const used = this.bought.filter((b) => b.kind !== 'boat').length;
      head = ['Costa Motors', 'For sale', `Bought machines are kept ${g.empire.owns('villa') ? 'in the garage at Villa Corallina' : 'in the bays behind the showroom; boats at the marina'}. You have ${used} on the road and ${this.bought.length - used} afloat.`];
      rows = SALE.map((s, i) => row(i, s.name || CARS[s.style].name, money(s.price), false, s.note));
      extra = swatches;
      go = 'Buy it';
      keys = '↑ ↓ choose · ← → colour · Enter buys';
    } else {
      const car = g.vehicle;
      head = ['Redline Works', car.name, `${Math.round(car.P.top * 3.6 * 0.92)} km/h flat out as she stands.`];
      rows = this.parts().map((p, i) => row(i, p.name, p.price ? money(p.price) : 'Fitted', !p.price, p.note));
      extra = swatches;
      go = this.parts()[this.sel].id === 'paint' ? 'Paint it' : 'Fit it';
      keys = '↑ ↓ choose · ← → colour · Enter fits';
    }
    this.card.innerHTML = `
      <div class="head"><div><div class="eyebrow">${head[0]}</div><h3>${head[1]}</h3></div><div class="wallet"><small>Wallet</small><span>${money(g.life.money)}</span></div></div>
      <p class="lede">${head[2]}</p>
      <ul class="stock">${rows.join('')}</ul>
      ${extra}
      <p class="note">${this.note}</p>
      <div class="row"><button class="go" data-act="take">${go}<kbd>Enter</kbd></button><button data-act="leave">Leave<kbd>Esc</kbd></button></div>
      <div class="foot"><span>${keys}</span></div>`;
    this.card.querySelector('.stock .sel')?.scrollIntoView({ block: 'nearest' });
  }

  // ---------------------------------------------------------------- eating, sleeping, kicking a ball
  dinerLabel() {
    return `${this.g.life.meal()} at the counter · $12`;
  }

  dinerEat() {
    const g = this.g, L = g.life;
    if (L.money < 12) return g.hud.toast(`You are $${12 - L.money} short of a plate.`);
    return L.scene(L.meal() + ' at the Moonrise', 'Eggs, hash and coffee at the counter', 0.6, () => {
      L.money -= 12;
      L.add('health', 60);
      L.add('food', 65);
      L.add('energy', 12);
      L.add('mood', 9);
      g.audio.chime();
    });
  }

  /** A night somewhere that is not home. `at` is where you wake, with `yaw`; `apply` charges for it. */
  night(title, sub, at, yaw, apply) {
    const g = this.g, L = g.life, sky = g.sky;
    return L.scene(title, sub, sky.hours < 7 ? 7 - sky.hours : 31 - sky.hours, () => {
      L.energy = L.health = 100;
      L.add('food', -22);
      L.add('mood', 12);
      L.did.slept = true;
      apply?.();
      if (at) { g.player.teleport(at.x, at.z, yaw, at.y); g.rig.snap(g.focus()); }
    });
  }

  motelRoom() {
    const g = this.g, L = g.life;
    if (L.money < 60) return g.hud.toast(`A room is $60. You are $${60 - L.money} short.`);
    return this.night('A night at the Pelican', 'Room 7 · the ice machine hums outside', null, 0, () => { L.money -= 60; g.audio.chime(); });
  }

  sleep() {
    const g = this.g, V = g.world.places.villa, sky = g.sky;
    return this.night(`Day ${sky.day + (sky.hours < 7 ? 0 : 1)}`, 'Good morning from Marisol', V.bedside, V.bedYaw);
  }

  kickabout() {
    const g = this.g, L = g.life;
    if (L.energy < 10) return g.hud.toast('Too tired to run after a ball.');
    return L.scene('A kick-about at the Estadio', 'Nine out of ten on target', 0.5, () => {
      L.add('mood', 12);
      L.add('energy', -6);
      L.add('health', 5);
    });
  }

  // ---------------------------------------------------------------- what is kept from one day to the next
  data() {
    return {
      wear: [...this.wear], worn: OUTFITS[this.g.player.outfit].model, serial: this.serial,
      bought: this.bought.map(({ sid, kind, style, color }) => ({ sid, kind, style, color })),
      tunes: this.tunes, best: this.arcade.best,
    };
  }

  restore(d) {
    const g = this.g, p = g.player;
    for (const m of d.wear || []) { const o = WEAR.find((x) => x.model === m); if (o && !this.wear.has(m)) this.stock(o); }
    const worn = OUTFITS.findIndex((o) => o.model === d.worn);
    if (worn >= 0) { p.outfit = worn; p.char.setOutfit(OUTFITS[worn]); }
    this.serial = d.serial || 0;
    this.tunes = d.tunes || {};
    this.arcade.best = d.best || 0;
    this.villaOpen = g.empire.owns('villa');
    for (const rec of d.bought || []) {
      if (this.bought.some((b) => b.sid === rec.sid)) continue;
      const home = this.room(rec.kind);
      if (!home) continue;
      this.bought.push(rec);
      this.spawn(rec, home);
    }
    for (const c of g.fleet.cars) if (c.sid && this.tunes[c.sid] && !c.tune) this.tune(c);
  }

  // ---------------------------------------------------------------- every frame
  update(dt, t, input) {
    const g = this.g, V = g.world.places.villa, own = g.empire.owns('villa');
    this.o.watch(input);
    this.arcade.o.watch(input);
    // the villa's door: shut to strangers, open to its owner
    if (own !== this.villaOpen) {
      this.villaOpen = own;
      if (own) this.rehome();
    }
    V.shut.off = own;
    V.door.rotation.y += ((own ? V.yaw - 1.7 : V.yaw) - V.door.rotation.y) * (1 - Math.exp(-4 * dt));
    // nitro: a burst while X is held, then a slow refill
    const v = g.vehicle, car = v && v === g.car && v.tune && v.tune.nitro ? v : null;
    if (this.boosted && this.boosted !== car) { this.boosted.P = this.boosted.tuned; this.boosted.firing = false; }
    this.boosted = car;
    this.meter.classList.toggle('on', !!car && g.state === 'play');
    if (!car) return;
    const fire = !!input && input.down('KeyX') && car.nos > (car.firing ? 0 : 0.2) && Math.abs(car.speed) > 2;
    car.firing = fire;
    car.nos = fire ? Math.max(0, car.nos - dt / BURN) : Math.min(1, car.nos + dt / REFILL);
    car.P = fire ? car.boost : car.tuned;
    this.bar.style.width = Math.round(car.nos * 100) + '%';
    this.meter.classList.toggle('firing', fire);
    if (!fire) return;
    const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw), back = Math.abs(car.S.rear) + 0.15;
    for (const s of car.S.bike ? [0] : [-0.42, 0.42]) {
      flame(g.world.fx, car.pos.x - fx * back + fz * s, car.pos.y + 0.36, car.pos.z - fz * back - fx * s, car.vx - fx * 7, car.vz - fz * 7);
    }
    g.rig.shake = Math.max(g.rig.shake, 0.025);
  }
}

/** A lick of blue flame from an exhaust. */
function flame(fx, x, y, z, vx, vz) {
  fx.emit({ x, y, z, vx, vy: 0.4, vz, life: 0.16, size: 0.46, grow: 0.9, r: 1.1, g: 2.0, b: 3.6, add: true, drag: 2 });
  if (Math.random() < 0.5) fx.emit({ x, y, z, vx: vx * 0.6, vy: 0.6, vz: vz * 0.6, life: 0.22, size: 0.3, grow: 0.5, r: 3.4, g: 1.9, b: 0.5, add: true, drag: 2 });
}
