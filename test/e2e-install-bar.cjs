// Header install button on phones (Dec 18): highlighted, labelled "App", fits next to Sign in and EN.
// run: (cd public && python3 -m http.server 8093) then node test/e2e-install-bar.cjs
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const [name, dev] of [['iphone', devices['iPhone 15 Pro']], ['android', devices['Pixel 7']], ['small', { ...devices['iPhone SE'], userAgent: devices['iPhone 15 Pro'].userAgent }]]) {
    const ctx = await b.newContext({ ...dev, deviceScaleFactor: name === 'iphone' ? 2 : 1 });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8093/?nosw'); await p.waitForTimeout(1500);
    if (name === 'android') await p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = 1; }; e.userChoice = Promise.resolve({}); dispatchEvent(e); });
    await p.evaluate(() => { const a = document.querySelector('#acctBtn'); if (a) a.hidden = false; });
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const i = document.querySelector('#instBtn'), t = document.querySelector('.top'); const ir = i.getBoundingClientRect(); return { shown: !i.hidden && ir.width > 0, right: ir.right, vw: innerWidth, text: i.innerText.trim(), topH: t.getBoundingClientRect().height }; });
    console.log(name, JSON.stringify(r), errs); if (!r.shown || r.right > r.vw || errs.length) bad++;
    await p.screenshot({ path: `/tmp/ib-${name}.png` });
    await p.click('#instBtn'); await p.waitForTimeout(300);
    if (name === 'android') console.log('prompted', await p.evaluate(() => window.__prompted));
    else console.log('guide', !!(await p.$('#instT')));
    await ctx.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
