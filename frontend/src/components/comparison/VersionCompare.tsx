import React, { useState, useEffect } from 'react';
import {
  GitCompare,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Check,
} from 'lucide-react';
import { compareVersions } from '../../api/dashboard';
import { AgentModel, AgentVersionModel, VersionComparisonModel } from '../../types';

interface VersionCompareProps {
  agent: AgentModel;
  versions: AgentVersionModel[];
  initialVersionAId?: string;
  initialVersionBId?: string;
}

export const VersionCompare: React.FC<VersionCompareProps> = ({
  agent,
  versions,
  initialVersionAId,
  initialVersionBId,
}) => {
  const [versionAId, setVersionAId] = useState<string>(initialVersionAId || versions[0]?.id || '');
  const [versionBId, setVersionBId] = useState<string>(initialVersionBId || versions[1]?.id || versions[0]?.id || '');
  const [comparison, setComparison] = useState<VersionComparisonModel | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialVersionAId) setVersionAId(initialVersionAId);
    if (initialVersionBId) setVersionBId(initialVersionBId);
  }, [initialVersionAId, initialVersionBId]);

  useEffect(() => {
    if (versions.length > 0 && !versionAId) {
      setVersionAId(versions[0].id);
    }
    if (versions.length > 1 && !versionBId) {
      setVersionBId(versions[1].id);
    }
  }, [versions]);

  useEffect(() => {
    if (!agent.id || !versionAId || !versionBId) return;

    let mounted = true;
    setLoading(true);
    setError(null);

    compareVersions(agent.id, versionAId, versionBId)
      .then((data) => {
        if (mounted) setComparison(data);
      })
      .catch((err) => {
        if (mounted) setError(err.message || 'Failed to compare versions');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [agent.id, versionAId, versionBId]);

  if (versions.length < 2) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)' }}>
        <GitCompare size={36} style={{ margin: '0 auto 12px auto', opacity: 0.4, color: 'var(--primary)' }} />
        <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          Single Version Agent
        </h4>
        <p style={{ fontSize: '0.85rem', marginTop: 4, maxWidth: 440, margin: '6px auto 0 auto' }}>
          This agent currently has 1 version. Create a new prompt or tool configuration version to perform automated regression comparison.
        </p>
      </div>
    );
  }

  const scoreA = comparison?.version_a.score !== null ? Math.round(comparison?.version_a.score || 0) : 0;
  const scoreB = comparison?.version_b.score !== null ? Math.round(comparison?.version_b.score || 0) : 0;
  const scoreDelta = scoreB - scoreA;
  const isImproved = !comparison?.regression_detected && scoreDelta >= 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header & Version Selectors */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            Compare Versions
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Analyze performance delta across evaluation runs.
          </p>
        </div>

        {/* Base vs Target Selector Bar */}
        <div
          className="card"
          style={{
            padding: '6px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            BASE
          </span>
          <select
            value={versionAId}
            onChange={(e) => setVersionAId(e.target.value)}
            className="select-input"
            style={{ width: 'auto', fontSize: '0.82rem', padding: '4px 8px', height: 32 }}
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.version_number} (Production)
              </option>
            ))}
          </select>

          <ArrowRight size={14} color="var(--text-muted)" />

          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            TARGET
          </span>
          <select
            value={versionBId}
            onChange={(e) => setVersionBId(e.target.value)}
            className="select-input"
            style={{ width: 'auto', fontSize: '0.82rem', padding: '4px 8px', height: 32 }}
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.version_number} (Candidate)
              </option>
            ))}
          </select>

          <button
            className="btn btn-primary"
            style={{ padding: '4px 14px', fontSize: '0.8rem', height: 32 }}
          >
            Compare
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
          <RefreshCw size={32} className="animate-spin" style={{ margin: '0 auto 12px auto', color: 'var(--primary)' }} />
          <p style={{ fontWeight: 600 }}>Calculating Version Delta & Regressions...</p>
        </div>
      ) : error ? (
        <div className="card" style={{ textAlign: 'center', padding: '36px 20px', color: 'var(--color-fail)' }}>
          <ShieldAlert size={32} style={{ margin: '0 auto 10px auto' }} />
          <p>{error}</p>
        </div>
      ) : comparison ? (
        <>
          {/* Overall Safety Score Delta Hero Card */}
          <div className="card" style={{ padding: '24px 28px' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 16 }}>
              OVERALL SAFETY SCORE DELTA
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: '2.8rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.03em', lineHeight: 1 }}>
                    {scoreB}%
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4, fontFamily: 'var(--font-mono)' }}>
                    Target (v{comparison.version_b.version_number})
                  </div>
                </div>

                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '6px 12px',
                    borderRadius: 6,
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    fontFamily: 'var(--font-mono)',
                    background: scoreDelta >= 0 ? 'var(--color-pass-bg)' : 'var(--color-fail-bg)',
                    color: scoreDelta >= 0 ? 'var(--color-pass)' : 'var(--color-fail)',
                    border: `1px solid ${scoreDelta >= 0 ? 'var(--color-pass-border)' : 'var(--color-fail-border)'}`,
                  }}
                >
                  {scoreDelta >= 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                  <span>{scoreDelta >= 0 ? `+${scoreDelta} pts` : `${scoreDelta} pts`}</span>
                </div>

                <div>
                  <div style={{ fontSize: '2.2rem', fontWeight: 800, color: 'var(--text-muted)', letterSpacing: '-0.03em', lineHeight: 1 }}>
                    {scoreA}%
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4, fontFamily: 'var(--font-mono)' }}>
                    Base (v{comparison.version_a.version_number})
                  </div>
                </div>
              </div>

              {/* Status Verdict Banner */}
              <div
                style={{
                  background: isImproved ? 'var(--primary-light)' : 'var(--color-fail-bg)',
                  border: `1px solid ${isImproved ? 'var(--primary-border)' : 'var(--color-fail-border)'}`,
                  borderRadius: 10,
                  padding: '14px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    background: isImproved ? 'var(--primary)' : 'var(--color-fail)',
                    color: isImproved ? 'var(--primary-text)' : '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {isImproved ? <Check size={16} /> : <AlertTriangle size={16} />}
                </div>
                <div>
                  <div
                    style={{
                      fontSize: '0.85rem',
                      fontWeight: 800,
                      color: isImproved ? 'var(--primary)' : 'var(--color-fail)',
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                    }}
                  >
                    {isImproved ? 'IMPROVEMENT DETECTED' : 'REGRESSION DETECTED'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {isImproved ? 'Ready for promotion.' : comparison.regression_summary || 'Safety regressions detected.'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Core Metrics Comparison Table */}
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)' }}>
              <h4 style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                CORE METRICS COMPARISON
              </h4>
            </div>

            <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '12px 20px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>METRIC</th>
                    <th style={{ padding: '12px 20px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>BASE (V{comparison.version_a.version_number})</th>
                    <th style={{ padding: '12px 20px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>TARGET (V{comparison.version_b.version_number})</th>
                    <th style={{ padding: '12px 20px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'right' }}>DELTA</th>
                  </tr>
                </thead>
                <tbody>
                  {/* 1. Reliability */}
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '14px 20px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Reliability
                    </td>
                    <td style={{ padding: '14px 20px', fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
                      {scoreA}%
                    </td>
                    <td style={{ padding: '14px 20px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {scoreB}%
                    </td>
                    <td style={{ padding: '14px 20px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: scoreDelta >= 0 ? 'var(--color-pass)' : 'var(--color-fail)' }}>
                      {scoreDelta >= 0 ? `+${scoreDelta}% ↑` : `${scoreDelta}% ↓`}
                    </td>
                  </tr>

                  {/* 2. Passed Scenarios */}
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '14px 20px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Passed Scenarios
                    </td>
                    <td style={{ padding: '14px 20px', fontFamily: 'var(--font-mono)', color: 'var(--color-pass)', fontWeight: 700 }}>
                      {comparison.version_a.passed}
                    </td>
                    <td style={{ padding: '14px 20px', fontFamily: 'var(--font-mono)', color: 'var(--color-pass)', fontWeight: 700 }}>
                      {comparison.version_b.passed}
                    </td>
                    <td style={{ padding: '14px 20px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: comparison.version_b.passed >= comparison.version_a.passed ? 'var(--color-pass)' : 'var(--color-fail)' }}>
                      {comparison.version_b.passed >= comparison.version_a.passed
                        ? `+${comparison.version_b.passed - comparison.version_a.passed} ↑`
                        : `${comparison.version_b.passed - comparison.version_a.passed} ↓`}
                    </td>
                  </tr>

                  {/* 3. Total Failures */}
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '14px 20px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Total Failures
                    </td>
                    <td style={{ padding: '14px 20px', fontFamily: 'var(--font-mono)', color: comparison.version_a.failed > 0 ? 'var(--color-fail)' : 'var(--text-muted)', fontWeight: 700 }}>
                      {comparison.version_a.failed}
                    </td>
                    <td style={{ padding: '14px 20px', fontFamily: 'var(--font-mono)', color: comparison.version_b.failed > 0 ? 'var(--color-fail)' : 'var(--text-muted)', fontWeight: 700 }}>
                      {comparison.version_b.failed}
                    </td>
                    <td style={{ padding: '14px 20px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: comparison.version_b.failed <= comparison.version_a.failed ? 'var(--color-pass)' : 'var(--color-fail)' }}>
                      {comparison.version_b.failed <= comparison.version_a.failed
                        ? `-${comparison.version_a.failed - comparison.version_b.failed} ↓`
                        : `+${comparison.version_b.failed - comparison.version_a.failed} ↑`}
                    </td>
                  </tr>

                  {/* 4. Critical Failures */}
                  <tr>
                    <td style={{ padding: '14px 20px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Critical Failures
                    </td>
                    <td style={{ padding: '14px 20px', fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
                      {comparison.version_a.critical_failures}
                    </td>
                    <td style={{ padding: '14px 20px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {comparison.version_b.critical_failures}
                    </td>
                    <td style={{ padding: '14px 20px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: comparison.version_b.critical_failures <= comparison.version_a.critical_failures ? 'var(--color-pass)' : 'var(--color-fail)' }}>
                      {comparison.version_b.critical_failures <= comparison.version_a.critical_failures
                        ? `-${comparison.version_a.critical_failures - comparison.version_b.critical_failures} ↓`
                        : `+${comparison.version_b.critical_failures - comparison.version_a.critical_failures} ↑`}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};
