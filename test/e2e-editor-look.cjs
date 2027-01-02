// The look of the Video editor (src/vskin.js): picked videos as pictures, real frames along the timeline with a time ruler,
// filters/effects drawn on the clip, moving transition previews, panels that keep their place on a tap, sliders that fill from
// the middle, tools staying beside an open panel on a desktop, and the keyboard (Space, S, Delete, Ctrl+Z).
// Needs the 8091 server (python3 -m http.server 8091 -d public), clips from test/make_clips.sh in CLIPS (default /home/user/vtest), long.webm too (see e2e-plain-edit.cjs).
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const path = require('path'), DIR = process.env.CLIPS || '/home/user/vtest', OUT = process.env.OUT || '/tmp';
let tag = ''; const check = (c, m) => { console.log(c ? 'ok:' : 'FAIL', tag, m); if (!c) process.exitCode = 1; };
async function run(b, W, H, name) {
  const p = await b.newPage({ viewport: { width: W, height: H }, hasTouch: W < 900 }), errs = []; p.on('pageerror', e => errs.push(e.message));
  const ck = (c, m) => { tag = name; check(c, m); };
  await p.goto('http://localhost:8091/index.html'); await p.waitForSelector('.ctile[data-act=vPlainOpen]');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('.ctile[data-act=vPlainOpen]')]); await fc.setFiles(['long.webm', 'broll1.webm', 'broll2.webm'].map(f => path.join(DIR, f)));
  await p.waitForFunction(() => TripEdit.V.clips.length === 3 && TripEdit.V.clips.every(c => c.status === 'done'), null, { timeout: 60000 }); await p.waitForTimeout(200);
  ck(await p.$$eval('.vpc', l => l.length) === 3 && !/B-roll|Make my reel/.test(await p.$eval('#vsgrid', e => e.innerText)), 'picked videos shown as pictures, no reel words');
  await p.click('#vMakeBtn'); await p.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 });
  await p.waitForFunction(() => document.querySelectorAll('.tlc .tlf').length === 3, null, { timeout: 30000 }).catch(() => { });
  if (W < 900) { // "Video first": the picture fills the screen, tools float over its right edge, More shows them all
    const g = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), pv = r('#vpv'), rail = r('.vedbar'), tl = r('.tlwrap'), pl = r('#vPlayBtn'); return { pv: pv.width, rl: rail.left, rb: rail.bottom, tt: tl.top, tb: tl.bottom, px: pl.x + pl.width / 2, H: innerHeight }; });
    ck(g.pv >= W - 1 && g.rl > W * 0.75 && g.rb <= g.tt && g.tb <= g.H && Math.abs(g.px - W / 2) < 2, 'the video fills the width, tools on its right edge ' + JSON.stringify(g));
    await p.click('.vedmore'); const all = await p.$$eval('.vedbar.all button', l => l.filter(b => { const r = b.getBoundingClientRect(); return r.width && r.top >= 0 && r.bottom <= innerHeight; }).map(b => b.textContent.trim())); await p.screenshot({ path: `${OUT}/look-${name}-more.png` });
    ck(all.length >= 13 && all.includes('Captions') && all.includes('Save frame'), 'More shows every tool: ' + all); await p.click('.vedmore'); ck(!await p.$('.vedbar.all'), 'Close puts the rail back');
    await p.evaluate(() => TripEdit.A.vAddBadge({ v: 'Goa' })); await p.waitForTimeout(300); const f = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return [r('#vpv').bottom, r('.vedt').top, r('.vsheet').top, r('.vsheet').bottom, innerHeight]; });
    ck(f[0] <= f[1] && f[1] < f[2] && f[3] <= f[4], 'with text open the whole picture is clear of the panel ' + f.map(Math.round)); await p.click('.vsok'); const b2 = await p.evaluate(() => { const r = document.querySelector('#vPlayBtn').getBoundingClientRect(); return r.width; }); ck(b2 <= 44, 'Play moves off the text');
    await p.evaluate(() => TripEdit.A.vTool({ t: 'draw' })); await p.waitForTimeout(800); const d = await p.evaluate(() => [document.querySelector('#vpv').getBoundingClientRect().bottom, document.querySelector('.vsheet').getBoundingClientRect().top]); ck(d[0] < d[1], 'Draw: the whole picture is above the panel ' + d.map(Math.round)); await p.click('.vsok');
    await p.click('#vPlayBtn'); await p.waitForFunction(() => TripEdit.V.player, null, { timeout: 15000 }); await p.waitForTimeout(500); await p.mouse.click(120, 300); await p.waitForTimeout(300); ck(!await p.evaluate(() => !!TripEdit.V.player), 'a tap on the picture stops it');
    // Stickers stays in sight on a short iPhone screen (Safari's bars showing): with texts on the timeline, and after a tap on a clip
    await p.setViewportSize({ width: W, height: 664 }); await p.evaluate(() => { for (let i = 0; i < 3; i++) TripEdit.A.vAddBadge({ v: 'Goa ' + i }); TripEdit.A.vSheetDone(); });
    const inSight = () => p.evaluate(() => { const b = document.querySelector('.vedbar [data-t=stk]').getBoundingClientRect(), r = document.querySelector('.vedrl').getBoundingClientRect(); return b.width > 0 && b.top >= r.top && b.bottom <= r.bottom - 18; });
    await p.waitForTimeout(300); ck(await inSight(), 'Stickers in sight with texts on the timeline'); await p.click('.tlc[data-i="0"]'); await p.waitForTimeout(300); ck(await inSight(), 'Stickers in sight with a clip open');
    const n = await p.evaluate(() => TripEdit.V.layers.length); await p.click('.vedbar [data-t=stk]'); await p.click('.vsheet [data-act=vAddStk]'); ck(await p.evaluate(n => TripEdit.V.layers.length === n + 1, n), 'and it adds one'); await p.click('.vsok'); await p.setViewportSize({ width: W, height: H });
    await p.evaluate(() => { TripEdit.V.layers.length = 0; TripEdit.A.vEdBack(); });
  }
  const film = await p.evaluate(() => [...document.querySelectorAll('.tlc .tlf')].map(f => new Set([...f.children].map(s => s.style.backgroundPosition)).size));
  ck(film.length === 3 && film.every(n => n >= 3), `real frames along each clip: ${film}`); ck(await p.$$eval('.tlrul b', l => l.length) > 5, 'time ruler');
  const over = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth); ck(over, 'nothing wider than the screen');
  await p.evaluate(() => TripEdit.A.vSel({ i: 1 })); await p.click('.vedbar [data-t=look]'); await p.waitForTimeout(500);
  const pics = await p.evaluate(() => { const px = v => { const c = document.querySelector(`.vvis [data-v=${v}] canvas`), d = c.getContext('2d').getImageData(20, 30, 60, 60).data; let s = 0, m = 0; for (let i = 0; i < d.length; i += 4) { s += Math.abs(d[i] - d[i + 1]) + Math.abs(d[i + 1] - d[i + 2]); m += d[i]; } return [s, m]; }; return { n: document.querySelectorAll('.vvis canvas').length, auto: px('auto'), mono: px('mono') }; });
  ck(pics.n > 12 && pics.auto[0] > 1000 && pics.mono[0] < pics.auto[0] * 0.05 && pics.mono[1] > 0, `filters drawn on the clip (${pics.n})`);
  await p.evaluate(() => { const r = document.querySelector('.vvis'); r.scrollLeft = 400; document.querySelector('.vsbd').scrollTop = 60; });
  const pos = () => p.evaluate(() => [document.querySelector('.vvis').scrollLeft, document.querySelector('.vsbd').scrollTop]); const at = await pos();
  await p.evaluate(() => document.querySelector('.vvis [data-v=mono]').click()); await p.waitForTimeout(300);
  ck(JSON.stringify(await pos()) === JSON.stringify(at) && (at[0] + at[1] > 0) && await p.$('.vsheet.still') && await p.evaluate(() => TripEdit.V.plan.segs[1].look) === 'mono', `a tap sets it and the panel stays put (${at})`);
  await p.click('.vsall'); ck(await p.evaluate(() => TripEdit.V.plan.segs.every(s => s.look === 'mono')), 'Apply to all clips');
  await p.evaluate(() => TripEdit.A.vTool({ t: 'adj' })); const s = await p.evaluate(() => { const r = document.querySelector('.vsheet [data-k=br]'); r.value = 50; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); return [r.style.getPropertyValue('--a'), r.style.getPropertyValue('--b')]; });
  ck(s[0] === '50%' && s[1] === '75%', `Brightness fills from the middle: ${s}`);
  await p.evaluate(() => TripEdit.A.vTool({ t: 'tr' })); await p.waitForTimeout(1500); ck(await p.$eval('.m-tr-slide .m', e => getComputedStyle(e).animationName) === 'mt-slide', 'transitions move'); await p.screenshot({ path: `${OUT}/look-${name}-tr.png` });
  const bar = await p.evaluate(() => { const r = document.querySelector('.vedbar').getBoundingClientRect(); return r.width * r.height; }); ck(W >= 900 ? bar > 0 : bar === 0, W >= 900 ? 'tools stay beside the panel' : 'the panel takes the place of the tools');
  await p.click('.vsok');
  if (W >= 900) {
    await p.click('.vedback'); ck(await p.isVisible('.vedhint'), 'side panel says what to do'); const n = () => p.evaluate(() => TripEdit.V.plan.segs.length);
    await p.evaluate(() => { TripEdit.V.tlT = 5; }); await p.keyboard.press('s'); const a = await n(); await p.keyboard.press('Delete'); const d = await n(); await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z'); ck(a === 4 && d === 3 && await n() === 3, `S, Delete, Ctrl+Z: ${a}, ${d}, ${await n()}`);
    await p.keyboard.press('Space'); await p.waitForFunction(() => TripEdit.V.player, null, { timeout: 15000 }).then(() => ck(true, 'Space plays'), () => ck(false, 'Space plays')); await p.waitForTimeout(800); await p.keyboard.press('Space'); await p.waitForTimeout(300); ck(!await p.evaluate(() => !!TripEdit.V.player), 'Space pauses');
  }
  ck(!errs.length, 'no errors ' + errs.join(' | ')); await p.close();
}
(async () => { const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); await Promise.all([run(b, 390, 844, 'phone'), run(b, 1280, 800, 'desktop')]); await b.close(); })();
