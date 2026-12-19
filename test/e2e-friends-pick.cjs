// Friends trip "Pick the best together": two people add takes of the same group photo; the takes are grouped across both,
// TripEdit suggests the take with everyone's eyes open, a friend stars one, the organiser puts one In and one Out and approves.
// A late photo shows as new for review, and the reel copy leaves out the other takes (they stay in the shared trip).
// Needs the local server (see e2e-friends.cjs), python3 test/make_bestshot.py FACES /tmp/best and python3 test/make_trip.py /tmp/trip.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || '/tmp', URL0 = process.env.URL0 || 'http://localhost:8787/', BEST = process.env.BEST || '/tmp/best', TRIP = process.env.TRIP_MEDIA || '/tmp/trip';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const phone = async () => { const c = await b.newContext({ ...devices['iPhone 13'] }); await c.addInitScript(() => { try { localStorage.setItem('tripedit:fmtTip', '1'); } catch { } }); // skip the one-time iPhone picker tip await c.addInitScript(() => { navigator.share = async d => { window.__shared = d; }; }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p; };
  const add = async (p, files) => { const fc = p.waitForEvent('filechooser'); await p.click('[data-act=ftPick]'); await (await fc).setFiles(files); await p.waitForFunction(() => TripEdit.S.ftq.length && TripEdit.S.ftq.every(q => !['wait', 'prep', 'up'].includes(q.st)), null, { timeout: 120000 }); };
  const f = n => `${BEST}/IMG_50${String(n).padStart(2, '0')}.jpg`;
  const a = await phone(); await a.goto(URL0 + '?nosw'); await a.waitForFunction(() => TripEdit.S.cfg?.trips);
  await a.click('.ctile.t6'); await a.fill('#ftT', 'Hampi'); await a.fill('#ftN', 'Riya'); await a.click('#ftGo'); await a.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G);
  await add(a, [1, 2, 3, 4].map(f));
  await a.click('[data-act=ftInvite][data-p=share]'); const link = ((await a.evaluate(() => window.__shared)).text.match(/https?:\S+/) || [])[0];
  const bb = await phone(); await bb.goto(link); await bb.waitForSelector('#ftJGo'); await bb.fill('#ftJN', 'Aman'); await bb.click('#ftJGo'); await bb.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G);
  await add(bb, [5, 6, 7, 8, 9, 10].map(f));
  // B compares: one group of 8 takes from both people; TripEdit suggests IMG_5004 (no flaw)
  await bb.click('[data-act=ftPicks]'); await bb.waitForFunction(() => TripEdit.S.view === 'ftpick');
  ok(await bb.isVisible('text=decides what goes in the reel'), 'a friend is told the organiser decides');
  await bb.waitForFunction(() => !TripEdit.S.ftp.busy, null, { timeout: 240000 });
  const g = await bb.evaluate(() => { const { groups } = TripEdit.ftpPlan(), G = TripEdit.S.ft.G, nm = id => G.items.find(i => i.id === id); return groups.map(x => ({ n: x.items.length, who: [...new Set(x.items.map(y => y.g.member))].length, auto: x.auto.id, autoT: x.auto.g.time })); });
  const g8 = g.find(x => x.n >= 7);
  ok(g8 && g8.who === 2, 'takes from both people are grouped together: ' + JSON.stringify(g));
  const ids = await bb.evaluate(() => Object.fromEntries(TripEdit.S.ft.G.items.map(i => [i.time, i.id])));
  const byTime = Object.keys(ids).map(Number).sort(), idOf = k => ids[byTime[k - 1]]; // IMG_50k is the k-th by capture time
  ok(g8?.auto === idOf(4), 'TripEdit suggests the take with everyone’s eyes open (IMG_5004)');
  ok(!(await bb.isVisible('[data-act=ftPickIn]')), 'a friend gets stars, not In/Out');
  await bb.click(`[data-act=ftVote][data-id="${idOf(6)}"]`); await bb.waitForFunction(id => TripEdit.S.ft.G.items.find(i => i.id === id).votes.length === 1, idOf(6));
  await bb.screenshot({ path: OUT + '/ftp-friend.png', fullPage: true });
  // A: the measurements are shared (nothing to redo), A decides and approves
  await a.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await a.waitForFunction(() => TripEdit.S.ft.G?.items.length === 10);
  await a.click('[data-act=ftPicks]'); await a.waitForFunction(() => TripEdit.S.view === 'ftpick' && TripEdit.S.ftp.metas.size >= 10, null, { timeout: 30000 });
  const redo = await a.evaluate(() => TripEdit.S.ftp.total); ok(redo === 0, 'the organiser’s phone reuses the shared measurements: ' + redo);
  await a.waitForFunction(() => !TripEdit.S.ftp.busy, null, { timeout: 60000 });
  await a.click(`[data-act=ftPickIn][data-id="${idOf(6)}"]`); await a.click(`[data-act=ftPickOut][data-id="${idOf(9)}"]`);
  await a.waitForTimeout(500); await a.click('[data-act=ftApprove]'); await a.waitForFunction(() => TripEdit.S.ft.G.trip.selAt);
  await a.screenshot({ path: OUT + '/ftp-owner.png', fullPage: true });
  // B adds a late photo; A sees it as new
  await bb.click('[data-act=ftBack]'); await add(bb, [TRIP + '/IMG_4101.JPG']);
  await a.click('[data-act=ftBack]'); await a.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await a.waitForFunction(() => TripEdit.S.ft.G?.items.length === 11);
  ok(await a.isVisible('text=1 new item to review'), 'a late photo waits for the organiser’s review');
  // Make our reel: asked to review first; going ahead, the copy has the In pick locked and the other takes left out
  await a.click('[data-act=ftReel]'); await a.waitForSelector('#dlgOk'); ok(await a.isVisible('text=since you approved the picks'), 'asked to review new arrivals before the reel'); await a.click('#dlgNo');
  await a.waitForFunction(() => TripEdit.S.project?.items.length && TripEdit.S.project.items.every(i => i.status === 'done' || i.status === 'error') && !TripEdit.S.running, null, { timeout: 120000 });
  const P = await a.evaluate(() => TripEdit.S.project.items.map(i => ({ g: i.groupItem, locked: !!i.locked, ex: !!i.excluded, votes: i.votes, by: i.by })));
  ok(P.find(x => x.g === idOf(6))?.locked && P.find(x => x.g === idOf(6)).votes === 1, 'the organiser’s In pick is a must-include in the reel copy, with its star');
  ok(!P.some(x => x.g === idOf(9)) && !P.some(x => x.g === idOf(1)), 'Out picks and other takes aren’t downloaded for the reel');
  const still = await a.evaluate(async () => (await (await fetch('/api/trip', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'list', trip: TripEdit.S.ft.rec.id, key: TripEdit.S.ft.rec.key }) })).json()).items.length);
  ok(still === 11, 'every original stays in the shared trip: ' + still);
  // a pick changed later reaches the existing copy on the next Make our reel
  await a.evaluate(async id => { const F = TripEdit.S.ft; await fetch('/api/trip', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'pick', trip: F.rec.id, key: F.rec.key, member: F.rec.member, token: F.rec.token, items: [id], pick: 'out' }) }); await TripEdit.openFriends(F.rec.id); }, idOf(6));
  await a.waitForFunction(id => TripEdit.S.ft.G?.items.find(i => i.id === id)?.pick === 'out', idOf(6)); await a.click('[data-act=ftReel]'); await a.waitForSelector('#dlgNo'); await a.click('#dlgNo'); await a.waitForFunction(() => TripEdit.S.project?.items.length, null, { timeout: 30000 }); await a.waitForTimeout(800);
  const re = await a.evaluate(id => { const it = TripEdit.S.project.items.find(i => i.groupItem === id); return [!!it.excluded, !!it.locked]; }, idOf(6));
  ok(re[0] && !re[1], 'a later Out pick reaches the existing copy: ' + re);
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
