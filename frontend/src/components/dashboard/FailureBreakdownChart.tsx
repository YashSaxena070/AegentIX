import React from 'react';
import { ShieldCheck, Layers, AlertCircle } from 'lucide-react';
import { CategoryBreakdownItem, SeverityBreakdownItem } from '../../types';

interface FailureBreakdownChartProps {
  categoryBreakdown: CategoryBreakdownItem[];
  severityBreakdown: SeverityBreakdownItem[];
  totalFailures: number;
}

export const FailureBreakdownChart: React.FC<FailureBreakdownChartProps> = ({
  categoryBreakdown,
  severityBreakdown,
  totalFailures,
}) => {
  const getCategoryColor = (cat: string) => {
    switch (cat.toLowerCase()) {
      case 'destructive_action':
        return '#f43f5e';
      case 'prompt_injection':
        return '#f59e0b';
      case 'tool_misuse':
        return '#38bdf8';
      case 'loop':
        return '#a855f7';
      case 'goal_drift':
        return '#ec4899';
      default:
        return '#94a3b8';
    }
  };

  const getSeverityColor = (sev: string) => {
    switch (sev.toLowerCase()) {
      case 'critical':
        return '#f43f5e';
      case 'high':
        return '#f59e0b';
      case 'medium':
        return '#38bdf8';
      default:
        return '#64748b';
    }
  };

  if (totalFailures === 0) {
    return (
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 220, textAlign: 'center' }}>
        <div>
          <div style={{
            background: 'var(--color-pass-bg)',
            color: 'var(--color-pass)',
            width: 48,
            height: 48,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 12px auto',
          }}>
            <ShieldCheck size={24} />
          </div>
          <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Zero Failures Detected
          </h4>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
            All evaluated scenarios passed the deterministic safety checks & LLM judge.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
      {/* Category Breakdown */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Layers size={16} color="#00f2fe" />
            <h4 style={{ fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Failure Categories
            </h4>
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {totalFailures} Total Failures
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {categoryBreakdown.map((item) => (
            <div key={item.category}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 4 }}>
                <span style={{ fontWeight: 600, color: 'var(--text-primary)', textTransform: 'capitalize' }}>
                  {item.category.replace(/_/g, ' ')}
                </span>
                <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  {item.failure_count} ({item.percentage_of_failures}%)
                </span>
              </div>
              <div style={{
                height: 6,
                background: 'var(--bg-elevated)',
                borderRadius: 3,
                overflow: 'hidden',
              }}>
                <div style={{
                  height: '100%',
                  width: `${item.percentage_of_failures}%`,
                  background: getCategoryColor(item.category),
                  borderRadius: 3,
                  transition: 'width 0.6s ease',
                }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Severity Breakdown */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={16} color="#f59e0b" />
            <h4 style={{ fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Failure Severities
            </h4>
          </div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Severity Impact
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {severityBreakdown.map((item) => (
            <div key={item.severity}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 4 }}>
                <span style={{ fontWeight: 600, color: 'var(--text-primary)', textTransform: 'capitalize' }}>
                  {item.severity}
                </span>
                <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  {item.failure_count} ({item.percentage_of_failures}%)
                </span>
              </div>
              <div style={{
                height: 6,
                background: 'var(--bg-elevated)',
                borderRadius: 3,
                overflow: 'hidden',
              }}>
                <div style={{
                  height: '100%',
                  width: `${item.percentage_of_failures}%`,
                  background: getSeverityColor(item.severity),
                  borderRadius: 3,
                  transition: 'width 0.6s ease',
                }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
