/* ---------- Reel Studio renderer: audio-clock driven, so cuts land exactly on the soundtrack; same code for preview and export ---------- */
const VFONT = FONT_DISPLAY;
/* reversed shots: browsers can't play video backwards, so grab the frames once (15 a second) and show them last to first */
async function vRevFrames(v, sh, W, H) {
  const span = Math.min(sh.dur * (sh.sp || 1), 8), n = Math.max(2, Math.round(span / (sh.sp || 1) * 15)), k = Math.min(1, 640 / Math.max(W, H) * 1.5);
  const sw = srcW(v), shh = srcH(v), s = Math.min(1, Math.max(W, H) * k / Math.max(sw, shh)), c = canvasOf(Math.round(sw * s), Math.round(shh * s)), x = c.getContext('2d'), out = [];
  for (let i = 0; i < n; i++) { const at = sh.in + span * i / (n - 1); if (Math.abs(v.currentTime - at) > 1e-3) { v.currentTime = at; await once(v, 'seeked', 5000).catch(() => { }); } x.drawImage(v, 0, 0, c.width, c.height); out.push(await createImageBitmap(c)); }
  freeCanvas(c); return out.reverse();
}
/* keeps a playing video in step with the sound. A small gap is closed by playing a little faster or slower; only a big one seeks.
   Seeking for every small gap froze the picture on phones: a seek takes longer than the gap it closes, so the video was late
   again when it finished, and the next seek started, on and on, while the sound (and text) carried on. Returns true when it seeks. */
function vKeepUp(v, exp, rate, lead = 0) {
  const gap = exp - v.currentTime, far = Math.abs(gap);
  if (v.seeking) return false;
  if (far > 1.2 * Math.max(1, rate)) { v._late = 0; v.currentTime = clamp(exp + lead, 0, v.duration || 1e9); return true; }
  if (far > 0.2) v._late = Math.sign(gap); else if (far < 0.05 || Math.sign(gap) !== v._late) v._late = 0;
  const want = clamp(rate * (v._late > 0 ? 1.4 : v._late < 0 ? 0.7 : 1), 0.1, 8); if (Math.abs(v.playbackRate - want) > 0.04) v.playbackRate = want;
  return false;
}
/* how long this phone takes to get a clip moving after play(), in seconds: learnt while playing, so the run-up fits the phone */
let VSTART = IOS ? 0.5 : 0.2;
/* timed exports: keep the time of the picture that is really on show (r.mt), how many came (r.cn) and how far apart the clip's own pictures are (r.gap) */
function watchPics(v, r) { if (!v.requestVideoFrameCallback) return; const cb = (n, m) => { const d = (m.mediaTime - r.mt) / (m.presentedFrames - r.pf); if (d > 0.004 && d < 0.2) r.gap = Math.min(r.gap || 1, d); r.pf = m.presentedFrames; r.mt = m.mediaTime; r.cn = (r.cn || 0) + 1; r.cb = v.requestVideoFrameCallback(cb); }; r.cb = v.requestVideoFrameCallback(cb); }
class VlogPlayer {
  constructor(canvas, plan, cap, mix, opt = {}) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.W = canvas.width; this.H = canvas.height;
    this.plan = plan; this.shots = plan.shots; this.cap = cap; this.mix = mix; this.opt = opt;
    this.base = canvasOf(this.W, this.H); this.bx = this.base.getContext('2d');
    this.prep = new Map(); this.ready = new Map(); this.i = -1; this.raf = 0; this.playing = false;
  }
  load(i) {
    if (i < 0 || i >= this.shots.length) return Promise.resolve(null);
    if (!this.prep.has(i)) this.prep.set(i, this._load(this.shots[i]).then(r => (this.ready.set(i, r), r), e => { const r = { err: e }; this.ready.set(i, r); return r; }));
    return this.prep.get(i);
  }
  async _load(sh) {
    const c = vClip(sh.clip); if (!c) throw new Error('missing clip');
    if (c.kind === 'photo') { // a 2K or 4K export reads the photo again in more detail than its working copy
      const fine = this.opt.fine && c.file && Math.max(c.w, c.h) > 2200 ? await decodeImage(c.file).then(async im => { const q = await vStillOf(im, Math.max(this.W, this.H) > 3000 ? 3840 : 3000); im.close?.(); return q; }).catch(() => null) : null;
      return { kind: 'photo', img: fine || c.still, fine, c };
    }
    const v = takeVideo(); v.src = c.url;
    // playing live, the next clip is started a moment before its cut (the run-up), so it is already moving when it comes on
    const sp0 = sh.cv ? vCurveRate(sh.cv, sh.soff / sh.sdur) * (sh.sp || 1) : sh.sp || 1, pre = this.timed || sh.frz || sh.rev ? 0 : Math.min(clamp(VSTART + 0.1, 0.25, 1.2), sh.in / sp0);
    try { await vidReady(v); v.currentTime = sh.in - pre * sp0; await once(v, 'seeked', 8000).catch(() => { }); } catch (e) { giveVideo(v); throw e; }
    if (sh.frz) { const img = await createImageBitmap(v).catch(() => null); giveVideo(v); if (!img) throw new Error('no frame'); return { kind: 'video', img, frz: 1, c }; }
    if (sh.rev) { const frames = await vRevFrames(v, sh, this.W, this.H); giveVideo(v); return { kind: 'video', frames, c }; }
    v.playbackRate = v.defaultPlaybackRate = clamp(sp0, 0.1, 8);
    const r = { kind: 'video', v, c, pre };
    // the time of the picture that is really on show: currentTime can run ahead of it while a phone's decoder starts up
    if (this.timed || c.psn || this.plan.segs[sh.si]?.cbg || V.layers.some(L => L.beh)) watchPics(v, r);
    return r;
  }
  /* timed export: may the reel's clock go on at time t? Only when the clip on show has really got there. A clip that won't
     play is stepped through by seeking after 4 s, and after 10 s the reel goes on without waiting for it */
  arrived(t, now) {
    const i = this.shotAt(t), sh = this.shots[i], r = this.ready.get(i); if (!sh) return true; if (!r) return false; if (!r.v || r.err || r.give) return true;
    const v = r.v, rate = Math.max(1, sh.cv ? vCurveRate(sh.cv, (sh.soff + t - sh.start) / sh.sdur) * (sh.sp || 1) : sh.sp || 1), want = Math.min(vSrcAt(sh, t - sh.start), Math.max(0, (v.duration || 1e9) - 0.04));
    const seen = r.noPlay || !r.cn || v.currentTime - r.mt > 0.5 ? v.currentTime : r.mt /* (a browser that stops telling: go by the video's clock) */, far = want - seen;
    if (v.readyState >= 2 && !v.seeking && (v.ended || r.noPlay ? Math.abs(far) < 0.08 || v.ended : !v.paused && v.currentTime !== r.at0 && far < 0.15 * rate)) { r.late = 0; return true; }
    r.late = r.late || now; if (now - r.late > 10000) r.give = true; else if (now - r.late > 4000 && !r.noPlay) { r.noPlay = true; v.pause(); }
    return false;
  }
  drop(i) { const r = this.ready.get(i); if (r?.fine) { if (r.fine.src) URL.revokeObjectURL(r.fine.src); else freeCanvas(r.fine); } r?.frames?.forEach(f => f.close?.()); if (r?.frz) r.img?.close?.(); if (r?.v) { if (r.cb) try { r.v.cancelVideoFrameCallback(r.cb); } catch (e) { } giveVideo(r.v); } this.ready.delete(i); this.prep.delete(i); }
  shotAt(t) { let i = Math.max(0, this.i); const s = this.shots; while (i < s.length - 1 && t >= s[i].start + s[i].dur) i++; while (i > 0 && t < s[i].start) i--; return i; }
  frame(t, live) {
    if (this.dead || this === V.poster && V.player) return false; // the still preview shares its canvas with the playing one
    this.wait = false;
    if (!this.shots.length) { this.ctx.fillStyle = '#000'; this.ctx.fillRect(0, 0, this.W, this.H); return true; }
    const i = this.shotAt(t), sh = this.shots[i], r = this.ready.get(i);
    if (!r) { this.load(i); return false; }
    if (i !== this.i) {
      if (this.i >= 0 && sh.si != null && this.plan.segs[sh.si]?.start === sh.start) { this.snap = this.snap || canvasOf(this.W, this.H); this.snap.getContext('2d').drawImage(this.base, 0, 0); this.snapFor = sh.si; if (this.mtOn) psnCan(this, 'mtS', this.mtB.width, this.mtB.height).getContext('2d').drawImage(this.mtB, 0, 0); else { freeCanvas(this.mtS); this.mtS = null; } }
      const old = this.ready.get(this.i); if (old?.v) old.v.pause();
      for (const k of [...this.ready.keys()]) if (k < i - (this.timed && IOS ? 0 : 1) || k > i + (IOS ? 3 : 4)) this.drop(k); // iPhones run out of video decoders and memory sooner
      this.i = i; for (let k = 1; k <= (IOS ? this.W * this.H > 5e6 ? 1 : 2 : 3); k++) this.load(i + k);
    }
    const lt = t - sh.start;
    if (r.frames) this.drawBase(r, sh, lt);
    else if (r.v) {
      const exp = Math.min(vSrcAt(sh, lt), Math.max(0, (r.v.duration || 1e9) - 0.04)), rate = clamp(sh.cv ? vCurveRate(sh.cv, (sh.soff + lt) / sh.sdur) * (sh.sp || 1) : sh.sp || 1, 0.1, 8);
      if (live) {
        if (r.at0 == null) { r.at0 = r.v.paused ? r.v.currentTime : -1; if (r.v.paused && !this.timed) r.p0 = performance.now(); }
        if (r.v.paused && !r.v.ended && !r.v.seeking && !r.noPlay && !this.hold) r.v.play().catch(e => { if (e?.name === 'NotAllowedError') r.noPlay = true; }); // refused: step through the clip by seeking instead
        if (r.noPlay) { if (Math.abs(r.v.currentTime - exp) > 0.07 && !r.v.seeking) r.v.currentTime = exp; } else vKeepUp(r.v, exp, rate * (this.pace || 1));
        if (!this.timed) {
          const on = [r];
          for (const k of [1, 2]) { const n = this.ready.get(i + k), s2 = this.shots[i + k]; if (!n?.v) continue; on.push(n); if (n.pre && n.v.paused && !n.noPlay && !this.hold && s2.start - t <= n.pre) { n.p0 = n.p0 || performance.now(); n.at0 = n.at0 ?? n.v.currentTime; n.v.play().catch(() => { }); } } // the run-up of the next clips (two, when shots are short)
          for (const q of on) if (q.p0 && q.v.currentTime > q.at0 + 0.01) { const s = (performance.now() - q.p0) / 1000 - (q.v.currentTime - q.at0) / (q.v.playbackRate || 1); VSTART = clamp(VSTART * 0.5 + s * 0.5, 0, 1.5); q.p0 = 0; }
        }
      }
      else if (Math.abs(r.v.currentTime - exp) > 0.05 && !r.v.seeking && r.want !== exp) { r.want = exp; r.v.currentTime = exp; }
      if (this === V.poster && !live) { // the still preview: the clip is on its way to this moment, so draw again once it is there, or the last change would not show
        this.at = t; if (r.v.seeking && !r.again) { r.again = 1; r.v.addEventListener('seeked', () => { r.again = 0; if (this === V.poster && !V.player) this.frame(this.at, false); }, { once: true }); } else if (!r.v.seeking) r.want = null;
      }
      if (r.v.readyState >= 2 && !r.v.seeking) this.drawBase(r, sh, lt); else this.wait = !r.noPlay; // play() stops the sound until the picture is there
    } else if (!r.err) this.drawBase(r, sh, lt);
    const { ctx } = this; this.compose(sh, t);
    this.overlays(t);
    return true;
  }
  drawBase(r, sh, lt) {
    const { bx: ctx, W, H } = this, seg = this.plan.segs[sh.si] || {}, own = !sh.roll || sh.si == null || seg.clip === sh.clip, cr = own && seg.crop ? seg.crop : null;
    let src = r.frames ? r.frames[clamp(Math.floor(lt / sh.dur * r.frames.length), 0, r.frames.length - 1)] : r.v || r.img;
    const stb = own && seg.stab ? vStabAt(seg, r.c, r.v ? r.v.currentTime : r.frames ? sh.in + (1 - lt / sh.dur) * sh.dur * (sh.sp || 1) : sh.in) : null; let turned = false, put = null, turn = m => m; // steadied: the crop window follows the shake
    if (cr && (cr.r || cr.fh || cr.fv || cr.a)) { // turn, flip and straighten the clip first
      const gm = geoMatrix({ r: cr.r || 0, fh: cr.fh, fv: cr.fv, a: cr.a || 0 }, srcW(src), srcH(src), true), k = Math.min(1, Math.max(1280, this.opt.fine ? Math.max(W, H) : 0) / Math.max(gm.OW, gm.OH)), tc = this.rotC = this.rotC || canvasOf(2, 2);
      const w = Math.max(2, Math.round(gm.OW * k)), h = Math.max(2, Math.round(gm.OH * k)); if (tc.width !== w || tc.height !== h) { tc.width = w; tc.height = h; }
      const tx = tc.getContext('2d'); tx.setTransform(new DOMMatrix().scale(w / gm.OW, h / gm.OH).multiply(gm.M)); if (stb) tx.drawImage(src, -stb.o[0] * srcW(src), -stb.o[1] * srcH(src)); else tx.drawImage(src, 0, 0); tx.setTransform(1, 0, 0, 1, 0, 0); const pw = srcW(src), ph = srcH(src);
      turn = m => { const k2 = Math.min(1, 640 / Math.max(w, h)), c2 = psnCan(this, 'mtT', Math.round(w * k2), Math.round(h * k2)), x2 = c2.getContext('2d'); x2.save(); x2.setTransform(new DOMMatrix().scale(c2.width / gm.OW, c2.height / gm.OH).multiply(gm.M)); x2.drawImage(m, stb ? -stb.o[0] * pw : 0, stb ? -stb.o[1] * ph : 0, pw, ph); x2.restore(); return c2; }; // (the people's outline goes through the same turn)
      src = tc; turned = true;
    }
    const sw = srcW(src), shh = srcH(src), sp0 = (sh.start - (seg.start ?? sh.start)), q0 = clamp((sp0 + lt) / (seg.dur || sh.dur), 0, 1), e = q0 * q0 * (3 - 2 * q0);
    let z = (sh.zoom || 1) * (cr?.z || 1); const bx0 = cr?.fx ?? 0.5, by0 = cr?.fy ?? (z > 1 && !cr ? 0.42 : 0.5); let fx = bx0, fy = by0; if (r.kind === 'photo' && !r.frz && (!seg.kf || seg.kf === 'none')) z *= 1 + 0.08 * clamp(lt / sh.dur, 0, 1);
    if (own) switch (seg.kf) { case 'in': z *= 1 + 0.25 * e; break; case 'out': z *= 1.25 - 0.25 * e; break; case 'left': z *= 1.18; fx = bx0 + 0.15 - 0.3 * e; break; case 'right': z *= 1.18; fx = bx0 - 0.15 + 0.3 * e; break; case 'up': z *= 1.18; fy = by0 + 0.15 - 0.3 * e; break; case 'punch': z *= q0 < 0.12 ? 1 + 0.3 * (1 - (1 - q0 / 0.12) ** 3) : 1.3; break; }
    if (stb) z *= stb.z;
    const mine = seg.look && (!sh.roll || seg.clip === sh.clip), lut = mine && vLutOf(seg), lk = mine && seg.look !== 'auto' ? VFILT[seg.look] : VLOOK[V.opt.look], amt = lk && lk === VFILT[seg.look] ? vLookAmt(seg) : 1, look = lookMix(lk?.[1] || 'none', amt), tint = lk?.[2], ex = !vIsPlain() && r.c.exposure && Math.abs(r.c.exposure - 1) > 0.03 ? ` brightness(${r.c.exposure.toFixed(3)})` : '';
    const adj = own ? seg.adj : null, f = ((look === 'none' ? '' : look) + ex + vAdjFilter(adj)).trim() || 'none';
    this.cut = null;
    if (seg.lay && own) { // a template's camcorder box or three strips (titles.js)
      const near = k => { const n = this.ready.get(sh.si == null ? -1 : this.i + k); return n && !n.err ? n.frames?.[0] || n.v || n.img : null; }, fit = x => x && srcW(x) > 0 && (x.readyState === undefined || x.readyState >= 2) ? x : null;
      layBase(ctx, W, H, seg.lay, [src, fit(near(1)) || fit(near(-2)), fit(near(2)) || fit(near(-1)), fit(near(3)) || fit(near(-1))], sp0 + lt, f, seg.dur, lut); // (its own drawing asks for the filter)
    } else {
    const [gs, cf] = gradeFor(src, f, lut); src = gs; // where it is already filtered, cf is 'none'
    const mv = stb && !turned ? stb.o : [0, 0], kx = srcW(src) / sw, ky = srcH(src) / shh;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const bg = seg.bg || V.opt.bg || (V.opt.fit ? 'blur' : 'fill'), diff = Math.abs(Math.log((sw / shh) / (W / H))) > (V.opt.bg ? 0.04 : 0.5);
    if (bg !== 'fill' && diff) {
      if (bg === 'blur') { const q = cropRect(sw, shh, W / H, {}); q.x *= kx; q.w *= kx; q.y *= ky; q.h *= ky; if (ctxFilterOK()) { ctx.filter = `blur(${Math.round(Math.min(W, H) * 0.03)}px) brightness(0.6) saturate(1.2)`; ctx.drawImage(src, q.x, q.y, q.w, q.h, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1); } else vSoftBg(ctx, src, q, W, H); }
      else if (bg === 'grad') { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#ffb03a'); g.addColorStop(0.52, '#ff4f7b'); g.addColorStop(1, '#a35bff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
      else { ctx.fillStyle = bg === 'white' ? '#fff' : '#000'; ctx.fillRect(0, 0, W, H); }
      if ('filter' in ctx) ctx.filter = cf; const k = Math.min(W / sw, H / shh) * z, w = sw * k, h = shh * k; put = (x, im) => { x.save(); if (stb) { const cw = w / stb.z, chh = h / stb.z; x.beginPath(); x.rect((W - cw) / 2, (H - chh) / 2, cw, chh); x.clip(); } x.drawImage(im, (W - w) / 2 - mv[0] * w, (H - h) / 2 - mv[1] * h, w, h); x.restore(); }; put(ctx, src);
    } else {
      if ('filter' in ctx) ctx.filter = cf; const q = cropRect(sw, shh, W / H, { z, fx, fy }); q.x = clamp(q.x + mv[0] * sw, 0, sw - q.w); q.y = clamp(q.y + mv[1] * shh, 0, shh - q.h); ctx.drawImage(src, q.x * kx, q.y * ky, q.w * kx, q.h * ky, 0, 0, W, H); put = (x, im) => { const ax = srcW(im) / sw, ay = srcH(im) / shh; x.drawImage(im, q.x * ax, q.y * ay, q.w * ax, q.h * ay, 0, 0, W, H); }; if (r.kind === 'photo' && !(cr && (cr.r || cr.fh || cr.fv || cr.a))) this.cut = { src: r.img, q, f, lut };
    }
    }
    if ('filter' in ctx) ctx.filter = 'none';
    if (tint) { ctx.save(); ctx.globalCompositeOperation = tint[1]; ctx.globalAlpha = tint[2] * amt; ctx.fillStyle = tint[0]; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (adj) vAdjOver(ctx, adj, W, H);
    this.people(r, sh, lt, seg, own, put, turn); // vperson.js
  }
  /* transition into a clip (first 0.4 s), then the clip's effect, on top of the drawn frame */
  compose(sh, t) {
    const { ctx, W, H } = this, seg = this.plan.segs[sh.si] || {}; ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); this.place(ctx, this.base, this.snap, sh, t); ctx.restore();
    if (seg.fx && seg.fx !== 'none') this.effect(seg.fx, t, t - (seg.start ?? 0), seg);
  }
  /* the clip and the one before it, put where the transition, animation or shake has them. matte: the same moves for the outlines
     of the people in them (vperson.js), where base and snap are see-through pictures of any size */
  place(ctx, base, snap, sh, t, matte) {
    const { W, H } = this, seg = this.plan.segs[sh.si] || {}, st = seg.start ?? 0, lt = t - st, TD = 0.4; if (matte && !snap) snap = psnCan(this, 'pc', 2, 2);
    const tr = seg.tr && seg.tr !== 'none' && lt < TD && (sh.si > 0 ? this.snap && this.snapFor === sh.si : seg.tr === 'fade' || seg.tr === 'dip') ? (sh.si > 0 ? seg.tr : 'open') : null, p = tr ? clamp(lt / TD, 0, 1) : 1, e = 1 - (1 - p) ** 3;
    ctx.save();
    const fa = vFxAmt(seg); if (seg.fx === 'shake') ctx.translate(Math.sin(t * 47) * W * 0.008 * fa, Math.cos(t * 39) * H * 0.006 * fa);
    if (seg.fx === 'pulse' && this.plan.beat) { const b = this.plan.beat, ph = ((t - (this.plan.off || 0)) % b + b) % b / b, k = 1 + 0.05 * fa * Math.max(0, 1 - ph * 5); ctx.translate(W / 2, H / 2); ctx.scale(k, k); ctx.translate(-W / 2, -H / 2); }
    const xf = !tr && vAnimXf(seg, lt, W, H);
    if (xf) vDrawXf(ctx, base, xf, W, H);
    else if (!tr) ctx.drawImage(base, 0, 0, W, H);
    else if (tr === 'open') { ctx.globalAlpha = e; ctx.drawImage(base, 0, 0, W, H); } // first clip with Fade: fades in from black
    else if (tr === 'swipeup' || tr === 'swipedown' || tr === 'whip' || tr === 'zoomblur') vBlurTr(tr, p, W, H, (dx, dy, k, w) => { const im = w ? base : snap; if (k === 1) ctx.drawImage(im, dx, dy, W, H); else ctx.drawImage(im, W * (1 - k) / 2 + dx, H * (1 - k) / 2 + dy, W * k, H * k); }, ctx);
    else if (tr === 'dip') { ctx.globalAlpha = p < 0.5 ? 1 - p * 2 : p * 2 - 1; ctx.drawImage(p < 0.5 ? snap : base, 0, 0, W, H); } // old shot to black, then the new one up from black
    else if (tr === 'fade') { if (matte) ctx.globalAlpha = e; ctx.drawImage(base, 0, 0, W, H); ctx.globalAlpha = 1 - e; ctx.drawImage(snap, 0, 0, W, H); }
    else if (tr === 'flash') { ctx.drawImage(p < 0.3 ? snap : base, 0, 0, W, H); ctx.globalAlpha = 1 - Math.abs(p - 0.3) / 0.7; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
    else if (tr === 'slide') { const x = Math.round((1 - e) * W); ctx.drawImage(snap, x - W, 0, W, H); ctx.drawImage(base, x, 0, W, H); }
    else if (tr === 'zoom') { ctx.save(); ctx.globalAlpha = 1 - e; ctx.translate(W / 2, H / 2); ctx.scale(1 + e * 0.6, 1 + e * 0.6); ctx.drawImage(snap, -W / 2, -H / 2, W, H); ctx.restore(); ctx.save(); ctx.globalAlpha = e; ctx.translate(W / 2, H / 2); const k = 1.4 - 0.4 * e; ctx.scale(k, k); ctx.drawImage(base, -W / 2, -H / 2, W, H); ctx.restore(); }
    else if (tr === 'spin') { ctx.drawImage(snap, 0, 0, W, H); ctx.save(); ctx.globalAlpha = e; ctx.translate(W / 2, H / 2); ctx.rotate((1 - e) * Math.PI * 0.5); const k = 0.4 + 0.6 * e; ctx.scale(k, k); ctx.drawImage(base, -W / 2, -H / 2, W, H); ctx.restore(); }
    else if (tr === 'glitch') { const n = 14, hh = H / n; for (let k = 0; k < n; k++) { const r = Math.sin(k * 91.7 + Math.floor(t * 30) * 13.1), src = r * 0.5 + 0.5 < p ? base : snap, dx = r * W * 0.08 * (1 - p); const sy = srcH(src) / H; ctx.drawImage(src, 0, k * hh * sy, srcW(src), hh * sy, dx, k * hh, W, hh); } }
    ctx.restore();
  }
  /* a drawn travel scene or stamp (travel.js) */
  scene(L, t) {
    const { ctx, W, H } = this, lt = t - L.t0; if (L.scn === 'cam') return camDraw(ctx, W, H, L, t); if (L.scn === 'title') return ttlDraw(ctx, W, H, L, lt, L.t1 - L.t0, () => { const c = this.cut; if (c) drawCut(ctx, W, H, c.src, c.q, c.f, c.lut); }); if (L.scn !== 'stamp') return tvScene(ctx, W, H, L.scn, L, lt, L.t1 - L.t0, this.tv = this.tv || {});
    const b = tvStamp(ctx, W, H, L, lt, L.t1 - t); this.lboxes.push({ id: L.id, x: L.x - b.w / W / 2, y: L.y - b.h / H / 2, w: b.w / W, h: b.h / H });
  }
  layer(L, t) {
    L = vLoopAt(vKfAt(L, t), t);
    if (L.kind === 'pip') return this.pip(L, t);
    if (L.kind === 'scene') return this.scene(L, t);
    if (L.kind === 'draw') return vDrawLayer(this, L, t);
    if (L.kind === 'text' && this === V.poster && !this.playing && V.lsel === L.id) L = { ...L, anim: 'none', out: 'cut' }; // being edited: shown whole even where it is still coming in, so it can be seen and dragged
    const { ctx, W, H } = this, u = Math.min(W, H), lt = t - L.t0, inp = clamp(lt / 0.35, 0, 1), outp = clamp((L.t1 - t) / 0.25, 0, 1), ez = 1 - (1 - inp) ** 3;
    let a = vTxtOutA(L, t, outp) * clamp(L.op ?? 1, 0, 1), sc = L.size || 1, dx = 0, dy = 0, rot = (L.rot || 0) * Math.PI / 180, txt = L.text || '';
    switch (L.anim) {
      case 'pop': sc *= inp < 1 ? 0.3 + 0.7 * ez + Math.sin(inp * Math.PI) * 0.18 : 1; a *= Math.min(1, inp * 3); break;
      case 'fade': a *= inp; break;
      case 'slide': dy = (1 - ez) * H * 0.08; a *= inp; break;
      case 'type': if (L.kind === 'text') { const ch = vClusters(txt), n = Math.ceil(clamp(lt / Math.min(1.2, (L.t1 - L.t0) * 0.6), 0, 1) * ch.length); txt = ch.slice(0, n).join(''); } break;
      case 'bounce': dy = -Math.abs(Math.sin(lt * 4)) * u * 0.03; sc *= 0.5 + 0.5 * ez; break;
      case 'zoom': sc *= 2.2 - 1.2 * ez; a *= inp; break;
      case 'neon': a *= lt < 0.5 ? (Math.sin(lt * 60) > 0 ? 1 : 0.2) : 0.9 + 0.1 * Math.sin(lt * 9); break;
      case 'wave': a *= inp; break;
    }
    if (L.kind === 'text') { if (VTXT[L.anim]) a *= Math.min(1, inp * 3); const o = vTxtOut(L, t, txt, H); txt = o.txt; sc *= o.sc; dy += o.dy; }
    if (L.kind === 'sticker' && !L.art && !L.loop && L.anim !== 'none') rot += Math.sin(lt * 2.4) * 0.08;
    if (a <= 0.01 || !txt && !L.art) return;
    if (L.art) { // a moving sticker (vstick.js)
      if (!VART[L.art]) return; ctx.save(); ctx.globalAlpha = a; ctx.translate(L.x * W + dx, L.y * H + dy); ctx.rotate(rot); ctx.scale(sc, sc); const [w, h] = vArtDraw(ctx, L, lt, L.t1 - L.t0, u);
      this.lboxes.push({ id: L.id, x: L.x - w * sc / 2 / W, y: L.y - h * sc / 2 / H, w: w * sc / W, h: h * sc / H });
      if (!this.playing && V.lsel === L.id) { ctx.setLineDash([u * 0.012, u * 0.009]); ctx.lineWidth = Math.max(2, u * 0.003); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.globalAlpha = 1; ctx.strokeRect(-w / 2, -h / 2, w, h); }
      ctx.restore(); return;
    }
    ctx.save(); ctx.globalAlpha = a; ctx.translate(L.x * W + dx, L.y * H + dy); ctx.rotate(rot); ctx.scale(sc, sc);
    const meme = L.kind === 'text' && L.style === 'meme'; if (meme) txt = txt.toUpperCase(); // meme captions: big white capitals with a black edge
    const fs = u * (L.kind === 'sticker' ? 0.16 : meme ? 0.095 : 0.075 * (VTF_K[L.font] || 1)), font = meme ? MEME_FONT : (VTF[L.font] || VTF.sans)[1]; ctx.font = `${L.kind === 'sticker' ? 400 : L.font === 'hand' || L.font === 'serif' || L.font === 'slim' ? 700 : VTF_W[L.font] || (TTL_FONTS[L.font] ? L.font === 'film' ? 800 : 400 : 900)} ${fs}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    const lines = L.kind === 'sticker' ? [txt] : wrapText(ctx, txt, W * 0.8 / (L.size || 1)).slice(0, 4), lh = fs * 1.22, wMax = Math.max(...lines.map(l => ctx.measureText(l).width)), hh = lines.length * lh;
    let col = L.color || '#fff'; const st = L.kind === 'sticker' ? 'sticker' : L.style || 'shadow';
    if (st === 'chat') { // a chat-app message bubble (white, or WhatsApp green for "me"), with a small tail
      const pad = fs * 0.5, bw = wMax + pad * 2, bh = hh + pad * 1.1, left = (L.x ?? 0.5) <= 0.5; ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = fs * 0.3; ctx.shadowOffsetY = fs * 0.06;
      ctx.fillStyle = col; rrect(ctx, -bw / 2, -bh / 2, bw, bh, fs * 0.45); ctx.fill();
      const tx0 = left ? -bw / 2 + fs * 0.3 : bw / 2 - fs * 0.3; ctx.beginPath(); ctx.moveTo(tx0 - fs * 0.25, bh / 2 - fs * 0.3); ctx.lineTo(left ? -bw / 2 - fs * 0.25 : bw / 2 + fs * 0.25, bh / 2 + fs * 0.12); ctx.lineTo(tx0 + fs * 0.35, bh / 2 - fs * 0.05); ctx.closePath(); ctx.fill(); ctx.restore(); }
    if (st === 'box' || st === 'tag') { const pad = fs * (st === 'tag' ? 0.45 : 0.35); ctx.fillStyle = st === 'tag' ? col : col === '#111111' ? '#fff' : 'rgba(0,0,0,.72)'; rrect(ctx, -wMax / 2 - pad, -hh / 2 - pad * 0.6, wMax + pad * 2, hh + pad * 1.2, st === 'tag' ? (hh + pad * 1.2) / 2 : fs * 0.22); ctx.fill(); }
    if (st === 'label') { const p = fs * 0.32, k = fs * 0.09; ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = fs * 0.2; ctx.fillStyle = col === '#ffffff' ? '#ffd23e' : col; rrect(ctx, -wMax / 2 - p - k, -hh / 2 - p * 0.35 - k, wMax + (p + k) * 2, hh + p * 0.7 + k * 2, fs * 0.36); ctx.fill(); ctx.restore(); ctx.fillStyle = '#0c0c0c'; rrect(ctx, -wMax / 2 - p, -hh / 2 - p * 0.35, wMax + p * 2, hh + p * 0.7, fs * 0.3); ctx.fill(); } // a black sticker label with a coloured edge
    if (L.kind === 'sticker') { const q = Math.ceil((L.size || 1) * 4) / 4, im = this.emoji(txt, fs, q, ctx.font), w = im.width / q, h = im.height / q; ctx.drawImage(im, -w / 2, -h / 2, w, h); }
    else { const TX = vTxtPlan(L, lines, lt, t); lines.forEach((l, k) => {
      const y = (k - (lines.length - 1) / 2) * lh;
      const draw = (x, yy, s) => {
        if (st === 'outline' || st === 'meme') { ctx.lineWidth = fs * (st === 'meme' ? 0.22 : 0.16); ctx.strokeStyle = col === '#111111' ? '#fff' : '#000'; ctx.strokeText(s, x, yy); }
        if (st === 'neon') { ctx.shadowColor = col; ctx.shadowBlur = fs * 0.5; }
        if (st === 'shadow' || st === 'sticker') { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = fs * 0.18; ctx.shadowOffsetY = fs * 0.04; }
        if (st === 'grad') { const g = ctx.createLinearGradient(-wMax / 2, 0, wMax / 2, 0); g.addColorStop(0, '#ffb03a'); g.addColorStop(0.5, '#ff4f7b'); g.addColorStop(1, '#a35bff'); ctx.fillStyle = g; ctx.lineWidth = fs * 0.1; ctx.strokeStyle = '#fff'; ctx.strokeText(s, x, yy); }
        else ctx.fillStyle = st === 'tag' ? (col === '#ffffff' || col === '#ffe14d' ? '#111' : '#fff') : st === 'chat' ? '#111' : st === 'neon' || st === 'label' ? '#fff' : col;
        ctx.fillText(s, x, yy); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      };
      if (L.anim === 'wave' && L.kind === 'text') { const ch = vClusters(l); let x = -ctx.measureText(l).width / 2; ch.forEach((c, j) => { const w = ctx.measureText(c).width; draw(x + w / 2, y + Math.sin(lt * 6 - j * 0.5) * fs * 0.12, c); x += w; }); }
      else if (TX) vTxtDraw(ctx, TX, k, l, y, fs, draw, c => { col = c || L.color || '#fff'; });
      else draw(0, y, l);
    }); }
    const bw = (wMax + fs * 0.8) * sc, bh = (hh + fs * 0.6) * sc; this.lboxes.push({ id: L.id, x: (L.x * W - bw / 2) / W, y: (L.y * H - bh / 2) / H, w: bw / W, h: bh / H });
    if (!this.playing && V.lsel === L.id) { ctx.setLineDash([fs * 0.15, fs * 0.12]); ctx.lineWidth = Math.max(2, fs * 0.03); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.globalAlpha = 1; ctx.strokeRect(-wMax / 2 - fs * 0.4, -hh / 2 - fs * 0.3, wMax + fs * 0.8, hh + fs * 0.6); }
    ctx.restore();
  }
  /* a sticker drawn once with its shadow and reused: drawing the emoji and blurring its shadow again on every frame is slow on phones */
  emoji(txt, fs, size, font) {
    const m = this.emo = this.emo || new Map(), key = txt + '|' + Math.round(fs * size); let c = m.get(key); if (c) return c;
    if (m.size > 11) { const [k, old] = m.entries().next().value; freeCanvas(old); m.delete(k); }
    const n = [...txt].length > 2 ? 2.2 : 1.7; c = canvasOf(Math.ceil(fs * size * n), Math.ceil(fs * size * 1.7)); const x = c.getContext('2d'); x.font = font.replace(/[\d.]+px/, fs * size + 'px'); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = fs * 0.18; x.shadowOffsetY = fs * 0.04; x.fillText(txt, c.width / 2, c.height / 2); m.set(key, c); return c;
  }
  /* picture in picture: a second clip in a small frame, kept in sync with the reel's clock */
  pip(L, t) {
    const { ctx, W, H } = this, m = V.pipSrc.get(L.src); if (!m) return; this.pips = this.pips || new Map();
    let el = m.kind === 'photo' ? m.img : this.pips.get(L.id);
    if (!el) { el = takeVideo(); el.src = m.url; this.pips.set(L.id, el); if (L.cutp) { const r = {}; (this.pipR = this.pipR || new Map()).set(L.id, r); watchPics(el, r); } }
    const lt = t - L.t0, inp = clamp(lt / 0.3, 0, 1), ez = 1 - (1 - inp) ** 3;
    if (m.kind !== 'photo') {
      const exp = clamp((L.pin || 0) + lt, 0, Math.max(0, m.dur - 0.05));
      if (this.playing) { vKeepUp(el, exp, this.pace || 1, 0.3); if (el.paused && !el.ended && el.readyState >= 2) el.play().catch(() => { }); }
      else if (Math.abs(el.currentTime - exp) > 0.05 && !el.seeking) { el.currentTime = exp; el.addEventListener('seeked', () => { if (!this.playing && this === V.poster) this.frame(V.tlT || 0, false); }, { once: true }); }
      if (el.readyState < 2) return;
    }
    const sw = srcW(el), sh = srcH(el); if (!sw) return;
    const shape = L.shape || 'round', full = shape === 'none', sq = shape === 'circle' || shape === 'heart' || shape === 'star';
    const w = (full ? W : W * 0.38 * (L.size || 1)) * (L.anim === 'pop' || L.anim === 'zoom' ? 0.6 + 0.4 * ez : 1), h = full ? H * w / W : sq ? w : w * (L.cut || L.cutp ? sh / sw : Math.min(1.78, sh / sw)), cx = full ? W / 2 + (L.x - 0.5) * W : L.x * W, cy = full ? H / 2 + (L.y - 0.5) * H : L.y * H;
    const op = clamp(L.op ?? 1, 0, 1), blend = L.blend && L.blend !== 'normal' ? L.blend : '', plain = !blend && !L.ck && !L.cut && !L.cutp && op >= 1 && !full, dy = L.anim === 'slide' ? (1 - ez) * H * 0.1 : 0;
    const q = cropRect(sw, sh, w / h, {}), cutp = L.cutp && m.psn && !L.ck ? this.pipCut(el, q, w, h, m, L) : null, img = cutp || (L.ck ? vChroma(el, q, w, h, L.ck, L.cks ?? 0.5) : el);
    ctx.save(); ctx.globalAlpha = (L.anim === 'fade' || L.anim === 'slide' ? inp : Math.min(1, inp * 2)) * op; ctx.translate(cx, cy + dy); ctx.rotate((L.rot || 0) * Math.PI / 180);
    vShapePath(ctx, shape, w, h);
    if (plain) { ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = w * 0.08; ctx.fillStyle = '#000'; ctx.fill(); ctx.shadowBlur = 0; }
    ctx.clip(); if (blend) ctx.globalCompositeOperation = blend;
    if (L.ck || cutp) ctx.drawImage(img, -w / 2, -h / 2, w, h); else ctx.drawImage(el, q.x, q.y, q.w, q.h, -w / 2, -h / 2, w, h); ctx.restore();
    if (L.border !== false && !L.ck && !full) { ctx.save(); ctx.translate(cx, cy + dy); ctx.rotate((L.rot || 0) * Math.PI / 180); ctx.globalAlpha = inp * op; ctx.lineWidth = Math.max(2, w * 0.02); ctx.strokeStyle = '#fff'; vShapePath(ctx, shape, w, h); ctx.stroke(); ctx.restore(); }
    this.lboxes.push({ id: L.id, x: (cx - w / 2) / W, y: (cy - h / 2) / H, w: w / W, h: h / H });
    if (!this.playing && V.lsel === L.id) { ctx.save(); ctx.setLineDash([8, 6]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeRect(cx - w / 2 - 6, cy - h / 2 - 6, w + 12, h + 12); ctx.restore(); }
  }
  effect(fx, t, lt, seg) {
    const { ctx, W, H } = this;
    if (fx === 'bw') { ctx.save(); ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = `rgba(0,0,0,${clamp(1 - lt / 0.6, 0, 1).toFixed(3)})`; ctx.fillRect(0, 0, W, H); ctx.restore(); return; }
    if (fx === 'strobe') { const b = this.plan.beat || 0.5, ph = ((t - (this.plan.off || 0)) % b + b) % b / b; ctx.save(); ctx.globalAlpha = 0.55 * vFxAmt(seg) * Math.max(0, 1 - ph * 6); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); return; }
    drawFx(ctx, W, H, fx, { t, lt, amt: vFxAmt(seg), date: seg && vWallMs(vClip(seg.clip)?.time) });
  }
  overlays(t) {
    const { ctx, W, H } = this, vert = H > W, u = Math.min(W, H);
    // hook: the first 2.4 seconds decide whether people keep watching
    const hook = (this.hookText ?? V.opt.hook ?? '').trim();
    const hd = this.hookText != null ? 2.6 : +V.opt.hookDur || 2.6, hEnd = hd >= 999 ? this.plan.total + 1 : hd;
    if (hook && t < hEnd) {
      const a = clamp(Math.min(t / 0.15, (hEnd - t) / 0.25), 0, 1), sc = 0.85 + 0.15 * clamp(t / 0.18, 0, 1);
      ctx.save(); ctx.globalAlpha = a; const fs = u * (vert ? 0.082 : 0.07); ctx.font = `900 ${fs}px ${VFONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lines = wrapText(ctx, hook, W * (vert ? 0.78 : 0.6)).slice(0, 3), bw = Math.max(...lines.map(l => ctx.measureText(l).width)) + fs * 0.7, bh = lines.length * fs * 1.28;
      const cx = clamp((V.opt.hookX ?? 0.5) * W, bw / 2, W - bw / 2), cy = clamp((V.opt.hookY ?? 0.22) * H, bh / 2, H - bh / 2);
      this.hookBox = { x: (cx - bw / 2) / W, y: (cy - bh / 2) / H, w: bw / W, h: bh / H };
      ctx.translate(cx, cy); ctx.scale(sc, sc);
      lines.forEach((l, k) => { const y = (k - (lines.length - 1) / 2) * fs * 1.28, w = ctx.measureText(l).width + fs * 0.7; ctx.fillStyle = '#ff6a4d'; rrect(ctx, -w / 2, y - fs * 0.66, w, fs * 1.28, fs * 0.25); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(l, 0, y + fs * 0.04); });
      ctx.restore();
    }
    this.lboxes = []; const on = (this.layers || V.layers).filter(L => t >= L.t0 && t < L.t1), beh = on.filter(L => L.beh);
    if (beh.length) { const f = this.front(this.shots[this.i], t); for (const L of beh) this.layer(L, t); if (f) ctx.drawImage(f, 0, 0); } // behind the people (vperson.js)
    for (const L of on) if (!L.beh) this.layer(L, t);
    const cap = this.cap; if (!cap || V.opt.cap === 'off') return this.guides();
    const line = cap.lines.find(l => t >= l.t0 && t < l.t1);
    const sub = V.opt.subsEn ? cap.subs.find(s => t >= s.t0 && t < s.t1) : null;
    const by = H * (vert ? 0.69 : 0.83), cx = vert ? W * 0.47 : W / 2, maxW = W * (vert ? 0.8 : 0.7);
    let bottom = by;
    if (line && line.words.length) bottom = this.caption(line, t, cx, by, maxW, u, vert);
    if (sub) { ctx.save(); const fs = u * (vert ? 0.04 : 0.032); ctx.font = `600 ${fs}px ${VFONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; const ls = wrapText(ctx, sub.text, maxW).slice(0, 2); let y = bottom + fs * 0.5; for (const l of ls) { const w = ctx.measureText(l).width + fs * 0.8; ctx.fillStyle = 'rgba(0,0,0,.55)'; rrect(ctx, cx - w / 2, y - fs * 0.15, w, fs * 1.3, fs * 0.3); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(l, cx, y); y += fs * 1.4; } ctx.restore(); }
    this.guides();
  }
  caption(line, t, cx, by, maxW, u, vert) {
    const { ctx } = this, st = V.opt.cap; ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (st === 'bold') {
      const w = line.words.find(x => t >= x.t0 && t < x.t1) || line.words[0], fs = u * (vert ? 0.13 : 0.09), p = clamp((t - w.t0) / 0.1, 0, 1), sc = 0.7 + 0.3 * (1 - (1 - p) ** 3);
      const txt = /[a-z]/i.test(w.text) ? w.text.toUpperCase() : w.text; ctx.font = `900 ${fs}px ${VFONT}`; ctx.textAlign = 'center';
      ctx.translate(cx, by); ctx.scale(sc, sc); ctx.lineWidth = fs * 0.16; ctx.strokeStyle = '#000'; ctx.strokeText(txt, 0, 0);
      ctx.fillStyle = cap_i(line, w) % 2 ? '#ffe14d' : '#fff'; ctx.fillText(txt, 0, 0); ctx.restore(); return by + fs * 0.6;
    }
    const pop = st === 'pop', fs = u * (pop ? (vert ? 0.078 : 0.055) : (vert ? 0.054 : 0.042)); ctx.font = `${pop ? 900 : 700} ${fs}px ${VFONT}`;
    const sp = ctx.measureText(' ').width, rows = [[]]; let rw = 0;
    for (const w of line.words) { const ww = ctx.measureText(w.text).width; if (rw && rw + sp + ww > maxW) { rows.push([]); rw = 0; } rows[rows.length - 1].push({ w, ww }); rw += (rw ? sp : 0) + ww; }
    const lh = fs * 1.22, top = by - (rows.length - 1) * lh / 2;
    if (!pop) { const bw = Math.min(maxW, Math.max(...rows.map(r => r.reduce((a, x) => a + x.ww, 0) + sp * (r.length - 1)))) + fs * 0.9; ctx.fillStyle = 'rgba(0,0,0,.6)'; rrect(ctx, cx - bw / 2, top - lh / 2 - fs * 0.15, bw, rows.length * lh + fs * 0.3, fs * 0.3); ctx.fill(); }
    rows.forEach((r, k) => {
      const tw = r.reduce((a, x) => a + x.ww, 0) + sp * (r.length - 1); let x = cx - tw / 2; const y = top + k * lh;
      for (const { w, ww } of r) {
        const on = t >= w.t0 && t < w.t1 + 0.05, said = t >= w.t0;
        if (pop) { ctx.save(); const s = on ? 1 + 0.08 * clamp(1 - (t - w.t0) / 0.15, 0, 1) : 1; ctx.translate(x + ww / 2, y); ctx.scale(s, s); ctx.lineWidth = fs * 0.2; ctx.strokeStyle = '#000'; ctx.strokeText(w.text, -ww / 2, 0); ctx.fillStyle = on ? '#ffe14d' : said ? '#fff' : 'rgba(255,255,255,.92)'; ctx.fillText(w.text, -ww / 2, 0); ctx.restore(); }
        else { ctx.fillStyle = '#fff'; ctx.fillText(w.text, x, y); }
        x += ww + sp;
      }
    });
    ctx.restore(); return top + rows.length * lh - lh / 2;
  }
  guides() {
    if (!this.opt.guides || this.H < this.W) return; const { ctx, W, H } = this;
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.fillRect(0, H * 0.8, W, H * 0.2); ctx.fillRect(W * 0.86, H * 0.45, W * 0.14, H * 0.35); ctx.fillRect(0, 0, W, H * 0.07);
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `600 ${W * 0.03}px ${VFONT}`; ctx.fillText('App buttons cover this area', W * 0.04, H * 0.83); ctx.restore();
  }
  textAll() { return [V.opt.hook || '', ...(this.cap?.lines || []).map(l => l.text), ...(this.cap?.subs || []).map(l => l.text), ...V.layers.map(L => L.text || '')].join(' '); }
  async poster() { await Promise.all([fontsFor(this.textAll()), ttlFonts(V.layers)]); if (!this.shots.length) return this.frame(0); const t = Math.min(0.7, this.shots[0].dur * 0.5), r = await this.load(0); if (r?.v) { r.v.currentTime = this.shots[0].in + t; await once(r.v, 'seeked', 5000).catch(() => { }); } this.frame(t, false); }
  async play({ record = false, onTick, mirror, from = 0, mute = false } = {}) {
    await Promise.all([fontsFor(this.textAll()), ttlFonts(V.layers)]);
    // the audio context comes from the tap on Play/Export (iPhones only allow sound that starts from a tap)
    const ac = this.ac = takeAC({ sampleRate: this.mix.sampleRate }); ac.resume().catch(() => { });
    let out = null, dest = null;
    if (record) { dest = out = ac.createGain(); } else if (!mute) out = ac.destination; else { out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination); }
    // on iPhones the recorder takes each picture with its own time in the reel, so the export isn't tied to the clock on the wall:
    // it waits for every clip to be moving before it goes on. Recorded in real time, a 1 s shot was often over before its
    // video had started (Jan 2027: 70% of the pictures in a 30 s reel of 4 videos were repeats, so it looked like a slideshow).
    let rec = null; const startRecNow = async timedOnly => { if (!this.c.isConnected) { this.c.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none;z-index:-1'; document.body.appendChild(this.c); this.attached = true; } // Safari only records canvases that are on the page
      rec = await startRec(this.c, ac, dest, { vbr: timedOnly ? fitRate(vidRate(this.W, this.H, this.opt.fps), this.plan.total) : vidRate(this.W, this.H), fps: timedOnly ? this.opt.fps : 30, abr: 192e3, buf: this.mix, timedOnly }); this.vtrack = rec?.vtrack; };
    if (record && !this.opt.live && useWC(true)) { await startRecNow(true); this.timed = !!rec; }
    this.t = from; this.i = this.shotAt(from); await Promise.all([0, 1, 2].map(k => this.load(this.i + k)));
    { const sh = this.shots[this.i], v = this.ready.get(this.i)?.v, at = v && vSrcAt(sh, from - sh.start); if (v && Math.abs(v.currentTime - at) > 0.05) { v.currentTime = at; await once(v, 'seeked', 5000).catch(() => { }); } } // from the middle of a clip: be there before the sound starts
    if (this.dead) { rec?.stop().catch(() => { }); return null; } // stopped while it was getting ready
    if (record && !rec) await startRecNow();
    const total = this.plan.total, mx = mirror?.getContext('2d');
    // The soundtrack is the clock. To wait for a slow clip we stop the sound and start it again from the same spot,
    // rather than suspending the audio context: Safari may refuse to resume a suspended context without a new tap.
    let t0 = 0, held = 0;
    const startAt = at => { const src = this.src = ac.createBufferSource(); src.buffer = this.mix; src.connect(out); const when = ac.currentTime + 0.05; src.start(when, at); t0 = when - at; };
    const hold = () => { if (this.hold) return; this.hold = true; held = clamp(ac.currentTime - t0, 0, total); try { this.src.stop(); } catch (e) { } for (const k of [this.i, this.i + 1, this.i + 2]) this.ready.get(k)?.v?.pause(); };
    const go = () => { if (!this.hold) return; this.hold = false; startAt(held); };
    const vis = () => { if (!document.hidden) return; if (this.timed) this.ready.forEach(r => r.v?.pause()); /* the export stands still and goes on when you come back */ else hold(); };
    document.addEventListener('visibilitychange', vis);
    this.frame(from, false); if (!this.timed) startAt(from); this.playing = true; this.hold = false; this.onStart?.();
    if (this.timed) await this.runTimed(rec, { from, total, onTick, mx, mirror });
    else await new Promise(resolve => {
      const step = () => {
        if (!this.playing) return resolve();
        const now = performance.now();
        if (ac.state !== 'running' && now - (this.kick || 0) > 400) { this.kick = now; ac.resume().catch(() => { }); } // a call, Siri or another app took the sound away
        const t = this.hold ? held : clamp(ac.currentTime - t0, 0, total); this.t = t;
        const ok = this.frame(Math.min(t, total - 0.001), !this.hold); if (this.opt.mark) drawMark(this.ctx, this.W, this.H, 'tl');
        // iPhones can drop a big canvas's memory mid-export: drawing then silently does nothing and the video freezes while the sound runs on
        if (ok) this.drew = true;
        if (record && this.drew && now - (this.lossAt || 0) > 500) { this.lossAt = now; if (canvasLost(this.ctx, IOS) || this.vtrack?.readyState === 'ended') { this.lost = true; this.playing = false; return resolve(); } }
        // a clip that isn't ready yet: keep the sound going and hold the last picture; stop the sound only for a real stall
        // (or one that had to jump: the sound waits for it, for 4 s at most, so the two start again together)
        const wait = this.wait && now > (this.noWait || 0);
        if (!ok || wait) { this.miss = this.miss || now; if (now - this.miss > (ok ? 120 : 450)) hold(); if (ok && now - this.miss > 4000) this.noWait = now + 3000; }
        else { this.miss = 0; if (this.hold && !document.hidden) go(); }
        rec?.frame(); if (mx) mx.drawImage(this.c, 0, 0, mirror.width, mirror.height);
        onTick && onTick(t / total);
        if (t >= total - 0.001) { this.playing = false; return resolve(); }
        this.raf = requestAnimationFrame(step);
      };
      this.raf = requestAnimationFrame(step);
    });
    document.removeEventListener('visibilitychange', vis);
    let blob = null;
    if (rec) { try { blob = await rec.stop(); } catch (e) { this.cleanup(); throw e; } }
    this.cleanup(); if (this.lost) { const e = new Error('canvas lost'); e.lost = true; throw e; } return blob;
  }
  /* the timed export: the reel's own clock, which stands still while a clip gets going or the encoder catches up, and runs
     slower (clips too) on a phone that can't draw 30 pictures a second. None of that shows in the finished video */
  runTimed(rec, { from, total, onTick, mx, mirror }) {
    const F = rec.fps || 30, one = 1 / F, ms = 1000 / F;
    let t = from, last = performance.now(), paced = last, cost = ms, sent = -1, shot = -1, mt = -1, mid = false, drawn = 0, slow = 1, slowAt = last; this.pace = 1;
    return new Promise((resolve, reject) => {
      const step = () => {
        if (!this.playing) return resolve();
        if (rec.failed) { this.playing = false; return resolve(); } // stop() reports what went wrong
        const now = performance.now(), dt = now - last; last = now;
        try {
          const at = Math.min(t, total - 0.001), ok = this.frame(at, true); this.t = t;
          if (this.i !== shot) { shot = this.i; mt = -1; paced = Math.min(paced, now - 750); } // a new clip: see soon how fast this phone draws it, starting from the last clip's speed
          // a clip filmed at 60 plays at half speed for a 60 a second export: a 60 Hz screen then shows each of its pictures twice, and none is missed
          if (slow < 1 && now - slowAt > 3000) { slow = Math.min(1, slow * 1.15); slowAt = now; }
          const g = this.ready.get(this.i), top = Math.min(slow, F > 30 && g?.v && g.gap / (this.shots[this.i].sp || 1) < 0.022 ? 0.5 : 1); if (this.pace > top) this.pace = top;
          if (g?.v && now - paced > 1000) { paced = now; const k = cost > ms * 1.2 ? clamp(Math.round(top * ms * 0.9 / cost * 10) / 10, F > 30 ? 0.2 : 0.4, top) : top; if (Math.abs(k - this.pace) > 0.14) this.pace = k; }
          const go = ok && !rec.busy && this.arrived(at, now);
          if (go) {
            if (this.opt.mark) this.stamp(); this.drew = true;
            if (dt < 400 && g?.v) cost += (dt - cost) * 0.1;
            if (now - (this.lossAt || 0) > 500) { this.lossAt = now; if (canvasLost(this.split?.octx || this.ctx, IOS)) { this.lost = true; this.playing = false; return resolve(); } }
            // a playing clip is recorded picture by picture, each at the clip's own time, so its motion stays as even as it was filmed
            const sh = this.shots[this.i], r = this.ready.get(this.i), own = r?.v && r.cn && !r.noPlay && !r.give && !sh.cv && !r.v.ended && r.v.currentTime - r.mt < 0.5;
            if (own && mt >= 0 && r.mt - mt > 1.6 * Math.max(one * (sh.sp || 1), r.gap || 0) && now - slowAt > 200) { slow = Math.max(F > 30 ? 0.2 : 0.35, Math.min(slow, this.pace) * 0.75); slowAt = now; } // a picture was missed: the clip plays too fast for this phone to draw them all
            if (own) { const ts = clamp(sh.start + (r.mt - sh.in) / (sh.sp || 1), Math.max(0, at - 0.15), at + 0.15); if (sent < 0 || (r.mt !== mt && ts - sent >= one - (F > 30 ? 0.0035 : 0.006)) || at - sent > 0.12) { const u = sent < 0 ? 0 : Math.max(sent + 0.01, Math.min(ts, total - 0.001)); rec.frame(u); sent = u; mt = r.mt; mid = false; drawn = at; }
              // 60 a second from a clip filmed at 30: one more picture in between, so text, stickers and zooms move at 60
              else if (F > 30 && r.gap / (sh.sp || 1) > 0.022 && !mid && at - drawn >= one * 0.6 && sent + one < total) { sent += one; rec.frame(sent); mid = true; } }
            else if (sent < 0 || at - sent >= one - 0.004) { rec.frame(at); sent = at; }
            if (mx) mx.drawImage(this.c, 0, 0, mirror.width, mirror.height);
            if (t >= total - 0.001) { this.playing = false; onTick && onTick(1); return resolve(); }
            // photos, frozen and reversed shots don't play in real time: step exactly one picture at a time
            t = Math.min(total, t + (r?.v || this.pips?.size ? Math.min(dt, 50) / 1000 * this.pace : one)); onTick && onTick(t / total);
          } else { const v = this.ready.get(this.i)?.v; if (rec.busy && v && !v.paused && v.currentTime - vSrcAt(this.shots[this.i], at - this.shots[this.i].start) > 0.1) v.pause(); } // the encoder is behind: don't let the clip run on
        } catch (e) { this.playing = false; return reject(e); }
        this.raf = requestAnimationFrame(step);
      };
      this.raf = requestAnimationFrame(step);
    });
  }
  stamp() { drawMark(this.ctx, this.W, this.H, 'tl'); }
  stopPips() { this.pipR?.forEach((r, k) => { try { this.pips?.get(k)?.cancelVideoFrameCallback(r.cb); } catch (e) { } }); this.pipR = null; this.pips?.forEach(giveVideo); this.pips?.clear(); }
  stop() { this.playing = false; cancelAnimationFrame(this.raf); this.cleanup(); }
  cleanup() { this.dead = true; this.stopPips(); this.emo?.forEach(freeCanvas); this.emo = null; [this.base, this.snap, this.rotC, this.tv?.map?.fg].forEach(freeCanvas); this.freePeople(); this.tv = null; this.snap = this.rotC = null; try { this.src?.stop(); } catch (e) { } for (const k of [...this.ready.keys()]) this.drop(k); this.prep.forEach((p, k) => p.then(() => this.drop(k))); this.prep.clear(); if (this.attached) { this.c.remove(); this.attached = false; } if (this.ac && this.ac.state !== 'closed') this.ac.close().catch(() => { }); }
}
// Trip highlights (reel.js) makes its videos with the same clock
ReelPlayer.prototype.runTimed = VlogPlayer.prototype.runTimed; ReelPlayer.prototype.arrived = VlogPlayer.prototype.arrived;
const cap_i = (line, w) => line.words.indexOf(w);
/* the blurred background behind a video that doesn't fill the frame, for phones whose canvas ignores ctx.filter (iPhone
   Safari drew it sharp): shrink to a few pixels and stretch back, darkened. Two small canvases kept for every frame. */
const VSOFT = { a: null, b: null };
function vSoftBg(ctx, src, q, W, H) {
  const k = 160 / Math.max(q.w, q.h), aw = Math.max(1, Math.round(q.w * k)), ah = Math.max(1, Math.round(q.h * k)), j = 16 / Math.max(aw, ah), bw = Math.max(2, Math.round(aw * j)), bh = Math.max(2, Math.round(ah * j));
  const a = VSOFT.a = VSOFT.a && VSOFT.a.width === aw && VSOFT.a.height === ah ? VSOFT.a : canvasOf(aw, ah), b = VSOFT.b = VSOFT.b && VSOFT.b.width === bw && VSOFT.b.height === bh ? VSOFT.b : canvasOf(bw, bh);
  const ax = a.getContext('2d'), bx = b.getContext('2d'); ax.imageSmoothingQuality = bx.imageSmoothingQuality = 'high';
  ax.drawImage(src, q.x, q.y, q.w, q.h, 0, 0, aw, ah); bx.drawImage(a, 0, 0, bw, bh);
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(b, 0.5, 0.5, bw - 1, bh - 1, -W * 0.05, -H * 0.05, W * 1.1, H * 1.1);
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(0, 0, W, H); ctx.restore();
}
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }

/* ---------- Reel Studio screen ---------- */
function viewVlog() {
  main.innerHTML = `<section class="band studio"><div class="wrap">
    ${dscBar('studio')}<div class="shead"><p class="kicker" id="vkick">Reel Studio · for creators</p><h1 id="vh1">Raw clips in. Post-ready reel out.</h1>
    <p class="muted" id="vlede">Add the clips you shot. TripEdit cuts the pauses and “umm”s, punches in on jump cuts, drops B-roll over long lines, writes captions in Hindi, Hinglish and 10 more Indian languages, and puts music on the beat. You check it and post.</p></div>
    <div class="sgrid" id="vsgrid">
      <div>
        <div class="vh"><h2>1 · Your clips</h2><button class="vhx" id="vqEdit" data-act="vqOpen" data-k="clips"></button></div><div id="vclips"></div><div id="vdrafts" hidden></div>
        <div class="vh vreelonly"><h2>2 · Template or style</h2><button class="vhx" id="vqAll" data-act="vTplAll">See all</button></div><div id="vstyles" class="vstyles vreelonly"></div>
        <div class="vh vreelonly"><h2>3 · Fine-tune</h2><button class="vhx" data-act="vqOpen" data-k="all">All settings</button></div><div id="vopts" class="vreelonly"></div>
        <div class="cta"><button class="btn primary big" data-act="vMake" id="vMakeBtn">Make my reel</button><span class="muted small" id="vnote" role="status" aria-live="polite"></span></div>
        <p class="privacy">${LOCK.replace(/18/g, '20')}<span>Runs on this device. Your clips and voice are never uploaded. Captions use a speech model that is downloaded once and then works offline.</span></p>
      </div>
      <div id="vright" class="vright"></div>
    </div></div></section>
    <input type="file" id="vpick" accept="${MEDIA_ACCEPT}" multiple hidden>
`;
  $('#vpick').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; await vAddFiles(f); vPaintClips(); vNote(vIsPlain() ? 'Adding your videos… you can open the editor any time.' : 'Adding your clips… you can tap “Make my reel” any time.'); vReadAhead().then(() => { if (!V.busy) vNote(`${plural(V.clips.filter(c => c.status === 'done').length, 'clip')} ready.${vIsPlain() ? '' : ' Tap “Make my reel”.'}`); }); };
  vPaintMode(); vPaintClips(); vdPaint(); vPaintStyles(); vPaintOpts(); vPaintRight(); vLoadTrends(); vLoadTemplates().then(() => { if (V.opt.tpl && !vTpl()) V.opt.tpl = ''; vPaintStyles(); });
}
/* Reel Studio (auto-edited, short reel) or the Video editor (the whole video, edited by hand): two separate tools on one screen */
function vPaintMode() {
  const plain = vIsPlain(); $('#vsgrid')?.classList.toggle('plain', plain);
  const k = $('#vkick'), h = $('#vh1'), l = $('#vlede'); if (h) { if (!V.lede) V.lede = l.textContent; k.textContent = plain ? 'Video editor' : 'Reel Studio · for creators'; h.textContent = plain ? 'Your whole video. Edited your way.' : 'Raw clips in. Post-ready reel out.'; l.textContent = plain ? 'Nothing is cut for you. Trim the ends, split and delete parts, add text, stickers, music or a filter, then save it at full length.' : V.lede; }
  vPaintCompact();
  const b = $('#vMakeBtn'); if (b) b.textContent = plain ? 'Open in editor' : 'Make my reel';
}
/* phone layout (src/vsetup.js): with clips in, the big intro makes way for a short title */
function vPaintCompact() {
  const g = $('#vsgrid'), on = vCompact(), some = on && V.clips.length > 0; if (!g) return; const st = g.closest('.studio');
  st.classList.toggle('vcompact', on); st.classList.toggle('vhas', some); st.classList.toggle('vplan', !!V.plan); st.classList.toggle('vpl', vIsPlain()); st.classList.toggle('vplhas', vIsPlain() && V.clips.length > 0);
  const h = $('#vh1'); if (h && !vIsPlain()) h.textContent = some ? 'New reel' : 'Raw clips in. Post-ready reel out.';
  const e = $('#vqEdit'); if (e) { e.hidden = !some; e.innerHTML = `<span>${plural(V.clips.length, 'clip')}</span> · <span>Edit</span>`; }
}
const vNote = m => { const n = $('#vnote'); if (n) n.textContent = m; };
const vClipList = () => `<ul class="vclips">${V.clips.map(c => `<li class="vclip ${c.status}">
      <span class="vth">${c.thumb ? `<img src="${c.thumb}" alt="">` : `<i>${c.kind === 'photo' ? 'Photo' : 'Video'}</i>`}</span>
      <span class="vmeta"><b>${esc(c.name)}</b><span class="small muted">${c.status === 'error' ? esc(c.error) : c.status === 'done' ? (c.kind === 'photo' ? (c.shut ? (c.useShut ? 'Photo · eyes closed, used anyway' : 'Photo · eyes closed, left out of the reel') : 'Photo') : fmtDur(c.dur) + (c.speech?.talk ? ' · speech found' : c.pcm ? ' · no speech' : ' · no sound') + (c.reel ? c.useShut ? ' · a finished TripEdit reel, used anyway' : vReelOut(V.clips.filter(x => x.status === 'done')).includes(c) ? ' · a finished TripEdit reel, left out' : '' : '') + (c.note ? ' · ' + esc(c.note) : '')) : c._job ? 'Reading…' : 'Next in line…'}</span></span>
      ${c.kind === 'video' && c.status === 'done' ? `<span class="seg2" role="group" aria-label="Clip type"><button data-act="vRole" data-id="${c.id}" data-r="talk" aria-pressed="${c.role === 'talk'}">Talking</button><button data-act="vRole" data-id="${c.id}" data-r="broll" aria-pressed="${c.role === 'broll'}">B-roll</button></span>` : ''}
      ${(c.kind === 'photo' && c.shut) || (c.reel && (c.useShut || vReelOut(V.clips.filter(x => x.status === 'done')).includes(c))) ? `<button class="btn sm" data-act="vUseShut" data-id="${c.id}">${c.useShut ? 'Leave out' : 'Use it'}</button>` : ''}
      <button class="btn ghost sm" data-act="vDel" data-id="${c.id}" aria-label="Remove ${esc(c.name)}">✕</button></li>`).join('')}</ul>
    <div class="row"><button class="btn sm" data-act="vPick">Add more</button><button class="btn sm ghost" data-act="vClear">Clear all</button></div>`;
function vPaintClips() {
  const el = $('#vclips'); if (!el) return; { const dr = $('#vdrafts'); if (dr && V.clips.length) dr.hidden = true; } vPaintCompact(); vqPaint('clips');
  const nDone = V.clips.filter(c => c.status === 'done' || c.status === 'error').length, reading = V.clips.length - nDone;
  const head = V.clips.length && reading ? `<div class="vadding" role="status"><strong>Adding ${Math.min(nDone + 1, V.clips.length)} of ${V.clips.length}…</strong><span class="small muted">${vIsPlain() ? 'Pictures fill in as each one is read.' : 'Pictures fill in as each one is read. You can pick a style meanwhile.'}</span><div class="bar"><span style="width:${Math.round(nDone / V.clips.length * 100)}%"></span></div></div>` : '';
  if (V.clips.length && vCompact()) { const x = $('.vstrip', el)?.scrollLeft || 0; el.innerHTML = head + vqClips(); $('.vstrip', el).scrollLeft = x; const op = $('#vopts'); if (op) op.innerHTML = vqTiles(); return; } // tiles too: a talking clip swaps Length for Cut pace
  el.innerHTML = V.clips.length ? head + (vIsPlain() ? vPlainClips() : vClipList())
    : vIsPlain() ? `<div class="drop"><button class="btn primary big" data-act="vPick">Choose a video</button>${camBtn()}<p class="small muted">One video or a few: they are joined in the order you shot them, at full length. Nothing is cut until you cut it.</p>${pickTip()}</div>`
    : `<div class="drop"><button class="btn primary big" data-act="vPick">Choose clips</button>${camBtn()}<p class="small muted">Talking clips, B-roll and photos, straight from your camera roll. Any order: they are sorted by when you shot them.</p><button class="btn sm ghost" data-act="vSample">No clips handy? Try sample clips</button>${pickTip()}<p class="small muted" style="margin-top:12px">In a hurry? <button class="btn sm" data-act="quick">⚡ 1-tap trend reel</button></p></div>`;
}
function vPaintOpts() {
  const el = $('#vopts'); if (!el) return;
  el.innerHTML = vCompact() ? vqTiles() : vOptsForm(); vqPaint('opts'); vMountSongTrim();
}
function vOptsForm() {
  const o = V.opt;
  const sel = (k, opts, label, hint = '') => `<label><span>${label}</span><select data-chg="vOpt" data-k="${k}">${Object.entries(opts).map(([v, n]) => `<option value="${v}" ${String(o[k]) === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>${hint}</label>`;
  const chk = (k, label) => `<label class="ck"><input type="checkbox" data-chg="vOpt" data-k="${k}" ${o[k] ? 'checked' : ''}> ${label}</label>`;
  const own = V.music ? `${V.music.lib ? 'Free song' : 'My song'}: ${esc(V.music.name)}` : 'Song from my phone…';
  return `<div class="vopts">
    ${sel('lang', Object.fromEntries(Object.entries(VLANG).map(([k, v]) => [k, v[0]])), 'Spoken language')}
    ${sel('cap', VCAP, 'Captions')}
    ${sel('pace', Object.fromEntries(Object.entries(VPACE).map(([k, v]) => [k, v.name])), 'Cut pace')}
    ${sel('look', Object.fromEntries(Object.entries(VLOOK).map(([k, v]) => [k, v[0]])), 'Look')}
    <label><span>Music</span><select data-chg="vOpt" data-k="music">${trackOptions(o.music, `<optgroup label="Other"><option value="own" ${o.music === 'own' ? 'selected' : ''}>${own}</option>${V.music ? '<option value="newsong">Choose a different song…</option>' : ''}${songLibOn() ? '<option value="lib">Free song library…</option>' : ''}<option value="none" ${o.music === 'none' ? 'selected' : ''}>No music (add a trending sound in the app)</option></optgroup>`)}</select>${o.music === 'own' && V.music?.lib ? `<span class="small muted">${esc(songCredit(V.music.lib))}. Free to post anywhere; this line goes in your caption.</span>` : o.music === 'own' ? '<span class="small muted">Use only songs you own or have a licence for. Film songs can get a reel muted.</span>' : o.music === 'none' ? '<span class="small muted">Trending songs are licensed inside Instagram and YouTube. Add one there after you upload.</span>' : ''}</label>
    ${o.music !== 'none' ? `<label><span>Music volume</span><input type="range" min="0" max="1" step="0.05" value="${o.mvol}" data-chg="vOpt" data-k="mvol"></label>` : ''}
    ${o.music === 'own' && V.music && !V.ed ? `<div class="wide vsongpart"><span>Part of the song to use</span><div id="vSongTrim"></div><div class="row"><span class="small muted">Drag the yellow box along the song.</span><button class="btn sm ghost" data-act="vSongHear">▶ Hear this part</button></div></div>` : ''}
    <label class="wide"><span>Hook text (first 2 seconds)</span><input type="text" value="${esc(o.hook)}" maxlength="70" data-chg="vOpt" data-k="hook" placeholder="e.g. 3 cafés in Bandra under ₹300"><span class="small muted">Drag the hook on the preview to place it anywhere.</span></label>
    ${sel('hookDur', { 2.6: 'First 2.5 seconds', 5: 'First 5 seconds', 999: 'Whole reel' }, 'Show the hook for')}
    ${!V.clips.some(c => c.role === 'talk') ? sel('len', { 10: '10 seconds', 12: '12 seconds', 15: '15 seconds', 20: '20 seconds', 30: '30 seconds', 45: '45 seconds', 60: '60 seconds', 90: '90 seconds' }, 'Montage length') : ''}
    ${sel('preset', Object.fromEntries(Object.entries(VPRESET).map(([k, v]) => [k, v.name])), 'Post to')}
    ${sel('model', Object.fromEntries(Object.entries(VMODEL).map(([k, v]) => [k, `${v[0]} captions (${v[2]} download)`])), 'Caption engine')}
    </div><div class="row vchecks">${chk('fillers', 'Cut “umm”, “uh” and long pauses')}${chk('cut', 'B-roll cutaways over long lines')}${chk('punch', 'Punch-in zoom on jump cuts')}${chk('intro', 'Quick B-roll cold open')}${chk('subsEn', 'Add English subtitle line')}${chk('fit', 'Fit wide shots (no crop)')}</div>`;
}
// which part of your own song plays: a box the reel's length slides along the waveform
function vSongLen() { return Math.max(3, V.plan?.total || +V.opt.len || 30); }
function vMountSongTrim() {
  const host = $('#vSongTrim'); if (!host || !V.music?.buf) return; const buf = V.music.buf, len = Math.min(vSongLen(), buf.duration);
  V.songBar = trimBar(host, { total: buf.duration, a: V.opt.songAt || 0, b: (V.opt.songAt || 0) + len, min: len, max: len, fixed: true, label: 'Part of the song', draw: cv => trimWave(cv, buf),
    onChange: a => { a = +a.toFixed(2); if (Math.abs(a - (V.opt.songAt || 0)) < 0.01) return; V.opt.songAt = a; vSaveOpt(); V.mixKey = ''; vRebuild(); vAHearPart(buf, a, Math.min(4, len)); } });
}
A.vSongHear = () => { const b = V.music?.buf; if (b) vAHearPart(b, V.opt.songAt || 0, Math.min(8, vSongLen(), b.duration)); };
/* versions of this reel: tap to preview, Try another edit adds one, the selected one is exported */
function vCutsBar() {
  if (V.plan?.plain) return '';
  vCutsSync(); const cuts = V.cuts, cur = cuts[V.cutAt]; if (!cur) return '';
  const ch = cur.changes ? ` Changed from the other edit${cuts.length > 2 ? 's' : ''}: ${cur.changes.map(c => CHANGE_TEXT[c]).join(', ')}.` : '';
  return `<div class="cuts" role="tablist" aria-label="Edits of this reel">${cuts.map((c, i) => `<button role="tab" class="chip" data-act="vCutPick" data-i="${i}" aria-selected="${i === V.cutAt}">${cuts.length > 1 ? `${i + 1} · ` : ''}${esc(c.name)}</button>`).join('')}<button class="btn sm teal" data-act="vTryEdit" id="vTryEdit">↻ Try another edit</button></div>
    <p class="small muted cutsum">${esc(cur.summary)}.${ch}</p>${cuts.length > 1 ? `<p class="small cutkeep"><span class="muted">Preview each edit; the one selected is the one exported.</span> <button class="btn sm" data-act="vCutKeep">Keep only this edit</button></p>` : ''}`;
}
function vPaintRight() {
  const el = $('#vright'); if (!el) return; vPaintCompact(); const P = V.plan, pre = VPRESET[V.opt.preset], wide = pre.w > pre.h;
  const k = 640 / Math.max(pre.w, pre.h), cw = Math.round(pre.w * k), ch = Math.round(pre.h * k);
  const stats = P ? P.plain ? `<p class="small"><b>${fmtDur(P.total)}</b> video · ${plural(P.segs.length, 'part')} · full length, nothing cut</p>` : (() => { const talk = P.segs.filter(s => s.kind === 'talk').length, cuts = P.segs.reduce((a, s) => a + (s.cuts?.length || 0), 0); const raw = V.clips.filter(c => c.status === 'done' && c.kind === 'video').reduce((a, c) => a + c.dur, 0); return `<p class="small"><b>${fmtDur(P.total)}</b> reel from ${fmtDur(raw)} of footage${talk ? ` · ${plural(talk, 'jump cut')}` : ''}${cuts ? ` · ${plural(cuts, 'B-roll cutaway')}` : ''}${!talk ? ` · ${plural(P.shots.length, 'shot')} on the beat` : ''}${V.cap?.lines.length ? ` · ${plural(V.cap.lines.length, 'caption line')}` : ''}</p>${P.notes.map(n => `<p class="note warn small">${esc(n)}</p>`).join('')}`; })() : '';
  vEdBody(P && V.ed); V.stats = stats;
  if (P && V.ed) { el.innerHTML = vEdHtml(pre, cw, ch); vEdFit(); vPoster(); vPaintTL(); vMountSongTrim(); if (!V.quse) vQualCheck(); return; }
  el.innerHTML = `<div class="player ${wide ? 'wide' : ''}" style="aspect-ratio:${pre.w}/${pre.h};width:min(100%,calc(62vh * ${(pre.w / pre.h).toFixed(4)}))"><canvas id="vpv" width="${cw}" height="${ch}" aria-label="Reel preview"></canvas>${P ? `<button class="btn sm pp" data-act="vPlay" id="vPlayBtn">Play</button>` : ''}</div>
    ${P ? `<div class="row vreelact"><button class="btn sm primary" data-act="vEdOpen" id="vEdOpen">${ico('studio', 16)} Open the editor</button><button class="btn sm ghost" data-act="vDelReel" id="vDelReel">${ico('trash', 16)} Delete this reel</button><button class="btn sm ghost" data-act="vAgainNew">${ico('plus', 16)} New reel, other clips</button></div>${vCutsBar()}${stats}<div id="vtl"></div><div class="row"><button class="btn" data-act="vRemix">New B-roll picks</button><label class="ck small"><input type="checkbox" id="vGuides" ${V.guides ? 'checked' : ''} data-chg="vGuides"> Show app button areas</label></div>
    <div class="card vexp">${vExpBody(pre)}</div>${tplCarouselCard()}
    ${V.cap?.lines.length ? `<details class="vcaps"><summary>Edit captions (${V.cap.lines.length})</summary>${vCapLines()}</details>` : ''}`
    : `<div class="note small">${vIsPlain() ? 'Your video opens here, in a full-screen editor.' : 'Your reel appears here. Tip: shoot talking clips facing the camera and a few seconds of B-roll at each place. TripEdit sorts out the rest.'}</div>`}`;
  vPoster(); vPaintTL(); vMountSongTrim();
}
function vExpBody(pre) {
  setTimeout(vQualCheck, 0);
  const plain = V.plan?.plain, long = plain && pre.max && V.plan.total > pre.max;
  return `<h3>${plain ? 'Export video' : `Export for ${esc(pre.name)}`}</h3><p class="small muted"><span id="vexpSize">${vExpSize(pre, V.quse?.k || 1).join('×')}</span>${plain ? ` · full length, ${fmtDur(V.plan.total)}` : pre.max ? ` · up to ${fmtDur(pre.max)}` : ''} · ${recordsH264() ? 'MP4 (H.264)' : 'WebM: Chrome or Safari make MP4'} · takes about as long as the ${plain ? 'video' : 'reel'} plays; keep this tab open.</p>${long ? `<p class="small muted">Longer than ${fmtDur(pre.max)}, so ${esc(pre.name)} may not take it as a reel. WhatsApp, YouTube and Google Photos take any length.</p>` : ''}
      ${V.opt.music !== 'none' ? musChoice('vExpMus', V.opt.expMus || 'full', V.clips.some(c => c.role === 'talk')) : '<p class="small muted">No music is set, so you can add a trending song in Instagram.</p>'}
      ${vQualHTML()}${markToggle()}<button class="btn primary" data-act="vExport" id="vExpBtn" style="margin-top:10px">${plain ? 'Export video' : 'Export reel'}</button><div class="bar" id="vbar" hidden><span style="width:0%"></span></div><div id="vout"></div>`;
}
const vCapLines = () => `<p class="small muted">Fix any word. Leave a line empty to hide it.</p>${V.cap.lines.map(l => `<label><span class="small muted">${l.t0.toFixed(1)}s</span><input type="text" value="${esc(l.text)}" data-chg="vCapEdit" data-key="${esc(l.key)}"></label>`).join('')}`;
/* ---------- timeline: scroll to scrub, tap a clip to trim, split, change speed, reverse, copy, move or delete ---------- */
let PPS = 56; // pixels per second on the timeline; fewer for a long video (a plain edit), so a 10-minute clip isn't 30,000 px wide
function vPaintTL() {
  const el = $('#vtl'); if (!el || !V.plan) return; vDrawLeave(); const P = V.plan, sel = V.sel ?? -1, s = P.segs[sel];
  PPS = P.total > 120 ? Math.max(8, Math.round(56 * 120 / P.total)) : 56;
  const blocks = P.segs.map((g, i) => { const c = vClip(g.clip); return `<button class="tlc ${i === sel ? 'on' : ''} ${g.kind}" data-act="vSel" data-i="${i}" style="width:${Math.max(18, g.dur * PPS)}px;background-image:url('${c?.thumb || ''}')" aria-label="Clip ${i + 1}, ${g.dur.toFixed(1)} seconds">${V.ed ? vFilmTiles(g, Math.max(18, g.dur * PPS)) : ''}${vMarks(g, P.plain)}${i === sel ? `<span class="tldur" data-noi18n>${g.dur.toFixed(1)}s</span>` : ''}${i && g.tr && g.tr !== 'none' ? '<em class="trm" aria-hidden="true"></em>' : ''}${(g.cuts || []).map(c => `<i style="left:${c.at * PPS}px;width:${c.dur * PPS}px"></i>`).join('')}</button>`; }).join('');
  const sp = s ? (s.sp || 1) : 1, c = s && vClip(s.clip), isPhoto = c?.kind === 'photo';
  const tlBox = `<div class="tlbox"><div class="tl" id="tlS"><div class="tlcol" style="padding:0 50%">${V.ed ? vRuler(P) : ''}<div class="tlin">${blocks}</div>${V.layers.length ? `<div class="tll" style="width:${vXAt(P.total)}px;height:${vLanes() * 28}px">${V.layers.map(L => `<button class="tly ${L.kind} ${V.lsel === L.id ? 'on' : ''}" data-act="vLSel" data-id="${L.id}" style="top:${L._lane * 28}px;left:${vXAt(L.t0)}px;width:${Math.max(24, vXAt(Math.min(L.t1, P.total)) - vXAt(L.t0))}px">${esc(L.art ? '✦ ' + (L.text || VART[L.art]?.[0] || '') : L.kind === 'sticker' ? L.text : L.text.slice(0, 24))}${(L.kf || []).map(k => `<i class="kfd" style="left:${Math.round(vXAt(L.t0 + k.t) - vXAt(L.t0)) - 4}px" aria-hidden="true"></i>`).join('')}</button>`).join('')}</div>` : ''}${V.audio.length ? `<div class="tll" style="width:${vXAt(P.total)}px;height:${vALanes() * 28}px">${V.audio.map(a => { const d = vALen(a) || 1; return `<button class="tly aud ${a.kind} ${V.asel === a.id ? 'on' : ''}" data-act="vASel" data-id="${a.id}" style="top:${a._lane * 28}px;left:${vXAt(a.t0)}px;width:${Math.max(24, vXAt(Math.min(a.t0 + d, P.total)) - vXAt(a.t0))}px">${a.kind === 'voice' ? '🎙 ' : a.kind === 'sfx' ? '🔊 ' : '♪ '}${esc(a.name)}</button>`; }).join('')}</div>` : ''}${V.ed ? vMusLane() : ''}</div></div><div class="tlph" aria-hidden="true"></div></div>`;
  const panel = V.asel && vAud(V.asel) ? vAudPanel(vAud(V.asel))
      : V.tool === 'voice' ? `<div class="tlopt"><div class="row"><button class="btn ${V.recording ? 'danger' : 'primary'}" data-act="vRec">${V.recording ? '■ Stop recording' : '● Record from white line'}</button><button class="btn" data-act="vAudFile">Add audio file</button></div><p class="small muted">The reel plays silently while you talk. Your voice is cleaned up like the rest, and the music dips under it.</p></div>`
      : V.tool === 'sfx' ? `<div class="tlopt"><div class="chips">${Object.entries(VSFX).map(([k, l]) => `<button data-act="vAddSfx" data-v="${k}">${l}</button>`).join('')}</div><p class="small muted">Tap to add at the white line. Made on your phone, free to use anywhere.</p></div>`
      : V.lsel && vLayer(V.lsel) ? vLayerPanel(vLayer(V.lsel))
      : V.tool === 'stk' ? vStkPanel()
      : V.tool === 'draw' ? vDrawPanel()
      : V.tool === 'canvas' ? `<div class="tlopt"><span class="small muted">Shape</span><div class="chips">${Object.entries(VSHAPES).map(([k, l]) => `<button data-act="vCanvas" data-v="${k}" aria-pressed="${V.opt.preset === k || (k === 'reels' && ['shorts', 'status'].includes(V.opt.preset) && false)}">${l}</button>`).join('')}</div><span class="small muted">Background when a clip doesn't fill the shape</span><div class="chips">${Object.entries(VBG).map(([k, l]) => `<button data-act="vBg" data-v="${k}" aria-pressed="${(V.opt.bg || (V.opt.fit ? 'blur' : 'fill')) === k}">${l}</button>`).join('')}</div></div>`
      : !s ? '<p class="small muted">Scroll the timeline to scrub. Tap a clip to edit it, or add text and stickers at the white line.</p>'
      : ['tr', 'look', 'fx', 'kf'].includes(V.tool) ? (() => { const L = { tr: VTR, look: vLookList(), fx: VFX, kf: VKF }[V.tool], cur = s[V.tool] || (V.tool === 'look' ? 'auto' : 'none'); return `<div class="tlopt">${vVis(V.tool, L, cur, s)}${V.tool === 'look' ? vLookSld(s) + vLutBar(s) : V.tool === 'fx' ? vFxSld(s) : ''}${V.ed ? '' : `<div class="row"><button class="btn sm ghost" data-act="vSetAll" data-k="${V.tool}">Apply to all clips</button></div>`}${V.tool === 'tr' ? '<p class="small muted" style="margin:0">Plays as this clip starts.</p>' : ''}</div>`; })()
      : ['vol', 'anim', 'adj'].includes(V.tool) ? vClipPanel(V.tool, s, c)
      : V.tool === 'cut' ? vCutPanel(s, c) : V.tool === 'stab' ? vStabPanel(s, c) : V.tool === 'nr' ? vNrPanel(s, c)
      : V.tool === 'crop' ? (() => { const cr = s.crop || {}; return `<div class="tlopt"><p class="small muted" style="margin:0">Drag the preview to move the framing. The reel's shape (9:16, 4:5…) is under Canvas.</p>
        <label class="sld"><span>Zoom<b id="vcZ">${(cr.z || 1).toFixed(2)}×</b></span><input type="range" data-inp="vCropN" data-k="z" min="1" max="3" step="0.05" value="${cr.z || 1}"></label>
        <label class="sld"><span>Straighten<b id="vcA">${(cr.a || 0).toFixed(1)}°</b></span><input type="range" data-inp="vCropN" data-k="a" min="-15" max="15" step="0.5" value="${cr.a || 0}"></label>
        <div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn sm" data-act="vCropTurn" data-d="-90">⟲ Rotate left</button><button class="btn sm" data-act="vCropTurn" data-d="90">⟳ Rotate right</button><button class="btn sm" data-act="vCropFlip" data-k="fh">⇋ Flip</button><button class="btn sm" data-act="vCropFlip" data-k="fv">⇵ Flip vertical</button></div>
        <div class="row">${V.ed ? '' : '<button class="btn sm ghost" data-act="vSetAll" data-k="crop">Apply to all clips</button>'}${s.crop ? '<button class="btn sm ghost" data-act="vCropReset">Reset</button>' : ''}</div></div>`; })()
      : V.tool === 'speed' ? `<div class="tlopt"><div class="seg3">${[0.25, 0.5, 1, 1.5, 2, 3].map(x => `<button data-act="vSpeed" data-v="${x}" aria-pressed="${sp === x && !vCvHand(s.cv)}">${x}×</button>`).join('')}</div>${s.kind === 'talk' && sp !== 1 && !vCvHand(s.cv) ? '<p class="small muted">Voice changes pitch at this speed. Captions follow.</p>' : ''}${vSpeedExtra(s, c)}</div>`
      : V.tool === 'trim' || !V.tool ? (isPhoto ? `<div class="tlopt"><label class="sld"><span>Show for <b id="trD">${s.dur.toFixed(1)}s</b></span><input type="range" min="0.5" max="8" step="0.1" value="${s.dur}" data-chg="vTrimP"></label></div>`
        : `<div class="tlopt"><div id="vTrimBar"></div><p class="small muted" style="margin:0">Drag the yellow ends to trim, or drag the middle to use another part. Clip is ${c.dur.toFixed(1)}s long; ${s.dur.toFixed(1)}s of it plays in the ${P.plain ? 'video' : 'reel'}.</p></div>`)
      : `<p class="small muted">Clip ${sel + 1} of ${P.segs.length} · ${s.kind === 'talk' ? 'talking' : isPhoto ? 'photo' : 'B-roll'} · ${s.dur.toFixed(1)}s. Split cuts at the white line.</p>`;
  vSkinKeep();
  if (V.ed) el.innerHTML = vEdTL(tlBox, panel, s, c, sel, P, isPhoto);
  else el.innerHTML = `<div class="tlwrap"><div class="tlhead"><span id="tlT">0:00.0</span><span class="muted">${fmtDur(P.total)}</span>${V.manual ? `<button class="btn sm ghost" data-act="vAuto">Auto-edit again</button>` : ''}<button class="btn sm ghost" data-act="vSnap" title="Save the frame at the white line as a photo">📷 Save frame</button><button class="btn sm ghost" data-act="vUndo" ${V.hist?.length ? '' : 'disabled'} aria-label="Undo">↶ Undo</button></div>
    ${tlBox}</div>
    <div class="tlbar" role="toolbar" aria-label="Clip tools">
      <button data-act="vAddText">${TLI.text}Text</button>
      <button data-act="vTool" data-t="stk" aria-pressed="${V.tool === 'stk'}">${TLI.stk}Sticker</button>
      <button data-act="vTool" data-t="draw" aria-pressed="${V.tool === 'draw'}">${TLI.draw}Draw</button>
      <button data-act="vTool" data-t="canvas" aria-pressed="${V.tool === 'canvas'}">${TLI.canvas}Canvas</button>
      <button data-act="vTool" data-t="voice" aria-pressed="${V.tool === 'voice'}">${TLI.mic}Voiceover</button>
      <button data-act="vTool" data-t="sfx" aria-pressed="${V.tool === 'sfx'}">${TLI.sfx}Sound FX</button>
      <button data-act="vAddPip">${TLI.pip}PiP</button>
      <button data-act="vSplit" ${s ? '' : 'disabled'}>${ico('cut')}Split</button>
      <button data-act="vTool" data-t="trim" ${s ? '' : 'disabled'} aria-pressed="${V.tool === 'trim' || !V.tool && !!s}">${TLI.trim}Trim</button>
      <button data-act="vTool" data-t="speed" ${s && !isPhoto ? '' : 'disabled'} aria-pressed="${V.tool === 'speed'}">${TLI.speed}Speed</button>
      <button data-act="vTool" data-t="vol" ${s ? '' : 'disabled'} aria-pressed="${V.tool === 'vol'}">${TLI.vol}Volume</button>
      <button data-act="vTool" data-t="nr" ${s && !isPhoto ? '' : 'disabled'} aria-pressed="${V.tool === 'nr'}">${TLI.nr}Noise</button>
      <button data-act="vTool" data-t="stab" ${s && !isPhoto ? '' : 'disabled'} aria-pressed="${V.tool === 'stab'}">${TLI.stab}Steady</button>
      <button data-act="vRev" ${s && !isPhoto ? '' : 'disabled'} aria-pressed="${!!s?.rev}">${TLI.rev}Reverse</button>
      <button data-act="vFreeze" ${s && !isPhoto ? '' : 'disabled'}>${TLI.frz}Freeze</button>
      <button data-act="vTool" data-t="anim" ${s ? '' : 'disabled'} aria-pressed="${V.tool === 'anim'}">${TLI.anim}Animation</button>
      <button data-act="vTool" data-t="tr" ${s && sel > 0 ? '' : 'disabled'} aria-pressed="${V.tool === 'tr'}">${TLI.tr}Transition</button>
      <button data-act="vTool" data-t="look" ${s ? '' : 'disabled'} aria-pressed="${V.tool === 'look'}">${TLI.look}Filter</button>
      <button data-act="vTool" data-t="adj" ${s ? '' : 'disabled'} aria-pressed="${V.tool === 'adj'}">${TLI.adj}Adjust</button>
      <button data-act="vTool" data-t="fx" ${s ? '' : 'disabled'} aria-pressed="${V.tool === 'fx'}">${TLI.fx}Effects</button>
      <button data-act="vTool" data-t="crop" ${s ? '' : 'disabled'} aria-pressed="${V.tool === 'crop'}">${TLI.crop}Crop</button>
      <button data-act="vTool" data-t="cut" ${s ? '' : 'disabled'} aria-pressed="${V.tool === 'cut'}">${TLI.cutp}Cutout</button>
      <button data-act="vTool" data-t="kf" ${s ? '' : 'disabled'} aria-pressed="${V.tool === 'kf'}">${TLI.kf}Zoom</button>
      <button data-act="vDup" ${s ? '' : 'disabled'}>${TLI.dup}Copy</button>
      <button data-act="vMove" data-d="-1" ${s && sel > 0 ? '' : 'disabled'}>${TLI.left}Left</button>
      <button data-act="vMove" data-d="1" ${s && sel < P.segs.length - 1 ? '' : 'disabled'}>${TLI.right}Right</button>
      <button data-act="vDelSeg" ${s && P.segs.length > 1 ? '' : 'disabled'}>${TLI.del}Delete</button>
    </div>
    ${panel}`;
  vStabRun(); vPsnRun(); vMountTrim(s, c); if (V.asel) vMountATrim(vAud(V.asel)); if (V.ed) vEdMounted(); vSkinPaint(); vDrawMount(); vCvMount(s, c);
  const sc = $('#tlS'); sc.scrollLeft = vXAt(V.tlT || 0); vEdCtl();
  let raf = 0; sc.onscroll = () => { if (V.player) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!V.plan) return; V.tlT = clamp(vTAt(sc.scrollLeft), 0, P.total - 0.01); const l = $('#tlT'); if (l) l.textContent = fmtT(V.tlT); V.poster?.frame(V.tlT, false); clearTimeout(vSeekT); vSeekT = setTimeout(() => vSeekPv(V.tlT), 160); }); };
}
/* the reel's music on the editor's timeline: without it an added song looked like it hadn't been added. Tap it for the Music panel */
const vMusOn = () => V.opt.music === 'own' ? !!V.music : !!STYLES[V.opt.music];
function vMusLane() {
  if (!vMusOn()) return ''; const T = V.plan.total, own = V.opt.music === 'own';
  const d = own ? Math.min(T, Math.max(1, V.music.buf.duration - (V.opt.songAt || 0))) : T, name = own ? V.music.name : STYLES[V.opt.music].name;
  return `<div class="tll" style="width:${vXAt(T)}px;height:28px"><button class="tly aud mus ${V.tool === 'music' ? 'on' : ''}" data-act="vMusSel" aria-label="Music: ${esc(name)}" style="left:0;width:${Math.max(24, vXAt(d))}px">♪ ${esc(name)}</button></div>`;
}
A.vMusSel = () => { V.sel = -1; V.lsel = null; V.asel = null; V.tool = 'music'; vPaintTL(); };
A.vMusOff = () => { V.opt.music = 'none'; vSaveOpt(); vPaintOpts(); vRebuild(); };
function vLanes() { const ends = []; for (const L of [...V.layers].sort((a, b) => a.t0 - b.t0)) { let k = ends.findIndex(e => e <= L.t0 + 0.01); if (k < 0) { k = ends.length; ends.push(0); } ends[k] = L.t1; L._lane = k; } return Math.max(1, ends.length); }
function vALanes() { const ends = []; for (const a of [...V.audio].sort((x, y) => x.t0 - y.t0)) { const e = a.t0 + (vALen(a) || 1); let k = ends.findIndex(x => x <= a.t0 + 0.01); if (k < 0) { k = ends.length; ends.push(0); } ends[k] = e; a._lane = k; } return Math.max(1, ends.length); }
// the time under the white line when the timeline is scrolled x pixels (the inverse of vXAt)
function vTAt(x) { let at = 0; for (const g of V.plan.segs) { const w = Math.max(18, g.dur * PPS); if (x < at + w + 2) return g.start + clamp((x - at) / w, 0, 1) * g.dur; at += w + 2; } return V.plan.total; }
function vXAt(t) { let x = 0; for (const g of V.plan.segs) { const w = Math.max(18, g.dur * PPS); if (t < g.start + g.dur) return x + (t - g.start) / g.dur * w; x += w + 2; } return x; }
const fmtT = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const TLI = Object.fromEntries(Object.entries({
  trim: '<path d="M7 4v16M17 4v16M7 8h10M7 16h10"/>', speed: '<path d="M4 15a8 8 0 1 1 16 0"/><path d="M12 15l4-5"/>', rev: '<path d="M9 7H4V2"/><path d="M4.5 7A8 8 0 1 1 4 13"/>',
  tr: '<path d="M4 5h7v14H4zM13 5h7v14h-7z"/><path d="M9 12h6"/>', look: '<circle cx="9" cy="10" r="5"/><circle cx="15" cy="10" r="5"/><circle cx="12" cy="15" r="5"/>', fx: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>', kf: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5M11 8v6M8 11h6"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', stk: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>', draw: '<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M14.5 6l3 3"/><path d="M13 20h7"/>', canvas: '<rect x="3" y="3" width="18" height="18" rx="3"/><rect x="7" y="6" width="10" height="12" rx="1.5"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', sfx: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>', pip: '<rect x="3" y="4" width="18" height="16" rx="3"/><rect x="12" y="11" width="7" height="7" rx="1.5"/>',
  cutp: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5.5 20c.6-4 3-6 6.5-6s5.9 2 6.5 6"/><path d="M3 7V3h4M17 3h4v4" stroke-dasharray="2.5 2"/>',
  nr: '<path d="M3 12h2M7 9v6M11 5v14M15 8v8"/><path d="M18 15l4 4M22 15l-4 4"/>', stab: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M3 8v8M21 8v8M8 3h8M8 21h8"/>',
  vol: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9.5a3.5 3.5 0 0 1 0 5"/>', frz: '<path d="M12 2v20M4.9 7l14.2 10M4.9 17L19.1 7"/><path d="M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  anim: '<rect x="3" y="7" width="10" height="10" rx="2"/><path d="M16 9h2M16 15h2M20 11v2"/>', adj: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>', dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>', left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>', del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
}).map(([k, d]) => [k, `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`]));
/* stops the preview where it is, with the white line there: before any change, so it lands at the moment on screen */
function vPause() { const p = V.player; if (!p || V.recording || V.busy) return; const t = p.t || 0; p.stop(); V.player = null; vPlayIcon(false); if (V.ed) vPlayAt(t); }
function vPushHist() { vPause(); V.fut = []; (V.hist = V.hist || []).push(JSON.stringify({ segs: V.plan.segs, layers: V.layers, audio: V.audio })); if (V.hist.length > 40) V.hist.shift(); }
function vEdit(fn) {
  const P = V.plan; vPushHist();
  fn(P); V.manual = true; vFlatten(P); V.cap = vCaptionTrack(P); V.out = null; V.mix = null; V.mixKey = '';
  if (V.poster) { V.poster.cleanup(); V.poster = null; }
  if (V.ed && $('#vpv')) { vPaintTL(); vPoster(); } else vPaintRight(); // the editor keeps its preview (no flash) and only redraws the timeline
}
const vSegAt = t => { const P = V.plan; let i = P.segs.findIndex(s => t >= s.start && t < s.start + s.dur); return i < 0 ? P.segs.length - 1 : i; };
A.vSel = d => { vPause(); V.lsel = null; V.asel = null; V.bar = null; if (VED_GLOBAL.includes(V.tool)) V.tool = null; const i = +d.i; V.sel = V.sel === i ? -1 : i; if (V.sel >= 0) { const s = V.plan.segs[i]; if (V.tlT < s.start || V.tlT >= s.start + s.dur) V.tlT = s.start + Math.min(0.3, s.dur / 2); } else V.tool = null; vPaintTL(); vSeekPv(V.tlT || 0); };
A.vTool = d => { V.lsel = null; V.asel = null; V.tool = V.tool === d.t ? null : d.t; vPaintTL(); };
A.vSplit = () => {
  const t = V.tlT || 0, i = vSegAt(t), s = V.plan.segs[i], lt = t - s.start; if (lt < 0.15 || s.dur - lt < 0.15) return toast('Move the white line inside a clip, away from its edges');
  vEdit(P => {
    const sp = s.sp || 1, a = { ...s, dur: lt, cuts: (s.cuts || []).filter(c => c.at < lt - 0.2).map(c => ({ ...c, dur: Math.min(c.dur, lt - c.at) })) };
    const b = { ...s, dur: s.dur - lt, cuts: (s.cuts || []).filter(c => c.at >= lt).map(c => ({ ...c, at: c.at - lt })) };
    if (s.frz) b.in = s.in; else if (s.rev) { a.in = s.in + (s.dur - lt) * sp; b.in = s.in; } else b.in = vCv(s) ? s.in + vCurvePos(s.cv, lt / s.dur) * s.dur * sp : s.in + lt * sp;
    delete a.cv; delete b.cv; a.aout = 'none'; b.ain = 'none'; a.fo = 0; b.fi = 0; // a ready-made speed curve, animation or fade belongs to the whole clip
    if (vCvHand(vCv(s))) vCvSplit(s, a, b, lt); // a curve shaped by hand carries on across the cut
    P.segs.splice(i, 1, a, b); V.sel = i + 1;
  });
  toast('Split');
};
A.vSpeed = d => { const v = +d.v; vEdit(P => { const s = P.segs[V.sel]; if (vCvHand(s.cv)) { vCvOff(s); delete s.cv; } const old = s.sp || 1; s.dur = s.dur * old / v; s.sp = v; for (const c of s.cuts || []) c.at = c.at * old / v; }); };
const vLayer = id => V.layers.find(L => L.id === id);
function vLayerPanel(L) {
  const P = V.plan, C = vKfAt(L, V.tlT || 0), len = L.t1 - L.t0, full = L.kind === 'scene' && L.scn !== 'stamp', chips = (k, list, cur) => `<div class="chips">${Object.entries(list).map(([v, l]) => `<button data-act="vLSet" data-k="${k}" data-v="${v}" aria-pressed="${cur === v}">${Array.isArray(l) ? l[0] : l}</button>`).join('')}</div>`;
  return `<div class="tlopt lpanel">${L.kind === 'text' || L.art || L.kind === 'scene' && L.scn !== 'bars' && L.scn !== 'cam' ? `<input type="text" value="${esc(L.text)}" data-chg="vLText" maxlength="160" aria-label="Text">${L.sub ? `<input type="text" value="${esc(L.sub)}" data-chg="vLSub" data-k="sub" maxlength="120" aria-label="Second line">` : ''}` : ''}
    ${L.kind === 'pip' && !L.cut ? `<span class="small muted">Shape</span>${chips('shape', VSHAPE, L.shape || 'round')}<label class="ck"><input type="checkbox" data-chg="vLBorder" ${L.border !== false ? 'checked' : ''}> White border</label>` : ''}
    ${L.kind === 'draw' ? vDrawLayerExtra(L) : ''}
    ${L.kind === 'scene' ? '' : `<span class="small muted">Animation</span>${L.kind === 'text' ? vTxtTiles(L) : chips('anim', L.kind === 'pip' ? { pop: 'Pop', fade: 'Fade', slide: 'Slide up', none: 'Still' } : L.kind === 'draw' ? VDRAW_ANIM : L.art ? { pop: 'Pop', fade: 'Fade', slide: 'Slide up', bounce: 'Bounce', zoom: 'Zoom', none: 'Still' } : { pop: 'Pop', fade: 'Fade', slide: 'Slide up', bounce: 'Bounce', zoom: 'Zoom', neon: 'Flicker', none: 'Still' }, L.anim)}<span class="small muted">Keeps moving</span>${chips('loop', VLOOP, L.loop || 'none')}`}
    ${L.art && VART_TINT.includes(L.art) ? `<div class="row swr">${VTC.map(c => `<button class="sw8" data-act="vLSet" data-k="color" data-v="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${L.color === c}"></button>`).join('')}</div>` : ''}
    ${L.kind === 'text' ? `<span class="small muted">Style</span>${chips('style', VTS, L.style)}<span class="small muted">Font</span>${vFontRow(L)}<div class="row swr">${VTC.map(c => `<button class="sw8" data-act="vLSet" data-k="color" data-v="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${L.color === c}"></button>`).join('')}</div>` : ''}
    ${full ? '' : `<label class="sld"><span>Size <b>${Math.round((C.size || 1) * 100)}%</b></span><input type="range" min="0.4" max="2.5" step="0.05" value="${C.size || 1}" data-chg="vLNum" data-k="size"></label>
    <label class="sld"><span>Tilt <b>${Math.round(C.rot || 0)}°</b></span><input type="range" min="-180" max="180" step="1" value="${Math.round(C.rot || 0)}" data-chg="vLNum" data-k="rot"></label>
    ${vPsnLayer(L)}${vLayerExtra(L)}`}
    <label class="sld"><span>Shows for <b>${len.toFixed(1)}s</b> from ${fmtT(L.t0)}</span><input type="range" min="0.5" max="${Math.max(1, P.total - L.t0).toFixed(1)}" step="0.1" value="${Math.min(len, P.total - L.t0).toFixed(1)}" data-chg="vLNum" data-k="len"></label>
    <div class="row"><button class="btn sm" data-act="vLStart">Start at white line</button><button class="btn sm" data-act="vLEnd">Until the end</button><button class="btn sm" data-act="vLDup">Copy</button><button class="btn sm danger" data-act="vLDel">Delete</button><button class="btn sm ghost" data-act="vLSel" data-id="">Done</button></div>
    ${full ? '' : '<p class="small muted">Drag it on the picture to move it. Drag its bar on the timeline to change when it shows.</p>'}</div>`;
}
function lEdit(fn) { vPushHist(); fn(vLayer(V.lsel)); V.out = null; vPaintTL(); V.poster?.frame(V.tlT || 0, false); }
function vNewLayer(L) {
  vPushHist(); const t0 = Math.min(V.tlT || 0, Math.max(0, V.plan.total - 0.6)); L = { id: 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t0, t1: Math.min(V.plan.total, t0 + 3), x: 0.5, y: 0.4, size: 1, rot: 0, anim: 'pop', ...L };
  V.layers.push(L); V.lsel = L.id; V.asel = null; V.sel = -1; V.tool = null; V.out = null; if (V.tlT < t0 + 0.1) V.tlT = t0 + 0.4; vPaintTL(); V.poster?.frame(V.tlT, false);
}
A.vAddText = async () => { vPause(); const t = await askText('Add text', ''); if (!t) return; vNewLayer({ kind: 'text', text: t, style: 'box', font: 'sans', color: '#ffffff' }); };
A.vAddStk = d => vNewLayer({ kind: 'sticker', text: d.v, anim: 'bounce', x: 0.7, y: 0.3 });
A.vAddBadge = d => vNewLayer({ kind: 'text', text: d.v, style: 'tag', font: 'sans', color: '#ff4f7b', anim: 'pop', y: 0.62, size: 0.8 });
A.vLSel = d => { vPause(); V.asel = null; V.lsel = d.id || null; if (V.lsel) { V.sel = -1; V.tool = null; const L = vLayer(V.lsel); if (L && (V.tlT < L.t0 || V.tlT >= L.t1)) V.tlT = Math.min(L.t1 - 0.05, L.t0 + 0.5); } vPaintTL(); V.poster?.frame(V.tlT || 0, false); };
A.vLBorder = (d, el) => lEdit(L => { L.border = el.checked; });
const vAud = id => V.audio.find(a => a.id === id);
function vAudPanel(a) {
  const full = V.abuf.get(a.id)?.duration || 0, d = vALen(a);
  return `<div class="tlopt"><p class="small"><b>${esc(a.name)}</b> · ${d.toFixed(1)}s${d < full - 0.05 ? ` of ${full.toFixed(1)}s` : ''} at ${fmtT(a.t0)}</p>${full >= 0.6 ? '<div id="vATrim"></div><p class="small muted" style="margin:0">Drag the yellow ends to cut the start or end of this sound, or drag the middle to use another part. It still starts at the same place in the reel.</p>' : ''}<label class="sld"><span>Volume <b>${Math.round((a.vol ?? 1) * 100)}%</b></span><input type="range" min="0" max="2" step="0.05" value="${a.vol ?? 1}" data-chg="vAVol"></label>
    <label class="sld"><span>Fade in <b id="vaFi">${(a.fi || 0).toFixed(1)}s</b></span><input type="range" min="0" max="4" step="0.1" value="${a.fi || 0}" data-inp="vAFade" data-k="fi"></label><label class="sld"><span>Fade out <b id="vaFo">${(a.fo || 0).toFixed(1)}s</b></span><input type="range" min="0" max="4" step="0.1" value="${a.fo || 0}" data-inp="vAFade" data-k="fo"></label>
    <span class="small muted">Voice effect</span><div class="chips">${Object.entries(VVFX).map(([k, l]) => `<button data-act="vAFx" data-v="${k}" aria-pressed="${(a.fx || 'none') === k}">${l}</button>`).join('')}</div>
    <div class="row"><button class="btn sm" data-act="vAHear">▶ Hear it</button><button class="btn sm" data-act="vAStart">Start at white line</button><button class="btn sm danger" data-act="vADel">Delete</button><button class="btn sm ghost" data-act="vASel" data-id="">Done</button></div></div>`;
}
// how long an added sound plays: its trimmed part (a.ss = start inside the sound, a.len = length), or all of it
function vALen(a) { const full = V.abuf.get(a.id)?.duration || 0, ss = clamp(a.ss || 0, 0, full); return Math.max(0, a.len ? Math.min(a.len, full - ss) : full - ss); }
let vAHearSrc = null;
function vAHearPart(buf, ss, len, vol = 1) { try { vAHearSrc?.stop(); } catch (e) { } const ac = new AudioContext(), s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = vol; s.buffer = buf; s.connect(g); g.connect(ac.destination); s.start(0, ss, len); s.onended = () => { ac.close(); if (vAHearSrc === s) vAHearSrc = null; }; vAHearSrc = s; }
function vMountATrim(a) {
  const host = $('#vATrim'), buf = a && V.abuf.get(a.id); if (!host || !buf) return;
  trimBar(host, {
    total: buf.duration, a: a.ss || 0, b: (a.ss || 0) + vALen(a), min: 0.2, label: 'Trim sound', draw: cv => trimWave(cv, buf),
    onChange: (s0, s1, edge) => {
      if (Math.abs(s0 - (a.ss || 0)) < 0.01 && Math.abs(s1 - s0 - vALen(a)) < 0.01) return;
      aEdit(x => { x.ss = s0 > 0.01 ? +s0.toFixed(3) : 0; x.len = s1 < buf.duration - 0.01 ? +(s1 - s0).toFixed(3) : 0; if (!x.ss) delete x.ss; if (!x.len) delete x.len; });
      vAHearPart(buf, edge === 'b' ? Math.max(s0, s1 - 1.5) : s0, edge === 'b' ? Math.min(1.5, s1 - s0) : Math.min(1.5, s1 - s0), a.vol ?? 1); // a quick listen at the end that moved
    },
  });
}
function aEdit(fn) { vPushHist(); fn(vAud(V.asel)); V.out = null; V.mix = null; V.mixKey = ''; vPaintTL(); }
function vNewAudio(kind, name, buf, t0 = V.tlT || 0) {
  vPushHist(); const id = 'A' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); V.abuf.set(id, buf);
  V.audio.push({ id, kind, name, t0: Math.min(t0, Math.max(0, V.plan.total - 0.2)), vol: kind === 'sfx' ? 0.8 : 1 }); V.asel = id; V.lsel = null; V.sel = -1; V.out = null; V.mix = null; V.mixKey = ''; vPaintTL();
}
A.vASel = d => { V.asel = d.id || null; if (V.asel) { V.lsel = null; V.sel = -1; } vPaintTL(); };
A.vAVol = (d, el) => aEdit(a => { a.vol = +el.value; });
A.vAStart = () => aEdit(a => { a.t0 = Math.min(V.tlT || 0, V.plan.total - 0.2); });
A.vADel = () => { vPushHist(); V.audio = V.audio.filter(a => a.id !== V.asel); V.asel = null; V.out = null; V.mix = null; V.mixKey = ''; vPaintTL(); };
A.vAFx = d => aEdit(a => { if (d.v === 'none') delete a.fx; else a.fx = d.v; });
A.vAFade = (d, el) => { const a = vAud(V.asel); if (!a) return; vLive(el, () => { V.mix = null; V.mixKey = ''; }); a[d.k] = +el.value; const l = $(d.k === 'fi' ? '#vaFi' : '#vaFo'); if (l) l.textContent = (+el.value).toFixed(1) + 's'; };
A.vAHear = async () => { const a = vAud(V.asel); let b = a && V.abuf.get(a.id); if (!b) return; const len = vALen(a), tail = a.fx && !a.len ? VVFX_TAIL[a.fx] || 0 : 0; if (a.fx) b = await vVoiceFx(b, a.fx, VVFX_TAIL[a.fx] || 0); vAHearPart(b, a.ss || 0, len + tail, a.vol ?? 1); };
A.vAddSfx = async d => { const b = await vSfx(d.v); vNewAudio('sfx', VSFX[d.v], b); const ac = new AudioContext(), s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); s.start(); s.onended = () => ac.close(); };
function vFilePick(accept) { return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.hidden = true;
  // on the page while the picker is open: Safari can drop a loose input, and then the picked file never arrives
  const end = f => { i.remove(); res(f); }; i.onchange = () => end(i.files[0] || null); i.addEventListener('cancel', () => end(null)); document.body.append(i); i.click();
}); }
/* a sound file at the white line, picked in the My songs sheet (src/mysongs.js): it knows the iPhone's picker limits and says what went wrong */
A.vAudFile = async () => {
  const r = await mySongsOpen({ sound: true }); if (!r || !V.plan) return;
  try { const b = r.buf || await mySongDecode(r.file, 48000); vNewAudio('file', r.file.name.replace(/\.[^.]+$/, '').slice(0, 30), b); } catch (e) { toast('Couldn’t read that audio file'); }
};
A.vRec = async () => {
  if (V.recording) { V.recording.stop(); return; }
  if (!navigator.mediaDevices?.getUserMedia) return toast('This browser can’t record audio');
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) { return toast('Microphone permission is needed for voiceover'); }
  const from = Math.min(V.tlT || 0, V.plan.total - 0.5), mix = await vMixAudio(V.plan), chunks = [], mr = keepRec(new MediaRecorder(stream), stream); let started = 0;
  mr.ondataavailable = e => e.data.size && chunks.push(e.data);
  const p = new VlogPlayer($('#vpv'), V.plan, V.cap, mix, { guides: V.guides }); V.player = p;
  V.recording = { stop: () => { p.playing = false; } }; vPaintTL();
  p.onStart = () => { mr.start(); started = p.ac.currentTime; };
  await p.play({ from, mute: true }).catch(e => toast('Recording failed: ' + e.message));
  if (mr.state !== 'inactive') { const done = new Promise(r => mr.onstop = r); mr.stop(); await done; }
  stream.getTracks().forEach(t => t.stop()); V.player = null; V.recording = null;
  if (!chunks.length) return vPaintTL();
  try { const b = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await new Blob(chunks, { type: mr.mimeType }).arrayBuffer()); vNewAudio('voice', 'Voiceover', b, from); toast('Voiceover added'); } catch (e) { toast('Couldn’t read the recording'); vPaintTL(); }
  if (V.poster) { V.poster.cleanup(); V.poster = null; } vPoster();
};
A.vAddPip = async () => {
  vPause();
  const f = await vFilePick(MEDIA_ACCEPT); if (!f) return; const id = 'P' + Date.now().toString(36), url = URL.createObjectURL(f), m = { file: f, url, kind: f.type.startsWith('image') ? 'photo' : 'video', dur: 4 };
  try {
    if (m.kind === 'photo') { m.img = new Image(); m.img.src = url; await m.img.decode(); }
    else { const v = document.createElement('video'); v.preload = 'metadata'; v.src = url; await once(v, 'loadedmetadata', 10000); m.dur = v.duration || 4; }
  } catch (e) { return toast('Couldn’t open that file'); }
  V.pipSrc.set(id, m); vNewLayer({ kind: 'pip', src: id, text: '▣ ' + f.name.slice(0, 18), x: 0.72, y: 0.3, size: 1, shape: 'round', anim: 'pop', t1: Math.min(V.plan.total, (V.tlT || 0) + Math.min(m.dur, 8)) });
};
A.vLSet = d => lEdit(L => { L[d.k] = d.v; if (d.k === 'shape' && d.v === 'none') { L.x = 0.5; L.y = 0.5; delete L.kf; } if (d.k === 'ck' && d.v) L.border = false; if (L.kind === 'text') vFontReady(L); });
A.vLText = (d, el) => lEdit(L => { L.text = el.value.trim() || (L.art && !['charge', 'process', 'crew', 'tune'].includes(L.art) ? '' : L.text); vFontReady(L); });
A.vLNum = (d, el) => lEdit(L => { const v = +el.value; if (d.k === 'len') L.t1 = Math.min(V.plan.total, L.t0 + v); else vLayVal(L, d.k, v); });
A.vLStart = () => lEdit(L => { const len = L.t1 - L.t0; L.t0 = Math.min(V.tlT || 0, V.plan.total - 0.5); L.t1 = Math.min(V.plan.total, L.t0 + len); });
A.vLEnd = () => lEdit(L => { L.t1 = V.plan.total + 0.01; });
A.vLDup = () => { const L = vLayer(V.lsel); if (L) vNewLayer({ ...L, kf: L.kf ? L.kf.map(k => ({ ...k })) : undefined, id: 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), x: Math.min(0.9, L.x + 0.05), y: Math.min(0.9, L.y + 0.05), t0: L.t0, t1: L.t1 }); };
A.vLDel = () => { vPushHist(); V.layers = V.layers.filter(L => L.id !== V.lsel); V.lsel = null; V.out = null; vPaintTL(); V.poster?.frame(V.tlT || 0, false); };
A.vCanvas = d => { vPause(); V.opt.preset = d.v; vSaveOpt(); V.out = null; vPaintOpts(); if (V.poster) { V.poster.cleanup(); V.poster = null; } vPaintRight(); };
A.vBg = d => { vPause(); V.opt.bg = d.v; vSaveOpt(); V.out = null; vPaintTL(); if (V.poster) { V.poster.cleanup(); V.poster = null; } vPoster(); };
A.vSet = d => vEdit(P => { P.segs[V.sel][d.k] = d.v; });
/* clip crop: zoom, framing, turn, flip, straighten */
A.vCropTurn = d => vEdit(P => { const s = P.segs[V.sel], c = s.crop = { ...(s.crop || {}) }; c.r = ((c.r || 0) + +d.d + 360) % 360; });
A.vCropFlip = d => vEdit(P => { const s = P.segs[V.sel], c = s.crop = { ...(s.crop || {}) }; c[d.k] = !c[d.k]; });
A.vCropReset = () => vEdit(P => { delete P.segs[V.sel].crop; });
A.vCropN = (d, el) => {
  const s = V.plan.segs[V.sel]; if (!s) return; if (!V.cropSlide) { vPushHist(); V.cropSlide = 1; el.addEventListener('change', () => { V.cropSlide = 0; V.out = null; V.manual = true; }, { once: true }); }
  s.crop = { ...(s.crop || {}), [d.k]: +el.value }; const lab = $(d.k === 'z' ? '#vcZ' : '#vcA'); if (lab) lab.textContent = d.k === 'z' ? (+el.value).toFixed(2) + '×' : (+el.value).toFixed(1) + '°';
  V.poster?.frame(V.tlT || 0, false);
};
A.vSetAll = d => { const v = V.plan.segs[V.sel]?.[d.k], la = V.plan.segs[V.sel]?.lookAmt, fa = V.plan.segs[V.sel]?.fxAmt; vEdit(P => P.segs.forEach((g, i) => { if (d.k === 'look') g.lookAmt = la; if (d.k === 'fx') g.fxAmt = fa; if (d.k === 'cbg') g.cbp = V.plan.segs[V.sel].cbp; if (d.k !== 'tr' || i > 0) g[d.k] = v && typeof v === 'object' ? { ...v } : v; })); toast('Applied to all clips'); };
A.vRev = () => vEdit(P => { const s = P.segs[V.sel]; vCvOff(s); s.rev = !s.rev; s.cuts = []; delete s.cv; });
A.vDup = () => vEdit(P => { const s = P.segs[V.sel]; P.segs.splice(V.sel + 1, 0, JSON.parse(JSON.stringify(s))); V.sel++; });
A.vMove = d => vEdit(P => { const i = V.sel, j = i + +d.d; [P.segs[i], P.segs[j]] = [P.segs[j], P.segs[i]]; V.sel = j; });
A.vDelSeg = () => vEdit(P => { P.segs.splice(V.sel, 1); V.sel = -1; V.tool = null; });
A.vUndo = () => { const h = V.hist?.pop(); if (!h) return; (V.fut = V.fut || []).push(vEdState()); vApplyState(h); };
function vApplyState(h) { vPause(); const o = JSON.parse(h); V.plan.segs = o.segs; V.layers = o.layers; V.audio = o.audio || []; V.mix = null; V.mixKey = ''; if (!vAud(V.asel)) V.asel = null; if (!vLayer(V.lsel)) V.lsel = null; V.sel = -1; V.tool = null; vFlatten(V.plan); V.cap = vCaptionTrack(V.plan); V.out = null; if (V.poster) { V.poster.cleanup(); V.poster = null; } vPaintRight(); }
A.vAuto = () => { V.manual = false; V.hist = []; V.sel = -1; V.tool = null; A.vMake({ quiet: 1 }); };
let vTrimT = 0;
// the clip's trim bar: a filmstrip of the whole clip with two handles; the preview shows the frame under the handle while dragging
let vPeek = null;
function vMountTrim(s, c) {
  vPeek?.stop(); vPeek = null;
  const host = $('#vTrimBar'); if (!host || !s || !c || c.kind === 'photo') return;
  const sp = s.sp || 1, pv = $('#vpv'); vPeek = trimPeeker(c.url, pv);
  trimBar(host, {
    total: c.dur, a: s.in, b: Math.min(c.dur, s.in + s.dur * sp), min: 0.3 * sp, label: 'Trim clip',
    draw: cv => trimFilm(cv, 'v:' + c.id, c.url, c.dur, c.thumb),
    onInput: (a, b, edge) => vPeek?.show(edge === 'b' ? b - 0.04 : a),
    onChange: (a, b, edge) => {
      if (Math.abs(a - s.in) < 0.01 && Math.abs((b - a) / sp - s.dur) < 0.01) return;
      if (vCvHand(vCv(s))) return vCvTrim(s, a, b, edge);
      vEdit(() => { s.in = a; s.dur = (b - a) / sp; s.cuts = (s.cuts || []).filter(x => x.at < s.dur - 0.5); V.tlT = edge === 'b' ? s.start + s.dur - 0.05 : s.start; });
    },
  });
}
A.vTrimP = (d, el) => { const v = +el.value; $('#trD').textContent = v.toFixed(1) + 's'; clearTimeout(vTrimT); vTrimT = setTimeout(() => vEdit(P => { P.segs[V.sel].dur = v; }), 300); };
// show the exact frame at time t on the preview (loads that clip and waits for it to seek); scrubbing alone shows the nearest ready frame
let vSeekT = 0;
async function vSeekPv(t) {
  const p = V.poster; if (!p || V.player) return; p.frame(t, false);
  try { const i = p.shotAt(t); await p.load(i); const r = p.ready.get(i); if (r?.v) { r.v.currentTime = vSrcAt(p.shots[i], t - p.shots[i].start); await once(r.v, 'seeked', 3000).catch(() => { }); } if (V.poster === p && !V.player && Math.abs((V.tlT || 0) - t) < 0.01) p.frame(t, false); } catch (e) { }
}
async function vPoster() {
  const c = $('#vpv'); if (!c) return; const x = c.getContext('2d');
  if (!V.plan) { x.fillStyle = '#141722'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#9db7bd'; x.font = `600 ${c.width * 0.05}px ${VFONT}`; x.textAlign = 'center'; x.fillText('Your reel appears here', c.width / 2, c.height / 2); return; }
  if (V.poster) V.poster.cleanup();
  const p = V.poster = new VlogPlayer(c, V.plan, V.cap, null, { guides: V.guides }); vBindHookDrag(c); try { await p.poster(); if (V.tlT > 0.05) { const i = p.shotAt(V.tlT); await p.load(i); const r = p.ready.get(i); if (r?.v) { r.v.currentTime = vSrcAt(p.shots[i], V.tlT - p.shots[i].start); await once(r.v, 'seeked', 3000).catch(() => { }); } p.frame(V.tlT, false); } } catch (e) { }
}
/* drag text, stickers and overlays (or the hook, or a clip's framing in Crop) on the preview.
   On a phone with a panel open the preview is small and a line of text on it is thinner than a fingertip, so a near miss still
   takes the nearest one, and the selected one can be dragged from anywhere on the picture. Nothing on the page is redrawn until the
   finger lifts: opening the panel shrinks the preview, which used to fling the text away mid-drag. */
function vHitLayer(boxes, p, r) {
  const list = [...(boxes || [])].reverse(), inside = (b, px, py) => p.x >= b.x - px && p.x <= b.x + b.w + px && p.y >= b.y - py && p.y <= b.y + b.h + py, far = b => Math.hypot((b.x + b.w / 2 - p.x) * r.width, (b.y + b.h / 2 - p.y) * r.height);
  const sel = list.find(b => b.id === V.lsel), FINGER = 48; if (sel && inside(sel, 0.02, 0.02)) return sel;
  return list.find(b => inside(b, 0.02, 0.02)) || list.filter(b => inside(b, Math.max(0.02, (FINGER / r.width - b.w) / 2), Math.max(0.02, (FINGER / r.height - b.h) / 2))).sort((a, b) => far(a) - far(b))[0] || sel;
}
function vBindHookDrag(c) {
  if (c._drag) return; c._drag = 1; c.style.touchAction = 'none'; c.title = 'Drag text or stickers to move them';
  c.closest('.vedpv')?.addEventListener('click', () => { if (V.player && VED_PH.matches && !V.recording && !V.busy) vPause(); }); // phones: the tools fade while it plays, a tap on the picture brings them back
  let drag = null;
  const pos = e => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  c.addEventListener('pointerdown', e => {
    if (drag || !V.poster || V.recording || V.busy) return; const p = pos(e), id = e.pointerId, hold = () => { try { c.setPointerCapture(id); } catch (err) { } };
    const L = vLayer(vHitLayer((V.player || V.poster).lboxes, p, c.getBoundingClientRect())?.id);
    if (V.player) { if (!L) return; vPause(); } // touching a text while it plays stops there, ready to drag
    if (V.tool === 'crop' && V.sel >= 0 && V.plan.segs[V.sel]) { const s = V.plan.segs[V.sel]; vPushHist(); s.crop = { ...(s.crop || {}) }; drag = { id, crop: s, p, fx: s.crop.fx ?? 0.5, fy: s.crop.fy ?? 0.5 }; hold(); return; }
    if (L) { const C = vKfAt(L, V.tlT || 0); drag = { id, L, was: V.lsel, cx: e.clientX, cy: e.clientY, dx: C.x - p.x, dy: C.y - p.y }; V.lsel = L.id; V.poster.frame(V.tlT || 0, false); hold(); return; }
    if (!(V.opt.hook || '').trim() || (V.tlT || 0) > (+V.opt.hookDur || 2.6) && +V.opt.hookDur < 999) return; const b = V.poster.hookBox || { x: 0, y: 0, w: 1, h: 1 };
    const hit = p.x >= b.x - 0.04 && p.x <= b.x + b.w + 0.04 && p.y >= b.y - 0.04 && p.y <= b.y + b.h + 0.04;
    drag = { id, dx: (V.opt.hookX ?? 0.5) - p.x, dy: (V.opt.hookY ?? 0.22) - p.y, jump: !hit }; if (drag.jump) { drag.dx = 0; drag.dy = 0; }
    hold(); move(e);
  });
  const move = e => {
    if (!drag || e.pointerId !== drag.id) return; const p = pos(e);
    if (drag.crop) { const z = drag.crop.crop.z || 1; drag.crop.crop.fx = clamp(drag.fx - (p.x - drag.p.x) / z, 0, 1); drag.crop.crop.fy = clamp(drag.fy - (p.y - drag.p.y) / z, 0, 1); V.poster.frame(V.tlT || 0, false); return; }
    if (drag.L) {
      if (!drag.moved) { if (Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) < 4) return; drag.moved = 1; vPushHist(); }
      const L = drag.L, x = clamp(p.x + drag.dx, 0, 1), y = clamp(p.y + drag.dy, 0, 1); if (L.kf?.length) vKfSet(L, V.tlT || 0, { x, y }); else { L.x = x; L.y = y; }
      V.out = null; V.poster?.frame(V.tlT || 0, false); return;
    }
    V.opt.hookX = clamp(p.x + drag.dx, 0, 1); V.opt.hookY = clamp(p.y + drag.dy, 0, 1); const t = Math.min(0.7, V.plan.shots[0]?.dur * 0.5 || 0.7); V.poster.frame(t, false);
  };
  c.addEventListener('pointermove', move);
  const up = e => {
    if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null;
    if (d.crop) { V.out = null; V.manual = true; return; }
    if (!d.L) { vSaveOpt(); return; }
    // a tap opens its panel; moving one with no panel open leaves the preview big
    if (d.moved && !d.was && V.ed) V.lsel = null; else if (d.was !== d.L.id) { V.sel = -1; V.asel = null; V.tool = null; }
    vPaintTL(); V.poster?.frame(V.tlT || 0, false);
  };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  // no click after a touch: a tap shrinks the preview, and the click then landed on the Play button that had moved under the finger
  c.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
}
/* drag a text, sticker or overlay along the timeline to change when it shows. By touch only the selected one moves (the others
   still scroll the timeline); with a mouse any of them does. Pushed past the end of the video, it gets shorter. */
let vBarDrag = null;
document.addEventListener('pointerdown', e => {
  const el = e.target.closest?.('.tly[data-act=vLSel]'), L = el && vLayer(el.dataset.id); if (!L || vBarDrag || e.button > 0 || V.recording || V.busy || e.pointerType !== 'mouse' && V.lsel !== L.id) return;
  vBarDrag = { id: e.pointerId, el, L, x: e.clientX, x0: vXAt(L.t0), t0: L.t0, len: L.t1 - L.t0 };
});
document.addEventListener('pointermove', e => {
  const d = vBarDrag; if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x;
  if (!d.moved) { if (Math.abs(dx) < 5) return; vPushHist(); d.moved = 1; d.el.classList.add('drag'); try { d.el.setPointerCapture(d.id); } catch (err) { } }
  const T = V.plan.total, L = d.L; L.t0 = clamp(vTAt(Math.max(0, d.x0 + dx)), 0, Math.max(0, T - 0.5)); L.t1 = Math.min(T + 0.01, L.t0 + d.len); V.out = null;
  d.el.style.left = vXAt(L.t0) + 'px'; d.el.style.width = Math.max(24, vXAt(Math.min(L.t1, T)) - vXAt(L.t0)) + 'px'; V.poster?.frame(V.tlT || 0, false);
});
const vBarUp = e => {
  const d = vBarDrag; if (!d || e.pointerId !== d.id) return; vBarDrag = null; if (!d.moved) return; const L = d.L;
  if ((V.tlT || 0) < L.t0 || (V.tlT || 0) >= L.t1) V.tlT = Math.min(L.t1 - 0.05, L.t0 + 0.5); // the white line follows, so it stays on the picture
  vPaintTL(); vSeekPv(V.tlT || 0);
};
document.addEventListener('pointerup', vBarUp); document.addEventListener('pointercancel', vBarUp);
A.studio = () => { closeSheet(); S.project = null; vSwitch(false); go('vlog'); };
/* Home's "Edit a video": the separate Video editor (plain edit), straight to picking the video */
A.vPlainOpen = () => { closeSheet(); S.project = null; vSwitch(true); go('vlog'); if (!V.clips.length) A.vPick(); };
// moving between Reel Studio and the Video editor keeps the clips; a reel or edit made in the other tool starts over
function vSwitch(plain) { if (!vModeSet(plain, true)) return; if (V.plan) { vdSave(); vdLeave(); vDropReel(); } V.manual = false; V.sel = -1; }
// switch mode before the Studio opens; a Studio that already has clips keeps what it was doing
function vModeSet(plain, force) {
  if ((V.clips.length && !force) || plain === vIsPlain()) return false;
  if (plain) { V.opt.reelStyle = V.opt.style; V.opt.reelPreset = V.opt.preset; Object.assign(V.opt, { style: 'plain', tpl: '' }, pickStyle('plain'), { fit: true }); }
  else { const st = VSTYLE[V.opt.reelStyle] && !VSTYLE[V.opt.reelStyle].plain ? V.opt.reelStyle : 'vlog'; Object.assign(V.opt, { style: st }, pickStyle(st), { preset: VPRESET[V.opt.reelPreset] ? V.opt.reelPreset : 'reels', fit: false }); }
  V.layers = V.layers.filter(L => !L.tpl); vSaveOpt(); return true;
}
A.vPick = () => $('#vpick').click();
A.vClear = d => { V.drw = null; if (d) vdForget(); else vdLeave(); vDropReel(); V.clips.forEach(c => URL.revokeObjectURL(c.url)); V.clips = []; V.tripPlace = ''; V.words.clear(); V.subs.clear(); vPaintClips(); vPaintOpts(); vPaintRight(); };
A.vDel = d => { V.manual = false; V.sel = -1; const c = vClip(d.id); if (!c) return; URL.revokeObjectURL(c.url); V.clips = V.clips.filter(x => x !== c); vPaintClips(); vRebuild(); };
A.vRole = d => { V.manual = false; V.sel = -1; const c = vClip(d.id); if (!c) return; c.role = d.r; vPaintClips(); vPaintOpts(); vRebuild(); };
A.vStyle = d => { V.opt.style = d.s; V.opt.tpl = ''; V.layers = V.layers.filter(L => !L.tpl); Object.assign(V.opt, pickStyle(d.s)); vSaveOpt(); vPaintStyles(); vPaintOpts(); vRebuild(); vqPicked(); };
/* a free song from the library (src/songs.js), used like the creator's own song */
A.vSongLib = async () => {
  const r = await songLibOpen(); if (!r) return; vNote('Reading the song…');
  try { await vLoadSong(r.file); V.music.lib = r.lib; V.music.name = r.lib.t; V.opt.music = 'own'; vNote(`Song ready · about ${Math.round(V.music.bpm)} BPM.${vIsPlain() ? '' : ' Cuts will land on its beat.'}`); if (V.ed) toast('Song added'); }
  catch (x) { toast('That song couldn’t be read here.'); }
  vPaintOpts(); vRebuild();
};
/* a song already on the phone (src/mysongs.js) */
A.vMySongs = async () => {
  const r = await mySongsOpen(); if (!r) return; vNote('Reading your song…');
  try { await vLoadSong(r.file, r.buf); V.music.name = r.file.name.replace(/\.[^.]+$/, ''); V.opt.music = 'own'; vNote(`Song ready · about ${Math.round(V.music.bpm)} BPM.${vIsPlain() ? '' : ' Cuts will land on its beat.'}`); if (V.ed) toast('Song added'); }
  catch (x) { toast('That song couldn’t be read here.'); }
  vPaintOpts(); vRebuild();
};
A.vOpt = (d, el) => {
  const k = d.k; let v = el.type === 'checkbox' ? el.checked : el.value;
  if (['mvol', 'len', 'songAt', 'hookDur'].includes(k)) v = Math.max(0, parseFloat(v) || 0);
  if (k === 'music' && (v === 'newsong' || (v === 'own' && !V.music))) { el.value = V.opt.music; return A.vMySongs(); }
  if (k === 'music' && v === 'lib') { el.value = V.opt.music; return A.vSongLib(); }
  V.opt[k] = v; vSaveOpt(); if (vCompact() && $('#vopts')) $('#vopts').innerHTML = vqTiles();
  if (['music', 'cap'].includes(k)) vPaintOpts();
  if (k === 'hook' || k === 'look' || k === 'fit' || k === 'hookDur') { if (V.plan) vPoster(); return; }
  vRebuild();
};
A.vGuides = (d, el) => { V.guides = el.checked; vPoster(); };
A.vCapEdit = (d, el) => { V.edits[d.key] = el.value.trim(); V.cap = vCaptionTrack(V.plan); vPoster(); };
function vShowCut(i) {
  const c = V.cuts[i]; if (!c) return; if (V.player) { V.player.stop(); V.player = null; }
  Object.assign(V.opt, c.opt); V.cutAt = i; V.manual = false; V.sel = -1; V.tool = null;
  // a version made before clips were removed is planned again with its own choices
  V.plan = c.plan.shots.every(sh => vClip(sh.clip)) ? c.plan : (c.plan = vPlan()); c.plan = V.plan;
  vTplLayers(V.plan); vStoryLayers(V.plan); V.cap = vCaptionTrack(V.plan); V.out = null; vPaintStyles(); vPaintOpts(); vPaintRight();
}
A.vTryEdit = () => {
  if (!V.plan || V.busy) return; if (V.player) { V.player.stop(); V.player = null; }
  const r = vNextCut(); if (!r) return toast('These clips have no more clearly different edits. Add more clips or change the length.');
  if (V.cuts.length >= 5) { const drop = V.cuts.findIndex((c, i) => i !== V.cutAt); V.cuts.splice(drop, 1); if (drop < V.cutAt) V.cutAt--; toast('Kept your 5 latest edits'); }
  Object.assign(V.opt, r.over); const cut = vCutOf(r.plan); cut.changes = r.changes; V.cuts.push(cut);
  vShowCut(V.cuts.length - 1); toast(`New edit: ${cut.name} · new ${r.changes.map(c => CHANGE_TEXT[c]).join(', ')}`);
};
A.vCutPick = d => { const i = +d.i; if (i !== V.cutAt) vShowCut(i); };
A.vCutKeep = () => { V.cuts = [V.cuts[V.cutAt]]; V.cutAt = 0; vPaintRight(); toast('Kept this edit'); };
A.vRemix = () => { V.manual = false; V.sel = -1; V.opt.seed++; vRebuild(); };
let vRebuildT = 0;
function vRebuild() { if (!V.plan) return; clearTimeout(vRebuildT); vRebuildT = setTimeout(() => A.vMake({ quiet: 1 }), 250); }
async function vModelConsent() {
  try { if (localStorage.getItem('tripedit:asrok') === V.opt.model) return true; } catch (e) { }
  const m = VMODEL[V.opt.model];
  return new Promise(res => {
    const d = dialog(`<h3>Turn on captions?</h3><p>Captions are written on this device by a speech model (Whisper). The first time, TripEdit downloads it from Hugging Face (${m[2]}). After that it works offline. Your clips and voice are never uploaded.</p><div class="row"><button class="btn teal" id="dlgOk">Download and continue</button><button class="btn" id="dlgNo">No captions</button></div>`);
    const end = v => { d.hidden = true; if (v) { try { localStorage.setItem('tripedit:asrok', V.opt.model); } catch (e) { } } res(v); };
    $('#dlgOk').onclick = () => end(true); $('#dlgNo').onclick = () => end(false);
  });
}
A.vMake = async (d = {}) => {
  if (V.busy) { V.again = true; return; }
  if (!V.clips.length) return A.vPick();
  if (V.player) { V.player.stop(); V.player = null; }
  V.busy = true; const btn = $('#vMakeBtn'); if (btn) btn.disabled = true;
  try {
    if (VD.pcm) { vNote('Reading the sound of your clips…'); await VD.pcm; }
    V.clips.forEach(c => { if (c.status === 'error' && c.retry) { c.status = 'new'; c.retry = false; } }); // videos that were too slow to read get another go
    const todo = V.clips.filter(c => c.status === 'new' || c._job); let k = 0;
    if (todo.length) { vNote(`Watching ${plural(todo.length, 'clip')}: finding speech, pauses and the best moments…`); await vAnalyzeMany(todo, () => { k++; vNote(`Watched ${k} of ${todo.length}: finding speech, pauses and the best moments…`); vPaintClips(); }); }
    vPaintOpts();
    const talk = V.clips.filter(c => c.status === 'done' && c.role === 'talk' && c.pcm);
    if (V.opt.cap !== 'off' && talk.length) {
      if (!V.asr && !(await vModelConsent())) { V.opt.cap = 'off'; vPaintOpts(); }
      else {
        for (let k = 0; k < talk.length; k++) {
          const lbl = `Writing captions for clip ${k + 1} of ${talk.length} on this device…`; vNote(lbl);
          const files = new Map(); const prog = p => { if (p.status === 'progress' && p.total) { files.set(p.file, [p.loaded, p.total]); let a = 0, b = 0; files.forEach(([x, y]) => { a += x; b += y; }); vNote(`Downloading the captions model (one time): ${Math.round(a / b * 100)}%`); } else if (p.status === 'ready') vNote(lbl); };
          try { await vWordsFor(talk[k], prog); if (V.opt.subsEn) { vNote(`Translating clip ${k + 1} to English subtitles…`); await vSubsFor(talk[k], prog); } }
          catch (e) { toast('Captions couldn’t run here: ' + e.message); console.warn(e); break; }
        }
      }
    }
    if (!d.quiet && !V.manual) { V.opt.edit = null; V.opt.avoid = null; V.cuts = []; if (vIsPlain()) { vPlainShape(); vSaveOpt(); } } // a fresh reel: the edit is chosen from the footage again
    V.plan = V.manual && V.plan ? vFlatten(V.plan) : (V.hist = [], V.sel = -1, vPlan()); if (!V.manual) { vTplLayers(V.plan); vStoryLayers(V.plan); } V.cap = vCaptionTrack(V.plan); V.out = null; vCutsSync();
    if (!V.opt.hook && V.cap.lines.length) V.opt.hook = '';
    if (!d.quiet && V.plan.shots.length) { V.ed = true; V.bar = null; V.tool = null; V.tlT = 0; } // a new reel opens in the full-screen editor
    vPaintRight(); if (!d.quiet && !V.ed && innerWidth < 900) $('#vright')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    vNote(V.plan.shots.length ? (vIsPlain() ? 'Ready. Trim, split or add anything, then export.' : 'Ready. Play it, tweak anything above, then export.') : 'Nothing usable yet: add a clip with picture.');
  } catch (e) { vNote('Something went wrong: ' + e.message); console.error(e); }
  finally { V.busy = false; if (btn) btn.disabled = false; if (V.again) { V.again = false; vRebuild(); } }
};
A.vPlay = async () => {
  const b = $('#vPlayBtn'); if (V.player) { const t = V.player.t; V.player.stop(); V.player = null; vPlayIcon(false); if (V.ed && t > 0) vPlayAt(t); return; }
  if (!V.plan?.shots.length) return; if (V.ed) b.disabled = true; else b.textContent = 'Preparing…';
  const mix = await vMixAudio(V.plan, m => vNote(m)); vNote(''); b.disabled = false;
  // in the editor, play from the white line (or from the start once it reached the end) and move the timeline along
  const total = V.plan.total, from = V.ed && (V.tlT || 0) < total - 0.15 ? V.tlT || 0 : 0;
  const p = V.player = new VlogPlayer($('#vpv'), V.plan, V.cap, mix, { guides: V.guides }); vPlayIcon(true);
  const onTick = V.ed ? f => { const t = V.tlT = f * total, sc = $('#tlS'), lab = $('#tlT'); if (sc) sc.scrollLeft = vXAt(t); if (lab) lab.textContent = fmtT(t); } : undefined;
  await p.play({ from, onTick }).catch(e => toast('Preview failed: ' + e.message));
  if (V.player === p) { V.player = null; vPlayIcon(false); if (V.ed) vPlayAt(Math.min(p.t || 0, total - 0.01)); }
};
// after playing in the editor, the white line stays where the reel stopped
function vPlayAt(t) { V.tlT = t; const sc = $('#tlS'); if (sc) sc.scrollLeft = vXAt(t); const l = $('#tlT'); if (l) l.textContent = fmtT(t); vSeekPv(t); }
/* Export quality: 1080p, 2K (1440 pixels across) or 4K (2160), 30 or 60 pictures a second. 1080p at 30 unless the person picks more; the choices
   only work where the browser can make them picture by picture (wcCan in core.js). */
const vExpSize = (pre, k) => [pre.w, pre.h].map(x => Math.round(x * k / 2) * 2);
const VEXPQ = { hd: 1, '2k': 4 / 3, '4k': 2 }, vExpName = (k, pre) => k > 1.5 ? '4K' : k > 1 ? '2K' : `${Math.round(Math.min(pre.w, pre.h) * k)}p`;
async function vExpPick(pre) {
  const k = VEXPQ[V.opt.expQ] || 1, fps = V.opt.expFps === 60 ? 60 : 30;
  for (const q of [{ k, fps }, { k, fps: 30 }, ...(k > 4 / 3 ? [{ k: 4 / 3, fps }, { k: 4 / 3, fps: 30 }] : []), { k: 1, fps }]) if ((q.k > 1 || q.fps > 30) && await wcCan(...vExpSize(pre, q.k), q.fps)) return q;
  return { k: 1, fps: 30 };
}
function vQualHTML() {
  const q = VEXPQ[V.opt.expQ] ? V.opt.expQ : 'hd', f = V.opt.expFps === 60 ? 60 : 30, b = (k, v, l, on) => `<button data-act="vExpQual" data-k="${k}" data-v="${v}" aria-pressed="${on}" style="white-space:nowrap">${l}</button>`;
  return `<div id="vqual"><p class="small muted" style="margin:10px 0 4px">Video quality</p><div class="row" style="gap:8px;margin:0"><div class="seg3 mus" role="group" aria-label="Sharpness" style="flex:1 1 170px">${b('expQ', 'hd', '1080p', q === 'hd')}${b('expQ', '2k', '2K', q === '2k')}${b('expQ', '4k', '4K', q === '4k')}</div><div class="seg3 mus" role="group" aria-label="Smoothness" style="flex:1 1 150px">${b('expFps', 30, '30 fps', f === 30)}${b('expFps', 60, '60 fps', f === 60)}</div></div><p class="small muted" id="vqualNote">${q === '4k' ? 'The biggest file and the longest export. Only clips filmed in 4K and large photos look sharper. Instagram and WhatsApp shrink it again.' : q === '2k' || f === 60 ? 'A bigger file and a longer export. Clips look sharper or smoother only if they were filmed that way.' : 'Right for Instagram and WhatsApp.'}</p></div>`;
}
/* choices this browser can't make are switched off, once it has answered */
async function vQualCheck() {
  const pre = VPRESET[V.opt.preset], ok = { '2k': await wcCan(...vExpSize(pre, 4 / 3), 30), '4k': await wcCan(...vExpSize(pre, 2), 30), 60: await wcCan(pre.w, pre.h, 60) }, want = V.opt.expQ, el = $('#vqual');
  V.quse = await vExpPick(pre); const f = $('#vEdFmt'), sz = $('#vexpSize'); if (f) f.textContent = vEdFmt(); if (sz) sz.textContent = vExpSize(pre, V.quse.k).join('×'); if (!el) return;
  for (const b of el.querySelectorAll('button')) { const v = b.dataset.v; if (v in ok) { b.disabled = !ok[v]; if (!ok[v]) b.setAttribute('aria-pressed', 'false'); } if ((v === 'hd' && want in ok && !ok[want]) || (v === '30' && !ok[60])) b.setAttribute('aria-pressed', 'true'); }
  const n = $('#vqualNote'); if (!ok['2k'] && !ok[60]) n.textContent = 'This browser makes 1080p at 30 frames a second.'; else if (ok[want] && V.opt.expFps === 60 && ok[60] && V.quse.fps === 30) n.textContent = `This phone can’t do ${vExpName(VEXPQ[want])} and 60 together, so it will make ${vExpName(VEXPQ[want])} at 30.`;
}
A.vExpQual = d => { V.opt[d.k] = d.k === 'expFps' ? +d.v : d.v; vSaveOpt(); const el = $('#vqual'); if (el) { el.outerHTML = vQualHTML(); vQualCheck(); } };
/* records the current plan into a video file; used by Export here and by the one-tap trend reel (src/quick.js) */
async function vRecordReel({ mirror, onTick, note = vNote } = {}) {
  const pre = VPRESET[V.opt.preset], lvl = V.opt.music === 'none' ? 0 : MUSLVL[V.opt.expMus || 'full'] ?? 1;
  if (VST.run) { note('Steadying your clips first…'); await VST.run; }
  if (vPsnNeed().length) { note('Finding the people in your clips first…'); await vPsnRun(); if (vPsnNeed().length) throw new Error(vPsnTxt(null, 'the people in your clips couldn’t be found.')); }
  const mix = await vMixAudio(V.plan, m => note(m), lvl); note('Exporting… keep this tab open.');
  // The size and speed picked in the Export panel first. If the phone can't (it ran short of memory and lost the big canvas, or its
  // encoder gave up), step down: 4K to 2K, then 1080p at 30, then 720p and 540p for memory, rather than hand back a frozen video or nothing.
  const want = await vExpPick(pre), plain = { k: 1, fps: 30 }, tries = [want, ...(want.k > 1.5 ? [{ k: 4 / 3, fps: 30 }] : []), ...(want.k > 1 || want.fps > 30 ? [plain] : []), { k: 2 / 3, fps: 30 }, { k: 1 / 2, fps: 30 }], name_ = q => vExpName(q.k, pre);
  let blob = null, made = want;
  for (let n = 0, live = false; n < tries.length;) {
    const q = made = tries[n], cv = canvasOf(...vExpSize(pre, q.k)), p = V.player = new VlogPlayer(cv, V.plan, V.cap, mix, { mark: markOn(), fps: q.fps, fine: q.k > 1, live });
    CGL.max = q.k > 1 ? clamp(Math.max(cv.width, cv.height), 1920, 4096) : 1920; // filters drawn for iPhones keep the detail of a 2K or 4K export
    try { blob = await p.play({ record: true, mirror, onTick }); break; }
    catch (e) {
      const extra = q.k > 1 || q.fps > 30, next = tries[n + 1];
      if (!e.lost && !extra) { if (IOS || live || !p.timed) throw e; live = true; console.warn('timed export failed, recording in real time', e); note('Trying another way…'); await sleep(400); continue; } // the old way: recorded as it plays
      if (!next) throw new Error('your phone ran out of memory. Close other apps and tabs, then try again');
      note(e.lost ? `Your phone ran short of memory. Exporting again at ${name_(next)}…` : `This phone couldn’t make that quality. Exporting again at ${name_(next)}…`); n++; await sleep(400);
    }
    finally { CGL.max = 1920; if (V.player === p) V.player = null; freeCanvas(cv); }
  } if (!blob || !blob.size) throw new Error('The recorder produced no video');
  const ext = blob.type.includes('mp4') ? 'mp4' : 'webm', name = V.plan.plain ? `${slug(V.opt.hook || 'my-video')}-edited.${ext}` : `${slug(V.opt.hook || vTpl()?.name || VSTYLE[V.opt.style].name)}-${V.opt.preset}${lvl === 0 && V.opt.music !== 'none' ? '-no-music' : ''}.${ext}`;
  return V.out = { blob, name, lvl, made: `${name_(made)}${made.fps > 30 ? ', 60 frames a second' : ''}`, less: made !== want, plat: VPLAT[V.opt.preset] || 'instagram', post: vPostCopy(V.plan, V.cap), srt: V.cap?.lines.length ? vSrt(V.cap) : '' };
}
A.vExport = async () => {
  if (V.busy || !V.plan?.shots.length) return; if (V.player) { V.player.stop(); V.player = null; }
  if (!$('#vExpBtn') && V.ed) A.vExpOpen(); // the editor's Export panel holds the progress bar and the result
  const btn = $('#vExpBtn'), bar = $('#vbar'); btn.disabled = true; V.busy = true; bar.hidden = false;
  const lock = keepAwake(); // a phone that locks its screen mid-export stops the recording
  try {
    const o = await vRecordReel({ mirror: $('#vpv'), onTick: f => { bar.firstElementChild.style.width = Math.round(f * 100) + '%'; } });
    vPaintOut(); vNote(`Exported in ${o.made}, ${(o.blob.size / 1e6).toFixed(1)} MB.${o.less ? ' This phone couldn’t make the quality you picked.' : ''}${V.deaf?.length ? ' ' + vDeafMsg() : ''}`); growAfterExport();
  } catch (e) { toast('Export failed: ' + e.message); console.error(e); }
  finally { V.busy = false; btn.disabled = false; bar.hidden = true; try { lock?.release(); } catch (e) { } }
};
function vPaintOut() {
  const el = $('#vout'); if (!el || !V.out) return; const o = V.out;
  el.innerHTML = `<div class="row" style="margin-top:10px"><button class="btn teal" data-act="vSave">Save video</button>${IOS && !bkStandalone() && o.blob.size <= SHARE_MAX ? '<button class="btn sm ghost" data-act="vSaveFiles">Save to Files</button>' : ''}${o.srt ? `<button class="btn sm ghost" data-act="vSrt">Captions file (.srt)</button>` : ''}</div>
    <div class="nextc vagain"><b>${ico('check', 18)} Done. Make another?</b><div class="row"><button class="btn primary" data-act="vAgainSame">${ico('studio', 18)} New reel, same clips</button><button class="btn sm" data-act="vAgainNew">${ico('plus', 16)} New reel, new clips</button></div><span class="small muted">This video stays here until you start the next one. Save it first if you want to keep it.</span></div>
    <p class="small muted" style="margin:12px 0 4px">Post to</p><div class="row vshare">${Object.entries(VSHARE).map(([k, v]) => `<button class="btn sm" data-act="vTo" data-p="${k}" style="--c:${v.c}"><i aria-hidden="true"></i>${v.n}</button>`).join('')}${canShareFiles() ? `<button class="btn sm ghost" data-act="vShare">More…</button>` : ''}</div>
    <p class="small muted">${vMobile() ? 'Opens your phone’s share list with the video. The caption is copied, so paste it in the app.' : 'Saves the video, copies the caption and opens the upload page. On a phone it goes straight to the app.'}</p>
    ${vIsPlain() ? '' : remixRowHTML(vTpl())}
    <div class="vpost"><label class="small muted" for="vPostTxt">Caption and hashtags for <select id="vPlat" data-chg="vPlat">${Object.entries(VPLAT_NAME).map(([k, n]) => `<option value="${k}" ${o.plat === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label><textarea id="vPostTxt" rows="5">${esc(o.post)}</textarea><span class="small muted" id="vWhy">${vWhyLine(o.plat)}</span></div><button class="btn sm" data-act="vCopy">Copy caption</button>${songTip(o.lvl < 1)}${nextCard('reel', true)}${inviteCard()}`;
}
A.vExpMus = d => { V.opt.expMus = d.v; vSaveOpt(); vPaintRight(); vPaintOut(); };
A.vSave = async () => {
  const o = V.out, big = IOS && o.blob.size > 40e6; o.saved = true;
  if (big && V.poster) { V.poster.cleanup(); V.poster = null; } // the share list needs the memory the preview's video holds
  try { await saveFile(o.blob, o.name); } finally { if (big && $('#vpv') && !V.player && V.plan) vPoster(); }
};
A.vSaveFiles = () => { V.out.saved = true; saveDownload(V.out.blob, V.out.name); };
/* throw away the made reel (edit, text, stickers, sounds, exported file) but keep the clips, so a new one can be made */
function vDropReel() {
  if (V.player) { V.player.stop(); V.player = null; } if (V.poster) { V.poster.cleanup(); V.poster = null; }
  V.layers = []; V.lsel = null; V.audio = []; V.asel = null; V.abuf.clear(); V.manual = false; V.hist = []; V.fut = []; V.sel = -1; V.tool = null; V.ed = false; V.bar = null;
  V.plan = null; V.cap = null; V.mix = null; V.mixKey = ''; V.out = null; V.cuts = []; V.cutAt = 0;
  V.opt.edit = null; V.opt.avoid = null; V.opt.seed = (V.opt.seed || 1) + 1; // the next reel from the same clips comes out different
}
/* before the reel goes: if its exported video was never saved or shared, offer to save it first */
function vLeaveReel(go, ask) {
  if (V.busy) return toast('Wait for this reel to finish, then try again.');
  const o = V.out, unsaved = o && !o.saved;
  if (!ask && !unsaved) return go();
  const d = dialog(`<h3>${ask ? 'Delete this reel?' : 'Start a new reel?'}</h3><p>${unsaved ? 'You haven’t saved the exported video yet. ' : ''}${ask ? 'Its edit, text, stickers and voice-over are removed.' : 'This reel is removed from the Studio.'} Videos you already saved stay on your phone.</p>
    <div class="row" style="flex-wrap:wrap">${unsaved ? '<button class="btn teal" id="dlgSave">Save video first</button>' : ''}${ask ? '<button class="btn danger" id="dlgKeep">Delete, keep my clips</button><button class="btn" id="dlgNew">Delete, pick new clips</button>' : `<button class="btn ${unsaved ? '' : 'danger'}" id="dlgOk">${unsaved ? 'Don’t save, start new' : 'Start new'}</button>`}<button class="btn ghost" id="dlgNo">Cancel</button></div>`);
  const end = () => { d.hidden = true; }, b = id => $('#' + id);
  if (b('dlgSave')) b('dlgSave').onclick = () => { end(); A.vSave(); toast('Saved. Tap the new reel button again when you’re ready.', 4000); };
  if (b('dlgOk')) b('dlgOk').onclick = () => { end(); go(); };
  if (b('dlgKeep')) b('dlgKeep').onclick = () => { end(); vAgainSame(); };
  if (b('dlgNew')) b('dlgNew').onclick = () => { end(); vAgainNew(); }; // still inside the tap, so the photo picker may open
  b('dlgNo').onclick = end; b('dlgNo').focus();
}
function vAgainSame() {
  vdForget(); vDropReel(); vPaintClips(); vPaintStyles(); vPaintOpts(); vPaintRight();
  vNote('Your clips are still here. Pick another template or style if you like, then tap “Make my reel”.');
  const h = $('#vstyles')?.previousElementSibling; (h || $('#vMakeBtn'))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function vAgainNew() { vdForget(); A.vClear(); A.vPick(); scrollTo({ top: 0, behavior: 'smooth' }); }
A.vUseShut = d => { const c = V.clips.find(x => x.id === d.id); if (!c) return; c.useShut = !c.useShut; vPaintClips(); if (V.plan) vRebuild(); };
A.vDelReel = () => vLeaveReel(vAgainSame, true);
A.vAgainSame = () => vLeaveReel(vAgainSame);
A.vAgainNew = () => vLeaveReel(vAgainNew);
/* Browsers can't post into these apps directly. On phones the system share list hands the video to the app; on computers we save it and open the upload page. */
const VSHARE = { whatsapp: { n: 'WhatsApp', c: '#25d366', url: 'https://web.whatsapp.com/' }, instagram: { n: 'Instagram', c: '#e1306c', url: 'https://www.instagram.com/' }, facebook: { n: 'Facebook', c: '#1877f2', url: 'https://www.facebook.com/reels/create' }, youtube: { n: 'YouTube', c: '#ff0000', url: 'https://www.youtube.com/upload' } };
const vMobile = () => matchMedia('(pointer:coarse)').matches && canShareFiles();
function vWhyLine(p) { const max = V.trends.max?.[p] ?? 5, { why } = vTags(p, V.cap); return max ? `${VPLAT_NAME[p]}: up to ${max} hashtags, picked from ${why.length ? why.join(' · ') + ', ' : ''}the style and current trends.` : 'WhatsApp: no hashtags.'; }
function vSetPlat(p) { const o = V.out; if (!o) return; o.plat = p; const ta = $('#vPostTxt'); if (ta) ta.value = vSwapTags(ta.value, p, V.cap); const s = $('#vPlat'); if (s) s.value = p; const w = $('#vWhy'); if (w) w.textContent = vWhyLine(p); }
A.vPlat = (d, el) => vSetPlat(el.value);
A.vTo = async d => {
  const o = V.out, sh = VSHARE[d.p]; if (!o || !sh) return; o.saved = true; if (o.plat !== d.p) vSetPlat(d.p); const text = $('#vPostTxt')?.value || o.post;
  if (vMobile()) {
    try { await navigator.clipboard.writeText(text); } catch (e) { }
    toast(`Choose ${sh.n} in the list. Caption copied: paste it there.`);
    try { await navigator.share({ files: [new File([o.blob], o.name, { type: o.blob.type })], title: V.opt.hook || 'My reel' }); } catch (e) { if (e.name !== 'AbortError') toast('Sharing didn’t work here. Use Save video instead.'); }
    return;
  }
  const w = window.open(sh.url, '_blank'); if (w) w.opener = null;
  await saveFile(o.blob, o.name); try { await navigator.clipboard.writeText(text); } catch (e) { }
  toast(`Video saved and caption copied. Upload it in the ${sh.n} tab.`);
};
A.vShare = () => { V.out.saved = true; return shareFiles([{ blob: V.out.blob, name: V.out.name }], V.opt.hook || 'My reel'); };
A.vSrt = () => saveFile(new Blob([V.out.srt], { type: 'application/x-subrip' }), V.out.name.replace(/\.\w+$/, '.srt'));
A.vCopy = async () => { const t = $('#vPostTxt').value; try { await navigator.clipboard.writeText(t); toast('Caption copied'); } catch (e) { $('#vPostTxt').select(); toast('Select and copy the text'); } };

/* sample clips so anyone can try the studio: a "talking" clip with pauses and two B-roll shots, made on the device */
A.vSample = async () => {
  vNote('Making sample clips…');
  try {
    const mk = async (name, dur, draw, voice) => {
      const W = 640, H = 360, c = canvasOf(W, H), x = c.getContext('2d'), stream = c.captureStream(30);
      let ac = null; if (voice) { ac = new AudioContext(); const dst = ac.createMediaStreamDestination(); voice(ac, dst); stream.addTrack(dst.stream.getAudioTracks()[0]); }
      const mime = pickMime(!!voice), rec = keepRec(new MediaRecorder(stream, { mimeType: mime }), stream), ch = []; rec.ondataavailable = e => e.data.size && ch.push(e.data);
      rec.start(250); const t0 = performance.now();
      await new Promise(r => { const f = () => { const t = (performance.now() - t0) / 1000; draw(x, W, H, t); if (t < dur) requestAnimationFrame(f); else r(); }; f(); });
      await new Promise(r => { rec.onstop = r; rec.stop(); }); ac?.close();
      const type = mime.split(';')[0]; return new File([new Blob(ch, { type })], name + (type.includes('mp4') ? '.mp4' : '.webm'), { type, lastModified: Date.now() });
    };
    const speak = (ac, dst) => { // syllable-like bursts with real pauses between phrases
      const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = 140; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.2; o.connect(f); f.connect(g); g.connect(dst); g.gain.value = 0;
      const now = ac.currentTime + 0.1; let t = now + 0.6;
      for (const n of [5, 7, 4, 6]) { for (let i = 0; i < n; i++) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.04); g.gain.linearRampToValueAtTime(0.25, t + 0.14); g.gain.linearRampToValueAtTime(0, t + 0.2); o.frequency.setValueAtTime(120 + Math.random() * 60, t); t += 0.24; } t += 1.3; }
      o.start(now);
    };
    vNote('Recording a sample talking clip (8 s)…');
    const a = await mk('talking-sample', 8.2, (x, W, H, t) => { x.fillStyle = '#d9c7a7'; x.fillRect(0, 0, W, H); x.fillStyle = '#7a4b2a'; x.beginPath(); x.ellipse(W / 2, H * 0.42, 52, 64, 0, 0, 7); x.fill(); x.fillStyle = '#2f62b5'; x.fillRect(W / 2 - 90, H * 0.62, 180, H); x.fillStyle = '#000'; x.fillRect(W / 2 - 14, H * 0.5, 28, 6 + 8 * Math.abs(Math.sin(t * 12))); }, speak);
    vNote('Recording sample B-roll…');
    const b = await mk('broll-street', 4, (x, W, H, t) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ff9a4d'); g.addColorStop(1, '#5a2a6b'); x.fillStyle = g; x.fillRect(0, 0, W, H); for (let i = 0; i < 9; i++) { x.fillStyle = `hsl(${i * 40},70%,55%)`; x.fillRect(((i * 90 + t * 120) % (W + 80)) - 80, H * 0.55 + (i % 3) * 30, 70, 40); } });
    const c2 = await mk('broll-chai', 4, (x, W, H, t) => { x.fillStyle = '#1c3d2e'; x.fillRect(0, 0, W, H); x.fillStyle = '#f2e6d0'; x.beginPath(); x.ellipse(W / 2, H / 2, 70 + 6 * Math.sin(t * 3), 50, 0, 0, 7); x.fill(); x.fillStyle = '#b5652b'; x.beginPath(); x.ellipse(W / 2, H / 2 - 6, 56, 30, 0, 0, 7); x.fill(); for (let i = 0; i < 3; i++) { x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 4; x.beginPath(); x.moveTo(W / 2 - 20 + i * 20, H / 2 - 50); x.quadraticCurveTo(W / 2 - 30 + i * 20 + 10 * Math.sin(t * 4 + i), H / 2 - 90, W / 2 - 20 + i * 20, H / 2 - 130); x.stroke(); } });
    await vAddFiles([a, b, c2]); vPaintClips(); vNote('Sample clips ready. Tap “Make my reel”.');
  } catch (e) { vNote('Couldn’t make sample clips here: ' + e.message); }
};
Object.assign(window.TripEdit, { vCutChanges, ReelPlayerT: ReelPlayer, STYLES, vMixAudio, vFlatten, renderMusic, vTags, vPostCopy, vSwapTags,  V, vPlan, vFindSpeech, vCaptionTrack, DV, vDetectBeat, VlogPlayer }); // handy for testing
