// AI video (Premium AI trial): words or a photo -> a 5-second clip made in the cloud, waited for, kept on the device,
// then added to Reel Studio or a trip. The Comfy Router is faked by the mock server.
// Run: python3 test/ai_styles_fixtures.py /tmp/ais
//      ffmpeg -loop 1 -i /tmp/ais/before.jpg -vf "scale=-2:1280,crop=720:1280,format=yuv420p" -t 5 -c:v libx264 /tmp/ais/clip.mp4
//      PORT=8098 AI_TEST_CODE=letmein FAKE_AI_VIDEO=/tmp/ais/clip.mp4 node test/mock-server.js &
//      node test/e2e-ai-video.cjs
const { chromium } = require(process.env.PW || 'playwright');
const OUT = process.env.OUT || '/tmp', URL0 = 'http://localhost:' + (process.env.PORT || 8098) + '/index.html', PHOTO = (process.env.FIX || '/tmp/ais') + '/before.jpg';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: +(process.env.DSF || 1) });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL0 + '#home'); await page.waitForSelector('.toolrow');
  await page.click('#tabbar [data-v=ai]'); await page.waitForSelector('.aihub');
  ok(await page.locator('.ahcard.k-cloud[data-tool=video]').count() === 1, 'AI tab lists AI video with the cloud tools');
  await page.click('[data-act=aiUse][data-k=video]'); await page.waitForSelector('.aivideo');
  ok(/#aivideo$/.test(page.url()), 'url is #aivideo'); ok(await page.getAttribute('#tabbar [data-v=ai]', 'aria-current') === 'page', 'AI tab stays current');
  await page.waitForFunction(() => TripEdit.S.cfg && document.querySelector('#aiCodeIn'));
  ok(await page.locator('.aivform.off').count() === 1, 'locked until Premium AI or a tester code');
  await page.screenshot({ path: OUT + '/aiv-locked.png', fullPage: true });
  await page.fill('#aiCodeIn', 'letmein'); await page.click('[data-act=aiCode]'); await page.waitForSelector('.aivideo .ahst.on');
  ok(await page.locator('[data-act=aivMake]', { hasText: '10 credits' }).count() === 1, 'make button shows the cost');
  // words only: an idea chip fills the prompt, Reel shape by default
  await page.click('[data-act=aivIdea] >> nth=3'); ok(/houseboat/i.test(await page.inputValue('#aivPrompt')), 'idea chip fills the prompt');
  ok(await page.getAttribute('[data-act=aivRatio][data-k="9:16"]', 'aria-pressed') === 'true' && await page.locator('[data-act=aivRatio][data-k=adaptive]').count() === 0, 'Reel 9:16 by default, no "same as photo" without a photo');
  await page.screenshot({ path: OUT + '/aiv-form.png', fullPage: true });
  await page.click('[data-act=aivMake]'); await page.waitForSelector('#aiOk'); ok(/Seedance/.test(await page.textContent('#dlg')), 'asks before sending, names the model');
  await page.click('#aiOk'); await page.waitForSelector('.aivc.wait'); ok(true, 'clip waits with a "we’ll tell you" note');
  await page.screenshot({ path: OUT + '/aiv-waiting.png', fullPage: true });
  // leave the screen: the clip is still picked up, and a toast says so
  await page.click('#tabbar [data-v=home]'); await page.waitForFunction(() => /AI video is ready/.test(document.querySelector('#toast').textContent), null, { timeout: 60000 });
  ok(true, 'ready toast while on another screen');
  await page.click('#tabbar [data-v=ai]'); await page.click('[data-act=aiUse][data-k=video]'); await page.waitForSelector('.aivc.ready video[src]');
  const dur = await page.$eval('.aivc.ready video', v => new Promise(r => { if (v.readyState >= 1) r(v.duration); else v.onloadedmetadata = () => r(v.duration); }));
  ok(dur > 4 && dur < 6, 'clip plays from the device (' + dur.toFixed(1) + ' s)');
  // a photo brought to life, which the fake model declines: credits come back
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=aivPick]')]); await fc.setFiles(PHOTO);
  await page.waitForSelector('.aivphoto img'); ok(await page.getAttribute('[data-act=aivRatio][data-k=adaptive]', 'aria-pressed') === 'true', 'photo picked: same shape as the photo');
  ok(/wave/i.test(await page.textContent('.aivideas')), 'photo ideas offered');
  ok(await page.isChecked('#aivReal'), '"Keep it real" is on by default for a photo');
  await page.fill('#aivPrompt', 'please fail this one, gentle breeze'); await page.screenshot({ path: OUT + '/aiv-photo.png', fullPage: true });
  await page.click('[data-act=aivMake]'); await page.click('#aiOk'); await page.waitForSelector('.aivc.bad', { timeout: 60000 });
  ok(/given back/.test(await page.textContent('.aivc.bad')), 'failed clip says credits were given back');
  await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: OUT + '/aiv-list.png', fullPage: true });
  // into Reel Studio
  await page.click('.aivc.ready [data-act=aivStudio]'); await page.waitForSelector('.studio .vclip');
  ok(/#studio$/.test(page.url()) && /tripedit-ai-video/.test(await page.textContent('#vclips')), 'Add to Reel Studio puts the clip in Studio');
  await page.screenshot({ path: OUT + '/aiv-studio.png' });
  // into a new trip
  await page.goBack(); await page.waitForSelector('.aivc.ready');
  await page.click('.aivc.ready [data-act=aivTrip]'); await page.waitForSelector('.aivtrips'); await page.click('.aivtrips [data-tid=""]');
  await page.waitForFunction(() => TripEdit.S.project?.items?.length === 1, null, { timeout: 20000 });
  ok(await page.evaluate(() => TripEdit.S.project.items[0].type) === 'video', 'Add to a trip adds it as a video');
  // the list survives a reload; a ready clip can be deleted
  await page.goto(URL0 + '#home'); await page.waitForSelector('.toolrow'); await page.click('#tabbar [data-v=ai]'); await page.click('[data-act=aiUse][data-k=video]');
  await page.waitForSelector('.aivc.ready video[src]'); ok(await page.locator('.aivc').count() === 2, 'clips kept after reload');
  page.once('dialog', d => d.accept()); await page.click('.aivc.ready [data-act=aivDel]'); await page.waitForTimeout(300); ok(await page.locator('.aivc.ready').count() === 0, 'delete a clip');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
