/** Keyboard and mouse state. `hit` is true only on the frame a key went down. */
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.dx = 0;
    this.dy = 0;
    this.wheel = 0;
    this.dragging = false;
    this.buttons = new Set();
    this.clicked = new Set();
    this.enabled = false;
    this.lastLook = -10;
    this.now = 0;

    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.buttons.clear(); });

    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      this.dragging = true;
      this.buttons.add(e.button);
      // the first left click only captures the mouse
      if (this.locked || e.button !== 0) this.clicked.add(e.button);
      if (!this.locked) canvas.requestPointerLock?.()?.catch?.(() => {});
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mouseup', (e) => {
      this.dragging = false;
      this.buttons.delete(e.button);
    });
    addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      if (document.pointerLockElement === canvas || this.dragging) {
        this.dx += e.movementX;
        this.dy += e.movementY;
        this.lastLook = this.now;
      }
    });
    canvas.addEventListener('wheel', (e) => {
      this.wheel += e.deltaY;
      e.preventDefault();
    }, { passive: false });
  }

  get locked() {
    return document.pointerLockElement === this.canvas;
  }

  down(...codes) {
    return codes.some((c) => this.keys.has(c));
  }

  hit(...codes) {
    return codes.some((c) => this.pressed.has(c));
  }

  /** Mouse buttons: 0 left, 2 right. `mouseHit` is true only on the frame the button went down. */
  mouseDown(button) {
    return this.buttons.has(button);
  }

  mouseHit(button) {
    return this.clicked.has(button);
  }

  /** -1, 0 or 1 from a pair of opposing key groups. */
  axis(neg, pos) {
    return (this.down(...pos) ? 1 : 0) - (this.down(...neg) ? 1 : 0);
  }

  endFrame(dt) {
    this.pressed.clear();
    this.clicked.clear();
    this.dx = this.dy = this.wheel = 0;
    this.now += dt;
  }

  release() {
    if (document.pointerLockElement) document.exitPointerLock();
  }
}
