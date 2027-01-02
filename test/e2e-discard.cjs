// Discard and start over (Dec 19): every make/edit screen has a red Discard pill that opens into "Discard all? ✓ ✕".
// ✓ throws the work away and goes back to where you start something new; ✕ (or a tap elsewhere) keeps everything.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and photos in PHOTOS (default /tmp/ptest/p*.jpg).
const { chromium } = require('playwright');
const PT = require('./_tools.cjs');
const fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp/discard-out', DIR = process.env.PHOTOS || '/tmp/ptest';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const photos = fs.readdirSync(DIR).filter(f => /^p\d+\.jpg$/.test(f)).map(f => path.join(DIR, f)).slice(0, 4);
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
  const ev = (f, a) => page.evaluate(f, a), view = () => ev(() => TripEdit.S.view), projects = () => ev(async () => (await TripEdit.DB.all('projects')).length);
  const imported = () => page.waitForFunction(() => TripEdit.S.project?.items.length && TripEdit.S.project.items.every(i => i.status === 'done'), null, { timeout: 60000 });
  const open = async (shot) => { await page.tap('[data-act=dscAsk]'); await page.waitForSelector('.dscq'); await page.waitForTimeout(250); await ev(() => document.querySelector('#toast').classList.remove('on')); if (shot) await page.waitForTimeout(600); if (shot) await page.screenshot({ path: `${OUT}/${shot}.png` }); };
  const yes = async () => { await page.tap('[data-act=dscYes]'); await page.waitForTimeout(700); };

  // 1) Collage made on its own: ✕ keeps it, ✓ removes it and lands on Home
  await ev(() => TripEdit.A.collageNew()); await page.setInputFiles('#photoPicker', photos); await imported();
  if (await view() !== 'collage') await ev(() => TripEdit.A.go({ v: 'collage' }));
  await page.waitForSelector('#colc'); await page.waitForTimeout(600);
  await ev(() => TripEdit.A.colLayout({ k: 3 }));
  await open('1-collage-ask');
  await page.tap('[data-act=dscNo]'); ok(!(await page.$('.dscq')) && await view() === 'collage', 'collage: ✕ closes the question and keeps the collage');
  await open(); await page.tap('.phfoot .small.muted'); await page.waitForTimeout(200);
  ok(!(await page.$('.dscq')), 'collage: a tap elsewhere closes the question');
  const n0 = await projects(); await open(); await yes();
  ok(await view() === 'home' && await projects() === n0 - 1, 'collage: ✓ removes the collage and goes Home');
  await page.screenshot({ path: `${OUT}/2-home-after.png` });

  // 2) Photo editor, several photos: Discard on one photo drops its edits and goes back to the grid
  await ev(() => TripEdit.A.photoEdit()); await page.setInputFiles('#photoPicker', photos.slice(0, 3)); await imported();
  if (await view() !== 'photos') await ev(() => TripEdit.A.go({ v: 'photos' }));
  const id = await ev(() => TripEdit.S.project.items[0].id);
  await ev(id => TripEdit.A.edit({ id }), id); await page.waitForSelector('#ec', { state: 'attached' }); await page.waitForTimeout(500);
  await PT.open(page, 'auto'); await page.tap('[data-act=eAuto]'); await PT.close(page); await page.waitForTimeout(400);
  ok(await ev(() => !!TripEdit.S.project.items[0].edit?.auto), 'editor: enhance applied');
  await open('3-editor-ask'); await yes();
  ok(await view() === 'photos', 'editor: back on the photos grid');
  ok(await ev(() => !TripEdit.S.project.items[0].edit), 'editor: the photo is back to the original');
  ok(await ev(() => TripEdit.S.project.items.length) === 3, 'editor: the other photos stay');
  // the grid's own Discard drops the whole set
  await page.screenshot({ path: `${OUT}/4-photos-grid.png` });
  const n1 = await projects(); await open(); await yes();
  ok(await view() === 'home' && await projects() === n1 - 1, 'photos grid: ✓ removes the set and goes Home');

  // 3) One photo opened to edit: Discard goes straight Home and leaves nothing behind
  await ev(() => TripEdit.A.photoEdit()); await page.setInputFiles('#photoPicker', photos.slice(0, 1)); await imported();
  if (await view() !== 'edit') await ev(() => TripEdit.A.edit({ id: TripEdit.S.project.items[0].id }));
  await page.waitForSelector('#ec', { state: 'attached' }); await page.waitForTimeout(800); await PT.open(page, 'auto'); await page.tap('[data-act=eAuto]'); await PT.close(page); await page.waitForTimeout(300);
  const n2 = await projects(); await open(); await yes();
  ok(await view() === 'home' && await projects() === n2 - 1, 'single photo: ✓ goes Home and drops the project');

  // 4) A trip: Discard on Upload / Review removes the trip
  await ev(() => TripEdit.A.newTrip()); await page.setInputFiles('#picker', photos); await imported();
  await page.waitForTimeout(500); await ev(() => TripEdit.A.go({ v: 'upload' })); await page.waitForTimeout(300);
  ok(!!(await page.$('.dscbar [data-act=dscAsk]')), 'trip: Discard shown on Upload');
  await page.waitForFunction(async () => (await TripEdit.DB.all('projects')).some(p => p.id === TripEdit.S.project?.id));
  await open('5-trip-ask'); const n3 = await projects(); await yes();
  ok(await view() === 'home' && await projects() === n3 - 1, 'trip: ✓ removes the trip and goes Home');

  // 5) Instant photos: clears the picked photos, keeps you on the screen
  await ev(() => TripEdit.A.instant()); await page.waitForSelector('#inspick', { state: 'attached' });
  await page.setInputFiles('#inspick', photos.slice(0, 2)); await page.waitForFunction(() => TripEdit.INS.photos.length === 2 && !TripEdit.INS.busy, null, { timeout: 30000 });
  await page.evaluate(() => scrollTo(0, 0)); await open('6-instant-ask'); await yes();
  ok(await view() === 'instant' && await ev(() => TripEdit.INS.photos.length) === 0, 'instant: ✓ clears the prints');

  // 6) Nothing to discard yet: a short note, no question
  await page.tap('[data-act=dscAsk]'); await page.waitForTimeout(200);
  ok(!(await page.$('.dscq')) && /Nothing to discard/.test(await page.textContent('#toast')), 'instant: empty screen says there is nothing to discard');

  // 7) Reel Studio: clips and reel go, the studio is empty again
  await ev(() => TripEdit.A.studio()); await page.waitForSelector('#vpick', { state: 'attached' });
  await page.setInputFiles('#vpick', photos); await page.waitForFunction(() => TripEdit.V.clips.length === 4, null, { timeout: 30000 });
  await open('7-studio-ask'); await yes();
  ok(await ev(() => TripEdit.V.clips.length) === 0, 'studio: ✓ clears the clips');

  // 8) AI video: the typed idea is cleared
  await ev(() => TripEdit.A.go({ v: 'aivideo' })); await page.waitForTimeout(300);
  if (await page.$('#aivPrompt')) { await page.fill('#aivPrompt', 'Sunset at the beach'); await ev(() => { TripEdit.AIV && (TripEdit.AIV.prompt = 'Sunset at the beach'); });
    await open(); await yes(); ok(((await page.$eval('#aivPrompt', e => e.value).catch(() => '')) || '') === '', 'AI video: ✓ clears the idea'); }
  else ok(!!(await page.$('[data-act=dscAsk]')), 'AI video: Discard shown');
  await ev(() => TripEdit.A.go({ v: 'avatar' })); await page.waitForTimeout(300);
  ok(!!(await page.$('[data-act=dscAsk]')), 'avatars: Discard shown');

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
