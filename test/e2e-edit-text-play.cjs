// Video editor with text and stickers: adding one while the video plays pauses there and puts it at the moment on screen;
// playing on from the middle of a long clip, or after the phone fell behind, never leaves the picture frozen under running sound;
// the export (text + sticker) keeps moving to the end.
// Needs a server for public/ (BASE, default http://localhost:8091) and a clip whose seeks are slow (one keyframe per 20 s) at CLIP (default /tmp/vt/long.webm):
//   ffmpeg -f lavfi -i "testsrc2=s=1080x1920:r=30:d=40" -f lavfi -i "sine=f=330:d=40:sample_rate=48000" -c:v libvpx-vp9 -deadline realtime -cpu-used 8 -row-mt 1 -b:v 3M -g 600 -keyint_min 600 -c:a libopus long.webm
// PART=add|play|export runs one part (they are independent, so they can run side by side).
const { chromium } = require('/opt/node-tools/node_modules/playwright'), fs = require('fs'), { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8091', CLIP = process.env.CLIP || '/tmp/vt/long.webm', OUT = process.env.OUT || '/tmp', PART = process.env.PART;
const check = (ok, m) => { console.log(ok ? 'ok:' : 'FAIL', m); if (!ok) process.exitCode = 1; };
async function open(b) {
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }); page.on('pageerror', e => check(false, 'page error ' + e.message));
  await page.goto(BASE + '/index.html'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.ctile[data-act=vPlainOpen]')]); await fc.setFiles([CLIP]);
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 }); await page.waitForTimeout(800); return page;
}
const seek = async (page, t) => { await page.evaluate(t => { document.querySelector('#tlS').scrollLeft = t * 56; }, t); await page.waitForTimeout(1500); };
// phones hide the tools while playing (a tap stops it first), but a key or a desktop click can still add mid-play, so these skip the visibility check
const sticker = async page => { await page.dispatchEvent('.vedbar [data-t=stk]', 'click'); await page.click('[data-act=vAddStk]'); };
const text = async page => { await page.dispatchEvent('.vedbar [data-b=text]', 'click'); await page.dispatchEvent('.vedbar [data-act=vAddText]', 'click'); await page.fill('#dlgIn', 'Goa trip'); await page.click('#dlgOk'); };
const playing = page => page.waitForFunction(() => TripEdit.V.player?.playing, null, { timeout: 15000 });
// longest time (ms) the sound clock ran while the picture stood still; lag = how far behind the picture is at the end
const watch = (page, ms, late = 0) => page.evaluate(async ([ms, late]) => {
  const p = TripEdit.V.player, v = p.ready.get(p.i).v, a = p.t, s0 = document.querySelector('#tlS').scrollLeft, end = performance.now() + ms; if (late) v.currentTime -= late;
  let shown = -1, at = p.t, still = 0;
  while (performance.now() < end) { await new Promise(requestAnimationFrame); if (!v.seeking && v.readyState >= 2 && v.currentTime !== shown) { shown = v.currentTime; at = p.t; } still = Math.max(still, p.t - at); }
  return { ran: +(p.t - a).toFixed(1), still: Math.round(still * 1000), lag: +Math.abs(p.t - v.currentTime).toFixed(2), tl: Math.round(document.querySelector('#tlS').scrollLeft - s0) };
}, [ms, late]);
const parts = {
  async add(b) {
    for (const [name, add] of [['sticker', sticker], ['text', text]]) {
      const page = await open(b); await page.click('#vPlayBtn'); await playing(page); await page.waitForTimeout(2500); await add(page); await page.waitForTimeout(300);
      const r = await page.evaluate(() => { const V = TripEdit.V; return { on: !!V.player, t0: V.layers[0].t0, tlT: V.tlT, sc: document.querySelector('#tlS').scrollLeft / 56 }; });
      check(!r.on && r.t0 > 1.5 && r.tlT >= r.t0 && Math.abs(r.sc - r.tlT) < 0.3, `${name} added while playing: paused, placed at the moment on screen ${JSON.stringify(r)}`);
      await page.click('.vsok'); await page.click('#vPlayBtn'); await playing(page); const w = await watch(page, 2000); check(w.ran > 1 && w.still < 400 && w.tl > 50, `${name}: plays on, timeline moves ${JSON.stringify(w)}`);
      await page.screenshot({ path: `${OUT}/edit-text-play-${name}.png` }); await page.close();
    }
  },
  async play(b) {
    const page = await open(b); await seek(page, 18); await text(page); await page.click('.vsok');
    await page.click('#vPlayBtn'); await page.waitForTimeout(60); await page.click('#vPlayBtn'); await page.waitForTimeout(300);
    const t = await page.evaluate(() => TripEdit.V.tlT); check(t > 17, `paused while getting ready: line stays (${t.toFixed(1)}s)`);
    await page.click('#vPlayBtn'); await playing(page);
    let w = await watch(page, 3000); check(w.ran > 2 && w.still < 400 && w.lag < 0.3, `play from 18 s with text ${JSON.stringify(w)}`);
    w = await watch(page, 4000, 3); check(w.still < 400 && w.lag < 0.3, `picture 3 s late: both wait, then go on together ${JSON.stringify(w)}`);
    await page.close();
  },
  async export(b) {
    const page = await open(b); await page.evaluate(() => { const V = TripEdit.V; V.plan.segs[0].in = 15; V.plan.segs[0].dur = 7; TripEdit.vFlatten(V.plan); V.mix = null; V.mixKey = ''; });
    await sticker(page); await page.click('.vsok'); await text(page); await page.click('.vsok');
    await page.click('#vExpOpen'); await page.click('#vExpBtn'); await page.waitForFunction(() => TripEdit.V.out && !TripEdit.V.busy, null, { timeout: 60000 });
    const o = await page.evaluate(async () => { const o = TripEdit.V.out, r = new FileReader(); r.readAsDataURL(o.blob); await new Promise(f => r.onload = f); return { name: o.name, d: r.result.split(',').pop() }; });
    const f = `${OUT}/edit-text-play.${o.name.split('.').pop()}`; fs.writeFileSync(f, Buffer.from(o.d, 'base64'));
    const pts = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', f]).toString().trim().split('\n').map(parseFloat).sort((a, b) => a - b), gap = Math.max(...pts.slice(1).map((x, i) => x - pts[i]));
    const fz = require('child_process').spawnSync('ffmpeg', ['-i', f, '-vf', 'crop=iw:ih/4:0:ih*3/4,freezedetect=n=0.0005:d=0.6', '-an', '-f', 'null', '-']).stderr.toString().match(/freeze_start: [\d.]+/g);
    check(pts[pts.length - 1] > 6.5 && gap < 0.6 && !fz, `export: picture to ${pts[pts.length - 1].toFixed(1)} s, ${pts.length} frames, longest gap ${gap.toFixed(2)} s, still parts ${fz || 'none'}`);
    await page.close();
  },
};
(async () => { const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); try { for (const k of PART ? [PART] : Object.keys(parts)) await parts[k](b); } catch (e) { check(false, e.message.slice(0, 300)); } await b.close(); })();
