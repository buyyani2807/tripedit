/* ---------- more title looks, for the festival, trend, meme, college and photo dump templates ----------
   Same template field as the looks in titles.js: ttl {k, t, s, f, b}. In t (or s) a "|" starts a new line, message or option.
   Each look draws one frame. g: {ctx, W, H, u (size unit), cx, wide (widest a line may be), o (text, sub, foot), T, S2, lt, dur, up, at}.
   Everything is drawn here with open-licence fonts: no app's own screens, logos or names are copied. */
const lkRows = s => (s || '').split('|').map(x => x.trim()).filter(Boolean);
/* a line of text at x, y */
const lkText = (ctx, s, x, y, font, fs, w, col, al = 'left', opt) => { ctx.save(); ctx.translate(x, y); ctx.textAlign = al; ctx.fillStyle = col; const m = ttlText(ctx, s, font, fs, w, opt); ctx.restore(); return m; };
const LK_B = `800 $px ${FONT_DISPLAY}`, LK_M = `600 $px ${FONT_DISPLAY}`, LK_S = `800 $px ${TF_SERIF}`, LK_P = `400 $px ${TF_POSTER}`, LK_W = `400 $px ${TF_SCRIPT}`;
const lkCard = (ctx, u, x, y, w, h, r, fill) => { ctx.save(); ctlEdge(ctx, u); ctx.fillStyle = fill; rrect(ctx, x, y, w, h, r); ctx.fill(); ctx.restore(); };
/* the same "random" number for the same i on every frame */
const lkRnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const lkGold = (ctx, h) => { const g = ctx.createLinearGradient(0, -h, 0, h * 0.1); g.addColorStop(0, '#fff3bf'); g.addColorStop(0.5, '#ffd15c'); g.addColorStop(1, '#e8961e'); return g; };
const lkDark = (ctx, W, H, a, col = '0,0,0') => { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(0.55, `rgba(${col},${a * 0.6})`); g.addColorStop(1, `rgba(${col},${a})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
/* a greeting in gold, one line under the other, with a small line above it */
function lkGreet({ ctx, H, u, cx, wide, T, S2, up, at }, y0) {
  const ls = lkRows(T), fs = u * (ls.length > 1 ? 0.21 : 0.23), y = H * y0 - (ls.length - 1) * fs * 0.5; ttlSoft(ctx, u, 0.7); ctx.textAlign = 'center';
  if (S2) at(cx, y - fs * 0.95, up(0.1), () => lkText(ctx, S2, 0, 0, LK_M, u * 0.056, wide * 0.8, '#fff', 'center'));
  ls.forEach((s, i) => at(cx, y + i * fs * 1.02, up(0.3 + i * 0.25, 0.7), () => { const z = 1.15 - 0.15 * up(0.3 + i * 0.25, 0.7); ctx.scale(z, z); lkText(ctx, s, 0, 0, LK_S, fs, wide * 0.88, lkGold(ctx, fs * 0.75), 'center'); }));
}
/* an oil lamp with a flame that flickers */
function lkDiya(ctx, x, y, r, t, i) {
  ctx.save(); ctx.translate(x, y); const f = 1 + 0.07 * Math.sin(t * 9 + i * 2.1) + 0.05 * Math.sin(t * 23 + i), g = ctx.createRadialGradient(0, -r * 0.7, 0, 0, -r * 0.7, r * 2.7); g.addColorStop(0, 'rgba(255,176,60,.6)'); g.addColorStop(1, 'rgba(255,150,40,0)'); ctx.fillStyle = g; ctx.fillRect(-r * 2.7, -r * 3.4, r * 5.4, r * 5.4);
  const b = ctx.createLinearGradient(-r, 0, r, 0); b.addColorStop(0, '#7d3013'); b.addColorStop(0.5, '#de7a3e'); b.addColorStop(1, '#8a3514'); ctx.fillStyle = b; ctx.beginPath(); ctx.moveTo(-r, 0); ctx.quadraticCurveTo(-r * 0.75, r * 0.68, 0, r * 0.68); ctx.quadraticCurveTo(r * 0.75, r * 0.68, r, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f3b849'; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.2, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#6b260d'; ctx.beginPath(); ctx.ellipse(0, r * 0.01, r * 0.86, r * 0.13, 0, 0, 7); ctx.fill();
  for (const [h, w, c] of [[1.35 * f, 0.33, '#ffa51f'], [0.85 * f, 0.17, '#fff3c4']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-r * w, -r * 0.1, -r * w * 0.7, -r * h * 0.55, Math.sin(t * 6 + i) * r * 0.05, -r * h); ctx.bezierCurveTo(r * w * 0.7, -r * h * 0.55, r * w, -r * 0.1, 0, 0); ctx.fill(); }
  ctx.restore();
}
/* a string between two points that sags by d: calls f(x, y, k) at n places along it */
const lkString = (x0, x1, y, d, n, f) => { for (let k = 0; k <= n; k++) { const p = k / n; f(x0 + (x1 - x0) * p, y + d * 4 * p * (1 - p), k); } };

const TTL_MORE = {
  /* festival greeting under marigold garlands and mango leaves */
  toran(g) {
    const { ctx, W, H, u, lt, up } = g, dn = (1 - up(0, 0.8)) * -u * 0.5, n = W > H ? 5 : 3, w = W / n, r = u * 0.024, cols = ['#ff8a00', '#ffb300', '#ff6a00']; lkDark(ctx, W, H, 0.5, '40,6,10');
    ctx.save(); ctx.translate(0, dn); const y = u * 0.035;
    for (let s = 0; s < n; s++) lkString(s * w, (s + 1) * w, y, u * 0.15 + Math.sin(lt * 1.6 + s) * u * 0.006, 13, (x, yy, k) => { ctx.fillStyle = cols[k % 3]; for (let p = 0; p < 6; p++) { ctx.beginPath(); ctx.arc(x + Math.cos(p * 1.047) * r * 0.55, yy + Math.sin(p * 1.047) * r * 0.55, r * 0.6, 0, 7); ctx.fill(); } ctx.fillStyle = 'rgba(150,50,0,.4)'; ctx.beginPath(); ctx.arc(x, yy, r * 0.32, 0, 7); ctx.fill(); });
    for (let s = 0; s <= n; s++) { const x = s * w, sw = Math.sin(lt * 1.9 + s * 1.3) * 0.05; ctx.save(); ctx.translate(x, y); ctx.rotate(sw); for (let k = 0; k < 7; k++) { ctx.fillStyle = cols[(k + 1) % 3]; ctx.beginPath(); ctx.arc(0, k * r * 1.75, r * 1.05, 0, 7); ctx.fill(); } ctx.fillStyle = '#2f8f3a'; for (const q of [-0.5, 0, 0.5]) { ctx.save(); ctx.translate(0, r * 12.2); ctx.rotate(q); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-r * 1.1, r * 2.4, 0, r * 5); ctx.quadraticCurveTo(r * 1.1, r * 2.4, 0, 0); ctx.fill(); ctx.restore(); } ctx.restore(); }
    ctx.fillStyle = '#c92a1e'; ctx.fillRect(0, 0, W, u * 0.035); ctx.fillStyle = '#ffd15c'; for (let x = u * 0.03; x < W; x += u * 0.06) { ctx.beginPath(); ctx.arc(x, u * 0.0175, u * 0.008, 0, 7); ctx.fill(); } ctx.restore();
    lkGreet(g, 0.5);
  },
  /* festival greeting over a row of lamps */
  diya(g) { const { ctx, W, H, u, lt, up } = g, n = W > H ? 9 : 5; lkDark(ctx, W, H, 0.55, '30,8,10'); lkGreet(g, 0.42); for (let i = 0; i < n; i++) { const a = up(0.15 * Math.abs(i - (n - 1) / 2), 0.5), r = u * (0.062 + 0.03 * (1 - Math.abs(i - (n - 1) / 2) / (n / 2))); ctx.save(); ctx.globalAlpha *= a; lkDiya(ctx, W * (i + 0.5) / n, H * 0.82 + (1 - a) * u * 0.1 + (i % 2 ? u * 0.035 : 0), r, lt, i); ctx.restore(); } },
  /* clouds of colour powder burst in from the sides, behind fat white letters */
  splash({ ctx, W, H, u, cx, wide, T, S2, up, at, lt }) {
    const cols = ['255,46,120', '255,184,0', '0,186,170', '132,68,245', '255,106,36', '70,196,86']; const c0 = ctx.globalAlpha;
    for (let i = 0; i < 26; i++) { const a = lkRnd(i) * 6.28, p = up(0.02 * i, 0.9), d = (0.18 + 0.42 * lkRnd(i + 50)) * p, x = cx + Math.cos(a) * W * d * 1.15, y = H * 0.46 + Math.sin(a) * H * d * 0.8, r = u * (0.16 + 0.2 * lkRnd(i + 90)) * (0.5 + 0.5 * p) * (1 + 0.03 * Math.sin(lt * 2 + i)), g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${cols[i % 6]},.72)`); g.addColorStop(0.55, `rgba(${cols[i % 6]},.4)`); g.addColorStop(1, `rgba(${cols[i % 6]},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 90; i++) { const a = lkRnd(i + 200) * 6.28, p = up(0.05, 1.2), d = (0.1 + 0.5 * lkRnd(i + 300)) * p; ctx.fillStyle = `rgba(${cols[i % 6]},.95)`; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * W * d * 1.2, H * 0.46 + Math.sin(a) * H * d + lt * u * 0.02, u * (0.003 + 0.008 * lkRnd(i + 400)), 0, 7); ctx.fill(); }
    ctx.globalAlpha = c0; const ls = lkRows(T), fs = u * (ls.length > 1 ? 0.27 : 0.32); ls.forEach((s, i) => at(cx, H * 0.47 + (i - (ls.length - 1) / 2) * fs * 1.08 + fs * 0.35, up(0.2 + i * 0.2, 0.45), () => { const z = 1.4 - 0.4 * up(0.2 + i * 0.2, 0.45); ctx.rotate(-0.045); ctx.scale(z, z); ctlEdge(ctx, u); lkText(ctx, s.toUpperCase(), 0, 0, LK_P, fs, wide * 0.92, '#fff', 'center'); }));
    if (S2) at(cx, H * 0.47 + ls.length * fs * 0.54 + u * 0.12, up(0.7), () => { ctx.rotate(-0.045); ttlSoft(ctx, u, 0.7); lkText(ctx, S2, 0, 0, LK_W, u * 0.095, wide * 0.85, '#fff', 'center'); });
  },
  /* strings of coloured bulbs that light up in turn, and a line signed in the middle */
  lights({ ctx, W, H, u, cx, wide, T, S2, up, at, lt }) {
    const cols = ['255,92,92', '255,210,80', '96,214,140', '100,176,255', '255,130,214']; lkDark(ctx, W, H, 0.55, '6,8,24');
    [[-0.05, 1.05, 0.02, 0.13], [-0.1, 0.62, 0.1, 0.12], [0.42, 1.12, 0.12, 0.1]].forEach(([a, b, y, d], s) => { const n = 9; ctx.strokeStyle = '#0c1a12'; ctx.lineWidth = u * 0.006; ctx.beginPath(); lkString(a * W, b * W, y * H, d * u * 1.6, 24, (x, yy, k) => k ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy)); ctx.stroke(); lkString(a * W, b * W, y * H, d * u * 1.6, n, (x, yy, k) => { const c = cols[(k + s) % 5], on = up(k * 0.06 + s * 0.15, 0.2) * (0.55 + 0.45 * Math.sin(lt * 5 + k * 2.1 + s)), r = u * 0.017, by = yy + r * 1.5; if (on > 0.05) { const g = ctx.createRadialGradient(x, by, 0, x, by, r * 5); g.addColorStop(0, `rgba(${c},${0.75 * on})`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(x - r * 5, by - r * 5, r * 10, r * 10); } ctx.fillStyle = '#1d2b22'; ctx.fillRect(x - r * 0.45, yy, r * 0.9, r * 0.8); ctx.fillStyle = `rgb(${c})`; ctx.beginPath(); ctx.ellipse(x, by, r * 0.8, r * 1.15, 0, 0, 7); ctx.fill(); }); });
    ttlSoft(ctx, u, 0.7); const y = H * 0.54, b = clamp((lt - 0.3) / 0.9, 0, 1), ls = lkRows(T), fs = u * (ls.length > 1 ? 0.2 : 0.22);
    ls.forEach((s, i) => at(cx, y + (i - (ls.length - 1) / 2) * fs * 1.15, 1, () => { ctx.rotate(-0.05); ctx.beginPath(); ctx.rect(-W, -fs * 1.6, W * 0.5 + W * b * 1.1, fs * 2.8); ctx.clip(); lkText(ctx, s, 0, 0, LK_W, fs, wide * 0.9, '#fff', 'center'); }));
    if (S2) at(cx, y + ls.length * fs * 0.6 + u * 0.06, up(1), () => lkText(ctx, S2.toUpperCase(), 0, 0, LK_M, u * 0.044, wide * 0.8, '#ffe08a', 'center', { ls: 0.18 }));
  },
  /* the year rolls over like a counter. s: the old number, t: the new one */
  roll({ ctx, W, H, u, cx, T, S2, o, up, at, lt }) {
    lkDark(ctx, W, H, 0.45); const a = [...S2.padStart(T.length)], b = [...T], fs = u * 0.44, w = fs * 0.52, x0 = cx - w * b.length / 2, y = H * 0.5; ctx.save(); ctx.globalAlpha *= up(0, 0.3); ttlSoft(ctx, u, 0.6);
    b.forEach((c, i) => { const same = a[i] === c, p = same ? 0 : tvOut(clamp((lt - 1.1 - i * 0.08) / 0.7, 0, 1)); ctx.save(); ctx.beginPath(); ctx.rect(x0 + i * w - w * 0.1, y - fs * 0.62, w * 1.2, fs * 1.2); ctx.clip(); const d = (s, k, col) => lkText(ctx, s, x0 + (i + 0.5) * w, y + fs * 0.42 + k * fs * 1.25, LK_P, fs, w * 1.1, col, 'center'); if (p < 1) d(a[i], -p, '#fff'); if (!same && p > 0) d(c, 1 - p, TTL_YEL); ctx.restore(); }); ctx.restore();
    if (o.foot) at(cx, y + fs * 0.85, up(1.7), () => { ttlSoft(ctx, u, 0.7); lkText(ctx, o.foot, 0, 0, LK_B, u * 0.062, W * 0.84, '#fff', 'center'); });
  },
  /* a group chat: each message pops in. "Name: words", and "Me: words" on the right. s: the group's name */
  chat({ ctx, W, H, u, cx, wide, T, S2, dur, up }) {
    const rows = lkRows(T).map(s => { const m = /^([^:]{1,16}):\s*(.+)$/.exec(s); return m ? { who: m[1], t: m[2] } : { who: '', t: s }; }), gap = Math.min(0.75, dur * 0.7 / Math.max(1, rows.length)), fs = u * 0.05, w = wide * 0.9, x0 = cx - w / 2, cols = ['#d9480f', '#0b7285', '#862e9c', '#2b8a3e']; let y = H * (W > H ? 0.14 : 0.2); const names = [];
    ctx.textBaseline = 'alphabetic'; if (S2) { ctx.save(); ctx.globalAlpha *= up(0); ctx.font = LK_B.replace('$', u * 0.046); const tw = Math.min(w * 0.8, ctx.measureText(S2).width); lkCard(ctx, u, cx - tw / 2 - u * 0.045, y - u * 0.06, tw + u * 0.09, u * 0.09, u * 0.045, 'rgba(20,18,30,.82)'); lkText(ctx, S2, cx, y + u * 0.001, LK_B, u * 0.046, w * 0.8, '#fff', 'center'); ctx.restore(); y += u * 0.085; }
    rows.forEach((r, i) => {
      const me = /^me$/i.test(r.who), a = up(0.25 + i * gap, 0.28); if (a <= 0) return; if (r.who && !me && !names.includes(r.who)) names.push(r.who);
      ctx.font = LK_M.replace('$', fs); const head = r.who && !me, words = r.t.split(' '), lines = ['']; for (const q of words) { const n = lines.length - 1, s = lines[n] ? lines[n] + ' ' + q : q; if (ctx.measureText(s).width > w * 0.74 && lines[n]) lines.push(q); else lines[n] = s; }
      const tw = Math.min(w * 0.78, Math.max(...lines.map(s => ctx.measureText(s).width), head ? u * 0.2 : 0)), bw = tw + u * 0.075, bh = lines.length * fs * 1.28 + u * (head ? 0.092 : 0.046), x = me ? x0 + w - bw : x0;
      ctx.save(); ctx.globalAlpha *= a; ctx.translate(me ? x + bw : x, y + bh); ctx.scale(0.75 + 0.25 * a, 0.75 + 0.25 * a); ctx.translate(-(me ? x + bw : x), -y - bh); lkCard(ctx, u, x, y, bw, bh, u * 0.038, me ? '#cfe6ff' : '#ffffff');
      if (head) lkText(ctx, r.who, x + u * 0.037, y + u * 0.056, LK_B, u * 0.037, tw, cols[names.indexOf(r.who) % 4]); lines.forEach((s, k) => lkText(ctx, s, x + u * 0.037, y + u * (head ? 0.07 : 0.022) + fs * (0.95 + k * 1.28), LK_M, fs, tw, '#17151f')); ctx.restore(); y += bh + u * 0.026;
    });
  },
  /* phone alerts that drop in one by one. t: "App: words | ...", s: the line above them */
  notif({ ctx, W, H, u, cx, wide, T, S2, o, dur, up, at }) {
    const rows = lkRows(T), w = wide * 0.9, h = u * 0.165, x = cx - w / 2, gap = Math.min(0.8, dur * 0.65 / Math.max(1, rows.length)), y0 = H * (W > H ? 0.36 : 0.36), cols = ['#ff5c7a', '#ffb020', '#22b8a6', '#7a5cff']; lkDark(ctx, W, H, 0.42);
    ttlSoft(ctx, u, 0.5); if (o.foot) at(cx, y0 - u * 0.25, up(0), () => lkText(ctx, o.foot, 0, 0, LK_M, u * 0.048, w, 'rgba(255,255,255,.9)', 'center')); at(cx, y0 - u * 0.065, up(0), () => lkText(ctx, S2, 0, 0, `300 $px ${FONT_DISPLAY}`, u * 0.19, w, '#fff', 'center')); ctx.shadowColor = 'transparent';
    rows.forEach((s, i) => { const a = up(0.35 + i * gap, 0.4); if (a <= 0) return; const [, app, words] = /^([^:]{1,18}):\s*(.+)$/.exec(s) || [0, '', s], y = y0 + i * (h + u * 0.024) - (1 - a) * u * 0.12; ctx.save(); ctx.globalAlpha *= a; lkCard(ctx, u, x, y, w, h, u * 0.042, 'rgba(250,248,255,.94)'); ctx.fillStyle = cols[i % 4]; rrect(ctx, x + u * 0.032, y + h / 2 - u * 0.044, u * 0.088, u * 0.088, u * 0.022); ctx.fill(); lkText(ctx, app.slice(0, 1).toUpperCase(), x + u * 0.076, y + h / 2 + u * 0.021, LK_B, u * 0.058, u * 0.08, '#fff', 'center'); lkText(ctx, app, x + u * 0.147, y + u * 0.066, LK_B, u * 0.039, w * 0.5, '#5b5868'); lkText(ctx, 'now', x + w - u * 0.035, y + u * 0.064, LK_M, u * 0.032, u * 0.1, '#8d8a99', 'right'); lkText(ctx, words, x + u * 0.147, y + u * 0.123, LK_M, u * 0.047, w - u * 0.185, '#17151f'); ctx.restore(); });
  },
  /* a loading bar that sticks at 99%, then finishes. s: the line once it is done */
  load({ ctx, W, H, u, cx, wide, T, S2, dur, up, at, lt }) {
    const p = clamp(lt / (dur * 0.72), 0, 1), v = p < 0.6 ? p / 0.6 * 0.99 : p < 1 ? 0.99 : 1, w = wide * 0.76, h = u * 0.062, x = cx - w / 2, y = H * 0.5; lkDark(ctx, W, H, 0.45); ttlSoft(ctx, u, 0.5);
    at(cx, y - u * 0.075, up(0), () => lkText(ctx, v < 1 ? T + '.'.repeat(1 + Math.floor(lt * 3) % 3) : S2 || T, 0, 0, LK_B, u * 0.085, wide * 0.86, v < 1 ? '#fff' : TTL_YEL, 'center')); ctx.shadowColor = 'transparent';
    ctx.save(); ctx.globalAlpha *= up(0); ctx.strokeStyle = '#fff'; ctx.lineWidth = u * 0.007; rrect(ctx, x, y, w, h, h / 2); ctx.stroke(); const q = u * 0.012, g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#ff9f43'); g.addColorStop(0.5, '#ff4f7b'); g.addColorStop(1, '#8b5cf6'); ctx.fillStyle = g; rrect(ctx, x + q, y + q, Math.max(h - q * 2, (w - q * 2) * v), h - q * 2, h / 2 - q); ctx.fill(); lkText(ctx, Math.round(v * 100) + '%', cx, y + h + u * 0.085, LK_B, u * 0.064, w, '#fff', 'center'); ctx.restore();
  },
  /* a poll whose bars fill up. s: "Option 92 | Option 8" */
  poll({ ctx, H, u, cx, wide, T, S2, up, lt }) {
    const op = lkRows(S2).map(s => { const m = /^(.*?)\s+(\d{1,3})$/.exec(s); return m ? [m[1], +m[2]] : [s, 50]; }), w = wide * 0.84, x = cx - w / 2, bh = u * 0.115, h = u * 0.2 + op.length * (bh + u * 0.024), y = H * 0.36, win = Math.max(...op.map(q => q[1])), k = tvOut(clamp((lt - 0.9) / 1.1, 0, 1)); ctx.save(); ctx.globalAlpha *= up(0, 0.4); ctx.translate(0, (1 - up(0, 0.4)) * u * 0.12); lkCard(ctx, u, x, y, w, h, u * 0.05, '#fff'); lkText(ctx, T, cx, y + u * 0.112, LK_B, u * 0.062, w - u * 0.09, '#17151f', 'center');
    op.forEach(([s, n], i) => { const yy = y + u * 0.165 + i * (bh + u * 0.024), bw = w - u * 0.09, bx = x + u * 0.045, big = n === win; ctx.save(); rrect(ctx, bx, yy, bw, bh, u * 0.03); ctx.clip(); ctx.fillStyle = '#f0edf6'; ctx.fillRect(bx, yy, bw, bh); if (big) { const g = ctx.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#ff9f43'); g.addColorStop(1, '#ff4f7b'); ctx.fillStyle = g; } else ctx.fillStyle = '#cfc8de'; ctx.fillRect(bx, yy, bw * n / 100 * k, bh); ctx.restore(); lkText(ctx, s, bx + u * 0.035, yy + bh * 0.63, LK_B, u * 0.05, bw * 0.68, '#17151f'); if (k > 0) lkText(ctx, Math.round(n * k) + '%', bx + bw - u * 0.03, yy + bh * 0.63, LK_B, u * 0.05, bw * 0.25, '#17151f', 'right'); }); ctx.restore();
  },
  /* one label on each part of a split screen: "Vision board | Reality" */
  labels({ ctx, H, u, cx, wide, T, up }) {
    const ls = lkRows(T), n = Math.max(1, ls.length); ls.forEach((s, i) => { const a = up(0.15 + i * 0.35, 0.4); if (a <= 0) return; ctx.save(); ctx.globalAlpha *= Math.min(1, a * 1.5); ctx.translate(cx, H * (i + 0.5) / n); const z = 1.35 - 0.35 * a; ctx.scale(z, z); ctx.rotate((i % 2 ? 1 : -1) * 0.022); const m = lkText(ctx, s, 0, 0, LK_B, u * 0.07, wide * 0.8, '#000', 'center', { fill: false }); lkCard(ctx, u, -m.w / 2 - u * 0.04, -u * 0.06, m.w + u * 0.08, u * 0.12, u * 0.022, i % 2 ? TTL_YEL : '#fff'); lkText(ctx, s, 0, u * 0.025, LK_B, m.fs, wide * 0.8, '#17151f', 'center'); ctx.restore(); });
  },
  /* a magazine cover: masthead, cover lines down the side, issue line and a bar code. s: cover lines */
  mag({ ctx, W, H, u, cx, T, S2, o, up, at }) {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(0.3, 'rgba(0,0,0,0)'); g.addColorStop(0.6, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.65)'); ctx.save(); ctx.globalAlpha *= up(0); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
    const m = Math.max(u * 0.06, (W - H) * 0.2), a = up(0.05, 0.7), top = H * (H > W ? 0.075 : 0.05), fs = ttlText(ctx, T.toUpperCase(), LK_S, u * 0.4, W - m * 2, { sx: 0.82, fill: false }).fs, base = top + fs * 0.74;
    at(cx, base - (1 - a) * u * 0.1, a, () => lkText(ctx, T.toUpperCase(), 0, 0, LK_S, fs, W - m * 2, '#fff', 'center', { sx: 0.82 })); at(m, base + u * 0.065, up(0.5), () => lkText(ctx, o.foot || '', 0, 0, LK_M, u * 0.034, W * 0.6, '#fff', 'left', { ls: 0.08 }));
    const ls = lkRows(S2), y0 = H * 0.9 - (ls.length - 1) * u * 0.092; ttlSoft(ctx, u, 0.6); ls.forEach((s, i) => at(m - (1 - up(0.7 + i * 0.25)) * u * 0.08, y0 + i * u * 0.092, up(0.7 + i * 0.25), () => lkText(ctx, s, 0, 0, i ? LK_M : LK_S, u * (i ? 0.052 : 0.09), W * 0.66, i ? '#fff' : TTL_YEL))); ctx.shadowColor = 'transparent';
    at(W - m - u * 0.17, H * 0.9 - u * 0.1, up(1.2), () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, u * 0.17, u * 0.11); ctx.fillStyle = '#111'; for (let i = 0, x = u * 0.012; x < u * 0.155; i++) { const w = u * (0.002 + 0.005 * lkRnd(i)); ctx.fillRect(x, u * 0.01, w, u * 0.09); x += w + u * (0.002 + 0.004 * lkRnd(i + 40)); } });
  },
  /* a page from a ruled notebook: a heading, then a list that is ticked off. s: the list */
  notebook({ ctx, H, u, cx, wide, T, S2, o, dur, up, lt }) {
    const ls = lkRows(S2), lh = u * 0.098, w = wide * 0.8, h = u * 0.27 + ls.length * lh, x = -w / 2, y = -h / 2, a = up(0, 0.5), gap = Math.min(0.6, dur * 0.6 / Math.max(1, ls.length)); ctx.save(); ctx.translate(cx, H * 0.47 + (1 - a) * u * 0.3); ctx.rotate(-0.03 * a); ctx.globalAlpha *= a; lkCard(ctx, u, x, y, w, h, u * 0.012, '#fffdf3');
    ctx.strokeStyle = 'rgba(70,120,200,.3)'; ctx.lineWidth = u * 0.003; for (let yy = y + u * 0.185; yy < y + h - u * 0.02; yy += lh) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke(); } ctx.strokeStyle = 'rgba(224,60,80,.55)'; ctx.beginPath(); ctx.moveTo(x + u * 0.1, y); ctx.lineTo(x + u * 0.1, y + h); ctx.stroke(); ctx.fillStyle = 'rgba(30,20,40,.55)'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x + u * 0.045, y + h * (0.2 + 0.3 * k), u * 0.012, 0, 7); ctx.fill(); }
    lkText(ctx, T, x + u * 0.125, y + u * 0.145, LK_W, u * 0.105, w - u * 0.17, '#1d2f7a'); if (o.foot) lkText(ctx, o.foot, x + w - u * 0.03, y + u * 0.04, LK_M, u * 0.028, w * 0.5, '#8d8a99', 'right');
    ls.forEach((s, i) => { const yy = y + u * 0.185 + (i + 1) * lh, k = clamp((lt - 0.7 - i * gap) / 0.3, 0, 1), b = u * 0.04, bx = x + u * 0.13, by = yy - u * 0.06; ctx.strokeStyle = '#4a4658'; ctx.lineWidth = u * 0.005; ctx.strokeRect(bx, by, b, b); lkText(ctx, s, bx + u * 0.065, yy - u * 0.024, LK_M, u * 0.05, w - u * 0.24, '#26232f'); if (k > 0) { ctx.strokeStyle = '#e0325a'; ctx.lineWidth = u * 0.011; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx + b * 0.12, by + b * 0.5); ctx.lineTo(bx + b * (0.12 + 0.33 * Math.min(1, k * 2)), by + b * (0.5 + 0.35 * Math.min(1, k * 2))); if (k > 0.5) ctx.lineTo(bx + b * (0.45 + 0.8 * (k - 0.5) * 2), by + b * (0.85 - 1.15 * (k - 0.5) * 2)); ctx.stroke(); } }); ctx.restore();
  },
  /* a pass on a lanyard. The reel plays through the photo window. t: heading, s: "Name | Label: value | ..." */
  idcard({ ctx, W, H, u, cx, wide, T, S2, o, up, lt }) {
    const a = up(0, 0.7), w = Math.min(wide * 0.72, H * 0.5), h = w * 1.42, top = H * 0.5 - h * 0.46, rows = lkRows(S2), sw = Math.sin(lt * 1.7) * 0.022 * (1 + 2 * Math.exp(-lt * 1.5)); lkDark(ctx, W, H, 0.35); ctx.save(); ctx.translate(cx, -u * 0.05 - (1 - a) * H); ctx.rotate(sw); const y = top + u * 0.05, x = -w / 2;
    ctx.fillStyle = '#5b2be0'; ctx.beginPath(); ctx.moveTo(-w * 0.2, 0); ctx.lineTo(-w * 0.09, 0); ctx.lineTo(w * 0.03, y - u * 0.03); ctx.lineTo(-w * 0.03, y - u * 0.03); ctx.fill(); ctx.fillStyle = '#7446ff'; ctx.beginPath(); ctx.moveTo(w * 0.2, 0); ctx.lineTo(w * 0.09, 0); ctx.lineTo(-w * 0.03, y - u * 0.03); ctx.lineTo(w * 0.03, y - u * 0.03); ctx.fill(); ctx.fillStyle = '#b9b4c6'; rrect(ctx, -w * 0.045, y - u * 0.045, w * 0.09, u * 0.075, u * 0.012); ctx.fill();
    const px = w * 0.13, py = y + h * 0.2, pw = w * 0.74, ph = h * 0.44, r = u * 0.045; ctx.save(); ctx.beginPath(); ctx.rect(-W * 2, -H, W * 4, H * 4); ctx.rect(x + px, py, pw, ph); ctx.clip('evenodd'); lkCard(ctx, u, x, y, w, h, r, '#fff'); const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#5b2be0'); g.addColorStop(1, '#ff4f7b'); ctx.fillStyle = g; ctx.save(); rrect(ctx, x, y, w, h, r); ctx.clip(); ctx.fillRect(x, y, w, h * 0.16); ctx.fillRect(x, y + h * 0.965, w, h * 0.04); ctx.restore(); ctx.restore(); ctx.strokeStyle = '#e4e0ee'; ctx.lineWidth = u * 0.008; ctx.strokeRect(x + px, py, pw, ph);
    lkText(ctx, T.toUpperCase(), 0, y + h * 0.108, LK_B, w * 0.085, w * 0.86, '#fff', 'center', { ls: 0.05 }); rows.forEach((s, i) => lkText(ctx, s, 0, y + h * (i ? 0.755 + i * 0.062 : 0.745), i ? LK_M : LK_B, w * (i ? 0.055 : 0.095), w * 0.86, i ? '#5b5868' : '#17151f', 'center')); ctx.restore();
  },
  /* a question card, then an answer line under it. s: who asked */
  ask({ ctx, H, u, cx, wide, T, S2, o, up }) {
    const w = wide * 0.8, x = cx - w / 2, fs = u * 0.075, a = up(0, 0.45); ctx.save(); ctx.globalAlpha *= a; ctx.font = LK_B.replace('$', fs); const lines = ['']; for (const q of T.split(' ')) { const n = lines.length - 1, s = lines[n] ? lines[n] + ' ' + q : q; if (lines[n] && ctx.measureText(s).width > w - u * 0.12) lines.push(q); else lines[n] = s; }
    const bh = lines.length * fs * 1.25 + u * 0.1, y = H * 0.3; ctx.translate(cx, y); ctx.rotate(-0.025 * a); ctx.scale(0.8 + 0.2 * a, 0.8 + 0.2 * a); ctx.translate(-cx, -y); lkCard(ctx, u, x, y, w, bh + u * 0.105, u * 0.05, '#fff'); ctx.save(); rrect(ctx, x, y, w, bh + u * 0.105, u * 0.05); ctx.clip(); const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#ff9f43'); g.addColorStop(0.5, '#ff4f7b'); g.addColorStop(1, '#8b5cf6'); ctx.fillStyle = g; ctx.fillRect(x, y, w, u * 0.105); ctx.restore();
    lkText(ctx, S2 || '?', cx, y + u * 0.07, LK_B, u * 0.047, w * 0.85, '#fff', 'center'); lines.forEach((s, i) => lkText(ctx, s, cx, y + u * 0.15 + fs * (0.8 + i * 1.25), LK_B, fs, w - u * 0.1, '#17151f', 'center')); ctx.restore(); if (o.foot) lkText(ctx, o.foot, cx, y + bh + u * 0.2, LK_M, u * 0.045, w, '#fff', 'center');
  },
  /* a talking sound wave under the line being discussed. s: the show's name */
  wave({ ctx, W, H, u, cx, wide, T, S2, up, at, lt }) {
    const y = H * 0.66, w = wide * 0.8, n = 34; ctx.save(); ctx.globalAlpha *= up(0); ttlShade(ctx, W, H, y, u * 0.55, 0.6); ctx.restore(); ttlSoft(ctx, u, 0.6);
    at(cx - w / 2, y - u * 0.17, up(0.1), () => { ctx.fillStyle = '#ff4f7b'; ctx.beginPath(); ctx.arc(u * 0.014, -u * 0.015, u * 0.014, 0, 7); ctx.fill(); lkText(ctx, S2, u * 0.045, 0, LK_M, u * 0.042, w * 0.8, '#fff'); }); at(cx - w / 2, y - u * 0.06, up(0.25), () => lkText(ctx, T, 0, 0, LK_B, u * 0.085, w, '#fff')); ctx.shadowColor = 'transparent';
    ctx.save(); ctx.globalAlpha *= up(0.35); const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0); g.addColorStop(0, '#ff9f43'); g.addColorStop(0.5, '#ff4f7b'); g.addColorStop(1, '#8b5cf6'); ctx.fillStyle = g; for (let i = 0; i < n; i++) { const v = 0.18 + 0.82 * Math.abs(Math.sin(lt * (3 + lkRnd(i) * 5) + i * 1.9) * Math.sin(lt * 1.3 + i * 0.35)), h = u * 0.13 * v, bw = w / n * 0.55; rrect(ctx, cx - w / 2 + (i + 0.2) * w / n, y + u * 0.08 - h / 2, bw, h, bw / 2); ctx.fill(); } ctx.restore();
  },
  /* a rating card: the stars fill one by one. s: the score out of 5 */
  stars({ ctx, H, u, cx, wide, T, S2, o, up, lt }) {
    const v = clamp(parseFloat(S2) || 0, 0, 5), k = v * tvOut(clamp((lt - 0.5) / 1.4, 0, 1)), w = wide * 0.8, h = u * (o.foot ? 0.5 : 0.42), x = cx - w / 2, y = H * 0.36, a = up(0, 0.4); ctx.save(); ctx.globalAlpha *= a; ctx.translate(0, (1 - a) * u * 0.12); lkCard(ctx, u, x, y, w, h, u * 0.05, '#fff'); lkText(ctx, T, cx, y + u * 0.12, LK_B, u * 0.075, w * 0.86, '#17151f', 'center');
    const r = u * 0.05, star = X => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const q = i * Math.PI / 5 - Math.PI / 2, R = i % 2 ? r * 0.45 : r; ctx.lineTo(X + Math.cos(q) * R, y + u * 0.21 + Math.sin(q) * R); } ctx.closePath(); }; for (let i = 0; i < 5; i++) { const X = cx + (i - 2) * u * 0.115, f = clamp(k - i, 0, 1); star(X); ctx.fillStyle = '#e8e3f0'; ctx.fill(); if (f > 0) { ctx.save(); star(X); ctx.clip(); ctx.fillStyle = '#ffb020'; ctx.fillRect(X - r, y, r * 2 * f, h); ctx.restore(); } }
    lkText(ctx, `${k.toFixed(1)} / 5`, cx, y + u * 0.355, LK_B, u * 0.07, w * 0.6, '#17151f', 'center'); if (o.foot) lkText(ctx, o.foot, cx, y + u * 0.44, LK_M, u * 0.045, w * 0.86, '#5b5868', 'center'); ctx.restore();
  },
  /* a name strap that slides in at the bottom left, as on TV */
  strap({ ctx, W, H, u, wide, T, S2, up }) {
    const m = Math.max(u * 0.06, (W - H) * 0.12), y = H * (H > W ? 0.66 : 0.7), a = up(0.2, 0.5), b = up(0.45, 0.5), w1 = lkText(ctx, T, 0, 0, LK_B, u * 0.085, wide * 0.76, '#000', 'left', { fill: false }), w2 = lkText(ctx, S2, 0, 0, LK_M, u * 0.047, wide * 0.72, '#000', 'left', { fill: false }); ctx.save(); ctx.beginPath(); ctx.rect(m, 0, W, H); ctx.clip();
    const X = m - (1 - a) * w1.w * 1.4, g = ctx.createLinearGradient(m, 0, m + w1.w, 0); g.addColorStop(0, '#ff9f43'); g.addColorStop(1, '#ff4f7b'); ctx.fillStyle = g; ctx.fillRect(X, y, w1.w + u * 0.09, u * 0.13); lkText(ctx, T, X + u * 0.045, y + u * 0.093, LK_B, w1.fs, wide, '#fff'); if (S2) { const Y = m - (1 - b) * w2.w * 1.4; ctx.fillStyle = 'rgba(18,16,26,.88)'; ctx.fillRect(Y, y + u * 0.13, w2.w + u * 0.09, u * 0.085); lkText(ctx, S2, Y + u * 0.045, y + u * 0.188, LK_M, w2.fs, wide, '#fff'); } ctx.restore();
  },
};
Object.assign(TTL_USES, { ask: [], wave: [], stars: [], strap: [],  toran: ['film'], diya: ['film'], splash: ['poster', 'script'], lights: ['script'], roll: ['poster'], chat: [], notif: [], load: [], poll: [], labels: [], mag: ['film'], notebook: ['script'], idcard: [] });
