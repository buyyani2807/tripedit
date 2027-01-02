# TripEdit

Turns a family trip's photos and videos into a curated album and a 30–60 second highlight reel, with an on-device photo editor and paid Premium plans.

- **App** (`src/` → `public/index.html`): one self-contained page. Import, picking, album, reel rendering and every Free/Premium edit run in the browser. Photos stay on the device.
- **Backend** (`functions/`, served by `worker/index.js`): Cloudflare Worker for payments (Razorpay UPI in rupees, Stripe in dollars) and the Premium AI proxy. It stores purchase records only, never photos.

Without the backend (opened as a file, or as the claude.ai preview) the app runs in **test mode**: "Start Premium" unlocks for free on that device.

## Best shots (before the trip reel)

After **Create my highlights**, photos that are copies, burst frames or repeated takes of the same shot are grouped and the best take of each is picked (`src/best.js`). Grouping uses a 12×12 brightness grid (shift-tolerant correlation, stricter the further apart in time) plus where the people stand, so a candid at the same spot stays its own moment. Faces are read on the device with MediaPipe (face detector over overlapping tiles so small faces in group shots are found, then the face landmarker per face): eyes open, smile, facing the camera, face sharpness and light. In a group shot the score leans on the worst-off faces, so one great smile can't outweigh several blinks. Without people: sharpness, exposure, framing. The **Best shots** screen lets the person swap in any other take or keep extra takes; only the picks go into the album and reel. Originals are never changed or deleted. Test: `python3 test/make_bestshot.py FACES /tmp/bestshot` then `node test/e2e-bestshot.cjs`.

## Story directions and versions (trip reel)

On the review screen, **Story direction** offers five directions: Cinematic travel film, Funny friends recap, Family keepsake, Photo journal and Fast social reel (`DIRECTIONS` and the `d*` entries in `EDITS`, `src/story.js`). Each sets its own opener, story structure (`arc`, `energy`, `days`, `journal`, `tease`), pacing, transitions and ending. Tapping one makes a new saved version beside the others; tapping it again makes another take. A new version always opens on a different shot and differs from every saved version in at least two of opening, order, pacing and structure. Directions never win the automatic pick, so the one-tap reel is unchanged. Up to 8 versions are kept; nothing is dropped silently ("Remove this version" removes one). Every shot carries a short reason (`seg.why`, shown when the shot is tapped), and "Not in this version" lists picks and clips left out so they can be added back. Near-identical shots are never placed back to back. Test: `python3 test/make_story.py /tmp/story`, serve `public/` on :8091, `node test/e2e-directions.cjs`.

## Sound moments (trip reel)

After import, each clip's sound is decoded and measured on the device (`src/sound.js`: loudness, noisiness, voicing, pulse rate per 32 ms frame) to find laughter, a spoken line, a cheer or crowd, and sea or wind ambience; a steady hum or music doesn't count. Up to three moments per clip are kept in `it.au.ev` (`k` kind, `t`/`d` seconds, `c` confidence, `use` = the person's choice). They're shown as guesses under **Sound moments** on the review screen: rename, listen, keep or mute each one, set the music level under moments (ducking, default 25%) and the moment level. In the reel a clip's window is centred on its moment so a laugh or line isn't cut off, those clips are preferred, and while a kept moment plays its own sound the music dips; on photos it's back to full. This works in every Sound mode except "No sound", and with "No music" export only the moments are heard. **Voice cleanup** (high-pass, presence lift, de-hiss shelf, compressor; Web Audio) is optional. Nothing is removed for good: muted moments can be turned back on, and clip files never change. Test: `python3 test/make_sound.py /tmp/sound` (synthetic laughter, speech, waves, crowd, hum), `python3 test/make_story.py /tmp/story`, serve `public/` on :8091, `node test/e2e-sound.cjs`.

## Timeline, formats and export size (trip reel)

`src/timeline.js`. On the review screen, **Timeline** lists every shot of the selected version: shorter/longer (one beat with music, else 0.5 s), earlier/later, a title on any shot (the first shot's box edits the trip title), crop (photos) or trim (clips), remove, music volume, **Undo** (last 30 changes, per project, until reload) and **Back to the automatic edit**. A version changed by hand is marked `edited` and "Update with new picks" no longer rebuilds it (it only drops shots whose media was skipped); new picks show under "Not in this version". The preview switches between **Reels, Stories, Shorts, Landscape and Carousel** (`FORMATS` in `src/reel.js`): the renderer works at any frame shape (crops around the focus point found on import or the person's own crop; photos and clips far from the frame's shape sit whole on a soft backdrop), titles sit above each app's buttons (`ty`), and a hatched guide shows where the app's buttons go (not in the video). Stories stop at 60 s. Share lets the person pick the format and **Best 1080p / Smaller 720p / Smallest 540p** with an upper-bound file size. Test: `node test/e2e-reel-timeline.cjs` (story fixtures, :8091).

## People and favourites (trip album and reel)

After import every photo (and each clip's cover) is checked for faces on the device: MediaPipe finds each face and its eyes and mouth (`src/best.js`), and a small face-recognition network (`public/vendor/faceapi`, @vladmandic/face-api, MIT, ~7.7 MB, loaded only for trips) turns each face into 128 numbers, stored per photo in `it.pe` (never in `it.fa`, which is what a Friends trip shares). `src/people.js` groups faces that are close (clearest faces first, never two faces from one photo in the same person, then split groups joined), and lists everyone seen in at least two photos under **People** on the review screen. Labels are guesses: tap someone to name them, star a favourite, mark a face "Not them", join two people, or hide someone who isn't part of the trip. Only people the person touched are stored (`P.people`: name, fav, hide, the face numbers they were confirmed with, and faces marked "not them"); everyone else is worked out again each time. Picking uses it: favourites get more of the album and the reel (with a reason), someone not picked yet gets a nudge, anyone already in far more picks than the others gets less, and everyone seen twice gets at least one album photo. Test: get the face samples as described in `test/make_people.py`, `python3 test/make_people.py /tmp/faces /tmp/people`, serve `public/` on :8091, `node test/e2e-people.cjs`.

## Draft recovery

Every change is saved on the device as it happens (400 ms debounce), and straight away when TripEdit goes to the background or the page closes (`flushSave` in `src/curate.js`), so a change made just before switching apps survives. If the phone's storage is full the person is told once instead of losing changes quietly. Reel export records in real time, so leaving TripEdit freezes the picture: such a take is thrown away with a message, and a take cut short by closing the page (`P.renderAt`) is noticed on the next visit to Share. Saved versions, timeline edits and sound choices all live in the project. Cloud AI stays per-use: each AI edit asks first, says what is sent and what it costs (`aiConsent` in `src/pay.js`). Test: `node test/e2e-recovery.cjs` (story fixtures, :8091).

## Reel Studio (for creators)

Open from the home page or `/#studio`. Raw vlog clips in, a post-ready reel out, all in the browser (`src/vlog.js`, `src/vlog-ui.js`):

- **Auto-edit**: speech is found from the audio (adaptive voice activity), pauses are cut at the chosen pace, filler sounds ("umm", "uh") are cut using word timings, consecutive jump cuts alternate a 1.14× punch-in.
- **Smart B-roll**: every B-roll clip is scored for sharpness, exposure and motion; cutaways go over lines longer than ~3.5 s, preferring B-roll shot near the same time, with cut points snapped to the music's beat. A quick B-roll cold open is optional. With no talking clips it builds a beat-synced montage.
- **Captions**: Whisper (`onnx-community/whisper-{base,small}_timestamped`) runs on the device through transformers.js 4.3.2 (WebGPU, else WASM), loaded from jsDelivr with the model from Hugging Face the first time, after consent. 12 languages; Hinglish = Hindi speech written in Roman letters by an on-device transliterator. Optional English subtitle line (Whisper translate). Styles: pop (word-by-word highlight), bold (one word), clean (sentence box). Lines are editable; `.srt` export.
- **Sound**: the whole soundtrack is mixed offline (voice high-pass, presence, compression; music ducked under speech) and the renderer runs on the audio clock, so cuts stay in sync. Music: original on-device tracks (incl. "Desi groove"), the creator's own song with beat detection, or none (add a licensed trending sound inside Instagram/YouTube).
- **Hashtags per app**: Instagram up to 5 (its limit since Dec 2025), Facebook 4, YouTube 3 (with #shorts for Shorts), none for WhatsApp. They are picked from the place (words heard or typed, or clip GPS), the topic, the style, the festival or season when the clips were shot, and the caption language. The list lives in `functions/_lib/trends.js`, is built into the app, and is served at `GET /api/trends`. To change trends without a release, set a `TRENDS_JSON` variable on the Worker; it replaces any top-level key, e.g. `{"always":{"instagram":["#newtrend","#reelitfeelit"]}}`. Festival dates that move each year are listed through 2027 and need a yearly update.
- **Template gallery and big titles** (`src/titles.js`): every template is a moving 9:16 preview, drawn live by the reel renderer with the creator's own photos, or with CC0 sample photos (`public/tpl`) before any are added; at most six play at once, only on screen. `ttl` (film, vlog and poster titles, one of them behind the hills or people), `cam` (camcorder overlay) and `lay` (`cam`, `strips`, `duo`, `grid`, `polaroid`, `film`) are template fields. Display fonts are open licence (`public/fonts`). `src/looks.js` adds the looks used outside Travel: festival greetings (`toran` marigold garlands, `diya` lamps, `splash` colour powder, `lights` bulbs, `roll` year counter), chat and phone screens (`chat`, `notif`, `search`, `poll`, `load`), `labels` for split screens, `mag`, `notebook` and `idcard` (the reel plays through its photo window). `lay: 'nest'` grows the next photo out of this one. Before the creator adds photos, each tab or subject has its own sample photos (`TP_SETS`).
- **Travel templates** (`pack: 'travel'`, `src/travel.js`): 46 trip formats in Reel Studio, the 1-tap reel and Trip highlights (recap, every-photo recap, window seat, boarding pass, route map, passport stamps, day by day, mini vlog, nature film...). They take any number of photos, keep them in the order taken, and fill in the day, time and place from each photo's own EXIF date and location, on the device. A photo with none of that leaves its words out; the creator can type where the trip was. Opening scenes and stamps are drawn on the canvas and are normal layers that can be renamed, timed or deleted. Test: `test/e2e-travel.cjs`.
- **Trend templates**: ready-made reels in Reel Studio (and a "Trending templates this week" row on Home). Each one is a cut pattern in beats of the music (transitions, effects, zoom moves, slow motion, text per shot), a look, a track and a hook: beat drops, one shot per beat, POV, countdowns, festival packs (New Year, Shaadi season, Sankranti, Holi, Eid, Ganpati, Garba, Diwali and more), college packs and photo dumps (which also save as a 4:5 Instagram carousel). Music is always TripEdit's own tracks or the creator's own song: templates copy a trend's format, never the song. The list lives in `functions/_lib/templates.js` (format described at the top), is built into the app and served at `GET /api/templates`. "This week" refreshes itself every Monday (festivals on now or within 3 weeks, plus a rotating pick). There are 147 outside Travel: 30 trends, 47 festivals and seasons, 20 memes, 22 for creators, 17 college, 11 photo dumps. The Creator styles tab shows the five auto-edit styles (`VSTYLE`, previews from `TP_STYLES` in `src/titles.js`) and then the `creator` pack, whose `base` names the style that cuts and captions talking clips. Moving festivals carry 2027 dates and drop out once over, so add the next year's dates each autumn. `topic: true` marks a template made for one subject (food, gym, pets, birthdays): it shows in its tab but is never picked automatically. To change it without a release: the Trend templates card on `/admin` (feature, hide, or paste new templates), or a `TEMPLATES_JSON` Worker variable such as `{"featured":["beat-drop"],"hidden":["hostel"],"add":[...]}`. Tests: `node test/e2e-templates.cjs`, `node test/e2e-tabs.cjs`.
- **Export presets**: Instagram Reels and YouTube Shorts (1080×1920, up to 3:00), WhatsApp Status (1:00), YouTube 16:9. Post caption and hashtags are drafted from the transcript.

Test: `test/make_clips.sh` makes clips, then serve `public/` on :8091 and run `node test/e2e-studio.cjs` (uses a stand-in for Whisper).

### Pro editing tools (the ones people know from CapCut)

`src/vcut.js`, on the Reel Studio timeline; all on the device and free:

- **Speed curves** (Speed → Speed curve: Montage, Hero, Bullet, Jump cut, Flash in, Flash out; `VCURVE` in `src/vlog.js`). The clip keeps its length and its stretch of footage and only speeds up and slows down inside it; `vSrcAt` maps reel time to footage time, the preview sets the video's `playbackRate` along the curve, the mix automates the audio's playback rate the same way, and captions follow through `vCurveInv`. Not with Reverse; Split and Freeze drop the curve.
- **Freeze frame**: holds the picture at the white line for 2 s (`seg.frz`) and splits the clip around it. Silent, no captions; trim it like a photo.
- **Your own colour looks, more effects, fonts and text animations** (`src/vmore.js`): Filter > Add my own look reads `.cube` files (`parseCube`, one list shared with the photo editor; `seg.look = 'lut:<id>'`, strength `seg.lookAmt`), drawn by `gradeGL` with `lutCPU` as the fallback. An unfinished edit keeps a copy of the looks it uses. Effects are functions in `FXM` with a name in `VFX`, strength `seg.fxAmt`; they must give the same picture for the same `t`, so the export matches. Text animations are one line each in `VTXT` (by letter, word or line) with a name in `VTA`; `L.out` is how the text leaves. New fonts are in `/fonts`, loaded only when used. Test: `test/e2e-more.cjs`.
- **Volume**: per-clip sound 0–200 %, fade in/out, mute; B-roll is silent unless turned up (`seg.vol`, `fi`, `fo`). **Voice effects** for clips and audio tracks (`seg.vfx`, `audio.fx`): Chipmunk, Deep voice, Giant, Alien (pitch shift that keeps the length), Robot, Echo, Big hall, Telephone, Megaphone. Audio tracks also get fade in/out.
- **Adjust** (`seg.adj`): brightness, contrast, saturation, hue (canvas filter) and warmth, tint, fade, vignette (painted on top, so these also work on iPhone, which ignores the canvas filter).
- **Animation**: In (fade, zoom, slide, drop, spin, shake) and Out (fade, zoom away, slide, rise, spin, shrink) over the clip's first/last half second (`seg.ain`, `seg.aout`).
- **Keyframes** on text, stickers and overlays (`layer.kf`: time, x, y, size, tilt, opacity, eased). Add one at the white line; once a layer has keyframes, dragging or changing size, tilt or opacity at another time adds one there.
- **Overlays (PiP)**: opacity, blend modes, green/blue screen removal with strength (`vChroma`, works on a 480 px copy each frame), heart and star shapes, and full-frame overlays.
- **Save frame**: the frame at the white line as a full-size JPEG.

Not done (would need cloud AI or heavy models): text-to-speech voices (browsers can't record their built-in voices), video background removal, stabilisation, AI body effects. Test: make `green.webm` and `tone.wav` as described at the top of `test/e2e-capcut.cjs`, then `node test/e2e-capcut.cjs`.

### Cutting people out of videos (`src/vperson.js`)

In the Video editor and Reel Studio, on the device: **Cutout** on a clip blurs, recolours or swaps what is behind the people (`seg.cbg`); **Behind the person in the video** on text, stickers and overlays puts them behind whoever is there (`L.beh`; Text > Behind adds big words that way); **Cut out the person** on a video overlay keeps only its people (`L.cutp`). Only the stretches that need it are read, 30 pictures a second (15 when more than 40 s is needed). The people model (the photo editor's `selfie_multiclass`) looks at every fourth picture; the ones between get the outline moved along with the picture (`psnMove`), and all are fitted to the edges (`psnFit`). Outlines are kept packed on the clip (`c.psn`, about 0.1 to 0.4 MB a second) and with an unfinished edit. An export waits until all are done. Test: `test/e2e-video-cutout.cjs` (its header says how to make the clips).

## AI tools (one place for every AI tool)

The **AI** tab (phone tab bar), **AI tools** (desktop header), **All AI tools** on Home, and `/#ai` open one screen listing every AI tool (`src/aihub.js`, list `AI_HUB`): Premium AI cloud tools (AI enhance, AI art styles, sky swap, new background from words, remove or replace big objects, expand with new scenery, AI upscale), on-device AI (one-tap enhance, cut-out and background blur, magic eraser, smile/eyes/skin, sketch and cartoon looks, old photo repair, expand on this device) and reel/trip AI (captions, cutting pauses, best shots, trend templates), each marked Free, Premium or Premium AI with its credit cost. Picking a photo tool and then a photo opens the editor on that tool (`S.aiPick`, used once by `A.edit`); the editor's own tabs and shortcuts are unchanged. Cloud tools without Premium AI go to the plan (or say it's coming soon); credits, tester code, consent and the daily spend cap work exactly as inside the editor. Test: `python3 test/ai_styles_fixtures.py /tmp/ais`, `PORT=8097 AI_TEST_CODE=letmein FAKE_AI_IMAGE=/tmp/ais/after.png node test/mock-server.js &`, `node test/e2e-ai-hub.cjs`.

## Skin smoothing, face finishing and noise cleanup

`src/skin.js`, in the photo editor; Premium, on the device, our own code (nothing from the Photoshop plugins they are modelled on).

- **Portrait > Skin** (`edit.skin`): looks plus sliders for fine, medium and large texture, even tone, brightness and warmth. Skin = the selfie model's body and face area (stored as a 128×128 map in `retouch.map`) × likeness to the person's own skin colour, sampled inside the face outline; eyes, brows, lips and nostrils are left out. Three edge-keeping (guided) blurs sized from the face are worked out on a 1024 px copy and applied to the full photo as smooth maps. Without the model it goes by colour near the faces.
- **Portrait > Face finish** (`edit.fin`): spots, shine, under-eye circles, light and contour, brows, blush, lip colour, placed by face landmarks (`LM_FIN`, stored in `retouch.faces`).
- **Noise** (`edit.nr`): measures the photo's own noise in its flattest spots per texture size and brightness (`noiseProfile`), then shrinks only what isn't stronger than that, brightness and colour separately (`nrPass`, 512 px tiles). The tab shows a full-size before/after close-up, because grain hardly shows on the shrunk preview.
- **Pro tools** (`src/pro.js`, panels in `src/pro-ui.js`; all Premium and on the device):
  - **Colour looks** (`edit.look`): `.cube` files (`parseCube`) or the colours of another photo (`lookStats`/`matchPass`). The look itself is kept with the project (`P.looks`) and in the device's own list (blobs `look:<id>`), so removing it from the list never changes a photo. "Use on all photos" copies only the colour part of the edit (`COLOR_KEYS`).
  - **Colour & light** (`edit.pro`): haze, detail, golden hour, bridal glow. **B&W** (`edit.bw`): brightness per colour, grain, tone.
  - **Light effects** (`edit.lite`) and **Portrait > Dress & backdrop** (`edit.fab`) use people and clothes areas found once per photo (`edit.seg`), which follow crops and turns.
  - **Sharpen a soft photo** (`edit.deb`, in Noise & blur): measures the blur and undoes it (Richardson-Lucy); the blur size is stored as a share of the long side.
  - Test: `test/e2e-pro.cjs`.

Test: `python3 test/make_noisy.py two_people.jpg /tmp/ptest/n` (photos: see `test/make_bestshot.py`), serve `public/` on :8091, `node test/e2e-retouch.cjs`.

## Accounts and credit history

Optional sign-in (`#account`, the header's Sign in button): Google, or a 6-digit code by email. Free, on-device use never needs it; buying a plan asks to sign in first when accounts are on. Purchases and AI credits join the account, so a new phone gets them back after signing in. The account screen shows the plan, AI credits left of 60, the renewal date, credits used per tool (this month / all time) and a dated history of every credit used, refunded or added. Only the email, which purchases are yours and one line per credit change are stored (Durable Object `Accounts`, created on deploy); never photos or prompts.

Turn on with `GOOGLE_CLIENT_ID` (variable: a Google Cloud OAuth "Web application" client id with `https://mytripedit.com` as an authorized JavaScript origin) and/or `RESEND_API_KEY` (secret: Resend's free plan, 100 emails a day, with mytripedit.com verified there; `EMAIL_FROM` sets the sender, default `TripEdit <login@mytripedit.com>`). `TOKEN_SECRET` signs sessions. `EMAIL_DAILY_MAX` (default 90) caps codes per day. Test: `test/e2e-account.cjs`.

## Build and test

```sh
npm install                # once: esbuild, so the build is minified (without it the build still works, unminified)
./build.sh                 # concatenates src/*.js and src/head.html into public/index.html, writes public/sw.js and public/lang/
npm test                   # backend unit tests (node:test, no dependencies)
node test/mock-server.js   # serves public/ on :8090 with a fake Stripe, to click through checkout
```

`test/e2e-*.cjs` are Playwright end-to-end tests. `test/make_trip.py` generates a synthetic 7-day trip (292 photos, 20 clips).

## Installable app, offline and languages

- **Install**: `public/manifest.webmanifest` + `src/sw.js` (copied to `public/sw.js` with a per-build version). Android Chrome/Edge show an **Install app** button in the header; iPhone Safari shows how to "Add to Home Screen".
- **Offline and data saving**: the service worker keeps the page, fonts and icons on the phone, so a repeat visit opens with no download and works offline. On-device AI models in `vendor/` are kept after their first use. It never touches `/api/*` or `/admin`, and never stores photos. A new deploy is picked up in the background and used from the next launch. Add `?nosw` to a URL to skip it while developing. If a file in `fonts/`, `icons/`, `vendor/` or `og/` changes, give it a new name (or bump `STATIC` in `src/sw.js`).
- **Menu languages**: `src/i18n.js` swaps on-screen English for the phrase list in `src/lang/<code>.json` (Hindi, Tamil, Telugu, Bengali, Marathi, Kannada), loaded only when chosen and kept on the phone. A missing phrase stays in English. The globe button in the header switches language; a phone set to one of these languages starts in it. When you add or change English text in the app, add the phrase to each `src/lang/*.json` (dynamic text with numbers goes in `patterns`). To add a language, write `src/lang/<code>.json` and add it to `LANGS` in `src/i18n.js`. Mark text that must never be translated (brand, user content) with `data-noi18n`.

## Plans

| Plan | India (Razorpay: UPI, RuPay, cards, netbanking) | Outside India (Stripe) | Stripe price env var |
| --- | --- | --- | --- |
| Premium monthly | ₹99/month (UPI Autopay) | $2.99/month | `PRICE_PREMIUM_MONTH` (recurring) |
| Premium yearly | ₹799/year | $19.99/year | `PRICE_PREMIUM_YEAR` (recurring) |
| Premium, one trip | ₹49 once = 30 days | $4.99 | `PRICE_PREMIUM_TRIP` (one-time) |
| Premium AI | ₹399/month | $5.99/month | `PRICE_PREMIUM_AI` (recurring) |
| AI credit top-up, 25 credits | ₹199 once | $2.49 | `PRICE_PACK_25` (optional, one-time) |
| AI credit top-up, 60 credits | ₹449 once | $5.49 | `PRICE_PACK_60` (optional, one-time) |

Premium AI includes 60 AI credits a month (restore uses 8, other edits 1). The home "Simple pricing" cards and the Plans page share one wording (`PLAN_COPY` in `src/edit-ui.js`) and always show the real prices; until a plan can be bought, it carries a "Coming soon" tag instead of hiding the price. Rupee prices live in `INR` in `functions/_lib/razorpay.js` (in paise); the matching Razorpay subscription plans are created automatically on first checkout, so changing a price is a one-line edit. With Razorpay set up the app shows rupees and UPI first; if Stripe is also set up, buyers outside India get a "Pay in US dollars" link.

## Prototype site on GitHub Pages (no payments)

`docs/` holds the same built app. In GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/docs` → Save**. The site appears at `https://buyyani2807.github.io/tripedit/` within a minute or two and runs in test mode (Premium unlocks free, no backend).

## Deploy to Cloudflare (Worker with static assets)

`wrangler.toml` deploys a Worker: `public/` is served as static assets, and `/api/*` runs in `worker/index.js`, which routes to the handlers in `functions/`.

Website only (test mode, no payments):
1. Cloudflare → **Workers & Pages → Create → Import a repository**, pick this repo. Build command `npm run build`, deploy command `npx wrangler deploy`.
2. The site appears at `https://tripedit.<your-subdomain>.workers.dev`. Each push to `main` redeploys.
3. Own domain: the live site is **https://mytripedit.com** (Worker → Settings → Domains & Routes → Custom domain, for `mytripedit.com` and `www.mytripedit.com`). The Worker sends `www` and the old workers.dev pages there with a 301 (`HOME` in `worker/index.js`); `/api/*` still answers on workers.dev so older webhooks keep working.

Payments in India (Razorpay, UPI):
3. Sign up at razorpay.com, finish KYC (PAN, bank account) and switch on Subscriptions. From Settings → API Keys copy the Key Id (`rzp_live_...`, or `rzp_test_...` to try it first) and Key Secret.
4. Create the KV namespace (step 6 below) and add the secrets `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `TOKEN_SECRET` in the Worker → **Settings → Variables and Secrets**.
5. In Razorpay → Settings → Webhooks, add `https://mytripedit.com/api/rzp/webhook` with a secret of your choice and the events `subscription.charged`, `subscription.cancelled`, `subscription.completed`, `subscription.halted`, `subscription.paused`, `subscription.resumed`, `refund.processed`. Put the same secret in `RAZORPAY_WEBHOOK_SECRET`.

Payments outside India (Stripe, optional):
3. In Stripe (test mode first), create the four prices above and copy their `price_...` ids.
4. Create a KV namespace (e.g. `tripedit-entitlements`), paste its id into `wrangler.toml` and uncomment the `ENTITLEMENTS` block.
5. In the Worker → **Settings → Variables and Secrets**, add as secrets:
   - `STRIPE_SECRET_KEY`: Stripe secret key
   - `TOKEN_SECRET`: a long random string (`openssl rand -hex 32`)
   - `STRIPE_WEBHOOK_SECRET`: from step 6
   - `PRICE_PREMIUM_MONTH`, `PRICE_PREMIUM_YEAR`, `PRICE_PREMIUM_TRIP`, `PRICE_PREMIUM_AI`
   - `COMFY_API_KEY`: Comfy API key starting `comfyui-` (platform.comfy.org → API keys, with credits added under Billing). Stability AI's image API moved to Comfy on Dec 10, 2026, and old Stability `sk-` keys no longer work for images. The older secret name `STABILITY_API_KEY` is still read if the Comfy key was put there. Without a key Premium AI answers "not switched on yet".
   - `AI_TEST_CODE` (optional): any private phrase. Anyone who types it in the AI tab can use Premium AI without a subscription and without credits, to try it before payments are live. Remove it at launch.
6. In Stripe → Developers → Webhooks, add `https://mytripedit.com/api/webhook` with the events `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid` and `charge.refunded`. Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.
7. Enable the Stripe customer portal (Settings → Billing → Customer portal) so buyers can manage or cancel.
8. Optional: add a custom domain under the Worker's **Settings → Domains & Routes**.

## Premium AI (Stability AI)

`functions/api/ai/edit.js` maps each edit to one Stability AI v2beta call, sent to Comfy's Stability endpoint (`https://stability.comfy.org/v2beta/stable-image/...`; `api.stability.ai` answers 410 since Dec 10, 2026): remove → `edit/erase`, replace → `edit/inpaint`, new background → `edit/inpaint` with the on-device background mask, expand → `edit/outpaint`, restore → `upscale/conservative`, AI upscale → `upscale/fast`. Credits: restore 8, everything else 1.

On-device features (background, tap-to-select, expand) use MediaPipe models in `public/vendor/` (Apache 2.0), loaded only when the Background tool is first used.

### Daily spending cap and the owner's dashboard

Every AI call is checked against a daily spending cap before it reaches Stability AI. When today's estimated spend (India time) would pass the cap, the app gets a friendly "try again tomorrow" message (HTTP 429) and no credits are spent. Failed calls are refunded in the count.

- Storage: the `UsageMeter` Durable Object (SQLite, binding `USAGE`) in `functions/_lib/usage.js`. Cloudflare creates it on deploy from `wrangler.toml`. It stores counts only (day, edit type, credits, estimated dollars, Stripe customer id or "tester"). If it's missing or errors, AI keeps working and nothing is counted.
- Paying customers are never capped: an AI use paid with credits (Premium AI's monthly credits or a top-up pack) only meets an emergency brake (`AI_BRAKE_USD` or /admin; automatic = credits sold in the last 30 days × $0.05, at least $25).
- Unpaid use (tester code, free invite credits) has daily caps: photo edits $5 (`AI_DAILY_CAP_USD`), videos $3 (`AI_VIDEO_DAILY_CAP_USD`), and one account at most $3 a day (`AI_USER_DAILY_CAP_USD`, 0 = off). $0 pauses that kind of unpaid AI.
- Top-up packs (`pack25`, `pack60` in `PLANS`; rupee prices in `_lib/razorpay.js`): one-time, stored as `extra` on the purchase record, never expire, used after the month's Premium AI credits. Stripe needs no price id for them (Checkout gets `price_data`).
- Subscriber count: kept by `putRecord`; "Recount subscribers" on /admin (`POST /api/admin/subs`) rebuilds it from KV.
- Comfy balance: Comfy has no balance API, so /admin takes the balance after each top-up and subtracts estimated spend. Turn on Comfy auto top-up so it never runs out.
- Alerts on /admin, and by email once a day with `ADMIN_EMAIL` (variable) + `RESEND_API_KEY`: Comfy balance low or out (a 402 from Comfy), emergency brake at 80% or hit, unpaid caps, one-account limit.
- Dashboard: `/admin`, not linked from the app and marked noindex. It needs the `ADMIN_TOKEN` Worker secret (at least 12 characters); without it the admin API answers 404.

## API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/config` | What this deployment supports (payments, AI) |
| `POST /api/checkout` `{plan}` | Starts Stripe Checkout |
| `POST /api/verify` `{session_id}` | Confirms payment after Checkout, returns an entitlement token |
| `POST /api/entitlement` `{token}` | Current plan, AI credits |
| `POST /api/portal` `{token}` | Stripe customer portal link |
| `POST /api/webhook` | Stripe events (signature checked) |
| `POST /api/rzp/checkout` `{plan}` | Razorpay order (trip) or subscription (month, year, ai) in rupees |
| `POST /api/rzp/verify` (Checkout's response + token?) | Checks Razorpay's signature, returns an entitlement token |
| `POST /api/rzp/webhook` | Razorpay events: renewals, cancellations, refunds (signature checked) |
| `POST /api/rzp/cancel` `{token}` | Cancels a UPI subscription at the end of the paid period |
| `POST /api/ai/edit` (form: token, op, image, mask?, prompt?) | Premium AI proxy; spends 1 credit |
| `GET /api/trends` | Hashtag data for Reel Studio (override with `TRENDS_JSON`) |
| `GET /api/templates` | Trend templates for Reel Studio (changed from `/admin` or `TEMPLATES_JSON`) |
| `GET /api/admin/usage?days=30` | Owner only (`Authorization: Bearer ADMIN_TOKEN`): AI calls, credits, estimated spend |
| `POST /api/admin/cap` `{cap}` | Owner only: daily cap in dollars, `0` pauses AI, `null` back to default |

## Known gaps

- No accounts yet: Premium is tied to the browser that paid. Moving to a new device needs a "restore purchase by email" flow (next step).
- Rendering the reel takes as long as it plays; Chrome can't decode HEIC.
- Reel Studio keeps clips in memory only: a reload starts over. Clips over 700 MB are not analysed for speech (treated as B-roll).
- Captions need the jsDelivr and Hugging Face downloads to be reachable the first time; the real Whisper path has not been run in CI (the e2e test uses a stand-in).

## Camera with teleprompter

`src/camera.js`. **Record with teleprompter** (Home tools, the Video editor's start page and tool row, Reel Studio) opens a camera with the script scrolling near the lens: tap the text to pause it, drag to move it. The camera stream goes straight into `MediaRecorder`; the camera is always asked for a landscape picture because portrait requests give sideways files on iPhone (WebKit bug 323550). Takes (up to 3 minutes each on iPhone, 10 elsewhere) stay on the device in `blobs` as `camtake:<id>` until an edit that uses them is saved. Test: serve `public/` on :8091, `node test/e2e-camera.cjs`.
