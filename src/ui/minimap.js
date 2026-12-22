import { XS, ZS, ROAD, CITY, BLOCKS, blockRect, PARK, LAKE, RAIL_LEN, STATIONS, AIRPORT, PIER, LIGHTHOUSE, OBSERVATORY, HOME, TOWER, SEA, railAt, CITY2, LAND2, BLOCKS2, block2Rect, CAUSEWAY, MARINA } from '../world/layout.js';
import { heightAt } from '../world/terrain.js';

const X0 = -1600, X1 = 1280, Z0 = -1120, Z1 = 600, PPM = 0.8; // pixels per metre in the base drawing
const FILL = { res: '#3d4c57', home: '#3d4c57', apts: '#434f63', down: '#4a5270', tower: '#4a5270', civic: '#55566a', hospital: '#55566a', mall: '#55566a', cafe: '#4f5368', market: '#56584f', shops: '#4f5368', gym: '#3f6a4e', strip: '#6a4a66', plaza: '#4f5d68', village: '#4f5368' };

/** The island drawn once as a chart, then shown as a round locator and a full-screen map. */
export class Minimap {
  /** `world.pins`, if given, is a list of [name, x, z] drawn on the big map along with the built-in ones; it may grow at any time. */
  constructor(mini, big, world = null) {
    this.mini = mini.getContext('2d');
    this.big = big.getContext('2d');
    this.bigCanvas = big;
    this.world = world;
    const w = Math.round((X1 - X0) * PPM), h = Math.round((Z1 - Z0) * PPM);
    // the sheet takes the chart's own shape, now that it is wider than it is tall
    big.width = w;
    big.height = h;
    Object.assign(big.style, { aspectRatio: `${w} / ${h}`, width: `min(94vw, ${((86 * w) / h).toFixed(1)}vh)`, height: 'auto' });
    const base = (this.base = document.createElement('canvas'));
    base.width = w;
    base.height = h;
    const g = base.getContext('2d');
    const px = (x) => (x - X0) * PPM, pz = (z) => (z - Z0) * PPM;

    // land, shaded by height
    const cw = Math.ceil(w / 3), ch = Math.ceil(h / 3);
    const img = g.createImageData(cw, ch);
    for (let j = 0; j < ch; j++) {
      for (let i = 0; i < cw; i++) {
        const x = X0 + ((i + 0.5) * 3) / PPM, z = Z0 + ((j + 0.5) * 3) / PPM;
        const ht = heightAt(x, z), o = (j * cw + i) * 4;
        if (ht < SEA) { img.data[o + 3] = ht > SEA - 2.5 ? 70 : 0; img.data[o] = 70; img.data[o + 1] = 150; img.data[o + 2] = 170; continue; }
        const lit = Math.max(-1, Math.min(1, (heightAt(x - 6, z - 6) - ht) * -0.09));
        let r = 44, gg = 74, b = 79;
        if (ht < -0.3) { r = 122; gg = 116; b = 92; }
        else if (ht > 3) { const k = Math.min(1, ht / 200); r = 50 + k * 60; gg = 86 + k * 44; b = 74 + k * 34; }
        img.data[o] = r + lit * 26; img.data[o + 1] = gg + lit * 26; img.data[o + 2] = b + lit * 22; img.data[o + 3] = 255;
      }
    }
    const tmp = document.createElement('canvas');
    tmp.width = cw;
    tmp.height = ch;
    tmp.getContext('2d').putImageData(img, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.drawImage(tmp, 0, 0, w, h);

    const rect = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.fillRect(px(x0), pz(z0), (x1 - x0) * PPM, (z1 - z0) * PPM); };
    // streets and blocks
    rect(CITY.x0, CITY.z0, CITY.x1, CITY.z1, '#cfc8b8');
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
      const t = BLOCKS[j][i];
      if (t === 'park') continue;
      const R = blockRect(i, j);
      rect(R.x0, R.z0, R.x1, R.z1, FILL[t]);
    }
    rect(PARK.x0, PARK.z0, PARK.x1, PARK.z1, '#3f7f55');
    g.fillStyle = '#4ea3c9';
    g.beginPath();
    g.ellipse(px(LAKE.x), pz(LAKE.z), LAKE.rx * PPM, LAKE.rz * PPM, 0, 0, Math.PI * 2);
    g.fill();
    rect(XS[6] + ROAD / 2, ZS[1] - 6, 830, ZS[1] + 6, '#cfc8b8');
    // airport
    const A = AIRPORT, R = A.runway;
    rect(520, -74, 880, A.taxi.z - 9, '#6f747c');
    rect(R.x0, A.taxi.z - 9, R.x1, A.taxi.z + 9, '#7f858d');
    rect(R.x0, R.z - R.w / 2, R.x1, R.z + R.w / 2, '#aab0b8');
    for (const x of [R.x0 + 18, 784, R.x1 - 18]) rect(x - 9, A.taxi.z + 9, x + 9, R.z - R.w / 2, '#7f858d');
    rect(A.terminal.x - A.terminal.w / 2, A.terminal.z - 20, A.terminal.x + A.terminal.w / 2, A.terminal.z + 20, '#55566a');
    rect(PIER.x - 2.5, PIER.z0, PIER.x + 2.5, PIER.z1 + 12, '#b89a6c');
    // Marisol, its beach, its marina and the causeway
    rect(LAND2.x0, LAND2.z0, CITY2.x0, LAND2.z1, '#7a745c');
    rect(CITY2.x0, CITY2.z0, CITY2.x1, CITY2.z1, '#cfc8b8');
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
      const B = block2Rect(i, j);
      rect(B.x0, B.z0, B.x1, B.z1, FILL[BLOCKS2[j][i]]);
    }
    rect(CITY2.x1, CAUSEWAY.z - 6, CITY.x0, CAUSEWAY.z + 6, '#cfc8b8');
    rect(MARINA.x0 - 34, CITY2.z1, MARINA.x1 + 34, MARINA.z0 + 10, '#b9b2a2');
    for (const dx of [MARINA.x0 + 40, (MARINA.x0 + MARINA.x1) / 2, MARINA.x1 - 40]) rect(dx - 2, MARINA.z0 + 10, dx + 2, MARINA.z0 + 104, '#b89a6c');
    // the Skyline
    g.strokeStyle = '#ffb677';
    g.lineWidth = 2.4;
    g.setLineDash([7, 5]);
    g.beginPath();
    const p = {};
    for (let s = 0; s <= RAIL_LEN + 1; s += 12) {
      railAt(s, p);
      if (s === 0) g.moveTo(px(p.x), pz(p.z));
      else g.lineTo(px(p.x), pz(p.z));
    }
    g.closePath();
    g.stroke();
    g.setLineDash([]);
    for (const st of STATIONS) {
      g.fillStyle = '#0b1020';
      g.strokeStyle = '#ffb677';
      g.lineWidth = 2.4;
      g.beginPath();
      g.arc(px(st.x), pz(st.z), 6, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    this.px = px;
    this.pz = pz;
    this.labels = [
      ['Westwood', -325, -150], ['Central Park', -130, 74], ['Downtown', 195, 24], ['Civic Quarter', -65, -200], ['Harbor District', 0, 200],
      ['Harbor Beach', -200, 392], ['Northern Hills', -40, -700], ['Meridian International', 780, -230], ['Eastside', 326, -200],
      ['Marisol', -1010, -52], ['Coral Parade', -1290, -172], ['Marisol Beach', -1450, 344], ['Halcyon Causeway', -610, 104],
    ];
    this.pins = [
      ['Home', HOME.x, HOME.z], ['Meridian Tower', TOWER.x, TOWER.z], ['Lighthouse', LIGHTHOUSE.x, LIGHTHOUSE.z], ['Observatory', OBSERVATORY.x, OBSERVATORY.z],
      ['Halyard Arms', 80, 24], ['Bank', 50, 24], ['Velvet', 31, 231], ['Police', -105, -169], ['Hospital', 325, -196],
      ...STATIONS.map((s) => [s.name + ' station', s.x, s.z]),
    ];
  }

  marks(g, list, clampR, scale = 1) {
    for (const m of list) {
      if (!m.pos) continue;
      let x = m.x, y = m.y;
      if (clampR) {
        const d = Math.hypot(x, y);
        if (d > clampR) { x *= clampR / d; y *= clampR / d; }
      }
      g.save();
      g.translate(x, y);
      g.scale(scale, scale);
      if (m.kind === 'goal') {
        g.rotate(Math.PI / 4);
        g.fillStyle = '#ffb677';
        g.strokeStyle = '#0b1020';
        g.lineWidth = 2;
        g.fillRect(-6, -6, 12, 12);
        g.strokeRect(-6, -6, 12, 12);
      } else if (m.kind === 'me') {
        g.rotate(Math.PI - m.yaw);
        g.fillStyle = '#f3eee6';
        g.strokeStyle = '#0b1020';
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(0, -11);
        g.lineTo(8, 9);
        g.lineTo(0, 4.5);
        g.lineTo(-8, 9);
        g.closePath();
        g.stroke();
        g.fill();
      } else {
        g.fillStyle = m.color || '#f3eee6';
        g.strokeStyle = '#0b1020';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(0, 0, 5, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      g.restore();
    }
  }

  /** marks: [{ kind: 'me'|'goal'|'dot', pos, yaw?, color? }] */
  draw(focus, marks) {
    const g = this.mini, S = 336, zoom = 0.62;
    g.clearRect(0, 0, S, S);
    g.save();
    g.translate(S / 2, S / 2);
    g.scale(zoom, zoom);
    g.translate(-this.px(focus.x), -this.pz(focus.z));
    g.drawImage(this.base, 0, 0);
    g.restore();
    for (const m of marks) {
      if (!m.pos) continue;
      m.x = (m.pos.x - focus.x) * PPM * zoom;
      m.y = (m.pos.z - focus.z) * PPM * zoom;
    }
    g.save();
    g.translate(S / 2, S / 2);
    this.marks(g, marks, S / 2 - 16, 1.25);
    g.restore();
  }

  drawBig(marks) {
    const g = this.big, W = this.bigCanvas.width, H = this.bigCanvas.height;
    g.fillStyle = '#0d1a2c';
    g.fillRect(0, 0, W, H);
    g.drawImage(this.base, 0, 0, W, H);
    const k = W / this.base.width;
    g.textAlign = 'center';
    g.fillStyle = 'rgba(243,238,230,0.92)';
    g.font = 'italic 300 40px "Fraunces Variable", Georgia, serif';
    g.shadowColor = 'rgba(5,8,18,0.9)';
    g.shadowBlur = 10;
    for (const [name, x, z] of this.labels) g.fillText(name, this.px(x) * k, this.pz(z) * k);
    g.font = '600 18px "Hanken Grotesk Variable", system-ui, sans-serif';
    g.fillStyle = 'rgba(243,238,230,0.78)';
    for (const [name, x, z] of [...this.pins, ...((this.world && this.world.pins) || [])]) g.fillText(name.toUpperCase(), this.px(x) * k, this.pz(z) * k - 14);
    g.shadowBlur = 0;
    for (const m of marks) {
      if (!m.pos) continue;
      m.x = this.px(m.pos.x) * k;
      m.y = this.pz(m.pos.z) * k;
    }
    this.marks(g, marks, 0, 1.5);
  }
}
