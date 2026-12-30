// Closed eyes: photos where someone's eyes are shut stay out of Reel Studio / 1-tap / photo dump reels (with a "Use it"
// option) and out of Trip highlights picks (unless the person adds them back).
// Needs the 8091 server (python3 -m http.server 8091 -d public) and the fixture in /tmp/eyes: 6 portraits taken an hour
// apart, DUMP_3_closed.jpg and DUMP_5_closed.jpg with eyes shut. Faces: see test/make_bestshot.py; build the photos
// with person(k, blink, out_w=760) from that file pasted on backdrop(1200, 1600).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.EYES || '/tmp/eyes', URL = 'http://localhost:8091/index.html';
const check = (ok, m) => { console.log(ok ? 'ok:' : 'FAIL', m); if (!ok) process.exitCode = 1; };
(async () => {
  const files = fs.readdirSync(DIR).filter(f => /\.jpe?g$/i.test(f)).sort().map(f => path.join(DIR, f)), closed = files.filter(f => /closed/.test(f)).map(f => path.basename(f));
  const b = await chromium.launch(), errs = [];
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view === 'home');
  // 1. Reel Studio with a photo dump
  await page.evaluate(() => TripEdit.A.studio()); await page.setInputFiles('#vpick', files);
  await page.waitForFunction(n => TripEdit.V.clips.length === n && TripEdit.V.clips.every(c => c.status === 'done'), files.length, { timeout: 120000 });
  const shut = await page.evaluate(() => TripEdit.V.clips.filter(c => c.shut).map(c => c.name).sort());
  check(JSON.stringify(shut) === JSON.stringify(closed), `eye check marks ${shut.join(', ') || 'none'} (expected ${closed.join(', ')})`);
  await page.evaluate(() => { TripEdit.V.opt.cap = 'off'; }); if (!await page.evaluate(() => !!TripEdit.V.plan)) await page.click('#vMakeBtn');
  await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 });
  const used = () => page.evaluate(() => [...new Set(TripEdit.V.plan.segs.map(s => TripEdit.V.clips.find(c => c.id === s.clip)?.name))].sort());
  let u = await used(), notes = await page.evaluate(() => TripEdit.V.plan.notes || []);
  check(!u.some(n => closed.includes(n)) && u.length === files.length - closed.length, `reel uses ${u.join(', ')}`);
  check(notes.some(n => /Left out 2 photos where eyes are closed/.test(n)), `note: ${notes.join(' | ')}`);
  // 2. "Use it" puts one back
  const id = await page.evaluate(n => TripEdit.V.clips.find(c => c.name === n).id, closed[0]);
  await page.evaluate(id => TripEdit.A.vUseShut({ id }), id); await page.waitForTimeout(600); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 });
  u = await used(); check(u.includes(closed[0]) && !u.includes(closed[1]), `after Use it: ${u.join(', ')}`);
  // 3. Trip highlights: closed eyes are skipped with a reason
  await page.evaluate(() => TripEdit.A.home()); await page.click('[data-act=newTrip]'); await page.setInputFiles('#picker', files);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done').length === n && !TripEdit.S.running, files.length, { timeout: 120000 });
  await page.click('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 30000 });
  await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); if (await page.evaluate(() => TripEdit.S.view === 'best')) await page.click('[data-act=bestDone]');
  await page.waitForFunction(() => TripEdit.S.view === 'review', null, { timeout: 30000 }); await page.waitForTimeout(800);
  const t = await page.evaluate(() => TripEdit.S.project.items.map(i => [i.name, i._pick, i._skip]));
  const bad = t.filter(([n, p]) => closed.includes(n) === !!p);
  check(!bad.length, `trip picks ${JSON.stringify(t)}`);
  check(t.filter(([n]) => closed.includes(n)).every(([, , s]) => /Eyes closed/.test(s)), 'trip says why: Eyes closed');
  check(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
})();
