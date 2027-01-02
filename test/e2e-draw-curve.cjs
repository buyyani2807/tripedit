// Video editor on a phone: drawing on the video (pens, undo, one layer, move, Draw more on a turned drawing, draws itself, in the
// exported file) and a speed curve shaped by hand (drag, add, remove, length, footage, sound, split, trim, undo, back to none).
// Needs a server for public/ (BASE, default http://localhost:8091) and any 8 s clip with sound at CLIP (default /tmp/vt/a.webm).
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const BASE = process.env.BASE || 'http://localhost:8091', CLIP = process.env.CLIP || '/tmp/vt/a.webm', OUT = process.env.OUT || '/tmp';
const check = (ok, m) => { console.log(ok ? 'ok:' : 'FAIL', m); if (!ok) process.exitCode = 1; }, near = (a, b, e = 0.03) => Math.abs(a - b) <= e;
async function open(b, opt) {
  const page = await b.newPage(opt); page.on('pageerror', e => check(false, 'page error ' + e.message));
  await page.goto(BASE + '/index.html'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.ctile[data-act=vPlainOpen]')]); await fc.setFiles([CLIP]);
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 }); await page.waitForTimeout(1500); return page;
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await open(b, { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }), cdp = await page.context().newCDPSession(page), ev = (f, a) => page.evaluate(f, a);
    const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const stroke = async pts => { await T('touchStart', ...pts[0]); for (let k = 1; k < pts.length; k++) for (let i = 1; i <= 6; i++) { await T('touchMove', ...pts[k].map((v, j) => pts[k - 1][j] + (v - pts[k - 1][j]) * i / 6)); await page.waitForTimeout(12); } await T('touchEnd'); await page.waitForTimeout(120); };
    const box = s => ev(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, s);
    // points given as parts of the picture
    const draw = async (...pts) => { const c = await box('#vdrw'); await stroke(pts.map(([x, y]) => [c.x + x * c.w, c.y + y * c.h])); };
    const px = (x, y) => ev(([x, y]) => { const c = document.querySelector('#vpv'), d = c.getContext('2d').getImageData(Math.round(x * c.width), Math.round(y * c.height), 1, 1).data; return [d[0], d[1], d[2]]; }, [x, y]), is = (p, c) => p.every((v, i) => Math.abs(v - c[i]) < 40), PINK = [255, 79, 123], TEAL = [47, 224, 194];

    /* ----- drawing ----- */
    if (!process.env.ONLY || process.env.ONLY === 'draw') {
      await page.click('.vedbar [data-t=draw]'); await page.waitForTimeout(500); const pv = await box('#vpv'); await page.screenshot({ path: `${OUT}/draw-empty.png` });
      check(pv.h > 300, `picture stays big while drawing: ${Math.round(pv.w)}x${Math.round(pv.h)}`);
      await draw([0.3, 0.3], [0.7, 0.3]); await page.click('[data-act=vDrPen][data-v=arrow]'); await page.click('[data-act=vDrCol][data-v="#2fe0c2"]'); await draw([0.3, 0.6], [0.5, 0.5], [0.7, 0.6]); await page.click('[data-act=vDrPen][data-v=neon]'); await draw([0.2, 0.8], [0.8, 0.8]);
      await page.screenshot({ path: `${OUT}/draw-lines.png` }); let n = await ev(() => TripEdit.V.drw.s.length); await page.click('#vDrUndo'); check(n === 3 && await ev(() => TripEdit.V.drw.s.length) === 2, 'three lines drawn by touch, Undo line takes back the last');
      const h0 = await ev(() => TripEdit.V.hist.length); await page.click('.vsok'); await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/draw-layer.png` });
      let L = await ev(() => { const V = TripEdit.V, L = V.layers[0]; return { n: V.layers.length, kind: L.kind, s: L.s.length, sel: V.lsel === L.id, x: L.x, y: L.y, t0: L.t0, t1: L.t1, tlT: V.tlT, h: V.hist.length, bar: !!document.querySelector('.tly.draw'), glass: !!document.querySelector('#vdrw') }; });
      check(L.n === 1 && L.kind === 'draw' && L.s === 2 && L.sel && L.h === h0 + 1 && L.bar && !L.glass && near(L.t0, L.tlT, 0.01) && near(L.t1 - L.t0, 3), `✓ makes one layer on the timeline, ${L.t0.toFixed(1)} s to ${L.t1.toFixed(1)} s, one undo step`);
      check(is(await px(0.5, 0.3), PINK) && is(await px(0.5, 0.5), TEAL) | is(await px(0.5, 0.505), TEAL), 'the lines are on the video where they were drawn');
      // move it by touch, then turn and size it, and draw more exactly where the finger goes
      const c = await box('#vpv'), at = [c.x + L.x * c.w, c.y + L.y * c.h]; await stroke([at, [at[0], at[1] + 0.15 * c.h]]); await page.waitForTimeout(400); let y2 = await ev(() => TripEdit.V.layers[0].y); check(near(y2 - L.y, 0.15), `dragged down: ${L.y.toFixed(2)} to ${y2.toFixed(2)}`);
      await ev(() => { const L = TripEdit.V.layers[0]; L.rot = 40; L.size = 0.6; }); await page.click('[data-act=vDrMore]'); await page.waitForTimeout(400); await page.click('[data-act=vDrPen][data-v=pen]'); await draw([0.1, 0.12], [0.9, 0.12]); await page.click('.vsok'); await page.waitForTimeout(600);
      check(await ev(() => TripEdit.V.layers.length === 1 && TripEdit.V.layers[0].s.length === 3) && is(await px(0.3, 0.12), TEAL) && is(await px(0.7, 0.12), TEAL), 'Draw more adds to the turned drawing, right under the finger');
      await page.click('#vUndoBtn'); await page.waitForTimeout(500); check(await ev(() => TripEdit.V.layers[0].s.length === 2), 'undo takes the added line away again');
      // draws itself: half way through there is less of it
      const ink = await ev(async () => { const V = TripEdit.V, L = V.layers[0]; Object.assign(L, { anim: 'write', rot: 0, size: 1, x: 0.5, y: 0.45 }); const d = TripEdit.vDrawTime(L), cnt = t => { const c = document.createElement('canvas'); c.width = 180; c.height = 320; const x = c.getContext('2d'); TripEdit.vDrawLayer({ ctx: x, W: 180, H: 320, lboxes: [], playing: true }, L, L.t0 + t); return x.getImageData(0, 0, 180, 320).data.filter((v, i) => i % 4 === 3 && v > 100).length; }; return [cnt(0.01), cnt(d / 2), cnt(d + 0.05), d]; });
      check(ink[0] < ink[1] && ink[1] < ink[2] * 0.75, `draws itself over ${ink[3].toFixed(1)} s: ${ink.slice(0, 3).join(', ')} dots of ink`);
      // opening another tool keeps the drawing; leaving empty-handed adds nothing
      await ev(() => { const V = TripEdit.V; V.lsel = null; V.tool = 'draw'; TripEdit.vPaintTL(); }); await page.waitForTimeout(300); await draw([0.4, 0.4], [0.6, 0.7]); await ev(() => TripEdit.A.vTool({ t: 'stk' })); await page.waitForTimeout(200);
      check(await ev(() => TripEdit.V.layers.length === 2 && TripEdit.V.tool === 'stk'), 'opening another tool keeps what was drawn'); await ev(() => TripEdit.A.vTool({ t: 'draw' })); await page.click('.vsok'); await page.waitForTimeout(200); check(await ev(() => TripEdit.V.layers.length === 2 && !TripEdit.V.lsel), 'closing Draw with nothing drawn adds nothing');
      // in the exported file
      await ev(() => { const V = TripEdit.V; V.layers = V.layers.slice(0, 1); Object.assign(V.layers[0], { anim: 'none', x: 0.5, y: 0.45, t0: 0, t1: 9 }); V.plan.segs[0].dur = 1.5; TripEdit.A.vSel({ i: 0 }); TripEdit.A.vSplit; TripEdit.A.vSet({ k: 'look', v: 'auto' }); TripEdit.A.vExpOpen(); });
      const want = await ev(() => { const c = document.createElement('canvas'); c.width = 180; c.height = 320; const x = c.getContext('2d'); TripEdit.vDrawLayer({ ctx: x, W: 180, H: 320, lboxes: [], playing: true }, TripEdit.V.layers[0], 0.5); const d = x.getImageData(0, 0, 180, 320).data, o = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255 && d[i] === 255) o.push([(i / 4) % 180 / 180, Math.floor(i / 720) / 320]); return o[o.length >> 1]; });
      await page.click('#vExpBtn'); await page.waitForFunction(() => TripEdit.V.out?.blob && !TripEdit.V.busy, null, { timeout: 120000 });
      const got = await ev(async ([x, y]) => { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(TripEdit.V.out.blob); await new Promise(r => v.onloadeddata = r); v.currentTime = 0.7; await new Promise(r => v.onseeked = r); const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const q = c.getContext('2d'); q.drawImage(v, 0, 0); return { p: [...q.getImageData(Math.round(x * c.width), Math.round(y * c.height) + 3, 1, 1).data].slice(0, 3), w: c.width, h: c.height, d: v.duration }; }, want);
      check(is(got.p, PINK), `the drawing is in the exported ${got.w}x${got.h} video: ${got.p}`); await page.reload(); await page.waitForTimeout(800);
    }
    await page.close();

    /* ----- speed curve ----- */
    if (!process.env.ONLY || process.env.ONLY === 'curve') {
      const page = await open(b, { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }), cdp = await page.context().newCDPSession(page), ev = (f, a) => page.evaluate(f, a);
      const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      const drag = async (x, y, dx, dy) => { await T('touchStart', x, y); for (let i = 1; i <= 8 && (dx || dy); i++) { await T('touchMove', x + dx * i / 8, y + dy * i / 8); await page.waitForTimeout(16); } await T('touchEnd'); await page.waitForTimeout(600); };
      const dot = async i => { await ev(() => document.querySelector('#vCvG').scrollIntoView({ block: 'center' })); await page.waitForTimeout(80); return ev(i => { const r = document.querySelectorAll('#vCvG .cvp button')[i].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, i); };
      const S = () => ev(() => { const V = TripEdit.V, g = V.plan.segs, s = g[Math.max(0, V.sel)]; return { n: g.length, dur: s.dur, sp: s.sp, span: s.dur * s.sp, in: s.in, cv: s.cv, pts: s.cv && s.cv[0] === 'u' ? TripEdit.vCvPts(s.cv) : null, total: V.plan.total, tlT: V.tlT, hist: V.hist.length }; });
      await page.click('.vedbar [data-act=vEdPick]'); await page.click('.vedbar [data-t=speed]'); const s0 = await S(); await page.click('[data-act=vCurve][data-v=hand]'); await page.waitForTimeout(900); let s = await S();
      check(s.pts?.length === 5 && near(s.dur, s0.dur, 0.01) && near(s.span, s0.span, 0.01), 'My own starts level and changes nothing yet'); await page.screenshot({ path: `${OUT}/curve-flat.png` });
      await drag(...await dot(2), 0, 61 /* half the graph: all the way down */); s = await S(); check(s.pts[2][1] === 0.2 && s.dur > s0.dur * 1.3 && near(s.span, s0.span, 0.01) && s.hist === 2, `middle dragged down to ${s.pts[2][1]}x: ${s0.dur.toFixed(1)} s clip is now ${s.dur.toFixed(1)} s, same footage, one undo step`);
      await drag(...await dot(3), 0, -40); s = await S(); check(s.pts[3][1] > 2, `next point dragged up to ${s.pts[3][1]}x`); await page.screenshot({ path: `${OUT}/curve-shaped.png` });
      // what plays: the real speed at a place in the footage is the one on the line; the clip ends at the end of its footage
      const m = await ev(() => { const V = TripEdit.V, sh = V.plan.shots[0], g = V.plan.segs[0], sp = x => { const q = TripEdit.vCurveInv(g.cv, x) * g.dur, h = 0.02; return (TripEdit.vSrcAt(sh, q + h) - TripEdit.vSrcAt(sh, q - h)) / (2 * h); }; return { mid: sp(0.5), up: sp(0.75), end: TripEdit.vSrcAt(sh, sh.dur) }; });
      check(near(m.mid, 0.2, 0.03) && near(m.up, s.pts[3][1], 0.15) && near(m.end, s0.span, 0.05), `footage runs at ${m.mid.toFixed(2)}x and ${m.up.toFixed(2)}x there and ends at ${m.end.toFixed(1)} s`);
      const g = await ev(() => { document.querySelector('#vCvG').scrollIntoView({ block: 'center' }); const r = document.querySelector('#vCvG').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }); await drag(g[0] + 14 + (g[2] - 28) * 0.12, g[1] + 20, 0, 0); s = await S(); check(s.pts.length === 6 && near(s.pts[1][0], 0.12, 0.02), 'a tap on an empty part adds a point'); const d6 = s.dur; await ev(() => TripEdit.A.vCvDel()); await page.waitForTimeout(500); s = await S(); check(s.pts.length === 5 && near(s.dur, d6, 0.1), 'Remove point');
      await ev(() => { TripEdit.V.tlT = TripEdit.V.plan.segs[0].dur * 0.3; TripEdit.A.vCvAdd(); }); await page.waitForTimeout(400); s = await S(); check(s.pts.length === 6, 'Add a point at the white line');
      const mix = await ev(async () => { const V = TripEdit.V, a = (await TripEdit.vMixAudio(V.plan)).getChannelData(0), hz = t => { let z = 0; const sr = 48000, n = 0.2; for (let i = Math.round((t - n / 2) * sr) + 1; i < (t + n / 2) * sr; i++) if (a[i - 1] < 0 && a[i] >= 0) z++; return z / n; }, g = V.plan.segs[0]; return { mid: hz(TripEdit.vCurveInv(g.cv, 0.5) * g.dur), d: a.length / 48000 }; });
      check(near(mix.mid, 60, 15) && near(mix.d, s.total, 0.1), `sound slows with it: a 300 Hz tone is ${Math.round(mix.mid)} Hz at 0.2x`);
      // splitting keeps the shape: the picture does not jump at the cut
      const cut = await ev(() => { const V = TripEdit.V, P = V.plan; V.tlT = P.segs[0].dur * 0.45; const src = t => { const i = P.shots.findIndex(x => t < x.start + x.dur - 1e-9), sh = P.shots[i < 0 ? P.shots.length - 1 : i]; return TripEdit.vSrcAt(sh, t - sh.start); }, ts = [0.1, 0.3, 0.44, 0.46, 0.6, 0.8, 0.95].map(q => q * P.total), a = ts.map(src); TripEdit.A.vSplit(); return { a, b: ts.map(src), n: P.segs.length, total: P.total }; });
      check(cut.n === 2 && near(cut.total, s.total, 0.01) && cut.a.every((v, i) => near(v, cut.b[i], 0.12)), `split: both halves keep their part of the curve (${cut.a.map((v, i) => (cut.b[i] - v).toFixed(2)).join(', ')} s apart)`);
      await page.click('#vUndoBtn'); await page.waitForTimeout(500); await ev(() => { TripEdit.A.vSel({ i: 0 }); TripEdit.A.vTool({ t: 'trim' }); }); await page.waitForTimeout(700); const h = await ev(() => { const r = document.querySelector('#vTrimBar [class*=trh], #vTrimBar [role=slider]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); const t0 = await S(); await drag(...h, 60, 0); s = await S();
      const slow = p => p.pts.reduce((a, q) => q[1] < a[1] ? q : a)[0] * p.span + p.in; check(s.in > 0.5 && near(slow(s), slow(t0), 0.15), `trimmed to start at ${s.in.toFixed(1)} s: the slow moment is still at ${slow(s).toFixed(1)} s of the clip`);
      await ev(() => TripEdit.A.vTool({ t: 'speed' })); await page.click('[data-act=vCurve][data-v=none]'); await page.waitForTimeout(300); const e = await S(); check(!e.cv && e.sp === 1 && near(e.dur, s.span, 0.02), 'None: back to one speed');
      // from a ready-made curve, and it plays to the end
      await page.click('[data-act=vCurve][data-v=hero]'); await page.click('[data-act=vCurve][data-v=hand]'); await page.waitForTimeout(500); s = await S(); check(s.pts.length > 3 && Math.min(...s.pts.map(p => p[1])) < 0.5, `My own after Hero starts from Hero: ${s.pts.map(p => p[1]).join(' ')}`);
      await page.close();
    }
  } catch (e) { check(false, e.message.slice(0, 500)); }
  await b.close();
})();
