// Collage copies on Home: picking the same photos for a new collage reopens the saved one, "New collage" inside a collage
// starts its own project, old copies can be removed from Home (keeping the newest), and the last project card clears the tab bar.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and photos in PHOTOS (default /tmp/ptest/p*.jpg, 5 or more).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.PHOTOS || '/tmp/ptest', URL = 'http://localhost:8091/index.html';
(async () => {
  const b = await chromium.launch(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  const all = fs.readdirSync(DIR).filter(f => f.endsWith('.jpg')).sort().map(f => path.join(DIR, f)), four = all.slice(0, 4);
  const count = () => page.evaluate(async () => (await TripEdit.DB.all('projects')).filter(p => p.items?.length).length);
  const pick = async (act, files) => { await page.evaluate(a => TripEdit.A[a](), act); await page.setInputFiles('#photoPicker', files); await page.waitForTimeout(400);
    await page.waitForFunction(() => TripEdit.S.view === 'collage' && TripEdit.S.project?.items.every(i => i.status === 'done'), null, { timeout: 60000 }); await page.waitForTimeout(600); };
  await pick('collageNew', four); const p1 = await page.evaluate(() => TripEdit.S.project.id);
  console.log('first collage', p1, 'projects:', await count());
  // Home -> Collage with the same 4 photos: reopens it
  await page.evaluate(() => TripEdit.A.home()); await page.waitForTimeout(500); await pick('collageNew', four);
  const r2 = [await page.evaluate(() => TripEdit.S.project.id), await count()]; console.log('same photos again ->', r2.join(' '));
  if (r2[0] !== p1 || r2[1] !== 1) fail('the same photos should reopen the saved collage, not save a copy');
  // "Done. Make another? New collage" inside the collage with other photos: a new project, the first collage unchanged
  await pick('collageNew', all.slice(3, 5)); const r3 = await page.evaluate(async id => [TripEdit.S.project.id, (await TripEdit.DB.all('projects')).find(p => p.id === id).collage.ids.length], p1);
  console.log('new collage inside a collage ->', r3.join(' '), 'projects:', await count());
  if (r3[0] === p1 || r3[1] !== 4) fail('New collage should start its own project and leave the first one as it was');
  // older versions left copies (renamed "Family trip · ..."): seed 3, then Home offers to remove them
  await page.evaluate(async id => { const P = await TripEdit.DB.get('projects', id); for (let i = 0; i < 3; i++) await TripEdit.DB.put('projects', 'pcopy' + i, { ...P, id: 'pcopy' + i, title: 'Family trip · December 2026', created: P.created - (i + 1) * 1000, updated: P.created - (i + 1) * 1000 }); }, p1);
  await page.evaluate(() => TripEdit.A.home()); await page.waitForSelector('[data-act="delCopies"]', { timeout: 5000 }).catch(() => fail('no "Remove copies" button on Home'));
  const note = await page.$eval('.dupn', e => e.innerText).catch(() => ''); console.log('note:', note.replace(/\s+/g, ' '));
  const titles = await page.$$eval('.cards .card h3', h => h.map(e => e.textContent)); console.log('titles:', titles.join(' | '));
  if (titles.some(t => t.startsWith('Family trip'))) fail('collages should not be titled "Family trip"');
  await page.screenshot({ path: '/tmp/copies-home.png', fullPage: false });
  // the last card clears the tab bar once scrolled to the bottom
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(300);
  const gap = await page.evaluate(() => { const last = [...document.querySelectorAll('section.band')].pop(), tb = document.getElementById('tabbar').getBoundingClientRect(); return Math.round(tb.top - last.getBoundingClientRect().bottom); });
  console.log('space between page end and tab bar:', gap); if (gap < 0) fail('page end is under the tab bar');
  await page.click('[data-act="delCopies"]'); await page.click('#dlgOk'); await page.waitForTimeout(800);
  const left = await page.evaluate(async () => (await TripEdit.DB.all('projects')).map(p => p.id)); console.log('left:', left.join(' '));
  if (left.length !== 2 || !left.includes(p1)) fail('should keep the newest of the copies and the other collage');
  if (await page.$('[data-act="delCopies"]')) fail('button should be gone after removing');
  console.log(errs.length ? 'errors: ' + errs.join(' | ') : 'no page errors'); if (errs.length) process.exitCode = 1;
  await b.close();
})();
