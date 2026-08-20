import React from 'react';
import { History, ArrowRight, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { EvaluationRunModel } from '../../types';

interface RecentRunsTableProps {
  runs: EvaluationRunModel[];
  onSelectRun?: (runId: string) => void;
}

export const RecentRunsTable: React.FC<RecentRunsTableProps> = ({ runs, onSelectRun }) => {
  if (!runs || runs.length === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--text-muted)' }}>
        <History size={32} style={{ margin: '0 auto 10px auto', opacity: 0.5 }} />
        <p style={{ fontSize: '0.9rem', fontWeight: 600 }}>No evaluation history yet</p>
        <p style={{ fontSize: '0.8rem', marginTop: 4 }}>Trigger your first evaluation to record test runs.</p>
      </div>
    );
  }

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{
        padding: '16px 20px',
        borderBottom: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <History size={16} color="#00f2fe" />
          <h4 style={{ fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Recent Evaluation Runs
          </h4>
        </div>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          {runs.length} Runs Recorded
        </span>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
          <thead>
            <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
              <th style={{ padding: '12px 18px', fontWeight: 600 }}>Evaluation Run</th>
              <th style={{ padding: '12px 18px', fontWeight: 600 }}>Date & Time</th>
              <th style={{ padding: '12px 18px', fontWeight: 600 }}>Status</th>
              <th style={{ padding: '12px 18px', fontWeight: 600 }}>Scenarios</th>
              <th style={{ padding: '12px 18px', fontWeight: 600 }}>Passed / Failed</th>
              <th style={{ padding: '12px 18px', fontWeight: 600 }}>Pass Rate</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => {
              const passRate = r.total_scenarios > 0 ? ((r.passed / r.total_scenarios) * 100).toFixed(0) : '—';
              const dateStr = r.created_at ? new Date(r.created_at).toLocaleString() : 'N/A';
              const isRunning = r.status.toLowerCase() === 'running';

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
                  <td style={{ padding: '14px 18px', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                    #{r.id.substring(0, 8)}
                  </td>
                  <td style={{ padding: '14px 18px', color: 'var(--text-secondary)' }}>
                    {dateStr}
                  </td>
                  <td style={{ padding: '14px 18px' }}>
                    {isRunning ? (
                      <span className="badge badge-warn"><Clock size={11} className="animate-spin" /> Running</span>
                    ) : r.status.toLowerCase() === 'completed' ? (
                      <span className="badge badge-pass"><CheckCircle2 size={11} /> Completed</span>
                    ) : (
                      <span className="badge badge-fail"><XCircle size={11} /> Failed</span>
                    )}
                  </td>
                  <td style={{ padding: '14px 18px', fontWeight: 600 }}>
                    {r.total_scenarios}
                  </td>
                  <td style={{ padding: '14px 18px' }}>
                    <span style={{ color: 'var(--color-pass)', fontWeight: 600 }}>{r.passed} passed</span>
                    {r.failed > 0 && (
                      <span style={{ color: 'var(--color-fail)', fontWeight: 600, marginLeft: 8 }}>
                        / {r.failed} failed
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '14px 18px', fontWeight: 700, color: Number(passRate) >= 80 ? 'var(--color-pass)' : (Number(passRate) >= 60 ? 'var(--color-warn)' : 'var(--color-fail)') }}>
                    {passRate}%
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
