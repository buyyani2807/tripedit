// A trip pick that comes to nothing is never silent: no files -> a note with "Choose photos only"; the page closed by the phone while
// the picker is open -> the trip screen comes back with a note; a quick cancel says nothing. Needs the 8091 server and PHOTOS.
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.PHOTOS || '/tmp/ptest', OUT = process.env.OUT, URL = 'http://localhost:8091/index.html';
const FILES = fs.readdirSync(DIR).filter(f => /\.jpe?g$/i.test(f)).slice(0, 4).map(f => path.join(DIR, f));
(async () => {
  const b = await chromium.launch(), ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
  const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }); await ctx.addInitScript(() => localStorage.setItem('tripedit:fmtTip', '1'));
  const p = await ctx.newPage(); p.on('pageerror', e => ok(false, 'page error ' + e.message));
  const boot = () => p.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 }), note = () => p.evaluate(() => document.querySelector('#pickNote')?.innerText || '');
  const choose = async sel => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.tap(sel)]); return fc; };
  const cancel = () => p.evaluate(() => document.querySelector('#picker2').dispatchEvent(new Event('cancel', { bubbles: true })));
  await p.goto(URL); await boot(); await p.evaluate(() => TripEdit.A.newOuting()); await p.waitForSelector('.drop [data-act=pickPhotos]');
  await choose('.drop [data-act=pickPhotos]'); await cancel(); ok(!await note(), 'quick cancel says nothing');
  await choose('.drop [data-act=pickPhotos]'); await p.waitForTimeout(2700); await cancel(); ok(/No photos came through/.test(await note()), 'nothing arrived: ' + (await note()).split('\n').pop());
  if (OUT) await p.locator('#pickNote').scrollIntoViewIfNeeded(), await p.screenshot({ path: OUT });
  await choose('.drop [data-act=pickPhotos]'); await p.reload(); await boot(); await p.waitForTimeout(800);
  ok(await p.evaluate(() => TripEdit.S.view === 'upload' && TripEdit.S.project?.outing === true), 'page closed while picking: back on the same kind of trip'); ok(/closed TripEdit/.test(await note()), 'and it says why');
  await (await choose('#pickNote [data-act=pickPhotos]')).setFiles(FILES); await p.waitForFunction(n => TripEdit.S.project.items.length === n && !TripEdit.S.running, FILES.length, { timeout: 30000 });
  ok(!await note(), 'photos only: added, note gone');
  // what was added must be on screen right away, not below the Create button and the tab bar
  await p.waitForTimeout(500); const vis = await p.evaluate(() => { const r = document.querySelector('.progstrip').getBoundingClientRect(), el = document.elementFromPoint(r.left + 30, r.top + 30); return r.top > 0 && r.bottom < innerHeight && !!el?.closest('.progstrip'); });
  ok(vis, 'added photos are visible without scrolling'); if (OUT) await p.screenshot({ path: OUT.replace('.png', '-added.png') });
  ok(await p.evaluate(() => document.querySelector('#picker2').accept.startsWith('image/*') && !/image/.test(document.querySelector('#picker3').accept) && document.querySelectorAll('.drop [data-act=pickPhotos], .drop [data-act=pickVideos]').length === 2), 'iPhone: photos and videos are picked separately');
  const old = await b.newContext({ ...devices['iPhone 13'], userAgent: devices['iPhone 13'].userAgent.replace(/OS \d+_\d+/, 'OS 16_4').replace(/Version\/[\d.]+/, 'Version/16.4'), serviceWorkers: 'block' }), q = await old.newPage(); await q.goto(URL); await q.waitForFunction(() => window.TripEdit && TripEdit.S.view); await q.evaluate(() => TripEdit.A.newTrip());
  ok(await q.locator('.drop [data-act=pick]').count() === 1, 'iOS 16: one button, JPEG as before'); await old.close();
  await p.evaluate(() => { TripEdit.S.project = null; }); await p.setInputFiles('#picker', FILES); await p.waitForTimeout(1500);
  ok(await p.evaluate(() => TripEdit.S.project?.items.length) === FILES.length, 'files with no open trip start one instead of vanishing');
  await b.close();
})();
