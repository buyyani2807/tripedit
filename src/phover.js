/* ---------- text, stickers, photo stickers and drawing on photos and collages (Jan 2027) ----------
   The same tools the Video editor has, on a still picture, shared by the photo editor and Collage.
   edit.over = [{ type: text | emoji | stamp | sticker (shape) | art (drawn sticker, VART) | cut (your own photo, cut out), x, y = middle (0-1),
     s = size as a part of the picture's width, rot = degrees, color, beh = behind the person (photos only) }], edit.draw = [lines].
   Everything here works on edS() (the open screen's tool state) and edIt() (what is being edited). */
const edIt = () => { if (S.view !== 'collage') return itemById(S.edit?.id); const c = collageState(S.project), f = itemById(c.ids[0]); return { id: 'collage', type: 'photo', time: f?.time, lat: f?.lat, lon: f?.lon, edit: { over: c.over || (c.over = []), draw: c.draw || (c.draw = []) } }; };
const VTC_PH = ['#ffffff', '#111111', '#ff6a4d', '#ffd23f', '#3ec1d3', '#7bd389', '#ff4fd8', '#8a7dff'];
for (const k of Object.keys(VFX)) if (!PFX[k] && k !== 'none' && FXM[k]) PFX[k] = VFX[k]; // the Video editor's effects, drawn once on a photo or collage
/* the Video editor's fonts. The photo editor keeps its own first four */
const PH_FONTS = []; for (const [k, [n, f]] of Object.entries(VTF)) if (TTL_FONTS[k] && !FONTS[k]) { FONTS[k] = `${VTF_W[k] || (k === 'film' ? 800 : 400)} {s}px ${f}`; FONT_NAMES[k] = n; PH_FONTS.push(k); }
const CUTS = new Map(); // photo stickers in use, in memory so the (synchronous) drawing can use them
const cutKey = id => S.project.id + ':cut:' + id;
/* what has to be fetched before overlays can be drawn: fonts and photo stickers */
async function prepOver(over, title) {
  const need = (over || []).filter(o => o.type === 'text' && PH_FONTS.includes(o.font)).map(o => ({ font: o.font, text: o.text })); if (title?.text && PH_FONTS.includes(title.font)) need.push(title);
  for (const o of over || []) if (o.type === 'art' && VART[o.kind]?.[4]?.font) need.push({ font: VART[o.kind][4].font, text: o.text });
  if (need.length) await ttlFonts(need);
  for (const o of over || []) if (o.type === 'cut' && !CUTS.has(o.src)) { const b = await DB.get('blobs', cutKey(o.src)).catch(() => null); if (!b) continue; const im = await decodeImage(b), c = canvasOf(srcW(im), srcH(im)); c.getContext('2d').drawImage(im, 0, 0); im.close?.(); CUTS.set(o.src, c); }
}
const ART_T = { circle: 2, arrow: 2, battery: 1.5, charge: 1.2, process: 1.5, eta: 2 }; // the moment of each moving sticker that looks best standing still
/* draws an overlay around 0,0; returns its [width, height] */
function drawOverArt(x, o, W) {
  const s = o.s * W;
  if (o.type === 'cut') { const c = CUTS.get(o.src); if (!c) return [s, s]; const k = s / Math.max(c.width, c.height); x.imageSmoothingQuality = 'high'; x.shadowBlur = s * 0.03; x.shadowOffsetY = s * 0.01; x.drawImage(c, -c.width * k / 2, -c.height * k / 2, c.width * k, c.height * k); return [c.width * k, c.height * k]; }
  x.shadowBlur = 0; const L = { art: o.kind, ...(VART[o.kind]?.[4] || {}), text: o.text ?? '', color: VART_TINT.includes(o.kind) ? o.color : undefined }; if (!VART[o.kind]) return [s, s];
  const z = vArtSize(o.kind), k = s * 2 / (1.2 / 0.0042); x.translate(0, -z.dy / z.u * s * 2); const b = vArtDraw(x, L, ART_T[o.kind] || 1.2, 5, s * 2); return [b[0], z.h * k]; // placed by its real middle
}

/* ----- panels ----- */
const swRow = (act, cur, any) => `<div class="row swr phsw">${VTC_PH.map(c => `<button class="sw8" data-act="${act}" data-c="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${cur === c}"></button>`).join('')}<label class="sw8 swx" ${cur && !VTC_PH.includes(cur) ? `style="background:${esc(cur)}" aria-pressed="true"` : ''}><input type="color" value="${esc(/^#[0-9a-f]{6}$/i.test(cur || '') ? cur : '#ff4f7b')}" data-inp="${any}" aria-label="Any colour"></label></div>`;
const ovMax = o => o.type === 'text' || o.type === 'emoji' ? 0.4 : 1;
const ovSld = (k, label, v, min, max, step, txt) => `<label class="sld"><span>${label}<b>${txt}</b></span><input type="range" data-inp="eOv" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
const ovSel = () => { const e = edIt()?.edit; return e?.over[edS().sel]; };
function ovControls(o) {
  return `<div class="phov">${o.type === 'art' && VART[o.kind]?.[2] ? `<input type="text" id="artTxt" data-inp="eArtTxt" maxlength="40" value="${esc(o.text || '')}" placeholder="Words on the sticker" aria-label="Words on the sticker">` : ''}
    <div class="ph2">${ovSld('over.s', 'Size', o.s, 0.03, ovMax(o), 0.005, Math.round(o.s * 100))}${ovSld('over.rot', 'Turn', o.rot || 0, -180, 180, 1, Math.round(o.rot || 0) + '°')}</div>
    ${o.type === 'cut' || o.type === 'emoji' || (o.type === 'art' && !VART_TINT.includes(o.kind)) ? '' : swRow('eColor', o.color, 'eColorAny')}
    ${S.view === 'edit' ? `<label class="sw"><input type="checkbox" data-chg="eBehind" ${o.beh ? 'checked' : ''}> Behind the person</label>` : ''}
    <div class="row"><button class="btn sm" data-act="eDupOver">Copy it</button><button class="btn sm" data-act="eTopOver">Bring to front</button><button class="btn sm danger" data-act="eDelOver">Delete</button></div></div>`;
}
const fontRow = (act, cur) => { ttlFonts(PH_FONTS.map(font => ({ font }))); return `<div class="chips colchips fchips">${Object.keys(FONTS).map(f => `<button data-act="${act}" data-f="${f}" aria-pressed="${cur === f}" style="font:${esc(FONTS[f].replace('{s}', '17'))}">${FONT_NAMES[f]}</button>`).join('')}</div>`; };
function textPanel() {
  const ed = edS(), sel = ovSel(), on = sel?.type === 'text' ? sel : null, look = on ? on.st || (on.bg ? 'label' : 'plain') : ed.look || 'plain';
  return `<div class="row"><input type="text" id="txIn" placeholder="${S.view === 'collage' ? 'Type anything' : 'Type a caption'}" value="${on ? esc(on.text) : ''}" style="flex:1"><button class="btn primary" data-act="eAddText">${on ? 'Update' : 'Add text'}</button></div>
    ${fontRow('eFont', on?.font || ed.font || 'bold')}
    <div class="chips colchips">${Object.entries(TEXT_LOOKS).map(([k, l]) => `<button data-act="eLook" data-v="${k}" aria-pressed="${look === k}">${l}</button>`).join('')}</div>
    ${sel ? ovControls(sel) : swRow('eColor', ed.color || '#ffffff', 'eColorAny')}
    <p class="small muted">${sel ? 'Drag it on the picture. Pinch to size and turn it.' : 'Drag text on the picture to move it. Tap one to change it.'} Baloo also writes Hindi, Tamil, Telugu and more.</p>`;
}
function stickerPanel(it) {
  const ed = edS(), tab = ed.stab || 'drawn', sel = ovSel(), w = stampWords(it, S.project);
  return `${sel ? ovControls(sel) : ''}<button class="btn sm vcutb" data-act="eAddCut">${TLI.pip}Turn a photo into a sticker</button>
  <div class="chips colchips">${[['drawn', 'Drawn'], ['stamps', 'Trip stamps'], ['emoji', 'Emoji'], ['shapes', 'Shapes']].map(([k, l]) => `<button data-act="eSTab" data-v="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>
  ${tab === 'shapes' ? `<div class="stk">${Object.keys(STICKERS).map(k => `<button data-act="eSticker" data-k="${k}" aria-label="${k}"><svg viewBox="0 0 24 24" width="36" height="36"><path d="${STICKERS[k]}" fill="currentColor" fill-rule="evenodd"/></svg></button>`).join('')}</div>${sel ? '' : swRow('eColor', ed.color || '#ff6a4d', 'eColorAny')}`
    : tab === 'emoji' ? Object.entries(VSTK).map(([g, l]) => `<p class="small muted stkh">${esc(g)}</p><div class="chips stk2 colchips">${l.map(k => `<button data-act="eEmoji" data-v="${k}" aria-label="Add ${k}">${k}</button>`).join('')}</div>`).join('')
    : tab === 'stamps' ? `<div class="row"><input type="text" id="stTxt" maxlength="28" value="${esc(w.text)}" style="flex:1;min-width:0" aria-label="Place on the stamp"><input type="text" id="stSub" maxlength="20" value="${esc(w.sub)}" style="width:110px" aria-label="Date on the stamp"></div><div class="styles">${Object.entries(STAMPS).map(([k, l]) => `<button data-act="eStamp" data-k="${k}"><canvas data-stamp="${k}" width="120" height="120"></canvas><span>${l}</span></button>`).join('')}</div>`
    : VART_GROUPS.map(g => `<p class="small muted stkh">${g}</p><div class="vart" role="group" aria-label="${g}">${Object.entries(VART).filter(([, a]) => a[1] === g).map(([k, a]) => `<button data-act="eArtStk" data-v="${k}"><canvas width="168" height="168" data-oart="${k}" aria-hidden="true"></canvas><em>${a[0]}</em></button>`).join('')}</div>`).join('')}`;
}
function drawPanel() {
  const ed = edS(), e = edIt().edit, pen = ed.pen || 'pen';
  return `<div class="chips colchips">${Object.entries(PENS).map(([k, l]) => `<button data-act="ePen" data-v="${k}" aria-pressed="${pen === k}">${l}</button>`).join('')}</div>
    ${swRow('eDColor', ed.dcolor || '#ffffff', 'eDAny')}
    ${ovSld('pen', 'Thickness', ed.pw ?? 0.012, 0.003, 0.05, 0.001, Math.round((ed.pw ?? 0.012) * 1000))}
    ${e.draw.length ? '<div class="row"><button class="btn sm" data-act="eDrawUndo">Undo last line</button><button class="btn sm ghost" data-act="eDrawClear">Clear drawing</button></div>' : '<p class="small muted">Draw with your finger on the picture.</p>'}`;
}
/* the small pictures in the Stickers and Effects panels */
function ovThumbs() {
  const it = edIt(); if (!it) return;
  for (const cv of $$('canvas[data-oart]')) { const k = cv.dataset.oart, a = VART[k], x = cv.getContext('2d'), W = cv.width, z = vArtSize(k); x.clearRect(0, 0, W, W); x.save(); x.translate(W / 2, W / 2 - z.dy); vArtDraw(x, { art: k, text: a[2], ...(a[4] || {}) }, ART_T[k] || 1.2, 5, z.u); x.restore(); }
  const w = stampWords(it, S.project); for (const c of $$('canvas[data-stamp]')) { const x = c.getContext('2d'); x.fillStyle = '#3a4a57'; x.fillRect(0, 0, 120, 120); x.save(); x.translate(60, 60); drawStamp(x, { kind: c.dataset.stamp, text: w.text, sub: w.sub, color: c.dataset.stamp === 'pin' ? '#ff6a4d' : '#ffd23f' }, 100); x.restore(); }
  if (!ovThumbs.f && $('canvas[data-oart=crew]')) { ovThumbs.f = 1; ttlFonts([{ font: 'poster' }]).then(() => { delete VART_SIZE.crew; ovThumbs(); }); }
}

/* ----- adding and changing ----- */
function ovAdd(o) { const ed = edS(), e = edIt().edit; pushUndo(); e.over.push(o); ed.sel = e.over.length - 1; prepOver(e.over).then(() => editChanged(true)); }
const ovSet = (fn, full) => { const o = ovSel(); if (!o) return; pushUndo(); fn(o); editChanged(full); };
A.ePen = d => { edS().pen = d.v; refreshPanel(); };
A.eDColor = d => { edS().dcolor = d.c; refreshPanel(); };
A.eDAny = (d, el) => { edS().dcolor = el.value; el.parentElement.style.background = el.value; $$('[data-act=eDColor]').forEach(b => b.setAttribute('aria-pressed', 'false')); };
A.eDrawUndo = () => { const e = edIt().edit; if (!e.draw.length) return; pushUndo(); e.draw.pop(); editChanged(true); };
A.eDrawClear = () => { const e = edIt().edit; pushUndo(); e.draw.length = 0; editChanged(true); };
A.eSTab = d => { edS().stab = d.v; refreshPanel(); };
A.eEmoji = d => ovAdd({ type: 'emoji', kind: d.v, x: 0.5, y: 0.5, s: 0.14 });
A.eSticker = d => ovAdd({ type: 'sticker', kind: d.k, x: 0.5, y: 0.5, s: 0.16, color: edS().color || '#ff6a4d' });
A.eArtStk = d => { const a = VART[d.v]; ovAdd({ type: 'art', kind: d.v, text: a[2], x: 0.5, y: a[1] === 'Places' ? 0.24 : 0.4, s: 0.4 }); };
A.eStamp = d => { const w = stampWords(edIt(), S.project), ed = edS(); ovAdd({ type: 'stamp', kind: d.k, text: ($('#stTxt')?.value || w.text).trim() || w.text, sub: ($('#stSub')?.value ?? w.sub).trim(), x: 0.5, y: d.k === 'pin' ? 0.88 : 0.5, s: d.k === 'pin' ? 0.42 : 0.34, color: ed.color && ed.color !== '#111111' ? ed.color : d.k === 'pin' ? '#ff6a4d' : '#ffffff' }); };
A.eAddText = () => {
  const ed = edS(), t = $('#txIn').value.trim(); if (!t) return toast('Type some text first'); const sel = ovSel();
  if (sel?.type === 'text') { pushUndo(); sel.text = t; prepOver([sel]).then(() => editChanged(true)); } else ovAdd({ type: 'text', text: t, x: 0.5, y: S.view === 'collage' ? 0.5 : 0.82, s: 0.08, color: ed.color || '#ffffff', font: ed.font || 'bold', st: ed.look || 'plain' });
};
A.eLook = d => { edS().look = d.v; if (ovSel()?.type === 'text') ovSet(o => { o.st = d.v; delete o.bg; }); $$('[data-act=eLook]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === d.v)); };
A.eFont = d => { edS().font = d.f; const o = ovSel(); if (o?.type === 'text') { pushUndo(); o.font = d.f; prepOver([o]).then(() => editChanged()); } $$('[data-act=eFont]').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === d.f)); };
A.eColor = d => { edS().color = d.c; ovSet(o => { o.color = d.c; }); $$('[data-act=eColor]').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === d.c)); const x = $('.phsw .swx'); if (x) { x.style.background = ''; x.setAttribute('aria-pressed', 'false'); } };
/* a slider or the colour box moves many times: one undo step for the whole move */
const ovSlide = (el, fn) => { const ed = edS(); if (!ed.sliding) { pushUndo(); ed.sliding = true; el.addEventListener('change', () => { ed.sliding = false; saveProject(); if (S.view === 'collage') colMark(); }, { once: true }); } fn(); renderEdit(); };
A.eColorAny = (d, el) => { edS().color = el.value; el.parentElement.style.background = el.value; $$('[data-act=eColor]').forEach(b => b.setAttribute('aria-pressed', 'false')); const o = ovSel(); if (o) ovSlide(el, () => { o.color = el.value; }); };
A.eArtTxt = (d, el) => { const o = ovSel(); if (o) ovSlide(el, () => { o.text = el.value; }); };
A.eOv = (d, el) => {
  const v = +el.value, lab = el.closest('.sld').querySelector('b'); if (d.k === 'pen') { edS().pw = v; lab.textContent = Math.round(v * 1000); return; }
  const o = ovSel(); if (!o) return; ovSlide(el, () => { if (d.k === 'over.s') { o.s = v; lab.textContent = Math.round(v * 100); } else { o.rot = v; lab.textContent = v + '°'; } });
};
A.eDelOver = () => { const ed = edS(), e = edIt().edit; if (!ovSel()) return; pushUndo(); e.over.splice(ed.sel, 1); ed.sel = -1; editChanged(true); };
A.eDupOver = () => { const o = ovSel(); if (o) ovAdd({ ...o, x: Math.min(0.95, o.x + 0.06), y: Math.min(0.95, o.y + 0.06) }); };
A.eTopOver = () => { const ed = edS(), e = edIt().edit, o = ovSel(); if (!o) return; pushUndo(); e.over.splice(ed.sel, 1); e.over.push(o); ed.sel = e.over.length - 1; editChanged(true); };
A.eAddCut = () => pickFile('image/*,.heic,.heif', async f => { const P = S.project, v = S.view, c = await vCutDialog(f); if (!c || S.project !== P || S.view !== v) return; const id = uid(); CUTS.set(id, c); await DB.put('blobs', cutKey(id), await toBlob(c, 'image/png')); ovAdd({ type: 'cut', src: id, x: 0.5, y: 0.5, s: 0.45 }); });
/* text or a sticker behind the person: needs to know where the people are (the Background tool's own mask) */
async function ovMask(it) {
  if (it.edit.bg?.mask) return true; const bz = $('#busy'); bz.hidden = false; bz.textContent = MP ? 'Finding the person…' : 'Loading the on-device model…'; let ok = false;
  try { const bmp = await decodeImage(await getSource(it)), src = scaled(bmp, 2048); bmp.close?.(); applyGeo(src, it.edit.geo); const r = await buildSubjectMask(src, { people: true, taps: [] }); if (r.cover > 0.005) { await saveMask(it, r.canvas); it.edit.bg.mask = Date.now(); ok = true; } else toast('No people found in this photo'); } catch (e) { console.warn(e); toast('The people finder couldn’t load. Check your connection.'); }
  bz.textContent = 'Working…'; bz.hidden = true; return ok;
}
A.eBehind = async (d, el) => { const it = edIt(), o = ovSel(); if (!o) return; const on = el.checked; if (on && !await ovMask(it)) { el.checked = false; return; } pushUndo(); if (on) o.beh = true; else delete o.beh; editChanged(); };

/* ----- fingers on the picture: move, pinch to size and turn, draw. Points are 0-1 across the picture ----- */
const OVH = { pts: new Map(), d: null };
function ovHit(boxes, over, u, v, W, H) { // the one on top first
  for (let i = over.length - 1; i >= 0; i--) { const b = boxes?.[i]; if (!b) continue; const a = -(over[i].rot || 0) * Math.PI / 180, dx = u * W - b.x - b.w / 2, dy = v * H - b.y - b.h / 2, px = dx * Math.cos(a) - dy * Math.sin(a), py = dx * Math.sin(a) + dy * Math.cos(a), m = W * 0.02; if (Math.abs(px) <= b.w / 2 + m && Math.abs(py) <= b.h / 2 + m) return i; } return -1;
}
/* o: { boxes, W, H, line(s) shows the line being drawn, draw() redraws }. Returns true when the touch was for an overlay or a line */
function ovDown(id, u, v, o) {
  const ed = edS(), e = edIt().edit, r4 = n => Math.round(n * 1e4) / 1e4; OVH.pts.set(id, [u, v]);
  if (ed.tool === 'draw' && !ed.shut) { if (OVH.d) return true; pushUndo(); const s = { pts: [[r4(u), r4(v)]], w: ed.pw ?? 0.012, c: ed.dcolor || '#ffffff', pen: ed.pen || 'pen' }; e.draw.push(s); OVH.d = { mode: 'draw', id, s }; o.line(s); return true; }
  if (OVH.pts.size === 2 && OVH.d?.mode === 'move') { const q = e.over[ed.sel], [a, b] = [...OVH.pts.values()]; OVH.d = { mode: 'pinch', id: OVH.d.id, was: OVH.d.was, moved: true, o: q, s: q.s, rot: q.rot || 0, x: q.x, y: q.y, mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, len: Math.hypot((a[0] - b[0]) * o.W, (a[1] - b[1]) * o.H) || 1, ang: Math.atan2((b[1] - a[1]) * o.H, (b[0] - a[0]) * o.W) }; return true; }
  if (OVH.d) return true; const k = ovHit(o.boxes, e.over, u, v, o.W, o.H); if (k < 0) return false;
  const was = ed.sel; ed.sel = k; pushUndo(); OVH.d = { mode: 'move', id, was, u, v, x: e.over[k].x, y: e.over[k].y, o: e.over[k] }; if (was !== k) o.draw(); return true;
}
function ovMove(id, u, v, o) {
  if (!OVH.pts.has(id)) return false; OVH.pts.set(id, [u, v]); const d = OVH.d; if (!d) return false;
  if (d.mode === 'draw') { if (d.id !== id) return true; const q = d.s.pts[d.s.pts.length - 1]; if (Math.hypot(u - q[0], v - q[1]) > 0.002) { d.s.pts.push([Math.round(u * 1e4) / 1e4, Math.round(v * 1e4) / 1e4]); o.line(d.s); } return true; }
  if (d.mode === 'pinch') { if (OVH.pts.size < 2) return true; const [a, b] = [...OVH.pts.values()], len = Math.hypot((a[0] - b[0]) * o.W, (a[1] - b[1]) * o.H), ang = Math.atan2((b[1] - a[1]) * o.H, (b[0] - a[0]) * o.W);
    d.o.s = +clamp(d.s * len / d.len, 0.03, ovMax(d.o)).toFixed(4); let r = Math.round(d.rot + (ang - d.ang) * 180 / Math.PI); r = ((r + 540) % 360) - 180; d.o.rot = Math.abs(r) < 4 ? 0 : r; d.o.x = clamp(d.x + (a[0] + b[0]) / 2 - d.mx, 0, 1); d.o.y = clamp(d.y + (a[1] + b[1]) / 2 - d.my, 0, 1); o.draw(); return true; }
  if (d.id !== id) return true; if (!d.moved && Math.hypot((u - d.u) * o.W, (v - d.v) * o.H) < o.W * 0.008) return true; d.moved = true; d.o.x = clamp(d.x + u - d.u, 0, 1); d.o.y = clamp(d.y + v - d.v, 0, 1); o.draw(); return true;
}
function ovUp(id, o) {
  if (!OVH.pts.has(id)) return false; OVH.pts.delete(id); const d = OVH.d; if (!d) return false; if (d.mode === 'pinch' && OVH.pts.size) return true; if (d.mode === 'draw' && d.id !== id) return true; OVH.d = null; OVH.pts.clear();
  const ed = edS(); saveProject();
  if (d.mode === 'draw') { renderEdit(); if (edIt().edit.draw.length === 1) refreshPanel(); if (S.view === 'collage') colMark(); phUndoBtn(); return true; }
  const want = d.o.type === 'text' ? 'text' : 'stickers'; if (!d.moved && S.edit && S.view === 'edit') S.edit.undo.pop();
  if (ed.tool !== want || ed.shut || ed.sel !== d.was) { ed.tool = want; ed.shut = false; if (S.view === 'collage') S.colSel = -1; phView(); } else { refreshPanel(); if (S.view === 'collage') colMark(); } return true;
}
const phUndoBtn = () => { const b = $('.phx [data-act=editUndo],.phx [data-act=colUndo]'); if (b) b.disabled = !edS()?.undo.length; };
/* the dashed box around the picked one */
function ovFrame(x, b, rot, W) { if (!b) return; x.save(); x.translate(b.x + b.w / 2, b.y + b.h / 2); x.rotate((rot || 0) * Math.PI / 180); x.setLineDash([W / 120, W / 160]); x.lineWidth = Math.max(2, W / 420); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = W / 300; x.strokeStyle = '#fff'; const m = W / 200; x.strokeRect(-b.w / 2 - m, -b.h / 2 - m, b.w + m * 2, b.h + m * 2); x.restore(); }

/* ----- from one tool to another ----- */
/* opens a picture (a print, a photo dump, an AI avatar) in the photo editor, as a photo of its own */
async function openInPhotoEditor(blob, name) {
  const P = newProject(); P.kind = 'photos'; P.title = 'Photo edits'; P.settings.enhance = false; S.project = P; S.thumbs.clear(); S.orig.clear(); S.files.clear(); S.out = { reel: null, photos: null }; await saveProject(true);
  await addFiles([new File([blob], name, { type: blob.type || 'image/jpeg', lastModified: Date.now() })]); go('photos'); const id = P.items[0]?.id, t0 = Date.now();
  while (id && itemById(id)?.status !== 'done') { if (S.project !== P || Date.now() - t0 > 60e3 || itemById(id)?.status === 'error') return; await sleep(150); } if (S.project === P) A.edit({ id });
}
