// Send feedback (home footer, /#feedback, the Done card) and the /contact form, then the owner's Feedback card on /admin.
// Needs `node test/mock-server.js` (port 8090). Writes screenshots to OUT.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || '/tmp', URL0 = 'http://localhost:8090/';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ ...devices['Pixel 7'] }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL0); await p.waitForSelector('.foot');
  // footer: Contact us + Send feedback
  ok(await p.locator('.foot a[href="/contact"]').count() === 1, 'footer links to /contact');
  await p.locator('.foot [data-act=feedback]').scrollIntoViewIfNeeded(); await p.locator('.foot [data-act=feedback]').click();
  await p.waitForSelector('.fbpanel');
  // nothing picked: asks for a rating or words
  await p.click('#fbSend'); ok(/Tap a face/.test(await p.textContent('#fbErr')), 'empty feedback is not sent');
  await p.click('.fbfaces [data-r="5"]'); ok(await p.getAttribute('.fbkinds [data-k=love]', 'aria-checked') === 'true', '5 faces picks "Love it"');
  await p.fill('#fbText', 'Reels in Hindi are amazing. Please add more wedding songs.'); await p.fill('#fbEmail', 'bad-email');
  await p.screenshot({ path: OUT + '/feedback-phone.png' });
  await p.click('#fbSend'); ok(/doesn’t look right/.test(await p.textContent('#fbErr')), 'bad email is caught');
  await p.fill('#fbEmail', 'fan@example.com'); await p.click('#fbSend');
  await p.waitForFunction(() => document.getElementById('dlg').hidden); ok(/reply by email/.test(await p.textContent('#toast')), 'thank-you toast after sending');
  // the Done card ask is hidden for a week after sending
  ok(!(await p.evaluate(() => TripEdit.nextCard('reel'))).includes('fbask'), 'Done card stops asking after feedback was sent');
  await p.evaluate(() => localStorage.removeItem('tripedit:fbSent'));
  ok((await p.evaluate(() => TripEdit.nextCard('reel'))).includes('data-act="feedback"'), 'Done card asks for feedback');
  // /#feedback opens the dialog straight away
  const p2 = await ctx.newPage(); await p2.goto(URL0 + '#feedback'); await p2.waitForSelector('.fbpanel'); ok(true, '/#feedback opens the dialog');
  await p2.click('.fbfaces [data-r="2"]'); ok(await p2.getAttribute('.fbkinds [data-k=idea]', 'aria-checked') === 'true', 'kind stays as picked'); await p2.click('#fbSend');
  await p2.waitForFunction(() => document.getElementById('dlg').hidden);
  // contact page form
  const c = await ctx.newPage(); c.on('pageerror', e => errs.push(e.message)); await c.goto(URL0 + 'contact.html');
  ok(await c.locator('a[href="mailto:support@mytripedit.com"]').count() >= 1, 'contact page shows the email');
  await c.click('#cs'); ok(/write your message/.test(await c.textContent('#msg')), 'contact form wants a message');
  await c.selectOption('#ck', 'other'); await c.fill('#ct', 'We are a wedding studio in Pune and want to partner.'); await c.fill('#ce', 'studio@example.com');
  await c.screenshot({ path: OUT + '/contact-phone.png', fullPage: true });
  await c.click('#cs'); await c.waitForFunction(() => /Thank you/.test(document.getElementById('msg').textContent)); ok(true, 'contact form sends');
  // owner sees all three on /admin
  const d = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); d.on('pageerror', e => errs.push(e.message));
  await d.goto(URL0 + 'admin'); await d.fill('#tok', 'owner-secret-123'); await d.keyboard.press('Enter');
  await d.waitForFunction(() => document.querySelectorAll('#fRows tr').length >= 3);
  ok(await d.textContent('#fAll') === '3', 'admin counts 3 messages');
  ok(/wedding studio/.test(await d.textContent('#fRows')) && /fan@example.com/.test(await d.textContent('#fRows')), 'admin lists messages and reply-to email');
  await d.locator('[data-fb]').first().click(); await d.waitForFunction(() => document.getElementById('fOpen').textContent === '2'); ok(true, 'mark handled');
  await d.locator('#fbCard').scrollIntoViewIfNeeded(); await d.locator('#fbCard').screenshot({ path: OUT + '/feedback-admin.png' });
  // desktop home: the AI section with the calmer teal
  const h = await (await b.newContext({ viewport: { width: 1320, height: 940 }, deviceScaleFactor: 1 })).newPage(); await h.goto(URL0); await h.waitForSelector('.aicol.free');
  const bc = await h.$eval('.aicol.free', e => getComputedStyle(e).borderTopColor); ok(/0\.12\)/.test(bc), 'free card border toned down: ' + bc);
  await h.locator('.aicol.free').scrollIntoViewIfNeeded(); await h.locator('.aicol.free').evaluate(e => e.closest('section').scrollIntoView());
  await h.locator('.aicol.free').evaluate(e => e.closest('section')).then(() => h.locator('.aicol.free >> xpath=ancestor::section').screenshot({ path: OUT + '/ai-section-desktop.png' }));
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
})();
