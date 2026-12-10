const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const ctx = await chromium.launchPersistentContext('/tmp/prof', { executablePath: '/usr/bin/google-chrome', viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://localhost:8080/index.html'); await page.waitForTimeout(1500);
  await page.click('[data-act=home]'); await page.waitForTimeout(500);
  await page.screenshot({ path: 'home_desktop.png' });
  await page.click('text=Start a new trip');
  const dir = '/home/user/trip'; const files = fs.readdirSync(dir).filter(f => /jpe?g$/i.test(f)).slice(0, 140).map(f => path.join(dir, f));
  await page.setInputFiles('#picker', files);
  await page.waitForFunction(() => !TripEdit.S.running && TripEdit.S.project.items.every(i => i.status === 'done' || i.status === 'error'), null, { timeout: 300000, polling: 1000 });
  await page.click('#createBtn'); await page.waitForTimeout(1000);
  await page.click('[data-act=set][data-k=reelLen][data-v="30"]'); await page.selectOption('[data-chg=sound]', 'none'); await page.waitForTimeout(300);
  const r = await page.evaluate(() => { const P = TripEdit.S.project; return { photoOnly: P.reel.photoOnly, n: P.reel.segs.length, len: TripEdit.reelLength(P), days: P._days.length, picks: P._picks.length }; });
  console.log('PHOTO-ONLY', JSON.stringify(r));
  await page.screenshot({ path: 'review_desktop.png' });
  await page.click('[data-act=go][data-v=share]'); await page.click('#mkReel');
  await page.waitForSelector('video.out', { timeout: 200000 });
  const dl = page.waitForEvent('download'); await page.click('[data-act=saveReel]'); const d = await dl; await d.saveAs('/home/user/test/out/slideshow.' + d.suggestedFilename().split('.').pop());
  await page.screenshot({ path: 'share_desktop.png' });
  // delete this trip
  await page.click('[data-act=delProject]'); await page.click('#dlgOk'); await page.waitForTimeout(800);
  console.log('after delete trips:', await page.evaluate(async () => (await new Promise(r => { const q = indexedDB.open('tripedit'); q.onsuccess = () => { const t = q.result.transaction('projects').objectStore('projects').count(); t.onsuccess = () => r(t.result); }; }))));
  console.log('ERRS', errs.slice(0, 10)); await ctx.close();
})();
