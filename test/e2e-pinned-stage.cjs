// Photo editor and collage: the picture is always in sight while a tool is open (on phones the panel never covers it, and the page
// doesn't scroll), every tool can be reached, and nothing is wider than the screen. Checked on tall and short phones and on a desktop.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and photos in PHOTOS (default /tmp/ptest/p*.jpg).
const { chromium } = require('playwright'), PT = require('./_tools.cjs');
const fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp', DIR = process.env.PHOTOS || '/tmp/ptest';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  await Promise.all([[390, 844], [390, 664], [375, 553], [1280, 800]].map(async ([w, h]) => {
    const phone = w < 900, errs = [], ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone }), page = await ctx.newPage(), n = `${w}x${h}`; page.on('pageerror', e => errs.push(e.message));
    await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' }); await page.evaluate(() => TripEdit.A.collageNew());
    await page.setInputFiles('#photoPicker', fs.readdirSync(DIR).filter(f => /^p[0-3]\.jpg$/.test(f)).map(f => path.join(DIR, f)));
    await page.waitForFunction(() => TripEdit.S.project?.items.length && TripEdit.S.project.items.every(i => i.status === 'done'), null, { timeout: 60000 });
    if (await page.evaluate(() => TripEdit.S.view) !== 'collage') await page.evaluate(() => TripEdit.A.go({ v: 'collage' }));
    const every = async (what, cv) => {
      await page.waitForSelector(cv); await page.waitForTimeout(500);
      const tools = await page.$$eval('.phrail [data-act=tool]', l => l.map(x => x.dataset.t)), bad = [], seen = await page.$$eval('.phrail [data-act=tool]', (l, h) => l.filter(x => { const r = x.getBoundingClientRect(); return r.height && r.bottom < h - 40; }).map(x => x.dataset.t), h);
      console.log(n, what, 'in sight without scrolling:', seen.join(' ')); ok(['stickers', 'text'].every(t => seen.includes(t)), `${n} ${what}: Stickers and Text in sight at once`);
      for (const t of tools) {
        await PT.open(page, t, 320); await page.evaluate(() => Promise.all(document.querySelector('.phsheet').getAnimations().map(a => a.finished.catch(() => 0))));
        const r = await page.evaluate(cv => { const q = s => document.querySelector(s)?.getBoundingClientRect(), c = q(cv), p = q('.phsheet'); return { c: [c.left, c.top, c.right, c.bottom], p: p && [p.left, p.top, p.right, p.bottom], over: Math.max(0, ...[...document.querySelectorAll('.tpanel *')].filter(e => e.clientWidth && getComputedStyle(e).overflowX === 'visible').map(e => { const s = e.closest('.chips,.styles,.vart,.swr,.colLayouts'); return s ? 0 : e.scrollWidth - document.querySelector('.tpanel').clientWidth; })), stuck: [...document.querySelectorAll('.tpanel .chips,.tpanel .styles,.tpanel .vart')].some(e => e.scrollWidth > e.clientWidth + 1 && !/auto|scroll/.test(getComputedStyle(e).overflowX)), sw: document.documentElement.scrollWidth, sy: scrollY, px: document.querySelector('.phx').scrollTop }; }, cv);
        const clear = phone ? r.c[3] <= r.p[1] + 1 : r.c[2] <= r.p[0] + 1, small = Math.max(r.c[2] - r.c[0], r.c[3] - r.c[1]) < (h < 600 ? 110 : 160);
        if (!clear || small || r.c[1] < 0 || r.c[0] < -1 || r.p[3] > h + 1 || r.sw > w || r.sy || r.px || r.over > 1 || r.stuck) bad.push(t + ' ' + JSON.stringify(r));
      }
      ok(!bad.length, `${n} ${what}: picture in sight with each of ${tools.length} tools open ` + bad.join(' | ')); await PT.open(page, 'stickers', 400); await page.screenshot({ path: `${OUT}/stage-${what}-${n}.png` }); await PT.close(page);
    };
    await every('collage', '#colc');
    const B = await page.locator('#colc').boundingBox(); await page.mouse.click(B.x + B.width * 0.25, B.y + B.height * 0.25); await page.waitForTimeout(400); ok(await page.evaluate(() => TripEdit.S.colSel) === 0, n + ': tap on the collage selects a photo');
    await page.evaluate(() => TripEdit.A.edit({ id: TripEdit.S.project.collage.ids[0] })); await every('editor', '#ec');
    ok(!errs.length, n + ': no page errors ' + errs.join(' | ')); await ctx.close();
  }));
  await b.close();
})();
