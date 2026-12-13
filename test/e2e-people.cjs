// People: faces matched on this device group each person's photos (no mix-ups), passers-by seen once aren't listed,
// everyone seen twice gets into the album and nobody fills it, a starred favourite gets more picks and a reason, and
// the person can name, fix ("Not them"), join and hide people; all of it survives a reload. Face numbers never go into
// a Friends trip upload (only it.fa is shared, it.pe stays local).
// Needs the 8091 server (python3 -m http.server 8091 -d public) and the fixture: python3 test/make_people.py /tmp/faces /tmp/people
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.PEOPLE || '/tmp/people', URL = 'http://localhost:8091/index.html';
const OUT = process.env.OUT || '/tmp/people-out';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const truth = JSON.parse(fs.readFileSync(path.join(DIR, 'truth.json')));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const tap = sel => page.$eval(sel, el => el.click());
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
  const files = fs.readdirSync(DIR).filter(f => f.endsWith('.jpg')).sort().map(f => path.join(DIR, f));
  await page.setInputFiles('#picker', files);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done').length === n && !TripEdit.S.running, files.length, { timeout: 90000 });
  await page.click('#createBtn');
  await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
  if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await tap('[data-act=bestDone]'); }
  await page.waitForFunction(() => TripEdit.S.view === 'review', null, { timeout: 10000 });
  const t0 = Date.now();
  await page.waitForFunction(() => !TripEdit.S.pplRun && TripEdit.needPeople(TripEdit.S.project).length === 0 && document.querySelector('details.ppl .pp'), null, { timeout: 300000 });
  console.log(`people matched in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  const state = () => page.evaluate(() => {
    const P = TripEdit.S.project; TripEdit.curate(P);
    return { ppl: P._people.filter(o => o.shown).map(o => ({ id: o.id, label: o.label, fav: o.fav, n: o.n, items: [...o.items].map(i => i.name), keys: o.f.map(x => x.k) })), picks: P._picks.map(i => ({ name: i.name, why: i._why })), people: P.people || [] };
  });
  // who is each group? (the one identity all its photos share)
  const idOf = o => { const c = {}; o.items.forEach(f => truth[f].forEach(w => c[w] = (c[w] || 0) + 1)); return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; };
  let s = await state();
  const ids = s.ppl.map(idOf);
  console.log('people: ' + s.ppl.map((o, k) => `${ids[k]} ×${o.n}`).join(', '));
  s.ppl.forEach((o, k) => o.items.forEach(f => { if (!truth[f].includes(ids[k])) fail(`${f} (${truth[f]}) grouped with ${ids[k]}`); }));
  if (new Set(ids).size !== ids.length) fail('one person split into two groups: ' + ids);
  for (const w of ['obama', 'biden', 'kit', 'rose', 'alex']) if (!ids.includes(w)) fail(`${w} not found`);
  if (ids.includes('stranger')) fail('a passer-by seen once is listed');
  // everyone is in the album; nobody fills it
  const inPicks = w => s.picks.filter(p => truth[p.name].includes(w)).length;
  console.log('picks: ' + s.picks.length + ' · ' + ['obama', 'biden', 'kit', 'rose', 'alex'].map(w => `${w} ${inPicks(w)}`).join(', '));
  for (const w of ['obama', 'biden', 'kit', 'rose', 'alex']) if (!inPicks(w)) fail(`${w} has no photo in the album`);
  if (inPicks('obama') > s.picks.length / 2) fail('one person is in more than half the album');
  await page.$eval('details.ppl', d => d.open = true); await page.waitForTimeout(300);
  await (await page.$('details.ppl')).screenshot({ path: `${OUT}/people-card.png` });
  // star Alex (2 photos): both of Alex's photos are picked and the reason says so; the reel gives Alex more time
  const alex = s.ppl[ids.indexOf('alex')], rose = s.ppl[ids.indexOf('rose')];
  await tap(`[data-act=pplFav][data-p="${alex.id}"]`); await page.waitForTimeout(200);
  s = await state();
  const alex2 = s.ppl.find(o => o.items.some(f => truth[f].includes('alex')));
  if (!alex2?.fav) fail('star did not stick'); if (!s.people.length) fail('starred person not stored');
  const ap = s.picks.filter(p => truth[p.name].includes('alex'));
  console.log(`after starring alex: ${ap.length} picks · ${ap.map(p => p.why).join(' | ')}`);
  if (ap.length < 2) fail('favourite did not get more picks');
  if (!ap.every(p => /favourite/.test(p.why))) fail('favourite reason missing');
  // name Rose in her card; the reason uses the name
  await tap(`[data-act=pplOpen][data-p="${rose.id}"]`); await page.waitForSelector('#dlg:not([hidden]) input[data-chg=pplName]');
  await page.waitForTimeout(300); await page.screenshot({ path: `${OUT}/person-dialog.png` });
  await page.fill('#dlg input[data-chg=pplName]', 'Rose'); await page.$eval('#dlg input[data-chg=pplName]', el => el.dispatchEvent(new Event('change', { bubbles: true })));
  await page.waitForTimeout(200);
  await tap('#dlg [data-act=pplFav]'); await page.waitForTimeout(200);
  s = await state();
  const roseP = s.ppl.find(o => o.label === 'Rose'); if (!roseP) fail('name not shown'); else if (!roseP.fav) fail('star from the card did not stick');
  const rw = s.picks.filter(p => truth[p.name].includes('rose') && !truth[p.name].includes('alex')).map(p => p.why);
  if (!rw.some(w => /Has Rose, one of your favourite people/.test(w))) fail('named reason missing: ' + rw.join(' | '));
  await tap('#dlg [data-act=pplClose]');
  // "Not them": move one of Obama's photos out of his group
  const ob = s.ppl.find(o => idOf(o) === 'obama'), before = ob.n;
  await tap(`[data-act=pplOpen][data-p="${ob.id}"]`); await page.waitForSelector('#dlg:not([hidden]) [data-act=pplNot]');
  const k = await page.evaluate(() => [...document.querySelectorAll('#dlg [data-act=pplNot]')].pop().dataset.k);
  await page.evaluate(k => document.querySelector(`#dlg [data-act=pplNot][data-k="${k}"]`).click(), k); await page.waitForTimeout(200);
  s = await state();
  const ob2 = s.ppl.find(o => idOf(o) === 'obama' && o.n > 1);
  if (!ob2 || ob2.n !== before - 1) fail(`"Not them" didn't move the photo out (${before} → ${ob2?.n})`);
  if (ob2?.keys.includes(k)) fail('the face is still in the group');
  await tap('#dlg [data-act=pplClose]');
  // join Kit and Biden (pretend the app split one person), then hide the joined person
  const kit = s.ppl.find(o => idOf(o) === 'kit'), bi = s.ppl.find(o => idOf(o) === 'biden'), n0 = s.ppl.length;
  await tap(`[data-act=pplOpen][data-p="${kit.id}"]`); await page.waitForSelector('#dlg:not([hidden])');
  await tap(`#dlg [data-act=pplMerge][data-q="${bi.id}"]`); await page.waitForTimeout(200);
  s = await state();
  const kb = s.ppl.find(o => o.items.some(f => truth[f].includes('kit')) && o.items.some(f => truth[f].includes('biden')));
  if (!kb) fail('join did not make one person'); else console.log(`joined kit + biden: ${kb.n} photos, ${s.ppl.length} people (was ${n0})`);
  await tap('#dlg [data-act=pplHide]'); await page.waitForTimeout(200);
  s = await state();
  if (s.ppl.some(o => o.items.some(f => truth[f].includes('kit') && !truth[f].includes('rose')))) fail('hidden person still listed');
  if (!(await page.textContent('details.ppl')).includes('Hidden: 1')) fail('no hidden line');
  // everything survives a reload
  const saved = JSON.stringify(s.people.map(p => [p.name, p.fav, p.hide, p.no.length]).sort());
  await page.waitForTimeout(1500); await page.reload();
  await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  if (await page.evaluate(() => TripEdit.S.view !== 'review')) { await page.evaluate(() => TripEdit.A.openProject?.({ id: TripEdit.S.projects?.[0]?.id })); }
  await page.waitForFunction(() => TripEdit.S.project?.people, null, { timeout: 15000 }).catch(() => fail('project did not reopen'));
  const s2 = await state();
  if (JSON.stringify(s2.people.map(p => [p.name, p.fav, p.hide, p.no.length]).sort()) !== saved) fail('people edits lost on reload');
  if (s2.ppl.length !== s.ppl.length) fail(`people after reload ${s2.ppl.length} vs ${s.ppl.length}`);
  // reel: favourites get reasons; face numbers stay out of what a Friends trip shares
  const r = await page.evaluate(() => { const P = TripEdit.S.project; TripEdit.remakeReel(P); return P.reel.segs.map(g => ({ n: TripEdit.itemById(g.id).name, why: g.why })); });
  const favSegs = r.filter(g => truth[g.n].includes('alex') || truth[g.n].includes('rose'));
  console.log(`reel: ${r.length} shots, ${favSegs.length} with a favourite · ${favSegs.map(g => g.why).join(' | ')}`);
  if (!favSegs.length) fail('no favourite in the reel');
  const share = await page.evaluate(() => { const it = TripEdit.S.project.items.find(i => i.pe); return JSON.stringify({ fa: it.fa }); });
  if (/"d":\[/.test(share) || /pe/.test(Object.keys(JSON.parse(share).fa).join())) fail('face numbers in shared data');
  console.log('ERRS', JSON.stringify(errs));
  if (errs.length) process.exitCode = 1;
  await b.close();
})();
