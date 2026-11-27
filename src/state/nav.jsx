import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { UUID } from '../lib/format.js';
import { useToast } from './toast.jsx';

export const VIEWS = ['overzicht', 'groepen', 'creators', 'instellingen'];

/** Hash-routes: #groepen, #groepen-nieuw, #g-<id>, #creators, #creators-nieuw, #c-<id>, #instellingen. */
function parse(hash) {
  const h = hash.replace(/^#/, '');
  let m;
  if ((m = /^g-(.+)$/.exec(h)) && UUID.test(m[1])) return { view: 'groepen', id: m[1].toLowerCase() };
  if ((m = /^c-(.+)$/.exec(h)) && UUID.test(m[1])) return { view: 'creators', id: m[1].toLowerCase() };
  if (h === 'groepen-nieuw') return { view: 'groepen', isNew: true };
  if (h === 'creators-nieuw') return { view: 'creators', isNew: true };
  return { view: VIEWS.includes(h) ? h : 'overzicht' };
}

const NavCtx = createContext(null);

export function NavProvider({ children }) {
  const [route, setRoute] = useState(() => parse(location.hash));
  const toast = useToast();
  const dirty = useRef(false);
  const armed = useRef(false);
  const armTimer = useRef(null);

  useEffect(() => {
    const on = () => { setRoute(parse(location.hash)); dirty.current = false; };
    window.addEventListener('hashchange', on);
    const before = e => { if (dirty.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', before);
    return () => { window.removeEventListener('hashchange', on); window.removeEventListener('beforeunload', before); };
  }, []);

  const go = useCallback(h => {
    if (location.hash === '#' + h) setRoute(parse(location.hash));
    else location.hash = h;
    window.scrollTo(0, 0);
  }, []);

  // niet-opgeslagen wijzigingen: eerste klik waarschuwt, tweede klik gaat door
  const leave = useCallback(fn => {
    if (!dirty.current || armed.current) { armed.current = false; dirty.current = false; fn(); return; }
    armed.current = true;
    toast('Je hebt wijzigingen die nog niet zijn opgeslagen. Klik nog een keer om ze weg te gooien, of sla eerst op.', 'err');
    clearTimeout(armTimer.current);
    armTimer.current = setTimeout(() => { armed.current = false; }, 5000);
  }, [toast]);

  const setDirty = useCallback(v => { dirty.current = !!v; }, []);
  const value = useMemo(() => ({ route, go, leave, setDirty, dirty }), [route, go, leave, setDirty]);
  return <NavCtx.Provider value={value}>{children}</NavCtx.Provider>;
}

export const useNav = () => useContext(NavCtx);

/** Laat Ctrl+S de functie van het open formulier aanroepen. */
export function useSaveShortcut(fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const on = () => ref.current();
    window.addEventListener('app:save', on);
    return () => window.removeEventListener('app:save', on);
  }, []);
}
