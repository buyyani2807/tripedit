// Trip reel extras: the animated trip map intro, trend templates on Trip highlights, and a recorded voice-over with the
// music dipping under it. Uses the mountain album (several places) and the mixed album (clips).
// Needs the 8091 server (python3 -m http.server 8091 -d public) and the fixtures: python3 test/make_story.py /tmp/story
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.STORY || '/tmp/story', URL = 'http://localhost:8091/index.html', OUT = process.env.OUT || '/tmp/extras-out';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['microphone'] }), page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  const load = async album => {
    await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
    const files = fs.readdirSync(path.join(DIR, album)).filter(f => /\.(jpg|webm)$/.test(f)).sort().map(f => path.join(DIR, album, f));
    await page.setInputFiles('#picker', files);
    await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 90000 });
    await page.click('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
    if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
    await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
  };
  // a still of the preview canvas at about `at` seconds into the reel
  const still = async (at, file) => { await page.click('#ppBtn'); await page.waitForTimeout(at * 1000); const u = await page.evaluate(() => document.querySelector('#pv').toDataURL('image/jpeg', 0.85)); fs.writeFileSync(file, Buffer.from(u.split(',')[1], 'base64')); await page.click('#ppBtn'); };

  /* ---- 1. trip map intro ---- */
  await load('mountain');
  // a road trip: day 1 Manali, day 2 Kasol, day 3 Shimla (the fixture's photos are all near Manali)
  await page.evaluate(() => { const P = TripEdit.S.project, at = [[32.24, 77.19], [31.99, 77.32], [31.1, 77.17]]; P.items.forEach(i => { const d = TripEdit.S.project._days.findIndex(x => x.key === i._day), q = at[Math.min(2, d)]; i.lat = q[0] + (i.lat - 32.3) * 0.1; i.lon = q[1]; }); TripEdit.regroup(P); TripEdit.curate(P); TripEdit.A.regen(); });
  const m = await page.evaluate(() => { const P = TripEdit.S.project, r = TripEdit.mapRoute(P); return { route: r, on: TripEdit.mapIntroOn(P), html: !!document.querySelector('[data-chg=mapIntro]'), dests: P._dests.map(d => [d.name, d.lat, d.lon]) }; });
  console.log('route', JSON.stringify(m.route), 'on', m.on);
  if (!m.route || m.route.length < 2) fail('mountain trip should have a route of 2+ places');
  if (!m.on || !m.html) fail('map intro should be on by default with a toggle');
  if (m.route?.some(r => Math.round(r.lat * 10) !== r.lat * 10)) fail('map stops must be rounded to 0.1°');
  const tl = await page.evaluate(() => { const p = new TripEdit.ReelPlayer(document.createElement('canvas'), TripEdit.S.project, {}); return { first: !!p.tl[0].map, off: p.off, n: p.tl.length, dur: p.tl[0].dur }; });
  if (!tl.first || tl.off !== 1) fail('player should start with the map'); console.log('map seg', JSON.stringify(tl));
  await page.evaluate(() => scrollTo(0, 0));
  await still(0.6, `${OUT}/map-0.6s.jpg`); await still(2.2, `${OUT}/map-2.2s.jpg`); await still(tl.dur - 0.3, `${OUT}/map-end.jpg`);
  // switching it off removes it
  await page.evaluate(() => { const el = document.querySelector('[data-chg=mapIntro]'); el.click(); });
  const off = await page.evaluate(() => ({ s: TripEdit.S.project.settings.mapIntro, first: !!new TripEdit.ReelPlayer(document.createElement('canvas'), TripEdit.S.project, {}).tl[0].map }));
  if (off.s !== false || off.first) fail('map toggle should turn it off'); await page.evaluate(() => { document.querySelector('[data-chg=mapIntro]').click(); });

  /* ---- 2. templates on Trip highlights ---- */
  await page.evaluate(() => { document.querySelector('#ttmore').open = true; document.querySelector('#ttmore').scrollIntoView(); });
  const cards = await page.$$eval('#ttmore [data-act=tripTpl]', l => l.map(x => x.dataset.id)); console.log('template cards', cards.join(', '));
  if (cards.length < 3) fail('template picker should list this week’s templates');
  await page.screenshot({ path: `${OUT}/templates-picker.png` });
  for (const id of ['beat-drop', 'pov']) {
    await page.evaluate(id => TripEdit.A.tripTpl({ id }), id); await page.waitForTimeout(200);
    const r = await page.evaluate(() => { const P = TripEdit.S.project, R = P.reel; return { tpl: R.tpl, name: R.name, n: R.segs.length, len: Math.round(TripEdit.reelLength(P)), trs: [...new Set(R.segs.map(s => s.tr))].join(','), fx: [...new Set(R.segs.map(s => s.fx).filter(Boolean))].join(','), caps: R.segs.filter(s => s.cap).map(s => s.cap.t), hook: R.hook, music: P.settings.style, look: R.look, cuts: P.cuts.length, durs: R.segs.slice(0, 12).map(s => s.dur).join(' ') }; });
    console.log(`template ${id}: ${JSON.stringify(r)}`);
    if (r.tpl !== id) fail(`${id}: cut should carry the template`);
    if (r.len < 14) fail(`${id}: reel too short (${r.len}s)`);
    if (id === 'beat-drop' && Math.min(...r.durs.split(' ').map(Number)) > 0.5) fail('beat-drop: should keep its quick cuts');
    if (id === 'beat-drop' && (r.music !== 'dropit' || !/flash/.test(r.trs))) fail('beat-drop: should use its track and flash cuts');
    if (id === 'pov' && !/POV/.test(r.hook)) fail('pov: hook text missing');
  }
  // replanning keeps the template
  const kept = await page.evaluate(() => { const P = TripEdit.S.project; TripEdit.S.project.reelStale = true; TripEdit.remakeReel(P); return P.reel.tpl; });
  if (kept !== 'pov') fail('remake should keep the template, got ' + kept);
  await page.evaluate(() => scrollTo(0, 0)); await still(1.4, `${OUT}/template-pov.jpg`);
  await page.evaluate(() => TripEdit.A.tripTpl({ id: 'beat-drop' })); await page.evaluate(() => scrollTo(0, 0)); await still(tl.dur + 8.4, `${OUT}/template-beatdrop.jpg`);
  await page.screenshot({ path: `${OUT}/review-top.png` });

  /* ---- 3. voice-over ---- */
  await load('mixed');
  await page.evaluate(() => { document.querySelector('#voCard').open = true; document.querySelector('#voCard').scrollIntoView(); });
  await page.screenshot({ path: `${OUT}/vo-empty.png` });
  await page.click('[data-act=voRec]'); await page.waitForTimeout(3600);
  await page.evaluate(() => document.querySelector('#voCard').scrollIntoView()); await page.screenshot({ path: `${OUT}/vo-recording.png` });
  await page.waitForTimeout(4000); await page.click('[data-act=voStop]');
  await page.waitForFunction(() => TripEdit.S.project.reel.vo || !TripEdit.S.voRec, null, { timeout: 15000 }); await page.waitForTimeout(500);
  const vo = await page.evaluate(() => TripEdit.S.project.reel.vo); console.log('vo', JSON.stringify(vo));
  if (!vo || vo.d < 3 || !vo.r?.length) fail('voice-over should be saved with speech regions');
  await page.evaluate(() => { document.querySelector('#voCard').open = true; document.querySelector('#voCard').scrollIntoView(); }); await page.screenshot({ path: `${OUT}/vo-saved.png` });
  // playback: voice decoded, music bus dips while it speaks
  const pb = await page.evaluate(async () => {
    const P = TripEdit.S.project, pl = new TripEdit.ReelPlayer(document.querySelector('#pv'), P, {}); const run = pl.play(); const gains = [];
    for (let k = 0; k < 100 && !pl.playing; k++) await new Promise(r => setTimeout(r, 100));
    for (let k = 0; k < 20; k++) { await new Promise(r => setTimeout(r, 150)); if (pl.bus) gains.push(+pl.bus.gain.value.toFixed(2)); }
    const r = { buf: !!pl.voBuf, gains }; pl.stop(); return r;
  });
  console.log('playback', JSON.stringify(pb));
  if (!pb.buf) fail('voice-over should play'); if (!pb.gains.some(g => g < 0.5)) fail('music should dip under the voice');
  // a version made after keeps its own (no) voice-over; the recorded one stays with its version
  const sep = await page.evaluate(() => { const P = TripEdit.S.project, before = P.reel; TripEdit.A.tryEdit(); const r = { newHas: !!P.reel.vo, oldHas: !!before.vo }; TripEdit.A.cutPick({ i: 0 }); return r; });
  if (sep.newHas || !sep.oldHas) fail('voice-over belongs to its version ' + JSON.stringify(sep));
  // a short export with the voice-over: the video must have sound
  const ex = await page.evaluate(async () => {
    const P = TripEdit.S.project, c = document.createElement('canvas'); c.width = 360; c.height = 640; P.settings.reelLen = 30;
    const pl = new TripEdit.ReelPlayer(c, P, { maxLen: 6, vbr: 1.5e6 }); const blob = await pl.play({ record: true });
    const ab = await new OfflineAudioContext(1, 16000, 16000).decodeAudioData(await blob.arrayBuffer()).catch(e => null); let e = 0; if (ab) { const d = ab.getChannelData(0); for (let i = 0; i < d.length; i++) e += d[i] * d[i]; }
    return { size: blob.size, type: blob.type, audio: !!ab, rms: ab ? Math.sqrt(e / ab.length) : 0 };
  });
  console.log('export', JSON.stringify(ex)); if (!ex.size || !ex.audio || ex.rms < 0.001) fail('export should carry sound');
  if (errs.length) fail('page errors: ' + errs.join(' | '));
  console.log(process.exitCode ? 'SOME CHECKS FAILED' : 'ALL PASS');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
