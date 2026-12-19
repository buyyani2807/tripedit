// Phones: the photo (editor) and the collage stay pinned under the top bar while the tools below scroll,
// so a change can be checked without scrolling back up. Desktop keeps the side-by-side layout.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and photos in PHOTOS (default /tmp/ptest/p*.jpg).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp', DIR = process.env.PHOTOS || '/tmp/ptest';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
  await page.evaluate(() => TripEdit.A.collageNew());
  await page.setInputFiles('#photoPicker', fs.readdirSync(DIR).filter(f => /^p\d+\.jpg$/.test(f)).map(f => path.join(DIR, f)));
  await page.waitForFunction(() => TripEdit.S.project?.items.length && TripEdit.S.project.items.every(i => i.status === 'done'), null, { timeout: 60000 });
  if (await page.evaluate(() => TripEdit.S.view) !== 'collage') await page.evaluate(() => TripEdit.A.go({ v: 'collage' }));
  await page.waitForSelector('#colc'); await page.waitForTimeout(800);
  const check = async (name, ctl) => {
    const r = await page.evaluate(sel => { const top = document.querySelector('.top').getBoundingClientRect(), st = document.querySelector('#stage').getBoundingClientRect(), c = document.querySelector(sel).getBoundingClientRect();
      return { hb: Math.round(top.bottom), st: Math.round(st.top), sb: Math.round(st.bottom), ctl: Math.round(c.top), y: Math.round(scrollY), vh: innerHeight }; }, ctl);
    console.log(name, r);
    ok(r.y > 300, `${name}: page scrolled down to the tools`);
    ok(Math.abs(r.st - r.hb) <= 2, `${name}: photo pinned right under the top bar`);
    ok(r.sb < r.vh * 0.62, `${name}: photo leaves room for the tools`);
    ok(r.ctl > r.sb && r.ctl < r.vh, `${name}: the tool is visible below the photo`);
  };
  // collage: scroll to the Border slider, change it, the collage is still on screen
  await page.locator('input[data-inp=colMargin]').scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  await check('collage', 'input[data-inp=colMargin]');
  await page.screenshot({ path: `${OUT}/pinned-collage.png` });
  await page.locator('[data-act=colFx]').last().scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await check('collage effects', '[data-act=colFx]:last-child');
  // tapping a photo in the pinned collage still selects it
  const B = await page.locator('#colc').boundingBox(); await page.touchscreen.tap(B.x + B.width * 0.25, B.y + B.height * 0.25); await page.waitForTimeout(400);
  ok(await page.evaluate(() => TripEdit.S.colSel) === 0, 'tap on the pinned collage selects a photo');
  // photo editor: Adjust sliders, scroll down to the last one
  await page.evaluate(() => TripEdit.A.edit({ id: TripEdit.S.project.collage.ids[0] })); await page.waitForSelector('#ec'); await page.waitForTimeout(600);
  await page.click('[data-act=tool][data-t=adjust]'); await page.waitForTimeout(300);
  await page.locator('input[data-k="adj.vib"]').scrollIntoViewIfNeeded(); await page.evaluate(() => scrollBy(0, 400)); await page.waitForTimeout(300);
  await check('editor', 'input[data-k="adj.vib"]');
  await page.screenshot({ path: `${OUT}/pinned-editor.png` });
  // desktop: side by side, nothing pinned
  await page.setViewportSize({ width: 1280, height: 800 }); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300);
  const pos = await page.$eval('#stage', e => getComputedStyle(e).position); ok(pos === 'relative', 'desktop layout unchanged: ' + pos);
  ok(!errs.length, 'no page errors ' + errs.join(' | ')); await b.close();
})();
