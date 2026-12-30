/* ---------- app state ---------- */
const importing = new Set(); // projects whose files are being read right now; each project has its own queue
const S = { project: null, thumbs: new Map(), orig: new Map(), edit: null, files: new Map(), view: 'home', get running() { return importing.has(this.project); }, out: { reel: null, photos: null }, player: null, persist: false };
const isVideoFile = f => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|3gp)$/i.test(f.name);
/* The photo-and-video pickers list image types one by one instead of "image/*". On iPhone, "image/*" makes Safari take each file
   from the Photos sheet as it is and then re-save EVERY picked video itself, one after another, before the page gets anything:
   the long wait after ✓. Without it the Photos sheet hands videos over as they are and only converts the ones Safari can't
   read (and HEIC photos arrive as JPEG). The same list is in src/head.html (#picker, #repicker). */
const MEDIA_ACCEPT = 'image/jpeg,image/png,image/heic,image/heif,image/webp,image/gif,image/avif,video/*,.heic,.heif,.mov,.mp4,.m4v';
const isMediaFile = f => /^(image|video)\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp|gif|mp4|mov|m4v|webm|3gp)$/i.test(f.name);
const itemById = id => S.project?.items.find(i => i.id === id);
const ready = P => P.items.filter(i => i.status === 'done');
let saveT = null;
/* a change that couldn't be stored (phone storage full, private browsing): say so once, instead of losing it quietly */
function saveFailed(e) {
  if (S.saveErr) return; S.saveErr = e || true;
  const full = /quota|space|full/i.test(String(e?.name || '') + String(e?.message || ''));
  toast(full ? 'Your phone’s storage is full, so the latest changes aren’t saved. Free some space, or back up this trip from Share.' : 'The latest changes couldn’t be saved on this device. Keep TripEdit open and try again.', 8000);
}
/* save straight away when TripEdit goes to the background or closes, so a change made just before isn't lost */
const flushSave = () => { if (saveT) saveProject(true); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { flushSave(); if (S.rendering) S.renderHidden = true; } });
addEventListener('pagehide', flushSave);
function saveProject(now) {
  const P = S.project; if (!P) return;
  // a project is only kept once it has at least one photo or video, so New trip / Edit photos / Collage don't leave empty entries behind
  P.updated = Date.now();
  const go = () => !P.items.length ? DB.del('projects', P.id).catch(() => { }) : DB.put('projects', P.id, JSON.parse(JSON.stringify(P, (k, v) => k.startsWith('_') ? undefined : v))).then(() => { S.saveErr = null; }, e => { console.warn(e); saveFailed(e); });
  if (now) { clearTimeout(saveT); saveT = null; return go(); }
  if (!saveT) saveT = setTimeout(() => { saveT = null; go(); }, 400);
}
async function getBlob(it) { return S.files.get(it.id) || await DB.get('blobs', S.project.id + ':' + it.id); }
// collages and photo sets were renamed "Family trip · <month>" by older versions: give them back their own name
function fixPhotoTitle(P) { if (P.kind === 'photos' && !P.titleEdited && /^(Family trip|Our trip|New trip) · /.test(P.title || '')) P.title = P.collage ? 'My collage' : 'Photo edits'; return P; }
/* projects made from exactly the same photos and videos (same kind): the newest-worked-on one is kept, the rest are copies */
const copyKey = p => [p.kind || 'trip', p.collage ? 'c' : '', p.group || '', ...p.items.map(i => i.name + '|' + i.size).sort()].join('\n');
function projectCopies(list) {
  const by = new Map(); for (const p of list) { const k = copyKey(p); by.has(k) ? by.get(k).push(p) : by.set(k, [p]); }
  return [...by.values()].filter(g => g.length > 1).map(g => g.sort((a, b) => (b.updated || b.created) - (a.updated || a.created)));
}
function newProject(o = {}) {
  if (o.event) { const P = newProject(); setEvent(P, o.event); return P; }
  if (o.outing) { const P = newProject(); P.outing = true; P.kindChosen = true; P.title = 'New outing'; P.settings.reelLen = 20; return P; }
  return { id: 'p' + uid(), title: 'New trip', created: Date.now(), items: [], names: { day: {}, dest: {} }, settings: { reelLen: 45, sound: 'music', style: 'sunny', titles: true, gps: false, enhance: true }, albumOrder: [], coverId: null, carouselIds: null, reel: null, highlights: false, titleEdited: false };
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
    const it = { id: uid(), name: f.name, size: f.size, lastModified: f.lastModified, mime: f.type, type: isVideoFile(f) ? 'video' : 'photo', status: 'queued', _at: Date.now() };
    P.items.push(it); byKey.set(key, it); S.files.set(it.id, f); added++;
  }
  if (dup) toast(`${plural(dup, 'file')} already in this trip, skipped`); else if (skipped) toast(`${plural(skipped, 'file')} aren’t photos or videos, skipped`);
  saveProject(true); if (added) { storeQueued(P); runQueue(); } refresh();
}
/* Each original is copied into this device's storage before it is read, so leaving the page mid-import loses nothing, but reading
   starts as soon as the first one is saved instead of after all of them (which kept the first thumbnail waiting on hundreds of MB). */
const storing = new Set(); let storedTick = [];
// a copy that takes too long (a slow disk, or storage that stopped answering) no longer holds the import up: the file is read anyway
const SAVE_WAIT = 10e3;
const savedFirst = it => it.stored || it.storeFailed || !S.files.has(it.id) || Date.now() - (it._at || 0) > SAVE_WAIT;
/* the job's result, or an error if it hasn't answered in time, so one stuck file can't hold up the rest */
function inTime(job, ms, msg) { let t; return Promise.race([job, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(msg)), ms); })]).finally(() => clearTimeout(t)); }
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
const IMPORT_AT_ONCE = { photo: IOS ? 3 : 5, video: IOS ? 2 : 3 };
async function runQueue() {
  // the queue is per project: a trip left while still importing must not keep the next one waiting
  const P = S.project; if (!P || importing.has(P)) return; importing.add(P);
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
        await Promise.race([...live, ...(waiting ? [nextStored(), sleep(2000)] : [])]); continue;
      }
      busy[it.type]++;
      const job = processItem(P, it).finally(() => { busy[it.type]--; live.delete(job); paint(); });
      live.add(job);
    }
    await Promise.all(live);
  } finally { importing.delete(P); }
  if (S.project === P) {
    if (P.highlights) { curate(P); if (!P.reel && S.view !== 'best') remakeReel(P); }
    saveProject(true); refresh();
    if (P.kind !== 'photos') runBestCheck(P); // check faces in similar photos now, so Best shots is ready by the time it's opened
    runPeopleCheck(P); // then see who is who (waits for the face check above)
    runSoundCheck(P); // and listen to the clips for laughter, voices and sea sounds
  }
}
async function processItem(P, it) {
  it.status = 'working';
  try {
    const blob = await inTime(getBlob(it), 30e3, 'This device’s storage didn’t answer. Tap Retry.');
    if (!blob) { it.needsFile = true; throw new Error('The original file isn’t on this device any more. Add it again to retry.'); }
    it.needsFile = false;
    const slow = 'This file took too long to read. Tap Retry.';
    const meta = await inTime(it.type === 'video' ? readMovMeta(blob) : (/jpe?g$/i.test(it.name) || /jpeg/.test(blob.type) ? readJpegMeta(blob) : /hei[cf]$/i.test(it.name) || /hei[cf]/.test(blob.type) ? readHeicMeta(blob) : Promise.resolve({})), 30e3, slow);
    it.time0 = meta.time ?? null; it.src0 = meta.time ? (meta.src || 'exif') : null;
    const g = it.groupTime ?? S.ftMeta?.get(it.name)?.time; if (g) { it.time0 = g; it.src0 = 'exif'; } // Friends trip: the time it was taken, sent along with the shared file
    if (meta.lat != null) { it.lat = meta.lat; it.lon = meta.lon; }
    const thumb = await (it.type === 'video' ? inTime(analyzeVideo(it, blob), 180e3, slow) : inTime(analyzePhoto(it, blob), 90e3, slow));
    await inTime(DB.put('thumbs', P.id + ':' + it.id, thumb), 3e3, 'slow').catch(() => { });
    if (S.thumbs.has(it.id)) URL.revokeObjectURL(S.thumbs.get(it.id));
    S.thumbs.set(it.id, URL.createObjectURL(thumb));
    it.status = 'done'; it.error = null;
  } catch (e) { it.status = 'error'; it.error = e.message || String(e); }
}
/* Photo thumbnails and picking scores are made in background workers when the browser allows it (Safari 16.4+, Chrome, Firefox),
   several at once and off the main thread, so the screen stays responsive while hundreds of photos come in.
   Anything a worker can't read (HEIC in some browsers, older phones) is done here on the page as before. */
const THUMBS = { pool: null, stuck: 0, jobs: new Map(), off: typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || 'FaceDetector' in window };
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
  const job = new Promise((res, rej) => { THUMBS.jobs.set(id, { res, rej, w }); w.postMessage({ id, blob, max }); });
  return inTime(job, 10e3, 'worker stuck').catch(e => { if (e.message === 'worker stuck') dropThumbPool(); throw e; });
}
// a worker that never answers (phones can stop them without saying so): its photos are read on the page, and after a second time all are
function dropThumbPool() {
  const pool = THUMBS.pool; if (!pool) return; THUMBS.pool = null; if (++THUMBS.stuck >= 2) THUMBS.off = true;
  pool.forEach(w => w.terminate()); for (const j of THUMBS.jobs.values()) j.rej(new Error('worker stopped')); THUMBS.jobs.clear();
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
  const url = URL.createObjectURL(blob); let v;
  try {
    v = await openVideo(url, blob.size > 150e6 ? 40000 : 15000);
    if (!v.videoWidth) throw new Error('This video can’t be decoded in this browser.');
    it.w = v.videoWidth; it.h = v.videoHeight; it.dur = Math.round(v.duration * 100) / 100;
    if (!isFinite(v.duration) || v.duration <= 0) throw new Error('This video has no readable length.');
    // each seek makes the browser decode from the nearest keyframe, the slow part, so a few well-spread samples are taken
    // and the best one's frame is kept as the thumbnail (no seeking back to it)
    const K = clamp(Math.round(v.duration / 2), 3, 6); const samples = []; let prev = null, miss = 0;
    for (let k = 0; k < K; k++) {
      const t = (k + 0.5) / K * v.duration;
      // a frame that doesn't come in time is skipped, not the whole video; two in a row and it is ranked on what was read
      try { await seekFrame(v, t, samples.length ? 6000 : 12000); miss = 0; } catch (e) { if (/format/.test(e.message) || ++miss >= 2) break; continue; }
      const big = scaled(v, 720), c = scaled(big, 256); const m = analyzeCanvas(c);
      const g = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let diff = 0;
      if (prev) { for (let i = 0; i < g.length; i += 16) diff += Math.abs(g[i] - prev[i]); diff /= g.length / 16 * 255; }
      prev = g; freeCanvas(c); samples.push({ t, m, motion: diff, big });
    }
    if (!samples.length) throw new Error('This video took too long to read here. Tap Retry.');
    const maxSh = Math.max(...samples.map(s => s.m.sharp), 1);
    samples.forEach(s => { const e = 1 - Math.abs(s.m.mean - 120) / 120; s.score = 0.5 * s.m.sharp / maxSh + 0.3 * e + 0.2 * Math.min(1, s.motion * 12) - (s.motion > 0.18 ? 0.3 : 0); });
    const best = samples.reduce((a, b) => b.score > a.score ? b : a);
    it.m = best.m; it.motion = Math.round(samples.reduce((s, x) => s + x.motion, 0) / samples.length * 1000) / 1000;
    const len = Math.min(3.2, v.duration); it.seg = { in: Math.round(clamp(best.t - len / 2, 0, v.duration - len) * 100) / 100, len: Math.round(len * 100) / 100 };
    samples.forEach(s => s !== best && freeCanvas(s.big));
    try { return await toBlob(best.big, 'image/jpeg', 0.82); } finally { freeCanvas(best.big); }
  } finally { shutVideo(v); URL.revokeObjectURL(url); }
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
  const days = new Map(), evKey = P.event ? eventSessions(items) : null; // an event: one chapter per ceremony (event.js)
  for (const it of items) { const k = it.dayOverride || evKey?.get(it) || dayKeyOf(it.time); it._day = k; if (!days.has(k)) days.set(k, []); days.get(k).push(it); }
  P._days = [...days.keys()].sort().map((k, i) => ({ key: k, idx: i + 1, items: days.get(k).sort((a, b) => a.time - b.time) }));
  P._dayOf = new Map(P._days.map(d => [d.key, d]));
  const geo = items.filter(i => i.lat != null).sort((a, b) => a.time - b.time); const dests = [];
  for (const it of geo) {
    let d = dests.find(d => haversine(d.lat, d.lon, it.lat, it.lon) < 30);
    if (!d) { let id = 'g' + Math.round(it.lat * 5) + '_' + Math.round(it.lon * 5); while (dests.some(x => x.id === id)) id += 'x'; d = { id, lat: it.lat, lon: it.lon, n: 0 }; dests.push(d); }
    d.n++; it._dest = d.id; if (d.t0 == null) d.t0 = it.time;
  }
  const us = P.stopsU || []; // stops the person added for files with no location (stops.js)
  for (const it of items) if (it.lat == null) {
    const sid = it.stop || P.stopDay?.[it._day], u = sid && us.find(x => x.id === sid);
    if (u) { it._dest = u.id; let d = dests.find(x => x.id === u.id); if (!d) dests.push(d = { id: u.id, lat: u.lat, lon: u.lon, n: 0, user: true, approx: u.lat == null }); d.n++; if (d.t0 == null || it.time < d.t0) d.t0 = it.time; continue; }
    let best = null, bd = 12 * H; for (const g of geo) { const dd = Math.abs(g.time - it.time); if (dd < bd) { bd = dd; best = g; } }
    it._dest = best ? best._dest : null;
  }
  for (const d of dests) { const f = P.stopFix?.[d.id]; if (f) { d.lat = f.lat; d.lon = f.lon; d.approx = f.lat == null; } } // a stop the person moved
  placeApprox(dests);
  P._dests = dests.map((d, i) => { const place = d.approx ? null : placeAt(d.lat, d.lon); return { ...d, place, name: P.names.dest[d.id] || place?.name || `Place ${i + 1}` }; });
  // two stops in the same named place get told apart
  for (const d of P._dests) if (!P.names.dest[d.id] && d.place) { const same = P._dests.filter(x => !P.names.dest[x.id] && x.place?.name === d.place.name); if (same.length > 1) d.name = `${d.place.name} ${same.indexOf(d) + 1}`; }
  P._destName = new Map(P._dests.map(d => [d.id, d.name]));
  for (const d of P._days) { const c = new Map(); d.items.forEach(i => i._dest && c.set(i._dest, (c.get(i._dest) || 0) + 1)); d.dests = [...c.keys()]; d.main = [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || null; }
  P._odl = null; P._oprof = null; P._edl = null; // outing day names (outing.js) and event chapter names (event.js) follow new photos
  if (!P.titleEdited && items.length && P.kind !== 'photos') { P.title = P.event ? eventTitle(P) : P.outing ? outingTitle(P) : autoTitle(P); }
}
const dayLabel = (P, key) => P.names.day[key] || (P.event ? eventDayLabel(P, key) : P.outing ? outingDayLabel(P, key) : `Day ${P._dayOf?.get(key)?.idx ?? '?'}`);
const destLine = (P, d) => d.dests.map(id => P._destName.get(id)).join(' → ');

/* ---------- picking the best moments ---------- */
function category(m) {
  const people = m.faces > 0 || m.skin > 0.015;
  if (m.faces > 0 && m.skin > 0.04 || m.skin > 0.07) return 'portrait';
  if (people) return 'candid';
  if (m.sharpC > 2.2 * (m.sharpE + 1) && m.sharpC > 60) return 'detail';
  return 'scenery';
}
const CAT = { portrait: 'portrait', candid: 'candid moment', scenery: 'scenery', detail: 'small detail' };
function scoreItems(list, night) {
  const rank = (key, out) => { const s = [...list].sort((a, b) => a.m[key] - b.m[key]); s.forEach((it, i) => it._r[out] = s.length > 1 ? i / (s.length - 1) : 0.6); };
  list.forEach(i => i._r = {}); rank('sharp', 'sh'); rank('color', 'co'); rank('contrast', 'ct');
  for (const it of list) {
    const m = it.m; let e = night ? 1 - Math.abs(Math.min(m.mean, 120) - 95) / 120 - m.hi * 2.5 - m.lo * 1.2 : 1 - Math.abs(m.mean - 120) / 120 - (m.hi + m.lo) * 2.5; e = clamp(e, 0, 1); it._r.ex = e;
    it._people = m.faces > 0 || m.skin > 0.015; it._cat = category(m);
    it._q = 0.36 * it._r.sh + 0.24 * e + 0.14 * it._r.co + 0.1 * it._r.ct + 0.16 * (it._people ? 1 : 0);
    if (it.type === 'video') it._q += 0.05 * clamp(it.motion * 15, 0, 1);
    if (it.votes) it._q += 0.05 * Math.min(3, it.votes); // Friends trip: stars from the group
  }
}
// closed eyes leave a photo out, unless the person chose it themselves (must-include, added back, their pick of the takes)
const shutOut = i => i.type === 'photo' && !i.locked && !i.restored && !i.gpick && !i.gkeep && !i.excluded && eyesShut(i.fa);
function curate(P) {
  regroup(P);
  const items = ready(P), photos = items.filter(i => i.type === 'photo'), vids = items.filter(i => i.type === 'video');
  const O = !!P.outing, E = !!P.event; scoreItems(photos, O); scoreItems(vids, O); peopleOf(P); // who is in each photo (people.js), from faces matched on this device
  P._stars = E ? eventStars(P) : null; // an event's couple or birthday star (event.js)
  items.forEach(i => { i._pick = false; i._why = ''; i._skip = ''; i._cl = null; i._clWhy = ''; i._onlyWho = null; i._evStar = false; });
  // 1. group duplicates, bursts and repeated takes of the same shot (best.js), and keep the best take of each
  const groups = groupSimilar(photos), cands = [];
  P._groups = [];
  for (const { items: g, kind } of groups) {
    const id = 'c' + g[0].id; g.forEach(i => { i._cl = g.length > 1 ? id : null; i._clKind = kind; i._clSize = g.length; i._bs = null; i._flaws = []; });
    const open = g.filter(i => !i.excluded); if (!open.length) continue;
    if (g.length === 1) { g[0]._clWhy = ''; if (shutOut(g[0])) g[0]._skip = 'Eyes closed'; else cands.push(...open); continue; }
    const ranked = rankGroup(open), mine = open.find(i => i.gpick), locked = open.filter(i => i.locked);
    const best = mine || locked[0] || ranked[0], keep = open.filter(i => i !== best && (i.gkeep || i.locked));
    if (shutOut(best)) best._skip = 'Eyes closed in every take'; else cands.push(best); cands.push(...keep);
    for (const i of open) if (i !== best && !keep.includes(i)) i._skip = (kind === 'dup' ? 'Duplicate of a picked photo' : kind === 'burst' ? 'Burst shot — a stronger frame was picked' : 'Another take of a picked shot') + (i._flaws.length ? ' · ' + i._flaws.join(', ') : '');
    best._clWhy = mine ? `Your pick of ${g.length} similar photos` : `Best of ${g.length} similar photos · ${whyText(ranked[0]._bwhy).toLowerCase()}`;
    keep.forEach(i => i._clWhy = 'You kept this take too');
    P._groups.push({ id, kind, items: g, best, keep, auto: ranked[0] });
  }
  // 2. balance quality with variety across days, places, people and kinds of shot
  // an outing is a few hours: a smaller album, people first, and only the best couple of food shots
  // an event (a photographer's thousands): a bigger album, like the ones studios make, but still only the best 15%
  const target = E ? clamp(Math.round(photos.length * 0.15), Math.min(photos.length, 20), 300) : O ? clamp(Math.round(photos.length * 0.3), Math.min(photos.length, 8), 30) : clamp(Math.round(photos.length * 0.2), Math.min(photos.length, 12), 80);
  const isFood = c => c.type === 'photo' && sceneOf(c).food >= 0.5, isGroup = c => sceneOf(c).group > 0;
  const byDay = new Map(); for (const c of cands) { if (!byDay.has(c._day)) byDay.set(c._day, []); byDay.get(c._day).push(c); }
  const W = [...byDay.values()].reduce((a, l) => a + Math.sqrt(l.length), 0) || 1;
  const picks = [];
  for (const [day, list] of byDay) {
    const quota = Math.max(Math.min(2, list.length), Math.round(target * Math.sqrt(list.length) / W)) + list.filter(i => i.restored || i.gkeep).length; // restoring or keeping an extra take adds, never bumps
    const chosen = list.filter(i => i.locked || i.gkeep || i.gpick), pool = list.filter(i => !chosen.includes(i));
    while (chosen.length < quota && pool.length) {
      let bi = -1, bs = -9;
      pool.forEach((c, i) => {
        let sc = c._q;
        if (!chosen.some(x => x._cat === c._cat)) sc += 0.12;
        if (c._dest && !chosen.some(x => x._dest === c._dest)) sc += 0.12;
        if (c._people && !chosen.some(x => x._people)) sc += 0.15;
        const gap = chosen.length ? Math.min(...chosen.map(x => Math.abs(x.time - c.time))) : 3 * H; sc += 0.12 * Math.min(1, gap / (90 * MIN));
        sc += pplScore(P, c, picks.concat(chosen)); // favourite people, everyone included, no one person everywhere
        if (E) sc += evPickScore(P, c, chosen, quota) + evAiScore(c); // candids first, a few posed group photos and details, the couple in every chapter
        if (O) { const nf = chosen.filter(isFood).length; if (isFood(c)) sc += nf ? (nf >= 2 ? -0.35 : -0.05) : 0.1; if (isGroup(c)) sc += chosen.some(isGroup) ? 0.06 : 0.16; }
        if (sc > bs) { bs = sc; bi = i; }
      });
      const c = pool[bi]; if (c._q < 0.2 && !(c._people && c._q > 0.14)) break;
      chosen.push(c); pool.splice(bi, 1);
    }
    picks.push(...chosen);
    const dl = dayLabel(P, day);
    for (const c of pool) c._skip = c._r.sh < 0.1 ? 'Blurry' : c.m.mean < (O ? 22 : 45) ? 'Too dark' : c.m.hi > 0.2 ? 'Overexposed' : (E && (evAiSkip(c) || evSkipWhy(P, c, chosen, dl))) || (O && isFood(c) && chosen.filter(isFood).length >= 2 ? 'Two stronger food shots are already in' : `${dl} already has stronger ${CAT[c._cat]} shots`);
  }
  if (E) { evEnsureStars(P, picks, cands); evEnsureMoments(P, picks, cands); } // the couple in every chapter; every ritual the AI found
  // every place gets at least one photo
  for (const d of P._dests) if (!picks.some(p => p._dest === d.id)) { const c = cands.filter(c => c._dest === d.id && !picks.includes(c)).sort((a, b) => b._q - a._q)[0]; if (c) { picks.push(c); c._onlyDest = true; } }
  // every person seen in more than one photo appears at least once (passers-by and hidden people don't count)
  for (const o of pplShown(P)) if (o.n >= 2 && !picks.some(p => p._who?.includes(o.id))) { const c = cands.filter(c => c._who?.includes(o.id) && !picks.includes(c) && c._q >= 0.18).sort((a, b) => b._q - a._q)[0]; if (c) { picks.push(c); c._onlyWho = o.id; } }
  // 3. reasons people can read
  for (const p of picks) {
    p._pick = true; p._skip = '';
    const dl = dayLabel(P, p._day), dayPicks = picks.filter(x => x._day === p._day), dayAll = P._dayOf.get(p._day).items;
    if (p.locked) p._why = 'You marked this must-include';
    else if (E && evAiWhy(P, p)) p._why = evAiWhy(P, p);
    else if (E && evWhy(P, p, dayPicks, dl)) p._why = evWhy(P, p, dayPicks, dl);
    else if (pplWhy(P, p)) p._why = pplWhy(P, p);
    else if (p._onlyWho) p._why = `Makes sure everyone in the ${P.event ? 'event' : 'trip'} is in the album`;
    else if (O && isGroup(p) && !dayPicks.some(x => x !== p && isGroup(x) && x._q > p._q)) p._why = 'Best group shot · everyone together';
    else if (O && isFood(p)) p._why = picks.filter(isFood).length > 1 ? 'One of the best food shots' : 'Best food shot';
    else if (p._people && dayAll.filter(x => x._people && x.type === 'photo').length === 1) p._why = `Only group photo from ${dl}`;
    else if (p._people && !dayPicks.some(x => x !== p && x._people)) p._why = `Best group photo from ${dl}`;
    else if (p._onlyDest) p._why = `Only pick from ${P._destName.get(p._dest)}`;
    else if (p._clWhy) p._why = p._clWhy;
    else if (p._people && p._r.sh < 0.35) p._why = 'Family moment — kept though slightly soft';
    else p._why = { portrait: 'Clear portrait', candid: 'Natural candid moment', scenery: p._r.ex > 0.7 ? 'Well-lit scenery' : 'Scenery', detail: 'Sharp close-up detail' }[p._cat] ;
    if (O && P.settings.enhance && !p.enhOff && nightFixOn(p) && !p.locked) p._why += ' · night fix on';
  }
  for (const i of items) if (i.excluded) { i._pick = false; i._skip = 'You skipped this'; }
  for (const v of vids) if (!v.excluded) { v._pick = true; v._why = v.locked ? 'You marked this must-include' : `Best ${v.seg?.len?.toFixed(1)}s of this clip`; }
  // album order, cover, carousel
  const albumIds = new Set(picks.map(p => p.id));
  P.albumOrder = P.albumOrder.filter(id => albumIds.has(id));
  P._picks = photos.filter(p => p._pick).sort((a, b) => a.time - b.time);
  const coverScore = p => p._q + (p._people ? 0.15 : 0) + (p.w >= p.h ? 0.05 : 0) + (E && allStars(P, p) ? 0.3 : 0);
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

/* ---------- reel plan: see story.js (planReel, tryAnotherEdit) ---------- */
const reelLength = P => (P.reel?.segs || []).reduce((s, g) => s + g.dur, 0);
