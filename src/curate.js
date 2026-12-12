/* ---------- app state ---------- */
const S = { project: null, thumbs: new Map(), orig: new Map(), edit: null, files: new Map(), view: 'home', running: false, out: { reel: null, photos: null }, player: null, persist: false };
const isVideoFile = f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|3gp)$/i.test(f.name);
const isMediaFile = f => /^(image|video)\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp|gif|mp4|mov|m4v|webm|3gp)$/i.test(f.name);
const itemById = id => S.project?.items.find(i => i.id === id);
const ready = P => P.items.filter(i => i.status === 'done');
let saveT = null;
function saveProject(now) {
  const P = S.project; if (!P) return;
  // a project is only kept once it has at least one photo or video, so New trip / Edit photos / Collage don't leave empty entries behind
  const go = () => !P.items.length ? DB.del('projects', P.id).catch(() => { }) : DB.put('projects', P.id, JSON.parse(JSON.stringify(P, (k, v) => k.startsWith('_') ? undefined : v))).catch(e => console.warn(e));
  if (now) { clearTimeout(saveT); saveT = null; return go(); }
  if (!saveT) saveT = setTimeout(() => { saveT = null; go(); }, 400);
}
async function getBlob(it) { return S.files.get(it.id) || await DB.get('blobs', S.project.id + ':' + it.id); }
function newProject() {
  return { id: 'p' + uid(), title: 'Our family trip', created: Date.now(), items: [], names: { day: {}, dest: {} }, settings: { reelLen: 45, sound: 'music', style: 'sunny', titles: true, gps: false, enhance: true }, albumOrder: [], coverId: null, carouselIds: null, reel: null, highlights: false, titleEdited: false };
}

/* ---------- import ("upload" into this device's private storage) ---------- */
async function addFiles(list) {
  const P = S.project; if (!P) return;
  const byKey = new Map(P.items.map(i => [i.name + '|' + i.size + '|' + i.lastModified, i]));
  let added = 0, dup = 0, skipped = 0;
  for (const f of list) {
    if (!isMediaFile(f)) { skipped++; continue; }
    const key = f.name + '|' + f.size + '|' + f.lastModified, ex = byKey.get(key);
    if (ex) { if (ex.status === 'error') { S.files.set(ex.id, f); ex.status = 'queued'; ex.error = null; added++; } else dup++; continue; }
    const it = { id: uid(), name: f.name, size: f.size, lastModified: f.lastModified, mime: f.type, type: isVideoFile(f) ? 'video' : 'photo', status: 'queued' };
    P.items.push(it); byKey.set(key, it); S.files.set(it.id, f); added++;
  }
  if (dup) toast(`${plural(dup, 'file')} already in this trip, skipped`); else if (skipped) toast(`${plural(skipped, 'file')} aren’t photos or videos, skipped`);
  saveProject(true); if (added) { storeQueued(P); runQueue(); } refresh();
}
/* Each original is copied into this device's storage before it is read, so leaving the page mid-import loses nothing, but reading
   starts as soon as the first one is saved instead of after all of them (which kept the first thumbnail waiting on hundreds of MB). */
const storing = new Set(); let storedTick = [];
const savedFirst = it => it.stored || it.storeFailed || !S.files.has(it.id);
const nextStored = () => new Promise(r => storedTick.push(r));
async function storeQueued(P) {
  if (storing.has(P)) return; storing.add(P);
  try {
    for (;;) {
      // a few files per write (up to ~40 MB), since each separate write waits for the disk
      const batch = []; let mb = 0;
      for (const i of P.items) { if (i.stored || i.storeFailed || !S.files.has(i.id)) continue; batch.push(i); mb += i.size / 1e6; if (batch.length >= 12 || mb > 40) break; }
      if (!batch.length) break;
      try { await DB.putMany('blobs', batch.map(i => [P.id + ':' + i.id, S.files.get(i.id)])); batch.forEach(i => i.stored = true); }
      catch (e) {
        for (const it of batch) { try { await DB.put('blobs', P.id + ':' + it.id, S.files.get(it.id)); it.stored = true; } catch (x) { it.storeFailed = true; } }
      }
      const t = storedTick; storedTick = []; t.forEach(r => r());
    }
  } finally { storing.delete(P); const t = storedTick; storedTick = []; t.forEach(r => r()); }
  if (S.project === P) saveProject();
}
// how many files are read at once: photos decode in parallel; videos are heavier, so fewer at a time (iPhones have less memory)
const IMPORT_AT_ONCE = { photo: IOS ? 3 : 5, video: 2 };
async function runQueue() {
  if (S.running) return; S.running = true; const P = S.project;
  try {
    storeQueued(P);
    const busy = { photo: 0, video: 0 }, live = new Set(); let lastPaint = 0;
    const paint = () => { if (Date.now() - lastPaint > 300) { lastPaint = Date.now(); saveProject(); refresh(true); } };
    while (S.project === P) {
      const it = P.items.find(i => i.status === 'queued' && busy[i.type] < IMPORT_AT_ONCE[i.type] && savedFirst(i));
      if (!it) {
        const waiting = P.items.some(i => i.status === 'queued' && !savedFirst(i));
        if (!live.size && !waiting) break;
        if (waiting) storeQueued(P);
        await Promise.race([...live, ...(waiting ? [nextStored()] : [])]); continue;
      }
      busy[it.type]++;
      const job = processItem(P, it).finally(() => { busy[it.type]--; live.delete(job); paint(); });
      live.add(job);
    }
    await Promise.all(live);
  } finally { S.running = false; }
  if (S.project === P) { if (P.highlights) { curate(P); if (!P.reel) P.reel = planReel(P, 1); } saveProject(true); refresh(); }
}
async function processItem(P, it) {
  it.status = 'working';
  try {
    const blob = await getBlob(it);
    if (!blob) { it.needsFile = true; throw new Error('The original file isn’t on this device any more. Add it again to retry.'); }
    it.needsFile = false;
    const meta = it.type === 'video' ? await readMovMeta(blob) : (/jpe?g$/i.test(it.name) || /jpeg/.test(blob.type) ? await readJpegMeta(blob) : {});
    it.time0 = meta.time ?? null; it.src0 = meta.time ? (meta.src || 'exif') : null;
    const g = it.groupTime ?? S.ftMeta?.get(it.name)?.time; if (g) { it.time0 = g; it.src0 = 'exif'; } // Friends trip: the time it was taken, sent along with the shared file
    if (meta.lat != null) { it.lat = meta.lat; it.lon = meta.lon; }
    const thumb = it.type === 'video' ? await analyzeVideo(it, blob) : await analyzePhoto(it, blob);
    await DB.put('thumbs', P.id + ':' + it.id, thumb).catch(() => { });
    if (S.thumbs.has(it.id)) URL.revokeObjectURL(S.thumbs.get(it.id));
    S.thumbs.set(it.id, URL.createObjectURL(thumb));
    it.status = 'done'; it.error = null;
  } catch (e) { it.status = 'error'; it.error = e.message || String(e); }
}
/* Photo thumbnails and picking scores are made in background workers when the browser allows it (Safari 16.4+, Chrome, Firefox),
   several at once and off the main thread, so the screen stays responsive while hundreds of photos come in.
   Anything a worker can't read (HEIC in some browsers, older phones) is done here on the page as before. */
const THUMBS = { pool: null, jobs: new Map(), off: typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || 'FaceDetector' in window };
function thumbWorkerSrc() {
  return `const ${clamp.name || 'clamp'} = ${clamp};
const analyzeCanvas = ${analyzeCanvas};
const fit = (w, h, max) => { const k = Math.min(1, max / Math.max(w, h)); return new OffscreenCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))); };
self.onmessage = async e => {
  const { id, blob, max } = e.data;
  try {
    let bmp; try { bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (x) { bmp = await createImageBitmap(blob); }
    const w = bmp.width, h = bmp.height, th = fit(w, h, max); th.getContext('2d').drawImage(bmp, 0, 0, th.width, th.height); bmp.close();
    const sm = fit(th.width, th.height, 256); sm.getContext('2d', { willReadFrequently: true }).drawImage(th, 0, 0, sm.width, sm.height);
    const m = analyzeCanvas(sm), thumb = await th.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
    postMessage({ id, ok: true, w, h, m, thumb });
  } catch (x) { postMessage({ id, ok: false, err: String(x && x.message || x) }); }
};`;
}
function thumbPool() {
  if (THUMBS.pool) return THUMBS.pool;
  const url = URL.createObjectURL(new Blob([thumbWorkerSrc()], { type: 'text/javascript' })), n = IOS ? 2 : clamp((navigator.hardwareConcurrency || 4) - 1, 2, 4);
  THUMBS.pool = Array.from({ length: n }, () => {
    const w = new Worker(url); w.busy = 0;
    w.onmessage = e => { const j = THUMBS.jobs.get(e.data.id); if (!j) return; THUMBS.jobs.delete(e.data.id); w.busy--; e.data.ok ? j.res(e.data) : j.rej(new Error(e.data.err)); };
    w.onerror = e => { e.preventDefault?.(); THUMBS.off = true; for (const [id, j] of THUMBS.jobs) if (j.w === w) { THUMBS.jobs.delete(id); j.rej(new Error('worker failed')); } };
    return w;
  });
  return THUMBS.pool;
}
function workerThumb(blob, max) {
  const w = thumbPool().reduce((a, b) => b.busy < a.busy ? b : a), id = uid(); w.busy++;
  return new Promise((res, rej) => { THUMBS.jobs.set(id, { res, rej, w }); w.postMessage({ id, blob, max }); });
}
async function analyzePhoto(it, blob) {
  if (!THUMBS.off) {
    try { const r = await workerThumb(blob, 720); it.w = r.w; it.h = r.h; it.m = r.m; return r.thumb; }
    catch (e) { /* read it here instead */ }
  }
  const bmp = await decodeImage(blob);
  it.w = srcW(bmp); it.h = srcH(bmp);
  const th = scaled(bmp, 720); if (bmp.close) bmp.close();
  const small = scaled(th, 256);
  it.m = analyzeCanvas(small); freeCanvas(small); it.m.faces = await detectFaces(th);
  try { return await toBlob(th, 'image/jpeg', 0.82); } finally { freeCanvas(th); }
}
async function analyzeVideo(it, blob) {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
  const url = URL.createObjectURL(blob); v.src = url;
  try {
    await once(v, 'loadedmetadata', 15000);
    if (!v.videoWidth) throw new Error('This video can’t be decoded in this browser.');
    it.w = v.videoWidth; it.h = v.videoHeight; it.dur = Math.round(v.duration * 100) / 100;
    if (!isFinite(v.duration) || v.duration <= 0) throw new Error('This video has no readable length.');
    // each seek makes the browser decode from the nearest keyframe, the slow part, so a few well-spread samples are taken
    // and the best one's frame is kept as the thumbnail (no seeking back to it)
    const K = clamp(Math.round(v.duration / 2), 3, 6); const samples = []; let prev = null;
    for (let k = 0; k < K; k++) {
      const t = (k + 0.5) / K * v.duration; v.currentTime = t; await once(v, 'seeked', 8000);
      const big = scaled(v, 720), c = scaled(big, 256); const m = analyzeCanvas(c);
      const g = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let diff = 0;
      if (prev) { for (let i = 0; i < g.length; i += 16) diff += Math.abs(g[i] - prev[i]); diff /= g.length / 16 * 255; }
      prev = g; freeCanvas(c); samples.push({ t, m, motion: diff, big });
    }
    const maxSh = Math.max(...samples.map(s => s.m.sharp), 1);
    samples.forEach(s => { const e = 1 - Math.abs(s.m.mean - 120) / 120; s.score = 0.5 * s.m.sharp / maxSh + 0.3 * e + 0.2 * Math.min(1, s.motion * 12) - (s.motion > 0.18 ? 0.3 : 0); });
    const best = samples.reduce((a, b) => b.score > a.score ? b : a);
    it.m = best.m; it.motion = Math.round(samples.reduce((s, x) => s + x.motion, 0) / samples.length * 1000) / 1000;
    const len = Math.min(3.2, v.duration); it.seg = { in: Math.round(clamp(best.t - len / 2, 0, v.duration - len) * 100) / 100, len: Math.round(len * 100) / 100 };
    samples.forEach(s => s !== best && freeCanvas(s.big));
    try { return await toBlob(best.big, 'image/jpeg', 0.82); } finally { freeCanvas(best.big); }
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}

/* ---------- days and destinations ---------- */
function regroup(P) {
  const items = ready(P); const known = items.filter(i => i.time0 != null);
  const seq = n => { const m = /^(.*?)(\d{3,})(\D*)$/.exec(n); return m ? { pre: m[1], n: +m[2] } : null; };
  for (const it of items) {
    if (it.time0 != null) { it.time = it.time0; it.timeSrc = it.src0; continue; }
    const fn = dateFromName(it.name); if (fn) { it.time = fn; it.timeSrc = 'name'; continue; }
    const s = seq(it.name); let best = null;
    if (s) for (const k of known) { const ks = seq(k.name); if (ks && ks.pre === s.pre) { const d = Math.abs(ks.n - s.n); if (d <= 40 && (!best || d < best.d)) best = { d, k, ks }; } }
    if (best) { it.time = best.k.time0 + (s.n - best.ks.n) * 15e3; it.timeSrc = 'neighbor'; continue; }
    it.time = utcToWall(it.lastModified); it.timeSrc = 'file';
  }
  const days = new Map();
  for (const it of items) { const k = it.dayOverride || dayKeyOf(it.time); it._day = k; if (!days.has(k)) days.set(k, []); days.get(k).push(it); }
  P._days = [...days.keys()].sort().map((k, i) => ({ key: k, idx: i + 1, items: days.get(k).sort((a, b) => a.time - b.time) }));
  P._dayOf = new Map(P._days.map(d => [d.key, d]));
  const geo = items.filter(i => i.lat != null).sort((a, b) => a.time - b.time); const dests = [];
  for (const it of geo) {
    let d = dests.find(d => haversine(d.lat, d.lon, it.lat, it.lon) < 30);
    if (!d) { let id = 'g' + Math.round(it.lat * 5) + '_' + Math.round(it.lon * 5); while (dests.some(x => x.id === id)) id += 'x'; d = { id, lat: it.lat, lon: it.lon, n: 0 }; dests.push(d); }
    d.n++; it._dest = d.id;
  }
  for (const it of items) if (it.lat == null) {
    let best = null, bd = 12 * H; for (const g of geo) { const dd = Math.abs(g.time - it.time); if (dd < bd) { bd = dd; best = g; } }
    it._dest = best ? best._dest : null;
  }
  P._dests = dests.map((d, i) => ({ ...d, name: P.names.dest[d.id] || `Place ${i + 1}` }));
  P._destName = new Map(P._dests.map(d => [d.id, d.name]));
  for (const d of P._days) { const c = new Map(); d.items.forEach(i => i._dest && c.set(i._dest, (c.get(i._dest) || 0) + 1)); d.dests = [...c.keys()]; d.main = [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || null; }
  if (!P.titleEdited && items.length) { const first = items.reduce((a, b) => a.time < b.time ? a : b); P.title = `Family trip · ${fmtMonth(first.time)}`; }
}
const dayLabel = (P, key) => P.names.day[key] || `Day ${P._dayOf?.get(key)?.idx ?? '?'}`;
const destLine = (P, d) => d.dests.map(id => P._destName.get(id)).join(' → ');

/* ---------- picking the best moments ---------- */
function category(m) {
  const people = m.faces > 0 || m.skin > 0.015;
  if (m.faces > 0 && m.skin > 0.04 || m.skin > 0.07) return 'portrait';
  if (people) return 'candid';
  if (m.sharpC > 2.2 * (m.sharpE + 1) && m.sharpC > 60) return 'detail';
  return 'scenery';
}
const CAT = { portrait: 'family portrait', candid: 'candid moment', scenery: 'scenery', detail: 'small detail' };
function scoreItems(list) {
  const rank = (key, out) => { const s = [...list].sort((a, b) => a.m[key] - b.m[key]); s.forEach((it, i) => it._r[out] = s.length > 1 ? i / (s.length - 1) : 0.6); };
  list.forEach(i => i._r = {}); rank('sharp', 'sh'); rank('color', 'co'); rank('contrast', 'ct');
  for (const it of list) {
    const m = it.m; let e = 1 - Math.abs(m.mean - 120) / 120 - (m.hi + m.lo) * 2.5; e = clamp(e, 0, 1); it._r.ex = e;
    it._people = m.faces > 0 || m.skin > 0.015; it._cat = category(m);
    it._q = 0.36 * it._r.sh + 0.24 * e + 0.14 * it._r.co + 0.1 * it._r.ct + 0.16 * (it._people ? 1 : 0);
    if (it.type === 'video') it._q += 0.05 * clamp(it.motion * 15, 0, 1);
  }
}
function curate(P) {
  regroup(P);
  const items = ready(P), photos = items.filter(i => i.type === 'photo'), vids = items.filter(i => i.type === 'video');
  scoreItems(photos); scoreItems(vids);
  items.forEach(i => { i._pick = false; i._why = ''; i._skip = ''; i._cl = null; });
  // 1. group duplicates, bursts and near-identical scenes
  const s = [...photos].sort((a, b) => a.time - b.time), parent = s.map((_, i) => i), kind = s.map(() => '');
  const find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
  const join = (a, b, k) => { const ra = find(a), rb = find(b), ks = [kind[ra], kind[rb], k]; parent[rb] = ra; kind[ra] = ks.includes('burst') ? 'burst' : ks.includes('similar') ? 'similar' : 'dup'; };
  for (let a = 0; a < s.length; a++) for (let b = a + 1; b < s.length && s[b].time - s[a].time <= 15 * MIN; b++) {
    const gap = s[b].time - s[a].time, hd = ham(s[a], s[b]), sd = sigDist(s[a], s[b]);
    if (hd <= 3 && sd < 0.025) join(a, b, 'dup');
    else if (gap <= 3e3 && (hd <= 22 && sd < 0.12)) join(a, b, 'burst');
    else if (gap <= 90e3 && hd <= 14 && sd < 0.1) join(a, b, 'similar');
    else if (hd <= 8 && sd < 0.06) join(a, b, 'similar');
  }
  const groups = new Map(); s.forEach((it, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(it); });
  const cands = [];
  for (const [r, g] of groups) {
    const id = 'c' + g[0].id; g.forEach(i => { i._cl = g.length > 1 ? id : null; i._clKind = kind[r] || 'similar'; i._clSize = g.length; });
    const open = g.filter(i => !i.excluded); if (!open.length) continue;
    const locked = open.filter(i => i.locked);
    if (locked.length) { cands.push(...locked); open.filter(i => !i.locked).forEach(i => i._skip = 'Similar to your must-include pick'); continue; }
    const best = open.reduce((a, b) => b._q > a._q ? b : a); cands.push(best);
    for (const i of open) if (i !== best) i._skip = i._clKind === 'dup' ? 'Duplicate of a picked photo' : i._clKind === 'burst' ? `Burst shot — a stronger frame was picked` : 'Nearly identical to a picked shot';
    if (g.length > 1) {
      const sharpest = open.every(i => i === best || i.m.sharp <= best.m.sharp), bestExp = open.every(i => i === best || i._r.ex <= best._r.ex);
      best._clWhy = sharpest ? `Sharpest of ${g.length} similar photos` : bestExp ? `Best exposed of ${g.length} similar photos` : `Best of ${g.length} similar photos`;
    } else best._clWhy = '';
  }
  // 2. balance quality with variety across days, places, people and kinds of shot
  const target = clamp(Math.round(photos.length * 0.2), Math.min(photos.length, 12), 80);
  const byDay = new Map(); for (const c of cands) { if (!byDay.has(c._day)) byDay.set(c._day, []); byDay.get(c._day).push(c); }
  const W = [...byDay.values()].reduce((a, l) => a + Math.sqrt(l.length), 0) || 1;
  const picks = [];
  for (const [day, list] of byDay) {
    const quota = Math.max(Math.min(2, list.length), Math.round(target * Math.sqrt(list.length) / W)) + list.filter(i => i.restored).length; // restoring adds, never bumps
    const chosen = list.filter(i => i.locked), pool = list.filter(i => !i.locked);
    while (chosen.length < quota && pool.length) {
      let bi = -1, bs = -9;
      pool.forEach((c, i) => {
        let sc = c._q;
        if (!chosen.some(x => x._cat === c._cat)) sc += 0.12;
        if (c._dest && !chosen.some(x => x._dest === c._dest)) sc += 0.12;
        if (c._people && !chosen.some(x => x._people)) sc += 0.15;
        const gap = chosen.length ? Math.min(...chosen.map(x => Math.abs(x.time - c.time))) : 3 * H; sc += 0.12 * Math.min(1, gap / (90 * MIN));
        if (sc > bs) { bs = sc; bi = i; }
      });
      const c = pool[bi]; if (c._q < 0.2 && !(c._people && c._q > 0.14)) break;
      chosen.push(c); pool.splice(bi, 1);
    }
    picks.push(...chosen);
    const dl = dayLabel(P, day);
    for (const c of pool) c._skip = c._r.sh < 0.1 ? 'Blurry' : c.m.mean < 45 ? 'Too dark' : c.m.hi > 0.2 ? 'Overexposed' : `${dl} already has stronger ${CAT[c._cat]} shots`;
  }
  // every place gets at least one photo
  for (const d of P._dests) if (!picks.some(p => p._dest === d.id)) { const c = cands.filter(c => c._dest === d.id && !picks.includes(c)).sort((a, b) => b._q - a._q)[0]; if (c) { picks.push(c); c._onlyDest = true; } }
  // 3. reasons people can read
  for (const p of picks) {
    p._pick = true; p._skip = '';
    const dl = dayLabel(P, p._day), dayPicks = picks.filter(x => x._day === p._day), dayAll = P._dayOf.get(p._day).items;
    if (p.locked) p._why = 'You marked this must-include';
    else if (p._people && dayAll.filter(x => x._people && x.type === 'photo').length === 1) p._why = `Only family photo from ${dl}`;
    else if (p._people && !dayPicks.some(x => x !== p && x._people)) p._why = `Best family photo from ${dl}`;
    else if (p._onlyDest) p._why = `Only pick from ${P._destName.get(p._dest)}`;
    else if (p._clWhy) p._why = p._clWhy;
    else if (p._people && p._r.sh < 0.35) p._why = 'Family moment — kept though slightly soft';
    else p._why = { portrait: 'Clear family portrait', candid: 'Natural candid moment', scenery: p._r.ex > 0.7 ? 'Well-lit scenery' : 'Scenery', detail: 'Sharp close-up detail' }[p._cat] ;
  }
  for (const i of items) if (i.excluded) { i._pick = false; i._skip = 'You skipped this'; }
  for (const v of vids) if (!v.excluded) { v._pick = true; v._why = v.locked ? 'You marked this must-include' : `Best ${v.seg?.len?.toFixed(1)}s of this clip`; }
  // album order, cover, carousel
  const albumIds = new Set(picks.map(p => p.id));
  P.albumOrder = P.albumOrder.filter(id => albumIds.has(id));
  P._picks = photos.filter(p => p._pick).sort((a, b) => a.time - b.time);
  const coverScore = p => p._q + (p._people ? 0.15 : 0) + (p.w >= p.h ? 0.05 : 0);
  P._cover = (P.coverId && albumIds.has(P.coverId)) ? P.coverId : P._picks.slice().sort((a, b) => coverScore(b) - coverScore(a))[0]?.id || null;
  P._carousel = P.carouselIds ? P.carouselIds.filter(id => albumIds.has(id)) : suggestCarousel(P);
  return P;
}
function suggestCarousel(P) {
  const out = P._cover ? [P._cover] : []; const byDay = P._days.map(d => P._picks.filter(p => p._day === d.key).sort((a, b) => b._q - a._q));
  for (let round = 0; out.length < 10 && round < 10; round++) for (const l of byDay) { const c = l.find(p => !out.includes(p.id) && (round > 1 || !out.some(id => itemById(id)?._cat === p._cat && itemById(id)?._day === p._day))); if (c && out.length < 10) out.push(c.id); }
  return out.sort((a, b) => a === P._cover ? -1 : b === P._cover ? 1 : itemById(a).time - itemById(b).time);
}
function albumSections(P) {
  const ord = new Map(P.albumOrder.map((id, i) => [id, i]));
  return P._days.map(d => ({ day: d, items: P._picks.filter(p => p._day === d.key).sort((a, b) => (ord.has(a.id) && ord.has(b.id)) ? ord.get(a.id) - ord.get(b.id) : a.time - b.time) })).filter(s => s.items.length);
}

/* ---------- reel plan: strong opener, every place on screen, memorable close ---------- */
function planReel(P, seed) {
  const rnd = mulberry32(seed * 9973 + 7), L = P.settings.reelLen;
  const vids = ready(P).filter(i => i.type === 'video' && !i.excluded), photos = P._picks || [];
  const photoOnly = !vids.length, pd = photoOnly ? 2.4 : 2.0;
  const dur = it => it.type === 'video' ? clamp(it.trim?.len ?? it.seg?.len ?? 3, 1.2, 8) : pd;
  const sc = new Map([...vids, ...photos].map(i => [i, i._q + (i.locked ? 5 : 0) + rnd() * 0.12]));
  const all = [...sc.keys()]; if (!all.length) return { seed, segs: [] };
  const opener = all.reduce((a, b) => (sc.get(b) + (b.type === 'video' ? 0.06 : 0) + (b._people ? 0.05 : 0)) > (sc.get(a) + (a.type === 'video' ? 0.06 : 0) + (a._people ? 0.05 : 0)) ? b : a);
  const lastDays = new Set(P._days.slice(-2).map(d => d.key));
  const closePool = all.filter(i => i !== opener && lastDays.has(i._day)); const cp = closePool.length ? closePool : all.filter(i => i !== opener);
  const closer = cp.length ? cp.reduce((a, b) => (sc.get(b) + 0.25 * (b._r?.co || 0)) > (sc.get(a) + 0.25 * (a._r?.co || 0)) ? b : a) : null;
  // every day (and so every place) gets screen time, weighted by how much was shot
  const groups = P._days.map(d => ({ key: d.key, days: [d.key] }));
  const used = new Set([opener, closer].filter(Boolean));
  let budget = L - dur(opener) - (closer ? dur(closer) : 0);
  const gItems = groups.map(g => all.filter(i => !used.has(i) && g.days.includes(i._day)).sort((a, b) => sc.get(b) - sc.get(a)));
  const wsum = gItems.reduce((s, l) => s + Math.sqrt(l.length || 0), 0) || 1;
  const chosen = new Set();
  gItems.forEach(l => { const share = budget * Math.sqrt(l.length) / wsum; let t = 0, vt = 0; for (const it of l) { if (!it.locked && t >= share - 0.5) continue; if (!it.locked && it.type === 'video' && vt > share * 0.6 && l.some(x => x.type === 'photo' && !chosen.has(x))) continue; chosen.add(it); t += dur(it); if (it.type === 'video') vt += dur(it); } });
  let total = [...chosen, ...used].reduce((s, i) => s + dur(i), 0);
  const rest = all.filter(i => !used.has(i) && !chosen.has(i)).sort((a, b) => sc.get(b) - sc.get(a));
  while (total < L - 0.5 && rest.length) { const it = rest.shift(); chosen.add(it); total += dur(it); }
  const mid = [...chosen].sort((a, b) => a.time - b.time);
  const segs = [opener, ...mid, closer].filter(Boolean).map(it => ({ id: it.id, dur: dur(it), in: it.type === 'video' ? (it.trim?.in ?? it.seg?.in ?? 0) : 0 }));
  // fit the length: stretch photos when short, tighten when locked picks push it long
  const sum = () => segs.reduce((s, g) => s + g.dur, 0); const ph = segs.filter(g => itemById(g.id).type === 'photo');
  if (sum() < Math.min(30, L) && ph.length) { const add = (Math.min(30, L) - sum()) / ph.length; ph.forEach(g => g.dur = Math.min(3.6, g.dur + add)); }
  const cap = Math.min(60, L + 2); if (sum() > cap && ph.length) { const cut = (sum() - cap) / ph.length; ph.forEach(g => g.dur = Math.max(1.5, g.dur - cut)); }
  segs.forEach(g => g.dur = Math.round(g.dur * 100) / 100);
  let lastDay = null; segs.forEach((g, i) => { const it = itemById(g.id); if (i > 0 && it._day !== lastDay) g.title = true; lastDay = it._day; });
  return { seed, segs, photoOnly };
}
const reelLength = P => (P.reel?.segs || []).reduce((s, g) => s + g.dur, 0);
