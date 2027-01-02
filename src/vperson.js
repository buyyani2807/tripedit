/* ---------- Video editor and Reel Studio: cutting people out of moving video ----------
   All on the device. The clip is read picture by picture, 30 a second (15 in a long clip). On every fourth picture the people
   model (seg.js) finds who is there; that is the slow part. The pictures in between take the outline from the two nearest
   ones, moved along with what moved in the picture, and every outline is then fitted to the edges in its own picture.
   Kept with the clip (c.psn, or the overlay's own m.psn), so each stretch is looked at once.
   What uses it:
   - the clip's background: blurred, black and white, a colour or a photo of yours (seg.cbg, with seg.cbp for the photo)
   - text, stickers and overlays behind the people (L.beh)
   - a video overlay with only its people (L.cutp) ---------- */
const PSN_V = 1, PSN_L = 480, PSN_KEY = 4;
/* an outline as [strength 0-15, how many in a row] pairs: 1-3 KB a picture instead of 130 */
function psnPack(q) {
  const out = []; let i = 0; const n = q.length;
  while (i < n) { const v = Math.round(q[i] * 15); let j = i + 1; while (j < n && j - i < 4096 && Math.round(q[j] * 15) === v) j++; const r = j - i - 1; out.push(v << 4 | r >> 8, r & 255); i = j; }
  return Uint8Array.from(out);
}
/* fills a canvas with an outline: see-through where there is nobody */
function psnDraw(c, w, h, pk) {
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const x = c.getContext('2d'), id = x.createImageData(w, h), p = new Uint32Array(id.data.buffer); let o = 0;
  for (let i = 0; i < pk.length; i += 2) { const v = (pk[i] >> 4) * 17, n = ((pk[i] & 15) << 8 | pk[i + 1]) + 1; if (v) p.fill((v << 24 | 0xffffff) >>> 0, o, o + n); o += n; }
  x.putImageData(id, 0, 0); return c;
}
/* patches of a bare wall or curtain that the model half takes for somebody: it is never sure of those, while most of a real
   person is beyond doubt (core; real ones measured 34% and up, false ones 22% and down), with some hair, face or skin.
   Islands that fail, and specks, go back to background in the model's map a */
function psnReal(a, skin, w, h) {
  const n = w * h, id = new Int32Array(n), st = new Int32Array(n), is = [null];
  for (let s = 0; s < n; s++) {
    if (id[s] || a[s] > 0.6) continue; const k = is.length; let top = 0, size = 0, body = 0, core = 0; st[top++] = s; id[s] = k;
    while (top) { const i = st[--top], x = i % w; if (a[i] < 0.5) { size++; if (a[i] < 0.08) core++; if (skin[0][i] + skin[1][i] + skin[2][i] > 0.5) body++; }
      if (x && !id[i - 1] && a[i - 1] <= 0.6) { id[i - 1] = k; st[top++] = i - 1; } if (x < w - 1 && !id[i + 1] && a[i + 1] <= 0.6) { id[i + 1] = k; st[top++] = i + 1; }
      if (i >= w && !id[i - w] && a[i - w] <= 0.6) { id[i - w] = k; st[top++] = i - w; } if (i < n - w && !id[i + w] && a[i + w] <= 0.6) { id[i + w] = k; st[top++] = i + w; } }
    is.push(size > n * 0.0008 && body > size * 0.03 && core > size * 0.28);
  }
  for (let i = 0; i < n; i++) if (id[i] && !is[id[i]]) a[i] = 1;
}
/* the people model on one picture, brought to w x h. It sees the picture squeezed to 256 x 256, which is its own size */
async function psnFind(src, w, h, T) {
  const seg = await peopleSegmenter(), s = T.nn = T.nn || canvasOf(256, 256); s.getContext('2d').drawImage(src, 0, 0, 256, 256);
  const r = seg.segment(s), cm = r.confidenceMasks, N = cm[0].width, M = cm[0].height, a = cm[0].getAsFloat32Array().slice(), q = new Float32Array(w * h);
  psnReal(a, [1, 2, 3].map(i => cm[i].getAsFloat32Array()), N, M);
  for (let y = 0; y < h; y++) {
    const fy = clamp((y + 0.5) * M / h - 0.5, 0, M - 1.001), y0 = fy | 0, ty = fy - y0;
    for (let x = 0; x < w; x++) { const fx = clamp((x + 0.5) * N / w - 0.5, 0, N - 1.001), x0 = fx | 0, tx = fx - x0, i = y0 * N + x0; q[y * w + x] = 1 - ((a[i] * (1 - tx) + a[i + 1] * tx) * (1 - ty) + (a[i + N] * (1 - tx) + a[i + N + 1] * tx) * ty); }
  }
  cm.forEach(x => x.close()); return q;
}
/* an outline from picture A moved onto picture B: small squares of B are looked up in A (a, b: brightness at a quarter size) */
function psnMove(q, a, b, w, h) {
  const W = w >> 2, H = h >> 2, G = 4, R = 7, B = 4, nx = Math.ceil(W / G) + 1, ny = Math.ceil(H / G) + 1, dx = new Float32Array(nx * ny), dy = new Float32Array(nx * ny), cost = new Float32Array(nx * ny);
  const at = (x, y) => q[Math.min(h - 1, y << 2) * w + Math.min(w - 1, x << 2)];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cx = Math.min(W - 1, i * G), cy = Math.min(H - 1, j * G); let lo = 1, hi = 0; // no edge of anyone near: nothing to move
    for (let y = -R - 2; y <= R + 2; y += 3) for (let x = -R - 2; x <= R + 2; x += 3) { const v = at(clamp(cx + x, 0, W - 1), clamp(cy + y, 0, H - 1)); if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi - lo < 0.2) continue;
    let best = 1e9, bx = 0, by = 0;
    for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) {
      let s = 0, n = 0; for (let y = -B; y <= B; y += 2) { const yb = cy + y, ya = yb + v; if (yb < 0 || yb >= H || ya < 0 || ya >= H) continue; for (let x = -B; x <= B; x += 2) { const xb = cx + x, xa = xb + u; if (xb < 0 || xb >= W || xa < 0 || xa >= W) continue; s += Math.abs(a[ya * W + xa] - b[yb * W + xb]); n++; } }
      if (n < 8) continue; const c = s / n + 0.0012 * (Math.abs(u) + Math.abs(v)); if (c < best) { best = c; bx = u; by = v; }
    }
    const k = j * nx + i; dx[k] = bx * 4; dy[k] = by * 4; cost[k] = best;
  }
  const out = new Float32Array(w * h), cs = new Float32Array(w * h), S = G * 4;
  for (let y = 0; y < h; y++) { const gy = y / S, j = Math.min(ny - 2, gy | 0), ty = gy - j;
    for (let x = 0; x < w; x++) {
      const gx = x / S, i = Math.min(nx - 2, gx | 0), tx = gx - i, k = j * nx + i, c0 = (1 - tx) * (1 - ty), c1 = tx * (1 - ty), c2 = (1 - tx) * ty, c3 = tx * ty, l = k + nx;
      const xa = clamp(Math.round(x + dx[k] * c0 + dx[k + 1] * c1 + dx[l] * c2 + dx[l + 1] * c3), 0, w - 1), ya = clamp(Math.round(y + dy[k] * c0 + dy[k + 1] * c1 + dy[l] * c2 + dy[l + 1] * c3), 0, h - 1);
      out[y * w + x] = q[ya * w + xa]; cs[y * w + x] = cost[k] * c0 + cost[k + 1] * c1 + cost[l] * c2 + cost[l + 1] * c3;
    } }
  return { q: out, c: cs };
}
/* fits an outline to the edges in its own picture, and makes it a little firmer */
function psnFit(q, L, w, h) { const g = guidedFilter(L, q, w, h, 4, 4e-4); for (let i = 0; i < g.length; i++) g[i] = clamp((g[i] - 0.5) * 1.9 + 0.46, 0, 1); return g; }
function psnLuma(c, w, h) {
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, L = new Float32Array(w * h), W = w >> 2, H = h >> 2, s = new Float32Array(W * H);
  for (let i = 0; i < L.length; i++) L[i] = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let t = 0; for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) t += L[(y * 4 + v) * w + x * 4 + u]; s[y * W + x] = t / 16; }
  return { L, s };
}
const psnSize = (w, h) => { const k = Math.min(1, PSN_L / Math.max(w, h)); return [Math.max(16, Math.round(w * k / 4) * 4), Math.max(16, Math.round(h * k / 4) * 4)]; };
const psnFps = span => span > 40 ? 15 : 30;
const psnAny = (pk, n) => { let s = 0; for (let i = 0; i < pk.length; i += 2) s += (pk[i] >> 4) * (((pk[i] & 15) << 8 | pk[i + 1]) + 1); return s / 15 > n * 0.004; };
const psnHas = rec => (rec?.hit || 0) > (rec?.n || 0) * 0.05; // somebody is in it, not just a flicker on a picture or two
/* finds the people in the pictures ks (their numbers on the clip's own grid) and puts the outlines in rec.f.
   onK(how many done) may return false to stop; what is done so far stays */
async function psnAnalyze(file, rec, ks, onK) {
  const url = URL.createObjectURL(file), T = {}; let v = null, c = null, done = 0;
  const step = async n => { done += n; await sleep(0); return !onK || await onK(done) !== false; };
  const put = (k, q, lum) => { const pk = psnPack(psnFit(q, lum.L, rec.w, rec.h)); if (rec.f[k]) return; rec.n++; rec.f[k] = pk; if (psnAny(pk, rec.w * rec.h)) rec.hit = (rec.hit || 0) + 1; };
  try {
    v = await openVideo(url); await vidReady(v, 10000).catch(() => { }); if (!v.videoWidth) throw new Error('no picture');
    if (!rec.w) { const [w, h] = psnSize(v.videoWidth, v.videoHeight); Object.assign(rec, { w, h }); }
    const { w, h, fps } = rec, D = v.duration || 1e9; c = canvasOf(w, h); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
    const runs = []; for (const k of ks) { const r = runs[runs.length - 1]; if (r && k === r[1] + 1) r[1] = k; else runs.push([k, k]); }
    for (const [k0, k1] of runs) {
      const key = []; let wait = []; // the last three pictures the model looked at; the pictures since the last of them
      // an outline is steadied with its neighbours', so it doesn't flicker; then the pictures before it can be done
      const settle = (i, next) => {
        const K = key[i], P = key[i - 1]; K.q1 = K.q;
        if (P || next) { const a = P && psnMove(P.q, P.lum.s, K.lum.s, w, h), b = next && psnMove(next.q, next.lum.s, K.lum.s, w, h), q = new Float32Array(w * h); for (let j = 0; j < q.length; j++) { let s = K.q[j] * 2, n = 2; if (a) { const g = clamp(1.3 - a.c[j] * 12, 0, 1); s += a.q[j] * g; n += g; } if (b) { const g = clamp(1.3 - b.c[j] * 12, 0, 1); s += b.q[j] * g; n += g; } q[j] = s / n; } K.q1 = q; }
        put(K.k, K.q1, K.lum); if (!P) return;
        for (const m of P.mid) { const f = (m.k - P.k) / (K.k - P.k), a = psnMove(P.q1, P.lum.s, m.lum.s, w, h), b = psnMove(K.q1, K.lum.s, m.lum.s, w, h), q = new Float32Array(w * h); for (let j = 0; j < q.length; j++) { const e = (1 - f) / (a.c[j] + 0.01), g = f / (b.c[j] + 0.01); q[j] = (a.q[j] * e + b.q[j] * g) / (e + g); } put(m.k, q, m.lum); }
        P.mid = [];
      };
      for (let k = k0; k <= k1; k++) {
        const t = clamp((k + 0.5) / fps, 0, Math.max(0, D - 0.02)); if (Math.abs(v.currentTime - t) > 1e-4) await seekFrame(v, t, 8000);
        x.drawImage(v, 0, 0, w, h); const lum = psnLuma(c, w, h);
        if ((k - k0) % PSN_KEY && k !== k1) { wait.push({ k, lum }); if (!await step(0)) return false; continue; }
        const K = { k, lum, q: await psnFind(v, w, h, T), mid: [] }; if (key.length) key[key.length - 1].mid = wait; wait = []; const was = rec.n;
        key.push(K); if (key.length > 1) settle(key.length - 2, K); if (key.length > 3) key.shift(); if (k === k1) settle(key.length - 1, null);
        if (!await step(rec.n - was)) return false;
      }
    }
    return true;
  } finally { freeCanvas(c); freeCanvas(T.nn); shutVideo(v); URL.revokeObjectURL(url); }
}
/* a photo: one outline, with the photo editor's own finder */
async function psnPhoto(src, rec) {
  const { canvas: m } = await buildSubjectMask(src, { people: true }), d = m.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, m.width, m.height).data, q = new Float32Array(m.width * m.height); for (let i = 0; i < q.length; i++) q[i] = clamp((d[i * 4] - 40) / 175, 0, 1);
  Object.assign(rec, { w: m.width, h: m.height, n: 1, f: [psnPack(q)] }); rec.hit = psnAny(rec.f[0], q.length) ? 1 : 0; freeCanvas(m);
}
/* ----- saved with an unfinished edit (vdraft.js) ----- */
function psnBlob(rec) { const ks = Object.keys(rec.f), { f, saved, ...head } = rec, j = new TextEncoder().encode(JSON.stringify({ ...head, ks: ks.map(k => [+k, f[k].length]) })); return new Blob([Uint32Array.of(j.length), j, ...ks.map(k => f[k])]); }
async function psnLoad(blob) {
  const b = new Uint8Array(await blob.arrayBuffer()), n = new DataView(b.buffer).getUint32(0, true), { ks, ...rec } = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))); if (rec.v !== PSN_V) return null;
  let at = 4 + n; rec.f = []; for (const [k, l] of ks) { rec.f[k] = b.slice(at, at + l); at += l; } rec.saved = rec.n; return rec;
}

/* ----- which pictures are needed, and the work itself ----- */
const PSN = { run: null, left: 0, ms: 0, load: false };
const vBehAt = (layers, t) => layers.some(L => L.beh && t >= L.t0 && t < L.t1);
const vOwnShot = (sh, seg) => !sh.roll || sh.si == null || seg.clip === sh.clip;
/* [{ o: the clip or overlay, ks: its pictures still to do }] */
function vPsnNeed() {
  const P = V.plan, want = new Map(); if (!P) return [];
  const add = (o, a, b) => { if (!o || o.psn?.err) return; const l = want.get(o) || []; l.push([a, b]); want.set(o, l); };
  for (const sh of P.shots) {
    const c = vClip(sh.clip), seg = P.segs[sh.si] || {}, bg = seg.cbg && vOwnShot(sh, seg), spans = bg ? [[0, sh.dur]] : V.layers.filter(L => L.beh && L.t0 < sh.start + sh.dur && L.t1 > sh.start).map(L => [Math.max(0, L.t0 - sh.start - 0.2), Math.min(sh.dur, L.t1 - sh.start + 0.2)]);
    for (const [a, b] of spans) { if (c?.kind === 'photo') add(c, 0, 0); else if (sh.rev) add(c, sh.in + (sh.dur - b) * (sh.sp || 1), sh.in + (sh.dur - a) * (sh.sp || 1)); else add(c, vSrcAt(sh, a), vSrcAt(sh, b)); }
  }
  for (const L of V.layers) { const m = L.cutp && !L.cut && V.pipSrc.get(L.src); if (m) m.kind === 'photo' ? add(m, 0, 0) : add(m, L.pin || 0, (L.pin || 0) + Math.min(L.t1, P.total) - L.t0); }
  const out = [];
  for (const [o, l] of want) {
    if (o.kind === 'photo') { if (!o.psn) out.push({ o, ks: [0], fps: 30 }); continue; }
    const D = o.dur || 1e9, fps = o.psn?.fps || psnFps(l.reduce((s, [a, b]) => s + b - a, 0)), ks = new Set(), last = Math.max(0, Math.ceil(D * fps) - 1);
    for (const [a, b] of l) for (let k = Math.max(0, Math.floor(a * fps) - 1); k <= Math.min(last, Math.ceil(b * fps) + 1); k++) if (!o.psn?.f[k]) ks.add(k);
    if (ks.size) out.push({ o, ks: [...ks].sort((a, b) => a - b), fps });
  }
  return out;
}
function vPsnRun() {
  if (PSN.run || !vPsnNeed().length) return PSN.run || Promise.resolve();
  return PSN.run = (async () => {
    PSN.load = true; PSN.left = 0; vPsnPaint(); let jobs, shown = 0;
    try { await peopleSegmenter(); } catch (e) { console.warn('people', e); PSN.fail = true; return; } finally { PSN.load = false; }
    PSN.fail = false;
    while ((jobs = vPsnNeed()).length) {
      const { o, ks, fps } = jobs[0], rest = jobs.slice(1).reduce((s, j) => s + j.ks.length, 0), rec = o.psn || { v: PSN_V, fps, w: 0, h: 0, n: 0, f: [] }; PSN.left = rest + ks.length; vPsnPaint();
      try {
        if (o.kind === 'photo') { await psnPhoto(o.still || o.img, rec); o.psn = rec; continue; }
        const had = rec.n, want = JSON.stringify(ks); o.psn = rec; let t0 = performance.now(), rested = 0;
        await psnAnalyze(o.file, rec, ks, async n => {
          if (n) { PSN.left = rest + ks.length - n; PSN.ms = (performance.now() - t0 - rested) / n; vPsnPaint(); if (performance.now() - shown > 1500 && !V.player) { shown = performance.now(); V.poster?.frame(V.tlT || 0, false); } }
          if (V.player) { const t = performance.now(); while (V.player && !V.busy) await sleep(250); rested += performance.now() - t; } // the preview plays smoothly; the work goes on after it
          return !n || vPsnNeed().some(j => j.o === o); // switched off or taken out meanwhile
        });
        if (rec.n === had && JSON.stringify(vPsnNeed().find(j => j.o === o)?.ks) === want) throw new Error('no progress');
      } catch (e) { console.warn('people', e); o.psn = { v: PSN_V, err: 1, fps, n: 0, f: [] }; }
    }
  })().finally(() => { PSN.run = null; PSN.left = 0; vPsnPaint(); V.out = null; V.poster?.frame(V.tlT || 0, false); });
}
function vPsnTxt(o, idle) {
  if (PSN.load) return 'Getting the people finder ready. The first time it downloads 16 MB.';
  if (PSN.fail) return 'The people finder couldn’t load. Check your connection, then switch this off and on again.';
  if (PSN.run) { const s = PSN.left * PSN.ms / 1000; return `Finding the people… ${PSN.ms ? s > 75 ? `about ${Math.round(s / 60)} min left` : `about ${Math.max(1, Math.ceil(s / 5) * 5)} seconds left` : ''}`; }
  const l = Array.isArray(o) ? o : [o]; if (l.some(x => x?.psn?.err)) return 'This clip couldn’t be read on this phone.';
  return l.length && l.every(x => x?.psn?.n && !psnHas(x.psn)) ? 'No people found here, so nothing changes.' : idle;
}
function vPsnPaint() { const el = $('#vPsnTxt'); if (el) el.textContent = vPsnTxt(vPsnWho(), el.dataset.idle); }
/* whose state the open panel shows: the overlay, the clips under a layer, or the picked clip */
function vPsnWho() {
  const L = vLayer(V.lsel); if (!L) return vClip(vCur()?.clip); if (L.cutp) return V.pipSrc.get(L.src);
  return V.plan.shots.filter(s => L.t0 < s.start + s.dur && L.t1 > s.start).map(s => vClip(s.clip)).filter(Boolean);
}
const vPsnSay = idle => `<p class="small muted" id="vPsnTxt" role="status" data-idle="${esc(idle)}">${esc(vPsnTxt(vPsnWho(), idle))}</p>`;

/* ----- drawing ----- */
/* the outline for the picture on show, as a small see-through canvas. C keeps the last one drawn */
function psnAt(rec, t, pts, C) {
  if (!rec?.n || !rec.w) return null; let k = rec.f.length === 1 ? 0 : pts != null ? Math.max(0, Math.ceil(pts * rec.fps - 0.52)) : Math.floor(t * rec.fps + 1e-3);
  if (!rec.f[k]) { const near = [1, -1, 2, -2, 3, -3].find(d => rec.f[k + d]); if (near == null) return null; k += near; }
  if (C.rec !== rec || C.k !== k || C.pk !== rec.f[k]) { C.c = psnDraw(C.c || canvasOf(2, 2), rec.w, rec.h, C.pk = rec.f[k]); C.rec = rec; C.k = k; } return C.c;
}
const psnSeen = (v, r) => r?.cn && !v.seeking && Math.abs(v.currentTime - r.mt) < 0.5 ? r.mt : null; // the time of the picture really on show, where the browser tells
const psnCan = (o, k, w, h) => { const c = o[k] || (o[k] = canvasOf(w, h)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else c.getContext('2d').clearRect(0, 0, w, h); return c; };
Object.assign(VlogPlayer.prototype, {
  /* after a clip is drawn: its people in the same place (this.mtB, only as big as it needs to be), and the new background. put and turn
     draw another picture exactly where the clip went */
  people(r, sh, lt, seg, own, put, turn) {
    this.mtOn = false; const bgd = own && !seg.lay && seg.cbg, { W, H } = this; if (!put || !r.c?.psn || !bgd && !vBehAt(this.layers || V.layers, sh.start + lt)) return;
    let t = vSrcAt(sh, lt), pts = null; if (r.v) { t = r.v.currentTime; pts = psnSeen(r.v, r); } else if (r.frames) { const n = r.frames.length, i = clamp(Math.floor(lt / sh.dur * n), 0, n - 1); t = sh.in + Math.min(sh.dur * (sh.sp || 1), 8) * (n - 1 - i) / Math.max(1, n - 1); }
    const m = psnAt(r.c.psn, t, pts, this.psC = this.psC || {}); if (!m) return;
    const s = Math.min(1, 1280 / Math.max(W, H)), c = psnCan(this, 'mtB', Math.round(W * s), Math.round(H * s)), x = c.getContext('2d'); x.save(); x.scale(c.width / W, c.height / H); x.imageSmoothingQuality = 'high'; put(x, turn(m)); x.restore(); this.mtOn = true;
    if (bgd && psnHas(r.c.psn)) this.backdrop(seg, c);
  },
  /* the clip's people stay as they are; what is behind them changes */
  backdrop(seg, mt) {
    const { bx: ctx, W, H } = this, p = psnCan(this, 'fr', W, H), x = p.getContext('2d'), k = seg.cbg; x.drawImage(this.base, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(mt, 0, 0, W, H); x.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const ph = k === 'photo' && V.pipSrc.get(seg.cbp)?.img;
    if (k === 'blur') {
      // shrunk with the people taken out and their place filled from around them, so no glow of them shows round the edges
      const w = Math.max(8, Math.round(W / 20)), h = Math.max(8, Math.round(H / 20)), a = psnCan(this, 'bl', w, h), ax = a.getContext('2d'); ax.imageSmoothingQuality = 'high'; ax.drawImage(this.base, 0, 0, w, h); ax.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 2; i++) ax.drawImage(mt, 0, 0, w, h);
      ax.globalCompositeOperation = 'destination-over'; for (const q of [2, 4, 8, 16]) { const s = psnCan(this, 'b2', Math.max(2, Math.round(w / q)), Math.max(2, Math.round(h / q))), sx = s.getContext('2d'); sx.imageSmoothingQuality = 'high'; sx.drawImage(a, 0, 0, s.width, s.height); for (let i = 0; i < 3; i++) ax.drawImage(s, 0, 0, w, h); }
      ax.drawImage(this.base, 0, 0, w, h); ax.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(a, 0, 0, W, H);
    } else if (k === 'bw') { ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
    else if (k === 'dark') { ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(0, 0, W, H); }
    else if (ph) { const q = cropRect(srcW(ph), srcH(ph), W / H, {}); ctx.drawImage(ph, q.x, q.y, q.w, q.h, 0, 0, W, H); }
    else if (k === 'grad') { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#ffb03a'); g.addColorStop(0.52, '#ff4f7b'); g.addColorStop(1, '#a35bff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    else if (k !== 'photo') { ctx.fillStyle = k; ctx.fillRect(0, 0, W, H); }
    ctx.restore(); ctx.drawImage(p, 0, 0);
  },
  /* the people of the finished picture (with its transition and effects), to go on top of what is behind them */
  front(sh, t) {
    if (!this.mtOn) return null; const { W, H, mtB } = this, c = psnCan(this, 'mtC', mtB.width, mtB.height), x = c.getContext('2d'); x.save(); x.scale(c.width / W, c.height / H); x.imageSmoothingQuality = 'high'; this.place(x, mtB, this.mtS, sh, t, true); x.restore();
    const f = psnCan(this, 'fr', W, H), y = f.getContext('2d'); y.drawImage(this.c, 0, 0); y.globalCompositeOperation = 'destination-in'; y.drawImage(c, 0, 0, W, H); y.globalCompositeOperation = 'source-over'; return f;
  },
  /* a video or photo overlay with only its people */
  pipCut(el, q, w, h, m, L) {
    const C = (this.psP = this.psP || new Map()).get(L.id) || {}; this.psP.set(L.id, C); const o = psnAt(m.psn, el.currentTime || 0, el.currentTime != null ? psnSeen(el, this.pipR?.get(L.id)) : null, C); if (!o) return null;
    const c = psnCan(this, 'pc', Math.max(2, Math.round(w)), Math.max(2, Math.round(h))), x = c.getContext('2d'), kx = o.width / srcW(el), ky = o.height / srcH(el); x.imageSmoothingQuality = 'high'; x.drawImage(el, q.x, q.y, q.w, q.h, 0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(o, q.x * kx, q.y * ky, q.w * kx, q.h * ky, 0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over'; return c;
  },
  freePeople() { [this.mtB, this.mtS, this.mtC, this.mtT, this.fr, this.pc, this.bl, this.b2, this.psC?.c].forEach(freeCanvas); this.psP?.forEach(C => freeCanvas(C.c)); this.mtB = this.mtS = this.mtC = this.mtT = this.fr = this.pc = this.bl = this.b2 = this.psC = this.psP = null; this.mtOn = false; },
});

/* ----- panels ----- */
const VCBG = { off: 'Off', blur: 'Blur', bw: 'Black & white', dark: 'Darker', photo: 'My photo…', grad: 'Sunset' }, VCBG_COL = ['#ffffff', '#111111', '#ffe14d', '#ff4f7b', '#2fe0c2', '#3a86ff'];
function vCutPanel(s, c) {
  const on = s.cbg || 'off';
  return `<div class="tlopt"><span class="small muted">Background behind the people</span><div class="chips">${Object.entries(VCBG).map(([k, l]) => `<button data-act="vCbg" data-v="${k}" aria-pressed="${on === k}">${l}</button>`).join('')}</div>
    <div class="row swr">${VCBG_COL.map(k => `<button class="sw8" data-act="vCbg" data-v="${k}" style="background:${k}" aria-label="Colour ${k}" aria-pressed="${on === k}"></button>`).join('')}</div>
    ${vPsnSay(`Cuts out the people in this ${c?.kind === 'photo' ? 'photo' : 'clip'}, picture by picture. It happens on your phone.`)}
    <div class="row"><button class="btn sm" data-act="vAddBeh">${TLI.text}Text behind the person</button>${s.cbg ? '<button class="btn sm ghost" data-act="vSetAll" data-k="cbg">Same for all clips</button>' : ''}</div></div>`;
}
A.vCbg = async d => {
  const c = vClip(vCur()?.clip); if (!c) return; if (d.v !== 'off' && c.psn?.err) delete c.psn; let id = null;
  if (d.v === 'photo') {
    vPause(); const f = await vFilePick('image/*,.heic,.heif'); if (!f || !vCur()) return;
    try { const im = await decodeImage(f), s = scaled(im, 2200); im.close?.(); const file = new File([await toBlob(s, 'image/jpeg', 0.9)], 'background.jpg', { type: 'image/jpeg' }), url = URL.createObjectURL(file), img = new Image(); freeCanvas(s); img.src = url; await img.decode(); id = 'P' + uid(); V.pipSrc.set(id, { file, url, kind: 'photo', dur: 4, img }); } catch (e) { return toast('Couldn’t open that photo'); }
    if (!vCur()) return;
  }
  vEdit(P => { const s = P.segs[V.sel]; delete s.cbp; if (d.v === 'off') delete s.cbg; else s.cbg = d.v; if (id) s.cbp = id; });
};
/* big words across the middle of the picture, behind whoever is there */
A.vAddBeh = async () => { vPause(); const t = await askText('Text behind the person', ''); if (!t) return; vNewLayer({ kind: 'text', text: t, style: 'shadow', font: 'poster', color: '#ffffff', anim: 'fade', beh: 1, x: 0.5, y: 0.36, size: 2.2 }); ttlFonts(V.layers).then(() => V.poster?.frame(V.tlT || 0, false)); };
function vPsnLayer(L) {
  if (L.kind === 'scene' && L.scn !== 'stamp') return ''; const vid = L.kind === 'pip' && !L.cut;
  return `${vid ? `<label class="ck"><input type="checkbox" data-chg="vLPsn" data-k="cutp" ${L.cutp ? 'checked' : ''}> Cut out the person</label>` : ''}<label class="ck"><input type="checkbox" data-chg="vLPsn" data-k="beh" ${L.beh ? 'checked' : ''}> Behind the person in the video</label>
    ${L.cutp || L.beh ? vPsnSay(L.beh ? 'The people in the video stay in front of it.' : 'Only the people show. It happens on your phone.') : ''}`;
}
A.vLPsn = (d, el) => { const on = el.checked; for (const o of [vPsnWho()].flat()) if (o?.psn?.err) delete o.psn; PSN.fail = false; lEdit(L => { if (on) L[d.k] = 1; else delete L[d.k]; if (d.k === 'cutp' && on) { L.border = false; if (L.shape !== 'none') L.shape = 'rect'; } }); };
Object.assign(window.TripEdit, { psnPack, psnDraw, psnFind, psnMove, psnFit, psnLuma, psnSize, psnBlob, psnLoad, vPsnNeed, vPsnRun, PSN }); // handy for testing
