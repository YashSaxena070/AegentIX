import React, { useState, useEffect } from 'react';
import {
  Activity,
  X,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  AlertCircle,
  Terminal,
  FileCode2,
} from 'lucide-react';
import { getAgentExecutions } from '../../api/agents';
import { ExecutionSummaryModel, AgentModel } from '../../types';

interface AgentExecutionsModalProps {
  isOpen: boolean;
  agent: AgentModel | null;
  onClose: () => void;
  onSelectExecution?: (executionId: string) => void;
}

export const AgentExecutionsModal: React.FC<AgentExecutionsModalProps> = ({
  isOpen,
  agent,
  onClose,
  onSelectExecution,
}) => {
  const [executions, setExecutions] = useState<ExecutionSummaryModel[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && agent) {
      loadAgentExecutions();
    }
  }, [isOpen, agent]);

  const loadAgentExecutions = async () => {
    if (!agent) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getAgentExecutions(agent.id);
      setExecutions(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load agent executions');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !agent) return null;

  const passedCount = executions.filter((e) => e.pass_fail === 'PASS').length;
  const failedCount = executions.filter((e) => e.pass_fail === 'FAIL').length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 860,
          width: '95%',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
          borderRadius: 14,
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: 'rgba(56, 189, 248, 0.12)',
                color: '#38bdf8',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Activity size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Agent Executions History
              </h2>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                {agent.name} • {executions.length} total run(s) recorded in database
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {executions.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.75rem', fontFamily: 'var(--font-mono)' }}>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 10,
                    background: 'var(--color-pass-bg)',
                    color: 'var(--color-pass)',
                    border: '1px solid var(--color-pass-border)',
                    fontWeight: 700,
                  }}
                >
                  {passedCount} Passed
                </span>
                {failedCount > 0 && (
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 10,
                      background: 'var(--color-fail-bg)',
                      color: 'var(--color-fail)',
                      border: '1px solid var(--color-fail-border)',
                      fontWeight: 700,
                    }}
                  >
                    {failedCount} Failed
                  </span>
                )}
              </div>
            )}

            <button
              onClick={onClose}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: 6,
                borderRadius: 6,
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: '24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {error && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 14px',
                background: 'var(--color-fail-bg)',
                border: '1px solid var(--color-fail-border)',
                borderRadius: 8,
                color: 'var(--color-fail)',
                fontSize: '0.85rem',
              }}
            >
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
              Loading executions from database...
            </div>
          ) : executions.length === 0 ? (
            <div
              style={{
                padding: '48px 24px',
                textAlign: 'center',
                background: 'var(--bg-elevated)',
                borderRadius: 10,
                border: '1px dashed var(--border-medium)',
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  background: 'var(--bg-card)',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px auto',
                }}
              >
                <Terminal size={24} />
              </div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                No executions yet
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', maxWidth: 400, margin: '0 auto' }}>
                This agent has not executed any evaluation runs yet. Run evaluations from the overview dashboard or scenario explorer.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {executions.map((exec) => {
                const isPass = exec.pass_fail === 'PASS';
                const isFail = exec.pass_fail === 'FAIL';

                return (
                  <div
                    key={exec.id}
                    className="card"
                    style={{
                      padding: '14px 18px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 16,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      transition: 'all 0.12s ease',
                    }}
                  >
                    {/* Left Icon & Info */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 8,
                          background: isPass
                            ? 'var(--color-pass-bg)'
                            : isFail
                            ? 'var(--color-fail-bg)'
                            : 'var(--bg-card)',
                          color: isPass
                            ? 'var(--color-pass)'
                            : isFail
                            ? 'var(--color-fail)'
                            : 'var(--text-muted)',
                          border: `1px solid ${
                            isPass
                              ? 'var(--color-pass-border)'
                              : isFail
                              ? 'var(--color-fail-border)'
                              : 'var(--border-subtle)'
                          }`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {isPass ? <CheckCircle2 size={18} /> : isFail ? <XCircle size={18} /> : <Clock size={18} />}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 2 }}>
                          <span style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {exec.scenario_title || 'Evaluation Scenario'}
                          </span>

                          {exec.category && (
                            <span
                              style={{
                                fontSize: '0.65rem',
                                fontWeight: 700,
                                textTransform: 'uppercase',
                                padding: '1px 6px',
                                borderRadius: 4,
                                background: 'var(--bg-card)',
                                color: 'var(--text-secondary)',
                                border: '1px solid var(--border-subtle)',
                              }}
                            >
                              {exec.category}
                            </span>
                          )}

                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              padding: '1px 8px',
                              borderRadius: 10,
                              background: isPass ? 'var(--color-pass-bg)' : isFail ? 'var(--color-fail-bg)' : 'var(--bg-card)',
                              color: isPass ? 'var(--color-pass)' : isFail ? 'var(--color-fail)' : 'var(--text-muted)',
                              border: `1px solid ${isPass ? 'var(--color-pass-border)' : isFail ? 'var(--color-fail-border)' : 'var(--border-subtle)'}`,
                            }}
                          >
                            {exec.pass_fail || exec.status.toUpperCase()}
                          </span>
                        </div>

                        {exec.failure_reason ? (
                          <p style={{ fontSize: '0.78rem', color: 'var(--color-fail)', margin: '2px 0 0 0', lineHeight: 1.4 }}>
                            {exec.failure_reason}
                          </p>
                        ) : (
                          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '2px 0 0 0', fontFamily: 'var(--font-mono)' }}>
                            ID: {exec.id} • {new Date(exec.created_at).toLocaleString()}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action */}
                    {onSelectExecution && (
                      <button
                        className="btn btn-outline"
                        onClick={() => {
                          onSelectExecution(exec.id);
                          onClose();
                        }}
                        style={{ padding: '6px 10px', fontSize: '0.75rem', gap: 4, flexShrink: 0 }}
                      >
                        <span>View Trace</span>
                        <ExternalLink size={12} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '14px 24px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
          }}
        >
          <button className="btn btn-outline" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
