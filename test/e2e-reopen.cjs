// Reopening the site in a new tab (or relaunching the app) starts on Home, not on the last screen.
// A reload of the same tab still returns to the open project, saved projects stay listed on Home,
// and deep links (#studio) still open their screen. Needs the 8091 server and photos in PHOTOS (default /tmp/ptest/p*.jpg).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.PHOTOS || '/tmp/ptest', URL = 'http://localhost:8091/index.html';
(async () => {
  const b = await chromium.launch(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const ready = p => p.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL); await ready(page); await page.waitForSelector('#photoPicker', { state: 'attached' });
  await page.evaluate(() => TripEdit.A.photoEdit()); await page.setInputFiles('#photoPicker', path.join(DIR, fs.readdirSync(DIR).find(f => f.endsWith('.jpg'))));
  await page.waitForFunction(() => TripEdit.S.view === 'edit' && TripEdit.S.project, null, { timeout: 60000 });
  const pid = await page.evaluate(() => TripEdit.S.project.id); await page.waitForTimeout(1500);
  const lastUrl = page.url(); console.log('working in', await page.evaluate(() => TripEdit.S.view), lastUrl);
  // same tab reload: back in the project
  await page.reload(); await ready(page); await page.waitForTimeout(800);
  const r = await page.evaluate(() => [TripEdit.S.view, TripEdit.S.project?.id]); console.log('reload ->', r.join(' '));
  if (r[1] !== pid) fail('reload of the same tab should keep the open project');
  await page.close();
  // new tab on the bare address: Home, with the project still saved
  const p2 = await ctx.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.goto(URL); await ready(p2); await p2.waitForTimeout(800);
  const h = await p2.evaluate(() => [TripEdit.S.view, !!TripEdit.S.project]); console.log('new tab ->', h.join(' '));
  if (h[0] !== 'home' || h[1]) fail('a fresh visit should open on Home');
  const listed = await p2.evaluate(id => !!document.querySelector(`[data-id="${id}"]`) || document.body.innerHTML.includes(id), pid);
  if (!listed) fail('saved project should still be listed on Home');
  await p2.close();
  // new tab from a restored screen URL (e.g. #review from history): Home, and the hash is cleared
  const p3 = await ctx.newPage(); await p3.goto(lastUrl); await ready(p3); await p3.waitForTimeout(800);
  const h3 = await p3.evaluate(() => [TripEdit.S.view, location.hash]); console.log('new tab at', lastUrl, '->', h3.join(' '));
  if (h3[0] !== 'home' || h3[1]) fail('an old screen address should open on Home');
  await p3.close();
  // deep link still works
  const p4 = await ctx.newPage(); await p4.goto(URL + '#studio'); await ready(p4); await p4.waitForTimeout(800);
  const v4 = await p4.evaluate(() => TripEdit.S.view); console.log('#studio ->', v4); if (v4 !== 'vlog') fail('#studio should open Reel Studio');
  console.log(errs.length ? 'errors: ' + errs.join(' | ') : 'no page errors'); if (errs.length) process.exitCode = 1;
  await b.close();
})();
