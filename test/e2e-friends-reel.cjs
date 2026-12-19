// Friends trip group reel: three people add very different amounts (30 / 6 / 3 + a clip). The reel shares screen time
// (everyone is in it, the busiest phone doesn't take it over), each creative direction makes a new version beside the
// others with a different opening/order/pacing/story, the organiser approves one, and a late photo doesn't change it.
// Needs the local server (see e2e-friends.cjs) and python3 test/make_trip.py /tmp/trip.
const { chromium, devices } = require('playwright'), fs = require('fs');
const OUT = process.env.OUT || '/tmp', URL0 = process.env.URL0 || 'http://localhost:8787/', TRIP = process.env.TRIP_MEDIA || '/tmp/trip';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const phone = async () => { const c = await b.newContext({ ...devices['iPhone 13'] }); await c.addInitScript(() => { try { localStorage.setItem('tripedit:fmtTip', '1'); } catch { } }); // skip the one-time iPhone picker tip await c.addInitScript(() => { navigator.share = async d => { window.__shared = d; }; }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p; };
  const add = async (p, files) => { const fc = p.waitForEvent('filechooser'); await p.click('[data-act=ftPick]'); await (await fc).setFiles(files); await p.waitForFunction(() => TripEdit.S.ftq.length && TripEdit.S.ftq.every(q => !['wait', 'prep', 'up'].includes(q.st)), null, { timeout: 240000 }); };
  const jpg = fs.readdirSync(TRIP).filter(f => /^IMG_\d+\.JPG$/.test(f)).sort();
  const a = await phone(); await a.goto(URL0 + '?nosw'); await a.waitForFunction(() => TripEdit.S.cfg?.trips);
  await a.click('.ctile.t6'); await a.fill('#ftT', 'Goa gang'); await a.fill('#ftN', 'Riya'); await a.click('#ftGo'); await a.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G);
  await add(a, jpg.filter((_, i) => i % 6 === 0).slice(0, 30).map(f => TRIP + '/' + f));
  await a.click('[data-act=ftInvite][data-p=share]'); const link = ((await a.evaluate(() => window.__shared)).text.match(/https?:\S+/) || [])[0];
  const join = async (nick, files) => { const p = await phone(); await p.goto(link); await p.waitForSelector('#ftJGo'); await p.fill('#ftJN', nick); await p.click('#ftJGo'); await p.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G); await add(p, files); return p; };
  const bb = await join('Aman', jpg.filter((_, i) => i % 6 === 3).slice(0, 6).map(f => TRIP + '/' + f));
  await join('Bo', [...jpg.filter((_, i) => i % 6 === 1).slice(10, 13).map(f => TRIP + '/' + f), TRIP + '/VID_002.mp4']);
  // A makes the reel
  await a.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await a.waitForFunction(() => TripEdit.S.ft.G?.members.length === 3 && TripEdit.S.ft.G.items.length >= 38);
  await a.click('[data-act=ftReel]');
  await a.waitForFunction(() => TripEdit.S.project?.items.length >= 38 && TripEdit.S.project.items.every(i => i.status === 'done' || i.status === 'error') && !TripEdit.S.running, null, { timeout: 240000 });
  await a.click('#createBtn'); await a.waitForTimeout(500);
  if (await a.evaluate(() => TripEdit.S.view) === 'best') { await a.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 180000 }); await a.evaluate(() => TripEdit.A.bestDone()); }
  await a.waitForFunction(() => TripEdit.S.project.reel?.segs.length && TripEdit.S.view === 'review', null, { timeout: 60000 });
  await a.waitForSelector('.ftdirs');
  const share = () => a.evaluate(() => { const P = TripEdit.S.project, n = {}; for (const g of P.reel.segs) { const it = TripEdit.itemById(g.id); n[it.by] = (n[it.by] || 0) + 1; } return { n, edit: P.reel.edit, name: P.reel.name, len: P.reel.segs.reduce((s, g) => s + g.dur, 0), summary: P.reel.summary }; });
  const s0 = await share();
  ok(s0.edit.startsWith('g'), 'the group reel starts in a group direction: ' + s0.name);
  ok(Object.keys(s0.n).length === 3, 'everyone who added shots is in the reel: ' + JSON.stringify(s0.n));
  const tot = Object.values(s0.n).reduce((x, y) => x + y, 0); ok(s0.n.Riya / tot <= 0.7, `the busiest phone doesn’t take over (Riya added 79%, has ${Math.round(s0.n.Riya / tot * 100)}% of shots)`);
  ok(/shots from 3 people/.test(s0.summary), 'summary says whose shots: ' + s0.summary);
  const credit = await a.evaluate(() => { const s = TripEdit.S.project.reel.segs; return s[s.length - 1].cap; }); ok(credit?.t === 'Filmed by' && /Riya/.test(credit.s) && /Aman/.test(credit.s), 'ends on who filmed it: ' + JSON.stringify(credit));
  await a.screenshot({ path: OUT + '/ftr-review.png', fullPage: true });
  // every direction makes its own version; none replaces another
  for (const k of ['gRecap', 'gFunny', 'gChrono', 'gSocial']) { await a.click(`[data-act=ftDir][data-k=${k}]`); await a.waitForTimeout(300); }
  const cuts = await a.evaluate(() => { const C = TripEdit.reelCuts(TripEdit.S.project); return C.map(c => ({ edit: c.edit, name: c.name, len: c.segs.reduce((s, g) => s + g.dur, 0), open: c.segs[0].id })); });
  const pairs = await a.evaluate(() => { const C = TripEdit.reelCuts(TripEdit.S.project), out = []; for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) out.push([C[i].edit, C[j].edit, TripEdit.cutChanges(C[i], C[j])]); return out; });
  ok(cuts.length === 5 && new Set(cuts.slice(1).map(c => c.edit)).size === 4, 'four directions, each a new version (5 kept): ' + cuts.map(c => c.name).join(', '));
  const diff = pairs.filter(p => p[0] !== p[1]); ok(diff.every(p => p[2].length >= 2), 'each direction differs in ≥2 of opening/order/pacing/story: ' + JSON.stringify(diff.map(p => p[2].length)));
  ok(cuts.find(c => c.edit === 'gSocial').len <= 23, 'the fast social reel is short: ' + Math.round(cuts.find(c => c.edit === 'gSocial').len) + ' s');
  // approve the Funny friends version
  const fi = cuts.findIndex(c => c.edit === 'gFunny'); await a.click(`[data-act=cutPick][data-i="${fi}"]`); await a.click('[data-act=ftApproveCut]'); await a.waitForSelector('text=This is the approved reel');
  const before = await a.evaluate(() => JSON.stringify(TripEdit.reelCuts(TripEdit.S.project).find(c => c.approved).segs));
  await a.screenshot({ path: OUT + '/ftr-approved.png', fullPage: true });
  // the group sees it
  await bb.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await bb.waitForSelector('text=Approved reel:'); ok(await bb.isVisible('text=Funny friends edit'), 'friends see which version is approved');
  // a late photo + vote: the approved version stays exactly the same; other versions follow the new picks
  await add(bb, [TRIP + '/' + jpg[200]]);
  await a.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await a.waitForFunction(() => TripEdit.S.ft.G?.items.length >= 39);
  await a.click('[data-act=ftReel]'); await a.waitForFunction(() => TripEdit.S.project?.items.length >= 39 && TripEdit.S.project.items.every(i => i.status === 'done' || i.status === 'error') && !TripEdit.S.running, null, { timeout: 120000 });
  await a.evaluate(() => { const P = TripEdit.S.project; TripEdit.curate(P); TripEdit.A.regen(); });
  const after = await a.evaluate(() => { const C = TripEdit.reelCuts(TripEdit.S.project), ap = C.filter(c => c.approved); return { n: ap.length, segs: JSON.stringify(ap[0]?.segs), cuts: C.length }; });
  ok(after.n === 1 && after.segs === before && after.cuts === 5, 'the approved version is unchanged after a late photo and an update');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
