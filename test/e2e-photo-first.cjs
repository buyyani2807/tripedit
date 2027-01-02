// The full-screen look and the newer tools in the photo editor, collage and Instant photos, and the ways into the full editors:
// photo = drawing, drawn and photo stickers, text behind the person, pinch, undo, saved file; collage = the same on a whole collage;
// reel = Trip highlights reel in the Video editor; hand = photo dump and AI clip in the editors. Runs all at once, or PART=photo|collage|reel|hand.
// Needs the 8091 server (python3 -m http.server 8091 -d public), photos p0..p3.jpg and obama.jpg (see make_bestshot.py) in PHOTOS
// (default /tmp/ptest) and broll1.webm in CLIPS (default /tmp/vtest, test/make_clips.sh). Writes screenshots to OUT.
const { chromium } = require('playwright'), PT = require('./_tools.cjs');
const path = require('path'), fs = require('fs'), OUT = process.env.OUT || '/tmp', PH = process.env.PHOTOS || '/tmp/ptest', CL = process.env.CLIPS || '/tmp/vtest', F = f => path.join(PH, f);
const [W, H] = (process.env.SIZE || '390x844').split('x').map(Number), DSF = +(process.env.DSF || 1);
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const CUBE = 'TITLE "Warm"\nLUT_3D_SIZE 2\n' + [0, 1].flatMap(b => [0, 1].flatMap(g => [0, 1].map(r => `${r} ${g * 0.8} ${b * 0.4}`))).join('\n') + '\n';
const PARTS = {
  async photo(page, { cdp, shot }) {
    await page.evaluate(() => TripEdit.A.photoEdit()); await page.setInputFiles('#photoPicker', F('obama.jpg')); await page.waitForSelector('#ec', { timeout: 60000 }); await page.waitForTimeout(1200); await shot('open');
    const over = () => page.evaluate(() => JSON.parse(JSON.stringify(TripEdit.S.project.items[0].edit.over || []))), box = () => page.locator('#em').boundingBox();
    const px = (x, y) => page.evaluate(([x, y]) => { const c = document.querySelector('#ec'); return [...c.getContext('2d').getImageData(Math.round(x * c.width), Math.round(y * c.height), 1, 1).data]; }, [x, y]);
    await PT.open(page, 'draw'); await page.click('[data-act=ePen][data-v=arrow]').catch(() => page.click('[data-act=ePen] >> nth=-1')); let b = await box();
    await page.mouse.move(b.x + b.width * 0.1, b.y + b.height * 0.2); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.3, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200);
    ok(await page.evaluate(() => TripEdit.S.project.items[0].edit.draw?.length === 1), 'arrow drawn'); await shot('draw');
    await PT.open(page, 'stickers'); await page.click('.tpanel [data-act=eArtStk] >> nth=0'); await page.waitForTimeout(500); let o = await over(); ok(o.length === 1 && o[0].type === 'art', 'drawn sticker added');
    // pinch: twice the distance, a quarter turn
    b = await box(); const X = b.x + b.width * o[0].x, Y = b.y + b.height * o[0].y, t = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], id) => ({ x, y, id })) });
    await t('touchStart', [[X - 20, Y], [X + 20, Y]]); for (let k = 1; k <= 8; k++) { const a = k * Math.PI / 32, r = 20 + k * 2; await t('touchMove', [[X - r * Math.cos(a), Y - r * Math.sin(a)], [X + r * Math.cos(a), Y + r * Math.sin(a)]]); await page.waitForTimeout(16); } await t('touchEnd', []); await page.waitForTimeout(300);
    const q = (await over())[0]; ok(q.s > o[0].s * 1.4 && Math.abs((q.rot || 0) - 45) < 8, `pinch sizes and turns it (${o[0].s.toFixed(2)} to ${q.s.toFixed(2)}, ${q.rot}°)`);
    const n = await page.evaluate(() => JSON.stringify(TripEdit.S.project.items[0].edit.over)); await page.click('[data-act=eDelOver]'); ok((await over()).length === 0, 'delete'); await page.click('[data-act=editUndo]'); await page.waitForTimeout(300); ok(await page.evaluate(() => JSON.stringify(TripEdit.S.project.items[0].edit.over)) === n, 'undo brings it back as it was');
    await shot('stickers');
    // a photo as a sticker: a see-through square
    const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#00d060'; x.fillRect(40, 40, 120, 120); return c.toDataURL().split(',')[1]; });
    if (!await page.locator('[data-act=eAddCut]:visible').count()) await PT.open(page, 'stickers'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=eAddCut]')]); await fc.setFiles([{ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }]);
    await page.waitForFunction(() => document.querySelector('#cutOk') && !document.querySelector('#cutOk').disabled, null, { timeout: 60000 }); await page.click('#cutOk'); await page.waitForTimeout(600);
    o = await over(); const cut = o.at(-1); ok(cut.type === 'cut', 'photo sticker added'); const c1 = await px(cut.x, cut.y); ok(c1[1] > 170 && c1[0] < 60, 'it shows on the photo ' + c1);
    // text behind the person: the middle of the face stays the face
    await PT.open(page, 'text'); await page.fill('#txIn', 'HELLO WORLD'); await page.click('[data-act=eAddText]'); await page.waitForTimeout(300);
    await page.evaluate(() => { const o = TripEdit.S.project.items[0].edit.over.at(-1); o.y = 0.35; o.s = Math.max(o.s, 0.14); }); await page.locator('[data-chg=eBehind],[data-act=eBehind]').first().check(); await page.waitForFunction(() => TripEdit.S.project.items[0].edit.over.at(-1).beh && document.querySelector('#busy').hidden, null, { timeout: 90000 }); await page.waitForTimeout(800);
    ok(!!(await page.evaluate(() => TripEdit.S.project.items[0].edit.bg?.mask || TripEdit.S.project.items[0].edit.over.at(-1).beh)), 'text goes behind the person'); ok(await page.evaluate(() => { const r = document.querySelector('.phtop').getBoundingClientRect(); return r.top >= 0 && r.left === 0; }), 'the screen stays put while typing'); await shot('behind');
    await PT.open(page, 'fx'); await shot('effects'); await PT.close(page);
    // reload: everything is still there, the photo sticker too
    const before = await over(); await page.waitForTimeout(900); await page.reload(); await page.waitForTimeout(1500); await page.evaluate(async () => { const p = (await TripEdit.DB.all('projects')).sort((a, b) => b.created - a.created)[0]; await TripEdit.A.open({ id: p.id }); }); await page.waitForTimeout(800);
    await page.evaluate(() => TripEdit.A.edit({ id: TripEdit.S.project.items[0].id })); await page.waitForSelector('#ec'); await page.waitForTimeout(2500); ok(JSON.stringify(await over()) === JSON.stringify(before), 'kept after a reload'); const c2 = await px(cut.x, cut.y); ok(c2[1] > 170 && c2[0] < 60, 'photo sticker drawn again ' + c2);
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('.phtop [data-act=editSave]')]); await dl.saveAs(`${OUT}/pf-photo-saved.jpg`); ok(fs.statSync(`${OUT}/pf-photo-saved.jpg`).size > 50000, 'saved');
  },
  async collage(page, { shot }) {
    await page.evaluate(() => TripEdit.A.collageNew()); await page.setInputFiles('#photoPicker', [0, 1, 2, 3].map(i => F(`p${i}.jpg`))); await page.waitForFunction(() => TripEdit.S.project?.items.length === 4 && TripEdit.S.project.items.every(i => i.status === 'done'), null, { timeout: 60000 }); await page.waitForTimeout(800);
    if (await page.evaluate(() => TripEdit.S.view) !== 'collage') await page.evaluate(() => TripEdit.A.go({ v: 'collage' })); await page.waitForSelector('#colc'); await page.waitForTimeout(1000); await shot('open');
    const col = () => page.evaluate(() => JSON.parse(JSON.stringify(TripEdit.S.project.collage)));
    await PT.open(page, 'stickers'); await page.click('.tpanel [data-act=eArtStk] >> nth=2'); await page.waitForTimeout(500); await shot('stickers'); let c = await col(); ok(c.over?.length === 1, 'sticker on the collage');
    const B = await page.locator('#colc').boundingBox(), o = c.over[0]; await page.mouse.move(B.x + B.width * o.x, B.y + B.height * o.y); await page.mouse.down(); await page.mouse.move(B.x + B.width * 0.3, B.y + B.height * 0.75, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300);
    c = await col(); ok(Math.abs(c.over[0].x - 0.3) < 0.05 && Math.abs(c.over[0].y - 0.75) < 0.05, 'sticker dragged, photos stay'); await page.click('[data-act=colUndo]'); await page.waitForTimeout(300); ok(Math.abs((await col()).over[0].x - o.x) < 0.01, 'undo puts it back');
    await PT.open(page, 'text'); await page.fill('#txIn', 'Goa 2026'); await page.click('[data-act=eAddText]'); await page.waitForTimeout(300); ok((await col()).over.length === 2, 'text on the collage');
    await PT.open(page, 'draw'); const D = await page.locator('#colc').boundingBox(); await page.mouse.move(D.x + D.width * 0.1, D.y + D.height * 0.9); await page.mouse.down(); await page.mouse.move(D.x + D.width * 0.5, D.y + D.height * 0.85, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300); ok((await col()).draw?.length === 1, 'drawing on the collage');
    await PT.open(page, 'style'); await page.setInputFiles('.tpanel input[type=file]', { name: 'warm.cube', mimeType: 'text/plain', buffer: Buffer.from(CUBE) }).catch(async () => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-act=colLutFile]')]); await fc.setFiles({ name: 'warm.cube', mimeType: 'text/plain', buffer: Buffer.from(CUBE) }); }); await page.waitForTimeout(1200); ok(/^lut:/.test((await col()).look || ''), 'own .cube look on the collage'); await shot('look'); await PT.close(page);
    const sz = await page.evaluate(async () => { const b = await TripEdit.collageRender(); return b.size; }); ok(sz > 100000, 'collage image made ' + sz);
  },
  async reel(page, { shot }) {
    await page.evaluate(() => TripEdit.A.newTrip()); await page.setInputFiles('#picker', [...[0, 1, 2, 3].map(i => F(`p${i}.jpg`)), path.join(CL, 'broll1.webm')]); await page.waitForFunction(() => TripEdit.S.project.items.length >= 5 && TripEdit.S.project.items.every(i => i.status === 'done' || i.status === 'error') && !TripEdit.S.running, null, { timeout: 90000 }); await page.waitForTimeout(1000);
    await page.evaluate(() => TripEdit.A.go({ v: 'review' })); await page.waitForSelector('[data-act=reelToEditor]', { timeout: 20000 }); await page.waitForTimeout(1000); const r = await page.evaluate(() => ({ id: TripEdit.S.project.id, n: TripEdit.S.project.reel.segs.length, j: JSON.stringify(TripEdit.S.project.reel.segs), vid: TripEdit.S.project.reel.segs.filter(s => TripEdit.S.project.items.find(i => i.id === s.id)?.type === 'video').length }));
    await page.locator('[data-act=reelToEditor]').scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await shot('button'); await page.click('[data-act=reelToEditor]'); await page.waitForFunction(() => TripEdit.S.view === 'vlog' && TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 }); await page.waitForTimeout(1500);
    const v = await page.evaluate(() => { const V = TripEdit.V; return { n: V.plan.segs.length, t: V.plan.total, still: V.plan.segs.filter(s => s.still).length, L: V.layers.map(l => l.text), mus: V.opt.music, plain: V.plan.plain }; }); console.log(JSON.stringify(v), JSON.stringify({ n: r.n, vid: r.vid }));
    ok(v.n === r.n && v.n - v.still === r.vid, 'every shot came along, photos as photos and clips as clips'); ok(v.plain && v.t > 5 && v.L.length > 0 && v.mus !== 'none', 'length, title and song came along'); ok(await page.locator('.vedbar').count() > 0, 'the full Video editor is open');
    await page.waitForTimeout(6500); await shot('editor'); const now = await page.evaluate(async id => JSON.stringify((await TripEdit.DB.get('projects', id)).reel.segs), r.id); ok(now === r.j, 'the trip’s own reel is unchanged');
  },
  async hand(page, { shot }) {
    await page.evaluate(() => TripEdit.A.instant()); await page.waitForSelector('#inspick', { state: 'attached' }); await page.setInputFiles('#inspick', [0, 1, 2, 3].map(i => F(`p${i}.jpg`))); await page.waitForFunction(() => document.querySelectorAll('canvas[data-insi]').length === 4); await page.waitForTimeout(900); await shot('instant');
    await PT.open(page, 'dump'); await page.click('[data-act=insDump]'); await page.waitForSelector('img.insout'); await page.waitForTimeout(700); ok(await page.evaluate(() => document.querySelector('.phx').scrollTop) === 0, 'the screen stays put'); await shot('dump');
    await page.click('[data-act=insDumpEdit]'); await page.waitForSelector('#ec', { timeout: 60000 }); await page.waitForTimeout(900); ok(await page.evaluate(() => TripEdit.S.view) === 'edit', 'photo dump opens in the photo editor');
    await page.click('.phtop > .vedx'); await page.waitForTimeout(600); ok(!await page.evaluate(() => document.body.classList.contains('phv')), 'closing it brings the app back');
    const clip = fs.readFileSync(path.join(CL, 'broll1.webm')).toString('base64'); await page.evaluate(async b64 => { const b = new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'video/webm' }); await TripEdit.DB.put('blobs', 'aiv:testclip', b); await TripEdit.A.aivEdit({ id: 'testclip' }); }, clip);
    await page.waitForFunction(() => TripEdit.S.view === 'vlog' && TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 }); ok(await page.evaluate(() => TripEdit.V.plan.plain && TripEdit.V.clips.length === 1), 'an AI clip opens in the Video editor');
  },
};
(async () => {
  const b = await chromium.launch();
  await Promise.all(Object.entries(PARTS).filter(([k]) => !process.env.PART || process.env.PART === k).map(async ([k, run]) => {
    const phone = W < 900, ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: phone, isMobile: phone, deviceScaleFactor: DSF, acceptDownloads: true }), page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.addInitScript(() => localStorage.setItem('tripedit:plan', 'premium')); await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
    try { await run(page, { cdp: await ctx.newCDPSession(page), shot: n => page.screenshot({ path: `${OUT}/pf-${k}-${n}${W === 390 ? '' : '-' + W}.png` }) }); } catch (e) { ok(false, k + ': ' + e.message.slice(0, 300)); await page.screenshot({ path: `${OUT}/pf-${k}-fail.png` }); }
    ok(!errs.length, k + ': no page errors ' + errs.join(' | ')); await ctx.close();
  }));
  await b.close();
})();
