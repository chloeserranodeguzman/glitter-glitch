// What Glitter Glitch works out before anything is drawn or played, so that it can be tested without a browser.
const Rules = {
  FRAMES: 30, // pictures a second in a recording, as in a Reel
  time: (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`,
  // Which picture of the recording belongs to this moment, or null when it is already there
  slot(seconds, last) { const slot = Math.floor(seconds * Rules.FRAMES + .001); return slot > last ? slot : null; },

  // Numbers in the effects are for sixty pictures a second. These make them last as long on a faster or slower screen.
  keep: (part, dt) => part ** (dt * 60), // how much is left after dt seconds, of something that keeps this part in each picture
  move: (part, dt) => 1 - (1 - part) ** (dt * 60), // how far it goes in dt seconds, for something that goes this part of the way in each picture
  // How many sixtieths of a second went by since the last picture, in whole ones, and never many at once
  Ticks() { let rest = .5; return (dt) => { rest += Math.min(4, dt * 60); const n = Math.floor(rest); rest -= n; return n; }; },

  // A message from the page around this one: { app, stop } or { app, bass, mid, high }. Anything else is not for us
  message(d) {
    if (!d || d.app !== 'glitter-glitch') return null;
    const { bass, mid, high } = d;
    return { stop: !!d.stop, levels: [bass, mid, high].every((n) => n >= 0 && n <= 1) ? { bass, mid, high } : null };
  },

  // Try every way to break the words of a tag into up to three lines and keep the one with the biggest letters.
  // measure: how wide a line is with letters 100 high
  lines(words, measure) {
    let lines = [], size = 0;
    for (let cuts = 0; cuts < 2 ** Math.max(0, words.length - 1); cuts++) {
      const rows = words.reduce((r, w, i) => { if (i && !(cuts >> (i - 1) & 1)) r[r.length - 1] += ` ${w}`; else r.push(w); return r; }, []);
      const fits = Math.min(520, 152000 / Math.max(1, ...rows.map(measure)), 1000 / rows.length);
      if (rows.length < 4 && fits > size * (rows.length > 2 ? 1.5 : 1)) { size = fits; lines = rows; } // three lines only when it helps a lot
    }
    return { lines, size };
  },

  // If the device struggles, draw fewer pixels, and near the bottom fewer flakes. A cut that doesn't help is undone
  // (the browser may simply be holding frames back), and quality climbs again once there is room for it.
  Pace() {
    let level = 0, clock = 0, pace = .016, slow = 0, skip = 0, trial = null, hold = 0, up = 0, wait = 6;
    return {
      get level() { return level; },
      pardon() { skip = 4; }, // the next frames are slow for another reason, like writing a new tag
      tick(dt) { // seconds since the last frame
        if (skip > 0 || dt > .5) { skip--; return; }
        clock += dt; pace += (dt - pace) * .06;
        if (trial) {
          if (clock < trial.end) return;
          if (pace > trial.pace * .88) { level = trial.level; hold = clock + 30; }
          trial = null; slow = 0; return;
        }
        slow = dt > .03 ? slow + 1 : Math.max(0, slow - .5);
        if (slow > 30 && level < 4 && clock > hold) {
          trial = { level, pace, end: clock + 2 + pace * 40 }; level = Math.min(4, level + 2);
          up = trial.end + wait; wait = Math.min(60, wait * 2);
        } else if (level && pace < .019 && clock > up) { level--; up = clock + 3; }
      },
    };
  },

  // Songs and rooms are judged by how much the sound changes, not how loud it is. A finished song is loud
  // all the way through, and a room hums all the time, so loudness alone says little about the music.
  Ears() {
    const EDGES = [40, 90, 180, 360, 720, 1400, 2800, 5600, 11000], WEIGHT = [1, 1, .8, .6, .5, .4, .3, .2];
    let range, recent, usual, spread, heard, age;
    function forget() { range = {}; recent = null; usual = 4; spread = 1; heard = 0; age = 0; }
    forget();
    // now: milliseconds. loud: how loud a band is, in decibels. ready: whether the last beat is long enough ago for another one
    function hear(now, loud, ready) {
      const dt = Math.min(.1, Math.max(.001, (now - heard) / 1000)), ease = (secs) => 1 - Math.exp(-dt / secs);
      heard = now;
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
      out.beat = (back || rise > Math.max(5, usual + spread)) && ready;
      usual += (rise - usual) * ease(settle); spread += (Math.abs(rise - usual) - spread) * ease(settle);
      return out;
    }
    return { forget, hear };
  },
};
