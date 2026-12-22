import * as THREE from 'three';
import { clamp, lerp } from '../core/util.js';
import { HOME, TOWER, AIRPORT, RAIL } from '../world/layout.js';

const CUT = 0.38;
const _p = new THREE.Vector3(), _l = new THREE.Vector3(), _q = new THREE.Quaternion();

/**
 * The opening: a loading mark, a gate, a six-shot film that runs night into morning,
 * the title, and one unbroken move from the sky down to your own front path.
 */
export class Intro {
  constructor(root) {
    root.innerHTML = `
      <div class="bars"></div>
      <p class="caption"></p>
      <div class="skip"><kbd>Enter</kbd> Skip</div>
      <div class="title-card">
        <div class="meridian-line"></div>
        <h1 class="title" aria-label="Meridian">${[...'Merid'].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}<span class="sunny" style="--i:5">ı<b></b></span><span style="--i:6">a</span><span style="--i:7">n</span></h1>
        <p class="tagline">A world of your own.</p>
        <button class="begin" type="button">Begin your day</button>
      </div>
      <div class="boot">
        <svg class="mark" viewBox="0 0 92 92" aria-hidden="true"><circle class="ring" cx="46" cy="50" r="30" /><path d="M46 6 V88" /><circle class="dot" cx="46" cy="20" r="5.5" /></svg>
        <div class="boot-status">Waking</div>
        <div class="boot-bar"><i></i></div>
        <button class="enter" type="button" disabled>Enter Meridian</button>
        <div class="boot-note">Sound on. A keyboard and mouse.</div>
      </div>`;
    const $ = (s) => root.querySelector(s);
    this.el = {
      boot: $('.boot'), status: $('.boot-status'), bar: $('.boot-bar i'), enter: $('.enter'), note: $('.boot-note'),
      bars: $('.bars'), caption: $('.caption'), skip: $('.skip'), card: $('.title-card'), begin: $('.begin'), line: $('.meridian-line'), sunny: $('.sunny'),
    };
    this.cut = document.createElement('div');
    this.cut.style.cssText = 'position:absolute;inset:0;background:#05070f;opacity:0;pointer-events:none';
    root.prepend(this.cut);
    this.t = 0;
    this.phase = 'boot';
    this.shot = -1;
    this.swoopT = 0;
    this.from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 50 };
    this.ghost = new THREE.PerspectiveCamera();
    this.orbit = 0;
  }

  progress(p, text) {
    this.el.bar.style.width = Math.round(p * 100) + '%';
    this.el.status.textContent = text;
  }

  /** Show the gate and resolve when the visitor steps through. */
  gate() {
    this.progress(1, 'Ready');
    this.el.enter.disabled = false;
    this.el.enter.classList.add('ready');
    this.el.note.classList.add('ready');
    return new Promise((resolve) => {
      const go = () => {
        removeEventListener('keydown', key);
        this.el.boot.classList.add('gone');
        setTimeout(() => this.el.boot.remove(), 1600);
        resolve();
      };
      const key = (e) => (e.code === 'Enter' || e.code === 'Space') && go();
      this.el.enter.addEventListener('click', go, { once: true });
      addEventListener('keydown', key);
    });
  }

  start(game) {
    const g = (this.g = game);
    this.phase = 'film';
    this.t = 0;
    this.el.bars.classList.add('on');
    this.el.skip.classList.add('on');
    g.sky.rate = 0;
    const H = { x: HOME.x, z: HOME.z }, R = AIRPORT.runway;
    // each shot: [seconds, caption, hours from, hours to, camera(u) writing _p (eye) and _l (look-at), fov]
    this.shots = [
      [8.5, 'Before the day, there is a place.', 5.12, 5.62, (u) => {
        _p.set(lerp(-1950, -1120, u), lerp(430, 235, u), lerp(560, 330, u));
        _l.set(120, 50, -40);
      }, 42],
      [7.5, 'A home to wake up in.', 5.62, 6.12, (u) => {
        _p.set(lerp(H.x - 150, H.x - 44, u), lerp(52, 9.5, u), lerp(H.z + 92, H.z + 20, u));
        _l.set(H.x + lerp(10, 60, u), lerp(8, 12, u), H.z - lerp(4, 0, u));
      }, 46],
      [6.5, 'Streets, and somewhere to be.', 6.12, 6.45, (u) => {
        _p.set(lerp(-34, -22, u), lerp(5, 62, u), lerp(190, 84, u));
        _l.set(TOWER.x - 6, lerp(34, 96, u), TOWER.z + 10);
      }, 50],
      [6.5, 'A line that carries you across it.', 6.45, 6.7, (u) => {
        const t = g.train.pos;
        _p.set(t.x + lerp(52, 30, u), RAIL.y + lerp(5, 2.2, u), t.z + lerp(34, 22, u));
        _l.set(t.x + 10, RAIL.y + 2.4, t.z);
      }, 40],
      [7.5, 'And a sky, for when the ground is not enough.', 6.7, 6.92, (u) => {
        const a = g.airliner.pos;
        _p.set(R.x1 - lerp(40, 70, u), lerp(2.2, 4, u), R.z + 30);
        _l.set(a.x, a.y + 5, a.z);
      }, 38],
    ];
    this.shotStart = 0;
    this.enterShot(0);
    this.onKey = (e) => {
      if (e.code !== 'Enter' && e.code !== 'Space' && e.code !== 'Escape') return;
      if (this.phase === 'film') this.toTitle();
      else if (this.phase === 'title' && this.titleT > 2.5 && e.code !== 'Escape') this.begin();
    };
    addEventListener('keydown', this.onKey);
    this.el.begin.addEventListener('click', () => this.begin());
  }

  enterShot(i) {
    const g = this.g;
    this.shot = i;
    this.shotStart = this.t;
    this.el.caption.classList.remove('on');
    setTimeout(() => {
      if (this.shot !== i || this.phase !== 'film') return;
      this.el.caption.textContent = this.shots[i][1];
      this.el.caption.classList.add('on');
    }, 650);
    if (i === 3) g.train.warp(60, 25);
    if (i === 4) {
      g.airliner.depart();
      g.airliner.d = 150;
    }
  }

  toTitle() {
    if (this.phase !== 'film') return;
    const g = this.g;
    this.phase = 'title';
    this.titleT = 0;
    this.el.caption.classList.remove('on');
    this.el.skip.classList.remove('on');
    this.el.bars.classList.remove('on');
    g.sky.setTime(6.96);
    this.orbit = 2.2;
    setTimeout(() => {
      // run the meridian line through the dot of the i
      const r = this.el.sunny.getBoundingClientRect();
      this.el.line.style.setProperty('--line-x', r.left + r.width / 2 + 'px');
      this.el.card.classList.add('on');
      g.audio.swell();
    }, 450);
  }

  begin() {
    if (this.phase !== 'title') return;
    const g = this.g, cam = g.camera;
    this.phase = 'swoop';
    this.swoopT = 0;
    this.el.card.classList.add('out');
    this.from.p.copy(cam.position);
    this.from.q.copy(cam.quaternion);
    this.from.fov = cam.fov;
    g.sky.setTime(7);
    g.sky.rate = 1 / 60;
    g.audio.setMusic(0.42, 5);
    g.rig.snap(g.focus());
    removeEventListener('keydown', this.onKey);
  }

  update(dt) {
    const g = this.g, cam = g.camera;
    this.t += dt;
    if (this.phase === 'film') {
      const s = this.shots[this.shot];
      const local = this.t - this.shotStart, u = clamp(local / s[0], 0, 1);
      g.sky.setTime(lerp(s[2], s[3], u));
      s[4](u); // linear travel: the cuts hide the ends
      cam.position.copy(_p);
      cam.lookAt(_l);
      cam.fov = s[5];
      cam.near = 0.5;
      cam.updateProjectionMatrix();
      this.cut.style.opacity = Math.max(1 - local / CUT, 1 - (s[0] - local) / CUT, this.shot === 0 ? 1 - local / 2.2 : 0);
      if (local >= s[0]) {
        if (this.shot + 1 < this.shots.length) this.enterShot(this.shot + 1);
        else this.toTitle();
      }
    } else if (this.phase === 'title') {
      this.titleT += dt;
      this.orbit += dt * 0.022;
      g.sky.setTime(Math.min(7, g.sky.hours + dt * 0.004));
      const rad = 1040;
      cam.position.set(-20 + Math.sin(this.orbit) * -rad, 240, 30 + Math.cos(this.orbit) * rad * 0.8);
      cam.lookAt(_l.set(40, 70, -30));
      cam.fov = 48;
      cam.near = 1;
      cam.updateProjectionMatrix();
      this.cut.style.opacity = Math.max(0, 1 - this.titleT / 0.9);
    } else if (this.phase === 'swoop') {
      // one continuous move from the title orbit to the camera you will play with
      this.swoopT += dt;
      const D = 4.4, u = clamp(this.swoopT / D, 0, 1), k = u * u * u * (u * (u * 6 - 15) + 10);
      g.rig.update(0, null, g.focus(), this.ghost);
      cam.position.lerpVectors(this.from.p, this.ghost.position, k);
      cam.position.y += Math.sin(u * Math.PI) * 26 * (1 - u);
      cam.quaternion.copy(this.from.q).slerp(_q.copy(this.ghost.quaternion), k);
      cam.fov = lerp(this.from.fov, this.ghost.fov, k);
      cam.near = 0.3;
      cam.updateProjectionMatrix();
      if (u > 0.72 && !this.hudShown) {
        this.hudShown = true;
        g.hud.show(true);
      }
      if (u >= 1) {
        this.phase = 'done';
        this.el.card.remove();
        g.startPlay();
      }
    }
  }
}
