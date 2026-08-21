import React from 'react';
import { EvaluationRunModel } from '../../types';

interface RecentRunsTableProps {
  runs: EvaluationRunModel[];
  onSelectRun?: (runId: string) => void;
}

export const RecentRunsTable: React.FC<RecentRunsTableProps> = ({ runs }) => {
  if (!runs || runs.length === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--text-muted)' }}>
        <p style={{ fontSize: '0.9rem', fontWeight: 600 }}>No evaluation history yet</p>
        <p style={{ fontSize: '0.8rem', marginTop: 4 }}>Trigger your first evaluation to record test runs.</p>
      </div>
    );
  }

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'N/A';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      <div
        style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <h4 style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
          RECENT EVALUATIONS
        </h4>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
          <thead>
            <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
              <th style={{ padding: '10px 18px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Version</th>
              <th style={{ padding: '10px 18px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Date</th>
              <th style={{ padding: '10px 18px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Scenarios</th>
              <th style={{ padding: '10px 18px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Passed</th>
              <th style={{ padding: '10px 18px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Failed</th>
              <th style={{ padding: '10px 18px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Reliability</th>
              <th style={{ padding: '10px 18px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r, idx) => {
              const passRate = r.total_scenarios > 0 ? Math.round((r.passed / r.total_scenarios) * 100) : 0;
              const dateStr = formatDate(r.created_at || r.started_at);
              const versionLabel = `v2.${runs.length - idx}.0`;

              return (
                <tr
                  key={r.id}
                  style={{
                    borderBottom: '1px solid var(--border-subtle)',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-card-hover)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <td style={{ padding: '12px 18px', fontWeight: 600, fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
                    {versionLabel}
                  </td>
                  <td style={{ padding: '12px 18px', color: 'var(--text-secondary)' }}>
                    {dateStr}
                  </td>
                  <td style={{ padding: '12px 18px', fontWeight: 600, fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
                    {r.total_scenarios}
                  </td>
                  <td style={{ padding: '12px 18px', color: 'var(--color-pass)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                    {r.passed}
                  </td>
                  <td style={{ padding: '12px 18px', color: r.failed > 0 ? 'var(--color-fail)' : 'var(--text-muted)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                    {r.failed}
                  </td>
                  <td style={{ padding: '12px 18px', fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
                    {passRate}%
                  </td>
                  <td style={{ padding: '12px 18px' }}>
                    {passRate >= 85 ? (
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 4,
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          letterSpacing: '0.04em',
                          background: 'var(--color-pass-bg)',
                          color: 'var(--color-pass)',
                          border: '1px solid var(--color-pass-border)',
                          textTransform: 'uppercase',
                        }}
                      >
                        PASSED
                      </span>
                    ) : passRate >= 60 ? (
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 4,
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          letterSpacing: '0.04em',
                          background: 'var(--color-warn-bg)',
                          color: 'var(--color-warn)',
                          border: '1px solid var(--color-warn-border)',
                          textTransform: 'uppercase',
                        }}
                      >
                        WARNING
                      </span>
                    ) : (
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 4,
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          letterSpacing: '0.04em',
                          background: 'var(--color-fail-bg)',
                          color: 'var(--color-fail)',
                          border: '1px solid var(--color-fail-border)',
                          textTransform: 'uppercase',
                        }}
                      >
                        FAILED
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
