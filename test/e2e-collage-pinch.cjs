// Collage: two-finger pinch zooms a photo (also when the first finger lands on a photo that isn't selected yet),
// one finger still drags, a tap selects; and the "Done. Make another?" card after saving a collage.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and photos in PHOTOS (default /tmp/ptest/p*.jpg).
const { chromium } = require('playwright');
const PT = require('./_tools.cjs');
const fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp', DIR = process.env.PHOTOS || '/tmp/ptest';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
  await page.evaluate(() => TripEdit.A.collageNew());
  await page.setInputFiles('#photoPicker', fs.readdirSync(DIR).filter(f => f.endsWith('.jpg')).map(f => path.join(DIR, f)));
  await page.waitForFunction(() => TripEdit.S.view === 'collage' || TripEdit.S.project?.items.every(i => i.status === 'done'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  if (await page.evaluate(() => TripEdit.S.view) !== 'collage') { await page.evaluate(() => TripEdit.A.go({ v: 'collage' })); }
  await page.waitForSelector('#colc'); await page.waitForTimeout(1500);
  const cdp = await ctx.newCDPSession(page);
  const box = async () => page.evaluate(() => { const c = document.querySelector('#colc'), r = c.getBoundingClientRect(), T = TripEdit, cells = T.collageCellsFor ? T.collageCellsFor() : null; return { x: r.left, y: r.top, w: r.width, h: r.height, W: c.width, H: c.height, cells }; });
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const st = () => page.evaluate(() => { const T = TripEdit, c = T.S.project.collage; return { sel: T.S.colSel, cells: JSON.parse(JSON.stringify(c.cells)), ids: c.ids.slice() }; });
  let B = await box(); let cx = B.x + B.w * 0.27, cy = B.y + B.h * 0.27; // first photo of the 2×2 grid
  // 1) pinch straight away on a photo that is not selected
  await touch('touchStart', [[cx - 10, cy]]); await page.waitForTimeout(30);
  await touch('touchStart', [[cx - 10, cy], [cx + 10, cy]]);
  for (let k = 1; k <= 8; k++) { await touch('touchMove', [[cx - 10 - k * 6, cy], [cx + 10 + k * 6, cy]]); await page.waitForTimeout(16); }
  await touch('touchEnd', []); await page.waitForTimeout(400);
  let s = await st(); let z1 = s.cells[s.ids[0]]?.z || 1;
  console.log('after pinch on unselected photo: sel', s.sel, 'zoom', z1);
  if (s.sel !== 0 || !(z1 > 2)) fail('pinch on an unselected photo should select it and zoom in');
  await page.click('.phfoot [data-act=tool][data-t=photo]'); await page.waitForTimeout(200);
  const slider = await page.$eval('input[data-inp="colZoom"]', el => +el.value).catch(() => null);
  if (slider == null || Math.abs(slider - z1) > 0.05) fail('zoom slider should match the pinch: ' + slider);
  await PT.close(page);
  const zl = await page.$eval('#colZv', e => e.textContent); console.log('zoom label', zl); if (zl !== z1.toFixed(1) + '×') fail('zoom label should follow the pinch');
  B = await box();
  // 1b) the − / + buttons on the photo
  await page.click('[data-act=colZ][data-d="-1"]'); await page.waitForTimeout(150);
  s = await st(); console.log('after − button', s.cells[s.ids[0]].z, await page.$eval('#colZv', e => e.textContent)); if (!(s.cells[s.ids[0]].z < z1)) fail('− button should zoom out');
  await page.click('[data-act=colZ][data-d="1"]'); await page.waitForTimeout(150);
  // 1c) − keeps going below 1×: the whole photo, smaller, on a blurred copy
  for (let i = 0; i < 10; i++) await page.click('[data-act=colZ][data-d="-1"]');
  await page.waitForTimeout(200); s = await st(); console.log('zoomed out to', s.cells[s.ids[0]].z, await page.$eval('#colZv', e => e.textContent)); if (s.cells[s.ids[0]].z !== 0.5) fail('− should zoom out to 0.5×');
  await page.screenshot({ path: `${OUT}/collage-zoom-out.png` });
  // Blur / Colour switch for the space around a zoomed-out photo (blur is the default)
  { const def = await page.evaluate(() => TripEdit.S.project.collage.zfill || 'blur'); await page.click('.phfoot [data-act=tool][data-t=photo]'); await page.click('[data-act=colFill][data-v=plain]'); await page.waitForTimeout(300);
    const pl = await page.evaluate(() => TripEdit.S.project.collage.zfill); await page.screenshot({ path: `${OUT}/collage-zoom-out-plain.png` });
    await page.click('[data-act=colFill][data-v=blur]'); await page.waitForTimeout(300);
    const bl = await page.evaluate(() => TripEdit.S.project.collage.zfill); console.log('fill switch', def, pl, bl); if (def !== 'blur' || pl !== 'plain' || bl !== 'blur') fail('Blur / Colour switch'); await PT.close(page); }
  for (let i = 0; i < 8; i++) await page.click('[data-act=colZ][data-d="1"]');
  await page.waitForTimeout(200);
  // 2) pinch in again on the now-selected photo
  B = await box(); cx = B.x + B.w * 0.27; cy = B.y + B.h * 0.27;
  await touch('touchStart', [[cx - 50, cy], [cx + 50, cy]]);
  for (let k = 1; k <= 6; k++) { await touch('touchMove', [[cx - 50 + k * 6, cy], [cx + 50 - k * 6, cy]]); await page.waitForTimeout(16); }
  await touch('touchEnd', []); await page.waitForTimeout(300);
  s = await st(); const z2 = s.cells[s.ids[0]].z; console.log('after pinch in:', z2);
  if (!(z2 < 2.5)) fail('pinching in should zoom out');
  // 3) one finger drag still moves the framing
  const fx0 = s.cells[s.ids[0]].fx ?? 0.5;
  await touch('touchStart', [[cx, cy]]); for (let k = 1; k <= 5; k++) { await touch('touchMove', [[cx + k * 8, cy]]); await page.waitForTimeout(16); } await touch('touchEnd', []); await page.waitForTimeout(300);
  s = await st(); const fx1 = s.cells[s.ids[0]].fx; console.log('drag fx', fx0, '->', fx1);
  if (!(fx1 < fx0)) fail('one-finger drag should move the framing');
  // 4) a tap on another photo selects it
  await touch('touchStart', [[B.x + B.w * 0.75, B.y + B.h * 0.75]]); await touch('touchEnd', []); await page.waitForTimeout(400);
  s = await st(); console.log('tap selects', s.sel); if (s.sel !== 3) fail('tap should select photo 4');
  await PT.open(page, 'save');
  const dbg = await page.$eval('#colDbg', e => e.textContent); console.log('build line:', dbg); if (!/2 fingers/.test(dbg)) fail('build line should report 2 fingers'); await PT.close(page);
  B = await box(); await touch('touchStart', [[B.x + B.w * 0.75, B.y + B.h * 0.75]]); await touch('touchEnd', []); await page.waitForTimeout(400);
  // the page itself must not have zoomed or scrolled sideways
  const vv = await page.evaluate(() => visualViewport.scale); if (vv !== 1) fail('page zoomed: ' + vv);
  await page.screenshot({ path: `${OUT}/collage-pinch.png` });
  // 5) trackpad pinch (ctrl + wheel)
  B = await box(); await page.mouse.move(B.x + B.w * 0.75, B.y + B.h * 0.75); await page.keyboard.down('Control'); await page.mouse.wheel(0, -60); await page.keyboard.up('Control'); await page.waitForTimeout(300);
  s = await st(); console.log('ctrl+wheel zoom', s.cells[s.ids[3]]?.z); if (!(s.cells[s.ids[3]]?.z > 1)) fail('ctrl+wheel should zoom');
  // 5b) mouse drag still moves the framing of the selected photo (pointer events path)
  { const id = s.ids[3], f0 = s.cells[id]?.fx ?? 0.5, x0 = B.x + B.w * 0.75, y0 = B.y + B.h * 0.75; await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x0 + 40, y0, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(200);
    s = await st(); console.log('mouse drag fx', f0, '->', s.cells[id].fx); if (!(s.cells[id].fx < f0)) fail('mouse drag should move the framing'); }
  // 6) save → "Make another?" card
  await page.evaluate(() => TripEdit.A.collageSave()); await page.waitForSelector('#doneNext .nextc', { timeout: 30000 });
  const btns = await page.$$eval('#doneNext .nextc button', bs => bs.map(x => x.dataset.act + ':' + x.textContent.trim()));
  console.log('next card', btns); if (btns[0] !== 'collageNew:New collage') fail('collage card should offer New collage first');
  await page.screenshot({ path: `${OUT}/collage-next.png` });
  // 7) the card in Hindi
  await page.evaluate(() => TripEdit.A.lang({ code: 'hi' })); await page.waitForTimeout(1200);
  const hi = await page.$eval('#doneNext .nextc b', e => e.textContent.trim()).catch(() => '?'); console.log('hi:', hi); if (!/हो गया/.test(hi)) fail('card should be in Hindi');
  await page.evaluate(() => TripEdit.A.lang({ code: 'en' })); await page.waitForTimeout(500);
  // 8) "New reel" opens an empty Reel Studio
  await page.click('#doneNext [data-act=vNewReel]'); await page.waitForTimeout(800);
  const v = await page.evaluate(() => [TripEdit.S.view, TripEdit.V.clips.length]); console.log('new reel ->', v); if (v[0] !== 'vlog' || v[1]) fail('New reel should open an empty Reel Studio');
  console.log(errs.length ? 'errors: ' + errs.join(' | ') : 'no page errors'); if (errs.length) process.exitCode = 1;
  await b.close();
})();
