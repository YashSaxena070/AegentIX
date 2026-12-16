import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { PlayIcon } from '../../components/icons';
import { ErrorText, isActive, Loading, useLoad } from '../../components/ui';
import OverviewTab from './OverviewTab';
import RulesTab from './RulesTab';
import RunsTab from './RunsTab';
import SettingsTab from './SettingsTab';
import TestsTab from './TestsTab';
import TrialSetup from './TrialSetup';
import MonitorTab from './MonitorTab';
import VersionsTab from './VersionsTab';

const TABS = [
  ['overview', 'Overview'],
  ['tests', 'Tests'],
  ['rules', 'Rules'],
  ['runs', 'Runs'],
  ['monitor', 'Monitor'],
  ['versions', 'Versions'],
  ['settings', 'Settings'],
] as const;

export default function AgentPage() {
  const { agentId = '' } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');

  const agent = useLoad(() => api.getAgent(agentId), [agentId]);
  const runs = useLoad(() => api.listRuns(agentId), [agentId]);
  const [runError, setRunError] = useState('');
  const [setup, setSetup] = useState(false);
  const [starting, setStarting] = useState(false);
  const running = runs.data?.some(isActive) ?? false;

  // While a run is in progress, refresh every few seconds to show progress.
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(runs.reload, 3000);
    return () => clearInterval(timer);
  }, [running, runs.reload]);

  async function startRun(versionId?: string, fresh = false, repeats = 1, ids?: string[]) {
    setRunError('');
    setStarting(true);
    try {
      const run = await api.startRun(agentId, versionId, fresh, repeats, ids);
      runs.reload();
      navigate(`/runs/${run.id}`);
    } catch (e: any) {
      if (setup) throw e;
      setRunError(e.message);
    } finally {
      setStarting(false);
    }
  }

  if (agent.error) return <ErrorText message={agent.error} />;
  if (!agent.data) return <Loading />;
  const a = agent.data;
  const owner = a.role === 'owner';
  const tabs = TABS.filter(([key]) => owner || key === 'overview' || key === 'runs');
  const tab = tabs.find(([key]) => key === requested)?.[0] ?? 'overview';

  return (
    <>
      <div className="page-header agent-cover">
        <div>
          <h1>{a.name}</h1>
          <p className="muted">{a.description}</p>
        </div>
        {owner ? <div className="actions">
          <button
            className="secondary"
            onClick={() => setSetup(true)}
            disabled={running || starting}
            title="Choose tests, agent version and number of fresh trials"
          >
            Configure run
          </button>
          <button className="primary" onClick={() => startRun(undefined, false, a.release_policy.require_consistency ? 3 : 1)} disabled={running || starting}>
            <PlayIcon size={14} /> {running || starting ? 'Run in progress…' : a.release_policy.require_consistency ? 'Run all × 3' : `Run tests on v${a.latest_version?.number}`}
          </button>
        </div> : <span className="shared-label">Shared reports · {a.role}</span>}
      </div>
      <ErrorText message={runError} />
      <ErrorText message={runs.error} />
      {owner && setup && <TrialSetup agent={a} close={() => setSetup(false)} start={startRun} />}

      <div className="tabs" role="tablist">
        {tabs.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setParams({ tab: key })}>
            {label}
            {key === 'tests' && <span className="count">{a.test_count}</span>}
            {key === 'rules' && a.rules.length > 0 && <span className="count">{a.rules.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'overview' && <OverviewTab agent={a} runs={runs.data ?? []} />}
      {tab === 'tests' && <TestsTab agent={a} onChange={agent.reload} />}
      {tab === 'rules' && <RulesTab agent={a} onChange={agent.reload} />}
      {tab === 'runs' && <RunsTab runs={runs.data ?? []} />}
      {tab === 'monitor' && <MonitorTab agent={a} onChange={agent.reload} />}
      {tab === 'versions' && <VersionsTab agent={a} onChange={agent.reload} onRun={startRun} running={running} />}
      {tab === 'settings' && <SettingsTab agent={a} onChange={agent.reload} />}
    </>
  );
}
