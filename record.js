// Saves the picture and the sound as an MP4 on this device. Nothing is uploaded, and the microphone is never in it.
// The library that makes the file only loads when someone records. The sound's clock also times the picture,
// so the two can't drift apart.
const Recorder = (stage, show) => {
  const SHAPES = { wide: [1920, 1080], tall: [1080, 1920] };
  const PICTURE = 12e6, SOUND = 192e3; // bits a second
  let on = null;

  const library = () => (window.Mediabunny ? Promise.resolve() : new Promise((done, fail) => {
    document.head.append(Object.assign(document.createElement('script'), { src: 'lib/mediabunny.js', onload: done, onerror: fail }));
  }));

  async function start(shape, failed) { // failed: called if it breaks while it runs
    const [width, height] = SHAPES[shape], waiting = [];
    let hear = (piece) => waiting.push(piece);
    const sound = await Sound.tap((piece) => hear(piece)); // first, while the click still counts
    let output;
    try {
      await library();
      const M = window.Mediabunny, picture = { codec: 'avc', bitrate: PICTURE }, voice = { codec: 'aac', bitrate: SOUND };
      if (!window.VideoEncoder || !window.AudioEncoder || !await M.canEncodeVideo('avc', { width, height, bitrate: PICTURE }) || !await M.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: sound.rate, bitrate: SOUND })) throw new DOMException('', 'NotSupportedError');
      output = new M.Output({ format: new M.Mp4OutputFormat(), target: new M.BufferTarget() });
      const frames = new M.CanvasSource(stage, picture), samples = new M.AudioSampleSource(voice);
      output.addVideoTrack(frames, { frameRate: Rules.FRAMES }); output.addAudioTrack(samples);
      await output.start();
      show.frame([width, height]);
      const began = sound.now(), broke = (e) => { if (on === mine) { on.error = e; failed(); } };
      const mine = { sound, output, frames, began, last: -1, busy: false, broke, sent: Promise.resolve(), width };
      hear = ({ at, left, right }) => {
        const early = Math.max(0, Math.round((began - at) * sound.rate)), size = left.length - early, timestamp = Math.max(0, at - began);
        if (size <= 0) return; // all of it is from before it began
        const data = new Float32Array(size * 2); data.set(left.subarray(early)); data.set(right.subarray(early), size);
        mine.sent = mine.sent.then(async () => {
          const sample = new M.AudioSample({ data, format: 'f32-planar', numberOfChannels: 2, sampleRate: sound.rate, timestamp });
          await samples.add(sample); sample.close();
        }).catch(broke);
      };
      waiting.forEach(hear);
      on = mine;
    } catch (e) { show.frame(null); await sound.end(); output?.cancel().catch(() => {}); throw e; }
  }

  // Called right after each picture is drawn, because that is the only moment it can be read. Gives the time so far
  function take() {
    const t = on.sound.now() - on.began, slot = Rules.slot(t, on.last);
    if (slot !== null && !on.busy && stage.width === on.width) {
      const at = on.last < 0 ? 0 : slot; // the first one starts with the sound
      on.last = slot; on.busy = true; const mine = on;
      mine.frames.add(at / Rules.FRAMES, 1 / Rules.FRAMES).then(() => { mine.busy = false; }, mine.broke);
    }
    return t;
  }

  async function stop() { // gives the finished file
    const { sound, sent, output } = on, mine = on; on = null; show.frame(null);
    await sound.end();
    try {
      if (mine.error) throw mine.error;
      await sent; await mine.sent; await output.finalize();
      return new Blob([output.target.buffer], { type: 'video/mp4' });
    } catch (e) { output.cancel().catch(() => {}); throw e; }
  }

  return { start, stop, take, get on() { return !!on; } };
};
