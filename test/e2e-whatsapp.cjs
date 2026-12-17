// WhatsApp-ready reel and "On this day" memories.
// 1) A trip dated exactly one year ago today shows the "On this day" card on Home with its cover; "Not now" hides it
//    until next year. 2) "Make the throwback reel" opens Share and makes a 720x1280 MP4 with "1 year ago" in the title,
//    capped at 90 s, and the WhatsApp card offers Send to a chat / Post to Status on a phone. 3) The message carries the
//    Friends trip album link when the trip has one. 4) A trip from this year shows no card.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and: python3 test/make_trip.py /tmp/trip
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), URL = 'http://localhost:8091/index.html', OUT = process.env.OUT || '/tmp/wa-out', DIR = process.env.TRIP || '/tmp/trip';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  // a phone that can share files (the headless browser can't, so pretend; the share call is recorded)
  await page.addInitScript(() => { navigator.canShare = () => true; navigator.share = async d => { window.__shared = { n: d.files?.length || 0, type: d.files?.[0]?.type, name: d.files?.[0]?.name, size: d.files?.[0]?.size, text: d.text }; }; });
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
  const all = fs.readdirSync(DIR).sort(), files = [...all.filter(f => /\.jpe?g$/i.test(f)).slice(0, 40), ...all.filter(f => /\.mp4$/i.test(f)).slice(0, 2)].map(f => path.join(DIR, f));
  await page.setInputFiles('#picker', files);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 180000 });
  await page.click('#createBtn');
  await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
  if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
  await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 20000 });
  // move the trip so it started exactly one year ago today (the sample photos are from July 2024)
  const pid = await page.evaluate(async () => {
    const P = TripEdit.S.project, first = Math.min(...P.items.filter(i => i.time).map(i => i.time)), n = new Date();
    const want = Date.UTC(n.getFullYear() - 1, n.getMonth(), n.getDate(), 12), d0 = new Date(first - 3 * 3600e3), have = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate(), 12);
    for (const i of P.items) if (i.time) { i.time += want - have; if (i.time0 != null) i.time0 += want - have; }
    P.title = 'Coast and mountains'; P.titleEdited = true; await TripEdit.DB.put('projects', P.id, JSON.parse(JSON.stringify(P, (k, v) => k.startsWith('_') ? undefined : v))); return P.id;
  });
  await page.waitForTimeout(800);
  await page.evaluate(() => TripEdit.A.go({ v: 'home' })); await page.waitForTimeout(1000);
  if (!await page.waitForSelector('#memoCard', { timeout: 10000 }).catch(() => null)) {
    console.log('debug', await page.evaluate(async () => { const l = await TripEdit.DB.all('projects'); return JSON.stringify(l.map(p => ({ h: !!p.highlights, days: [...new Set(p.items.map(i => new Date(i.time).toISOString().slice(0, 10)))], m: !!TripEdit.memoFind(l) }))) + TripEdit.S.view + localStorage.getItem('tripedit:memo') + document.querySelector('main')?.innerHTML.length + ' hero:' + !!document.querySelector('.hero') + ' memo:' + !!document.querySelector('.memo') + ' S.memo:' + !!TripEdit.S.memo; }));
    console.log(errs); throw new Error('no memory card');
  }
  await page.waitForFunction(() => document.querySelector('#memoImg')?.complete && document.querySelector('#memoImg').naturalWidth > 0, null, { timeout: 10000 }).catch(() => fail('memory card has no cover photo'));
  const h2 = await page.$eval('#memoCard h2', e => e.textContent); console.log('card:', h2);
  if (!/1 year ago today/.test(h2)) fail('card should say 1 year ago today');
  await page.screenshot({ path: `${OUT}/memory-home.png` });

  // make the throwback reel
  await page.click('[data-act=memoGo]');
  await page.waitForFunction(() => TripEdit.S.view === 'share' && TripEdit.S.waBusy, null, { timeout: 15000 });
  await page.waitForTimeout(2500); await page.screenshot({ path: `${OUT}/throwback-making.png` });
  const len = await page.evaluate(() => TripEdit.S.project.reel.segs.reduce((s, g) => s + g.dur, 0)); console.log('reel length', len.toFixed(1), 's');
  await page.waitForFunction(() => !TripEdit.S.waBusy, null, { timeout: 200000 });
  const o = await page.evaluate(() => { const w = TripEdit.S.out.wa; return w && { type: w.blob.type, mb: +(w.blob.size / 1048576).toFixed(2), name: w.name }; }); console.log('whatsapp video', JSON.stringify(o));
  if (!o || !o.type.includes('mp4')) fail('throwback should be an MP4');
  if (!/1y-throwback/.test(o?.name || '')) fail('throwback file name');
  const dims = await page.evaluate(() => new Promise(r => { const v = document.querySelector('video.wav'); const go = () => r([v.videoWidth, v.videoHeight, v.duration]); v.readyState >= 1 ? go() : v.onloadedmetadata = go; }));
  console.log('video', dims.join(' x ')); if (dims[0] !== 720 || dims[1] !== 1280) fail('WhatsApp video should be 720x1280'); if (dims[2] > 91) fail('WhatsApp video over 90 s');
  // check the opening title says "1 year ago"
  await page.evaluate(() => { const v = document.querySelector('video.wav'); v.currentTime = 1.6; }); await page.waitForTimeout(1200);
  await page.$eval('#waCard', e => e.scrollIntoView()); await page.screenshot({ path: `${OUT}/throwback-ready.png` });
  const btns = await page.$$eval('#waCard [data-act=waSend]', a => a.map(x => x.dataset.p)); console.log('buttons', btns.join(','));
  if (btns.join() !== 'chat,status') fail('phone should offer chat and status');
  await page.click('#waCard [data-act=waSend][data-p=status]'); await page.waitForTimeout(500);
  const sh = await page.evaluate(() => window.__shared); console.log('shared', JSON.stringify(sh));
  if (!sh || sh.n !== 1 || !/1 year ago today: Coast and mountains/.test(sh.text || '')) fail('share should carry the video and a throwback message');
  // the memory is made: no card on Home this year
  await page.evaluate(() => TripEdit.A.go({ v: 'home' })); await page.waitForTimeout(1200);
  if (await page.$('#memoCard')) fail('card should not come back after the throwback was made');

  // ordinary Share screen of the same trip: normal title, album link of a Friends trip in the message
  await page.evaluate(async id => { localStorage.removeItem('tripedit:memo'); const P = TripEdit.S.project.id === id ? TripEdit.S.project : await TripEdit.DB.get('projects', id); P.group = 'tTEST12345'; await TripEdit.DB.put('projects', id, JSON.parse(JSON.stringify(P, (k, v) => k.startsWith('_') ? undefined : v))); localStorage.setItem('tripedit:friends', JSON.stringify({ tTEST12345: { id: 'tTEST12345', key: 'k', album: 'AKEY123' } })); }, pid);
  await page.evaluate(() => TripEdit.A.go({ v: 'home' })); await page.waitForSelector('#memoCard', { timeout: 5000 }).catch(() => fail('card should show again once the hide is cleared'));
  await page.click('[data-act=memoHide]'); await page.waitForTimeout(300);
  if (await page.$('#memoCard')) fail('Not now should hide the card');
  await page.evaluate(id => TripEdit.A.open({ id }), pid); await page.waitForTimeout(800); await page.evaluate(() => TripEdit.A.go({ v: 'share' })); await page.waitForSelector('#waCard');
  const head = await page.$eval('#waCard h2', e => e.textContent); console.log('share card:', head, '|', await page.$eval('#waCard', e => e.innerText.replace(/\s+/g, ' ').slice(0, 260)));
  if (!/Send on WhatsApp/.test(head)) fail('normal share should not be a throwback');
  if (!(await page.$eval('#waCard', e => e.innerText)).includes('album link goes with it')) fail('album link line missing');
  await page.screenshot({ path: `${OUT}/share-whatsapp-card.png` });
  const txt = await page.evaluate(() => TripEdit.waText(TripEdit.S.project)); console.log('message:', txt);
  if (!txt.includes('/album#tTEST12345.AKEY123')) fail('message should carry the album link');
  // a trip from this year: no card
  await page.evaluate(async id => { const P = TripEdit.S.project; const k = 365 * 864e5; for (const i of P.items) if (i.time) { i.time += k; if (i.time0 != null) i.time0 += k; } await TripEdit.DB.put('projects', id, JSON.parse(JSON.stringify(P, (k, v) => k.startsWith('_') ? undefined : v))); localStorage.removeItem('tripedit:memo'); }, pid);
  await page.evaluate(() => TripEdit.A.go({ v: 'home' })); await page.waitForTimeout(1200);
  if (await page.$('#memoCard')) fail('a trip from this year should not show a memory');
  console.log(errs.length ? 'errors: ' + errs.join(' | ') : 'no page errors'); if (errs.length) process.exitCode = 1;
  await b.close();
})();
