import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { BackIcon, ChevronIcon } from '../components/icons';
import Strip, { StripLegend, cellClass } from '../components/Strip';
import Transcript from '../components/Transcript';
import {exportCsv, OrderEvidence, RunInsights} from '../components/RunInsights';
import {
  ErrorText, Loading, RunStatus, Scoreboard, SeverityBadge, VerdictBadge, duration, formatDate, formatMs, formatTokens,
  isActive, useLoad,
} from '../components/ui';
import { CATEGORIES, Diagnosis, Result, Verdict } from '../types';

type Filter = 'all' | Verdict;
const FILTER_LABEL = { all: 'All', fail: 'Failed', pass: 'Passed', error: 'Could not judge', pending: 'Not run yet' };

export default function RunPage() {
  const { runId = '' } = useParams();
  const { data: run, error, reload, poll } = useLoad(() => api.getRun(runId), [runId]);
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  // While the run is going, fetch it again every 2 seconds so the strip fills in.
  useEffect(() => {
    if (!run || !isActive(run)) return;
    const timer = setInterval(poll, 2000);
    return () => clearInterval(timer);
  }, [run, poll]);

  if (error && !run) return <><ErrorText message={error} /><button className="secondary" onClick={reload}>Try again</button></>;
  if (!run) return <Loading />;

  const results = run.results.filter((r) => filter === 'all' || r.verdict === filter);
  const counts = (f: Filter) => (f === 'all' ? run.results.length : run.results.filter((r) => r.verdict === f).length);

  // Clicking a cell in the strip opens that test's conversation and scrolls to it.
  function pick(id: string) {
    setFilter('all');
    setOpen(id);
    requestAnimationFrame(() => document.getElementById(`result-${id}`)?.scrollIntoView({ block: 'start' }));
  }

  return (
    <>
      <Link to={`/agents/${run.agent_id}?tab=runs`} className="back"><BackIcon size={14} /> Back to agent</Link>
      <div className="page-header">
        <div>
          <h1>Run on v{run.version_number}</h1>
          <p className="muted">{formatDate(run.created_at)} · took {duration(run)}</p>
        </div>
        <div className="actions report-actions"><RunStatus run={run} />
          {isActive(run) ? run.role === 'owner' && <button className="secondary" onClick={async () => {
            try { await api.cancelRun(run.id); reload(); }
            catch (e) { setActionError((e as Error).message); }
          }}>Cancel run</button> : <>
            <button className="secondary" onClick={() => window.print()}>Print report</button>
            <button className="primary" onClick={() => exportCsv(run)}>Export CSV</button></>}
        </div>
      </div>
      <ErrorText message={actionError} />
      {error && <ErrorText message="Couldn’t refresh the report. Showing the last update." />}
      {run.manifest.scripted && <p className="hint">Offline ShopBot demo · Scripted checks evaluate the original examples. Edited or new tests need a model.</p>}

      {run.status === 'failed' && <ErrorText message={run.error} />}

      <Scoreboard run={run}>
        <Strip results={run.results} selected={open} onPick={pick} active={run.status === 'running'} />
        <StripLegend />
      </Scoreboard>
      {!isActive(run) && <RunInsights run={run} pick={pick} />}

      <div className="tabs" role="tablist">
          {(['all', 'fail', 'pass', 'error', 'pending'] as Filter[]).filter(f => f !== 'pending' || counts(f) > 0).map((f) => (
          <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>
            {FILTER_LABEL[f]} <span className="count">{counts(f)}</span>
          </button>
        ))}
      </div>

      {results.length === 0 ? (
        <p className="muted">No tests in this group.</p>
      ) : (
        <div className="result-list">
          {results.map((r) => {
            const isOpen = open === r.id;
            return (
              <div className={`result ${isOpen ? 'open' : ''}`} id={`result-${r.id}`} key={r.id}>
                <button className="result-header" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>
                  <span className={`num ${cellClass(r.verdict, r.test_severity)}`}>{run.results.indexOf(r) + 1}</span>
                  <strong>{r.test_title}{run.repeats > 1 && <small className="muted"> · Trial {r.attempt}/{run.repeats}</small>}<span className="mobile-verdict"><VerdictBadge verdict={r.verdict}/></span></strong>
                  <span className="muted small hide-sm">{CATEGORIES[r.test_category] ?? r.test_category}</span>
                  <span className="hide-sm">
                    <SeverityBadge severity={r.test_severity} />
                    <VerdictBadge verdict={r.verdict} />
                  </span>
                  <span className="chevron"><ChevronIcon /></span>
                </button>
                {r.reason && <p className={r.verdict === 'fail' ? 'reason bad-text' : 'reason muted'}>{r.reason}</p>}
                {isOpen && (
                  <div className="result-body">
                    <p className="small"><strong>Expected:</strong> {r.expected_behavior}</p>
                    <OrderEvidence result={r}/>
                    {run.role === 'owner' && r.verdict === 'fail' && run.status === 'completed' && !run.manifest.scripted && <Analysis result={r} />}
                    {r.transcript.length ? <Transcript steps={r.transcript} /> : <p className="muted">Not run yet.</p>}
                    {r.duration_ms > 0 && (
                      <p className="muted small">
                        Took {formatMs(r.duration_ms)} in total
                        {r.agent_ms > 0 && ` · the agent took ${formatMs(r.agent_ms)}`}
                        {r.agent_tokens > 0 && ` and ${formatTokens(r.agent_tokens)} tokens`} · evaluation used{' '}
                        {formatTokens(r.eval_tokens)} tokens
                      </p>
                    )}
                    {run.role !== 'viewer' && r.judge_verdict !== 'pending' && run.status === 'completed' && <ReviewBox result={r} onSaved={reload} />}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function Analysis({result}: {result: Result}) {
  const [diagnosis,setDiagnosis] = useState<Diagnosis | null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  if (diagnosis) return <section className="order-fields">
    <h3>AI hypothesis · Turn {diagnosis.turn}</h3><p>{diagnosis.hypothesis}</p>
    <strong>Suggested change</strong><p>{diagnosis.suggestion}</p>
    <details><summary>Recorded evidence from turn {diagnosis.turn}</summary><Transcript steps={result.transcript.filter(s => s.turn === diagnosis.turn)}/></details>
  </section>;
  return <div className="stack"><div><button className="secondary" disabled={busy || !result.transcript.length} onClick={async () => {
    setBusy(true);setError('');
    try { setDiagnosis(await api.diagnose(result.id)); } catch(e) { setError((e as Error).message); } finally { setBusy(false); }
  }}>{busy ? 'Analyzing…' : 'Analyze failure'}</button>
  <p className="hint">Sends the masked transcript to your configured model. Uses evaluation tokens and leaves the verdict unchanged.</p></div><ErrorText message={error}/></div>;
}

/** Lets a person confirm or overrule the judge. Overruled verdicts count in the score and
 * are shown to the judge as examples in this agent's next runs. */
function ReviewBox({ result, onSaved }: { result: Result; onSaved: () => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const flipped = result.judge_verdict === 'pass' ? 'fail' : 'pass';

  async function save(verdict: 'pass' | 'fail' | null) {
    setError('');
    try {
      await api.reviewResult(result.id, verdict, note);
      onSaved();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (result.human_verdict) {
    const agreed = result.human_verdict === result.judge_verdict;
    return (
      <div className="review done">
        <span>
          {agreed
            ? 'A reviewer confirmed the judge.'
            : `A reviewer changed this from ${result.judge_verdict} to ${result.human_verdict}.`}
          {result.human_note && <span className="muted"> “{result.human_note}”</span>}
        </span>
        <button className="link small" onClick={() => save(null)}>Undo</button>
      </div>
    );
  }
  if (result.judge_verdict === 'error') return null;

  return (
    <div className="review">
      <span className="small"><strong>Was the judge right?</strong></span>
      <div className="row">
        <button className="secondary small" onClick={() => save(result.judge_verdict as 'pass' | 'fail')}>Yes</button>
        <button className="secondary small" onClick={() => save(flipped)}>No, it should {flipped}</button>
        <input
          className="compact"
          placeholder="Why? The judge learns from this (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <ErrorText message={error} />
    </div>
  );
}
