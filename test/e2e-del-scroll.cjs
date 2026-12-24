// Deleting a project on Home keeps the page where it was scrolled (it used to jump to the top on every delete),
// on a phone and a laptop size. Deleting from a trip's own screen still goes to Home.
// Needs the 8091 server (python3 -m http.server 8091 -d public).
const { chromium } = require('playwright');
const URL = 'http://localhost:8091/index.html';
(async () => {
  const b = await chromium.launch(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  for (const [name, opts] of [['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['laptop', { viewport: { width: 1366, height: 768 } }]]) {
    const ctx = await b.newContext(opts), page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
    await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
    // 8 different saved projects (different photo names so Home doesn't group them as copies)
    await page.evaluate(async () => { const now = Date.now(); for (let i = 0; i < 8; i++) await TripEdit.DB.put('projects', 'pdel' + i, { id: 'pdel' + i, title: 'Trip ' + i, kind: 'trip', created: now - i * 1000, updated: now - i * 1000, items: [{ id: 'i' + i, type: 'photo', name: 'p' + i + '.jpg', size: 1000 + i, status: 'done' }], settings: {}, names: { day: {} } }); });
    await page.evaluate(() => TripEdit.A.home()); await page.waitForSelector('[data-act="delProject"]');
    await page.waitForTimeout(1500); // let Home finish its late bits (install bar, notes) before measuring
    const top = i => page.evaluate(i => Math.round(document.querySelectorAll('.cards .card')[i].getBoundingClientRect().top), i);
    for (let k = 0; k < 3; k++) {
      // scroll so the 4th card sits mid-screen, then delete it: the 5th card should slide into the same spot
      await page.evaluate(() => document.querySelectorAll('[data-act="delProject"]')[3].scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(200);
      const y0 = await page.evaluate(() => scrollY), n = await page.$$eval('[data-act="delProject"]', x => x.length), was = await top(3), nextTitle = await page.$$eval('.cards .card h3', h => h[4].textContent);
      await page.locator('[data-act="delProject"]').nth(3).click(); await page.click('#dlgOk');
      await page.waitForFunction(m => document.querySelectorAll('[data-act="delProject"]').length === m - 1, n, { timeout: 5000 });
      await page.waitForTimeout(800);
      const now = await top(3), title = await page.$$eval('.cards .card h3', h => h[3].textContent);
      console.log(`${name} delete ${k + 1}: scrolled ${y0}px down; card spot ${was}px -> ${now}px from the top of the screen, now showing ${title}`);
      if (y0 < 500) fail(name + ': test did not scroll down first');
      if (title !== nextTitle || Math.abs(now - was) > 2) fail(name + ': the list moved after deleting');
    }
    // from another screen (a trip's own page has the same Delete), it still goes back to Home
    await page.evaluate(() => TripEdit.A.plans()); await page.waitForTimeout(500);
    await page.evaluate(() => { TripEdit.A.delProject({ id: 'pdel0' }); }); await page.waitForSelector('#dlgOk'); await page.click('#dlgOk'); await page.waitForTimeout(600);
    const v = await page.evaluate(() => TripEdit.S.view); console.log(name, 'delete from a trip screen ->', v); if (v !== 'home') fail('should go Home');
    await ctx.close();
  }
  console.log(errs.length ? 'errors: ' + errs.join(' | ') : 'no page errors'); if (errs.length) process.exitCode = 1;
  await b.close();
})();
