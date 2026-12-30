// Knitting charts drawn from traditional sweaters. 0 = main yarn, 1 = contrast, 2 = accent.
const chart = (text) => text.trim().split("\n").map((row) => [...row.trim()].map((ch) => (ch === "." ? 0 : ch === "o" ? 2 : 1)));
const fn = (w, h, f) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => f(x, y)));

// Selburose: eight petals, each a parallelogram between an axis and a diagonal.
const rose = (m, gap) => fn(4 * m + 1 + gap, 4 * m + 1, (x, y) => {
  const dx = Math.abs(x - 2 * m), dy = Math.abs(y - 2 * m);
  const a = Math.max(dx, dy), b = Math.min(dx, dy);
  return +(b >= 1 && b <= m && a - b >= 1 && a - b <= m);
});

const deer = chart(`
  .X..X..X..X........
  .X..X..X..X........
  .XX.X..X.XX........
  ..XXXXXXXX.........
  .....XX............
  ...XXXXX...........
  ..XXXXXX...........
  .XXXXXXX..........X
  .XX.XXXX.........XX
  ....XXXXXXXXXXXXXX.
  ....XXXXXXXXXXXXX..
  ....XXXXXXXXXXXXX..
  .....XXXXXXXXXXXX..
  .....XXX.....XXXX..
  .....X.XX....X..XX.
  ....XX..X...XX...X.
  ....X...X...X....X.
  ....X...X...X....X.`);
const tree = chart(`
  .....X.....
  .....X.....
  ....XXX....
  ...XXXXX...
  ....XXX....
  ...XXXXX...
  ..XXXXXXX..
  ...XXXXX...
  ..XXXXXXX..
  .XXXXXXXXX.
  ..XXXXXXX..
  .XXXXXXXXX.
  XXXXXXXXXXX
  .....X.....
  .....X.....`);
const heart = chart(`
  .XX.XX..
  XXXXXXX.
  XXXXXXX.
  .XXXXX..
  ..XXX...
  ...X....`);
const zigzag = chart(`
  o.....
  oo...o
  .oo.oo
  ..ooo.
  ...o..`);
const teeth = chart(`
  X...
  XX.X
  XXXX`);
const dots = chart(`
  o...
  ....
  ..o.`);
const diamonds = chart(`
  ...X....
  ..XXX...
  .XX.XX..
  XX...XX.
  .XX.XX..
  ..XXX...
  ...X....`);

const pad = (motif, left, right, h = motif.length) =>
  fn(motif[0].length + left + right, h, (x, y) => motif[y - (h - motif.length)]?.[x - left] ?? 0);
const beside = (...m) => m[0].map((_, y) => m.flatMap((part) => part[y]));
const flip = (m) => [...m].reverse();
const mirror = (m) => m.map((row) => [...row].reverse());
const blank = (h) => fn(1, h, () => 0);

// tree in the middle of the repeat, a reindeer facing it on either side
const herd = beside(pad(mirror(deer), 2, 2), pad(tree, 1, 1, deer.length), pad(deer, 2, 2));
const edge = [dots, blank(2), zigzag, blank(2)];
const nordic = [
  heart, blank(2), ...edge, flip(teeth), blank(2), herd, blank(2), teeth, blank(2), zigzag, blank(2), dots, blank(2),
  rose(4, 5), blank(2), dots, blank(2), zigzag, blank(2),
];

// Every band is repeated sideways from the centre stitch, like a real chart.
function draw(out, cols, top, band) {
  const w = band[0].length, start = Math.floor(cols / 2) - Math.floor(w / 2);
  band.forEach((row, y) => {
    for (let c = 0; c < cols; c++) {
      const i = (top + y) * cols + c;
      if (i >= 0 && i < out.length) out[i] = row[(((c - start) % w) + w) % w];
    }
  });
}
const depth = (bands) => bands.reduce((h, b) => h + b.length, 0);
function stack(out, cols, top, bands) {
  for (const b of bands) { draw(out, cols, top, b); top += b.length; }
}

// the lusekofte "louse": three stitches, three, then a stem
const louse = chart(`
  XXX
  XXX
  .X.`);
const flecks = fn(12, 14, (x, y) => louse[y]?.[x] || louse[y - 7]?.[x - 6] || 0);
// roses framed by a lattice, with a small diamond where the lattice lines cross
const allOver = fn(28, 28, (x, y) => {
  const dx = Math.abs(x - 14), dy = Math.abs(y - 14), nx = 14 - dx, ny = 14 - dy;
  const nearX = Math.min(dx + ny, nx + dy);
  const r = rose(4, 0);
  return r[y - 6]?.[x - 6] || r[8 - Math.min(y, ny)]?.[8 - Math.min(x, nx)] || +(dx + dy === 14 && nearX > 4) || +(nearX === 3 || nearX === 0);
});

export const designs = {
  Nordic(cols, rows) {
    const out = new Uint8Array(cols * rows), h = depth(nordic);
    // centre the reindeer, then repeat the bands up and down
    const deerAt = depth(nordic.slice(0, nordic.indexOf(herd))) + herd.length / 2;
    let top = Math.round(rows / 2 - deerAt);
    while (top > 0) top -= h;
    for (; top < rows; top += h) stack(out, cols, top, nordic);
    return out;
  },
  Selbu(cols, rows) {
    const out = new Uint8Array(cols * rows);
    for (let top = Math.round(rows / 2 - 14) % 28 - 28; top < rows; top += 28) draw(out, cols, top, allOver);
    return out;
  },
  Flecks(cols, rows) {
    const out = new Uint8Array(cols * rows);
    for (let top = 0; top < rows; top += flecks.length) draw(out, cols, top, flecks);
    return out;
  },
};

const trim = [blank(3), dots, blank(2), zigzag, blank(2), heart, blank(3)];
export const trimRows = depth(trim);
// Bands above and below a picture.
export function drawTrim(out, cols, rows) {
  stack(out, cols, 0, trim);
  stack(out, cols, rows - trimRows, [...trim].reverse());
}
