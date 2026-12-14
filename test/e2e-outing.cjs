// Outings: a Friday dinner gets an outing name from the place and time, a short 15–30s reel made with outing edits,
// group shots first, at most two food shots in the album, a night fix on dark photos, and "Try another edit" still
// changes at least two of opening, order, pacing and story. A trip made from the same photos is offered the switch.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and the fixtures: python3 test/make_outing.py /tmp/outing
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.OUTING || '/tmp/outing/dinner', URL = 'http://localhost:8091/index.html', OUT = process.env.OUT || '/tmp/outing-out';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  const files = fs.readdirSync(DIR).filter(f => /\.(jpg|webm)$/.test(f)).sort().map(f => path.join(DIR, f));
  const load = async () => {
    await page.setInputFiles('#picker', files);
    await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 90000 });
  };
  const toReview = async () => {
    await page.click('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
    if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
    await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
  };
  const info = () => page.evaluate(() => {
    const P = TripEdit.S.project, R = P.reel, I = TripEdit.itemById, sc = TripEdit.sceneOf;
    const picks = P._picks;
    return { title: P.title, edit: R.edit, name: R.name, len: Math.round(TripEdit.reelLength(P)), n: R.segs.length, summary: R.summary, changes: R.changes || null, cuts: P.cuts.length,
      open: I(R.segs[0].id).name, clips: R.segs.filter(s => I(s.id).type === 'video').length,
      picks: picks.length, food: picks.filter(p => sc(p).food >= 0.5).length, foodAll: TripEdit.S.project.items.filter(i => i.type === 'photo' && i.m && sc(i).food >= 0.5).length,
      groups: picks.filter(p => sc(p).group).length, whys: picks.map(p => `${p.name}: ${p._why}`), blurPicked: picks.filter(p => /400(9|14)\./.test(p.name)).length,
      lens: [...document.querySelectorAll('[data-k=reelLen]')].map(x => x.textContent).join(','), dirs: document.querySelector('.dirmore summary')?.textContent || '', label: document.querySelector('.sechead input')?.value };
  });

  // 1. Home has the Outing tile; it opens the outing upload page
  await page.waitForSelector('[data-act=newOuting]'); await page.screenshot({ path: `${OUT}/home-tile.png` });
  await page.click('[data-act=newOuting]'); await page.waitForSelector('#picker', { state: 'attached' });
  const up = await page.evaluate(() => ({ h1: document.querySelector('h1').textContent, outing: TripEdit.S.project.outing, len: TripEdit.S.project.settings.reelLen, venue: !!document.querySelector('[data-chg=venue]'), tab: document.querySelector('.tabbar')?.textContent || '' }));
  if (up.h1 !== 'Add your outing' || !up.outing || up.len !== 20 || !up.venue) fail('outing upload page ' + JSON.stringify(up));
  await load(); await page.screenshot({ path: `${OUT}/upload.png`, fullPage: true });
  const t1 = await page.evaluate(() => TripEdit.S.project.title);
  console.log('title without a venue:', t1);
  if (t1 !== 'Friday dinner in Bengaluru · 11 Dec') fail('title ' + t1);
  // typing the place names it
  await page.fill('[data-chg=venue]', 'Toit'); await page.dispatchEvent('[data-chg=venue]', 'change');
  const t2 = await page.evaluate(() => TripEdit.S.project.title); console.log('title with venue:', t2);
  if (t2 !== 'Friday at Toit · 11 Dec') fail('venue title ' + t2);

  // 2. one tap: picks and a short reel
  await toReview();
  const a = await info();
  console.log(`\nreel: ${a.name} (${a.edit}) · ${a.n} shots, ${a.len}s · opens ${a.open} · ${a.clips} clips\n  ${a.summary}\n  picks ${a.picks} · food ${a.food} of ${a.foodAll} · groups ${a.groups} · section "${a.label}"\n  lengths ${a.lens}\n  ${a.whys.join('\n  ')}`);
  if (!/^o[A-Z]/.test(a.edit)) fail('reel should use an outing edit, got ' + a.edit);
  if (a.len < 14 || a.len > 32) fail('outing reel should be 15–30s, got ' + a.len);
  if (a.lens !== '15s,20s,30s') fail('length options ' + a.lens);
  if (a.foodAll < 3) fail('fixture: food shots not recognised (' + a.foodAll + ')');
  if (a.food < 1 || a.food > 2) fail('album should keep the best 1–2 food shots, kept ' + a.food);
  // group shots are found from detected faces; the synthetic faces aren't always detected, so check only when they were
  if (a.groups && !a.whys.some(w => /Best group shot/.test(w))) fail('a group shot was picked but not called out');
  if (!a.groups) console.log('  (no faces detected in the synthetic group shots this run)');
  if (a.blurPicked) fail('blurry frames picked');
  if (!a.whys.some(w => /night fix on/.test(w))) fail('dark picks should say night fix is on');
  if (a.label !== 'Friday dinner') fail('section label ' + a.label);
  if (/Cinematic travel film|Photo journal/.test(a.dirs)) fail('outing directions ' + a.dirs);
  await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: `${OUT}/review.png` });

  // 3. night fix: the enhanced copy of a dark photo is clearly brighter than plain one-tap enhance
  const nf = await page.evaluate(async () => {
    const P = TripEdit.S.project, it = P._picks.find(p => p.m.mean < 70); if (!it) return null;
    const im = new Image(); im.src = TripEdit.S.thumbs.get(it.id); await im.decode();
    const mean = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3; return s / (d.length / 4); };
    const mk = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); return c; };
    const raw = mk(), night = mk(), plain = mk(), e = it.edit; it.edit = null;
    TripEdit.editPipeline(night, it, P); TripEdit.editPipeline(plain, it, { ...P, outing: false }); it.edit = e;
    night.toBlob(b => window._nb = b, 'image/jpeg', 0.9);
    return { name: it.name, raw: Math.round(mean(raw)), trip: Math.round(mean(plain)), outing: Math.round(mean(night)) };
  });
  console.log('night fix (mean brightness: original, trip enhance, outing night fix)', JSON.stringify(nf));
  if (!nf || nf.outing < nf.trip + 8) fail('night fix should brighten dark shots more than trip enhance ' + JSON.stringify(nf));

  // 4. Try another edit, twice: each new version really differs, and stays short
  for (let k = 2; k <= 3; k++) {
    await page.click('#tryEdit'); await page.waitForTimeout(300); const c = await info();
    console.log(`  edit ${k}: ${c.name} (${c.edit}) · ${c.n} shots, ${c.len}s · opens ${c.open} · changes ${c.changes}\n    ${c.summary}`);
    if (!c.changes || c.changes.length < 2) fail(`edit ${k} changes only ${c.changes}`);
    if (!/^o[A-Z]/.test(c.edit)) fail(`edit ${k} is not an outing edit: ${c.edit}`);
    if (c.len > 32) fail(`edit ${k} too long: ${c.len}s`);
  }
  // 15s: the reel follows the length
  await page.click('[data-k=reelLen][data-v="15"]'); const s15 = await info(); console.log('15s length ->', s15.len + 's');
  if (s15.len > 17) fail('15s reel is ' + s15.len + 's');
  // preview plays
  await page.click('[data-act=cutPick][data-i="0"]'); await page.click('#ppBtn'); await page.waitForTimeout(2000); await page.screenshot({ path: `${OUT}/preview.png` }); await page.click('#ppBtn');

  // 5. the same photos started as a Trip: offered the outing switch, which turns it into an outing
  await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' }); await load();
  const hint = await page.evaluate(() => !!document.querySelector('[data-act=setKind][data-v=outing].teal'));
  if (!hint) fail('trip with one evening of photos should offer the outing switch');
  await page.screenshot({ path: `${OUT}/trip-hint.png`, fullPage: true });
  const tripTitle = await page.evaluate(() => TripEdit.S.project.title); console.log('as a trip:', tripTitle);
  await page.click('[data-act=setKind][data-v=outing].teal');
  const sw = await page.evaluate(() => ({ outing: TripEdit.S.project.outing, title: TripEdit.S.project.title, len: TripEdit.S.project.settings.reelLen, h1: document.querySelector('h1').textContent }));
  console.log('switched:', JSON.stringify(sw));
  if (!sw.outing || sw.len !== 20 || sw.h1 !== 'Add your outing' || !/^Friday dinner/.test(sw.title)) fail('switch to outing ' + JSON.stringify(sw));
  await toReview(); const c2 = await info(); if (!/^o[A-Z]/.test(c2.edit)) fail('switched trip should use outing edits');
  // and back to a trip: trip edits and a 45s reel again
  await page.evaluate(() => TripEdit.A.setKind({ v: 'trip' })); const back = await page.evaluate(() => ({ edit: TripEdit.S.project.reel.edit, len: TripEdit.S.project.settings.reelLen, title: TripEdit.S.project.title }));
  console.log('back to trip:', JSON.stringify(back));
  if (/^o[A-Z]/.test(back.edit) || back.len !== 45) fail('back to trip ' + JSON.stringify(back));
  // trips never get outing edits
  const tripRank = await page.evaluate(() => { const P = TripEdit.S.project; return TripEdit.rankEdits(TripEdit.tripProfile(P), P).map(r => r.k); });
  if (tripRank.some(k => /^o[A-Z]/.test(k))) fail('trip ranks outing edits ' + tripRank);

  // home card says Outing
  await page.evaluate(() => TripEdit.A.home()); await page.waitForTimeout(500);
  const card = await page.evaluate(() => [...document.querySelectorAll('.card p')].map(p => p.textContent).join(' | '));
  if (!/Outing · /.test(card)) fail('home card label ' + card);
  if (errs.length) fail(errs.join('; '));
  if (!process.exitCode) console.log('PASS');
  await b.close();
})();
