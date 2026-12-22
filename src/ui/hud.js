import { fmtTime } from '../core/util.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const KEYS = {
  foot: [['K', 'Cheats'], ['W A S D', 'Walk'], ['Shift', 'Run'], ['Space', 'Jump'], ['E', 'Use, or take a car'], ['2 – 9', 'Draw a gun'], ['F', 'Hit'], ['1', 'Fists, bat, knife'], ['M', 'Map'], ['H', 'Help']],
  armed: [['Click', 'Fire, or F'], ['Right click', 'Steady aim, scope'], ['R', 'Reload'], ['2 – 9', 'Other guns, Tab next'], ['1', 'Put it away'], ['W A S D', 'Move']],
  seated: [['W', 'Stand up'], ['M', 'Map'], ['H', 'Help']],
  car: [['W S', 'Drive'], ['A D', 'Steer'], ['Space', 'Handbrake: slide the tail'], ['E', 'Get out']],
  bike: [['W S', 'Ride'], ['A D', 'Lean and steer'], ['Space', 'Rear brake: slide the tail'], ['E', 'Get off']],
  boat: [['W S', 'Throttle, astern'], ['A D', 'Helm'], ['E', 'Step off when slow']],
  heli: [['W S', 'Forward, back'], ['A D', 'Turn'], ['Space', 'Climb'], ['Shift', 'Descend'], ['← →', 'Slide sideways'], ['E', 'Get out when landed']],
  plane: [['W S', 'Throttle'], ['A D', 'Bank'], ['↓', 'Climb'], ['↑', 'Dive'], ['Space', 'Wheel brake'], ['E', 'Get out when stopped']],
  train: [['Mouse', 'Look around'], ['V', 'Outside view'], ['E', 'Step off at a station']],
};

/** Everything drawn over the world: clock, needs, today’s step, prompts, gauges, help and map. */
export class Hud {
  constructor(root, fadeEl) {
    this.root = root;
    this.fadeEl = fadeEl;
    root.innerHTML = `
      <div class="hud-tl">
        <svg class="dial" viewBox="0 0 108 62" aria-hidden="true">
          <path class="arc" d="M8 42 A46 36 0 0 1 100 42" />
          <line class="horizon" x1="2" y1="42" x2="106" y2="42" />
          <circle class="orb" r="4.5" cx="54" cy="6" />
        </svg>
        <div>
          <div class="clock">07:00</div>
          <div class="place"><b class="day">Day 1</b> · <span class="area">Westwood</span></div>
        </div>
      </div>
      <div class="hud-tr">
        <div class="need" data-k="armor">Armour<span class="track"><i></i></span></div>
        <div class="need" data-k="health">Health<span class="track"><i></i></span></div>
        <div class="need" data-k="energy">Energy<span class="track"><i></i></span></div>
        <div class="need" data-k="food">Food<span class="track"><i></i></span></div>
        <div class="need" data-k="mood">Mood<span class="track"><i></i></span></div>
        <div class="purse"><small>Wallet</small><span>$240</span></div>
      </div>
      <div class="today"><div class="eyebrow">Today</div><p></p><div class="dist"></div></div>
      <div class="heat"><span>Heat</span><div class="pips"><i></i><i></i><i></i><i></i><i></i><i></i></div><em></em></div>
      <div class="cross"><i></i><i></i><i></i><i></i><b></b></div>
      <div class="pain"></div>
      <div class="drift"><small>Drift</small><span>0</span></div>
      <div class="job"><small></small><span class="track"><i></i></span></div>
      <div class="arm"><small></small><span></span></div>
      <div class="banner"><h3></h3><p></p></div>
      <div class="toast"></div>
      <div class="prompt"><kbd>E</kbd><span></span></div>
      <div class="hud-bl"><div class="mini"><canvas width="336" height="336"></canvas></div><ul class="keys"></ul></div>
      <div class="hud-br"><div class="speed"><span>0</span><small>km/h</small></div><div class="gauges"></div></div>
      <div class="sheet help-sheet"><div class="close"><kbd>H</kbd> Close</div><div class="help">
        <h4>How to live here</h4>
        <p>Meridian runs on its own clock: a full day passes in twenty-four minutes. Follow <em>Today</em> for a guided first day, or ignore it and go where you like.</p>
        <div class="help-grid">
          <div><h5>On foot</h5><ul><li><kbd>W A S D</kbd> Walk</li><li><kbd>Shift</kbd> Run</li><li><kbd>Space</kbd> Jump</li><li><kbd>E</kbd> Use what is in front of you</li><li><kbd>F</kbd> or <kbd>Click</kbd> Punch</li><li><kbd>V</kbd> First-person view</li></ul></div>
          <div><h5>Cars</h5><ul><li><kbd>E</kbd> Get in. On the road, the driver comes out first</li><li><kbd>W S</kbd> Accelerate, brake, reverse</li><li><kbd>A D</kbd> Steer</li><li><kbd>Space</kbd> Handbrake: slide the tail</li><li>Your own cars wait in the garage at home</li><li>Motorbikes ride the same way; speedboats lie at the pier</li><li><kbd>T</kbd> in a yellow cab: take fares</li><li><kbd>R</kbd> at Fresh Coat: respray, lose the police</li><li><kbd>X</kbd> Nitro, once Redline Works in Marisol has fitted it</li></ul></div>
          <div><h5>Guns</h5><ul><li><kbd>2</kbd> Pistol <kbd>3</kbd> SMG <kbd>4</kbd> Shotgun</li><li><kbd>5</kbd> Rifle <kbd>6</kbd> Launcher <kbd>1</kbd> Fists</li><li><kbd>Click</kbd> or <kbd>F</kbd> Fire <kbd>R</kbd> Reload</li><li>Hold right click to steady your aim</li><li><kbd>7</kbd> Sniper <kbd>8</kbd> Minigun <kbd>9</kbd> Grenades</li><li>Pistol and SMG work from cars and bikes; rifle from boats; rifle and rockets from the helicopter</li><li>Halyard Arms sells guns, rounds, rockets, grenades, armour</li></ul></div>
          <div><h5>Trouble</h5><ul><li>Six steps of heat: officers, cars, a helicopter, tactical teams, all of them, the army with a tank</li><li>Stay out of sight to lose them</li><li>Yellow lights on the map are paid jobs</li><li>The bank and Velvet are both open</li><li>Green markers are businesses for sale</li><li>Gold packages are hidden all over</li><li><kbd>T</kbd> in a patrol car, ambulance or fire truck: paid work</li><li>Pink lights are street races</li><li>Take a gang's corner at its marker</li></ul></div>
          <div><h5>People</h5><ul><li>Family live at the house: dinner from five</li><li>Friends at the gym, the pumps, the market</li><li><kbd>E</kbd> Ask them along: they fight beside you</li><li><kbd>B</kbd> Send everyone home</li><li>Throw a party at the pool house</li></ul></div>
          <div><h5>Aircraft</h5><ul><li>Your plane waits at the airport stand</li><li><kbd>W S</kbd> Throttle up, down</li><li><kbd>A D</kbd> Bank left, right</li><li><kbd>↓</kbd> Pull up <kbd>↑</kbd> Push down</li><li>Lift off above 100 km/h</li><li>Helicopters at home and the airport: <kbd>Space</kbd> up, <kbd>Shift</kbd> down</li></ul></div>
          <div><h5>Anywhere</h5><ul><li><kbd>Mouse</kbd> Look, scroll to zoom</li><li><kbd>M</kbd> Map: what everything is, and the way there</li><li><kbd>G</kbd> Today on or off</li><li><kbd>[</kbd> <kbd>]</kbd> Turn the clock an hour</li><li><kbd>P</kbd> Hide the display</li><li><kbd>0</kbd> Sound on or off</li><li><kbd>J</kbd> Mission log: every step, and what is near</li><li><kbd>K</kbd> Cheats: health, ammunition, money, cars, skip a mission</li><li><kbd>N</kbd> Phone: people, a taxi, a mechanic</li><li><kbd>,</kbd> <kbd>.</kbd> Radio stations, in any vehicle</li></ul></div>
        </div></div></div>
      <div class="sheet map-sheet"><div class="close"><kbd>M</kbd> Close</div><canvas width="1632" height="1376"></canvas></div>`;
    const $ = (s) => root.querySelector(s);
    this.el = {
      orb: $('.orb'), clock: $('.clock'), day: $('.day'), area: $('.area'), purse: $('.purse span'),
      today: $('.today'), eyebrow: $('.today .eyebrow'), todayText: $('.today p'), dist: $('.today .dist'),
      banner: $('.banner'), bannerH: $('.banner h3'), bannerP: $('.banner p'),
      toast: $('.toast'), prompt: $('.prompt'), promptText: $('.prompt span'), promptKey: $('.prompt kbd'),
      keys: $('.keys'), br: $('.hud-br'), speed: $('.speed span'), unit: $('.speed small'), gauges: $('.gauges'),
      help: $('.help-sheet'), map: $('.map-sheet'), mini: $('.mini canvas'), big: $('.map-sheet canvas'),
      heat: $('.heat'), heatNote: $('.heat em'), pips: [...root.querySelectorAll('.heat i')], cross: $('.cross'), pain: $('.pain'),
      drift: $('.drift'), driftN: $('.drift span'), arm: $('.arm'), armName: $('.arm small'), armN: $('.arm span'),
      job: $('.job'), jobLabel: $('.job small'), jobBar: $('.job i'),
    };
    this.needs = {};
    for (const n of root.querySelectorAll('.need')) this.needs[n.dataset.k] = { el: n, bar: n.querySelector('i') };
    this.cache = {};
  }

  show(on) {
    this.root.hidden = false;
    requestAnimationFrame(() => this.root.classList.toggle('on', on));
  }

  set(key, el, value) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    el.textContent = value;
  }

  time(hours, day) {
    this.set('clock', this.el.clock, fmtTime(hours));
    this.set('day', this.el.day, 'Day ' + day);
    const a = ((hours - 6) / 12) * Math.PI, s = Math.sin(a);
    this.el.orb.setAttribute('cx', (54 - 46 * Math.cos(a)).toFixed(1));
    this.el.orb.setAttribute('cy', (42 - s * (s > 0 ? 36 : 15)).toFixed(1));
    this.el.orb.classList.toggle('moon', s < 0);
  }

  life(life) {
    for (const k of ['armor', 'health', 'energy', 'food', 'mood']) {
      const v = Math.round(life[k]);
      if (this.cache[k] === v) continue;
      this.cache[k] = v;
      this.needs[k].bar.style.width = v + '%';
      if (k === 'armor') this.needs[k].el.hidden = v <= 0;
      else this.needs[k].el.classList.toggle('low', v < 22);
    }
    this.set('purse', this.el.purse, '$' + life.money.toLocaleString('en-US'));
  }

  /** level 0..6 lights the pips; `note` says what the police are doing. */
  heat(level, note) {
    if (this.cache.heat !== level) {
      this.cache.heat = level;
      this.el.heat.classList.toggle('on', level > 0);
      this.el.pips.forEach((p, i) => p.classList.toggle('lit', i < level));
    }
    this.set('heatNote', this.el.heatNote, note);
  }

  /** The gun in your hand: null hides it. */
  weapon(name, mag, spare, reloading) {
    this.el.arm.classList.toggle('on', !!name);
    this.el.cross.classList.toggle('on', !!name && mag !== null); // a bat or a knife needs no crosshair
    if (!name) return;
    this.set('armName', this.el.armName, reloading ? 'Reloading' : name);
    this.set('armN', this.el.armN, mag === null ? '' : `${mag} / ${spare}`);
  }

  /** A bar for something that takes time: { label, k } with k 0..1, or null to hide it. */
  job(prog) {
    this.el.job.classList.toggle('on', !!prog);
    if (!prog) return;
    this.set('jobLabel', this.el.jobLabel, prog.label);
    this.el.jobBar.style.width = Math.round(Math.min(1, prog.k) * 100) + '%';
  }

  hitMark(kill) {
    const c = this.el.cross;
    c.classList.remove('hit', 'kill');
    void c.offsetWidth;
    c.classList.add(kill ? 'kill' : 'hit');
  }

  pain() {
    const p = this.el.pain;
    p.classList.remove('on');
    void p.offsetWidth;
    p.classList.add('on');
  }

  /** A running drift score, or null to put it away. `banked` flashes the final figure. */
  drift(score, banked = false) {
    this.el.drift.classList.toggle('on', score !== null);
    this.el.drift.classList.toggle('banked', banked);
    if (score !== null) this.set('driftN', this.el.driftN, score.toLocaleString('en-US'));
  }

  area(name) {
    this.set('area', this.el.area, name);
  }

  banner(name, sub) {
    this.el.bannerH.textContent = name;
    this.el.bannerP.textContent = sub;
    this.el.banner.classList.remove('on');
    void this.el.banner.offsetWidth;
    this.el.banner.classList.add('on');
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => this.el.banner.classList.remove('on'), 4200);
  }

  guide(text, sub, on, title = 'Today') {
    this.set('eyebrow', this.el.eyebrow, title);
    this.set('today', this.el.todayText, text);
    this.set('dist', this.el.dist, sub);
    this.el.today.classList.toggle('off', !on);
  }

  prompt(label, key = 'E') {
    this.el.prompt.classList.toggle('on', !!label);
    if (label) {
      this.set('prompt', this.el.promptText, label);
      this.set('promptKey', this.el.promptKey, key);
    }
  }

  toast(text) {
    this.el.toast.textContent = text;
    this.el.toast.classList.add('on');
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => this.el.toast.classList.remove('on'), 3600);
  }

  keys(mode) {
    if (this.cache.keys === mode) return;
    this.cache.keys = mode;
    this.el.keys.innerHTML = KEYS[mode].map(([k, label]) => `<li><kbd>${k}</kbd>${label}</li>`).join('');
  }

  /** value: big number; unit; lines: [[label, value], ...]; pass null to hide. */
  gauge(value, unit, lines) {
    this.el.br.classList.toggle('on', value !== null);
    if (value === null) return;
    this.set('speed', this.el.speed, String(value));
    this.set('unit', this.el.unit, unit);
    const html = lines.map(([l, v]) => `${l} <b>${v}</b>`).join('<br>');
    if (this.cache.gauges !== html) {
      this.cache.gauges = html;
      this.el.gauges.innerHTML = html;
    }
  }

  async fade(on, title = '', sub = '') {
    const h = this.fadeEl.querySelector('h2'), p = this.fadeEl.querySelector('p');
    if (on) {
      h.textContent = title || '';
      p.textContent = sub || '';
    }
    this.fadeEl.classList.toggle('on', on);
    await wait(on ? 700 : 500);
  }

  toggle(which) {
    const el = this.el[which], other = this.el[which === 'help' ? 'map' : 'help'];
    other.classList.remove('on');
    return el.classList.toggle('on');
  }

  get sheetOpen() {
    return this.el.help.classList.contains('on') || this.el.map.classList.contains('on');
  }

  closeSheets() {
    this.el.help.classList.remove('on');
    this.el.map.classList.remove('on');
  }
}
