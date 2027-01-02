// Collage layouts: every photo count (1-9) offers many layouts (20+ from 3 photos up), each one draws without errors,
// taps pick the right photo in slanted and round layouts, and the layout picker scrolls sideways on a phone.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and photos in PHOTOS (default /tmp/ptest/p*.jpg, 9 of them).
// OUT (default /tmp) gets layouts-phone.png and a sheet of collages, layouts-sheet-<n>.jpg.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp', DIR = process.env.PHOTOS || '/tmp/ptest';
const PT = require('./_tools.cjs');
(async () => {
  const b = await chromium.launch(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
  const files = fs.readdirSync(DIR).filter(f => f.endsWith('.jpg')).sort().map(f => path.join(DIR, f)).slice(0, 9);
  // layout counts per photo count
  const counts = await page.evaluate(() => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => TripEdit.collageLayouts(n).length));
  console.log('layouts for 1..9 photos:', counts.join(' '));
  counts.forEach((c, i) => { if (i + 1 >= 3 && c < 20) fail(`only ${c} layouts for ${i + 1} photos`); if (i + 1 === 2 && c < 15) fail(`only ${c} layouts for 2 photos`); });
  await page.evaluate(() => TripEdit.A.collageNew()); await page.setInputFiles('#photoPicker', files);
  await page.waitForFunction(() => TripEdit.S.project?.items.length && TripEdit.S.project.items.every(i => i.status === 'done'), null, { timeout: 60000 });
  await page.waitForTimeout(800); if (await page.evaluate(() => TripEdit.S.view) !== 'collage') await page.evaluate(() => TripEdit.A.go({ v: 'collage' }));
  await page.waitForSelector('#colc'); await page.waitForTimeout(1200);
  // pick how many photos are in the collage
  const useN = async n => { await page.evaluate(n => { const P = TripEdit.S.project, c = P.collage; c.ids = P.items.filter(i => i.status === 'done').slice(0, n).map(i => i.id); c.layout = 0; TripEdit.S.colSel = -1; TripEdit.A.go({ v: 'collage' }); }, n); await page.waitForSelector('#colc'); await page.waitForTimeout(900); };
  for (const n of [2, 5, 9]) {
    await useN(n); const L = await page.$$eval('.colLayouts button[data-k]', bs => bs.length); console.log(n, 'photos:', L, 'layout buttons');
    const shots = [];
    for (let k = 0; k < L; k++) {
      await page.evaluate(k => TripEdit.A.colLayout({ k }), k); await page.waitForSelector('#colc'); await page.waitForTimeout(k ? 250 : 900);
      shots.push(await page.$eval('#colc', c => { const t = document.createElement('canvas'); t.width = 200; t.height = Math.round(200 * c.height / c.width); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.8); }));
    }
    const names = await page.$$eval('.colLayouts button[data-k]', bs => bs.map(b => b.title));
    // a contact sheet of every layout
    const sheet = await page.evaluate(async ({ shots, names }) => { const cols = 6, cw = 210, ch = 290, cv = document.createElement('canvas'); cv.width = cols * cw; cv.height = Math.ceil(shots.length / cols) * ch; const x = cv.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, cv.width, cv.height);
      for (let i = 0; i < shots.length; i++) { const im = new Image(); im.src = shots[i]; await im.decode(); x.drawImage(im, (i % cols) * cw + 5, Math.floor(i / cols) * ch + 5); x.fillStyle = '#fff'; x.font = '14px sans-serif'; x.fillText(names[i], (i % cols) * cw + 6, Math.floor(i / cols) * ch + 282); }
      return cv.toDataURL('image/jpeg', 0.85); }, { shots, names });
    fs.writeFileSync(path.join(OUT, `layouts-sheet-${n}.jpg`), Buffer.from(sheet.split(',')[1], 'base64'));
  }
  // taps: on the 2-photo diagonal, a tap near the bottom-right corner picks photo 2; on the circle layout the middle picks photo 1
  await useN(2);
  const tapIn = async (name, fx, fy) => { const k = await page.$$eval('.colLayouts button[data-k]', (bs, name) => bs.findIndex(b => b.title === name), name); if (k < 0) return fail('no layout ' + name);
    await page.evaluate(k => { TripEdit.S.colSel = -1; TripEdit.A.colLayout({ k }); }, k); await page.waitForSelector('#colc'); await page.waitForTimeout(500);
    const r = await page.$eval('#colc', c => { const b = c.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; }); await page.touchscreen.tap(r[0] + r[2] * fx, r[1] + r[3] * fy); await page.waitForTimeout(500); return page.evaluate(() => TripEdit.S.colSel); };
  let s = await tapIn('Diagonal', 0.85, 0.85); console.log('Diagonal, tap bottom right ->', s); if (s !== 1) fail('diagonal tap should pick photo 2');
  s = await tapIn('Diagonal', 0.15, 0.15); console.log('Diagonal, tap top left ->', s); if (s !== 0) fail('diagonal tap should pick photo 1');
  s = await tapIn('Round inset', 0.75, 0.75); console.log('Round inset, tap the circle ->', s); if (s !== 1) fail('tap on the round inset should pick photo 2');
  await useN(5); s = await tapIn('Circle in the middle', 0.5, 0.5); console.log('Circle in the middle, tap centre ->', s); if (s !== 0) fail('tap on the middle circle should pick photo 1');
  // the picker is two rows that scroll sideways
  await page.evaluate(() => { TripEdit.S.colSel = -1; TripEdit.A.go({ v: 'collage' }); }); await page.waitForTimeout(500); await PT.open(page, 'layout'); await page.waitForSelector('.colLayouts');
  const sc = await page.$eval('.colLayouts', e => ({ sw: e.scrollWidth, cw: e.clientWidth, h: e.getBoundingClientRect().height })); console.log('picker', sc);
  if (!(sc.sw > sc.cw) || sc.h > 260) fail('layout picker should be a short strip that scrolls sideways');
  await page.evaluate(() => TripEdit.A.colLayout({ k: 20 })); await page.waitForSelector('.colLayouts');
  const vis = await page.$eval('.colLayouts', e => { const on = e.querySelector('[aria-pressed="true"]').getBoundingClientRect(), b = e.getBoundingClientRect(); return on.left >= b.left - 1 && on.right <= b.right + 1; });
  console.log('picked layout 21 is in view after the redraw:', vis); if (!vis) fail('the picked layout should stay in view in the strip');
   await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, 'layouts-phone.png') });
  console.log(errs.length ? 'errors: ' + errs.join(' | ') : 'no page errors'); if (errs.length) process.exitCode = 1;
  await b.close();
})();
