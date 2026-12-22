import * as THREE from 'three';
import './missions.css';
import { clamp, lerp, smoothstep } from '../core/util.js';

// the people who talk, each in a colour of their own; anyone else gets one picked from their name
const COLORS = { Ines: '#ffc23a', Noor: '#3fe0c8', Dario: '#ff7a6b', 'Detective Amadi': '#8fb4ff', Kai: '#9be37a', Odile: '#e3a6ff' };
const PALETTE = ['#f2a65a', '#7fd6c8', '#e58fb8', '#b6a4ff', '#a8d672', '#ffd479', '#8fc8ff'];
const _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** A line written as `Name: “text”` split into who says it and what is said. Narration has nobody. */
export function parseLine(line) {
  const m = /^([^:“”"]{1,42}):\s*([“"][\s\S]*)$/.exec(String(line));
  return m ? { who: m[1].trim(), text: m[2].trim() } : { who: '', text: String(line) };
}

/** The colour a speaker's name is written in. */
export function voiceColor(who) {
  if (COLORS[who]) return COLORS[who];
  let h = 0;
  for (const ch of who) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** How long a line stays on screen: long enough to read twice. */
const hold = (text) => clamp(1.3 + text.split(/\s+/).length * 0.3, 2.6, 6.4);

/**
 * Short scenes before and after a mission. Bars close in from above and below, the HUD steps back,
 * the camera cuts between a few shots (the place from outside, over your shoulder to whoever is
 * talking, the place the job is about), and what is said runs along the bottom with the speaker's
 * name in their colour. Space or Enter skips. While one plays the world keeps moving, but you cannot
 * act and cannot be hurt (`life.busy` is held), and nothing on the clock runs down.
 *
 * Intro lines come from `j.intro`, outro lines from `j.outro`; `j.shot` ({ at, look }) gives the
 * opening shot. An outro waits for a calm moment (out of the air, slow or on foot, no police); if
 * none comes soon it is said over live play instead, without the bars.
 */
export class Cutscene {
  constructor(game) {
    const g = (this.g = game);
    this.playing = null; // { j, kind, cuts, t, end, i, done }
    this.waiting = null; // an outro: { j, at, give }
    this.loose = null; // lines said over live play: { lines, i, t }
    const el = (this.el = document.createElement('div'));
    el.className = 'cut';
    el.innerHTML = '<div class="cut-bar top"></div><div class="cut-bar bottom"></div><div class="cut-title"><small></small><h2></h2></div>'
      + '<div class="cut-line"><b></b><p></p></div><div class="cut-skip"><kbd>Space</kbd> Skip</div>';
    g.hud.root.append(el);
    this.titleEl = el.querySelector('.cut-title');
    this.lineEl = el.querySelector('.cut-line');
    this.shownLine = -1;
    g.world.tick.push((dt) => this.frame(dt));
    addEventListener('keydown', (e) => this.key(e), true);
  }

  /** Is anything taking the screen right now? */
  get busy() {
    return !!this.playing;
  }

  key(e) {
    if (!this.playing || e.metaKey || e.ctrlKey) return;
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat && this.playing.t > 0.35) this.stop();
    }
  }

  // ---------------------------------------------------------------- playing a scene
  /**
   * Play the intro or outro of a mission. `done` runs when it ends or is skipped. Returns false
   * when there is nothing to say.
   */
  play(j, kind, done = null) {
    const g = this.g, raw = (kind === 'intro' ? j.intro : j.outro) || [];
    if (!raw.length) return false;
    if (this.playing) this.stop();
    const lines = raw.map(parseLine);
    const P = g.focus().pos.clone();
    const actor = kind === 'intro' ? g.story?.actorFor?.(j) || null : null;
    const S = actor ? new THREE.Vector3(actor.x, actor.y, actor.z) : null;
    // the place the job is about: the first step's mark, if it is somewhere else
    let T = null;
    try {
      const s = j.steps?.[g.jobs.step];
      const at = s && s.at && s.at(j);
      if (at && Math.hypot(at.x - P.x, at.z - P.z) > 28) T = at.clone();
    } catch { T = null; /* a step that cannot say where it is until it has begun: no shot of it */ }
    if (!T && j.shot?.look && Math.hypot(j.shot.look.x - P.x, j.shot.look.z - P.z) > 28) T = j.shot.look.clone();
    // turn to face whoever is talking
    if (actor && !g.vehicle && g.player.mode === 'foot') {
      const yaw = Math.atan2(S.x - P.x, S.z - P.z);
      g.player.yaw = yaw;
      g.player.root.rotation.set(0, yaw, 0);
      actor.yaw = Math.atan2(P.x - S.x, P.z - S.z);
      actor.c.root.rotation.set(0, actor.yaw, 0);
    }
    const cuts = [];
    let t = 0;
    const add = (shot, len, line = -1) => { cuts.push({ shot, t0: t, t1: t + len, line }); t += len; };
    if (kind === 'intro') {
      add(this.wide(j, P, S, T), 2.2);
      const order = [S ? 'two' : 'front', T ? 'place' : S ? 'reverse' : 'orbit', S ? 'reverse' : 'orbit', S ? 'two' : 'front'];
      lines.forEach((l, i) => add(this.shot(order[i % order.length], P, S, T, i), hold(l.text), i));
    } else {
      const order = ['front', 'orbit', 'crane'];
      lines.forEach((l, i) => add(this.shot(order[i % order.length], P, null, null, i), hold(l.text) + (i === lines.length - 1 ? 0.6 : 0), i));
    }
    this.playing = { j, kind, cuts, lines, t: 0, end: t, i: -1, done, actor, fov: g.camera.fov };
    this.shownLine = -1;
    g.life.busy = true;
    g.camHeld = 'cutscene';
    g.input.release?.();
    const kicker = kind === 'intro' ? g.guide?.kicker?.(j) || '' : 'Afterwards';
    this.titleEl.querySelector('small').textContent = kicker;
    this.titleEl.querySelector('h2').textContent = j.name || '';
    this.titleEl.classList.toggle('on', kind === 'intro');
    this.lineEl.classList.remove('on', 'loose');
    this.el.classList.add('on');
    g.hud.root.classList.add('cine');
    return true;
  }

  /** End the scene now, as if it had played out. */
  stop() {
    const p = this.playing, g = this.g;
    if (!p) return;
    this.playing = null;
    g.life.busy = false;
    if (g.camHeld === 'cutscene') g.camHeld = null;
    this.el.classList.remove('on');
    this.titleEl.classList.remove('on');
    this.lineEl.classList.remove('on');
    g.hud.root.classList.remove('cine');
    g.camera.fov = p.fov;
    g.camera.updateProjectionMatrix();
    g.rig.snap(g.focus());
    if (p.kind === 'intro') g.audio.chime(true); // the briefing card comes up
    p.done?.();
  }

  /** Called when a mission is over: its outro plays once things are calm. */
  queueOutro(j) {
    if (!j.outro?.length) return;
    this.waiting = { j, at: this.g.time + 3.8, give: this.g.time + 24 };
  }

  /** Is now a fair moment to take the controls away for a few seconds? */
  calm() {
    const g = this.g, v = g.vehicle;
    if (g.state !== 'play' || g.life.busy || g.combat.dead || g.heat.level || g.jobs.active || g.hud.sheetOpen || g.phone?.open) return false;
    if (!v) return g.player.mode === 'foot' || g.player.mode === 'seated';
    if (v === g.car) return v.kmh < 25;
    if (v === g.plane) return !v.airborne && v.v < 4;
    if (v.kind === 'heli') return !!v.landed;
    if (v.kind === 'boat') return Math.abs(v.speed || 0) < 6;
    return false;
  }

  // ---------------------------------------------------------------- every frame
  /** Runs from the jobs every frame, whatever else is going on. */
  update(dt) {
    const g = this.g, w = this.waiting;
    if (w && !this.playing) {
      if (g.jobs.active && g.jobs.active !== w.j) this.waiting = null; // something new has started: the moment has gone
      else if (g.time >= w.at && this.calm()) { this.waiting = null; this.play(w.j, 'outro'); }
      else if (g.time > w.give) { this.waiting = null; this.say(w.j.outro); }
    }
    if (this.loose) this.sayFrame(dt);
  }

  /** Lines said over live play, without the bars or the camera. */
  say(raw) {
    this.loose = { lines: raw.map(parseLine), i: -1, t: 0, next: 0 };
  }

  sayFrame(dt) {
    const L = this.loose;
    L.t += dt;
    if (L.t < L.next) return;
    L.i++;
    if (L.i >= L.lines.length) {
      this.loose = null;
      this.lineEl.classList.remove('on', 'loose');
      return;
    }
    const l = L.lines[L.i];
    L.next = L.t + hold(l.text);
    this.showLine(l, true);
  }

  showLine(l, loose = false) {
    const b = this.lineEl.querySelector('b');
    b.textContent = l.who;
    b.style.color = l.who ? voiceColor(l.who) : '';
    this.lineEl.querySelector('p').textContent = l.text;
    this.lineEl.classList.toggle('loose', loose);
    this.lineEl.classList.remove('on');
    void this.lineEl.offsetWidth;
    this.lineEl.classList.add('on');
  }

  /** Place the camera for this moment of the scene. Runs after the camera rig, just before drawing. */
  frame(dt) {
    const p = this.playing, g = this.g;
    if (!p) return;
    g.life.busy = true; // a fade that ends under us must not hand the controls back early
    p.t += Math.min(dt, 0.05) || 0;
    if (p.t >= p.end) return this.stop();
    const cut = p.cuts.find((c) => p.t < c.t1) || p.cuts[p.cuts.length - 1];
    if (cut.line !== this.shownLine) {
      this.shownLine = cut.line;
      if (cut.line >= 0) this.showLine(p.lines[cut.line]);
      if (cut.line >= 0) this.titleEl.classList.remove('on');
    }
    const u = clamp((p.t - cut.t0) / (cut.t1 - cut.t0), 0, 1);
    const cam = g.camera;
    cut.shot(u, cam);
    // keep the camera on the near side of anything solid between it and what it looks at
    this.clear(cam);
    cam.updateProjectionMatrix();
    if (!g.vehicle) g.player.root.visible = true; // seen from outside even if you play in first person
    if (p.actor) p.actor.c.update(dt, 0, 'walk');
  }

  clear(cam) {
    const ph = this.g.world.physics, from = this.look;
    if (!from) return;
    _d.subVectors(cam.position, from);
    const len = _d.length();
    if (len < 0.5) return;
    _d.divideScalar(len);
    const hit = ph.raycast(from.x, from.y, from.z, _d.x, _d.y, _d.z, len);
    if (hit < len - 0.3) cam.position.copy(from).addScaledVector(_d, Math.max(0.8, hit - 0.4));
    const floor = ph.groundAt(cam.position.x, cam.position.z, cam.position.y + 0.5, 0.6);
    if (cam.position.y < floor + 0.4) cam.position.y = floor + 0.4;
  }

  /** Point the camera from `pos` at `at`, with a lens of `fov` degrees. */
  aim(cam, pos, at, fov) {
    cam.position.copy(pos);
    this.look = (this.look || new THREE.Vector3()).copy(at);
    cam.lookAt(at);
    cam.fov = fov;
  }

  // ---------------------------------------------------------------- the shots
  /** The opening shot: the place, from outside, while the title is up. */
  wide(j, P, S, T) {
    const g = this.g;
    if (j.shot?.at && j.shot?.look) {
      const from = j.shot.at.clone(), to = j.shot.look.clone();
      return (u, cam) => this.aim(cam, _b.copy(from).lerp(to, smoothstep(0, 1, u) * 0.08), to, 42);
    }
    const mid = (S ? P.clone().add(S).multiplyScalar(0.5) : P.clone());
    // start near the side the camera is already on, so the cut reads as the same place, but from
    // whichever bearing has nothing solid between the camera and the people
    const c = g.camera.position, ph = g.world.physics, base = Math.atan2(c.z - mid.z, c.x - mid.x) + 0.5;
    let a0 = base;
    for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = base + k * 0.7, dx = Math.cos(a) * 19, dz = Math.sin(a) * 19, len = Math.hypot(dx, 8.5, dz);
      if (ph.raycast(mid.x, mid.y + 1.4, mid.z, dx / len, 7.1 / len, dz / len, len) >= len - 0.5) { a0 = a; break; }
    }
    return (u, cam) => {
      const a = a0 - u * 0.42, r = 19 - u * 3;
      _b.set(mid.x + Math.cos(a) * r, mid.y + 8.5 - u * 2.5, mid.z + Math.sin(a) * r);
      this.aim(cam, _b, _c.copy(mid).setY(mid.y + 1.4), 40);
    };
  }

  /** One of the shots used while people talk. */
  shot(kind, P0, S, T, i) {
    const g = this.g;
    const me = () => (this.playing?.kind === 'outro' ? g.focusPos : P0);
    const side = i % 2 ? -1 : 1;
    switch (kind) {
      case 'two': // over your shoulder, at whoever is talking
        return (u, cam) => {
          const P = me(), dx = S.x - P.x, dz = S.z - P.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d;
          _b.set(P.x - fx * 2.4 + fz * 0.75 * side, P.y + 1.72, P.z - fz * 2.4 - fx * 0.75 * side);
          _b.addScaledVector(_c.set(fx, 0, fz), u * 0.35);
          this.aim(cam, _b, _c.set(S.x, S.y + 1.55, S.z), 34);
        };
      case 'reverse': // over their shoulder, at you
        return (u, cam) => {
          const P = me(), dx = P.x - S.x, dz = P.z - S.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d;
          _b.set(S.x - fx * 2.2 - fz * 0.7 * side, S.y + 1.68, S.z - fz * 2.2 + fx * 0.7 * side);
          _b.addScaledVector(_c.set(fx, 0, fz), u * 0.3);
          this.aim(cam, _b, _c.set(P.x, P.y + 1.5, P.z), 34);
        };
      case 'place': // the place the job is about, from high on your side of it
        return (u, cam) => {
          const P = me(), dx = P.x - T.x, dz = P.z - T.z, d = Math.hypot(dx, dz) || 1;
          const back = Math.min(48, Math.max(22, d * 0.3)), fx = dx / d, fz = dz / d;
          _b.set(T.x + fx * back - fz * (8 - u * 16), T.y + 16 - u * 3, T.z + fz * back + fx * (8 - u * 16));
          this.aim(cam, _b, _c.set(T.x, T.y + 3, T.z), 44);
        };
      case 'front': // you, from in front
        return (u, cam) => {
          const P = me(), v = g.vehicle, yaw = v ? v.yaw ?? g.player.yaw : g.player.yaw;
          const fx = Math.sin(yaw), fz = Math.cos(yaw), r = v ? 9 - u * 1.5 : 3.6 - u * 0.6, up = v ? 2.6 : 1.6;
          _b.set(P.x + fx * r + fz * 0.9 * side, P.y + up, P.z + fz * r - fx * 0.9 * side);
          this.aim(cam, _b, _c.set(P.x, P.y + (v ? 1.2 : 1.45), P.z), v ? 46 : 36);
        };
      case 'orbit': // a slow turn round you
        return (u, cam) => {
          const P = me(), r = g.vehicle ? 13 : 6.5, a = i * 1.7 + u * 0.55;
          _b.set(P.x + Math.cos(a) * r, P.y + (g.vehicle ? 4 : 2.4), P.z + Math.sin(a) * r);
          this.aim(cam, _b, _c.set(P.x, P.y + 1.3, P.z), 42);
        };
      default: // 'crane': rising up and away
        return (u, cam) => {
          const P = me(), k = smoothstep(0, 1, u), a = i * 2.3;
          _b.set(P.x + Math.cos(a) * lerp(7, 15, k), P.y + lerp(2, 22, k), P.z + Math.sin(a) * lerp(7, 15, k));
          this.aim(cam, _b, _c.set(P.x, P.y + 1.2, P.z), 46);
        };
    }
  }
}
