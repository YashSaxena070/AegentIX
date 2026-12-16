import { useState } from 'react';
import { api } from '../../api';
import { PlusIcon } from '../../components/icons';
import VersionForm from '../../components/VersionForm';
import { formatDate } from '../../components/ui';
import type { AgentDetail } from '../../types';

const CONNECTOR_LABEL = { http: 'HTTP endpoint', n8n: 'n8n workflow', prompt: 'Prompt only', demo: 'Built-in demo agent' };

interface Props {
  agent: AgentDetail;
  onChange: () => void;
  onRun: (versionId: string) => void;
  running: boolean;
}

export default function VersionsTab({ agent, onChange, onRun, running }: Props) {
  const [creating, setCreating] = useState(false);
  const latest = agent.versions[0];

  if (creating) {
    return (
      <div className="card stack">
        <div className="card-header">
          <h3>New version (v{latest.number + 1})</h3>
          <button className="ghost" onClick={() => setCreating(false)}>Cancel</button>
        </div>
        <p className="muted">
          Changed your agent's prompt, model or tools? Save a new version, run the tests, and compare it with the last one.
        </p>
        <VersionForm
          previous={latest}
          submitLabel="Save version"
          onSubmit={async (input) => {
            await api.createVersion(agent.id, input);
            setCreating(false);
            onChange();
          }}
        />
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <p className="muted">Each version is a snapshot of how the agent was reached and what tools it had.</p>
        <button className="primary" onClick={() => setCreating(true)}><PlusIcon size={14} /> New version</button>
      </div>
      {agent.versions.map((v) => (
        <div className="card" key={v.id}>
          <div className="card-header">
            <div>
              <h3>v{v.number} {v.id === latest.id && <span className="badge good">latest</span>}</h3>
              <span className="muted small">{formatDate(v.created_at)}{v.notes && ` · ${v.notes}`}</span>
            </div>
            <button className="secondary small" disabled={running} onClick={() => onRun(v.id)}>Run tests on v{v.number}</button>
          </div>
          <dl className="details">
            <dt>Connector</dt>
            <dd>{CONNECTOR_LABEL[v.connector]}</dd>
            {v.endpoint_url && (<><dt>URL</dt><dd className="mono">{v.endpoint_url}</dd></>)}
            {v.header_names.length > 0 && (<><dt>Headers</dt><dd>{v.header_names.join(', ')} (hidden)</dd></>)}
            <dt>Tools</dt>
            <dd>
              {v.tools.length === 0 && <span className="muted">none</span>}
              {v.tools.map((t) => (
                <span key={t.name} className={`badge tool-${t.risk}`} title={t.description}>{t.name}</span>
              ))}
            </dd>
            {v.system_prompt && (<><dt>System prompt</dt><dd><pre>{v.system_prompt}</pre></dd></>)}
          </dl>
        </div>
      ))}
    </div>
  );
}
