// Friends trips: phone A makes a trip, phone B joins from the invite link and adds photos and a clip (made small, no GPS),
// then phone A makes the group reel from everyone's files. Needs `npx wrangler dev -c wrangler.e2e.toml --port 8787 --local`
// (wrangler.toml with the R2 block uncommented) and test media from `python3 test/make_trip.py /tmp/trip`. Writes screenshots to OUT.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || '/tmp', URL0 = process.env.URL0 || 'http://localhost:8787/', TRIP = process.env.TRIP_MEDIA || '/tmp/trip';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const phone = async () => { const c = await b.newContext({ ...devices['Moto G4'], permissions: ['clipboard-read', 'clipboard-write'] }); await c.addInitScript(() => { navigator.share = async d => { window.__shared = d; }; }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p; };
  // A makes the trip
  const a = await phone(); await a.goto(URL0 + '?nosw'); await a.waitForFunction(() => TripEdit.S.cfg?.trips);
  await a.click('.ctile.t6'); await a.fill('#ftT', 'Goa with the gang'); await a.fill('#ftN', 'Riya'); await a.click('#ftGo');
  await a.waitForSelector('text=Invite the group'); ok(await a.isVisible('text=It’s just you so far'), 'new trip asks to invite the group');
  await a.screenshot({ path: OUT + '/ft-new.png' });
  await a.click('[data-act=ftInvite][data-p=share]'); const sh = await a.evaluate(() => window.__shared);
  const link = (sh.text.match(/https?:\S+/) || [])[0]; ok(/\/join#[a-z2-9]{10}\.[0-9a-f]{36}$/.test(link), 'invite link: ' + link);
  // B opens the link
  const bb = await phone(); await bb.goto(link); await bb.waitForSelector('#ftJGo');
  ok(await bb.isVisible('text=Join “Goa with the gang”'), 'join screen shows the trip name'); ok(!/#/.test(bb.url()), 'key removed from the address bar');
  await bb.screenshot({ path: OUT + '/ft-join.png' });
  await bb.fill('#ftJN', 'Aman'); await bb.click('#ftJGo'); await bb.waitForSelector('text=Add your photos and clips');
  const fc = bb.waitForEvent('filechooser'); await bb.click('[data-act=ftPick]');
  const files = ['IMG_4101.JPG', 'IMG_4120.JPG', 'IMG_4160.JPG', 'VID_001.MOV'].map(f => TRIP + '/' + f);
  await (await fc).setFiles(files);
  await bb.waitForFunction(() => TripEdit.S.ftq.length && TripEdit.S.ftq.every(q => q.st === 'done' || q.st === 'error'), null, { timeout: 120000 });
  const q = await bb.evaluate(() => TripEdit.S.ftq.map(x => [x.name, x.st, x.err || '', x.sent || 0]));
  ok(q.every(x => x[1] === 'done'), 'all uploaded: ' + JSON.stringify(q));
  await bb.waitForSelector('.fti'); ok(await bb.locator('.fti').count() === 4, 'B sees 4 shared items');
  // privacy: the shared photo has a capture time but no GPS, and is at most 2048 px; the clip is short and has no location
  const chk = await bb.evaluate(async () => {
    const F = TripEdit.S.ft, G = F.G, ph = G.items.find(i => i.kind === 'photo'), vd = G.items.find(i => i.kind === 'video');
    const pb = await (await fetch(`/api/trip/file?t=${F.rec.id}&k=${F.rec.key}&i=${ph.id}&p=file`)).blob(), m = await TripEdit.readJpegMeta(pb), bm = await createImageBitmap(pb);
    const vb = await (await fetch(`/api/trip/file?t=${F.rec.id}&k=${F.rec.key}&i=${vd.id}&p=file`)).blob(), txt = new TextDecoder('latin1').decode(await vb.arrayBuffer());
    const bad = await fetch(`/api/trip/file?t=${F.rec.id}&k=${'0'.repeat(36)}&i=${ph.id}&p=file`);
    return { lat: m.lat ?? null, time: m.time || null, w: bm.width, h: bm.height, pkb: Math.round(pb.size / 1024), vkb: Math.round(vb.size / 1024), vtype: vb.type, loc: /[+-]\d{1,2}\.\d{3,}[+-]\d{1,3}\.\d{3,}/.test(txt), dur: vd.dur, badKey: bad.status };
  });
  ok(chk.lat === null && chk.time, 'shared photo keeps capture time, no GPS: ' + JSON.stringify(chk));
  ok(Math.max(chk.w, chk.h) <= 2048, 'shared photo is at most 2048 px');
  ok(!chk.loc && chk.dur > 0 && chk.dur <= 15, 'shared clip has no location and is at most 15 s');
  ok(chk.badKey === 404, 'files need the link key');
  await bb.screenshot({ path: OUT + '/ft-album-b.png', fullPage: true });
  // A sees them and makes the reel
  await a.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await a.waitForFunction(() => TripEdit.S.ft.G?.items.length === 4);
  ok(await a.isVisible('text=Aman'), 'A sees who added them'); await a.screenshot({ path: OUT + '/ft-album-a.png', fullPage: true });
  await a.click('[data-act=ftReel]');
  await a.waitForFunction(() => TripEdit.S.project?.items.length === 4 && TripEdit.S.project.items.every(i => i.status === 'done' || i.status === 'error') && !TripEdit.S.running, null, { timeout: 120000 });
  const P = await a.evaluate(() => TripEdit.S.project.items.map(i => [i.type, i.status, i.by, i.timeSrc || i.src0, i.error || '']));
  ok(P.every(i => i[1] === 'done' && i[2] === 'Aman' && i[3] === 'exif'), 'downloaded into a local trip with who added each: ' + JSON.stringify(P));
  await a.click('#createBtn'); await a.waitForTimeout(800);
  const segs = await a.evaluate(() => TripEdit.S.project.reel?.segs.length || 0); ok(segs >= 3, 'group reel planned with ' + segs + ' shots');
  ok(await a.evaluate(() => TripEdit.S.project.title) === 'Goa with the gang', 'reel uses the trip name');
  await a.screenshot({ path: OUT + '/ft-reel.png' });
  // again: nothing new to download
  await a.evaluate(() => TripEdit.openFriends(TripEdit.S.ft?.rec.id || Object.keys(TripEdit.ftAll())[0])); await a.waitForSelector('[data-act=ftReel]:not([disabled])'); await a.click('[data-act=ftReel]'); await a.waitForTimeout(800);
  ok(await a.evaluate(() => TripEdit.S.project.items.length) === 4, 'second Make our reel adds nothing twice');
  // B can't delete A's trip; A can
  ok(!(await bb.isVisible('[data-act=ftDrop]')), 'only the maker sees Delete for everyone');
  await a.evaluate(() => TripEdit.openFriends(Object.keys(TripEdit.ftAll())[0])); await a.waitForSelector('[data-act=ftDrop]'); await a.click('[data-act=ftDrop]'); await a.click('#dlgOk'); await a.waitForTimeout(800);
  await bb.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)); await bb.waitForTimeout(1500);
  ok(await bb.evaluate(() => TripEdit.S.view) === 'home', 'after delete, the trip is gone for B too');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
