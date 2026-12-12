// AI magic: enhance sends the photo, turns on the colour fix, shows the zoomed before/after, and "Hold to compare" shows the real original.
// Run: python3 test/ai_magic_fixtures.py /tmp/aim && PORT=8096 AI_TEST_CODE=letmein FAKE_AI_DELAY=12000 FAKE_AI_IMAGE=/tmp/aim/after.png node test/mock-server.js &
//      node test/e2e-ai-magic.cjs   (the fake AI waits 12 s, so the streamed answer with keep-alive newlines is exercised)
const { chromium } = require(process.env.PW || 'playwright'); const fs = require('fs');
const OUT = process.env.OUT || '/tmp';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push(m.text()); });
  let sent = null;
  page.on('request', q => { if (q.url().includes('/api/ai/edit')) sent = q.postData()?.length || 1; });
  await page.goto('http://localhost:' + (process.env.PORT || 8096) + '/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
  await page.evaluate(() => localStorage.setItem('tripedit:aicode', 'letmein'));
  await page.setInputFiles('#photoPicker', (process.env.FIX || '/tmp/aim') + '/before.jpg'); await page.waitForSelector('[data-act=tool][data-t=ai]', { timeout: 60000 });
  await page.click('[data-act=tool][data-t=ai]'); await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/panel.png' });
  await page.click('[data-act=aiRestore]'); await page.click('#aiOk');
  await page.waitForSelector('.ba canvas', { state: 'attached', timeout: 40000 }); const baW = await page.evaluate(() => document.querySelector('.ba').getBoundingClientRect().width); ok(baW > 200, 'before/after box visible ' + baW); await page.waitForTimeout(300);
  await page.screenshot({ path: OUT + '/diff.png' });
  await page.$eval('#baR', el => { el.value = '20'; el.dispatchEvent(new Event('input')); }); await page.screenshot({ path: OUT + '/diff20.png' });
  ok(!!sent, 'photo sent'); 
  await page.click('#baOk'); await page.waitForTimeout(1500);
  const st = await page.evaluate(() => { const it = TripEdit.S.project.items[0]; return { auto: it.edit.auto, layer: it.aiLayer, orig: !!TripEdit.S.edit.orig, ow: TripEdit.S.edit.orig?.width, bw: TripEdit.S.edit.base?.width }; });
  console.log(st); ok(st.auto && st.layer && st.orig, 'auto colour on, layer set, original kept for compare');
  const avg = () => page.evaluate(() => { const c = document.querySelector('#ec'), x = c.getContext('2d'), d = x.getImageData(c.width * 0.45, c.height * 0.35, 40, 40).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += Math.abs(d[i] - d[i + 4 < d.length ? i + 4 : i]); return s; });
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(200); const after = await avg(); await page.screenshot({ path: OUT + '/editor-after.png' });
  const box = await page.locator('#cmpBtn').boundingBox(); await page.mouse.move(box.x + 5, box.y + 5); await page.mouse.down(); await page.waitForTimeout(200);
  const before = await avg(); await page.screenshot({ path: OUT + '/editor-before.png' }); await page.mouse.up();
  console.log('edge energy before/after', before, after); ok(after > before * 1.3, 'compare shows the real original');
  ok(!errs.length, 'no errors ' + JSON.stringify(errs)); await b.close();
})();
