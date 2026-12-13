// Trip reel timeline and formats: reorder, change a shot's length, title a shot, remove and undo, music volume, back
// to the automatic edit; a hand-edited version isn't rebuilt by "Update with new picks"; Reels / Stories / Shorts /
// Landscape previews (with the apps' button guide) and the photo carousel; export in landscape at 720p gives a
// 1280x720 video, and the quality choice shows file sizes.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and: python3 test/make_story.py /tmp/story
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), URL = 'http://localhost:8091/index.html', OUT = process.env.OUT || '/tmp/tl-out';
const EXPORT = process.env.EXPORT !== '0';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
  const files = fs.readdirSync('/tmp/story/mixed').filter(f => /\.(jpg|webm)$/.test(f)).sort().map(f => path.join('/tmp/story/mixed', f));
  await page.setInputFiles('#picker', files);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 90000 });
  await page.click('#createBtn');
  await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
  if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
  await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
  const tap = sel => page.$eval(sel, el => el.click());
  const R = () => page.evaluate(() => { const r = TripEdit.S.project.reel; return { ids: r.segs.map(s => s.id), durs: r.segs.map(s => s.dur), caps: r.segs.map(s => s.cap?.t || ''), edited: !!r.edited }; });
  const r0 = await R();

  await page.click('#tlDet summary'); await page.waitForSelector('.rtl');
  // longer shot 2
  await tap('[data-act=tlDur][data-k="1"][data-dir="1"]'); let r = await R();
  if (!(r.durs[1] > r0.durs[1])) fail('shot 2 did not get longer'); if (!r.edited) fail('version not marked edited');
  // move shot 3 earlier
  await tap('[data-act=tlMove][data-k="2"][data-dir="-1"]'); r = await R(); if (r.ids[1] !== r0.ids[2]) fail('move earlier failed');
  // title on shot 4
  await page.fill('.rtt[data-k="3"]', 'Sunset at the pier'); await page.press('.rtt[data-k="3"]', 'Tab'); r = await R();
  if (r.caps[3] !== 'Sunset at the pier') fail('title not set: ' + r.caps[3]);
  // remove shot 5, then undo it
  const n0 = r.ids.length; await tap('[data-act=tlDel][data-k="4"]'); r = await R(); if (r.ids.length !== n0 - 1) fail('remove failed');
  await tap('[data-act=tlUndo]'); r = await R(); if (r.ids.length !== n0) fail('undo did not bring the shot back');
  await page.evaluate(() => document.querySelector('#tlDet').scrollIntoView()); await page.screenshot({ path: `${OUT}/timeline.png` });
  // music volume
  await page.evaluate(() => { const s = document.querySelector('[data-chg=musVol]'); s.value = 40; s.dispatchEvent(new Event('change', { bubbles: true })); });
  if (await page.evaluate(() => TripEdit.S.project.settings.musVol) !== 0.4) fail('music volume not saved');
  await page.click('#ppBtn'); await page.waitForFunction(() => TripEdit.S.player?.musicGain, null, { timeout: 15000 }).catch(() => { });
  await page.waitForTimeout(1500); const mg = await page.evaluate(() => TripEdit.S.player?.musicGain?.gain.value); await page.click('#ppBtn');
  console.log('music gain at 40% volume:', mg && mg.toFixed(2)); if (!(mg > 0.05 && mg <= 0.41)) fail('music volume not applied in preview');
  // "Update with new picks" keeps the hand-edited version
  const before = JSON.stringify((await R()).ids);
  await page.evaluate(() => { const P = TripEdit.S.project; TripEdit.remakeReel(P); }); if (JSON.stringify((await R()).ids) !== before) fail('edited version was rebuilt');
  // back to automatic
  page.once('dialog', () => { }); await tap('[data-act=tlReset]'); await page.click('#dlgOk'); r = await R(); if (r.edited) fail('reset left it edited');
  await tap('[data-act=tlUndo]'); r = await R(); if (!r.edited || r.caps[3] !== 'Sunset at the pier') fail('undo of reset failed');

  // formats
  for (const f of ['reels', 'story', 'shorts', 'land']) {
    await page.click(`[data-act=fmtPick][data-v=${f}]`); const d = await page.evaluate(() => [document.querySelector('#pv').width, document.querySelector('#pv').height, !!document.querySelector('.player .safe')]);
    if (f === 'land' ? d[0] <= d[1] : d[0] >= d[1]) fail(`${f}: wrong canvas shape ${d}`); if (f !== 'land' && !d[2]) fail(`${f}: no app button guide`);
    await page.click('#ppBtn'); await page.waitForTimeout(2600); await page.evaluate(() => document.querySelector('.player').scrollIntoView({ block: 'center' })); await page.screenshot({ path: `${OUT}/fmt-${f}.png` }); await page.click('#ppBtn');
  }
  await tap('[data-act=fmtPick][data-v=carousel]'); await page.waitForTimeout(600);
  const nc = await page.$$eval('#crops canvas', l => l.filter(c => c.width > 0).length); console.log('carousel crops', nc); if (!nc) fail('no carousel preview');
  await page.screenshot({ path: `${OUT}/fmt-carousel.png` });

  // export: landscape, smaller (720p)
  await tap('[data-act=fmtPick][data-v=land]');
  await page.click('[data-act=go][data-v=share]'); await page.waitForSelector('#mkReel');
  await tap('[data-act=expQPick][data-v=mid]'); const dims = await page.evaluate(() => [document.querySelector('#rc').width, document.querySelector('#rc').height]);
  if (dims.join('x') !== '1280x720') fail('export canvas ' + dims.join('x'));
  const sizes = await page.$$eval('[data-act=expQPick]', l => l.map(x => x.textContent)); console.log('quality choices', sizes.join(' | '));
  await page.screenshot({ path: `${OUT}/share-formats.png` });
  if (EXPORT) {
    await page.click('#mkReel'); await page.waitForFunction(() => TripEdit.S.out?.reel, null, { timeout: 150000 });
    const v = await page.evaluate(async () => { const o = TripEdit.S.out.reel, el = document.createElement('video'); el.src = o.url; await new Promise(r => el.onloadedmetadata = r); return [el.videoWidth, el.videoHeight, (o.blob.size / 1e6).toFixed(1), o.name]; });
    console.log('exported', v.join(' · ')); if (v[0] !== 1280 || v[1] !== 720) fail('exported video is not 1280x720');
  }
  console.log('ERRS', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
