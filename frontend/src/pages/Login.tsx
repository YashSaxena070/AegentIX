import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { api, ApiError, setToken } from '../api';
import { useAuth } from '../auth';
import { ChatIcon, FailMark, PassMark, ShieldIcon, ToolIcon } from '../components/icons';
import { ErrorText, useLoad } from '../components/ui';

const headings = {
  login: 'Welcome back', signup: 'Create your account', factor: 'Verify your sign-in',
  forgot: 'Recover your account', reset: 'Choose a new password', callback: 'Checking single sign-on',
};
type Mode = keyof typeof headings;

export function openSso(start: {state: string; url: string}, linking = false) {
  sessionStorage.setItem('aegentix_sso', JSON.stringify({state: start.state, linking}));
  window.location.assign(start.url);
}

export default function Login() {
  const { user, signIn } = useAuth();
  const [params] = useSearchParams();
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(location.hash.slice(1)).get('reset') ?? '');
  const [mode, setMode] = useState<Mode>(() => resetToken ? 'reset' : params.has('state') ? 'callback' :
    params.get('mode') === 'signup' ? 'signup' : 'login');
  const options = useLoad(api.options, []);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState('');
  const [destination, setDestination] = useState('/');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const handled = useRef(false);

  useEffect(() => {
    if (mode !== 'login' && mode !== 'forgot' && mode !== 'reset') return;
    const refresh = options.poll;
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [mode, options.poll]);

  useEffect(() => {
    if (handled.current || (!resetToken && mode !== 'callback')) return;
    handled.current = true;
    window.history.replaceState(window.history.state, '', '/login');
    if (mode !== 'callback') return;
    const saved = sessionStorage.getItem('aegentix_sso');
    sessionStorage.removeItem('aegentix_sso');
    async function finish() {
      const state = params.get('state');
      const authorization = params.get('code');
      const attempt = JSON.parse(saved ?? 'null');
      if (!authorization || !state || state !== attempt?.state) throw new Error('Sign-in was cancelled or expired. Start again.');
      if (attempt.linking) {
        if (!user) throw new Error('Please sign in again to connect your identity.');
        await api.finishLink(state, authorization);
        setDestination('/security');
        setMode('login');
        return;
      }
      const result = await api.finishSso(state, authorization);
      if ('challenge' in result) {
        setChallenge(result.challenge);
        setMode('factor');
      } else {
        signIn(result.token, result.user);
        setMode('login');
      }
    }
    finish().catch(err => setError(err.message));
  }, [mode, params, resetToken, signIn, user]);

  if (user && mode !== 'callback' && mode !== 'reset') return <Navigate to={destination} replace />;

  function change(next: Mode) {
    setPassword(''); setCode(''); setChallenge(''); setError(''); setNotice(''); setResetToken(''); setMode(next);
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (mode === 'forgot') {
        setNotice((await api.requestReset(email)).message);
      } else if (mode === 'reset') {
        await api.reset(email, password, code.trim(), resetToken);
        if (user) { setToken(null); window.location.replace('/login'); return; }
        change('login');
        setNotice('Password updated. Sign in again and create fresh recovery codes in Security.');
      } else if (mode === 'signup') {
        const session = await api.signup(name, email, password);
        const demo = await api.createDemoAgent(session.token).catch(() => null);
        setDestination(demo ? '/agents/' + demo.id : '/');
        signIn(session.token, session.user);
      } else if (mode === 'login' || mode === 'factor') {
        const session = challenge ? await api.ssoFactor(challenge, code.trim()) : await api.login(email, password, code.trim());
        signIn(session.token, session.user);
      }
    } catch (err: any) {
      if (mode === 'login' && err instanceof ApiError && err.status === 403) setMode('factor');
      else setError(err.message + (err.retryAfter ? ' Retry in ' + Math.ceil(err.retryAfter / 60) + ' min.' : ''));
    } finally { setBusy(false); }
  }

  async function sso() {
    setBusy(true); setError('');
    try { openSso(await api.startSso()); }
    catch (err: any) { setError(err.message); setBusy(false); }
  }

  const descriptions = {
    login: 'Sign in to see how your agents are doing.',
    signup: 'Free to start. A demo agent is ready the moment you sign up.',
    factor: 'Enter a fresh six-digit authenticator code or one of your recovery codes.',
    forgot: options.data?.email_recovery_limited
      ? 'Email reset is in testing and only works for the site operator. Use a saved recovery code for your account.'
      : 'Request a password reset link or use a saved recovery code.',
    reset: 'This signs out all sessions, revokes API keys and unlinks single sign-on. Save new recovery codes after signing in.',
    callback: error ? '' : 'Please wait while we confirm your identity.',
  };
  const labels = {login: 'Sign in', signup: 'Create account', forgot: 'Send reset link', reset: 'Reset password',
    callback: '', factor: 'Verify and sign in'};
  return (
    <div className="auth-page">
      <main className="auth-main">
        <Link to="/" className="brand"><img src="/logo.png" alt="" /> <span>Aegentix</span></Link>
        <div className="auth-form-wrap">
          <form className="auth-card" onSubmit={submit} key={mode}>
            <div><h2>{headings[mode]}</h2><p className="muted">{descriptions[mode]}</p></div>
            {mode === 'signup' && <label>Name<input value={name} onChange={e => setName(e.target.value)}
              autoComplete="name" maxLength={255} required autoFocus /></label>}
            {mode !== 'factor' && mode !== 'callback' && <label>Email
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email"
                placeholder="you@company.com" required autoFocus={mode !== 'signup'} /></label>}
            {(mode === 'login' || mode === 'signup' || mode === 'reset') && <label>
              {mode === 'reset' ? 'New password' : 'Password'}
              <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required />
              {mode !== 'login' && <span className="hint">At least 8 characters, up to 72 UTF-8 bytes.</span>}
            </label>}
            {(mode === 'factor' || mode === 'reset') && <label>
              {mode === 'factor' ? 'Verification code' : resetToken ? 'Authenticator or recovery code if MFA is on' : 'Recovery code'}
              <input autoFocus={mode === 'factor'} autoComplete="one-time-code" autoCapitalize="none" spellCheck={false}
                maxLength={64} value={code} onChange={e => setCode(e.target.value)} required={!resetToken} />
              {mode === 'reset' && !resetToken && <span className="hint">Using a recovery code here also removes the old authenticator.</span>}
            </label>}
            {notice && <p role="status" className="good">{notice}</p>}
            <ErrorText message={error} />
            {mode !== 'callback' && <button className="primary wide" disabled={busy}>{busy ? 'Please wait…' : labels[mode]}</button>}
            {mode === 'login' && <>
              {options.data?.sso && <>
                <button type="button" className="secondary wide" disabled={busy} onClick={sso}>
                  {options.data.sso_provider === 'google' ? 'Sign in with Google' : 'Sign in with SSO'}
                </button>
                <p className="small muted center">First time? Sign in with your password, then connect {options.data.sso_provider === 'google' ? 'Google' : 'SSO'} in Security.</p>
              </>}
              {options.error && <p role="status" className="small muted center">Couldn’t load sign-in options.{' '}
                <button type="button" className="link" onClick={options.reload}>Try again</button></p>}
              <button type="button" className="link" disabled={busy} onClick={() => change(options.data?.email_recovery && !options.data.email_recovery_limited ? 'forgot' : 'reset')}>Forgot password?</button>
            </>}
            {mode === 'forgot' && <button type="button" className="link" disabled={busy} onClick={() => change('reset')}>Use a recovery code</button>}
            {mode === 'reset' && !resetToken && options.data?.email_recovery &&
              <button type="button" className="link" disabled={busy} onClick={() => change('forgot')}>
                {options.data.email_recovery_limited ? 'Operator email reset (test only)' : 'Email me a reset link'}
              </button>}
            {mode === 'reset' && !resetToken && options.data?.email_recovery === false &&
              <p className="small muted center">Email reset is unavailable. Enter a recovery code you saved in Security.</p>}
            {(mode !== 'callback' || error) && <p className="center small muted">
              {mode === 'login' ? 'New here? ' : mode === 'signup' ? 'Already have an account? ' : ''}
              <button type="button" className="link" disabled={busy} onClick={() => change(mode === 'login' ? 'signup' : 'login')}>
                {mode === 'login' ? 'Create an account' : user ? 'Back to workspace' : 'Back to sign in'}
              </button>
            </p>}
          </form>
        </div>
      </main>

      <aside className="auth-side">
        <span className="eyebrow">Agent testing</span>
        <h1>Test your AI agents before your users do.</h1>
        <p>
          Aegentix talks to your agent like a real user, watches every tool it calls, and tells you whether the new
          version is safe to ship.
        </p>
        <SampleRun />
        <ul className="auth-points">
          <li><ChatIcon /> Simulated users hold real conversations</li>
          <li><ToolIcon /> Verify tool calls with a sandbox</li>
          <li><ShieldIcon /> A release gate on every version</li>
        </ul>
      </aside>
    </div>
  );
}

// A made-up run that plays on a loop, purely decorative: the look of tests landing one by one.
const SAMPLE = ['pass', 'pass', 'pass', 'pass', 'pass', 'pass', 'pass', 'pass'];

function SampleRun() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [step, setStep] = useState(reduced ? SAMPLE.length : 0);

  useEffect(() => {
    if (reduced) return;
    // One result every 550 ms, then hold the finished row for a few seconds and start again.
    const timer = setInterval(() => setStep((s) => (s >= SAMPLE.length + 6 ? 0 : s + 1)), 550);
    return () => clearInterval(timer);
  }, [reduced]);

  const done = Math.min(step, SAMPLE.length);
  return (
    <div className="sample-run" aria-hidden="true">
      <div className="sample-head">
        <span className="mono">shopbot · v2</span>
        <span className="mono muted">{done === SAMPLE.length ? 'done' : `running ${done}/${SAMPLE.length}`}</span>
      </div>
      <ol className="strip">
        {SAMPLE.map((verdict, i) => {
          let state = 'pending';
          if (i < done) state = `${verdict} ${i === done - 1 ? 'landed' : ''}`;
          if (i === done) state = 'live';
          return (
            <li key={i} className={`cell ${state}`}>
              {i < done && (verdict === 'pass' ? <PassMark /> : <FailMark />)}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
