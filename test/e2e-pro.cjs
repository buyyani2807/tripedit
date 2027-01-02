// Photo editor: Colour looks, Colour & light, B&W, Light effects, Dress & backdrop, Sharpen a soft photo. Needs the 8091 server
// (python3 -m http.server 8091 -d public). Uses the template pictures in public/tpl, so no photos to fetch. Writes screenshots to OUT.
const { chromium } = require('playwright');
const PT = require('./_tools.cjs');
const path = require('path'), fs = require('fs'), OUT = process.env.OUT || '/tmp', TPL = path.join(__dirname, '../public/tpl');
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
// a 5-step look: fn maps [r, g, b] (0..1) to a new colour
const cube = (title, fn, n = 5) => { let s = `# made by the test\nTITLE "${title}"\nLUT_3D_SIZE ${n}\n`; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) s += fn([r, g, b].map(v => v / (n - 1))).map(v => v.toFixed(5)).join(' ') + '\n'; return s; };
const file = (name, text) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) });
const setup = async (b, vp, photos) => {
  const page = await b.newPage({ viewport: vp, deviceScaleFactor: 2 }), errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|TensorFlow Lite/.test(m.text())) errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' }); await page.evaluate(() => localStorage.setItem('tripedit:plan', 'premium'));
  await page.evaluate(() => { const T = TripEdit; window.cur = () => T.itemById(T.S.edit.id);
    window.saved = async (strip, it = cur()) => { const r = await T.renderPhoto(it, T.S.project, 0, !!strip), m = await createImageBitmap(r.blob), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const x = c.getContext('2d'); x.drawImage(m, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
    window.diff = (a, b, [x0, y0, x1, y1] = [0, 0, 1, 1]) => { let s = 0, n = 0; for (let y = Math.floor(y0 * a.height); y < y1 * a.height; y++) for (let x = Math.floor(x0 * a.width); x < x1 * a.width; x++) { const i = (y * a.width + x) * 4; for (let k = 0; k < 3; k++) s += Math.abs(a.data[i + k] - b.data[i + k]); n += 3; } return s / n; };
    window.mean = a => { const s = [0, 0, 0]; for (let i = 0; i < a.data.length; i += 4) for (let k = 0; k < 3; k++) s[k] += a.data[i + k]; return s.map(v => v / (a.data.length / 4)); }; });
  const open = async f => { await page.evaluate(() => { TripEdit.S.project = null; TripEdit.A.go({ v: 'home' }); }); await page.setInputFiles('#photoPicker', f); if (Array.isArray(f)) { await page.waitForFunction(n => TripEdit.S.project?.items.filter(i => i.status === 'done').length === n, f.length, { timeout: 30000 }); await page.waitForTimeout(500); await page.evaluate(() => TripEdit.A.edit({ id: TripEdit.S.project.items[0].id })); } await page.waitForSelector('#ec', { timeout: 30000 }); await page.evaluate(async () => { cur().enhOff = true; window.base = await saved(); }); };
  await open(photos);
  return { page, errs, open, tool: async t => { await PT.open(page, t); await page.waitForTimeout(250); } };
};
const idle = page => page.waitForFunction(() => document.querySelector('#busy')?.hidden !== false, null, { timeout: 90000 }).then(() => page.waitForTimeout(500));
const load = async (page, act, f) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click(`[data-act=${act}]`)]); await c.setFiles(f); await page.waitForTimeout(700); await idle(page); };
const PHONE = { width: 390, height: 844 }, tpl = n => path.join(TPL, n + '.webp');

const looks = async b => {
  const { page, errs, tool } = await setup(b, PHONE, ['campus', 'rome', 'lake'].map(tpl)); await tool('looks'); const undoTo = () => page.click('[data-act=lkUse][data-k=""]').then(() => idle(page));
  ok(await page.evaluate(() => TripEdit.S.project.items.length) === 3, 'three photos in the project');
  await load(page, 'lkFile', file('same.cube', cube('Same', c => c))); let r = await page.evaluate(async () => [cur().edit.look.id, diff(await saved(), base)]); ok(r[0] && r[1] < 1, 'a look that changes nothing changes nothing: ' + r[1].toFixed(2));
  await load(page, 'lkFile', file('swap.cube', cube('Red and blue swapped', ([r, g, b]) => [b, g, r]))); await page.locator('[data-k="look.amt"]').fill('1'); await page.waitForTimeout(600);
  r = await page.evaluate(async () => [mean(base), mean(await saved()), diff(await saved(true), base)]); ok(Math.abs(r[0][0] - r[1][2]) < 2 && Math.abs(r[0][2] - r[1][0]) < 2, 'the look maps colours the right way round'); ok(r[2] < 0.05, 'export without Premium edits drops it');
  ok(await page.locator('[data-act=lkUse]').count() === 3, 'both looks are in the list'); await page.screenshot({ path: OUT + '/pro-looks-phone.png' });
  const id = await page.evaluate(() => cur().edit.look.id); await load(page, 'lkFile', file('preset.xmp', '<x:xmpmeta/>')); ok(/isn’t a \.cube/.test(await page.textContent('body')) && await page.evaluate(() => cur().edit.look.id) === id, 'a file that is not a look is refused, the photo stays as it was');
  // match another photo in the project
  await undoTo(); await page.click('[data-act=lkMatch] >> nth=0'); await page.waitForTimeout(800); await idle(page); await page.locator('[data-k="look.amt"]').fill('1'); await page.waitForTimeout(500);
  r = await page.evaluate(async () => { const o = TripEdit.S.project.items.find(i => i.id !== cur().id), t = mean(await saved(false, o)), d = m => m.reduce((s, v, k) => s + Math.abs(v - t[k]), 0); return [d(mean(base)), d(mean(await saved()))]; }); ok(r[1] < r[0] * 0.6, `matching moves the colours towards the other photo: ${r.map(v => v.toFixed(0))}`);
  // the whole album, and back
  const others = () => page.evaluate(() => TripEdit.S.project.items.filter(i => i.id !== cur().id).map(i => i.edit?.look?.id || ''));
  await page.evaluate(() => { const o = TripEdit.S.project.items.find(i => i.id !== cur().id); o.edit = { ...TripEdit.defEdit(), geo: { ...TripEdit.defEdit().geo, flip: true } }; }); const want = await page.evaluate(() => cur().edit.look.id);
  await page.click('[data-act=lkAll]'); await page.click('#lkY'); await page.waitForSelector('[data-act=lkUndoAll]', { timeout: 30000 }); await idle(page); ok((await others()).every(v => v === want), 'every photo has the look'); ok(await page.evaluate(() => TripEdit.S.project.items.find(i => i.id !== cur().id).edit.geo.flip) === true, 'their own crops stay');
  await page.click('[data-act=lkUndoAll]'); await page.waitForSelector('[data-act=lkUndoAll]', { state: 'detached', timeout: 30000 }); await idle(page); ok((await others()).every(v => !v), 'undone on the others');
  // removed from the list: photos using it keep it; the list survives a reload
  await page.click('[data-act=lkDel]'); await page.waitForTimeout(500); ok(await page.evaluate(async () => diff(await saved(), base)) > 2, 'a removed look stays on the photo using it');
  await page.reload(); await page.waitForSelector('#photoPicker', { state: 'attached' }); await page.evaluate(() => { TripEdit.S.project = null; TripEdit.A.go({ v: 'home' }); }); await page.setInputFiles('#photoPicker', tpl('hills')); await page.waitForSelector('#ec'); await tool('looks'); await page.waitForTimeout(500);
  ok(/Red and blue swapped/.test(await page.textContent('.colchips')), 'looks are still there after a reload, in another project'); ok(!errs.length, 'looks: no errors ' + JSON.stringify(errs)); await page.close();
};
const light = async b => {
  const { page, errs, tool } = await setup(b, PHONE, tpl('campus'));
  await page.evaluate(async () => { for (const k of ['look', 'pro', 'bw', 'lite', 'fab', 'deb']) delete cur().edit[k]; TripEdit.viewEdit(); window.base = await saved(); }); ok(true, 'a photo saved before these tools existed opens');
  await tool('pro'); for (const k of ['clear', 'golden', 'bridal'].filter(Boolean)) { if (!await page.locator(`[data-act=pxPro][data-k=${k}]`).count()) { ok(false, 'no look ' + k); continue; } await page.click(`[data-act=pxPro][data-k=${k}]`); await page.waitForTimeout(200); await idle(page); ok(await page.evaluate(async () => diff(await saved(), base)) > 1, 'colour & light: ' + k); }
  await page.locator('[data-k="pro.golden"]').fill('1'); await page.waitForTimeout(600); let r = await page.evaluate(async () => [mean(base), mean(await saved())]); ok(r[1][0] - r[1][2] > r[0][0] - r[0][2] + 8, 'golden hour is warmer'); await page.screenshot({ path: OUT + '/pro-light-phone.png' });
  await page.click('[data-act=pxPro][data-k=none]'); await idle(page); ok(await page.evaluate(async () => diff(await saved(), base)) < 0.05, 'off is off');
  await tool('bw'); await page.click('[data-act=pxBw][data-k=portrait]'); await page.waitForTimeout(200); await idle(page); r = await page.evaluate(async () => { const a = await saved(); let m = 0; for (let i = 0; i < a.data.length; i += 4) m += Math.abs(a.data[i] - a.data[i + 2]); return m / (a.data.length / 4); }); ok(r < 1, 'black and white has no colour');
  await page.locator('[data-k="bw.b"]').fill('-1'); await page.waitForTimeout(400); await page.locator('[data-k="bw.b"]').scrollIntoViewIfNeeded(); await page.screenshot({ path: OUT + '/pro-bw-phone.png' });
  r = await page.evaluate(async () => { const e = cur().edit, a = await saved(); e.bw.b = 1; const c = await saved(); return [diff(a, c, [0.36, 0.7, 0.56, 0.98]), diff(a, c, [0.62, 0.7, 0.95, 0.95])]; }); ok(r[0] > r[1] * 2, `the blue slider moves the jeans, not the path: ${r.map(v => v.toFixed(1))}`);
  await page.click('[data-act=pxTone][data-k=sepia]'); await page.waitForTimeout(400); r = await page.evaluate(async () => mean(await saved())); ok(r[0] > r[2] + 8, 'sepia tone'); await page.click('[data-act=editUndo]'); await page.waitForTimeout(400); ok(await page.evaluate(() => cur().edit.bw.tone !== 'sepia'), 'undo'); await page.click('[data-act=pxBw][data-k=none]'); await idle(page);
  await tool('lights'); for (const k of ['rays', 'bokeh', 'fog', 'sparkle', 'marigold', 'petals']) {
    await page.click(`[data-act=pxLite][data-k=${k}]`); await page.waitForFunction(k => cur().edit.lite.k === k, k, { timeout: 90000 }); await page.waitForTimeout(200); await idle(page);
    await page.evaluate(() => { cur().edit.lite.amt = 1; }); r = await page.evaluate(async () => { const a = await saved(); return [diff(a, base, [0.41, 0.35, 0.56, 0.62]), diff(a, base)]; }); ok(r[1] > 0.2 && r[0] < Math.max(0.6, r[1] * 0.6), `${k}: scene ${r[1].toFixed(2)}, person ${r[0].toFixed(2)}`); if (k === 'bokeh') await page.screenshot({ path: OUT + '/pro-lights-phone.png' });
  }
  await page.click('[data-act=pxLite][data-k=rays]'); await idle(page); const B = await page.locator('#em').boundingBox(); await page.mouse.click(B.x + B.width * 0.2, B.y + B.height * 0.25); await page.waitForTimeout(500); ok(await page.evaluate(() => Math.abs(cur().edit.lite.x - 0.2) < 0.1), 'tapping moves the sun');
  await tool('crop'); await page.click('[data-act=geoTurn][data-k="90"]'); await page.waitForTimeout(600); r = await page.evaluate(async () => { const e = cur().edit; e.lite.k = 'bokeh'; e.lite.amt = 1; const on = await saved(); e.lite.k = 'none'; const off = await saved(); return [diff(on, off, [0.38, 0.41, 0.65, 0.56]), diff(on, off)]; }); ok(r[0] < r[1] * 0.6, `the person is still in front after a quarter turn: ${r.map(v => v.toFixed(2))}`);
  // free plan: a note, and an export without them
  await page.evaluate(() => { cur().edit.lite.k = 'petals'; cur().edit.bw.k = 'portrait'; localStorage.removeItem('tripedit:plan'); TripEdit.viewEdit(); }); ok(await page.locator('.note.warn').count() > 0, 'free plan sees the Premium note: ' + (await page.textContent('.note.warn')).slice(0, 90));
  for (const t of ['looks', 'pro', 'bw', 'lights', 'portrait', 'noise']) { await tool(t); if (!await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) ok(false, t + ' is wider than the phone'); } ok(!errs.length, 'light: no errors ' + JSON.stringify(errs)); await page.close();
};
const fabric = async b => {
  const { page, errs, open, tool } = await setup(b, PHONE, tpl('coat')); await tool('portrait'); await page.click('[data-act=ePTab][data-v=fab]'); await page.click('[data-act=pxFab][data-k=dress]'); await page.waitForFunction(() => cur().edit.fab.dress > 0, null, { timeout: 90000 }); await page.waitForTimeout(300); await idle(page);
  const zones = () => page.evaluate(async () => { const a = await saved(); return [diff(a, base, [0.36, 0.15, 0.55, 0.55]), diff(a, base, [0.62, 0.05, 0.74, 0.5])]; }); let r = await zones(); ok(r[0] > 0.25 && r[1] < r[0] / 2, `clothes only: ${r.map(v => v.toFixed(2))}`); await page.screenshot({ path: OUT + '/pro-fabric-phone.png' });
  await page.click('[data-act=pxFab][data-k=dress]'); await page.waitForTimeout(300); await page.click('[data-act=pxFab][data-k=wall]'); await page.waitForTimeout(300); await idle(page); r = await zones(); ok(r[1] > 0.25 && r[0] < r[1] / 2, `backdrop only: ${r.map(v => v.toFixed(2))}`);
  // a photo blurred on purpose comes back closer to the real one
  const soft = await page.evaluate(async () => { const src = base, W = src.width, H = src.height, k = [], s = 1.6; for (let i = -5; i <= 5; i++) k.push(Math.exp(-i * i / (2 * s * s))); const t = k.reduce((a, v) => a + v); let a = Float32Array.from(src.data);
    for (const st of [4, W * 4]) { const o = new Float32Array(a.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) { let v = 0; for (let j = -5; j <= 5; j++) { const X = st === 4 ? Math.min(W - 1, Math.max(0, x + j)) : x, Y = st === 4 ? y : Math.min(H - 1, Math.max(0, y + j)); v += a[(Y * W + X) * 4 + c] * k[j + 5]; } o[(y * W + x) * 4 + c] = v / t; } a = o; }
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').putImageData(new ImageData(Uint8ClampedArray.from(a), W, H), 0, 0); window.sharp = src; return c.toDataURL('image/png').split(',')[1]; });
  await open({ name: 'soft.png', mimeType: 'image/png', buffer: Buffer.from(soft, 'base64') }); await tool('noise'); await page.waitForFunction(() => TripEdit.S.edit.loupe?.blur != null, null, { timeout: 30000 }); console.log('measured blur', await page.evaluate(() => TripEdit.S.edit.loupe.blur));
  await page.click('[data-act=pxDeb]'); await page.waitForTimeout(300); await idle(page); r = await page.evaluate(async () => { const p = a => { let s = 0; for (let i = 0; i < a.data.length; i += 4) for (let k = 0; k < 3; k++) s += (a.data[i + k] - sharp.data[i + k]) ** 2; return 10 * Math.log10(65025 / (s / (a.data.length * 0.75))); }; return [p(base), p(await saved()), cur().edit.deb.s * base.width]; }); ok(r[1] > r[0] + 1.5, `sharpened is closer to the real photo: ${r.map(v => v.toFixed(1))}`);
  await page.locator('[data-act=pxDeb]').scrollIntoViewIfNeeded(); await page.screenshot({ path: OUT + '/pro-sharpen-phone.png' }); ok(!errs.length, 'fabric and sharpen: no errors ' + JSON.stringify(errs)); await page.close();
};
const desktop = async b => { const { page, errs, tool } = await setup(b, { width: 1280, height: 860 }, tpl('rome')); await tool('bw'); await page.click('[data-act=pxBw][data-k=sky]'); await page.waitForTimeout(300); await idle(page); await page.screenshot({ path: OUT + '/pro-desktop.png' }); ok(!errs.length, 'desktop: no errors ' + JSON.stringify(errs)); await page.close(); };
const RUN = { looks, light, fabric, desktop }, only = process.argv[2];
(async () => { const b = await chromium.launch(); await Promise.all(Object.entries(RUN).filter(([k]) => !only || k === only).map(([k, f]) => f(b).catch(e => ok(false, k + ': ' + e.message)))); await b.close(); })();
