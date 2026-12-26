// Well over 40 photos: a trip takes them all (in two picks), and Wrapped uses every one of 120.
// Needs the 8091 server and 120 photos in MANY (default /tmp/many/*.jpg).
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.MANY || '/tmp/many', URL = 'http://localhost:8091/index.html';
const F = fs.readdirSync(DIR).filter(f => /\.jpe?g$/i.test(f)).sort().slice(0, 120).map(f => path.join(DIR, f));
(async () => {
  const b = await chromium.launch(), ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
  const open = async () => { const p = await (await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => ok(false, 'page error ' + e.message)); await p.goto(URL); await p.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 }); return p; };
  ok(F.length === 120, `${F.length} test photos`);
  await Promise.all([(async () => {
    const p = await open(); await p.evaluate(() => TripEdit.A.newTrip()); await p.setInputFiles('#picker', F.slice(0, 60)); await p.setInputFiles('#picker', F.slice(60));
    await p.waitForFunction(n => TripEdit.S.project.items.length === n && !TripEdit.S.running, F.length, { timeout: 60000 });
    ok(await p.evaluate(() => TripEdit.S.project.items.every(i => i.status === 'done')), 'trip: all 120 added');
  })(), (async () => {
    const p = await open(); await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => TripEdit.A.wrapped())]); await p.setInputFiles('#wrpick', F);
    await p.waitForFunction(() => /Reading 1\d\d of 120/.test(document.querySelector('#wrNote')?.textContent || ''), null, { timeout: 60000, polling: 20 }).then(() => ok(true, 'Wrapped: reads all 120'), () => ok(false, 'Wrapped: reads all 120'));
  })()]);
  await b.close();
})();
