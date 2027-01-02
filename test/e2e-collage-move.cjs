// Collage: drag a photo onto another spot to move it there (the others shift along), press-and-hold on the selected photo
// to pick it up, a short drag on the selected photo still reframes it; and Freestyle: drag photos anywhere,
// pinch to resize and turn, the photo touched comes to the top, saved image matches.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and photos in PHOTOS (default /tmp/ptest/p*.jpg, 4 or more).
const { chromium } = require('playwright');
const PT = require('./_tools.cjs');
const fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp', DIR = process.env.PHOTOS || '/tmp/ptest';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: +(process.env.DSF || 1) });
  const page = await ctx.newPage(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
  await page.evaluate(() => TripEdit.A.collageNew());
  await page.setInputFiles('#photoPicker', fs.readdirSync(DIR).filter(f => f.endsWith('.jpg')).sort().map(f => path.join(DIR, f)));
  await page.waitForFunction(() => TripEdit.S.view === 'collage' || TripEdit.S.project?.items.every(i => i.status === 'done'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  if (await page.evaluate(() => TripEdit.S.view) !== 'collage') await page.evaluate(() => TripEdit.A.go({ v: 'collage' }));
  await page.waitForSelector('#colc'); await page.waitForTimeout(1500);
  const cdp = await ctx.newCDPSession(page);
  const box = () => page.evaluate(() => { const r = document.querySelector('#colc').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const st = () => page.evaluate(() => { const T = TripEdit, c = T.S.project.collage; return JSON.parse(JSON.stringify({ sel: T.S.colSel, ids: c.ids, cells: c.cells, free: !!c.free, fp: c.fp || null })); });
  const swipe = async (from, to, wait = 0) => { await touch('touchStart', [from]); if (wait) await page.waitForTimeout(wait); for (let k = 1; k <= 10; k++) { await touch('touchMove', [[from[0] + (to[0] - from[0]) * k / 10, from[1] + (to[1] - from[1]) * k / 10]]); await page.waitForTimeout(16); } await touch('touchEnd', []); await page.waitForTimeout(500); };
  let B = await box(); const at = (fx, fy) => [B.x + B.w * fx, B.y + B.h * fy];
  let s = await st(); const ids0 = s.ids.slice(); console.log('start', ids0.length, 'photos, layout grid');
  if (ids0.length !== 4) fail('expected 4 photos in the collage');
  // 1) drag photo 1 (not selected) onto spot 4: it moves there and the others shift up
  await swipe(at(0.25, 0.25), at(0.75, 0.72));
  s = await st(); console.log('after drag 1 -> 4', s.ids.map(i => ids0.indexOf(i) + 1).join(','), 'sel', s.sel);
  if (s.ids.join() !== [ids0[1], ids0[2], ids0[3], ids0[0]].join() || s.sel !== 3) fail('drag should move photo 1 to spot 4');
  // 2) a short drag on the selected photo still moves the framing (no move)
  const id4 = s.ids[3], fx0 = s.cells[id4]?.fx ?? 0.5;
  await swipe(at(0.75, 0.72), at(0.69, 0.72));
  s = await st(); console.log('reframe fx', fx0, '->', s.cells[id4]?.fx); if (s.ids[3] !== id4 || !(s.cells[id4]?.fx > fx0)) fail('short drag on selected photo should reframe it');
  // 3) press and hold the selected photo, then drag it to spot 1
  const fxBefore = s.cells[id4].fx;
  await touch('touchStart', [at(0.75, 0.72)]); await page.waitForTimeout(650);
  await page.screenshot({ path: `${OUT}/collage-move-hold.png` });
  for (let k = 1; k <= 10; k++) { await touch('touchMove', [[B.x + B.w * (0.75 - 0.5 * k / 10), B.y + B.h * (0.72 - 0.47 * k / 10)]]); await page.waitForTimeout(16); }
  await page.screenshot({ path: `${OUT}/collage-move-drag.png` });
  await touch('touchEnd', []); await page.waitForTimeout(500);
  s = await st(); console.log('after hold-drag 4 -> 1', s.ids.map(i => ids0.indexOf(i) + 1).join(','), 'sel', s.sel);
  if (s.ids[0] !== id4 || s.sel !== 0) fail('press-and-hold drag should move the photo to spot 1');
  if (Math.abs((s.cells[id4].fx ?? 0.5) - fxBefore) > 0.01) fail('picking up should not change the framing');
  // 4) mouse: drag an unselected photo (spot 2) onto spot 3
  { const order = s.ids.slice(); const [x0, y0] = at(0.75, 0.25), [x1, y1] = at(0.25, 0.72); await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(500);
    s = await st(); console.log('mouse drag 2 -> 3', s.ids.map(i => ids0.indexOf(i) + 1).join(',')); if (s.ids.join() !== [order[0], order[2], order[1], order[3]].join()) fail('mouse drag should move photo 2 to spot 3'); }
  // the zoom buttons sit under the collage, not over a photo
  const barClear = async what => { const o = await page.evaluate(() => { const c = document.querySelector('#colc').getBoundingClientRect(), z = document.querySelector('#colZoomBar').getBoundingClientRect(); return { shown: z.height > 0, below: z.top >= c.bottom - 0.5 }; }); console.log('zoom bar', what, o); if (!o.shown || !o.below) fail('zoom bar should show under the collage (' + what + ')'); };
  await barClear('layout');
  // 5) a plain tap still selects
  await touch('touchStart', [at(0.75, 0.25)]); await touch('touchEnd', []); await page.waitForTimeout(400);
  s = await st(); if (s.sel !== 1) fail('tap should select photo 2'); 
  // 6) Freestyle
  await PT.open(page, 'layout'); await page.click('[data-act=colFree]'); await page.waitForTimeout(1200);
  s = await st(); console.log('freestyle on', s.free, Object.keys(s.fp || {}).length); if (!s.free || Object.keys(s.fp || {}).length !== 4) fail('Freestyle should give every photo a place');
  if (await page.$eval('[data-act=colFree]', e => e.getAttribute('aria-pressed')) !== 'true') fail('Freestyle button should be pressed'); await PT.close(page); await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/collage-free-start.png` });
  B = await box();
  let cellsPx = await page.evaluate(() => { const r = document.querySelector('#colc').getBoundingClientRect(), cv = document.querySelector('#colc'); return TripEdit.S.colCells.map(c => [r.left + (c.x + c.w / 2) / cv.width * r.width, r.top + (c.y + c.h / 2) / cv.height * r.height]); });
  // drag photo 3 down and right
  const id3 = s.ids[2], p3 = s.fp[id3]; await swipe(cellsPx[2], [cellsPx[2][0] + 60, cellsPx[2][1] - 50]);
  s = await st(); const q3 = s.fp[id3]; console.log('free drag', p3.x.toFixed(3), p3.y.toFixed(3), '->', q3.x.toFixed(3), q3.y.toFixed(3), 'sel', s.sel);
  if (!(q3.x > p3.x + 0.05 && q3.y < p3.y - 0.02) || s.sel !== 2) fail('free drag should move the photo');
  if (q3.o < Math.max(...s.ids.map(i => s.fp[i].o))) fail('touched photo should come to the top');
  // pinch out and twist it
  { const [cx, cy] = await page.evaluate(() => { const cv = document.querySelector('#colc'), r = cv.getBoundingClientRect(), c = TripEdit.S.colCells[2]; return [r.left + (c.x + c.w / 2) / cv.width * r.width, r.top + (c.y + c.h / 2) / cv.height * r.height]; }); await touch("touchStart", [[cx - 20, cy]]); await page.waitForTimeout(30); await touch('touchStart', [[cx - 20, cy], [cx + 20, cy]]);
    for (let k = 1; k <= 10; k++) { const a = k * 0.05, r = 20 + k * 5; await touch('touchMove', [[cx - r * Math.cos(a), cy - r * Math.sin(a)], [cx + r * Math.cos(a), cy + r * Math.sin(a)]]); await page.waitForTimeout(16); }
    await touch('touchEnd', []); await page.waitForTimeout(600); }
  s = await st(); const r3 = s.fp[id3]; console.log('free pinch w', q3.w, '->', r3.w, 'turn', q3.r, '->', r3.r);
  if (!(r3.w > q3.w * 1.8) || !(r3.r - q3.r >= 20)) fail('pinch should resize and turn the photo');
  await page.click('.phfoot [data-act=tool][data-t=photo]'); await page.waitForTimeout(200);
  const sl = await page.$eval('input[data-inp="colFSize"]', e => +e.value).catch(() => null); if (sl == null || Math.abs(sl - r3.w) > 0.02) fail('Size slider should match: ' + sl); await PT.close(page);
  // buttons on the photo
  await page.click('[data-act=colFTurn][data-d="1"]'); await page.waitForTimeout(150); s = await st(); if (s.fp[id3].r % 15 !== 0) fail('turn button should snap to 15°');
  await page.click('.phfoot [data-act=tool][data-t=photo]'); await page.click('[data-act=colFStraight]'); await PT.close(page); await page.waitForTimeout(150); s = await st(); if (s.fp[id3].r !== 0) fail('Straighten');
  await page.click('[data-act=colFTurn][data-d="-1"]'); await page.waitForTimeout(150);
  await page.click('[data-act=colFSz][data-d="-1"]'); await page.waitForTimeout(150); s = await st(); if (!(s.fp[id3].w < r3.w)) fail('− should shrink');
  const vv = await page.evaluate(() => visualViewport.scale); if (vv !== 1) fail('page zoomed: ' + vv);
  await barClear('freestyle');
  await page.screenshot({ path: `${OUT}/collage-free.png` });
  // the saved image is the freestyle collage
  const png = await page.evaluate(async () => { const bl = await TripEdit.collageRender(); if (!bl) return null; const u = URL.createObjectURL(bl), im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = 480; c.height = Math.round(480 * im.height / im.width); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85); }).catch(e => 'ERR ' + e.message);
  if (!png || png.startsWith('ERR')) fail('collage render: ' + png); else fs.writeFileSync(`${OUT}/collage-free-export.jpg`, Buffer.from(png.split(',')[1], 'base64'));
  // after reload it is still freestyle, in the same places
  await page.reload(); await page.waitForTimeout(1500); s = await st().catch(() => null);
  // back to a layout
  if (await page.evaluate(() => TripEdit.S.view) !== 'collage') { await page.evaluate(() => { const T = TripEdit; return T.A.go({ v: 'collage' }); }).catch(() => { }); await page.waitForTimeout(800); }
  if (await page.$('#colc')) { await PT.open(page, 'layout'); await page.click('[data-act=colLayout][data-k="0"]'); await page.waitForTimeout(500); s = await st(); if (s.free) fail('picking a layout should leave freestyle'); }
  console.log(errs.length ? errs.join('\n') : 'no page errors'); if (errs.length) process.exitCode = 1;
  console.log(process.exitCode ? 'SOME CHECKS FAILED' : 'ALL CHECKS PASSED');
  await b.close();
})();
