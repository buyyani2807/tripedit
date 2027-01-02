/* ---------- Reel Studio pro tools (the editing tools people know from CapCut): speed curves, freeze frame, clip sound,
   voice effects, adjust, in/out animations, keyframes, overlay blend / opacity / green screen / shapes, save a frame.
   All on the device, all free. ---------- */

/* ----- sound ----- */
const VVFX = { none: 'None', chipmunk: 'Chipmunk', deep: 'Deep voice', giant: 'Giant', robot: 'Robot', alien: 'Alien', echo: 'Echo', hall: 'Big hall', phone: 'Telephone', mega: 'Megaphone' };
const VVFX_TAIL = { echo: 1.5, hall: 2.5 }; // seconds of echo kept after the sound ends (voiceover, audio files)
function vSliceBuf(ab, from, len) {
  const sr = ab.sampleRate, a = Math.max(0, Math.floor(from * sr)), n = Math.max(1, Math.min(ab.length - a, Math.ceil(len * sr))), out = new AudioBuffer({ length: n, numberOfChannels: ab.numberOfChannels, sampleRate: sr });
  for (let ch = 0; ch < ab.numberOfChannels; ch++) out.getChannelData(ch).set(ab.getChannelData(ch).subarray(a, a + n));
  return out;
}
/* volume with a short de-click (or the chosen fade) at each end */
function vFades(gp, a, b, vol, fi = 0, fo = 0) {
  const f = 0.008, i = Math.min(Math.max(f, +fi || 0), (b - a) / 2), o = Math.min(Math.max(f, +fo || 0), (b - a) / 2);
  gp.setValueAtTime(0, a); gp.linearRampToValueAtTime(vol, a + i); gp.setValueAtTime(vol, Math.max(a + i, b - o)); gp.linearRampToValueAtTime(0, b);
}
/* pitch shift that keeps the length (overlapping grains, each read faster or slower around the same moment) */
function vPitchShift(buf, ratio) {
  const N = 2048, H = 512, L = buf.length, out = new AudioBuffer({ length: L, numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate }), w = new Float32Array(N);
  for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const x = buf.getChannelData(ch), y = out.getChannelData(ch), nm = new Float32Array(L);
    for (let s = -N; s < L; s += H) for (let i = 0; i < N; i++) {
      const o = s + i; if (o < 0 || o >= L) continue; const p = s + N / 2 + (i - N / 2) * ratio, k = Math.floor(p); if (k < 0 || k + 1 >= L) continue;
      y[o] += (x[k] + (x[k + 1] - x[k]) * (p - k)) * w[i]; nm[o] += w[i];
    }
    for (let i = 0; i < L; i++) if (nm[i] > 1e-3) y[i] /= nm[i];
  }
  return out;
}
function vShaper(oc, k) { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = (1 + k) * x / (1 + k * Math.abs(x)); } const s = oc.createWaveShaper(); s.curve = c; return s; }
function vFxChain(oc, fx, out) {
  const inp = oc.createGain(), node = (n, ...to) => { to.forEach(t => n.connect(t)); return n; };
  const ring = (f, mixDry) => { const g = oc.createGain(); g.gain.value = 0; const o = oc.createOscillator(); o.frequency.value = f; o.connect(g.gain); o.start(); inp.connect(g); if (mixDry) { const d = oc.createGain(); d.gain.value = mixDry; inp.connect(d); d.connect(out); } return g; };
  const band = (lo, hi) => { const a = oc.createBiquadFilter(); a.type = 'highpass'; a.frequency.value = lo; const b = oc.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = hi; inp.connect(a); a.connect(b); return b; };
  switch (fx) {
    case 'robot': { const g = ring(55), d = oc.createDelay(0.05), fb = oc.createGain(); d.delayTime.value = 0.009; fb.gain.value = 0.55; g.connect(out); g.connect(d); d.connect(fb); fb.connect(d); d.connect(out); break; }
    case 'alien': { const g = ring(32, 0.5); const m = oc.createGain(); m.gain.value = 0.8; g.connect(m); m.connect(out); break; }
    case 'echo': case 'hall': {
      const dry = oc.createGain(); dry.gain.value = fx === 'hall' ? 0.75 : 1; inp.connect(dry); dry.connect(out);
      if (fx === 'echo') { const d = oc.createDelay(1), lp = oc.createBiquadFilter(), fb = oc.createGain(), wet = oc.createGain(); d.delayTime.value = 0.28; lp.type = 'lowpass'; lp.frequency.value = 3000; fb.gain.value = 0.42; wet.gain.value = 0.6; inp.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); wet.connect(out); }
      else { const cv = oc.createConvolver(), sr = oc.sampleRate, n = Math.floor(sr * 2.6), ir = oc.createBuffer(2, n, sr); for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); } cv.buffer = ir; const wet = oc.createGain(); wet.gain.value = 0.55; inp.connect(cv); cv.connect(wet); wet.connect(out); }
      break;
    }
    case 'phone': { const b = band(450, 3200), s = vShaper(oc, 3), g = oc.createGain(); g.gain.value = 0.8; node(b, s); node(s, g); g.connect(out); break; }
    case 'mega': { const b = band(700, 4500), pk = oc.createBiquadFilter(), s = vShaper(oc, 18), g = oc.createGain(); pk.type = 'peaking'; pk.frequency.value = 2200; pk.gain.value = 9; g.gain.value = 0.55; node(b, pk); node(pk, s); node(s, g); g.connect(out); break; }
    default: inp.connect(out);
  }
  return inp;
}
const vFxCache = new WeakMap();
function vVoiceFx(buf, fx, tail = 0) {
  if (!fx || fx === 'none' || !VVFX[fx]) return Promise.resolve(buf);
  let m = vFxCache.get(buf); if (!m) vFxCache.set(buf, m = new Map()); const key = fx + ':' + tail; if (m.has(key)) return m.get(key);
  const p = (async () => {
    const pr = { chipmunk: 1.65, deep: 0.74, giant: 0.58, alien: 1.3 }[fx], src = pr ? vPitchShift(buf, pr) : buf, sr = buf.sampleRate;
    const oc = new OfflineAudioContext(buf.numberOfChannels, Math.ceil((buf.duration + tail) * sr), sr), s = oc.createBufferSource(); s.buffer = src;
    s.connect(vFxChain(oc, fx, oc.destination)); s.start(); return oc.startRendering();
  })();
  m.set(key, p); return p;
}

/* ----- picture ----- */
const VANIM_IN = { none: 'None', fade: 'Fade in', zoom: 'Zoom in', zoomout: 'Zoom out', slide: 'Slide in', drop: 'Drop in', spin: 'Spin in', shake: 'Shake in' };
const VANIM_OUT = { none: 'None', fade: 'Fade out', zoom: 'Zoom away', slide: 'Slide out', rise: 'Rise out', spin: 'Spin out', shrink: 'Shrink' };
/* the clip's own entrance and exit (first and last half second), drawn as a move of the whole picture */
function vAnimXf(seg, lt, W, H) {
  const dur = seg.dur || 1, D = Math.min(0.5, dur / 2); let a = 1, s = 1, x = 0, y = 0, r = 0;
  if (seg.ain && seg.ain !== 'none' && lt < D) {
    const p = clamp(lt / D, 0, 1), e = 1 - (1 - p) ** 3, q = 1 - e;
    switch (seg.ain) { case 'fade': a = e; break; case 'zoom': s = 0.55 + 0.45 * e; a = Math.min(1, p * 2.5); break; case 'zoomout': s = 1 + 0.5 * q; break; case 'slide': x = -q * W; break; case 'drop': y = -q * H; break; case 'spin': r = -q * Math.PI; s = 0.3 + 0.7 * e; break; case 'shake': x = Math.sin(lt * 70) * W * 0.04 * q; y = Math.cos(lt * 55) * H * 0.025 * q; break; }
  }
  const rem = dur - lt;
  if (seg.aout && seg.aout !== 'none' && rem < D) {
    const p = clamp(1 - rem / D, 0, 1), e = p * p * p;
    switch (seg.aout) { case 'fade': a *= 1 - e; break; case 'zoom': s *= 1 + 0.6 * e; a *= 1 - e; break; case 'slide': x += e * W; break; case 'rise': y -= e * H; break; case 'spin': r += e * Math.PI; s *= 1 - 0.7 * e; break; case 'shrink': s *= 1 - 0.92 * e; break; }
  }
  return a === 1 && s === 1 && !x && !y && !r ? null : { a, s, x, y, r };
}
function vDrawXf(ctx, img, xf, W, H) { ctx.save(); ctx.globalAlpha *= clamp(xf.a, 0, 1); ctx.translate(W / 2 + xf.x, H / 2 + xf.y); ctx.rotate(xf.r); ctx.scale(xf.s, xf.s); ctx.drawImage(img, -W / 2, -H / 2, W, H); ctx.restore(); }
/* Adjust: values −100…100 (vignette and fade 0…100). Brightness, contrast, saturation and hue use the canvas filter;
   warmth, tint, fade and vignette are painted on top, so they also work where the filter isn't supported (iPhone Safari). */
const VADJ = { br: ['Brightness', -100, 100], ct: ['Contrast', -100, 100], sa: ['Saturation', -100, 100], wm: ['Warmth', -100, 100], tn: ['Tint', -100, 100], hu: ['Hue', -100, 100], fd: ['Fade', 0, 100], vg: ['Vignette', 0, 100] };
function vAdjFilter(j) {
  if (!j) return ''; let f = '';
  if (j.br) f += ` brightness(${(1 + j.br / 200).toFixed(3)})`; if (j.ct) f += ` contrast(${(1 + j.ct / 200).toFixed(3)})`;
  if (j.sa) f += ` saturate(${Math.max(0, 1 + j.sa / 100).toFixed(3)})`; if (j.hu) f += ` hue-rotate(${Math.round(j.hu * 1.8)}deg)`;
  return f;
}
function vAdjOver(ctx, j, W, H) {
  if (!j) return; ctx.save();
  if (j.wm) { ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = Math.abs(j.wm) / 100 * 0.55; ctx.fillStyle = j.wm > 0 ? '#ff9a2e' : '#2e7dff'; ctx.fillRect(0, 0, W, H); }
  if (j.tn) { ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = Math.abs(j.tn) / 100 * 0.45; ctx.fillStyle = j.tn > 0 ? '#e040c0' : '#30d050'; ctx.fillRect(0, 0, W, H); }
  if (j.fd) { ctx.globalCompositeOperation = 'lighten'; ctx.globalAlpha = 1; const v = Math.round(j.fd / 100 * 70); ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(0, 0, W, H); }
  if (j.vg) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) / 2); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${(j.vg / 100 * 0.85).toFixed(3)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}
/* keyframes on text, stickers and overlays: {t (seconds after the layer starts), x, y, size, rot, op}, eased between */
const VKF_PROPS = ['x', 'y', 'size', 'rot', 'op'];
function vKfAt(L, t) {
  const k = L.kf; if (!k?.length) return L; const lt = t - L.t0, o = { ...L };
  let a = k[0], b = k[0], p = 0;
  if (lt >= k[k.length - 1].t) a = b = k[k.length - 1]; else if (lt > k[0].t) { const j = k.findIndex(f => f.t > lt); a = k[j - 1]; b = k[j]; p = (lt - a.t) / Math.max(1e-3, b.t - a.t); p = p * p * (3 - 2 * p); }
  for (const q of VKF_PROPS) { const va = a[q] ?? L[q] ?? (q === 'op' || q === 'size' ? 1 : 0), vb = b[q] ?? va; o[q] = va + (vb - va) * p; }
  return o;
}
function vKfSet(L, t, vals) {
  const lt = +clamp(t - L.t0, 0, Math.max(0, L.t1 - L.t0 - 0.02)).toFixed(3), cur = vKfAt(L, t); L.kf = L.kf || [];
  let f = L.kf.find(k => Math.abs(k.t - lt) < 0.06);
  if (!f) { f = { t: lt }; for (const q of VKF_PROPS) f[q] = cur[q] ?? (q === 'op' || q === 'size' ? 1 : 0); L.kf.push(f); L.kf.sort((a, b) => a.t - b.t); }
  Object.assign(f, vals); return f;
}
const vKfHere = L => L?.kf?.find(k => Math.abs(k.t - ((V.tlT || 0) - L.t0)) < 0.06);
/* overlays (PiP) */
const VBLEND = { normal: 'Normal', screen: 'Screen', multiply: 'Multiply', overlay: 'Overlay', lighten: 'Lighten', darken: 'Darken', 'soft-light': 'Soft light' };
const VSHAPE = { round: 'Rounded', rect: 'Square corners', circle: 'Circle', heart: 'Heart', star: 'Star', none: 'Full (no frame)' };
function vShapePath(ctx, shape, w, h) {
  ctx.beginPath();
  if (shape === 'circle') ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
  else if (shape === 'heart') { const s = Math.min(w, h) / 2; ctx.moveTo(0, s * 0.95); ctx.bezierCurveTo(-s * 1.25, s * 0.1, -s * 1.05, -s * 1.05, 0, -s * 0.45); ctx.bezierCurveTo(s * 1.05, -s * 1.05, s * 1.25, s * 0.1, 0, s * 0.95); ctx.closePath(); }
  else if (shape === 'star') { const R = Math.min(w, h) / 2, r = R * 0.48; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); } ctx.closePath(); }
  else if (ctx.roundRect && shape === 'round') ctx.roundRect(-w / 2, -h / 2, w, h, w * 0.08);
  else ctx.rect(-w / 2, -h / 2, w, h);
}
/* green / blue screen: turn the screen colour see-through, with a soft edge and the colour spill taken out */
let vCkCan = null;
function vChroma(el, q, w, h, key, str = 0.5) {
  const k = Math.min(1, 480 / Math.max(w, h)), cw = Math.max(2, Math.round(w * k)), chh = Math.max(2, Math.round(h * k));
  if (!vCkCan) vCkCan = document.createElement('canvas'); const c = vCkCan; if (c.width !== cw || c.height !== chh) { c.width = cw; c.height = chh; }
  const x = c.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, cw, chh); x.drawImage(el, q.x, q.y, q.w, q.h, 0, 0, cw, chh);
  const d = x.getImageData(0, 0, cw, chh), a = d.data, t0 = 12 + 70 * (1 - str), t1 = t0 + 45, G = key !== 'blue';
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i], g = a[i + 1], b = a[i + 2], m = G ? g - Math.max(r, b) : b - Math.max(r, g);
    if (m <= t0) continue; a[i + 3] = m >= t1 ? 0 : Math.round(255 * (1 - (m - t0) / (t1 - t0)));
    if (G) a[i + 1] = Math.max(r, b) + t0 * 0.5; else a[i + 2] = Math.max(r, g) + t0 * 0.5; // spill
  }
  x.putImageData(d, 0, 0); return c;
}

/* ----- panels ----- */
const vSld = (lab, id, act, k, min, max, step, val, show) => `<label class="sld"><span>${lab} <b id="${id}">${show}</b></span><input type="range" min="${min}" max="${max}" step="${step}" value="${val}" data-inp="${act}" data-k="${k}"></label>`;
const vChips = (act, k, list, cur, extra = '') => `<div class="chips">${Object.entries(list).map(([v, l]) => `<button data-act="${act}" data-k="${k}" data-v="${v}" aria-pressed="${cur === v}"${extra}>${Array.isArray(l) ? l[0] : l}</button>`).join('')}</div>`;
function vClipPanel(tool, s, c) {
  const photo = c?.kind === 'photo';
  if (tool === 'vol') {
    if (photo) return '<div class="tlopt"><p class="small muted">Photos have no sound. Add music, a voiceover or sound effects instead.</p></div>';
    const vol = s.vol ?? (s.kind === 'talk' ? 1 : 0);
    return `<div class="tlopt">${vSld('Clip sound', 'vcVol', 'vClipN', 'vol', 0, 2, 0.05, vol, Math.round(vol * 100) + '%')}
      ${vSld('Fade in', 'vcFi', 'vClipN', 'fi', 0, 3, 0.1, s.fi || 0, (s.fi || 0).toFixed(1) + 's')}${vSld('Fade out', 'vcFo', 'vClipN', 'fo', 0, 3, 0.1, s.fo || 0, (s.fo || 0).toFixed(1) + 's')}
      <span class="small muted">Voice effect</span>${vChips('vSet', 'vfx', VVFX, s.vfx || 'none')}
      <div class="row"><button class="btn sm" data-act="vMute">${vol > 0 ? 'Mute clip' : 'Turn sound on'}</button><button class="btn sm ghost" data-act="vSetAll" data-k="vol">Same volume on all clips</button></div>
      ${s.kind !== 'talk' ? '<p class="small muted">B-roll plays without its own sound unless you turn it up here.</p>' : '<p class="small muted">Music dips under the voice by itself.</p>'}</div>`;
  }
  if (tool === 'anim') return `<div class="tlopt"><span class="small muted">In (first half second)</span>${vVis('ain', VANIM_IN, s.ain || 'none', s)}<span class="small muted">Out (last half second)</span>${vVis('aout', VANIM_OUT, s.aout || 'none', s)}
      <div class="row"><button class="btn sm ghost" data-act="vSetAll" data-k="ain">In on all clips</button><button class="btn sm ghost" data-act="vSetAll" data-k="aout">Out on all clips</button></div></div>`;
  if (tool === 'adj') {
    const j = s.adj || {};
    return `<div class="tlopt adjp">${Object.entries(VADJ).map(([k, [lab, min, max]]) => vSld(lab, 'vcA' + k, 'vAdjN', k, min, max, 1, j[k] || 0, j[k] || 0)).join('')}
      <div class="row">${V.ed ? '' : '<button class="btn sm ghost" data-act="vSetAll" data-k="adj">Apply to all clips</button>'}${s.adj ? '<button class="btn sm ghost" data-act="vAdjReset">Reset</button>' : ''}</div></div>`;
  }
  return '';
}
function vSpeedExtra(s, c) {
  if (c?.kind === 'photo') return '';
  return `<span class="small muted">Speed curve</span>${s.rev ? '<p class="small muted">Turn off Reverse to use a speed curve.</p>' : vCvPanel(s)}${s.cv && !vCvHand(s.cv) ? `<p class="small muted">The clip keeps its length; it rushes and slows inside it.${s.kind === 'talk' ? ' Voices change pitch with the speed.' : ''}</p>` : ''}`;
}
function vLayerExtra(L) {
  const C = vKfAt(L, V.tlT || 0), here = vKfHere(L), n = L.kf?.length || 0, pip = L.kind === 'pip';
  return `${vSld('Opacity', 'vlOp', 'vLayN', 'op', 0.05, 1, 0.05, C.op ?? 1, Math.round((C.op ?? 1) * 100) + '%')}
    ${pip ? `<span class="small muted">Blend</span>${vChips('vLSet', 'blend', VBLEND, L.blend || 'normal')}
      <span class="small muted">Green screen</span>${vChips('vLSet', 'ck', { '': 'Off', green: 'Remove green', blue: 'Remove blue' }, L.ck || '')}${L.ck ? vSld('Strength', 'vlCk', 'vLayN', 'cks', 0, 1, 0.05, L.cks ?? 0.5, Math.round((L.cks ?? 0.5) * 100) + '%') : ''}` : ''}
    <div class="kfrow"><span class="small"><b>◆ Keyframes</b> <span class="muted">${n ? `${n} set` : 'none'}</span></span>
      <button class="btn sm" data-act="vKfAdd" ${here ? 'disabled' : ''}>◆ Add at white line</button>${here ? '<button class="btn sm" data-act="vKfDel">Remove this one</button>' : ''}${n ? '<button class="btn sm ghost" data-act="vKfClear">Clear all</button>' : ''}</div>
    ${n ? '<p class="small muted">Move the white line, then drag, resize, turn or fade it: a keyframe is added there and it moves smoothly between them.</p>' : '<p class="small muted">Keyframes make it move: add one, move the white line, then drag it somewhere else.</p>'}`;
}

/* ----- actions ----- */
const vCur = () => V.plan?.segs[V.sel];
/* sliders: change live on the preview, one undo step and one rebuild when let go */
function vLive(el, commit) {
  if (!V.slide) { vPushHist(); V.slide = 1; el.addEventListener('change', () => { V.slide = 0; V.out = null; V.manual = true; commit && commit(); }, { once: true }); }
}
A.vClipN = (d, el) => {
  const s = vCur(); if (!s) return; vLive(el, () => { V.mix = null; V.mixKey = ''; vPaintTL(); }); const v = +el.value; s[d.k] = v;
  const lab = $({ vol: '#vcVol', fi: '#vcFi', fo: '#vcFo' }[d.k]); if (lab) lab.textContent = d.k === 'vol' ? Math.round(v * 100) + '%' : v.toFixed(1) + 's';
};
A.vMute = () => vEdit(P => { const s = P.segs[V.sel], v = s.vol ?? (s.kind === 'talk' ? 1 : 0); s.vol = v > 0 ? 0 : 1; });
A.vAdjN = (d, el) => {
  const s = vCur(); if (!s) return; vLive(el); const v = +el.value; s.adj = { ...(s.adj || {}), [d.k]: v }; if (!v) delete s.adj[d.k]; if (!Object.keys(s.adj).length) delete s.adj;
  const lab = $('#vcA' + d.k); if (lab) lab.textContent = v; V.poster?.frame(V.tlT || 0, false);
};
A.vAdjReset = () => vEdit(P => { delete P.segs[V.sel].adj; });
A.vCurve = d => {
  const s = vCur(); if (!s) return; if (s.rev) return toast('Turn off Reverse first');
  if (d.v === 'hand') return vCvStart(s);
  vEdit(P => { const g = P.segs[V.sel]; vCvOff(g); if (d.v === 'none') delete g.cv; else g.cv = d.v; });
};
/* freeze frame: the picture at the white line holds for 2 seconds; the clip carries on after it */
A.vFreeze = () => {
  const P = V.plan; if (!P) return; const t = V.tlT || 0, i = V.sel >= 0 && P.segs[V.sel] && t >= P.segs[V.sel].start - 0.01 && t <= P.segs[V.sel].start + P.segs[V.sel].dur + 0.01 ? V.sel : vSegAt(t), s = P.segs[i];
  if (!s || vClip(s.clip)?.kind === 'photo') return toast('Freeze works on video clips. Put the white line on one.');
  const lt = clamp(t - s.start, 0, s.dur), sp = s.sp || 1, cv = vCv(s);
  const at = s.frz ? s.in : s.rev ? s.in + (s.dur - lt) * sp : cv ? s.in + vCurvePos(cv, lt / s.dur) * s.dur * sp : s.in + lt * sp;
  vEdit(P => {
    const fr = { ...JSON.parse(JSON.stringify(s)), frz: 1, in: at, dur: 2, sp: 1, cuts: [], tr: 'none', ain: 'none', aout: 'none' }; delete fr.cv; delete fr.rev; delete fr.sp0;
    if (lt < 0.15) { P.segs.splice(i, 0, fr); V.sel = i; }
    else if (s.dur - lt < 0.15) { P.segs.splice(i + 1, 0, fr); V.sel = i + 1; }
    else {
      const a = { ...s, dur: lt, aout: 'none', cuts: (s.cuts || []).filter(c => c.at < lt - 0.2).map(c => ({ ...c, dur: Math.min(c.dur, lt - c.at) })) }, b = { ...s, dur: s.dur - lt, ain: 'none', tr: 'none', cuts: (s.cuts || []).filter(c => c.at >= lt).map(c => ({ ...c, at: c.at - lt })) };
      if (s.frz) { /* both halves stay frozen on the same picture */ } else if (s.rev) { a.in = s.in + (s.dur - lt) * sp; b.in = s.in; } else b.in = at;
      if (cv) { delete a.cv; delete b.cv; } if (vCvHand(cv)) vCvSplit(s, a, b, lt);
      P.segs.splice(i, 1, a, fr, b); V.sel = i + 1;
    }
    V.tool = null; V.tlT = P.segs.slice(0, V.sel).reduce((x, g) => x + g.dur, 0) + 0.3;
  });
  toast('Freeze frame added (2 s). Trim it to change the length.');
};
/* save the frame at the white line as a full-size photo */
A.vSnap = async () => {
  if (!V.plan) return; const pre = VPRESET[V.opt.preset], c = canvasOf(pre.w, pre.h), t = Math.min(V.tlT || 0, V.plan.total - 0.01), keep = V.lsel; V.lsel = null;
  const p = new VlogPlayer(c, V.plan, V.cap, null, {});
  try {
    await fontsFor(p.textAll()); const i = p.shotAt(t); await p.load(i); const r = p.ready.get(i), sh = p.shots[i];
    if (r?.v) { r.v.currentTime = vSrcAt(sh, t - sh.start); await once(r.v, 'seeked', 4000).catch(() => { }); }
    p.frame(t, false); if (V.layers.some(L => L.kind === 'pip' && t >= L.t0 && t < L.t1)) { await sleep(500); p.frame(t, false); }
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.93)); if (!blob) throw new Error('no image');
    saveFile(blob, `tripedit-frame-${fmtT(t).replace(/[:.]/g, '-')}.jpg`); toast('Frame saved as a photo');
  } catch (e) { toast('Couldn’t save this frame'); }
  finally { p.cleanup(); freeCanvas(c); V.lsel = keep; }
};
/* keyframes */
A.vKfAdd = () => lEdit(L => { vKfSet(L, V.tlT || 0, {}); });
A.vKfDel = () => lEdit(L => { const f = vKfHere(L); if (f) L.kf = L.kf.filter(k => k !== f); if (!L.kf.length) delete L.kf; });
A.vKfClear = () => lEdit(L => { const C = vKfAt(L, V.tlT || 0); for (const q of VKF_PROPS) L[q] = C[q]; delete L.kf; });
/* layer sliders that can be keyframed (size, tilt, opacity) and the green-screen strength */
function vLayVal(L, k, v) { if (L.kf?.length && VKF_PROPS.includes(k)) vKfSet(L, V.tlT || 0, { [k]: v }); else L[k] = v; }
A.vLayN = (d, el) => {
  const L = vLayer(V.lsel); if (!L) return; vLive(el, () => vPaintTL()); const v = +el.value; vLayVal(L, d.k, v);
  const lab = $(d.k === 'op' ? '#vlOp' : '#vlCk'); if (lab) lab.textContent = Math.round(v * 100) + '%'; V.out = null; V.poster?.frame(V.tlT || 0, false);
};
Object.assign(window.TripEdit, { vSrcAt, vCurvePos, vVoiceFx, vAnimXf, vKfAt, vKfSet, vMixAudio, vPaintTL, vPoster, vChroma }); // handy for testing
