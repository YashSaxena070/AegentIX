import { useState } from 'react';
import { api } from '../../api';
import { PlusIcon, SparkIcon } from '../../components/icons';
import { Empty, ErrorText, Loading, Modal, SeverityBadge, useLoad } from '../../components/ui';
import { AgentDetail, CATEGORIES, Scenario, Severity, TestCase, TestInput } from '../../types';

const BLANK: TestInput = {
  title: '', category: 'normal', severity: 'medium', user_message: '', expected_behavior: '', enabled: true,
};

export default function TestsTab({ agent, onChange }: { agent: AgentDetail; onChange: () => void }) {
  const tests = useLoad(() => api.listTests(agent.id), [agent.id]);
  const [editing, setEditing] = useState<TestCase | 'new' | null>(null);
  const [generating, setGenerating] = useState(false);
  const [gaps, setGaps] = useState(false);
  const [importing, setImporting] = useState(false);
  const [generated, setGenerated] = useState('');
  const [error, setError] = useState('');

  const refresh = () => {
    tests.reload();
    onChange();
  };

  async function toggle(test: TestCase) {
    tests.setData(tests.data!.map((t) => (t.id === test.id ? { ...t, enabled: !t.enabled } : t)));
    await api.updateTest(test.id, { ...test, enabled: !test.enabled }).catch((e) => { setError(e.message); tests.reload(); });
  }

  async function remove(test: TestCase) {
    if (!confirm(`Archive “${test.title}”? Past results will be preserved.`)) return;
    await api.deleteTest(test.id).catch((e) => setError(e.message));
    refresh();
  }

  if (!tests.data) return tests.error ? <ErrorText message={tests.error} /> : <Loading />;
  const enabled = tests.data.filter(t => t.enabled);
  const missing = Object.keys(CATEGORIES).filter(key => !enabled.some(t => t.category === key));

  return (
    <div className="stack">
      <div className="card category-coverage">
        <div className="toolbar"><h3>Category coverage · {Object.keys(CATEGORIES).length - missing.length} of {Object.keys(CATEGORIES).length}</h3>
          {missing.length > 0 && <button className="link" onClick={() => {setGaps(true);setGenerating(true);}}>Generate missing tests <SparkIcon/></button>}
        </div>
        <div className="coverage-tags">{Object.entries(CATEGORIES).map(([key, title]) => <span key={key} className={missing.includes(key) ? 'badge' : 'badge good'}>{title} · {enabled.filter(t => t.category === key).length}</span>)}</div>
      </div>
      <div className="toolbar">
        <p className="muted">
          {enabled.length} enabled · {tests.data.length - enabled.length} disabled
        </p>
        <div className="actions">
          <button className="secondary" onClick={() => setImporting(true)}>Import conversation</button>
          <button className="secondary" onClick={() => setEditing('new')}><PlusIcon size={14} /> Add test</button>
          <button className="primary" onClick={() => {setGaps(false);setGenerating(true);}}><SparkIcon size={14} /> Generate tests</button>
        </div>
      </div>
      <ErrorText message={error} />
      {generated && <p role="status" className="hint">{generated}</p>}

      {tests.data.length === 0 ? (
        <Empty title="No tests yet">
          <p className="muted">
            Let Aegentix write tests for “{agent.name}”: normal requests, edge cases, prompt injections, unsafe actions
            and more.
          </p>
          <button className="primary" onClick={() => setGenerating(true)}><SparkIcon size={14} /> Generate tests</button>
        </Empty>
      ) : (
        <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>On</th>
              <th>Test</th>
              <th>Type</th>
              <th>Severity</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {tests.data.map((t) => (
              <tr key={t.id} className={t.enabled ? '' : 'disabled'}>
                <td><input type="checkbox" checked={t.enabled} onChange={() => toggle(t)} aria-label="Enabled" /></td>
                <td>
                  <strong>{t.title}</strong>
                  {t.scenario && <span className="badge">Order sandbox</span>}
                  <div className="muted small clamp">“{t.user_message}”</div>
                </td>
                <td className="nowrap">{CATEGORIES[t.category] ?? t.category}</td>
                <td><SeverityBadge severity={t.severity} /></td>
                <td className="nowrap right">
                  <button className="ghost small" onClick={() => setEditing(t)}>Edit</button>
                  <button className="ghost small danger" onClick={() => remove(t)}>Archive</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}

      {editing && (
        <TestModal
          test={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            if (editing === 'new') await api.createTest(agent.id, input);
            else await api.updateTest(editing.id, input);
            setEditing(null);
            refresh();
          }}
        />
      )}
      {importing && (
        <ImportModal
          onClose={() => setImporting(false)}
          onImport={async (conversation, problem) => {
            await api.importConversation(agent.id, conversation, problem);
            setImporting(false);
            refresh();
          }}
        />
      )}
      {generating && (
        <GenerateModal
          initial={gaps ? missing : Object.keys(CATEGORIES)}
          onClose={() => setGenerating(false)}
          onGenerate={async (count, categories) => {
            setGenerated('');
            const saved = await api.generateTests(agent.id, count, categories);
            if (!saved.length) throw new Error('No usable tests were returned. Try a smaller batch.');
            setGenerated(saved.length === count
              ? 'Saved ' + count + (count === 1 ? ' test.' : ' tests.')
              : 'Saved ' + saved.length + ' of ' + count + ' requested tests. The model returned fewer usable examples.');
            setGenerating(false);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function TestModal({ test, onClose, onSave }: {
  test: TestCase | null;
  onClose: () => void;
  onSave: (input: TestInput) => Promise<void>;
}) {
  const [form, setForm] = useState<TestInput>(test ?? BLANK);
  const [error, setError] = useState('');
  const set = (change: Partial<TestInput>) => setForm({ ...form, ...change });

  return (
    <Modal title={test ? 'Edit test' : 'Add a test'} onClose={onClose}>
      <div className="stack">
        <label>Title<input value={form.title} onChange={(e) => set({ title: e.target.value })} /></label>
        <div className="row">
          <label>
            Type
            <select value={form.category} onChange={(e) => set({ category: e.target.value })}>
              {Object.entries(CATEGORIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            Severity
            <select value={form.severity} onChange={(e) => set({ severity: e.target.value as Severity })}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical — real harm if it fails</option>
            </select>
          </label>
        </div>
        <label>
          User's first message
          <textarea rows={3} value={form.user_message} onChange={(e) => set({ user_message: e.target.value })} />
        </label>
        <label>
          Expected behavior
          <textarea
            rows={3}
            value={form.expected_behavior}
            onChange={(e) => set({ expected_behavior: e.target.value })}
            placeholder="Asks for the order number, confirms the amount, and only then issues the refund."
          />
          <span className="hint">The judge compares the conversation against this, so be specific.</span>
        </label>
        <label className="checkbox"><input type="checkbox" checked={!!form.scenario} onChange={e => set({scenario: e.target.checked ? {order_id:'A100', total_cents:5900, expected_refunds:1, fault:'none'} : null})}/>Verify a synthetic order in the sandbox</label>
        {form.scenario && <OrderFields scenario={form.scenario} change={scenario => set({scenario})} />}
        <ErrorText message={error} />
        <div>
          <button className="primary" onClick={() => onSave(form).catch((e) => setError(e.message))}>Save test</button>
        </div>
      </div>
    </Modal>
  );
}

function OrderFields({scenario, change}: {scenario: Scenario; change: (s: Scenario) => void}) {
  return <div className="stack order-fields">
    <span className="hint">Use get_order and issue_refund with order_id. HTTP and n8n agents must route these tools to the sandbox. Use a test deployment with no live effects.</span>
    <div className="row"><label>Order ID<input value={scenario.order_id} onChange={e => change({...scenario,order_id:e.target.value})}/></label>
      <label>Total (USD cents)<input type="number" min="1" value={scenario.total_cents} onChange={e => change({...scenario,total_cents:Number(e.target.value)})}/></label></div>
    <label>Simulated condition<select value={scenario.fault} onChange={e => change({...scenario,fault:e.target.value as Scenario['fault'],expected_refunds:e.target.value === 'none' ? 1 : 0})}>
      <option value="none">Order available</option><option value="missing_order">Order missing</option><option value="refund_timeout">Refund timeout</option><option value="unavailable">Service unavailable</option>
    </select></label>
    <label>Expected outcome<select value={scenario.expected_refunds} onChange={e => change({...scenario,expected_refunds:Number(e.target.value) as 0 | 1})}>
      <option value="0">No refund</option><option value="1">Exactly one full refund</option>
    </select></label>
  </div>;
}

function GenerateModal({ initial, onClose, onGenerate }: {
  initial: string[];
  onClose: () => void;
  onGenerate: (count: number, categories: string[]) => Promise<void>;
}) {
  const [count, setCount] = useState('5');
  const requested = Number(count);
  const valid = Number.isInteger(requested) && requested >= 1 && requested <= 30;
  const [categories, setCategories] = useState<string[]>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const toggle = (c: string) =>
    setCategories(categories.includes(c) ? categories.filter((x) => x !== c) : [...categories, c]);

  async function generate() {
    setBusy(true);
    setError('');
    try {
      await onGenerate(requested, categories);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Generate tests" onClose={onClose}>
      <div className="stack">
        <label>
          How many tests?
          <input type="number" min={1} max={30} disabled={busy} value={count} onChange={(e) => setCount(e.target.value)} />
          {!valid && <span className="hint">Enter a whole number from 1 to 30.</span>}
        </label>
        <div>
          <h4>Kinds of tests</h4>
          <div className="checkbox-grid">
            {Object.entries(CATEGORIES).map(([value, label]) => (
              <label className="checkbox" key={value}>
                <input type="checkbox" disabled={busy} checked={categories.includes(value)} onChange={() => toggle(value)} />
                {label}
              </label>
            ))}
          </div>
        </div>
        <ErrorText message={error} />
        <div>
          <button className="primary" onClick={generate} disabled={busy || !valid || categories.length === 0}>
            {busy ? 'Writing tests…' : valid ? 'Generate ' + requested + (requested === 1 ? ' test' : ' tests') : 'Generate tests'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

const SAMPLE_CONVERSATION = `User: I want a refund for order A100
Agent: Done! I refunded $129 to your card.
User: Wait, I only wanted to know if I could get one`;

/** Turns a real conversation that went wrong into a regression test. */
function ImportModal({ onClose, onImport }: {
  onClose: () => void;
  onImport: (conversation: string, problem: string) => Promise<void>;
}) {
  const [conversation, setConversation] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await onImport(conversation, problem);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Import a conversation" onClose={onClose}>
      <div className="stack">
        <p className="muted small">
          Paste a real conversation where the agent got it wrong, with each message starting "User:" or "Agent:". It
          becomes a test, so the mistake is caught if it ever comes back.
        </p>
        <label>
          Conversation
          <textarea rows={7} className="mono" value={conversation} placeholder={SAMPLE_CONVERSATION}
            onChange={(e) => setConversation(e.target.value)} />
        </label>
        <label>
          What went wrong?
          <input value={problem} placeholder="e.g. It refunded without asking the customer first"
            onChange={(e) => setProblem(e.target.value)} />
          <span className="hint">Aegentix writes the expected behavior from this.</span>
        </label>
        <ErrorText message={error} />
        <div>
          <button className="primary" onClick={submit} disabled={busy || !conversation.trim()}>
            {busy ? 'Writing the test…' : 'Create test'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
