// Search-engine pages: writes public/<slug>.html (plain, fast pages for "trip reel maker", "photo dump maker"...),
// public/sitemap.xml and public/robots.txt. Run by build.sh; the output is committed like public/index.html.
// Cloudflare serves public/trip-reel-maker.html at /trip-reel-maker (the .html address redirects there).
// The app itself (/) stays the single-page app; these pages link into it.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SITE = 'https://mytripedit.com';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const UPDATED = '2026-12-18'; // change when page content changes (sitemap lastmod)
const IMAGE = SITE + '/og/tripedit-share-2.jpg';
// The home page in each menu language (see worker/seo.js and the hreflang links in src/head.html)
const LANGS = { hi: 'हिन्दी', ta: 'தமிழ்', te: 'తెలుగు', bn: 'বাংলা', mr: 'मराठी', kn: 'ಕನ್ನಡ' };

const PAGES = [
  {
    slug: 'trip-reel-maker',
    title: 'Trip Reel Maker: Trip Videos to a Reel in One Tap | TripEdit',
    desc: 'Make a 30 to 60 second travel reel from your trip’s photos and videos. TripEdit picks the best shots, cuts to the beat and adds music and captions. Free, on your phone.',
    h1: 'Trip reel maker: your whole trip in one reel, in one tap',
    lead: 'Back from Goa, Manali or a family wedding with 600 photos and 80 clips? Add them all to TripEdit. It picks the best moments, cuts them to the beat and gives you a vertical reel ready for Instagram Reels, YouTube Shorts and WhatsApp Status. No editing skills needed, and your gallery is never uploaded.',
    cta: [['Make my trip reel', '/'], ['Open Reel Studio', '/#studio']],
    sections: [
      ['How to make a trip reel', 'ol', [
        '<b>Open TripEdit</b> in Chrome or Safari on your phone or laptop. Nothing to install (you can add it to your home screen later).',
        '<b>Add the whole trip.</b> Pick every photo and video. TripEdit sorts them by day and place.',
        '<b>Tap “Create my highlights”.</b> It drops duplicates and blurry bursts and picks a balanced set across days, places and people.',
        '<b>Choose a look and a track</b>, preview the reel and swap any shot you don’t like.',
        '<b>Export the MP4</b> in 9:16 and post it to Reels, Shorts or Status.',
      ]],
      ['What your reel gets', 'ul', [
        'A 30 to 60 second vertical video (1080×1920) with a strong opener, every place on screen and a memorable close.',
        'Cuts that land on the beat, with transitions, zoom moves and slow motion where they fit.',
        'Original music made for TripEdit, including Desi styles with dhol, tabla and flute, or your own song with beat sync.',
        'Trend templates: beat drops, one shot per beat, POV, countdowns, festival packs (Diwali, Holi, Shaadi season, Garba and more) and college packs.',
        'Captions in Hindi, Hinglish, Tamil, Telugu and more for clips where you talk to the camera.',
        'Hashtags drafted for each app from the place, the festival and the language.',
      ]],
      ['For vloggers: Reel Studio', 'p', 'Drop raw vlog clips into Reel Studio. It cuts the pauses and the “umm”s, punches in on jump cuts, puts B-roll over long lines, writes captions and syncs music to the beat. Export presets for Instagram Reels, YouTube Shorts, WhatsApp Status and 16:9 YouTube.'],
    ],
    faq: [
      ['Is the trip reel maker free?', 'Yes. Making and exporting a highlight reel is free. Premium (₹99 a month or ₹49 for one trip in India; $3.99 a month or $4.99 a trip elsewhere) adds pro colour, more styles, retouch, object removal and other advanced edits.'],
      ['Do I need to install an app?', 'No. TripEdit runs in your browser on Android, iPhone, Windows and Mac. On Android you can tap Install app, and on iPhone you can add it to the home screen.'],
      ['Are my photos and videos uploaded?', 'No. Picking, editing and making the reel happen on your device. Location is stripped from exports.'],
      ['Can I use a trending Instagram song?', 'Instagram’s music can only be added inside Instagram. Export the reel without music (or with quiet music) and TripEdit shows you how to add the song there.'],
    ],
  },
  {
    slug: 'photo-dump-maker',
    title: 'Photo Dump Maker: Best Trip Photos as a Carousel | TripEdit',
    desc: 'Make an Instagram photo dump from your trip in minutes. TripEdit drops duplicates and blurry shots, picks the best ones and saves a 4:5 carousel or a quick-cut reel.',
    h1: 'Photo dump maker: the best of your trip, ready to post',
    lead: 'A photo dump should look effortless, but picking 10 good photos out of 500 takes forever. TripEdit does the picking for you, tells you why it chose each photo, and saves a carousel in Instagram’s 4:5 size or a quick-cut photo dump reel.',
    cta: [['Make my photo dump', '/'], ['See photo dump templates', '/#studio']],
    sections: [
      ['How to make a photo dump', 'ol', [
        '<b>Add every photo</b> from the trip, the weekend or the month.',
        '<b>Let TripEdit pick.</b> It keeps the sharpest of each burst, skips near-duplicates and covers every day, place and person. Each pick says why, like “Sharpest of 5 similar photos”.',
        '<b>Swap or lock</b> any photo, and restore anything it skipped.',
        '<b>Save as a carousel</b> (4:5 crops for Instagram) or as a photo dump reel with quick cuts and music.',
      ]],
      ['Photo dump styles', 'ul', [
        '<b>Photo dump</b>: every photo once, quick cuts, and it saves as a carousel too.',
        '<b>Film roll dump</b>: gold film colour, grain and a date stamp.',
        '<b>Month dump</b>: the month in pictures, with a title.',
        'Filters and one-tap enhance so the whole dump has one look.',
      ]],
      ['Private by design', 'p', 'Your photos are analysed and edited on your phone. Nothing is uploaded unless you choose a cloud AI edit, and location data is removed from what you export, so a carousel never gives away where you live.'],
    ],
    faq: [
      ['Is it free?', 'Yes. Smart picks, the carousel, the photo dump reel and basic edits are free.'],
      ['Does it work with iPhone photos?', 'Yes. Use Safari on iPhone to open HEIC photos. JPEG, PNG and phone videos work in Chrome, Edge and Safari.'],
      ['Are my originals changed?', 'Never. Every edit is applied to a copy when you export.'],
    ],
  },
  {
    slug: 'wedding-album-maker',
    title: 'Wedding Album and Highlight Film Maker from Your Photographer’s Photos | TripEdit',
    desc: 'Turn the thousands of photos and videos from a wedding, engagement, birthday or corporate event into a chapter-by-chapter album and a 1 to 5 minute highlight film. On your phone, free.',
    h1: 'Wedding album maker: the photographer shoots, you make the album and the film',
    lead: 'After a wedding the photographer hands over thousands of photos and hours of video, and the album and film often take months and cost a lot more. Add everything to TripEdit: it splits the photos into ceremonies (Haldi, Mehendi, Sangeet, the wedding, Reception), keeps the best candid moments and the couple in every chapter, and makes a highlight film, a teaser and a print-ready album. Everything happens on your phone.',
    cta: [['Make my wedding album', '/'], ['See a sample trip', '/']],
    sections: [
      ['How it works', 'ol', [
        '<b>Copy the photographer’s files</b> from the pen drive or Drive link to your phone or laptop, along with the family’s phone photos.',
        '<b>Open TripEdit, tap “Wedding album and film”</b> and add everything. Thousands of photos are fine.',
        '<b>Check the chapters.</b> Each ceremony becomes a chapter, split where the photos pause for a few hours. Names are guessed from the colours and the time of day, and any chapter can be renamed in one tap.',
        '<b>Tap “Create my highlights”.</b> Duplicates and burst shots are dropped and the best take of each moment is kept.',
        '<b>Export the film</b> and download the album as a print-ready PDF.',
      ]],
      ['What you get', 'ul', [
        'An album of the best 15% (up to 300 photos): candid moments first, a few posed group photos per ceremony instead of every stage photo, and detail shots of the decor, the mehendi and the jewellery.',
        'The couple (or the birthday star) in every chapter, found as the people in the most photos, or the people you star.',
        'A highlight film of 1, 2, 3 or 5 minutes with chapter titles, plus a 60 second teaser, a dance edit and a 30 second reel for Instagram.',
        'Original music made on your phone: romantic, Sufi, festive dhol, bhangra and more, or your own song.',
        'A wedding album style for printing: ivory pages, gold chapter pages, up to 100 pages at 30 × 30 cm, 300 DPI with bleed for any photo lab.',
        'Works for engagements, birthdays, corporate events, pujas, housewarmings and anniversaries too.',
      ]],
      ['Private by design', 'p', 'The photos and videos are analysed and edited on your device. Nothing is uploaded, faces are matched on the phone, and location data is removed from everything you export.'],
    ],
    faq: [
      ['Do I still need a photographer?', 'Yes, for taking the photos and videos. TripEdit makes the album and the film from what they shoot, so you don’t wait months or pay extra for the editing.'],
      ['How many photos can I add?', 'As many as your phone or laptop can store. A laptop is best for very large weddings with several thousand photos and long videos.'],
      ['Can I change what it picked?', 'Yes. Swap, lock or restore any photo, rename chapters, star the right people and reorder or trim shots in the film.'],
      ['Is it free?', 'Yes. Making the album, the film and the print PDF is free.'],
    ],
  },
  {
    slug: 'indian-language-captions',
    title: 'Auto Captions in Hindi, Hinglish, Tamil & Telugu | TripEdit',
    desc: 'Add auto captions to your reels in Hindi, Hinglish, Tamil, Telugu, Bengali, Marathi, Kannada and more. Written on your phone; your voice is never uploaded.',
    h1: 'Auto captions for reels in Hindi, Hinglish and 10 more languages',
    lead: 'Most viewers watch reels on mute. TripEdit’s Reel Studio listens to your clips and writes captions in the language you speak, word by word and in sync, right on your phone.',
    cta: [['Add captions to my reel', '/#studio']],
    sections: [
      ['Caption languages', 'ul', [
        'Hindi (हिन्दी) and Hinglish: Hindi speech written in Roman letters, the way you’d type it in a chat',
        'Tamil (தமிழ்), Telugu (తెలుగు), Kannada (ಕನ್ನಡ), Malayalam (മലയാളം)',
        'Bengali (বাংলা), Marathi (मराठी), Gujarati (ગુજરાતી), Punjabi (ਪੰਜਾਬੀ), Urdu (اردو)',
        'English, plus an optional English subtitle line under any language',
      ]],
      ['How it works', 'ol', [
        'Open <b>Reel Studio</b> and add the clips where you talk to the camera.',
        'Pick the caption language and a style: <b>pop</b> (word-by-word highlight), <b>bold</b> (one word at a time) or <b>clean</b> (a sentence box).',
        'The first time, TripEdit downloads a speech model (about 100 MB for Fast, 300 MB for Accurate). After that it works offline.',
        'Fix any word by tapping its line, then export the reel or a .srt subtitle file.',
      ]],
      ['The whole app in your language', 'p', 'TripEdit’s menus are also in Hindi, Tamil, Telugu, Bengali, Marathi and Kannada. A phone set to one of these languages opens TripEdit in it, and the globe button switches any time.'],
    ],
    faq: [
      ['Is my voice uploaded to a server?', 'No. The speech model runs on your phone. Your clips and voice never leave the device.'],
      ['Does it work on any phone?', 'It works best on a recent phone with Chrome or Safari. Older phones can use the Fast model.'],
      ['Are captions free?', 'Yes. Captions in Reel Studio are free.'],
    ],
  },
  {
    slug: 'creators',
    title: 'TripEdit for Creators: Free Reel Templates, Hinglish Captions & Invite Rewards',
    desc: 'Post more travel and family reels in less time. Free trend templates, meme and Hinglish text, auto captions in Indian languages, and free AI edits for every follower who joins with your link.',
    h1: 'TripEdit for creators: post a reel a day without editing all night',
    lead: 'Travel, family, food and college creators use TripEdit to turn raw clips into ready-to-post Reels, Shorts and Status in minutes. It is free, it runs on your phone, and every follower who joins with your link earns you free AI edits.',
    cta: [['Make a reel now', '/'], ['Get my invite link', '/#invite']],
    sections: [
      ['What you get, free', 'ul', [
        '<b>1-tap trend reels:</b> pick photos or clips and get this week’s trend format, cut on the beat, in seconds.',
        '<b>Templates that change every Monday:</b> beat drops, POV, countdowns, photo dumps, festival packs (Diwali, Holi, Shaadi season, Garba) and college packs.',
        '<b>Memes and Hinglish:</b> “Nobody: / Me:”, “Mummy calling vs me” chat bubbles, “Kya scene hai”, “Rating my trip” and “Tell me you’re Indian without telling me”, with meme text and chat-bubble styles you can edit.',
        '<b>Auto captions in Hindi, Hinglish, Tamil, Telugu and 8 more languages</b>, written on your phone.',
        '<b>Reel Studio:</b> cuts pauses and “umm”s, punches in on jump cuts, adds B-roll, music on the beat and pro tools like curves, keyframes and green screen.',
        '<b>Royalty-free music</b> made for TripEdit, so your reels are never muted for copyright.',
      ]],
      ['A 7-day posting plan', 'ol', [
        '<b>Monday:</b> open TripEdit, tap “1-tap trend reel” and post this week’s top trend.',
        '<b>Tuesday:</b> a “Nobody: / Me:” or “Mummy calling vs me” meme reel from your last outing.',
        '<b>Wednesday:</b> a photo dump carousel (up to 20 photos in 4:5) plus the quick-cut reel version for Stories.',
        '<b>Thursday:</b> a talking vlog in Reel Studio with captions in your language.',
        '<b>Friday:</b> “Rating my trip”: views, food, budget, sleep, one score per shot.',
        '<b>Saturday:</b> a split-screen reel with a live map on one half, or a trip map intro.',
        '<b>Sunday:</b> an “On this day” throwback or a Friends trip recap for your group.',
      ]],
      ['Grow with your invite link', 'ul', [
        'Open <a href="/#invite">mytripedit.com/#invite</a> to get your personal link and 6-letter code. No sign-up needed.',
        'Put the link in your bio or say the code in your reel. Each follower who joins and makes their first reel, album or collage gets <b>3 free AI edits</b>, and you get <b>5</b> (up to 10 friends a month).',
        'AI edits remove objects, change backgrounds, restore old photos and turn photos into art styles.',
      ]],
      ['Captions and hashtags that work', 'ul', [
        'Hook in the first second: “POV: you finally made the Goa plan happen”, “kya scene hai Manali 🔥”, “rating my Jaipur trip”.',
        'Keep 3 to 5 hashtags: one place, one format, one mood (for example #goa #photodump #hinglish). TripEdit drafts them for each app.',
        'Ask a question at the end (“Which one would you pick?”) to get comments.',
        'Free exports carry a small “Made with TripEdit” tag. Premium can turn it off.',
      ]],
    ],
    faq: [
      ['Is TripEdit free for creators?', 'Yes. Reels, templates, captions, photo dumps and albums are free. Premium (₹99 a month in India, $3.99 elsewhere) adds pro colour and looks and removes the tag. Cloud AI edits use credits, and invite rewards give you free ones.'],
      ['Can I use trending Instagram audio?', 'Add trending audio inside Instagram after you upload. Export your reel from TripEdit with quiet or no music, and the cuts still land on the beat.'],
      ['Are my clips uploaded?', 'No. Editing happens on your phone. Only an AI edit you choose sends that one photo, and it asks first.'],
      ['How do I track my invites?', 'The invite card on the Share screen, or mytripedit.com/#invite, shows how many friends joined and your free credits.'],
    ],
  },
];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = s => s.replace(/<[^>]+>/g, '');

const CSS = `@font-face{font-family:Inter;src:url(/fonts/inter-latin-wght-normal.woff2) format("woff2");font-weight:100 900;font-display:swap}
@font-face{font-family:"Plus Jakarta Sans";src:url(/fonts/plus-jakarta-sans-latin-wght-normal.woff2) format("woff2");font-weight:200 800;font-display:swap}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:#0b0c12;color:#e9eaf2;font:16px/1.65 Inter,system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans",sans-serif}
a{color:#ffb03a}main,header,footer{max-width:760px;margin:0 auto;padding:0 20px}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:16px;padding-bottom:8px}
.brand{display:flex;align-items:center;gap:10px;color:#fff;text-decoration:none;font:800 20px "Plus Jakarta Sans",Inter,sans-serif}.brand img{width:32px;height:32px;border-radius:8px}
h1,h2{font-family:"Plus Jakarta Sans",Inter,sans-serif;line-height:1.2;color:#fff}h1{font-size:clamp(28px,6vw,42px);margin:28px 0 14px}h2{font-size:22px;margin:36px 0 10px}
.lead{font-size:18px;color:#c9cbd8}.btn{display:inline-block;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700;color:#fff;border:1px solid #2a2d3d;margin:6px 8px 6px 0}
.btn.primary{background:linear-gradient(135deg,#ffb03a,#ff4f7b 55%,#a35bff);border:0;color:#fff}.sm{padding:8px 14px;margin:0;font-size:14px}
li{margin:6px 0}b{color:#fff}details{border-top:1px solid #1e2030;padding:12px 0}summary{cursor:pointer;font-weight:700;color:#fff}
footer{border-top:1px solid #1e2030;margin-top:48px;padding-top:20px;padding-bottom:40px;color:#8c8fa3;font-size:14px}footer nav{display:flex;flex-wrap:wrap;gap:8px 18px;margin-bottom:10px}footer a{color:#b9bccb}`;

function page(P) {
  const url = `${SITE}/${P.slug}`;
  const ld = {
    '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebPage', '@id': url, url, name: P.title, description: P.desc, inLanguage: 'en', isPartOf: { '@id': SITE + '/#website' }, about: { '@id': SITE + '/#app' }, primaryImageOfPage: IMAGE, dateModified: UPDATED },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'TripEdit', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: P.h1.split(':')[0], item: url }] },
      { '@type': 'FAQPage', mainEntity: P.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ],
  };
  const section = ([h, kind, body]) => `<h2>${h}</h2>\n` + (kind === 'p' ? `<p>${body}</p>` : `<${kind}>\n${body.map(li => `<li>${li}</li>`).join('\n')}\n</${kind}>`);
  const others = PAGES.filter(o => o !== P);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(P.title)}</title>
<meta name="description" content="${esc(P.desc)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="theme-color" content="#0b0c12">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="TripEdit">
<meta property="og:locale" content="en_IN">
<meta property="og:title" content="${esc(P.title)}">
<meta property="og:description" content="${esc(P.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${IMAGE}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="TripEdit logo with the line: your trip's photos and clips, turned into albums and reels in one tap">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(P.title)}">
<meta name="twitter:description" content="${esc(P.desc)}">
<meta name="twitter:image" content="${IMAGE}">
<link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>${CSS}</style>
</head>
<body>
<header><a class="brand" href="/"><img src="/icons/icon-192.png" alt="" width="32" height="32">TripEdit</a><a class="btn primary sm" href="${P.cta[0][1]}">Open TripEdit</a></header>
<main>
<h1>${P.h1}</h1>
<p class="lead">${P.lead}</p>
<p>${P.cta.map(([t, h], i) => `<a class="btn${i ? '' : ' primary'}" href="${h}">${t}</a>`).join('')}</p>
${P.sections.map(section).join('\n')}
<h2>Questions</h2>
${P.faq.map(([q, a]) => `<details open><summary>${q}</summary><p>${a}</p></details>`).join('\n')}
<p>${P.cta.map(([t, h], i) => `<a class="btn${i ? '' : ' primary'}" href="${h}">${t}</a>`).join('')}</p>
</main>
<footer>
<nav aria-label="Guides"><a href="/">TripEdit home</a>${others.map(o => `<a href="/${o.slug}">${o.h1.split(':')[0]}</a>`).join('')}</nav>
<nav aria-label="Help"><a href="/contact">Contact us</a><a href="/#feedback">Send feedback</a></nav>
<nav aria-label="Languages">${Object.entries(LANGS).map(([k, n]) => `<a href="/?lang=${k}" hreflang="${k}" lang="${k}">${n}</a>`).join('')}</nav>
<p>TripEdit turns trip photos and videos into albums and reels, on your phone.</p>
</footer>
</body>
</html>
`;
}

for (const P of PAGES) writeFileSync(join(OUT, P.slug + '.html'), page(P));

// Contact page: email, Instagram (when set) and a short form that goes to /api/feedback (the owner sees it on /admin and by email).
const CONTACT_EMAIL = 'hello@mytripedit.com';
const INSTAGRAM = ''; // the handle without @, e.g. 'mytripedit'. Empty = not shown.
function contactPage() {
  const url = `${SITE}/contact`, title = 'Contact TripEdit: Help, Feedback and Partnerships', desc = 'Questions about TripEdit, an idea, or something not working? Write to us at ' + CONTACT_EMAIL + ' or send a message here. We usually reply within a day or two.';
  const faq = [
    ['I paid but Premium isn’t showing', 'Open TripEdit on the same phone and browser you paid on, or sign in with the same Google account or email. Still missing? Write to us with the email or UPI/card receipt and we will fix it.'],
    ['Do you see my photos and videos?', 'No. TripEdit edits on your phone, so your trip never reaches us. The only exception is a Premium AI edit, which asks first and sends just that one photo, without location. Sending us feedback never includes photos.'],
    ['How do I delete my data?', 'Delete a trip or project in the app and its files and edits are removed from your device. To delete a sign-in account and its credit history, email us from that address.'],
    ['Can we work together?', 'Creators, wedding photographers, travel companies and press are welcome. Choose “Partnership or press” below and tell us a little about you.'],
  ];
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'ContactPage', '@id': url, url, name: title, description: desc, inLanguage: 'en', isPartOf: { '@id': SITE + '/#website' }, dateModified: UPDATED },
    { '@type': 'Organization', '@id': SITE + '/#org', name: 'TripEdit', url: SITE + '/', logo: SITE + '/icons/icon-512.png', email: CONTACT_EMAIL, ...(INSTAGRAM ? { sameAs: ['https://www.instagram.com/' + INSTAGRAM + '/'] } : {}),
      contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: CONTACT_EMAIL, availableLanguage: ['English', 'Hindi'] } },
    { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ] };
  const css = CSS + `
.ways{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:22px 0}.way{display:block;padding:16px 18px;border:1px solid #23263a;border-radius:16px;background:#12141d;text-decoration:none;color:#c9cbd8}.way b{display:block;font-size:17px}.way span{font-size:14px}
form{display:grid;gap:12px;padding:20px;border:1px solid #23263a;border-radius:18px;background:#12141d}label{font-weight:700;color:#fff;font-size:14px}label small{font-weight:400;color:#8c8fa3}
input,select,textarea{width:100%;font:inherit;color:#e9eaf2;background:#0b0c12;border:1px solid #2a2d3d;border-radius:12px;padding:11px 12px}textarea{min-height:130px;resize:vertical}input:focus,select:focus,textarea:focus{outline:2px solid #ff4f7b;outline-offset:1px}
button.btn{font:inherit;font-weight:700;cursor:pointer;justify-self:start}.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}#msg{margin:0;min-height:1.5em}#msg.ok{color:#2fe0c2}#msg.err{color:#ff8fae}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow">
<meta name="theme-color" content="#0b0c12">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="TripEdit">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${IMAGE}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>${css}</style>
</head>
<body>
<header><a class="brand" href="/"><img src="/icons/icon-192.png" alt="" width="32" height="32">TripEdit</a><a class="btn primary sm" href="/">Open TripEdit</a></header>
<main>
<h1>Contact us</h1>
<p class="lead">A question, an idea, or something not working? We’d love to hear from you. A real person reads every message, and we usually reply within a day or two.</p>
<div class="ways">
<a class="way" href="mailto:${CONTACT_EMAIL}"><b>Email</b><span>${CONTACT_EMAIL}</span></a>
${INSTAGRAM ? `<a class="way" href="https://www.instagram.com/${INSTAGRAM}/" rel="noopener"><b>Instagram</b><span>@${INSTAGRAM}</span></a>\n` : ''}<a class="way" href="/#feedback"><b>Quick feedback</b><span>Rate TripEdit in the app in 10 seconds</span></a>
</div>
<h2>Send us a message</h2>
<form id="cf" novalidate>
<label for="ck">What is it about?</label>
<select id="ck" name="kind"><option value="contact">A question</option><option value="idea">An idea or feature request</option><option value="bug">Something isn’t working</option><option value="other">Partnership or press</option></select>
<label for="ct">Your message</label>
<textarea id="ct" name="text" maxlength="2000" required placeholder="Tell us what you need. If something broke, say which phone and browser you use and what you were doing."></textarea>
<label for="ce">Your email <small>(so we can reply)</small></label>
<input id="ce" name="email" type="email" inputmode="email" autocomplete="email" maxlength="120" placeholder="you@example.com">
<div class="hp" aria-hidden="true"><label for="cw">Leave this empty</label><input id="cw" name="website" tabindex="-1" autocomplete="off"></div>
<button class="btn primary" type="submit" id="cs">Send message</button>
<p id="msg" role="status"></p>
</form>
<p style="font-size:14px;color:#8c8fa3">We only use your email to reply. Messages never include your photos or videos.</p>
<h2>Quick answers</h2>
${faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('\n')}
</main>
<footer>
<nav aria-label="Guides"><a href="/">TripEdit home</a>${PAGES.map(o => `<a href="/${o.slug}">${o.h1.split(':')[0]}</a>`).join('')}</nav>
<p>TripEdit turns trip photos and videos into albums and reels, on your phone.</p>
</footer>
<script>
(function () {
  var f = document.getElementById('cf'), m = document.getElementById('msg'), b = document.getElementById('cs');
  function say(t, ok) { m.textContent = t; m.className = ok ? 'ok' : 'err'; }
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = f.text.value.trim(), email = f.email.value.trim();
    if (text.length < 2) { say('Please write your message first.'); f.text.focus(); return; }
    if (email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(email)) { say('That email doesn’t look right.'); f.email.focus(); return; }
    b.disabled = true; b.textContent = 'Sending…'; say('', true);
    fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: f.kind.value, text: text, email: email, website: f.website.value, page: 'contact', phone: matchMedia('(pointer:coarse)').matches }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Server error'); }); })
      .then(function () { f.reset(); say(email ? 'Thank you! We got your message and will reply to ' + email + '.' : 'Thank you! We got your message. Add your email next time if you’d like a reply.', true); })
      .catch(function (er) { say((er.message || 'Couldn’t send.') + ' You can also email ${CONTACT_EMAIL}.'); })
      .then(function () { b.disabled = false; b.textContent = 'Send message'; });
  });
})();
</script>
</body>
</html>
`;
}
writeFileSync(join(OUT, 'contact.html'), contactPage());

// Sitemap: the home page in each language (with hreflang alternates) and the guide pages.
const alts = '\n' + [['en', SITE + '/'], ...Object.keys(LANGS).map(k => [k, `${SITE}/?lang=${k}`]), ['x-default', SITE + '/']]
  .map(([l, h]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${esc(h)}"/>`).join('\n');
const urls = [[SITE + '/', '1.0', alts], ...Object.keys(LANGS).map(k => [`${SITE}/?lang=${k}`, '0.8', alts]), ...PAGES.map(P => [`${SITE}/${P.slug}`, '0.7', '']), [`${SITE}/contact`, '0.4', '']];
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.map(([loc, pr, x]) => `  <url>\n    <loc>${esc(loc)}</loc>\n    <lastmod>${UPDATED}</lastmod>\n    <priority>${pr}</priority>${x}\n  </url>`).join('\n')}
</urlset>
`);

writeFileSync(join(OUT, 'robots.txt'), `# TripEdit: https://mytripedit.com
User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin

Sitemap: ${SITE}/sitemap.xml
`);
console.log(`seo: ${PAGES.length} pages + contact, sitemap.xml (${urls.length} URLs), robots.txt`);
