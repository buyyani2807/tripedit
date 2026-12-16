// AI credit top-ups: a signed-in buyer with no plan buys 25 credits (mock Stripe), uses AI with them, sees them on the
// account screen; then starts Premium AI and buys 60 more: monthly credits are used first, bought ones stay.
// Run: PORT=8099 node test/mock-server.js &   then   node test/e2e-topup.cjs
const { chromium } = require(process.env.PW || 'playwright');
const PORT = process.env.PORT || 8099, BASE = 'http://localhost:' + PORT, OUT = process.env.OUT || '/tmp';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
const GSI_STUB = `window.google={accounts:{id:{_cb:null,initialize(o){this._cb=o.callback},renderButton(el){const b=document.createElement('button');b.className='btn';b.id='gBtn';b.textContent='Continue with Google';b.onclick=async()=>{const t=await (await fetch('/__gtoken?sub=g-123&email=meera@example.com')).text();this._cb({credential:t})};el.appendChild(b)}}}};`;
(async () => {
  const b = await chromium.launch(), errs = [];
  const phone = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: +(process.env.DSF || 1) }); await c.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: GSI_STUB })); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push(m.text()); }); return p; };
  const page = await phone();
  await page.goto(BASE + '/'); await page.waitForFunction(() => TripEdit.S.cfg?.accounts && TripEdit.S.pay);
  await page.click('#tabbar [data-v=plans]'); await page.waitForSelector('.packs [data-plan=pack25]');
  ok(/25 credits · \$2\.49/.test(await page.textContent('[data-plan=pack25]')) && /60 credits · \$5\.49/.test(await page.textContent('[data-plan=pack60]')), 'plans page offers both packs');
  await page.screenshot({ path: OUT + '/topup-plans.png', fullPage: true });
  await page.click('[data-act=buy][data-plan=pack25]'); await page.waitForSelector('#dlg:not([hidden]) .signin');
  await page.fill('#emIn', 'ravi@example.com'); await page.click('#emSend'); await page.waitForSelector('#emStep2:not([hidden])');
  const code = /(\d{6})/.exec((await (await fetch(BASE + '/__mail')).json()).subject)[1];
  await Promise.all([page.waitForURL(/session_id=/), page.fill('#emCode', code)]);
  await page.waitForFunction(() => TripEdit.S.ent?.extra === 25, null, { timeout: 10000 });
  ok(await page.evaluate(() => !TripEdit.S.ent.premium && !TripEdit.S.ent.ai), '25 bought credits, no plan');
  // AI with bought credits
  const st = await page.evaluate(async () => { const f = new FormData(); f.set('token', localStorage.getItem('tripedit:token')); f.set('op', 'restore'); f.set('image', new File([new Uint8Array(10)], 'i.jpg')); const r = await fetch('/api/ai/edit', { method: 'POST', body: f }); return [r.status, r.headers.get('x-credits-extra')]; });
  ok(st[0] === 200 && st[1] === '17', 'AI enhance with bought credits: ' + st.join(' '));
  await page.click('#acctBtn'); await page.waitForSelector('.acct .credits');
  await page.waitForFunction(() => /17 bought credits/.test(document.querySelector('.acct .credits')?.textContent || ''), null, { timeout: 5000 }).catch(() => { });
  const cr = await page.textContent('.acct .credits'); ok(/17 bought credits/.test(cr), 'account shows bought credits');
  const hist = await page.$$eval('.hist li', ls => ls.map(l => l.innerText.replace(/\s+/g, ' ').trim()));
  ok(/AI enhance −8 17 left/.test(hist[0]) && /Bought 25 credits 25 credits/.test(hist[1]), 'history: ' + hist.join(' | '));
  await page.screenshot({ path: OUT + '/topup-account.png', fullPage: true });
  // start Premium AI: the bought credits come along; then 60 more
  await page.click('#tabbar [data-v=plans]'); await page.waitForSelector('[data-act=buy][data-plan=ai]');
  await Promise.all([page.waitForURL(/session_id=/), page.click('[data-act=buy][data-plan=ai]')]);
  await page.waitForFunction(() => TripEdit.S.ent?.ai, null, { timeout: 10000 });
  ok(await page.evaluate(() => TripEdit.S.ent.credits === 60 && TripEdit.S.ent.extra === 17), 'Premium AI started, bought credits kept: ' + await page.evaluate(() => JSON.stringify([TripEdit.S.ent.credits, TripEdit.S.ent.extra])));
  await page.click('#tabbar [data-v=plans]'); await page.waitForSelector('[data-act=buy][data-plan=pack60]');
  await Promise.all([page.waitForURL(/session_id=/), page.click('[data-act=buy][data-plan=pack60]')]);
  await page.waitForFunction(() => TripEdit.S.ent?.extra === 77, null, { timeout: 10000 }).catch(() => { });
  ok(await page.evaluate(() => TripEdit.S.ent.ai && TripEdit.S.ent.credits === 60 && TripEdit.S.ent.extra === 77), '60 more added to the same purchase: ' + await page.evaluate(() => JSON.stringify(TripEdit.S.ent)));
  await page.click('#tabbar [data-v=ai]'); await page.waitForSelector('.ahst.on');
  ok(/60 AI credits left this month · 77 bought AI credits left/.test(await page.textContent('.ahst.on')), 'AI tab shows both kinds of credits');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
