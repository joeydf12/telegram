import { useMemo, useState } from 'react';
import { useData } from '../state/data.jsx';
import { useNav, useSaveShortcut } from '../state/nav.jsx';
import { useUi } from '../state/ui.jsx';
import { useToast } from '../state/toast.jsx';
import { supabase, q, addMember, removeMember } from '../lib/supabase.js';
import { eur, feeText, monthlyOf, safeUrl, plural, txt, num, int, normHandle, byName } from '../lib/format.js';
import { ConfirmButton, CreatorLink, Datalist, Field, GroupLink, Pill, Seg, StatusPill } from '../components/common.jsx';

function GroupList() {
  const { data, ix } = useData();
  const { ui, set } = useUi();
  const { route, go, leave } = useNav();
  const list = useMemo(() => {
    const qq = ui.q.trim().toLowerCase();
    const by = {
      name: byName,
      price: (a, b) => monthlyOf(b) - monthlyOf(a) || (Number(b.entry_fee) || 0) - (Number(a.entry_fee) || 0),
      members: (a, b) => (b.member_count || 0) - (a.member_count || 0),
      creators: (a, b) => ix.nOf(b.id) - ix.nOf(a.id),
      recent: (a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || ''))
    }[ui.gSort];
    return data.groups.filter(g => {
      if (ui.gStatus !== 'all' && g.status !== ui.gStatus) return false;
      if (!qq) return true;
      const extra = data.fields.map(f => { const v = ix.vals.get(g.id + '|' + f.id); return v == null ? '' : String(v); }).join(' ');
      return [g.name, g.owner_name, g.content_type, g.upload_frequency, g.notes, extra].join(' ').toLowerCase().includes(qq);
    }).sort((a, b) => by(a, b) || byName(a, b));
  }, [data, ix, ui.q, ui.gStatus, ui.gSort]);

  return (
    <section className="listcol">
      <div className="listhead">
        <input id="gq" data-search type="search" placeholder="Zoek groep, eigenaar of content" aria-label="Zoek groep" value={ui.q} onChange={e => set('q', e.target.value)} />
        <button className="btn primary" onClick={() => leave(() => go('groepen-nieuw'))}>Nieuwe groep</button>
      </div>
      <div className="listfilters">
        <Seg label="Status" value={ui.gStatus} onChange={v => set('gStatus', v)} options={[['all', 'Alle'], ['active', 'Actief'], ['paused', 'Gepauzeerd'], ['closed', 'Opgeheven']]} />
        <select className="compact" aria-label="Sorteren" value={ui.gSort} onChange={e => set('gSort', e.target.value)}>
          <option value="name">Naam</option><option value="price">Duurste eerst</option><option value="creators">Meeste creators</option>
          <option value="members">Meeste leden</option><option value="recent">Laatst gewijzigd</option>
        </select>
      </div>
      {!data.groups.length ? <p className="muted pad">Nog geen groepen. Klik op Nieuwe groep om te beginnen.</p>
        : !list.length ? <p className="muted pad">Niets gevonden.</p>
          : <>
            {list.length !== data.groups.length ? <p className="listcount">{list.length} van {data.groups.length}</p> : null}
            {list.map(g => {
              const n = ix.nOf(g.id);
              return (
                <button key={g.id} className="item" aria-current={route.id === g.id} onClick={() => { if (route.id !== g.id) leave(() => go('g-' + g.id)); }}>
                  <span className="t">{g.name}</span><StatusPill status={g.status} />
                  <span className="m">{g.owner_name || 'Eigenaar onbekend'} · {feeText(g)} · {plural(n, 'creator', 'creators')}{n ? ` (${ix.uniqOf(g.id)} uniek)` : ''}</span>
                  {g.content_type || g.upload_frequency ? <span className="m">{[g.content_type, g.upload_frequency].filter(Boolean).join(' · ')}</span> : null}
                </button>
              );
            })}
          </>}
    </section>
  );
}

function initGroup(g) {
  g = g || { status: 'active', entry_fee_period: 'monthly' };
  const s = v => (v == null ? '' : String(v));
  return { name: s(g.name), telegram_url: s(g.telegram_url), owner_name: s(g.owner_name), status: g.status || 'active', entry_fee: s(g.entry_fee),
    entry_fee_period: g.entry_fee_period || 'monthly', content_type: s(g.content_type), upload_frequency: s(g.upload_frequency), member_count: s(g.member_count), notes: s(g.notes) };
}
function initFields(g, fields, vals) {
  const o = {};
  fields.forEach(f => {
    const v = g ? vals.get(g.id + '|' + f.id) : undefined;
    o[f.id] = v === true ? 'true' : v === false ? 'false' : v == null ? '' : String(v);
  });
  return o;
}

function CustomFieldInput({ f, value, onChange }) {
  const id = 'cf-' + f.id;
  const p = { id, value, onChange: e => onChange(e.target.value) };
  if (f.field_type === 'number') return <input type="number" step="any" {...p} />;
  if (f.field_type === 'date') return <input type="date" {...p} />;
  if (f.field_type === 'url') return <input type="url" placeholder="https://" {...p} />;
  if (f.field_type === 'boolean') return <select {...p}><option value="">—</option><option value="true">Ja</option><option value="false">Nee</option></select>;
  if (f.field_type === 'select') {
    const o = Array.isArray(f.options) ? f.options.slice() : [];
    if (value && !o.includes(value)) o.push(value);
    return <select {...p}><option value="">—</option>{o.map(x => <option key={x} value={x}>{x}</option>)}</select>;
  }
  return <input type="text" {...p} />;
}

function GroupForm({ group }) {
  const { data, ix, run } = useData();
  const { go, leave, setDirty } = useNav();
  const toast = useToast();
  const isNew = !group;
  const [f, setF] = useState(() => initGroup(group));
  const [cf, setCf] = useState(() => initFields(group, data.fields, ix.vals));
  const upd = k => e => { const v = e.target.value; setF(s => ({ ...s, [k]: v })); setDirty(true); };

  async function save() {
    const name = f.name.trim();
    if (!name) { toast('Geef de groep een naam.', 'err'); document.getElementById('g-name').focus(); return; }
    if (data.groups.some(g => g.id !== (group && group.id) && g.name.toLowerCase() === name.toLowerCase())) { toast('Er is al een groep met deze naam. Kies een andere naam.', 'err'); return; }
    const row = { name, telegram_url: txt(f.telegram_url), owner_name: txt(f.owner_name), entry_fee: num(f.entry_fee), entry_fee_period: f.entry_fee_period,
      content_type: txt(f.content_type), upload_frequency: txt(f.upload_frequency), member_count: int(f.member_count), status: f.status, notes: txt(f.notes) };
    const ups = [], dels = [];
    data.fields.forEach(fd => {
      const v = cf[fd.id];
      if (v == null || v === '') { dels.push(fd.id); return; }
      if (fd.field_type === 'number') { const n = num(v); if (n != null) ups.push({ field_id: fd.id, value: n }); return; }
      ups.push({ field_id: fd.id, value: fd.field_type === 'boolean' ? v === 'true' : String(v) });
    });
    let newId = null;
    const ok = await run(async () => {
      let id = group && group.id;
      if (id) await q(supabase.from('groups').update(row).eq('id', id));
      else { id = newId = (await q(supabase.from('groups').insert(row).select('id').single())).id; }
      if (ups.length) await q(supabase.from('field_values').upsert(ups.map(u => ({ ...u, group_id: id })), { onConflict: 'group_id,field_id' }));
      if (dels.length && !newId) await q(supabase.from('field_values').delete().eq('group_id', id).in('field_id', dels));
    }, isNew ? 'Groep aangemaakt.' : 'Groep opgeslagen.');
    if (ok) { setDirty(false); if (newId) go('g-' + newId); }
  }
  useSaveShortcut(save);

  async function duplicate() {
    const base = group.name + ' (kopie)';
    let name = base, i = 2;
    while (data.groups.some(x => x.name.toLowerCase() === name.toLowerCase())) name = base + ' ' + i++;
    let newId = null;
    const ok = await run(async () => {
      const g = group;
      newId = (await q(supabase.from('groups').insert({ name, owner_name: g.owner_name, entry_fee: g.entry_fee, entry_fee_period: g.entry_fee_period, content_type: g.content_type, upload_frequency: g.upload_frequency, status: g.status, notes: g.notes }).select('id').single())).id;
      const vals = data.values.filter(v => v.group_id === g.id).map(v => ({ group_id: newId, field_id: v.field_id, value: v.value }));
      if (vals.length) await q(supabase.from('field_values').insert(vals));
      const gc = data.gc.filter(x => x.group_id === g.id).map(x => ({ group_id: newId, creator_id: x.creator_id, role: x.role }));
      if (gc.length) await q(supabase.from('group_creators').insert(gc));
    }, 'Kopie gemaakt. Pas de naam en link aan.');
    if (ok && newId) go('g-' + newId);
  }

  async function remove() {
    const ok = await run(() => q(supabase.from('groups').delete().eq('id', group.id)), 'Groep verwijderd.');
    if (ok) { setDirty(false); go('groepen'); }
  }

  const tg = safeUrl(group && group.telegram_url);
  const n = group ? ix.nOf(group.id) : 0, m = group ? monthlyOf(group) : 0;
  return (
    <div className="panel" id="gform">
      <div className="formhead">
        <button className="btn back" onClick={() => leave(() => go('groepen'))}>← Terug</button>
        <h2>{isNew ? 'Nieuwe groep' : group.name}</h2>
        {tg ? <a className="btn small" href={tg} target="_blank" rel="noopener noreferrer">Open in Telegram</a> : null}
      </div>
      {!isNew ? (
        <div className="strip mini">
          <div><div className="v">{m ? eur.format(m) : feeText(group)}</div><div className="l">{m ? 'Per maand' : 'Entree'}</div></div>
          <div><div className="v">{n}</div><div className="l">Creators</div></div>
          <div><div className="v">{ix.uniqOf(group.id)}</div><div className="l">Alleen hier</div></div>
          <div><div className="v">{m && n ? eur.format(m / n) : '—'}</div><div className="l">Per creator</div></div>
        </div>
      ) : null}
      <div className="mainf">
        <div className="grid2">
          <Field id="g-name" label="Naam"><input id="g-name" type="text" autoComplete="off" value={f.name} onChange={upd('name')} /></Field>
          <Field id="g-url" label="Telegram-link"><input id="g-url" type="text" autoComplete="off" placeholder="t.me/…" value={f.telegram_url} onChange={upd('telegram_url')} /></Field>
          <Field id="g-owner" label="Eigenaar">
            <input id="g-owner" type="text" autoComplete="off" list="owner-list" value={f.owner_name} onChange={upd('owner_name')} />
            <Datalist id="owner-list" values={data.groups.map(x => x.owner_name)} />
          </Field>
          <Field id="g-status" label="Status">
            <select id="g-status" value={f.status} onChange={upd('status')}><option value="active">Actief</option><option value="paused">Gepauzeerd</option><option value="closed">Opgeheven</option></select>
          </Field>
          <Field id="g-fee" label="Entree (euro)"><input id="g-fee" type="number" step="0.01" min="0" inputMode="decimal" placeholder="0 = gratis" value={f.entry_fee} onChange={upd('entry_fee')} /></Field>
          <Field id="g-per" label="Betaling">
            <select id="g-per" value={f.entry_fee_period} onChange={upd('entry_fee_period')}><option value="monthly">Per maand</option><option value="yearly">Per jaar</option><option value="one_time">Eenmalig</option></select>
          </Field>
          <Field id="g-content" label="Wat staat erin">
            <input id="g-content" type="text" list="content-list" placeholder="Bijv. foto’s, video’s, nieuws" value={f.content_type} onChange={upd('content_type')} />
            <Datalist id="content-list" values={data.groups.map(x => x.content_type)} />
          </Field>
          <Field id="g-freq" label="Hoe vaak nieuwe content">
            <input id="g-freq" type="text" list="freq-list" placeholder="Bijv. dagelijks" value={f.upload_frequency} onChange={upd('upload_frequency')} />
            <Datalist id="freq-list" values={['Dagelijks', 'Meerdere keren per week', 'Wekelijks', 'Maandelijks', 'Onregelmatig']} />
          </Field>
          <Field id="g-members" label="Aantal leden"><input id="g-members" type="number" min="0" inputMode="numeric" value={f.member_count} onChange={upd('member_count')} /></Field>
        </div>
        <Field id="g-notes" label="Notities"><textarea id="g-notes" value={f.notes} onChange={upd('notes')} /></Field>
        {data.fields.length ? (
          <div className="sub-sec">
            <h3>Eigen velden</h3>
            <div className="grid2">
              {data.fields.map(fd => (
                <Field key={fd.id} id={'cf-' + fd.id} label={fd.label}>
                  <CustomFieldInput f={fd} value={cf[fd.id] ?? ''} onChange={v => { setCf(s => ({ ...s, [fd.id]: v })); setDirty(true); }} />
                </Field>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <div className="actions">
        <button className="btn primary" onClick={save}>{isNew ? 'Groep aanmaken' : 'Opslaan'}</button>
        {!isNew ? <><button className="btn" onClick={() => leave(duplicate)}>Dupliceren</button><ConfirmButton onConfirm={remove}>Groep verwijderen</ConfirmButton></> : null}
      </div>
      {isNew ? <p className="muted small">Sla de groep eerst op. Daarna kun je creators en gekoppelde groepen toevoegen.</p>
        : <><GroupMembers group={group} /><GroupLinks group={group} /></>}
    </div>
  );
}

function RoleInput({ group, creator }) {
  const { ix, run } = useData();
  const cur = ix.role.get(group.id + '|' + creator.id) || '';
  const [v, setV] = useState(cur);
  return (
    <input className="role" type="text" placeholder="—" autoComplete="off" aria-label={'Rol van ' + creator.name} value={v}
      onChange={e => setV(e.target.value)}
      onBlur={() => {
        const nv = v.trim();
        if (nv === cur) return;
        run(() => q(supabase.from('group_creators').update({ role: nv || null }).eq('group_id', group.id).eq('creator_id', creator.id)), nv ? 'Rol opgeslagen.' : 'Rol gewist.');
      }} />
  );
}

function GroupMembers({ group }) {
  const { data, ix, run } = useData();
  const toast = useToast();
  const [pick, setPick] = useState('');
  const [role, setRole] = useState('');
  const [qcName, setQcName] = useState('');
  const [qcHandle, setQcHandle] = useState('');
  const members = ix.creatorsOf(group.id).sort(byName);
  const avail = data.creators.filter(c => !ix.member.has(group.id + '|' + c.id));

  async function add() {
    if (!pick) { toast('Kies eerst een creator.', 'err'); return; }
    if (await run(() => addMember(group.id, pick, role), 'Creator toegevoegd.')) { setPick(''); setRole(''); }
  }
  async function quick() {
    const name = qcName.trim(), handle = normHandle(qcHandle);
    if (!name) { toast('Geef de creator een naam.', 'err'); return; }
    const same = data.creators.find(c => handle ? (c.telegram_handle || '').toLowerCase() === handle.toLowerCase() : c.name.toLowerCase() === name.toLowerCase());
    const ok = same
      ? await run(() => addMember(group.id, same.id, ''), 'Bestaande creator ' + same.name + ' toegevoegd.')
      : await run(async () => {
        const r = await q(supabase.from('creators').insert({ name, telegram_handle: txt(handle) }).select('id').single());
        await addMember(group.id, r.id, '');
      }, 'Creator aangemaakt en toegevoegd.');
    if (ok) { setQcName(''); setQcHandle(''); }
  }

  return (
    <div className="sub-sec">
      <h3>Creators in deze groep <Pill>{members.length}</Pill></h3>
      {members.length ? (
        <>
          <div className="tbl"><table>
            <thead><tr><th>Creator</th><th>Rol</th><th className="r">Groepen</th><th /></tr></thead>
            <tbody>
              {members.map(c => {
                const ng = ix.gsOf(c.id);
                return (
                  <tr key={c.id}>
                    <td><CreatorLink c={c} strong />{c.telegram_handle ? <span className="rel">{c.telegram_handle}</span> : null}</td>
                    <td><RoleInput key={ix.role.get(group.id + '|' + c.id) || ''} group={group} creator={c} /></td>
                    <td className="r">{ng === 1 ? <Pill kind="good">alleen hier</Pill> : ng}</td>
                    <td className="r"><button className="btn icon" title="Uit groep halen" aria-label={`Haal ${c.name} uit deze groep`} onClick={() => run(() => removeMember(group.id, c.id), 'Creator uit groep gehaald.')}>×</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
          <p className="muted small">Een rol wordt opgeslagen zodra je het vakje verlaat.</p>
        </>
      ) : <p className="muted">Nog geen creators.</p>}
      {avail.length ? (
        <div className="inline">
          <select aria-label="Bestaande creator" value={pick} onChange={e => setPick(e.target.value)}>
            <option value="">Bestaande creator kiezen…</option>
            {avail.map(c => <option key={c.id} value={c.id}>{c.name}{c.telegram_handle ? ` (${c.telegram_handle})` : ''}</option>)}
          </select>
          <input className="narrow" type="text" placeholder="Rol (optioneel)" aria-label="Rol" autoComplete="off" value={role} onChange={e => setRole(e.target.value)} />
          <button className="btn" onClick={add}>Toevoegen</button>
        </div>
      ) : null}
      <div className="inline">
        <input type="text" placeholder="Nieuwe creator: naam" aria-label="Naam nieuwe creator" autoComplete="off" value={qcName} onChange={e => setQcName(e.target.value)} />
        <input className="narrow" type="text" placeholder="@handle" aria-label="Handle nieuwe creator" autoComplete="off" value={qcHandle} onChange={e => setQcHandle(e.target.value)} />
        <button className="btn" onClick={quick}>Aanmaken en toevoegen</button>
      </div>
    </div>
  );
}

function GroupLinks({ group }) {
  const { data, ix, run } = useData();
  const toast = useToast();
  const [pick, setPick] = useState('');
  const [rel, setRel] = useState('');
  const linked = data.links.filter(l => l.group_a === group.id || l.group_b === group.id);
  const linkedIds = new Set(linked.map(l => (l.group_a === group.id ? l.group_b : l.group_a)));
  const others = data.groups.filter(x => x.id !== group.id && !linkedIds.has(x.id));

  async function add() {
    if (!pick) { toast('Kies eerst een groep.', 'err'); return; }
    if (await run(() => q(supabase.from('group_links').insert({ group_a: group.id, group_b: pick, relation: txt(rel) })), 'Groepen gekoppeld.')) { setPick(''); setRel(''); }
  }

  return (
    <div className="sub-sec">
      <h3>Gekoppelde groepen <Pill>{linked.length}</Pill></h3>
      {linked.length ? (
        <div className="chips">
          {linked.map(l => {
            const o = ix.gById.get(l.group_a === group.id ? l.group_b : l.group_a);
            if (!o) return null;
            return (
              <span key={l.id} className="chip">
                <GroupLink g={o} />{l.relation ? <span className="rel">{l.relation}</span> : null}
                <button className="x" aria-label={`Koppeling met ${o.name} verwijderen`} onClick={() => run(() => q(supabase.from('group_links').delete().eq('id', l.id)), 'Koppeling verwijderd.')}>×</button>
              </span>
            );
          })}
        </div>
      ) : <p className="muted">Nog niet gekoppeld aan een andere groep.</p>}
      {others.length ? (
        <div className="inline">
          <select aria-label="Groep om aan te koppelen" value={pick} onChange={e => setPick(e.target.value)}>
            <option value="">Groep kiezen…</option>
            {others.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <input type="text" placeholder="Verband, bijv. VIP-versie" aria-label="Verband" autoComplete="off" value={rel} onChange={e => setRel(e.target.value)} />
          <button className="btn" onClick={add}>Koppelen</button>
        </div>
      ) : null}
    </div>
  );
}

export default function Groups() {
  const { ix } = useData();
  const { route } = useNav();
  const group = route.id ? ix.gById.get(route.id) : null;
  const hasDetail = route.isNew || !!group;
  return (
    <div className={'split' + (hasDetail ? ' has-detail' : '')}>
      <GroupList />
      <section className="detailcol">
        {route.isNew ? <GroupForm key="new" group={null} />
          : group ? <GroupForm key={group.id} group={group} />
            : <div className="detail-hint">{route.id ? 'Deze groep bestaat niet meer.' : 'Kies een groep in de lijst of maak een nieuwe aan.'}</div>}
      </section>
    </div>
  );
}
