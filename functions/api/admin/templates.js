import { json } from '../../_lib/util.js';
import { adminGate, NOT_SET_UP } from '../../_lib/admin.js';
import { TEMPLATES, mergeTemplates, arrangeTemplates, cleanTemplate } from '../../_lib/templates.js';
import { getTemplateChanges, setTemplateChanges } from '../../_lib/usage.js';
import { templateData } from '../templates.js';
// Owner only. GET: every template, what shows in "This week", and the changes saved here.
// POST {"featured": [...ids], "hidden": [...ids], "add": [templates]} saves changes; {"reset": true} clears them.
const view = async env => {
  const data = await templateData(env), a = arrangeTemplates(data);
  return { list: data.list.map(t => ({ id: t.id, pack: t.pack, name: t.name, emoji: t.emoji, when: t.when || null, builtin: TEMPLATES.list.some(b => b.id === t.id) })), week: a.week.map(t => t.id), soon: a.soon, featured: data.featured, hidden: data.hidden, changes: await getTemplateChanges(env), envSet: !!env.TEMPLATES_JSON };
};
export async function onRequestGet({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  if (!env.USAGE) return json(NOT_SET_UP, 503);
  return json(await view(env));
}
export async function onRequestPost({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  if (!env.USAGE) return json(NOT_SET_UP, 503);
  const body = await request.json().catch(() => null); if (!body || typeof body !== 'object') return json({ error: 'Expected JSON' }, 400);
  if (body.reset) { await setTemplateChanges(env, null); return json(await view(env)); }
  const add = Array.isArray(body.add) ? body.add : [], bad = add.filter(t => !cleanTemplate(t)).map(t => t?.id || '(no id)');
  if (bad.length) return json({ error: `These templates are missing an id, pack, name or cut pattern (seq): ${bad.join(', ')}` }, 400);
  const keep = mergeTemplates({ list: [] }, { featured: body.featured || [], hidden: body.hidden || [], add });
  await setTemplateChanges(env, { featured: keep.featured, hidden: keep.hidden, add: keep.list, updated: new Date().toISOString().slice(0, 10) });
  return json(await view(env));
}
