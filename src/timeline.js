/* ---------- reviewable timeline and output formats for the trip reel ----------
   The automatic reel stays the easy default. The timeline lets the person reorder, trim, crop, change how long a shot
   stays, edit the title on any shot and set the music volume; every change can be undone, and a version edited by hand
   is never rebuilt by itself (new picks are offered under "Not in this version" instead).
   From one story, preview Reels, Stories, Shorts, landscape and a photo carousel: each frame is cut around the main
   subject (the focus point found on import, or the person's own crop), with each app's buttons shown as a guide. */
const FMT_KEYS = ['reels', 'story', 'shorts', 'land', 'carousel'];
const EXPQ = { best: { name: 'Best', p: 1080, vb: 9e6 }, mid: { name: 'Smaller', p: 720, vb: 4.5e6 }, low: { name: 'Smallest', p: 540, vb: 2.2e6 } };
const fmtName = k => k === 'carousel' ? 'Carousel' : fmtOf(k).name;

function fmtPreviewHTML(P) {
  const k = FMT_KEYS.includes(S.fmt) ? S.fmt : 'reels', F = fmtOf(k), wide = k === 'land';
  const chips = `<div class="seg3 fmts" role="group" aria-label="Preview format">${FMT_KEYS.map(x => `<button data-act="fmtPick" data-v="${x}" aria-pressed="${x === k}">${fmtName(x)}</button>`).join('')}</div>`;
  if (k === 'carousel') return `${chips}<p class="small muted"><span>Photo carousel · 4:5</span> · <span>${plural((P._carousel || []).length, 'photo')}</span> · <span>Each is cropped around the people or the main subject. Tap one to adjust its crop.</span></p>
    <div class="crops" id="crops">${(P._carousel || []).map(id => `<button data-act="cropFromShare" data-id="${id}" aria-label="Adjust crop"><canvas data-id="${id}"></canvas></button>`).join('')}</div>
    <p><button class="btn sm" data-act="fmtCarousel">Save the carousel in Share</button></p>`;
  const sf = F.safe && S.safeGuide === true ? `<div class="safe" aria-hidden="true">${F.safe.t ? `<i style="top:0;height:${F.safe.t * 100}%"></i>` : ''}<i style="bottom:0;height:${F.safe.b * 100}%"></i>${F.safe.r ? `<i style="right:0;top:${F.safe.t * 100}%;bottom:${F.safe.b * 100}%;width:${F.safe.r * 100}%"></i>` : ''}</div>` : '';
  const len = Math.round(reelLength(P)), over = len > F.max;
  return `${chips}<p class="small muted"><span>${F.note}</span>${over ? ` · <b>Your reel is ${len} s; it will be cut to ${F.max} s there.</b>` : ''}</p>
  <div class="player ${wide ? 'wide' : ''}"><canvas id="pv" width="${wide ? 960 : 540}" height="${wide ? 540 : 960}" aria-label="Reel preview"></canvas>${sf}<button class="btn primary pp" data-act="playPv" id="ppBtn">Play preview</button></div>
  ${F.safe ? `<label class="sw sm"><input type="checkbox" data-chg="safeGuide" ${S.safeGuide === true ? 'checked' : ''}> Show where the app’s buttons go (not in the video)</label>` : ''}`;
}
A.fmtPick = d => { stopPreview(); S.fmt = d.v; if (d.v !== 'carousel') S.expFmt = d.v; dropRendered(); refreshKeep(); };
A.safeGuide = (d, el) => { S.safeGuide = el.checked; refreshKeep(); };
A.fmtCarousel = () => { S.scope = 'carousel'; S.aspect = 4 / 5; S.out.photos = null; go('share'); };

/* ---------- timeline ---------- */
const segCapText = (P, g, k) => k === (P.reel?.titleAt ?? 0) ? P.title : g.cap ? capText(P, g.cap).t : g.title === true ? dayLabel(P, itemById(g.id)?._day) : '';
function timelineHTML(P) {
  const R = P.reel; if (!R?.segs?.length) return '';
  const st = P.settings, withMus = st.sound === 'music' || st.sound === 'mix', mv = Math.round((st.musVol ?? 1) * 100), undo = (S.tlUndo?.[P.id] || []).length;
  return `<details class="tlp" id="tlDet" ${S.tlOpen ? 'open' : ''}><summary><b>Timeline</b> <span class="small muted">reorder, trim, crop, timing, titles</span>${R.edited ? '<span class="small muted">· edited by you</span>' : ''}</summary>
    <div class="row" style="margin:6px 0"><button class="btn sm" data-act="tlUndo" ${undo ? '' : 'disabled'}>↶ Undo</button>${R.edited ? '<button class="btn sm" data-act="tlReset">Back to the automatic edit</button>' : ''}</div>
    <ol class="rtl">${R.segs.map((g, k) => { const it = itemById(g.id); if (!it) return ''; const vid = it.type === 'video', ttl = k === (R.titleAt ?? 0);
      return `<li class="rtr"><button class="rth" data-act="sheet" data-id="${g.id}" data-seg="${k}" aria-label="Shot ${k + 1} details">${img(g.id)}${vid ? '<span class="v">clip</span>' : ''}</button>
      <div class="rtm"><div class="small"><b>${k + 1}</b> · <span>${vid ? 'Clip' : 'Photo'}</span> · <span data-noi18n>${g.dur.toFixed(1)} s</span>${vid ? ` <span class="muted" data-noi18n>(${(g.in || 0).toFixed(1)}–${((g.in || 0) + g.dur).toFixed(1)} s)</span>` : ''} ${moodChip(g)}${vid && stabUse(P, it) ? ' <span class="chip mood">Steadied</span>' : ''}</div>
        <input class="rtt" data-chg="${ttl ? 'tlTrip' : 'tlTitle'}" data-k="${k}" value="${esc(segCapText(P, g, k))}" placeholder="${ttl ? 'Trip title' : 'Title on this shot (optional)'}" aria-label="${ttl ? 'Trip title' : 'Title on this shot'}" data-noi18n>
        <div class="rtb"><button class="btn sm" data-act="tlDur" data-k="${k}" data-dir="-1" aria-label="Shorter">−</button><button class="btn sm" data-act="tlDur" data-k="${k}" data-dir="1" aria-label="Longer">+</button>
        <button class="btn sm" data-act="tlMove" data-k="${k}" data-dir="-1" aria-label="Earlier" ${k ? '' : 'disabled'}>↑</button><button class="btn sm" data-act="tlMove" data-k="${k}" data-dir="1" aria-label="Later" ${k < R.segs.length - 1 ? '' : 'disabled'}>↓</button>
        ${vid ? `<button class="btn sm" data-act="sheet" data-id="${g.id}" data-seg="${k}">Trim</button>` : `<button class="btn sm" data-act="tlCrop" data-id="${g.id}">Crop</button>`}<button class="btn sm" data-act="tlDel" data-k="${k}" aria-label="Remove from reel">✕</button></div></div></li>`; }).join('')}</ol>
    ${withMus ? `<label class="small muted">Music volume · ${mv}%<input type="range" min="0" max="100" step="5" value="${mv}" data-chg="musVol" aria-label="Music volume"></label>` : ''}
    <p class="small muted">Changes here belong to this version only. Your photos and clips are never changed.</p></details>`;
}
/* remember the reel before a change, so it can be undone (per project, last 30 changes) */
function tlSnap(P) {
  if (!P?.reel) return; S.tlUndo = S.tlUndo || {}; const l = S.tlUndo[P.id] = S.tlUndo[P.id] || [];
  l.push(JSON.stringify({ segs: P.reel.segs, titleAt: P.reel.titleAt, edited: !!P.reel.edited, title: P.title })); if (l.length > 30) l.shift();
  P.reel.edited = true; dropRendered();
}
const tlDone = (P, msg) => { S.tlOpen = true; saveProject(); refreshKeep(); if (msg) toast(msg); };
A.tlUndo = () => { const P = S.project, l = S.tlUndo?.[P.id]; if (!l?.length) return; stopPreview(); const o = JSON.parse(l.pop()); Object.assign(P.reel, { segs: o.segs, titleAt: o.titleAt, edited: o.edited }); P.title = o.title; dropRendered(); tlDone(P, 'Undone'); };
A.tlReset = async () => {
  const P = S.project; if (!(await confirmDlg('Go back to the automatic edit?', 'Your changes to this version’s timeline are replaced by a fresh automatic edit in the same style. You can undo this.', 'Go back'))) return;
  stopPreview(); tlSnap(P); const at = P.cutAt, r = replanCut(P, P.reel); r.edited = false; P.cuts[at] = r; P.reel = r; dropRendered(); tlDone(P, 'Back to the automatic edit');
};
A.tlDur = d => {
  const P = S.project, g = P.reel.segs[+d.k], it = itemById(g?.id); if (!g) return;
  const st = P.settings, beat = (st.sound === 'music' || st.sound === 'mix') ? 60 / reelBpm(P, P.reel.music) : 0.5, step = Math.max(0.4, beat);
  const max = it.type === 'video' ? Math.max(0.8, (it.dur || 8) - (g.in || 0)) : 8, v = Math.round(clamp(g.dur + (+d.dir) * step, 0.8, max) * 100) / 100;
  if (v === g.dur) return toast(+d.dir > 0 ? (it.type === 'video' ? 'That’s the end of the clip. Trim it to use another part.' : 'That’s the longest a photo can stay') : 'That’s the shortest a shot can be');
  tlSnap(P); g.dur = v; tlDone(P);
};
A.tlMove = d => { const P = S.project, k = +d.k, j = k + (+d.dir), s = P.reel.segs; if (j < 0 || j >= s.length) return; stopPreview(); tlSnap(P); [s[k], s[j]] = [s[j], s[k]]; if (P.reel.titleAt === k) P.reel.titleAt = j; else if (P.reel.titleAt === j) P.reel.titleAt = k; tlDone(P); };
A.tlDel = d => { const P = S.project, k = +d.k; if (P.reel.segs.length < 2) return toast('A reel needs at least one shot'); stopPreview(); tlSnap(P); P.reel.segs.splice(k, 1); if ((P.reel.titleAt ?? 0) > k) P.reel.titleAt--; if (P.reel.titleAt >= P.reel.segs.length) P.reel.titleAt = 0; tlDone(P, 'Removed from this version · Undo brings it back'); };
A.tlTitle = (d, el) => { const P = S.project, g = P.reel.segs[+d.k]; if (!g) return; tlSnap(P); const t = el.value.trim(); if (t) g.cap = { k: 'text', t }; else { g.cap = null; g.title = false; } if (t && !P.settings.titles) { P.settings.titles = true; toast('Titles switched on'); } tlDone(P); };
A.tlTrip = (d, el) => { const P = S.project; tlSnap(P); P.title = el.value; P.titleEdited = true; tlDone(P); };
A.tlCrop = d => { S.cropAspect = S.fmt === 'land' ? 16 / 9 : 9 / 16; cropEditor(d.id, S.cropAspect); };
A.musVol = (d, el) => { const P = S.project; P.settings.musVol = +el.value / 100; dropRendered(); tlDone(P); };

/* ---------- export: which format and how big a file ---------- */
const expFmt = () => ['reels', 'story', 'shorts', 'land'].includes(S.expFmt || S.fmt) ? (S.expFmt || S.fmt) : 'reels';
function expDims() { const F = fmtOf(expFmt()), q = EXPQ[S.expQ || 'best'], k = q.p / Math.min(F.w, F.h); return { w: Math.round(F.w * k / 2) * 2, h: Math.round(F.h * k / 2) * 2, wide: F.w > F.h }; }
function expChoiceHTML(P) {
  const xf = expFmt(), len = reelLength(P), mb = k => Math.max(1, Math.round((EXPQ[k].vb + (EXPQ[k].vb < 3e6 ? 128e3 : 160e3)) * Math.min(len, fmtOf(xf).max) / 8 / 1e6));
  return `<div class="seg3 fmts" role="group" aria-label="Video format">${['reels', 'story', 'shorts', 'land'].map(k => `<button data-act="expFmtPick" data-v="${k}" aria-pressed="${k === xf}">${fmtName(k)}</button>`).join('')}</div>
    <div class="seg3 fmts" role="group" aria-label="Quality and file size">${Object.entries(EXPQ).map(([k, q]) => `<button data-act="expQPick" data-v="${k}" aria-pressed="${k === (S.expQ || 'best')}">${q.name} · ${q.p}p · up to ${mb(k)} MB</button>`).join('')}</div>
    ${len > fmtOf(xf).max ? `<p class="small"><b>Your reel is ${Math.round(len)} s. ${fmtName(xf)} allow ${fmtOf(xf).max} s, so the video stops there.</b></p>` : ''}`;
}
A.expFmtPick = d => { S.expFmt = d.v; dropRendered(); refresh(); };
A.expQPick = d => { S.expQ = d.v; dropRendered(); refresh(); };
Object.assign(window.TripEdit, { remakeReel, tlSnap, FORMATS, saveProjectSoon: () => saveProject() }); // handy for testing
