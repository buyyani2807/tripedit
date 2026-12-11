import { json } from '../_lib/util.js';
import { TEMPLATES, mergeTemplates } from '../_lib/templates.js';
import { getTemplateChanges } from '../_lib/usage.js';
// Reel Studio trend templates. The built-in list, then the TEMPLATES_JSON variable (Cloudflare → Worker → Settings → Variables),
// then changes saved on the /admin dashboard, each as {"featured": [...ids], "hidden": [...ids], "add": [templates]}.
// So templates can be refreshed every week without a new release. See functions/_lib/templates.js for the template format.
export async function templateData(env) {
  let over = null; try { if (env.TEMPLATES_JSON) over = JSON.parse(env.TEMPLATES_JSON); } catch (e) { console.warn('TEMPLATES_JSON is not valid JSON'); }
  return mergeTemplates(mergeTemplates(TEMPLATES, over), await getTemplateChanges(env));
}
export const onRequestGet = async ({ env }) => {
  const r = json(await templateData(env)); r.headers.set('cache-control', 'public, max-age=900'); return r;
};
