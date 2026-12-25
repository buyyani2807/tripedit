// My songs: songs already on the phone. Trip highlights' track list and Reel Studio open the "My songs" sheet; a picked
// song file becomes the reel's song (beat found); a picked video gives its sound (kept as WAV); used songs stay in
// "Songs you added" for one-tap reuse, and can be removed. Serves public/ itself.
// Needs: npm run build; python3 test/make_story.py /tmp/story; fixtures in /tmp/msfx:
//   ffmpeg -f lavfi -i "aevalsrc='sin(2*PI*440*t)*exp(-8*mod(t,0.5))':s=44100:d=20" -ac 2 /tmp/msfx/song.wav
//   ffmpeg -f lavfi -i "sine=f=330:d=300" -ac 2 -c:a libmp3lame -b:a 96k /tmp/msfx/long.mp3
//   ffmpeg -f lavfi -i testsrc=s=320x240:d=8:r=24 -f lavfi -i "sine=f=660:d=8" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest /tmp/msfx/IMG_0042.mp4
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp/mysongs-out';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname.startsWith('/api/')) { r.writeHead(404, { 'content-type': 'application/json' }); return r.end('{"error":"not found"}'); }
  const f = path.join(__dirname, '../public', u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  if (!f.startsWith(path.join(__dirname, '../public')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); await new Promise(r => srv.listen(8098, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }), page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  try {
    await page.goto('http://localhost:8098/index.html'); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
    // --- trip highlights
    await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
    const photos = fs.readdirSync('/tmp/story/beach').filter(f => /\.jpg$/.test(f)).slice(0, 10).map(f => path.join('/tmp/story/beach', f));
    await page.setInputFiles('#picker', photos);
    await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, photos.length, { timeout: 90000 });
    await page.click('#createBtn');
    await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
    if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
    await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
    await page.evaluate(() => { TripEdit.S.project.settings.sound = 'music'; TripEdit.refresh(); });
    if (!(await page.locator('[data-act=mySongs]').count())) fail('no "Use a song from my phone" link on Trip highlights');
    const sel = page.locator('select[data-chg=style]').first(); await sel.scrollIntoViewIfNeeded(); await sel.selectOption('own');
    await page.waitForSelector('[data-ms=pick]');
    if (!/Spotify|Files/.test(await page.locator('.mstip').innerText())) fail('no tip on where songs can come from');
    await page.screenshot({ path: OUT + '/sheet-empty.png' });
    await page.setInputFiles('#msPick', '/tmp/msfx/song.wav');
    await page.waitForFunction(() => TripEdit.S.project.settings.style === 'own' && TripEdit.S.project.settings.songBpm, null, { timeout: 20000 });
    const st = await page.evaluate(() => TripEdit.S.project.settings);
    console.log('trip song:', st.songName, Math.round(st.songBpm), 'BPM');
    if (Math.abs(st.songBpm - 120) > 3) fail('beat not found on own song: ' + st.songBpm);
    if (await page.evaluate(() => TripEdit.mySongList().length) !== 1) fail('song not kept in Songs you added');
    // --- Reel Studio: the video's sound, then the kept song with one tap
    await page.evaluate(() => TripEdit.A.studio()); await page.evaluate(() => { if (!document.querySelector('#vopts select')) TripEdit.A.vqOpen({ k: 'all' }); }); await page.waitForSelector('select[data-k=music]');
    // the Music list is the one way in here (no second link), with no stray text, and the options leave no holes
    const opts = await page.evaluate(() => ({ link: document.querySelectorAll('#vopts [data-act=vMySongs]').length, stray: [...document.querySelectorAll('.vopts label')].flatMap(l => [...l.childNodes]).filter(n => n.nodeType === 3 && n.data.trim()).map(n => n.data) }));
    if (opts.link || opts.stray.length) fail('fine-tune: extra song link or stray text ' + JSON.stringify(opts));
    for (const w of [390, 740, 1280]) {
      await page.setViewportSize({ width: w, height: 844 });
      const bad = await page.evaluate(() => { const g = document.querySelector('.vopts').getBoundingClientRect(), rows = {}; for (const l of document.querySelectorAll('.vopts > *')) { const r = l.getBoundingClientRect(); (rows[Math.round(r.top)] ||= []).push(r.right); } return Object.values(rows).filter(r => Math.abs(Math.max(...r) - g.right) > 2).length + [...document.querySelectorAll('.vopts select')].filter(s => s.offsetHeight > 60).length; });
      if (bad) fail(`fine-tune at ${w}px: gaps or stretched boxes`);
      await page.locator('#vopts').screenshot({ path: `${OUT}/finetune-${w}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForSelector('.vqts'); await page.evaluate(() => TripEdit.A.vqOpen({ k: 'all' })); // phones: the full form is under All settings
    await page.locator('select[data-k=music]').selectOption('own'); await page.waitForSelector('.slrow');
    if ((await page.locator('#msList .slrow').count()) !== 1) fail('Songs you added list should show 1 song');
    await page.screenshot({ path: OUT + '/sheet-kept.png' });
    await page.setInputFiles('#msVid', '/tmp/msfx/IMG_0042.mp4');
    await page.waitForFunction(() => TripEdit.V.music && TripEdit.V.opt.music === 'own', null, { timeout: 20000 });
    const vm = await page.evaluate(() => ({ name: TripEdit.V.music.name, dur: TripEdit.V.music.buf.duration, list: TripEdit.mySongList() }));
    console.log('studio video sound:', vm.name, vm.dur.toFixed(1) + 's', vm.list.map(x => x.name + ' ' + x.type));
    if (vm.name !== 'Sound of IMG 0042' || Math.abs(vm.dur - 8) > 0.3) fail('video sound not used: ' + JSON.stringify(vm.name) + ' ' + vm.dur);
    if (vm.list.length !== 2 || vm.list[0].type !== 'audio/wav') fail('video sound not kept as WAV first in the list');
    const again = await ctx.newPage(); await again.goto('http://localhost:8098/index.html'); await again.waitForFunction(() => window.TripEdit && TripEdit.V, null, { timeout: 30000 });
    if (await again.evaluate(() => TripEdit.V.opt.music) === 'own') fail('Music stuck on a song that is gone after a reload'); await again.close();
    // choose a different song from the track list: the sheet opens; "Use" the first-added song
    await page.locator('select[data-k=music]').selectOption('newsong'); await page.waitForSelector('#msList .slrow');
    await page.locator('#msList .slrow', { hasText: 'song' }).locator('[data-ms=use]').click();
    await page.waitForFunction(() => TripEdit.V.music?.name === 'song', null, { timeout: 20000 });
    await page.screenshot({ path: OUT + '/studio-song.png' });
    // remove one
    await page.locator('select[data-k=music]').selectOption('newsong'); await page.waitForSelector('#msList .slrow');
    await page.locator('#msList .slrow', { hasText: 'IMG 0042' }).locator('[data-ms=del]').click();
    if ((await page.locator('#msList .slrow').count()) !== 1) fail('remove did not take the song off the list');
    await page.click('[data-ms=close]');
    // a file that isn't audio gives a clear message
    await page.locator('select[data-k=music]').selectOption('newsong'); await page.waitForSelector('[data-ms=pick]');
    fs.writeFileSync('/tmp/msfx/locked.m4a', Buffer.alloc(4000, 7));
    await page.setInputFiles('#msPick', '/tmp/msfx/locked.m4a');
    await page.waitForFunction(() => /locked by a music app/.test(document.body.innerText), null, { timeout: 10000 }).catch(() => fail('no clear message for an unreadable song'));
    if (errs.length) fail('page errors: ' + errs.join(' | '));
    // --- a current iPhone whose storage connection dies behind the Files picker, and a file whose first read fails
    const ip = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1' }), np = await ip.newPage(), nerrs = [];
    np.on('pageerror', e => nerrs.push(e.message));
    await np.addInitScript(() => {
      const tx = IDBDatabase.prototype.transaction; window.killDB = () => { window.deadDBs = window.liveDBs; window.liveDBs = new Set(); }; window.liveDBs = new Set(); window.deadDBs = new Set();
      IDBDatabase.prototype.transaction = function (...a) {
        if (window.allDead || window.deadDBs.has(this)) throw new DOMException('Connection to Indexed Database server lost. Refresh the page to try again', 'UnknownError');
        window.liveDBs.add(this); return tx.apply(this, a);
      };
      const ab = Blob.prototype.arrayBuffer; window.failReads = 0;
      Blob.prototype.arrayBuffer = function () { if (this instanceof File && window.failReads > 0) { window.failReads--; return Promise.reject(new DOMException('The I/O read operation failed.', 'NotReadableError')); } return ab.call(this); };
    });
    await np.goto('http://localhost:8098/index.html'); await np.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
    await np.evaluate(() => TripEdit.A.studio()); await np.evaluate(() => { if (!document.querySelector('#vopts select')) TripEdit.A.vqOpen({ k: 'all' }); }); await np.waitForSelector('select[data-k=music]');
    const sheet = async () => { await np.evaluate(() => { TripEdit.A.vMySongs(); }); await np.waitForSelector('#msPick', { state: 'attached' }); };
    const used = (re, what) => np.waitForFunction(s => new RegExp(s).test(TripEdit.V.music?.name || ''), re, { timeout: 20000 }).catch(() => fail('iPhone: ' + what));
    await sheet(); if (/audio\/\*/.test(await np.getAttribute('#msPick', 'accept'))) fail('iPhone: audio/* greys out songs in Files');
    await np.evaluate(() => { killDB(); failReads = 1; }); await np.setInputFiles('#msPick', '/tmp/msfx/song.wav'); await used('^song', 'song lost with a dead storage connection and one failed read');
    if (await np.evaluate(() => TripEdit.mySongList().length) !== 1) fail('iPhone: song not kept after the storage reconnected');
    await np.evaluate(() => { TripEdit.V.music = null; }); await sheet(); await np.evaluate(() => killDB()); await np.click('[data-ms=use]'); await used('^song', 'kept song not usable after the storage connection died');
    await sheet(); await np.evaluate(() => { allDead = true; }); await np.click('[data-ms=use]');
    await np.waitForSelector('#msErr:not([hidden])', { timeout: 5000 }).catch(() => fail('iPhone: no message when storage is down'));
    if (await np.evaluate(() => TripEdit.mySongList().length) !== 1) fail('iPhone: storage trouble deleted the kept song');
    await np.evaluate(() => { TripEdit.V.music = null; }); await np.setInputFiles('#msPick', '/tmp/msfx/long.mp3'); await used('^long', 'song not usable while storage is down');
    await sheet(); await np.evaluate(() => { failReads = 99; }); await np.setInputFiles('#msPick', '/tmp/msfx/song.wav');
    await np.waitForFunction(() => /couldn’t be opened/.test(document.querySelector('#msErr')?.textContent || ''), null, { timeout: 8000 }).catch(() => fail('iPhone: no message for a file that can’t be opened'));
    await np.screenshot({ path: OUT + '/iphone-message.png' }); await np.click('[data-ms=close]');
    if (nerrs.length) fail('iPhone page errors: ' + nerrs.join(' | ')); console.log('iPhone storage + read trouble: done');
    await ip.close();
    // --- an older iPhone (iOS 13 to 14.4): Web Audio only as webkit*, decodeAudioData with callbacks only, no Blob.arrayBuffer
    const old = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0.3 Mobile/15E148 Safari/604.1' }), op = await old.newPage(), oerrs = [];
    op.on('pageerror', e => oerrs.push(e.message));
    await op.addInitScript(() => {
      const mk = C => { const W = function (...a) { return new C(...a); }; W.prototype = C.prototype; return W; };
      for (const C of [window.OfflineAudioContext, window.AudioContext]) {
        const orig = C.prototype.decodeAudioData;
        C.prototype.decodeAudioData = function (buf, ok, bad) { orig.call(this, buf).then(x => ok && ok(x), e => bad && bad(e)); return undefined; };
      }
      const sr0 = OfflineAudioContext.prototype.startRendering; // result only through a "complete" event
      OfflineAudioContext.prototype.startRendering = function () { sr0.call(this).then(b => { const e = new Event('complete'); e.renderedBuffer = b; this.dispatchEvent(e); }); return undefined; };
      const AB = window.AudioBuffer, NoAB = function () { throw new TypeError('Illegal constructor'); }; NoAB.prototype = AB.prototype; window.AudioBuffer = NoAB;
      window.webkitOfflineAudioContext = mk(window.OfflineAudioContext); window.webkitAudioContext = mk(window.AudioContext);
      delete window.OfflineAudioContext; delete window.AudioContext; delete Blob.prototype.arrayBuffer;
    });
    await op.goto('http://localhost:8098/index.html'); await op.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
    if (await op.evaluate(() => typeof Blob.prototype.arrayBuffer !== 'function' || typeof OfflineAudioContext !== 'function')) fail('older-iPhone fill-ins missing');
    await op.evaluate(() => TripEdit.A.studio()); await op.evaluate(() => { if (!document.querySelector('#vopts select')) TripEdit.A.vqOpen({ k: 'all' }); }); await op.waitForSelector('select[data-k=music]'); await op.locator('select[data-k=music]').selectOption('own'); await op.waitForSelector('#msPick', { state: 'attached' });
    await op.setInputFiles('#msPick', '/tmp/msfx/song.wav');
    await op.waitForFunction(() => TripEdit.V.music && TripEdit.V.opt.music === 'own', null, { timeout: 20000 }).catch(() => fail('older iPhone: song not used'));
    console.log('older iPhone song:', await op.evaluate(() => TripEdit.V.music && Math.round(TripEdit.V.music.bpm) + ' BPM'));
    await op.locator('select[data-k=music]').selectOption('newsong'); await op.waitForSelector('#msVid', { state: 'attached' });
    await op.setInputFiles('#msVid', '/tmp/msfx/IMG_0042.mp4');
    await op.waitForFunction(() => /IMG 0042/.test(TripEdit.V.music?.name || ''), null, { timeout: 20000 }).catch(() => fail('older iPhone: video sound not used'));
    // a 5-minute song: on iPhone only the first 4 minutes are kept in memory
    await op.locator('select[data-k=music]').selectOption('newsong'); await op.waitForSelector('#msPick', { state: 'attached' });
    await op.setInputFiles('#msPick', '/tmp/msfx/long.mp3');
    await op.waitForFunction(() => /long/.test(TripEdit.V.music?.name || ''), null, { timeout: 30000 }).catch(() => fail('older iPhone: long song not used'));
    const ld = await op.evaluate(() => TripEdit.V.music?.buf.duration); console.log('older iPhone long song kept:', ld && ld.toFixed(1) + 's');
    if (!(ld > 239 && ld < 241)) fail('long song not cut to 4 minutes on iPhone');
    // make a reel with the song and mix its sound: the mix must finish (it never did with event-only rendering)
    const clips = ['broll1.webm', 'broll2.webm', 'photo1.jpg'].map(f => path.join(process.env.CLIPS || '/home/user/vtest', f)).filter(f => fs.existsSync(f));
    if (clips.length) {
      await op.setInputFiles('#vpick', clips); await op.waitForFunction(n => TripEdit.V.clips.filter(c => c.status === 'done').length === n, clips.length, { timeout: 60000 });
      await op.evaluate(() => TripEdit.A.closeSheet()); await op.click('#vMakeBtn'); await op.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 });
      const mix = await op.evaluate(async () => { const b = await Promise.race([TripEdit.vMixAudio(TripEdit.V.plan), new Promise(r => setTimeout(() => r(null), 20000))]); return b ? { dur: +b.duration.toFixed(1), music: TripEdit.V.opt.music } : null; });
      console.log('older iPhone mix:', JSON.stringify(mix)); if (!mix || !(mix.dur > 3) || mix.music !== 'own') fail('older iPhone: reel sound mix did not finish');
    } else console.log('skip: older iPhone reel (no clips; run test/make_clips.sh)');
    if (oerrs.length) fail('older iPhone page errors: ' + oerrs.join(' | '));
    await old.close();
  } catch (e) { fail(e.stack); await page.screenshot({ path: OUT + '/fail.png' }); }
  await b.close(); srv.close(); if (!process.exitCode) console.log('PASS mysongs');
})();
