import React, { useState, useEffect } from 'react';
import { Layers, X, Play, Copy, Check, Wrench, Sparkles, Calendar, Cpu } from 'lucide-react';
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
}) => {
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [runs, setRuns] = useState<EvaluationRunModel[]>([]);
  const [fullVersion, setFullVersion] = useState<AgentVersionModel | null>(null);

  useEffect(() => {
    if (isOpen && version) {
      setFullVersion(version);
      getAgentVersion(agent.id, version.id)
        .then((data) => setFullVersion(data))
        .catch(() => {});

      listEvaluations(version.id)
        .then((data) => setRuns(data))
        .catch(() => setRuns([]));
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
        style={{ maxWidth: 760, width: '100%', maxHeight: '90vh', padding: 24 }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 16, borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ background: 'var(--primary-light)', color: 'var(--primary)', border: '1px solid var(--primary-border)', padding: 8, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Layers size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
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

          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ overflowY: 'auto', padding: '20px 0', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Metadata Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, background: 'var(--bg-elevated)', padding: 14, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Calendar size={12} /> Created At
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: 3 }}>
                {new Date(currentVersion.created_at).toLocaleString()}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Wrench size={12} /> Registered Tools
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--primary)', marginTop: 3 }}>
                {currentVersion.tools?.length || currentVersion.tool_count || 0} Tools
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Cpu size={12} /> Runtime Model
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: 3 }}>
                gpt-4-turbo-1106
              </div>
            </div>
          </div>

          {/* Task Description */}
          <div>
            <h4 style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
              Task Role & Description
            </h4>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', background: 'var(--bg-elevated)', padding: '12px 14px', borderRadius: 8, border: '1px solid var(--border-subtle)', lineHeight: 1.5 }}>
              {currentVersion.task_description || 'Standard task description'}
            </p>
          </div>

          {/* System Prompt */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <h4 style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                System Prompt
              </h4>
              <button onClick={handleCopyPrompt} className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '0.75rem', gap: 4 }}>
                {copiedPrompt ? <Check size={12} color="var(--color-pass)" /> : <Copy size={12} />}
                <span>{copiedPrompt ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre style={{ background: 'var(--bg-code)', color: 'var(--text-primary)', padding: 14, borderRadius: 8, fontSize: '0.8rem', fontFamily: 'var(--font-mono)', lineHeight: 1.5, maxHeight: 220, overflowY: 'auto', border: '1px solid var(--border-subtle)' }}>
              {currentVersion.system_prompt}
            </pre>
          </div>
        </div>

        {/* Footer Actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 16, borderTop: '1px solid var(--border-subtle)' }}>
          <div>
            {!isActive && (
              <button onClick={() => { onSelectVersion(currentVersion.id); onClose(); }} className="btn btn-secondary" style={{ fontSize: '0.82rem' }}>
                Set as Active
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button onClick={() => { onClose(); onOpenCreateModal(currentVersion); }} className="btn btn-secondary" style={{ fontSize: '0.82rem', gap: 6 }}>
              <Copy size={14} />
              <span>Clone Version</span>
            </button>

            <button onClick={() => { onClose(); onRunEvaluation(currentVersion.id); }} className="btn btn-primary" style={{ fontSize: '0.82rem', gap: 6 }}>
              <Play size={14} />
              <span>Run Evaluation</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
