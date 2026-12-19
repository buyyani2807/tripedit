// Friends trip on a phone that stalls (what iPhone Safari does): the sound context never starts, /api/config is slow.
// Before the fix, "Preparing clip" waited forever and the Friends trip tile said "coming soon".
// Needs the same local server as e2e-friends.cjs and `python3 test/make_trip.py /tmp/trip`.
const { chromium, devices } = require('playwright');
const URL0 = process.env.URL0 || 'http://localhost:8787/', TRIP = process.env.TRIP_MEDIA || '/tmp/trip';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const c = await b.newContext({ ...devices['iPhone 13'] }); await c.addInitScript(() => { try { localStorage.setItem('tripedit:fmtTip', '1'); } catch { } }); // skip the one-time iPhone picker tip
  await c.addInitScript(() => { // a sound context that stays suspended and whose resume() never answers
    const AC = window.AudioContext; window.AudioContext = class extends AC { constructor(o) { super(o); super.suspend(); } resume() { return new Promise(() => { }); } get state() { return 'suspended'; } };
  });
  let slow = true; await c.route('**/api/config', async r => { if (slow) await new Promise(t => setTimeout(t, 5000)); r.continue(); });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL0 + '?nosw'); await p.waitForTimeout(300);
  await p.click('.ctile.t6'); await p.waitForSelector('#ftT', { timeout: 15000 });
  ok(true, 'Friends trip opens even when the server is slow to answer'); slow = false;
  await p.fill('#ftT', 'Hampi'); await p.fill('#ftN', 'Riya'); await p.click('#ftGo');
  await p.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G);
  const fc = p.waitForEvent('filechooser'); await p.click('[data-act=ftPick]'); await (await fc).setFiles([TRIP + '/VID_002.mp4', TRIP + '/IMG_4101.JPG']);
  const t0 = Date.now();
  await p.waitForFunction(() => TripEdit.S.ftq.length && TripEdit.S.ftq.every(q => q.st === 'done' || q.st === 'error'), null, { timeout: 90000 });
  const q = await p.evaluate(() => TripEdit.S.ftq.map(x => [x.name, x.st, x.err || '']));
  ok(q.every(x => x[1] === 'done'), `clip and photo added without sound unlock in ${Math.round((Date.now() - t0) / 1000)} s: ` + JSON.stringify(q));
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
