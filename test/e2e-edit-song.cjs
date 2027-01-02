// Video editor (plain edit) on iPhone, older iPhone, small iPhone and Android setups: a song added from Audio > Music shows on the timeline, is in the mix and can be removed;
// Audio > Sound file opens the same sheet, takes short sounds, and puts them at the white line; a file that can't be read says so.
// Needs: npm run build; python3 -m http.server 8091 -d public; clips from test/make_clips.sh in CLIPS (default /home/user/vtest);
// /tmp/msfx/song.wav (see e2e-mysongs.cjs) and: ffmpeg -f lavfi -i "sine=f=880:d=1" /tmp/msfx/ding.wav
const { chromium, devices } = require('playwright');
const path = require('path'), DIR = process.env.CLIPS || '/home/user/vtest', OUT = process.env.OUT || '/tmp';
// older iPhones: only the webkit-prefixed audio, with callbacks instead of promises
const oldAudio = () => {
  const cb = C => { const f = C.prototype.decodeAudioData; C.prototype.decodeAudioData = function (b, ok, no) { if (!ok) throw new TypeError('Not enough arguments'); f.call(this, b).then(ok, no); }; };
  cb(BaseAudioContext); window.webkitAudioContext = window.AudioContext; window.webkitOfflineAudioContext = window.OfflineAudioContext; delete window.AudioContext; delete window.OfflineAudioContext; delete Blob.prototype.arrayBuffer;
};
async function run(b, tag, device, old) {
  const fail = m => { console.log('FAIL', tag, m); process.exitCode = 1; }, ok = m => console.log('ok:', tag, m), check = (c, m, x) => c ? ok(m) : fail(`${m} ${JSON.stringify(x)}`), ios = /iPhone/.test(device);
  const ctx = await b.newContext({ ...devices[device], deviceScaleFactor: 1 }); if (old) await ctx.addInitScript(oldAudio); const page = await ctx.newPage(), errs = []; page.setDefaultTimeout(8000);
  page.on('pageerror', e => errs.push(e.message));
  try {
    await page.goto('http://localhost:8091/index.html'); await page.click('.ctile[data-act=vPlainOpen]'); if (ios) await page.click('#fmtGo'); await page.waitForTimeout(300);
    await page.setInputFiles('#vpick', path.join(DIR, 'talk1.webm')); await page.click('#vMakeBtn');
    await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 40000 });
    const pick = async f => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-ms=pick]')]); await fc.setFiles(f); };
    const st = () => page.evaluate(() => ({ music: TripEdit.V.opt.music, audio: TripEdit.V.audio.map(a => [a.kind, a.name, a.t0]), lane: document.querySelector('.tly.mus')?.textContent || '', prompt: !!document.querySelector('.vedaddsnd') }));
    const level = () => page.evaluate(async () => { const a = (await TripEdit.vMixAudio(TripEdit.V.plan)).getChannelData(0); let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); });
    const l0 = await level();
    // Audio > Music > song from the phone
    await page.click('.vedbar [data-act=vEdBar][data-b=audio]'); await page.click('.vedbar [data-t=music]'); await page.click('.vsheet [data-act=vMySongs]'); await pick('/tmp/msfx/song.wav');
    await page.waitForSelector('.tly.mus', { state: 'attached' }); await page.waitForTimeout(600); await page.click('.vsok'); let s = await st(); await page.screenshot({ path: `${OUT}/edit-song-${tag}-lane.png` });
    check(s.music === 'own' && /song/.test(s.lane) && !s.prompt, 'the added song shows on the timeline', s);
    const l1 = await level(); check(l1 > l0 * 1.05, 'the song is in the sound mix', [l0, l1]);
    // tap the song, remove it
    await page.click('.tly.mus'); await page.click('[data-act=vMusOff]'); await page.waitForFunction(() => !document.querySelector('.tly.mus')); await page.waitForTimeout(500); await page.click('.vsok'); s = await st();
    check(s.music === 'none' && s.prompt, 'tapping it opens Music, and Remove music takes it out', s);
    // Audio > Sound file
    if (!await page.$('.vedbar [data-act=vAudFile]')) await page.click('.vedaddsnd');
    await page.click('.vedbar [data-act=vAudFile]'); await page.waitForSelector('#msPick', { state: 'attached' });
    const acc = await page.getAttribute('#msPick', 'accept'); check((ios ? !/audio\/\*|video/.test(acc) : /audio\/\*/.test(acc)) && /\.mp3/.test(acc), 'the picker asks for songs the way this phone understands', acc);
    await page.screenshot({ path: `${OUT}/edit-song-${tag}-sheet.png` });
    await pick({ name: 'bad.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not a song') }); await page.waitForSelector('#msErr:not([hidden])'); ok('unreadable file: ' + await page.textContent('#msErr'));
    await pick('/tmp/msfx/ding.wav'); await page.waitForFunction(() => TripEdit.V.audio.length === 1); s = await st();
    check(s.audio[0][0] === 'file' && s.audio[0][1] === 'ding', 'a 1 second sound file lands on the timeline', s);
    // a song used before is one tap away here too
    await page.click('.vsok'); if (!await page.$('.vedbar [data-act=vAudFile]')) await page.click('.vedbar [data-b=audio]');
    await page.click('.vedbar [data-act=vAudFile]'); await page.click('[data-ms=use]'); await page.waitForFunction(() => TripEdit.V.audio.length === 2); ok('a song from "Songs you added" can be placed as a sound');
    errs.length ? fail('page errors ' + errs.join(' | ')) : ok('no page errors');
  } catch (e) { fail(String(e).slice(0, 400)); await page.screenshot({ path: `${OUT}/edit-song-${tag}-fail.png` }); }
  await ctx.close();
}
(async () => {
  const b = await chromium.launch(), all = [['iphone', 'iPhone 13'], ['old-iphone', 'iPhone 8', true], ['small-iphone', 'iPhone SE'], ['android', 'Pixel 7'], ['old-android', 'Galaxy S5']];
  for (const [t, d, o] of all) if (!process.env.ONLY || process.env.ONLY === t) await run(b, t, d, o);
  await b.close();
})();
