// Reel Studio timeline: split, speed, reverse, trim, undo, edits kept on rebuild, export. Needs the 8091 server and clips (see e2e-studio.cjs).
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html#studio'); await page.waitForSelector('#vpick', { state: 'attached' });
  await page.evaluate(() => { TripEdit.V.asr = async (pcm) => ({ chunks: [{ text: ' namaste', timestamp: [0.5, 1] }, { text: ' doston', timestamp: [1, 1.6] }, { text: ' aaj', timestamp: [6.3, 6.8] }, { text: ' mumbai', timestamp: [6.8, 7.6] }] }); TripEdit.V.opt.cap = 'pop'; });
  const DIR = '/home/user/vtest'; await page.setInputFiles('#vpick', ['talk1.webm', 'broll1.webm', 'broll2.webm'].map(f => path.join(DIR, f)));
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 }); await page.click('[data-act=vEdClose]'); // these checks use the classic layout; test/e2e-editor.cjs covers the full-screen editor
  const P = () => page.evaluate(() => ({ n: TripEdit.V.plan.segs.length, total: +TripEdit.V.plan.total.toFixed(2), segs: TripEdit.V.plan.segs.map(s => [s.kind[0], +s.in.toFixed(2), +s.dur.toFixed(2), s.sp, !!s.rev]), lines: TripEdit.V.cap.lines.map(l => [l.text, +l.t0.toFixed(2)]) }));
  const r0 = await P(); console.log('auto', JSON.stringify(r0));
  // select first talk seg, scrub into it, split
  const ti = r0.segs.findIndex(s => s[0] === 't');
  await page.click(`.tlc[data-i="${ti}"]`);
  await page.evaluate(ti => { const s = TripEdit.V.plan.segs[ti]; TripEdit.V.tlT = s.start + s.dur / 2; }, ti);
  await page.click('[data-act=vSplit]'); await page.waitForTimeout(300);
  const r1 = await P(); console.log('split', r1.n, r1.total, JSON.stringify(r1.segs.slice(ti, ti + 2)));
  if (r1.n !== r0.n + 1 || Math.abs(r1.total - r0.total) > 0.02) console.log('FAIL split');
  // speed 2x on that seg
  await page.click('[data-act=vTool][data-t=speed]'); await page.click('[data-act=vSpeed][data-v="2"]'); await page.waitForTimeout(200);
  const r2 = await P(); console.log('speed', r2.total, JSON.stringify(r2.segs[ti + 1]), JSON.stringify(r2.lines));
  // reverse a B-roll seg
  const ri = r2.segs.findIndex(s => s[0] === 'r');
  if (ri >= 0) { await page.click(`.tlc[data-i="${ri}"]`); await page.click('[data-act=vRev]'); }
  // trim first seg by moving start later
  await page.click(`.tlc[data-i="${ti}"]`); await page.click('[data-act=vTool][data-t=trim]');
  await page.waitForSelector('#vTrimBar .trbh.l'); await page.focus('#vTrimBar .trbh.l'); for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700); // start 0.4 s later
  const r3 = await P(); console.log('trim+rev', r3.total, JSON.stringify(r3.segs));
  // undo
  await page.click('[data-act=vUndo]'); const r4 = await P(); console.log('undo', r4.total);
  await page.waitForTimeout(1500); await page.screenshot({ path: (process.env.OUT || '/tmp') + '/tl.png', fullPage: false });
  await page.waitForTimeout(2000); await page.evaluate(() => document.querySelector('#vtl').scrollIntoView({ block: 'center' })); await page.screenshot({ path: (process.env.OUT || '/tmp') + '/tl2.png' });
  // re-run vMake (option change) keeps edits
  await page.evaluate(() => TripEdit.A.vMake({ quiet: 1 })); await page.waitForFunction(() => !TripEdit.V.busy); const r5 = await P(); console.log('kept', r5.n === r4.n);
  // export
  const ex = await page.evaluate(async () => { await TripEdit.A.vExport(); const o = TripEdit.V.out; if (!o) return null; const u8 = new Uint8Array(await o.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return { b64: btoa(s), name: o.name }; });
  if (ex) { fs.writeFileSync((process.env.OUT || '/tmp') + '/tl-export.mp4', Buffer.from(ex.b64, 'base64')); console.log('exported', ex.name); } else console.log('FAIL export');
  console.log('ERRS', errs); await b.close();
})();
