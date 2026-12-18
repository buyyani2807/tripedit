// Sharing and invites: Post-to buttons, Story 9:16 photos, the "Made with TripEdit" tag, and an invite from one phone to another.
// Needs `node test/mock-server.js` (port 8090). Writes screenshots to OUT.
const { chromium, devices } = require('playwright');
const OUT = process.env.OUT || '/tmp', URL0 = 'http://localhost:8090/';
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok', m); };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const phone = async () => { const c = await b.newContext({ ...devices['Pixel 7'], permissions: ['clipboard-read', 'clipboard-write'] }); await c.addInitScript(() => { navigator.canShare = () => true; navigator.share = async d => { window.__shared = { n: d.files?.length || 0, type: d.files?.[0]?.type, text: d.text || '', url: d.url }; }; }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); return p; };
  // phone A: sample trip -> share screen
  const a = await phone(); await a.goto(URL0); await a.waitForFunction(() => TripEdit.S.cfg?.invites);
  await a.evaluate(() => TripEdit.A.demo()); await a.waitForFunction(() => !TripEdit.S.running && TripEdit.S.project?.items.length >= 10 && TripEdit.S.project.items.every(i => i.status === 'done' || i.status === 'error'), null, { timeout: 120000 });
  await a.click('#createBtn'); await a.waitForTimeout(800); await a.evaluate(() => TripEdit.A.go ? TripEdit.A.go({ v: 'share' }) : null); await a.waitForSelector('.invite');
  ok(await a.isVisible('text=Small “Made with TripEdit” tag'), 'tag toggle on the share screen');
  // free user can't untick the tag: Premium dialog
  await a.locator('[data-chg=markTog]').first().click(); ok(await a.isVisible('text=Remove the tag with Premium'), 'unticking as a free user explains Premium'); await a.click('#mkKeep');
  ok(await a.locator('[data-chg=markTog]').first().isChecked(), 'tag stays on for free users');
  // Story 9:16 photos
  await a.click('[data-act=aspect][data-v="0.5625"]'); await a.waitForTimeout(1500);
  await a.locator('button:has-text("Create")').last().click(); await a.waitForFunction(() => TripEdit.S.out.photos?.files.length, null, { timeout: 120000 });
  const dims = await a.evaluate(async () => { const f = TripEdit.S.out.photos.files[0]; const bm = await createImageBitmap(f.blob); return [bm.width, bm.height, f.name]; });
  ok(dims[0] === 1080 && dims[1] === 1920 && /9x16/.test(dims[2]), 'Story photos are 1080x1920: ' + dims.join(' '));
  const story = await a.evaluate(async () => { const f = TripEdit.S.out.photos.files[0]; return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f.blob); }); });
  require('fs').writeFileSync(OUT + '/story.jpg', Buffer.from(story.split(',')[1], 'base64'));
  ok(await a.isVisible('[data-act=postTo][data-p=status]'), 'Post to WhatsApp Status button');
  // the share list gets the files, and WhatsApp gets the invite link in the caption
  await a.evaluate(() => { window.__shared = null; });
  await a.click('[data-act=postTo][data-p=status]'); await a.waitForTimeout(300);
  const sh = await a.evaluate(() => window.__shared); ok(sh && sh.n >= 1 && /image\/jpeg/.test(sh.type) && /Made with TripEdit/.test(sh.text), 'Status share: ' + JSON.stringify(sh));
  await a.screenshot({ path: OUT + '/share-phone.png', fullPage: true });
  // invite: makes a code
  await a.click('[data-act=invite][data-p=share]'); await a.waitForTimeout(500);
  const inv = await a.evaluate(() => ({ ref: TripEdit.S.ref, msg: window.__shared }));
  ok(/^[A-Z2-9]{6}$/.test(inv.ref?.code) && inv.msg.url.includes('?ref=' + inv.ref.code), 'invite link ' + inv.msg?.url);
  await a.locator('.invite').screenshot({ path: OUT + '/invite-card.png' });
  // phone B opens the link, makes something, both get credits
  const bp = await phone(); await bp.goto(URL0 + '?ref=' + inv.ref.code); await bp.waitForFunction(() => TripEdit.S.cfg);
  ok(!/ref=/.test(bp.url()) && await bp.evaluate(() => localStorage.getItem('tripedit:invitedBy')), 'invite code remembered, address bar tidied');
  // the invited friend sees a welcome card on Home with the 1-tap reel
  await bp.waitForSelector('#welcCard', { timeout: 8000 }).catch(() => { });
  ok(await bp.isVisible('#welcCard [data-act=quick]') && /3 free AI edits/.test(await bp.textContent('#welcCard')), 'welcome card for an invited friend');
  await bp.locator('#welcCard').screenshot({ path: OUT + '/welcome-card.png' });
  await bp.evaluate(() => TripEdit.growAfterExport()); await bp.waitForTimeout(400);
  const bref = await bp.evaluate(() => TripEdit.S.ref); ok(bref?.credits === 3, 'friend got 3 credits');
  ok(await bp.evaluate(() => typeof TripEdit.S.ref.code === 'string' && !localStorage.getItem('tripedit:invitedBy')), 'claimed once');
  await a.reload(); await a.waitForFunction(() => TripEdit.S.ref?.invited === 1, null, { timeout: 8000 }).catch(() => { });
  ok(await a.evaluate(() => TripEdit.S.ref.credits === 5 && TripEdit.S.ref.invited === 1), 'inviter got 5 credits');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  // the tag drawn on a 9:16 video frame and a collage corner
  const marks = await a.evaluate(() => { const c = document.createElement('canvas'); c.width = 540; c.height = 960; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 960); g.addColorStop(0, '#5aa0d8'); g.addColorStop(1, '#2a6a3a'); x.fillStyle = g; x.fillRect(0, 0, 540, 960); TripEdit.drawMark(x, 540, 960, 'tl'); TripEdit.drawMark(x, 540, 960); return c.toDataURL('image/png'); });
  require('fs').writeFileSync(OUT + '/marks.png', Buffer.from(marks.split(',')[1], 'base64'));
  // the ending card on the last 1.6 s of a free reel (9:16 and 16:9), and the corner tag before it
  const outro = await a.evaluate(() => { const T = TripEdit, shots = [[540, 960, 8.0], [540, 960, 9.95], [960, 540, 9.95], [540, 960, 5]]; const c = document.createElement('canvas'); c.width = 540 * 3 + 960; c.height = 960; const X = c.getContext('2d');
    let ox = 0; const info = []; for (const [w, h, t] of shots) { const f = document.createElement('canvas'); f.width = w; f.height = h; const x = f.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5aa0d8'); g.addColorStop(1, '#2a6a3a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      T.drawReelMark(x, w, h, t, 10); const d = x.getImageData(w / 2 - 2, h * (w > h ? 0.6 : 0.68) + 115, 4, 4).data; info.push(d[2] < 80); X.drawImage(f, ox, 0); ox += w; }
    return { url: c.toDataURL('image/png'), info }; });
  require('fs').writeFileSync(OUT + '/outro.png', Buffer.from(outro.url.split(',')[1], 'base64'));
  ok(JSON.stringify(outro.info) === '[false,true,true,false]', 'ending card only in the last 1.6 s: ' + JSON.stringify(outro.info));
  // mytripedit.com/#invite opens the invite card without a project
  const c3 = await phone(); await c3.goto(URL0 + '#invite'); await c3.waitForSelector('#dlg .invite', { timeout: 10000 }).catch(() => { });
  ok(await c3.isVisible('#dlg .invite') && /\?ref=[A-Z2-9]{6}/.test(await c3.textContent('#dlg')), '#invite shows a personal link');
  ok(await c3.isVisible('#dlg [data-act=refEnter]') === false, 'no "enter a code" once this device has its own code');
  await c3.locator('#dlg .panel').screenshot({ path: OUT + '/invite-dialog.png' });
  // admin Invites card
  const ad = await b.newPage(); await ad.goto(URL0 + 'admin'); await ad.fill('#tok', 'owner-secret-123'); await ad.click('#lf button'); await ad.waitForFunction(() => document.getElementById('iAll')?.textContent !== '–', null, { timeout: 10000 }).catch(() => { });
  ok(+(await ad.textContent('#iAll')) >= 1 && (await ad.textContent('#iRows')).includes(inv.ref.code), 'admin Invites card: ' + await ad.textContent('#iAll') + ' joined, top inviter listed');
  await ad.setViewportSize({ width: 1100, height: 900 }); await ad.locator('#invCard').screenshot({ path: OUT + '/admin-invites.png' });
  await b.close();
})();
