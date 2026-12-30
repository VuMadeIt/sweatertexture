// Draws a chart (one yarn colour per stitch) as stockinette. Every pixel works out which plied yarn is on
// top, so stitches interlock and no two are alike. Lengths are in stitch widths unless noted.
export const ROW = 0.8; // row height ÷ stitch width

const VERT = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0, 1); }`;

const FRAG = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D chart;   // rgb = yarn, a = 0 where nothing is knitted
uniform vec2 grid;         // stitches, rows
uniform float px;          // pixels per stitch
uniform float height;      // canvas height, pixels
uniform float fuzz;        // 0..1
uniform int aa;            // samples per axis
out vec4 frag;
const float ROW = ${ROW.toFixed(2)};

float hash(ivec3 p) {
  uvec3 q = uvec3(p + 40000) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z) * 1597334673u;
  n ^= n >> 15; n *= 2246822519u; n ^= n >> 13;
  return float(n >> 8) / 16777216.0;
}
float noise(vec2 p, int seed) {
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(ivec3(i, seed)), hash(ivec3(i + ivec2(1, 0), seed)), f.x),
             mix(hash(ivec3(i + ivec2(0, 1), seed)), hash(ivec3(i + 1, seed)), f.x), f.y) * 2.0 - 1.0;
}
vec4 yarnAt(ivec2 s) {
  vec4 y = texelFetch(chart, clamp(s, ivec2(0), ivec2(grid) - 1), 0);
  return vec4(pow(y.rgb, vec3(2.2)), y.a);
}

// Colour of the wool itself: heathered along the row, plus streaks between fibres.
vec3 wool(vec3 c, vec2 along, ivec2 s, float strand) {
  float drift = noise(vec2(along.x * 0.35, float(s.y) * 0.9), 11) * 0.12 + noise(vec2(along.x * 1.7, float(s.y) * 3.1), 12) * 0.10;
  c *= 1.0 + drift * mix(1.0, 0.45, max(c.r, max(c.g, c.b)) * min(c.r, min(c.g, c.b))) + strand * 0.42; // pale wool shows less drift
  // heather: single fibres lean warm or cool
  c *= 1.0 + vec3(0.07, -0.01, -0.08) * noise(vec2(strand * 9.0 + along.x * 9.0, float(s.y) * 7.0), 13);
  // a little of the fibre is dyed lighter or darker, which shows most on dark wool
  return c + max(strand, 0.0) * 0.05;
}

vec4 shade(vec2 p, int pass) {
  // the cloth is never perfectly square: columns wander and rows ride up and down
  p.x += noise(p * vec2(0.13, 0.11), 1) * 0.22 + noise(p * vec2(0.8, 0.5), 2) * 0.09;
  p.y += noise(p * vec2(0.09, 0.15), 3) * 0.20 + noise(p * vec2(0.45, 0.9), 4) * 0.08;

  // each sample sees slightly different fibres, which softens the yarn like real wool
  float soft = 0.012 + 0.03 * fuzz;
  p += vec2(noise(p * 24.0, 200 + pass), noise(p * 24.0, 220 + pass)) * soft;

  ivec2 home = ivec2(floor(p.x), floor(p.y / ROW));
  float side0 = fract(p.x) < 0.5 ? -1.0 : 1.0;
  float best = -1.0, second = -1.0;
  vec3 col = vec3(0), n = vec3(0, 0, 1);

  for (int dy = -1; dy <= 1; dy++) for (int k = 0; k < 3; k++) {
    // own two legs, then the nearest leg of the neighbouring column
    ivec2 s = home + ivec2(k == 2 ? int(side0) : 0, dy);
    float side = k == 2 ? -side0 : (k == 0 ? -1.0 : 1.0);
    vec4 yarn = yarnAt(s);
    if (yarn.a < 0.5) continue;
    int leg = side < 0.0 ? 20 : 30;
    float j1 = hash(ivec3(s, leg)) - 0.5, j2 = hash(ivec3(s, leg + 1)) - 0.5, j3 = hash(ivec3(s, leg + 2)) - 0.5;
    float tension = (hash(ivec3(s.y, 0, 40)) - 0.5) * 0.05;

    vec2 mid = vec2(float(s.x) + 0.5 + side * 0.245 + j1 * 0.05, (float(s.y) + 0.5 + j2 * 0.18) * ROW);
    float a = side * (0.37 + j3 * 0.30);
    vec2 axis = vec2(-sin(a), cos(a));           // runs down towards the point of the V
    vec2 d = p - mid;
    float t = dot(d, axis) / (0.74 + j2 * 0.08); // -1 top, 1 point
    if (abs(t) > 1.0) continue;
    float l = dot(d, vec2(axis.y, -axis.x));
    l += side * 0.06 * (1.0 - t * t);            // legs bow outwards
    float w = (0.246 + tension + j1 * 0.045) * pow(max(1.0 - pow(abs(t), 2.6), 0.0), 0.5) * (1.0 - 0.10 * t);
    // frayed outline
    w *= 1.0 + noise(vec2(t * 16.0, l * 20.0) + vec2(s) * 7.3, leg) * (0.04 + 0.08 * fuzz);
    float x = l / max(w, 1e-3);
    if (abs(x) >= 1.0) continue;
    float round_ = sqrt(1.0 - x * x);
    float h = 0.30 + round_ * w + t * 0.10;      // the point sits over the row below
    if (h <= best) { second = max(second, h); continue; }
    second = best; best = h;

    // plies wind round the yarn in the same direction on both legs
    float around = asin(x);
    float ph = t * 3.6 + around * 1.15 + j1 * 5.0;
    float ply = 0.5 - 0.5 * cos(ph * 2.0);
    float plySlope = sin(ph * 2.0);
    // fibres lie along the plies: coarse locks, then single hairs
    vec2 fibre = vec2(ph * 6.0 + t * 1.5, t * 1.2 - around * 0.4) + vec2(s) * 3.7;
    float strand = noise(fibre, leg + 3) * 0.40 + noise(fibre * vec2(2.7, 1.9), leg + 4) * 0.38
                 + noise(fibre * vec2(6.5, 3.1), leg + 5) * 0.42;

    float nx = x * 0.95 - plySlope * 0.17 + strand * 0.42;
    vec2 across = vec2(axis.y, -axis.x);
    vec2 nn = across * nx + axis * (t * 0.35 - plySlope * 0.12);
    n = normalize(vec3(nn, 0.35 + round_ * 0.75));
    float groove = mix(0.66, 1.0, smoothstep(0.0, 0.6, ply));
    float edge = mix(0.10, 1.0, smoothstep(0.0, 0.95, round_));
    float tuck = mix(1.0, 0.45, smoothstep(-0.3, -1.0, t));  // the top disappears behind the next row
    col = wool(yarn.rgb, vec2(p.x, 0), s, strand);
    float occ = groove * edge * tuck * (1.0 + j2 * 0.20 + (hash(ivec3(s, leg + 6)) - 0.5) * 0.30);
    vec3 L = normalize(vec3(-0.45, -0.62, 0.75));
    float diff = max(dot(n, L) * 0.75 + 0.25, 0.0);
    float lum = (0.28 + 1.20 * diff) * occ;
    // light bounces between fibres, so shadows go deeper in colour rather than grey
    col = pow(max(col, 0.0), vec3(1.0 + (1.0 - min(lum, 1.0)) * 0.45)) * lum;
    col += pow(1.0 - n.z, 3.0) * 0.05 * occ;
  }

  vec4 yarn = yarnAt(home);
  if (best < 0.0) {
    if (yarn.a < 0.5) return vec4(0);
    return vec4(pow(yarn.rgb, vec3(1.5)) * 0.05, 1);
  }
  return vec4(col, 1);
}

// Loose fibres: short curved hairs that ignore the stitch they came from.
vec4 hairs(vec2 p, vec4 base) {
  for (int layer = 0; layer < 4; layer++) {
    float cell = layer < 2 ? 0.34 + 0.13 * float(layer) : 0.6 + 0.45 * float(layer - 2);
    if (cell * px < 7.0) continue;               // too short to see at this size
    ivec2 g = ivec2(floor(p / cell));
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      ivec3 id = ivec3(g + ivec2(x, y), 60 + layer * 10);
      if (hash(id) > fuzz * (layer < 2 ? 1.3 : 0.8)) continue;
      vec2 o = (vec2(id.xy) + vec2(hash(id + ivec3(0, 0, 1)), hash(id + ivec3(0, 0, 2)))) * cell;
      vec4 yarn = yarnAt(ivec2(floor(o.x), floor(o.y / ROW)));
      if (yarn.a < 0.5) continue;
      float a = hash(id + ivec3(0, 0, 3)) * 6.2832, bend = (hash(id + ivec3(0, 0, 4)) - 0.5) * 2.4;
      vec2 d = mat2(cos(a), sin(a), -sin(a), cos(a)) * (p - o);
      float len = cell * (0.35 + 0.5 * hash(id + ivec3(0, 0, 5)));
      float dist = abs(d.y - bend * d.x * d.x) / sqrt(1.0 + 4.0 * bend * bend * d.x * d.x);
      float r = max(0.011, 0.75 / px);
      float k = smoothstep(r, 0.0, dist) * smoothstep(len, len * 0.5, abs(d.x)) * 0.42 * min(1.0, 0.015 * px + 0.12);
      base = mix(base, vec4(yarn.rgb * (0.75 + 0.45 * hash(id + ivec3(0, 0, 6))) + 0.02, 1), k);
    }
  }
  return base;
}

void main() {
  vec2 o = vec2(gl_FragCoord.x, height - gl_FragCoord.y) - 0.5;
  vec4 sum = vec4(0);
  for (int y = 0; y < aa; y++) for (int x = 0; x < aa; x++) {
    vec2 p = (o + (vec2(x, y) + 0.5) / float(aa)) / px;
    vec4 c = shade(p, y * aa + x);
    sum += vec4(c.rgb * c.a, c.a);
  }
  sum /= float(aa * aa);
  vec2 q = (o + 0.5) / px;
  sum.rgb /= max(sum.a, 1e-4);
  sum = hairs(q, sum);
  sum.rgb *= 1.0 + noise(q * vec2(0.035, 0.028), 90) * 0.07; // the cloth does not lie perfectly flat
  frag = vec4(pow(clamp(sum.rgb, 0.0, 1.0), vec3(1.0 / 2.2)) * sum.a, sum.a);
}`;

let shared;
function context() {
  if (shared && !shared.gl.isContextLost()) return shared;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false });
  if (!gl) throw new Error("This browser can't use WebGL 2, which draws the wool.");
  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(program, s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  const at = (name) => gl.getUniformLocation(program, name);
  return (shared = { canvas, gl, at });
}

// chart: { cols, rows, yarns: (null | [r, g, b])[] }. Draws onto `target`, `px` pixels per stitch.
export function knit(target, chart, { px, width, height, fuzz = 0.5 }) {
  const { canvas, gl, at } = context();
  const data = new Uint8Array(chart.cols * chart.rows * 4);
  chart.yarns.forEach((y, i) => y && data.set([...y, 255], i * 4));
  canvas.width = target.width = width;
  canvas.height = target.height = height;
  gl.viewport(0, 0, width, height);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, chart.cols, chart.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.uniform2f(at("grid"), chart.cols, chart.rows);
  gl.uniform1f(at("px"), px);
  gl.uniform1f(at("height"), height);
  gl.uniform1f(at("fuzz"), fuzz);
  gl.uniform1i(at("aa"), px < 12 ? 4 : px < 28 ? 3 : 2);
  // strips keep each draw short, so slow GPUs don't reset the page
  gl.enable(gl.SCISSOR_TEST);
  for (let y = 0; y < height; y += 256) {
    gl.scissor(0, y, width, 256);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.flush();
  }
  target.getContext("2d").drawImage(canvas, 0, 0);
}
