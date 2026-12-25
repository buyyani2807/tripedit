// Draggable trim bars: Reel Studio clip trim (filmstrip + handles), added sound trim (waveform), own song part, and the
// Trip highlights clip sheet. Needs the 8091 server (python3 -m http.server 8091 -d public), clips from test/make_clips.sh
// in CLIPS (default /home/user/vtest) and CLIPS/song.wav: 20 s at 440 Hz then 20 s at 880 Hz (ffmpeg -f lavfi -i sine=frequency=440:duration=20 -f lavfi -i sine=frequency=880:duration=20 -filter_complex "[0][1]concat=n=2:v=0:a=1" song.wav).
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const path = require('path'), DIR = process.env.CLIPS || '/home/user/vtest', OUT = process.env.OUT || '/tmp';
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|^INFO:/.test(m.text())) errs.push(m.text()); });
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; }, ok = m => console.log('ok:', m);
  await page.goto('http://localhost:8091/index.html#studio'); await page.waitForSelector('#vpick', { state: 'attached' });
  await page.evaluate(() => { localStorage.removeItem('tripedit:studio'); TripEdit.V.asr = async () => ({ chunks: [] }); TripEdit.V.opt.cap = 'off'; TripEdit.V.opt.music = 'sunny'; });
  await page.setInputFiles('#vpick', ['broll1.webm', 'broll2.webm'].map(f => path.join(DIR, f)));
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 }); await page.click('[data-act=vEdClose]'); // these checks use the classic layout; test/e2e-editor.cjs covers the full-screen editor
  const seg = i => page.evaluate(i => { const s = TripEdit.V.plan.segs[i]; return { in: +s.in.toFixed(2), dur: +s.dur.toFixed(2), total: +TripEdit.V.plan.total.toFixed(2) }; }, i);
  const drag = async (sel, dx) => { const r = await page.locator(sel).first().boundingBox(); const x = r.x + r.width / 2, y = r.y + r.height / 2; await page.mouse.move(x, y); await page.mouse.down(); for (let k = 1; k <= 8; k++) await page.mouse.move(x + dx * k / 8, y); await page.mouse.up(); await page.waitForTimeout(400); };
  // 1. clip trim: pick a video seg, open Trim, drag the end handle left, then slide the middle right
  const i = await page.evaluate(() => TripEdit.V.plan.segs.findIndex(s => TripEdit.V.clips.find(c => c.id === s.clip)?.kind === 'video'));
  await page.click(`.tlc[data-i="${i}"]`); // the trim bar shows as soon as a clip is tapped
  if (await page.waitForSelector('#vTrimBar .trbh.r', { timeout: 3000 }).catch(() => null)) ok('trim shows on tap'); else fail('trim bar not shown on tap');
  await page.waitForTimeout(1500); // filmstrip
  await page.locator('#vtl').scrollIntoViewIfNeeded(); await page.screenshot({ path: OUT + '/trim-clip.png' });
  const s0 = await seg(i); await drag('#vTrimBar .trbh.r', -40); const s1 = await seg(i);
  console.log('clip', JSON.stringify(s0), '→', JSON.stringify(s1));
  if (!(s1.dur < s0.dur - 0.2) || Math.abs(s1.in - s0.in) > 0.01) fail('end handle did not shorten the clip'); else ok('end handle trims');
  await page.waitForSelector('#vTrimBar .trbw'); await drag('#vTrimBar .trbw', 30); const s2 = await seg(i);
  console.log('slide', JSON.stringify(s2));
  if (!(s2.in > s1.in + 0.1) || Math.abs(s2.dur - s1.dur) > 0.05) fail('sliding the middle should move the start and keep the length'); else ok('middle slides');
  await drag('#vTrimBar .trbh.l', 25); const s3 = await seg(i); if (!(s3.in > s2.in + 0.1 && s3.dur < s2.dur)) fail('start handle'); else ok('start handle trims');
  // keyboard on a handle
  await page.focus('#vTrimBar .trbh.r'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(700); const s4 = await seg(i);
  if (!(Math.abs(s3.dur - s4.dur - 0.2) < 0.05)) fail('arrow keys ' + JSON.stringify(s4)); else ok('arrow keys');
  await page.click('[data-act=vUndo]'); const s5 = await seg(i); if (Math.abs(s5.dur - s3.dur) > 0.02) fail('undo after trim'); else ok('undo');
  // 2. sound trim: add the song as an audio file, cut its start
  await page.evaluate(() => { TripEdit.V.sel = -1; TripEdit.V.tlT = 0.5; }); await page.click('[data-act=vTool][data-t=voice]');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=vAudFile]').then(() => page.click('[data-ms=pick]'))]); await fc.setFiles(path.join(DIR, 'song.wav'));
  await page.waitForSelector('#vATrim .trbh.l'); await page.waitForTimeout(300); await page.screenshot({ path: OUT + '/trim-sound.png' });
  await drag('#vATrim .trbh.l', 60); await drag('#vATrim .trbh.r', -40);
  const a = await page.evaluate(() => { const a = TripEdit.V.audio[0]; return { ss: a.ss, len: a.len, full: +TripEdit.V.abuf.get(a.id).duration.toFixed(2), w: document.querySelector('.tly.aud').offsetWidth }; });
  console.log('sound', JSON.stringify(a)); if (!(a.ss > 0.5 && a.len > 0 && a.ss + a.len < a.full - 0.5)) fail('sound trim not saved'); else ok('sound trimmed');
  // the mix plays the second half (880 Hz) when the start is cut past 20 s
  await page.evaluate(() => { const a = TripEdit.V.audio[0]; a.ss = 21; a.len = 2; TripEdit.V.mix = null; TripEdit.V.mixKey = ''; TripEdit.V.opt.music = 'none'; });
  const z = await page.evaluate(async () => { const T = TripEdit, m = await T.vMixAudio(T.V.plan), d = m.getChannelData(0), sr = m.sampleRate, a = T.V.audio[0], seg = (x, y) => d.subarray(Math.floor(x * sr), Math.floor(y * sr)); let zc = 0; const s = seg(a.t0 + 0.3, a.t0 + 1.3); for (let k = 1; k < s.length; k++) if ((s[k - 1] < 0) !== (s[k] < 0)) zc++; let e = 0; for (const v of seg(a.t0 + 2.3, a.t0 + 3)) e += v * v; return { hz: Math.round(zc / 2), after: +Math.sqrt(e / (0.7 * sr)).toFixed(4) }; });
  console.log('mix', JSON.stringify(z)); if (Math.abs(z.hz - 880) > 40) fail('mix did not start inside the sound'); else ok('mix uses trimmed start'); if (z.after > 0.01) fail('mix played past the trimmed end'); else ok('mix stops at trimmed end');
  // 3. own song part
  await page.evaluate(() => { TripEdit.V.asel = null; });
  page.evaluate(() => TripEdit.A.vMySongs()); await page.waitForSelector('#msPick', { state: 'attached' }); await page.setInputFiles('#msPick', path.join(DIR, 'song.wav')); await page.waitForFunction(() => TripEdit.V.music && TripEdit.V.opt.music === 'own', null, { timeout: 20000 });
  await page.evaluate(() => TripEdit.A.vqOpen({ k: 'music' })); // on phones the song part is in the Music sheet
  await page.waitForTimeout(500);
  await page.waitForSelector('#vSongTrim .trbw'); await page.locator('#vSongTrim').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: OUT + '/trim-song.png' });
  const at0 = await page.evaluate(() => TripEdit.V.opt.songAt || 0); await drag('#vSongTrim .trbw', 40); const at1 = await page.evaluate(() => TripEdit.V.opt.songAt);
  console.log('song', at0, '→', at1); if (!(at1 > at0 + 0.3)) fail('song part did not move'); else ok('song part slides');
  // 4. Trip highlights: a clip's sheet has the same trim bar; the own song gets a part picker. Needs python3 test/make_story.py /tmp/story
  await page.evaluate(() => TripEdit.A.closeSheet());
  const fs = require('fs'), SD = '/tmp/story/mixed';
  if (fs.existsSync(SD)) {
    await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
    const files = fs.readdirSync(SD).filter(f => /\.(jpg|webm)$/.test(f)).sort().map(f => path.join(SD, f)); await page.setInputFiles('#picker', files);
    await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 90000 });
    await page.click('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
    if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
    await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
    const k = await page.evaluate(() => TripEdit.S.project.reel.segs.findIndex(s => TripEdit.itemById(s.id)?.type === 'video'));
    if (k < 0) fail('no clip in the trip reel'); else {
      const id = await page.evaluate(k => TripEdit.S.project.reel.segs[k].id, k);
      await page.evaluate(({ id, k }) => TripEdit.A.sheet({ id, seg: String(k) }), { id, k }); await page.waitForSelector('#trBar .trbh.r'); await page.waitForTimeout(1500);
      await page.locator('#trBar').scrollIntoViewIfNeeded(); await page.screenshot({ path: OUT + '/trim-trip-sheet.png' });
      const g = () => page.evaluate(({ id, k }) => { const it = TripEdit.itemById(id), s = TripEdit.S.project.reel.segs[k]; return { in: it.trim?.in, len: it.trim?.len, segIn: s.in, segDur: s.dur }; }, { id, k });
      const t0 = await g(); await drag('#trBar .trbh.r', -40); const t1 = await g(); await drag('#trBar .trbw', 30); const t2 = await g();
      console.log('trip clip', JSON.stringify(t0), JSON.stringify(t1), JSON.stringify(t2));
      if (!(t1.len > 0 && t1.segDur === t1.len && t2.in > (t1.in || 0) + 0.1 && Math.abs(t2.len - t1.len) < 0.05)) fail('trip clip trim'); else ok('trip clip trim');
      await page.evaluate(() => TripEdit.A.closeSheet());
    }
    // own song: settings.songStart moves; playback starts on a beat near it
    const buf = fs.readFileSync(path.join(DIR, 'song.wav'));
    await page.evaluate(async b64 => { const u8 = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const f = new File([u8], 'song.wav', { type: 'audio/wav' }); await TripEdit.useSong(f, null); }, buf.toString('base64'));
    await page.waitForSelector('#songTrim .trbw', { timeout: 10000 }); await page.locator('#songTrim').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: OUT + '/trim-trip-song.png' });
    await drag('#songTrim .trbw', 40); const ss = await page.evaluate(() => TripEdit.S.project.settings.songStart);
    console.log('trip song start', ss); if (!(ss > 0.3)) fail('trip song part'); else ok('trip song part slides');
  } else console.log('skip: trip part (no /tmp/story)');
  console.log(errs.length ? 'FAIL errors ' + JSON.stringify(errs) : 'ok: no errors'); if (errs.length) process.exitCode = 1; await b.close();
})();
