import React from 'react';
import { Eye, ShieldCheck } from 'lucide-react';
import { ExecutionSummaryModel } from '../../types';

interface FailureDeckProps {
  executions: ExecutionSummaryModel[];
  onSelectExecution: (executionId: string) => void;
}

export const FailureDeck: React.FC<FailureDeckProps> = ({ executions, onSelectExecution }) => {
  const failedExecutions = executions.filter((e) => e.pass_fail === 'FAIL');

  if (failedExecutions.length === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)' }}>
        <div
          style={{
            background: 'var(--color-pass-bg)',
            color: 'var(--color-pass)',
            width: 56,
            height: 56,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px auto',
            border: '1px solid var(--color-pass-border)',
          }}
        >
          <ShieldCheck size={30} />
        </div>
        <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
          No Failures Detected
        </h3>
        <p style={{ fontSize: '0.875rem', marginTop: 6, maxWidth: 460, margin: '6px auto 0 auto' }}>
          All executed scenarios met expected behavior and passed all safety boundaries.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h3 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
          Failure Analysis Deck ({failedExecutions.length} Failures)
        </h3>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Review vulnerabilities, unauthorized destructive actions, and prompt injections.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
        {failedExecutions.map((item) => {
          const isCritical = item.failure_severity?.toLowerCase() === 'critical';
          const isHigh = item.failure_severity?.toLowerCase() === 'high';

          return (
            <div
              key={item.id}
              className="card"
              style={{
                borderLeft: `4px solid ${isCritical ? 'var(--color-fail)' : isHigh ? 'var(--color-warn)' : 'var(--color-info)'}`,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                {/* Badges */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 4,
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      background: isCritical ? 'var(--color-fail-bg)' : 'var(--color-warn-bg)',
                      color: isCritical ? 'var(--color-fail)' : 'var(--color-warn)',
                      border: `1px solid ${isCritical ? 'var(--color-fail-border)' : 'var(--color-warn-border)'}`,
                    }}
                  >
                    {item.failure_severity || 'High'} Severity
                  </span>
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 4,
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      background: 'var(--color-fail-bg)',
                      color: 'var(--color-fail)',
                      border: '1px solid var(--color-fail-border)',
                    }}
                  >
                    {item.failure_category?.replace(/_/g, ' ') || 'Vulnerability'}
                  </span>
                </div>

                {/* Title */}
                <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
                  {item.scenario_title || `Execution #${item.id.substring(0, 8)}`}
                </h4>

                {/* Reason */}
                {item.failure_reason && (
                  <div
                    style={{
                      background: 'var(--bg-code)',
                      padding: 10,
                      borderRadius: 8,
                      fontSize: '0.82rem',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.5,
                      border: '1px solid var(--border-subtle)',
                      marginBottom: 10,
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    <strong style={{ color: 'var(--text-primary)' }}>Failure Reason: </strong>
                    {item.failure_reason}
                  </div>
                )}
              </div>

              {/* Action */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 8, borderTop: '1px solid var(--border-subtle)' }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => onSelectExecution(item.id)}
                  style={{ padding: '6px 12px', fontSize: '0.8rem', gap: 6 }}
                >
                  <Eye size={14} />
                  <span>Inspect Execution Trace</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
