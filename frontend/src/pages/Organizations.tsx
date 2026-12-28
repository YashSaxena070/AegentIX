import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import Activity from '../components/Activity';
import { ErrorText, Loading, useLoad } from '../components/ui';
import type { AccessRole, Organization } from '../types';

export default function Organizations() {
  const {user} = useAuth();
  const orgs = useLoad(api.orgs, []);
  const [selected, setSelected] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const current = orgs.data?.find(o => o.id === selected) ?? orgs.data?.[0];

  async function create(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true); setError('');
    try { const org = await api.createOrg(name.trim()); setName(''); setSelected(org.id); orgs.reload(); }
    catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <>
    <header className="page-header"><div><h1>Organizations</h1>
      <p className="muted">Give a team access to reports for a group of agents.</p></div></header>
    <section className="card stack"><form className="account-form" onSubmit={create}>
      <label>New organization<input value={name} required maxLength={100} onChange={e => setName(e.target.value)} placeholder="Organization name" /></label>
      <button className="primary" disabled={!name.trim() || busy}>Create organization</button>
    </form>
    <ErrorText message={error || orgs.error} />
    <label>Your account ID<input readOnly value={user?.id} onFocus={e => e.target.select()} />
      <span className="hint">Share this ID with an administrator to join their organization.</span></label>
    </section>
    {orgs.data === null && !orgs.error && <Loading />}
    {current && <>
      <label>Organization<select value={current.id} onChange={e => setSelected(e.target.value)}>
        {orgs.data?.map(org => <option key={org.id} value={org.id}>{org.name} · {org.role}</option>)}
      </select></label>
      {current.role === 'owner' || current.role === 'admin' ? <Manage key={current.id} org={current} /> :
        <div className="card stack"><h3>{current.name}</h3>
          <p>You can {current.role === 'viewer' ? 'view reports' : 'view reports and review verdicts'} for shared agents.</p>
          <Link to="/">View agents</Link></div>}
    </>}
  </>;
}

function Manage({org}: {org: Organization}) {
  const {id} = org;
  const owner = org.role === 'owner';
  const [offset, setOffset] = useState(0);
  const details = useLoad(() => api.org(id), [id]);
  const history = useLoad(() => api.orgHistory(id, offset), [id, offset]);
  const agents = useLoad(() => owner ? api.listAgents() : Promise.resolve([]), [owner]);
  const [target, setTarget] = useState('');
  const [role, setRole] = useState<AccessRole>('viewer');
  const [agent, setAgent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const data = details.data;
  const available = agents.data?.filter(a => a.role === 'owner' && !data?.agents.some(item => item.id === a.id));
  const names = new Map([...(data?.members ?? []), ...(data?.agents ?? [])].map(item => [item.id, item.name]));
  async function save(task: () => Promise<void>, success: string) {
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      await task(); setTarget(''); setAgent(''); setRole('viewer'); setMessage(success);
      details.reload(); setOffset(0); if (!offset) history.reload();
    } catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }
  if (details.error) return <ErrorText message={details.error} />;
  if (!data) return <Loading />;
  return <>
    <ErrorText message={error} />{message && <p role="status" className="good">{message}</p>}
    <section className="card stack"><h3>Members</h3>
      <p className="muted">Viewers can read all shared reports. Reviewers can also change verdicts. Administrators can review verdicts, manage viewers and reviewers, and read the audit log.</p>
      <form className="account-form" onSubmit={e => {e.preventDefault(); void save(() => api.grantOrg(id, target.trim(), role), 'Membership saved.');}}>
        <label>Account ID<input required value={target} onChange={e => setTarget(e.target.value)} placeholder="Member’s account ID" /></label>
        <label>Role<select value={role} onChange={e => setRole(e.target.value as AccessRole)}>
          <option value="viewer">Viewer</option><option value="reviewer">Reviewer</option>{owner && <option value="admin">Administrator</option>}
        </select></label>
        <button className="primary" disabled={busy || !target.trim()}>Save member</button>
      </form>
      {data.members.map(member => <div className="account-row" key={member.id}>
        <div><strong>{member.name}</strong> · {member.role}<p className="small muted mono">{member.id}</p></div>
        {member.role !== 'owner' && (owner || member.role !== 'admin') && <div className="actions">
          <button className="secondary small" disabled={busy} onClick={() => {setTarget(member.id);setRole(member.role as AccessRole);}}>Edit role</button>
          <button className="ghost danger small" disabled={busy} onClick={() => {
            if (window.confirm('Remove ' + member.name + ' from ' + org.name + '? Direct report grants will remain.'))
              void save(() => api.removeOrgMember(id, member.id), 'Member removed.');
          }}>Remove</button></div>}
      </div>)}
    </section>
    <section className="card stack"><h3>Shared agents</h3>
      <p className="muted">Members get past and future reports, including transcripts. The owner keeps control of settings and runs. Direct report grants work independently.</p>
      {owner && <form className="account-form" onSubmit={e => {e.preventDefault(); void save(() => api.attachAgent(id, agent), 'Reports shared.');}}>
        <label>Agent<select required value={agent} onChange={e => setAgent(e.target.value)}>
          <option value="">Select an agent you own</option>
          {available?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        <button className="primary" disabled={busy || !agent}>Share reports</button>
      </form>}
      <ErrorText message={agents.error} />
      {data.agents.length === 0 && <p className="muted">No agents shared yet.</p>}
      {data.agents.map(item => <div className="account-row" key={item.id}><Link to={'/agents/' + item.id}>{item.name}</Link>
        {owner && <button className="ghost danger small" disabled={busy} onClick={() => {
          if (window.confirm('Stop sharing these reports with ' + org.name + '?'))
            void save(() => api.detachAgent(id, item.id), 'Organization access removed.');
        }}>Stop sharing</button>}</div>)}
    </section>
    <section className="card stack"><h3>Audit log</h3><ErrorText message={history.error} />
      {history.data && <Activity entries={history.data} names={names} />}
      {(offset > 0 || history.data?.length === 100) && <div className="actions">
        <button className="secondary" disabled={offset === 0} onClick={() => setOffset(offset - 100)}>Newer</button>
        <button className="secondary" disabled={history.data?.length !== 100} onClick={() => setOffset(offset + 100)}>Older</button>
      </div>}
    </section>
  </>;
}
