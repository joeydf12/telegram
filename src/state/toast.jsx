import { createContext, useCallback, useContext, useRef, useState } from 'react';

const ToastCtx = createContext(() => {});

export function ToastProvider({ children }) {
  const [t, setT] = useState(null);
  const timer = useRef(null);
  const toast = useCallback((msg, kind) => {
    if (!msg) return;
    setT({ msg, kind });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setT(null), kind === 'err' ? 7000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div id="toast" role="status" aria-live="polite" hidden={!t} className={t && t.kind === 'err' ? 'err' : ''}>{t ? t.msg : ''}</div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
