/* ---------- AI tools: one place for every AI tool (tab "AI", /#ai) ----------
   Pick a tool, then a photo: the editor opens on that tool (S.aiPick, read by A.edit in edit-ui.js).
   The editor's own tabs and shortcuts are unchanged; this screen only points into them.
   Cloud tools (Premium AI) keep the same credits, tester code and consent as inside the editor. */
Object.assign(ICON, {
  ai: '<path d="M12 3l1.8 4.6L18.5 9.5l-4.7 1.9L12 16l-1.8-4.6L5.5 9.5l4.7-1.9z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8zM5 15.5l.6 1.4 1.4.6-1.4.6L5 19.5l-.6-1.4L3 17.5l1.4-.6z"/>',
  sky: '<path d="M7 18a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 9.5a4.25 4.25 0 0 1 0 8.5z"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="8" y="8" width="8" height="8" rx="1.5"/>',
  up: '<rect x="3" y="11" width="10" height="10" rx="2"/><path d="M13 3h8v8M21 3l-9 9"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.5-2.2-.6-1.4.4-2.8 1.9-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15.5" cy="7.5" r="1.2"/>',
  face: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2M9 9.5h.01M15 9.5h.01"/>',
  old: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6M15.5 8.5h.01"/><path d="M14 4l-2 5 3 2-2 5"/>',
});
/* k: id · t: editor tab · f: what to scroll to in that tab · e: extra editor state · ai: cost key for cloud tools
   kind: 'cloud' (Premium AI), 'prem' (Premium, on the phone), 'free' (on the phone), 'go' (opens another part of the app) */
const AI_HUB = [
  { sec: 'cloud', h: 'Premium AI', sub: 'Cloud AI for edits a phone can’t do well. Each use asks you first and sends only that one photo, resized and with location removed.', tools: [
    { k: 'video', i: 'studio', n: 'AI video from words or a photo', d: 'Type a moment, or bring a trip photo to life: a 5-second moving clip to drop into your reel.', ai: 'video', go: 'aiVideo', isNew: true },
    { k: 'avatar', i: 'face', n: 'AI family avatars', d: 'Your family as 3D cartoon characters, a vintage travel poster of your trip, anime, storybook and more. Up to 4 photos in one picture.', ai: 'avatar', go: 'avatar', isNew: true },
    { k: 'enhance', i: 'wand', n: 'AI enhance', d: 'Redraws faces, eyes and fine detail. Best on old, blurry, noisy or low-light photos.', t: 'ai', f: '[data-act=aiRestore]', ai: 'restore' },
    { k: 'styles', i: 'palette', n: 'AI art styles', d: 'Anime, 3D cartoon, comic book, watercolour, fantasy, pixel art, oil portrait and Indian miniature, with the people kept in place.', t: 'ai', f: '[data-act=aiStyle]', ai: 'aistyle', chips: 'style' },
    { k: 'sky', i: 'sky', n: 'Sky swap', d: 'Turns a grey sky into a golden sunset, clear blue, starry night or your own words.', t: 'ai', f: '[data-act=aiSky]', ai: 'sky', chips: 'sky' },
    { k: 'newbg', i: 'bg', n: 'New background from words', d: 'Type “a sunset beach in Goa” and AI paints it in behind you.', t: 'bg', f: '#aiPrompt', ai: 'background' },
    { k: 'replace', i: 'erase', n: 'Remove or replace big objects', d: 'Strangers, cars, bins: brush over them to remove, or say what to put there.', t: 'remove', f: '#aiRepl', ai: 'remove' },
    { k: 'expand', i: 'expand', n: 'Expand with new scenery', d: 'Turns a tight shot into a wide one, or reshapes it for a post, by painting in matching scenery.', t: 'expand', f: '#aiExpPrompt', ai: 'expand' },
    { k: 'upscale', i: 'up', n: 'AI upscale 4×', d: 'Makes small photos (old phone pictures, screenshots) 4× bigger with new detail.', t: 'ai', f: '[data-act=aiUpscale]', ai: 'upscale' },
  ] },
  { sec: 'device', h: 'AI on your phone', sub: 'Runs in your browser. The photo never leaves your phone.', tools: [
    { k: 'auto', i: 'ai', n: 'One-tap enhance', d: 'Fixes light, white balance and colour, and protects skin tones.', t: 'auto', kind: 'free' },
    { k: 'cutout', i: 'bg', n: 'Cut-out and background blur', d: 'Finds the people or any object you tap, then blurs, recolours, swaps or removes what’s behind.', t: 'bg', kind: 'prem' },
    { k: 'erase', i: 'erase', n: 'Magic eraser', d: 'Brush over small objects, people in the background or blemishes to remove them.', t: 'remove', kind: 'prem' },
    { k: 'skin', i: 'face', n: 'Studio skin smoothing', d: 'Evens out blotches and bumps on skin only. Pores, hair and edges stay sharp.', t: 'portrait', e: { ptab: 'skin' }, kind: 'prem', isNew: true },
    { k: 'finish', i: 'ai', n: 'Face finishing', d: 'Clears spots, shine and dark circles, then adds light, blush and lip colour if you like.', t: 'portrait', e: { ptab: 'finish' }, kind: 'prem', isNew: true },
    { k: 'noise', i: 'wand', n: 'Noise cleanup', d: 'Takes the grain and colour specks out of night and indoor photos.', t: 'noise', kind: 'prem', isNew: true },
    { k: 'looks', i: 'palette', n: 'Colour looks for the whole album', d: 'Load a .cube look or match a photo you love, then use it on every photo.', t: 'looks', kind: 'prem', isNew: true },
    { k: 'lights', i: 'ai', n: 'Light behind people', d: 'Sun rays, bokeh, fog, sparkles and petals that stay behind the couple.', t: 'lights', kind: 'prem', isNew: true },
    { k: 'dress', i: 'erase', n: 'Dress and backdrop clean-up', d: 'Softens creases in clothes and evens out patchy walls and stages.', t: 'portrait', e: { ptab: 'fab' }, kind: 'prem', isNew: true },
    { k: 'soft', i: 'up', n: 'Sharpen soft photos', d: 'Measures the blur and undoes it. For slightly missed focus.', t: 'noise', f: '[data-act=pxDeb]', kind: 'prem', isNew: true },
    { k: 'face', i: 'face', n: 'Smile and eyes', d: 'Whitens teeth and brightens eyes for everyone in the photo.', t: 'portrait', e: { ptab: 'smile' }, kind: 'prem' },
    { k: 'looks', i: 'palette', n: 'Sketch and cartoon looks', d: 'Pencil sketch and cartoon free; colour pencil, oil paint and pop art with Premium.', t: 'art', kind: 'free', tag: 'Free + Premium' },
    { k: 'old', i: 'old', n: 'Old photo repair', d: 'For scanned prints: removes dust and scratches, fixes faded colour and grain.', t: 'restore', kind: 'prem' },
    { k: 'grow', i: 'expand', n: 'Expand on this device', d: 'Adds room around the edges when there’s sky, sea, sand or plain wall to grow.', t: 'expand', kind: 'prem' },
  ] },
  { sec: 'video', h: 'AI for reels and trips', sub: 'Also on your phone and free.', tools: [
    { k: 'captions', i: 'cc', n: 'Captions in 12 languages', d: 'Word-by-word captions in Hindi, Hinglish, Tamil, Telugu and more, with English subtitles.', go: 'studio', kind: 'go' },
    { k: 'vcutout', i: 'bg', n: 'Cut people out of videos', d: 'Put text behind a moving person, or blur, recolour or swap what’s behind them. In the Video editor, tap a clip, then Cutout.', go: 'vPlainOpen', kind: 'go', isNew: true },
    { k: 'cuts', i: 'cut', n: 'Cut pauses and “umm”s', d: 'Talking clips in, a tight reel out, with music cut on the beat.', go: 'studio', kind: 'go' },
    { k: 'best', i: 'album', n: 'Best shots and trip reel', d: 'Picks the best take of every moment, then builds an album and a 30–60s reel.', go: 'newTrip', kind: 'go' },
    { k: 'tpl', i: 'beat', n: 'Trend templates', d: 'This week’s reel formats, cut to the beat with your clips.', go: 'studio', kind: 'go' },
  ] },
];
const aiHubTool = k => AI_HUB.flatMap(s => s.tools.map(t => ({ ...t, kind: t.kind || s.sec }))).find(t => t.k === k);
function aiHubBadge(t) {
  if (t.k === 'video') return aivReady() ? `<em class="ahb c">Premium AI · ${aiCostLabel('video')}</em>` : '<em class="ahb c">Premium AI</em>';
  if (t.k === 'avatar') return avtReady() ? `<em class="ahb c">Premium AI · ${avtCostLabel()}</em>` : '<em class="ahb c">Premium AI</em>';
  if (t.kind === 'cloud') return aiReady() ? `<em class="ahb c">Premium AI · ${aiCostLabel(t.ai)}</em>` : '<em class="ahb c">Premium AI</em>';
  if (t.tag) return `<em class="ahb f">${t.tag}</em>`;
  if (t.kind === 'prem') return isPremium() ? '<em class="ahb f">Included</em>' : '<em class="ahb p">★ Premium</em>';
  return '<em class="ahb f">Free</em>';
}
function aiHubStatus() {
  if (aiReady()) return `<div class="ahst on"><span class="aii">${ico('ai')}</span><div><b>Premium AI is on</b><p class="small muted">${aiLeftLine()} Each edit asks before sending the photo.${acctOn() && !aiCode() ? ' <button class="btn ghost sm" data-act="account">Credits and history</button>' : ''}${aiCodeOff()}</p></div></div>`;
  const buy = payMode() && planOn('ai');
  return `<div class="ahst"><span class="aii">${ico('ai')}</span><div><b>${buy ? `Premium AI · ${price('ai')}/month` : S.cfg?.ai ? 'Premium AI' : `Premium AI · ${price('ai')}/month · coming soon`}</b>
    <p class="small muted">The cloud tools below need Premium AI${buy ? ', with monthly credits' : ''}. The phone tools work now${isPremium() ? '' : ', some with Premium'}.</p>
    ${buy ? '<button class="btn primary sm" data-act="plans">Get Premium AI</button>' : ''}
    ${S.cfg?.aiTest ? '<div class="row" style="margin-top:8px"><input type="text" id="aiCodeIn" placeholder="Tester code" style="flex:1"><button class="btn sm" data-act="aiCode">Use code</button></div>' : ''}${inviteNudge()}</div></div>`;
}
function aiHubCard(t) {
  const on = t.chips === 'style' ? (S.aiHubStyle || 'anime') : t.chips === 'sky' ? (S.aiHubSky || 'sunset') : null;
  const chips = t.chips && aiReady() ? `<div class="chips colchips ahc">${Object.entries(t.chips === 'style' ? AI_STYLE_NAMES : AI_SKY_NAMES).map(([k, n]) => `<button data-act="aiHubChip" data-c="${t.chips}" data-k="${k}" aria-pressed="${on === k}">${n}</button>`).join('')}</div>` : '';
  return `<div class="ahcard k-${t.kind}" data-tool="${t.k}"><button class="ahmain" data-act="aiUse" data-k="${t.k}"><span class="aii">${ico(t.i)}</span><span class="aht"><b>${t.n}</b>${t.isNew ? '<em class="ahb f">New</em>' : ''}${aiHubBadge(t)}</span><span class="small muted">${t.d}</span></button>${chips}</div>`;
}
function viewAiHub() {
  main.innerHTML = `<section class="band aihub"><div class="wrap">
    <p class="kicker"><i></i>AI tools</p>
    <h1 class="lh">Every AI tool, <span class="grad-t">in one place.</span></h1>
    <p class="muted">Pick a tool, then a photo. It opens in the editor on that tool, and you can use every other edit from there too.</p>
    ${aiHubStatus()}
    ${AI_HUB.map(s => `<h2 class="ahh">${s.h}</h2><p class="small muted ahs">${s.sub}</p><div class="ahgrid">${s.tools.map(t => aiHubCard({ ...t, kind: t.kind || s.sec })).join('')}</div>`).join('')}
    ${PRIV}
  </div></section>`;
}
A.aiHub = () => { closeSheet(); $('#dlg').hidden = true; S.project = null; S.aiPick = null; go('ai'); };
A.aiHubChip = d => { if (d.c === 'style') S.aiHubStyle = d.k; else S.aiHubSky = d.k; $$(`[data-act=aiHubChip][data-c="${d.c}"]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.k === d.k)); };
A.aiUse = d => {
  const t = aiHubTool(d.k); if (!t) return;
  if (t.go) return A[t.go]();
  if (t.kind === 'cloud' && !aiReady()) {
    if (payMode() && planOn('ai')) return A.plans();
    return toast(S.cfg?.aiTest ? 'Enter a tester code first, or try the phone version below' : 'Premium AI is coming soon. Try the phone version below.', 4000);
  }
  const e = { tool: t.t, ...t.e }; if (t.chips === 'style') e.aiStyle = S.aiHubStyle || 'anime'; if (t.chips === 'sky') e.aiSky = S.aiHubSky || 'sunset';
  S.aiPick = { e, f: t.f, at: Date.now() };
  S.project = null; A.photoEdit(); // a fresh photo set; picking one photo opens it straight in the editor
};
/* used by A.edit: the tool picked here, for the next photo opened from the set it started (10 minutes) */
function takeAiPick() { const p = S.aiPick; S.aiPick = null; return p && S.project?.kind === 'photos' && Date.now() - p.at < 600e3 ? p : null; }
function aiPickFocus(p) {
  if (!p) return;
  const box = (p.f && $(p.f)?.closest('.aibox')) || $('.tpanel'); if (!box) return;
  box.classList.add('ahfocus'); setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150); setTimeout(() => box.classList.remove('ahfocus'), 2600);
}
