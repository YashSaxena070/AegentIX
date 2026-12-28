import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import Layout from './components/Layout';
import { Loading } from './components/ui';
import AgentPage from './pages/agent/AgentPage';
import Agents from './pages/Agents';
import ApiKeys from './pages/ApiKeys';
import ComparePage from './pages/ComparePage';
import Landing from './pages/Landing';
import Docs from './pages/Docs';
import Login from './pages/Login';
import NewAgent from './pages/NewAgent';
import RunPage from './pages/RunPage';
import UsagePage from './pages/Usage';
import Security from './pages/Security';
import Organizations from './pages/Organizations';

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;

  // Signed out: the front page and the login page. Any other link asks them to log in first.
  if (!user) {
    return (
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Layout />}>
        <Route path="/" element={<Agents />} />
        <Route path="/agents/new" element={<NewAgent />} />
        <Route path="/agents/:agentId" element={<AgentPage />} />
        <Route path="/runs/:runId" element={<RunPage />} />
        <Route path="/compare" element={<ComparePage />} />
        <Route path="/settings" element={<ApiKeys />} />
        <Route path="/security" element={<Security />} />
        <Route path="/organizations" element={<Organizations />} />
        <Route path="/usage" element={<UsagePage />} />
        <Route path="/docs" element={<Docs />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
