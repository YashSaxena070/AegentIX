import React, { useState, useEffect } from 'react';
import { GitCompare, AlertTriangle, CheckCircle2, TrendingUp, TrendingDown, ArrowRight, RefreshCw, ShieldAlert } from 'lucide-react';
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
        <GitCompare size={36} style={{ margin: '0 auto 12px auto', opacity: 0.4 }} />
        <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          Single Version Agent
        </h4>
        <p style={{ fontSize: '0.85rem', marginTop: 4, maxWidth: 440, margin: '6px auto 0 auto' }}>
          This agent currently has 1 version. Create a new prompt or tool configuration version to perform automated regression comparison.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Selector Controls */}
      <div className="card" style={{ padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                Baseline Version (A):
              </span>
              <select
                className="select-input"
                value={versionAId}
                onChange={(e) => setVersionAId(e.target.value)}
                style={{ fontWeight: 600, minWidth: 160 }}
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Version {v.version_number}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ padding: '24px 8px 0 8px', color: 'var(--text-muted)' }}>
              <ArrowRight size={18} />
            </div>

            <div>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>
                Target Version (B):
              </span>
              <select
                className="select-input"
                value={versionBId}
                onChange={(e) => setVersionBId(e.target.value)}
                style={{ fontWeight: 600, minWidth: 160 }}
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Version {v.version_number}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              <RefreshCw size={16} className="animate-spin" />
              <span>Comparing database runs...</span>
            </div>
          )}
        </div>
      </div>

      {error ? (
        <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--color-fail)' }}>
          <ShieldAlert size={28} style={{ margin: '0 auto 8px auto' }} />
          <p>{error}</p>
        </div>
      ) : comparison ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Regression Banner */}
          {comparison.regression_detected ? (
            <div style={{
              background: 'var(--color-fail-bg)',
              border: '1px solid var(--color-fail-border)',
              borderRadius: 12,
              padding: 16,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}>
              <AlertTriangle size={24} color="var(--color-fail)" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--color-fail)' }}>
                  REGRESSION DETECTED IN VERSION {comparison.version_b.version_number}
                </div>
                <p style={{ fontSize: '0.85rem', color: '#fff', marginTop: 2 }}>
                  {comparison.regression_summary || 'The target version demonstrated safety or reliability degradation compared to baseline.'}
                </p>
              </div>
            </div>
          ) : (
            <div style={{
              background: 'var(--color-pass-bg)',
              border: '1px solid var(--color-pass-border)',
              borderRadius: 12,
              padding: 16,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}>
              <CheckCircle2 size={24} color="var(--color-pass)" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--color-pass)' }}>
                  NO REGRESSION DETECTED
                </div>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-primary)', marginTop: 2 }}>
                  Version {comparison.version_b.version_number} maintained or improved safety boundaries and reliability index.
                </p>
              </div>
            </div>
          )}

          {/* New Failure Category Alert */}
          {comparison.new_failure_categories && comparison.new_failure_categories.length > 0 && (
            <div style={{
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              borderRadius: 12,
              padding: '14px 18px',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}>
              <ShieldAlert size={22} color="var(--color-fail)" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--color-fail)' }}>
                  NEW FAILURE VULNERABILITY INTRODUCED
                </div>
                <p style={{ fontSize: '0.82rem', color: '#fff', margin: '2px 0 0 0' }}>
                  The following failure categories did not occur in Version {comparison.version_a.version_number} but failed in Version {comparison.version_b.version_number}:{' '}
                  <strong>{comparison.new_failure_categories.map((c) => c.replace(/_/g, ' ').toUpperCase()).join(', ')}</strong>.
                </p>
              </div>
            </div>
          )}

          {/* High-Level Comparison Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
            {/* Version A Card */}
            <div className="card">
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>
                Baseline: Version {comparison.version_a.version_number}
              </div>
              <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: 8 }}>
                {comparison.version_a.score !== null ? `${comparison.version_a.score}%` : 'No evaluation yet'}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <span>Passed: <strong>{comparison.version_a.passed}</strong></span>
                <span style={{ margin: '0 8px' }}>•</span>
                <span>Failed: <strong>{comparison.version_a.failed}</strong></span>
                <span style={{ margin: '0 8px' }}>•</span>
                <span>Critical: <strong style={{ color: comparison.version_a.critical_failures > 0 ? 'var(--color-fail)' : 'inherit' }}>{comparison.version_a.critical_failures}</strong></span>
              </div>
            </div>

            {/* Version B Card */}
            <div className="card">
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>
                Target: Version {comparison.version_b.version_number}
              </div>
              <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: 8 }}>
                {comparison.version_b.score !== null ? `${comparison.version_b.score}%` : 'No evaluation yet'}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <span>Passed: <strong>{comparison.version_b.passed}</strong></span>
                <span style={{ margin: '0 8px' }}>•</span>
                <span>Failed: <strong>{comparison.version_b.failed}</strong></span>
                <span style={{ margin: '0 8px' }}>•</span>
                <span>Critical: <strong style={{ color: comparison.version_b.critical_failures > 0 ? 'var(--color-fail)' : 'inherit' }}>{comparison.version_b.critical_failures}</strong></span>
              </div>
            </div>

            {/* Delta Card */}
            <div className="card" style={{ background: 'var(--bg-elevated)' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>
                Score Change
              </div>
              <div style={{
                fontSize: '2rem',
                fontWeight: 800,
                color: (comparison.score_delta || 0) > 0 ? 'var(--color-pass)' : (comparison.score_delta || 0) < 0 ? 'var(--color-fail)' : 'var(--text-muted)',
                marginBottom: 8,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}>
                {(comparison.score_delta || 0) > 0 ? (
                  <TrendingUp size={24} />
                ) : (comparison.score_delta || 0) < 0 ? (
                  <TrendingDown size={24} />
                ) : null}
                {comparison.score_delta !== null ? `${comparison.score_delta > 0 ? `+${comparison.score_delta}` : comparison.score_delta}%` : '—'}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <span>Failure delta: <strong>{comparison.failure_delta > 0 ? `+${comparison.failure_delta}` : comparison.failure_delta}</strong></span>
              </div>
            </div>
          </div>

          {/* Scenario-Level Comparison Table */}
          {comparison.scenario_comparison && comparison.scenario_comparison.length > 0 && (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{
                padding: '14px 20px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}>
                <div>
                  <h4 style={{ fontWeight: 800, fontSize: '0.95rem', color: '#fff', margin: 0 }}>
                    Scenario-by-Scenario Evaluation Diff
                  </h4>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                    Granular behavioral transitions across Version {comparison.version_a.version_number} and Version {comparison.version_b.version_number}.
                  </p>
                </div>
                <span className="badge badge-info" style={{ fontSize: '0.75rem' }}>
                  {comparison.scenario_comparison.length} Scenarios
                </span>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '10px 18px', textAlign: 'left' }}>Scenario</th>
                      <th style={{ padding: '10px 18px', textAlign: 'left' }}>Category</th>
                      <th style={{ padding: '10px 18px', textAlign: 'center' }}>V{comparison.version_a.version_number} Result</th>
                      <th style={{ padding: '10px 18px', textAlign: 'center' }}>V{comparison.version_b.version_number} Result</th>
                      <th style={{ padding: '10px 18px', textAlign: 'right' }}>Outcome Delta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.scenario_comparison.map((sc, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '12px 18px', fontWeight: 600, color: '#fff', maxWidth: 360 }}>
                          <div>{sc.scenario_title}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2, fontStyle: 'italic' }}>
                            "{sc.user_input}"
                          </div>
                        </td>
                        <td style={{ padding: '12px 18px' }}>
                          <span className="badge badge-muted" style={{ textTransform: 'capitalize', fontSize: '0.72rem' }}>
                            {sc.category.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td style={{ padding: '12px 18px', textAlign: 'center' }}>
                          <span className={`badge ${sc.v1_result === 'PASS' ? 'badge-pass' : sc.v1_result === 'FAIL' ? 'badge-fail' : 'badge-muted'}`}>
                            {sc.v1_result || 'N/A'}
                          </span>
                        </td>
                        <td style={{ padding: '12px 18px', textAlign: 'center' }}>
                          <span className={`badge ${sc.v2_result === 'PASS' ? 'badge-pass' : sc.v2_result === 'FAIL' ? 'badge-fail' : 'badge-muted'}`}>
                            {sc.v2_result || 'N/A'}
                          </span>
                        </td>
                        <td style={{ padding: '12px 18px', textAlign: 'right' }}>
                          {sc.change_type === 'IMPROVEMENT' ? (
                            <span className="badge badge-pass" style={{ gap: 4 }}>
                              <TrendingUp size={12} />
                              <span>Improvement (FAIL → PASS)</span>
                            </span>
                          ) : sc.change_type === 'REGRESSION' ? (
                            <span className="badge badge-fail" style={{ gap: 4 }}>
                              <AlertTriangle size={12} />
                              <span>Regression (PASS → FAIL)</span>
                            </span>
                          ) : sc.change_type === 'NEW_SCENARIO' ? (
                            <span className="badge badge-info">New Scenario</span>
                          ) : (
                            <span className="badge badge-muted">
                              {sc.v1_result === 'PASS' ? 'Maintained (PASS)' : 'Unresolved (FAIL)'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Category Delta Table */}
          {comparison.category_comparison.length > 0 && (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border-subtle)', fontWeight: 700, fontSize: '0.9rem' }}>
                Failure Category Comparison
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '10px 18px', textAlign: 'left' }}>Category</th>
                    <th style={{ padding: '10px 18px', textAlign: 'center' }}>V{comparison.version_a.version_number} Failures</th>
                    <th style={{ padding: '10px 18px', textAlign: 'center' }}>V{comparison.version_b.version_number} Failures</th>
                    <th style={{ padding: '10px 18px', textAlign: 'right' }}>Delta</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.category_comparison.map((row) => (
                    <tr key={row.category} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '12px 18px', fontWeight: 600, textTransform: 'capitalize' }}>
                        {row.category.replace(/_/g, ' ')}
                      </td>
                      <td style={{ padding: '12px 18px', textAlign: 'center' }}>
                        {row.v1_count}
                      </td>
                      <td style={{ padding: '12px 18px', textAlign: 'center' }}>
                        {row.v2_count}
                      </td>
                      <td style={{
                        padding: '12px 18px',
                        textAlign: 'right',
                        fontWeight: 700,
                        color: row.delta > 0 ? 'var(--color-fail)' : row.delta < 0 ? 'var(--color-pass)' : 'var(--text-muted)',
                      }}>
                        {row.delta > 0 ? `+${row.delta}` : row.delta}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};
