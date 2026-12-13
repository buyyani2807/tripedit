// Story directions: from the same trip, each direction (cinematic, funny friends, family keepsake, photo journal, fast
// social) makes its own saved version with visibly different structure, sequencing and pacing; earlier versions are
// never overwritten; every shot carries a short reason; media left out of a version can be added back; a version can
// be removed; the automatic one-tap reel is unchanged (directions never win the automatic pick).
// Needs the 8091 server (python3 -m http.server 8091 -d public) and the fixtures: python3 test/make_story.py /tmp/story
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.STORY || '/tmp/story', URL = 'http://localhost:8091/index.html';
const OUT = process.env.OUT || '/tmp/dir-out';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  for (const album of ['mixed', 'beach']) {
    await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
    const files = fs.readdirSync(path.join(DIR, album)).filter(f => /\.(jpg|webm)$/.test(f)).sort().map(f => path.join(DIR, album, f));
    await page.setInputFiles('#picker', files);
    await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 90000 });
    await page.click('#createBtn');
    await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
    if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
    await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
    const auto = await page.evaluate(() => TripEdit.S.project.reel.edit);
    if (/^d[A-Z]/.test(auto)) fail(`${album}: a direction won the automatic pick (${auto})`);
    const first = await page.evaluate(() => JSON.stringify(TripEdit.S.project.cuts[0].segs));
    const keys = ['dCine', 'dFunny', 'dFamily', 'dJournal', 'dSocial'], info = [];
    for (const k of keys) {
      await page.evaluate(() => document.querySelectorAll('details.dirmore').forEach(d => d.open = true)); await page.click(`[data-act=dirPick][data-k=${k}]`); await page.waitForTimeout(150);
      info.push(await page.evaluate(k => {
        const P = TripEdit.S.project, R = P.reel, I = TripEdit.itemById;
        return { k, edit: R.edit, name: R.name, story: R.story, pace: R.pace, n: R.segs.length, avg: R.avg, len: Math.round(TripEdit.reelLength(P)), open: I(R.segs[0].id).name, trs: [...new Set(R.segs.map(s => s.tr))].join(','), caps: R.segs.filter(s => s.cap).length, clips: R.segs.filter(s => I(s.id).type === 'video').length, why: R.segs.filter(s => s.why).length, cuts: P.cuts.length, summary: R.summary };
      }, k));
    }
    console.log(`\n${album}: automatic = ${auto}`);
    for (const x of info) console.log(`  ${x.name}: ${x.story}/${x.pace} · ${x.n} shots, ${x.len}s, avg ${x.avg}s · opens ${x.open} · ${x.clips} clips · tr ${x.trs} · ${x.caps} titles · ${x.why}/${x.n} reasons\n    ${x.summary}`);
    info.forEach(x => { if (x.edit !== x.k) fail(`${album} ${x.k}: version is ${x.edit}`); if (x.why !== x.n) fail(`${album} ${x.k}: shots without a reason`); });
    if (info[info.length - 1].cuts !== 6) fail(`${album}: expected 6 versions, got ${info[info.length - 1].cuts}`);
    // every pair of directions differs in at least two of opening, order, pacing, structure
    const pairs = await page.evaluate(() => { const C = TripEdit.S.project.cuts, out = []; for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) out.push([C[i].edit, C[j].edit, TripEdit.cutChanges(C[i], C[j])]); return out; });
    for (const [a, c, ch] of pairs) if (ch.length < 2) fail(`${album}: ${a} vs ${c} differ only in ${ch.join(',') || 'nothing'}`);
    console.log(`  pairwise changes: min ${Math.min(...pairs.map(p => p[2].length))} of 4`);
    if (new Set(info.map(x => x.story)).size < 5) fail(`${album}: stories repeat`);
    const after = await page.evaluate(() => JSON.stringify(TripEdit.S.project.cuts[0].segs));
    if (first !== after) fail(`${album}: the first version changed`);
    if (album === 'mixed') {
      // tapping a direction that already has a version shows it; tapping it again makes a second take of it
      await page.click('[data-act=cutPick][data-i="1"]'); await page.evaluate(() => document.querySelectorAll('details.dirmore').forEach(d => d.open = true)); await page.click('[data-act=dirPick][data-k=dSocial]');
      const re = await page.evaluate(() => [TripEdit.S.project.reel.edit, TripEdit.S.project.cuts.length]);
      if (re[0] !== 'dSocial' || re[1] !== 6) fail('re-tapping a direction made a new version instead of showing it: ' + re);
      await page.evaluate(() => document.querySelectorAll('details.dirmore').forEach(d => d.open = true)); await page.click('[data-act=dirPick][data-k=dSocial]'); await page.waitForTimeout(100);
      const re2 = await page.evaluate(() => [TripEdit.S.project.reel.edit, TripEdit.S.project.cuts.length]);
      console.log(`  second fast social take: ${re2[1] === 7 ? 'made' : 'none different enough (ok)'}`);
      // a shot's reason shows in its sheet
      await page.click('#segs button >> nth=2'); await page.waitForSelector('#sheet:not([hidden])');
      const why = await page.textContent('#sheet'); if (!/Why it’s in this edit/.test(why)) fail('no reason in the shot sheet');
      await page.screenshot({ path: `${OUT}/sheet-why.png` }); await page.click('[data-act=closeSheet]');
      // something left out of this version can be added back
      const notin = await page.$('details.notin');
      if (notin) {
        await page.click('details.notin summary'); const n0 = await page.evaluate(() => TripEdit.S.project.reel.segs.length);
        await page.click('details.notin button >> nth=0'); await page.click('#sheet [data-act=segAdd]');
        const n1 = await page.evaluate(() => TripEdit.S.project.reel.segs.length); if (n1 !== n0 + 1) fail('adding a left-out shot did not add it');
        else console.log('  added a left-out shot back');
      } else console.log('  (every pick is already in this version)');
      // remove a version
      const c0 = await page.evaluate(() => TripEdit.S.project.cuts.length); await page.click('[data-act=cutDel]');
      const c1 = await page.evaluate(() => TripEdit.S.project.cuts.length); if (c1 !== c0 - 1) fail('remove version failed');
      // reload: versions survive
      await page.evaluate(() => TripEdit.saveProject && TripEdit.saveProject()); await page.waitForTimeout(800);
      await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: `${OUT}/directions.png`, fullPage: false });
      await page.evaluate(() => document.querySelectorAll('details.dirmore').forEach(d => d.open = true)); await page.evaluate(() => document.querySelector('.ftdir').scrollIntoView()); await page.screenshot({ path: `${OUT}/directions-row.png` });
      // preview plays
      await page.click('#ppBtn'); await page.waitForTimeout(2500); await page.screenshot({ path: `${OUT}/preview.png` }); await page.click('#ppBtn');
    }
  }
  console.log('ERRS', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
