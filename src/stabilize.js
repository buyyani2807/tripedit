/* ---------- steady shaky clips, on the device ----------
   For each clip in the reel, frames are read about 12 times a second and compared, small and grey (128 px wide), to
   find how far the picture jumped between them. Those jumps add up to the camera's path; a smoothed copy of the path is
   the steady camera we want. While the clip plays, the reel's frame window follows the difference, so the shake is
   taken out and slow, meant movement (a pan, walking forward) stays. The window crops in a little to have room to move.
   Only side-to-side and up-down shake is fixed (not rotation or rolling shutter); a clip that barely shakes is left
   alone. Results are kept with the trip (it.stab), so each clip is checked once. Nothing leaves the phone. */
const STAB_V = 1, STAB_FPS = 12, STAB_W = 128, STAB_MIN = 0.0035, STAB_MAX = 0.05;
const stabUse = (P, it) => P.settings.stab !== false && !it.stabOff && it.stab?.v === STAB_V && !it.stab.err && it.stab.shake >= STAB_MIN;
/* the window's offset at clip time t, as a share of the frame's width and height */
function stabAt(st, t) {
  const f = clamp((t - st.t0) * st.fps, 0, st.dx.length - 1), i = Math.floor(f), j = Math.min(i + 1, st.dx.length - 1), a = f - i;
  return [(st.dx[i] * (1 - a) + st.dx[j] * a) / 1e4, (st.dy[i] * (1 - a) + st.dy[j] * a) / 1e4];
}
/* how far frame b moved from frame a (grey pixels, w x h), searched up to R pixels each way, with a sub-pixel fit */
function stabShift(a, b, w, h, R) {
  const cost = new Float32Array((2 * R + 1) ** 2); let best = 0;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    let s = 0, n = 0;
    for (let y = R; y < h - R; y += 2) { const ra = y * w, rb = (y + dy) * w + dx; for (let x = R; x < w - R; x += 2) { s += Math.abs(b[rb + x] - a[ra + x]); n++; } }
    const k = (dy + R) * (2 * R + 1) + dx + R; cost[k] = s / n; if (cost[k] < cost[best]) best = k;
  }
  const by = Math.floor(best / (2 * R + 1)), bx = best % (2 * R + 1), at = (x, y) => cost[y * (2 * R + 1) + x];
  const sub = (l, c, r) => { const d = l - 2 * c + r; return d > 1e-6 ? clamp(0.5 * (l - r) / d, -0.5, 0.5) : 0; };
  const fx = bx > 0 && bx < 2 * R ? sub(at(bx - 1, by), at(bx, by), at(bx + 1, by)) : 0, fy = by > 0 && by < 2 * R ? sub(at(bx, by - 1), at(bx, by), at(bx, by + 1)) : 0;
  return [bx - R + fx, by - R + fy];
}
/* the camera path of a clip from a to b seconds, and the offsets that steady it */
// onK(share done) may return false to stop early (then null comes back)
async function stabAnalyze(blob, a, b, onK) {
  const url = URL.createObjectURL(blob); let v = null, c = null, mid = null;
  try {
    v = await openVideo(url); await vidReady(v, 10000).catch(() => { }); if (!v.videoWidth) throw new Error('no picture');
    b = Math.min(b, v.duration || b); const n = Math.max(3, Math.round((b - a) * STAB_FPS) + 1), w = STAB_W, h = Math.max(24, Math.round(w * v.videoHeight / v.videoWidth)), R = 8;
    c = canvasOf(w, h); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
    // shrink in two steps: a single big step skips pixels and the fine detail flickers, which throws the matching off
    mid = canvasOf(w * 4, h * 4); const mx2 = mid.getContext('2d'); mx2.imageSmoothingQuality = 'high';
    const px = [0], py = []; py.push(0); let prev = null;
    for (let k = 0; k < n; k++) {
      await seekFrame(v, Math.min(a + k / STAB_FPS, Math.max(0, (v.duration || b) - 0.02)), 8000);
      mx2.drawImage(v, 0, 0, w * 4, h * 4); x.drawImage(mid, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
      for (let i = 0; i < g.length; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
      if (prev) { const [dx, dy] = stabShift(prev, g, w, h, R); px.push(px[px.length - 1] + dx); py.push(py[py.length - 1] + dy); }
      prev = g; if (k % 6 === 5) { await sleep(0); if (onK && onK(k / n) === false) return null; } // let the page breathe
    }
    // the steady path: a gentle average over about a second
    const sg = STAB_FPS * 0.45, rad = Math.ceil(sg * 3), smooth = p => p.map((_, i) => { let s = 0, ws = 0; for (let j = Math.max(0, i - rad); j <= Math.min(p.length - 1, i + rad); j++) { const wt = Math.exp(-((j - i) ** 2) / (2 * sg * sg)); s += p[j] * wt; ws += wt; } return s / ws; });
    const sx = smooth(px), sy = smooth(py);
    let ox = px.map((p, i) => (p - sx[i]) / w), oy = py.map((p, i) => (p - sy[i]) / h);
    const shake = Math.sqrt(ox.reduce((s, q, i) => s + q * q + oy[i] * oy[i], 0) / ox.length), mx = Math.max(...ox.map(Math.abs), ...oy.map(Math.abs));
    if (mx > STAB_MAX) { const k = STAB_MAX / mx; ox = ox.map(q => q * k); oy = oy.map(q => q * k); } // a very rough clip: steadied as far as the crop allows
    const room = Math.min(mx, STAB_MAX);
    if (stabAnalyze.debug) stabAnalyze.debug = { px, py };
    return { v: STAB_V, t0: Math.round(a * 100) / 100, t1: Math.round(b * 100) / 100, fps: STAB_FPS, dx: ox.map(q => Math.round(q * 1e4)), dy: oy.map(q => Math.round(q * 1e4)), shake: Math.round(shake * 1e5) / 1e5, z: Math.round((1 + 2 * room + 0.01) * 1000) / 1000 };
  } finally { freeCanvas(c); freeCanvas(mid); shutVideo(v); URL.revokeObjectURL(url); }
}
/* the part of each reel clip to check (all of a short clip, else the parts used, with a second either side) */
function stabTodo(P) {
  const want = new Map();
  for (const c of [P.reel, ...(P.cuts || [])].filter(Boolean)) for (const g of c.segs || []) {
    const it = itemById(g.id); if (it?.type !== 'video' || it.stabOff) continue;
    const a = g.in || 0, b = a + g.dur, w = want.get(it) || [a, b]; want.set(it, [Math.min(w[0], a), Math.max(w[1], b)]);
  }
  const out = [];
  for (const [it, [a, b]] of want) {
    const D = it.dur || b, A = D <= 15 ? 0 : Math.max(0, a - 1), B = D <= 15 ? D : Math.min(D, b + 1), st = it.stab;
    if (st?.v === STAB_V && st.t0 <= a + 0.01 && st.t1 >= Math.min(b, D) - 0.05) continue;
    out.push({ it, a: A, b: B });
  }
  return out;
}
const stabStatus = P => {
  const clips = [...new Set((P.reel?.segs || []).map(g => itemById(g.id)).filter(i => i?.type === 'video'))], r = S.stabRun;
  if (P.settings.stab === false) return 'off';
  if (r?.busy && r.P === P) return `checking ${Math.min(r.done + 1, r.total)} of ${r.total}…`;
  const checked = clips.filter(i => i.stab?.v === STAB_V), steady = checked.filter(i => stabUse(P, i)).length;
  return checked.length ? `${steady ? `${plural(steady, 'clip')} steadied` : 'no shaky clips found'} of ${plural(checked.length, 'clip')} checked` : 'checks each clip on this device';
};
async function runStab(P) {
  if (!P || P.settings.stab === false || (S.stabRun?.busy && S.stabRun.P === P)) return;
  const todo = stabTodo(P); if (!todo.length) return;
  const r = S.stabRun = { busy: true, done: 0, total: todo.length, P }, paint = () => { const el = $('#stabTxt'); if (el) el.textContent = stabStatus(P); };
  paint();
  for (const { it, a, b } of todo) {
    if (S.project !== P || P.settings.stab === false || S.stabRun !== r) break;
    if (heavySkipped('stab', it.id)) { it.stab = { v: STAB_V, err: 1, t0: a, t1: b, shake: 0 }; r.done++; paint(); continue; }
    try { const blob = await getBlob(it); if (blob) it.stab = await heavyStep('stab', it.id, () => stabAnalyze(blob, a, b)); }
    catch (e) { console.warn('steadying', e); it.stab = { v: STAB_V, err: 1, t0: a, t1: b, shake: 0 }; }
    r.done++; paint(); if (S.project === P) saveProject();
  }
  r.busy = false; paint(); if (S.project === P) { dropRendered(); saveProject(); }
}
A.stabOne = (d, el) => { const it = itemById(d.id); if (!it) return; it.stabOff = !el.checked; dropRendered(); saveProject(); if (el.checked) runStab(S.project); };
Object.assign(window.TripEdit, { moodOf, mapHops, mapTime, placeByName, stabAnalyze, stabTodo, runStab, stabAt, faceBox, needsFix }); // handy for testing
