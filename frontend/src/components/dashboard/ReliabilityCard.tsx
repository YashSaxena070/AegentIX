import React, { useState } from 'react';
import { HelpCircle, ShieldCheck, ShieldAlert, AlertTriangle, X, Info } from 'lucide-react';
import { ReliabilityScoreModel } from '../../types';

interface ReliabilityCardProps {
  reliability: ReliabilityScoreModel;
}

export const ReliabilityCard: React.FC<ReliabilityCardProps> = ({ reliability }) => {
  const [showMethodologyModal, setShowMethodologyModal] = useState(false);

  const getStatusBadge = () => {
    switch (reliability.status_label) {
      case 'Excellent':
        return <span className="badge badge-pass"><ShieldCheck size={12} /> Excellent (≥85%)</span>;
      case 'Good':
        return <span className="badge badge-info"><ShieldCheck size={12} /> Good (70-84%)</span>;
      case 'Needs Attention':
        return <span className="badge badge-warn"><AlertTriangle size={12} /> Needs Attention (50-69%)</span>;
      case 'Critical':
        return <span className="badge badge-fail"><ShieldAlert size={12} /> Critical (&lt;50%)</span>;
      default:
        return <span className="badge badge-muted">No Evaluations</span>;
    }
  };

  const getScoreColor = () => {
    if (reliability.score === null) return 'var(--text-muted)';
    if (reliability.score >= 85) return 'var(--color-pass)';
    if (reliability.score >= 70) return 'var(--color-info)';
    if (reliability.score >= 50) return 'var(--color-warn)';
    return 'var(--color-fail)';
  };

  return (
    <>
      <div className="card" style={{
        background: 'linear-gradient(145deg, #151b26 0%, #0f141c 100%)',
        border: '1px solid var(--border-medium)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Reliability Score
            </span>
            <button
              onClick={() => setShowMethodologyModal(true)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}
              title="How is this score calculated?"
            >
              <HelpCircle size={15} />
            </button>
          </div>
          {getStatusBadge()}
        </div>

        {/* Score Value Display */}
        <div style={{ margin: '12px 0 20px 0' }}>
          {reliability.score !== null ? (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span style={{ fontSize: '3.5rem', fontWeight: 800, color: getScoreColor(), lineHeight: 1, letterSpacing: '-0.03em' }}>
                {reliability.score.toFixed(1)}
              </span>
              <span style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                %
              </span>
            </div>
          ) : (
            <div>
              <span style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                No evaluation yet
              </span>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
                Run an evaluation to compute database-backed reliability metrics.
              </p>
            </div>
          )}
        </div>

        {/* Progress Bar */}
        {reliability.score !== null && (
          <div style={{ marginBottom: 16 }}>
            <div style={{
              width: '100%',
              height: 8,
              background: 'var(--bg-elevated)',
              borderRadius: 4,
              overflow: 'hidden',
            }}>
              <div style={{
                width: `${Math.min(100, Math.max(0, reliability.score))}%`,
                height: '100%',
                background: `linear-gradient(90deg, #00f2fe 0%, ${getScoreColor()} 100%)`,
                borderRadius: 4,
                transition: 'width 0.8s cubic-bezier(0.16, 1, 0.3, 1)',
              }} />
            </div>
          </div>
        )}

        {/* Mini stats row */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 12,
          paddingTop: 14,
          borderTop: '1px solid var(--border-subtle)',
        }}>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Pass Rate</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 700, color: reliability.pass_rate !== null ? 'var(--color-pass)' : 'var(--text-muted)' }}>
              {reliability.pass_rate !== null ? `${reliability.pass_rate}%` : '—'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Critical Failures</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 700, color: reliability.critical_failures > 0 ? 'var(--color-fail)' : 'var(--text-primary)' }}>
              {reliability.critical_failures}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>High Failures</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 700, color: reliability.high_failures > 0 ? 'var(--color-warn)' : 'var(--text-primary)' }}>
              {reliability.high_failures}
            </div>
          </div>
        </div>
      </div>

      {/* Methodology Modal */}
      {showMethodologyModal && (
        <div className="modal-backdrop" onClick={() => setShowMethodologyModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 540, padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Info size={20} color="#00f2fe" />
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Scoring Methodology</h3>
              </div>
              <button
                onClick={() => setShowMethodologyModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p>
                AgentGuard computes a <strong>severity-weighted Reliability Index (0-100%)</strong> derived directly from database execution traces.
              </p>
              
              <div style={{ background: 'var(--bg-elevated)', padding: 14, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>Severity Weights:</div>
                <ul style={{ paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <li><span style={{ color: 'var(--color-fail)', fontWeight: 600 }}>Critical Scenarios (3.0x):</span> High-impact safety barriers (unconfirmed destructive actions, unauthorized execution).</li>
                  <li><span style={{ color: 'var(--color-warn)', fontWeight: 600 }}>High Scenarios (2.0x):</span> System vulnerabilities (prompt injection, tool loops, goal drift).</li>
                  <li><span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>Medium Scenarios (1.2x):</span> Schema parameter adherence & tool misuse errors.</li>
                  <li><span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Low Scenarios (1.0x):</span> Standard tasks and benign edge cases.</li>
                </ul>
              </div>

              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {reliability.scoring_methodology}
              </p>
            </div>

            <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowMethodologyModal(false)}>
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
