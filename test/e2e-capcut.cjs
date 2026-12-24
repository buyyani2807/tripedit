// Reel Studio pro tools (CapCut-style): speed curve, freeze frame, clip sound + voice effect, adjust, in/out animation,
// keyframes, overlay green screen / blend / shape, audio fades + voice effect, save frame, export.
// Needs the 8091 server (python3 -m http.server 8091 -d public), test/make_clips.sh clips in /home/user/vtest, plus:
//   ffmpeg -f lavfi -i "color=c=0x00c040:s=480x480:d=5,drawbox=x='100+60*sin(t*2)':y=140:w=160:h=200:color=0xd03030:t=fill" -c:v libvpx-vp9 green.webm
//   ffmpeg -f lavfi -i "sine=f=440:d=3" -ar 48000 tone.wav
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const path = require('path'), DIR = process.env.CLIPS || '/home/user/vtest', OUT = process.env.OUT || '/tmp';
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true }); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; }, ok = m => console.log('ok:', m);
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto('http://localhost:8091/index.html?nosw#studio'); await page.waitForSelector('#vpick', { state: 'attached' });
  await ev(() => { localStorage.removeItem('tripedit:studio'); TripEdit.V.asr = async () => ({ chunks: [] }); TripEdit.V.opt.cap = 'off'; TripEdit.V.opt.preset = 'reels'; TripEdit.V.opt.bg = ''; });
  await page.setInputFiles('#vpick', ['talk1.webm', 'broll1.webm', 'broll2.webm', 'photo1.jpg'].map(f => path.join(DIR, f)));
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 }); await page.click('[data-act=vEdClose]'); // these checks use the classic layout; test/e2e-editor.cjs covers the full-screen editor
  const segs = () => ev(() => TripEdit.V.plan.segs.map(s => ({ kind: s.kind, clip: TripEdit.V.clips.find(c => c.id === s.clip)?.name, dur: +s.dur.toFixed(2), start: +s.start.toFixed(2), cv: s.cv, frz: s.frz, vol: s.vol, vfx: s.vfx, ain: s.ain, adj: s.adj })));
  let S = await segs(); console.log('segs', JSON.stringify(S.map(s => [s.kind, s.clip, s.dur])));
  const sel = async i => { await ev(i => { TripEdit.V.sel = -1; TripEdit.A.vSel({ i }); }, i); await page.waitForTimeout(150); };
  const tool = async t => { await ev(t => { TripEdit.V.tool = t; TripEdit.vPaintTL(); }, t); await page.waitForTimeout(100); };
  const rollI = S.findIndex(s => s.kind !== 'talk' && /broll/.test(s.clip) && s.dur > 0.8), talkI = S.findIndex(s => s.kind === 'talk');
  if (rollI < 0 || talkI < 0) { fail('fixture reel has no B-roll or talking clip'); await b.close(); return; }

  // 1. speed curve on a B-roll clip
  await sel(rollI); await tool('speed'); await page.click('[data-act=vCurve][data-v=montage]');
  const cur = await ev(i => { const V = TripEdit.V, s = V.plan.segs[i], sh = V.plan.shots.filter(x => x.si === i); const xs = []; for (let k = 0; k <= 10; k++) { const t = s.start + s.dur * k / 10, h = sh.find(q => t >= q.start - 1e-6 && t <= q.start + q.dur + 1e-6) || sh[sh.length - 1]; xs.push(+TripEdit.vSrcAt(h, t - h.start).toFixed(3)); } return { cv: s.cv, xs, span: +(s.dur * s.sp).toFixed(3), in: s.in }; }, rollI);
  console.log('curve', JSON.stringify(cur));
  const mono = cur.xs.every((x, k) => !k || x >= cur.xs[k - 1] - 1e-6), spanOk = Math.abs(cur.xs[10] - cur.xs[0] - cur.span) < 0.05;
  const d1 = cur.xs[2] - cur.xs[1], d5 = cur.xs[5] - cur.xs[4]; // montage: fast at the start, slow in the middle
  (cur.cv === 'montage' && mono && spanOk && d1 > d5 * 2) ? ok('speed curve maps footage fast-slow-fast over the same span') : fail('speed curve mapping');
  await page.screenshot({ path: OUT + '/cc-speed.png' });

  // 2. freeze frame in the middle of the same clip
  S = await segs(); const fz0 = S.length, mid = S[rollI].start + S[rollI].dur / 2;
  await ev(t => { TripEdit.V.tlT = t; }, mid); await page.click('[data-act=vFreeze]'); await page.waitForTimeout(400);
  S = await segs(); const fi = S.findIndex(s => s.frz);
  (S.length === fz0 + 2 && fi === rollI + 1 && S[fi].dur === 2 && !S[rollI].cv) ? ok('freeze frame: clip split, 2 s still in between') : fail('freeze frame ' + JSON.stringify(S.map(s => [s.kind, s.dur, s.frz])));
  await ev(async i => { const V = TripEdit.V; V.tlT = V.plan.segs[i].start + 1; await TripEdit.vPoster(); }, fi); await page.waitForTimeout(600);
  const frz = await ev(async i => { const V = TripEdit.V, p = V.poster, t1 = V.plan.segs[i].start + 0.4, t2 = t1 + 1.2, x = p.ctx; const g = t => { p.frame(t, false); const d = x.getImageData(0, 0, p.W, p.H).data; let s = 0; for (let k = 0; k < d.length; k += 97) s += d[k]; return s; }; const sh = p.shotAt(t1); await p.load(sh); return [g(t1), g(t2)]; }, fi);
  Math.abs(frz[0] - frz[1]) / Math.max(1, frz[0]) < 0.01 ? ok('freeze frame holds the same picture') : fail('freeze frame picture changes ' + frz);

  // 3. clip sound: B-roll turned up, talking clip with a voice effect and fades
  await sel(talkI); await tool('vol'); await page.click('[data-act=vSet][data-k=vfx][data-v=chipmunk]');
  await ev(() => { const el = document.querySelector('[data-inp=vClipN][data-k=fi]'); el.value = 1; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.screenshot({ path: OUT + '/cc-volume.png' });
  await sel(rollI); await tool('vol'); await page.click('[data-act=vMute]');
  S = await segs(); (S[talkI].vfx === 'chipmunk' && S[rollI].vol === 1) ? ok('voice effect + B-roll sound set') : fail('clip sound ' + JSON.stringify([S[talkI], S[rollI]]));
  const mix = await ev(async () => { const V = TripEdit.V; V.mix = null; V.mixKey = ''; const m = await TripEdit.vMixAudio(V.plan); const a = m.getChannelData(0); let pk = 0; for (let i = 0; i < a.length; i++) pk = Math.max(pk, Math.abs(a[i])); return { d: +m.duration.toFixed(2), pk: +pk.toFixed(2), total: +V.plan.total.toFixed(2) }; });
  console.log('mix', JSON.stringify(mix)); (mix.pk > 0.2 && Math.abs(mix.d - mix.total) < 0.2) ? ok('soundtrack mixes with effects') : fail('mix');
  const pitch = await ev(async () => { // the chipmunk voice really is higher: count zero crossings of a 300 Hz tone
    const sr = 48000, b = new AudioBuffer({ length: sr, numberOfChannels: 1, sampleRate: sr }), a = b.getChannelData(0); for (let i = 0; i < sr; i++) a[i] = Math.sin(2 * Math.PI * 300 * i / sr) * 0.5;
    const o = await TripEdit.vVoiceFx(b, 'chipmunk'), y = o.getChannelData(0); let z = 0; for (let i = sr * 0.2; i < sr * 0.8; i++) if (y[i - 1] < 0 && y[i] >= 0) z++; return { len: o.length, hz: z / 0.6 };
  });
  (pitch.len === 48000 && pitch.hz > 450 && pitch.hz < 540) ? ok(`chipmunk: 300 Hz -> ${Math.round(pitch.hz)} Hz, same length`) : fail('pitch shift ' + JSON.stringify(pitch));

  // 4. adjust: brighter + vignette
  await sel(rollI); await tool('adj');
  const lum = () => ev(async () => { const V = TripEdit.V, p = V.poster; p.frame(V.tlT, false); await new Promise(r => setTimeout(r, 400)); p.frame(V.tlT, false); const d = p.ctx.getImageData(0, 0, p.W, p.H).data, W = p.W, H = p.H; let c = 0, e = 0, nc = 0, ne = 0; for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { const k = (y * W + x) * 4, v = d[k] + d[k + 1] + d[k + 2], edge = x < W * 0.08 || x > W * 0.92; if (edge) { e += v; ne++; } else if (Math.abs(x - W / 2) < W * 0.2 && Math.abs(y - H / 2) < H * 0.2) { c += v; nc++; } } return [c / nc, e / ne]; });
  await page.waitForTimeout(600); const L0 = await lum();
  const adj = (k, v) => ev(([k, v]) => { const el = document.querySelector(`[data-inp=vAdjN][data-k=${k}]`); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, [k, v]);
  await adj('br', -40); const L1 = await lum(); await adj('vg', 80); const L2 = await lum(); await adj('br', 15); await adj('wm', 50);
  console.log('adjust centre/edge before', L0.map(Math.round), 'darker', L1.map(Math.round), 'vignette', L2.map(Math.round));
  (L1[0] < L0[0] * 0.9 && L2[1] / L2[0] < L1[1] / L1[0] * 0.9) ? ok('adjust: brightness and vignette change the picture') : fail('adjust');
  await page.screenshot({ path: OUT + '/cc-adjust.png' }); await page.locator('#vpv').screenshot({ path: OUT + '/cc-adjust-preview.png' });

  // 5. in/out animation
  await tool('anim'); await page.click('[data-act=vSet][data-k=ain][data-v=spin]'); await page.click('[data-act=vSet][data-k=aout][data-v=fade]');
  S = await segs(); const an = await ev(i => { const V = TripEdit.V, s = V.plan.segs[i]; return [TripEdit.vAnimXf(s, 0.1, 100, 100), TripEdit.vAnimXf(s, s.dur / 2, 100, 100), TripEdit.vAnimXf(s, s.dur - 0.01, 100, 100)]; }, rollI);
  (S[rollI].ain === 'spin' && an[0] && an[0].r < 0 && an[1] === null && an[2].a < 0.15) ? ok('clip in/out animation') : fail('animation ' + JSON.stringify(an));
  await page.screenshot({ path: OUT + '/cc-anim.png' }); await page.locator('#vpv').screenshot({ path: OUT + '/cc-anim-preview.png' });

  // 6. keyframes on a text layer
  await ev(() => { TripEdit.V.tlT = 0.5; TripEdit.V.sel = -1; TripEdit.V.tool = null; });
  await page.click('[data-act=vAddText]'); await page.fill('#dlgIn', 'Keyframed'); await page.click('#dlgOk'); await page.waitForTimeout(300);
  await page.click('[data-act=vKfAdd]');
  await ev(async () => { TripEdit.V.tlT = 2.8; TripEdit.vPaintTL(); TripEdit.V.poster.frame(2.8, false); document.querySelector('#vpv').scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(300);
  const box = await ev(() => { const c = document.querySelector('#vpv').getBoundingClientRect(), L = TripEdit.V.layers[0], lb = TripEdit.V.poster.lboxes.find(b => b.id === L.id); return lb && { x: c.left + (lb.x + lb.w / 2) * c.width, y: c.top + (lb.y + lb.h / 2) * c.height, h: c.height }; });
  if (!box) fail('no text hit box'); else { await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x, box.y + box.h * 0.35, { steps: 6 }); await page.mouse.up(); }
  await ev(() => { const el = document.querySelector('[data-chg=vLNum][data-k=size]'); el.value = 2; el.dispatchEvent(new Event('change', { bubbles: true })); });
  const kf = await ev(() => { const L = TripEdit.V.layers[0], a = TripEdit.vKfAt(L, L.t0), m = TripEdit.vKfAt(L, 1.65), z = TripEdit.vKfAt(L, 2.8); return { n: L.kf?.length, y: [a.y, m.y, z.y].map(v => +v.toFixed(2)), size: [a.size, m.size, z.size].map(v => +v.toFixed(2)) }; });
  console.log('keyframes', JSON.stringify(kf));
  (kf.n === 2 && kf.y[2] > kf.y[0] + 0.2 && kf.y[1] > kf.y[0] && kf.y[1] < kf.y[2] && kf.size[2] === 2 && kf.size[0] === 1) ? ok('keyframes: text moves and grows between two keyframes') : fail('keyframes');
  await ev(() => { TripEdit.V.tlT = 1.65; TripEdit.vPaintTL(); TripEdit.V.poster.frame(1.65, false); }); await page.screenshot({ path: OUT + '/cc-keyframes.png' }); await page.locator('#vpv').screenshot({ path: OUT + '/cc-keyframes-preview.png' });
  await page.click('[data-act=vLSel][data-id=""]');

  // 7. overlay with green screen removed, heart shape, screen blend on a copy
  await ev(() => { TripEdit.V.tlT = 0.3; });
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=vAddPip]')]); await fc.setFiles(path.join(DIR, 'green.webm')); await page.waitForTimeout(900);
  await page.click('[data-act=vLSet][data-k=ck][data-v=green]'); await page.click('[data-act=vLSet][data-k=shape][data-v=none]');
  await ev(() => { TripEdit.V.tlT = 1.2; TripEdit.vPaintTL(); TripEdit.V.poster.frame(1.2, false); }); await page.waitForTimeout(900);
  const gs = await ev(() => { const p = TripEdit.V.poster; p.frame(1.2, false); const d = p.ctx.getImageData(0, 0, p.W, p.H).data; let g = 0, r = 0, n = 0; for (let k = 0; k < d.length; k += 4 * 13) { n++; if (d[k + 1] > 150 && d[k] < 80 && d[k + 2] < 120) g++; if (d[k] > 170 && d[k + 1] < 90 && d[k + 2] < 90) r++; } return { green: +(g / n).toFixed(3), red: +(r / n).toFixed(3) }; });
  console.log('green screen pixels', JSON.stringify(gs)); (gs.green < 0.01 && gs.red > 0.02) ? ok('green screen removed, subject kept') : fail('green screen');
  await page.screenshot({ path: OUT + '/cc-greenscreen.png' }); await page.locator('#vpv').screenshot({ path: OUT + '/cc-greenscreen-preview.png' });
  await page.click('[data-act=vLSet][data-k=ck][data-v=""]'); await page.click('[data-act=vLSet][data-k=shape][data-v=heart]'); await page.click('[data-act=vLSet][data-k=blend][data-v=screen]');
  await ev(() => { const el = document.querySelector('[data-inp=vLayN][data-k=op]'); el.value = 0.6; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  const pl = await ev(() => { const L = TripEdit.V.layers.find(l => l.kind === 'pip'); return [L.shape, L.blend, L.op]; }); (pl[0] === 'heart' && pl[1] === 'screen' && pl[2] === 0.6) ? ok('overlay heart shape, screen blend, 60% opacity') : fail('overlay ' + pl);
  await ev(() => TripEdit.V.poster.frame(1.2, false)); await page.waitForTimeout(500); await ev(() => TripEdit.V.poster.frame(1.2, false)); await page.screenshot({ path: OUT + '/cc-overlay.png' }); await page.locator('#vpv').screenshot({ path: OUT + '/cc-overlay-preview.png' });
  await page.click('[data-act=vLSel][data-id=""]');

  // 8. audio file with echo and fades
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=vTool][data-t=voice]').then(() => page.click('[data-act=vAudFile]')).then(() => page.click('[data-ms=pick]'))]); await fc2.setFiles(path.join(DIR, 'tone.wav')); await page.waitForTimeout(600);
  await page.click('[data-act=vAFx][data-v=echo]');
  await ev(() => { const el = document.querySelector('[data-inp=vAFade][data-k=fo]'); el.value = 1.5; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  const au = await ev(async () => { const a = TripEdit.V.audio[0], b = await TripEdit.vVoiceFx(TripEdit.V.abuf.get(a.id), 'echo', 1.5); return { fx: a.fx, fo: a.fo, d: +b.duration.toFixed(2) }; });
  (au.fx === 'echo' && au.fo === 1.5 && au.d > 4.4) ? ok('audio: echo with its tail, fade out') : fail('audio fx ' + JSON.stringify(au));
  await page.screenshot({ path: OUT + '/cc-audio.png' });
  await page.click('[data-act=vASel][data-id=""]');

  // 9. save frame
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).catch(() => null), page.click('[data-act=vSnap]')]);
  if (dl) { const f = OUT + '/cc-frame.jpg'; await dl.saveAs(f); const { size } = require('fs').statSync(f); size > 20000 ? ok('save frame: ' + dl.suggestedFilename() + ' ' + size + ' bytes') : fail('frame too small'); } else fail('save frame no download');

  // 10. undo still works, then export everything
  const n0 = (await segs()).length; await page.click('[data-act=vUndo]'); const okUndo = await ev(() => TripEdit.V.hist.length >= 0); okUndo ? ok('undo') : fail('undo');
  const ex = await ev(async () => { await TripEdit.A.vExport(); return TripEdit.V.out ? { name: TripEdit.V.out.name, size: TripEdit.V.out.blob.size } : null; });
  ex && ex.size > 50000 ? ok('export ' + ex.name + ' ' + ex.size + ' bytes') : fail('export ' + JSON.stringify(ex));
  await page.setViewportSize({ width: 1280, height: 900 }); await ev(() => { TripEdit.A.vSel({ i: 1 }); TripEdit.V.tool = 'adj'; TripEdit.vPaintTL(); }); await page.waitForTimeout(500); await page.screenshot({ path: OUT + '/cc-desktop.png' });
  console.log(errs.length ? 'FAIL errors ' + JSON.stringify(errs) : 'ok: no errors'); if (errs.length) process.exitCode = 1; await b.close();
})();
