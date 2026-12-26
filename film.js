// The Record button: one press asks for the shape, the next one stops and saves. record.js makes the video.
// It is a test that nobody sees without ?record at the end of the address (see load.js).
const Film = ({ stage, show, clips, say, run, two }) => {
  const LONGEST = 600; // seconds. The video is kept in memory until it is saved
  const make = (tag, props, text = '') => Object.assign(document.createElement(tag), props, { textContent: text });
  const recorder = Recorder(stage, show), video = document.querySelector('#video');
  const record = make('button', { type: 'button', id: 'record' }, 'Record'), shapes = make('span', { id: 'shapes', hidden: true });
  const wide = make('button', { type: 'button', id: 'wide' }, 'Wide, for a set'), tall = make('button', { type: 'button', id: 'tall' }, 'Tall, for Reels');
  record.setAttribute('aria-expanded', false); record.setAttribute('aria-controls', 'shapes');
  shapes.setAttribute('role', 'group'); shapes.setAttribute('aria-label', 'Shape of the video');
  shapes.append(wide, tall); document.querySelector('#panel').append(record, shapes);

  let clip = false; // whether a clip was playing before
  const choose = (yes) => { shapes.hidden = !yes; record.setAttribute('aria-expanded', yes); if (yes) wide.focus(); };
  function settle() { // everything as it was before the recording
    document.body.classList.remove('recording'); record.textContent = 'Record'; record.disabled = false; video.disabled = false;
    if (clip) clips.play();
  }
  async function start(shape) {
    choose(false); record.focus();
    clip = clips.on; clips.stop(); video.disabled = true; record.disabled = true;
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
  function step() { // right after each picture is drawn
    if (!recorder.on) return;
    const t = recorder.take();
    record.textContent = `Stop ${Rules.time(t)}`; if (t >= LONGEST) save();
  }
  record.addEventListener('click', () => { if (recorder.on) save(); else choose(shapes.hidden); });
  wide.addEventListener('click', () => start('wide')); tall.addEventListener('click', () => start('tall'));
  shapes.addEventListener('keydown', (e) => { if (e.key === 'Escape') { choose(false); record.focus(); } });
  return { step, save };
};
