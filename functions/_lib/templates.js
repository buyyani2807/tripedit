// Trend templates for Reel Studio: ready-made reels timed to popular beat formats, festival packs, college packs and photo dumps.
// The app has this list built in; GET /api/templates serves it, merged with changes made without a release:
//   1. the TEMPLATES_JSON variable in Cloudflare (Worker → Settings → Variables), and
//   2. the Trend templates card on the private /admin dashboard (saved in the USAGE Durable Object).
// Both use the same shape: {"featured": ["id", ...], "hidden": ["id", ...], "add": [template, ...]} (an added template with an
// existing id replaces it). "This week" refreshes by itself every Monday: festivals that are on or coming up, plus a rotating pick.
//
// Music is always TripEdit's own on-device tracks (or the creator's own song). Templates copy a trend's FORMAT and beat
// structure, never a copyrighted song.
//
// Template fields:
//   id, pack ('travel' | 'trend' | 'genz' | 'fest' | 'college' | 'dump'), name, desc, emoji, tags (hashtags), hi: {name, desc} (Hindi menus)
//   music: a track key from STYLES in src/core.js; look: a filter key from VFILT in src/vlog.js; len: default length in seconds
//   seq: the cut pattern, one entry per shot, in beats of the music: {b, tr, fx, kf, sp, look, t}
//        tr = transition into the shot, fx = effect, kf = zoom move, sp = speed (0.5 = slow motion), t = text shown on that shot
//   loop: which seq entry to repeat from once the pattern ends (default 0); once: true = play the pattern one time (countdowns)
//   hook: big text for the first seconds ('' for none); tx: style of seq texts {style, anim, color, x, y, size}
//   text / stk: extra text and sticker layers [{t, at, dur, x, y, size, anim, style, color}] (at < 0 counts from the end, dur 0 = to the end)
//   when: {from, to} festival window: 'MM-DD' repeats every year, 'YYYY-MM-DD' is for one year (festivals that move)
//   order: 'time' = shots in the order they were taken, spread over the whole trip; all: true = every photo and clip once, any number
//   open: {k: 'window' | 'pass' | 'map', b: beats, t: text} = a drawn opening scene; mark: 'stamp' = a passport stamp at each new place;
//   bars: true = film bars (all drawn by src/travel.js)
//   ttl: {k, t, s, f, b} = a big title: k = look ('grand' | 'script' | 'sky' | 'serif' | 'vlog' | 'stagger' | 'quiet' | 'poster' | 'diary' |
//   'postcard' | 'search' | 'news' | 'chapter' | 'player' | 'neon' | 'echo'), t = main word,
//   s = second line, f = small print, b = beats it stays (none = the whole reel); cam: true = camcorder overlay; on a seq entry,
//   lay: 'cam' = the shot in a box on black, 'strips' = three wide strips, 'duo' / 'grid' = two / four pictures,
//   'polaroid' = an instant print, 'film' = a film strip (all drawn by src/titles.js)
//   dump: true = every photo once, in the order taken, and a "Save as carousel" export
// Text can use {place} (or {place|word}: the word is used when the place isn't known), {year}, {month}, {days} (how long the trip was) and {n} (number of photos and clips). Shot text (seq t) can also use {day}, {clock}, {date} and {spot},
// read from that photo's own date and location.
export const TEMPLATES = {
  updated: '2026-12-24',
  list: [
    /* ---- everyday trend formats ---- */
    { id: 'beat-drop', pack: 'trend', emoji: '💥', name: 'Wait for the drop', desc: 'Slow build, then rapid cuts on the drop', music: 'dropit', look: 'vivid', len: 15,
      hook: 'Wait for it… 🔥', hi: { name: 'ड्रॉप का इंतज़ार', desc: 'धीमी शुरुआत, फिर ड्रॉप पर तेज़ कट' },
      seq: [{ b: 4, tr: 'fade', kf: 'in' }, { b: 4, tr: 'fade', kf: 'out' }, { b: 4, tr: 'zoom', kf: 'in' }, { b: 2, tr: 'zoom' }, { b: 1, tr: 'whip' }, { b: 1, tr: 'whip' },
        { b: 1, tr: 'flash', fx: 'pulse' }, { b: 1, tr: 'flash', fx: 'shake' }, { b: 0.5, tr: 'flash' }, { b: 0.5, tr: 'flash', fx: 'rgb' }, { b: 1, tr: 'glitch', fx: 'pulse' }, { b: 1, tr: 'flash', kf: 'punch' }], loop: 6,
      tags: ['#beatdrop', '#transition'] },
    { id: 'one-beat', pack: 'trend', emoji: '⚡', name: 'One shot per beat', desc: 'A new shot on every beat with a flash', music: 'bollypop', look: 'y2k', len: 15,
      hook: '', hi: { name: 'हर बीट पर नया शॉट', desc: 'हर बीट पर फ़्लैश के साथ नया शॉट' },
      seq: [{ b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash', fx: 'strobe' }], tags: ['#beatsync', '#reelitfeelit'] },
    { id: 'slowmo-ramp', pack: 'trend', emoji: '🌀', name: 'Slow-mo, then speed up', desc: 'Dreamy slow motion that snaps into fast cuts', music: 'sunset', look: 'teal', len: 15,
      hook: '', hi: { name: 'स्लो-मो फिर तेज़', desc: 'धीमी फ़िल्म जो तेज़ कट में बदल जाए' },
      seq: [{ b: 4, sp: 0.5, tr: 'fade', fx: 'glow' }, { b: 4, sp: 0.5, tr: 'zoom', fx: 'glow' }, { b: 1, sp: 1.5, tr: 'whip' }, { b: 1, sp: 1.5, tr: 'whip' }, { b: 2, tr: 'spin' }], loop: 2,
      tags: ['#slowmotion', '#speedramp'] },
    { id: 'pov', pack: 'trend', emoji: '👀', name: 'POV text reel', desc: 'Big POV line over laid-back shots', music: 'lofi', look: 'instant', len: 12,
      hook: 'POV: you finally made the {place} plan happen', hi: { name: 'POV टेक्स्ट रील', desc: 'आराम वाले शॉट पर बड़ा POV टेक्स्ट' },
      seq: [{ b: 4, tr: 'fade', kf: 'in' }, { b: 4, tr: 'fade', kf: 'right' }, { b: 4, tr: 'fade', kf: 'out' }], tags: ['#pov', '#relatable'] },
    { id: 'day-in-10', pack: 'trend', emoji: '⏱️', name: 'My day in 10 seconds', desc: 'Half-beat cuts with a date stamp', music: 'adventure', look: 'natural', len: 10,
      hook: 'my day in 10 seconds', hi: { name: '10 सेकंड में मेरा दिन', desc: 'आधी बीट के कट, तारीख़ के साथ' },
      seq: [{ b: 0.5, fx: 'date' }, { b: 0.5, fx: 'date' }, { b: 1, tr: 'flash', fx: 'date' }], tags: ['#dayinmylife', '#minivlog'] },
    { id: 'expect-reality', pack: 'trend', emoji: '😅', name: 'Expectation vs reality', desc: 'Pretty shots, a glitch, then the real story', music: 'sunny', look: 'golden', len: 12,
      hook: '', tx: { style: 'tag', color: '#ffffff', y: 0.2 }, hi: { name: 'उम्मीद बनाम हकीकत', desc: 'सुंदर शॉट, ग्लिच, फिर असली कहानी' },
      seq: [{ b: 4, tr: 'fade', kf: 'in', t: 'Expectation ✨' }, { b: 4, kf: 'right', t: 'Expectation ✨' }, { b: 2, tr: 'glitch', fx: 'glitch', look: 'fade', t: 'Reality 😅' }, { b: 2, tr: 'whip', look: 'fade', t: 'Reality 😅' }, { b: 4, tr: 'whip', look: 'fade', t: 'Reality 😅' }], loop: 3,
      tags: ['#expectationvsreality', '#funny'] },
    { id: 'top-5', pack: 'trend', emoji: '🏆', name: 'Top 5 moments', desc: 'Countdown from 5 to 1, one shot each', music: 'epic', look: 'cine', once: true,
      hook: 'Top 5 moments from {place}', tx: { style: 'outline', color: '#ffe14d', y: 0.78, size: 2.5, anim: 'zoom' }, hi: { name: 'टॉप 5 पल', desc: '5 से 1 तक, हर पल का एक शॉट' },
      seq: [{ b: 4, tr: 'zoom', kf: 'in', t: '5' }, { b: 4, tr: 'zoom', kf: 'out', t: '4' }, { b: 4, tr: 'zoom', kf: 'left', t: '3' }, { b: 4, tr: 'zoom', kf: 'in', t: '2' }, { b: 8, tr: 'flash', kf: 'punch', fx: 'leak', t: '1' }],
      tags: ['#top5', '#bestmoments'] },
    { id: 'glow-up', pack: 'trend', emoji: '🦋', name: 'From this… to this', desc: 'Black-and-white that bursts into colour', music: 'dropit', look: 'bolly', len: 15,
      hook: 'from this…', tx: { style: 'grad', y: 0.25 }, hi: { name: 'इससे… इस तक', desc: 'ब्लैक-एंड-व्हाइट से रंगों का धमाका' },
      seq: [{ b: 4, look: 'noir', kf: 'in' }, { b: 4, look: 'noir', kf: 'out' }, { b: 4, look: 'noir', fx: 'grain' }, { b: 4, look: 'noir', tr: 'zoom' }, { b: 2, tr: 'flash', fx: 'prism', t: '…to this ✨' }, { b: 1, tr: 'flash', fx: 'pulse' }, { b: 1, tr: 'whip' }], loop: 5,
      tags: ['#glowup', '#transformation'] },
    { id: 'cinematic', pack: 'trend', emoji: '🎬', name: 'Cinematic travel film', desc: 'Long shots, slow pans, light leaks', music: 'epic', look: 'cine', len: 30,
      hook: '', text: [{ t: '{place}', at: 0.6, dur: 3.4, style: 'shadow', anim: 'fade', y: 0.5, size: 1.4 }], hi: { name: 'सिनेमैटिक ट्रैवल फ़िल्म', desc: 'लंबे शॉट, धीमे पैन, लाइट लीक' },
      seq: [{ b: 8, tr: 'fade', kf: 'right', fx: 'leak' }, { b: 8, tr: 'fade', kf: 'in' }, { b: 4, tr: 'fade', kf: 'left' }, { b: 8, tr: 'fade', kf: 'up', fx: 'vignette' }],
      tags: ['#cinematic', '#travelfilm'] },
    { id: 'digicam', pack: 'trend', emoji: '📷', name: 'Digicam memories', desc: 'Y2K camera look, flash and date stamp', music: 'nostalgia', look: 'y2k', len: 15,
      hook: '', hi: { name: 'डिजिकैम यादें', desc: 'Y2K कैमरा लुक, फ़्लैश और तारीख़' },
      seq: [{ b: 2, tr: 'flash', fx: 'date' }, { b: 2, tr: 'flash', fx: 'date', kf: 'in' }, { b: 1, tr: 'flash', fx: 'date' }], tags: ['#digicam', '#y2k'] },

    { id: 'pooja', pack: 'trend', emoji: '🪔', name: 'Pooja at home', desc: 'Fades in, blur swipes and a flash on the aarti', music: 'temple', look: 'warm', len: 30,
      hook: '', hi: { name: 'घर पर पूजा', desc: 'धीरे खुलता वीडियो, ब्लर स्वाइप और आरती पर फ़्लैश' },
      seq: [{ b: 4, tr: 'fade', kf: 'in' }, { b: 2, tr: 'swipeup' }, { b: 2, tr: 'flash' }, { b: 4, tr: 'swipedown', kf: 'in' }, { b: 2, tr: 'zoomblur' }, { b: 4, tr: 'swipeup', kf: 'in', fx: 'glow' }, { b: 2, tr: 'zoomblur' }, { b: 2, tr: 'flash', kf: 'punch' }],
      loop: 1, tags: ['#pooja', '#padipooja', '#devotional'] },
    /* ---- travel (the formats people look for in trip edits: recap, vlog, cinematic, plane window...). Unlike a fixed-clip template they
       take any number of photos, and the days, times and places on screen come from the photos themselves (src/travel.js) ---- */
    /* ---- travel: big titles and film looks (ttl, cam and lay are drawn by src/titles.js) ---- */
    { id: 'old-tape', pack: 'travel', emoji: '📼', name: 'Old tape', desc: 'Your trip on a camcorder, with the real date and time', music: 'nostalgia', look: 'retro', len: 20, order: 'time', cam: true,
      hook: '', ttl: { k: 'quiet', t: 'us, in {place|the good old days}', f: 'serif', b: 8 }, hi: { name: 'पुराना टेप', desc: 'कैमकॉर्डर वाली ट्रिप, असली तारीख़ और समय के साथ' },
      seq: [{ b: 4, lay: 'cam' }, { b: 2, lay: 'cam', tr: 'glitch' }, { b: 2, lay: 'cam' }, { b: 2, lay: 'cam' }, { b: 2, lay: 'cam', tr: 'glitch' }], loop: 1,
      tags: ['#vhs', '#camcorder', '#travelmemories'] },
    { id: 'weekend-log', pack: 'travel', emoji: '🛵', name: 'Weekend log', desc: 'WEEKEND in bold, signed by hand, then quick street cuts', music: 'bollypop', look: 'teal', len: 15, order: 'time',
      hook: '', ttl: { k: 'script', t: 'Weekend', s: 'in {place|the wild}', b: 8 }, hi: { name: 'वीकेंड लॉग', desc: 'बड़ा सा WEEKEND, हाथ की लिखावट, फिर तेज़ कट' },
      seq: [{ b: 4, tr: 'fade', kf: 'in' }, { b: 2, tr: 'whip' }, { b: 2, tr: 'whip', kf: 'right' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'zoom', kf: 'in' }], loop: 1,
      tags: ['#weekendvibes', '#weekendgetaway'] },
    { id: 'behind-peaks', pack: 'travel', emoji: '⛰️', name: 'Name in the sky', desc: 'The place, giant, behind your hills, buildings or people', music: 'epic', look: 'teal', len: 18, order: 'time',
      hook: '', ttl: { k: 'sky', t: '{place|TRAVEL}', s: '{month} {year}', b: 8 }, hi: { name: 'आसमान में नाम', desc: 'जगह का बड़ा नाम, पहाड़ों और लोगों के पीछे' },
      seq: [{ b: 8, tr: 'fade' }, { b: 2, tr: 'zoomblur', kf: 'in' }, { b: 2, tr: 'zoomblur' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 4, tr: 'zoom', kf: 'out' }], loop: 1,
      tags: ['#travelreels', '#mountains'] },
    { id: 'city-moments', pack: 'travel', emoji: '🌆', name: 'Place & moments', desc: 'Wide film letters with a signature, over slow city shots', music: 'sunset', look: 'cine', len: 20, order: 'time',
      hook: '', ttl: { k: 'serif', t: '{place|WANDER}', s: 'moments', b: 8 }, hi: { name: 'जगह और पल', desc: 'फ़िल्मी अक्षर, हाथ का दस्तख़त और धीमे शॉट' },
      seq: [{ b: 4, tr: 'fade', kf: 'right' }, { b: 4, tr: 'fade', kf: 'left' }, { b: 2, tr: 'whip' }, { b: 2, tr: 'fade', kf: 'in' }, { b: 4, tr: 'dip', kf: 'out' }], loop: 1,
      tags: ['#travelmoments', '#cityvibes'] },
    { id: 'vlog-cover', pack: 'travel', emoji: '🎥', name: 'My trip vlog', desc: 'A vlog cover with your place and month, then the trip', music: 'sunny', look: 'golden', len: 20, order: 'time',
      hook: '', ttl: { k: 'vlog', t: 'Trip vlog', s: 'Come along…', f: '{place} | {month} {year}', b: 8 }, hi: { name: 'मेरा ट्रिप व्लॉग', desc: 'जगह और महीने वाला व्लॉग कवर, फिर पूरी ट्रिप' },
      seq: [{ b: 4, kf: 'in' }, { b: 2, tr: 'whip', kf: 'right' }, { b: 2, tr: 'whip' }, { b: 2, tr: 'slide' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'zoom', kf: 'out' }], loop: 1,
      tags: ['#travelvlog', '#vlogger'] },
    { id: 'arre-ruko', pack: 'travel', emoji: '✋', name: 'Arre ruko!', desc: 'Hinglish sticker labels, a pause, then the real trip', music: 'bhangra', look: 'vivid', len: 16, order: 'time',
      hook: '', text: [{ t: 'Arre ruko!', at: 0, dur: 3.6, style: 'label', color: '#ffd23e', x: 0.32, y: 0.3, size: 1.25, rot: -12, anim: 'pop' }, { t: 'trip toh abhi', at: 0.7, dur: 2.9, style: 'outline', color: '#ffd23e', x: 0.55, y: 0.43, size: 1.1, rot: 3, anim: 'pop' }, { t: 'shuru hui hai!', at: 1.2, dur: 2.4, style: 'outline', color: '#ffd23e', x: 0.48, y: 0.52, size: 1.35, rot: -2, anim: 'pop' }, { t: 'Ab dekho', at: 1.9, dur: 1.7, style: 'label', color: '#ffd23e', x: 0.68, y: 0.66, size: 1.15, rot: 11, anim: 'pop' }], hi: { name: 'अरे रुको!', desc: 'हिंग्लिश स्टिकर, एक ठहराव, फिर असली ट्रिप' },
      seq: [{ b: 4, kf: 'punch' }, { b: 4, tr: 'zoom' }, { b: 1, tr: 'flash', fx: 'pulse' }, { b: 1, tr: 'whip' }, { b: 1, tr: 'whip', fx: 'shake' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'spin', kf: 'in' }], loop: 2,
      tags: ['#desitravel', '#friendstrip'] },
    { id: 'slow-cinema', pack: 'travel', emoji: '🎬', name: 'Slow cinema', desc: 'Yellow film subtitles, a green grade and long shots', music: 'lofi', look: 'cine', len: 24, order: 'time',
      hook: '', ttl: { k: 'stagger', t: 'and just like that | we left | for {place|somewhere}', b: 12 }, hi: { name: 'स्लो सिनेमा', desc: 'पीले फ़िल्मी सबटाइटल और लंबे शॉट' },
      seq: [{ b: 6, tr: 'fade', kf: 'right' }, { b: 6, tr: 'fade', kf: 'left' }, { b: 4, tr: 'dip', kf: 'in', sp: 0.7, fx: 'grain' }, { b: 4, tr: 'fade', kf: 'out', sp: 0.7, fx: 'grain' }], loop: 2,
      tags: ['#cinematicvlog', '#filmlook'] },
    { id: 'small-question', pack: 'travel', emoji: '🌿', name: 'One small question', desc: 'A tiny question over a big view, and the trip answers', music: 'sufi', look: 'natural', len: 20, order: 'time',
      hook: '', ttl: { k: 'quiet', t: 'where do you feel most alive?', f: 'sans', b: 8 }, hi: { name: 'एक छोटा सवाल', desc: 'बड़े नज़ारे पर छोटा सा सवाल, जवाब आपकी ट्रिप' },
      seq: [{ b: 8, tr: 'fade', kf: 'in' }, { b: 2, tr: 'fade', kf: 'in' }, { b: 2, tr: 'fade' }, { b: 2, tr: 'fade', kf: 'right' }, { b: 4, tr: 'fade', kf: 'out' }], loop: 1,
      tags: ['#slowtravel', '#naturelovers'] },
    { id: 'three-at-once', pack: 'travel', emoji: '🪟', name: 'Three at once', desc: 'Three moving strips that roll through the day', music: 'adventure', look: 'vivid', len: 18, order: 'time',
      hook: '', ttl: { k: 'script', t: '{place|VLOG}', s: 'day out', b: 8 }, hi: { name: 'तीन एक साथ', desc: 'तीन चलती पट्टियाँ, पूरा दिन एक साथ' },
      seq: [{ b: 2, lay: 'strips' }, { b: 2, lay: 'strips' }, { b: 2, lay: 'strips' }, { b: 2, lay: 'strips' }, { b: 2, tr: 'zoom', kf: 'in' }, { b: 2, tr: 'whip' }], loop: 0,
      tags: ['#splitscreen', '#travelvlog'] },
    { id: 'no-signal', pack: 'travel', emoji: '📵', name: 'No signal', desc: 'One quiet line across a wide view. Slow and calm', music: 'sunset', look: 'fade', len: 20, order: 'time',
      hook: '', ttl: { k: 'quiet', t: 'no signal, no problem', f: 'serif', b: 8 }, hi: { name: 'नो सिग्नल', desc: 'चौड़े नज़ारे पर एक शांत लाइन' },
      seq: [{ b: 8, tr: 'fade', kf: 'left' }, { b: 4, tr: 'fade', kf: 'in' }, { b: 4, tr: 'fade', kf: 'right' }, { b: 4, tr: 'dip', kf: 'out' }], loop: 1,
      tags: ['#offline', '#slowliving'] },
    { id: 'little-things', pack: 'travel', emoji: '🍵', name: 'The little things', desc: 'Three soft strips for tea, windows and small moments', music: 'lofi', look: 'warm', len: 20, order: 'time',
      hook: '', ttl: { k: 'quiet', t: 'the little things', f: 'spaced' }, hi: { name: 'छोटी-छोटी बातें', desc: 'चाय, खिड़की और छोटे पलों की तीन पट्टियाँ' },
      seq: [{ b: 4, lay: 'strips', tr: 'fade' }, { b: 4, lay: 'strips', tr: 'fade' }], loop: 0,
      tags: ['#littlemoments', '#aesthetic'] },
    { id: 'city-poster', pack: 'travel', emoji: '🖼️', name: 'Travel poster', desc: 'A framed poster of the place, with your month on it', music: 'dropit', look: 'bolly', len: 16, order: 'time',
      hook: '', ttl: { k: 'poster', t: '{place|TRAVEL}', s: '{month} {year}', b: 8 }, hi: { name: 'ट्रैवल पोस्टर', desc: 'जगह का फ़्रेम वाला पोस्टर, आपके महीने के साथ' },
      seq: [{ b: 8, tr: 'fade', kf: 'in' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'zoomblur', kf: 'punch' }, { b: 2, tr: 'swipeup' }, { b: 2, tr: 'swipeup', kf: 'out' }], loop: 1,
      tags: ['#travelposter', '#wanderlust'] },
    { id: 'pocket-diary', pack: 'travel', emoji: '📔', name: 'Pocket diary', desc: 'A soft diary cover, then each shot with its real time', music: 'nostalgia', look: 'pastel', len: 24, order: 'time',
      hook: '', ttl: { k: 'diary', t: 'Pocket', s: 'Diary', f: '{days} in {place|one pocket}', b: 8 }, tx: { style: 'shadow', y: 0.86, size: 0.62, anim: 'fade' }, hi: { name: 'पॉकेट डायरी', desc: 'डायरी का कवर, फिर हर शॉट अपने असली समय के साथ' },
      seq: [{ b: 8, tr: 'fade', kf: 'in' }, { b: 4, tr: 'fade', kf: 'right', t: '{day} · {clock}' }, { b: 2, tr: 'fade', t: '{day} · {clock}' }, { b: 2, tr: 'fade', kf: 'out', t: '{day} · {clock}' }], loop: 1,
      tags: ['#traveldiary', '#digitaldiary'] },
    { id: 'postcard-from', pack: 'travel', emoji: '💌', name: 'Postcard', desc: 'Greetings from your place, in big sunset letters', music: 'sunny', look: 'vivid', len: 16, order: 'time',
      hook: '', ttl: { k: 'postcard', t: '{place|PARADISE}', s: 'Greetings from', b: 8 }, hi: { name: 'पोस्टकार्ड', desc: 'आपकी जगह से नमस्ते, बड़े रंगीन अक्षरों में' },
      seq: [{ b: 8, kf: 'in' }, { b: 2, tr: 'slide' }, { b: 2, tr: 'slide', kf: 'right' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'zoom', kf: 'out' }], loop: 1,
      tags: ['#postcard', '#greetingsfrom'] },
    { id: 'search-bar', pack: 'travel', emoji: '🔎', name: 'Search it', desc: 'A question typed in a search bar. Your trip is the answer', music: 'bollypop', look: 'natural', len: 18, order: 'time',
      hook: '', ttl: { k: 'search', t: 'is {place|this trip} worth it?', s: 'best time to go | who to go with | yes, 100%', b: 10 }, hi: { name: 'सर्च करो', desc: 'सर्च बार में सवाल, जवाब में आपकी ट्रिप' },
      seq: [{ b: 10, kf: 'in' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'zoomblur', kf: 'in' }, { b: 2, tr: 'whip' }, { b: 2, tr: 'zoom', kf: 'out' }], loop: 1,
      tags: ['#traveltips', '#worthit'] },
    { id: 'breaking-news', pack: 'travel', emoji: '📺', name: 'Breaking news', desc: 'The trip that finally left the group chat, as news', music: 'dropit', look: 'vivid', len: 16, order: 'time',
      hook: '', ttl: { k: 'news', t: '{place|The} trip finally happened', s: 'Breaking news', f: 'Group chat in shock • Nobody cancelled • Bags packed at 2 AM', b: 10 }, hi: { name: 'ब्रेकिंग न्यूज़', desc: 'ग्रुप चैट से निकली ट्रिप, न्यूज़ चैनल की तरह' },
      seq: [{ b: 4, kf: 'in' }, { b: 3, tr: 'glitch' }, { b: 3, tr: 'glitch', kf: 'punch' }, { b: 1, tr: 'flash', fx: 'pulse' }, { b: 1, tr: 'whip' }, { b: 1, tr: 'whip' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'zoom', kf: 'in' }], loop: 3,
      tags: ['#breakingnews', '#friendstrip'] },
    { id: 'chapter-one', pack: 'travel', emoji: '📖', name: 'Chapter one', desc: 'Your trip opens like a book. Slow, warm and simple', music: 'nostalgia', look: 'warm', len: 24, order: 'time',
      hook: '', ttl: { k: 'chapter', t: '{place|The beginning}', s: 'Chapter one', f: '{month} {year}', b: 8 }, tx: { style: 'shadow', font: 'film', y: 0.86, size: 0.7, anim: 'fade' }, hi: { name: 'पहला अध्याय', desc: 'किताब की तरह खुलती आपकी ट्रिप' },
      seq: [{ b: 8, tr: 'fade', kf: 'in' }, { b: 4, tr: 'fade', kf: 'right', t: '{day}' }, { b: 4, tr: 'fade', kf: 'left', t: '{day}' }, { b: 4, tr: 'dip', kf: 'out', t: '{day}' }], loop: 1,
      tags: ['#newchapter', '#travelstory'] },
    { id: 'now-playing', pack: 'travel', emoji: '🎧', name: 'Now playing', desc: 'A music player named after your trip, running all along', music: 'lofi', look: 'golden', len: 18, order: 'time',
      hook: '', ttl: { k: 'player', t: '{place|Holiday} on repeat', s: '{month} {year}' }, hi: { name: 'अभी चल रहा है', desc: 'आपकी ट्रिप के नाम का म्यूज़िक प्लेयर' },
      seq: [{ b: 4, tr: 'fade', kf: 'in' }, { b: 2, tr: 'fade' }, { b: 2, tr: 'slide', kf: 'in' }, { b: 4, tr: 'fade', kf: 'out' }], loop: 1,
      tags: ['#nowplaying', '#roadtripplaylist'] },
    { id: 'neon-nights', pack: 'travel', emoji: '🌃', name: 'Neon nights', desc: 'A neon sign with your place, for city lights and late walks', music: 'dropit', look: 'vivid', len: 16, order: 'time',
      hook: '', ttl: { k: 'neon', t: '{place|City}', s: 'after dark', b: 8 }, hi: { name: 'नियॉन नाइट्स', desc: 'शहर की रोशनी के लिए आपकी जगह का नियॉन साइन' },
      seq: [{ b: 4, kf: 'in' }, { b: 4, tr: 'flash', kf: 'out' }, { b: 1, tr: 'glitch' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'zoomblur', kf: 'in' }, { b: 2, tr: 'whip', fx: 'rgb' }], loop: 2,
      tags: ['#citylights', '#nightlife'] },
    { id: 'on-repeat', pack: 'travel', emoji: '🔁', name: 'Say it again', desc: 'The place stacked down the screen, lighting up on the beat', music: 'bollypop', look: 'cine', len: 15, order: 'time',
      hook: '', ttl: { k: 'echo', t: '{place|TRAVEL}', b: 8 }, hi: { name: 'बार-बार', desc: 'जगह का नाम ऊपर से नीचे, बीट पर चमकता' },
      seq: [{ b: 2, kf: 'in' }, { b: 2, tr: 'whip' }, { b: 2, tr: 'whip' }, { b: 2, tr: 'whip' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'zoom', kf: 'punch' }], loop: 4,
      tags: ['#travelreels', '#typography'] },
    { id: 'instant-prints', pack: 'travel', emoji: '🖼', name: 'Instant prints', desc: 'Every shot as an instant print, with its place written on it', music: 'sunny', look: 'instant', len: 20, order: 'time',
      hook: '', tx: { style: 'plain', font: 'script', color: '#111111', x: 0.5, y: 0.676, size: 0.82, anim: 'fade' }, hi: { name: 'इंस्टेंट प्रिंट', desc: 'हर शॉट एक प्रिंट, नीचे लिखी जगह के साथ' },
      seq: [{ b: 4, lay: 'polaroid', t: '{spot}' }, { b: 2, lay: 'polaroid', tr: 'slide', t: '{spot}' }, { b: 2, lay: 'polaroid', tr: 'slide', t: '{spot}' }, { b: 2, lay: 'polaroid', tr: 'flash', t: '{spot}' }],
      tags: ['#instantfilm', '#tripmemories'] },
    { id: 'film-strip', pack: 'travel', emoji: '🎞', name: 'Film strip', desc: 'A roll of film that moves on at every beat', music: 'nostalgia', look: 'gold', len: 20, order: 'time',
      hook: '', ttl: { k: 'chapter', t: '{place|Roll 01}', s: 'Developed', f: '{month} {year}', b: 6 }, hi: { name: 'फ़िल्म स्ट्रिप', desc: 'हर बीट पर आगे बढ़ती फ़िल्म रील' },
      seq: [{ b: 2, lay: 'film' }, { b: 2, lay: 'film' }, { b: 2, lay: 'film' }, { b: 2, lay: 'film' }], loop: 0,
      tags: ['#35mm', '#filmphotography'] },
    { id: 'four-square', pack: 'travel', emoji: '🔲', name: 'Four at a time', desc: 'Four shots on screen, then one big one', music: 'adventure', look: 'vivid', len: 18, order: 'time',
      hook: '', ttl: { k: 'script', t: '{place|TRIP}', s: 'in pieces', b: 6 }, hi: { name: 'एक बार में चार', desc: 'स्क्रीन पर चार शॉट, फिर एक बड़ा' },
      seq: [{ b: 2, lay: 'grid' }, { b: 2, lay: 'grid', tr: 'flash' }, { b: 2, lay: 'grid', tr: 'flash' }, { b: 2, tr: 'zoom', kf: 'in' }], loop: 0,
      tags: ['#photogrid', '#traveldump'] },
    { id: 'pahaad-calling', pack: 'travel', emoji: '🏔', name: 'Pahaad bula rahe hain', desc: 'Hinglish film subtitles for the mountains', music: 'sufi', look: 'teal', len: 22, order: 'time',
      hook: '', ttl: { k: 'stagger', t: 'suno… | pahaad | bula rahe hain', b: 8 }, hi: { name: 'पहाड़ बुला रहे हैं', desc: 'पहाड़ों के लिए हिंग्लिश फ़िल्मी लाइन' },
      seq: [{ b: 8, tr: 'fade', kf: 'in' }, { b: 4, tr: 'fade', kf: 'up' }, { b: 2, tr: 'zoomblur' }, { b: 2, tr: 'zoomblur', kf: 'in' }, { b: 4, tr: 'dip', kf: 'out', sp: 0.7 }], loop: 1,
      tags: ['#pahadi', '#mountainscalling'] },
    { id: 'road-mode', pack: 'travel', emoji: '🚙', name: 'Road trip mode', desc: 'ROAD TRIP signed by hand, then quick cuts down the highway', music: 'adventure', look: 'sunset', len: 16, order: 'time',
      hook: '', ttl: { k: 'script', t: 'Road trip', s: 'mode: on', b: 8 }, hi: { name: 'रोड ट्रिप मोड', desc: 'बड़ा सा ROAD TRIP, फिर हाईवे वाले तेज़ कट' },
      seq: [{ b: 4, kf: 'in' }, { b: 4, tr: 'whip', kf: 'right' }, { b: 1, tr: 'whip' }, { b: 1, tr: 'whip' }, { b: 2, tr: 'zoomblur', kf: 'in' }, { b: 2, tr: 'swipeup' }], loop: 2,
      tags: ['#roadtrip', '#longdrive'] },
    { id: 'two-windows', pack: 'travel', emoji: '🚆', name: 'Two windows', desc: 'Two views at once, like a train ride. Calm and slow', music: 'sunset', look: 'fade', len: 20, order: 'time',
      hook: '', ttl: { k: 'quiet', t: 'window seat, no plans', f: 'sans', b: 12 }, hi: { name: 'दो खिड़कियाँ', desc: 'ट्रेन के सफ़र जैसे, एक साथ दो नज़ारे' },
      seq: [{ b: 4, lay: 'duo', tr: 'fade' }, { b: 4, lay: 'duo', tr: 'fade' }], loop: 0,
      tags: ['#trainjourney', '#windowseat'] },
    { id: 'chai-break', pack: 'travel', emoji: '☕', name: 'Chai break', desc: 'Cafes, food and slow mornings, with the real time', music: 'lofi', look: 'warm', len: 22, order: 'time',
      hook: '', ttl: { k: 'diary', t: 'Chai', s: 'Break', f: 'somewhere in {place|between}', b: 8 }, tx: { style: 'shadow', font: 'cam', y: 0.86, size: 0.95, anim: 'fade' }, hi: { name: 'चाय ब्रेक', desc: 'कैफ़े, खाना और धीमी सुबह, असली समय के साथ' },
      seq: [{ b: 8, tr: 'fade', kf: 'in' }, { b: 2, lay: 'duo', tr: 'fade', t: '{clock}' }, { b: 2, lay: 'duo', tr: 'fade', t: '{clock}' }, { b: 4, tr: 'fade', kf: 'out', t: '{clock}' }], loop: 1,
      tags: ['#chailover', '#cafehopping'] },
    { id: 'whole-family', pack: 'travel', emoji: '👨‍👩‍👧‍👦', name: 'The whole family', desc: 'For the trip where everyone came. Warm and easy', music: 'sunny', look: 'golden', len: 24, order: 'time',
      hook: '', ttl: { k: 'chapter', t: 'The whole family', s: 'Everyone came', f: '{days} in {place|one car}', b: 8 }, hi: { name: 'पूरा परिवार', desc: 'जिस ट्रिप पर सब साथ आए' },
      seq: [{ b: 8, tr: 'fade', kf: 'in' }, { b: 2, tr: 'slide' }, { b: 2, tr: 'slide', kf: 'in' }, { b: 2, lay: 'grid', tr: 'fade' }, { b: 4, tr: 'fade', kf: 'out' }], loop: 1,
      tags: ['#familytrip', '#familytime'] },
    { id: 'just-me', pack: 'travel', emoji: '🎒', name: 'Just me', desc: 'A quiet solo-trip film with one small line', music: 'sunset', look: 'cine', len: 22, order: 'time', bars: true,
      hook: '', ttl: { k: 'quiet', t: 'table for one, world for two', f: 'serif', b: 8 }, hi: { name: 'सिर्फ़ मैं', desc: 'अकेले सफ़र की शांत फ़िल्म' },
      seq: [{ b: 8, tr: 'fade', kf: 'left' }, { b: 4, tr: 'fade', kf: 'in', sp: 0.7 }, { b: 4, tr: 'dip', kf: 'right', sp: 0.7 }], loop: 1,
      tags: ['#solotravel', '#solotrip'] },
    { id: 'last-trip', pack: 'travel', emoji: '🎆', name: 'Last trip of {year}', desc: 'One more trip before the new year, framed like a poster', music: 'epic', look: 'bolly', len: 18, order: 'time',
      hook: '', ttl: { k: 'poster', t: '{year}', s: 'last trip: {place|somewhere good}', b: 8 }, hi: { name: '{year} की आख़िरी ट्रिप', desc: 'नए साल से पहले एक और ट्रिप, पोस्टर की तरह' },
      seq: [{ b: 8, tr: 'fade', kf: 'in' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'zoomblur', kf: 'in' }, { b: 2, tr: 'zoom', fx: 'pulse' }, { b: 2, tr: 'flash', kf: 'out' }], loop: 1,
      tags: ['#yearend', '#newyear'] },
    { id: 'wild-side', pack: 'travel', emoji: '🐅', name: 'Wild side', desc: 'Safari and zoo days: a giant title, then patient, slow shots', music: 'epic', look: 'natural', len: 20, order: 'time',
      hook: '', ttl: { k: 'grand', t: 'WILD', s: 'Into the', b: 8 }, hi: { name: 'जंगल सफ़ारी', desc: 'सफ़ारी के दिन: बड़ा टाइटल, फिर धीमे शॉट' },
      seq: [{ b: 4, tr: 'fade', kf: 'in' }, { b: 4, tr: 'fade', kf: 'left' }, { b: 4, tr: 'fade', kf: 'in', sp: 0.6 }, { b: 2, tr: 'zoom', kf: 'punch' }, { b: 2, tr: 'flash' }], loop: 2,
      tags: ['#safari', '#wildlife'] },
    { id: 'travel-recap', pack: 'travel', emoji: '🧳', name: 'Travel recap', desc: 'The whole trip in order, place names on the shots', music: 'adventure', look: 'vivid', len: 20, order: 'time',
      hook: '{place} recap ✈️', tx: { style: 'tag', color: '#ffffff', y: 0.84, size: 0.7, anim: 'slide' }, hi: { name: 'ट्रैवल रीकैप', desc: 'पूरी ट्रिप क्रम से, हर शॉट पर जगह का नाम' },
      seq: [{ b: 4, tr: 'fade', kf: 'in', t: '📍 {spot}' }, { b: 1, tr: 'whip', t: '📍 {spot}' }, { b: 1, tr: 'whip', t: '📍 {spot}' }, { b: 2, tr: 'zoomblur', kf: 'in', t: '📍 {spot}' }, { b: 1, tr: 'flash', t: '📍 {spot}' }, { b: 1, tr: 'flash', t: '📍 {spot}' }, { b: 2, tr: 'zoom', kf: 'out', fx: 'pulse', t: '📍 {spot}' }], loop: 1,
      tags: ['#travelrecap', '#traveldiaries'] },
    { id: 'every-shot', pack: 'travel', emoji: '🎞️', name: 'Every photo recap', desc: 'All your photos once, from 5 to 80. The reel fits itself', music: 'sunny', look: 'natural', order: 'time', all: true,
      hook: '{n} memories from {place}', hi: { name: 'हर फ़ोटो वाला रीकैप', desc: '5 से 80 तक, सारी फ़ोटो एक-एक बार। रील खुद फ़िट होती है' },
      seq: [{ b: 1 }, { b: 1, tr: 'flash' }, { b: 1 }, { b: 1, tr: 'whip' }, { b: 0.5 }, { b: 0.5 }, { b: 1, tr: 'zoom' }], tags: ['#travelrecap', '#tripmemories'] },
    { id: 'window-seat', pack: 'travel', emoji: '🛫', name: 'Window seat', desc: 'Your first shot through a plane window, then you fly out', music: 'sunset', look: 'golden', len: 18, order: 'time',
      open: { k: 'window', b: 8, t: 'Next stop: {place}' }, hook: '', hi: { name: 'विंडो सीट', desc: 'प्लेन की खिड़की से पहला शॉट, फिर बाहर उड़ान' },
      seq: [{ b: 10, tr: 'fade' }, { b: 2, tr: 'zoomblur', kf: 'in' }, { b: 2, tr: 'zoomblur' }, { b: 2, tr: 'swipeup' }, { b: 2, tr: 'swipeup', kf: 'in' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'zoom', kf: 'out', fx: 'leak' }], loop: 1,
      tags: ['#windowseat', '#travelreels'] },
    { id: 'boarding-pass', pack: 'travel', emoji: '🎫', name: 'Boarding pass', desc: 'A ticket with your place and dates tears open the reel', music: 'bollypop', look: 'vivid', len: 18, order: 'time',
      open: { k: 'pass', b: 8 }, hook: '', hi: { name: 'बोर्डिंग पास', desc: 'आपकी जगह और तारीख़ वाला टिकट, फिर रील शुरू' },
      seq: [{ b: 8, kf: 'in' }, { b: 2, tr: 'whip' }, { b: 2, tr: 'whip', kf: 'right' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'zoom', kf: 'in' }], loop: 1,
      tags: ['#boardingpass', '#vacationmode'] },
    { id: 'route-map', pack: 'travel', emoji: '🗺️', name: 'Follow the route', desc: 'Your real stops drawn on a map, then a shot from each', music: 'epic', look: 'cine', len: 24, order: 'time',
      open: { k: 'map', b: 7, t: 'Our {place} route' }, hook: '', tx: { style: 'shadow', y: 0.82, size: 0.9, anim: 'slide' }, hi: { name: 'रास्ते के साथ', desc: 'आपके असली पड़ाव नक्शे पर, फिर हर जगह के शॉट' },
      seq: [{ b: 8, kf: 'in' }, { b: 2, tr: 'flash', kf: 'in', t: '📍 {spot}' }, { b: 2, tr: 'fade', kf: 'right', t: '📍 {spot}' }, { b: 2, tr: 'zoomblur', kf: 'out', t: '📍 {spot}' }], loop: 1,
      tags: ['#roadtrip', '#travelmap'] },
    { id: 'passport-stamps', pack: 'travel', emoji: '🛂', name: 'Passport stamps', desc: 'A stamp thumps down at every new place, with its date', music: 'desi', look: 'warm', len: 24, order: 'time', mark: 'stamp',
      hook: '', hi: { name: 'पासपोर्ट स्टैम्प', desc: 'हर नई जगह पर तारीख़ वाला स्टैम्प' },
      seq: [{ b: 4, tr: 'fade', kf: 'in' }, { b: 2, tr: 'slide' }, { b: 2, tr: 'slide', kf: 'in' }, { b: 2, tr: 'zoom' }, { b: 2, tr: 'flash', kf: 'out' }], loop: 1,
      tags: ['#passportstamps', '#travelgram'] },
    { id: 'day-by-day', pack: 'travel', emoji: '📆', name: 'Day by day', desc: 'Day 1, Day 2, Day 3… worked out from your photo dates', music: 'sunny', look: 'natural', len: 30, order: 'time',
      hook: '', tx: { style: 'box', y: 0.16, size: 0.85, anim: 'pop' }, hi: { name: 'दिन-ब-दिन', desc: 'दिन 1, दिन 2… फ़ोटो की तारीख़ से अपने आप' },
      seq: [{ b: 4, kf: 'in', t: '{day} · {spot}' }, { b: 2, tr: 'slide', t: '{day} · {spot}' }, { b: 2, tr: 'slide', kf: 'out', t: '{day} · {spot}' }, { b: 1, tr: 'flash', t: '{day} · {spot}' }, { b: 1, tr: 'flash', t: '{day} · {spot}' }, { b: 2, tr: 'whip', kf: 'in', t: '{day} · {spot}' }],
      tags: ['#travelvlog', '#itinerary'] },
    { id: 'mini-vlog', pack: 'travel', emoji: '☕', name: 'Mini travel vlog', desc: 'Calm shots with the real time each one was taken', music: 'lofi', look: 'instant', len: 24, order: 'time',
      hook: 'come with me to {place}', tx: { style: 'shadow', font: 'mono', y: 0.8, size: 1.1, anim: 'fade' }, hi: { name: 'मिनी ट्रैवल व्लॉग', desc: 'शांत शॉट, हर एक पर खींचने का असली समय' },
      seq: [{ b: 4, tr: 'fade', kf: 'in', t: '{clock}' }, { b: 2, tr: 'fade', kf: 'right', t: '{clock}' }, { b: 2, tr: 'fade', t: '{clock}' }, { b: 4, tr: 'fade', kf: 'out', t: '{clock}' }],
      tags: ['#minivlog', '#travelvlog'] },
    { id: 'short-trip', pack: 'travel', emoji: '⏳', name: 'Short trip', desc: 'Quick cuts with the day and time ticking by', music: 'bollypop', look: 'golden', len: 18, order: 'time',
      hook: '{days} in {place}', tx: { style: 'tag', color: '#ffe14d', y: 0.84, size: 0.75, anim: 'pop' }, hi: { name: 'छोटी ट्रिप', desc: 'तेज़ कट, दिन और समय के साथ' },
      seq: [{ b: 4, kf: 'in', t: '{day} · {clock}' }, { b: 2, tr: 'whip', t: '{day} · {clock}' }, { b: 2, tr: 'whip', kf: 'in', t: '{day} · {clock}' }, { b: 2, tr: 'zoomblur', t: '{day} · {clock}' }, { b: 2, tr: 'flash', kf: 'punch', t: '{day} · {clock}' }], loop: 1,
      tags: ['#weekendgetaway', '#shorttrip'] },
    { id: 'welcome-to', pack: 'travel', emoji: '👋', name: 'Welcome to…', desc: 'One huge place name, then the best of it', music: 'epic', look: 'teal', len: 15, order: 'time',
      hook: '', ttl: { k: 'grand', t: '{place|PARADISE}', s: 'Welcome to', b: 8 }, hi: { name: 'स्वागत है…', desc: 'जगह का बड़ा सा नाम, फिर उसके सबसे अच्छे पल' },
      seq: [{ b: 4, tr: 'fade', kf: 'in' }, { b: 4, tr: 'fade', kf: 'in' }, { b: 2, tr: 'flash', kf: 'punch' }, { b: 1, tr: 'zoomblur' }, { b: 1, tr: 'zoomblur' }, { b: 2, tr: 'zoom', kf: 'out' }], loop: 1,
      tags: ['#welcometo', '#wanderlust'] },
    { id: 'nature-film', pack: 'travel', emoji: '🏔️', name: 'Nature film', desc: 'Film bars, slow motion and long, quiet views', music: 'sufi', look: 'cine', len: 30, order: 'time', bars: true,
      hook: '', text: [{ t: '{place}', at: 0.8, dur: 3.6, style: 'shadow', font: 'serif', anim: 'fade', y: 0.5, size: 1.5 }], hi: { name: 'नेचर फ़िल्म', desc: 'फ़िल्मी पट्टियाँ, स्लो मोशन और लंबे शांत नज़ारे' },
      seq: [{ b: 8, sp: 0.6, tr: 'fade', kf: 'in' }, { b: 4, sp: 0.6, tr: 'fade', kf: 'right' }, { b: 4, sp: 0.6, tr: 'dip', kf: 'up' }, { b: 4, sp: 0.6, tr: 'fade', kf: 'left', fx: 'vignette' }], loop: 1,
      tags: ['#cinematic', '#naturelovers'] },
    { id: 'trip-memories', pack: 'travel', emoji: '🤍', name: 'Trip memories', desc: 'Soft film, slow fades and the month you went', music: 'nostalgia', look: 'fade', len: 30, order: 'time',
      hook: '', text: [{ t: '{place}', at: 0.5, dur: 4, style: 'shadow', font: 'hand', anim: 'fade', y: 0.44, size: 1.5 }, { t: '{month} {year}', at: 1.2, dur: 3.3, style: 'shadow', font: 'hand', anim: 'fade', y: 0.54, size: 0.8 }], hi: { name: 'ट्रिप की यादें', desc: 'हल्की फ़िल्म, धीमे फ़ेड और यात्रा का महीना' },
      seq: [{ b: 6, tr: 'fade', kf: 'in', fx: 'dust' }, { b: 4, tr: 'fade', kf: 'out', fx: 'grain' }, { b: 4, tr: 'fade', kf: 'right', fx: 'dust' }], loop: 1,
      tags: ['#memories', '#traveldiary'] },
    { id: 'so-we-went', pack: 'travel', emoji: '💬', name: 'So we went…', desc: 'A calm start, then how the trip really went', music: 'dropit', look: 'vivid', len: 16, order: 'time',
      hook: 'so we went to {place}…', tx: { style: 'meme', color: '#ffffff', y: 0.2, size: 0.85, anim: 'pop' }, hi: { name: 'तो हम चले गए…', desc: 'शांत शुरुआत, फिर ट्रिप असल में कैसी रही' },
      seq: [{ b: 6, tr: 'fade', kf: 'in' }, { b: 6, tr: 'fade', kf: 'right' }, { b: 4, tr: 'zoom', kf: 'in', t: 'and this is how it went' }, { b: 1, tr: 'flash', fx: 'pulse' }, { b: 1, tr: 'whip', fx: 'shake' }, { b: 1, tr: 'whip' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'spin', kf: 'punch' }], loop: 3,
      tags: ['#triptok', '#friendstrip'] },
    { id: 'someday-today', pack: 'travel', emoji: '🌠', name: 'Someday… today', desc: 'The plan in black and white, the trip in full colour', music: 'dropit', look: 'bolly', len: 18, order: 'time',
      hook: '', tx: { style: 'shadow', y: 0.44, size: 1.05, anim: 'fade' }, hi: { name: 'किसी दिन… आज', desc: 'प्लान ब्लैक-एंड-व्हाइट में, ट्रिप पूरे रंगों में' },
      seq: [{ b: 8, tr: 'fade', look: 'noir', kf: 'in', t: '“someday we’ll go to {place}”' }, { b: 8, tr: 'fade', look: 'noir', kf: 'out', t: 'someday is today' }, { b: 2, tr: 'flash', kf: 'punch', fx: 'prism' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'whip' }, { b: 2, tr: 'zoomblur', kf: 'in' }], loop: 2,
      tags: ['#bucketlist', '#dreamtrip'] },
    { id: 'kahan-chale', pack: 'travel', emoji: '🛣️', name: 'Kahan ja rahe ho?', desc: 'A Hinglish chat, then straight onto the road', music: 'bhangra', look: 'sunset', len: 16, order: 'time',
      hook: '', text: [{ t: 'Kahan ja rahe ho? 🤔', at: 0, dur: 3.6, style: 'chat', color: '#ffffff', x: 0.4, y: 0.28, size: 0.85, anim: 'pop' }, { t: 'Pata nahi, bas nikal pade', at: 1.3, dur: 2.3, style: 'chat', color: '#d9fdd3', x: 0.58, y: 0.4, size: 0.85, anim: 'pop' }], hi: { name: 'कहाँ जा रहे हो?', desc: 'हिंग्लिश चैट, फिर सीधे सड़क पर' },
      seq: [{ b: 8, kf: 'in' }, { b: 2, tr: 'whip', kf: 'right' }, { b: 2, tr: 'whip' }, { b: 1, tr: 'flash', fx: 'pulse' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'slide', kf: 'left' }], loop: 1,
      tags: ['#roadtrip', '#desitravel'] },

    /* ---- Gen Z formats: meme text, chat-style dialogue, Hinglish lines (text only: no copyrighted audio, the music is TripEdit's own) ---- */
    { id: 'nobody-me', pack: 'genz', emoji: '🙃', name: 'Nobody: / Me:', desc: 'The meme format, big meme text and punchy cuts', music: 'dropit', look: 'vivid', len: 12,
      hook: '', tx: { style: 'meme', color: '#ffffff', y: 0.14, size: 1.1, anim: 'pop' }, hi: { name: 'कोई नहीं: / मैं:', desc: 'मीम वाला फ़ॉर्मैट, बड़ा मीम टेक्स्ट' },
      seq: [{ b: 2, kf: 'in', look: 'mono', t: 'Nobody:' }, { b: 2, tr: 'flash', kf: 'punch', t: 'Me in {place}:' }, { b: 1, tr: 'whip', t: 'Me in {place}:' }, { b: 1, tr: 'whip', t: 'Me in {place}:' }, { b: 2, tr: 'zoom', fx: 'shake', t: 'Me in {place}:' }], loop: 1,
      tags: ['#nobodyme', '#meme', '#relatable'] },
    { id: 'mummy-call', pack: 'genz', emoji: '📞', name: 'Mummy calling vs me', desc: 'Chat bubbles from home, then what you were really doing', music: 'bollypop', look: 'warm', len: 15,
      hook: '', tx: { style: 'meme', color: '#ffffff', y: 0.14, size: 0.95 },
      text: [{ t: 'Mummy: beta, kab aa rahe ho? 📞', at: 0, dur: 3.4, style: 'chat', color: '#ffffff', x: 0.42, y: 0.28, size: 0.8, anim: 'pop' }, { t: 'Me: bas nikal hi raha hoon 🙂', at: 1.3, dur: 2.1, style: 'chat', color: '#d9fdd3', x: 0.58, y: 0.4, size: 0.8, anim: 'pop' }],
      hi: { name: 'मम्मी का फ़ोन बनाम मैं', desc: 'घर से चैट मैसेज, फिर असल में क्या चल रहा था' },
      seq: [{ b: 4, kf: 'in' }, { b: 2, tr: 'glitch', fx: 'glitch', t: 'Meanwhile me 😎' }, { b: 2, tr: 'whip', t: 'Meanwhile me 😎' }, { b: 2, tr: 'flash', t: 'Meanwhile me 😎' }, { b: 2, tr: 'whip', kf: 'punch', t: 'Meanwhile me 😎' }], loop: 1,
      tags: ['#mummy', '#desimemes', '#relatable'] },
    { id: 'hinglish-vibes', pack: 'genz', emoji: '🔥', name: 'Kya scene hai', desc: 'Hinglish lines on every cut, desi pop beat', music: 'desi', look: 'bolly', len: 16,
      hook: 'kya scene hai {place} 🔥', tx: { style: 'tag', color: '#ffe14d', y: 0.8, size: 0.9, anim: 'pop' }, hi: { name: 'क्या सीन है', desc: 'हर कट पर हिंग्लिश लाइन, देसी पॉप बीट' },
      seq: [{ b: 4, kf: 'in' }, { b: 2, tr: 'whip', t: 'bas yahi chahiye tha ✨' }, { b: 2, tr: 'whip', t: 'bas yahi chahiye tha ✨' }, { b: 2, tr: 'flash', t: 'mood: ekdum set 😌' }, { b: 2, tr: 'slide', t: 'mood: ekdum set 😌' }, { b: 2, tr: 'zoom', t: 'paisa vasool 💯' }, { b: 2, tr: 'whip', kf: 'punch', t: 'paisa vasool 💯' }], loop: 1,
      tags: ['#hinglish', '#desivibes', '#travelreels'] },
    { id: 'main-character', pack: 'genz', emoji: '✨', name: 'Main character energy', desc: 'Dreamy slow-mo, soft glow, one big line', music: 'romantic', look: 'dreamy', len: 15,
      hook: 'POV: you’re the main character in {place}', hi: { name: 'मेन कैरेक्टर एनर्जी', desc: 'सपनों जैसा स्लो-मो, हल्की चमक' },
      seq: [{ b: 4, sp: 0.6, tr: 'fade', kf: 'in', fx: 'glow' }, { b: 4, sp: 0.6, tr: 'zoomblur', kf: 'right', fx: 'glow' }, { b: 4, sp: 0.6, tr: 'fade', kf: 'out', fx: 'leak' }],
      tags: ['#maincharacter', '#aesthetic', '#pov'] },
    { id: 'rate-trip', pack: 'genz', emoji: '💯', name: 'Rating my trip', desc: 'Views, food, budget, vibes: a score on each shot', music: 'sunny', look: 'vivid', once: true,
      hook: 'rating my {place} trip', tx: { style: 'meme', color: '#ffffff', y: 0.78, size: 1.05, anim: 'zoom' }, hi: { name: 'मेरी ट्रिप की रेटिंग', desc: 'नज़ारे, खाना, बजट, वाइब्स: हर शॉट पर नंबर' },
      seq: [{ b: 4, kf: 'in', t: 'views: 10/10 😍' }, { b: 4, tr: 'whip', kf: 'punch', t: 'food: 11/10 😋' }, { b: 4, tr: 'glitch', fx: 'glitch', t: 'budget: 2/10 💸' }, { b: 4, tr: 'whip', t: 'sleep: 0/10 😴' }, { b: 8, tr: 'flash', kf: 'in', fx: 'leak', t: 'memories: ∞ ❤️' }],
      tags: ['#ratingmytrip', '#travelreels', '#funny'] },
    { id: 'tell-me-indian', pack: 'genz', emoji: '🇮🇳', name: 'Tell me you’re Indian…', desc: '…without telling me. Chai, jugaad, family on every cut', music: 'bhangra', look: 'warm', len: 14,
      hook: 'tell me you’re Indian without telling me 🇮🇳', tx: { style: 'meme', color: '#ffffff', y: 0.82, size: 0.9 }, hi: { name: 'बिना बोले बताओ तुम इंडियन हो', desc: 'चाय, जुगाड़, परिवार, हर कट पर' },
      seq: [{ b: 4, kf: 'in' }, { b: 2, tr: 'whip', t: 'chai break #4 ☕' }, { b: 2, tr: 'whip', t: '“bas 5 minute” 🕐' }, { b: 2, tr: 'flash', t: 'whole family came 👨‍👩‍👧‍👦' }, { b: 2, tr: 'whip', kf: 'punch', t: 'ghar ka khaana packed 🍱' }], loop: 1,
      tags: ['#desi', '#indianmemes', '#relatable'] },

    /* ---- festivals and seasons (shown in "This week" while on or coming up) ---- */
    { id: 'year-recap', pack: 'fest', emoji: '🎆', name: '{year} in 30 seconds', desc: 'Your year, recap style, ending on a countdown', music: 'festive', look: 'vivid', len: 30, when: { from: '12-10', to: '01-07' },
      hook: 'my {year} recap ✨', text: [{ t: '3', at: -3, dur: 1, style: 'outline', color: '#ffe14d', y: 0.5, size: 2.5, anim: 'zoom' }, { t: '2', at: -2, dur: 1, style: 'outline', color: '#ffe14d', y: 0.5, size: 2.5, anim: 'zoom' }, { t: '1', at: -1, dur: 1, style: 'outline', color: '#ffe14d', y: 0.5, size: 2.5, anim: 'zoom' }],
      stk: [{ t: '🎆', at: -3, dur: 0, x: 0.78, y: 0.32 }], hi: { name: '{year} 30 सेकंड में', desc: 'आपका पूरा साल, काउंटडाउन के साथ' },
      seq: [{ b: 2, tr: 'flash' }, { b: 1, tr: 'whip' }, { b: 1, tr: 'whip' }, { b: 2, tr: 'zoom', fx: 'pulse' }], tags: ['#yearinreview', '#recap'] },
    { id: 'christmas', pack: 'fest', emoji: '🎄', name: 'Christmas lights', desc: 'Warm glow, slow zooms and sparkles', music: 'gentle', look: 'gold', len: 15, when: { from: '12-15', to: '12-27' },
      hook: 'Merry Christmas 🎄', stk: [{ t: '✨', at: 0.4, dur: 0, x: 0.8, y: 0.28 }], hi: { name: 'क्रिसमस की रोशनी', desc: 'गर्म रोशनी, धीमा ज़ूम और चमक' },
      seq: [{ b: 4, tr: 'fade', kf: 'in', fx: 'glow' }, { b: 4, tr: 'fade', kf: 'out' }], tags: ['#christmas', '#christmasvibes'] },
    { id: 'shaadi', pack: 'fest', emoji: '💍', name: 'Shaadi season', desc: 'Dhol cuts, golden look, baraat energy', music: 'bhangra', look: 'golden', len: 20, when: { from: '11-01', to: '02-28' },
      hook: 'Shaadi mode: ON 💃', stk: [{ t: '💍', at: 0.3, dur: 2.5, x: 0.78, y: 0.3 }], hi: { name: 'शादी का सीज़न', desc: 'ढोल पर कट, सुनहरा लुक, बारात वाली एनर्जी' },
      seq: [{ b: 2, tr: 'zoom', kf: 'in' }, { b: 2, tr: 'whip' }, { b: 1, tr: 'flash', fx: 'pulse' }, { b: 1, tr: 'flash', fx: 'pulse' }, { b: 2, tr: 'spin' }], tags: ['#shaadiseason', '#indianwedding'] },
    { id: 'lohri', pack: 'fest', emoji: '🔥', name: 'Lohri night', desc: 'Bonfire glow and bhangra cuts', music: 'bhangra', look: 'sunset', len: 15, when: { from: '2027-01-06', to: '2027-01-14' },
      hook: 'Happy Lohri 🔥', hi: { name: 'लोहड़ी की रात', desc: 'अलाव की रोशनी और भांगड़ा कट' },
      seq: [{ b: 2, tr: 'zoom', fx: 'leak' }, { b: 1, tr: 'flash', fx: 'pulse' }, { b: 1, tr: 'flash' }], tags: ['#lohri', '#happylohri'] },
    { id: 'sankranti', pack: 'fest', emoji: '🪁', name: 'Kites and Sankranti', desc: 'Sky-high pans and festive dhol', music: 'festive', look: 'vivid', len: 15, when: { from: '2027-01-05', to: '2027-01-18' },
      hook: 'Happy Sankranti 🪁', stk: [{ t: '🪁', at: 0.3, dur: 0, x: 0.8, y: 0.26, anim: 'bounce' }], hi: { name: 'पतंग और संक्रांति', desc: 'आसमान तक पैन और त्योहार का ढोल' },
      seq: [{ b: 2, tr: 'slide', kf: 'up' }, { b: 2, tr: 'slide', kf: 'up' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }], tags: ['#makarsankranti', '#pongal'] },
    { id: 'republic', pack: 'fest', emoji: '🇮🇳', name: 'Jai Hind', desc: 'Proud slow pans, tricolour finish', music: 'epic', look: 'vivid', len: 15, when: { from: '01-20', to: '01-27' },
      hook: 'Happy Republic Day 🇮🇳', hi: { name: 'जय हिंद', desc: 'गर्व वाले धीमे पैन, तिरंगे के साथ अंत' },
      seq: [{ b: 4, tr: 'fade', kf: 'in' }, { b: 4, tr: 'fade', kf: 'right' }], tags: ['#republicday', '#jaihind'] },
    { id: 'holi', pack: 'fest', emoji: '🎨', name: 'Holi colour splash', desc: 'Colour bursts, RGB splits and dhol', music: 'bhangra', look: 'bolly', len: 15, when: { from: '2027-03-12', to: '2027-03-26' },
      hook: 'Bura na mano, Holi hai! 🎨', stk: [{ t: '🎨', at: 0.3, dur: 2.5, x: 0.8, y: 0.28 }], hi: { name: 'होली के रंग', desc: 'रंगों का धमाका, RGB और ढोल' },
      seq: [{ b: 2, tr: 'zoom', fx: 'prism' }, { b: 1, tr: 'flash', fx: 'rgb' }, { b: 1, tr: 'flash', fx: 'pulse' }, { b: 2, tr: 'spin', fx: 'prism' }], tags: ['#holi', '#happyholi'] },
    { id: 'eid', pack: 'fest', emoji: '🌙', name: 'Eid Mubarak', desc: 'Soft glow, slow zooms, sufi mood', music: 'sufi', look: 'golden', len: 15, when: { from: '2027-03-04', to: '2027-03-14' },
      hook: 'Eid Mubarak 🌙', hi: { name: 'ईद मुबारक', desc: 'हल्की रोशनी, धीमा ज़ूम, सूफ़ी मूड' },
      seq: [{ b: 4, tr: 'fade', kf: 'in', fx: 'glow' }, { b: 4, tr: 'fade', kf: 'out' }], tags: ['#eidmubarak', '#eid'] },
    { id: 'monsoon', pack: 'fest', emoji: '🌧️', name: 'Monsoon diaries', desc: 'Moody rain look and calm cuts', music: 'monsoon', look: 'moody', len: 15, when: { from: '06-15', to: '09-10' },
      hook: 'chai + baarish ☔', hi: { name: 'मानसून डायरी', desc: 'बारिश वाला मूड और शांत कट' },
      seq: [{ b: 4, tr: 'fade', kf: 'in' }, { b: 4, tr: 'fade', kf: 'left', fx: 'grain' }], tags: ['#monsoon', '#baarish'] },
    { id: 'independence', pack: 'fest', emoji: '🇮🇳', name: 'Independence Day', desc: 'Epic pans and a proud finish', music: 'epic', look: 'vivid', len: 15, when: { from: '08-10', to: '08-16' },
      hook: 'Happy Independence Day 🇮🇳', hi: { name: 'स्वतंत्रता दिवस', desc: 'शानदार पैन और गर्व भरा अंत' },
      seq: [{ b: 4, tr: 'fade', kf: 'up' }, { b: 4, tr: 'zoom', kf: 'in' }], tags: ['#independenceday', '#jaihind'] },
    { id: 'ganpati', pack: 'fest', emoji: '🌺', name: 'Ganpati Bappa Morya', desc: 'Dhol-tasha cuts and temple bells', music: 'festive', look: 'warm', len: 20, when: { from: '2027-08-28', to: '2027-09-16' },
      hook: 'Ganpati Bappa Morya 🙏', stk: [{ t: '🌺', at: 0.3, dur: 2.5, x: 0.8, y: 0.28 }], hi: { name: 'गणपति बप्पा मोरया', desc: 'ढोल-ताशा कट और मंदिर की घंटियाँ' },
      seq: [{ b: 2, tr: 'zoom', kf: 'in' }, { b: 1, tr: 'flash', fx: 'pulse' }, { b: 1, tr: 'flash', fx: 'pulse' }], tags: ['#ganeshchaturthi', '#ganpatibappamorya'] },
    { id: 'onam', pack: 'fest', emoji: '🌼', name: 'Onam vibes', desc: 'Pookalam colours and boat-race energy', music: 'festive', look: 'vivid', len: 15, when: { from: '2027-09-05', to: '2027-09-15' },
      hook: 'Happy Onam 🌼', hi: { name: 'ओणम', desc: 'पूकलम के रंग और नौका दौड़ की एनर्जी' },
      seq: [{ b: 2, tr: 'slide', kf: 'in' }, { b: 2, tr: 'slide' }, { b: 1, tr: 'flash' }], tags: ['#onam', '#happyonam'] },
    { id: 'garba', pack: 'fest', emoji: '💃', name: 'Garba night', desc: 'Neon spins and beat strobe', music: 'festive', look: 'neon', len: 15, when: { from: '2027-09-25', to: '2027-10-10' },
      hook: 'Garba night 💃', hi: { name: 'गरबा नाइट', desc: 'नियॉन स्पिन और बीट स्ट्रोब' },
      seq: [{ b: 2, tr: 'spin', fx: 'strobe' }, { b: 1, tr: 'flash', fx: 'pulse' }, { b: 1, tr: 'spin' }], tags: ['#navratri', '#garba'] },
    { id: 'pujo', pack: 'fest', emoji: '🪷', name: 'Pandal hopping', desc: 'Pandal to pandal, one per bar', music: 'temple', look: 'warm', len: 20, when: { from: '2027-10-02', to: '2027-10-11' },
      hook: 'Pujo pandal hopping 🪷', hi: { name: 'पंडाल हॉपिंग', desc: 'हर बार एक नया पंडाल' },
      seq: [{ b: 4, tr: 'zoom', kf: 'in' }, { b: 4, tr: 'whip', kf: 'right' }], tags: ['#durgapuja', '#pujo'] },
    { id: 'diwali', pack: 'fest', emoji: '🪔', name: 'Diwali lights', desc: 'Golden glow, diyas and sparkle cuts', music: 'festive', look: 'gold', len: 20, when: { from: '2027-10-18', to: '2027-11-03' },
      hook: 'Happy Diwali 🪔', stk: [{ t: '🪔', at: 0.3, dur: 0, x: 0.8, y: 0.3 }, { t: '✨', at: -4, dur: 0, x: 0.22, y: 0.72 }], hi: { name: 'दिवाली की रोशनी', desc: 'सुनहरी रोशनी, दीये और चमकते कट' },
      seq: [{ b: 4, tr: 'fade', kf: 'in', fx: 'glow' }, { b: 2, tr: 'zoom', fx: 'leak' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash', fx: 'pulse' }], tags: ['#diwali', '#happydiwali'] },

    /* ---- college ---- */
    { id: 'fest-aftermovie', pack: 'college', emoji: '🎤', name: 'College fest aftermovie', desc: 'Neon, strobe and a big drop', music: 'dropit', look: 'neon', len: 30,
      hook: 'fest {year} 🎤', hi: { name: 'कॉलेज फ़ेस्ट आफ़्टरमूवी', desc: 'नियॉन, स्ट्रोब और बड़ा ड्रॉप' },
      seq: [{ b: 4, tr: 'fade', kf: 'in' }, { b: 4, tr: 'zoom' }, { b: 4, tr: 'zoom', kf: 'in' }, { b: 2, tr: 'whip' }, { b: 2, tr: 'whip' },
        { b: 1, tr: 'flash', fx: 'strobe' }, { b: 1, tr: 'flash', fx: 'pulse' }, { b: 0.5, tr: 'flash' }, { b: 0.5, tr: 'glitch' }, { b: 1, tr: 'spin', fx: 'rgb' }], loop: 5,
      tags: ['#collegefest', '#aftermovie'] },
    { id: 'gang-trip', pack: 'college', emoji: '🚐', name: 'Gang trip', desc: 'Road-trip cuts and an inside-joke line', music: 'bhangra', look: 'sunset', len: 20,
      hook: 'the plan that actually happened 😂', hi: { name: 'दोस्तों की ट्रिप', desc: 'रोड-ट्रिप कट और अंदर वाला मज़ाक' },
      seq: [{ b: 2, tr: 'whip', kf: 'right' }, { b: 2, tr: 'whip' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }], tags: ['#friendstrip', '#roadtrip'] },
    { id: 'farewell', pack: 'college', emoji: '🎓', name: 'Farewell feels', desc: 'Faded film, slow zooms, last-day vibes', music: 'nostalgia', look: 'fade', len: 30,
      hook: 'last day as us 🥹', hi: { name: 'फ़ेयरवेल वाली फ़ीलिंग', desc: 'पुरानी फ़िल्म, धीमा ज़ूम, आख़िरी दिन' },
      seq: [{ b: 4, tr: 'fade', kf: 'in', fx: 'grain' }, { b: 4, tr: 'fade', kf: 'out', fx: 'dust' }], tags: ['#farewell', '#collegememories'] },
    { id: 'hostel', pack: 'college', emoji: '🍜', name: 'Hostel life', desc: 'Lo-fi, Maggi at 2 am energy', music: 'lofi', look: 'instant', len: 15,
      hook: 'hostel life > everything', hi: { name: 'हॉस्टल लाइफ़', desc: 'लो-फ़ाई, रात 2 बजे वाली मैगी' },
      seq: [{ b: 2, tr: 'slide' }, { b: 2, tr: 'slide', fx: 'vhs' }], tags: ['#hostellife', '#collegelife'] },

    /* ---- photo dumps ---- */
    { id: 'dump', pack: 'dump', emoji: '📸', name: 'Photo dump', desc: 'Every photo once, quick cuts. Saves as a carousel too', music: 'sunny', look: 'instant', dump: true,
      hook: 'photo dump 📸', hi: { name: 'फ़ोटो डंप', desc: 'हर फ़ोटो एक बार, तेज़ कट। कैरसेल भी बनता है' },
      seq: [{ b: 1 }, { b: 1 }, { b: 1, tr: 'flash' }], tags: ['#photodump', '#dump'] },
    { id: 'dump-film', pack: 'dump', emoji: '🎞️', name: 'Film roll dump', desc: 'Gold film, grain and date stamp', music: 'nostalgia', look: 'gold', dump: true,
      hook: '', hi: { name: 'फ़िल्म रोल डंप', desc: 'गोल्ड फ़िल्म, ग्रेन और तारीख़' },
      seq: [{ b: 2, tr: 'fade', fx: 'date' }, { b: 2, tr: 'fade', fx: 'grain' }], tags: ['#filmphotography', '#photodump'] },
    { id: 'dump-month', pack: 'dump', emoji: '🗓️', name: '{month} dump', desc: 'The month in pictures, with a title', music: 'lofi', look: 'instant', dump: true,
      hook: '{month} dump ✨', hi: { name: '{month} डंप', desc: 'पूरा महीना तस्वीरों में' },
      seq: [{ b: 1, tr: 'slide' }, { b: 1 }], tags: ['#monthlydump', '#photodump'] },
  ],
};

const TTL_KINDS = ['grand', 'script', 'sky', 'serif', 'vlog', 'stagger', 'quiet', 'poster', 'diary', 'postcard', 'search', 'news', 'chapter', 'player', 'neon', 'echo']; // title looks, drawn by src/titles.js
export const TPL_PACKS = ['travel', 'trend', 'genz', 'fest', 'college', 'dump'];
const TPL_ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const tStr = (v, n) => typeof v === 'string' ? v.slice(0, n) : undefined;
const tWord = v => typeof v === 'string' && /^[a-z0-9]{1,16}$/i.test(v) ? v : undefined;
const tNum = (v, a, b) => Number.isFinite(+v) && v !== null && v !== '' && +v >= a && +v <= b ? +v : undefined;
const tDate = v => typeof v === 'string' && /^(\d{4}-)?\d{2}-\d{2}$/.test(v) ? v : undefined;
const tClean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
function tLayer(l) {
  if (!l || typeof l !== 'object' || !tStr(l.t, 80)) return null;
  return tClean({ t: tStr(l.t, 80), at: tNum(l.at, -120, 600), dur: tNum(l.dur, 0, 600), x: tNum(l.x, 0, 1), y: tNum(l.y, 0, 1), size: tNum(l.size, 0.3, 3), rot: tNum(l.rot, -45, 45), anim: tWord(l.anim), style: tWord(l.style), font: tWord(l.font), color: typeof l.color === 'string' && /^#[0-9a-f]{6}$/i.test(l.color) ? l.color : undefined });
}
/* keeps only known fields with sane values, so a typo in the dashboard can't break the app */
export function cleanTemplate(t) {
  if (!t || typeof t !== 'object' || !TPL_ID.test(t.id || '') || !TPL_PACKS.includes(t.pack) || !tStr(t.name, 40)) return null;
  const seq = (Array.isArray(t.seq) ? t.seq : []).slice(0, 64).map(s => s && tNum(s.b, 0.25, 16) ? tClean({ b: +s.b, tr: tWord(s.tr), fx: tWord(s.fx), kf: tWord(s.kf), look: tWord(s.look), lay: ['cam', 'strips', 'duo', 'grid', 'polaroid', 'film'].includes(s.lay) ? s.lay : undefined, sp: tNum(s.sp, 0.25, 3), t: tStr(s.t, 60) }) : null).filter(Boolean);
  if (!seq.length) return null;
  const tx = t.tx && typeof t.tx === 'object' ? tLayer({ ...t.tx, t: 'x' }) : null; if (tx) delete tx.t;
  const ttl = t.ttl && TTL_KINDS.includes(t.ttl.k) && tStr(t.ttl.t, 60) ? tClean({ k: t.ttl.k, t: tStr(t.ttl.t, 60), s: tStr(t.ttl.s, 60), f: tStr(t.ttl.f, 60), b: tNum(t.ttl.b, 2, 64) }) : undefined;
  const open = t.open && ['window', 'pass', 'map'].includes(t.open.k) && tNum(t.open.b, 2, 16) ? tClean({ k: t.open.k, b: +t.open.b, t: tStr(t.open.t, 60) }) : undefined;
  return tClean({
    id: t.id, pack: t.pack, name: tStr(t.name, 40), desc: tStr(t.desc, 90) || '', emoji: tStr(t.emoji, 8) || '✨', music: tWord(t.music), look: tWord(t.look), len: tNum(t.len, 5, 90),
    hook: tStr(t.hook, 70) ?? '', seq, loop: tNum(t.loop, 0, seq.length - 1), tx: tx || undefined,
    text: Array.isArray(t.text) ? t.text.slice(0, 12).map(tLayer).filter(Boolean) : undefined, stk: Array.isArray(t.stk) ? t.stk.slice(0, 12).map(tLayer).filter(Boolean) : undefined,
    tags: Array.isArray(t.tags) ? t.tags.filter(x => typeof x === 'string').slice(0, 5).map(x => x.slice(0, 40)) : undefined,
    when: t.when && tDate(t.when.from) && tDate(t.when.to) ? { from: t.when.from, to: t.when.to } : undefined,
    dump: t.dump ? true : undefined, once: t.once ? true : undefined, order: t.order === 'time' ? 'time' : undefined, all: t.all ? true : undefined, bars: t.bars ? true : undefined, mark: t.mark === 'stamp' ? 'stamp' : undefined, cam: t.cam ? true : undefined, ttl, open, hi: t.hi && typeof t.hi === 'object' ? tClean({ name: tStr(t.hi.name, 40), desc: tStr(t.hi.desc, 90) }) : undefined,
  });
}
/* applies one change set ({featured, hidden, add}) on top of a template list */
export function mergeTemplates(base, over) {
  const out = { updated: base.updated, list: [...base.list], featured: [...(base.featured || [])], hidden: [...(base.hidden || [])] };
  if (!over || typeof over !== 'object') return out;
  for (const t of Array.isArray(over.add) ? over.add : []) { const c = cleanTemplate(t); if (!c) continue; const i = out.list.findIndex(x => x.id === c.id); if (i >= 0) out.list[i] = c; else out.list.push(c); }
  const ids = v => Array.isArray(v) ? v.filter(x => typeof x === 'string' && TPL_ID.test(x)) : null;
  if (ids(over.featured)) out.featured = ids(over.featured).slice(0, 12);
  if (ids(over.hidden)) out.hidden = ids(over.hidden);
  if (tDate(over.updated)) out.updated = over.updated;
  return out;
}

/* ---- which templates show when (used by the app, and by /admin to preview "This week") ---- */
const TDAY = 864e5;
/* the festival window that is on now or comes next (within a year), as [start, end] in ms; null if it is over for good */
export function tplWindow(t, now) {
  const w = t.when; if (!w) return null;
  if (w.from.length === 10) { const a = Date.parse(w.from + 'T00:00:00Z'), b = Date.parse(w.to + 'T23:59:59Z'); return b < now ? null : [a, b]; }
  const y = new Date(now).getUTCFullYear();
  for (const yy of [y - 1, y, y + 1]) {
    const a = Date.parse(`${yy}-${w.from}T00:00:00Z`), b0 = Date.parse(`${yy}-${w.to}T23:59:59Z`), b = b0 < a ? Date.parse(`${yy + 1}-${w.to}T23:59:59Z`) : b0;
    if (b >= now) return [a, b];
  }
  return null;
}
/* weeks start on Monday (India time), so "This week" changes every Monday morning */
export const tplWeek = now => Math.floor((now + 5.5 * 36e5 - Date.UTC(2026, 0, 5)) / (7 * TDAY));
function tRotate(list, n, seed) {
  const a = [...list]; let s = (seed * 2654435761) >>> 0;
  for (let i = a.length - 1; i > 0; i--) { s = (s * 1664525 + 1013904223) >>> 0; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
/* -> { week: [templates for "This week"], packs: {travel, trend, genz, fest, college, dump}: templates in display order } */
export function arrangeTemplates(data, now = Date.now()) {
  const hidden = new Set(data.hidden || []), all = (data.list || []).filter(t => !hidden.has(t.id));
  const fest = all.filter(t => t.pack === 'fest').map(t => ({ t, w: tplWindow(t, now) })).filter(x => x.w)
    .sort((a, b) => (a.w[0] <= now ? 0 : 1) - (b.w[0] <= now ? 0 : 1) || a.w[0] - b.w[0]);
  const soon = fest.filter(x => x.w[0] - now < 21 * TDAY).map(x => x.t); // on now or starting within 3 weeks
  const wk = tplWeek(now), by = p => all.filter(t => t.pack === p);
  const week = [];
  const add = t => { if (t && !week.includes(t)) week.push(t); };
  (data.featured || []).forEach(id => add(all.find(t => t.id === id)));
  soon.slice(0, 3).forEach(add);
  tRotate(by('travel'), 3, wk + 2).forEach(add);
  tRotate(by('trend'), 2, wk).forEach(add);
  tRotate(by('genz'), 2, wk + 5).forEach(add);
  tRotate(by('college'), 1, wk + 7).forEach(add);
  tRotate(by('dump'), 1, wk + 3).forEach(add);
  return { week: week.slice(0, 12), packs: { travel: by('travel'), trend: by('trend'), genz: by('genz'), fest: fest.map(x => x.t), college: by('college'), dump: by('dump') }, soon: soon.map(t => t.id), wk };
}
