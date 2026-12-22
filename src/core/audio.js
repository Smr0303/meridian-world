const midi = (m) => 440 * 2 ** ((m - 69) / 12);
// a slow four-chord turn in D: the island's own theme
const CHORDS = [
  [50, 57, 66, 69, 73, 76],
  [47, 54, 62, 66, 69, 76],
  [43, 50, 59, 62, 66, 69],
  [45, 52, 59, 64, 66, 71],
];

/** All sound is synthesised: a drifting pad, engines, wind, sea, tyres, sirens, gunshots and a few chimes. */
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    this.master.connect(limiter).connect(ctx.destination);
    // a long hall, made from decaying noise
    const len = ctx.sampleRate * 4.5, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
    }
    this.hall = ctx.createConvolver();
    this.hall.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.hall.connect(wet).connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0;
    this.music.connect(this.master);
    this.music.connect(this.hall);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);

    const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = noise;
    const loop = (type, freq, q) => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.sfx);
      src.start();
      return { f, g };
    };
    this.wind = loop('bandpass', 500, 0.6);
    this.sea = loop('lowpass', 420, 0.3);
    this.tyres = loop('bandpass', 1500, 5);
    // rotor blades: low noise chopped eleven times a second
    this.rotor = loop('lowpass', 210, 0.8);
    const chop = ctx.createOscillator(), chopDepth = ctx.createGain();
    chop.type = 'square';
    chop.frequency.value = 11;
    this.rotorDepth = chopDepth;
    chopDepth.gain.value = 0;
    chop.connect(chopDepth).connect(this.rotor.g.gain);
    chop.start();
    // the club: everything it plays goes through one gain that follows how close you are
    this.club = ctx.createGain();
    this.club.gain.value = 0;
    this.club.connect(this.sfx);
    this.nextBeat = 0;
    this.beat = 0;
    this.clubLevel = 0;
    // the radio: whatever a station plays goes through this, shaped like a small speaker, with a meter on it
    this.radio = ctx.createGain();
    this.radio.gain.value = 0;
    const rhp = ctx.createBiquadFilter(), rlp = ctx.createBiquadFilter();
    rhp.type = 'highpass';
    rhp.frequency.value = 110;
    rlp.type = 'lowpass';
    rlp.frequency.value = 7200;
    this.radio.connect(rhp).connect(rlp).connect(this.master);
    this.radioMeter = ctx.createAnalyser();
    this.radioMeter.fftSize = 2048;
    rlp.connect(this.radioMeter);
    this.outMeter = ctx.createAnalyser();
    this.outMeter.fftSize = 2048;
    this.master.connect(this.outMeter);
    // rain: hiss on the ground and a duller patter under it
    this.rain = loop('highpass', 2600, 0.4);
    this.patter = loop('bandpass', 900, 0.5);
    this.lastBang = -9; // when a gun or a blast was last heard, for anything that should duck under it
    // a police siren: one voice wailing between two notes
    const so = ctx.createOscillator(), lfo = ctx.createOscillator(), depth = ctx.createGain(), sg = ctx.createGain();
    so.type = 'sawtooth';
    so.frequency.value = 760;
    lfo.frequency.value = 0.62;
    depth.gain.value = 190;
    lfo.connect(depth).connect(so.frequency);
    const sf = ctx.createBiquadFilter();
    sf.type = 'bandpass';
    sf.frequency.value = 1100;
    sf.Q.value = 0.8;
    sg.gain.value = 0;
    so.connect(sf).connect(sg).connect(this.sfx);
    so.start();
    lfo.start();
    this.sirenGain = sg;
    // one engine voice, retuned for car, aircraft and train
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'square';
    const ef = ctx.createBiquadFilter();
    ef.type = 'lowpass';
    ef.frequency.value = 300;
    const eg = ctx.createGain();
    eg.gain.value = 0;
    o1.connect(ef);
    o2.connect(ef);
    ef.connect(eg).connect(this.sfx);
    o1.start();
    o2.start();
    this.engine = { o1, o2, f: ef, g: eg };
    this.chord = 0;
    this.nextChord = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 250);
    this.setMusic(1, 3);
  }

  schedule() {
    const ctx = this.ctx;
    // four on the floor with an off-beat hat and a bass line, only while somebody can hear it
    if (this.clubLevel > 0.01) {
      if (this.nextBeat < ctx.currentTime) this.nextBeat = ctx.currentTime + 0.05;
      while (this.nextBeat < ctx.currentTime + 0.6) {
        const t = this.nextBeat, step = this.beat++ % 16;
        const kick = ctx.createOscillator(), kg = ctx.createGain();
        kick.frequency.setValueAtTime(150, t);
        kick.frequency.exponentialRampToValueAtTime(42, t + 0.16);
        kg.gain.setValueAtTime(0.9, t);
        kg.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        kick.connect(kg).connect(this.club);
        kick.start(t);
        kick.stop(t + 0.26);
        const hat = ctx.createBufferSource(), hf = ctx.createBiquadFilter(), hg = ctx.createGain();
        hat.buffer = this.noise;
        hf.type = 'highpass';
        hf.frequency.value = 7000;
        hg.gain.setValueAtTime(0.16, t + 0.24);
        hg.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        hat.connect(hf).connect(hg).connect(this.club);
        hat.start(t + 0.24, Math.random());
        hat.stop(t + 0.32);
        const bass = ctx.createOscillator(), bf = ctx.createBiquadFilter(), bg = ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.value = midi([33, 33, 36, 33, 31, 31, 38, 36][Math.floor(step / 2)]);
        bf.type = 'lowpass';
        bf.frequency.value = 420;
        bg.gain.setValueAtTime(0.0001, t + 0.12);
        bg.gain.linearRampToValueAtTime(0.3, t + 0.15);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
        bass.connect(bf).connect(bg).connect(this.club);
        bass.start(t + 0.12);
        bass.stop(t + 0.46);
        this.nextBeat += 0.48;
      }
    }
    while (this.nextChord < ctx.currentTime + 1) {
      const t = this.nextChord, notes = CHORDS[this.chord % CHORDS.length];
      for (const [i, m] of notes.entries()) {
        for (const det of [-6, 7]) {
          const o = ctx.createOscillator();
          o.type = i < 2 ? 'triangle' : 'sawtooth';
          o.frequency.value = midi(m);
          o.detune.value = det;
          const f = ctx.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.setValueAtTime(380, t);
          f.frequency.linearRampToValueAtTime(1150, t + 4.5);
          f.frequency.linearRampToValueAtTime(420, t + 10);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(i < 2 ? 0.05 : 0.02, t + 3);
          g.gain.linearRampToValueAtTime(0, t + 10.5);
          o.connect(f).connect(g).connect(this.music);
          o.start(t);
          o.stop(t + 11);
        }
      }
      // a few glass notes over the top
      for (let k = 0; k < 4; k++) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        const at = t + 0.6 + k * 1.9 + Math.random() * 0.5;
        o.frequency.value = midi(notes[2 + Math.floor(Math.random() * 4)] + 12);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.045, at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0004, at + 3.2);
        o.connect(g).connect(this.music);
        o.start(at);
        o.stop(at + 3.4);
      }
      this.chord++;
      this.nextChord += 8;
    }
  }

  setMusic(level, seconds = 2) {
    if (!this.ctx) return;
    this.music.gain.cancelScheduledValues(this.ctx.currentTime);
    this.music.gain.setTargetAtTime(level, this.ctx.currentTime, seconds / 3);
  }

  /** The swell under the title. */
  swell() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(73.4, t);
    sub.frequency.exponentialRampToValueAtTime(36.7, t + 5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, t + 6);
    sub.connect(g).connect(this.master);
    sub.start(t);
    sub.stop(t + 6.2);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(5000, t + 1.4);
    f.frequency.exponentialRampToValueAtTime(700, t + 3);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(0.14, t + 1.2);
    ng.gain.linearRampToValueAtTime(0, t + 3);
    src.connect(f).connect(ng).connect(this.hall);
    src.start(t);
    src.stop(t + 3.1);
    for (const [i, m] of [62, 69, 74, 78, 81].entries()) this.tone(midi(m), 0.07, 5, t + i * 0.09);
  }

  tone(freq, level, decay, at) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0004, at + decay);
    o.connect(g);
    g.connect(this.master);
    g.connect(this.hall);
    o.start(at);
    o.stop(at + decay + 0.1);
  }

  chime(big = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(midi(big ? 74 : 81), 0.07, 1.4, t);
    this.tone(midi(big ? 81 : 86), 0.06, 1.8, t + 0.11);
    if (big) this.tone(midi(86), 0.05, 2.2, t + 0.22);
  }

  /** A burst of filtered noise with a fast attack and an exponential tail. */
  burst(type, freq, q, level, decay, hall = 0) {
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + decay);
    src.connect(f).connect(g).connect(this.sfx);
    if (hall) {
      const h = ctx.createGain();
      h.gain.value = hall;
      g.connect(h).connect(this.hall);
    }
    src.start(t, Math.random() * 2);
    src.stop(t + decay + 0.05);
  }

  thump(from, to, level, decay) {
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + decay);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  /** A gunshot; `level` falls with distance. */
  shot(level = 1) {
    if (!this.ctx) return;
    if (level > 0.35) this.lastBang = this.ctx.currentTime;
    this.burst('bandpass', 1900, 0.6, 0.85 * level, 0.11, 0.25);
    this.burst('lowpass', 520, 0.4, 0.9 * level, 0.26, 0.3);
    this.thump(190, 48, 0.7 * level, 0.09);
  }

  /** An explosion; `level` falls with distance. */
  boom(level = 1) {
    if (!this.ctx) return;
    this.lastBang = this.ctx.currentTime;
    this.burst('lowpass', 260, 0.4, 1.5 * level, 1.2, 0.6);
    this.burst('bandpass', 900, 0.5, 0.8 * level, 0.32, 0.3);
    this.thump(120, 26, 1.3 * level, 0.75);
  }

  /** How hard it is raining, 0..1, as heard from where the camera is. */
  weather(rain) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.rain.g.gain.setTargetAtTime(rain * 0.09, t, 0.5);
    this.patter.g.gain.setTargetAtTime(rain * 0.07, t, 0.5);
  }

  /** Thunder: a crack if it is close, then a long roll. */
  thunder(level = 1) {
    if (!this.ctx) return;
    if (level > 0.6) this.burst('bandpass', 1400, 0.4, 0.5 * level, 0.25, 0.4);
    this.burst('lowpass', 150, 0.3, 1.3 * level, 3.6, 0.8);
    this.thump(70, 28, 0.9 * level, 1.8);
  }

  /** The phone ringing once: two quick double notes. */
  ring() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [i, m] of [88, 93, 88, 93].entries()) this.tone(midi(m), 0.05, 0.16, t + i * 0.11 + (i > 1 ? 0.18 : 0));
  }

  /** A soft tick for moving about a menu. */
  blip(up = false) {
    if (!this.ctx) return;
    this.tone(midi(up ? 86 : 81), 0.03, 0.09, this.ctx.currentTime);
  }

  /** The loudest sample on a meter just now: 'radio' or 'out'. Above 1 means clipping. */
  peak(which = 'out') {
    const m = which === 'radio' ? this.radioMeter : this.outMeter;
    if (!m) return 0;
    const buf = new Float32Array(m.fftSize);
    m.getFloatTimeDomainData(buf);
    let p = 0;
    for (let i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i]));
    return p;
  }

  /** A fist landing. */
  punch() {
    if (!this.ctx) return;
    this.burst('lowpass', 750, 0.6, 0.55, 0.09);
    this.thump(170, 60, 0.5, 0.07);
  }

  /** A rocket leaving its tube. */
  whoosh() {
    if (!this.ctx) return;
    this.burst('bandpass', 700, 1.1, 0.7, 0.7, 0.2);
  }

  /** Something heavy meeting something else: a crash, a body, a bullet in metal. */
  thud(level = 1) {
    if (!this.ctx) return;
    this.burst('lowpass', 900, 0.5, 0.7 * level, 0.22);
    this.thump(110, 40, 0.6 * level, 0.16);
  }

  /** The dry click of an empty chamber, or the two clicks of a fresh magazine. */
  click(reload = false) {
    if (!this.ctx) return;
    this.burst('highpass', 3200, 0.7, 0.25, 0.03);
    if (reload) setTimeout(() => this.burst('highpass', 2400, 0.7, 0.3, 0.04), 520);
  }

  /** Per-frame mix. engine: { gain, freq, cutoff }; wind, sea, tyres and siren are 0..1. */
  mix(engine, wind, sea, tyres = 0, siren = 0, rotor = 0, club = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, e = this.engine;
    e.g.gain.setTargetAtTime(engine.gain, t, 0.08);
    e.o1.frequency.setTargetAtTime(engine.freq, t, 0.06);
    e.o2.frequency.setTargetAtTime(engine.freq * 0.5, t, 0.06);
    e.f.frequency.setTargetAtTime(engine.cutoff, t, 0.1);
    this.wind.g.gain.setTargetAtTime(wind * 0.22, t, 0.3);
    this.wind.f.frequency.setTargetAtTime(350 + wind * 900, t, 0.3);
    this.sea.g.gain.setTargetAtTime(sea * 0.2, t, 0.6);
    this.tyres.g.gain.setTargetAtTime(tyres * 0.16, t, 0.05);
    this.tyres.f.frequency.setTargetAtTime(1200 + tyres * 700, t, 0.1);
    this.sirenGain.gain.setTargetAtTime(siren * 0.045, t, 0.25);
    this.rotor.g.gain.setTargetAtTime(rotor * 0.2, t, 0.3);
    this.rotorDepth.gain.setTargetAtTime(rotor * 0.14, t, 0.3);
    this.clubLevel = club;
    this.club.gain.setTargetAtTime(club * 0.5, t, 0.25);
  }

  toggle() {
    if (!this.ctx) return true;
    this.muted = !this.muted;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.1);
    return this.muted;
  }
}
