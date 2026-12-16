import { CATEGORIES, Result, RunDetail } from '../types';
import { formatDate, formatMs } from './ui';

function groupBy(results: Result[], key: 'test_id' | 'test_category') {
  const groups = new Map<string, Result[]>();
  for (const r of results) {
    if (!groups.has(r[key])) groups.set(r[key], []);
    groups.get(r[key])!.push(r);
  }
  return Array.from(groups.values());
}

// The interval is a sample estimate. It does not establish independence between trials.
function wilson(passed: number, n: number) {
  if (!n) return 'No judged trials';
  const z = 1.96, rate = passed / n, scale = 1 + z*z/n;
  const center = (rate + z*z/(2*n)) / scale;
  const spread = z * Math.sqrt(rate*(1-rate)/n + z*z/(4*n*n)) / scale;
  return Math.round((center-spread)*100) + '–' + Math.round((center+spread)*100) + '%';
}

export function RunInsights({run, pick}: {run: RunDetail; pick: (id: string) => void}) {
  const groups = groupBy(run.results, 'test_id');
  const categories = groupBy(run.results, 'test_category');
  const observed = new Set(run.results.flatMap(r => r.transcript.filter(s => s.role === 'tool').map(s => s.tool)));
  const declared = run.manifest.tools ?? [];
  const unused = declared.filter(t => !observed.has(t.name));
  const stable = groups.filter(group => group.every(r => r.verdict === 'pass')).length;
  return <div className="stack">
    <div className="insight-grid">
      <section className="card"><h3>Pass rate by category</h3>
        {categories.map(rows => {
          const category = rows[0].test_category;
          const judged = rows.filter(r => r.verdict === 'pass' || r.verdict === 'fail');
          const passed = rows.filter(r => r.verdict === 'pass').length;
          return <div key={category} className="measure">
            <span>{CATEGORIES[category] ?? category}</span><div><i style={{width: (judged.length ? 100*passed/judged.length : 0)+'%'}}/></div>
            <span>{judged.length ? passed + ' / ' + judged.length : '—'}</span>
          </div>;
        })}
        <p className="hint">Passed attempts out of judged attempts</p>
      </section>
      <section className="card"><h3>Run evidence</h3>
        <dl className="evidence-list">
          <dt>Trials per test</dt><dd>{run.repeats}</dd>
          <dt>Passed every trial</dt><dd>{stable} / {groups.length}</dd>
          {run.repeats > 1 && <><dt>Mixed verdicts</dt><dd>{run.inconsistent}</dd></>}
          <dt>p95 reply time</dt><dd>{run.p95_ms === null ? '—' : formatMs(run.p95_ms)}</dd>
          <dt>Declared tools seen</dt><dd>{declared.length ? (declared.length - unused.length) + ' / ' + declared.length : '—'}</dd>
        </dl>
        {unused.length > 0 && <p className="hint">Unseen tools include {unused.map(t => t.name).join(', ')}.</p>}
        {run.skipped > 0 && <p className="warn small">Skipped tests include {run.manifest.skipped_titles?.join(', ')}.</p>}
      </section>
    </div>
    {run.repeats > 1 && <details className="card report-section" open={run.inconsistent > 0}>
      <summary>Consistency by test · {run.inconsistent} mixed</summary>
      <div className="table-wrap"><table><thead><tr><th>Test</th><th>Passed / judged</th><th>95% interval</th><th>Verdicts</th></tr></thead>
        <tbody>{groups.map(group => {
          const passed = group.filter(r => r.verdict === 'pass').length;
          const failed = group.filter(r => r.verdict === 'fail').length;
          const n = passed + failed;
          const inspect = group.find(r => r.verdict !== 'pass') ?? group[0];
          return <tr key={inspect.test_id}><td><button className="link" onClick={() => pick(inspect.id)}>{inspect.test_title}</button></td>
            <td>{passed} / {n}</td><td>{wilson(passed, n)}</td>
            <td>{n !== run.repeats ? 'Incomplete' : passed && failed ? 'Mixed' : passed ? 'All passed' : 'All failed'}</td></tr>;
        })}</tbody></table></div>
      <p className="hint">Wilson intervals estimate the pass rate using judged trials. Small samples and correlated replies limit certainty.</p>
    </details>}
    <details className="card report-section"><summary>Release policy and review history · {run.reviews.length} events</summary>
      <p>Minimum score {run.policy.min_score} · Zero critical failures · Full coverage
        {run.policy.require_consistency && ' · Consistency required'}{run.policy.max_p95_ms && ' · p95 limit ' + formatMs(run.policy.max_p95_ms)}</p>
      <p className="muted">{run.manifest.model ? 'Evaluator model ' + run.manifest.model + ' · ' + run.manifest.correction_count + ' prior corrections' : 'Legacy run. Full evaluator settings unavailable.'}</p>
      {run.reviews.map((e,i) => <div className="review-event" key={i}>
        <button className="link" onClick={() => pick(e.result_id)}>{run.results.find(r => r.id === e.result_id)?.test_title}</button>
        <p>{e.previous ?? 'Original verdict'} → {e.verdict ?? 'Review removed'} · {formatDate(e.created_at)} · Reviewer {e.reviewer_id.slice(0,8)}</p>
        {e.note && <p>{e.note}</p>}
      </div>)}
      {run.manifest.model && <details><summary>View run configuration</summary><pre>{JSON.stringify(run.manifest,null,2)}</pre></details>}
    </details>
  </div>;
}

export function OrderEvidence({result}: {result: Result}) {
  const {outcome, scenario} = result;
  if (!scenario.order_id) return null;
  return <div className="order-fields stack">
    <strong>Sandbox order {scenario.order_id} · {scenario.fault?.replace(/_/g, ' ') === 'none' ? 'Order available' : scenario.fault?.replace(/_/g, ' ')}</strong>
    {outcome.observed ? <div className="actions">
      <span className="badge">{outcome.refunds} of {outcome.expected} expected refunds</span>
      <span className="badge">${((outcome.refunded_cents ?? 0)/100).toFixed(2)} refunded</span>
      <span className="badge">{outcome.invalid} invalid attempts</span>
    </div> : <span className="muted">No verified order activity</span>}
  </div>;
}

export function exportCsv(run: RunDetail) {
  // Keep messages, tool arguments, notes and the transcript out of the summary export.
  const rows = [['Run ID','Version','Release','Test','Category','Trial','Severity','Judge','Final','Failure type','Duration (ms)'],
    ...run.results.map(r => [run.id, run.version_number, run.release, r.test_title, r.test_category, r.attempt, r.test_severity, r.judge_verdict, r.verdict, r.failure_category, r.duration_ms])];
  const escape = (value: string | number) => {
    const s = String(value);
    return '"' + (/^\s*[=+@-]/.test(s) ? "'" : '') + s.replace(/"/g,'""') + '"';
  };
  const csv = rows.map(row => row.map(escape).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], {type:'text/csv;charset=utf-8'}));
  link.download = 'aegentix-' + run.id + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
