import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { fetchAll, addMember, removeMember } from '../lib/supabase.js';
import { buildIndex, EMPTY } from '../lib/model.js';
import { errText } from '../lib/format.js';
import { useToast } from './toast.jsx';
import { useNav } from './nav.jsx';

const DataCtx = createContext(null);

export function DataProvider({ children }) {
  const toast = useToast();
  const { dirty } = useNav();
  const [data, setData] = useState(EMPTY);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(0);
  const [last, setLast] = useState(null);
  const busyRef = useRef(0);

  const load = useCallback(async () => {
    const d = await fetchAll();
    setData(d); setLast(Date.now()); setStatus('ready'); setError(null);
    return d;
  }, []);

  const start = useCallback(() => {
    setStatus('loading');
    load().catch(e => { console.error(e); setError(e); setStatus('error'); });
  }, [load]);

  useEffect(() => { start(); }, [start]);

  // terug naar het tabblad: stil verversen als het langer dan een minuut geleden is
  useEffect(() => {
    const on = () => {
      if (document.visibilityState === 'visible' && status === 'ready' && !busyRef.current && !dirty.current && Date.now() - (last || 0) > 60000) load().catch(() => {});
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [status, last, load, dirty]);

  /** Voert een wijziging uit, laadt daarna alles opnieuw en toont een melding. Geeft true bij succes. */
  const run = useCallback(async (fn, ok, opts) => {
    if (busyRef.current && !(opts && opts.force)) { toast('Even wachten, er wordt nog opgeslagen.'); return false; }
    busyRef.current++; setBusy(b => b + 1);
    try {
      const r = await fn();
      await load();
      if (ok) toast(typeof ok === 'function' ? ok(r) : ok);
      return true;
    } catch (e) {
      console.error(e);
      toast(errText(e), 'err');
      return false;
    } finally {
      busyRef.current--; setBusy(b => b - 1);
    }
  }, [load, toast]);

  const ix = useMemo(() => buildIndex(data), [data]);

  // vakje in de matrix: meteen tonen, daarna opslaan
  const toggleMember = useCallback((gid, cid) => {
    const on = ix.member.has(gid + '|' + cid);
    const g = ix.gById.get(gid), c = ix.cById.get(cid);
    setData(d => ({ ...d, gc: on ? d.gc.filter(x => !(x.group_id === gid && x.creator_id === cid)) : [...d.gc, { group_id: gid, creator_id: cid }] }));
    const msg = c && g ? (on ? `${c.name} uit ${g.name} gehaald.` : `${c.name} toegevoegd aan ${g.name}.`) : null;
    return run(() => on ? removeMember(gid, cid) : addMember(gid, cid, ''), msg, { force: true })
      .then(ok => { if (!ok) load().catch(() => {}); });
  }, [ix, run, load]);

  const value = useMemo(() => ({ data, ix, status, error, busy, last, load, start, run, toggleMember }),
    [data, ix, status, error, busy, last, load, start, run, toggleMember]);
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

export const useData = () => useContext(DataCtx);
