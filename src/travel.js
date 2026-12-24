/* ---------- travel templates: the parts that make them about this trip ----------
   Travel templates (pack 'travel' in functions/_lib/templates.js) fill their words from the photos themselves: the day of the
   trip, the clock time and the place come from each photo's own date and location, read on the phone. They can also open with a
   drawn scene (an aeroplane window, a boarding pass, a route map) and stamp each new place. Everything is drawn here on the
   canvas, with no artwork files, and is shared by Reel Studio (as layers that can be edited or deleted) and Trip highlights. */

/* {day} "Day 2", {clock} "6:10 AM", {date} "20 Nov 2026", {spot} "Munnar", for one shot. A photo with no saved date or location
   leaves its part out; when nothing is known the whole line is dropped, so a reel never shows a made-up day or place.
   info: {t: when it was taken (wall clock as UTC) or null, day0: first day of the trip in ms, spot: place name or ''} */
const TV_TOKEN = /\{(day|clock|date|spot)\}/g;
const tvDay = ms => Date.parse(dayKeyOf(ms) + 'T00:00:00Z');
const tvDate = ms => { const d = new Date(ms); return `${d.getUTCDate()} ${MONTHS3[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
function tvFill(s, info) {
  if (!s || !/\{(day|clock|date|spot)\}/.test(s)) return s || '';
  let got = 0; const v = { day: '', clock: '', date: '', spot: info.spot || '' };
  if (info.t) { const n = Math.round((tvDay(info.t) - info.day0) / 864e5) + 1; v.day = n >= 1 && n <= 60 ? `Day ${n}` : ''; v.clock = fmtTime(info.t); v.date = tvDate(info.t); }
  const out = s.replace(TV_TOKEN, (_, k) => { if (v[k]) got++; return v[k]; });
  return got ? out.replace(/\s+/g, ' ').replace(/^(\s*·\s*)+|(\s*·\s*)+$/g, '').replace(/·\s*·/g, '·').trim() : '';
}
/* "20 – 23 Nov 2026" for the boarding pass */
function tvRange(ts) {
  if (!ts.length) return ''; const a = tvDay(Math.min(...ts)), b = tvDay(Math.max(...ts)); if (a === b) return tvDate(a);
  const A = new Date(a), B = new Date(b), y = A.getUTCFullYear() === B.getUTCFullYear(), m = y && A.getUTCMonth() === B.getUTCMonth();
  return `${A.getUTCDate()}${m ? '' : ' ' + MONTHS3[A.getUTCMonth()]}${y ? '' : ' ' + A.getUTCFullYear()} – ${tvDate(b)}`;
}
/* {days} in a hook: "4 days", "one day", or "a few days" when the photos have no dates */
const tvDaysText = ts => { const n = tvDays(ts); return n > 1 && n <= 60 ? `${n} days` : n === 1 ? 'one day' : 'a few days'; };
const tvDays = ts => ts.length ? Math.round((tvDay(Math.max(...ts)) - tvDay(Math.min(...ts))) / 864e5) + 1 : 0;

/* ---------- Reel Studio: what its clips know ---------- */
const vSpot = c => c && c.lat != null && c.lon != null ? placeAt(c.lat, c.lon)?.name || '' : '';
const vDated = () => V.clips.filter(c => c.status === 'done' && c.dated).map(c => c.time);
function vShotInfo(c) { const ts = vDated(); return { t: c?.dated ? c.time : null, day0: ts.length ? tvDay(Math.min(...ts)) : 0, spot: vSpot(c) }; }
/* the place most of the clips were shot in */
function vMainSpot() { const n = new Map(); for (const c of V.clips) { const s = c.status === 'done' && vSpot(c); if (s) n.set(s, (n.get(s) || 0) + 1); } return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || ''; }
/* the stops for the map, in the order visited, rounded to about 10 km like the trip map (tripmap.js) */
function vSpotRoute() {
  const out = [];
  for (const c of V.clips.filter(c => c.status === 'done' && c.lat != null).sort((a, b) => a.time - b.time)) {
    const name = vSpot(c); if (!name || out.some(r => r.name === name)) continue;
    out.push({ name, lat: Math.round(c.lat * 10) / 10, lon: Math.round(c.lon * 10) / 10, ids: [] });
  }
  return out.slice(0, 8);
}
/* shots in the order they were taken, spread over the whole trip: the slots are the template's beats. With more photos than
   slots, the trip is cut into equal stretches and the best shot of each is used; with fewer, a shot holds for several slots */
function vTimeShots(roll, slots, beat) {
  const firsts = roll.filter(c => c.wins?.length).map(c => ({ c, w: c.wins[0] })), at = x => x.c.time + x.w.t * 1000, byTime = (a, b) => at(a) - at(b);
  let pick = firsts.sort(byTime); const n = slots.length;
  if (pick.length > n) pick = Array.from({ length: n }, (_, k) => pick.slice(Math.floor(k * firsts.length / n), Math.floor((k + 1) * firsts.length / n)).sort((a, b) => b.w.score - a.w.score)[0]);
  else if (pick.length < n) { // other good moments of the videos
    const more = roll.filter(c => c.kind === 'video').flatMap(c => c.wins.slice(1).map(w => ({ c, w }))).sort((a, b) => b.w.score - a.w.score);
    for (const x of more) { if (pick.length >= n) break; if (pick.every(p => p.c !== x.c || Math.abs(p.w.t - x.w.t) > 2.5)) pick.push(x); }
    pick.sort(byTime);
  }
  const per = n / pick.length;
  return pick.map(({ c, w }, k) => {
    const run = slots.slice(Math.floor(k * per), Math.max(Math.floor(k * per) + 1, Math.floor((k + 1) * per))), e = run[0], still = c.kind === 'photo';
    let d = run.reduce((s, x) => s + x.b, 0) * beat, sp = still ? 1 : e.sp || 1;
    if (!still) { if (c.dur < d * sp) sp = Math.max(0.5, c.dur / d); while (c.dur < d * sp - 0.02 && d > beat * 0.5) d = Math.max(beat * 0.5, d - beat * 0.5); } // a short clip slows a little, then gives up half-beats
    return { e, r: { clip: c.id, in: still ? 0 : clamp(w.t - d * sp / 2, 0, Math.max(0, c.dur - d * sp)), dur: still ? d : d * sp, still }, sp };
  });
}
/* the drawn layers of a travel template: opening scene, film bars and place stamps. add(layer) puts one on the timeline */
function vTravelLayers(t, plan, env, add) {
  const T = plan.total, ts = env.ts;
  if (t.bars) add({ scn: 'bars', text: 'Film bars', t0: 0, t1: T + 0.01 });
  if (t.open) {
    const t1 = Math.min((plan.off > 0.05 ? plan.off : 0) + t.open.b * plan.beat, T * 0.5), route = t.open.k === 'map' ? env.route() : null, dest = env.fill('{place}');
    const k = t.open.k === 'map' && !route.length ? 'pass' : t.open.k; // no locations in these photos: a boarding pass instead of an empty map
    if (t1 > 0.8) add({ scn: k, text: k === 'map' ? env.fill(t.open.t || '') || 'Our route' : k === 'pass' ? dest || 'Somewhere new' : env.fill(t.open.t || '') || 'Here we go', t0: 0, t1, date: tvRange(ts), days: tvDays(ts), n: env.n, ...(k === 'map' ? { route } : {}) });
  }
  if (t.mark === 'stamp') {
    let last = null, n = 0;
    for (const s of plan.segs) {
      const i = env.info(s), name = i.spot || tvFill('{day}', i); if (!name || name === last || n >= 8) continue; last = name;
      add({ scn: 'stamp', text: name, date: i.t ? tvDate(i.t) : '', t0: s.start, t1: Math.min(T, s.start + Math.max(1.8, Math.min(s.dur, 2.6))), x: n % 2 ? 0.3 : 0.7, y: 0.3, rot: n % 2 ? -11 : 9, ink: n % 3 }); n++;
    }
  }
}

/* ---------- drawing ---------- */
const tvOut = p => 1 - (1 - p) ** 3, tvIn = p => p * p * p;
/* the largest size, up to fs, at which text fits w */
function tvFit(ctx, text, w, fs, wt, fam) { ctx.font = `${wt} ${fs}px ${fam}`; const m = ctx.measureText(text).width; if (m > w) ctx.font = `${wt} ${fs * w / m}px ${fam}`; }
/* one frame of a scene, lt seconds into dur. o: {text, date, days, n, route, ink} */
function tvScene(ctx, W, H, k, o, lt, dur, cache) {
  if (k === 'window') tvWindow(ctx, W, H, o, lt, dur);
  else if (k === 'pass') tvPass(ctx, W, H, o, lt, dur);
  else if (k === 'bars') { const h = Math.round(H * (W > H ? 0.1 : 0.12) * tvOut(clamp(lt / 0.7, 0, 1))); ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, h); ctx.fillRect(0, H - h, W, h); ctx.restore(); }
  else if (k === 'map' && o.route?.length) {
    const key = `${W}x${H}:${o.route.map(r => r.name).join()}`; if (cache.key !== key) { freeCanvas(cache.map?.fg); cache.map = mapPrep(W, H, o.route); cache.key = key; }
    ctx.save(); mapFrame(ctx, W, H, cache.map, lt, dur); const u = Math.min(W, H); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; tvFit(ctx, o.text, W * 0.84, u * 0.085, 800, FONT_DISPLAY);
    ctx.globalAlpha = clamp((lt - 0.2) / 0.4, 0, 1); ctx.lineJoin = 'round'; ctx.lineWidth = u * 0.016; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.fillStyle = '#16324a'; const y = H * (H > W ? 0.77 : 0.86); ctx.strokeText(o.text, W / 2, y); ctx.fillText(o.text, W / 2, y); ctx.restore();
  }
}
/* the view from a window seat: the blind slides up on the first shot, then the camera flies out through the window */
function tvWindow(ctx, W, H, o, lt, dur) {
  const u = Math.min(W, H), wh = Math.min(u * 0.86, H * 0.62), ww = wh * 0.7, cx = W / 2, cy = H * (H > W ? 0.44 : 0.46), r = ww * 0.46;
  const go = clamp((lt - dur * 0.66) / (dur * 0.34), 0, 1), z = 1 + 7 * tvIn(go), blind = 1 - tvOut(clamp((lt - 0.25) / Math.min(1, dur * 0.35), 0, 1)) * 0.94, sway = Math.sin(lt * 5) * u * 0.0016 * (1 - go);
  if (go >= 1) return;
  ctx.save(); ctx.translate(cx, cy + sway); ctx.scale(z, z); ctx.translate(-cx, -cy);
  const ring = g => rrect(ctx, cx - ww / 2 - g, cy - wh / 2 - g, ww + g * 2, wh + g * 2, r + g);
  // the blind, inside the window only
  if (blind > 0.02) { ctx.save(); ring(0); ctx.clip(); const bh = wh * blind, g = ctx.createLinearGradient(0, cy - wh / 2, 0, cy - wh / 2 + bh); g.addColorStop(0, '#d9d4ca'); g.addColorStop(1, '#efebe3'); ctx.fillStyle = g; ctx.fillRect(cx - ww / 2, cy - wh / 2, ww, bh); ctx.fillStyle = '#c4beb2'; ctx.fillRect(cx - ww * 0.16, cy - wh / 2 + bh - u * 0.028, ww * 0.32, u * 0.01); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(cx - ww / 2, cy - wh / 2 + bh, ww, u * 0.012); ctx.restore(); }
  // the cabin wall with the window cut out of it
  const wall = ctx.createLinearGradient(0, 0, W, H); wall.addColorStop(0, '#f1eee8'); wall.addColorStop(0.55, '#dcd7ce'); wall.addColorStop(1, '#bfb8ac');
  const p = new Path2D(), X = cx - ww / 2, Y = cy - wh / 2; p.rect(-W, -H, W * 3, H * 3);
  p.moveTo(X + r, Y); p.arcTo(X + ww, Y, X + ww, Y + wh, r); p.arcTo(X + ww, Y + wh, X, Y + wh, r); p.arcTo(X, Y + wh, X, Y, r); p.arcTo(X, Y, X + ww, Y, r); p.closePath();
  ctx.fillStyle = wall; ctx.fill(p, 'evenodd');
  // the frame: soft steps in the plastic, and a shadow at the glass
  for (const [g, w, c] of [[u * 0.075, u * 0.012, 'rgba(255,255,255,.75)'], [u * 0.066, u * 0.006, 'rgba(90,80,65,.22)'], [u * 0.036, u * 0.072, 'rgba(255,255,255,.35)'], [u * 0.012, u * 0.024, 'rgba(110,100,85,.35)'], [u * 0.002, u * 0.008, 'rgba(40,34,26,.55)']]) { ring(g); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); }
  ctx.restore();
  const a = clamp((lt - 0.3) / 0.35, 0, 1) * (1 - clamp(go * 4, 0, 1)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#3b3833'; tvFit(ctx, o.text, W * 0.84, u * 0.078, 800, FONT_DISPLAY); ctx.fillText(o.text, cx, Math.min(H * 0.95, cy + wh / 2 + u * (H > W ? 0.24 : 0.14))); ctx.restore();
}
/* a boarding pass drops in over the first shot, then the stub tears off */
function tvPass(ctx, W, H, o, lt, dur) {
  const u = Math.min(W, H), k = Math.min(1, H * 0.9 / (u * 1.12)), cw = u * 0.82 * k, ch = u * 0.74 * k, sh = u * 0.32 * k, R = u * 0.035 * k, cx = W / 2, top = H * (H > W ? 0.45 : 0.5) - (ch + sh) / 2;
  const inp = tvOut(clamp(lt / 0.5, 0, 1)), out = clamp((lt - (dur - 0.75)) / 0.75, 0, 1), tear = tvOut(clamp(out / 0.45, 0, 1)), fly = tvIn(clamp((out - 0.3) / 0.7, 0, 1));
  ctx.save(); ctx.fillStyle = `rgba(8,12,28,${(0.55 * inp * (1 - fly)).toFixed(3)})`; ctx.fillRect(0, 0, W, H);
  const ink = '#16233f', mute = '#7b8496', X = -cw / 2;
  const cell = (label, val, x, y, w, fs = 0.046) => { ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = mute; ctx.font = `700 ${u * 0.022 * k}px ${FONT_UI}`; ctx.fillText(label, x, y); ctx.fillStyle = ink; tvFit(ctx, val, w, u * fs * k, 800, FONT_DISPLAY); ctx.fillText(val, x, y + u * 0.052 * k); };
  const shape = (y, h, up) => { // a card with round notches where the stub meets the ticket
    const n = u * 0.024 * k, x1 = X + cw; ctx.beginPath();
    if (up) { ctx.moveTo(X + R, y); ctx.arcTo(x1, y, x1, y + h, R); ctx.lineTo(x1, y + h - n); ctx.arc(x1, y + h, n, -Math.PI / 2, Math.PI, true); ctx.lineTo(X + n, y + h); ctx.arc(X, y + h, n, 0, -Math.PI / 2, true); ctx.lineTo(X, y + R); ctx.arcTo(X, y, X + R, y, R); }
    else { ctx.moveTo(X + n, y); ctx.lineTo(x1 - n, y); ctx.arc(x1, y, n, Math.PI, Math.PI / 2, true); ctx.lineTo(x1, y + h - R); ctx.arcTo(x1, y + h, x1 - R, y + h, R); ctx.lineTo(X + R, y + h); ctx.arcTo(X, y + h, X, y + h - R, R); ctx.lineTo(X, y + n); ctx.arc(X, y, n, Math.PI / 2, 0, true); }
    ctx.closePath();
  };
  const part = (dx, dy, rot, at, draw) => { ctx.save(); ctx.translate(cx + dx, top + dy + (1 - inp) * H * 0.7); ctx.rotate((-3 + 8 * (1 - inp)) * Math.PI / 180); ctx.translate(0, at); ctx.rotate(rot * Math.PI / 180); draw(); ctx.restore(); };
  // the ticket
  part(0, -fly * H * 1.1, fly * -6, 0, () => {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = u * 0.05; ctx.shadowOffsetY = u * 0.015; shape(0, ch, true); ctx.fillStyle = '#fffdf8'; ctx.fill(); ctx.restore();
    ctx.save(); shape(0, ch, true); ctx.clip(); const g = ctx.createLinearGradient(X, 0, -X, 0); g.addColorStop(0, '#ffb03a'); g.addColorStop(0.52, '#ff4f7b'); g.addColorStop(1, '#a35bff'); ctx.fillStyle = g; ctx.fillRect(X, 0, cw, ch * 0.2); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = `800 ${u * 0.042 * k}px ${FONT_DISPLAY}`; ctx.fillText('BOARDING PASS', X + cw * 0.07, ch * 0.105);
    const y = ch * 0.44, L = X + cw * 0.07; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = mute; ctx.font = `700 ${u * 0.024 * k}px ${FONT_UI}`; ctx.fillText('FROM', L, ch * 0.31); ctx.textAlign = 'right'; ctx.fillText('TO', -L, ch * 0.31);
    ctx.fillStyle = ink; ctx.textAlign = 'left'; tvFit(ctx, 'Home', cw * 0.25, u * 0.078 * k, 800, FONT_DISPLAY); ctx.fillText('Home', L, y); ctx.textAlign = 'right'; tvFit(ctx, o.text, cw * 0.42, u * 0.078 * k, 800, FONT_DISPLAY); ctx.fillText(o.text, -L, y);
    // the plane flies along a dotted line from home to the place
    const a = L + cw * 0.03, b = -L - cw * 0.03, yy = ch * 0.545, q = clamp((lt - 0.45) / Math.max(0.5, dur * 0.45), 0, 1); ctx.setLineDash([u * 0.005, u * 0.014]); ctx.lineCap = 'round'; ctx.lineWidth = u * 0.005; ctx.strokeStyle = '#c4c9d4'; ctx.beginPath(); ctx.moveTo(a, yy); ctx.lineTo(b, yy); ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.translate(a + (b - a) * q, yy); tvPlane(ctx, u * 0.034 * k, '#ff4f7b'); ctx.restore();
    cell('DATE', o.date || 'Any day now', L, ch * 0.7, cw * 0.5); cell('SEAT', 'Window', X + cw * 0.66, ch * 0.7, cw * 0.28);
  });
  // the stub, with a barcode
  part(tear * u * 0.03, tear * u * 0.05 + fly * H * 0.9, tear * 4 + fly * 14, ch, () => {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = u * 0.05; ctx.shadowOffsetY = u * 0.015; shape(0, sh, false); ctx.fillStyle = '#fffdf8'; ctx.fill(); ctx.restore();
    if (!tear) { ctx.setLineDash([u * 0.012, u * 0.012]); ctx.lineWidth = u * 0.003; ctx.strokeStyle = '#c4c9d4'; ctx.beginPath(); ctx.moveTo(X + cw * 0.06, 0); ctx.lineTo(-X - cw * 0.06, 0); ctx.stroke(); ctx.setLineDash([]); }
    const L = X + cw * 0.07; if (o.days) cell('TRIP', plural(o.days, 'day'), L, sh * 0.34, cw * 0.28); else cell('TRIP', 'One way to fun', L, sh * 0.34, cw * 0.3);
    if (o.n) cell('MEMORIES', String(o.n), L, sh * 0.72, cw * 0.28);
    const rnd = mulberry32(7), bx = X + cw * 0.44, bw = cw * 0.49; ctx.fillStyle = ink; for (let x = 0; x < bw;) { const w = (1 + Math.floor(rnd() * 3)) * u * 0.0042 * k; if (x + w > bw) break; ctx.fillRect(bx + x, sh * 0.2, w, sh * 0.6); x += w + (1 + Math.floor(rnd() * 2)) * u * 0.0042 * k; }
  });
  ctx.restore();
}
/* a small plane pointing right */
function tvPlane(ctx, s, col) {
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(s, 0); ctx.quadraticCurveTo(s * 0.8, -s * 0.16, s * 0.4, -s * 0.15); ctx.lineTo(-s * 0.15, -s * 0.8); ctx.lineTo(-s * 0.4, -s * 0.8); ctx.lineTo(-s * 0.1, -s * 0.15); ctx.lineTo(-s * 0.62, -s * 0.12); ctx.lineTo(-s * 0.85, -s * 0.42); ctx.lineTo(-s, -s * 0.42); ctx.lineTo(-s * 0.86, 0);
  ctx.lineTo(-s, s * 0.42); ctx.lineTo(-s * 0.85, s * 0.42); ctx.lineTo(-s * 0.62, s * 0.12); ctx.lineTo(-s * 0.1, s * 0.15); ctx.lineTo(-s * 0.4, s * 0.8); ctx.lineTo(-s * 0.15, s * 0.8); ctx.lineTo(s * 0.4, s * 0.15); ctx.quadraticCurveTo(s * 0.8, s * 0.16, s, 0); ctx.closePath(); ctx.fill();
}
/* a passport stamp thumps down at (x, y); returns its size for tapping and dragging */
const TV_INK = ['#b3263e', '#1f4f9c', '#1d7a4f'];
function tvStamp(ctx, W, H, o, lt, left) {
  const u = Math.min(W, H), p = clamp(lt / 0.16, 0, 1), sz = (o.size || 1) * (1 + 0.9 * (1 - p) ** 2), r = u * 0.2, ink = TV_INK[(o.ink || 0) % 3], a = p * clamp(left / 0.25, 0, 1);
  const shake = lt > 0.16 && lt < 0.3 ? Math.sin(lt * 90) * u * 0.004 : 0;
  ctx.save(); ctx.globalAlpha = a; ctx.translate((o.x ?? 0.5) * W + shake, (o.y ?? 0.3) * H); ctx.rotate((o.rot || 0) * Math.PI / 180); ctx.scale(sz, sz);
  ctx.fillStyle = 'rgba(255,250,238,.93)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.strokeStyle = ctx.fillStyle = ink; ctx.lineWidth = u * 0.008; ctx.beginPath(); ctx.arc(0, 0, r * 0.95, 0, 7); ctx.stroke(); ctx.lineWidth = u * 0.003; ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, 7); ctx.stroke();
  // ARRIVED around the top, a row of ticks around the bottom
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `800 ${u * 0.03}px ${FONT_UI}`; const word = 'ARRIVED'; [...word].forEach((c, i) => { ctx.save(); ctx.rotate((i - (word.length - 1) / 2) * 0.24); ctx.fillText(c, 0, -r * 0.83); ctx.restore(); });
  for (let i = -4; i <= 4; i++) { ctx.save(); ctx.rotate(Math.PI + i * 0.2); ctx.fillRect(-u * 0.002, -r * 0.88, u * 0.004, r * 0.1); ctx.restore(); }
  // a band across the middle with the place
  const bh = u * 0.105; ctx.fillStyle = 'rgba(255,250,238,1)'; ctx.fillRect(-r * 1.08, -bh / 2, r * 2.16, bh); ctx.strokeRect(-r * 1.08, -bh / 2, r * 2.16, bh); ctx.fillStyle = ink; tvFit(ctx, o.text, r * 1.96, u * 0.066, 800, FONT_DISPLAY); ctx.fillText(o.text, 0, 0);
  if (o.date) { ctx.font = `700 ${u * 0.026}px ${FONT_UI}`; ctx.fillText(o.date, 0, r * 0.44); } ctx.save(); ctx.translate(0, -r * 0.47); ctx.rotate(-0.35); tvPlane(ctx, u * 0.03, ink); ctx.restore();
  ctx.restore(); return { w: r * 2.16 * (o.size || 1), h: r * 2 * (o.size || 1) };
}

/* ---------- Trip highlights: the same scenes over the trip reel (called by ReelPlayer once the shot is drawn) ---------- */
function tripShotInfo(P, it) {
  const ok = i => i.time && i.timeSrc !== 'file' && i.timeSrc !== 'neighbor', ts = ready(P).filter(i => !i.excluded && ok(i)).map(i => i.time), nm = it?._dest ? P._destName?.get(it._dest) || '' : '';
  return { t: it && ok(it) ? it.time : null, day0: ts.length ? tvDay(Math.min(...ts)) : 0, spot: /^Place \d/.test(nm) ? '' : nm, ts };
}
function tripScene(player, t) {
  const R = player.R, first = player.tl.find(s => s.k === 0); if (!first) return false; const lt = t - first.start;
  if (R.cam) camDraw(player.ctx, player.W, player.H, { at: player._camAt = player._camAt || player.tl.filter(s => !s.map).map(s => [s.start, tripShotInfo(player.P, itemById(s.id)).t || 0]) }, t);
  if (R.ttl && lt >= 0 && lt < R.ttl.d) { ttlDraw(player.ctx, player.W, player.H, R.ttl, lt, R.ttl.d, () => { const c = player.cut; if (c) drawCut(player.ctx, player.W, player.H, c.src, c.q, c.f); }); return true; }
  if (R.scene && lt >= 0 && lt < R.scene.d) { tvScene(player.ctx, player.W, player.H, R.scene.k, R.scene, lt, R.scene.d, player._tv = player._tv || {}); return true; }
  if (player.R.stamps) for (const s of player.tl) if (s.stamp && t >= s.start && t < s.start + 2.2) { tvStamp(player.ctx, player.W, player.H, s.stamp, t - s.start, s.start + 2.2 - t); break; }
  return false;
}
/* where the trip was, typed by the creator when the photos carry no location */
A.vTripPlace = (d, el) => { V.tripPlace = el.value.trim().slice(0, 40); const t = vTpl(); if (t && V.opt.hook === V.tplHook) V.opt.hook = V.tplHook = tplFill(t.hook); vPaintStyles(); vPaintOpts(); if (V.plan) vRebuild(); };
const tplUsesPlace = t => !!t && (/\{place/.test(JSON.stringify([t.hook, t.text, t.seq, t.open, t.ttl])) || t.open?.k === 'pass' || t.open?.k === 'map');
const tplUsesShots = t => !!t && (!!t.mark || !!t.cam || /\{(day|clock|date|spot)\}/.test(JSON.stringify(t.seq)));
