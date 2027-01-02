/* ---------- Video editor and Reel Studio: your own colour looks, more effects, fonts and text animations (Jan 2027) ----------
   All on the device, and all worked out from the video's own clock, so the preview and the exported file match.
   - colour looks: seg.look = 'lut:<id>'. The look itself (a .cube file made small by parseCube, pro.js) is in this device's list,
     shared with the photo editor, and a copy goes with every unfinished edit that uses it (V.luts)
   - effects: FXM (drawn by drawFx), seg.fxAmt = strength
   - text: VTXT = animations letter by letter or word by word, L.out = how the text leaves ---------- */

/* ----- your own colour looks ----- */
V.luts = {};
const vLut = k => typeof k === 'string' && k.startsWith('lut:') ? V.luts[k.slice(4)] || LOOK_LIB?.[k.slice(4)] || null : null;
const vLutOf = seg => { const l = vLut(seg?.look), a = vLookAmt(seg); return l && a > 0 ? { l, a } : null; };
const vLutsUsed = () => Object.fromEntries((V.plan?.segs || []).filter(s => vLut(s.look)).map(s => [s.look.slice(4), vLut(s.look)]));
function vLutsKeep(o) { Object.assign(V.luts, o || {}); }
/* the look worked out without the graphics chip: slower, and only used where that isn't there */
let vLutC = null;
function lutCPU(src, { l, a }) { const k = Math.min(1, 1280 / Math.max(srcW(src), srcH(src))), w = Math.max(2, Math.round(srcW(src) * k)), h = Math.max(2, Math.round(srcH(src) * k)); if (!vLutC || vLutC.width !== w || vLutC.height !== h) vLutC = canvasOf(w, h); const x = vLutC.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, w, h); x.drawImage(src, 0, 0, w, h); lookPass(vLutC, l, a); return vLutC; }
/* the Filter panel's choices: the reel's own look, your looks, then the built-in ones */
function vLookList() {
  if (!LOOK_LIB) lookLib().then(() => { if (V.tool === 'look' && V.plan) vPaintTL(); });
  const { auto, ...rest } = VFILT, mine = { ...vLutsUsed(), ...LOOK_LIB };
  return { auto, ...Object.fromEntries(Object.entries(mine).filter(([, l]) => l.t === 'cube').map(([k, l]) => ['lut:' + k, [l.n]])), ...rest };
}
const vLutBar = s => `<div class="vlutb"><button class="btn sm" data-act="vLutFile">${ico('plus', 16)} Add my own look</button>${vLut(s.look) && LOOK_LIB?.[s.look.slice(4)] ? '<button class="btn sm ghost" data-act="vLutDel">Remove this look from my list</button>' : ''}</div><p class="small muted" style="margin:0">Opens .cube files: the looks (LUTs) creators share and editing apps save.</p>`;
A.vLutFile = () => {
  const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.hidden = true; document.body.append(i); i.oncancel = () => i.remove(); // no file filter: iPhones grey out .cube files otherwise
  i.onchange = async () => {
    const fs = [...i.files]; i.remove(); let id = null, bad = 0, n = 0;
    for (const f of fs) try { if (f.size > 12e6) throw new Error('big'); id = await lookAdd(parseCube(await f.text(), f.name.replace(/\.[^.]+$/, ''))); n++; } catch (e) { console.warn('look', f.name, e.message); bad++; }
    if (id && V.plan && vCur()) { V.luts[id] = LOOK_LIB[id]; vEdit(P => { const s = P.segs[V.sel]; s.look = 'lut:' + id; delete s.lookAmt; }); }
    if (bad) toast(n ? 'Some of those files aren’t .cube looks and were left out.' : 'That isn’t a .cube look file. If it came as a .zip, open the .zip first and pick the .cube inside.', 6000); else if (n) toast('Look added to your list');
  };
  i.click();
};
A.vLutDel = async () => { const k = vCur()?.look?.slice(4); if (!k) return; V.luts[k] = V.luts[k] || LOOK_LIB[k]; delete LOOK_LIB[k]; await DB.del('blobs', 'look:' + k).catch(() => { }); vPaintTL(); toast('Look removed from your list. Clips already using it keep it.'); };

/* ----- effects ----- */
/* random numbers for thing number n: neighbours must not look alike, or the snow falls in rows */
function fxMix(n) { let h = Math.imul(n ^ n >>> 15, 2246822519); h = Math.imul(h ^ h >>> 13, 3266489917); return fxRand((h ^ h >>> 16) >>> 0); }
const vFxAmt = s => clamp(s?.fxAmt ?? 1, 0, 1), VFX_FIXED = ['none', 'bw', 'date', 'mirror', 'tri', 'bars', 'rec'];
const vFxSld = s => s.fx && !VFX_FIXED.includes(s.fx) ? vSld('Strength', 'vcFx', 'vFxN', 'fxAmt', 0.1, 1, 0.05, vFxAmt(s), Math.round(vFxAmt(s) * 100) + '%') : '';
A.vFxN = (d, el) => { const s = vCur(); if (!s) return; vLive(el); s.fxAmt = +el.value; const l = $('#vcFx'); if (l) l.textContent = Math.round(s.fxAmt * 100) + '%'; V.poster?.frame(V.tlT || 0, false); };
// n things falling (or rising) for ever: each has its own fixed column, speed, size and turn
function fxFall(n, t, o, draw) { for (let i = 0; i < n; i++) { const r = fxMix(i * 7919 + (o.seed || 11)); r(); const x = r(), y = r(), v = r(), s = r(), c = r(), ph = (y + t * o.v * (0.6 + 0.8 * v)) % 1; draw(x + Math.sin(t * (0.6 + v) + i) * (o.sway || 0), o.up ? 1.1 - ph * 1.2 : ph * 1.2 - 0.1, s, c, v, i); } }
const fxMulti = (c, x, y, r, stops) => { const g = c.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([p, s]) => g.addColorStop(p, s)); c.fillStyle = g; };
const fxTiny = (src, sw, sh) => { const c = fxSmall(Math.max(2, Math.round(sw)), Math.max(2, Math.round(sh))), x = c.getContext('2d'); x.globalCompositeOperation = 'copy'; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over'; return c; };
let fxDotC = null;
Object.assign(FXM, {
  burn(c, W, H, { t, amt }) { // the orange flare at the end of a film roll, every three seconds
    c.globalCompositeOperation = 'screen'; const n = Math.floor(t / 3), p = t / 3 % 1, r = fxMix(n * 131 + 5); r(); const side = r() > 0.5, a = (0.35 + 0.65 * Math.sin(p * Math.PI) ** 2) * amt;
    for (let i = 0; i < 3; i++) { const y = H * (r() * 0.9 + 0.05 + 0.1 * Math.sin(t * 1.3 + i)), x = side ? W * (1.02 - 0.16 * p * i) : W * (-0.02 + 0.16 * p * i), R = Math.max(W, H) * (0.3 + 0.3 * r()) * (0.7 + 0.5 * p); fxMulti(c, x, y, R, [[0, `rgba(255,236,170,${(0.95 * a).toFixed(3)})`], [0.25, `rgba(255,150,40,${(0.75 * a).toFixed(3)})`], [0.6, `rgba(220,40,20,${(0.35 * a).toFixed(3)})`], [1, 'rgba(0,0,0,0)']]); c.fillRect(0, 0, W, H); }
  },
  bokeh(c, W, H, { t, amt, u }) {
    c.globalCompositeOperation = 'screen'; fxFall(16, t, { v: 0.03, sway: 0.03, up: 1, seed: 29 }, (x, y, s, k, v, i) => { const R = u * (0.04 + 0.09 * s), a = (0.16 + 0.22 * (0.5 + 0.5 * Math.sin(t * (0.8 + v) + i * 2))) * amt, h = k < 0.6 ? 36 : k < 0.8 ? 330 : 190, q = `hsla(${h},95%,68%,`; fxMulti(c, x * W, y * H, R, [[0, q + (a * 0.7).toFixed(3) + ')'], [0.82, q + a.toFixed(3) + ')'], [0.9, q + (a * 1.3).toFixed(3) + ')'], [1, q + '0)']]); c.fillRect(x * W - R, y * H - R, R * 2, R * 2); });
  },
  sparkle(c, W, H, { t, amt, u }) {
    c.globalCompositeOperation = 'screen'; for (let i = 0; i < 22; i++) { const q = t * 0.9 + i * 0.37, n = Math.floor(q), p = q - n, r = fxMix(i * 977 + n * 31 + 3); r(); const x = r() * W, y = r() * H, s = u * (0.02 + 0.05 * r()) * Math.sin(p * Math.PI), a = Math.sin(p * Math.PI) * amt;
      c.save(); c.translate(x, y); c.rotate(p * 0.5); c.globalAlpha = a * 0.5; fxMulti(c, 0, 0, s * 0.9 + 0.1, [[0, '#fff3c4'], [1, 'rgba(255,200,90,0)']]); c.fillRect(-s, -s, s * 2, s * 2); c.globalAlpha = a; c.fillStyle = '#fffdf2'; c.beginPath(); for (let k = 0; k < 8; k++) { const R = k % 2 ? s * 0.13 : s, b = k * Math.PI / 4; c.lineTo(Math.cos(b) * R, Math.sin(b) * R); } c.fill(); c.restore(); }
  },
  snow(c, W, H, { t, amt, u }) { c.fillStyle = '#fff'; fxFall(Math.round(170 * amt), t, { v: 0.13, sway: 0.025, seed: 3 }, (x, y, s, k) => { c.globalAlpha = 0.45 + 0.5 * k; c.beginPath(); c.arc(x * W, y * H, u * (0.003 + 0.011 * s * s), 0, 7); c.fill(); }); },
  rain(c, W, H, { t, amt, u }) { c.fillStyle = 'rgba(20,32,52,1)'; c.globalAlpha = 0.2 * amt; c.fillRect(0, 0, W, H); c.strokeStyle = '#dbe9ff'; c.lineCap = 'round'; fxFall(Math.round(110 * amt), t, { v: 1.5, seed: 17 }, (x, y, s) => { const l = H * (0.025 + 0.05 * s); c.globalAlpha = 0.2 + 0.35 * s; c.lineWidth = u * (0.001 + 0.0022 * s); c.beginPath(); c.moveTo(x * W * 1.1, y * H); c.lineTo(x * W * 1.1 - l * 0.14, y * H + l); c.stroke(); }); },
  confetti(c, W, H, { t, amt, u }) { const col = ['#ff4f7b', '#ffd23e', '#2fe0c2', '#7ab8ff', '#b07cff', '#ff9a3c']; fxFall(Math.round(70 * amt), t, { v: 0.28, sway: 0.03, seed: 41 }, (x, y, s, k, v, i) => { const w = u * (0.01 + 0.012 * s); c.save(); c.translate(x * W, y * H); c.rotate(t * (1 + 3 * v) + i); c.scale(1, Math.cos(t * (3 + 4 * v) + i)); c.fillStyle = col[i % 6]; if (k > 0.75) { c.beginPath(); c.arc(0, 0, w * 0.6, 0, 7); c.fill(); } else c.fillRect(-w, -w * 0.5, w * 2, w); c.restore(); }); },
  petals(c, W, H, { t, amt, u }) { const col = ['#ff9d1e', '#ffb938', '#f2455f', '#ff7f9c', '#ffd76a']; fxFall(Math.round(46 * amt), t, { v: 0.16, sway: 0.06, seed: 53 }, (x, y, s, k, v, i) => { const w = u * (0.014 + 0.016 * s); c.save(); c.translate(x * W, y * H); c.rotate(t * (0.5 + 1.5 * v) + i); c.scale(1, 0.45 + 0.5 * Math.abs(Math.cos(t * (1 + v) + i))); c.fillStyle = col[i % 5]; c.globalAlpha = 0.92; c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(-w * 0.2, -w * 0.95, w, 0); c.quadraticCurveTo(-w * 0.2, w * 0.95, -w, 0); c.fill(); c.restore(); }); },
  hearts(c, W, H, { t, amt, u }) { const col = ['#ff3d6e', '#ff7fa0', '#ff5a5a', '#ffc0d0']; fxFall(Math.round(26 * amt), t, { v: 0.16, sway: 0.035, up: 1, seed: 67 }, (x, y, s, k, v, i) => { const w = u * (0.018 + 0.03 * s); c.save(); c.translate(x * W, y * H); c.rotate(Math.sin(t * 1.5 + i) * 0.25); c.globalAlpha = clamp((y - 0.02) * 4, 0, 1) * 0.92; c.fillStyle = col[i % 4]; c.beginPath(); c.moveTo(0, w * 0.9); c.bezierCurveTo(-w * 1.7, -w * 0.25, -w * 0.75, -w * 1.25, 0, -w * 0.4); c.bezierCurveTo(w * 0.75, -w * 1.25, w * 1.7, -w * 0.25, 0, w * 0.9); c.fill(); c.restore(); }); },
  film8(c, W, H, { t, amt, src, rnd, u, still }) { // home film: a picture that never sits still, faded and flickering
    const k = Math.floor(t * 12), jx = still ? 0 : Math.sin(k * 3.7) * W * 0.003 * amt, jy = still ? 0 : Math.sin(k * 7.3) * H * 0.0035 * amt, tmp = fxCopy(src, W, H); c.drawImage(tmp, jx - W * 0.006, jy - H * 0.006, W * 1.012, H * 1.012);
    c.globalCompositeOperation = 'color'; c.globalAlpha = 0.55 * amt; c.fillStyle = '#a87b4a'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; c.globalAlpha = (0.05 + 0.09 * rnd()) * amt; c.fillStyle = rnd() > 0.5 ? '#000' : '#ffe9c0'; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
    drawFx(c, W, H, 'dust', { t, still, amt: 0.8 * amt, src }); drawFx(c, W, H, 'vignette', { amt: 0.85 * amt }); c.fillStyle = '#0a0705'; const b = u * 0.035; c.beginPath(); c.rect(0, 0, W, H); rrect2(c, b, b, W - b * 2, H - b * 2, u * 0.05); c.fill('evenodd');
  },
  rec(c, W, H, { t, u }) {
    const m = u * 0.06, l = u * 0.09, w = u * 0.006; c.strokeStyle = c.fillStyle = '#fff'; c.lineWidth = w; c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = u * 0.008; c.beginPath();
    for (const [x, y, a, b] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) { c.moveTo(x + a * l, y); c.lineTo(x, y); c.lineTo(x, y + b * l); } c.stroke();
    const fs = u * 0.042, p = n => String(Math.floor(n)).padStart(2, '0'); c.font = `700 ${fs}px ui-monospace,Menlo,Consolas,monospace`; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText('REC', m * 1.5 + fs * 1.1, m * 1.5 + fs * 0.6); if (t % 1 < 0.6) { c.fillStyle = '#ff2f3d'; c.beginPath(); c.arc(m * 1.5 + fs * 0.45, m * 1.5 + fs * 0.55, fs * 0.36, 0, 7); c.fill(); }
    c.fillStyle = '#fff'; c.textAlign = 'right'; c.fillText(`${p(t / 60)}:${p(t % 60)}:${p(t % 1 * 30 + 1e-6)}`, W - m * 1.5, m * 1.5 + fs * 0.6); const bw = fs * 1.5, bx = W - m * 1.5 - bw, by = H - m * 1.5 - fs * 0.8; c.lineWidth = w * 0.7; c.strokeRect(bx, by, bw, fs * 0.7); c.fillRect(bx + bw, by + fs * 0.2, fs * 0.12, fs * 0.3); for (let i = 0; i < 3; i++) c.fillRect(bx + fs * (0.12 + i * 0.44), by + fs * 0.12, fs * 0.36, fs * 0.46);
  },
  bars(c, W, H, { lt, still }) { const k = still ? 1 : 1 - (1 - clamp(lt / 0.6, 0, 1)) ** 3, h = (H > W ? H * 0.12 : Math.max(0, (H - W / 2.39) / 2)) * k; c.fillStyle = '#000'; c.fillRect(0, 0, W, h); c.fillRect(0, H - h, W, h); },
  mirror(c, W, H, { src }) { const tmp = fxCopy(src, W, H); c.translate(W, 0); c.scale(-1, 1); c.drawImage(tmp, 0, 0, W / 2, H, 0, 0, W / 2, H); },
  tri(c, W, H, { src, u }) { const tmp = fxCopy(src, W, H), g = u * 0.008; c.fillStyle = '#fff'; if (H >= W) { const h = (H - g * 2) / 3; c.fillRect(0, 0, W, H); for (let i = 0; i < 3; i++) c.drawImage(tmp, 0, (H - h) * 0.45, W, h, 0, i * (h + g), W, h); } else { const w = (W - g * 2) / 3; c.fillRect(0, 0, W, H); for (let i = 0; i < 3; i++) c.drawImage(tmp, (W - w) / 2, 0, w, H, i * (w + g), 0, w, H); } },
  pixel(c, W, H, { src, amt, u }) { const s = u * (0.006 + 0.022 * amt), m = fxTiny(src, W / s, H / s); c.imageSmoothingEnabled = false; c.drawImage(m, 0, 0, W, H); },
  tilt(c, W, H, { src, amt, u }) { // sharp in the middle, soft above and below: a tiny copy drawn large is a blur every phone can do
    const m = fxTiny(src, W / (u * 0.012), H / (u * 0.012)), x = m.getContext('2d'), g = x.createLinearGradient(0, 0, 0, m.height); [[0, 1], [0.24, 1], [0.4, 0], [0.62, 0], [0.8, 1], [1, 1]].forEach(([p, a]) => g.addColorStop(p, `rgba(0,0,0,${a})`)); x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, m.width, m.height);
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.globalAlpha = amt; c.drawImage(m, 0, 0, W, H);
  },
  dots(c, W, H, { amt, u }) { // printed comic dots
    const s = Math.max(4, Math.round(u / 62)); if (!fxDotC || fxDotC.width !== s) { fxDotC = canvasOf(s, s); const x = fxDotC.getContext('2d'); fxMulti(x, s / 2, s / 2, s * 0.72, [[0, '#fff'], [0.55, '#8c8c8c'], [1, '#000']]); x.fillRect(0, 0, s, s); }
    c.globalCompositeOperation = 'hard-light'; c.globalAlpha = 0.5 * amt; c.fillStyle = c.createPattern(fxDotC, 'repeat'); c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'saturation'; c.globalAlpha = 0.16 * amt; c.fillStyle = '#f00'; c.fillRect(0, 0, W, H);
  },
  duo(c, W, H, { amt }) { c.globalAlpha = amt; for (const [op, s] of [['saturation', '#808080'], ['multiply', '#ffb07a'], ['lighten', '#3b1a78']]) { c.globalCompositeOperation = op; c.fillStyle = s; c.fillRect(0, 0, W, H); } },
  ghost(c, W, H, { t, amt, src }) { const tmp = fxCopy(src, W, H); for (let i = 1; i < 4; i++) { const k = 1 + i * 0.05 * (1 + 0.6 * Math.sin(t * 2.4)); c.globalAlpha = 0.34 / i * amt; c.drawImage(tmp, W / 2 * (1 - k), H / 2 * (1 - k), W * k, H * k); } },
  water(c, W, H, { t, amt, src, u }) { const tmp = fxCopy(src, W, H), n = 90, h = H / n, a = u * 0.012 * amt, k = 1 + a * 2 / W; for (let i = 0; i < n; i++) { const y = Math.floor(i * h), hh = Math.ceil(h) + 1; c.drawImage(tmp, 0, y, W, hh, Math.sin(i * 0.28 + t * 3.2) * a - a, y, W * k, hh); } },
  paparazzi(c, W, H, { t, amt, u }) { c.globalCompositeOperation = 'screen'; for (let i = 0; i < 4; i++) { const q = t * 1.15 + i * 0.27, n = Math.floor(q), p = q - n; if (p > 0.3) continue; const r = fxMix(n * 61 + i * 997 + 9); r(); const x = r() * W, y = H * (0.08 + r() * 0.6), a = (1 - p / 0.3) ** 2 * amt, R = u * (0.3 + 0.35 * r()); fxMulti(c, x, y, R, [[0, `rgba(255,255,255,${a.toFixed(3)})`], [0.12, `rgba(235,243,255,${(a * 0.8).toFixed(3)})`], [0.4, `rgba(190,215,255,${(a * 0.25).toFixed(3)})`], [1, 'rgba(0,0,0,0)']]); c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.globalAlpha = a * 0.2; c.fillRect(0, 0, W, H); c.globalAlpha = 1; } },
  lines(c, W, H, { amt, rnd, u }) { c.fillStyle = '#fff'; const R = Math.hypot(W, H) / 2; c.translate(W / 2, H * 0.48); for (let i = 0; i < 64; i++) { const a = (i + rnd()) / 64 * Math.PI * 2, r0 = Math.min(R * 0.9, u * (0.42 + 0.3 * rnd())), w = 0.004 + 0.014 * rnd(); c.globalAlpha = (0.45 + 0.5 * rnd()) * amt; c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a - w) * R * 1.1, Math.sin(a - w) * R * 1.1); c.lineTo(Math.cos(a + w) * R * 1.1, Math.sin(a + w) * R * 1.1); c.fill(); } },
});
// a rounded box added to the current path (rrect starts a new one)
function rrect2(c, x, y, w, h, r) { c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
Object.assign(VFX, { burn: 'Film burn', film8: 'Old home film', bokeh: 'Soft lights', sparkle: 'Sparkles', confetti: 'Confetti', petals: 'Flower petals', hearts: 'Hearts', snow: 'Snow', rain: 'Rain', paparazzi: 'Camera flashes', lines: 'Speed lines', rec: 'REC screen', bars: 'Cinema bars', tilt: 'Soft edges', mirror: 'Mirror', tri: 'Three panels', ghost: 'Ghost zoom', water: 'Under water', pixel: 'Pixels', dots: 'Comic dots', duo: 'Two colours' });

/* ----- fonts: open-licence files in /fonts, fetched only when this list opens or a text uses one, then kept offline ----- */
const VTF_W = { baloo: 800, kalam: 700, dance: 700, royal: 800 }, VTF_K = { pixel: 0.62, bebas: 1.25, disco: 0.9, royal: 0.92, dance: 1.2, kalam: 1.08, baloo: 1.08, slim: 1 };
for (const [k, n, f, alt] of [['bebas', 'Bebas', 'TE Bebas', 'sans-serif'], ['baloo', 'Baloo', 'TE Baloo', 'sans-serif'], ['kalam', 'Kalam', 'TE Kalam', 'cursive'], ['yatra', 'Yatra', 'TE Yatra', 'serif'], ['marker', 'Marker', 'TE Marker', 'cursive'], ['pacifico', 'Pacifico', 'TE Pacifico', 'cursive'], ['lobster', 'Lobster', 'TE Lobster', 'cursive'], ['dance', 'Dancing', 'TE Dance', 'cursive'], ['shrikhand', 'Shrikhand', 'TE Shrikhand', 'serif'], ['retro', 'Righteous', 'TE Retro', 'sans-serif'], ['comic', 'Bangers', 'TE Comic', 'sans-serif'], ['typed', 'Typed', 'TE Typed', 'monospace'], ['royal', 'Cinzel', 'TE Royal', 'serif'], ['disco', 'Disco', 'TE Disco', 'sans-serif'], ['pixel', 'Pixel', 'TE Pixel', 'monospace']]) { VTF[k] = [n, `"${f}","Indic",${alt}`]; TTL_FONTS[k] = [`${VTF_W[k] || 400} 40px "${f}"`]; }
const vFontRow = L => `<div class="chips fchips">${Object.entries(VTF).map(([k, [n, f]]) => `<button data-act="vLSet" data-k="font" data-v="${k}" aria-pressed="${(L.font || 'sans') === k}" ${VTF_W[k] || TTL_FONTS[k] && k !== 'film' && k !== 'script' && k !== 'poster' && k !== 'cam' ? 'data-noi18n ' : ''}style="font-family:${esc(f)};font-weight:${VTF_W[k] || (TTL_FONTS[k] ? 400 : 700)}">${n}</button>`).join('')}</div><p class="small muted" style="margin:0">Baloo also writes Hindi, Bengali, Tamil, Telugu, Kannada and more. Kalam and Yatra also write Hindi and Marathi.</p>`;
/* a font picked just now may still be on its way: the picture is drawn again once it is here */
function vFontReady(L) { Promise.all([ttlFonts([L]), fontsFor(L.text)]).then(() => { if (V.plan && !V.player && V.layers.some(q => q.id === L.id)) V.poster?.frame(V.tlT || 0, false); }); }

/* ----- text animations ----- */
/* letters as a reader sees them: vowel signs, joined consonants and emoji stay in one piece */
const VIRAMA = /[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0C4D\u0CCD\u0D4D]$/;
function vClusters(s) { const o = []; for (const ch of s) { const p = o[o.length - 1]; if (p && (/^[\p{M}\u200C\u200D\u{1F3FB}-\u{1F3FF}]$/u.test(ch) || /\u200D$/.test(p) || VIRAMA.test(p) && /\p{L}/u.test(ch) || /^[\u{1F1E6}-\u{1F1FF}]$/u.test(p) && /^[\u{1F1E6}-\u{1F1FF}]$/u.test(ch))) o[o.length - 1] += ch; else o.push(ch); } return o; }
const teOut = p => 1 - (1 - p) ** 3, teBack = p => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2, teBounce = p => { const n = 7.5625, d = 2.75; return p < 1 / d ? n * p * p : p < 2 / d ? n * (p -= 1.5 / d) * p + 0.75 : p < 2.5 / d ? n * (p -= 2.25 / d) * p + 0.9375 : n * (p -= 2.625 / d) * p + 0.984375; };
/* u: what moves on its own (c letter, w word, l line), d: seconds each takes, max: seconds until the last one starts, loop: never settles.
   f(p, o) gives its offset (x, y), turn (r), stretch (sx, sy), alpha (a), colour (c) and copies behind it (g); o: number i of n, px from the middle, font size fs, seconds lt */
const VTXT = {
  words: { u: 'w', d: 0.25, max: 2.2, per: 0.22, f: p => ({ a: p * 3, sx: 0.6 + 0.4 * teBack(p), sy: 0.6 + 0.4 * teBack(p) }) },
  rise: { u: 'c', d: 0.45, max: 0.9, f: (p, o) => ({ a: p * 2, y: (1 - teOut(p)) * o.fs * 0.9 }) },
  drop: { u: 'c', d: 0.7, max: 0.9, f: (p, o) => ({ a: p * 6, y: (teBounce(p) - 1) * o.fs * 2.2 }) },
  flip: { u: 'c', d: 0.4, max: 0.9, f: p => ({ a: p * 4, sy: teBack(p) }) },
  spin: { u: 'c', d: 0.5, max: 0.9, f: p => ({ a: p * 2, r: (1 - teOut(p)) * -3.1, sx: teOut(p), sy: teOut(p) }) },
  gather: { u: 'c', d: 0.8, max: 0.3, f: (p, o) => { const e = 1 - teOut(p); return { a: p * 2, x: (o.rnd() - 0.5) * o.fs * 9 * e, y: (o.rnd() - 0.5) * o.fs * 9 * e, r: (o.rnd() - 0.5) * 5 * e }; } },
  side: { u: 'l', d: 0.5, max: 0.35, f: (p, o) => ({ a: p * 2, x: (o.i % 2 ? 1 : -1) * (1 - teBack(p)) * o.fs * 5 }) },
  spread: { u: 'c', d: 0.9, max: 0, f: (p, o) => ({ a: p * 1.5, x: o.px * (1 - teOut(p)) * 0.9 }) },
  jelly: { u: 'c', d: 0.9, max: 0.6, f: p => { const k = p < 1 ? Math.exp(-5 * p) * Math.cos(p * 16) : 0; return { a: p * 8, sx: 1 + k * 0.7, sy: 1 - k * 0.7 }; } },
  soft: { u: 'l', d: 0.6, max: 0.2, f: (p, o) => { const r = (1 - p) * o.fs * 0.32; return p < 1 ? { a: p * p, g: Array.from({ length: 14 }, (_, i) => { const q = r * (i % 2 ? 0.5 : 1); return { x: Math.cos(i * 0.449) * q, y: Math.sin(i * 0.449) * q, a: 0.13 * Math.min(1, p * 2.5) }; }) } : {}; } },
  mark: { u: 'l', d: 0.45, max: 0.7, loop: 1, bar: 1, f: () => ({}) },
  glitch: { u: 'l', d: 0.6, max: 0, loop: 1, f: (p, o) => { const k = Math.floor(o.lt * 18), on = p < 1 || o.lt % 1.7 < 0.16, q = n => Math.sin(k * 12.9 + n * 78.2 + o.i); return on ? { x: q(1) * o.fs * 0.1, g: [{ x: q(2) * o.fs * 0.16, y: q(3) * o.fs * 0.05, a: 0.85, c: '#00f0ff' }, { x: q(4) * o.fs * 0.16, y: q(5) * o.fs * 0.05, a: 0.85, c: '#ff2a6d' }] } : {}; } },
  hop: { u: 'c', d: 0.01, max: 0, loop: 1, f: (p, o) => { const q = (o.lt * 1.1 - o.i * 0.07) % 1.4; return { y: q > 0 && q < 0.36 ? -Math.sin(q / 0.36 * Math.PI) * o.fs * 0.42 : 0 }; } },
  jitter: { u: 'c', d: 0.01, max: 0, loop: 1, f: (p, o) => { const k = Math.floor(o.lt * 9), q = n => Math.sin(k * 41.3 + o.i * 17.7 + n * 9.1); return { x: q(1) * o.fs * 0.035, y: q(2) * o.fs * 0.05, r: q(3) * 0.09 }; } },
  rainbow: { u: 'c', d: 0.01, max: 0, loop: 1, f: (p, o) => ({ c: `hsl(${Math.round((o.i * 24 - o.lt * 150) % 360 + 360) % 360},95%,66%)` }) },
};
Object.assign(VTA, { words: 'Word by word', rise: 'Rise', drop: 'Drop', flip: 'Flip', spin: 'Spin in', gather: 'Gather', side: 'From the side', spread: 'Spread', jelly: 'Jelly', soft: 'Soft focus', mark: 'Highlighter', glitch: 'Glitch', hop: 'Hop', jitter: 'Jitter', rainbow: 'Rainbow' });
const VTOUT = { fade: 'Fade', cut: 'Cut', down: 'Drop away', up: 'Fly up', shrink: 'Shrink', fall: 'Letters fall', back: 'Backspace' };
const vOutP = (L, t, d) => clamp((L.t1 - t) / Math.min(d, (L.t1 - L.t0) * 0.4), 0, 1); // 1 until it starts to leave, 0 when gone
const vTxtOutA = (L, t, outp) => L.kind === 'text' && (L.out === 'cut' || L.out === 'back') ? 1 : Math.min(1, outp);
function vTxtOut(L, t, txt, H) {
  const o = { txt, sc: 1, dy: 0 }; if (!L.out || L.out === 'fade' || L.out === 'cut') return o;
  if (L.out === 'back') { const q = vOutP(L, t, 0.7); if (q < 1) { const ch = vClusters(txt); o.txt = ch.slice(0, Math.ceil(ch.length * q)).join(''); } return o; }
  const e = (1 - vOutP(L, t, 0.4)) ** 2; if (L.out === 'down') o.dy = e * H * 0.2; else if (L.out === 'up') o.dy = -e * H * 0.2; else if (L.out === 'shrink') o.sc = 1 - 0.95 * e; return o;
}
/* what moves in these lines at this moment; null when the text just stands there and can be drawn in one go */
function vTxtPlan(L, lines, lt, t) {
  if (L.kind !== 'text' || L.anim === 'wave') return null; let f = VTXT[L.anim]; const out = L.out === 'fall' ? 1 - vOutP(L, t, 0.7) : 0, len = L.t1 - L.t0;
  const cut = u => lines.map(l => u === 'c' ? vClusters(l) : u === 'w' ? l.match(/\S+\s*|\s+/g) || [l] : [l]); // pieces keep their spaces, so places stay exact
  const split = u => { try { return cut(u); } catch (e) { return lines.map(l => [l]); } };
  if (f) { const n = split(f.u).flat().length, span = Math.min(f.per ? Math.min(f.max, f.per * (n - 1)) : f.max, len * 0.5); f = { ...f, span, n }; if (!f.loop && lt > span + f.d) f = null; }
  if (!f && !out) return null; const u = out ? 'c' : f.u, parts = split(u); let k = 0; return { f, out, parts, off: parts.map(p => (k += p.length) - p.length), n: k, lt, seed: fxSeed(L.id), col: L.color, style: L.style };
}
function vTxtDraw(ctx, T, k, l, y, fs, draw, col) {
  const w = ctx.measureText(l).width, { f, n, lt } = T; let pre = '';
  if (f?.bar) { const p = teOut(clamp((lt - (T.parts.length > 1 ? k / (T.parts.length - 1) * f.span : 0)) / f.d, 0, 1)); ctx.save(); ctx.fillStyle = T.col === '#ffe14d' ? '#ff4f7b' : '#ffe14d'; ctx.globalAlpha *= 0.92; ctx.beginPath(); ctx.moveTo(-w / 2 - fs * 0.2, y - fs * 0.42); ctx.lineTo(-w / 2 - fs * 0.2 + (w + fs * 0.44) * p, y - fs * 0.5); ctx.lineTo(-w / 2 - fs * 0.24 + (w + fs * 0.4) * p, y + fs * 0.5); ctx.lineTo(-w / 2 - fs * 0.16, y + fs * 0.54); ctx.fill(); ctx.restore(); if (!T.col || T.col === '#ffffff') col('#111111'); }
  T.parts[k].forEach((s, j) => {
    const i = T.off[k] + j, x0 = -w / 2 + ctx.measureText(pre).width; pre += s; const x1 = -w / 2 + ctx.measureText(pre).width; if (!s.trim()) return; const px = (x0 + x1) / 2, rnd = fxMix(T.seed + i * 7919); rnd();
    const o = f ? f.f(clamp((lt - (n > 1 ? i / (n - 1) * f.span : 0)) / f.d, 0, 1), { i, n, lt, fs, px, rnd }) : {}, r2 = fxMix(T.seed + i * 104729); r2(); const q = T.out ? clamp(T.out * 1.5 - r2() * 0.5, 0, 1) ** 2 : 0, a = clamp(o.a ?? 1, 0, 1) * (1 - q); if (a <= 0.01 && !o.g) return;
    const at = (x, yy, al, c) => { ctx.save(); ctx.globalAlpha *= clamp(al, 0, 1); ctx.translate(px + x, y + yy); ctx.rotate((o.r || 0) + q * (r2() - 0.5) * 4); ctx.scale(o.sx ?? 1, o.sy ?? 1); ctx.translate(-px, -y); if (c) col(c); draw(px, y, s); if (c) col(null); ctx.restore(); };
    for (const g of o.g || []) at((o.x || 0) + g.x, (o.y || 0) + g.y, g.a, g.c); if (a > 0.01) at(o.x || 0, (o.y || 0) + q * fs * 7, a, o.c);
  });
  col(null);
}
/* every animation plays in its button, in the text's own font and colour, drawn by the same code as the video */
const vTxtTiles = L => { const row = (k, list, cur) => `<div class="vart" role="group">${Object.entries(list).map(([v, l]) => `<button data-act="vLSet" data-k="${k}" data-v="${v}" aria-pressed="${cur === v}"><canvas class="wide" width="168" height="112" data-txt="${k}:${v}" aria-hidden="true"></canvas><em>${l}</em></button>`).join('')}</div>`; return `${row('anim', VTA, L.anim || 'none')}<span class="small muted">How it leaves</span>${row('out', VTOUT, L.out || 'fade')}`; };
let vTxtRaf = 0, vTxtLast = 0;
function vTxtThumbs(now = 0) {
  cancelAnimationFrame(vTxtRaf); const cs = [...document.querySelectorAll('#vtl canvas[data-txt]')], M = vLayer(V.lsel); if (!cs.length || !M) return; const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  if ((!now || now - vTxtLast > 60) && !(now && V.player)) { // rests while the video plays; only the ones on screen are drawn
    vTxtLast = now || performance.now(); const box = cs[0].closest('.vsbd,.tlopt').getBoundingClientRect();
    for (const cv of cs) {
      const r = cv.getBoundingClientRect(); if (now && (r.bottom < box.top || r.top > box.bottom || r.right < 0 || r.left > innerWidth)) continue;
      const [k, v] = cv.dataset.txt.split(':'), x = cv.getContext('2d'), W = cv.width, H = cv.height, T = 2.6, t = still || !now ? 1.4 : vTxtLast / 1000 % (T + 0.25);
      x.clearRect(0, 0, W, H); if (t >= T) continue; const two = v === 'words' || v === 'side', L = { id: 'tile', kind: 'text', text: two ? 'So good' : 'Hello', style: 'plain', font: M.font, color: M.color === '#111111' ? '#ffffff' : M.color, size: two && v === 'side' ? 3 : 3.3, x: 0.5, y: 0.5, t0: 0, t1: T, anim: k === 'anim' ? v : 'none', out: k === 'out' ? v : 'fade' };
      VlogPlayer.prototype.layer.call(Object.assign(Object.create(VlogPlayer.prototype), { ctx: x, W, H, lboxes: [], playing: true }), L, t);
    }
  }
  if (!still) vTxtRaf = requestAnimationFrame(vTxtThumbs);
}
Object.assign(window.TripEdit, { FXM, VFX, VTF, VTA, VTOUT, VTXT, vClusters, vTxtPlan, parseCube, lookPass, lutCPU, vLut, vTxtThumbs }); // handy for testing
