// Sound in, numbers out. The source is the built-in beat, a song file, the microphone, or levels
// sent by a page that embeds this one. read() returns bass, mid and high from 0 to 1, plus
// `kick`, which jumps to 1 on a beat and falls away.
const Sound = (() => {
  let ctx, analyser, master, bins, noise, timer, stream, player, url;
  let source = 'none', next = 0, step = 0, turn = 0; // `turn` counts changes of sound, so a late microphone answer can’t cut in
  const peak = { bass: .3, mid: .2, high: .1 }, level = { bass: 0, mid: 0, high: 0, kick: 0 };
  let average = 0, lastKick = 0, sent = null, sentAt = 0;
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

  function wake(use = 'playback') { // sound even with the iPhone silent switch on; the microphone needs its own setting
    if (navigator.audioSession) navigator.audioSession.type = use;
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      analyser = ctx.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = .55;
      bins = new Float32Array(analyser.frequencyBinCount);
      const squash = ctx.createDynamicsCompressor();
      master = ctx.createGain(); master.gain.value = .55;
      master.connect(squash).connect(ctx.destination); squash.connect(analyser);
      noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      noise.getChannelData(0).forEach((_, i, d) => { d[i] = Math.random() * 2 - 1; });
    }
    return ctx.resume();
  }

  // --- The built-in beat: a shuffled two-step at 132 bpm with detuned stabs ---
  const tick = 60 / 132 / 4;
  function tone(t, type, from, to, len, vol, cut) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len * .4);
    f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(80, cut * .3), t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + len);
  }
  function hiss(t, freq, len, vol) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = 'highpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random() * .2); s.stop(t + len);
  }
  const CHORDS = [[57, 60, 64, 67], [53, 57, 60, 64], [50, 53, 57, 60], [55, 59, 62, 65]], RIFF = [76, 0, 0, 79, 0, 0, 81, 0, 0, 79, 0, 76, 0, 0, 72, 0];
  function play(n, at) {
    const s = n % 16, bar = (n >> 4) % 4, round = n >> 6, t = at + (s % 2 ? tick * .28 : 0), chord = CHORDS[bar];
    if (s === 0 || s === 10 || (bar === 3 && s === 7)) tone(t, 'sine', 160, 44, .3, 1, 4000);
    if (s === 4 || s === 12) { hiss(t, 1500, .15, .45); hiss(t + .012, 2600, .09, .25); }
    if (s % 2 === 0) hiss(t, 8000, s % 4 === 2 ? .11 : .035, .2);
    if (s % 2 && (n * 7) % 5 < 3) hiss(t, 9500, .03, .11);
    if ([0, 3, 7, 10, 13].includes(s)) tone(t, 'sawtooth', hz(chord[0] - 24), hz(chord[0] - 24 - (s === 13 ? 5 : 0)), .24, .42, 620);
    if ([2, 5, 11].includes(s)) chord.forEach((k) => [-.09, .09].forEach((d) => tone(t, 'sawtooth', hz(k + 12 + d), hz(k + 12 + d), .2, .06, 3800)));
    if (round % 2 && RIFF[s]) tone(t, 'square', hz(RIFF[s] - (bar === 2 ? 2 : 0)), hz(RIFF[s] - (bar === 2 ? 2 : 0)), .16, .09, 5200);
  }
  function schedule() {
    if (next < ctx.currentTime) next = ctx.currentTime + .05;
    while (next < ctx.currentTime + .2) { play(step++, next); next += tick; }
  }

  function stop() {
    turn++;
    clearInterval(timer);
    if (player) { player.pause(); player.element?.disconnect(); player = null; }
    if (url) { URL.revokeObjectURL(url); url = null; }
    if (stream) { stream.input.disconnect(); stream.getTracks().forEach((t) => t.stop()); stream = null; }
    if (ctx) ctx.suspend();
    source = 'none'; forget();
  }

  // Songs and rooms are judged by how much the sound changes, not how loud it is. A finished song is loud
  // all the way through, and a room hums all the time, so loudness alone says little about the music.
  const EDGES = [40, 90, 180, 360, 720, 1400, 2800, 5600, 11000], WEIGHT = [1, 1, .8, .6, .5, .4, .3, .2];
  let range, recent, usual, spread, heard, age;
  function forget() { range = {}; recent = null; usual = 4; spread = 1; heard = 0; age = 0; }
  forget();
  function listen(now) {
    const dt = Math.min(.1, Math.max(.001, (now - heard) / 1000)), ease = (secs) => 1 - Math.exp(-dt / secs);
    heard = now;
    analyser.getFloatFrequencyData(bins);
    const width = ctx.sampleRate / analyser.fftSize;
    const loud = (lo, hi) => { // average power of a band, in decibels
      let sum = 0, n = 0;
      for (let i = Math.max(1, Math.round(lo / width)); i <= hi / width; i++) { sum += 10 ** (bins[i] / 10); n++; }
      return Math.max(-95, 10 * Math.log10(sum / n + 1e-12));
    };
    // When sound starts, or comes back after silence, that is a beat. Measure afresh from there: quickly, then steadier
    const bands = WEIGHT.map((_, i) => loud(EDGES[i], EDGES[i + 1]));
    const quiet = Math.max(...bands) < -90, back = !quiet && !age;
    age = quiet ? 0 : age + dt;
    if (age < .15) { range = {}; recent = null; }
    const settle = Math.min(1.5, .15 + age * .5), out = {};
    for (const [k, lo, hi] of [['bass', 30, 150], ['mid', 300, 2400], ['high', 5000, 13000]]) {
      const db = loud(lo, hi), r = range[k] ??= { mean: db, top: db };
      r.mean += (db - r.mean) * ease(settle);
      r.top = Math.max(db, r.top + (r.mean - r.top) * ease(4));
      const room = r.top - r.mean;
      out[k] = Math.min(1, Math.max(0, .4 * Math.min(1, room / 6) + .6 * (db - r.mean) / Math.max(5, room)));
    }
    // A beat is a sudden rise across the bands, clearly bigger than this song's usual flutter
    recent ??= bands.slice();
    let rise = 0;
    bands.forEach((db, i) => { rise += WEIGHT[i] * Math.max(0, db - recent[i]); recent[i] += (db - recent[i]) * ease(.07); });
    out.beat = (back || rise > Math.max(5, usual + spread)) && now - lastKick > 230;
    usual += (rise - usual) * ease(settle); spread += (Math.abs(rise - usual) - spread) * ease(settle);
    return out;
  }

  function read(now) {
    let raw = null, fresh = false;
    if (sent && now - sentAt < 400 && source === 'none') raw = sent;
    const own = source !== 'none' ? listen(now) : null;
    for (const k of ['bass', 'mid', 'high']) {
      if (raw) peak[k] = Math.max(raw[k], peak[k] * .9985, .08); // quiet and loud songs fill the same range
      const v = own ? own[k] : raw ? raw[k] / peak[k] : 0;
      level[k] += (v - level[k]) * (v > level[k] ? .6 : .14);
    }
    if (own) fresh = own.beat;
    else if (raw) {
      const b = raw.bass / peak.bass;
      fresh = b > average * 1.18 + .06 && now - lastKick > 230;
      average += (b - average) * .12;
    }
    if (fresh) { lastKick = now; level.kick = 1; } else level.kick *= .9;
    level.beat = fresh; level.on = !!(own || raw);
    return level;
  }

  return {
    read, stop,
    get source() { return source; },
    async beat() { stop(); await wake(); source = 'beat'; step = 0; next = 0; schedule(); timer = setInterval(schedule, 50); },
    async song(file, ended) {
      stop(); await wake();
      url = URL.createObjectURL(file); player = new Audio(url);
      player.element = ctx.createMediaElementSource(player); player.element.connect(master);
      player.onended = ended;
      await player.play(); source = 'song';
    },
    async mic() {
      stop();
      const mine = turn, ready = wake('play-and-record'); // while the click still counts, before the browser asks
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      await ready;
      if (mine !== turn) return s.getTracks().forEach((t) => t.stop());
      stream = s; stream.input = ctx.createMediaStreamSource(s); stream.input.connect(analyser); // listened to, never played back or recorded
      source = 'mic';
    },
    levels(l, now) { sent = l; sentAt = now; },
  };
})();
