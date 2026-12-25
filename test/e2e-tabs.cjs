// Every template outside Travel on a phone-sized screen: tab counts, moving previews with fitting samples, each template made into a reel
// (cuts on the beat, no unfilled words), the new title looks as editable layers, Hindi names, a 1-tap export and Trip highlights.
// Needs: python3 -m http.server 8091 -d public, and python3 test/make_samples.py /tmp/samples (folder in SAMPLES).
const { chromium } = require(process.env.PW || '/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const DIR = process.env.SAMPLES || '/tmp/samples', OUT = process.env.OUT || '/tmp/tabs-out', URL0 = 'http://localhost:8091/index.html?nosw';
const pics = fs.readdirSync(DIR).filter(f => /\.jpg$/.test(f)).sort().map(f => path.join(DIR, f));
const fail = m => { console.log('FAIL', m); process.exitCode = 1; }, is = (c, m, x = '') => c ? console.log('ok:', m) : fail(m + ' ' + (typeof x === 'string' ? x : JSON.stringify(x)));
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async () => { const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|^INFO:/.test(m.text())) errs.push(m.text()); }); return p; };
  const studio = async () => {
    const p = await open(), missing = []; p.on('response', r => { if (/\/tpl\//.test(r.url()) && r.status() !== 200) missing.push(r.url()); }); await p.goto(URL0 + '#studio'); await p.waitForSelector('#vstyles .tcard');
    await p.click('#vqAll'); // phones show one row until See all
    const ids = {}; for (const [t, n] of [['fest', 45], ['trend', 30], ['genz', 20], ['college', 17], ['dump', 11], ['styles', 22]]) {
      await p.click(`.ttabs [data-t="${t}"]`); ids[t] = await p.$$eval('#vstyles .tgrid .tcard[data-id]', b => b.map(x => x.dataset.id)); is(ids[t].length >= n, `${t}: ${ids[t].length} templates`);
      await p.evaluate(() => document.querySelector('#vstyles').scrollIntoView()); await p.waitForFunction(() => document.querySelectorAll('#vstyles .vtp.on').length >= 6, null, { timeout: 20000 }).catch(() => fail(t + ' previews did not load')); await p.screenshot({ path: `${OUT}/tab-${t}.png` });
    }
    is(!missing.length, 'every sample photo exists', missing); is(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits the phone');
    await p.setInputFiles('#vpick', pics); await p.click('#vMakeBtn'); await p.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 });
    const all = Object.values(ids).flat(), bad = [], kinds = new Set(); for (const id of all) {
      const r = await p.evaluate(async id => { const V = TripEdit.V, was = V.plan; TripEdit.A.vTpl({ id }); for (let k = 0; k < 200 && (V.plan === was || V.busy); k++) await new Promise(r => setTimeout(r, 25)); const P = V.plan, t = TripEdit.vTpl(); return { n: P.segs.length, tpl: P.tpl === id, dump: !!t.dump, uniq: new Set(P.segs.map(s => s.clip)).size, beat: P.segs.every(s => Math.abs(s.start / P.beat * 4 - Math.round(s.start / P.beat * 4)) < 0.02), words: [V.opt.hook, ...V.layers.flatMap(L => [L.text, L.sub, L.foot])].filter(Boolean), k: V.layers.find(L => L.ttl)?.ttl, want: t.ttl?.k }; }, id);
      if (r.k) kinds.add(r.k); if (!r.tpl || r.n < 3 || !r.beat || r.k !== r.want || r.dump && r.uniq !== pics.length || r.words.some(w => /\{|undefined|NaN/.test(w))) bad.push([id, r]);
    }
    is(!bad.length, `all ${all.length} templates make a reel: cuts on the beat, words filled in, dumps use every photo`, bad); is(['toran', 'diya', 'splash', 'lights', 'roll', 'chat', 'notif', 'load', 'poll', 'labels', 'mag', 'notebook', 'idcard', 'ask', 'wave', 'stars', 'strap'].every(k => kinds.has(k)), 'all 17 new title looks are used');
    const w = await p.evaluate(async () => { const V = TripEdit.V; const go = async id => { const was = V.plan; TripEdit.A.vTpl({ id }); for (let k = 0; k < 200 && (V.plan === was || V.busy); k++) await new Promise(r => setTimeout(r, 25)); return V.layers.find(L => L.ttl); }; const a = await go('new-year-roll'), roll = [a.sub, a.text]; const L = await go('group-chat'); TripEdit.A.vLSel({ id: L.id }); const box = document.querySelector('.lpanel input[data-chg="vLText"]'); box.value = 'Asha: chalo | Me: chalo'; box.dispatchEvent(new Event('change', { bubbles: true })); return { roll, chat: V.layers.find(x => x.id === L.id)?.text, max: box.maxLength }; });
    is(w.roll.join() === '2026,2027', 'the year rolls from 2026 to 2027', w); is(w.chat === 'Asha: chalo | Me: chalo' && w.max >= 160, 'chat messages can be rewritten', w); await p.context().close();
    const h = await open(); await h.addInitScript(() => localStorage.setItem('te-lang', 'hi')); await h.goto(URL0 + '#studio'); await h.waitForSelector('#vstyles .tcard'); await h.evaluate(() => { TripEdit.V.tplTab = 'college'; TripEdit.A.vTplTab({ t: 'college' }); }); const hn = await h.$$eval('#vstyles .tcard b', b => b.map(x => x.textContent)); is(hn.includes('कैंपस आईडी') && !hn.some(x => /^[A-Z]/.test(x)), 'Hindi names: ' + hn.slice(0, 3).join(' | ')); await h.context().close();
  };
  const creator = async () => { // Creator styles: moving previews for the auto-edit styles, and creator templates on talking clips (TALK = folder from make_clips.sh)
    const T = process.env.TALK || '/tmp/vtest', p = await open(); await p.goto(URL0 + '#studio'); await p.waitForSelector('#vstyles .tcard'); await p.click('#vqAll'); await p.click('.ttabs [data-t="styles"]'); await p.evaluate(() => document.querySelector('#vstyles').scrollIntoView());
    const five = await p.$$eval('#vstyles [data-s] .vtp', b => b.map(x => x.dataset.tp)); is(five.length === 5, 'all 5 styles have a preview', five); await p.waitForFunction(() => document.querySelectorAll('#vstyles [data-s] .vtp.on').length === 5, null, { timeout: 20000 }).catch(() => fail('style previews did not load'));
    const grab = () => p.$$eval('#vstyles [data-s] .vtp canvas', c => c.map(x => x.toDataURL('image/jpeg', 0.4))), a = await grab(); await p.waitForTimeout(1500); const b = await grab(); is(a.filter((x, i) => x !== b[i]).length >= 3, 'the style previews move');
    await p.evaluate(() => { TripEdit.V.asr = async () => ({ chunks: [{ text: ' namaste', timestamp: [0.5, 1] }, { text: ' doston', timestamp: [1, 1.6] }] }); }); // no caption model download in the test
    await p.setInputFiles('#vpick', ['talk1.webm', 'talk2.webm', 'broll1.webm', 'photo1.jpg'].map(f => path.join(T, f))); await p.click('#vMakeBtn'); await p.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 100000 });
    const pick = (fn, d) => p.evaluate(async ([fn, d]) => { const V = TripEdit.V, was = V.plan; TripEdit.A[fn](d); for (let k = 0; k < 400 && (V.plan === was || V.busy); k++) await new Promise(r => setTimeout(r, 25)); return { talk: !V.plan.montage, style: V.opt.style, cap: V.opt.cap, punch: V.opt.punch, tpl: V.opt.tpl, ttl: V.layers.find(L => L.ttl)?.ttl, dy: V.layers.find(L => L.ttl)?.dy, total: V.plan.total, segs: V.plan.segs.length }; }, [fn, d]);
    const q = await pick('vTpl', { id: 'ask-me' }); is(q.talk && q.style === 'talk' && q.cap === 'bold' && q.ttl === 'ask' && q.dy < 0 && q.total > 1, 'ask-me keeps the talking and uses its captions', q); await p.waitForTimeout(1200); await p.screenshot({ path: `${OUT}/creator-talk.png` }); const f = await pick('vTpl', { id: 'honest-review' }); is(f.talk && f.style === 'food' && f.cap === 'pop' && f.ttl === 'stars', 'honest-review cuts like a food review', f);
    const s = await pick('vStyle', { s: 'talk' }); is(s.talk && s.style === 'talk' && !s.tpl && !s.ttl, 'a plain style clears the template', s); await p.context().close();
  };
  const quick = async () => { // real exported files
    const p = await open(); await p.goto(URL0); await p.waitForSelector('.qkcard');
    for (const id of ['group-chat', 'photo-in-photo', 'shubh-deepawali']) {
      await p.evaluate(id => { TripEdit.Q.force = id; }, id); const [ch] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(() => document.querySelector('.qkcard [data-act="quick"]').click())]); await ch.setFiles(pics); await p.waitForSelector('.qk-share', { timeout: 120000 });
      const r = await p.evaluate(async () => { const a = new Uint8Array(await TripEdit.V.out.blob.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return [TripEdit.V.opt.tpl, TripEdit.V.out.name, btoa(s)]; }); fs.writeFileSync(`${OUT}/${id}${path.extname(r[1])}`, Buffer.from(r[2], 'base64')); is(r[0] === id && r[2].length > 1e5, `1-tap reel exported: ${id}`); await p.goto('about:blank'); await p.goto(URL0); await p.waitForSelector('.qkcard');
    } await p.context().close();
  };
  const trip = async () => {
    const p = await open(); await p.goto(URL0); await p.waitForFunction(() => window.TripEdit && TripEdit.S.view); await p.evaluate(() => TripEdit.A.newTrip()); await p.waitForSelector('#picker', { state: 'attached' }); await p.setInputFiles('#picker', pics);
    await p.waitForFunction(n => TripEdit.S.project?.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, pics.length, { timeout: 60000 }); await p.click('#createBtn'); await p.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view));
    if (await p.evaluate(() => TripEdit.S.view === 'best')) { await p.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 60000 }); await p.click('[data-act=bestDone]'); } await p.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length);
    const r = await p.evaluate(async () => { const P = TripEdit.S.project, out = []; for (const [id, t] of [['haldi-mehendi', 2.5], ['campus-id', 2.5], ['photo-in-photo', 1.2], ['new-year-roll', 3], ['vision-reality', 1.5]]) { const keep = P.reel; P.reel = TripEdit.tplTripCut(P, id, 1); const cv = document.createElement('canvas'); cv.width = 360; cv.height = 640; const pl = new TripEdit.ReelPlayer(cv, P, { noMap: true }); await Promise.all([0, 1, 2].map(k => pl.seg(k))); pl.frameAt(t); out.push([id, P.reel.segs.length, P.reel.ttl?.text || '', P.reel.ttl?.sub || '', cv.toDataURL('image/jpeg', 0.85)]); pl.cleanup(); P.reel = keep; } return out; });
    r.forEach(x => fs.writeFileSync(`${OUT}/trip-${x[0]}.jpg`, Buffer.from(x[4].split(',')[1], 'base64'))); is(r.every(x => x[1] > 3 && !/\{/.test(x[2] + x[3])) && r[3][2] === '2027', 'Trip highlights: the new looks work there too', r.map(x => x.slice(0, 4))); await p.context().close();
  };
  const only = process.argv[2]; for (const [k, f] of Object.entries({ studio, creator, quick, trip })) if (!only || only === k) await f().catch(e => fail(k + ': ' + e.message));
  is(!errs.length, 'no page errors', errs.join('\n')); await browser.close();
})();
