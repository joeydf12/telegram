import { plinks } from './format.js';

/** Volledige export in hetzelfde formaat als de JSON-import. */
export function exportData(data, ix) {
  const fById = new Map(data.fields.map(f => [f.id, f]));
  const cOut = (c, gid) => {
    const o = { name: c.name, telegram_handle: c.telegram_handle || '' };
    if (gid && ix.role.get(gid + '|' + c.id)) o.role = ix.role.get(gid + '|' + c.id);
    if (c.notes) o.notes = c.notes;
    const pl = plinks(c);
    if (pl.length) o.platform_links = pl;
    return o;
  };
  return {
    exported_at: new Date().toISOString(),
    field_definitions: data.fields.map(f => ({ label: f.label, field_type: f.field_type, options: Array.isArray(f.options) ? f.options : null })),
    groups: data.groups.map(g => {
      const fields = {};
      data.values.forEach(v => { if (v.group_id === g.id && fById.has(v.field_id) && v.value != null) fields[fById.get(v.field_id).label] = v.value; });
      return {
        name: g.name, telegram_url: g.telegram_url, owner_name: g.owner_name, status: g.status, entry_fee: g.entry_fee, entry_fee_period: g.entry_fee_period,
        content_type: g.content_type, upload_frequency: g.upload_frequency, member_count: g.member_count, notes: g.notes,
        fields, creators: ix.creatorsOf(g.id).map(c => cOut(c, g.id))
      };
    }),
    creators: data.creators.filter(c => !ix.gsOf(c.id)).map(c => cOut(c)),
    links: data.links.map(l => {
      const a = ix.gById.get(l.group_a), b = ix.gById.get(l.group_b);
      return a && b ? { a: a.name, b: b.name, relation: l.relation || '' } : null;
    }).filter(Boolean)
  };
}

const csvCell = v => { v = v == null ? '' : String(v); return /[;"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const PERNL = { monthly: 'maand', yearly: 'jaar', one_time: 'eenmalig' };
const STNL = { active: 'actief', paused: 'gepauzeerd', closed: 'opgeheven' };

/** Groepen als CSV met puntkomma's, zodat Excel hem in het Nederlands goed opent. */
export function exportCsv(data, ix) {
  const head = ['groep', 'link', 'eigenaar', 'status', 'entree', 'periode', 'content', 'frequentie', 'leden', 'notities', 'creators'].concat(data.fields.map(f => f.label));
  const rows = data.groups.map(g => {
    const cr = ix.creatorsOf(g.id).map(c => c.name + (c.telegram_handle ? ' ' + c.telegram_handle : '')).join(' | ');
    return [g.name, g.telegram_url, g.owner_name, STNL[g.status] || g.status, g.entry_fee == null ? '' : String(g.entry_fee).replace('.', ','), PERNL[g.entry_fee_period] || '',
      g.content_type, g.upload_frequency, g.member_count, g.notes, cr]
      .concat(data.fields.map(f => { const v = ix.vals.get(g.id + '|' + f.id); return v === true ? 'ja' : v === false ? 'nee' : v; }));
  });
  return '﻿' + [head].concat(rows).map(r => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
