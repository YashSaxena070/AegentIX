import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { AlertIcon, ArrowIcon, BackIcon, CheckIcon } from '../components/icons';
import { CellMark, cellClass } from '../components/Strip';
import { ErrorText, Loading, Score, ScoreRing, SeverityBadge, VerdictBadge, formatMs, formatTokens, useLoad } from '../components/ui';
import type { CompareRow, Run } from '../types';

const CHANGE_LABEL = {
  modified: 'Test changed',
  incomplete: 'Incomplete',
  regression: 'Regression',
  fixed: 'Fixed',
  new: 'New test',
  removed: 'Removed',
  same: 'No change',
};

function ChangeLabel({ change }: { change: CompareRow['change'] }) {
  if (change === 'regression') return <span className="row bad"><AlertIcon size={14} /> {CHANGE_LABEL[change]}</span>;
  if (change === 'fixed') return <span className="row good"><CheckIcon size={14} /> {CHANGE_LABEL[change]}</span>;
  return <span className="muted">{CHANGE_LABEL[change]}</span>;
}

export default function ComparePage() {
  const [params] = useSearchParams();
  const a = params.get('a') ?? '';
  const b = params.get('b') ?? '';
  const { data, error } = useLoad(() => api.compareRuns(a, b), [a, b]);

  if (error) return <ErrorText message={error} />;
  if (!data) return <Loading />;
  const { run_a, run_b } = data;

  return (
    <>
      <Link to={`/agents/${run_a.agent_id}?tab=runs`} className="back"><BackIcon size={14} /> Back to agent</Link>
      <div className="page-header">
        <div>
          <h1>v{run_a.version_number} to v{run_b.version_number}</h1>
          <p className="muted">The same tests, run on both versions.</p>
        </div>
      </div>

      <section className="scoreboard" aria-label="Score change">
        <div className="total">
          <div className="row compare-scores">
            <span className="from"><Score score={run_a.score} /><small>v{run_a.version_number}</small></span>
            <ArrowIcon size={16} />
            <ScoreRing score={run_b.score} size={116} />
          </div>
          {data.score_change !== null && (
            <span className={`gate ${data.score_change >= 0 ? 'ready' : 'blocked'}`}>
              {data.score_change >= 0 ? '+' : ''}{data.score_change} points
            </span>
          )}
        </div>
        <div className="body">
          <dl className="tally">
            <div><dt>regressions</dt><dd className={data.regressions ? 'bad' : ''}>{data.regressions}</dd></div>
            <div><dt>fixed</dt><dd className="good">{data.fixes}</dd></div>
          </dl>
          {/* Two strips, one column per test: before on top, after below. Regressions are ringed. */}
          <div className="compare-strip">
            <span className="label">v{run_a.version_number}</span>
            <ol className="strip" aria-label={`Results on v${run_a.version_number}`}>
              {data.rows.map((row) => (
                <li key={row.test_id} className={cellClass(row.before, row.test_severity)} title={`${row.test_title}: ${row.before ?? 'not run'}`}>
                  <CellMark verdict={row.before ?? 'pending'} />
                </li>
              ))}
            </ol>
            <span className="label">v{run_b.version_number}</span>
            <ol className="strip" aria-label={`Results on v${run_b.version_number}`}>
              {data.rows.map((row) => (
                <li
                  key={row.test_id}
                  className={`${cellClass(row.after, row.test_severity)} ${row.change === 'regression' ? 'regression' : ''}`}
                  title={`${row.test_title}: ${row.after ?? 'not run'}`}
                >
                  <CellMark verdict={row.after ?? 'pending'} />
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <CostChange before={run_a} after={run_b} />
      {(run_a.repeats > 1 || run_b.repeats > 1) && <p className="muted">A test passes when every attempt passes. A single failed attempt counts as a failure.</p>}
      {data.score_change === null && <p className="muted">No direct score comparison. Check for changed tests, different trial counts or incomplete runs.</p>}

      {data.regressions > 0 && (
        <ErrorText message={`v${run_b.version_number} broke behavior that worked in v${run_a.version_number}. Check the regressions before shipping.`} />
      )}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Test</th>
              <th>Severity</th>
              <th>v{run_a.version_number}</th>
              <th>v{run_b.version_number}</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.test_id} className={`change-${row.change}`}>
                <td>{row.test_title}</td>
                <td><SeverityBadge severity={row.test_severity} /></td>
                <td><VerdictBadge verdict={row.before} /></td>
                <td><VerdictBadge verdict={row.after} /></td>
                <td><ChangeLabel change={row.change} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Open the runs to see full conversations: <Link to={`/runs/${run_a.id}`}>v{run_a.version_number} run</Link> ·{' '}
        <Link to={`/runs/${run_b.id}`}>v{run_b.version_number} run</Link>
      </p>
    </>
  );
}

// A version that passes the same tests but is much slower or costlier still deserves a look.
const COST_FLAG_RATIO = 1.5;

function CostChange({ before, after }: { before: Run; after: Run }) {
  const rows = [
    { label: 'Agent reply time (average)', a: before.agent_ms_avg, b: after.agent_ms_avg, show: formatMs, worse: 'slower' },
    { label: 'Agent tokens', a: before.agent_tokens, b: after.agent_tokens, show: formatTokens, worse: 'more tokens' },
    { label: 'Evaluation tokens', a: before.eval_tokens, b: after.eval_tokens, show: formatTokens, worse: 'more tokens' },
  ].filter((r) => r.a > 0 || r.b > 0);
  if (rows.length === 0) return null;

  return (
    <section className="card">
      <h3>Cost and speed</h3>
      <div className="table-wrap" style={{ marginTop: 12 }}>
        <table>
          <thead>
            <tr><th /><th className="right">v{before.version_number}</th><th className="right">v{after.version_number}</th><th>Change</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const ratio = r.a ? r.b / r.a : 0;
              return (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  <td className="right">{r.show(r.a)}</td>
                  <td className="right">{r.show(r.b)}</td>
                  <td>
                    {ratio >= COST_FLAG_RATIO ? (
                      <span className="row warn"><AlertIcon size={14} /> {ratio.toFixed(1)}× {r.worse}</span>
                    ) : (
                      <span className="muted">{r.a ? `${ratio.toFixed(2)}×` : '—'}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
