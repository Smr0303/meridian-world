const KEY = 'meridian-save-v2';

/** Write down everything worth keeping: what you have, who you know, what you own, what you have done. */
export function save(g) {
  const L = g.life, C = g.combat, S = g.social, E = g.empire, J = g.jobs;
  const data = {
    day: g.sky.day, hours: g.sky.hours,
    life: { money: L.money, health: L.health, armor: L.armor, energy: L.energy, food: L.food, mood: L.mood },
    guns: { owned: C.owned, ammo: C.ammo, mags: C.mags },
    social: { stage: S.stage, bond: S.bond, partner: S.partner, day: S.day },
    empire: { owned: E.owned, till: E.till },
    jobs: { done: J.done, found: J.packs.filter((p) => p.found).map((p) => p.i), robbed: J.robbed, best: J.cabBest },
    mods: Object.fromEntries(g.saves.map((s) => [s.key, s.get()])),
  };
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage is full or switched off: the game goes on without saving */ }
}

/** Put a saved game back. Returns the saved data, or null when there is none. */
export function load(g) {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
  if (!d || !d.life) return null;
  const L = g.life, C = g.combat, S = g.social, E = g.empire, J = g.jobs;
  Object.assign(L, d.life);
  Object.assign(C.owned, d.guns.owned);
  Object.assign(C.ammo, d.guns.ammo);
  Object.assign(C.mags, d.guns.mags);
  Object.assign(S, { stage: d.social.stage || {}, bond: d.social.bond || {}, partner: d.social.partner || null, day: d.social.day || {} });
  Object.assign(E.owned, d.empire.owned);
  Object.assign(E.till, d.empire.till);
  for (const a of E.list) E.paint(a);
  Object.assign(J.done, d.jobs.done);
  for (const p of J.packs) if (d.jobs.found.includes(p.i)) { p.found = true; p.mesh.visible = false; }
  J.robbed = d.jobs.robbed ?? -1;
  J.cabBest = d.jobs.best || 0;
  g.sky.day = d.day;
  for (const s of g.saves) if (d.mods && d.mods[s.key] !== undefined) s.set(d.mods[s.key]);
  return d;
}

export function wipe() {
  try { localStorage.removeItem(KEY); } catch { /* nothing to remove */ }
}
