// Episodes of Off the Air, played behind the graffiti by YouTube's own player from Adult Swim's channel.
// Muted, so the music in here stays the soundtrack.
const Clips = (reveal) => {
  const EPISODES = [
    ['Liquid', 'skD7r0yWOG4'], ['Dance', 'jBY1Wwt4IuA'], ['Sound', 'tpwe69g_7Sg'], ['Light', 'PhxE1RFtAWY'],
    ['Nature', 'zFjLSlTMV2k'], ['Body', 'e4_BOKHDWhw'], ['Words', 'e364Ept_lG0'], ['NEWNOW', 'IbCZ8BrdrOY'],
  ];
  const $ = (s) => document.querySelector(s), button = $('#video'), link = $('#credit a');
  let at = Math.random() * EPISODES.length | 0, wait;

  function play() {
    const [name, id] = EPISODES[at], player = document.createElement('iframe');
    const options = { autoplay: 1, mute: 1, controls: 0, playsinline: 1, rel: 0, loop: 1, playlist: id, start: 20 + Math.random() * 300 | 0 };
    Object.assign(player, { title: `Off the Air: ${name}`, tabIndex: -1, allow: 'autoplay; encrypted-media', referrerPolicy: 'strict-origin-when-cross-origin',
      src: `https://www.youtube-nocookie.com/embed/${id}?${new URLSearchParams(options)}` });
    reveal(false); clearTimeout(wait);
    player.addEventListener('load', () => { wait = setTimeout(reveal, 900, true); }); // give the first frames a moment
    $('#clip').replaceChildren(player);
    link.textContent = `Off the Air: ${name}, by Adult Swim`; link.href = `https://www.youtube.com/watch?v=${id}`;
    $('#credit').hidden = false; button.setAttribute('aria-pressed', true);
  }
  function stop() {
    clearTimeout(wait); reveal(false);
    $('#clip').replaceChildren(); $('#credit').hidden = true; button.setAttribute('aria-pressed', false);
  }
  button.addEventListener('click', () => (button.getAttribute('aria-pressed') === 'true' ? stop() : play()));
  $('#next').addEventListener('click', () => { at = (at + 1) % EPISODES.length; play(); });
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play();
  return { play, stop, get on() { return button.getAttribute('aria-pressed') === 'true'; } };
};
