import { useEffect, useRef, useState } from 'react';
import { ST } from '../lib/format.js';
import { useNav } from '../state/nav.jsx';

export function Field({ id, label, hint, children }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Seg({ value, options, onChange, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

export function Pill({ kind, children }) { return <span className={'pill' + (kind ? ' ' + kind : '')}>{children}</span>; }

export function StatusPill({ status, onlyOff }) {
  if (onlyOff && status === 'active') return null;
  const st = ST[status] || [status || '', ''];
  return <Pill kind={st[1]}>{st[0]}</Pill>;
}

/** Knop die een tweede klik binnen vijf seconden vraagt. */
export function ConfirmButton({ onConfirm, children, className = 'btn danger', disabled }) {
  const [armed, setArmed] = useState(false);
  const t = useRef(null);
  useEffect(() => () => clearTimeout(t.current), []);
  return (
    <button type="button" className={className + (armed ? ' armed' : '')} disabled={disabled} onClick={() => {
      if (armed) { setArmed(false); clearTimeout(t.current); onConfirm(); return; }
      setArmed(true);
      t.current = setTimeout(() => setArmed(false), 5000);
    }}>{armed ? 'Zeker weten?' : children}</button>
  );
}

export function GroupLink({ g }) {
  const { go, leave, route } = useNav();
  return <button type="button" className="link" onClick={() => { if (route.id !== g.id) leave(() => go('g-' + g.id)); }}>{g.name}</button>;
}

export function CreatorLink({ c, strong }) {
  const { go, leave, route } = useNav();
  return <button type="button" className={'link' + (strong ? ' strong' : '')} onClick={() => { if (route.id !== c.id) leave(() => go('c-' + c.id)); }}>{c.name}</button>;
}

export function Datalist({ id, values }) {
  return <datalist id={id}>{Array.from(new Set(values.filter(Boolean))).map(v => <option key={v} value={v} />)}</datalist>;
}
