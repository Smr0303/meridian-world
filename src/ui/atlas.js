import './atlas.css';
import * as L from '../world/layout.js';
import { heightAt, dryness } from '../world/terrain.js';

const SEA = L.SEA ?? -2.5;
const INK = '#0b1020', PAPER = '#f3eee6';
const UI = '"Hanken Grotesk Variable", system-ui, sans-serif', DISPLAY = '"Fraunces Variable", Georgia, serif';
const GROUPS = ['Missions', 'Places', 'Shops and services', 'Vehicles', 'People'];
const WORDS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const WINDS = { N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' };

// every kind of thing the map can show: its badge, its name in plain words, and how much it matters
const K = (id, group, label, color, glyph, pri, shape = 'circle', o = {}) => ({ id, group, label, color, glyph, pri, shape, ...o });
export const KINDS = [
  K('dest', '', 'Your destination', '#ffffff', 'flag', 0, 'circle', { rim: true, fixed: true }),
  K('goal', '', 'What the job wants next', '#ffb677', '', 1, 'diamond', { rim: true, fixed: true }),
  K('home', 'Places', 'Home', '#ffe9c4', 'house', 2, 'square', { rim: true }),
  K('story', 'Missions', 'Next story chapter', '#b48cff', 'star', 3, 'circle', { rim: true }),
  K('friendjob', 'Missions', 'A friend has work for you', '#ff9a5a', '!', 4),
  K('job', 'Missions', 'Paid jobs', '#ffc23a', 'J', 5),
  K('heist', 'Missions', 'Heists to plan', '#3fe0c8', 'vault', 5),
  K('race', 'Missions', 'Street races', '#ff7ad9', 'R', 6),
  K('duty', 'Missions', 'Work vehicles: police, ambulance, fire', '#49e0ff', 'W', 7),
  K('bank', 'Places', 'Bank', '#d9c27a', 'B', 6, 'square'),
  K('hospital', 'Places', 'Hospital', '#ffffff', 'cross', 6, 'square'),
  K('police', 'Places', 'Police station', '#6a9bff', 'shield', 6, 'square'),
  K('airport', 'Places', 'Airport', '#aab6c8', 'plane', 7, 'square'),
  K('station', 'Places', 'Skyline railway stations', '#ffb677', 'rail', 8, 'square'),
  K('sight', 'Places', 'Other places', '#c9d2dc', 'dot', 9, 'square'),
  K('guns', 'Shops and services', 'Gun shop', '#e2632a', 'G', 6, 'square'),
  K('paint', 'Shops and services', 'Paint shop: loses the police', '#8fe0a0', 'P', 7, 'square'),
  K('owned', 'Shops and services', 'Businesses you own', '#ffd76a', '$', 6, 'square'),
  K('forsale', 'Shops and services', 'Businesses for sale', '#4be08a', '$', 7, 'square'),
  K('food', 'Shops and services', 'Food and drink', '#f2d16b', 'F', 8, 'square'),
  K('clothes', 'Shops and services', 'Clothes', '#e9b8d0', 'C', 8, 'square'),
  K('dealer', 'Shops and services', 'Car dealer', '#9fd0ff', 'D', 8, 'square'),
  K('tuning', 'Shops and services', 'Tuning garage', '#ff8a5a', 'T', 8, 'square'),
  K('casino', 'Shops and services', 'Casino', '#ff5f7a', '7', 8, 'square'),
  K('club', 'Shops and services', 'Nightclub', '#ff5fb0', 'note', 8, 'square'),
  K('stay', 'Shops and services', 'A bed for the night', '#b7c4ff', 'Z', 9, 'square'),
  K('fun', 'Shops and services', 'Things to do', '#7fe3d2', '*', 9, 'square'),
  K('jeweller', 'Shops and services', 'Jeweller', '#f4e6a0', 'ring', 9, 'square'),
  K('car', 'Vehicles', 'Your cars and bikes', '#ff9a6a', 'car', 8, 'ring'),
  K('boat', 'Vehicles', 'Boats', '#8fd0ff', 'boat', 9, 'ring'),
  K('heli', 'Vehicles', 'Helicopters', '#c9a0ff', 'heli', 9, 'ring'),
  K('plane', 'Vehicles', 'Aircraft', '#7fd6c8', 'plane', 9, 'ring'),
  K('partner', 'People', 'Your partner', '#ff8fb0', 'heart', 7, 'ring'),
  K('family', 'People', 'Family', '#ffd9a8', 'person', 8, 'ring'),
  K('friend', 'People', 'Friends', '#9fe0ff', 'person', 8, 'ring'),
  K('turf', '', 'Gang ground', '#b06cff', 'area', 20, 'circle', { area: true }),
  K('law', '', 'Police after you', '#6a9bff', 'dot', 4, 'circle', { live: true }),
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.id, k]));
// what a number key in the map switches: 1–5 the groups of the list, 6 gang ground
const KEYED = [...GROUPS, 'turf'];

const fmt = (m) => (m < 995 ? `${Math.round(m / 5) * 5} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const wind = (dx, dz) => WORDS[((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8];
const pointOf = (v) => (v && typeof v.x === 'number' && typeof v.z === 'number' ? v : v && v.pos && typeof v.pos.x === 'number' ? v.pos : v && v.at && typeof v.at.x === 'number' ? v.at : null);
const dark = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 120;
};

/** Draw a glyph centred on the origin, to fit a badge of radius r. */
function glyph(g, name, r, ink) {
  g.fillStyle = g.strokeStyle = ink;
  g.lineWidth = Math.max(1.2, r * 0.2);
  g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  if (name.length === 1) {
    g.font = `800 ${Math.round(r * 1.32)}px ${UI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(name, 0, r * 0.09);
  } else if (name === 'house') {
    g.moveTo(-r * 0.74, -r * 0.02); g.lineTo(0, -r * 0.7); g.lineTo(r * 0.74, -r * 0.02); g.closePath(); g.fill();
    g.fillRect(-r * 0.48, -r * 0.06, r * 0.96, r * 0.66);
  } else if (name === 'star') {
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.32 : r * 0.74; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
    g.closePath(); g.fill();
  } else if (name === 'flag') {
    g.moveTo(-r * 0.36, r * 0.66); g.lineTo(-r * 0.36, -r * 0.66); g.stroke();
    g.beginPath(); g.moveTo(-r * 0.3, -r * 0.62); g.lineTo(r * 0.58, -r * 0.3); g.lineTo(-r * 0.3, r * 0.04); g.closePath(); g.fill();
  } else if (name === 'cross') {
    g.fillStyle = '#d92b20';
    g.fillRect(-r * 0.2, -r * 0.62, r * 0.4, r * 1.24); g.fillRect(-r * 0.62, -r * 0.2, r * 1.24, r * 0.4);
  } else if (name === 'shield') {
    g.moveTo(0, -r * 0.68); g.lineTo(r * 0.58, -r * 0.42); g.lineTo(r * 0.5, r * 0.2); g.lineTo(0, r * 0.7); g.lineTo(-r * 0.5, r * 0.2); g.lineTo(-r * 0.58, -r * 0.42); g.closePath(); g.fill();
  } else if (name === 'rail') {
    g.fillRect(-r * 0.46, -r * 0.62, r * 0.92, r * 0.94);
    g.fillStyle = INK === ink ? '#ffb677' : INK;
    g.fillRect(-r * 0.3, -r * 0.46, r * 0.6, r * 0.34);
    g.fillStyle = ink;
    g.fillRect(-r * 0.5, r * 0.44, r * 0.26, r * 0.22); g.fillRect(r * 0.24, r * 0.44, r * 0.26, r * 0.22);
  } else if (name === 'plane') {
    g.moveTo(0, -r * 0.72); g.lineTo(r * 0.16, -r * 0.12); g.lineTo(r * 0.72, r * 0.22); g.lineTo(r * 0.72, r * 0.38); g.lineTo(r * 0.16, r * 0.2); g.lineTo(r * 0.12, r * 0.52);
    g.lineTo(r * 0.3, r * 0.68); g.lineTo(-r * 0.3, r * 0.68); g.lineTo(-r * 0.12, r * 0.52); g.lineTo(-r * 0.16, r * 0.2); g.lineTo(-r * 0.72, r * 0.38); g.lineTo(-r * 0.72, r * 0.22); g.lineTo(-r * 0.16, -r * 0.12);
    g.closePath(); g.fill();
  } else if (name === 'dot') {
    g.arc(0, 0, r * 0.3, 0, 7); g.fill();
  } else if (name === 'note') {
    g.ellipse(-r * 0.22, r * 0.4, r * 0.3, r * 0.22, -0.3, 0, 7); g.fill();
    g.beginPath(); g.moveTo(r * 0.05, r * 0.4); g.lineTo(r * 0.05, -r * 0.62); g.lineTo(r * 0.5, -r * 0.4); g.stroke();
  } else if (name === 'ring') {
    g.arc(0, r * 0.14, r * 0.42, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(-r * 0.2, -r * 0.4); g.lineTo(0, -r * 0.7); g.lineTo(r * 0.2, -r * 0.4); g.closePath(); g.fill();
  } else if (name === 'vault') {
    g.arc(0, 0, r * 0.56, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(-r * 0.56, 0); g.lineTo(r * 0.56, 0); g.moveTo(0, -r * 0.56); g.lineTo(0, r * 0.56); g.stroke();
    g.beginPath(); g.arc(0, 0, r * 0.16, 0, 7); g.fill();
  } else if (name === 'car') {
    g.roundRect(-r * 0.7, -r * 0.05, r * 1.4, r * 0.42, r * 0.14); g.fill();
    g.beginPath(); g.moveTo(-r * 0.42, -r * 0.02); g.lineTo(-r * 0.24, -r * 0.42); g.lineTo(r * 0.3, -r * 0.42); g.lineTo(r * 0.5, -r * 0.02); g.closePath(); g.fill();
    g.beginPath(); g.arc(-r * 0.38, r * 0.42, r * 0.17, 0, 7); g.arc(r * 0.38, r * 0.42, r * 0.17, 0, 7); g.fill();
  } else if (name === 'boat') {
    g.moveTo(-r * 0.72, r * 0.16); g.lineTo(r * 0.72, r * 0.16); g.lineTo(r * 0.44, r * 0.56); g.lineTo(-r * 0.5, r * 0.56); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-r * 0.06, r * 0.04); g.lineTo(-r * 0.06, -r * 0.7); g.lineTo(r * 0.48, r * 0.04); g.closePath(); g.fill();
  } else if (name === 'heli') {
    g.moveTo(-r * 0.74, -r * 0.5); g.lineTo(r * 0.74, -r * 0.5); g.stroke();
    g.beginPath(); g.ellipse(-r * 0.12, r * 0.08, r * 0.46, r * 0.34, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(r * 0.2, r * 0.02); g.lineTo(r * 0.76, -r * 0.12); g.moveTo(-r * 0.12, -r * 0.26); g.lineTo(-r * 0.12, -r * 0.5); g.stroke();
  } else if (name === 'person') {
    g.arc(0, -r * 0.3, r * 0.3, 0, 7); g.fill();
    g.beginPath(); g.moveTo(-r * 0.56, r * 0.66); g.quadraticCurveTo(-r * 0.56, r * 0.08, 0, r * 0.08); g.quadraticCurveTo(r * 0.56, r * 0.08, r * 0.56, r * 0.66); g.closePath(); g.fill();
  } else if (name === 'heart') {
    g.moveTo(0, r * 0.62); g.bezierCurveTo(-r * 1.1, -r * 0.1, -r * 0.5, -r * 0.82, 0, -r * 0.28); g.bezierCurveTo(r * 0.5, -r * 0.82, r * 1.1, -r * 0.1, 0, r * 0.62); g.fill();
  }
}

/** A badge centred on (x, y): the same mark on both maps, in the legend and in the list. */
function badge(g, kind, x, y, r, dim = false) {
  const k = KIND[kind] || KIND.sight;
  g.save();
  g.translate(x, y);
  g.globalAlpha = dim ? 0.55 : 1;
  g.lineWidth = Math.max(1.4, r * 0.2);
  g.strokeStyle = INK;
  g.beginPath();
  if (k.shape === 'diamond') {
    g.rotate(Math.PI / 4);
    g.rect(-r * 0.74, -r * 0.74, r * 1.48, r * 1.48);
  } else if (k.shape === 'square') g.roundRect(-r, -r, r * 2, r * 2, r * 0.42);
  else g.arc(0, 0, r, 0, 7);
  if (k.area) {
    g.globalAlpha *= 0.4;
    g.fillStyle = k.color;
    g.fill();
    g.globalAlpha = dim ? 0.55 : 1;
    g.strokeStyle = k.color;
    g.stroke();
    g.restore();
    return;
  }
  const ring = k.shape === 'ring';
  g.fillStyle = ring ? INK : k.color;
  g.fill();
  g.strokeStyle = ring ? k.color : INK;
  g.stroke();
  if (k.glyph) glyph(g, k.glyph, r * (k.shape === 'square' ? 0.92 : 0.86), ring ? k.color : dark(k.color) ? PAPER : INK);
  g.restore();
}

/**
 * The map: one drawing of the world made from what the game knows (the ground, the roads, the
 * buildings), shown full-screen with M and as the round map in the corner, with a named badge for
 * everything worth going to, a list to choose from, and a route to whatever you choose.
 */
export class Atlas {
  constructor(game) {
    const g = (this.g = game), hud = g.hud;
    this.ready = false; // the world drawing is made on the first frame, once roads and buildings exist
    this.hidden = new Set(); // kinds switched off in the legend
    this.items = [];
    this.turf = [];
    this.dest = null; // { key, name, kind, x, z }
    this.route = null; // { pts: [[x, z], ...], length, straight }
    this.sel = null; // key of the row chosen in the list
    this.filter = '';
    this.typing = false;
    this.view = { cx: 0, cz: 0, s: 1 }; // the big map: centre in metres, and pixels to the metre
    this.isOpen = false;
    this.clock = { mini: 0, slow: 0, list: 0 };
    this.moved = new WeakMap(); // loose marks other systems add: only the ones that move are drawn
    this.labels = []; // name rectangles from the last drawing of the big map
    this.times = {};
    this.badges = {};

    // --- the full-screen map lives in the existing sheet; the old chart's canvas is hidden by the stylesheet
    const sheet = (this.sheet = hud.el.map);
    sheet.classList.add('atlas-on');
    const el = (this.el = document.createElement('div'));
    el.className = 'atlas';
    el.innerHTML = `
      <canvas class="atlas-map"></canvas>
      <aside class="atlas-legend"><h4>What the marks mean</h4><ul></ul></aside>
      <aside class="atlas-list">
        <div class="atlas-search"><small>Find</small><b></b><i>type a name ( / first if it starts with M )</i></div>
        <div class="atlas-rows"></div>
        <div class="atlas-card"></div>
      </aside>
      <div class="atlas-tip"></div>
      <div class="atlas-keys"><kbd>↑ ↓</kbd> choose <kbd>Enter</kbd> set as destination <kbd>drag</kbd> move <kbd>wheel</kbd> or <kbd>+ −</kbd> zoom <kbd>Home</kbd> you <kbd>End</kbd> everything <kbd>1–6</kbd> show or hide <kbd>right click</kbd> go anywhere <kbd>M</kbd> close</div>`;
    sheet.appendChild(el);
    this.canvas = el.querySelector('.atlas-map');
    this.ctx = this.canvas.getContext('2d');
    this.legendEl = el.querySelector('.atlas-legend ul');
    this.rowsEl = el.querySelector('.atlas-rows');
    this.cardEl = el.querySelector('.atlas-card');
    this.searchEl = el.querySelector('.atlas-search');
    this.tipEl = el.querySelector('.atlas-tip');
    this.mini = hud.el.mini.getContext('2d');

    // --- on the main screen: where your destination is, and which way the job wants you to go
    this.wayEl = document.createElement('div');
    this.wayEl.className = 'atlas-way';
    this.wayEl.innerHTML = '<i class="arr"></i><div><small>Destination</small><b></b><em></em></div>';
    hud.root.insertBefore(this.wayEl, hud.root.querySelector('.sheet'));
    this.obj = document.createElement('span');
    this.obj.className = 'atlas-obj';
    this.obj.innerHTML = '<i class="arr"></i><em></em>';
    hud.el.today.appendChild(this.obj);

    this.bind();
    g.saves.push({
      key: 'atlas',
      get: () => ({ off: [...this.hidden], dest: this.dest }),
      set: (d) => { this.hidden = new Set(d.off || []); this.dest = d.dest || null; this.route = null; this.legend(); },
    });
    if (new URLSearchParams(location.search).has('atlasnew')) this.hidden.clear();
  }

  // ---------------------------------------------------------------- the drawing of the world
  /** Sample the ground, collect the buildings and name the districts. Done once. */
  build() {
    const t0 = performance.now(), g = this.g, w = g.world, graph = g.graph;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const grow = (x, z) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; };
    for (const n of graph ? graph.nodes : []) grow(n.x, n.z);
    for (const v of Object.values(w.places)) { const p = pointOf(v); if (p) grow(p.x, p.z); }
    for (const [, x, z] of w.pins || []) grow(x, z);
    if (x0 === Infinity) grow(0, 0);
    // look coarsely for land round everything known, and take all of it in
    const reach = 1500, step = 50, sx0 = x0 - reach, sx1 = x1 + reach, sz0 = z0 - reach, sz1 = z1 + reach;
    for (let z = sz0; z <= sz1; z += step) for (let x = sx0; x <= sx1; x += step) if (heightAt(x, z) > SEA + 0.3) grow(x, z);
    const B = (this.B = { x0: x0 - 170, x1: x1 + 170, z0: z0 - 170, z1: z1 + 170 });
    const W = B.x1 - B.x0, H = B.z1 - B.z0;
    const c = (this.cell = Math.min(12, Math.max(4, Math.sqrt((W * H) / 420000))));
    const cols = Math.ceil(W / c), rows = Math.ceil(H / c), hs = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) hs[j * cols + i] = heightAt(B.x0 + (i + 0.5) * c, B.z0 + (j + 0.5) * c);
    const base = (this.base = document.createElement('canvas'));
    base.width = cols;
    base.height = rows;
    const bg = base.getContext('2d'), img = bg.createImageData(cols, rows), d = img.data, shade = 8.5 / (c * 1.414);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const ht = hs[j * cols + i], o = (j * cols + i) * 4;
        if (ht < SEA) {
          const k = ht > SEA - 2.5 ? 0.3 : ht > SEA - 6 ? 0.12 : 0;
          d[o] = 13 + 57 * k; d[o + 1] = 26 + 124 * k; d[o + 2] = 44 + 126 * k; d[o + 3] = 255;
          continue;
        }
        const up = i && j ? hs[(j - 1) * cols + i - 1] : ht, lit = Math.max(-1, Math.min(1, (up - ht) * -0.09 * shade));
        let r = 44, gg = 74, b = 79;
        if (ht < -0.3) { r = 122; gg = 116; b = 92; }
        else if (ht > 3) { const k = Math.min(1, ht / 200); r = 50 + k * 60; gg = 86 + k * 44; b = 74 + k * 34; }
        const dry = dryness(B.x0 + (i + 0.5) * c, B.z0 + (j + 0.5) * c);
        if (dry > 0 && ht >= -0.3) { const k = Math.min(1, ht / 70); r += (112 + k * 52 - r) * dry; gg += (92 + k * 4 - gg) * dry; b += (64 - k * 8 - b) * dry; }
        d[o] = r + lit * 26; d[o + 1] = gg + lit * 26; d[o + 2] = b + lit * 22; d[o + 3] = 255;
      }
    }
    bg.putImageData(img, 0, 0);

    // buildings: every collision box tall and broad enough to be one, each once, sorted into squares of ground
    const seen = new Set(), keys = new Set();
    this.blocks = new Map();
    this.nBuildings = 0;
    for (const arr of w.physics.cells.values()) {
      for (const b of arr) {
        if (seen.has(b)) continue;
        seen.add(b);
        const bw = b.x1 - b.x0, bd = b.z1 - b.z0;
        if (b.off || Math.min(bw, bd) < 3.6 || bw * bd < 26 || b.y1 < 2.6 || b.y1 - b.y0 < 0.25 || Math.max(bw, bd) > 400) continue;
        const key = `${Math.round(b.x0)},${Math.round(b.z0)},${Math.round(b.x1)},${Math.round(b.z1)}`;
        if (keys.has(key)) continue;
        keys.add(key);
        const ck = Math.floor((b.x0 + b.x1) / 240) + ',' + Math.floor((b.z0 + b.z1) / 240);
        if (!this.blocks.has(ck)) this.blocks.set(ck, []);
        this.blocks.get(ck).push([b.x0, b.z0, bw, bd, b.y1 > 30 ? 1 : 0]);
        this.nBuildings++;
      }
    }

    // district names: ask the game what each patch of land is called and put the name in the middle of it
    this.regions = [];
    if (L.areaName) {
      const sum = new Map(), q = 60;
      for (let z = B.z0 + q / 2; z < B.z1; z += q) {
        for (let x = B.x0 + q / 2; x < B.x1; x += q) {
          const i = Math.floor((x - B.x0) / c), j = Math.floor((z - B.z0) / c);
          if (hs[j * cols + i] < SEA + 0.2) continue;
          const name = L.areaName(x, z);
          if (!name || / Station$/.test(name)) continue;
          const s = sum.get(name) || { x: 0, z: 0, n: 0 };
          s.x += x; s.z += z; s.n++;
          sum.set(name, s);
        }
      }
      for (const [name, s] of sum) if (s.n >= 4) this.regions.push({ name, x: s.x / s.n, z: s.z / s.n, n: s.n });
      this.regions.sort((a, b) => b.n - a.n);
    }

    // the roads as a net to find a way through
    this.nodes = graph ? graph.nodes : [];
    const idx = new Map(this.nodes.map((n, i) => [n, i]));
    this.adj = this.nodes.map((n) => n.links.map((m) => [idx.get(m), Math.hypot(m.x - n.x, m.z - n.z)]));
    this.edges = (graph ? graph.edges : []).map(([a, b]) => ({ a, b, ia: idx.get(a), ib: idx.get(b), len: Math.hypot(b.x - a.x, b.z - a.z) }));
    this.paths = new Map();
    this.ready = true;
    this.times.build = performance.now() - t0;
    this.legend();
  }

  /** Paint the world for a view: { cx, cz, s, w, h, ox } in pixels, north up. */
  world(g, v, small) {
    const B = this.B, X = (x) => (x - v.cx) * v.s + v.w / 2 + (v.ox || 0), Y = (z) => (z - v.cz) * v.s + v.h / 2;
    g.fillStyle = '#0d1a2c';
    g.fillRect(0, 0, v.w, v.h);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = small ? 'low' : 'high';
    g.drawImage(this.base, X(B.x0), Y(B.z0), (B.x1 - B.x0) * v.s, (B.z1 - B.z0) * v.s);
    const rect = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.fillRect(X(x0), Y(z0), (x1 - x0) * v.s, (z1 - z0) * v.s); };
    // what the layout says is there: the park and its lake, the airfield, the pier, the railway
    if (L.PARK) rect(L.PARK.x0, L.PARK.z0, L.PARK.x1, L.PARK.z1, '#3a7350');
    if (L.LAKE) { g.fillStyle = '#4a9cc2'; g.beginPath(); g.ellipse(X(L.LAKE.x), Y(L.LAKE.z), L.LAKE.rx * v.s, L.LAKE.rz * v.s, 0, 0, 7); g.fill(); }
    for (const A of [L.AIRPORT, L.AIRPORT2]) if (A && A.runway && A.taxi) {
      const R = A.runway;
      rect(R.x0, A.taxi.z - A.taxi.w / 2, R.x1, A.taxi.z + A.taxi.w / 2, '#6f7680');
      rect(R.x0, R.z - R.w / 2, R.x1, R.z + R.w / 2, '#9aa1ab');
      for (const x of [R.x0 + 18, (R.x0 + R.x1) / 2, R.x1 - 18]) rect(x - 9, A.taxi.z, x + 9, R.z, '#6f7680');
      if (A === L.AIRPORT && L.XS && L.ZS) rect(L.XS[L.XS.length - 1], L.ZS[1] - 6, R.x0 + 300, L.ZS[1] + 6, '#bdb6a6');
    }
    if (L.PIER) rect(L.PIER.x - 2.5, L.PIER.z0, L.PIER.x + 2.5, L.PIER.z1 + 12, '#b89a6c');
    if (L.MARINA) for (const dx of [L.MARINA.x0 + 40, (L.MARINA.x0 + L.MARINA.x1) / 2, L.MARINA.x1 - 40]) rect(dx - 2, L.MARINA.z0 + 10, dx + 2, L.MARINA.z0 + 104, '#b89a6c');
    // roads
    const inView = (x, z, pad) => { const sx = X(x), sy = Y(z); return sx > -pad && sx < v.w + pad && sy > -pad && sy < v.h + pad; };
    g.lineCap = 'round';
    g.beginPath();
    for (const e of this.edges) {
      if (!inView(e.a.x, e.a.z, e.len * v.s) && !inView(e.b.x, e.b.z, e.len * v.s)) continue;
      g.moveTo(X(e.a.x), Y(e.a.z));
      g.lineTo(X(e.b.x), Y(e.b.z));
    }
    const rw = Math.max(small ? 2.2 : 1.6, 13 * v.s);
    g.strokeStyle = '#1a2233';
    g.lineWidth = rw + 2.4;
    g.stroke();
    g.strokeStyle = '#cfc8b8';
    g.lineWidth = rw;
    g.stroke();
    // buildings
    if (v.s > 0.16) {
      const x0 = v.cx - (v.w / 2 + (v.ox || 0)) / v.s, x1 = v.cx + (v.w / 2 - (v.ox || 0)) / v.s, z0 = v.cz - v.h / 2 / v.s, z1 = v.cz + v.h / 2 / v.s;
      const low = new Path2D(), tall = new Path2D();
      for (let cz = Math.floor((z0 - 200) / 120); cz <= Math.floor((z1 + 200) / 120); cz++) {
        for (let cx = Math.floor((x0 - 200) / 120); cx <= Math.floor((x1 + 200) / 120); cx++) {
          const arr = this.blocks.get(cx + ',' + cz);
          if (!arr) continue;
          for (const b of arr) (b[4] ? tall : low).rect(X(b[0]), Y(b[1]), b[2] * v.s, b[3] * v.s);
        }
      }
      g.fillStyle = 'rgba(92,104,134,0.92)';
      g.fill(low);
      g.fillStyle = 'rgba(122,134,170,0.96)';
      g.fill(tall);
      if (!small && v.s > 0.7) { g.strokeStyle = 'rgba(11,16,32,0.55)'; g.lineWidth = 1; g.stroke(low); g.stroke(tall); }
    }
    // the Skyline
    if (L.railAt && L.RAIL_LEN) {
      g.strokeStyle = '#ffb677';
      g.lineWidth = small ? 2.2 : Math.max(1.4, 2.4 * Math.min(1.6, v.s * 1.6));
      g.setLineDash(small ? [6, 5] : [7, 5]);
      g.beginPath();
      const p = {};
      for (let s = 0; s <= L.RAIL_LEN + 1; s += 14) { L.railAt(s, p); g[s ? 'lineTo' : 'moveTo'](X(p.x), Y(p.z)); }
      g.closePath();
      g.stroke();
      g.setLineDash([]);
    }
    return { X, Y };
  }

  // ---------------------------------------------------------------- what is on it
  /** Everything worth showing, gathered from the systems that own it. Skips whatever is not there. */
  collect() {
    const g = this.g, w = g.world, P = w.places, items = [], me = g.focusPos;
    const add = (kind, name, pos, o = {}) => {
      const p = pointOf(pos);
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return;
      items.push({ kind, name, x: p.x, z: p.z, key: o.key || kind + ':' + name, ...o });
    };
    const safe = (fn) => { try { fn(); } catch (e) { /* a system that is not loaded, or laid out differently: leave its things off the map */ } };

    safe(() => add('home', 'Home', P.homeFront, { does: 'Your house. Sleep, eat, change clothes; your cars are in the garage and your family lives here.' }));
    safe(() => { if (g.empire.owns('villa')) add('home', 'Villa Corallina', P.villaDoor, { does: 'Your villa at Marisol. A second bed and garage.' }); });
    safe(() => {
      const s = g.story, j = s && s.next;
      if (j) add('story', `Chapter ${s.chapter + 1}: ${j.name}`, s.at, { key: 'story', pay: j.pay, brief: j.brief, does: `${j.who} is waiting. Walk into the violet light and press E.`, note: s.ready ? '' : 'Finish what you are doing and lose the police first.' });
    });
    safe(() => { for (const j of g.jobs.list) add('job', j.name, j.at, { key: 'job:' + j.id, pay: j.pay, brief: j.brief, does: 'Walk into the yellow light and press E to start.', note: g.jobs.done[j.id] ? 'Done before. It pays again.' : '' }); });
    safe(() => { const c = g.chain; if (c && c.next) add('friendjob', `Luz: ${c.next.name}`, c.at, { key: 'luz', pay: c.next.pay, brief: c.next.brief, does: `Luz Ferreira, job ${c.done + 1} of ${c.list.length}. Walk into the orange light outside Redline Works and press E.`, note: c.open ? '' : 'Opens after chapter 3 of the story.' }); });
    safe(() => { for (const b of g.bizjobs.places) { const j = g.empire.owns(b.id) && g.bizjobs.next(b); if (j) add('job', `${b.name}: ${j.name}`, b.at, { key: 'bizjob:' + b.id, pay: j.pay, brief: j.brief, does: `${b.who} has a job for you. Walk into the lime light beside the gold marker and press E.` }); } });
    safe(() => {
      for (const h of g.heists.list) {
        const wait = g.heists.wait(h), shut = g.story.chapter < h.after;
        add('heist', h.name, h.plan, { key: 'heist:' + h.id, pay: h.take, does: 'Two lights, two ways of doing it. Bring friends: each one helps.', note: shut ? `Opens after chapter ${h.after} of the story.` : wait ? `Too soon. ${wait} more day${wait > 1 ? 's' : ''}.` : '' });
      }
    });
    safe(() => {
      for (const s of g.social.people) {
        if (s.role !== 'friend' && s.role !== 'brother') continue;
        if (g.social.hasJob(s.name)) add('friendjob', `${s.name} has a job`, s.pos, { key: 'friendjob:' + s.name, does: `Talk to ${s.name}, or ring from the phone (N).` });
      }
    });
    safe(() => { for (const R of g.races.routes) add('race', R.name, R.start, { key: 'race:' + R.id, does: 'Drive onto the start. T changes the stake, R lines you up.', note: `${(R.length / 1000).toFixed(1)} km${g.races.best[R.id] ? ' · your best ' + Math.round(g.races.best[R.id]) + ' s' : ''}` }); });
    safe(() => {
      const what = { cop: ['Patrol car', 'Get in and press T: chase down wanted drivers.'], medic: ['Ambulance', 'Get in and press T: fetch patients against the clock.'], fire: ['Fire truck', 'Get in and press T: put fires out with the hose.'] };
      for (const kind in g.sidejobs.rigs) {
        const rig = g.sidejobs.rigs[kind], on = rig.car && g.fleet.cars.includes(rig.car);
        if (on && g.vehicle === rig.car) continue;
        add('duty', what[kind][0], on ? rig.car.pos : rig.at, { key: 'duty:' + kind, does: what[kind][1] });
      }
    });

    // places that are always there
    add('bank', 'Meridian Bank', P.bankDoor, { does: 'Draw a gun at the counter to rob it. The vault is behind.' });
    add('hospital', 'Meridian General', P.hospitalFront, { does: 'Where you wake up if you die.' });
    add('police', 'Police station', P.policeFront, { does: 'Where you are taken if you are arrested.' });
    add('airport', 'Meridian International', P.terminal || (L.AIRPORT && L.AIRPORT.terminal), { does: 'Your plane is on the private stand at the west end of the runway.' });
    for (const s of L.STATIONS || []) add('station', s.name + ' station', s, { does: 'Board the Skyline: it runs right round the city.' });
    add('airport', 'Marisol Field', P.field2, { does: 'A light aircraft that anyone may fly stands at the west end of the runway.' });
    add('food', 'Cinder Diner', P.cinderDinerDoor, { does: 'The plate of the day at the counter, $9.' });
    add('food', 'Hale & Sons Supply', P.supplyDoor, { does: 'A cold drink and a sandwich, $6.' });
    add('stay', 'Sundown Motel', P.sundownMotel, { does: 'A room until morning, $45.' });
    add('sight', 'Meridian Tower', P.towerDoor, { does: 'Your office is on the 34th floor. Work at the desk for pay.' });
    add('sight', 'Central Park', P.lakeBench, { does: 'The bench on the jetty. Good for the mood.' });
    add('sight', 'Lighthouse', L.LIGHTHOUSE);
    add('sight', 'Observatory', P.observatory || L.OBSERVATORY, { does: 'The top of the Northern Hills.' });
    add('sight', 'The pier', P.pierEnd, { does: 'Speedboats are moored at the end.' });
    add('guns', 'Halyard Arms', P.gunDoor, { does: 'Guns, ammunition, rockets, grenades and armour.' });
    add('paint', 'Fresh Coat', P.spray, { does: 'Drive in and press R: new paint for $250 and the police lose the car.' });
    add('food', 'Café Sol', P.cafeDoor, { does: 'Lunch for $14.' });
    add('food', 'Moonrise Diner', P.dinerDoor, { does: 'Eat at the counter.' });
    add('food', 'Salt & Lime', P.beachBarDoor, { does: 'A cold drink on the beach.' });
    add('clothes', 'Threads', P.threads, { does: 'Buy a new outfit.' });
    add('clothes', 'Marea Menswear', P.boutiqueDoor, { does: 'Buy a new outfit.' });
    add('dealer', 'Costa Motors', P.dealerDoor, { does: 'Buy cars, a bike or a boat.' });
    add('tuning', 'Redline Works', P.tuning, { does: 'Drive in and press R: engine, tyres, nitro, paint.' });
    add('casino', 'Silver Reef Casino', P.casinoDoor, { does: 'Blackjack, roulette and slots.' });
    add('club', 'Velvet', P.clubDoor, { does: 'Dance, drink, and meet people.' });
    add('stay', 'Hotel Aurelia', P.hotelDoor, { does: 'A room for the night.' });
    add('stay', 'Pelican Motel', P.motelDoor, { does: 'A room for the night.' });
    add('fun', 'Pixel Palace', P.arcadeDoor, { does: 'Arcade machines, a dollar a go.' });
    add('fun', 'Estadio Marisol', P.stadiumGate, { does: 'The stadium. Climb the stands.' });
    add('fun', 'Gym', P.gym, { does: 'Dev trains here.' });
    add('jeweller', 'Jeweller', P.jeweller, { does: 'A ring, when the time comes.' });
    safe(() => {
      for (const a of g.empire.list) {
        if (a.id === 'villa' && g.empire.owns('villa')) continue;
        const till = Math.floor(g.empire.till[a.id] || 0);
        if (g.empire.owns(a.id)) add('owned', `${a.name}: yours`, a.at, { key: 'biz:' + a.id, does: 'Walk to the gold marker to collect what it has taken.', note: till ? `${money(till)} waiting` : `Pays ${money(a.daily)} a day` });
        else add('forsale', `Buy ${a.name}`, a.at, { key: 'biz:' + a.id, price: a.price, does: a.daily ? `Walk to the green marker. It would pay you ${money(a.daily)} a day.` : 'Walk to the green marker: a house of your own here.' });
      }
    });
    // anything else somebody pinned to the map by name, unless it is already here
    safe(() => {
      const known = new Set(items.map((i) => i.name.toLowerCase())), near = (x, z) => items.some((i) => Math.hypot(i.x - x, i.z - z) < 26);
      const skip = new Set([...(g.gangs ? g.gangs.patches.map((p) => p.name) : []), ...(g.races ? g.races.routes.map((r) => r.name) : []), 'Ambulance', 'Fire truck', 'Patrol car', 'Home', 'Bank', 'Police', 'Hospital'].map((s) => s.toLowerCase()));
      for (const [name, x, z] of w.pins || []) {
        const n = name.toLowerCase();
        if (known.has(n) || skip.has(n) || near(x, z)) continue;
        known.add(n);
        add('sight', name, { x, z });
      }
    });

    // vehicles
    safe(() => {
      for (const c of g.fleet.cars) {
        if (!c.owned || c.job || c === g.vehicle || c.wrecked) continue;
        add('car', c.name, c.pos, { key: 'car:' + g.fleet.cars.indexOf(c), does: c.S && c.S.bike ? 'Your bike. Walk up and press E.' : 'Your car. Walk up and press E.' });
      }
      g.fleet.rides.forEach((r, i) => {
        if (r === g.vehicle || r.wrecked) return;
        add(r.kind === 'boat' ? 'boat' : 'heli', r.name, r.pos, { key: 'ride:' + i, does: r.kind === 'boat' ? (r.style === 'jetski' ? 'A jet ski. Step aboard with E.' : 'A speedboat. Step aboard with E.') : 'A helicopter. Space climbs, Shift descends.' });
      });
      if (g.plane && g.vehicle !== g.plane) add('plane', 'Your plane', g.plane.pos, { does: 'W for throttle, pull up above 100 km/h.' });
      const spare = g.planes && g.planes[1];
      if (spare && g.vehicle !== spare) add('plane', 'Marisol Field plane', spare.pos, { does: 'Anyone may fly it. W for throttle, pull up above 100 km/h.' });
    });
    // people
    safe(() => {
      const S = g.social, title = { mother: 'Your mother', father: 'Your father', sister: 'Your sister Mia', brother: 'Your brother Kai' };
      const does = { mother: 'She cooks once a day.', father: 'Talk to him once a day.', sister: 'Tennis, once a day.', brother: 'He will come along if you ask.' };
      for (const s of S.people) {
        const n = s.person;
        if (!n || n.dead || (g.crew && g.crew.has(n))) continue;
        const at = { x: n.x, z: n.z };
        if (title[s.role]) add('family', title[s.role], at, { key: 'person:' + s.name, does: does[s.role] });
        else if (s.role === 'friend') add('friend', (S.stage[s.name] || 0) > 0 ? s.name : 'Somebody worth meeting', at, { key: 'person:' + s.name, does: (S.stage[s.name] || 0) > 0 ? `Ask ${s.name} along: friends fight beside you. Standing ${Math.round(S.standing[s.name] ?? 50)} of 100.` : 'Say hello. Friends will come along and back you up.' });
        else if (s.role === 'partner' && S.partner === s.name && (!s.show || s.show())) add('partner', s.name, at, { key: 'person:partner', does: 'Take her out, or stay in.' });
      }
    });
    // gang ground, drawn as areas rather than badges
    this.turf = [];
    safe(() => {
      for (const p of g.gangs.patches) {
        const at = p.at || p, mine = p.owner === 'you', G = g.gangs.gangs[p.owner];
        this.turf.push({ name: p.name, x: at.x, z: at.z, color: mine ? '#6fe08a' : G ? G.color : '#b06cff', holder: mine ? 'Yours' : G ? G.name : '' });
      }
    });

    for (const it of items) {
      it.d = Math.hypot(it.x - me.x, it.z - me.z);
      it.wind = wind(it.x - me.x, it.z - me.z);
    }
    this.items = items;
    return items;
  }

  /** What the jobs want reached right now: the game's own goal marks. */
  goals() {
    const out = [];
    for (const m of this.g.marks) if (m.kind === 'goal' && m.pos && !out.some((p) => Math.hypot(p.x - m.pos.x, p.z - m.pos.z) < 3)) out.push(m.pos);
    return out;
  }

  /** Police units while you are wanted, and any loose mark another system keeps moving about. */
  movers() {
    const g = this.g, out = [];
    try {
      if (g.heat.level > 0 && !this.hidden.has('law')) {
        for (const c of g.heat.cops) if (!c.fall) out.push({ x: c.x, z: c.z, color: '#6a9bff', r: 0.8 });
        for (const c of g.heat.cars) if (c.unit.state !== 'dead' && c.unit.state !== 'off') out.push({ x: c.pos.x, z: c.pos.z, color: '#6a9bff', r: 1.1 });
        for (const c of g.heat.craft || []) out.push({ x: c.pos.x, z: c.pos.z, color: '#6a9bff', r: 1.1 });
        if (g.heat.chopper.on) out.push({ x: g.heat.chopper.pos.x, z: g.heat.chopper.pos.z, color: '#9fbcff', r: 1.3 });
      }
    } catch (e) { /* no police system */ }
    const now = g.time;
    for (const m of g.marks) {
      if (m.kind !== 'dot' || !m.pos) continue;
      let s = this.moved.get(m);
      if (!s) this.moved.set(m, (s = { x: m.pos.x, z: m.pos.z, t: -99 }));
      if (Math.hypot(m.pos.x - s.x, m.pos.z - s.z) > 0.6) { s.t = now; s.x = m.pos.x; s.z = m.pos.z; }
      if (now - s.t < 4) out.push({ x: m.pos.x, z: m.pos.z, color: m.color || PAPER, r: 0.9 });
    }
    return out;
  }

  // ---------------------------------------------------------------- finding the way
  /** The nearest stretch of road to a point: { e, t, x, z, d }. */
  nearestRoad(x, z) {
    let best = null;
    for (const e of this.edges) {
      const ex = e.b.x - e.a.x, ez = e.b.z - e.a.z;
      const t = Math.max(0, Math.min(1, ((x - e.a.x) * ex + (z - e.a.z) * ez) / (e.len * e.len || 1)));
      const px = e.a.x + ex * t, pz = e.a.z + ez * t, d = Math.hypot(px - x, pz - z);
      if (!best || d < best.d) best = { e, t, x: px, z: pz, d };
    }
    return best;
  }

  /** Shortest distances over the roads from one crossing to all the others. */
  from(i) {
    let r = this.paths.get(i);
    if (r) return r;
    const n = this.nodes.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
    dist[i] = 0;
    for (let k = 0; k < n; k++) {
      let u = -1;
      for (let j = 0; j < n; j++) if (!done[j] && (u < 0 || dist[j] < dist[u])) u = j;
      if (u < 0 || dist[u] === Infinity) break;
      done[u] = 1;
      for (const [v, len] of this.adj[u]) if (dist[u] + len < dist[v]) { dist[v] = dist[u] + len; prev[v] = u; }
    }
    this.paths.set(i, (r = { dist, prev }));
    return r;
  }

  /** A way from a to b: along the roads on the ground, straight across water or sky. */
  path(ax, az, bx, bz) {
    const g = this.g, v = g.vehicle, direct = Math.hypot(bx - ax, bz - az);
    const flying = !!v && (v.kind === 'boat' || v.kind === 'heli' || v === g.plane);
    const A = flying || direct < 45 ? null : this.nearestRoad(ax, az), B = A && this.nearestRoad(bx, bz);
    if (!A || !B) return { pts: [[ax, az], [bx, bz]], length: direct, straight: true };
    let pts;
    if (A.e === B.e) pts = [[ax, az], [A.x, A.z], [B.x, B.z], [bx, bz]];
    else {
      let best = null;
      for (const [sa, da] of [[A.e.ia, A.t * A.e.len], [A.e.ib, (1 - A.t) * A.e.len]]) {
        const r = this.from(sa);
        for (const [sb, db] of [[B.e.ia, B.t * B.e.len], [B.e.ib, (1 - B.t) * B.e.len]]) {
          const cost = da + r.dist[sb] + db;
          if (!best || cost < best.cost) best = { cost, sa, sb, r };
        }
      }
      if (!best || best.cost === Infinity) return { pts: [[ax, az], [bx, bz]], length: direct, straight: true };
      const mid = [];
      for (let i = best.sb; i >= 0; i = best.r.prev[i]) { mid.push([this.nodes[i].x, this.nodes[i].z]); if (i === best.sa) break; }
      pts = [[ax, az], [A.x, A.z], ...mid.reverse(), [B.x, B.z], [bx, bz]];
    }
    let length = 0;
    for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return { pts, length, straight: false };
  }

  /** Choose somewhere to go, or with nothing give up on going there. */
  setDest(it) {
    this.dest = it ? { key: it.key, name: it.name, kind: it.kind, x: it.x, z: it.z } : null;
    this.route = null;
    this.clock.slow = 0;
    if (it) this.g.audio.blip?.();
  }

  /**
   * Keep the destination where its thing now is, and the route fresh. With no destination of your
   * own, the route goes to whatever the coach says to do next (`game.guide.target`).
   */
  follow() {
    const g = this.g, d = this.dest, me = g.focusPos;
    this.routeGoal = false;
    if (!d) {
      const t = g.guide?.target;
      if (!t || Math.hypot(t.x - me.x, t.z - me.z) < 12) { this.route = null; return; }
      this.route = this.path(me.x, me.z, t.x, t.z);
      this.routeGoal = true;
      return;
    }
    const live = d.key && this.items.find((i) => i.key === d.key);
    if (live) { d.x = live.x; d.z = live.z; }
    this.route = this.path(me.x, me.z, d.x, d.z);
    if (Math.hypot(d.x - me.x, d.z - me.z) < (g.vehicle ? 16 : 9)) {
      g.hud.toast(`You have arrived: ${d.name}.`);
      this.setDest(null);
    }
  }

  // ---------------------------------------------------------------- the round map in the corner
  small() {
    const g = this.g, c = this.mini, S = 336, me = g.focusPos, f = g.focus(), t0 = performance.now();
    const fast = Math.min(1, Math.abs(g.speedNow || 0) / 45), s = 0.86 - 0.36 * fast; // a little wider when you are moving fast
    const v = { cx: me.x, cz: me.z, s, w: S, h: S };
    const { X, Y } = this.world(c, v, true);
    if (!this.hidden.has('turf')) for (const p of this.turf) {
      c.globalAlpha = 0.22; c.fillStyle = p.color;
      c.beginPath(); c.arc(X(p.x), Y(p.z), 48 * s, 0, 7); c.fill();
      c.globalAlpha = 1;
    }
    if (this.route) this.line(c, this.route, X, Y, 5);
    const R = S / 2 - 20, rim = [], put = (it, kind, r) => {
      let x = X(it.x) - S / 2, y = Y(it.z) - S / 2;
      const d = Math.hypot(x, y), k = KIND[kind];
      if (d > R) {
        if (!k.rim) return;
        // things beyond the edge sit on the rim, in the direction they lie; if two lie the same way they sit side by side
        let a = Math.atan2(y, x);
        while (rim.some((o) => Math.abs(Math.atan2(Math.sin(o - a), Math.cos(o - a))) < 0.19)) a += 0.2;
        rim.push(a);
        x = Math.cos(a) * R; y = Math.sin(a) * R;
      }
      badge(c, kind, S / 2 + x, S / 2 + y, r, d > R || d < 22); // faint at the rim, and where it would hide you
    };
    const shown = this.items.filter((it) => !this.hidden.has(it.kind)).sort((a, b) => KIND[b.kind].pri - KIND[a.kind].pri);
    for (const it of shown) put(it, it.kind, 13);
    for (const m of this.movers()) {
      const x = X(m.x), y = Y(m.z);
      if (Math.hypot(x - S / 2, y - S / 2) > R + 8) continue;
      c.fillStyle = m.color; c.strokeStyle = INK; c.lineWidth = 2.4;
      c.beginPath(); c.arc(x, y, 7 * m.r, 0, 7); c.fill(); c.stroke();
    }
    for (const p of this.goals()) put(p, 'goal', 13);
    if (this.dest) put(this.dest, 'dest', 14);
    // you, and north
    c.save();
    c.translate(S / 2, S / 2);
    c.rotate(Math.PI - (f.yaw ?? (f.baseYaw || 0)));
    c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 3.2;
    c.beginPath(); c.moveTo(0, -15); c.lineTo(10.5, 12); c.lineTo(0, 6); c.lineTo(-10.5, 12); c.closePath(); c.stroke(); c.fill();
    c.restore();
    c.fillStyle = 'rgba(11,16,32,0.82)';
    c.beginPath(); c.arc(S / 2, 19, 13, 0, 7); c.fill();
    c.fillStyle = PAPER; c.font = `800 17px ${UI}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('N', S / 2, 20);
    this.times.small = performance.now() - t0;
  }

  line(c, route, X, Y, width) {
    c.lineJoin = c.lineCap = 'round';
    c.beginPath();
    route.pts.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Y(z)));
    if (route.straight) c.setLineDash([width * 2, width * 2]);
    c.strokeStyle = INK; c.lineWidth = width + 3; c.stroke();
    c.strokeStyle = '#ffffff'; c.lineWidth = width; c.stroke();
    c.setLineDash([]);
  }

  // ---------------------------------------------------------------- the full-screen map
  open() {
    const g = this.g, me = g.focusPos;
    if (!this.ready) this.build();
    this.isOpen = true;
    this.filter = '';
    this.typing = false;
    this.collect();
    this.size();
    this.view.cx = me.x;
    this.view.cz = me.z;
    this.view.s = Math.max(this.fit().s, Math.min(2.2, this.span().w / 1000)); // about a kilometre across
    this.legend();
    this.rows();
    this.card();
    this.dirty = true;
  }

  close() {
    this.isOpen = false;
    this.tipEl.classList.remove('on');
    this.g.hud.closeSheets();
  }

  /** Make the canvas match the screen. */
  size() {
    const c = this.canvas, dpr = Math.min(2, devicePixelRatio || 1), w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    this.W = w; this.H = h; this.dpr = dpr;
    const lw = this.el.querySelector('.atlas-legend'), rw = this.el.querySelector('.atlas-list');
    this.padL = lw.offsetWidth ? lw.offsetWidth + 16 : 0;
    this.padR = rw.offsetWidth ? rw.offsetWidth + 16 : 0;
  }

  /** The part of the screen the panels leave free. */
  span() {
    return { w: Math.max(200, this.W - this.padL - this.padR), ox: (this.padL - this.padR) / 2 };
  }

  /** The view that shows everything. */
  fit() {
    const B = this.B, sp = this.span();
    return { cx: (B.x0 + B.x1) / 2, cz: (B.z0 + B.z1) / 2, s: Math.min(sp.w / (B.x1 - B.x0), (this.H - 60) / (B.z1 - B.z0)) };
  }

  zoom(k, mx = null, my = null) {
    const v = this.view, sp = this.span(), s = Math.max(this.fit().s * 0.9, Math.min(6, v.s * k));
    if (mx !== null) {
      // keep the place under the pointer where it is
      const wx = v.cx + (mx - this.W / 2 - sp.ox) / v.s, wz = v.cz + (my - this.H / 2) / v.s;
      v.cx = wx - (mx - this.W / 2 - sp.ox) / s;
      v.cz = wz - (my - this.H / 2) / s;
    }
    v.s = s;
    this.dirty = true;
  }

  pan(dx, dz) {
    const v = this.view, B = this.B;
    v.cx = Math.max(B.x0, Math.min(B.x1, v.cx + dx));
    v.cz = Math.max(B.z0, Math.min(B.z1, v.cz + dz));
    this.dirty = true;
  }

  /** The items the legend lets through, and of those the ones the search matches. */
  visible() {
    return this.items.filter((it) => !this.hidden.has(it.kind));
  }
  matches() {
    const q = this.filter.trim().toLowerCase();
    const list = this.visible();
    return q ? list.filter((it) => it.name.toLowerCase().includes(q) || KIND[it.kind].label.toLowerCase().includes(q)) : list;
  }

  draw() {
    const t0 = performance.now(), c = this.ctx, sp = this.span(), g = this.g, me = g.focusPos, f = g.focus();
    this.dirty = false;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const v = { ...this.view, w: this.W, h: this.H, ox: sp.ox };
    const { X, Y } = this.world(c, v, false);
    // district names, large and faint, biggest districts first, and only where a name fits its own ground
    if (v.s < 1.5) {
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = `rgba(243,238,230,${v.s < 0.5 ? 0.5 : 0.24})`;
      const used = [];
      for (const r of this.regions) {
        const span = Math.sqrt(r.n) * 60 * v.s, px = Math.max(14, Math.min(34, span * 0.42));
        c.font = `italic 300 ${px}px ${DISPLAY}`;
        const w = c.measureText(r.name).width, b = { x: X(r.x) - w / 2 - 6, y: Y(r.z) - px / 2 - 4, w: w + 12, h: px + 8 };
        if (w > span * 2.1 || used.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y)) continue;
        used.push(b);
        c.fillText(r.name, X(r.x), Y(r.z));
      }
    }
    // gang ground
    if (!this.hidden.has('turf')) {
      for (const p of this.turf) {
        const x = X(p.x), y = Y(p.z), r = Math.max(9, 52 * v.s);
        c.globalAlpha = 0.24; c.fillStyle = p.color;
        c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
        c.globalAlpha = 0.85; c.strokeStyle = p.color; c.lineWidth = 1.6;
        c.setLineDash([5, 4]); c.stroke(); c.setLineDash([]);
        c.globalAlpha = 1;
      }
    }
    if (this.route) this.line(c, this.route, X, Y, 4);

    // badges: most important drawn last so they sit on top; ones that would land on each other are nudged apart
    const left = this.padL, right = this.W - this.padR;
    const on = (x, y) => x > left - 20 && x < right + 20 && y > -20 && y < this.H + 20;
    const list = this.matches().map((it) => ({ it, x: X(it.x), y: Y(it.z) })).filter((p) => on(p.x, p.y));
    for (const p of this.goals()) { const x = X(p.x), y = Y(p.z); if (on(x, y)) list.push({ it: { kind: 'goal', name: 'What the job wants next', key: 'goal', x: p.x, z: p.z }, x, y }); }
    if (this.dest) { const x = X(this.dest.x), y = Y(this.dest.z); if (on(x, y)) list.push({ it: { ...this.dest, kind: 'dest', name: 'Destination: ' + this.dest.name, key: 'dest' }, x, y, lift: true }); }
    // from far off only what matters most is marked; the rest comes in as you look closer
    const pick = this.sel || this.hover, keep = v.s < 0.3 ? 5 : v.s < 0.5 ? 7 : 99;
    for (let i = list.length - 1; i >= 0; i--) { const q = list[i].it; if (KIND[q.kind].pri > keep && q.key !== pick && !(this.dest && q.key === this.dest.key) && !this.filter) list.splice(i, 1); }
    list.sort((a, b) => KIND[a.it.kind].pri - KIND[b.it.kind].pri || a.it.d - b.it.d);
    const r = v.s < 0.28 ? 8 : 10, spots = [];
    const free = (x, y) => !spots.some((s) => Math.abs(s.x - x) < r * 2 + 1 && Math.abs(s.y - y) < r * 2 + 1);
    for (const p of list) {
      p.bx = p.x; p.by = p.lift ? p.y - r * 1.6 : p.y;
      if (!free(p.bx, p.by)) {
        for (let k = 1; k <= 16; k++) {
          const a = k * 2.4, q = (r * 2 + 2) * (0.6 + k * 0.22), nx = p.x + Math.cos(a) * q, ny = p.y + Math.sin(a) * q;
          if (free(nx, ny)) { p.bx = nx; p.by = ny; break; }
        }
      }
      spots.push({ x: p.bx, y: p.by });
    }
    // names: the most important first, each where it fits, none on top of another, of a badge, or of the scale and north arrow
    const boxes = spots.map((s) => ({ x: s.x - r - 1, y: s.y - r - 1, w: r * 2 + 2, h: r * 2 + 2 }));
    boxes.push({ x: left, y: this.H - 118, w: 230, h: 84 });
    const hit = (b) => boxes.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
    c.font = `600 12px ${UI}`;
    this.labels = [];
    const level = v.s < 0.3 ? 5 : v.s < 0.55 ? 6 : v.s < 1.0 ? 8 : 99; // how unimportant a thing may be and still be named
    for (const p of [...list].sort((a, b) => (b.it.key === pick) - (a.it.key === pick))) { // whatever is chosen is named first
      const k = KIND[p.it.kind];
      if (k.pri > level && p.it.key !== pick) continue;
      for (const name of [p.it.name, p.it.name.length > 16 ? p.it.name.replace(/^Chapter \d+: /, '').split(' ').slice(0, 2).join(' ') : null]) {
        if (!name) continue;
        const w = c.measureText(name).width + 10, h = 17;
        const tries = [[p.bx + r + 4, p.by - h / 2], [p.bx - r - 4 - w, p.by - h / 2], [p.bx - w / 2, p.by + r + 3], [p.bx - w / 2, p.by - r - 3 - h]];
        const at = tries.map(([x, y]) => ({ x, y, w, h })).find((b) => b.x > left && b.x + b.w < right && b.y > 2 && b.y + b.h < this.H - 34 && !hit(b));
        if (!at) continue;
        boxes.push(at);
        p.label = { ...at, name };
        this.labels.push({ ...at, name: p.it.name });
        break;
      }
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      if (Math.hypot(p.bx - p.x, p.by - p.y) > 5) { c.strokeStyle = 'rgba(243,238,230,0.7)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.bx, p.by); c.stroke(); }
      if (p.label) {
        const b = p.label;
        c.fillStyle = p.it.key === pick ? 'rgba(243,238,230,0.96)' : 'rgba(11,16,32,0.8)';
        c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, 4); c.fill();
        c.fillStyle = p.it.key === pick ? INK : PAPER;
        c.font = `600 12px ${UI}`; c.textAlign = 'left'; c.textBaseline = 'middle';
        c.fillText(b.name, b.x + 5, b.y + b.h / 2 + 0.5);
      }
      if (p.it.key === pick) { c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.beginPath(); c.arc(p.bx, p.by, r + 4.5, 0, 7); c.stroke(); }
      badge(c, p.it.kind, p.bx, p.by, r);
    }
    this.drawn = list;
    for (const m of this.movers()) {
      c.fillStyle = m.color; c.strokeStyle = INK; c.lineWidth = 1.6;
      c.beginPath(); c.arc(X(m.x), Y(m.z), 4.4 * m.r, 0, 7); c.fill(); c.stroke();
    }
    // gang names, under everything else's claim to space
    if (!this.hidden.has('turf') && v.s > 0.5) {
      c.font = `600 10.5px ${UI}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const p of this.turf) {
        const text = `${p.name} · ${p.holder}`, w = c.measureText(text).width + 8, b = { x: X(p.x) - w / 2, y: Y(p.z) + 52 * v.s * 0.55, w, h: 15 };
        if (b.x < left || b.x + b.w > right || hit(b)) continue;
        boxes.push(b);
        this.labels.push({ ...b, name: text });
        c.fillStyle = 'rgba(11,16,32,0.6)'; c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, 4); c.fill();
        c.fillStyle = p.color; c.fillText(text, b.x + w / 2, b.y + 8);
      }
    }
    // you
    c.save();
    c.translate(X(me.x), Y(me.z));
    c.rotate(Math.PI - (f.yaw ?? (f.baseYaw || 0)));
    c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(0, -13); c.lineTo(9, 10.5); c.lineTo(0, 5); c.lineTo(-9, 10.5); c.closePath(); c.stroke(); c.fill();
    c.restore();
    c.font = `700 10.5px ${UI}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const yw = c.measureText('YOU').width + 10, yb = { x: X(me.x) - yw / 2, y: Y(me.z) + 15, w: yw, h: 15 };
    c.fillStyle = 'rgba(243,238,230,0.95)'; c.beginPath(); c.roundRect(yb.x, yb.y, yb.w, yb.h, 4); c.fill();
    c.fillStyle = INK; c.fillText('YOU', X(me.x), yb.y + 8);
    // a scale, and north
    const metres = [50, 100, 200, 500, 1000, 2000].find((m) => m * v.s > 70) || 2000, bx = left + 18, by = this.H - 52;
    c.strokeStyle = PAPER; c.lineWidth = 2; c.beginPath(); c.moveTo(bx, by - 5); c.lineTo(bx, by); c.lineTo(bx + metres * v.s, by); c.lineTo(bx + metres * v.s, by - 5); c.stroke();
    c.fillStyle = PAPER; c.font = `600 11px ${UI}`; c.textAlign = 'left'; c.fillText(fmt(metres), bx + 6, by - 9);
    c.textAlign = 'center'; c.font = `800 12px ${UI}`; c.fillText('N', bx + 8, by - 30);
    c.beginPath(); c.moveTo(bx + 8, by - 62); c.lineTo(bx + 14, by - 41); c.lineTo(bx + 8, by - 45); c.lineTo(bx + 2, by - 41); c.closePath(); c.fill();
    this.times.big = performance.now() - t0;
  }

  // ---------------------------------------------------------------- the panels
  /** A badge as a picture, for the legend and the list. */
  icon(kind) {
    if (!this.badges[kind]) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 44;
      badge(cv.getContext('2d'), kind, 22, 22, 17);
      this.badges[kind] = cv.toDataURL();
    }
    return this.badges[kind];
  }

  legend() {
    const count = {};
    for (const it of this.items) count[it.kind] = (count[it.kind] || 0) + 1;
    count.turf = this.turf.length;
    const goals = this.goals().length;
    let html = '';
    const row = (k, n, note = '') => `<li data-kind="${k.id}" class="${this.hidden.has(k.id) ? 'off' : ''}${k.fixed ? ' fixed' : ''}"><img src="${this.icon(k.id)}" alt=""><span>${k.label}${note}</span><em>${n}</em></li>`;
    html += row(KIND.dest, this.dest ? 1 : 0) + row(KIND.goal, goals);
    KEYED.forEach((group, gi) => {
      const kinds = KINDS.filter((k) => (group === 'turf' ? k.id === 'turf' : k.group === group));
      html += `<li class="head" data-group="${group}"><kbd>${gi + 1}</kbd>${group === 'turf' ? 'Gangs' : group}</li>`;
      for (const k of kinds) html += row(k, count[k.id] || 0);
    });
    html += row(KIND.law, this.g.heat && this.g.heat.level ? 'on' : '–');
    this.legendEl.innerHTML = html;
  }

  /** Switch one kind, or every kind in a group, off or on. */
  toggle(kinds) {
    const allOff = kinds.every((k) => this.hidden.has(k));
    for (const k of kinds) allOff ? this.hidden.delete(k) : this.hidden.add(k);
    this.legend();
    this.rows();
    this.dirty = true;
  }

  rows() {
    const list = this.matches();
    let html = '';
    this.order = [];
    for (const group of GROUPS) {
      const part = list.filter((it) => KIND[it.kind].group === group).sort((a, b) => (a.kind === 'home' ? -1 : b.kind === 'home' ? 1 : a.d - b.d));
      if (!part.length) continue;
      html += `<h5>${group}<em>${part.length}</em></h5><ul>`;
      for (const it of part) {
        this.order.push(it.key);
        html += `<li data-key="${it.key}" class="${it.key === this.sel ? 'sel' : ''}${this.dest && this.dest.key === it.key ? ' going' : ''}"><img src="${this.icon(it.kind)}" alt=""><div><b>${it.name}</b><small>${KIND[it.kind].label}</small></div><span>${fmt(it.d)}<em>${it.wind}</em></span></li>`;
      }
      html += '</ul>';
    }
    this.rowsEl.innerHTML = html || '<p class="none">Nothing by that name. Backspace to try again.</p>';
    this.searchEl.classList.toggle('on', !!this.filter || this.typing);
    this.searchEl.querySelector('b').textContent = this.filter;
  }

  /** Choose a row: the map goes there and the card says what it is. */
  select(key, centre = true) {
    this.sel = key;
    const it = this.items.find((i) => i.key === key);
    if (it && centre) {
      const sp = this.span(), v = this.view;
      v.cx = it.x; v.cz = it.z;
      if (v.s < sp.w / 2400) v.s = sp.w / 1400;
    }
    for (const li of this.rowsEl.querySelectorAll('li')) li.classList.toggle('sel', li.dataset.key === key);
    const li = this.rowsEl.querySelector('li.sel');
    if (li) li.scrollIntoView({ block: 'nearest' });
    this.card();
    this.dirty = true;
  }

  card() {
    const it = this.items.find((i) => i.key === this.sel), d = this.dest;
    if (!it) {
      this.cardEl.innerHTML = d ? `<h6>Going to</h6><h3>${d.name}</h3><button data-act="clear">Clear destination <kbd>Enter</kbd></button>` : '<p class="hint">Choose something from the list or the map to see what it is and how to get there.</p>';
      return;
    }
    const k = KIND[it.kind], going = d && d.key === it.key;
    const cash = it.pay ? `<p class="cash">Pays ${money(it.pay)}</p>` : it.price ? `<p class="cash">Costs ${money(it.price)}</p>` : '';
    this.cardEl.innerHTML = `
      <h6><img src="${this.icon(it.kind)}" alt="">${k.label}</h6>
      <h3>${it.name}</h3>
      <p class="where">${fmt(it.d)} to the ${WINDS[it.wind]} of you</p>
      ${it.brief ? `<p>${it.brief}</p>` : ''}${it.does ? `<p>${it.does}</p>` : ''}${cash}${it.note ? `<p class="note">${it.note}</p>` : ''}
      <button data-act="${going ? 'clear' : 'go'}">${going ? 'Clear destination' : 'Set as destination'} <kbd>Enter</kbd></button>`;
  }

  /** The thing under a point of the screen, if any. */
  under(mx, my) {
    let best = null, bd = 15;
    for (const p of this.drawn || []) {
      const d = Math.hypot(p.bx - mx, p.by - my);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  bind() {
    const cv = this.canvas;
    let drag = null;
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.offsetX, e.offsetY); }, { passive: false });
    cv.addEventListener('mousedown', (e) => { if (e.button === 0) drag = { x: e.clientX, y: e.clientY, far: 0 }; });
    addEventListener('mouseup', (e) => {
      if (!drag || !this.isOpen) { drag = null; return; }
      const still = drag.far < 5;
      drag = null;
      if (!still || e.target !== cv) return;
      const p = this.under(e.offsetX, e.offsetY);
      if (p && p.it.key !== 'goal' && p.it.key !== 'dest') this.select(p.it.key, false);
      else if (!p) { this.sel = null; this.rows(); this.card(); this.dirty = true; }
    });
    addEventListener('mousemove', (e) => {
      if (!this.isOpen) return;
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.far += Math.abs(dx) + Math.abs(dy);
        drag.x = e.clientX; drag.y = e.clientY;
        this.pan(-dx / this.view.s, -dy / this.view.s);
        return;
      }
      const p = e.target === cv ? this.under(e.offsetX, e.offsetY) : null, key = p ? p.it.key : null;
      if (key !== this.hover) { this.hover = key; this.dirty = true; }
      this.tipEl.classList.toggle('on', !!p);
      if (p) {
        this.tipEl.innerHTML = `<b>${p.it.name}</b><span>${KIND[p.it.kind].label}</span>`;
        this.tipEl.style.transform = `translate(${Math.min(this.W - 240, e.offsetX + 16)}px, ${Math.max(8, e.offsetY - 12)}px)`;
      }
    });
    cv.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const sp = this.span(), v = this.view, p = this.under(e.offsetX, e.offsetY);
      if (p && p.it.key !== 'goal') return this.go(p.it.key === 'dest' ? null : p.it);
      const x = v.cx + (e.offsetX - this.W / 2 - sp.ox) / v.s, z = v.cz + (e.offsetY - this.H / 2) / v.s;
      this.go({ key: 'spot', name: `A spot in ${L.areaName ? L.areaName(x, z) : 'the open'}`, kind: 'dest', x, z });
    });
    this.legendEl.addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (!li) return;
      if (li.dataset.group) this.toggle(KINDS.filter((k) => (li.dataset.group === 'turf' ? k.id === 'turf' : k.group === li.dataset.group)).map((k) => k.id));
      else if (li.dataset.kind && !KIND[li.dataset.kind].fixed) this.toggle([li.dataset.kind]);
    });
    this.rowsEl.addEventListener('click', (e) => { const li = e.target.closest('li[data-key]'); if (li) this.select(li.dataset.key); });
    this.rowsEl.addEventListener('dblclick', (e) => { const li = e.target.closest('li[data-key]'); if (li) this.go(this.items.find((i) => i.key === li.dataset.key)); });
    this.cardEl.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) this.go(b.dataset.act === 'go' ? this.items.find((i) => i.key === this.sel) : null);
    });
    this.searchEl.addEventListener('click', () => { this.typing = true; this.rows(); });
    addEventListener('resize', () => { if (this.isOpen) { this.size(); this.dirty = true; } });
    addEventListener('keydown', (e) => this.key(e), true);
  }

  go(it) {
    this.setDest(it || null);
    this.follow();
    this.rows();
    this.card();
    this.legend();
    this.dirty = true;
  }

  /** Keys while the map is open. They stop here, so that typing a name does not also play the game. */
  key(e) {
    if (!this.isOpen || e.metaKey || e.ctrlKey) return;
    if (!this.sheet.classList.contains('on')) { this.isOpen = false; return; }
    const k = e.code, step = 140 / this.view.s;
    e.stopImmediatePropagation();
    e.preventDefault();
    if (k === 'Escape') {
      if (this.filter || this.typing) { this.filter = ''; this.typing = false; this.rows(); this.dirty = true; } else this.close();
    } else if (k === 'KeyM' && !this.typing) this.close();
    else if (k === 'Slash') { this.typing = true; this.rows(); }
    else if ((k === 'ArrowDown' || k === 'ArrowUp') && !e.shiftKey) {
      const n = this.order.length;
      if (n) this.select(this.order[(this.order.indexOf(this.sel) + (k === 'ArrowDown' ? 1 : -1) + n + (this.sel ? 0 : k === 'ArrowDown' ? 0 : 1)) % n]);
    } else if (k === 'ArrowDown') this.pan(0, step);
    else if (k === 'ArrowUp') this.pan(0, -step);
    else if (k === 'ArrowLeft') this.pan(-step, 0);
    else if (k === 'ArrowRight') this.pan(step, 0);
    else if (k === 'Enter' || k === 'NumpadEnter') {
      const it = this.items.find((i) => i.key === this.sel);
      if (it) this.go(this.dest && this.dest.key === it.key ? null : it);
      else if (this.dest) this.go(null);
    } else if (k === 'Equal' || k === 'NumpadAdd') this.zoom(1.3);
    else if (k === 'Minus' || k === 'NumpadSubtract') this.zoom(1 / 1.3);
    else if (k === 'Home') { const me = this.g.focusPos; this.view.cx = me.x; this.view.cz = me.z; this.dirty = true; }
    else if (k === 'End') { Object.assign(this.view, this.fit()); this.dirty = true; }
    else if (/^Digit[1-6]$/.test(k)) {
      const group = KEYED[Number(k.slice(5)) - 1];
      this.toggle(KINDS.filter((q) => (group === 'turf' ? q.id === 'turf' : q.group === group)).map((q) => q.id));
    } else if (k === 'Backspace') {
      this.filter = this.filter.slice(0, -1);
      if (!this.filter) this.typing = false;
      this.rows();
      this.dirty = true;
    } else if (e.key.length === 1 && /[a-zA-Z0-9 &'é]/.test(e.key)) {
      this.filter += e.key;
      this.typing = true;
      this.rows();
      if (this.order.length && !this.order.includes(this.sel)) this.select(this.order[0]);
      this.dirty = true;
    }
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const g = this.g;
    if (g.state !== 'play') return;
    if (!this.ready) this.build();
    const open = this.sheet.classList.contains('on');
    if (open !== this.isOpen) open ? this.open() : (this.isOpen = false, this.tipEl.classList.remove('on'));
    const C = this.clock;
    if ((C.slow -= dt) <= 0) {
      C.slow = 0.5;
      this.collect();
      this.follow();
      if (this.isOpen) this.dirty = true;
    }
    if (this.isOpen) {
      if ((C.list -= dt) <= 0) { C.list = 2; this.rows(); this.card(); this.legend(); }
      if (this.dirty) this.draw();
    } else if ((C.mini -= dt) <= 0) {
      C.mini = 0.1;
      this.small();
    }
    this.point();
  }

  /** The lines on the main screen: where your destination is, and which way the job wants you. */
  point() {
    const g = this.g, me = g.focusPos, d = this.dest, way = this.wayEl;
    const m = g.camera.matrixWorld.elements, heading = Math.atan2(-m[8], -m[10]); // the way the camera looks, over the ground
    const aim = (el, x, z) => { el.style.transform = `rotate(${(-(Math.atan2(x - me.x, z - me.z) - heading) * 180) / Math.PI}deg)`; };
    way.classList.toggle('on', !!d);
    if (d) {
      const far = this.route && !this.route.straight ? this.route.length : Math.hypot(d.x - me.x, d.z - me.z);
      aim(way.firstChild, d.x, d.z);
      const text = `${fmt(far)} · ${wind(d.x - me.x, d.z - me.z)}`;
      if (this.wayName !== d.name) way.querySelector('b').textContent = this.wayName = d.name;
      if (this.wayText !== text) way.querySelector('em').textContent = this.wayText = text;
      // sit just under the Today block, however many lines that has
      const today = g.hud.el.today, top = today.classList.contains('off') ? 126 : today.offsetTop + today.offsetHeight + 14;
      if (this.wayTop !== top) way.style.top = (this.wayTop = top) + 'px';
    } else this.wayName = null;
    const goal = g.guide?.target;
    this.obj.classList.toggle('on', !!goal);
    if (goal) {
      aim(this.obj.firstChild, goal.x, goal.z);
      const w = wind(goal.x - me.x, goal.z - me.z);
      if (this.objText !== w) this.obj.lastChild.textContent = this.objText = w;
    }
  }
}
