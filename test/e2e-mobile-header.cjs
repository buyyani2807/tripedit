// Phone header: at 320-430px wide nothing in the top bar overlaps or runs off screen, on Home and on every trip step,
// with Sign in and Install app both showing (the worst case, as on iPhone Safari). Trip steps sit on their own row.
// Needs the 8091 server (cd public && python3 -m http.server 8091) and photos in PHOTOS (default /tmp/ptest).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.PHOTOS || '/tmp/ptest', URL = 'http://localhost:8091/index.html';
const files = fs.readdirSync(DIR).filter(f => /\.jpe?g$/i.test(f)).slice(0, 20).map(f => path.join(DIR, f));
const check = () => {
  for (const id of ['acctBtn', 'instBtn']) document.getElementById(id).hidden = false;
  const W = innerWidth, top = document.querySelector('.top'), nav = top.querySelector('#steps'), bad = [];
  const els = [...[...top.children].filter(e => e !== nav), ...nav.children].filter(e => e.getBoundingClientRect().width > 0);
  const name = e => e.id || e.textContent.trim().slice(0, 12) || e.className;
  els.forEach((e, i) => { const a = e.getBoundingClientRect();
    if (a.left < -1 || a.right > W + 1) bad.push('off screen: ' + name(e));
    if (e.scrollWidth > e.clientWidth + 2) bad.push('text cut: ' + name(e));
    els.slice(i + 1).forEach(f => { const b = f.getBoundingClientRect(); if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push('overlap: ' + name(e) + ' / ' + name(f)); }); });
  if (document.documentElement.scrollWidth > W + 1) bad.push('page scrolls sideways');
  return bad;
};
(async () => {
  const b = await chromium.launch(), fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  for (const W of [320, 375, 390, 430]) {
    const ctx = await b.newContext({ viewport: { width: W, height: 800 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
    await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view);
    const look = async label => { await page.waitForTimeout(400); const bad = await page.evaluate(check); console.log(W, label, bad.join('; ') || 'ok'); bad.forEach(m => fail(`${W}px ${label}: ${m}`)); };
    await look('home');
    await page.evaluate(() => TripEdit.A.newTrip({})); await page.setInputFiles('#picker', files);
    await page.waitForFunction(() => { const P = TripEdit.S.project; return P && !TripEdit.S.running && P.items.length && P.items.every(i => i.status === 'done' || i.status === 'error'); }, null, { timeout: 120000, polling: 500 });
    await look('upload');
    await page.evaluate(() => TripEdit.A.create({})); await page.waitForTimeout(2000);
    if (await page.evaluate(() => TripEdit.S.view) === 'best') { await look('best'); await page.evaluate(() => TripEdit.A.bestDone({})); await page.waitForTimeout(2000); }
    await look('review');
    const rows = await page.evaluate(() => [document.querySelector('.brand').getBoundingClientRect().bottom, document.querySelector('#steps').getBoundingClientRect().top]);
    if (rows[1] < rows[0] - 1) fail(`${W}px: trip steps should sit on their own row under the logo`);
    await page.evaluate(() => TripEdit.A.go({ v: 'share' })); await look('share');
    for (const f of ['studio', 'aiHub', 'plans']) { await page.evaluate(f => TripEdit.A[f]({}), f); await look(f); }
    await ctx.close();
  }
  await b.close();
})();
