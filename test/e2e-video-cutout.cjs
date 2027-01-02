// Video editor: cutting people out of a moving video. New backgrounds, text behind the person, a video overlay with only its person,
// unfinished edits, and the exported file. Needs the 8091 server for public/ and two clips in DIR (default /tmp/vt):
//   person.webm: one person on a plain wall, e.g. head-pose-face-detection-female.mp4 from github.com/intel-iot-devkit/sample-videos
//     ffmpeg -ss 6 -t 3 -i head-pose-face-detection-female.mp4 -vf scale=1280:-2 -r 30 -an -c:v libvpx-vp9 -deadline realtime -cpu-used 8 -b:v 3M person.webm
//   scene.webm: an empty room, from people-detection.mp4 in the same place: ffmpeg -ss 13 -t 1.4 -i people-detection.mp4 -vf "scale=1280:-2,setpts=2*PTS" -r 30 (and the rest as above)
// PART=back|behind|overlay|empty|export runs one part (independent, so they can run side by side). CLIP=other.webm for a look at another clip.
const { chromium } = require('/opt/node-tools/node_modules/playwright'), fs = require('fs'), { execFileSync } = require('child_process');
const DIR = process.env.DIR_ || '/tmp/vt', OUT = process.env.OUT || '/tmp', PART = process.env.PART, CLIP = process.env.CLIP || `${DIR}/person.webm`;
const check = (ok, m) => { console.log(ok ? 'ok:' : 'FAIL', m); if (!ok) process.exitCode = 1; };
async function open(b, clip = CLIP) {
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }); page.setDefaultTimeout(30000); page.on('pageerror', e => check(false, 'page error ' + e.message)); page.on('console', m => { if (/^people/.test(m.text())) check(false, m.text()); });
  await page.goto('http://localhost:8091/index.html'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.ctile[data-act=vPlainOpen]')]); await fc.setFiles([clip]);
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 }); await page.waitForTimeout(700); await page.click('.tlc[data-i="0"]'); await page.waitForTimeout(300); return page;
}
const done = page => page.waitForFunction(() => !TripEdit.PSN.run && !TripEdit.vPsnNeed().length, null, { timeout: 150000 });
// the picture at time t, as one 90-wide row-by-row list of colours
const shot = (page, t, save) => page.evaluate(async ([t, save]) => {
  const { V, VlogPlayer } = TripEdit, src = document.querySelector('#vpv'), c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const keep = V.lsel; V.lsel = null;
  const p = new VlogPlayer(c, V.plan, V.cap, null, {}), i = p.shotAt(t), sh = p.shots[i]; await p.load(i); const v = p.ready.get(i).v; if (v) { v.currentTime = sh.in + t - sh.start; await new Promise(r => v.addEventListener('seeked', r, { once: true })); }
  p.frame(t, false); if (V.layers.some(L => L.kind === 'pip')) { await new Promise(r => setTimeout(r, 900)); p.frame(t, false); }
  const q = document.createElement('canvas'); q.width = 90; q.height = Math.round(90 * c.height / c.width); q.getContext('2d').drawImage(c, 0, 0, q.width, q.height); const d = [...q.getContext('2d').getImageData(0, 0, q.width, q.height).data]; V.lsel = keep; const url = save ? c.toDataURL('image/jpeg', 0.9) : ''; p.cleanup(); return { w: q.width, h: q.height, d, url };
}, [t, save]).then(r => { if (save) fs.writeFileSync(`${OUT}/${save}.jpg`, Buffer.from(r.url.split(',')[1], 'base64')); return r; });
const px = (s, x, y) => { const i = (Math.floor(y * s.h) * s.w + Math.floor(x * s.w)) * 4; return s.d.slice(i, i + 3); }, far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const parts = {
  async back(b) {
    const page = await open(b), t = 1.5, was = await shot(page, t, 'cut-0'); await page.click('.vedbar [data-t=cut]'); const t0 = Date.now(); await page.click('[data-act=vCbg][data-v="#2fe0c2"]'); await page.waitForTimeout(1200); await page.screenshot({ path: `${OUT}/cut-panel.png` }); await done(page);
    const n = await page.evaluate(() => { const r = TripEdit.V.clips[0].psn; return { n: r.n, bytes: TripEdit.psnBlob(r).size, seen: r.hit > 80 }; }); console.log(`   ${n.n} pictures in ${((Date.now() - t0) / 1000).toFixed(0)} s, ${(n.bytes / 1e6).toFixed(2)} MB`);
    const s = await shot(page, t, 'cut-colour'), col = [47, 224, 194]; let same = 0, back = 0, N = s.w * s.h; for (let i = 0; i < s.d.length; i += 4) { const p = s.d.slice(i, i + 3); if (far(p, col) < 12) back++; else if (far(p, was.d.slice(i, i + 3)) < 14) same++; }
    check(n.seen && back > N * 0.2 && same > N * 0.15 && back + same > N * 0.9, `colour behind: ${(back / N * 100).toFixed(0)}% new background, ${(same / N * 100).toFixed(0)}% person untouched`); check(far(px(s, 0.5, 0.05), col) < 12 || !!process.env.CLIP, 'the wall above the head is the new colour');
    for (const k of ['blur', 'bw', 'dark', 'grad']) { await page.click(`[data-act=vCbg][data-v=${k}]`); const q = await shot(page, t, 'cut-' + k); let kept = 0, all = 0; for (let i = 0; i < s.d.length; i += 4) if (far(s.d.slice(i, i + 3), was.d.slice(i, i + 3)) < 6) { all++; if (far(q.d.slice(i, i + 3), was.d.slice(i, i + 3)) < 14) kept++; } check(kept > all * 0.96, `${k}: person kept (${(kept / all * 100).toFixed(0)}%)`); }
    check(await page.evaluate(() => !TripEdit.PSN.run), 'another background needs no second look at the clip'); await page.waitForTimeout(3500);
    await page.reload(); await page.click('#vdrafts [data-act=vdOpen]'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy); check(await page.evaluate(() => TripEdit.V.plan.segs[0].cbg === 'grad' && !TripEdit.vPsnNeed().length && !TripEdit.PSN.run), 'kept with the unfinished edit');
    const r = await shot(page, t); const q = await page.evaluate(() => { TripEdit.A.vSel({ i: 0 }); TripEdit.A.vTool({ t: 'cut' }); TripEdit.A.vCbg({ v: 'off' }); }); const o = await shot(page, t); let bad = 0; for (let i = 0; i < o.d.length; i += 4) if (far(o.d.slice(i, i + 3), was.d.slice(i, i + 3)) > 14) bad++; check(bad < N * 0.01 && far(px(r, 0.5, 0.05), px(o, 0.5, 0.05)) > 20, 'Off gives the clip back'); await page.close();
  },
  async behind(b) {
    const page = await open(b); await page.click('[data-act=vEdBack]'); await page.click('[data-act=vEdBar][data-b=text]'); await page.evaluate(() => { TripEdit.V.tlT = 1; }); await page.click('[data-act=vAddBeh]'); await page.fill('.dlg input, dialog input, [role=dialog] input', 'GOA'); await page.keyboard.press('Enter'); await page.waitForTimeout(800); await done(page);
    await page.evaluate(() => { const L = TripEdit.V.layers[0]; L.style = 'none'; L.color = '#ffe14d'; L.size = 2.5; L.x = 0.46; L.y = 0.5; L.t0 = 0.5; L.t1 = 2.5; }); await page.evaluate(() => TripEdit.vPsnRun()); await done(page); const ks = await page.evaluate(() => TripEdit.V.clips[0].psn.n); await page.screenshot({ path: `${OUT}/cut-layer.png` });
    const yellow = s => { let n = 0; for (let i = 0; i < s.d.length; i += 4) if (far(s.d.slice(i, i + 3), [255, 225, 77]) < 40) n++; return n; }, B = await shot(page, 1.6, 'cut-behind'); await page.evaluate(() => { delete TripEdit.V.layers[0].beh; }); const F = await shot(page, 1.6, 'cut-infront'); check(yellow(B) > 20 && yellow(B) < yellow(F) * 0.9, `words partly hidden by the person: ${yellow(B)} of ${yellow(F)} points show`); check(ks < 85, `only the part with the words was looked at (${ks} pictures)`);
    // zoomed, turned, cropped, steadied, and in the middle of a transition: the person still covers the words, in the right place
    await page.evaluate(() => { const { V, A } = TripEdit; V.layers[0].beh = 1; V.layers[0].x = 0.62; V.layers[0].y = 0.62; V.layers[0].t0 = 0; V.layers[0].t1 = 3; V.sel = 0; V.plan.segs[0].kf = 'in'; V.plan.segs[0].crop = { a: 8, fh: true, z: 1.2 }; V.tlT = 1.4; A.vSplit(); V.plan.segs[1].tr = 'slide'; return TripEdit.vPsnRun(); }); await done(page);
    const T = await shot(page, 1.0, 'cut-turned'); await page.evaluate(() => { delete TripEdit.V.layers[0].beh; }); const T2 = await shot(page, 1.0); check(yellow(T) > 5 && yellow(T) < yellow(T2) * 0.9, `turned and zoomed: ${yellow(T)} of ${yellow(T2)}`); await page.close();
  },
  async overlay(b) {
    const page = await open(b, `${DIR}/scene.webm`); await page.click('[data-act=vEdBack]'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.vedbar [data-act=vAddPip]')]); await fc.setFiles([CLIP]); await page.waitForSelector('[data-chg=vLPsn][data-k=cutp]');
    await page.evaluate(() => { const L = TripEdit.V.layers[0]; L.size = 2; L.x = 0.5; L.y = 0.6; L.t0 = 0; }); await page.check('[data-chg=vLPsn][data-k=cutp]'); await page.waitForTimeout(500); await done(page); await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/cut-overlay.png` });
    const on = await shot(page, 1.5, 'cut-overlay-on'); await page.evaluate(() => { TripEdit.V.layers[0].op = 0; }); const none = await shot(page, 1.5); const chg = (x, y) => far(px(on, x, y), px(none, x, y)); let most = 0; for (let x = 0.25; x < 0.75; x += 0.05) most = Math.max(most, chg(x, 0.62)); check(most > 40, 'the person is on top of the other video'); check(chg(0.16, 0.5) < 12 && chg(0.86, 0.5) < 12, 'the wall around the person is gone'); await page.close();
  },
  async empty(b) {
    const page = await open(b, `${DIR}/scene.webm`), was = await shot(page, 1); await page.click('.vedbar [data-t=cut]'); await page.click('[data-act=vCbg][data-v=bw]'); await page.waitForTimeout(300); await page.click('[data-act=vCbg][data-v=off]'); await page.waitForFunction(() => !TripEdit.PSN.run); const part = await page.evaluate(() => TripEdit.V.clips[0].psn?.n || 0); check(part < 60, `switched off: it stops (${part} pictures done)`);
    await page.click('[data-act=vCbg][data-v=bw]'); await done(page); console.log('   hits', await page.evaluate(() => [TripEdit.V.clips[0].psn.hit, TripEdit.V.clips[0].psn.n])); check(/No people/.test(await page.textContent('#vPsnTxt')), await page.textContent('#vPsnTxt')); const s = await shot(page, 1, 'cut-empty'); let bad = 0; for (let i = 0; i < s.d.length; i += 4) if (far(s.d.slice(i, i + 3), was.d.slice(i, i + 3)) > 14) bad++; check(bad < s.w * s.h * 0.02, 'a clip with nobody in it is left as it is'); await page.close();
  },
  async export(b) {
    for (const wc of process.env.WC ? [process.env.WC === "1"] : [true, false]) {
      const page = await open(b); await page.evaluate(wc => { window.TripEditWC = wc; const { V, A } = TripEdit; V.sel = 0; A.vCbg({ v: '#2fe0c2' }); A.vExport(); }, wc); // straight to export: it waits for the cutout
      await page.waitForFunction(() => TripEdit.V.out && !TripEdit.V.busy, null, { timeout: 200000 }); const d = await page.evaluate(async () => { const r = new FileReader(); r.readAsDataURL(TripEdit.V.out.blob); await new Promise(f => r.onload = f); return r.result.split(',').pop(); }), f = `${OUT}/cut-export-${wc ? 'wc' : 'mr'}.${wc ? 'mp4' : 'webm'}`; fs.writeFileSync(f, Buffer.from(d, 'base64'));
      const w = 54, h = 96, raw = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `scale=${w}:${h}`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1e9 }), n = raw.length / (w * h * 3), share = []; for (let k = 0; k < n; k++) { let g = 0; for (let i = 0; i < w * h; i++) { const o = (k * w * h + i) * 3; if (far([raw[o], raw[o + 1], raw[o + 2]], [47, 224, 194]) < 30) g++; } share.push(g / w / h); }
      const jump = Math.max(...share.slice(1).map((v, i) => Math.abs(v - share[i]))); check(n > (wc ? 80 : 15) /* recording in real time is slow without a graphics chip */ && Math.min(...share) > 0.15 && jump < 0.06, `${wc ? 'picture by picture' : 'recorded'}: ${n} pictures, new background on every one (least ${(Math.min(...share) * 100).toFixed(0)}%, biggest jump ${(jump * 100).toFixed(1)}%)`); await page.close();
    }
  },
};
(async () => { const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader'] }); for (const k of PART ? [PART] : Object.keys(parts)) try { await parts[k](b); } catch (e) { check(false, k + ': ' + e.message.slice(0, 400)); } await b.close(); })();
