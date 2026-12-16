import { CSSProperties, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { ArrowIcon, PlayIcon, PlusIcon } from '../components/icons';
import { Empty, ErrorText, Loading, Score, useLoad } from '../components/ui';

const CONNECTOR_LABEL = { http: 'HTTP', n8n: 'n8n', prompt: 'Prompt only', demo: 'Built-in demo' };
const RUN_LABEL: Record<string, string> = {
  queued: 'Run waiting to start',
  running: 'Run in progress',
  completed: 'Last run completed',
  failed: 'Last run failed',
  cancelled: 'Last run cancelled',
};

export default function Agents() {
  const { data: agents, error } = useLoad(api.listAgents, []);
  const navigate = useNavigate();
  const [demoError, setDemoError] = useState('');
  const [addingDemo, setAddingDemo] = useState(false);
  const [search, setSearch] = useState('');
  const filtered = agents?.filter(a => (a.name+' '+a.description).toLowerCase().includes(search.toLowerCase().trim()));
  const demo = agents?.find(a => a.role === 'owner' && a.latest_version?.connector === 'demo');

  async function addDemo() {
    setAddingDemo(true);
    try {
      const agent = await api.createDemoAgent();
      navigate(`/agents/${agent.id}?tab=versions`);
    } catch (e: any) {
      setDemoError(e.message);
      setAddingDemo(false);
    }
  }

  const demoButton = demo ? <Link className="button secondary" to={`/agents/${demo.id}?tab=versions`}><PlayIcon size={14}/> Open demo</Link> : (
    <button className="secondary" onClick={addDemo} disabled={addingDemo}>
      <PlayIcon size={14} /> {addingDemo ? 'Adding…' : 'Try the demo agent'}
    </button>
  );

  return (
    <>
      <div className="page-header agent-cover">
        <div>
          <div className="cover-label">Evaluation workspace</div>
          <h1>Your agents</h1>
          {agents && <p className="muted">{agents.length} {agents.length === 1 ? 'agent' : 'agents'} · {agents.reduce((n,a) => n+a.test_count,0)} tests · {agents.filter(a => a.latest_run_status === 'running' || a.latest_run_status === 'queued').length} active runs</p>}
        </div>
        <div className="actions">
          {demoButton}
          <Link to="/agents/new" className="button primary"><PlusIcon size={14} /> New agent</Link>
        </div>
      </div>

      <ErrorText message={error || demoError} />
      {!agents && !error && <Loading />}

      {agents?.length === 0 && (
        <Empty title="No agents yet">
          <p className="muted">
            Connect your first agent: an n8n workflow, a coded agent behind a URL, or just a system prompt. Or start with
            ShopBot, a built-in demo agent with a flawed v1 and a fixed v2.
          </p>
          <div className="actions">
            {demoButton}
            <Link to="/agents/new" className="button primary">Connect an agent</Link>
          </div>
        </Empty>
      )}

      {agents && agents.length > 0 && <div className="toolbar search-row"><h2>All agents <span className="muted">({filtered?.length})</span></h2><input type="search" aria-label="Search agents" placeholder="Search agents" value={search} onChange={e => setSearch(e.target.value)} /></div>}
      {filtered && filtered.length === 0 && search && <p>No matching agents.</p>}
      {filtered && filtered.length > 0 && (
        <div className="agent-list">
          {filtered.map((agent, i) => (
            <Link to={`/agents/${agent.id}`} className="agent-row" key={agent.id} style={{ '--i': Math.min(i, 8) } as CSSProperties}>
              <div>
                <h3>{agent.name} {agent.role !== 'owner' && <span className="badge">Shared · {agent.role}</span>}</h3>
                <p className="muted clamp small">{agent.description || 'No description'}</p>
              </div>
              <div className="small hide-sm">
                <span className="badge">
                  {agent.latest_version ? CONNECTOR_LABEL[agent.latest_version.connector] : 'No version'} · v
                  {agent.latest_version?.number ?? 0}
                </span>
              </div>
              <div className="small muted hide-sm">
                {agent.test_count} {agent.test_count === 1 ? 'test' : 'tests'}
                <br />
                {agent.latest_run_status ? RUN_LABEL[agent.latest_run_status] : 'Never run'}
              </div>
              <Score score={agent.latest_score} />
              <span className="go hide-sm"><ArrowIcon /></span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
