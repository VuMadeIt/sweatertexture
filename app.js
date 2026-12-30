import { cellAverages, inkColours, inkMask, pickYarns } from "./cells.js";
import { knit, ROW } from "./knit.js";
import { designs, drawTrim, trimRows } from "./patterns.js";

const $ = (id) => document.getElementById(id);
const form = $("controls");
const LONG_SIDE = 3000; // exported pixels
const PREVIEW = 1600;
const SAMPLES = 4; // pixels sampled per stitch, per axis
const colourways = {
  Classic: ["#a3152a", "#f1eadb", "#1f4a38"],
  Spruce: ["#16402f", "#ece6d8", "#b3202c"],
  Fjord: ["#1d2d4a", "#ece8de", "#b23a36"],
  Fireside: ["#9b9c99", "#1f2126", "#a3152a"],
  Oat: ["#e6dcc6", "#a3152a", "#2f5a43"],
};
let picture = null; // the uploaded image; null while a built-in design is showing
let design = "Nordic";

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const yarn = () => ["bg", "motif", "accent"].map((id) => rgb($(id).value));
const say = (msg) => ($("status").textContent = msg);

function charted(plain = false) {
  const across = Number($("size").value);
  const [w, h] = picture ? [picture.naturalWidth || LONG_SIDE, picture.naturalHeight || LONG_SIDE] : [3, 2];
  const cols = Math.max(1, Math.round(across * Math.min(1, w / h)));
  const pictureRows = Math.max(1, Math.round((cols * h) / w / ROW));
  const trim = picture && $("trim").checked ? trimRows : 0;
  const rows = pictureRows + trim * 2;
  const [bg, motif, accent] = yarn();
  const ground = plain || $("ground").value === "knit" ? bg : null;
  const yarns = Array(cols * rows).fill(ground);
  if (plain) return { cols, rows, yarns };

  if (picture) {
    const small = document.createElement("canvas");
    small.width = cols * SAMPLES;
    small.height = pictureRows * SAMPLES;
    const g = small.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    g.drawImage(picture, 0, 0, small.width, small.height);
    const { data } = g.getImageData(0, 0, small.width, small.height);
    const threshold = 0.6 - Number($("detail").value);
    const cells = cellAverages(data, cols, pictureRows, SAMPLES);
    const ink = inkMask(cells, cols, pictureRows, threshold);
    const spots = cells.map((_, i) => i).filter((i) => ink[i]);
    const colours = form.elements.colours.value === "picture"
      ? pickYarns(inkColours(data, cells, ink, cols, pictureRows, SAMPLES, threshold), Number($("count").value))
      : spots.map(() => motif);
    spots.forEach((i, n) => (yarns[trim * cols + i] = colours[n]));
  }
  if (!picture || trim) {
    const pattern = picture ? new Uint8Array(cols * rows) : designs[design](cols, rows);
    if (picture) drawTrim(pattern, cols, rows);
    pattern.forEach((v, i) => v && (yarns[i] = v === 1 ? motif : accent));
  }
  return { cols, rows, yarns };
}

function draw(target, longSide, plain) {
  const chart = charted(plain);
  const px = longSide / Math.max(chart.cols, chart.rows * ROW);
  knit(target, chart, {
    px, width: Math.round(chart.cols * px), height: Math.round(chart.rows * ROW * px), fuzz: Number($("fuzz").value),
  });
  if (!plain && $("ground").value === "flat") {
    const g = target.getContext("2d");
    g.globalCompositeOperation = "destination-over";
    g.fillStyle = $("bg").value;
    g.fillRect(0, 0, target.width, target.height);
  }
}

function render(quick) {
  const twoColour = picture && form.elements.colours.value === "yarn";
  for (const el of document.querySelectorAll("[data-picture]")) el.hidden = !picture;
  $("count-row").hidden = !picture || twoColour;
  $("motif").closest("label").hidden = picture && !twoColour && !$("trim").checked;
  $("accent").closest("label").hidden = picture && !$("trim").checked;
  $("size-val").textContent = $("size").value;
  $("count-val").textContent = $("count").value;
  for (const b of $("designs").children) b.setAttribute("aria-pressed", String(!picture && b.value === design));
  for (const b of $("colourways").children)
    b.setAttribute("aria-pressed", String(colourways[b.value].join() === ["bg", "motif", "accent"].map((id) => $(id).value).join()));
  draw($("preview"), quick ? PREVIEW / 2 : PREVIEW);
}

let queued = false;
let quick = false; // half-size preview while a slider is moving
function schedule(dragging = false) {
  quick = dragging;
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    try { render(quick); } catch (e) { say(e.message); }
  });
}

async function open(file) {
  if (!file) return;
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    picture = img;
    say("");
    schedule();
  } catch {
    say("Couldn't read that image. Try a PNG or JPG.");
  }
  URL.revokeObjectURL(img.src);
}

function pngBlob(plain) {
  const full = document.createElement("canvas");
  draw(full, LONG_SIDE, plain);
  return new Promise((resolve, reject) => full.toBlob((b) => (b ? resolve(b) : reject(new Error("image too large"))), "image/png"));
}

async function download(name, plain) {
  try {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await pngBlob(plain));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    say(`Saved ${name}.`);
  } catch (e) {
    say(`Download failed (${e.message}).`);
  }
}

// Small knitted buttons and the banner come from the same wool as the artwork.
function swatch(canvas, make, colours, cols, rows, px) {
  const pattern = make(cols, rows);
  knit(canvas, { cols, rows, yarns: [...pattern].map((v) => colours[v]) },
    { px, width: Math.round(cols * px), height: Math.round(rows * ROW * px), fuzz: 0.5 });
}
function choices(box, names, make, pick) {
  for (const name of names) {
    const b = document.createElement("button");
    b.type = "button";
    b.value = name;
    const c = document.createElement("canvas");
    make(c, name);
    b.append(c, name);
    b.addEventListener("click", () => { pick(name); schedule(); });
    box.append(b);
  }
}

const letters = {
  S: ".XXX,X...,.XX.,...X,...X,XXX.", W: "X...X,X...X,X.X.X,X.X.X,XX.XX,X...X", E: "XXXX,X...,XXX.,X...,X...,XXXX",
  A: ".XX.,X..X,X..X,XXXX,X..X,X..X", T: "XXXXX,..X..,..X..,..X..,..X..,..X..", R: "XXX.,X..X,X..X,XXX.,X.X.,X..X",
  I: "X,X,X,X,X,X", F: "XXXX,X...,XXX.,X...,X...,X...", Y: "X...X,X...X,.X.X.,..X..,..X..,..X..",
};
function banner() {
  const px = Math.min(5.5, innerWidth / 108), dpr = Math.min(devicePixelRatio || 1, 2);
  const word = [..."SWEATERIFY"].map((l) => letters[l].split(","));
  // two stitches per stroke, so the name reads at banner size
  const lines = word[0].flatMap((_, y) => { const row = word.map((l) => l[y]).join(".").replace(/./g, "$&$&"); return [row, row]; });
  swatch($("banner"), (cols, rows) => {
    const out = new Uint8Array(cols * rows), left = Math.floor((cols - lines[0].length) / 2);
    for (let c = 0; c < cols; c++) {
      const d = Math.abs(c - Math.floor(cols / 2));
      if (d % 4 === 0) out[cols + c] = out[(rows - 2) * cols + c] = 1;
      if (c < left - 6 || c >= left + lines[0].length + 6) {
        // rows of small diamonds run up to the name on both sides
        for (let y = 5; y < 16; y++) {
          const k = Math.abs(((d + 7) % 14) - 7) + Math.abs(y - 10);
          out[y * cols + c] = +(k === 5 || k < 3);
        }
      }
    }
    lines.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === "X") out[(y + 4) * cols + left + x] = 1; }));
    return out;
  }, colourways.Classic.map(rgb), Math.ceil(innerWidth / px), 20, px * dpr);
}

try {
  banner();
  choices($("designs"), Object.keys(designs), (c, name) => {
    // show one whole repeat of each design
    const [cols, rows] = { Nordic: [62, 58], Selbu: [31, 29], Flecks: [31, 29] }[name];
    swatch(c, designs[name], colourways.Classic.map(rgb), cols, rows, 240 / cols);
  }, (name) => { design = name; picture = null; $("file").value = ""; });
  choices($("colourways"), Object.keys(colourways), (c, name) =>
    swatch(c, (cols, rows) => Uint8Array.from({ length: cols * rows }, (_, i) => (Math.floor(i / cols) < 3 ? 0 : Math.floor(i / cols) < 6 ? 1 : 2)),
      colourways[name].map(rgb), 7, 9, 14),
  (name) => ["bg", "motif", "accent"].forEach((id, i) => ($(id).value = colourways[name][i])));
} catch (e) {
  say(e.message);
}

let bannerWidth = innerWidth;
addEventListener("resize", () => { if (innerWidth !== bannerWidth) { bannerWidth = innerWidth; requestAnimationFrame(banner); } });
form.addEventListener("submit", (e) => e.preventDefault());
form.addEventListener("input", (e) => { if (e.target.id !== "file") schedule(e.target.type === "range" || e.target.type === "color"); });
form.addEventListener("change", (e) => { if (e.target.id !== "file") schedule(); });
$("file").addEventListener("change", () => open($("file").files[0]));
addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("dropping"); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("dropping"); });
addEventListener("drop", (e) => { e.preventDefault(); document.body.classList.remove("dropping"); open(e.dataTransfer.files[0]); });
addEventListener("paste", (e) => open([...e.clipboardData.files].find((f) => f.type.startsWith("image/"))));
$("download").addEventListener("click", () => download("sweaterify.png"));
$("download-bg").addEventListener("click", () => download("sweaterify-background.png", true));
$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob() })]);
    say("Copied to clipboard.");
  } catch (e) {
    say(`Copy failed (${e.message}). Use Download instead.`);
  }
});
schedule();
