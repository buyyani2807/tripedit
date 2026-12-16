// Events (weddings): the Home tile opens an event; a photographer's two days split into one chapter per ceremony with
// guessed names (Haldi, Mehendi, Sangeet, Wedding, Reception) that can be renamed; the album keeps a few posed group
// photos and detail shots per chapter and the couple (found as the people in most photos) in every chapter; the film is
// a highlight film with chapter titles and 1–5 minute lengths, with Teaser and 30s reel edits; the print screen offers
// the wedding album style with chapter pages. Trips never get the event edits.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and the fixture: python3 test/make_wedding.py /tmp/faces /tmp/wedding
// (/tmp/faces: for f in obama.jpg obama2.jpg biden.jpg; curl -sLO https://raw.githubusercontent.com/ageitgey/face_recognition/master/examples/$f, plus the
//  knn_examples images saved as train_biden_biden2.jpg kit1.jpeg kit2.jpeg rose1.jpg rose2.jpg alex1.jpg alex2.jpg)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.WEDDING || '/tmp/wedding', URL = 'http://localhost:8091/index.html', OUT = process.env.OUT || '/tmp/event-out';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const tap = sel => page.$eval(sel, el => el.click());
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });

  // 1. Home tile -> event upload page with the type chips and names box
  await page.waitForSelector('[data-act=newEvent]'); await page.$eval('[data-act=newEvent]', el => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `${OUT}/home-tile.png` });
  await tap('[data-act=newEvent]'); await page.waitForSelector('#picker', { state: 'attached' });
  const up = await page.evaluate(() => ({ h1: document.querySelector('h1').textContent, ev: TripEdit.S.project.event, len: TripEdit.S.project.settings.reelLen, types: document.querySelectorAll('[data-act=evType]').length, names: !!document.querySelector('[data-chg=evNames]') }));
  console.log('upload page', JSON.stringify(up));
  if (up.h1 !== 'Add your wedding' || up.ev?.type !== 'wedding' || up.len !== 180 || up.types !== 5 || !up.names) fail('event upload page');
  const files = fs.readdirSync(DIR).filter(f => /\.(jpg|webm)$/.test(f)).sort().map(f => path.join(DIR, f));
  await page.setInputFiles('#picker', files);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 180000 });
  const ch = await page.evaluate(() => { const P = TripEdit.S.project; return { title: P.title, chapters: P._days.map(d => [d.key, TripEdit.dayLabel(P, d.key), d.items.length]) }; });
  console.log('title', ch.title); ch.chapters.forEach(c => console.log('  chapter', c.join(' · ')));
  const want = ['Haldi', 'Mehendi', 'Sangeet', 'Wedding', 'Reception'];
  if (ch.chapters.length !== 5) fail('should find 5 chapters, found ' + ch.chapters.length);
  const got = ch.chapters.map(c => c[1]), right = got.filter((g, i) => g === want[i]).length;
  console.log(`  guessed ${right} of 5 chapter names right`); if (right < 4) fail('chapter names ' + got.join(', '));
  if (ch.title !== 'Wedding · 12–13 Dec') fail('title without names: ' + ch.title);
  await page.fill('[data-chg=evNames]', 'Priya & Rahul'); await page.dispatchEvent('[data-chg=evNames]', 'change');
  const t2 = await page.evaluate(() => TripEdit.S.project.title); console.log('title with names', t2); if (t2 !== 'Priya & Rahul · Wedding') fail('title ' + t2);
  // rename a chapter from the upload page
  await page.$eval('.chapin', el => { el.value = 'Haldi ceremony'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  const rn = await page.evaluate(() => { const P = TripEdit.S.project; return TripEdit.dayLabel(P, P._days[0].key); }); if (rn !== 'Haldi ceremony') fail('rename chapter ' + rn);
  await page.screenshot({ path: `${OUT}/upload.png`, fullPage: true });

  // 2. picks and the film
  await tap('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
  if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 180000 }); await tap('[data-act=bestDone]'); }
  await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
  const t0 = Date.now();
  await page.waitForFunction(() => !TripEdit.S.pplRun && TripEdit.needPeople(TripEdit.S.project).length === 0, null, { timeout: 400000 });
  console.log(`faces and people checked in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  await page.evaluate(() => { const P = TripEdit.S.project; TripEdit.curate(P); TripEdit.A.regen?.(); });
  await page.waitForTimeout(500);
  const info = () => page.evaluate(() => {
    const P = TripEdit.S.project, R = P.reel, I = TripEdit.itemById;
    const st = P._stars, ppl = (P._people || []).filter(o => o.shown).map(o => ({ id: o.id, n: o.n, names: [...o.items].slice(0, 3).map(i => i.name) }));
    const byCh = P._days.map(d => { const ps = P._picks.filter(p => p._day === d.key); return { ch: TripEdit.dayLabel(P, d.key), n: ps.length, all: d.items.filter(i => i.type === 'photo').length, posed: ps.filter(p => TripEdit.evShot(p) === 'posed').length, det: ps.filter(p => p._cat === 'detail').length, couple: ps.filter(p => st?.ids.size === 2 && (p._who || []).filter(x => st.ids.has(x)).length === 2).length }; });
    return { stars: st ? { auto: st.auto, n: st.ids.size } : null, ppl, byCh, edit: R.edit, name: R.name, len: Math.round(TripEdit.reelLength(P)), shots: R.segs.length, caps: R.segs.filter(g => g.cap).map(g => g.cap.k + ':' + (g.cap.day ? TripEdit.dayLabel(P, g.cap.day) : '')),
      clips: R.segs.filter(g => I(g.id).type === 'video').length, whys: P._picks.slice(0, 14).map(p => `${p.name} [${TripEdit.dayLabel(P, p._day)}]: ${p._why}`),
      skips: [...new Set(TripEdit.S.project.items.filter(i => i._skip).map(i => i._skip.replace(/^.* already/, '… already')))],
      lens: [...document.querySelectorAll('[data-k=reelLen]')].map(x => x.textContent).join(','), card: document.querySelector('.evcard')?.textContent.replace(/\s+/g, ' ').trim() };
  });
  const a = await info();
  console.log('people', JSON.stringify(a.ppl)); console.log('stars', JSON.stringify(a.stars));
  a.byCh.forEach(c => console.log(`  ${c.ch}: ${c.n} of ${c.all} · posed ${c.posed} · details ${c.det} · couple ${c.couple}`));
  console.log(`film: ${a.name} (${a.edit}) ${a.len}s, ${a.shots} shots, ${a.clips} clips · captions ${a.caps.join(', ')}\n  lengths ${a.lens}\n  ${a.whys.join('\n  ')}\n  skips: ${a.skips.join(' | ')}\n  card: ${a.card}`);
  if (a.edit !== 'eFilm') fail('first cut should be the highlight film, got ' + a.edit);
  if (a.lens !== '1 min,2 min,3 min,5 min') fail('lengths ' + a.lens);
  if (a.caps.filter(c => c.startsWith('day:')).length < 3) fail('film should title its chapters');
  if (!a.stars || a.stars.n !== 2) fail('the couple should be found as the 2 people in most photos');
  if (a.byCh.some(c => c.couple < 1)) fail('every chapter should have the couple together');
  if (a.byCh.some(c => c.posed > 2)) fail('at most 2 posed group photos a chapter in this size');
  if (!a.card) fail('event card on Review');
  await page.screenshot({ path: `${OUT}/review.png`, fullPage: false });
  await page.$eval('.evcard', el => el.scrollIntoView({ block: 'start' })); await page.screenshot({ path: `${OUT}/review-card.png` });

  // 3. other edits
  for (const k of ['eTeaser', 'eReel']) {
    const r = await page.evaluate(k => { const P = TripEdit.S.project, R = TripEdit.planReel(P, 3, { edit: k }); return { len: Math.round(R.segs.reduce((s, g) => s + g.dur, 0)), n: R.segs.length }; }, k);
    console.log(k, JSON.stringify(r)); if (r.len > (k === 'eTeaser' ? 64 : 34) || r.len < (k === 'eTeaser' ? 30 : 15)) fail(k + ' length ' + r.len);
  }
  // a trip never ranks event edits
  const tripEdits = await page.evaluate(() => { const P = { ...TripEdit.S.project, event: undefined }; return TripEdit.rankEdits(TripEdit.tripProfile(P), P).map(r => r.k); });
  if (tripEdits.some(k => /^e[A-Z]/.test(k))) fail('trip got event edits ' + tripEdits);

  // 4. print: wedding album style with chapter pages
  await page.evaluate(() => TripEdit.A.go({ v: 'print' })); await page.waitForSelector('#prGrid canvas');
  await page.waitForTimeout(2500);
  const pr = await page.evaluate(() => ({ style: TripEdit.S.project.print?.style, sizes: [...document.querySelectorAll('[data-act=prSize]')].map(x => x.textContent), sum: document.querySelector('#prSum')?.textContent, pages: document.querySelectorAll('#prGrid canvas').length }));
  console.log('print', JSON.stringify(pr));
  if (pr.style !== 'wed') fail('print style should be the wedding album');
  await page.screenshot({ path: `${OUT}/print.png`, fullPage: false });
  await page.$eval('#prGrid', el => el.scrollIntoView({ block: 'start' })); await page.screenshot({ path: `${OUT}/print-pages.png` });

  if (errs.length) fail('page errors: ' + errs.slice(0, 5).join(' | '));
  await b.close();
  console.log(process.exitCode ? 'event test FAILED' : 'event test passed');
})();
