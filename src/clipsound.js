/* ---------- a clip's own sound, read without the picture ----------
   Safari's decodeAudioData often refuses an iPhone .mov (QuickTime's way of describing the sound, or the extra spatial sound
   track of newer iPhones), and handing it a whole 4K clip needs hundreds of MB. The clip's sound was then left out of the
   export without a word (Jan 2027). So find the AAC track in the file's index, read only its bytes, and hand the browser a
   plain small audio file. Files that aren't MP4/MOV, or have no AAC, are decoded whole as before. */
async function aacTrack(file) {
  const rd = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
  const cc = (b, i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]), u32 = (b, i) => ((b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0), u64 = (b, i) => u32(b, i) * 2 ** 32 + u32(b, i + 4);
  let moov = null, off = 0;
  for (let k = 0; k < 64 && off + 8 <= file.size; k++) {
    const h = await rd(off, off + 16); let len = u32(h, 0); const head = len === 1 ? 16 : 8; if (k === 0 && !['ftyp', 'wide', 'moov', 'mdat', 'free', 'skip'].includes(cc(h, 4))) return null;
    if (len === 1) len = u64(h, 8); else if (len === 0) len = file.size - off; if (len < 8) break;
    if (cc(h, 4) === 'moov') { if (len > 40e6) return null; moov = await rd(off + head, off + len); break; } off += len;
  }
  if (!moov) return null;
  const kids = b => { const o = {}; for (let i = 0; i + 8 <= b.length;) { const n = u32(b, i) || b.length - i; if (n < 8) break; (o[cc(b, i + 4)] = o[cc(b, i + 4)] || []).push(b.subarray(i + 8, Math.min(b.length, i + n))); i += n; } return o; };
  const at = (b, ...path) => path.reduce((x, k) => x && kids(x)[k]?.[0], b), top = kids(moov); if (top.mvex) return null; // a file in fragments keeps its index elsewhere
  const mv = top.mvhd?.[0], mts = mv ? u32(mv, mv[0] === 1 ? 20 : 12) : 1000; let sound = false; const found = [];
  for (const tr of top.trak || []) {
    const md = at(tr, 'mdia'), hd = at(md, 'hdlr'), st = at(md, 'minf', 'stbl'); if (!hd || cc(hd, 8) !== 'soun' || !st) continue; sound = true;
    const K = kids(st), sd = K.stsd?.[0]; if (!sd || cc(sd, 12) !== 'mp4a') continue;
    let e = -1; for (let i = 16; i + 8 < sd.length; i++) if (sd[i] === 101 && cc(sd, i) === 'esds') { e = i; break; } if (e < 0) continue;
    const mh = at(md, 'mdhd'), ts = u32(mh, mh[0] === 1 ? 20 : 12), rate0 = u32(sd, 8 + 32) >>> 16, chs = (sd[8 + 24] << 8 | sd[8 + 25]) || 2;
    found.push({ K, ts, asc: aacConfig(sd.slice(e + 8, e - 4 + u32(sd, e - 4)), rate0 || ts, chs), el: at(tr, 'edts', 'elst'), on: (at(tr, 'tkhd')?.[3] ?? 1) & 1 });
  }
  if (!found.length) return { sound, track: null };
  const { K, ts, asc, el } = found.find(f => f.on) || found[0];
  // how long each sample is, how big, and where it lies
  const sz = K.stsz[0], fix = u32(sz, 4), n = u32(sz, 8), stts = K.stts[0], stsc = K.stsc[0], co = K.stco?.[0] || K.co64[0], big = !K.stco, chunks = u32(co, 4); if (!n) return { sound: false, track: null };
  const size = i => fix || u32(sz, 12 + i * 4), durs = new Uint32Array(n); { let i = 0; for (let k = 0, m = u32(stts, 4); k < m; k++) { const c = u32(stts, 8 + k * 8), d = u32(stts, 12 + k * 8); for (let j = 0; j < c && i < n; j++) durs[i++] = d; } }
  const runs = []; { let i = 0, r = 0; const rn = u32(stsc, 4); for (let c = 1; c <= chunks && i < n; c++) { while (r + 1 < rn && u32(stsc, 8 + (r + 1) * 12) <= c) r++; const per = u32(stsc, 12 + r * 12), m = Math.min(per, n - i); let len = 0; for (let j = 0; j < m; j++) len += size(i + j); runs.push([big ? u64(co, 8 + (c - 1) * 8) : u32(co, 8 + (c - 1) * 4), len, i, m]); i += m; } }
  const pkts = new Array(n); for (let k = 0; k < runs.length; k += 16) await Promise.all(runs.slice(k, k + 16).map(async ([o, len, i, m]) => { const b = await rd(o, o + len); if (b.length < len) throw new Error('the file is cut short'); let p = 0; for (let j = 0; j < m; j++) { const s = size(i + j); pkts[i + j] = b.subarray(p, p + s); p += s; } }));
  // the edit list: silence before the sound starts, and samples at the start that aren't meant to be heard
  let lead = 0, skip = 0; if (el) { const v1 = el[0] === 1, w = v1 ? 20 : 12; for (let k = 0, m = u32(el, 4); k < m; k++) { const p = 8 + k * w, d = v1 ? u64(el, p) : u32(el, p), hi = v1 ? u32(el, p + 8) : u32(el, p + 4); if (hi === 0xffffffff) { lead += d / mts; continue; } skip = (v1 ? u64(el, p + 8) : hi) / ts; break; } }
  return { sound: true, track: { ts, asc, pkts, durs, lead, skip, secs: durs.reduce((a, b) => a + b, 0) / ts } };
}
const ascInfo = a => { const R = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000], i = (a[0] & 7) << 1 | a[1] >> 7; return { obj: a[0] >> 3, i, rate: R[i] || 48000, ch: a[1] >> 3 & 15 }; };
/* the same AAC in a small .m4a, or as a bare .aac stream */
async function aacToM4a(T) {
  const M = await loadMuxer(), { rate, ch } = ascInfo(T.asc), target = new M.ArrayBufferTarget(), mux = new M.Muxer({ target, fastStart: 'in-memory', audio: { codec: 'aac', sampleRate: rate, numberOfChannels: ch || 2 } }); let t = 0;
  T.pkts.forEach((p, i) => { const d = T.durs[i]; mux.addAudioChunkRaw(p, 'key', Math.round(t / T.ts * 1e6), Math.round(d / T.ts * 1e6), i ? undefined : { decoderConfig: { codec: 'mp4a.40.2', sampleRate: rate, numberOfChannels: ch || 2, description: T.asc } }); t += d; });
  mux.finalize(); return target.buffer;
}
function aacToAdts(T) {
  const { obj, i, ch } = ascInfo(T.asc), out = new Uint8Array(T.pkts.reduce((a, p) => a + p.length + 7, 0)); let o = 0;
  for (const p of T.pkts) { const n = p.length + 7; out.set([255, 241, (obj > 4 ? 1 : obj - 1) << 6 | i << 2 | ch >> 2, (ch & 3) << 6 | n >> 11, n >> 3 & 255, (n & 7) << 5 | 31, 252], o); out.set(p, o + 7); o += n; }
  return out.buffer;
}
/* -> AudioBuffer at sample rate sr, lined up with the clip's picture; null when the clip has no sound; throws when it can't be read */
async function clipSound(file, sr) {
  const oc = () => new OfflineAudioContext(2, sr, sr); let T = null, why = null;
  try { const r = await aacTrack(file); if (r && !r.sound) return null; T = r?.track; } catch (e) { why = e; console.warn('sound track not read', e); }
  if (T) for (const make of window.TripEditSound === 'adts' ? [aacToAdts] : [aacToM4a, aacToAdts]) try {
    const ab = await oc().decodeAudioData(await make(T)); if (!ab?.length) continue;
    // some decoders already drop the encoder's run-in at the start, some leave it in: the length tells which
    const gone = Math.max(0, T.secs - ab.duration), cut = Math.round(Math.max(0, T.skip - gone) * sr), lead = Math.round(T.lead * sr); if (!cut && !lead) return ab;
    const out = new AudioBuffer({ length: Math.max(1, ab.length - cut + lead), numberOfChannels: ab.numberOfChannels, sampleRate: sr });
    for (let c = 0; c < ab.numberOfChannels; c++) out.getChannelData(c).set(ab.getChannelData(c).subarray(cut), lead); return out;
  } catch (e) { why = e; console.warn('sound not decoded as ' + make.name, e); }
  if (file.size > (IOS ? 250e6 : 2e9)) throw why || new Error('too big');
  return oc().decodeAudioData(await file.arrayBuffer());
}
