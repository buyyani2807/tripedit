// Back up and restore a project: a trip with photos and videos is backed up from Home to a .zip, the zip is checked by
// Python's zipfile (CRCs, the original files in "Photos and videos"), restored on a "new phone" (empty browser), restored a
// second time (replaces, no copy), a ZIP64 backup round-trips, a random zip is refused, and on an iPhone the backup goes
// through the share sheet and Home shows the "Keep your projects safe" note.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and a trip from make_trip.py in TRIP (default /tmp/bkt/trip).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DIR = process.env.TRIP || '/tmp/bkt/trip', URL = 'http://localhost:8091/index.html?nosw', OUT = '/tmp/bkt/out';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const open = async (opt = {}) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, ...opt }), page = await ctx.newPage();
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
    return { ctx, page };
  };
  const snapshot = page => page.evaluate(async () => {
    const DB = TripEdit.DB, ps = (await DB.all('projects')).filter(p => p.items?.length);
    const out = [];
    for (const p of ps) {
      const bl = await DB.entries('blobs', p.id + ':'), th = await DB.entries('thumbs', p.id + ':');
      out.push({ id: p.id, title: p.title, items: p.items.length, done: p.items.filter(i => i.status === 'done').length, blobs: bl.map(([k, v]) => k + '=' + v.size).sort(), thumbs: th.length, reel: (p.reel?.segs || []).length });
    }
    return out;
  });
  const backup = async (page, name) => {
    await page.evaluate(() => TripEdit.A.home()); await page.waitForSelector('[data-act="bkMake"]');
    await page.click('.cards [data-act="bkMake"]'); await page.click('#bkGo');
    await page.waitForSelector('#bkSave', { timeout: 120000 });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#bkSave')]);
    const file = path.join(OUT, name); await dl.saveAs(file); return { file, suggested: dl.suggestedFilename() };
  };

  // 1. a trip with photos and videos, a few edits, the album built
  const A1 = await open(), p1 = A1.page;
  const files = fs.readdirSync(DIR).sort().filter((f, i) => /\.(mov|mp4)$/i.test(f) ? i % 3 === 0 : i % 6 === 0).map(f => path.join(DIR, f));
  await p1.evaluate(() => TripEdit.A.newTrip()); await p1.waitForSelector('#picker', { state: 'attached' });
  await p1.setInputFiles('#picker', files);
  await p1.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done').length === n && !TripEdit.S.running, files.length, { timeout: 120000 });
  await p1.evaluate(async () => { const P = TripEdit.S.project; P.title = 'Goa backup test'; P.titleEdited = true; TripEdit.curate(P); P.items[0].edit = { ...(P.items[0].edit || {}), b: 0.2 }; P.updated = Date.now(); await TripEdit.DB.put('projects', P.id, JSON.parse(JSON.stringify(P, (k, v) => k.startsWith('_') ? undefined : v))); });
  await p1.evaluate(() => TripEdit.A.home()); await p1.waitForTimeout(600);
  const before = await snapshot(p1); console.log('before:', JSON.stringify(before.map(p => ({ ...p, blobs: p.blobs.length }))));
  const card = await p1.$eval('.cards .card', e => e.innerText.replace(/\s+/g, ' ')); console.log('card:', card);
  if (!/Not backed up yet/.test(card)) fail('card should say "Not backed up yet"');
  const { file: z1, suggested } = await backup(p1, 'trip.zip'); console.log('saved', suggested, fs.statSync(z1).size, 'bytes');
  if (!/^TripEdit backup - Goa backup test - \d{4}-\d\d-\d\d\.zip$/.test(suggested)) fail('file name');
  await p1.waitForTimeout(500);
  const card2 = await p1.$eval('.cards .card', e => e.innerText.replace(/\s+/g, ' ')); console.log('card after:', card2);
  if (!/Backed up/.test(card2) || /Not backed/.test(card2)) fail('card should show the backup date');

  // 2. the zip is a valid zip (Python checks every CRC) with the originals byte-for-byte
  const py = `import zipfile,sys,json,hashlib
z=zipfile.ZipFile(sys.argv[1]); bad=z.testzip(); names=z.namelist(); m=json.loads(z.read('tripedit-backup.json'))
orig=[n for n in names if n.startswith('Photos and videos/')]
import os
same=sum(1 for n in orig if os.path.exists(os.path.join(sys.argv[2],n.split('/',1)[1])) and z.read(n)==open(os.path.join(sys.argv[2],n.split('/',1)[1]),'rb').read())
print(json.dumps({'bad':bad,'entries':len(names),'originals':len(orig),'identical':same,'zip64':open(sys.argv[1],'rb').read().find(b'PK\\x06\\x06')>=0,'title':m['project']['title'],'first':names[:3]}))`;
  const chk = f => JSON.parse(execFileSync('python3', ['-c', py, f, DIR]).toString()); const c1 = chk(z1); console.log('zip check:', JSON.stringify(c1));
  if (c1.bad) fail('CRC error in ' + c1.bad);
  if (c1.originals !== files.length || c1.identical !== files.length) fail('every original should be in the zip unchanged');

  // 3. "new phone": restore into an empty browser
  const A2 = await open(), p2 = A2.page;
  if (!await p2.$('[data-act="bkRestore"]')) fail('empty Home should offer Restore a backup');
  await p2.setInputFiles('#bkPicker', z1);
  await p2.waitForFunction(() => TripEdit.S.project && TripEdit.S.view !== 'home', null, { timeout: 120000 }); await p2.waitForTimeout(800);
  const after = await snapshot(p2); console.log('restored:', JSON.stringify(after.map(p => ({ ...p, blobs: p.blobs.length }))), 'view', await p2.evaluate(() => TripEdit.S.view));
  if (JSON.stringify(after) !== JSON.stringify(before)) fail('restored project should match the original (items, blobs and sizes, thumbs, reel)');
  const edit0 = await p2.evaluate(() => TripEdit.S.project.items[0].edit?.b); if (edit0 !== 0.2) fail('edits should come back');
  // the restored trip shows its photos
  const thumbOK = await p2.evaluate(() => TripEdit.S.thumbs.size); console.log('thumbs shown:', thumbOK); if (!thumbOK) fail('thumbnails should load');

  // 4. restoring the same backup again: unchanged -> just opens it; changed -> asks, then replaces (still one project)
  await p2.evaluate(() => TripEdit.A.home()); await p2.waitForTimeout(400);
  const card3 = await p2.$eval('.cards .card', e => e.innerText.replace(/\s+/g, ' ')); console.log('restored card:', card3);
  if (!/Backed up/.test(card3) || /changed since/.test(card3)) fail('a restored, unchanged project should not say "changed since"');
  await p2.setInputFiles('#bkPicker', z1); await p2.waitForFunction(() => TripEdit.S.project && TripEdit.S.view !== 'home', null, { timeout: 20000 });
  if (await p2.$('#dlg:not([hidden])')) fail('same backup should open without asking');
  if ((await snapshot(p2)).length !== 1) fail('same backup should not add a copy');
  await p2.evaluate(async () => { const P = TripEdit.S.project; P.title = 'Renamed on this phone'; await TripEdit.DB.put('projects', P.id, JSON.parse(JSON.stringify(P, (k, v) => k.startsWith('_') ? undefined : v))); TripEdit.A.home(); });
  await p2.waitForTimeout(400); const card4 = await p2.$eval('.cards .card', e => e.innerText.replace(/\s+/g, ' ')); console.log('changed card:', card4);
  if (!/changed since/.test(card4)) fail('a changed project should say "changed since"');
  await p2.setInputFiles('#bkPicker', z1); await p2.waitForSelector('#dlgOk');
  const ask = await p2.$eval('#dlg .panel', e => e.innerText.replace(/\s+/g, ' ')); console.log('ask:', ask);
  await p2.click('#dlgOk'); await p2.waitForFunction(() => TripEdit.S.project && TripEdit.S.view !== 'home', null, { timeout: 120000 }); await p2.waitForTimeout(500);
  const again = await snapshot(p2); console.log('projects after second restore:', again.length); if (again.length !== 1 || JSON.stringify(again) !== JSON.stringify(before)) fail('second restore should replace, not copy');

  // 5. ZIP64 (forced on small files) round-trips, and Python reads it
  await p1.evaluate(() => { TripEdit.BK.lim = 1000; });
  const { file: z64 } = await backup(p1, 'trip64.zip'); await p1.evaluate(() => { TripEdit.BK.lim = 0; });
  const c64 = chk(z64); console.log('zip64 check:', JSON.stringify(c64)); if (c64.bad || !c64.zip64 || c64.identical !== files.length) fail('ZIP64 backup should be valid');
  const A3 = await open(), p3 = A3.page; await p3.setInputFiles('#bkPicker', z64);
  await p3.waitForFunction(() => TripEdit.S.project && TripEdit.S.view !== 'home', null, { timeout: 120000 }); await p3.waitForTimeout(500);
  if (JSON.stringify(await snapshot(p3)) !== JSON.stringify(before)) fail('ZIP64 restore should match');
  // a zip made by another app (deflated by Python) also restores
  const re = path.join(OUT, 'rezipped.zip'); execFileSync('python3', ['-c', `import zipfile,sys
s=zipfile.ZipFile(sys.argv[1]); d=zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED)
[d.writestr(i,s.read(i.filename)) for i in s.infolist()]; d.close()`, z1, re]);
  const A4 = await open(), p4 = A4.page; await p4.setInputFiles('#bkPicker', re);
  await p4.waitForFunction(() => TripEdit.S.project && TripEdit.S.view !== 'home', null, { timeout: 120000 }); await p4.waitForTimeout(500);
  if (JSON.stringify(await snapshot(p4)) !== JSON.stringify(before)) fail('re-zipped (deflate) backup should restore');
  // a random zip is refused
  const junk = path.join(OUT, 'junk.zip'); execFileSync('python3', ['-c', `import zipfile,sys; z=zipfile.ZipFile(sys.argv[1],'w'); z.writestr('a.txt','hi'); z.close()`, junk]);
  await p4.evaluate(() => TripEdit.A.home()); await p4.setInputFiles('#bkPicker', junk); await p4.waitForSelector('#dlg .panel h3');
  const refuse = await p4.$eval('#dlg .panel h3', e => e.textContent); console.log('junk zip:', refuse); if (!/isn’t a TripEdit backup/.test(refuse)) fail('random zip should be refused');

  // 6. iPhone Safari: the note on Home, and the backup goes to the share sheet as a zip
  const A5 = await open({ userAgent: IPHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), p5 = A5.page;
  await p5.evaluate(() => { window.__shared = null; navigator.canShare = d => true; navigator.share = async d => { window.__shared = d.files.map(f => [f.name, f.type, f.size]); }; });
  await p5.setInputFiles('#bkPicker', z1); await p5.waitForFunction(() => TripEdit.S.project && TripEdit.S.view !== 'home', null, { timeout: 120000 });
  await p5.evaluate(() => TripEdit.A.home()); await p5.waitForSelector('.keepn', { timeout: 5000 }).catch(() => fail('iPhone Home should show the keep-safe note'));
  const keep = await p5.$eval('.keepn', e => e.innerText.replace(/\s+/g, ' ')).catch(() => ''); console.log('note:', keep);
  await p5.$eval('.keepn', e => e.scrollIntoView({ block: 'center' })).catch(() => { }); await p5.screenshot({ path: path.join(OUT, 'home-iphone.png') });
  await p5.click('.cards [data-act="bkMake"]'); await p5.screenshot({ path: path.join(OUT, 'backup-dialog.png') });
  await p5.click('#bkGo'); await p5.waitForSelector('#bkSave', { timeout: 120000 }); await p5.screenshot({ path: path.join(OUT, 'backup-ready.png') });
  await p5.click('#bkSave'); await p5.waitForTimeout(500);
  const shared = await p5.evaluate(() => window.__shared); console.log('shared:', JSON.stringify(shared)); if (!shared || shared[0][1] !== 'application/zip') fail('iPhone should share the zip');
  await p5.click('[data-act="keepLater"]'); await p5.waitForTimeout(200); if (await p5.$('.keepn')) fail('Not now should hide the note');
  await p5.evaluate(() => TripEdit.A.home()); await p5.waitForTimeout(400); if (await p5.$('.keepn')) fail('note should stay hidden after Not now');
  // Hindi menus: the new text is translated
  await p5.evaluate(() => { localStorage.removeItem('tripedit:keepnote'); localStorage.setItem('te-lang', 'hi'); }); await p5.reload();
  await p5.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 }); await p5.evaluate(() => TripEdit.A.home()); await p5.waitForTimeout(1500);
  await p5.$eval('.keepn', e => e.scrollIntoView({ block: 'center' })).catch(() => { }); await p5.screenshot({ path: path.join(OUT, 'home-iphone-hi.png') });
  const hi = await p5.$eval('.keepn', e => e.innerText).catch(() => ''); if (/Keep your projects safe/.test(hi)) fail('note should be in Hindi');

  console.log(errs.length ? 'errors: ' + errs.join(' | ') : 'no page errors'); if (errs.length) process.exitCode = 1;
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
