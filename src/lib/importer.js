import { FTYPES, nkey, normHandle, plinks, plural } from './format.js';
import { supabase, q, fetchAll } from './supabase.js';

const ALIAS = {
  groep: 'name', groepsnaam: 'name', naam: 'name', name: 'name', group: 'name',
  link: 'telegram_url', url: 'telegram_url', telegram: 'telegram_url', telegramlink: 'telegram_url', telegramurl: 'telegram_url',
  eigenaar: 'owner_name', owner: 'owner_name', ownername: 'owner_name',
  entree: 'entry_fee', prijs: 'entry_fee', kosten: 'entry_fee', fee: 'entry_fee', entryfee: 'entry_fee',
  periode: 'entry_fee_period', betaling: 'entry_fee_period', entryfeeperiod: 'entry_fee_period',
  content: 'content_type', inhoud: 'content_type', contenttype: 'content_type',
  frequentie: 'upload_frequency', uploads: 'upload_frequency', uploadfrequentie: 'upload_frequency', uploadfrequency: 'upload_frequency',
  leden: 'member_count', members: 'member_count', aantalleden: 'member_count', membercount: 'member_count',
  notities: 'notes', notes: 'notes', opmerking: 'notes', opmerkingen: 'notes',
  status: 'status', creators: 'creators', creator: 'creators', makers: 'creators'
};

function parseCSVText(t) {
  t = t.replace(/^﻿/, '');
  const first = t.split(/\r?\n/).filter(l => l.trim())[0] || '';
  let best = ',', bc = 0;
  [';', '\t', ','].forEach(d => { const c = first.split(d).length - 1; if (c > bc) { bc = c; best = d; } });
  const rows = [];
  let row = [], cur = '', inq = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t.charAt(i);
    if (inq) { if (ch === '"') { if (t.charAt(i + 1) === '"') { cur += '"'; i++; } else inq = false; } else cur += ch; }
    else if (ch === '"') inq = true;
    else if (ch === best) { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (ch !== '\r') cur += ch;
  }
  row.push(cur); rows.push(row);
  return rows.filter(r => r.some(c => c.trim() !== ''));
}
function parseCreatorCell(cell) {
  return String(cell || '').split(/[|;,]/).map(s => s.trim()).filter(Boolean).map(s => {
    const m = s.match(/@[A-Za-z0-9_.]+/), handle = m ? m[0] : '';
    let name = s.replace(/@[A-Za-z0-9_.]+/, '').replace(/[()]/g, '').trim();
    if (!name) name = handle.replace('@', '');
    return { name, telegram_handle: handle, role: '', notes: '', platform_links: [] };
  });
}
function feeNum(s) {
  const x = String(s == null ? '' : s).replace(/[€\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  const n = Number(x);
  return x !== '' && isFinite(n) ? String(n) : '';
}
function periodOf(s) {
  s = String(s || '').toLowerCase();
  if (s === 'monthly' || /maand|month/.test(s)) return 'monthly';
  if (s === 'yearly' || /jaar|year/.test(s)) return 'yearly';
  return s ? 'one_time' : '';
}
function statusOf(s) {
  s = String(s || '').toLowerCase().trim();
  if (/^(active|actief|open)$/.test(s)) return 'active';
  if (/^(paused|gepauzeerd|pauze|pause)$/.test(s)) return 'paused';
  if (/^(closed|opgeheven|gesloten|dicht|gestopt)$/.test(s)) return 'closed';
  return '';
}
function fieldVal(f, v) {
  if (v == null) return null;
  if (typeof v !== 'string') return v;
  v = v.trim();
  if (!v) return null;
  const t = f ? f.field_type : 'text';
  if (t === 'number') { const n = Number(feeNum(v)); return feeNum(v) !== '' && isFinite(n) ? n : v; }
  if (t === 'boolean') {
    if (/^(ja|yes|true|waar|1|j|y)$/i.test(v)) return true;
    if (/^(nee|no|false|onwaar|0|n)$/i.test(v)) return false;
    return v;
  }
  if (t === 'date') {
    const m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : v;
  }
  return v;
}
function normCreator(c) {
  if (typeof c === 'string') return parseCreatorCell(c)[0];
  if (!c || typeof c !== 'object') return null;
  return {
    name: String(c.name || c.naam || '').trim(),
    telegram_handle: normHandle(String(c.telegram_handle || c.handle || '')),
    role: String(c.role || c.rol || '').trim(),
    notes: String(c.notes || c.notities || '').trim(),
    platform_links: plinks({ platform_links: Array.isArray(c.platform_links) ? c.platform_links : [] })
  };
}
function normGroup(o, fieldsByKey) {
  const g = {};
  ['name', 'telegram_url', 'owner_name', 'content_type', 'upload_frequency', 'notes'].forEach(k => { g[k] = String(o[k] == null ? '' : o[k]).trim(); });
  g.entry_fee = feeNum(o.entry_fee);
  g.entry_fee_period = periodOf(o.entry_fee_period);
  g.status = statusOf(o.status);
  const mc = parseInt(o.member_count, 10);
  g.member_count = isFinite(mc) ? String(mc) : '';
  let cr = o.creators;
  if (typeof cr === 'string') cr = parseCreatorCell(cr);
  if (!Array.isArray(cr)) cr = [];
  g.creators = cr.map(normCreator).filter(c => c && c.name);
  const src = Object.assign({}, o.fields && typeof o.fields === 'object' && !Array.isArray(o.fields) ? o.fields : {});
  Object.keys(o).forEach(k => { if (k.indexOf('f:') === 0) src[k.slice(2)] = o[k]; });
  g.fields = {};
  Object.keys(src).forEach(label => {
    const v = fieldVal(fieldsByKey.get(nkey(label)), src[label]);
    if (v !== null && v !== '') g.fields[label.trim()] = v;
  });
  return g;
}

/** Leest CSV of JSON en geeft een voorbeeld van wat er geïmporteerd wordt. Gooit een Error met uitleg. */
export function parseImport(text, data) {
  const t = text.trim(), ignored = [];
  let groups, defs = [], links = [], loose = [];
  const fieldsByKey = new Map(data.fields.map(f => [nkey(f.label), f]));
  if (t.charAt(0) === '{' || t.charAt(0) === '[') {
    let j;
    try { j = JSON.parse(t); } catch { throw new Error('Dit is geen geldige JSON. Controleer haakjes en aanhalingstekens.'); }
    const arr = Array.isArray(j) ? j : j.groups;
    if (!Array.isArray(arr)) throw new Error('Verwacht een lijst met groepen, bijvoorbeeld {"groups":[…]}.');
    if (!Array.isArray(j)) {
      if (Array.isArray(j.field_definitions)) {
        defs = j.field_definitions.filter(f => f && String(f.label || '').trim()).map(f => ({
          label: String(f.label).trim(), field_type: FTYPES[f.field_type] ? f.field_type : 'text', options: Array.isArray(f.options) ? f.options.map(String) : null
        }));
        defs.forEach(f => { if (!fieldsByKey.has(nkey(f.label))) fieldsByKey.set(nkey(f.label), f); });
      }
      if (Array.isArray(j.links)) links = j.links.filter(l => l && l.a && l.b).map(l => ({ a: String(l.a), b: String(l.b), relation: String(l.relation || '') }));
      if (Array.isArray(j.creators)) loose = j.creators.map(normCreator).filter(c => c && c.name);
    }
    groups = arr.map(o => normGroup(o || {}, fieldsByKey));
  } else {
    const rows = parseCSVText(t);
    if (rows.length < 2) throw new Error('Het bestand heeft een kopregel en minstens één rij nodig.');
    const map = rows[0].map(h => {
      const hk = nkey(h);
      let k = ALIAS[hk];
      if (!k && fieldsByKey.has(hk)) k = 'f:' + fieldsByKey.get(hk).label;
      if (!k && h.trim()) ignored.push(h.trim());
      return k || null;
    });
    if (!map.includes('name')) throw new Error('Geen kolom “groep” gevonden in de kopregel.');
    groups = rows.slice(1).map(r => { const o = {}; map.forEach((k, i) => { if (k) o[k] = r[i]; }); return normGroup(o, fieldsByKey); });
  }
  groups = groups.filter(g => g.name);
  // velden die in groepen voorkomen maar nog niet bestaan, worden als tekstveld aangemaakt
  const known = new Set(defs.map(f => nkey(f.label)));
  groups.forEach(g => Object.keys(g.fields).forEach(l => {
    const k = nkey(l);
    if (!known.has(k)) { known.add(k); defs.push({ label: l, field_type: 'text', options: null }); }
  }));
  const existingFields = new Set(data.fields.map(f => nkey(f.label)));
  const newFields = defs.filter(f => !existingFields.has(nkey(f.label))).map(f => f.label);
  const seen = new Set();
  let memb = 0, values = 0;
  groups.forEach(g => {
    values += Object.keys(g.fields).length;
    g.creators.forEach(c => { memb++; seen.add((c.telegram_handle || c.name).toLowerCase()); });
  });
  loose.forEach(c => seen.add((c.telegram_handle || c.name).toLowerCase()));
  const exists = new Set(data.groups.map(g => g.name.toLowerCase()));
  return {
    groups, ignored, defs, glinks: links, loose, newFields, values,
    creators: seen.size, placements: memb,
    fresh: groups.filter(g => !exists.has(g.name.toLowerCase())).length
  };
}

export function importSummary(p) {
  const extra = [];
  if (p.values) extra.push(plural(p.values, 'ingevuld eigen veld', 'ingevulde eigen velden'));
  if (p.glinks.length) extra.push(plural(p.glinks.length, 'koppeling tussen groepen', 'koppelingen tussen groepen'));
  return extra;
}

/**
 * De database-functie import_data maakt groepen, creators en plaatsingen aan.
 * Eigen velden, status, platformlinks, losse creators en koppelingen doen we daarna hier.
 */
export async function runImport(p, before) {
  const lower = s => String(s || '').toLowerCase().trim();
  const beforeG = new Set(before.groups.map(g => g.id));
  const beforeC = new Set(before.creators.map(c => c.id));
  const res = await q(supabase.rpc('import_data', { payload: { groups: p.groups } }));
  const d = await fetchAll();
  const gByName = new Map();
  d.groups.forEach(g => { if (!gByName.has(lower(g.name))) gByName.set(lower(g.name), g); });

  // eigen velden
  const fByLabel = new Map(d.fields.map(f => [lower(f.label), f]));
  let order = d.fields.reduce((m, f) => Math.max(m, f.sort_order || 0), 0);
  const newDefs = [];
  p.defs.forEach(f => {
    if (fByLabel.has(lower(f.label)) || newDefs.some(x => lower(x.label) === lower(f.label))) return;
    newDefs.push({ label: f.label, field_type: f.field_type, options: f.options, sort_order: ++order });
  });
  if (newDefs.length) (await q(supabase.from('field_definitions').insert(newDefs).select())).forEach(f => fByLabel.set(lower(f.label), f));

  // waarden van eigen velden; bestaande waarden blijven staan
  const have = new Set(d.values.map(v => v.group_id + '|' + v.field_id)), vals = [];
  p.groups.forEach(g => {
    const grp = gByName.get(lower(g.name));
    if (!grp) return;
    Object.keys(g.fields).forEach(l => {
      const f = fByLabel.get(lower(l));
      if (!f) return;
      const k = grp.id + '|' + f.id;
      if (have.has(k)) return;
      have.add(k);
      vals.push({ group_id: grp.id, field_id: f.id, value: g.fields[l] });
    });
  });
  if (vals.length) await q(supabase.from('field_values').insert(vals));

  // status van nieuwe groepen
  const byStatus = {};
  p.groups.forEach(g => {
    const grp = gByName.get(lower(g.name));
    if (grp && !beforeG.has(grp.id) && g.status && g.status !== grp.status) (byStatus[g.status] = byStatus[g.status] || []).push(grp.id);
  });
  for (const st of Object.keys(byStatus)) await q(supabase.from('groups').update({ status: st }).in('id', byStatus[st]));

  // links naar andere platforms van nieuwe creators
  const newC = d.creators.filter(c => !beforeC.has(c.id));
  const done = new Set();
  for (const g of p.groups) {
    for (const c of g.creators) {
      if (!c.platform_links || !c.platform_links.length) continue;
      const hit = newC.find(x => (c.telegram_handle && lower(x.telegram_handle) === lower(c.telegram_handle)) || lower(x.name) === lower(c.name));
      if (!hit || done.has(hit.id)) continue;
      done.add(hit.id);
      await q(supabase.from('creators').update({ platform_links: c.platform_links }).eq('id', hit.id));
    }
  }

  // losse creators
  const known = d.creators.slice(), loose = [];
  p.loose.forEach(c => {
    if (known.some(x => (c.telegram_handle && lower(x.telegram_handle) === lower(c.telegram_handle)) || lower(x.name) === lower(c.name))) return;
    known.push({ name: c.name, telegram_handle: c.telegram_handle });
    loose.push({ name: c.name, telegram_handle: c.telegram_handle || null, notes: c.notes || null, platform_links: c.platform_links || [] });
  });
  if (loose.length) await q(supabase.from('creators').insert(loose));

  // koppelingen tussen groepen
  const pairs = new Set(d.links.map(l => [l.group_a, l.group_b].sort().join('|'))), gl = [];
  p.glinks.forEach(l => {
    const a = gByName.get(lower(l.a)), b = gByName.get(lower(l.b));
    if (!a || !b || a.id === b.id) return;
    const k = [a.id, b.id].sort().join('|');
    if (pairs.has(k)) return;
    pairs.add(k);
    gl.push({ group_a: a.id, group_b: b.id, relation: l.relation || null });
  });
  if (gl.length) await q(supabase.from('group_links').insert(gl));
  return res;
}

export const TEMPLATE_CSV = '﻿groep;link;eigenaar;status;entree;periode;content;frequentie;leden;creators\r\n' +
  'Voorbeeldgroep A;https://t.me/voorbeeld_a;Jan;actief;15;maand;Foto’s en video’s;Dagelijks;1200;Sam @sam | Noor @noor\r\n' +
  'Voorbeeldgroep B;;Els;gepauzeerd;;;Nieuws;Wekelijks;;Sam @sam\r\n';

export const TEMPLATE_JSON = JSON.stringify({
  field_definitions: [{ label: 'Taal', field_type: 'select', options: ['NL', 'EN'] }],
  groups: [
    {
      name: 'Voorbeeldgroep A', telegram_url: 'https://t.me/voorbeeld_a', owner_name: 'Jan', status: 'active', entry_fee: 15, entry_fee_period: 'monthly',
      content_type: 'Foto’s en video’s', upload_frequency: 'Dagelijks', member_count: 1200, fields: { Taal: 'NL' },
      creators: [{ name: 'Sam', telegram_handle: '@sam', role: 'Admin', platform_links: [{ label: 'Instagram', url: 'https://instagram.com/sam' }] }, { name: 'Noor', telegram_handle: '@noor' }]
    },
    { name: 'Voorbeeldgroep B', owner_name: 'Els', content_type: 'Nieuws', upload_frequency: 'Wekelijks', creators: [{ name: 'Sam', telegram_handle: '@sam' }] }
  ],
  links: [{ a: 'Voorbeeldgroep A', b: 'Voorbeeldgroep B', relation: 'Gratis voorproefje' }]
}, null, 2);
