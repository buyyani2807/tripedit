// Plain edit (full video, not a reel): Home's "Edit a video" opens the Studio in plain mode; the whole video goes into the
// editor at full length with its own sound and its own shape; split + delete work; the export is the edited length;
// Reel Studio (a separate tool) makes a short reel from the same clips, and the Studio tab opens in reel mode.
// Needs the 8091 server (python3 -m http.server 8091 -d public), clips from test/make_clips.sh in CLIPS (default /home/user/vtest),
// plus long.webm there: ffmpeg -f lavfi -i "testsrc2=s=360x640:d=70" -f lavfi -i "sine=f=330:d=70:sample_rate=48000" -c:v libvpx-vp9 -deadline realtime -b:v 300k -c:a libopus -shortest long.webm; touch -d '2026-12-01 09:00' long.webm
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const path = require('path'), fs = require('fs'), DIR = process.env.CLIPS || '/home/user/vtest', OUT = process.env.OUT || '/tmp';
const fail = m => { console.log('FAIL', m); process.exitCode = 1; }, ok = m => console.log('ok:', m);
async function run(b, W, H, tag) {
  const page = await b.newPage({ viewport: { width: W, height: H }, hasTouch: W < 900 }); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|^INFO:/.test(m.text())) errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html'); await page.evaluate(() => localStorage.removeItem('tripedit:studio')); await page.reload();
  // 1. Home tile opens the Studio in plain mode with the file picker
  await page.waitForSelector('.ctile[data-act=vPlainOpen]');
  const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.click('.ctile[data-act=vPlainOpen]')]);
  const mode = await page.evaluate(() => ({ style: TripEdit.V.opt.style, btn: document.querySelector('#vMakeBtn')?.textContent, hidden: getComputedStyle(document.querySelector('#vstyles')).display }));
  if (mode.style !== 'plain' || mode.btn !== 'Open in editor' || mode.hidden !== 'none') fail(`${tag} plain mode ${JSON.stringify(mode)}`); else ok(`${tag} Home tile opens plain mode + picker`);
  await page.screenshot({ path: `${OUT}/plain-${tag}-0.png` });
  await fc.setFiles([path.join(DIR, 'long.webm'), path.join(DIR, 'talk1.webm')]);
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 }); await page.waitForTimeout(800);
  // 2. full length, in order, own sound, upright shape, editor open
  const p = await page.evaluate(() => { const V = TripEdit.V; return { total: V.plan.total, segs: V.plan.segs.map(s => [V.clips.find(c => c.id === s.clip).name, s.in, +s.dur.toFixed(2), s.vol]), preset: V.opt.preset, ed: document.body.classList.contains('ved'), music: V.opt.music, cap: V.opt.cap, layers: V.layers.length, hook: V.opt.hook }; });
  if (Math.abs(p.total - 87) > 0.6 || p.segs.length !== 2 || p.segs[0][0] !== 'long.webm' || p.segs[0][1] !== 0 || p.segs.some(s => s[3] !== 1)) fail(`${tag} plan ${JSON.stringify(p)}`); else ok(`${tag} whole videos kept: ${p.total.toFixed(1)}s, ${JSON.stringify(p.segs)}`);
  if (p.preset !== 'reels' || !p.ed || p.music !== 'none' || p.cap !== 'off' || p.layers || p.hook) fail(`${tag} setup ${JSON.stringify(p)}`); else ok(`${tag} upright shape, editor open, no music/captions/text added`);
  const tlw = await page.evaluate(() => document.querySelector('#tlS')?.scrollWidth || 0);
  if (tlw > 10000) fail(`${tag} timeline too wide ${tlw}`); else ok(`${tag} timeline ${tlw}px wide for ${p.total.toFixed(0)}s`);
  const lab = await page.$$eval('.vedbar button', b => b.map(x => x.textContent.trim())); if (!lab.includes('More')) fail(`${tag} tool row ${lab}`);
  await page.screenshot({ path: `${OUT}/plain-${tag}-1.png` });
  // 3. the video's own sound is in the mix, not turned up
  const peak = await page.evaluate(async () => { const m = await TripEdit.vMixAudio(TripEdit.V.plan); const a = m.getChannelData(0); let pk = 0; for (let i = 0; i < a.length; i += 7) pk = Math.max(pk, Math.abs(a[i])); return pk; });
  if (!(peak > 0.05 && peak <= 0.94)) fail(`${tag} sound peak ${peak}`); else ok(`${tag} original sound in the mix (peak ${peak.toFixed(2)})`);
  // 4. split at 10 s and delete the first part; then cut down to a 4 s piece for a quick export
  await page.evaluate(() => { TripEdit.V.tlT = 10; }); await page.click('.tlc[data-i="0"]'); await page.evaluate(() => { TripEdit.V.tlT = 10; });
  await page.click('.vedbar [data-act=vSplit]'); await page.evaluate(() => { TripEdit.V.sel = 0; }); await page.click('.tlc[data-i="0"]').catch(() => { });
  await page.evaluate(() => { TripEdit.V.sel = 0; }); await page.evaluate(() => TripEdit.A.vDelSeg());
  const t2 = await page.evaluate(() => ({ total: TripEdit.V.plan.total, in0: TripEdit.V.plan.segs[0].in }));
  if (Math.abs(t2.total - 77) > 0.6 || Math.abs(t2.in0 - 10) > 0.1) fail(`${tag} split/delete ${JSON.stringify(t2)}`); else ok(`${tag} split + delete: ${t2.total.toFixed(1)}s, starts at 10s of the video`);
  if (W < 900) { // export once (phone run): keep 4 s
    await page.evaluate(() => { const V = TripEdit.V; V.plan.segs = [V.plan.segs[0]]; V.plan.segs[0].dur = 4; TripEdit.vFlatten(V.plan); V.mix = null; V.mixKey = ''; });
    await page.click('#vExpOpen'); await page.waitForSelector('#vExpBtn');
    const eh = await page.$eval('.vsheet', e => e.textContent); if (!/Export video/.test(eh) || !/full length/.test(eh)) fail(`export panel text ${eh.slice(0, 200)}`); else ok('export panel says Export video, full length');
    await page.click('#vExpBtn'); await page.waitForFunction(() => TripEdit.V.out && !TripEdit.V.busy, null, { timeout: 60000 });
    const out = await page.evaluate(async () => { const o = TripEdit.V.out; const u8 = new Uint8Array(await o.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return { name: o.name, b64: btoa(s) }; });
    const f = `${OUT}/plain-export.${out.name.split('.').pop()}`; fs.writeFileSync(f, Buffer.from(out.b64, 'base64')); ok(`exported ${out.name} -> ${f}`);
    await page.click('[data-act=vSheetDone]').catch(() => { });
  }
  // 5. the Studio tab (Reel Studio, a separate tool): same clips, Make my reel gives a short auto-edited reel again
  await page.evaluate(() => { TripEdit.V.asr = async () => ({ chunks: [] }); }); // no captions model download in the test
  await page.click('[data-act=vEdClose]'); if (await page.$('#vmode')) fail(`${tag} the reel/full-video switch is still on the page`); await page.evaluate(() => TripEdit.A.studio()); if (await page.evaluate(() => !!TripEdit.V.plan)) fail(`${tag} plain edit carried into Reel Studio`); await page.click('#vMakeBtn');
  await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy && !TripEdit.V.plan.plain, null, { timeout: 60000 }).catch(() => { });
  const r = await page.evaluate(() => ({ plain: !!TripEdit.V.plan?.plain, total: TripEdit.V.plan?.total, style: TripEdit.V.opt.style, preset: TripEdit.V.opt.preset, vis: getComputedStyle(document.querySelector('#vstyles')).display }));
  if (r.plain || r.style === 'plain' || r.total > 61 || r.vis === 'none') fail(`${tag} back to reel ${JSON.stringify(r)}`); else ok(`${tag} Make a reel again: ${r.total.toFixed(1)}s ${r.style}`);
  // 6. a new visit: the Studio tab opens in reel mode even if plain was last used
  await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('tripedit:studio')); o.style = 'plain'; localStorage.setItem('tripedit:studio', JSON.stringify(o)); });
  await page.goto('http://localhost:8091/index.html'); await page.waitForSelector('.tabbar, .ctile'); await page.evaluate(() => TripEdit.A.studio());
  const st = await page.evaluate(() => ({ style: TripEdit.V.opt.style, btn: document.querySelector('#vMakeBtn')?.textContent }));
  if (st.style === 'plain' || st.btn !== 'Make my reel') fail(`${tag} studio tab ${JSON.stringify(st)}`); else ok(`${tag} Studio tab opens in reel mode`);
  if (errs.length) fail(`${tag} errors: ${errs.join(' | ')}`); await page.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  await run(b, 390, 844, 'phone'); await run(b, 1366, 860, 'desktop'); await b.close();
})();
