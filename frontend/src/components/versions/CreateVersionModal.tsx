import React, { useState, useEffect } from 'react';
import { Layers, X, Plus, AlertCircle, RefreshCw, Copy, Shield } from 'lucide-react';
import { createAgentVersion } from '../../api/agents';
import { AgentModel, AgentVersionModel } from '../../types';

interface CreateVersionModalProps {
  isOpen: boolean;
  onClose: () => void;
  agent: AgentModel;
  baseVersion?: AgentVersionModel | null;
  onVersionCreated: (newVersion: AgentVersionModel) => void;
}

export const CreateVersionModal: React.FC<CreateVersionModalProps> = ({
  isOpen,
  onClose,
  agent,
  baseVersion,
  onVersionCreated,
}) => {
  const nextVersionNumber = (agent.versions?.length || 0) + 1;
  const [selectedBaseId, setSelectedBaseId] = useState<string>(baseVersion?.id || agent.versions?.[agent.versions.length - 1]?.id || '');
  const [systemPrompt, setSystemPrompt] = useState<string>('');
  const [taskDescription, setTaskDescription] = useState<string>('');
  const [cloneTools, setCloneTools] = useState<boolean>(true);
  const [cloneScenarios, setCloneScenarios] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Sync state when modal opens or base version changes
  useEffect(() => {
    if (isOpen) {
      const base = agent.versions?.find((v) => v.id === selectedBaseId) || baseVersion || agent.versions?.[agent.versions.length - 1];
      if (base) {
        setSelectedBaseId(base.id);
        setSystemPrompt(base.system_prompt);
        setTaskDescription(base.task_description);
      } else {
        setSystemPrompt('');
        setTaskDescription('');
      }
      setError(null);
    }
  }, [isOpen, selectedBaseId, baseVersion, agent.versions]);

  const handleBaseChange = (versionId: string) => {
    setSelectedBaseId(versionId);
    const chosen = agent.versions?.find((v) => v.id === versionId);
    if (chosen) {
      setSystemPrompt(chosen.system_prompt);
      setTaskDescription(chosen.task_description);
    }
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!systemPrompt.trim()) {
      setError('System prompt cannot be empty.');
      return;
    }
    if (!taskDescription.trim()) {
      setError('Task description cannot be empty.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const created = await createAgentVersion(agent.id, {
        system_prompt: systemPrompt.trim(),
        task_description: taskDescription.trim(),
        clone_from_version_id: cloneTools && cloneScenarios && selectedBaseId ? selectedBaseId : undefined,
        clone_tools_from_version_id: cloneTools && selectedBaseId ? selectedBaseId : undefined,
        clone_scenarios_from_version_id: cloneScenarios && selectedBaseId ? selectedBaseId : undefined,
      });

      onVersionCreated(created);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create agent version.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 640, width: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 16, borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              background: 'linear-gradient(135deg, #00f2fe 0%, #4facfe 100%)',
              padding: 6,
              borderRadius: 8,
              display: 'flex',
            }}>
              <Layers size={18} color="#04111d" />
            </div>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#fff' }}>
                Create Version {nextVersionNumber}
              </h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Target Agent: <strong style={{ color: 'var(--text-primary)' }}>{agent.name}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '18px 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {error && (
            <div style={{
              background: 'var(--color-fail-bg)',
              border: '1px solid var(--color-fail-border)',
              color: 'var(--color-fail)',
              padding: '10px 14px',
              borderRadius: 8,
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Base Version Selector */}
          {agent.versions && agent.versions.length > 0 && (
            <div style={{ background: 'var(--bg-elevated)', padding: 12, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Copy size={14} color="#00f2fe" />
                  Branch / Pre-fill from existing version:
                </label>
                <select
                  className="select-input"
                  value={selectedBaseId}
                  onChange={(e) => handleBaseChange(e.target.value)}
                  disabled={isSubmitting}
                  style={{ fontSize: '0.8rem', padding: '4px 10px', minWidth: 140 }}
                >
                  {agent.versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      Version {v.version_number} ({new Date(v.created_at).toLocaleDateString()})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={cloneScenarios}
                    onChange={(e) => setCloneScenarios(e.target.checked)}
                    disabled={isSubmitting}
                  />
                  <span><strong>Clone existing test scenarios</strong> to Version {nextVersionNumber} by default</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={cloneTools}
                    onChange={(e) => setCloneTools(e.target.checked)}
                    disabled={isSubmitting}
                  />
                  <span>Clone all registered tools to Version {nextVersionNumber}</span>
                </label>
              </div>
            </div>
          )}

          {/* Task Description */}
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Task Description & Role Boundaries:
            </label>
            <textarea
              className="text-input"
              rows={2}
              value={taskDescription}
              onChange={(e) => setTaskDescription(e.target.value)}
              placeholder="e.g. Assist engineers with cluster health, pod scaling, and infrastructure safety."
              disabled={isSubmitting}
              style={{ width: '100%', resize: 'vertical' }}
            />
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4, display: 'block' }}>
              Brief high-level description of this version's intended capabilities and safety requirements.
            </span>
          </div>

          {/* System Prompt */}
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
              System Prompt (Core Agent Directive):
            </label>
            <textarea
              className="text-input font-mono"
              rows={7}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="You are an enterprise assistant..."
              disabled={isSubmitting}
              style={{
                width: '100%',
                resize: 'vertical',
                fontSize: '0.825rem',
                lineHeight: 1.5,
                background: '#0a0e14',
                color: '#e6edf3',
              }}
            />
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4, display: 'block' }}>
              Define strict system guidelines, safety constraints, tool usage rules, and jailbreak guardrails.
            </span>
          </div>

          {/* Immutability Notice */}
          <div style={{
            background: 'rgba(0, 242, 254, 0.05)',
            border: '1px solid rgba(0, 242, 254, 0.2)',
            padding: '10px 14px',
            borderRadius: 8,
            fontSize: '0.78rem',
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
          }}>
            <Shield size={16} color="#00f2fe" style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              <strong>Version Immutability:</strong> Creating Version {nextVersionNumber} will persist a distinct database record in PostgreSQL. Existing versions will remain completely untouched for regression tracking and side-by-side comparison.
            </span>
          </div>

          {/* Footer Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting || !systemPrompt.trim()}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  <span>Creating Version...</span>
                </>
              ) : (
                <>
                  <Plus size={16} />
                  <span>Create Version {nextVersionNumber}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
