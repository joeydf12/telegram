import { nkey } from './format.js';

export const EMPTY = { groups: [], creators: [], gc: [], links: [], fields: [], values: [] };

function push(map, k, v) { let a = map.get(k); if (!a) { a = []; map.set(k, a); } a.push(v); }

/** Opzoektabellen en afgeleide cijfers bij de ruwe tabellen. */
export function buildIndex(d) {
  const gById = new Map(d.groups.map(g => [g.id, g]));
  const cById = new Map(d.creators.map(c => [c.id, c]));
  const cOfG = new Map(), gOfC = new Map(), member = new Set(), role = new Map();
  d.gc.forEach(x => {
    if (!gById.has(x.group_id) || !cById.has(x.creator_id)) return;
    push(cOfG, x.group_id, x.creator_id); push(gOfC, x.creator_id, x.group_id);
    member.add(x.group_id + '|' + x.creator_id);
    if (x.role) role.set(x.group_id + '|' + x.creator_id, x.role);
  });
  const vals = new Map(d.values.map(v => [v.group_id + '|' + v.field_id, v.value]));

  // mogelijke dubbele creators: zelfde naam na normaliseren, of een handle die gelijk is aan iemands naam
  const byKey = new Map();
  d.creators.forEach(c => {
    const keys = new Set([nkey(c.name)]);
    if (c.telegram_handle) keys.add(nkey(c.telegram_handle));
    keys.forEach(k => { if (k) push(byKey, k, c.id); });
  });
  const dupes = new Map();
  byKey.forEach(ids => {
    const u = Array.from(new Set(ids));
    if (u.length < 2) return;
    u.forEach(id => { const s = dupes.get(id) || new Set(); u.forEach(o => { if (o !== id) s.add(o); }); dupes.set(id, s); });
  });

  const nOf = gid => (cOfG.get(gid) || []).length;
  const gsOf = cid => (gOfC.get(cid) || []).length;
  const uniqOf = gid => (cOfG.get(gid) || []).filter(c => gsOf(c) === 1).length;
  const creatorsOf = gid => (cOfG.get(gid) || []).map(id => cById.get(id)).filter(Boolean);
  const groupsOf = cid => (gOfC.get(cid) || []).map(id => gById.get(id)).filter(Boolean);
  return { gById, cById, cOfG, gOfC, member, role, vals, dupes, nOf, gsOf, uniqOf, creatorsOf, groupsOf };
}
