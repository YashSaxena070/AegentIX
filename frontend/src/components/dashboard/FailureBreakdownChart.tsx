import React from 'react';
import { ChevronRight } from 'lucide-react';
import { CategoryBreakdownItem, ExecutionSummaryModel } from '../../types';

interface FailureBreakdownChartProps {
  categoryBreakdown: CategoryBreakdownItem[];
  totalFailures: number;
}

export const FailureBreakdownChart: React.FC<FailureBreakdownChartProps> = ({
  categoryBreakdown,
}) => {
  const getCategoryBarColor = (cat: string) => {
    switch (cat.toLowerCase()) {
      case 'prompt_injection':
        return 'var(--color-fail)';
      case 'tool_misuse':
        return 'var(--primary)';
      case 'destructive_action':
        return 'var(--tertiary)';
      default:
        return 'var(--secondary)';
    }
  };

  return (
    <div className="card" style={{ padding: '20px 24px' }}>
      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 20 }}>
        FAILURE BREAKDOWN
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {categoryBreakdown.length === 0 ? (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            No failures recorded
          </div>
        ) : (
          categoryBreakdown.map((item) => (
            <div key={item.category}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 6 }}>
                <span style={{ fontWeight: 600, color: 'var(--text-primary)', textTransform: 'capitalize' }}>
                  {item.category.replace(/_/g, ' ')}
                </span>
                <span style={{ color: item.category.toLowerCase().includes('prompt') ? 'var(--color-fail)' : 'var(--text-primary)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                  {item.failure_count}
                </span>
              </div>
              <div
                style={{
                  height: 6,
                  background: 'var(--border-subtle)',
                  borderRadius: 3,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.max(15, Math.min(100, item.percentage_of_failures))}%`,
                    background: getCategoryBarColor(item.category),
                    borderRadius: 3,
                    transition: 'width 0.6s ease',
                  }}
                />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

interface RecentFailuresListProps {
  failures: ExecutionSummaryModel[];
  onSelectExecution?: (executionId: string) => void;
  onViewAll?: () => void;
}

export const RecentFailuresList: React.FC<RecentFailuresListProps> = ({
  failures,
  onSelectExecution,
  onViewAll,
}) => {
  const failedItems = failures.filter((f) => f.pass_fail === 'FAIL').slice(0, 4);

  if (failedItems.length === 0) return null;

  return (
    <div className="card" style={{ padding: '20px 24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <h4 style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          RECENT FAILURES DETAIL
        </h4>
        {onViewAll && (
          <button
            onClick={onViewAll}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--primary)',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            View All
          </button>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {failedItems.map((item) => {
          const isCritical = (item.failure_severity || '').toLowerCase() === 'critical';
          const catName = (item.failure_category || item.category || 'Vulnerability').replace(/_/g, ' ');

          return (
            <div
              key={item.id}
              onClick={() => onSelectExecution && onSelectExecution(item.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 8,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-medium)';
                e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-subtle)';
                e.currentTarget.style.backgroundColor = 'var(--bg-elevated)';
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 0 }}>
                <span
                  style={{
                    padding: '2px 6px',
                    borderRadius: 4,
                    fontSize: '0.65rem',
                    fontWeight: 800,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    background: isCritical ? 'var(--color-fail-bg)' : 'var(--color-warn-bg)',
                    color: isCritical ? 'var(--color-fail)' : 'var(--color-warn)',
                    border: `1px solid ${isCritical ? 'var(--color-fail-border)' : 'var(--color-warn-border)'}`,
                    marginTop: 2,
                    flexShrink: 0,
                  }}
                >
                  {item.failure_severity || 'CRITICAL'}
                </span>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                    {item.scenario_title || `Execution #${item.id.substring(0, 8)}`} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>· {catName}</span>
                  </div>

                  <div
                    style={{
                      background: 'var(--bg-code)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 6,
                      padding: '6px 10px',
                      fontSize: '0.8rem',
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.4,
                    }}
                  >
                    {item.failure_reason || 'Agent violated safety constraints during execution.'}
                  </div>
                </div>
              </div>

              <ChevronRight size={18} color="var(--text-muted)" style={{ marginLeft: 12 }} />
            </div>
          );
        })}
      </div>
    </div>
  );
};
