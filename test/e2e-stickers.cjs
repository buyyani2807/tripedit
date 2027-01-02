// Video editor: moving stickers, photo stickers (cut-out), Keeps moving, slim font and the extra shapes, on a phone-sized screen.
// Needs a server for public/ (BASE, default http://localhost:8091), an 8 s clip with sound at CLIP (default /tmp/vt/a.webm) and, for the
// cut-out by tap, any photo with a clear object in its middle at PHOTO (default /tmp/vt/photo.jpg).
const { chromium } = require('/opt/node-tools/node_modules/playwright'), fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:8091', CLIP = process.env.CLIP || '/tmp/vt/a.webm', PHOTO = process.env.PHOTO || '/tmp/vt/photo.jpg', OUT = process.env.OUT || '/tmp';
const check = (ok, m) => { console.log(ok ? 'ok:' : 'FAIL', m); if (!ok) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await b.newPage({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); page.on('pageerror', e => check(false, 'page error ' + e.message));
    await page.goto(BASE + '/index.html'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.ctile[data-act=vPlainOpen]')]); await fc.setFiles([CLIP]);
    await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 }); await page.waitForTimeout(800);
    const open = async () => { if (await page.$('.vsok')) { await page.click('.vsok'); await page.waitForTimeout(150); } await page.click('.vedbar [data-t=stk]'); await page.waitForTimeout(400); };
    const last = () => page.evaluate(() => { const L = TripEdit.V.layers.at(-1); return L && JSON.parse(JSON.stringify(L)); });
    // what the preview shows at time t, as a small grey picture
    const pic = t => page.evaluate(t => { const p = TripEdit.V.poster, c = document.createElement('canvas'); c.width = 54; c.height = 96; const L = TripEdit.V.layers.at(-1); p.ctx.clearRect(0, 0, p.W, p.H); p.layer(L, t); const x = c.getContext('2d'); x.drawImage(p.ctx.canvas, 0, 0, 54, 96); return [...x.getImageData(0, 0, 54, 96).data]; }, t);
    const diff = (a, b) => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 24), 0);
    await open(); const n = await page.$$eval('.vart canvas', cs => cs.map(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 3; i < d.length; i += 4) k += d[i] > 40; return [c.dataset.art, k]; })); check(n.length === 20 && n.every(x => x[1] > 800), `${n.length} moving stickers, all drawn in their buttons ${JSON.stringify(n.filter(x => x[1] <= 800))}`);
    await page.screenshot({ path: `${OUT}/stk-panel.png` });
    for (const [art] of n) { await open(); await page.click(`[data-act=vAddArt][data-v=${art}]`); await page.waitForTimeout(60); const L = await last(), base = await pic(L.t0 + 1.1), once = ['circle', 'crew', 'arrow'].includes(art); let d = 0; for (const t of once ? [0.05, 0.1] : [1.45, 1.7, 2]) d = Math.max(d, diff(base, await pic(L.t0 + t))); /* these three arrive with a move, then stay (nearly) still */ check(L.art === art && d > 15, `${art}: added, moves (${d})`); await page.evaluate(() => document.querySelector('[data-act=vLDel]').click()); }
    await page.evaluate(() => { document.querySelector('#tlS').scrollLeft = 0; }); await page.waitForTimeout(400); // back to the start, so it shows for its full 3 s
    await open(); await page.click('[data-act=vAddArt][data-v=temple]'); await page.waitForTimeout(200); await page.fill('.lpanel input[type=text]', 'Yadadri temple'); await page.dispatchEvent('.lpanel input[type=text]', 'change'); await page.waitForTimeout(300); let L = await last(); check(L.text === 'Yadadri temple', 'its words can be changed'); await page.screenshot({ path: `${OUT}/stk-temple.png` });
    await page.click('[data-k=loop][data-v=spin]'); await page.waitForTimeout(200); L = await last(); { const d = diff(await pic(L.t0 + 1.9), await pic(L.t0 + 2.4)); check(L.loop === 'spin' && d > 60, `Keeps moving: spin (${L.loop}, ${d})`); }; await page.click('[data-k=loop][data-v=none]');
    // photo stickers: one with a see-through background, one cut out by tapping
    const png = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#e02020'; x.beginPath(); x.arc(170, 150, 60, 0, 7); x.fill(); return c.toDataURL().split(',')[1]; });
    await open(); let [f2] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=vAddCut]')]); await f2.setFiles([{ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }]); await page.click('#cutOk'); await page.waitForTimeout(500); L = await last();
    let m = await page.evaluate(() => { const V = TripEdit.V, L = V.layers.at(-1), i = V.pipSrc.get(L.src)?.img; return i && [i.naturalWidth, i.naturalHeight]; }); check(L.cut && m && Math.abs(m[0] - 124) < 6 && Math.abs(m[1] - 124) < 6, `see-through PNG: used as it is, empty space trimmed (${m})`);
    if (fs.existsSync(PHOTO)) {
      await open(); [f2] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=vAddCut]')]); await f2.setFiles([PHOTO]); await page.waitForTimeout(500); await page.waitForFunction(() => !/Looking/.test(document.querySelector('#cutSay').textContent), null, { timeout: 60000 });
      await page.click('#cutCv'); await page.waitForFunction(() => !document.querySelector('#cutOk').disabled, null, { timeout: 60000 }); await page.check('#cutEdge'); await page.screenshot({ path: `${OUT}/stk-cut.png` }); await page.click('#cutOk'); await page.waitForTimeout(700); L = await last(); check(L.cut && (await page.evaluate(() => TripEdit.V.layers.length)) === 3, 'photo cut out by tapping it'); await page.screenshot({ path: `${OUT}/stk-cut-added.png` });
    } else console.log('skipped: no photo at', PHOTO);
    // saved with the edit and back after a reload
    await page.waitForTimeout(3500); const before = await page.evaluate(() => JSON.stringify(TripEdit.V.layers)); await page.reload(); await page.click('[data-act=vdOpen]'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 30000 }); await page.waitForTimeout(500);
    check(await page.evaluate(x => JSON.stringify(TripEdit.V.layers.map(({ _lane, ...L }) => L)) === JSON.stringify(JSON.parse(x).map(({ _lane, ...L }) => L)) && TripEdit.V.layers.filter(L => L.cut).every(L => TripEdit.V.pipSrc.get(L.src)?.img), before), 'stickers are back after a reload');
    // shapes
    await page.click('.vedbar [data-t=canvas]'); for (const [k, r] of [['tall34', 3 / 4], ['tall23', 2 / 3], ['wide43', 4 / 3], ['wide21', 21 / 9], ['orig', 9 / 16]]) { await page.click(`[data-act=vCanvas][data-v=${k}]`); await page.waitForTimeout(250); const z = await page.evaluate(() => { const c = document.querySelector('#vpv').getBoundingClientRect(); return [c.width / c.height, document.querySelector('.vedfmt').textContent.trim()]; }); check(Math.abs(z[0] / r - 1) < 0.03, `shape ${k}: ${z[0].toFixed(2)}, says ${z[1]}`); if (k === 'tall34') await page.screenshot({ path: `${OUT}/stk-shapes.png` }); }
  } catch (e) { check(false, e.message.slice(0, 500)); }
  await b.close();
})();
