// Unfinished video edits are kept on the phone: cut + text + sticker + sound effect + song + overlay survive a reload and open again from Home;
// a second edit gets its own copy; Delete, Clear all and Discard remove the copy and its files; an edit still opens in the Studio.
// Needs the 8091 server for public/, test/make_clips.sh clips in CLIPS (default /home/user/vtest) and /tmp/msfx/song.wav (see e2e-mysongs.cjs).
const { chromium } = require('/opt/node-tools/node_modules/playwright'), path = require('path');
const DIR = process.env.CLIPS || '/home/user/vtest', OUT = process.env.OUT || '/tmp', URL0 = 'http://localhost:8091/index.html', f = n => path.join(DIR, n);
const check = (ok, m) => { console.log(ok ? 'ok:' : 'FAIL', m); if (!ok) process.exitCode = 1; };
const keys = page => page.evaluate(() => new Promise(res => { const r = indexedDB.open('tripedit'); r.onsuccess = () => { const q = r.result.transaction('blobs').objectStore('blobs').getAllKeys(); q.onsuccess = () => { r.result.close(); res(q.result.filter(k => /^vd(raft|f):/.test(k))); }; }; }));
const state = page => page.evaluate(() => { const V = TripEdit.V, r = x => +(+x).toFixed(3); return { segs: V.plan.segs.map(s => [V.clips.find(c => c.id === s.clip).name, r(s.in), r(s.dur), s.look || '']), layers: V.layers.map(L => [L.kind, L.text, r(L.t0), r(L.t1), L.x, L.y]), audio: V.audio.map(a => [a.kind, a.name, r(a.t0), r(V.abuf.get(a.id).duration)]), music: [V.opt.music, V.music?.name, r(V.music?.buf.duration || 0)], total: r(V.plan.total), preset: V.opt.preset, style: V.opt.style }; });
const ready = page => page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 });
const loud = (page, t) => page.evaluate(async t => { const m = await TripEdit.vMixAudio(TripEdit.V.plan), a = m.getChannelData(0), k = Math.round(t * m.sampleRate); let p = 0; for (let i = k; i < k + m.sampleRate / 2 && i < a.length; i++) p = Math.max(p, Math.abs(a[i])); return p; }, t);
async function pickEdit(page, files) {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => { TripEdit.A.vPlainOpen(); })]); await fc.setFiles(files.map(f)); await page.click('#vMakeBtn'); await ready(page); await page.waitForTimeout(500);
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), page = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  page.setDefaultTimeout(12000); page.on('pageerror', e => check(false, 'page error ' + e.message)); page.on('console', m => { if (/edit not saved/.test(m.text())) check(false, m.text()); });
  try {
    await page.goto(URL0); await page.waitForSelector('.ctile'); check(!await page.isVisible('#vdrafts'), 'no unfinished videos at first');
    await pickEdit(page, ['talk2.webm', 'photo1.jpg']);
    // cut, filter, text, sticker, sound effect, overlay, own song
    await page.evaluate(() => { const { V, A } = TripEdit; V.tlT = 3; A.vSplit(); }); await page.waitForTimeout(400);
    await page.evaluate(() => { const { V, A } = TripEdit; V.sel = 0; A.vDelSeg(); V.sel = 0; A.vSet({ k: 'look', v: 'mono' }); A.vEdBack(); V.tlT = 1; });
    await page.click('.vedbar [data-b=text]'); await page.click('.vedbar [data-act=vAddText]'); await page.fill('#dlgIn', 'Goa trip'); await page.click('#dlgOk');
    await page.evaluate(async () => { const { A } = TripEdit; A.vAddStk({ v: '🔥' }); await A.vAddSfx({ v: 'ding' }); });
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => { TripEdit.A.vAddPip(); })]); await fc.setFiles(f('broll1.webm')); await page.waitForFunction(() => TripEdit.V.layers.length === 3);
    await page.evaluate(() => { TripEdit.A.vMySongs(); }); await page.setInputFiles('#msPick', '/tmp/msfx/song.wav'); await page.waitForFunction(() => TripEdit.V.music && !TripEdit.V.busy, null, { timeout: 20000 }); await page.waitForTimeout(900);
    const was = await state(page), loudWas = await loud(page, 2); await page.waitForTimeout(3500);
    const k1 = await keys(page); check(k1.length === 6, `saved: the edit, 2 clips, sound, overlay, song ${k1.length} (${k1.map(k => k.split(':').slice(2).join(':').slice(0, 6)).join(' ')})`);
    // closed and opened again
    await page.goto('about:blank'); await page.goto(URL0); await page.waitForSelector('#vdrafts .vdr'); await page.locator('#vdrafts').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${OUT}/drafts-home.png` });
    await page.click('#vdrafts [data-act=vdOpen]'); await ready(page); await page.waitForTimeout(1200);
    const now = await state(page), loudNow = await loud(page, 2);
    check(JSON.stringify(now) === JSON.stringify(was), 'cuts, filter, text, sticker, sound, overlay and song are back as they were' + (JSON.stringify(now) === JSON.stringify(was) ? '' : `\n${JSON.stringify(was)}\n${JSON.stringify(now)}`));
    check(loudNow > 0.05 && Math.abs(loudNow - loudWas) < 0.03, `same soundtrack (${loudWas.toFixed(2)} / ${loudNow.toFixed(2)})`); check(await page.evaluate(() => document.body.classList.contains('ved')), 'opens in the editor');
    await page.screenshot({ path: `${OUT}/drafts-editor.png` });
    await page.click('#vPlayBtn'); await page.waitForFunction(() => TripEdit.V.player?.t > 0.5, null, { timeout: 15000 }); await page.click('#vPlayBtn'); check(true, 'plays');
    // a later change is saved to the same copy; the page is reloaded inside the Video editor
    await page.evaluate(() => { TripEdit.V.tlT = 2; TripEdit.A.vAddStk({ v: '🎉' }); }); await page.waitForTimeout(2200); check((await keys(page)).length === 6, 'a change goes into the same copy');
    await page.reload(); await page.waitForSelector('#vdrafts .vdr'); check(/video/.test(page.url()) && await page.isVisible('#vdrafts'), 'after a reload the Video editor offers it');
    // another video: its own copy, the first stays
    await pickEdit(page, ['broll2.webm']); await page.waitForTimeout(2600); let k = await keys(page); check(k.filter(x => /^vdraft/.test(x)).length === 2, 'a second edit is kept next to the first');
    await page.evaluate(() => { TripEdit.V.ed = false; TripEdit.A.vClear({}); }); await page.waitForTimeout(500); k = await keys(page); check(k.length === 6, `Clear all removes that edit and its files only (${k.length})`);
    await page.evaluate(() => TripEdit.A.vPlainOpen()); await page.goto(URL0); await page.waitForSelector('#vdrafts .vdr'); check((await page.$$('#vdrafts .vdr')).length === 1, 'one left');
    await page.click('#vdrafts [data-act=vdOpen]'); await ready(page); check(await page.evaluate(() => TripEdit.V.layers.length) === 4, 'the later sticker is there too');
    await page.evaluate(() => TripEdit.A.vEdClose()); await page.click('.dsc[data-k=studio] .dscb'); await page.click('.dscy'); await page.waitForTimeout(600); check((await keys(page)).length === 0, 'Discard removes everything');
    // Delete on Home, thrown away right after a change
    await pickEdit(page, ['broll2.webm']); await page.waitForTimeout(2600); await page.goto(URL0); await page.click('#vdrafts [data-act=vdDel]'); await page.click('#dlgOk'); await page.waitForTimeout(500); check((await keys(page)).length === 0 && !await page.isVisible('#vdrafts'), 'Delete on Home removes it');
    await pickEdit(page, ['broll2.webm']); await page.evaluate(() => { TripEdit.A.vAddStk({ v: '🎉' }); setTimeout(() => TripEdit.A.vClear({}), 1490); }); await page.waitForTimeout(3500); check((await keys(page)).length === 0, 'thrown away while saving: nothing comes back');
  } catch (e) { check(false, e.message.slice(0, 500)); await page.screenshot({ path: `${OUT}/drafts-fail.png` }).catch(() => { }); }
  await b.close();
})();
