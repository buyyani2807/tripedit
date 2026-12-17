// Smart video for Trip highlights: trip stops the person adds or fixes when photos have no location, the animated map
// between stops, pacing matched to each shot's mood, light & colour strength, steadying shaky clips, faces kept in
// frame by pans. Portrait and landscape stills of the map go to OUT.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and fixtures:
//   python3 test/make_story.py /tmp/story && python3 test/make_smart.py /tmp/smart
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.STORY || '/tmp/story', SM = process.env.SMART || '/tmp/smart', URL = 'http://localhost:8091/index.html', OUT = process.env.OUT || '/tmp/smart-out';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; }, ok = m => console.log('ok   ' + m);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  const load = async files => {
    await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
    await page.setInputFiles('#picker', files);
    await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 90000 });
    await page.click('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
    if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
    await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
  };
  const album = a => fs.readdirSync(path.join(DIR, a)).filter(f => /\.(jpg|webm)$/.test(f)).sort().map(f => path.join(DIR, a, f));
  // frames of the player drawn at chosen times, without playing in real time
  const frames = async (w, h, pick, file) => page.evaluate(async ({ w, h, pick, file }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const p = new TripEdit.ReelPlayer(c, TripEdit.S.project, { ty: h > w ? 0.78 : 0.86 });
    const i = p.tl.findIndex(s => s.hop), seg = p.tl[i], out = [];
    if (i < 0) return { none: true };
    await p.seg(i); p.cur = i;
    for (const f of pick) { p.frameAt(seg.start + seg.dur * f); out.push(c.toDataURL('image/jpeg', 0.85)); }
    p.cleanup(); return { out, hop: seg.hop, names: p.tl[0].map.map(r => r.name) };
  }, { w, h, pick, file });
  const save = (r, tag) => (r.out || []).forEach((u, k) => fs.writeFileSync(`${OUT}/${tag}-${k}.jpg`, Buffer.from(u.split(',')[1], 'base64')));

  /* ---- 1. a road trip with a day that has no location ---- */
  await load(album('mountain'));
  await page.evaluate(() => {
    const P = TripEdit.S.project, at = [[32.24, 77.19], [31.1, 77.17], null];
    P.items.forEach(i => { const d = P._days.findIndex(x => x.key === i._day), q = at[Math.min(2, d)]; if (q) { i.lat = q[0] + (i.lat - 32.3) * 0.05; i.lon = q[1]; } else { i.lat = null; i.lon = null; } });
    TripEdit.regroup(P); TripEdit.curate(P); TripEdit.A.regen();
  });
  let st = await page.evaluate(() => { const P = TripEdit.S.project; return { dests: P._dests.map(d => d.name), route: (TripEdit.mapRoute(P) || []).map(r => r.name), panel: !!document.querySelector('#stopsDet'), miss: [...document.querySelectorAll('#stopsDet [data-act=stopAdd][data-day]')].length }; });
  console.log('before', JSON.stringify(st));
  if (!st.panel) fail('Trip stops panel missing'); if (st.miss !== 1) fail('one day should be listed with no location');
  // add the missing stop through the panel
  await page.evaluate(() => { document.querySelector('#stopsDet').open = true; });
  await page.click('#stopsDet [data-act=stopAdd][data-day]'); await page.fill('#stIn', 'rishikesh');
  const hint = await page.textContent('#stHint'); if (!/Rishikesh/.test(hint)) fail('place hint should name Rishikesh: ' + hint);
  await page.screenshot({ path: `${OUT}/add-stop.png` });
  await page.click('#dlgOk');
  st = await page.evaluate(() => { const P = TripEdit.S.project, r = TripEdit.mapRoute(P); return { route: r.map(x => [x.name, x.lat, x.lon, x.approx]), hops: TripEdit.mapHops(P), title: P.title, open: document.querySelector('#stopsDet').open }; });
  console.log('after add', JSON.stringify(st));
  if (st.route.length !== 3 || st.route[2][0] !== 'Rishikesh' || st.route[2][3]) fail('Rishikesh should be the 3rd stop, at its real spot'); else ok('stop added for a day with no location');
  if (!st.hops.length) fail('map should hop between stops'); else ok(`${st.hops.length} map hops`);
  await page.evaluate(() => { document.querySelector('#stopsDet').scrollIntoView(); }); await page.screenshot({ path: `${OUT}/stops-panel.png` });
  // hops in the player, portrait and landscape
  let fr = await frames(540, 960, [0.15, 0.55, 0.95]); save(fr, 'hop-tall'); if (fr.none) fail('player has no hop');
  fr = await frames(960, 540, [0.15, 0.55, 0.95]); save(fr, 'hop-wide'); console.log('hop', JSON.stringify(fr.hop), fr.names);
  const tl = await page.evaluate(() => { const p = new TripEdit.ReelPlayer(document.createElement('canvas'), TripEdit.S.project, {}); const r = p.tl.map(s => s.map ? (s.hop ? 'H' : 'M') : 's').join(''); const ks = p.tl.filter(s => !s.map).map(s => s.k); return { r, ks, n: TripEdit.S.project.reel.segs.length, len: TripEdit.mapTime(TripEdit.S.project) }; });
  console.log('timeline', tl.r);
  if (tl.ks.join() !== [...Array(tl.n).keys()].join()) fail('shot indexes should survive the hops');
  // the panel's length includes the map
  if (!(await page.textContent('.reelcol h2')).includes(`${Math.round(tl.len)}s map`)) fail('reel length should include the map time');
  // switching hops off leaves only the intro
  await page.evaluate(() => { const el = document.querySelector('[data-chg=mapHops]'); el.click(); });
  const off = await page.evaluate(() => new TripEdit.ReelPlayer(document.createElement('canvas'), TripEdit.S.project, {}).tl.filter(s => s.hop).length);
  if (off) fail('hops should go when switched off'); else ok('map hops toggle');
  await page.evaluate(() => { TripEdit.S.project.settings.mapHops = true; });

  /* ---- 2. a stop that isn't on the built-in list, a moved stop, a hidden stop ---- */
  await page.evaluate(() => { const P = TripEdit.S.project; document.querySelector(`[data-act=stopEdit][data-id="${P.stopsU[0].id}"]`).click(); });
  await page.fill('#stIn', 'Nani’s village'); await page.click('#dlgOk');
  st = await page.evaluate(() => { const P = TripEdit.S.project, r = TripEdit.mapRoute(P); return { route: r.map(x => [x.name, x.approx]) }; });
  console.log('unknown', JSON.stringify(st));
  if (!st.route.some(r => r[0] === 'Nani’s village' && r[1])) fail('an unlisted place should be an approximate stop'); else ok('unlisted place drawn between its neighbours');
  fr = await frames(540, 960, [0.95]); save(fr, 'hop-approx');
  await page.evaluate(() => { const P = TripEdit.S.project, d = P._dests.find(x => !x.user); document.querySelector(`[data-act=stopEdit][data-id="${d.id}"]`).click(); });
  await page.fill('#stIn', 'Kasol'); await page.click('#dlgOk');
  st = await page.evaluate(() => { const P = TripEdit.S.project; return { fix: P.stopFix, route: TripEdit.mapRoute(P).map(x => [x.name, x.lat, x.lon]) }; });
  if (!st.route.some(r => r[0] === 'Kasol' && r[1] === 32 && r[2] === 77.3)) fail('stop should move to Kasol: ' + JSON.stringify(st)); else ok('stop moved');
  await page.evaluate(() => { const P = TripEdit.S.project, d = P._dests.find(x => !x.user); document.querySelector(`[data-act=stopOff][data-id="${d.id}"]`).click(); });
  st = await page.evaluate(() => TripEdit.mapRoute(TripEdit.S.project).map(x => x.name));
  if (st.includes('Kasol')) fail('hidden stop still on the map'); else ok('stop hidden from the map');

  /* ---- 3. pacing by mood ---- */
  const md = await page.evaluate(() => {
    const P = TripEdit.S.project, segs = P.reel.segs, it = id => TripEdit.S.project.items.find(i => i.id === id);
    const moods = segs.map(g => g.mood || ''), on = segs.map(g => g.dur), trs = segs.map(g => g.tr);
    P.settings.moodPace = false; const r0 = TripEdit.remakeReel ? (TripEdit.remakeReel(P), P.reel) : null; const offD = P.reel.segs.map(g => g.dur);
    P.settings.moodPace = true; TripEdit.remakeReel(P);
    const all = P.items.filter(i => i.m).map(i => TripEdit.moodOf(i));
    return { moods, on, trs, offD, all: all.reduce((o, m) => (o[m || 'even'] = (o[m || 'even'] || 0) + 1, o), {}), sum: P.reel.summary };
  });
  console.log('moods', JSON.stringify(md));
  const calmI = md.moods.map((m, k) => m && m !== 'lively' ? k : -1).filter(k => k > 0);
  if (!calmI.length) fail('the mountain trip should have scenic shots');
  if (calmI.some(k => !['fade', 'dip', 'dipw'].includes(md.trs[k]))) fail('scenic shots should come in with soft transitions');
  if (!/slows for|speeds up/.test(md.sum)) fail('summary should mention the pacing'); else ok('pacing follows mood: ' + md.sum);
  // a city trip has lively moments
  await load(album('city'));
  const cm = await page.evaluate(() => { const P = TripEdit.S.project; return { moods: P.reel.segs.map(g => g.mood || ''), durs: P.reel.segs.map(g => g.dur), trs: P.reel.segs.map(g => g.tr), all: P.items.filter(i => i.m).map(i => TripEdit.moodOf(i)) }; });
  console.log('city moods', JSON.stringify(cm.all));
  const live = cm.moods.map((m, k) => m === 'lively' ? k : -1).filter(k => k > 0);
  if (!live.length) fail('the city trip should have lively shots'); else if (live.some(k => ['fade', 'dip', 'dipw'].includes(cm.trs[k]))) fail('lively shots should cut quickly'); else ok('lively shots cut quickly');
  await page.evaluate(() => { document.querySelector('#tlDet').open = true; document.querySelector('#tlDet').scrollIntoView(); }); await page.screenshot({ path: `${OUT}/timeline-moods.png` });

  /* ---- 4. light & colour strength ---- */
  await page.evaluate(() => { document.querySelector('#smartDet').open = true; });
  await page.click('#smartDet [data-act=enhAmt][data-v="0.6"]');
  const en = await page.evaluate(() => { const P = TripEdit.S.project, it = P.items.find(i => i.m), a = TripEdit.enhParams ? null : null; return { amt: P.settings.enhAmt, on: P.settings.enhance, pressed: document.querySelector('#smartDet [data-act=enhAmt][aria-pressed=true]').dataset.v }; });
  if (en.amt !== 0.6 || en.pressed !== '0.6') fail('Subtle should be chosen: ' + JSON.stringify(en)); else ok('light & colour strength');
  await page.click('#smartDet [data-act=enhAmt][data-v="0"]');
  if (await page.evaluate(() => TripEdit.S.project.settings.enhance)) fail('Off should switch enhance off');
  await page.click('#smartDet [data-act=enhAmt][data-v="1"]');
  await page.evaluate(() => document.querySelector('#smartDet').scrollIntoView()); await page.screenshot({ path: `${OUT}/smart-panel.png` });

  /* ---- 5. steadying a shaky clip ---- */
  await load([path.join(SM, 'VID_shaky.webm'), path.join(SM, 'VID_steady.webm'), ...album('city').slice(0, 4)]);
  await page.waitForFunction(() => { const P = TripEdit.S.project; return !TripEdit.S.stabRun?.busy && P.items.filter(i => i.type === 'video').every(i => i.stab); }, null, { timeout: 120000 });
  const sb = await page.evaluate(() => TripEdit.S.project.items.filter(i => i.type === 'video').map(i => ({ name: i.name, st: i.stab, use: TripEdit.S.project.reel.segs.some(g => g.id === i.id) })));
  const sh = sb.find(x => /shaky/.test(x.name)), sd = sb.find(x => /steady/.test(x.name));
  console.log('shake', sh.st.shake, 'steady', sd.st.shake, 'zoom', sh.st.z, 'window', sh.st.t0, sh.st.t1);
  if (!(sh.st.shake >= 0.0035)) fail('shaky clip should be found shaky'); if (!(sd.st.shake < 0.0035)) fail('steady clip should be left alone');
  // the offsets should undo the known shake: compare with the fixture's own camera path (30 fps, 960 px wide)
  const j = n => 16 * Math.sin(n * 0.55) + 8 * Math.sin(n * 1.1 + 1), N = sh.st.dx.length;
  const frameAt = t => { let n = Math.floor(t * 30) + 1; while (Math.round(n * 1000 / 30) / 1000 > t + 1e-9) n--; return n; }; // webm frame times are whole milliseconds
  const raw = [...Array(N).keys()].map(k => -j(frameAt(sh.st.t0 + k / 12)) / 960), rd = raw.map((v, k) => v - (raw[k - 1] ?? v)), dd = sh.st.dx.map(v => v / 1e4);
  const fixd = raw.map((v, k) => v - dd[k]), fd = fixd.map((v, k) => v - (fixd[k - 1] ?? v)), rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);
  console.log('frame-to-frame jump before', rms(rd).toFixed(5), 'after', rms(fd).toFixed(5));
  if (!(rms(fd) < rms(rd) * 0.45)) fail('steadying should take out most of the shake'); else ok(`shake cut to ${Math.round(rms(fd) / rms(rd) * 100)}% of the original jumps`);
  const chip = await page.evaluate(() => { document.querySelector('#smartDet').open = true; return document.querySelector('#stabTxt')?.textContent; });
  console.log('status', chip); if (!/1 clip steadied/.test(chip || '')) fail('panel should say 1 clip steadied');
  // the reel actually plays the steadied window
  const used = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 540; c.height = 960; const p = new TripEdit.ReelPlayer(c, TripEdit.S.project, { noMap: true }); const out = []; for (let i = 0; i < p.tl.length; i++) { const r = await p.seg(i); if (r?.kind === 'video') out.push(!!r.stab); } p.cleanup(); return out; });
  if (!used.includes(true)) fail('player should use the steadying'); else ok('player steadies the shaky clip');

  /* ---- 6. a pan keeps the face in frame ---- */
  await load([path.join(SM, 'pano.jpg'), ...album('city').slice(0, 3)]);
  const pan = await page.evaluate(async () => {
    const P = TripEdit.S.project, it = P.items.find(i => /pano/.test(i.name)), keep = P.reel; delete it.crop;
    const count = async (withFace) => {
      it.fa = withFace ? { v: 99, f: [{ x: 150 / 2400, y: 300 / 2400, w: 140 / 2400, h: 160 / 2400, s: 0.95, lm: true }] } : null;
      P.reel = { segs: [{ id: it.id, dur: 4, mv: 'panR', tr: 'cut' }], titleAt: 0 }; P.settings.titles = false;
      const c = document.createElement('canvas'); c.width = 540; c.height = 960; const p = new TripEdit.ReelPlayer(c, P, { noMap: true }); await p.seg(0); p.cur = 0;
      const mag = t => { p.frameAt(t); const d = c.getContext('2d').getImageData(0, 0, 540, 960).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] > 200 && d[i + 1] < 80 && d[i + 2] > 200) n++; return n; };
      const r = [mag(0.6), mag(3.3)]; p.cleanup(); return r;
    };
    const a = await count(true), b0 = await count(false); P.reel = keep; P.settings.titles = true; return { face: a, none: b0 };
  });
  console.log('face pixels at start/end of pan', JSON.stringify(pan));
  if (!(pan.face[0] > 50 && pan.face[1] > 50)) fail('the face should stay in frame through the pan'); else ok('pan keeps the face in frame');
  if (pan.none[1] > 0) console.log('note: without the face the pan still showed it (fixture too narrow)');

  if (errs.length) { console.log('page errors:', errs.slice(0, 5)); fail('page errors'); }
  console.log(process.exitCode ? 'SOME FAILED' : 'ALL PASS'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
