// Buttons, pointer and the frame loop.
(() => {
  const $ = (s) => document.querySelector(s), stage = $('#stage'), beat = $('#beat'), mic = $('#mic');
  const say = (text) => { $('#note').textContent = text; clearTimeout(say.t); say.t = setTimeout(() => { $('#note').textContent = ''; }, 5000); };
  const show = Visuals(stage);
  if (!show) return say('This browser can’t draw WebGL, so there’s nothing to see here. Sorry!');

  const write = () => show.write($('#tag').value);
  write();
  document.fonts.load('100px Tag').then(() => { write(); still(); }, () => {});
  // At most one new tag per frame, however fast someone types
  let writing = false;
  $('#tag').addEventListener('input', () => {
    if (writing) return;
    writing = true;
    requestAnimationFrame(() => { writing = false; write(); still(); });
  });
  $('#panel').addEventListener('submit', (e) => { e.preventDefault(); $('#tag').blur(); });

  function refresh() {
    beat.setAttribute('aria-pressed', Sound.source === 'beat');
    beat.textContent = Sound.source === 'none' ? 'Play the beat' : Sound.source === 'beat' ? 'Stop the beat' : 'Stop';
    mic.setAttribute('aria-pressed', Sound.source === 'mic');
    if (parent !== window) parent.postMessage({ app: 'glitter-glitch', source: Sound.source }, '*');
    run();
  }
  let tries = 0;
  const attempt = async (f, sorry) => {
    const mine = ++tries;
    try { await f(); } catch (e) {
      if (mine !== tries) return; // something else was started since: leave it playing
      Sound.stop(); say(sorry.call ? sorry(e) : sorry);
    }
    refresh();
  };
  beat.addEventListener('click', () => attempt(async () => { if (Sound.source === 'none') await Sound.beat(); else Sound.stop(); }, 'The beat couldn’t start. Try once more.'));
  mic.addEventListener('click', () => attempt(async () => { if (Sound.source === 'mic') Sound.stop(); else await Sound.mic(); }, (e) => e.name === 'NotFoundError' ? 'No microphone found. Plug one in and try again.'
    : e.name === 'NotAllowedError' ? 'The microphone is blocked here. Allow it in your browser’s site settings, or open this page in Chrome or Safari.'
    : 'The microphone couldn’t start. Another app may be using it.'));
  $('#song').addEventListener('change', (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (file) attempt(() => Sound.song(file, () => { Sound.stop(); refresh(); }), 'That file wouldn’t play. Try an MP3, M4A or WAV.');
  });
  const mode = { glitch: true, glitter: true };
  Object.keys(mode).forEach((k) => $(`#${k}`).addEventListener('click', (e) => { mode[k] = !mode[k]; e.target.setAttribute('aria-pressed', mode[k]); run(); }));
  if (document.fullscreenEnabled) $('#full').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}));
  else $('#full').remove();

  // Drag to spray; moving the pointer also shifts the layers, which gives the depth
  let aim = [0, 0], down = false, px = 0, py = 0;
  const spot = (e) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height]; }; // while recording, the picture doesn't fill the window
  stage.addEventListener('pointerdown', (e) => { down = true; stage.setPointerCapture(e.pointerId); [px, py] = spot(e); show.down(px, py); document.body.classList.add('sprayed'); run(); });
  stage.addEventListener('pointermove', (e) => {
    const [x, y] = spot(e); aim = [x - .5, y - .5];
    if (down) { const n = Math.min(60, 1 + Math.hypot(x - px, y - py) / .006 | 0); for (let i = 1; i <= n; i++) show.move(px + (x - px) * i / n, py + (y - py) * i / n); }
    [px, py] = [x, y];
  });
  ['pointerup', 'pointercancel'].forEach((k) => stage.addEventListener(k, () => { down = false; show.up(); }));

  // A page that embeds this one can send its own music levels: { app, bass, mid, high }, each 0 to 1.
  // { app, stop: true } stops the sound playing in here.
  addEventListener('message', (e) => {
    const said = Rules.message(e.data);
    if (said?.stop && Sound.source !== 'none') { Sound.stop(); refresh(); }
    if (said?.levels) { Sound.levels(said.levels, performance.now()); run(); }
  });

  // The controls step aside after three seconds without a move, a tap or a key. style.css keeps them while the keyboard or the mouse is on them.
  let rest = 0;
  const wake = () => { document.body.classList.remove('idle'); clearTimeout(rest); rest = setTimeout(() => document.body.classList.add('idle'), 3000); };
  // A tap that brings the controls back must not press the one that was hidden under the finger.
  let blind = false;
  addEventListener('pointerdown', () => { blind = document.body.classList.contains('idle'); }, true);
  addEventListener('keydown', () => { blind = false; }, true);
  ['mousedown', 'click'].forEach((k) => addEventListener(k, (e) => { if (blind && e.target.closest('#panel,#credit')) { e.preventDefault(); e.stopPropagation(); } }, true));
  ['pointermove', 'pointerdown', 'keydown', 'focusin'].forEach((k) => addEventListener(k, wake, { passive: true }));
  wake();

  // The clock of the camcorder. It is only a picture, and not the time of a recording.
  const two = (n) => String(Math.floor(n)).padStart(2, '0');
  setInterval(() => { const s = performance.now() / 1000; $('#clock').textContent = `${two(s / 3600)}:${two(s / 60 % 60)}:${two(s % 60)}`; }, 1000);

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // then nothing moves until someone asks for it
  let going = false, last = 0, t = 0;
  function frame(now) {
    const real = Math.max(0, (now - last) / 1000), dt = Math.min(.05, real); last = now; t += dt;
    const sound = Sound.read(now);
    show.draw(t, dt, sound, mode, aim);
    if (recorder.on) { const t = recorder.take(); record.textContent = `Stop ${Rules.time(t)}`; if (t >= LONGEST) save(); }
    $('#clip').style.setProperty('--pump', (1.02 + .05 * sound.bass + .04 * sound.kick).toFixed(3));
    requestAnimationFrame(frame);
  }
  function run() { if (!going) { going = true; last = performance.now(); requestAnimationFrame(frame); } }
  // One picture for when nothing moves. Browsers drop it when the window is hidden or changes size, so then it is drawn again.
  const still = () => { if (!going) requestAnimationFrame(() => { if (!going) show.draw(0, .016, Sound.read(0), mode, aim); }); };
  if (calm) still(); else run();
  addEventListener('resize', still); addEventListener('focus', still);
  const clips = Clips((on) => { show.open(on); run(); });

  // Record: one press asks for the shape, the next one stops and saves
  const LONGEST = 600; // seconds. The video is kept in memory until it is saved
  const recorder = Recorder(stage, show), record = $('#record'), shapes = $('#shapes');
  let clip = false; // whether a clip was playing before
  const choose = (yes) => { shapes.hidden = !yes; record.setAttribute('aria-expanded', yes); if (yes) $('#wide').focus(); };
  function settle() { // everything as it was before the recording
    document.body.classList.remove('recording'); record.textContent = 'Record'; record.disabled = false; $('#video').disabled = false;
    if (clip) clips.play();
  }
  async function film(shape) {
    choose(false); record.focus();
    clip = clips.on; clips.stop(); $('#video').disabled = true; record.disabled = true;
    try { await recorder.start(shape, save); } catch (e) {
      settle();
      return say(e.name === 'NotSupportedError' ? 'This browser can’t record. Try the newest Chrome or Safari.' : 'The recording couldn’t start. Try once more.');
    }
    document.body.classList.add('recording'); record.disabled = false; run();
    const left = [clip && 'The clips are off while you record: they play in YouTube’s own player, so they can’t be saved.', Sound.source === 'mic' && 'The microphone is never recorded.'].filter(Boolean).join(' ');
    if (left) say(left);
  }
  async function save() {
    if (!recorder.on) return;
    const full = record.textContent === `Stop ${Rules.time(LONGEST)}`;
    record.disabled = true; record.textContent = 'Saving…';
    try {
      const url = URL.createObjectURL(await recorder.stop()), day = new Date(), at = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(two).join('-');
      Object.assign(document.createElement('a'), { href: url, download: `glitter-glitch-${at}-${two(day.getHours())}${two(day.getMinutes())}.mp4` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      say(full ? 'Saved. Ten minutes is the longest it can record.' : 'Saved.');
    } catch { say('The video couldn’t be saved. Try a shorter one.'); }
    settle();
  }
  if (parent !== window) { record.remove(); shapes.remove(); } // the sound is in the page around this one, out of reach
  record.addEventListener('click', () => { if (recorder.on) save(); else choose(shapes.hidden); });
  ['wide', 'tall'].forEach((shape) => $(`#${shape}`).addEventListener('click', () => film(shape)));
  shapes.addEventListener('keydown', (e) => { if (e.key === 'Escape') { choose(false); record.focus(); } });
  stage.addEventListener('webglcontextlost', () => location.reload());
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); /* nothing is drawn while the window is hidden */ if (document.hidden && Sound.source !== 'none') { Sound.stop(); refresh(); } if (!document.hidden) still(); });
})();
