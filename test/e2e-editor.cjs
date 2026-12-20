// Reel Studio full-screen editor (src/vedit.js), CapCut-style: after "Make my reel" the editor fills the screen (preview, play bar,
// timeline, one tool row); tapping a clip swaps in that clip's tools with its trim bar; a tool opens as a panel with ✓;
// undo/redo; Audio and Text sub-rows; Export panel; Play moves the white line; ✕ goes back to the settings and "Open the editor" returns.
// Runs at phone size and at desktop size (panel docked on the right).
// Needs the 8091 server (python3 -m http.server 8091 -d public) and clips from test/make_clips.sh in CLIPS (default /home/user/vtest).
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const path = require('path'), DIR = process.env.CLIPS || '/home/user/vtest', OUT = process.env.OUT || '/tmp';
const fail = m => { console.log('FAIL', m); process.exitCode = 1; }, ok = m => console.log('ok:', m);
async function run(b, W, H, tag) {
  const page = await b.newPage({ viewport: { width: W, height: H }, hasTouch: W < 900 }); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404|^INFO:/.test(m.text())) errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html#studio'); await page.waitForSelector('#vpick', { state: 'attached' });
  await page.evaluate(() => { localStorage.removeItem('tripedit:studio'); TripEdit.V.asr = async () => ({ chunks: [] }); TripEdit.V.opt.cap = 'off'; });
  await page.setInputFiles('#vpick', ['talk1.webm', 'broll1.webm', 'talk2.webm', 'broll2.webm'].map(f => path.join(DIR, f)));
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 }); await page.waitForTimeout(800);
  // 1. full screen: the editor covers the page, app bars hidden, everything fits without scrolling
  const lay = await page.evaluate(() => { const r = document.querySelector('#vright').getBoundingClientRect(), bar = document.querySelector('.vedbar').getBoundingClientRect(), pv = document.querySelector('#vpv').getBoundingClientRect();
    return { top: r.top, h: r.height, barBottom: bar.bottom, pvH: pv.height, tab: getComputedStyle(document.querySelector('.tabbar') || document.body).display, vh: innerHeight }; });
  if (lay.top !== 0 || Math.abs(lay.h - lay.vh) > 1 || lay.barBottom > lay.vh + 1) fail(`${tag} editor not full screen ${JSON.stringify(lay)}`); else ok(`${tag} editor fills the screen, tool row at the bottom`);
  if (lay.pvH < lay.vh * 0.4) fail(`${tag} preview too small ${lay.pvH}`); else ok(`${tag} preview ${Math.round(lay.pvH)}px tall`);
  await page.screenshot({ path: `${OUT}/ed-${tag}-1.png` });
  const main = await page.$$eval('.vedbar button', b => b.map(x => x.textContent.trim()));
  if (!['Edit', 'Audio', 'Text', 'Stickers', 'Effects', 'Filters', 'Captions', 'Format'].every(n => main.includes(n))) fail(`${tag} main tools ${main}`); else ok(`${tag} main tools: ${main.join(', ')}`);
  // 2. tap a clip: its tools + trim bar; Filter opens a panel; picking a look changes the clip; ✓ closes it
  await page.click('.tlc[data-i="1"]'); await page.waitForSelector('#vTrimBar .trbh.r', { timeout: 3000 }).then(() => ok(`${tag} trim bar on tap`), () => fail(`${tag} no trim bar`));
  const clipTools = await page.$$eval('.vedbar button', b => b.map(x => x.textContent.trim()));
  if (!['Split', 'Speed', 'Volume', 'Filter', 'Delete'].every(n => clipTools.includes(n))) fail(`${tag} clip tools ${clipTools}`); else ok(`${tag} clip tools`);
  await page.screenshot({ path: `${OUT}/ed-${tag}-2.png` });
  await page.click('.vedbar [data-t=look]'); await page.waitForSelector('.vsheet');
  if (W >= 900) { const side = await page.evaluate(() => { const s = document.querySelector('.vsheet').getBoundingClientRect(), p = document.querySelector('#vpv').getBoundingClientRect(); return s.left >= p.right - 1; }); if (!side) fail('desktop panel should sit beside the preview'); else ok('desktop panel beside the preview'); }
  await page.click('.vsheet [data-act=vSet][data-v=vivid]'); const look = await page.evaluate(() => TripEdit.V.plan.segs[1].look);
  if (look !== 'vivid') fail(`${tag} filter not set: ${look}`); else ok(`${tag} filter from the panel`);
  await page.screenshot({ path: `${OUT}/ed-${tag}-3.png` });
  // the panel stays open on the same tool after a change, then ✓ goes back to the clip tools
  if (!(await page.$('.vsheet'))) { await page.click('.tlc[data-i="1"]'); }
  await page.click('[data-act=vSheetDone]'); if (await page.$('.vsheet')) fail(`${tag} ✓ did not close`); else ok(`${tag} ✓ closes the panel`);
  // 3. undo / redo
  await page.click('#vUndoBtn'); const u = await page.evaluate(() => TripEdit.V.plan.segs[1].look || 'auto');
  await page.click('#vRedoBtn'); const r = await page.evaluate(() => TripEdit.V.plan.segs[1].look);
  if (u === 'vivid' || r !== 'vivid') fail(`${tag} undo/redo ${u} ${r}`); else ok(`${tag} undo and redo`);
  // 4. Audio and Text rows, back arrow
  await page.click('[data-act=vEdBar][data-b=audio]'); const au = await page.$$eval('.vedbar button', b => b.map(x => x.textContent.trim()));
  if (!['Music', 'Record', 'Sound FX'].every(n => au.includes(n))) fail(`${tag} audio row ${au}`); else ok(`${tag} audio row`);
  await page.click('.vedbar [data-t=music]'); await page.waitForSelector('.vsheet select[data-k=music]').then(() => ok(`${tag} music panel`), () => fail(`${tag} music panel`));
  await page.click('[data-act=vSheetDone]'); await page.click('.vedback');
  await page.click('[data-act=vEdBar][data-b=text]'); await page.click('.vedbar [data-t=hook]'); await page.fill('.vsheet input[data-k=hook]', 'Goa in 20 seconds'); await page.press('.vsheet input[data-k=hook]', 'Tab');
  if ((await page.evaluate(() => TripEdit.V.opt.hook)) !== 'Goa in 20 seconds') fail(`${tag} hook text`); else ok(`${tag} hook text from the Text row`);
  await page.click('[data-act=vSheetDone]'); await page.click('.vedback');
  // 5. Edit on the main row picks the clip under the white line
  await page.waitForTimeout(300); await page.evaluate(() => { TripEdit.V.tlT = TripEdit.V.plan.segs[2].start + 0.2; }); await page.click('.vedbar [data-act=vEdPick]');
  if ((await page.evaluate(() => TripEdit.V.sel)) !== 2) fail(`${tag} Edit should pick clip 3`); else ok(`${tag} Edit picks the clip under the line`);
  await page.click('[data-act=vEdBack]');
  // 6. play from the white line moves the timeline; pause keeps the spot
  await page.waitForTimeout(300); await page.evaluate(() => { TripEdit.V.tlT = 1; }); await page.click('#vPlayBtn'); await page.waitForTimeout(2500);
  const pl = await page.evaluate(() => ({ t: document.querySelector('#tlT').textContent, x: document.querySelector('#tlS').scrollLeft }));
  await page.click('#vPlayBtn'); await page.waitForTimeout(300); const at = await page.evaluate(() => TripEdit.V.tlT);
  if (!(at > 1.3 && pl.x > 60)) fail(`${tag} play did not move the line ${JSON.stringify(pl)} ${at}`); else ok(`${tag} play moves the white line (${pl.t}), pause keeps it at ${at.toFixed(1)}s`);
  // 7. Export panel
  await page.click('#vExpOpen'); await page.waitForSelector('.vsheet #vExpBtn').then(() => ok(`${tag} export panel`), () => fail(`${tag} export panel`));
  await page.screenshot({ path: `${OUT}/ed-${tag}-4.png` }); await page.click('[data-act=vSheetDone]');
  // 8. ✕ back to settings (reel kept), then open the editor again
  await page.click('[data-act=vEdClose]'); const back = await page.evaluate(() => ({ ved: document.body.classList.contains('ved'), plan: !!TripEdit.V.plan, btn: !!document.querySelector('#vEdOpen') }));
  if (back.ved || !back.plan || !back.btn) fail(`${tag} close ${JSON.stringify(back)}`); else ok(`${tag} ✕ keeps the reel and shows Open the editor`);
  await page.click('#vEdOpen'); if (!(await page.evaluate(() => document.body.classList.contains('ved')))) fail(`${tag} reopen`); else ok(`${tag} editor opens again`);
  if (errs.length) fail(`${tag} errors: ${errs.join(' | ')}`); await page.close();
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  await run(b, 390, 844, 'phone'); await run(b, 1366, 860, 'desktop'); await b.close();
})();
