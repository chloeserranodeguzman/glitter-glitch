// Buttons, pointer and the frame loop.
(() => {
  const $ = (s) => document.querySelector(s), stage = $('#stage'), beat = $('#beat');
  const say = (text) => { $('#note').textContent = text; clearTimeout(say.t); say.t = setTimeout(() => { $('#note').textContent = ''; }, 5000); };
  const show = Visuals(stage);
  if (!show) return say('This browser can’t draw WebGL, so there’s nothing to see here. Sorry!');

  const write = () => show.write($('#tag').value);
  try { const kept = sessionStorage.getItem('tag'); if (kept !== null) { $('#tag').value = kept; sessionStorage.removeItem('tag'); } } catch { /* storage can be off */ }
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

  // Nothing moves before someone has read about the flashing lights and pressed Start. Until then the wall is one still picture,
  // also inside another page, whose music waits too.
  let started = false;
  const warning = $('#warning'), main = $('main');
  warning.hidden = false; main.inert = true;
  if (parent === window) $('#start').focus(); // inside another page that would pull the visitor to this one
  $('#start').addEventListener('click', (e) => {
    started = true; warning.hidden = true; main.inert = false;
    if (!e.detail) beat.focus(); // pressed with the keyboard, which goes on from Play. With a mouse that would keep the controls in the picture
    if (calm) still(); else run();
  });

  function refresh() {
    beat.setAttribute('aria-pressed', Sound.source === 'beat');
    beat.textContent = Sound.source === 'none' ? 'Play the beat' : Sound.source === 'beat' ? 'Stop the beat' : Sound.paused ? 'Play the song' : 'Stop the song';
    if (parent !== window) parent.postMessage({ app: 'glitter-glitch', source: Sound.source }, '*');
    run();
  }
  let tries = 0;
  const attempt = async (f, sorry) => {
    const mine = ++tries;
    try { await f(); } catch {
      if (mine !== tries) return; // something else was started since: leave it playing
      Sound.stop(); say(sorry);
    }
    refresh();
  };
  beat.addEventListener('click', () => attempt(async () => { if (Sound.source === 'none') await Sound.beat(); else if (Sound.paused) await Sound.resume(); else Sound.stop(); }, 'The beat couldn’t start. Try once more.'));
  $('#song').addEventListener('change', (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (file) attempt(async () => { await Sound.song(file, () => { Sound.stop(); refresh(); }, refresh); if (Sound.source === 'song') say(`Playing ${file.name.replace(/\.\w{2,4}$/, '')}`); }, 'That file wouldn’t play. Try an MP3, M4A or WAV.');
  });
  const mode = { glitch: true, glitter: true };
  Object.keys(mode).forEach((k) => $(`#${k}`).addEventListener('click', (e) => { mode[k] = !mode[k]; e.target.setAttribute('aria-pressed', mode[k]); if (going || !calm) run(); else { show.settle(mode); still(); } }));
  if (document.fullscreenEnabled) $('#full').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}));
  else $('#full').remove();

  // Drag to spray; moving the pointer also shifts the layers, which gives the depth
  let aim = [0, 0];
  const fingers = new Map(); // where each finger that sprays was last
  const spot = (e) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height]; }; // while recording, the picture doesn't fill the window
  stage.addEventListener('pointerdown', (e) => { stage.setPointerCapture(e.pointerId); const at = spot(e); fingers.set(e.pointerId, at); show.down(...at); document.body.classList.add('sprayed'); run(); });
  stage.addEventListener('pointermove', (e) => {
    const [x, y] = spot(e); aim = [x - .5, y - .5];
    if (!fingers.has(e.pointerId)) return;
    const [px, py] = fingers.get(e.pointerId), n = Math.min(60, 1 + Math.hypot(x - px, y - py) / .006 | 0);
    for (let i = 1; i <= n; i++) show.move(px + (x - px) * i / n, py + (y - py) * i / n);
    fingers.set(e.pointerId, [x, y]);
  });
  ['pointerup', 'pointercancel'].forEach((k) => stage.addEventListener(k, (e) => { fingers.delete(e.pointerId); if (!fingers.size) show.up(); }));

  // A page that embeds this one can send its own music levels: { app, bass, mid, high }, each 0 to 1.
  // { app, stop: true } stops the sound playing in here.
  addEventListener('message', (e) => {
    const said = Rules.message(e.data);
    if (said?.stop && Sound.busy) { Sound.stop(); refresh(); }
    if (said?.levels && started) { begun(); Sound.levels(said.levels, performance.now()); run(); }
  });

  // Play stays in sight until the first press, or until the page around this one plays music
  const begun = () => { if (started) document.body.classList.remove('waiting'); };
  document.body.classList.add('waiting');

  // The controls step aside after three seconds without a move, a tap or a key. style.css keeps them while the keyboard or the mouse is on them.
  let rest = 0;
  const wake = () => { document.body.classList.remove('idle'); clearTimeout(rest); rest = setTimeout(() => document.body.classList.add('idle'), 3000); };
  // A tap that brings the controls back must not press the one that was hidden under the finger.
  let blind = false;
  addEventListener('pointerdown', (e) => { const { classList } = document.body; blind = classList.contains('idle') && !(classList.contains('waiting') && e.target.closest('#beat')); }, true);
  ['pointerdown', 'click'].forEach((k) => addEventListener(k, begun, true)); // a button pressed with the keyboard only gives a click
  addEventListener('keydown', () => { blind = false; }, true);
  ['mousedown', 'click'].forEach((k) => addEventListener(k, (e) => { if (blind && e.target.closest('#panel,#credit')) { e.preventDefault(); e.stopPropagation(); } }, true));
  ['pointermove', 'pointerdown', 'keydown', 'focusin'].forEach((k) => addEventListener(k, wake, { passive: true }));
  wake();

  // The clock of the camcorder. It is only a picture: nothing is recorded.
  const two = (n) => String(Math.floor(n)).padStart(2, '0');
  setInterval(() => { const s = performance.now() / 1000; $('#clock').textContent = `${two(s / 3600)}:${two(s / 60 % 60)}:${two(s % 60)}`; }, 1000);

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // then nothing moves until someone asks for it
  let going = false, last = 0, t = 0, film; // film: the Record button, or nothing
  // With less motion the picture comes to rest again, a moment after the last sound, touch or clip
  const REST = 1500;
  let moved = 0;
  function frame(now) {
    const real = Math.max(0, (now - last) / 1000), dt = Math.min(.05, real); last = now; t += dt;
    const sound = Sound.read(now);
    show.draw(t, dt, sound, mode, aim);
    film?.step();
    $('#clip').style.setProperty('--pump', (1.02 + .05 * sound.bass + .04 * sound.kick).toFixed(3));
    if (Sound.busy && !Sound.paused || sound.on || fingers.size || document.body.classList.contains('recording')) moved = now;
    if (calm && now - moved > REST) { going = false; return; }
    requestAnimationFrame(frame);
  }
  function run() { if (!started) return; moved = performance.now(); if (!going) { going = true; last = performance.now(); requestAnimationFrame(frame); } }
  // One picture for when nothing moves. Browsers drop it when the window is hidden or changes size, so then it is drawn again.
  const still = () => { if (!going) requestAnimationFrame(() => { if (!going) show.draw(0, .016, Sound.read(0), mode, aim); }); };
  still();
  addEventListener('resize', still); addEventListener('focus', still);
  const clips = Clips((on) => { show.open(on); run(); }, say);

  // The Record button, hidden behind a flag: load.js says when its files are there
  if (typeof Film === 'function') film = Film({ stage, show, clips, say, run, two });
  // The page starts again when the graphics are lost, with the tag that was on the wall
  stage.addEventListener('webglcontextlost', () => { try { sessionStorage.setItem('tag', $('#tag').value); } catch { /* then it starts with its own */ } location.reload(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) film?.save(); /* nothing is drawn while the window is hidden */ if (document.hidden && Sound.busy) { Sound.stop(); refresh(); } if (!document.hidden) still(); });
})();
