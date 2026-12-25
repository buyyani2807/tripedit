// iPhone photos added as HEIC (Format: Current) keep their date and place, and photos with no date at all aren't thrown out
// as "burst shots" just because they were added in the same second.
// Needs the 8091 server, python3 test/make_heic.py /tmp/heic and photos of a trip in TRIP (default /tmp/trip, make_trip.py).
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.HEIC || '/tmp/heic', TRIP = process.env.TRIP || '/tmp/trip', URL = 'http://localhost:8091/index.html';
(async () => {
  const b = await chromium.launch(), fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const p = await (await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => fail(e.message));
  await p.goto(URL); await p.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  const L = fs.readdirSync(DIR).filter(f => /heic$/i.test(f)).sort().map(n => ({ n, h: fs.readFileSync(path.join(DIR, n)).toString('base64') }));
  const got = await p.evaluate(async L => { const o = []; for (const x of L) { const m = await TripEdit.readHeicMeta(new File([Uint8Array.from(atob(x.h), c => c.charCodeAt(0))], x.n)); o.push(`${m.time && new Date(m.time).toISOString().slice(0, 16)} ${m.lat?.toFixed(2)} ${m.lon?.toFixed(2)}`); } return o; }, L);
  got.forEach((g, i) => { const want = `2026-12-${10 + Math.floor(i / 3)}T1${i}:20 ${(15 + Math.floor(i / 3) + 1 / 3).toFixed(2)} 74.08`; if (g !== want) fail(`${L[i].n}: ${g}, want ${want}`); });
  if (!got.length) fail('no HEIC files'); console.log('date and place:', got.join(' | '));
  const F = fs.readdirSync(TRIP).filter(f => /jpe?g$/i.test(f)).slice(0, 60).map(f => path.join(TRIP, f));
  await p.evaluate(() => TripEdit.A.newTrip()); await p.setInputFiles('#picker', F);
  await p.waitForFunction(n => TripEdit.S.project.items.length === n && !TripEdit.S.running, F.length, { timeout: 60000 });
  const r = await p.evaluate(() => {
    const P = TripEdit.S.project, bursts = () => P.items.filter(i => /^Burst/.test(i._skip || '')).length, out = () => P.items.filter(i => i._skip && /^(Burst|Another take|Duplicate)/.test(i._skip)).length;
    TripEdit.curate(P); const dated = out();
    P.items.forEach((i, k) => { i.time0 = null; i.lat = i.lon = null; i.name = 'photo' + 'abcdefghij'[k % 10] + '.jpg'; i.lastModified = Date.now() + k * 40; }); TripEdit.curate(P);
    return { dated, undated: out(), undatedBursts: bursts() };
  });
  console.log('left out as repeats', JSON.stringify(r)); if (r.undatedBursts || r.undated > r.dated) fail('undated photos are left out as repeats');
  await b.close();
})();
