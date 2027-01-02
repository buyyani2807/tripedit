// Instant photos (instant-film prints, photo dump, developing video).
// Needs the 8091 server (python3 -m http.server 8091 -d public) and a few JPEGs in PHOTOS (default /tmp/insph). Writes images to OUT.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const PT = require('./_tools.cjs');
const fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp', PH = process.env.PHOTOS || '/tmp/insph';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|TensorFlow Lite/.test(m.text())) errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('.ctile.t12', { state: 'attached' });
  await page.evaluate(() => document.querySelector('.create')?.classList.add('in'));
  await page.locator('.ctile.t12').scrollIntoViewIfNeeded(); await page.waitForTimeout(800); await page.locator('.ctile.t12').screenshot({ path: `${OUT}/ins-tile-phone.png` });
  await page.click('.ctile.t12'); await page.waitForSelector('#inspick', { state: 'attached' });
  ok(await page.evaluate(() => location.hash) === '#instant', 'opens at #instant');
  const files = fs.readdirSync(PH).filter(f => /\.jpe?g$/i.test(f)).map(f => path.join(PH, f));
  await page.setInputFiles('#inspick', files); await page.waitForSelector('canvas[data-insi]');
  await page.waitForFunction(n => document.querySelectorAll('canvas[data-insi]').length === n, files.length);
  // a place on the first photo: the caption says it
  await page.evaluate(() => { const T = TripEdit, p = T.INS.photos[0]; p.lat = 15.55; p.lon = 73.75; p.exif = true; p.time = Date.UTC(2026, 11, 12, 10); p.cap = ''; });
  const cap = await page.evaluate(() => { const T = TripEdit, p = T.INS.photos[0]; return T.placeAt(p.lat, p.lon)?.name; });
  console.log('place', cap);
  const sizes = async () => page.evaluate(() => ['square', 'mini', 'wide'].map(fmt => { const { c, pic } = TripEdit.insCard(TripEdit.INS.photos[0], { fmt, w: 600 }); return [fmt, c.width, c.height, +(pic.w / pic.h).toFixed(3)]; }));
  const sz = await sizes(); console.log(JSON.stringify(sz));
  ok(sz[0][3] === 1 && sz[0][2] > sz[0][1], 'square print taller than wide, square picture');
  ok(Math.abs(sz[1][3] - 46 / 62) < 0.01 && Math.abs(sz[1][1] / sz[1][2] - 54 / 86) < 0.03, 'mini print close to 54x86');
  ok(Math.abs(sz[2][1] / sz[2][2] - 108 / 86) < 0.03, 'wide print close to 108x86');
  await page.fill('input[data-insc="0"]', 'goa with the gang ✌️'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => TripEdit.INS.photos[0].cap) === 'goa with the gang ✌️', 'caption typed');
  await page.screenshot({ path: `${OUT}/ins-form-phone.png` });
  // drag moves the photo inside its frame
  const cv = page.locator('canvas[data-insi="1"]'), bb = await cv.boundingBox(), fx0 = await page.evaluate(() => TripEdit.INS.photos[1].fx);
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height * 0.4); await page.mouse.down(); await page.mouse.move(bb.x + bb.width / 2 + 40, bb.y + bb.height * 0.4, { steps: 5 }); await page.mouse.up();
  const fx1 = await page.evaluate(() => TripEdit.INS.photos[1].fx); ok(fx1 < fx0, `drag right moves the photo right (fx ${fx0} -> ${fx1.toFixed(2)})`);
  // looks and frames
  for (const [fr, lk, fmt] of [['pink', 'flash', 'mini'], ['black', 'bw', 'square'], ['mint', 'vintage', 'wide'], ['white', 'classic', 'square']]) {
    await PT.open(page, 'frame'); await page.click(`[data-act=insFrame][data-k=${fr}]`); await PT.open(page, 'look'); await page.click(`[data-act=insLook][data-k=${lk}]`); await PT.open(page, 'film'); await page.click(`[data-act=insFmt][data-k=${fmt}]`); await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/ins-prints-${lk}.png` });
  }
  // full-size print files
  await PT.close(page); const dl = []; page.on('download', d => dl.push(d));
  await page.click('.phtop [data-act=insSave]'); for (let i = 0; i < 60 && dl.length < files.length; i++) await page.waitForTimeout(500);
  ok(dl.length === files.length, `saves ${dl.length} prints`);
  if (dl[0]) await dl[0].saveAs(`${OUT}/ins-print-1.jpg`);
  // photo dumps on each backdrop
  await PT.open(page, 'dump');
  for (const [bg, shape] of [['wood', '4:5'], ['cork', '4:5'], ['lights', '9:16'], ['linen', '4:5'], ['pink', '9:16']]) {
    await page.click(`[data-act=insBg][data-k=${bg}]`); await page.click(`[data-act=insShape][data-k="${shape}"]`); await page.click('[data-act=insDump]');
    await page.waitForSelector('img.insout', { timeout: 30000 });
    const b64 = await page.evaluate(async () => { const b = TripEdit.INS.dump.blob, r = new FileReader(); return new Promise(res => { r.onload = () => res(r.result.split(',')[1]); r.readAsDataURL(b); }); });
    fs.writeFileSync(`${OUT}/ins-dump-${bg}.jpg`, Buffer.from(b64, 'base64'));
    const dim = await page.evaluate(() => [document.querySelector('img.insout').naturalWidth, document.querySelector('img.insout').naturalHeight]);
    ok(dim[0] === 1080 && dim[1] === (shape === '4:5' ? 1350 : 1920), `dump ${bg} ${shape} ${dim}`);
  }
  // a few frames of the developing video, then the real recording
  const frames = await page.evaluate(async () => {
    const T = TripEdit, c = document.createElement('canvas'); c.width = 540; c.height = 960; const F = await T.insFilmPrep(540, 960), out = [];
    for (const t of [0.7, 1.4, 2.0, 2.9, 3.6, F.dur - 0.1]) { T.insFilmFrame(c.getContext('2d'), F, t); out.push(c.toDataURL('image/jpeg', 0.85).split(',')[1]); }
    return out;
  });
  frames.forEach((f, i) => fs.writeFileSync(`${OUT}/ins-film-${i}.jpg`, Buffer.from(f, 'base64')));
  await PT.open(page, 'video'); const t0 = Date.now(); await page.click('[data-act=insFilm]'); await page.waitForSelector('video.insout', { timeout: 90000 });
  const v = await page.evaluate(async () => { const f = TripEdit.INS.film, el = document.querySelector('video.insout'); await new Promise(r => el.readyState >= 1 ? r() : el.addEventListener('loadedmetadata', r, { once: true })); return { type: f.blob.type, size: f.blob.size, w: el.videoWidth, h: el.videoHeight }; });
  console.log('video', JSON.stringify(v), (Date.now() - t0) + ' ms'); ok(v.size > 100000 && v.w === 1080 && v.h === 1920, 'developing video recorded 1080x1920');
  const vb = await page.evaluate(async () => { const r = new FileReader(); return new Promise(res => { r.onload = () => res(r.result.split(',')[1]); r.readAsDataURL(TripEdit.INS.film.blob); }); });
  fs.writeFileSync(`${OUT}/ins-video.${v.type.includes('mp4') ? 'mp4' : 'webm'}`, Buffer.from(vb, 'base64'));
  await page.screenshot({ path: `${OUT}/ins-screen-phone.png`, fullPage: true });
  // Back goes to Home
  await page.goBack(); await page.waitForTimeout(500); ok(await page.evaluate(() => TripEdit.S.view) === 'home', 'Back returns to Home');
  // desktop tile layout
  const d = await b.newPage({ viewport: { width: 1280, height: 900 } }); await d.goto('http://localhost:8091/index.html#home'); await d.waitForSelector('.create');
  await d.evaluate(() => document.querySelector('.create').classList.add('in')); await d.waitForTimeout(900); await d.locator('.create').screenshot({ path: `${OUT}/ins-tiles-desktop.png` });
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
