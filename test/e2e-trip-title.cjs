// Trip titles and place names come from the trip itself (GPS -> offline place list, dates, what the photos show)
// needs: python3 -m http.server 8091 -d public
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://localhost:8091/'); await page.waitForFunction(() => window.TripEdit?.autoTitle);
  const r = await page.evaluate(() => {
    const T = window.TripEdit, D = (s, h = 10) => Date.UTC(...s.split('-').map((v, i) => i === 1 ? v - 1 : +v), h);
    const trip = (pts, scene) => { const P = { items: [], names: { day: {}, dest: {} }, settings: {}, kind: 'trip' }; let k = 0;
      for (const [day, lat, lon, n = 6] of pts) for (let i = 0; i < n; i++) P.items.push({ id: 'i' + k++, type: 'photo', status: 'done', name: `IMG_${k}.jpg`, time0: D(day, 9 + i), src0: 'exif', lat, lon, m: scene ? { sig: scene, tg: Array(144).fill(0.5) } : null });
      T.regroup(P); return { title: T.autoTitle(P), places: P._dests.map(d => d.name) }; };
    return {
      at: [[15.55, 73.75], [32.24, 77.19], [26.91, 75.79], [48.86, 2.35], [0, 0]].map(([a, o]) => T.placeAt(a, o)?.name || null),
      goaWeekend: trip([['2026-11-21', 15.55, 73.75], ['2026-11-22', 15.6, 73.74]]),
      roadTrip: trip([['2026-03-02', 28.61, 77.21], ['2026-03-03', 27.18, 78.04], ['2026-03-04', 26.91, 75.79]]),
      himachal: trip([['2026-10-05', 31.1, 77.17], ['2026-10-06', 32.24, 77.19], ['2026-10-07', 32.01, 77.31]]),
      unknown: trip([['2026-06-10', 10, -150], ['2026-06-11', 10, -150]]),
      noGps: trip([['2026-06-13', null, null]]),
    };
  });
  console.log(JSON.stringify(r, null, 1));
  const fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  if (r.at.join() !== 'North Goa,Manali,Jaipur,Paris,') fail('placeAt ' + r.at);
  if (r.goaWeekend.title !== 'North Goa weekend · Nov 2026') fail('goa ' + r.goaWeekend.title);
  if (!/road trip · Mar 2026$/.test(r.roadTrip.title)) fail('road trip ' + r.roadTrip.title);
  if (!/^(Himachal (road )?trip|Shimla & Manali) · Oct 2026$/.test(r.himachal.title)) fail('himachal ' + r.himachal.title);
  if (/Family/.test(JSON.stringify(r))) fail('still says Family');
  if (!/· Jun 2026$/.test(r.unknown.title) || r.unknown.places[0] !== 'Place 1') fail('unknown place ' + JSON.stringify(r.unknown));
  if (!/^(Day out|Weekend getaway) · Jun 2026$/.test(r.noGps.title)) fail('no gps ' + r.noGps.title);
  if (errs.length) fail(errs.join('; '));
  if (!process.exitCode) console.log('PASS');
  await b.close();
})();
