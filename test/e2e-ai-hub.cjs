// AI tools screen (/#ai, tab "AI"): every AI tool in one place; a tool + a photo opens the editor on that tool.
// Run: python3 test/ai_styles_fixtures.py /tmp/ais && PORT=8097 AI_TEST_CODE=letmein FAKE_AI_IMAGE=/tmp/ais/after.png node test/mock-server.js &
//      node test/e2e-ai-hub.cjs
const { chromium } = require(process.env.PW || 'playwright');
const PT = require('./_tools.cjs');
const OUT = process.env.OUT || '/tmp', URL0 = 'http://localhost:' + (process.env.PORT || 8097) + '/index.html', PHOTO = (process.env.FIX || '/tmp/ais') + '/before.jpg';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const page = await b.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL0 + '#home'); await page.waitForSelector('.toolrow');
  ok(await page.locator('#tabbar button').count() === 5, 'tab bar has 5 tabs');
  ok(await page.locator('.toolrow [data-act=aiHub]').count() === 1 && await page.locator('.aisec [data-act=aiHub]').count() === 1, 'Home links to All AI tools');
  await page.click('#tabbar [data-v=ai]'); await page.waitForSelector('.aihub');
  ok(/#ai$/.test(page.url()), 'url is #ai'); ok(await page.getAttribute('#tabbar [data-v=ai]', 'aria-current') === 'page', 'AI tab is current');
  ok(await page.locator('.ahcard.k-cloud').count() === 9 && await page.locator('.ahcard.k-prem, .ahcard.k-free').count() === 14 && await page.locator('.ahcard.k-go').count() === 4, 'all 27 tools listed');
  await page.waitForFunction(() => TripEdit.S.cfg && document.querySelector('#aiCodeIn')); // config arrives after the first paint
  ok(await page.locator('.ahc').count() === 0, 'no style chips before Premium AI is on');
  await page.screenshot({ path: OUT + '/hub-phone-locked.png', fullPage: true });
  // cloud tool without Premium AI goes to the Premium AI plan (payments are on in the mock), not the photo picker
  await page.click('[data-act=aiUse][data-k=sky]'); await page.waitForTimeout(300); ok(await page.evaluate(() => TripEdit.S.view) === 'plans', 'locked cloud tool opens Premium');
  await page.click('#tabbar [data-v=ai]'); await page.waitForSelector('#aiCodeIn');
  // tester code from this screen
  await page.fill('#aiCodeIn', 'letmein'); await page.click('[data-act=aiCode]'); await page.waitForSelector('.ahst.on');
  ok(await page.locator('.ahb.c', { hasText: 'free for testers' }).count() === 9, 'cloud badges show the cost');
  await page.screenshot({ path: OUT + '/hub-phone.png', fullPage: true });
  // stop tester access: forgets only the code, then the code box comes back
  ok(await page.locator('.ahst.on [data-act=aiCodeOff]').count() === 1, 'Stop tester access button shown');
  await page.evaluate(() => localStorage.setItem('tripedit:keep-check', '1'));
  await page.click('[data-act=aiCodeOff]'); await page.waitForSelector('#aiCodeIn');
  ok(await page.evaluate(() => localStorage.getItem('tripedit:aicode') === null && localStorage.getItem('tripedit:keep-check') === '1'), 'only the tester code is removed');
  ok(await page.locator('.ahst.on').count() === 0 && await page.locator('[data-act=aiCodeOff]').count() === 0, 'banner back to locked');
  await page.fill('#aiCodeIn', 'letmein'); await page.click('[data-act=aiCode]'); await page.waitForSelector('.ahst.on');
  // pick a sky, then a photo: editor opens on AI magic with that sky
  await page.click('[data-act=aiHubChip][data-c=sky][data-k=stars]');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=aiUse][data-k=sky]')]); await fc.setFiles(PHOTO);
  await page.waitForSelector('.tpanel [data-act=aiSky]', { timeout: 60000 });
  ok(await page.getAttribute('[data-act=tool][data-t=ai]', 'aria-selected') === 'true', 'editor opened on AI magic');
  ok(await page.getAttribute('[data-act=eAiSky][data-k=stars]', 'aria-pressed') === 'true', 'picked sky carried over');
  ok(await page.locator('.ahfocus').count() === 1, 'sky box highlighted'); await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '/hub-to-editor.png' });
  // the editor's own tabs are unchanged
  const tabs = await page.$$eval('.phrail [data-act=tool]', l => l.map(x => x.dataset.t).join(','));
  ok(tabs === 'auto,style,stickers,text,crop,adjust,fx,draw,bg,portrait,remove,ai,fit,art,looks,pro,bw,lights,expand,restore,noise,size', 'editor tabs as expected');
  // closing the editor brings the tab bar back
  await PT.close(page); await page.click('.phtop > .vedx'); await page.waitForTimeout(400);
  // an on-device tool: same photo again reopens the saved set and still lands on the tool
  await page.click('#tabbar [data-v=ai]'); await page.waitForSelector('.aihub');
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=aiUse][data-k=face]')]); await fc2.setFiles(PHOTO);
  await page.waitForSelector('[data-act=tool][data-t=portrait][aria-selected=true]', { timeout: 60000, state: 'attached' }); ok(true, 'Smile and eyes opens Portrait');
  // the pick is used once: opening a photo later starts on Auto
  await PT.close(page); await page.click('.phtop > .vedx'); await page.waitForTimeout(500);
  if (await page.locator('[data-act=edit]').count()) { await page.click('[data-act=edit] >> nth=0'); await page.waitForSelector('[data-act=tool][data-t=auto][aria-selected=true]', { state: 'attached' }); ok(true, 'next photo opens on Auto'); await PT.close(page); await page.click('.phtop > .vedx'); await page.waitForTimeout(400); }
  // video tools go to Studio; Back returns to AI tools
  await page.click('#tabbar [data-v=ai]'); await page.waitForSelector('.aihub'); await page.click('[data-act=aiUse][data-k=captions]'); await page.waitForTimeout(500);
  ok(/#studio/.test(page.url()), 'captions opens Reel Studio'); await page.goBack(); await page.waitForSelector('.aihub'); ok(true, 'Back returns to AI tools');
  // deep link
  const p2 = await b.newPage({ viewport: { width: 1280, height: 900 } }); await p2.goto(URL0 + '#ai'); await p2.waitForSelector('.aihub');
  ok(await p2.isVisible('.top .ai-btn'), 'desktop header has AI tools'); await p2.screenshot({ path: OUT + '/hub-desktop.png', fullPage: true });
  ok(!errs.length, 'no errors ' + JSON.stringify(errs)); await b.close();
})();
