import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TallyBar } from '../../components/Strip';
import { Empty, RunStatus, Score, duration, formatDate, formatTokens } from '../../components/ui';
import type { Run } from '../../types';

export default function RunsTab({ runs }: { runs: Run[] }) {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string[]>([]);

  if (runs.length === 0) return <Empty title="No runs yet"><p className="muted">The first evaluation will appear here.</p></Empty>;

  const toggle = (id: string) =>
    setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected.slice(-1), id]);

  function compare() {
    // Older run is "before", newer is "after".
    const [a, b] = runs.filter((r) => selected.includes(r.id)).reverse();
    navigate(`/compare?a=${a.id}&b=${b.id}`);
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <p className="muted">Tick two runs to compare them test by test.</p>
        <button className="secondary" disabled={selected.length !== 2} onClick={compare}>Compare selected</button>
      </div>
      <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th />
            <th>Started</th>
            <th>Version</th>
            <th>Status</th>
            <th>Score</th>
            <th>Results</th>
            <th>Critical fails</th>
            <th>Took</th>
            <th title="Tokens Aegentix used on your LLM account for this run">Tokens</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => (
            <tr key={run.id}>
              <td>
                <input
                  type="checkbox"
                  checked={selected.includes(run.id)}
                  disabled={run.status !== 'completed'}
                  onChange={() => toggle(run.id)}
                  aria-label="Select for comparison"
                />
              </td>
              <td>
                <Link to={`/runs/${run.id}`}>{formatDate(run.created_at)}</Link>
                {run.trigger === 'schedule' && <span className="badge" style={{ marginLeft: 6 }}>Scheduled</span>}
              </td>
              <td>v{run.version_number}</td>
              <td><RunStatus run={run} /></td>
              <td><Score score={run.score} /></td>
              <td>
                <div className="row">
                  <TallyBar passed={run.passed} failed={run.failed} errored={run.errored} total={run.total} />
                  <span className="small muted nowrap">{run.passed}/{run.total} passed</span>
                </div>
              </td>
              <td className={run.critical_failures ? 'bad' : ''}>{run.critical_failures}</td>
              <td className="muted">{duration(run)}</td>
              <td className="muted">{formatTokens(run.eval_tokens)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
