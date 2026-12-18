/* ---------- public landing page and the sample-trip demo ---------- */
function landingHTML() {
  return `
  <section class="band"><div class="wrap">
    <h2 class="lh">From hundreds of photos to a finished album in minutes</h2>
    <ol class="how">
      <li><b>Add the whole trip.</b> Pick every photo and video from your phone or computer. TripEdit sorts them by day and place.</li>
      <li><b>Tap “Create my highlights”.</b> It drops duplicates and blurry bursts, and picks a balanced set across days, places and people.</li>
      <li><b>Review and share.</b> Swap any pick, lock favourites, then save a vertical reel and cropped photos for your feed.</li>
    </ol>
    <div class="row"><button class="btn primary big" data-act="newTrip">Start with your photos</button><button class="btn big" data-act="demo">Try a sample trip</button></div>
  </div></section>
  <section class="band"><div class="wrap">
    <h2 class="lh">Simple pricing</h2>
    <div class="plans">
      <div class="card"><h3>Free</h3><p class="price">${price0()}</p><p class="small muted">${PLAN_COPY.free}</p></div>
      <div class="card hl"><h3>Premium</h3><p class="price">${price('month')}<small>/month</small></p><p class="small">or ${price('year')}/year · ${price('trip')} for one trip (30 days)</p><p class="small muted">${PLAN_COPY.prem}</p></div>
      <div class="card"><h3>Premium AI${aiOpen() ? '' : ' ' + soonTag()}</h3>${aiPriceHTML()}<p class="small muted">${PLAN_COPY.ai}</p></div>
    </div>
    <p class="small muted">Need more AI credits? Top-up packs: ${packsLine()}. Bought credits never expire.${packsOpen() ? '' : ' Coming soon with Premium AI.'}</p>
    <button class="btn" data-act="plans">Compare plans</button>
  </div></section>
  <section class="band alt"><div class="wrap qa">
    <h2 class="lh">Questions</h2>
    <details><summary>Do my photos get uploaded?</summary><p>No. TripEdit runs in your browser and keeps your trip on this device. The only exception is a Premium AI edit, which asks first and sends just that one photo, without location.</p></details>
    <details><summary>Are my originals changed?</summary><p>Never. Every edit is a recipe applied to a copy when you export.</p></details>
    <details><summary>Which phones and browsers work?</summary><p>Any recent Chrome, Edge or Safari on phone or computer. Chrome, Edge and Safari export MP4 reels. Use Safari for iPhone HEIC photos.</p></details>
    <details><summary>Can I delete everything?</summary><p>Yes. Delete a trip and all of its files, edits and exports are removed from this device.</p></details>
  </div></section>
  ${finalCtaHTML()}
  <footer class="band foot"><div class="wrap row" style="justify-content:space-between"><span><b data-noi18n>Trip<span style="color:var(--coral)">Edit</span></b></span><span class="small">Made for families who take too many photos.</span></div><nav class="wrap row small seo-links" aria-label="Guides"><a href="/trip-reel-maker">Trip reel maker</a><a href="/photo-dump-maker">Photo dump maker</a><a href="/indian-language-captions">Captions in Indian languages</a><a href="/creators">For creators</a></nav><nav class="wrap row small seo-links" aria-label="Help"><a href="/contact">Contact us</a><button class="linkish" data-act="feedback" data-page="footer">Send feedback</button><a href="mailto:hello@mytripedit.com" data-noi18n>hello@mytripedit.com</a></nav></footer>`;
}

/* A small synthetic trip so visitors can try TripEdit without their own photos */
async function makeSampleTrip(onProg) {
  const places = [{ name: 'coast', lat: 36.6, lon: -121.9, sky: ['#9fd8f5', '#3a8fc2'], ground: ['#2c7fae', '#e6cf9c'] }, { name: 'hills', lat: 37.74, lon: -119.59, sky: ['#b8dcf7', '#6aa7d8'], ground: ['#4d8a52', '#2f5a35'] }];
  const files = []; let seq = 3200; const start = Date.UTC(2025, 6, 4, 9, 0, 0);
  const skins = ['#e0ac8a', '#c68660', '#8d5538', '#ecbca0'], shirts = ['#d94b3d', '#2f62b5', '#f2c33a', '#f5f5f5'];
  for (let day = 0; day < 4; day++) {
    const pl = places[day < 2 ? 0 : 1];
    for (let sc = 0; sc < 6; sc++) {
      const kind = ['portrait', 'scenery', 'candid', 'scenery', 'detail', 'candid'][(sc + day) % 6];
      const burst = sc % 3 === 0 ? 4 : 1; const portrait = (sc + day) % 4 === 0;
      for (let k = 0; k < burst; k++) {
        const W = portrait ? 900 : 1200, Hh = portrait ? 1200 : 900; const c = canvasOf(W, Hh), x = c.getContext('2d');
        const hz = Hh * (0.45 + 0.08 * Math.sin(sc + day)), sk = x.createLinearGradient(0, 0, 0, hz); sk.addColorStop(0, pl.sky[0]); sk.addColorStop(1, pl.sky[1]); x.fillStyle = sk; x.fillRect(0, 0, W, hz);
        const gr = x.createLinearGradient(0, hz, 0, Hh); gr.addColorStop(0, pl.ground[0]); gr.addColorStop(1, pl.ground[1]); x.fillStyle = gr; x.fillRect(0, hz, W, Hh - hz);
        x.fillStyle = '#fff6'; for (let i = 0; i < 5; i++) { x.beginPath(); x.ellipse((i * 271 + sc * 97) % W, hz * 0.3 + (i * 53) % 80, 90, 26, 0, 0, 7); x.fill(); }
        const sh = k * 8;
        if (kind === 'portrait' || kind === 'candid') {
          const n = kind === 'portrait' ? 3 : 2, f = Math.min(W, Hh) * (kind === 'portrait' ? 0.14 : 0.08);
          for (let i = 0; i < n; i++) { const cx = W * (0.3 + 0.4 * i / Math.max(1, n - 1)) + sh, cy = Hh * (kind === 'portrait' ? 0.48 : 0.62); x.fillStyle = shirts[(i + sc) % 4]; x.fillRect(cx - f * 0.7, cy + f * 0.8, f * 1.4, f * 1.8); x.fillStyle = skins[(i + day) % 4]; x.beginPath(); x.ellipse(cx, cy, f * 0.55, f * 0.72, 0, 0, 7); x.fill(); x.fillStyle = '#3a2618'; x.beginPath(); x.ellipse(cx, cy - f * 0.5, f * 0.6, f * 0.32, 0, 0, 7); x.fill(); x.fillStyle = '#222'; x.beginPath(); x.arc(cx - f * 0.18, cy - f * 0.03, f * 0.07, 0, 7); x.arc(cx + f * 0.18, cy - f * 0.03, f * 0.07, 0, 7); x.fill(); x.strokeStyle = '#8a3030'; x.lineWidth = f * 0.05; x.beginPath(); x.arc(cx, cy + f * 0.15, f * 0.22, 0.3, 2.8); x.stroke(); }
        } else if (kind === 'detail') {
          const r = Math.min(W, Hh) * 0.2; for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7; x.fillStyle = `hsl(${20 + i * 3},90%,60%)`; x.beginPath(); x.arc(W / 2 + Math.cos(a) * r * 0.6 + sh, Hh / 2 + Math.sin(a) * r * 0.6, r * 0.35, 0, 7); x.fill(); } x.fillStyle = '#f6d23c'; x.beginPath(); x.arc(W / 2 + sh, Hh / 2, r * 0.3, 0, 7); x.fill();
        } else { x.fillStyle = '#ffffff22'; for (let i = 0; i < 8; i++) x.fillRect((i * 151 + sc * 40) % W, hz + (i * 67) % (Hh - hz), 60 + i * 9, 20 + i * 4); }
        if (burst > 1 && k !== 1) x.filter = 'none';
        let out = c; if (burst > 1 && k !== 1) { out = canvasOf(W, Hh); const ox = out.getContext('2d'); ox.filter = `blur(${2 + k}px)`; ox.drawImage(c, 0, 0); }
        const t = start + day * 864e5 + sc * 95 * MIN + k * 600;
        const blob = await withExif(await toBlob(out, 'image/jpeg', 0.85), t, { lat: pl.lat + (sc % 3) * 0.01, lon: pl.lon });
        files.push(new File([blob], `IMG_${++seq}.JPG`, { type: 'image/jpeg', lastModified: t }));
        onProg && onProg(files.length);
      }
    }
  }
  return files;
}
A.demo = async () => {
  const P = newProject(); P.title = 'Sample trip · July 2025'; P.titleEdited = true; S.project = P; S.thumbs.clear(); S.files.clear(); S.out = { reel: null, photos: null };
  await saveProject(true); go('upload'); toast('Making sample photos…');
  const files = await makeSampleTrip(n => { const p = $('#ctaNote'); if (p) p.textContent = `Preparing sample photo ${n}…`; });
  await addFiles(files);
};

/* ---------- home showcase: hero stage, tool marquee, spotlights, stats, closing call to action.
   All drawn with inline SVG and CSS (no images to download); motion is transform/opacity only and stops
   when the phone asks for reduced motion. ---------- */
/* a travel photo drawn in SVG; `bomb` adds the photobomber and the bin that the "after" side removes */
function sceneSVG(id, bomb) {
  return `<svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>
  <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b2b7a"/><stop offset=".45" stop-color="#ff6f61"/><stop offset=".72" stop-color="#ffc46b"/></linearGradient>
  <linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a6a"/><stop offset=".35" stop-color="#2b6f9e"/><stop offset="1" stop-color="#0f2f52"/></linearGradient>
  <radialGradient id="${id}g" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff3c4"/><stop offset=".35" stop-color="#ffd27a" stop-opacity=".9"/><stop offset="1" stop-color="#ffb03a" stop-opacity="0"/></radialGradient>
  <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1c98c"/><stop offset="1" stop-color="#b9824f"/></linearGradient></defs>
  <rect width="400" height="300" fill="url(#${id}s)"/>
  <circle cx="230" cy="262" r="90" fill="url(#${id}g)"/><circle cx="230" cy="262" r="30" fill="#fff1c9"/>
  <path d="M0 250 L60 205 L110 236 L170 190 L235 246 L300 214 L400 252 V300 H0Z" fill="#5a2f6d" opacity=".75"/>
  <rect y="262" width="400" height="120" fill="url(#${id}w)"/>
  <g stroke="#ffe3a8" stroke-width="3" stroke-linecap="round" opacity=".7"><path d="M205 282h50M190 300h80M212 318h36M180 338h100"/></g>
  <path d="M0 372 C90 352 170 362 250 372 S370 388 400 380 V500 H0Z" fill="url(#${id}b)"/>
  <path d="M0 392 C100 376 210 384 400 398" stroke="#fff" stroke-opacity=".55" stroke-width="5" fill="none"/>
  <g fill="#24123a"><path d="M42 500 C52 430 60 370 70 300 l6 1 C70 372 64 430 60 500Z"/>
  <path d="M73 302 c-30-6-52 4-66 22 c22-14 44-16 66-10Z M73 302 c26-14 54-12 74 4 c-26-8-50-6-72 2Z M73 302 c-12-20-34-30-58-28 c22 6 40 16 52 32Z M73 302 c8-24 30-36 54-36 c-22 8-38 22-48 40Z M73 302 c-4 20-18 36-36 44 c14-12 24-28 30-46Z"/></g>
  <g fill="#1a0d29"><circle cx="196" cy="384" r="10"/><path d="M184 396 h24 l4 46 h-32Z"/><circle cx="226" cy="392" r="8"/><path d="M216 402 h20 l3 36 h-26Z"/><circle cx="168" cy="398" r="7"/><path d="M160 407 h16 l2 30 h-20Z"/></g>
  ${bomb ? `<g fill="#2a2333"><circle cx="128" cy="350" r="12"/><path d="M113 364 h30 l6 78 h-42Z"/><path d="M143 370 l16 34 -6 3 -15-30Z"/></g><g><rect x="250" y="412" width="30" height="40" rx="3" fill="#3f5a3f"/><rect x="246" y="406" width="38" height="8" rx="2" fill="#2e432e"/></g>` : ''}
  </svg>`;
}
/* before/after card: --x is the split, from the left (0–100%) */
function baHTML(id, cls = '') {
  return `<div class="hba ${cls}"><div class="ba-l ba-after">${sceneSVG(id + 'a', false)}</div><div class="ba-l ba-before">${sceneSVG(id + 'b', true)}</div><span class="ba-bar" aria-hidden="true"></span><span class="ba-t l">Before</span><span class="ba-t r">After</span></div>`;
}
function heroStageHTML() {
  const words = ['yeh', 'chai', 'best', 'hai'];
  return `<div class="hstage" aria-hidden="true">
    <div class="hstage-glow"></div>
    ${baHTML('hb', 'auto')}
    <div class="ph c"><div class="scr"><div class="sh"></div><div class="hook">Goa in 30 seconds</div><div class="cap wbw" data-noi18n>${words.map((w, i) => `<span style="--i:${i}">${w}</span>`).join(' ')}</div><div class="tl"><i></i><i></i><i></i><i></i><i></i></div></div></div>
    <span class="chipf c1"><i>✦</i>Photobomber removed</span><span class="chipf c2"><i>CC</i>Hinglish captions</span><span class="chipf c3"><i>♪</i>On the beat</span>
  </div>`;
}
function marqueeHTML() {
  const a = [['cc', 'Hinglish captions'], ['cut', 'Cut silences'], ['beat', 'Beat sync'], ['star', 'Best shots'], ['erase', 'Remove object'], ['grid', 'Collage'], ['album', 'Photo dump'], ['tag', 'Hashtags']];
  const b = [['bg', 'Background'], ['wand', 'Enhance'], ['trip', 'Friends trip'], ['studio', 'Trend templates'], ['star', 'Upscale 4×'], ['cc', 'Captions in 12 Indian languages'], ['album', 'Trip highlights'], ['wand', 'Art looks']];
  const row = (l, cls) => { const items = l.map(([i, t]) => `<span class="mq-i">${ico(i, 16)}${t}</span>`).join(''); return `<div class="mq-row ${cls}"><div class="mq-track">${items}<span class="mq-dup" aria-hidden="true">${items}</span></div></div>`; };
  return `<section class="mq" aria-label="What TripEdit can do">${row(a, '')}${row(b, 'rev')}</section>`;
}
function spotHTML() {
  const li = l => `<ul class="sp-li">${l.map(t => `<li>${ico('check', 16)}<span>${t}</span></li>`).join('')}</ul>`;
  const tiles = Array.from({ length: 12 }, (_, i) => `<i class="${[1, 4, 6, 9].includes(i) ? 'pk' : ''}" style="--d:${i}"></i>`).join('');
  return `<section class="band spots"><div class="wrap">
    <div class="sp rv">
      <div class="sp-vis v1" aria-hidden="true"><div class="ph d"><div class="scr"><div class="sh"></div><div class="hook">3 cafés in Bandra under ₹300</div><div class="cap wbw" data-noi18n><span style="--i:0">ekdum</span> <span style="--i:1">mast</span> <span style="--i:2">hai</span></div></div></div>
        <div class="wave">${Array.from({ length: 28 }, (_, i) => `<i style="--d:${i % 7}"></i>`).join('')}</div>
        <span class="chipf c4"><i>✂</i>12 pauses cut</span></div>
      <div class="sp-tx"><p class="kicker">Reel Studio</p><h2 class="lh">Talk to the camera. <span class="grad-t">Post a reel in minutes.</span></h2>
        <p class="muted">Drop your raw clips. TripEdit cuts the pauses and the umms, adds word-by-word captions and lands every cut on the beat.</p>
        ${li(['Captions in Hindi, Hinglish, Tamil and 9 more', 'B-roll placed over long lines', 'Exports for Reels, Shorts and Status'])}
        <button class="btn primary big" data-act="studio">${ico('studio', 20)} Make a reel</button></div>
    </div>
    <div class="sp rv flip">
      <div class="sp-vis v2" aria-hidden="true"><div class="hgrid">${tiles}</div><span class="chipf c5"><i>★</i>Sharpest of 5 similar photos</span><span class="chipf c6"><i>✓</i>Only family photo from Day 4</span></div>
      <div class="sp-tx"><p class="kicker">Trip highlights</p><h2 class="lh">Hundreds of photos in. <span class="grad-t">Only the best ones out.</span></h2>
        <p class="muted">It drops the copies and blurry bursts, prefers open eyes and smiles, and balances every day and place. Every pick says why.</p>
        ${li(['Best take from every burst', 'A day-by-day album', 'A 30–60 second highlight reel'])}
        <button class="btn primary big" data-act="newTrip">Start with your photos</button></div>
    </div>
    <div class="sp rv">
      <div class="sp-vis v3"><div class="ba-wrap">${baHTML('sb', 'drag')}<input class="ba-rng" type="range" min="0" max="100" value="50" aria-label="Compare before and after"></div><div class="sp-tools" aria-hidden="true"><span>${ico('wand', 16)}Enhance</span><span class="on">${ico('erase', 16)}Remove object</span><span>${ico('bg', 16)}Background</span></div></div>
      <div class="sp-tx"><p class="kicker">AI photo editor</p><h2 class="lh">Bad light? Photobomber? <span class="grad-t">Fixed in a tap.</span></h2>
        <p class="muted">Remove the photobomber, fix dull light, swap the sky or widen the frame. Drag the slider to compare.</p>
        ${li(['One-tap enhance', 'Remove objects and people', 'New background from a sentence'])}
        <button class="btn primary big" data-act="photoEdit">${ico('wand', 20)} Edit photos</button></div>
    </div>
  </div></section>
  <section class="band stats"><div class="wrap hstats">
    <div class="st rv"><b class="grad-t">12</b><span>caption languages</span></div>
    <div class="st rv"><b class="grad-t">7</b><span>menu languages</span></div>
    <div class="st rv"><b class="grad-t">0</b><span>uploads for on-device edits</span></div>
    <div class="st rv"><b class="grad-t">1 tap</b><span>to a finished reel</span></div>
  </div></section>`;
}
function finalCtaHTML() {
  return `<section class="band"><div class="wrap"><div class="fcta rv"><div class="fcta-in">
    <h2>Your camera roll is full of stories. <span>Let’s tell one.</span></h2>
    <p>Free to start. Works in your browser, on your phone or computer.</p>
    <div class="row" style="justify-content:center"><button class="btn big wht" data-act="studio">${ico('studio', 20)} Make a reel</button><button class="btn big onteal" data-act="newTrip">Trip highlights</button></div>
  </div></div></div></section>`;
}
/* scroll reveal and the draggable before/after; called after Home is drawn */
function homeFx() {
  const rng = $('.ba-rng'); if (rng) { const ba = rng.previousElementSibling; const set = () => ba.style.setProperty('--x', rng.value + '%'); rng.oninput = set; set(); }
  const els = [...main.querySelectorAll('.rv')];
  if (!els.length || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach((el, i) => { el.classList.add('rv-on'); el.style.setProperty('--rd', (i % 4) * 70 + 'ms'); io.observe(el); });
}
