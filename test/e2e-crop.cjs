// Crop & rotate: the photo editor's Crop & rotate tool and the Reel Studio clip crop.
// Needs the 8091 server and clips in /home/user/vtest. Writes images to OUT.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp', V = '/home/user/vtest';
const ok = (c, m) => console.log((c ? 'ok: ' : 'FAIL: ') + m);
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
  await page.setInputFiles('#photoPicker', path.join(V, 'photo1.jpg')); await page.waitForSelector('[data-act=tool][data-t=crop]', { timeout: 60000 });
  const size = () => page.evaluate(async () => { const T = TripEdit, it = T.S.project.items[0], r = await T.renderPhoto(it, T.S.project, 0, false), bm = await createImageBitmap(r.blob); return [bm.width, bm.height]; });
  const s0 = await size(); console.log('original', s0);
  await page.click('[data-act=tool][data-t=crop]'); await page.click('[data-act=geoAsp][data-v="1:1"]'); await page.waitForTimeout(400);
  await page.locator('#stage').screenshot({ path: `${OUT}/crop-photo-box.png` });
  let s1 = await size(); ok(Math.abs(s1[0] - s1[1]) <= 2 && s1[1] === s0[1], '1:1 crop ' + s1);
  // drag the bottom-right corner inwards, then move the box
  const bb = await page.locator('#em').boundingBox(), geo = () => page.evaluate(() => JSON.parse(JSON.stringify(TripEdit.S.project.items[0].edit.geo)));
  let g = await geo(); const cx = bb.x + (g.c.x + g.c.w) * bb.width - 3, cy = bb.y + (g.c.y + g.c.h) * bb.height - 3;
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 60, cy - 60, { steps: 5 }); await page.mouse.up();
  g = await geo(); ok(g.c.w < 0.74 && Math.abs(g.c.w * s0[0] - g.c.h * s0[1]) < 4, 'corner drag keeps 1:1 ' + JSON.stringify(g.c));
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down(); await page.mouse.move(bb.x + bb.width / 2 - 40, bb.y + bb.height / 2, { steps: 4 }); await page.mouse.up();
  const g2 = await geo(); ok(g2.c.x < g.c.x, 'box moves');
  await page.click('[data-act=geoAsp][data-v=free]'); await page.click('[data-act=geoTurn][data-k="90"]'); await page.waitForTimeout(300);
  await page.click('[data-act=geoAsp][data-v=orig]'); await page.waitForTimeout(300);
  let s2 = await size(); ok(s2[0] === s0[1] && s2[1] === s0[0], 'rotate right swaps sides ' + s2);
  await page.click('[data-act=geoFlip][data-k=h]');
  await page.$eval('[data-inp=geoA]', el => { el.value = '6'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(400); g = await geo(); ok(g.a === 6 && g.fh && g.r === 90, 'straighten and flip ' + JSON.stringify(g));
  await page.locator('#stage').screenshot({ path: `${OUT}/crop-photo-straighten.png` });
  await page.click('[data-act=geoAsp][data-v="4:5"]'); await page.click('[data-act=tool][data-t=adjust]'); await page.waitForTimeout(500);
  const ec = await page.$eval('#ec', c => [c.width, c.height]); ok(Math.abs(ec[0] / ec[1] - 0.8) < 0.01, 'stage shows the 4:5 crop ' + ec);
  await page.screenshot({ path: `${OUT}/crop-photo-done.png` });
  // undo goes back
  await page.click('[data-act=editUndo]'); g = await geo(); ok(g.asp === 'orig', 'undo');
  // Reel Studio
  await page.goto('about:blank'); await page.goto('http://localhost:8091/index.html#studio'); await page.waitForSelector('#vpick', { state: 'attached' });
  await page.evaluate(() => { TripEdit.V.asr = async () => ({ chunks: [] }); TripEdit.V.opt.cap = 'off'; });
  await page.setInputFiles('#vpick', ['broll1.webm', 'broll2.webm', 'photo1.jpg'].map(f => path.join(V, f)));
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 });
  await page.click('.tlc[data-i="0"]'); await page.click('[data-act=vTool][data-t=crop]');
  await page.$eval('[data-inp=vCropN][data-k=z]', el => { el.value = '2'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.click('[data-act=vCropTurn][data-d="90"]'); await page.waitForTimeout(800); await page.waitForFunction(() => TripEdit.V.poster && document.querySelector('#vpv')._drag); await page.waitForTimeout(500);
  const pc = await page.locator('#vpv'); await pc.evaluate(el => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); const pb = await pc.boundingBox().catch(() => null);
  if (pb) { await page.mouse.move(pb.x + pb.width * 0.4, pb.y + pb.height * 0.7); await page.mouse.down(); await page.mouse.move(pb.x + pb.width * 0.4 + 50, pb.y + pb.height * 0.7, { steps: 4 }); await page.mouse.up(); }
  const cr = await page.evaluate(() => TripEdit.V.plan.segs[0].crop); ok(cr && cr.z === 2 && cr.r === 90, 'clip crop ' + JSON.stringify(cr)); ok(!pb || cr.fx < 0.5, 'drag pans the clip');
  await page.waitForTimeout(600); if (pb) await pc.screenshot({ path: `${OUT}/crop-clip.png` });
  const fr = await page.evaluate(async () => { const T = TripEdit, P = T.V.plan, c = document.createElement('canvas'); c.width = 270; c.height = 480; const p = new T.VlogPlayer(c, P, null, null, {}); const t = P.segs[0].start + 0.3; for (let k = 0; k < 60 && !p.frame(t, false); k++) await new Promise(r => setTimeout(r, 50)); const r = p.ready.get(p.i); if (r?.v && r.v.seeking) await new Promise(r2 => r.v.addEventListener('seeked', r2, { once: true })); p.frame(t, false); return c.toDataURL('image/jpeg', 0.8); });
  fs.writeFileSync(`${OUT}/crop-clip-frame.jpg`, Buffer.from(fr.split(',')[1], 'base64'));
  console.log(errs.length ? 'FAIL errors ' + JSON.stringify(errs) : 'ok: no errors'); await b.close();
})();
