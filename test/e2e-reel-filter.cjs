// Trip highlights: filters on phones whose canvas ignores ctx.filter (iPhone Safari). Every kind of shot and every template
// layout is drawn both ways and compared, then a black-and-white reel is saved on a page whose canvas ignores filters.
// Needs the 8091 server for public/, python3 test/make_story.py /tmp/story, test/make_smart.py /tmp/smart, and ffmpeg. PART=frames|export runs one half.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DIR = process.env.STORY || '/tmp/story', OUT = process.env.OUT || '/tmp', PART = process.env.PART;
const check = (ok, m) => { console.log(ok ? 'ok:' : 'FAIL', m); if (!ok) process.exitCode = 1; };
const deaf = () => Object.defineProperty(CanvasRenderingContext2D.prototype, 'filter', { configurable: true, get: () => 'none', set() { } }); // as on the iPhone
async function open(b, init) {
  const page = await b.newPage({ viewport: { width: 390, height: 844 } }); page.setDefaultTimeout(30000); if (init) await page.addInitScript(init);
  page.on('pageerror', e => check(false, 'page error ' + e.message)); page.on('console', m => { if (/^filter /.test(m.text())) check(false, m.text()); });
  await page.goto('http://localhost:8091/index.html'); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view); await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
  const files = [...fs.readdirSync(path.join(DIR, 'mixed')).filter(f => /jpg$/.test(f)).slice(0, 7), 'VID_2001.webm', 'VID_2002.webm'].map(f => path.join(DIR, 'mixed', f)).concat(process.env.PANO || '/tmp/smart/pano.jpg'); await page.setInputFiles('#picker', files);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done').length === n && !TripEdit.S.running, files.length, { timeout: 60000 });
  await page.click('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view)); if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 60000 }); await page.click('[data-act=bestDone]'); }
  await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length); return page;
}
const parts = {
  async frames(b) {
    const page = await open(b);
    const r = await page.evaluate(async deafSrc => {
      const P = TripEdit.S.project, W = 270, H = 480, D = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'filter'), deaf = eval(deafSrc), out = [];
      const ph = P.items.find(i => i.type === 'photo'), wide = P.items.find(i => i.type === 'photo' && i.w > i.h * 2.1), ph2 = P.items.filter(i => i.type === 'photo')[1], vd = P.items.find(i => i.type === 'video'), base = { dur: 2, in: 0.5 };
      const cases = [['photo', { id: ph.id, fill: true, mv: 'in' }], ['photo whole', { id: wide.id, mv: 'in' }], ['photo pan', { id: wide.id, mv: 'panL' }], ['clip filling', { id: vd.id, fill: true }], ['clip whole', { id: vd.id }], ...['cam', 'strips', 'duo', 'grid', 'polaroid', 'nest', 'film'].map(l => [l, { id: ph.id, fill: true, lay: l }]), ['clip in grid', { id: vd.id, fill: true, lay: 'grid' }]];
      const keep = P.reel.segs;
      for (const [name, s] of cases) {
        P.reel.segs = [{ ...base, ...s }, { ...base, id: ph2.id, fill: true }, { ...base, id: vd.id, fill: true }];
        const c = document.createElement('canvas'); c.width = W; c.height = H; const p = new TripEdit.ReelPlayer(c, P, {}), i = p.tl.findIndex(x => !x.map); for (let k = i; k < i + 3; k++) await p.seg(k);
        const seg = p.tl[i], res = p.done.get(i), px = look => { seg.look = look; p.look = null; p.tl[i + 1].look = p.tl[i + 2].look = look; c.getContext('2d', { willReadFrequently: true }).clearRect(0, 0, W, H); p.drawSeg(res, seg, 0.8, i); return c.getContext('2d').getImageData(0, 0, W, H).data; };
        const diff = (a, z) => { let t = 0; for (let k = 0; k < a.length; k++) t += Math.abs(a[k] - z[k]); return +(t / a.length).toFixed(2); }, col = a => { let t = 0; for (let k = 0; k < a.length; k += 4) t += Math.max(a[k], a[k + 1], a[k + 2]) - Math.min(a[k], a[k + 1], a[k + 2]); return +(t / a.length * 4).toFixed(1); };
        const plain = px('none').slice(), n1 = px('mono').slice(), v1 = px('vivid').slice(); deaf(); window.TripEditGL = true;
        const n2 = px('mono').slice(), v2 = px('vivid').slice(); window.TripEditGL = false; Object.defineProperty(CanvasRenderingContext2D.prototype, 'filter', D);
        out.push({ name, fit: !!res.fit, pan: !!res.pan, plain: col(plain), mono: col(n1), monoGL: col(n2), dMono: diff(n1, n2), dViv: diff(v1, v2), moved: diff(plain, v1) }); p.cleanup();
      }
      P.reel.segs = keep; return out;
    }, `(${deaf})`);
    check(r[1].fit && r[2].pan && r[4].fit, 'whole and panned shots are among them');
    for (const x of r) check(x.plain > 8 && x.monoGL < 3 && x.mono < 3 && x.dMono < 2 && x.dViv < 2 && x.moved > 2 * x.dViv, JSON.stringify(x));
    await page.close();
  },
  async export(b) {
    const page = await open(b, deaf);
    const o = await page.evaluate(async () => {
      const P = TripEdit.S.project; P.reel.look = 'mono'; P.settings.sound = 'none'; const c = document.createElement('canvas'); c.width = 540; c.height = 960; const p = new TripEdit.ReelPlayer(c, P, { maxLen: 9 }), b = await p.play({ record: true });
      const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { b64: btoa(s), total: p.total, map: p.tl.filter(x => x.map).map(x => [x.start, x.start + x.dur]) };
    });
    const f = `${OUT}/reel-mono.video`; fs.writeFileSync(f, Buffer.from(o.b64, 'base64')); const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', 'fps=2,scale=54:96', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 }), N = 54 * 96 * 3, col = [];
    for (let k = 0; k + N <= raw.length; k += N) { let t = 0; for (let j = k; j < k + N; j += 3) t += Math.max(raw[j], raw[j + 1], raw[j + 2]) - Math.min(raw[j], raw[j + 1], raw[j + 2]); col.push(+(t / N * 3).toFixed(1)); }
    const own = col.filter((_, k) => !o.map.some(([a, z]) => k / 2 >= a - 0.5 && k / 2 <= z + 0.8)); check(own.length > 6 && own.every(x => x < 6), `saved black-and-white reel has no colour, ${o.total.toFixed(1)} s: ${own.join(' ')}`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', f, '-vf', 'fps=1,scale=180:-2,tile=6x1', '-frames:v', '1', `${OUT}/reel-mono.png`]); await page.close();
  }
};
(async () => { const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); try { for (const k of PART ? [PART] : Object.keys(parts)) await parts[k](b); } catch (e) { check(false, e.message); } await b.close(); })();
