// Trip recap drops: the organiser drops the recap, it plays for them; a friend gets it (banner on Home, plays by itself once
// on opening the trip, "That's you!" on their award); everyone can post a 1080x1920 Story card; the recap link shows the story
// to someone outside the trip (no per-person slide, only its own photos load) and ends with "Start a Friends trip".
// Needs the local server (npx wrangler@4 dev --local, see e2e-friends.cjs) and python3 test/make_trip.py /tmp/trip.
const { chromium, devices } = require('playwright'), fs = require('fs');
const OUT = process.env.OUT || '/tmp', URL0 = process.env.URL0 || 'http://localhost:8787/', TRIP = process.env.TRIP_MEDIA || '/tmp/trip';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const phone = async () => {
    const c = await b.newContext({ ...devices['iPhone 13'] }); await c.addInitScript(() => { try { localStorage.setItem('tripedit:fmtTip', '1'); } catch { } }); // skip the one-time iPhone picker tip
    await c.addInitScript(() => { navigator.share = async d => { window.__shared = d; if (d.files) window.__files = await Promise.all(d.files.map(async f => { const bm = await createImageBitmap(f); return { name: f.name, type: f.type, size: f.size, w: bm.width, h: bm.height }; })); }; navigator.canShare = () => true; });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p;
  };
  const add = async (p, files) => { const fc = p.waitForEvent('filechooser'); await p.click('[data-act=ftPick]'); await (await fc).setFiles(files); await p.waitForFunction(() => TripEdit.S.ftq.length && TripEdit.S.ftq.every(q => !['wait', 'prep', 'up'].includes(q.st)), null, { timeout: 240000 }); };
  const jpg = fs.readdirSync(TRIP).filter(f => /^IMG_\d+\.JPG$/.test(f)).sort().map(f => TRIP + '/' + f);
  const vids = fs.readdirSync(TRIP).filter(f => /\.(mp4|mov|webm)$/i.test(f)).sort().map(f => TRIP + '/' + f);
  const join = async (link, nick) => { const p = await phone(); await p.goto(link); await p.waitForSelector('#ftJGo'); await p.fill('#ftJN', nick); await p.click('#ftJGo'); await p.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G); return p; };
  const reload = p => p.evaluate(() => TripEdit.openFriends(TripEdit.S.ft.rec.id)).then(() => p.waitForTimeout(1500));
  const vote = (p, i) => p.evaluate(async i => { const F = TripEdit.S.ft; await fetch('/api/trip', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'vote', trip: F.rec.id, key: F.rec.key, member: F.rec.member, token: F.rec.token, item: F.G.items[i].id, on: true }) }); }, i);
  const slideKinds = p => p.$$eval('.rcs', x => x.map(s => [...s.classList].find(c => c.startsWith('rc-')).slice(3)));
  const shot = async (p, name) => { await p.waitForTimeout(900); await p.screenshot({ path: `${OUT}/${name}.png` }); };

  const a = await phone(); await a.goto(URL0 + '?nosw'); await a.waitForFunction(() => TripEdit.S.cfg?.trips);
  await a.click('.ctile.t6'); await a.fill('#ftT', 'Goa with the gang'); await a.fill('#ftN', 'Riya');
  await a.click('.ftopt summary'); await a.fill('#ftD1', '2026-12-18'); await a.fill('#ftD2', '2026-12-21'); await a.fill('#ftP', 'North Goa');
  await a.click('#ftGo'); await a.waitForFunction(() => TripEdit.S.view === 'friends' && TripEdit.S.ft?.G);
  ok(!!(await a.$('[data-act=rcDrop][disabled]')), 'drop is off until there are 4 photos');
  await add(a, jpg.slice(0, 3));
  await a.click('[data-act=ftInvite][data-p=share]'); const link = ((await a.evaluate(() => window.__shared)).text.match(/https?:\S+/) || [])[0];
  const bb = await join(link, 'Aman'); await add(bb, [...jpg.slice(30, 36), ...vids.slice(0, 1)]);
  ok(/drops the recap/.test(await bb.textContent('.rccard')), 'friends see the recap is coming');
  const cc = await join(link, 'Cy'); await add(cc, jpg.slice(60, 62));
  await reload(a); await reload(cc);
  await vote(a, 5); await vote(cc, 5); await vote(bb, 1);
  await reload(a);

  // the organiser drops it
  await a.click('[data-act=rcDrop]'); await a.waitForSelector('#rcGo'); await a.screenshot({ path: OUT + '/rc-drop-dialog.png' });
  await a.click('#rcGo'); await a.waitForSelector('#rcp .rcs.on');
  const kinds = await slideKinds(a); console.log('slides', kinds.join(' '));
  ok(kinds[0] === 'intro' && kinds.includes('nums') && kinds.includes('shot') && kinds.filter(k => k === 'award').length >= 3 && kinds.at(-1) === 'end', 'the story: intro, numbers, awards for everyone, shot of the trip, ending');
  ok(kinds.includes('you'), 'and a "your trip" slide');
  const R = await a.evaluate(() => TripEdit.S.ft.G.trip.recap);
  ok(R.n.photos === 11 && R.n.clips === 1 && R.n.people === 3 && R.n.days === 4, `numbers: ${R.n.photos} photos, ${R.n.clips} clip, ${R.n.people} people, ${R.n.days} days`);
  ok(R.shot && R.shot.stars === 2, 'shot of the trip has the most stars');
  await shot(a, 'rc-1-intro');
  for (let k = 1; k < kinds.length; k++) { await a.mouse.click(330, 150); await a.waitForTimeout(150); const kk = await a.evaluate(() => TripEdit.S.rcp?.k); if (kk !== k) { ok(false, 'tap moves forward ' + k); break; } if (['nums', 'when', 'award', 'shot', 'top', 'you', 'end'].includes(kinds[k]) && (kinds[k] !== 'award' || kinds[k - 1] !== 'award')) await shot(a, `rc-${k + 1}-${kinds[k]}`); }
  await a.mouse.click(40, 150); ok(await a.evaluate(() => TripEdit.S.rcp?.k) === kinds.length - 2, 'tap on the left goes back');
  // auto-advance: wait one slide length
  await a.evaluate(() => TripEdit.rcOpen && 0); await a.mouse.click(330, 150); await a.waitForTimeout(300);
  ok(!!(await a.$('.rcs.on .rcbtns')), 'the ending has the share buttons and does not move on');
  await a.click('.rcs.on [data-act=rcClose]'); ok(!(await a.$('#rcp')), 'closes');
  await a.waitForSelector('.rccard.on'); ok(/Recap link: on, with first names/.test(await a.textContent('.rccard.on')), 'organiser sees the recap link is on, with names');
  await a.screenshot({ path: OUT + '/rc-trip-owner.png', fullPage: false });

  // a friend gets it: Home badge, then it plays by itself once when they open the trip
  // (if the trip page was open, the 20 s refresh may already have played it: start from not-watched)
  await bb.evaluate(() => { TripEdit.A.go({ v: 'home' }); localStorage.removeItem('tripedit:rcseen:' + TripEdit.S.ft.rec.id); }); await bb.waitForTimeout(400); ok(!(await bb.$('#rcp')), 'leaving the screen closes the player');
  await bb.evaluate(async () => { const F = TripEdit.S.ft; const r = await (await fetch('/api/trip', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'list', trip: F.rec.id, key: F.rec.key, member: F.rec.member, token: F.rec.token }) })).json(); const all = TripEdit.ftAll(); all[F.rec.id].recapAt = r.trip.recap.at; localStorage.setItem('tripedit:friends', JSON.stringify(all)); TripEdit.A.go({ v: 'home' }); });
  await bb.waitForTimeout(500); ok(!!(await bb.$('text=🎁 Recap dropped')), 'Home shows the drop'); await bb.screenshot({ path: OUT + '/rc-home-badge.png' });
  await bb.click('[data-act=ftOpen]'); await bb.waitForSelector('#rcp .rcs.on', { timeout: 15000 }); ok(true, 'it plays by itself for the friend');
  const bk = await slideKinds(bb), me = await bb.evaluate(() => TripEdit.S.ft.G.me);
  ok(R.awards.some(x => x.m === me) ? !!(await bb.evaluate(() => [...document.querySelectorAll('.rc-award')].some(s => /That’s you/.test(s.textContent)))) : true, 'their award says “That’s you!”');
  ok(bk.includes('you'), 'their own slide');
  // the Story card
  await bb.evaluate(() => TripEdit.S.rcp && 0); await bb.evaluate(n => { for (let k = 0; k < n; k++) document.querySelector('#rcp').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); }, 0);
  await bb.keyboard.press('End'); for (let k = 0; k < bk.length; k++) await bb.keyboard.press('ArrowRight');
  await bb.click('.rcs.on [data-act=rcShareCard]'); await bb.waitForFunction(() => window.__files, null, { timeout: 20000 });
  const f = await bb.evaluate(() => window.__files[0]); ok(f.w === 1080 && f.h === 1920 && f.type === 'image/jpeg', `Story card ${f.w}x${f.h} ${f.type} ${Math.round(f.size / 1024)} KB`);
  // save a copy of the card to look at
  await bb.evaluate(() => { window.__keep = null; const sh = navigator.share; navigator.share = async d => { window.__keep = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(d.files[0]); }); }; });
  await bb.click('.rcs.on [data-act=rcShareCard]'); await bb.waitForFunction(() => window.__keep, null, { timeout: 20000 });
  fs.writeFileSync(OUT + '/rc-story-card.jpg', Buffer.from((await bb.evaluate(() => window.__keep)).split(',')[1], 'base64'));
  await bb.click('.rcs.on [data-act=rcClose]');
  ok(!(await bb.$('.rccard.ftpulse')), 'watched: the "just dropped" highlight goes');
  await reload(bb); ok(!(await bb.$('#rcp')), 'and it does not play again');

  // the recap link, from the friend
  await bb.evaluate(() => { navigator.share = async d => { window.__shared = d; }; });
  await bb.click('[data-act=rcShare]'); await bb.waitForSelector('#rcSL'); await bb.screenshot({ path: OUT + '/rc-send.png' });
  await bb.click('#rcSL'); await bb.waitForFunction(() => window.__shared?.url?.includes('/recap'));
  const rlink = await bb.evaluate(() => window.__shared.url); ok(/\/recap(\?ref=[A-Z2-9]{6})?#[a-z2-9]{10}\.[0-9a-f]{36}$/.test(rlink), 'recap link ' + rlink.replace(/#.*/, '#…'));
  const out = await phone(); await out.goto(rlink); await out.waitForSelector('#rcp .rcs.on', { timeout: 15000 });
  const ok2 = await slideKinds(out); ok(!ok2.includes('you'), 'outsiders get no per-person slide'); ok(ok2.includes('shot') && ok2.includes('award'), 'but the awards and the shot of the trip');
  await out.evaluate(() => TripEdit.rcClose()); await out.waitForSelector('.rccta');
  const imgs = await out.evaluate(async () => { const im = [...document.querySelectorAll('.ftcover')]; return im.length; });
  const st = await out.evaluate(async () => { const F = TripEdit.S.recapLink; const ids = [F.C.R.shot.id, ...F.C.R.top.map(t => t.id)]; const r = await Promise.all(ids.map(i => fetch(F.C.img(i, 'thumb')).then(x => x.status))); return r; });
  ok(st.every(s => s === 200), `its ${st.length} photos load`);
  const other = await a.evaluate(() => { const R = TripEdit.S.ft.G.trip.recap, shown = new Set([R.cover, R.shot.id, ...R.top.map(t => t.id)]); return TripEdit.S.ft.G.items.find(i => !shown.has(i.id))?.id; });
  if (other) ok(await out.evaluate(async id => { const F = TripEdit.S.recapLink; return (await fetch(F.C.img(id, 'thumb'))).status; }, other) === 404, 'other trip photos do not');
  await out.screenshot({ path: OUT + '/rc-public.png', fullPage: true });
  await out.click('.rccta [data-act=ftNew]'); await out.waitForSelector('#ftT'); ok(true, '“Start a Friends trip” from the recap link');

  // invite page teaser for someone who hasn't joined
  const nj = await phone(); await nj.goto(link); await nj.waitForSelector('#ftJGo'); ok(/recap has dropped/.test(await nj.textContent('#ftJoin')), 'the invite page says the recap dropped');

  // organiser turns the recap link off
  await a.click('[data-act=rcLinkOff]'); await a.click('#dlgOk'); await a.waitForFunction(() => !TripEdit.S.ft.G.trip.recapKey);
  const gone = await phone(); await gone.goto(rlink); await gone.waitForSelector('text=This recap isn’t available'); ok(true, 'turned off, the recap link stops');

  // desktop look
  const d = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); d.on('pageerror', e => errs.push(e.message));
  await d.goto(URL0 + '?nosw'); await d.evaluate(([rec]) => { localStorage.setItem('tripedit:friends', JSON.stringify({ [rec.id]: rec })); }, [await bb.evaluate(() => TripEdit.S.ft.rec)]);
  await d.evaluate(id => TripEdit.openFriends(id), await bb.evaluate(() => TripEdit.S.ft.rec.id)); await d.waitForSelector('#rcp .rcs.on', { timeout: 15000 }); // not watched on this computer yet, so it plays by itself
  for (let k = 0; k < 4; k++) await d.keyboard.press('ArrowRight'); await d.waitForTimeout(900); await d.screenshot({ path: OUT + '/rc-desktop.png' });

  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
