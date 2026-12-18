const { chromium, devices } = require('playwright') /* run: (cd public && python3 -m http.server 8093) */;
(async () => {
  const b = await chromium.launch();
  for (const [name, dev] of [['iphone', devices['iPhone 15 Pro']], ['android', devices['Pixel 7']], ['small', {...devices['iPhone SE'], userAgent: devices['iPhone 15 Pro'].userAgent}]]) {
    const ctx = await b.newContext({ ...dev, deviceScaleFactor: name==='iphone'?2:1 });
    const p = await ctx.newPage(); const errs=[]; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8093/?nosw'); await p.waitForTimeout(1500);
    if (name === 'android') { await p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = 1; }; e.userChoice = Promise.resolve({}); dispatchEvent(e); }); await p.waitForTimeout(300); }
    const vis = await p.$('.instbar'); console.log(name, 'bar', !!vis, errs);
    await p.screenshot({ path: `/tmp/ib-${name}.png` });
    if (name === 'iphone') { await p.click('.instbar .btn'); await p.waitForTimeout(400); await p.screenshot({ path: '/tmp/ib-guide.png' }); await p.click('[data-act=langClose]');
      await p.click('.ib-x'); await p.reload(); await p.waitForTimeout(1200); console.log('after dismiss', !!(await p.$('.instbar'))); }
    if (name === 'android') { await p.click('.instbar .btn'); console.log('prompted', await p.evaluate(()=>window.__prompted)); await p.waitForTimeout(300); console.log('bar after prompt', !!(await p.$('.instbar'))); }
    await ctx.close();
  }
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage(); await p.goto('http://localhost:8093/?nosw'); await p.waitForTimeout(1000);
  console.log('desktop bar', !!(await p.$('.instbar')));
  await b.close();
})();
