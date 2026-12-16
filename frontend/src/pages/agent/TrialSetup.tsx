import {useState} from 'react';
import {api} from '../../api';
import {ErrorText, Loading, Modal, useLoad} from '../../components/ui';
import {AgentDetail} from '../../types';

export default function TrialSetup({agent, close, start}: {
  agent: AgentDetail; close: () => void;
  start: (version: string, fresh: boolean, repeats: number, ids?: string[]) => Promise<void>;
}) {
  const tests = useLoad(() => api.listTests(agent.id), [agent.id]);
  const [version, setVersion] = useState(agent.latest_version?.id ?? '');
  const [repeats, setRepeats] = useState(3);
  const [selected, setSelected] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const enabled = tests.data?.filter(t => t.enabled) ?? [];
  const ids = selected ?? enabled.map(t => t.id);
  const partial = ids.length !== enabled.length;
  return <Modal title="Configure a fresh run" onClose={close}>
    <div className="stack">
      <div className="row">
        <label>Agent version<select value={version} onChange={e => setVersion(e.target.value)}>
          {agent.versions.map(v => <option key={v.id} value={v.id}>Version {v.number} · {v.connector}</option>)}
        </select></label>
        <label>Trials per test<select value={repeats} onChange={e => setRepeats(Number(e.target.value))}>
          {[1,2,3,4,5,6,7,8,9,10].map(n => <option key={n} value={n}>{n}</option>)}
        </select></label>
      </div>
      <div className="toolbar"><strong>{ids.length} of {enabled.length} enabled tests</strong><button className="link" onClick={() => setSelected(partial ? null : [])}>{partial ? 'Select all' : 'Clear selection'}</button></div>
      {!tests.data && !tests.error && <Loading />}
      <div className="trial-tests stack">{enabled.map(t => <label className="checkbox" key={t.id}>
        <input type="checkbox" checked={ids.includes(t.id)} onChange={e => setSelected(e.target.checked ? [...ids,t.id] : ids.filter(id => id !== t.id))}/>
        {t.title}
      </label>)}</div>
      {enabled.length === 0 && tests.data && <p>Enable at least one test first.</p>}
      <p className="muted small">Each attempt uses a separate session with caching off. More trials increase token use. Runs that omit enabled tests cannot approve a release.</p>
      {agent.release_policy.require_consistency && repeats === 1 && <p className="warn">Your policy requires at least two trials.</p>}
      <ErrorText message={error || tests.error}/>
      <button className="primary" disabled={!ids.length || busy} onClick={async () => {
        setBusy(true);
        try { await start(version, true, repeats, partial ? ids : undefined); }
        catch (e) { setError((e as Error).message); setBusy(false); }
      }}>{busy ? 'Starting…' : 'Start ' + (ids.length * repeats) + (ids.length*repeats === 1 ? ' attempt' : ' attempts')}</button>
    </div>
  </Modal>;
}
