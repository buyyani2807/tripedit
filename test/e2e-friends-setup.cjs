// Friends trip setup and adding: dates, place and cover at setup, the "how it works" note before the link exists,
// the organiser shown on the invite, duplicates skipped (picked twice, or already added by a friend), files that
// aren't photos or videos explained, notes on photos, and an interrupted upload remembered.
// Needs the same local server as e2e-friends.cjs and `python3 test/make_trip.py /tmp/trip`.
const { chromium, devices } = require('playwright'), fs = require('fs');
const OUT = process.env.OUT || '/tmp', URL0 = process.env.URL0 || 'http://localhost:8787/', TRIP = process.env.TRIP_MEDIA || '/tmp/trip';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const phone = async () => { const c = await b.newContext({ ...devices['iPhone 13'] }); await c.addInitScript(() => { try { localStorage.setItem('tripedit:fmtTip', '1'); } catch { } }); // skip the one-time iPhone picker tip await c.addInitScript(() => { navigator.share = async d => { window.__shared = d; }; }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p; };
  const done = p => p.waitForFunction(() => TripEdit.S.ftq.length && TripEdit.S.ftq.every(q => !['wait', 'prep', 'up'].includes(q.st)), null, { timeout: 120000 });
  const a = await phone(); await a.goto(URL0 + '?nosw'); await a.waitForFunction(() => TripEdit.S.cfg?.trips);
  await a.click('.ctile.t6'); await a.waitForSelector('#ftT');
  ok(await a.isVisible('text=How a Friends trip works') && await a.isVisible('text=30 days.'), 'who can see, add and manage is explained before the trip and link exist');
  await a.fill('#ftT', 'Coorg weekend'); await a.fill('#ftN', 'Riya');
  await a.click('.ftopt summary'); await a.fill('#ftD1', '2026-12-18'); await a.fill('#ftD2', '2026-12-20'); await a.fill('#ftP', 'Madikeri');
  const fc0 = a.waitForEvent('filechooser'); await a.click('#ftCv'); await (await fc0).setFiles(TRIP + '/IMG_4150.JPG');
  await a.screenshot({ path: OUT + '/fts-setup.png' });
  await a.click('#ftGo'); await a.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G);
  await a.waitForFunction(() => TripEdit.S.ft.G.trip.cover, null, { timeout: 60000 });
  const hd = await a.evaluate(() => [document.querySelector('.ftcover').className, document.querySelector('.ftwhen')?.textContent]);
  ok(/img/.test(hd[0]) && /(Dec 18\s*.\s*20, 2026|18.20 Dec 2026) · Madikeri/.test(hd[1]), 'header shows cover, dates and place: ' + hd[1]);
  ok(await a.isVisible('text=organiser'), 'the organiser is marked');
  await a.screenshot({ path: OUT + '/fts-album.png' });
  await a.click('[data-act=ftInvite][data-p=share]'); const link = ((await a.evaluate(() => window.__shared)).text.match(/https?:\S+/) || [])[0];
  // B joins and adds: two photos, one of them picked twice, the cover photo A already added, and a PDF
  const bb = await phone(); await bb.goto(link); await bb.waitForSelector('#ftJGo');
  ok(await bb.isVisible('text=What you can do') && await bb.isVisible('b:has-text("Riya")') && await bb.isVisible('text=Madikeri'), 'invite shows the organiser, dates/place and what a friend can do');
  await bb.fill('#ftJN', 'Aman'); await bb.click('#ftJGo'); await bb.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G);
  ok(!(await bb.isVisible('[data-act=ftDetails]')), 'friends can’t edit trip details');
  fs.writeFileSync('/tmp/menu.pdf', '%PDF-1.4 not a photo');
  const fc = bb.waitForEvent('filechooser'); await bb.click('[data-act=ftPick]');
  await (await fc).setFiles([TRIP + '/IMG_4101.JPG', TRIP + '/IMG_4150.JPG', '/tmp/menu.pdf', TRIP + '/IMG_4120.JPG']);
  await done(bb);
  const fc2 = bb.waitForEvent('filechooser'); await bb.click('[data-act=ftPick]'); await (await fc2).setFiles([TRIP + '/IMG_4101.JPG']); await done(bb);
  const q1 = await bb.evaluate(() => TripEdit.S.ftq.map(x => [x.name, x.st, x.err || '']));
  ok(q1[0][1] === 'skip' && /already added by you/.test(q1[0][2]), 'picking the same photo again is skipped: ' + JSON.stringify(q1));
  await bb.evaluate(() => { TripEdit.S.ftq = []; }); // look at the first batch's results through the server instead
  const G = await bb.evaluate(async () => { await TripEdit.openFriends(TripEdit.S.ft.rec.id); await new Promise(r => setTimeout(r, 800)); return TripEdit.S.ft.G.items.map(i => i.member); });
  ok(G.length === 3, `3 items in the trip (cover + 2 from Aman; the cover copy and PDF not added): ${G.length}`);
  // the PDF and the duplicate were explained in the first batch (check the messages the queue made)
  const fc3 = bb.waitForEvent('filechooser'); await bb.click('[data-act=ftPick]'); await (await fc3).setFiles([TRIP + '/IMG_4150.JPG', '/tmp/menu.pdf']); await done(bb);
  const q2 = await bb.evaluate(() => TripEdit.S.ftq.map(x => [x.name, x.st, x.err || '']));
  ok(q2[0][1] === 'skip' && /already added by Riya/.test(q2[0][2]), 'a photo a friend already shared is skipped and says who: ' + q2[0][2]);
  ok(q2[1][1] === 'bad' && /document/.test(q2[1][2]), 'a PDF is explained, not uploaded: ' + q2[1][2]);
  await bb.screenshot({ path: OUT + '/fts-queue.png', fullPage: true });
  // B writes a note on their photo; A sees it
  await bb.click('.fti >> nth=1'); await bb.waitForSelector('#ftCap'); await bb.fill('#ftCap', 'Abbey Falls, freezing!'); await bb.click('#ftClose');
  await bb.waitForFunction(() => TripEdit.S.ft.G.items.some(i => i.caption === 'Abbey Falls, freezing!'));
  await a.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await a.waitForFunction(() => TripEdit.S.ft.G?.items.some(i => i.caption));
  ok(await a.locator('.fti .cap').count() === 1, 'A sees which photo has a note');
  // interrupted adding: the page closes mid-queue, and the album says so next time
  const fc4 = bb.waitForEvent('filechooser'); await bb.click('[data-act=ftPick]'); await (await fc4).setFiles(fs.readdirSync(TRIP).filter(f => /^IMG_41[6-9]\d\.JPG$/.test(f)).slice(0, 12).map(f => TRIP + '/' + f));
  await bb.waitForFunction(() => TripEdit.S.ftq.some(q => q.st === 'done')); const id = await bb.evaluate(() => TripEdit.S.ft.rec.id);
  await bb.reload(); await bb.evaluate(id => TripEdit.openFriends(id), id); await bb.waitForSelector('text=didn’t finish adding last time');
  ok(true, 'an interrupted upload is remembered with a way to finish it');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
