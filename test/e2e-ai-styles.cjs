// AI art styles and sky swap (AI magic tab): the right op and options are sent, the whole-photo before/after shows,
// a second style starts again from the photo under the first (styles don't stack), and Undo AI goes back to the original.
// Run: python3 test/ai_styles_fixtures.py /tmp/ais && PORT=8097 AI_TEST_CODE=letmein FAKE_AI_IMAGE=/tmp/ais/after.png node test/mock-server.js &
//      node test/e2e-ai-styles.cjs
const { chromium } = require(process.env.PW || 'playwright');
const OUT = process.env.OUT || '/tmp';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push(m.text()); });
  // record what the app sends to /api/ai/edit (multipart bodies with files aren't visible to page.on('request'))
  await page.addInitScript(() => { const f0 = window.fetch; window.__sent = []; window.fetch = (u, o) => { if (String(u).includes('/api/ai/edit') && o?.body instanceof FormData) { const g = k => o.body.get(k); window.__sent.push({ op: g('op'), style: g('style'), sky: g('sky'), prompt: g('prompt'), bytes: g('image')?.size }); } return f0(u, o); }; });
  const sent = []; const pull = async () => { sent.length = 0; sent.push(...await page.evaluate(() => window.__sent)); };
  await page.goto('http://localhost:' + (process.env.PORT || 8097) + '/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
  await page.evaluate(() => localStorage.setItem('tripedit:aicode', 'letmein'));
  await page.setInputFiles('#photoPicker', (process.env.FIX || '/tmp/ais') + '/before.jpg'); await page.waitForSelector('[data-act=tool][data-t=ai]', { timeout: 60000 });
  // the on-device Art tab points to the AI styles
  await page.click('[data-act=tool][data-t=art]'); await page.waitForTimeout(300); ok(await page.locator('.tpanel [data-t=ai]').count() === 1, 'Art tab links to AI art styles');
  await page.click('.tpanel [data-t=ai]'); await page.waitForTimeout(300);
  await page.click('[data-act=eAiStyle][data-k=comic]'); await page.waitForTimeout(200);
  ok(/Make it Comic book/.test(await page.textContent('[data-act=aiStyle]')), 'style chip changes the button');
  await page.locator('.aibox', { hasText: 'AI art styles' }).screenshot({ path: OUT + '/styles-box.png' });
  await page.locator('.aibox', { hasText: 'Sky swap' }).screenshot({ path: OUT + '/sky-box.png' });
  await page.screenshot({ path: OUT + '/ai-tab.png', fullPage: true });
  await page.click('[data-act=aiStyle]'); await page.waitForSelector('#aiOk', { state: 'visible' }); ok(/as Comic book/.test(await page.textContent('body')), 'consent names the style'); await page.click('#aiOk');
  await page.waitForSelector('.ba canvas', { state: 'attached', timeout: 40000 }); await page.waitForTimeout(300);
  const ar = await page.evaluate(() => { const r = document.querySelector('.ba').getBoundingClientRect(); return r.width / r.height; });
  ok(Math.abs(ar - 4 / 3) < 0.05, 'whole-photo before/after keeps the photo shape ' + ar.toFixed(2));
  await page.$eval('#baR', el => { el.value = '45'; el.dispatchEvent(new Event('input')); }); await page.screenshot({ path: OUT + '/sky-diff.png' });
  await page.click('#baOk'); await page.waitForTimeout(800);
  await pull(); ok(sent[0]?.op === 'aistyle' && sent[0]?.style === 'comic', 'style request ' + JSON.stringify(sent[0]));
  let st = await page.evaluate(() => { const it = TripEdit.S.project.items[0]; return { op: it.aiOp, pre: it.preStyle, layer: !!it.aiLayer }; });
  ok(st.op === 'aistyle' && st.pre === false && st.layer, 'first style painted over the original ' + JSON.stringify(st));
  // a second style starts from the original again: the photo sent is the original size (same JPEG bytes), not the first style's result
  await page.click('[data-act=eAiStyle][data-k=anime]'); await page.click('[data-act=aiStyle]'); await page.click('#aiOk');
  await page.waitForSelector('#baOk', { state: 'visible', timeout: 40000 }); await page.click('#baOk'); await page.waitForTimeout(800);
  await pull(); ok(sent[1]?.style === 'anime' && sent[1].bytes === sent[0].bytes, 'second style sent the same source photo ' + sent[0].bytes + ' vs ' + sent[1].bytes);
  // sky swap with the user's own words
  await page.click('[data-act=eAiSky][data-k=stars]'); await page.fill('#aiSkyPrompt', 'monsoon clouds over the ghats'); await page.click('[data-act=aiSky]'); await page.waitForSelector('#aiOk', { state: 'visible' });
  ok(/monsoon clouds/.test(await page.textContent('body')), 'consent names the sky'); await page.click('#aiOk');
  await page.waitForSelector('#baOk', { state: 'visible', timeout: 40000 }); await page.click('#baOk'); await page.waitForTimeout(800);
  await pull(); ok(sent[2]?.op === 'sky' && sent[2]?.sky === 'stars' && sent[2]?.prompt === 'monsoon clouds over the ghats', 'sky request ' + JSON.stringify(sent[2]));
  st = await page.evaluate(() => { const it = TripEdit.S.project.items[0]; return { op: it.aiOp, pre: it.preStyle }; }); ok(st.op === 'sky' && st.pre === undefined, 'sky replaces the style record ' + JSON.stringify(st));
  await page.click('[data-act=aiUndo]'); await page.waitForTimeout(1000);
  st = await page.evaluate(() => { const it = TripEdit.S.project.items[0]; return { op: it.aiOp, layer: it.aiLayer }; }); ok(!st.op && !st.layer, 'undo back to the original');
  ok(!errs.length, 'no errors ' + JSON.stringify(errs)); await b.close();
})();
