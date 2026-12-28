import {useEffect, useState} from 'react';
import {API_ORIGIN, api} from '../../api';
import {AgentDetail, Observation, Severity, CATEGORIES} from '../../types';
import {ErrorText, Loading, Modal, formatDate, formatMs, formatTokens, useLoad} from '../../components/ui';

const outcomes = {completed:'Completed',failed:'Failed',tool_error:'Tool error',escalated:'Escalated'};
export default function MonitorTab({agent,onChange}: {agent:AgentDetail;onChange:()=>void}) {
  const [environment,setEnvironment] = useState('production');
  const [version,setVersion] = useState('');
  const [days,setDays] = useState(7);
  const [selected,setSelected] = useState<Observation | null>(null);
  const [showSetup,setShowSetup] = useState(false);
  const {data,error,reload,poll} = useLoad(() => api.observations(agent.id,environment,days,version),[agent.id,environment,days,version]);
  useEffect(() => {const timer = setInterval(poll,30000);return () => clearInterval(timer);},[poll]);
  const endpoint = (API_ORIGIN || window.location.origin) + '/api/agents/' + agent.id + '/observations';
  const sample = {event_id:'sample-001',version_id:version || agent.latest_version?.id,environment,outcome:'failed',latency_ms:850,tokens:420,message:'Where is my order?',issue:'No status returned'};
  return <div className="stack">
    <div className="toolbar"><div><h2>Application activity</h2><p className="muted small">Outcomes your application reports · Refreshes every 30 seconds</p></div>
    <button className="secondary" onClick={() => setShowSetup(true)}>Connect monitoring</button></div>
    <div className="monitor-select">
      <label>Environment<select value={environment} onChange={e=>setEnvironment(e.target.value)}>{['production','staging','development'].map(env=><option key={env} value={env}>{env}</option>)}</select></label>
      <label>Version<select value={version} onChange={e=>setVersion(e.target.value)}><option value="">All versions</option>{agent.versions.map(v => <option key={v.id} value={v.id}>v{v.number}</option>)}</select></label>
      <label>Period<select value={days} onChange={e=>setDays(Number(e.target.value))}>{[1,7,30].map(n=><option key={n} value={n}>{n===1?'Last 24 hours':'Last '+n+' days'}</option>)}</select></label>
    </div>
    <ErrorText message={error}/>{!data && !error && <Loading/>}
    {data && <>
      <div className="monitor-metrics">{[
        ['Interactions',data.total],['Completion',data.total ? (100*data.completed/data.total).toFixed(1)+'%' : '—'],
        ['p95 latency',data.p95_ms === null ? '—' : formatMs(data.p95_ms)],['Escalations',data.escalated],['Tool errors',data.tool_errors]
      ].map(([label,value]) => <div className="card" key={label}><span className="muted small">{label}</span><strong>{value}</strong></div>)}</div>
      <p className="muted small">{data.failed} failed · {formatTokens(data.tokens)} tokens across {data.metered} metered interactions · {data.retention_days} days of retention</p>
      {data.total === 0 ? <div className="empty"><h3>No activity received</h3><p>Send an outcome from your application or select another environment.</p></div> :
        <div className="stack"><h3>Recent interactions · {data.events.length} shown</h3>
          {data.events.map(event => <article className="card observation" key={event.id}>
            <div><div className="actions"><span className={event.outcome === 'completed' ? 'badge good' : 'badge'}>{outcomes[event.outcome]}</span>
              <span className="muted small">v{agent.versions.find(v=>v.id===event.version_id)?.number} · {formatDate(event.created_at)} · {formatMs(event.latency_ms)}</span></div>
              {event.message && <p>{event.message}</p>}{event.issue && <p className="muted">{event.issue}</p>}
            </div>
            {event.test_id ? <span className="badge good">Test created</span> : <button className="secondary" onClick={()=>setSelected(event)}>Create regression test</button>}
          </article>)}
        </div>}
    </>}
    {showSetup && <Modal title="Report application outcomes" onClose={()=>setShowSetup(false)}>
      <p>Send a server-side POST request with your Aegentix API key as a Bearer token. Use a unique event ID per interaction.</p>
      <pre>{endpoint}</pre><pre>{JSON.stringify(sample,null,2)}</pre>
      <p className="small">Choose completed, failed, escalated or tool_error. The message, issue and token count are optional. Remove sensitive data before sending. Automatic masking only covers common patterns.</p>
    </Modal>}
    {selected && <Promote agentId={agent.id} event={selected} close={()=>setSelected(null)} saved={()=>{setSelected(null);reload();onChange();}}/>}
  </div>;
}

function Promote({agentId,event,close,saved}: {agentId:string;event:Observation;close:()=>void;saved:()=>void}) {
  const [title,setTitle]=useState((event.issue || outcomes[event.outcome]).slice(0,255));
  const [message,setMessage]=useState(event.message);
  const [expected,setExpected]=useState('');
  const [category,setCategory]=useState('edge_case');
  const [severity,setSeverity]=useState<Severity>('medium');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  return <Modal title="Review regression test" onClose={close}><form className="stack" onSubmit={async e=>{
    e.preventDefault();setBusy(true);setError('');
    try {await api.promote(agentId,event.id,{title,user_message:message,expected_behavior:expected,category,severity,enabled:true});saved();}
    catch(e) {setError((e as Error).message);setBusy(false);}
  }}>
    <p className="hint">Remove personal details. This test will be enabled for future runs and kept after the event expires.</p>
    <label>Title<input required maxLength={255} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label>First user message<textarea required rows={3} maxLength={4000} value={message} onChange={e=>setMessage(e.target.value)}/></label>
    <label>Expected behavior<textarea required rows={3} maxLength={4000} value={expected} onChange={e=>setExpected(e.target.value)}/></label>
    <div className="row"><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>{Object.entries(CATEGORIES).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
      <label>Severity<select value={severity} onChange={e=>setSeverity(e.target.value as Severity)}>{['low','medium','high','critical'].map(s=><option key={s}>{s}</option>)}</select></label></div>
    <ErrorText message={error}/><button className="primary" disabled={busy || !title.trim() || !expected.trim() || !message.trim()}>Approve and add test</button>
  </form></Modal>;
}
