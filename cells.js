// Average RGBA per grid square from an image sampled at (cols*k) x (rows*k); colour is alpha-weighted.
export function cellAverages(data, cols, rows, k) {
  const w = cols * k;
  const out = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      let R = 0, G = 0, B = 0, A = 0;
      for (let y = r * k; y < (r + 1) * k; y++)
        for (let x = c * k; x < (c + 1) * k; x++) {
          const i = (y * w + x) * 4;
          const a = data[i + 3];
          R += data[i] * a; G += data[i + 1] * a; B += data[i + 2] * a; A += a;
        }
      out.push(A ? [R / A, G / A, B / A, A / (k * k)] : [0, 0, 0, 0]);
    }
  return out;
}

function cornerColour(cells, cols, rows) {
  const corners = [0, cols - 1, (rows - 1) * cols, rows * cols - 1].map((i) => cells[i]);
  return [0, 1, 2, 3].map((j) => corners.reduce((s, p) => s + p[j], 0) / 4);
}
const differs = (p, bg, threshold) =>
  p[3] >= 128 && (bg[3] < 128 || Math.hypot(p[0] - bg[0], p[1] - bg[1], p[2] - bg[2]) / 441.7 > threshold);

// A square is part of the design when it's opaque and differs enough from the background (the corner squares).
export function inkMask(cells, cols, rows, threshold) {
  const bg = cornerColour(cells, cols, rows);
  return cells.map((p) => differs(p, bg, threshold));
}

// A true picture colour for each design square. Averages mix neighbours at the edges, which no yarn matches.
export function inkColours(data, cells, ink, cols, rows, k, threshold) {
  const bg = cornerColour(cells, cols, rows);
  return cells.flatMap((avg, i) => {
    if (!ink[i]) return [];
    const top = Math.floor(i / cols) * k, left = (i % cols) * k;
    const samples = [];
    for (let y = top; y < top + k; y++)
      for (let x = left; x < left + k; x++) {
        const at = (y * cols * k + x) * 4, p = [...data.slice(at, at + 4)];
        if (differs(p, bg, threshold)) samples.push(p);
      }
    if (!samples.length) return [avg.slice(0, 3)];
    const mean = [0, 1, 2].map((j) => samples.reduce((s, p) => s + p[j], 0) / samples.length);
    const gap = (p) => Math.hypot(p[0] - mean[0], p[1] - mean[1], p[2] - mean[2]);
    return [samples.reduce((best, p) => (gap(p) < gap(best) ? p : best)).slice(0, 3)];
  });
}

// Real sweaters use a handful of yarns, so reduce the picture's stitches to `count` colours (k-means).
export function pickYarns(colours, count) {
  if (!colours.length) return [];
  const dist = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const nearest = (p, yarns) => yarns.reduce((best, y, i) => (dist(p, y) < dist(p, yarns[best]) ? i : best), 0);
  const mean = (list) => [0, 1, 2].map((j) => list.reduce((s, p) => s + p[j], 0) / list.length);
  // start from the average, then keep adding the colour least like the yarns so far
  let yarns = [mean(colours)];
  while (yarns.length < count) {
    const gaps = colours.map((p) => dist(p, yarns[nearest(p, yarns)]));
    const far = gaps.reduce((best, g, i) => (g > gaps[best] ? i : best), 0);
    if (gaps[far] < 1) break;
    yarns.push(colours[far].slice(0, 3));
  }
  for (let pass = 0; pass < 8; pass++) {
    const groups = yarns.map(() => []);
    for (const p of colours) groups[nearest(p, yarns)].push(p);
    yarns = yarns.map((y, i) => (groups[i].length ? mean(groups[i]) : y));
  }
  return colours.map((p) => yarns[nearest(p, yarns)]);
}
