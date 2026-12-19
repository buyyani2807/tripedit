/* ---------- Edit photos (no album or reel) and the Collage maker ---------- */
/* Both use a light "photos" project: the same storage, editor, Premium and AI tools as trips, without curation. */
let photoNext = 'photos', photoFresh = false;
A.photoEdit = () => { photoNext = 'photos'; photoFresh = false; $('#photoPicker').click(); };
// a new collage always starts its own project, also from "Done. Make another?" inside a collage (it used to add the photos to the open one)
A.collageNew = () => { photoNext = 'collage'; photoFresh = true; $('#photoPicker').click(); };
A.photosAdd = () => { photoNext = S.view === 'collage' ? 'collage' : 'photos'; photoFresh = false; $('#photoPicker').click(); };
/* the same photos picked again for a new collage / photo set: reopen the saved one instead of saving a copy.
   Name + size only: iPhone Safari gives picked photos a new "last modified" time on every pick. */
const photoKey = f => f.name + '|' + f.size;
const sameSetKey = list => list.map(photoKey).sort().join('\n');
async function findSamePhotos(files, collage) {
  const want = sameSetKey(files);
  return (await DB.all('projects').catch(() => [])).filter(p => p.kind === 'photos' && !!p.collage === collage && p.items?.length === files.length && sameSetKey(p.items) === want)
    .sort((a, b) => (b.updated || b.created) - (a.updated || a.created))[0] || null;
}
$('#photoPicker').onchange = async e => {
  const files = [...e.target.files].filter(isMediaFile).filter(f => !isVideoFile(f)); e.target.value = '';
  if (!files.length) return toast('Choose one or more photos');
  const fresh = photoFresh; photoFresh = false;
  if (fresh || !S.project || S.project.kind !== 'photos') {
    const same = await findSamePhotos(files, photoNext === 'collage');
    if (same) { await openProject(same.id, photoNext); if (S.aiPick && files.length === 1) { const it = S.project.items.find(i => photoKey(i) === photoKey(files[0])); if (it) A.edit({ id: it.id }); } return toast(photoNext === 'collage' ? 'You already have a collage with these photos, so it’s opened here.' : 'These photos are already in a saved project, so it’s opened here.', 4500); }
    const P = newProject(); P.kind = 'photos'; P.title = photoNext === 'collage' ? 'My collage' : 'Photo edits'; P.settings.enhance = false;
    S.project = P; S.thumbs.clear(); S.orig.clear(); S.files.clear(); S.out = { reel: null, photos: null }; await saveProject(true); requestPersist();
  }
  const before = new Set(S.project.items.map(i => i.id));
  await addFiles(files);
  if (photoNext === 'collage') { const c = collageState(S.project); for (const it of S.project.items) if (!before.has(it.id) && it.type === 'photo' && c.ids.length < 9) c.ids.push(it.id); saveProject(); }
  if (S.view !== photoNext) go(photoNext);
  const added = S.project.items.filter(i => !before.has(i.id) && i.type === 'photo');
  if (S.project.kind === 'photos' && added.length === 1 && photoNext === 'photos') {
    // one photo (a new set, or "Edit another photo"): straight into the editor once it's imported
    const id = added[0].id, t0 = Date.now();
    const wait = () => { const it = itemById(id); if (it?.status === 'done') A.edit({ id }); else if (it?.status !== 'error' && Date.now() - t0 < 60e3) setTimeout(wait, 300); };
    wait();
  }
};
const photoItems = P => P.items.filter(i => i.type === 'photo');
const tileKey = i => [i.status, S.thumbs.get(i.id) || '', i.edit || i.aiLayer ? 1 : 0].join('|');
// while importing, only tiles that changed are redrawn, so finished photos appear one by one without the grid flickering
function paintPhotoGrid() {
  const g = $('#pgrid'); if (!g) return; const ph = photoItems(S.project), have = new Map([...g.children].map(e => [e.dataset.tid, e]));
  let prev = null;
  for (const i of ph) {
    let el = have.get(i.id); have.delete(i.id);
    if (!el || el.dataset.k !== tileKey(i)) { const t = document.createElement('template'); t.innerHTML = photoTile(i).trim(); const n = t.content.firstChild; if (el) el.replaceWith(n); el = n; }
    if (el.previousElementSibling !== prev || !el.parentNode) prev ? prev.after(el) : g.prepend(el);
    prev = el;
  }
  have.forEach(e => e.remove());
  const p = $('#pprog'); if (p) p.innerHTML = photoProgress();
  $('[data-act="go"][data-v="collage"]')?.toggleAttribute('disabled', !ph.some(i => i.status === 'done'));
}
function photoProgress() {
  const ph = photoItems(S.project), left = ph.filter(i => i.status === 'queued' || i.status === 'working').length; if (!left) return '';
  const done = ph.length - left;
  return `<div class="row" style="justify-content:space-between"><strong>Adding ${done + 1} of ${ph.length}…</strong><span class="muted small">You can start editing the ones that are ready</span></div><div class="bar" role="progressbar" aria-valuenow="${Math.round(done / ph.length * 100)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${Math.round(done / ph.length * 100)}%"></span></div>`;
}
function photoTile(i) {
  const busy = i.status !== 'done', err = i.status === 'error';
  return `<div class="tile ptile" data-tid="${i.id}" data-k="${tileKey(i)}"><button class="open" data-act="${busy ? '' : 'edit'}" data-id="${i.id}" aria-label="Edit ${esc(i.name)}" ${busy ? 'disabled' : ''}>${S.thumbs.has(i.id) ? img(i.id, i.name) : '<span class="ph0"></span>'}</button>
    ${err ? `<span class="why">Couldn’t open this file</span>` : busy ? '<span class="why">Importing…</span>' : i.edit || i.aiLayer ? '<span class="chip est">Edited</span>' : ''}
    ${busy ? '' : `<span class="tb"><button data-act="photoSave" data-id="${i.id}" aria-label="Save this photo" title="Save">${ico('down', 18)}</button><button data-act="photoDel" data-id="${i.id}" aria-label="Remove from this set" title="Remove">✕</button></span>`}</div>`;
}
function viewPhotos() {
  const P = S.project; if (!P) return go('home'); const ph = photoItems(P), ready = ph.filter(i => i.status === 'done');
  main.innerHTML = `<section class="band"><div class="wrap">${dscBar('photos')}
    <div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
      <div><p class="kicker"><i></i>Photo editor</p><h2 style="margin:4px 0">${esc(P.title)}</h2><p class="muted small" style="margin:0">Tap a photo to edit it: one-tap enhance, styles, retouch, object removal, background, expand, text, upscale and Premium AI.</p></div>
      <div class="row"><button class="btn" data-act="photosAdd">${ico('plus', 18)} Add photos</button><button class="btn teal" data-act="go" data-v="collage" ${ready.length ? '' : 'disabled'}>${ico('grid', 18)} Make a collage</button></div>
    </div>
    <div class="prog" id="pprog" aria-live="polite" style="margin-top:14px">${photoProgress()}</div>
    <div id="doneNext" hidden style="margin-top:14px"></div>
    <div class="grid pgrid" id="pgrid" style="margin-top:16px">${ph.map(photoTile).join('')}</div>
    ${ph.length ? `<div class="row" style="margin-top:16px"><button class="btn primary" data-act="photosSaveAll" ${ready.length ? '' : 'disabled'}>${ico('down', 18)} Save ${ready.length > 1 ? `all ${ready.length}` : 'photo'}</button><span class="small muted">Saved at full quality. Location is removed unless you turn it on in a trip’s settings.</span></div>` : '<p class="muted" style="margin-top:16px">No photos yet. Tap Add photos.</p>'}
  </div></section>`;
}
/* one photo, full quality, with every edit (shared with the trip exports) */
async function renderPhoto(it, P, aspect, strip) {
  const bmp = await decodeImage(await getSource(it)); const e = strip ? stripEdit(it.edit) : it.edit, up = e?.up?.scale || 1;
  const full = scaled(bmp, up > 1 ? Math.max(srcW(bmp), srcH(bmp)) : 4096); if (bmp.close) bmp.close();
  await prepEdit(it); editPipeline(full, it, P, { strip, sharpen: up === 1 }); const png = !!(!strip && e?.bg?.mode === 'remove' && e.bg.mask);
  const r = cropRect(full.width, full.height, aspect || 0, it.crop || { fx: it.m?.fx ?? 0.5, fy: it.m?.fy ?? 0.5 });
  let c = canvasOf(r.w, r.h); c.getContext('2d').drawImage(full, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  if (up > 1) { const k2 = Math.min(up, Math.sqrt(16e6 / (r.w * r.h))); if (k2 > 1.05) { const big = upscaleCanvas(c, Math.pow(2, Math.ceil(Math.log2(k2)))); c = canvasOf(r.w * k2, r.h * k2); const cx = c.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(big, 0, 0, c.width, c.height); } sharpenPass(c, Math.max(e.up.sharp, 0.35)); }
  else if (Math.max(c.width, c.height) > 4096) { const sc = 4096 / Math.max(c.width, c.height); const c2 = canvasOf(c.width * sc, c.height * sc); c2.getContext('2d').drawImage(c, 0, 0, c2.width, c2.height); c = c2; }
  let b; if (png) b = await toBlob(c, 'image/png'); else { b = await toBlob(c, 'image/jpeg', 0.92); if (Number.isFinite(it.time)) b = await withExif(b, it.time, P.settings.gps && it.lat != null ? { lat: it.lat, lon: it.lon } : null); }
  return { blob: b, ext: png ? 'png' : 'jpg' };
}
async function photosSave(ids) {
  const P = S.project, pw = needsPaywall(ids); let strip = false;
  if (pw.length) { const ch = await paywall(pw); if (!ch) return; strip = ch === 'strip'; }
  toast(ids.length > 1 ? `Preparing ${ids.length} photos…` : 'Preparing your photo…'); const files = [];
  for (const id of ids) { const it = itemById(id); try { const r = await renderPhoto(it, P, 0, strip); files.push({ name: `${it.name.replace(/\.[^.]+$/, '')}-edited.${r.ext}`, blob: r.blob }); } catch (e) { console.warn(e); } }
  if (!files.length) return toast('Saving failed');
  if (files.length === 1) await saveFile(files[0].blob, files[0].name);
  else if (canShareFiles() && /Android|iPhone|iPad/i.test(navigator.userAgent)) await shareFiles(files, P.title);
  else await saveFile(await makeZip(files), `${slug(P.title)}.zip`);
  showNext('photos');
}
A.photoSave = d => photosSave([d.id]);
A.photosSaveAll = () => photosSave(photoItems(S.project).filter(i => i.status === 'done').map(i => i.id));
A.photoDel = async d => {
  const P = S.project, it = itemById(d.id); if (!it) return;
  P.items = P.items.filter(i => i.id !== d.id); if (P.collage) P.collage.ids = P.collage.ids.filter(x => x !== d.id);
  for (const k of ['', ':ai', ':prestyle', ':mask']) await DB.del('blobs', P.id + ':' + d.id + k).catch(() => { });
  for (const k of ['', ':e']) await DB.del('thumbs', P.id + ':' + d.id + k).catch(() => { });
  saveProject(true); refresh();
};

/* ---------- collage ---------- */
const COL_ASPECT = { '4:5': 4 / 5, '1:1': 1, '9:16': 9 / 16, '3:4': 3 / 4, '16:9': 16 / 9 };
const COL_BG = { night: '#0b0d14', white: '#ffffff', cream: '#f4efe6', blush: '#ffd9d2', sky: '#dfe9f3', black: '#000000', sunset: 'g:#ff4f7b,#7a2bd6', ocean: 'g:#1e5fd6,#2fe0c2', mango: 'g:#ffb03a,#e2702a', blur: 'blur' };
function collageState(P) {
  if (!P.collage) P.collage = { ids: [], layout: 0, aspect: '4:5', gap: 0.012, radius: 0.02, margin: 0.025, bg: 'night', title: '', font: 'bold', tcolor: '#ffffff', tpos: 'bottom', cells: {}, look: 'none', fx: 'none' };
  return P.collage;
}
/* layouts for n photos, as [x, y, w, h] in a unit square (stretched to the chosen shape) */
function collageLayouts(n) {
  const out = [], rows = (counts, hs) => { const r = []; let y = 0; const H = hs || counts.map(() => 1 / counts.length); counts.forEach((c, k) => { for (let i = 0; i < c; i++) r.push([i / c, y, 1 / c, H[k]]); y += H[k]; }); return r; };
  const cols = (counts, ws) => rows(counts, ws).map(([x, y, w, h]) => [y, x, h, w]);
  const split = n2 => { const a = []; let left = n2; while (left > 0) { const k = left === 4 ? 2 : Math.min(3, left); a.push(k); left -= k; } return a; };
  if (n <= 1) return [{ name: 'Single', r: [[0, 0, 1, 1]] }];
  if (n === 2) return [{ name: 'Side by side', r: rows([2]) }, { name: 'Stacked', r: rows([1, 1]) }, { name: 'Big and small', r: [[0, 0, 0.62, 1], [0.62, 0, 0.38, 1]] }, { name: 'Tall top', r: rows([1, 1], [0.62, 0.38]) }];
  const g = Math.ceil(Math.sqrt(n)), gridCounts = []; { let left = n; while (left > 0) { gridCounts.push(Math.min(g, left)); left -= g; } }
  out.push({ name: 'Grid', r: rows(gridCounts) });
  const rest = split(n - 1);
  out.push({ name: 'Hero on top', r: rows([1, ...rest], [0.58, ...rest.map(() => 0.42 / rest.length)]) });
  out.push({ name: 'Hero on the left', r: cols([1, ...rest], [0.6, ...rest.map(() => 0.4 / rest.length)]) });
  out.push({ name: 'Columns', r: cols(split(n)) });
  if (n <= 4) out.push({ name: 'Strips', r: rows(Array(n).fill(1)) });
  if (n >= 4) { // magazine: two big, the rest small
    const small = split(n - 2); out.push({ name: 'Magazine', r: [...rows([2], [0.55]), ...rows(small, small.map(() => 0.45 / small.length)).map(([x, y, w, h]) => [x, y + 0.55, w, h])] });
  }
  if (n >= 3) { // mosaic: alternating wide and narrow
    const counts = split(n), H = 1 / counts.length, r = []; counts.forEach((c, k) => { const ws = c === 1 ? [1] : c === 2 ? (k % 2 ? [0.38, 0.62] : [0.62, 0.38]) : (k % 2 ? [0.25, 0.4, 0.35] : [0.4, 0.25, 0.35]); let x = 0; ws.forEach(w => { r.push([x, k * H, w, H]); x += w; }); });
    out.push({ name: 'Mosaic', r });
  }
  return out;
}
/* a heavily blurred, darkened copy of part of a photo, made by shrinking it to a few pixels and stretching it back:
   works in every browser (iPhone Safari ignores the canvas blur filter, which left a sharp copy behind the photo) */
function softDraw(x, im, r, dx, dy, dw, dh, dark) {
  const a = canvasOf(Math.max(1, Math.round(r.w / 8)), Math.max(1, Math.round(r.h / 8))), ax = a.getContext('2d'); ax.imageSmoothingQuality = 'high'; ax.drawImage(im, r.x, r.y, r.w, r.h, 0, 0, a.width, a.height);
  const k = 14 / Math.max(a.width, a.height), b = canvasOf(Math.max(1, Math.round(a.width * k)), Math.max(1, Math.round(a.height * k))), bx = b.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(a, 0, 0, b.width, b.height);
  x.save(); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(b, 0.5, 0.5, b.width - 1, b.height - 1, dx, dy, dw, dh);
  if (dark) { x.fillStyle = `rgba(0,0,0,${dark})`; x.fillRect(dx, dy, dw, dh); } x.restore();
}
/* what fills a cell around a zoomed-out photo: 'blur' = softDraw, 'plain' = one colour taken from the photo (darkened) */
const COL_ZOOM_FILL = 'blur'; // default; each collage can switch it (c.zfill, the Blur / Colour switch)
const AVG = new WeakMap();
function avgColor(im, k = 1) {
  let c = AVG.get(im); if (!c) { const a = canvasOf(1, 1), ax = a.getContext('2d', { willReadFrequently: true }); ax.imageSmoothingQuality = 'high'; const t = canvasOf(16, 16); t.getContext('2d').drawImage(im, 0, 0, 16, 16); ax.drawImage(t, 0, 0, 1, 1); c = [...ax.getImageData(0, 0, 1, 1).data].slice(0, 3); AVG.set(im, c); }
  return `rgb(${c.map(v => Math.round(v * k)).join(',')})`;
}
const COL_ZMIN = 0.5; // zoom below 1×: the whole photo, smaller, on a blurred copy of itself
const COL_IMG = new Map(); // id -> edited canvas for the preview
async function collageImage(P, it, side, strip) {
  const key = it.id + ':' + side + (strip ? ':s' : '');
  if (side <= 1600 && COL_IMG.has(key)) return COL_IMG.get(key);
  const bmp = await decodeImage(await getSource(it)); const c = scaled(bmp, side); if (bmp.close) bmp.close();
  await prepEdit(it); editPipeline(c, it, P, { opaque: true, strip });
  if (side <= 1600) COL_IMG.set(key, c); return c;
}
/* the collage's filter, on a copy of each photo */
function collageLooked(c, im, look) {
  if (!im || !look || look === 'none' || !STYLES_P[look]) return im;
  const k = im._looks || (im._looks = {}); if (k[look]) return k[look];
  const o = canvasOf(im.width, im.height); o.getContext('2d').drawImage(im, 0, 0); colorPass(o, defEdit().adj, STYLES_P[look], 1); return (k[look] = o);
}
function rrect(x, X, Y, W, H, r) { r = Math.min(r, W / 2, H / 2); x.beginPath(); if (x.roundRect) x.roundRect(X, Y, W, H, r); else x.rect(X, Y, W, H); }
function collageCells(c, W, H) {
  const L = collageLayouts(c.ids.length), lay = L[c.layout % L.length], m = c.margin * Math.min(W, H), g = c.gap * Math.min(W, H);
  const tb = c.title ? Math.round(Math.min(W, H) * 0.11) : 0, top = c.title && c.tpos === 'top' ? tb : 0, IW = W - 2 * m, IH = H - 2 * m - tb;
  return lay.r.map(([x, y, w, h], i) => ({ id: c.ids[i], x: m + x * IW + g / 2, y: m + top + y * IH + g / 2, w: w * IW - g, h: h * IH - g }));
}
function drawCollage(cv, P, imgs, sel, opts = {}) {
  const c = collageState(P), W = cv.width, H = cv.height, x = cv.getContext('2d'), bg = COL_BG[c.bg] || c.bg;
  x.save(); x.clearRect(0, 0, W, H);
  if (bg === 'blur' && imgs[c.ids[0]]) { const im = imgs[c.ids[0]], r = cropRect(im.width, im.height, W / H, { fx: 0.5, fy: 0.5 }); softDraw(x, im, r, 0, 0, W, H, 0.3); }
  else if (String(bg).startsWith('g:')) { const [a, b] = bg.slice(2).split(','), gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, a); gr.addColorStop(1, b); x.fillStyle = gr; x.fillRect(0, 0, W, H); }
  else { x.fillStyle = bg === 'blur' ? '#0b0d14' : bg; x.fillRect(0, 0, W, H); }
  const cells = collageCells(c, W, H), rad = c.radius * Math.min(W, H), look = opts.strip && !FREE_STYLES.includes(c.look) ? 'none' : c.look;
  cells.forEach((cl, i) => {
    const im = collageLooked(c, imgs[cl.id], look); x.save(); rrect(x, cl.x, cl.y, cl.w, cl.h, rad); x.clip();
    if (im) { const st = c.cells[cl.id] || {}, z = st.z || 1, r = cropRect(im.width, im.height, cl.w / cl.h, { fx: st.fx ?? itemById(cl.id)?.m?.fx ?? 0.5, fy: st.fy ?? itemById(cl.id)?.m?.fy ?? 0.5 }), cw = r.w / z, ch = r.h / z, fx = st.fx ?? 0.5, fy = st.fy ?? 0.5;
      x.imageSmoothingQuality = 'high';
      if (cw <= im.width + 0.5 && ch <= im.height + 0.5) { const sx = clamp(r.x + (r.w - cw) * fx, 0, im.width - cw), sy = clamp(r.y + (r.h - ch) * fy, 0, im.height - ch); x.drawImage(im, sx, sy, cw, ch, cl.x, cl.y, cl.w, cl.h); }
      else {
        // zoomed out past the edge of the photo: the whole photo gets smaller, on a soft blurred copy of itself
        if ((c.zfill || COL_ZOOM_FILL) === 'blur') softDraw(x, im, r, cl.x, cl.y, cl.w, cl.h, 0.4); else { x.fillStyle = avgColor(im, 0.55); x.fillRect(cl.x, cl.y, cl.w, cl.h); }
        const k = cl.w / cw, sx = cw <= im.width ? clamp(r.x + (r.w - cw) * fx, 0, im.width - cw) : (im.width - cw) / 2, sy = ch <= im.height ? clamp(r.y + (r.h - ch) * fy, 0, im.height - ch) : (im.height - ch) / 2;
        x.drawImage(im, 0, 0, im.width, im.height, cl.x - sx * k, cl.y - sy * k, im.width * k, im.height * k);
      } }
    else { x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(cl.x, cl.y, cl.w, cl.h); }
    x.restore();
  });
  if (c.fx && c.fx !== 'none') drawFx(x, W, H, c.fx, { still: true, amt: 0.85, seed: fxSeed(P.id), date: itemById(c.ids[0])?.time });
  if (sel >= 0 && cells[sel]) { const cl = cells[sel]; x.save(); x.lineWidth = Math.max(3, W / 250); x.strokeStyle = '#ff6a4d'; rrect(x, cl.x + 1, cl.y + 1, cl.w - 2, cl.h - 2, rad); x.stroke(); x.restore(); }
  if (c.title) {
    const tb = Math.round(Math.min(W, H) * 0.11), m = c.margin * Math.min(W, H), cy = c.tpos === 'top' ? m + tb / 2 : H - m - tb / 2;
    let s = tb * 0.62; x.font = FONTS[c.font || 'bold'].replace('{s}', s.toFixed(1)); const tw = x.measureText(c.title).width, maxW = W - 2 * m - tb * 0.4; if (tw > maxW) { s *= maxW / tw; x.font = FONTS[c.font || 'bold'].replace('{s}', s.toFixed(1)); }
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = c.tcolor; x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = s * 0.15; x.fillText(c.title, W / 2, cy);
  }
  x.restore(); return cells;
}
function collageSize(c, long) { const a = COL_ASPECT[c.aspect] || 1; return a >= 1 ? [long, Math.round(long / a)] : [Math.round(long * a), long]; }
function viewCollage() {
  const P = S.project; if (!P) return go('home'); const c = collageState(P), ready = photoItems(P).filter(i => i.status === 'done');
  c.ids = c.ids.filter(id => ready.some(i => i.id === id)); if (!c.ids.length) c.ids = ready.slice(0, 4).map(i => i.id);
  const L = collageLayouts(c.ids.length), sel = S.colSel ?? -1, selId = c.ids[sel], st = selId ? (c.cells[selId] || {}) : null;
  const pill = (act, k, v, l, on) => `<button data-act="${act}" data-${k}="${esc(String(v))}" aria-pressed="${on}">${l}</button>`;
  main.innerHTML = `<section class="band edit"><div class="wrap">
   <div class="row" style="justify-content:space-between;margin-bottom:10px"><div class="row"><button class="btn sm" data-act="collageBack">← ${P.kind === 'photos' ? 'Photos' : 'Back'}</button>${dscBtn('collage')}</div><strong class="etitle">Collage</strong><button class="btn sm primary" data-act="collageSave">${ico('down', 16)} Save</button></div>
   <div id="doneNext" hidden></div>
   <div class="estage"><div class="stage colstage" id="stage"><canvas id="colc"></canvas><div class="busy" id="busy" hidden>Working…</div>
     <div class="colzoom" id="colZoomBar" ${sel >= 0 && selId ? '' : 'hidden'}><button data-act="colZ" data-d="-1" aria-label="Zoom out">−</button><span id="colZv">${(st?.z || 1).toFixed(1)}×</span><button data-act="colZ" data-d="1" aria-label="Zoom in">+</button></div></div>
    <div class="eside">
     <p class="small muted">${ready.length > c.ids.length || c.ids.length > 1 ? 'Tap photos below to add or remove them (up to 9). Tap a photo in the collage to move, zoom, swap or edit it. Pinch a photo to zoom it.' : 'Add more photos to build a collage.'}</p>
     <div class="colpick">${ready.map(i => `<button data-act="colToggle" data-id="${i.id}" aria-pressed="${c.ids.includes(i.id)}">${img(i.id, i.name)}${c.ids.includes(i.id) ? `<b>${c.ids.indexOf(i.id) + 1}</b>` : ''}</button>`).join('')}<button class="colAdd" data-act="photosAdd" aria-label="Add photos">${ico('plus', 22)}</button></div>
     ${sel >= 0 && selId ? `<div class="aibox"><b>Photo ${sel + 1}</b><p class="small muted">Drag on it to move the framing. Pinch with two fingers to zoom.</p>${sl2('colZoom', 'Zoom', st.z || 1, COL_ZMIN, 3, 0.05)}<div class="row" style="align-items:center;gap:8px"><span class="small muted">Around zoomed-out photos</span><div class="seg3" style="flex:1">${pill('colFill', 'v', 'blur', 'Blur', (c.zfill || COL_ZOOM_FILL) === 'blur')}${pill('colFill', 'v', 'plain', 'Colour', (c.zfill || COL_ZOOM_FILL) === 'plain')}</div></div>
       <div class="row" style="flex-wrap:wrap"><button class="btn sm" data-act="colSwap" aria-pressed="${!!S.colSwap}">${S.colSwap ? 'Tap another photo to swap' : 'Swap with…'}</button><button class="btn sm" data-act="colEdit">Edit this photo</button><button class="btn sm ghost" data-act="colDeselect">Done</button></div></div>` : ''}
     <h3 class="ch">Layout</h3><div class="colLayouts">${L.map((l, k) => `<button data-act="colLayout" data-k="${k}" aria-pressed="${c.layout % L.length === k}" title="${l.name}"><svg viewBox="0 0 40 40">${l.r.map(([x, y, w, h]) => `<rect x="${x * 36 + 2.6}" y="${y * 36 + 2.6}" width="${Math.max(1, w * 36 - 1.2)}" height="${Math.max(1, h * 36 - 1.2)}" rx="2"/>`).join('')}</svg><span>${l.name}</span></button>`).join('')}</div>
     <h3 class="ch">Shape</h3><div class="seg3 seg5">${Object.keys(COL_ASPECT).map(k => pill('colAspect', 'v', k, k, c.aspect === k)).join('')}</div>
     ${sl2('colGap', 'Spacing', c.gap, 0, 0.05, 0.002)}${sl2('colMargin', 'Border', c.margin, 0, 0.08, 0.002)}${sl2('colRadius', 'Rounded corners', c.radius, 0, 0.08, 0.002)}
     <h3 class="ch">Background</h3><div class="row colbg">${Object.entries(COL_BG).map(([k, v]) => `<button class="sw8" data-act="colBg" data-v="${k}" aria-pressed="${c.bg === k}" aria-label="${k}" style="background:${v === 'blur' ? 'linear-gradient(135deg,#556,#99a)' : v.startsWith('g:') ? `linear-gradient(135deg,${v.slice(2)})` : v}">${v === 'blur' ? '<i>blur</i>' : ''}</button>`).join('')}</div>
     <h3 class="ch">Filter</h3><div class="chips colchips">${Object.entries(STYLES_P).map(([k, v]) => pill('colLook', 'v', k, v.name + (!FREE_STYLES.includes(k) && !isPremium() ? ' ★' : ''), (c.look || 'none') === k)).join('')}</div>
     <h3 class="ch">Effect</h3><div class="chips colchips">${Object.entries(PFX).map(([k, v]) => pill('colFx', 'v', k, v, (c.fx || 'none') === k)).join('')}</div>
     <h3 class="ch">Title</h3><div class="row"><input type="text" id="colTitle" placeholder="e.g. Goa 2026" value="${esc(c.title)}" style="flex:1"><button class="btn" data-act="colTitleSet">Set</button></div>
     <div class="seg3" style="margin:8px 0">${Object.keys(FONTS).map(f => pill('colFont', 'f', f, { bold: 'Bold', serif: 'Classic', script: 'Script' }[f], c.font === f)).join('')}</div>
     <div class="row" style="flex-wrap:wrap;gap:8px">${['#ffffff', '#111111', '#ff6a4d', '#ffd23f', '#3ec1d3', '#7bd389'].map(col => `<button class="sw8" data-act="colTColor" data-c="${col}" aria-pressed="${c.tcolor === col}" style="background:${col}" aria-label="Text colour ${col}"></button>`).join('')}</div>
     <div class="seg3" style="margin-top:8px">${pill('colTPos', 'v', 'top', 'Title on top', c.tpos === 'top')}${pill('colTPos', 'v', 'bottom', 'Title at the bottom', c.tpos !== 'top')}</div>
     <div class="row" style="margin-top:16px"><button class="btn primary" data-act="collageSave">${ico('down', 18)} Save collage</button></div>${postRow('collage')}${markToggle()}
     <p class="small muted">Saved as a high-quality JPEG (${collageSize(c, 2400).join(' × ')} px).</p><p class="small muted" data-noi18n style="opacity:.5" id="colDbg">Build ${APP_BUILD}</p>
    </div></div></div></section>`;
  saveProject(); collageStage(); colDbgLine();
}
const sl2 = (act, label, v, min, max, step) => `<label class="sld"><span>${label}<b>${Math.round((v - min) / (max - min) * 100)}</b></span><input type="range" data-inp="${act}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
let colDraw = 0;
async function collageStage() {
  const P = S.project, c = collageState(P), cv = $('#colc'); if (!cv) return;
  const [W, H] = collageSize(c, 1400); cv.width = W; cv.height = H; const imgs = {}, my = ++colDraw;
  S.colImgs = imgs; let cells = drawCollage(cv, P, imgs, S.colSel), drag = null, pinch = null, picked = -1;
  /* one finger drags the framing of the selected photo; two fingers (or a trackpad pinch) zoom it.
     A tap on another photo selects it when the finger lifts, so a pinch can start on any photo. */
  const pts = new Map(), pos = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H]; };
  const cellAt = (X, Y) => cells.findIndex(cl => X >= cl.x && X <= cl.x + cl.w && Y >= cl.y && Y <= cl.y + cl.h);
  const stOf = k => { const id = c.ids[k]; return c.cells[id] || (c.cells[id] = {}); };
  const showZoom = colShowZoom;
  const startPinch = () => {
    const [a, b] = [...pts.values()], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; let k = cellAt(mx, my); if (k < 0) k = drag ? drag.k : picked >= 0 ? picked : S.colSel; if (k < 0 || !cells[k]) return;
    if (k !== S.colSel) { S.colSel = k; S.colSwap = false; picked = k; drawCollage(cv, P, imgs, S.colSel); }
    const st = stOf(k); drag = null; pinch = { k, st, cl: cells[k], d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: st.z || 1, mx, my, fx: st.fx ?? 0.5, fy: st.fy ?? 0.5 };
  };
  const down = (id, X, Y) => {
    pts.set(id, [X, Y]);
    if (pts.size === 2) return startPinch(); if (pts.size > 2) return;
    const k = cellAt(X, Y); if (k < 0) return;
    if (S.colSwap && S.colSel >= 0 && k !== S.colSel) { const a = c.ids[S.colSel]; c.ids[S.colSel] = c.ids[k]; c.ids[k] = a; S.colSwap = false; S.colSel = k; pts.clear(); return viewCollage(); }
    if (k !== S.colSel) { picked = k; return; } // selected on lift, unless a second finger turns it into a pinch
    const st = stOf(k); drag = { k, X, Y, fx: st.fx ?? 0.5, fy: st.fy ?? 0.5, cl: cells[k], st };
  };
  const move = (id, X, Y) => {
    if (!pts.has(id)) return; pts.set(id, [X, Y]);
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, p = pinch;
      p.st.z = +clamp(p.z * d / p.d, COL_ZMIN, 3).toFixed(3); p.st.fx = clamp(p.fx - (mx - p.mx) / p.cl.w, 0, 1); p.st.fy = clamp(p.fy - (my - p.my) / p.cl.h, 0, 1);
      showZoom(p.st.z); drawCollage(cv, P, imgs, S.colSel); return;
    }
    if (!drag) return; drag.st.fx = clamp(drag.fx - (X - drag.X) / drag.cl.w, 0, 1); drag.st.fy = clamp(drag.fy - (Y - drag.Y) / drag.cl.h, 0, 1); drawCollage(cv, P, imgs, S.colSel);
  };
  const up = (id, tap) => {
    if (!pts.has(id)) return; pts.delete(id);
    if (pinch) { if (pts.size < 2) { const was = pinch; pinch = null; saveProject(); if (pts.size === 1) { const [X, Y] = [...pts.values()][0]; drag = { k: was.k, X, Y, fx: was.st.fx ?? 0.5, fy: was.st.fy ?? 0.5, cl: was.cl, st: was.st }; } } }
    else if (drag) { saveProject(); drag = null; }
    if (!pts.size) { drag = null; const k = picked; picked = -1; if (k >= 0 && tap) { S.colSel = k; S.colSwap = false; viewCollage(); } }
  };
  /* Fingers: touch events, which every phone browser (iPhone Safari included) reports reliably for two fingers at once.
     preventDefault on a non-passive listener keeps Safari from zooming or scrolling the page instead. Mouse and pen: pointer events. */
  const tp = t => { const b = cv.getBoundingClientRect(); return [(t.clientX - b.left) / b.width * W, (t.clientY - b.top) / b.height * H]; };
  const touchOn = { passive: false };
  // the build line under the collage also says how many fingers the phone reported at once (helps if pinch misbehaves on a phone)
  const seen = (n, how) => { const f = S.colFingers || (S.colFingers = { n: 0, g: false, p: false }); f.n = Math.max(f.n, n); f.g = f.g || how === 'g'; f.p = f.p || !!pinch; colDbgLine(); };
  cv.addEventListener('touchstart', e => { e.preventDefault(); for (let i = 0; i < e.changedTouches.length; i++) { const t = e.changedTouches[i]; down('t' + t.identifier, ...tp(t)); } seen(e.touches.length); }, touchOn);
  cv.addEventListener('touchmove', e => { e.preventDefault(); for (let i = 0; i < e.changedTouches.length; i++) { const t = e.changedTouches[i]; move('t' + t.identifier, ...tp(t)); } }, touchOn);
  cv.addEventListener('touchend', e => { e.preventDefault(); for (let i = 0; i < e.changedTouches.length; i++) up('t' + e.changedTouches[i].identifier, true); }, touchOn);
  cv.addEventListener('touchcancel', e => { for (let i = 0; i < e.changedTouches.length; i++) up('t' + e.changedTouches[i].identifier, false); }, touchOn);
  cv.onpointerdown = e => { if (e.pointerType === 'touch') return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) { } down('p' + e.pointerId, ...pos(e)); };
  cv.onpointermove = e => { if (e.pointerType !== 'touch') move('p' + e.pointerId, ...pos(e)); };
  cv.onpointerup = e => { if (e.pointerType !== 'touch') up('p' + e.pointerId, true); };
  cv.onpointercancel = e => { if (e.pointerType !== 'touch') up('p' + e.pointerId, false); };
  // trackpad pinch (the browser reports it as ctrl + wheel)
  cv.onwheel = e => {
    if (!e.ctrlKey) return; const [X, Y] = pos(e), k = cellAt(X, Y); if (k < 0) return; e.preventDefault();
    if (k !== S.colSel) { S.colSel = k; return viewCollage(); }
    const st = stOf(k); st.z = +clamp((st.z || 1) * Math.exp(-e.deltaY * 0.01), COL_ZMIN, 3).toFixed(3); showZoom(st.z); colRedraw();
  };
  // iPhone Safari: stop its own page-zoom gesture from taking over the canvas
  // iPhone Safari also sends its own gesture events for a pinch: block its page zoom, and use their scale
  // as a backup in case the touch points didn't arrive as a two-finger pinch.
  let g = null;
  cv.addEventListener('gesturestart', e => { e.preventDefault(); seen(2, 'g'); const k = pinch ? -1 : S.colSel >= 0 ? S.colSel : picked; g = k >= 0 && cells[k] ? { st: stOf(k), z: stOf(k).z || 1 } : null; });
  cv.addEventListener('gesturechange', e => { e.preventDefault(); if (!g || pinch || !e.scale) return; g.st.z = +clamp(g.z * e.scale, COL_ZMIN, 3).toFixed(3); showZoom(g.st.z); drawCollage(cv, P, imgs, S.colSel); });
  cv.addEventListener('gestureend', e => { e.preventDefault(); if (g && !pinch) saveProject(); g = null; });
  for (const id of c.ids) { const it = itemById(id); if (!it) continue; try { imgs[id] = await collageImage(P, it, 1400); } catch (e) { console.warn(e); } if (my !== colDraw) return; drawCollage(cv, P, imgs, S.colSel); }
}
/* keep the Zoom slider and the − 1.4× + buttons on the photo in step with a pinch */
function colShowZoom(z) {
  const el = $('input[data-inp="colZoom"]'); if (el) { el.value = z; const b = el.closest('.sld')?.querySelector('b'); if (b) b.textContent = Math.round((z - COL_ZMIN) / (3 - COL_ZMIN) * 100); }
  const v = $('#colZv'); if (v) v.textContent = (+z).toFixed(1) + '×';
}
A.colZ = d => { const c = collageState(S.project), id = c.ids[S.colSel]; if (!id) return; const st = c.cells[id] || (c.cells[id] = {}); st.z = +clamp((st.z || 1) * (+d.d > 0 ? 1.25 : 0.8), COL_ZMIN, 3).toFixed(3); colShowZoom(st.z); colRedraw(); };
function colDbgLine() { const d = $('#colDbg'), f = S.colFingers; if (d && f) d.textContent = `Build ${APP_BUILD} · ${f.n} finger${f.n === 1 ? '' : 's'}${f.g ? ' · gesture' : ''}${f.p ? ' · pinch' : ''}`; }
const colRedraw = () => { const cv = $('#colc'); if (cv && S.colImgs) drawCollage(cv, S.project, S.colImgs, S.colSel); saveProject(); };
A.colToggle = d => { const c = collageState(S.project), i = c.ids.indexOf(d.id); if (i >= 0) { if (c.ids.length === 1) return toast('A collage needs at least one photo'); c.ids.splice(i, 1); } else { if (c.ids.length >= 9) return toast('Up to 9 photos in one collage'); c.ids.push(d.id); } S.colSel = -1; viewCollage(); };
A.colLayout = d => { collageState(S.project).layout = +d.k; viewCollage(); };
A.colAspect = d => { collageState(S.project).aspect = d.v; viewCollage(); };
A.colBg = d => { collageState(S.project).bg = d.v; viewCollage(); };
A.colLook = d => { collageState(S.project).look = d.v; viewCollage(); };
A.colFill = d => { collageState(S.project).zfill = d.v; viewCollage(); };
A.colFx = d => { collageState(S.project).fx = d.v; viewCollage(); };
A.colFont = d => { collageState(S.project).font = d.f; viewCollage(); };
A.colTColor = d => { collageState(S.project).tcolor = d.c; viewCollage(); };
A.colTPos = d => { collageState(S.project).tpos = d.v; viewCollage(); };
A.colTitleSet = () => { collageState(S.project).title = ($('#colTitle')?.value || '').trim().slice(0, 60); viewCollage(); };
A.colSwap = () => { S.colSwap = !S.colSwap; viewCollage(); };
A.colDeselect = () => { S.colSel = -1; S.colSwap = false; viewCollage(); };
A.colEdit = () => { const id = collageState(S.project).ids[S.colSel]; if (!id) return; S.editBack = 'collage'; A.edit({ id }); };
A.collageBack = () => { S.colSel = -1; go(S.project.kind === 'photos' ? 'photos' : 'share'); };
for (const k of ['colGap', 'colMargin', 'colRadius', 'colZoom']) A[k] = (d, el) => {
  const c = collageState(S.project), v = +el.value, lab = el.closest('.sld')?.querySelector('b'); if (lab) lab.textContent = Math.round((v - +el.min) / (+el.max - +el.min) * 100);
  if (k === 'colZoom') { const id = c.ids[S.colSel]; if (!id) return; (c.cells[id] || (c.cells[id] = {})).z = v; const zv = $('#colZv'); if (zv) zv.textContent = v.toFixed(1) + '×'; } else c[{ colGap: 'gap', colMargin: 'margin', colRadius: 'radius' }[k]] = v;
  colRedraw();
};
async function collageRender() {
  const P = S.project, c = collageState(P), pw = needsPaywall(c.ids); let strip = false;
  if (!isPremium() && c.look && !FREE_STYLES.includes(c.look)) pw.push({ id: 'collage', edit: { ...defEdit(), style: c.look } });
  if (pw.length) { const ch = await paywall(pw); if (!ch) return null; strip = ch === 'strip'; }
  const [W, H] = collageSize(c, 2400), cv = canvasOf(W, H), imgs = {}, cells = collageCells(c, W, H);
  for (const cl of cells) { const it = itemById(cl.id); if (it) imgs[cl.id] = await collageImage(P, it, Math.min(2400, Math.ceil(Math.max(cl.w, cl.h) * 1.6)), strip); }
  drawCollage(cv, P, imgs, -1, { strip }); if (markOn()) drawMark(cv.getContext('2d'), W, H); return toBlob(cv, 'image/jpeg', 0.93);
}
A.collageSave = async () => { const bz = $('#busy'); if (bz) { bz.hidden = false; bz.textContent = 'Making your collage…'; } try { const b = await collageRender(); if (b) { await saveFile(b, `${slug(S.project.title)}-collage.jpg`); growAfterExport(); showNext('collage'); } } catch (e) { console.error(e); toast('Saving failed: ' + e.message); } if (bz) { bz.hidden = true; bz.textContent = 'Working…'; } };
A.collageShare = async () => { const b = await collageRender(); if (b) shareFiles([{ blob: b, name: `${slug(S.project.title)}-collage.jpg` }], S.project.title); };
/* trips can make a collage from their album too */
A.tripCollage = () => { const P = S.project, c = collageState(P); if (!c.ids.length) c.ids = (P._picks || []).slice(0, 6).map(i => i.id); go('collage'); };
Object.assign(window.TripEdit, { DB, projectCopies, renderPhoto, collageRender, collageLayouts, STYLES_P, PFX, drawFx, colorPass, defEdit }); // handy for testing
