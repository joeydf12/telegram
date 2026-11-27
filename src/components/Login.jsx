import { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { Field } from './common.jsx';

function authError(m) {
  m = String(m || '');
  if (/Invalid login/i.test(m)) return 'E-mailadres of wachtwoord klopt niet.';
  if (/not confirmed/i.test(m)) return 'Je e-mailadres is nog niet bevestigd. Klik eerst op de link in de bevestigingsmail.';
  if (/already registered/i.test(m)) return 'Er bestaat al een account met dit e-mailadres. Log in.';
  if (/Signups not allowed|not found/i.test(m)) return 'Er is geen account met dit e-mailadres.';
  if (/rate limit/i.test(m)) return 'Te veel pogingen achter elkaar. Wacht een paar minuten en probeer het opnieuw.';
  return 'Inloggen lukte niet: ' + m;
}

export default function Login({ notice }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(notice || null);

  async function auth(kind) {
    const em = email.trim();
    if (!em) { setMsg({ err: true, text: 'Vul je e-mailadres in.' }); return; }
    if (kind !== 'magic' && password.length < 6) { setMsg({ err: true, text: 'Vul je wachtwoord in (minstens 6 tekens).' }); return; }
    setBusy(true); setMsg(null);
    const redirect = location.origin + location.pathname;
    let r;
    try {
      if (kind === 'login') r = await supabase.auth.signInWithPassword({ email: em, password });
      else if (kind === 'signup') r = await supabase.auth.signUp({ email: em, password, options: { emailRedirectTo: redirect } });
      else r = await supabase.auth.signInWithOtp({ email: em, options: { emailRedirectTo: redirect, shouldCreateUser: false } });
    } catch (e) { r = { error: e }; }
    setBusy(false);
    if (r.error) setMsg({ err: true, text: authError(r.error.message) });
    else if (kind === 'signup' && !(r.data && r.data.session)) setMsg({ text: 'Account aangemaakt. Bevestig je e-mailadres via de link in je mail en log daarna in.' });
    else if (kind === 'magic') setMsg({ text: 'Check je mail. Klik op de link om in te loggen op dit apparaat.' });
  }

  return (
    <form className="panel login" noValidate onSubmit={e => { e.preventDefault(); auth('login'); }}>
      <div className="sechead"><h2>Inloggen</h2><p>Log in met je Supabase-account. Je ziet alleen je eigen groepen en creators.</p></div>
      {msg ? <div className={'notice' + (msg.err ? ' err' : '')}>{msg.text}</div> : null}
      <Field id="l-email" label="E-mailadres">
        <input id="l-email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
      </Field>
      <Field id="l-pass" label="Wachtwoord">
        <input id="l-pass" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
      </Field>
      <div className="actions">
        <button className="btn primary" type="submit" disabled={busy}>Inloggen</button>
        <button className="btn" type="button" disabled={busy} onClick={() => auth('signup')}>Account aanmaken</button>
      </div>
      <div className="sep">of</div>
      <div className="actions"><button className="btn" type="button" disabled={busy} onClick={() => auth('magic')}>Stuur me een inloglink</button></div>
    </form>
  );
}
