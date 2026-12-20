// Reel Studio effects: transitions, per-clip filters, effects and zoom moves render and export without errors.
// Needs the 8091 server and clips (see e2e-studio.cjs). Writes frames to OUT.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp';
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html#studio'); await page.waitForSelector('#vpick', { state: 'attached' });
  await page.evaluate(() => { TripEdit.V.asr = async () => ({ chunks: [] }); TripEdit.V.opt.cap = 'off'; });
  await page.setInputFiles('#vpick', ['broll1.webm', 'broll2.webm', 'photo1.jpg'].map(f => path.join('/home/user/vtest', f)));
  await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 }); await page.click('[data-act=vEdClose]'); // these checks use the classic layout; test/e2e-editor.cjs covers the full-screen editor
  // use the UI for one of each, then set a mix on the rest
  await page.click('.tlc[data-i="1"]'); await page.click('[data-act=vTool][data-t=tr]'); await page.click('[data-act=vSet][data-k=tr][data-v=zoom]');
  await page.click('[data-act=vTool][data-t=fx]'); await page.click('[data-act=vSet][data-k=fx][data-v=vhs]');
  await page.click('[data-act=vTool][data-t=kf]'); await page.click('[data-act=vSet][data-k=kf][data-v=in]');
  await page.click('[data-act=vTool][data-t=look]'); await page.click('[data-act=vSet][data-k=look][data-v=golden]');
  const n = await page.evaluate(() => { const T = ['fade', 'slide', 'whip', 'glitch', 'flash', 'spin', 'zoom'], F = ['glitch', 'leak', 'grain', 'vignette', 'shake', 'pulse', 'rgb', 'bw', 'vhs'], K = ['out', 'left', 'right', 'up', 'punch', 'in'];
    TripEdit.V.plan.segs.forEach((g, i) => { if (i > 1) { g.tr = T[i % T.length]; g.fx = F[i % F.length]; g.kf = K[i % K.length]; g.look = ['vivid', 'noir', 'retro', 'teal'][i % 4]; } }); TripEdit.vFlatten(TripEdit.V.plan); return TripEdit.V.plan.segs.map(g => [g.tr, g.fx, g.kf, g.look].join('/')); });
  console.log('segs', n.length, n.slice(0, 6));
  // render frames across the reel with a fresh player, stepping through time like playback
  const frames = await page.evaluate(async () => {
    const T = TripEdit, P = T.V.plan, c = document.createElement('canvas'); c.width = 360; c.height = 640; const p = new T.VlogPlayer(c, P, null, null, {});
    const pick = [], out = []; for (let t = 0; t < P.total; t += 1 / 15) { let ok = false; for (let k = 0; k < 40 && !ok; k++) { ok = p.frame(t, false); if (!ok) await new Promise(r => setTimeout(r, 50)); else { const r = p.ready.get(p.i); if (r?.v && r.v.seeking) await new Promise(r2 => r.v.addEventListener('seeked', r2, { once: true })); p.frame(t, false); } }
      const sg = P.segs.find(s => t >= s.start && t < s.start + s.dur); if (sg && t - sg.start > 0.12 && t - sg.start < 0.2 && pick.length < 8) { pick.push(sg.tr + '+' + sg.fx); out.push(c.toDataURL('image/jpeg', 0.7)); } }
    p.cleanup?.(); return { pick, out };
  });
  frames.out.forEach((d, i) => fs.writeFileSync(`${OUT}/fx-${i}.jpg`, Buffer.from(d.split(',')[1], 'base64'))); console.log('frames', frames.pick);
  const ex = await page.evaluate(async () => { await TripEdit.A.vExport(); return TripEdit.V.out ? { n: TripEdit.V.out.name, s: TripEdit.V.out.blob.size } : null; });
  console.log(ex ? 'ok: export ' + JSON.stringify(ex) : 'FAIL export');
  console.log(errs.length ? 'FAIL errors ' + JSON.stringify(errs) : 'ok: no errors'); await b.close();
})();
