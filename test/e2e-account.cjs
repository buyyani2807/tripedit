// Accounts: buying asks to sign in first (emailed code), the purchase joins the account, AI use shows up as credits left,
// a per-tool breakdown and a dated history; a second phone signs in with Google (stubbed button) and gets the plan back.
// Run: PORT=8099 node test/mock-server.js &   then   node test/e2e-account.cjs
const { chromium } = require(process.env.PW || 'playwright');
const PORT = process.env.PORT || 8099, BASE = 'http://localhost:' + PORT, OUT = process.env.OUT || '/tmp';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
// stand-in for Google's sign-in script: a button that gets an ID token from the mock server and hands it to the page
const GSI_STUB = `window.google={accounts:{id:{_cb:null,initialize(o){this._cb=o.callback},renderButton(el){const b=document.createElement('button');b.className='btn';b.id='gBtn';b.textContent='Continue with Google';b.onclick=async()=>{const t=await (await fetch('/__gtoken?sub=g-123&email=meera@example.com')).text();this._cb({credential:t})};el.appendChild(b)}}}};`;
(async () => {
  const b = await chromium.launch(), errs = [];
  const phone = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: +(process.env.DSF || 1) }); await c.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: GSI_STUB })); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errs.push(m.text()); }); return p; };
  const page = await phone();
  await page.goto(BASE + '/'); await page.waitForFunction(() => TripEdit.S.cfg?.accounts);
  await page.waitForSelector('#acctBtn:not([hidden])'); ok((await page.textContent('#acctBtn')).includes('Sign in'), 'header shows Sign in');
  // signed-out account screen
  await page.click('#acctBtn'); await page.waitForSelector('.acct .signin'); ok(/#account$/.test(page.url()), 'url is #account');
  await page.waitForSelector('#gBtn'); ok(await page.locator('#emIn').count() === 1, 'Google button and email sign-in both offered');
  ok(/stay on this phone/.test(await page.textContent('.acct')), 'says photos stay on the phone');
  await page.screenshot({ path: OUT + '/acct-signed-out.png', fullPage: true });
  // buying asks to sign in first; email code; then checkout continues
  await page.click('#tabbar [data-v=plans]'); await page.waitForSelector('[data-act=buy][data-plan=ai]');
  await page.click('[data-act=buy][data-plan=ai]'); await page.waitForSelector('#dlg:not([hidden]) .signin');
  ok(/Sign in to buy/.test(await page.textContent('#dlg')), 'buying asks to sign in first');
  await page.fill('#emIn', 'Meera@Example.com'); await page.click('#emSend'); await page.waitForSelector('#emStep2:not([hidden])');
  const mail = await (await fetch(BASE + '/__mail')).json(); const code = /(\d{6})/.exec(mail.subject)[1];
  ok(mail.to[0] === 'meera@example.com', 'code emailed to the address (lower-cased)');
  await page.screenshot({ path: OUT + '/acct-code.png' });
  await Promise.all([page.waitForURL(/session_id=/), page.fill('#emCode', code)]); // 6 digits sign in, then checkout opens (mock Stripe comes straight back)
  await page.waitForFunction(() => TripEdit.S.ent?.ai && TripEdit.S.acct?.purchases === 1, null, { timeout: 10000 });
  ok(true, 'signed in, paid, and the purchase joined the account');
  // use some AI: enhance (8 credits) and sky swap (1), as the editor would
  const used = await page.evaluate(async () => { const out = []; for (const op of ['restore', 'sky', 'sky']) { const f = new FormData(); f.set('token', localStorage.getItem('tripedit:token')); f.set('op', op); f.set('sky', 'sunset'); f.set('image', new Blob([new Uint8Array(20)], { type: 'image/jpeg' }), 'i.jpg'); const r = await fetch('/api/ai/edit', { method: 'POST', body: f }); out.push(r.status); } return out; });
  ok(used.every(s => s === 200), 'three AI edits went through');
  await page.click('#acctBtn'); await page.waitForSelector('.acct .credits');
  await page.waitForFunction(() => /50\s*of 60/.test(document.querySelector('.credits .big')?.textContent || ''), null, { timeout: 5000 }).catch(() => { });
  const big = await page.textContent('.credits .big'); ok(/50\s*of 60 left/.test(big), 'credits left: ' + big.trim());
  ok(/10 used this month/.test(await page.textContent('.credits')), '10 used this month, with the renewal date');
  const brk = await page.$$eval('.brk li', ls => ls.map(l => l.innerText.replace(/\s+/g, ' ').trim()));
  ok(brk[0] === 'AI enhance 1 use 8' && brk[1] === 'Sky swap 2 uses 2' && /Total 10/.test(brk[2]), 'breakdown: ' + brk.join(' | '));
  const hist = await page.$$eval('.hist li', ls => ls.map(l => l.innerText.replace(/\s+/g, ' ').trim()));
  ok(hist.length === 4 && /Sky swap −1 50 left/.test(hist[0]) && /AI enhance −8 52 left/.test(hist[2]) && /Premium AI started 60 credits/.test(hist[3]), 'history: ' + hist.join(' | '));
  ok(await page.locator('.acct .day').count() >= 1, 'history grouped by date');
  ok(await page.locator('#acctBtn.in').count() === 1 && (await page.textContent('#acctBtn')).trim() === 'M', 'header shows the signed-in initial');
  await page.screenshot({ path: OUT + '/acct-credits.png', fullPage: true });
  await page.click('[data-act=acctSpan][data-v=all]'); ok(await page.getAttribute('[data-act=acctSpan][data-v=all]', 'aria-selected') === 'true', 'All time tab');
  // phone 2: Google sign-in with the same email gets the plan and the history back
  const p2 = await phone(); await p2.goto(BASE + '/#account'); await p2.waitForSelector('#gBtn');
  ok(await p2.evaluate(() => !TripEdit.S.ent?.ai), 'new phone starts without Premium AI');
  await p2.click('#gBtn'); await p2.waitForSelector('.acct .credits .big');
  ok(/50\s*of 60 left/.test(await p2.textContent('.credits .big')), 'new phone: same credits after Google sign-in');
  ok(await p2.evaluate(() => TripEdit.S.ent?.ai && !!localStorage.getItem('tripedit:token')), 'new phone can use Premium AI');
  await p2.setViewportSize({ width: 1280, height: 900 }); await p2.screenshot({ path: OUT + '/acct-desktop.png', fullPage: true });
  // sign out keeps the plan on the phone; sign back in later
  await p2.click('[data-act=acctOut]'); await p2.waitForSelector('.acct .signin'); ok(await p2.evaluate(() => !localStorage.getItem('tripedit:session')), 'signed out');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
