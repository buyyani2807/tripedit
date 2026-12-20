// Reel Studio on a phone-size screen: once a reel is made it can be deleted (keeping the clips or picking new ones),
// and after Export reel a "Make another?" card sits right under Save video with "New reel, same clips" / "new clips".
// An unsaved export asks before it is thrown away. The 1-tap trend reel offers "New reel" when it is ready.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and the fixtures: python3 test/make_story.py /tmp/story
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), DIR = path.join(process.env.STORY || '/tmp/story', 'studio-beach');
const OUT = process.env.OUT || '/tmp/again-out', URL = 'http://localhost:8091/index.html#studio';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, acceptDownloads: true, hasTouch: true, isMobile: true });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|huggingface|jsdelivr/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForSelector('#vpick', { state: 'attached' });
  await page.evaluate(() => { const o = TripEdit.V.opt; o.cap = 'off'; o.tpl = ''; o.len = 10; o.style = 'vlog'; o.music = 'sunny'; });
  const files = fs.readdirSync(DIR).filter(f => /\.(webm|mp4|jpg)$/.test(f)).map(f => path.join(DIR, f));
  await page.setInputFiles('#vpick', files);
  const make = async () => { await page.click('#vMakeBtn'); await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 180000 }); await page.click('[data-act=vEdClose]'); // these checks use the classic layout; test/e2e-editor.cjs covers the full-screen editor
  };
  const st = () => page.evaluate(() => { const V = TripEdit.V; return { plan: !!V.plan, clips: V.clips.length, out: !!V.out, layers: V.layers.length, cuts: (V.cuts || []).length, seed: V.opt.seed }; });
  await make(); const n0 = (await st()).clips; console.log('made', await st());

  // 1) Delete this reel: visible right under the preview, asks, keeps clips
  const del = await page.$eval('#vDelReel', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), p = document.querySelector('.player').getBoundingClientRect(); return { w: r.width, below: r.top - p.bottom }; });
  if (!del.w || del.below < 0 || del.below > 60) fail('Delete button not right under the preview ' + JSON.stringify(del));
  await page.screenshot({ path: `${OUT}/1-made.png` });
  await page.tap('#vDelReel'); await page.waitForSelector('#dlg:not([hidden]) #dlgKeep');
  await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/2-delete-ask.png` });
  await page.tap('#dlgNo'); if (!(await st()).plan) fail('Cancel deleted the reel');
  await page.tap('#vDelReel'); await page.tap('#dlgKeep'); await page.waitForTimeout(400);
  let s = await st(); console.log('after delete', s);
  if (s.plan || s.layers || s.cuts || s.clips !== n0) fail('delete should drop the reel and keep the clips ' + JSON.stringify(s));
  if (await page.$('#vDelReel')) fail('Delete button still shown with no reel');
  await page.screenshot({ path: `${OUT}/3-deleted.png` });

  // 2) make again, export; the "Make another?" card is right under Save video
  await make(); if (!(await st()).plan) fail('could not make a reel after deleting');
  await page.$eval('#vExpBtn', e => e.scrollIntoView({ block: 'center' })); await page.tap('#vExpBtn');
  await page.waitForFunction(() => TripEdit.V.out && !TripEdit.V.busy, null, { timeout: 180000 });
  const pos = await page.evaluate(() => { const sv = document.querySelector('[data-act=vSave]'), c = document.querySelector('.vagain'); if (!sv || !c) return null; c.scrollIntoView({ block: 'center' }); return { gap: c.getBoundingClientRect().top - sv.getBoundingClientRect().bottom, btns: [...c.querySelectorAll('button')].map(x => x.textContent.trim()), others: [...document.querySelectorAll('.nextc:not(.vagain) button')].map(x => x.dataset.act) }; });
  console.log('after export', pos);
  if (!pos || pos.gap > 40) fail('Make another card should sit just under Save video');
  if (pos && pos.others.includes('vNewReel')) fail('lower card repeats New reel');
  await page.screenshot({ path: `${OUT}/4-exported.png` });

  // 3) New reel, same clips with an unsaved video: asks; "Save video first" saves, then it goes without asking
  await page.tap('[data-act=vAgainSame]'); await page.waitForSelector('#dlg:not([hidden]) #dlgSave');
  await page.waitForTimeout(600); await page.screenshot({ path: `${OUT}/5-unsaved-ask.png` });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), page.tap('#dlgSave')]);
  if (!dl) fail('Save video first did not save'); else console.log('saved', dl.suggestedFilename());
  if (!(await st()).out) fail('saving should keep the reel');
  await page.tap('[data-act=vAgainSame]'); await page.waitForTimeout(400);
  if (await page.$('#dlg:not([hidden])')) fail('asked again after saving');
  s = await st(); console.log('same clips', s); if (s.plan || s.out || s.clips !== n0) fail('same clips should keep clips and drop the reel');
  await page.screenshot({ path: `${OUT}/6-same-clips.png` });

  // 4) New reel, new clips: clears and opens the picker
  await make();
  const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null), page.$eval('[data-act=vAgainNew]', e => e.scrollIntoView({ block: 'center' })).then(() => page.tap('[data-act=vAgainNew]'))]);
  s = await st(); console.log('new clips', s, 'picker', !!fc);
  if (!fc) fail('picker did not open'); if (s.clips || s.plan) fail('new clips should clear');
  if (fc) { await fc.setFiles(files.slice(0, 6)); await page.waitForTimeout(500); if ((await st()).clips !== 6) fail('new picks not added'); }

  // 5) 1-tap trend reel: "New reel" once ready
  const [qc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.evaluate(() => TripEdit.A.quick())]);
  await qc.setFiles(files.slice(0, 8));
  await page.waitForSelector('#qkAct [data-act=qAgain]', { timeout: 180000 });
  await page.$eval('#qkAct [data-act=qAgain]', e => e.scrollIntoView({ block: 'center' })); await page.screenshot({ path: `${OUT}/7-quick-ready.png` });
  const [qc2] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null), page.tap('#qkAct [data-act=qAgain]')]);
  if (!qc2) fail('quick New reel did not open the picker');

  if (errs.length) fail('page errors: ' + errs.join(' | '));
  console.log(process.exitCode ? 'FAILED' : 'PASS'); await b.close();
})();
