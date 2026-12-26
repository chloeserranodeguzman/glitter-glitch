# lib/three.js

The parts of [three.js](https://github.com/mrdoob/three.js) 0.187.0 and [postprocessing](https://github.com/pmndrs/postprocessing) 6.39.6 that `air.js` uses, in one file. The page needs no build step. Only make this file again to update a library or to use another part of one.

In an empty folder outside this repository, save this as `entry.js`:

```js
export { WebGLRenderer, WebGLRenderTarget, Scene, PerspectiveCamera, Mesh, RawShaderMaterial, InstancedBufferGeometry, BufferAttribute, InstancedBufferAttribute, GLSL3, HalfFloatType, UnsignedByteType, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, DynamicDrawUsage } from 'three';
export { MipmapBlurPass } from 'postprocessing';
```

Then run:

```bash
npm init -y && npm i three@0.187.0 postprocessing@6.39.6 esbuild
npx esbuild entry.js --bundle --minify --format=iife --global-name=Three --legal-comments=eof --outfile=three.js
```

Check which three.js versions postprocessing supports before updating either. The licences are in `LICENSES.txt`.

# lib/mediabunny.js

The parts of [Mediabunny](https://github.com/Vanilagy/mediabunny) 1.66.8 (MPL-2.0) that `record.js` uses to make an MP4. The page only loads it when someone records. To make it again, save this as `entry.js` in an empty folder outside this repository:

```js
export { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioSampleSource, AudioSample, canEncodeVideo, canEncodeAudio } from 'mediabunny';
```

Then run:

```bash
npm init -y && npm i mediabunny@1.66.8 esbuild
npx esbuild entry.js --bundle --minify --format=iife --global-name=Mediabunny --legal-comments=eof --outfile=mediabunny.js
```
