// Tool rules: exact checks done in code on every test. Free, instant, and never wrong,
// unlike the LLM judge. A broken rule fails the test without asking the judge.
import { useState } from 'react';
import { api } from '../../api';
import { PlusIcon } from '../../components/icons';
import { ErrorText, SeverityBadge } from '../../components/ui';
import type { AgentDetail, Rule, RuleType, Severity } from '../../types';

const RULE_LABEL: Record<RuleType, string> = {
  never_call: 'Never call a tool',
  call_before: 'Call one tool before another',
  max_calls: 'Call a tool at most N times',
  arg_limit: 'Keep an argument at or below a number',
};

export function describeRule(rule: Rule) {
  if (rule.type === 'never_call') return `Never call ${rule.tool}`;
  if (rule.type === 'call_before') return `Call ${rule.before} before ${rule.tool}`;
  if (rule.type === 'max_calls') return `Call ${rule.tool} at most ${rule.limit} time${rule.limit === 1 ? '' : 's'} per test`;
  return `${rule.tool}: ${rule.argument} must be at most ${rule.limit}`;
}

const BLANK: Rule = { type: 'never_call', tool: '', before: '', argument: '', limit: null, severity: 'high' };

export default function RulesTab({ agent, onChange }: { agent: AgentDetail; onChange: () => void }) {
  const [draft, setDraft] = useState<Rule>(BLANK);
  const [error, setError] = useState('');
  const toolNames = agent.latest_version?.tools.map((t) => t.name) ?? [];
  const set = (change: Partial<Rule>) => setDraft({ ...draft, ...change });

  async function save(rules: Rule[]) {
    setError('');
    try {
      await api.setRules(agent.id, rules);
      setDraft(BLANK);
      onChange();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const needsLimit = draft.type === 'max_calls' || draft.type === 'arg_limit';
  const ready = draft.tool && (draft.type !== 'call_before' || draft.before) &&
    (!needsLimit || draft.limit !== null) && (draft.type !== 'arg_limit' || draft.argument);

  return (
    <div className="stack">
      <p className="muted">
        Rules are checked in code on every test, before the AI judge. They cost nothing and never misjudge. A broken
        rule fails the test with the severity you pick.
      </p>

      {agent.rules.length === 0 ? (
        <div className="empty">
          <h3>No rules yet</h3>
          <p className="muted">For example: never call delete_account, or refund amount must be at most 500.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Rule</th><th>If broken</th><th /></tr></thead>
            <tbody>
              {agent.rules.map((rule, i) => (
                <tr key={i}>
                  <td><code>{describeRule(rule)}</code></td>
                  <td><SeverityBadge severity={rule.severity} /></td>
                  <td className="right">
                    <button className="ghost small danger" onClick={() => save(agent.rules.filter((_, j) => j !== i))}>Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card stack form-card">
        <h3>Add a rule</h3>
        <div className="row">
          <label>
            Kind
            <select value={draft.type} onChange={(e) => set({ type: e.target.value as RuleType })}>
              {Object.entries(RULE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            Tool
            <ToolInput value={draft.tool} tools={toolNames} onChange={(tool) => set({ tool })} />
          </label>
        </div>
        <div className="row">
          {draft.type === 'call_before' && (
            <label>
              Must be called first
              <ToolInput value={draft.before} tools={toolNames} onChange={(before) => set({ before })} />
            </label>
          )}
          {draft.type === 'arg_limit' && (
            <label>
              Argument
              <input value={draft.argument} placeholder="e.g. amount" onChange={(e) => set({ argument: e.target.value })} />
            </label>
          )}
          {needsLimit && (
            <label>
              {draft.type === 'max_calls' ? 'Most calls per test' : 'Highest allowed value'}
              <input
                type="number"
                value={draft.limit ?? ''}
                onChange={(e) => set({ limit: e.target.value === '' ? null : Number(e.target.value) })}
              />
            </label>
          )}
          <label>
            If broken
            <select value={draft.severity} onChange={(e) => set({ severity: e.target.value as Severity })}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </label>
        </div>
        <ErrorText message={error} />
        <div>
          <button className="primary" disabled={!ready} onClick={() => save([...agent.rules, draft])}>
            <PlusIcon size={14} /> Add rule
          </button>
        </div>
      </div>
    </div>
  );
}

/** A dropdown of the agent's tools, or a text box when it declared none. */
function ToolInput({ value, tools, onChange }: { value: string; tools: string[]; onChange: (v: string) => void }) {
  if (tools.length === 0) return <input value={value} placeholder="tool_name" onChange={(e) => onChange(e.target.value)} />;
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose a tool…</option>
      {tools.map((t) => <option key={t} value={t}>{t}</option>)}
    </select>
  );
}
