import { createContext, useCallback, useContext, useMemo, useState } from 'react';

/** Filters en sorteringen die blijven staan als je van tabblad wisselt. */
const DEFAULTS = {
  cq: '', multiOnly: false, hideClosed: false, mSort: 'count',
  q: '', gStatus: 'all', gSort: 'name',
  crq: '', cFilter: 'all', cSort: 'name',
  impText: ''
};

const UiCtx = createContext(null);

export function UiProvider({ children }) {
  const [ui, setUi] = useState(DEFAULTS);
  const set = useCallback((k, v) => setUi(s => ({ ...s, [k]: v })), []);
  const value = useMemo(() => ({ ui, set }), [ui, set]);
  return <UiCtx.Provider value={value}>{children}</UiCtx.Provider>;
}

export const useUi = () => useContext(UiCtx);
