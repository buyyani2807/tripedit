// Discard question fits the screen on small phones, tablets (portrait/landscape), laptops and PCs: collage, editor, photo grid, Reel Studio.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and /tmp/ptest/p0.jpg, p1.jpg.
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const res=[];
for (const [w,h,n,t] of [[360,740,'small-phone',1],[768,1024,'tablet',1],[1024,768,'tablet-land',1],[1366,768,'laptop',0],[1920,1080,'pc',0]]) {
const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: !!t });
const page = await ctx.newPage(); const errs=[]; page.on('pageerror', e => errs.push(e.message));
await page.goto('http://localhost:8091/index.html#home'); await page.waitForSelector('#photoPicker', { state: 'attached' });
await page.evaluate(() => TripEdit.A.collageNew()); await page.setInputFiles('#photoPicker', ['/tmp/ptest/p0.jpg','/tmp/ptest/p1.jpg']);
await page.waitForFunction(() => TripEdit.S.project?.items.every(i => i.status === 'done')); await page.waitForTimeout(600);
const chk = async (v) => { await page.click('[data-act=dscAsk]'); await page.waitForTimeout(300);
  const r = await page.evaluate(() => { const q=document.querySelector('.dscq'); if(!q) return null; const a=q.getBoundingClientRect(), y=q.querySelector('.dscy').getBoundingClientRect(), n=q.querySelector('.dscn').getBoundingClientRect(); return [a.left>=0 && a.right<=innerWidth, y.right<=innerWidth && n.right<=innerWidth]; });
  await page.screenshot({path:`/tmp/discard-out/sz-${n}-${v}.png`}); await page.click('[data-act=dscNo]'); return r; };
const out = { collage: await chk('collage') };
await page.evaluate(()=>TripEdit.A.edit({id: TripEdit.S.project.items[0].id})); await page.waitForTimeout(800); out.edit = await chk('edit');
await page.evaluate(()=>TripEdit.A.go({v:'photos'})); await page.waitForTimeout(400); out.photos = await chk('photos');
await page.evaluate(()=>TripEdit.A.studio()); await page.waitForTimeout(400); await page.setInputFiles('#vpick', ['/tmp/ptest/p0.jpg']); await page.waitForTimeout(800); out.studio = await chk('studio');
const bad = Object.entries(out).filter(([, r]) => !r || !r[0] || !r[1]); console.log((bad.length || errs.length ? "FAIL " : "ok ") + n, JSON.stringify(out), errs.join("|")); if (bad.length || errs.length) process.exitCode = 1; await ctx.close(); }
await b.close(); })();
