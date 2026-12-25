/* ---------- editor panels for the pro tools (pro.js): colour looks, colour and light, B&W, light effects, dress and backdrop, sharpening ---------- */
let LOOK_LIB = null;
async function lookLib() { if (!LOOK_LIB) { LOOK_LIB = {}; for (const [k, v] of await DB.entries('blobs', 'look:').catch(() => [])) { try { LOOK_LIB[k.slice(5)] = JSON.parse(await v.text()); } catch (x) { console.warn(x); } } } return LOOK_LIB; }
async function lookAdd(l) { const id = 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); await lookLib(); LOOK_LIB[id] = l; await DB.put('blobs', 'look:' + id, new Blob([JSON.stringify(l)], { type: 'application/json' })).catch(() => { }); return id; }
function lookUse(id) { const P = S.project, it = itemById(S.edit.id); pushUndo(); if (id) { P.looks = P.looks || {}; if (!P.looks[id]) P.looks[id] = LOOK_LIB[id]; } it.edit.look = { id, amt: it.edit.look?.amt ?? 0.8 }; editChanged(true); }
function pickFile(accept, fn) { const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; i.hidden = true; document.body.append(i); i.onchange = () => { const f = i.files[0]; i.remove(); if (f) fn(f); }; i.oncancel = () => i.remove(); i.click(); }
A.lkUse = d => lookUse(d.k);
A.lkFile = () => pickFile('', async f => { // no file filter: iPhones grey out .cube files otherwise
  try { if (f.size > 12e6) throw new Error('big'); const id = await lookAdd(parseCube(await f.text(), f.name.replace(/\.[^.]+$/, ''))); lookUse(id); toast('Look added. It’s in your list for every project on this device.'); } catch (e) { console.warn(e); toast('That isn’t a .cube look file. Lightroom presets (.xmp) can’t be read; export the look as .cube.', 6000); } });
async function lookMatch(src, name) { const id = await lookAdd({ t: 'match', n: ('Like ' + name).slice(0, 40), d: lookStats(src) }); lookUse(id); }
A.lkMatchFile = () => pickFile('image/*,.heic,.heif', async f => { try { const b = await decodeImage(f); await lookMatch(scaled(b, 512), f.name.replace(/\.[^.]+$/, '')); if (b.close) b.close(); } catch (e) { console.warn(e); toast('Couldn’t open that photo'); } });
A.lkMatch = async d => { const o = itemById(d.id); if (!o) return; const i = new Image(); i.src = S.thumbs.get(o.id); await i.decode(); await lookMatch(scaled(i, 512), o.name.replace(/\.[^.]+$/, '')); }; // the thumbnail already has that photo's edits
A.lkDel = async d => { const P = S.project, used = P.items.some(i => i.edit?.look?.id === d.k); await lookLib(); delete LOOK_LIB[d.k]; await DB.del('blobs', 'look:' + d.k).catch(() => { }); if (!used && P.looks) delete P.looks[d.k]; refreshPanel(); toast('Look removed from your list. Photos already using it keep it.'); };
/* the colour part of an edit (not crops, retouch or removals), given to every other photo in the project */
const COLOR_KEYS = ['adj', 'style', 'styleAmt', 'look', 'pro', 'bw'];
const colourOf = e => JSON.stringify(COLOR_KEYS.map(k => e?.[k] ?? defEdit()[k]));
A.lkAll = async () => {
  const P = S.project, it = itemById(S.edit.id), from = it.edit, list = P.items.filter(i => i.type === 'photo' && i.id !== it.id && i.status === 'done' && !i.hidden && colourOf(i.edit) !== colourOf(from)); if (!list.length) return toast('Every photo already has these colours');
  const yes = await new Promise(r => { const d = dialog(`<h3>Use these colours on ${plural(list.length, 'more photo')}?</h3><p>Copies the look, filter, Adjust sliders, Colour & light and B&W from this photo. Crops, retouching and text on the other photos stay as they are. You can undo it.</p><div class="row"><button class="btn primary" id="lkY">Use on all</button><button class="btn" id="lkN">Cancel</button></div>`); $('#lkY').onclick = () => { d.hidden = true; r(true); }; $('#lkN').onclick = () => { d.hidden = true; r(false); }; });
  if (!yes) return; P._lkUndo = list.map(i => [i.id, i.edit ? JSON.stringify(i.edit) : '']);
  for (const i of list) { i.edit = { ...defEdit(), ...i.edit }; for (const k of COLOR_KEYS) i.edit[k] = JSON.parse(JSON.stringify(from[k])); }
  await saveProject(true); await lkThumbs(P, list, 'Colouring'); toast(`Done: ${plural(list.length + 1, 'photo')} share these colours.`); if (S.view === 'edit') refreshPanel();
};
A.lkUndoAll = async () => { const P = S.project, u = P._lkUndo; if (!u) return; P._lkUndo = null; const list = []; for (const [id, e] of u) { const i = itemById(id); if (!i) continue; if (e) i.edit = JSON.parse(e); else delete i.edit; list.push(i); } await saveProject(true); await lkThumbs(P, list, 'Undoing'); toast('The other photos are back as they were'); if (S.view === 'edit') refreshPanel(); };
async function lkThumbs(P, list, word) {
  let n = 0; for (const i of list) { const bz = $('#busy'); if (bz) { bz.hidden = false; bz.textContent = `${word} ${++n} of ${list.length}…`; } if (S.project !== P) break; await editThumb(P, i).catch(e => console.warn(e)); await sleep(0); }
  const bz = $('#busy'); if (bz) { bz.hidden = true; bz.textContent = 'Working…'; } S.out.photos = null;
}
const allBtn = () => S.project.items.filter(i => i.type === 'photo' && !i.hidden).length > 1 ? `<div class="aibox"><b>Whole album</b><p class="small muted">Give every photo in this project the same colours as this one.</p><div class="row"><button class="btn teal" data-act="lkAll">Use on all photos</button>${S.project._lkUndo ? '<button class="btn sm ghost" data-act="lkUndoAll">Undo on the others</button>' : ''}</div></div>` : '';
function looksPanel(it, e) {
  if (!LOOK_LIB) lookLib().then(() => { if (S.edit?.tool === 'looks') refreshPanel(); });
  const all = { ...S.project.looks, ...LOOK_LIB }, others = S.project.items.filter(o => o.type === 'photo' && o.id !== it.id && !o.hidden && S.thumbs.get(o.id)).slice(0, 24);
  return `<p class="small muted">Load a photographer’s look (.cube file), or copy the light and colour of a photo you love. Made on this device.</p>
    <div class="chips colchips"><button data-act="lkUse" data-k="" aria-pressed="${!e.look.id}">Off</button>${Object.entries(all).map(([k, l]) => `<button data-act="lkUse" data-k="${k}" aria-pressed="${e.look.id === k}">${esc(l.n)}</button>`).join('')}</div>
    ${e.look.id ? `${sl('look.amt', 'Strength', e.look.amt, 0, 1, 0.05, 1)}${LOOK_LIB?.[e.look.id] ? `<button class="btn sm ghost" data-act="lkDel" data-k="${e.look.id}">Remove this look from my list</button>` : ''}` : ''}
    <div class="row" style="flex-wrap:wrap"><button class="btn" data-act="lkFile">Load a .cube look</button><button class="btn" data-act="lkMatchFile">Match a photo from my phone</button></div>
    ${others.length ? `<p class="small muted">Or tap a photo here to match its colours:</p><div class="bgpick">${others.map(o => `<button data-act="lkMatch" data-id="${o.id}" aria-label="Match ${esc(o.name)}"><img src="${S.thumbs.get(o.id)}" alt=""></button>`).join('')}</div>` : ''}${allBtn()}`;
}
const lookSet = (key, looks) => d => { const e = itemById(S.edit.id).edit; pushUndo(); e[key] = { ...PRO_DEF()[key], ...looks[d.k][1], k: d.k }; $('#busy').hidden = false; setTimeout(() => editChanged(true), 30); };
A.pxPro = lookSet('pro', PRO_LOOKS); A.pxBw = lookSet('bw', BW_LOOKS);
A.pxTone = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.bw.tone = d.k; editChanged(true); };
function proPanel(e) {
  const p = e.pro; return `<p class="small muted">Clears haze, brings out texture, and adds low-sun warmth or a soft bridal glow. Faces are kept gentle.</p>${lookChips('pxPro', PRO_LOOKS, p.k)}
    ${sl('pro.haze', 'Clear haze', p.haze, 0, 1, 0.05, 1)}${sl('pro.detail', 'Detail', p.detail, 0, 1, 0.05, 1)}${sl('pro.golden', 'Golden hour', p.golden, 0, 1, 0.05, 1)}${sl('pro.glow', 'Bridal glow', p.glow, 0, 1, 0.05, 1)}${allBtn()}`;
}
function bwPanel(e) {
  const b = e.bw; return `<p class="small muted">Black and white with real control: choose a film look, then set how bright each colour turns out.</p>${lookChips('pxBw', BW_LOOKS, b.k)}
    ${bwOn(b) ? `${sl('bw.con', 'Contrast', b.con, -1, 1, 0.05, 1)}${sl('bw.grain', 'Film grain', b.grain, 0, 1, 0.05, 1)}<div class="chips colchips">${Object.entries(BW_TONES).map(([k, [l]]) => `<button data-act="pxTone" data-k="${k}" aria-pressed="${(b.tone || 'neutral') === k}">${l}</button>`).join('')}</div>
    ${[['r', 'Reds and skin'], ['y', 'Yellows and gold'], ['g', 'Greens'], ['c', 'Aqua'], ['b', 'Blues and sky'], ['m', 'Pinks']].map(([k, l]) => sl('bw.' + k, l, b[k] || 0, -1, 1, 0.05, 1)).join('')}` : ''}${allBtn()}`;
}
/* people and clothes areas, found once per photo */
async function needSeg(it) {
  if (it.edit.seg) return true; const bz = $('#busy'); bz.hidden = false; bz.textContent = MP ? 'Finding people…' : 'Loading the on-device model…';
  try { const bmp = await decodeImage(await getSource(it)), src = scaled(bmp, 1024); if (bmp.close) bmp.close(); applyGeo(src, it.edit.geo); it.edit.seg = { ...await findSegMaps(src), at: Date.now() }; } catch (err) { console.error(err); toast(err.message || 'Finding people failed'); }
  bz.textContent = 'Working…'; return !!it.edit.seg;
}
A.pxLite = async d => { const it = itemById(S.edit.id), e = it.edit; pushUndo(); if (d.k !== 'none' && e.lite.behind !== false) await needSeg(it); if (S.edit?.id !== it.id || S.view !== 'edit') return; e.lite.k = d.k; editChanged(true); };
A.pxBehind = async (d, el) => { const it = itemById(S.edit.id), e = it.edit, on = el.checked; pushUndo(); if (on) await needSeg(it); if (S.edit?.id !== it.id || S.view !== 'edit') return; e.lite.behind = on; editChanged(true); };
A.pxShuffle = () => { const e = itemById(S.edit.id).edit; pushUndo(); e.lite.seed = (e.lite.seed || 1) % 9973 + 1; editChanged(); };
function lightsPanel(e) {
  const l = e.lite; return `<p class="small muted">Light and petals that sit behind the people in the photo. Finds people on this device; the photo isn’t uploaded.</p>
    <div class="chips colchips">${Object.entries(LITE).map(([k, n]) => `<button data-act="pxLite" data-k="${k}" aria-pressed="${l.k === k}">${n}</button>`).join('')}</div>
    ${l.k !== 'none' ? `${sl('lite.amt', 'Strength', l.amt, 0, 1, 0.05, 1)}<label class="sw"><input type="checkbox" data-chg="pxBehind" ${l.behind !== false ? 'checked' : ''}> Keep it behind people</label>${l.k === 'rays' ? '<p class="small muted">Tap the photo to move the sun.</p>' : ''}<button class="btn sm" data-act="pxShuffle">Shuffle</button>` : ''}`;
}
A.pxFab = async d => { const it = itemById(S.edit.id), e = it.edit; pushUndo(); if (!e[`fab`][d.k]) { if (!await needSeg(it)) return; if (S.edit?.id !== it.id || S.view !== 'edit') return; e.fab[d.k] = 0.7; } else e.fab[d.k] = 0; editChanged(true); };
function fabPanel(e) {
  const f = e.fab; return `<p class="small muted">Softens creases in clothes and evens out patchy walls and stage backdrops. Embroidery, seams and deep folds stay.</p>
    <div class="chips colchips"><button data-act="pxFab" data-k="dress" aria-pressed="${!!f.dress}">Clothes</button><button data-act="pxFab" data-k="wall" aria-pressed="${!!f.wall}">Backdrop</button></div>
    ${f.dress ? sl('fab.dress', 'Soften creases', f.dress, 0.05, 1, 0.05, 1) : ''}${f.wall ? sl('fab.wall', 'Even out the backdrop', f.wall, 0.05, 1, 0.05, 1) : ''}`;
}
A.pxDeb = () => { const e = itemById(S.edit.id).edit, L = S.edit.loupe; if (debOn(e.deb)) { pushUndo(); e.deb = { amt: 0, s: 0 }; return editChanged(true); } if (!L) return toast('Still measuring, one moment');
  pushUndo(); const s = clamp(L.blur || 1.2, 0.8, 5); e.deb = { amt: 0.8, s: s / L.full }; if (L.blur && L.blur < 0.75) toast('This photo is already sharp, so expect only a small change', 4000); $('#busy').hidden = false; setTimeout(() => editChanged(true), 30); };
A.pxDebS = (d, el) => { const e = itemById(S.edit.id).edit, L = S.edit.loupe; if (!L) return; const lab = el.closest('.sld').querySelector('b'); lab.textContent = (+el.value).toFixed(1) + ' px'; if (!S.edit.sliding) { pushUndo(); S.edit.sliding = true; el.addEventListener('change', () => { S.edit.sliding = false; viewEdit(); }, { once: true }); } e.deb.s = +el.value / L.full; saveProject(); renderEdit(); };
function debPanel(e) {
  const on = debOn(e.deb), full = S.edit.loupe?.full; return `<div class="aibox"><b>Sharpen a soft photo</b><p class="small muted">Measures how soft the edges are and undoes it. Good for slightly missed focus. It can’t rescue strong blur or movement; AI enhance is better there.</p><button class="btn ${on ? 'teal' : ''}" data-act="pxDeb">${on ? '✓ Sharpened · tap to undo' : 'Sharpen this photo'}</button>
    ${on ? `${sl('deb.amt', 'Sharpness', e.deb.amt, 0.05, 1, 0.05, 1)}${full ? `<label class="sld"><span>Blur size<b>${(e.deb.s * full).toFixed(1)} px</b></span><input type="range" data-inp="pxDebS" min="0.6" max="6" step="0.1" value="${(e.deb.s * full).toFixed(1)}"></label>` : ''}` : ''}</div>`;
}
