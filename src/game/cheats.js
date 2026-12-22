import './cheats.css';
import { WEAPONS, ORDER } from './combat.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

// The box must see every key before anything else does: the phone, the map and the panels also
// listen on the window, and they are made before this module's class. Listening here, when the
// module is first loaded, puts this listener ahead of all of theirs.
let box = null;
addEventListener('keydown', (e) => box?.key(e), true);

/**
 * Cheat codes. K (or the key left of 1) opens a box; type a code and press Enter, or click one
 * in the list. Codes marked as switches stay on until typed again. None of them are saved.
 */
const CODES = [
  { code: 'FULL', what: 'Full health, armour, food, energy and mood', run: (c) => c.full() },
  { code: 'AMMO', what: 'Fill every gun you own', run: (c) => c.ammo() },
  { code: 'ARSENAL', what: 'Every weapon, fully loaded', run: (c) => c.arsenal() },
  { code: 'ENDLESS', what: 'Never run out of ammunition', toggle: 'endless' },
  { code: 'GODMODE', what: 'Nothing can hurt you', toggle: 'god' },
  { code: 'MONEY', what: 'Add $100,000 to your wallet', run: (c) => c.cash() },
  { code: 'CLEAN', what: 'The police lose interest in you', run: (c) => c.clean() },
  { code: 'NOPOLICE', what: 'The police never come', toggle: 'nopolice' },
  { code: 'WANTED', what: 'One more heat star', run: (c) => c.wanted() },
  { code: 'FIX', what: 'Repair whatever you are driving', run: (c) => c.fix() },
  { code: 'TURBO', what: 'Make the car you are in much faster', run: (c) => c.turbo() },
  { code: 'RIDE', what: 'A fast car, and you in it', run: (c) => c.spawn('car') },
  { code: 'BIKE', what: 'A motorbike, and you on it', run: (c) => c.spawn('bike') },
  { code: 'CHOPPER', what: 'A helicopter, and you in it', run: (c) => c.spawn('heli') },
  { code: 'BOAT', what: 'A speedboat at the nearest open water', run: (c) => c.boat() },
  { code: 'GO', what: 'Jump to your map destination, or the current objective', run: (c) => c.go() },
  { code: 'HOME', what: 'Jump to your front door', run: (c) => c.home() },
  { code: 'PASS', what: 'Skip the step of the mission you are on', run: (c) => c.pass() },
  { code: 'WIN', what: 'Complete the mission you are on, with its pay', run: (c) => c.win() },
  { code: 'DAY', what: 'Midday', run: (c) => c.time(12, 'Midday.') },
  { code: 'NIGHT', what: 'Ten at night', run: (c) => c.time(22, 'Night.') },
  { code: 'SUN', what: 'Clear skies', run: (c) => c.sky('clear', 'Clear skies.') },
  { code: 'RAIN', what: 'Rain', run: (c) => c.sky('rain', 'Rain.') },
  { code: 'STORM', what: 'A thunderstorm', run: (c) => c.sky('storm', 'A storm is coming in.') },
];

export class Cheats {
  constructor(game) {
    const g = (this.g = game);
    this.on = { endless: false, god: !!g.godmode, nopolice: false };
    this.open = false;
    this.sel = 0;
    this.shown = CODES;
    // the police stay away while NOPOLICE is on: every way the heat rises goes through raise()
    const raise = g.heat.raise.bind(g.heat);
    g.heat.raise = (points) => (this.on.nopolice ? undefined : raise(points));

    const el = (this.el = document.createElement('div'));
    el.className = 'cheats';
    el.innerHTML = `
      <h4>Cheats</h4>
      <p>Type a code and press Enter, or click one. Escape closes.</p>
      <input type="text" spellcheck="false" autocomplete="off" placeholder="Type a code" aria-label="Cheat code">
      <ul></ul>
      <footer><kbd>↑</kbd> <kbd>↓</kbd> choose · <kbd>Enter</kbd> use · <kbd>Esc</kbd> close</footer>`;
    g.hud.root.appendChild(el);
    this.box = el.querySelector('input');
    this.ul = el.querySelector('ul');
    this.draw();

    this.box.addEventListener('input', () => { this.sel = 0; this.draw(); });
    this.ul.addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (li) this.use(CODES.find((c) => c.code === li.dataset.code));
    });
    box = this;
  }

  /** Every key, before the game, the phone or the map sees it. */
  key(e) {
    if (!this.open) {
      if (e.repeat || e.metaKey || e.ctrlKey || (e.code !== 'KeyK' && e.code !== 'Backquote') || !this.free(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      return this.show();
    }
    if (e.metaKey || e.ctrlKey) return;
    // nothing else hears it; letters still reach the text field, because that is the browser's own doing
    e.stopImmediatePropagation();
    if (e.code === 'Escape') { e.preventDefault(); this.close(); }
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); this.pick(); }
    else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      e.preventDefault();
      this.sel = (this.sel + (e.code === 'ArrowDown' ? 1 : -1) + this.shown.length) % Math.max(1, this.shown.length);
      this.draw();
    } else if (document.activeElement !== this.box) this.box.focus();
  }

  /** Nothing else has the keyboard, and you are in the game. */
  free(e) {
    const g = this.g, t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return false;
    if (g.state !== 'play' || g.life.busy || g.hud.sheetOpen) return false;
    if (g.phone?.open || document.querySelector('.panel.on')) return false;
    return true;
  }

  show() {
    const g = this.g;
    this.open = true;
    g.input.keys.clear();
    g.input.release();
    this.box.value = '';
    this.sel = 0;
    this.draw();
    this.el.classList.add('on');
    this.box.focus();
  }

  close() {
    this.open = false;
    this.el.classList.remove('on');
    this.box.blur();
  }

  draw() {
    const q = this.box.value.trim().toUpperCase().replace(/\s+/g, '');
    this.shown = q ? CODES.filter((c) => c.code.includes(q) || c.what.toUpperCase().includes(q)) : CODES;
    // an exact code goes to the top, so typing it and pressing Enter always does what it says
    const exact = this.shown.find((c) => c.code === q);
    if (exact) this.shown = [exact, ...this.shown.filter((c) => c !== exact)];
    if (this.sel >= this.shown.length) this.sel = 0;
    this.ul.innerHTML = this.shown.map((c, i) => `<li data-code="${c.code}" class="${i === this.sel ? 'sel' : ''}"><b>${c.code}</b><span>${c.what}</span><em>${c.toggle ? (this.on[c.toggle] ? 'On' : 'Off') : ''}</em></li>`).join('') || '<li class="none"><span>No code like that.</span></li>';
    this.ul.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }

  pick() {
    const c = this.shown[this.sel];
    if (c) this.use(c);
  }

  use(c) {
    if (!c) return;
    const g = this.g;
    let text;
    if (c.toggle) {
      const v = (this.on[c.toggle] = !this.on[c.toggle]);
      if (c.toggle === 'god') g.godmode = v;
      if (c.toggle === 'nopolice' && v && g.heat.level) g.heat.standDown('The police have gone home.');
      if (c.toggle === 'endless' && v) this.ammo(true);
      text = `${c.code} ${v ? 'on' : 'off'}: ${c.what.charAt(0).toLowerCase() + c.what.slice(1)}${v ? '.' : ' no longer.'}`;
      if (c.toggle === 'endless' && !v) text = 'ENDLESS off: ammunition counts again.';
      if (c.toggle === 'god' && !v) text = 'GODMODE off: you can be hurt again.';
      if (c.toggle === 'nopolice' && !v) text = 'NOPOLICE off: the police will come again.';
    } else text = c.run(this);
    this.close();
    if (text) g.hud.toast(text);
    g.audio.chime();
  }

  // ---------------------------------------------------------------- what the codes do
  full() {
    const L = this.g.life;
    L.health = L.armor = L.energy = L.food = L.mood = 100;
    return 'Health, armour, food, energy and mood are full.';
  }

  ammo(quiet = false) {
    const C = this.g.combat;
    for (const k of ORDER) {
      const W = WEAPONS[k];
      if (!C.owned[k] || !W.mag) continue;
      C.mags[k] = W.mag;
      C.ammo[k] = Math.max(C.ammo[k] || 0, (W.rounds || W.mag) * 6);
    }
    C.reloading = 0;
    return quiet ? '' : 'Every gun you own is full.';
  }

  arsenal() {
    const C = this.g.combat;
    for (const k of Object.keys(WEAPONS)) C.owned[k] = true;
    this.ammo(true);
    return 'Every weapon is yours: 2–9 to draw, 1 for fists, bat and knife.';
  }

  cash() {
    this.g.life.money += 100000;
    return `+ ${money(100000)}`;
  }

  clean() {
    const h = this.g.heat;
    if (!h.level) return 'Nobody is looking for you.';
    h.standDown('The police have lost interest in you.');
    return '';
  }

  wanted() {
    const h = this.g.heat;
    if (this.on.nopolice) return 'NOPOLICE is on. Type it again to let them come.';
    h.alarm(Math.min(6, h.level + 1));
    return '';
  }

  fix() {
    const v = this.g.vehicle;
    if (!v) return 'Get into something first.';
    if (v.mend) v.mend();
    else if (v.full) v.hp = v.full;
    if (v.burn > 0) v.burn = 0;
    return 'Good as new.';
  }

  turbo() {
    const v = this.g.vehicle;
    if (!v || !v.P) return 'Get into a car or onto a bike first.';
    if (v.turbo) return 'This one is already as fast as it gets.';
    v.P = { ...v.P, power: v.P.power * 1.7, top: v.P.top * 1.45, grip: v.P.grip * 1.15 };
    v.turbo = true;
    return `The ${v.name} is much faster now.`;
  }

  /** A clear patch of ground about `d` metres in front of you, or beside you. */
  room(d, r) {
    const g = this.g, p = g.player.pos, ph = g.world.physics, yaw = g.rig.yaw;
    for (const turn of [0, 0.6, -0.6, 1.3, -1.3, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      for (const k of [1, 1.6, 0.6]) {
        const a = yaw + turn, x = p.x + Math.sin(a) * d * k, z = p.z + Math.cos(a) * d * k;
        if (ph.h(x, z) < -0.6) continue; // the sea
        const y = ph.groundAt(x, z, p.y + 1, 0.6);
        if (Math.abs(y - p.y) > 1.5) continue;
        if (ph.query(x - r, z - r, x + r, z + r).some((b) => !b.off && b.y1 > y + 0.3 && b.y0 < y + 4)) continue;
        return { x, z, yaw };
      }
    }
    return null;
  }

  spawn(kind) {
    const g = this.g;
    if (g.vehicle) g.eject();
    if (g.player.mode !== 'foot' || g.player.swimming) return kind === 'heli' ? 'Stand on dry ground first.' : 'Stand on dry ground first, or try BOAT.';
    const at = this.room(kind === 'heli' ? 11 : 4.5, kind === 'heli' ? 5.5 : 2.2);
    if (!at) return 'No room here. Step out into the open and try again.';
    if (kind === 'heli') {
      const h = g.fleet.addHeli(at.x, at.z, at.yaw, { pad: false });
      g.enter(h, h.seat, h.pose);
      return 'Space to climb, Shift to come down, W to fly forward.';
    }
    const car = kind === 'bike' ? g.fleet.addBike(at.x, at.z, at.yaw, { color: 0xf2c230 }) : g.fleet.add(at.x, at.z, at.yaw, { style: 'super', color: 0xf2c230 });
    g.drive(car);
    return kind === 'bike' ? 'On the bike. W to ride.' : 'In the Vento S. W to drive.';
  }

  boat() {
    const g = this.g, p = g.player.pos, ph = g.world.physics;
    const deep = (x, z) => [[0, 0], [3, 0], [-3, 0], [0, 4], [0, -4]].every(([dx, dz]) => ph.h(x + dx, z + dz) < -3.6);
    for (let R = 0; R < 700; R += 12) {
      const n = Math.max(1, Math.round(R / 6));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, x = p.x + Math.cos(a) * R, z = p.z + Math.sin(a) * R;
        if (!deep(x, z)) continue;
        if (g.vehicle) g.eject();
        const b = g.fleet.addBoat(x, z, Math.atan2(x - p.x, z - p.z));
        g.enter(b, b.seat, b.pose);
        return R > 20 ? `In a speedboat ${Math.round(R)} m from where you were. W for throttle.` : 'In a speedboat. W for throttle.';
      }
    }
    return 'There is no open water near enough.';
  }

  jump(x, z, name) {
    const g = this.g;
    if (g.vehicle) g.eject();
    g.player.teleport(x, z, g.player.yaw);
    g.rig.snap(g.focus());
    return `You are at ${name}.`;
  }

  go() {
    const g = this.g, d = g.atlas?.dest;
    if (d) return this.jump(d.x, d.z, d.name);
    const t = g.jobs?.target || g.guide?.target;
    if (t) return this.jump(t.x, t.z, 'the objective');
    return 'Nowhere to go: pick a destination on the map (M) first.';
  }

  home() {
    const P = this.g.world.places;
    return this.jump(P.homeFront.x, P.homeFront.z, 'your front door');
  }

  pass() {
    const J = this.g.jobs;
    if (!J?.active) return 'No mission is running. PASS works on story chapters, jobs and heists.';
    const name = J.active.name;
    J.next();
    return J.active ? `${name}: skipped to the next step.` : '';
  }

  win() {
    const J = this.g.jobs;
    if (!J?.active) return 'No mission is running. WIN works on story chapters, jobs and heists.';
    J.finish();
    return '';
  }

  time(h, text) {
    this.g.sky.setTime(h);
    return text;
  }

  sky(kind, text) {
    if (!this.g.weather?.set) return 'There is no weather in this version.';
    this.g.weather.set(kind, 6);
    return text;
  }

  update() {
    if (!this.on.endless) return;
    const C = this.g.combat;
    for (const k of ORDER) if (C.owned[k] && WEAPONS[k].mag) C.mags[k] = WEAPONS[k].mag;
    C.reloading = 0;
  }
}
