/* ---------- split screen: a live map on one side, the trip's photos and clips on the other ----------
   The map follows the reel: it rests on the place the current shot was taken, and when the reel moves on to a new
   place the route draws across to it (a car for road legs, a plane for long hops) just before the photos change.
   It opens on the whole route, zooms into the first stop and pulls back out to the whole journey at the end.
   Same privacy as the map intro (tripmap.js): place names on a drawn outline, stops rounded to about 10 km.
   P.settings.split: 'side' (map left, photos right) or 'stack' (map on top, photos below); off when unset. */
const SPLIT_LEAD = 0.7, SPLIT_TRAVEL = 1.3, SPLIT_OPEN = 1.6, SPLIT_END = 1.8;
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
/* which stop each part of the reel is at, once the timeline is final: [{t, s}] at every change of place */
function splitMarks(pl) {
  const sp = pl.split, ix = new Map(); sp.route.forEach((r, k) => r.ids.forEach(id => ix.set(id, k)));
  const raw = pl.tl.map(g => ({ t: g.start, s: ix.get(itemById(g.id)?._dest) }));
  let first = raw.find(m => m.s != null)?.s ?? 0, cur = first; const marks = [{ t: 0, s: first }];
  for (const m of raw) { if (m.s == null || m.s === cur) continue; cur = m.s; marks.push({ t: m.t, s: cur }); }
  sp.marks = marks;
  sp.kmAt = [0]; for (let k = 1; k < sp.route.length; k++) { const p = sp.route[k - 1], q = sp.route[k]; sp.kmAt[k] = sp.kmAt[k - 1] + (p.approx || q.approx ? 0 : haversine(p.lat, p.lon, q.lat, q.lon)); }
}
/* the still map, drawn once at twice the size so it stays sharp when the camera leans in */
function splitPrep(sp) {
  if (sp.r) return sp.r;
  const MW = sp.map.w * 2, MH = sp.map.h * 2, tall = MH > MW * 1.15;
  sp.r = mapPrep(MW, MH, sp.route, [0.12, tall ? 0.16 : 0.14, 0.88, tall ? 0.7 : 0.72], MW < MH * 0.6 ? 1.6 : 1.25); // bigger place names in a narrow half
  sp.MW = MW; sp.MH = MH; return sp.r;
}
/* the way between two stops on the drawn map */
function splitLeg(sp, a, b) {
  const r = sp.r, A = r.stops[a], B = r.stops[b];
  if (b === a + 1 && r.legs[a]) return r.legs[a];
  if (a === b + 1 && r.legs[b]) return { ...r.legs[b], pts: [...r.legs[b].pts].reverse() };
  const ra = sp.route[a], rb = sp.route[b], rough = ra.approx || rb.approx;
  return { pts: Array.from({ length: 31 }, (_, j) => [A[0] + (B[0] - A[0]) * j / 30, A[1] + (B[1] - A[1]) * j / 30]), km: rough ? 0 : haversine(ra.lat, ra.lon, rb.lat, rb.lon), rough };
}
const ease = p => p * p * (3 - 2 * p);
/* the camera and the route at time t of total */
function splitState(sp, t, total) {
  const m = sp.marks; let j = 0; for (let k = 1; k < m.length; k++) if (t >= m[k].t - SPLIT_LEAD) j = k;
  const e = j ? clamp((t - (m[j].t - SPLIT_LEAD)) / SPLIT_TRAVEL, 0, 1) : 1;
  // distance so far follows the trip's own order of places (a reel that opens on a later place doesn't add a detour)
  const a = j ? m[j - 1].s : m[0].s, b = m[j].s, kmA = sp.kmAt[a], kmB = sp.kmAt[b];
  return { j, e, a, b, km: kmA + (kmB - kmA) * ease(e) };
}
/* one frame of the map half, drawn into ctx at the map's place in the output frame */
function splitMapFrame(ctx, sp, t, total) {
  const r = splitPrep(sp), MW = sp.MW, MH = sp.MH, u = Math.min(MW, MH), st = splitState(sp, t, total);
  const A = r.stops[st.a], B = r.stops[st.b], ee = ease(st.e);
  // camera: rest on the current stop; while travelling, glide along the route and pull back enough to see both ends
  const ZS = 1.6, fit = (P, Q) => clamp(Math.min(MW * 0.62 / (Math.abs(P[0] - Q[0]) || 1), MH * 0.62 / (Math.abs(P[1] - Q[1]) || 1)), 1, ZS);
  const leg = st.j ? splitLeg(sp, st.a, st.b) : null, hi = leg ? Math.round(ee * (leg.pts.length - 1)) : 0, head = leg ? leg.pts[hi] : B;
  const bow = Math.sin(Math.PI * st.e);
  let z = leg ? ZS + (fit(A, B) - ZS) * bow : ZS, cx = head[0] + ((A[0] + B[0]) / 2 - head[0]) * bow * (leg ? 1 : 0), cy = head[1] + ((A[1] + B[1]) / 2 - head[1]) * bow * (leg ? 1 : 0);
  // the opening shows the whole route, then leans in; the end pulls back out to the whole journey
  const wide = t < SPLIT_OPEN ? 1 - ease(clamp((t - 0.35) / (SPLIT_OPEN - 0.35), 0, 1)) : t > total - SPLIT_END ? ease(clamp((t - (total - SPLIT_END)) / (SPLIT_END * 0.7), 0, 1)) : 0;
  if (wide) { z = z + (1 - z) * wide; cx = cx + (MW / 2 - cx) * wide; cy = cy + (MH / 2 - cy) * wide; }
  cx = clamp(cx, MW / 2 / z, MW - MW / 2 / z); cy = clamp(cy, MH / 2 / z, MH - MH / 2 / z);
  ctx.save(); ctx.beginPath(); ctx.rect(sp.map.x, sp.map.y, sp.map.w, sp.map.h); ctx.clip();
  ctx.translate(sp.map.x, sp.map.y); ctx.scale(0.5, 0.5);
  ctx.save(); ctx.translate(MW / 2, MH / 2); ctx.scale(z, z); ctx.translate(-cx, -cy);
  ctx.drawImage(r.fg, 0, 0);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const k = 1 / Math.sqrt(z), uu = u * k; // lines and pins stay about the same size on screen as the camera leans in
  const draw = (lg, m) => { if (m < 1) return; legLine(ctx, uu, lg, () => { ctx.beginPath(); ctx.moveTo(lg.pts[0][0], lg.pts[0][1]); for (let q = 1; q <= m; q++) ctx.lineTo(lg.pts[q][0], lg.pts[q][1]); }); };
  // the way travelled so far, then the leg drawing on now; at the end, the whole route
  const seen = new Set([sp.marks[0].s]), end = t > total - SPLIT_END;
  for (let q = 1; q < sp.marks.length; q++) {
    if (q > st.j && !end) break; const a = sp.marks[q - 1].s, b = sp.marks[q].s, lg = splitLeg(sp, a, b);
    draw(lg, q === st.j && !end ? hi : lg.pts.length - 1); if (q < st.j || st.e >= 1 || end) seen.add(b);
  }
  // pins: the places already reached; the current one larger, with a ring
  const pin = (xy, R, on) => {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(xy[0], xy[1] + R * 0.25, R * 1.05, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(xy[0], xy[1], R, 0, 7); ctx.fill();
    ctx.fillStyle = on ? '#ff5a5f' : '#c9a77a'; ctx.beginPath(); ctx.arc(xy[0], xy[1], R * 0.62, 0, 7); ctx.fill();
  };
  const here = st.e >= 1 || !st.j ? st.b : null;
  ctx.font = `700 ${uu * 0.05}px ${FONT_UI}`; ctx.textBaseline = 'middle';
  for (const s of seen) {
    const xy = r.stops[s], on = s === here, R = uu * (on ? 0.042 : 0.03) * (on && st.j ? 1 + 0.3 * Math.sin(clamp((st.e - 0.85) / 0.15, 0, 1) * Math.PI) : 1);
    pin(xy, R, on || end);
    if (on && !end) { const ring = (t * 0.8) % 1; ctx.strokeStyle = `rgba(255,90,95,${(1 - ring) * 0.75})`; ctx.lineWidth = uu * 0.008; ctx.beginPath(); ctx.arc(xy[0], xy[1], R * (1 + ring * 1.8), 0, 7); ctx.stroke(); }
    if (!on || end) { // the places passed keep a small name
      const n = r.names[s], w = ctx.measureText(n).width + uu * 0.04, h = uu * 0.07, x = xy[0] - w / 2, y = xy[1] - R - h - uu * 0.012;
      ctx.globalAlpha = 0.9; ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, h / 2) : ctx.rect(x, y, w, h); ctx.fill();
      ctx.fillStyle = '#16324a'; ctx.fillText(n, x + uu * 0.02, y + h / 2); ctx.globalAlpha = 1;
    }
  }
  if (leg && st.e > 0 && st.e < 1 && leg.km) { ctx.font = `${uu * 0.085}px ${FONT_UI}`; ctx.textAlign = 'center'; ctx.fillText(leg.km > 350 ? '✈️' : '🚗', head[0], head[1]); ctx.textAlign = 'start'; }
  ctx.restore();
  // the place card at the foot of the map: where we are, which stop, how far the trip has come
  const name = r.names[st.e > 0.55 || !st.j ? st.b : st.a], n = sp.route.length, idx = (st.e > 0.55 || !st.j ? st.b : st.a) + 1;
  const sub = end ? `${plural(n, 'place')}${sp.kmAt[n - 1] >= 10 ? ` · ${splitKm(sp.kmAt[n - 1])}` : ''}` : `Stop ${idx} of ${n}${st.km >= 10 ? ` · ${splitKm(st.km)} so far` : ''}`;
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
    ${cur ? `<p class="small muted">${cur === 'side' ? 'Map on the left, photos on the right.' : 'Map on top, photos below: fills the screen in Reels, Stories and Status.'} The map shows place names only, never exact spots.</p>` : ''}</div>`;
}
A.mapSplit = d => { const P = S.project; stopPreview(); if (d.v) P.settings.split = d.v; else delete P.settings.split; dropRendered(); saveProject(); refreshKeep(); toast(d.v ? 'Split screen on · play the preview to see it' : 'Split screen off'); };
Object.assign(window.TripEdit, { splitOf, splitLayout, splitState });
