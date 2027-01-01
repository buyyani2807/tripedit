// Reel Studio edits around the footage, on a phone-size screen: beach, mountain and city montages get different edits;
// "Try another edit" is on screen, adds versions that each change 2+ of opening, order, pacing and story, and the
// selected version is what plays and exports. Also checks a talking reel gets versions.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and the fixtures: python3 test/make_story.py /tmp/story
// (and test/make_clips.sh /home/user/vtest for the talking reel).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.STORY || '/tmp/story', TALK = process.env.CLIPS || '/home/user/vtest';
const OUT = process.env.OUT || '/tmp/story-out', URL = 'http://localhost:8091/index.html#studio', EXPORT = process.env.EXPORT !== '0';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const first = {};
  const info = page => page.evaluate(() => { const V = TripEdit.V, P = V.plan, c = V.cuts[V.cutAt]; return { name: c.name, edit: P.story?.edit, story: P.story?.story, pace: P.story?.pace, summary: c.summary, shots: P.shots.length, total: +P.total.toFixed(1), avg: +(P.total / P.shots.length).toFixed(2), open: P.shots[0].clip, cuts: V.cuts.length, changes: c.changes, trs: [...new Set(P.segs.map(s => s.tr || 'none'))].join(','), kfs: [...new Set(P.segs.map(s => s.kf || '-'))].join(','), layers: V.layers.filter(L => L.story).map(L => L.text).join('|') }; });
  for (const set of ['beach', 'mountain', 'city', 'talk']) {
    const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, acceptDownloads: true, hasTouch: true, isMobile: true });
    page.on('pageerror', e => errs.push(set + ': ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource|huggingface|jsdelivr/.test(m.text())) errs.push(set + ': ' + m.text()); });
    await page.goto(URL); await page.waitForSelector('#vpick', { state: 'attached' });
    const dir = set === 'talk' ? TALK : path.join(DIR, 'studio-' + set);
    await page.evaluate(() => { TripEdit.V.opt.cap = 'off'; TripEdit.V.opt.tpl = ''; TripEdit.V.opt.len = 30; TripEdit.V.opt.style = 'vlog'; TripEdit.V.opt.music = 'sunny'; });
    await page.setInputFiles('#vpick', fs.readdirSync(dir).filter(f => /\.(webm|mp4|jpg)$/.test(f)).filter((f, i, all) => set === 'talk' || /jpg$/.test(f) || all.filter(x => !/jpg$/.test(x)).indexOf(f) < 2) /* mostly photos: mostly videos play in long takes, see e2e-video-reel.cjs */.map(f => path.join(dir, f)));
    await page.click('#vMakeBtn');
    await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 180000 }); await page.click('[data-act=vEdClose]'); // these checks use the classic layout; test/e2e-editor.cjs covers the full-screen editor
    const a = await info(page); first[set] = a;
    console.log(`\n${set}: ${a.name} · ${a.shots} shots, ${a.total}s, avg ${a.avg}s · tr ${a.trs} · zoom ${a.kfs} · captions ${a.layers || '-'}\n  ${a.summary}`);
    // the button must be on screen on a phone without hunting for it
    await page.$eval('#vTryEdit', e => e.scrollIntoView({ block: 'center' }));
    const box = await page.$eval('#vTryEdit', e => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, vis: getComputedStyle(e).visibility }; });
    if (!box.w || box.vis !== 'visible') fail(set + ': Try another edit not visible');
    await page.screenshot({ path: `${OUT}/studio-${set}-1.png` });
    for (let k = 2; k <= 3; k++) {
      await page.tap('#vTryEdit'); await page.waitForTimeout(300);
      const c = await info(page);
      console.log(`  edit ${k}: ${c.name} · ${c.shots} shots, ${c.total}s, avg ${c.avg}s · changes ${c.changes}\n    ${c.summary}`);
      if (c.cuts !== k) { fail(`${set}: expected ${k} versions, got ${c.cuts}`); break; }
      if (!c.changes || c.changes.length < 2) fail(`${set}: edit ${k} changes only ${c.changes}`);
      const all = await page.evaluate(() => { const V = TripEdit.V; return V.cuts.filter((c, i) => i !== V.cutAt).map(c => TripEdit.vCutChanges(c.plan, V.plan)); });
      if (all.some(x => x.length < 2)) fail(`${set}: edit ${k} too close to an earlier one ${JSON.stringify(all)}`);
    }
    await page.screenshot({ path: `${OUT}/studio-${set}-3.png` });
    // back to the first version: unchanged
    await page.tap('[data-act=vCutPick][data-i="0"]'); const back = await info(page);
    if (back.open !== a.open || back.shots !== a.shots) fail(`${set}: version 1 changed`);
    if (set === 'city' && EXPORT) {
      await page.tap('[data-act=vCutPick][data-i="1"]'); const want = await info(page);
      await page.$eval('#vExpBtn', e => e.click()); await page.waitForFunction(() => TripEdit.V.out && !TripEdit.V.busy, null, { timeout: 200000 });
      const sz = await page.evaluate(() => TripEdit.V.out.blob.size); console.log(`  exported version 2 (${want.name}): ${(sz / 1e6).toFixed(1)} MB`);
      if (sz < 100000) fail('export too small');
    }
    await page.close();
  }
  const t = ['beach', 'mountain', 'city'].map(k => first[k]), uniq = f => new Set(t.map(f)).size;
  console.log('\nedits:', t.map(x => x.name).join(' / '), '· paces:', t.map(x => `${x.pace} ${x.avg}s`).join(' / '));
  if (uniq(x => x.edit) < 3) fail('beach, mountain and city montages should get three different edits');
  if (uniq(x => x.story) < 3) fail('story structures should differ');
  console.log('ERRS', errs.slice(0, 10)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
