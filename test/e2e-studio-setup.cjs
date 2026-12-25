// Reel Studio setup on phones (src/vsetup.js): with 20 clips in, clips, templates and Fine-tune fit on one screen; each tile opens a sheet.
// Needs: python3 -m http.server 8091 -d public. Uses the sample template pictures in public/tpl as photos.
const { chromium } = require(process.env.PW || 'playwright');
const fs = require('fs'), path = require('path');
const URL = process.env.URL || 'http://localhost:8091/index.html?nosw', OUT = process.env.OUT || '/tmp/setup-out', DIR = path.join(__dirname, '../public/tpl');
const ok = (c, m) => { console.log(c ? 'ok:' : 'FAIL', m); if (!c) process.exitCode = 1; };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const photos = fs.readdirSync(DIR).filter(f => f.endsWith('.webp')).slice(0, 20).map(f => ({ name: f.replace('webp', 'jpg'), mimeType: 'image/webp', buffer: fs.readFileSync(path.join(DIR, f)) }));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async (width, height, phone = true) => {
    const ctx = await b.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 2 }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto(URL); await p.waitForSelector('#tplHome .tcard'); await p.evaluate(() => TripEdit.A.studio()); await p.waitForSelector('#vstyles .tcard');
    await p.screenshot({ path: `${OUT}/${width}x${height}-empty.png` });
    await p.setInputFiles('#vpick', photos); await p.waitForFunction(() => TripEdit.V.clips.length === 20 && TripEdit.V.clips.every(c => c.status === 'done'), null, { timeout: 60000 }); await p.waitForTimeout(500); return p;
  };
  const fit = p => p.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(); return { y: scrollY, tiles: r('.vqts').bottom, cta: r('#vMakeBtn').top, over: document.documentElement.scrollWidth - innerWidth }; });
  // a full-height phone, an iPhone in Safari with its bars showing, a small Android phone
  for (const [w, h] of [[390, 844], [390, 664], [360, 640]]) {
    const p = await open(w, h), f = await fit(p); await p.waitForTimeout(1500); await p.screenshot({ path: `${OUT}/${w}x${h}.png` });
    ok(f.y === 0 && f.tiles <= f.cta && f.over <= 0, `${w}x${h}: Fine-tune is on the first screen ${JSON.stringify(f)}`); if (h !== 844) await p.context().close(); else var page = p;
  }
  const p = page, tile = k => p.$eval(`#vopts [data-k="${k}"] b`, e => e.textContent), opt = k => p.evaluate(k => TripEdit.V.opt[k], k), hidden = () => p.$eval('#sheet', e => e.hidden);
  await p.click('#vstyles .tcard >> nth=1'); const id = await opt('tpl');
  ok(id && await tile('music') !== 'No music' && await tile('hook') !== 'None', `picking a template fills the tiles: ${await tile('music')}, ${await tile('hook')}`);
  await p.click('#vopts [data-k=len]'); await p.click('.vqo[data-v="30"]');
  ok(await opt('len') === 30 && await hidden() && await tile('len') === '30 seconds', 'length: one tap sets it and closes the sheet');
  await p.click('#vopts [data-k=music]'); await p.waitForTimeout(400); await p.screenshot({ path: OUT + '/music.png' });
  await p.click('.vqh[data-v=sunny]'); await p.waitForFunction(() => document.querySelector('.vqh[data-v=sunny]').textContent === '■', null, { timeout: 20000 }); ok(true, 'music can be heard before choosing');
  await p.click('.vqo[data-v=sunny]'); ok(await opt('music') === 'sunny' && !await hidden(), 'music set, sheet stays open for the volume');
  await p.click('.vqhd .btn'); ok(await hidden() && await tile('music') === 'Sunny day', 'Done closes it, tile shows the music');
  await p.click('#vopts [data-k=hook]'); await p.fill('#vqBody input[type=text]', 'Goa <b>2026</b>'); await p.click('.vqhd .btn');
  ok(await hidden() && await opt('hook') === 'Goa <b>2026</b>' && await tile('hook') === 'Goa <b>2026</b>', 'hook text typed, one tap on Done keeps it');
  await p.click('#vopts [data-k=cap]'); await p.click('.vqo[data-v=off]'); await p.click('.vqhd .btn'); ok(await tile('cap') === 'No captions', 'captions off');
  await p.click('.vhx[data-k=all]'); await p.waitForTimeout(400); await p.screenshot({ path: OUT + '/all.png' });
  await p.selectOption('#vqBody [data-k=pace]', 'fast'); await p.click('#vqBody [data-k=fit]'); ok(await opt('pace') === 'fast' && await opt('fit') === true, 'All settings holds the full form');
  await p.keyboard.press('Escape'); ok(await hidden(), 'Esc closes a sheet');
  await p.click('#vqEdit'); await p.waitForTimeout(400); await p.screenshot({ path: OUT + '/clips.png' }); await p.click('#vqBody [data-act=vDel] >> nth=0');
  ok(await p.evaluate(() => TripEdit.V.clips.length) === 19 && await p.$$eval('#vqBody .vclip', l => l.length) === 19 && await p.$$eval('.vsth', l => l.length) === 19, 'a clip removed in the clips sheet'); await p.click('.vqhd .btn');
  // gallery
  await p.click('#vqAll'); await p.click('.ttabs [data-t=travel]'); await p.waitForTimeout(600); await p.screenshot({ path: OUT + '/gallery.png' });
  ok(!await p.$eval('#vstyles', e => e.classList.contains('vrow')), 'See all opens the gallery');
  await p.locator('#vstyles .tcard').nth(20).click(); await p.waitForTimeout(300); const g = await fit(p), t = await opt('tpl');
  const vis = await p.evaluate(() => { const r = document.querySelector('.tcard[aria-pressed=true]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; });
  ok(g.y === 0 && vis && t !== id, 'picking there closes it, back at the top with the pick in view'); await p.screenshot({ path: OUT + '/picked.png' });
  await p.click('.ttabs [data-t=styles]'); await p.click('#vstyles [data-s=travel]'); ok(!await opt('tpl') && await opt('style') === 'travel', 'creator styles in the row');
  await p.click('#vMakeBtn'); await p.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 }); await p.waitForSelector('.vedbar'); ok(true, 'reel made, editor open');
  await p.click('[data-act=vEdClose]'); await p.waitForTimeout(300); await p.screenshot({ path: OUT + '/after.png', fullPage: true });
  await p.setViewportSize({ width: 1100, height: 844 }); await p.waitForSelector('#vopts select'); ok(!await p.$('.vqts') && !!await p.$('ul.vclips'), 'wider window goes back to the full page');
  await p.evaluate(() => TripEdit.A.vClear()); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForSelector('.vqts'); ok(await p.$eval('#vh1', e => e.textContent) !== 'New reel', 'cleared: the intro is back');
  const d = await open(1280, 900, false); await d.screenshot({ path: OUT + '/desktop.png' }); ok(!await d.$('.vqts') && !await d.isVisible('#vqEdit') && !!await d.$('#vopts select'), 'desktop unchanged');
  ok(!errs.length, 'no page errors ' + errs.join(' | ')); await b.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
