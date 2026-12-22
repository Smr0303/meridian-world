import './life-ui.css';

const midi = (m) => 440 * 2 ** ((m - 69) / 12);
/** A number in 0..1 that is always the same for the same n: the stations use it so a tune is the same whenever you tune in. */
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** The few instruments every station is played on. Everything is scheduled ahead on the audio clock. */
class Kit {
  constructor(ctx, out, noise) {
    this.ctx = ctx;
    this.out = out;
    this.noiseBuf = noise;
    // one fuzz box, for the station that wants guitars
    this.fuzz = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 512 - 1) * 6;
      curve[i] = Math.tanh(x) * 0.6;
    }
    this.fuzz.curve = curve;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2600;
    this.fuzz.connect(tone).connect(out);
  }

  /** One note. o: { type, attack, cutoff, q, detune, to (pitch to slide to), dest } */
  note(freq, t, dur, gain, o = {}) {
    const ctx = this.ctx, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    if (o.detune) osc.detune.value = o.detune;
    const a = o.attack ?? 0.006;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + a);
    g.gain.exponentialRampToValueAtTime(0.0005, t + Math.max(dur, a + 0.02));
    let node = osc;
    if (o.cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.cutoff;
      f.Q.value = o.q || 0.7;
      node = osc.connect(f);
    }
    node.connect(g).connect(o.dest || this.out);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  /** A held sound that swells and fades: strings, pads. */
  pad(freq, t, dur, gain, cutoff = 900, type = 'sawtooth') {
    const ctx = this.ctx, f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.35);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    for (const det of [-7, 6]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = det;
      osc.connect(f);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }
    f.connect(g).connect(this.out);
  }

  hiss(t, dur, gain, type, freq, q = 0.8) {
    const ctx = this.ctx, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noiseBuf;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    src.connect(f).connect(g).connect(this.out);
    src.start(t, hash(t) * 2);
    src.stop(t + dur + 0.03);
  }

  kick(t, gain = 0.8) { this.note(150, t, 0.22, gain, { to: 42, attack: 0.002 }); }
  snare(t, gain = 0.4) { this.hiss(t, 0.16, gain, 'bandpass', 1900, 0.7); this.note(190, t, 0.09, gain * 0.5, { to: 120 }); }
  hat(t, gain = 0.12, open = false) { this.hiss(t, open ? 0.22 : 0.045, gain, 'highpass', 7500); }
}

// chords as [bass note, ...notes above it], in MIDI numbers
const POP = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]];
const LOFI = [[38, 53, 57, 60, 64], [43, 53, 57, 59, 64], [36, 52, 55, 59, 62], [45, 52, 55, 61, 64]];
const LATIN = [[38, 62, 65, 69], [43, 62, 65, 71], [36, 60, 64, 67], [45, 61, 64, 69]];
const NIGHT = [[40, 52, 55, 59], [36, 52, 55, 60], [43, 50, 55, 59], [38, 50, 54, 57], [40, 52, 55, 59], [45, 52, 57, 60], [35, 51, 54, 57], [40, 52, 55, 59]];
const RIFF = [40, 40, 43, 40, 45, 40, 43, 47];
const PENTA = [69, 72, 74, 76, 79, 81, 84];
const MINOR = [64, 66, 67, 69, 71, 72, 74, 76, 79];

/**
 * The stations. Each is played one sixteenth-note at a time: play(kit, n, t, d) is asked to sound
 * whatever belongs on step n, which falls at time t and lasts d seconds.
 */
export const STATIONS = [
  {
    name: 'Coast 98', style: 'Synth pop for the drive home', bpm: 104,
    play(k, n, t, d) {
      const step = n % 16, bar = Math.floor(n / 16), ch = POP[bar % 4];
      if (step % 8 === 0) k.kick(t);
      if (step % 8 === 4) k.snare(t, 0.3);
      if (step % 2 === 0) k.hat(t, step % 4 === 2 ? 0.1 : 0.06);
      if (step % 2 === 0) k.note(midi(ch[0] - (step % 4 === 2 ? 0 : 12)), t, d * 1.7, 0.22, { type: 'sawtooth', cutoff: 520 });
      k.note(midi(ch[1 + (n % 3)] + (step % 8 > 3 ? 12 : 0)), t, d * 0.9, 0.045, { type: 'square', cutoff: 1900 });
      if (step === 0) for (const m of ch.slice(1)) k.pad(midi(m), t, d * 16, 0.035, 1100);
      // a lead line in the second half of every other bar
      if (bar % 2 === 1 && step >= 8 && step % 2 === 0 && hash(n * 3.1) > 0.25) k.note(midi(PENTA[Math.floor(hash(n * 1.7 + bar) * PENTA.length)]), t, d * 2.2, 0.07, { type: 'sawtooth', cutoff: 2600, attack: 0.02 });
    },
  },
  {
    name: 'Low Tide', style: 'Slow beats and warm keys', bpm: 76,
    play(k, n, t, d) {
      const step = n % 16, bar = Math.floor(n / 16), ch = LOFI[bar % 4];
      const late = step % 4 === 2 ? d * 0.34 : 0; // the off-beats drag a little
      if (step === 0 || step === 7 || step === 10) k.kick(t, 0.7);
      if (step === 4 || step === 12) k.snare(t + 0.012, 0.22);
      if (step % 2 === 0) k.hat(t + late, 0.05);
      if (step === 0 || step === 6) for (const [i, m] of ch.slice(1).entries()) {
        k.note(midi(m), t + i * 0.018, d * 7, 0.055, { type: 'sine', attack: 0.012 });
        k.note(midi(m), t + i * 0.018, d * 3, 0.018, { type: 'triangle', attack: 0.01, detune: 6 });
      }
      if (step === 0 || step === 10) k.note(midi(ch[0]), t, d * 5, 0.26, { type: 'sine', attack: 0.02 });
      if (hash(n * 9.7) > 0.86) k.hiss(t + hash(n) * d, 0.012, 0.05, 'highpass', 5000); // dust on the record
      if (bar % 4 === 3 && step > 9 && step % 3 === 0) k.note(midi(ch[2 + (step % 2)] + 12), t, d * 3, 0.04, { type: 'triangle' });
    },
  },
  {
    name: 'Radio Marisol', style: 'Dance music from across the water', bpm: 122,
    play(k, n, t, d) {
      const step = n % 16, bar = Math.floor(n / 16), ch = LATIN[Math.floor(bar / 2) % 4];
      if (step % 4 === 0) k.kick(t, 0.85);
      if ([0, 3, 6, 10, 12].includes(step)) k.note(1250, t, 0.05, 0.11, { type: 'sine', attack: 0.001 }); // the clave
      k.hiss(t, 0.03, step % 4 === 2 ? 0.07 : 0.03, 'highpass', 6500); // shaker
      if ([3, 6, 11, 14].includes(step)) k.note(midi(ch[0] + (step === 6 || step === 14 ? 7 : 0)), t, d * 2.4, 0.26, { type: 'triangle', cutoff: 700 });
      if ([2, 5, 8, 11, 14].includes(step)) for (const m of ch.slice(1)) {
        k.note(midi(m + (step === 8 ? 12 : 0)), t, d * 1.3, 0.04, { type: 'triangle' });
        k.note(midi(m + (step === 8 ? 12 : 0)), t, d * 0.8, 0.014, { type: 'square', cutoff: 2400 });
      }
      if (bar % 4 === 3 && step >= 12) k.snare(t, 0.12 + (step - 12) * 0.05);
    },
  },
  {
    name: 'Nocturne', style: 'Piano after midnight', bpm: 63, steps: 12,
    play(k, n, t, d) {
      const step = n % 12, bar = Math.floor(n / 12), ch = NIGHT[bar % 8];
      const piano = (m, at, len, gain) => {
        k.note(midi(m), at, len, gain, { type: 'sine', attack: 0.004 });
        k.note(midi(m) * 2, at, len * 0.5, gain * 0.22, { type: 'sine', attack: 0.004 });
        k.note(midi(m) * 3, at, len * 0.25, gain * 0.08, { type: 'sine', attack: 0.004 });
      };
      if (step % 2 === 0) piano([ch[0], ch[1], ch[2], ch[3], ch[2], ch[1]][step / 2], t, d * 6, 0.24);
      if (step % 4 === 0 && hash(n * 5.3 + 1) > 0.2) piano(MINOR[Math.floor(hash(n * 2.9) * MINOR.length)] + 12, t + 0.01, d * 9, 0.2);
      if (step === 0) for (const m of ch.slice(1)) k.pad(midi(m), t, d * 12, 0.045, 700);
    },
  },
  {
    name: 'Static Drive', style: 'Loud guitars, no talking', bpm: 138,
    play(k, n, t, d) {
      const step = n % 16, bar = Math.floor(n / 16), root = RIFF[(bar * 2 + (step > 7 ? 1 : 0)) % 8];
      if (step === 0 || step === 6 || step === 8 || (bar % 2 === 1 && step === 14)) k.kick(t, 0.85);
      if (step === 4 || step === 12) k.snare(t, 0.38);
      if (step % 2 === 0) k.hat(t, 0.07, step === 14);
      if (step % 2 === 0) {
        const long = step % 8 === 0, len = long ? d * 3.4 : d * 0.9;
        for (const m of [root, root + 7, root + 12]) k.note(midi(m), t, len, 0.11, { type: 'sawtooth', dest: k.fuzz, attack: 0.004 });
        k.note(midi(root - 12), t, len, 0.24, { type: 'triangle', cutoff: 400 });
      }
      if (bar % 4 === 3 && step >= 8 && step % 2 === 0) k.note(midi(64 + [0, 3, 5, 7, 10][Math.floor(hash(n * 4.4) * 5)]), t, d * 1.8, 0.09, { type: 'square', dest: k.fuzz });
    },
  },
];

/**
 * The radio in whatever you are driving, riding, sailing or flying. `,` and `.` step through the
 * stations and off; every tune is made here, a note at a time, and a station is in the same place
 * in its programme whenever you come back to it.
 */
export class Radio {
  constructor(game) {
    const g = (this.g = game);
    this.station = 1; // 0 is off
    this.level = 0;
    this.kit = null;
    this.next = 0;
    this.playing = -1;
    this.duck = 1;
    this.el = document.createElement('div');
    this.el.className = 'radio-chip';
    this.el.innerHTML = '<small></small><span></span>';
    g.hud.root.append(this.el);
    this.shown = 0;
    this.was = false;
    this.timer = setInterval(() => this.schedule(), 70);
    g.saves.push({ key: 'radio', get: () => this.station, set: (n) => { if (Number.isInteger(n) && n >= 0 && n <= STATIONS.length) this.station = n; } });
  }

  /** Is the player in something with a radio? */
  get aboard() {
    const g = this.g, v = g.vehicle;
    return !!v && v !== g.train && v !== g.plane && g.state === 'play' && !g.combat.dead;
  }

  tune(by) {
    const n = STATIONS.length + 1;
    this.station = (this.station + by + n) % n;
    this.ident();
    this.g.audio.blip?.(by > 0);
  }

  ident() {
    const s = STATIONS[this.station - 1];
    this.el.firstChild.textContent = s ? 'Radio · ' + s.name : 'Radio';
    this.el.lastChild.textContent = s ? s.style : 'Off';
    this.shown = 4;
    this.el.classList.add('on');
  }

  update(dt, t, input) {
    const g = this.g, A = g.audio, on = this.aboard;
    if (on && input) {
      if (input.hit('Period')) this.tune(1);
      if (input.hit('Comma')) this.tune(-1);
    }
    if (on && !this.was && this.station) this.ident();
    this.was = on;
    if (this.shown > 0 && (this.shown -= dt) <= 0) this.el.classList.remove('on');
    if (!A.ctx) return;
    // it gives way to sirens, to gunfire and to the phone
    const now = A.ctx.currentTime;
    let duck = 1;
    if (g.heat.siren > 0.25) duck = 0.5;
    if (now - A.lastBang < 1.4) duck = Math.min(duck, 0.4);
    if (g.phone?.loud) duck = Math.min(duck, 0.22);
    this.duck = duck;
    const want = on && this.station ? duck : 0;
    if (Math.abs(want - this.level) > 0.01) {
      this.level = want;
      A.radio.gain.setTargetAtTime(want * 0.5, now, want ? 0.12 : 0.3);
      // the island's own music steps back while a station is on
      const quiet = on && this.station > 0;
      if (quiet !== this.hushed) { this.hushed = quiet; A.setMusic(quiet ? 0.12 : 1, 2); }
    }
  }

  /** Called a few times a second: put the next quarter-second of the station on the audio clock. */
  schedule() {
    const A = this.g.audio;
    if (!A.ctx || !this.aboard || !this.station) { this.playing = -1; return; }
    if (!this.kit) this.kit = new Kit(A.ctx, A.radio, A.noise);
    const s = STATIONS[this.station - 1], d = 60 / s.bpm / (s.steps === 12 ? 3 : 4), now = A.ctx.currentTime;
    if (this.playing !== this.station || this.next * d < now) {
      this.playing = this.station;
      this.next = Math.ceil((now + 0.06) / d);
    }
    while (this.next * d < now + 0.28) {
      s.play(this.kit, this.next, this.next * d, d);
      this.next++;
    }
  }
}
