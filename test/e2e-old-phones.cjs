// Older phones: runs the main screens as an iPhone on iOS 15.0 (320 px wide, like an iPhone SE) and as an Android phone
// on Chrome 85, with the browser features those phones lack switched off. Fails on any script error, on content wider
// than the screen, and on a reel export that doesn't finish.
// Needs the 8091 server (python3 -m http.server 8091 -d public), python3 test/make_trip.py /tmp/trip and sh test/make_clips.sh /tmp/vtest.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), URL = 'http://localhost:8091/index.html', OUT = process.env.OUT || '/tmp/oldphones';
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null, PICK = process.env.PHONES ? new RegExp(process.env.PHONES) : null;
const TRIP = process.env.TRIP || '/tmp/trip', CLIPS = process.env.CLIPS || '/tmp/vtest';
// what each phone's browser doesn't have (Safari 15.0 / Chrome 85)
const COMMON = ['Array.prototype.at', 'String.prototype.at', 'Array.prototype.findLast', 'Array.prototype.findLastIndex', 'Object.hasOwn', 'structuredClone',
  'CanvasRenderingContext2D.prototype.roundRect', 'Promise.withResolvers', 'Object.groupBy', 'Array.prototype.toSorted', 'Array.prototype.toReversed',
  'Array.prototype.with', 'AbortSignal.timeout', 'HTMLInputElement.prototype.showPicker', 'Element.prototype.checkVisibility', 'VideoEncoder', 'VideoFrame',
  'AudioEncoder', 'AudioData', 'VideoDecoder', 'ImageDecoder', 'Set.prototype.union', 'Array.fromAsync', 'URL.canParse', 'scheduler'];
const PHONES = [
  { name: 'iphone-ios15', vp: [320, 568], ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1',
    off: [...COMMON, 'OffscreenCanvas', 'requestIdleCallback', 'CompressionStream', 'DecompressionStream', 'BroadcastChannel', 'crypto.randomUUID', 'navigator.userActivation', 'CanvasRenderingContext2D.prototype.filter', 'CanvasRenderingContext2D.prototype.reset', 'CanvasRenderingContext2D.prototype.letterSpacing'] },
  // iOS 16.4–18 (e.g. iPhone XS/XR that can't update to iOS 26): video encoder but no audio encoder
  { name: 'iphone-ios17', vp: [375, 667], ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    off: [...COMMON.filter(k => k !== 'VideoEncoder' && k !== 'VideoFrame'), 'requestIdleCallback', 'navigator.userActivation', 'CanvasRenderingContext2D.prototype.filter'] },
  { name: 'android-chrome85', vp: [360, 640], ua: 'Mozilla/5.0 (Linux; Android 8.1.0; Redmi 6A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/85.0.4183.127 Mobile Safari/537.36',
    off: [...COMMON, 'crypto.randomUUID'] },
];
const { execFileSync } = require('child_process');
const hasSound = f => { try { return /audio/.test(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', f]).toString()); } catch (e) { return true; } };
const strip = list => { for (const p of list) { const k = p.split('.'), last = k.pop(); let o = window; for (const x of k) o = o && o[x]; try { if (o && last in o) { delete o[last]; if (last in o) Object.defineProperty(o, last, { value: undefined, configurable: true }); } } catch (e) { } } };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(), photos = fs.readdirSync(TRIP).filter(f => /\.jpe?g$/i.test(f)).sort().slice(0, 14).map(f => path.join(TRIP, f));
  const clips = ['talk1.webm', 'broll1.webm', 'talk2.webm', 'photo1.jpg'].map(f => path.join(CLIPS, f));
  for (const ph of PHONES) {
    if (PICK && !PICK.test(ph.name)) continue;
    const ctx = await b.newContext({ viewport: { width: ph.vp[0], height: ph.vp[1] }, userAgent: ph.ua, isMobile: true, hasTouch: true, deviceScaleFactor: 1, acceptDownloads: true });
    await ctx.addInitScript(`(${strip})(${JSON.stringify(ph.off)})`);
    const page = await ctx.newPage(), errs = [], wide = [], bad = []; let step = 'load';
    page.on('pageerror', e => errs.push(`[${step}] ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|INFO:|net::ERR|favicon|status of 404/.test(m.text())) errs.push(`[${step}] console: ${m.text().slice(0, 200)}`); });
    const ev = (f, a) => page.evaluate(f, a);
    const shot = async n => { await page.waitForTimeout(500); const w = await ev(() => { const W = innerWidth, out = []; for (const el of document.querySelectorAll('body *')) { const r = el.getBoundingClientRect(); if (r.width && r.right > W + 2 && getComputedStyle(el).position !== 'fixed') { let p = el.parentElement, clip = false; while (p && p !== document.body) { const s = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) { clip = true; break; } p = p.parentElement; } if (!clip) out.push((el.id ? '#' + el.id : el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : el.tagName) + '@' + Math.round(r.right)); } } return { sw: document.documentElement.scrollWidth, W, out: out.slice(0, 6) }; });
      if (w.sw > w.W + 2) wide.push(`${n}: page ${w.sw}px wide on a ${w.W}px screen (${w.out.join(', ')})`);
      await page.screenshot({ path: `${OUT}/${ph.name}-${n}.png` }); };
    const run = async (n, f) => { if (ONLY && !ONLY.test(n)) return; step = n; try { await f(); await shot(n); console.log(`  ${ph.name} ${n} ok`); } catch (e) { bad.push(`${n}: ${e.message.split('\n')[0]}`); console.log(`  ${ph.name} ${n} FAILED ${e.message.split('\n')[0]}`); await page.screenshot({ path: `${OUT}/${ph.name}-${n}-fail.png` }).catch(() => { }); } };
    console.log(ph.name);
    if (!await page.goto(URL).then(() => 1, () => 0)) { console.log('server not running'); process.exit(2); }
    await run('home', async () => { await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view === 'home', null, { timeout: 30000 }); await ev(() => scrollTo(0, document.body.scrollHeight / 2)); await page.waitForTimeout(400); await shot('home-mid'); await ev(() => scrollTo(0, 0)); });
    await run('trip-import', async () => { await page.click('[data-act=newTrip]'); await page.waitForSelector('#picker', { state: 'attached' }); await page.setInputFiles('#picker', [...photos, path.join(CLIPS, 'broll1.webm'), path.join(CLIPS, 'talk1.webm')]);
      await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, photos.length + 2, { timeout: 240000, polling: 1000 });
      const er = await ev(() => TripEdit.S.project.items.filter(i => i.status === 'error').map(i => i.name + ': ' + i.error)); if (er.length) throw new Error('import errors ' + er.join('; ')); });
    await run('best', async () => { await page.click('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 30000 }); if (await ev(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 180000 }); await shot('best-screen'); await page.click('[data-act=bestDone]'); } });
    await run('review', async () => { await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 60000 }); await page.waitForTimeout(1500); });
    await run('reel-export', async () => { await ev(() => TripEdit.A.go({ v: 'share' })); await page.waitForTimeout(800); await shot('share');
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 240000 }).catch(() => null), ev(async () => { await TripEdit.A.makeReel(); if (!TripEdit.S.out.reel) throw new Error('reel not made'); TripEdit.A.saveReel(); })]);
      if (!dl) throw new Error('no reel download'); const f = `${OUT}/${ph.name}-reel` + path.extname(dl.suggestedFilename()); await dl.saveAs(f); if (fs.statSync(f).size < 20000) throw new Error('reel file too small'); if (!hasSound(f)) throw new Error('reel has no sound'); });
    await run('print', async () => { await ev(() => TripEdit.A.go({ v: 'share' })); await page.waitForSelector('[data-act=printOpen]', { timeout: 10000 }); await page.click('[data-act=printOpen]'); await page.waitForSelector('#prGrid canvas', { timeout: 30000 }); });
    await run('editor', async () => { await ev(() => TripEdit.A.edit({ id: TripEdit.S.project.items.find(i => i.type === 'photo').id })); await page.waitForTimeout(1500);
      const tabs = await ev(() => [...document.querySelectorAll('[data-act=eSTab]')].map(t => t.dataset.v).filter(Boolean));
      for (const t of tabs) { step = 'editor-tab-' + t; await ev(v => document.querySelector(`[data-act=eSTab][data-v="${v}"]`)?.click(), t); await page.waitForTimeout(500); await shot('editor-' + t); } step = 'editor'; });
    await run('collage', async () => { await ev(() => TripEdit.A.go({ v: 'home' })); await ev(() => TripEdit.A.collageNew()); await page.setInputFiles('#photoPicker', photos.slice(0, 4)); await page.waitForFunction(() => TripEdit.S.project?.items.length && TripEdit.S.project.items.every(i => i.status === 'done'), null, { timeout: 60000 }); await page.waitForTimeout(800); if (await ev(() => TripEdit.S.view) !== 'collage') await ev(() => TripEdit.A.go({ v: 'collage' })); await page.waitForTimeout(800); });
    await run('instant', async () => { await ev(() => TripEdit.A.go({ v: 'home' })); await page.waitForTimeout(300); await ev(() => TripEdit.A.go({ v: 'instant' })); await page.waitForTimeout(400); await page.setInputFiles('#inspick', photos.slice(0, 3)); await page.waitForFunction(() => document.querySelectorAll('canvas[data-insi]').length === 3, null, { timeout: 60000 }); });
    for (const v of ['ai', 'avatar', 'aivideo', 'account', 'plans']) await run('view-' + v, async () => { await ev(v => TripEdit.A.go({ v }), v); await page.waitForTimeout(800); });
    await run('studio', async () => { await ev(() => TripEdit.A.go({ v: 'home' })); await ev(() => TripEdit.A.studio()); await page.waitForTimeout(500); await page.setInputFiles('#vpick', clips); await page.waitForTimeout(1500); await ev(() => { TripEdit.V.opt.cap = 'off'; }); if (!await ev(() => !!TripEdit.V.plan)) await page.click('#vMakeBtn'); await page.waitForTimeout(800); await ev(() => { for (const x of document.querySelectorAll('h3')) if (/Turn on captions/.test(x.textContent)) [...x.parentElement.querySelectorAll('button')].find(b => /No captions/.test(b.textContent))?.click(); }); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 180000, polling: 1000 }); await page.waitForTimeout(1000); });
    await run('studio-export', async () => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 240000 }).catch(() => null), ev(async () => { TripEdit.A.vExpMus && TripEdit.A.vExpMus({ v: 'none' }); await TripEdit.A.vExport(); if (!TripEdit.V.out) throw new Error('studio export made no video'); return TripEdit.A.vSave(); })]); if (!dl) throw new Error('no studio download'); const f = `${OUT}/${ph.name}-studio` + path.extname(dl.suggestedFilename()); await dl.saveAs(f); if (fs.statSync(f).size < 20000) throw new Error('studio file too small'); if (!hasSound(f)) throw new Error('studio video has no sound'); });
    await run('video-edit', async () => { await page.goto(URL.replace('index.html', 'index.html#video')); await page.reload(); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view === 'vlog', null, { timeout: 30000 });
      await page.setInputFiles('#vpick', clips.slice(0, 2)); await page.waitForFunction(() => TripEdit.V.clips.length === 2 && TripEdit.V.clips.every(c => c.status === 'done'), null, { timeout: 60000 });
      await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 }); await page.waitForTimeout(800);
      await page.click('#vPlayBtn'); await page.waitForFunction(() => TripEdit.V.player?.t > 0.3, null, { timeout: 15000 }); const t1 = await ev(() => TripEdit.V.player.t); await page.waitForTimeout(2000); const t2 = await ev(() => TripEdit.V.player ? TripEdit.V.player.t : -1); if (!(t2 - t1 > 1.5)) throw new Error(`preview stalled (${t1.toFixed(2)} -> ${t2.toFixed(2)} s in 2 s)`); await page.click('#vPlayBtn');
      await page.click('.vedbar [data-b=text]'); await page.click('.vedbar [data-act=vAddText]'); await page.fill('#dlgIn', 'Goa trip'); await page.click('#dlgOk'); await page.click('.vsok');
      await ev(() => { TripEdit.A.vCanvas({ v: 'reels' }); TripEdit.A.vBg({ v: 'blur' }); }); await page.waitForTimeout(1200);
      await ev(() => { const V = TripEdit.V; V.plan.segs = [V.plan.segs[0]]; V.plan.segs[0].dur = 4; TripEdit.vFlatten(V.plan); V.mix = null; V.mixKey = ''; });
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }).catch(() => null), ev(async () => { await TripEdit.A.vExport(); if (!TripEdit.V.out) throw new Error('video export made no file'); return TripEdit.A.vSave(); })]);
      if (!dl) throw new Error('no video download'); const f = `${OUT}/${ph.name}-video` + path.extname(dl.suggestedFilename()); await dl.saveAs(f); if (fs.statSync(f).size < 20000) throw new Error('video file too small'); if (!hasSound(f)) throw new Error('edited video has no sound'); });
    await run('one-tap', async () => { await ev(() => TripEdit.A.home()); await page.waitForTimeout(500); if (!await page.$('.qkcard [data-act="quick"]')) throw new Error('no 1-tap card'); await page.click('.qkcard [data-act="quick"]'); await page.waitForTimeout(800); });
    console.log(`${bad.length || errs.length || wide.length ? 'FAIL' : 'ok'} ${ph.name}`); for (const x of [...bad, ...errs.slice(0, 15), ...wide]) console.log('   - ' + x);
    if (bad.length || errs.length || wide.length) process.exitCode = 1; await ctx.close();
  }
  await b.close();
})();
