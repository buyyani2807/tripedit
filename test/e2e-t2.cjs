const { chromium } = require('/opt/node-tools/node_modules/playwright');
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/prof', { executablePath: '/usr/bin/google-chrome', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://localhost:8080/index.html');
  await page.waitForFunction(() => TripEdit.S.project && TripEdit.S.project._picks, null, { timeout: 20000 });
  if (!await page.$('.review')) await page.click('[data-v=review]');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'review2.png' });
  // 1) restore a favourite from skipped photos
  const fav = await page.evaluate(() => { const P = TripEdit.S.project; return P.items.filter(i => i.type === 'photo' && !i._pick && i._day === P._days[2].key && i._skip.includes('already has')).sort((a, b) => b._q - a._q)[0].id; });
  await page.click('details.skipped summary');
  await page.click(`details.skipped [data-act=sheet][data-id="${fav}"]`);
  await page.waitForSelector('#sheet:not([hidden])'); await page.waitForTimeout(600);
  await page.screenshot({ path: 'sheet_skipped.png' });
  await page.click('#sheet [data-act=restoreS]'); await page.waitForTimeout(300);
  await page.click('#sheet [data-act=closeSheet]');
  // 2) swap a picked photo for a similar one
  const sw = await page.evaluate(() => { const P = TripEdit.S.project; const p = P._picks.find(p => p._cl && p._day === P._days[4].key); const alt = P.items.find(x => x._cl === p._cl && x.id !== p.id); return { cur: p.id, alt: alt.id }; });
  await page.click(`.sec [data-act=sheet][data-id="${sw.cur}"]`);
  await page.waitForSelector('#sheet:not([hidden])'); await page.waitForTimeout(600);
  await page.screenshot({ path: 'sheet_pick.png' });
  await page.click(`#sheet [data-act=swap][data-alt="${sw.alt}"]`);
  await page.waitForTimeout(300);
  // 3) regenerate twice; both choices must survive
  for (let k = 0; k < 2; k++) { await page.click('[data-act=regen]'); await page.waitForTimeout(300); }
  const chk = await page.evaluate(({ fav, sw }) => { const P = TripEdit.S.project; const ids = P.reel.segs.map(s => s.id); const I = TripEdit.itemById; return { favPicked: I(fav)._pick, favLocked: I(fav).locked, favInReel: ids.includes(fav), altPicked: I(sw.alt)._pick, altInReel: ids.includes(sw.alt), curPicked: I(sw.cur)._pick, len: TripEdit.reelLength(P), n: ids.length, seed: P.reel.seed, days: new Set(ids.map(i => I(i)._day)).size, places: new Set(ids.map(i => I(i)._dest)).size, clips: ids.filter(i => I(i).type === 'video').length }; }, { fav, sw });
  console.log('CHECK', JSON.stringify(chk));
  await page.click('#ppBtn'); await page.waitForTimeout(3500); await page.screenshot({ path: 'preview.png' }); await page.click('#ppBtn');
  // 4) render the reel
  await page.click('[data-act=go][data-v=share]');
  const t0 = Date.now(); await page.click('#mkReel');
  await page.waitForTimeout(6000); await page.screenshot({ path: 'rendering.png' });
  await page.waitForSelector('video.out', { timeout: 200000 });
  console.log('render secs', (Date.now() - t0) / 1000);
  await page.screenshot({ path: 'share.png' });
  let dl = page.waitForEvent('download'); await page.click('[data-act=saveReel]'); let d = await dl; await d.saveAs('/home/user/test/out/' + d.suggestedFilename()); console.log('reel file', d.suggestedFilename());
  // 5) album 4:5
  await page.click('[data-act=makePhotos]'); await page.waitForSelector('[data-act=savePhotos]', { timeout: 300000 });
  dl = page.waitForEvent('download'); await page.click('[data-act=savePhotos]'); d = await dl; await d.saveAs('/home/user/test/out/album45.zip'); console.log('zip', d.suggestedFilename());
  // 6) carousel 1:1
  await page.click('[data-act=scope][data-v=carousel]'); await page.click('[data-act=aspect][data-v="1"]');
  await page.click('[data-act=makePhotos]'); await page.waitForSelector('[data-act=savePhotos]', { timeout: 300000 });
  dl = page.waitForEvent('download'); await page.click('[data-act=savePhotos]'); d = await dl; await d.saveAs('/home/user/test/out/car11.zip');
  // 7) cover, original shape, GPS opted in
  await page.click('[data-act=scope][data-v=album]'); await page.click('[data-act=aspect][data-v="0"]'); await page.check('[data-chg=gps]');
  await page.click('[data-act=makePhotos]'); await page.waitForSelector('[data-act=savePhotos]', { timeout: 300000 });
  dl = page.waitForEvent('download'); await page.click('[data-act=savePhotos]'); d = await dl; await d.saveAs('/home/user/test/out/orig_gps.zip');
  await page.uncheck('[data-chg=gps]');
  await page.screenshot({ path: 'share2.png', fullPage: true });
  console.log('ERRS', errs.slice(0, 10));
  await ctx.close();
})();
