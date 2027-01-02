// Photo editor: Portrait > Skin, Portrait > Face finish, Noise. Needs the 8091 server (python3 -m http.server 8091 -d public) and in
// PHOTOS (default /tmp/ptest): obama.jpg (see make_bestshot.py) and n/noisy.jpg + n/clean.jpg (make_noisy.py). Writes images to OUT.
const { chromium } = require('playwright');
const PT = require('./_tools.cjs');
const path = require('path'), fs = require('fs'), OUT = process.env.OUT || '/tmp', PH = process.env.PHOTOS || '/tmp/ptest';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const setup = async (b, vp) => {
  const page = await b.newPage({ viewport: vp, deviceScaleFactor: 2 }), errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|TensorFlow Lite/.test(m.text())) errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' }); await page.evaluate(() => localStorage.setItem('tripedit:plan', 'premium'));
  // helpers inside the page: the saved photo as pixels, and how much a box (fractions) differs between two of them
  await page.evaluate(() => { const T = TripEdit; window.cur = () => T.itemById(T.S.edit.id);
    window.saved = async strip => { const r = await T.renderPhoto(cur(), T.S.project, 0, !!strip), m = await createImageBitmap(r.blob), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const x = c.getContext('2d'); x.drawImage(m, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
    window.diff = (a, b, [x0, y0, x1, y1]) => { let s = 0, n = 0; for (let y = Math.floor(y0 * a.height); y < y1 * a.height; y++) for (let x = Math.floor(x0 * a.width); x < x1 * a.width; x++) { const i = (y * a.width + x) * 4; for (let k = 0; k < 3; k++) s += Math.abs(a.data[i + k] - b.data[i + k]); n += 3; } return s / n; };
    window.box = pts => { const u = pts.map(p => p[0]), v = pts.map(p => p[1]); return [Math.min(...u), Math.min(...v), Math.max(...u), Math.max(...v)]; }; });
  return { page, errs, tool: async t => { await PT.open(page, t); await page.waitForTimeout(300); } };
};
const picked = (page, k, v) => page.waitForFunction(([k, v]) => cur().edit[k].k === v && document.querySelector('#busy')?.hidden, [k, v], { timeout: 90000 }).then(() => page.waitForTimeout(700));
const portrait = async b => {
  const { page, errs, tool } = await setup(b, { width: 390, height: 844 });
  await page.setInputFiles('#photoPicker', path.join(PH, 'obama.jpg')); await page.waitForSelector('#ec', { timeout: 60000 });
  await page.evaluate(async () => { cur().enhOff = true; delete cur().edit.skin; delete cur().edit.fin; delete cur().edit.nr; TripEdit.viewEdit(); window.base = await saved(); }); ok(true, 'a photo saved before these tools existed opens');
  await tool('portrait'); await page.click('[data-act=eSkin][data-k=smooth]'); await picked(page, 'skin', 'smooth');
  let r = await page.evaluate(async () => { const a = await saved(), f = cur().edit.retouch.faces[0], o = box(f.o), h = o[3] - o[1], fore = [o[0] + (o[2] - o[0]) * 0.3, o[1] + h * 0.08, o[0] + (o[2] - o[0]) * 0.7, o[1] + h * 0.2]; return { n: cur().edit.retouch.faces.length, map: cur().edit.retouch.map.length, skin: diff(a, base, fore), eye: diff(a, base, box(f.l)), jacket: diff(a, base, [0.3, 0.8, 0.6, 0.95]), wall: diff(a, base, [0.02, 0.02, 0.2, 0.1]) }; });
  console.log(r); ok(r.n === 1 && r.map === 16384, 'face and skin area found'); ok(r.skin > 1.2, 'forehead smoothed'); ok(r.eye < r.skin / 2, 'eyes kept'); ok(r.jacket < 0.3 && r.wall < 0.3, 'clothes and background untouched');
  await page.screenshot({ path: `${OUT}/rt-skin-phone.png` });
  await page.click('[data-act=eSkinView]'); await page.waitForTimeout(500);
  const area = await page.evaluate(() => { const c = document.querySelector('#ec'), o = box(cur().edit.retouch.faces[0].o), at = (u, v) => [...c.getContext('2d').getImageData(u * c.width, v * c.height, 1, 1).data].slice(0, 3).reduce((a, b) => a + b); return [at((o[0] + o[2]) / 2, o[1] + (o[3] - o[1]) * 0.15), at(0.1, 0.05)]; }); ok(area[0] > 300 && area[1] < 160, 'skin area view: face lit, wall dark ' + area); await page.click('[data-act=eSkinView]');
  // slider, then undo
  await page.locator('[data-k="skin.big"]').fill('1'); await page.waitForTimeout(500); ok(await page.evaluate(() => cur().edit.skin.big) === 1, 'slider sets large texture'); await page.click('[data-act=editUndo]'); await page.waitForTimeout(500); ok(await page.evaluate(() => cur().edit.skin.big) < 1, 'undo');
  // face finish on its own
  await page.click('[data-act=eSkin][data-k=none]'); await picked(page, 'skin', 'none'); await page.click('[data-act=ePTab][data-v=finish]'); await page.click('[data-act=eFin][data-k=wedding]'); await picked(page, 'fin', 'wedding');
  await page.screenshot({ path: `${OUT}/rt-finish-phone.png` });
  r = await page.evaluate(async () => { const a = await saved(), f = cur().edit.retouch.faces[0], s = await saved(true); return { lips: diff(a, base, box(f.lo)), face: diff(a, base, box(f.o)), out: diff(a, base, [0.02, 0.02, 0.2, 0.1]), strip: diff(s, base, [0, 0, 1, 1]) }; });
  console.log(r); ok(r.lips > 1.5 && r.face > 0.5 && r.out < 0.3, 'finishing stays on the face'); ok(r.strip < 0.05, 'export without Premium edits drops it');
  await page.click('[data-act=eLip][data-k=coral]'); ok(await page.evaluate(() => cur().edit.fin.lipc) === 'coral', 'lip colour');
  // a turn and a flip carry the face and the skin area along
  await page.click('[data-act=eFin][data-k=none]'); await page.click('[data-act=ePTab][data-v=skin]'); await page.click('[data-act=eSkin][data-k=smooth]'); await picked(page, 'skin', 'smooth');
  await tool('crop'); await page.click('[data-act=geoTurn][data-k="90"]'); await page.waitForTimeout(500);
  r = await page.evaluate(async () => { const e = cur().edit, k = e.skin, on = await saved(); e.skin = TripEdit.defEdit().skin; const off = await saved(); e.skin = k; const o = box(e.retouch.faces[0].o), w = o[2] - o[0], h = o[3] - o[1]; return { fore: diff(on, off, [o[0] + w * 0.8, o[1] + h * 0.3, o[0] + w * 0.92, o[1] + h * 0.7]), rest: diff(on, off, [0.02, 0.02, 0.2, 0.2]), pts: Object.keys(e.retouch.faces[0]).length }; });
  console.log(r); ok(r.fore > 1.2 && r.rest < 0.3 && r.pts > 8, 'skin area follows a quarter turn');
  ok(!errs.length, 'portrait: no errors ' + JSON.stringify(errs)); await page.close();
};
const noise = async b => {
  const { page, errs, tool } = await setup(b, { width: 390, height: 844 });
  await page.setInputFiles('#photoPicker', path.join(PH, 'n/noisy.jpg')); await page.waitForSelector('#ec', { timeout: 60000 }); await page.evaluate(() => { cur().enhOff = true; });
  await tool('noise'); await page.waitForFunction(() => /Noise in this photo/.test(document.querySelector('#nrLvl')?.textContent)); console.log(await page.textContent('#nrLvl')); ok(/high/.test(await page.textContent('#nrLvl')), 'noise measured');
  await page.click('[data-act=eNr][data-k=auto]'); await picked(page, 'nr', 'auto');
  const clean = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(PH, 'n/clean.jpg')).toString('base64');
  const db = await page.evaluate(async u => { const m = await createImageBitmap(await (await fetch(u)).blob()), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const x = c.getContext('2d'); x.drawImage(m, 0, 0); const ref = x.getImageData(0, 0, c.width, c.height).data, p = d => { let s = 0; for (let i = 0; i < ref.length; i++) s += (d[i] - ref[i]) ** 2; return 10 * Math.log10(65025 / (s / (ref.length * 0.75))); }; return [p((await saved(true)).data), p((await saved()).data)]; }, clean);
  ok(db[1] - db[0] > 5, `closer to the clean photo: ${db.map(v => v.toFixed(1))} dB`);
  const b0 = await page.evaluate(() => document.querySelector('#nrB').toDataURL()); const B = await page.locator('#em').boundingBox(); await page.mouse.click(B.x + B.width * 0.7, B.y + B.height * 0.3); await page.waitForTimeout(1200); ok(b0 !== await page.evaluate(() => document.querySelector('#nrB').toDataURL()), 'tapping the photo moves the close-up');
  await page.locator('.nrl').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${OUT}/rt-noise-phone.png` });
  await page.locator('[data-k="nr.lum"]').fill('0.3'); await page.waitForTimeout(900); ok(await page.evaluate(() => cur().edit.nr.lum) === 0.3, 'grain slider');
  // without Premium: preview note
  await page.evaluate(() => { localStorage.removeItem('tripedit:plan'); TripEdit.viewEdit(); }); ok(/Noise cleanup/.test(await page.textContent('.note.warn')), 'free plan sees the Premium note');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits the phone width'); ok(!errs.length, 'noise: no errors ' + JSON.stringify(errs)); await page.close();
};
const desktop = async b => {
  const { page, errs, tool } = await setup(b, { width: 1280, height: 860 }); await page.setInputFiles('#photoPicker', path.join(PH, 'obama.jpg')); await page.waitForSelector('#ec', { timeout: 60000 });
  await tool('portrait'); await page.click('[data-act=ePTab][data-v=finish]'); await page.click('[data-act=eFin][data-k=natural]'); await picked(page, 'fin', 'natural'); await page.screenshot({ path: `${OUT}/rt-desktop.png` }); ok(!errs.length, 'desktop: no errors ' + JSON.stringify(errs)); await page.close();
};
(async () => { const b = await chromium.launch(); await portrait(b); await noise(b); await desktop(b); await b.close(); })();
