import * as THREE from 'three';
import { clearNear, beacon, money, clock } from './streetdriver.js';
import { streetPanel } from './streethud.js';
import { clamp, rng } from '../core/util.js';

const YOU = 'you';
// each gang is told apart by the bodies its people wear, the ring at their feet and its colour on the map
const GANGS = {
  redline: { name: 'Redline Crew', color: '#ff4d5e', models: ['Male_Adult_18'], bounty: 5000 },
  lowtide: { name: 'Low Tide', color: '#b06cff', models: ['Male_Adult_10', 'Male_Adult_12'], bounty: 5000 },
  coral: { name: 'Coral Court', color: '#ff5fb0', models: ['Male_Adult_01'], bounty: 7000 },
};
const MINE = '#6fe08a';
// the ground they hold: where it is, what it is called, what it pays a day
const PATCHES = [
  ['pitch', 'Eastside Pitch', 'redline', 325, 215, 600], ['steps', 'Galleria Steps', 'redline', 276, -65, 800],
  ['blocks', 'Eastside Blocks', 'redline', 325, 65, 500], ['east', 'Harbor East', 'redline', 195, 195, 500],
  ['market', 'Harbor Market', 'lowtide', -65, 228, 700], ['row', 'Harbor Row', 'lowtide', 45, 190, 700],
  ['flats', 'Dockside Flats', 'lowtide', -195, 195, 500], ['west', 'Westwood South', 'lowtide', -325, 195, 400],
  ['parade', 'Coral Parade', 'coral', -1352, 60, 900], ['village', 'The Village', 'coral', -1145, 195, 600],
  ['quay', 'Quay Shops', 'coral', -1015, 195, 600], ['marina', 'Marina Quay', 'coral', -1062, 284, 800],
];
const WAVES = [3, 4, 5], NEAR = 95, GONE = 135, HOLD = 70;

/**
 * Who holds which corner. Three gangs keep patches of the two cities; their people stand about on
 * them, a patch is taken by starting a fight there and outlasting what they send, and a patch that
 * is yours pays, shows your colour, and now and then has to be defended.
 */
export class Gangs {
  constructor(game) {
    this.g = game;
    this.r = rng(8128);
    this.gangs = Object.fromEntries(Object.entries(GANGS).map(([id, G]) => [id, { id, ...G, dead: false, grudge: 0 }]));
    this.patches = PATCHES.map(([id, name, gang, x, z, pay]) => ({ id, name, home: gang, owner: gang, x, z, pay, till: 0, tag: 'turf:' + id, out: false }));
    this.war = null; // a fight for somebody else's patch
    this.raid = null; // a fight for one of yours
    this.nextRaid = 300;
    this.clockH = null;
    this.tick = 0;
    this.ready = false;
    this.sheet = false;
    this.inside = null;
    game.saves.push({ key: 'gangs', get: () => this.store(), set: (d) => this.restore(d) });
  }

  /** Everything that needs the finished world: clear ground to stand on, the things to use, the marks. */
  setup() {
    const g = this.g, w = g.world;
    this.ready = true;
    this.panel = streetPanel(g);
    this.tagEl = document.createElement('div');
    this.tagEl.className = 'turf-tag';
    this.tagEl.innerHTML = '<i></i><b></b><span></span>';
    g.hud.root.insertBefore(this.tagEl, g.hud.root.querySelector('.sheet')); // under the help and map sheets
    this.flag = beacon(w.scene, 0xff4d5e, 0.16);
    for (const p of this.patches) {
      p.at = clearNear(w, p.x, p.z, 16, 0.7) || new THREE.Vector3(p.x, w.physics.groundAt(p.x, p.z, 2), p.z);
      p.spots = [];
      for (let k = 0; k < 6; k++) {
        const s = clearNear(w, p.at.x, p.at.z, 9, 0.6, 7 + k * 13);
        if (s && s.distanceTo(p.at) > 1.6 && !p.spots.some((o) => o.distanceTo(s) < 1.3)) p.spots.push(s);
      }
      p.mark = { kind: 'dot', color: this.colour(p), pos: p.at };
      g.marks.splice(Math.max(0, g.marks.length - 2), 0, p.mark);
      (w.pins ||= []).push([p.name, p.at.x, p.at.z + 16]);
      w.spots.push({ pos: p.at, r: 2.4, when: () => !this.busyAt(p), label: () => this.label(p), act: () => this.use(p) });
    }
  }

  colour(p) {
    return p.owner === YOU ? MINE : this.gangs[p.owner].color;
  }

  held(who) {
    return this.patches.filter((p) => p.owner === who);
  }

  busyAt(p) {
    return (this.war && this.war.p === p) || (this.raid && this.raid.p === p);
  }

  label(p) {
    if (p.owner !== YOU) return `Take ${p.name} from ${this.gangs[p.owner].name}`;
    const t = Math.floor(p.till);
    return t >= 1 ? `Collect ${money(t)} from ${p.name}` : `${p.name} is yours · pays ${money(p.pay)} a day`;
  }

  use(p) {
    const g = this.g;
    if (p.owner !== YOU) return this.startWar(p);
    const t = Math.floor(p.till);
    if (t < 1) return g.hud.toast(`Nothing to collect yet. ${p.name} pays ${money(p.pay)} a day.`);
    p.till -= t;
    g.life.money += t;
    g.audio.chime();
    g.hud.toast(`+ ${money(t)} from ${p.name}`);
  }

  // ---------------------------------------------------------------- people on the corner
  /** Put somebody on a patch. hostile: they come at you; otherwise they stand about. */
  member(p, at, hostile, weapon = 'pistol', hp = 100) {
    const g = this.g, mine = p.owner === YOU && !hostile, G = this.gangs[hostile && p.owner === YOU ? this.raid.gang : p.owner];
    const yaw = Math.atan2(p.at.x - at.x, p.at.z - at.z);
    return g.foes.spawn(at.x, at.y, at.z, yaw, {
      weapon, hp, calm: !hostile, tag: mine ? 'own:' + p.id : p.tag,
      ring: mine ? MINE : G.color, model: mine ? null : G.models[this.r.int(0, G.models.length - 1)],
    });
  }

  /** The few who stand about on a patch while you are near it. */
  populate(p) {
    const g = this.g, mine = p.owner === YOU, n = mine ? 2 : 3;
    // never many at once: the same few people are shared with everything else that needs somebody hostile
    if (p.out || g.foes.pool.thug.length < 7 || this.patches.filter((o) => o.out).length >= (g.jobs.active ? 1 : 2)) return;
    const angry = !mine && this.gangs[p.owner].grudge > 0;
    for (let k = 0; k < n && k < p.spots.length; k++) this.member(p, p.spots[k], angry, k === 2 && p.pay >= 700 ? 'smg' : 'pistol');
    p.out = true;
    p.seen = g.foes.count(p.tag);
  }

  withdraw(p) {
    this.g.foes.clear(p.tag);
    this.g.foes.clear('own:' + p.id);
    p.out = false;
  }

  /** Somewhere a short way off the patch for people to come in from. */
  edge(p) {
    const a = this.r() * 6.283, d = this.r.range(17, 30);
    return clearNear(this.g.world, p.at.x + Math.cos(a) * d, p.at.z + Math.sin(a) * d, 9, 0.6, this.r.int(0, 40));
  }

  /** Bodies are taken away quickly so the people they were can be used again. */
  sweep(tag) {
    for (const f of [...this.g.foes.list]) if (f.tag === tag && f.dead && f.gone > 6) this.g.foes.retire(f);
  }

  // ---------------------------------------------------------------- taking a patch
  /** quiet: started by a killing rather than by asking, so nothing is said if it cannot begin. */
  startWar(p, quiet = false) {
    const g = this.g, G = this.gangs[p.owner];
    if (this.war || this.raid) return quiet || g.hud.toast('One fight at a time.');
    if (g.jobs.active) return quiet || g.hud.toast('Finish the job you are on first.');
    for (const o of this.patches) if (o !== p && o.out) this.withdraw(o);
    G.grudge = 900;
    g.foes.rouse(p.tag);
    const here = g.foes.count(p.tag);
    this.war = { p, wave: 0, toSpawn: Math.max(0, WAVES[0] - here), spawnT: 0.4, pause: 0, away: 0 };
    p.out = true;
    g.hud.banner(`Taking ${p.name}`, `${G.name} will send three waves. Outlast them.`);
    g.npcs.alarm(p.at.x, p.at.z, 40);
  }

  endWar(won, why) {
    const g = this.g, W = this.war, p = W.p, G = this.gangs[p.owner];
    this.war = null;
    this.panel.hide('turf');
    this.flag.visible = false;
    this.withdraw(p);
    if (!won) return g.hud.toast(`${G.name} keep ${p.name}. ${why}`);
    this.give(p, YOU);
    g.life.money += p.pay;
    g.audio.chime(true);
    g.hud.banner(`${p.name} is yours`, `It pays ${money(p.pay)} a day · ${money(p.pay)} found on the corner`);
    this.reckon(G);
    if (this.nextRaid > 420) this.nextRaid = this.r.range(260, 420);
  }

  give(p, who) {
    p.owner = who;
    p.till = 0;
    p.mark.color = this.colour(p);
  }

  /** A gang that holds nothing is finished. */
  reckon(G) {
    const g = this.g;
    if (G.dead || this.held(G.id).length) return;
    G.dead = true;
    g.life.money += G.bounty;
    const all = Object.values(this.gangs).every((o) => o.dead);
    if (all) g.life.money += 20000;
    setTimeout(() => {
      g.hud.banner(all ? 'The streets are yours' : `${G.name} is finished`, all ? `Every corner in both cities · ${money(G.bounty + 20000)}` : `They hold nothing now · ${money(G.bounty)}`);
      g.audio.chime(true);
    }, 5200);
  }

  updateWar(dt) {
    const g = this.g, W = this.war, p = W.p, G = this.gangs[p.owner], P = g.player.pos;
    this.sweep(p.tag);
    if (g.combat.dead) return this.endWar(false, 'You went down.');
    const far = Math.hypot(P.x - p.at.x, P.z - p.at.z);
    W.away = far > HOLD ? W.away + dt : 0;
    if (W.away > 10) return this.endWar(false, 'You left the corner.');
    const alive = g.foes.count(p.tag);
    if (W.toSpawn > 0 && alive < 5 && (W.spawnT -= dt) <= 0) {
      W.spawnT = 0.9;
      const at = this.edge(p), heavy = W.wave > 0 && W.toSpawn % 3 === 0;
      if (at && this.member(p, at, true, heavy ? (W.wave > 1 ? 'rifle' : 'smg') : 'pistol', 95 + W.wave * 15)) W.toSpawn--;
    }
    if (!alive && !W.toSpawn) {
      if (W.wave >= WAVES.length - 1) return this.endWar(true);
      if ((W.pause += dt) > 3.2) {
        W.wave++;
        W.pause = 0;
        W.toSpawn = WAVES[W.wave];
        g.hud.toast(`${G.name}: more of them coming.`);
      }
    }
    this.flag.visible = true;
    this.flag.position.copy(p.at);
    this.panel.show('turf', `Taking ${p.name}`, W.away > 0 ? `Get back to the corner at ${p.name}, now` : alive + W.toSpawn ? `Kill the ${G.name}: ${alive + W.toSpawn} left. Stay on the corner` : 'Hold the corner: more are coming', `Wave ${W.wave + 1} of ${WAVES.length}`, '', p.at, p.name);
  }

  // ---------------------------------------------------------------- keeping a patch
  /** A gang comes for one of your patches. Pass an id to choose which; returns false if nobody can. */
  raidNow(id = null) {
    const g = this.g, mine = this.held(YOU), alive = Object.values(this.gangs).filter((G) => !G.dead);
    if (this.war || this.raid || !mine.length || !alive.length) return false;
    const p = (id && mine.find((o) => o.id === id)) || mine[this.r.int(0, mine.length - 1)];
    const G = this.gangs[p.home].dead ? alive[this.r.int(0, alive.length - 1)] : this.gangs[p.home];
    this.raid = { p, gang: G.id, t: 150, fight: false, toSpawn: 0, spawnT: 0, away: 0, blink: 0 };
    this.withdraw(p);
    p.out = true;
    const text = `${G.name} are hitting ${p.name}. Get there before they have it.`;
    if (!g.phone?.ring({ from: p.name, text })) g.hud.banner(`${p.name} is under attack`, `${G.name} want it back`);
    g.hud.toast(text);
    return true;
  }

  endRaid(held, why = '') {
    const g = this.g, R = this.raid, p = R.p, G = this.gangs[R.gang];
    this.raid = null;
    this.panel.hide('turf');
    this.flag.visible = false;
    g.foes.clear(p.tag);
    p.out = false;
    this.nextRaid = this.r.range(360, 600);
    if (held) {
      g.life.money += p.pay;
      g.audio.chime(true);
      return g.hud.banner(`${p.name} held`, `${G.name} ran · ${money(p.pay)}`);
    }
    this.give(p, G.id);
    g.hud.banner(`You lost ${p.name}`, `${G.name} have it. ${why}`);
  }

  updateRaid(dt) {
    const g = this.g, R = this.raid, p = R.p, G = this.gangs[R.gang], P = g.player.pos;
    this.sweep(p.tag);
    const far = Math.hypot(P.x - p.at.x, P.z - p.at.z);
    R.blink += dt;
    p.mark.color = Math.floor(R.blink * 2.5) % 2 ? G.color : MINE;
    this.flag.visible = true;
    this.flag.position.copy(p.at);
    if (!R.fight) {
      if ((R.t -= dt) <= 0) return this.endRaid(false, 'Nobody came.');
      if (far < 52 && !g.life.busy) {
        R.fight = true;
        R.toSpawn = 6;
      }
      return this.panel.show('turf', 'Your corner', `${G.name} are hitting your corner at ${p.name}: get there before the clock runs out`, `${clock(R.t)} left to get there`, '', p.at, p.name);
    }
    if (g.combat.dead) return this.endRaid(false, 'You went down.');
    R.away = far > HOLD ? R.away + dt : 0;
    if (R.away > 10) return this.endRaid(false, 'You left it to them.');
    const alive = g.foes.count(p.tag);
    if (R.toSpawn > 0 && alive < 5 && (R.spawnT -= dt) <= 0) {
      R.spawnT = 0.7;
      const at = this.edge(p);
      if (at && this.member(p, at, true, R.toSpawn % 3 === 0 ? 'smg' : 'pistol', 105)) R.toSpawn--;
    }
    if (!alive && !R.toSpawn) return this.endRaid(true);
    this.panel.show('turf', 'Your corner', R.away > 0 ? `Get back to ${p.name}, now` : `Kill the ${G.name} at ${p.name}: ${alive + R.toSpawn} left`, `Holding ${p.name}`, '', p.at, p.name);
  }

  // ---------------------------------------------------------------- every frame
  update(dt, t, input) {
    const g = this.g;
    if (!this.ready) {
      if (g.state !== 'play' || !g.marks) return;
      this.setup();
    }
    if (g.state !== 'play') return;
    // what your corners have earned since the last look, however the hours went by
    const now = g.sky.day * 24 + g.sky.hours, dh = this.clockH === null ? 0 : clamp(now - this.clockH, 0, 72);
    this.clockH = now;
    if (dh > 0) for (const p of this.patches) if (p.owner === YOU) p.till = Math.min(p.pay * 3, p.till + (p.pay * dh) / 24);
    for (const G of Object.values(this.gangs)) if (G.grudge > 0) G.grudge -= dt;
    this.drawSheet();
    if (this.war) return this.updateWar(dt);
    if (this.raid) this.updateRaid(dt);
    else if (this.held(YOU).length && !g.jobs.active && !g.heat.level && !g.life.busy && !g.combat.dead && (this.nextRaid -= dt) <= 0) {
      if (!this.raidNow()) this.nextRaid = 240;
    }
    if ((this.tick -= dt) > 0) return;
    this.tick = 0.4;
    const P = g.player.pos;
    let inside = null;
    for (const p of this.patches) {
      const d = Math.hypot(P.x - p.at.x, P.z - p.at.z);
      if (d < 48 && Math.abs(P.y - p.at.y) < 12) inside = p;
      // the small map only carries the corners within reach; the big one shows them all
      if (!this.raid || this.raid.p !== p) p.mark.pos = d < 520 ? p.at : null;
      if (this.busyAt(p)) continue;
      if (p.out && d > GONE) this.withdraw(p);
      else if (!p.out && d < NEAR && Math.abs(P.y - p.at.y) < 14) this.populate(p);
      if (!p.out || p.owner === YOU) continue;
      // one of theirs is dead on their own ground: that is a war
      this.sweep(p.tag);
      const left = g.foes.count(p.tag);
      if (left < p.seen) {
        p.seen = left;
        this.startWar(p, true);
      }
    }
    if (inside !== this.inside || (inside && this.tagOwner !== inside.owner)) {
      this.inside = inside;
      this.tagOwner = inside && inside.owner;
      this.tagEl.classList.toggle('on', !!inside);
      if (inside) {
        const mine = inside.owner === YOU, c = this.colour(inside);
        const dot = this.tagEl.querySelector('i');
        dot.style.background = c;
        dot.style.color = c;
        this.tagEl.querySelector('b').textContent = mine ? 'Your ground' : `${this.gangs[inside.owner].name} ground`;
        this.tagEl.querySelector('span').textContent = '· ' + inside.name;
      }
    }
  }

  /** When the big map is opened, shade every patch in its holder's colour and say who holds how much. */
  drawSheet() {
    const hud = this.g.hud, open = hud.el.map.classList.contains('on');
    if (open === this.sheet) return;
    this.sheet = open;
    if (!open) return;
    const c = hud.el.big, g = c.getContext('2d'), k = c.width / 2880, px = (x) => (x + 1600) * k, pz = (z) => (z + 1120) * k;
    for (const p of this.patches) {
      g.beginPath();
      g.arc(px(p.at.x), pz(p.at.z), 46 * k, 0, Math.PI * 2);
      g.globalAlpha = 0.34;
      g.fillStyle = this.colour(p);
      g.fill();
      g.globalAlpha = 0.95;
      g.lineWidth = 2.5;
      g.strokeStyle = this.colour(p);
      g.stroke();
    }
    g.globalAlpha = 1;
    const rows = [['Yours', MINE, this.held(YOU).length], ...Object.values(this.gangs).map((G) => [G.dead ? `${G.name} · finished` : G.name, G.color, this.held(G.id).length])];
    const x0 = 44, y0 = 84;
    g.fillStyle = 'rgba(8,12,24,0.72)';
    g.fillRect(x0 - 16, y0 - 46, 420, rows.length * 34 + 66);
    g.textAlign = 'left';
    g.font = '600 15px "Hanken Grotesk Variable", system-ui, sans-serif';
    g.fillStyle = 'rgba(243,238,230,0.6)';
    g.fillText('WHO HOLDS WHAT', x0, y0 - 18);
    g.font = '600 19px "Hanken Grotesk Variable", system-ui, sans-serif';
    rows.forEach(([name, col, n], i) => {
      const y = y0 + 14 + i * 34;
      g.fillStyle = col;
      g.beginPath();
      g.arc(x0 + 8, y - 6, 8, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(243,238,230,0.92)';
      g.fillText(`${name} · ${n} ${n === 1 ? 'patch' : 'patches'}`, x0 + 28, y);
    });
  }

  // ---------------------------------------------------------------- the saved game
  store() {
    return {
      own: Object.fromEntries(this.patches.map((p) => [p.id, p.owner])), till: Object.fromEntries(this.patches.map((p) => [p.id, Math.floor(p.till)])),
      dead: Object.fromEntries(Object.values(this.gangs).map((G) => [G.id, G.dead])), raid: Math.round(this.nextRaid),
    };
  }

  restore(d) {
    for (const p of this.patches) {
      if (d.own && d.own[p.id] && (d.own[p.id] === YOU || this.gangs[d.own[p.id]])) p.owner = d.own[p.id];
      p.till = (d.till && d.till[p.id]) || 0;
      if (p.mark) p.mark.color = this.colour(p);
    }
    for (const G of Object.values(this.gangs)) G.dead = !!(d.dead && d.dead[G.id]);
    this.nextRaid = d.raid || 300;
  }
}
