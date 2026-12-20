// Reel Studio text, stickers and canvas: add, style, drag, undo, change shape and background, export. Needs the 8091 server and clips.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const path = require('path'), OUT = process.env.OUT || '/tmp';
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
  await page.goto('http://localhost:8091/index.html#studio'); await page.waitForSelector('#vpick', { state: 'attached' });
  await page.evaluate(() => { TripEdit.V.asr = async () => ({ chunks: [] }); TripEdit.V.opt.cap = 'off'; TripEdit.V.opt.preset = 'reels'; TripEdit.V.opt.bg = ''; });
  await page.setInputFiles('#vpick', ['broll1.webm', 'broll2.webm', 'photo1.jpg'].map(f => path.join('/home/user/vtest', f)));
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 }); await page.click('[data-act=vEdClose]'); // these checks use the classic layout; test/e2e-editor.cjs covers the full-screen editor
  await page.evaluate(() => { TripEdit.V.tlT = 1; });
  await page.click('[data-act=vAddText]'); await page.fill('#dlgIn', 'Goa in 30 seconds'); await page.click('#dlgOk'); await page.waitForTimeout(300);
  await page.click('[data-act=vLSet][data-k=anim][data-v=wave]'); await page.click('[data-act=vLSet][data-k=style][data-v=neon]'); await page.click('[data-act=vLSet][data-k=color][data-v="#2fe0c2"]');
  await page.click('[data-act=vLSel][data-id=""]');
  await page.click('[data-act=vTool][data-t=stk]'); await page.click('[data-act=vAddStk][data-v="🔥"]');
  await page.click('[data-act=vTool][data-t=stk]'); await page.click('[data-act=vAddBadge] >> nth=1');
  let L = await page.evaluate(() => TripEdit.V.layers.map(l => [l.kind, l.text, l.anim, l.style, +l.t0.toFixed(2), +l.x.toFixed(2), +l.y.toFixed(2)]));
  console.log('layers', JSON.stringify(L)); if (L.length !== 3) fail('layers not added');
  // drag the text layer on the preview
  await page.evaluate(() => { document.querySelector('#vpv').scrollIntoView({ block: 'center' }); TripEdit.V.tlT = 1.6; TripEdit.V.poster.frame(1.6, false); });
  await page.waitForTimeout(400);
  const box = await page.evaluate(() => { const c = document.querySelector('#vpv').getBoundingClientRect(), lb = TripEdit.V.poster.lboxes.find(b => TripEdit.V.layers.find(l => l.id === b.id).kind === 'text' && TripEdit.V.layers.find(l => l.id === b.id).style === 'neon'); return lb && { x: c.left + (lb.x + lb.w / 2) * c.width, y: c.top + (lb.y + lb.h / 2) * c.height, w: c.width, h: c.height }; });
  if (!box) fail('no hit box for text'); else {
    await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x, box.y + box.h * 0.3, { steps: 5 }); await page.mouse.up();
    const y = await page.evaluate(() => TripEdit.V.layers[0].y); console.log('dragged y', y.toFixed(2)); if (y < 0.6) fail('drag did not move text');
  }
  await page.click('[data-act=vUndo]'); const y2 = await page.evaluate(() => TripEdit.V.layers[0]?.y); console.log('undo y', y2?.toFixed(2)); if (!(y2 < 0.5)) fail('undo drag');
  await page.evaluate(() => { TripEdit.V.tlT = 2.2; TripEdit.V.lsel = null; TripEdit.A.vLSel({ id: TripEdit.V.layers[0].id }); }); await page.waitForTimeout(2500); await page.evaluate(() => TripEdit.V.poster.frame(2.2, false)); await page.screenshot({ path: OUT + '/layers.png' });
  // canvas: square with blur, then 4:5 with gradient
  await page.click('[data-act=vLSel][data-id=""]').catch(() => {});
  await page.click('[data-act=vTool][data-t=canvas]'); await page.click('[data-act=vCanvas][data-v=square]'); await page.click('[data-act=vTool][data-t=canvas]').catch(() => {});
  let cv = await page.evaluate(() => [document.querySelector('#vpv').width, document.querySelector('#vpv').height, TripEdit.V.opt.preset]); console.log('canvas', cv); if (cv[0] !== cv[1]) fail('square canvas');
  if (!(await page.$('[data-act=vBg]'))) await page.click('[data-act=vTool][data-t=canvas]');
  await page.click('[data-act=vBg][data-v=grad]'); await page.waitForTimeout(800); await page.screenshot({ path: OUT + '/canvas.png' });
  const ex = await page.evaluate(async () => { await TripEdit.A.vExport(); return TripEdit.V.out ? TripEdit.V.out.name : null; });
  console.log(ex ? 'ok: export ' + ex : 'FAIL export');
  await page.evaluate(() => { TripEdit.V.opt.preset = 'reels'; TripEdit.V.opt.bg = ''; localStorage.removeItem('tripedit:studio'); });
  console.log(errs.length ? 'FAIL errors ' + JSON.stringify(errs) : 'ok: no errors'); await b.close();
})();
