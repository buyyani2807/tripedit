/* ---------- best shots: group duplicates and near-duplicates, pick the strongest frame of each ----------
   Everything runs on this device (MediaPipe face detector + face landmarker in public/vendor). Originals are never changed:
   a photo that loses to a better take is only left out of the album and reel, and the person can swap or keep it. */
const FACE_V = 2, FACE_MAX = 1600;
let FACES = null;
function faceTools() {
  if (!FACES) FACES = mpVision().then(async ({ m, fs }) => {
    const det = await m.FaceDetector.createFromOptions(fs, { baseOptions: { modelAssetPath: vendorURL('models/blaze_face_short_range.tflite'), delegate: 'CPU' }, runningMode: 'IMAGE', minDetectionConfidence: 0.55 });
    const lm = await m.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: vendorURL('models/face_landmarker.task'), delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1, outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.35 });
    return { det, lm };
  }).catch(e => { FACES = null; throw e; });
  return FACES;
}
const idle = () => new Promise(r => setTimeout(r, 0));
const r3 = v => Math.round(v * 1000) / 1000;
/* square tiles with overlap, so a face is never only half inside every tile */
function faceTiles(W, H, ts) {
  const nx = Math.max(1, Math.ceil((W - ts) / (ts * 0.7)) + 1), ny = Math.max(1, Math.ceil((H - ts) / (ts * 0.7)) + 1), out = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push([nx > 1 ? Math.round(i * (W - ts) / (nx - 1)) : 0, ny > 1 ? Math.round(j * (H - ts) / (ny - 1)) : 0, Math.min(ts, W), Math.min(ts, H)]);
  return out;
}
function faceNms(list) {
  const keep = [];
  for (const f of [...list].sort((a, b) => b.s - a.s)) {
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
    if (keep.every(k => Math.abs(cx - (k.x + k.w / 2)) > Math.max(k.w, f.w) * 0.5 || Math.abs(cy - (k.y + k.h / 2)) > Math.max(k.h, f.h) * 0.5)) keep.push(f);
  }
  return keep;
}
/* Small faces in group photos vanish when the whole frame is shrunk to the detector's input, so the photo is also
   searched in overlapping tiles (about 2x2, then 3x3), stopping as soon as the faces found are big enough that smaller ones would be bystanders. */
async function faceScan(c, skin, pts) {
  const { det, lm } = await faceTools();
  const W = c.width, H = c.height, M = Math.max(W, H), raw = [], tile = canvasOf(8, 8), tx = tile.getContext('2d', { willReadFrequently: true });
  // a coarse map of skin-coloured areas: tiles with no skin at all are skipped (most of a landscape, sky, sea)
  const G = 48, gm = scaled(c, G), gd = gm.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, gm.width, gm.height).data, gw = gm.width, gh = gm.height, sk = new Uint8Array(gw * gh);
  for (let i = 0; i < sk.length; i++) { const r = gd[i * 4], g = gd[i * 4 + 1], b = gd[i * 4 + 2], cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b; sk[i] = cb >= 72 && cb <= 132 && cr >= 132 && cr <= 178 && r > b ? 1 : 0; }
  freeCanvas(gm);
  const skinIn = (x, y, w, h) => { let n = 0; for (let j = Math.floor(y / H * gh); j < Math.min(gh, Math.ceil((y + h) / H * gh)); j++) for (let i = Math.floor(x / W * gw); i < Math.min(gw, Math.ceil((x + w) / W * gw)); i++) n += sk[j * gw + i]; return n; };
  let kept = [];
  for (let n = 1; n <= 3; n++) {
    const ts = Math.min(W, H, Math.round(M / n * 1.2));
    for (const [x, y, w, h] of n === 1 ? [[0, 0, W, H]] : faceTiles(W, H, ts)) {
      if (n > 1 && !skinIn(x, y, w, h)) continue;
      // the detector looks at 128 px anyway: handing it a small copy saves most of the time
      const k = Math.min(1, 320 / Math.max(w, h)), tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k));
      tile.width = tw; tile.height = th; tx.drawImage(c, x, y, w, h, 0, 0, tw, th);
      for (const d of det.detect(tile).detections) { const b = d.boundingBox; raw.push({ x: x + b.originX / k, y: y + b.originY / k, w: b.width / k, h: b.height / k, s: d.categories[0]?.score || 0 }); }
    }
    await idle();
    kept = faceNms(raw); const big = Math.max(0, ...kept.map(f => f.w));
    if (big && 0.45 * big >= M / n * 0.11) break;       // the faces that matter are already large enough to be found
    if (n >= 2 && !kept.length && skin < 0.004) break;    // no sign of people at all
  }
  freeCanvas(tile);
  // look closely at each face: eyes, smile, which way it faces, sharpness and light
  const crop = canvasOf(256, 256), cx2 = crop.getContext('2d', { willReadFrequently: true }), out = [];
  for (const f of kept.sort((a, b) => b.w - a.w).slice(0, 16)) {
    const side = Math.max(f.w, f.h) * 2, ox = f.x + f.w / 2 - side / 2, oy = f.y + f.h / 2 - side / 2;
    cx2.fillStyle = '#000'; cx2.fillRect(0, 0, 256, 256); cx2.drawImage(c, ox, oy, side, side, 0, 0, 256, 256);
    let r = null; try { r = lm.detect(crop); } catch (e) { }
    const L = r?.faceLandmarks?.[0], B = r?.faceBlendshapes?.[0]?.categories;
    if (!L && f.s < 0.8) continue; // not confirmed as a face
    const face = { x: r3(f.x / M), y: r3(f.y / M), w: r3(f.w / M), h: r3(f.h / M), s: r3(f.s), lm: !!L };
    face.cut = f.x < W * 0.005 || f.y < H * 0.005 || f.x + f.w > W * 0.995 || f.y + f.h > H * 0.995;
    if (L && B) {
      const bs = k => B.find(x => x.categoryName === k)?.score || 0;
      face.bl = r3((bs('eyeBlinkLeft') + bs('eyeBlinkRight')) / 2); face.sm = r3((bs('mouthSmileLeft') + bs('mouthSmileRight')) / 2); face.jaw = r3(bs('jawOpen'));
      face.gz = r3(Math.max(bs('eyeLookInLeft'), bs('eyeLookOutLeft'), bs('eyeLookInRight'), bs('eyeLookOutRight'), (bs('eyeLookUpLeft') + bs('eyeLookUpRight')) / 2));
      const l = L[234], rr = L[454], no = L[1], ey = (L[33].y + L[263].y) / 2, ch = L[152].y;
      face.yaw = r3(clamp(Math.abs((no.x - l.x) / ((rr.x - l.x) || 1e-3) - 0.5) * 2, 0, 1)); face.pd = r3(Math.abs((no.y - ey) / ((ch - ey) || 1e-3) - 0.42));
    }
    // sharpness and brightness of the face itself, on a small copy (so sensor noise doesn't count as detail), relative to its contrast
    const k = Math.min(1, 40 / (f.w * 0.7)), fw = Math.max(8, Math.round(f.w * 0.7 * k)), fh = Math.max(8, Math.round(f.h * 0.7 * k)), fc = canvasOf(fw, fh);
    fc.getContext('2d').drawImage(c, f.x + f.w * 0.15, f.y + f.h * 0.15, f.w * 0.7, f.h * 0.7, 0, 0, fw, fh);
    const d = fc.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, fw, fh).data, Y = new Float32Array(fw * fh); let sum = 0;
    for (let i = 0; i < Y.length; i++) { Y[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; sum += Y[i]; }
    let v = 0, vm = 0, vn = 0, ss = 0; const mu = sum / Y.length;
    for (let i = 0; i < Y.length; i++) ss += (Y[i] - mu) ** 2;
    for (let y = 1; y < fh - 1; y++) for (let x = 1; x < fw - 1; x++) { const i = y * fw + x, q = 4 * Y[i] - Y[i - 1] - Y[i + 1] - Y[i - fw] - Y[i + fw]; v += q * q; vm += q; vn++; }
    face.fs = r3(vn ? (v / vn - (vm / vn) ** 2) / Math.max(25, ss / Y.length) : 0); face.lu = Math.round(mu); freeCanvas(fc);
    out.push(face);
    // eye and mouth centres in this canvas, for matching the same person across photos (people.js); kept out of it.fa
    if (pts) { const av = ix => { let x = 0, y = 0; for (const i of ix) { x += L[i].x; y += L[i].y; } return [ox + x / ix.length * side, oy + y / ix.length * side]; };
      pts.push(L ? [av([33, 133, 159, 145]), av([362, 263, 386, 374]), av([13, 14, 61, 291])] : null); }
  }
  freeCanvas(crop);
  return out;
}
/* read faces (and the framing grid, for trips imported before it existed) for one photo; stored with the trip so it runs once */
async function analyzeFaces(it, people) {
  const blob = await getBlob(it).catch(() => null);
  let src = null;
  try { src = blob ? await decodeImage(blob) : null; } catch (e) { }
  if (!src && S.thumbs.get(it.id)) { const im = new Image(); im.src = S.thumbs.get(it.id); await im.decode(); src = im; }
  if (!src) throw new Error('photo not available');
  const c = scaled(src, FACE_MAX); if (src.close) src.close();
  try {
    if (!it.m.tg) { const sm = scaled(c, 256); it.m.tg = analyzeCanvas(sm).tg; freeCanvas(sm); }
    const pts = people ? [] : null, f = await faceScan(c, it.m.skin || 0, pts);
    it.fa = { v: FACE_V, f };
    if (people) await faceDescs(it, c, f, pts);
    const big = mainFaces(it.fa).length; if (big > (it.m.faces || 0)) it.m.faces = big;
  } finally { freeCanvas(c); }
}
/* true when someone in the photo has their eyes shut (only the main faces count, not a small face far behind) */
function eyesShut(fa) { return fa?.v === FACE_V && mainFaces(fa).some(f => f.lm && faceScore(f, 0).closed); }
const mainFaces = fa => { const f = (fa?.f || []).filter(x => x.lm || x.s >= 0.8), mx = Math.max(0, ...f.map(x => x.w)); return f.filter(x => x.w >= 0.45 * mx); };
function matchFaces(A, B) {
  const pairs = [];
  for (const a of A) for (const b of B) {
    const d = Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) / Math.max(a.w, b.w), q = a.w / b.w;
    if (d < 0.9 && q > 0.6 && q < 1.65) pairs.push([d, a, b]);
  }
  const ua = new Set(), ub = new Set(), out = [];
  for (const [d, a, b] of pairs.sort((x, y) => x[0] - y[0])) if (!ua.has(a) && !ub.has(b)) { ua.add(a); ub.add(b); out.push([a, b]); }
  return out;
}
/* the same people in the same places? (only once both photos have been checked for faces) */
function faceCompat(a, b) {
  if (a.fa?.v !== FACE_V || b.fa?.v !== FACE_V) return true;
  const A = mainFaces(a.fa), B = mainFaces(b.fa);
  if (!A.length && !B.length) return true;
  if (!A.length || !B.length) return 'one'; // people in one, none in the other
  const n = Math.max(A.length, B.length), m = matchFaces(A, B).length;
  return m / n >= 0.5 && Math.abs(A.length - B.length) <= Math.max(1, Math.round(n / 3));
}
/* how alike two frames are: correlation of brightness changes across a 12x12 grid, allowing a one-cell shift for hand shake.
   Exposure changes and blur barely move it; a different moment (people moved, new subject) does. */
function frameSim(a, b) {
  const A = a.m.tg, B = b.m.tg; if (!A || !B) return null;
  let best = -1;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, la = 0, lb = 0, laa = 0, lbb = 0, lab = 0;
    for (let y = 1; y < 11; y++) for (let x = 1; x < 11; x++) {
      const i = y * 12 + x, j = (y + dy) * 12 + x + dx, va = A[i], vb = B[j];
      la += va; lb += vb; laa += va * va; lbb += vb * vb; lab += va * vb;
      if (x < 10) { const ga = A[i + 1] - va, gb = B[j + 1] - vb; sa += ga; sb += gb; saa += ga * ga; sbb += gb * gb; sab += ga * gb; n++; }
      if (y < 10) { const ga = A[i + 12] - va, gb = B[j + 12] - vb; sa += ga; sb += gb; saa += ga * ga; sbb += gb * gb; sab += ga * gb; n++; }
    }
    const corr = (s, t, ss, tt, st, k) => { const v1 = ss / k - (s / k) ** 2, v2 = tt / k - (t / k) ** 2; return v1 < 0.5 || v2 < 0.5 ? (v1 < 0.5 && v2 < 0.5 ? 1 : 0) : (st / k - s / k * t / k) / Math.sqrt(v1 * v2); };
    const g = corr(sa, sb, saa, sbb, sab, n), l = corr(la, lb, laa, lbb, lab, 100);
    best = Math.max(best, Math.min(g, l + 0.02));
  }
  return best;
}
/* How two photos relate: 'dup' (same file content), 'near' (another take of the same shot), 'weak' (close enough to stay in a
   group that already holds a stronger match) or null. Takes far apart in time must look more alike to count. */
function shotLink(a, b, loose) {
  let gap = Math.abs(a.time - b.time); if (gap > 10 * MIN) return null;
  // no capture time: the file's own date is often just when it was picked or downloaded, so being close says nothing
  if (a.timeSrc === 'file' || b.timeSrc === 'file') gap = 10 * MIN;
  const hd = ham(a, b), sd = sigDist(a, b);
  if (hd <= 3 && sd < 0.025) return 'dup';
  const s = frameSim(a, b);
  let lvl;
  if (s == null) { // trips imported before the framing grid: the older, stricter rules
    lvl = (gap <= 3e3 && hd <= 18 && sd < 0.1) || (gap <= 90e3 && hd <= 12 && sd < 0.09) || (hd <= 8 && sd < 0.06) ? 'near' : (gap <= 90e3 && hd <= 18 && sd < 0.12) ? 'weak' : null;
  } else {
    const t = (gap <= 5e3 ? 0.8 : gap <= 90e3 ? 0.86 : 0.93) - (loose ? 0.05 : 0);
    lvl = s >= t ? 'near' : s >= t - 0.08 ? 'weak' : null;
  }
  if (lvl && !loose) {
    const fc = faceCompat(a, b);
    // in a fast burst a shaken frame can hide the faces the detector found in its sharp neighbours, so that alone doesn't split it
    if (!fc || (fc === 'one' && !(gap <= 5e3 && s != null && s >= 0.9))) return null;
  }
  return lvl;
}
/* Groups by linking the strongest pairs first; two groups join only if every photo in one goes with every photo in the other,
   so a chain of small changes can't drag a different moment into a burst. */
function groupSimilar(photos, loose) {
  const s = [...photos].sort((a, b) => a.time - b.time), idx = new Map(s.map((x, i) => [x, i])), link = new Map(), edges = [];
  const key = (i, j) => i < j ? i * 100003 + j : j * 100003 + i;
  for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length && s[j].time - s[i].time <= 10 * MIN; j++) {
    const l = shotLink(s[i], s[j], loose); if (!l) continue; link.set(key(i, j), l);
    if (l !== 'weak') edges.push([l === 'dup' ? 2 : 1 + (frameSim(s[i], s[j]) ?? 0.5) / 2, i, j]);
  }
  const grp = s.map((_, i) => [i]), of = s.map((_, i) => i);
  for (const [, i, j] of edges.sort((a, b) => b[0] - a[0])) {
    const gi = of[i], gj = of[j]; if (gi === gj) continue;
    const A = grp[gi], B = grp[gj]; if (A.length + B.length > 40) continue;
    if (!A.every(x => B.every(y => link.has(key(x, y))))) continue;
    for (const y of B) { A.push(y); of[y] = gi; } grp[gj] = [];
  }
  return grp.filter(g => g.length).map(g => {
    const items = g.map(i => s[i]).sort((a, b) => a.time - b.time); let kind = 'similar';
    if (items.length > 1) {
      const ls = []; for (let x = 0; x < g.length; x++) for (let y = x + 1; y < g.length; y++) ls.push(link.get(key(g[x], g[y])));
      kind = ls.every(l => l === 'dup') ? 'dup' : items[items.length - 1].time - items[0].time <= 8e3 && items.every(i => i.timeSrc !== 'file') ? 'burst' : 'similar';
    }
    return { items, kind };
  });
}
/* ---------- which take is best ---------- */
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function faceScore(f, slotMaxFs) {
  const sm = f.sm ?? 0, eo = f.lm ? 1 - smooth(0.38 + 0.05 * sm, 0.55 + 0.05 * sm, f.bl) : 0.5; // big smiles narrow the eyes a little
  const look = f.lm ? clamp(1 - 1.5 * Math.max(0, f.yaw - 0.15) - 1.2 * Math.max(0, f.pd - 0.16) - 0.8 * Math.max(0, f.gz - 0.5), 0, 1) : 0.3;
  const fsh = slotMaxFs > 0 ? clamp(1 + Math.log(Math.max(f.fs, 1e-3) / slotMaxFs) / Math.log(3), 0, 1) : 0.7;
  const lit = clamp(1 - Math.abs(f.lu - 140) / 110, 0, 1), conf = f.lm ? clamp((f.s - 0.5) / 0.4, 0, 1) : 0.3;
  const awkward = f.lm && f.jaw > 0.45 && sm < 0.25 ? 0.12 : 0;
  let s = 0.34 * eo + 0.2 * clamp(sm / 0.6, 0, 1) + 0.18 * look + 0.12 * fsh + 0.08 * lit + 0.08 * conf - awkward;
  if (eo < 0.4) s = Math.min(s, 0.3); // closed eyes spoil a face whatever else is right
  return { s, closed: eo < 0.4, away: look < 0.45, smile: sm > 0.35, cut: !!f.cut, soft: fsh < 0.45 };
}
const exposureOf = m => clamp(1 - Math.abs(m.mean - 120) / 120 - (m.hi + m.lo) * 2.5, 0, 1);
/* Scores every take in a group (it._bs), notes what is wrong with each (it._flaws) and why the winner won (it._bwhy).
   With people, everyone counts: the score leans on the worst-off faces, so one great smile can't outweigh several blinks. */
function rankGroup(g) {
  // sharpness relative to contrast (a darker copy of the same frame isn't blurrier), brightness relative to the group's usual
  const shN = i => i.m.sharp / Math.max(64, i.m.contrast ** 2), maxSh = Math.max(...g.map(shN), 1e-3);
  const means = g.map(i => i.m.mean).sort((a, b) => a - b), mid = means[(means.length - 1) >> 1] || 120;
  const exOf = i => 0.6 * clamp(1 - Math.abs(Math.log(Math.max(i.m.mean, 1) / mid)) * 1.5, 0, 1) + 0.4 * exposureOf(i.m);
  const checked = g.every(i => i.fa?.v === FACE_V);
  const ff = i => checked ? mainFaces(i.fa) : [];
  // follow each person across the takes by where they stand
  const slots = [];
  if (checked) for (const i of [...g].sort((a, b) => ff(b).length - ff(a).length)) {
    const used = new Set();
    for (const f of ff(i)) {
      let best = null, bd = 0.9;
      for (const sl of slots) { if (used.has(sl)) continue; const r = sl.ref, d = Math.hypot(r.x + r.w / 2 - f.x - f.w / 2, r.y + r.h / 2 - f.y - f.h / 2) / Math.max(r.w, f.w); if (d < bd) { bd = d; best = sl; } }
      if (!best) { best = { ref: f, by: new Map() }; slots.push(best); }
      used.add(best); best.by.set(i, f);
    }
  }
  const core = slots.filter(sl => sl.by.size >= Math.max(1, g.length * 0.4));
  core.forEach(sl => sl.maxFs = Math.max(...[...sl.by.values()].map(f => f.fs || 0)));
  for (const i of g) {
    const sharp = clamp(1 + Math.log(Math.max(shN(i), 1e-6) / maxSh) / Math.log(4), 0, 1), ex = exOf(i), fl = [];
    let score;
    if (core.length) {
      const fs = core.map(sl => sl.by.has(i) ? faceScore(sl.by.get(i), sl.maxFs) : { s: 0.12, missing: true });
      const vals = fs.map(x => x.s).sort((a, b) => a - b), worst = vals.slice(0, Math.ceil(vals.length / 3));
      const agg = 0.5 * vals.reduce((a, b) => a + b, 0) / vals.length + 0.5 * worst.reduce((a, b) => a + b, 0) / worst.length;
      const n = core.length, closed = fs.filter(x => x.closed).length, away = fs.filter(x => x.away).length, miss = fs.filter(x => x.missing).length, cut = fs.filter(x => x.cut).length;
      const smiles = fs.filter(x => x.smile).length;
      score = 0.62 * agg + 0.18 * sharp + 0.1 * ex + 0.1 * (1 - cut / n);
      if (closed) fl.push(n === 1 ? 'Eyes closed' : `${closed} blinking`);
      if (away) fl.push(n === 1 ? 'Looking away' : `${away} looking away`);
      if (miss) fl.push(n === 1 ? 'Face hidden' : `${plural(miss, 'face')} hidden or turned`);
      if (cut) fl.push('Face cut off');
      i._bwhy = [n === 1 ? (closed ? '' : 'Eyes open') : closed ? '' : 'Everyone’s eyes open', smiles && smiles >= n / 2 ? (n === 1 ? 'smiling' : 'smiles') : '', !away && !miss && n > 1 ? 'all facing the camera' : ''].filter(Boolean);
    } else {
      const comp = clamp(1 - Math.min(Math.abs(i.m.fx - 1 / 3), Math.abs(i.m.fx - 2 / 3), Math.abs(i.m.fx - 0.5)) * 3, 0, 1) * 0.6 + 0.4 * clamp(1 - (i.m.hi + i.m.lo) * 4, 0, 1);
      score = 0.5 * sharp + 0.3 * ex + 0.2 * comp; i._bwhy = [];
    }
    if (sharp < 0.5) fl.push('Blurry'); else if (sharp < 0.8) fl.push('Softer');
    if (i.m.mean < 70 || i.m.lo > 0.12) fl.push('Too dark'); else if (i.m.mean > 200 || i.m.hi > 0.15) fl.push('Too bright');
    else if (i.m.mean < mid * 0.78) fl.push('Darker'); else if (i.m.mean > mid * 1.28) fl.push('Brighter');
    i._bs = score; i._flaws = fl; i._sharpRel = sharp;
  }
  const out = [...g].sort((a, b) => b._bs - a._bs), top = out[0];
  if (top) { const w = top._bwhy; if (top._sharpRel >= 0.97) w.push('sharpest'); if (!w.length) w.push(exOf(top) >= Math.max(...g.map(exOf)) - 0.02 ? 'best lit' : 'best overall'); top._bwhy = w; }
  return out;
}
const whyText = w => { const s = w.join(', '); return s.charAt(0).toUpperCase() + s.slice(1); };

/* ---------- checking faces before the Best shots screen ---------- */
// photos that might belong to a group (judged loosely, before faces are known) and haven't been checked yet
function needFaces(P) {
  if (S.faceOff) return [];
  const photos = ready(P).filter(i => i.type === 'photo');
  // look-alikes (to pick the best take) and every photo that may have people in it (closed eyes keep a photo out of the picks)
  const look = new Set(groupSimilar(photos, true).filter(g => g.items.length > 1).flatMap(g => g.items));
  return photos.filter(i => (look.has(i) || i.m?.faces > 0 || i.m?.skin > 0.015) && i.fa?.v !== FACE_V && !i.faErr);
}
async function runBestCheck(P) {
  if (S.bestRun?.P === P) return S.bestRun.job;
  const todo = needFaces(P); if (!todo.length) return;
  const run = S.bestRun = { P, done: 0, total: todo.length, failed: false };
  run.job = (async () => {
    try { await faceTools(); } catch (e) { run.failed = S.faceOff = true; console.warn(e); }
    for (const it of todo) {
      if (S.project !== P) break;
      if (!run.failed) { try { await analyzeFaces(it); } catch (e) { it.faErr = true; console.warn('faces', it.name, e); } }
      run.done++; paintBestProg(); await idle();
    }
  })().finally(() => { if (S.bestRun === run) S.bestRun = null; if (S.project === P) { curate(P); saveProject(); if (S.view === 'best') refresh(); } });
  return run.job;
}

/* ---------- Best shots screen: between Upload and Review ---------- */
function bestProgHTML() {
  const r = S.bestRun; if (!r || r.P !== S.project) return S.faceOff ? '<p class="note">The face check couldn’t load on this device, so these picks are based on sharpness, light and framing.</p>' : '';
  return `<div class="note">Checking faces in similar photos on this device… ${r.done} of ${r.total}<div class="bar" style="margin-top:6px"><span style="width:${Math.round(r.done / r.total * 100)}%"></span></div></div>`;
}
function paintBestProg() { const el = $('#bestprog'); if (el && S.view === 'best') el.innerHTML = bestProgHTML() + (S.running ? bgProgress() : ''); }
function viewBest() {
  const P = S.project; curate(P);
  const groups = P._groups || [], extra = groups.reduce((s, g) => s + g.items.length - 1 - g.keep.length, 0), busy = S.bestRun?.P === P;
  const kindLbl = { dup: 'exact copies', burst: 'burst', similar: 'repeated takes' };
  main.innerHTML = `<section class="band"><div class="wrap" style="max-width:900px">${dscBar('trip')}
    <h1>Best shots</h1>
    <p class="muted">${groups.length ? `TripEdit found ${plural(groups.length, 'group')} of duplicate or near-identical photos and kept the best take of each: eyes open, natural smiles, faces in view, sharp and well lit. ${extra ? `The other ${plural(extra, 'take')} stay out of the album and reel.` : ''} Tap another take to use it instead, or Keep to include it too. Nothing is deleted.` : busy ? 'Looking for duplicates and repeated takes…' : 'No duplicates or repeated takes found: every photo is its own moment.'}</p>
    <div id="bestprog">${bestProgHTML()}${S.running ? bgProgress() : ''}</div>
    <div class="bgrps">${groups.map(g => {
      const it = g.best;
      return `<article class="bgrp card" data-g="${g.id}">
        <div class="row" style="justify-content:space-between"><strong>${plural(g.items.length, 'photo')} · ${kindLbl[g.kind] || 'similar'}</strong><span class="small muted">${esc(dayLabel(P, it._day))} · ${fmtTime(g.items[0].time)}</span></div>
        <button class="bmain" data-act="sheet" data-id="${it.id}" aria-label="Open the picked photo">${img(it.id, 'Picked photo')}<span class="chip lock">${STAR} ${it.gpick ? 'Your pick' : 'Best pick'}</span></button>
        <p class="small" style="margin:6px 0 8px">${it.gpick ? 'You chose this take.' : esc(whyText(it._bwhy || []) || 'Best overall')}.${it._flaws?.length ? ` <span class="muted">(${esc(it._flaws.join(', '))})</span>` : ''}${g.keep.length ? ` Also keeping ${plural(g.keep.length, 'more take')}.` : ''}</p>
        <div class="bstrip">${g.items.map(x => {
          const on = x === it, kept = g.keep.includes(x);
          return `<div class="bt ${on ? 'on' : ''} ${kept ? 'kept' : ''}"><button class="bimg" data-act="bestUse" data-g="${g.id}" data-id="${x.id}" aria-label="${on ? 'Picked' : 'Use this take instead'}" aria-pressed="${on}">${img(x.id)}</button>
            <small>${on ? 'Picked' : kept ? 'Kept too' : esc(x.excluded ? 'Skipped' : (x._flaws || []).slice(0, 2).join(', ') || 'Fine')}</small>
            ${on ? '' : `<button class="chip bkeep" data-act="bestKeep" data-id="${x.id}" aria-pressed="${kept}">${kept ? '✓ Kept' : '+ Keep'}</button>`}</div>`;
        }).join('')}</div></article>`;
    }).join('')}</div>
    <div class="cta"><button class="btn primary big" data-act="bestDone">${P.reel ? 'Update my reel' : 'Make my reel'}</button><span class="muted small">${plural((P._picks || []).length, 'photo')} picked${busy ? ' · picks may still change while faces are checked' : ''}</span></div>
  </div></section>`;
  runBestCheck(P);
}
function bestRefresh() { const y = scrollY; refresh(); scrollTo(0, y); }
/* use another take as the group's pick; the reel, cover and carousel follow it */
function useTake(P, g, alt) {
  const cur = g.best; if (cur === alt) return;
  g.items.forEach(i => i.gpick = false); alt.gpick = true; alt.gkeep = false; alt.excluded = false;
  if (cur.locked) { alt.locked = true; cur.locked = false; }
  if (!cur.gkeep) { const swapId = a => a === cur.id ? alt.id : a;
    P.albumOrder = P.albumOrder.map(swapId); if (P.coverId === cur.id) P.coverId = alt.id; if (P.carouselIds) P.carouselIds = P.carouselIds.map(swapId);
    allCuts(P).forEach(c => c.segs.forEach(s => { if (s.id === cur.id) s.id = alt.id; })); }
}
A.bestUse = d => {
  const P = S.project, g = P._groups.find(x => x.id === d.g), alt = itemById(d.id); if (!g || !alt) return;
  useTake(P, g, alt); curate(P); saveProject(); bestRefresh(); toast('Using this take');
};
A.bestKeep = d => { const P = S.project, it = itemById(d.id); it.gkeep = !it.gkeep; if (it.gkeep) it.excluded = false; curate(P); if (P.reel) P.reelStale = true; saveProject(); bestRefresh(); toast(it.gkeep ? 'Kept this take too' : 'Left this take out'); };
A.bestDone = () => {
  const P = S.project; curate(P); remakeReel(P); saveProject(true); go('review');
  toast(`Picked ${P._picks.length} photos and planned a ${Math.round(reelLength(P))}s reel`);
};
Object.assign(window.TripEdit, { groupSimilar, rankGroup, frameSim, analyzeFaces, runBestCheck, needFaces, getBlob }); // handy for testing
