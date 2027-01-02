# Glitter Glitch

A music visualizer that sprays graffiti and throws glitter over weird clips from Off the Air, all seen through a glitchy VR-style lens that splits the colours at the edges.

**[Play with it here](https://chloeserranodeguzman.github.io/glitter-glitch/)**

![A hand-sprayed pink and yellow tag that says Chloe de Gucci, with a crown, drips and glitter](preview.jpg)

## What you can do

- A warning about **flashing lights** comes first. Nothing moves until you press **Start**.
- **Play the beat** starts a two-step loop that is synthesized live in your browser. There are no audio files here.
- **Your song** plays a file from your device. Nothing is uploaded or recorded.
- **Tag** changes the lettering. It's sprayed by hand each time: every letter gets its own tilt, then come the crown, the underline and the drips.
- **Drag** to spray thick glitter paint over everything. The colour shifts as you move, and flakes fly off the can. Click once for a big splat.
- **Video** plays episodes of [Off the Air](https://www.youtube.com/@adultswim) behind the graffiti, muted, in YouTube's own player. **Next clip** changes the episode. It starts off, because nobody has checked the episodes for fast flashes. While a video plays, the wall and the tag go see-through so you can watch it.
- The **glitter** is in 3D. Flakes drift behind and in front of the tag, catch the light, and fly at you on every kick.
- **Glitch** and **Glitter** switch those effects on and off, separately.

## Install it on your Mac

You need macOS 13 or later. Nothing else has to be installed first, except Apple's command line tools, which Git also uses. The Mac offers to install them if they are missing.

1. Get the code once: `git clone https://github.com/chloeserranodeguzman/glitter-glitch`
2. In that folder, double-click **Update Glitter Glitch**. It builds the app, puts it in Applications and opens it.

To update later, double-click **Update Glitter Glitch** again. What you saved in the app stays, and so do your own code changes: the update stops if they clash. To install your own changes without getting anything from GitHub, run `./"Update Glitter Glitch.command" --local`.

The video clips need the internet. The beat and your songs do not.

The app is a small window around this page. Its code is in `mac/App.swift`, and its icon is `mac/icon.png`.

## How it works

| File | What it does |
| --- | --- |
| `rules.js` | What is worked out before anything is drawn or played: messages, line breaks in a tag, keeping pace on a slow device, and finding the beat |
| `audio.js` | Synthesizes the beat, and turns any sound into bass, mid, high and kick |
| `visuals.js` | WebGL. One pass remembers the paint and lets it drip, one draws the wall, tag and glitter, one glitches the picture and bends it through the lens |
| `air.js` | The 3D glitter: flakes, focus and glow, drawn with three.js between the wall and the lens |
| `lib/three.js` | The parts of [three.js](https://github.com/mrdoob/three.js) and [postprocessing](https://github.com/pmndrs/postprocessing) that `air.js` uses. `lib/README.md` says how to update it |
| `film.js` and `record.css` | The hidden Record button, see below |
| `record.js` | Makes the MP4. It loads `lib/mediabunny.js` only when someone records |
| `tap.js` | Hands the sound to `record.js`, away from the page's own thread |
| `clips.js` | The list of episodes, and the YouTube player that sits behind the see-through canvas |
| `app.js` | Buttons, pointer and the frame loop |
| `index.html` | The page, and at the top a list of what it may load. Anything new from another site has to be added there, or the browser refuses it |
| `load.js` | Checks for newer files on every visit, so changes show up right away, then loads them in order |
| `start.css` | Keeps the page dark and empty until `style.css` is there |

The lettering is [Sedgwick Ave Display](https://fonts.google.com/specimen/Sedgwick+Ave+Display), a graffiti handstyle by Pedro Vergani and Kevin Burke. Its licence, the SIL Open Font License, allows paid work such as gigs, videos and merch. The one thing it forbids is selling the font file by itself. The licence is in `fonts/OFL.txt`.

There is no build step. `npm ci` once and then `npm test` runs the tests, which the page itself doesn't need. Run `npx http-server` in this folder, or put it on any static host.

In a small window only the main buttons show, so there's room for the picture. Phones and older laptops get fewer pixels and fewer flakes when they fall behind, and get them back when they catch up. If your device asks for reduced motion, the wall stays a still picture after Start, until you press something.

## A test that is still hidden

With `?record` at the end of the address, the page gets a **Record** button. It saves the picture and the sound as an MP4 on your device, wide for a set or tall for Reels, for ten minutes at most. Nothing is uploaded. The video clips are off while it records, because they play in YouTube's own player. It needs a recent Chrome or Safari, and it isn't there when the page runs inside another one.

Without it, nobody sees the button and none of its files load. `load.js` decides that.

## Use it with your own music

Put it in an iframe and send it levels from 0 to 1 while your music plays:

```html
<iframe id="viz" src="…" allow="autoplay; fullscreen"></iframe>
```

```js
viz.contentWindow.postMessage({ app: 'glitter-glitch', bass: .8, mid: .4, high: .2 }, '*');
```

The wall follows them once the visitor has pressed Start on the warning about flashing lights.

It sends back `{ app: 'glitter-glitch', source }` when someone starts or stops its own sound, so you can pause yours. Send `{ app: 'glitter-glitch', stop: true }` to stop the sound in here.
