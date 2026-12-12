// New deploy while the app is open: the new service worker takes over, the home page reloads by itself,
// and any other page shows "TripEdit has been updated. Reload". Needs the 8091 server on public/ (localhost, so the worker runs).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), SW = path.join(__dirname, '..', 'public', 'sw.js'), DIR = process.env.PHOTOS || '/tmp/ptest';
(async () => {
  const b = await chromium.launch(), fail = m => { console.log('FAIL ' + m); process.exitCode = 1; }, orig = fs.readFileSync(SW, 'utf8');
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }), page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  try {
    await page.goto('http://localhost:8091/'); await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 });
    await page.reload(); await page.waitForFunction(() => navigator.serviceWorker.controller);
    // 1) on the home page: a new version reloads the page by itself
    fs.writeFileSync(SW, orig + '\n// deploy 2\n');
    await page.evaluate(() => { window.__marker = 1; navigator.serviceWorker.getRegistration().then(r => r.update()); });
    await page.waitForFunction(() => !window.__marker, null, { timeout: 20000 }).then(() => console.log('home: reloaded by itself'), () => fail('home page did not reload'));
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    // 2) in the editor: a Reload bar, no automatic reload
    await page.evaluate(() => TripEdit.A.photoEdit()); await page.setInputFiles('#photoPicker', path.join(DIR, fs.readdirSync(DIR).find(f => f.endsWith('.jpg'))));
    await page.waitForSelector('[data-act=editSave]', { timeout: 60000 });
    fs.writeFileSync(SW, orig + '\n// deploy 3\n');
    await page.evaluate(() => { window.__marker = 1; document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForSelector('.updbar', { timeout: 20000 }).then(() => console.log('editor: update bar shown'), () => fail('no update bar in the editor'));
    if (!(await page.evaluate(() => window.__marker))) fail('editor should not reload by itself');
    await page.screenshot({ path: (process.env.OUT || '/tmp') + '/sw-update-bar.png' });
    await Promise.all([page.waitForNavigation(), page.click('[data-act=swReload]')]); console.log('Reload button reloads');
  } finally { fs.writeFileSync(SW, orig); }
  console.log(errs.length ? 'errors: ' + errs.join(' | ') : 'no page errors'); if (errs.length) process.exitCode = 1;
  await b.close();
})();
