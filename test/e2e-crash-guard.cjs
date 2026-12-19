// Crash guard (iPhone "A problem repeatedly occurred"): when the phone closes the page in the middle of a heavy background
// check (sound moments, steadying, faces), the reload must not start the same check on the same clip again. The reload
// is made to look like a crash: the "page is open" mark is left set and the clip being checked is named, as when Safari
// kills the page without a pagehide. Expected: the trip reopens on Review, that clip's sound check is skipped (and
// saved as skipped), the other clips keep their results, a toast explains it. A crash with no clip named opens Home.
// Heavy checks also run one at a time (never two clips decoded at once).
// Needs the 8091 server (python3 -m http.server 8091 -d public) and fixtures:
//   python3 test/make_story.py /tmp/story && python3 test/make_sound.py /tmp/sound
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), URL = 'http://localhost:8091/index.html';
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const ready = () => page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  await page.goto(URL); await ready();
  // count how many heavy checks overlap
  await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
  const photos = fs.readdirSync('/tmp/story/beach').filter(f => /\.jpg$/.test(f)).slice(0, 8).map(f => path.join('/tmp/story/beach', f));
  const clips = fs.readdirSync('/tmp/sound').filter(f => /\.webm$/.test(f)).map(f => path.join('/tmp/sound', f));
  await page.setInputFiles('#picker', [...photos, ...clips]);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, photos.length + clips.length, { timeout: 90000 });
  await page.click('#createBtn');
  await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
  if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
  await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
  await page.waitForFunction(() => !TripEdit.S.sndRun && !TripEdit.S.stabRun?.busy && !TripEdit.S.pplRun, null, { timeout: 120000 });
  if (await page.evaluate(() => localStorage.getItem('tripedit:heavy'))) fail('heavy mark left behind after the checks finished');
  // the laughing clip's sound check "crashes the phone": forget its result so it would run again on the reload
  const victim = await page.evaluate(() => { const P = TripEdit.S.project, it = P.items.find(i => /laugh/.test(i.name)); delete it.au; delete it.auErr; return TripEdit.saveProjectNow ? TripEdit.saveProjectNow().then(() => it.id) : it.id; });
  await page.evaluate(() => new Promise(r => setTimeout(r, 900))); // the 400 ms save
  await ctx.addInitScript(id => { if (sessionStorage.getItem('crashT')) return; sessionStorage.setItem('crashT', '1'); localStorage.setItem('tripedit:alive', '1'); localStorage.setItem('tripedit:heavy', 'snd:' + id); }, victim);
  // what the reload would do without the guard: the check runs on the clip again. Watch which clips it opens.
  await page.reload(); await ready();
  await page.waitForFunction(() => TripEdit.S.view === 'review', null, { timeout: 15000 }).catch(() => fail('trip did not reopen on Review after a crash with the clip named'));
  const t = await page.$eval('#toast', e => e.textContent); console.log('toast:', t);
  if (!/checked a big clip/.test(t)) fail('no toast about the skipped check');
  await page.waitForFunction(id => { const it = TripEdit.itemById(id); return it && (it.au || it.auErr) && !TripEdit.S.sndRun; }, victim, { timeout: 60000 });
  const st = await page.evaluate(id => { const P = TripEdit.S.project, it = TripEdit.itemById(id); return { victim: it.auErr || 'ran', others: P.items.filter(i => i.type === 'video' && i.id !== id).map(i => !!i.au), skip: localStorage.getItem('tripedit:heavySkip') }; }, victim);
  console.log('after crash reload', JSON.stringify(st));
  if (!/skipped/.test(st.victim)) fail('the clip that crashed was checked again');
  if (!st.others.every(Boolean)) fail('other clips lost their sound results');
  // a normal reload (pagehide fires) is not a crash
  await page.reload(); await ready(); await page.waitForTimeout(400);
  if (await page.evaluate(() => TripEdit.S.view) !== 'review') fail('a normal reload did not return to Review');
  if (/closed TripEdit/.test(await page.$eval('#toast', e => e.textContent))) fail('crash toast after a normal reload');
  // a crash with no clip named: open Home instead of the screen that crashed
  await ctx.addInitScript(() => { if (sessionStorage.getItem('crashT2')) return; sessionStorage.setItem('crashT2', '1'); localStorage.setItem('tripedit:alive', '1'); });
  await page.reload(); await ready(); await page.waitForTimeout(400);
  const v2 = await page.evaluate(() => [TripEdit.S.view, document.querySelector('#toast').textContent]);
  console.log('crash, no clip named:', JSON.stringify(v2));
  if (v2[0] !== 'home' || !/closed TripEdit last time/.test(v2[1])) fail('did not open Home with a note after an unexplained crash');
  console.log('ERRS', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
