// Print: photo book and wall calendar from a trip's album. Checks the layout plan (every album photo placed once,
// 1–4 a page, chosen page count), the preview, the calendar's 12 months, and that the PDF has the right page count,
// TrimBox/BleedBox with 3 mm bleed and 300 DPI images.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and the fixture: python3 test/make_trip.py /tmp/trip
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.TRIP || '/tmp/trip', URL = 'http://localhost:8091/index.html', OUT = process.env.OUT || '/tmp/print-out';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, acceptDownloads: true }), page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  const files = fs.readdirSync(DIR).filter(f => /\.jpe?g$/i.test(f)).sort().slice(0, +(process.env.N || 120)).map(f => path.join(DIR, f));
  // Home's "Photo book or calendar" tile: with no trip yet it starts one
  await page.click('[data-act=printHome]'); await page.waitForSelector('#picker', { state: 'attached' });
  if (await page.evaluate(() => TripEdit.S.view) !== 'upload') fail('print tile without a trip should open a new trip');
  await page.setInputFiles('#picker', files);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 300000, polling: 1000 });
  await page.click('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 20000 });
  if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 180000 }); await page.click('[data-act=bestDone]'); }
  await page.waitForFunction(() => TripEdit.S.view === 'review', null, { timeout: 20000 });
  await page.evaluate(() => TripEdit.A.go({ v: 'share' })); await page.waitForSelector('[data-act=printOpen]');
  await page.click('[data-act=printOpen]'); await page.waitForSelector('#prGrid canvas'); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/book-phone.png`, fullPage: true });
  const plan = () => page.evaluate(() => { const P = TripEdit.S.project, pl = TripEdit.planBook(P), album = TripEdit.albumSections(P).flatMap(s => s.items).filter(i => i.type === 'photo').map(i => i.id), placed = pl.pages.filter(p => p.t === 'photos').flatMap(p => p.ids);
    return { size: pl.size, pages: pl.pages.length, album: album.length, placed: placed.length, uniq: new Set(placed).size, missing: album.filter(id => !placed.includes(id)).length, counts: pl.pages.filter(p => p.t === 'photos').map(p => p.ids.length), types: pl.pages.map(p => p.t[0]).join(''), canvases: document.querySelectorAll('#prGrid canvas').length }; });
  const a = await plan(); console.log('book', JSON.stringify(a));
  if (a.missing || a.uniq !== a.placed || a.placed !== a.album) fail('every album photo should be placed once');
  if (a.counts.some(c => c < 1 || c > 4)) fail('1–4 photos a page');
  if (a.pages !== a.size + 1 || a.canvases !== a.pages) fail('pages = chosen size + cover, all previewed');
  // a bigger book, shuffled, landscape-less portrait size
  const bigger = await page.evaluate(() => [...document.querySelectorAll('[data-act=prPages]:not([disabled])')].map(x => +x.dataset.v));
  console.log('page options', bigger);
  const pick = bigger.find(v => v > a.size); if (pick) { await page.click(`[data-act=prPages][data-v="${pick}"]`); const c = await plan(); console.log('bigger', JSON.stringify(c)); if (c.size !== pick || c.missing) fail('chosen page count'); }
  // more photos than the album: the book grows and still places each photo once
  if (await page.$('[data-act=prMore][data-v="1"]')) { await page.click('[data-act=prMore][data-v="1"]'); await page.waitForTimeout(800); const m = await page.evaluate(() => { const P = TripEdit.S.project, pl = TripEdit.planBook(P), ids = pl.pages.flatMap(p => p.t === 'photos' ? p.ids : []); return { n: pl.n, size: pl.size, placed: ids.length, uniq: new Set(ids).size, counts: pl.pages.filter(p => p.t === 'photos').map(p => p.ids.length).join('') }; }); console.log('more', JSON.stringify(m)); if (m.n <= a.album || m.placed !== m.n || m.uniq !== m.n) fail('album + more'); await page.screenshot({ path: `${OUT}/book-more-phone.png`, fullPage: true }); }
  await page.click('[data-act=prSize][data-v=pt]'); await page.click('[data-act=prShuffle]'); await page.waitForTimeout(800);
  const s = await plan(); if (s.missing || s.uniq !== s.placed) fail('after shuffle'); console.log('shuffled', s.counts.join(''));
  await page.fill('[data-chg=prTitle]', 'Kerala with Amma'); await page.dispatchEvent('[data-chg=prTitle]', 'change'); await page.waitForTimeout(800);
  await page.locator('#prGrid').screenshot({ path: `${OUT}/book-grid.png` });
  // PDF
  const pdfCheck = async (label, want) => {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 300000 }), page.click('[data-act=prPdf]')]);
    const f = `${OUT}/${label}.pdf`; await dl.saveAs(f); const buf = fs.readFileSync(f), txt = buf.toString('latin1');
    const pages = (txt.match(/\/Type \/Page /g) || []).length, trim = /\/TrimBox \[([\d. ]+)\]/.exec(txt)[1].split(' ').map(Number), media = /\/MediaBox \[([\d. ]+)\]/.exec(txt)[1].split(' ').map(Number);
    const im = /\/Width (\d+) \/Height (\d+)/.exec(txt), dpi = +im[1] / (media[2] / 72);
    const xref = +/startxref\n(\d+)/.exec(txt)[1], xok = txt.slice(xref, xref + 4) === 'xref';
    console.log(label, { mb: (buf.length / 1048576).toFixed(1), pages, trimMm: [(trim[2] - trim[0]) * 25.4 / 72, (trim[3] - trim[1]) * 25.4 / 72].map(v => v.toFixed(1)), bleedMm: (trim[0] * 25.4 / 72).toFixed(2), dpi: dpi.toFixed(1), xok, name: dl.suggestedFilename() });
    if (pages !== want.pages) fail(`${label}: ${pages} pages, want ${want.pages}`);
    if (Math.abs((trim[2] - trim[0]) * 25.4 / 72 - want.w) > 0.2 || Math.abs((trim[3] - trim[1]) * 25.4 / 72 - want.h) > 0.2) fail(label + ' trim size');
    if (Math.abs(trim[0] * 25.4 / 72 - 3) > 0.05) fail(label + ' bleed'); if (Math.abs(dpi - 300) > 1) fail(label + ' dpi ' + dpi); if (!xok) fail(label + ' xref offset');
    return f;
  };
  const sz = await plan(); await pdfCheck('book', { pages: sz.pages, w: 210, h: 280 });
  // calendar
  await page.click('[data-act=prKind][data-v=cal]'); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/calendar-phone.png`, fullPage: true });
  const cal = await page.evaluate(() => { const pl = TripEdit.planCalendar(TripEdit.S.project); return { n: pl.pages.length, months: pl.pages.slice(1).map(p => p.m + '/' + p.y).join(' '), canv: document.querySelectorAll('#prGrid canvas').length }; });
  console.log('calendar', JSON.stringify(cal)); if (cal.n !== 13 || cal.canv !== 13) fail('calendar should be a cover + 12 months');
  await pdfCheck('calendar', { pages: 13, w: 210, h: 297 });
  // with a trip, the Home tile opens its book
  await page.evaluate(() => TripEdit.A.home()); await page.waitForSelector('[data-act=printHome]'); await page.click('[data-act=printHome]');
  await page.waitForFunction(() => TripEdit.S.view === 'print', null, { timeout: 10000 }).catch(() => fail('print tile with a trip should open the book screen'));
  await page.goto(URL); await page.waitForSelector('[data-act=printHome]'); await page.locator('[data-act=printHome]').screenshot({ path: `${OUT}/home-tile.png` });
  console.log('ERRS', errs.slice(0, 10)); if (errs.length) fail('page errors');
  await b.close();
})();
