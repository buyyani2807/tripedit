/* ---------- Reel Studio full-screen editor (CapCut-style layout) ----------
   After "Make my reel" the Studio opens a full-screen editor: the preview fills the top, a play bar with undo/redo sits under it,
   the timeline (white line in the middle) below that, and one row of big tools at the bottom.
   Nothing selected: the main tools (Edit, Audio, Text, Stickers, Overlay, Effects, Filters, Adjust, Captions, Format, Auto edit).
   A clip tapped: that clip's tools (Split, Speed, Volume…), with its trim bar right above them and ‹ to go back.
   A tool with settings opens as a panel in place of the tool row, with ✓ to close it, so the preview and timeline stay in view.
   ✕ goes back to the clips and settings page (the reel is kept); Export opens the export panel. */
const VEI = Object.fromEntries(Object.entries({
  x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
  more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
  cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', edit: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12"/>',
  audio: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>', addtext: '<path d="M4 6V4h12v2M10 4v14M7 18h6"/><path d="M19 14v6M16 17h6"/>',
  cc: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10.5 10.2a2.5 2.5 0 1 0 0 3.6M17.5 10.2a2.5 2.5 0 1 0 0 3.6"/>', hook: '<path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  auto: '<path d="M5 19L15 9"/><path d="M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 11l.7 1.3 1.3.7-1.3.7L19 15l-.7-1.3L17 13l1.3-.7z"/>', file: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/><path d="M10 17v-5l5-1v5"/>',
}).map(([k, d]) => [k, `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`]));
const VED_TITLE = { voice: 'Voiceover', sfx: 'Sound FX', stk: 'Stickers', draw: 'Draw', canvas: 'Format', tr: 'Transition', look: 'Filter', fx: 'Effects', kf: 'Zoom', vol: 'Volume', anim: 'Animation', adj: 'Adjust', nr: 'Remove noise', stab: 'Steady', crop: 'Crop', cut: 'Cutout', speed: 'Speed', music: 'Music', hook: 'Hook text', caps: 'Captions', edits: 'Auto edit', exp: 'Export' };
const VED_GLOBAL = ['voice', 'sfx', 'stk', 'draw', 'canvas', 'music', 'hook', 'caps', 'edits', 'exp']; // tools that aren't about one clip
function vEdBody(on) { document.body.classList.toggle('ved', !!on); }
const vEdFmt = () => { const p = VPRESET[V.opt.preset]; const shape = VSHAPES[V.opt.preset] || '9:16'; const q = V.quse; return `${shape} · ${vExpName(q?.k || 1, p)}${q?.fps > 30 ? ' · 60' : ''}`; };
function vEdHtml(pre, cw, ch) {
  const wide = pre.w > pre.h;
  return `<div class="vedtop"><button class="vedx" data-act="vEdClose" aria-label="Close the editor: back to clips and settings">${VEI.x}</button>
      <button class="vedfmt" id="vEdFmt" data-act="vTool" data-t="canvas" aria-label="Format: ${vEdFmt()}">${vEdFmt()}</button>
      <button class="btn primary vedexp" data-act="vExpOpen" id="vExpOpen">Export</button></div>
    <div class="vedpv"><div class="player ${wide ? 'wide' : ''}" style="aspect-ratio:${pre.w}/${pre.h}"><canvas id="vpv" width="${cw}" height="${ch}" aria-label="Reel preview"></canvas></div></div>
    <div class="vedctl"><span class="vedt"><b id="tlT">${fmtT(V.tlT || 0)}</b> / <span id="vEdTot">${fmtT(V.plan.total)}</span></span>
      <button class="vedplay" data-act="vPlay" id="vPlayBtn" aria-label="Play">${VEI.play}</button>
      <span class="vedr"><button data-act="vUndo" id="vUndoBtn" aria-label="Undo">${VEI.undo}</button><button data-act="vRedo" id="vRedoBtn" aria-label="Redo">${VEI.redo}</button><button data-act="vSnap" aria-label="Save the frame at the white line as a photo">${VEI.cam}</button></span></div>
    <div id="vtl"></div>`;
}
/* the preview keeps its shape inside the space left over (a wide 16:9 video on a desktop was taller than that space and
   covered the top bar); sized again whenever that space changes (panels, timeline, window) */
let vEdRO = null, vEdFitNow = () => { };
const VED_PH = matchMedia('(max-width:899px)'); // the phone layout: the video behind, tools floating over its right edge
function vEdFit() {
  const box = $('.vedpv'); if (!box) return;
  const fit = () => {
    const pl = box.querySelector('.player'); if (!pl || !box.isConnected) return; const pre = VPRESET[V.opt.preset], ar = pre.w / pre.h, ph = VED_PH.matches; let W = box.clientWidth - (ph ? 0 : 24), H = box.clientHeight - (ph ? 0 : 8), mid = '50%'; if (W < 40 || H < 40) return;
    // on a phone an upright video fills the screen behind the tools; other shapes, and anything placed by hand, go in the part nothing covers
    if (ph && (ar > 0.6 || $('#vright')?.classList.contains('fitpv'))) { const b = box.getBoundingClientRect(), sh = $('.vsheet'), t = ($('.vedtop')?.getBoundingClientRect().bottom || b.top) - b.top + 4, e = ($('.vedt')?.getBoundingClientRect().top || (sh ? b.bottom - sh.offsetHeight - parseFloat(getComputedStyle(sh).marginBottom) : b.bottom)) - b.top - 8; if (e - t > 80) { H = e - t; mid = Math.round((t + e) / 2) + 'px'; } }
    const w = Math.floor(Math.min(W, H * ar)); Object.assign(pl.style, { top: mid, left: '50%', right: 'auto', bottom: 'auto', transform: 'translate(-50%,-50%)', width: w + 'px', height: Math.floor(w / ar) + 'px', maxWidth: 'none' });
  };
  vEdFitNow = fit; vEdRO?.disconnect(); fit(); if (window.ResizeObserver) { vEdRO = new ResizeObserver(fit); vEdRO.observe(box); }
}
function vEdCtl() { const u = $('#vUndoBtn'), r = $('#vRedoBtn'), tot = $('#vEdTot'); if (tot && V.plan) tot.textContent = fmtT(V.plan.total); if (u) u.disabled = !V.hist?.length; if (r) r.disabled = !V.fut?.length; }
const vEdBtn = (act, icon, label, extra = '') => `<button data-act="${act}" ${extra}>${icon}${label}</button>`;
function vEdBar(s, sel, P, isPhoto) {
  const T = (t, icon, label, dis) => `<button data-act="vTool" data-t="${t}" ${dis ? 'disabled' : ''} aria-pressed="${V.tool === t}">${icon}${label}</button>`;
  const back = (act, label) => `<button class="vedback" data-act="${act}" aria-label="${label}">${VEI.back}</button>`;
  const gap = '<i class="vedgap" aria-hidden="true"></i>';
  if (s) return `${back('vEdBack', 'Back to all tools')}<span class="vedlbl">Clip ${sel + 1}</span>
      ${vEdBtn('vSplit', ico('cut'), 'Split')}${T('stk', TLI.stk, 'Stickers').replace('<button ', '<button class="phonly" ')}${vEdBtn('vAddText', TLI.text, 'Text', 'class="phonly"')}${T('speed', TLI.speed, 'Speed', isPhoto)}${T('vol', TLI.vol, 'Volume')}${vEdBtn('vDelSeg', TLI.del, 'Delete', P.segs.length > 1 ? 'class="del"' : 'class="del" disabled')}${gap}
      ${T('look', TLI.look, 'Filter')}${T('adj', TLI.adj, 'Adjust')}${T('fx', TLI.fx, 'Effects')}${T('anim', TLI.anim, 'Animation')}${T('tr', TLI.tr, 'Transition', sel < 1)}${gap}
      ${T('crop', TLI.crop, 'Crop')}${T('kf', TLI.kf, 'Zoom')}${T('cut', TLI.cutp, 'Cutout')}${T('stab', TLI.stab, 'Steady', isPhoto)}${T('nr', TLI.nr, 'Noise', isPhoto)}${vEdBtn('vFreeze', TLI.frz, 'Freeze', isPhoto ? 'disabled' : '')}${vEdBtn('vRev', TLI.rev, 'Reverse', `${isPhoto ? 'disabled' : ''} aria-pressed="${!!s.rev}"`)}${gap}
      ${vEdBtn('vDup', TLI.dup, 'Copy')}${vEdBtn('vMove', TLI.left, 'Left', `data-d="-1" ${sel > 0 ? '' : 'disabled'}`)}${vEdBtn('vMove', TLI.right, 'Right', `data-d="1" ${sel < P.segs.length - 1 ? '' : 'disabled'}`)}`;
  if (V.bar === 'audio') return `${back('vEdBar', 'Back to all tools')}<span class="vedlbl">Audio</span>${T('music', VEI.audio, 'Music')}${T('voice', TLI.mic, 'Record')}${T('sfx', TLI.sfx, 'Sound FX')}${vEdBtn('vAudFile', VEI.file, 'Sound file')}`;
  if (V.bar === 'text') return `${back('vEdBar', 'Back to all tools')}<span class="vedlbl">Text</span>${vEdBtn('vAddText', VEI.addtext, 'Add text')}${vEdBtn('vAddBeh', TLI.cutp, 'Behind')}${T('hook', VEI.hook, 'Hook text')}${T('caps', VEI.cc, 'Captions')}${T('stk', TLI.stk, 'Stickers')}`;
  return `${vEdBtn('vEdPick', VEI.edit, 'Edit')}${vEdBtn('vEdBar', TLI.text, 'Text', 'data-b="text"')}${T('stk', TLI.stk, 'Stickers')}${vEdBtn('vEdBar', VEI.audio, 'Audio', 'data-b="audio"')}${T('draw', TLI.draw, 'Draw')}${vEdBtn('vAddPip', TLI.pip, 'Overlay')}${V.plan?.plain ? vEdBtn('camOpen', ico('cam'), 'Camera') : ''}
    ${vEdBtn('vToolAt', TLI.fx, 'Effects', 'data-t="fx"')}${vEdBtn('vToolAt', TLI.look, 'Filters', 'data-t="look"')}${vEdBtn('vToolAt', TLI.adj, 'Adjust', 'data-t="adj"')}${T('caps', VEI.cc, 'Captions')}${T('canvas', TLI.canvas, 'Format')}${T('edits', VEI.auto, V.plan?.plain ? 'Options' : 'Auto edit')}${vEdBtn('vSnap', VEI.cam, 'Save frame', 'class="phonly"')}`;
}
/* phones: panels that lie over the picture (only looked at or listened to); any other panel moves the picture clear of it, so text,
   stickers and the crop can be placed by hand. And the panels that don't need the timeline. */
const VED_OVER = ['look', 'fx', 'adj', 'tr', 'kf', 'anim', 'speed', 'vol', 'nr', 'stab', 'music', 'voice', 'sfx', 'sound', 'exp', 'edits'];
const VED_NOTL = ['look', 'fx', 'adj', 'crop', 'canvas', 'stk', 'hook', 'caps', 'music', 'edits', 'exp'];
A.vEdMore = (d, el) => { V.barAll = el?.getAttribute('aria-expanded') !== 'true'; vPaintTL(); };
/* the timeline area of the editor: timeline, then either a tool panel (sheet) or the clip's trim bar + tool row */
function vEdTL(tlBox, panel, s, c, sel, P, isPhoto) {
  const sheet = V.asel && vAud(V.asel) ? 'sound' : V.lsel && vLayer(V.lsel) ? 'layer' : V.tool && V.tool !== 'trim' && (s || VED_GLOBAL.includes(V.tool)) ? V.tool : null;
  const vr = $('#vright'); if (vr) { vr.classList.toggle('hasSheet', !!sheet); vr.classList.toggle('hasClip', !!s); vr.classList.toggle('hasLay', !!V.layers.length || !!(V.opt.hook || '').trim()); vr.classList.toggle('fitpv', !!sheet && !VED_OVER.includes(sheet)); vr.classList.toggle('noTl', VED_NOTL.includes(sheet)); vr.classList.toggle('drawing', sheet === 'draw'); vr.classList.toggle('allTools', !!V.barAll && !sheet); }
  const addSound = !V.audio.length && !vMusOn() && !sheet ? `<button class="vedaddsnd" data-act="vEdBar" data-b="audio">♪ Add music, voice or sound</button>` : '';
  const tl = `<div class="tlwrap ved">${tlBox}${addSound}</div>`;
  const all = V.barAll && !sheet; V.barAll = false; // the next tap closes the full list
  const more = `<button class="vedmore" data-act="vEdMore" aria-expanded="${!!all}">${all ? VEI.x : VEI.more}${all ? 'Close' : 'More'}</button>`;
  const bar = `<div class="tlbar vedbar${all ? ' all' : ''}" role="toolbar" aria-label="${s ? 'Clip tools' : 'Tools'}"><div class="vedrl">${vEdBar(s, sel, P, isPhoto)}</div>${s || !V.bar ? more : ''}</div>`;
  if (sheet) {
    const L = sheet === 'layer' && vLayer(V.lsel), title = sheet === 'sound' ? 'Sound' : L ? (L.kind === 'pip' ? L.cut ? 'Sticker' : 'Overlay' : L.kind === 'sticker' ? 'Sticker' : L.kind === 'scene' ? 'Travel scene' : L.kind === 'draw' ? 'Drawing' : 'Text') : sheet === 'edits' && V.plan?.plain ? 'Options' : VED_TITLE[sheet] || 'Edit';
    const body = ['music', 'hook', 'caps', 'edits', 'exp'].includes(sheet) && !V.asel && !V.lsel ? vEdPanel(sheet) : panel;
    const every = ['look', 'fx', 'kf', 'tr', 'adj', 'crop'].includes(sheet) && P.segs.length > 1 ? `<button class="vsall" data-act="vSetAll" data-k="${sheet}">Apply to all clips</button>` : sheet === 'draw' ? vDrawHead() : '';
    // on a wide screen the tools stay on the left while a panel is open; on a phone the panel takes their place (CSS)
    return `${tl}<section class="vsheet${L ? ' lay' : ''}" aria-label="${esc(title)}"><div class="vshd"><b>${esc(title)}${s && !VED_GLOBAL.includes(sheet) && !V.asel && !V.lsel ? ` <span class="muted">· clip ${sel + 1}</span>` : ''}</b>${every}<button class="vsok" data-act="vSheetDone" aria-label="Done">${ico('check', 20)}</button></div><div class="vsbd">${body}</div></section>${bar}`;
  }
  return `${tl}${s ? `<div class="vedtrim">${panel}</div>` : vEdAside(P)}${bar}`;
}
const vEdSel = (k, opts, label) => `<label class="vedsel"><span>${label}</span><select data-chg="vOpt" data-k="${k}">${Object.entries(opts).map(([v, n]) => `<option value="${v}" ${String(V.opt[k]) === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
function vEdPanel(k) {
  const o = V.opt, pre = VPRESET[o.preset];
  if (k === 'exp') return `<div class="vexp">${vExpBody(pre)}</div>${tplCarouselCard()}`;
  if (k === 'music') {
    const own = V.music ? `${V.music.lib ? 'Free song' : 'My song'}: ${esc(V.music.name)}` : 'Song from my phone…';
    return `<div class="tlopt"><label class="vedsel"><span>Music</span><select data-chg="vOpt" data-k="music">${trackOptions(o.music, `<optgroup label="Other"><option value="own" ${o.music === 'own' ? 'selected' : ''}>${own}</option>${V.music ? '<option value="newsong">Choose a different song…</option>' : ''}${songLibOn() ? '<option value="lib">Free song library…</option>' : ''}<option value="none" ${o.music === 'none' ? 'selected' : ''}>No music (add a trending sound in the app)</option></optgroup>`)}</select></label>
      ${o.music !== 'none' ? `<label class="sld"><span>Music volume <b>${Math.round((+o.mvol || 0) * 100)}%</b></span><input type="range" min="0" max="1" step="0.05" value="${o.mvol}" data-chg="vOpt" data-k="mvol"></label>` : ''}
      ${o.music === 'own' && V.music ? `<div class="vsongpart"><span class="small muted">Part of the song to use</span><div id="vSongTrim"></div><div class="row"><button class="btn sm ghost" data-act="vSongHear">▶ Hear this part</button></div></div>` : ''}
      <div class="row"><button class="btn sm" data-act="vSongLib">Free song library</button><button class="btn sm" data-act="vMySongs">Song from my phone</button>${vMusOn() ? '<button class="btn sm ghost" data-act="vMusOff">Remove music</button>' : ''}</div></div>`;
  }
  if (k === 'hook') return `<div class="tlopt"><label class="vedsel"><span>Big line at the start</span><input type="text" value="${esc(o.hook)}" maxlength="70" data-chg="vOpt" data-k="hook" placeholder="e.g. 3 cafés in Bandra under ₹300"></label>
      ${vEdSel('hookDur', { 2.6: 'First 2.5 seconds', 5: 'First 5 seconds', 999: 'Whole reel' }, 'Show it for')}<p class="small muted" style="margin:0">Drag it on the preview to place it anywhere.</p></div>`;
  if (k === 'caps') return `<div class="tlopt">${vEdSel('cap', VCAP, 'Caption style')}${vEdSel('lang', Object.fromEntries(Object.entries(VLANG).map(([k, v]) => [k, v[0]])), 'Spoken language')}
      ${V.cap?.lines.length ? `<div class="vcaps">${vCapLines()}</div>` : `<p class="small muted" style="margin:0">${o.cap === 'off' ? 'Pick a style to write captions from what you say. It runs on this phone.' : 'No speech found in the talking clips yet.'}</p>`}</div>`;
  if (k === 'edits') return `<div class="tlopt">${vCutsBar()}${V.stats || ''}
      <div class="row" style="flex-wrap:wrap;gap:6px">${V.plan?.plain ? (V.manual ? '<button class="btn sm" data-act="vAuto">Undo my changes: full clips again</button>' : '') : `<button class="btn sm" data-act="vRemix">New B-roll picks</button>${V.manual ? '<button class="btn sm" data-act="vAuto">Undo my changes: auto-edit again</button>' : ''}`}</div>
      <label class="ck small"><input type="checkbox" id="vGuides" ${V.guides ? 'checked' : ''} data-chg="vGuides"> Show app button areas</label>
      <div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn sm ghost" data-act="vDelReel" id="vDelReel">${ico('trash', 16)} Delete this reel</button><button class="btn sm ghost" data-act="vAgainNew">${ico('plus', 16)} New reel, other clips</button></div></div>`;
  return '';
}
const vEdStop = () => { if (V.player) { V.player.stop(); V.player = null; } vPlayIcon(false); };
A.vEdOpen = () => { V.ed = true; V.sel = -1; V.tool = null; V.bar = null; vPaintRight(); };
A.vEdClose = () => { vEdStop(); V.ed = false; V.sel = -1; V.lsel = null; V.asel = null; V.tool = null; V.bar = null; vPaintOpts(); vPaintRight(); scrollTo(0, 0); };
A.vEdBar = d => { V.bar = d.b && V.bar !== d.b ? d.b : null; V.sel = -1; V.lsel = null; V.asel = null; V.tool = null; vPaintTL(); };
A.vEdBack = () => { V.sel = -1; V.tool = null; vPaintTL(); V.poster?.frame(V.tlT || 0, false); };
// Edit / Effects / Filters / Adjust on the main row work on the clip under the white line
const vEdAt = () => { vPause(); const i = vSegAt(V.tlT || 0); V.sel = i; V.lsel = null; V.asel = null; V.bar = null; return i; };
A.vEdPick = () => { vEdAt(); V.tool = null; vPaintTL(); vSeekPv(V.tlT || 0); };
A.vToolAt = d => { vEdAt(); V.tool = d.t; vPaintTL(); vSeekPv(V.tlT || 0); };
A.vSheetDone = () => { if (V.asel) V.asel = null; else if (V.lsel) V.lsel = null; else V.tool = null; vPaintTL(); V.poster?.frame(V.tlT || 0, false); };
A.vExpOpen = () => { vEdStop(); V.sel = -1; V.lsel = null; V.asel = null; V.bar = null; V.tool = 'exp'; vPaintTL(); };
function vPlayIcon(on) { const b = $('#vPlayBtn'); if (!b) return; b.classList.toggle('on', on); $('#vright')?.classList.toggle('playing', !!on && !!V.ed); if (V.ed) { b.innerHTML = on ? VEI.pause : VEI.play; b.setAttribute('aria-label', on ? 'Pause' : 'Play'); } else b.textContent = on ? 'Stop' : 'Play'; }
// redo: what undo took back, until the next change
function vEdState() { return JSON.stringify({ segs: V.plan.segs, layers: V.layers, audio: V.audio }); }
A.vRedo = () => { const h = V.fut?.pop(); if (!h) return; (V.hist = V.hist || []).push(vEdState()); vApplyState(h); };
// parts of a panel that are filled in after it is on the page
function vEdMounted() { if (V.asel || V.lsel) return; if (V.tool === 'music') vMountSongTrim(); if (V.tool === 'exp') vPaintOut(); }
