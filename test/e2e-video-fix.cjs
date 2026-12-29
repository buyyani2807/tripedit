// Video editor: filter strength (and filters on phones whose canvas ignores ctx.filter), steady clips, noise removal, export with all three.
// Needs the 8091 server for public/ and CLIP (default /tmp/vt/shaky.webm), made with (a still picture, camera shake added, speech-like bursts over hiss):
//   ffmpeg -f lavfi -i "mandelbrot=s=1200x800:rate=1" -frames:v 1 still.png
//   ffmpeg -loop 1 -framerate 30 -i still.png -f lavfi -i "aevalsrc='between(mod(t,1.6),0,0.9)*(0.22*sin(2*PI*150*t)+0.15*sin(2*PI*450*t)+0.08*sin(2*PI*1500*t))+0.05*(random(0)*2-1)':s=48000:d=5" \
//     -vf "crop=960:540:120+22*sin(n*0.55)+11*sin(n*1.1+1):120+16*sin(n*0.7),setsar=1" -t 5 -c:v libvpx-vp9 -deadline realtime -cpu-used 8 -b:v 3M -c:a libopus -b:a 128k shaky.webm
// PART=filter|steady|noise|export runs one part (independent, so they can run side by side).
const { chromium } = require('/opt/node-tools/node_modules/playwright'), fs = require('fs'), { execFileSync } = require('child_process');
const CLIP = process.env.CLIP || '/tmp/vt/shaky.webm', OUT = process.env.OUT || '/tmp', PART = process.env.PART;
const check = (ok, m) => { console.log(ok ? 'ok:' : 'FAIL', m); if (!ok) process.exitCode = 1; };
async function open(b) {
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }); page.setDefaultTimeout(20000); page.on('pageerror', e => check(false, 'page error ' + e.message)); page.on('console', m => { if (/^(filter|steadying)/.test(m.text())) check(false, m.text()); });
  await page.goto('http://localhost:8091/index.html'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.ctile[data-act=vPlainOpen]')]); await fc.setFiles([CLIP]);
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 }); await page.waitForTimeout(700); await page.click('.tlc[data-i="0"]'); await page.waitForTimeout(300); return page;
}
const tool = (page, t) => page.click(`.vedbar [data-t=${t}]`);
const parts = {
  async filter(b) {
    const page = await open(b);
    // the graphics-chip version matches the browser's own filter on a colour chart, for every step the app uses
    const d = await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'); for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) { x.fillStyle = `rgb(${i * 4},${j * 4},${(i * 7 + j * 5) % 256})`; x.fillRect(i, j, 1, 1); }
      const px = s => { const o = document.createElement('canvas'); o.width = o.height = 64; const q = o.getContext('2d'); s(q); return q.getImageData(0, 0, 64, 64).data; };
      return ['contrast(1.15) saturate(1.25) hue-rotate(-6deg) sepia(.08)', 'sepia(.35) contrast(1.1) saturate(1.3) hue-rotate(20deg)', 'grayscale(1) contrast(1.15)', 'brightness(0.8) contrast(.85) saturate(0)'].map(f => {
        const a = px(q => { q.filter = f; q.drawImage(c, 0, 0); }), g = px(q => q.drawImage(TripEdit.gradeGL(c, f), 0, 0)); let mx = 0, s = 0; for (let i = 0; i < a.length; i++) { const e = Math.abs(a[i] - g[i]); s += e; mx = Math.max(mx, e); } return [+(s / a.length).toFixed(2), mx]; });
    });
    check(d.every(([m, x]) => m < 1.2 && x <= 8), 'drawn filters match the browser’s (mean, worst) ' + JSON.stringify(d));
    const grey = gl => page.evaluate(async gl => { window.TripEditGL = gl; const V = TripEdit.V; V.poster.frame(V.tlT || 0, false); const c = document.querySelector('#vpv'), p = c.getContext('2d').getImageData(c.width * 0.3, c.height * 0.3, c.width * 0.4, c.height * 0.4).data; let s = 0; for (let i = 0; i < p.length; i += 4) s += Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]); return +(s / p.length * 4).toFixed(1); }, gl);
    const none = await grey(false); await tool(page, 'look'); check(!await page.$('[data-inp=vLookN]'), 'no strength slider without a filter'); await page.click('[data-act=vSet][data-v=mono]'); await page.waitForTimeout(700);
    const full = await grey(false), fullGL = await grey(true); await page.$eval('[data-inp=vLookN]', e => { e.value = 0.5; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(300);
    const half = await grey(false), halfGL = await grey(true); check(none > 15 && full < 2 && half > none * 0.3 && half < none * 0.75, `strength: colour left none/half/full ${none}/${half}/${full}`); check(Math.abs(fullGL - full) < 2 && Math.abs(halfGL - half) < 4, `same without ctx.filter (iPhone) ${halfGL}/${fullGL}`);
    await page.screenshot({ path: `${OUT}/fix-filter.png` }); await page.close();
  },
  async steady(b) {
    const page = await open(b);
    const jump = () => page.evaluate(async () => { // how far the shown picture jumps between frames, in % of its width
      const { V, VlogPlayer } = TripEdit, c = document.createElement('canvas'); c.width = 960; c.height = 540; const p = new VlogPlayer(c, V.plan, V.cap, null, {}); await p.load(0); const v = p.ready.get(0).v, m = document.createElement('canvas'), w = 160, h = 90, R = 9; m.width = w; m.height = h; const x = m.getContext('2d', { willReadFrequently: true }); let prev, out = [];
      for (let k = 0; k < 24; k++) { const t = 1 + k / 12; v.currentTime = t; await new Promise(r => v.addEventListener('seeked', r, { once: true })); p.frame(t, false); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = d[i * 4 + 1];
        if (prev) { let best = 1e9, at = [0, 0]; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { let s = 0; for (let y = R; y < h - R; y += 2) for (let q = R; q < w - R; q += 2) s += Math.abs(g[(y + dy) * w + q + dx] - prev[y * w + q]); if (s < best) { best = s; at = [dx, dy]; } } out.push(Math.hypot(...at)); } prev = g; }
      p.cleanup(); return +(out.reduce((a, q) => a + q, 0) / out.length / w * 100).toFixed(2); });
    const was = await jump(); await tool(page, 'stab'); await page.click('[data-act=vStab][data-v=on]'); await page.waitForFunction(() => TripEdit.V.clips[0].stab && !TripEdit.vStabNeed().length); await page.waitForTimeout(500);
    const now = await jump(), txt = await page.textContent('#vStabTxt'); check(was > 0.8 && now < was * 0.45, `shake per frame ${was}% -> ${now}% of the width`); check(/^Steadied/.test(txt), txt);
    await page.screenshot({ path: `${OUT}/fix-steady.png` });
    await page.waitForTimeout(2500); await page.reload(); await page.click('#vdrafts [data-act=vdOpen]'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy); check(await page.evaluate(() => TripEdit.V.plan.segs[0].stab && !TripEdit.vStabNeed().length), 'kept with the unfinished edit, no second check'); await page.close();
  },
  async noise(b) {
    const page = await open(b);
    const lv = () => page.evaluate(async () => { const m = await TripEdit.vMixAudio(TripEdit.V.plan), a = m.getChannelData(0), sr = m.sampleRate, r = (x, y) => { let s = 0, n = 0; for (let k = 0; k < 3; k++) for (let i = Math.round((x + k * 1.6) * sr); i < (y + k * 1.6) * sr && i < a.length; i++) { s += a[i] * a[i]; n++; } return Math.sqrt(s / n); }; return { gap: r(1.05, 1.5), talk: r(0.2, 0.8) }; });
    const o = await lv(); await tool(page, 'nr'); await page.screenshot({ path: `${OUT}/fix-noise.png` }); const db = (a, b) => +(20 * Math.log10(a / b)).toFixed(1);
    for (const [k, least] of [['light', 6], ['strong', 12]]) { await page.click(`[data-act=vNr][data-v=${k}]`); const t = Date.now(), n = await lv(); check(db(o.gap, n.gap) >= least && Math.abs(db(o.talk, n.talk)) < 1.5, `${k}: noise in the pauses −${db(o.gap, n.gap)} dB, voice ${-db(o.talk, n.talk)} dB (${Date.now() - t} ms)`); }
    await page.click('[data-act=vNr][data-v=off]'); const z = await lv(); check(Math.abs(db(o.gap, z.gap)) < 0.1, 'Off gives the original sound back'); await page.close();
  },
  async export(b) {
    const page = await open(b); await page.evaluate(() => { window.TripEditGL = true; const { A } = TripEdit; A.vSet({ k: 'look', v: 'mono' }); A.vNr({ v: 'strong' }); A.vStab({ v: 'on' }); A.vExport(); }); // straight to export: it waits for the steadying
    await page.waitForFunction(() => TripEdit.V.out && !TripEdit.V.busy, null, { timeout: 60000 }); const o = await page.evaluate(async () => { const r = new FileReader(); r.readAsDataURL(TripEdit.V.out.blob); await new Promise(f => r.onload = f); return { stab: !!TripEdit.V.clips[0].stab, d: r.result.split(',').pop() }; }), f = `${OUT}/fix-export.webm`; fs.writeFileSync(f, Buffer.from(o.d, 'base64'));
    const px = execFileSync('ffmpeg', ['-v', 'error', '-ss', '2', '-i', f, '-frames:v', '1', '-vf', 'scale=64:36', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']); let s = 0; for (let i = 0; i < px.length; i += 3) s += Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]); s /= px.length / 3;
    const n = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', f]).toString().trim().split('\n').map(parseFloat), gap = Math.max(...n.slice(1).map((x, i) => x - n[i])); check(o.stab && s < 6 && gap < 0.5 && n[n.length - 1] > 4.6, `export: steadied, black & white (colour ${s.toFixed(1)}), ${n.length} frames to ${n[n.length - 1].toFixed(1)} s, longest gap ${gap.toFixed(2)} s`); await page.close();
  },
};
(async () => { const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader'] }); for (const k of PART ? [PART] : Object.keys(parts)) try { await parts[k](b); } catch (e) { check(false, k + ': ' + e.message.slice(0, 400)); } await b.close(); })();
