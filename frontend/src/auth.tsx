// Who is signed in. The login token lives in localStorage (see api.ts).
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken, TOKEN_KEY } from './api';
import { ErrorText } from './components/ui';
import type { User } from './types';

interface AuthState {
  user: User | null;
  loading: boolean;
  signIn: (token: string, user: User) => void;
  signOut: (alreadyRevoked?: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthState>(null!);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(getToken()));
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Drop previous account data and re-check the session after a change in another tab.
    const sync = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === null || event.key === TOKEN_KEY)) {
        window.location.reload();
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    let active = true;
    api.me()
      .then(account => { if (active && token === getToken()) setUser(account); })
      .catch(() => {
        // The API client handles a confirmed 401. Preserve the session on a temporary outage.
        if (active && token === getToken()) setUnavailable(true);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  const signIn = (token: string, user: User) => {
    setToken(token);
    setUser(user);
  };
  const signOut = async (alreadyRevoked = false) => {
    const token = getToken();
    if (token && !alreadyRevoked) {
      try { await api.logout(); }
      catch {
        if (getToken() === token) window.alert('Signed out on this device. The server could not confirm revocation. You can revoke this session from Security after signing in again.');
      }
    }
    if (getToken() !== token) return;
    setToken(null);
    setUser(null);
    setUnavailable(false);
  };

  if (unavailable) return (
    <main className="auth-main">
      <div className="auth-card">
        <h2>Workspace unavailable</h2>
        <ErrorText message="We couldn’t check your sign-in. Try again to reopen this page." />
        <div className="actions">
          <button className="primary" onClick={() => {
            setUnavailable(false);
            setLoading(true);
            setAttempt(n => n + 1);
          }}>Try again</button>
          <button className="secondary" onClick={() => void signOut()}>Sign out</button>
        </div>
      </div>
    </main>
  );

  return <AuthContext.Provider value={{ user, loading, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
