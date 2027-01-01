// A reel from 4 videos must move: an iPhone-like browser whose videos take a second to start playing makes the one-tap/template
// reel, and the exported file is checked for repeated (frozen) pictures, its length, its sound and the cut itself.
// Needs: python3 -m http.server 8091 -d public; ffmpeg; clips from test/make_action.sh in CLIPS (default /tmp/act).
// LIVE=1 checks the real-time path (previews, Android, older iPhones) instead of the timed iPhone export.
// SLOW = ms before a video really starts (default 900), TPL = template id (default new-year-roll), BASE = server address.
const { chromium } = require(process.env.PW || 'playwright');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const CLIPS = process.env.CLIPS || '/tmp/act', OUT = process.env.OUT || '/tmp/video-reel-out', BASE = process.env.BASE || 'http://localhost:8091', SLOW = +(process.env.SLOW ?? 900), TPL = process.env.TPL || 'new-year-roll';
const fail = m => { console.log('FAIL', m); process.exitCode = 1; }, ok = m => console.log('ok:', m);
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1';
// share of pictures that are the same as the one before (the "Made with" tag in the corner is left out)
function frozen(f) {
  const W = 90, H = 160, r = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `fps=30,scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1e9 }).stdout, n = r.length / (W * H) | 0; let same = 0, run = 0, worst = 0;
  for (let k = 1; k < n; k++) { let d = 0; for (let i = 22 * W; i < W * H; i++) d += Math.abs(r[k * W * H + i] - r[(k - 1) * W * H + i]); if (d / (W * (H - 22)) < 0.15) { same++; worst = Math.max(worst, ++run); } else run = 0; }
  return { n, share: same / (n - 1), worst: worst / 30, len: n / 30 };
}
const loud = f => +(/mean_volume: (-?[\d.]+)/.exec(spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-vn', '-af', 'volumedetect', '-f', 'null', '-']).stderr.toString()) || [0, -99])[1];
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: UA })).newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/WebCodecs recording unavailable/.test(m.text())) errs.push(m.text()); });
  await page.addInitScript(ms => { const play = HTMLMediaElement.prototype.play, pause = HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.play = function () { if (this._wait) return this._wait; if (!this.src || !this.src.startsWith('blob:') || !this.paused) return play.call(this); return this._wait = new Promise((res, rej) => { this._t = setTimeout(() => { this._wait = null; play.call(this).then(res, rej); }, ms); }); };
    HTMLMediaElement.prototype.pause = function () { clearTimeout(this._t); this._wait = null; return pause.call(this); }; }, SLOW);
  await page.goto(BASE + '/index.html?nosw#studio'); await page.waitForSelector('#vpick', { state: 'attached' });
  await page.evaluate(() => { TripEdit.V.opt.preset = 'reels'; });
  if (process.env.LIVE) await page.evaluate(() => { window.TripEditWC = false; }); // LIVE=1: recorded in real time, as on Android and older iPhones
  await page.setInputFiles('#vpick', fs.readdirSync(CLIPS).filter(f => /\.(webm|mp4|mov)$/i.test(f)).sort().map(f => path.join(CLIPS, f)));
  await page.evaluate(async t => { await TripEdit.V.tplLoaded; TripEdit.vUseTpl(t); }, TPL);
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 180000 });
  // the rule, for every template and for no template: long takes at real speed, plain cuts, each video in order, nothing twice
  const bad = await page.evaluate(() => {
    const V = TripEdit.V, keep = { ...V.opt }, out = []; let n = 0, min = 99, sum = 0, cnt = 0;
    for (const id of ['', ...V.tplData.list.map(t => t.id)]) {
      if (id) TripEdit.vUseTpl(id); else Object.assign(V.opt, keep, { tpl: '' });
      const p = TripEdit.vPlan(), g = p.segs, why = []; n++; cnt += g.length; sum += p.total;
      if (!g.length) why.push('empty'); if (g.some(s => (s.tr && s.tr !== 'none') || s.cv || s.kf || s.lay || s.sp !== 1)) why.push('effects'); const sh = Math.min(...g.map(s => s.dur)); min = Math.min(min, sh); if (sh < 2.4) why.push('short ' + sh.toFixed(2));
      for (let i = 1; i < g.length; i++) { const a = V.clips.findIndex(c => c.id === g[i - 1].clip), b = V.clips.findIndex(c => c.id === g[i].clip); if (b < a || (a === b && g[i].in < g[i - 1].in + g[i - 1].dur - 0.01)) why.push('order'); }
      if (g.some(s => s.in + s.dur > V.clips.find(c => c.id === s.clip).dur + 0.02)) why.push('past the end');
      if (why.length) out.push((id || 'none') + ': ' + why.join(', '));
    }
    Object.assign(V.opt, keep); return { out, n, min, avg: sum / cnt };
  });
  bad.out.length ? fail('plans: ' + bad.out.join(' | ')) : ok(`${bad.n} templates: long takes only, shortest ${bad.min.toFixed(1)} s, average ${bad.avg.toFixed(1)} s`);
  const alt = await page.evaluate(() => { const V = TripEdit.V, t = V.opt.tpl; V.opt.tpl = ''; const n0 = V.plan; V.plan = TripEdit.vPlan(); V.cuts = []; const r = TripEdit.vNextCut(); V.opt.tpl = t; V.plan = n0; V.cuts = []; return r && { ch: r.changes, ok: r.plan.segs.every(s => s.dur > 2.4 && !s.tr) }; });
  alt?.ok ? ok('Try another edit: still long takes, differs in ' + alt.ch.join(' + ')) : fail('another edit ' + JSON.stringify(alt));
  if (process.env.PLANS) { await b.close(); return; }
  const t0 = Date.now(), r = await page.evaluate(async () => {
    const V = TripEdit.V, seen = {}; let on = true; // how far each shot's video really played while it was on show
    (function look() { const p = V.player, v = p?.ready?.get(p.i)?.v; if (v && p.playing) { const q = seen[p.i] = seen[p.i] || [v.currentTime, 0]; q[1] = v.currentTime - q[0]; } if (on) requestAnimationFrame(look); })();
    await TripEdit.A.vExport(); on = false; const bl = V.out?.blob; if (!bl) return null;
    const u8 = new Uint8Array(await bl.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
    return { played: V.plan.shots.map((g, i) => g.still ? 1 : (seen[i]?.[1] || 0) / (g.dur * g.sp)), total: V.plan.total, beat: V.plan.beat, tpl: V.plan.tpl, notes: V.plan.notes, segs: V.plan.segs.map(g => ({ c: V.clips.findIndex(c => c.id === g.clip), in: g.in, d: g.dur, sp: g.sp, st: g.start, tr: g.tr, kf: g.kf, cv: g.cv, z: g.crop?.z })), type: bl.type, b64: btoa(s) };
  });
  if (!r) { fail('no export'); await b.close(); return; }
  const f = path.join(OUT, TPL + (r.type.includes('mp4') ? '.mp4' : '.webm')); fs.writeFileSync(f, Buffer.from(r.b64, 'base64'));
  for (const g of r.segs) console.log(`  ${g.st.toFixed(2)}  ${g.d.toFixed(2)}s  video ${g.c + 1} @${g.in.toFixed(1)}`, [g.tr, g.kf, g.cv, g.z > 1 && 'close-up', g.sp !== 1 && g.sp + 'x'].filter(Boolean).join(' '));
  const z = frozen(f), avg = r.total / r.segs.length; console.log(`${r.segs.length} shots, ${avg.toFixed(2)} s each; export took ${((Date.now() - t0) / 1000).toFixed(0)} s; repeated pictures ${(z.share * 100).toFixed(0)}%, longest ${z.worst.toFixed(2)} s`, r.notes);
  const stuck = r.played.filter(x => x < 0.6).length, LIVE = !!process.env.LIVE; stuck > (LIVE ? 4 : 0) /* in real time the first shots still teach the player how slow the phone is */ ? fail(`${stuck} (${r.played.map((x, i) => x < 0.6 ? i + 1 + ':' + x.toFixed(2) : '').filter(Boolean).join(' ')}) of ${r.played.length} shots stood still for a good part of their time`) : ok('every video plays through its shot');
  if (LIVE) console.log('(real time: repeats in the file depend on how fast this computer draws, so they are not checked)'); else z.share < 0.35 && z.worst < 0.2 ? ok('no frozen pictures in the file') : fail('frozen pictures in the file'); // slow motion repeats some pictures
  Math.abs(z.len - r.total) < (LIVE ? 1 : 0.3) ? ok(`file is ${z.len.toFixed(1)} s, as planned`) : fail(`file ${z.len} s, plan ${r.total} s`);
  loud(f) > -50 ? ok(`sound ${loud(f)} dB`) : fail('silent');
  avg > 2.5 ? ok('shots are long enough to see something happen') : fail('shots too short');
  r.segs.every(g => Math.abs(g.st / r.beat * 2 - Math.round(g.st / r.beat * 2)) < 0.02) ? ok('cuts on the beat') : fail('cuts off the beat');
  const rep = r.segs.some((a, i) => r.segs.some((c, j) => j > i && a.c === c.c && a.in < c.in + c.d * c.sp - 0.05 && a.in + a.d * a.sp > c.in + 0.05)); rep ? fail('a moment is shown twice') : ok('no moment shown twice');
  new Set(r.segs.map(g => g.c)).size === 4 ? ok('all 4 videos used') : fail('not every video used');
  errs.length ? fail('errors: ' + errs.join(' | ')) : ok('no page errors');
  await b.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
