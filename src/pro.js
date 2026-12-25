/* ---------- pro looks: album colour looks (.cube or matched to a photo), colour and light, light effects, black and white, dress and
   backdrop clean-up, and sharpening of soft photos ----------
   All on this device, as recipes in it.edit (look, pro, lite, bw, fab, deb), applied to a copy by editPipeline. */

/* ----- colour looks: a look belongs to the project (P.looks, so backups carry it) and to this device's own list ----- */
const LOOK_N = 17;
const lookOn = l => !!l?.id && (l.amt ?? 1) > 0;
/* reads a .cube file (1D or 3D, any size) and resamples it to 17 steps a side, 8 bits: about 20 KB of text */
function parseCube(text, name) {
  let n3 = 0, n1 = 0, lo = [0, 0, 0], hi = [1, 1, 1], title = ''; const v = [];
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim(); if (!l || l[0] === '#') continue; const p = l.split(/\s+/);
    if (/^TITLE/i.test(l)) title = l.replace(/^TITLE\s*/i, '').replace(/^"|"$/g, '').trim(); else if (/^LUT_3D_SIZE/i.test(l)) n3 = +p[1]; else if (/^LUT_1D_SIZE/i.test(l)) n1 = +p[1];
    else if (/^DOMAIN_MIN/i.test(l)) lo = p.slice(1, 4).map(Number); else if (/^DOMAIN_MAX/i.test(l)) hi = p.slice(1, 4).map(Number);
    else if (/^LUT_\dD_INPUT_RANGE/i.test(l)) { lo = [+p[1], +p[1], +p[1]]; hi = [+p[2], +p[2], +p[2]]; }
    else if (/^[-+.\d]/.test(l)) { const a = +p[0], b = +p[1], c = +p[2]; if (![a, b, c].every(Number.isFinite)) throw new Error('bad'); v.push(a, b, c); }
  }
  const n = n3 || n1; if (!(n >= 2 && n <= 65536) || v.length !== (n3 ? n3 ** 3 : n1) * 3) throw new Error('bad');
  const pos = (q, ch) => clamp((q - lo[ch]) / ((hi[ch] - lo[ch]) || 1), 0, 1) * (n - 1), out = new Uint8Array(LOOK_N ** 3 * 3); let o = 0;
  for (let b = 0; b < LOOK_N; b++) for (let g = 0; g < LOOK_N; g++) for (let r = 0; r < LOOK_N; r++) {
    const f = [r, g, b].map((q, ch) => pos(q / (LOOK_N - 1), ch)), i = f.map(q => Math.min(n - 2, Math.floor(q))), t = f.map((q, k) => q - i[k]);
    for (let ch = 0; ch < 3; ch++) { let s = 0; if (n3) for (let k = 0; k < 8; k++) { const x = k & 1, y = k >> 1 & 1, z = k >> 2; s += v[((i[2] + z) * n * n + (i[1] + y) * n + i[0] + x) * 3 + ch] * (x ? t[0] : 1 - t[0]) * (y ? t[1] : 1 - t[1]) * (z ? t[2] : 1 - t[2]); } else s = v[i[ch] * 3 + ch] * (1 - t[ch]) + v[(i[ch] + 1) * 3 + ch] * t[ch]; out[o++] = Math.round(clamp(s, 0, 1) * 255); }
  }
  let bin = ''; for (let i = 0; i < out.length; i += 4096) bin += String.fromCharCode(...out.subarray(i, i + 4096));
  return { t: 'cube', n: (title || name || 'My look').slice(0, 40), d: btoa(bin) };
}
const LOOK_BYTES = new Map();
function lookBytes(l) { let b = LOOK_BYTES.get(l.d); if (!b) { const s = atob(l.d); b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); if (LOOK_BYTES.size > 12) LOOK_BYTES.clear(); LOOK_BYTES.set(l.d, b); } return b; }
/* light and colour of a photo in three brightness bands: enough to carry its mood to other photos */
function lookStats(c) {
  const sm = scaled(c, 256), n = sm.width * sm.height, [Y, B, R] = yccOf(px(sm)[1].data, n), s = Y.slice().sort(), at = q => s[Math.min(n - 1, Math.floor(q * n))];
  let cs = 0; const b = [0, 0, 0], r = [0, 0, 0], w = [0, 0, 0];
  for (let i = 0; i < n; i++) { cs += Math.hypot(B[i], R[i]); const y = Y[i], k = [(1 - y) ** 2, 2 * y * (1 - y), y * y]; for (let j = 0; j < 3; j++) { b[j] += B[i] * k[j]; r[j] += R[i] * k[j]; w[j] += k[j]; } }
  const f = v => Math.round(v * 1e4) / 1e4; return { q: [0.02, 0.25, 0.5, 0.75, 0.98].map(q => f(at(q))), s: f(cs / n), b: b.map((v, j) => f(v / (w[j] || 1))), r: r.map((v, j) => f(v / (w[j] || 1))) };
}
/* moves a photo towards the matched photo's light and colour. Worked out per photo, so a whole album lands on one mood; every step is limited so a beach never turns green */
function matchPass(c, ref, amt) {
  const a = lookStats(c), sat = clamp((ref.s + 0.01) / (a.s + 0.01), 0.65, 1.5), lut = new Float32Array(256), X = [0, ...a.q, 1], V = [0, ...a.q.map((v, i) => v + clamp(ref.q[i] - v, -0.14, 0.14) * 0.8), 1];
  for (let i = 1; i < 7; i++) { X[i] = Math.max(X[i], X[i - 1] + 1e-3); V[i] = Math.max(V[i], V[i - 1] + (X[i] - X[i - 1]) * 0.35); }
  for (let i = 0; i < 256; i++) { const y = i / 255; let k = 1; while (k < 6 && y > X[k]) k++; lut[i] = V[k - 1] + (V[k] - V[k - 1]) * clamp((y - X[k - 1]) / (X[k] - X[k - 1]), 0, 1); }
  const db = ref.b.map((v, j) => clamp(v - a.b[j] * sat, -0.05, 0.05)), dr = ref.r.map((v, j) => clamp(v - a.r[j] * sat, -0.05, 0.05)), [x, im] = px(c), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], y = (0.299 * r + 0.587 * g + 0.114 * b) / 255, p = y * 255, q = p | 0, y2 = Math.min(1, lut[q] + (lut[Math.min(255, q + 1)] - lut[q]) * (p - q)), k0 = (1 - y) * (1 - y), k1 = 2 * y * (1 - y), k2 = y * y;
    const cb = (b / 255 - y) * 0.564 * sat + db[0] * k0 + db[1] * k1 + db[2] * k2, cr = (r / 255 - y) * 0.713 * sat + dr[0] * k0 + dr[1] * k1 + dr[2] * k2, R = (y2 + cr * 1.402) * 255, B = (y2 + cb * 1.772) * 255, G = (y2 * 255 - 0.299 * R - 0.114 * B) / 0.587;
    d[i] = r + (R - r) * amt; d[i + 1] = g + (G - g) * amt; d[i + 2] = b + (B - b) * amt;
  }
  x.putImageData(im, 0, 0);
}
function lookPass(c, l, amt) {
  if (!l) return; if (l.t === 'match') return matchPass(c, l.d, amt);
  const T = lookBytes(l), N = LOOK_N, [x, im] = px(c), d = im.data, S1 = 3, S2 = N * 3, S3 = N * N * 3, k = (N - 1) / 255;
  for (let i = 0; i < d.length; i += 4) { // tetrahedral blend between the nearest steps
    const r = d[i] * k, g = d[i + 1] * k, b = d[i + 2] * k, r0 = Math.min(N - 2, r | 0), g0 = Math.min(N - 2, g | 0), b0 = Math.min(N - 2, b | 0), fr = r - r0, fg = g - g0, fb = b - b0, o = r0 * S1 + g0 * S2 + b0 * S3; let p, q, w0, w1, w2;
    if (fr >= fg) { if (fg >= fb) { p = S1; q = S1 + S2; w0 = fr; w1 = fg; w2 = fb; } else if (fr >= fb) { p = S1; q = S1 + S3; w0 = fr; w1 = fb; w2 = fg; } else { p = S3; q = S3 + S1; w0 = fb; w1 = fr; w2 = fg; } }
    else if (fb >= fg) { p = S3; q = S3 + S2; w0 = fb; w1 = fg; w2 = fr; } else if (fb >= fr) { p = S2; q = S2 + S3; w0 = fg; w1 = fb; w2 = fr; } else { p = S2; q = S2 + S1; w0 = fg; w1 = fr; w2 = fb; }
    for (let ch = 0; ch < 3; ch++) { const v = T[o + ch] * (1 - w0) + T[o + p + ch] * (w0 - w1) + T[o + q + ch] * (w1 - w2) + T[o + S1 + S2 + S3 + ch] * w2; d[i + ch] += (v - d[i + ch]) * amt; }
  }
  x.putImageData(im, 0, 0);
}

/* ----- colour and light ----- */
const PRO_LOOKS = {
  none: ['Off', {}],
  clear: ['Clear day', { haze: 0.6, detail: 0.35 }],
  golden: ['Golden hour', { golden: 0.65, glow: 0.2, detail: 0.15 }],
  bridal: ['Bridal glow', { glow: 0.6, golden: 0.12 }],
  drama: ['Dramatic', { haze: 0.35, detail: 0.85 }],
};
const proOn = p => !!p && !!(p.haze || p.detail || p.golden || p.glow);
function minMean(a, w, h, r) { // smallest value nearby, smoothed
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 1; for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.min(m, a[y * w + k]); t[y * w + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 1; for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.min(m, t[k * w + x]); o[y * w + x] = m; }
  return o;
}
/* a soft mask p pulled onto the photo's own edges (Y) */
function edgeMask(Y, p, w, h, r, eps) {
  const n = w * h, a = new Float32Array(n), b = new Float32Array(n); for (let i = 0; i < n; i++) { a[i] = Y[i] * p[i]; b[i] = Y[i] * Y[i]; }
  const mY = boxMean(Y, w, h, r), mp = boxMean(p, w, h, r), mYp = boxMean(a, w, h, r), mYY = boxMean(b, w, h, r); for (let i = 0; i < n; i++) { a[i] = (mYp[i] - mY[i] * mp[i]) / (mYY[i] - mY[i] * mY[i] + eps); b[i] = mp[i] - a[i] * mY[i]; }
  const A = boxMean(a, w, h, r), B = boxMean(b, w, h, r), o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = clamp(A[i] * Y[i] + B[i], 0, 1); return o;
}
/* clear haze and bring out detail: before colour and skin work */
function proTonePass(c, p) {
  if (p.haze) {
    const sm = scaled(c, 480), w = sm.width, h = sm.height, n = w * h, d = px(sm)[1].data, [Y] = yccOf(d, n), dk = new Float32Array(n); for (let i = 0; i < n; i++) dk[i] = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) / 255;
    const dc = minMean(dk, w, h, Math.max(2, Math.round(Math.max(w, h) / 70))), s = dc.slice().sort(), air = clamp(s[Math.floor(n * 0.995)], 0.55, 0.97), base = s[Math.floor(n * 0.03)]; // base: haze over the whole picture, even its darkest part
    const t0 = new Float32Array(n); for (let i = 0; i < n; i++) t0[i] = clamp(dc[i] / air, 0, 1); const t = edgeMask(Y, t0, w, h, Math.round(Math.max(w, h) / 24), 1e-3), on = new Uint8Array(n).fill(1), k = p.haze * (0.45 + 0.45 * clamp(base / 0.25, 0, 1)), A = air * 255;
    applyMaps(c, 0, 0, c.width, c.height, [t], w, h, on, (o, j, v) => { const q = Math.max(0.35, 1 - k * v[0]); for (let ch = 0; ch < 3; ch++) { const z = (o[j + ch] - A) / q + A; o[j + ch] = z + (o[j + ch] - z) * 0.12 * k; } });
  }
  if (p.detail) {
    const sm = scaled(c, SKIN_WORK), w = sm.width, h = sm.height, n = w * h, [Y] = yccOf(px(sm)[1].data, n), u = Math.max(w, h), [A1, B1] = guidedAB(Y, w, h, Math.max(2, Math.round(u / 170)), 0.006), [A2, B2] = guidedAB(Y, w, h, Math.max(4, Math.round(u / 40)), 0.02), on = new Uint8Array(n).fill(1);
    applyMaps(c, 0, 0, c.width, c.height, [A1, B1, A2, B2], w, h, on, (d, j, v) => { const r = d[j], g = d[j + 1], b = d[j + 2], y = (0.299 * r + 0.587 * g + 0.114 * b) / 255, g1 = v[0] * y + v[1], g2 = v[2] * y + v[3], k = p.detail * (isSkinPx(r, g, b) ? 0.25 : 1), dy = clamp((y - g1) * 1.3 + (g1 - g2) * 0.9, -0.2, 0.2) * k * (0.35 + 2.6 * y * (1 - y)), s = 1 + dy / Math.max(0.06, y); d[j] = r + dy * 128 + r * (s - 1) * 0.5; d[j + 1] = g + dy * 128 + g * (s - 1) * 0.5; d[j + 2] = b + dy * 128 + b * (s - 1) * 0.5; });
  }
}
/* very soft copy (works without the canvas blur filter, which iPhones lack) */
function softCopy(c, r, lift) {
  const k = Math.min(1, 240 / Math.max(c.width, c.height)), sm = canvasOf(c.width * k, c.height * k), x = sm.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, sm.width, sm.height);
  const w = sm.width, h = sm.height, n = w * h, im = x.getImageData(0, 0, w, h), R = Math.max(1, Math.round(r * Math.max(w, h)));
  for (let ch = 0; ch < 3; ch++) { let a = new Float32Array(n); for (let i = 0; i < n; i++) { const q = i * 4, l = (im.data[q] * 0.3 + im.data[q + 1] * 0.59 + im.data[q + 2] * 0.11) / 255; a[i] = im.data[q + ch]; if (lift) (a._l = a._l || new Float32Array(n))[i] = sstep(0.35, 0.9, l); } if (lift) for (let i = 0; i < n; i++) a[i] *= a._l[i]; a = boxMean(boxMean(a, w, h, R), w, h, R); (im._o = im._o || []).push(a); }
  for (let i = 0; i < n; i++) for (let ch = 0; ch < 3; ch++) im.data[i * 4 + ch] = im._o[ch][i]; x.putImageData(im, 0, 0); return sm;
}
/* golden hour and bridal glow: after the people work, as light over the finished picture */
function proLightPass(c, p) {
  const W = c.width, H = c.height, x = c.getContext('2d');
  if (p.golden) {
    colorPass(c, defEdit().adj, { temp: 0.2, sat: 0.1, con: 0.04, th: [20, 9, -16], ts: [5, -1, -4] }, p.golden);
    const sm = scaled(c, 24), d = px(sm)[1].data; let best = -1, bx = 0.5, by = 0; for (let y = 0; y < sm.height * 0.5; y++) for (let u = 0; u < sm.width; u++) { const i = (y * sm.width + u) * 4, v = d[i] + d[i + 1] + d[i + 2]; if (v > best) { best = v; bx = (u + 0.5) / sm.width; by = (y + 0.5) / sm.height; } } // the low sun comes from the brightest part of the upper half
    const g = x.createRadialGradient(bx * W, by * H, 0, bx * W, by * H, Math.max(W, H) * 0.75); g.addColorStop(0, `rgba(255,186,92,${(0.42 * p.golden).toFixed(3)})`); g.addColorStop(0.4, `rgba(255,140,60,${(0.16 * p.golden).toFixed(3)})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    x.save(); x.globalCompositeOperation = 'screen'; x.fillStyle = g; x.fillRect(0, 0, W, H); x.restore();
  }
  if (p.glow) {
    const hi = softCopy(c, 0.022, true), all = softCopy(c, 0.012, false); x.save(); x.imageSmoothingQuality = 'high'; x.globalAlpha = 0.16 * p.glow; x.drawImage(all, 0, 0, W, H); x.globalCompositeOperation = 'screen'; x.globalAlpha = 0.5 * p.glow; x.drawImage(hi, 0, 0, W, H); x.restore();
  }
}

/* ----- people and clothes areas from the on-device people model, for light behind people and for dress clean-up ----- */
async function findSegMaps(c) {
  const seg = await peopleSegmenter(), r = seg.segment(c), ms = r.confidenceMasks, bg = ms[0].getAsFloat32Array(), cl = ms[4].getAsFloat32Array(), w = ms[0].width, h = ms[0].height, out = { p: '', c: '' };
  for (const [k, f] of [['p', i => 1 - bg[i]], ['c', i => cl[i]]]) for (let y = 0; y < SKIN_N; y++) for (let x = 0; x < SKIN_N; x++) { let v = 0, n = 0; for (let yy = Math.floor(y * h / SKIN_N); yy < Math.ceil((y + 1) * h / SKIN_N); yy++) for (let xx = Math.floor(x * w / SKIN_N); xx < Math.ceil((x + 1) * w / SKIN_N); xx++) { v += f(yy * w + xx); n++; } out[k] += Math.round(clamp(v / n, 0, 1) * 15).toString(16); }
  ms.forEach(m => m.close()); return out;
}
/* one area at working size, snapped to the photo's edges */
function areaMask(map, Y, w, h) {
  const t = canvasOf(w, h), x = t.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(skinMapCanvas(map), 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, p = new Float32Array(w * h); for (let i = 0; i < p.length; i++) p[i] = d[i * 4] / 255;
  const m = edgeMask(Y, p, w, h, Math.max(2, Math.round(Math.max(w, h) / 110)), 4e-4); for (let i = 0; i < m.length; i++) m[i] = sstep(0.25, 0.75, m[i]); return m;
}

/* ----- dress and backdrop: soft creases and patches go, weave, embroidery, seams and folds with real contrast stay ----- */
const fabOn = f => !!f && !!(f.dress || f.wall);
function fabPass(c, f, seg) {
  if (!seg) return; const sm = scaled(c, SKIN_WORK), w = sm.width, h = sm.height, n = w * h, [Y, B, R] = yccOf(px(sm)[1].data, n), u = Math.max(w, h), M = areaMask(seg.p, Y, w, h), D = f.dress ? areaMask(seg.c, Y, w, h) : null;
  const rs = k => Math.max(2, Math.round(u * k)), G1 = guidedAB(Y, w, h, rs(0.004), 0.0006), G2 = guidedAB(Y, w, h, rs(0.03), 0.004), G3 = guidedAB(Y, w, h, rs(0.075), 0.007), a = new Float32Array(n), q = new Float32Array(n), m = new Float32Array(n), cw = new Float32Array(n), bg = f.wall ? new Float32Array(n) : null; if (bg) for (let i = 0; i < n; i++) bg[i] = 1 - M[i];
  for (let i = 0; i < n; i++) { // dress: texture finer than a crease is put back. backdrop: smoothed at every size
    const d = D ? D[i] * f.dress : 0, b = bg ? bg[i] * f.wall : 0, s = Math.max(d, b); if (s <= 0.004) continue; m[i] = s; const G = b > d ? G3 : G2, fine = b > d ? 0.35 : 1;
    a[i] = G[0][i] + fine * (1 - G1[0][i]); q[i] = G[1][i] - fine * G1[1][i]; cw[i] = b > d ? 0.7 : 0.25;
  }
  const area = new Float32Array(n); for (let i = 0; i < n; i++) area[i] = m[i] > 0 ? 1 : 0; const r = rs(0.04), am = boxMean(area, w, h, r), avg = v => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = v[i] * area[i]; const o = boxMean(t, w, h, r); for (let i = 0; i < n; i++) o[i] = am[i] > 0.01 ? o[i] / am[i] : v[i]; return o; }, aB = avg(B), aR = avg(R);
  for (let i = 0; i < n; i++) cw[i] *= 1 - sstep(0.012, 0.035, Math.hypot(aB[i] - B[i], aR[i] - R[i])); // patterns keep their colours
  applyMaps(c, 0, 0, c.width, c.height, [m, a, q, aB, aR, cw], w, h, m, (d, j, v) => {
    const s = v[0]; if (s <= 0.004) return; const r0 = d[j], g0 = d[j + 1], b0 = d[j + 2], y = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255, y2 = y + clamp(v[1] * y + v[2] - y, -0.12, 0.12) * s; let cb = (b0 / 255 - y) * 0.564, cr = (r0 / 255 - y) * 0.713; cb += (v[3] - cb) * v[5] * s; cr += (v[4] - cr) * v[5] * s;
    const R2 = (y2 + cr * 1.402) * 255, B2 = (y2 + cb * 1.772) * 255; d[j] = R2; d[j + 2] = B2; d[j + 1] = (y2 * 255 - 0.299 * R2 - 0.114 * B2) / 0.587;
  });
}

/* ----- light effects, drawn as a layer behind the people (or over everything), from a spot the person taps ----- */
const LITE = { none: 'None', rays: 'Sun rays', bokeh: 'Bokeh lights', fog: 'Soft fog', sparkle: 'Sparkles', petals: 'Rose petals', marigold: 'Marigold petals' };
const liteOn = l => !!l && l.k !== 'none' && l.amt > 0;
function cloudNoise(w, h, rnd) { // smooth cloudy noise 0..1
  const o = new Float32Array(w * h); let amp = 0.55, tot = 0;
  for (const cell of [w / 3, w / 7, w / 15]) { const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2, g = Float32Array.from({ length: gw * gh }, rnd), f = t => t * t * (3 - 2 * t); for (let y = 0; y < h; y++) { const v = y / cell, y0 = v | 0, ty = f(v - y0); for (let x = 0; x < w; x++) { const u = x / cell, x0 = u | 0, tx = f(u - x0), q = y0 * gw + x0; o[y * w + x] += amp * ((g[q] * (1 - tx) + g[q + 1] * tx) * (1 - ty) + (g[q + gw] * (1 - tx) + g[q + gw + 1] * tx) * ty); } } tot += amp; amp *= 0.55; }
  for (let i = 0; i < o.length; i++) o[i] /= tot; return o;
}
function petal(x, s, kind, rnd) {
  const c = kind === 'marigold' ? ['#ff9d1c', '#ffc02e', '#f47a12'][rnd() * 3 | 0] : ['#d92b4b', '#c21f3f', '#f06a86', '#e8486a'][rnd() * 4 | 0], g = x.createLinearGradient(0, -s * 0.5, 0, s * 0.5); g.addColorStop(0, c); g.addColorStop(1, kind === 'marigold' ? '#c9560a' : '#8f1230'); x.fillStyle = g; x.beginPath();
  if (kind === 'marigold') { x.moveTo(0, s * 0.5); x.bezierCurveTo(-s * 0.3, s * 0.1, -s * 0.28, -s * 0.45, -s * 0.08, -s * 0.48); x.lineTo(0, -s * 0.4); x.lineTo(s * 0.08, -s * 0.48); x.bezierCurveTo(s * 0.28, -s * 0.45, s * 0.3, s * 0.1, 0, s * 0.5); }
  else { x.moveTo(0, s * 0.5); x.bezierCurveTo(-s * 0.55, s * 0.15, -s * 0.5, -s * 0.5, -s * 0.12, -s * 0.45); x.quadraticCurveTo(0, -s * 0.36, s * 0.12, -s * 0.45); x.bezierCurveTo(s * 0.5, -s * 0.5, s * 0.55, s * 0.15, 0, s * 0.5); }
  x.fill();
}
function litePass(c, l, seg) {
  const W = c.width, H = c.height, k = Math.min(1, 2048 / Math.max(W, H)), w = Math.round(W * k), h = Math.round(H * k), u = Math.min(w, h), rnd = fxRand((l.seed || 1) * 7919), amt = l.amt, lay = canvasOf(w, h), x = lay.getContext('2d'), X = (l.x ?? 0.8) * w, Yy = (l.y ?? 0.1) * h; let op = 'screen';
  const drop = (x, n, lo, hi, a) => { for (let i = 0; i < n; i++) { const d = rnd(), s = u * (lo + (hi - lo) * d * d); x.save(); x.globalAlpha = a * (0.7 + 0.3 * rnd()); x.translate(rnd() * w, rnd() * h); x.rotate(rnd() * 6.28); x.scale(1, 0.35 + 0.65 * rnd()); petal(x, s, l.k, rnd); x.restore(); } };
  if (l.k === 'rays') {
    const L = Math.hypot(w, h) * 1.1; // drawn small and soft, so the beams have no hard sides
    const s0 = canvasOf(w / 5, h / 5), y = s0.getContext('2d', { willReadFrequently: true }); y.scale(0.2, 0.2); y.translate(X, Yy); y.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) { const a = rnd() * 6.283, b = 0.012 + 0.05 * rnd() * rnd(), len = L * (0.45 + 0.55 * rnd()), g = y.createRadialGradient(0, 0, 0, 0, 0, len), al = 0.16 + 0.32 * rnd(); g.addColorStop(0, `rgba(255,226,170,${al})`); g.addColorStop(0.5, `rgba(255,205,130,${al * 0.45})`); g.addColorStop(1, 'rgba(255,190,110,0)'); y.fillStyle = g; y.beginPath(); y.moveTo(0, 0); y.arc(0, 0, len, a - b, a + b); y.closePath(); y.fill(); }
    x.imageSmoothingQuality = 'high'; x.drawImage(blurCopy(s0, 3), 0, 0, w, h); const g = x.createRadialGradient(X, Yy, 0, X, Yy, u * 0.55); g.addColorStop(0, 'rgba(255,244,214,.85)'); g.addColorStop(0.18, 'rgba(255,214,140,.45)'); g.addColorStop(1, 'rgba(255,180,90,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  } else if (l.k === 'bokeh') {
    for (let i = 0; i < 58; i++) { const r = u * (0.012 + 0.05 * rnd() ** 1.6), px0 = rnd() * w, py0 = h * (rnd() ** 1.3) * 0.9, hue = 28 + rnd() * 26, a = 0.18 + 0.4 * rnd(), g = x.createRadialGradient(px0, py0, 0, px0, py0, r); g.addColorStop(0, `hsla(${hue},95%,68%,${a * 0.75})`); g.addColorStop(0.82, `hsla(${hue},95%,70%,${a})`); g.addColorStop(0.93, `hsla(${hue},100%,80%,${a})`); g.addColorStop(1, `hsla(${hue},95%,70%,0)`); x.fillStyle = g; x.fillRect(px0 - r, py0 - r, r * 2, r * 2); }
  } else if (l.k === 'fog') {
    const nw = 200, nh = Math.max(20, Math.round(200 * h / w)), nz = cloudNoise(nw, nh, rnd), s0 = canvasOf(nw, nh), y = s0.getContext('2d'), im = y.createImageData(nw, nh); op = 'source-over';
    for (let i = 0; i < nz.length; i++) { const v = ((i / nw) | 0) / nh; im.data[i * 4] = 236; im.data[i * 4 + 1] = 240; im.data[i * 4 + 2] = 246; im.data[i * 4 + 3] = 235 * clamp(sstep(0.25, 0.75, nz[i]) * 0.75 + 0.15, 0, 1) * (0.12 + 0.88 * sstep(0.3, 1, v)); } y.putImageData(im, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(s0, 0, 0, w, h);
  } else if (l.k === 'sparkle') {
    for (let i = 0; i < 90; i++) { const big = rnd() < 0.16, r = u * (big ? 0.02 + 0.028 * rnd() : 0.003 + 0.008 * rnd()), px0 = rnd() * w, py0 = rnd() * h, a = 0.5 + 0.5 * rnd(); x.save(); x.translate(px0, py0); const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(255,250,228,${a})`); g.addColorStop(0.25, `rgba(255,226,150,${a * 0.45})`); g.addColorStop(1, 'rgba(255,210,120,0)'); x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2); if (big) { x.fillStyle = `rgba(255,248,222,${a})`; for (const t of [0, Math.PI / 2]) { x.save(); x.rotate(t); x.beginPath(); x.moveTo(-r * 1.6, 0); x.quadraticCurveTo(0, r * 0.07, r * 1.6, 0); x.quadraticCurveTo(0, -r * 0.07, -r * 1.6, 0); x.fill(); x.restore(); } } x.restore(); }
  } else { op = 'source-over'; drop(x, 60, 0.012, 0.038, 0.95); }
  const behind = l.behind !== false && seg?.p;
  if (behind) { // cut the people out of the layer
    const sm = scaled(c, 1024), mw = sm.width, mh = sm.height, [Y] = yccOf(px(sm)[1].data, mw * mh), m = areaMask(seg.p, Y, mw, mh), t = canvasOf(mw, mh), y = t.getContext('2d'), im = y.createImageData(mw, mh), keep = l.k === 'rays' ? 0.78 : l.k === 'fog' ? 0.9 : 1; for (let i = 0; i < m.length; i++) im.data[i * 4 + 3] = m[i] * 255 * keep; y.putImageData(im, 0, 0);
    x.save(); x.globalCompositeOperation = 'destination-out'; x.globalAlpha = 1; x.imageSmoothingQuality = 'high'; x.drawImage(t, 0, 0, w, h); x.restore();
  }
  if ((l.k === 'petals' || l.k === 'marigold') && behind) drop(x, 5, 0.04, 0.06, 0.92); // a few float in front, for depth
  const o = c.getContext('2d'); o.save(); o.globalCompositeOperation = op; o.globalAlpha = clamp(amt, 0, 1); o.imageSmoothingQuality = 'high'; o.drawImage(lay, 0, 0, W, H); o.restore();
}

/* ----- black and white studio: how bright each colour turns out is set per colour, like film with coloured filters ----- */
const BW_LOOKS = {
  none: ['Off', {}],
  portrait: ['Portrait', { r: 0.25, y: 0.2, b: -0.15, con: 0.15, grain: 0.1 }],
  classic: ['Classic film', { r: 0.05, y: 0.1, g: -0.05, b: -0.1, con: 0.3, grain: 0.35 }],
  sky: ['Dark sky', { r: 0.2, y: 0.15, g: 0.05, c: -0.5, b: -0.7, con: 0.35, grain: 0.1 }],
  silver: ['Soft silver', { r: 0.1, y: 0.1, con: -0.1, grain: 0.1, tone: 'silver' }],
  bold: ['Bold', { r: 0.1, b: -0.3, con: 0.7, grain: 0.25 }],
  sepia: ['Old sepia', { r: 0.1, con: 0.05, grain: 0.3, tone: 'sepia' }],
};
const BW_TONES = { neutral: ['Neutral', null], warm: ['Warm', [5, 1, -6], [6, 2, -8]], silver: ['Silver', [-2, 0, 5], [-1, 0, 3]], sepia: ['Sepia', [14, 2, -16], [16, 5, -26]] };
const bwOn = b => !!b && b.k !== 'none';
function bwPass(c, b, seed) {
  const [x, im] = px(c), d = im.data, W = c.width, mix = [b.r || 0, b.y || 0, b.g || 0, b.c || 0, b.b || 0, b.m || 0], con = b.con || 0, [, ts, th] = BW_TONES[b.tone] || BW_TONES.neutral, rnd = fxRand(seed || 3), T = 256, nz = boxMean(Float32Array.from({ length: T * T }, () => rnd() - 0.5), T, T, 1), gk = 1000 / Math.max(c.width, c.height), gr = (b.grain || 0) * 0.62, lut = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const v = i / 1023; if (con >= 0) { const s = v * v * (3 - 2 * v); lut[i] = v + (s - v) * con * 1.5; } else lut[i] = 0.5 + (v - 0.5) * (1 + con * 0.6) + 0.03 * -con; }
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], bl = d[i + 2], mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), ch = mx - mn; let l = (0.3 * r + 0.59 * g + 0.11 * bl) / 255;
    if (ch > 2) { let hu = mx === r ? (g - bl) / ch : mx === g ? 2 + (bl - r) / ch : 4 + (r - g) / ch; if (hu < 0) hu += 6; const a = hu | 0, t = hu - a, s = ch / mx * Math.min(1, mx / 60); l *= 1 + (mix[a % 6] * (1 - t) + mix[(a + 1) % 6] * t) * Math.sqrt(s); }
    l = lut[Math.min(1023, Math.max(0, l * 1023 | 0))];
    if (gr) { const p = i >> 2, gx = (p % W) * gk, gy = (p / W | 0) * gk; l += nz[((gy * 1.7 | 0) % T) * T + ((gx * 1.7 | 0) % T)] * gr * (0.35 + 2.6 * l * (1 - l)); }
    let R = l * 255, G = R, B = R; if (ts) { const k0 = 4 * l * (1 - l) * (1 - l), k1 = 4 * l * l * (1 - l) + l * l * 0.4; R += ts[0] * k0 + th[0] * k1; G += ts[1] * k0 + th[1] * k1; B += ts[2] * k0 + th[2] * k1; }
    d[i] = R; d[i + 1] = G; d[i + 2] = B;
  }
  x.putImageData(im, 0, 0);
}

/* ----- sharpen a soft photo: undoes an even blur (Richardson-Lucy), so edges get narrower rather than just outlined ----- */
const debOn = d => !!d && d.amt > 0 && d.s > 0;
function gaussBlur(a, w, h, K) {
  const R = K.length - 1, t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) { const q = y * w; for (let x = 0; x < w; x++) { let s = a[q + x] * K[0]; if (x >= R && x < w - R) for (let k = 1; k <= R; k++) s += (a[q + x - k] + a[q + x + k]) * K[k]; else for (let k = 1; k <= R; k++) s += (a[q + Math.max(0, x - k)] + a[q + Math.min(w - 1, x + k)]) * K[k]; t[q + x] = s; } }
  for (let y = 0; y < h; y++) { const q = y * w; for (let x = 0; x < w; x++) o[q + x] = t[q + x] * K[0]; for (let k = 1; k <= R; k++) { const u = Math.max(0, y - k) * w, v = Math.min(h - 1, y + k) * w, g = K[k]; for (let x = 0; x < w; x++) o[q + x] += (t[u + x] + t[v + x]) * g; } }
  return o;
}
const gaussK = s => { const R = Math.max(1, Math.ceil(s * 2.5)), k = Array.from({ length: R + 1 }, (_, i) => Math.exp(-i * i / (2 * s * s))), t = k[0] + 2 * k.slice(1).reduce((a, b) => a + b, 0); return k.map(v => v / t); };
/* how blurred the photo's edges are, in pixels: edges are blurred a little more on purpose, and sharp ones lose more of their slope than soft ones */
function edgeBlur(c, at) {
  const Z = Math.min(1100, c.width, c.height), x0 = Math.round(clamp((at?.[0] ?? 0.5) * c.width - Z / 2, 0, c.width - Z)), y0 = Math.round(clamp((at?.[1] ?? 0.5) * c.height - Z / 2, 0, c.height - Z)), [Y] = yccOf(c.getContext('2d', { willReadFrequently: true }).getImageData(x0, y0, Z, Z).data, Z * Z);
  const A = gaussBlur(Y, Z, Z, gaussK(0.6)), sa = 1.6, B = gaussBlur(A, Z, Z, gaussK(sa)), g = (a, i) => Math.hypot(a[i + 1] - a[i - 1], a[i + Z] - a[i - Z]) / 2, L = [];
  for (let y = 2; y < Z - 2; y++) for (let x = 2; x < Z - 2; x++) { const i = y * Z + x, v = g(A, i); if (v < 0.02) continue; const hz = Math.abs(A[i + 1] - A[i - 1]) > Math.abs(A[i + Z] - A[i - Z]), o = hz ? 1 : Z; if (g(A, i - o) > v || g(A, i + o) > v) continue; L.push([v, v / Math.max(1e-6, g(B, i))]); }
  if (L.length < 60) return 0; L.sort((a, b) => b[0] - a[0]); const S = L.slice(0, Math.max(60, L.length * 0.3 | 0)).map(q => Math.sqrt(sa * sa / Math.max(0.02, q[1] * q[1] - 1))).sort((a, b) => a - b);
  const v = S[S.length * 0.4 | 0]; return Math.sqrt(Math.max(0, v * v - 0.36));
}
/* d.s: blur size as a share of the photo's long side, so preview and save match; full: that long side when c is only a piece */
function debPass(c, d, full, noise) {
  const W = c.width, H = c.height, s = Math.min(6, d.s * (full || Math.max(W, H))); if (s < 0.35) return; const K = gaussK(s), T = 512, pad = 40, x = c.getContext('2d', { willReadFrequently: true }), src = canvasOf(W, H), sx = src.getContext('2d', { willReadFrequently: true }); sx.drawImage(c, 0, 0); const nz = noise ?? noiseProfile(c).y[1][0];
  for (let ty = 0; ty < H; ty += T) for (let tx = 0; tx < W; tx += T) {
    const x0 = Math.max(0, tx - pad), y0 = Math.max(0, ty - pad), w = Math.min(W, tx + T + pad) - x0, h = Math.min(H, ty + T + pad) - y0, dt = sx.getImageData(x0, y0, w, h).data, n = w * h, Y = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) Y[i] = (0.299 * dt[j] + 0.587 * dt[j + 1] + 0.114 * dt[j + 2]) / 255 + 0.02;
    let E = Y.slice(); const q = new Float32Array(n); for (let it = 0; it < 7; it++) { const b = gaussBlur(E, w, h, K); for (let i = 0; i < n; i++) q[i] = Y[i] / b[i]; const f = gaussBlur(q, w, h, K); for (let i = 0; i < n; i++) E[i] *= f[i]; }
    const m = boxMean(Y, w, h, 3), sq = new Float32Array(n); for (let i = 0; i < n; i++) sq[i] = Y[i] * Y[i]; const v = boxMean(sq, w, h, 3), cw = Math.min(T, W - tx), ch = Math.min(T, H - ty), im = x.createImageData(cw, ch), o = im.data;
    for (let y = 0; y < ch; y++) for (let xx = 0; xx < cw; xx++) { const X = tx - x0 + xx, Q = ty - y0 + y, i = Q * w + X, j = (y * cw + xx) * 4, sd = Math.sqrt(Math.max(0, v[i] - m[i] * m[i])), g = sstep(nz * 1.3, nz * 3 + 0.012, sd), dy = clamp(E[i] - Y[i], -0.22, 0.22) * d.amt * g * 255; for (let k = 0; k < 3; k++) o[j + k] = dt[i * 4 + k] + dy; o[j + 3] = dt[i * 4 + 3]; }
    x.putImageData(im, tx, ty);
  }
}

/* the empty recipe for all of the above (part of defEdit) */
const PRO_DEF = () => ({ look: { id: '', amt: 0.8 }, pro: { k: 'none', haze: 0, detail: 0, golden: 0, glow: 0 }, lite: { k: 'none', amt: 0.8, x: 0.8, y: 0.1, behind: true, seed: 1 }, bw: { k: 'none', r: 0, y: 0, g: 0, c: 0, b: 0, m: 0, con: 0, grain: 0, tone: 'neutral' }, fab: { dress: 0, wall: 0 }, deb: { amt: 0, s: 0 }, seg: null });
