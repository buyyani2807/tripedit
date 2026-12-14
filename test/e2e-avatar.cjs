// AI avatars (Premium AI): pick 1-4 photos, a style, a place and a shape -> one picture made in the cloud, kept on the device.
// The Comfy Router (Seedream) is faked by the mock server.
// Run: python3 test/ai_styles_fixtures.py /tmp/ais
//      PORT=8099 AI_TEST_CODE=letmein FAKE_AI_IMAGE=<any jpeg> node test/mock-server.js &
//      node test/e2e-avatar.cjs
const { chromium } = require(process.env.PW || 'playwright');
const PORT = process.env.PORT || 8099, OUT = process.env.OUT || '/tmp', URL0 = 'http://localhost:' + PORT + '/index.html', PHOTO = (process.env.FIX || '/tmp/ais') + '/before.jpg';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: +(process.env.DSF || 1) });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL0 + '#home'); await page.waitForSelector('.toolrow');
  ok(await page.locator('.ctile[data-act=avatar]').count() === 1, 'Home has an AI family avatars tile');
  await page.click('#tabbar [data-v=ai]'); await page.waitForSelector('.aihub');
  ok(await page.locator('.ahcard.k-cloud[data-tool=avatar]').count() === 1, 'AI tab lists AI avatars with the cloud tools');
  await page.screenshot({ path: OUT + '/avt-hub.png' });
  await page.click('[data-act=aiUse][data-k=avatar]'); await page.waitForSelector('.avatars');
  ok(/#avatar$/.test(page.url()), 'url is #avatar'); ok(await page.getAttribute('#tabbar [data-v=ai]', 'aria-current') === 'page', 'AI tab stays current');
  await page.waitForFunction(() => TripEdit.S.cfg && document.querySelector('#aiCodeIn'));
  ok(await page.locator('.aivform.off').count() === 1, 'locked until Premium AI or a tester code');
  await page.screenshot({ path: OUT + '/avt-locked.png', fullPage: true });
  await page.fill('#aiCodeIn', 'letmein'); await page.click('[data-act=aiCode]'); await page.waitForSelector('.avatars .ahst.on');
  await page.click('[data-act=avtMake]'); ok(/Add a photo/.test(await page.textContent('#toast')), 'asks for a photo first');
  // two people from two photos, travel poster of Goa, square
  for (let i = 0; i < 2; i++) { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=avtPick]')]); await fc.setFiles(PHOTO); await page.waitForFunction(n => document.querySelectorAll('.avtslot img').length === n, i + 1); }
  ok(/these 2 photos together/.test(await page.textContent('#avtph')), 'two photos: says AI puts everyone together');
  await page.click('[data-act=avtStyle][data-k=poster]'); ok(/poster’s title/.test(await page.textContent('#avtPlaceHint')), 'poster: place becomes the title');
  await page.fill('#avtPlace', 'Goa'); await page.click('[data-act=avtShape][data-k=square]');
  await page.screenshot({ path: OUT + '/avt-form.png', fullPage: true });
  await page.click('[data-act=avtMake]'); await page.waitForSelector('#aiOk');
  const dlg = await page.textContent('#dlg'); ok(/Seedream/.test(dlg) && /parent or guardian/.test(dlg), 'asks before sending, names the model, asks for consent of the people');
  await page.click('#aiOk'); await page.waitForSelector('.avtc img[src]', { timeout: 30000 });
  const sent = await (await page.request.get('http://localhost:' + PORT + '/__avatar')).json();
  ok(sent.image === 2 && sent.size === '2048x2048' && /"GOA"/.test(sent.prompt) && /recognisable/.test(sent.prompt), 'server sent 2 photos, square, Goa title, faces kept');
  ok(await page.locator('.avtslot img').count() === 2, 'photos stay on the form for another style');
  await page.click('[data-act=avtStyle][data-k=cartoon]'); await page.click('[data-act=avtMake]'); await page.click('#aiOk');
  await page.waitForFunction(() => document.querySelectorAll('.avtc img[src]').length === 2, null, { timeout: 30000 }); ok(true, 'second style made from the same photos');
  await page.evaluate(() => document.querySelector('#avtlist').scrollIntoView()); await page.screenshot({ path: OUT + '/avt-list.png' });
  // kept after reload; into a new trip; delete
  await page.reload(); await page.waitForSelector('.avtc img[src]'); ok(await page.locator('.avtc').count() === 2, 'avatars kept after reload');
  await page.click('.avtc [data-act=avtTrip] >> nth=0'); await page.waitForSelector('.aivtrips'); await page.click('.aivtrips [data-tid=""]');
  await page.waitForFunction(() => TripEdit.S.project?.items?.length === 1, null, { timeout: 20000 });
  ok(await page.evaluate(() => TripEdit.S.project.items[0].type) === 'photo', 'Add to a trip adds it as a photo');
  await page.click('#tabbar [data-v=ai]'); await page.click('[data-act=aiUse][data-k=avatar]'); await page.waitForSelector('.avtc img[src]');
  page.once('dialog', d => d.accept()); await page.click('.avtc [data-act=avtDel] >> nth=0'); await page.waitForTimeout(300); ok(await page.locator('.avtc').count() === 1, 'delete an avatar');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
