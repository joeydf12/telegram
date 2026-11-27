export const eur = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
export const PER = { one_time: 'eenmalig', monthly: 'per maand', yearly: 'per jaar' };
export const ST = { active: ['Actief', 'good'], paused: ['Gepauzeerd', 'warn'], closed: ['Opgeheven', 'crit'] };
export const FTYPES = { text: 'Tekst', number: 'Getal', date: 'Datum', boolean: 'Ja/nee', select: 'Keuzelijst', url: 'Link' };
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const txt = v => { v = String(v == null ? '' : v).trim(); return v === '' ? null : v; };
export const num = v => { v = String(v == null ? '' : v).trim().replace(',', '.'); const n = Number(v); return v === '' || !isFinite(n) ? null : n; };
export const int = v => { const n = parseInt(v, 10); return isFinite(n) ? n : null; };
export const today = () => new Date().toISOString().slice(0, 10);

export function feeText(g) {
  const f = Number(g.entry_fee);
  if (!f) return 'Gratis';
  return eur.format(f) + ' ' + (PER[g.entry_fee_period] || '');
}
export function monthlyOf(g) {
  const f = Number(g.entry_fee) || 0;
  if (g.entry_fee_period === 'monthly') return f;
  if (g.entry_fee_period === 'yearly') return f / 12;
  return 0;
}
export function safeUrl(u) {
  u = (u || '').trim();
  if (!u) return '';
  if (/^t\.me\//i.test(u) || /^[a-z0-9][\w.-]*\.[a-z]{2,}(\/|$)/i.test(u)) u = 'https://' + u;
  return /^https?:\/\/[^\s]+$/i.test(u) ? u : '';
}
export function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } }
export function normHandle(h) { h = (h || '').replace(/\s+/g, ''); if (h && h.charAt(0) !== '@') h = '@' + h; return h; }
export function nkey(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''); }
export function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
export function plinks(c) {
  const a = Array.isArray(c && c.platform_links) ? c.platform_links : [];
  return a.map(x => {
    if (typeof x === 'string') x = { url: x };
    const u = safeUrl(x && x.url);
    if (!u) return null;
    return { label: String(x.label || '').trim() || hostOf(u), url: u };
  }).filter(Boolean);
}
export function parseLinks(text) {
  return String(text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    const p = l.split('|');
    const label = p.length > 1 ? p[0].trim() : '';
    const url = safeUrl(p.length > 1 ? p.slice(1).join('|') : p[0]);
    return url ? { label: label || hostOf(url), url } : null;
  }).filter(Boolean);
}
export const byName = (a, b) => a.name.localeCompare(b.name, 'nl');

export function errText(e) {
  if (!e) return 'Er ging iets mis.';
  const m = String(e.message || '');
  if (e.code === 'db') {
    if (e.pg === 'PGRST106') return 'Het schema telegram_dashboard is nog niet opengezet voor de API. Zet het aan in Supabase onder Project Settings, Data API, Exposed schemas.';
    if (e.pg === '42501') return 'Je account heeft geen rechten op deze gegevens. Controleer de RLS-regels en rechten in Supabase.';
    if (e.pg === '23505' && /creators_handle_uniq/.test(m)) return 'Deze Telegram-handle hoort al bij een andere creator. Gebruik Samenvoegen bij die creator als het dezelfde persoon is.';
    if (e.pg === '23505' && /group_links_pair_uniq/.test(m)) return 'Deze twee groepen zijn al gekoppeld.';
    if (e.pg === 'PGRST301' || /JWT/i.test(m)) return 'Je sessie is verlopen. Log opnieuw in.';
    return 'De database gaf een fout: ' + m.slice(0, 220);
  }
  if (e instanceof TypeError || /fetch/i.test(m)) return 'Geen verbinding met Supabase. Controleer je internet en probeer het opnieuw.';
  return m || 'Er ging iets mis.';
}

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type: type || 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
