// Reads the names of the app's music tracks, filters, transitions, effects and zoom moves from the source, so the template test
// fails if a template points at something the app doesn't have.
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
function keysOf(text, name) { // top-level keys of `const NAME = { ... }`
  let k = text.indexOf(`const ${name} = {`) + `const ${name} = `.length, d = 0, q = null; const out = [];
  for (; k < text.length; k++) {
    const c = text[k];
    if (q) { if (c === '\\') k++; else if (c === q) q = null; continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; continue; }
    if (c === '/' && text[k + 1] === '/') { k = text.indexOf('\n', k); continue; }
    if ('{[('.includes(c)) { d++; continue; }
    if ('}])'.includes(c)) { if (--d === 0) break; continue; }
    if (d === 1) { const m = /^([A-Za-z_$][\w$]*)\s*:/.exec(text.slice(k, k + 40)); if (m && !/[\w$]/.test(text[k - 1])) { out.push(m[1]); k += m[0].length - 1; } }
  }
  return out;
}
const core = src('core.js'), vlog = src('vlog.js');
export const STYLES_KEYS = { music: keysOf(core, 'STYLES'), look: keysOf(vlog, 'VFILT'), tr: keysOf(vlog, 'VTR'), fx: keysOf(vlog, 'VFX'), kf: keysOf(vlog, 'VKF') };
