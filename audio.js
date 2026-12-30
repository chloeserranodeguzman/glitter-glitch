// Sound in, numbers out. The source is the built-in beat, a song file, or levels
// sent by a page that embeds this one. read() returns bass, mid and high from 0 to 1, plus
// `kick`, which jumps to 1 on a beat and falls away.
const Sound = (() => {
  let ctx, analyser, master, squash, tapped, taps = 0, bins, noise, timer, player, url;
  let source = 'none', starting = null, next = 0, step = 0; // starting: the beat or song that is about to play. Whatever stops it or comes after it takes its place
  const peak = { bass: .3, mid: .2, high: .1 }, level = { bass: 0, mid: 0, high: 0, kick: 0 };
  let average = 0, lastKick = 0, sent = null, sentAt = 0;
  const ears = Rules.Ears();
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

  function wake() { // sound even with the iPhone silent switch on
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      analyser = ctx.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = .55;
      bins = new Float32Array(analyser.frequencyBinCount);
      squash = ctx.createDynamicsCompressor();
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
    clearInterval(timer);
    if (player) { player.pause(); player.element?.disconnect(); player = null; }
    if (url) { URL.revokeObjectURL(url); url = null; }
    if (ctx && !taps) ctx.suspend(); // a recording goes on in silence
    source = 'none'; starting = null; ears.forget();
  }

  function listen(now) {
    analyser.getFloatFrequencyData(bins);
    const width = ctx.sampleRate / analyser.fftSize;
    return ears.hear(now, (lo, hi) => { // average power of a band, in decibels
      let sum = 0, n = 0;
      for (let i = Math.max(1, Math.round(lo / width)); i <= hi / width; i++) { sum += 10 ** (bins[i] / 10); n++; }
      return Math.max(-95, 10 * Math.log10(sum / n + 1e-12));
    }, now - lastKick > 230);
  }

  let lastRead = 0;
  function read(now) {
    const dt = lastRead && now > lastRead ? Math.min(.1, (now - lastRead) / 1000) : 1 / 60; lastRead = now;
    let raw = null, fresh = false;
    if (sent && now - sentAt < 400 && source === 'none') raw = sent;
    const own = source !== 'none' ? listen(now) : null;
    for (const k of ['bass', 'mid', 'high']) {
      if (raw) peak[k] = Math.max(raw[k], peak[k] * Rules.keep(.9985, dt), .08); // quiet and loud songs fill the same range
      const v = own ? own[k] : raw ? raw[k] / peak[k] : 0;
      level[k] += (v - level[k]) * Rules.move(v > level[k] ? .6 : .14, dt);
    }
    if (own) fresh = own.beat;
    else if (raw) {
      const b = raw.bass / peak.bass;
      fresh = b > average * 1.18 + .06 && now - lastKick > 230;
      average += (b - average) * Rules.move(.12, dt);
    }
    if (fresh) { lastKick = now; level.kick = 1; } else level.kick *= Rules.keep(.9, dt);
    level.beat = fresh; level.on = !!(own || raw);
    return level;
  }

  return {
    read, stop,
    get source() { return source; },
    get busy() { return source !== 'none' || !!starting; }, // playing, or about to
    async beat() {
      stop(); const mine = starting = {};
      await wake();
      if (starting !== mine) return;
      starting = null; source = 'beat'; step = 0; next = 0; schedule(); timer = setInterval(schedule, 50);
    },
    get paused() { return source === 'song' && !!player?.paused; },
    resume: () => player.play(),
    // ended: when it is over. changed: when it was paused or goes on, also from outside this page
    async song(file, ended, changed) {
      stop(); const mine = starting = {};
      await wake();
      if (starting !== mine) return;
      url = URL.createObjectURL(file); player = new Audio(url);
      player.element = ctx.createMediaElementSource(player); player.element.connect(master);
      player.onended = ended;
      player.onplay = player.onpause = () => { if (starting !== mine && source === 'song' && !player?.ended) changed(); }; // headphones and keyboards can pause it too
      try { await player.play(); } catch (e) { if (starting === mine) throw e; } // stopping it early is not a mistake
      if (starting === mine) { starting = null; source = 'song'; }
    },
    // Gives everything that plays to `hear`, in pieces (see tap.js), until end()
    async tap(hear) {
      await wake();
      await (tapped ??= ctx.audioWorklet.addModule('tap.js'));
      const node = new AudioWorkletNode(ctx, 'tap', { channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2] });
      taps++; squash.connect(node); node.connect(ctx.destination); // it plays nothing itself, but only runs when it is plugged in
      const over = new Promise((done) => { node.port.onmessage = ({ data }) => { if (data) hear(data); else done(); }; });
      return {
        rate: ctx.sampleRate, now: () => ctx.currentTime,
        async end() { node.port.postMessage('end'); await over; squash.disconnect(node); node.disconnect(); taps--; if (source === 'none' && !taps) ctx.suspend(); },
      };
    },
    levels(l, now) { sent = l; sentAt = now; },
  };
})();
