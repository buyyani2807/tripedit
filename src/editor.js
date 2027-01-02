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
  teal: { name: 'Teal & orange', con: 0.12, sat: 0.12, ts: [-14, 6, 22], th: [20, 6, -16] },
  gold: { name: 'Gold film', temp: 0.14, sat: 0.12, fade: 0.06, grain: 0.05, th: [14, 8, -10] },
  green: { name: 'Green film', fade: 0.09, sat: -0.08, ts: [-6, 12, 4], th: [6, 4, -6], grain: 0.05 },
  instant: { name: 'Instant', fade: 0.18, con: -0.06, sat: -0.06, ts: [-4, 8, 16], th: [14, 8, -4], vignette: 0.18 },
  y2k: { name: 'Y2K digicam', con: 0.2, sat: 0.18, temp: -0.08, th: [6, 6, 12] },
  moody: { name: 'Moody', con: 0.12, sat: -0.28, ts: [-10, 2, 10], fade: 0.05, vignette: 0.3 },
  sunset: { name: 'Sunset', sat: 0.2, temp: 0.12, ts: [10, -6, 18], th: [22, 6, -6] },
  bolly: { name: 'Bollywood', sat: 0.38, con: 0.14, temp: 0.08, th: [10, 4, -6] },
  neon: { name: 'Neon night', sat: 0.3, con: 0.2, ts: [14, -10, 30], th: [-4, 10, 14] },
  pastel: { name: 'Pastel', sat: -0.22, fade: 0.14, con: -0.1, th: [8, 2, 10] },
  retro: { name: 'Retro 90s', sepia: 0.3, sat: 0.18, con: 0.08, grain: 0.05, th: [12, 4, -4] },
};
const FREE_STYLES = ['none', 'vivid', 'warm', 'mono'];
const defEdit = () => ({ auto: false, adj: { exp: 0, con: 0, sat: 0, hi: 0, sh: 0, temp: 0, tint: 0, vib: 0 }, style: 'none', styleAmt: 1, retouch: { smooth: 0, glow: 0, teeth: 0, eyes: 0, faces: null }, skin: { k: 'none', fine: 0, med: 0, big: 0, even: 0, warm: 0, bright: 0, range: 0.5 }, fin: { k: 'none', spots: 0, shine: 0, under: 0, sculpt: 0, blush: 0, lips: 0, brows: 0, lipc: 'rose' }, nr: { k: 'none', lum: 0, col: 0, det: 0.5, sharp: 0 }, ...PRO_DEF(), restore: { on: false, str: 0.6 }, heal: [], over: [], fx: { k: 'none', amt: 1 }, geo: { r: 0, fh: false, fv: false, a: 0, c: null, asp: 'free' }, up: { scale: 1, sharp: 0 }, bg: { mode: 'none', mask: 0, color: '#ffffff', blur: 0.6, photo: null, people: true, taps: [] }, draw: [], art: { k: 'none', amt: 1 }, fit: { asp: 'none', bg: 'blur', color: '#ffffff', frame: 'none', cap: '' } });
const PREMIUM_LABELS = { adv: 'Highlights, shadows, temperature, tint and vibrance', style: 'Premium styles', retouch: 'Portrait retouch', noise: 'Noise cleanup', look: 'Colour looks', pro: 'Colour and light', lite: 'Light effects', bw: 'Black and white studio', fab: 'Dress and backdrop clean-up', deb: 'Sharpening soft photos', restore: 'Photo restoration', heal: 'Object and spot removal', over: 'Text, stickers and drawing', art: 'Premium art looks', up: 'Upscale and sharpen', bg: 'Background removal and replacement' };
function premiumUsed(e) {
  if (!e) return [];
  const u = [];
  if (e.adj.hi || e.adj.sh || e.adj.temp || e.adj.tint || e.adj.vib) u.push('adv');
  if (!FREE_STYLES.includes(e.style)) u.push('style');
  if (e.retouch.smooth || e.retouch.glow || e.retouch.teeth || e.retouch.eyes || skinOn(e.skin) || finOn(e.fin)) u.push('retouch');
  if (nrOn(e.nr)) u.push('noise');
  for (const [k, on] of [['look', lookOn], ['pro', proOn], ['lite', liteOn], ['bw', bwOn], ['fab', fabOn], ['deb', debOn]]) if (on(e[k])) u.push(k);
  if (e.restore.on) u.push('restore');
  if (e.heal.length) u.push('heal');
  if (e.over.length || e.draw?.length) u.push('over');
  if (e.art && !FREE_ART.includes(e.art.k)) u.push('art');
  if (e.up.scale > 1 || e.up.sharp) u.push('up');
  if (e.bg && e.bg.mode !== 'none' && e.bg.mask) u.push('bg');
  return u;
}
function stripEdit(e) { if (!e) return e; const f = defEdit(); return { ...f, auto: e.auto, adj: { ...f.adj, exp: e.adj.exp, con: e.adj.con, sat: e.adj.sat }, style: FREE_STYLES.includes(e.style) ? e.style : 'none', styleAmt: e.styleAmt, fx: e.fx || f.fx, geo: e.geo || f.geo, fit: e.fit || f.fit, art: e.art && FREE_ART.includes(e.art.k) ? e.art : f.art }; }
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

/* object and spot removal: exemplar (PatchMatch) inpainting.
   The brushed area is rebuilt from real patches of the surrounding photo, coarse to fine, so texture and lines
   (walls, roads, foliage) carry through instead of a blurry smear. Runs on a working copy of at most ~340px per region,
   then copies full-resolution pixels using the found offsets, so exports stay sharp. */
const HEAL_CACHE = new Map();
function rng32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function dilateMask(m, w, h, r) {
  if (r <= 0) return m.slice();
  const t = new Uint8Array(w * h), o = new Uint8Array(w * h), ps = new Int32Array(Math.max(w, h) + 1);
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) ps[x + 1] = ps[x] + m[y * w + x]; for (let x = 0; x < w; x++) t[y * w + x] = ps[Math.min(w, x + r + 1)] - ps[Math.max(0, x - r)] > 0 ? 1 : 0; }
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) ps[y + 1] = ps[y] + t[y * w + x]; for (let y = 0; y < h; y++) o[y * w + x] = ps[Math.min(h, y + r + 1)] - ps[Math.max(0, y - r)] > 0 ? 1 : 0; }
  return o;
}
function boxBlurMask(m, w, h, r) {
  const t = new Float32Array(w * h), o = new Float32Array(w * h), ps = new Float64Array(Math.max(w, h) + 1), k = 2 * r + 1;
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) ps[x + 1] = ps[x] + m[y * w + x]; for (let x = 0; x < w; x++) t[y * w + x] = (ps[Math.min(w, x + r + 1)] - ps[Math.max(0, x - r)]) / k; }
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) ps[y + 1] = ps[y] + t[y * w + x]; for (let y = 0; y < h; y++) o[y * w + x] = (ps[Math.min(h, y + r + 1)] - ps[Math.max(0, y - r)]) / k; }
  return o;
}
/* smooth multi-scale fill: used to seed the coarsest level, and as a fallback when there is almost no surrounding photo */
function diffuseFill(img, known, w, h) {
  if (Math.max(w, h) > 8) {
    const cw = Math.ceil(w / 2), chh = Math.ceil(h / 2), ci = new Float32Array(cw * chh * 3), ck = new Uint8Array(cw * chh);
    for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) { let s0 = 0, s1 = 0, s2 = 0, k = 0; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) { const X = x * 2 + dx, Y = y * 2 + dy; if (X < w && Y < h && known[Y * w + X]) { const j = (Y * w + X) * 3; s0 += img[j]; s1 += img[j + 1]; s2 += img[j + 2]; k++; } } const o = y * cw + x; if (k) { ci[o * 3] = s0 / k; ci[o * 3 + 1] = s1 / k; ci[o * 3 + 2] = s2 / k; ck[o] = 1; } }
    diffuseFill(ci, ck, cw, chh);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (known[i]) continue; const o = (Math.min(chh - 1, y >> 1) * cw + Math.min(cw - 1, x >> 1)) * 3; img[i * 3] = ci[o]; img[i * 3 + 1] = ci[o + 1]; img[i * 3 + 2] = ci[o + 2]; }
  } else {
    const k2 = known.slice(); let left = k2.reduce((a, b) => a + (1 - b), 0), guard = 0;
    while (left && guard++ < 200) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (k2[i]) continue; const s = [0, 0, 0]; let k = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && k2[Y * w + X]) { for (let ch = 0; ch < 3; ch++) s[ch] += img[(Y * w + X) * 3 + ch]; k++; } } if (k) { for (let ch = 0; ch < 3; ch++) img[i * 3 + ch] = s[ch] / k; k2[i] = 1; left--; } }
  }
  for (let it = 0; it < 6; it++) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (known[i]) continue; for (let ch = 0; ch < 3; ch++) img[i * 3 + ch] = (img[(i - 1) * 3 + ch] + img[(i + 1) * 3 + ch] + img[(i - w) * 3 + ch] + img[(i + w) * 3 + ch]) / 4; }
}
function healPass(c, strokes) {
  const W = c.width, H = c.height, S0 = Math.max(W, H);
  // one region per cluster of nearby strokes, so two small spots far apart don't become one huge, low-detail job
  const groups = strokes.map(s => { const r = s.r * S0; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [u, v] of s.pts) { x0 = Math.min(x0, u * W - r); y0 = Math.min(y0, v * H - r); x1 = Math.max(x1, u * W + r); y1 = Math.max(y1, v * H + r); } return { x0, y0, x1, y1 }; });
  const padOf = g => Math.max(g.x1 - g.x0, g.y1 - g.y0) * 0.6 + 12;
  for (let merged = true; merged;) {
    merged = false;
    outer: for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i], b = groups[j], pa = padOf(a), pb = padOf(b);
      if (a.x0 - pa < b.x1 + pb && b.x0 - pb < a.x1 + pa && a.y0 - pa < b.y1 + pb && b.y0 - pb < a.y1 + pa) { a.x0 = Math.min(a.x0, b.x0); a.y0 = Math.min(a.y0, b.y0); a.x1 = Math.max(a.x1, b.x1); a.y1 = Math.max(a.y1, b.y1); groups.splice(j, 1); merged = true; break outer; }
    }
  }
  const key0 = JSON.stringify(strokes);
  for (const g of groups) healRegion(c, g, strokes, key0);
}
function healRegion(c, g, strokes, key0, paint) {
  const W = c.width, H = c.height, S0 = Math.max(W, H);
  const size = Math.max(g.x1 - g.x0, g.y1 - g.y0), pad = size * 1.25 + 16;
  const bx = Math.max(0, Math.floor(g.x0 - pad)), by = Math.max(0, Math.floor(g.y0 - pad)), bw = Math.min(W, Math.ceil(g.x1 + pad)) - bx, bh = Math.min(H, Math.ceil(g.y1 + pad)) - by;
  if (bw < 2 || bh < 2) return;
  const ctx = c.getContext('2d', { willReadFrequently: true }), im = ctx.getImageData(bx, by, bw, bh), d = im.data, n = bw * bh;
  // cache: the editor re-renders on every slider move; the same strokes on the same pixels give the same result
  let hs = 0; const step = Math.max(4, (Math.floor(d.length / 3000) >> 2) << 2) + 1; for (let i = 0; i < d.length; i += step) hs = (Math.imul(hs, 31) + d[i]) | 0;
  const key = [W, H, bx, by, bw, bh, hs, key0].join('|'), hit = HEAL_CACHE.get(key);
  if (hit) { ctx.putImageData(hit, bx, by); return; }
  // mask: every stroke (a neighbour's object must never be copied in), grown a little to swallow halos around the object
  const mc = canvasOf(bw, bh), mx = mc.getContext('2d'); mx.translate(-bx, -by); mx.strokeStyle = mx.fillStyle = '#fff'; mx.lineCap = mx.lineJoin = 'round';
  if (paint) paint(mx); else for (const s of strokes) {
    const r = s.r * S0 * 1.06 + 1.5; mx.lineWidth = r * 2; mx.beginPath();
    s.pts.forEach(([u, v], i) => i ? mx.lineTo(u * W, v * H) : mx.moveTo(u * W, v * H));
    if (s.pts.length === 1) { mx.arc(s.pts[0][0] * W, s.pts[0][1] * H, r, 0, 7); mx.fill(); } else mx.stroke();
  }
  const md = mx.getImageData(0, 0, bw, bh).data, holeF = new Uint8Array(n);
  let nHole = 0; for (let i = 0; i < n; i++) if (md[i * 4 + 3] > 10) { holeF[i] = 1; nHole++; }
  if (!nHole) return;
  // feathered edge: fully replaced inside the brush, blending out over a few pixels
  const fr = Math.max(1, Math.round(size * 0.015)), bl = boxBlurMask(holeF, bw, bh, fr), alpha = new Float32Array(n);
  for (let i = 0; i < n; i++) alpha[i] = holeF[i] ? 1 : Math.min(1, bl[i] * 2);
  const rnd = rng32(hs ^ key0.length * 2654435761);
  // working copy, small enough for an exhaustive patch search
  const s = Math.min(1, 200 / Math.max(bw, bh)), w0 = Math.max(1, Math.round(bw * s)), h0 = Math.max(1, Math.round(bh * s));
  const R = Math.max(3, Math.min(6, Math.round(Math.min(w0, h0) / 32))), P = 2 * R + 1; // bigger patches keep more context, fewer stray copies
  const done = out => { // out: Float32 rgb at full res for the synthesis area
    for (let i = 0; i < n; i++) { const a = alpha[i]; if (!a) continue; for (let ch = 0; ch < 3; ch++) d[i * 4 + ch] = d[i * 4 + ch] * (1 - a) + out[i * 3 + ch] * a; }
    ctx.putImageData(im, bx, by); HEAL_CACHE.set(key, im); if (HEAL_CACHE.size > 8) HEAL_CACHE.delete(HEAL_CACHE.keys().next().value);
  };
  const fallback = () => { // almost no surrounding photo to copy from: smooth fill with matched grain
    const img = new Float32Array(n * 3), known = new Uint8Array(n); let gs = 0, gn = 0;
    for (let i = 0; i < n; i++) { known[i] = alpha[i] ? 0 : 1; for (let ch = 0; ch < 3; ch++) img[i * 3 + ch] = d[i * 4 + ch]; }
    for (let i = 1; i < n; i++) if (known[i] && known[i - 1]) { const t = d[i * 4 + 1] - d[i * 4 - 3]; gs += t * t; gn++; }
    diffuseFill(img, known, bw, bh); const sg = gn ? Math.min(18, Math.sqrt(gs / gn / 2)) : 0;
    for (let i = 0; i < n; i++) if (!known[i]) { const gr = (rnd() + rnd() + rnd() - 1.5) * sg * 1.4; for (let ch = 0; ch < 3; ch++) img[i * 3 + ch] += gr; }
    done(img);
  };
  if (Math.min(w0, h0) < P + 2) return fallback();
  const wc = canvasOf(w0, h0), wx = wc.getContext('2d', { willReadFrequently: true }), rc = canvasOf(bw, bh); rc.getContext('2d').putImageData(im, 0, 0);
  wx.imageSmoothingQuality = 'high'; wx.drawImage(rc, 0, 0, w0, h0); const wd = wx.getImageData(0, 0, w0, h0).data;
  let hole = new Uint8Array(w0 * h0);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (alpha[y * bw + x]) hole[Math.min(h0 - 1, Math.floor(y * s)) * w0 + Math.min(w0 - 1, Math.floor(x * s))] = 1;
  if (s < 1) hole = dilateMask(hole, w0, h0, 1); // downscaling bleeds the object into its neighbours
  // exemplar inpainting (Criminisi): fill the edge of the hole patch by patch, most confident and most "line-like" spots
  // first, each time copying the best-matching whole patch from the photo. Lines run into the hole and texture stays real.
  // Run first on a tiny copy to get the overall layout (road here, wall there), then at working size guided by it,
  // so a stray patch (a shoe, a bit of dress) can't take over the fill.
  const exemplar = (I, hole, w, h, R, guide, gW, gB) => {
    const N = w * h, Lum = new Float32Array(N); for (let i = 0; i < N; i++) Lum[i] = 0.3 * I[i * 3] + 0.59 * I[i * 3 + 1] + 0.11 * I[i * 3 + 2];
    const holeD = dilateMask(hole, w, h, R), src = [];
    for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) if (!holeD[y * w + x]) src.push(y * w + x);
    // colours seen right around the hole; source patches full of other colours are penalised
    const ring = dilateMask(hole, w, h, 2 * R), seen = new Uint16Array(512), ok = new Uint8Array(512), bin = i => ((I[i * 3] >> 5) << 6) | ((I[i * 3 + 1] >> 5) << 3) | (I[i * 3 + 2] >> 5);
    for (let i = 0; i < N; i++) if (ring[i] && !hole[i]) seen[bin(i)]++;
    for (let b = 0; b < 512; b++) if (seen[b] > 1) { const r0 = b >> 6, g0 = (b >> 3) & 7, b0 = b & 7; for (let dr = -1; dr <= 1; dr++) for (let dg = -1; dg <= 1; dg++) for (let db = -1; db <= 1; db++) { const r1 = r0 + dr, g1 = g0 + dg, b1 = b0 + db; if (r1 >= 0 && g1 >= 0 && b1 >= 0 && r1 < 8 && g1 < 8 && b1 < 8) ok[(r1 << 6) | (g1 << 3) | b1] = 1; } }
    const foreign = new Float32Array(N); for (let i = 0; i < N; i++) foreign[i] = ok[bin(i)] ? 0 : 1;
    const ff = boxBlurMask(foreign, w, h, R), srcAll = src.splice(0); for (const t of srcAll) if (ff[t] < 0.35) src.push(t);
    if (src.length < 30) src.push(...srcAll);
    if (src.length < 30) return null;
    let Ib = null; // the guide is blurry, so compare it with a blurred copy of each source (otherwise flat patches always win)
    if (guide) { Ib = new Float32Array(N * 3); const one = new Float32Array(N), gr = Math.max(1, Math.round(gB)); for (let ch = 0; ch < 3; ch++) { for (let i = 0; i < N; i++) one[i] = I[i * 3 + ch]; const b = boxBlurMask(one, w, h, gr); for (let i = 0; i < N; i++) Ib[i * 3 + ch] = b[i]; } }
    const loc = 0.12 * (200 / Math.max(w, h)) ** 2; // pull towards nearby sources, the same at every size
    const K = new Uint8Array(N), conf = new Float32Array(N), off = new Int32Array(N); // off: where each pixel came from (relative)
    for (let i = 0; i < N; i++) if (!hole[i]) { K[i] = 1; conf[i] = 1; }
    let left = 0; for (let i = 0; i < N; i++) if (!K[i]) left++;
    const isFront = i => { if (K[i]) return false; const x = i % w, y = (i / w) | 0; return (x > 0 && K[i - 1]) || (x < w - 1 && K[i + 1]) || (y > 0 && K[i - w]) || (y < h - 1 && K[i + w]); };
    const front = new Set(); for (let i = 0; i < N; i++) if (isFront(i)) front.add(i);
    const pat = []; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) pat.push([dx, dy]);
    const priority = p => {
      const x = p % w, y = (p / w) | 0; let cs = 0, cn = 0, gx = 0, gy = 0, gm = 0, nx = 0, ny = 0;
      for (const [dx, dy] of pat) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; cs += conf[j]; cn++;
        if (K[j] && X > 0 && Y > 0 && X < w - 1 && Y < h - 1 && K[j - 1] && K[j + 1] && K[j - w] && K[j + w]) { const ix = (Lum[j + 1] - Lum[j - 1]) / 2, iy = (Lum[j + w] - Lum[j - w]) / 2, m = ix * ix + iy * iy; if (m > gm) { gm = m; gx = ix; gy = iy; } }
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && K[Y * w + X]) { nx -= dx; ny -= dy; } }
      const nl = Math.hypot(nx, ny) || 1, data = Math.abs(-gy * nx / nl + gx * ny / nl) / 255; // isophote (gradient turned 90°) against the fill-front normal
      return (cs / cn) * (data + 0.02);
    };
    for (let step = 0; left > 0 && front.size && step < 20000; step++) {
      let bp = -1, bpr = -1; for (const p of front) { const pr = priority(p); if (pr > bpr) { bpr = pr; bp = p; } }
      const px = Math.min(w - 1 - R, Math.max(R, bp % w)), py = Math.min(h - 1 - R, Math.max(R, (bp / w) | 0)), c = py * w + px;
      const kn = [], un = []; for (const [dx, dy] of pat) { const o = dy * w + dx; (K[c + o] ? kn : un).push(o); }
      if (!un.length) { front.delete(bp); continue; }
      let best = Infinity, bt = src[(rnd() * src.length) | 0];
      if (kn.length || guide) {
        for (const t of src) {
          let e = ((t % w - px) ** 2 + (((t / w) | 0) - py) ** 2) * loc * kn.length + ff[t] * 6000 * kn.length; if (e >= best) continue;
          for (const o of kn) { const a = (c + o) * 3, b = (t + o) * 3, e0 = I[a] - I[b], e1 = I[a + 1] - I[b + 1], e2 = I[a + 2] - I[b + 2]; e += e0 * e0 + e1 * e1 + e2 * e2; if (e >= best) break; }
          if (guide && e < best) for (const o of un) { const a = (c + o) * 3, b = (t + o) * 3, e0 = guide[a] - Ib[b], e1 = guide[a + 1] - Ib[b + 1], e2 = guide[a + 2] - Ib[b + 2]; e += (e0 * e0 + e1 * e1 + e2 * e2) * gW; if (e >= best) break; }
          if (e < best) { best = e; bt = t; }
        }
      }
      const pc = conf[bp] || (() => { let cs = 0; for (const o of kn) cs += conf[c + o]; return cs / pat.length; })();
      for (const o of un) { const q = c + o, t = bt + o; I[q * 3] = I[t * 3]; I[q * 3 + 1] = I[t * 3 + 1]; I[q * 3 + 2] = I[t * 3 + 2]; Lum[q] = Lum[t]; off[q] = bt - c; K[q] = 1; conf[q] = pc; left--; front.delete(q); }
      for (const o of un) { const q = c + o, x = q % w, y = (q / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && isFront(Y * w + X)) front.add(Y * w + X); } }
    }
    return off;
  };
  const w = w0, h = h0, N = w * h, I = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) for (let ch = 0; ch < 3; ch++) I[i * 3 + ch] = wd[i * 4 + ch];
  let guide = null;
  const s2 = 64 / Math.max(w, h);
  if (s2 < 0.6) { // layout pass on a tiny copy
    const w1 = Math.max(1, Math.round(w * s2)), h1 = Math.max(1, Math.round(h * s2)), tc = canvasOf(w1, h1), tx = tc.getContext('2d', { willReadFrequently: true });
    tx.imageSmoothingQuality = 'high'; tx.drawImage(wc, 0, 0, w1, h1); const td = tx.getImageData(0, 0, w1, h1).data, I1 = new Float32Array(w1 * h1 * 3), hole1 = new Uint8Array(w1 * h1);
    for (let i = 0; i < w1 * h1; i++) for (let ch = 0; ch < 3; ch++) I1[i * 3 + ch] = td[i * 4 + ch];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (hole[y * w + x]) hole1[Math.min(h1 - 1, Math.floor(y * s2)) * w1 + Math.min(w1 - 1, Math.floor(x * s2))] = 1;
    if (Math.min(w1, h1) >= 12 && exemplar(I1, dilateMask(hole1, w1, h1, 1), w1, h1, 2, null, 0)) {
      guide = new Float32Array(N * 3);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; if (!hole[i]) continue; const fx = Math.min(w1 - 1, Math.max(0, (x + 0.5) * s2 - 0.5)), fy = Math.min(h1 - 1, Math.max(0, (y + 0.5) * s2 - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(w1 - 1, x0 + 1), y1 = Math.min(h1 - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
        for (let ch = 0; ch < 3; ch++) guide[i * 3 + ch] = (I1[(y0 * w1 + x0) * 3 + ch] * (1 - ax) + I1[(y0 * w1 + x1) * 3 + ch] * ax) * (1 - ay) + (I1[(y1 * w1 + x0) * 3 + ch] * (1 - ax) + I1[(y1 * w1 + x1) * 3 + ch] * ax) * ay;
      }
    }
  }
  const off = exemplar(I, hole, w, h, R, guide, 0.5, 0.5 / s2);
  if (!off) return fallback();
  // full resolution: copy original pixels through the offsets found above, so the fill is as sharp as the photo.
  // Neighbouring offsets are blended, which only softens the seams between copied patches.
  const out = new Float32Array(n * 3);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const i = y * bw + x; if (!alpha[i]) continue;
    const fx = x * s - 0.5, fy = y * s - 0.5, p0x = Math.floor(fx), p0y = Math.floor(fy); let a0 = 0, a1 = 0, a2 = 0, ws = 0;
    for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) {
      const qx = Math.min(w - 1, Math.max(0, p0x + dx)), qy = Math.min(h - 1, Math.max(0, p0y + dy)), q = qy * w + qx; if (!hole[q]) continue;
      const ow = (dx ? fx - p0x : 1 - (fx - p0x)) * (dy ? fy - p0y : 1 - (fy - p0y)) + 1e-4;
      const o = off[q], ox = ((o % w) + w + w / 2) % w - w / 2, oy = Math.round((o - ox) / w);
      const sx = x + Math.round(ox / s), sy = y + Math.round(oy / s); if (sx < 0 || sy < 0 || sx >= bw || sy >= bh) continue; const j = sy * bw + sx; if (alpha[j] >= 1) continue;
      a0 += d[j * 4] * ow; a1 += d[j * 4 + 1] * ow; a2 += d[j * 4 + 2] * ow; ws += ow;
    }
    if (ws > 0) { out[i * 3] = a0 / ws; out[i * 3 + 1] = a1 / ws; out[i * 3 + 2] = a2 / ws; }
    else { const p = (Math.min(h - 1, Math.max(0, Math.round(fy))) * w + Math.min(w - 1, Math.max(0, Math.round(fx)))) * 3; out[i * 3] = I[p]; out[i * 3 + 1] = I[p + 1]; out[i * 3 + 2] = I[p + 2]; }
  }
  done(out);
}

/* background: blur, colour, another photo, or transparent, behind the subject mask (white = keep) */
function bgPass(c, bg, mask, opaque) {
  const W = c.width, H = c.height, mc = canvasOf(W, H), mx = mc.getContext('2d', { willReadFrequently: true });
  mx.imageSmoothingQuality = 'high'; mx.drawImage(mask, 0, 0, W, H); const m = mx.getImageData(0, 0, W, H).data;
  const mode = bg.mode === 'remove' && opaque ? 'color' : bg.mode, col = bg.mode === 'remove' ? '#ffffff' : bg.color;
  let back = null;
  if (mode === 'blur') {
    // blur the scene with the subject pushed out first, so it doesn't leave a halo
    const k = Math.max(2, Math.round(Math.max(W, H) / 22 * (0.3 + bg.blur))), sm = canvasOf(Math.max(1, W / k * 4), Math.max(1, H / k * 4)), sx = sm.getContext('2d', { willReadFrequently: true });
    sx.drawImage(c, 0, 0, sm.width, sm.height); const sd = sx.getImageData(0, 0, sm.width, sm.height), mm = canvasOf(sm.width, sm.height), mmx = mm.getContext('2d', { willReadFrequently: true }); mmx.drawImage(mask, 0, 0, sm.width, sm.height);
    const md = mmx.getImageData(0, 0, sm.width, sm.height).data, known = new Uint8Array(sm.width * sm.height), img = new Float32Array(known.length * 3);
    for (let i = 0; i < known.length; i++) { known[i] = md[i * 4] < 90 ? 1 : 0; for (let ch = 0; ch < 3; ch++) img[i * 3 + ch] = sd.data[i * 4 + ch]; }
    diffuseFill(img, known, sm.width, sm.height); for (let i = 0; i < known.length; i++) for (let ch = 0; ch < 3; ch++) sd.data[i * 4 + ch] = img[i * 3 + ch];
    sx.putImageData(sd, 0, 0); back = blurCopy(sm, 3); const b2 = canvasOf(W, H), bx = b2.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.filter = `blur(${Math.round(k / 3)}px)`; bx.drawImage(back, 0, 0, W, H); back = b2;
  } else if (mode === 'photo') {
    const p = BGIMGS.get(bg.photo); if (!p) return; back = canvasOf(W, H); const r = cropRect(p.width, p.height, W / H, { fx: 0.5, fy: 0.5 }); back.getContext('2d').drawImage(p, r.x, r.y, r.w, r.h, 0, 0, W, H);
  } else if (mode === 'color') { back = canvasOf(W, H); const bx = back.getContext('2d'); bx.fillStyle = col; bx.fillRect(0, 0, W, H); }
  const x = c.getContext('2d', { willReadFrequently: true }), im = x.getImageData(0, 0, W, H), d = im.data;
  if (mode === 'remove') { for (let i = 0; i < d.length; i += 4) d[i + 3] = m[i]; x.putImageData(im, 0, 0); return; }
  if (!back) return; const bd = back.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  for (let i = 0; i < d.length; i += 4) { const a = m[i] / 255; if (a >= 1) continue; for (let ch = 0; ch < 3; ch++) d[i + ch] = d[i + ch] * a + bd[i + ch] * (1 - a); }
  x.putImageData(im, 0, 0);
}
/* expand the frame on the device: place the photo on a bigger canvas and grow the scene outwards from real patches */
function expandCanvas(src, m) { // m: {left, right, up, down} in pixels of src
  const W = srcW(src), H = srcH(src), W2 = W + m.left + m.right, H2 = H + m.up + m.down, c = canvasOf(W2, H2), x = c.getContext('2d');
  x.imageSmoothingQuality = 'high'; x.filter = `blur(${Math.round(Math.max(W2, H2) / 40)}px)`; x.drawImage(src, -m.left * 0.2, -m.up * 0.2, W2 + (m.left + m.right) * 0.2, H2 + (m.up + m.down) * 0.2); x.filter = 'none';
  x.drawImage(src, m.left, m.up);
  const g = { x0: 0, y0: 0, x1: W2, y1: H2 };
  healRegion(c, g, [], 'expand:' + [W, H, m.left, m.right, m.up, m.down].join(','), mx => { mx.setTransform(1, 0, 0, 1, 0, 0); mx.fillStyle = '#fff'; mx.fillRect(0, 0, W2, H2); mx.clearRect(m.left + 1, m.up + 1, W - 2, H - 2); });
  return c;
}
/* margins that take a W×H photo to the target aspect (w/h), or grow it by a share on every side */
function expandMargins(W, H, target) {
  if (target === 'more') { const a = Math.round(W * 0.15), b = Math.round(H * 0.15); return { left: a, right: a, up: b, down: b }; }
  const ar = W / H; if (Math.abs(ar - target) < 0.01) return null;
  if (target > ar) { const W2 = Math.round(H * target), d = W2 - W; return { left: d >> 1, right: d - (d >> 1), up: 0, down: 0 }; }
  const H2 = Math.round(W / target), d = H2 - H; return { left: 0, right: 0, up: d >> 1, down: d - (d >> 1) };
}
/* ---------- crop and rotate: quarter turns, flips, straighten (auto-zoomed so no corners show), then the crop box ---------- */
const GEO_ASP = { free: ['Free', 0], orig: ['Original', -1], '1:1': ['1:1', 1], '4:5': ['4:5', 4 / 5], '9:16': ['9:16', 9 / 16], '16:9': ['16:9', 16 / 9], '3:4': ['3:4', 3 / 4], '3:2': ['3:2', 3 / 2] };
const geoIdle = g => !g || (!g.r && !g.fh && !g.fv && !g.a && !g.c);
/* the frame after turning and straightening (before the crop box), in pixels */
function geoFrame(g, W, H) { return (g?.r || 0) % 180 ? [H, W] : [W, H]; }
function geoMatrix(g, W, H, noCrop) {
  const [RW, RH] = geoFrame(g, W, H), th = Math.abs(g.a || 0) * Math.PI / 180, k = g.a ? Math.max(Math.cos(th) + RH / RW * Math.sin(th), RW / RH * Math.sin(th) + Math.cos(th)) : 1;
  const c = !noCrop && g.c ? g.c : { x: 0, y: 0, w: 1, h: 1 }, OW = Math.max(1, c.w * RW), OH = Math.max(1, c.h * RH);
  const M = new DOMMatrix().translate(-c.x * RW, -c.y * RH).translate(RW / 2, RH / 2).rotate(g.a || 0).scale(k).scale(g.fh ? -1 : 1, g.fv ? -1 : 1).rotate(g.r || 0).translate(-W / 2, -H / 2);
  return { M, OW, OH, k, RW, RH };
}
/* applies the geometry to a canvas in place (its size changes) */
function applyGeo(c, g, noCrop) {
  if (geoIdle(g) || (noCrop && !g.r && !g.fh && !g.fv && !g.a)) return c;
  const W = c.width, H = c.height, { M, OW, OH } = geoMatrix(g, W, H, noCrop), tmp = canvasOf(W, H); tmp.getContext('2d').drawImage(c, 0, 0);
  c.width = Math.max(1, Math.round(OW)); c.height = Math.max(1, Math.round(OH)); const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.setTransform(new DOMMatrix().scale(c.width / OW, c.height / OH).multiply(M)); x.drawImage(tmp, 0, 0); x.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}
/* largest centred box of an aspect ratio inside the turned frame, as fractions */
function geoBox(g, W, H, asp) {
  const [RW, RH] = geoFrame(g, W, H); if (asp === -1) asp = RW / RH; if (!asp) return null;
  let w = RW, h = w / asp; if (h > RH) { h = RH; w = h * asp; } return { x: (1 - w / RW) / 2, y: (1 - h / RH) / 2, w: w / RW, h: h / RH };
}
/* keeps brush strokes and text on the same spot of the photo when the crop or turn changes */
function geoRemap(e, g0, g1, W, H) {
  if (!e.heal?.length && !e.over?.length && !e.draw?.length && !e.retouch?.faces?.length && !e.retouch?.map && !e.seg && !e.lite) return;
  const a = geoMatrix(g0, W, H), b = geoMatrix(g1, W, H), inv = a.M.inverse();
  const mv = ([u, v]) => { const p = b.M.transformPoint(inv.transformPoint(new DOMPoint(u * a.OW, v * a.OH))); return [p.x / b.OW, p.y / b.OH]; };
  const sw = (b.k / a.k) * a.OW / b.OW, sm = (b.k / a.k) * Math.max(a.OW, a.OH) / Math.max(b.OW, b.OH);
  e.heal = e.heal.map(st => ({ r: st.r * sm, pts: st.pts.map(mv) }));
  e.over = e.over.map(o => { const [x, y] = mv([o.x, o.y]); return { ...o, x, y, s: o.s * sw }; });
  moveExtras(e, mv, sm);
}
/* strokes drawn on the photo and the found teeth and eyes move with it (mv maps a point, sm scales a width) */
function moveExtras(e, mv, sm) {
  if (e.draw?.length) e.draw = e.draw.map(s => ({ ...s, w: s.w * sm, pts: s.pts.map(mv) }));
  if (e.retouch?.faces?.length) e.retouch.faces = e.retouch.faces.map(f => Object.fromEntries(Object.entries(f).map(([k, pts]) => [k, pts.map(mv)])));
  if (e.retouch?.map) e.retouch.map = moveSkinMap(e.retouch.map, mv);
  if (e.seg) e.seg = { at: e.seg.at, p: moveSkinMap(e.seg.p, mv), c: moveSkinMap(e.seg.c, mv) };
  if (e.lite) { const [x, y] = mv([e.lite.x ?? 0.8, e.lite.y ?? 0.1]); e.lite = { ...e.lite, x, y }; }
}
/* after the frame grows, move brush strokes and overlays so they stay on the same spot of the photo */
function reframeEdit(e, W, H, m) {
  const W2 = W + m.left + m.right, H2 = H + m.up + m.down, sr = Math.max(W, H) / Math.max(W2, H2);
  const mv = ([u, v]) => [(u * W + m.left) / W2, (v * H + m.up) / H2];
  e.heal = e.heal.map(s => ({ r: s.r * sr, pts: s.pts.map(mv) }));
  e.over = e.over.map(o => { const [x, y] = mv([o.x, o.y]); return { ...o, x, y, s: o.s * sr }; });
  moveExtras(e, mv, sr);
}

/* colour: exposure, contrast, highlights, shadows, white balance, saturation, vibrance, plus the style */
function colorPass(c, adj, st, amt) {
  st = st || {}; const A = k => (st[k] || 0) * amt;
  const exp = adj.exp, con = adj.con + A('con'), sat = adj.sat + A('sat'), vib = adj.vib, temp = adj.temp + A('temp'), tint = adj.tint + A('tint'), fade = A('fade'), mono = A('mono'), sepia = A('sepia'), grain = A('grain'), hi = adj.hi, sh = adj.sh;
  const ts = st.ts && amt ? st.ts.map(v => v * amt) : null, th = st.th && amt ? st.th.map(v => v * amt) : null;
  if (!exp && !con && !sat && !vib && !temp && !tint && !fade && !mono && !sepia && !grain && !hi && !sh && !ts && !th) { const vg0 = A('vignette'); if (!vg0) return; }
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
    if (ts || th) { const l = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0, 1), a = (1 - l) * (1 - l), z = l * l; if (ts) { r += ts[0] * a; g += ts[1] * a; b += ts[2] * a; } if (th) { r += th[0] * z; g += th[1] * z; b += th[2] * z; } }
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
  // skin gets only a touch, so faces don't turn harsh or blotchy
  for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 765, w = 4 * l * (1 - l) * (isSkinPx(d[i], d[i + 1], d[i + 2]) ? 0.3 : 1); for (let ch = 0; ch < 3; ch++) d[i + ch] += (d[i + ch] - bd[i + ch]) * amt * w; }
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
const FONTS = { bold: '800 {s}px ' + FONT_DISPLAY, serif: '700 {s}px Georgia,"Times New Roman",serif', script: 'italic 600 {s}px "Brush Script MT","Segoe Script","Snell Roundhand",cursive', hand: '600 {s}px "Bradley Hand","Segoe Print","Marker Felt","Chalkboard SE",cursive' };
const FONT_NAMES = { bold: 'Bold', serif: 'Classic', script: 'Script', hand: 'Handwritten' };
const FX_STILL_T = 1.3; // the moment of a moving effect that is drawn on a photo
const TEXT_LOOKS = { plain: 'Plain', label: 'Label', outline: 'Outline', neon: 'Neon' };
const EMOJI_FONT = '{s}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
function drawOverlays(c, over, boxes, only) {
  if (!over?.length) return; const x = c.getContext('2d'), W = c.width, Hh = c.height;
  over.forEach((o, i) => {
    if (only && !only(o)) return; const s = o.s * W, cx = 0, cy = 0; x.save(); x.translate(o.x * W, o.y * Hh); if (o.rot) x.rotate(o.rot * Math.PI / 180); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = s * 0.12; x.fillStyle = o.color || '#fff';
    let bw, bh;
    if (o.type === 'text') {
      x.font = FONTS[o.font || 'bold'].replace('{s}', s.toFixed(1)); x.textAlign = 'center'; x.textBaseline = 'middle';
      const lines = String(o.text).split('\n'); bw = Math.max(...lines.map(l => x.measureText(l).width)) + s * 0.4; bh = lines.length * s * 1.15 + s * 0.2;
      const look = o.st || (o.bg ? 'label' : 'plain'), ly = k => cy + (k - (lines.length - 1) / 2) * s * 1.15;
      if (look === 'label') { x.shadowBlur = 0; x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.roundRect ? x.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, s * 0.25) : x.rect(cx - bw / 2, cy - bh / 2, bw, bh); x.fill(); x.fillStyle = o.color || '#fff'; }
      if (look === 'outline') { x.shadowBlur = 0; x.lineJoin = 'round'; x.lineWidth = s * 0.16; x.strokeStyle = (o.color || '#fff').toLowerCase() === '#111111' ? '#ffffff' : '#111111'; lines.forEach((l, k) => x.strokeText(l, cx, ly(k))); }
      if (look === 'neon') { x.shadowColor = o.color || '#fff'; x.shadowBlur = s * 0.5; lines.forEach((l, k) => x.fillText(l, cx, ly(k))); x.shadowBlur = s * 0.15; x.fillStyle = 'rgba(255,255,255,.9)'; }
      lines.forEach((l, k) => x.fillText(l, cx, ly(k)));
    } else if (o.type === 'emoji') {
      x.font = EMOJI_FONT.replace('{s}', s.toFixed(1)); x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowBlur = s * 0.08; bw = bh = s * 1.1; x.fillText(o.kind, cx, cy + s * 0.05);
    } else if (o.type === 'art' || o.type === 'cut') { // a drawn sticker or your own photo cut out (phover.js)
      [bw, bh] = drawOverArt(x, o, W);
    } else if (o.type === 'stamp') {
      x.shadowBlur = s * 0.03; x.translate(cx, cy); bw = s; bh = drawStamp(x, o, s);
    } else {
      const p = new Path2D(STICKERS[o.kind] || STICKERS.heart); bw = bh = s; x.translate(cx - s / 2, cy - s / 2); x.scale(s / 24, s / 24); x.fill(p, 'evenodd');
    }
    x.restore(); if (boxes) boxes[i] = { x: o.x * W - bw / 2, y: o.y * Hh - bh / 2, w: bw, h: bh };
  });
}
/* the whole recipe, applied to a copy; the original file is never touched */
function editPipeline(c, it, P, opt = {}) {
  const e = opt.strip ? stripEdit(it.edit) : it.edit;
  if (e?.geo) applyGeo(c, e.geo);
  const auto = (P.settings.enhance && !it.enhOff) || e?.auto, night = auto && P.outing && nightFixOn(it); // outing.js night fix
  if (!e) { if (auto) { applyEnh(c, enhParams(it.m, night, P.settings.enhAmt ?? 1)); if (night) nightPass(c); } return c; }
  const before = [e.geo, e.nr, e.deb, e.restore, e.heal, auto, night, P.settings.enhAmt, e.auto]; // what the kept steps below depend on
  // opt.live: set by the editor, names the photo on screen so slow steps are kept between redraws
  const live = parts => opt.live ? opt.live + JSON.stringify(parts) : '';
  if (nrOn(e.nr)) keepPass('nr', live([e.geo, e.nr]), c, x => nrPass(x, e.nr)); // first, while the grain is still the camera's own
  if (debOn(e.deb)) keepPass('deb', live([e.geo, e.nr, e.deb]), c, x => debPass(x, e.deb));
  if (e.restore.on) restorePass(c, e.restore.str);
  if (e.heal.length) healPass(c, e.heal);
  if (auto) { applyEnh(c, enhParams(it.m, night, P.settings.enhAmt ?? 1)); if (night) nightPass(c); }
  if (e.auto) clarityPass(c, 0.25);
  if (e.pro?.haze || e.pro?.detail) keepPass('pro', live([before, e.pro.haze, e.pro.detail]), c, x => proTonePass(x, e.pro));
  colorPass(c, e.adj, STYLES_P[e.style], e.styleAmt);
  if (skinOn(e.skin)) keepPass('skin', live([before, e.pro?.haze, e.pro?.detail, e.adj, e.style, e.styleAmt, e.skin, e.retouch.at]), c, x => skinPass(x, e.skin, e.retouch.faces, e.retouch.map));
  if (finOn(e.fin)) finishPass(c, e.fin, e.retouch.faces);
  if (e.retouch.smooth || e.retouch.glow) retouchPass(c, e.retouch);
  if (e.retouch.teeth || e.retouch.eyes) beautyPass(c, e.retouch);
  if (fabOn(e.fab)) fabPass(c, e.fab, e.seg);
  if (e.bg && e.bg.mode !== 'none' && e.bg.mask) { const m = MASKS.get(maskKey(it)); if (m) bgPass(c, e.bg, m, opt.opaque); }
  if (liteOn(e.lite)) litePass(c, e.lite, e.seg);
  if (e.pro?.golden || e.pro?.glow) proLightPass(c, e.pro);
  if (lookOn(e.look)) lookPass(c, P.looks?.[e.look.id], e.look.amt);
  if (bwOn(e.bw)) bwPass(c, e.bw, fxSeed(it.id));
  if (opt.sharpen !== false && e.up.sharp && e.up.scale === 1) sharpenPass(c, e.up.sharp);
  if (e.art && e.art.k !== 'none') artPass(c, e.art, opt.artKey);
  if (e.fx && e.fx.k && e.fx.k !== 'none') drawFx(c.getContext('2d'), c.width, c.height, e.fx.k, { still: true, t: FX_STILL_T, amt: e.fx.amt ?? 1, date: it.time, seed: fxSeed(it.id) });
  drawPass(c, e.draw);
  const pm = e.over.some(o => o.beh) && e.bg?.mask ? MASKS.get(maskKey(it)) : null; // text behind the person: first those, then the person again, then the rest
  if (pm) { const who = vCutLayer(c, pm), beh = o => !!o.beh; drawOverlays(c, e.over, opt.boxes, beh); c.getContext('2d').drawImage(who, 0, 0); freeCanvas(who); drawOverlays(c, e.over, opt.boxes, o => !o.beh); }
  else drawOverlays(c, e.over, opt.boxes);
  if (!opt.noFit) fitPass(c, e.fit, opt.opaque);
  return c;
}
async function editedThumb(P, it) {
  let im; if (it.aiLayer) im = await decodeImage(await getSource(it)); else { const src = S.orig.get(it.id) || S.thumbs.get(it.id); im = new Image(); im.src = src; await im.decode(); }
  await prepEdit(it); const c = scaled(im, 720); if (im.close) im.close(); editPipeline(c, it, P, { opaque: true }); return toBlob(c, 'image/jpeg', 0.85);
}
