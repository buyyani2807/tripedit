// Reel Studio end to end: import raw clips, auto-edit with a stand-in caption engine, check the cut, export, and inspect the file.
// Needs: python3 -m http.server 8091 -d public, clips from test/make_clips.sh in CLIPS (default /home/user/vtest).
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const DIR = process.env.CLIPS || '/home/user/vtest', OUT = process.env.OUT || '/home/user/vtest/out';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('http://localhost:8091/index.html#studio');
  await page.waitForSelector('#vpick', { state: 'attached' });
  // stand-in for Whisper: Hindi words placed on the speech bursts of each clip, plus an "umm" filler
  await page.evaluate(() => {
    TripEdit.V.asr = async (pcm, lang, task) => {
      const dur = pcm.length / 16000;
      if (task === 'translate') return { chunks: dur > 12 ? [{ text: 'Hello friends, today we are going to Mumbai.', timestamp: [0.5, 5] }, { text: 'The street food here is amazing.', timestamp: [6.2, 9] }, { text: 'Let us try the vada pav.', timestamp: [11.5, 16] }] : [{ text: 'This chai is the best.', timestamp: [0.3, 3] }, { text: 'Follow for more.', timestamp: [4.5, 7.5] }] };
      const lines = dur > 12 ? [[0.5, 5, 'नमस्ते दोस्तों आज हम मुंबई जा रहे हैं'], [6.2, 9, 'यहाँ का स्ट्रीट फूड बहुत अच्छा है'], [9.6, 10.2, 'umm'], [11.5, 16, 'चलो वड़ा पाव ट्राई करते हैं']] : [[0.3, 3, 'ये चाय बेस्ट है'], [4.5, 7.5, 'फॉलो करना मत भूलना']];
      const chunks = []; for (const [a, b, t] of lines) { const w = t.split(' '); w.forEach((x, i) => chunks.push({ text: ' ' + x, timestamp: [a + (b - a) * i / w.length, a + (b - a) * (i + 1) / w.length] })); }
      return { chunks };
    };
    TripEdit.V.opt.subsEn = true; TripEdit.V.opt.preset = 'reels';
  });
  const files = fs.readdirSync(DIR).filter(f => /\.(webm|mp4|jpg)$/.test(f)).map(f => path.join(DIR, f));
  await page.setInputFiles('#vpick', files);
  await page.click('#vMakeBtn');
  await page.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 });
  const r = await page.evaluate(() => {
    const V = TripEdit.V, P = V.plan;
    return {
      clips: V.clips.map(c => [c.name, c.kind, c.role, c.dur && +c.dur.toFixed(2), c.speech && c.speech.ranges.map(x => x.map(y => +y.toFixed(2)))]),
      total: +P.total.toFixed(2), segs: P.segs.map(s => [s.kind, V.clips.find(c => c.id === s.clip)?.name, +(s.in || 0).toFixed(2), +s.dur.toFixed(2), +s.start.toFixed(2), s.zoom, (s.cuts || []).map(c => [V.clips.find(x => x.id === c.clip).name, +c.start.toFixed(2), +c.dur.toFixed(2)])]),
      shots: P.shots.length, lines: V.cap.lines.map(l => l.text), subs: V.cap.subs.map(s => s.text), beat: P.beat, notes: P.notes,
    };
  });
  console.log(JSON.stringify(r, null, 1));
  // checks
  const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
  const t1 = r.segs.filter(s => s[1] === 'talk1.webm');
  if (!t1.length) fail('no talk1 segments');
  if (t1.some(s => s[2] < 10.2 && s[2] + s[3] > 9.7)) fail('umm not cut'); else console.log('ok: filler cut');
  if (t1.some(s => s[2] < 5.6 && s[2] + s[3] > 5.9)) fail('pause 5.0-6.2 not cut'); else console.log('ok: pause cut');
  if (!r.segs.some(s => s[6].length)) fail('no B-roll cutaways'); else console.log('ok: cutaways');
  if (!r.lines.join(' ').includes('namaste')) fail('no Hinglish'); else console.log('ok: hinglish', r.lines.slice(0, 6));
  if (r.lines.join(' ').includes('umm')) fail('umm shown in captions');
  await page.screenshot({ path: OUT + '/studio.png' });
  // export and inspect the file
  const blob64 = await page.evaluate(async () => {
    await TripEdit.A.vExport();
    const b = TripEdit.V.out?.blob; if (!b) return null;
    const u8 = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
    return { b64: btoa(s), type: b.type, name: TripEdit.V.out.name, post: TripEdit.V.out.post, srt: TripEdit.V.out.srt.slice(0, 300) };
  });
  if (!blob64) fail('no export'); else {
    const f = OUT + '/' + blob64.name; fs.writeFileSync(f, Buffer.from(blob64.b64, 'base64'));
    console.log('exported', f, blob64.type, fs.statSync(f).size); console.log('POST\n' + blob64.post); console.log('SRT\n' + blob64.srt);
  }
  // music level for export: with music, quiet under the voice, or none (a song gets added in Instagram)
  const lv = await page.evaluate(async () => {
    const T = TripEdit, rms = b => { const a = b.getChannelData(0); let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); };
    const mus = T.V.opt.music, out = {}; T.V.opt.music = 'sunny';
    const plan = T.V.plan, gaps = []; // music-only stretches: before the first talk segment and between talk runs
    for (const l of [1, 0.3, 0]) { const b = await T.vMixAudio(plan, null, l); const sr = b.sampleRate, a = b.getChannelData(0); const t0 = plan.segs.find(s => s.kind === 'talk')?.start || 0; let s = 0, n = 0; for (let i = 0; i < Math.min(a.length, t0 * sr); i++) { s += a[i] * a[i]; n++; } out[l] = { all: +rms(b).toFixed(4), intro: n ? +Math.sqrt(s / n).toFixed(4) : null, t0 }; }
    T.V.opt.music = mus; T.V.mix = null; T.V.mixKey = '';
    T.V.opt.expMus = 'none'; T.A.vExpMus({ v: 'none' });
    const btns = [...document.querySelectorAll('[data-act=vExpMus]')].map(b => [b.textContent, b.getAttribute('aria-pressed')]);
    await T.A.vExport();
    return { out, btns, name: T.V.out?.name, tipOpen: document.querySelector('#vout .songtip')?.open, tip: document.querySelector('#vout .songtip summary')?.textContent };
  });
  console.log('LEVELS', JSON.stringify(lv));
  if (!(lv.out[1].intro > lv.out[0.3].intro && lv.out[0.3].intro > lv.out[0].intro)) fail('music levels not decreasing'); else console.log('ok: music levels');
  if (lv.out[0].intro !== null && lv.out[0].intro > 0.002) fail('no-music export still has music in the intro');
  if (!/-no-music\./.test(lv.name || '') || !lv.tipOpen) fail('no-music export name or tip missing'); else console.log('ok: no-music export', lv.name, '|', lv.tip);
  await page.screenshot({ path: OUT + '/studio-after.png', fullPage: true });
  console.log('ERRS', errs.slice(0, 10));
  await browser.close();
})();
