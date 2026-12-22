import * as THREE from 'three';
import { SEA } from '../world/layout.js';
import { fmtTime, rng } from '../core/util.js';
import './life-ui.css';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// where a taxi will take you: [what it is called, the name of the place in world.places, the way to face on arrival]
const RANKS = [
  ['Home', 'homeFront'], ['Meridian Tower', 'towerDoor'], ['Café Sol', 'cafeDoor'], ['Halyard Arms', 'gunDoor'], ['Meridian Bank', 'bankDoor'],
  ['Velvet', 'clubDoor'], ['Harbour pier', 'pierEnd'], ['Airport', 'planeStand', [-9, -11]], ['Hospital', 'hospitalFront'], ['Police station', 'policeFront'],
  ['Pulse Gym', 'gym'], ['Fresh Coat', 'spray'], ['Galleria jeweller', 'jeweller'], ['Plaza del Sol, Marisol', 'city2Center'], ['Hotel Aurelia, Marisol', 'hotelDoor'],
  ['Marisol marina', 'marinaQuay'], ['Salt & Lime, Marisol', 'beachBarDoor'],
];
const ROLE = { mother: 'Your mother', father: 'Your father', sister: 'Your sister', brother: 'Your brother', friend: 'A friend' };
const ROWS = 6;

/**
 * The phone in your pocket. N takes it out; arrows, Enter and Backspace work it (so does the mouse,
 * when the pointer is free). People to call, a taxi, a mechanic, what has been said to you, the
 * missions you have passed (to play again for a better medal), and calls coming in from anyone
 * with something to tell you.
 */
export class Phone {
  constructor(game) {
    const g = (this.g = game);
    this.r = rng(4711);
    this.open = false;
    this.screen = 'home';
    this.sel = 0;
    this.stack = []; // the screens you came through, to go back along
    this.person = null;
    this.card = null; // { title, who, text, bar } for screens that show one thing
    this.wait = null; // { t, then }: something that happens after a moment
    this.coming = []; // { s, t }: people on their way
    this.incoming = null; // the call ringing now
    this.missed = []; // calls nobody took: { from, text, answer }
    this.queue = []; // calls waiting for the line to be free
    this.ringT = 0;
    this.can = false;
    const el = (this.el = document.createElement('div'));
    el.className = 'phone';
    el.innerHTML = '<div class="phone-top"><span class="phone-title"></span><span class="phone-time"></span></div><div class="phone-screen"></div><div class="phone-foot"></div>';
    g.hud.root.append(el);
    this.titleEl = el.querySelector('.phone-title');
    this.timeEl = el.querySelector('.phone-time');
    this.body = el.querySelector('.phone-screen');
    this.foot = el.querySelector('.phone-foot');
    this.body.addEventListener('click', (e) => {
      const li = e.target.closest('li[data-i]');
      if (!li || !this.can) return;
      this.sel = Number(li.dataset.i);
      this.choose();
    });
    // the phone takes its own keys before the game sees them, so the arrows do not also walk you about
    addEventListener('keydown', (e) => this.key(e), true);
  }

  /** True while a call is ringing or going on. */
  get engaged() {
    return !!this.incoming || (this.open && (this.screen === 'calling' || this.screen === 'talk' || this.screen === 'result'));
  }

  /** True while the phone is making a noise the radio should give way to. */
  get loud() {
    return this.engaged;
  }

  // ---------------------------------------------------------------- calls coming in
  /** Somebody rings you. `answer` runs if you take the call; `decline` if you refuse it or let it ring out. */
  ring({ from, text = '', answer = null, decline = null }) {
    const call = { from, text, answer, decline, t: 14 };
    if (this.engaged) this.queue.push(call);
    else this.take(call);
    return call;
  }

  take(call) {
    this.incoming = call;
    this.ringT = 0;
    this.back = this.open ? { screen: this.screen, sel: this.sel, stack: [...this.stack], person: this.person } : null;
    this.show('incoming');
    this.g.hud.toast(`${call.from} is calling. Enter to answer.`);
  }

  pickUp() {
    const call = this.incoming;
    if (!call) return;
    this.incoming = null;
    this.note(call.from, call.text);
    this.card = { title: call.from, who: 'On the line', text: call.text };
    this.show('talk');
    this.wait = { t: Math.max(4, call.text.length * 0.06), then: () => this.hangUp() };
    call.answer?.();
  }

  refuse(missed) {
    const call = this.incoming;
    if (!call) return;
    this.incoming = null;
    if (missed) {
      this.missed.unshift(call);
      this.missed.length = Math.min(this.missed.length, 6);
      this.g.hud.toast(`Missed call from ${call.from}.`);
    }
    call.decline?.();
    this.hangUp();
  }

  hangUp() {
    this.wait = null;
    if (this.back) {
      Object.assign(this, this.back);
      this.back = null;
      this.show(this.screen, true);
    } else this.close();
  }

  /** Keep something that was said to you. */
  note(from, text) {
    if (text) this.g.social.note?.(from, text);
  }

  // ---------------------------------------------------------------- moving about the phone
  toggle() {
    if (this.open) this.close();
    else {
      this.stack = [];
      this.show('home');
    }
    this.g.audio.blip?.(this.open);
  }

  close() {
    this.open = false;
    this.screen = 'home';
    this.wait = null;
    this.el.classList.remove('on', 'ringing');
  }

  show(screen, keep = false) {
    this.open = true;
    this.screen = screen;
    if (!keep) this.sel = 0;
    this.el.classList.add('on');
    this.el.classList.toggle('ringing', screen === 'incoming');
    this.render();
  }

  go(screen) {
    this.stack.push({ screen: this.screen, sel: this.sel });
    this.show(screen);
  }

  goBack() {
    const was = this.stack.pop();
    if (!was) return this.close();
    this.show(was.screen, true);
    this.sel = was.sel;
    this.render();
  }

  key(e) {
    const g = this.g, code = e.code;
    if (e.metaKey || e.ctrlKey || g.state !== 'play') return;
    const mine = code === 'KeyN' || (this.open && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'NumpadEnter', 'Backspace'].includes(code));
    if (!mine) return;
    e.stopPropagation();
    e.preventDefault();
    if (e.repeat && code !== 'ArrowUp' && code !== 'ArrowDown') return;
    if (!this.can) return;
    if (code === 'KeyN') return this.incoming ? this.pickUp() : this.toggle();
    if (this.screen === 'incoming') {
      if (code === 'Enter' || code === 'NumpadEnter') this.pickUp();
      else if (code === 'Backspace') this.refuse(false);
      return;
    }
    if (code === 'Backspace' || code === 'ArrowLeft') return this.screen === 'talk' || this.screen === 'calling' ? this.hangUp() : this.goBack();
    const n = this.rows.length;
    if (code === 'ArrowUp' && n) this.sel = (this.sel - 1 + n) % n;
    else if (code === 'ArrowDown' && n) this.sel = (this.sel + 1) % n;
    else if (code === 'Enter' || code === 'NumpadEnter' || code === 'ArrowRight') return this.choose();
    g.audio.blip?.();
    this.render();
  }

  choose() {
    if (this.screen === 'talk' || this.screen === 'result') return this.hangUp();
    const row = this.rows[this.sel];
    if (!row || row.off || !row.go) return;
    this.g.audio.blip?.(true);
    row.go();
  }

  // ---------------------------------------------------------------- what is on each screen
  /** Everyone you could ring: family, the friends you have met, and whoever you are with. */
  contacts() {
    const S = this.g.social, seen = new Set(), list = [];
    for (const s of S.people) {
      if (seen.has(s.name)) continue;
      const partner = S.partner === s.name;
      if (!s.role && !partner) continue; // people at the club you are not with have not given you a number
      if (s.role === 'partner' && !partner) continue;
      if (s.role === 'friend' && !(S.stage[s.name] > 0)) continue; // a friend has to be met first; family you already know
      seen.add(s.name);
      list.push(partner ? S.who(s.name, 'partner') : s);
    }
    return list;
  }

  relation(s) {
    const S = this.g.social;
    if (S.partner === s.name) return S.married === s.name ? 'Your wife' : 'Your girlfriend';
    return ROLE[s.role] || '';
  }

  status(s) {
    const g = this.g, S = g.social, h = g.sky.hours;
    if (g.crew.has(s.person)) return 'With you';
    if (this.coming.some((c) => c.s === s)) return 'On the way';
    if (h >= 0.5 && h < 6.5) return 'Asleep';
    if (S.hasJob?.(s.name)) return 'Has work for you';
    return s.role === 'friend' ? 'About town' : 'At the house';
  }

  build() {
    const g = this.g, S = g.social, P = g.world.places, here = g.player.pos;
    this.card = this.screen === 'talk' || this.screen === 'result' || this.screen === 'calling' || this.screen === 'incoming' ? this.card : null;
    const hint = (keys) => keys.map(([k, t]) => `<span><kbd>${k}</kbd> ${t}</span>`).join('');
    const nav = hint([['↑↓', 'Move'], ['Enter', 'Choose'], ['⌫', 'Back']]);
    switch (this.screen) {
      case 'home':
        return {
          title: 'Phone', foot: hint([['↑↓', 'Move'], ['Enter', 'Choose'], ['N', 'Put away']]),
          rows: [
            { label: 'Contacts', sub: 'Family, friends, whoever you are with', go: () => this.go('contacts') },
            { label: 'Taxi', sub: 'Anywhere in Meridian or Marisol', go: () => this.go('taxi') },
            { label: 'Mechanic', sub: 'Have something of yours brought to you', go: () => this.go('mechanic') },
            { label: 'Messages', sub: 'What people have said to you', right: String(S.log.length || ''), go: () => this.go('messages') },
            { label: 'Missions', sub: 'Play again what you have passed, for a medal', right: String(g.medals?.list().length || ''), go: () => this.go('missions') },
            ...(this.missed.length ? [{ label: 'Missed calls', sub: 'Ring them back', right: String(this.missed.length), go: () => this.go('missed') }] : []),
          ],
        };
      case 'contacts': {
        const rows = this.contacts().map((s) => ({
          label: s.name === 'Mum' ? 'Mum' : s.name, sub: `${this.relation(s)} · ${this.status(s)}`,
          right: s.name in S.standing ? String(Math.round(S.standing[s.name])) : S.partner === s.name ? String(Math.round(S.bond[s.name] || 0)) : '',
          go: () => { this.person = s; this.go('person'); },
        }));
        return { title: 'Contacts', foot: nav, rows, none: 'Nobody yet. Talk to people and they will give you a number.' };
      }
      case 'person': {
        const s = this.person, friend = s.name in S.standing, partner = S.partner === s.name;
        this.card = {
          title: s.name === 'Mum' ? 'Mum' : s.name, who: `${this.relation(s)} · ${this.status(s)}`,
          bar: friend ? ['Standing', S.standing[s.name]] : partner ? ['Bond', S.bond[s.name] || 0] : null,
        };
        return {
          title: 'Contacts', foot: nav,
          rows: [
            { label: `Call ${s.name === 'Mum' ? 'Mum' : s.name}`, sub: friend ? 'Ask them to come to you' : partner ? 'Ask her out' : 'Say hello', go: () => this.call(s) },
            ...(friend && S.hasJob?.(s.name) ? [{ label: 'Ask about the job', sub: 'They come along and it starts now', go: () => { if (S.offer(s.name)) this.close(); } }] : []),
          ],
        };
      }
      case 'taxi': {
        const wanted = g.heat.level > 0, riding = !!g.vehicle;
        const rows = this.ranks().map((d) => {
          const far = flat(here, d.at), fare = Math.round(8 + far * 0.035);
          return { label: d.name, sub: far < 30 ? 'You are here' : `${Math.round(far)} m`, right: far < 30 ? '' : money(fare), off: far < 30, go: () => this.ride(d, fare, far) };
        });
        return { title: 'Taxi', foot: nav, rows, none: wanted ? 'No driver will come while the police are after you.' : riding ? 'Get out of what you are in first.' : null, block: wanted || riding };
      }
      case 'mechanic': {
        const rows = this.garage().map((v) => ({
          label: v.name, sub: `${Math.round(flat(here, v.it.pos))} m away`, right: money(v.fee), go: () => this.deliver(v),
        }));
        return { title: 'Mechanic', foot: nav, rows, none: g.heat.level >= 2 ? 'The mechanic will not drive into that.' : 'Everything you own is already here.', block: g.heat.level >= 2 };
      }
      case 'missions': {
        const M = g.medals, busy = !!g.jobs.active || g.heat.level > 0;
        const rows = (M ? M.list() : []).map((e) => ({ label: e.name, sub: `${e.kind} · ${M.label(e.rec)}`, right: e.rec ? ['', 'B', 'S', 'G'][e.rec.m] : '', go: () => { if (g.jobs.replay(e)) this.close(); } }));
        return { title: 'Missions', foot: nav, rows, none: busy ? 'Finish what you are doing, and lose the police, first.' : 'Nothing passed yet. The violet light starts the story.', block: busy };
      }
      case 'messages':
        return { title: 'Messages', foot: hint([['↑↓', 'Move'], ['⌫', 'Back']]), rows: S.log.map((m) => ({ label: m.from, sub: m.text, right: `D${m.day} ${fmtTime(m.hours)}` })), none: 'Nothing yet.' };
      case 'missed':
        return {
          title: 'Missed calls', foot: nav, none: 'None.',
          rows: this.missed.map((c, i) => ({ label: c.from, sub: 'Ring back', go: () => { this.missed.splice(i, 1); this.stack = []; this.incoming = c; this.back = null; this.pickUp(); } })),
        };
      case 'incoming':
        this.card = { title: this.incoming.from, who: 'Incoming call' };
        return { title: 'Phone', foot: hint([['Enter', 'Answer'], ['⌫', 'Decline']]), rows: [] };
      case 'calling':
        return { title: 'Calling', foot: hint([['⌫', 'Hang up']]), rows: [] };
      default:
        return { title: this.card?.title ? 'Phone' : 'Phone', foot: hint([['Enter', 'Done']]), rows: [] };
    }
  }

  render() {
    const view = this.build(), rows = (this.rows = view.block ? [] : view.rows || []);
    this.sel = Math.min(this.sel, Math.max(0, rows.length - 1));
    this.titleEl.textContent = view.title;
    this.foot.innerHTML = view.foot;
    const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    let html = '';
    const c = this.card;
    if (c) {
      html += `<div class="phone-card"><h4>${esc(c.title)}</h4>${c.who ? `<div class="who">${esc(c.who)}</div>` : ''}${c.text ? `<p>${esc(c.text)}</p>` : ''}`;
      if (c.bar) html += `<div class="bar">${esc(c.bar[0])}<i><b style="width:${Math.round(c.bar[1])}%"></b></i></div>`;
      html += '</div>';
    }
    if (!rows.length && view.none) html += `<div class="phone-none">${esc(view.none)}</div>`;
    // a window of rows round the one that is picked
    const first = Math.max(0, Math.min(this.sel - Math.floor(ROWS / 2), rows.length - (c ? 3 : ROWS)));
    const shown = rows.slice(first, first + (c ? 3 : ROWS));
    if (shown.length) {
      html += '<ul class="phone-list">' + shown.map((r, k) => {
        const i = first + k;
        return `<li data-i="${i}" class="${i === this.sel ? 'sel' : ''}${r.off ? ' off' : ''}"><span>${esc(r.label)}</span>${r.right ? `<em>${esc(r.right)}</em>` : ''}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</li>`;
      }).join('') + '</ul>';
    }
    this.body.innerHTML = html;
  }

  // ---------------------------------------------------------------- calling people
  call(s) {
    const g = this.g, name = s.name === 'Mum' ? 'Mum' : s.name;
    this.card = { title: name, who: 'Calling…' };
    this.show('calling');
    g.audio.ring?.();
    this.wait = {
      t: 1.8,
      then: () => {
        const a = g.social.answer(s);
        this.card = { title: name, who: a.ok ? 'On the line' : a.chat ? 'On the line' : 'No luck', text: a.text };
        if (a.ok || a.chat) this.note(g.social.title(s.name), a.text);
        if (a.ok) this.coming.push({ s, t: this.r.range(5, 9) });
        this.show('result');
        this.wait = { t: 3.6, then: () => this.hangUpTo('contacts') };
      },
    };
  }

  hangUpTo() {
    this.wait = null;
    this.stack = [{ screen: 'home', sel: 0 }];
    this.show('contacts');
  }

  // ---------------------------------------------------------------- the taxi
  /** Everywhere a cab will go: the named places, then any pins on the map that are not already on the list. */
  ranks() {
    const g = this.g, P = g.world.places, ph = g.world.physics, out = [];
    for (const [name, key, off] of RANKS) {
      if (!P[key]) continue;
      const p = P[key].pos || P[key];
      out.push({ name, at: off ? new THREE.Vector3(p.x + off[0], p.y, p.z + off[1]) : p, y: p.y });
    }
    for (const [name, x, z] of g.world.pins || []) {
      const short = name.toLowerCase().split(/[ ,]/)[0];
      if (out.some((d) => d.name.toLowerCase().includes(short))) continue;
      const y = ph.groundAt(x, z, ph.h(x, z) + 1.5, 0.6);
      if (ph.h(x, z) < SEA + 0.3 || ph.query(x - 0.6, z - 0.6, x + 0.6, z + 0.6).some((b) => b.y0 < y + 1.7 && b.y1 > y + 0.5)) continue;
      out.push({ name, at: new THREE.Vector3(x, y, z), y });
    }
    return out;
  }

  ride(d, fare, far) {
    const g = this.g, L = g.life;
    if (L.money < fare) return g.hud.toast(`The fare is ${money(fare)}. You are ${money(fare - L.money)} short.`);
    this.close();
    L.scene('Taxi', `${d.name} · ${money(fare)}`, Math.min(1.5, far / 2500), () => {
      L.money -= fare;
      g.player.teleport(d.at.x, d.at.z, g.player.yaw, d.y);
      g.rig.snap(g.focus());
    });
  }

  // ---------------------------------------------------------------- the mechanic
  /** What you own that is not where you are. */
  garage() {
    const g = this.g, F = g.fleet, here = g.player.pos, out = [];
    if (g.heat.level >= 2) return out;
    for (const c of F.cars) if (c.owned && !c.wrecked && !(c.burn > 0) && c !== g.vehicle && flat(here, c.pos) > 25) out.push({ it: c, name: c.name, kind: c.style === 'bike' ? 'bike' : 'car', fee: c.style === 'bike' ? 40 : 60 });
    for (const r of F.rides || []) if (r !== g.vehicle && !r.wrecked && flat(here, r.pos) > 30) out.push({ it: r, name: r.name, kind: r.kind, fee: r.kind === 'boat' ? 150 : 300 });
    return out;
  }

  /** Open ground near you with `room` metres clear all round, between `min` and `max` metres off. */
  ground(min, max, room) {
    const g = this.g, P = g.player.pos, ph = g.world.physics;
    for (let k = 0; k < 40; k++) {
      const a = k * 2.4, R = min + ((max - min) * (k % 8)) / 7, x = P.x + Math.cos(a) * R, z = P.z + Math.sin(a) * R;
      if (ph.h(x, z) < SEA + 0.4) continue;
      const y = ph.groundAt(x, z, P.y + 0.6, 0.6);
      if (Math.abs(y - P.y) > 0.8) continue;
      if (ph.query(x - room, z - room, x + room, z + room).some((b) => b.y0 < y + 2.2 && b.y1 > y + 0.3)) continue;
      return { x, z, yaw: Math.atan2(P.x - x, P.z - z) + Math.PI / 2 };
    }
    return null;
  }

  /** The nearest water deep enough to float a boat. */
  water() {
    const g = this.g, P = g.player.pos, h = g.world.physics.h;
    for (let R = 8; R <= 260; R += 8) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * 6.283, x = P.x + Math.cos(a) * R, z = P.z + Math.sin(a) * R;
        if ([[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]].every(([dx, dz]) => h(x + dx, z + dz) < SEA - 0.75)) return { x, z, yaw: a + Math.PI / 2 };
      }
    }
    return null;
  }

  deliver(v) {
    const g = this.g, L = g.life;
    if (L.money < v.fee) return g.hud.toast(`The mechanic wants ${money(v.fee)}.`);
    let at = v.kind === 'boat' ? this.water() : v.kind === 'heli' ? this.ground(11, 28, 5) : this.ground(5, 14, 2.6);
    if (!at && v.kind !== 'boat' && v.kind !== 'heli') {
      // nowhere clear beside you: leave it at the nearest crossroads instead
      const n = g.heat.nearest(g.player.pos.x, g.player.pos.z);
      at = { x: n.x + 3, z: n.z + 3, yaw: 0 };
    }
    if (!at) return g.hud.toast(v.kind === 'boat' ? 'There is no water near enough to bring a boat to.' : 'There is no room to set it down here.');
    this.close();
    const where = v.kind === 'boat' ? 'on the water nearest you' : v.kind === 'heli' ? 'set down close by' : 'parked beside you';
    L.scene('The mechanic', `Your ${v.name}, ${where} · ${money(v.fee)}`, 0.3, () => {
      L.money -= v.fee;
      const it = v.it;
      if (it.kind) {
        const home = it.home;
        it.home = at;
        it.reset();
        it.home = home;
      } else {
        it.pos.set(at.x, 0, at.z);
        it.yaw = at.yaw;
        it.vx = it.vz = it.spin = 0;
        it.place();
      }
    });
  }

  // ---------------------------------------------------------------- every frame
  update(dt, t, input) {
    const g = this.g;
    this.can = !!input;
    // people who said they were coming, arrive
    for (let i = this.coming.length - 1; i >= 0; i--) {
      const c = this.coming[i];
      if (!input || (c.t -= dt) > 0) continue;
      this.coming.splice(i, 1);
      g.social.summon(c.s);
    }
    if (this.incoming) {
      if ((this.ringT -= dt) <= 0) { this.ringT = 2.2; g.audio.ring?.(); }
      if (input && (this.incoming.t -= dt) <= 0) this.refuse(true);
    } else if (this.queue.length && !this.engaged && input) this.take(this.queue.shift());
    if (this.wait && (this.wait.t -= dt) <= 0) {
      const then = this.wait.then;
      this.wait = null;
      then();
    }
    if (!this.open) return;
    const clock = fmtTime(g.sky.hours);
    if (clock !== this.clock) {
      this.clock = clock;
      this.timeEl.textContent = clock;
      if (this.screen === 'contacts' || this.screen === 'taxi' || this.screen === 'mechanic') this.render();
    }
  }
}
