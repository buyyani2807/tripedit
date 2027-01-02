// Export quality (Video editor and Reel Studio): 1080p / 2K / 4K, 30 / 60 pictures a second, made picture by picture on every
// browser with the encoders, in pieces when the file is big, and stepping down when the phone can't.
// Chromium here has no AAC encoder, so the path is forced (TripEditWC = true, Opus sound).
// Needs: python3 -m http.server 8091 -d public; ffmpeg; in CLIPS (default /tmp/q): s60.webm (60 a second, ~4 s), s30.webm (30), big.jpg (3000x4000).
// CASE=name runs one case: ui, std, sixty, mid, two, four, photo, down, live, save.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const CLIPS = process.env.CLIPS || '/tmp/q', OUT = process.env.OUT || '/tmp/q-out', URL = (process.env.BASE || 'http://localhost:8091') + '/index.html?nosw#studio', ONLY = process.env.CASE;
const fail = m => { console.log('FAIL', m); process.exitCode = 1; }, ok = m => console.log('ok:', m), is = (c, m) => c ? ok(m) : fail(m);
const probe = f => {
  const s = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_packets', '-of', 'json', f])), v = s.packets.filter(p => p.codec_type === 'video').map(p => +p.pts_time).sort((a, b) => a - b), a = s.packets.filter(p => p.codec_type === 'audio').map(p => +p.pts_time), gaps = v.slice(1).map((x, i) => x - v[i]);
  const dec = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:v', '-fps_mode', 'passthrough', '-vf', 'scale=90:160', '-f', 'framemd5', '-']).toString().split('\n').filter(l => l && l[0] !== '#').map(l => l.split(',').pop().trim());
  return { w: s.streams.find(x => x.codec_type === 'video').width, h: s.streams.find(x => x.codec_type === 'video').height, n: v.length, rate: v.length / (v[v.length - 1] + gaps.sort((x, y) => x - y)[gaps.length >> 1]), dup: gaps.filter(g => g < 0.002).length, gap: Math.max(...gaps), end: v[v.length - 1], aend: Math.max(0, ...a), same: dec.filter((h, i) => i && h === dec[i - 1]).length, frames: dec.length };
};
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const run = async (name, files, set, before = '', wc = true, ua) => {
    if (ONLY && ONLY !== name) return null; const errs = [], page = await (await b.newContext({ viewport: { width: 390, height: 844 }, ...(ua ? { userAgent: ua } : {}) })).newPage(); page.on('pageerror', e => errs.push(e.message));
    await page.goto(URL); await page.waitForSelector('#vpick', { state: 'attached' }); await page.evaluate(w => { if (w) window.TripEditWC = true; }, wc);
    await page.evaluate(() => TripEdit.A.vPlainOpen()); await page.waitForSelector('#vpick', { state: 'attached' });
    await page.setInputFiles('#vpick', files.map(f => path.join(CLIPS, f)));
    await page.waitForFunction(n => TripEdit.V.clips.length === n && TripEdit.V.clips.every(c => c.status === 'done'), files.length, { timeout: 60000 });
    await page.evaluate(() => TripEdit.V.plan || TripEdit.A.vMake({})); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 });
    await page.evaluate(s => Object.assign(TripEdit.V.opt, { music: 'none', preset: 'reels' }, s), set); if (before) await page.evaluate(before);
    if (name === 'ui' || name === 'save') return { page, errs };
    const t0 = Date.now(), r = await page.evaluate(async () => { const notes = [], el = () => document.querySelector('#vnote,#vNote'); await TripEdit.A.vExport(); const o = TripEdit.V.out; if (!o) return { toast: document.querySelector('#toast')?.textContent }; const u8 = new Uint8Array(await o.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return { b64: btoa(s), type: o.blob.type, made: o.made, less: o.less, total: TripEdit.V.plan.total }; });
    if (!r.b64) { fail(name + ': no export ' + r.toast); await page.close(); return null; }
    const f = path.join(OUT, name + (r.type.includes('mp4') ? '.mp4' : '.webm')); fs.writeFileSync(f, Buffer.from(r.b64, 'base64')); const p = probe(f); console.log(name, ((Date.now() - t0) / 1000).toFixed(0) + ' s', r.made, r.type, (fs.statSync(f).size / 1e6).toFixed(1) + ' MB', JSON.stringify(p), 'plan', r.total.toFixed(2));
    errs.length && fail(name + ' page errors ' + errs.join(' | ')); await page.close(); return { ...r, ...p };
  };
  const whole = (n, r) => { is(Math.abs(r.end - r.total) < 0.15 && Math.abs(r.aend - r.total) < 0.15, `${n}: picture and sound run to the end`); is(!r.dup && r.gap < (n === 'four' ? 0.25 : 0.13), `${n}: no doubled or missing stretch (longest gap ${r.gap.toFixed(3)} s)`); };
  let r;
  if (r = await run('ui', ['s30.webm'], {})) { const { page, errs } = r;
    await page.evaluate(() => TripEdit.A.vExpOpen()); await page.waitForSelector('#vqual'); await page.waitForTimeout(400); await page.click('#vqual [data-v="2k"]'); await page.click('#vqual [data-v="60"]'); await page.waitForTimeout(300);
    const s = await page.evaluate(() => ({ q: TripEdit.V.opt.expQ, f: TripEdit.V.opt.expFps, on: [...document.querySelectorAll('#vqual [aria-pressed=true]')].map(x => x.textContent), kept: JSON.parse(localStorage.getItem('tripedit:studio')).expFps }));
    is(s.q === '2k' && s.f === 60 && s.on.join() === '2K,60 fps' && s.kept === 60, 'choices work and are remembered ' + JSON.stringify(s)); await page.locator('#vqual').scrollIntoViewIfNeeded(); await page.screenshot({ path: OUT + '/panel.png' });
    await page.evaluate(() => { window.TripEditWC = false; TripEdit.A.vExpQual({ k: 'expQ', v: '2k' }); }); await page.waitForTimeout(300);
    const off = await page.evaluate(() => ({ dis: [...document.querySelectorAll('#vqual button:disabled')].map(x => x.textContent), on: [...document.querySelectorAll('#vqual [aria-pressed=true]')].map(x => x.textContent), n: document.querySelector('#vqualNote').textContent })); is(off.dis.join() === '2K,4K,60 fps' && off.on.join() === '1080p,30 fps', 'switched off where the browser can’t ' + JSON.stringify(off)); errs.length && fail(errs.join()); await page.close(); }
  if (r = await run('std', ['s30.webm'], {})) { whole('std', r); is(r.w === 1080 && r.h === 1920 && r.rate > 27 && r.rate < 31 && r.same < r.n * 0.1, '1080p at 30'); }
  if (r = await run('sixty', ['s60.webm'], { expFps: 60 })) { whole('sixty', r); is(r.rate > 54 && r.same < r.n * 0.1, `a clip filmed at 60 stays at 60 (${r.rate.toFixed(1)} a second, ${r.same} repeats)`); }
  if (r = await run('mid', ['s30.webm'], { expFps: 60 })) { whole('mid', r); is(r.rate > 52, `60 a second from a clip filmed at 30 (${r.rate.toFixed(1)})`); }
  if (r = await run('two', ['s30.webm'], { expQ: '2k' }, () => { window.TripEditPieces = true; })) { whole('two', r); is(r.w === 1440 && r.h === 2560, '2K, file written in pieces'); }
  if (r = await run('four', ['s30.webm'], { expQ: '4k' })) { whole('four', r); is(r.w === 2160 && r.h === 3840 && r.made === '4K' && !r.less, '4K'); }
  if (r = await run('photo', ['big.jpg'], { expQ: '2k' }, () => { window._im = 0; const d = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function (s, ...a) { window._im = Math.max(window._im, s.naturalHeight || 0); return d.call(this, s, ...a); }; })) is(r.w === 1440 && r.frames > 80, 'photo at 2K');
  if (r = await run('down', ['s30.webm'], { expQ: '2k', expFps: 60 }, () => { const e = VideoEncoder.prototype.encode; let n = 0; VideoEncoder.prototype.encode = function (f, o) { if (f.codedWidth > 1100 && ++n > 20) { this.close(); throw new Error('encoder gone'); } return e.call(this, f, o); }; })) { whole('down', r); is(r.w === 1080 && r.less, 'steps down to 1080p when 2K fails'); }
  if (r = await run('live', ['s30.webm'], { expQ: '2k' }, '', false)) is(r.w === 1080 && !r.less, 'a browser without AAC records as before, 1080p');
  // iPhone: the share list for files it can hold, a download for bigger ones or when the list fails; long videos get fewer bits
  if (r = await run('save', ['s30.webm'], { expQ: '2k' }, '', true, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1')) { const { page, errs } = r;
    const o = await page.evaluate(async () => { const { A, V } = TripEdit, log = []; let mode = 'ok', rate = 0; navigator.canShare = () => true; navigator.share = async d => { log.push('share'); if (mode !== 'ok') throw new DOMException('x', mode); };
      const click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) log.push('download'); else click.call(this); };
      const cf = VideoEncoder.prototype.configure; VideoEncoder.prototype.configure = function (c) { rate = c.bitrate; return cf.call(this, c); };
      A.vExpOpen(); const t0 = V.plan.total; await A.vExport(); const short = rate, real = V.out.blob, out = {}, btn = !!document.querySelector('[data-act=vSaveFiles]');
      const go = async (k, m, size) => { mode = m; log.length = 0; V.out.blob = size ? Object.defineProperty(new Blob([real], { type: 'video/mp4' }), 'size', { value: size }) : real; await A.vSave(); out[k] = log.join(); };
      await go('ok', 'ok'); await go('cancel', 'AbortError'); await go('busy', 'InvalidStateError'); await go('fails', 'DataError'); await go('huge', 'ok', 200e6);
      const c = document.createElement('canvas'); c.width = 1440; c.height = 2560; V.plan.total = 60; const p = new TripEdit.VlogPlayer(c, V.plan, V.cap, V.mix, { fps: 60 }); const pl = p.play({ record: true }).catch(() => { }); while (rate === short) await new Promise(r => setTimeout(r, 20)); p.stop(); V.plan.total = t0; await pl; return { ...out, btn, short, long: rate }; });
    is(o.ok === 'share' && o.cancel === 'share' && o.busy === 'share' && o.fails === 'share,download' && o.huge === 'download' && o.btn && o.long * 60 / 8 < 115e6 && o.long < o.short * 1.5, 'iPhone saving ' + JSON.stringify(o)); errs.length && fail(errs.join()); await page.close(); }
  await b.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
