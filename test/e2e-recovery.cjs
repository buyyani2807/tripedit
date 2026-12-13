// Draft recovery: a timeline change made just before the page is closed is saved (no 400 ms wait); a video render
// interrupted by TripEdit going to the background is thrown away with a clear message (not a frozen video); a render
// cut short by closing the page is noticed on the next visit to Share; versions survive a reload.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and: python3 test/make_story.py /tmp/story
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), URL = 'http://localhost:8091/index.html';
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const page = await b.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const ready = () => page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  await page.goto(URL); await ready();
  await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
  const files = fs.readdirSync('/tmp/story/beach').filter(f => /\.jpg$/.test(f)).sort().slice(0, 12).map(f => path.join('/tmp/story/beach', f));
  await page.setInputFiles('#picker', files);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 90000 });
  await page.click('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view));
  if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
  await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length);
  const pid = await page.evaluate(() => TripEdit.S.project.id);
  // a second version, then a title change, then close at once
  await page.$eval('[data-act=dirPick][data-k=dJournal]', e => e.click()); await page.waitForTimeout(600);
  await page.evaluate(() => { const P = TripEdit.S.project; TripEdit.tlSnap(P); P.reel.segs[2].cap = { k: 'text', t: 'Saved before closing' }; TripEdit.saveProjectSoon(); });
  // the phone switches to another app (TripEdit hidden) right away; the app is then closed
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(150); await page.reload(); await ready(); await page.waitForTimeout(500);
  if (await page.evaluate(() => TripEdit.S.project?.id) !== await page.evaluate(id => id, pid)) await page.evaluate(id => TripEdit.A.open({ id }), pid);
  await page.waitForFunction(() => TripEdit.S.project?.reel);
  const after = await page.evaluate(() => { const P = TripEdit.S.project; return { cuts: P.cuts.length, cap: P.reel.segs[2]?.cap?.t, edit: P.reel.edit }; });
  console.log('after reload', JSON.stringify(after));
  if (after.cap !== 'Saved before closing') fail('change made just before closing was lost'); if (after.cuts < 2) fail('versions lost');

  // render, then TripEdit goes to the background: the take is thrown away and the person is told
  await page.evaluate(() => TripEdit.A.go ? TripEdit.A.go({ v: 'share' }) : null); await page.click('[data-act=go][data-v=share]').catch(() => { });
  await page.waitForSelector('#mkReel');
  await page.$eval('#mkReel', e => e.click()); await page.waitForTimeout(2500);
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(300); await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); });
  await page.waitForFunction(() => !TripEdit.S.rendering, null, { timeout: 150000 });
  const st = await page.evaluate(() => ({ out: !!TripEdit.S.out.reel, note: !!document.querySelector('.share .note'), toast: document.querySelector('#toast')?.textContent || '' }));
  console.log('after background render', JSON.stringify(st));
  if (st.out) fail('a frozen render was kept'); if (!st.note) fail('no note about the interrupted render');

  // render cut short by closing the page: noticed next time
  await page.$eval('#mkReel', e => e.click()); await page.waitForTimeout(2000);
  await page.reload(); await ready(); await page.waitForTimeout(500);
  if (await page.evaluate(() => TripEdit.S.project?.id) !== pid) await page.evaluate(id => TripEdit.A.open({ id }), pid);
  await page.waitForFunction(() => TripEdit.S.project?.reel); await page.click('[data-act=go][data-v=share]').catch(() => page.evaluate(() => TripEdit.A.go({ v: 'share' })));
  await page.waitForSelector('#mkReel'); const note = await page.evaluate(() => document.querySelector('.share .note')?.textContent || '');
  console.log('next visit:', note.slice(0, 60)); if (!/didn’t finish/.test(note)) fail('closed-page render not noticed');
  console.log('ERRS', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
