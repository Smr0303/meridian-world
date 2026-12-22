import { Overlay, money } from './overlay.js';
import './casino.css';

// ---------------------------------------------------------------- the games themselves, with no screen attached
// Cards are numbers 0..51: rank = n % 13 (0 ace, 1..8 two to nine, 9 ten, 10 jack, 11 queen, 12 king), suit = n / 13.
const RANK = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUIT = ['♠', '♥', '♦', '♣'];
const worth = (c) => { const r = c % 13; return r === 0 ? 11 : r >= 9 ? 10 : r + 1; };

/** The best total of a hand, and whether an ace in it still counts eleven. */
export function total(hand) {
  let t = 0, aces = 0;
  for (const c of hand) { t += worth(c); if (c % 13 === 0) aces++; }
  while (t > 21 && aces) { t -= 10; aces--; }
  return { t, soft: aces > 0 };
}

/** Six decks, shuffled; a fresh shoe is made when fewer than a deck and a half remain. */
export class Shoe {
  constructor(rnd = Math.random, decks = 6) {
    this.rnd = rnd;
    this.decks = decks;
    this.cards = [];
  }
  draw() {
    if (this.cards.length < 78) {
      const a = [];
      for (let d = 0; d < this.decks; d++) for (let c = 0; c < 52; c++) a.push(c);
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      this.cards = a;
    }
    return this.cards.pop();
  }
}

/**
 * One hand of blackjack. Dealer stands on every seventeen and looks for blackjack before you play;
 * blackjack pays three to two; you may double on your first two cards; there is no splitting.
 * `stake` is what is on the table; `paid` is what comes back when the hand is over.
 */
export class Hand {
  constructor(shoe, bet) {
    this.shoe = shoe;
    this.bet = this.stake = bet;
    this.player = [shoe.draw(), shoe.draw()];
    this.dealer = [shoe.draw(), shoe.draw()];
    this.over = false;
    this.paid = 0;
    this.result = '';
    const p = total(this.player).t === 21, d = total(this.dealer).t === 21;
    if (p && d) this.end('push');
    else if (d) this.end('dealer blackjack');
    else if (p) this.end('blackjack');
  }
  get canDouble() {
    return !this.over && this.player.length === 2;
  }
  hit() {
    if (this.over) return;
    this.player.push(this.shoe.draw());
    if (total(this.player).t > 21) this.end('bust');
  }
  double() {
    if (!this.canDouble) return;
    this.stake = this.bet * 2;
    this.player.push(this.shoe.draw());
    if (total(this.player).t > 21) this.end('bust');
    else this.stand();
  }
  stand() {
    if (this.over) return;
    while (total(this.dealer).t < 17) this.dealer.push(this.shoe.draw());
    const p = total(this.player).t, d = total(this.dealer).t;
    this.end(d > 21 ? 'dealer bust' : p > d ? 'win' : p < d ? 'lose' : 'push');
  }
  end(result) {
    this.over = true;
    this.result = result;
    this.paid = result === 'blackjack' ? this.stake * 2.5 : result === 'win' || result === 'dealer bust' ? this.stake * 2 : result === 'push' ? this.stake : 0;
  }
}

/** The textbook play for a hand with no splitting: 'H', 'S' or 'D'. Used to measure the game, not to play it for you. */
export function basic(hand, up, canDouble) {
  const { t, soft } = total(hand), u = worth(up); // u: 2..10, 11 for an ace
  const D = (ok) => (ok && canDouble ? 'D' : 'H');
  if (soft) {
    if (t >= 19) return 'S';
    if (t === 18) return u >= 3 && u <= 6 ? (canDouble ? 'D' : 'S') : u === 2 || u === 7 || u === 8 ? 'S' : 'H';
    if (t === 17) return D(u >= 3 && u <= 6);
    if (t >= 15) return D(u >= 4 && u <= 6);
    return D(u >= 5 && u <= 6);
  }
  if (t >= 17) return 'S';
  if (t >= 13) return u <= 6 ? 'S' : 'H';
  if (t === 12) return u >= 4 && u <= 6 ? 'S' : 'H';
  if (t === 11) return D(u <= 10);
  if (t === 10) return D(u <= 9);
  if (t === 9) return D(u >= 3 && u <= 6);
  return 'H';
}

// roulette: one zero. A bet is named 'n17', 'red', 'black', 'odd', 'even', 'low', 'high', 'd1', 'd2', 'd3'.
export const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export function wins(bet, n) {
  if (bet[0] === 'n') return Number(bet.slice(1)) === n ? 36 : 0; // thirty-five to one, and the stake back
  if (n === 0) return 0;
  if (bet === 'red') return REDS.has(n) ? 2 : 0;
  if (bet === 'black') return REDS.has(n) ? 0 : 2;
  if (bet === 'odd') return n % 2 ? 2 : 0;
  if (bet === 'even') return n % 2 ? 0 : 2;
  if (bet === 'low') return n <= 18 ? 2 : 0;
  if (bet === 'high') return n >= 19 ? 2 : 0;
  return Math.ceil(n / 12) === Number(bet[1]) ? 3 : 0;
}
/** What a table of bets pays back, stakes included, when `n` comes up. */
export const settle = (bets, n) => Object.entries(bets).reduce((sum, [k, v]) => sum + v * wins(k, n), 0);

// slots: three reels with the same 32 stops each. Pays are multiples of the bet, stake included.
export const SYMBOLS = ['7', '◆', '🔔', '★', '🍒', '🍋'];
const STOPS = [1, 2, 4, 5, 8, 12]; // how many of each symbol sit on a reel
export const REEL = STOPS.flatMap((n, s) => Array(n).fill(s));
export const PAYS = [['7 7 7', 500], ['◆ ◆ ◆', 100], ['🔔 🔔 🔔', 40], ['★ ★ ★', 20], ['🍒 🍒 🍒', 10], ['🍋 🍋 🍋', 4], ['🍒 🍒 –', 4], ['🍒 – –', 1]];
export function slotPay(a, b, c) {
  if (a === b && b === c) return [500, 100, 40, 20, 10, 4][a];
  if (a === 4 && b === 4) return 4;
  return a === 4 ? 1 : 0;
}
/** The exact share of money the machine gives back, from every one of its 32,768 outcomes. */
export function slotReturn() {
  let sum = 0;
  for (const a of REEL) for (const b of REEL) for (const c of REEL) sum += slotPay(a, b, c);
  return sum / REEL.length ** 3;
}

// ---------------------------------------------------------------- the room
const CHIPS = [5, 25, 100, 500], SLOT_BETS = [1, 5, 10, 25, 100];
const BJ = { min: 10, max: 1000, step: 10 }, RL = { number: 500, outside: 2000, table: 5000 };
const GRID = [[3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36], [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35], [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34]];
const OUTSIDE = [['d1', '1 to 12'], ['d2', '13 to 24'], ['d3', '25 to 36'], ['low', '1 to 18'], ['even', 'Even'], ['red', 'Red'], ['black', 'Black'], ['odd', 'Odd'], ['high', '19 to 36']];
const WORDS = { win: 'You win', lose: 'Dealer wins', push: 'Push: your stake comes back', bust: 'Bust', 'dealer bust': 'Dealer busts. You win', blackjack: 'Blackjack. Paid three to two', 'dealer blackjack': 'Dealer has blackjack' };

/** The Silver Reef: blackjack, roulette and slots, played with the money in your pocket. */
export class Casino {
  constructor(game) {
    this.g = game;
    this.o = new Overlay(game, 'casino');
    this.o.el.innerHTML = '<div class="card"></div>';
    this.card = this.o.el.firstChild;
    this.kind = null;
    this.shoe = new Shoe();
    this.hand = null;
    this.bet = 50;
    this.bets = {}; // roulette: bet name -> amount
    this.chip = 1;
    this.cursor = 17;
    this.last = null;
    this.spinning = false;
    this.slotBet = 2;
    this.reels = [4, 3, 5];
    this.note = '';
    this.tone = '';
    this.o.onKey = (code) => this.key(code);
    this.o.onClose = () => { this.kind = null; clearInterval(this.timer); this.spinning = false; };
    this.card.addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]');
      if (el && !el.disabled) this.act(el.dataset.act, el.dataset.arg, e.shiftKey);
    });
    this.card.addEventListener('contextmenu', (e) => {
      const el = e.target.closest('[data-act="bet"]');
      if (el) this.act('unbet', el.dataset.arg);
    });
    // for measuring the games from a script: plays many rounds with no screen and reports what came back
    this.sim = {
      blackjack: (n = 100000, rnd = Math.random) => {
        const shoe = new Shoe(rnd);
        let staked = 0, paid = 0;
        for (let i = 0; i < n; i++) {
          const h = new Hand(shoe, 10);
          while (!h.over) {
            const m = basic(h.player, h.dealer[0], h.canDouble);
            if (m === 'D') h.double(); else if (m === 'H') h.hit(); else h.stand();
          }
          staked += h.bet;
          paid += h.paid - (h.stake - h.bet);
        }
        return { rounds: n, edge: 1 - paid / staked };
      },
      roulette: (n = 200000, bet = 'red', rnd = Math.random) => {
        let paid = 0;
        for (let i = 0; i < n; i++) paid += wins(bet, Math.floor(rnd() * 37));
        return { rounds: n, edge: 1 - paid / n };
      },
      slots: (n = 500000, rnd = Math.random) => {
        let paid = 0;
        const stop = () => REEL[Math.floor(rnd() * REEL.length)];
        for (let i = 0; i < n; i++) paid += slotPay(stop(), stop(), stop());
        return { rounds: n, edge: 1 - paid / n, exact: 1 - slotReturn() };
      },
    };
  }

  get money() {
    return this.g.life.money;
  }
  pay(n) {
    this.g.life.money = Math.round(this.g.life.money + n);
  }
  say(text, tone = '') {
    this.note = text;
    this.tone = tone;
  }

  open(kind) {
    if (this.g.heat.level) return this.g.hud.toast('The pit boss shakes his head. Not with the police on your heels.');
    this.kind = kind;
    this.hand = null;
    this.bets = {};
    this.last = null;
    this.say(kind === 'blackjack' ? 'Place your bet.' : kind === 'roulette' ? 'Place your bets.' : 'Pick a stake and pull.');
    this.o.show();
    this.draw();
  }

  update(dt, t, input) {
    this.o.watch(input);
  }

  // ------------------------------------------------------------ what a click or a key does
  key(code) {
    const k = this.kind, digit = /^(Digit|Numpad)(\d)$/.exec(code);
    if (k === 'blackjack') {
      const live = this.hand && !this.hand.over;
      if (code === 'KeyH' && live) this.act('hit');
      else if (code === 'KeyS' && live) this.act('stand');
      else if (code === 'KeyD' && live) this.act('double');
      else if ((code === 'Enter' || code === 'Space') && !live) this.act('deal');
      else if ((code === 'ArrowUp' || code === 'ArrowRight') && !live) this.act('stake', '1');
      else if ((code === 'ArrowDown' || code === 'ArrowLeft') && !live) this.act('stake', '-1');
    } else if (k === 'roulette') {
      const move = { ArrowLeft: -3, ArrowRight: 3, ArrowUp: 1, ArrowDown: -1 }[code];
      if (move) { this.cursor = Math.max(0, Math.min(36, this.cursor + move)); this.draw(); }
      else if (code === 'Enter') this.act('bet', 'n' + this.cursor);
      else if (code === 'Space') this.act('spin');
      else if (code === 'KeyC' || code === 'Backspace') this.act('clear');
      else if (code === 'Minus' || code === 'BracketLeft') this.act('chip', String(Math.max(0, this.chip - 1)));
      else if (code === 'Equal' || code === 'BracketRight') this.act('chip', String(Math.min(CHIPS.length - 1, this.chip + 1)));
      else if (digit && digit[2] >= 1 && digit[2] <= 3) this.act('bet', 'd' + digit[2]);
      else { const b = { KeyR: 'red', KeyB: 'black', KeyO: 'odd', KeyE: 'even', KeyL: 'low', KeyH: 'high' }[code]; if (b) this.act('bet', b); }
    } else if (k === 'slots') {
      if (code === 'Space' || code === 'Enter') this.act('pull');
      else if (code === 'ArrowRight' || code === 'ArrowUp') this.act('slotbet', String(Math.min(SLOT_BETS.length - 1, this.slotBet + 1)));
      else if (code === 'ArrowLeft' || code === 'ArrowDown') this.act('slotbet', String(Math.max(0, this.slotBet - 1)));
    }
  }

  act(what, arg, less = false) {
    if (this.spinning) return;
    const h = this.hand;
    if (what === 'leave') return this.o.hide();
    if (what === 'stake') this.bet = Math.max(BJ.min, Math.min(BJ.max, this.bet + Number(arg) * (this.bet >= 200 ? 50 : BJ.step)));
    else if (what === 'deal') this.deal();
    else if (what === 'hit') { h.hit(); this.after(); }
    else if (what === 'stand') { h.stand(); this.after(); }
    else if (what === 'double') {
      if (this.money < h.bet) this.say('You have not got enough to double.', 'lose');
      else { this.pay(-h.bet); h.double(); this.after(); }
    } else if (what === 'chip') this.chip = Number(arg);
    else if (what === 'bet') (less ? this.unbet(arg) : this.place(arg));
    else if (what === 'unbet') this.unbet(arg);
    else if (what === 'clear') { this.bets = {}; this.say('Place your bets.'); }
    else if (what === 'spin') return this.spin();
    else if (what === 'slotbet') this.slotBet = Number(arg);
    else if (what === 'pull') return this.pull();
    this.draw();
  }

  // ------------------------------------------------------------ blackjack
  deal() {
    if (this.hand && !this.hand.over) return;
    if (this.money < this.bet) return this.say(`You need ${money(this.bet)} to sit in on this hand.`, 'lose');
    this.pay(-this.bet);
    this.hand = new Hand(this.shoe, this.bet);
    this.say('');
    this.after();
  }
  after() {
    const h = this.hand;
    if (!h.over) return this.say(`You have ${total(h.player).t}.`);
    this.pay(h.paid);
    const net = h.paid - h.stake;
    this.say(`${WORDS[h.result]}${net > 0 ? ' · + ' + money(net) : net < 0 ? ' · − ' + money(-net) : ''}.`, net > 0 ? 'win' : net < 0 ? 'lose' : '');
    if (net > 0) this.g.audio.chime(h.result === 'blackjack');
  }
  cards(hand, hide) {
    return hand.map((c, i) => (hide && i === 1 ? '<i class="pc back"></i>' : `<i class="pc${c >= 13 && c < 39 ? ' red' : ''}">${RANK[c % 13]}<small>${SUIT[Math.floor(c / 13)]}</small></i>`)).join('');
  }
  drawBlackjack() {
    const h = this.hand, live = h && !h.over;
    return `
      <div class="felt bj">
        <div class="seat"><small>Dealer${h ? (live ? '' : ' · ' + total(h.dealer).t) : ''}</small><div class="cards">${h ? this.cards(h.dealer, live) : ''}</div></div>
        <div class="seat"><small>You${h ? ' · ' + total(h.player).t : ''}${h && h.stake > h.bet ? ' · doubled' : ''}</small><div class="cards">${h ? this.cards(h.player) : ''}</div></div>
      </div>
      <p class="note ${this.tone}">${this.note}</p>
      <div class="row">
        ${live ? `
          <button class="go" data-act="hit">Hit<kbd>H</kbd></button>
          <button data-act="stand">Stand<kbd>S</kbd></button>
          <button data-act="double" ${h.canDouble && this.money >= h.bet ? '' : 'disabled'}>Double<kbd>D</kbd></button>
          <span class="stake">On the table <b>${money(h.stake)}</b></span>` : `
          <button data-act="stake" data-arg="-1" ${this.bet <= BJ.min ? 'disabled' : ''}>−</button>
          <span class="stake">Bet <b>${money(this.bet)}</b></span>
          <button data-act="stake" data-arg="1" ${this.bet >= BJ.max ? 'disabled' : ''}>+</button>
          <button class="go" data-act="deal" ${this.money >= this.bet ? '' : 'disabled'}>Deal<kbd>Enter</kbd></button>`}
      </div>`;
  }

  // ------------------------------------------------------------ roulette
  place(name) {
    const chip = CHIPS[this.chip], cap = name[0] === 'n' ? RL.number : RL.outside, sum = Object.values(this.bets).reduce((a, b) => a + b, 0);
    if ((this.bets[name] || 0) + chip > cap) return this.say(`The limit on that bet is ${money(cap)}.`, 'lose');
    if (sum + chip > RL.table) return this.say(`The table limit is ${money(RL.table)}.`, 'lose');
    if (sum + chip > this.money) return this.say('You have not got that much.', 'lose');
    this.bets[name] = (this.bets[name] || 0) + chip;
    this.say(`${money(sum + chip)} on the table.`);
  }
  unbet(name) {
    if (!this.bets[name]) return;
    this.bets[name] -= Math.min(CHIPS[this.chip], this.bets[name]);
    if (!this.bets[name]) delete this.bets[name];
    this.draw();
  }
  /** Spin the wheel. `now` skips the wait (and `n` fixes the number), for scripts. */
  spin(now = false, n = Math.floor(Math.random() * 37)) {
    const sum = Object.values(this.bets).reduce((a, b) => a + b, 0);
    if (this.spinning || !sum) return this.say('Put something on the table first.'), this.draw();
    if (sum > this.money) return this.say('You have not got that much.', 'lose'), this.draw();
    this.pay(-sum);
    const land = () => {
      this.spinning = false;
      clearInterval(this.timer);
      this.last = n;
      const back = settle(this.bets, n), colour = n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black';
      this.pay(back);
      this.say(`${n}, ${colour}. ${back > sum ? 'You win ' + money(back - sum) : back === sum ? 'You break even' : back ? 'You get ' + money(back) + ' back' : 'The house takes ' + money(sum)}.`, back > sum ? 'win' : back < sum ? 'lose' : '');
      if (back > sum) this.g.audio.chime(back > sum * 5);
      this.draw();
    };
    if (now) return land();
    this.spinning = true;
    let ticks = 0;
    this.timer = setInterval(() => {
      this.last = Math.floor(Math.random() * 37);
      if (++ticks > 26) return land();
      this.draw();
    }, 62);
    this.say('No more bets.');
    this.draw();
  }
  drawRoulette() {
    const cell = (n) => `<button class="num ${n === 0 ? 'zero' : REDS.has(n) ? 'red' : 'black'}${this.cursor === n ? ' cur' : ''}${this.last === n ? ' hit' : ''}" data-act="bet" data-arg="n${n}">${n}${this.bets['n' + n] ? `<b>${this.bets['n' + n]}</b>` : ''}</button>`;
    const sum = Object.values(this.bets).reduce((a, b) => a + b, 0), l = this.last;
    return `
      <div class="felt rl">
        <div class="wheel ${l === null ? '' : l === 0 ? 'zero' : REDS.has(l) ? 'red' : 'black'}${this.spinning ? ' turning' : ''}">${l === null ? '–' : l}</div>
        <div class="layout">
          ${cell(0)}
          <div class="grid">${GRID.map((row) => row.map(cell).join('')).join('')}</div>
          <div class="outside">${OUTSIDE.map(([k, label]) => `<button class="out ${k}" data-act="bet" data-arg="${k}">${label}${this.bets[k] ? `<b>${this.bets[k]}</b>` : ''}</button>`).join('')}</div>
        </div>
      </div>
      <p class="note ${this.tone}">${this.note}</p>
      <div class="row">
        ${CHIPS.map((c, i) => `<button class="chip${i === this.chip ? ' sel' : ''}" data-act="chip" data-arg="${i}">${c}</button>`).join('')}
        <span class="stake">On the table <b>${money(sum)}</b></span>
        <button data-act="clear" ${sum ? '' : 'disabled'}>Clear<kbd>C</kbd></button>
        <button class="go" data-act="spin" ${sum && !this.spinning ? '' : 'disabled'}>Spin<kbd>Space</kbd></button>
      </div>`;
  }

  // ------------------------------------------------------------ slots
  /** Pull the handle. `now` skips the turning reels (and `stops` fixes where they land), for scripts. */
  pull(now = false, stops = null) {
    const bet = SLOT_BETS[this.slotBet];
    if (this.spinning) return;
    if (this.money < bet) return this.say('You have not got the stake.', 'lose'), this.draw();
    this.pay(-bet);
    const stop = () => REEL[Math.floor(Math.random() * REEL.length)], end = stops || [stop(), stop(), stop()];
    const land = () => {
      this.spinning = false;
      clearInterval(this.timer);
      this.reels = end;
      const back = slotPay(...end) * bet;
      this.pay(back);
      this.say(back > bet ? `${money(back)} drops into the tray.` : back ? 'Your stake comes back.' : 'Nothing.', back > bet ? 'win' : back ? '' : 'lose');
      if (back > bet) this.g.audio.chime(back >= bet * 20);
      this.draw();
    };
    if (now) return land();
    this.spinning = true;
    let ticks = 0;
    this.say('');
    this.timer = setInterval(() => {
      ticks++;
      this.reels = this.reels.map((s, i) => (ticks > 9 + i * 6 ? end[i] : stop()));
      if (ticks > 22) return land();
      this.draw();
    }, 60);
    this.draw();
  }
  drawSlots() {
    return `
      <div class="felt sl">
        <div class="reels${this.spinning ? ' turning' : ''}">${this.reels.map((s) => `<i class="s${s}">${SYMBOLS[s]}</i>`).join('')}</div>
        <table class="pays"><caption>Pays, for each $1 staked</caption>${PAYS.map(([what, x]) => `<tr><td>${what}</td><td>${x === 1 ? 'stake back' : '$' + x}</td></tr>`).join('')}</table>
      </div>
      <p class="note ${this.tone}">${this.note}</p>
      <div class="row">
        ${SLOT_BETS.map((c, i) => `<button class="chip${i === this.slotBet ? ' sel' : ''}" data-act="slotbet" data-arg="${i}">${c}</button>`).join('')}
        <span class="stake">Stake <b>${money(SLOT_BETS[this.slotBet])}</b></span>
        <button class="go" data-act="pull" ${this.spinning || this.money < SLOT_BETS[this.slotBet] ? 'disabled' : ''}>Pull<kbd>Space</kbd></button>
      </div>`;
  }

  // ------------------------------------------------------------ the panel
  draw() {
    if (!this.kind) return;
    const head = {
      blackjack: ['Blackjack', 'Dealer stands on seventeen. Blackjack pays three to two. Double on your first two cards. Bets from $10 to $1,000.'],
      roulette: ['Roulette', 'One zero. A number pays 35 to 1, a dozen 2 to 1, red, black, odd, even, high and low pay evens. Click to add a chip, right-click to take one off.'],
      slots: ['Slots', 'Three reels. Match the line across the middle.'],
    }[this.kind];
    const keys = { blackjack: 'H hit · S stand · D double · arrows change the bet · Enter deals', roulette: 'Arrows move, Enter bets the number · R B O E L H and 1 2 3 for the outside bets · − = change chip · Space spins', slots: 'Arrows change the stake · Space pulls' }[this.kind];
    this.card.innerHTML = `
      <div class="head">
        <div><div class="eyebrow">Silver Reef Casino</div><h3>${head[0]}</h3><p class="lede">${head[1]}</p></div>
        <div class="wallet"><small>Wallet</small><span>${money(this.money)}</span></div>
      </div>
      ${this.kind === 'blackjack' ? this.drawBlackjack() : this.kind === 'roulette' ? this.drawRoulette() : this.drawSlots()}
      <div class="foot"><span>${keys}</span><button data-act="leave">Leave the table<kbd>Esc</kbd></button></div>`;
  }
}
