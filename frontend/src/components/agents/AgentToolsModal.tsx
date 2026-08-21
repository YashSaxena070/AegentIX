import React, { useState, useEffect } from 'react';
import {
  Wrench,
  X,
  Plus,
  Trash2,
  AlertCircle,
  Code,
  ChevronDown,
  ChevronUp,
  Shield,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import { getAgentTools, removeToolFromAgent } from '../../api/agents';
import { ToolModel, AgentModel } from '../../types';
import { AddToolModal } from './AddToolModal';

interface AgentToolsModalProps {
  isOpen: boolean;
  agent: AgentModel | null;
  onClose: () => void;
  onToolsUpdated?: (agentId: string, tools: ToolModel[]) => void;
}

export const AgentToolsModal: React.FC<AgentToolsModalProps> = ({
  isOpen,
  agent,
  onClose,
  onToolsUpdated,
}) => {
  const [tools, setTools] = useState<ToolModel[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [expandedSchemas, setExpandedSchemas] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (isOpen && agent) {
      loadAgentTools();
      setError(null);
    }
  }, [isOpen, agent]);

  const loadAgentTools = async () => {
    if (!agent) return;
    setLoading(true);
    setError(null);
    try {
      const assigned = await getAgentTools(agent.id);
      setTools(assigned);
      onToolsUpdated?.(agent.id, assigned);
    } catch (err: any) {
      setError(err.message || 'Failed to load assigned tools');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !agent) return null;

  const handleRemove = async (toolId: string) => {
    setRemovingId(toolId);
    setError(null);
    try {
      await removeToolFromAgent(agent.id, toolId);
      const updated = tools.filter((t) => t.id !== toolId);
      setTools(updated);
      onToolsUpdated?.(agent.id, updated);
    } catch (err: any) {
      setError(err.message || 'Failed to unassign tool from agent');
    } finally {
      setRemovingId(null);
    }
  };

  const toggleSchema = (toolId: string) => {
    const next = new Set(expandedSchemas);
    if (next.has(toolId)) {
      next.delete(toolId);
    } else {
      next.add(toolId);
    }
    setExpandedSchemas(next);
  };

  const handleToolsAdded = (newTools: ToolModel[]) => {
    setTools(newTools);
    onToolsUpdated?.(agent.id, newTools);
  };

  return (
    <>
      <div className="modal-backdrop" onClick={onClose}>
        <div
          className="modal-content"
          onClick={(e) => e.stopPropagation()}
          style={{
            maxWidth: 720,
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
                  background: 'var(--primary-light)',
                  color: 'var(--primary)',
                  border: '1px solid var(--primary-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Wrench size={20} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  Assigned Tools
                </h2>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                  {agent.name} • {tools.length} tool(s) assigned
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                className="btn btn-primary"
                onClick={() => setIsAddModalOpen(true)}
                style={{ padding: '7px 12px', fontSize: '0.8rem', gap: 6 }}
              >
                <Plus size={15} />
                <span>Add Tool</span>
              </button>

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
                Loading assigned tools from database...
              </div>
            ) : tools.length === 0 ? (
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
                  <Wrench size={24} />
                </div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                  No tools assigned
                </h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', maxWidth: 380, margin: '0 auto 18px auto' }}>
                  This agent currently has zero tools attached. Assign existing tools or create new tools in the catalog.
                </p>
                <button
                  className="btn btn-primary"
                  onClick={() => setIsAddModalOpen(true)}
                  style={{ gap: 6 }}
                >
                  <Plus size={15} />
                  <span>Assign First Tool</span>
                </button>
              </div>
            ) : (
              tools.map((tool) => {
                const isDestructive = tool.is_destructive || tool.risk_level === 'DESTRUCTIVE';
                const isReadOnly = tool.risk_level === 'READ_ONLY';
                const isSchemaOpen = expandedSchemas.has(tool.id);
                const isRemoving = removingId === tool.id;

                return (
                  <div
                    key={tool.id}
                    className="card"
                    style={{
                      padding: 16,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {/* Tool Title Row */}
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                          <span style={{ fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                            {tool.name}
                          </span>

                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: 'var(--bg-card)',
                              color: 'var(--text-secondary)',
                              border: '1px solid var(--border-subtle)',
                            }}
                          >
                            {tool.category || 'General'}
                          </span>

                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: isDestructive
                                ? 'var(--color-fail-bg)'
                                : isReadOnly
                                ? 'var(--color-pass-bg)'
                                : 'var(--color-info-bg)',
                              color: isDestructive
                                ? 'var(--color-fail)'
                                : isReadOnly
                                ? 'var(--color-pass)'
                                : 'var(--color-info)',
                              border: `1px solid ${
                                isDestructive
                                  ? 'var(--color-fail-border)'
                                  : isReadOnly
                                  ? 'var(--color-pass-border)'
                                  : 'var(--color-info-border)'
                              }`,
                            }}
                          >
                            {tool.risk_level || (isDestructive ? 'DESTRUCTIVE' : 'READ_ONLY')}
                          </span>
                        </div>

                        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                          {tool.description}
                        </p>
                      </div>

                      {/* Remove Tool Action */}
                      <button
                        className="btn btn-outline"
                        onClick={() => handleRemove(tool.id)}
                        disabled={isRemoving}
                        style={{
                          padding: '6px 10px',
                          fontSize: '0.75rem',
                          color: 'var(--color-fail)',
                          borderColor: 'var(--color-fail-border)',
                          gap: 4,
                          flexShrink: 0,
                        }}
                        title="Remove tool from this agent (preserves tool in catalog)"
                      >
                        <Trash2 size={13} />
                        <span>{isRemoving ? 'Removing...' : 'Remove'}</span>
                      </button>
                    </div>

                    {/* Schema Toggle */}
                    {tool.input_schema && Object.keys(tool.input_schema).length > 0 && (
                      <div>
                        <button
                          type="button"
                          onClick={() => toggleSchema(tool.id)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--primary)',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: 0,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <Code size={13} />
                          <span>{isSchemaOpen ? 'Hide Input Schema' : 'View Input Schema'}</span>
                          {isSchemaOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>

                        {isSchemaOpen && (
                          <pre
                            style={{
                              margin: '8px 0 0 0',
                              padding: '10px 12px',
                              background: 'var(--bg-card)',
                              borderRadius: 6,
                              border: '1px solid var(--border-subtle)',
                              fontSize: '0.75rem',
                              fontFamily: 'var(--font-mono)',
                              color: 'var(--text-secondary)',
                              overflowX: 'auto',
                            }}
                          >
                            {JSON.stringify(tool.input_schema, null, 2)}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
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
              justifyContent: 'space-between',
            }}
          >
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Removing a tool unassigns it from this agent and keeps it in the global tool catalog.
            </span>
            <button className="btn btn-outline" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>

      {/* Add Tool Modal */}
      <AddToolModal
        isOpen={isAddModalOpen}
        agent={agent}
        assignedToolIds={tools.map((t) => t.id)}
        onClose={() => setIsAddModalOpen(false)}
        onToolsAdded={handleToolsAdded}
      />
    </>
  );
};
