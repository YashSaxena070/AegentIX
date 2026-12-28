// Small building blocks used across pages.
import { DependencyList, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import type { Run, Severity, Verdict } from '../types';
import { AlertIcon, CloseIcon, FailMark, PassMark } from './icons';

/** Loads data when the page opens; `reload()` fetches it again. */
export function useLoad<T>(load: () => Promise<T>, deps: DependencyList) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const pending = useRef(false);
  const reload = useCallback(() => {
    const request = ++generation.current;
    pending.current = true;
    load().then(value => {
      if (request === generation.current) {setError('');setData(value);}
    }).catch(e => {if (request === generation.current) setError(e.message);})
      .finally(() => { if (request === generation.current) pending.current = false; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    setData(null);
    setError('');
    reload();
    return () => { generation.current++; };
  }, [reload]);
  // Background ticks should never invalidate a slow request. Explicit refreshes still can.
  const poll = useCallback(() => { if (!pending.current) reload(); }, [reload]);
  return { data, error, reload, poll, setData };
}

export function scoreClass(score: number | null) {
  if (score === null) return 'muted';
  if (score >= 80) return 'good';
  if (score >= 60) return 'warn';
  return 'bad';
}

export function Score({ score, large }: { score: number | null; large?: boolean }) {
  // The big score counts up when it appears; small ones in lists just show the number.
  const shown = useCountUp(large ? score : null);
  const value = large ? shown : score;
  return (
    <span className={`score ${scoreClass(score)} ${large ? 'large' : ''}`}>
      {value === null ? '—' : value.toFixed(1)}
    </span>
  );
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts from 0 up to `target` in under a second. Shows the final number straight away for reduced motion. */
export function useCountUp(target: number | null, ms = 900) {
  // Where a new count starts: 0, or the end for reduced motion. Never the final number early.
  const startAt = (value: number | null) => (value === null || prefersReducedMotion() ? value : 0);
  const [shown, setShown] = useState(() => startAt(target));
  const [counting, setCounting] = useState(target);
  if (counting !== target) {
    // A new target: restart in this same render, so no frame shows the old or the final number.
    setCounting(target);
    setShown(startAt(target));
  }

  useEffect(() => {
    if (target === null || prefersReducedMotion()) {
      setShown(target);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min((now - start) / ms, 1);
      setShown(target * (1 - Math.pow(1 - t, 4)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return shown;
}

export function VerdictBadge({ verdict }: { verdict: Verdict | null }) {
  if (!verdict) return <span className="badge muted">—</span>;
  const labels = { pass: 'Pass', fail: 'Fail', error: 'Error', pending: 'Pending' };
  return <span className={`badge verdict-${verdict}`}>{labels[verdict]}</span>;
}

export function SeverityBadge({ severity }: { severity: Severity | string }) {
  return <span className={`badge sev-${severity}`}>{severity}</span>;
}

export function RunStatus({ run }: { run: Run }) {
  if (run.status === 'running' || run.status === 'queued') {
    return <span className="badge running">{run.status === 'queued' ? 'Queued' : `Running ${run.done}/${run.total}`}</span>;
  }
  if (run.status === 'failed') return <span className="badge verdict-fail">Failed</span>;
  if (run.status === 'cancelled') return <span className="badge">Cancelled</span>;
  return <span className="badge verdict-pass">Completed</span>;
}

export const isActive = (run: Run) => run.status === 'queued' || run.status === 'running';

/** One line on what the run cost and how fast the agent was. */
export function RunCost({ run }: { run: Run }) {
  const parts = [];
  if (run.agent_ms_avg) parts.push(`agent replies in ${formatMs(run.agent_ms_avg)} on average`);
  if (run.agent_tokens) parts.push(`agent used ${formatTokens(run.agent_tokens)} tokens`);
  let evaluation = `evaluation used ${formatTokens(run.eval_tokens)} of your tokens`;
  if (!run.use_cache) evaluation += ' (fresh run, no cache)';
  else if (run.eval_saved) evaluation += `, the cache saved ${formatTokens(run.eval_saved)}`;
  parts.push(evaluation);
  return <p className="run-cost small muted">{parts.join(' · ')}</p>;
}

export const isReady = (run: Run) => run.release === 'ready';

/**
 * The score as a ring that fills while the number counts up.
 * While a run is still going it shows progress instead, because a half-finished score swings wildly.
 */
export function ScoreRing({ score, progress, size = 136 }: {
  score: number | null;
  progress?: { done: number; total: number };
  size?: number;
}) {
  const shown = useCountUp(progress ? null : score);
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;

  let share = (shown ?? 0) / 100;
  if (progress) share = progress.total ? progress.done / progress.total : 0;
  const tone = progress ? 'live' : scoreClass(score);

  return (
    <div className={`ring ${tone}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="track" cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} />
        {share > 0 && (
          <circle
            className="fill"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={stroke}
            strokeDasharray={length}
            strokeDashoffset={length * (1 - share)}
          />
        )}
      </svg>
      <div className="value">
        {progress ? (
          <span>
            <span className="score">{progress.done}<span className="of">/{progress.total}</span></span>
            <small>tests run</small>
          </span>
        ) : (
          <span>
            <span className={`score large ${scoreClass(score)}`}>{shown === null ? '—' : shown.toFixed(1)}</span>
            <small>score</small>
          </span>
        )}
      </div>
    </div>
  );
}

/** The headline of a run: its score, whether it may ship, and the tally. `children` holds the strip. */
export function Scoreboard({ run, children }: { run: Run; children?: ReactNode }) {
  const active = isActive(run);
  const gate = run.release;

  return (
    <section className={`scoreboard ${gate}`} aria-label="Run score">
      <div className="total">
        <ScoreRing score={run.score} progress={active ? { done: run.done, total: run.total } : undefined} />
        {active && (
          <span className="live-line" aria-live="polite">
            <span className="live-dot" /> {run.status === 'queued' ? 'Waiting to start' : 'Testing…'}
          </span>
        )}
        {gate === 'inconclusive' && <span className="gate warn"><AlertIcon /> Inconclusive</span>}
        {run.status === 'completed' && gate !== 'inconclusive' && (isReady(run) ? (
          <span className="gate ready"><PassMark /> Ready to ship</span>
        ) : (
          <span className="gate blocked"><FailMark /> Not ready to ship</span>
        ))}
        {run.status === 'failed' && <span className="gate blocked"><FailMark /> Run failed</span>}
      </div>
      <div className="body">
        <dl className="tally">
          <div><dt>passed</dt><dd className="good">{run.passed}</dd></div>
          <div><dt>failed</dt><dd className={run.failed ? 'bad' : ''}>{run.failed}</dd></div>
          <div><dt>critical</dt><dd className={run.critical_failures ? 'bad' : ''}>{run.critical_failures}</dd></div>
          {run.errored > 0 && (
            <div title="The judge could not decide these tests. They are left out of the score.">
              <dt>could not judge</dt><dd className="muted">{run.errored}</dd>
            </div>
          )}
          <div><dt>{run.repeats > 1 ? 'attempts' : 'tests'}</dt><dd>{run.total}</dd></div>
          <div><dt>judged</dt><dd>{run.coverage}%</dd></div>
        </dl>
        {!active && run.reasons.map(reason => <p key={reason} className="release-note">{reason}</p>)}
        <RunCost run={run} />
        {children}
      </div>
    </section>
  );
}

export function ErrorText({ message }: { message: string }) {
  if (!message) return null;
  return <p className="error-text" role="alert"><AlertIcon /> {message}</p>;
}

export function Loading() {
  return <p className="muted">Loading…</p>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const origin = document.activeElement as HTMLElement | null;
    const dialog = panel.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.focus({preventScroll:true});
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close.current(); return; }
      if (e.key !== 'Tab') return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>('button:enabled,input:enabled,textarea:enabled,select:enabled,a[href],summary,[tabindex="0"]')).filter(element => element.getClientRects().length);
      const first = items[0], last = items[items.length - 1];
      if (!first) { e.preventDefault(); return; }
      if (document.activeElement === dialog || !dialog.contains(document.activeElement) || document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault(); (e.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (origin?.isConnected) origin.focus({preventScroll:true});
    };
  }, []);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div ref={panel} tabIndex={-1} className="modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="ghost" onClick={onClose} aria-label="Close"><CloseIcon /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function formatDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function duration(run: Run) {
  if (!run.started_at || !run.finished_at) return '—';
  const seconds = Math.round((new Date(run.finished_at).getTime() - new Date(run.started_at).getTime()) / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

/** 1234 -> "1.2k", 2500000 -> "2.5M". */
export function formatTokens(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return String(n);
}

/** 820 -> "820 ms", 2400 -> "2.4 s". */
export function formatMs(ms: number) {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}
