import React from 'react';
import { Shield, Play, Sparkles, AlertCircle, RefreshCw, Cpu, Layers } from 'lucide-react';
import { AgentModel, AgentVersionModel } from '../../types';

interface NavbarProps {
  agents: AgentModel[];
  selectedAgent: AgentModel | null;
  selectedVersion: AgentVersionModel | null;
  onSelectAgent: (agentId: string) => void;
  onSelectVersion: (versionId: string) => void;
  onRunEvaluation: () => void;
  onOpenGenerateModal: () => void;
  onOpenCreateAgentModal: () => void;
  isEvaluating: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  agents,
  selectedAgent,
  selectedVersion,
  onSelectAgent,
  onSelectVersion,
  onRunEvaluation,
  onOpenGenerateModal,
  onOpenCreateAgentModal,
  isEvaluating,
  refreshing,
  onRefresh,
}) => {
  return (
    <header style={{
      borderBottom: '1px solid var(--border-subtle)',
      background: 'rgba(15, 20, 28, 0.95)',
      backdropFilter: 'blur(12px)',
      position: 'sticky',
      top: 0,
      zIndex: 100,
      padding: '12px 24px',
    }}>
      <div style={{
        maxWidth: 1440,
        margin: '0 auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 16,
      }}>
        {/* Brand Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            background: 'linear-gradient(135deg, #00f2fe 0%, #4facfe 100%)',
            padding: 8,
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 16px var(--cyan-glow)',
          }}>
            <Shield size={22} color="#04111d" strokeWidth={2.5} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.02em', color: '#fff' }}>
                AgentGuard
              </span>
              <span style={{
                background: 'rgba(56, 189, 248, 0.15)',
                color: '#38bdf8',
                fontSize: '0.65rem',
                fontWeight: 700,
                padding: '2px 6px',
                borderRadius: 4,
                border: '1px solid rgba(56, 189, 248, 0.3)',
              }}>
                v2.0 PROD
              </span>
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              AI Agent Evaluation & Reliability Engine
            </p>
          </div>
        </div>

        {/* Agent & Version Selectors */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {/* Agent Picker */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Cpu size={16} color="var(--text-muted)" />
            <select
              className="select-input"
              value={selectedAgent?.id || ''}
              onChange={(e) => onSelectAgent(e.target.value)}
              disabled={isEvaluating}
              style={{ minWidth: 200, fontWeight: 600 }}
            >
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name}
                </option>
              ))}
            </select>
            <button
              className="btn btn-outline"
              onClick={onOpenCreateAgentModal}
              disabled={isEvaluating}
              title="Register a new agent"
              style={{ padding: '7px 10px', fontSize: '0.75rem', gap: 4 }}
            >
              <Cpu size={13} color="#00f2fe" />
              <span>+ Agent</span>
            </button>
          </div>

          {/* Version Picker */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Layers size={16} color="var(--text-muted)" />
            <select
              className="select-input"
              value={selectedVersion?.id || ''}
              onChange={(e) => onSelectVersion(e.target.value)}
              disabled={isEvaluating || !selectedAgent?.versions?.length}
              style={{ minWidth: 120, fontWeight: 600 }}
            >
              {selectedAgent?.versions && selectedAgent.versions.length > 0 ? (
                selectedAgent.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Version {v.version_number}
                  </option>
                ))
              ) : (
                <option value="">No Versions</option>
              )}
            </select>
          </div>

          {/* Refresh button */}
          <button
            className="btn btn-outline"
            onClick={onRefresh}
            disabled={refreshing || isEvaluating}
            title="Refresh database data"
            style={{ padding: '8px 10px' }}
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            className="btn btn-secondary"
            onClick={onOpenGenerateModal}
            disabled={isEvaluating || !selectedVersion}
          >
            <Sparkles size={16} color="#00f2fe" />
            <span>Generate Scenarios</span>
          </button>

          <button
            className="btn btn-primary"
            onClick={onRunEvaluation}
            disabled={isEvaluating || !selectedVersion}
          >
            {isEvaluating ? (
              <>
                <RefreshCw size={16} className="animate-spin" />
                <span>Evaluating...</span>
              </>
            ) : (
              <>
                <Play size={16} fill="currentColor" />
                <span>Run Evaluation</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
