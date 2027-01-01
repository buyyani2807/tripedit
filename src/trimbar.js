/* ---------- draggable trim bar (CapCut / InShot style) ----------
   A filmstrip (video) or waveform (audio) with a start and an end handle. Drag a handle to trim that end, drag the
   kept part to slide it, or tap outside it to move the nearer end there. With fixed:true the kept part has a set
   length (picking which part of a song plays) and the whole window slides. Handles also take arrow keys.
   trimBar(host, { total, a, b, min, max, fixed, draw(cv), onInput(a, b, edge), onChange(a, b, edge) }) → { set, pos } */
const TRIM_FILM = new Map(); // filmstrips already drawn, by clip key, so re-renders don't seek the video again
function trimBar(host, o) {
  if (!host) return null;
  const T = Math.max(0.05, +o.total || 0), min = clamp(o.min ?? 0.3, 0.05, T), max = clamp(o.max ?? T, min, T), step = o.step || 0.05;
  const fmt = t => T >= 60 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}` : t.toFixed(1) + 's';
  let a = 0, b = T;
  const fit = (na, nb, edge) => {
    if (o.fixed) { const len = Math.min(max, T); na = clamp(na, 0, T - len); return [na, na + len]; }
    if (edge === 'a') { na = clamp(na, Math.max(0, nb - max), nb - min); return [na, nb]; }
    if (edge === 'b') { nb = clamp(nb, na + min, Math.min(T, na + max)); return [na, nb]; }
    const len = clamp(nb - na, min, max); na = clamp(na, 0, T - len); return [na, na + len];
  };
  [a, b] = fit(+o.a || 0, o.b == null ? T : +o.b, 'm');
  host.innerHTML = `<div class="trb${o.fixed ? ' fixed' : ''}" role="group" aria-label="${esc(o.label || 'Trim')}">
    <canvas class="trbs" aria-hidden="true"></canvas><i class="trbo l"></i><i class="trbo r"></i>
    <div class="trbw" ${o.fixed ? `tabindex="0" role="slider" aria-label="${esc(o.label || 'Part')}"` : ''}>${o.fixed ? '' : '<button type="button" class="trbh l" role="slider" aria-label="Start"><i></i></button><button type="button" class="trbh r" role="slider" aria-label="End"><i></i></button>'}</div>
    <i class="trbp" hidden></i></div>
    <div class="trbt small"><span class="ta"></span><b class="tl"></b><span class="tb"></span></div>`;
  const bar = $('.trb', host), win = $('.trbw', bar), ol = $('.trbo.l', bar), or = $('.trbo.r', bar), ph = $('.trbp', bar);
  const paint = () => {
    const l = a / T * 100, r = b / T * 100; win.style.left = l + '%'; win.style.width = (r - l) + '%'; ol.style.width = l + '%'; or.style.left = r + '%'; or.style.width = (100 - r) + '%';
    $('.ta', host).textContent = o.fixed ? fmt(0) : fmt(a); $('.tb', host).textContent = o.fixed ? fmt(T) : fmt(b); $('.tl', host).textContent = o.fixed ? `${fmt(a)} – ${fmt(b)}` : `${(b - a).toFixed(1)}s kept`;
    if (o.fixed) { win.setAttribute('aria-valuenow', a.toFixed(1)); win.setAttribute('aria-valuetext', `from ${fmt(a)}`); }
    else for (const [h, v] of [[$('.trbh.l', bar), a], [$('.trbh.r', bar), b]]) { h.setAttribute('aria-valuemin', '0'); h.setAttribute('aria-valuemax', T.toFixed(1)); h.setAttribute('aria-valuenow', v.toFixed(1)); h.setAttribute('aria-valuetext', fmt(v)); }
  };
  paint();
  let raf = 0, last = 'm';
  const input = edge => { last = edge; if (!o.onInput || raf) return; raf = requestAnimationFrame(() => { raf = 0; o.onInput(a, b, last); }); };
  const done = edge => { cancelAnimationFrame(raf); raf = 0; o.onInput?.(a, b, edge); o.onChange?.(a, b, edge); };
  const tAt = x => { const r = bar.getBoundingClientRect(); return clamp((x - r.left) / Math.max(1, r.width), 0, 1) * T; };
  let drag = null;
  bar.addEventListener('pointerdown', e => {
    if (e.button > 0) return; const t = tAt(e.clientX), h = e.target.closest('.trbh');
    let edge = h ? (h.classList.contains('l') ? 'a' : 'b') : e.target.closest('.trbw') || o.fixed ? 'm' : Math.abs(t - a) < Math.abs(t - b) ? 'a' : 'b';
    if (!h && !e.target.closest('.trbw')) { // tap outside the kept part: move the nearer end (or the window) there
      [a, b] = o.fixed ? fit(t - (b - a) / 2, 0, 'm') : edge === 'a' ? fit(t, b, 'a') : fit(a, t, 'b'); paint(); input(edge);
    }
    drag = { edge, t, a, b, id: e.pointerId, moved: false }; bar.classList.add('on'); try { bar.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault();
  });
  bar.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return; const d = tAt(e.clientX) - drag.t; drag.moved = true;
    [a, b] = drag.edge === 'a' ? fit(drag.a + d, drag.b, 'a') : drag.edge === 'b' ? fit(drag.a, drag.b + d, 'b') : fit(drag.a + d, drag.b + d, 'm');
    paint(); input(drag.edge);
  });
  const up = e => { if (!drag || e.pointerId !== drag.id) return; const edge = drag.edge; drag = null; bar.classList.remove('on'); done(edge); };
  bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  let kt = 0;
  bar.addEventListener('keydown', e => {
    const dir = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (!dir) return; e.preventDefault();
    const d = dir * (e.shiftKey ? 1 : 0.1), h = e.target.closest('.trbh'), edge = o.fixed || !h ? 'm' : h.classList.contains('l') ? 'a' : 'b';
    [a, b] = edge === 'a' ? fit(a + d, b, 'a') : edge === 'b' ? fit(a, b + d, 'b') : fit(a + d, b + d, 'm'); paint(); input(edge);
    clearTimeout(kt); kt = setTimeout(() => done(edge), 450);
  });
  // the strip: drawn once the bar has its width on screen
  const cv = $('.trbs', bar);
  requestAnimationFrame(() => { const r = bar.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.max(60, Math.round(r.width * dpr)); cv.height = Math.round(48 * dpr); Promise.resolve(o.draw?.(cv)).catch(() => { }); });
  return { set(na, nb) { [a, b] = fit(na, nb, 'm'); paint(); }, pos(t) { if (t == null) { ph.hidden = true; return; } ph.hidden = false; ph.style.left = clamp(t / T, 0, 1) * 100 + '%'; }, get: () => [a, b] };
}
/* waveform of an AudioBuffer: one bar per few pixels, loudest sample in each */
function trimWave(cv, buf) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height; x.clearRect(0, 0, W, H); if (!buf) return;
  const d = buf.getChannelData(0), d2 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : d, bw = Math.max(2, Math.round(W / 140)), n = Math.floor(W / bw), per = Math.max(1, Math.floor(d.length / n)), pk = new Float32Array(n);
  let top = 1e-4; for (let i = 0; i < n; i++) { let m = 0; const s = i * per, e = Math.min(d.length, s + per), st = Math.max(1, Math.floor(per / 400)); for (let k = s; k < e; k += st) { const v = Math.max(Math.abs(d[k]), Math.abs(d2[k])); if (v > m) m = v; } pk[i] = m; if (m > top) top = m; }
  x.fillStyle = '#7fd6c9'; for (let i = 0; i < n; i++) { const h = Math.max(2, pk[i] / top * (H - 6)); x.fillRect(i * bw + 0.5, (H - h) / 2, bw - 1, h); }
}
/* filmstrip of a video: frames across its whole length. Falls back to the clip's thumbnail if the phone won't seek. */
async function trimFilm(cv, key, src, dur, thumbUrl) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height, hit = TRIM_FILM.get(key);
  if (hit) { x.drawImage(hit, 0, 0, W, H); return; }
  x.fillStyle = '#222634'; x.fillRect(0, 0, W, H);
  const fw = Math.round(H * 0.75), n = Math.max(3, Math.ceil(W / fw));
  const tile = im => { const iw = im.videoWidth || im.naturalWidth || im.width, ih = im.videoHeight || im.naturalHeight || im.height; if (!iw || !ih) return null; const s = Math.max(fw / iw, H / ih), sw = fw / s, sh = H / s; return [(iw - sw) / 2, (ih - sh) / 2, sw, sh]; };
  if (thumbUrl) { const im = new Image(); im.src = thumbUrl; try { await im.decode(); const r = tile(im); if (r) for (let i = 0; i < n; i++) x.drawImage(im, ...r, i * fw, 0, fw, H); } catch (e) { } }
  if (!src || !dur) return;
  TRIM_FILM.busy = (TRIM_FILM.busy || 0) + 1; // the timeline's own frames (vskin.js) wait for this
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = src;
  const wait = (ev, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms); v.addEventListener(ev, () => { clearTimeout(t); res(); }, { once: true }); });
  try {
    if (v.readyState < 2) await wait('loadeddata', 6000);
    for (let i = 0; i < n; i++) {
      if (!cv.isConnected) break; v.currentTime = Math.min(dur - 0.05, (i + 0.5) / n * dur); await wait('seeked', 3000);
      const r = tile(v); if (r) x.drawImage(v, ...r, i * fw, 0, fw, H);
    }
    if (cv.isConnected) { const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(cv, 0, 0); TRIM_FILM.set(key, c); if (TRIM_FILM.size > 30) TRIM_FILM.delete(TRIM_FILM.keys().next().value); }
  } catch (e) { } finally { TRIM_FILM.busy--; v.removeAttribute('src'); v.load(); }
}
/* live look at a frame while a handle is dragged: one hidden video per open trim bar, drawn into the preview canvas */
function trimPeeker(src, cv, crop) {
  let v = null, want = null, busy = false;
  const draw = () => { const x = cv?.getContext('2d'); if (!x || !v.videoWidth) return; const r = crop ? crop(v.videoWidth, v.videoHeight) : null, W = cv.width, H = cv.height; x.fillStyle = '#000'; x.fillRect(0, 0, W, H); if (r) x.drawImage(v, r.x, r.y, r.w, r.h, 0, 0, W, H); else { const s = Math.max(W / v.videoWidth, H / v.videoHeight), w = v.videoWidth * s, h = v.videoHeight * s; x.drawImage(v, (W - w) / 2, (H - h) / 2, w, h); } };
  const next = () => { if (busy || want == null || !v) return; busy = true; const t = want; want = null; v.currentTime = t; };
  return {
    show(t) { if (!src || !cv) return; if (!v) { v = document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = src; v.onseeked = () => { busy = false; draw(); next(); }; v.onloadeddata = () => next(); } want = Math.max(0, t); if (v.readyState >= 1) next(); },
    stop() { if (v) { v.onseeked = v.onloadeddata = null; v.removeAttribute('src'); v.load(); v = null; } },
  };
}
