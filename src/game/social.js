import * as THREE from 'three';
import { CURB } from '../world/layout.js';
import { clamp, hdr } from '../core/util.js';

// what people say, by name. Dates are met at Velvet, friends around town, family at home.
const SAY = {
  Maya: ['“I design boats. Mostly ones nobody can afford.”', '“You dance? Everyone says they dance.”'],
  Sofia: ['“I fly the morning shuttle out of Meridian International.”', '“Buy me something with lime in it and I will tell you the rest.”'],
  Elena: ['“I run the gallery on Park Avenue. You have walked past it.”', '“I like people who look at things properly.”'],
  Zara: ['“I am a surgeon. Tonight I am nobody’s surgeon.”', '“You are braver than you look. Slightly.”'],
  Dev: ['“You hit like you mean it. I train here most days.”', '“Trouble? Say the word and I am in.”'],
  Luis: ['“Nice wheels. I can make anything go faster, or disappear.”', '“You drive, I will watch the mirrors.”'],
  Nika: ['“I know everybody at this market and what they owe.”', '“If it gets loud, I would rather be standing next to you.”'],
  Mum: ['“You look thin. Sit down, I have made too much again.”', '“Whatever you are mixed up in, be home for dinner.”', '“Your father worries. He just does it quietly.”'],
  Dad: ['“The house suits you. Do not let it change you.”', '“Check the oil in that roadster once in a while.”', '“Here. For petrol. Do not tell your mother.”'],
  Kai: ['“Let me drive the Vento. Once. Around the block.”', '“You are going somewhere interesting. I can tell.”'],
  Mia: ['“Best of three? You still cannot return my serve.”', '“Bring someone nice home for once.”'],
};
const PARTY_COST = 800, PARTY_HOURS = 8, RING = 2500, JOB_AT = 65;
const FRIENDS = ['Dev', 'Luis', 'Nika', 'Kai'];
const GUN = { Dev: 'shotgun', Kai: 'pistol', Luis: 'smg', Nika: 'smg' };
// when each friend has somewhere else to be: [from hour, to hour, what they say]
const BUSY = {
  Dev: [7, 9, '“In the ring until nine. After that.”'],
  Luis: [9, 17, '“On shift until five. Unless it is urgent.”'],
  Nika: [6, 11, '“The market is open. After eleven.”'],
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * The people in your life: family at the house, friends who will come along and back you up,
 * people you meet at Velvet and may end up with or marry, and the parties you throw.
 */
export class Social {
  constructor(game) {
    const g = (this.g = game), w = g.world, F = w.places.clubFloor;
    this.stage = {}; // how far things have gone with each person
    this.bond = {}; // how much your partner thinks of you, 0..100
    this.day = {}; // the day a once-a-day thing was last done, by key
    this.partner = null;
    this.married = null;
    this.ring = false; // you are carrying an engagement ring
    this.wrongs = {}; // times an evening out with her has gone badly
    this.standing = { Dev: 45, Luis: 45, Nika: 45, Kai: 60 }; // what each friend thinks of you, 0..100
    this.seen = {}; // the day each friend was last with you
    this.jobDone = {}; // friends whose own job is finished
    this.log = []; // the last few things people have said to you: { from, text, day, hours }
    this.out = null; // the stander record of whoever you are out with
    this.dancing = 0;
    this.with = null;
    this.partyEnds = null; // { day, hours } while a party is on
    this.people = w.standers.filter((s) => s.name);
    // a place to stand in front of each of them
    for (const s of this.people) {
      const at = new THREE.Vector3(s.pos.x + Math.sin(s.yaw) * 1.1, s.pos.y, s.pos.z + Math.cos(s.yaw) * 1.1);
      w.spots.push({ pos: at, r: 1.5, when: () => this.free(s), label: () => this.label(s), act: () => this.act(s) });
      // whoever you marry is at the house at every hour, not only in the daytime
      if (s.role === 'partner') s.show = () => this.partner === s.name && (this.married === s.name || (g.sky.hours >= 8 && g.sky.hours < 20));
    }
    // things to do together, wherever they are done
    const P = w.places;
    const outing = (pos, r, label, act) => w.spots.push({ pos, r, first: true, when: () => !!this.out && this.near(this.out, 9), label: () => label(this.out.name), act });
    outing(P.cafeCounter || P.cafeDoor, 2.6, (n) => `Dinner with ${n} · $40`, () => this.treat('dinner'));
    outing(P.pierEnd, 5, (n) => `Watch the sea with ${n}`, () => this.treat('sea'));
    outing(P.lakeBench, 4, (n) => `Sit by the lake with ${n}`, () => this.treat('lake'));
    this.jeweller();
    // the lit floor at Velvet: a grid of tiles whose colours move with the beat
    const NX = 6, NZ = 4, geo = new THREE.PlaneGeometry(F.w, F.d, NX, NZ).rotateX(-Math.PI / 2).toNonIndexed();
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
    this.tiles = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.tiles.position.copy(F.at);
    this.tiles.rotation.y = F.yaw;
    this.tiles.userData.noAO = true;
    w.scene.add(this.tiles);
    this.count = NX * NZ;
    this.beat = -1;
    this.loud = 0;
    // coloured lamps by the pool that only burn during a party
    this.lamps = w.lights.filter((l) => l.party);
    for (const l of this.lamps) l.py = l.pos.y;
    this.lit = null;
    this.watch = null; // the job that was running last frame, to see how it ended
    this.lastDay = 0;
    g.saves.push({
      key: 'ties',
      get: () => ({ standing: this.standing, seen: this.seen, jobDone: this.jobDone, ring: this.ring, married: this.married, wrongs: this.wrongs, log: this.log }),
      set: (d) => {
        Object.assign(this.standing, d.standing);
        Object.assign(this, { seen: d.seen || {}, jobDone: d.jobDone || {}, ring: !!d.ring, married: d.married || null, wrongs: d.wrongs || {}, log: d.log || [] });
        g.life.married = !!this.married;
      },
    });
  }

  get party() {
    return !!this.partyEnds;
  }

  /** Is this person at their post and in a state to be spoken to? */
  free(s) {
    const n = s.person;
    return !!n && !n.fall && !n.dead && !n.away && n.state !== 'cower' && (!s.show || s.show());
  }

  near(s, d) {
    const n = s.person, p = this.g.player.pos;
    return !!n && Math.hypot(n.x - p.x, n.z - p.z) < d;
  }

  /** The record of a person by name; with a role, the one that plays it (a partner is also met at the club). */
  who(name, role) {
    return this.people.find((s) => s.name === name && (role ? s.role === role : s.role !== 'partner')) || this.people.find((s) => s.name === name);
  }

  once(key) {
    const day = this.g.sky.day;
    if (this.day[key] === day) return false;
    this.day[key] = day;
    return true;
  }

  /** Remember something somebody said, for the phone's message list. */
  note(from, text) {
    const sky = this.g.sky;
    this.log.unshift({ from, text, day: sky.day, hours: sky.hours });
    this.log.length = Math.min(this.log.length, 12);
  }

  title(name) {
    return name === 'Mum' ? 'Your mother' : name === 'Dad' ? 'Your father' : name;
  }

  say(name, i) {
    const lines = SAY[name], text = lines[i % lines.length];
    this.note(this.title(name), text);
    this.g.hud.toast(`${this.title(name)}: ${text}`);
  }

  // ---------------------------------------------------------------- what friends think of you
  /** Move a friend's standing. Crossing the line where they trust you with their own business says so. */
  rate(name, by, quiet = false) {
    if (!(name in this.standing)) return;
    const was = this.standing[name], now = (this.standing[name] = clamp(was + by, 0, 100));
    if (was < JOB_AT && now >= JOB_AT && !this.jobDone[name] && JOBS[name]) {
      const text = '“I have something of my own that needs doing. Come and find me, or call.”';
      this.note(name, text);
      this.g.hud.toast(`${name}: ${text}`);
    } else if (!quiet && by <= -4) this.g.hud.toast(`${name} thinks less of you for that.`);
  }

  /** How well a friend fights for you: better the more they think of you. */
  skill(n) {
    return 0.7 + ((this.standing[n.name] ?? 50) / 100) * 0.6;
  }

  /** Called when somebody stops being with you. `mid` is true if it happened in the middle of a fight. */
  left(n, mid) {
    if (!(n.name in this.standing)) return;
    this.seen[n.name] = this.g.sky.day;
    if (mid && n.crew && n.crew.fights) this.rate(n.name, -6);
  }

  /** Called when a friend is put on the ground beside you. */
  down(n) {
    this.rate(n.name, -4, true);
    this.g.hud.toast(`${n.name} is down. They will get up.`);
  }

  /** What a friend, a partner or family says when the phone rings: { ok, text }. `ok` means they are coming. */
  answer(s) {
    const g = this.g, name = s.name, h = g.sky.hours, n = s.person, asleep = h >= 0.5 && h < 6.5;
    const no = (text) => ({ ok: false, text });
    if (!n || n.fall || n.dead) return no('No answer.');
    if (g.crew.has(n)) return no(`${name} is standing next to you.`);
    if (s.role === 'mother' || s.role === 'father' || s.role === 'sister') {
      if (asleep) return no('No answer. The house is asleep.');
      const lines = SAY[name];
      return { ok: false, chat: true, text: lines[(g.sky.day + Math.floor(h)) % lines.length] };
    }
    if (s.role === 'partner') {
      if (asleep && this.married !== name) return no('No answer. She is asleep.');
      if (g.heat.level) return no('“Call me when the police have stopped looking for you.”');
      if ((this.bond[name] || 0) < 8) return no('It rings out.');
      if (this.out) return no('You are already out with someone.');
      return { ok: true, text: '“Give me a few minutes. I will find you.”' };
    }
    const st = this.standing[name] ?? 50;
    if (asleep) {
      this.rate(name, -2, true);
      return no(`${name} does not pick up. It is the middle of the night.`);
    }
    if (st < 15) return no('It rings out.');
    const busy = BUSY[name];
    if (busy && h >= busy[0] && h < busy[1] && st < 60) return no(busy[2]);
    if (g.heat.level >= 3 && st < 70) return no('“Not with that much heat on you. Lose them first.”');
    if (g.crew.list.length >= 3) return no('“You have company enough already.”');
    return { ok: true, text: st >= 70 ? '“Already moving. Stay where you are.”' : '“On my way.”' };
  }

  /** They turn up where you are and fall in with you. */
  summon(s) {
    const g = this.g, n = s.person;
    if (!n || g.crew.has(n) || n.dead) return;
    const from = g.vehicle ? null : g.crew.arrival();
    if (s.role === 'partner') {
      this.out = s;
      this.outWrong = false;
      g.crew.add(n, { fights: false, from });
    } else {
      if (g.crew.list.length >= 3) return;
      g.crew.add(n, { weapon: GUN[s.name] || 'pistol', from });
    }
    if (!from) g.crew.gather(g.player.pos.x, g.player.pos.y, g.player.pos.z, g.player.yaw);
    g.hud.toast(`${s.name} is here.`);
  }

  // ---------------------------------------------------------------- friends' own jobs
  /** Is this friend ready to hand you their own piece of work? */
  hasJob(name) {
    return !!JOBS[name] && !this.jobDone[name] && (this.standing[name] ?? 0) >= JOB_AT;
  }

  /** Start a friend's job. They come along for it. */
  offer(name) {
    const g = this.g, s = this.who(name);
    if (!this.hasJob(name)) return false;
    if (g.jobs.active || g.jobs.cab) return g.hud.toast('Finish the job you are on first.'), false;
    if (g.heat.level) return g.hud.toast(`${name}: “Lose the police first.”`), false;
    if (!g.crew.has(s.person)) {
      if (g.crew.list.length >= 3) return g.hud.toast('Send somebody home first: press B.'), false;
      g.crew.add(s.person, { weapon: GUN[name] });
    }
    g.jobs.start(JOBS[name](g, this, s));
    return true;
  }

  // ---------------------------------------------------------------- what the spot in front of someone offers
  label(s) {
    const name = s.name, st = this.stage[name] || 0, crew = this.g.crew;
    if (s.role === 'mother') return this.day.mum === this.g.sky.day ? 'Talk to your mother' : 'See what your mother has cooked';
    if (s.role === 'father') return 'Talk to your father';
    if (s.role === 'sister') return this.day.tennis === this.g.sky.day ? 'Talk to Mia' : 'Play tennis with Mia';
    if (s.role === 'brother' || s.role === 'friend') {
      if (st === 0) return `Talk to ${name}`;
      if (this.hasJob(name) && !this.g.jobs.active) return `Ask ${name} about the job`;
      return crew.list.length >= 3 ? `${name} would come, but you have company enough` : `Ask ${name} to come along`;
    }
    if (s.role === 'partner') {
      if (this.ring && this.married !== name) return `Propose to ${name}`;
      return (this.bond[name] || 0) >= 60 && this.nightTime() ? `Stay in with ${name} tonight` : `Take ${name} out`;
    }
    return st === 0 ? `Talk to ${name}` : st === 1 ? `Buy ${name} a drink · $15` : st === 2 ? `Ask ${name} to dance` : `Leave with ${name}`;
  }

  nightTime() {
    const h = this.g.sky.hours;
    return h >= 19 || h < 5;
  }

  act(s) {
    const g = this.g, L = g.life, name = s.name, st = this.stage[name] || 0;
    if (s.role === 'mother') {
      if (!this.once('mum')) return this.say('Mum', 1 + g.sky.day);
      L.add('food', 70);
      L.add('health', 40);
      L.add('mood', 10);
      g.audio.chime();
      return this.say('Mum', 0);
    }
    if (s.role === 'father') {
      if (!this.once('dad')) return this.say('Dad', g.sky.day);
      L.money += 150;
      g.audio.chime();
      return this.say('Dad', 2);
    }
    if (s.role === 'sister') {
      if (!this.once('tennis')) return this.say('Mia', 1);
      return L.scene('Three sets with Mia', 'She won two of them', 1, () => {
        L.add('mood', 16);
        L.add('energy', -8);
        L.add('health', 10);
      });
    }
    if (s.role === 'brother' || s.role === 'friend') {
      if (st === 0) {
        this.stage[name] = 1;
        L.add('mood', 4);
        return this.say(name, 0);
      }
      if (this.hasJob(name) && !g.jobs.active) return this.offer(name);
      if (g.crew.list.length >= 3) return g.hud.toast('Three is company enough. Press B to send them home.');
      g.crew.add(s.person, { weapon: GUN[name] });
      this.say(name, 1);
      return setTimeout(() => g.hud.toast(`${name} is with you. Press B to send your people home.`), 2800);
    }
    if (g.heat.level) return g.hud.toast(`${name} looks past you at the door. Lose the police first.`);
    // married people do not go home with somebody else
    if (this.married && this.married !== name) return this.say(name, st ? 1 : 0);
    if (s.role === 'partner') {
      if (this.ring && this.married !== name) return this.propose(name);
      if ((this.bond[name] || 0) >= 60 && this.nightTime()) return this.night(name);
      this.out = s;
      this.outWrong = false;
      g.crew.add(s.person, { fights: false });
      return g.hud.toast(`${name} is coming with you. Dinner at Café Sol, the lake, the pier, a dance at Velvet.`);
    }
    if (st === 0) {
      this.stage[name] = 1;
      L.add('mood', 6);
      return this.say(name, 0);
    }
    if (st === 1) {
      if (L.money < 15) return g.hud.toast('Not enough for a round.');
      L.money -= 15;
      this.stage[name] = 2;
      L.add('mood', 6);
      g.audio.chime();
      return this.say(name, 1);
    }
    if (st === 2) {
      this.stage[name] = 3;
      this.with = s;
      return this.dance(8);
    }
    return this.night(name);
  }

  /** The night, and the morning after. Whoever it was is now the one you are with. */
  night(name) {
    const g = this.g, L = g.life, sky = g.sky, P = g.world.places, toMorning = sky.hours < 7 ? 8 - sky.hours : 32 - sky.hours;
    const first = this.partner !== name;
    return L.scene(`A night with ${name}`, 'Your place · the morning after', toMorning, () => {
      L.energy = L.health = 100;
      L.add('mood', 40);
      L.add('food', -18);
      this.home();
      if (first && this.married) this.married = null, (L.married = false);
      this.partner = name;
      this.stage[name] = 2;
      this.bond[name] = Math.max(this.bond[name] || 0, 30);
      g.player.teleport(P.bedside.x, P.bedside.z, P.bedYaw, P.bedside.y);
      g.rig.snap(g.focus());
      setTimeout(() => g.hud.toast(first ? `${name} is staying. You will find her by the pool in the daytime.` : `${name} is already up, out by the pool.`), 2600);
    });
  }

  /** Something done together while you are out. */
  treat(kind) {
    const g = this.g, L = g.life, name = this.out.name;
    if (!this.once(kind + name)) return g.hud.toast(`${name}: “We did that today. Think of something else.”`);
    const gain = () => {
      this.bond[name] = Math.min(100, (this.bond[name] || 0) + 18);
      L.add('mood', 14);
      const b = this.bond[name];
      const text = b >= 100 ? `${name} would say yes, if you asked her properly. The Galleria has a jeweller.` : b >= 60 ? `${name} takes your arm. She would stay in with you tonight.` : `${name} is enjoying herself.`;
      setTimeout(() => g.hud.toast(text), 2400);
    };
    if (kind === 'dinner') {
      if (L.money < 40) return g.hud.toast('Not enough for dinner for two.');
      return L.scene(`Dinner with ${name}`, 'Café Sol · a table outside', 1, () => {
        L.money -= 40;
        L.add('food', 70);
        L.add('health', 30);
        gain();
      });
    }
    return L.scene(kind === 'sea' ? 'The end of the pier' : 'The bench on the jetty', `An hour with ${name}`, 1, gain);
  }

  /** Whoever you are out with goes home. */
  home() {
    if (!this.out) return;
    this.g.crew.drop(this.out.person);
    this.out = null;
  }

  // ---------------------------------------------------------------- a ring, a question, a wedding
  /** A jeweller's counter outside the Galleria. It is built here because it only matters to this. */
  jeweller() {
    const g = this.g, w = g.world, ph = w.physics;
    // beside the Galleria's doors, its back to the wall, facing the square
    const X = 298.6, Z = -47;
    let x = X, z = Z;
    for (let k = 1; k < 30 && ph.query(x - 1.2, z - 1.5, x + 1.2, z + 1.5).some((b) => b.y0 < CURB + 1.6 && b.y1 > CURB + 0.4); k++) {
      x = X - Math.abs(Math.cos(k * 2.4)) * k * 0.6;
      z = Z + Math.sin(k * 2.4) * k * 0.7;
    }
    const stand = new THREE.Group();
    stand.position.set(x, CURB, z);
    stand.rotation.y = Math.PI / 2;
    const part = (geo, color, y, o = {}) => {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.5, metalness: o.metal ?? 0, transparent: !!o.glass, opacity: o.glass ? 0.35 : 1 }));
      m.position.y = y;
      m.castShadow = !o.glass;
      stand.add(m);
      return m;
    };
    part(new THREE.BoxGeometry(2.2, 0.95, 0.9), 0x23262b, 0.475);
    part(new THREE.BoxGeometry(2.3, 0.05, 1.0), 0xd9b45a, 0.975, { metal: 0.9, rough: 0.3 });
    part(new THREE.BoxGeometry(2.0, 0.34, 0.8), 0xbfe2ee, 1.17, { glass: true }).userData.noAO = true;
    part(new THREE.BoxGeometry(0.08, 2.5, 0.08), 0x23262b, 1.25).position.x = -1.2;
    part(new THREE.BoxGeometry(0.08, 2.5, 0.08), 0x23262b, 1.25).position.x = 1.2;
    part(new THREE.BoxGeometry(2.7, 0.08, 1.5), 0x7a1512, 2.5);
    this.gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshBasicMaterial({ color: hdr(0xcfeef6, 2.2) }));
    this.gem.position.y = 1.2;
    this.gem.userData.noAO = true;
    stand.add(this.gem);
    w.scene.add(stand);
    ph.addBox(x - 0.45, CURB, z - 1.1, x + 0.45, CURB + 1.0, z + 1.1);
    w.places.jeweller = V(x - 1.4, CURB, z);
    (w.pins ||= []).push(['Jeweller', x, z]);
    w.spots.push({ pos: w.places.jeweller, r: 1.8, label: () => this.ringLabel(), act: () => this.buyRing() });
  }

  ringLabel() {
    if (this.married) return 'The jeweller remembers you both';
    if (this.ring) return 'You already have the ring';
    return this.partner ? `Buy a ring for ${this.partner} · $${RING.toLocaleString('en-US')}` : 'Rings, for when there is somebody to give one to';
  }

  buyRing() {
    const g = this.g, L = g.life;
    if (this.married || this.ring || !this.partner) return;
    if (L.money < RING) return g.hud.toast(`The ring is $${RING.toLocaleString('en-US')}. You are $${(RING - L.money).toLocaleString('en-US')} short.`);
    L.money -= RING;
    this.ring = true;
    g.audio.chime(true);
    g.hud.toast(`A ring, in a small box. ${this.partner} is by the pool in the daytime.`);
  }

  /** She says yes when things between you are as good as they get, and no when evenings out have gone badly. */
  propose(name) {
    const g = this.g, L = g.life, P = g.world.places, bond = this.bond[name] || 0;
    if (bond < 100 || (this.wrongs[name] || 0) >= 2) {
      this.bond[name] = Math.max(0, bond - 12);
      this.wrongs[name] = Math.min(this.wrongs[name] || 0, 1);
      const text = bond < 100 ? '“Not yet. We hardly do anything together. Ask me again.”' : '“Not like this. Every time we go out the police turn up. Ask me when things are calmer.”';
      this.note(name, text);
      return g.hud.toast(`${name}: ${text}`);
    }
    return L.scene(`You and ${name}`, 'Married on the lawn · your family, Dev, Luis and Nika all there', 6, () => {
      this.married = name;
      this.ring = false;
      L.married = true;
      L.energy = L.health = L.mood = 100;
      L.add('food', 60);
      for (const f of FRIENDS) this.rate(f, 5, true);
      this.note(name, '“Yes. Obviously yes.”');
      g.player.teleport(P.hallDoor.x, P.hallDoor.z, 0, P.hallDoor.y);
      g.rig.snap(g.focus());
      setTimeout(() => g.hud.banner(`Married to ${name}`, 'She is at the house at any hour · good days last longer'), 1500);
    });
  }

  /** Dance where you stand; moving off ends it. With `seconds`, it ends by itself. */
  dance(seconds = 0) {
    const g = this.g, p = g.player;
    if (p.mode !== 'foot') return;
    p.mode = 'busy';
    p.pose = 'dance';
    this.dancing = seconds || Infinity;
    g.combat.draw(false);
    if (this.out && this.near(this.out, 12) && this.once('dance' + this.out.name)) {
      this.bond[this.out.name] = Math.min(100, (this.bond[this.out.name] || 0) + 18);
      g.hud.toast(`${this.out.name} dances with you. Move to stop.`);
    } else if (!seconds) g.hud.toast('Move to stop dancing.');
  }

  drink() {
    const g = this.g;
    if (g.life.money < 12) return g.hud.toast('Not enough for a drink.');
    g.life.money -= 12;
    g.life.add('mood', 10);
    g.life.add('health', 5);
    g.audio.chime();
    g.hud.toast('Something cold and expensive.');
  }

  // ---------------------------------------------------------------- at home
  dinnerLabel() {
    const h = this.g.sky.hours;
    return this.day.dinner === this.g.sky.day ? 'The table is cleared for today' : h >= 17 && h < 23 ? 'Sit down to dinner with the family' : 'Family dinner is served from five';
  }

  dinner() {
    const g = this.g, L = g.life, h = g.sky.hours;
    if (this.day.dinner === g.sky.day || h < 17 || h >= 23) return;
    this.day.dinner = g.sky.day;
    return L.scene('Dinner with the family', this.partner ? `Everyone is here, ${this.partner} too` : 'Everyone is here', 1.2, () => {
      L.add('food', 80);
      L.add('health', 40);
      L.add('mood', 25);
      L.add('energy', 6);
    });
  }

  partyLabel() {
    return this.party ? 'The party is on. Dance by the pool.' : `Throw a party · $${PARTY_COST}`;
  }

  throwParty() {
    const g = this.g, L = g.life;
    if (this.party) return;
    if (g.heat.level) return g.hud.toast('Not with the police outside.');
    if (L.money < PARTY_COST) return g.hud.toast(`A party costs $${PARTY_COST}. You are $${PARTY_COST - L.money} short.`);
    L.money -= PARTY_COST;
    const end = g.sky.hours + PARTY_HOURS;
    this.partyEnds = { day: g.sky.day + (end >= 24 ? 1 : 0), hours: end % 24 };
    for (const f of FRIENDS) this.rate(f, 3, true); // everybody likes being asked
    g.audio.chime(true);
    g.hud.banner('House party', 'Everybody you know, and a few you do not');
  }

  // ---------------------------------------------------------------- every frame
  update(dt, t, input) {
    const g = this.g, p = g.player, P = g.world.places, cam = g.camera.position;
    // music: Velvet always, your pool while a party is on
    const hear = (c, reach) => {
      const d = Math.hypot(cam.x - c.x, cam.z - c.z);
      return d < reach * 2.4 ? Math.min(1, Math.max(0, 1.25 - d / reach)) * (cam.y < 14 ? 1 : 0.3) : 0;
    };
    this.loud = Math.max(hear(P.club, 26), this.party ? hear(P.poolside, 40) * 0.8 : 0);
    if (this.lit !== this.party) {
      this.lit = this.party;
      for (const l of this.lamps) { l.intensity = this.lit ? l.party : 0; l.pos.y = this.lit ? l.py : 1e4; }
    }
    if (this.party) {
      const E = this.partyEnds, sky = g.sky;
      if (sky.day > E.day || (sky.day === E.day && sky.hours >= E.hours)) {
        this.partyEnds = null;
        g.hud.toast('The last guests have gone home.');
      } else if (Math.hypot(p.pos.x - P.poolside.x, p.pos.z - P.poolside.z) < 45) g.life.add('mood', 1.2 * dt);
    }
    if (this.out && (this.out.person.dead || !g.crew.has(this.out.person))) this.out = null;
    // an evening that brings half the police force with it is remembered
    if (this.out && g.heat.level >= 3 && !this.outWrong) {
      this.outWrong = true;
      this.wrongs[this.out.name] = (this.wrongs[this.out.name] || 0) + 1;
      this.bond[this.out.name] = Math.max(0, (this.bond[this.out.name] || 0) - 8);
      g.hud.toast(`${this.out.name} did not come out for this.`);
    }
    this.ties();
    if (this.gem) this.gem.rotation.y = t * 1.4;
    if (this.dancing > 0 && p.mode === 'busy' && p.pose === 'dance') {
      this.dancing -= dt;
      g.life.add('mood', 1.6 * dt);
      const moved = input && (input.axis(['KeyS'], ['KeyW']) || input.axis(['KeyA'], ['KeyD']) || input.hit('Space'));
      if (this.dancing <= 0 || (this.dancing === Infinity && moved) || g.life.busy) {
        p.mode = 'foot';
        p.pose = 'walk';
        if (this.dancing <= 0 && this.with) g.hud.toast(`${this.with.name} is laughing. That went well.`);
        this.dancing = 0;
        this.with = null;
      }
    } else this.dancing = 0;
    // the floor changes on the beat
    if (Math.hypot(cam.x - P.club.x, cam.z - P.club.z) > 70) return;
    const beat = Math.floor(t / 0.48);
    if (beat === this.beat) return;
    this.beat = beat;
    const col = this.tiles.geometry.attributes.color, c = new THREE.Color();
    for (let i = 0; i < this.count; i++) {
      const on = (i * 7 + beat * 3) % 5;
      c.setHSL(((i * 0.13 + beat * 0.07) % 1 + 1) % 1, 0.9, on < 2 ? 0.55 : 0.08).multiplyScalar(on < 2 ? 1.7 : 1);
      for (let k = 0; k < 6; k++) col.setXYZ(i * 6 + k, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  /** Friendships are kept up or let slide: jobs done together count, and so do days without a word. */
  ties() {
    const g = this.g, J = g.jobs, day = g.sky.day;
    // a job that was running and is now finished: everyone who was along thinks the better of you
    if (this.watch && J.active !== this.watch.job) {
      const { job, done } = this.watch;
      if (J.done[job.id] && !done) {
        for (const n of g.crew.list) if (n.crew.fights) this.rate(n.name, 8, true);
        if (job.friend) {
          this.jobDone[job.friend] = true;
          this.rate(job.friend, 15, true);
          g.hud.toast(`${job.friend} will not forget that.`);
        }
      } else if (job.friend) this.rate(job.friend, -3, true);
      this.watch = null;
    }
    if (J.active && !this.watch) this.watch = { job: J.active, done: !!J.done[J.active.id] };
    for (const n of g.crew.list) if (n.name in this.standing) this.seen[n.name] = day;
    if (day !== this.lastDay) {
      this.lastDay = day;
      for (const f of FRIENDS) {
        if ((this.stage[f] || 0) === 0) continue;
        if (day - (this.seen[f] ?? day) > 2 && this.standing[f] > 20) this.rate(f, -2, true);
      }
    }
  }
}

// ---------------------------------------------------------------- the three jobs friends hand you
// Each builds a job in the form jobs.js runs: steps that name what to do, where, and how to tell it is done.
const JOBS = {
  Dev: (g, social, s) => {
    const yard = V(-100, CURB, 240), left = () => g.foes.count('devjob');
    return {
      id: 'dev-debts', friend: 'Dev', name: 'Old Debts', pay: 1800, at: s.pos,
      brief: 'Three men have been leaning on Dev’s cousin. They drink behind the harbour market. Go with him.',
      end: () => g.foes.clear('devjob'),
      lost: () => !g.crew.has(s.person) && 'Dev is not with you.',
      fails: 'Dev is no longer with you',
      steps: [
        { text: 'Go with Dev to the yard behind the Harbor Market and get out on foot', at: () => yard, until: () => flat(g.focusPos, yard) < 16 && !g.vehicle },
        {
          text: () => `Kill the three men in the yard: ${left()} left`,
          enter: () => [[-6, 3, 'pistol'], [5, 4, 'pistol'], [0, 8, 'smg']].forEach(([dx, dz, weapon]) => g.foes.spawn(yard.x + dx, CURB, yard.z + dz, Math.PI, { weapon, hp: 110, tag: 'devjob' })),
          at: () => { const f = g.foes.list.find((o) => o.tag === 'devjob' && !o.dead); return f ? V(f.x, f.y, f.z) : null; },
          until: () => left() === 0,
        },
      ],
    };
  },
  Luis: (g, social, s) => {
    const P = g.world.places, quay = P.marinaQuay || P.pierEnd;
    return {
      id: 'luis-shift', friend: 'Luis', name: 'Night Shift', pay: 2000, at: s.pos,
      brief: 'Luis has built an engine for a buyer in Marisol. The car has to be on the marina quay before the buyer changes his mind.',
      begin: (j) => { j.car = g.fleet.add(P.fuel.x + 4, P.fuel.z - 5, Math.PI / 2, { style: 'muscle', color: 0x2a8fb8 }); j.car.job = true; },
      end: (j) => { if (j.car) { j.car.job = false; if (g.vehicle !== j.car) g.fleet.remove(j.car); j.car = null; } },
      lost: (j) => (j.car.wrecked || j.car.burn > 0) && 'The car is a wreck.',
      fails: 'the clock runs out or the Brawler is wrecked',
      steps: [
        { text: 'Get into the blue Brawler by the pumps at Fuel & Go: walk up and press E', at: (j) => j.car.pos, until: (j) => g.vehicle === j.car },
        { text: 'Drive it over the causeway to the quay at Marisol marina and stop', at: () => quay, timed: 190, until: (j) => g.vehicle === j.car && flat(j.car.pos, quay) < 11 && j.car.kmh < 15 },
      ],
    };
  },
  Nika: (g, social, s) => {
    const P = g.world.places, calls = [['a man at Café Sol', P.cafeDoor], ['the counter at Halyard Arms', P.gunDoor], ['the door of Velvet', P.clubDoor]];
    const left = () => g.foes.count('nikajob');
    return {
      id: 'nika-owed', friend: 'Nika', name: 'What They Owe', pay: 1500, at: s.pos,
      brief: 'Three people owe Nika’s stall money and have stopped answering. Collect. The last one will not like it.',
      end: () => g.foes.clear('nikajob'),
      steps: [
        ...calls.map(([what, at], i) => ({
          text: `Walk up to ${what} to collect what is owed`, at: () => at, until: () => !g.vehicle && flat(g.player.pos, at) < 4,
          then: () => { g.life.money += 300; g.hud.toast(i < 2 ? '+ $300. Paid without a word.' : '+ $300. And two of his friends have come to take it back.'); },
        })),
        {
          text: () => `Kill the two who came for the money: ${left()} left`,
          enter: () => { const d = P.clubDoor; [[5, 4, 'pistol'], [-4, 5, 'smg']].forEach(([dx, dz, weapon]) => g.foes.spawn(d.x + dx, d.y, d.z + dz, Math.PI, { weapon, hp: 100, tag: 'nikajob' })); },
          at: () => { const f = g.foes.list.find((o) => o.tag === 'nikajob' && !o.dead); return f ? V(f.x, f.y, f.z) : null; },
          until: () => left() === 0,
        },
      ],
    };
  },
};
