/* ---------- more photo tools: Fit & frame, Draw, trip stamps, art looks, teeth and eyes ----------
   Everything here runs on this device and costs nothing per use. Each edit is a small recipe kept in it.edit,
   applied to a copy by editPipeline, so the original file is never touched and older saved projects open as before. */

/* ----- Fit & frame: the whole photo inside a post shape, on a blurred or plain background, with an optional frame ----- */
const FIT_ASP = { none: ['As is', 0], '1:1': ['1:1 post', 1], '4:5': ['4:5 post', 4 / 5], '9:16': ['9:16 story', 9 / 16], '16:9': ['16:9', 16 / 9] };
const FIT_FRAMES = { none: 'No frame', thin: 'White border', polaroid: 'Instant print', rounded: 'Rounded', film: 'Film strip' };
const FIT_COLORS = ['#ffffff', '#f4efe6', '#111111', '#1d2b36', '#ff6a4d', '#ffd23f', '#3ec1d3', '#7bd389'];
const fitIdle = f => !f || ((f.asp || 'none') === 'none' && (f.frame || 'none') === 'none');
/* the photo drawn as a card: its frame and caption around it, in the photo's own pixels */
function frameCard(c, f) {
  const W = c.width, H = c.height, u = Math.min(W, H), fr = f.frame || 'none';
  if (fr === 'none') return c;
  let L = 0, T = 0, R = 0, B = 0, rad = 0;
  if (fr === 'thin') L = T = R = B = Math.round(u * 0.035);
  if (fr === 'polaroid') { L = T = R = Math.round(u * 0.055); B = Math.round(u * 0.24); }
  if (fr === 'film') { L = R = Math.round(u * 0.03); T = B = Math.round(u * 0.11); }
  if (fr === 'rounded') rad = u * 0.07;
  const o = canvasOf(W + L + R, H + T + B), x = o.getContext('2d');
  if (fr === 'rounded') {
    x.save(); x.beginPath(); x.roundRect ? x.roundRect(0, 0, W, H, rad) : x.rect(0, 0, W, H); x.clip(); x.drawImage(c, 0, 0); x.restore(); return o;
  }
  x.fillStyle = fr === 'film' ? '#141414' : '#fbfaf7'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, L, T);
  if (fr === 'film') { // sprocket holes along the top and bottom
    const hw = u * 0.035, hh = u * 0.05, gap = hw * 1.9; x.fillStyle = '#f3f0ea';
    for (let px = gap * 0.5; px < o.width - hw; px += gap) for (const py of [(T - hh) / 2, o.height - B + (B - hh) / 2]) { x.beginPath(); x.roundRect ? x.roundRect(px, py, hw, hh, hw * 0.25) : x.rect(px, py, hw, hh); x.fill(); }
  }
  if (fr === 'polaroid' && f.cap) {
    let s = B * 0.34; x.fillStyle = '#2b2b2b'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const font = k => FONTS.hand.replace('{s}', k.toFixed(1)); x.font = font(s); while (x.measureText(f.cap).width > o.width * 0.86 && s > 6) { s *= 0.92; x.font = font(s); }
    x.fillText(f.cap, o.width / 2, H + T + B * 0.5);
  }
  return o;
}
/* in place: the canvas becomes the framed photo, fitted into the chosen shape */
function fitPass(c, f, opaque) {
  if (fitIdle(f)) return c;
  const card = frameCard(c, f), a = FIT_ASP[f.asp || 'none']?.[1] || 0, cw = card.width, ch = card.height;
  let OW = cw, OH = ch, pad = 0;
  if (a) { pad = (f.frame || 'none') === 'none' ? 0 : 0.07; const iw = cw * (1 + pad * 2), ih = ch * (1 + pad * 2); if (iw / ih > a) { OW = iw; OH = iw / a; } else { OH = ih; OW = ih * a; } }
  const k = Math.min(1, Math.sqrt(20e6 / (OW * OH))); OW = Math.round(OW * k); OH = Math.round(OH * k);
  const src = canvasOf(c.width, c.height); src.getContext('2d').drawImage(c, 0, 0);
  c.width = OW; c.height = OH; const x = c.getContext('2d');
  if (a) {
    if ((f.bg || 'blur') === 'blur') { // the photo itself, zoomed to fill, very soft and a little darker
      const sm = canvasOf(36, 36 * OH / OW), sx = sm.getContext('2d'), r = Math.max(sm.width / src.width, sm.height / src.height);
      sx.drawImage(src, (sm.width - src.width * r) / 2, (sm.height - src.height * r) / 2, src.width * r, src.height * r);
      x.imageSmoothingQuality = 'high'; x.drawImage(blurCopy(sm, 3), 0, 0, OW, OH); x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(0, 0, OW, OH);
    } else { x.fillStyle = f.color || '#ffffff'; x.fillRect(0, 0, OW, OH); }
  } else if (opaque || (f.frame || 'none') !== 'rounded') { x.fillStyle = f.color && (f.bg || 'blur') === 'color' ? f.color : '#ffffff'; x.fillRect(0, 0, OW, OH); }
  else x.clearRect(0, 0, OW, OH);
  const dw = cw * k, dh = ch * k; if ((f.frame || 'none') !== 'none' && a) { x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = Math.min(OW, OH) * 0.025; x.shadowOffsetY = Math.min(OW, OH) * 0.008; }
  x.imageSmoothingQuality = 'high'; x.drawImage(card, (OW - dw) / 2, (OH - dh) / 2, dw, dh); if ((f.frame || 'none') !== 'none' && a) x.restore();
  return c;
}

/* ----- Draw: freehand strokes, kept as points in the photo's fractions so they follow crops and saves at any size ----- */
const PENS = { pen: 'Pen', marker: 'Marker', neon: 'Neon', dots: 'Dots', arrow: 'Arrow' };
function drawStroke(x, s, W, H) {
  if (s.pen === 'dots' || s.pen === 'arrow') { const S1 = Math.max(W, H); return vDrawLine(x, { k: s.pen, c: s.c || '#ffffff', w: s.w, p: s.pts.flatMap(([u, v]) => [u * W / S1, v * H / S1]) }, S1); } // the Video editor's pens (vdraw.js)
  const S0 = Math.max(W, H), lw = Math.max(1, s.w * S0); x.save(); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = x.fillStyle = s.c || '#ffffff';
  if (s.pen === 'marker') x.globalAlpha = 0.55;
  if (s.pen === 'neon') { x.shadowColor = s.c || '#fff'; x.shadowBlur = lw * 2.2; }
  const path = () => { x.beginPath(); s.pts.forEach(([u, v], i) => i ? x.lineTo(u * W, v * H) : x.moveTo(u * W, v * H)); };
  if (s.pts.length === 1) { x.beginPath(); x.arc(s.pts[0][0] * W, s.pts[0][1] * H, lw / 2, 0, 7); x.fill(); }
  else { x.lineWidth = lw; path(); x.stroke(); if (s.pen === 'neon') { x.shadowBlur = 0; x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = lw * 0.38; path(); x.stroke(); } }
  x.restore();
}
function drawPass(c, draw) { if (!draw?.length) return; const x = c.getContext('2d'); for (const s of draw) drawStroke(x, s, c.width, c.height); }

/* ----- trip stamps: badges that fill in the place and the date from the photo ----- */
const STAMPS = { passport: 'Passport stamp', postcard: 'Postcard', ticket: 'Ticket', pin: 'Place pin' };
function stampWords(it, P) {
  const pl = it?.lat != null && typeof placeAt === 'function' ? placeAt(it.lat, it.lon) : null;
  let name = pl?.name || '';
  if (!name && P?.title && !/^(Family trip|Our trip|New trip|Photo edits|My collage)/.test(P.title)) name = P.title.split(/ · | weekend| trip| road/)[0];
  const d = new Date(Number.isFinite(+it?.time) && +it.time > 0 ? +it.time : Date.now());
  return { text: (name || 'Our trip').slice(0, 28), sub: `${FX_MON[d.getMonth()]} ${d.getFullYear()}` };
}
const lightInk = c => { const n = parseInt(String(c).slice(1, 7), 16); return ((n >> 16 & 255) * 0.299 + (n >> 8 & 255) * 0.587 + (n & 255) * 0.114) > 160; };
function fitFont(x, font, text, maxW, s) { x.font = font.replace('{s}', s.toFixed(1)); const w = x.measureText(text).width; if (w > maxW) { s *= maxW / w; x.font = font.replace('{s}', s.toFixed(1)); } return s; }
/* draws a stamp centred on 0,0, s wide; returns its height */
function drawStamp(x, o, s) {
  const col = o.color || '#ff6a4d', T = String(o.text || '').toUpperCase(), sub = String(o.sub || '');
  x.fillStyle = x.strokeStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (o.kind === 'passport') {
    const r = s / 2; x.rotate(-0.2); x.globalAlpha *= 0.92;
    x.lineWidth = s * 0.035; x.beginPath(); x.arc(0, 0, r * 0.96, 0, 7); x.stroke(); x.lineWidth = s * 0.015; x.beginPath(); x.arc(0, 0, r * 0.8, 0, 7); x.stroke();
    fitFont(x, '800 {s}px ' + FONT_DISPLAY, T, s * 0.62, s * 0.15); x.fillText(T, 0, -s * 0.02);
    fitFont(x, '700 {s}px ' + FONT_DISPLAY, sub, s * 0.5, s * 0.085); x.fillText(sub, 0, s * 0.15);
    fitFont(x, '700 {s}px ' + FONT_DISPLAY, '★ ARRIVED ★', s * 0.5, s * 0.07); x.fillText('★ ARRIVED ★', 0, -s * 0.19);
    return s;
  }
  if (o.kind === 'postcard') {
    const h = s * 0.5; x.lineWidth = s * 0.012; x.setLineDash([s * 0.03, s * 0.02]); x.strokeRect(-s / 2, -h / 2, s, h); x.setLineDash([]);
    fitFont(x, FONTS.script, 'Greetings from', s * 0.6, s * 0.09); x.fillText('Greetings from', 0, -h * 0.24);
    fitFont(x, '900 {s}px ' + FONT_DISPLAY, T, s * 0.88, s * 0.2); x.fillText(T, 0, h * 0.08);
    fitFont(x, '700 {s}px ' + FONT_DISPLAY, sub, s * 0.6, s * 0.06); x.fillText(sub, 0, h * 0.34);
    return h;
  }
  if (o.kind === 'ticket') {
    const h = s * 0.42, n = h * 0.16; x.beginPath(); x.moveTo(-s / 2, -h / 2); x.lineTo(s / 2, -h / 2); x.lineTo(s / 2, -n); x.arc(s / 2, 0, n, -Math.PI / 2, Math.PI / 2, true); x.lineTo(s / 2, h / 2); x.lineTo(-s / 2, h / 2); x.lineTo(-s / 2, n); x.arc(-s / 2, 0, n, Math.PI / 2, -Math.PI / 2, true); x.closePath(); x.fill();
    const ink = lightInk(col) ? '#1d2b36' : '#ffffff'; x.fillStyle = ink; x.save(); x.setLineDash([s * 0.02, s * 0.015]); x.strokeStyle = ink; x.lineWidth = s * 0.008; x.beginPath(); x.moveTo(s * 0.24, -h / 2 + s * 0.03); x.lineTo(s * 0.24, h / 2 - s * 0.03); x.stroke(); x.restore();
    fitFont(x, '700 {s}px ' + FONT_DISPLAY, 'ADMIT ONE FAMILY', s * 0.6, s * 0.05); x.fillText('ADMIT ONE FAMILY', -s * 0.13, -h * 0.28);
    fitFont(x, '900 {s}px ' + FONT_DISPLAY, T, s * 0.62, s * 0.13); x.fillText(T, -s * 0.13, h * 0.02);
    fitFont(x, '700 {s}px ' + FONT_DISPLAY, sub, s * 0.6, s * 0.055); x.fillText(sub, -s * 0.13, h * 0.3);
    x.save(); x.translate(s * 0.37, 0); x.rotate(-Math.PI / 2); fitFont(x, '800 {s}px ' + FONT_DISPLAY, 'TRIP', h * 0.8, s * 0.07); x.fillText('TRIP', 0, 0); x.restore();
    return h;
  }
  // place pin: a pin and the place on a white pill
  const h = s * 0.2; x.font = '800 ' + (h * 0.5).toFixed(1) + 'px ' + FONT_DISPLAY; const tw = Math.min(x.measureText(T).width, s * 0.78);
  const w = tw + h * 1.35; x.fillStyle = '#ffffff'; x.beginPath(); x.roundRect ? x.roundRect(-w / 2, -h / 2, w, h, h / 2) : x.rect(-w / 2, -h / 2, w, h); x.fill();
  x.save(); x.translate(-w / 2 + h * 0.55, 0); x.scale(h * 0.6 / 24, h * 0.6 / 24); x.translate(-12, -12); x.fillStyle = col; x.fill(new Path2D(STICKERS.pin), 'evenodd'); x.restore();
  x.fillStyle = '#1d2b36'; x.textAlign = 'left'; fitFont(x, '800 {s}px ' + FONT_DISPLAY, T, s * 0.78, h * 0.5); x.fillText(T, -w / 2 + h * 1.0, h * 0.03);
  return h;
}

/* ----- art looks: made on the device from the photo (no cloud) ----- */
const ART = { none: 'None', sketch: 'Pencil sketch', toon: 'Cartoon', pencil: 'Colour pencil', paint: 'Oil paint', pop: 'Pop art' };
const FREE_ART = ['none', 'sketch', 'toon'];
function boxBlur1(a, w, h, r) { // separable box blur of a single channel, in place, two passes (close to a Gaussian)
  if (r < 1) return a; const t = new Float32Array(a.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) { const o = y * w; let s = 0; for (let i = -r; i <= r; i++) s += a[o + clamp(i, 0, w - 1)]; for (let x = 0; x < w; x++) { t[o + x] = s / (2 * r + 1); s += a[o + Math.min(x + r + 1, w - 1)] - a[o + Math.max(x - r, 0)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += t[clamp(i, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / (2 * r + 1); s += t[Math.min(y + r + 1, h - 1) * w + x] - t[Math.max(y - r, 0) * w + x]; } }
  }
  return a;
}
function grayOf(d, n) { const g = new Float32Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]; return g; }
/* pencil sketch: colour dodge of the grey photo with its blurred negative */
function sketchOf(d, w, h) {
  const n = w * h, g = boxBlur1(grayOf(d, n), w, h, Math.max(1, Math.round(Math.min(w, h) / 450))), b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = 255 - g[i]; // smoothed first, so camera noise doesn't turn into speckles
  boxBlur1(b, w, h, Math.max(2, Math.round(Math.min(w, h) / 140)));
  const out = new Float32Array(n); for (let i = 0; i < n; i++) { const v = Math.min(255, g[i] * 255 / Math.max(1, 255 - b[i])); out[i] = 255 * Math.pow(v / 255, 1.6) * 0.85 + g[i] * 0.15 * (0.6 + 0.4 * v / 255); }
  return out;
}
/* Kuwahara: each pixel takes the mean colour of its calmest neighbouring quarter, which flattens areas but keeps edges */
function kuwahara(d, w, h, r) {
  const W1 = w + 1, N = W1 * (h + 1), I = [0, 1, 2, 3, 4].map(() => new Float64Array(N));
  for (let y = 0; y < h; y++) { const rs = [0, 0, 0, 0, 0]; for (let x = 0; x < w; x++) { const j = (y * w + x) * 4, L = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]; rs[0] += d[j]; rs[1] += d[j + 1]; rs[2] += d[j + 2]; rs[3] += L; rs[4] += L * L; const k = (y + 1) * W1 + x + 1; for (let c = 0; c < 5; c++) I[c][k] = I[c][k - W1] + rs[c]; } }
  const sum = (c, x0, y0, x1, y1) => I[c][y1 * W1 + x1] - I[c][y0 * W1 + x1] - I[c][y1 * W1 + x0] + I[c][y0 * W1 + x0];
  const o = new Uint8ClampedArray(d.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let best = 1e18, br = 0, bg = 0, bb = 0;
    for (const [ax, ay] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const x0 = clamp(x + ax * r, 0, w), y0 = clamp(y + ay * r, 0, h), x1 = clamp(x + (ax + 1) * r + 1, 0, w), y1 = clamp(y + (ay + 1) * r + 1, 0, h), n = (x1 - x0) * (y1 - y0); if (n <= 0) continue;
      const m = sum(3, x0, y0, x1, y1) / n, v = sum(4, x0, y0, x1, y1) / n - m * m; if (v < best) { best = v; br = sum(0, x0, y0, x1, y1) / n; bg = sum(1, x0, y0, x1, y1) / n; bb = sum(2, x0, y0, x1, y1) / n; }
    }
    const j = (y * w + x) * 4; o[j] = br; o[j + 1] = bg; o[j + 2] = bb; o[j + 3] = 255;
  }
  return o;
}
/* a smaller, flattened copy (the slow step runs on at most 900 px) drawn back at full size */
function flatCopy(c, div) {
  const sm = scaled(c, 900), sx = sm.getContext('2d', { willReadFrequently: true }), im = sx.getImageData(0, 0, sm.width, sm.height);
  im.data.set(kuwahara(im.data, sm.width, sm.height, Math.max(2, Math.round(Math.min(sm.width, sm.height) / div)))); sx.putImageData(im, 0, 0);
  const o = canvasOf(c.width, c.height), ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(sm, 0, 0, o.width, o.height); return o;
}
let ART_CACHE = null;
function artPass(c, a, key) {
  if (!a || !a.k || a.k === 'none') return c;
  const amt = a.amt ?? 1, W = c.width, H = c.height;
  let art = key && ART_CACHE?.key === key + '|' + a.k + '|' + W + 'x' + H ? ART_CACHE.c : null;
  if (!art) {
    art = canvasOf(W, H); const ax = art.getContext('2d', { willReadFrequently: true });
    const [, src] = px(c), d = src.data, n = W * H;
    if (a.k === 'sketch' || a.k === 'pencil') {
      const sk = sketchOf(d, W, H), out = ax.createImageData(W, H), o = out.data;
      for (let i = 0, j = 0; i < n; i++, j += 4) {
        const s = sk[i] / 255;
        if (a.k === 'sketch') { o[j] = 252 * s; o[j + 1] = 249 * s; o[j + 2] = 243 * s; }
        else { const g = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]; for (let ch = 0; ch < 3; ch++) { const col = g + (d[j + ch] - g) * 0.85; o[j + ch] = s * (col * 0.55 + 255 * 0.45); } }
        o[j + 3] = 255;
      }
      ax.putImageData(out, 0, 0);
    } else if (a.k === 'paint') {
      ax.drawImage(flatCopy(c, 75), 0, 0); const [, im] = px(art), o = im.data;
      for (let j = 0; j < o.length; j += 4) { const g = 0.299 * o[j] + 0.587 * o[j + 1] + 0.114 * o[j + 2]; for (let ch = 0; ch < 3; ch++) o[j + ch] = g + (o[j + ch] - g) * 1.2; }
      ax.putImageData(im, 0, 0);
      // a faint canvas weave
      const t = canvasOf(8, 8), tx = t.getContext('2d'); tx.fillStyle = '#808080'; tx.fillRect(0, 0, 8, 8); tx.fillStyle = '#9a9a9a'; tx.fillRect(0, 0, 8, 1); tx.fillRect(0, 0, 1, 8);
      const k = Math.max(1, Math.min(W, H) / 700); ax.save(); ax.globalCompositeOperation = 'overlay'; ax.globalAlpha = 0.35; ax.scale(k, k); ax.fillStyle = ax.createPattern(t, 'repeat'); ax.fillRect(0, 0, W / k, H / k); ax.restore();
    } else if (a.k === 'toon') {
      ax.drawImage(flatCopy(c, 260), 0, 0); const [, im] = px(art), o = im.data, g = grayOf(d, n);
      boxBlur1(g, W, H, Math.max(1, Math.round(Math.min(W, H) / 500)));
      const th = 28, lv = 6;
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = y * W + x, j = i * 4;
        const gx = g[i - W + 1] + 2 * g[i + 1] + g[i + W + 1] - g[i - W - 1] - 2 * g[i - 1] - g[i + W - 1], gy = g[i + W - 1] + 2 * g[i + W] + g[i + W + 1] - g[i - W - 1] - 2 * g[i - W] - g[i - W + 1];
        const e = Math.hypot(gx, gy), L = 0.299 * o[j] + 0.587 * o[j + 1] + 0.114 * o[j + 2] + 1, Lq = (Math.round(L / 255 * lv) + 0.35) / lv * 255, k = Math.min(1.6, Lq / L);
        const dark = e > th ? Math.max(0.12, 1 - (e - th) / 50) : 1;
        for (let ch = 0; ch < 3; ch++) { const v = o[j + ch] * k, gg = L; o[j + ch] = (gg + (v - gg) * 1.25) * dark; }
      }
      ax.putImageData(im, 0, 0);
    } else if (a.k === 'pop') {
      const out = ax.createImageData(W, H), o = out.data, q = v => v < 70 ? 30 : v < 150 ? 120 : v < 210 ? 205 : 250;
      for (let j = 0; j < d.length; j += 4) { const g = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]; for (let ch = 0; ch < 3; ch++) o[j + ch] = q(g + (d[j + ch] - g) * 1.7); o[j + 3] = 255; }
      ax.putImageData(out, 0, 0);
      // halftone dots, bigger where the photo is darker
      const cell = Math.max(4, Math.min(W, H) / 85), sm = scaled(c, Math.max(W, H) / cell), smd = px(sm)[1].data, sw = sm.width;
      ax.save(); ax.globalCompositeOperation = 'multiply'; ax.fillStyle = 'rgba(20,24,60,.55)'; ax.beginPath();
      for (let y = 0; y < sm.height; y++) for (let x = 0; x < sw; x++) { const j = (y * sw + x) * 4, g = (0.299 * smd[j] + 0.587 * smd[j + 1] + 0.114 * smd[j + 2]) / 255, r = cell * 0.5 * Math.sqrt(Math.max(0, 0.95 - g)); if (r < 0.6) continue; const cx = (x + 0.5) * W / sw, cy = (y + 0.5) * H / sm.height; ax.moveTo(cx + r, cy); ax.arc(cx, cy, r, 0, 7); }
      ax.fill(); ax.restore();
    }
    if (key) ART_CACHE = { key: key + '|' + a.k + '|' + W + 'x' + H, c: art };
  }
  const x = c.getContext('2d'); x.save(); x.globalAlpha = clamp(amt, 0, 1); x.drawImage(art, 0, 0); x.restore();
  return c;
}

/* ----- teeth and eyes: found once with the on-device face landmarker, kept as outlines in the photo's fractions ----- */
const LM_MOUTH = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
const LM_EYE_L = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const LM_EYE_R = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
let BEAUTY_LM = null;
function beautyLandmarker() {
  if (!BEAUTY_LM) BEAUTY_LM = mpVision().then(({ m, fs }) => m.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: vendorURL('models/face_landmarker.task'), delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 8, minFaceDetectionConfidence: 0.4 })).catch(e => { BEAUTY_LM = null; throw e; });
  return BEAUTY_LM;
}
/* c: the photo after crop and turn. Returns [{m: mouth, l, r: eyes}] as [u, v] points */
async function findFaceParts(c) {
  const lm = await beautyLandmarker(), res = lm.detect(c), r4 = v => Math.round(v * 1e4) / 1e4;
  return (res.faceLandmarks || []).map(f => { const pick = ids => ids.map(i => [r4(f[i].x), r4(f[i].y)]); return { m: pick(LM_MOUTH), l: pick(LM_EYE_L), r: pick(LM_EYE_R), ...Object.fromEntries(Object.entries(LM_FIN).map(([k, ids]) => [k, pick(ids)])) }; }); // LM_FIN: skin.js
}
/* soft mask of some outlines, grown a little; returns [mask alpha 0..1, x0, y0, w, h] for the box around them */
function partMask(polys, W, H, grow) {
  let x0 = W, y0 = H, x1 = 0, y1 = 0; for (const p of polys) for (const [u, v] of p) { x0 = Math.min(x0, u * W); y0 = Math.min(y0, v * H); x1 = Math.max(x1, u * W); y1 = Math.max(y1, v * H); }
  const pad = Math.max(3, (x1 - x0) * 0.25); x0 = Math.max(0, Math.floor(x0 - pad)); y0 = Math.max(0, Math.floor(y0 - pad)); x1 = Math.min(W, Math.ceil(x1 + pad)); y1 = Math.min(H, Math.ceil(y1 + pad));
  const w = x1 - x0, h = y1 - y0; if (w < 2 || h < 2) return null;
  const m = canvasOf(w, h), mx = m.getContext('2d', { willReadFrequently: true }); mx.fillStyle = '#fff'; mx.strokeStyle = '#fff'; mx.lineJoin = 'round';
  for (const p of polys) { mx.beginPath(); p.forEach(([u, v], i) => i ? mx.lineTo(u * W - x0, v * H - y0) : mx.moveTo(u * W - x0, v * H - y0)); mx.closePath(); mx.fill(); if (grow) { mx.lineWidth = grow; mx.stroke(); } }
  const a = mx.getImageData(0, 0, w, h).data, al = new Float32Array(w * h); for (let i = 0; i < al.length; i++) al[i] = a[i * 4 + 3] / 255;
  boxBlur1(al, w, h, Math.max(1, Math.round(Math.min(w, h) / 30)));
  return [al, x0, y0, w, h];
}
function beautyPass(c, rt) {
  if (!rt?.faces?.length || !(rt.teeth || rt.eyes)) return c;
  const W = c.width, H = c.height, x = c.getContext('2d', { willReadFrequently: true });
  for (const f of rt.faces) {
    if (rt.teeth) { const pm = partMask([f.m], W, H, 0); if (pm) { const [al, x0, y0, w, h] = pm, im = x.getImageData(x0, y0, w, h), d = im.data, t = rt.teeth;
      for (let i = 0; i < al.length; i++) { if (al[i] < 0.02) continue; const j = i * 4, r = d[j], g = d[j + 1], b = d[j + 2], L = (r + g + b) / 3;
        // teeth are light and only a little yellow; lips and gums are red, so they are left alone
        const tw = al[i] * clamp((L - 70) / 60, 0, 1) * clamp(1 - (r - g - 18) / 30, 0, 1) * t; if (tw <= 0) continue;
        const hi = Math.max(r, g); d[j + 2] = b + (hi - b) * 0.85 * tw; d[j] = r + (hi * 0.97 - r) * 0.4 * tw; for (let ch = 0; ch < 3; ch++) d[j + ch] += (255 - d[j + ch]) * 0.16 * tw; }
      x.putImageData(im, x0, y0); } }
    if (rt.eyes) { const pm = partMask([f.l, f.r], W, H, 0); if (pm) { const [al, x0, y0, w, h] = pm, im = x.getImageData(x0, y0, w, h), d = im.data, t = rt.eyes;
      let mean = 0, n = 0; for (let i = 0; i < al.length; i++) if (al[i] > 0.5) { const j = i * 4; mean += (d[j] + d[j + 1] + d[j + 2]) / 3; n++; } mean = n ? mean / n : 128;
      for (let i = 0; i < al.length; i++) { if (al[i] < 0.02) continue; const j = i * 4, a = al[i] * t, r = d[j], g = d[j + 1], b = d[j + 2], L = (r + g + b) / 3, sat = Math.max(r, g, b) - Math.min(r, g, b);
        for (let ch = 0; ch < 3; ch++) d[j + ch] = d[j + ch] + ((mean + (d[j + ch] - mean) * 1.35 + 10) - d[j + ch]) * a; // more sparkle
        if (L > mean && sat < 60) { const wv = a * clamp((L - mean) / 50, 0, 1); d[j] -= (d[j] - (d[j + 1] + d[j + 2]) / 2) * 0.6 * wv; for (let ch = 0; ch < 3; ch++) d[j + ch] += (255 - d[j + ch]) * 0.12 * wv; } } // whiter, less red whites
      x.putImageData(im, x0, y0); } }
  }
  return c;
}
