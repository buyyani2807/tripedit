// One-tap trend reel end to end, on a phone-sized screen: home banner, pick photos, reel in this week's top template with
// no settings, playable result, "Try another trend", "Edit in Studio", and Studio's settings left as they were.
// Needs: python3 -m http.server 8091 -d public, and photos from `python3 test/make_story.py /tmp/story` in PICS (default /tmp/story/beach).
const { chromium } = require(process.env.PW || '/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const PICS = process.env.PICS || '/tmp/story/beach', OUT = process.env.OUT || '/tmp/quick-out';
const fail = m => { console.log('FAIL', m); process.exitCode = 1; }, ok = m => console.log('ok:', m);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, acceptDownloads: true });
  const errs = []; page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html?nosw');
  // Studio settings the creator chose earlier must survive a one-tap reel
  await page.evaluate(() => { TripEdit.V.opt.cap = 'bold'; TripEdit.V.opt.preset = 'youtube'; });

  await page.waitForSelector('.qkcard [data-act="quick"]');
  const line = await page.$eval('#qkTrend', e => e.textContent);
  /Trending now:/.test(line) ? ok('home banner: ' + line.trim()) : fail('banner line: ' + line);
  await page.screenshot({ path: OUT + '/home.png' });

  const pics = fs.readdirSync(PICS).filter(f => /\.jpe?g$/i.test(f)).sort().slice(0, 14).map(f => path.join(PICS, f));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.qkcard [data-act="quick"]')]);
  chooser.isMultiple() ? ok('one tap opens a multi-select picker') : fail('picker is single-select');
  const t0 = Date.now(); await chooser.setFiles(pics);
  await page.waitForSelector('#qk:not([hidden]) .qk-stage');
  await page.waitForFunction(() => document.querySelector('#qkWait')?.hidden, null, { timeout: 60000 });
  const firstFrame = (Date.now() - t0) / 1000; ok(`${pics.length} photos: reel starts playing after ${firstFrame.toFixed(1)} s`);
  if (firstFrame > 10) fail('first frame took more than 10 s');
  await page.waitForTimeout(2500); await page.screenshot({ path: OUT + '/making.png' });
  await page.waitForSelector('.qk-share', { timeout: 120000 });
  const total = (Date.now() - t0) / 1000;
  const r = await page.evaluate(() => { const V = TripEdit.V, Q = TripEdit.Q; return { tpl: V.opt.tpl, first: Q.list[0]?.id, list: Q.list.map(t => t.id), montage: !!V.plan.montage, len: V.plan.total, size: V.out?.blob.size, type: V.out?.blob.type, layers: V.layers.filter(L => L.tpl).map(L => L.text), hook: V.opt.hook, post: V.out?.post, roles: [...new Set(V.clips.map(c => c.role))], video: !!document.querySelector('.qk-stage video')?.src }; });
  console.log(JSON.stringify(r));
  r.tpl && r.tpl === r.first ? ok(`this week's top template used: ${r.tpl}`) : fail('template ' + r.tpl + ' vs ' + r.first);
  r.list.some(id => /dump/.test(id)) ? fail('photo dump offered') : ok('choices: ' + r.list.join(', '));
  r.size > 50e3 && r.video ? ok(`reel file ${(r.size / 1e6).toFixed(1)} MB, ${r.len.toFixed(1)} s, ready after ${total.toFixed(1)} s, playable on screen`) : fail('no reel file');
  r.roles.join() === 'broll' ? ok('every pick used as B-roll') : fail('roles ' + r.roles);
  /#/.test(r.post || '') ? ok('caption with hashtags ready to paste') : fail('post copy ' + r.post);
  await page.screenshot({ path: OUT + '/ready.png' });
  const dl = page.waitForEvent('download'); await page.click('.qk-share'); const d = await dl;
  /\.(webm|mp4)$/.test(d.suggestedFilename()) ? ok('Share/Save gives ' + d.suggestedFilename()) : fail('download ' + d.suggestedFilename());

  // another trend: a different template, same photos, no re-analysis
  const before = r.tpl; await page.click('[data-act="qNext"]');
  await page.waitForSelector('.qk-share', { timeout: 120000 });
  const tpl2 = await page.evaluate(() => TripEdit.V.opt.tpl);
  tpl2 && tpl2 !== before ? ok('Try another trend -> ' + tpl2) : fail('same template after Try another trend');

  // into Studio with the reel; the creator's own captions setting comes back, preset stays Reels for this reel
  await page.click('[data-act="qStudio"]');
  await page.waitForSelector('#vright canvas');
  const s = await page.evaluate(() => ({ view: location.hash, hidden: document.querySelector('#qk')?.hidden, plan: !!TripEdit.V.plan, tpl: TripEdit.V.opt.tpl, cap: TripEdit.V.opt.cap, out: !!document.querySelector('#vout [data-act="vSave"]') }));
  s.view === '#studio' && s.hidden && s.plan && s.tpl === tpl2 ? ok('Edit in Studio opens the same reel') : fail('studio ' + JSON.stringify(s));
  s.cap === 'bold' ? ok('Studio captions setting restored') : fail('cap ' + s.cap);
  await page.screenshot({ path: OUT + '/studio.png' });

  // Back closes the overlay instead of leaving the page
  await page.evaluate(() => TripEdit.A.home()); await page.waitForSelector('.qkcard');
  const [ch2] = await Promise.all([page.waitForEvent('filechooser'), page.click('.qkcard [data-act="quick"]')]); await ch2.setFiles(pics.slice(0, 6));
  await page.waitForSelector('#qk:not([hidden])'); await page.goBack(); await page.waitForTimeout(500);
  const back = await page.evaluate(() => ({ hidden: document.querySelector('#qk')?.hidden !== false, busy: TripEdit.V.busy, home: !!document.querySelector('.qkcard') }));
  back.hidden && !back.busy && back.home ? ok('Back closes it and stops the work') : fail('back ' + JSON.stringify(back));

  errs.length ? fail('errors: ' + errs.join(' | ')) : ok('no page errors');
  await browser.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
