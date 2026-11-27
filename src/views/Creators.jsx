import { useMemo, useState } from 'react';
import { useData } from '../state/data.jsx';
import { useNav, useSaveShortcut } from '../state/nav.jsx';
import { useUi } from '../state/ui.jsx';
import { useToast } from '../state/toast.jsx';
import { supabase, q, addMember, removeMember } from '../lib/supabase.js';
import { eur, monthlyOf, plural, txt, normHandle, plinks, parseLinks, hostOf, byName } from '../lib/format.js';
import { ConfirmButton, Field, GroupLink, Pill, Seg, StatusPill } from '../components/common.jsx';

function CreatorList() {
  const { data, ix } = useData();
  const { ui, set } = useUi();
  const { route, go, leave } = useNav();
  const list = useMemo(() => {
    const qq = ui.crq.trim().toLowerCase();
    return data.creators.filter(c => {
      const n = ix.gsOf(c.id);
      if (ui.cFilter === 'multi' && n < 2) return false;
      if (ui.cFilter === 'none' && n) return false;
      if (ui.cFilter === 'dupes' && !ix.dupes.has(c.id)) return false;
      return !qq || (c.name + ' ' + (c.telegram_handle || '') + ' ' + (c.notes || '')).toLowerCase().includes(qq);
    }).sort((a, b) => (ui.cSort === 'count' ? ix.gsOf(b.id) - ix.gsOf(a.id) : 0) || byName(a, b));
  }, [data.creators, ix, ui.crq, ui.cFilter, ui.cSort]);

  return (
    <section className="listcol">
      <div className="listhead">
        <input id="crq" data-search type="search" placeholder="Zoek creator" aria-label="Zoek creator" value={ui.crq} onChange={e => set('crq', e.target.value)} />
        <button className="btn primary" onClick={() => leave(() => go('creators-nieuw'))}>Nieuwe creator</button>
      </div>
      <div className="listfilters">
        <Seg label="Filter" value={ui.cFilter} onChange={v => set('cFilter', v)} options={[['all', 'Alle'], ['multi', '2+ groepen'], ['none', 'Zonder groep'], ['dupes', 'Dubbel?']]} />
        <select className="compact" aria-label="Sorteren" value={ui.cSort} onChange={e => set('cSort', e.target.value)}>
          <option value="name">Naam</option><option value="count">Meeste groepen</option>
        </select>
      </div>
      {!data.creators.length ? <p className="muted pad">Nog geen creators. Klik op Nieuwe creator.</p>
        : !list.length ? <p className="muted pad">Niets gevonden.</p>
          : <>
            {list.length !== data.creators.length ? <p className="listcount">{list.length} van {data.creators.length}</p> : null}
            {list.map(c => {
              const gs = ix.groupsOf(c.id);
              return (
                <button key={c.id} className="item" aria-current={route.id === c.id} onClick={() => { if (route.id !== c.id) leave(() => go('c-' + c.id)); }}>
                  <span className="t">{c.name}{ix.dupes.has(c.id) ? <Pill kind="warn">dubbel?</Pill> : null}</span>
                  <Pill kind={gs.length >= 2 ? 'accent' : ''}>{plural(gs.length, 'groep', 'groepen')}</Pill>
                  <span className="m">{c.telegram_handle || 'Geen handle'}{gs.length ? ' · ' + gs.slice(0, 3).map(g => g.name).join(', ') + (gs.length > 3 ? ' +' + (gs.length - 3) : '') : ''}</span>
                </button>
              );
            })}
          </>}
    </section>
  );
}

function CreatorForm({ creator }) {
  const { data, run } = useData();
  const { go, leave, setDirty } = useNav();
  const toast = useToast();
  const isNew = !creator;
  const pl = plinks(creator);
  const [f, setF] = useState(() => ({
    name: creator ? creator.name : '',
    handle: creator ? creator.telegram_handle || '' : '',
    links: pl.map(l => (l.label !== hostOf(l.url) ? l.label + ' | ' : '') + l.url).join('\n'),
    notes: creator ? creator.notes || '' : ''
  }));
  const upd = k => e => { const v = e.target.value; setF(s => ({ ...s, [k]: v })); setDirty(true); };

  async function save() {
    const name = f.name.trim();
    if (!name) { toast('Geef de creator een naam.', 'err'); document.getElementById('c-name').focus(); return; }
    const links = parseLinks(f.links);
    const bad = f.links.split(/\r?\n/).filter(l => l.trim()).length - links.length;
    const row = { name, telegram_handle: txt(normHandle(f.handle)), notes: txt(f.notes), platform_links: links };
    let newId = null;
    const ok = await run(async () => {
      if (creator) await q(supabase.from('creators').update(row).eq('id', creator.id));
      else newId = (await q(supabase.from('creators').insert(row).select('id').single())).id;
    }, (creator ? 'Creator opgeslagen.' : 'Creator aangemaakt.') + (bad > 0 ? ' ' + plural(bad, 'regel', 'regels') + ' bij Andere platforms was geen geldige link en is weggelaten.' : ''));
    if (ok) { setDirty(false); if (newId) go('c-' + newId); }
  }
  useSaveShortcut(save);

  async function remove() {
    if (await run(() => q(supabase.from('creators').delete().eq('id', creator.id)), 'Creator verwijderd.')) { setDirty(false); go('creators'); }
  }

  return (
    <div className="panel" id="cform">
      <div className="formhead">
        <button className="btn back" onClick={() => leave(() => go('creators'))}>← Terug</button>
        <h2>{isNew ? 'Nieuwe creator' : creator.name}</h2>
      </div>
      {pl.length ? <div className="chips">{pl.map(l => <a key={l.url} className="chip plain ext" href={l.url} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>)}</div> : null}
      <div className="mainf">
        <div className="grid2">
          <Field id="c-name" label="Naam"><input id="c-name" type="text" autoComplete="off" value={f.name} onChange={upd('name')} /></Field>
          <Field id="c-handle" label="Telegram-handle"><input id="c-handle" type="text" autoComplete="off" placeholder="@handle" value={f.handle} onChange={upd('handle')} /></Field>
        </div>
        <Field id="c-links" label="Andere platforms" hint="Eén link per regel. Zet er een naam voor met een | als je wilt.">
          <textarea id="c-links" rows={3} placeholder={'Instagram | https://instagram.com/naam\nhttps://x.com/naam'} value={f.links} onChange={upd('links')} />
        </Field>
        <Field id="c-notes" label="Notities"><textarea id="c-notes" value={f.notes} onChange={upd('notes')} /></Field>
      </div>
      <div className="actions">
        <button className="btn primary" onClick={save}>{isNew ? 'Creator aanmaken' : 'Opslaan'}</button>
        {!isNew ? <ConfirmButton onConfirm={remove}>Creator verwijderen</ConfirmButton> : null}
      </div>
      {isNew ? <p className="muted small">Sla de creator eerst op. Daarna kun je deze creator aan groepen toevoegen.</p>
        : <><CreatorGroups creator={creator} />{data.creators.length > 1 ? <Merge creator={creator} /> : null}</>}
    </div>
  );
}

function CreatorGroups({ creator }) {
  const { data, ix, run } = useData();
  const toast = useToast();
  const [pick, setPick] = useState('');
  const [role, setRole] = useState('');
  const gs = ix.groupsOf(creator.id).sort(byName);
  const avail = data.groups.filter(g => !ix.member.has(g.id + '|' + creator.id));
  const spend = gs.reduce((s, g) => (g.status === 'closed' ? s : s + monthlyOf(g)), 0);

  async function add() {
    if (!pick) { toast('Kies eerst een groep.', 'err'); return; }
    if (await run(() => addMember(pick, creator.id, role), 'Toegevoegd aan groep.')) { setPick(''); setRole(''); }
  }

  return (
    <div className="sub-sec">
      <h3>Zit in deze groepen <Pill>{gs.length}</Pill></h3>
      {gs.length ? (
        <>
          <div className="chips">
            {gs.map(g => {
              const r = ix.role.get(g.id + '|' + creator.id);
              return (
                <span key={g.id} className="chip">
                  <GroupLink g={g} />{r ? <span className="rel">{r}</span> : null}<StatusPill status={g.status} onlyOff />
                  <button className="x" aria-label={'Haal uit ' + g.name} onClick={() => run(() => removeMember(g.id, creator.id), 'Creator uit groep gehaald.')}>×</button>
                </span>
              );
            })}
          </div>
          {spend ? <p className="muted small">Samen {eur.format(spend)} per maand aan groepen waar deze creator in zit.</p> : null}
        </>
      ) : <p className="muted">Zit nog in geen enkele groep.</p>}
      {avail.length ? (
        <div className="inline">
          <select aria-label="Groep" value={pick} onChange={e => setPick(e.target.value)}>
            <option value="">Groep kiezen…</option>
            {avail.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <input className="narrow" type="text" placeholder="Rol (optioneel)" aria-label="Rol" autoComplete="off" value={role} onChange={e => setRole(e.target.value)} />
          <button className="btn" onClick={add}>Toevoegen aan groep</button>
        </div>
      ) : null}
    </div>
  );
}

function Merge({ creator }) {
  const { data, ix, run } = useData();
  const { go, setDirty } = useNav();
  const toast = useToast();
  const [to, setTo] = useState('');
  const sus = ix.dupes.get(creator.id) || new Set();
  const others = data.creators.filter(x => x.id !== creator.id)
    .sort((a, b) => (sus.has(b.id) ? 1 : 0) - (sus.has(a.id) ? 1 : 0) || byName(a, b));

  async function merge() {
    const src = creator, dst = ix.cById.get(to);
    if (!dst) { toast('Kies eerst met welke creator je wilt samenvoegen.', 'err'); return; }
    const ok = await run(async () => {
      const move = (ix.gOfC.get(src.id) || []).filter(g => !ix.member.has(g + '|' + dst.id))
        .map(g => ({ group_id: g, creator_id: dst.id, role: ix.role.get(g + '|' + src.id) || null }));
      if (move.length) await q(supabase.from('group_creators').insert(move));
      const urls = new Set();
      const pl = plinks(dst).concat(plinks(src)).filter(l => !urls.has(l.url) && urls.add(l.url));
      // eerst de oude verwijderen, anders botst de unieke handle
      await q(supabase.from('creators').delete().eq('id', src.id));
      await q(supabase.from('creators').update({
        notes: [dst.notes, src.notes].filter(Boolean).join('\n') || null,
        platform_links: pl,
        telegram_handle: dst.telegram_handle || src.telegram_handle || null
      }).eq('id', dst.id));
    }, `${src.name} is samengevoegd met ${dst.name}.`);
    if (ok) { setDirty(false); go('c-' + dst.id); }
  }

  return (
    <div className="sub-sec">
      <h3>Samenvoegen</h3>
      <p className="muted small">Is dit dezelfde persoon als een andere creator? Kies die creator. Alle groepen, links en notities gaan naar die creator, en deze wordt verwijderd.</p>
      <div className="inline">
        <select aria-label="Samenvoegen met" value={to} onChange={e => setTo(e.target.value)}>
          <option value="">Creator kiezen…</option>
          {others.map(x => <option key={x.id} value={x.id}>{sus.has(x.id) ? '★ ' : ''}{x.name}{x.telegram_handle ? ` (${x.telegram_handle})` : ''}</option>)}
        </select>
        <ConfirmButton onConfirm={merge} disabled={!to}>Samenvoegen</ConfirmButton>
      </div>
    </div>
  );
}

export default function Creators() {
  const { ix } = useData();
  const { route } = useNav();
  const creator = route.id ? ix.cById.get(route.id) : null;
  const hasDetail = route.isNew || !!creator;
  return (
    <div className={'split' + (hasDetail ? ' has-detail' : '')}>
      <CreatorList />
      <section className="detailcol">
        {route.isNew ? <CreatorForm key="new" creator={null} />
          : creator ? <CreatorForm key={creator.id} creator={creator} />
            : <div className="detail-hint">{route.id ? 'Deze creator bestaat niet meer.' : 'Kies een creator in de lijst of maak een nieuwe aan.'}</div>}
      </section>
    </div>
  );
}
