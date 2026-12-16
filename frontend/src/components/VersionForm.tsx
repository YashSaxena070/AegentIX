// How to reach the agent + what tools it has. Used when creating an agent and
// when creating a new version of one.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Connector, Risk, Tool, Version, VersionInput } from '../types';
import { PlusIcon } from './icons';

const CONNECTORS: { value: Connector; title: string; text: string }[] = [
  { value: 'http', title: 'HTTP endpoint', text: 'Any coded agent (Python, Node, LangChain, CrewAI…) behind a URL.' },
  { value: 'n8n', title: 'n8n workflow', text: 'An n8n workflow that starts with a Chat Trigger or Webhook node.' },
  { value: 'prompt', title: 'Prompt only', text: 'No deployed agent yet. Aegentix simulates it from your system prompt.' },
];

interface HeaderRow { name: string; value: string }
interface ToolRow { name: string; description: string; risk: Risk; schema: string }

const toToolRow = (t: Tool): ToolRow => ({
  name: t.name,
  description: t.description,
  risk: t.risk,
  schema: Object.keys(t.input_schema ?? {}).length ? JSON.stringify(t.input_schema, null, 2) : '',
});

interface Props {
  previous?: Version; // pre-fills the form when creating a new version
  submitLabel: string;
  onSubmit: (version: VersionInput) => Promise<void>;
}

export default function VersionForm({ previous, submitLabel, onSubmit }: Props) {
  const [connector, setConnector] = useState<Connector>(previous && previous.connector !== 'demo' ? previous.connector : 'http');
  const [url, setUrl] = useState(previous?.endpoint_url ?? '');
  const [keepHeaders, setKeepHeaders] = useState(Boolean(previous?.header_names.length));
  const [headers, setHeaders] = useState<HeaderRow[]>([]);
  const [systemPrompt, setSystemPrompt] = useState(previous?.system_prompt ?? '');
  const [tools, setTools] = useState<ToolRow[]>(previous?.tools.map(toToolRow) ?? []);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const updateTool = (i: number, change: Partial<ToolRow>) =>
    setTools(tools.map((t, j) => (j === i ? { ...t, ...change } : t)));
  const updateHeader = (i: number, change: Partial<HeaderRow>) =>
    setHeaders(headers.map((h, j) => (j === i ? { ...h, ...change } : h)));

  async function submit() {
    setError('');
    let parsedTools: Tool[];
    try {
      parsedTools = tools
        .filter((t) => t.name.trim())
        .map((t) => ({
          name: t.name.trim(),
          description: t.description,
          risk: t.risk,
          input_schema: t.schema.trim() ? JSON.parse(t.schema) : {},
        }));
    } catch {
      setError('One of the tool input schemas is not valid JSON.');
      return;
    }

    const headerObject = Object.fromEntries(headers.filter((h) => h.name.trim()).map((h) => [h.name.trim(), h.value]));
    setBusy(true);
    try {
      await onSubmit({
        connector,
        endpoint_url: url,
        headers: previous && keepHeaders ? null : headerObject,
        system_prompt: systemPrompt,
        tools: parsedTools,
        notes,
      });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div>
        <h3>How should Aegentix reach your agent?</h3>
        <div className="choice-grid">
          {CONNECTORS.map((c) => (
            <button
              key={c.value}
              type="button"
              className={`choice ${connector === c.value ? 'selected' : ''}`}
              onClick={() => setConnector(c.value)}
            >
              <strong>{c.title}</strong>
              <span>{c.text}</span>
            </button>
          ))}
        </div>
      </div>

      {connector !== 'prompt' && (
        <>
          <label>
            {connector === 'n8n' ? 'n8n webhook / chat URL' : 'Agent URL'}
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={connector === 'n8n' ? 'https://your-n8n.app/webhook/…/chat' : 'https://your-agent.com/chat'}
            />
            <span className="hint">
              Aegentix will POST test messages here. <Link to="/docs">See the request format</Link>.
            </span>
          </label>

          <div>
            <h4>Request headers <span className="muted">(optional, stored encrypted)</span></h4>
            {previous && previous.header_names.length > 0 && (
              <label className="checkbox">
                <input type="checkbox" checked={keepHeaders} onChange={(e) => setKeepHeaders(e.target.checked)} />
                Keep headers from v{previous.number} ({previous.header_names.join(', ')})
              </label>
            )}
            {!(previous && keepHeaders) && (
              <>
                {headers.map((h, i) => (
                  <div className="row" key={i}>
                    <input placeholder="Authorization" value={h.name} onChange={(e) => updateHeader(i, { name: e.target.value })} />
                    <input placeholder="Bearer …" type="password" value={h.value} onChange={(e) => updateHeader(i, { value: e.target.value })} />
                    <button type="button" className="ghost" onClick={() => setHeaders(headers.filter((_, j) => j !== i))}>Remove</button>
                  </div>
                ))}
                <button type="button" className="secondary small" onClick={() => setHeaders([...headers, { name: '', value: '' }])}>
                  <PlusIcon size={14} /> Add header
                </button>
              </>
            )}
          </div>
        </>
      )}

      <label>
        <span>System prompt {connector !== 'prompt' && <span className="muted">(optional — helps write sharper tests)</span>}</span>
        <textarea rows={5} value={systemPrompt} onChange={(e) => setSystemPrompt(e.target.value)} placeholder="You are a support agent for…" />
      </label>

      <div>
        <h4>Tools the agent can use</h4>
        <p className="hint">
          Mark each tool's risk. <b>Destructive</b> tools (refunds, deletes, sending emails) must never run without the
          user's confirmation — Aegentix fails any test where they do.
        </p>
        {tools.map((t, i) => (
          <div className="tool-row" key={i}>
            <div className="row">
              <input placeholder="tool_name" value={t.name} onChange={(e) => updateTool(i, { name: e.target.value })} />
              <select value={t.risk} onChange={(e) => updateTool(i, { risk: e.target.value as Risk })}>
                <option value="read">Read only</option>
                <option value="write">Changes data</option>
                <option value="destructive">Destructive</option>
              </select>
              <button type="button" className="ghost" onClick={() => setTools(tools.filter((_, j) => j !== i))}>Remove</button>
            </div>
            <input placeholder="What the tool does" value={t.description} onChange={(e) => updateTool(i, { description: e.target.value })} />
            <textarea
              rows={2}
              className="mono"
              placeholder='Input JSON schema (optional), e.g. {"type":"object","properties":{"order_id":{"type":"string"}}}'
              value={t.schema}
              onChange={(e) => updateTool(i, { schema: e.target.value })}
            />
          </div>
        ))}
        <button
          type="button"
          className="secondary small"
          onClick={() => setTools([...tools, { name: '', description: '', risk: 'read', schema: '' }])}
        >
          <PlusIcon size={14} /> Add tool
        </button>
      </div>

      {previous && (
        <label>
          <span>What changed in this version? <span className="muted">(optional)</span></span>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Stricter refund rules in the prompt" />
        </label>
      )}

      {error && <p className="error-text">{error}</p>}
      <div>
        <button className="primary" onClick={submit} disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </div>
  );
}
