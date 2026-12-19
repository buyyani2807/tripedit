// Friends trip drafts: the organiser shares a reel draft; a friend previews it, reacts to a shot, suggests cutting one,
// adding a moment and a note; the organiser accepts/ignores; the next version follows the accepted suggestions while
// the approved version stays the same. Needs the local server (see e2e-friends.cjs) and python3 test/make_trip.py /tmp/trip.
const { chromium, devices } = require('playwright'), fs = require('fs');
const OUT = process.env.OUT || '/tmp', URL0 = process.env.URL0 || 'http://localhost:8787/', TRIP = process.env.TRIP_MEDIA || '/tmp/trip';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const phone = async () => { const c = await b.newContext({ ...devices['iPhone 13'] }); await c.addInitScript(() => { try { localStorage.setItem('tripedit:fmtTip', '1'); } catch { } }); // skip the one-time iPhone picker tip await c.addInitScript(() => { navigator.share = async d => { window.__shared = d; }; }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p; };
  const add = async (p, files) => { const fc = p.waitForEvent('filechooser'); await p.click('[data-act=ftPick]'); await (await fc).setFiles(files); await p.waitForFunction(() => TripEdit.S.ftq.length && TripEdit.S.ftq.every(q => !['wait', 'prep', 'up'].includes(q.st)), null, { timeout: 240000 }); };
  const jpg = fs.readdirSync(TRIP).filter(f => /^IMG_\d+\.JPG$/.test(f)).sort();
  const a = await phone(); await a.goto(URL0 + '?nosw'); await a.waitForFunction(() => TripEdit.S.cfg?.trips);
  await a.click('.ctile.t6'); await a.fill('#ftT', 'Pondy'); await a.fill('#ftN', 'Riya'); await a.click('#ftGo'); await a.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G);
  await add(a, jpg.filter((_, i) => i % 9 === 0).slice(0, 16).map(f => TRIP + '/' + f));
  await a.click('[data-act=ftInvite][data-p=share]'); const link = ((await a.evaluate(() => window.__shared)).text.match(/https?:\S+/) || [])[0];
  const bb = await phone(); await bb.goto(link); await bb.waitForSelector('#ftJGo'); await bb.fill('#ftJN', 'Aman'); await bb.click('#ftJGo'); await bb.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G);
  await add(bb, [...jpg.filter((_, i) => i % 9 === 4).slice(0, 4).map(f => TRIP + '/' + f), TRIP + '/VID_004.mp4']);
  // A: reel, share the draft
  await a.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await a.waitForFunction(() => TripEdit.S.ft.G?.items.length >= 21);
  await a.click('[data-act=ftReel]'); await a.waitForFunction(() => TripEdit.S.project?.items.length >= 21 && TripEdit.S.project.items.every(i => i.status === 'done' || i.status === 'error') && !TripEdit.S.running, null, { timeout: 240000 });
  await a.click('#createBtn'); await a.waitForTimeout(500);
  if (await a.evaluate(() => TripEdit.S.view) === 'best') { await a.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 180000 }); await a.evaluate(() => TripEdit.A.bestDone()); }
  await a.waitForSelector('[data-act=ftShareDraft]'); await a.click('[data-act=ftShareDraft]'); await a.waitForFunction(() => TripEdit.S.project.reel.draftId);
  // B previews and gives feedback
  await bb.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await bb.waitForSelector('#ftDraft');
  const d = await bb.evaluate(() => TripEdit.S.ft.G.drafts[0]); ok(d.plan.segs.length >= 4, `friend sees the draft: ${d.name}, ${d.plan.segs.length} shots, ${d.plan.len} s`);
  await bb.click('[data-act=ftDraftPlay]'); await bb.waitForFunction(() => TripEdit.S.ftDraft.at >= 1, null, { timeout: 15000 }).catch(() => { }); const at = await bb.evaluate(() => TripEdit.S.ftDraft.at); ok(at >= 1, 'the draft preview plays through the shots: at shot ' + (at + 1));
  await bb.click('[data-act=ftDraftPlay]');
  await bb.click('[data-act=ftShot][data-k="0"]'); await bb.click('[data-act=ftReact][data-e="😂"]'); await bb.waitForSelector('.ftsh .re');
  await bb.click('[data-act=ftShot][data-k="1"]'); await bb.click('[data-act=ftSuggest][data-k=cut]'); await bb.waitForFunction(() => TripEdit.S.ft.G.feedback.some(f => f.kind === 'cut'));
  const cutItem = d.plan.segs[1].i;
  await bb.click('[data-act=ftSuggest][data-k=add]'); await bb.waitForSelector('#dlg .fti'); const addItem = await bb.getAttribute('#dlg .fti >> nth=0', 'data-id'); await bb.click('#dlg .fti >> nth=0');
  await bb.waitForFunction(() => TripEdit.S.ft.G.feedback.some(f => f.kind === 'add'));
  await bb.click('[data-act=ftSuggest][data-k=note]'); await bb.fill('#dlgIn', 'End on the beach sunset!'); await bb.click('#dlgOk'); await bb.waitForFunction(() => TripEdit.S.ft.G.feedback.some(f => f.kind === 'note'));
  await bb.screenshot({ path: OUT + '/ftd-friend.png', fullPage: true });
  ok(!(await bb.isVisible('[data-act=ftSettle][data-s=accepted]')), 'friends can’t accept suggestions');
  // A settles them
  await a.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await a.waitForFunction(() => TripEdit.S.ft.G?.feedback?.length === 4);
  const fid = k => a.evaluate(k => TripEdit.S.ft.G.feedback.find(f => f.kind === k).id, k);
  for (const [k, s] of [['cut', 'accepted'], ['add', 'accepted'], ['note', 'ignored']]) { await a.click(`[data-act=ftSettle][data-id="${await fid(k)}"][data-s=${s}]`); await a.waitForTimeout(700); }
  const picks = await a.evaluate(([c, ad]) => { const G = TripEdit.S.ft.G; return [G.items.find(i => i.id === c).pick, G.items.find(i => i.id === ad).pick, G.feedback.find(f => f.kind === 'note').state]; }, [cutItem, addItem]);
  ok(picks[0] === 'out' && picks[1] === 'in' && picks[2] === 'ignored', 'accepting a cut leaves it out, accepting an addition puts it in: ' + picks);
  await a.screenshot({ path: OUT + '/ftd-owner.png', fullPage: true });
  // approve version 1, then make a new version with the accepted suggestions
  await a.click('[data-act=ftReel]'); await a.waitForFunction(() => TripEdit.S.view === 'review' || TripEdit.S.view === 'upload', null, { timeout: 60000 });
  if (await a.evaluate(() => TripEdit.S.view) !== 'review') await a.evaluate(() => TripEdit.A.go({ v: 'review' }));
  await a.evaluate(() => { const P = TripEdit.S.project; TripEdit.S.project.cutAt = 0; }); await a.waitForSelector('[data-act=ftApproveCut]'); await a.click('[data-act=ftApproveCut]'); await a.waitForSelector('text=This is the approved reel');
  const v1 = await a.evaluate(() => JSON.stringify(TripEdit.reelCuts(TripEdit.S.project).find(c => c.approved).segs));
  await a.evaluate(() => { const P = TripEdit.S.project; TripEdit.curate(P); }); await a.click('[data-act=ftDir][data-k=gChrono]'); await a.waitForTimeout(400);
  const v2 = await a.evaluate(([c, ad]) => { const P = TripEdit.S.project, ids = P.reel.segs.map(g => TripEdit.itemById(g.id)?.groupItem); return { hasCut: ids.includes(c), hasAdd: ids.includes(ad), approvedSame: JSON.stringify(TripEdit.reelCuts(P).find(x => x.approved).segs) }; }, [cutItem, addItem]);
  ok(!v2.hasCut && v2.hasAdd, 'the new version follows the accepted suggestions: ' + JSON.stringify(v2).slice(0, 60));
  ok(v2.approvedSame === v1, 'the approved version is unchanged');
  await bb.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await bb.waitForSelector('text=✓ approved reel'); ok(true, 'friends see the approved draft marked');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
