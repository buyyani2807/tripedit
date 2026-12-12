/* ---------- public landing page and the sample-trip demo ---------- */
function landingHTML() {
  const feat = (title, body, pic) => `<div class="feat"><div class="fpic" aria-hidden="true">${pic}</div><h3>${title}</h3><p>${body}</p></div>`;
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
  <section class="band alt"><div class="wrap feats">
    ${feat('Smart picks with reasons', 'Every pick says why: “Sharpest of 5 similar photos”, “Only family photo from Day 4”. Restore anything it skipped.', '<span class="chipdemo">Sharpest of 5 similar photos</span><span class="chipdemo">Only family photo from Day 4</span><span class="chipdemo dim">Burst shot, a stronger frame was picked</span>')}
    ${feat('A highlight reel, cut for you', '30–60 seconds, 9:16 for Reels and Stories. Strong opener, every place on screen, a memorable close, with original music.', '<span class="phone"><i></i><i></i><i></i></span>')}
    ${feat('A photo studio in your pocket', 'One-tap enhance, colour, portrait retouch, restoration, object removal, background blur or swap, frame expansion, text and stickers, upscale. Compare with the original any time.', '<span class="split"><i></i><i></i></span>')}
    ${feat('Private by design', 'Photos are analysed and edited on your device. Nothing is uploaded unless you choose a cloud AI edit, and location is stripped from exports.', LOCK.replace(/18/g, '64'))}
  </div></section>
  <section class="band"><div class="wrap">
    <h2 class="lh">Simple pricing</h2>
    <div class="plans">
      <div class="card"><h3>Free</h3><p class="price">${price0()}</p><p class="small muted">Album, carousel, highlight reel, one-tap enhance, basic edits, 4 styles, MP4 and JPEG export.</p></div>
      <div class="card hl"><h3>Premium</h3><p class="price">${price('month')}<small>/month</small></p><p class="small">or ${price('year')}/year · ${price('trip')} for one trip</p><p class="small muted">Pro colour, 10 styles, portrait retouch, restoration, object removal, background removal and swap, frame expansion, text and stickers, upscale.</p></div>
      <div class="card"><h3>Premium AI</h3><p class="price">${price('ai')}<small>/month</small></p><p class="small muted">Cloud AI edits with 60 credits a month: new backgrounds from a description, removing or replacing large objects, expanding into new scenery, face restoration and AI upscaling.</p></div>
    </div>
    <button class="btn" data-act="plans">Compare plans</button>
  </div></section>
  <section class="band alt"><div class="wrap qa">
    <h2 class="lh">Questions</h2>
    <details><summary>Do my photos get uploaded?</summary><p>No. TripEdit runs in your browser and keeps your trip on this device. The only exception is a Premium AI edit, which asks first and sends just that one photo, without location.</p></details>
    <details><summary>Are my originals changed?</summary><p>Never. Every edit is a recipe applied to a copy when you export.</p></details>
    <details><summary>Which phones and browsers work?</summary><p>Any recent Chrome, Edge or Safari on phone or computer. Chrome, Edge and Safari export MP4 reels. Use Safari for iPhone HEIC photos.</p></details>
    <details><summary>Can I delete everything?</summary><p>Yes. Delete a trip and all of its files, edits and exports are removed from this device.</p></details>
  </div></section>
  <footer class="band foot"><div class="wrap row" style="justify-content:space-between"><span><b data-noi18n>Trip<span style="color:var(--coral)">Edit</span></b> · prototype</span><span class="small">Made for families who take too many photos.</span></div><nav class="wrap row small seo-links" aria-label="Guides"><a href="/trip-reel-maker">Trip reel maker</a><a href="/photo-dump-maker">Photo dump maker</a><a href="/indian-language-captions">Captions in Indian languages</a></nav></footer>`;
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
