/* ---------- editor screen ---------- */
const TOOLS = [['auto', 'Auto', 0], ['adjust', 'Adjust', 0], ['style', 'Styles', 0], ['portrait', 'Portrait', 1], ['restore', 'Restore', 1], ['remove', 'Remove', 1], ['text', 'Text', 1], ['stickers', 'Stickers', 1], ['size', 'Upscale', 1], ['ai', 'AI magic', 2]];
const PBADGE = '<span class="pb">Premium</span>';
A.edit = d => { closeSheet(); S.edit = { id: d.id, tool: 'auto', sel: -1, undo: [] }; go('edit'); };
function viewEdit() {
  const P = S.project, it = itemById(S.edit?.id); if (!it) return go('review');
  if (!it.edit) it.edit = defEdit();
  const ed = S.edit, e = it.edit, used = premiumUsed(e);
  main.innerHTML = `<section class="band edit"><div class="wrap">
   <div class="row" style="justify-content:space-between;margin-bottom:10px"><button class="btn sm" data-act="editDone">← Done</button><strong>Edit photo</strong><div class="row"><button class="btn sm ghost" data-act="editUndo" ${ed.undo.length ? '' : 'disabled'}>Undo</button><button class="btn sm ghost" data-act="editReset">Reset</button></div></div>
   <div class="estage"><div class="stage" id="stage"><canvas id="ec"></canvas><canvas id="em"></canvas><div class="busy" id="busy" hidden>Working…</div></div>
    <div class="eside">
     <div class="row" style="justify-content:space-between"><button class="btn sm" id="cmpBtn">Hold to compare</button><span class="small muted">Edits apply to a copy. The original stays untouched.</span></div>
     ${used.length && !isPremium() ? `<p class="note warn small">Preview only: ${esc(used.map(k => PREMIUM_LABELS[k]).join(', '))} ${used.length > 1 ? 'are' : 'is'} Premium. <button class="btn sm" data-act="plans">See Premium</button></p>` : ''}
     <div class="tools" role="tablist">${TOOLS.map(([k, l, p]) => `<button role="tab" data-act="tool" data-t="${k}" aria-selected="${ed.tool === k}">${l}${p === 1 && !isPremium() ? '<i>★</i>' : p === 2 && !aiReady() ? '<i>AI</i>' : ''}</button>`).join('')}</div>
     <div class="tpanel">${toolPanel(it, e)}</div>
    </div></div>
  </div></section>`;
  setupStage(it);
}
const sl = (k, label, v, min, max, step, prem) => `<label class="sld"><span>${label}${prem && !isPremium() ? ' <i class="pbi">★</i>' : ''}<b>${Math.round(v * 100)}</b></span><input type="range" data-inp="esl" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
function toolPanel(it, e) {
  const t = S.edit.tool, P = S.project;
  if (t === 'auto') return `<p>One tap fixes exposure, white balance and colour, then adds local contrast. Skin tones are protected.</p>
    <button class="btn ${e.auto ? 'teal' : 'primary'} big" data-act="eAuto">${e.auto ? '✓ Enhanced · tap to undo' : 'Enhance photo'}</button>
    <label class="sw"><input type="checkbox" data-chg="enh" data-id="${it.id}" ${it.enhOff ? '' : 'checked'}> Basic auto-fix for this photo (on by default for the album)</label>`;
  if (t === 'adjust') return `${sl('adj.exp', 'Exposure', e.adj.exp, -1.5, 1.5, 0.05)}${sl('adj.con', 'Contrast', e.adj.con, -0.5, 0.6, 0.02)}${sl('adj.sat', 'Saturation', e.adj.sat, -1, 0.8, 0.02)}
    ${sl('adj.hi', 'Highlights', e.adj.hi, -1, 1, 0.02, 1)}${sl('adj.sh', 'Shadows', e.adj.sh, -1, 1, 0.02, 1)}${sl('adj.temp', 'Temperature', e.adj.temp, -1, 1, 0.02, 1)}${sl('adj.tint', 'Tint', e.adj.tint, -1, 1, 0.02, 1)}${sl('adj.vib', 'Vibrance', e.adj.vib, -0.5, 1, 0.02, 1)}`;
  if (t === 'style') return `<div class="styles">${Object.entries(STYLES_P).map(([k, s]) => `<button data-act="eStyle" data-s="${k}" aria-pressed="${e.style === k}"><canvas data-style="${k}" width="120" height="120"></canvas><span>${s.name}${!FREE_STYLES.includes(k) && !isPremium() ? ' ★' : ''}</span></button>`).join('')}</div>${e.style !== 'none' ? sl('styleAmt', 'Strength', e.styleAmt, 0, 1, 0.05) : ''}`;
  if (t === 'portrait') return `<p class="small muted">Works on skin-coloured areas, keeping eyes, hair and edges sharp.</p>${sl('retouch.smooth', 'Smooth skin', e.retouch.smooth, 0, 1, 0.05)}${sl('retouch.glow', 'Warm glow', e.retouch.glow, 0, 1, 0.05)}`;
  if (t === 'restore') return `<p>For scanned prints and old photos: removes dust and scratches, repairs faded colour and casts, and reduces grain.</p><label class="sw"><input type="checkbox" data-chg="eRestore" ${e.restore.on ? 'checked' : ''}> Restore this photo</label>${e.restore.on ? sl('restore.str', 'Strength', e.restore.str, 0.2, 1, 0.05) : ''}`;
  if (t === 'remove') return `<p>Brush over a small object, person in the background, or blemish, then tap Remove. Works best on simple backgrounds like sky, sand, water or walls.</p>
    ${sl('brush', 'Brush size', S.edit.brush ?? 0.03, 0.008, 0.12, 0.002)}
    <div class="row"><button class="btn primary" data-act="eHeal" ${S.edit.stroke?.length ? '' : 'disabled'} id="healBtn">Remove marked area</button><button class="btn" data-act="eClearMask">Clear brush</button></div>
    <p class="small muted">${plural(e.heal.length, 'removal')} applied.</p>
    ${aiReady() ? `<button class="btn teal" data-act="aiRemove" ${S.edit.stroke?.length ? '' : 'disabled'}>Remove with AI (cloud, 1 credit)</button>` : '<p class="small muted">Removal on this device works best on small and medium objects. Large objects or busy scenes look best with Remove with AI, part of Premium AI.</p>'}`;
  if (t === 'text' || t === 'stickers') {
    const sel = e.over[S.edit.sel];
    const colors = ['#ffffff', '#111111', '#ff6a4d', '#ffd23f', '#3ec1d3', '#7bd389'];
    return `${t === 'text' ? `<div class="row"><input type="text" id="txIn" placeholder="Type a caption" value="${sel?.type === 'text' ? esc(sel.text) : ''}" style="flex:1"><button class="btn primary" data-act="eAddText">${sel?.type === 'text' ? 'Update' : 'Add text'}</button></div>
      <div class="seg3" style="margin:8px 0">${Object.keys(FONTS).map(f => `<button data-act="eFont" data-f="${f}" aria-pressed="${(sel?.font || S.edit.font || 'bold') === f}">${{ bold: 'Bold', serif: 'Classic', script: 'Script' }[f]}</button>`).join('')}</div>
      <label class="sw"><input type="checkbox" data-chg="eBg" ${sel?.bg ? 'checked' : ''}> Dark label behind text</label>`
      : `<div class="stk">${Object.keys(STICKERS).map(k => `<button data-act="eSticker" data-k="${k}" aria-label="${k}"><svg viewBox="0 0 24 24" width="36" height="36"><path d="${STICKERS[k]}" fill="currentColor" fill-rule="evenodd"/></svg></button>`).join('')}</div>`}
     <div class="row" style="margin:8px 0">${colors.map(c => `<button class="sw8" data-act="eColor" data-c="${c}" style="background:${c}" aria-label="Colour ${c}"></button>`).join('')}</div>
     ${sel ? `${sl('over.s', 'Size', sel.s, 0.03, 0.4, 0.005)}<button class="btn sm danger" data-act="eDelOver">Delete selected</button>` : ''}
     <p class="small muted">Drag on the photo to move ${sel ? 'the selected item' : 'an item'}. Tap one to select it.</p>`;
  }
  if (t === 'ai') {
    if (!aiReady()) return `<p>Premium AI uses a cloud model for edits a phone can’t do well: replacing backgrounds, removing or replacing large objects, expanding the frame and restoring damaged faces. Every use asks you first, and only that one photo is sent, with location removed.</p>${payMode() && S.pay.plans?.ai ? '<button class="btn primary" data-act="plans">Get Premium AI</button>' : '<p class="note small">Premium AI is coming soon.</p>'}`;
    return `<p class="small muted">${S.ent.credits} AI credits left this month. Each edit uses 1 and asks before sending the photo.</p>
      <label class="small muted">New background<input type="text" id="aiPrompt" placeholder="e.g. a sunset beach"></label><button class="btn teal" data-act="aiBg">Replace background</button>
      <div class="row"><button class="btn" data-act="aiExpand">Expand the frame</button><button class="btn" data-act="aiRestore">Restore faces and damage</button></div>
      <p class="small muted">To remove or replace a large object, brush it in the Remove tab and choose Remove with AI.</p>
      ${it.aiLayer ? '<button class="btn sm danger" data-act="aiUndo">Undo AI edits (back to the original)</button>' : ''}`;
  }
  if (t === 'size') {
    const W = it.w, Hh = it.h; return `<p>Enlarge for prints or crops, with detail-preserving resampling and sharpening. (This is not generative upscaling; that comes with Premium AI.)</p>
    <div class="seg3">${[1, 2, 4].map(s => `<button data-act="eScale" data-s="${s}" aria-pressed="${e.up.scale === s}">${s === 1 ? 'Original' : s + '×'}</button>`).join('')}</div>
    <p class="small muted">Output up to ${Math.round(Math.min(W * e.up.scale, Math.sqrt(16e6 * W / Hh)))} × ${Math.round(Math.min(Hh * e.up.scale, Math.sqrt(16e6 * Hh / W)))} px (capped at 16 megapixels so phones can handle it)</p>${sl('up.sharp', 'Sharpen', e.up.sharp, 0, 1, 0.05)}`;
  }
  return '';
}
async function setupStage(it) {
  const ed = S.edit, P = S.project, ec = $('#ec'), em = $('#em');
  if (!ed.base || ed.baseId !== it.id) { $('#busy').hidden = false; const bmp = await decodeImage(await getSource(it)); ed.base = scaled(bmp, 1400); ed.baseId = it.id; if (bmp.close) bmp.close(); }
  ec.width = em.width = ed.base.width; ec.height = em.height = ed.base.height;
  renderEdit(); paintStyleThumbs(it);
  const cmp = $('#cmpBtn'); const showO = () => ec.getContext('2d').drawImage(ed.base, 0, 0); cmp.onpointerdown = showO; cmp.onpointerup = cmp.onpointerleave = () => renderEdit(); cmp.onkeydown = e => { if (e.key === ' ') showO(); }; cmp.onkeyup = () => renderEdit();
  let drag = null;
  const pos = e => { const b = em.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
  em.onpointerdown = e => {
    em.setPointerCapture(e.pointerId); const [u, v] = pos(e);
    if (ed.tool === 'remove') { ed.stroke = ed.stroke || []; ed.stroke.push({ pts: [[u, v]], r: ed.brush ?? 0.03 }); drag = { mode: 'paint' }; paintMask(); return; }
    if (ed.tool === 'text' || ed.tool === 'stickers') {
      const X = u * em.width, Y = v * em.height; const hit = (ed.boxes || []).findIndex(b => b && X >= b.x && X <= b.x + b.w && Y >= b.y && Y <= b.y + b.h);
      if (hit !== ed.sel) { ed.sel = hit; refreshPanel(); renderEdit(); }
      if (hit >= 0) { pushUndo(); drag = { mode: 'move', u, v, o: { ...it.edit.over[hit] } }; }
    }
  };
  em.onpointermove = e => {
    if (!drag) return; const [u, v] = pos(e);
    if (drag.mode === 'paint') { ed.stroke[ed.stroke.length - 1].pts.push([u, v]); paintMask(); }
    else { const o = it.edit.over[ed.sel]; o.x = clamp(drag.o.x + u - drag.u, 0, 1); o.y = clamp(drag.o.y + v - drag.v, 0, 1); renderEdit(); }
  };
  em.onpointerup = () => { if (drag?.mode === 'paint') { const b = $('#healBtn'); if (b) b.disabled = false; } drag = null; saveProject(); };
  em.style.cursor = ed.tool === 'remove' ? 'crosshair' : (ed.tool === 'text' || ed.tool === 'stickers') ? 'move' : 'default';
}
function paintMask() {
  const em = $('#em'), x = em.getContext('2d'), W = em.width, Hh = em.height, S0 = Math.max(W, Hh); x.clearRect(0, 0, W, Hh);
  x.strokeStyle = x.fillStyle = 'rgba(255,106,77,.55)'; x.lineCap = x.lineJoin = 'round';
  for (const s of S.edit.stroke || []) { x.lineWidth = s.r * S0 * 2; x.beginPath(); s.pts.forEach(([u, v], i) => i ? x.lineTo(u * W, v * Hh) : x.moveTo(u * W, v * Hh)); if (s.pts.length === 1) { x.arc(s.pts[0][0] * W, s.pts[0][1] * Hh, s.r * S0, 0, 7); x.fill(); } else x.stroke(); }
}
/* rough share of the photo covered by brush strokes (bounding box of each stroke), to suggest the AI version for big areas */
function markedShare(strokes) { let a = 0; for (const s of strokes) { let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (const [u, v] of s.pts) { x0 = Math.min(x0, u); y0 = Math.min(y0, v); x1 = Math.max(x1, u); y1 = Math.max(y1, v); } a += (x1 - x0 + 2 * s.r) * (y1 - y0 + 2 * s.r); } return a; }
let edRaf = 0;
function renderEdit() {
  cancelAnimationFrame(edRaf); edRaf = requestAnimationFrame(() => {
    const ed = S.edit, it = itemById(ed?.id), ec = $('#ec'); if (!it || !ec || !ed.base) return;
    const c = canvasOf(ed.base.width, ed.base.height); c.getContext('2d').drawImage(ed.base, 0, 0);
    ed.boxes = []; editPipeline(c, it, S.project, { boxes: ed.boxes });
    const x = ec.getContext('2d'); x.drawImage(c, 0, 0);
    if (ed.sel >= 0 && ed.boxes[ed.sel] && (ed.tool === 'text' || ed.tool === 'stickers')) { const b = ed.boxes[ed.sel]; x.save(); x.setLineDash([10, 8]); x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12); x.restore(); }
    const bz = $('#busy'); if (bz) bz.hidden = true;
  });
}
function paintStyleThumbs(it) {
  const ed = S.edit; for (const c of $$('canvas[data-style]')) { const x = c.getContext('2d'); const r = cropRect(ed.base.width, ed.base.height, 1, { fx: it.m.fx, fy: it.m.fy }); x.drawImage(ed.base, r.x, r.y, r.w, r.h, 0, 0, 120, 120); colorPass(c, defEdit().adj, STYLES_P[c.dataset.style], 1); }
}
function refreshPanel() { const it = itemById(S.edit.id); const p = $('.tpanel'); if (p) { p.innerHTML = toolPanel(it, it.edit); if (S.edit.tool === 'style') paintStyleThumbs(it); } }
function pushUndo() { const it = itemById(S.edit.id); S.edit.undo.push(JSON.stringify(it.edit)); if (S.edit.undo.length > 40) S.edit.undo.shift(); }
function editChanged(full) { saveProject(); if (full) viewEdit(); else renderEdit(); }
A.tool = d => { S.edit.tool = d.t; S.edit.sel = -1; S.edit.stroke = null; viewEdit(); };
A.eAuto = () => { const e = itemById(S.edit.id).edit; pushUndo(); e.auto = !e.auto; editChanged(true); };
A.esl = (d, el) => {
  const it = itemById(S.edit.id), e = it.edit, v = +el.value; const lab = el.closest('.sld')?.querySelector('b'); if (lab) lab.textContent = Math.round(v * 100);
  if (d.k === 'brush') { S.edit.brush = v; return; }
  if (!S.edit.sliding) { pushUndo(); S.edit.sliding = true; el.addEventListener('change', () => { S.edit.sliding = false; viewEdit(); }, { once: true }); }
  if (d.k === 'over.s') { const o = e.over[S.edit.sel]; if (o) o.s = v; }
  else { const [a, b] = d.k.split('.'); if (b) e[a][b] = v; else e[a] = v; }
  saveProject(); renderEdit();
};
A.eStyle = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.style = d.s; e.styleAmt = 1; editChanged(true); };
A.eRestore = (d, el) => { const e = itemById(S.edit.id).edit; pushUndo(); e.restore.on = el.checked; $('#busy').hidden = false; setTimeout(() => editChanged(true), 30); };
A.eClearMask = () => { S.edit.stroke = null; paintMask(); refreshPanel(); };
A.eHeal = () => { const e = itemById(S.edit.id).edit; if (!S.edit.stroke?.length) return; pushUndo(); const big = markedShare(S.edit.stroke) > 0.06; e.heal.push(...S.edit.stroke.map(s => ({ r: s.r, pts: s.pts.filter((p, i) => i % 2 === 0 || i === s.pts.length - 1).map(([u, v]) => [Math.round(u * 1e4) / 1e4, Math.round(v * 1e4) / 1e4]) }))); S.edit.stroke = null; $('#busy').hidden = false; setTimeout(() => { paintMask(); editChanged(true); if (big) toast(aiReady() ? 'Big area: if it doesn’t look right, undo and try Remove with AI' : 'Big areas and busy scenes look best with Remove with AI, part of Premium AI'); }, 30); };
A.eAddText = () => {
  const e = itemById(S.edit.id).edit, t = $('#txIn').value.trim(); if (!t) return toast('Type some text first'); pushUndo();
  const sel = e.over[S.edit.sel]; if (sel?.type === 'text') sel.text = t; else { e.over.push({ type: 'text', text: t, x: 0.5, y: 0.82, s: 0.08, color: S.edit.color || '#ffffff', font: S.edit.font || 'bold', bg: false }); S.edit.sel = e.over.length - 1; }
  editChanged(true);
};
A.eSticker = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.over.push({ type: 'sticker', kind: d.k, x: 0.5, y: 0.5, s: 0.16, color: S.edit.color || '#ff6a4d' }); S.edit.sel = e.over.length - 1; editChanged(true); };
A.eColor = d => { const e = itemById(S.edit.id).edit; S.edit.color = d.c; const o = e.over[S.edit.sel]; if (o) { pushUndo(); o.color = d.c; editChanged(); } };
A.eFont = d => { const e = itemById(S.edit.id).edit; S.edit.font = d.f; const o = e.over[S.edit.sel]; if (o?.type === 'text') { pushUndo(); o.font = d.f; renderEdit(); saveProject(); } $$('[data-act=eFont]').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === d.f)); };
A.eBg = (d, el) => { const o = itemById(S.edit.id).edit.over[S.edit.sel]; if (o) { pushUndo(); o.bg = el.checked; editChanged(); } };
A.eDelOver = () => { const e = itemById(S.edit.id).edit; pushUndo(); e.over.splice(S.edit.sel, 1); S.edit.sel = -1; editChanged(true); };
A.eScale = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.up.scale = +d.s; editChanged(true); };
A.editUndo = () => { const it = itemById(S.edit.id), u = S.edit.undo.pop(); if (u) { it.edit = JSON.parse(u); S.edit.sel = -1; editChanged(true); } };
A.editReset = () => { const it = itemById(S.edit.id); pushUndo(); it.edit = defEdit(); S.edit.sel = -1; S.edit.stroke = null; editChanged(true); };
A.editDone = async () => {
  const P = S.project, it = itemById(S.edit.id); const e = it.edit;
  if (e && JSON.stringify(e) === JSON.stringify(defEdit())) delete it.edit;
  const key = P.id + ':' + it.id + ':e';
  if (it.edit) { const b = await editedThumb(P, it); await DB.put('thumbs', key, b).catch(() => { }); if (!S.orig.has(it.id)) S.orig.set(it.id, S.thumbs.get(it.id)); else if (S.thumbs.get(it.id) !== S.orig.get(it.id)) URL.revokeObjectURL(S.thumbs.get(it.id)); S.thumbs.set(it.id, URL.createObjectURL(b)); }
  else { await DB.del('thumbs', key).catch(() => { }); if (S.orig.has(it.id)) S.thumbs.set(it.id, S.orig.get(it.id)); }
  S.out.photos = null; P.reelStale = P.reelStale || false; saveProject(true);
  const id = it.id; S.edit = null; go('review'); openSheet(id);
};

/* ---------- plans and paywall ---------- */
const PRICE = { month: '$2.99', year: '$19.99', trip: '$4.99', ai: '$5.99' }; // approved Dec 2026; Premium AI includes 100 credits a month
A.plans = () => { closeSheet(); $('#dlg').hidden = true; S.backTo = S.view === 'plans' ? S.backTo : S.view; go('plans'); };
function viewPlans() {
  const prem = isPremium();
  const row = (label, f, p, a) => `<tr><td>${label}</td><td>${f}</td><td>${p}</td><td>${a}</td></tr>`;
  const y = '✓', n = '—';
  main.innerHTML = `<section class="band"><div class="wrap" style="max-width:980px">
   <button class="btn sm" data-act="go" data-v="${S.backTo && S.backTo !== 'plans' ? S.backTo : (S.project ? 'review' : 'home')}">← Back</button>
   <h1 style="margin-top:12px">TripEdit Premium</h1>
   <p class="muted">Everything in Free and Premium runs on your device, so your photos stay private. ${prem ? '<strong>Premium is active on this device.</strong>' : ''}</p>
   <div class="plans">
    <div class="card"><h2>Free</h2><p class="price">$0</p><p class="small muted">Album, carousel and highlight reel, one-tap enhance, basic adjustments, 4 styles, crops and MP4/JPEG export.</p></div>
    <div class="card hl"><h2>Premium</h2><p class="price">${PRICE.month}<small>/month</small></p><p class="small">or ${PRICE.year}/year · or ${PRICE.trip} for a single trip</p><p class="small muted">Adds pro colour, all styles, portrait retouch, restoration, object and spot removal, text and stickers, upscale and sharpen.</p>
     ${payMode() ? (prem ? '<button class="btn" data-act="portal">Manage or cancel your plan</button>' : `<div class="row">${S.pay.plans.month ? `<button class="btn primary" data-act="buy" data-plan="month">${PRICE.month}/month</button>` : ''}${S.pay.plans.year ? `<button class="btn primary" data-act="buy" data-plan="year">${PRICE.year}/year</button>` : ''}${S.pay.plans.trip ? `<button class="btn" data-act="buy" data-plan="trip">${PRICE.trip} one trip</button>` : ''}</div><p class="small muted">Secure checkout by Stripe. One trip = 30 days of Premium.</p>`)
      : prem ? '<button class="btn" data-act="unsub">Turn off Premium on this device</button>' : '<button class="btn primary big" data-act="unlock">Start Premium</button><p class="small muted">Test mode: payments aren’t connected here, so this unlocks Premium on this device for free.</p>'}</div>
    <div class="card"><h2>Premium AI</h2><p class="price">${payMode() && S.pay.plans?.ai ? `${PRICE.ai}<small>/month</small>` : 'Coming soon'}</p>${payMode() && S.pay.plans?.ai ? (S.ent?.ai ? `<p class="small">${S.ent.credits} credits left this month</p>` : `<button class="btn primary" data-act="buy" data-plan="ai">Get Premium AI</button>`) : ''}<p class="small muted">Cloud generative editing with monthly credits: replace or remove large objects, swap backgrounds, expand the frame, restore damaged faces, generative upscale. Each use asks before a photo leaves your device.</p></div>
   </div>
   <div class="scroll"><table class="cmpT"><thead><tr><th>Feature</th><th>Free</th><th>Premium</th><th>Premium AI</th></tr></thead><tbody>
    ${row('Curated album, carousel, highlight reel', y, y, y)}${row('One-click AI enhancer', y, y, y)}${row('Exposure, contrast, saturation', y, y, y)}${row('Highlights, shadows, white balance, vibrance', n, y, y)}
    ${row('Styles and looks', '4', '10', '10+')}${row('Portrait and face retouch', n, y, y)}${row('Photo restoration (dust, scratches, fading)', n, y, 'AI face restore')}
    ${row('Object and spot removal', n, 'Small objects', 'Any size')}${row('Text and stickers', n, y, y)}${row('Upscale and sharpen', n, '2× and 4×', 'Generative')}
    ${row('Background removal and replacement', n, n, y)}${row('Object replacement, expansion and additions', n, n, y)}
   </tbody></table></div>
  </div></section>`;
  const hd = $$('.cmpT th').map(t => t.textContent); $$('.cmpT tr').forEach(tr => [...tr.cells].forEach((c, i) => c.dataset.l = hd[i] || ''));
}
A.unlock = () => { try { localStorage.setItem('tripedit:plan', 'premium'); } catch (e) { S.premium = true; } toast('Premium unlocked on this device (test mode)'); go(S.backTo || 'review'); };
A.unsub = () => { try { localStorage.removeItem('tripedit:plan'); } catch (e) { S.premium = false; } toast('Premium turned off'); refresh(); };
function needsPaywall(ids) { if (isPremium()) return []; return ids.map(itemById).filter(i => i && premiumUsed(i.edit).length); }
function paywall(list) {
  return new Promise(res => {
    const d = dialog(`<h3>${plural(list.length, 'photo')} use${list.length === 1 ? 's' : ''} Premium edits</h3><p>${esc([...new Set(list.flatMap(i => premiumUsed(i.edit)))].map(k => PREMIUM_LABELS[k]).join(', '))}.</p>
      <div class="row"><button class="btn primary" id="pwBuy">Start Premium</button><button class="btn" id="pwFree">Export without them</button><button class="btn ghost" id="pwNo">Cancel</button></div>${payMode() ? '' : '<p class="small muted">Test mode: payments aren’t connected here.</p>'}`);
    const end = v => { d.hidden = true; res(v); };
    $('#pwBuy').onclick = () => { if (payMode()) { end(null); A.plans(); return; } try { localStorage.setItem('tripedit:plan', 'premium'); } catch (e) { S.premium = true; } end('premium'); };
    $('#pwFree').onclick = () => end('strip'); $('#pwNo').onclick = () => end(null);
  });
}
