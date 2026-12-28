import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import Activity from '../components/Activity';
import { ErrorText, Loading, formatDate, useLoad } from '../components/ui';
import { openSso } from './Login';

const labels = {
  enable: 'Set up authenticator', disable: 'Remove authenticator', codes: 'Generate recovery codes',
  link: 'Connect single sign-on', unlink: 'Disconnect single sign-on',
};
type Action = keyof typeof labels;
const methods: Record<string, string> = {
  signup: 'Account creation', password: 'Password', password_mfa: 'Password and MFA', sso: 'SSO', sso_mfa: 'SSO and MFA',
};

export default function Security() {
  const {user, signOut} = useAuth();
  const security = useLoad(api.security, []);
  const sessions = useLoad(api.sessions, []);
  const history = useLoad(api.audit, []);
  const [action, setAction] = useState<Action | null>(null);
  const [enrollment, setEnrollment] = useState<Awaited<ReturnType<typeof api.startMfa>> | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const state = security.data;

  function select(next: Action | null) {
    setAction(next); setEnrollment(null); setPassword(''); setCode(''); setError(''); setMessage('');
  }
  function reload() { security.reload(); sessions.reload(); history.reload(); }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!action || busy) return;
    setBusy(true); setError('');
    const proof = {password, code: code.trim()};
    try {
      if (enrollment) setCodes((await api.confirmMfa(enrollment.challenge, proof.code)).codes);
      else if (action === 'enable') {
        setEnrollment(await api.startMfa(password)); setPassword(''); setCode(''); return;
      } else if (action === 'disable') await api.disableMfa(proof);
      else if (action === 'codes') setCodes((await api.renewCodes(proof)).codes);
      else if (action === 'link') { openSso(await api.linkSso(proof), true); return; }
      else await api.unlinkSso(proof);
      select(null); setMessage('Security settings updated.'); reload();
    } catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function revoke(id?: string) {
    if (busy || !window.confirm(id ? 'End this session?' : 'Sign out on every device, including this one?')) return;
    setBusy(true); setError('');
    try {
      if (!id) { await api.revokeAll(); await signOut(true); return; }
      await api.revokeSession(id); reload(); setMessage('Session ended.');
    } catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }
  if (security.error) return <ErrorText message={security.error} />;
  if (!state) return <Loading />;
  return <>
    <header className="page-header"><div><h1>Security</h1><p className="muted">Manage sign-in and recovery for {user?.email}.</p></div></header>
    {message && <p role="status" className="good">{message}</p>}
    {codes.length > 0 ? <section className="card stack private-codes">
      <h2>Save your recovery codes</h2>
      <p>Keep these in a password manager. Each code works once and can reset your password. You won’t see this list again.</p>
      <div className="code-grid">{codes.map(item => <code key={item}>{item}</code>)}</div>
      <div className="actions"><button className="primary" onClick={() => setCodes([])}>I saved my codes</button></div>
    </section> : action ? <form onSubmit={submit} className="card stack security-proof">
      <h2>{labels[action]}</h2>
      {action === 'codes' && <p>Generating a new set invalidates all your previous recovery codes.</p>}
      {action === 'disable' && <p>This also invalidates saved recovery codes and signs you out on other devices.</p>}
      {action === 'unlink' && <p>This also signs you out on other devices.</p>}
      {action === 'link' && <p>Choose an identity with the same verified email as your account.</p>}
      {enrollment ? <div className="stack private-codes">
        <p>Scan this QR code with an authenticator app or enter the setup key. Then enter the six-digit code. Other sessions will end.</p>
        <img src={enrollment.qr} alt="Authenticator setup QR code" width={200} height={200} />
        <code>{enrollment.secret}</code>
      </div> : <label>Current password<input type="password" autoComplete="current-password" autoFocus required
        value={password} onChange={e => setPassword(e.target.value)} /></label>}
      {(enrollment || state.mfa) && <label>{enrollment ? 'Six-digit code' : 'Authenticator or recovery code'}
        <input autoComplete="one-time-code" required maxLength={enrollment ? 6 : 64} autoFocus={!!enrollment}
          inputMode={enrollment ? 'numeric' : 'text'} value={code} onChange={e => setCode(e.target.value)} /></label>}
      <ErrorText message={error} />
      <div className="actions"><button className={action === 'disable' ? 'danger' : 'primary'} disabled={busy}>
        {busy ? 'Working…' : enrollment ? 'Verify and enable' : action === 'enable' ? 'Continue' : labels[action]}</button>
        <button type="button" className="secondary" onClick={() => select(null)} disabled={busy}>Cancel</button></div>
    </form> : <section className="card account-options">
      <div className="account-row"><div><h3>Two-factor authentication</h3>
        <p className="muted">{state.mfa ? 'Enabled. Sign in with a fresh authenticator or recovery code.' : 'Add a six-digit code to your sign-in.'}</p></div>
        <button className="secondary" onClick={() => select(state.mfa ? 'disable' : 'enable')}>{state.mfa ? 'Remove authenticator' : 'Set up authenticator'}</button></div>
      <div className="account-row"><div><h3>Recovery codes</h3>
        <p className="muted">{state.codes_left ? state.codes_left + ' single-use codes left.' : 'Create a set now in case you lose access.'}
          {state.email_recovery_limited ? ' Email reset is in testing. Save your codes now.' : state.email_recovery ? ' Email reset links are also available.' : ' Email recovery is unavailable.'}</p></div>
        <button className="secondary" onClick={() => select('codes')}>{state.codes_left ? 'Replace codes' : 'Generate recovery codes'}</button></div>
      {(state.sso || state.sso_linked) && <div className="account-row"><div><h3>Single sign-on</h3>
        <p className="muted">{state.sso_linked ? 'Your identity is linked.' : state.sso_provider === 'google' ? 'Use a Google account with the same verified email address.' : 'Connect your work identity to sign in with SSO.'}</p></div>
        <button className="secondary" onClick={() => select(state.sso_linked ? 'unlink' : 'link')}>
          {state.sso_linked ? 'Disconnect' : state.sso_provider === 'google' ? 'Connect Google' : 'Connect'}
        </button></div>}
    </section>}
    <section className="card stack"><div className="account-row"><div><h3>Active sessions</h3>
      <p className="muted">Ending sessions leaves <Link to="/settings">API keys</Link> active.</p></div>
      <button className="ghost danger" disabled={busy} onClick={() => revoke()}>Sign out everywhere</button></div>
      <ErrorText message={sessions.error || (!action ? error : '')} />
      {sessions.data?.map(session => <div className="account-row" key={session.id}>
        <div><strong>{methods[session.method] ?? session.method}</strong> · <span className="mono small">{session.id.slice(0, 8)}</span>
          <p className="muted small">Started {formatDate(session.created_at)} · Expires {formatDate(session.expires_at)}</p></div>
        {session.current ? <span className="badge verdict-pass">This session</span> :
          <button className="secondary small" disabled={busy} onClick={() => revoke(session.id)}>End session</button>}
      </div>)}
    </section>
    <section className="card stack"><h3>Recent activity</h3><ErrorText message={history.error} />
      {history.data && <Activity entries={history.data} />}</section>
  </>;
}
