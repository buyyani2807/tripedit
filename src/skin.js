/* ---------- pro photo clean-up: skin smoothing, face finishing and noise cleanup ----------
   All on this device. Like the other edits these are small recipes in it.edit (skin, fin, nr), applied to a copy by editPipeline.
   Skin and face work is worked out on a small copy and applied to the full photo as smooth maps, so pores and hair stay sharp
   and a 12 MP save needs little extra memory. */

/* mean over a (2r+1) square; the window shrinks at the borders. Returns a new array. */
function boxMean(a, w, h, r) {
  if (r < 1) return a.slice();
  const t = new Float32Array(w * h), o = new Float32Array(w * h), cs = new Float64Array(w);
  for (let y = 0; y < h; y++) {
    const q = y * w; let s = 0, n = 0; for (let x = 0; x < Math.min(r, w); x++) { s += a[q + x]; n++; }
    for (let x = 0; x < w; x++) { if (x + r < w) { s += a[q + x + r]; n++; } if (x - r > 0) { s -= a[q + x - r - 1]; n--; } t[q + x] = s / n; }
  }
  let n = 0; for (let y = 0; y < Math.min(r, h); y++) { for (let x = 0; x < w; x++) cs[x] += t[y * w + x]; n++; }
  for (let y = 0; y < h; y++) {
    if (y + r < h) { const q = (y + r) * w; for (let x = 0; x < w; x++) cs[x] += t[q + x]; n++; }
    if (y - r > 0) { const q = (y - r - 1) * w; for (let x = 0; x < w; x++) cs[x] -= t[q + x]; n--; }
    const q = y * w; for (let x = 0; x < w; x++) o[q + x] = cs[x] / n;
  }
  return o;
}
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/* a photo as brightness and two colour channels, all 0..1 (colour centred on 0) */
function yccOf(d, n) {
  const Y = new Float32Array(n), B = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) { const r = d[j], g = d[j + 1], b = d[j + 2], y = 0.299 * r + 0.587 * g + 0.114 * b; Y[i] = y / 255; B[i] = (b - y) * 0.564 / 255; R[i] = (r - y) * 0.713 / 255; }
  return [Y, B, R];
}
/* the editor redraws on every slider move: a slow step is kept while nothing that comes before it has changed */
const KEEP = {};
function keepPass(slot, key, c, fn) {
  if (!key) { fn(c); return; }
  const k = KEEP[slot];
  if (k?.key === key) { c.getContext('2d').drawImage(k.c, 0, 0); return; }
  fn(c); const o = canvasOf(c.width, c.height); o.getContext('2d').drawImage(c, 0, 0); KEEP[slot] = { key, c: o };
}

/* ----- what is skin: the on-device people model says roughly where, the person's own skin colour and the face outline say exactly ----- */
const SKIN_N = 128;
const skinOn = s => !!s && !!(s.fine || s.med || s.big || s.even || s.warm || s.bright);
const finOn = f => !!f && !!(f.spots || f.shine || f.under || f.sculpt || f.blush || f.lips || f.brows);
const nrOn = n => !!n && !!(n.lum || n.col || n.sharp);
/* the model's skin area as a small 16-level square map in a string, so it saves with the project */
async function findSkinMap(c) {
  const seg = await peopleSegmenter(), r = seg.segment(c), ms = r.confidenceMasks, w = ms[0].width, h = ms[0].height, body = ms[2].getAsFloat32Array(), face = ms[3].getAsFloat32Array();
  let s = '', sum = 0;
  for (let y = 0; y < SKIN_N; y++) for (let x = 0; x < SKIN_N; x++) {
    const x0 = Math.floor(x * w / SKIN_N), x1 = Math.max(x0 + 1, Math.floor((x + 1) * w / SKIN_N)), y0 = Math.floor(y * h / SKIN_N), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / SKIN_N));
    let v = 0, n = 0; for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { v += body[yy * w + xx] + face[yy * w + xx]; n++; }
    v = Math.round(clamp(v / n, 0, 1) * 15); sum += v; s += v.toString(16);
  }
  ms.forEach(m => m.close()); return sum ? s : '';
}
/* the crop or turn changed: mv maps old points to new ones (always a straight-line map). Parts the old crop left out count as "ask the colour" */
function moveSkinMap(s, mv) {
  const [ox, oy] = mv([0, 0]), [ax, ay] = mv([1, 0]), [bx, by] = mv([0, 1]), a = ax - ox, b = bx - ox, c = ay - oy, d = by - oy, det = a * d - b * c; if (!det) return s;
  let o = '';
  for (let y = 0; y < SKIN_N; y++) for (let x = 0; x < SKIN_N; x++) { const u = (x + 0.5) / SKIN_N - ox, v = (y + 0.5) / SKIN_N - oy, p = Math.floor((d * u - b * v) / det * SKIN_N), q = Math.floor((a * v - c * u) / det * SKIN_N); o += p < 0 || q < 0 || p >= SKIN_N || q >= SKIN_N ? 'f' : s[q * SKIN_N + p]; }
  return o;
}
function skinMapCanvas(s) {
  const c = canvasOf(SKIN_N, SKIN_N), x = c.getContext('2d'), im = x.createImageData(SKIN_N, SKIN_N);
  for (let i = 0; i < s.length; i++) { im.data[i * 4] = parseInt(s[i], 16) * 17; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); return c;
}
/* soft outline mask (0..1) of closed shapes given in fractions of W×H, drawn into a w×h box whose top left is at x0,y0 and whose scale is k */
function shapeMask(w, h, blur, draw) {
  const m = canvasOf(w, h), x = m.getContext('2d', { willReadFrequently: true }); x.fillStyle = x.strokeStyle = '#fff'; x.lineJoin = x.lineCap = 'round'; draw(x);
  const d = x.getImageData(0, 0, w, h).data, a = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
  return blur >= 1 ? boxMean(boxMean(a, w, h, Math.round(blur)), w, h, Math.round(blur)) : a;
}
function tracePoly(x, pts, map, grow) { x.beginPath(); pts.forEach((p, i) => { const [a, b] = map(p); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.closePath(); x.fill(); if (grow) { x.lineWidth = grow; x.stroke(); } }
const faceW = (f, W, H) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [u, v] of f.o) { a = Math.min(a, u * W); b = Math.max(b, u * W); c = Math.min(c, v * H); d = Math.max(d, v * H); } return Math.sqrt((b - a) * (d - c)); };
const FEATS = [['l', 0.05], ['r', 0.05], ['lo', 0.02], ['bl', 0.03], ['br', 0.03], ['nb', 0.03]]; // eyes, lips, brows, nostrils: never smoothed
const median = a => { a.sort((p, q) => p - q); return a.length ? a[a.length >> 1] : 0; };
/* middle skin brightness and colour inside a mask */
function skinRef(Y, B, R, m) {
  const y = [], b = [], r = [], st = Math.max(1, Math.floor(Y.length / 20000));
  for (let i = 0; i < Y.length; i += st) if (m[i] > 0.6 && Y[i] > 0.05 && Y[i] < 0.97) { y.push(Y[i]); b.push(B[i]); r.push(R[i]); }
  return y.length > 20 ? { y: median(y), b: median(b), r: median(r) } : null;
}
/* how much a pixel looks like that skin; colour is compared at the same brightness, so shaded and sunlit skin both count */
function skinLike(Y, B, R, i, ref, tol) { const k = clamp(ref.y / Math.max(0.04, Y[i]), 0.55, 1.9), db = B[i] * k - ref.b, dr = R[i] * k - ref.r; return 1 - sstep(0.7, 1.5, Math.sqrt(db * db + dr * dr) / tol); }
const SKIN_ANY = { y: 0.55, b: -0.075, r: 0.085 };
function skinMaskOf(Y, B, R, w, h, faces, map, range) {
  const n = w * h, fs = faces.filter(f => f.o?.length), out = new Float32Array(n), tol = (fs.length ? 0.03 : 0.045) + 0.06 * range, sc = fs.length ? median(fs.map(f => faceW(f, w, h))) : 0.22 * Math.max(w, h);
  const at = p => [p[0] * w, p[1] * h], face = fs.length ? shapeMask(w, h, sc * 0.02, x => fs.forEach(f => tracePoly(x, f.o, at))) : null;
  const refs = fs.map(f => { const one = shapeMask(w, h, 0, x => { tracePoly(x, f.o, at); x.globalCompositeOperation = 'destination-out'; for (const [k, g] of FEATS) if (f[k]) tracePoly(x, f[k], at, g * sc); }); return skinRef(Y, B, R, one); }).filter(Boolean);
  if (!refs.length) refs.push(SKIN_ANY);
  let area = null;
  if (map) { const t = canvasOf(w, h), x = t.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(skinMapCanvas(map), 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data; area = new Float32Array(n); for (let i = 0; i < n; i++) area[i] = sstep(0.15, 0.55, d[i * 4] / 255); }
  const cen = fs.map(f => { let x = 0, y = 0; for (const p of f.o) { x += p[0] * w; y += p[1] * h; } return [x / f.o.length, y / f.o.length]; });
  for (let i = 0; i < n; i++) {
    let a = 1; if (area) a = face ? Math.max(area[i], face[i]) : area[i];
    else if (fs.length) { const x = i % w, y = (i / w) | 0; let q = 1e9; for (const [u, v] of cen) q = Math.min(q, Math.hypot(u - x, v - y)); a = Math.max(face[i], 1 - sstep(1.6, 3.2, q / sc)); } // no model: only near the faces, so sand and wood stay as they are
    if (a <= 0) continue; let s = 0; for (const r of refs) s = Math.max(s, skinLike(Y, B, R, i, r, area ? tol * (1 + 0.8 * area[i]) : tol)); out[i] = a * s;
  }
  // spots and shine aren't skin-coloured themselves, so small holes are closed
  const r = Math.max(1, Math.round(sc * 0.02)), bl = boxMean(out, w, h, r); for (let i = 0; i < n; i++) bl[i] = sstep(0.3, 0.75, bl[i]);
  if (fs.length) { const ft = shapeMask(w, h, sc * 0.012, x => fs.forEach(f => { for (const [k, g] of FEATS) if (f[k]) tracePoly(x, f[k], at, g * sc); })); for (let i = 0; i < n; i++) bl[i] *= 1 - ft[i]; }
  return { m: boxMean(bl, w, h, 1), sc };
}

/* ----- skin smoothing: fine, medium and large texture are turned down separately, only on skin, and edges are left alone ----- */
const SKIN_LOOKS = {
  none: ['Off', {}],
  light: ['Light', { fine: 0.1, med: 0.45, big: 0.25, even: 0.2 }],
  natural: ['Natural', { fine: 0.25, med: 0.8, big: 0.5, even: 0.4 }],
  smooth: ['Smooth', { fine: 0.5, med: 0.9, big: 0.65, even: 0.5 }],
  glam: ['Glam', { fine: 0.75, med: 1, big: 0.85, even: 0.65, bright: 0.25, warm: 0.15 }],
};
/* edge-keeping blur as a local straight line: result = A × brightness + B */
function guidedAB(Y, w, h, r, eps) {
  const n = w * h, mY = boxMean(Y, w, h, r), q = new Float32Array(n); for (let i = 0; i < n; i++) q[i] = Y[i] * Y[i]; const mQ = boxMean(q, w, h, r), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = Math.max(0, mQ[i] - mY[i] * mY[i]), a = v / (v + eps); A[i] = a; B[i] = mY[i] * (1 - a); }
  return [boxMean(A, w, h, r), boxMean(B, w, h, r)];
}
const SKIN_WORK = 1024;
/* runs fn on horizontal bands of a big canvas, so only a slice of the full photo is in memory at a time.
   Each pixel gets the small maps blended between their nearest points. */
function applyMaps(c, bx, by, bw, bh, maps, mw, mh, gate, fn) {
  const x = c.getContext('2d', { willReadFrequently: true }), BAND = 256, v = new Float32Array(maps.length), K = maps.length;
  for (let y0 = 0; y0 < bh; y0 += BAND) {
    const h = Math.min(BAND, bh - y0), im = x.getImageData(bx, by + y0, bw, h), d = im.data;
    for (let y = 0; y < h; y++) {
      const fy = clamp((y0 + y + 0.5) * mh / bh - 0.5, 0, mh - 1), v0 = Math.floor(fy), v1 = Math.min(mh - 1, v0 + 1), ty = fy - v0;
      for (let xx = 0; xx < bw; xx++) {
        const fx = clamp((xx + 0.5) * mw / bw - 0.5, 0, mw - 1), u0 = Math.floor(fx), u1 = Math.min(mw - 1, u0 + 1), tx = fx - u0, a = v0 * mw + u0, b = v0 * mw + u1, e = v1 * mw + u0, f = v1 * mw + u1;
        if (!gate[a] && !gate[b] && !gate[e] && !gate[f]) continue;
        const wa = (1 - tx) * (1 - ty), wb = tx * (1 - ty), we = (1 - tx) * ty, wf = tx * ty;
        for (let k = 0; k < K; k++) { const m = maps[k]; v[k] = m[a] * wa + m[b] * wb + m[e] * we + m[f] * wf; }
        fn(d, (y * bw + xx) * 4, v);
      }
    }
    x.putImageData(im, bx, by + y0);
  }
}
let SKIN_LAST = null; // the last skin area, for "Show skin area"
function skinPass(c, s, faces, map) {
  const sm = scaled(c, SKIN_WORK), w = sm.width, h = sm.height, n = w * h, [, im] = px(sm), [Y, B, R] = yccOf(im.data, n), { m, sc } = skinMaskOf(Y, B, R, w, h, faces || [], map, s.range ?? 0.5);
  SKIN_LAST = { m, w, h };
  const f = s.fine || 0, md = s.med || 0, L = s.big || 0, rad = k => Math.max(1, Math.round(sc * k));
  const G = [guidedAB(Y, w, h, rad(0.009), 0.0018), guidedAB(Y, w, h, rad(0.024), 0.0034), guidedAB(Y, w, h, rad(0.055), 0.005)], wt = [f - md, md - L, L];
  const P = new Float32Array(n), Q = new Float32Array(n); for (let i = 0; i < n; i++) { let p = 1 - f, q = 0; for (let k = 0; k < 3; k++) { p += wt[k] * G[k][0][i]; q += wt[k] * G[k][1][i]; } P[i] = p; Q[i] = q; }
  // the skin's own average colour around each point, for evening out red patches
  const rc = rad(0.13), mm = boxMean(m, w, h, rc), avg = a => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = a[i] * m[i]; const o = boxMean(t, w, h, rc); for (let i = 0; i < n; i++) o[i] = mm[i] > 0.01 ? o[i] / mm[i] : a[i]; return o; };
  const ev = (s.even || 0) * 0.8, wm = (s.warm || 0), br = (s.bright || 0) * 0.32, maps = ev ? [m, P, Q, avg(B), avg(R)] : [m, P, Q];
  applyMaps(c, 0, 0, c.width, c.height, maps, w, h, m, (d, j, v) => {
    const a = v[0]; if (a <= 0.003) return; const r = d[j], g = d[j + 1], b = d[j + 2], y = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    let y2 = v[1] * y + v[2]; y2 += br * y2 * (1 - y2); let cb = (b / 255 - y) * 0.564, cr = (r / 255 - y) * 0.713;
    if (ev) { cb += (v[3] - cb) * ev; cr += (v[4] - cr) * ev; } cb -= wm * 0.022; cr += wm * 0.014;
    const R2 = (y2 + cr * 1.402) * 255, B2 = (y2 + cb * 1.772) * 255, G2 = (y2 * 255 - 0.299 * R2 - 0.114 * B2) / 0.587;
    d[j] = r + (R2 - r) * a; d[j + 1] = g + (G2 - g) * a; d[j + 2] = b + (B2 - b) * a;
  });
}
/* everything but the skin area goes dark blue, to check what will be smoothed */
function paintSkinArea(c) {
  if (!SKIN_LAST) return; const { m, w, h } = SKIN_LAST, t = canvasOf(w, h), x = t.getContext('2d'), im = x.createImageData(w, h);
  for (let i = 0; i < m.length; i++) { im.data[i * 4] = 12; im.data[i * 4 + 1] = 16; im.data[i * 4 + 2] = 40; im.data[i * 4 + 3] = (1 - m[i]) * 215; } x.putImageData(im, 0, 0);
  const cx = c.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(t, 0, 0, c.width, c.height);
}

/* ----- face finishing: each step is a soft map of light and colour laid over the face, placed by its landmarks ----- */
const LM_FIN = {
  o: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109],
  lo: [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185],
  bl: [70, 63, 105, 66, 107, 55, 65, 52, 53, 46], br: [300, 293, 334, 296, 336, 285, 295, 282, 283, 276],
  nb: [98, 97, 2, 326, 327, 294, 278, 294, 327, 326, 2, 97, 98, 64, 48, 64], // under the nose
  ul: [33, 7, 163, 144, 145, 153, 154, 155, 121, 120, 119, 118, 117, 111], ur: [263, 249, 390, 373, 374, 380, 381, 382, 350, 349, 348, 347, 346, 340],
  // forehead, nose bridge top, nose tip, chin, cheekbones (in, out), cheek apples, cheek hollows (ear, mouth)
  p: [151, 6, 4, 199, 117, 116, 346, 345, 50, 280, 132, 207, 361, 427],
};
const FIN_LOOKS = {
  none: ['Off', {}],
  natural: ['Natural', { spots: 0.5, shine: 0.4, under: 0.45 }],
  matte: ['Matte', { spots: 0.6, shine: 0.9, under: 0.5, sculpt: 0.2 }],
  groomed: ['Groomed', { spots: 0.65, shine: 0.6, under: 0.55, sculpt: 0.35, brows: 0.4 }],
  fresh: ['Fresh', { spots: 0.6, shine: 0.3, under: 0.6, sculpt: 0.3, blush: 0.4, lips: 0.25 }],
  wedding: ['Wedding', { spots: 0.8, shine: 0.65, under: 0.7, sculpt: 0.55, blush: 0.5, lips: 0.6, brows: 0.4 }],
};
const LIP_COLORS = { rose: ['Rose', '#c2566b', 0.004, 0.05, -0.02], coral: ['Coral', '#dd6a50', -0.03, 0.055, 0], berry: ['Berry', '#8e2f4f', 0.022, 0.06, -0.06], nude: ['Nude', '#b57a68', -0.012, 0.016, 0.005] };
function finishPass(c, fin, faces) {
  for (const f of faces || []) if (f.o?.length && f.p?.length) finishFace(c, fin, f);
}
function finishFace(c, fin, f) {
  const W = c.width, H = c.height; let x0 = W, y0 = H, x1 = 0, y1 = 0; for (const [u, v] of f.o) { x0 = Math.min(x0, u * W); y0 = Math.min(y0, v * H); x1 = Math.max(x1, u * W); y1 = Math.max(y1, v * H); }
  const pad = (x1 - x0) * 0.08; x0 = Math.max(0, Math.floor(x0 - pad)); y0 = Math.max(0, Math.floor(y0 - pad)); x1 = Math.min(W, Math.ceil(x1 + pad)); y1 = Math.min(H, Math.ceil(y1 + pad));
  const bw = x1 - x0, bh = y1 - y0; if (bw < 24 || bh < 24) return;
  const k = Math.min(1, 480 / Math.max(bw, bh)), sm = canvasOf(bw * k, bh * k), sx = sm.getContext('2d', { willReadFrequently: true }); sx.imageSmoothingQuality = 'high'; sx.drawImage(c, x0, y0, bw, bh, 0, 0, sm.width, sm.height);
  const w = sm.width, h = sm.height, n = w * h, [Y, B, R] = yccOf(sx.getImageData(0, 0, w, h).data, n), at = ([u, v]) => [(u * W - x0) * w / bw, (v * H - y0) * h / bh], S0 = faceW(f, W, H) * w / bw;
  const feats = shapeMask(w, h, S0 * 0.012, x => { for (const [q, g] of FEATS) if (f[q]) tracePoly(x, f[q], at, g * S0); }), oval = shapeMask(w, h, S0 * 0.03, x => tracePoly(x, f.o, at)), hard = new Float32Array(n);
  for (let i = 0; i < n; i++) hard[i] = oval[i] > 0.9 && feats[i] < 0.05 ? 1 : 0;
  const ref = skinRef(Y, B, R, hard); if (!ref) return;
  const like = new Float32Array(n); for (let i = 0; i < n; i++) like[i] = skinLike(Y, B, R, i, ref, 0.075); // hair, glasses and beards over the face are left out
  const lk = boxMean(like, w, h, Math.max(1, Math.round(S0 * 0.02))), skin = new Float32Array(n); for (let i = 0; i < n; i++) skin[i] = oval[i] * (1 - feats[i]) * sstep(0.25, 0.75, lk[i]);
  const dY = new Float32Array(n), dB = new Float32Array(n), dR = new Float32Array(n);
  const r1 = Math.max(1, Math.round(S0 * 0.006)), Yf = boxMean(Y, w, h, r1), Bf = boxMean(B, w, h, r1), Rf = boxMean(R, w, h, r1);
  if (fin.spots) { // small darker or redder dots, compared with the skin right around them
    const rb = Math.max(3, Math.round(S0 * 0.04)), mm = boxMean(skin, w, h, rb), around = a => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = a[i] * skin[i]; const o = boxMean(boxMean(t, w, h, rb), w, h, 1), q = boxMean(mm, w, h, 1); for (let i = 0; i < n; i++) o[i] = q[i] > 0.05 ? o[i] / q[i] : a[i]; return o; };
    const aY = around(Yf), aB = around(Bf), aR = around(Rf), hit = new Float32Array(n);
    for (let i = 0; i < n; i++) { const dk = (aY[i] - Yf[i]) / Math.max(0.25, ref.y), rd = Rf[i] - aR[i]; hit[i] = skin[i] * Math.max(sstep(0.025, 0.07, dk) * (1 - sstep(0.34, 0.5, dk)), sstep(0.01, 0.024, rd)); }
    const wide = boxMean(hit, w, h, rb); // a long shadow or fold fills its surroundings; a spot doesn't
    for (let i = 0; i < n; i++) { const a = hit[i] * (1 - sstep(0.22, 0.42, wide[i])) * fin.spots; dY[i] += (aY[i] - Yf[i]) * a; dB[i] += (aB[i] - Bf[i]) * a; dR[i] += (aR[i] - Rf[i]) * a; }
  }
  if (fin.shine) {
    const top = []; for (let i = 0; i < n; i += 3) if (skin[i] > 0.6) top.push(Yf[i]); top.sort((a, b) => a - b); const lim = (top[Math.floor(top.length * 0.72)] || 0.7) + 0.02;
    for (let i = 0; i < n; i++) { const ex = Yf[i] - lim; if (ex <= 0) continue; const a = oval[i] * (1 - feats[i]) * fin.shine, t = sstep(0.03, 0.16, ex); dY[i] -= ex * 0.72 * a; dB[i] += (ref.b - Bf[i]) * 0.65 * t * a; dR[i] += (ref.r - Rf[i]) * 0.65 * t * a; }
  }
  if (fin.under) {
    const m = shapeMask(w, h, S0 * 0.022, x => { tracePoly(x, f.ul, at); tracePoly(x, f.ur, at); }), rl = Math.max(1, Math.round(S0 * 0.02)), Yl = boxMean(Yf, w, h, rl);
    for (let i = 0; i < n; i++) { const a = m[i] * (1 - feats[i]) * oval[i] * fin.under; if (a <= 0) continue; dY[i] += clamp(ref.y * 1.02 - Yl[i], 0, 0.16) * 0.7 * a; dB[i] += (ref.b - Bf[i]) * 0.5 * a; dR[i] += (ref.r - Rf[i]) * 0.5 * a; }
  }
  const P = f.p.map(at), dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), mid = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const line = (pts, lw, blur) => shapeMask(w, h, S0 * blur, x => { x.lineWidth = S0 * lw; x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.stroke(); });
  if (fin.sculpt) { // light on the high points, a little shade under the cheekbones and along the jaw
    const o = f.o.map(at), add = (m, g) => { for (let i = 0; i < n; i++) if (m[i]) dY[i] += m[i] * skin[i] * g * fin.sculpt * 4 * Y[i] * (1 - Y[i]) * 0.9; };
    add(line([mid(P[0], P[1], -0.25), mid(P[0], P[1], 0.35)], 0.16, 0.06), 0.045); add(line([P[1], P[2]], 0.035, 0.018), 0.05); add(line([P[3], mid(P[3], P[2], 0.05)], 0.07, 0.035), 0.035);
    add(line([P[4], P[5]], 0.05, 0.035), 0.055); add(line([P[6], P[7]], 0.05, 0.035), 0.055);
    add(line([P[10], mid(P[10], P[11], 0.72)], 0.05, 0.04), -0.075); add(line([P[12], mid(P[12], P[13], 0.72)], 0.05, 0.04), -0.075); add(line(o.slice(10, 27), 0.05, 0.035), -0.06);
  }
  if (fin.blush) { const ap = (a, b) => mid(a, b, 0.3), m = line([ap(P[8], P[5]), mid(P[8], P[5], 0.65)], 0.12, 0.06), m2 = line([ap(P[9], P[7]), mid(P[9], P[7], 0.65)], 0.12, 0.06); for (let i = 0; i < n; i++) { const a = (m[i] + m2[i]) * skin[i] * fin.blush; dR[i] += 0.05 * a; dB[i] += 0.004 * a; dY[i] -= 0.012 * a; } }
  if (fin.lips) {
    const [, , lb, lr, ly] = LIP_COLORS[fin.lipc] || LIP_COLORS.rose, m = shapeMask(w, h, Math.max(1, S0 * 0.006), x => { tracePoly(x, f.lo, at); x.globalCompositeOperation = 'destination-out'; tracePoly(x, f.m, at); });
    for (let i = 0; i < n; i++) { const a = m[i] * fin.lips; if (a <= 0) continue; const s = 0.35 + 0.65 * clamp(Y[i] / Math.max(0.1, ref.y), 0, 1); dB[i] += lb * s * a * 1.2; dR[i] += lr * s * a * 1.2; dY[i] += ly * s * a; }
  }
  if (fin.brows) { const m = shapeMask(w, h, S0 * 0.012, x => { tracePoly(x, f.bl, at); tracePoly(x, f.br, at); }); for (let i = 0; i < n; i++) if (m[i]) { const hair = sstep(0.02, 0.18, ref.y - Yf[i]); dY[i] -= 0.13 * Y[i] / Math.max(0.2, ref.y) * hair * m[i] * fin.brows; } }
  const gate = new Uint8Array(n); for (let i = 0; i < n; i++) gate[i] = dY[i] || dB[i] || dR[i] ? 1 : 0;
  applyMaps(c, x0, y0, bw, bh, [dY, dB, dR], w, h, gate, (d, j, v) => { const r = v[2] * 1.402, b = v[1] * 1.772, g = -(0.299 * r + 0.114 * b) / 0.587; d[j] += (v[0] + r) * 255; d[j + 1] += (v[0] + g) * 255; d[j + 2] += (v[0] + b) * 255; });
}

/* ----- noise cleanup: measures the photo's own noise in its flattest spots (per texture size and brightness), then turns down
   only what isn't stronger than that noise. Brightness grain and colour specks are handled separately. ----- */
const NR_LOOKS = {
  none: ['Off', { lum: 0, col: 0, det: 0.5, sharp: 0 }],
  light: ['Light', { lum: 0.4, col: 0.6, det: 0.6, sharp: 0 }],
  auto: ['Balanced', { lum: 0.65, col: 0.8, det: 0.45, sharp: 0.15 }],
  strong: ['Strong', { lum: 0.95, col: 1, det: 0.15, sharp: 0.2 }],
};
/* one step of splitting a picture into texture sizes: returns the smoother copy (5-tap, spaced by st) */
function atrous(a, w, h, st) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length), cx = v => v < 0 ? Math.min(w - 1, -v) : v >= w ? Math.max(0, 2 * w - 2 - v) : v, cy = v => v < 0 ? Math.min(h - 1, -v) : v >= h ? Math.max(0, 2 * h - 2 - v) : v;
  for (let x = 0; x < w; x++) { const a0 = cx(x - 2 * st), a1 = cx(x - st), a3 = cx(x + st), a4 = cx(x + 2 * st); for (let y = 0, q = 0; y < h; y++, q += w) t[q + x] = (a[q + a0] + a[q + a4]) * 0.0625 + (a[q + a1] + a[q + a3]) * 0.25 + a[q + x] * 0.375; }
  for (let y = 0; y < h; y++) { const q = y * w, b0 = cy(y - 2 * st) * w, b1 = cy(y - st) * w, b3 = cy(y + st) * w, b4 = cy(y + 2 * st) * w; for (let x = 0; x < w; x++) o[q + x] = (t[b0 + x] + t[b4 + x]) * 0.0625 + (t[b1 + x] + t[b3 + x]) * 0.25 + t[q + x] * 0.375; }
  return o;
}
const half = (a, w, h) => { const W = Math.ceil(w / 2), H = Math.ceil(h / 2), o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const x1 = Math.min(w - 1, x * 2 + 1), y1 = Math.min(h - 1, y * 2 + 1); o[y * W + x] = (a[y * 2 * w + x * 2] + a[y * 2 * w + x1] + a[y1 * w + x * 2] + a[y1 * w + x1]) / 4; } return [o, W, H]; };
const NR_L = 4, NR_PAD = 64;
/* noise profile: { y: [dark, middle, bright] × texture size, c: the same for colour, lvl: overall grain in 0..255 steps } */
function noiseProfile(c) {
  const W = c.width, H = c.height, x = c.getContext('2d', { willReadFrequently: true }), Z = Math.min(128, W, H), M = Z >= 96 ? 24 : 4;
  // the flattest spots, judged on a small copy where grain is already averaged out
  const sm = scaled(c, 512), k = sm.width / W, [Y] = yccOf(px(sm)[1].data, sm.width * sm.height), z = Math.max(4, Math.round(Z * k)), cand = [];
  for (let y = 0; y + z <= sm.height; y += Math.max(2, z >> 1)) for (let xx = 0; xx + z <= sm.width; xx += Math.max(2, z >> 1)) { let s = 0, q = 0, n = 0; for (let yy = 0; yy < z; yy += 2) for (let u = 0; u < z; u += 2) { const v = Y[(y + yy) * sm.width + xx + u]; s += v; q += v * v; n++; } const m = s / n; if (m > 0.03 && m < 0.95) cand.push({ x: xx / k, y: y / k, m, v: q / n - m * m }); }
  const bins = [[], [], []]; cand.sort((a, b) => a.v - b.v); for (const s of cand) { const b = bins[s.m < 0.28 ? 0 : s.m < 0.6 ? 1 : 2]; if (b.length < 8) b.push(s); }
  const mad = (a, w, h, m) => { const v = []; for (let y = m; y < h - m; y++) for (let q = m; q < w - m; q++) v.push(Math.abs(a[y * w + q])); return median(v) / 0.6745; };
  const one = s => {
    const [yy, bb, rr] = yccOf(x.getImageData(clamp(Math.round(s.x), 0, W - Z), clamp(Math.round(s.y), 0, H - Z), Z, Z).data, Z * Z), lv = (a, w, h, m) => { const o = []; let p = a; for (let j = 0; j < NR_L; j++) { const q = atrous(p, w, h, 1 << j), d = new Float32Array(p.length); for (let i = 0; i < d.length; i++) d[i] = p[i] - q[i]; o.push(mad(d, w, h, m)); p = q; } return o; };
    const [hb, w2, h2] = half(bb, Z, Z), [hr] = half(rr, Z, Z), a = lv(hb, w2, h2, M >> 1), b = lv(hr, w2, h2, M >> 1); return { y: lv(yy, Z, Z, M), c: a.map((v, i) => Math.max(v, b[i])) };
  };
  const cap = l => { const o = l.slice(), q = [1, 0.8, 0.6, 0.55]; for (let j = 1; j < NR_L; j++) o[j] = Math.min(o[j], o[j - 1] * q[j]); return o; }; // coarse "noise" beyond this is really the picture
  const prof = bins.map(b => { if (!b.length) return null; const r = b.map(one), q = key => cap(Array.from({ length: NR_L }, (_, j) => median(r.map(v => v[key][j])))); return { y: q('y'), c: q('c') }; });
  const any = prof.find(Boolean) || { y: [0, 0, 0, 0], c: [0, 0, 0, 0] }, P = [prof[0] || prof[1] || any, prof[1] || any, prof[2] || prof[1] || any];
  // a bin that only had busy spots can't be much noisier than the calmest one
  const lo = Math.min(...P.map(v => v.y[0]).filter(v => v > 0), 1), lc = Math.min(...P.map(v => v.c[0]).filter(v => v > 0), 1), lim = (l, b) => { const f = l[0] > b * 3 ? b * 3 / l[0] : 1; return l.map(v => Math.min(v * f, 0.12)); };
  const y = P.map(v => lim(v.y, lo)), cc = P.map(v => lim(v.c, lc)); return { y, c: cc, lvl: (y[0][0] + y[1][0] + y[2][0]) / 3 / 0.889 * 255 };
}
const nrWord = p => p.lvl < 1.2 ? 'Very low' : p.lvl < 3 ? 'Low' : p.lvl < 7 ? 'Medium' : p.lvl < 14 ? 'High' : 'Very high';
/* a: one channel. sg: noise per brightness and size, L: brightness 0..1 at the same size, ks: how hard to clean each size, keep: share of the grain left, up: sharpening of what stays */
function nrChannel(a, w, h, sg, L, ks, keep, up) {
  const n = a.length, out = new Float32Array(n); let p = a;
  for (let j = 0; j < ks.length; j++) {
    const q = atrous(p, w, h, 1 << j), d = new Float32Array(n), e = new Float32Array(n); for (let i = 0; i < n; i++) { d[i] = p[i] - q[i]; e[i] = d[i] * d[i]; }
    const E = boxMean(e, w, h, j ? 4 : 3), s = sg.map(b => b[j] * ks[j]), gain = j < 2 ? 1 + up * (j ? 0.7 : 1.1) : 1;
    for (let i = 0; i < n; i++) { const l = L[i], sd = l < 0.44 ? s[0] + (s[1] - s[0]) * clamp((l - 0.15) / 0.29, 0, 1) : s[1] + (s[2] - s[1]) * clamp((l - 0.44) / 0.3, 0, 1), v = sd * sd, g = v ? Math.max(0, 1 - v / (E[i] + 1e-12)) : 1; out[i] += d[i] * (keep + (1 - keep) * g) * (1 + (gain - 1) * g); }
    p = q;
  }
  for (let i = 0; i < n; i++) out[i] += p[i]; return out;
}
function nrPass(c, nr, prof) {
  prof = prof || noiseProfile(c); const W = c.width, H = c.height, T = 512, det = nr.det ?? 0.5, lum = nr.lum || 0, col = nr.col || 0;
  const src = canvasOf(W, H), sx = src.getContext('2d', { willReadFrequently: true }), x = c.getContext('2d', { willReadFrequently: true }); sx.drawImage(c, 0, 0);
  kl = [2.6, 1.8, 1].map(k => lum * k * (1 - 0.35 * det)), kc = [2.8, 1.6, 0.9, 0.5].map(k => col * k); // how far above the noise a texture must stand to stay, fine to coarse
  for (let ty = 0; ty < H; ty += T) for (let tx = 0; tx < W; tx += T) {
    // whole tiles with a margin, so tile edges can't show; the margin starts on an even pixel for the half-size colour
    const x0 = Math.max(0, tx - NR_PAD), y0 = Math.max(0, ty - NR_PAD), x1 = Math.min(W, tx + T + NR_PAD), y1 = Math.min(H, ty + T + NR_PAD), w = x1 - x0, h = y1 - y0, d = sx.getImageData(x0, y0, w, h).data, n = w * h, [Y, B, R] = yccOf(d, n);
    const L = boxMean(Y, w, h, 3), Y2 = lum || nr.sharp ? nrChannel(Y, w, h, prof.y, L, kl, 0.1 * det, nr.sharp || 0) : Y; let B2 = null, R2 = null, w2 = 0, h2 = 0;
    if (col) { const [b, a, e] = half(B, w, h), [r] = half(R, w, h), [l] = half(L, w, h); w2 = a; h2 = e; B2 = nrChannel(b, a, e, prof.c, l, kc, 0, 0); R2 = nrChannel(r, a, e, prof.c, l, kc, 0, 0); }
    const cw = Math.min(T, W - tx), ch = Math.min(T, H - ty), im = x.createImageData(cw, ch), o = im.data, cm = Math.min(1, col * 2);
    for (let y = 0; y < ch; y++) for (let xx = 0; xx < cw; xx++) {
      const X = tx - x0 + xx, Yy = ty - y0 + y, i = Yy * w + X, j = (y * cw + xx) * 4; let b = B[i], r = R[i];
      if (col) { const fx = clamp(X / 2 - 0.25, 0, w2 - 1), fy = clamp(Yy / 2 - 0.25, 0, h2 - 1), u = Math.floor(fx), v = Math.floor(fy), u1 = Math.min(w2 - 1, u + 1), v1 = Math.min(h2 - 1, v + 1), ax = fx - u, ay = fy - v, mix = m => (m[v * w2 + u] * (1 - ax) + m[v * w2 + u1] * ax) * (1 - ay) + (m[v1 * w2 + u] * (1 - ax) + m[v1 * w2 + u1] * ax) * ay; b += (mix(B2) - b) * cm; r += (mix(R2) - r) * cm; }
      const yv = Y2[i], rv = yv + r * 1.402, bv = yv + b * 1.772; o[j] = rv * 255; o[j + 2] = bv * 255; o[j + 1] = (yv - 0.299 * rv - 0.114 * bv) / 0.587 * 255; o[j + 3] = d[i * 4 + 3];
    }
    x.putImageData(im, tx, ty);
  }
  return prof;
}
