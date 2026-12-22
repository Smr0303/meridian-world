import './missions.css';

export const MEDALS = ['', 'Bronze', 'Silver', 'Gold'];
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * How well each mission went, and the cards that say so. While a mission runs it keeps the time
 * (scenes and fades do not count), the harm you took, and how many shots you fired and how many
 * found somebody. A pass earns a medal from those against the mission's `par` time; the best of
 * each is kept in the saved game. It also draws the big card for a pass or a failure, plays the
 * sting under it, and lists everything passed so far for the phone and the mission log to replay.
 */
export class Medals {
  constructor(game) {
    const g = (this.g = game);
    this.best = {}; // mission id → { m: 1..3, t: best seconds, n: times passed }
    this.run = null; // { j, t, hurt, shots, hits }
    this.firing = false;
    this.struck = false;
    this.count = null; // the cash on the card, counting up: { from, to, t0, len }
    this.cardT = 0;

    // shots and hits: watched from outside the gun code, which belongs to the combat module
    const C = g.combat, H = g.hud;
    const fire = C.fire.bind(C);
    C.fire = (...a) => {
      const r = this.run;
      if (!r) return fire(...a);
      const before = C.mag;
      this.firing = true;
      this.struck = false;
      try { return fire(...a); } finally {
        this.firing = false;
        if (typeof before === 'number' && C.mag < before) {
          r.shots++;
          if (this.struck) r.hits++;
        }
      }
    };
    const mark = H.hitMark.bind(H);
    H.hitMark = (kill) => {
      const r = this.run;
      if (r) {
        if (this.firing) this.struck = true;
        else if (r.hits < r.shots) r.hits++; // a rocket or a grenade landing after it left your hand
      }
      return mark(kill);
    };
    const hurt = C.hurtPlayer.bind(C);
    C.hurtPlayer = (...a) => {
      const L = g.life, before = L.health + L.armor, out = hurt(...a);
      if (this.run) this.run.hurt += Math.max(0, before - L.health - L.armor);
      return out;
    };

    // the card
    const el = (this.el = document.createElement('div'));
    el.className = 'mcard';
    el.innerHTML = '<small class="kick"></small><h2 class="word"></h2><h3 class="name"></h3><div class="cash"></div>'
      + '<div class="medal"><i></i><b></b></div><p class="stats"></p><p class="why"></p><p class="again"></p>';
    g.hud.root.append(el);
    this.q = (s) => el.querySelector(s);

    // keys and help
    const help = document.createElement('div');
    help.innerHTML = '<h5>Missions</h5><ul><li><kbd>Space</kbd> or <kbd>Enter</kbd> skips a scene.</li><li><kbd>Y</kbd> after a mission fails: try again from the last checkpoint, with full health.</li><li>Each pass earns a medal for time, harm taken and aim. Phone (<kbd>N</kbd>) → Missions, or the log (<kbd>J</kbd>), replays anything you have passed.</li></ul>';
    g.hud.root.querySelector('.help-grid')?.append(help);
    g.saves.push({ key: 'medals', get: () => ({ best: this.best }), set: (d) => { this.best = d.best || {}; } });
  }

  // ---------------------------------------------------------------- a run
  begin(j) {
    this.run = { j, t: 0, hurt: 0, shots: 0, hits: 0 };
  }

  end() {
    this.run = null;
  }

  update(dt) {
    const g = this.g, r = this.run;
    if (r && g.jobs.active === r.j && !g.life.busy) r.t += dt;
    if (this.count) {
      const c = this.count, k = Math.min(1, Math.max(0, (performance.now() - c.t0) / c.len)), e = 1 - (1 - k) ** 3;
      this.q('.cash').textContent = `+ ${money(c.from + (c.to - c.from) * e)}`;
      if (k >= 1) this.count = null;
    }
    // the card waits out a fade (the hospital, a restart) so it is still there to be read afterwards
    if (this.cardT > 0 && !g.life.busy && (this.cardT -= dt) <= 0) this.el.classList.remove('on');
  }

  /** A medal from 1 to 3 for this run, and the figures behind it. */
  grade(j, r) {
    const marks = [];
    if (j.par) marks.push(r.t <= j.par ? 3 : r.t <= j.par * 1.5 ? 2 : 1);
    marks.push(r.hurt <= 20 ? 3 : r.hurt <= 60 ? 2 : 1);
    const aimed = r.shots >= 8;
    if (aimed) { const a = r.hits / r.shots; marks.push(a >= 0.5 ? 3 : a >= 0.3 ? 2 : 1); }
    const avg = marks.reduce((s, m) => s + m, 0) / marks.length;
    return { medal: avg >= 2.6 ? 3 : avg >= 1.6 ? 2 : 1, aim: aimed ? Math.round((r.hits / r.shots) * 100) : null };
  }

  /** A mission is passed: grade it, keep the best, show the card. */
  finish(j, { pay = 0, replay = false } = {}) {
    const r = this.run || { j, t: 0, hurt: 0, shots: 0, hits: 0 };
    this.run = null;
    const { medal, aim } = this.grade(j, r);
    const id = j.id || j.name, was = this.best[id];
    const rec = (this.best[id] = { m: Math.max(medal, was?.m || 0), t: Math.min(r.t, was?.t ?? Infinity), n: (was?.n || 0) + 1 });
    const better = !!was && medal > was.m;
    const stats = [clock(r.t) + (j.par ? ` · par ${clock(j.par)}` : ''), `harm ${Math.round(r.hurt)}`, ...(aim !== null ? [`aim ${aim}%`] : [])];
    this.card({
      kick: replay ? `Replay · ${this.g.guide?.kicker?.(j) || ''}`.replace(/ · $/, '') : this.g.guide?.kicker?.(j) || '',
      word: j.passed || (j.story ? 'Chapter closed' : String(j.id).startsWith('heist-') ? 'Score banked' : 'Paid in full'),
      name: j.name, cash: pay, medal, stats: stats.join('  ·  '),
      why: better ? `Better than your ${MEDALS[was.m].toLowerCase()} last time` : was && was.m > medal ? `Your best is still ${MEDALS[was.m].toLowerCase()}` : '',
      hold: 3.9,
    });
    this.sting(medal);
    return { medal, rec };
  }

  /** The card for a failure: what went wrong, and how to go again. */
  failed(j, why, again, retry) {
    this.run = null;
    this.card({
      kick: 'Mission failed', word: 'Called off', name: j.name, cash: 0, medal: 0, stats: '', why,
      again: retry ? `<kbd>Y</kbd> Try again from ${retry === 'checkpoint' ? 'the checkpoint' : 'the start'}${again ? `<span>${esc(again)}</span>` : ''}` : esc(again || ''),
      hold: 7, bad: true,
    });
    this.sting(0);
  }

  card(o) {
    const el = this.el, q = this.q;
    q('.kick').textContent = o.kick || '';
    q('.word').textContent = o.word;
    q('.name').textContent = o.name || '';
    q('.cash').textContent = o.cash ? `+ ${money(0)}` : '';
    this.count = o.cash ? { from: 0, to: o.cash, t0: performance.now() + 350, len: 1300 } : null;
    const m = q('.medal');
    m.className = `medal m${o.medal || 0}`;
    q('.medal b').textContent = MEDALS[o.medal || 0];
    q('.stats').textContent = o.stats || '';
    q('.why').textContent = o.why || '';
    q('.again').innerHTML = o.again || '';
    el.classList.toggle('bad', !!o.bad);
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    this.cardT = o.hold;
  }

  /** A few bars of music under the card: rising to a held chord for a pass, falling for a failure. */
  sting(medal) {
    const A = this.g.audio, ctx = A.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + 0.03, out = ctx.createGain();
    out.gain.value = 0.55;
    out.connect(A.sfx || A.master);
    if (A.hall) { const h = ctx.createGain(); h.gain.value = 0.4; out.connect(h).connect(A.hall); }
    const note = (m, at, len, level, type = 'triangle', bright = 2600) => {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), v = ctx.createGain();
      o.type = type;
      o.frequency.value = 440 * 2 ** ((m - 69) / 12);
      f.type = 'lowpass';
      f.frequency.setValueAtTime(bright, at);
      f.frequency.exponentialRampToValueAtTime(Math.max(300, bright * 0.3), at + len);
      v.gain.setValueAtTime(0.0001, at);
      v.gain.exponentialRampToValueAtTime(level, at + 0.012);
      v.gain.exponentialRampToValueAtTime(0.0001, at + len);
      o.connect(f).connect(v).connect(out);
      o.start(at);
      o.stop(at + len + 0.05);
    };
    if (!medal) {
      note(64, t, 0.7, 0.1);
      note(60, t + 0.24, 0.8, 0.1);
      note(55, t + 0.5, 1.6, 0.11, 'sawtooth', 1200);
      note(31, t + 0.5, 1.8, 0.16, 'sine');
      return;
    }
    const root = 62; // D: a quick climb, then a held chord that reaches higher for a better medal
    [0, 4, 7, 11].forEach((s, i) => note(root + s, t + i * 0.09, 0.45, 0.08));
    const chord = medal === 3 ? [12, 16, 19, 23, 26] : medal === 2 ? [12, 16, 19, 23] : [7, 12, 16];
    chord.forEach((s) => note(root + s, t + 0.42, 2.1, 0.055, 'sawtooth', 3400));
    note(root - 12, t + 0.42, 2.0, 0.15, 'sine');
    note(root - 24, t + 0.42, 1.5, 0.1, 'sine');
    if (medal === 3) note(root + 31, t + 0.9, 1.6, 0.035, 'sine');
  }

  // ---------------------------------------------------------------- replays
  /** Everything passed so far, in the order the game offers it, with the best medal for each. */
  list() {
    const g = this.g, J = g.jobs, S = g.story, H = g.heists, out = [];
    if (S) S.list.forEach((j, i) => { if (i < S.chapter) out.push({ id: j.id, name: j.name, kind: `Chapter ${i + 1}`, j }); });
    if (H) for (const h of H.list) if (H.done[h.id]) h.ways.forEach((way) => out.push({ id: 'heist-' + h.id, name: h.name, kind: `Heist · ${way.label.split(',')[0]}`, h, way }));
    for (const j of J.list) if (J.done[j.id]) out.push({ id: j.id, name: j.name, kind: 'Paid job', j });
    // anything else run this session (new chains, side stories) that has been passed
    for (const j of J.known.values()) if (this.best[j.id] && !out.some((e) => e.id === j.id) && !String(j.id).startsWith('heist-') && j.at) out.push({ id: j.id, name: j.name, kind: j.title || 'Mission', j });
    for (const e of out) e.rec = this.best[e.id] || null;
    return out;
  }

  /** "Gold · 2:14" or "No medal yet". */
  label(rec) {
    return rec ? `${MEDALS[rec.m]} · best ${clock(rec.t)}` : 'No medal yet';
  }
}
