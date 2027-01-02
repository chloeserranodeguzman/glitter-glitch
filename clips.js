// Episodes of Off the Air, played behind the graffiti by YouTube's own player from Adult Swim's channel.
// Muted, so the music in here stays the soundtrack. Off until someone presses Video: nobody has checked the episodes for fast flashes.
const Clips = (reveal, say) => {
  const EPISODES = [
    ['Liquid', 'skD7r0yWOG4'], ['Dance', 'jBY1Wwt4IuA'], ['Sound', 'tpwe69g_7Sg'], ['Light', 'PhxE1RFtAWY'],
    ['Nature', 'zFjLSlTMV2k'], ['Body', 'e4_BOKHDWhw'], ['Words', 'e364Ept_lG0'], ['NEWNOW', 'IbCZ8BrdrOY'],
  ];
  const $ = (s) => document.querySelector(s), button = $('#video'), link = $('#credit a');
  const HOME = 'https://www.youtube-nocookie.com', PATIENCE = 12000;
  let at = Math.random() * EPISODES.length | 0, wait, hear;

  function play() {
    const [name, id] = EPISODES[at], player = document.createElement('iframe');
    const options = { autoplay: 1, mute: 1, controls: 0, playsinline: 1, rel: 0, loop: 1, playlist: id, enablejsapi: 1, origin: location.origin, start: 20 + Math.random() * 300 | 0 };
    Object.assign(player, { title: `Off the Air: ${name}`, tabIndex: -1, allow: 'autoplay; encrypted-media', referrerPolicy: 'strict-origin-when-cross-origin',
      src: `${HOME}/embed/${id}?${new URLSearchParams(options)}` });
    reveal(false); clearTimeout(wait);
    // An error page of the browser or of YouTube looks just as loaded, so it only shows once the player says that it plays
    const ask = setInterval(() => player.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), HOME), 250);
    hear?.(); hear = () => { clearInterval(ask); removeEventListener('message', listen); hear = null; };
    function listen(e) {
      if (e.origin !== HOME || e.source !== player.contentWindow) return;
      let said; try { said = JSON.parse(e.data); } catch { return; }
      if (said?.info?.playerState !== 1) return;
      hear(); clearTimeout(wait); wait = setTimeout(reveal, 900, true); // give the first frames a moment
    }
    addEventListener('message', listen);
    wait = setTimeout(() => { stop(); say('The clip couldn’t load, so the wall stays closed. Press Video to try again.'); }, PATIENCE);
    $('#clip').replaceChildren(player);
    link.textContent = `Off the Air: ${name}, by Adult Swim`; link.href = `https://www.youtube.com/watch?v=${id}`;
    $('#credit').hidden = false; button.setAttribute('aria-pressed', true);
  }
  function stop() {
    clearTimeout(wait); hear?.(); reveal(false);
    $('#clip').replaceChildren(); $('#credit').hidden = true; button.setAttribute('aria-pressed', false);
  }
  button.addEventListener('click', () => (button.getAttribute('aria-pressed') === 'true' ? stop() : play()));
  $('#next').addEventListener('click', () => { at = (at + 1) % EPISODES.length; play(); });
  return { play, stop, get on() { return button.getAttribute('aria-pressed') === 'true'; } };
};
