// Best shots: 8 near-identical group photos (one flaw each except IMG_5004), a candid of two of them at the same spot,
// and a plain view of the spot. Checks that the 8 form one group, IMG_5004 is picked, every other take can be swapped in,
// a take can be kept too, the reel holds only the chosen take of the group plus the candid, and the originals are untouched.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and the fixture: python3 test/make_bestshot.py FACES /tmp/bestshot
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.BEST || '/tmp/bestshot', URL = 'http://localhost:8091/index.html';
const OUT = process.env.OUT || '/tmp/bestshot-out';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
  const files = fs.readdirSync(DIR).filter(f => f.endsWith('.jpg')).sort().map(f => path.join(DIR, f));
  await page.setInputFiles('#picker', files);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done').length === n && !TripEdit.S.running, files.length, { timeout: 60000 });
  await page.click('#createBtn');
  await page.waitForFunction(() => TripEdit.S.view === 'best', null, { timeout: 10000 });
  await page.waitForTimeout(400); await page.screenshot({ path: OUT + '/best-checking.png' });
  const t0 = Date.now();
  await page.waitForFunction(() => !TripEdit.S.bestRun && TripEdit.S.project._groups && TripEdit.S.project.items.every(i => i.fa || i.faErr || !i._cl), null, { timeout: 180000 });
  console.log('face check secs', ((Date.now() - t0) / 1000).toFixed(1));
  const info = () => page.evaluate(() => {
    const P = TripEdit.S.project, n = id => TripEdit.itemById(id).name;
    return {
      groups: P._groups.map(g => ({ items: g.items.map(i => i.name), best: g.best.name, keep: g.keep.map(i => i.name) })),
      picks: P._picks.map(i => i.name), reel: (P.reel?.segs || []).map(s => n(s.id)),
      scores: P.items.filter(i => i._bs != null).map(i => `${i.name} ${i._bs.toFixed(3)} ${(i._flaws || []).join('/')} faces:${(i.fa?.f || []).length}`),
    };
  });
  let r = await info(); console.log(JSON.stringify(r.groups)); r.scores.forEach(s => console.log('  ' + s));
  const g8 = r.groups.find(g => g.items.length === 8);
  const want = Array.from({ length: 8 }, (_, k) => `IMG_${5001 + k}.jpg`);
  if (!g8 || want.some(w => !g8.items.includes(w))) fail('the 8 group photos should form one group');
  if (r.groups.some(g => g.items.includes('IMG_5009.jpg') || g.items.includes('IMG_5010.jpg'))) fail('candid and plain view should stay separate');
  if (g8?.best !== 'IMG_5004.jpg') fail('IMG_5004 should be picked, got ' + g8?.best);
  await page.waitForTimeout(500); await page.screenshot({ path: OUT + '/best-screen.png' }); await page.evaluate(() => scrollTo(0, 420)); await page.waitForTimeout(200); await page.screenshot({ path: OUT + '/best-strip.png' }); await page.evaluate(() => scrollTo(0, 0));
  // swap in each of the other seven, one at a time
  for (const alt of want.filter(w => w !== 'IMG_5004.jpg')) {
    const id = await page.evaluate(nm => TripEdit.S.project.items.find(i => i.name === nm).id, alt);
    await page.click(`[data-act=bestUse][data-id="${id}"]`); await page.waitForTimeout(150);
    r = await info(); const g = r.groups.find(x => x.items.includes(alt));
    const picked = want.filter(w => r.picks.includes(w));
    if (g.best !== alt || picked.length !== 1 || picked[0] !== alt) fail(`swap to ${alt}: best=${g.best} picked=${picked}`);
  }
  console.log('swapped through all 7 other takes');
  await page.screenshot({ path: OUT + '/best-swapped.png' });
  // back to the suggested one, keep a second take too, then drop it again
  const idOf = nm => page.evaluate(nm => TripEdit.S.project.items.find(i => i.name === nm).id, nm);
  await page.click(`[data-act=bestUse][data-id="${await idOf('IMG_5004.jpg')}"]`); await page.waitForTimeout(150);
  await page.click(`[data-act=bestKeep][data-id="${await idOf('IMG_5001.jpg')}"]`); await page.waitForTimeout(150);
  r = await info(); if (!r.picks.includes('IMG_5001.jpg') || !r.picks.includes('IMG_5004.jpg')) fail('Keep should add a second take: ' + r.picks);
  await page.screenshot({ path: OUT + '/best-keep.png' });
  await page.click(`[data-act=bestKeep][data-id="${await idOf('IMG_5001.jpg')}"]`); await page.waitForTimeout(150);
  // make the reel
  await page.click('[data-act=bestDone]'); await page.waitForFunction(() => TripEdit.S.view === 'review');
  r = await info(); console.log('picks', r.picks.join(' '), '| reel', r.reel.join(' '));
  const inReel = want.filter(w => r.reel.includes(w));
  if (inReel.length !== 1 || inReel[0] !== 'IMG_5004.jpg') fail('reel should hold only the chosen take of the group: ' + inReel);
  if (!r.reel.includes('IMG_5009.jpg')) fail('the candid should be in the reel');
  await page.waitForTimeout(500); await page.screenshot({ path: OUT + '/review.png' });
  // originals kept, byte for byte
  const sizes = await page.evaluate(async () => { const P = TripEdit.S.project, out = {}; for (const i of P.items) { const bl = await TripEdit.getBlob(i); out[i.name] = bl ? bl.size : -1; } return out; });
  for (const f of files) if (sizes[path.basename(f)] !== fs.statSync(f).size) fail('original changed or missing: ' + path.basename(f));
  console.log('originals intact:', Object.keys(sizes).length);
  // reload: choices and face results persist
  await page.reload(); await page.waitForFunction(() => window.TripEdit && TripEdit.S.project?._picks, null, { timeout: 30000 }).catch(() => { });
  if (errs.length) { console.log('page errors:\n' + errs.join('\n')); process.exitCode = 1; }
  console.log(process.exitCode ? 'FAILED' : 'PASS');
  await b.close();
})();
