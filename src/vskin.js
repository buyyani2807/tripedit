/* ---------- Video editor and Reel Studio: the look of the editor (Jan 2027) ----------
   Real frames along each clip on the timeline with a time ruler above, choices shown as pictures (filters and effects drawn on
   the clip itself, transitions and moves as tiny moving previews), sliders that fill from their middle, and panels that keep
   their place when something in them is tapped. Nothing here changes the video. */

/* ----- frames along the clips ----- */
const VFILM = { m: new Map(), run: null }; // m: clip id -> { url, n, w } or { err }
const VFILM_H = 64;
const vFilmW = c => clamp(Math.round(VFILM_H * ((c.w && c.h ? c.w / c.h : 0) || 0.5625)), 34, 114);
/* the pictures for one piece of the timeline: each tile shows the frame nearest to its own moment (speed and reverse included) */
function vFilmTiles(g, w) {
  const f = VFILM.m.get(g.clip), c = vClip(g.clip); if (!f?.url || !c?.dur) return ''; const k = Math.min(400, Math.ceil(w / f.w)), span = g.frz ? 0 : g.dur * (g.sp || 1), cv = g.frz ? '' : vCv(g); let h = '';
  for (let j = 0; j < k; j++) { const q = clamp((j + 0.5) * f.w / w, 0, 1), t = g.in + (g.rev ? 1 - q : cv ? vCurvePos(cv, q) : q) * span; h += `<s style="background-position:${-f.w * clamp(Math.floor(t / c.dur * f.n), 0, f.n - 1)}px 0"></s>`; }
  return `<span class="tlf" aria-hidden="true" style="--f:url('${f.url}');--fw:${f.w}px;--fs:${f.w * f.n}px ${VFILM_H}px">${h}</span>`;
}
const vFilmIdle = () => V.ed && V.plan && !V.player && !V.recording && !V.busy && !TRIM_FILM.busy && !document.hidden;
/* reads the frames one clip at a time with one hidden video, and only while nothing plays, records or exports (phones have few
   video decoders). Until a clip's frames are in, or if the phone won't give them, its thumbnail stays. */
function vFilmRun() {
  for (const [id, f] of VFILM.m) if (!vClip(id)) { if (f.url) URL.revokeObjectURL(f.url); VFILM.m.delete(id); }
  if (VFILM.run || !V.ed) return;
  const next = () => { for (const s of V.plan?.segs || []) { const c = vClip(s.clip); if (c && c.kind !== 'photo' && c.url && c.dur && !VFILM.m.has(c.id)) return c; } return null; };
  if (!next()) return;
  VFILM.run = (async () => {
    await sleep(500); // the preview gets its frame first
    for (let c; V.ed && (c = next());) { const f = await vFilmOf(c).catch(() => ({ err: 1 })); if (f === null) break; if (!vClip(c.id)) { if (f.url) URL.revokeObjectURL(f.url); continue; } VFILM.m.set(c.id, f); if (f.url) vFilmShow(c.id); }
  })().finally(() => { VFILM.run = null; });
}
function vFilmShow(id) { V.plan?.segs.forEach((g, i) => { if (g.clip !== id) return; const el = $(`.tlwrap.ved .tlc[data-i="${i}"]`); if (el && !el.querySelector('.tlf')) el.insertAdjacentHTML('afterbegin', vFilmTiles(g, parseFloat(el.style.width) || el.offsetWidth)); }); }
async function vFilmOf(c) {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
  const idle = async () => { while (!vFilmIdle()) { if (!V.ed || !V.plan || !vClip(c.id)) return false; await sleep(400); } return true; };
  let cv = null;
  try {
    if (!(await idle())) return null;
    v.src = c.url; if (v.readyState < 2) await once(v, 'loadeddata', 8000);
    const w = clamp(Math.round(VFILM_H * v.videoWidth / v.videoHeight), 34, 114), most = (navigator.deviceMemory || 4) < 4 ? 12 : 30, n = clamp(Math.ceil(c.dur * PPS / w), 3, most), K = 1.5;
    cv = canvasOf(Math.round(w * n * K), VFILM_H * K); const x = cv.getContext('2d'), tw = w * K, th = VFILM_H * K, s = Math.max(tw / v.videoWidth, th / v.videoHeight), sw = tw / s, sh = th / s;
    for (let i = 0; i < n; i++) {
      if (!(await idle())) return null;
      const at = once(v, 'seeked', 4000); v.currentTime = Math.min(c.dur - 0.05, (i + 0.5) / n * c.dur); await at;
      x.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, i * tw, 0, tw, th);
    }
    const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.72)); if (!b) throw new Error('no picture');
    return { url: URL.createObjectURL(b), n, w };
  } finally { v.removeAttribute('src'); v.load(); if (cv) freeCanvas(cv); }
}
/* time marks above the clips: a label about every 70 px, a dot halfway */
function vRuler(P) {
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find(s => s * PPS >= 64) || 900; let h = '';
  for (let t = 0; t <= P.total + 0.01; t += step) { h += `<b style="left:${vXAt(Math.min(t, P.total))}px">${fmtDur(t)}</b>`; if (t + step / 2 < P.total) h += `<i style="left:${vXAt(t + step / 2)}px"></i>`; }
  return `<div class="tlrul" aria-hidden="true" data-noi18n style="width:${vXAt(P.total)}px">${h}</div>`;
}
/* what was done to a clip, as small marks in its corner */
const vMini = d => `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const VMK = {
  rev: vMini('<path d="M9 7H4V2"/><path d="M4.5 7A8 8 0 1 1 4 13"/>'), cv: vMini('<path d="M3 17c5 0 5-10 9-10s4 10 9 10"/>'), frz: vMini('<path d="M12 2v20M4 7l16 10M4 17L20 7"/>'), fx: vMini('<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/>'),
  on: vMini('<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 9a4 4 0 0 1 0 6"/>'), off: vMini('<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 10l4 4M21 10l-4 4"/>'),
};
function vMarks(g, plain) {
  const m = [(g.sp || 1) !== 1 && !vCvHand(g.cv) && `${+(+g.sp).toFixed(2)}×`, g.rev && VMK.rev, g.cv && VMK.cv, g.frz && VMK.frz, g.vol === 0 ? VMK.off : !plain && (g.vol || 0) > 0 && g.kind !== 'talk' && VMK.on, g.fx && g.fx !== 'none' && VMK.fx].filter(Boolean);
  return m.length ? `<span class="tlm" data-noi18n>${m.map(x => `<b>${x}</b>`).join('')}</span>` : '';
}

/* ----- choices as pictures ----- */
const VPIC = new Map(); // clip id -> its decoded thumbnail
function vVis(k, list, cur, s) {
  const c = vClip(s.clip), pv = k === 'tr' ? vClip(V.plan.segs[V.sel - 1]?.clip) : null, bg = x => x?.thumb ? ` style="background-image:url('${x.thumb}')"` : '', drawn = k === 'look' || k === 'fx';
  return `<div class="vvis" role="group">${Object.entries(list).map(([v, l]) => `<button data-act="vSet" data-k="${k}" data-v="${v}" aria-pressed="${cur === v}"${v.startsWith('lut:') ? ' data-noi18n' : ''}><span class="vvp ${drawn ? '' : `m-${k} m-${k}-${v}`}" aria-hidden="true">${drawn ? '<canvas width="128" height="160"></canvas>' : `${pv ? `<i${bg(pv)}></i>` : ''}<i class="m"${bg(c)}></i>`}</span><em>${k === 'look' && v === 'auto' && V.plan.plain ? 'No filter' : esc(Array.isArray(l) ? l[0] : l)}</em></button>`).join('')}</div>`;
}
function vVisDraw() {
  const cs = document.querySelectorAll('#vtl .vvis canvas'), s = V.plan?.segs[V.sel], c = s && vClip(s.clip); if (!cs.length || !c?.thumb) return;
  const im = VPIC.get(c.id);
  if (!im) { const n = new Image(); n.onload = () => { if (VPIC.size > 40) VPIC.clear(); VPIC.set(c.id, n); vVisDraw(); }; n.src = c.thumb; return; }
  for (const cv of cs) {
    const b = cv.closest('button').dataset, x = cv.getContext('2d'), W = cv.width, H = cv.height, lk = b.k === 'look' ? (b.v === 'auto' ? VLOOK[V.opt.look] : VFILT[b.v]) : null;
    try {
      const [src, f] = gradeFor(im, lk?.[1] || 'none', b.k === 'look' && vLutOf({ look: b.v })), q = cropRect(srcW(src), srcH(src), W / H, { fx: 0.5, fy: 0.45 }); if ('filter' in x) x.filter = f; x.drawImage(src, q.x, q.y, q.w, q.h, 0, 0, W, H); if ('filter' in x) x.filter = 'none';
      const t = lk?.[2]; if (t) { x.save(); x.globalCompositeOperation = t[1]; x.globalAlpha = t[2]; x.fillStyle = t[0]; x.fillRect(0, 0, W, H); x.restore(); }
      if (b.k === 'fx') drawFx(x, W, H, b.v, { still: true, seed: 5, t: FXM[b.v] ? 1.3 : 0.1, src: cv });
    } catch (e) { console.warn('picture', b.v, e.message); }
  }
}

/* ----- sliders: the filled part starts at zero, which is the middle for Brightness and the like ----- */
function vSldFill(el) { const a = +el.min, b = +el.max, at = v => clamp((v - a) / (b - a || 1), 0, 1) * 100, z = at(a < 0 ? 0 : a), v = at(+el.value); el.style.setProperty('--a', Math.min(z, v) + '%'); el.style.setProperty('--b', Math.max(z, v) + '%'); }
document.addEventListener('input', e => { if (e.target.type === 'range' && e.target.closest('#vtl')) vSldFill(e.target); });

/* ----- repainting keeps the place: a tap in a panel redraws it, and it used to jump back to its start and slide in again ----- */
let vKept = null;
const vPanelKey = () => [V.tool, V.sel, V.lsel, V.asel, V.bar].join('|');
function vSkinKeep() { const el = $('#vtl'); vKept = el ? { key: el.dataset.key, name: $('.vsheet', el)?.getAttribute('aria-label'), top: $('.vsbd', el)?.scrollTop || 0, x: [...el.querySelectorAll('.vvis,.chips,.vart')].map(x => x.scrollLeft), bar: $('.vedbar', el)?.scrollLeft || 0 } : null; }
function vSkinPaint() {
  const el = $('#vtl'); if (!el) return; const key = vPanelKey(), k = vKept, same = k?.key === key, sh = $('.vsheet', el), rows = [...el.querySelectorAll('.vvis,.chips,.vart')]; el.dataset.key = key;
  el.querySelectorAll('input[type=range]').forEach(vSldFill); vVisDraw(); if (V.ed) vEdFitNow();
  if (sh && k?.name === sh.getAttribute('aria-label')) sh.classList.add('still');
  if (same) { if ($('.vsbd', el)) $('.vsbd', el).scrollTop = k.top; rows.forEach((r, i) => { r.scrollLeft = k.x[i] || 0; }); if ($('.vedbar', el)) $('.vedbar', el).scrollLeft = k.bar; }
  else rows.forEach(r => { const on = r.querySelector('[aria-pressed=true]'); if (on && on.offsetLeft + on.offsetWidth > r.clientWidth) r.scrollLeft = on.offsetLeft - r.clientWidth / 2 + on.offsetWidth / 2; }); // opens at what is set
  vFilmRun(); vArtThumbs(); vTxtThumbs();
}

/* ----- desktop: what the side panel says while no tool is open ----- */
function vEdAside(P) {
  const key = (k, t) => `<li><kbd data-noi18n>${k}</kbd><span>${t}</span></li>`;
  return `<aside class="vedhint"><h3>${P.plain ? 'Your video' : 'Your reel'}</h3><dl><div><dt>Length</dt><dd data-noi18n>${fmtDur(P.total)}</dd></div><div><dt>Clips</dt><dd data-noi18n>${P.segs.length}</dd></div><div><dt>Shape</dt><dd data-noi18n>${vEdFmt()}</dd></div></dl>
    <p class="small muted">Click a clip on the timeline to trim, split or restyle it, or pick a tool on the left.</p><ul class="vkeys">${key('Space', 'Play or pause')}${key('S', 'Split at the white line')}${key('Delete', 'Remove the clip')}${key('Ctrl Z', 'Undo')}</ul></aside>`;
}
document.addEventListener('keydown', e => {
  if (!V.ed || !V.plan || S.view !== 'vlog' || V.recording || V.busy || $('#dlg')?.hidden === false || $('#langDlg')?.hidden === false || $('#sheet')?.hidden === false) return;
  const t = e.target; if (t.matches?.('input,textarea,select,[contenteditable],.trb,.trb *')) return;
  const k = e.key.toLowerCase(), cmd = e.metaKey || e.ctrlKey;
  if (cmd && k === 'z') { e.preventDefault(); (e.shiftKey ? A.vRedo : A.vUndo)({}); return; }
  if (cmd || e.altKey) return;
  if (k === ' ' && !(t.closest?.('button') && t.matches(':focus-visible'))) { e.preventDefault(); if (!$('#vPlayBtn')?.disabled) A.vPlay({}); }
  else if (k === 's') { e.preventDefault(); vPause(); A.vSplit({}); }
  else if ((k === 'delete' || k === 'backspace') && V.sel >= 0 && V.plan.segs.length > 1) { e.preventDefault(); A.vDelSeg({}); }
});
Object.assign(window.TripEdit, { VFILM });

/* ----- Video editor start page: the picked videos as pictures ----- */
function vPlainClips() {
  return `<div class="vpg">${V.clips.map((c, i) => `<div class="vpc ${c.status}"><span class="vpt"${c.thumb ? ` style="background-image:url('${c.thumb}')"` : ''}>${c.thumb ? '' : `<small>${c.status === 'error' ? 'Can’t read' : c._job ? 'Reading…' : 'Next in line…'}</small>`}<b data-noi18n>${i + 1}</b>${c.status === 'done' ? `<u data-noi18n>${c.kind === 'photo' ? 'Photo' : fmtDur(c.dur)}</u>` : ''}</span>
      <button class="vpx" data-act="vDel" data-id="${c.id}" aria-label="Remove ${esc(c.name)}">${VEI.x}</button>${c.status === 'error' ? `<small class="muted">${esc(c.error)}</small>` : c.kind === 'video' && c.status === 'done' && c.pcm ? `<button class="vptalk" data-act="vRole" data-id="${c.id}" data-r="${c.role === 'talk' ? 'broll' : 'talk'}" aria-pressed="${c.role === 'talk'}" title="Someone talks in this video, so captions can be written for it">${TLI.mic}Talking</button>` : ''}</div>`).join('')}
    <button class="vpadd" data-act="vPick">${ico('plus', 24)}Add more</button>${camBtn('vpadd')}</div><div class="row vpr"><span class="small muted">Joined in the order you shot them, at full length.</span><button class="btn sm ghost" data-act="vClear">Clear all</button></div>`;
}
