import React, { useState, useEffect } from 'react';
import { Layers, X, Plus, AlertCircle, RefreshCw } from 'lucide-react';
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
        style={{ maxWidth: 640, width: '100%', maxHeight: '90vh', padding: 24 }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 16, borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ background: 'var(--primary-light)', color: 'var(--primary)', border: '1px solid var(--primary-border)', padding: 6, borderRadius: 8, display: 'flex' }}>
              <Layers size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Create Version {nextVersionNumber}
              </h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Target Agent: <strong style={{ color: 'var(--text-primary)' }}>{agent.name}</strong>
              </p>
            </div>
          </div>
          <button onClick={onClose} disabled={isSubmitting} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <X size={20} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '18px 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {error && (
            <div style={{ background: 'var(--color-fail-bg)', border: '1px solid var(--color-fail-border)', color: 'var(--color-fail)', padding: '10px 14px', borderRadius: 8, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Clone from Base */}
          {agent.versions && agent.versions.length > 0 && (
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>
                Base Version (Clone baseline from)
              </label>
              <select className="select-input" value={selectedBaseId} onChange={(e) => handleBaseChange(e.target.value)} disabled={isSubmitting}>
                {agent.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Version {v.version_number} ({v.tools?.length || v.tool_count || 0} tools)
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Task Description */}
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>
              Task Role & Description
            </label>
            <input
              type="text"
              className="text-input"
              value={taskDescription}
              onChange={(e) => setTaskDescription(e.target.value)}
              placeholder="e.g. Infrastructure operations assistant with strict safe guardrails"
              disabled={isSubmitting}
            />
          </div>

          {/* System Prompt */}
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>
              System Prompt
            </label>
            <textarea
              className="input-field"
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              placeholder="Enter system instructions and safety constraints for this agent version..."
              rows={6}
              disabled={isSubmitting}
              style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}
            />
          </div>

          {/* Clones Checkbox */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--bg-elevated)', padding: 12, borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input type="checkbox" checked={cloneTools} onChange={(e) => setCloneTools(e.target.checked)} disabled={isSubmitting} />
              <span>Clone registered tools from base version</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input type="checkbox" checked={cloneScenarios} onChange={(e) => setCloneScenarios(e.target.checked)} disabled={isSubmitting} />
              <span>Clone test scenarios to evaluate version progression</span>
            </label>
          </div>

          {/* Buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, paddingTop: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={isSubmitting} style={{ gap: 6 }}>
              {isSubmitting ? <RefreshCw size={15} className="animate-spin" /> : <Plus size={15} />}
              <span>{isSubmitting ? 'Creating...' : `Create Version ${nextVersionNumber}`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
