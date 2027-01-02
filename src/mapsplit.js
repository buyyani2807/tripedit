/* ---------- split screen: a live map on one side, the trip's photos and clips on the other ----------
   The map follows the reel: it rests on the spot the current shot was taken, and before the reel moves on to a new
   place the route draws across to it (a car for road legs, a plane for long hops), arriving as the photo changes.
   It opens on the whole route, zooms into the first stop and pulls back out to the whole journey at the end.
   Privacy: place names on a drawn outline (tripmap.js); a shot's own spot is rounded to about 2 km, never exact.
   P.settings.split: 'side' (map left, photos right) or 'stack' (map on top, photos below); off when unset. */
const SPLIT_OPEN = 1.6, SPLIT_END = 1.8;
const SPLIT_MODES = [['', 'Off'], ['side', 'Map left, photos right'], ['stack', 'Map on top']];
const splitOf = (P, route = mapRoute(P)) => !!route && route.length >= 2 && (P.settings.split === 'side' || P.settings.split === 'stack') ? P.settings.split : '';
/* where each half sits in a W x H frame */
function splitLayout(W, H, mode) {
  if (mode === 'stack') { const mh = Math.round(H * (H > W ? 0.42 : 0.5)); return { map: { x: 0, y: 0, w: W, h: mh }, pic: { x: 0, y: mh, w: W, h: H - mh }, gap: 'h' }; }
  const mw = Math.round(W / 2); return { map: { x: 0, y: 0, w: mw, h: H }, pic: { x: mw, y: 0, w: W - mw, h: H }, gap: 'v' };
}
/* the player draws its shots into the photo half; the map half is drawn here around it (ReelPlayer calls this) */
function splitSetup(pl, mode, route) {
  const L = splitLayout(pl.W, pl.H, mode), sp = { ...L, mode, route, octx: pl.ctx, OW: pl.W, OH: pl.H };
  pl.pane = canvasOf(L.pic.w, L.pic.h); pl.ctx = pl.pane.getContext('2d'); pl.W = L.pic.w; pl.H = L.pic.h; pl.asp = pl.W / pl.H;
  // titles keep their place in the whole frame (above each app's buttons), measured inside the photo half
  if (pl.opt.ty != null) pl.opt = { ...pl.opt, ty: clamp((pl.opt.ty * sp.OH - L.pic.y) / L.pic.h, 0.55, 0.9) };
  pl.split = sp;
}
/* where each shot was taken, once the timeline is final: one mark per shot, {t, d (shot length), s (stop), ll}.
   A shot's own spot is its photo's GPS rounded to about 2 km (a stop covers up to 30 km, so the stop's pin alone can sit
   far from the photo); stops the person added or moved, and files with no location, use the stop's place */
const SPLIT_GRID = 50; // 1/50 of a degree, about 2 km
function splitMarks(pl) {
  const sp = pl.split, P = pl.P, ix = new Map(); sp.route.forEach((r, k) => r.ids.forEach(id => ix.set(id, k)));
  const stopOf = it => { if (!it) return null; let s = ix.get(it._dest); if (s == null) { const d = P._dayOf?.get(it._day); s = d && ix.get(d.main); } return s ?? null; };
  const marks = pl.tl.map(g => { const it = itemById(g.id), s = stopOf(it); return { t: g.start, d: g.dur, s, ll: s == null ? null : splitLL(P, it, sp.route[s]) }; });
  // a shot with no known place stays where the map already is (or where it goes next, before the first known one)
  let last = marks.find(m => m.s != null) || { s: 0, ll: null };
  for (const m of marks) { if (m.s == null) { m.s = last.s; m.ll = last.ll; } else last = m; }
  sp.marks = marks;
  sp.kmAt = [0]; for (let k = 1; k < sp.route.length; k++) { const p = sp.route[k - 1], q = sp.route[k]; sp.kmAt[k] = sp.kmAt[k - 1] + (p.approx || q.approx ? 0 : haversine(p.lat, p.lon, q.lat, q.lon)); }
}
function splitLL(P, it, r) {
  if (!it || it.lat == null || r.approx || r.user || P.stopFix?.[it._dest]) return null;
  if (haversine(it.lat, it.lon, r.lat, r.lon) > 60) return null;
  return [Math.round(it.lat * SPLIT_GRID) / SPLIT_GRID, Math.round(it.lon * SPLIT_GRID) / SPLIT_GRID];
}
/* the still map, drawn once at twice the size (less in a 2K or 4K video, which is sharp already) so it stays sharp when the camera leans in; each shot's spot on it */
function splitPrep(sp) {
  if (sp.r) return sp.r;
  const ss = sp.ss = clamp(2160 / Math.min(sp.OW, sp.OH), 1, 2), MW = Math.round(sp.map.w * ss), MH = Math.round(sp.map.h * ss), tall = MH > MW * 1.15;
  sp.r = mapPrep(MW, MH, sp.route, [0.12, tall ? 0.16 : 0.14, 0.88, tall ? 0.7 : 0.72], MW < MH * 0.6 ? 1.6 : 1.25); // bigger place names in a narrow half
  sp.MW = MW; sp.MH = MH;
  for (const m of sp.marks) m.xy = m.ll ? sp.r.proj(m.ll[1], m.ll[0]) : sp.r.stops[m.s];
  // the trips between places: a gentle arc from the last spot at one place to the first spot at the next
  sp.moves = [];
  for (let k = 1; k < sp.marks.length; k++) {
    const p = sp.marks[k - 1], q = sp.marks[k]; if (p.xy[0] === q.xy[0] && p.xy[1] === q.xy[1]) continue;
    const hop = p.s !== q.s, ra = sp.route[p.s], rb = sp.route[q.s], km = hop && !ra.approx && !rb.approx ? haversine(ra.lat, ra.lon, rb.lat, rb.lon) : 0;
    const [ax, ay] = p.xy, [bx, by] = q.xy, dx = bx - ax, dy = by - ay, bend = hop && km ? 0.18 * (sp.moves.length % 2 ? 1 : -1) : 0, cx = (ax + bx) / 2 - dy * bend, cy = (ay + by) / 2 + dx * bend, pts = [];
    for (let j = 0; j <= 40; j++) { const t = j / 40, a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t; pts.push([a * ax + b * cx + c * bx, a * ay + b * cy + c * by]); }
    // the map arrives exactly when the new place's shot starts, so the photos and the map always agree
    const len = hop ? Math.min(1.3, p.d * 0.6) : Math.min(0.6, p.d * 0.4);
    sp.moves.push({ k, t0: q.t - len, t1: q.t, hop, km, pts, rough: hop && (ra.approx || rb.approx), a: p.s, b: q.s });
  }
  return sp.r;
}
const ease = p => p * p * (3 - 2 * p);
/* the shot on screen at t, and the move to the next spot if one is under way */
function splitState(sp, t, total) {
  const m = sp.marks; let i = 0; for (let k = 1; k < m.length; k++) if (t >= m[k].t) i = k;
  const mv = sp.moves?.find(v => t >= v.t0 && t < v.t1) || null, e = mv ? ease(clamp((t - mv.t0) / (mv.t1 - mv.t0), 0, 1)) : 0;
  const s = m[i].s, km = mv?.hop ? sp.kmAt[mv.a] + (sp.kmAt[mv.b] - sp.kmAt[mv.a]) * e : sp.kmAt[s];
  return { i, s, mv, e, km };
}
/* one frame of the map half, drawn into ctx at the map's place in the output frame */
function splitMapFrame(ctx, sp, t, total) {
  const r = splitPrep(sp), MW = sp.MW, MH = sp.MH, u = Math.min(MW, MH), st = splitState(sp, t, total), mk = sp.marks;
  const mv = st.mv, hi = mv ? Math.round(st.e * (mv.pts.length - 1)) : 0, here = mv ? mv.pts[hi] : mk[st.i].xy;
  // camera: rest on the spot of the shot on screen; on a trip to a new place, glide along and pull back to see both ends
  const ZS = 1.7, fit = (P, Q) => clamp(Math.min(MW * 0.62 / (Math.abs(P[0] - Q[0]) || 1), MH * 0.62 / (Math.abs(P[1] - Q[1]) || 1)), 1, ZS);
  const bow = mv?.hop ? Math.sin(Math.PI * st.e) : 0, A = mv ? mv.pts[0] : here, B = mv ? mv.pts[mv.pts.length - 1] : here;
  let z = ZS + (fit(A, B) - ZS) * bow, cx = here[0] + ((A[0] + B[0]) / 2 - here[0]) * bow, cy = here[1] + ((A[1] + B[1]) / 2 - here[1]) * bow;
  // the opening shows the whole route, then leans in; the end pulls back out to the whole journey
  const wide = t < SPLIT_OPEN ? 1 - ease(clamp((t - 0.35) / (SPLIT_OPEN - 0.35), 0, 1)) : t > total - SPLIT_END ? ease(clamp((t - (total - SPLIT_END)) / (SPLIT_END * 0.7), 0, 1)) : 0;
  if (wide) { z = z + (1 - z) * wide; cx = cx + (MW / 2 - cx) * wide; cy = cy + (MH / 2 - cy) * wide; }
  cx = clamp(cx, MW / 2 / z, MW - MW / 2 / z); cy = clamp(cy, MH / 2 / z, MH - MH / 2 / z);
  ctx.save(); ctx.beginPath(); ctx.rect(sp.map.x, sp.map.y, sp.map.w, sp.map.h); ctx.clip();
  ctx.translate(sp.map.x, sp.map.y); ctx.scale(1 / sp.ss, 1 / sp.ss);
  ctx.save(); ctx.translate(MW / 2, MH / 2); ctx.scale(z, z); ctx.translate(-cx, -cy);
  ctx.drawImage(r.fg, 0, 0);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const uu = u / Math.sqrt(z), end = t > total - SPLIT_END; // lines and pins stay about the same size on screen as the camera leans in
  // the way travelled so far between places, then the trip under way
  for (const v of sp.moves) {
    if (!v.hop || (v.t0 > t && !end)) continue; const m = v === mv && !end ? hi : v.pts.length - 1; if (m < 1) continue;
    legLine(ctx, uu, v, () => { ctx.beginPath(); ctx.moveTo(v.pts[0][0], v.pts[0][1]); for (let q = 1; q <= m; q++) ctx.lineTo(v.pts[q][0], v.pts[q][1]); });
  }
  const pin = (xy, R, on) => {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(xy[0], xy[1] + R * 0.25, R * 1.05, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(xy[0], xy[1], R, 0, 7); ctx.fill();
    ctx.fillStyle = on ? '#ff5a5f' : '#c9a77a'; ctx.beginPath(); ctx.arc(xy[0], xy[1], R * 0.62, 0, 7); ctx.fill();
  };
  // spots already shown: small dots; each place keeps its name at the first spot it was reached
  const seenAt = new Map(), upto = end ? mk.length - 1 : st.i;
  for (let k = 0; k <= upto; k++) { const m = mk[k]; if (!seenAt.has(m.s)) seenAt.set(m.s, m.xy); if (k < st.i || end) { ctx.fillStyle = 'rgba(255,90,95,.55)'; ctx.beginPath(); ctx.arc(m.xy[0], m.xy[1], uu * 0.012, 0, 7); ctx.fill(); } }
  ctx.font = `700 ${uu * 0.05}px ${FONT_UI}`; ctx.textBaseline = 'middle';
  for (const [s, xy] of seenAt) {
    if (s === st.s && !end && !mv) continue; const R = uu * 0.028; pin(xy, R, end);
    const n = r.names[s], w = ctx.measureText(n).width + uu * 0.04, h = uu * 0.07, x = xy[0] - w / 2, y = xy[1] - R - h - uu * 0.012;
    ctx.globalAlpha = 0.9; ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, h / 2) : ctx.rect(x, y, w, h); ctx.fill();
    ctx.fillStyle = '#16324a'; ctx.fillText(n, x + uu * 0.02, y + h / 2); ctx.globalAlpha = 1;
  }
  // the "you are here" pin: on the spot of the shot on screen, or travelling to the next one
  if (!end) {
    const pop = mv ? 1 : 1 + 0.3 * Math.sin(clamp((t - mk[st.i].t) / 0.35, 0, 1) * Math.PI), R = uu * 0.042 * pop;
    if (mv?.hop && mv.km && st.e > 0.02) { ctx.font = `${uu * 0.085}px ${FONT_UI}`; ctx.textAlign = 'center'; ctx.fillText(mv.km > 350 ? '✈️' : '🚗', here[0], here[1]); ctx.textAlign = 'start'; }
    else { pin(here, R, true); if (!mv) { const ring = (t * 0.8) % 1; ctx.strokeStyle = `rgba(255,90,95,${(1 - ring) * 0.75})`; ctx.lineWidth = uu * 0.008; ctx.beginPath(); ctx.arc(here[0], here[1], R * (1 + ring * 1.8), 0, 7); ctx.stroke(); } }
  }
  ctx.restore();
  // the place card at the foot of the map: the place of the shot on screen, which stop, how far the trip has come
  const n = sp.route.length, name = r.names[st.s];
  const sub = end ? `${plural(n, 'place')}${sp.kmAt[n - 1] >= 10 ? ` · ${splitKm(sp.kmAt[n - 1])}` : ''}` : `Stop ${st.s + 1} of ${n}${st.km >= 10 ? ` · ${splitKm(st.km)} so far` : ''}`;
  const ca = clamp((t - 0.3) / 0.5, 0, 1); if (ca > 0) {
    const sc = Math.min(MW, MH * 0.8), pad = sc * 0.05, fs = sc * (MW < MH ? 0.1 : 0.075), ss = fs * 0.46, bw0 = MW - pad * 2, by = MH - pad - fs * 2.1;
    ctx.globalAlpha = ca; ctx.font = `800 ${fs}px ${FONT_DISPLAY}`; const title = end ? 'The whole trip' : name;
    const bw = Math.min(bw0, Math.max(ctx.measureText(title).width, (ctx.font = `700 ${ss}px ${FONT_UI}`, ctx.measureText(sub).width)) + pad * 1.4);
    ctx.fillStyle = 'rgba(16,24,40,.8)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(pad, by, bw, fs * 2.1 - pad * 0.1, fs * 0.3) : ctx.rect(pad, by, bw, fs * 2.1); ctx.fill();
    ctx.textBaseline = 'top'; ctx.fillStyle = '#ffb86b'; ctx.font = `700 ${ss}px ${FONT_UI}`; ctx.fillText(sub, pad * 1.7, by + fs * 0.28, bw - pad * 1.4);
    ctx.fillStyle = '#fff'; ctx.font = `800 ${fs}px ${FONT_DISPLAY}`; ctx.fillText(title, pad * 1.7, by + fs * 0.8, bw - pad * 1.4); ctx.globalAlpha = 1;
  }
  ctx.restore();
}
const splitKm = km => `${Math.round(km / (km > 200 ? 10 : 5)) * (km > 200 ? 10 : 5)} km`;
/* the whole output frame: map half, photo half, a thin line between them, and the fade in and out */
function splitCompose(pl, t) {
  const sp = pl.split, o = sp.octx, { OW, OH } = sp;
  o.globalAlpha = 1; o.fillStyle = '#0e1420'; o.fillRect(0, 0, OW, OH);
  splitMapFrame(o, sp, t, pl.total);
  o.drawImage(pl.pane, sp.pic.x, sp.pic.y);
  const lw = Math.max(2, Math.round(Math.min(OW, OH) * 0.006)); o.fillStyle = '#fff';
  if (sp.gap === 'v') o.fillRect(sp.pic.x - lw / 2, 0, lw, OH); else o.fillRect(0, sp.pic.y - lw / 2, OW, lw);
  const fin = Math.min(t / 0.5, (pl.total - t) / 0.7); if (fin < 1) { o.globalAlpha = 1 - clamp(fin, 0, 1); o.fillStyle = '#000'; o.fillRect(0, 0, OW, OH); o.globalAlpha = 1; }
}
/* the setting on the review screen, under the map intro switch */
function splitHTML(P, route) {
  if (!route || route.length < 2 || P.outing || P.event) return '';
  const cur = splitOf(P, route);
  return `<div class="splitset"><p class="small"><b>Split screen</b> <span class="muted">· the map on one half follows the trip while the photos change on the other</span></p>
    <div class="seg3" role="group" aria-label="Split screen">${SPLIT_MODES.map(([v, l]) => `<button data-act="mapSplit" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>
    ${cur ? `<p class="small muted">${cur === 'side' ? 'Map on the left, photos on the right.' : 'Map on top, photos below: fills the screen in Reels, Stories and Status.'} The map shows where each photo was taken, to about 2 km, never the exact spot.</p>` : ''}</div>`;
}
A.mapSplit = d => { const P = S.project; stopPreview(); if (d.v) P.settings.split = d.v; else delete P.settings.split; dropRendered(); saveProject(); refreshKeep(); toast(d.v ? 'Split screen on · play the preview to see it' : 'Split screen off'); };
Object.assign(window.TripEdit, { splitOf, splitLayout, splitState, splitPrep });
