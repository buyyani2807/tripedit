// Search engines: the site's canonical address, and the home page in each menu language.
// Google indexes one URL per language, so https://mytripedit.com/?lang=hi is the Hindi home page: the Worker gives it a Hindi
// <title>, description, <html lang> and canonical, and the app opens in Hindi (src/i18n.js reads ?lang=).
// The <link rel="alternate" hreflang> list in src/head.html and public/sitemap.xml must name the same languages.
export const SITE = 'https://mytripedit.com';

export const HOME_LANGS = {
  hi: {
    locale: 'hi_IN',
    title: 'TripEdit: ट्रिप की फ़ोटो और वीडियो से रील और एल्बम बनाएं',
    desc: 'अपनी ट्रिप की फ़ोटो और वीडियो से एक टैप में एल्बम और पोस्ट करने लायक रील बनाएं। हिंदी समेत भारतीय भाषाओं में कैप्शन, फ़ोटो डंप और AI एडिटिंग। फ़ोटो आपके फ़ोन पर ही रहती हैं।',
  },
  ta: {
    locale: 'ta_IN',
    title: 'TripEdit: பயணப் புகைப்படங்கள், வீடியோக்களில் இருந்து ரீல் மற்றும் ஆல்பம்',
    desc: 'உங்கள் பயணப் புகைப்படங்கள், வீடியோக்களை ஒரே தட்டலில் ஆல்பமாகவும் பதிவிடத் தயாரான ரீலாகவும் மாற்றுங்கள். தமிழ் உட்பட இந்திய மொழிகளில் கேப்ஷன்கள், போட்டோ டம்ப், AI எடிட்டிங். புகைப்படங்கள் உங்கள் போனிலேயே இருக்கும்.',
  },
  te: {
    locale: 'te_IN',
    title: 'TripEdit: ట్రిప్ ఫోటోలు, వీడియోలతో రీల్స్ మరియు ఆల్బమ్‌లు',
    desc: 'మీ ట్రిప్ ఫోటోలు, వీడియోలను ఒక్క ట్యాప్‌తో ఆల్బమ్‌గా, పోస్ట్ చేయడానికి సిద్ధమైన రీల్‌గా మార్చండి. తెలుగు సహా భారతీయ భాషల్లో క్యాప్షన్లు, ఫోటో డంప్, AI ఎడిటింగ్. ఫోటోలు మీ ఫోన్‌లోనే ఉంటాయి.',
  },
  bn: {
    locale: 'bn_IN',
    title: 'TripEdit: ট্রিপের ছবি ও ভিডিও থেকে রিল আর অ্যালবাম',
    desc: 'এক ট্যাপে আপনার ট্রিপের ছবি ও ভিডিও থেকে অ্যালবাম আর পোস্ট করার মতো রিল বানান। বাংলা সহ ভারতীয় ভাষায় ক্যাপশন, ফটো ডাম্প, AI এডিটিং। ছবি আপনার ফোনেই থাকে।',
  },
  mr: {
    locale: 'mr_IN',
    title: 'TripEdit: ट्रिपच्या फोटो आणि व्हिडिओंपासून रील आणि अल्बम',
    desc: 'एका टॅपमध्ये तुमच्या ट्रिपच्या फोटो आणि व्हिडिओंपासून अल्बम आणि पोस्ट करण्यासाठी तयार रील बनवा. मराठीसह भारतीय भाषांमध्ये कॅप्शन, फोटो डंप, AI एडिटिंग. फोटो तुमच्या फोनवरच राहतात.',
  },
  kn: {
    locale: 'kn_IN',
    title: 'TripEdit: ಟ್ರಿಪ್ ಫೋಟೋ ಮತ್ತು ವಿಡಿಯೋಗಳಿಂದ ರೀಲ್ ಮತ್ತು ಆಲ್ಬಮ್',
    desc: 'ಒಂದೇ ಟ್ಯಾಪ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಟ್ರಿಪ್‌ನ ಫೋಟೋ ಮತ್ತು ವಿಡಿಯೋಗಳಿಂದ ಆಲ್ಬಮ್ ಮತ್ತು ಪೋಸ್ಟ್ ಮಾಡಲು ಸಿದ್ಧವಾದ ರೀಲ್ ಮಾಡಿ. ಕನ್ನಡ ಸೇರಿದಂತೆ ಭಾರತೀಯ ಭಾಷೆಗಳಲ್ಲಿ ಕ್ಯಾಪ್ಷನ್, ಫೋಟೋ ಡಂಪ್, AI ಎಡಿಟಿಂಗ್. ಫೋಟೋಗಳು ನಿಮ್ಮ ಫೋನ್‌ನಲ್ಲೇ ಇರುತ್ತವೆ.',
  },
};

/* The home page's language from ?lang=, or null for English (the default page at /). */
export function homeLang(url) {
  const l = url.searchParams.get('lang');
  return l && Object.prototype.hasOwnProperty.call(HOME_LANGS, l) ? l : null;
}

/* HTMLRewriter handlers that turn the English home page's head into the given language's. */
export function localizeHome(rw, lang) {
  const L = HOME_LANGS[lang], url = SITE + '/?lang=' + lang, set = v => ({ element(el) { el.setAttribute('content', v); } });
  return rw
    .on('html', { element(el) { el.setAttribute('lang', lang); } })
    .on('title', { element(el) { el.setInnerContent(L.title); } })
    .on('meta[name="description"]', set(L.desc))
    .on('meta[property="og:title"]', set(L.title)).on('meta[name="twitter:title"]', set(L.title))
    .on('meta[property="og:description"]', set(L.desc)).on('meta[name="twitter:description"]', set(L.desc))
    .on('meta[property="og:locale"]', set(L.locale))
    .on('meta[property="og:url"]', set(url))
    .on('link[rel="canonical"]', { element(el) { el.setAttribute('href', url); } });
}

/* The same change as localizeHome, on the small tags-only page that link-preview crawlers get (see previewPage). */
export function localizeTags(html, lang) {
  const L = HOME_LANGS[lang], url = SITE + '/?lang=' + lang, a = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const meta = (attr, name, v) => s => s.replace(new RegExp(`(<meta[^>]+${attr}="${name}"[^>]+content=")[^"]*`, 'i'), '$1' + a(v));
  return [meta('name', 'description', L.desc), meta('property', 'og:title', L.title), meta('name', 'twitter:title', L.title), meta('property', 'og:description', L.desc),
    meta('name', 'twitter:description', L.desc), meta('property', 'og:locale', L.locale), meta('property', 'og:url', url)]
    .reduce((s, f) => f(s), html)
    .replace(/<title>[^<]*<\/title>/i, `<title>${a(L.title)}</title>`).replace(/(<link[^>]+rel="canonical"[^>]+href=")[^"]*/i, '$1' + url)
    .replace(/<html lang="[^"]*"/i, `<html lang="${lang}"`);
}
