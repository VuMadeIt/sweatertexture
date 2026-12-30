import { test } from "node:test";
import assert from "node:assert/strict";
import { cellAverages, inkColours, inkMask, pickYarns } from "./cells.js";
import { designs, drawTrim, trimRows } from "./patterns.js";

// 3x3 grid, 2px per square, pixel colour chosen by which square it's in
function image(px) {
  const d = new Uint8ClampedArray(6 * 6 * 4);
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < 6; x++) d.set(px(Math.floor(x / 2), Math.floor(y / 2), x), (y * 6 + x) * 4);
  return d;
}

test("only the square that differs from a white background is ink", () => {
  const cells = cellAverages(image((c, r) => (c === 1 && r === 1 ? [200, 0, 0, 255] : [255, 255, 255, 255])), 3, 3, 2);
  assert.deepEqual(inkMask(cells, 3, 3, 0.25), [false, false, false, false, true, false, false, false, false]);
});

test("transparent background: any mostly-opaque square is ink, colour ignores transparent pixels", () => {
  const cells = cellAverages(image((c, r, x) => (c === 1 && r === 1 ? (x % 2 ? [0, 0, 0, 0] : [0, 0, 255, 255]) : [0, 0, 0, 0])), 3, 3, 2);
  assert.deepEqual(cells[4], [0, 0, 255, 127.5]);
  assert.equal(inkMask(cells, 3, 3, 0.25)[4], false); // half-covered square is below the 50% cut
  cells[4][3] = 255;
  assert.deepEqual(inkMask(cells, 3, 3, 0.25), [false, false, false, false, true, false, false, false, false]);
});

test("pickYarns keeps distinct colours and merges near-identical ones", () => {
  const out = pickYarns([[250, 0, 0], [246, 0, 0], [0, 0, 250], [0, 0, 246]], 2);
  assert.deepEqual(out, [[248, 0, 0], [248, 0, 0], [0, 0, 248], [0, 0, 248]]);
  assert.equal(new Set(pickYarns([[9, 9, 9], [9, 9, 9]], 5).map(String)).size, 1);
  assert.deepEqual(pickYarns([], 4), []);
});

test("designs are symmetric about the centre stitch and never overrun the chart", () => {
  for (const make of Object.values(designs)) {
    const cols = 61, rows = 50, out = make(cols, rows);
    assert.equal(out.length, cols * rows);
    assert.ok(out.some((v) => v));
  }
  const row = designs.Nordic(61, 50).slice(25 * 61, 26 * 61);
  assert.deepEqual([...row], [...row].reverse());
});

test("trim only touches the top and bottom bands", () => {
  const cols = 24, rows = trimRows * 2 + 5, out = new Uint8Array(cols * rows);
  drawTrim(out, cols, rows);
  assert.ok(out.slice(0, trimRows * cols).some((v) => v));
  assert.ok(out.slice(trimRows * cols, (trimRows + 5) * cols).every((v) => v === 0));
});

test("an edge square takes the design's own colour, not a blend with the background", () => {
  const data = image((c, r, x) => (c === 1 && r === 1 && x % 2 ? [200, 0, 0, 255] : [255, 255, 255, 255]));
  const cells = cellAverages(data, 3, 3, 2), ink = inkMask(cells, 3, 3, 0.25);
  assert.equal(ink[4], true);
  assert.deepEqual(inkColours(data, cells, ink, 3, 3, 2, 0.25), [[200, 0, 0]]);
});
