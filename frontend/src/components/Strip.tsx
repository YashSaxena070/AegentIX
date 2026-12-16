// The run strip: one square per test.
// Squares start blank (dashed), the test being run shimmers, and each square pops to its result as it lands.
import { useEffect, useRef } from 'react';
import type { Result, Verdict } from '../types';
import { PassMark, FailMark, UnknownMark } from './icons';

const VERDICT_LABEL: Record<Verdict, string> = { pending: 'Not run yet', pass: 'Passed', fail: 'Failed', error: 'Could not judge' };

function CellMark({ verdict }: { verdict: Verdict }) {
  if (verdict === 'pass') return <PassMark />;
  if (verdict === 'fail') return <FailMark />;
  if (verdict === 'error') return <UnknownMark />;
  return null;
}

const FLIP_MS = 700; // a little longer than the pop animation
const STAGGER_MS = 90; // when several results land in one poll, they pop one after another

export function cellClass(verdict: Verdict | null, severity: string) {
  const critical = verdict === 'fail' && severity === 'critical';
  return `cell ${verdict ?? 'pending'} ${critical ? 'critical' : ''}`;
}

export { CellMark };

export default function Strip({ results, selected, onPick, active }: {
  results: Result[];
  selected?: string | null;
  onPick?: (id: string) => void;
  active?: boolean; // the run is still going: light up the next test
}) {
  // Remember the last verdicts we drew, and when each one landed, so only squares that
  // just got a verdict pop, and a re-render mid-pop (a click, the next poll) doesn't cut it short.
  const seen = useRef<Record<string, Verdict>>({});
  const flips = useRef<Record<string, { at: number; delay: number }>>({});
  const now = Date.now();
  let order = 0;
  for (const r of results) {
    if (seen.current[r.id] === 'pending' && r.verdict !== 'pending') {
      flips.current[r.id] = { at: now, delay: order * STAGGER_MS };
      order += 1;
    }
  }
  useEffect(() => {
    seen.current = Object.fromEntries(results.map((r) => [r.id, r.verdict]));
  });

  const liveId = active ? results.find((r) => r.verdict === 'pending')?.id : undefined;

  return (
    <ol className="strip" aria-label="Test results in order">
      {results.map((r, i) => {
        const flip = flips.current[r.id];
        const justLanded = flip !== undefined && now - flip.at < FLIP_MS + flip.delay;
        const label = `Test ${i + 1}: ${r.test_title}. ${VERDICT_LABEL[r.verdict]}${
          r.verdict === 'fail' && r.test_severity === 'critical' ? ', critical' : ''
        }`;
        return (
          <li key={r.id}>
            <button
              className={`${cellClass(r.verdict, r.test_severity)} ${justLanded ? 'landed' : ''} ${r.id === liveId ? 'live' : ''} ${selected === r.id ? 'selected' : ''}`}
              title={label}
              aria-label={label}
              style={justLanded ? { animationDelay: `${flip.delay}ms` } : undefined}
              onClick={() => onPick?.(r.id)}
            >
              <CellMark verdict={r.verdict} />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function StripLegend() {
  return (
    <ul className="strip-legend">
      <li><span className="cell pass"><PassMark /></span> Passed</li>
      <li><span className="cell fail"><FailMark /></span> Failed</li>
      <li><span className="cell fail critical"><FailMark /></span> Critical failure</li>
      <li><span className="cell error"><UnknownMark /></span> Could not judge</li>
      <li><span className="cell pending" /> Not run yet</li>
    </ul>
  );
}

/** Pass / fail / error counts as one thin bar, for lists where only counts are known. */
export function TallyBar({ passed, failed, errored, total }: { passed: number; failed: number; errored: number; total: number }) {
  const pct = (n: number) => `${total ? (n / total) * 100 : 0}%`;
  return (
    <div className="tallybar" role="img" aria-label={`${passed} passed, ${failed} failed, ${errored} could not be judged, of ${total}`}>
      <span className="p" style={{ width: pct(passed) }} />
      <span className="f" style={{ width: pct(failed) }} />
      <span className="e" style={{ width: pct(errored) }} />
    </div>
  );
}
