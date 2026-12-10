// Reel Studio voiceover (fake mic), sound effects and picture-in-picture: add, mix, undo, export. Needs the 8091 server and clips.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const path = require('path'), OUT = process.env.OUT || '/tmp', DIR = '/home/user/vtest';
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] }); const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
  await page.goto('http://localhost:8091/index.html#studio'); await page.waitForSelector('#vpick', { state: 'attached' });
  await page.evaluate(() => { localStorage.removeItem('tripedit:studio'); TripEdit.V.asr = async () => ({ chunks: [] }); TripEdit.V.opt.cap = 'off'; TripEdit.V.opt.music = 'sunny'; });
  await page.setInputFiles('#vpick', ['broll1.webm', 'broll2.webm'].map(f => path.join(DIR, f)));
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 });
  // sound effect at 2s
  await page.evaluate(() => { TripEdit.V.tlT = 2; }); await page.click('[data-act=vTool][data-t=sfx]'); await page.click('[data-act=vAddSfx][data-v=whoosh]'); await page.waitForTimeout(300);
  // PiP
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=vAddPip]')]); await fc.setFiles(path.join(DIR, 'talk2.webm')); await page.waitForTimeout(800);
  await page.click('[data-act=vLSet][data-k=shape][data-v=circle]');
  // voiceover from 4s, stop after 2.5s
  await page.evaluate(() => { TripEdit.V.lsel = null; TripEdit.V.tlT = 4; }); await page.click('[data-act=vTool][data-t=voice]');
  await page.click('[data-act=vRec]'); await page.waitForTimeout(5000); await page.click('[data-act=vRec]');
  await page.waitForFunction(() => !TripEdit.V.recording && TripEdit.V.audio.some(a => a.kind === 'voice'), null, { timeout: 15000 }).catch(async () => fail('no voiceover added: ' + await page.evaluate(() => document.querySelector('#toast').textContent + ' rec=' + !!TripEdit.V.recording)));
  const st = await page.evaluate(() => ({ audio: TripEdit.V.audio.map(a => [a.kind, a.name, +a.t0.toFixed(2), +TripEdit.V.abuf.get(a.id).duration.toFixed(2)]), layers: TripEdit.V.layers.map(l => [l.kind, l.shape, +l.t0.toFixed(2), +l.t1.toFixed(2)]) }));
  console.log(JSON.stringify(st));
  if (st.audio.length !== 2 || st.layers.length !== 1) fail('expected 2 audio + 1 pip');
  // mix: energy around the sfx and the voiceover is there
  const lv = await page.evaluate(async () => { const T = TripEdit, b = await T.vMixAudio(T.V.plan), a = b.getChannelData(0), sr = b.sampleRate, rms = (x, y) => { let s = 0, n = 0; for (let i = Math.floor(x * sr); i < Math.min(a.length, y * sr); i++) { s += a[i] * a[i]; n++; } return +Math.sqrt(s / n).toFixed(4); }; return { total: +b.duration.toFixed(2), sfx: rms(2.2, 2.7), voice: rms(4.2, 6), before: rms(0.5, 1.8) }; });
  console.log('mix', JSON.stringify(lv));
  await page.waitForTimeout(500); await page.evaluate(() => { const L = TripEdit.V.layers[0]; TripEdit.V.tlT = L.t0 + 0.8; TripEdit.V.poster?.frame(TripEdit.V.tlT, false); document.querySelector('#vpv').scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(1500);
  await page.evaluate(() => TripEdit.V.poster?.frame(TripEdit.V.tlT, false)); await page.screenshot({ path: OUT + '/pip.png' });
  await page.click('[data-act=vUndo]'); const n = await page.evaluate(() => TripEdit.V.audio.length); console.log('undo audio', n); if (n !== 1) fail('undo voiceover');
  const ex = await page.evaluate(async () => { await TripEdit.A.vExport(); return TripEdit.V.out ? TripEdit.V.out.name : null; });
  console.log(ex ? 'ok: export ' + ex : 'FAIL export');
  console.log(errs.length ? 'FAIL errors ' + JSON.stringify(errs) : 'ok: no errors'); await b.close();
})();
