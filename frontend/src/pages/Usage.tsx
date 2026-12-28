// The token monitor: what Aegentix spends on your behalf, and how close you are to the limits.
import { CSSProperties, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { AlertIcon } from '../components/icons';
import { ErrorText, Loading, formatTokens, useLoad } from '../components/ui';
import type { Usage, UsageDay } from '../types';

// Six purposes, grouped into four series so the chart stays readable.
// Colors are the validated categorical slots 1-4 (see --series-* in styles.css).
const GROUPS = [
  { key: 'user', label: 'Simulated user', purposes: ['simulated_user'] },
  { key: 'judge', label: 'Judge and analysis', purposes: ['judge', 'diagnosis'] },
  { key: 'agent', label: 'Playing your agent', purposes: ['simulated_agent', 'sandbox'] },
  { key: 'writing', label: 'Writing tests', purposes: ['test_generation', 'test_import'] },
];

const groupTokens = (day: UsageDay) =>
  GROUPS.map((g) => g.purposes.reduce((sum, p) => sum + (day.by_purpose[p] ?? 0), 0));
const shortDate = (date: string) =>
  new Date(date + 'T00:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

export default function UsagePage() {
  const [days, setDays] = useState(14);
  const { data, error, poll } = useLoad(async () => {
    const usage = await api.usage(days);
    return { ...usage, retryAt: Date.now() + (usage.provider_retry_after || 0) * 1000 };
  }, [days]);

  useEffect(() => {
    if (!data?.provider_retry_after) return;
    const timer = window.setTimeout(poll, Math.max(0, data.retryAt - Date.now()) + 250);
    return () => window.clearTimeout(timer);
  }, [data, poll]);

  if (error) return <ErrorText message={error} />;
  if (!data) return <Loading />;

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Usage</h1>
          <p className="muted">
            Tokens Aegentix spends on your LLM account: the simulated user, the judge, playing prompt-only agents and
            writing tests. Your agent's own usage is shown on each run.
          </p>
        </div>
      </div>

      {data.provider_retry_after > 0 && <section role="status" className="card notice">
        The model provider is cooling down. Try again after {new Date(data.retryAt).toLocaleString()}.
        Cached responses are still available.
      </section>}
      <BudgetPanel usage={data} />

      <section className="card">
        <div className="card-header">
          <h3>Tokens per day</h3>
          <select className="compact" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
            <option value={30}>Last 30 days</option>
          </select>
        </div>
        <DailyChart usage={data} />
      </section>

      <div className="two-col">
        <section className="card">
          <h3>By agent</h3>
          <p className="muted small">Paid tokens in the period, per agent.</p>
          <AgentBars usage={data} />
        </section>
        <section className="card">
          <h3>Limits</h3>
          <p className="muted small">They stop runaway bills. Change them in the server's .env file.</p>
          <Limits usage={data} />
        </section>
      </div>
    </>
  );
}

function BudgetPanel({ usage }: { usage: Usage }) {
  const budget = usage.daily_budget;
  const share = budget ? usage.today_tokens / budget : 0;
  const state = share >= 1 ? 'over' : share >= (usage.alert_percent ?? 80) / 100 ? 'near' : 'ok';
  const cacheRate = usage.today_calls ? Math.round((usage.today_cached_calls / usage.today_calls) * 100) : 0;

  return (
    <section className="scoreboard" aria-label="Today's token budget">
      <div className="total">
        <span className="score large">{formatTokens(usage.today_tokens)}</span>
        <span className="muted small">{budget ? `of ${formatTokens(budget)} tokens today` : 'tokens today (no daily limit)'}</span>
      </div>
      <div className="body">
        {budget > 0 && (
          <div className={`budget-meter ${state}`}>
            <div className="budget-track" role="meter" aria-valuemin={0} aria-valuemax={budget} aria-valuenow={usage.today_tokens}
              aria-label="Daily token budget used">
              <span style={{ width: `${Math.min(share, 1) * 100}%` }} />
            </div>
            <span className="small">
              {state === 'over' && <><AlertIcon size={14} /> Budget used up. New LLM calls wait until midnight UTC.</>}
              {state === 'near' && <><AlertIcon size={14} /> {Math.round(share * 100)}% used. Runs stop when it reaches 100%.</>}
              {state === 'ok' && `${Math.round(share * 100)}% used · resets at midnight UTC`}
            </span>
          </div>
        )}
        <dl className="tally">
          <div><dt>LLM calls today</dt><dd>{usage.today_calls}</dd></div>
          <div title="Identical calls answered from the cache cost nothing.">
            <dt>from cache ({cacheRate}%)</dt><dd className="good">{usage.today_cached_calls}</dd>
          </div>
          <div><dt>tokens saved by cache in period</dt><dd className="good">{formatTokens(usage.period_saved)}</dd></div>
          {usage.period_cost !== null && <div><dt>cost in period</dt><dd>${usage.period_cost.toFixed(2)}</dd></div>}
        </dl>
      </div>
    </section>
  );
}

/** Stacked bars per day: paid tokens by purpose, with what the cache saved drawn as a dashed cap. */
function DailyChart({ usage }: { usage: Usage }) {
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const [box, width] = useWidth();
  const days = usage.days;
  const totals = days.map((d) => groupTokens(d).reduce((a, b) => a + b, 0));
  const peak = Math.max(...days.map((d, i) => totals[i] + d.cached), 1);
  // Draw the budget line only when usage comes near it; otherwise it squashes every bar.
  const showBudget = usage.daily_budget > 0 && peak > usage.daily_budget * 0.4;
  const top = Math.max(peak, showBudget ? usage.daily_budget : 0) * 1.1;

  const height = 260, left = 44, right = 8, plotTop = 12, bottom = 26;
  const plotH = height - plotTop - bottom;
  const slot = (width - left - right) / days.length;
  const barW = Math.min(28, slot * 0.62);
  const y = (v: number) => plotTop + plotH - (v / top) * plotH;
  const labelEvery = Math.max(Math.ceil(days.length / 7), Math.ceil(64 / slot)); // keep date labels apart

  if (totals.every((t) => t === 0) && days.every((d) => d.cached === 0)) {
    return <p className="muted">No LLM calls in this period yet. Run some tests and they show up here.</p>;
  }

  return (
    <>
      <div className="chart-head">
        <ul className="legend">
          {GROUPS.map((g, i) => <li key={g.key}><span className={`swatch s${i + 1}`} /> {g.label}</li>)}
          <li><span className="swatch saved" /> Saved by cache</li>
        </ul>
        <button className="ghost small" onClick={() => setAsTable(!asTable)}>{asTable ? 'Show chart' : 'Show table'}</button>
      </div>

      {asTable ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Day</th>{GROUPS.map((g) => <th key={g.key} className="right">{g.label}</th>)}<th className="right">Saved</th><th className="right">Paid total</th></tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.date}>
                  <td>{shortDate(d.date)}</td>
                  {groupTokens(d).map((t, i) => <td key={i} className="right">{t.toLocaleString()}</td>)}
                  <td className="right good">{d.cached.toLocaleString()}</td>
                  <td className="right"><strong>{groupTokens(d).reduce((a, b) => a + b, 0).toLocaleString()}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="chart-wrap" ref={box} onMouseLeave={() => setHover(null)}>
          {width > 0 && <svg width={width} height={height} className="chart" role="img" aria-label="Tokens per day, stacked by purpose">
            {[0, 0.5, 1].map((f) => (
              <g key={f}>
                <line x1={left} x2={width - right} y1={y(top * f / 1.1)} y2={y(top * f / 1.1)} className="grid" />
                <text x={left - 6} y={y(top * f / 1.1) + 4} className="axis" textAnchor="end">{formatTokens(Math.round(top * f / 1.1))}</text>
              </g>
            ))}
            {days.map((d, i) => {
              const x = left + i * slot + (slot - barW) / 2;
              let base = 0;
              const segments = groupTokens(d).map((t, g) => {
                const from = base;
                base += t;
                return { g, from, to: base };
              }).filter((s) => s.to > s.from);
              const lastPaid = segments.length - 1;
              return (
                <g key={d.date}>
                  <g className={`day ${hover === null || hover === i ? '' : 'dim'}`} style={{ '--i': i } as CSSProperties}>
                  {segments.map((s, k) => (
                    <path
                      key={s.g}
                      className={`seg s${s.g + 1}`}
                      d={bar(x, y(s.to), barW, y(s.from) - y(s.to) - (k > 0 ? 2 : 0), k === lastPaid && !d.cached ? 4 : 0)}
                    />
                  ))}
                  {d.cached > 0 && (
                    <path className="seg saved" d={bar(x + 0.75, y(base + d.cached), barW - 1.5, y(base) - y(base + d.cached) - 2, 4)} />
                  )}
                  </g>
                  {i % labelEvery === 0 && (
                    <text x={x + barW / 2} y={height - 8} className="axis" textAnchor="middle">{shortDate(d.date)}</text>
                  )}
                  <rect
                    x={left + i * slot} y={plotTop} width={slot} height={plotH} className="hit" tabIndex={0}
                    aria-label={`${shortDate(d.date)}: ${totals[i].toLocaleString()} tokens paid, ${d.cached.toLocaleString()} saved`}
                    onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                  />
                </g>
              );
            })}
            {showBudget && (
              <g className="ref">
                <line x1={left} x2={width - right} y1={y(usage.daily_budget)} y2={y(usage.daily_budget)} />
                <text x={width - right} y={y(usage.daily_budget) - 6} textAnchor="end">
                  Daily budget {formatTokens(usage.daily_budget)}
                </text>
              </g>
            )}
          </svg>}
          {hover !== null && (
            <div className="tooltip" style={tooltipPlace((left + (hover + 0.5) * slot) / width)}>
              <strong>{shortDate(days[hover].date)}</strong>
              {GROUPS.map((g, k) => (
                <div key={g.key} className="tip-row">
                  <span><span className={`swatch s${k + 1}`} /> {g.label}</span>
                  <span>{groupTokens(days[hover])[k].toLocaleString()}</span>
                </div>
              ))}
              <div className="tip-row"><span><span className="swatch saved" /> Saved by cache</span><span>{days[hover].cached.toLocaleString()}</span></div>
              <div className="tip-row total"><span>Paid</span><span>{totals[hover].toLocaleString()}</span></div>
            </div>
          )}
          {usage.daily_budget > 0 && !showBudget && (
            <p className="muted small">Daily budget: {formatTokens(usage.daily_budget)} tokens, far above this chart.</p>
          )}
        </div>
      )}
    </>
  );
}

/** Keeps the tooltip inside the card: centered on the bar, or anchored to the near edge. */
function tooltipPlace(share: number) {
  const transform = share > 0.75 ? 'translateX(-100%)' : share < 0.25 ? 'none' : 'translateX(-50%)';
  return { left: `${share * 100}%`, transform };
}

/** The pixel width of an element, kept up to date, so the chart draws at real size. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** A bar with rounded top corners only (the end away from the baseline). */
function bar(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0) return '';
  r = Math.min(r, h, w / 2);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

function AgentBars({ usage }: { usage: Usage }) {
  if (usage.by_agent.length === 0) return <p className="muted">Nothing yet.</p>;
  const most = usage.by_agent[0].tokens || 1;
  return (
    <div className="hbars">
      {usage.by_agent.slice(0, 8).map((a) => (
        <div className="hbar" key={a.agent_id ?? 'other'} title={`${a.tokens.toLocaleString()} tokens`}>
          <span className="name">{a.name}</span>
          <span className="track"><span style={{ width: `${(a.tokens / most) * 100}%` }} /></span>
          <span className="value">{formatTokens(a.tokens)}</span>
        </div>
      ))}
    </div>
  );
}

function Limits({ usage }: { usage: Usage }) {
  const l = usage.limits;
  const runShare = l.runs_per_hour ? usage.runs_last_hour / l.runs_per_hour : 0;
  return (
    <dl className="details limits">
      <dt>Runs this hour</dt>
      <dd>
        <span className={runShare >= 1 ? 'bad' : ''}>{usage.runs_last_hour} of {l.runs_per_hour}</span>
        <span className="mini-track"><span style={{ width: `${Math.min(runShare, 1) * 100}%` }} /></span>
      </dd>
      <dt>Test writing</dt><dd>{l.test_writes_per_hour} times per hour</dd>
      <dt>LLM requests</dt><dd>{l.llm_requests_per_minute ? `${l.llm_requests_per_minute} per minute, server-wide` : 'no limit'}</dd>
      <dt>Cache</dt><dd>{l.cache_hours ? `identical calls are free for ${l.cache_hours} h` : 'off'}</dd>
      <dt>Tests in parallel</dt><dd>{l.parallel_tests} per run</dd>
    </dl>
  );
}
