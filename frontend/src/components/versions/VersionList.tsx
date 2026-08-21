import React, { useState } from 'react';
import { Layers, Plus, Eye, Play, Copy, GitCompare, Calendar, Wrench, Compass, ShieldCheck, Check } from 'lucide-react';
import { AgentModel, AgentVersionModel } from '../../types';
import { VersionDetailModal } from './VersionDetailModal';
import { CreateVersionModal } from './CreateVersionModal';

interface VersionListProps {
  agent: AgentModel;
  selectedVersion: AgentVersionModel | null;
  onSelectVersion: (versionId: string) => void;
  onRunEvaluation: (versionId: string) => void;
  onOpenCompare: (versionAId: string, versionBId: string) => void;
  onVersionCreated: (newVersion: AgentVersionModel) => void;
}

export const VersionList: React.FC<VersionListProps> = ({
  agent,
  selectedVersion,
  onSelectVersion,
  onRunEvaluation,
  onOpenCompare,
  onVersionCreated,
}) => {
  const [inspectVersion, setInspectVersion] = useState<AgentVersionModel | null>(null);
  const [createBaseVersion, setCreateBaseVersion] = useState<AgentVersionModel | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const versions = agent.versions || [];

  const handleOpenCreate = (base?: AgentVersionModel) => {
    setCreateBaseVersion(base || selectedVersion || (versions.length > 0 ? versions[versions.length - 1] : null));
    setIsCreateOpen(true);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Top Header & Actions */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 16,
      }}>
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Layers size={20} color="#00f2fe" />
            <span>Agent Versions ({versions.length})</span>
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 2 }}>
            Manage immutable system prompts, tool bindings, and version lineages for <strong>{agent.name}</strong>.
          </p>
        </div>

        <button
          className="btn btn-primary"
          onClick={() => handleOpenCreate()}
          style={{ padding: '8px 16px', gap: 8 }}
        >
          <Plus size={16} />
          <span>Create New Version</span>
        </button>
      </div>

      {/* Version Cards Grid */}
      {versions.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
          <Layers size={40} style={{ margin: '0 auto 16px auto', color: '#00f2fe', opacity: 0.8 }} />
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#fff', marginBottom: 6 }}>
            No Versions Registered
          </h3>
          <p style={{ fontSize: '0.85rem', maxWidth: 460, margin: '0 auto 18px auto' }}>
            Get started by creating Version 1 with a system prompt and task role.
          </p>
          <button className="btn btn-primary" onClick={() => handleOpenCreate()}>
            <Plus size={16} /> Create Version 1
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 18 }}>
          {versions.map((v) => {
            const isActive = selectedVersion?.id === v.id;
            return (
              <div
                key={v.id}
                className="card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: 20,
                  border: isActive ? '1px solid #00f2fe' : '1px solid var(--border-subtle)',
                  background: isActive ? 'linear-gradient(145deg, #131d2a 0%, #0d1219 100%)' : 'var(--bg-elevated)',
                  boxShadow: isActive ? '0 0 20px rgba(0, 242, 254, 0.12)' : 'none',
                  transition: 'all 0.2s ease',
                }}
              >
                <div>
                  {/* Card Header */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <span style={{
                          fontSize: '1.2rem',
                          fontWeight: 800,
                          color: '#fff',
                          letterSpacing: '-0.02em',
                        }}>
                          v{v.version_number}
                        </span>
                        {isActive && (
                          <span className="badge badge-pass" style={{ fontSize: '0.68rem', padding: '2px 8px' }}>
                            <Check size={11} /> ACTIVE
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Calendar size={12} />
                        <span>Created: {new Date(v.created_at).toLocaleString()}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="badge badge-info" style={{ fontSize: '0.72rem' }}>
                        <Wrench size={11} /> {v.tool_count || v.tools?.length || 0} Tools
                      </span>
                      <span className="badge badge-muted" style={{ fontSize: '0.72rem' }}>
                        <Compass size={11} /> {v.scenario_count || 0} Scenarios
                      </span>
                    </div>
                  </div>

                  {/* Task Description */}
                  <div style={{ marginBottom: 12 }}>
                    <p style={{
                      fontSize: '0.84rem',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.45,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}>
                      {v.task_description}
                    </p>
                  </div>

                  {/* System Prompt Snippet */}
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', marginBottom: 4 }}>
                      System Prompt Directive
                    </div>
                    <pre style={{
                      background: '#070b10',
                      border: '1px solid var(--border-subtle)',
                      padding: '8px 12px',
                      borderRadius: 6,
                      fontSize: '0.76rem',
                      color: '#a0aec0',
                      fontFamily: 'monospace',
                      display: '-webkit-box',
                      WebkitLineClamp: 3,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      margin: 0,
                    }}>
                      {v.system_prompt}
                    </pre>
                  </div>
                </div>

                {/* Card Action Buttons */}
                <div style={{
                  paddingTop: 14,
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      className="btn btn-outline"
                      onClick={() => setInspectVersion(v)}
                      style={{ padding: '5px 10px', fontSize: '0.75rem', gap: 4 }}
                      title="Inspect full version details, tools, and traces"
                    >
                      <Eye size={13} />
                      <span>View</span>
                    </button>

                    {!isActive && (
                      <button
                        className="btn btn-secondary"
                        onClick={() => onSelectVersion(v.id)}
                        style={{ padding: '5px 10px', fontSize: '0.75rem' }}
                      >
                        Select
                      </button>
                    )}

                    {versions.length >= 2 && (
                      <button
                        className="btn btn-outline"
                        onClick={() => {
                          const other = versions.find((item) => item.id !== v.id);
                          if (other) {
                            onOpenCompare(v.id, other.id);
                          }
                        }}
                        style={{ padding: '5px 8px', fontSize: '0.75rem' }}
                        title="Compare with another version"
                      >
                        <GitCompare size={13} />
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      className="btn btn-outline"
                      onClick={() => handleOpenCreate(v)}
                      style={{ padding: '5px 10px', fontSize: '0.75rem', gap: 4 }}
                      title="Branch a new version using this prompt"
                    >
                      <Copy size={13} />
                      <span>Branch</span>
                    </button>

                    <button
                      className="btn btn-primary"
                      onClick={() => onRunEvaluation(v.id)}
                      style={{ padding: '5px 10px', fontSize: '0.75rem', gap: 4 }}
                    >
                      <Play size={13} />
                      <span>Evaluate</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inspect Detail Modal */}
      {inspectVersion && (
        <VersionDetailModal
          isOpen={Boolean(inspectVersion)}
          onClose={() => setInspectVersion(null)}
          agent={agent}
          version={inspectVersion}
          isActive={selectedVersion?.id === inspectVersion.id}
          onSelectVersion={onSelectVersion}
          onRunEvaluation={onRunEvaluation}
          onOpenCreateModal={(base) => handleOpenCreate(base)}
          onOpenCompare={onOpenCompare}
        />
      )}

      {/* Create Version Modal */}
      {isCreateOpen && (
        <CreateVersionModal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          agent={agent}
          baseVersion={createBaseVersion}
          onVersionCreated={(newVersion) => {
            onVersionCreated(newVersion);
            onSelectVersion(newVersion.id);
          }}
        />
      )}
    </div>
  );
};
