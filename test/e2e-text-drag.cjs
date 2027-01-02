// Video editor: moving text by touch on a phone. Panel open (small preview), a near miss, panel closed (the preview must not shrink
// mid-drag), while playing, and its bar on the timeline; a tap still opens the panel; undo puts it back. Plus a mouse on a desktop.
// Needs a server for public/ (BASE, default http://localhost:8091) and any 8 s clip with sound at CLIP (default /tmp/vt/a.webm).
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const BASE = process.env.BASE || 'http://localhost:8091', CLIP = process.env.CLIP || '/tmp/vt/a.webm', OUT = process.env.OUT || '/tmp';
const check = (ok, m) => { console.log(ok ? 'ok:' : 'FAIL', m); if (!ok) process.exitCode = 1; }, near = (a, b, e = 0.03) => Math.abs(a - b) <= e;
async function open(b, opt) {
  const page = await b.newPage(opt); page.on('pageerror', e => check(false, 'page error ' + e.message));
  await page.goto(BASE + '/index.html'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.ctile[data-act=vPlainOpen]')]); await fc.setFiles([CLIP]);
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 }); await page.waitForTimeout(1000);
  await page.click('.vedbar [data-b=text]'); await page.click('.vedbar [data-act=vAddText]'); await page.fill('#dlgIn', 'Goa trip'); await page.click('#dlgOk'); await page.waitForTimeout(600); return page;
}
const st = page => page.evaluate(() => { const V = TripEdit.V, L = V.layers[0], q = s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && { x: r.x, y: r.y, w: r.width, h: r.height }; }; return { x: L.x, y: L.y, t0: L.t0, t1: L.t1, tlT: V.tlT, play: !!V.player, hist: V.hist.length, sheet: !!document.querySelector('.vsheet'), c: q('#vpv'), bar: q('.tly[data-act=vLSel]'), sc: document.querySelector('#tlS').scrollLeft }; });
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await open(b, { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true }), cdp = await page.context().newCDPSession(page);
    const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const drag = async (x, y, dx, dy) => { await T('touchStart', x, y); for (let i = 1; i <= 8 && (dx || dy); i++) { await T('touchMove', x + dx * i / 8, y + dy * i / 8); await page.waitForTimeout(16); } await T('touchEnd'); await page.waitForTimeout(500); };
    // drag the text by (dx, dy) of the picture, starting (ox, oy) px away from its middle
    const move = async (dx, dy, ox = 0, oy = 0) => { const s = await st(page); await drag(s.c.x + s.x * s.c.w + ox, s.c.y + s.y * s.c.h + oy, dx * s.c.w, dy * s.c.h); return [s, await st(page)]; };
    const moved = (s, e, dx, dy) => near(e.x - s.x, dx) && near(e.y - s.y, dy), say = (s, e) => `(${s.x.toFixed(2)}, ${s.y.toFixed(2)}) to (${e.x.toFixed(2)}, ${e.y.toFixed(2)})`;
    await page.screenshot({ path: `${OUT}/text-drag-panel.png` });
    let [s, e] = await move(-0.2, 0.2); check(moved(s, e, -0.2, 0.2) && e.sheet && e.hist === s.hist + 1, `panel open: ${say(s, e)}, preview ${Math.round(s.c.w)}x${Math.round(s.c.h)}`);
    [s, e] = await move(0.2, -0.1, 30, 60); check(moved(s, e, 0.2, -0.1), `panel open, finger well off the text: ${say(s, e)}`);
    await page.click('#vUndoBtn'); await page.waitForTimeout(600); e = await st(page); check(near(e.x, s.x) && near(e.y, s.y), 'undo puts it back');
    if (e.sheet) await page.click('.vsok'); await page.waitForTimeout(400);
    [s, e] = await move(0.15, 0.15, 0, 16); check(moved(s, e, 0.15, 0.15) && !e.sheet && near(e.c.w, s.c.w, 1), `panel closed, a near miss: ${say(s, e)}, preview stays ${Math.round(e.c.w)} wide`);
    [s, e] = await move(0, 0); check(e.sheet && !e.play && e.hist === s.hist && moved(s, e, 0, 0), 'a tap opens the Text panel, moves nothing and does not start playing');
    await page.click('.vsok'); await page.waitForTimeout(400); await page.click('#vPlayBtn'); await page.waitForFunction(() => TripEdit.V.player?.playing, null, { timeout: 15000 }); await page.waitForTimeout(500);
    [s, e] = await move(-0.1, -0.2); check(s.play && !e.play && moved(s, e, -0.1, -0.2), `while playing: stops and moves ${say(s, e)}`);
    s = await st(page); await drag(s.bar.x + 30, s.bar.y + 12, -40, 0); e = await st(page); check(e.t0 === s.t0 && e.sc !== s.sc, 'swiping over a bar that is not selected still scrolls the timeline');
    await page.evaluate(() => { document.querySelector('#tlS').scrollLeft = 20; }); await page.waitForTimeout(500); s = await st(page); await drag(s.bar.x + 60, s.bar.y + 12, 0, 0);
    s = await st(page); await drag(s.bar.x + 60, s.bar.y + 12, 112, 0); e = await st(page); check(near(e.t0 - s.t0, 2, 0.1) && near(e.t1 - e.t0, 3, 0.02) && e.tlT >= e.t0 && e.tlT < e.t1, `bar on the timeline: from ${s.t0.toFixed(1)} s to ${e.t0.toFixed(1)} s, still ${(e.t1 - e.t0).toFixed(1)} s long, white line on it`);
    await page.screenshot({ path: `${OUT}/text-drag-bar.png` }); await page.close();

    const d = await open(b, { viewport: { width: 1280, height: 800 } }), mouse = async (x, y, dx, dy) => { await d.mouse.move(x, y); await d.mouse.down(); await d.mouse.move(x + dx, y + dy, { steps: 6 }); await d.mouse.up(); await d.waitForTimeout(500); };
    await d.click('.vsok'); await d.waitForTimeout(300); s = await st(d); await mouse(s.c.x + s.x * s.c.w, s.c.y + s.y * s.c.h, 0.2 * s.c.w, 0.2 * s.c.h); e = await st(d); check(moved(s, e, 0.2, 0.2), `desktop, mouse: ${say(s, e)}`);
    await mouse(e.bar.x + 60, e.bar.y + 12, 56, 0); s = e; e = await st(d); check(near(e.t0 - s.t0, 1, 0.1), `desktop, bar with the mouse: ${s.t0.toFixed(1)} s to ${e.t0.toFixed(1)} s`);
  } catch (e) { check(false, e.message.slice(0, 400)); }
  await b.close();
})();
