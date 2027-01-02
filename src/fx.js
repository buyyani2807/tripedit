/* ---------- effects shared by Reel Studio (drawn every frame) and photos and collages (drawn once, "still") ---------- */
const PFX = { none: 'None', grain: 'Film grain', dust: 'Dust & scratches', vhs: 'Retro VHS', date: 'Date stamp', glitch: 'Glitch', rgb: 'RGB split', leak: 'Light leak', prism: 'Prism', glow: 'Dreamy glow', vignette: 'Vignette' };
const FXM = {}; // more effects, drawn by name (src/vmore.js)
let fxNoiseC = null;
function fxNoise() { if (fxNoiseC) return fxNoiseC; const c = fxNoiseC = canvasOf(256, 256), x = c.getContext('2d'), d = x.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return c; }
function fxRand(seed) { let s = (seed >>> 0) || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
function fxSeed(str) { let h = 2166136261; for (const ch of String(str || 'x')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
let fxTmpC = null, fxSmC = null;
function fxSmall(w, h) { if (!fxSmC || fxSmC.width !== w || fxSmC.height !== h) fxSmC = canvasOf(w, h); return fxSmC; }
function fxCopy(src, W, H) { const c = fxTmpC && fxTmpC.width === W && fxTmpC.height === H ? fxTmpC : (fxTmpC = canvasOf(W, H)), x = c.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(src, 0, 0, W, H); x.globalCompositeOperation = 'source-over'; return c; }
const vWallMs = ms => ms ? ms + new Date(ms).getTimezoneOffset() * MIN : ms; // Reel Studio keeps wall-clock times as UTC; the date stamp reads local time
const fxDateText = v => { const d = new Date(Number.isFinite(+v) && +v > 0 ? +v : Date.now()); return `'${String(d.getFullYear()).slice(2)}  ${d.getMonth() + 1}  ${d.getDate()}`; };
const FX_MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/* o: t (seconds), still (photo: fixed randomness), amt (0..1 strength), date (ms), seed, src (what to sample; the canvas itself by default) */
function drawFx(ctx, W, H, fx, o = {}) {
  if (!fx || fx === 'none') return;
  const t = o.t || 0, amt = o.amt ?? 1, still = !!o.still, u = Math.min(W, H), k = Math.max(1, u / 900);
  const rnd = still ? fxRand(o.seed || 7) : fxRand(fxSeed(fx) + Math.floor(t * 12) * 7919), R = still ? rnd : Math.random;
  const noise = (a, op) => { ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = op; const p = ctx._fxPat || (ctx._fxPat = ctx.createPattern(fxNoise(), 'repeat')); if (p.setTransform && typeof DOMMatrix !== 'undefined') p.setTransform(new DOMMatrix().translate(R() * 256, R() * 256).scale(k)); ctx.fillStyle = p; ctx.fillRect(0, 0, W, H); ctx.restore(); };
  const shifted = (d, a) => { const tmp = fxCopy(o.src || ctx.canvas, W, H); ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = a; ctx.drawImage(tmp, d, 0); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 1; ctx.fillStyle = `rgba(255,90,120,${(0.1 * amt).toFixed(3)})`; ctx.fillRect(0, 0, W, H); ctx.restore(); return tmp; };
  ctx.save();
  if (FXM[fx]) FXM[fx](ctx, W, H, { t, lt: o.lt ?? t, amt, u, still, rnd, src: o.src || ctx.canvas, noise });
  else if (fx === 'glitch' || fx === 'rgb') {
    if (fx === 'rgb' || still || (t * 1.7 % 1) < 0.16) {
      const tmp = shifted(u * (fx === 'rgb' ? 0.008 : 0.018) * (0.4 + 0.6 * amt), 0.55 * amt);
      if (fx === 'glitch') for (let i = 0; i < 7; i++) { const y = rnd() * H, h = H * (0.01 + 0.045 * rnd()), dx = (rnd() - 0.5) * W * 0.12 * amt; ctx.drawImage(tmp, 0, y, W, h, dx, y, W, h); }
    }
  } else if (fx === 'vhs') {
    shifted(u * 0.006, 0.3 * amt);
    ctx.globalAlpha = 0.18 * amt; ctx.fillStyle = '#000'; const step = Math.max(3, Math.round(H / 270)); for (let y = 0; y < H; y += step) ctx.fillRect(0, y, W, step * 0.4);
    noise(0.09 * amt, 'source-over');
    const by = (still ? 0.72 : t * 0.25 % 1) * H; ctx.globalAlpha = 0.12 * amt; ctx.fillStyle = '#fff'; ctx.fillRect(0, by, W, H * 0.02);
    const d = new Date(Number.isFinite(+o.date) && +o.date > 0 ? +o.date : Date.now());
    ctx.globalAlpha = 0.9; ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(u * 0.045)}px ui-monospace,Menlo,Consolas,monospace`; ctx.shadowColor = '#000'; ctx.shadowBlur = u * 0.006;
    ctx.fillText('▶ PLAY', W * 0.07, H * 0.1); ctx.fillText(`${FX_MON[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')} ${d.getFullYear()}`, W * 0.07, H * 0.94);
  } else if (fx === 'date') {
    const s = Math.round(u * 0.05); ctx.font = `700 ${s}px ui-monospace,Menlo,Consolas,monospace`; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ff9a2e'; ctx.shadowColor = 'rgba(255,110,20,.9)'; ctx.shadowBlur = s * 0.35; ctx.globalAlpha = 0.6 + 0.4 * amt; ctx.fillText(fxDateText(o.date), W - u * 0.06, H - u * 0.06); ctx.shadowBlur = 0; ctx.globalAlpha = 0.55 * amt; ctx.fillStyle = '#ffd9a8'; ctx.fillText(fxDateText(o.date), W - u * 0.06, H - u * 0.06);
  } else if (fx === 'leak') {
    ctx.globalCompositeOperation = 'screen'; const a = still ? 0.9 + rnd() * 0.6 : t * 0.6, cx = W * (0.5 + 0.55 * Math.sin(a)), cy = H * (0.3 + 0.3 * Math.cos(a * 0.7));
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.7); g.addColorStop(0, `rgba(255,150,60,${(0.55 * amt).toFixed(3)})`); g.addColorStop(0.45, `rgba(255,60,90,${(0.22 * amt).toFixed(3)})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else if (fx === 'prism') {
    ctx.globalCompositeOperation = 'screen'; const p = still ? 0.15 : (Math.sin(t * 0.8) + 1) / 2, x0 = W * (-0.2 + 0.4 * p), g = ctx.createLinearGradient(x0, 0, x0 + W * 0.55, H * 0.35);
    [['rgba(255,60,60,0)', 0], ['rgba(255,80,80,.5)', 0.2], ['rgba(255,210,60,.5)', 0.35], ['rgba(80,255,140,.45)', 0.5], ['rgba(60,160,255,.5)', 0.65], ['rgba(170,90,255,.45)', 0.8], ['rgba(170,90,255,0)', 1]].forEach(([c, s]) => g.addColorStop(s, c));
    ctx.globalAlpha = 0.55 * amt; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else if (fx === 'glow') {
    const sw = Math.max(8, Math.round(W / 14)), sh = Math.max(8, Math.round(H / 14)), sm = fxSmall(sw, sh), sx = sm.getContext('2d'); sx.imageSmoothingQuality = 'high'; sx.drawImage(o.src || ctx.canvas, 0, 0, sw, sh);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.42 * amt; ctx.drawImage(sm, 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.06 * amt; ctx.fillStyle = '#ffe3f0'; ctx.fillRect(0, 0, W, H);
  } else if (fx === 'grain') noise(0.13 * amt * (still ? 1.25 : 1), 'overlay');
  else if (fx === 'dust') {
    noise(0.07 * amt, 'overlay');
    const n = Math.round(26 * amt * (still ? 1.4 : 1));
    for (let i = 0; i < n; i++) { const x = rnd() * W, y = rnd() * H, r = u * (0.0008 + rnd() * 0.0028), w = rnd() > 0.5; ctx.globalAlpha = (0.25 + rnd() * 0.45) * amt; ctx.fillStyle = w ? '#fff' : '#1a120a'; ctx.beginPath(); if (rnd() > 0.7) { ctx.ellipse(x, y, r * 4, r * 0.7, rnd() * Math.PI, 0, Math.PI * 2); } else ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    const lines = 1 + Math.floor(rnd() * 3); ctx.lineWidth = Math.max(1, u * 0.0012);
    for (let i = 0; i < lines; i++) { const x = rnd() * W; ctx.globalAlpha = (0.15 + rnd() * 0.25) * amt; ctx.strokeStyle = rnd() > 0.5 ? '#fff' : '#2a1c10'; ctx.beginPath(); ctx.moveTo(x, rnd() * H * 0.3); ctx.lineTo(x + (rnd() - 0.5) * u * 0.02, H * (0.6 + rnd() * 0.4)); ctx.stroke(); }
    ctx.globalAlpha = 0.08 * amt; ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#f2d9b0'; ctx.fillRect(0, 0, W, H);
  } else if (fx === 'vignette') { const g = ctx.createRadialGradient(W / 2, H / 2, u * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${(0.7 * amt).toFixed(3)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}
