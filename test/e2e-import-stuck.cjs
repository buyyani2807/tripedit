// Adding photos never gets stuck: a new trip imports while the last one is still importing, reopening a trip left mid-import
// finishes it, and workers or storage that stop answering don't hold the photos up.
// Needs the 8091 server and photos in PHOTOS (default /tmp/ptest/*.jpg).
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.PHOTOS || '/tmp/ptest', URL = 'http://localhost:8091/index.html';
const FILES = fs.readdirSync(DIR).filter(f => /\.jpe?g$/i.test(f)).slice(0, 8).map(f => path.join(DIR, f));
(async () => {
  const b = await chromium.launch(), fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const run = async (name, init, steps, wait = 15000) => {
    const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }); if (init) await ctx.addInitScript(init);
    const p = await ctx.newPage(); p.on('pageerror', e => fail(`${name}: page error ${e.message}`));
    await p.goto(URL); await p.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
    await p.evaluate(() => TripEdit.A.newTrip()); await p.setInputFiles('#picker', FILES);
    const want = steps ? await steps(p) : FILES.length, t = Date.now();
    await p.waitForFunction(n => { const P = TripEdit.S.project; return P && P.items.length === n && P.items.every(i => i.status === 'done') && !TripEdit.S.running; }, want, { timeout: wait })
      .then(() => console.log(`ok ${name}: ${want} photos in ${((Date.now() - t) / 1000).toFixed(1)} s`))
      .catch(async () => fail(`${name}: ${await p.evaluate(() => JSON.stringify(TripEdit.S.project?.items.map(i => i.status + (i.error ? ': ' + i.error : ''))))}`));
    await ctx.close();
  };
  await Promise.all([
    run('plain import'),
    run('new trip while the last one is still importing', null, async p => { await p.evaluate(() => TripEdit.A.newTrip()); await p.setInputFiles('#picker', FILES.slice(0, 3)); return 3; }),
    run('leave mid-import and come back', null, async p => { const id = await p.evaluate(() => { const id = TripEdit.S.project.id; TripEdit.A.home(); return id; }); await p.waitForTimeout(1200); await p.evaluate(id => TripEdit.A.open({ id }), id); return FILES.length; }),
    run('thumbnail workers never answer', () => { Worker.prototype.postMessage = function () { }; }, null, 60000),
    run('storage never finishes saving the originals', () => { const f = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (v, k) { if (this.name !== 'blobs') return f.call(this, v, k); const s = this, spin = () => { s.count().onsuccess = spin; }; spin(); return {}; }; }, null, 60000),
  ]);
  await b.close();
})();
