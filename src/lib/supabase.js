import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const SCHEMA = import.meta.env.VITE_SUPABASE_SCHEMA || 'telegram_dashboard';

export const configMissing = !url || !key;

export const supabase = configMissing ? null : createClient(url, key, {
  db: { schema: SCHEMA },
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

/** Voert een Supabase-query uit en gooit een nette fout als het misgaat. */
export async function q(promise) {
  const { data, error } = await promise;
  if (error) throw { code: 'db', pg: error.code, message: error.message || '', details: error.details || '' };
  return data;
}

export async function fetchAll() {
  const [groups, creators, gc, links, fields, values] = await Promise.all([
    q(supabase.from('groups').select('*').order('name')),
    q(supabase.from('creators').select('*').order('name')),
    q(supabase.from('group_creators').select('*')),
    q(supabase.from('group_links').select('*')),
    q(supabase.from('field_definitions').select('*').order('sort_order').order('created_at')),
    q(supabase.from('field_values').select('*'))
  ]);
  return { groups, creators, gc, links, fields, values };
}

/** Zet een creator in een groep. Een lege rol overschrijft een bestaande rol niet. */
export function addMember(groupId, creatorId, role) {
  role = (role || '').trim() || null;
  return role
    ? q(supabase.from('group_creators').upsert({ group_id: groupId, creator_id: creatorId, role }, { onConflict: 'group_id,creator_id' }))
    : q(supabase.from('group_creators').upsert({ group_id: groupId, creator_id: creatorId }, { onConflict: 'group_id,creator_id', ignoreDuplicates: true }));
}

export function removeMember(groupId, creatorId) {
  return q(supabase.from('group_creators').delete().eq('group_id', groupId).eq('creator_id', creatorId));
}
