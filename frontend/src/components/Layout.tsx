import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import type { Usage } from '../types';
import { BookIcon, BotIcon, ChartIcon, KeyIcon, ListIcon, LogoutIcon, ShieldIcon } from './icons';
import { formatTokens } from './ui';
import { SceneSwitch } from './Scenery';

export default function Layout() {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const initial = (user?.email ?? '?').charAt(0).toUpperCase();

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link to="/" className="brand">
          <img src="/logo.png" alt="" /> <span>Aegentix</span>
        </Link>

        <nav className="side-nav" aria-label="Main">
          <span className="label">Workspace</span>
          <NavLink to="/" end title="Agents"><BotIcon /> <span className="nav-text">Agents</span></NavLink>
          <NavLink to="/usage" title="Usage"><ChartIcon /> <span className="nav-text">Usage</span></NavLink>
          <span className="label">Setup</span>
          <NavLink to="/docs" title="Connect an agent"><BookIcon /> <span className="nav-text">Connect an agent</span></NavLink>
          <NavLink to="/settings" title="API keys"><KeyIcon /> <span className="nav-text">API keys</span></NavLink>
          <NavLink to="/security" title="Security"><ShieldIcon /> <span className="nav-text">Security</span></NavLink>
          <NavLink to="/organizations" title="Organizations"><ListIcon /> <span className="nav-text">Organizations</span></NavLink>
        </nav>

        <div className="side-foot">
          <SceneSwitch />
          <TokenPill />
          <div className="user-row">
            <span className="avatar" aria-hidden="true">{initial}</span>
            <span className="email" title={user?.email}>{user?.email}</span>
            <button className="ghost" onClick={() => void signOut()} title="Sign out" aria-label="Sign out"><LogoutIcon /></button>
          </div>
        </div>
      </aside>

      <div className="main">
        {/* Keyed by path so each new page fades in once. */}
        <main className="page enter" key={location.pathname}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/** Today's tokens against the daily budget, always in view. Refreshes on every page change and each minute. */
function TokenPill() {
  const location = useLocation();
  const [usage, setUsage] = useState<Usage | null>(null);

  useEffect(() => {
    const load = () => api.usage(1).then(setUsage).catch(() => {});
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [location.pathname]);

  if (!usage) return null;
  const budget = usage.daily_budget;
  const share = budget ? usage.today_tokens / budget : 0;
  const state = share >= 1 ? 'over' : share >= (usage.alert_percent ?? 80) / 100 ? 'near' : '';

  return (
    <Link to="/usage" className={`token-pill ${state}`} title="Tokens Aegentix used on your LLM account today">
      <span className="top">
        <span>Tokens today</span>
        <span>
          <strong>{formatTokens(usage.today_tokens)}</strong>
          {budget > 0 && ` / ${formatTokens(budget)}`}
        </span>
      </span>
      {budget > 0 && <span className="mini-track"><span style={{ width: `${Math.min(share, 1) * 100}%` }} /></span>}
    </Link>
  );
}
