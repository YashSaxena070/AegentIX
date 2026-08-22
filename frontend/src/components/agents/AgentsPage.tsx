import React, { useState } from 'react';
import {
  Bot,
  Plus,
  Search,
  Eye,
  Edit3,
  Wrench,
  Activity,
  Layers,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ArrowRight,
  Filter,
} from 'lucide-react';
import { AgentModel, ToolModel } from '../../types';
import { ViewAgentModal } from './ViewAgentModal';
import { EditAgentModal } from './EditAgentModal';
import { AgentToolsModal } from './AgentToolsModal';
import { AgentExecutionsModal } from './AgentExecutionsModal';

interface AgentsPageProps {
  agents: AgentModel[];
  selectedAgent: AgentModel | null;
  onSelectAgent: (agentId: string) => void;
  onRefreshAgents: () => void;
  onOpenCreateAgentModal: () => void;
  onSelectExecution?: (executionId: string) => void;
  onNavigateToDashboard?: () => void;
}

export const AgentsPage: React.FC<AgentsPageProps> = ({
  agents,
  selectedAgent,
  onSelectAgent,
  onRefreshAgents,
  onOpenCreateAgentModal,
  onSelectExecution,
  onNavigateToDashboard,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Modals state
  const [viewingAgent, setViewingAgent] = useState<AgentModel | null>(null);
  const [editingAgent, setEditingAgent] = useState<AgentModel | null>(null);
  const [toolsAgent, setToolsAgent] = useState<AgentModel | null>(null);
  const [executionsAgent, setExecutionsAgent] = useState<AgentModel | null>(null);

  // Filter agents
  const filteredAgents = agents.filter((a) => {
    const matchesSearch =
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      (a.description || '').toLowerCase().includes(search.toLowerCase()) ||
      (a.task_description || '').toLowerCase().includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === 'All' || (a.status || 'active').toLowerCase() === statusFilter.toLowerCase();
    return matchesSearch && matchesStatus;
  });

  const handleAgentUpdated = (updated: AgentModel) => {
    onRefreshAgents();
  };

  const handleToolsUpdated = (agentId: string, updatedTools: ToolModel[]) => {
    onRefreshAgents();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Top Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', margin: 0 }}>
            Agents ({agents.length})
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
            Enterprise AI agents configured for safety evaluations, custom tool execution, and runtime guardrails.
          </p>
        </div>

        <button className="btn btn-primary" onClick={onOpenCreateAgentModal} style={{ gap: 6 }}>
          <Plus size={16} />
          <span>Register Agent</span>
        </button>
      </div>

      {/* Search and Filters Bar */}
      <div
        className="card"
        style={{
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ position: 'relative', flex: 1, minWidth: 260 }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }}
          />
          <input
            type="text"
            className="input-field"
            placeholder="Search agents by name, description, or task role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: '100%', paddingLeft: 36 }}
          />
        </div>

        {/* Status Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', marginRight: 4 }}>
            Status:
          </span>
          {['All', 'Active', 'Draft', 'Archived'].map((st) => {
            const isSelected = statusFilter.toLowerCase() === st.toLowerCase();
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                style={{
                  padding: '4px 10px',
                  borderRadius: 16,
                  fontSize: '0.72rem',
                  fontWeight: isSelected ? 700 : 500,
                  background: isSelected ? 'var(--primary-light)' : 'var(--bg-elevated)',
                  color: isSelected ? 'var(--primary)' : 'var(--text-secondary)',
                  border: `1px solid ${isSelected ? 'var(--primary-border)' : 'var(--border-subtle)'}`,
                  cursor: 'pointer',
                  transition: 'all 0.12s ease',
                }}
              >
                {st}
              </button>
            );
          })}
        </div>
      </div>

      {/* Agents Grid */}
      {filteredAgents.length === 0 ? (
        <div
          className="card"
          style={{
            padding: '60px 24px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              background: 'var(--bg-elevated)',
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
            }}
          >
            <Bot size={28} />
          </div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
            No agents found
          </h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', maxWidth: 400, marginBottom: 18 }}>
            {search
              ? 'No agents matched your search filter.'
              : 'Get started by adding your first enterprise AI agent.'}
          </p>
          <button className="btn btn-primary" onClick={onOpenCreateAgentModal} style={{ gap: 6 }}>
            <Plus size={16} />
            <span>Register Agent</span>
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 18 }}>
          {filteredAgents.map((agent) => {
            const isSelected = selectedAgent?.id === agent.id;
            const status = (agent.status || 'active').toLowerCase();
            const toolCount = agent.tool_count ?? (agent.tools?.length || 0);
            const executionCount = agent.execution_count ?? 0;
            const versionCount = agent.versions?.length || 1;

            return (
              <div
                key={agent.id}
                className="card"
                style={{
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 16,
                  border: isSelected ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                  boxShadow: isSelected ? '0 0 16px rgba(125, 211, 252, 0.2)' : undefined,
                  background: 'var(--bg-card)',
                  transition: 'all 0.15s ease',
                }}
              >
                {/* Agent Header */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 10,
                          background: isSelected ? 'var(--primary)' : 'var(--primary-light)',
                          color: isSelected ? 'var(--primary-text)' : 'var(--primary)',
                          border: '1px solid var(--primary-border)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Bot size={22} />
                      </div>
                      <div>
                        <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, lineHeight: 1.2 }}>
                          {agent.name}
                        </h3>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              padding: '1px 6px',
                              borderRadius: 4,
                              background:
                                status === 'active'
                                  ? 'var(--color-pass-bg)'
                                  : status === 'draft'
                                  ? 'var(--color-warn-bg)'
                                  : 'var(--bg-elevated)',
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
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {versionCount} version(s)
                          </span>
                        </div>
                      </div>
                    </div>

                    {isSelected && (
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 10,
                          background: 'var(--primary-light)',
                          color: 'var(--primary)',
                          border: '1px solid var(--primary-border)',
                        }}
                      >
                        ACTIVE
                      </span>
                    )}
                  </div>

                  {/* Description */}
                  <p
                    style={{
                      fontSize: '0.85rem',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.5,
                      margin: '0 0 12px 0',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {agent.description || 'Enterprise agent evaluated for reliability and safety.'}
                  </p>

                  {/* Metrics Badge Row */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '8px 12px',
                      background: 'var(--bg-elevated)',
                      borderRadius: 8,
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.75rem',
                      color: 'var(--text-muted)',
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Wrench size={13} color="var(--primary)" />
                      <span>{toolCount} tools</span>
                    </div>
                    <span>•</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Activity size={13} color="#38bdf8" />
                      <span>{executionCount} runs</span>
                    </div>
                    <span>•</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Layers size={13} color="#a855f7" />
                      <span>v{versionCount}</span>
                    </div>
                  </div>
                </div>

                {/* Bottom Actions Row: [View] [Edit] [Tools] [Executions] */}
                <div
                  style={{
                    borderTop: '1px solid var(--border-subtle)',
                    paddingTop: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, 1fr)',
                      gap: 6,
                    }}
                  >
                    <button
                      className="btn btn-outline"
                      onClick={() => setViewingAgent(agent)}
                      style={{ padding: '6px 4px', fontSize: '0.75rem', justifyContent: 'center', gap: 4 }}
                      title="View Agent details"
                    >
                      <Eye size={13} />
                      <span>View</span>
                    </button>

                    <button
                      className="btn btn-outline"
                      onClick={() => setEditingAgent(agent)}
                      style={{ padding: '6px 4px', fontSize: '0.75rem', justifyContent: 'center', gap: 4 }}
                      title="Edit Agent configuration"
                    >
                      <Edit3 size={13} />
                      <span>Edit</span>
                    </button>

                    <button
                      className="btn btn-outline"
                      onClick={() => setToolsAgent(agent)}
                      style={{ padding: '6px 4px', fontSize: '0.75rem', justifyContent: 'center', gap: 4 }}
                      title="Manage assigned tools"
                    >
                      <Wrench size={13} />
                      <span>Tools</span>
                    </button>

                    <button
                      className="btn btn-outline"
                      onClick={() => setExecutionsAgent(agent)}
                      style={{ padding: '6px 4px', fontSize: '0.75rem', justifyContent: 'center', gap: 4 }}
                      title="View agent executions history"
                    >
                      <Activity size={13} />
                      <span>Executions</span>
                    </button>
                  </div>

                  {/* Primary Selection Trigger */}
                  <button
                    className={isSelected ? 'btn btn-secondary' : 'btn btn-primary'}
                    onClick={() => {
                      onSelectAgent(agent.id);
                      onNavigateToDashboard?.();
                    }}
                    style={{ width: '100%', padding: '7px 10px', fontSize: '0.78rem', justifyContent: 'center', gap: 6 }}
                  >
                    <span>{isSelected ? 'Open Dashboard' : 'Select & Open Dashboard'}</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modals */}
      <ViewAgentModal
        isOpen={!!viewingAgent}
        agent={viewingAgent}
        onClose={() => setViewingAgent(null)}
        onEdit={(a) => {
          setViewingAgent(null);
          setEditingAgent(a);
        }}
        onManageTools={(a) => {
          setViewingAgent(null);
          setToolsAgent(a);
        }}
        onViewExecutions={(a) => {
          setViewingAgent(null);
          setExecutionsAgent(a);
        }}
      />

      <EditAgentModal
        isOpen={!!editingAgent}
        agent={editingAgent}
        onClose={() => setEditingAgent(null)}
        onAgentUpdated={handleAgentUpdated}
      />

      <AgentToolsModal
        isOpen={!!toolsAgent}
        agent={toolsAgent}
        onClose={() => setToolsAgent(null)}
        onToolsUpdated={handleToolsUpdated}
      />

      <AgentExecutionsModal
        isOpen={!!executionsAgent}
        agent={executionsAgent}
        onClose={() => setExecutionsAgent(null)}
        onSelectExecution={onSelectExecution}
      />
    </div>
  );
};
