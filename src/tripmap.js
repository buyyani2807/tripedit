/* ---------- trip map intro: a route line flies between the places visited, before the first shot ----------
   Drawn on the phone from the trip's stops (curate.js groups photo GPS into P._dests) over a built-in coastline
   (landmap.js, Natural Earth) and the built-in list of places (places.js). No map tiles, nothing leaves the phone.
   Privacy: the map shows place names on a drawn outline, never coordinates. Stops are rounded to 0.1° (about 10 km)
   before drawing, so even a still from an exported reel can't point to a hotel or a home. */
let _land = null;
function landRings() {
  if (_land) return _land;
  const AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-', V = {}; for (let i = 0; i < 64; i++) V[AL[i]] = i;
  _land = LAND.split('|').map(s => {
    const out = []; let i = 0, px = 0, py = 0, k = 0;
    const next = () => { let v = 0, sh = 0, c; do { c = V[s[i++]]; v += (c & 31) * 2 ** sh; sh += 5; } while (c >= 32); return v % 2 ? -(v + 1) / 2 : v / 2; };
    while (i < s.length) { px += next(); py += next(); out.push(px / LAND_GRID, py / LAND_GRID); k++; }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let j = 0; j < out.length; j += 2) { x0 = Math.min(x0, out[j]); x1 = Math.max(x1, out[j]); y0 = Math.min(y0, out[j + 1]); y1 = Math.max(y1, out[j + 1]); }
    return { p: out, b: [x0, y0, x1, y1] };
  });
  return _land;
}
/* the stops in the order they were first visited, named as the reel names them. A stop the person added (a day with no
   location in its files) is on the map too; one with no known spot sits between its neighbours (approx) */
function mapRoute(P) {
  if (!P || P.outing || P.event || !P._dests?.length) return null;
  const used = new Set((P.reel?.segs || []).map(s => itemById(s.id)?._dest).filter(Boolean)); // places that are in this version of the reel
  const off = new Set(P.stopOff || []);
  const list = [...P._dests].filter(d => !off.has(d.id) && (used.size ? used.has(d.id) || d.n >= 3 : true)).sort((a, b) => (a.t0 || 0) - (b.t0 || 0)), out = [];
  for (const d of list) {
    const name = P._destName?.get(d.id) || d.name; if (!name) continue;
    const lat = d.approx ? d.lat : Math.round(d.lat * 10) / 10, lon = d.approx ? d.lon : Math.round(d.lon * 10) / 10, last = out[out.length - 1];
    if (last && (last.name === name || (!d.approx && !last.approx && haversine(last.lat, last.lon, lat, lon) < 8))) { last.ids.push(d.id); continue; }
    out.push({ name, lat, lon, ids: [d.id], approx: !!d.approx, user: !!d.user });
  }
  return out.length ? out.slice(0, 8) : null;
}
/* the map between stops: before the first shot of each new stop (after the opener), a short hop from the last stop.
   Returns [{at: shot index, a, b}]; templates keep their own beat pattern, so they get no hops */
const MAP_HOP = 1.9, MAX_HOPS = 7;
function mapHops(P, route = mapRoute(P)) {
  if (!route || route.length < 2 || P.settings.mapHops === false || P.reel?.tpl || !mapIntroOn(P, route)) return [];
  const ix = new Map(); route.forEach((r, k) => r.ids.forEach(id => ix.set(id, k)));
  const ta = P.reel?.titleAt ?? 0, out = [], seen = new Set(); let cur = null;
  (P.reel?.segs || []).forEach((g, k) => {
    if (k <= ta) return; const s = ix.get(itemById(g.id)?._dest); if (s == null) return;
    if (cur != null && s !== cur && !seen.has(s) && out.length < MAX_HOPS) out.push({ at: k, a: cur, b: s });
    if (cur == null) seen.add(s); cur = s; seen.add(s);
  });
  return out;
}
// on by default when the trip went somewhere (two or more places); the creator can switch it either way
const mapIntroOn = (P, route = mapRoute(P)) => !!route && !splitOf(P, route) && (P.settings.mapIntro ?? route.length >= 2);
const mapDur = route => clamp(3.2 + 0.75 * (route.length - 1), 3.2, 7);
const mapTime = P => { const r = mapIntroOn(P) ? mapRoute(P) : null; return r ? mapDur(r) + mapHops(P, r).length * MAP_HOP : 0; };

/* the still parts of the map (sea, land, grid lines, nearby places), drawn once per reel */
function mapPrep(W, H, route, box0, ts = 1) {
  const u = Math.min(W, H), tall = H > W;
  const latc = route.reduce((s, r) => s + r.lat, 0) / route.length, kx = Math.cos(latc * Math.PI / 180);
  let x0 = Math.min(...route.map(r => r.lon)) * kx, x1 = Math.max(...route.map(r => r.lon)) * kx, y0 = Math.min(...route.map(r => r.lat)), y1 = Math.max(...route.map(r => r.lat));
  // the stops sit in the middle of the frame, clear of the title at the bottom; at least ~3° shown so one stop has context
  const box = box0 || (tall ? [0.14, 0.2, 0.86, 0.6] : [0.18, 0.16, 0.82, 0.66]), bw = (box[2] - box[0]) * W, bh = (box[3] - box[1]) * H;
  const minSpan = 2.6, sx = Math.max(x1 - x0, minSpan * bw / Math.max(bw, bh)), sy = Math.max(y1 - y0, minSpan * bh / Math.max(bw, bh));
  const s = Math.min(bw / sx, bh / sy), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, ox = (box[0] + box[2]) / 2 * W, oy = (box[1] + box[3]) / 2 * H;
  const proj = (lon, lat) => [ox + (lon * kx - cx) * s, oy - (lat - cy) * s];
  const lonA = cx / kx - (ox + 40) / s / kx, lonB = cx / kx + (W - ox + 40) / s / kx, latA = cy - (H - oy + 40) / s, latB = cy + (oy + 40) / s;
  const cv = canvasOf(W, H), x = cv.getContext('2d'), plain = route.every(r => r.approx);
  const sea = x.createLinearGradient(0, 0, 0, H); if (plain) { sea.addColorStop(0, '#f6efd9'); sea.addColorStop(1, '#e8d6b0'); } else { sea.addColorStop(0, '#9fd3e0'); sea.addColorStop(1, '#6fb4cb'); } x.fillStyle = sea; x.fillRect(0, 0, W, H);
  // grid lines every 1, 2, 5 or 10 degrees
  const span = Math.max(lonB - lonA, latB - latA), step = span < 6 ? 1 : span < 14 ? 2 : span < 40 ? 5 : 10;
  const grid = () => { x.beginPath(); for (let g = Math.ceil(lonA / step) * step; g <= lonB; g += step) { const [px] = proj(g, 0); x.moveTo(px, 0); x.lineTo(px, H); }
    for (let g = Math.ceil(latA / step) * step; g <= latB; g += step) { const [, py] = proj(0, g); x.moveTo(0, py); x.lineTo(W, py); } x.stroke(); };
  x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = Math.max(1, u * 0.0016); grid();
  // land: a pale shore glow, then the land, then a fine coastline
  const path = new Path2D();
  if (!plain) for (const r of landRings()) {
    if (r.b[2] < lonA || r.b[0] > lonB || r.b[3] < latA || r.b[1] > latB) continue;
    const p = r.p; for (let j = 0; j < p.length; j += 2) { const [px, py] = proj(p[j], p[j + 1]); if (j) path.lineTo(px, py); else path.moveTo(px, py); } path.closePath();
  }
  x.lineJoin = 'round'; x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = u * 0.018; x.stroke(path);
  const land = x.createLinearGradient(0, 0, 0, H); land.addColorStop(0, '#f6efd9'); land.addColorStop(1, '#ead9b4'); x.fillStyle = land; x.fill(path);
  x.strokeStyle = 'rgba(120,96,60,.45)'; x.lineWidth = Math.max(1, u * 0.0022); x.stroke(path);
  x.save(); x.clip(path); x.strokeStyle = 'rgba(150,120,70,.16)'; x.lineWidth = Math.max(1, u * 0.0016); grid(); x.restore();
  // a few well-known places nearby, faint, so the map reads as somewhere (never the trip's own spots)
  const near = plain ? [] : PLACES.filter(p => p[1] > latA && p[1] < latB && p[2] > lonA && p[2] < lonB && !route.some(r => r.name === p[0] || haversine(r.lat, r.lon, p[1], p[2]) < 25))
    .map(p => ({ p, xy: proj(p[2], p[1]) })).filter(o => o.xy[0] > W * 0.06 && o.xy[0] < W * 0.94 && o.xy[1] > H * 0.08 && o.xy[1] < H * 0.7);
  const stopsXY = route.map(r => proj(r.lon, r.lat)), shown = [];
  x.font = `600 ${u * 0.024 * ts}px ${FONT_UI}`; x.textBaseline = 'middle';
  for (const o of near.sort((a, b) => b.p[3] - a.p[3])) {
    if (shown.length >= 7) break;
    if (o.xy[0] + u * 0.013 + x.measureText(o.p[0]).width > W * 0.97) continue;
    const far = q => Math.hypot(q[0] - o.xy[0], q[1] - o.xy[1]) > u * 0.16; if (!stopsXY.every(far) || !shown.every(q => far(q.xy))) continue;
    shown.push(o); x.fillStyle = 'rgba(70,60,45,.45)'; x.beginPath(); x.arc(o.xy[0], o.xy[1], u * 0.006, 0, 7); x.fill();
    x.fillStyle = 'rgba(70,60,45,.55)'; x.fillText(o.p[0], o.xy[0] + u * 0.013, o.xy[1]);
  }
  // legs: a gentle arc between stops (alternating sides), sampled once
  const legs = [];
  for (let k = 1; k < stopsXY.length; k++) {
    const [ax, ay] = stopsXY[k - 1], [bx, by] = stopsXY[k], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, side = k % 2 ? 1 : -1;
    const bend = route[k - 1].approx || route[k].approx ? 0 : 0.2, cx2 = (ax + bx) / 2 - dy / L * L * bend * side, cy2 = (ay + by) / 2 + dx / L * L * bend * side, pts = [];
    for (let q = 0; q <= 40; q++) { const t = q / 40, a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t; pts.push([a * ax + b * cx2 + c * bx, a * ay + b * cy2 + c * by]); }
    legs.push({ pts, km: route[k - 1].approx || route[k].approx ? 0 : haversine(route[k - 1].lat, route[k - 1].lon, route[k].lat, route[k].lon), rough: !bend });
  }
  x.font = `700 ${u * 0.036}px ${FONT_UI}`;
  const tags = [], R0 = u * 0.026, ph = u * 0.06, hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  route.forEach((r, k) => {
    const [px, py] = stopsXY[k], pw = x.measureText(r.name).width + u * 0.05, g = u * 0.012;
    const opts = [[px - pw / 2, py - R0 - ph - g], [px - pw / 2, py + R0 + g], [px + R0 + g, py - ph / 2], [px - R0 - g - pw, py - ph / 2]]
      .map(([lx, ly]) => ({ x: clamp(lx, W * 0.03, W * 0.97 - pw), y: clamp(ly, H * 0.05, H * 0.66), w: pw, h: ph }));
    const pins = stopsXY.map(([qx, qy]) => ({ x: qx - R0, y: qy - R0, w: 2 * R0, h: 2 * R0 }));
    tags.push(opts.find(o => !tags.some(t => hit(o, t)) && !pins.some(q => hit(o, q))) || opts.find(o => !tags.some(t => hit(o, t))) || opts[0]);
  });
  return { fg: cv, stops: stopsXY, legs, names: route.map(r => r.name), tags, route, proj };
}

/* a leg: a dashed red route, or plain dots where the way between two stops isn't known */
function legLine(ctx, u, leg, line) {
  ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = u * (leg.rough ? 0.011 : 0.016); line(); ctx.stroke();
  ctx.setLineDash(leg.rough ? [u * 0.004, u * 0.018] : [u * 0.022, u * 0.016]); ctx.strokeStyle = leg.rough ? '#7a6a55' : '#ff5a5f'; ctx.lineWidth = u * 0.009; line(); ctx.stroke(); ctx.setLineDash([]);
}
/* one frame of the map at lt seconds of dur */
function mapFrame(ctx, W, H, r, lt, dur) {
  const u = Math.min(W, H), p = clamp(lt / dur, 0, 1), z = 1.07 - 0.07 * (p * p * (3 - 2 * p));
  ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.scale(z, z); ctx.translate(-W / 2, -H * 0.42);
  ctx.drawImage(r.fg, 0, 0);
  // the route draws from 0.5 s to 1 s before the end, leg by leg
  const n = r.legs.length, t0 = 0.5, t1 = Math.max(t0 + 0.5, dur - 1.1), q = n ? clamp((lt - t0) / (t1 - t0), 0, 1) * n : 0, done = Math.floor(q), part = q - done;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  let head = null;
  for (let k = 0; k < n; k++) {
    if (k > done) break; const pts = r.legs[k].pts, m = k < done ? pts.length - 1 : Math.round(part * (pts.length - 1)); if (m < 1) continue;
    const line = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let j = 1; j <= m; j++) ctx.lineTo(pts[j][0], pts[j][1]); };
    legLine(ctx, u, r.legs[k], line);
    if (k === done && part < 1) head = { xy: pts[m], km: r.legs[k].km };
  }
  ctx.setLineDash([]);
  // pins pop in as the route reaches them; the place names sit in white tags
  const reached = n ? (q >= n ? n : done) : 0;
  r.stops.forEach((xy, k) => {
    const at = n ? t0 + (t1 - t0) * k / n : 0.5, a = clamp((lt - at) / 0.35, 0, 1); if (k > reached || a <= 0) return;
    const pop = a < 1 ? 1 + 0.35 * Math.sin(a * Math.PI) : 1, R = u * 0.022 * pop;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(xy[0], xy[1] + R * 0.25, R * 1.05, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(xy[0], xy[1], R, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff5a5f'; ctx.beginPath(); ctx.arc(xy[0], xy[1], R * 0.62, 0, 7); ctx.fill();
    if (n === 0) { const ring = (lt * 0.8) % 1; ctx.strokeStyle = `rgba(255,90,95,${(1 - ring) * 0.8})`; ctx.lineWidth = u * 0.006; ctx.beginPath(); ctx.arc(xy[0], xy[1], R * (1 + ring * 2.2), 0, 7); ctx.stroke(); }
    ctx.globalAlpha = a; ctx.font = `700 ${u * 0.036}px ${FONT_UI}`; ctx.textBaseline = 'middle';
    const name = r.names[k], { x: lx, y: ly, w: pw, h: ph } = r.tags[k];
    ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.shadowColor = 'rgba(0,0,0,.2)'; ctx.shadowBlur = u * 0.012; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(lx, ly, pw, ph, ph / 2) : ctx.rect(lx, ly, pw, ph); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#16324a'; ctx.fillText(name, lx + u * 0.025, ly + ph / 2); ctx.globalAlpha = 1;
  });
  // a plane for long hops, a car for road legs
  if (head && head.km) { ctx.font = `${u * 0.06}px ${FONT_UI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(head.km > 350 ? '✈️' : '🚗', head.xy[0], head.xy[1]); ctx.textAlign = 'start'; }
  ctx.restore();
}

/* the map between two stops: the trip so far stays drawn, the route runs on to the next stop as the map leans in on it,
   and the new stop's name lands at the bottom ("Next stop · Munnar · 130 km") */
function mapHopFrame(ctx, W, H, r, lt, dur, a, b) {
  const u = Math.min(W, H), p = clamp(lt / dur, 0, 1), e = p * p * (3 - 2 * p), A = r.stops[a], B = r.stops[b];
  const z = 1 + (H > W ? 0.32 : 0.22) * e, ay = H * 0.42, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
  let cx = W / 2 + (mx - W / 2) * 0.5 + (B[0] - mx) * e * 0.7, cy = ay + (my - ay) * 0.5 + (B[1] - my) * e * 0.7;
  cx = clamp(cx, W / 2 / z, W - W / 2 / z); cy = clamp(cy, ay / z, H - (H - ay) / z);
  ctx.save(); ctx.translate(W / 2, ay); ctx.scale(z, z); ctx.translate(-cx, -cy); ctx.drawImage(r.fg, 0, 0);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // the legs already travelled, then this one drawing on
  const lo = Math.min(a, b);
  for (let k = 0; k < lo && k < r.legs.length; k++) { const pts = r.legs[k].pts; legLine(ctx, u, r.legs[k], () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const q of pts) ctx.lineTo(q[0], q[1]); }); }
  const leg = b === a + 1 ? r.legs[a] : { pts: Array.from({ length: 21 }, (_, j) => [A[0] + (B[0] - A[0]) * j / 20, A[1] + (B[1] - A[1]) * j / 20]), km: r.route[a].approx || r.route[b].approx ? 0 : haversine(r.route[a].lat, r.route[a].lon, r.route[b].lat, r.route[b].lon), rough: r.route[a].approx || r.route[b].approx };
  const q = clamp((lt - 0.2) / Math.max(0.4, dur * 0.62), 0, 1), m = Math.round(q * (leg.pts.length - 1));
  if (m >= 1) legLine(ctx, u, leg, () => { ctx.beginPath(); ctx.moveTo(leg.pts[0][0], leg.pts[0][1]); for (let j = 1; j <= m; j++) ctx.lineTo(leg.pts[j][0], leg.pts[j][1]); });
  // pins: every stop up to here, the new one pops in when the route reaches it
  const pin = (xy, R, ring) => {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(xy[0], xy[1] + R * 0.25, R * 1.05, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(xy[0], xy[1], R, 0, 7); ctx.fill();
    ctx.fillStyle = ring ? '#ff5a5f' : '#c9a77a'; ctx.beginPath(); ctx.arc(xy[0], xy[1], R * 0.62, 0, 7); ctx.fill();
  };
  r.stops.forEach((xy, k) => { if (k <= Math.max(a, b) && k !== b) pin(xy, u * 0.017, k === a); });
  const arrive = clamp((q - 0.97) / 0.03, 0, 1) || (q >= 1 ? 1 : 0), pa = clamp((lt - 0.2 - dur * 0.62) / 0.3, 0, 1);
  if (q >= 1) { pin(B, u * 0.022 * (1 + 0.35 * Math.sin(Math.min(1, pa) * Math.PI)), true); const ring = (lt * 0.9) % 1; ctx.strokeStyle = `rgba(255,90,95,${(1 - ring) * 0.7})`; ctx.lineWidth = u * 0.005; ctx.beginPath(); ctx.arc(B[0], B[1], u * 0.022 * (1 + ring * 2), 0, 7); ctx.stroke(); }
  if (m >= 1 && q < 1 && leg.km) { const h = leg.pts[m]; ctx.font = `${u * 0.055}px ${FONT_UI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(leg.km > 350 ? '✈️' : '🚗', h[0], h[1]); ctx.textAlign = 'start'; }
  // the stop we came from keeps its name, small
  ctx.font = `700 ${u * 0.03}px ${FONT_UI}`; ctx.textBaseline = 'middle'; const nA = r.names[a], wA = ctx.measureText(nA).width + u * 0.04;
  ctx.globalAlpha = 0.9 * (1 - arrive * 0.3); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(A[0] - wA / 2, A[1] - u * 0.085, wA, u * 0.05, u * 0.025) : ctx.rect(A[0] - wA / 2, A[1] - u * 0.085, wA, u * 0.05); ctx.fill();
  ctx.fillStyle = '#16324a'; ctx.fillText(nA, A[0] - wA / 2 + u * 0.02, A[1] - u * 0.06); ctx.globalAlpha = 1;
  ctx.restore();
  // the new stop's card, in screen space so it stays sharp
  const ca = clamp((lt - 0.35) / 0.45, 0, 1) * clamp((dur - lt) / 0.25, 0, 1); if (ca <= 0) return;
  const tall = H > W, cy0 = H * (tall ? 0.7 : 0.74), x0 = W * (tall ? 0.07 : 0.06), km = leg.km ? ` · ${leg.km < 10 ? 'a short hop' : `${Math.round(leg.km / (leg.km > 200 ? 10 : 5)) * (leg.km > 200 ? 10 : 5)} km`}` : '';
  ctx.save(); ctx.globalAlpha = ca; ctx.translate(0, (1 - ca) * u * 0.03);
  ctx.font = `700 ${u * 0.034}px ${FONT_UI}`; const sub = `Next stop${km}`; ctx.font = `800 ${u * 0.08}px ${FONT_DISPLAY}`;
  const nw = Math.min(W * 0.86, Math.max(ctx.measureText(r.names[b]).width, u * 0.3) + u * 0.08);
  ctx.fillStyle = 'rgba(16,24,40,.78)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, cy0, nw, u * 0.17, u * 0.03) : ctx.rect(x0, cy0, nw, u * 0.17); ctx.fill();
  ctx.fillStyle = '#ffb86b'; ctx.font = `700 ${u * 0.034}px ${FONT_UI}`; ctx.textBaseline = 'top'; ctx.fillText(sub, x0 + u * 0.04, cy0 + u * 0.025);
  ctx.fillStyle = '#fff'; ctx.font = `800 ${u * 0.07}px ${FONT_DISPLAY}`; ctx.fillText(r.names[b], x0 + u * 0.04, cy0 + u * 0.07, nw - u * 0.08);
  ctx.restore();
}

/* the setting on the review screen */
function mapIntroHTML(P) {
  const route = mapRoute(P); if (!route) return '';
  if (splitOf(P, route)) return splitHTML(P, route); // the split-screen map replaces the intro and the hops
  const on = mapIntroOn(P, route), hops = on && route.length > 1 ? mapHops(P, route).length : 0;
  return `<label class="sw"><input type="checkbox" data-chg="mapIntro" ${on ? 'checked' : ''}> <span>Animated trip map <span class="muted small">· ${route.length > 1 ? `a route through ${route.length} places` : `a pin on ${esc(route[0].name)}`}, names only, no exact spots</span></span></label>
  ${on && route.length > 1 && !P.reel?.tpl ? `<label class="sw sub"><input type="checkbox" data-chg="mapHops" ${P.settings.mapHops !== false ? 'checked' : ''}> <span>Show the map between stops <span class="muted small">· ${hops ? `${plural(hops, 'hop')} to the next place` : 'when the reel moves to a new place'}</span></span></label>` : ''}
  ${splitHTML(P, route)}`;
}
