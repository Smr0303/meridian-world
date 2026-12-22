import './streets.css';

/**
 * One small panel under "Today" that whoever is busy writes into: a turf fight, a side job, a race.
 * Each writer uses its own key, and the panel shows the one written to most recently.
 */
export function streetPanel(game) {
  if (game.streetPanel) return game.streetPanel;
  const el = document.createElement('div');
  el.className = 'streets';
  el.innerHTML = '<div class="eyebrow"></div><p></p><div class="sub"></div><div class="big"></div>';
  game.hud.root.insertBefore(el, game.hud.root.querySelector('.sheet')); // under the help and map sheets
  const parts = { title: el.querySelector('.eyebrow'), text: el.querySelector('p'), sub: el.querySelector('.sub'), big: el.querySelector('.big') };
  const shown = {};
  const put = (k, v) => { if (shown[k] !== v) { shown[k] = v; parts[k].textContent = v; } };
  let owner = null;
  const panel = {
    /**
     * Show something. `big` is an optional large figure such as a position or a countdown; `at` is
     * where to go now, and `name` what to call that place. The coach reads `state` and says it in
     * the block at the top left, so the player reads one place.
     */
    show(key, title, text, sub = '', big = '', at = null, name = '') {
      owner = key;
      panel.state = { key, title, text, sub, big, at, name };
      put('title', title); put('text', text); put('sub', sub); put('big', big);
      el.classList.add('on');
    },
    hide(key) {
      if (owner !== key) return;
      owner = null;
      panel.state = null;
      el.classList.remove('on');
    },
    get busy() { return owner; },
    state: null,
    el,
  };
  return (game.streetPanel = panel);
}
