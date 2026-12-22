import { Overlay } from './overlay.js';

const W = 420, H = 560, PRIZE_AT = 40, PRIZE = 10;

/**
 * Neon Dash, the machine by the door of the Pixel Palace. A coin a go: slide left and right,
 * let the blocks fall past, pick up the stars. It gets faster. Forty points wins a prize.
 */
export class Arcade {
  constructor(game) {
    this.g = game;
    this.best = 0;
    this.o = new Overlay(game, 'arcade');
    this.o.el.innerHTML = `
      <div class="card">
        <div class="head"><div><div class="eyebrow">Pixel Palace</div><h3>Neon Dash</h3></div><div class="wallet"><small>Best</small><span class="best">0</span></div></div>
        <canvas width="${W}" height="${H}"></canvas>
        <div class="foot"><span>A D or the arrow keys, or the mouse · ${PRIZE_AT} points wins $${PRIZE}</span><button data-act="leave">Walk away<kbd>Esc</kbd></button></div>
      </div>`;
    this.cv = this.o.el.querySelector('canvas');
    this.ctx = this.cv.getContext('2d');
    this.bestEl = this.o.el.querySelector('.best');
    this.held = {};
    this.state = 'idle';
    this.o.onKey = (code) => {
      this.held[code] = true;
      if ((code === 'Enter' || code === 'Space') && this.state === 'over') this.start();
    };
    this.o.onClose = () => { this.state = 'idle'; };
    addEventListener('keyup', (e) => { delete this.held[e.code]; });
    this.cv.addEventListener('mousemove', (e) => {
      const r = this.cv.getBoundingClientRect();
      this.aim = ((e.clientX - r.left) / r.width) * W;
    });
    this.o.el.addEventListener('click', (e) => {
      if (e.target.closest('[data-act="leave"]')) this.o.hide();
      else if (this.state === 'over' && e.target === this.cv) this.start();
    });
  }

  /** Put a coin in. Returns false if you have not got one. */
  open() {
    this.o.show();
    this.bestEl.textContent = this.best;
    return this.start();
  }

  start() {
    const L = this.g.life;
    if (L.money < 1) {
      this.state = 'over';
      this.message = 'No coins left.';
      this.paint();
      return false;
    }
    L.money -= 1;
    Object.assign(this, { state: 'play', x: W / 2, aim: null, score: 0, clock: 0, next: 0.6, star: 1.5, blocks: [], stars: [], paid: false, message: '', last: performance.now() });
    this.held = {};
    const tick = (now) => {
      if (this.state !== 'play' || !this.o.open) return;
      this.step(Math.min(0.05, (now - this.last) / 1000));
      this.last = now;
      this.paint();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return true;
  }

  /** Advance the game by dt seconds. Kept apart from the drawing so that it can be run from a script. */
  step(dt) {
    const h = this.held, pace = 1 + this.clock / 22;
    this.clock += dt;
    const move = (h.KeyD || h.ArrowRight ? 1 : 0) - (h.KeyA || h.ArrowLeft ? 1 : 0);
    if (move) { this.x += move * 330 * dt; this.aim = null; }
    else if (this.aim !== null) this.x += Math.max(-420 * dt, Math.min(420 * dt, this.aim - this.x));
    this.x = Math.max(18, Math.min(W - 18, this.x));
    if ((this.next -= dt) <= 0) {
      this.next = Math.max(0.26, 0.72 / pace) * (0.7 + Math.random() * 0.6);
      const w = 40 + Math.random() * 60;
      this.blocks.push({ x: Math.random() * (W - w), y: -24, w, v: 170 * pace + Math.random() * 60, hue: Math.floor(Math.random() * 3) });
    }
    if ((this.star -= dt) <= 0) {
      this.star = 1.2 + Math.random() * 1.4;
      this.stars.push({ x: 20 + Math.random() * (W - 40), y: -12, v: 150 * pace });
    }
    const py = H - 54;
    for (const b of this.blocks) {
      const was = b.y;
      b.y += b.v * dt;
      if (b.y + 22 > py - 12 && b.y < py + 12 && this.x + 14 > b.x && this.x - 14 < b.x + b.w) return this.crash();
      if (was <= H && b.y > H) this.score++;
    }
    for (const s of this.stars) {
      s.y += s.v * dt;
      if (!s.got && Math.abs(s.y - py) < 18 && Math.abs(s.x - this.x) < 24) { s.got = true; this.score += 5; }
    }
    this.blocks = this.blocks.filter((b) => b.y <= H + 30);
    this.stars = this.stars.filter((s) => !s.got && s.y <= H + 20);
  }

  crash() {
    const g = this.g;
    this.state = 'over';
    if (this.score > this.best) this.best = this.score;
    this.bestEl.textContent = this.best;
    if (this.score >= PRIZE_AT && !this.paid) {
      this.paid = true;
      g.life.money += PRIZE;
      g.audio.chime();
      this.message = `${this.score} points. The counter pays out $${PRIZE}.`;
    } else this.message = `${this.score} points.`;
    this.paint();
  }

  paint() {
    const c = this.ctx, py = H - 54;
    c.fillStyle = '#0b0a16';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(160, 107, 255, 0.22)';
    c.lineWidth = 1;
    for (let x = 30; x < W; x += 60) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    const off = ((this.clock || 0) * 140) % 60;
    for (let y = off; y < H; y += 60) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    for (const b of this.blocks || []) {
      c.fillStyle = ['#ff4fa8', '#3fe0ff', '#a06bff'][b.hue];
      c.shadowColor = c.fillStyle;
      c.shadowBlur = 14;
      c.fillRect(b.x, b.y, b.w, 22);
    }
    c.fillStyle = c.shadowColor = '#ffe45a';
    for (const s of this.stars || []) { c.beginPath(); c.arc(s.x, s.y, 7, 0, 6.283); c.fill(); }
    if (this.state !== 'idle') {
      c.fillStyle = c.shadowColor = '#54ffb0';
      c.beginPath();
      c.moveTo(this.x, py - 14); c.lineTo(this.x + 14, py + 12); c.lineTo(this.x - 14, py + 12);
      c.closePath();
      c.fill();
    }
    c.shadowBlur = 0;
    c.fillStyle = '#f3eee6';
    c.font = '600 16px "Hanken Grotesk Variable", system-ui, sans-serif';
    c.textAlign = 'left';
    c.fillText(String(this.score || 0), 14, 26);
    if (this.state === 'over') {
      c.fillStyle = 'rgba(5, 8, 18, 0.7)';
      c.fillRect(0, H / 2 - 70, W, 140);
      c.fillStyle = '#f3eee6';
      c.textAlign = 'center';
      c.font = 'italic 300 34px "Fraunces Variable", Georgia, serif';
      c.fillText(this.message, W / 2, H / 2 - 8, W - 30);
      c.font = '600 12px "Hanken Grotesk Variable", system-ui, sans-serif';
      c.fillStyle = '#ffb677';
      c.fillText(this.g.life.money >= 1 ? 'ENTER FOR ANOTHER GO · $1' : 'NO COINS LEFT', W / 2, H / 2 + 34);
    }
  }
}
