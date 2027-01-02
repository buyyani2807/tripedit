/* ---------- Instant photos (Dec 18): any photo as a retro instant-film print, the Gen Z "polaroid" trend ----------
   Pick up to 10 photos: each becomes a print in a real instant-film shape (square, mini or wide), with the film's soft,
   faded colour, a handwritten caption (place and date, filled in from the photo) and a coloured frame. Then save the prints,
   lay them all out as one "photo dump" picture (on a wooden table, a cork board, fairy lights...), or make a short video of
   the prints coming out of the camera and developing, with music. Everything runs on this device and is free.
   Re-drawing each photo drops its location and other details. The photos picked are kept in memory only, not saved. */
const INS_MAX = 10;
// image aspect (w/h) and the frame's sides, top and bottom as parts of the picture's width, from real film sizes
const INS_FORMATS = {
  square: { name: 'Square', sub: 'The classic', a: 1, L: 0.057, T: 0.075, B: 0.28, r: 0.006 },
  mini: { name: 'Mini', sub: 'Tall, wallet size', a: 46 / 62, L: 0.087, T: 0.14, B: 0.38, r: 0.045 },
  wide: { name: 'Wide', sub: 'For groups and views', a: 99 / 62, L: 0.045, T: 0.07, B: 0.17, r: 0.025 },
};
const INS_FRAMES = { white: ['White', '#fbfaf6', '#2b3242'], cream: ['Cream', '#f1e8d6', '#3d3022'], black: ['Black', '#18181b', '#f3efe6'], pink: ['Pink', '#f6c9d3', '#5c2a3c'], mint: ['Mint', '#c6e8d5', '#21463a'], sky: ['Sky', '#c4dbf3', '#1f3552'], lilac: ['Lilac', '#d9cdf3', '#3a2a5e'], sunny: ['Sunny', '#f7df8f', '#4a3a10'] };
const INS_LOOKS = {
  classic: ['Classic', 'Soft and faded, warm light'],
  flash: ['Flash', 'Party flash: bright faces, dark corners'],
  vintage: ['Vintage', '70s yellowed print, light leak'],
  cool: ['Cool', 'Blue-green, like old film'],
  bw: ['B&W', 'Soft black and white'],
};
const INS_LOOK_FX = {
  classic: { fade: 0.24, con: -0.08, sat: -0.1, ts: [-6, 10, 18], th: [16, 10, -6], vignette: 0.22 },
  flash: { con: 0.16, sat: 0.04, temp: -0.03, fade: 0.06, th: [10, 8, 6], vignette: 0.6 },
  vintage: { fade: 0.28, sepia: 0.25, sat: -0.04, con: -0.06, ts: [10, 0, 14], th: [22, 12, -14], vignette: 0.3 },
  cool: { fade: 0.22, sat: -0.16, temp: -0.12, con: -0.04, ts: [-10, 12, 20], th: [0, 10, 8], vignette: 0.2 },
  bw: { mono: 1, fade: 0.2, con: 0.06, th: [6, 4, 0], vignette: 0.25 },
};
const INS_BGS = { wood: 'Wooden table', cork: 'Cork board', lights: 'Fairy lights', linen: 'Bed sheet', pink: 'Pink' };
const INS_SHAPES = { '4:5': ['4:5 post', 1080, 1350], '9:16': ['9:16 story', 1080, 1920] };
const INS = { photos: [], fmt: 'square', frame: 'white', look: 'classic', caps: true, bg: 'wood', shape: '4:5', busy: false, dump: null, film: null };
const INS_HAND = '600 {s}px Caveat,"Bradley Hand","Segoe Print","Marker Felt",cursive'; // Caveat (OFL) ships with the app, so captions look the same on every phone
const insFont = () => document.fonts?.load ? document.fonts.load(INS_HAND.replace('{s}', '40')).catch(() => { }) : Promise.resolve();
const INS_ZERO = { exp: 0, con: 0, sat: 0, hi: 0, sh: 0, temp: 0, tint: 0, vib: 0 };

/* the caption a print starts with: "Goa · Dec '26", or the date when the photo has no place */
function insCapFor(p) {
  const pl = p.lat != null && typeof placeAt === 'function' ? placeAt(p.lat, p.lon) : null, d = new Date(p.time || Date.now()), u = !!p.exif;
  const mon = FX_MON[u ? d.getUTCMonth() : d.getMonth()], M = mon[0] + mon.slice(1).toLowerCase(), yy = String(u ? d.getUTCFullYear() : d.getFullYear()).slice(2);
  return pl?.name ? `${pl.name} · ${M} ’${yy}` : `${u ? d.getUTCDate() : d.getDate()} ${M} ’${yy}`;
}
/* the picture part of a print: the photo cropped to the film's shape (p.fx, p.fy say where), with the film's colour */
function insPicture(p, fmt, look, IW) {
  const f = INS_FORMATS[fmt], IH = Math.round(IW / f.a), src = p.img, sw = srcW(src), sh = srcH(src), k = Math.max(IW / sw, IH / sh);
  const c = canvasOf(IW, IH), x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  x.drawImage(src, (IW - sw * k) * (p.fx ?? 0.5), (IH - sh * k) * (p.fy ?? 0.42), sw * k, sh * k);
  // instant film is never pin-sharp: a little of a softened copy on top
  const soft = blurCopy(c, Math.max(2, IW / 260)); x.globalAlpha = 0.32; x.drawImage(soft, 0, 0); x.globalAlpha = 1; freeCanvas(soft);
  if (look === 'flash') { // the flash lights the middle and falls off fast
    const g = x.createRadialGradient(IW / 2, IH * 0.45, 0, IW / 2, IH * 0.45, Math.max(IW, IH) * 0.6); g.addColorStop(0, 'rgba(255,250,240,.22)'); g.addColorStop(0.55, 'rgba(255,250,240,.06)'); g.addColorStop(1, 'rgba(255,250,240,0)');
    x.globalCompositeOperation = 'screen'; x.fillStyle = g; x.fillRect(0, 0, IW, IH); x.globalCompositeOperation = 'source-over';
  }
  colorPass(c, INS_ZERO, INS_LOOK_FX[look] || INS_LOOK_FX.classic, 1);
  const seed = p.seed || 7;
  if (look === 'vintage') { drawFx(x, IW, IH, 'leak', { still: true, amt: 0.55, seed }); drawFx(x, IW, IH, 'dust', { still: true, amt: 0.45, seed }); }
  drawFx(x, IW, IH, 'grain', { still: true, amt: look === 'bw' ? 0.8 : 0.55, seed });
  return c;
}
/* a whole print: frame, picture and the handwritten caption. Returns the canvas and where the picture sits on it. */
function insCard(p, o = {}) {
  const fmt = o.fmt || INS.fmt, f = INS_FORMATS[fmt], fr = INS_FRAMES[o.frame || INS.frame] || INS_FRAMES.white, look = o.look || INS.look;
  const IW = Math.round(o.w || 1200), IH = Math.round(IW / f.a), L = Math.round(IW * f.L), T = Math.round(IW * f.T), B = Math.round(IW * f.B);
  const CW = IW + L * 2, CH = T + IH + B, c = canvasOf(CW, CH), x = c.getContext('2d'), rad = CW * f.r;
  x.save(); x.beginPath(); x.roundRect ? x.roundRect(0, 0, CW, CH, rad) : x.rect(0, 0, CW, CH); x.clip();
  x.fillStyle = fr[1]; x.fillRect(0, 0, CW, CH);
  drawFx(x, CW, CH, 'grain', { still: true, amt: 0.22, seed: (p.seed || 7) + 1 }); // paper texture
  const pic = o.pic || insPicture(p, fmt, look, IW); x.drawImage(pic, L, T); if (!o.pic) freeCanvas(pic);
  // the picture sits a little below the frame's surface: a thin dark edge and a soft shadow from the top
  x.strokeStyle = 'rgba(0,0,0,.22)'; x.lineWidth = Math.max(1, IW * 0.003); x.strokeRect(L + x.lineWidth / 2, T + x.lineWidth / 2, IW - x.lineWidth, IH - x.lineWidth);
  const sg = x.createLinearGradient(0, T, 0, T + IH * 0.05); sg.addColorStop(0, 'rgba(0,0,0,.16)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = sg; x.fillRect(L, T, IW, IH * 0.05);
  const cap = (o.caps ?? INS.caps) ? (p.cap || '').trim() : '';
  if (cap) {
    let s = Math.min(B * 0.42, CW * 0.088); const font = k => INS_HAND.replace('{s}', k.toFixed(1)); x.font = font(s);
    while (x.measureText(cap).width > CW * 0.84 && s > 6) { s *= 0.93; x.font = font(s); }
    x.save(); x.translate(CW / 2, T + IH + B * 0.5); x.rotate(-0.018); x.fillStyle = fr[2]; x.globalAlpha = 0.9; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(cap, 0, 0); x.restore();
  }
  x.restore();
  return { c, pic: { x: L, y: T, w: IW, h: IH } };
}
const insCardAspect = fmt => { const f = INS_FORMATS[fmt]; return (1 + 2 * f.L) / (f.T + 1 / f.a + f.B); }; // card width / height

/* ----- backdrops for the photo dump and the video ----- */
function insBackdrop(x, W, H, bg, seed) {
  const R = fxRand(seed || 11), u = Math.min(W, H);
  if (bg === 'wood') {
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#9a6a42'); g.addColorStop(1, '#6b4225'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const pw = W / 3.2; for (let i = 0, px0 = -R() * pw; px0 < W; i++, px0 += pw) { // planks, each a slightly different tone, with grain
      x.fillStyle = `rgba(${R() > 0.5 ? '255,220,180' : '40,20,5'},${(0.04 + R() * 0.07).toFixed(3)})`; x.fillRect(px0, 0, pw, H);
      x.lineWidth = Math.max(1, u * 0.0015);
      for (let j = 0; j < 26; j++) { const lx = px0 + R() * pw, wob = pw * (0.01 + R() * 0.03), ph = R() * 6; x.strokeStyle = `rgba(50,25,8,${(0.05 + R() * 0.12).toFixed(3)})`; x.beginPath(); for (let y = 0; y <= H; y += H / 40) { const xx = lx + Math.sin(y / H * 7 + ph) * wob; y ? x.lineTo(xx, y) : x.moveTo(xx, y); } x.stroke(); }
      x.fillStyle = 'rgba(30,14,4,.55)'; x.fillRect(px0 - u * 0.002, 0, u * 0.004, H); // the gap between planks
    }
  } else if (bg === 'cork') {
    x.fillStyle = '#c39a6b'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / 260; i++) { const r = u * (0.0008 + R() * 0.0028); x.fillStyle = R() > 0.55 ? `rgba(90,55,25,${(0.25 + R() * 0.4).toFixed(2)})` : `rgba(240,210,160,${(0.2 + R() * 0.35).toFixed(2)})`; x.fillRect(R() * W, R() * H, r, r * (0.6 + R())); }
    x.strokeStyle = '#7a5434'; x.lineWidth = u * 0.03; x.strokeRect(0, 0, W, H); // the board's frame
  } else if (bg === 'lights') {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2a2233'); g.addColorStop(1, '#141019'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    drawFx(x, W, H, 'grain', { still: true, amt: 0.3, seed });
  } else if (bg === 'linen') {
    x.fillStyle = '#eee8df'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 7; i++) { const y = R() * H, a = (R() - 0.5) * 0.5, g = x.createLinearGradient(0, y - u * 0.08, 0, y + u * 0.08); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, `rgba(120,105,90,${(0.06 + R() * 0.08).toFixed(3)})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.save(); x.translate(W / 2, y); x.rotate(a); x.translate(-W / 2, -y); x.fillStyle = g; x.fillRect(-W, y - u * 0.08, W * 3, u * 0.16); x.restore(); }
    drawFx(x, W, H, 'grain', { still: true, amt: 0.25, seed });
  } else { x.fillStyle = '#f5d3da'; x.fillRect(0, 0, W, H); drawFx(x, W, H, 'grain', { still: true, amt: 0.2, seed }); }
  if (bg !== 'pink') drawFx(x, W, H, 'vignette', { amt: bg === 'lights' ? 0.6 : 0.4 });
}
/* where each print lies: a loose pile for tables and boards, rows hanging from strings for fairy lights */
function insLayout(n, W, H, fmt, bg, seed) {
  const R = fxRand(seed || 5), ca = insCardAspect(fmt), out = [];
  if (bg === 'lights') {
    const rows = n <= 2 ? 1 : n <= (W / H > 0.7 ? 6 : 4) ? 2 : n <= 9 ? 3 : 4, per = Math.ceil(n / rows), rowH = H * 0.92 / rows;
    const cw = Math.min(W * 0.86 / per * 0.9, rowH * 0.8 * ca), lines = [];
    for (let r = 0, i = 0; r < rows; r++) {
      const k = Math.min(per, n - i), y0 = H * 0.06 + rowH * r + rowH * 0.1, sag = rowH * 0.08; lines.push({ y: y0, sag });
      for (let j = 0; j < k; j++, i++) { const fx = (j + 0.5) / k, cx = W * (0.07 + 0.86 * fx), py = y0 + sag * Math.sin(Math.PI * (cx / W)); out.push({ cx, cy: py + cw / ca / 2 + cw * 0.02, w: cw, rot: (R() - 0.5) * 0.12, peg: py }); }
    }
    out.lines = lines; return out;
  }
  let best = null; // a loose grid, as large as fits, centred: side by side the prints overlap a little, rows hardly (the captions stay readable)
  for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), w = Math.min(W * 0.9 / (1 + (cols - 1) * 0.86), H * 0.92 / (1 + (rows - 1) * 0.97) * ca, W * (n === 1 ? 0.66 : 0.62)); if (!best || w > best.w + 0.5) best = { cols, rows, w }; }
  const { cols, rows, w } = best, ch = w / ca, sx = w * 0.86, sy = ch * 0.97, y0 = (H - (ch + sy * (rows - 1))) / 2 + ch / 2;
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols), c = i % cols, x0 = (W - (w + sx * (inRow - 1))) / 2 + w / 2;
    out.push({ cx: x0 + sx * c + (R() - 0.5) * w * 0.1, cy: y0 + sy * r + (R() - 0.5) * ch * 0.08, w, rot: (R() - 0.5) * (n === 1 ? 0.12 : 0.3) });
  }
  return out;
}
function insDrawCard(x, card, s, alpha = 1) {
  const h = s.w / card.width * card.height; x.save(); x.globalAlpha = alpha; x.translate(s.cx, s.cy); x.rotate(s.rot || 0);
  x.shadowColor = 'rgba(0,0,0,.38)'; x.shadowBlur = s.w * 0.05; x.shadowOffsetY = s.w * 0.018; x.drawImage(card, -s.w / 2, -h / 2, s.w, h); x.restore();
}
function insPin(x, s, bg, i) { // a push pin (cork board) or a wooden peg (fairy lights) at the top of a print
  const h = s.w / insCardAspect(INS.fmt); x.save(); x.translate(s.cx, s.cy); x.rotate(s.rot || 0); const ty = -h / 2, r = s.w * 0.05;
  if (bg === 'cork') { x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = r * 0.8; x.shadowOffsetY = r * 0.35; const g = x.createRadialGradient(-r * 0.3, ty + r * 0.6, r * 0.1, 0, ty + r, r); const col = ['#e8463c', '#2f7de1', '#f2b33d', '#3bb37a'][i % 4]; g.addColorStop(0, '#fff'); g.addColorStop(0.25, col); g.addColorStop(1, col); x.fillStyle = g; x.beginPath(); x.arc(0, ty + r, r, 0, 7); x.fill(); }
  else { x.fillStyle = '#c99a62'; x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = r * 0.5; x.fillRect(-r * 0.45, ty - r * 1.3, r * 0.9, r * 2.6); x.shadowBlur = 0; x.fillStyle = 'rgba(80,50,20,.5)'; x.fillRect(-r * 0.06, ty - r * 1.3, r * 0.12, r * 2.6); }
  x.restore();
}
function insStrings(x, W, lay, t) { // the strings of fairy lights, with warm bulbs that twinkle in the video
  for (const [li, l] of (lay.lines || []).entries()) {
    const yAt = px => l.y + l.sag * Math.sin(Math.PI * (px / W)); x.save(); x.strokeStyle = 'rgba(240,230,210,.75)'; x.lineWidth = Math.max(1.5, W * 0.0025); x.beginPath();
    for (let px = 0; px <= W; px += W / 40) px ? x.lineTo(px, yAt(px)) : x.moveTo(px, yAt(px)); x.stroke();
    for (let k = 0; k < 9; k++) {
      const px = W * (k + 0.5 + (li % 2) * 0.5) / 9.5, py = yAt(px) + W * 0.012, on = 0.75 + 0.25 * Math.sin((t || 0) * 3 + k * 1.7 + li), r = W * 0.03;
      const g = x.createRadialGradient(px, py, 0, px, py, r * 2.2); g.addColorStop(0, `rgba(255,214,130,${(0.9 * on).toFixed(3)})`); g.addColorStop(0.25, `rgba(255,180,80,${(0.35 * on).toFixed(3)})`); g.addColorStop(1, 'rgba(255,160,60,0)');
      x.fillStyle = g; x.beginPath(); x.arc(px, py, r * 2.2, 0, 7); x.fill(); x.fillStyle = '#fff3d6'; x.beginPath(); x.ellipse(px, py, r * 0.22, r * 0.32, 0, 0, 7); x.fill();
    }
    x.restore();
  }
}
/* the photo dump: every print laid out on one backdrop */
async function insDumpRender(W, H, cardW) {
  await insFont();
  const ps = INS.photos, seed = 31 + ps.length * 7 + Object.keys(INS_BGS).indexOf(INS.bg), lay = insLayout(ps.length, W, H, INS.fmt, INS.bg, seed);
  const c = canvasOf(W, H), x = c.getContext('2d'); insBackdrop(x, W, H, INS.bg, seed);
  if (INS.bg === 'lights') insStrings(x, W, lay, 0.4);
  for (let i = 0; i < ps.length; i++) {
    const s = lay[i], f = INS_FORMATS[INS.fmt], { c: card } = insCard(ps[i], { w: Math.min(cardW || 1200, Math.round(s.w * 1.6 / (1 + 2 * f.L))) });
    insDrawCard(x, card, s); freeCanvas(card); if (INS.bg === 'cork' || INS.bg === 'lights') insPin(x, s, INS.bg, i);
    await sleep(0);
  }
  return c;
}

/* ----- the developing video: each print comes out of the camera, gets a shake, develops, then lands in the pile ----- */
const INS_STEP = 2.6, INS_LEAD = 0.5, INS_TAIL = 2.4;
const insFilmLen = n => INS_LEAD + n * INS_STEP + INS_TAIL;
async function insFilmSound(n, dur) {
  const sr = 44100, oc = new OfflineAudioContext(2, Math.ceil((dur + 0.3) * sr), sr), out = oc.createGain(); out.gain.value = 0.9; out.connect(oc.destination);
  try { const mus = await renderMusic('lofi', dur), s = oc.createBufferSource(), g = oc.createGain(); s.buffer = mus; g.gain.value = 0.55; s.connect(g); g.connect(out); s.start(0); } catch (e) { }
  const nb = oc.createBuffer(1, sr, sr), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const burst = (t, f, q, v, len) => { const s = oc.createBufferSource(), bp = oc.createBiquadFilter(), g = oc.createGain(); s.buffer = nb; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(bp); bp.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.05); };
  for (let i = 0; i < n; i++) {
    const t = INS_LEAD + i * INS_STEP;
    burst(t - 0.12, 2600, 1.4, 0.7, 0.05); burst(t - 0.07, 900, 2, 0.5, 0.06); // the shutter: click-clack
    const o = oc.createOscillator(), lp = oc.createBiquadFilter(), g = oc.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.linearRampToValueAtTime(175, t + 0.45); // the motor pushing the print out
    lp.type = 'lowpass'; lp.frequency.value = 900; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.04); g.gain.setValueAtTime(0.12, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + 0.55); burst(t + 0.02, 400, 0.7, 0.1, 0.45);
  }
  return oc.startRendering();
}
const insEase = p => 1 - Math.pow(1 - clamp(p, 0, 1), 3), insSmooth = (a, b, v) => { const p = clamp((v - a) / (b - a), 0, 1); return p * p * (3 - 2 * p); };
async function insFilmPrep(W, H) {
  await insFont();
  const ps = INS.photos.slice(0, 8), seed = 77 + ps.length, lay = insLayout(ps.length, W, H * 0.94, INS.fmt, INS.bg, seed), f = INS_FORMATS[INS.fmt];
  for (const s of lay) s.cy += H * 0.03; if (lay.lines) for (const l of lay.lines) l.y += H * 0.03;
  const bgc = canvasOf(W, H); insBackdrop(bgc.getContext('2d'), W, H, INS.bg, seed);
  const cw = Math.min(W * 0.74, H * 0.62 * insCardAspect(INS.fmt)), IW = Math.round(cw / (1 + 2 * f.L)), prints = [];
  for (const p of ps) {
    const pic = insPicture(p, INS.fmt, INS.look, IW), { c, pic: r } = insCard(p, { w: IW, pic }); freeCanvas(pic);
    const ghost = canvasOf(r.w, r.h), gx = ghost.getContext('2d'); gx.drawImage(c, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h); // half developed: faint and blue-green
    colorPass(ghost, INS_ZERO, { fade: 0.9, con: -0.55, sat: -0.75, temp: -0.25, ts: [-10, 10, 18] }, 1);
    prints.push({ c, r, ghost }); await sleep(0);
  }
  return { ps, lay, bgc, prints, cw, W, H, n: ps.length, dur: insFilmLen(ps.length) };
}
function insFilmFrame(x, F, t) {
  const { W, H, lay, prints, cw } = F; x.drawImage(F.bgc, 0, 0);
  if (INS.bg === 'lights') insStrings(x, W, lay, t);
  const pins = INS.bg === 'cork' || INS.bg === 'lights';
  for (let i = 0; i < F.n; i++) { // prints already in the pile
    const lt = t - (INS_LEAD + i * INS_STEP); if (lt < INS_STEP) continue; insDrawCard(x, prints[i].c, lay[i]); if (pins) insPin(x, lay[i], INS.bg, i);
  }
  for (let i = 0; i < F.n; i++) { // the print being shown: out of the camera, shaken, developing, then flying to its place
    const lt = t - (INS_LEAD + i * INS_STEP); if (lt < 0 || lt >= INS_STEP) continue;
    const P = prints[i], ch = cw / P.c.width * P.c.height, home = { cx: W / 2, cy: H * 0.5, w: cw, rot: -0.03 };
    let s = { ...home }; const out = insEase(lt / 0.45); s.cy = H + ch * 0.6 - (H + ch * 0.6 - home.cy) * out;
    if (lt > 0.45 && lt < 1.25) s.rot += Math.sin((lt - 0.45) * 26) * 0.05 * (1 - (lt - 0.45) / 0.8); // a shake, the way everyone does
    const fly = insSmooth(2.05, 2.6, lt), L = lay[i]; if (fly > 0) s = { cx: s.cx + (L.cx - s.cx) * fly, cy: s.cy + (L.cy - s.cy) * fly, w: s.w + (L.w - s.w) * fly, rot: s.rot + (L.rot - s.rot) * fly };
    insDrawCard(x, P.c, s);
    const dev = clamp((lt - 0.3) / 1.6, 0, 1), gA = 1 - insSmooth(0.35, 1, dev), uA = 1 - insSmooth(0, 0.5, dev);
    if (gA > 0.001) { // the undeveloped picture: dark olive, then faint blue-green, then the photo
      const k = s.w / P.c.width; x.save(); x.translate(s.cx, s.cy); x.rotate(s.rot); x.translate(-s.w / 2, -s.w / P.c.width * P.c.height / 2);
      x.globalAlpha = gA; x.drawImage(P.ghost, P.r.x * k, P.r.y * k, P.r.w * k, P.r.h * k);
      if (uA > 0.001) { x.globalAlpha = uA; x.fillStyle = '#2f3430'; x.fillRect(P.r.x * k, P.r.y * k, P.r.w * k, P.r.h * k); }
      x.restore();
    }
  }
}
async function insFilmMake(canvas, onTick) {
  const F = await insFilmPrep(canvas.width, canvas.height), x = canvas.getContext('2d');
  insFilmFrame(x, F, 0);
  const sound = await insFilmSound(F.n, F.dur).catch(() => null);
  const ac = takeAC(); ac.resume().catch(() => { }); const outN = ac.createGain();
  let src = null; if (sound) { src = ac.createBufferSource(); src.buffer = sound; src.connect(outN); }
  const rec = await startRec(canvas, ac, sound ? outN : null, { vbr: 8e6, abr: 160e3 });
  if (src) src.start(ac.currentTime + 0.02);
  let t = 0, last = performance.now();
  await new Promise(res => {
    const step = now => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if ((ac.state === 'suspended' || ac.state === 'interrupted') && !document.hidden) ac.resume().catch(() => { });
      insFilmFrame(x, F, Math.min(t, F.dur)); rec.frame(); t += dt; onTick?.(t / F.dur);
      if (t >= F.dur) return res(); requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  let blob; try { blob = await rec.stop(); } finally { try { src?.stop(); } catch (e) { } ac.close().catch(() => { }); for (const p of F.prints) { freeCanvas(p.c); freeCanvas(p.ghost); } freeCanvas(F.bgc); }
  return blob;
}

/* ----- the screen ----- */
const insFmtHTML = () => `<div class="avtst insfmt" role="group" aria-label="Film">${Object.entries(INS_FORMATS).map(([k, f]) => `<button class="avts" data-act="insFmt" data-k="${k}" aria-pressed="${INS.fmt === k}"><i class="insico f-${k}" aria-hidden="true"></i><b>${f.name}</b><span class="small">${f.sub}</span></button>`).join('')}</div>`;
const insFrameHTML = () => `<div class="insfr" role="group" aria-label="Frame colour">${Object.entries(INS_FRAMES).map(([k, [n, c]]) => `<button data-act="insFrame" data-k="${k}" aria-pressed="${INS.frame === k}" aria-label="${n}" title="${n}" style="--c:${c}"></button>`).join('')}</div>`;
const insLookHTML = () => `<div class="chips colchips" role="group" aria-label="Look">${Object.entries(INS_LOOKS).map(([k, [n, d]]) => `<button data-act="insLook" data-k="${k}" aria-pressed="${INS.look === k}" title="${d}">${n}</button>`).join('')}</div>
    <p class="small muted" id="insLookD" style="margin:-4px 0 0">${INS_LOOKS[INS.look][1]}</p>`;
const insCapsHTML = () => `<label class="sw"><input type="checkbox" data-act="insCaps" ${INS.caps ? 'checked' : ''}> Handwritten caption (place and date, tap to change)</label>`;
const insOptsHTML = () => `<div class="aivl">Film</div>${insFmtHTML()}<div class="aivl">Frame colour</div>${insFrameHTML()}<div class="aivl">Look</div>${insLookHTML()}${insCapsHTML()}`;
function insPrintsHTML() {
  const n = INS.photos.length;
  if (!n) return `<div class="drop insdrop"><button class="btn primary big" data-act="insPick">Choose photos</button><p class="muted small">Up to ${INS_MAX}. Group shots, friends, food, the view: anything looks better on instant film.</p></div>`;
  return `<ul class="inslist">${INS.photos.map((p, i) => `<li class="insc"><canvas data-insi="${i}" aria-label="Instant print ${i + 1}"></canvas>
      ${INS.caps ? `<input type="text" class="inscap" data-insc="${i}" maxlength="32" value="${esc(p.cap || '')}" aria-label="Caption for print ${i + 1}">` : ''}
      <button class="insed" data-act="insEdit" data-i="${i}" aria-label="Edit print ${i + 1}: text, stickers, drawing">${TLI.draw}</button><button class="avtx" data-act="insDrop" data-i="${i}" aria-label="Remove print ${i + 1}">✕</button></li>`).join('')}
      ${n < INS_MAX ? `<li><button class="avtslot avtadd insadd" data-act="insPick">${ico('plus', 20)}<span class="small">Add photos</span></button></li>` : ''}</ul>`;
}
const insShareBtn = act => navigator.canShare ? `<button class="btn sm" data-act="${act}">Share</button>` : '';
function insDumpHTML() {
  const d = INS.dump; return `<div class="chips colchips" role="group" aria-label="Backdrop">${Object.entries(INS_BGS).map(([k, n]) => `<button data-act="insBg" data-k="${k}" aria-pressed="${INS.bg === k}">${n}</button>`).join('')}</div>
    <div class="chips colchips" role="group" aria-label="Shape">${Object.entries(INS_SHAPES).map(([k, [n]]) => `<button data-act="insShape" data-k="${k}" aria-pressed="${INS.shape === k}">${n}</button>`).join('')}</div>
    <div class="row"><button class="btn teal" data-act="insDump" ${INS.busy ? 'disabled' : ''}>Make photo dump</button><span class="small muted">All your prints in one picture.</span></div>
    ${d ? `<img class="insout" src="${d.url}" alt="Photo dump of your instant prints"><div class="row" style="flex-wrap:wrap"><button class="btn primary sm" data-act="insDumpSave">Save</button>${insShareBtn('insDumpShare')}<button class="btn sm" data-act="insDumpEdit">Add text and stickers</button></div>` : ''}`;
}
function insFilmHTML() {
  const fm = INS.film; return `<p class="small muted">A ${Math.round(insFilmLen(Math.min(8, INS.photos.length)))}-second story: each print slides out of the camera, gets a shake and develops, to a lo-fi beat.${INS.photos.length > 8 ? ' Uses the first 8 prints.' : ''}</p>
    <div class="chips colchips" role="group" aria-label="Backdrop">${Object.entries(INS_BGS).map(([k, n]) => `<button data-act="insBg" data-k="${k}" aria-pressed="${INS.bg === k}">${n}</button>`).join('')}</div>
    <div class="row"><button class="btn teal" data-act="insFilm" ${INS.busy ? 'disabled' : ''}>${ico('studio', 18)} Make the video</button></div>
    <div class="insfilm" id="insFilmBox" ${INS.busy === 'film' ? '' : 'hidden'}><canvas id="insFilmC" width="1080" height="1920"></canvas><p class="small muted" id="insFilmP" role="status">Filming… keep this screen open.</p></div>
    ${fm ? `<video class="insout" controls playsinline preload="metadata" src="${fm.url}#t=0.1"></video><div class="row" style="flex-wrap:wrap"><button class="btn primary sm" data-act="insFilmSave">Save video</button>${insShareBtn('insFilmShare')}<button class="btn sm" data-act="insFilmEdit">Open in Video editor</button></div>` : ''}`;
}
/* once there are photos: the full-screen look of the photo editor (phshell.js), the prints behind and the choices in panels */
const INST = [['film', 'Film'], ['frame', 'Frame'], ['look', 'Look'], ['text', 'Captions'], ['photos', 'Add photos'], ['dump', 'Photo dump'], ['video', 'Developing video'], ['save', 'Save & share']];
const insPanel = t => t === 'film' ? insFmtHTML() : t === 'frame' ? insFrameHTML() : t === 'look' ? insLookHTML() : t === 'text' ? insCapsHTML() + '<p class="small muted">Tap the line under a print to change its words.</p>' : t === 'dump' ? insDumpHTML() : t === 'video' ? insFilmHTML()
  : t === 'photos' ? `<button class="btn primary" data-act="insPick" ${INS.photos.length < INS_MAX ? '' : 'disabled'}>${ico('plus', 18)} Choose photos</button><p class="small muted">${INS.photos.length} of ${INS_MAX} prints.</p>`
  : `<div class="row"><button class="btn primary" data-act="insSave">${ico('down', 18)} Save ${INS.photos.length > 1 ? `all ${INS.photos.length} prints` : 'print'}</button>${insShareBtn('insShare')}</div><p class="small muted">Made on this device. The prints don’t carry the photo’s location or other details.</p>`;
function insShell() {
  const ed = edS(); phPaint({ key: 'instant', title: 'Instant photos', x: 'data-act="tab" data-v="home" aria-label="Close: back to Home"', save: '<button class="btn primary vedexp" data-act="insSave">Save</button>', cls: 'insstage', tl: dscBtn('instant'),
    stage: '<div id="insPrints"></div><p class="avtwait small" id="insWait" role="status" hidden><i class="aivspin" aria-hidden="true"></i><span></span></p><input type="file" id="inspick" accept="image/*,.heic" multiple hidden>',
    tools: INST, tool: ed.tool, shut: ed.shut, sheetTitle: INST.find(t => t[0] === ed.tool)?.[1] || '', sheet: insPanel(ed.tool), foot: '<span class="small muted">Drag a print to move the photo inside it. The pencil adds text, stickers and drawing.</span>' });
  phSet($('#insPrints'), insPrintsHTML()); insInput(); insWire(); insFont().then(() => S.view === 'instant' && insPaint());
}
function insInput() { $('#inspick').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; await insAdd(fs); }; }
/* a finished print, the photo dump or the developing video in the full editors */
A.insEdit = async d => { const p = INS.photos[+d.i]; if (!p) return; await insFont(); const { c } = insCard(p, { w: INS.fmt === 'wide' ? 1600 : 1200 }), b = await toBlob(c, 'image/jpeg', 0.94); freeCanvas(c); openInPhotoEditor(b, `tripedit-instant-${insStamp()}-${+d.i + 1}.jpg`); };
A.insDumpEdit = () => { if (INS.dump) openInPhotoEditor(INS.dump.blob, insDumpFile().name); };
A.insFilmEdit = () => { if (INS.film) openInVideoEditor([insFilmFile()]); };
// before any photos: the photo button first; after: the film choices, then the prints
const insFormHTML = () => `<div id="insPrints">${insPrintsHTML()}</div><p class="avtwait small" id="insWait" role="status" hidden><i class="aivspin" aria-hidden="true"></i><span></span></p><div id="insOpts">${insOptsHTML()}</div>`;
function viewInstant() {
  if (INS.photos.length) return insShell(); document.body.classList.remove('phv'); S.ied = null;
  main.innerHTML = `<section class="band aihub aivideo instant"><div class="wrap">${dscBar('instant')}
    <p class="kicker"><i></i>Instant photos · free</p>
    <h1 class="lh">Your photos as <span class="grad-t">instant film prints.</span></h1>
    <p class="muted">The retro instant-camera look, without buying film: a white or coloured frame, soft faded colour, and your place and date written by hand. Then make a photo dump or a video of them developing.</p>
    <div class="aivform" id="insForm">${insFormHTML()}</div>
    <p class="privacy">${LOCK.replace(/18/g, '20')}<span>Made on this device. Your photos aren’t uploaded, and the prints don’t carry the photo’s location or other details.</span></p>
  </div></section>
  <input type="file" id="inspick" accept="image/*,.heic" multiple hidden>`;
  insInput(); insWire(); insFont().then(() => S.view === 'instant' && insPaint());
}
async function insAdd(files) {
  await insFont();
  const room = INS_MAX - INS.photos.length; if (files.length > room) toast(`Up to ${INS_MAX} prints at a time`);
  for (const f of files.slice(0, Math.max(0, room))) {
    let im; try { im = await decodeImage(f); } catch (e) { toast(e.message || 'That photo couldn’t be opened'); continue; }
    const meta = /jpe?g$/i.test(f.name || '') || /jpeg/.test(f.type) ? await readJpegMeta(f).catch(() => ({})) : {};
    const img = scaled(im, 1800); if (im.close) im.close();
    const p = { img, time: meta.time || f.lastModified || Date.now(), exif: !!meta.time, lat: meta.lat ?? null, lon: meta.lon ?? null, fx: 0.5, fy: 0.42, seed: fxSeed((f.name || '') + f.size + INS.photos.length) };
    if (srcH(img) > srcW(img) * 1.1) p.fy = 0.35; // tall photos: faces are usually in the upper part
    p.cap = insCapFor(p); INS.photos.push(p);
  }
  insChanged(true);
}
function insChanged(prints) { if (INS.dump) { URL.revokeObjectURL(INS.dump.url); INS.dump = null; } if (prints) return viewInstant(); insMorePaint(); insWire(); }
// scroll the panel (only the panel) to what was just made
const insSeeOut = () => { const p = $('.phx .tpanel'); if (p) p.scrollTo({ top: p.scrollHeight, behavior: 'smooth' }); };
const insMorePaint = () => { const ed = edS(), p = S.view === 'instant' && $('.phx .tpanel'); if (p && INS.photos.length && (ed.tool === 'dump' || ed.tool === 'video')) p.innerHTML = insPanel(ed.tool); };
let insPaintT = 0;
function insPaint(only) { // the previews, small so changes show at once
  for (const cv of $$('canvas[data-insi]')) {
    const i = +cv.dataset.insi; if (only != null && i !== only) continue; const p = INS.photos[i]; if (!p) continue;
    const { c } = insCard(p, { w: 320 }); cv.width = c.width; cv.height = c.height; cv.getContext('2d').drawImage(c, 0, 0); freeCanvas(c);
  }
}
function insWire() {
  insPaint();
  for (const inp of $$('input[data-insc]')) inp.oninput = () => { const p = INS.photos[+inp.dataset.insc]; if (!p) return; p.cap = inp.value; clearTimeout(insPaintT); insPaintT = setTimeout(() => { insPaint(+inp.dataset.insc); if (INS.dump) insChanged(false); }, 250); };
  for (const cv of $$('canvas[data-insi]')) { // drag to move the photo inside its frame
    let st = null;
    cv.onpointerdown = e => { const p = INS.photos[+cv.dataset.insi]; if (!p) return; st = { x: e.clientX, y: e.clientY, fx: p.fx, fy: p.fy, p }; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = e => {
      if (!st) return; const f = INS_FORMATS[INS.fmt], r = cv.getBoundingClientRect(), iw = r.width / (1 + 2 * f.L), ih = iw / f.a, sw = srcW(st.p.img), sh = srcH(st.p.img), k = Math.max(iw / sw, ih / sh);
      const ex = sw * k - iw, ey = sh * k - ih; st.p.fx = ex > 1 ? clamp(st.fx - (e.clientX - st.x) / ex, 0, 1) : 0.5; st.p.fy = ey > 1 ? clamp(st.fy - (e.clientY - st.y) / ey, 0, 1) : 0.5;
      if (!st.raf) st.raf = requestAnimationFrame(() => { if (st) st.raf = 0; insPaint(+cv.dataset.insi); });
    };
    cv.onpointerup = cv.onpointercancel = () => { if (st && INS.dump) insChanged(false); st = null; };
  }
}
A.instant = () => { closeSheet(); $('#dlg').hidden = true; S.project = null; go('instant'); };
A.insPick = () => $('#inspick').click();
A.insDrop = d => { const p = INS.photos.splice(+d.i, 1)[0]; freeCanvas(p?.img); insChanged(true); };
const insSet = (k, v) => { INS[k] = v; $$(`[data-act=ins${k[0].toUpperCase() + k.slice(1)}]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.k === v)); };
A.insFmt = d => { insSet('fmt', d.k); insPaint(); insChanged(false); };
A.insFrame = d => { insSet('frame', d.k); insPaint(); insChanged(false); };
A.insLook = d => { insSet('look', d.k); const el = $('#insLookD'); if (el) el.textContent = INS_LOOKS[d.k][1]; insPaint(); insChanged(false); };
A.insCaps = () => { INS.caps = !INS.caps; insChanged(true); };
A.insBg = d => { insSet('bg', d.k); if (INS.dump) insChanged(false); };
A.insShape = d => { insSet('shape', d.k); if (INS.dump) insChanged(false); };
const insBusy = (on, msg) => { const el = $('#insWait'); if (!el) return; el.hidden = !on; if (msg) el.lastChild.textContent = msg; };
const insStamp = () => new Date().toISOString().slice(0, 10);
async function insFiles() {
  const out = []; insBusy(true, 'Making your prints…'); await insFont();
  try { for (const [i, p] of INS.photos.entries()) { const { c } = insCard(p, { w: INS.fmt === 'wide' ? 1600 : 1200 }); out.push(new File([await toBlob(c, 'image/jpeg', 0.92)], `tripedit-instant-${insStamp()}-${i + 1}.jpg`, { type: 'image/jpeg' })); freeCanvas(c); await sleep(0); } }
  finally { insBusy(false); }
  return out;
}
A.insSave = async () => {
  if (!INS.photos.length) return; const fs = await insFiles();
  if (IOS && fs.length > 1 && navigator.canShare?.({ files: fs })) { try { toast('Tap “Save Images” to put them in Photos', 4000); return await navigator.share({ files: fs }); } catch (e) { if (e.name === 'AbortError') return; } }
  for (const f of fs) { await saveFile(f, f.name); await sleep(350); }
};
async function insShareFiles(fs, title) {
  try { if (navigator.canShare?.({ files: fs })) return await navigator.share({ files: fs, title }); } catch (e) { if (e.name === 'AbortError') return; }
  for (const f of fs) await saveFile(f, f.name);
}
A.insShare = async () => { if (INS.photos.length) insShareFiles(await insFiles(), 'Instant prints'); };
A.insDump = async () => {
  if (INS.busy || !INS.photos.length) return; INS.busy = true; insBusy(true, 'Laying out your prints…');
  try { const [, W, H] = INS_SHAPES[INS.shape], c = await insDumpRender(W, H), b = await toBlob(c, 'image/jpeg', 0.92); freeCanvas(c); if (INS.dump) URL.revokeObjectURL(INS.dump.url); INS.dump = { blob: b, url: URL.createObjectURL(b) }; }
  catch (e) { toast('The photo dump couldn’t be made: ' + (e.message || e)); }
  insBusy(false); INS.busy = false; insMorePaint(); setTimeout(() => insSeeOut(), 100);
};
const insDumpFile = () => new File([INS.dump.blob], `tripedit-photo-dump-${insStamp()}.jpg`, { type: 'image/jpeg' });
A.insDumpSave = () => { if (INS.dump) saveFile(INS.dump.blob, insDumpFile().name); };
A.insDumpShare = () => { if (INS.dump) insShareFiles([insDumpFile()], 'Photo dump'); };
A.insFilm = async () => {
  if (INS.busy || !INS.photos.length) return; INS.busy = 'film';
  if (INS.film) { URL.revokeObjectURL(INS.film.url); INS.film = null; }
  insMorePaint(); insSeeOut();
  const lock = keepAwake();
  try {
    const blob = await insFilmMake($('#insFilmC'), p => { const el = $('#insFilmP'); if (el) el.textContent = `Filming… ${Math.min(99, Math.round(p * 100))}%. Keep this screen open.`; });
    INS.film = { blob, url: URL.createObjectURL(blob), ext: /mp4/.test(blob.type) ? 'mp4' : 'webm' };
  } catch (e) { toast('The video couldn’t be made: ' + (e.message || e), 6000); }
  try { await lock?.release(); } catch (x) { }
  INS.busy = false; if (S.view === 'instant') { insMorePaint(); setTimeout(() => insSeeOut(), 100); }
};
const insFilmFile = () => new File([INS.film.blob], `tripedit-instant-video-${insStamp()}.${INS.film.ext}`, { type: INS.film.blob.type });
A.insFilmSave = () => { if (INS.film) saveFile(INS.film.blob, insFilmFile().name); };
A.insFilmShare = () => { if (INS.film) insShareFiles([insFilmFile()], 'Instant prints'); };
/* from a trip's Share screen: the trip's best photos, with the trip's own edits, straight into prints */
A.tripInstant = async () => {
  const P = S.project, picks = (P?._picks || []).filter(i => i.type === 'photo').slice(0, 8); if (!picks.length) return toast('Pick some photos for the album first');
  insBusy(true, 'Getting your photos…'); INS.photos.forEach(p => freeCanvas(p.img)); INS.photos = [];
  try {
    for (const it of picks) {
      try {
        const r = await renderPhoto(it, P, 0, false), im = await decodeImage(r.blob), img = scaled(im, 1800); if (im.close) im.close();
        const p = { img, time: it.time || Date.now(), exif: it.src0 === 'exif' || !!it.time0, lat: it.lat ?? null, lon: it.lon ?? null, fx: it.m?.fx ?? 0.5, fy: it.m?.fy ?? 0.42, seed: fxSeed(it.id) };
        p.cap = insCapFor(p); INS.photos.push(p);
      } catch (e) { }
    }
  } finally { insBusy(false); }
  if (INS.dump) { URL.revokeObjectURL(INS.dump.url); INS.dump = null; } if (INS.film) { URL.revokeObjectURL(INS.film.url); INS.film = null; }
  S.project = null; go('instant');
};
Object.assign(window.TripEdit, { INS, insCard, insDumpRender, insFilmPrep, insFilmFrame, insAdd });
