// Story-driven reel edits: a beach holiday, a mountain hike and a city weekend must get different openings, pacing and
// structure; "Try another edit" must change at least two of opening, shot order, pacing and story; a photo-only album
// still makes a full reel; a mixed album uses its lively clips; the chosen edit previews and exports.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and the fixtures: python3 test/make_story.py /tmp/story
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.STORY || '/tmp/story', URL = 'http://localhost:8091/index.html';
const OUT = process.env.OUT || '/tmp/story-out', EXPORT = process.env.EXPORT !== '0';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, acceptDownloads: true });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  const reelInfo = () => page.evaluate(() => {
    const P = TripEdit.S.project, R = P.reel, I = TripEdit.itemById;
    return { edit: R.edit, name: R.name, story: R.story, pace: R.pace, avg: R.avg, open: I(R.segs[0].id).name, titleAt: R.titleAt, n: R.segs.length, len: Math.round(TripEdit.reelLength(P)), summary: R.summary, music: P.settings.style,
      order: R.segs.map(s => I(s.id).name), trs: [...new Set(R.segs.map(s => s.tr))].join(','), mvs: [...new Set(R.segs.map(s => s.mv))].join(','), caps: R.segs.filter(s => s.cap).length,
      clips: R.segs.filter(s => I(s.id).type === 'video').map(s => I(s.id).name), profile: R.profile, title: P.title, places: P._dests.map(d => d.name), changes: R.changes || null, cuts: P.cuts.length };
  });
  const firsts = {};
  for (const album of ['beach', 'mountain', 'city', 'mixed']) {
    await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
    const files = fs.readdirSync(path.join(DIR, album)).filter(f => /\.(jpg|webm)$/.test(f)).sort().map(f => path.join(DIR, album, f));
    await page.setInputFiles('#picker', files);
    await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 90000 });
    await page.click('#createBtn');
    await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
    if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
    await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
    const a = await reelInfo(); firsts[album] = a;
    console.log(`\n${album}: ${a.name} (${a.edit}) · ${a.n} shots, ${a.len}s, avg ${a.avg}s · opens ${a.open} · music ${a.music} · tr ${a.trs} · mv ${a.mvs} · captions ${a.caps}\n  ${a.summary}\n  profile ${JSON.stringify(a.profile)}`);
    console.log(`  title "${a.title}" · places ${a.places.join(' → ')}`);
    const wantTitle = { beach: /^North Goa (weekend|trip) · Nov 2026$/, mountain: /^(Himachal|Manali)/, city: /^Mumbai/, mixed: /^North Goa/ }[album];
    if (!wantTitle.test(a.title)) fail(`${album}: title should come from the trip, got "${a.title}"`);
    if (a.places.some(n => /^Place \d/.test(n))) fail(`${album}: places left unnamed: ${a.places.join(', ')}`);
    if (a.len < 25) fail(`${album}: reel only ${a.len}s`);
    if (album === 'mixed' && a.clips.length < 2) fail('mixed: lively clips should be used, got ' + a.clips.join(','));
    if (album === 'mixed') console.log('  clips used: ' + a.clips.join(', '));
    await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: `${OUT}/${album}-edit1.png` });
    // preview a little of edit 1
    await page.click('#ppBtn'); await page.waitForTimeout(2500); await page.screenshot({ path: `${OUT}/${album}-preview1.png` }); await page.click('#ppBtn');
    // try another edit, twice
    for (let k = 2; k <= 3; k++) {
      await page.click('#tryEdit'); await page.waitForTimeout(300);
      const c = await reelInfo();
      console.log(`  edit ${k}: ${c.name} (${c.edit}) · ${c.n} shots, ${c.len}s, avg ${c.avg}s · opens ${c.open} · changes ${c.changes} · music ${c.music}\n    ${c.summary}`);
      if (!c.changes || c.changes.length < 2) fail(`${album}: edit ${k} changes only ${c.changes}`);
      const real = await page.evaluate(() => { const P = TripEdit.S.project; return P.cuts.filter(c => c !== P.reel).map(c => TripEdit.cutChanges(c, P.reel)); });
      if (real.some(r => r.length < 2)) fail(`${album}: edit ${k} too close to an earlier edit ${JSON.stringify(real)}`);
      if (c.cuts !== k) fail(`${album}: expected ${k} edits kept, got ${c.cuts}`);
    }
    await page.screenshot({ path: `${OUT}/${album}-edit3.png` });
    // switch back to edit 1: it is unchanged
    await page.click('[data-act=cutPick][data-i="0"]'); const back = await reelInfo();
    if (back.order.join() !== a.order.join()) fail(`${album}: edit 1 changed after trying others`);
    if (album === 'mountain') { await page.click('#ppBtn'); await page.waitForTimeout(1200); await page.screenshot({ path: `${OUT}/mountain-reveal.png` }); await page.waitForTimeout(3000); await page.screenshot({ path: `${OUT}/mountain-title.png` }); await page.click('#ppBtn'); }
    // export the second edit of the city weekend through the normal share flow
    if (album === 'city' && EXPORT) {
      await page.click('[data-act=cutPick][data-i="1"]'); const want = (await reelInfo()).edit;
      await page.click('[data-act=go][data-v=share]'); await page.waitForSelector('#mkReel');
      await page.screenshot({ path: `${OUT}/share-cuts.png` });
      const sel = await page.$eval('.share .cuts [aria-selected=true]', e => e.textContent); console.log('  share selects: ' + sel);
      await page.click('#mkReel'); await page.waitForSelector('video.out', { timeout: 200000 });
      const dl = page.waitForEvent('download'); await page.click('[data-act=saveReel]'); const d = await dl; await d.saveAs(`${OUT}/${d.suggestedFilename()}`);
      console.log('  exported ' + d.suggestedFilename() + ' from edit ' + want);
      await page.click('[data-act=go][data-v=review]').catch(() => page.evaluate(() => TripEdit.A.go({ v: 'review' })));
    }
  }
  // the three trips must differ in opening style, pacing and structure
  const t = ['beach', 'mountain', 'city'].map(k => firsts[k]);
  const uniq = f => new Set(t.map(f)).size;
  console.log('\nedits:', t.map(x => x.edit).join(' / '), '· stories:', t.map(x => x.story).join(' / '), '· paces:', t.map(x => `${x.pace} ${x.avg}s`).join(' / '));
  if (uniq(x => x.edit) < 3) fail('beach, mountain and city should get three different edits');
  if (uniq(x => x.story) < 3) fail('story structures should differ');
  if (uniq(x => x.pace) < 3) fail('pacing should differ');
  console.log('ERRS', errs.slice(0, 10));
  if (errs.length) process.exitCode = 1;
  await b.close();
})();
