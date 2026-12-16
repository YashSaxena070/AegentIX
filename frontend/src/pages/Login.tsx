import { FormEvent, useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { ChatIcon, FailMark, PassMark, ShieldIcon, ToolIcon } from '../components/icons';
import { ErrorText } from '../components/ui';

export default function Login() {
  const { user, signIn } = useAuth();
  const [destination, setDestination] = useState('/');
  const [params] = useSearchParams();
  const [mode, setMode] = useState<'login' | 'signup'>(params.get('mode') === 'signup' ? 'signup' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={destination} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'login') {
        const session = await api.login(email, password);
        signIn(session.token, session.user);
        return;
      }
      // New accounts get the demo agent, so there is something to test straight away.
      const session = await api.signup(name, email, password);
      // Finish onboarding before switching route trees so the redirect cannot race the demo request.
      const demo = await api.createDemoAgent(session.token).catch(() => null);
      setDestination(demo ? '/agents/' + demo.id : '/');
      signIn(session.token, session.user);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <main className="auth-main">
        <Link to="/" className="brand">
          <img src="/logo.png" alt="" /> <span>Aegentix</span>
        </Link>

        <div className="auth-form-wrap">
          <form className="auth-card" onSubmit={submit} key={mode}>
            <div>
              <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
              <p className="muted">
                {mode === 'login' ? 'Sign in to see how your agents are doing.' : 'Free to start. A demo agent is ready the moment you sign up.'}
              </p>
            </div>

            {mode === 'signup' && (
              <label>
                Name
                <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required autoFocus />
              </label>
            )}
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="you@company.com"
                required
                autoFocus={mode === 'login'}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={8}
                required
              />
              {mode === 'signup' && <span className="hint">At least 8 characters.</span>}
            </label>

            <ErrorText message={error} />
            <button className="primary wide" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
            <p className="center small muted">
              {mode === 'login' ? 'New here? ' : 'Already have an account? '}
              <button type="button" className="link" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
                {mode === 'login' ? 'Create an account' : 'Sign in'}
              </button>
            </p>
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
