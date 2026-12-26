// GitHub Pages lets browsers reuse files for ten minutes without asking, so a change could show up late or half done.
// This asks for each file first (no-cache downloads it only if it changed), then loads them in order.
(async () => {
  const scripts = ['lib/three.js', 'rules.js', 'audio.js', 'air.js', 'visuals.js', 'clips.js', 'record.js', 'app.js'];
  await Promise.all(['style.css', 'fonts/sedgwick-ave-display.ttf', ...scripts].map((f) => fetch(f, { cache: 'no-cache' }).catch(() => {})));
  const load = (tag, props) => new Promise((done) => document.head.append(Object.assign(document.createElement(tag), props, { onload: done, onerror: done })));
  await load('link', { rel: 'stylesheet', href: 'style.css' });
  for (const src of scripts) await load('script', { src });
})();
