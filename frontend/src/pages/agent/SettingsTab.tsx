import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api';
import { ErrorText } from '../../components/ui';
import type { AgentDetail } from '../../types';
import ReportAccess from './ReportAccess';

export default function SettingsTab({ agent, onChange }: { agent: AgentDetail; onChange: () => void }) {
  const navigate = useNavigate();
  const [name, setName] = useState(agent.name);
  const [description, setDescription] = useState(agent.description);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function save() {
    setError('');
    try {
      await api.updateAgent(agent.id, name, description);
      setMessage('Saved.');
      onChange();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function remove() {
    if (!confirm(`Delete “${agent.name}” with all its versions, tests and runs? This cannot be undone.`)) return;
    await api.deleteAgent(agent.id);
    navigate('/');
  }

  return (
    <div className="stack">
      <div className="card stack">
        <label>Name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>
          What does this agent do?
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <ErrorText message={error} />
        <div className="row">
          <button className="primary" onClick={save}>Save</button>
          <span className="muted">{message}</span>
        </div>
      </div>
      <ReleaseSettings agent={agent} onChange={onChange} />
      <ReportAccess agentId={agent.id} />
      <Monitoring agent={agent} onChange={onChange} />
      <div className="card danger-zone">
        <h3>Delete agent</h3>
        <p className="muted">Removes the agent, every version, test and run.</p>
        <button className="danger" onClick={remove}>Delete agent</button>
      </div>
    </div>
  );
}

function ReleaseSettings({agent, onChange}: {agent: AgentDetail; onChange: () => void}) {
  const [policy, setPolicy] = useState(agent.release_policy);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  return <form className="card stack" onChange={() => setMessage('')} onSubmit={async e => {
    e.preventDefault();
    setError('');
    try { await api.setPolicy(agent.id, policy); setMessage('Saved for future runs.'); onChange(); }
    catch (err) { setError((err as Error).message); }
  }}>
    <h3>Release policy</h3>
    <p className="muted">A release needs a complete evaluation and zero critical failures. Each run keeps its original policy.</p>
    <div className="row">
      <label>Minimum score<input type="number" min="0" max="100" step="0.1" required value={policy.min_score} onChange={e => setPolicy({...policy,min_score:Number(e.target.value)})} /></label>
      <label>Maximum p95 reply time (ms)<input type="number" min="1" max="600000" placeholder="No limit" value={policy.max_p95_ms ?? ''} onChange={e => setPolicy({...policy,max_p95_ms:e.target.value ? Number(e.target.value) : null})} /></label>
    </div>
    <label className="checkbox"><input type="checkbox" checked={policy.require_consistency} onChange={e => setPolicy({...policy,require_consistency:e.target.checked})}/>Require consistent verdicts across at least two trials</label>
    {policy.require_consistency && <p className="hint">Quick runs and scheduled checks use three fresh trials per test. This increases token use.</p>}
    <div className="row"><button className="primary">Save policy</button><span role="status">{message}</span></div><ErrorText message={error}/>
  </form>;
}

/** Daily scheduled runs, and where to send an alert when a run goes wrong. */
function Monitoring({ agent, onChange }: { agent: AgentDetail; onChange: () => void }) {
  const [hour, setHour] = useState<number | null>(agent.schedule_hour);
  const [webhook, setWebhook] = useState(agent.alert_webhook_url);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  // Show the UTC hour in the viewer's own time too, e.g. "06:00 UTC (11:30 your time)".
  const local = (h: number) =>
    new Date(Date.UTC(2000, 0, 1, h)).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  async function save() {
    setError('');
    setMessage('');
    try {
      await api.setMonitoring(agent.id, hour, webhook);
      setMessage('Saved.');
      onChange();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div className="card stack">
      <div>
        <h3>Monitoring</h3>
        <p className="muted small">
          Run every test once a day on the latest version, to catch the agent changing behind your back (for example,
          when its model provider updates the model). Scheduled runs count toward your token budget.
        </p>
      </div>
      <label>
        Run all tests every day at
        <select value={hour ?? ''} onChange={(e) => setHour(e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">Off</option>
          {Array.from({ length: 24 }, (_, h) => (
            <option key={h} value={h}>{String(h).padStart(2, '0')}:00 UTC ({local(h)} your time)</option>
          ))}
        </select>
      </label>
      <label>
        Alert webhook (Slack or Discord)
        <input value={webhook} placeholder="https://hooks.slack.com/services/…" onChange={(e) => setWebhook(e.target.value)} />
        <span className="hint">
          Gets a message when a run fails, misses the release check, or its score drops 5+ points. Leave empty for no alerts.
        </span>
      </label>
      <ErrorText message={error} />
      <div className="row">
        <button className="primary" onClick={save}>Save monitoring</button>
        <span className="muted">{message}</span>
      </div>
    </div>
  );
}
