// Photo editor: "Save photo" downloads the edited photo from the editor page, "Edit another photo" opens the picker
// and the next photo loads into the editor. Needs the 8091 server and photos in PHOTOS (default /tmp/ptest/p*.jpg).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp', DIR = process.env.PHOTOS || '/tmp/ptest';
(async () => {
  const b = await chromium.launch(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 1000 }]) {
    const ctx = await b.newContext({ viewport: vp, acceptDownloads: true }), page = await ctx.newPage();
    page.on('pageerror', e => errs.push('pageerror ' + e.message));
    const photos = fs.readdirSync(DIR).filter(f => f.endsWith('.jpg')).map(f => path.join(DIR, f));
    await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
    await page.evaluate(() => TripEdit.A.photoEdit()); await page.setInputFiles('#photoPicker', photos[0]);
    await page.waitForSelector('[data-act=editSave]', { timeout: 60000 }); await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/edit-actions-${vp.width}.png` });
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('[data-act=editSave]')]);
    console.log(vp.width, 'download', dl.suggestedFilename()); if (!/edited\.(jpg|png)$/.test(dl.suggestedFilename())) fail('save should download the edited photo');
    if (await page.evaluate(() => TripEdit.S.view) !== 'edit') fail('save should stay in the editor');
    const p1 = await page.evaluate(() => TripEdit.S.edit.id);
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=editAnother]')]);
    await fc.setFiles(photos[1]); await page.waitForFunction(id => TripEdit.S.view === 'edit' && TripEdit.S.edit && TripEdit.S.edit.id !== id, p1, { timeout: 60000 });
    console.log(vp.width, 'next edit opened', await page.evaluate(() => [TripEdit.S.project.items.length + ' photos in the set', TripEdit.TripEdit ? '' : TripEdit.itemById(TripEdit.S.edit.id).name].join(', ')));
    await ctx.close();
  }
  console.log(errs.length ? 'errors: ' + errs.join(' | ') : 'no page errors'); if (errs.length) process.exitCode = 1;
  await b.close();
})();
