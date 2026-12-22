import './overlay.css';

/**
 * A panel drawn over the game that takes the keyboard while it is open: a card table, a shop
 * counter, an arcade screen. Escape closes it. While it is open you stand still and the keys
 * you press reach the panel, not the game.
 */
export class Overlay {
  constructor(game, cls) {
    this.g = game;
    this.el = document.createElement('div');
    this.el.className = 'panel ' + cls;
    game.hud.root.appendChild(this.el);
    this.open = false;
    this.onKey = null; // (code) => void
    this.onClose = null;
    this.stood = false;
    addEventListener('keydown', (e) => {
      if (!this.open || e.metaKey || e.ctrlKey) return;
      e.stopPropagation();
      e.preventDefault();
      if (e.code === 'Escape') this.hide();
      else if (!e.repeat) this.onKey?.(e.code);
    }, true);
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  show() {
    if (this.open) return;
    const g = this.g, p = g.player;
    this.open = true;
    g.input.keys.clear();
    g.input.release();
    g.combat.draw(false);
    this.stood = p.mode === 'foot';
    if (this.stood) { p.mode = 'busy'; p.pose = 'walk'; }
    this.el.classList.add('on');
  }

  hide() {
    if (!this.open) return;
    const p = this.g.player;
    this.open = false;
    this.el.classList.remove('on');
    if (this.stood && p.mode === 'busy') p.mode = 'foot';
    this.stood = false;
    this.onClose?.();
  }

  /** Call every frame with the game's input: the panel shuts if the game has taken control away. */
  watch(input) {
    if (this.open && !input) this.hide();
  }
}

export const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
