/* ---------- Video editor and Reel Studio: moving stickers (Jan 2027) ----------
   The look of phone vlogs made in Instagram's Edits: a "Charging…" bar at the petrol pump, friends walking up to a temple with
   its name under it, a plate of food turning over the pan. Everything here is drawn by the app, frame by frame from the layer's
   own clock, so the preview and the exported video match, and nothing is downloaded.
   - moving stickers: a sticker layer with L.art (one of VART) and its own words in L.text
   - your photo as a sticker: an overlay (pip) with L.cut, its background taken away on the phone (seg.js)
   - Keeps moving: L.loop on any text, sticker or overlay (spin, wobble, float, pulse, swing) ---------- */
Object.assign(VTF, { slim: ['Slim', '"Avenir Next Condensed","Roboto Condensed","sans-serif-condensed","Arial Narrow","Indic",system-ui,sans-serif'] });
const VLOOP = { none: 'Off', wobble: 'Wobble', spin: 'Spin', float: 'Float', pulse: 'Pulse', swing: 'Swing' };
/* the layer at this moment of its loop; where it was put (L.x, L.y) is not changed */
function vLoopAt(L, t) {
  const k = L.loop; if (!k || k === 'none') return L; const lt = t - L.t0, o = { ...L };
  if (k === 'spin') o.rot = (L.rot || 0) + lt * 90; else if (k === 'wobble') o.rot = (L.rot || 0) + Math.sin(lt * 9) * 5;
  else if (k === 'swing') o.rot = (L.rot || 0) + Math.sin(lt * 3) * 14; else if (k === 'float') o.y = L.y + Math.sin(lt * 2.6) * 0.014; else if (k === 'pulse') o.size = (L.size || 1) * (1 + 0.07 * Math.sin(lt * 6));
  return o;
}

/* ----- drawing helpers; every sticker is drawn around 0,0 in a space 100 wide ----- */
const vaFill = (c, col, path) => { c.fillStyle = col; c.beginPath(); path(c); c.fill(); };
const vaLine = (c, col, w, path) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); path(c); c.stroke(); };
const vaDot = (c, col, x, y, r, ry = r) => vaFill(c, col, p => p.ellipse(x, y, r, ry, 0, 0, Math.PI * 2));
const vaPoly = (c, col, ...pts) => vaFill(c, col, p => { for (let i = 0; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]); p.closePath(); });
const vaBox = (c, col, x, y, w, h, r = 0) => { c.fillStyle = col; rrect(c, x, y, w, h, r); c.fill(); };
/* one line of words that always fits the sticker; returns its width */
function vaWords(c, s, x, y, fs, { w = 130, col = '#fff', font = VTF.slim[1], wt = 600, shadow = true, align = 'center' } = {}) {
  if (!s) return 0; c.save(); c.font = `${wt} ${fs}px ${font}`; let m = c.measureText(s).width; if (m > w) { fs *= w / m; c.font = `${wt} ${fs}px ${font}`; m = w; }
  c.textAlign = align; c.textBaseline = 'middle'; if (shadow) { c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = fs * 0.3 * vaPx(c); c.shadowOffsetY = fs * 0.05 * vaPx(c); }
  c.fillStyle = col; c.fillText(s, x, y); c.restore(); return m;
}
const vaPx = c => { const m = c.getTransform(); return Math.hypot(m.a, m.b); }; // shadows are measured in real pixels
const vaRun = (t, every = 1.9, hold = 0.35) => clamp(t % every / (every - hold), 0, 1); // fills, waits a moment, starts again
const vaDots = (s, t) => { const b = s.replace(/(\.{2,3}|…)\s*$/, ''); return b === s ? [s, ''] : [b, '.'.repeat(1 + Math.floor(t * 3) % 3)]; };
/* words ending in "…" get running dots; the words themselves stay where they are */
function vaTicking(c, s, t, y, fs, o = {}) {
  const [b, d] = vaDots(s, t); if (!d) return vaWords(c, s, 0, y, fs, o); c.save(); c.font = `${o.wt || 600} ${fs}px ${o.font || VTF.slim[1]}`; const m = c.measureText(b + '...').width; c.restore();
  const k = Math.min(1, (o.w || 130) / m); return vaWords(c, b + d, -m * k / 2, y, fs * k, { ...o, w: 1e4, align: 'left' });
}
/* two friends walking: legs and arms swing, bodies bob */
function vaPals(c, x, y, k, t, go) {
  [['#e8433f', '#2d4f8f', '#3b2418', -4.6], ['#3a86d8', '#3a2f2a', '#1d1512', 4.6]].forEach(([top, leg, hair, dx], i) => {
    const q = go ? Math.sin(t * 9 + i * 1.3) : 0; c.save(); c.translate(x + dx * k, y - Math.abs(q) * 0.7 * k); c.scale(k, k);
    vaLine(c, leg, 2.3, p => { p.moveTo(-1, -6); p.lineTo(-1 + q * 2.2, 0); p.moveTo(1, -6); p.lineTo(1 - q * 2.2, 0); });
    vaLine(c, '#c98b62', 1.6, p => { p.moveTo(-2.8, -12); p.lineTo(-3.8 - q * 1.6, -7); p.moveTo(2.8, -12); p.lineTo(3.8 - q * 1.6, -7); });
    vaBox(c, top, -3, -14, 6, 8.6, 1.8); vaDot(c, '#d99a70', 0, -17, 3); vaFill(c, hair, p => p.arc(0, -17.6, 3.2, Math.PI, 0)); c.restore();
  });
}
/* the friends' way up to a place: a winding path, far end at the door */
function vaPath(c, y, lt, dur) {
  const P = q => [Math.sin(q * 5.2) * 13 * (1 - q * 0.55) + 4 * (1 - q), y + 31 * (1 - q)], n = 24;
  vaFill(c, '#b9a176', p => { for (let i = 0; i <= n; i++) { const [a, b] = P(i / n); p.lineTo(a - (8 - 5 * i / n), b); } for (let i = n; i >= 0; i--) { const [a, b] = P(i / n); p.lineTo(a + (8 - 5 * i / n), b); } });
  const q = clamp(lt / Math.max(1, dur * 0.85), 0, 1), [a, b] = P(q * 0.94); vaPals(c, a, b, 1.15 - 0.5 * q, lt, q < 1);
}
const vaSteam = (c, t, xs, y, col = 'rgba(255,255,255,.75)') => xs.forEach((x, i) => { const q = (t * 0.6 + i * 0.37) % 1; c.save(); c.globalAlpha *= Math.sin(q * Math.PI) * 0.9; vaLine(c, col, 2.6, p => { for (let k = 0; k <= 10; k++) p.lineTo(x + Math.sin(k * 0.75 + t * 3 + i) * 2.4, y - q * 9 - k * 1.5); }); c.restore(); });
function vaFlame(c, x, y, k, t, i) { const w = (1 + 0.1 * Math.sin(t * 11 + i * 2)) * k, h = (1 + 0.16 * Math.sin(t * 13 + i * 1.7) + 0.07 * Math.sin(t * 23 + i)) * k, lean = Math.sin(t * 7 + i) * 2.5 * k; [['#f4511e', 1], ['#ff9a1f', 0.7], ['#ffe066', 0.4]].forEach(([col, s]) => vaFill(c, col, p => { p.moveTo(x - 9 * w * s, y); p.bezierCurveTo(x - 12 * w * s, y - 13 * h * s, x - 2 * w * s + lean, y - 17 * h * s, x + lean * s, y - 31 * h * s); p.bezierCurveTo(x + 3 * w * s + lean, y - 17 * h * s, x + 12 * w * s, y - 13 * h * s, x + 9 * w * s, y); })); }
/* a place with its name under it; h = how far down the name goes */
const vaPlace = (draw, yName = 50) => (c, t, L, dur) => { draw(c, t, dur); if (L.text) vaWords(c, L.text, 0, yName, 12); return [L.text ? 112 : 96, yName + 54]; };
const vaBar = (c, q, y, w, h, back, col, edge) => { if (edge) vaBox(c, edge, -w / 2 - 1.2, y - 1.2, w + 2.4, h + 2.4, h); vaBox(c, back, -w / 2, y, w, h, h / 2); if (q > 0.02) { c.save(); rrect(c, -w / 2, y, w, h, h / 2); c.clip(); vaBox(c, col, -w / 2, y, Math.max(h, w * q), h, h / 2); c.restore(); } };

/* id: [name, group, its words, drawing (ctx, seconds, layer, how long it shows) -> [width, height], more layer settings] */
const VART = {
  charge: ['Charging', 'Status', 'Charging…', (c, t, L) => { c.rotate(-0.07); vaTicking(c, L.text, t, -9, 15, { col: L.color || '#8fd012', font: VTF.round[1], wt: 800, w: 92 }); vaBar(c, vaRun(t), 2, 92, 13, '#e3ffa0', L.color || '#7fbf0a'); return [100, 46]; }],
  process: ['Processing', 'Status', 'PROCESSING…', (c, t, L) => { vaTicking(c, L.text, t, -9, 12, { col: '#fff', font: VTF.serif[1], wt: 700, w: 110 }); vaBar(c, vaRun(t, 2.4), 1, 112, 9, '#fff', L.color || '#1b1714', 'rgba(0,0,0,.35)'); return [120, 38]; }],
  battery: ['Battery', 'Status', 'Energy', (c, t, L) => { const q = vaRun(t, 2.4), n = Math.ceil(q * 5); vaLine(c, '#fff', 3.4, p => p.rect(-36, -16, 66, 28)); vaBox(c, '#fff', 33, -8, 5, 12, 2); for (let i = 0; i < n; i++) vaBox(c, n < 2 ? '#ff4b3e' : n < 4 ? '#ffc53d' : '#5bd75b', -32 + i * 12, -12, 10, 20, 2); if (L.text) vaWords(c, L.text, -2, 25, 13, { w: 100 }); return [92, 72]; }],
  eta: ['Almost there', 'Status', 'Almost there…', (c, t, L) => { const q = vaRun(t, 3.4, 0.6), x = -48 + 84 * q; vaLine(c, '#fff', 4, p => { p.moveTo(-50, 4); p.lineTo(50, 4); }); vaLine(c, '#ff4f7b', 4, p => { p.moveTo(-50, 4); p.lineTo(x, 4); }); vaDot(c, '#ff4f7b', 50, 4, 5); vaDot(c, '#fff', 50, 4, 2); vaCar(c, x + 4, 3, 0.42, t, '#ffd23e'); vaTicking(c, L.text, t, 21, 13, { w: 108 }); return [122, 62]; }],
  temple: ['Temple', 'Places', 'Temple', vaPlace((c, t, dur) => { vaTemple(c); vaPath(c, 8, t, dur); })],
  farm: ['Farm house', 'Places', 'Way to farm house', vaPlace((c, t) => vaFarm(c, t), 24)],
  beach: ['Beach', 'Places', 'Beach day', vaPlace((c, t) => vaBeach(c, t), 42)],
  hills: ['Hills', 'Places', 'To the hills', vaPlace((c, t) => vaHills(c, t), 36)],
  drive: ['Drive', 'Places', 'Road trip', vaPlace((c, t) => vaDrive(c, t), 34)],
  pin: ['Location', 'Places', 'We are here', (c, t, L) => { const b = Math.abs(Math.sin(t * 3.2)) * 7, r = t * 0.9 % 1; c.save(); c.globalAlpha *= 1 - r; vaLine(c, '#fff', 2, p => p.ellipse(0, 14, 6 + r * 18, 2.4 + r * 7, 0, 0, Math.PI * 2)); c.restore(); vaDot(c, 'rgba(0,0,0,.3)', 0, 14, 8 - b * 0.4, 2.6); c.save(); c.translate(0, -b); vaFill(c, L.color || '#ff3b5c', p => { p.moveTo(0, 14); p.bezierCurveTo(-7, 1, -17, -4, -17, -17); p.arc(0, -17, 17, Math.PI, 0); p.bezierCurveTo(17, -4, 7, 1, 0, 14); }); vaDot(c, '#fff', 0, -17, 7); c.restore(); vaWords(c, L.text, 0, 31, 13); return [100, 88]; }],
  plate: ['Turning plate', 'Food', '', (c, t, L) => { c.save(); c.rotate(t * 1.5); vaEggs(c); c.restore(); if (L.text) vaWords(c, L.text, 0, 50, 13); return [82, L.text ? 120 : 82]; }],
  pot: ['Cooking', 'Food', 'Dinner loading…', (c, t, L) => { vaSteam(c, t, [-14, 0, 14], -16); const j = Math.abs(Math.sin(t * 10)) * 1.5; c.save(); c.translate(0, -j); vaFill(c, '#9aa4b2', p => p.ellipse(0, -9, 29, 6, 0, Math.PI, 0)); vaDot(c, '#555f6e', 0, -16, 3.6); c.restore(); vaFill(c, '#c96a3a', p => { p.moveTo(-31, -8); p.lineTo(31, -8); p.bezierCurveTo(33, 22, 20, 24, 0, 24); p.bezierCurveTo(-20, 24, -33, 22, -31, -8); }); vaBox(c, '#e58a55', -33, -11, 66, 6, 3); vaLine(c, '#8d4322', 4, p => { p.moveTo(-32, 2); p.lineTo(-39, 2); p.moveTo(32, 2); p.lineTo(39, 2); }); vaTicking(c, L.text, t, 35, 13, { w: 112 }); return [112, 98]; }],
  chai: ['Chai', 'Food', 'Chai break', (c, t, L) => { vaSteam(c, t, [-7, 3], -18); vaDot(c, '#e9e4da', 0, 19, 29, 6); vaLine(c, '#fff', 5, p => p.ellipse(21, -1, 8, 8, 0, -1.2, 1.5)); vaFill(c, '#fff', p => { p.moveTo(-21, -14); p.lineTo(21, -14); p.bezierCurveTo(21, 12, 12, 18, 0, 18); p.bezierCurveTo(-12, 18, -21, 12, -21, -14); }); vaDot(c, '#fff', 0, -14, 21, 5.5); vaDot(c, '#c07a3c', 0, -13.4, 18, 4); vaWords(c, L.text, 0, 35, 13); return [96, 96]; }],
  cheers: ['Cheers', 'Food', 'Cheers!', (c, t, L) => { const q = Math.max(0, Math.sin(t * 4)), hit = Math.max(0, q - 0.8) * 5; [-1, 1].forEach(d => { c.save(); c.translate(d * (23 - q * 8), 0); c.rotate(-d * 0.28 * q); c.scale(d, 1); vaFill(c, 'rgba(255,255,255,.55)', p => { p.moveTo(-11, -19); p.lineTo(11, -19); p.lineTo(8, 15); p.lineTo(-8, 15); p.closePath(); }); vaPoly(c, '#f7b733', -10, -9, 10, -9, 8, 13, -8, 13); vaBox(c, '#fff', -11, -13, 22, 6, 3); c.restore(); }); if (hit > 0) { c.save(); c.globalAlpha *= hit; vaLine(c, '#ffe14d', 2.6, p => { for (const a of [-2.3, -1.57, -0.84]) { p.moveTo(Math.cos(a) * 9, -20 + Math.sin(a) * 9); p.lineTo(Math.cos(a) * 17, -20 + Math.sin(a) * 17); } }); c.restore(); } vaWords(c, L.text, 0, 29, 14); return [88, 88]; }],
  crew: ['The boys', 'Friends', 'THE BOYS', (c, t, L) => vaCrew(c, t, L), { font: 'poster', loop: 'none' }],
  pals: ['Friends walking', 'Friends', 'With the gang', (c, t, L) => { vaPals(c, -20, 14, 1.9, t, true); vaPals(c, 20, 14, 1.9, t + 0.4, true); vaWords(c, L.text, 0, 26, 13); return [92, 78]; }],
  fire: ['Campfire', 'Friends', 'Bonfire night', (c, t, L) => { vaFlame(c, -9, 14, 0.75, t, 1); vaFlame(c, 9, 14, 0.8, t, 4); vaFlame(c, 0, 15, 1.1, t, 0); vaLine(c, '#6b3f22', 7, p => { p.moveTo(-23, 20); p.lineTo(21, 11); p.moveTo(23, 20); p.lineTo(-21, 11); }); for (let i = 0; i < 5; i++) { const q = (t * 0.7 + i * 0.21) % 1; c.save(); c.globalAlpha *= 1 - q; vaDot(c, '#ffc24d', Math.sin(i * 7 + t * 2) * 13, -12 - q * 28, 1.3); c.restore(); } vaWords(c, L.text, 0, 34, 13); return [100, 92]; }],
  tune: ['Now playing', 'Friends', 'Now playing', (c, t, L) => { c.font = `600 12px ${VTF.slim[1]}`; const w = Math.min(92, c.measureText(L.text).width), W = w + 46; vaBox(c, 'rgba(16,18,26,.82)', -W / 2, -13, W, 26, 13); for (let i = 0; i < 4; i++) { const h = 4 + 11 * Math.abs(Math.sin(t * (4 + i * 1.3) + i * 1.9)); vaBox(c, L.color || '#2fe0c2', -W / 2 + 11 + i * 4.6, -h / 2, 3, h, 1.5); } vaWords(c, L.text, W / 2 - 11 - w / 2, 0.5, 12, { w: 92, shadow: false }); return [W, 32]; }],
  circle: ['Circle it', 'Point', '', (c, t, L) => { const q = Math.min(1, t / 0.5); vaLine(c, L.color || '#ff3b3b', 4, p => { const n = Math.ceil(64 * q); for (let i = 0; i <= n; i++) { const a = -2.2 + i / 64 * Math.PI * 2.18, r = 1 + 0.06 * i / 64; p.lineTo(Math.cos(a) * 42 * r, Math.sin(a) * 30 * r + Math.sin(a * 2) * 1.5); } }); return [98, 72]; }],
  arrow: ['Look here', 'Point', 'Look!', (c, t, L) => { const col = L.color || '#fff', q = Math.min(1, t / 0.4), b = q < 1 ? 0 : Math.sin(t * 6) * 2.5; c.translate(0, b); vaLine(c, col, 4.4, p => { const n = Math.ceil(20 * q); for (let i = 0; i <= n; i++) { const k = i / 20, m = 1 - k; p.lineTo(m * m * -24 + 2 * m * k * 24 + k * k * 8, m * m * -12 + 2 * m * k * -16 + k * k * 26); } }); if (q === 1) vaLine(c, col, 4.4, p => { p.moveTo(-4, 17); p.lineTo(8, 27); p.lineTo(15, 13); }); if (L.text) vaWords(c, L.text, -18, -24, 16, { col, font: VTF.hand[1], wt: 700, w: 80 }); return [90, 76]; }],
};
/* a South Indian temple: a tall gate tower with rows of figures, two smaller ones beside it */
function vaTemple(c) {
  const tower = (x, base, w, h, n) => {
    for (let i = 0; i < n; i++) { const a = w * (1 - 0.66 * i / n), b = w * (1 - 0.66 * (i + 1) / n), y = base - h * i / n, hh = h / n; vaPoly(c, i % 2 ? '#dcc193' : '#ecd8b0', x - a / 2, y, x + a / 2, y, x + b / 2, y - hh, x - b / 2, y - hh); vaBox(c, '#a98552', x - a / 2 - 0.8, y - 1, a + 1.6, 1.7, 0.6); const m = Math.max(1, Math.round(a / 6)); for (let j = 0; j < m; j++) vaBox(c, '#b9925c', x - a / 2 + a * (j + 0.5) / m - 1, y - hh * 0.8, 2, hh * 0.58, 1); }
    const top = base - h, tw = w * 0.36; vaFill(c, '#e0c48f', p => p.ellipse(x, top, tw / 2 + 1, tw * 0.45, 0, Math.PI, 0)); for (const d of [-0.28, 0, 0.28]) vaPoly(c, '#f2b632', x + d * tw - 1, top - tw * 0.36, x + d * tw + 1, top - tw * 0.36, x + d * tw, top - tw * 0.36 - 6);
  };
  tower(-32, 2, 24, 27, 5); tower(32, 2, 24, 27, 5); vaBox(c, '#d3b684', -47, -7, 94, 14, 1); vaBox(c, '#b18c58', -48, -8.5, 96, 2.4, 1); for (let i = 0; i < 12; i++) if (i < 4 || i > 7) vaBox(c, '#8d6b40', -44 + i * 7.7, -3, 3, 10, 1.5); tower(0, 7, 36, 53, 7); vaBox(c, '#4a3320', -4.5, -6, 9, 13, 4.5);
}
function vaFarm(c, t) {
  vaDot(c, '#4f8a3c', 0, 13, 48, 5); vaDot(c, '#3f7a34', -35, -4, 10, 12); vaBox(c, '#6b4a2e', -36.5, 4, 3, 9); vaDot(c, '#4c8d3f', -31, 0, 7, 8);
  vaBox(c, '#8a5a3a', 15, -28, 6, 14); for (let i = 0; i < 3; i++) { const q = (t * 0.45 + i / 3) % 1; c.save(); c.globalAlpha *= (1 - q) * 0.7; vaDot(c, '#fff', 18 + Math.sin(q * 4 + i) * 3 + q * 5, -30 - q * 17, 2 + q * 3.4); c.restore(); }
  vaBox(c, '#f3efe6', -24, -10, 48, 22); vaPoly(c, '#b5433a', -30, -9, -17, -27, 17, -27, 30, -9); vaPoly(c, '#8f2f2a', -30, -9, 30, -9, 28.5, -11.4, -28.5, -11.4); vaBox(c, '#7a4a2c', -5, -2, 10, 14, 1);
  const on = 0.75 + 0.25 * Math.sin(t * 5); [-18, 10].forEach(x => { vaBox(c, '#5d6672', x - 1, -4, 10, 9, 1); vaBox(c, `rgba(255,214,110,${on.toFixed(2)})`, x, -3, 8, 7); }); vaLine(c, '#d9cbb0', 1.6, p => { for (let x = 27; x <= 45; x += 6) { p.moveTo(x, 4); p.lineTo(x, 13); } p.moveTo(26, 7); p.lineTo(46, 7); });
}
function vaBeach(c, t) {
  const r = 11 + Math.sin(t * 2) * 0.6; vaDot(c, '#ffd23e', 24, -22, r); vaLine(c, '#ffd23e', 2, p => { for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + t * 0.4; p.moveTo(24 + Math.cos(a) * 15, -22 + Math.sin(a) * 15); p.lineTo(24 + Math.cos(a) * 19, -22 + Math.sin(a) * 19); } });
  const sea = (y, col, sp) => vaFill(c, col, p => { p.moveTo(-46, 28); for (let x = -46; x <= 46; x += 4) p.lineTo(x, y + Math.sin(x * 0.17 + t * sp) * 2); p.lineTo(46, 28); p.closePath(); }); sea(6, '#3db4e0', 2.4); sea(13, '#2492c9', -2); vaFill(c, '#f2d79b', p => p.ellipse(-18, 29, 31, 14, 0, Math.PI, 0));
  c.save(); c.translate(-19, 18); c.rotate(Math.sin(t * 1.6) * 0.05); vaLine(c, '#8a5f38', 4, p => { p.moveTo(0, 0); p.quadraticCurveTo(-5, -20, 3, -37); }); [-2.9, -2.3, -1.3, -0.5, 0.15, 0.7, 2.55].forEach((a, i) => { const k = a + Math.sin(t * 2 + i) * 0.05, x = 3 + Math.cos(k) * 20, y = -37 + Math.sin(k) * 15 + 5; vaFill(c, i % 2 ? '#2f9e58' : '#40b66b', p => { p.moveTo(3, -37); p.quadraticCurveTo((3 + x) / 2, (-37 + y) / 2 - 8, x, y); p.quadraticCurveTo((3 + x) / 2, (-37 + y) / 2 - 1, 3, -37); }); }); c.restore();
}
function vaHills(c, t) {
  const up = Math.min(1, t / 1.4), e = 1 - (1 - up) ** 3; c.save(); c.beginPath(); c.rect(-52, -50, 104, 72); c.clip(); vaDot(c, '#ffb03a', 5, 8 - 36 * e, 11); c.restore();
  vaPoly(c, '#6f86b5', -48, 22, -24, -18, 1, 22); vaPoly(c, '#fff', -24, -18, -31, -6.5, -26, -9, -23, -5, -20, -9, -16.5, -5.5); vaPoly(c, '#5a71a3', 4, 22, 27, -23, 50, 22); vaPoly(c, '#fff', 27, -23, 20.5, -10, 25, -12, 28, -8, 31, -12, 34, -9.5); vaFill(c, '#3c8f5a', p => { p.moveTo(-50, 24); p.quadraticCurveTo(-20, 2, 6, 16); p.quadraticCurveTo(28, 4, 50, 24); });
  [[-20, 0], [18, 1.6]].forEach(([x, o], i) => { c.save(); c.globalAlpha *= 0.92; const d = x + Math.sin(t * 0.7 + o) * 9, y = -24 + i * 9; vaDot(c, '#fff', d, y, 9, 4); vaDot(c, '#fff', d - 3, y - 3, 5, 4); vaDot(c, '#fff', d + 4, y - 2.5, 4, 3); c.restore(); });
}
function vaCar(c, x, y, k, t, col) {
  c.save(); c.translate(x, y - Math.abs(Math.sin(t * 11)) * 0.8); c.scale(k, k); vaFill(c, col, p => { p.moveTo(-17, -8); p.quadraticCurveTo(-13, -25, -5, -25); p.lineTo(7, -25); p.quadraticCurveTo(14, -25, 19, -13); p.closePath(); }); vaPoly(c, '#bfe6ff', -12, -12, -8.5, -22, -1, -22, -1, -12); vaPoly(c, '#bfe6ff', 2, -12, 2, -22, 8, -22, 14, -12); vaBox(c, col, -28, -13, 56, 12, 4.5); vaDot(c, '#fff6bf', 26, -8.5, 2.3); vaBox(c, '#e03e3e', -28, -10, 3, 4, 1);
  [-15, 15].forEach(w => { vaDot(c, '#20242c', w, 0, 6.4); vaDot(c, '#cfd6e0', w, 0, 3); c.save(); c.translate(w, 0); c.rotate(t * 9); vaLine(c, '#77808e', 1.2, p => { p.moveTo(-3, 0); p.lineTo(3, 0); p.moveTo(0, -3); p.lineTo(0, 3); }); c.restore(); }); c.restore();
}
function vaDrive(c, t) {
  vaBox(c, '#3d4350', -48, 9, 96, 12, 4); c.save(); c.beginPath(); c.rect(-47, 9, 94, 12); c.clip(); for (let i = -1; i < 7; i++) vaBox(c, '#fff', -48 + i * 18 + 18 - t * 42 % 18, 14, 9, 2, 1); c.restore(); vaCar(c, 2, 7, 1.15, t, '#ff5a4d'); vaLine(c, 'rgba(255,255,255,.8)', 2, p => { [[-6, 0], [-13, 0.4], [-19, 0.7]].forEach(([y, o]) => { const q = (t * 1.6 + o) % 1; p.moveTo(-36 - q * 8, y); p.lineTo(-44 - q * 8, y); }); });
}
/* a bowl with two halved eggs and greens, seen from above */
function vaEggs(c) {
  vaDot(c, '#e9ecf1', 0, 0, 39); vaDot(c, '#c9ced8', 0, 0, 35); vaDot(c, '#8c4a2b', 0, 0, 32.5); for (let i = 0; i < 46; i++) { const a = i * 2.39996, r = 30 * Math.sqrt((i + 0.5) / 46); vaDot(c, ['#a9592f', '#6f3319', '#3d8b41', '#c8452f', '#59a84e', '#b8713d'][i % 6], Math.cos(a) * r, Math.sin(a) * r, 2.6 + i % 3 * 0.8, 2); }
  [[-11, -8, 0.5], [10, 9, -0.6]].forEach(([x, y, a]) => { c.save(); c.translate(x, y); c.rotate(a); vaDot(c, '#fff', 0, 0, 14, 11); vaDot(c, '#ffb41f', 1, 0, 7, 6.4); vaDot(c, '#ffd569', -0.6, -1.6, 2.6, 2); c.restore(); });
}
/* rough stacked capitals, each letter a little off, stamped in one line after the other with a small shake */
function vaCrew(c, t, L) {
  const ws = (L.text || '').toUpperCase().split(/\s+/).filter(Boolean), n = ws.length, cut = n < 2 ? 0 : Math.ceil((n - 1) / 2), rows = n < 2 ? [ws.join(' ')] : [ws.slice(0, cut).join(' '), ws.slice(cut).join(' ')], font = VTF.poster[1], k = Math.floor(t * 6);
  c.rotate(-0.13); let y = rows.length > 1 ? -31 : -19;
  rows.forEach((s, r) => {
    if (!s) return; const big = r === rows.length - 1; c.font = `400 30px ${font}`; const fs = Math.min(big ? 38 : 24, 30 * (big ? 92 : 58) / c.measureText(s).width), p = clamp((t - r * 0.14) / 0.16, 0, 1); y += fs * 0.55; if (!p) { y += fs * 0.5; return; }
    c.save(); c.translate(big ? 0 : -20, y); c.scale(1.7 - 0.7 * p, 1.7 - 0.7 * p); c.globalAlpha *= p; c.font = `400 ${fs}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'miter'; c.miterLimit = 2; let x = -c.measureText(s).width / 2;
    [...s].forEach((ch, i) => { const w = c.measureText(ch).width, h = Math.sin(i * 12.9 + r * 5 + k * 3.1); c.save(); c.translate(x + w / 2, Math.sin(i * 4.7 + r) * fs * 0.05 + h * 0.4); c.rotate(Math.sin(i * 7.3 + r * 3) * 0.06 + h * 0.008); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 5 * vaPx(c); c.fillStyle = L.color || '#fff'; c.fillText(ch, 0, 0); c.restore(); x += w; });
    c.restore(); y += fs * 0.5;
  });
  return [108, 80];
}
const VART_GROUPS = ['Status', 'Places', 'Food', 'Friends', 'Point'], VART_TINT = ['charge', 'process', 'pin', 'crew', 'tune', 'circle', 'arrow'];
/* draws a moving sticker; the canvas is already placed, turned and sized. Returns its box in the same pixels as u */
function vArtDraw(ctx, L, lt, dur, u) { const k = u * 0.0042; ctx.save(); ctx.scale(k, k); let b; try { b = VART[L.art][3](ctx, Math.max(0, lt), L, dur); } finally { ctx.restore(); } return [b[0] * k, b[1] * k]; }

/* ----- the Stickers panel: every moving sticker plays in its button ----- */
function vStkPanel() {
  const art = VART_GROUPS.map(g => `<p class="small muted stkh">${g}</p><div class="vart" role="group" aria-label="${g}">${Object.entries(VART).filter(([, a]) => a[1] === g).map(([k, a]) => `<button data-act="vAddArt" data-v="${k}"><canvas width="168" height="168" data-art="${k}" aria-hidden="true"></canvas><em>${a[0]}</em></button>`).join('')}</div>`).join('');
  return `<div class="tlopt stkp"><button class="btn sm vcutb" data-act="vAddCut">${TLI.pip}Turn a photo into a sticker</button>${art}
    ${Object.entries(VSTK).map(([g, l]) => `<p class="small muted stkh">${g}</p><div class="chips stk2">${l.map(e => `<button data-act="vAddStk" data-v="${e}" aria-label="Add ${e}">${e}</button>`).join('')}</div>`).join('')}<p class="small muted stkh">Badges</p><div class="chips">${VBADGE.map(b => `<button data-act="vAddBadge" data-v="${esc(b)}">${esc(b)}</button>`).join('')}</div></div>`;
}
let vArtRaf = 0, vArtLast = 0, vArtFont = 0;
function vArtThumbs(now = 0) {
  cancelAnimationFrame(vArtRaf); const cs = [...document.querySelectorAll('#vtl canvas[data-art]')]; if (!cs.length) return; const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  if (!vArtFont) { vArtFont = 1; ttlFonts([{ font: 'poster' }]).then(() => { delete VART_SIZE.crew; vArtThumbs(); }); }
  if (!now || now - vArtLast > 80) { // 12 pictures a second is plenty here, and only the ones on screen
    vArtLast = now || performance.now(); const box = cs[0].closest('.vsbd,.tlopt').getBoundingClientRect();
    for (const cv of cs) {
      if (now && V.player) break; if (now) { const r = cv.getBoundingClientRect(); if (r.bottom < box.top || r.top > box.bottom || r.right < 0 || r.left > innerWidth) continue; }
      const k = cv.dataset.art, a = VART[k], x = cv.getContext('2d'), W = cv.width, L = { art: k, text: a[2], ...(a[4] || {}) }, lt = still ? 1.2 : (now || 1200) / 1000 % 6; x.clearRect(0, 0, W, W);
      const size = vArtSize(k); x.save(); x.translate(W / 2, W / 2 - size.dy); vArtDraw(x, L, lt, 5, size.u); x.restore();
    }
  }
  if (!still) vArtRaf = requestAnimationFrame(vArtThumbs);
}
/* how big each one is drawn in its button so that it fills it: measured once from its own box */
const VART_SIZE = {};
function vArtSize(k) {
  if (VART_SIZE[k]) return VART_SIZE[k]; const c = canvasOf(260, 260), x = c.getContext('2d', { willReadFrequently: true }), a = VART[k]; x.translate(130, 130); vArtDraw(x, { art: k, text: a[2], ...(a[4] || {}) }, 1.9, 5, 1 / 0.0042 * 1.2);
  const d = x.getImageData(0, 0, 260, 260).data; let y0 = 260, y1 = 0, x0 = 260, x1 = 0; for (let y = 0; y < 260; y += 2) for (let q = 0; q < 260; q += 2) if (d[(y * 260 + q) * 4 + 3] > 40) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, q); x1 = Math.max(x1, q); }
  freeCanvas(c); const s = Math.min(1.5, 148 / Math.max(20, 2 * Math.max(130 - x0, x1 - 130), y1 - y0)); return VART_SIZE[k] = { u: 1 / 0.0042 * 1.2 * s, dy: ((y0 + y1) / 2 - 130) * s, h: y1 - y0 };
}
A.vAddArt = d => { const a = VART[d.v]; if (!a) return; vNewLayer({ kind: 'sticker', art: d.v, text: a[2], anim: d.v === 'circle' || d.v === 'arrow' || d.v === 'crew' ? 'none' : 'pop', x: 0.5, y: a[1] === 'Places' ? 0.24 : 0.36, ...(a[4] || {}) }); if (a[4]?.font) ttlFonts(V.layers).then(() => V.poster?.frame(V.tlT || 0, false)); };

/* ----- your photo as a sticker ----- */
/* a picture that already has a see-through background is used as it is */
function vSeeThrough(c) { const s = scaled(c, 64), d = s.getContext('2d').getImageData(0, 0, s.width, s.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 40) n++; freeCanvas(s); return n > d.length / 4 * 0.04; }
/* cuts the picture to its subject, trims the empty space around it and, if asked, adds a white edge */
function vCutOut(src, mask, edge) {
  const W = src.width, H = src.height, c = canvasOf(W, H), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0);
  if (mask) { const m = canvasOf(W, H), mx = m.getContext('2d', { willReadFrequently: true }); mx.drawImage(mask, 0, 0, W, H); const a = x.getImageData(0, 0, W, H), b = mx.getImageData(0, 0, W, H).data; for (let i = 0; i < b.length; i += 4) a.data[i + 3] = Math.round(a.data[i + 3] * clamp((b[i] - 40) / 175, 0, 1)); x.putImageData(a, 0, 0); freeCanvas(m); }
  const d = x.getImageData(0, 0, W, H).data; let x0 = W, x1 = -1, y0 = H, y1 = -1; for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) if (d[(y * W + q) * 4 + 3] > 60) { if (q < x0) x0 = q; if (q > x1) x1 = q; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 - x0 < 8 || y1 - y0 < 8) { freeCanvas(c); return null; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, r = edge ? Math.max(3, Math.round(Math.max(w, h) * 0.022)) : 0, out = canvasOf(w + r * 2 + 4, h + r * 2 + 4), o = out.getContext('2d');
  if (edge) { const s = canvasOf(w, h), sx = s.getContext('2d'); sx.drawImage(c, -x0, -y0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = '#fff'; sx.fillRect(0, 0, w, h); for (let i = 0; i < 28; i++) { const a = i * Math.PI / 14; o.drawImage(s, r + 2 + Math.cos(a) * r, r + 2 + Math.sin(a) * r); } freeCanvas(s); }
  o.drawImage(c, r + 2 - x0, r + 2 - y0); freeCanvas(c); return out;
}
A.vAddCut = async () => {
  vPause(); const f = await vFilePick('image/*,.heic,.heif'); if (!f || !V.plan) return; const c = await vCutDialog(f); if (!c) return;
  const file = new File([await toBlob(c, 'image/png')], 'sticker.png', { type: 'image/png' }), id = 'P' + uid(), url = URL.createObjectURL(file), img = new Image(); img.src = url; await img.decode(); freeCanvas(c); if (!V.plan) return URL.revokeObjectURL(url);
  V.pipSrc.set(id, { file, url, kind: 'photo', dur: 4, img }); vNewLayer({ kind: 'pip', cut: 1, src: id, text: '✂ My sticker', x: 0.5, y: 0.32, size: 1, shape: 'rect', border: false, anim: 'pop' });
};
/* choose what to keep of a photo; resolves to the sticker as a canvas, or null when cancelled (also used by the photo editor and Collage) */
async function vCutDialog(f) {
  let src; try { const im = await decodeImage(f); src = scaled(im, 900); im.close?.(); } catch (e) { toast('Couldn’t open that photo'); return null; }
  let done; const out = new Promise(r => { done = r; });
  const clear = vSeeThrough(src), st = { mask: null, taps: [], edge: false, run: 0 };
  const d = dialog(`<h3>Photo sticker</h3><p class="small muted" id="cutSay">${clear ? 'This picture already has a see-through background.' : 'Looking for the people…'}</p><div class="cutv"><canvas id="cutCv"></canvas></div>
    <label class="ck"><input type="checkbox" id="cutEdge"> White edge</label><div class="row"><button class="btn teal" id="cutOk" disabled>Add sticker</button>${clear ? '' : '<button class="btn" id="cutAll">Keep the whole photo</button>'}<button class="btn" id="cutNo">Cancel</button></div>`);
  const cv = $('#cutCv'), say = s => { const e = $('#cutSay'); if (e) e.textContent = s; }, x = cv.getContext('2d'); cv.width = src.width; cv.height = src.height;
  const paint = () => { x.clearRect(0, 0, cv.width, cv.height); x.globalAlpha = clear ? 1 : 0.28; x.drawImage(src, 0, 0); x.globalAlpha = 1; if (st.mask) { const m = vCutLayer(src, st.mask); x.drawImage(m, 0, 0); freeCanvas(m); } };
  const find = async () => {
    const id = ++st.run, ok = $('#cutOk'); ok.disabled = true;
    try {
      const r = await buildSubjectMask(src, { people: !st.taps.length, taps: st.taps }); if (id !== st.run || d.hidden) return;
      const got = r.cover > 0.004; st.mask = got ? r.canvas : null; ok.disabled = !got; say(got ? 'Bright part stays. Tap something else in the photo to keep that instead.' : st.taps.length ? 'Nothing clear there. Tap the middle of the thing to keep.' : 'Tap the thing you want to keep: a plate, a car, a building.');
    } catch (e) { if (id === st.run) say('The background remover couldn’t load. Check your connection, or keep the whole photo.'); }
    paint();
  };
  paint(); if (clear) $('#cutOk').disabled = false; else find();
  cv.onclick = e => { if (clear) return; const r = cv.getBoundingClientRect(); st.taps = [[clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]]; say('Finding it…'); find(); };
  const end = c => { st.run++; d.hidden = true; done(c || null); };
  const add = whole => { const c = vCutOut(src, whole || clear ? null : st.mask, $('#cutEdge').checked); if (!c) return say('Nothing left to keep. Tap the thing you want.'); end(c); };
  $('#cutNo').onclick = () => end(null); $('#cutOk').onclick = () => add(false); if ($('#cutAll')) $('#cutAll').onclick = () => add(true);
  return out;
}
/* the kept part, full size, for the picture in the dialog */
function vCutLayer(src, mask) { const W = src.width, H = src.height, m = canvasOf(W, H), x = m.getContext('2d', { willReadFrequently: true }); x.drawImage(mask, 0, 0, W, H); const b = x.getImageData(0, 0, W, H); for (let i = 0; i < b.data.length; i += 4) b.data[i + 3] = b.data[i]; x.putImageData(b, 0, 0); x.globalCompositeOperation = 'source-in'; x.drawImage(src, 0, 0); return m; }
Object.assign(window.TripEdit, { VART, vArtDraw, vLoopAt, vCutOut }); // handy for testing
