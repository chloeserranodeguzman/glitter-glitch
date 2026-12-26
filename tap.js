// Runs next to the sound, off the page's own thread, so that a slow picture never leaves a gap in it.
// It hands on everything that plays in pieces: { at, left, right }, where `at` is when the piece starts, in seconds.
const PIECE = 2048;
class Tap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.fresh();
    this.port.onmessage = () => { this.over = true; }; // the page has had enough: hand on what is left
  }

  fresh() { this.left = new Float32Array(PIECE); this.right = new Float32Array(PIECE); this.size = 0; }

  send() {
    if (this.size) this.port.postMessage({ at: this.at, left: this.left.slice(0, this.size), right: this.right.slice(0, this.size) });
    this.fresh();
  }

  process([[left, right]]) { // 128 samples at a time. Nothing plugged in means silence, which counts too
    if (this.over) { this.send(); this.port.postMessage(null); return false; }
    if (!this.size) this.at = currentTime;
    if (left) { this.left.set(left, this.size); this.right.set(right ?? left, this.size); }
    this.size += 128;
    if (this.size === PIECE) this.send();
    return true;
  }
}
registerProcessor('tap', Tap);
