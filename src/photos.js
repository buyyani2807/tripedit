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
/* layouts for n photos, as [x, y, w, h] in a unit square (stretched to the chosen shape).
   A layout can also give each photo a shape in s[i]: { p: [[x, y], ...] } a slanted/diagonal piece of the square,
   { k: 'circle' | 'arch' | 'hex' | 'diamond' } a shape cut from its box, and over: true for a photo laid on top of the others.
   The first layouts keep their old order so saved collages keep their look; new ones are added after them. */
function collageLayouts(n) {
  const out = [], rows = (counts, hs) => { const r = []; let y = 0; const H = hs || counts.map(() => 1 / counts.length); counts.forEach((c, k) => { for (let i = 0; i < c; i++) r.push([i / c, y, 1 / c, H[k]]); y += H[k]; }); return r; };
  const cols = (counts, ws) => rows(counts, ws).map(([x, y, w, h]) => [y, x, h, w]);
  const split = n2 => { const a = []; let left = n2; while (left > 0) { const k = left === 4 ? 2 : Math.min(3, left); a.push(k); left -= k; } return a; };
  const gridOf = m => { const g = Math.ceil(Math.sqrt(m)), a = []; let left = m; while (left > 0) { a.push(Math.min(g, left)); left -= g; } return a; };
  const box = (r, x0, y0, w0, h0) => r.map(([x, y, w, h]) => [x0 + x * w0, y0 + y * h0, w * w0, h * h0]);
  const shaped = (name, r, s) => ({ name, r, s });
  if (n <= 1) {
    const one = [[0, 0, 1, 1]];
    return [{ name: 'Single', r: one }, shaped('Circle', one, [{ k: 'circle' }]), shaped('Arch', one, [{ k: 'arch' }]), shaped('Hexagon', one, [{ k: 'hex' }]), shaped('Diamond', one, [{ k: 'diamond' }]),
      shaped('Slanted', [[0.08, 0, 0.84, 1]], [{ p: [[0.2, 0], [1, 0], [0.8, 1], [0, 1]] }]), { name: 'Postcard', r: [[0.08, 0.08, 0.84, 0.84]] }, { name: 'Wide band', r: [[0, 0.18, 1, 0.64]] }];
  }
  if (n === 2) out.push({ name: 'Side by side', r: rows([2]) }, { name: 'Stacked', r: rows([1, 1]) }, { name: 'Big and small', r: [[0, 0, 0.62, 1], [0.62, 0, 0.38, 1]] }, { name: 'Tall top', r: rows([1, 1], [0.62, 0.38]) });
  else {
    out.push({ name: 'Grid', r: rows(gridOf(n)) });
    const rest = split(n - 1);
    out.push({ name: 'Hero on top', r: rows([1, ...rest], [0.58, ...rest.map(() => 0.42 / rest.length)]) });
    out.push({ name: 'Hero on the left', r: cols([1, ...rest], [0.6, ...rest.map(() => 0.4 / rest.length)]) });
    out.push({ name: 'Columns', r: cols(split(n)) });
    if (n <= 4) out.push({ name: 'Strips', r: rows(Array(n).fill(1)) });
    if (n >= 4) { // magazine: two big, the rest small
      const small = split(n - 2); out.push({ name: 'Magazine', r: [...rows([2], [0.55]), ...rows(small, small.map(() => 0.45 / small.length)).map(([x, y, w, h]) => [x, y + 0.55, w, h])] });
    }
    // mosaic: alternating wide and narrow
    const counts = split(n), H = 1 / counts.length, r = []; counts.forEach((c, k) => { const ws = c === 1 ? [1] : c === 2 ? (k % 2 ? [0.38, 0.62] : [0.62, 0.38]) : (k % 2 ? [0.25, 0.4, 0.35] : [0.4, 0.25, 0.35]); let x = 0; ws.forEach(w => { r.push([x, k * H, w, H]); x += w; }); });
    out.push({ name: 'Mosaic', r });
  }
  /* ---- more layouts (Dec 19) ---- */
  const m = n - 1, rest = split(m), half = Math.ceil(m / 2);
  if (n === 2) out.push({ name: 'Small and big', r: [[0, 0, 0.38, 1], [0.38, 0, 0.62, 1]] }, { name: 'Tall bottom', r: rows([1, 1], [0.38, 0.62]) },
    { name: 'Thirds', r: [[0, 0, 0.67, 1], [0.67, 0, 0.33, 1]] });
  else {
    // photo 1 is the big one in each of these
    const heroFirst = (r, k) => [r[k], ...r.filter((_, i) => i !== k)];
    out.push({ name: 'Hero at the bottom', r: heroFirst(rows([...rest, 1], [...rest.map(() => 0.42 / rest.length), 0.58]), m) });
    out.push({ name: 'Hero on the right', r: heroFirst(cols([...rest, 1], [...rest.map(() => 0.4 / rest.length), 0.6]), m) });
    out.push({ name: 'Hero in the middle', r: [[0, 0.24, 1, 0.52], ...box(rows([half]), 0, 0, 1, 0.24), ...box(rows([m - half]), 0, 0.76, 1, 0.24)] });
    out.push({ name: 'Centre stage', r: [[0.26, 0, 0.48, 1], ...box(cols([half]), 0, 0, 0.26, 1), ...box(cols([m - half]), 0.74, 0, 0.26, 1)] });
    out.push({ name: 'Rows', r: rows(split(n)) });
    { const a = Math.floor(m / 2); out.push({ name: 'Corner hero', r: [[0, 0, 0.66, 0.66], ...box(cols([a]), 0.66, 0, 0.34, 0.66), ...box(rows([m - a]), 0, 0.66, 1, 0.34)] }); }
    if (n >= 4) out.push({ name: 'Top and bottom', r: [[0, 0, 1, 0.38], ...box(rows([n - 2]), 0, 0.38, 1, 0.24), [0, 0.62, 1, 0.38]] });
    if (n >= 4) out.push({ name: 'Two big', r: [[0, 0, 0.6, 0.5], [0, 0.5, 0.6, 0.5], ...box(cols([n - 2]), 0.6, 0, 0.4, 1)] });
    if (n >= 5) out.push({ name: 'Big and grid', r: [[0, 0, 0.5, 1], ...box(cols(gridOf(m)), 0.5, 0, 0.5, 1)] });
    // the same wide-and-narrow mosaic, turned on its side
    const counts = split(n), W1 = 1 / counts.length, r2 = []; counts.forEach((c, k) => { const hs = c === 1 ? [1] : c === 2 ? (k % 2 ? [0.38, 0.62] : [0.62, 0.38]) : (k % 2 ? [0.25, 0.4, 0.35] : [0.4, 0.25, 0.35]); let y = 0; hs.forEach(h => { r2.push([k * W1, y, W1, h]); y += h; }); });
    out.push({ name: 'Tall mosaic', r: r2 });
    if (n === 5) out.push({ name: 'Pinwheel', r: [[0.34, 0.33, 0.32, 0.34], [0, 0, 0.66, 0.33], [0.66, 0, 0.34, 0.66], [0.34, 0.67, 0.66, 0.33], [0, 0.33, 0.34, 0.67]] });
  }
  // spirals: each photo takes 60% of the space that is left, turning each time (golden-ratio style)
  const spiral = (startWide) => { const r = []; let x = 0, y = 0, w = 1, h = 1, wide = startWide; for (let i = 0; i < n; i++) { if (i === n - 1) { r.push([x, y, w, h]); break; } const k = 0.6; if (wide) { r.push([x, y, w * k, h]); x += w * k; w *= 1 - k; } else { r.push([x, y, w, h * k]); y += h * k; h *= 1 - k; } wide = !wide; } return r; };
  if (n >= 3 && n <= 5) { out.push({ name: 'Spiral', r: spiral(true) }, { name: 'Spiral down', r: spiral(false) }); }
  // balanced: halve the photos and the space again and again
  const bal = (k, x, y, w, h, wide) => { if (k === 1) return [[x, y, w, h]]; const a = Math.ceil(k / 2), f = a / k; return wide ? [...bal(a, x, y, w * f, h, !wide), ...bal(k - a, x + w * f, y, w * (1 - f), h, !wide)] : [...bal(a, x, y, w, h * f, !wide), ...bal(k - a, x, y + h * f, w, h * (1 - f), !wide)]; };
  if (n >= 3) out.push({ name: 'Balanced', r: bal(n, 0, 0, 1, 1, true) }, { name: 'Balanced rows', r: bal(n, 0, 0, 1, 1, false) });
  // slanted pieces: each row's dividers lean, like a magazine cover
  const slant = (counts, d) => { const r = [], s = []; const H = 1 / counts.length; counts.forEach((c, k) => { const y0 = k * H, y1 = y0 + H, lean = (d * H) * (k % 2 ? -1 : 1); for (let i = 0; i < c; i++) { const xa = i / c, xb = (i + 1) / c, t0 = i ? xa + lean : 0, b0 = i ? xa - lean : 0, t1 = i < c - 1 ? xb + lean : 1, b1 = i < c - 1 ? xb - lean : 1; const p = [[t0, y0], [t1, y0], [b1, y1], [b0, y1]]; s.push({ p }); r.push([Math.min(t0, b0), y0, Math.max(t1, b1) - Math.min(t0, b0), H]); } }); return { r, s }; };
  const tr = l => ({ r: l.r.map(([x, y, w, h]) => [y, x, h, w]), s: l.s.map(o => ({ p: o.p.map(([x, y]) => [y, x]) })) });
  { const a = slant(n <= 4 ? [n] : split(n), 0.12); out.push(shaped('Slanted', a.r, a.s)); const b = tr(slant(n <= 4 ? [n] : split(n), 0.12)); out.push(shaped('Slanted rows', b.r, b.s)); }
  if (n === 2) { out.push(shaped('Diagonal', [[0, 0, 1, 1], [0, 0, 1, 1]], [{ p: [[0, 0], [1, 0], [0, 1]] }, { p: [[1, 0], [1, 1], [0, 1]] }]), shaped('Diagonal the other way', [[0, 0, 1, 1], [0, 0, 1, 1]], [{ p: [[0, 0], [1, 0], [1, 1]] }, { p: [[0, 0], [1, 1], [0, 1]] }])); }
  if (n === 3) out.push(shaped('Diagonal bands', [[0, 0, 0.7, 0.7], [0, 0, 1, 1], [0.3, 0.3, 0.7, 0.7]], [{ p: [[0, 0], [0.7, 0], [0, 0.7]] }, { p: [[0.7, 0], [1, 0], [1, 0.3], [0.3, 1], [0, 1], [0, 0.7]] }, { p: [[1, 0.3], [1, 1], [0.3, 1]] }]));
  if (n === 4) out.push(shaped('Cross', [[0, 0, 1, 0.5], [0.5, 0, 0.5, 1], [0, 0.5, 1, 0.5], [0, 0, 0.5, 1]], [{ p: [[0, 0], [1, 0], [0.5, 0.5]] }, { p: [[1, 0], [1, 1], [0.5, 0.5]] }, { p: [[1, 1], [0, 1], [0.5, 0.5]] }, { p: [[0, 1], [0, 0], [0.5, 0.5]] }]));
  if (n === 5) out.push(shaped('Diamond', [[0.2, 0.2, 0.6, 0.6], [0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5], [0, 0.5, 0.5, 0.5]],
    [{ p: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]] }, { p: [[0, 0], [0.5, 0], [0, 0.5]] }, { p: [[0.5, 0], [1, 0], [1, 0.5]] }, { p: [[1, 0.5], [1, 1], [0.5, 1]] }, { p: [[0, 0.5], [0.5, 1], [0, 1]] }]));
  // a round photo laid over the others (photo 1 in the circle)
  { const d = n === 2 ? 0.46 : 0.42, under = n === 2 ? rows([2]) : rows(gridOf(m)); out.push(shaped('Circle in the middle', [[0.5 - d / 2, 0.5 - d / 2, d, d], ...under], [{ k: 'circle', over: true }, ...under.map(() => null)])); }
  if (n <= 5) { const k = n - 1, w = Math.min(0.3, 0.88 / k), r = [[0, 0, 1, 1]], s = [null]; for (let i = 0; i < k; i++) { r.push([0.94 - w * (k - i) - 0.02 * (k - 1 - i), 0.94 - w, w, w]); s.push({ k: 'rect', over: true }); } out.push(shaped(n === 2 ? 'Picture in picture' : 'Big with insets', r, s)); }
  if (n === 2) out.push(shaped('Overlap', [[0.36, 0.36, 0.6, 0.6], [0.04, 0.04, 0.6, 0.6]], [null, { k: 'rect', over: true }]));
  if (n === 2) out.push(shaped('Round inset', [[0, 0, 1, 1], [0.56, 0.56, 0.38, 0.38]], [null, { k: 'circle', over: true }]));
  // every photo cut to a shape, on the background
  { const g = rows(gridOf(n)); out.push(shaped('Circles', g, g.map(() => ({ k: 'circle' }))), shaped('Arches', g, g.map(() => ({ k: 'arch' }))), shaped('Hexagons', g, g.map(() => ({ k: 'hex' }))), shaped('Diamonds', g, g.map(() => ({ k: 'diamond' })))); }
  // drop any layout that came out the same as an earlier one
  const seen = new Set(); return out.filter(l => { const key = JSON.stringify([l.r.map(a => a.map(v => Math.round(v * 100))), (l.s || []).map(o => o ? (o.k || 'p') + (o.p ? JSON.stringify(o.p) : '') : '')]); if (seen.has(key)) return false; seen.add(key); return l.r.length === n; });
}
/* turn a layout into cells in pixels: the box of each photo (x, y, w, h, for framing and zoom), plus its outline
   (poly = points, circ = round) and over = laid on top. Slanted pieces are shrunk by half the spacing on every side. */
function insetPoly(pts, d) {
  if (!d) return pts; const n = pts.length, cx = pts.reduce((a, p) => a + p[0], 0) / n, cy = pts.reduce((a, p) => a + p[1], 0) / n;
  const lines = pts.map((a, i) => { const b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; let nx = -dy / L, ny = dx / L; if ((cx - a[0]) * nx + (cy - a[1]) * ny < 0) { nx = -nx; ny = -ny; } return [a[0] + nx * d, a[1] + ny * d, dx, dy]; });
  return lines.map((l2, i) => { const l1 = lines[(i + n - 1) % n], den = l1[2] * l2[3] - l1[3] * l2[2]; if (Math.abs(den) < 1e-9) return [l2[0], l2[1]]; const t = ((l2[0] - l1[0]) * l2[3] - (l2[1] - l1[1]) * l2[2]) / den; return [l1[0] + l1[2] * t, l1[1] + l1[3] * t]; });
}
function bboxOf(pts) { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; }
function layoutCells(lay, X0, Y0, IW, IH, g) {
  return lay.r.map(([x, y, w, h], i) => {
    const s = lay.s?.[i], over = !!s?.over;
    if (s?.p) { const poly = insetPoly(s.p.map(([u, v]) => [X0 + u * IW, Y0 + v * IH]), g / 2); return { ...bboxOf(poly), poly, over }; }
    const cx = X0 + x * IW + g / 2, cy = Y0 + y * IH + g / 2, cw = w * IW - g, ch = h * IH - g;
    if (s?.k === 'circle') { const d = Math.min(cw, ch); return { x: cx + (cw - d) / 2, y: cy + (ch - d) / 2, w: d, h: d, circ: true, over }; }
    if (s?.k === 'hex') { const hw = Math.min(cw, ch * Math.sqrt(3) / 2), hh = hw * 2 / Math.sqrt(3), X = cx + (cw - hw) / 2, Y = cy + (ch - hh) / 2; const poly = [[X + hw / 2, Y], [X + hw, Y + hh / 4], [X + hw, Y + hh * 3 / 4], [X + hw / 2, Y + hh], [X, Y + hh * 3 / 4], [X, Y + hh / 4]]; return { x: X, y: Y, w: hw, h: hh, poly, over }; }
    if (s?.k === 'diamond') { const d = Math.min(cw, ch), X = cx + (cw - d) / 2, Y = cy + (ch - d) / 2; return { x: X, y: Y, w: d, h: d, poly: [[X + d / 2, Y], [X + d, Y + d / 2], [X + d / 2, Y + d], [X, Y + d / 2]], over }; }
    if (s?.k === 'arch') { const aw = Math.min(cw, ch * 0.8), X = cx + (cw - aw) / 2, R = aw / 2, poly = [[X, cy + ch]]; for (let k = 0; k <= 16; k++) { const t = Math.PI - Math.PI * k / 16; poly.push([X + R + R * Math.cos(t), cy + R - R * Math.sin(t)]); } poly.push([X + aw, cy + ch]); return { x: X, y: cy, w: aw, h: ch, poly, over, arch: true }; }
    return { x: cx, y: cy, w: cw, h: ch, over };
  });
}
/* draw a cell's outline as the current path (rounded corners where it has corners) */
function cellPath(x, cl, rad) {
  if (cl.circ) { x.beginPath(); x.arc(cl.x + cl.w / 2, cl.y + cl.h / 2, cl.w / 2, 0, Math.PI * 2); return; }
  if (!cl.poly) return rrect(x, cl.x, cl.y, cl.w, cl.h, rad);
  const p = cl.poly, n = p.length; x.beginPath();
  if (cl.arch || !rad) { x.moveTo(p[0][0], p[0][1]); for (let i = 1; i < n; i++) x.lineTo(p[i][0], p[i][1]); x.closePath(); return; }
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m0 = mid(p[n - 1], p[0]); x.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], pr = p[(i + n - 1) % n], r = Math.min(rad, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, Math.hypot(a[0] - pr[0], a[1] - pr[1]) / 2); x.arcTo(a[0], a[1], b[0], b[1], r); }
  x.closePath();
}
function inCell(cl, X, Y) {
  if (cl.rot) { const cx = cl.x + cl.w / 2, cy = cl.y + cl.h / 2, co = Math.cos(-cl.rot), si = Math.sin(-cl.rot), dx = X - cx, dy = Y - cy; X = cx + dx * co - dy * si; Y = cy + dx * si + dy * co; }
  if (cl.circ) return Math.hypot(X - cl.x - cl.w / 2, Y - cl.y - cl.h / 2) <= cl.w / 2;
  if (cl.poly) { let inside = false; const p = cl.poly; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > Y) !== (p[j][1] > Y) && X < (p[j][0] - p[i][0]) * (Y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside; return inside; }
  return X >= cl.x && X <= cl.x + cl.w && Y >= cl.y && Y <= cl.y + cl.h;
}
/* the photo under a point: ones laid on top first (in freestyle, the one on top of the pile) */
function cellIndexAt(cells, X, Y) { let best = -1, bo = -Infinity; cells.forEach((cl, i) => { const o = cl.ord ?? -i; if (cl.over && o > bo && inCell(cl, X, Y)) { best = i; bo = o; } }); return best >= 0 ? best : cells.findIndex(cl => !cl.over && inCell(cl, X, Y)); }
/* turn the canvas about a cell's centre (freestyle photos can be tilted) */
function cellTurn(x, cl) { if (!cl.rot) return; const cx = cl.x + cl.w / 2, cy = cl.y + cl.h / 2; x.translate(cx, cy); x.rotate(cl.rot); x.translate(-cx, -cy); }
/* a small picture of a layout for its button */
function layoutIcon(l) {
  return layoutCells(l, 2.6, 2.6, 34.8, 34.8, 1.2).map(cl => cl.circ ? `<circle cx="${(cl.x + cl.w / 2).toFixed(1)}" cy="${(cl.y + cl.h / 2).toFixed(1)}" r="${(cl.w / 2).toFixed(1)}"${cl.over ? ' class="ov"' : ''}/>`
    : cl.poly ? `<polygon points="${cl.poly.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}"/>`
    : `<rect x="${cl.x.toFixed(1)}" y="${cl.y.toFixed(1)}" width="${Math.max(1, cl.w).toFixed(1)}" height="${Math.max(1, cl.h).toFixed(1)}" rx="2"${cl.over ? ' class="ov"' : ''}/>`).join('');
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
const COL_AR = new Map(); // id -> width / height of the edited photo (a crop can change it), for freestyle
async function collageImage(P, it, side, strip) {
  const key = it.id + ':' + side + (strip ? ':s' : '');
  if (side <= 1600 && COL_IMG.has(key)) return COL_IMG.get(key);
  const bmp = await decodeImage(await getSource(it)); const c = scaled(bmp, side); if (bmp.close) bmp.close();
  await prepEdit(it); editPipeline(c, it, P, { opaque: true, strip });
  COL_AR.set(it.id, c.width / c.height); if (side <= 1600) COL_IMG.set(key, c); return c;
}
/* the collage's filter, on a copy of each photo */
function collageLooked(c, im, look) {
  if (!im || !look || look === 'none' || (!STYLES_P[look] && !colLut({ look }))) return im;
  const k = im._looks || (im._looks = {}), lut = colLut({ look }); if (k[look]) return k[look]; if (lut) { const o = canvasOf(im.width, im.height); o.getContext('2d').drawImage(im, 0, 0); lookPass(o, lut, 0.9); return (k[look] = o); }
  const o = canvasOf(im.width, im.height); o.getContext('2d').drawImage(im, 0, 0); colorPass(o, defEdit().adj, STYLES_P[look], 1); return (k[look] = o);
}
function rrect(x, X, Y, W, H, r) { r = Math.min(r, W / 2, H / 2); x.beginPath(); if (x.roundRect) x.roundRect(X, Y, W, H, r); else x.rect(X, Y, W, H); }
/* the space the photos go in: inside the border, minus the title band */
function collageInner(c, W, H) {
  const m = c.margin * Math.min(W, H), tb = c.title ? Math.round(Math.min(W, H) * 0.11) : 0, top = c.title && c.tpos === 'top' ? tb : 0;
  return { X: m, Y: m + top, IW: W - 2 * m, IH: H - 2 * m - tb };
}
function collageCells(c, W, H) {
  const { X, Y, IW, IH } = collageInner(c, W, H);
  if (c.free) { // freestyle: every photo wherever it was put, at its own size and tilt, the last one touched on top
    const fp = colFreePos(c), S0 = Math.min(IW, IH);
    return c.ids.map(id => { const p = fp[id], a = colAspectOf(id), L = p.w * S0, w = a >= 1 ? L : L * a, h = a >= 1 ? L / a : L;
      return { x: X + p.x * IW - w / 2, y: Y + p.y * IH - h / 2, w, h, rot: (p.r || 0) * Math.PI / 180, over: true, free: true, ord: p.o || 0, id }; });
  }
  const L = collageLayouts(c.ids.length), lay = L[c.layout % L.length], g = c.gap * Math.min(W, H);
  return layoutCells(lay, X, Y, IW, IH, g).map((cl, i) => ({ ...cl, id: c.ids[i] }));
}
const colAspectOf = id => { const it = itemById(id); return COL_AR.get(id) || (it?.w && it?.h ? it.w / it.h : 4 / 3); };
/* freestyle places: x, y = centre (0-1 of the photo area), w = long side (part of the short edge), r = tilt in degrees, o = stacking order.
   Photos without a place yet are scattered like prints on a table, a little tilted. */
function colFreePos(c) {
  const fp = c.fp || (c.fp = {}), n = c.ids.length, g = Math.ceil(Math.sqrt(n)), rowsN = Math.ceil(n / g);
  let top = Math.max(0, ...Object.values(fp).map(p => p.o || 0));
  c.ids.forEach((id, i) => { if (fp[id]) return;
    const row = Math.floor(i / g), inRow = Math.min(g, n - row * g), col = i % g, j = k => ((Math.sin((i + 1) * k) * 10000) % 1 + 1) % 1;
    fp[id] = { x: +((col + 0.5) / inRow + (j(12.9) - 0.5) * 0.08).toFixed(3), y: +((row + 0.5) / rowsN + (j(78.2) - 0.5) * 0.08).toFixed(3), w: +Math.min(0.8, 1.02 / Math.max(g, rowsN)).toFixed(3), r: Math.round((j(37.7) - 0.5) * 16), o: ++top };
  });
  return fp;
}
function drawCollage(cv, P, imgs, sel, opts = {}) {
  const c = collageState(P), W = cv.width, H = cv.height, x = cv.getContext('2d'), bg = COL_BG[c.bg] || c.bg;
  x.save(); x.clearRect(0, 0, W, H);
  if (bg === 'blur' && imgs[c.ids[0]]) { const im = imgs[c.ids[0]], r = cropRect(im.width, im.height, W / H, { fx: 0.5, fy: 0.5 }); softDraw(x, im, r, 0, 0, W, H, 0.3); }
  else if (String(bg).startsWith('g:')) { const [a, b] = bg.slice(2).split(','), gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, a); gr.addColorStop(1, b); x.fillStyle = gr; x.fillRect(0, 0, W, H); }
  else { x.fillStyle = bg === 'blur' ? '#0b0d14' : bg; x.fillRect(0, 0, W, H); }
  const cells = collageCells(c, W, H), rad = c.radius * Math.min(W, H), look = opts.strip && !FREE_STYLES.includes(c.look) ? 'none' : c.look;
  // photos laid on top of the others go last, with a thin edge in the background colour around them
  const ringFill = () => { if (bg === 'blur') return '#ffffff'; if (String(bg).startsWith('g:')) { const [a, b] = bg.slice(2).split(','), gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, a); gr.addColorStop(1, b); return gr; } return bg; };
  [...cells].sort((a, b) => (a.over - b.over) || ((a.ord || 0) - (b.ord || 0))).forEach(cl => {
    x.save(); cellTurn(x, cl);
    if (cl.free) { const e = Math.max(c.gap * Math.min(W, H), Math.min(W, H) * 0.006); x.save(); x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = e * 4; x.shadowOffsetY = e * 1.2; cellPath(x, { ...cl, x: cl.x - e, y: cl.y - e, w: cl.w + 2 * e, h: cl.h + 2 * e }, rad + e); x.fillStyle = '#ffffff'; x.fill(); x.restore(); }
    else if (cl.over) { const e = Math.max(c.gap * Math.min(W, H), Math.min(W, H) * 0.008); x.save(); cellPath(x, { ...cl, x: cl.x - e, y: cl.y - e, w: cl.w + 2 * e, h: cl.h + 2 * e, poly: null }, rad + e); x.fillStyle = ringFill(); x.fill(); x.restore(); }
    const im = collageLooked(c, imgs[cl.id], look); x.save(); cellPath(x, cl, rad); x.clip();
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
    x.restore(); x.restore();
  });
  if (c.fx && c.fx !== 'none') drawFx(x, W, H, c.fx, { still: true, t: FX_STILL_T, amt: 0.85, seed: fxSeed(P.id), date: itemById(c.ids[0])?.time });
  if (sel >= 0 && cells[sel]) { const cl = cells[sel]; x.save(); cellTurn(x, cl); x.lineWidth = Math.max(3, W / 250); x.strokeStyle = '#ff6a4d'; cellPath(x, cl, rad); x.stroke(); x.restore(); }
  if (c.title) {
    const tb = Math.round(Math.min(W, H) * 0.11), m = c.margin * Math.min(W, H), cy = c.tpos === 'top' ? m + tb / 2 : H - m - tb / 2;
    let s = tb * 0.62; x.font = FONTS[c.font || 'bold'].replace('{s}', s.toFixed(1)); const tw = x.measureText(c.title).width, maxW = W - 2 * m - tb * 0.4; if (tw > maxW) { s *= maxW / tw; x.font = FONTS[c.font || 'bold'].replace('{s}', s.toFixed(1)); }
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = c.tcolor; x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = s * 0.15; x.fillText(c.title, W / 2, cy);
  }
  x.restore();
  if (!opts.strip) { drawPass(cv, c.draw); cells.boxes = []; drawOverlays(cv, c.over, cells.boxes); if (opts.pick >= 0) ovFrame(x, cells.boxes[opts.pick], c.over?.[opts.pick]?.rot, W); } // text, stickers and lines (phover.js)
  return cells;
}
function collageSize(c, long) { const a = COL_ASPECT[c.aspect] || 1; return a >= 1 ? [long, Math.round(long / a)] : [Math.round(long * a), long]; }
/* ----- the Collage screen: the same full-screen look as the photo editor (phshell.js), with text, stickers and drawing (phover.js) ----- */
const COLT = [['photos', 'Photos'], ['layout', 'Layout'], ['stickers', 'Stickers', 1], ['text', 'Text'], ['style', 'Filters'], ['fx', 'Effects'], ['ground', 'Background'], ['shape', 'Shape & edges'], ['draw', 'Draw', 1], ['save', 'Save & share']];
const colPill = (act, k, v, l, on) => `<button data-act="${act}" data-${k}="${esc(String(v))}" aria-pressed="${on}">${l}</button>`;
const colLut = c => typeof c.look === 'string' && c.look.startsWith('lut:') ? S.project.looks?.[c.look.slice(4)] || LOOK_LIB?.[c.look.slice(4)] || null : null;
/* undo: the collage is compared with how it was after the last step, so every tool, drag and pinch counts without having to say so */
function colMark() { const ed = S.ced, P = S.project; if (!ed || !P?.collage) return; const now = JSON.stringify(P.collage); if (ed.last && ed.pid === P.id && ed.last !== now) { ed.undo.push(ed.last); if (ed.undo.length > 40) ed.undo.shift(); } ed.last = now; ed.pid = P.id; phUndoBtn(); }
A.colUndo = () => { const ed = edS(), u = ed.undo.pop(); if (!u) return; S.project.collage = JSON.parse(u); ed.last = u; ed.sel = -1; S.colSel = -1; prepOver(S.project.collage.over, { text: S.project.collage.title, font: S.project.collage.font }).then(() => viewCollage()); };
function colPanel(t) {
  const P = S.project, c = collageState(P), ready = photoItems(P).filter(i => i.status === 'done'), L = collageLayouts(c.ids.length), sel = S.colSel ?? -1, selId = c.ids[sel], st = selId ? (c.cells[selId] || {}) : null, free = !!c.free, fp = free ? colFreePos(c)[selId] : null, pill = colPill;
  if (t === 'photos') return `<div class="colpick">${ready.map(i => `<button data-act="colToggle" data-id="${i.id}" aria-pressed="${c.ids.includes(i.id)}">${img(i.id, i.name)}${c.ids.includes(i.id) ? `<b>${c.ids.indexOf(i.id) + 1}</b>` : ''}</button>`).join('')}<button class="colAdd" data-act="photosAdd" aria-label="Add photos">${ico('plus', 22)}</button></div>
    <p class="small muted">${ready.length > c.ids.length || c.ids.length > 1 ? 'Tap photos to add or remove them (up to 9).' : 'Add more photos to build a collage.'}</p>
    <p class="small muted">${free ? 'On the collage: drag a photo anywhere, pinch it to resize and turn it. The one you touch comes to the top.' : 'On the collage: drag a photo onto another spot to move it there. Tap a photo to zoom, reframe or edit it. Pinch a photo to zoom it.'}</p>`;
  if (t === 'photo' && selId) return free && fp ? `${sl2('colFSize', 'Size', fp.w, 0.15, 1.4, 0.01)}${sl2('colFRot', 'Turn', fp.r || 0, -180, 180, 1)}<div class="row" style="flex-wrap:wrap"><button class="btn sm primary" data-act="colEdit">Edit this photo</button><button class="btn sm" data-act="colFStraight">Straighten</button><button class="btn sm" data-act="colFBack">Send to back</button></div><p class="small muted">Drag it anywhere. Pinch with two fingers to resize and turn it.</p>`
    : `${sl2('colZoom', 'Zoom', st.z || 1, COL_ZMIN, 3, 0.05)}<div class="row"><button class="btn sm primary" data-act="colEdit">Edit this photo</button></div><div class="row" style="align-items:center;gap:8px"><span class="small muted">Around zoomed-out photos</span><div class="seg3" style="flex:1">${pill('colFill', 'v', 'blur', 'Blur', (c.zfill || COL_ZOOM_FILL) === 'blur')}${pill('colFill', 'v', 'plain', 'Colour', (c.zfill || COL_ZOOM_FILL) === 'plain')}</div></div><p class="small muted">Drag on it to move the framing. Pinch with two fingers to zoom. Press and hold, then drag, to move it to another spot.</p>`;
  if (t === 'layout') return `<div class="colLayouts"><button data-act="colFree" aria-pressed="${free}" title="Freestyle"><svg viewBox="0 0 40 40"><rect x="4" y="6" width="17" height="13" rx="1.5" transform="rotate(-8 12 12)"/><rect x="19" y="9" width="16" height="12" rx="1.5" transform="rotate(7 27 15)"/><rect x="9" y="21" width="18" height="13" rx="1.5" class="ov" transform="rotate(-3 18 27)"/></svg><span>Freestyle</span></button>${L.map((l, k) => `<button data-act="colLayout" data-k="${k}" aria-pressed="${!free && c.layout % L.length === k}" title="${l.name}"><svg viewBox="0 0 40 40">${layoutIcon(l)}</svg><span>${l.name}</span></button>`).join('')}</div>
    <p class="small muted">${L.length + 1} layouts for ${plural(c.ids.length, 'photo')}</p>${free ? '<div class="row"><button class="btn sm" data-act="colFShuffle">Scatter again</button></div>' : ''}`;
  if (t === 'shape') return `<div class="seg3 seg5">${Object.keys(COL_ASPECT).map(k => pill('colAspect', 'v', k, k, c.aspect === k)).join('')}</div>${sl2('colGap', 'Spacing', c.gap, 0, 0.05, 0.002)}${sl2('colMargin', 'Border', c.margin, 0, 0.08, 0.002)}${sl2('colRadius', 'Rounded corners', c.radius, 0, 0.08, 0.002)}`;
  if (t === 'ground') return `<div class="row colbg">${Object.entries(COL_BG).map(([k, v]) => `<button class="sw8" data-act="colBg" data-v="${k}" aria-pressed="${c.bg === k}" aria-label="${k}" style="background:${v === 'blur' ? 'linear-gradient(135deg,#556,#99a)' : v.startsWith('g:') ? `linear-gradient(135deg,${v.slice(2)})` : v}">${v === 'blur' ? '<i>blur</i>' : ''}</button>`).join('')}<label class="sw8 swx" ${COL_BG[c.bg] ? '' : `style="background:${esc(c.bg)}" aria-pressed="true"`}><input type="color" value="${esc(COL_BG[c.bg] ? '#ff4f7b' : c.bg)}" data-inp="colBgAny" aria-label="Any colour"></label></div><p class="small muted">Shows in the border and between the photos.</p>`;
  if (t === 'style') {
    if (!LOOK_LIB) lookLib().then(() => { if (S.view === 'collage' && edS().tool === 'style') refreshPanel(); });
    const mine = Object.entries({ ...P.looks, ...LOOK_LIB }); return `<div class="styles">${[...Object.entries(STYLES_P).map(([k, v]) => [k, v.name + (!FREE_STYLES.includes(k) && !isPremium() ? ' ★' : '')]), ...mine.map(([k, l]) => ['lut:' + k, esc(l.n) + (isPremium() ? '' : ' ★')])].map(([k, n]) => `<button data-act="colLook" data-v="${k}" aria-pressed="${(c.look || 'none') === k}"><canvas data-collook="${k}" width="120" height="120"></canvas><span>${n}</span></button>`).join('')}</div><button class="btn sm" data-act="colLutFile">${ico('plus', 16)} Add my own look (.cube)</button>`;
  }
  if (t === 'fx') return `<div class="styles">${Object.entries(PFX).map(([k, v]) => `<button data-act="colFx" data-v="${k}" aria-pressed="${(c.fx || 'none') === k}"><canvas data-colfx="${k}" width="120" height="120"></canvas><span>${v}</span></button>`).join('')}</div>`;
  if (t === 'stickers') return stickerPanel(edIt());
  if (t === 'draw') return drawPanel();
  if (t === 'text') return `${textPanel()}<h3 class="ch">Title strip</h3><div class="row"><input type="text" id="colTitle" placeholder="e.g. Goa 2026" value="${esc(c.title)}" style="flex:1"><button class="btn" data-act="colTitleSet">Set</button></div>
    ${c.title ? `${fontRow('colFont', c.font || 'bold')}<div class="row" style="flex-wrap:wrap;gap:8px">${['#ffffff', '#111111', '#ff6a4d', '#ffd23f', '#3ec1d3', '#7bd389'].map(col => `<button class="sw8" data-act="colTColor" data-c="${col}" aria-pressed="${c.tcolor === col}" style="background:${col}" aria-label="Text colour ${col}"></button>`).join('')}</div>
    <div class="seg3">${pill('colTPos', 'v', 'top', 'Title on top', c.tpos === 'top')}${pill('colTPos', 'v', 'bottom', 'Title at the bottom', c.tpos !== 'top')}</div>` : '<p class="small muted">A line of its own above or below the photos.</p>'}`;
  return `<div class="row"><button class="btn primary" data-act="collageSave">${ico('down', 18)} Save collage</button></div>${postRow('collage')}${markToggle()}<p class="small muted">Saved as a high-quality JPEG (${collageSize(c, 2400).join(' × ')} px).</p><p class="small muted" data-noi18n style="opacity:.5" id="colDbg">Build ${APP_BUILD}</p>`;
}
/* small pictures of the first photo with each filter and effect */
function colThumbs() {
  const im = Object.values(S.colImgs || {})[0], cs = $$('canvas[data-collook],canvas[data-colfx]'); if (!im || !cs.length) return; const c = collageState(S.project), s = canvasOf(120, 120), r = cropRect(im.width, im.height, 1, { fx: 0.5, fy: 0.5 }); s.getContext('2d').drawImage(im, r.x, r.y, r.w, r.h, 0, 0, 120, 120);
  for (const cv of cs) { const x = cv.getContext('2d'); x.drawImage(s, 0, 0); if (cv.dataset.colfx) drawFx(x, 120, 120, cv.dataset.colfx, { still: true, t: FX_STILL_T, amt: 0.85, seed: fxSeed(S.project.id), date: itemById(c.ids[0])?.time }); else x.drawImage(collageLooked({ look: cv.dataset.collook }, s, cv.dataset.collook), 0, 0); }
}
function viewCollage() {
  const P = S.project; if (!P) return go('home'); const c = collageState(P), ready = photoItems(P).filter(i => i.status === 'done');
  c.ids = c.ids.filter(id => ready.some(i => i.id === id)); if (!c.ids.length) c.ids = ready.slice(0, 4).map(i => i.id);
  if (S.ced?.pid && S.ced.pid !== P.id) S.ced = null; const ed = edS(); if (!ed.pid) ed.pid = P.id; if (ed.sel >= (c.over?.length || 0)) ed.sel = -1;
  let sel = S.colSel ?? -1; if (!c.ids[sel]) sel = S.colSel = -1; const selId = c.ids[sel], st = selId ? (c.cells[selId] || {}) : null, free = !!c.free, fp = free ? colFreePos(c)[selId] : null;
  if (sel >= 0 && !phPhone()) ed.tool = 'photo'; if (sel < 0 && ed.tool === 'photo') { ed.tool = 'layout'; ed.shut = phPhone(); }
  const prem = !isPremium() && (c.over?.length || c.draw?.length), name = ed.tool === 'photo' ? `Photo ${sel + 1}` : COLT.find(t => t[0] === ed.tool)?.[1] || '';
  phPaint({
    key: 'collage:' + P.id, title: 'Collage', x: `data-act="collageBack" aria-label="Back${P.kind === 'photos' ? ' to your photos' : ''}"`, save: '<button class="btn primary vedexp" data-act="collageSave">Save</button>', cls: 'colstage',
    tl: dscBtn('collage'), tr: `<button class="vedx" data-act="colUndo" aria-label="Undo" ${ed.undo.length ? '' : 'disabled'}>${VEI.undo}</button>`,
    stage: '<canvas id="colc"></canvas><div class="colzoom" id="colZoomBar" hidden></div><div id="doneNext" hidden></div>',
    tools: COLT.map(([k, l, p]) => [k, l, p && !isPremium() ? '<i>★</i>' : '']), tool: ed.tool, shut: ed.shut, sheetTitle: name, sheet: colPanel(ed.tool),
    foot: sel >= 0 && selId ? `<button class="btn sm" data-act="colEdit">Edit photo</button><button class="btn sm phonly" data-act="tool" data-t="photo">More</button><button class="btn sm" data-act="colDeselect">Done</button>`
      : prem ? '<p class="note warn small">Preview only: text, stickers and drawing are Premium. <button class="btn sm" data-act="plans">See Premium</button></p>' : `<span class="small muted">${free ? 'Drag photos anywhere. Pinch to resize and turn.' : 'Drag a photo to another spot. Tap one to zoom or edit it.'}</span>`,
  });
  $('.phx').classList.toggle('psel', sel >= 0); phFit(); const zb = $('#colZoomBar'); zb.hidden = !(sel >= 0 && selId); phSet(zb, free && fp ? `<button data-act="colFTurn" data-d="-1" aria-label="Turn left">↺</button><button data-act="colFSz" data-d="-1" aria-label="Smaller">−</button><span id="colZv">${Math.round(fp.w * 100)}%</span><button data-act="colFSz" data-d="1" aria-label="Bigger">+</button><button data-act="colFTurn" data-d="1" aria-label="Turn right">↻</button>` : `<button data-act="colZ" data-d="-1" aria-label="Zoom out">−</button><span id="colZv">${(st?.z || 1).toFixed(1)}×</span><button data-act="colZ" data-d="1" aria-label="Zoom in">+</button>`);
  saveProject(); collageStage(); colMark(); colDbgLine(); ovThumbs(); colThumbs();
}
const sl2 = (act, label, v, min, max, step) => `<label class="sld"><span>${label}<b>${Math.round((v - min) / (max - min) * 100)}</b></span><input type="range" data-inp="${act}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
let colDraw = 0;
async function collageStage() {
  const P = S.project, c = collageState(P), cv = $('#colc'); if (!cv) return;
  const [W, H] = collageSize(c, 1400), my = ++colDraw; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; phFit(); } const imgs = Object.fromEntries(Object.entries(S.colPid === P.id ? S.colImgs || {} : {}).filter(([id]) => c.ids.includes(id))); S.colPid = P.id; // photos already read stay, so nothing blinks
  S.colImgs = imgs; let drag = null, pinch = null, picked = -1, press = null, mv = null, hold = 0;
  const draw = () => { S.colCells = drawCollage(cv, P, imgs, S.colSel, { pick: edS().sel }); phBack(cv); }; draw();
  const ovo = () => ({ boxes: S.colCells?.boxes, W, H, line: draw, draw });
  /* Layouts: one finger drags the framing of the selected photo; two fingers (or a trackpad pinch) zoom it.
     Dragging a photo that isn't selected (or press-and-hold on the selected one) picks it up: drop it on another spot
     and it moves there, the others shift along. A tap on another photo selects it when the finger lifts.
     Freestyle: one finger moves the photo anywhere, two fingers resize and turn it, the photo touched comes to the top. */
  const pts = new Map(), pos = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H]; };
  const cellAt = (X, Y) => cellIndexAt(S.colCells, X, Y), thr = () => 10 * W / (cv.getBoundingClientRect().width || W);
  const stOf = k => { const id = c.ids[k]; return c.cells[id] || (c.cells[id] = {}); };
  const showZoom = colShowZoom, free = !!c.free, inner = () => collageInner(c, W, H);
  const fpOf = k => colFreePos(c)[c.ids[k]];
  const toTop = k => { const fp = colFreePos(c), p = fp[c.ids[k]], top = Math.max(...c.ids.map(id => fp[id].o || 0)); if ((p.o || 0) < top || c.ids.filter(id => (fp[id].o || 0) === top).length > 1) p.o = top + 1; };
  const noHold = () => { clearTimeout(hold); hold = 0; };
  // the photo being moved follows the finger as a small print; the spot it would land on is outlined
  const drawMove = () => {
    draw(); const x = cv.getContext('2d'), cells = S.colCells, from = cells[mv.k], to = cellAt(mv.X, mv.Y), rad = c.radius * Math.min(W, H);
    x.save(); cellPath(x, from, rad); x.fillStyle = 'rgba(8,10,18,.62)'; x.fill(); x.restore();
    if (to >= 0 && to !== mv.k) { x.save(); x.lineWidth = Math.max(4, W / 180); x.strokeStyle = '#ffffff'; x.setLineDash([W / 60, W / 90]); cellPath(x, cells[to], rad); x.stroke(); x.restore(); }
    const im = imgs[c.ids[mv.k]]; if (!im) return; const L = Math.min(W, H) * 0.3, a = im.width / im.height, w = a >= 1 ? L : L * a, h = a >= 1 ? L / a : L, e = L * 0.035;
    x.save(); x.translate(mv.X, mv.Y); x.rotate(-0.05); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = L * 0.12; x.shadowOffsetY = L * 0.04; x.fillStyle = '#fff'; x.fillRect(-w / 2 - e, -h / 2 - e, w + 2 * e, h + 2 * e); x.shadowColor = 'transparent'; x.drawImage(im, -w / 2, -h / 2, w, h); x.restore();
  };
  const startMove = (k, X, Y) => { noHold(); press = null; picked = -1; if (drag?.st && drag.k === k) { drag.st.fx = drag.fx; drag.st.fy = drag.fy; } drag = null; mv = { k, X, Y }; try { navigator.vibrate?.(12); } catch (_) { } drawMove(); };
  const startPinch = () => {
    noHold(); press = null; if (mv) { mv = null; draw(); }
    const [a, b] = [...pts.values()], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; let k = cellAt(mx, my); if (k < 0) k = drag ? drag.k : picked >= 0 ? picked : S.colSel; if (k < 0 || !S.colCells[k]) return;
    if (k !== S.colSel) { S.colSel = k; picked = k; if (free) toTop(k); draw(); }
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, ang = Math.atan2(b[1] - a[1], b[0] - a[0]); drag = null;
    if (free) { const p = fpOf(k); pinch = { k, free: true, p, d, ang, w: p.w, r: p.r || 0, mx, my, x: p.x, y: p.y }; return; }
    const st = stOf(k); pinch = { k, st, cl: S.colCells[k], d, z: st.z || 1, mx, my, fx: st.fx ?? 0.5, fy: st.fy ?? 0.5 };
  };
  const down = (id, X, Y) => {
    if (ovDown(id, X / W, Y / H, ovo())) return; if (edS().sel >= 0) { edS().sel = -1; draw(); refreshPanel(); }
    pts.set(id, [X, Y]);
    if (pts.size === 2) return startPinch(); if (pts.size > 2) return;
    const k = cellAt(X, Y); if (k < 0) return;
    if (free) { const was = S.colSel; S.colSel = k; toTop(k); const p = fpOf(k); drag = { free: true, k, X, Y, x: p.x, y: p.y, p, picked: was !== k }; draw(); return; }
    if (k !== S.colSel) { picked = k; press = { k, X, Y }; return; } // selected on lift, unless it is dragged (moves it) or a second finger turns it into a pinch
    const st = stOf(k); drag = { k, X, Y, fx: st.fx ?? 0.5, fy: st.fy ?? 0.5, cl: S.colCells[k], st };
    if (c.ids.length > 1) { noHold(); hold = setTimeout(() => { hold = 0; if (drag && pts.size === 1 && !pinch) { const [PX, PY] = [...pts.values()][0]; startMove(drag.k, PX, PY); } }, 450); }
  };
  const move = (id, X, Y) => {
    if (ovMove(id, X / W, Y / H, ovo())) return; if (!pts.has(id)) return; pts.set(id, [X, Y]);
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, p = pinch;
      if (p.free) { const I = inner(); p.p.w = +clamp(p.w * d / p.d, 0.15, 1.4).toFixed(3); p.p.r = Math.round(p.r + (Math.atan2(b[1] - a[1], b[0] - a[0]) - p.ang) * 180 / Math.PI); if (p.p.r > 180) p.p.r -= 360; if (p.p.r < -180) p.p.r += 360;
        p.p.x = +clamp(p.x + (mx - p.mx) / I.IW, 0, 1).toFixed(4); p.p.y = +clamp(p.y + (my - p.my) / I.IH, 0, 1).toFixed(4); colShowFree(p.p); draw(); return; }
      p.st.z = +clamp(p.z * d / p.d, COL_ZMIN, 3).toFixed(3); p.st.fx = clamp(p.fx - (mx - p.mx) / p.cl.w, 0, 1); p.st.fy = clamp(p.fy - (my - p.my) / p.cl.h, 0, 1);
      showZoom(p.st.z); draw(); return;
    }
    if (mv) { mv.X = X; mv.Y = Y; return drawMove(); }
    if (press && pts.size === 1 && Math.hypot(X - press.X, Y - press.Y) > thr()) return startMove(press.k, X, Y);
    if (!drag) return;
    if (drag.free) { const I = inner(); drag.p.x = +clamp(drag.x + (X - drag.X) / I.IW, 0, 1).toFixed(4); drag.p.y = +clamp(drag.y + (Y - drag.Y) / I.IH, 0, 1).toFixed(4); return draw(); }
    if (hold && Math.hypot(X - drag.X, Y - drag.Y) > thr()) noHold();
    drag.st.fx = clamp(drag.fx - (X - drag.X) / drag.cl.w, 0, 1); drag.st.fy = clamp(drag.fy - (Y - drag.Y) / drag.cl.h, 0, 1); draw();
  };
  const up = (id, tap) => {
    if (ovUp(id, ovo())) return; OVH.pts.delete(id); if (!pts.has(id)) return; pts.delete(id); noHold();
    if (mv) { if (pts.size) return; const m = mv; mv = null; press = null; picked = -1; const to = tap ? cellAt(m.X, m.Y) : -1;
      if (to >= 0 && to !== m.k) { const [moved] = c.ids.splice(m.k, 1); c.ids.splice(to, 0, moved); S.colSel = to; toast(`Moved to spot ${to + 1}`); } else S.colSel = m.k;
      return viewCollage(); }
    if (pinch) { if (pts.size < 2) { const was = pinch; pinch = null; saveProject();
      if (pts.size === 1) { const [X, Y] = [...pts.values()][0]; drag = was.free ? { free: true, k: was.k, X, Y, x: was.p.x, y: was.p.y, p: was.p, picked: true } : { k: was.k, X, Y, fx: was.st.fx ?? 0.5, fy: was.st.fy ?? 0.5, cl: was.cl, st: was.st }; }
      else if (was.free) return viewCollage(); } }
    else if (drag) { saveProject(); if (drag.free && !pts.size) { const again = drag.picked; drag = null; if (again) return viewCollage(); colShowFree(fpOf(S.colSel)); return colMark(); } drag = null; colMark(); }
    press = null;
    if (!pts.size) { drag = null; const k = picked; picked = -1; if (k >= 0 && tap) { S.colSel = k; viewCollage(); } }
  };
  /* Fingers: touch events, which every phone browser (iPhone Safari included) reports reliably for two fingers at once.
     preventDefault on a non-passive listener keeps Safari from zooming or scrolling the page instead. Mouse and pen: pointer events. */
  const tp = t => { const b = cv.getBoundingClientRect(); return [(t.clientX - b.left) / b.width * W, (t.clientY - b.top) / b.height * H]; };
  const touchOn = { passive: false }, hear = (n, f, o) => { const h = cv.heard || (cv.heard = {}); if (!h[n]) cv.addEventListener(n, e => h[n](e), o); h[n] = f; }; // the canvas stays when the screen is redrawn, so each event is listened to once
  // the build line under the collage also says how many fingers the phone reported at once (helps if pinch misbehaves on a phone)
  const seen = (n, how) => { const f = S.colFingers || (S.colFingers = { n: 0, g: false, p: false }); f.n = Math.max(f.n, n); f.g = f.g || how === 'g'; f.p = f.p || !!pinch; colDbgLine(); };
  hear('touchstart', e => { e.preventDefault(); for (let i = 0; i < e.changedTouches.length; i++) { const t = e.changedTouches[i]; down('t' + t.identifier, ...tp(t)); } seen(e.touches.length); }, touchOn);
  hear('touchmove', e => { e.preventDefault(); for (let i = 0; i < e.changedTouches.length; i++) { const t = e.changedTouches[i]; move('t' + t.identifier, ...tp(t)); } }, touchOn);
  hear('touchend', e => { e.preventDefault(); for (let i = 0; i < e.changedTouches.length; i++) up('t' + e.changedTouches[i].identifier, true); }, touchOn);
  hear('touchcancel', e => { for (let i = 0; i < e.changedTouches.length; i++) up('t' + e.changedTouches[i].identifier, false); }, touchOn);
  cv.onpointerdown = e => { if (e.pointerType === 'touch') return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) { } down('p' + e.pointerId, ...pos(e)); };
  cv.onpointermove = e => { if (e.pointerType !== 'touch') move('p' + e.pointerId, ...pos(e)); };
  cv.onpointerup = e => { if (e.pointerType !== 'touch') up('p' + e.pointerId, true); };
  cv.onpointercancel = e => { if (e.pointerType !== 'touch') up('p' + e.pointerId, false); };
  // trackpad pinch (the browser reports it as ctrl + wheel)
  cv.onwheel = e => {
    if (!e.ctrlKey) return; const [X, Y] = pos(e), k = cellAt(X, Y); if (k < 0) return; e.preventDefault();
    if (k !== S.colSel) { S.colSel = k; if (free) toTop(k); return viewCollage(); }
    if (free) { const p = fpOf(k); p.w = +clamp(p.w * Math.exp(-e.deltaY * 0.01), 0.15, 1.4).toFixed(3); colShowFree(p); return colRedraw(); }
    const st = stOf(k); st.z = +clamp((st.z || 1) * Math.exp(-e.deltaY * 0.01), COL_ZMIN, 3).toFixed(3); showZoom(st.z); colRedraw();
  };
  // iPhone Safari: stop its own page-zoom gesture from taking over the canvas
  // iPhone Safari also sends its own gesture events for a pinch: block its page zoom, and use their scale
  // as a backup in case the touch points didn't arrive as a two-finger pinch.
  let g = null;
  hear('gesturestart', e => { e.preventDefault(); seen(2, 'g'); const k = pinch || free ? -1 : S.colSel >= 0 ? S.colSel : picked; g = k >= 0 && S.colCells[k] ? { st: stOf(k), z: stOf(k).z || 1 } : null; });
  hear('gesturechange', e => { e.preventDefault(); if (!g || pinch || !e.scale) return; g.st.z = +clamp(g.z * e.scale, COL_ZMIN, 3).toFixed(3); showZoom(g.st.z); draw(); });
  hear('gestureend', e => { e.preventDefault(); if (g && !pinch) saveProject(); g = null; });
  for (const id of c.ids) { const it = itemById(id); if (!it) continue; try { imgs[id] = await collageImage(P, it, 1400); } catch (e) { console.warn(e); } if (my !== colDraw) return; draw(); }
  colThumbs(); prepOver(c.over, { text: c.title, font: c.font }).then(() => { if (my === colDraw && S.view === 'collage') draw(); });
}
/* keep the Zoom slider and the − 1.4× + buttons on the photo in step with a pinch */
function colShowZoom(z) {
  const el = $('input[data-inp="colZoom"]'); if (el) { el.value = z; const b = el.closest('.sld')?.querySelector('b'); if (b) b.textContent = Math.round((z - COL_ZMIN) / (3 - COL_ZMIN) * 100); }
  const v = $('#colZv'); if (v) v.textContent = (+z).toFixed(1) + '×';
}
A.colZ = d => { const c = collageState(S.project), id = c.ids[S.colSel]; if (!id) return; const st = c.cells[id] || (c.cells[id] = {}); st.z = +clamp((st.z || 1) * (+d.d > 0 ? 1.25 : 0.8), COL_ZMIN, 3).toFixed(3); colShowZoom(st.z); colRedraw(); };
function colDbgLine() { const d = $('#colDbg'), f = S.colFingers; if (d && f) d.textContent = `Build ${APP_BUILD} · ${f.n} finger${f.n === 1 ? '' : 's'}${f.g ? ' · gesture' : ''}${f.p ? ' · pinch' : ''}`; }
const colRedraw = () => { const cv = $('#colc'); if (cv && S.colImgs) { S.colCells = drawCollage(cv, S.project, S.colImgs, S.colSel, { pick: edS().sel }); phBack(cv); } saveProject(); clearTimeout(colRedraw.t); colRedraw.t = setTimeout(() => { if (S.view === 'collage' && !OVH.d && !edS().sliding) colMark(); }, 400); };
/* freestyle: keep the Size / Turn sliders and the size on the photo in step with a pinch */
function colShowFree(p) {
  if (!p) return; const set = (k, v) => { const el = $(`input[data-inp="${k}"]`); if (!el) return; el.value = v; const b = el.closest('.sld')?.querySelector('b'); if (b) b.textContent = Math.round((v - +el.min) / (+el.max - +el.min) * 100); };
  set('colFSize', p.w); set('colFRot', p.r || 0); const v = $('#colZv'); if (v) v.textContent = Math.round(p.w * 100) + '%';
}
const colFSel = () => { const c = collageState(S.project), id = c.ids[S.colSel]; return id && c.free ? colFreePos(c)[id] : null; };
A.colFree = () => { const c = collageState(S.project); if (c.free) return; c.free = true; S.colSel = -1; viewCollage(); toast('Freestyle: drag photos anywhere, pinch to resize and turn'); };
A.colFShuffle = () => { const c = collageState(S.project); c.fp = {}; S.colSel = -1; viewCollage(); };
A.colFSz = d => { const p = colFSel(); if (!p) return; p.w = +clamp(p.w * (+d.d > 0 ? 1.15 : 0.87), 0.15, 1.4).toFixed(3); colShowFree(p); colRedraw(); };
A.colFTurn = d => { const p = colFSel(); if (!p) return; p.r = Math.max(-180, Math.min(180, Math.round(((p.r || 0) + (+d.d > 0 ? 15 : -15)) / 15) * 15)); colShowFree(p); colRedraw(); };
A.colFStraight = () => { const p = colFSel(); if (!p) return; p.r = 0; colShowFree(p); colRedraw(); };
A.colFBack = () => { const c = collageState(S.project), p = colFSel(); if (!p) return; const fp = colFreePos(c); p.o = Math.min(...c.ids.map(id => fp[id].o || 0)) - 1; colRedraw(); };
A.colFSize = (d, el) => { const p = colFSel(); if (!p) return; p.w = +el.value; colShowFree(p); colRedraw(); };
A.colFRot = (d, el) => { const p = colFSel(); if (!p) return; p.r = +el.value; colShowFree(p); colRedraw(); };
A.colToggle = d => { const c = collageState(S.project), i = c.ids.indexOf(d.id); if (i >= 0) { if (c.ids.length === 1) return toast('A collage needs at least one photo'); c.ids.splice(i, 1); } else { if (c.ids.length >= 9) return toast('Up to 9 photos in one collage'); c.ids.push(d.id); } S.colSel = -1; viewCollage(); };
A.colLayout = d => { const c = collageState(S.project); c.layout = +d.k; c.free = false; S.colSel = -1; viewCollage(); };
A.colAspect = d => { collageState(S.project).aspect = d.v; viewCollage(); };
A.colBg = d => { collageState(S.project).bg = d.v; viewCollage(); };
A.colLook = d => { const P = S.project, id = d.v.startsWith('lut:') && d.v.slice(4); if (id && LOOK_LIB?.[id]) (P.looks = P.looks || {})[id] = LOOK_LIB[id]; collageState(P).look = d.v; viewCollage(); };
A.colFill = d => { collageState(S.project).zfill = d.v; viewCollage(); };
A.colBgAny = (d, el) => { collageState(S.project).bg = el.value; el.parentElement.style.background = el.value; $$('[data-act=colBg]').forEach(b => b.setAttribute('aria-pressed', 'false')); colRedraw(); };
A.colLutFile = () => pickFile('', async f => { // no file filter: iPhones grey out .cube files otherwise
  try { if (f.size > 12e6) throw new Error('big'); const id = await lookAdd(parseCube(await f.text(), f.name.replace(/\.[^.]+$/, ''))); A.colLook({ v: 'lut:' + id }); toast('Look added to your list'); } catch (e) { console.warn(e); toast('That isn’t a .cube look file. If it came as a .zip, open the .zip first and pick the .cube inside.', 6000); } });
A.colFx = d => { collageState(S.project).fx = d.v; viewCollage(); };
A.colFont = d => { const c = collageState(S.project); c.font = d.f; prepOver([], { text: c.title, font: c.font }).then(() => viewCollage()); };
A.colTColor = d => { collageState(S.project).tcolor = d.c; viewCollage(); };
A.colTPos = d => { collageState(S.project).tpos = d.v; viewCollage(); };
A.colTitleSet = () => { collageState(S.project).title = ($('#colTitle')?.value || '').trim().slice(0, 60); viewCollage(); };
A.colDeselect = () => { S.colSel = -1; viewCollage(); };
A.colEdit = () => { const id = collageState(S.project).ids[S.colSel]; if (!id) return; S.editBack = 'collage'; A.edit({ id }); };
A.collageBack = () => { S.colSel = -1; S.ced = null; go(S.project.kind === 'photos' ? 'photos' : 'share'); };
for (const k of ['colGap', 'colMargin', 'colRadius', 'colZoom']) A[k] = (d, el) => {
  const c = collageState(S.project), v = +el.value, lab = el.closest('.sld')?.querySelector('b'); if (lab) lab.textContent = Math.round((v - +el.min) / (+el.max - +el.min) * 100);
  if (k === 'colZoom') { const id = c.ids[S.colSel]; if (!id) return; (c.cells[id] || (c.cells[id] = {})).z = v; const zv = $('#colZv'); if (zv) zv.textContent = v.toFixed(1) + '×'; } else c[{ colGap: 'gap', colMargin: 'margin', colRadius: 'radius' }[k]] = v;
  colRedraw();
};
async function collageRender() {
  const P = S.project, c = collageState(P), pw = needsPaywall(c.ids); let strip = false;
  if (!isPremium() && c.look && !FREE_STYLES.includes(c.look)) pw.push({ id: 'collage', edit: { ...defEdit(), style: c.look } });
  if (!isPremium() && (c.over?.length || c.draw?.length)) pw.push({ id: 'collage', edit: { ...defEdit(), over: c.over || [], draw: c.draw || [] } });
  if (pw.length) { const ch = await paywall(pw); if (!ch) return null; strip = ch === 'strip'; }
  await prepOver(c.over, { text: c.title, font: c.font }); const [W, H] = collageSize(c, 2400), cv = canvasOf(W, H), imgs = {}, cells = collageCells(c, W, H);
  for (const cl of cells) { const it = itemById(cl.id); if (it) imgs[cl.id] = await collageImage(P, it, Math.min(2400, Math.ceil(Math.max(cl.w, cl.h) * 1.6)), strip); }
  drawCollage(cv, P, imgs, -1, { strip }); if (markOn()) drawMark(cv.getContext('2d'), W, H); return toBlob(cv, 'image/jpeg', 0.93);
}
A.collageSave = async () => { const bz = $('#busy'); if (bz) { bz.hidden = false; bz.textContent = 'Making your collage…'; } try { const b = await collageRender(); if (b) { await saveFile(b, `${slug(S.project.title)}-collage.jpg`); growAfterExport(); showNext('collage'); } } catch (e) { console.error(e); toast('Saving failed: ' + e.message); } if (bz) { bz.hidden = true; bz.textContent = 'Working…'; } };
A.collageShare = async () => { const b = await collageRender(); if (b) shareFiles([{ blob: b, name: `${slug(S.project.title)}-collage.jpg` }], S.project.title); };
/* trips can make a collage from their album too */
A.tripCollage = () => { S.ced = null; const P = S.project, c = collageState(P); if (!c.ids.length) c.ids = (P._picks || []).slice(0, 6).map(i => i.id); go('collage'); };
Object.assign(window.TripEdit, { DB, projectCopies, renderPhoto, collageRender, collageLayouts, STYLES_P, PFX, drawFx, colorPass, defEdit }); // handy for testing
