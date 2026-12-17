// Reel Studio export when the phone loses the big canvas mid-export (iPhone Safari under memory pressure).
// Fakes the loss on the 1080x1920 canvas 3 s in, then checks the export retries smaller and the file has picture to the end.
// Needs: python3 -m http.server 8091 -d public, clips from test/make_clips.sh in CLIPS (default /home/user/vtest), ffprobe.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DIR = process.env.CLIPS || '/home/user/vtest', OUT = process.env.OUT || '/home/user/vtest/out';
const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://localhost:8091/index.html#studio');
  await page.waitForSelector('#vpick', { state: 'attached' });
  await page.evaluate(() => { TripEdit.V.asr = async () => ({ chunks: [] }); TripEdit.V.opt.preset = 'reels'; TripEdit.V.opt.style = 'cine'; });
  await page.setInputFiles('#vpick', fs.readdirSync(DIR).filter(f => /\.(webm|jpg)$/.test(f)).map(f => path.join(DIR, f)));
  await page.click('#vMakeBtn');
  await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 });
  const res = await page.evaluate(async () => {
    const proto = CanvasRenderingContext2D.prototype, real = proto.isContextLost; let t0 = 0, notes = [];
    proto.isContextLost = function () { if (this.canvas.width !== 1080 || this.canvas.height !== 1920) return real ? real.call(this) : false; t0 = t0 || performance.now(); return performance.now() - t0 > 3000; };
    const n = document.querySelector('#vnote'), mo = new MutationObserver(() => notes.push(n.textContent)); mo.observe(n, { childList: true, characterData: true, subtree: true });
    await TripEdit.A.vExport(); mo.disconnect();
    const b = TripEdit.V.out?.blob; if (!b) return { notes };
    const u8 = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
    return { b64: btoa(s), name: TripEdit.V.out.name, total: TripEdit.V.plan.total, notes };
  });
  console.log('notes', res.notes.filter(Boolean));
  if (!res.b64) { fail('no export'); await browser.close(); return; }
  const f = path.join(OUT, 'lowmem-' + res.name); fs.writeFileSync(f, Buffer.from(res.b64, 'base64'));
  const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height:packet=pts_time', '-of', 'csv=p=0', f]).toString().trim().split('\n');
  const wh = probe.find(l => /^\d+,\d+$/.test(l)), last = Math.max(...probe.filter(l => /^[\d.]+$/.test(l)).map(Number));
  console.log('size', wh, 'last video frame', last, 'reel', res.total);
  if (wh !== '720,1280') fail('expected a 720x1280 retry, got ' + wh); else console.log('ok: retried at 720p');
  if (!res.notes.some(t => /short of memory/.test(t))) fail('no note about the retry'); else console.log('ok: told the user');
  if (last < res.total - 1) fail('picture stops early'); else console.log('ok: picture runs to the end');
  if (errs.length) fail(errs.join(' | '));
  await browser.close();
})();
