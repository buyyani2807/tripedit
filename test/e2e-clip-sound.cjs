// A clip's own sound reaches the export on an iPhone. Safari refuses to decode a QuickTime .mov as sound; here decodeAudioData is
// made to refuse one too, so the sound must come through clipSound (src/clipsound.js). Beeps at known moments check the timing.
// Needs: python3 -m http.server 8091 -d public; ffmpeg. Makes its own clips in OUT (default /tmp/clip-sound).
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const OUT = process.env.OUT || '/tmp/clip-sound', BASE = process.env.BASE || 'http://localhost:8091'; fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { console.log(c ? 'ok:' : 'FAIL', m); if (!c) process.exitCode = 1; }, f = n => path.join(OUT, n);
const ff = (...a) => { const r = spawnSync('ffmpeg', ['-y', '-v', 'error', ...a]); if (r.status) throw new Error(r.stderr.toString()); };
const PIC = ['-f', 'lavfi', '-i', 'testsrc2=s=360x640:r=30:d=4'], BEEP = (r, c) => ['-f', 'lavfi', '-i', `aevalsrc='${Array(c).fill("0.5*sin(2*PI*880*t)*(between(t,1,1.2)+between(t,3,3.2))").join('|')}':s=${r}:d=4`], V = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p'];
ff(...PIC, ...BEEP(48000, 2), ...V, '-c:a', 'aac', f('iphone.mov'));
ff(...PIC, ...BEEP(44100, 1), ...V, '-c:a', 'aac', f('mono.mov'));
ff(...PIC, ...BEEP(48000, 2), '-f', 'lavfi', '-i', 'anoisesrc=d=4:c=white:r=48000', '-map', '0:v', '-map', '2:a', '-map', '1:a', ...V, '-c:a:0', 'alac', '-c:a:1', 'aac', f('spatial.mov')); // another kind of sound first, as with an extra spatial track
ff(...PIC, '-itsoffset', '0.5', ...BEEP(48000, 2), ...V, '-c:a', 'aac', f('late.mov'));
ff(...PIC, ...V, f('silent.mov'));
ff(...PIC, ...BEEP(48000, 2), '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-c:a', 'libopus', f('plain.webm'));
{ const b = fs.readFileSync(f('iphone.mov')); let i = -1; while ((i = b.indexOf('mp4a', i + 1)) >= 0) b.write('apac', i); fs.writeFileSync(f('odd.mov'), b); } // only a kind of sound nothing here can read
const beeps = (a, sr) => { const on = []; let was = false, quiet = 0; for (let i = 0; i < a.length; i++) { if (Math.abs(a[i]) > 0.1) { if (!was) on.push(i / sr); was = true; quiet = 0; } else if (was && ++quiet > sr * 0.1) was = false; } return on; };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { const d = BaseAudioContext.prototype.decodeAudioData; window._refused = 0; BaseAudioContext.prototype.decodeAudioData = function (buf, ...r) { const h = new TextDecoder('latin1').decode(new Uint8Array(buf, 0, Math.min(16, buf.byteLength))); if (/ftypqt/.test(h)) { window._refused++; return Promise.reject(new DOMException('Decoding failed', 'EncodingError')); } return d.call(this, buf, ...r); }; });
  await page.goto(BASE + '/index.html?nosw#studio'); await page.waitForSelector('#vpick', { state: 'attached' }); await page.evaluate(() => { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.id = 'tst'; document.body.append(i); });
  const names = ['iphone.mov', 'mono.mov', 'spatial.mov', 'late.mov', 'silent.mov', 'plain.webm']; await page.setInputFiles('#tst', names.map(f));
  if (!process.env.EXPORT) for (const way of ['m4a', 'adts']) for (const [i, n] of names.entries()) {
    const a = await page.evaluate(async ([i, way]) => { window.TripEditSound = way; const x = await TripEdit.clipSound(document.querySelector('#tst').files[i], 48000).catch(e => ({ err: e.message })); return !x || x.err ? x : { d: x.duration, a: Array.from(x.getChannelData(0)).map(v => Math.round(v * 100) / 100) }; }, [i, way]);
    if (n === 'silent.mov') { ok(a === null, `${way} ${n}: no sound, no complaint`); continue; } if (!a || a.err) { ok(false, `${way} ${n}: ${a && a.err}`); continue; }
    const g = beeps(a.a, 48000), want = n === 'late.mov' ? [1.5, 3.5] : [1, 3]; ok(g.length === 2 && g.every((x, k) => Math.abs(x - want[k]) < 0.015), `${way} ${n}: beeps at ${g.map(x => x.toFixed(3))}, ${a.d.toFixed(2)} s`);
  }
  // the whole way: Video editor, 1080p export, sound in the file; then a clip whose sound can't be read says so
  for (const n of ['iphone.mov', 'odd.mov']) {
    await page.evaluate(() => { window.TripEditSound = ''; window.TripEditWC = true; TripEdit.A.vClear(); TripEdit.A.vPlainOpen(); }); await page.waitForSelector('#vpick', { state: 'attached' }); await page.setInputFiles('#vpick', f(n));
    await page.waitForFunction(() => TripEdit.V.clips.length === 1 && TripEdit.V.clips[0].status === 'done', null, { timeout: 30000 }); await page.evaluate(() => TripEdit.V.plan || TripEdit.A.vMake({})); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 30000 });
    const r = await page.evaluate(async () => { Object.assign(TripEdit.V.opt, { music: 'none', expQ: 'hd', expFps: 30 }); TripEdit.V.out = null; await TripEdit.A.vExport(); const o = TripEdit.V.out, u = new Uint8Array(await o.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return { b: btoa(s), deaf: TripEdit.V.deaf,  toast: document.querySelector('#toast').textContent, refused: window._refused }; });
    fs.writeFileSync(f('out-' + n + '.mp4'), Buffer.from(r.b, 'base64')); const pcm = spawnSync('ffmpeg', ['-v', 'error', '-i', f('out-' + n + '.mp4'), '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], { maxBuffer: 1e9 }).stdout, g = beeps(new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length)), 48000);
    if (n === 'iphone.mov') ok(g.length === 2 && Math.abs(g[0] - 1) < 0.04 && Math.abs(g[1] - 3) < 0.04 && !r.deaf.length, `export has the clip's sound, beeps at ${g.map(x => x.toFixed(3))}`); else ok(!g.length && r.deaf.length === 1 && /couldn’t read the sound/.test(r.toast), 'sound that can’t be read is said: ' + r.toast);
  }
  ok(!errs.length, 'no page errors ' + errs.join(' | ')); await b.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
