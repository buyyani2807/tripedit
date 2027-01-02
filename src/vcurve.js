/* ---------- Video editor and Reel Studio: a speed curve shaped by hand (Jan 2027) ----------
   Speed > Speed curve > My own. The line runs along the clip's footage (left = its start) and its height is the real speed there,
   0.2x to 5x. Unlike the ready-made curves, the clip gets longer where it is slowed and shorter where it is sped up.
   Kept on the segment as g.cv = "u:x,speed;x,speed…" with g.sp = the average speed, so g.dur * g.sp is still the stretch of footage
   and everything that plays, mixes or exports a clip works as it does for the ready-made ones. g.sp0 = the speed it had before. */
const VCV_MIN = 0.2, VCV_MAX = 5, VCV_MOST = 12, VCV_GAP = 0.03;
const vCvPts = id => id.slice(2).split(';').map(p => p.split(',').map(Number));
const vCvId = pts => 'u:' + pts.map(([x, v]) => `${+x.toFixed(4)},${+clamp(v, VCV_MIN, VCV_MAX).toFixed(3)}`).join(';');
/* the speed at a place in the footage: an eased line between the points, even in "twice as fast / half as fast" steps */
function vCvAt(pts, x) {
  if (x <= pts[0][0]) return pts[0][1]; const n = pts.length - 1; if (x >= pts[n][0]) return pts[n][1];
  let k = 0; while (x > pts[k + 1][0]) k++; const [x0, a] = pts[k], [x1, b] = pts[k + 1], p = (x - x0) / (x1 - x0), e = (1 - Math.cos(Math.PI * p)) / 2; return a * (b / a) ** e;
}
/* the table the player, the sound mix and the captions read: place and relative speed at even steps of playing time; mean = average speed */
function vCvTab(pts) {
  const M = 1024, T = [0]; for (let i = 1, r0 = 1 / vCvAt(pts, 0); i <= M; i++) { const r = 1 / vCvAt(pts, i / M); T.push(T[i - 1] + (r0 + r) / 2 / M); r0 = r; }
  const all = T[M], mean = 1 / all, pos = [], rate = []; let k = 0;
  for (let i = 0; i <= VCN2; i++) { const t = all * i / VCN2; while (k < M - 1 && T[k + 1] < t) k++; const x = i === VCN2 ? 1 : (k + (t - T[k]) / (T[k + 1] - T[k])) / M; pos.push(x); rate.push(vCvAt(pts, x) / mean); }
  return { pos, rate, mean };
}
/* gives a clip this curve: same footage, new length. B-roll laid over it stays over the same words */
function vCvPut(s, pts) {
  const span = s.dur * (s.sp || 1), old = vCv(s), id = vCvId(pts), { mean } = vCurveTab(id), d = span / mean;
  for (const c of s.cuts || []) c.at = vCurveInv(id, old ? vCurvePos(old, c.at / s.dur) : c.at / s.dur) * d;
  if (!vCvHand(old)) s.sp0 = s.sp || 1; s.cv = id; s.sp = mean; s.dur = d;
}
/* back to the one speed it had before */
function vCvOff(s) {
  if (!vCvHand(s.cv)) return; const span = s.dur * s.sp, sp = s.sp0 || 1, d = span / sp, cv = s.cv;
  for (const c of s.cuts || []) c.at = vCurvePos(cv, c.at / s.dur) * d; s.dur = d; s.sp = sp; delete s.cv; delete s.sp0;
}
/* the part of a curve between two places; outside the old footage it goes on at the speed of its end */
function vCvCrop(pts, x0, x1) { const w = x1 - x0; return [[0, vCvAt(pts, x0)], ...pts.filter(([x]) => x > x0 + w * 0.01 && x < x1 - w * 0.01).map(([x, v]) => [(x - x0) / w, v]), [1, vCvAt(pts, x1)]]; }
/* s was cut into a and b, lt seconds in: each half keeps its part of the curve */
function vCvSplit(s, a, b, lt) {
  const pts = vCvPts(s.cv), span = s.dur * s.sp, p = vCurvePos(s.cv, lt / s.dur);
  Object.assign(a, { cv: vCvId(vCvCrop(pts, 0, p)), sp: span * p / lt, sp0: s.sp0 }); Object.assign(b, { cv: vCvId(vCvCrop(pts, p, 1)), in: s.in + span * p, sp: span * (1 - p) / (s.dur - lt), sp0: s.sp0 });
}
/* trimming moves the ends; a slow moment stays on the same moment of the footage */
function vCvTrim(s, a, b, edge) {
  const span = s.dur * s.sp, pts = vCvCrop(vCvPts(s.cv), (a - s.in) / span, (b - s.in) / span), id = vCvId(pts), { mean } = vCurveTab(id);
  vEdit(() => { Object.assign(s, { in: a, cv: id, sp: mean, dur: (b - a) / mean }); s.cuts = (s.cuts || []).filter(x => x.at < s.dur - 0.5); V.tlT = edge === 'b' ? s.start + s.dur - 0.05 : s.start; });
}
/* My own: starts from the ready-made curve that is on, or from a level line at the clip's speed */
function vCvStart(s) {
  if (vCvHand(vCv(s))) return; const id = vCv(s), sp = s.sp || 1, v = x => clamp(x, VCV_MIN, VCV_MAX); let pts = [0, 0.25, 0.5, 0.75, 1].map(x => [x, v(sp)]);
  if (id) { const n = VCURVE[id][1].length - 1; pts = VCURVE[id][1].map((_, i) => [vCurvePos(id, i / n), v(vCurveRate(id, i / n) * sp)]).filter(([x], i, l) => !i || i === n || x - l[i - 1][0] > VCV_GAP && 1 - x > VCV_GAP); }
  V.cvp = Math.floor(pts.length / 2); V.cvShow = 1; vEdit(P => vCvPut(P.segs[V.sel], pts));
}

/* ----- the graph ----- */
const vCvY = v => 0.5 - Math.log(v) / Math.log(VCV_MAX) / 2, vCvV = y => VCV_MAX ** clamp(1 - 2 * y, -1, 1), vCvName = v => `${v < 1 ? v.toFixed(2).replace(/0$/, '') : v.toFixed(1)}×`;
function vCvPanel(s) {
  const own = vCvHand(s.cv), { none, ...rest } = VCURVE, chips = vChips('vCurve', 'cv', { none, hand: ['✎ My own'], ...rest }, own ? 'hand' : s.cv || 'none'); if (!own) return chips;
  return `${chips}<div class="cvbox"><div class="cvax" aria-hidden="true" data-noi18n><span>5×</span><span>1×</span><span>0.2×</span></div><div class="cvg" id="vCvG"></div></div>
    <p class="small cvlen"><span class="muted">Clip length</span> <b id="vCvLen" data-noi18n></b></p>
    <div class="row"><button class="btn sm" data-act="vCvAdd">Add a point at the white line</button><button class="btn sm" data-act="vCvDel" id="vCvDel">Remove point</button><button class="btn sm ghost" data-act="vCvFlat">Level the line</button></div>
    <p class="small muted">Drag a point up to go faster, down to go slower. Tap the line to add one.${s.kind === 'talk' ? ' Voices change pitch with the speed.' : ''}</p>`;
}
let vCvPeek = null, vCvRaf = 0;
function vCvMount(s, c) {
  vCvPeek?.stop(); vCvPeek = null; cancelAnimationFrame(vCvRaf); const g = $('#vCvG'); if (!g || !s || !vCvHand(s.cv)) return;
  const span = s.dur * s.sp, orig = vCvPts(s.cv), PAD = 14; let pts = orig.map(p => [...p]), drag = null, last = -1;
  V.cvp = clamp(V.cvp ?? 0, 0, pts.length - 1);
  g.innerHTML = `<div class="cvf" aria-hidden="true"></div><canvas aria-hidden="true"></canvas><i class="cvh" aria-hidden="true"></i><div class="cvp"></div>`;
  const cv = $('canvas', g), hold = $('.cvp', g), line = $('.cvh', g), film = $('.cvf', g), box = () => ({ w: g.clientWidth - PAD * 2, h: g.clientHeight - PAD * 2 });
  film.innerHTML = vFilmTiles({ ...s, cv: '' }, Math.max(40, box().w)); if (!film.innerHTML && c?.thumb) film.style.backgroundImage = `url('${c.thumb}')`;
  const draw = () => {
    const W = g.clientWidth, H = g.clientHeight, k = Math.min(3, devicePixelRatio || 1), { w, h } = box(); if (w < 20) return; if (cv.width !== Math.round(W * k)) { cv.width = Math.round(W * k); cv.height = Math.round(H * k); }
    const x = cv.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H); x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,.16)';
    for (const v of [VCV_MAX, 1, VCV_MIN]) { const y = PAD + vCvY(v) * h; x.setLineDash(v === 1 ? [4, 4] : []); x.beginPath(); x.moveTo(PAD, y); x.lineTo(W - PAD, y); x.stroke(); } x.setLineDash([]);
    const path = () => { x.beginPath(); for (let i = 0; i <= w; i += 2) x.lineTo(PAD + i, PAD + vCvY(vCvAt(pts, i / w)) * h); x.lineTo(PAD + w, PAD + vCvY(pts[pts.length - 1][1]) * h); };
    path(); x.lineTo(PAD + w, PAD + h / 2); x.lineTo(PAD, PAD + h / 2); x.closePath(); x.fillStyle = 'rgba(255,79,123,.2)'; x.fill(); path(); x.lineWidth = 2.5; x.lineJoin = 'round'; x.strokeStyle = '#ff4f7b'; x.stroke();
    if (hold.children.length !== pts.length) hold.innerHTML = pts.map(() => '<button type="button" role="slider" data-noi18n aria-valuemin="0.2" aria-valuemax="5"><b></b></button>').join('');
    pts.forEach(([px, v], i) => { const b = hold.children[i], top = PAD + vCvY(v) * h, t = vCvName(v); b.style.left = PAD + px * w + 'px'; b.style.top = top + 'px'; b.className = `${i === V.cvp ? 'on' : ''}${top < 40 ? ' lo' : ''}${px < 0.06 ? ' l' : px > 0.94 ? ' r' : ''}`; b.firstChild.textContent = t; b.setAttribute('aria-label', `Point ${i + 1}`); b.setAttribute('aria-valuenow', v.toFixed(2)); b.setAttribute('aria-valuetext', t); });
    const d = span / vCvTab(pts).mean, l = $('#vCvLen'); if (l) l.textContent = `${d.toFixed(1)}s (${vCvName(span / d)})`; const del = $('#vCvDel'); if (del) del.disabled = V.cvp <= 0 || V.cvp >= pts.length - 1;
  };
  /* a changed line becomes one undo step, with the white line on the point that moved */
  const keep = () => { const at = pts[V.cvp][0], i = V.sel; if (vCvId(pts) === s.cv) return; vEdit(P => { const q = P.segs[i]; vCvPut(q, pts); V.tlT = P.segs.slice(0, i).reduce((n, x) => n + x.dur, 0) + clamp(vCurveInv(q.cv, at) * q.dur, 0, q.dur - 0.05); }); };
  const look = () => { if (!c?.url) return; if (V.player) vPause(); vCvPeek = vCvPeek || trimPeeker(c.url, $('#vpv')); vCvPeek.show(Math.min(s.in + pts[V.cvp][0] * span, (c.dur || 1e9) - 0.05)); };
  const set = (i, x, v) => { const end = !i || i === pts.length - 1; if (Math.abs(vCvY(v) - 0.5) < 0.025) v = 1; pts[i] = [end ? pts[i][0] : clamp(x, pts[i - 1][0] + VCV_GAP, pts[i + 1][0] - VCV_GAP), clamp(v, VCV_MIN, VCV_MAX)]; };
  const add = x => { // on the line, if there is room for it
    const i = pts.findIndex(p => p[0] > x); if (i < 1 || pts.length >= VCV_MOST || x - pts[i - 1][0] < VCV_GAP || pts[i][0] - x < VCV_GAP) return false; pts.splice(i, 0, [x, vCvAt(pts, x)]); V.cvp = i; return true; };
  const at = e => { const r = g.getBoundingClientRect(), { w, h } = box(); return [(e.clientX - r.left - PAD) / w, (e.clientY - r.top - PAD) / h, w, h]; };
  g.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); // no page scroll, zoom or text selection under the finger
  g.onpointerdown = e => {
    if (drag || V.busy || V.recording) return; const [x, y, w, h] = at(e); if (V.player) vPause();
    const near = pts.map(([px, v], i) => [Math.hypot((px - x) * w, (vCvY(v) - y) * h), i]).sort((a, b) => a[0] - b[0])[0]; let made = false;
    if (near[0] < 30) V.cvp = near[1]; else { made = add(clamp(x, 0, 1)); if (!made) V.cvp = pts.map(([px], i) => [Math.abs(px - x), i]).sort((a, b) => a[0] - b[0])[0][1]; }
    const p = pts[V.cvp]; drag = { id: e.pointerId, i: V.cvp, dx: p[0] - x, dy: vCvY(p[1]) - y, cx: e.clientX, cy: e.clientY, moved: made }; try { g.setPointerCapture(e.pointerId); } catch (err) { } draw(); look();
  };
  g.onpointermove = e => { if (!drag || e.pointerId !== drag.id) return; if (!drag.moved && Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) < 4) return; drag.moved = true; const [x, y] = at(e), x0 = pts[drag.i][0]; set(drag.i, x + drag.dx, vCvV(y + drag.dy)); draw(); if (pts[drag.i][0] !== x0) look(); };
  g.onpointerup = g.onpointercancel = e => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (d.moved && vCvId(pts) !== s.cv) return keep(); vCvPeek?.stop(); vCvPeek = null; vPlayAt(s.start + clamp(vCurveInv(s.cv, pts[d.i][0]) * s.dur, 0, s.dur - 0.05)); };
  hold.addEventListener('focusin', e => { const i = [...hold.children].indexOf(e.target); if (i >= 0 && i !== V.cvp) { V.cvp = i; draw(); } });
  hold.addEventListener('keydown', e => {
    const i = V.cvp, [x, v] = pts[i], k = { ArrowUp: [0, 1.1], ArrowDown: [0, 1 / 1.1], ArrowLeft: [-0.02, 1], ArrowRight: [0.02, 1] }[e.key];
    if (k) { e.preventDefault(); e.stopPropagation(); pts[i] = [i && i < pts.length - 1 ? clamp(x + k[0], pts[i - 1][0] + VCV_GAP, pts[i + 1][0] - VCV_GAP) : x, clamp(v * k[1], VCV_MIN, VCV_MAX)]; keep(); $('#vCvG .cvp')?.children[i]?.focus(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); A.vCvDel(); }
  });
  V.cvg = { add: x => { if (!add(x)) return toast(pts.length >= VCV_MOST ? 'That is as many points as a curve can have' : 'There is a point here already'); keep2(); }, del: () => { if (V.cvp <= 0 || V.cvp >= pts.length - 1) return; pts.splice(V.cvp, 1); V.cvp = Math.max(1, V.cvp - 1); keep2(); }, flat: () => { pts = [0, 0.25, 0.5, 0.75, 1].map(x => [x, 1]); V.cvp = 2; keep2(); } };
  const keep2 = () => { V.cvp = clamp(V.cvp, 0, pts.length - 1); const t = V.tlT; if (vCvId(pts) === s.cv) return draw(); vEdit(P => { vCvPut(P.segs[V.sel], pts); V.tlT = t; }); };
  const run = () => { if (!g.isConnected) return; const t = V.tlT || 0; if (t !== last) { last = t; const q = (t - s.start) / s.dur; line.hidden = q < -0.001 || q > 1.001; line.style.left = PAD + vCurvePos(s.cv, q) * box().w + 'px'; } vCvRaf = requestAnimationFrame(run); };
  draw(); run(); if (V.cvShow || vKept?.key !== vPanelKey()) { V.cvShow = 0; const sb = g.closest('.vsbd'), ch = g.closest('.tlopt')?.querySelector('.chips'); if (sb && ch) sb.scrollTop += ch.getBoundingClientRect().top - sb.getBoundingClientRect().top - 2; } // the graph is what people come for
  if (window.ResizeObserver) new ResizeObserver(() => { if (g.isConnected) { last = -1; draw(); } }).observe(g);
}
A.vCvAdd = () => { const s = V.plan?.segs[V.sel]; if (!s || !V.cvg) return; const q = ((V.tlT || 0) - s.start) / s.dur; if (q <= 0 || q >= 1) return toast('Move the white line inside this clip first'); V.cvg.add(vCurvePos(s.cv, q)); };
A.vCvDel = () => V.cvg?.del();
A.vCvFlat = () => V.cvg?.flat();
Object.assign(window.TripEdit, { vCvTab, vCvPut, vCvPts, vCurveInv, vCurveRate }); // handy for testing
