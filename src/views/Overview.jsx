import { useMemo } from 'react';
import { useData } from '../state/data.jsx';
import { useNav } from '../state/nav.jsx';
import { useUi } from '../state/ui.jsx';
import { eur, monthlyOf, safeUrl, ST, byName } from '../lib/format.js';
import { CreatorLink, GroupLink, Pill } from '../components/common.jsx';

function EmptyState() {
  const { go } = useNav();
  return (
    <div className="empty">
      <h2>Nog niets in je overzicht</h2>
      <p>Maak je eerste Telegram-groep aan, of importeer een lijst. Daarna zie je hier per creator in welke groepen die zit, welke groepen elkaar overlappen en wat je per creator betaalt.</p>
      <div className="actions">
        <button className="btn primary" onClick={() => go('groepen-nieuw')}>Eerste groep toevoegen</button>
        <button className="btn" onClick={() => go('instellingen')}>Bestand importeren</button>
      </div>
    </div>
  );
}

function Stats() {
  const { data, ix } = useData();
  let monthly = 0, once = 0, active = 0;
  data.groups.forEach(g => {
    if (g.status === 'closed') return;
    if (g.status !== 'paused') active++;
    monthly += monthlyOf(g);
    if (g.entry_fee_period === 'one_time') once += Number(g.entry_fee) || 0;
  });
  const multi = data.creators.filter(c => ix.gsOf(c.id) >= 2).length;
  return (
    <div className="strip">
      <div><div className="v">{active}<span className="muted small"> / {data.groups.length}</span></div><div className="l">Actieve groepen</div></div>
      <div><div className="v">{data.creators.length}</div><div className="l">Creators</div></div>
      <div><div className="v">{multi}</div><div className="l">In 2+ groepen</div></div>
      <div><div className="v">{eur.format(monthly)}</div><div className="l">Entree per maand</div></div>
      <div><div className="v">{eur.format(monthly * 12)}</div><div className="l">Per jaar</div></div>
      <div><div className="v">{eur.format(once)}</div><div className="l">Eenmalige entree</div></div>
    </div>
  );
}

function Chips({ list, render }) {
  return (
    <div className="chips">
      {list.slice(0, 8).map(x => <span key={x.id} className="chip plain">{render(x)}</span>)}
      {list.length > 8 ? <span className="muted small">en nog {list.length - 8}</span> : null}
    </div>
  );
}

function Issues() {
  const { data, ix } = useData();
  const live = data.groups.filter(g => g.status !== 'closed');
  const out = [];
  const dup = data.creators.filter(c => ix.dupes.has(c.id));
  const noCreators = live.filter(g => !ix.nOf(g.id));
  const orphans = data.creators.filter(c => !ix.gsOf(c.id));
  const noLink = live.filter(g => !safeUrl(g.telegram_url));
  const cr = c => <><CreatorLink c={c} />{c.telegram_handle ? <span className="rel">{c.telegram_handle}</span> : null}</>;
  const gr = g => <GroupLink g={g} />;
  if (dup.length) out.push(['Mogelijk dubbele creators', 'warn', dup, 'Zelfde naam of handle. Open er één en kies Samenvoegen als het dezelfde persoon is.', cr]);
  if (noCreators.length) out.push(['Groepen zonder creators', 'warn', noCreators, '', gr]);
  if (orphans.length) out.push(['Creators in geen enkele groep', '', orphans, '', cr]);
  if (noLink.length) out.push(['Groepen zonder Telegram-link', '', noLink, '', gr]);
  if (!out.length) return null;
  return (
    <section className="panel">
      <div className="sechead"><h2>Aandachtspunten</h2></div>
      <div className="issues">
        {out.map(([title, kind, list, hint, render]) => (
          <div className="issue" key={title}>
            <div className="ih">{title}<Pill kind={kind}>{list.length}</Pill></div>
            {hint ? <p className="muted small">{hint}</p> : null}
            <Chips list={list} render={render} />
          </div>
        ))}
      </div>
    </section>
  );
}

function Matrix() {
  const { data, ix, toggleMember } = useData();
  const { ui } = useUi();
  const groups = data.groups.filter(g => !ui.hideClosed || g.status !== 'closed');
  const rows = useMemo(() => {
    const qq = ui.cq.trim().toLowerCase();
    return data.creators.map(c => ({ c, n: ix.gsOf(c.id) }))
      .filter(r => (!ui.multiOnly || r.n >= 2) && (!qq || (r.c.name + ' ' + (r.c.telegram_handle || '')).toLowerCase().includes(qq)))
      .sort((a, b) => (ui.mSort === 'count' ? b.n - a.n : 0) || byName(a.c, b.c));
  }, [data.creators, ix, ui.cq, ui.multiOnly, ui.mSort]);

  if (!data.creators.length) return <p className="muted pad">Nog geen creators. Voeg ze toe bij een groep of via importeren.</p>;
  if (!groups.length) return <p className="muted pad">Geen groepen om te tonen.</p>;
  if (!rows.length) return <p className="muted pad">Geen creators gevonden met dit filter.</p>;
  return (
    <div className="matrix-wrap">
      <table className="matrix">
        <thead>
          <tr>
            <th className="sticky" scope="col">Creator</th>
            {groups.map(g => (
              <th key={g.id} className="gh" scope="col" title={g.name}>
                <GroupLink g={g} />
                {g.status !== 'active' && ST[g.status] ? <span className="st">{ST[g.status][0]}</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ c, n }) => (
            <tr key={c.id}>
              <th className="sticky" scope="row">
                <CreatorLink c={c} strong /><Pill kind={n >= 2 ? 'accent' : ''}>{n}</Pill>
                {c.telegram_handle ? <div className="handle">{c.telegram_handle}</div> : null}
              </th>
              {groups.map(g => {
                const on = ix.member.has(g.id + '|' + c.id);
                const lbl = on ? `${c.name} uit ${g.name} halen` : `${c.name} toevoegen aan ${g.name}`;
                return (
                  <td key={g.id}>
                    <button type="button" className="cellbtn" aria-pressed={on} aria-label={lbl} title={lbl} onClick={() => toggleMember(g.id, c.id)}>
                      <span className={'mk' + (on ? (n === 1 ? ' solo' : '') : ' off')} />
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th className="sticky" scope="row">Creators · uniek</th>
            {groups.map(g => <td key={g.id} className="num">{ix.nOf(g.id)} · {ix.uniqOf(g.id)}</td>)}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function Value() {
  const { data, ix } = useData();
  const paid = data.groups.filter(g => g.status !== 'closed' && monthlyOf(g) > 0)
    .map(g => { const n = ix.nOf(g.id), m = monthlyOf(g); return { g, m, n, u: ix.uniqOf(g.id), pc: n ? m / n : null }; })
    .sort((a, b) => b.m - a.m);
  if (!paid.length) return null;
  const max = paid[0].m || 1;
  return (
    <section className="stack tight">
      <div className="sechead"><h2>Wat je per groep betaalt</h2><p>Omgerekend naar een bedrag per maand. Uniek zijn de creators die je nergens anders hebt; zonder unieke creators is een groep makkelijker te missen.</p></div>
      <div className="panel flush"><div className="tbl"><table>
        <thead><tr><th>Groep</th><th className="r">Per maand</th><th className="barcell" aria-hidden="true" /><th className="r">Creators</th><th className="r">Uniek</th><th className="r">Per creator</th></tr></thead>
        <tbody>
          {paid.map(r => (
            <tr key={r.g.id}>
              <td><GroupLink g={r.g} /></td>
              <td className="r">{eur.format(r.m)}</td>
              <td className="barcell" aria-hidden="true"><div className="bar" style={{ width: Math.max(2, Math.round(r.m / max * 100)) + '%' }} /></td>
              <td className="r">{r.n}</td>
              <td className="r">{r.n && !r.u ? <Pill kind="warn">0</Pill> : r.u}</td>
              <td className="r">{r.pc == null ? '—' : eur.format(r.pc)}</td>
            </tr>
          ))}
        </tbody>
      </table></div></div>
    </section>
  );
}

function Overlap() {
  const { data, ix } = useData();
  const list = useMemo(() => {
    const pairs = new Map();
    data.creators.forEach(c => {
      const gs = (ix.gOfC.get(c.id) || []).filter(id => { const g = ix.gById.get(id); return g && g.status !== 'closed'; }).sort();
      for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
        const k = gs[i] + '|' + gs[j];
        if (!pairs.has(k)) pairs.set(k, []);
        pairs.get(k).push(c.id);
      }
    });
    const out = [];
    pairs.forEach((cs, k) => {
      const [ia, ib] = k.split('|'), a = ix.gById.get(ia), b = ix.gById.get(ib);
      const small = Math.min(ix.nOf(a.id), ix.nOf(b.id)) || 1;
      out.push({ k, a, b, cs, pct: Math.round(cs.length / small * 100) });
    });
    return out.sort((x, y) => y.pct - x.pct || y.cs.length - x.cs.length);
  }, [data.creators, ix]);
  if (!list.length) return null;
  return (
    <section className="stack tight">
      <div className="sechead"><h2>Overlap tussen groepen</h2><p>Groepen die veel dezelfde creators hebben. Het percentage is het deel van de kleinste groep dat ook in de andere zit.</p></div>
      <div className="panel flush"><div className="tbl"><table>
        <thead><tr><th>Groepen</th><th className="r">Gedeeld</th><th className="r">Overlap</th><th>Creators</th></tr></thead>
        <tbody>
          {list.slice(0, 15).map(r => (
            <tr key={r.k}>
              <td><GroupLink g={r.a} /> ↔ <GroupLink g={r.b} /></td>
              <td className="r">{r.cs.length}</td>
              <td className="r"><Pill kind={r.pct >= 75 ? 'warn' : r.pct >= 40 ? 'accent' : ''}>{r.pct}%</Pill></td>
              <td className="muted small">{r.cs.slice(0, 4).map(id => ix.cById.get(id).name).join(', ')}{r.cs.length > 4 ? ' +' + (r.cs.length - 4) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {list.length > 15 ? <p className="muted small" style={{ padding: '6px 10px' }}>En nog {list.length - 15} paren met minder overlap.</p> : null}
      </div>
    </section>
  );
}

function Links() {
  const { data, ix } = useData();
  const list = data.links.filter(l => ix.gById.get(l.group_a) && ix.gById.get(l.group_b));
  if (!list.length) return null;
  return (
    <section className="stack tight">
      <div className="sechead"><h2>Gekoppelde groepen</h2></div>
      <div className="chips">
        {list.map(l => (
          <span key={l.id} className="chip plain">
            <GroupLink g={ix.gById.get(l.group_a)} />&nbsp;↔&nbsp;<GroupLink g={ix.gById.get(l.group_b)} />
            {l.relation ? <span className="rel">{l.relation}</span> : null}
          </span>
        ))}
      </div>
    </section>
  );
}

export default function Overview() {
  const { data } = useData();
  const { ui, set } = useUi();
  if (!data.groups.length && !data.creators.length) return <EmptyState />;
  return (
    <div className="stack">
      <Stats />
      <Issues />
      <section className="stack tight">
        <div className="toolbar">
          <div className="sechead"><h2>Wie zit waar</h2><p>Elke rij is een creator, elke kolom een groep. Klik op een vakje om iemand toe te voegen of weg te halen. Groen betekent: alleen in deze groep te vinden.</p></div>
          <div className="actions">
            <input id="cq" data-search type="search" placeholder="Zoek creator" aria-label="Zoek creator" value={ui.cq} onChange={e => set('cq', e.target.value)} />
            <select className="compact" aria-label="Sorteren" value={ui.mSort} onChange={e => set('mSort', e.target.value)}>
              <option value="count">Meeste groepen eerst</option><option value="name">Op naam</option>
            </select>
            <label className="check"><input type="checkbox" checked={ui.multiOnly} onChange={e => set('multiOnly', e.target.checked)} /> Alleen 2+ groepen</label>
            <label className="check"><input type="checkbox" checked={ui.hideClosed} onChange={e => set('hideClosed', e.target.checked)} /> Opgeheven verbergen</label>
          </div>
        </div>
        <Matrix />
      </section>
      <Value />
      <Overlap />
      <Links />
    </div>
  );
}
