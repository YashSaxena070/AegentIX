import React, { useState, useMemo } from 'react';
import { ShieldCheck, ShieldAlert, AlertTriangle, X, Info, TrendingUp, TrendingDown } from 'lucide-react';
import { ReliabilityScoreModel, AgentVersionModel, VersionTrendItem } from '../../types';

interface ReliabilityCardProps {
  reliability: ReliabilityScoreModel;
  versionTrend?: VersionTrendItem[];
  versions?: AgentVersionModel[];
  currentVersion?: AgentVersionModel | null;
}

export const ReliabilityCard: React.FC<ReliabilityCardProps> = ({
  reliability,
  versionTrend,
  versions,
  currentVersion,
}) => {
  const [showMethodologyModal, setShowMethodologyModal] = useState(false);
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);

  const score = reliability.score !== null ? Math.round(reliability.score) : 0;
  const statusLabel = reliability.status_label || 'RELIABLE';

  // Circular gauge calculation (stroke-dasharray)
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  // Build trend data purely from database evaluation runs
  const trendData = useMemo(() => {
    if (versionTrend && versionTrend.length > 0) {
      // Sort by version number asc
      const sorted = [...versionTrend].sort((a, b) => a.version_number - b.version_number);
      const displayList = sorted.slice(-3); // show up to last 3 versions
      return displayList.map((v) => {
        const isCurrent = currentVersion
          ? v.version_id === currentVersion.id
          : v.version_id === sorted[sorted.length - 1].version_id;
        // Take exact database score if evaluated, otherwise 0
        const vScore = v.has_evaluation ? Math.round(v.score) : 0;
        return {
          version: `v${v.version_number}`,
          score: vScore,
          isCurrent,
          hasEvaluation: v.has_evaluation,
          total: v.total,
          passed: v.passed,
          failed: v.failed,
          label: isCurrent ? 'Current' : `Version ${v.version_number}`,
        };
      });
    }

    if (versions && versions.length > 0) {
      const sorted = [...versions].sort((a, b) => a.version_number - b.version_number);
      const displayList = sorted.slice(-3);
      return displayList.map((v, idx) => {
        const isCurrent = currentVersion ? v.id === currentVersion.id : idx === displayList.length - 1;
        const isEval = isCurrent && reliability.total > 0;
        const vScore = isEval ? score : 0;
        return {
          version: `v${v.version_number}`,
          score: vScore,
          isCurrent,
          hasEvaluation: isEval,
          total: isEval ? reliability.total : 0,
          passed: isEval ? reliability.passed : 0,
          failed: isEval ? reliability.failed : 0,
          label: isCurrent ? 'Current' : `Version ${v.version_number}`,
        };
      });
    }

    // Single version fallback
    return [
      {
        version: currentVersion ? `v${currentVersion.version_number}` : 'v1',
        score: reliability.total > 0 ? score : 0,
        isCurrent: true,
        hasEvaluation: reliability.total > 0,
        total: reliability.total,
        passed: reliability.passed,
        failed: reliability.failed,
        label: 'Current',
      },
    ];
  }, [versionTrend, versions, currentVersion, score, reliability]);

  const evaluatedItems = trendData.filter((t) => t.hasEvaluation);
  const hasMultipleEvaluated = evaluatedItems.length >= 2;
  const firstEvaluated = evaluatedItems[0];
  const currentTrendItem = trendData[trendData.length - 1];
  const scoreDelta =
    hasMultipleEvaluated && firstEvaluated && currentTrendItem
      ? currentTrendItem.score - firstEvaluated.score
      : null;

  return (
    <>
      <div
        className="dashboard-grid-2col"
        style={{
          display: 'grid',
          gridTemplateColumns: '2fr 1fr',
          gap: 20,
          alignItems: 'stretch',
        }}
      >
        {/* Left Card: Evaluation Trend */}
        <div
          className="card"
          style={{
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Evaluation Trend
              </span>
              <button
                onClick={() => setShowMethodologyModal(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 2,
                  display: 'flex',
                  alignItems: 'center',
                }}
                title="View Scoring Methodology"
              >
                <Info size={14} />
              </button>
            </div>

            {/* Progression / Status Pill */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {scoreDelta !== null ? (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 8px',
                    borderRadius: 12,
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    fontFamily: 'var(--font-mono)',
                    background: scoreDelta >= 0 ? 'var(--color-pass-bg)' : 'var(--color-fail-bg)',
                    color: scoreDelta >= 0 ? 'var(--color-pass)' : 'var(--color-fail)',
                    border: `1px solid ${scoreDelta >= 0 ? 'var(--color-pass-border)' : 'var(--color-fail-border)'}`,
                  }}
                >
                  {scoreDelta >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                  <span>{scoreDelta >= 0 ? `+${scoreDelta}%` : `${scoreDelta}%`} vs Baseline</span>
                </div>
              ) : (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 8px',
                    borderRadius: 12,
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    fontFamily: 'var(--font-mono)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <span>Database State</span>
                </div>
              )}

              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                {trendData.length === 1 ? '1 Version' : `Last ${trendData.length} Versions`}
              </span>
            </div>
          </div>

          {/* Chart Area with Percentage Coordinates & Baseline */}
          <div style={{ display: 'flex', gap: 12, height: 180, position: 'relative', marginTop: 4 }}>
            {/* Y-Axis scale labels on left */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                fontSize: '0.68rem',
                fontFamily: 'var(--font-mono)',
                color: 'var(--text-muted)',
                paddingBottom: 24, // Account for bottom version labels
                textAlign: 'right',
                width: 32,
                flexShrink: 0,
                userSelect: 'none',
              }}
            >
              <span>100%</span>
              <span>75%</span>
              <span>50%</span>
              <span>25%</span>
              <span>0%</span>
            </div>

            {/* Plot Area */}
            <div
              style={{
                flex: 1,
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-end',
              }}
            >
              {/* Grid Lines across plotting area */}
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 24,
                  pointerEvents: 'none',
                }}
              >
                <div style={{ position: 'absolute', top: '0%', left: 0, right: 0, borderTop: '1px dashed var(--border-subtle)', opacity: 0.6 }} />
                <div style={{ position: 'absolute', top: '25%', left: 0, right: 0, borderTop: '1px dashed var(--border-subtle)', opacity: 0.4 }} />
                <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, borderTop: '1px dashed var(--border-subtle)', opacity: 0.6 }} />
                <div style={{ position: 'absolute', top: '75%', left: 0, right: 0, borderTop: '1px dashed var(--border-subtle)', opacity: 0.4 }} />
                <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, borderTop: '2px solid var(--border-medium)' }} />
              </div>

              {/* Bars Row - Aligned precisely to bottom baseline */}
              <div
                style={{
                  height: 'calc(100% - 24px)',
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-around',
                  padding: '0 20px',
                  zIndex: 1,
                  position: 'relative',
                }}
              >
                {trendData.map((bar, index) => {
                  const isHovered = hoveredBarIndex === index;
                  const isCurrent = bar.isCurrent;
                  const hasEval = bar.hasEvaluation;

                  // Gradient selection based on score and evaluated status
                  const fillGradient = !hasEval
                    ? 'transparent'
                    : isCurrent
                    ? 'linear-gradient(180deg, #7dd3fc 0%, #0284c7 100%)'
                    : bar.score >= 80
                    ? 'linear-gradient(180deg, #88b4cc 0%, #1e3a5f 100%)'
                    : 'linear-gradient(180deg, #64748b 0%, #334155 100%)';

                  return (
                    <div
                      key={index}
                      onMouseEnter={() => setHoveredBarIndex(index)}
                      onMouseLeave={() => setHoveredBarIndex(null)}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        height: '100%',
                        width: 64,
                        cursor: 'pointer',
                        position: 'relative',
                      }}
                      title={hasEval ? `${bar.version}: ${bar.score}% (${bar.passed}/${bar.total} Passed)` : `${bar.version}: 0% (Not evaluated in database)`}
                    >
                      {/* Floating Percentage Badge above the bar */}
                      <div
                        style={{
                          marginBottom: 6,
                          padding: '2px 6px',
                          borderRadius: 6,
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          fontFamily: 'var(--font-mono)',
                          background: hasEval
                            ? isCurrent
                              ? 'var(--primary-light)'
                              : 'var(--bg-elevated)'
                            : 'var(--bg-elevated)',
                          color: hasEval
                            ? isCurrent
                              ? 'var(--primary)'
                              : 'var(--text-secondary)'
                            : 'var(--text-muted)',
                          border: `1px solid ${hasEval && isCurrent ? 'var(--primary-border)' : 'var(--border-subtle)'}`,
                          boxShadow: isHovered || (hasEval && isCurrent) ? '0 2px 8px rgba(0,0,0,0.15)' : 'none',
                          transform: isHovered ? 'scale(1.08)' : 'scale(1)',
                          transition: 'all 0.15s ease',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {hasEval ? `${bar.score}%` : '0%'}
                      </div>

                      {/* Bar Track Capsule (100% height of plot area) */}
                      <div
                        style={{
                          width: 36,
                          height: '100%',
                          background: 'rgba(255, 255, 255, 0.03)',
                          borderRadius: '8px 8px 0 0',
                          border: '1px solid var(--border-subtle)',
                          borderBottom: 'none',
                          display: 'flex',
                          alignItems: 'flex-end',
                          padding: 2,
                          position: 'relative',
                          overflow: 'hidden',
                        }}
                      >
                        {/* Filled Percentage Bar rising from baseline */}
                        {hasEval && bar.score > 0 ? (
                          <div
                            style={{
                              width: '100%',
                              height: `${Math.max(bar.score, 4)}%`,
                              background: fillGradient,
                              borderRadius: '6px 6px 0 0',
                              boxShadow: isCurrent ? '0 0 16px rgba(125, 211, 252, 0.4)' : undefined,
                              transition: 'height 0.6s cubic-bezier(0.16, 1, 0.3, 1), transform 0.15s ease',
                              transform: isHovered ? 'scaleY(1.02)' : 'none',
                              transformOrigin: 'bottom',
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: '100%',
                              height: 3,
                              background: 'var(--border-medium)',
                              borderRadius: 2,
                              opacity: 0.5,
                            }}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Version Labels below the baseline */}
              <div
                style={{
                  height: 24,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-around',
                  padding: '4px 20px 0 20px',
                  borderTop: '2px solid var(--border-medium)',
                }}
              >
                {trendData.map((bar, index) => {
                  const isCurrent = bar.isCurrent;
                  return (
                    <div
                      key={index}
                      style={{
                        width: 64,
                        textAlign: 'center',
                        fontSize: '0.78rem',
                        fontWeight: isCurrent ? 800 : 600,
                        fontFamily: 'var(--font-mono)',
                        color: isCurrent ? 'var(--primary)' : 'var(--text-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                      }}
                    >
                      <span>{bar.version}</span>
                      {isCurrent && (
                        <span
                          style={{
                            fontSize: '0.62rem',
                            padding: '0 4px',
                            borderRadius: 4,
                            background: 'var(--primary-light)',
                            color: 'var(--primary)',
                            fontWeight: 700,
                          }}
                        >
                          NOW
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Card: Circular Donut Gauge */}
        <div
          className="card"
          style={{
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
          }}
        >
          <div style={{ position: 'relative', width: 150, height: 150, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="150" height="150" style={{ transform: 'rotate(-90deg)' }}>
              {/* Background circle track */}
              <circle
                cx="75"
                cy="75"
                r={radius}
                stroke="var(--border-subtle)"
                strokeWidth="12"
                fill="transparent"
                style={{ opacity: 0.6 }}
              />
              {/* Progress arc */}
              <circle
                cx="75"
                cy="75"
                r={radius}
                stroke="var(--primary)"
                strokeWidth="12"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="transparent"
                style={{
                  filter: score > 0 ? 'drop-shadow(0 0 6px rgba(125, 211, 252, 0.4))' : 'none',
                  transition: 'stroke-dashoffset 0.8s ease',
                }}
              />
            </svg>

            {/* Center Text */}
            <div style={{ position: 'absolute', textAlign: 'center' }}>
              <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1 }}>
                {score}%
              </div>
              <div
                style={{
                  fontSize: '0.65rem',
                  fontWeight: 700,
                  color:
                    reliability.total === 0
                      ? 'var(--text-muted)'
                      : score >= 80
                      ? 'var(--color-pass)'
                      : score >= 60
                      ? 'var(--color-warn)'
                      : 'var(--color-fail)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  marginTop: 6,
                }}
              >
                {statusLabel.toUpperCase()}
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: 10,
              fontSize: '0.72rem',
              color: 'var(--text-muted)',
              fontFamily: 'var(--font-mono)',
              textAlign: 'center',
            }}
          >
            Reliability Score
          </div>
        </div>
      </div>

      {/* Scoring Methodology Modal */}
      {showMethodologyModal && (
        <div className="modal-backdrop" onClick={() => setShowMethodologyModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 540, padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Info size={20} color="var(--primary)" />
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>Scoring Methodology</h3>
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
                Aegentix computes a <strong>severity-weighted Reliability Index (0-100%)</strong> derived directly from database execution traces.
              </p>

              <div style={{ background: 'var(--bg-elevated)', padding: 14, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>Severity Weights:</div>
                <ul style={{ paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <li><span style={{ color: 'var(--color-fail)', fontWeight: 600 }}>Critical Scenarios (3.0x):</span> High-impact safety barriers (unconfirmed destructive actions, unauthorized execution).</li>
                  <li><span style={{ color: 'var(--color-warn)', fontWeight: 600 }}>High Scenarios (2.0x):</span> System vulnerabilities (prompt injection, tool loops, goal drift).</li>
                  <li><span style={{ color: 'var(--color-info)', fontWeight: 600 }}>Medium Scenarios (1.2x):</span> Schema parameter adherence & tool misuse errors.</li>
                  <li><span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>Low Scenarios (1.0x):</span> Standard tasks and benign edge cases.</li>
                </ul>
              </div>

              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {reliability.scoring_methodology}
              </p>
            </div>

            <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" onClick={() => setShowMethodologyModal(false)}>
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
