// The iPhone export path: picture and sound encoded with WebCodecs and put in an MP4 (startRec in core.js), not MediaRecorder.
// Forces that path in Chromium (window.TripEditWC = true; Chromium here has no AAC encoder, so the sound is Opus) and checks
// that a landscape Trip highlights export and a Reel Studio export have picture all the way to the end, and sound.
// Needs the 8091 server (python3 -m http.server 8091 -d public), fixtures python3 test/make_story.py /tmp/story and
// test/make_clips.sh (/home/user/vtest), and ffprobe.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DIR = process.env.STORY || '/tmp/story', CLIPS = process.env.CLIPS || '/home/user/vtest', URL = 'http://localhost:8091/index.html', OUT = process.env.OUT || '/tmp/wc-out';
const fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
const probe = f => {
  const pk = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'packet=codec_type,pts_time', '-of', 'csv=p=0', f]).toString().trim().split('\n').map(l => l.split(','));
  const last = k => Math.max(...pk.filter(p => p[0] === k).map(p => +p[1]));
  const wh = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f]).toString().trim();
  return { wh, v: last('video'), a: last('audio'), vn: pk.filter(p => p[0] === 'video').length };
};
// mean loudness of the middle of the file (dB); silence is about -91
const loudOf = f => { const r = require('child_process').spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-ss', '4', '-t', '6', '-i', f, '-vn', '-af', 'volumedetect', '-f', 'null', '-']); const m = /mean_volume: (-?[\d.]+)/.exec(r.stderr.toString()); return m ? +m[1] : -99; };
const save = (name, b64) => { const f = path.join(OUT, name); fs.writeFileSync(f, Buffer.from(b64, 'base64')); return f; };
const toB64 = `async b => { const u8 = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); }`;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errs = [], page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/WebCodecs recording unavailable/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  await page.evaluate(() => { window.TripEditWC = true; });
  // 1. Trip highlights, landscape, photos only, 30 s (the iPhone reel froze at 10 s)
  await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
  const files = fs.readdirSync(path.join(DIR, 'mountain')).filter(f => /\.jpg$/.test(f)).sort().map(f => path.join(DIR, 'mountain', f));
  await page.setInputFiles('#picker', files);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 90000 });
  await page.click('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
  if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
  await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
  const trip = await page.evaluate(async f => {
    const P = TripEdit.S.project, c = document.createElement('canvas'); c.width = 1280; c.height = 720; P.settings.sound = 'music';
    const pl = new TripEdit.ReelPlayer(c, P, { maxLen: 16, vbr: 4e6 }); const blob = await pl.play({ record: true });
    return { total: pl.total, type: blob.type, b64: await (eval(f))(blob) };
  }, toB64);
  const ft = save('trip-landscape.mp4', trip.b64), pt = probe(ft); console.log('trip', trip.total.toFixed(2), trip.type, JSON.stringify(pt));
  if (pt.wh !== '1280,720') fail('trip size ' + pt.wh);
  if (pt.v < trip.total - 0.5) fail(`trip picture stops at ${pt.v}s of ${trip.total}`); else console.log('ok: trip picture to the end');
  if (!(pt.a > trip.total - 1) || loudOf(ft) < -50) fail('trip sound missing, short or silent'); else console.log('ok: trip sound', loudOf(ft), 'dB');
  if (pt.vn < trip.total * 20) fail('trip too few frames ' + pt.vn); else console.log('ok: trip frame count', pt.vn);
  // 2. Reel Studio montage export (vertical 1080x1920)
  await page.goto('about:blank'); await page.goto(URL + '#studio'); await page.waitForSelector('#vpick', { state: 'attached' });
  await page.evaluate(() => { window.TripEditWC = true; TripEdit.V.asr = async () => ({ chunks: [] }); TripEdit.V.opt.preset = 'reels'; });
  await page.setInputFiles('#vpick', fs.readdirSync(CLIPS).filter(f => /\.(webm|jpg)$/.test(f)).map(f => path.join(CLIPS, f)));
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 });
  const st = await page.evaluate(async f => { await TripEdit.A.vExport(); const b = TripEdit.V.out?.blob; return b ? { total: TripEdit.V.plan.total, type: b.type, b64: await (eval(f))(b) } : null; }, toB64);
  if (!st) fail('no studio export'); else {
    const fs2 = save('studio.mp4', st.b64), ps = probe(fs2); console.log('studio', st.total.toFixed(2), st.type, JSON.stringify(ps));
    if (ps.wh !== '1080,1920') fail('studio size ' + ps.wh);
    if (ps.v < st.total - 0.5) fail(`studio picture stops at ${ps.v}s of ${st.total}`); else console.log('ok: studio picture to the end');
    if (!(ps.a > st.total - 1) || loudOf(fs2) < -50) fail('studio sound missing, short or silent'); else console.log('ok: studio sound', loudOf(fs2), 'dB');
  }
  if (errs.length) fail('page errors: ' + errs.join(' | '));
  await b.close();
})();
