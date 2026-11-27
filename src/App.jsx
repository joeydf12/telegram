import { useEffect, useState } from 'react';
import { supabase, configMissing } from './lib/supabase.js';
import { errText } from './lib/format.js';
import { ToastProvider } from './state/toast.jsx';
import { NavProvider, useNav, VIEWS } from './state/nav.jsx';
import { DataProvider, useData } from './state/data.jsx';
import { UiProvider } from './state/ui.jsx';
import Login from './components/Login.jsx';
import Overview from './views/Overview.jsx';
import Groups from './views/Groups.jsx';
import Creators from './views/Creators.jsx';
import Settings from './views/Settings.jsx';

const LABEL = { overzicht: 'Overzicht', groepen: 'Groepen', creators: 'Creators', instellingen: 'Instellingen' };

function Header({ session, children }) {
  return (
    <header className="top">
      <div>
        <h1>Telegram Groepenoverzicht</h1>
        <p className="sub">Eigenaar, entree, content en creators per groep.</p>
      </div>
      {session ? children : null}
    </header>
  );
}

function SyncBar({ session }) {
  const { status, busy, last, run } = useData();
  const { leave } = useNav();
  let cls = 'good', t;
  if (busy) { cls = 'warn'; t = 'Bezig met opslaan…'; }
  else if (status === 'error') { cls = 'crit'; t = 'Geen verbinding'; }
  else if (last) t = 'Bijgewerkt ' + new Date(last).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
  else { cls = 'warn'; t = 'Verbinden…'; }
  return (
    <div className="sync">
      <span className={'dot ' + cls} /><span>{t}</span>
      {status === 'ready' ? <button className="btn small" onClick={() => run(async () => {}, 'Bijgewerkt.')}>Verversen</button> : null}
      <span className="who" title={session.user.email}>{session.user.email}</span>
      <button className="btn small" onClick={() => leave(() => supabase.auth.signOut())}>Uitloggen</button>
    </div>
  );
}

function Tabs() {
  const { data, status } = useData();
  const { route, go, leave } = useNav();
  const n = { groepen: data.groups.length, creators: data.creators.length };
  return (
    <nav className="tabs" aria-label="Onderdelen">
      {VIEWS.map(v => (
        <a key={v} href={'#' + v} aria-current={route.view === v ? 'page' : undefined}
          onClick={e => { e.preventDefault(); leave(() => go(v)); }}>
          {LABEL[v]}{status === 'ready' && n[v] != null ? <span className="count">{n[v]}</span> : null}
        </a>
      ))}
    </nav>
  );
}

function ErrorPanel() {
  const { error, start } = useData();
  const e = error || {};
  return (
    <div className="panel">
      <h2>Geen toegang tot de database</h2>
      <p>{errText(e)}</p>
      {e.pg === 'PGRST106' ? (
        <div className="setup"><ol>
          <li>Open je project in Supabase.</li>
          <li>Ga naar Project Settings, Data API.</li>
          <li>Voeg <code className="k">telegram_dashboard</code> toe bij Exposed schemas en sla op.</li>
          <li>Kom terug en kies Opnieuw proberen.</li>
        </ol></div>
      ) : null}
      <p className="muted small">Technische code: <code className="k">{e.pg || e.code || 'onbekend'}</code></p>
      <div className="actions"><button className="btn primary" onClick={start}>Opnieuw proberen</button></div>
    </div>
  );
}

function Shortcuts() {
  const { route, go, leave } = useNav();
  useEffect(() => {
    const on = e => {
      const tag = (e.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea' || tag === 'select';
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
        if (document.getElementById('gform') || document.getElementById('cform')) { e.preventDefault(); window.dispatchEvent(new Event('app:save')); }
        return;
      }
      if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) {
        const s = document.querySelector('[data-search]');
        if (s) { e.preventDefault(); s.focus(); }
        return;
      }
      if (e.key === 'Escape') {
        if (typing && e.target.type === 'search' && e.target.value) return;
        if (route.view === 'groepen' && (route.id || route.isNew)) leave(() => go('groepen'));
        else if (route.view === 'creators' && (route.id || route.isNew)) leave(() => go('creators'));
      }
    };
    document.addEventListener('keydown', on);
    return () => document.removeEventListener('keydown', on);
  }, [route, go, leave]);
  return null;
}

function Main() {
  const { status } = useData();
  const { route } = useNav();
  const { ix } = useData();
  useEffect(() => {
    const base = 'Telegram Groepenoverzicht';
    const item = route.id ? (route.view === 'groepen' ? ix.gById.get(route.id) : ix.cById.get(route.id)) : null;
    document.title = item ? item.name + ' · ' + base : base;
  }, [route, ix]);
  if (status === 'loading') return <p className="loading">Gegevens ophalen…</p>;
  if (status === 'error') return <ErrorPanel />;
  const View = { overzicht: Overview, groepen: Groups, creators: Creators, instellingen: Settings }[route.view];
  return <View />;
}

function SignedIn({ session }) {
  return (
    <NavProvider>
      <DataProvider>
        <UiProvider>
          <Shortcuts />
          <Header session={session}><SyncBar session={session} /></Header>
          <Tabs />
          <main><Main /></main>
          <footer className="foot"><span><kbd>/</kbd> zoeken</span><span><kbd>Esc</kbd> detail sluiten</span><span><kbd>Ctrl</kbd>+<kbd>S</kbd> opslaan</span></footer>
        </UiProvider>
      </DataProvider>
    </NavProvider>
  );
}

function ConfigMissing() {
  return (
    <div className="panel">
      <h2>Supabase is niet ingesteld</h2>
      <p>De variabelen <code className="k">VITE_SUPABASE_URL</code> en <code className="k">VITE_SUPABASE_PUBLISHABLE_KEY</code> ontbreken.</p>
      <p className="muted">Lokaal zet je ze in een <code className="k">.env</code>-bestand. Op Vercel zet je ze onder Settings, Environment Variables en deploy je opnieuw.</p>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(undefined);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (configMissing) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session || null));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s || null);
      if (event === 'SIGNED_OUT') setNotice({ text: 'Je bent uitgelogd.' });
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <ToastProvider>
      <div className="app">
        {configMissing ? <><Header /><ConfigMissing /></>
          : session === undefined ? <><Header /><p className="loading">Laden…</p></>
            : !session ? <><Header /><Login notice={notice} /></>
              : <SignedIn key={session.user.id} session={session} />}
      </div>
    </ToastProvider>
  );
}
