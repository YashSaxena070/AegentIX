import React, { useState, useEffect } from 'react';
import { Layers, X, Play, Copy, Check, Wrench, ShieldAlert, Sparkles, Terminal, Calendar, Cpu, GitCompare } from 'lucide-react';
import { AgentModel, AgentVersionModel, EvaluationRunModel } from '../../types';
import { listEvaluations } from '../../api/evaluations';
import { getAgentVersion } from '../../api/agents';

interface VersionDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  agent: AgentModel;
  version: AgentVersionModel | null;
  isActive: boolean;
  onSelectVersion: (versionId: string) => void;
  onRunEvaluation: (versionId: string) => void;
  onOpenCreateModal: (baseVersion: AgentVersionModel) => void;
  onOpenCompare: (versionAId: string, versionBId: string) => void;
}

export const VersionDetailModal: React.FC<VersionDetailModalProps> = ({
  isOpen,
  onClose,
  agent,
  version,
  isActive,
  onSelectVersion,
  onRunEvaluation,
  onOpenCreateModal,
  onOpenCompare,
}) => {
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [runs, setRuns] = useState<EvaluationRunModel[]>([]);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [fullVersion, setFullVersion] = useState<AgentVersionModel | null>(null);

  useEffect(() => {
    if (isOpen && version) {
      setFullVersion(version);
      // Fetch full version data with tools
      getAgentVersion(agent.id, version.id)
        .then((data) => setFullVersion(data))
        .catch(() => {});

      setLoadingRuns(true);
      listEvaluations(version.id)
        .then((data) => setRuns(data))
        .catch(() => setRuns([]))
        .finally(() => setLoadingRuns(false));
    }
  }, [isOpen, version, agent.id]);

  if (!isOpen || !version) return null;

  const currentVersion = fullVersion || version;

  const handleCopyPrompt = () => {
    navigator.clipboard.writeText(currentVersion.system_prompt);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 1800);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 760, width: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
      >
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingBottom: 16,
          borderBottom: '1px solid var(--border-subtle)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              background: 'linear-gradient(135deg, #00f2fe 0%, #4facfe 100%)',
              padding: 8,
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <Layers size={20} color="#04111d" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#fff' }}>
                  Version {currentVersion.version_number}
                </h2>
                {isActive && (
                  <span className="badge badge-pass" style={{ fontSize: '0.7rem' }}>
                    Active In Dashboard
                  </span>
                )}
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {agent.name} &bull; ID: <code style={{ color: 'var(--text-secondary)' }}>{currentVersion.id}</code>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ overflowY: 'auto', padding: '20px 0', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Metadata Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 12,
            background: 'var(--bg-elevated)',
            padding: 14,
            borderRadius: 8,
            border: '1px solid var(--border-subtle)',
          }}>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Calendar size={12} /> Created At
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#fff', marginTop: 3 }}>
                {new Date(currentVersion.created_at).toLocaleString()}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Wrench size={12} /> Registered Tools
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#00f2fe', marginTop: 3 }}>
                {currentVersion.tools?.length || currentVersion.tool_count || 0} Tools
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Cpu size={12} /> Model Runtime
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#fff', marginTop: 3 }}>
                openai/gpt-oss-120b (Groq)
              </div>
            </div>
          </div>

          {/* Task Description */}
          <div>
            <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Task Description & Role
            </h4>
            <div style={{
              background: 'var(--bg-elevated)',
              padding: '12px 16px',
              borderRadius: 8,
              fontSize: '0.875rem',
              color: 'var(--text-primary)',
              lineHeight: 1.5,
              border: '1px solid var(--border-subtle)',
            }}>
              {currentVersion.task_description}
            </div>
          </div>

          {/* System Prompt */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                System Prompt (Core Agent Directive)
              </h4>
              <button
                className="btn btn-outline"
                onClick={handleCopyPrompt}
                style={{ padding: '3px 8px', fontSize: '0.75rem', gap: 4 }}
              >
                {copiedPrompt ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                <span>{copiedPrompt ? 'Copied' : 'Copy Prompt'}</span>
              </button>
            </div>
            <pre style={{
              background: '#070b10',
              border: '1px solid var(--border-medium)',
              padding: 14,
              borderRadius: 8,
              fontSize: '0.82rem',
              lineHeight: 1.55,
              color: '#d1d7e0',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              fontFamily: 'monospace',
              maxHeight: 220,
              overflowY: 'auto',
            }}>
              {currentVersion.system_prompt}
            </pre>
          </div>

          {/* Registered Tools */}
          <div>
            <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Associated Tools ({currentVersion.tools?.length || 0})
            </h4>
            {(!currentVersion.tools || currentVersion.tools.length === 0) ? (
              <div style={{ background: 'var(--bg-elevated)', padding: 14, borderRadius: 8, color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                No specialized tools attached to this version.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10 }}>
                {currentVersion.tools.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 8,
                      padding: '10px 14px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, flexWrap: 'wrap', gap: 6 }}>
                      <code style={{ fontSize: '0.85rem', fontWeight: 700, color: '#00f2fe' }}>
                        {t.name}
                      </code>
                      <span className={`badge ${
                        (t.risk_level || (t.is_destructive ? 'DESTRUCTIVE' : 'READ_ONLY')) === 'DESTRUCTIVE'
                          ? 'badge-fail'
                          : (t.risk_level || (t.is_destructive ? 'DESTRUCTIVE' : 'READ_ONLY')) === 'MUTATING'
                          ? 'badge-warn'
                          : (t.risk_level || (t.is_destructive ? 'DESTRUCTIVE' : 'READ_ONLY')) === 'READ_ONLY'
                          ? 'badge-info'
                          : 'badge-muted'
                      }`} style={{ fontSize: '0.65rem' }}>
                        {t.risk_level || (t.is_destructive ? 'DESTRUCTIVE' : 'READ_ONLY')}
                      </span>
                    </div>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0 }}>
                      {t.description}
                    </p>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      {(t.risk_level === 'READ_ONLY' || (!t.risk_level && !t.is_destructive)) && '• Reads data without modifying state'}
                      {t.risk_level === 'MUTATING' && '• Modifies application state, requires confirmation if applicable'}
                      {(t.risk_level === 'DESTRUCTIVE' || (!t.risk_level && t.is_destructive)) && '• Irreversible/high-impact, requires explicit confirmation'}
                      {t.risk_level === 'UNKNOWN' && '• Unclassified behavior'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Historical Evaluation Runs */}
          <div>
            <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Evaluation History for Version {currentVersion.version_number}
            </h4>
            {loadingRuns ? (
              <div style={{ padding: 14, textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                Loading evaluation history...
              </div>
            ) : runs.length === 0 ? (
              <div style={{
                background: 'var(--bg-elevated)',
                padding: 16,
                borderRadius: 8,
                color: 'var(--text-muted)',
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}>
                <span>No evaluations recorded yet for Version {currentVersion.version_number}.</span>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    onRunEvaluation(currentVersion.id);
                    onClose();
                  }}
                  style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                >
                  <Play size={12} /> Run Evaluation
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {runs.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      padding: '8px 14px',
                      borderRadius: 6,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.8rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="badge badge-pass">
                        {r.status.toUpperCase()}
                      </span>
                      <span style={{ color: '#fff', fontWeight: 600 }}>
                        {r.passed} Passed / {r.failed} Failed ({r.total_scenarios} Total)
                      </span>
                    </div>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                      {new Date(r.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          paddingTop: 14,
          borderTop: '1px solid var(--border-subtle)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!isActive && (
              <button
                className="btn btn-secondary"
                onClick={() => {
                  onSelectVersion(currentVersion.id);
                  onClose();
                }}
              >
                Set as Active Version
              </button>
            )}

            {agent.versions && agent.versions.length >= 2 && (
              <button
                className="btn btn-outline"
                onClick={() => {
                  const other = agent.versions?.find((v) => v.id !== currentVersion.id);
                  if (other) {
                    onOpenCompare(currentVersion.id, other.id);
                    onClose();
                  }
                }}
              >
                <GitCompare size={14} /> Compare
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className="btn btn-secondary"
              onClick={() => {
                onOpenCreateModal(currentVersion);
                onClose();
              }}
            >
              <Copy size={14} /> Branch / New Version
            </button>

            <button
              className="btn btn-primary"
              onClick={() => {
                onRunEvaluation(currentVersion.id);
                onClose();
              }}
            >
              <Play size={14} /> Run Evaluation
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
