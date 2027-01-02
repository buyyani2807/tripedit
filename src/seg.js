/* ---------- on-device subject finding (MediaPipe, runs in the browser; the photo is never uploaded) ---------- */
const vendorURL = p => new URL('vendor/' + p, location.href).href;
let MP = null, SEG = null, TAPSEG = null;
function mpVision() {
  if (!MP) MP = (async () => {
    const m = await import(vendorURL('mediapipe/vision_bundle.mjs'));
    const fs = await m.FilesetResolver.forVisionTasks(vendorURL('mediapipe/wasm'));
    return { m, fs };
  })().catch(e => { MP = null; throw new Error('The subject finder couldn’t load (' + e.message + ')'); });
  return MP;
}
function peopleSegmenter() {
  if (!SEG) SEG = mpVision().then(({ m, fs }) => m.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: vendorURL('models/selfie_multiclass.tflite'), delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true })).catch(e => { SEG = null; throw e; });
  return SEG;
}
function tapSegmenter() {
  if (!TAPSEG) TAPSEG = mpVision().then(({ m, fs }) => (m.InteractiveSegmenterLegacy || m.InteractiveSegmenter).createFromOptions(fs, { baseOptions: { modelAssetPath: vendorURL('models/magic_touch.tflite'), delegate: 'CPU' }, outputCategoryMask: false, outputConfidenceMasks: true })).catch(e => { TAPSEG = null; throw e; });
  return TAPSEG;
}
const SEG_SIZE = 1024; // working size of the stored subject mask
/* people: 1 - background confidence of the multiclass selfie model */
async function findPeople(c) {
  const seg = await peopleSegmenter(), r = seg.segment(c), m = r.confidenceMasks[0], a = m.getAsFloat32Array(), out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = 1 - a[i];
  const w = m.width, h = m.height; r.confidenceMasks.forEach(x => x.close()); return { a: out, w, h };
}
/* any object: the interactive model segments whatever is under the tapped point */
async function findAt(c, u, v) {
  const seg = await tapSegmenter();
  return new Promise((res, rej) => { try { seg.segment(c, { keypoint: { x: u, y: v } }, r => { const m = r.confidenceMasks[0], a = m.getAsFloat32Array().slice(); res({ a, w: m.width, h: m.height }); r.confidenceMasks.forEach(x => x.close()); }); } catch (e) { rej(e); } });
}
/* keep only the blob under the finger: the tap model sometimes lights up unrelated bits elsewhere */
function keepTapped(m, u, v) {
  const { a, w, h } = m, seen = new Uint8Array(w * h), st = [];
  let s0 = Math.min(h - 1, Math.floor(v * h)) * w + Math.min(w - 1, Math.floor(u * w));
  if (a[s0] < 0.5) { let best = 0; for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) { const x = s0 % w + dx, y = ((s0 / w) | 0) + dy; if (x >= 0 && y >= 0 && x < w && y < h && a[y * w + x] > best) { best = a[y * w + x]; s0 = y * w + x; } } if (best < 0.5) return { a: new Float32Array(w * h), w, h }; }
  st.push(s0); seen[s0] = 1;
  while (st.length) { const i = st.pop(), x = i % w, y = (i / w) | 0; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && !seen[j] && a[j] > 0.35) { seen[j] = 1; st.push(j); } }
  const out = new Float32Array(w * h); for (let i = 0; i < out.length; i++) if (seen[i]) out[i] = a[i]; else { const x = i % w, y = (i / w) | 0; let near = 0; for (const j of [i - 1, i + 1, i - w, i + w]) if (j >= 0 && j < out.length && seen[j]) near = 1; if (near) out[i] = a[i]; }
  return { a: out, w, h };
}
/* guided filter: snaps the soft model mask to real edges in the photo (hair, shoulders, railings) */
function guidedFilter(I, p, w, h, r, eps) {
  const mean = a => boxBlurMask(a, w, h, r), n = w * h, Ip = new Float32Array(n), II = new Float32Array(n);
  for (let i = 0; i < n; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
  const mI = mean(I), mp = mean(p), mIp = mean(Ip), mII = mean(II), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) { const cov = mIp[i] - mI[i] * mp[i], vr = mII[i] - mI[i] * mI[i]; A[i] = cov / (vr + eps); B[i] = mp[i] - A[i] * mI[i]; }
  const mA = mean(A), mB = mean(B), q = new Float32Array(n);
  for (let i = 0; i < n; i++) q[i] = clamp(mA[i] * I[i] + mB[i], 0, 1);
  return q;
}
/* build the stored mask (greyscale canvas, white = subject) from the photo and the chosen subject */
async function buildSubjectMask(src, subj) {
  const c = scaled(src, SEG_SIZE), W = c.width, H = c.height, N = W * H;
  const acc = new Float32Array(N), add = m => { // resample a model mask to W×H and union it in
    const t = canvasOf(m.w, m.h), tx = t.getContext('2d'), id = tx.createImageData(m.w, m.h);
    for (let i = 0; i < m.a.length; i++) { const v = clamp(m.a[i], 0, 1) * 255; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
    tx.putImageData(id, 0, 0); const u = canvasOf(W, H), ux = u.getContext('2d', { willReadFrequently: true }); ux.imageSmoothingQuality = 'high'; ux.drawImage(t, 0, 0, W, H);
    const d = ux.getImageData(0, 0, W, H).data; for (let i = 0; i < N; i++) acc[i] = Math.max(acc[i], d[i * 4] / 255);
  };
  if (subj.people !== false) add(await findPeople(c));
  for (const [u, v] of subj.taps || []) add(keepTapped(await findAt(c, u, v), u, v));
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data, L = new Float32Array(N);
  for (let i = 0; i < N; i++) L[i] = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255;
  // sharpen the model's soft edge a little, then let the photo's own edges decide the exact boundary
  for (let i = 0; i < N; i++) acc[i] = clamp((acc[i] - 0.5) * 1.6 + 0.5, 0, 1);
  const q = guidedFilter(L, acc, W, H, Math.max(2, Math.round(Math.max(W, H) / 256)), 1e-4);
  const out = canvasOf(W, H), ox = out.getContext('2d'), id = ox.createImageData(W, H); let cover = 0;
  for (let i = 0; i < N; i++) { const v = Math.round(q[i] * 255); cover += q[i]; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
  ox.putImageData(id, 0, 0); return { canvas: out, cover: cover / N };
}
/* masks and background photos are kept in memory so the (synchronous) edit pipeline can use them */
const MASKS = new Map(), BGIMGS = new Map();
const maskKey = it => S.project.id + ':' + it.id + ':mask';
async function loadMask(it) {
  if (!it.edit?.bg?.mask) return null; const k = maskKey(it); if (MASKS.has(k)) return MASKS.get(k);
  const b = await DB.get('blobs', k).catch(() => null); if (!b) return null;
  const bmp = await decodeImage(b), c = canvasOf(srcW(bmp), srcH(bmp)); c.getContext('2d').drawImage(bmp, 0, 0); if (bmp.close) bmp.close(); MASKS.set(k, c); return c;
}
async function saveMask(it, canvas) { const k = maskKey(it); MASKS.set(k, canvas); await DB.put('blobs', k, await toBlob(canvas, 'image/png')); }
async function dropMask(it) { const k = maskKey(it); MASKS.delete(k); await DB.del('blobs', k).catch(() => { }); }
/* everything the pipeline needs that has to be fetched first; call before editPipeline */
async function prepEdit(it) {
  if (it.edit?.over?.length) await prepOver(it.edit.over);
  const bg = it.edit?.bg; if (!bg || (bg.mode === 'none' && !it.edit.over?.some(o => o.beh))) return;
  await loadMask(it);
  if (bg.mode === 'photo' && bg.photo && !BGIMGS.has(bg.photo)) { const o = itemById(bg.photo); if (o) { const bmp = await decodeImage(await getSource(o)); BGIMGS.set(bg.photo, scaled(bmp, 2048)); if (bmp.close) bmp.close(); } }
}
