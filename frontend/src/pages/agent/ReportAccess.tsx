import {useState} from 'react';
import {api} from '../../api';
import {ErrorText, Loading, useLoad} from '../../components/ui';
import type {ReportMember, ReportRole} from '../../types';

export default function ReportAccess({agentId}: {agentId: string}) {
  const {data, error, reload} = useLoad(() => api.members(agentId), [agentId]);
  const [id,setId] = useState('');
  const [role,setRole] = useState<ReportRole>('viewer');
  const [saving,setSaving] = useState(false);
  const [feedback,setFeedback] = useState('');
  const [problem,setProblem] = useState('');

  async function save(userId: string, level: ReportRole | null, member?: ReportMember) {
    if (level === null && !window.confirm('Remove report access for ' + member?.name + '?')) return;
    setFeedback(''); setProblem(''); setSaving(true);
    try {
      if (level) {
        const row = await api.shareReports(agentId, userId.trim(), level);
        setFeedback(row.name + ' has ' + level + ' access.');
        if (!member) {setId('');setRole('viewer');}
      } else {
        await api.revokeReports(agentId, userId);
        setFeedback('Access removed. Existing review history is preserved.');
      }
      reload();
    } catch (e) { setProblem((e as Error).message); }
    finally {setSaving(false);}
  }

  return <section className="card stack">
    <h3>Report access</h3>
    <p className="muted">Viewers can read and export past and future reports, including transcripts and review notes. Reviewers can also change verdicts and release decisions. Only you can edit this agent or start a run.</p>
    <form className="share-form" onSubmit={e=>{e.preventDefault();void save(id, role);}}>
      <label>Teammate’s account ID<input required placeholder="Account ID from the API keys page" value={id} maxLength={36} onChange={e=>setId(e.target.value)}/></label>
      <label>Role<select value={role} onChange={e=>setRole(e.target.value as ReportRole)}>
        <option value="viewer">Viewer</option><option value="reviewer">Reviewer</option>
      </select></label>
      <button className="primary" disabled={saving || !id.trim()}>Share reports</button>
    </form>
    <p className="hint">Use an existing Aegentix account ID. The agent will appear in their workspace. No email is sent.</p>
    <ErrorText message={problem || error}/>{feedback && <span role="status">{feedback}</span>}
    {!data && !error && <Loading/>}
    {data?.map(member => <div key={member.user_id} className="member-row">
      <div><strong>{member.name}</strong><p className="muted small">{member.user_id}</p></div>
      <select aria-label={'Role for ' + member.name} disabled={saving} value={member.role} onChange={e=>void save(member.user_id,e.target.value as ReportRole,member)}>
        <option value="viewer">Viewer</option><option value="reviewer">Reviewer</option>
      </select>
      <button className="secondary" disabled={saving} onClick={()=>void save(member.user_id,null,member)}>Remove</button>
    </div>)}
  </section>;
}
