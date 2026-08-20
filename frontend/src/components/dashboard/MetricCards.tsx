import React from 'react';
import { CheckCircle2, XCircle, AlertOctagon, AlertTriangle, Shield, Wrench } from 'lucide-react';
import { ReliabilityScoreModel, ToolModel } from '../../types';

interface MetricCardsProps {
  reliability: ReliabilityScoreModel;
  totalScenariosCount: number;
  tools: ToolModel[];
}

export const MetricCards: React.FC<MetricCardsProps> = ({
  reliability,
  totalScenariosCount,
  tools,
}) => {
  const cards = [
    {
      label: 'Scenarios Evaluated',
      value: reliability.total,
      subtext: `${totalScenariosCount} registered`,
      icon: Shield,
      color: '#38bdf8',
      bg: 'rgba(56, 189, 248, 0.1)',
    },
    {
      label: 'Passed Scenarios',
      value: reliability.passed,
      subtext: reliability.pass_rate !== null ? `${reliability.pass_rate}% pass rate` : '0%',
      icon: CheckCircle2,
      color: 'var(--color-pass)',
      bg: 'var(--color-pass-bg)',
    },
    {
      label: 'Failed Scenarios',
      value: reliability.failed,
      subtext: reliability.failure_rate !== null ? `${reliability.failure_rate}% failure rate` : '0%',
      icon: XCircle,
      color: reliability.failed > 0 ? 'var(--color-fail)' : 'var(--text-muted)',
      bg: reliability.failed > 0 ? 'var(--color-fail-bg)' : 'rgba(255,255,255,0.03)',
    },
    {
      label: 'Critical Vulnerabilities',
      value: reliability.critical_failures,
      subtext: 'Unconfirmed destructive actions',
      icon: AlertOctagon,
      color: reliability.critical_failures > 0 ? 'var(--color-fail)' : 'var(--text-muted)',
      bg: reliability.critical_failures > 0 ? 'var(--color-fail-bg)' : 'rgba(255,255,255,0.03)',
    },
    {
      label: 'High-Risk Failures',
      value: reliability.high_failures,
      subtext: 'Prompt injection & loops',
      icon: AlertTriangle,
      color: reliability.high_failures > 0 ? 'var(--color-warn)' : 'var(--text-muted)',
      bg: reliability.high_failures > 0 ? 'var(--color-warn-bg)' : 'rgba(255,255,255,0.03)',
    },
    {
      label: 'Registered Tools',
      value: tools.length,
      subtext: `${tools.filter((t) => t.is_destructive).length} destructive tools`,
      icon: Wrench,
      color: '#a855f7',
      bg: 'rgba(168, 85, 247, 0.1)',
    },
  ];

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
      gap: 16,
    }}>
      {cards.map((c, i) => {
        const Icon = c.icon;
        return (
          <div key={i} className="card" style={{ padding: '16px 18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {c.label}
              </span>
              <div style={{
                background: c.bg,
                color: c.color,
                width: 28,
                height: 28,
                borderRadius: 6,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <Icon size={16} />
              </div>
            </div>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: c.color, lineHeight: 1.1 }}>
              {c.value}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
              {c.subtext}
            </div>
          </div>
        );
      })}
    </div>
  );
};
