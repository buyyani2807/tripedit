/* ---------- reel renderer: draws the plan onto the canvas (9:16 or 16:9, from the canvas size), for preview and export ---------- */
const FADE = 0.4;
/* output formats from one approved story. ty = where titles sit (above each app's own buttons and caption);
   safe = the parts each app covers with its buttons, shown as a guide in the preview */
const FORMATS = {
  reels: { name: 'Reels', w: 1080, h: 1920, ty: 0.78, max: 180, safe: { t: 0.1, b: 0.2, r: 0.15 }, note: 'Instagram Reels · 9:16' },
  story: { name: 'Stories', w: 1080, h: 1920, ty: 0.76, max: 60, safe: { t: 0.13, b: 0.18, r: 0 }, note: 'Instagram and WhatsApp Stories · 9:16 · up to 60 s' },
  shorts: { name: 'Shorts', w: 1080, h: 1920, ty: 0.74, max: 180, safe: { t: 0.08, b: 0.24, r: 0.17 }, note: 'YouTube Shorts · 9:16' },
  land: { name: 'Landscape', w: 1920, h: 1080, ty: 0.86, max: 600, safe: null, note: 'TV, YouTube and laptops · 16:9' },
};
const fmtOf = k => FORMATS[k] || FORMATS.reels;
/* the people in a photo as one box (pixels of a w x h copy), with room for hair and shoulders; null with no clear face
   or when the photo was turned or cropped in the editor (the face positions were found on the original) */
function faceBox(it, w, h) {
  const g = it.edit?.geo; if (g && (g.r || g.a || g.c || g.fh || g.fv)) return null;
  const f = mainFaces(it.fa); if (!f.length) return null; const M = Math.max(w, h);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of f) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.h); }
  const fw = (x1 - x0) * M, fh = (y1 - y0) * M, s = Math.max(...f.map(q => q.w)) * M;
  return { x0: clamp(x0 * M - s * 0.3, 0, w), x1: clamp(x1 * M + s * 0.3, 0, w), y0: clamp(y0 * M - s * 0.45, 0, h), y1: clamp(y1 * M + s * 0.6, 0, h), w: fw, h: fh };
}
class ReelPlayer {
  constructor(canvas, P, opt = {}) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.W = canvas.width; this.H = canvas.height; this.asp = this.W / this.H; this.P = P; this.R = P.reel; this.opt = opt;
    this.prep = new Map(); this.done = new Map(); this.raf = 0; this.playing = false;
    // with music, every cut lands on the beat of the chosen track (built-in or the creator's own song)
    const st = P.settings, withMusic = st.sound === 'music' || st.sound === 'mix', beat = !withMusic ? 0 : st.style === 'own' ? (st.songBpm ? 60 / st.songBpm : 0) : 60 / (STYLES[st.style] || STYLES.sunny).bpm;
    const unit = P.reel?.tpl ? beat / 2 : beat, snapDur = d => unit ? Math.max(unit, Math.round(d / unit) * unit) : d; this.beat = beat;
    let t = 0; this.tl = P.reel.segs.map((s, k) => { const o = { ...s, k, dur: snapDur(s.dur), start: t }; t += o.dur; o.snd = itemById(s.id)?.type === 'video' ? sndLevelAt(P, s.id, s.in || 0, (s.in || 0) + o.dur) : 0; return o; }); this.off = 0;
    // the trip map intro plays before the first shot (tripmap.js)
    const route = !opt.noMap && mapIntroOn(P) ? mapRoute(P) : null;
    if (route) {
      // and between stops, a short hop on the map to the next place (tripmap.js)
      const hops = mapHops(P, route), hd = snapDur(MAP_HOP);
      for (const h of hops.reverse()) this.tl.splice(h.at, 0, { id: '_hop', map: route, hop: [h.a, h.b], dur: hd, k: -1, snd: 0 });
      this.tl.unshift({ id: '_map', map: route, dur: snapDur(mapDur(route)), k: -1, snd: 0 }); this.off = 1;
      t = 0; for (const o of this.tl) { o.start = t; t += o.dur; }
    }
    // split screen: the shots go in one half, a live map that follows them in the other (mapsplit.js)
    const sm = !opt.noMap && splitOf(P);
    if (sm) { splitSetup(this, sm, mapRoute(P)); splitMarks(this); }
    this.look = lookOf(P.reel?.look);
    this.total = opt.maxLen ? Math.min(t, opt.maxLen) : t; // a format's limit (Stories: 60 s)
    this.snap = canvasOf(this.W, this.H); this.cc = canvasOf(1, 1);
  }
  seg(i) {
    if (i < 0 || i >= this.tl.length) return Promise.resolve(null);
    if (!this.prep.has(i)) { const p = this._prep(this.tl[i]).then(r => { this.done.set(i, r); return r; }, e => { const r = { err: e }; this.done.set(i, r); return r; }); this.prep.set(i, p); }
    return this.prep.get(i);
  }
  drop(i) { const r = this.done.get(i); if (r?.v) { giveVideo(r.v); URL.revokeObjectURL(r.url); } if (r && !r.keep) { freeCanvas(r.fg); freeCanvas(r.bg); } this.done.delete(i); this.prep.delete(i); }
  async _prep(seg) {
    if (seg.map) { this._map = this._map || mapPrep(this.W, this.H, seg.map); return { kind: 'map', keep: true, ...this._map }; } // drawn once, shared by the intro and the hops
    const it = itemById(seg.id), blob = it.type === 'photo' ? await getSource(it) : await getBlob(it), W = this.W, H = this.H;
    if (!blob) throw new Error('missing');
    if (it.type === 'photo') {
      const raw = await decodeImage(blob); const bmp = scaled(raw, Math.max(this.W, this.H) * 1.25); if (raw.close) raw.close(); try {
      await prepEdit(it); editPipeline(bmp, it, this.P, { strip: !!this.opt.strip, opaque: true });
      const iw = srcW(bmp), ih = srcH(bmp), ar = iw / ih;
      // the edit decides: pan across a wide photo, crop tight into the people, or show it whole on a soft backdrop
      // a photo far from the frame's shape is shown whole on a soft backdrop (wide in tall, tall in wide)
      // faces stay in the frame: the crop centres on them, a pan stops where they'd slide out, a zoom stops before cutting
      // into them, and a group too wide for the frame is shown whole (the person's own crop always wins)
      const fb = it.crop ? null : faceBox(it, iw, ih), A = this.asp, fbw = fb ? fb.x1 - fb.x0 : 0, fbh = fb ? fb.y1 - fb.y0 : 0;
      const pan = /^pan/.test(seg.mv || '') && ar > A * 1.42 && !(fb && fbw > ih * A * 0.95);
      const rr0 = fb && cropRect(iw, ih, A, { z: seg.z || 1 }), facesOut = !!fb && !pan && (fbw > rr0.w * 0.98 || fbh > rr0.h * 0.98);
      const fit = !pan && !seg.fill && (Math.max(ar / A, A / ar) > 2.04 || facesOut) && !(it.reelFill);
      const fx = it.crop?.fx ?? (fb ? (fb.x0 + fb.x1) / 2 / iw : it.m.fx), fy = it.crop?.fy ?? (fb ? (fb.y0 + fb.y1) / 2 / ih : it.m.fy);
      const toFg = (r, cw, ch) => fb && { x0: (fb.x0 - r.x) * cw / r.w, x1: (fb.x1 - r.x) * cw / r.w, y0: (fb.y0 - r.y) * ch / r.h, y1: (fb.y1 - r.y) * ch / r.h };
      let ffb = null;
      let fg, bg = null;
      if (pan) {
        const asp = Math.min(ar, A * 1.8), r = cropRect(iw, ih, asp, { fx, fy }), h = H * 1.04;
        fg = canvasOf(h * asp, h); fg.getContext('2d').drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, fg.width, fg.height);
        ffb = toFg(r, fg.width, fg.height);
      } else if (fit) {
        const fw = ar >= A ? W : H * 0.96 * ar, fh = ar >= A ? W / ar : H * 0.96; // fit inside, a little margin top and bottom in a wide frame
        fg = canvasOf(fw * 1.08, fh * 1.08); fg.getContext('2d').drawImage(bmp, 0, 0, fg.width, fg.height);
        bg = canvasOf(W, H); softDraw(bg.getContext('2d'), bmp, cropRect(iw, ih, A, { fx, fy }), 0, 0, W, H, 0.4);
      } else {
        const r = cropRect(iw, ih, A, { fx, fy, z: seg.z || 1 }); const k = seg.mv === 'reveal' ? 1.5 : 1.12;
        fg = canvasOf(W * k, H * k); fg.getContext('2d').drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, fg.width, fg.height);
        ffb = toFg(r, fg.width, fg.height);
      }
      return { kind: 'photo', fg, bg, fit, pan, fx, fy, fb: ffb };
      } finally { freeCanvas(bmp); }
    }
    const v = takeVideo(); let url = URL.createObjectURL(blob); v.src = url; v.muted = !this.opt.clipAudio;
    try { await vidReady(v); }
    catch (e) { // Safari can lose track of a video kept in the browser's storage; a fresh copy of the bytes plays
      URL.revokeObjectURL(url); url = URL.createObjectURL(new Blob([await blob.arrayBuffer()], { type: blob.type || 'video/mp4' })); v.src = url;
      try { await vidReady(v); } catch (e2) { giveVideo(v); URL.revokeObjectURL(url); throw e2; }
    }
    v.currentTime = seg.in || 0; await once(v, 'seeked', 8000).catch(() => { });
    const var_ = v.videoWidth / v.videoHeight, fit = !seg.fill && Math.max(var_ / this.asp, this.asp / var_) > 2.04;
    let bg = null; if (fit) { bg = canvasOf(W, H); softDraw(bg.getContext('2d'), v, cropRect(v.videoWidth, v.videoHeight, this.asp, {}), 0, 0, W, H, 0.4); }
    let gain = null; if (this.opt.clipAudio && this.ac) { try { v._wired = true; const src = this.ac.createMediaElementSource(v); gain = this.ac.createGain(); gain.gain.value = 0; voiceChain(this.ac, src, this.P.settings.voiceClean).connect(gain); gain.connect(this.bus || this.out); } catch (e) { } }
    return { kind: 'video', v, url, bg, fit, gain, fx: it.m?.fx ?? 0.5, fy: it.m?.fy ?? 0.5, filter: it.ccOff || this.P.settings.enhance === false ? 'none' : videoFilter(it.m, this.P.outing, this.P.settings.enhAmt ?? 1), stab: stabUse(this.P, it) ? it.stab : null };
  }
  drawSeg(r, seg, lt, idx) {
    const lk = seg.map ? null : lookOf(seg.look) || this.look, f = r.kind === 'map' ? 'none' : lk?.[1] || (r.kind === 'video' ? r.filter : 'none') || 'none';
    this._drawSeg(r, seg, lt, idx, f); if ('filter' in this.ctx) this.ctx.filter = 'none';
    if (lk?.[2]) { const c = this.ctx; c.save(); c.globalCompositeOperation = lk[2][1]; c.globalAlpha *= lk[2][2]; c.fillStyle = lk[2][0]; c.fillRect(0, 0, this.W, this.H); c.restore(); }
    if (seg.fx) { this.ctx.save(); reelFx(this.ctx, this.W, this.H, seg.fx, lt, seg.dur, this.beat, itemById(seg.id)); this.ctx.restore(); }
  }
  _drawSeg(r, seg, lt, idx, f) {
    const { ctx, W, H } = this, p = clamp(lt / seg.dur, 0, 1), e = p * p * (3 - 2 * p);
    const mv = seg.mv || (idx % 2 === 0 ? 'in' : 'out'), a = seg.zm ?? 0.1; // camera move chosen by the edit; old reels alternate in and out
    this.cut = null;
    if (r.kind !== 'map' && seg.lay) { // a template's camcorder box or three strips (titles.js)
      const near = k => { const n = this.done.get(idx + k), s = this.tl[idx + k]; return n && !n.err && !s?.map ? n.fg || (n.v?.readyState >= 2 ? n.v : null) : null; }, me = r.fg || r.v;
      return layBase(ctx, W, H, seg.lay, [me, near(1) || near(-2), near(2) || near(-1), near(3) || near(-1)], lt, f, seg.dur);
    }
    if (r.kind === 'map') return seg.hop ? mapHopFrame(ctx, W, H, r, lt, seg.dur, seg.hop[0], seg.hop[1]) : mapFrame(ctx, W, H, r, lt, seg.dur);
    const z = mv === 'in' ? 1 + a * e : mv === 'out' ? 1 + a - a * e : mv === 'reveal' ? 1 + 0.45 * (1 - p) ** 2.2 : mv === 'punch' ? (lt < 0.22 ? 1.16 - 0.1 * lt / 0.22 : 1.06 + 0.03 * p) : mv === 'drift' ? 1.06 : 1;
    const pic = (src, x, y, w, h, X, Y, WW, HH) => { const [s, cf] = gradeFor(src, f), k = srcW(s) / srcW(src), j = srcH(s) / srcH(src); if ('filter' in ctx) ctx.filter = cf; ctx.drawImage(s, x * k, y * j, w * k, h * j, X, Y, WW, HH); };
    if (r.kind === 'photo') {
      if (r.pan) {
        const fw = r.fg.width, fh = r.fg.height, ww = Math.min(fw, fh * W / H), q = 0.1 + 0.8 * p; let lo = 0, hi = fw - ww;
        if (r.fb) { const a = Math.max(lo, r.fb.x1 - ww), b = Math.min(hi, r.fb.x0); if (a <= b) { lo = a; hi = b; } } // the pan runs only where the faces stay in view
        const x = lo + (hi - lo) * (mv === 'panL' ? 1 - q : q); pic(r.fg, x, 0, ww, fh, 0, 0, W, H); this.cut = { src: r.fg, q: { x, y: 0, w: ww, h: fh }, f };
      }
      else if (r.fit) { pic(r.bg, 0, 0, r.bg.width, r.bg.height, 0, 0, W, H); const zz = mv === 'punch' ? z : 1 + 0.05 * e, w = r.fg.width / 1.08 * zz, h = r.fg.height / 1.08 * zz; pic(r.fg, 0, 0, r.fg.width, r.fg.height, (W - w) / 2, H * (this.asp < 1 ? 0.46 : 0.5) - h / 2, w, h); }
      else {
        const fw = r.fg.width, fh = r.fg.height, b = r.fb, zz = b ? clamp(Math.min(fw / ((b.x1 - b.x0) * 1.06), fh / ((b.y1 - b.y0) * 1.06)), 1, z) : z, ww = fw / zz, wh = fh / zz, dx = mv === 'drift' ? (p - 0.5) * fw * 0.05 : 0;
        let cx = fw / 2 + (r.fx - 0.5) * fw * 0.1 + dx, cy = fh / 2 + (r.fy - 0.5) * fh * 0.1;
        if (b) { if (b.x1 - b.x0 <= ww) cx = clamp(cx, b.x1 - ww / 2, b.x0 + ww / 2); if (b.y1 - b.y0 <= wh) cy = clamp(cy, b.y1 - wh / 2, b.y0 + wh / 2); } // no zoom or drift cuts into a face
        cx = clamp(cx, ww / 2, fw - ww / 2); cy = clamp(cy, wh / 2, fh - wh / 2);
        pic(r.fg, cx - ww / 2, cy - wh / 2, ww, wh, 0, 0, W, H); this.cut = { src: r.fg, q: { x: cx - ww / 2, y: cy - wh / 2, w: ww, h: wh }, f };
      }
    } else {
      const v = r.v, vw = v.videoWidth, vh = v.videoHeight;
      if (r.noPlay && !v.seeking) { const want = (seg.in || 0) + lt; if (Math.abs(v.currentTime - want) > 0.07) v.currentTime = want; } // the phone refused to play it: step through it instead
      // a steadied clip: the frame window follows the shake back (stabilize.js)
      const sb = r.stab, so = sb ? stabAt(sb, v.currentTime) : null, steady = q => { if (so) { q.x = clamp(q.x + so[0] * vw, 0, vw - q.w); q.y = clamp(q.y + so[1] * vh, 0, vh - q.h); } return q; };
      if (r.fit) { if (lookOf(seg.look) || this.look) pic(r.bg, 0, 0, r.bg.width, r.bg.height, 0, 0, W, H); else ctx.drawImage(r.bg, 0, 0); const wide = vw / vh >= this.asp, w = wide ? W : H * 0.96 * vw / vh, h = wide ? W * vh / vw : H * 0.96;
        const k = sb ? sb.z : 1, q = steady({ x: vw * (1 - 1 / k) / 2, y: vh * (1 - 1 / k) / 2, w: vw / k, h: vh / k }); pic(v, q.x, q.y, q.w, q.h, (W - w) / 2, H * (this.asp < 1 ? 0.46 : 0.5) - h / 2, w, h); }
      else { const q = steady(cropRect(vw, vh, W / H, { fx: r.fx, fy: r.fy, z: (mv === 'punch' ? z : 1) * (sb ? sb.z : 1) })); pic(v, q.x, q.y, q.w, q.h, 0, 0, W, H); }
    }
  }
  drawTitle(text, sub, lt, big, hold = 2.4) {
    const { ctx, W, H } = this, u = Math.min(W, H); const a = clamp(Math.min((lt - 0.15) / 0.4, (hold - lt) / 0.4), 0, 1); if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a; const g0 = H * Math.min(0.62, (this.opt.ty ?? 0.86) - 0.22), g = ctx.createLinearGradient(0, g0, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.55)'); ctx.fillStyle = g; ctx.fillRect(0, g0, W, H - g0);
    ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = u * 0.02; ctx.textBaseline = 'alphabetic';
    const fs = u * (big ? 0.085 : 0.065); ctx.font = `800 ${fs}px ${FONT_DISPLAY}`;
    const ty = this.opt.ty ?? 0.86, x = W * (this.asp > 1 ? 0.06 : 0.07), y0 = H * (this.R?.bars ? Math.min(ty, 0.83) : ty); let y = y0; const lines = wrapText(ctx, text, W * (this.asp > 1 ? 0.6 : 0.86)).slice(0, big ? 3 : 2);
    lines.reverse().forEach(l => { ctx.fillText(l, x, y - (sub ? fs * 0.8 : 0)); y -= fs * 1.1; });
    if (sub) { ctx.font = `600 ${u * 0.04}px ${FONT_UI}`; ctx.fillText(sub, x, y0 + u * 0.01); }
    ctx.restore();
  }
  frameAt(t) {
    const { ctx, W, H, tl } = this; let i = tl.findIndex(s => t < s.start + s.dur); if (i < 0) i = tl.length - 1;
    const seg = tl[i], r = this.done.get(i), lt = t - seg.start;
    if (!r) return false;
    if (i !== this.cur) {
      if (this.cur != null) { this.snap.getContext('2d').drawImage(this.ctx.canvas, 0, 0); const old = this.done.get(this.cur); if (old?.v) { old.v.pause(); if (old.gain) old.gain.gain.value = 0; } if (this.cur >= 0) this.drop(this.cur - 1); }
      this.cur = i; for (let k = 1; k <= (IOS ? 2 : 3); k++) this.seg(i + k);
      // clip sound: everywhere in clip/mix mode, only over kept sound moments otherwise; music dips under moments (ducking)
      const st = this.P.settings, mv = st.momVol ?? 1;
      if (r.v) { if (Math.abs(r.v.currentTime - (seg.in || 0)) > 0.1) r.v.currentTime = seg.in || 0; r.v.play().catch(e => { if (e?.name === 'NotAllowedError') r.noPlay = true; }); if (r.gain) r.gain.gain.setTargetAtTime(seg.snd ? mv : this.opt.momOnly ? 0 : 1, this.ac.currentTime, 0.05); }
      if (this.musicGain && this.opt.duck) this.musicGain.gain.setTargetAtTime((r.v ? (seg.snd ? st.duck ?? 0.25 : this.opt.momOnly ? 1 : 0.3) : 1) * (this.ml ?? 1), this.ac.currentTime, 0.15);
    }
    ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    // transition into this shot, as the edit chose it (reels made before edits had a 0.4 s cross-fade everywhere)
    const intro = i > 0 && !seg.map && this.tl[i - 1].map, tr = intro ? 'fade' : i > 0 ? seg.tr || 'fade' : 'cut', td = intro ? 0.6 : seg.trd || (tr === 'fade' ? FADE : 0.3), q = lt < td ? lt / td : 1, eq = q * q * (3 - 2 * q);
    const draw = () => { if (!r.err) this.drawSeg(r, seg, lt, i); };
    if (q < 1 && tr === 'whip') { // fast slide with a streak of motion
      for (const [o, al] of [[0, 1], [0.05, 0.35], [-0.05, 0.35]]) { ctx.globalAlpha = al; ctx.drawImage(this.snap, -W * (eq + o), 0); ctx.save(); ctx.translate(W * (1 - eq + o), 0); draw(); ctx.restore(); }
      ctx.globalAlpha = 1;
    } else if (q < 1 && (tr === 'swipeup' || tr === 'swipedown' || tr === 'zoomblur')) { // motion-blurred swipe / zoom (vlog.js)
      vBlurTr(tr, q, W, H, (dx, dy, k, w) => { if (!w) { ctx.drawImage(this.snap, W * (1 - k) / 2 + dx, H * (1 - k) / 2 + dy, W * k, H * k); return; } ctx.save(); ctx.translate(W / 2 + dx, H / 2 + dy); ctx.scale(k, k); ctx.translate(-W / 2, -H / 2); draw(); ctx.restore(); }, ctx);
    } else if (q < 1 && tr === 'zoom') { // punch in: the new shot lands from slightly larger
      const k = 1.22 - 0.22 * eq; ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(k, k); ctx.translate(-W / 2, -H / 2); draw(); ctx.restore();
      if (q < 0.5) { ctx.globalAlpha = 1 - q * 2; const k2 = 1 + 0.3 * q; ctx.drawImage(this.snap, W * (1 - k2) / 2, H * (1 - k2) / 2, W * k2, H * k2); ctx.globalAlpha = 1; }
    } else if (q < 1 && tr === 'spin') { ctx.drawImage(this.snap, 0, 0); ctx.save(); ctx.globalAlpha = eq; ctx.translate(W / 2, H / 2); ctx.rotate((1 - eq) * Math.PI * 0.5); const k = 0.4 + 0.6 * eq; ctx.scale(k, k); ctx.translate(-W / 2, -H / 2); draw(); ctx.restore(); ctx.globalAlpha = 1; }
    else if (q < 1 && tr === 'glitch') { draw(); const n = 12, hh = H / n; for (let k = 0; k < n; k++) { const rr = Math.sin(k * 91.7 + Math.floor(t * 30) * 13.1); if (rr * 0.5 + 0.5 >= q) ctx.drawImage(this.snap, 0, k * hh, W, hh, rr * W * 0.08 * (1 - q), k * hh, W, hh); } }
    else draw();
    if (q < 1) {
      if (tr === 'fade') { ctx.globalAlpha = 1 - q; ctx.drawImage(this.snap, 0, 0); }
      else if (tr === 'flash') { ctx.globalAlpha = (1 - q) ** 2 * 0.9; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
      else if (tr === 'dip' || tr === 'dipw') { // through black (or white): the old shot fades out, then the new one fades in
        if (q < 0.5) { ctx.drawImage(this.snap, 0, 0); ctx.globalAlpha = q * 2; } else ctx.globalAlpha = (1 - q) * 2;
        ctx.fillStyle = tr === 'dip' ? '#000' : '#fff'; ctx.fillRect(0, 0, W, H);
      }
      ctx.globalAlpha = 1;
    }
    if (this.R?.bars && !seg.map) { ctx.fillStyle = '#000'; const bh = Math.round(H * 0.075); ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh); }
    const inScene = (this.R?.scene || this.R?.stamps || this.R?.ttl || this.R?.cam) && tripScene(this, t); // a travel template's opening scene and stamps (travel.js)
    if (this.P.settings.titles && !inScene) {
      const P = this.P, hook = this.R?.hook;
      if (seg.hop) { /* the map card names the stop */ }
      else if (seg.map) this.drawTitle(hook || P.title, hook ? P.title : tripRange(P), lt - 0.3, true, seg.dur - 0.2);
      else if (seg.k === (this.R?.titleAt ?? 0) && !this.off) this.drawTitle(hook || P.title, hook ? '' : P.event?.story?.sub || tripRange(P), lt - (this.R?.titleDelay || 0), true, Math.min(hook ? 2.8 : 2.4, Math.max(hook ? 1.6 : 0, seg.dur - (this.R?.titleDelay || 0) - 0.1)));
      else if (seg.cap) { const c = capText(P, seg.cap); if (c.t) this.drawTitle(c.t, c.s, lt, false, Math.min(2.4, Math.max(1.2, seg.dur - 0.1))); }
      else if (seg.title === true) { const it = itemById(seg.id); const d = P._dayOf.get(it._day); this.drawTitle(dayLabel(P, it._day), d ? [fmtDay(d.key), destLine(P, d)].filter(Boolean).join(' · ') : '', lt, false); }
    }
    if (this.split) { splitCompose(this, t); return true; }
    const fin = Math.min(t / 0.5, (this.total - t) / 0.7); if (fin < 1) { ctx.globalAlpha = 1 - clamp(fin, 0, 1); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    return true;
  }
  async play({ record = false, onTick, onSeg } = {}) {
    await Promise.all([fontsFor((this.P.title || '') + (this.R?.ttl ? this.R.ttl.text + this.R.ttl.sub : '')), this.R?.ttl || this.R?.cam ? ttlFonts([{ scn: 'title', ttl: this.R.ttl?.ttl }, ...(this.R.cam ? [{ scn: 'cam' }] : [])]) : 0]);
    // musicLevel: 1 = as chosen, 0.3 = quiet under the clip sound, 0 = no music (the creator adds a song in Instagram)
    // sound moments: with music only, kept moments still play their own sound (with no music, only they do)
    const P = this.P, lvl = this.opt.musicLevel ?? 1; let mode = this.opt.silent ? 'none' : P.settings.sound; this.cur = null;
    const vo = !this.opt.silent && voOf(P), voOn = vo && vo.on !== false;
    this.ml = lvl * (P.settings.musVol ?? 1); // the music volume set on the timeline
    const mom = mode !== 'none' && P.settings.moments !== false && this.tl.some(s => s.snd);
    if (lvl === 0) mode = mode === 'mix' ? 'clip' : mode === 'music' ? (mom ? 'mom' : 'none') : mode;
    this.opt.momOnly = mode === 'music' || mode === 'mom';
    this.opt.clipAudio = mode === 'clip' || mode === 'mix' || mode === 'mom' || (mode === 'music' && mom); this.opt.duck = mode === 'mix' || (mode === 'music' && mom);
    if (mode !== 'none' || voOn) {
      this.ac = takeAC(); this.ac.resume().catch(() => { }); this.out = this.ac.createGain();
      if (!record) this.out.connect(this.ac.destination); // when recording, startRec takes the sound from this.out
      // music and clip sound go through one bus, which dips while the voice-over speaks
      this.bus = this.ac.createGain(); this.bus.connect(this.out);
      if (voOn) this.voBuf = await voBuffer(P, vo, this.ac).catch(() => null);
      if (mode === 'music' || mode === 'mix') { const own = P.settings.style === 'own' ? await songBuffer(P).catch(() => null) : null; const buf = own || await renderMusic(P.settings.style === 'own' ? 'sunny' : P.settings.style, this.total); this.music = this.ac.createBufferSource(); this.music.buffer = buf; this.musicGain = this.ac.createGain(); this.musicGain.gain.value = this.ml; this.music.connect(this.musicGain); if (own) { this.songAt = songStartAt(P, own); this.fade = this.ac.createGain(); this.musicGain.connect(this.fade); this.fade.connect(this.bus); } else this.musicGain.connect(this.bus); }
    }
    await Promise.all([0, 1, 2].map(i => this.seg(i)));
    let rec = null;
    if (record) { rec = await startRec(this.c, this.ac, this.ac ? this.out : null, { vbr: this.opt.vbr || 9e6, abr: this.opt.vbr && this.opt.vbr < 3e6 ? 128e3 : 160e3 }); }
    if (this.voBuf) voWire(this, this.voBuf, vo, this.ac.currentTime + 0.02);
    if (this.music) { const t0 = this.ac.currentTime + 0.02; this.music.start(t0, this.songAt || 0); if (this.fade) { this.fade.gain.setValueAtTime(1, t0 + Math.max(0, this.total - 1.5)); this.fade.gain.linearRampToValueAtTime(0.0001, t0 + this.total); } }
    this.playing = true; let t = 0, last = performance.now(), lastSeg = -1;
    await new Promise(resolve => {
      const step = now => {
        if (!this.playing) return resolve();
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        if (this.ac && (this.ac.state === 'suspended' || this.ac.state === 'interrupted') && !document.hidden && now - (this.kick || 0) > 500) { this.kick = now; this.ac.resume().catch(() => { }); } // a call or another app paused our sound
        const okk = this.frameAt(Math.min(t, this.total - 0.001)); if (this.opt.mark) { const sp = this.split; drawMark(sp ? sp.octx : this.ctx, sp ? sp.OW : this.W, sp ? sp.OH : this.H, 'tl'); }
        rec?.frame();
        if (okk || this.opt.noWait) t += dt; // waits (without skipping) if the next shot isn't decoded yet; not while a voice-over is recorded
        if (this.cur !== lastSeg) { lastSeg = this.cur; onSeg && onSeg(this.tl[this.cur]?.k ?? -1); }
        onTick && onTick(t / this.total);
        if (t >= this.total) { this.playing = false; return resolve(); }
        this.raf = requestAnimationFrame(step);
      };
      this.raf = requestAnimationFrame(step);
    });
    let blob = null;
    if (rec) { try { blob = await rec.stop(); } catch (e) { this.cleanup(); throw e; } }
    this.cleanup(); return blob;
  }
  stop() { this.playing = false; cancelAnimationFrame(this.raf); this.cleanup(); }
  cleanup() { if (this._map) { freeCanvas(this._map.fg); this._map = null; } if (this.split?.r) { freeCanvas(this.split.r.fg); this.split.r = null; } try { this.music?.stop(); } catch (e) { } try { this.vo?.stop(); } catch (e) { } for (const i of [...this.done.keys()]) this.drop(i); this.prep.forEach((p, i) => p.then(() => this.drop(i))); this.prep.clear(); if (this.ac && this.ac.state !== 'closed') this.ac.close().catch(() => { }); }
}
/* caption words, worked out when drawn so renamed days and places show */
function capText(P, c) {
  const d = c.day && P._dayOf?.get(c.day), place = c.dest ? P._destName?.get(c.dest) : '';
  if (c.k === 'day') return { t: dayLabel(P, c.day), s: P.event?.story?.ch?.[c.day] || (d ? [fmtDay(d.key), destLine(P, d)].filter(Boolean).join(' · ') : '') };
  if (c.k === 'stop') return { t: place || dayLabel(P, c.day), s: [`Stop ${c.n}`, place ? dayLabel(P, c.day) : d ? fmtDay(d.key) : ''].filter(Boolean).join(' · ') };
  if (c.k === 'place') return { t: place || '', s: d ? fmtDay(d.key) : '' };
  return { t: c.t || '', s: c.s || '' };
}
function wrapText(ctx, text, maxW) { const words = String(text).split(/\s+/), lines = []; let cur = ''; for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur); return lines; }
function tripRange(P) { const d = P._days; if (!d?.length) return ''; const a = fmtDay(d[0].key), b = fmtDay(d[d.length - 1].key); return d.length > 1 ? `${a} – ${b}` : a; }
function pickMime(audio) {
  // H.264 video first (plays everywhere); AAC audio where the browser has an encoder, otherwise Opus
  const list = audio ? ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4D401F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1.640028,opus', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
    : ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  return list.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}
const canRecordMp4 = () => !!window.MediaRecorder && pickMime(true).startsWith('video/mp4');
const recordsH264 = () => /avc1/.test(pickMime(true));
