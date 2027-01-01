// "No template": the first choice in Reel Studio's template row, and for one-tap reels from Home and on the finished reel.
// Needs: python3 -m http.server 8091 -d public; clips from test/make_action.sh in CLIPS (default /tmp/act).
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const CLIPS = process.env.CLIPS || '/tmp/act', OUT = process.env.OUT || '/tmp/no-tpl', BASE = process.env.BASE || 'http://localhost:8091'; fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { console.log(c ? 'ok:' : 'FAIL', m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], files = fs.readdirSync(CLIPS).filter(f => f.endsWith('.webm')).sort().map(f => path.join(CLIPS, f));
  const open = async () => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + '/index.html?nosw'); await p.waitForSelector('#tplHome .tcard'); return p; };
  const studio = (async () => {
    const p = await open(); await p.evaluate(() => TripEdit.A.studio()); await p.waitForSelector('#vstyles .tnone'); await p.setInputFiles('#vpick', files); await p.waitForFunction(() => TripEdit.V.clips.length === 4 && TripEdit.V.clips.every(c => c.status === 'done'), null, { timeout: 90000 });
    const st = () => p.evaluate(() => { const V = TripEdit.V, n = document.querySelector('#vstyles .tnone'); return { tpl: V.opt.tpl, hook: V.opt.hook, on: n.getAttribute('aria-pressed'), first: n === document.querySelector('#vstyles .tcard'), tl: V.layers.filter(l => l.tpl).length, pt: V.plan?.tpl, shots: V.plan?.segs.length }; });
    let s = await st(); ok(s.first && s.on === 'true' && !s.tpl && !s.hook, 'Studio: first card, chosen until a template is picked'); await p.screenshot({ path: OUT + '/studio.png' });
    await p.click('#vstyles .tcard >> nth=1'); s = await st(); ok(s.tpl && s.on === 'false', 'a template can be picked: ' + s.tpl);
    await p.click('#vMakeBtn'); await p.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 90000 });
    await p.evaluate(() => document.querySelector('#vstyles .tnone').click()); await p.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy && !TripEdit.V.plan.tpl, null, { timeout: 60000 }); s = await st(); ok(!s.tpl && !s.hook && !s.tl && s.on === 'true' && s.shots > 0, 'No template: its words, hook and stickers are gone, reel remade ' + JSON.stringify(s));
  })();
  const quick = (async () => {
    const p = await open(); await p.waitForSelector('[data-act=quick][data-none]'); await p.locator('.qkcard').screenshot({ path: OUT + '/home.png' });
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); ok(over <= 0, 'home fits the phone');
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-act=quick][data-none]')]); await p.evaluate(() => { TripEdit.V.opt.len = 15; }); await fc.setFiles(files); await p.waitForSelector('.qk-share', { timeout: 150000 });
    const st = () => p.evaluate(() => ({ tpl: TripEdit.V.opt.tpl, layers: TripEdit.V.layers.length, hook: TripEdit.V.opt.hook, badge: document.querySelector('#qkBadge').textContent, size: TripEdit.V.out?.blob.size, music: TripEdit.V.opt.music, acts: document.querySelector('#qkAct').innerText }));
    let s = await st(); ok(!s.tpl && !s.hook && !s.layers && s.size > 1e5 && s.music !== 'none', 'one-tap reel without a template ' + JSON.stringify(s)); await p.screenshot({ path: OUT + '/ready.png' });
    await p.click('[data-act=qNext]'); await p.waitForFunction(() => TripEdit.V.busy); await p.waitForSelector('.qk-share', { timeout: 150000 }); s = await st(); ok(!!s.tpl && /No template/.test(s.acts), 'switches to a trend: ' + s.tpl);
    await p.click('[data-act=qNone]'); await p.waitForFunction(() => TripEdit.V.busy); ok(!(await st()).tpl, 'and back to no template');
  })();
  await Promise.all([studio, quick]); ok(!errs.length, 'no page errors ' + errs.join(' | ')); await b.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
