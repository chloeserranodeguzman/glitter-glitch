// Looks for fast flashes in the picture itself: npm run flashes, after a change to what lights the wall.
// It takes some minutes, so it is not in the check. flash-meter.mjs says what counts as too much.
// The page runs on a clock of its own here, sixty pictures for each second, however long they take to draw. A slow computer
// used to skip pictures, and then it missed the flashes and passed. The video clips are not in it: they belong to YouTube.
import { chromium } from 'playwright-core';
import { serve } from './server.mjs';
import { FlashMeter } from './flash-meter.mjs';

const SECONDS = 25, GAP = 50; // GAP: the most milliseconds that may be missing in what was heard of the beat
const site = await serve(), browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });

// The page's clock, which goes by itself until take() and then only when next() is called
const clock = () => {
  const real = performance.now.bind(performance), frame = requestAnimationFrame.bind(window);
  let now = null, queue = [];
  performance.now = () => now ?? real();
  window.requestAnimationFrame = (f) => (now === null ? frame((t) => (now === null ? f(t) : queue.push(f))) : queue.push(f));
  window.Clock = {
    take() { now = real(); },
    next() { now += 1000 / 60; const due = queue; queue = []; due.forEach((f) => f(now)); return now; },
  };
};

// What the page hears of its own beat. Nothing is drawn before Start, so this keeps up on any computer
const hear = (seconds) => (async () => {
  const heard = []; let gap = 0, last = null;
  await Sound.beat();
  await new Promise((done) => { setTimeout(done, 1000); }); // starting the sound takes a moment
  const from = performance.now();
  await new Promise((done) => {
    const timer = setInterval(() => {
      const now = performance.now(), { bass, mid, high, kick, beat, on } = Sound.read(now);
      if (last !== null) gap = Math.max(gap, now - last);
      last = now; heard.push({ at: now - from, bass, mid, high, kick, beat, on });
      if (now - from > seconds * 1000) { clearInterval(timer); done(); }
    }, 8);
  });
  Sound.stop();
  return { heard, gap, loudest: Math.max(...heard.map((h) => h.bass)) };
})();

const look = async ({ heard, seconds }) => {
  const W = 48, H = 36, stage = document.querySelector('#stage'), meter = FlashMeter(W, H), cells = new Float32Array(W * H * 3);
  const pen = Object.assign(document.createElement('canvas'), { width: W * 8, height: H * 8 }).getContext('2d', { willReadFrequently: true });
  const light = Array.from({ length: 256 }, (_, v) => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
  const room = new MessageChannel(), pause = () => new Promise((done) => { room.port1.onmessage = done; room.port2.postMessage(0); }); // lets messages arrive
  let from = performance.now(), i = 0, sent = -1e9, now = from;
  if (heard) Sound.read = (at) => { // the beat as it was heard, at this clock's own time
    let beat = false;
    while (i < heard.length - 1 && heard[i + 1].at <= at - from) { i++; beat ||= heard[i].beat; }
    return { ...heard[i], beat };
  };
  for (let n = 0; n < seconds * 60; n++) {
    if (!heard && now - sent > 40) { // a page around this one whose music hits four times a second
      sent = now; const hit = now % 250 < 60;
      postMessage({ app: 'glitter-glitch', bass: hit ? 1 : .05, mid: hit ? .8 : .1, high: hit ? .8 : .1 }, '*');
    }
    await pause();
    now = Clock.next(); pen.drawImage(stage, 0, 0, W * 8, H * 8);
    const seen = pen.getImageData(0, 0, W * 8, H * 8).data;
    cells.fill(0);
    for (let y = 0; y < H * 8; y++) for (let x = 0; x < W * 8; x++) for (let c = 0; c < 3; c++) cells[((y >> 3) * W + (x >> 3)) * 3 + c] += light[seen[(y * W * 8 + x) * 4 + c]] / 64;
    meter.add(cells, now);
  }
  return meter.result();
};

let bad = false;
for (const name of ['the beat', 'hits, 4 a second']) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 } }), page = await context.newPage();
  await context.route(/youtube|googleapis/, (route) => route.abort());
  await page.addInitScript(`(${clock})(); window.FlashMeter = ${FlashMeter};`);
  await page.goto(site.address); await page.waitForFunction(() => document.querySelector('#stage').width > 300 && document.fonts.check('100px Tag'));
  let heard = null;
  if (name === 'the beat') {
    const sound = await page.evaluate(hear, SECONDS); heard = sound.heard;
    if (sound.gap > GAP || sound.loudest < .3) { console.log(`NO RESULT: ${name}. This computer was too busy to hear it well: ${Math.round(sound.gap)} ms missing, loudest ${sound.loudest.toFixed(2)}`); bad = true; await context.close(); continue; }
  }
  await page.evaluate(() => { Clock.take(); document.querySelector('#start')?.click(); });
  const seen = await page.evaluate(look, { heard, seconds: SECONDS });
  console.log(seen.passes ? 'Passed:' : 'FAILED:', name, JSON.stringify(seen)); bad ||= !seen.passes;
  await context.close();
}
await browser.close(); site.close(); process.exit(bad ? 1 : 0);
