# 3D glitter: short design and plan

**Why:** the next step is looking good on camera behind a filmed set. The loose glitter is flat, and nothing has depth or glow.

**What you see:** flakes in the tag's colours drift in front of and behind the tag. A kick throws a burst towards the camera, high sounds make them sparkle, and dragging throws flakes as well as paint. Bright flakes glow. Near and far ones go soft.

**What stays:** the tag, the paint, the lens and the glitch, the Glitter button, reduced motion, the embed messages, the Mac app, and no build step to run the page.

**Approaches**

1. A second see-through canvas on top. Simple, but flakes can't go behind the tag or through the glitch.
2. Three.js draws into the canvas we already have, between the wall and the lens. **Picked.**
3. Move everything to three.js. Rewrites work that is already good, for no visible gain.

**Decisions**

- three 0.187, because postprocessing 6.39 does not support 0.188.
- Only the parts we use go into one file, `lib/three.js`. `lib/README.md` says how to make it again.
- The glow uses postprocessing's `MipmapBlurPass`. Focus is worked out per flake in the flake shader, because blur-by-depth passes go wrong on see-through things.
- If WebGL 2 or the library is missing, the old flat glitter shows instead.
- Slow devices get fewer flakes and no focus blur, along with the fewer pixels they already got.
- Glow never pulses with the kick. Things move, they do not flash.

**Plan**

1. `lib/three.js`: the bundle.
2. `air.js`: `Air(gl, canvas)` returns `null` or `{ burst, toss, ease, draw }`. `draw` returns the far, near and glow textures.
3. `visuals.js`: put those textures behind the tag, in front of it and over everything, before the lens.
4. Check: computer and phone size, video on and off, every button, reduced motion, missing library, and speed against `main`.
