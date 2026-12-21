// 2026 Wrapped and remix links end to end on a phone-sized screen.
// Wrapped: Home card -> pick photos -> stats (months, places, aesthetic, colours, best shots) -> a ~20 s video -> share row.
// Remix: /r/beat-drop opens Home with the remix card -> pick photos -> the 1-tap reel uses that template first.
// /admin counts (via /api/admin/buzz). Own-song step: SONG (default /tmp/wrsong/song.wav, a 100 BPM click track, see e2e-wrapped header). Needs: node test/mock-server.js (port 8090) and `python3 test/make_story.py /tmp/story`.
const { chromium } = require(process.env.PW || '/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const SONG = process.env.SONG || '/tmp/wrsong/song.wav', BASE = process.env.BASE || 'http://localhost:8090', STORY = process.env.STORY || '/tmp/story', OUT = process.env.OUT || '/tmp/wrapped-out';
const fail = m => { console.log('FAIL', m); process.exitCode = 1; }, ok = m => console.log('ok:', m);
const pics = (dir, n) => fs.readdirSync(path.join(STORY, dir)).filter(f => /\.jpe?g$/i.test(f)).sort().slice(0, n).map(f => path.join(STORY, dir, f));
const buzz = async () => (await fetch(BASE + '/api/admin/buzz', { headers: { authorization: 'Bearer owner-secret-123' } })).json();
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b0 = await buzz(); // counts before this run (the mock server may have run other tests)
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });

  // --- Wrapped ---
  await page.goto(BASE + '/index.html?nosw');
  await page.waitForSelector('.wrcard [data-act="wrapped"]');
  ok('Home shows the Wrapped card: ' + (await page.$eval('.wrcard h2', e => e.textContent.trim())));
  await page.$eval('.wrband', e => e.scrollIntoView()); await page.screenshot({ path: OUT + '/home-card.png' });
  const files = [...pics('beach', 12), ...pics('mountain', 10), ...pics('city', 10)];
  await page.evaluate(() => { TripEdit.WR.snap = []; });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.wrcard [data-act="wrapped"]')]);
  chooser.isMultiple() ? ok('one tap opens a multi-select picker') : fail('picker is single-select');
  const t0 = Date.now(); await chooser.setFiles(files);
  await page.waitForSelector('#wr:not([hidden]) #wrStage');
  await page.waitForFunction(() => document.querySelector('#wrWait')?.hidden, null, { timeout: 90000 });
  ok(`${files.length} photos read in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await page.waitForSelector('.qk-share', { timeout: 120000 });
  // one picture of each slide, taken near its end (the app keeps them when WR.snap is set)
  const frames = (await page.evaluate(() => TripEdit.WR.snap)).filter(Boolean).map((d, i) => { const f = `${OUT}/slide-${i + 1}.jpg`; fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); return f; });
  const r = await page.evaluate(() => { const W = TripEdit.WR, s = W.st; return { size: W.blob?.size, type: W.blob?.type, n: s.n, dated: s.dated, months: s.months, top: s.top, places: s.places.map(p => p.name), km: s.km, persona: s.persona, ranked: s.ranked, pal: s.palette.length, best: s.best.length, video: !!document.querySelector('#wrStage video'), note: document.querySelector('#wrNote').textContent }; });
  console.log(JSON.stringify(r));
  r.size > 100e3 && r.video ? ok(`Wrapped video ${(r.size / 1e6).toFixed(1)} MB ${r.type}, playable on screen (${r.note})`) : fail('no Wrapped video');
  r.n === files.length ? ok('every photo read') : fail(`read ${r.n} of ${files.length}`);
  r.dated >= 3 && r.months.reduce((a, b) => a + b, 0) === r.dated ? ok('months counted from the photos’ own dates, busiest ' + r.top) : fail('months ' + r.months);
  r.places.length >= 2 ? ok('places from GPS, on the phone: ' + r.places.join(', ') + ` (${r.km} km)`) : fail('places ' + r.places);
  r.persona && r.ranked.length ? ok('aesthetic: ' + r.persona + ' · ' + r.ranked.map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', ')) : fail('no aesthetic');
  r.pal === 5 ? ok('5-colour palette') : fail('palette ' + r.pal);
  frames.length >= 6 ? ok(`${frames.length} slide frames saved`) : fail('frames ' + frames.length);
  await page.screenshot({ path: OUT + '/ready.png' });
  const b64 = await page.evaluate(async () => { const b = TripEdit.WR.blob, u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); });
  fs.writeFileSync(OUT + '/wrapped.mp4', Buffer.from(b64, 'base64'));
  const btns = await page.$$eval('#wrAct button', b => b.map(x => x.textContent.trim()));
  btns.some(b => /Wrapped link/.test(b)) ? ok('share row: ' + btns.join(' | ')) : fail('buttons ' + btns);
  // music: another of the app's tracks, then the person's own song, each remakes the video on its beat
  const before = r.size;
  await page.click('#wrAct [data-act="wrMusic"][data-k="bollypop"]');
  await page.waitForFunction(() => /Bolly pop/.test(document.querySelector('#wrNote')?.textContent) && document.querySelector('.qk-share'), null, { timeout: 120000 });
  const r2 = await page.evaluate(() => ({ size: TripEdit.WR.blob?.size, on: document.querySelector('[data-k="bollypop"]').getAttribute('aria-pressed') }));
  r2.size > 100e3 && r2.size !== before && r2.on === 'true' ? ok('remade with Bolly pop') : fail('track change ' + JSON.stringify(r2));
  if (fs.existsSync(SONG)) {
    await page.click('#wrAct [data-act="wrMySong"]'); await page.waitForSelector('[data-ms="pick"]');
    const [sc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-ms="pick"]')]); await sc.setFiles(SONG);
    await page.waitForFunction(() => /🎵 song/.test(document.querySelector('#wrNote')?.textContent) && document.querySelector('.qk-share'), null, { timeout: 120000 });
    const r3 = await page.evaluate(() => ({ bpm: Math.round(TripEdit.WR.music.bpm), name: TripEdit.WR.music.name, note: document.querySelector('#wrNote').textContent, size: TripEdit.WR.blob?.size }));
    Math.abs(r3.bpm - 100) <= 2 && r3.size > 100e3 ? ok(`own song "${r3.name}" at ${r3.bpm} BPM: ${r3.note}`) : fail('own song ' + JSON.stringify(r3));
    await page.screenshot({ path: OUT + '/music.png' });
  } else console.log('skip: no test song at', SONG);
  await page.click('[data-act="remixShare"][data-id="wrapped"]'); await page.waitForTimeout(400);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  /\/r\/wrapped/.test(clip) ? ok('Wrapped link copied: ' + clip) : fail('clipboard ' + clip);
  await page.click('#wr [data-act="wrClose"]'); await page.waitForTimeout(300);
  (await page.$('#wr[hidden]')) ? ok('closes') : fail('still open');

  // --- remix link ---
  await page.goto(BASE + '/r/beat-drop?nosw');
  await page.waitForSelector('#rmxCard');
  const url = page.url(); /\/r\//.test(url) ? fail('address bar still ' + url) : ok('address bar tidied to ' + url);
  const h = await page.$eval('#rmxCard h2', e => e.textContent.trim()); /drop/i.test(h) ? ok('remix card names the template: ' + h) : fail('card ' + h);
  await page.screenshot({ path: OUT + '/remix-card.png' });
  const [ch2] = await Promise.all([page.waitForEvent('filechooser'), page.click('#rmxCard [data-act="remixGo"]')]);
  await ch2.setFiles(pics('beach', 12));
  await page.waitForSelector('.qk-share', { timeout: 120000 });
  const q = await page.evaluate(() => ({ tpl: TripEdit.V.opt.tpl, first: TripEdit.Q.list[0]?.id, row: !!document.querySelector('.qk-rmx [data-act="remixShare"]'), size: TripEdit.V.out?.blob.size }));
  q.tpl === 'beat-drop' && q.first === 'beat-drop' ? ok('reel made with the remixed template first: ' + q.tpl) : fail('template ' + JSON.stringify(q));
  q.row ? ok('finished reel offers "Send remix link"') : fail('no remix row');
  await page.$eval('#qk', e => e.scrollTop = e.scrollHeight); await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + '/remix-ready.png' });
  await page.click('.qk-rmx [data-act="remixShare"]'); await page.waitForTimeout(400);
  const clip2 = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  /\/r\/beat-drop/.test(clip2) ? ok('remix link copied: ' + clip2) : fail('clipboard ' + clip2);
  await page.click('#qk [data-act="qClose"]');

  // /r/wrapped: the Wrapped invite instead of the Home Wrapped card
  await page.goto(BASE + '/r/wrapped?nosw'); await page.waitForSelector('#rmxCard [data-act="wrapped"]');
  (await page.$('.wrcard')) ? fail('two Wrapped cards') : ok('/r/wrapped shows "Now make yours"');
  await page.screenshot({ path: OUT + '/remix-wrapped.png' });

  // desktop Home card
  const desk = await browser.newPage({ viewport: { width: 1280, height: 800 } }); await desk.goto(BASE + '/index.html?nosw'); await desk.waitForSelector('.wrcard');
  await desk.$eval('.wrband', e => e.scrollIntoView()); await desk.screenshot({ path: OUT + '/home-desktop.png' });
  await desk.goto(BASE + '/admin'); await desk.fill('input[type=password]', 'owner-secret-123').catch(() => { }); await desk.keyboard.press('Enter').catch(() => { });
  await desk.waitForTimeout(1500); await desk.$eval('#bzCard', e => e.scrollIntoView()).catch(() => { }); await desk.screenshot({ path: OUT + '/admin.png' });

  const b = await buzz(), t = k => b.totals[k].all - b0.totals[k].all;
  console.log(JSON.stringify(b.totals));
  t('wrapped:made') === 1 && t('remix:link') === 2 && t('remix:open') === 2 && t('remix:start') === 1 && t('remix:done') === 1 ? ok('/admin counts: made 1, links 2, opens 2, picked 1, reels 1') : fail('counts');
  errs.length ? fail('page errors: ' + errs.join(' | ')) : ok('no page errors');
  await browser.close();
})().catch(e => { console.error(e); process.exitCode = 1; });
