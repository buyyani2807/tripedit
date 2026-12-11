# TripEdit

Turns a family trip's photos and videos into a curated album and a 30–60 second highlight reel, with an on-device photo editor and paid Premium plans.

- **App** (`src/` → `public/index.html`): one self-contained page. Import, picking, album, reel rendering and every Free/Premium edit run in the browser. Photos stay on the device.
- **Backend** (`functions/`, served by `worker/index.js`): Cloudflare Worker for Stripe payments and the Premium AI proxy. It stores purchase records only, never photos.

Without the backend (opened as a file, or as the claude.ai preview) the app runs in **test mode**: "Start Premium" unlocks for free on that device.

## Reel Studio (for creators)

Open from the home page or `/#studio`. Raw vlog clips in, a post-ready reel out, all in the browser (`src/vlog.js`, `src/vlog-ui.js`):

- **Auto-edit**: speech is found from the audio (adaptive voice activity), pauses are cut at the chosen pace, filler sounds ("umm", "uh") are cut using word timings, consecutive jump cuts alternate a 1.14× punch-in.
- **Smart B-roll**: every B-roll clip is scored for sharpness, exposure and motion; cutaways go over lines longer than ~3.5 s, preferring B-roll shot near the same time, with cut points snapped to the music's beat. A quick B-roll cold open is optional. With no talking clips it builds a beat-synced montage.
- **Captions**: Whisper (`onnx-community/whisper-{base,small}_timestamped`) runs on the device through transformers.js 4.3.2 (WebGPU, else WASM), loaded from jsDelivr with the model from Hugging Face the first time, after consent. 12 languages; Hinglish = Hindi speech written in Roman letters by an on-device transliterator. Optional English subtitle line (Whisper translate). Styles: pop (word-by-word highlight), bold (one word), clean (sentence box). Lines are editable; `.srt` export.
- **Sound**: the whole soundtrack is mixed offline (voice high-pass, presence, compression; music ducked under speech) and the renderer runs on the audio clock, so cuts stay in sync. Music: original on-device tracks (incl. "Desi groove"), the creator's own song with beat detection, or none (add a licensed trending sound inside Instagram/YouTube).
- **Hashtags per app**: Instagram up to 5 (its limit since Dec 2025), Facebook 4, YouTube 3 (with #shorts for Shorts), none for WhatsApp. They are picked from the place (words heard or typed, or clip GPS), the topic, the style, the festival or season when the clips were shot, and the caption language. The list lives in `functions/_lib/trends.js`, is built into the app, and is served at `GET /api/trends`. To change trends without a release, set a `TRENDS_JSON` variable on the Worker; it replaces any top-level key, e.g. `{"always":{"instagram":["#newtrend","#reelitfeelit"]}}`. Festival dates that move each year are listed through 2027 and need a yearly update.
- **Export presets**: Instagram Reels and YouTube Shorts (1080×1920, up to 3:00), WhatsApp Status (1:00), YouTube 16:9. Post caption and hashtags are drafted from the transcript.

Test: `test/make_clips.sh` makes clips, then serve `public/` on :8091 and run `node test/e2e-studio.cjs` (uses a stand-in for Whisper).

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
- **Menu languages**: `src/i18n.js` swaps on-screen English for the phrase list in `src/lang/<code>.json` (Hindi now), loaded only when chosen and kept on the phone. A missing phrase stays in English. The globe button in the header switches language; a phone set to Hindi starts in Hindi. To add a language, write `src/lang/<code>.json` and add it to `LANGS` in `src/i18n.js`. Mark text that must never be translated (brand, user content) with `data-noi18n`.

## Plans

| Plan | Price | Stripe price env var |
| --- | --- | --- |
| Premium monthly | $2.99/month | `PRICE_PREMIUM_MONTH` (recurring) |
| Premium yearly | $19.99/year | `PRICE_PREMIUM_YEAR` (recurring) |
| Premium, one trip | $4.99 once = 30 days | `PRICE_PREMIUM_TRIP` (one-time) |
| Premium AI | $5.99/month, 60 AI credits (restore uses 8, other edits 1) | `PRICE_PREMIUM_AI` (recurring) |

## Prototype site on GitHub Pages (no payments)

`docs/` holds the same built app. In GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/docs` → Save**. The site appears at `https://buyyani2807.github.io/tripedit/` within a minute or two and runs in test mode (Premium unlocks free, no backend).

## Deploy to Cloudflare (Worker with static assets)

`wrangler.toml` deploys a Worker: `public/` is served as static assets, and `/api/*` runs in `worker/index.js`, which routes to the handlers in `functions/`.

Website only (test mode, no payments):
1. Cloudflare → **Workers & Pages → Create → Import a repository**, pick this repo. Build command `npm run build`, deploy command `npx wrangler deploy`.
2. The site appears at `https://tripedit.<your-subdomain>.workers.dev`. Each push to `main` redeploys.

Payments (later):
3. In Stripe (test mode first), create the four prices above and copy their `price_...` ids.
4. Create a KV namespace (e.g. `tripedit-entitlements`), paste its id into `wrangler.toml` and uncomment the `ENTITLEMENTS` block.
5. In the Worker → **Settings → Variables and Secrets**, add as secrets:
   - `STRIPE_SECRET_KEY`: Stripe secret key
   - `TOKEN_SECRET`: a long random string (`openssl rand -hex 32`)
   - `STRIPE_WEBHOOK_SECRET`: from step 6
   - `PRICE_PREMIUM_MONTH`, `PRICE_PREMIUM_YEAR`, `PRICE_PREMIUM_TRIP`, `PRICE_PREMIUM_AI`
   - `COMFY_API_KEY`: Comfy API key starting `comfyui-` (platform.comfy.org → API keys, with credits added under Billing). Stability AI's image API moved to Comfy on Dec 10, 2026, and old Stability `sk-` keys no longer work for images. The older secret name `STABILITY_API_KEY` is still read if the Comfy key was put there. Without a key Premium AI answers "not switched on yet".
   - `AI_TEST_CODE` (optional): any private phrase. Anyone who types it in the AI tab can use Premium AI without a subscription and without credits, to try it before payments are live. Remove it at launch.
6. In Stripe → Developers → Webhooks, add `https://<your-domain>/api/webhook` with the events `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid` and `charge.refunded`. Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.
7. Enable the Stripe customer portal (Settings → Billing → Customer portal) so buyers can manage or cancel.
8. Optional: add a custom domain under the Worker's **Settings → Domains & Routes**.

## Premium AI (Stability AI)

`functions/api/ai/edit.js` maps each edit to one Stability AI v2beta call, sent to Comfy's Stability endpoint (`https://stability.comfy.org/v2beta/stable-image/...`; `api.stability.ai` answers 410 since Dec 10, 2026): remove → `edit/erase`, replace → `edit/inpaint`, new background → `edit/inpaint` with the on-device background mask, expand → `edit/outpaint`, restore → `upscale/conservative`, AI upscale → `upscale/fast`. Credits: restore 8, everything else 1.

On-device features (background, tap-to-select, expand) use MediaPipe models in `public/vendor/` (Apache 2.0), loaded only when the Background tool is first used.

### Daily spending cap and the owner's dashboard

Every AI call is checked against a daily spending cap before it reaches Stability AI. When today's estimated spend (India time) would pass the cap, the app gets a friendly "try again tomorrow" message (HTTP 429) and no credits are spent. Failed calls are refunded in the count.

- Storage: the `UsageMeter` Durable Object (SQLite, binding `USAGE`) in `functions/_lib/usage.js`. Cloudflare creates it on deploy from `wrangler.toml`. It stores counts only (day, edit type, credits, estimated dollars, Stripe customer id or "tester"). If it's missing or errors, AI keeps working and nothing is counted.
- Cap: set on the dashboard, else the `AI_DAILY_CAP_USD` Worker variable, else $5. $0 pauses all AI. Estimated prices per call are in `AI_PRICE_USD`.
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
| `POST /api/ai/edit` (form: token, op, image, mask?, prompt?) | Premium AI proxy; spends 1 credit |
| `GET /api/trends` | Hashtag data for Reel Studio (override with `TRENDS_JSON`) |
| `GET /api/admin/usage?days=30` | Owner only (`Authorization: Bearer ADMIN_TOKEN`): AI calls, credits, estimated spend |
| `POST /api/admin/cap` `{cap}` | Owner only: daily cap in dollars, `0` pauses AI, `null` back to default |

## Known gaps

- No accounts yet: Premium is tied to the browser that paid. Moving to a new device needs a "restore purchase by email" flow (next step).
- Rendering the reel takes as long as it plays; Chrome can't decode HEIC.
- Reel Studio keeps clips in memory only: a reload starts over. Clips over 700 MB are not analysed for speech (treated as B-roll).
- Captions need the jsDelivr and Hugging Face downloads to be reachable the first time; the real Whisper path has not been run in CI (the e2e test uses a stand-in).
