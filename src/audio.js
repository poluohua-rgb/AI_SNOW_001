/**
 * Replay mode plays the reference video's own sound track (assets/original-audio.m4a)
 * and the picture follows that track's clock, so the two cannot drift apart.
 * Player control has no fixed timeline, so there the sound is synthesised with
 * WebAudio (a wind bed, a small looping tune and one-shot effects triggered by
 * what the player does); its end card plays the last part of the original track.
 * The synthesised replay cues below are only a fallback for a track that fails to load.
 */

const TRACK_URL = 'assets/original-audio.m4a';
const END_CARD_AT = 36.0;

const BEAT = 0.4;

const range = (t0, t1, step, name) => {
  const out = [];
  for (let t = t0; t <= t1 + 1e-6; t += step) out.push([Math.round(t * 1000) / 1000, name]);
  return out;
};

const CUES = [
  [0.15, 'boom'], [0.59, 'alert'], [1.5, 'shiver'], [2.52, 'thaw'], [3.1, 'sparkle'], [3.55, 'pop'],
  [6.24, 'chop'], [6.5, 'chop'], [6.74, 'chop'], [6.94, 'ding'], [7.13, 'pop'], [8.17, 'whoosh'],
  [8.43, 'pop'], [8.55, 'pop'], [8.65, 'pop'], ...range(8.81, 9.1, 0.133, 'tick'),
  [9.21, 'sparkle'], [9.69, 'thud'], [10.0, 'ignite'], [10.22, 'warm'], [11.1, 'alert'],
  [12.3, 'chop'], [12.51, 'chop'], [12.75, 'chop'], [13.05, 'ding'], [13.5, 'chop'], [13.75, 'chop'], [14.0, 'chop'], [14.28, 'ding'],
  [15.0, 'whoosh'], ...range(15.91, 17.64, 0.133, 'tick'), [17.72, 'sparkle'], [17.82, 'pop'],
  [18.55, 'chop'], [18.88, 'chop'], [19.24, 'chop'], [19.41, 'chop'], [19.74, 'chop'], [20.0, 'ding'],
  [21.48, 'whoosh'], ...range(21.85, 23.84, 0.133, 'tick'), [23.95, 'sparkle'], [24.07, 'pop'], [24.38, 'whoosh'], [24.66, 'build'],
  [25.31, 'ding'], [25.64, 'pop'], [26.05, 'ding'], [26.38, 'build'],
  [27.73, 'whoosh'], ...range(28.25, 30.11, 0.133, 'tick'), [30.22, 'sparkle'], [30.44, 'pop'], [30.72, 'build'], [30.95, 'ding'],
  [31.35, 'ding'], [31.98, 'ding'], [32.66, 'ding'],
  [32.98, 'upgrade'], [33.09, 'thud'], [33.49, 'ignite'], [33.62, 'fanfare'],
  [36.0, 'gust'], [36.46, 'pop'], [36.62, 'pop'], [36.8, 'arrow'], [37.48, 'ignite'], [37.77, 'fanfare'], [38.25, 'sparkle'],
].sort((a, b) => a[0] - b[0]);

const CHORDS = [
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [261.63, 329.63, 392.0],
  [196.0, 246.94, 293.66],
];

export class Sound {
  /** `now` returns the timeline position in seconds; `silent` skips loading (frame capture). */
  constructor(now = () => 0, silent = false) {
    this.now = now;
    this.want = true;
    this.live = false;
    // True once the browser has refused to start sound without a tap.
    this.held = false;
    this.mode = 'replay';
    this.onchange = () => {};
    this.ctx = null;
    this.last = 0;
    this.cue = 0;
    this.beat = -1;
    this.token = 0;
    this.endStarted = false;
    this.failed = silent;
    this.track = new Audio();
    this.track.preload = 'auto';
    this.loaded = silent ? Promise.resolve() : fetch(TRACK_URL)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((buf) => new Promise((ok, bad) => {
        /* A blob URL can be seeked on any host, with or without range requests. */
        this.track.src = URL.createObjectURL(new Blob([buf], { type: 'audio/mp4' }));
        this.track.addEventListener('canplaythrough', ok, { once: true });
        this.track.addEventListener('error', bad, { once: true });
        this.track.load();
      }))
      .catch(() => { this.failed = true; });
  }

  /** True while synthesised sound should be heard. */
  get on() { return this.want && this.live && (this.mode === 'play' ? !this.endStarted : this.failed); }

  init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain();
    this.master.gain.value = 0.0;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 2147483647) * 2 - 1; }
    /* wind bed */
    const src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 420; lp.Q.value = 0.6;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.17;
    const lg = ctx.createGain(); lg.gain.value = 180;
    lfo.connect(lg); lg.connect(lp.frequency);
    this.wind = ctx.createGain(); this.wind.gain.value = 0.11;
    src.connect(lp); lp.connect(this.wind); this.wind.connect(this.master);
    src.start(); lfo.start();
    return true;
  }

  setLive(v) {
    const held = !v;
    if (v !== this.live || held !== this.held) { this.live = v; this.held = held; this.onchange(); }
    this.synth();
  }

  /** Bring the synthesiser in line with `on`. It is only created once the browser allows sound. */
  synth() {
    if (!this.ctx && !(this.on && this.init())) return;
    if (this.on) this.ctx.resume();
    this.master.gain.setTargetAtTime(this.on ? 0.9 : 0, this.ctx.currentTime, 0.05);
  }

  /** Start (or restart) sound for `mode` at the current timeline position. */
  begin(mode = this.mode) {
    this.mode = mode;
    this.endStarted = false;
    this.token++;
    this.track.pause();
    this.seek(this.now());
    this.synth();
    if (!this.want) return;
    if (mode === 'replay') this.playTrack(() => this.now());
    else this.probe();
  }

  /** Play the original track from `at()`, read at the last moment so a slow start cannot leave it behind the picture. */
  async playTrack(at) {
    const token = this.token;
    await this.loaded;
    if (token !== this.token) return;
    if (this.failed) { this.probe(); return; }
    const t = at();
    if (t >= this.track.duration - 0.05) return;
    try {
      this.track.currentTime = t;
      await this.track.play();
      if (token !== this.token) { this.track.pause(); return; }
      this.setLive(true);
    } catch (e) {
      if (e.name === 'NotAllowedError') this.setLive(false);
    }
  }

  /** Find out whether the browser lets this page make sound without a tap (used where no track is playing). */
  probe() {
    if (this.live) { this.synth(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) { this.setLive(false); return; }
    if (!AC) return;
    if (!this.ctx) this.init();
    this.ctx.resume().then(() => this.setLive(true)).catch(() => {});
  }

  /** The user's sound switch. Returns the new choice. */
  toggle() {
    this.want = !this.want;
    if (this.want) this.begin(); else { this.token++; this.track.pause(); this.synth(); }
    this.onchange();
    return this.want;
  }

  /** Called on the first tap or key press when sound is wanted but the browser has held it back. */
  gesture() {
    if (!this.want || this.live || this.kicked) return;
    // One tap fires several events (pointerup, click); start once.
    this.kicked = true;
    setTimeout(() => { this.kicked = false; }, 300);
    if (this.mode === 'play' && this.endStarted) this.endStarted = false;
    else this.begin();
  }

  /** The page was hidden or shown again: the track must not run on while the picture is frozen. */
  visible(v) {
    if (!v) {
      this.away = !this.track.paused && !this.track.ended;
      if (this.away) { this.token++; this.track.pause(); }
    } else if (this.away) {
      this.away = false;
      if (!this.want) return;
      if (this.mode === 'replay') this.playTrack(() => this.now());
      else this.endStarted = false;
    }
  }

  /** Position of the original track in seconds while it is audibly running, else null. */
  clock() {
    const a = this.track;
    if (this.mode !== 'replay' || !this.want || a.paused || a.ended || a.seeking || a.readyState < 3) return null;
    return a.currentTime;
  }

  /** Jump the track to timeline position t (the picture could not keep up, or ran ahead). */
  resync(t) {
    if (t < this.track.duration - 0.05) this.track.currentTime = t;
  }

  /** Player control reached its end card `e` seconds ago: play the end of the original track with it. */
  endCard(e) {
    if (!this.want || this.failed) return;
    const a = this.track, at = END_CARD_AT + e;
    if (!this.endStarted) {
      this.endStarted = true;
      this.synth();
      if (at < a.duration - 0.05) {
        a.currentTime = at;
        a.play().then(() => this.setLive(true)).catch(() => {});
      }
    } else if (!a.paused && !a.ended && !a.seeking && Math.abs(a.currentTime - at) > 0.06 && at < a.duration - 0.05) {
      a.currentTime = at;
    }
  }

  seek(t) {
    this.last = t;
    this.cue = CUES.findIndex((c) => c[0] > t);
    if (this.cue < 0) this.cue = CUES.length;
    this.beat = Math.floor(t / (BEAT / 2));
  }

  /** Called once per simulation step. */
  sync(game, mode) {
    if (!this.on) return;
    const t = game.time;
    if (t < this.last) this.seek(t);
    this.last = t;
    if (mode === 'replay') {
      while (this.cue < CUES.length && CUES[this.cue][0] <= t) {
        this.play(CUES[this.cue][1]);
        this.cue++;
      }
      if (t > 39.45) return;
    }
    const b = Math.floor(t / (BEAT / 2));
    if (b !== this.beat) {
      this.beat = b;
      this.music(b, t, mode);
    }
  }

  music(b, t, mode) {
    const lively = mode !== 'replay' || t > 10.1;
    const grand = mode === 'replay' && t > 33.6;
    const bar = Math.floor(b / 8) % CHORDS.length, step = b % 8;
    const ch = CHORDS[bar];
    if (step === 0 || step === 4) this.tone(ch[0] / 2, 0.36, 'triangle', 0.16, 0.01);
    if (lively) {
      const order = [0, 1, 2, 1, 0, 2, 1, 2];
      this.tone(ch[order[step]] * 2, 0.22, 'sine', grand ? 0.085 : 0.06, 0.004);
      if (step % 2 === 0) this.noiseHit(6000, 0.03, 0.02, 'highpass');
    } else if (step % 4 === 0) {
      this.tone(ch[2], 0.6, 'sine', 0.04, 0.05);
    }
    if (grand && step === 0) for (const f of ch) this.tone(f, 0.75, 'sawtooth', 0.022, 0.03);
  }

  tone(freq, dur, type = 'sine', vol = 0.1, attack = 0.005, slideTo = 0, delay = 0) {
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  noiseHit(freq, dur, vol, type = 'lowpass', sweepTo = 0, delay = 0, q = 0.8) {
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t0);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.02);
  }

  play(name) {
    if (!this.on || !this.ctx) return;
    switch (name) {
      case 'tick':
        this.tone(330, 0.06, 'triangle', 0.13, 0.002, 170);
        this.noiseHit(2400, 0.04, 0.07, 'bandpass');
        break;
      case 'chop':
        this.tone(150, 0.11, 'triangle', 0.22, 0.002, 70);
        this.noiseHit(1500, 0.08, 0.14);
        break;
      case 'thud':
        this.tone(90, 0.3, 'sine', 0.3, 0.004, 42);
        this.noiseHit(500, 0.2, 0.14);
        break;
      case 'boom':
        this.tone(70, 0.6, 'sine', 0.34, 0.006, 34);
        this.noiseHit(900, 0.5, 0.16, 'lowpass', 120);
        break;
      case 'pop':
        this.tone(320, 0.09, 'sine', 0.13, 0.003, 760);
        break;
      case 'ding':
        this.tone(1046.5, 0.32, 'sine', 0.1, 0.003);
        this.tone(1568, 0.26, 'sine', 0.05, 0.003, 0, 0.05);
        break;
      case 'alert':
        this.tone(660, 0.09, 'square', 0.05, 0.003);
        this.tone(880, 0.14, 'square', 0.05, 0.003, 0, 0.1);
        break;
      case 'shiver':
        for (let i = 0; i < 5; i++) this.tone(1300 - i * 90, 0.05, 'sine', 0.04, 0.002, 0, i * 0.06);
        break;
      case 'thaw':
      case 'sparkle':
        [1318.5, 1568, 2093, 2637].forEach((f, i) => this.tone(f, 0.22, 'sine', 0.05, 0.003, 0, i * 0.05));
        break;
      case 'whoosh':
        this.noiseHit(500, 0.38, 0.14, 'bandpass', 3200, 0, 1.2);
        break;
      case 'gust':
        this.noiseHit(300, 0.9, 0.3, 'bandpass', 2400, 0, 0.7);
        this.tone(60, 0.7, 'sine', 0.2, 0.01, 36);
        break;
      case 'warm':
        this.noiseHit(300, 0.7, 0.16, 'lowpass', 1800);
        [392, 523.25, 659.25].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.07, 0.01, 0, i * 0.07));
        break;
      case 'ignite':
        this.noiseHit(200, 0.8, 0.26, 'lowpass', 2600);
        this.tone(55, 0.7, 'sine', 0.26, 0.01, 110);
        break;
      case 'build':
        this.tone(196, 0.16, 'triangle', 0.16, 0.003, 392);
        [523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.08, 0.003, 0, 0.08 + i * 0.06));
        this.noiseHit(1200, 0.2, 0.08);
        break;
      case 'upgrade':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.1, 0.003, 0, i * 0.07));
        break;
      case 'fanfare':
        [[392, 0], [523.25, 0.12], [659.25, 0.24], [783.99, 0.36], [1046.5, 0.5]].forEach(([f, d]) => {
          this.tone(f, 0.55, 'sawtooth', 0.045, 0.01, 0, d);
          this.tone(f * 2, 0.5, 'sine', 0.05, 0.01, 0, d);
        });
        break;
      case 'arrow':
        this.noiseHit(3000, 0.3, 0.14, 'bandpass', 700, 0, 2);
        this.tone(240, 0.08, 'triangle', 0.14, 0.002, 120);
        break;
      default:
    }
  }
}
