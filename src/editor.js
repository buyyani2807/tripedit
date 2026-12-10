/* ---------- on-device photo editing pipeline ---------- */
const STYLES_P = {
  none: { name: 'Original' },
  vivid: { name: 'Vivid', sat: 0.25, con: 0.12 },
  warm: { name: 'Golden hour', temp: 0.2, sat: 0.1, fade: 0.04 },
  mono: { name: 'Black & white', mono: 1, con: 0.15 },
  cool: { name: 'Ocean', temp: -0.16, tint: -0.03, con: 0.06 },
  film: { name: 'Film', fade: 0.1, sat: -0.12, temp: 0.06, grain: 0.06, con: -0.04 },
  vintage: { name: 'Vintage', sepia: 0.7, fade: 0.08, vignette: 0.35, grain: 0.05 },
  matte: { name: 'Matte', fade: 0.16, sat: -0.05, con: -0.08 },
  pop: { name: 'Pop', sat: 0.35, con: 0.18, vignette: 0.2 },
  noir: { name: 'Noir', mono: 1, con: 0.35, vignette: 0.45, grain: 0.04 },
};
const FREE_STYLES = ['none', 'vivid', 'warm', 'mono'];
const defEdit = () => ({ auto: false, adj: { exp: 0, con: 0, sat: 0, hi: 0, sh: 0, temp: 0, tint: 0, vib: 0 }, style: 'none', styleAmt: 1, retouch: { smooth: 0, glow: 0 }, restore: { on: false, str: 0.6 }, heal: [], over: [], up: { scale: 1, sharp: 0 } });
const PREMIUM_LABELS = { adv: 'Highlights, shadows, temperature, tint and vibrance', style: 'Premium styles', retouch: 'Portrait retouch', restore: 'Photo restoration', heal: 'Object and spot removal', over: 'Text and stickers', up: 'Upscale and sharpen' };
function premiumUsed(e) {
  if (!e) return [];
  const u = [];
  if (e.adj.hi || e.adj.sh || e.adj.temp || e.adj.tint || e.adj.vib) u.push('adv');
  if (!FREE_STYLES.includes(e.style)) u.push('style');
  if (e.retouch.smooth || e.retouch.glow) u.push('retouch');
  if (e.restore.on) u.push('restore');
  if (e.heal.length) u.push('heal');
  if (e.over.length) u.push('over');
  if (e.up.scale > 1 || e.up.sharp) u.push('up');
  return u;
}
function stripEdit(e) { if (!e) return e; const f = defEdit(); return { ...f, auto: e.auto, adj: { ...f.adj, exp: e.adj.exp, con: e.adj.con, sat: e.adj.sat }, style: FREE_STYLES.includes(e.style) ? e.style : 'none', styleAmt: e.styleAmt }; }
const isPremium = () => { if (payMode()) return !!S.ent?.premium; try { return localStorage.getItem('tripedit:plan') === 'premium'; } catch (e) { return S.premium === true; } };

function blurCopy(c, radius) {
  const k = Math.max(1, radius), s = canvasOf(Math.max(1, c.width / k), Math.max(1, c.height / k)), sx = s.getContext('2d');
  sx.imageSmoothingQuality = 'high'; sx.drawImage(c, 0, 0, s.width, s.height);
  const o = canvasOf(c.width, c.height), ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(s, 0, 0, o.width, o.height); return o;
}
const px = c => { const x = c.getContext('2d', { willReadFrequently: true }); return [x, x.getImageData(0, 0, c.width, c.height)]; };
const isSkinPx = (r, g, b) => { const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b, l = 0.299 * r + 0.587 * g + 0.114 * b; return cb >= 77 && cb <= 127 && cr >= 138 && cr <= 173 && r > g && l > 45 && l < 240; };

/* restoration for old or damaged prints: dust and scratch removal, fade and colour-cast repair, light denoise */
function restorePass(c, str) {
  const [x, im] = px(c), d = im.data, w = c.width, h = c.height, src = new Uint8ClampedArray(d);
  const th = 60 - str * 35, a = new Array(9);
  for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) {
    const i = (y * w + xx) * 4;
    for (let ch = 0; ch < 3; ch++) {
      let k = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) a[k++] = src[i + (dy * w + dx) * 4 + ch];
      a.sort((p, q) => p - q); if (Math.abs(src[i + ch] - a[4]) > th) d[i + ch] = a[4];
    }
  }
  const hist = [0, 1, 2].map(() => new Uint32Array(256)); for (let i = 0; i < d.length; i += 4) { hist[0][d[i]]++; hist[1][d[i + 1]]++; hist[2][d[i + 2]]++; }
  const n = w * h, lut = hist.map(hh => { let acc = 0, lo = 0, hi = 255; for (let v = 0; v < 256; v++) { acc += hh[v]; if (acc < n * 0.005) lo = v; if (acc <= n * 0.995) hi = v; } const L = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) L[v] = clamp((v - lo) / Math.max(20, hi - lo), 0, 1) * 255 * str + v * (1 - str); return L; });
  const sat = 0.25 * str;
  for (let i = 0; i < d.length; i += 4) { const r = lut[0][d[i]], g = lut[1][d[i + 1]], b = lut[2][d[i + 2]], m = (r + g + b) / 3; d[i] = r + (r - m) * sat; d[i + 1] = g + (g - m) * sat; d[i + 2] = b + (b - m) * sat; }
  x.putImageData(im, 0, 0);
  const bl = blurCopy(c, 2); const [, bi] = px(bl), bd = bi.data; const [x2, im2] = px(c), d2 = im2.data;
  for (let i = 0; i < d2.length; i += 4) { const diff = Math.abs(d2[i] - bd[i]) + Math.abs(d2[i + 1] - bd[i + 1]) + Math.abs(d2[i + 2] - bd[i + 2]); const k = diff < 24 ? 0.6 * str : 0; for (let ch = 0; ch < 3; ch++) d2[i + ch] += (bd[i + ch] - d2[i + ch]) * k; }
  x2.putImageData(im2, 0, 0);
}

/* object and spot removal: multi-scale fill of the brushed area, with matched grain */
function healPass(c, strokes) {
  const W = c.width, H = c.height, S0 = Math.max(W, H);
  const m = canvasOf(W, H), mx = m.getContext('2d'); mx.strokeStyle = mx.fillStyle = '#fff'; mx.lineCap = mx.lineJoin = 'round';
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (const s of strokes) {
    const r = s.r * S0; mx.lineWidth = r * 2; mx.beginPath();
    s.pts.forEach(([u, v], i) => { const X = u * W, Y = v * H; i ? mx.lineTo(X, Y) : mx.moveTo(X, Y); x0 = Math.min(x0, X - r); y0 = Math.min(y0, Y - r); x1 = Math.max(x1, X + r); y1 = Math.max(y1, Y + r); });
    if (s.pts.length === 1) { mx.arc(s.pts[0][0] * W, s.pts[0][1] * H, r, 0, 7); mx.fill(); } else mx.stroke();
  }
  const pad = Math.max(x1 - x0, y1 - y0) * 0.6 + 8;
  const bx = Math.max(0, Math.floor(x0 - pad)), by = Math.max(0, Math.floor(y0 - pad)), bw = Math.min(W, Math.ceil(x1 + pad)) - bx, bh = Math.min(H, Math.ceil(y1 + pad)) - by;
  if (bw < 2 || bh < 2) return;
  const ctx = c.getContext('2d', { willReadFrequently: true }), im = ctx.getImageData(bx, by, bw, bh), md = mx.getImageData(bx, by, bw, bh).data;
  const n = bw * bh, img = new Float32Array(n * 3), known = new Uint8Array(n);
  for (let i = 0; i < n; i++) { known[i] = md[i * 4] < 128 ? 1 : 0; for (let ch = 0; ch < 3; ch++) img[i * 3 + ch] = im.data[i * 4 + ch]; }
  const fill = (img, known, w, h) => {
    if (Math.max(w, h) > 8) {
      const cw = Math.ceil(w / 2), chh = Math.ceil(h / 2), ci = new Float32Array(cw * chh * 3), ck = new Uint8Array(cw * chh);
      for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) { let s0 = 0, s1 = 0, s2 = 0, k = 0; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) { const X = x * 2 + dx, Y = y * 2 + dy; if (X < w && Y < h && known[Y * w + X]) { const j = (Y * w + X) * 3; s0 += img[j]; s1 += img[j + 1]; s2 += img[j + 2]; k++; } } const o = y * cw + x; if (k) { ci[o * 3] = s0 / k; ci[o * 3 + 1] = s1 / k; ci[o * 3 + 2] = s2 / k; ck[o] = 1; } }
      fill(ci, ck, cw, chh);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (known[i]) continue; const o = (Math.min(chh - 1, y >> 1) * cw + Math.min(cw - 1, x >> 1)) * 3; img[i * 3] = ci[o]; img[i * 3 + 1] = ci[o + 1]; img[i * 3 + 2] = ci[o + 2]; }
    } else {
      const k2 = known.slice(); let left = k2.reduce((a, b) => a + (1 - b), 0), guard = 0;
      while (left && guard++ < 200) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (k2[i]) continue; let s = [0, 0, 0], k = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && k2[Y * w + X]) { for (let ch = 0; ch < 3; ch++) s[ch] += img[(Y * w + X) * 3 + ch]; k++; } } if (k) { for (let ch = 0; ch < 3; ch++) img[i * 3 + ch] = s[ch] / k; k2[i] = 1; left--; } }
    }
    for (let it = 0; it < 6; it++) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (known[i]) continue; for (let ch = 0; ch < 3; ch++) img[i * 3 + ch] = (img[(i - 1) * 3 + ch] + img[(i + 1) * 3 + ch] + img[(i - w) * 3 + ch] + img[(i + w) * 3 + ch]) / 4; }
  };
  // grain: match the noise level of the surroundings so the patch doesn't look smeared
  let gs = 0, gn = 0; for (let y = 1; y < bh - 1; y++) for (let x = 1; x < bw - 1; x++) { const i = y * bw + x; if (known[i] && known[i + 1]) { const dlt = img[i * 3 + 1] - img[(i + 1) * 3 + 1]; gs += dlt * dlt; gn++; } }
  const sigma = gn ? Math.min(18, Math.sqrt(gs / gn / 2)) : 0;
  fill(img, known, bw, bh);
  const d = im.data;
  for (let i = 0; i < n; i++) { if (known[i]) continue; const a = md[i * 4] / 255, g = (Math.random() + Math.random() + Math.random() - 1.5) * sigma * 1.4; for (let ch = 0; ch < 3; ch++) d[i * 4 + ch] = d[i * 4 + ch] * (1 - a) + (img[i * 3 + ch] + g) * a; }
  ctx.putImageData(im, bx, by);
}

/* colour: exposure, contrast, highlights, shadows, white balance, saturation, vibrance, plus the style */
function colorPass(c, adj, st, amt) {
  st = st || {}; const A = k => (st[k] || 0) * amt;
  const exp = adj.exp, con = adj.con + A('con'), sat = adj.sat + A('sat'), vib = adj.vib, temp = adj.temp + A('temp'), tint = adj.tint + A('tint'), fade = A('fade'), mono = A('mono'), sepia = A('sepia'), grain = A('grain'), hi = adj.hi, sh = adj.sh;
  if (!exp && !con && !sat && !vib && !temp && !tint && !fade && !mono && !sepia && !grain && !hi && !sh) return;
  const lut = new Float32Array(256), ef = 2 ** exp;
  for (let v = 0; v < 256; v++) { let y = v * ef; y = (y - 128) * (1 + con) + 128; y = fade * 255 * 0.14 + y * (1 - fade * 0.14); lut[v] = y; }
  const [x, im] = px(c), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    let r = lut[d[i]] + temp * 40, g = lut[d[i + 1]] - tint * 40, b = lut[d[i + 2]] - temp * 40;
    if (hi || sh) { const l = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0.001, 1); const nl = l + sh * 0.45 * (1 - l) ** 2 * l ** 0.5 + hi * 0.45 * l ** 2 * (1 - l) ** 0.3; const f = nl / l; r *= f; g *= f; b *= f; }
    const m = (r + g + b) / 3;
    if (sat) { r = m + (r - m) * (1 + sat); g = m + (g - m) * (1 + sat); b = m + (b - m) * (1 + sat); }
    if (vib) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx > 0 ? (mx - mn) / mx : 0; let k = vib * (1 - s); if (isSkinPx(r, g, b)) k *= 0.3; r = m + (r - m) * (1 + k); g = m + (g - m) * (1 + k); b = m + (b - m) * (1 + k); }
    if (mono) { const l = 0.3 * r + 0.59 * g + 0.11 * b; r += (l - r) * mono; g += (l - g) * mono; b += (l - b) * mono; }
    if (sepia) { const sr = 0.393 * r + 0.769 * g + 0.189 * b, sg = 0.349 * r + 0.686 * g + 0.168 * b, sb = 0.272 * r + 0.534 * g + 0.131 * b; r += (sr - r) * sepia; g += (sg - g) * sepia; b += (sb - b) * sepia; }
    if (grain) { const n = (Math.random() - 0.5) * grain * 255; r += n; g += n; b += n; }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  x.putImageData(im, 0, 0);
  const vg = A('vignette'); if (vg) { const W = c.width, Hh = c.height, gr = x.createRadialGradient(W / 2, Hh / 2, Math.min(W, Hh) * 0.35, W / 2, Hh / 2, Math.hypot(W, Hh) / 2); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${vg * 0.75})`); x.fillStyle = gr; x.fillRect(0, 0, W, Hh); }
}
/* portrait retouch: smooth skin texture (keeping eyes and edges crisp) and add a soft warm glow */
function retouchPass(c, rt) {
  const bl = blurCopy(c, Math.max(3, Math.round(Math.max(c.width, c.height) / 180))); const [, bi] = px(bl), bd = bi.data; const [x, im] = px(c), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2]; if (!isSkinPx(r, g, b)) continue;
    const diff = Math.abs(r - bd[i]) + Math.abs(g - bd[i + 1]) + Math.abs(b - bd[i + 2]); const edge = clamp(1 - (diff - 18) / 40, 0, 1);
    const k = rt.smooth * 0.85 * edge; d[i] = r + (bd[i] - r) * k + rt.glow * 14; d[i + 1] = g + (bd[i + 1] - g) * k + rt.glow * 9; d[i + 2] = b + (bd[i + 2] - b) * k + rt.glow * 4;
  }
  x.putImageData(im, 0, 0);
}
/* "AI" one-click enhancer extra: local contrast (clarity) on top of the auto exposure/white balance fix */
function clarityPass(c, amt) {
  const bl = blurCopy(c, Math.max(8, Math.round(Math.max(c.width, c.height) / 40))); const [, bi] = px(bl), bd = bi.data; const [x, im] = px(c), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 765, w = 4 * l * (1 - l); for (let ch = 0; ch < 3; ch++) d[i + ch] += (d[i + ch] - bd[i + ch]) * amt * w; }
  x.putImageData(im, 0, 0);
}
function sharpenPass(c, amt) {
  if (!amt) return; const bl = blurCopy(c, 2); const [, bi] = px(bl), bd = bi.data; const [x, im] = px(c), d = im.data;
  for (let i = 0; i < d.length; i += 4) for (let ch = 0; ch < 3; ch++) { const df = d[i + ch] - bd[i + ch]; if (Math.abs(df) > 2) d[i + ch] += df * amt * 1.4; }
  x.putImageData(im, 0, 0);
}
function upscaleCanvas(c, scale) {
  let cur = c; let s = 1;
  while (s < scale) { const n = canvasOf(cur.width * 2, cur.height * 2), nx = n.getContext('2d'); nx.imageSmoothingQuality = 'high'; nx.drawImage(cur, 0, 0, n.width, n.height); cur = n; s *= 2; }
  return cur;
}
const STICKERS = {
  heart: 'M12 21s-7.5-4.6-9.6-9.2C.9 8.3 3.3 4 7 4c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.7 0 6.1 4.3 4.6 7.8C19.5 16.4 12 21 12 21z',
  star: 'M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.6 5.7 21.1l1.5-7L2 9.3l7-.8z',
  sun: 'M12 7a5 5 0 1 1 0 10a5 5 0 1 1 0-10z M11 0h2v4h-2z M11 20h2v4h-2z M0 11h4v2H0z M20 11h4v2h-4z M3.5 5L5 3.5l2.8 2.8-1.5 1.5z M16.2 17.7l1.5-1.5 2.8 2.8-1.5 1.5z M3.5 19l2.8-2.8 1.5 1.5L5 20.5z M16.2 6.3L19 3.5 20.5 5l-2.8 2.8z',
  pin: 'M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z',
  plane: 'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z',
  wave: 'M2 14c2.5 0 2.5-3 5-3s2.5 3 5 3 2.5-3 5-3 2.5 3 5 3v3c-2.5 0-2.5-3-5-3s-2.5 3-5 3-2.5-3-5-3-2.5 3-5 3z',
};
const FONTS = { bold: '800 {s}px system-ui,-apple-system,Segoe UI,Roboto,sans-serif', serif: '700 {s}px Georgia,"Times New Roman",serif', script: 'italic 600 {s}px "Brush Script MT","Segoe Script","Snell Roundhand",cursive' };
function drawOverlays(c, over, boxes) {
  if (!over?.length) return; const x = c.getContext('2d'), W = c.width, Hh = c.height;
  over.forEach((o, i) => {
    const s = o.s * W, cx = o.x * W, cy = o.y * Hh; x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = s * 0.12; x.fillStyle = o.color || '#fff';
    let bw, bh;
    if (o.type === 'text') {
      x.font = FONTS[o.font || 'bold'].replace('{s}', s.toFixed(1)); x.textAlign = 'center'; x.textBaseline = 'middle';
      const lines = String(o.text).split('\n'); bw = Math.max(...lines.map(l => x.measureText(l).width)) + s * 0.4; bh = lines.length * s * 1.15 + s * 0.2;
      if (o.bg) { x.shadowBlur = 0; x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.roundRect ? x.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, s * 0.25) : x.rect(cx - bw / 2, cy - bh / 2, bw, bh); x.fill(); x.fillStyle = o.color || '#fff'; }
      lines.forEach((l, k) => x.fillText(l, cx, cy + (k - (lines.length - 1) / 2) * s * 1.15));
    } else {
      const p = new Path2D(STICKERS[o.kind] || STICKERS.heart); bw = bh = s; x.translate(cx - s / 2, cy - s / 2); x.scale(s / 24, s / 24); x.fill(p, 'evenodd');
    }
    x.restore(); if (boxes) boxes[i] = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
  });
}
/* the whole recipe, applied to a copy; the original file is never touched */
function editPipeline(c, it, P, opt = {}) {
  const e = opt.strip ? stripEdit(it.edit) : it.edit;
  const auto = (P.settings.enhance && !it.enhOff) || e?.auto;
  if (!e) { if (auto) applyEnh(c, enhParams(it.m)); return c; }
  if (e.restore.on) restorePass(c, e.restore.str);
  if (e.heal.length) healPass(c, e.heal);
  if (auto) applyEnh(c, enhParams(it.m));
  if (e.auto) clarityPass(c, 0.35);
  colorPass(c, e.adj, STYLES_P[e.style], e.styleAmt);
  if (e.retouch.smooth || e.retouch.glow) retouchPass(c, e.retouch);
  if (opt.sharpen !== false && e.up.sharp && e.up.scale === 1) sharpenPass(c, e.up.sharp);
  drawOverlays(c, e.over, opt.boxes);
  return c;
}
async function editedThumb(P, it) {
  const src = S.orig.get(it.id) || S.thumbs.get(it.id); const im = new Image(); im.src = src; await im.decode();
  const c = scaled(im, 720); editPipeline(c, it, P); return toBlob(c, 'image/jpeg', 0.85);
}
