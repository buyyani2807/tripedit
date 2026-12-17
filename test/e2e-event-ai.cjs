// Premium AI for events: on a wedding's Review screen the "Premium AI" card asks before sending anything, then the AI
// (fake Comfy Router answer from mock-server.js) names each photo's moment: key moments get into the album with an
// "(found by AI)" reason, photos with closed eyes drop out, and the highlight film names the big moments on screen.
// "Write the titles" fills the film's title line, a line per chapter (film and print chapter pages) and the closing line,
// all editable. The painted-portrait shortcut opens the editor on the couple's photo with the Oil portrait style.
// Run: python3 test/make_wedding.py /tmp/faces /tmp/wedding && PORT=8098 AI_TEST_CODE=letmein node test/mock-server.js &
//      node test/e2e-event-ai.cjs
const { chromium } = require(process.env.PW || 'playwright');
const fs = require('fs'), path = require('path'), DIR = process.env.WEDDING || '/tmp/wedding', OUT = process.env.OUT || '/tmp/event-ai-out';
const ok = (c, m) => { console.log((c ? 'ok: ' : 'FAIL: ') + m); if (!c) process.exitCode = 1; };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [], sent = [];
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const shot = async n => { await page.addStyleTag({ content: '#toast{display:none!important}' }); await page.waitForTimeout(900); await page.screenshot({ path: `${OUT}/${n}.png` }); };
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource|404|Failed to load module script/.test(m.text())) errs.push(m.text()); });
  page.on('request', r => { if (r.url().includes('/api/ai/moments')) { const j = JSON.parse(r.postData()); sent.push({ task: j.task, n: j.images?.length || 0, ch: j.chapters?.length || 0, kb: Math.round((j.images || []).reduce((s, i) => s + i.b64.length, 0) / 1024) }); } });
  const tap = sel => page.$eval(sel, el => el.click());
  await page.goto('http://localhost:' + (process.env.PORT || 8098) + '/index.html'); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  await page.evaluate(() => localStorage.setItem('tripedit:aicode', 'letmein')); await page.reload(); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view && TripEdit.S.cfg, null, { timeout: 30000 });
  await page.waitForSelector('[data-act=newEvent]'); await tap('[data-act=newEvent]'); await page.waitForSelector('#picker', { state: 'attached' });
  const files = fs.readdirSync(DIR).filter(f => /\.(jpg|webm)$/.test(f)).sort().map(f => path.join(DIR, f));
  await page.setInputFiles('#picker', files);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, files.length, { timeout: 180000 });
  await page.fill('[data-chg=evNames]', 'Priya & Rahul'); await page.dispatchEvent('[data-chg=evNames]', 'change');
  await tap('#createBtn'); await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
  if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 180000 }); await tap('[data-act=bestDone]'); }
  await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
  await page.waitForFunction(() => !TripEdit.S.pplRun, null, { timeout: 400000 });
  const before = await page.evaluate(() => { const P = TripEdit.S.project; return { chapters: P._days.map(d => TripEdit.dayLabel(P, d.key)), todo: TripEdit.evAiTodo(P).length, picks: P._picks.length }; });
  console.log('before AI', JSON.stringify(before));

  // 1. the card, priced for a tester
  await page.waitForSelector('.evai'); const card = await page.textContent('.evai');
  ok(/Find the big moments · \d+ photos, free for testers/.test(card.replace(/\s+/g, ' ')), 'card offers Find the big moments');
  await page.$eval('.evai', el => el.scrollIntoView({ block: 'start' })); await shot('ai-card');
  // 2. asks first; "Not now" sends nothing
  await tap('[data-act=evAiMoments]'); await page.waitForSelector('#evaNo', { state: 'visible' }); await shot('ai-consent');
  await page.click('#evaNo'); await page.waitForTimeout(300); ok(sent.length === 0, 'Not now sends nothing');
  await tap('[data-act=evAiMoments]'); await page.waitForSelector('#evaOk', { state: 'visible' }); await page.click('#evaOk');
  await page.waitForFunction(() => !TripEdit.S.evAiRun && TripEdit.S.project.items.some(i => i.ai), null, { timeout: 60000 }); await page.waitForTimeout(500);
  const m = sent.filter(s => s.task === 'moments');
  ok(m.length === Math.ceil(before.todo / 20) && m.every(s => s.n <= 20), `${m.length} calls of at most 20 photos (${m.map(s => s.n + ' photos ' + s.kb + ' KB').join(', ')})`);
  const a = await page.evaluate(() => {
    const P = TripEdit.S.project, R = P.reel, I = TripEdit.itemById;
    const ai = P.items.filter(i => i.ai), flawed = ai.filter(i => i.ai.flaw !== 'none');
    return { checked: ai.length, flawed: flawed.length, flawedPicked: flawed.filter(i => i._pick && !i.locked).length, flawSkip: flawed.filter(i => !i._pick).map(i => i._skip).slice(0, 2),
      aiWhy: P._picks.filter(p => /found by AI|AI:/.test(p._why || '')).map(p => p._why).slice(0, 4), aiWhyN: P._picks.filter(p => /found by AI/.test(p._why || '')).length,
      chapters: P._days.map(d => TripEdit.dayLabel(P, d.key)), edit: R.edit, caps: R.segs.filter(g => g.cap?.k === 'text').map(g => g.cap.t + (g.cap.s ? ' / ' + g.cap.s : '')),
      chips: [...document.querySelectorAll('.evmo .chip')].map(c => c.textContent) };
  });
  console.log(JSON.stringify(a, null, 1));
  ok(a.checked >= before.todo, `${a.checked} photos checked by AI`);
  ok(a.flawed > 0 && a.flawedPicked === 0, `${a.flawed} with closed eyes left out of the album`);
  ok(a.flawSkip.length > 0 && a.flawSkip.every(s => /AI noticed: eyes closed|Duplicate|Burst|take/.test(s)), 'skip reason says what the AI noticed: ' + a.flawSkip.join(' | '));
  ok(a.aiWhyN > 0, `${a.aiWhyN} album photos picked as key moments found by AI`);
  ok(a.edit === 'eFilm' && a.caps.length > 0, 'the film names the big moments: ' + a.caps.slice(0, 4).join(' | '));
  ok(a.chips.length > 0, 'card lists the moments found: ' + a.chips.join(', '));
  await page.$eval('.evai', el => el.scrollIntoView({ block: 'start' })); await shot('ai-moments-found');

  // 3. titles
  await tap('[data-act=evAiStory]'); await page.waitForSelector('#evaOk', { state: 'visible' }); await page.click('#evaOk');
  await page.waitForFunction(() => TripEdit.S.project.event.story, null, { timeout: 30000 }).catch(async e => { console.log('no story; toast:', await page.evaluate(() => document.querySelector('#toast')?.textContent), JSON.stringify(sent.slice(-2)), errs); throw e; }); await page.waitForTimeout(400);
  const st = await page.evaluate(() => { const P = TripEdit.S.project, R = P.reel; return { title: P.title, story: P.event.story, n: P._days.length, inputs: document.querySelectorAll('.evst input').length }; });
  console.log('story', JSON.stringify(st));
  ok(st.title === 'Priya and Rahul' && st.story.sub && st.story.end, 'title, line under it and closing line written');
  ok(Object.values(st.story.ch).filter(Boolean).length === st.n, 'a line for every chapter');
  ok(st.inputs === st.n + 2, 'every line can be edited');
  const s = sent.find(x => x.task === 'story'); ok(s && s.n === 0 && s.ch === st.n, 'titles call sends chapter names only, no photos');
  await page.$eval('.evst', el => { el.open = true; el.scrollIntoView({ block: 'start' }); }); await shot('ai-titles');
  await page.$eval('.evst input[data-k=sub]', el => { el.value = 'Two families, one big day'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  ok(await page.evaluate(() => TripEdit.S.project.event.story.sub) === 'Two families, one big day', 'editing a line saves it');
  // 4. the print album's chapter page and closing page use the lines
  await page.evaluate(() => TripEdit.A.go({ v: 'print' })); await page.waitForTimeout(1500); await shot('ai-print');
  await page.evaluate(() => TripEdit.A.go({ v: 'review' })); await page.waitForTimeout(500);
  // 5. painted portrait shortcut
  await page.waitForSelector('[data-act=evPortrait]'); await tap('[data-act=evPortrait]'); await page.waitForTimeout(800);
  const ed = await page.evaluate(() => ({ view: TripEdit.S.view, style: TripEdit.S.edit?.aiStyle, btn: document.querySelector('[data-act=aiStyle]')?.textContent }));
  ok(ed.view === 'edit' && ed.style === 'oilportrait' && /Oil portrait/.test(ed.btn || ''), 'painted portrait opens the editor on Oil portrait: ' + ed.btn);
  await shot('ai-portrait');
  // 6. without credits: the card points to plans and shows the wedding pack (Coming soon while payments are off)
  await page.evaluate(() => { localStorage.removeItem('tripedit:aicode'); TripEdit.A.go({ v: 'review' }); }); await page.waitForSelector('.evai .wedpk');
  const pk = await page.textContent('.evai .wedpk'); ok(/Wedding pack · (₹999|\$11\.99)/.test(pk) && /120 AI credits/.test(pk), 'card shows the wedding pack: ' + pk.replace(/\s+/g, ' ').slice(0, 60));
  await page.$eval('.evai', el => el.scrollIntoView({ block: 'start' })); await shot('ai-no-credits');
  await page.evaluate(() => TripEdit.A.plans()); await page.waitForSelector('.card.wedpk'); await page.$eval('.card.wedpk', el => el.scrollIntoView({ block: 'center' })); await shot('plans-wedding-pack');
  ok(/Get the wedding pack|Coming soon/.test(await page.textContent('.card.wedpk')), 'Plans page lists the wedding pack (buy button with payments on, Coming soon without)');
  ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
  await b.close();
})();
