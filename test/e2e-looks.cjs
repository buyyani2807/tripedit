// New filters and effects: Reel Studio frames, the photo editor's Effects tab and the collage filter/effect.
// Needs the 8091 server and clips in /home/user/vtest. Writes images to OUT.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const PT = require('./_tools.cjs');
const fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp', V = '/home/user/vtest';
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html#studio'); await page.waitForSelector('#vpick', { state: 'attached' });
  await page.evaluate(() => { TripEdit.V.asr = async () => ({ chunks: [] }); TripEdit.V.opt.cap = 'off'; });
  await page.setInputFiles('#vpick', ['broll1.webm', 'broll2.webm', 'photo1.jpg'].map(f => path.join(V, f)));
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 });
  await page.click('.tlc[data-i="0"]'); await page.click('[data-act=vTool][data-t=fx]'); await page.click('[data-act=vSet][data-k=fx][data-v=dust]');
  await page.locator('.vsok:visible').first().click(); await page.waitForTimeout(250); await page.click('[data-act=vTool][data-t=look]'); await page.click('[data-act=vSet][data-k=look][data-v=gold]');
  const combos = [['gold', 'dust'], ['green', 'date'], ['instant', 'glow'], ['y2k', 'prism'], ['moody', 'strobe'], ['sunset', 'leak'], ['bolly', 'grain'], ['neon', 'glitch']];
  const frames = await page.evaluate(async combos => {
    const T = TripEdit, P = T.V.plan; P.segs.forEach((g, i) => { const [l, f] = combos[i % combos.length]; g.look = l; g.fx = f; g.tr = 'none'; }); T.vFlatten(P);
    const c = document.createElement('canvas'); c.width = 270; c.height = 480; const p = new T.VlogPlayer(c, P, null, null, {}), out = [];
    for (const sg of P.segs.slice(0, 8)) { const t = sg.start + Math.min(0.5, sg.dur / 2); let ok = false; for (let k = 0; k < 60 && !ok; k++) { ok = p.frame(t, false); if (!ok) await new Promise(r => setTimeout(r, 50)); } const r = p.ready.get(p.i); if (r?.v && r.v.seeking) await new Promise(r2 => r.v.addEventListener('seeked', r2, { once: true })); p.frame(t, false); out.push([sg.look + '+' + sg.fx, c.toDataURL('image/jpeg', 0.8)]); }
    return out;
  }, combos);
  frames.forEach(([n, d], i) => fs.writeFileSync(`${OUT}/look-${i}-${n}.jpg`, Buffer.from(d.split(',')[1], 'base64'))); console.log('video frames', frames.map(f => f[0]));
  const ex = process.env.SKIP_EXPORT ? 1 : await page.evaluate(async () => { await TripEdit.A.vExport(); return TripEdit.V.out ? TripEdit.V.out.blob.size : 0; }); console.log(ex ? 'ok: export ' + ex : 'FAIL export');
  // photo editor
  await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
  await page.setInputFiles('#photoPicker', path.join(V, 'photo1.jpg')); await page.waitForSelector('[data-act=tool][data-t=fx]', { timeout: 60000 });
  await PT.open(page, 'fx'); await page.waitForSelector('canvas[data-fx=vhs]'); await page.waitForTimeout(500);
  await page.click('[data-act=eFx][data-f=date]'); await page.waitForTimeout(800);
  const fx = await page.evaluate(() => { const it = TripEdit.S.project.items[0]; return it.edit.fx; }); console.log('photo fx', JSON.stringify(fx));
  await page.screenshot({ path: `${OUT}/photo-fx-panel.png`, fullPage: false });
  await PT.open(page, 'style'); await page.click('[data-act=eStyle][data-s=teal]'); await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/photo-filter-panel.png` });
  const saved = await page.evaluate(async () => { const T = TripEdit, it = T.S.project.items[0]; const r = await T.renderPhoto(it, T.S.project, 0, false); return r.blob.size; }); console.log(saved > 10000 ? 'ok: photo render ' + saved : 'FAIL photo render');
  const full = await page.evaluate(async () => { const T = TripEdit, it = T.S.project.items[0]; const r = await T.renderPhoto(it, T.S.project, 0, false); const fr = new FileReader(); return await new Promise(res => { fr.onload = () => res(fr.result); fr.readAsDataURL(r.blob); }); });
  fs.writeFileSync(`${OUT}/photo-full.jpg`, Buffer.from(full.split(',')[1], 'base64'));
  // collage
  await page.evaluate(() => TripEdit.A.editDone && TripEdit.A.editDone()); await page.waitForTimeout(500);
  await page.setInputFiles('#photoPicker', [path.join(V, 'photo1.jpg'), path.join(V, 'photo1.jpg')]); await page.waitForTimeout(3000);
  await page.evaluate(() => TripEdit.A.go({ v: 'collage' })); await page.waitForSelector('#colc', { timeout: 20000 });
  await PT.open(page, 'style'); await page.click('[data-act=colLook][data-v=instant]'); await PT.open(page, 'fx'); await page.click('[data-act=colFx][data-v=dust]'); await page.waitForTimeout(2500);
  await page.locator('#colc').screenshot({ path: `${OUT}/collage-fx.png` });
  // a Premium filter on the collage asks first (test mode: Start Premium unlocks it)
  await page.evaluate(() => { window._cb = TripEdit.collageRender(); }); await page.waitForSelector('#pwBuy', { timeout: 10000 }); console.log('ok: paywall for a Premium filter'); await page.click('#pwBuy');
  const cb = await page.evaluate(async () => { const b = await window._cb; return b ? b.size : 0; }); console.log(cb > 10000 ? 'ok: collage render ' + cb : 'FAIL collage render');
  console.log(errs.length ? 'FAIL errors ' + JSON.stringify(errs) : 'ok: no errors'); await b.close();
})();
