// Wedding guest wall: the family turns it on from a wedding, gets the QR code and table cards; a guest opens the short link,
// types a name, sends photos, a clip and a wish; nothing shows on the hall screen until the family approves; the hall screen
// plays approved photos with the guest's name and wish; the family brings approved photos into the wedding (sorted into
// ceremony chapters by time) and shares the album, which guests then find on their page.
// Needs `npx wrangler@4 dev --local --port 8787` and `python3 test/make_guests.py /tmp/guests`. Screenshots go to OUT.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const OUT = process.env.OUT || '/tmp', URL0 = process.env.URL0 || 'http://localhost:8787/', MEDIA = process.env.GUEST_MEDIA || '/tmp/guests';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const ctx = async (o = {}) => { const c = await b.newContext({ ...devices['Pixel 7'], acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], ...o }); await c.addInitScript(() => { navigator.share = undefined; window.open = (u) => { window.__opened = u; }; }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p; };
  // the family starts a wedding and turns on the guest wall
  const fam = await ctx(); await fam.goto(URL0 + '?nosw'); await fam.waitForFunction(() => TripEdit.S.cfg?.trips);
  await fam.click('.ctile.t9'); await fam.waitForSelector('.wlcard');
  ok(await fam.isVisible('.wlcard >> text=Guest wall'), 'wedding upload screen offers the guest wall');
  await fam.screenshot({ path: OUT + '/gw-1-switch.png' });
  await fam.click('[data-act=wallNew]'); await fam.fill('#wlN', 'Priya & Rahul'); await fam.fill('#wlS', '2027-02-12'); await fam.fill('#wlE', '2027-02-14'); await fam.fill('#wlP', 'Hyderabad'); ok(await fam.isChecked('#wlA'), 'photos show straight away by default'); await fam.uncheck('#wlA');
  ok((await fam.textContent('#wlL')).endsWith('/w/priya-rahul'), 'short link preview: ' + await fam.textContent('#wlL'));
  await fam.click('#wlGo'); await fam.waitForSelector('#wlQR');
  const rec = await fam.evaluate(() => Object.values(TripEdit.wlAll())[0]);
  ok(/^priya-rahul(-\d+|-[a-z2-9]+)?$/.test(rec.slug) && rec.skey && rec.key, 'guest wall made: ' + rec.slug);
  await fam.screenshot({ path: OUT + '/gw-2-family.png', fullPage: true });
  // table cards: an image and an A4 PDF
  let dl = fam.waitForEvent('download'); await fam.click('[data-act=wallCard]'); const card = await (await dl).path(); fs.copyFileSync(card, OUT + '/gw-card.png');
  dl = fam.waitForEvent('download'); await fam.click('[data-act=wallCards]'); const pdf = await dl; const pp = await pdf.path(); fs.copyFileSync(pp, OUT + '/gw-cards.pdf');
  ok(fs.readFileSync(pp).slice(0, 5).toString() === '%PDF-' && /table-cards-A4\.pdf$/.test(pdf.suggestedFilename()), 'A4 table cards PDF: ' + pdf.suggestedFilename());
  // the QR on the family screen encodes the guest link
  const qrUrl = await fam.evaluate(s => { const m = TripEdit.qrMatrix(location.origin + '/w/' + s); return m.n; }, rec.slug); ok(qrUrl >= 21, 'QR matrix size ' + qrUrl);

  // a guest scans: the short link, no app, just a name
  const g = await ctx({ ...devices['Moto G4'], viewport: { width: 390, height: 844 } }); // phone size (Chromium's iPhone emulation never opens a file chooser)
  await g.goto(URL0.replace(/\/$/, '') + '/w/' + rec.slug + '?nosw');
  await g.waitForSelector('#wgN', { timeout: 15000 }).catch(async e => { await g.screenshot({ path: OUT + '/gw-fail.png' }); console.log(g.url(), (await g.content()).slice(0, 300)); throw e; }); ok(await g.isVisible('text=Priya & Rahul’s Wedding'), 'guest page shows the couple');
  ok(!(await g.isVisible('#tabbar')) && !(await g.isVisible('.studio-btn')), 'guest page hides the app menus');
  await g.screenshot({ path: OUT + '/gw-3-guest-name.png' });
  await g.fill('#wgN', 'Ravi uncle'); await g.click('#wgGo'); await g.waitForSelector('text=Hi Ravi uncle');
  const fc = g.waitForEvent('filechooser'); await g.click('[data-act=wgPick]');
  const BAD = 3; // IMG_bad_blurry, IMG_bad_dark and a burst copy: the guest's phone flags them
  const files = fs.readdirSync(MEDIA).filter(f => /\.(jpg|mp4)$/i.test(f)).map(f => MEDIA + '/' + f);
  await (await fc).setFiles(files);
  await g.fill('#wgW', 'Wishing you a lifetime of happiness!'); await g.click('[data-act=wgEmoji][data-v="🙏"]');
  await g.waitForFunction(() => TripEdit.S.wgq?.length && TripEdit.S.wgq.every(q => ['done', 'error', 'bad', 'skip'].includes(q.st)) && !TripEdit.S.wgRunning, null, { timeout: 180000 });
  const q = await g.evaluate(() => TripEdit.S.wgq.map(x => [x.name, x.st, x.err || '']));
  ok(q.every(x => x[1] === 'done'), 'guest sent everything: ' + JSON.stringify(q.filter(x => x[1] !== 'done')));
  await g.fill('#wgW', 'Wishing you a lifetime of happiness! 🙏'); await g.click('[data-act=wgWish]'); await g.waitForSelector('text=Update my wish');
  ok(await g.isVisible('text=Thank you, Ravi uncle!'), 'guest gets a thank-you');
  await g.screenshot({ path: OUT + '/gw-4-guest-done.png', fullPage: true });
  const guest = await g.evaluate(s => TripEdit.wgAll()[s], rec.slug);
  // guests can't list the wall or download other photos
  const peekList = await g.evaluate(async ({ guest }) => (await fetch('/api/trip', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'list', trip: guest.trip, key: 'f'.repeat(36), member: guest.member, token: guest.token }) })).status, { guest });
  ok(peekList === 403, 'a guest cannot list the wall: ' + peekList);

  // the hall screen shows nothing before approval
  const tv = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); tv.on('pageerror', e => errs.push(e.message));
  await tv.goto(URL0.replace(/\/$/, '') + `/wall?nosw#${rec.id}.${rec.skey}`); await tv.waitForSelector('.wtvmsg');
  ok(await tv.isVisible('text=Be the first!'), 'hall screen waits for approved photos');
  await tv.screenshot({ path: OUT + '/gw-5-tv-empty.png' });

  // the family approves most, hides one, shows the wish
  await fam.evaluate(() => TripEdit.S.wl && null); await fam.click('[data-act=wallTab][data-v=wait]').catch(() => { });
  await fam.evaluate(async () => { const { S } = TripEdit; await new Promise(r => setTimeout(r, 100)); });
  await fam.reload(); await fam.waitForFunction(() => TripEdit.S.cfg?.trips);
  await fam.evaluate(() => TripEdit.A.wallOpen({ id: Object.keys(TripEdit.wlAll())[0] })); await fam.waitForSelector('.wli');
  const flags = await fam.evaluate(() => Object.fromEntries(TripEdit.S.wl.G.items.filter(i => i.flag).map(i => [i.flag, i.wall])));
  ok(JSON.stringify(flags) === JSON.stringify({ blur: 'hide', dark: 'hide', dup: 'hide' }) || (flags.blur === 'hide' && flags.dark === 'hide' && flags.dup === 'hide' && Object.keys(flags).length === 3), 'blurry, dark and burst copy are kept off the wall: ' + JSON.stringify(flags));
  ok(await fam.locator('.wli').count() === files.length - BAD, 'family sees the rest waiting: ' + await fam.locator('.wli').count());
  ok(await fam.isVisible('.wlwish >> text=Ravi uncle'), 'family sees the wish');
  await fam.screenshot({ path: OUT + '/gw-6-approve.png', fullPage: true });
  await fam.click('[data-act=wallTab][data-v=hide]'); await fam.waitForSelector('.wlauto'); await fam.screenshot({ path: OUT + '/gw-6c-auto-hidden.png', fullPage: true }); await fam.click('[data-act=wallTab][data-v=wait]');
  // a cousin helps from their own phone with the helper link, and hides the first photo
  await fam.click('[data-act=wallHelp][data-p=whatsapp]'); const hl = decodeURIComponent((await fam.evaluate(() => window.__opened)).split('text=')[1]).match(/https?:\S+\/family#\S+/)[0];
  const h = await ctx(); await h.goto(hl.replace(/^https?:\/\/[^/]+/, URL0.replace(/\/$/, ''))); await h.waitForSelector('#wfN'); await h.fill('#wfN', 'Kiran'); await h.click('#wfGo');
  await h.waitForSelector('.wli'); ok(await h.locator('.wli').count() === files.length - BAD, 'helper sees the waiting photos');
  ok(!(await h.isVisible('[data-act=wallDrop]')), 'a helper cannot delete the wall');
  await h.locator('.wli [data-act=wallMod][data-v=hide]').first().click(); await h.waitForTimeout(800);
  await h.screenshot({ path: OUT + '/gw-6b-helper.png', fullPage: true });
  await fam.evaluate(() => TripEdit.A.wallOpen({ id: Object.keys(TripEdit.wlAll())[0] })); await fam.waitForSelector('.wli'); await fam.waitForTimeout(1500);
  await fam.click('[data-act=wallModAll]'); await fam.waitForTimeout(800); await fam.click('[data-act=wallWishMod][data-v=show]'); await fam.waitForTimeout(800);
  const st = await fam.evaluate(() => TripEdit.S.wl.G.items.map(i => i.wall)); ok(st.filter(s => s === 'show').length === files.length - 1 - BAD, 'approved all but one and the auto-hidden: ' + st.join(','));

  // the hall screen picks them up with the name and wish
  await tv.waitForSelector('.wtvslide img, .wtvslide video', { timeout: 30000 }); await tv.waitForTimeout(1600);
  ok(await tv.isVisible('.wtvcap >> text=Ravi uncle'), 'hall screen shows the guest name');
  ok(await tv.isVisible('.wtvqr canvas'), 'hall screen has the QR in the corner');
  await tv.screenshot({ path: OUT + '/gw-7-tv.png' });
  const hidden = await fam.evaluate(() => TripEdit.S.wl.G.items.find(i => i.wall === 'hide').id);
  const hid = await tv.evaluate(async ({ id, rec }) => (await fetch(`/api/trip/file?t=${rec.id}&w=${rec.skey}&i=${id}&p=thumb`)).status, { id: hidden, rec });
  ok(hid === 404, 'hidden photo is not served to the hall screen');

  // after the wedding: approved guest photos go into the wedding, sorted into ceremony chapters by time
  await fam.click('[data-act=wallBring]'); await fam.waitForFunction(() => TripEdit.S.view === 'upload');
  await fam.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done').length >= n, files.length - 1 - BAD, { timeout: 120000 });
  await fam.waitForSelector('.chapin'); const chaps = await fam.$$eval('.chapin', els => els.map(e => e.value));
  ok(chaps.length >= 4, 'guest photos sort into chapters: ' + chaps.join(', '));
  ok(await fam.evaluate(() => TripEdit.S.project.items.every(i => i.wallItem && i.by === 'Ravi uncle')), 'each photo remembers the guest');
  await fam.screenshot({ path: OUT + '/gw-8-chapters.png', fullPage: true });

  // the album goes back to guests
  await fam.evaluate(() => TripEdit.A.wallOpen({ id: Object.keys(TripEdit.wlAll())[0] })); await fam.waitForSelector('[data-act=wallAlbumOn]');
  await fam.click('[data-act=wallAlbumOn]'); await fam.waitForSelector('[data-act=wallAlbumSend][data-p=whatsapp]');
  await fam.click('[data-act=wallAlbumSend][data-p=whatsapp]'); const wa = await fam.evaluate(() => window.__opened);
  ok(/wa\.me.*album/.test(wa), 'thank-you message on WhatsApp has the album link');
  await g.reload(); await g.waitForSelector('text=The wedding album is ready'); await g.screenshot({ path: OUT + '/gw-9-guest-album.png', fullPage: true });
  await g.click('.wgalb a'); await g.waitForSelector('.fti'); ok(await g.locator('.fti').count() === files.length - 1 - BAD, 'album has the approved photos only');
  ok(await g.isVisible('text=Wishes book') && await g.isVisible('.mwtag'), 'album has the wishes book and the Made with TripEdit tag');
  await g.screenshot({ path: OUT + '/gw-10-album.png', fullPage: true });
  ok(!errs.length, 'no page errors: ' + errs.join(' | '));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
