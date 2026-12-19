// Friends trip access: the organiser sees who can do what, turns the invite link off (people already in keep access, the
// old link stops), removes someone (they lose access, their photos can stay with their name), and shares a view-only
// album link of the kept photos. Needs the local server (see e2e-friends.cjs) and python3 test/make_trip.py /tmp/trip.
const { chromium, devices } = require('playwright'), fs = require('fs');
const OUT = process.env.OUT || '/tmp', URL0 = process.env.URL0 || 'http://localhost:8787/', TRIP = process.env.TRIP_MEDIA || '/tmp/trip';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const phone = async () => { const c = await b.newContext({ ...devices['iPhone 13'] }); await c.addInitScript(() => { try { localStorage.setItem('tripedit:fmtTip', '1'); } catch { } }); // skip the one-time iPhone picker tip await c.addInitScript(() => { navigator.share = async d => { window.__shared = d; }; }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p; };
  const add = async (p, files) => { const fc = p.waitForEvent('filechooser'); await p.click('[data-act=ftPick]'); await (await fc).setFiles(files); await p.waitForFunction(() => TripEdit.S.ftq.length && TripEdit.S.ftq.every(q => !['wait', 'prep', 'up'].includes(q.st)), null, { timeout: 240000 }); };
  const jpg = fs.readdirSync(TRIP).filter(f => /^IMG_\d+\.JPG$/.test(f)).sort().map(f => TRIP + '/' + f);
  const join = async (link, nick) => { const p = await phone(); await p.goto(link); await p.waitForSelector('#ftJGo'); await p.fill('#ftJN', nick); await p.click('#ftJGo'); await p.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G); return p; };
  const reload = p => p.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)).then(() => p.waitForTimeout(1500));
  const thumbsOk = p => p.evaluate(async () => { const im = [...document.querySelectorAll('.ftg img')]; await Promise.all(im.map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; }))); return im.length && im.every(i => i.naturalWidth > 0) ? im.length : 0; });

  const a = await phone(); await a.goto(URL0 + '?nosw'); await a.waitForFunction(() => TripEdit.S.cfg?.trips);
  await a.click('.ctile.t6'); await a.fill('#ftT', 'Coorg'); await a.fill('#ftN', 'Riya'); await a.click('#ftGo'); await a.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G);
  await add(a, jpg.slice(0, 4));
  await a.click('[data-act=ftInvite][data-p=share]'); const link1 = ((await a.evaluate(() => window.__shared)).text.match(/https?:\S+/) || [])[0];
  const bb = await join(link1, 'Aman'); await add(bb, jpg.slice(10, 13));
  const cc = await join(link1, 'Cy'); await add(cc, jpg.slice(20, 22));
  await reload(a);
  const txt = await a.textContent('.ftacc'); ok(/Who can see the trip/.test(txt) && /Who manages it/.test(txt) && /without their GPS location/.test(txt) && /nothing in a Friends trip is sent to AI/.test(txt), 'organiser sees who can do what, location, retention and AI notes');
  ok(await a.$$eval('[data-act=ftKick]', x => x.length) === 2, 'organiser can remove each friend');
  ok(!(await bb.$('[data-act=ftKick]')) && !(await bb.$('[data-act=ftRelink]')), 'friends see no manage buttons');

  // turn the invite link off
  const k0 = await a.evaluate(() => TripEdit.S.ft.rec.key);
  await a.click('[data-act=ftRelink]'); await a.click('#dlgOk'); await a.waitForFunction(k => TripEdit.S.ft.rec.key !== k, k0);
  const st = await phone(); await st.goto(link1); await st.waitForSelector('text=This link doesn’t work'); ok(true, 'the old invite link stops working');
  await reload(bb); ok(await bb.evaluate(() => TripEdit.S.ft?.G?.items.length) === 9, 'people already in keep access'); ok(await thumbsOk(bb) === 9, 'and their photos still load');
  ok(!!(await bb.$('text=turned off the old invite link')), 'friends are told the link changed');
  await a.click('[data-act=ftInvite][data-p=share]'); const link2 = ((await a.evaluate(() => window.__shared)).text.match(/https?:\S+/) || [])[0];
  ok(link2 && link2 !== link1, 'the organiser shares the new link');

  // remove Cy, keeping Cy's photos
  const cyId = await cc.evaluate(() => TripEdit.S.ft.G.me);
  await a.click(`[data-act=ftKick][data-id="${cyId}"]`); await a.click('#ftKy'); await a.waitForFunction(() => TripEdit.S.ft.G.members.length === 2);
  ok(await a.evaluate(() => TripEdit.S.ft.G.items.length) === 9, 'kept photos stay');
  ok((await a.$$eval('.fti .by', x => x.map(e => e.textContent))).includes('Cy'), 'with the removed person’s name');
  await cc.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await cc.waitForFunction(() => TripEdit.S.view === 'home', null, { timeout: 15000 });
  ok(!(await cc.evaluate(() => Object.keys(TripEdit.ftAll()).length)), 'the removed person loses access');
  const c2 = await phone(); await c2.goto(link2); await c2.waitForSelector('text=This link doesn’t work'); ok(true, 'and the link changed again after removing someone');

  // a view-only album link of the kept photos
  const leaveOut = await a.evaluate(() => TripEdit.S.ft.G.items[0].id);
  await a.evaluate(async id => { const F = TripEdit.S.ft; await fetch('/api/trip', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'pick', trip: F.rec.id, key: F.rec.key, member: F.rec.member, token: F.rec.token, items: [id], pick: 'out' }) }); }, leaveOut);
  await a.click('[data-act=ftAlbum][data-p=new]'); await a.waitForFunction(() => window.__shared?.url?.includes('/album#'));
  const album = await a.evaluate(() => window.__shared.url);
  await a.screenshot({ path: OUT + '/fta-owner.png', fullPage: true });
  const v = await phone(); await v.goto(album); await v.waitForSelector('.ftg .fti');
  ok(await thumbsOk(v) === 8, 'the album shows the kept photos only');
  ok(!(await v.$('[data-act=ftPick]')) && !(await v.$('[data-act=ftKick]')), 'the album is view-only');
  await v.click('.ftg .fti'); await v.waitForFunction(() => document.querySelector('.ftview img')?.naturalWidth > 0); ok(true, 'a photo opens full size');
  await v.click('#alClose'); await v.screenshot({ path: OUT + '/fta-album.png', fullPage: true });
  await a.click('[data-act=ftAlbum][data-p=off]'); await a.click('#dlgOk'); await a.waitForFunction(() => !TripEdit.S.ft.G.trip.album);
  const v2 = await phone(); await v2.goto(album); await v2.waitForSelector('text=This album isn’t available'); ok(true, 'turning the album link off stops it');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
