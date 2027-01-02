/* ---------- Video editor and Reel Studio: drawing on the video (Jan 2027) ----------
   Draw (main tools): the picture stops, the timeline makes way, and a finger or mouse draws on it. ✓ turns the lines into one layer
   (kind 'draw') with its own bar on the timeline, so it is moved, sized, timed, copied, keyframed and undone like a text.
   L.s = lines [{ c: colour, w: width, k: pen, p: [x,y,x,y…] }] around the layer's middle, measured in the picture's short side, so they
   fit any export size. V.drw = the drawing that is being made: { s: new lines, id: the layer they are added to, if any }. */
const VPEN = { pen: 'Pen', marker: 'Marker', neon: 'Neon', dots: 'Dots', arrow: 'Arrow' };
const VDRAW_ANIM = { none: 'Still', write: 'Draws itself', pop: 'Pop', fade: 'Fade', slide: 'Slide up', zoom: 'Zoom' };
const vdw = s => s.w * (s.k === 'marker' ? 2.2 : 1);
/* how long a line is; kept, because it is asked for on every frame */
const vDrLen = new WeakMap(), vDrBox = new WeakMap();
function vDrawLen(s) { let n = vDrLen.get(s); if (n == null) { n = 0.03; for (let i = 2; i < s.p.length; i += 2) n += Math.hypot(s.p[i] - s.p[i - 2], s.p[i + 1] - s.p[i - 1]); vDrLen.set(s, n); } return n; }
function vDrawCut(p, len) { // the first len of a line
  const o = [p[0], p[1]]; let n = 0.03; for (let i = 2; i < p.length; i += 2) { const d = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); if (n + d >= len) { const k = d ? clamp((len - n) / d, 0, 1) : 0; if (k > 0) o.push(p[i - 2] + (p[i] - p[i - 2]) * k, p[i - 1] + (p[i + 1] - p[i - 1]) * k); return o; } n += d; o.push(p[i], p[i + 1]); } return o;
}
function vDrawLine(x, s, u, len = 1e9) {
  const w = Math.max(1, vdw(s) * u), p = len < vDrawLen(s) ? vDrawCut(s.p, len) : s.p, n = p.length, a0 = x.globalAlpha; x.save(); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = x.fillStyle = s.c;
  const path = () => { // smoothed: the curve goes through the middle of each step
    x.beginPath(); x.moveTo(p[0] * u, p[1] * u); for (let i = 2; i < n - 2; i += 2) x.quadraticCurveTo(p[i] * u, p[i + 1] * u, (p[i] + p[i + 2]) / 2 * u, (p[i + 1] + p[i + 3]) / 2 * u);
    if (n > 2) x.lineTo(p[n - 2] * u, p[n - 1] * u); else x.lineTo(p[0] * u + 0.01, p[1] * u);
    if (s.k === 'arrow' && n > 2) { // the head points the way the last bit of the line went
      const ex = p[n - 2], ey = p[n - 1], H = Math.max(s.w * 4.2, 0.03); let i = n - 4; while (i > 0 && Math.hypot(ex - p[i], ey - p[i + 1]) < H * 0.8) i -= 2; const a = Math.atan2(ey - p[i + 1], ex - p[i]);
      for (const d of [-1, 1]) { x.moveTo((ex - Math.cos(a + d * 0.55) * H) * u, (ey - Math.sin(a + d * 0.55) * H) * u); x.lineTo(ex * u, ey * u); } }
  };
  const go = (k, a, col) => { x.globalAlpha = a0 * a; x.lineWidth = w * k; if (col) x.strokeStyle = col; path(); x.stroke(); };
  if (s.k === 'neon') { go(3.6, 0.1); go(2.5, 0.16); go(1.7, 0.3); go(1, 1); go(0.42, 0.9, '#fff'); } // a glow made of lines: a blurred shadow on every frame is slow on phones
  else { if (s.k === 'dots') x.setLineDash([0.001, w * 2.1]); go(1, s.k === 'marker' ? 0.55 : 1); }
  x.restore();
}
/* the box around the lines: [left, top, right, bottom] */
function vDrawBox(list) {
  let b = vDrBox.get(list); if (b) return b; b = [1e9, 1e9, -1e9, -1e9];
  for (const s of list) { const m = vdw(s) * (s.k === 'neon' ? 1.2 : 0.5) + (s.k === 'arrow' ? s.w * 2 : 0); for (let i = 0; i < s.p.length; i += 2) { b[0] = Math.min(b[0], s.p[i] - m); b[1] = Math.min(b[1], s.p[i + 1] - m); b[2] = Math.max(b[2], s.p[i] + m); b[3] = Math.max(b[3], s.p[i + 1] + m); } }
  vDrBox.set(list, b); return b;
}
/* Draws itself: the lines one after the other at an even pace, done by 60% of the time it shows */
const vDrawAll = L => L.s.reduce((n, s) => n + vDrawLen(s), 0), vDrawTime = L => clamp(vDrawAll(L) / 1.2, 0.4, Math.max(0.4, (L.t1 - L.t0) * 0.6));
function vDrawLayer(pl, L, t) {
  const { ctx, W, H } = pl, u = Math.min(W, H), on = V.drw?.id === L.id && !pl.playing; if (on) L = { ...vKfAt(vLayer(L.id) || L, t), anim: 'none' }; if (!L.s?.length) return;
  const lt = t - L.t0, inp = clamp(lt / 0.35, 0, 1), ez = 1 - (1 - inp) ** 3; let a = clamp(L.op ?? 1, 0, 1) * (on || L.anim === 'none' ? 1 : clamp((L.t1 - t) / 0.25, 0, 1)), sc = L.size || 1, dy = 0, left = 1e9;
  if (L.anim === 'pop') { sc *= inp < 1 ? 0.3 + 0.7 * ez + Math.sin(inp * Math.PI) * 0.18 : 1; a *= Math.min(1, inp * 3); } else if (L.anim === 'fade') a *= inp; else if (L.anim === 'slide') { dy = (1 - ez) * H * 0.08; a *= inp; } else if (L.anim === 'zoom') { sc *= 2.2 - 1.2 * ez; a *= inp; } else if (L.anim === 'write') left = vDrawAll(L) * lt / vDrawTime(L);
  if (a > 0.01) { ctx.save(); ctx.globalAlpha = a; ctx.translate(L.x * W, L.y * H + dy); ctx.rotate((L.rot || 0) * Math.PI / 180); ctx.scale(sc, sc); for (const s of L.s) { if (left <= 0) break; vDrawLine(ctx, s, u, left); left -= vDrawLen(s); } ctx.restore(); }
  const b = vDrawBox(L.s), r = (L.rot || 0) * Math.PI / 180, mx = (b[0] + b[2]) / 2 * sc * u, my = (b[1] + b[3]) / 2 * sc * u, cx = L.x * W + mx * Math.cos(r) - my * Math.sin(r), cy = L.y * H + dy + mx * Math.sin(r) + my * Math.cos(r), w = (b[2] - b[0]) * sc * u, h = (b[3] - b[1]) * sc * u;
  if (on) return; pl.lboxes.push({ id: L.id, x: (cx - w / 2) / W, y: (cy - h / 2) / H, w: w / W, h: h / H });
  if (!pl.playing && V.lsel === L.id) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(r); ctx.setLineDash([u * 0.012, u * 0.009]); ctx.lineWidth = Math.max(2, u * 0.003); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.strokeRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8); ctx.restore(); }
}

/* ----- drawing ----- */
const vPenNow = () => V.pen = V.pen || { k: 'pen', c: '#ff4f7b', w: 0.014, self: false };
function vDrawPanel() {
  const p = vPenNow(), own = !VTC.includes(p.c);
  return `<div class="tlopt drp">${vChips('vDrPen', 'k', VPEN, p.k)}
    <div class="row swr">${VTC.map(c => `<button class="sw8" data-act="vDrCol" data-v="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${p.c === c}"></button>`).join('')}<label class="sw8 swx" style="${own ? `background:${p.c}` : ''}" aria-pressed="${own}"><input type="color" value="${p.c}" data-inp="vDrPick" aria-label="Any colour"></label></div>
    <div class="drw2">${vSld('Thickness', 'vDrW', 'vDrN', 'w', 2, 50, 1, Math.round(p.w * 1000), Math.round(p.w * 1000))}<label class="ck small"><input type="checkbox" data-chg="vDrSelf" ${p.self ? 'checked' : ''}> Draws itself when it plays</label></div>
    ${V.ed ? '' : '<div class="row"><button class="btn sm" data-act="vDrUndo">Undo line</button><button class="btn sm primary" data-act="vSheetDone">Done</button></div>'}</div>`;
}
const vDrawHead = () => '<button class="vsall" data-act="vDrUndo" id="vDrUndo">Undo line</button><button class="vsall" data-act="vDrClear" id="vDrClear">Clear</button>';
let vDrRO = null;
/* puts the sheet of glass over the preview that the lines are drawn on; the video under it isn't drawn again for every move */
function vDrawMount() {
  const pl = $('#vpv')?.parentElement, old = $('#vdrw'); if (V.tool !== 'draw' || !pl || !V.plan) { vDrRO?.disconnect(); vDrRO = null; old?.remove(); return; }
  V.drw = V.drw || { s: [], id: null }; vDrawBtns(); if (old && old.parentElement === pl) return vDrawShow(); old?.remove(); vPause();
  const c = document.createElement('canvas'); c.id = 'vdrw'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Draw here'); pl.append(c); let cur = null, raf = 0;
  const show = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(vDrawShow); };
  const pt = e => { const r = c.getBoundingClientRect(), u = Math.min(r.width, r.height); return vDrawIn((e.clientX - r.left - r.width / 2) / u, (e.clientY - r.top - r.height / 2) / u, r.width / u, r.height / u); };
  c.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  c.onpointerdown = e => { if (cur || e.button > 0 || V.busy || V.recording) return; e.preventDefault(); if (V.player) vPause(); const p = vPenNow(), k = vDrawBase(); cur = { id: e.pointerId, s: { c: p.c, w: +(p.w / (k?.size || 1)).toFixed(5), k: p.k, p: pt(e) } }; V.drw.s.push(cur.s); try { c.setPointerCapture(e.pointerId); } catch (err) { } show(); };
  c.onpointermove = e => {
    if (!cur || e.pointerId !== cur.id) return; const q = cur.s.p, far = 0.004 / (vDrawBase()?.size || 1);
    for (const v of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const a = pt(v), n = q.length; if (Math.hypot(a[0] - q[n - 2], a[1] - q[n - 1]) >= far) { q.push(...a); vDrLen.delete(cur.s); } } show();
  };
  c.onpointerup = c.onpointercancel = e => { if (!cur || e.pointerId !== cur.id) return; cur = null; show(); vDrawBtns(); };
  vDrRO?.disconnect(); if (window.ResizeObserver) { vDrRO = new ResizeObserver(vDrawShow); vDrRO.observe(c); } vDrawShow(); V.poster?.frame(V.tlT || 0, false);
  if (!V.ed) pl.scrollIntoView({ block: 'nearest' }); // the page layout has its tools under the picture
}
/* adding to a drawing that was moved, sized or turned: new points are measured in that drawing's own space */
const vDrawBase = () => { const L = V.drw?.id && vLayer(V.drw.id); return L ? vKfAt(L, V.tlT || 0) : null; };
const vR4 = v => Math.round(v * 1e4) / 1e4;
function vDrawIn(x, y, W, H) { const B = vDrawBase(); if (!B) return [vR4(x), vR4(y)]; const a = -(B.rot || 0) * Math.PI / 180, z = B.size || 1; x -= (B.x - 0.5) * W; y -= (B.y - 0.5) * H; return [vR4((x * Math.cos(a) - y * Math.sin(a)) / z), vR4((x * Math.sin(a) + y * Math.cos(a)) / z)]; }
function vDrawShow() {
  const c = $('#vdrw'); if (!c || !V.drw) return; const k = Math.min(2, devicePixelRatio || 1), W = Math.round(c.clientWidth * k), H = Math.round(c.clientHeight * k); if (!W) return; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const x = c.getContext('2d'), u = Math.min(W, H), B = vDrawBase(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); if (B) { x.translate(B.x * W, B.y * H); x.rotate((B.rot || 0) * Math.PI / 180); x.scale(B.size || 1, B.size || 1); } else x.translate(W / 2, H / 2);
  for (const s of V.drw.s) vDrawLine(x, s, u);
}
function vDrawBtns() { for (const id of ['#vDrUndo', '#vDrClear']) { const b = $(id); if (b) b.disabled = !V.drw?.s.length; } }
/* leaving the Draw tool, by ✓ or by opening anything else, keeps what was drawn. Runs at the start of vPaintTL */
function vDrawLeave() {
  const D = V.drw; if (!D || V.tool === 'draw') return; V.drw = null; const alone = V.tool == null && !(V.sel >= 0) && !V.asel && !V.lsel, old = D.id && vLayer(D.id);
  if (!D.s.length) { if (old && alone) V.lsel = old.id; return; }
  vPushHist(); let L = old;
  if (old) old.s = [...old.s, ...D.s];
  else {
    const c = $('#vpv'), W = c?.width || 9, H = c?.height || 16, u = Math.min(W, H), b = vDrawBox(D.s), mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2, t0 = Math.min(V.tlT || 0, Math.max(0, V.plan.total - 0.6)), p = vPenNow();
    for (const s of D.s) s.p = s.p.map((v, i) => vR4(v - (i % 2 ? my : mx)));
    L = { id: 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kind: 'draw', text: 'Drawing', s: [...D.s], t0, t1: Math.min(V.plan.total, t0 + 3), x: 0.5 + mx * u / W, y: 0.5 + my * u / H, size: 1, rot: 0, anim: p.self ? 'write' : 'none' }; V.layers.push(L);
    if (p.self && alone) V.tlT = Math.min(L.t1 - 0.05, t0 + vDrawTime(L) + 0.05); // the white line goes to where it is all there
  }
  V.out = null; if (alone) V.lsel = L.id; setTimeout(() => { if (V.plan && !V.player) vSeekPv(V.tlT || 0); }, 0);
}
function vDrawLayerExtra(L) {
  const cs = new Set(L.s.map(s => s.c)); return `<div class="row"><button class="btn sm" data-act="vDrMore">${TLI.draw}Draw more</button></div><div class="row swr">${VTC.map(c => `<button class="sw8" data-act="vDrTint" data-v="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${cs.size === 1 && cs.has(c)}"></button>`).join('')}</div>`;
}
const vDrPress = (act, v) => document.querySelectorAll(`[data-act=${act}]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
A.vDrPen = d => { vPenNow().k = d.v; vDrPress('vDrPen', d.v); };
A.vDrCol = d => { vPenNow().c = d.v; vDrPress('vDrCol', d.v); const x = $('.swx'); if (x) { x.style.background = ''; x.setAttribute('aria-pressed', 'false'); } };
A.vDrPick = (d, el) => { vPenNow().c = el.value; vDrPress('vDrCol', ''); const x = $('.swx'); x.style.background = el.value; x.setAttribute('aria-pressed', 'true'); };
A.vDrN = (d, el) => { vPenNow().w = el.value / 1000; const l = $('#vDrW'); if (l) l.textContent = el.value; };
A.vDrSelf = (d, el) => { vPenNow().self = el.checked; };
A.vDrUndo = () => { if (!V.drw) return; V.drw.s.pop(); vDrawShow(); vDrawBtns(); };
A.vDrClear = () => { if (!V.drw) return; V.drw.s.length = 0; vDrawShow(); vDrawBtns(); };
A.vDrMore = () => { const L = vLayer(V.lsel); if (L?.kind !== 'draw') return; V.drw = { s: [], id: L.id }; V.lsel = null; V.tool = 'draw'; vPaintTL(); };
A.vDrTint = d => lEdit(L => { L.s = L.s.map(s => ({ ...s, c: d.v })); });
/* while drawing, the editor's keys work on the lines */
document.addEventListener('keydown', e => {
  if (!V.drw || V.tool !== 'draw' || S.view !== 'vlog' || e.target.matches?.('input:not([type=range]):not([type=checkbox]),textarea,select')) return; const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') A.vDrUndo(); else if (k === 'enter' && !e.target.closest?.('button')) A.vSheetDone(); else if (!['s', 'delete', 'backspace'].includes(k) && !(k === ' ' && !e.target.closest?.('button,input'))) return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);
Object.assign(window.TripEdit, { vDrawLayer, vDrawLen, vDrawBox, vDrawTime });
