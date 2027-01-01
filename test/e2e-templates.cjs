// Trend templates end to end: the picker, beat-drop cut pattern and music, per-shot text, photo dump + carousel, home row, Hindi, export.
// Needs: python3 -m http.server 8091 -d public, clips from test/make_clips.sh in CLIPS (default /home/user/vtest) and a few photos in DUMP
// (default /home/user/vdump, any JPEGs with different dates).
const { chromium } = require(process.env.PW || '/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const DIR = process.env.CLIPS || '/home/user/vtest', DUMP = process.env.DUMP || '/home/user/vdump', OUT = process.env.OUT || '/home/user/vtest/out';
const fail = m => { console.log('FAIL', m); process.exitCode = 1; }, ok = m => console.log('ok:', m);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const errs = []; page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html?nosw');
  // home: this week's templates
  await page.waitForSelector('#tplHome .tcard');
  const home = await page.$$eval('#tplHome .tcard b', b => b.map(x => x.textContent));
  home.length >= 5 ? ok('home row: ' + home.join(' | ')) : fail('home row has ' + home.length);
  if (!home.some(n => /recap|Christmas|Shaadi|in 30 seconds/i.test(n))) fail('no December festival template this week');
  await page.screenshot({ path: OUT + '/tpl-home.png', clip: { x: 0, y: (await page.$eval('#tplHome', e => e.getBoundingClientRect().top + scrollY)) - 70, width: 1280, height: 330 } }).catch(() => {});
  await page.click('#tplHome .tcard[data-id="beat-drop"]').catch(() => page.evaluate(() => TripEdit.A.tplOpen({ id: 'beat-drop' })));
  await page.waitForSelector('#vstyles .tcard');
  (await page.evaluate(() => TripEdit.V.opt.tpl)) === 'beat-drop' ? ok('home card opens the studio with the template') : fail('template not picked from home');
  for (const t of ['fest', 'trend', 'college', 'dump', 'styles', 'week']) { await page.click(`.ttabs [data-t="${t}"]`); }
  ok('tabs: ' + (await page.$$eval('.ttabs button', b => b.map(x => x.textContent).join(' | '))));

  // 1) beat drop on photos and a clip: 4 slow shots on 4 beats, then fast cuts from the drop (bar 4 of the "Drop it" track)
  // (mostly photos: reels made mostly from videos play in long takes instead, see e2e-video-reel.cjs)
  const broll = [...fs.readdirSync(DIR).filter(f => /^(broll1|photo)/.test(f)).map(f => path.join(DIR, f)), ...fs.readdirSync(DUMP).filter(f => /\.jpe?g$/i.test(f)).map(f => path.join(DUMP, f))];
  await page.setInputFiles('#vpick', broll);
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 });
  const bd = await page.evaluate(() => { const P = TripEdit.V.plan; return { beat: P.beat, total: P.total, music: TripEdit.V.opt.music, hook: TripEdit.V.opt.hook, segs: P.segs.map(s => [+s.dur.toFixed(3), s.tr || '', s.fx || '', s.kf || '', s.look]) }; });
  console.log(JSON.stringify(bd));
  const b = 60 / 128;
  Math.abs(bd.beat - b) < 1e-6 && bd.music === 'dropit' ? ok('Drop it track at 128 BPM') : fail('music ' + bd.music + ' beat ' + bd.beat);
  const before = bd.segs.slice(0, 6).reduce((a, s) => a + s[0], 0);
  Math.abs(before - 16 * b) < 0.05 ? ok(`drop lands at ${before.toFixed(2)}s = bar 4`) : fail('build-up length ' + before);
  bd.segs.slice(6).every(s => s[0] <= b + 0.01) && bd.segs.slice(6).some(s => s[1] === 'flash') ? ok('fast flash cuts after the drop') : fail('after-drop cuts');
  Math.abs(bd.total - 15) < b ? ok('15 s reel') : fail('total ' + bd.total);
  bd.hook === 'Wait for it… 🔥' ? ok('hook set') : fail('hook ' + bd.hook);
  const drop = await page.evaluate(async () => { const m = await TripEdit.renderMusic('dropit', 12), a = m.getChannelData(0), sr = m.sampleRate, bar = 4 * 60 / 128, rms = (t0, t1) => { let s = 0, n = 0; for (let i = Math.floor(t0 * sr); i < t1 * sr; i++) { s += a[i] * a[i]; n++; } return Math.sqrt(s / n); }; return { build: rms(bar, 3 * bar), drop: rms(4 * bar, 5.5 * bar) }; });
  drop.drop > drop.build * 1.4 ? ok(`music drops at bar 4 (rms ${drop.build.toFixed(3)} -> ${drop.drop.toFixed(3)})`) : fail('no audible drop ' + JSON.stringify(drop));
  await page.screenshot({ path: OUT + '/tpl-studio.png' });

  // the full-screen editor covers the picker once a reel is made (capcut editor layout), so press the buttons underneath directly
  const tap = q => page.$eval(q, e => e.click());
  // 2) Top 5 countdown: one text layer per shot, kept as normal layers the creator can edit
  await tap('.ttabs [data-t="trend"]'); await tap('#vstyles .tcard[data-id="top-5"]');
  await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy && TripEdit.V.opt.tpl === 'top-5' && TripEdit.V.layers.some(L => L.tpl), null, { timeout: 60000 });
  const t5 = await page.evaluate(() => TripEdit.V.layers.filter(L => L.tpl).map(L => [L.text, +L.t0.toFixed(2), +L.t1.toFixed(2)]));
  t5.map(x => x[0]).join('') === '54321' ? ok('countdown text ' + JSON.stringify(t5)) : fail('countdown ' + JSON.stringify(t5));
  // switching to a creator style removes the template's layers
  await tap('.ttabs [data-t="styles"]'); await tap('#vstyles [data-s="travel"]');
  (await page.evaluate(() => !TripEdit.V.opt.tpl && !TripEdit.V.layers.some(L => L.tpl))) ? ok('creator style clears the template') : fail('template layers left');

  // 3) photo dump: every photo once in the order taken, then a carousel
  await tap('[data-act="vClear"]');
  await tap('.ttabs [data-t="dump"]'); await tap('#vstyles .tcard[data-id="dump-month"]');
  const photos = fs.readdirSync(DUMP).filter(f => /\.jpe?g$/i.test(f)).map(f => path.join(DUMP, f));
  await page.setInputFiles('#vpick', photos);
  await tap('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 });
  const dp = await page.evaluate(() => ({ order: TripEdit.V.plan.segs.filter(s => s.clip).map(s => TripEdit.V.clips.find(c => c.id === s.clip).name), hook: TripEdit.V.opt.hook, car: TripEdit.tplCarouselItems().length }));
  const want = photos.map(p => path.basename(p)).sort();
  JSON.stringify(dp.order) === JSON.stringify(want) ? ok('dump uses each photo once, in date order') : fail('dump order ' + dp.order);
  /^December dump/.test(dp.hook) ? ok('hook filled: ' + dp.hook) : fail('hook ' + dp.hook);
  dp.car === photos.length ? ok(dp.car + ' carousel slides') : fail('carousel items ' + dp.car);
  await page.evaluate(() => TripEdit.A.vTool({ t: 'exp' })); await page.waitForSelector('#vCarBtn', { timeout: 5000 });
  const dl = page.waitForEvent('download', { timeout: 60000 }); await tap('#vCarBtn');
  const zip = await dl; const zp = OUT + '/' + zip.suggestedFilename(); await zip.saveAs(zp);
  const zb = fs.readFileSync(zp), names = []; for (let i = 0; i + 30 < zb.length; i++) if (zb.readUInt32LE(i) === 0x04034b50) { const n = zb.readUInt16LE(i + 26); names.push(zb.slice(i + 30, i + 30 + n).toString()); }
  names.length === photos.length && names.every(n => /\.jpg$/.test(n)) ? ok('carousel zip: ' + names.join(', ')) : fail('zip ' + names);
  const s1 = await page.evaluate(async () => { const c = TripEdit.tplCarouselItems()[0], b = await TripEdit.tplSlide(c, 'instant', true), im = await createImageBitmap(b); return [im.width, im.height, b.type]; });
  s1[0] === 1080 && s1[1] === 1350 ? ok('slide is 1080×1350 ' + s1[2]) : fail('slide size ' + s1);
  await page.screenshot({ path: OUT + '/tpl-dump.png' });

  // 4) export a template reel
  const ex = await page.evaluate(async () => { await TripEdit.A.vExport(); const o = TripEdit.V.out; return o ? { size: o.blob.size, name: o.name, post: o.post } : null; });
  ex && ex.size > 20000 ? ok(`exported ${ex.name} ${(ex.size / 1e3).toFixed(0)} KB\n${ex.post}`) : fail('no export');
  if (ex && !/#monthlydump|#photodump/.test(ex.post)) fail('template hashtags missing');

  // 5) phone + Hindi menus
  const ph = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ph.goto('http://localhost:8091/index.html?nosw#studio'); await ph.waitForSelector('#vstyles .tcard');
  await ph.evaluate(() => document.querySelector('#vstyles').scrollIntoView());
  await ph.screenshot({ path: OUT + '/tpl-phone.png' });
  await ph.evaluate(() => TripEdit.A.lang({ code: 'hi' })); await ph.waitForFunction(() => document.querySelector('.ttabs button')?.textContent === 'इस हफ़्ते', null, { timeout: 10000 }).then(() => ok('Hindi tabs')).catch(() => fail('tabs not in Hindi'));
  const hiName = await ph.$eval('#vstyles .tcard b', b => b.textContent); /[ऀ-ॿ]/.test(hiName) ? ok('Hindi template name: ' + hiName) : fail('template name not Hindi: ' + hiName);
  await ph.evaluate(() => document.querySelector('#vstyles').scrollIntoView());
  await ph.screenshot({ path: OUT + '/tpl-phone-hi.png' });
  errs.length ? fail('errors: ' + errs.join('\n')) : ok('no page errors');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
