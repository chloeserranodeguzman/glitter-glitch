// Opens Glitter Glitch in Chrome at laptop and phone size and does what a visitor does. Any error or missing file fails.
// YouTube and Google Fonts are stand-ins, so the tests need no internet.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { serve } from './server.mjs';

const SIZES = {
  laptop: { viewport: { width: 1280, height: 800 } },
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
};
const AXE = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
// Tests wait for the thing itself and never a fixed time, because a busy Mac is slow. These two help:
// `frames` lets the page draw itself a few times, to see that nothing changed. `until` asks again until something is true.
const frames = (page, n = 2) => page.evaluate((left) => new Promise((done) => { const next = () => (left-- ? requestAnimationFrame(next) : done()); next(); }), n);
async function until(ask, what) {
  for (const end = Date.now() + 60_000; !await ask();) {
    if (Date.now() > end) throw new Error(`Still waiting after a minute: ${what}`);
    await new Promise((next) => { setTimeout(next, 50); });
  }
}

// A broken page must not hold up every other check on this Mac. A test that fails never closes its window, so after
// three of those the rest fails at once. And whatever happens, it all ends after five minutes.
const left = new Set();
async function fresh(options) { // a new, empty browser window
  if (left.size > 2) throw new Error('Three tests before this one failed, so this one was not tried.');
  const context = await browser.newContext(options);
  left.add(context); context.on('close', () => left.delete(context));
  return context;
}
setTimeout(() => { console.error('Failed: the browser tests took more than five minutes, so they were stopped.'); process.exit(1); }, 5 * 60_000).unref();

let site, browser;
before(async () => { site = await serve(); browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] }); });
after(async () => { await browser?.close(); site?.close(); });

async function context(size, { clips = true, ...options } = {}) { // clips: false gives an error page instead of a clip
  const it = await fresh({ ...SIZES[size], ...options });
  await it.route('https://fonts.googleapis.com/**', (route) => route.fulfill({ contentType: 'text/css', body: '' }));
  // YouTube's player says how it is doing once the page around it asks
  const player = clips ? `<!DOCTYPE html><title>Clip</title><script>addEventListener('message', (e) => { if (/listening/.test(e.data)) parent.postMessage(JSON.stringify({ event: 'infoDelivery', info: { playerState: 1 } }), '*'); });</script>` : '<!DOCTYPE html><title>Clip</title>An error page';
  await it.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: player }));
  return it;
}
async function open(size, { broken, first, flag = '', start = true, ...options } = {}) { // broken: it can't make videos. first: what to change before the page opens. flag: what comes after the address. start: false leaves the warning about flashing lights
  const it = await context(size, options), page = await it.newPage(), wrong = [];
  page.setDefaultTimeout(60_000);
  page.on('console', (m) => { if (m.type() === 'error') wrong.push(m.text()); });
  page.on('pageerror', (e) => wrong.push(`${e}`));
  page.on('response', (r) => { if (r.status() >= 400) wrong.push(`${r.status()} ${r.url()}`); });
  if (broken) await page.addInitScript(() => { delete window.VideoEncoder; });
  if (first) await first(page);
  await page.goto(site.address + flag);
  await page.waitForFunction(() => document.querySelector('#stage').width > 300); // app.js has started
  if (start) await page.locator('#start').click();
  return { page, context: it, wrong };
}
const press = async (page, what) => { // the controls step aside when nobody moves, so move first
  await page.mouse.move(300 + Math.random() * 50, 300); await page.locator(what).click();
};
const source = (page) => page.evaluate(() => Sound.source);
const pressed = (page, what) => page.locator(what).getAttribute('aria-pressed');
const picture = async (page) => (await page.screenshot({ clip: { x: 60, y: 200, width: 260, height: 260 } })).toString('base64');

function song(seconds = 1) { // a WAV file with a tone
  const n = 8000 * seconds, wav = Buffer.alloc(44 + n * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) wav.writeInt16LE(Math.sin(i / 4) * 9000, 44 + i * 2);
  return { name: 'song.wav', mimeType: 'audio/wav', buffer: wav };
}

for (const size of Object.keys(SIZES)) describe(size, () => {
  test('the beat plays, the picture moves and the visuals hear it', async () => {
    const { page, context, wrong } = await open(size);
    await press(page, '#beat');
    await page.waitForFunction(() => Sound.source === 'beat' && Sound.read(performance.now()).bass > .1);
    assert.equal(await page.locator('#beat').textContent(), 'Stop the beat');
    const before = await picture(page); await until(async () => await picture(page) !== before, 'the picture to move');
    await press(page, '#beat');
    assert.equal(await source(page), 'none');
    assert.deepEqual(wrong, []);
    await context.close();
  });

  test('a song of your own plays, and a file that isn’t one gets a clear message', async () => {
    const { page, context } = await open(size);
    await page.locator('#song').setInputFiles(song());
    await page.waitForFunction(() => Sound.source === 'song');
    await page.waitForFunction(() => Sound.source === 'none'); // it ended
    await page.locator('#song').setInputFiles({ name: 'song.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not a song') });
    await page.locator('#note', { hasText: 'That file wouldn’t play' }).waitFor();
    assert.equal(await source(page), 'none');
    await context.close();
  });

  test('the switches, the tag, the spray and the clips', async () => {
    const { page, context, wrong } = await open(size);
    for (const k of ['#glitch', '#glitter']) {
      assert.equal(await pressed(page, k), 'true');
      await press(page, k); assert.equal(await pressed(page, k), 'false');
      await press(page, k); assert.equal(await pressed(page, k), 'true');
    }
    assert.equal(await page.locator('#clip iframe').count(), 0, 'the clips start off');
    await press(page, '#video');
    const clip = () => page.locator('#clip iframe').getAttribute('src'), first = await clip();
    await press(page, '#next');
    assert.notEqual(await clip(), first);
    assert.match(await page.locator('#credit a').textContent(), /Adult Swim/);
    await press(page, '#video');
    assert.equal(await page.locator('#clip iframe').count(), 0);
    assert.ok(!await page.locator('#credit').isVisible());
    await page.locator('#tag').fill('HELLO');
    await page.mouse.move(80, 300); await page.mouse.down(); await page.mouse.move(280, 420, { steps: 8 }); await page.mouse.up();
    assert.ok(await page.evaluate(() => document.body.classList.contains('sprayed')));
    assert.deepEqual(wrong, []);
    await context.close();
  });

  test('nothing moves with less motion, until something is pressed', async () => {
    const { page, context, wrong } = await open(size, { reducedMotion: 'reduce' });
    await page.waitForFunction(() => document.fonts.check('100px Tag')); await frames(page, 10); // the tag is drawn in its own letters
    assert.equal(await page.locator('#clip iframe').count(), 0, 'no clip');
    const still = await picture(page); await frames(page, 20);
    assert.equal(await picture(page), still);
    await page.locator('#tag').fill('OTHER');
    await until(async () => await picture(page) !== still, 'the new tag');
    await frames(page, 10);
    const other = await picture(page);
    await press(page, '#beat');
    await until(async () => await picture(page) !== other, 'the picture to move with the beat');
    assert.deepEqual(wrong, []);
    await context.close();
  });

  test('with less motion the wall comes to rest again after the sound, and a switch starts nothing', async () => {
    const { page, context, wrong } = await open(size, { reducedMotion: 'reduce' });
    await page.waitForFunction(() => document.fonts.check('100px Tag')); await frames(page, 10);
    const resting = async () => { const was = await picture(page); await frames(page, 20); return await picture(page) === was; };
    const before = await picture(page);
    await press(page, '#glitter');
    await until(async () => await picture(page) !== before, 'the wall without glitter');
    await frames(page, 5);
    assert.ok(await resting(), 'the switch only drew one new picture');
    await press(page, '#beat');
    await page.waitForFunction(() => Sound.source === 'beat');
    await until(async () => !await resting(), 'the picture to move with the beat');
    await press(page, '#beat');
    await until(resting, 'the wall to be still again');
    assert.deepEqual(wrong, []);
    await context.close();
  });

  test('the warning about flashing lights comes first, and nothing moves or loads before Start', async () => {
    const { page, context, wrong } = await open(size, { start: false });
    await page.waitForFunction(() => document.fonts.check('100px Tag')); await frames(page, 10);
    assert.ok(await page.locator('#warning').isVisible());
    assert.equal(await page.evaluate(() => document.activeElement.id), 'start');
    await page.setViewportSize({ width: 320, height: 220 }); // also in a very small window
    await page.locator('#start').scrollIntoViewIfNeeded();
    const box = await page.locator('#start').boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= 220 && box.x >= 0 && box.x + box.width <= 320, JSON.stringify(box));
    await page.setViewportSize(SIZES[size].viewport); await frames(page, 10);
    await page.mouse.move(200, 300); await page.keyboard.press('Escape'); await page.keyboard.press('Tab');
    const still = await picture(page); await frames(page, 20);
    assert.equal(await picture(page), still, 'the wall is still');
    assert.equal(await page.evaluate(() => document.querySelector('main').contains(document.activeElement)), false, 'the buttons behind it can’t be reached');
    assert.equal(await page.locator('#clip iframe').count(), 0);
    await page.locator('#start').press('Enter');
    assert.equal(await page.locator('#warning').isVisible(), false);
    await until(async () => await picture(page) !== still, 'the wall to move');
    assert.equal(await page.locator('#clip iframe').count(), 0, 'the clips stay off');
    assert.deepEqual(wrong, []);
    await context.close();
  });

  test('axe finds no accessibility problems', async () => {
    const { page, context } = await open(size, { reducedMotion: 'reduce', start: false });
    await page.evaluate(AXE);
    const problems = () => page.evaluate(async () => (await window.axe.run()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target)}`));
    assert.deepEqual(await problems(), [], 'the warning');
    await page.locator('#start').click();
    assert.deepEqual(await problems(), [], 'the page behind it');
    await context.close();
  });
});

// On a slow device the sound takes a moment to start. This makes it take one here too, and counts the beat's timers.
const slowSound = (page) => page.addInitScript(() => {
  const start = AudioContext.prototype.resume, set = window.setInterval, clear = window.clearInterval;
  window.started = 0; window.timers = new Set();
  AudioContext.prototype.resume = async function resume() { await new Promise((done) => { setTimeout(done, 300); }); await start.call(this); window.started++; };
  window.setInterval = (f, ms, ...more) => { const id = set(f, ms, ...more); if (ms < 1000) window.timers.add(id); return id; };
  window.clearInterval = (id) => { window.timers.delete(id); clear(id); };
});

test('two quick presses on Play start one beat, and Stop ends it', async () => {
  const { page, context, wrong } = await open('laptop', { first: slowSound, reducedMotion: 'reduce' });
  await page.locator('#beat').dblclick();
  await page.waitForFunction(() => started === 2 && Sound.source === 'beat');
  assert.equal(await page.evaluate(() => timers.size), 1);
  await press(page, '#beat');
  assert.deepEqual(await page.evaluate(() => [Sound.source, timers.size]), ['none', 0]);
  assert.deepEqual(wrong, []);
  await context.close();
});

test('a song chosen while the beat starts plays alone', async () => {
  const { page, context, wrong } = await open('laptop', { first: slowSound, reducedMotion: 'reduce' });
  await page.locator('#beat').click();
  await page.locator('#song').setInputFiles(song(30));
  await page.waitForFunction(() => started === 2 && Sound.source === 'song'); await frames(page, 10);
  assert.deepEqual(await page.evaluate(() => [Sound.source, timers.size]), ['song', 0]);
  assert.deepEqual(wrong, []);
  await context.close();
});

test('nothing starts to play once the window is hidden', async () => {
  const { page, context, wrong } = await open('laptop', { first: slowSound, reducedMotion: 'reduce' });
  for (const [n, start] of [() => page.locator('#beat').click(), () => page.locator('#song').setInputFiles(song(30))].entries()) {
    await start();
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; });
    await page.waitForFunction((so) => started === so, n + 1); await frames(page, 10);
    assert.deepEqual(await page.evaluate(() => [Sound.source, timers.size]), ['none', 0]);
    assert.equal(await page.locator('#note').textContent(), '', 'it is not a mistake, so it says nothing');
  }
  assert.deepEqual(wrong, []);
  await context.close();
});

test('two fingers spray two lines, and one goes on when the other lifts', async () => {
  // The visitor's own dots are the only ones with a strength of .9. Each dot is eight numbers: where across is the first
  const first = (page) => page.addInitScript(() => {
    const send = WebGL2RenderingContext.prototype.bufferData;
    window.sprayed = [];
    WebGL2RenderingContext.prototype.bufferData = function bufferData(to, data, ...more) {
      if (data instanceof Float32Array && data.length % 8 === 0) for (let i = 0; i < data.length; i += 8) if (Math.abs(data[i + 7] - .9) < 1e-6) window.sprayed.push(data[i]);
      return send.call(this, to, data, ...more);
    };
  });
  const { page, context, wrong } = await open('phone', { first, reducedMotion: 'reduce' });
  const cdp = await context.newCDPSession(page), touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const left = (y) => ({ id: 1, x: 60, y }), right = (y) => ({ id: 2, x: 330, y });
  await touch('touchStart', left(300)); await touch('touchStart', left(300), right(300));
  for (let y = 310; y <= 360; y += 10) await touch('touchMove', left(y), right(y));
  await frames(page, 4);
  const dots = await page.evaluate(() => [sprayed.filter((x) => x < .35).length, sprayed.filter((x) => x > .4 && x < .6).length, sprayed.filter((x) => x > .65).length]);
  assert.ok(dots[0] && dots[2] && !dots[1], `left, middle and right: ${dots}`);
  await touch('touchEnd', left(360)); await frames(page, 4); // the right one lifts
  await page.evaluate(() => { sprayed.length = 0; });
  await touch('touchMove', left(380)); await frames(page, 4);
  assert.ok(await page.evaluate(() => sprayed.length > 0 && sprayed.every((x) => x < .35)));
  assert.deepEqual(wrong, []);
  await context.close();
});

for (const size of Object.keys(SIZES)) test(`${size}: Play stays until the first press, then the controls step aside`, async () => {
  const { page, context, wrong } = await open(size);
  const seen = (what) => page.locator(what).evaluate((e) => { let all = 1; for (; e; e = e.parentElement) all *= getComputedStyle(e).opacity; return all; });
  await page.waitForFunction(() => document.body.classList.contains('idle'));
  await until(async () => await seen('#glitch') === 0, 'the other controls to step aside');
  assert.equal(await seen('#beat'), 1);
  const box = await page.locator('#beat').boundingBox(), at = [box.x + box.width / 2, box.y + box.height / 2];
  if (size === 'phone') await page.touchscreen.tap(...at); else await page.mouse.click(...at);
  await page.waitForFunction(() => Sound.source === 'beat'); // the first press counts
  await page.mouse.move(300, 300);
  await until(async () => await seen('#beat') === 0, 'Play to step aside too');
  assert.deepEqual(wrong, []);
  await context.close();
});

for (const size of Object.keys(SIZES)) test(`${size}: while the controls are away, the page says how to get them back`, async () => {
  const { page, context, wrong } = await open(size);
  const seen = (what) => page.locator(what).evaluate((e) => +getComputedStyle(e).opacity);
  const move = () => (size === 'phone' ? page.touchscreen.tap(200, 300) : page.mouse.move(200 + Math.random() * 50, 300));
  await until(async () => await seen('#back') === 1, 'the way back before the first press');
  const back = await page.locator('#back').boundingBox(), play = await page.locator('#beat').boundingBox();
  assert.ok(back.y >= 0 && back.x >= 0 && back.x + back.width <= SIZES[size].viewport.width && back.y + back.height < play.y, 'it is on the screen and not over Play');
  await move();
  await until(async () => await seen('#back') === 0, 'the way back to leave when the controls are there');
  await page.evaluate(() => document.querySelector('#beat').click());
  await until(async () => await seen('#panel') === 0 && await seen('#back') === 1, 'the way back after the first press');
  await move();
  await until(async () => await seen('#panel') === 1 && await seen('#back') === 0, 'the controls to be back');
  await page.keyboard.press('Tab'); // the keyboard keeps the controls, so there is nothing to bring back
  await page.waitForFunction(() => document.body.classList.contains('idle'));
  await frames(page, 5);
  assert.equal(await seen('#back'), 0);
  assert.deepEqual(wrong, []);
  await context.close();
});

test('recording is hidden: only ?record shows the button, and without it none of its files load', async () => {
  const files = (page) => page.evaluate(() => performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname).filter((name) => /record|film|tap|mediabunny/.test(name)));
  const off = await open('laptop'), on = await open('laptop', { flag: '?record' });
  assert.equal(await off.page.getByText('Record', { exact: true }).count(), 0);
  assert.deepEqual(await files(off.page), []);
  assert.equal(await on.page.locator('#record').isVisible(), true);
  assert.deepEqual([...off.wrong, ...on.wrong], []);
  await on.page.evaluate(AXE);
  assert.deepEqual(await on.page.evaluate(async () => (await window.axe.run()).violations.map((v) => v.id)), []);
  await off.context.close(); await on.context.close();
});

// Opens a saved video the way a video editor would: its size, its length, and how loud the sound is over time
async function watch(file) {
  const it = await browser.newContext(), page = await it.newPage();
  const seen = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), video = document.createElement('video');
    await new Promise((done, fail) => { Object.assign(video, { onloadeddata: done, onerror: () => fail(video.error), src: URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' })) }); });
    const sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes.buffer), wave = sound.getChannelData(0);
    video.currentTime = .5; await new Promise((done) => { video.onseeked = done; });
    const pen = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d'); pen.drawImage(video, 0, 0, 32, 32);
    return { width: video.videoWidth, height: video.videoHeight, seconds: video.duration, sound: sound.duration, loud: wave.reduce((most, v) => Math.max(most, Math.abs(v)), 0),
      colours: new Set(new Uint32Array(pen.getImageData(0, 0, 32, 32).data.buffer)).size };
  }, readFileSync(file).toString('base64'));
  await it.close();
  return seen;
}

for (const [shape, width, height] of [['wide', 1920, 1080], ['tall', 1080, 1920]]) test(`recording: a ${shape} video with picture and sound`, async () => {
  const { page, context, wrong } = await open('laptop', { flag: '?record', acceptDownloads: true });
  const has = (what) => page.evaluate((w) => performance.getEntriesByType('resource').some((r) => r.name.includes(w)), what);
  assert.equal(await has('mediabunny'), false, 'the page stays light until someone records');
  await press(page, '#video');
  await press(page, '#beat'); await page.waitForFunction(() => Sound.source === 'beat');
  await press(page, '#record'); await press(page, `#${shape}`);
  await page.waitForFunction(() => /0:02/.test(document.querySelector('#record').textContent));
  assert.equal(await page.locator('#clip iframe').count(), 0, 'no clip while it records');
  assert.match(await page.locator('#note').textContent(), /clips/);
  const [file] = await Promise.all([page.waitForEvent('download'), press(page, '#record')]);
  assert.match(file.suggestedFilename(), /^glitter-glitch-\d{4}-\d\d-\d\d.*\.mp4$/);
  const seen = await watch(await file.path());
  assert.deepEqual([seen.width, seen.height], [width, height]);
  assert.ok(seen.seconds >= 2, `${seen.seconds} seconds`);
  assert.ok(Math.abs(seen.seconds - seen.sound) < .2, `picture ${seen.seconds}, sound ${seen.sound}`);
  assert.ok(seen.loud > .05, 'the beat is in it');
  assert.ok(seen.colours > 50, 'the picture is in it');
  await page.waitForFunction(() => document.querySelector('#record').textContent === 'Record');
  assert.equal(await page.locator('#clip iframe').count(), 1, 'the clip is back');
  assert.equal(await source(page), 'beat', 'the beat goes on');
  assert.deepEqual(wrong, []);
  await context.close();
});

test('recording: a song that starts halfway is in its place, and without a sound the video is silent', async () => {
  const { page, context } = await open('laptop', { flag: '?record', acceptDownloads: true, reducedMotion: 'reduce' });
  await press(page, '#record'); await press(page, '#wide');
  await page.waitForFunction(() => /0:01/.test(document.querySelector('#record').textContent));
  let [file] = await Promise.all([page.waitForEvent('download'), press(page, '#record')]);
  assert.equal((await watch(await file.path())).loud, 0);
  await press(page, '#record'); await press(page, '#wide');
  await page.waitForFunction(() => /0:01/.test(document.querySelector('#record').textContent));
  await page.locator('#song').setInputFiles(song()); await page.waitForFunction(() => Sound.source === 'song'); await page.waitForFunction(() => Sound.source === 'none');
  [file] = await Promise.all([page.waitForEvent('download'), press(page, '#record')]);
  const seen = await watch(await file.path());
  assert.ok(seen.loud > .05 && Math.abs(seen.seconds - seen.sound) < .2, JSON.stringify(seen));
  await context.close();
});

test('recording: Stop stays in reach when the window gets very small', async () => {
  const { page, context, wrong } = await open('laptop', { flag: '?record', acceptDownloads: true, reducedMotion: 'reduce' });
  await press(page, '#record'); await press(page, '#wide');
  await page.waitForFunction(() => /^Stop 0:0[1-9]/.test(document.querySelector('#record').textContent));
  await page.setViewportSize({ width: 360, height: 220 });
  const box = await page.locator('#record').boundingBox();
  assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 360 && box.y + box.height <= 220, JSON.stringify(box));
  await Promise.all([page.waitForEvent('download'), press(page, '#record')]);
  await page.waitForFunction(() => document.querySelector('#record').textContent === 'Record');
  assert.equal(await page.locator('#record').isVisible(), false, 'afterwards only the main buttons stay');
  assert.deepEqual(wrong, []);
  await context.close();
});

test('recording: a browser that can’t do it says so', async () => {
  const { page, context, wrong } = await open('laptop', { flag: '?record', broken: true });
  await press(page, '#record'); await press(page, '#wide');
  await page.locator('#note', { hasText: 'can’t record' }).waitFor();
  assert.equal(await page.locator('#record').textContent(), 'Record');
  assert.deepEqual(wrong, []);
  await context.close();
});

test('the camcorder border goes around the picture at every size', async () => {
  const { page, context } = await open('laptop', { reducedMotion: 'reduce' });
  const wrong = [];
  // Wide to narrow and back. 810, 630 and 378 wide are the frame on the website, which gets low when its window is narrow
  for (const [width, height] of [[1280, 800], [810, 456], [630, 354], [378, 473], [390, 844], [844, 390], [320, 568], [1280, 800]]) {
    await page.setViewportSize({ width, height });
    const [border, rec, clock, credit] = await page.evaluate(() => ['#rec', '#rec b', '#clock', '#credit'].map((what) => document.querySelector(what).getBoundingClientRect().toJSON()));
    const at = `${width} by ${height}:`;
    if (!border.width) { wrong.push(`${at} no border`); continue; }
    const gaps = [border.left, border.top, width - border.right, height - border.bottom].map(Math.round);
    if (Math.max(...gaps) > 64) wrong.push(`${at} too far from an edge, ${gaps}`);
    if (rec.right > clock.left) wrong.push(`${at} REC touches the clock`);
    if (credit.width && credit.bottom > border.top) wrong.push(`${at} the clip's name covers the border`);
  }
  assert.deepEqual(wrong, []);
  await context.close();
});

test('inside another page: it follows the levels, says what plays, and stops when asked', async (t) => {
  const it = await context('laptop'), page = await it.newPage();
  page.setDefaultTimeout(60_000);
  // A page of its own, on another port and so another origin, as on the website
  const outer = createServer((_, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(`<!DOCTYPE html><iframe src="${site.address}?record" allow="autoplay; fullscreen; encrypted-media" width="900" height="600"></iframe>`));
  t.after(() => { outer.closeAllConnections(); outer.close(); }); // also when this test fails: an open server keeps the tests from ending
  await new Promise((done) => outer.listen(0, '127.0.0.1', done));
  await page.addInitScript(() => { window.heard = []; addEventListener('message', (e) => heard.push(e.data)); });
  await page.goto(`http://127.0.0.1:${outer.address().port}/`);
  const inside = page.frames().find((f) => f.url().startsWith(site.address));
  await inside.waitForFunction(() => document.querySelector('#stage')?.width > 300);
  const send = (data) => page.evaluate((d) => document.querySelector('iframe').contentWindow.postMessage({ app: 'glitter-glitch', ...d }, '*'), data);
  assert.equal(await inside.locator('#record').count(), 0, 'the sound is outside, so there is nothing to record here');
  await send({ bass: .9, mid: .5, high: .4 }); await frames(inside, 5);
  assert.equal(await inside.evaluate(() => Sound.read(performance.now()).on), false, 'the wall waits for Start, also with music from outside');
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BODY', 'the warning doesn’t pull the visitor into the frame');
  await inside.locator('#start').click();
  await send({ bass: .9, mid: .5, high: .4 });
  await inside.waitForFunction(() => { const s = Sound.read(performance.now()); return s.on && s.bass > .3; });
  assert.equal(await inside.evaluate(() => document.body.classList.contains('waiting')), false, 'music from outside counts too, so Play does not stay in the way');
  await page.mouse.move(400, 300);
  await inside.locator('#beat').click();
  await page.waitForFunction(() => heard.some((d) => d.app === 'glitter-glitch' && d.source === 'beat'));
  await send({ stop: true });
  await page.waitForFunction(() => heard.at(-1).source === 'none');
  assert.equal(await inside.evaluate(() => Sound.source), 'none');
  await it.close();
});

test('a clip that can’t load never shows, and the page says so', async () => {
  const { page, context } = await open('laptop', { clips: false });
  await press(page, '#video');
  await page.locator('#note', { hasText: 'The clip couldn’t load' }).waitFor();
  assert.equal(await page.locator('#clip iframe').count(), 0);
  assert.equal(await page.locator('#video').getAttribute('aria-pressed'), 'false');
  await context.close();
});

test('without one of its files, or without JavaScript, the page says what is wrong', async () => {
  for (const [lost, options, words] of [['**/audio.js', {}, /Part of this page didn’t load/], ['**/style.css', {}, /Part of this page didn’t load/], [null, { javaScriptEnabled: false }, /JavaScript, and it is off/]]) {
    const it = await context('phone', options), page = await it.newPage();
    if (lost) await it.route(lost, (route) => route.abort());
    await page.goto(site.address);
    const said = page.getByText(words);
    await said.waitFor();
    assert.ok(!await page.locator('#panel').isVisible(), `${lost}: no buttons that do nothing`);
    assert.ok(!await page.locator('#warning').isVisible(), `${lost}: no warning over it`);
    await it.close();
  }
});

test('your song is named, and one that is paused from outside can go on', async () => {
  const { page, context, wrong } = await open('laptop');
  await page.evaluate(() => { window.players = []; const Real = Audio; window.Audio = function (...a) { const p = new Real(...a); p.loop = true; window.players.push(p); return p; }; });
  await page.locator('#song').setInputFiles(song());
  await page.locator('#note', { hasText: /^Playing \S+/ }).waitFor();
  assert.equal(await page.locator('#beat').textContent(), 'Stop the song');
  await page.evaluate(() => window.players[0].pause());
  await page.locator('#beat', { hasText: 'Play the song' }).waitFor();
  await press(page, '#beat');
  await page.locator('#beat', { hasText: 'Stop the song' }).waitFor();
  assert.equal(await page.evaluate(() => window.players[0].paused), false);
  await press(page, '#beat');
  assert.equal(await source(page), 'none');
  assert.deepEqual(wrong, []);
  await context.close();
});

test('the tag is still on the wall when the page starts again after losing its graphics', async () => {
  const { page, context } = await open('laptop');
  await page.locator('#tag').fill('HELLO');
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => { document.querySelector('#stage').dispatchEvent(new Event('webglcontextlost')); })]);
  await page.waitForFunction(() => document.querySelector('#stage').width > 300);
  assert.equal(await page.locator('#tag').inputValue(), 'HELLO');
  await context.close();
});
