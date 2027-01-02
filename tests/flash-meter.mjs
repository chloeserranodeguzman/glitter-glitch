// Counts fast flashes in a row of pictures, the way WCAG 2.3.1 describes them. tests/flashes.mjs runs it inside the page,
// so it uses nothing from outside itself.
// A flash is a change and the change back. More than three of them in a second, over a quarter of any 341 by 256 px part
// of a 1024 by 768 picture, is too much.
// - General: each change is 10% of full brightness or more, and the darker side is below .8
// - Red: each change is more than 20 in (red - green - blue) x 320, and one of its sides is at least 80% red
export function FlashMeter(W = 48, H = 36) { // the picture as cells, so a part is 16 by 12 of them
  const make = () => Array.from({ length: W * H }, () => ({ end: null, pure: false, way: 0, at: [] }));
  const kinds = { general: { cells: make(), worst: 0, most: 0 }, red: { cells: make(), worst: 0, most: 0 } };
  function step(cell, value, pure, least, counts, now) {
    if (cell.end === null) { cell.end = value; cell.pure = pure; }
    const further = cell.way && (value - cell.end) * cell.way > 0;
    if (further) { cell.end = value; cell.pure = pure; } else if (Math.abs(value - cell.end) >= least && counts(value, cell.end, pure || cell.pure)) {
      cell.way = Math.sign(value - cell.end); cell.end = value; cell.pure = pure; cell.at.push(now);
    }
    while (cell.at.length && now - cell.at[0] > 1000) cell.at.shift();
    return cell.at.length / 2;
  }
  const dark = (a, b) => Math.min(a, b) < .8, red = (a, b, pure) => pure;
  return {
    // cells: red, green and blue of each cell, as light from 0 to 1. now: milliseconds
    add(cells, now) {
      for (const [name, kind] of Object.entries(kinds)) {
        const over = new Uint8Array(W * H);
        for (let i = 0; i < W * H; i++) {
          const r = cells[i * 3], g = cells[i * 3 + 1], b = cells[i * 3 + 2], all = r + g + b;
          const n = name === 'general' ? step(kind.cells[i], .2126 * r + .7152 * g + .0722 * b, false, .1, dark, now)
            : step(kind.cells[i], Math.max(0, r - g - b) * 320, all > 0 && r / all >= .8, 20.001, red, now);
          kind.most = Math.max(kind.most, n); if (n > 3) over[i] = 1;
        }
        for (let y = 0; y + 12 <= H; y += 3) for (let x = 0; x + 16 <= W; x += 4) {
          let n = 0;
          for (let a = 0; a < 12; a++) for (let e = 0; e < 16; e++) n += over[(y + a) * W + x + e];
          kind.worst = Math.max(kind.worst, n / 192);
        }
      }
    },
    result: () => ({ general: +kinds.general.worst.toFixed(3), red: +kinds.red.worst.toFixed(3), mostInOneSpot: kinds.general.most, mostRedInOneSpot: kinds.red.most, passes: kinds.general.worst < .25 && kinds.red.worst < .25 }),
  };
}
