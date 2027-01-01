// iPhone exports must carry sound that plays. Safari's AudioEncoder describes its AAC wrapped in a whole ES descriptor; written
// into the MP4 like that, the sound can't be decoded (Jan 2027: reels without music). Chromium here has no AAC encoder, so a
// stand-in hands out real AAC frames (made by ffmpeg) with the exact bytes an iPhone gave, and the exported files are decoded.
// Needs: python3 -m http.server 8091 -d public; ffmpeg. BASE = server address.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:8091', OUT = process.env.OUT || '/tmp/iphone-sound'; fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { console.log(c ? 'ok:' : 'FAIL', m); if (!c) process.exitCode = 1; };
const IPHONE = '038080802200000004808080144014001800000000000000000005808080021190068080800102'; // from a reel exported on an iPhone, iOS 27
const aac = path.join(OUT, 'tone.aac'); spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'sine=440:sample_rate=48000:duration=6', '-ac', '2', '-c:a', 'aac', '-b:a', '160k', aac]);
const d = fs.readFileSync(aac), frames = []; for (let i = 0; i + 7 < d.length;) { const n = (d[i + 3] & 3) << 11 | d[i + 4] << 3 | d[i + 5] >> 5, h = d[i + 1] & 1 ? 7 : 9; frames.push(d.subarray(i + h, i + n).toString('base64')); i += n; }
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), page = await b.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (/WebCodecs recording unavailable/.test(m.text())) errs.push(m.text()); });
  await page.goto(BASE + '/index.html?nosw'); await page.waitForFunction(() => window.TripEdit?.startRec);
  // buf: Reel Studio and one-tap reels (the finished soundtrack); live: Trip highlights (sound recorded as it plays)
  const run = (desc, live) => page.evaluate(async ({ desc, live, frames }) => {
    window.TripEditWC = true;
    window.AudioEncoder = class { static async isConfigSupported(c) { return { supported: c.codec === 'mp4a.40.2' }; }
      constructor(o) { this.o = o; this.n = 0; this.s = 0; this.encodeQueueSize = 0; } configure(c) { this.c = c; }
      encode(ad) { this.s += ad.numberOfFrames; while ((this.n + 1) * 1024 <= this.s) { const k = this.n++, data = Uint8Array.from(atob(frames[k % frames.length]), c => c.charCodeAt(0));
        this.o.output(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(k * 1024 / 48000 * 1e6), duration: 21333, data }), k ? undefined : { decoderConfig: { codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, ...(desc ? { description: Uint8Array.from(desc.match(/../g), x => parseInt(x, 16)).buffer } : {}) } }); } }
      async flush() { } close() { } };
    const c = document.createElement('canvas'); c.width = 320; c.height = 568; const x = c.getContext('2d'), ac = new AudioContext({ sampleRate: 48000 }), g = ac.createGain(), buf = ac.createBuffer(2, 48000 * 3, 48000); await ac.resume();
    const o = ac.createOscillator(); o.connect(g); o.start();
    const r = await TripEdit.startRec(c, ac, g, { vbr: 1e6, abr: 160e3, ...(live ? {} : { buf, timedOnly: true }) });
    for (let i = 0; i < 90; i++) { x.fillStyle = `hsl(${i * 4},80%,50%)`; x.fillRect(0, 0, 320, 568); r.frame(live ? undefined : i / 30); await new Promise(f => setTimeout(f, live ? 33 : 12)); }
    const u = new Uint8Array(await (await r.stop()).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { b64: btoa(s), wc: r.wc };
  }, { desc, live, frames });
  for (const [name, desc, live] of [['iphone-studio', IPHONE, false], ['iphone-trip', IPHONE, true], ['plain', '1190', false], ['nothing', '', false]]) {
    const r = await run(desc, live), f = path.join(OUT, name + '.mp4'); fs.writeFileSync(f, Buffer.from(r.b64, 'base64'));
    const p = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-vn', '-af', 'volumedetect', '-f', 'null', '-']).stderr.toString(), v = +(/mean_volume: (-?[\d.]+)/.exec(p) || [0, -99])[1];
    ok(r.wc && /aac \(LC\).*48000 Hz, stereo/.test(p) && v > -40, `${name}: sound decodes, ${v} dB`);
  }
  ok(!errs.length, 'no page errors ' + errs.join(' | ')); await b.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
