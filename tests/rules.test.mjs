// Tests what Glitter Glitch works out, without a browser: messages, line breaks, keeping pace and finding the beat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// The page's scripts are plain ones that share their names, so they are read here the way the page reads them
const load = (file, name) => {
  const url = new URL(`../${file}`, import.meta.url);
  return new vm.Script(`${readFileSync(url, 'utf8')}\n;${name}`, { filename: url.href }).runInThisContext();
};
const Rules = load('rules.js', 'Rules'), Sound = load('audio.js', 'Sound');

test('only messages for Glitter Glitch count, and only with levels from 0 to 1', () => {
  for (const other of [null, undefined, 'hello', 7, {}, { app: 'something-else', bass: 1, mid: 1, high: 1 }]) assert.equal(Rules.message(other), null);
  assert.deepEqual(Rules.message({ app: 'glitter-glitch', bass: 0, mid: .5, high: 1, more: 'x' }), { stop: false, levels: { bass: 0, mid: .5, high: 1 } });
  assert.deepEqual(Rules.message({ app: 'glitter-glitch', stop: true }), { stop: true, levels: null });
  for (const bass of [-1, 1.1, NaN, 'loud', undefined]) assert.equal(Rules.message({ app: 'glitter-glitch', bass, mid: .5, high: .5 }).levels, null);
});

test('levels from another page fill the range, jump on a beat, and go quiet when they stop coming', () => {
  let now = 1000, beats = 0;
  for (let i = 0; i < 300; i++, now += 33) { // ten seconds, with a loud moment twice a second
    Sound.levels({ bass: i % 15 === 0 ? .3 : .05, mid: .1, high: .05 }, now);
    if (Sound.read(now).beat) beats++;
  }
  assert.ok(beats >= 18 && beats <= 21, `${beats} beats in ten seconds`);
  for (let i = 0; i < 90; i++, now += 33) Sound.read(now + 400);
  const { on, bass, kick } = Sound.read(now + 400);
  assert.equal(on, false);
  assert.ok(bass < .01 && kick < .01);
});

test('a tag breaks where its letters can be biggest, on at most three lines', () => {
  const wide = (row) => row.length * 60;
  assert.deepEqual(Rules.lines(['CHLOE', 'DE', 'GUCCI'], wide).lines, ['CHLOE', 'DE GUCCI']);
  assert.deepEqual(Rules.lines(['HI'], wide), { lines: ['HI'], size: 520 });
  assert.deepEqual(Rules.lines([], wide).lines, []);
  const words = 'A B C D E F G H I'.split(' '), { lines } = Rules.lines(words, wide);
  assert.ok(lines.length <= 3);
  assert.equal(lines.join(' '), words.join(' '), 'no word is lost');
  assert.ok(Rules.lines(['GLITTER', 'GLITCH', 'FOREVER'], wide).lines.length === 3);
});

test('a slow device gets fewer pixels, and gets them back when it catches up', () => {
  const pace = Rules.Pace(), run = (seconds, frame) => { for (let t = 0; t < seconds; t += frame(pace.level)) pace.tick(frame(pace.level)); };
  run(20, () => .016);
  assert.equal(pace.level, 0, 'a fast device keeps everything');
  run(20, (level) => .05 / (1 + level)); // each step really helps
  assert.ok(pace.level > 0);
  run(200, () => .016);
  assert.equal(pace.level, 0);
});

test('fewer pixels are taken back when they don’t help, and one long stop doesn’t count', () => {
  const pace = Rules.Pace();
  for (let i = 0; i < 40; i++) pace.tick(2); // the window was hidden
  assert.equal(pace.level, 0);
  pace.pardon(); // writing a new tag is slow, and not the device's fault
  for (let i = 0; i < 4; i++) pace.tick(.4);
  assert.equal(pace.level, 0);
  let most = 0;
  for (let i = 0; i < 200; i++) { pace.tick(.05); most = Math.max(most, pace.level); }
  assert.ok(most > 0, 'it tries');
  assert.equal(pace.level, 0, 'and gives up, because the browser is holding frames back');
});

test('the time on the Record button, and one picture for each thirtieth of a second', () => {
  assert.deepEqual([0, 9.9, 61, 600].map(Rules.time), ['0:00', '0:09', '1:01', '10:00']);
  const shown = []; let last = -1;
  for (let i = 0; i < 120; i++) { const slot = Rules.slot(i / 120, last); if (slot !== null) shown.push(last = slot); } // a fast screen
  assert.deepEqual(shown, Array.from({ length: 30 }, (_, i) => i));
  assert.equal(Rules.slot(.2, 0), 6, 'a slow device skips pictures, and the time stays right');
});

test('it finds the beat in a song, near the right moment, and none in a steady hum', () => {
  const listen = (loud, seconds) => { // loud: the loudness of every band at a moment, in decibels
    const ears = Rules.Ears(), beats = []; let last = -1e9;
    for (let now = 1000; now < 1000 + seconds * 1000; now += 16) {
      const out = ears.hear(now, () => loud((now - 1000) / 1000), now - last > 230);
      for (const k of ['bass', 'mid', 'high']) assert.ok(out[k] >= 0 && out[k] <= 1);
      if (out.beat) { beats.push((now - 1000) / 1000); last = now; }
    }
    return beats;
  };
  const song = listen((t) => -40 + 25 * Math.exp(-(t % .5) * 12), 10).filter((t) => t > 1); // 120 beats a minute
  assert.ok(song.length >= 17 && song.length <= 19, `${song.length} beats in nine seconds`);
  assert.ok(song.every((t) => t % .5 < .05 || t % .5 > .49), 'on the beat');
  assert.ok(listen(() => -30, 10).length <= 1, 'a hum only starts');
  assert.equal(listen(() => -95, 5).length, 0, 'silence has none');
  assert.equal(listen((t) => (t < 1 || t > 3 ? -30 : -95), 5).length, 2, 'sound that comes back is a beat');
});

test('the effects last as long at 30, 60 and 120 pictures a second', () => {
  const after = (fps, seconds, f) => { let v = f(0); for (let i = 0; i < fps * seconds; i++) v = f(v, 1 / fps); return v; };
  for (const fps of [30, 60, 120, 144]) {
    const kick = after(fps, .35, (v, dt) => (dt ? v * Rules.keep(.9, dt) : 1)), eased = after(fps, .35, (v, dt) => (dt ? v + (1 - v) * Rules.move(.06, dt) : 0));
    assert.ok(Math.abs(kick / .9 ** 21 - 1) < .1 && Math.abs(eased / (1 - .94 ** 21) - 1) < .1, `${fps}: ${kick} ${eased}`);
    const ticks = Rules.Ticks(); let n = 0; for (let i = 0; i < fps * 10; i++) n += ticks(1 / fps);
    assert.ok(Math.abs(n - 600) <= 1, `${fps}: ${n} steps in ten seconds`);
  }
  assert.equal(Rules.keep(.9, 1 / 60).toFixed(6), '0.900000');
  assert.equal(Rules.move(.6, 1 / 60).toFixed(6), '0.600000');
  assert.ok(Rules.Ticks()(3) <= 4, 'a long stop is not made up for all at once');
});
