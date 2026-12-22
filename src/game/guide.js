import * as THREE from 'three';
import './coach.css';
import { hdr } from '../core/util.js';
import { MEDALS } from './medals.js';

const WORDS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const wind = (dx, dz) => WORDS[((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8];
const fmt = (m) => (m < 995 ? `${Math.round(m / 5) * 5} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const MORE = 'Or open the map (M): jobs, races, heists, shops.';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// one-line tips, each shown once, when it first matters
const TIPS = {
  map: 'Press M for the map. Everything is named there, and Enter on any row sets a route to it.',
  car: 'Any car can be yours: walk up and press E. On the road, the driver is thrown out first.',
  log: 'Press J for the mission log: every step, how it can fail, and what else is near.',
  gun: 'Press 2 to 9 to draw a gun. Click or F fires, R reloads, right click aims.',
  heat: 'The stars are the police. Get out of their sight and the stars go out.',
  phone: 'Press N for your phone: friends, a taxi, a mechanic.',
  cheats: 'Stuck? Press K for cheats: health, guns, money, or PASS to skip a step.',
  help: 'Press H to see every key.',
};

/**
 * The coach: at every moment, one thing to do and where to do it. It reads whatever is running
 * (a story chapter, a job, a heist, a fare, a race, a side job, a turf fight, the police) and
 * otherwise points at the next story chapter. It fills the block at the top left, marks the place
 * in the world and on screen, briefs each mission as it starts, calls out each new step, says
 * why a mission failed and where to try again, and keeps the mission log on J.
 *
 * Other systems can offer what to do next through `game.offers`: functions returning
 * `{ title, text, target, name, more }` or null. The first offer that is not null is shown when no
 * mission is running and the story is not waiting on its next chapter.
 *
 * Other code reads `on`, `target`, `title`, `text`, `sub` and `name`.
 */
export class Guide {
  constructor(game) {
    const g = (this.g = game), hud = g.hud;
    this.on = true;
    this.target = null;
    this.name = '';
    this.title = 'Next';
    this.text = '';
    this.sub = '';
    this.more = '';
    this.o = null;
    this.tut = { car: false };
    this.seen = new Set();
    this.queue = [];
    this.tip = null;
    this.tipT = 0;
    this.played = 0;
    this.lastJob = null;
    this.lastStep = -1;
    this.lastFail = null;
    this.lastStreet = null;
    this.retry = null; // { at, name, until }: where a failed free job can be started again
    this.card = null; // { until, opened }
    this.flashT = 0;
    this.pending = null; // a step to call out once the briefing is out of the way

    // --- the block at the top left gains two lines: what else there is, and a tip
    this.moreEl = document.createElement('div');
    this.moreEl.className = 'coach-more';
    this.tipEl = document.createElement('div');
    this.tipEl.className = 'coach-tip';
    hud.el.today.append(this.moreEl, this.tipEl);
    // --- over the world: a label on the place, an arrow at the edge when it is off screen
    const root = hud.root, before = root.querySelector('.sheet');
    const make = (cls, html) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; root.insertBefore(e, before); return e; };
    this.pin = make('coach-pin', '<i></i><b></b><em></em>');
    this.edge = make('coach-edge', '<i></i><em></em>');
    this.cardEl = make('coach-card', '<small></small><h3></h3><p class="what"></p><p class="pay"></p><p class="fail"></p><footer>Any key to carry on · J for the mission log</footer>');
    this.flashEl = make('coach-flash', '<small></small><p></p>');
    this.logEl = make('coach-log', '');
    this.logOpen = false;
    // --- the marker: one column of light and a ring on the ground
    const col = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true).translate(0, 0.5, 0);
    this.column = new THREE.Mesh(col, new THREE.MeshBasicMaterial({ color: hdr(0xffd79a, 1.4), transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const ring = new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: hdr(0xffd79a, 1.8), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    for (const m of [this.column, this.ring]) {
      m.renderOrder = 7;
      m.visible = false;
      m.userData.noAO = true;
      g.world.scene.add(m);
    }
    this._v = new THREE.Vector3();

    addEventListener('keydown', (e) => this.key(e), true);
    g.saves.push({
      key: 'coach',
      get: () => ({ tut: this.tut, tips: [...this.seen] }),
      set: (d) => { Object.assign(this.tut, d.tut || {}); this.seen = new Set(d.tips || []); },
    });
  }

  // ---------------------------------------------------------------- keys
  /** J opens and closes the log; Escape closes it; any key puts the briefing card away. */
  key(e) {
    const g = this.g, t = e.target;
    if (g.state !== 'play' || e.metaKey || e.ctrlKey) return;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    if (g.cheats?.open || g.phone?.open || g.hud.sheetOpen || document.querySelector('.panel.on')) return;
    if (this.card && g.time - this.card.opened > 0.6 && e.code !== 'KeyJ') this.closeCard();
    if (e.code === 'KeyJ' && !e.repeat) {
      e.preventDefault();
      e.stopPropagation();
      this.closeCard();
      return this.logOpen ? this.closeLog() : this.openLog();
    }
    if (e.code === 'Escape' && this.logOpen) {
      e.preventDefault();
      e.stopPropagation();
      this.closeLog();
    }
    // with the log open and nothing running, the arrows pick a passed mission and Enter plays it again
    const n = this.logOpen && !g.jobs.active ? (this.replays || []).length : 0;
    if (n && ['ArrowUp', 'ArrowDown', 'Enter', 'NumpadEnter'].includes(e.code)) {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'ArrowUp') this.pick = (this.pick - 1 + n) % n;
      else if (e.code === 'ArrowDown') this.pick = (this.pick + 1) % n;
      else if (!e.repeat) return this.replay(this.pick);
      this.logT = 0;
    }
  }

  /** Play the chosen passed mission again. */
  replay(i) {
    const e = this.replays?.[i];
    if (!e) return;
    if (this.g.jobs.replay(e)) this.closeLog();
  }

  // ---------------------------------------------------------------- where things are
  /** The car to get into: the one you drove last if it is close, else the nearest one parked or on the road. */
  carNear() {
    const g = this.g, me = g.focusPos, ok = (c) => c && !c.wrecked && !(c.burn > 0) && !c.job;
    if (ok(g.car) && flat(g.car.pos, me) < 120) return g.car.pos;
    let best = null, bd = Infinity;
    for (const c of g.fleet.cars) {
      if (!ok(c)) continue;
      const d = flat(c.pos, me) - (c.owned ? 30 : 0);
      if (d < bd) { bd = d; best = c.pos; }
    }
    for (const c of g.traffic.cars) {
      if (c.away > 0 || c.wrecked || c.burn > 0) continue;
      const d = Math.hypot(c.x - me.x, c.z - me.z) + 15; // a parked car beats a passing one a little
      if (d < bd) { bd = d; best = c.group.position; }
    }
    return best;
  }

  /** A place for a step that did not give one. */
  fallback(text) {
    if (/into a car/i.test(text)) return this.carNear();
    if (/into a helicopter/i.test(text)) return this.ride('heli');
    if (/speedboat/i.test(text)) return this.ride('boat');
    return null;
  }

  ride(kind) {
    const g = this.g, me = g.focusPos;
    let best = null, bd = Infinity;
    for (const r of g.fleet.rides) if (r.kind === kind && !(r.hp <= 0)) { const d = flat(r.pos, me); if (d < bd) { bd = d; best = r; } }
    return best ? best.pos : null;
  }

  // ---------------------------------------------------------------- what to do now
  resolve() {
    const g = this.g, J = g.jobs, P = g.world.places, S = g.story, me = g.focusPos, moving = !!g.vehicle;
    const go = moving ? 'Drive' : 'Go';
    if (g.combat.dead) return { title: 'Down', text: 'You are hurt. You will wake up at Meridian General.' };

    const j = J.active;
    if (j) {
      const s = j.steps[J.step];
      let text = J.text || (s ? (typeof s.text === 'function' ? s.text(j) : s.text) : '') || '';
      const target = J.target || this.fallback(text);
      return {
        kind: 'job', title: j.story ? `Chapter ${j.chapter} of ${S.list.length} · ${j.name}` : j.name, text, target, name: j.name,
        high: !!(s && s.high), clock: J.timing ? clock(J.clock) : '', more: (s && s.hint) || (j.timedOut ? '' : ''),
      };
    }
    if (J.cab) {
      const c = J.cab;
      return {
        kind: 'cab', title: 'Taxi fares', text: c.stage === 'find' ? 'Pull up beside your fare and stop: the person waving at the kerb' : 'Drive your fare to the drop-off and stop there',
        target: J.target || c.at, name: c.stage === 'find' ? 'Your fare' : 'Drop-off', clock: c.stage === 'drop' ? clock(c.t) : '', more: 'Press T to go off duty.',
      };
    }
    const sp = g.streetPanel;
    if (sp && sp.busy && sp.state) {
      const s = sp.state;
      // the distance is shown once, under the instruction, so it is taken out of their own line
      const more = String(s.sub || '').replace(/\s*·?\s*(\d+(\.\d+)?\s*(m|km)|stop here)\b/g, '').replace(/^\s*·\s*|\s*·\s*$/g, '');
      return { kind: 'street', title: s.title, text: s.text, more, target: s.at || null, name: s.name || s.title, own: true };
    }
    if (J.heist) {
      const h = J.heist, vault = P.vault;
      if (!h.tills) return { kind: 'bank', title: 'Bank job', text: 'Stay at the counter in Meridian Bank while they fill the bag', target: P.bankCounter, name: 'The counter' };
      if (!vault.open) return { kind: 'bank', title: 'Bank job', text: h.drilling ? 'Stay by the vault door while the drill works' : 'Walk to the steel vault door behind the counter and press E to drill it', more: 'Or blow it open with a rocket.', target: vault.at, name: 'Vault door' };
      if (h.vault !== undefined && h.vault < 1) return { kind: 'bank', title: 'Bank job', text: 'Step into the vault and stay there while you fill your bag', target: vault.inside, name: 'The vault' };
    }
    // a mission has just failed: Y starts it again (the police go with it)
    const A = J.again;
    if (A && g.time < A.until) {
      const c = A.check, at = (A.at ||= c ? new THREE.Vector3(c.x, c.y, c.z) : A.j.h ? A.j.h.plan : A.j.at || null);
      return {
        kind: 'retry', title: `Failed · ${A.j.name}`, text: `Press Y to try again from ${c ? 'the checkpoint' : 'the start'}, with full health`,
        target: at, name: c ? 'Checkpoint' : A.j.name, start: true, more: A.why || '',
      };
    }
    if (g.heat.level) {
      const spray = P.spray;
      return {
        kind: 'wanted', title: `Wanted · ${g.heat.level} star${g.heat.level > 1 ? 's' : ''}`,
        text: 'Lose the police: get out of their sight until the stars go out',
        more: moving ? 'Or drive into Fresh Coat, by the east-side fuel station, and press R to respray.' : 'Or take a car and drive into Fresh Coat to respray it.',
        target: moving && spray && g.vehicle && g.fleet.cars.includes(g.vehicle) ? spray : null, name: 'Fresh Coat',
      };
    }
    if (this.retry && g.time < this.retry.until) {
      const r = this.retry;
      if (flat(r.at, me) < 3) this.retry = null;
      else return { kind: 'retry', title: 'Try again', text: r.text, target: r.at, name: r.name, start: true, more: MORE };
    }
    // the first minutes: a car, then the story
    if (!this.tut.car && S && S.chapter === 0) {
      if (moving) this.tut.car = true;
      else {
        const home = flat(P.homeFront, me) < 80;
        return { kind: 'tut', title: 'Start here', text: home ? 'Get into your roadster on the drive: walk up to it and press E' : 'Get into a car: walk up to one and press E', target: this.carNear(), name: home ? 'Your roadster' : 'A car' };
      }
    }
    if (S && S.next) {
      const n = S.next, near = flat(S.at, me) < 4 && !moving;
      return {
        kind: 'story', title: `Next · Chapter ${S.chapter + 1} of ${S.list.length}`,
        text: near ? `Press E to start ${n.name}` : `${go} to the violet light ${n.where}, and press E: ${n.who} has work for you`,
        target: S.at, name: `Chapter ${S.chapter + 1}: ${n.name}`, start: true, more: near ? n.brief : MORE,
      };
    }
    // whatever else has something to offer
    for (const f of g.offers || []) {
      let o = null;
      try { o = f(); } catch { o = null; /* an offer that cannot answer right now is simply not shown */ }
      if (o && o.text) return { kind: 'offer', start: true, ...o };
    }
    // the story is done: the nearest job not done yet, or simply the nearest
    let best = null, bd = Infinity;
    for (const job of J.list) {
      const d = flat(job.at, me) + (J.done[job.id] ? 2000 : 0);
      if (d < bd) { bd = d; best = job; }
    }
    if (best) return { kind: 'free', title: 'Next', text: `${go} to the yellow light for ${best.name} and press E: it pays ${money(best.pay)}`, target: best.at, name: best.name, start: true, more: MORE };
    return { kind: 'free', title: 'Next', text: 'Open the map (M) and choose somewhere to go', target: null };
  }

  // ---------------------------------------------------------------- every frame
  update(dt, t) {
    const g = this.g;
    this.played += dt;
    const o = (this.o = this.resolve());
    this.title = o.title;
    this.text = o.text;
    this.target = o.target || null;
    this.name = o.name || '';
    this.more = o.more || '';
    const me = g.focusPos, at = this.target;
    let far = 0;
    if (at) {
      const A = g.atlas, r = A && A.routeGoal && A.route && !A.route.straight ? A.route : null;
      far = r ? r.length : o.high ? me.distanceTo(at) : flat(me, at);
    }
    this.far = far;
    this.sub = [o.clock, at && far > 6 ? fmt(far) : at ? 'here' : ''].filter(Boolean).join(' · ');
    this.watch(o);
    this.tips(dt, o);
    this.block();
    this.marker(o, t, far);
    this.screen(o, far);
    if (this.card && g.time > this.card.until) this.closeCard();
    if (this.flashT > 0 && (this.flashT -= dt) <= 0) this.flashEl.classList.remove('on');
    if (this.pending && !this.card) { this.flash(this.pending); this.pending = null; }
    if (this.logOpen && (this.logT = (this.logT || 0) - dt) <= 0) { this.logT = 0.5; this.drawLog(); }
  }

  /** The two extra lines in the block at the top left. */
  block() {
    if (this.moreShown !== this.more) this.moreEl.textContent = this.moreShown = this.more;
    this.moreEl.classList.toggle('on', !!this.more);
  }

  marker(o, t, far) {
    const g = this.g, at = this.target, show = !!at && !g.life.busy;
    this.ring.visible = show;
    this.column.visible = show && !o.own && !o.start;
    if (!show) return;
    const k = Math.max(1, far / 70);
    const base = o.high ? at.y - 18 : at.y;
    this.column.position.set(at.x, base, at.z);
    this.column.scale.set(1.15 * k, 34 + far / 4, 1.15 * k);
    this.column.material.opacity = far < 5 ? 0.06 : 0.2;
    const r = (o.high ? 8 : 1.8) * (1 + 0.08 * Math.sin(t * 3.2));
    this.ring.position.set(at.x, (o.high ? at.y : at.y + 0.08), at.z);
    this.ring.scale.setScalar(r);
  }

  /** The label over the place, or an arrow at the screen edge pointing to it. */
  screen(o, far) {
    const g = this.g, at = this.target, pin = this.pin, edge = this.edge;
    const busy = !at || far < 6 || g.life.busy || g.hud.sheetOpen || g.state !== 'play';
    if (busy) { pin.classList.remove('on'); edge.classList.remove('on'); return; }
    const v = this._v.set(at.x, at.y + (o.high ? 0 : 2.4), at.z).project(g.camera);
    const W = innerWidth, H = innerHeight, behind = v.z > 1;
    let x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H;
    const dist = far > 6 ? fmt(far) : 'here';
    const onScreen = !behind && x > 50 && x < W - 50 && y > 70 && y < H - 70;
    pin.classList.toggle('on', onScreen);
    edge.classList.toggle('on', !onScreen);
    if (onScreen) {
      pin.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
      if (pin.dataset.n !== this.name) pin.querySelector('b').textContent = pin.dataset.n = this.name;
      if (pin.dataset.d !== dist) pin.querySelector('em').textContent = pin.dataset.d = dist;
      return;
    }
    let dx = x - W / 2, dy = y - H / 2;
    if (behind) { dx = -dx; dy = -dy; if (Math.abs(dx) + Math.abs(dy) < 1) dy = 1; }
    const m = 54, s = Math.min((W / 2 - m) / Math.max(Math.abs(dx), 1e-3), (H / 2 - m) / Math.max(Math.abs(dy), 1e-3));
    x = W / 2 + dx * s;
    y = H / 2 + dy * s;
    edge.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
    edge.firstChild.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`;
    if (edge.dataset.d !== dist) edge.lastChild.textContent = edge.dataset.d = dist;
  }

  // ---------------------------------------------------------------- briefings, steps, failures
  watch(o) {
    const g = this.g, J = g.jobs, j = J.active, scene = g.cut?.playing;
    if (j !== this.lastJob && !(j && scene && scene.j === j)) {
      this.lastJob = j;
      this.lastStep = J.step;
      if (j) {
        this.retry = null;
        if (J.restart) this.callOut(J.restart === 'checkpoint' ? `${j.name} · from the checkpoint` : `${j.name} · again`, o.text, true);
        else this.brief(j);
      }
    } else if (j && J.step !== this.lastStep && !scene) {
      this.lastStep = J.step;
      if (o.text) this.callOut(j.name, o.text);
    }
    if (J.failed && J.failed !== this.lastFail) {
      this.lastFail = J.failed;
      this.failed(J.failed);
    }
    const sp = g.streetPanel, key = sp && sp.busy ? sp.busy + ':' + (sp.state && sp.state.title) : null;
    if (sp) sp.el?.classList.add('coached');
    if (key !== this.lastStreet) {
      const was = this.lastStreet;
      this.lastStreet = key;
      if (key && (!was || was.split(':')[0] !== sp.busy)) this.briefStreet(sp.busy, sp.state);
      else if (key) this.callOut(sp.state.title, sp.state.text, true);
    }
  }

  /** How a job can go wrong, in words. */
  fails(j) {
    if (j.fails) return `It fails if ${j.fails}, or if you die or are arrested.`;
    const timed = j.steps.some((s) => s.timed > 0);
    return `It fails if ${timed ? 'the clock runs out, ' : ''}${j.lost ? 'things go wrong on the way, ' : ''}or if you die or are arrested.`;
  }

  kicker(j) {
    if (j.story) return `Chapter ${j.chapter} of ${this.g.story.list.length} · ${j.who || ''}`.replace(/ · $/, '');
    if (String(j.id).startsWith('heist-')) return 'Heist';
    if (j.friend) return `A job for ${j.friend}`;
    return 'Paid job';
  }

  brief(j) {
    const pay = j.pay ? `Pays ${money(j.pay)}` : j.take ? `The take: about ${money(j.take)}` : '';
    this.showCard(this.kicker(j), j.name, j.brief || '', pay, this.fails(j));
    const s = j.steps[this.g.jobs.step];
    if (s) this.pending = { head: j.name, text: typeof s.text === 'function' ? s.text(j) : s.text };
    if (!this.seen.has('log')) this.hint('log');
  }

  briefStreet(kind, s) {
    const what = {
      race: ['Street race', 'Drive through every blue light, in order, before the other three. Win and your stake comes back two and a half times; second gets it back.', 'It ends if you leave your car or it is wrecked. T at a standstill pulls out.'],
      side: ['Side job', /^Vigilante/.test(s.title) ? 'Chase down each wanted driver and ram his car until he pulls over, or wreck it. Each level pays more.'
        : /^Paramedic/.test(s.title) ? 'Collect each patient and get them to Meridian General before the clock runs out. Drive smoothly: knocks hurt them.'
        : 'Drive to each fire, then hold the left mouse button to aim the hose at it. Each level pays more.', 'It ends if you leave the vehicle for long or it is wrecked. T stops.'],
      turf: ['Gang turf', 'Kill every gang member who comes and hold the corner: three waves.', 'It is lost if you leave the corner or die.'],
    }[kind] || ['On the streets', '', ''];
    this.showCard(what[0], s.title, what[1], '', what[2]);
    this.pending = { head: s.title, text: s.text };
  }

  failed(f) {
    const j = f.j, why = f.why || 'It went wrong.', a = f.again;
    let again;
    if (j.story) again = `Or go back to the violet light ${j.where || ''} and press E.`.replace(' ,', ',');
    else if (String(j.id).startsWith('heist-')) again = a ? 'Or leave it: the place will be ready to plan again in three days.' : 'The place will be ready to plan again in three days.';
    else if (j.friend) again = `Talk to ${j.friend} again to have another go.`;
    else {
      // the free jobs start at yellow lights; anything else says where it starts, or is told plainly
      const back = this.g.jobs.list.includes(j) ? `Go back to the yellow light for ${j.name}, and press E` : j.again ? j.again.replace(/\.$/, '') : `Go back to where ${j.name} starts, and press E`;
      again = 'Or ' + back[0].toLowerCase() + back.slice(1) + '.';
      if (j.at) this.retry = { at: j.at, name: j.name, text: back, until: this.g.time + 120 };
    }
    this.closeCard();
    if (this.g.medals) this.g.medals.failed(j, why, again, a ? (a.check ? 'checkpoint' : 'start') : null);
    else this.showCard('Failed', j.name, why, '', again, true);
    if (!this.seen.has('cheats')) this.hint('cheats');
  }

  showCard(kicker, name, what, pay, fail, bad = false) {
    const c = this.cardEl, q = (s) => c.querySelector(s);
    q('small').textContent = kicker;
    q('h3').textContent = name;
    q('.what').textContent = what;
    q('.pay').textContent = pay;
    q('.fail').textContent = fail;
    c.classList.toggle('bad', bad);
    c.classList.add('on');
    this.card = { until: this.g.time + (bad ? 6 : 7), opened: this.g.time };
    this.flashEl.classList.remove('on');
  }

  closeCard() {
    if (!this.card) return;
    this.card = null;
    this.cardEl.classList.remove('on');
  }

  /** A new step: said large in the middle of the screen for a moment. */
  callOut(head, text, chime = false) {
    if (!text) return;
    if (this.card) { this.pending = { head, text }; return; }
    this.flash({ head, text });
    if (chime) this.g.audio.chime();
  }

  flash(p) {
    this.flashEl.querySelector('small').textContent = p.head || '';
    this.flashEl.querySelector('p').textContent = p.text;
    this.flashEl.classList.remove('on');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('on');
    this.flashT = 3.2;
  }

  // ---------------------------------------------------------------- tips
  hint(key) {
    if (this.seen.has(key) || this.queue.includes(key) || (this.tip && this.tip === key)) return;
    this.queue.push(key);
  }

  tips(dt, o) {
    const g = this.g;
    if ((this.tipCheck = (this.tipCheck || 0) - dt) <= 0) {
      this.tipCheck = 0.5;
      if (this.played > 5) this.hint('map');
      if (o.kind === 'tut' && this.played > 12) this.hint('car');
      if (g.heat.level) this.hint('heat');
      if (g.foes.list.some((f) => !f.calm && !f.dead && f.c.root.visible && flat(f, g.focusPos) < 60)) this.hint('gun');
      if (g.story && g.story.chapter >= 1) this.hint('phone');
      if (this.played > 70) this.hint('help');
      if (this.played > 240) this.hint('cheats');
    }
    if (this.tip && (this.tipT -= dt) <= 0) this.tip = null;
    if (!this.tip && this.queue.length && !this.card) {
      this.tip = this.queue.shift();
      this.seen.add(this.tip);
      this.tipT = 9;
      this.tipEl.innerHTML = `<b>Tip</b>${esc(TIPS[this.tip])}`;
    }
    this.tipEl.classList.toggle('on', !!this.tip);
  }

  // ---------------------------------------------------------------- the mission log
  openLog() {
    this.logOpen = true;
    this.logT = 0;
    this.drawLog();
    this.logEl.classList.add('on');
  }

  closeLog() {
    this.logOpen = false;
    this.logEl.classList.remove('on');
  }

  drawLog() {
    const g = this.g, J = g.jobs, j = J.active, me = g.focusPos, S = g.story;
    let html = '<button class="x" type="button">J · Close</button>';
    const line = (s) => `<p>${esc(s)}</p>`;
    if (j) {
      html += `<small>${esc(this.kicker(j))}</small><h3>${esc(j.name)}</h3>${j.brief ? line(j.brief) : ''}<ol>`;
      j.steps.forEach((s, i) => {
        let t = '';
        try { t = typeof s.text === 'function' ? s.text(j) : s.text; } catch { t = '…'; /* a step that can only describe itself once it has begun */ }
        if (i > J.step && s.skip) { try { if (s.skip(j)) return; } catch { /* a step that cannot yet tell whether it applies: list it */ } }
        const state = i < J.step ? 'done' : i === J.step ? 'now' : 'next';
        html += `<li class="${state}"><i></i><span>${esc(t)}${i === J.step && this.sub ? ` <em>${esc(this.sub)}</em>` : ''}</span></li>`;
      });
      html += '</ol>';
      const pay = j.pay ? `Pays ${money(j.pay)}.` : j.take ? `The take: about ${money(j.take)}.` : '';
      html += `<p class="dim">${esc(pay)} ${esc(this.fails(j))}</p>`;
    } else if (this.o && this.o.kind !== 'story' && this.o.kind !== 'free' && this.o.kind !== 'tut') {
      html += `<small>Now</small><h3>${esc(this.o.title)}</h3>${line(this.o.text)}${this.o.more ? `<p class="dim">${esc(this.o.more)}</p>` : ''}`;
    } else {
      html += '<small>Next</small>';
      if (S && S.next) html += `<h3>Chapter ${S.chapter + 1}: ${esc(S.next.name)}</h3>${line(S.next.brief)}<p class="dim">${esc(S.next.who)} is waiting at the violet light ${esc(S.next.where)}. Walk into it and press E. Pays ${money(S.next.pay)}.</p>`;
      else html += '<h3>The story is done</h3><p class="dim">Both cities pay you every morning. Everything else is still open.</p>';
    }
    // what has been passed, with the best medal for each; arrows and Enter (or a click) play one again
    this.replays = !j && g.medals ? g.medals.list() : [];
    if (this.replays.length) {
      this.pick = Math.min(this.pick || 0, this.replays.length - 1);
      html += '<h4>Play again for a medal</h4><ul class="replays">';
      this.replays.forEach((e, i) => {
        const r = e.rec;
        html += `<li data-i="${i}" class="${i === this.pick ? 'sel' : ''}"><b>${esc(e.name)}</b><span>${esc(e.kind)}</span><em class="${r ? 'g' + r.m : ''}">${esc(r ? MEDALS[r.m] : '–')}</em></li>`;
      });
      html += '</ul><p class="dim">↑ ↓ to choose, Enter to play it again. A replay pays a quarter and does not move the story.</p>';
    }
    // what else is near
    const near = (g.atlas?.items || []).filter((i) => ['story', 'friendjob', 'job', 'heist', 'race', 'duty'].includes(i.kind) && !(i.kind === 'story' && j))
      .map((i) => ({ i, d: Math.hypot(i.x - me.x, i.z - me.z) })).sort((a, b) => a.d - b.d).slice(0, 5);
    if (near.length) {
      html += '<h4>Near you</h4><ul>';
      for (const { i, d } of near) html += `<li><b>${esc(i.name)}</b><span>${esc(KINDS[i.kind] || '')}</span><em>${fmt(d)} ${wind(i.x - me.x, i.z - me.z)}</em></li>`;
      html += '</ul><p class="dim">Open the map (M) and press Enter on any of them for a route.</p>';
    }
    if (this.logHtml !== html) {
      this.logEl.innerHTML = this.logHtml = html;
      this.logEl.querySelector('.x').onclick = () => this.closeLog();
      for (const li of this.logEl.querySelectorAll('.replays li')) li.onclick = () => this.replay(Number(li.dataset.i));
    }
  }
}

const KINDS = { story: 'Story', friendjob: 'A friend’s job', job: 'Paid job', heist: 'Heist', race: 'Street race', duty: 'Work vehicle' };
