import React from 'react';
import {
  Bot,
  X,
  Wrench,
  Activity,
  Layers,
  Calendar,
  Clock,
  ShieldCheck,
  Edit3,
  ExternalLink,
  Cpu,
} from 'lucide-react';
import { AgentModel } from '../../types';

interface ViewAgentModalProps {
  isOpen: boolean;
  agent: AgentModel | null;
  onClose: () => void;
  onEdit: (agent: AgentModel) => void;
  onManageTools: (agent: AgentModel) => void;
  onViewExecutions: (agent: AgentModel) => void;
}

export const ViewAgentModal: React.FC<ViewAgentModalProps> = ({
  isOpen,
  agent,
  onClose,
  onEdit,
  onManageTools,
  onViewExecutions,
}) => {
  if (!isOpen || !agent) return null;

  const status = (agent.status || 'active').toLowerCase();
  const latestVersion = agent.versions && agent.versions.length > 0 ? agent.versions[agent.versions.length - 1] : null;
  const systemPrompt = agent.system_prompt || latestVersion?.system_prompt || 'No system prompt configured.';
  const taskDescription = agent.task_description || latestVersion?.task_description || agent.description || 'No task role configured.';
  const toolCount = agent.tool_count ?? (agent.tools?.length || 0);
  const executionCount = agent.execution_count ?? 0;
  const versionCount = agent.versions?.length ?? 1;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 680,
          width: '95%',
          maxHeight: '90vh',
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
                width: 42,
                height: 42,
                borderRadius: 10,
                background: 'var(--primary-light)',
                color: 'var(--primary)',
                border: '1px solid var(--primary-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 12px rgba(125, 211, 252, 0.2)',
              }}
            >
              <Bot size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  {agent.name}
                </h2>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    padding: '2px 8px',
                    borderRadius: 12,
                    background:
                      status === 'active'
                        ? 'var(--color-pass-bg)'
                        : status === 'draft'
                        ? 'var(--color-warn-bg)'
                        : 'var(--bg-card)',
                    color:
                      status === 'active'
                        ? 'var(--color-pass)'
                        : status === 'draft'
                        ? 'var(--color-warn)'
                        : 'var(--text-muted)',
                    border: `1px solid ${
                      status === 'active'
                        ? 'var(--color-pass-border)'
                        : status === 'draft'
                        ? 'var(--color-warn-border)'
                        : 'var(--border-subtle)'
                    }`,
                  }}
                >
                  {status}
                </span>
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '2px 0 0 0', fontFamily: 'var(--font-mono)' }}>
                ID: {agent.id}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: 6,
              borderRadius: 6,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div style={{ padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Quick Metrics Bar */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 12,
            }}
          >
            <div
              onClick={() => onManageTools(agent)}
              className="card"
              style={{
                padding: '12px 16px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                transition: 'all 0.15s ease',
              }}
              title="Click to manage tools"
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: 'var(--primary-light)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Wrench size={16} />
              </div>
              <div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {toolCount}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
                  Assigned Tools →
                </div>
              </div>
            </div>

            <div
              onClick={() => onViewExecutions(agent)}
              className="card"
              style={{
                padding: '12px 16px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                transition: 'all 0.15s ease',
              }}
              title="Click to view executions"
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: 'rgba(56, 189, 248, 0.12)',
                  color: '#38bdf8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Activity size={16} />
              </div>
              <div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {executionCount}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
                  Executions →
                </div>
              </div>
            </div>

            <div
              className="card"
              style={{
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: 'rgba(168, 85, 247, 0.12)',
                  color: '#a855f7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Layers size={16} />
              </div>
              <div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {versionCount}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
                  Versions
                </div>
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: 6 }}>
              Description
            </label>
            <div
              style={{
                padding: '12px 16px',
                background: 'var(--bg-elevated)',
                borderRadius: 8,
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontSize: '0.88rem',
                lineHeight: 1.6,
              }}
            >
              {agent.description || 'No detailed description provided.'}
            </div>
          </div>

          {/* Task Role Description */}
          <div>
            <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: 6 }}>
              Task Role Description
            </label>
            <div
              style={{
                padding: '12px 16px',
                background: 'var(--bg-elevated)',
                borderRadius: 8,
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontSize: '0.88rem',
                lineHeight: 1.6,
              }}
            >
              {taskDescription}
            </div>
          </div>

          {/* System Prompt */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                System Prompt
              </label>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                {systemPrompt.length} chars
              </span>
            </div>
            <pre
              style={{
                margin: 0,
                padding: '14px 16px',
                background: 'var(--bg-card)',
                borderRadius: 8,
                border: '1px solid var(--border-subtle)',
                color: 'var(--primary)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.82rem',
                lineHeight: 1.5,
                maxHeight: 180,
                overflowY: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {systemPrompt}
            </pre>
          </div>

          {/* Metadata Footprint */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              background: 'var(--bg-elevated)',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              fontSize: '0.75rem',
              color: 'var(--text-muted)',
              fontFamily: 'var(--font-mono)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Calendar size={14} />
              <span>Created: {new Date(agent.created_at).toLocaleString()}</span>
            </div>
            {agent.updated_at && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Clock size={14} />
                <span>Updated: {new Date(agent.updated_at).toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <button className="btn btn-outline" onClick={onClose}>
            Close
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              className="btn btn-secondary"
              onClick={() => onManageTools(agent)}
              style={{ gap: 6 }}
            >
              <Wrench size={14} />
              <span>Manage Tools ({toolCount})</span>
            </button>

            <button
              className="btn btn-primary"
              onClick={() => onEdit(agent)}
              style={{ gap: 6 }}
            >
              <Edit3 size={14} />
              <span>Edit Agent</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
