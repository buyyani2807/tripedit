// Travel templates end to end on a phone-sized screen: the Travel tab, all 46 templates on a real-looking trip (order, days, times,
// places, stamps, route, boarding pass), photos with nothing saved in them, the "Where was this trip?" box, editing a scene, a 1-tap
// export, and the same templates on Trip highlights.
// Needs: python3 -m http.server 8091 -d public, and python3 test/make_travel.py (see there) in TRIP (default /tmp/travel).
const { chromium } = require(process.env.PW || '/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const DIR = process.env.TRIP || '/tmp/travel', OUT = process.env.OUT || '/tmp/travel-out', URL0 = 'http://localhost:8091/index.html?nosw';
const files = k => fs.readdirSync(path.join(DIR, k)).sort().map(f => path.join(DIR, k, f));
const fail = m => { console.log('FAIL', m); process.exitCode = 1; }, ok = m => console.log('ok:', m), is = (c, m, x = '') => c ? ok(m) : fail(m + ' ' + (typeof x === 'string' ? x : JSON.stringify(x)));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const open = async () => { const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, acceptDownloads: true })).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource|^INFO:/.test(m.text())) errs.push(m.text()); }); return p; };
  const use = (p, id) => p.evaluate(async id => { // picks a template and waits for the reel to be remade
    const V = TripEdit.V, was = V.plan; TripEdit.A.vTpl({ id }); for (let k = 0; k < 200 && (V.plan === was || V.busy); k++) await new Promise(r => setTimeout(r, 50));
    const P = V.plan, cs = P.segs.map(s => V.clips.find(c => c.id === s.clip)); return { n: P.segs.length, uniq: new Set(cs).size, total: P.total, beat: P.beat, onBeat: P.segs.every(s => Math.abs(s.start / P.beat * 4 - Math.round(s.start / P.beat * 4)) < 0.02), ordered: cs.every((c, i) => !i || c.time >= cs[i - 1].time), hook: V.opt.hook, layers: V.layers.map(L => ({ k: L.scn || L.kind, t: L.text, a: L.t0, b: L.t1, date: L.date, days: L.days, route: L.route?.map(r => r.name) })) };
  }, id);

  const studio = async () => {
    const p = await open(); await p.goto(URL0 + '#studio'); await p.waitForSelector('#vstyles .tcard');
    await p.click('.ttabs [data-t="travel"]'); const ids = await p.$$eval('#vstyles .tgrid .tcard', b => b.map(x => x.dataset.id)); is(ids.length >= 46, `Travel tab: ${ids.length} templates`);
    await p.click('#vqAll'); await p.evaluate(() => document.querySelector('#vstyles').scrollIntoView()); await p.waitForFunction(() => document.querySelectorAll('#vstyles .vtp.on').length >= 6, null, { timeout: 20000 }); await p.screenshot({ path: OUT + '/tab.png' });
    const grab = () => p.evaluate(() => [...document.querySelectorAll('#vstyles .vtp.on canvas')].slice(0, 6).map(c => c.toDataURL('image/jpeg', 0.5).length + c.toDataURL('image/jpeg', 0.5).slice(800, 1600))), g0 = await grab(); await p.waitForTimeout(900); const g1 = await grab();
    is(g0.filter((x, i) => x !== g1[i]).length >= 4, 'gallery previews move'); is(await p.evaluate(() => [...TripEdit.TP.tiles.values()].filter(x => x.pl).length) <= 6, 'at most six previews play at once');
    is(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'gallery fits the phone');
    await p.setInputFiles('#vpick', files('trip')); await p.click('#vMakeBtn'); await p.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 });
    const R = {}; for (const id of ids) { const r = R[id] = await use(p, id); if (!r.ordered || !r.onBeat || r.uniq !== r.n) fail(`${id}: order ${r.ordered}, on beat ${r.onBeat}, ${r.uniq} photos in ${r.n} shots`); if ([r.hook, ...r.layers.map(L => L.t)].some(x => /\{|undefined|NaN/.test(x))) fail(id + ' has unfilled words ' + JSON.stringify(r.layers)); }
    ok('every template: shots in the order taken, cut on the beat, no photo twice');
    const say = (id, k = 'text') => R[id].layers.filter(L => L.k === k).map(L => L.t).join(' | ');
    is(say('day-by-day') === 'Day 1 · Kochi | Day 2 · Munnar | Day 3 · Munnar | Day 4 · Alleppey', 'days and places read from the photos: ' + say('day-by-day'));
    is(/^6:10\sAM \| /.test(say('mini-vlog')), 'real times on the vlog: ' + say('mini-vlog').slice(0, 40));
    is(R['short-trip'].hook === '4 days in Kerala', 'hook: ' + R['short-trip'].hook);
    is(say('passport-stamps', 'stamp') === 'Kochi | Munnar | Alleppey', 'a stamp per place: ' + say('passport-stamps', 'stamp'));
    is(R['route-map'].layers.find(L => L.k === 'map')?.route.join() === 'Kochi,Munnar,Alleppey', 'route map stops in order');
    const bp = R['boarding-pass'].layers.find(L => L.k === 'pass'); is(bp?.t === 'Kerala' && bp.date === '20 – 23 Nov 2026' && bp.days === 4, `boarding pass: ${bp?.t}, ${bp?.date}, ${bp?.days} days`);
    is(R['every-shot'].n === 22, 'Every photo recap uses all 22 photos');
    const own = await p.evaluate(() => { document.body.classList.remove('ved'); TripEdit.tpMount(); return TripEdit.TP.src?.list.length || 0; }); is(own >= 3, `previews use the creator's own photos (${own})`);
    const ttl = await p.evaluate(async () => { const V = TripEdit.V; TripEdit.A.vTpl({ id: 'welcome-to' }); for (let k = 0; k < 100 && !V.layers.some(L => L.ttl === 'grand'); k++) await new Promise(r => setTimeout(r, 50)); const L = V.layers.find(L => L.ttl); return L && { t: L.text, s: L.sub }; }); is(ttl?.t === 'Kerala' && ttl.s === 'Welcome to', 'big title carries the real place', ttl);
    // a scene is a layer: rename it, undo-safe, delete it
    await use(p, 'boarding-pass'); const ed = await p.evaluate(() => { const V = TripEdit.V, L = V.layers.find(L => L.scn === 'pass'); TripEdit.A.vLSel({ id: L.id }); const box = document.querySelector('.lpanel input[data-chg="vLText"]'), had = !!box; if (box) { box.value = 'Goa'; box.dispatchEvent(new Event('change', { bubbles: true })); } const t = V.layers.find(x => x.id === L.id).text; TripEdit.A.vLDel?.({}); return { had, t, left: V.layers.some(x => x.scn === 'pass') }; });
    is(ed.had && ed.t === 'Goa' && !ed.left, 'boarding pass can be renamed and deleted', ed);
    await p.context().close();
  };
  const bare = async () => { // forwarded photos: no date, no location
    const p = await open(); await p.goto(URL0 + '#studio'); await p.waitForSelector('#vstyles .tcard'); await p.setInputFiles('#vpick', files('bare').slice(0, 6));
    await p.click('#vMakeBtn'); await p.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 });
    for (const id of ['day-by-day', 'mini-vlog', 'passport-stamps', 'travel-recap']) { const r = await use(p, id); is(!r.layers.length, `${id}: no made-up days, times or places`, r.layers); }
    const w = await use(p, 'welcome-to'); is(w.layers[0]?.t === 'PARADISE', 'no place known: a general word, not a made-up place: ' + w.layers[0]?.t); const m = await use(p, 'route-map'); is(m.layers.some(L => L.k === 'pass'), 'no locations: a boarding pass instead of an empty map');
    await use(p, 'welcome-to'); await p.fill('.tplace input', 'Goa'); await p.dispatchEvent('.tplace input', 'change'); await p.waitForFunction(() => TripEdit.V.layers[0]?.text === 'Goa', null, { timeout: 8000 }).then(() => ok('typed place is used: Welcome to Goa')).catch(() => fail('typed place not used'));
    await p.evaluate(() => document.querySelector('.tplace').scrollIntoView({ block: 'center' })); await p.screenshot({ path: OUT + '/place-box.png' }); await p.context().close();
  };
  const quick = async () => { // a real exported file
    const p = await open(); await p.goto(URL0); await p.waitForSelector('.qkcard'); await p.evaluate(() => { TripEdit.Q.force = 'boarding-pass'; });
    const [ch] = await Promise.all([p.waitForEvent('filechooser'), p.click('.qkcard [data-act="quick"]')]); await ch.setFiles(files('trip')); await p.waitForSelector('.qk-share', { timeout: 90000 });
    const b64 = await p.evaluate(async () => { const a = new Uint8Array(await TripEdit.V.out.blob.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return [TripEdit.V.opt.tpl, TripEdit.V.out.name, btoa(s)]; });
    fs.writeFileSync(OUT + '/reel' + path.extname(b64[1]), Buffer.from(b64[2], 'base64')); is(b64[0] === 'boarding-pass' && b64[2].length > 1e5, `1-tap reel exported with ${b64[0]}`); await p.context().close();
  };
  const trip = async () => {
    const p = await open(); await p.goto(URL0); await p.waitForFunction(() => window.TripEdit && TripEdit.S.view); await p.evaluate(() => TripEdit.A.newTrip()); await p.waitForSelector('#picker', { state: 'attached' }); await p.setInputFiles('#picker', files('trip'));
    await p.waitForFunction(() => TripEdit.S.project?.items.filter(i => i.status === 'done' || i.status === 'error').length === 22 && !TripEdit.S.running, null, { timeout: 60000 });
    await p.click('#createBtn'); await p.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
    if (await p.evaluate(() => TripEdit.S.view === 'best')) { await p.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 60000 }); await p.click('[data-act=bestDone]'); }
    await p.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
    const r = await p.evaluate(async () => { const P = TripEdit.S.project; const out = {}; for (const id of ['day-by-day', 'boarding-pass', 'passport-stamps', 'nature-film', 'route-map']) { const c = TripEdit.tplTripCut(P, id, 1); const at = c.segs.map(s => P.items.find(i => i.id === s.id).time); out[id] = { n: c.segs.length, ordered: at.every((t, i) => !i || t >= at[i - 1]), caps: c.segs.filter(s => s.cap).map(s => s.cap.t), stamps: c.segs.filter(s => s.stamp).map(s => s.stamp.text), scene: c.scene, bars: c.bars }; }
      out.big = Object.fromEntries(['behind-peaks', 'old-tape', 'three-at-once'].map(id => { const c = TripEdit.tplTripCut(P, id, 1); return [id, [c.ttl?.text, c.cam, c.segs[0].lay || '']]; }));
      const frames = []; for (const [id, t] of [['boarding-pass', 1.6], ['window-seat', 1.5], ['passport-stamps', 0.8], ['behind-peaks', 1.6], ['old-tape', 1.6], ['three-at-once', 1.6], ['welcome-to', 1.6], ['instant-prints', 1.2], ['four-square', 1.6], ['film-strip', 1.6], ['breaking-news', 2]]) { const keep = P.reel; P.reel = TripEdit.tplTripCut(P, id, 1); const cv = document.createElement('canvas'); cv.width = 540; cv.height = 960; const pl = new TripEdit.ReelPlayer(cv, P, { noMap: true }); await Promise.all([0, 1, 2].map(k => pl.seg(k))); pl.frameAt(t); frames.push(cv.toDataURL('image/jpeg', 0.85)); pl.cleanup(); P.reel = keep; } return { out, frames }; });
    r.frames.forEach((f, i) => fs.writeFileSync(`${OUT}/trip-${i}.jpg`, Buffer.from(f.split(',')[1], 'base64'))); const o = r.out, big = o.big; delete o.big;
    is(JSON.stringify(big) === '{"behind-peaks":["Kerala",0,""],"old-tape":["us, in Kerala",1,"cam"],"three-at-once":["Kerala",0,"strips"]}', 'Trip highlights: big titles, camcorder and strips', big);
    is(Object.values(o).every(x => x.ordered && x.n > 5), 'Trip highlights: templates run in trip order'); is(o['day-by-day'].caps.join(' | ').startsWith('Day 1 · Kochi | Day 2 · Munnar'), 'Trip highlights days: ' + o['day-by-day'].caps.join(' | '));
    is(o['boarding-pass'].scene?.text && o['boarding-pass'].scene.days === 4, 'Trip highlights boarding pass: ' + o['boarding-pass'].scene?.text); is(o['passport-stamps'].stamps.length === 3, 'Trip highlights stamps: ' + o['passport-stamps'].stamps.join(', ')); is(o['nature-film'].bars === 1 && !o['route-map'].scene, 'film bars on; the trip’s own map is not drawn twice');
    await p.context().close();
  };
  const only = process.argv[2]; for (const [k, f] of Object.entries({ studio, bare, quick, trip })) if (!only || only === k) await f().catch(e => fail(k + ': ' + e.message));
  is(!errs.length, 'no page errors', errs.join('\n')); await browser.close();
})();
