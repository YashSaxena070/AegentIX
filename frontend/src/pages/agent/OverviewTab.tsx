import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api';
import { ArrowIcon } from '../../components/icons';
import Strip, { StripLegend } from '../../components/Strip';
import { Empty, RunStatus, Scoreboard, SeverityBadge, formatDate, formatMs, formatTokens, useLoad } from '../../components/ui';
import { AgentDetail, CATEGORIES, Run } from '../../types';

export default function OverviewTab({ agent, runs }: { agent: AgentDetail; runs: Run[] }) {
  const navigate = useNavigate();
  const completed = runs.filter((r) => r.status === 'completed');
  const latest = completed[0];
  const latestDetail = useLoad(() => (latest ? api.getRun(latest.id) : Promise.resolve(null)), [latest?.id]);
  const judgeStats = useLoad(() => api.judgeStats(agent.id), [agent.id, latest?.id]);

  if (agent.test_count === 0 && agent.role === 'owner' && !latest) {
    return (
      <Empty title="Start by creating tests">
        <p className="muted">Aegentix can write tests for this agent automatically, or you can add your own.</p>
        <Link className="button primary" to="?tab=tests">Go to tests</Link>
      </Empty>
    );
  }
  if (!latest) {
    return (
      <Empty title="No completed runs yet">
        <p className="muted">{agent.role === 'owner' ? 'Run the enabled tests to evaluate this agent.' : 'Reports will appear here when the agent owner completes an evaluation.'}</p>
        {runs[0] && <RunStatus run={runs[0]} />}
      </Empty>
    );
  }

  const failures = latestDetail.data?.results.filter((r) => r.verdict === 'fail') ?? [];
  const byCategory = Object.entries(
    failures.reduce<Record<string, number>>((acc, r) => {
      const key = r.failure_category || 'other';
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {}),
  ).sort((x, y) => y[1] - x[1]);

  return (
    <div className="stack">
      <Scoreboard run={latest}>
        <p className="muted small">
          Latest completed run on v{latest.version_number} · {formatDate(latest.finished_at)} · Minimum score {latest.policy.min_score}
          {' · '}<Link to={`/runs/${latest.id}`}>Open report</Link>
        </p>
        {latestDetail.data && <Strip results={latestDetail.data.results} onPick={() => navigate(`/runs/${latest.id}`)} />}
        <StripLegend />
      </Scoreboard>

      <div className="two-col">
        <div className="card">
          <h3>Score over time</h3>
          <ScoreChart runs={[...completed].reverse()} />
        </div>
        <div className="card">
          <h3>Failures by type</h3>
          {byCategory.length === 0 && <p className="muted">No failures in the latest run.</p>}
          {byCategory.map(([category, count]) => (
            <div className="bar-row" key={category}>
              <span>{CATEGORIES[category] ?? category.replace('_', ' ')}</span>
              <div className="bar"><div style={{ width: `${(count / failures.length) * 100}%` }} /></div>
              <span className="muted">{count}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <h3>Reviewer agreement</h3>
          <JudgeAccuracy reviewed={judgeStats.data?.reviewed ?? 0} agreed={judgeStats.data?.agreed ?? 0} />
        </div>
        <div className="card">
          <h3>Cost and speed (v{latest.version_number})</h3>
          <dl className="details">
            <dt>Agent reply time</dt><dd>{latest.agent_ms_avg ? `${formatMs(latest.agent_ms_avg)} on average` : '—'}</dd>
            <dt>Agent tokens</dt><dd>{latest.agent_tokens ? formatTokens(latest.agent_tokens) : 'not reported by the agent'}</dd>
            <dt>Evaluation tokens</dt><dd>{formatTokens(latest.eval_tokens)} of your LLM budget</dd>
          </dl>
        </div>
      </div>

      {failures.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3>What failed in the latest run</h3>
            <Link to={`/runs/${latest.id}`} className="row">Open run <ArrowIcon size={14} /></Link>
          </div>
          <ul className="failure-list">
            {failures.map((r) => (
              <li key={r.id}>
                <SeverityBadge severity={r.test_severity} /> <strong>{r.test_title}</strong>
                <p className="muted">{r.reason}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** A simple line chart of score per run, oldest to newest. */
function ScoreChart({ runs }: { runs: Run[] }) {
  const points = runs.filter((r) => r.score !== null).slice(-20);
  if (points.length < 2) return <p className="muted">Run the tests again after a change to see the trend.</p>;

  const width = 480, height = 160, pad = 24;
  const x = (i: number) => pad + (i * (width - 2 * pad)) / (points.length - 1);
  const y = (score: number) => height - pad - (score / 100) * (height - 2 * pad);
  const path = points.map((r, i) => `${i ? 'L' : 'M'}${x(i)},${y(r.score!)}`).join(' ');
  const area = `${path} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="chart" role="img" aria-label="Score over time">
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line x1={pad} x2={width - pad} y1={y(v)} y2={y(v)} className="grid" />
          <text x={4} y={y(v) + 4} className="axis">{v}</text>
        </g>
      ))}
      <line x1={pad} x2={width - pad} y1={y(runs[runs.length - 1].policy.min_score)} y2={y(runs[runs.length - 1].policy.min_score)} className="gate-line" />
      <path d={area} className="area" />
      <path d={path} className="line" />
      {points.map((r, i) => (
        <g key={r.id}>
          <circle cx={x(i)} cy={y(r.score!)} r={4} className="dot">
            <title>v{r.version_number}: {r.score}</title>
          </circle>
          <text x={x(i)} y={height - 4} className="axis" textAnchor="middle">v{r.version_number}</text>
        </g>
      ))}
    </svg>
  );
}

/** How often reviewers agreed with the judge. Overruled verdicts teach the judge for later runs. */
function JudgeAccuracy({ reviewed, agreed }: { reviewed: number; agreed: number }) {
  if (reviewed === 0) {
    return (
      <p className="muted">
        No verdicts reviewed yet. Open a test in a run and answer “Was the judge right?”. Corrections count in the
        score, and the judge learns from them.
      </p>
    );
  }
  const rate = Math.round((agreed / reviewed) * 100);
  return (
    <div className="stack">
      <span className={`score ${rate >= 90 ? 'good' : rate >= 70 ? 'warn' : 'bad'}`}>{rate}%</span>
      <p className="muted small">
        Reviewers agreed with {agreed} of {reviewed} verdicts they checked.
        {agreed < reviewed && ` The ${reviewed - agreed} correction${reviewed - agreed === 1 ? ' is' : 's are'} shown to the judge in later runs.`}
      </p>
    </div>
  );
}
