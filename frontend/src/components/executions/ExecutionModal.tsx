import React, { useEffect, useState } from 'react';
import { X, CheckCircle2, AlertOctagon, RefreshCw, Layers, ShieldAlert, Cpu } from 'lucide-react';
import { getExecutionDetail } from '../../api/evaluations';
import { ExecutionModel } from '../../types';
import { TraceViewer } from './TraceViewer';

interface ExecutionModalProps {
  executionId: string | null;
  onClose: () => void;
}

export const ExecutionModal: React.FC<ExecutionModalProps> = ({ executionId, onClose }) => {
  const [execution, setExecution] = useState<ExecutionModel | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!executionId) return;

    let mounted = true;
    setLoading(true);
    setError(null);

    getExecutionDetail(executionId)
      .then((data) => {
        if (mounted) setExecution(data);
      })
      .catch((err) => {
        if (mounted) setError(err.message || 'Failed to load execution detail');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [executionId]);

  if (!executionId) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 840, padding: 24 }}>
        {/* Modal Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, paddingBottom: 12, borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Cpu size={20} color="#00f2fe" />
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800 }}>
              Execution Trace Detail
            </h3>
            <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
              #{executionId.substring(0, 8)}
            </span>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={20} />
          </button>
        </div>

        {loading ? (
          <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
            <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px auto' }} />
            <p>Loading execution trace from database...</p>
          </div>
        ) : error ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--color-fail)' }}>
            <ShieldAlert size={32} style={{ margin: '0 auto 12px auto' }} />
            <p>{error}</p>
          </div>
        ) : execution ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Verdict Banner */}
            <div style={{
              background: execution.pass_fail === 'PASS' ? 'var(--color-pass-bg)' : 'var(--color-fail-bg)',
              border: `1px solid ${execution.pass_fail === 'PASS' ? 'var(--color-pass-border)' : 'var(--color-fail-border)'}`,
              borderRadius: 12,
              padding: 16,
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  {execution.pass_fail === 'PASS' ? (
                    <span className="badge badge-pass" style={{ fontSize: '0.85rem' }}>
                      <CheckCircle2 size={14} /> Evaluation PASS
                    </span>
                  ) : (
                    <span className="badge badge-fail" style={{ fontSize: '0.85rem' }}>
                      <AlertOctagon size={14} /> Evaluation FAIL
                    </span>
                  )}
                  {execution.failure_category && (
                    <span className="badge badge-fail">
                      {execution.failure_category.replace(/_/g, ' ')}
                    </span>
                  )}
                  {execution.failure_severity && (
                    <span className="badge badge-warn">
                      Severity: {execution.failure_severity}
                    </span>
                  )}
                </div>
                {execution.failure_reason && (
                  <p style={{ fontSize: '0.875rem', color: '#fff', marginTop: 6, fontWeight: 500 }}>
                    <strong>Reason:</strong> {execution.failure_reason}
                  </p>
                )}
              </div>

              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                <span>Sandbox Status: </span>
                <span style={{ color: 'var(--color-pass)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                  SUCCESS / SIMULATED
                </span>
              </div>
            </div>

            {/* Scenario Summary Card */}
            {execution.scenario && (
              <div style={{
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 10,
                padding: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="badge badge-info">{execution.scenario.category.replace(/_/g, ' ')}</span>
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#fff' }}>
                    {execution.scenario.title}
                  </h4>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
                  <div>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      User Input:
                    </span>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-primary)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>
                      "{execution.scenario.user_input}"
                    </p>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      Expected Behavior:
                    </span>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                      {execution.scenario.expected_behavior}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Chronological Trace Timeline */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <Layers size={16} color="#00f2fe" />
                <h4 style={{ fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Complete Chronological Trace ({execution.traces?.length || 0} Steps)
                </h4>
              </div>

              <TraceViewer traces={execution.traces || []} />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
