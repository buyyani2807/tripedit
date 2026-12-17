// Split screen trip reel: a live map on one half follows the trip while the photos change on the other.
// Checks the setting, that the map intro and hops make way for it, that the map moves to each new place as the photos
// do, and saves stills (map left in 9:16, map on top in 9:16, side by side in 16:9) to OUT.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and fixtures: python3 test/make_story.py /tmp/story
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.STORY || '/tmp/story', URL = 'http://localhost:8091/index.html', OUT = process.env.OUT || '/tmp/split-out';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; }, ok = m => console.log('ok   ' + m);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  const files = fs.readdirSync(path.join(DIR, 'mountain')).filter(f => /\.(jpg|webm)$/.test(f)).sort().map(f => path.join(DIR, 'mountain', f));
  await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
  await page.setInputFiles('#picker', files);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 90000 });
  await page.click('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
  if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
  await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
  // a road trip through three places, one per day
  await page.evaluate(() => {
    const P = TripEdit.S.project, at = [[32.24, 77.19], [31.1, 77.17], [30.09, 78.27]];
    P.items.forEach((i, n) => { const d = Math.max(0, P._days.findIndex(x => x.key === i._day)), q = at[Math.min(2, d)]; i.lat = q[0] + (n % 3) * 0.09; i.lon = q[1] + (n % 2) * 0.08; }); // spots up to ~15 km apart in each place
    TripEdit.regroup(P); TripEdit.curate(P); TripEdit.A.regen();
  });
  const route = await page.evaluate(() => (TripEdit.mapRoute(TripEdit.S.project) || []).map(r => r.name));
  console.log('route', route.join(' → '));
  if (route.length < 2) { fail('need 2+ places for the split screen'); await b.close(); return; }

  // the setting
  const btns = await page.$$eval('[data-act=mapSplit]', a => a.map(x => x.textContent));
  if (btns.length !== 3) fail('split screen buttons missing: ' + btns); else ok('split screen setting shown: ' + btns.join(' | '));
  await page.click('[data-act=mapSplit][data-v=side]');
  let st = await page.evaluate(() => { const P = TripEdit.S.project, p = new TripEdit.ReelPlayer(document.createElement('canvas'), P, {}); return { set: P.settings.split, on: TripEdit.splitOf(P), intro: TripEdit.mapIntroOn(P), maps: p.tl.filter(s => s.map).length, mt: TripEdit.mapTime(P), marks: p.split?.marks?.length || 0, segs: P.reel.segs.length, tl: p.tl.length, hint: document.querySelector('.splitset')?.textContent || '' }; });
  console.log(JSON.stringify(st));
  if (st.on !== 'side') fail('split not on'); else ok('split screen on (map left)');
  if (st.intro || st.maps || st.mt) fail('map intro / hops should make way for the split map'); else ok('no separate map intro or hops while split');
  if (st.marks !== st.segs) fail("one map spot per shot"); else ok(`map has a spot for each of ${st.marks} shots`);
  if (st.tl !== st.segs) fail('timeline should hold only the shots');
  await page.evaluate(() => document.querySelector('.splitset').scrollIntoView({ block: 'center' })); await page.screenshot({ path: `${OUT}/setting.png` });

  // stills: frames of the player at chosen times, with the stop the map is on
  const stills = (w, h, tag) => page.evaluate(async ({ w, h }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const p = new TripEdit.ReelPlayer(c, TripEdit.S.project, { ty: h > w ? 0.78 : 0.86 });
    TripEdit.splitPrep(p.split); const hops = p.split.moves.filter(v => v.hop), h1 = hops[0], h2 = hops[hops.length - 1];
    const times = [0.25, 1.9, (h1.t0 + h1.t1) / 2, h1.t1 + 0.6, h2.t1 + 1, p.total - 0.5], out = [];
    for (const t of times) {
      let i = p.tl.findIndex(s => t < s.start + s.dur); if (i < 0) i = p.tl.length - 1;
      await p.seg(i); if (i) await p.seg(i - 1); p.cur = i; p.frameAt(t);
      const st = TripEdit.splitState(p.split, t, p.total), sh = TripEdit.S.project.items.find(x => x.id === p.tl[i].id);
      out.push({ url: c.toDataURL('image/jpeg', 0.85), t: +t.toFixed(2), stop: p.split.route[st.s].name, shotAt: (p.split.route.find(r => r.ids.includes(sh?._dest)) || {}).name, e: st.mv ? +st.e.toFixed(2) : 1 });
    }
    p.cleanup(); return out;
  }, { w, h });
  for (const [w, h, mode, tag] of [[540, 960, 'side', 'tall-side'], [540, 960, 'stack', 'tall-stack'], [960, 540, 'side', 'wide-side']]) {
    await page.evaluate(v => { TripEdit.S.project.settings.split = v; }, mode);
    const r = await stills(w, h, tag);
    r.forEach((f, k) => fs.writeFileSync(`${OUT}/${tag}-${k}.jpg`, Buffer.from(f.url.split(',')[1], 'base64')));
    console.log(tag, JSON.stringify(r.map(f => [f.t, f.stop, f.shotAt, f.e])));
    // once the map has arrived (not mid-travel), it names the place the photo on the other half was taken
    const off = r.filter(f => f.e >= 1 && f.shotAt && f.stop !== f.shotAt);
    if (off.length) fail(`${tag}: map at ${off[0].stop} but the photo is from ${off[0].shotAt}`); else ok(`${tag}: map follows the photos`);
  }
  // at every cut, the map is on the spot of the shot on screen: the shot's own GPS to ~2 km, arriving exactly as it starts
  const sync = await page.evaluate(() => {
    const P = TripEdit.S.project, c = document.createElement('canvas'); c.width = 540; c.height = 960; P.settings.split = 'side';
    const p = new TripEdit.ReelPlayer(c, P, {}), sp = p.split; TripEdit.splitPrep(sp); const bad = [], moves = sp.moves.length;
    p.tl.forEach((g, k) => {
      const it = P.items.find(x => x.id === g.id), m = sp.marks[k], st = TripEdit.splitState(sp, g.start + 0.02, p.total);
      if (st.i !== k || st.mv) bad.push(`shot ${k}: map on shot ${st.i}${st.mv ? ' still moving' : ''}`);
      if (it.lat != null && m.ll && (Math.abs(m.ll[0] - it.lat) > 0.011 || Math.abs(m.ll[1] - it.lon) > 0.011)) bad.push(`shot ${k}: spot ${m.ll} vs photo ${it.lat.toFixed(3)},${it.lon.toFixed(3)}`);
      if (k) { const pre = TripEdit.splitState(sp, g.start - 0.02, p.total); if (pre.i !== k - 1) bad.push(`shot ${k}: before the cut the card already shows the next place`); }
    });
    p.cleanup(); return { bad, moves, spots: new Set(sp.marks.map(m => String(m.ll))).size };
  });
  if (sync.bad.length) fail('map out of step: ' + sync.bad.slice(0, 4).join(' | ')); else ok(`map on each shot's own spot at every cut (${sync.spots} spots, ${sync.moves} moves)`);
  // the preview plays without errors for a moment
  await page.evaluate(() => TripEdit.A.mapSplit({ v: 'side' }));
  await page.click('#ppBtn'); await page.waitForTimeout(2500); await page.evaluate(() => document.querySelector('#pv').scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${OUT}/preview.png` }); await page.click('#ppBtn');
  // turning it off brings the map intro back
  await page.click('[data-act=mapSplit][data-v=""]');
  st = await page.evaluate(() => ({ on: TripEdit.splitOf(TripEdit.S.project), intro: TripEdit.mapIntroOn(TripEdit.S.project) }));
  if (st.on || !st.intro) fail('off should bring back the map intro'); else ok('split off: map intro back');
  if (errs.length) fail('page errors: ' + errs.slice(0, 3).join(' | ')); else ok('no page errors');
  await b.close();
})();
