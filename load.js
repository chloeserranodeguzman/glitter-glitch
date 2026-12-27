// GitHub Pages lets browsers reuse files for ten minutes without asking, so a change could show up late or half done.
// This asks for each file first (no-cache downloads it only if it changed), then loads them in order.
(async () => {
  // Recording is a test, hidden for everyone: only ?record at the end of the address loads it.
  // It is never there inside another page, because the sound is out there and out of reach.
  const record = parent === window && new URLSearchParams(location.search).has('record');
  const scripts = ['lib/three.js', 'rules.js', 'audio.js', 'air.js', 'visuals.js', 'clips.js', ...(record ? ['record.js', 'film.js'] : []), 'app.js'], styles = ['style.css', ...(record ? ['record.css'] : [])];
  await Promise.all([...styles, 'fonts/sedgwick-ave-display.ttf', ...scripts].map((f) => fetch(f, { cache: 'no-cache' }).catch(() => {})));
  let missing = false;
  const load = (tag, props) => new Promise((done) => document.head.append(Object.assign(document.createElement(tag), props, { onload: done, onerror: () => { missing = true; done(); } })));
  for (const href of styles) await load('link', { rel: 'stylesheet', href });
  for (const src of scripts) await load('script', { src });
  if (missing) { document.body.classList.add('broken'); document.querySelector('#broken').hidden = false; }
})();
