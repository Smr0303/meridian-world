import * as THREE from 'three';
import './airwater.css';
import { clamp } from '../core/util.js';
import { SEA } from '../world/layout.js';

// each look is a filter on the picture while you frame it, and the same filter on the file you save
const LOOKS = [
  { name: 'Natural', css: 'none' },
  { name: 'Warm', css: 'sepia(0.3) saturate(1.25) brightness(1.04) contrast(1.05)' },
  { name: 'Black and white', css: 'grayscale(1) contrast(1.25) brightness(1.03)' },
  { name: 'Vivid', css: 'saturate(1.6) contrast(1.12)' },
  { name: 'Faded film', css: 'sepia(0.14) saturate(0.7) contrast(0.85) brightness(1.08)' },
  { name: 'Blue hour', css: 'hue-rotate(-16deg) saturate(1.25) brightness(0.94) contrast(1.08)' },
];
const REACH = 160; // how far the camera may wander from where you stand, metres
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

let photo = null;
// Taken as this module is first loaded, ahead of the phone, the map and the cheat box (main.js imports it
// early on purpose), so that while photo mode is open nothing else hears the keys or the mouse.
addEventListener('keydown', (e) => photo?.key(e), true);
addEventListener('keyup', (e) => photo?.up(e), true);
addEventListener('mousemove', (e) => photo?.move(e), true);
addEventListener('mousedown', (e) => photo?.press(e), true);
addEventListener('mouseup', () => photo && (photo.dragging = false), true);
addEventListener('wheel', (e) => photo?.wheel(e), { capture: true, passive: false });

/**
 * Photo mode, on P. The world stops (`game.rate` 0) and the display hides; a free camera flies
 * with W A S D, Q and E (or Space and Shift) for down and up, the mouse to look and the wheel to
 * zoom, within REACH of where you stand. C changes the look, [ and ] the time of day, Enter saves
 * the picture as a PNG, H tucks the key line away, P or Escape puts everything back as it was.
 */
export class Photo {
  constructor(game) {
    const g = (this.g = game);
    photo = this;
    this.open = false;
    this.look = 0;
    this.held = new Set();
    this.dragging = false;
    this.pos = new THREE.Vector3();
    this.home = new THREE.Vector3();
    this.yaw = this.pitch = this.hold = this.last = 0;
    this.fov = 50;
    this.said = '';
    this.bar = document.createElement('div');
    this.bar.className = 'aw-photo';
    this.flashEl = document.createElement('div');
    this.flashEl.className = 'aw-flash';
    document.body.append(this.bar, this.flashEl);
    g.world.tick.push(() => this.frame());
    // the help sheet said P hides the display; it now opens this
    for (const li of g.hud.root.querySelectorAll('.help-grid li')) {
      if (/Hide the display/.test(li.textContent)) li.innerHTML = '<kbd>P</kbd> Photo mode: stop the world, fly the camera, save a picture';
    }
  }

  /** Stop the world and take the camera. */
  enter() {
    const g = this.g, cam = g.camera;
    if (this.open || g.camHeld || g.state !== 'play') return;
    this.open = true;
    g.camHeld = 'photo';
    this.rate = g.rate;
    g.rate = 0;
    g.input.keys.clear();
    this.held.clear();
    this.saved = { fov: cam.fov, near: cam.near };
    this.pos.copy(cam.position);
    this.home.copy(g.focusPos);
    const d = cam.getWorldDirection(_v);
    this.yaw = Math.atan2(d.x, d.z);
    this.pitch = Math.asin(clamp(d.y, -1, 1));
    this.fov = cam.fov;
    this.last = performance.now();
    this.said = '';
    g.hud.root.classList.add('photo');
    this.bar.classList.remove('tucked');
    this.bar.classList.add('on');
    this.paint();
  }

  /** Everything back as it was. */
  leave() {
    const g = this.g, cam = g.camera;
    this.open = false;
    this.dragging = false;
    this.held.clear();
    g.rate = this.rate;
    if (g.camHeld === 'photo') g.camHeld = null;
    cam.fov = this.saved.fov;
    cam.near = this.saved.near;
    cam.updateProjectionMatrix();
    g.renderer.domElement.style.filter = '';
    g.hud.root.classList.remove('photo');
    this.bar.classList.remove('on');
  }

  /** Every frame, after the game's own camera has been placed: put ours where it should be. */
  frame() {
    if (!this.open) return;
    const g = this.g, cam = g.camera, k = this.held, now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000); // the world's clock is stopped, so ours runs on the wall clock
    this.last = now;
    const ax = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), az = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    const ay = (k.has('KeyE') || k.has('Space') ? 1 : 0) - (k.has('KeyQ') || k.has('ShiftLeft') || k.has('ShiftRight') ? 1 : 0);
    // a slow start for fine framing, quicker the longer a key is held
    this.hold = ax || ay || az ? this.hold + dt : 0;
    const speed = 3.5 * (1 + Math.min(this.hold, 3) * 2.8);
    const cp = Math.cos(this.pitch), fx = Math.sin(this.yaw) * cp, fy = Math.sin(this.pitch), fz = Math.cos(this.yaw) * cp;
    const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw), p = this.pos;
    p.x += (fx * az + rx * ax) * speed * dt;
    p.y += (fy * az + ay) * speed * dt;
    p.z += (fz * az + rz * ax) * speed * dt;
    _v.subVectors(p, this.home);
    const far = _v.length();
    if (far > REACH) p.copy(this.home).addScaledVector(_v, REACH / far);
    const floor = Math.max(g.world.physics.h(p.x, p.z), SEA) + 0.35;
    if (p.y < floor) p.y = floor;
    cam.position.copy(p);
    cam.lookAt(_w.set(p.x + fx, p.y + fy, p.z + fz));
    cam.fov = this.fov;
    cam.near = 0.1;
    cam.updateProjectionMatrix();
  }

  key(e) {
    if (!this.open || e.metaKey || e.ctrlKey) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    this.held.add(e.code);
    if (e.repeat) return;
    const g = this.g;
    if (e.code === 'KeyP' || e.code === 'Escape') return this.leave();
    if (e.code === 'KeyC') {
      this.look = (this.look + 1) % LOOKS.length;
      g.audio.blip?.(true);
    } else if (e.code === 'Enter' || e.code === 'NumpadEnter') return this.snap();
    else if (e.code === 'KeyH') return this.bar.classList.toggle('tucked');
    else if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
      g.sky.setTime(g.sky.hours + (e.code === 'BracketRight' ? 0.5 : -0.5));
      const h = ((g.sky.hours % 24) + 24) % 24;
      this.said = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
    } else if (e.code === 'KeyR') {
      this.pos.copy(g.focusPos).add(_v.set(-Math.sin(this.yaw) * 4, 1.8, -Math.cos(this.yaw) * 4));
      this.said = 'Back beside you';
    } else return;
    this.paint();
  }

  /** A key let go: ours to forget, and the game's too (it may have been held before photo mode opened). */
  up(e) {
    if (this.open) this.held.delete(e.code);
  }

  move(e) {
    if (!this.open) return;
    e.stopImmediatePropagation();
    if (document.pointerLockElement !== this.g.renderer.domElement && !this.dragging) return;
    const k = 0.0022 * (this.fov / 50); // a long lens turns slowly
    this.yaw -= e.movementX * k;
    this.pitch = clamp(this.pitch - e.movementY * k, -1.5, 1.5);
  }

  press(e) {
    if (!this.open) return;
    e.stopImmediatePropagation();
    this.dragging = true;
    const c = this.g.renderer.domElement;
    if (document.pointerLockElement !== c) c.requestPointerLock?.()?.catch?.(() => {});
  }

  wheel(e) {
    if (!this.open) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.fov = clamp(this.fov * (1 + e.deltaY * 0.0012), 10, 95);
    this.paint();
  }

  /** Save what is on screen, with the look, as a PNG. */
  snap() {
    const g = this.g, look = LOOKS[this.look];
    g.audio.click();
    // read the canvas just after the next frame has been drawn into it, before the page shows it and clears it
    requestAnimationFrame(() => {
      const src = g.renderer.domElement, c = document.createElement('canvas');
      c.width = src.width;
      c.height = src.height;
      const x = c.getContext('2d');
      x.filter = look.css;
      x.drawImage(src, 0, 0);
      c.toBlob((blob) => {
        if (!blob) { this.said = 'The picture could not be saved'; return this.paint(); }
        const d = new Date(), two = (n) => String(n).padStart(2, '0'), a = document.createElement('a');
        a.download = `meridian-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.png`;
        a.href = URL.createObjectURL(blob);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        this.said = `Saved ${a.download} to your downloads`;
        this.paint();
      }, 'image/png');
      const f = this.flashEl;
      f.classList.add('on');
      requestAnimationFrame(() => f.classList.remove('on'));
    });
  }

  /** The line of keys, the look, the lens. */
  paint() {
    const look = LOOKS[this.look], mm = Math.round(12 / Math.tan((this.fov * Math.PI) / 360));
    this.g.renderer.domElement.style.filter = look.css === 'none' ? '' : look.css;
    this.bar.innerHTML = `<b>Photo mode</b><span><kbd>W A S D</kbd>Fly</span><span><kbd>Q</kbd><kbd>E</kbd>Down, up</span>`
      + `<span><kbd>Mouse</kbd>Look, scroll to zoom: ${mm} mm</span><span><kbd>C</kbd>Look: <i class="look">${look.name}</i></span>`
      + `<span><kbd>[</kbd><kbd>]</kbd>Time of day</span><span><kbd>R</kbd>Back beside you</span><span><kbd>Enter</kbd>Save the picture</span>`
      + `<span><kbd>H</kbd>Hide these keys</span><span><kbd>P</kbd>Back to the game</span>${this.said ? `<span class="said">${this.said}</span>` : ''}`;
  }
}
