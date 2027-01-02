// The flash meter itself: a meter that misses flashes would call a dangerous picture safe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FlashMeter } from './flash-meter.mjs';

const W = 48, H = 36;
// Two seconds of a colour that goes on and off so many times a second, in the first columns of the picture
function flash(times, colour, columns = W, off = [0, 0, 0]) {
  const meter = FlashMeter(W, H), cells = new Float32Array(W * H * 3);
  for (let n = 0; n < 120; n++) {
    const on = (n / 60 * times) % 1 < .5;
    for (let i = 0; i < W * H; i++) cells.set(i % W < columns && on ? colour : off, i * 3);
    meter.add(cells, n * 1000 / 60);
  }
  return meter.result();
}

test('fast flashes fail, slow ones and steady light pass', () => {
  assert.equal(flash(5, [1, 1, 1]).passes, false);
  assert.equal(flash(5, [1, 1, 1]).general, 1);
  assert.equal(flash(2, [1, 1, 1]).passes, true);
  assert.equal(flash(0, [1, 1, 1]).passes, true);
});
test('a small part may flash, a quarter of a part may not', () => {
  assert.equal(flash(5, [1, 1, 1], 3).passes, true);
  assert.equal(flash(5, [1, 1, 1], 4).passes, false);
});
test('small changes, and changes between two bright pictures, are not flashes', () => {
  assert.equal(flash(5, [.09, .09, .09]).passes, true);
  assert.equal(flash(5, [1, 1, 1], W, [.85, .85, .85]).passes, true);
});
test('dark red flashes count, although they are too dim for a general flash. Blue ones and pink ones don’t', () => {
  const red = flash(5, [.3, 0, 0]);
  assert.deepEqual([red.general, red.red, red.passes], [0, 1, false]);
  assert.equal(flash(5, [0, 0, .3]).passes, true);
  assert.equal(flash(5, [.25, .05, .1]).passes, true);
});
