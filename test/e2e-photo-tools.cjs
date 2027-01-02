// Photo editor tools: Fit & frame, Art looks, Draw, trip stamps and emoji, text looks, teeth and eyes.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and in PHOTOS (default /tmp/ptest): beach.jpg (any landscape photo)
// and obama.jpg (a face; see make_bestshot.py for where it comes from). Writes images to OUT.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const PT = require('./_tools.cjs');
const path = require('path'), OUT = process.env.OUT || '/tmp', PH = process.env.PHOTOS || '/tmp/ptest';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|TensorFlow Lite/.test(m.text())) errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
  await page.evaluate(() => localStorage.setItem('tripedit:plan', 'premium'));
  await page.setInputFiles('#photoPicker', path.join(PH, 'beach.jpg')); await page.waitForSelector('[data-act=tool][data-t=fit]', { timeout: 60000 });
  const size = () => page.evaluate(async () => { const T = TripEdit, it = T.S.project.items[0], r = await T.renderPhoto(it, T.S.project, 0, false), bm = await createImageBitmap(r.blob); return [bm.width, bm.height]; });
  const s0 = await size(); console.log('original', s0);
  const shot = n => page.locator('#stage').screenshot({ path: `${OUT}/pt-${n}.png` });
  const tool = async t => { await PT.open(page, t); await page.waitForTimeout(300); };
  // Fit & frame
  await tool('fit'); await page.click('[data-act=fitAsp][data-v="9:16"]'); await page.waitForTimeout(300);
  let s = await size(); ok(Math.abs(s[0] / s[1] - 9 / 16) < 0.01 && s[0] === s0[0], 'fit 9:16 keeps the whole photo ' + s); await shot('fit-blur');
  await page.click('[data-act=fitAsp][data-v="1:1"]'); await page.click('[data-act=fitFrame][data-v=polaroid]'); await page.waitForTimeout(200);
  await page.fill('#fitCap', 'Goa · Dec 2026'); await page.click('[data-act=fitCap]'); await page.waitForTimeout(300);
  s = await size(); ok(Math.abs(s[0] - s[1]) <= 2, 'square with instant-print frame ' + s); await shot('fit-polaroid');
  await page.click('[data-act=fitBg][data-v=color]'); await page.click('[data-act=fitColor][data-c="#ffd23f"]'); await page.click('[data-act=fitFrame][data-v=film]'); await page.waitForTimeout(300); await shot('fit-film');
  // Art
  await tool('art'); for (const k of ['sketch', 'toon', 'pencil', 'paint', 'pop']) { const t0 = Date.now(); await page.click(`[data-act=eArt][data-k=${k}]`); await page.waitForTimeout(400); await page.waitForFunction(() => document.querySelector('#busy')?.hidden); console.log(k, Date.now() - t0, 'ms'); await shot('art-' + k); }
  await page.click('[data-act=eArt][data-k=none]');
  // Draw: the frame is hidden while drawing, so strokes land where the finger is
  await tool('draw'); ok(await page.$('#fitHid'), 'frame hidden note while drawing');
  await page.click('[data-act=ePen][data-v=neon]'); await page.click('[data-act=eDColor][data-c="#ff4fd8"]');
  await page.locator('#em').scrollIntoViewIfNeeded(); const bb = await page.locator('#em').boundingBox();
  await page.mouse.move(bb.x + bb.width * 0.2, bb.y + bb.height * 0.3); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(bb.x + bb.width * (0.2 + i * 0.05), bb.y + bb.height * (0.3 + Math.sin(i / 2) * 0.1));
  await page.mouse.up(); await page.waitForTimeout(300);
  let ed = await page.evaluate(() => TripEdit.S.project.items[0].edit.draw); ok(ed.length === 1 && ed[0].pts.length > 8 && ed[0].pen === 'neon' && Math.abs(ed[0].pts[0][0] - 0.2) < 0.02, 'one neon line drawn at the finger ' + ed[0]?.pts.length);
  await shot('draw');
  // stickers: a stamp with the place filled in, and an emoji
  await tool('stickers'); await page.click('[data-act=eSTab][data-v=stamps]'); await page.waitForSelector('[data-act=eStamp][data-k=passport]'); await page.fill('#stTxt', 'Goa'); await page.click('[data-act=eStamp][data-k=passport]');
  await page.click('[data-act=eSTab][data-v=emoji]'); await page.click('[data-act=eEmoji] >> nth=13');
  const ov = await page.evaluate(() => TripEdit.S.project.items[0].edit.over.map(o => [o.type, o.kind, o.text || ''])); ok(ov.length === 2 && ov[0][0] === 'stamp' && ov[0][2] === 'Goa' && ov[1][0] === 'emoji', 'stamp and emoji ' + JSON.stringify(ov));
  await page.click('[data-act=eSTab][data-v=stamps]'); await page.waitForTimeout(200); await page.locator('.tpanel').screenshot({ path: `${OUT}/pt-stamps-panel.png` });
  await page.click('[data-act=eSTab][data-v=stamps]'); for (const k of ['postcard', 'ticket', 'pin']) await page.click(`[data-act=eStamp][data-k=${k}]`);
  await page.evaluate(() => { const o = TripEdit.S.project.items[0].edit.over; o[0].x = 0.22; o[0].y = 0.25; o[1].x = 0.85; o[1].y = 0.2; o[2].x = 0.7; o[2].y = 0.45; o[3].x = 0.3; o[3].y = 0.62; o[4].y = 0.9; TripEdit.renderEdit(); });
  await page.waitForTimeout(300); await shot('stickers');
  // text looks
  await tool('text'); await page.fill('#txIn', 'Best day ever'); await page.click('[data-act=eLook][data-v=outline]'); await page.click('[data-act=eAddText]');
  await page.click('[data-act=eLook][data-v=neon]'); await page.click('[data-act=eColor][data-c="#3ec1d3"]'); await page.click('[data-act=eFont][data-f=hand]'); await page.waitForTimeout(300);
  const tx = await page.evaluate(() => TripEdit.S.project.items[0].edit.over.at(-1)); ok(tx.st === 'neon' && tx.font === 'hand', 'neon handwritten text ' + JSON.stringify(tx)); await shot('text');
  // save with everything: the frame comes back, the file is 1:1
  await tool('adjust'); s = await size(); ok(Math.abs(s[0] - s[1]) <= 2, 'export with frame, drawing, stickers ' + s); await shot('all');
  // undo and an older saved edit without the new fields still open
  await page.click('[data-act=editUndo]'); await page.evaluate(() => { const e = TripEdit.S.project.items[0].edit; delete e.fit; delete e.draw; delete e.art; delete e.retouch.teeth; TripEdit.viewEdit(); });
  await page.waitForTimeout(400); s = await size(); ok(s[0] === s0[0] && s[1] === s0[1], 'older edit without new fields renders ' + s);
  // teeth and eyes on a face photo
  await page.click('[data-act=editAnother]').catch(() => { }); await page.waitForTimeout(500);
  await page.setInputFiles('#photoPicker', path.join(PH, 'obama.jpg')); await page.waitForFunction(() => TripEdit.S.edit && TripEdit.S.project.items.some(i => /obama/.test(i.name)) && TripEdit.S.edit.id === TripEdit.S.project.items.find(i => /obama/.test(i.name)).id, null, { timeout: 60000 });
  await page.waitForSelector('[data-act=tool][data-t=portrait]'); await tool('portrait'); await page.click('[data-act=ePTab][data-v=smile]'); await page.click('[data-act=eFaces]');
  await page.waitForFunction(() => { const it = TripEdit.itemById(TripEdit.S.edit.id); return it.edit.retouch.faces != null; }, null, { timeout: 90000 }).catch(() => { });
  const fc = await page.evaluate(() => { const r = TripEdit.itemById(TripEdit.S.edit.id).edit.retouch; return { n: r.faces?.length, t: r.teeth, e: r.eyes }; }); ok(fc.n === 1 && fc.t > 0, 'face found, teeth and eyes on ' + JSON.stringify(fc));
  await page.evaluate(() => { const r = TripEdit.itemById(TripEdit.S.edit.id).edit.retouch; r.teeth = 1; r.eyes = 1; TripEdit.renderEdit(); }); await page.waitForTimeout(400); await shot('beauty');
  const crop = await page.evaluate(async () => { const T = TripEdit, it = T.itemById(T.S.edit.id), f = it.edit.retouch.faces[0], pts = [...f.m, ...f.l, ...f.r]; let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (const [u, v] of pts) { x0 = Math.min(x0, u); y0 = Math.min(y0, v); x1 = Math.max(x1, u); y1 = Math.max(y1, v); }
    const pad = 0.06, out = []; for (const on of [0, 1]) { it.edit.retouch.teeth = it.edit.retouch.eyes = on; const r = await T.renderPhoto(it, T.S.project, 0, false), bm = await createImageBitmap(r.blob), c = document.createElement('canvas'), W = bm.width, H = bm.height; const sx = (x0 - pad) * W, sy = (y0 - pad) * H, sw = (x1 - x0 + 2 * pad) * W, sh = (y1 - y0 + 2 * pad) * H; c.width = 400; c.height = 400 * sh / sw; c.getContext('2d').drawImage(bm, sx, sy, sw, sh, 0, 0, c.width, c.height); out.push(c.toDataURL('image/jpeg', 0.9)); } return out; });
  const fs = require('fs'); crop.forEach((d, i) => fs.writeFileSync(`${OUT}/pt-face-${i ? 'after' : 'before'}.jpg`, Buffer.from(d.split(',')[1], 'base64')));
  ok(!errs.length, 'no errors ' + JSON.stringify(errs)); await b.close();
})();
