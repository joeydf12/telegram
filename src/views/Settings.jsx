import { useState } from 'react';
import { useData } from '../state/data.jsx';
import { useNav } from '../state/nav.jsx';
import { useUi } from '../state/ui.jsx';
import { useToast } from '../state/toast.jsx';
import { supabase, q } from '../lib/supabase.js';
import { eur, FTYPES, PER, download, today } from '../lib/format.js';
import { parseImport, runImport, importSummary, TEMPLATE_CSV, TEMPLATE_JSON } from '../lib/importer.js';
import { exportData, exportCsv } from '../lib/exporter.js';
import { ConfirmButton, Field, Pill } from '../components/common.jsx';

const splitOpts = s => s.split(',').map(x => x.trim()).filter(Boolean);

function FieldRow({ f, index, count, onMove }) {
  const { run } = useData();
  const toast = useToast();
  const [label, setLabel] = useState(f.label);
  const [type, setType] = useState(f.field_type);
  const [opts, setOpts] = useState((Array.isArray(f.options) ? f.options : []).join(', '));
  async function save() {
    if (!label.trim()) { toast('Het veld heeft een naam nodig.', 'err'); return; }
    const o = type === 'select' ? splitOpts(opts) : null;
    if (type === 'select' && !o.length) { toast('Vul de keuzes in, gescheiden door komma’s.', 'err'); return; }
    await run(() => q(supabase.from('field_definitions').update({ label: label.trim(), field_type: type, options: o }).eq('id', f.id)), 'Veld opgeslagen.');
  }
  return (
    <div className="frow">
      <Field id={'fl-' + f.id} label="Naam"><input id={'fl-' + f.id} type="text" autoComplete="off" value={label} onChange={e => setLabel(e.target.value)} /></Field>
      <Field id={'ft-' + f.id} label="Soort">
        <select id={'ft-' + f.id} value={type} onChange={e => setType(e.target.value)}>{Object.keys(FTYPES).map(k => <option key={k} value={k}>{FTYPES[k]}</option>)}</select>
      </Field>
      <div className="field" hidden={type !== 'select'}>
        <label htmlFor={'fo-' + f.id}>Keuzes (met komma’s)</label>
        <input id={'fo-' + f.id} type="text" autoComplete="off" value={opts} onChange={e => setOpts(e.target.value)} />
      </div>
      <div className="actions">
        <button className="btn icon" aria-label="Omhoog" disabled={index === 0} onClick={() => onMove(index, -1)}>↑</button>
        <button className="btn icon" aria-label="Omlaag" disabled={index === count - 1} onClick={() => onMove(index, 1)}>↓</button>
        <button className="btn" onClick={save}>Opslaan</button>
        <ConfirmButton onConfirm={() => run(() => q(supabase.from('field_definitions').delete().eq('id', f.id)), 'Veld verwijderd, inclusief de ingevulde waarden.')}>Verwijderen</ConfirmButton>
      </div>
    </div>
  );
}

function Fields() {
  const { data, run } = useData();
  const toast = useToast();
  const [label, setLabel] = useState('');
  const [type, setType] = useState('text');
  const [opts, setOpts] = useState('');

  async function add() {
    const l = label.trim();
    if (!l) { toast('Geef het veld een naam.', 'err'); return; }
    if (data.fields.some(f => f.label.toLowerCase() === l.toLowerCase())) { toast('Er is al een veld met deze naam.', 'err'); return; }
    const o = type === 'select' ? splitOpts(opts) : null;
    if (type === 'select' && !o.length) { toast('Vul de keuzes in, gescheiden door komma’s.', 'err'); return; }
    const order = data.fields.reduce((m, f) => Math.max(m, f.sort_order || 0), 0) + 1;
    if (await run(() => q(supabase.from('field_definitions').insert({ label: l, field_type: type, options: o, sort_order: order })), 'Veld toegevoegd. Het staat nu bij elke groep.')) {
      setLabel(''); setType('text'); setOpts('');
    }
  }
  function move(i, dir) {
    const ids = data.fields.map(f => f.id), j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    run(() => Promise.all(ids.map((id, k) => q(supabase.from('field_definitions').update({ sort_order: k + 1 }).eq('id', id)))));
  }

  return (
    <section className="panel">
      <div className="sechead"><h2>Eigen velden</h2><p>Velden die je hier toevoegt verschijnen meteen bij elke groep, en je kunt erop zoeken in de groepenlijst. Met de pijltjes bepaal je de volgorde.</p></div>
      {data.fields.length
        ? data.fields.map((f, i) => <FieldRow key={f.id + f.label + f.field_type + JSON.stringify(f.options)} f={f} index={i} count={data.fields.length} onMove={move} />)
        : <p className="muted">Nog geen eigen velden.</p>}
      <div className="frow">
        <Field id="nf-label" label="Nieuw veld"><input id="nf-label" type="text" autoComplete="off" placeholder="Bijv. Taal of Laatste betaling" value={label} onChange={e => setLabel(e.target.value)} /></Field>
        <Field id="nf-type" label="Soort">
          <select id="nf-type" value={type} onChange={e => setType(e.target.value)}>{Object.keys(FTYPES).map(k => <option key={k} value={k}>{FTYPES[k]}</option>)}</select>
        </Field>
        <div className="field" hidden={type !== 'select'}>
          <label htmlFor="nf-opts">Keuzes (met komma’s)</label>
          <input id="nf-opts" type="text" autoComplete="off" placeholder="Bijv. NL, EN, DE" value={opts} onChange={e => setOpts(e.target.value)} />
        </div>
        <div className="actions"><button className="btn primary" onClick={add}>Veld toevoegen</button></div>
      </div>
    </section>
  );
}

function Preview({ p, onRun }) {
  const { data } = useData();
  if (!p) return <p className="muted small">Nog niets gecontroleerd.</p>;
  if (p.error) return <div className="notice err">{p.error}</div>;
  const existing = new Set(data.groups.map(x => x.name.toLowerCase()));
  const extra = importSummary(p);
  return (
    <div className="stack tight">
      <p><strong className="num">{p.groups.length}</strong> groepen ({p.fresh} nieuw), <strong className="num">{p.creators}</strong> unieke creators, <strong className="num">{p.placements}</strong> plaatsingen van creators in groepen{extra.length ? ', ' + extra.join(', ') : ''}.</p>
      {p.newFields.length ? <p className="muted small">Nieuwe eigen velden: {p.newFields.join(', ')}</p> : null}
      {p.ignored.length ? <p className="muted small">Overgeslagen kolommen: {p.ignored.join(', ')}</p> : null}
      {p.groups.length ? (
        <div className="tbl"><table>
          <thead><tr><th>Groep</th><th>Entree</th><th>Creators</th></tr></thead>
          <tbody>
            {p.groups.slice(0, 6).map((g, i) => (
              <tr key={i}>
                <td>{g.name}{existing.has(g.name.toLowerCase()) ? <Pill>bestaat al</Pill> : null}</td>
                <td>{g.entry_fee ? eur.format(Number(g.entry_fee)) + ' ' + (PER[g.entry_fee_period] || '') : '—'}</td>
                <td>{g.creators.map(c => c.name).join(', ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      ) : null}
      {p.groups.length > 6 ? <p className="muted small">En nog {p.groups.length - 6} groepen.</p> : null}
      <p className="muted small">Bestaande groepen worden niet overschreven. Er komen alleen ontbrekende creators, eigen velden en koppelingen bij.</p>
      <div className="actions"><button className="btn primary" disabled={!p.groups.length && !p.loose.length} onClick={onRun}>Importeren</button></div>
    </div>
  );
}

function Import() {
  const { data, run } = useData();
  const { ui, set } = useUi();
  const toast = useToast();
  const [p, setP] = useState(null);

  function check(text) {
    if (!text.trim()) { setP(null); toast('Kies een bestand of plak eerst je gegevens.', 'err'); return; }
    try { setP(parseImport(text, data)); } catch (e) { setP({ error: e.message || 'Het bestand kon niet worden gelezen.' }); }
  }
  async function go() {
    let res = null;
    const ok = await run(async () => { res = await runImport(p, data); },
      () => res ? `${res.groups_added} groepen, ${res.creators_added} creators en ${res.links_added} plaatsingen toegevoegd.` : 'Import klaar.');
    if (ok) { setP(null); set('impText', ''); }
  }

  return (
    <section className="panel">
      <div className="sechead"><h2>Importeren</h2><p>Kies een bestand of plak de tekst. Bestaande groepen en creators worden herkend op naam of handle en niet dubbel aangemaakt. Een volledige export kun je hier ook weer inlezen.</p></div>
      <div className="grid2">
        <Field id="imp-file" label="Bestand (CSV of JSON)">
          <input id="imp-file" type="file" accept=".csv,.json,.txt,.tsv" onChange={e => {
            const file = e.target.files && e.target.files[0];
            if (file) file.text().then(t => { set('impText', t); check(t); }).catch(() => toast('Het bestand kon niet worden gelezen.', 'err'));
          }} />
        </Field>
      </div>
      <Field id="imp-text" label="Of plak hier je gegevens">
        <textarea id="imp-text" rows={6} placeholder="groep;link;eigenaar;status;entree;periode;content;frequentie;leden;creators" value={ui.impText} onChange={e => set('impText', e.target.value)} />
      </Field>
      <div className="actions">
        <button className="btn" onClick={() => check(ui.impText)}>Controleren</button>
        <button className="btn" onClick={() => { download('voorbeeld-groepen.csv', TEMPLATE_CSV, 'text/csv;charset=utf-8'); toast('Bestand gedownload.'); }}>Voorbeeld-CSV downloaden</button>
        <button className="btn" onClick={() => { download('voorbeeld-groepen.json', TEMPLATE_JSON, 'application/json'); toast('Bestand gedownload.'); }}>Voorbeeld-JSON downloaden</button>
      </div>
      <Preview p={p} onRun={go} />
      <details>
        <summary>Welke kolommen worden herkend?</summary>
        <p className="muted small" style={{ marginTop: 8 }}>
          groep (verplicht), link, eigenaar, status (actief, gepauzeerd of opgeheven), entree, periode (maand, jaar of eenmalig), content, frequentie, leden, notities en creators.
          Kolommen met de naam van een eigen veld worden in dat veld gezet. Zet meerdere creators in één cel, gescheiden door | of ;, bijvoorbeeld <code className="k">Sam @sam | Noor @noor</code>.
          Andere kolommen worden overgeslagen. Bij JSON gebruik je <code className="k">{'{"groups":[…]}'}</code> met per groep een lijst <code className="k">creators</code>,
          en optioneel <code className="k">fields</code>, <code className="k">links</code> en <code className="k">field_definitions</code>.
        </p>
      </details>
    </section>
  );
}

function Export() {
  const { data, ix } = useData();
  const toast = useToast();
  return (
    <section className="panel">
      <div className="sechead"><h2>Exporteren</h2><p>De volledige export bevat groepen, creators, rollen, links naar andere platforms, eigen velden en koppelingen tussen groepen. Die kun je later weer importeren. De CSV opent in Excel of Numbers.</p></div>
      <div className="actions">
        <button className="btn" onClick={() => { download(`telegram-groepen-${today()}.json`, JSON.stringify(exportData(data, ix), null, 2), 'application/json'); toast('Bestand gedownload.'); }}>Volledige export (JSON)</button>
        <button className="btn" onClick={() => { download(`telegram-groepen-${today()}.csv`, exportCsv(data, ix), 'text/csv;charset=utf-8'); toast('Bestand gedownload.'); }}>Groepen als CSV</button>
      </div>
    </section>
  );
}

function Reset() {
  const { run } = useData();
  const { go } = useNav();
  const [confirm, setConfirm] = useState('');
  async function wipe() {
    // RLS zorgt dat alleen jouw eigen rijen worden geraakt; de rest verdwijnt via cascade
    const ok = await run(async () => {
      await q(supabase.from('groups').delete().not('id', 'is', null));
      await q(supabase.from('creators').delete().not('id', 'is', null));
      await q(supabase.from('field_definitions').delete().not('id', 'is', null));
    }, 'Alle gegevens in dit dashboard zijn gewist.');
    if (ok) { setConfirm(''); go('overzicht'); }
  }
  return (
    <section className="panel danger-zone">
      <div className="sechead"><h2>Alle gegevens wissen</h2><p>Wist al jouw groepen, creators, koppelingen en eigen velden in dit dashboard. Gegevens van andere accounts en andere apps blijven staan. Dit kan niet ongedaan worden gemaakt, dus maak eerst een volledige export.</p></div>
      <div className="grid2">
        <Field id="reset-confirm" label="Typ VERWIJDER om te bevestigen">
          <input id="reset-confirm" type="text" autoComplete="off" placeholder="VERWIJDER" value={confirm} onChange={e => setConfirm(e.target.value)} />
        </Field>
      </div>
      <div className="actions"><button className="btn danger" disabled={confirm.trim() !== 'VERWIJDER'} onClick={wipe}>Alles in dit dashboard wissen</button></div>
    </section>
  );
}

export default function Settings() {
  return <div className="stack"><Fields /><Import /><Export /><Reset /></div>;
}
