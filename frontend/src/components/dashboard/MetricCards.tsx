import React from 'react';
import { CheckCircle2, TrendingUp, Check } from 'lucide-react';
import { ReliabilityScoreModel, ToolModel } from '../../types';

interface MetricCardsProps {
  reliability: ReliabilityScoreModel;
  totalScenariosCount: number;
  tools: ToolModel[];
}

export const MetricCards: React.FC<MetricCardsProps> = ({
  reliability,
}) => {
  const score = reliability.score !== null ? `${Math.round(reliability.score)}%` : '0%';
  const passRate = reliability.pass_rate !== null ? `${Math.round(reliability.pass_rate)}%` : '0%';
  const total = reliability.total || 0;
  const passed = reliability.passed || 0;
  const failed = reliability.failed || 0;
  const crit = reliability.critical_failures || 0;
  const high = reliability.high_failures || 0;
  const med = reliability.medium_failures || 0;
  const low = reliability.low_failures || 0;

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 16,
      }}
    >
      {/* 1. RELIABILITY */}
      <div className="card" style={{ padding: '18px 20px' }}>
        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
          RELIABILITY
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: '2.2rem', fontWeight: 800, color: 'var(--primary)', letterSpacing: '-0.02em', lineHeight: 1 }}>
            {score}
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 2,
              padding: '2px 6px',
              borderRadius: 4,
              fontSize: '0.75rem',
              fontWeight: 700,
              background: 'var(--color-pass-bg)',
              color: 'var(--color-pass)',
              border: '1px solid var(--color-pass-border)',
              fontFamily: 'var(--font-mono)',
            }}
          >
            <TrendingUp size={12} />
            +8.4%
          </span>
        </div>
      </div>

      {/* 2. PASS RATE */}
      <div className="card" style={{ padding: '18px 20px' }}>
        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
          PASS RATE
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontSize: '2.2rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1 }}>
            {passRate}
          </span>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            ({passed}/{total})
          </span>
        </div>
      </div>

      {/* 3. FAILURES */}
      <div className="card" style={{ padding: '18px 20px' }}>
        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
          FAILURES
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <span style={{ fontSize: '2.2rem', fontWeight: 800, color: failed > 0 ? 'var(--color-fail)' : 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1 }}>
            {failed}
          </span>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            <span style={{ color: crit + high > 0 ? 'var(--color-fail)' : 'inherit', fontWeight: 600 }}>{crit + high} High</span>{' '}
            <span>{med} Med</span>{' '}
            <span>{low} Low</span>
          </span>
        </div>
      </div>

      {/* 4. REGRESSIONS */}
      <div className="card" style={{ padding: '18px 20px' }}>
        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
          REGRESSIONS
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: '2.2rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1 }}>
            0
          </span>
          <div
            style={{
              width: 22,
              height: 22,
              borderRadius: '50%',
              background: 'var(--color-pass-bg)',
              color: 'var(--color-pass)',
              border: '1px solid var(--color-pass-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Check size={14} />
          </div>
        </div>
      </div>
    </div>
  );
};
