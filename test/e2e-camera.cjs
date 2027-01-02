// Camera with teleprompter (src/camera.js) with Chromium's fake camera and microphone: script scrolls while filming, pause by tap,
// takes kept over a reload, take into the Video editor with picture, length and sound, a second take added to the open edit,
// no camera permission. Needs the 8091 server (python3 -m http.server 8091 -d public). CASE=flow|deny|webm|upright|sizes runs one part.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const OUT = process.env.OUT || '/tmp', URL0 = process.env.URL0 || 'http://localhost:8091/index.html', only = process.env.CASE;
const check = (c, m) => { console.log(c ? 'ok:' : 'FAIL', m); if (!c) process.exitCode = 1; };
const fake = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
const script = 'Namaste friends. Today we are in Hampi and I will show you three places that most people miss. First, the river crossing at sunrise. Then the stone chariot without the crowd. Last, a small cafe with the best dosa in town.';
const cam = (p, f) => p.evaluate(f);
async function rec(p, ms) { await p.click('#camRec'); await p.waitForFunction(() => TripEdit.CAM.rec, null, { timeout: 8000 }); await p.waitForTimeout(ms); }
async function stop(p, n) { await p.click('#camRec'); await p.waitForFunction(n => TripEdit.CAM.takes.length === n && !TripEdit.CAM.rec, n, { timeout: 15000 }); }
async function flow() {
  const b = await chromium.launch({ args: fake }), ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }); let p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL0); await p.click('.toolrow [data-act=camOpen]'); await p.waitForFunction(() => !document.querySelector('#camRec').disabled && document.querySelector('#camv').videoWidth);
  const asked = await cam(p, () => TripEdit.CAM.stream.getVideoTracks()[0].getConstraints()); check((asked.width?.ideal || asked.width) === 1920 && (asked.height?.ideal || asked.height) === 1080, 'asks for a landscape picture (iPhone turns it upright) ' + JSON.stringify(asked));
  await p.click('.tpadd'); await p.fill('#camTa', script); check(/About 0:1\d|About 1\d/.test(await p.innerText('#camEst')), 'reading time: ' + await p.innerText('#camEst')); await p.screenshot({ path: OUT + '/cam-script.png' }); await p.click('#camSh .vsok');
  await p.click('#camCdB'); check(await cam(p, () => TripEdit.CAM.cd) === 10, 'countdown choice'); await p.click('#camCdB'); check(await cam(p, () => TripEdit.CAM.cd) === 0, 'no countdown'); 
  await p.screenshot({ path: OUT + '/cam-ready.png' });
  await rec(p, 2500); const a = await cam(p, () => TripEdit.CAM.pos); check(a > 0.08 && a < 0.35, `script scrolls while filming (${a.toFixed(2)})`); await p.screenshot({ path: OUT + '/cam-rec.png' });
  await p.click('#tpBox'); const s1 = await cam(p, () => TripEdit.CAM.pos); await p.waitForTimeout(500); check(await cam(p, () => TripEdit.CAM.pos) === s1 && await p.isVisible('#tpPs') && await cam(p, () => !!TripEdit.CAM.rec), 'a tap pauses the script, filming goes on');
  await p.click('#tpBox'); await p.waitForTimeout(500); check(await cam(p, () => TripEdit.CAM.pos) > s1, 'a tap goes on');
  await stop(p, 1); const t = await cam(p, () => { const t = TripEdit.CAM.takes[0]; return { d: t.dur, n: t.file.size, type: t.file.type, th: !!t.thumb }; }); check(t.d > 3 && t.n > 20000 && t.th, `take kept: ${JSON.stringify(t)}`);
  // dragging the script by hand
  const bx = await p.locator('#tpBox').boundingBox(), b0 = await cam(p, () => TripEdit.CAM.pos); await p.mouse.move(bx.x + 100, bx.y + 60); await p.mouse.down(); await p.mouse.move(bx.x + 100, bx.y + 130, { steps: 4 }); await p.mouse.up(); check(await cam(p, () => TripEdit.CAM.pos) < b0, 'drag moves the script');
  // closed page: the take is still there
  await p.close(); p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(URL0); await p.click('.toolrow [data-act=camOpen]'); await p.waitForFunction(() => TripEdit.CAM.takes.length === 1); check(true, 'take is back after the page was closed');
  await p.goBack(); await p.waitForFunction(() => document.querySelector('#cam').hidden); check(await p.isVisible('.toolrow'), 'phone Back closes the camera, Home stays'); 
  await p.click('.toolrow [data-act=camOpen]'); await p.waitForFunction(() => !document.querySelector('#camRec').disabled); await p.click('#camTk button'); await p.waitForSelector('#camPv video'); await p.screenshot({ path: OUT + '/cam-take.png' }); await p.click('[data-act=camPvX]');
  await p.click('#camUse'); await p.waitForFunction(() => TripEdit.V.ed && TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 60000 });
  const e = await p.evaluate(() => ({ n: TripEdit.V.plan.segs.length, tot: TripEdit.V.plan.total, c: TripEdit.V.clips[0], hash: location.hash })); check(e.n === 1 && Math.abs(e.tot - t.d) < 0.8 && e.c.status === 'done', `take opens in the Video editor (${e.tot.toFixed(1)} s of ${t.d.toFixed(1)})`); check(e.hash === '#video', 'on the Video editor page');
  const snd = await p.evaluate(() => { const a = TripEdit.V.clips[0].pcm; if (!a) return 0; let m = 0; for (const x of a) m = Math.max(m, Math.abs(x)); return m; }); check(snd > 0.01, `take has sound (${snd.toFixed(2)})`);
  // one more take from inside the editor: added at the end, the cut made before stays
  await p.evaluate(() => { TripEdit.V.tlT = 1.5; TripEdit.A.vSplit({}); TripEdit.A.vEdBack(); }); await p.screenshot({ path: OUT + '/cam-editor.png' }); await p.click('.vedbar [data-act=camOpen]'); await p.waitForFunction(() => !document.querySelector('#camRec').disabled);
  await p.evaluate(() => { TripEdit.CAM.cd = 0; }); await rec(p, 1500); await p.click('#camRec'); await p.waitForFunction(() => !TripEdit.CAM.rec); check(await p.$$eval('#camTk button', l => l.length) === 1, 'only the new take is offered'); await p.click('#camUse');
  await p.waitForFunction(() => TripEdit.V.ed && TripEdit.V.plan.segs.length === 3, null, { timeout: 30000 }); check(await p.isVisible('.vedbar') && await p.evaluate(() => document.body.classList.contains('ved')), 'second take added after the cut clip');
  // once the edit is saved, the takes leave the camera
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('tripedit:camused') || '[]').length === 2, null, { timeout: 15000 }); await p.reload(); await p.waitForFunction(() => localStorage.getItem('tripedit:camused') === '[]'); await p.evaluate(() => TripEdit.A.home()); await p.waitForSelector('#vdrafts [data-act=vdOpen]'); await p.click('#vdrafts [data-act=vdOpen]'); await p.waitForFunction(() => TripEdit.V.plan?.segs.length === 3, null, { timeout: 20000 }); check(true, 'unfinished video opens with both takes after the camera copies are cleared');
  check(!errs.length, 'no errors ' + errs.join(' | ')); await b.close();
}
async function deny() {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  await p.goto(URL0); await p.click('.toolrow [data-act=camOpen]'); await p.waitForSelector('#camMsg [data-act=camRetry]'); const msg = await p.innerText('#camMsg'); check(/Allow both/.test(msg) && await p.isDisabled('#camRec'), 'no permission: says what to do: ' + msg); await p.click('[data-act=camClose]'); await p.waitForFunction(() => document.querySelector('#cam').hidden); await b.close();
}
// a browser that can only record WebM (Firefox, older Chrome): the file gets its length written in, so the editor can seek in it
async function webm() {
  const b = await chromium.launch({ args: fake }), p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript(() => { const f = MediaRecorder.isTypeSupported.bind(MediaRecorder); MediaRecorder.isTypeSupported = m => !/mp4/.test(m) && f(m); });
  await p.goto(URL0); await p.click('.toolrow [data-act=camOpen]'); await p.waitForFunction(() => !document.querySelector('#camRec').disabled); await p.evaluate(() => { TripEdit.CAM.cd = 0; }); await rec(p, 2500); await stop(p, 1);
  const r = await p.evaluate(async () => { const t = TripEdit.CAM.takes[0], v = document.createElement('video'); v.src = URL.createObjectURL(t.file); await new Promise((a, b) => { v.onloadedmetadata = a; v.onerror = b; }); v.currentTime = 1.5; await new Promise(a => { v.onseeked = a; }); return { d: v.duration, at: v.currentTime, want: t.dur, type: t.file.type }; });
  check(/webm/.test(r.type) && Math.abs(r.d - r.want) < 0.5 && Math.abs(r.at - 1.5) < 0.1, 'WebM take has a length and can be searched: ' + JSON.stringify(r));
  await p.click('#camUse'); await p.waitForFunction(() => TripEdit.V.ed && TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 40000 }); check(await p.evaluate(() => TripEdit.V.plan.total) > 2, 'WebM take opens in the editor'); await b.close();
}
// a phone held upright (the fake camera only films sideways): the edit becomes 9:16 and shows the take, menus in Hindi
async function upright() {
  const b = await chromium.launch({ args: fake }), p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript(() => {
    localStorage.setItem('te-lang', 'hi'); const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async c => { const a = await real({ audio: c.audio }), cv = document.createElement('canvas'); cv.width = 720; cv.height = 1280; const x = cv.getContext('2d'); let n = 0; setInterval(() => { const g = x.createLinearGradient(0, 0, 0, 1280); g.addColorStop(0, '#f6b26b'); g.addColorStop(1, '#6a4c93'); x.fillStyle = g; x.fillRect(0, 0, 720, 1280); x.fillStyle = '#e0ac8a'; x.beginPath(); x.ellipse(360 + 12 * Math.sin(n++ / 12), 760, 150, 195, 0, 0, 7); x.fill(); x.fillStyle = '#2f62b5'; x.fillRect(150, 960, 420, 320); }, 33); return new MediaStream([...cv.captureStream(30).getTracks(), ...a.getTracks()]); };
  });
  await p.goto(URL0); await p.evaluate(s => { TripEdit.CAM_TXT.text = s; }, script); await p.click('.toolrow [data-act=camOpen]'); await p.waitForFunction(() => !document.querySelector('#camRec').disabled);
  check(/स्क्रिप्ट/.test(await p.innerText('.camsc')), 'Hindi menus'); await p.evaluate(() => { TripEdit.CAM.cd = 0; }); await rec(p, 2500); await p.screenshot({ path: OUT + '/cam-up-rec.png' }); await stop(p, 1); await p.screenshot({ path: OUT + '/cam-up-ready.png' });
  await p.click('#camUse'); await p.waitForFunction(() => TripEdit.V.ed && TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 40000 }); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => { const c = document.querySelector('#vpv'), d = c.getContext('2d').getImageData(c.width >> 1, c.height >> 2, 1, 1).data; return [TripEdit.V.opt.preset, ...d]; }); check(r[0] === 'reels' && r[1] + r[2] + r[3] > 150, 'upright take: 9:16 and on the preview ' + r); await p.screenshot({ path: OUT + '/cam-up-editor.png' }); await b.close();
}
async function sizes() {
  const b = await chromium.launch({ args: fake });
  await Promise.all([[320, 568], [844, 390], [1280, 800]].map(async ([w, h]) => {
    const p = await b.newPage({ viewport: { width: w, height: h } }); await p.goto(URL0); await p.evaluate(s => { TripEdit.CAM_TXT.text = s; TripEdit.A.camOpen(); }, script); await p.waitForFunction(() => !document.querySelector('#camRec').disabled); await p.evaluate(() => { TripEdit.CAM.cd = 0; }); await rec(p, 800); await stop(p, 1); await p.waitForTimeout(300);
    const bad = await p.evaluate(() => [...document.querySelectorAll('#cam button, #tpBox')].filter(e => e.offsetParent && !e.closest('#camTk')).filter(e => { const r = e.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map(e => e.id || e.dataset.act)); check(!bad.length, `${w}x${h}: everything on screen ${bad}`); await p.screenshot({ path: `${OUT}/cam-${w}.png` });
  })); await b.close();
}
(async () => { const all = { flow, deny, webm, upright, sizes }; await Promise.all(Object.keys(all).filter(k => !only || k === only).map(k => all[k]().catch(e => check(false, k + ': ' + e.message)))); process.exit(); })();
