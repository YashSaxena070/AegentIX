import React, { useState } from 'react';
import { Layers, Plus, Eye, Play, Copy, GitCompare, Calendar, Wrench, Compass, Check } from 'lucide-react';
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
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8, letterSpacing: '-0.02em' }}>
            <span>Agent Versions</span>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.75rem',
                padding: '2px 8px',
                borderRadius: 12,
                background: 'var(--primary-light)',
                color: 'var(--primary)',
                fontWeight: 700,
                border: '1px solid var(--primary-border)',
              }}
            >
              {versions.length}
            </span>
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 2 }}>
            Manage immutable system prompts, tool bindings, and version lineages for <strong>{agent.name}</strong>.
          </p>
        </div>

        <button
          className="btn btn-primary"
          onClick={() => handleOpenCreate()}
          style={{ gap: 6 }}
        >
          <Plus size={16} />
          <span>Create New Version</span>
        </button>
      </div>

      {/* Version Cards Grid */}
      {versions.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
          <Layers size={40} style={{ margin: '0 auto 16px auto', color: 'var(--primary)', opacity: 0.8 }} />
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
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
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 18 }}>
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
                  border: isActive ? '2px solid var(--primary)' : '1px solid var(--border-subtle)',
                  boxShadow: isActive ? '0 0 16px rgba(125, 211, 252, 0.2)' : undefined,
                  transition: 'all 0.15s ease',
                }}
              >
                <div>
                  {/* Card Header */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 6,
                          background: 'var(--primary-light)',
                          color: 'var(--primary)',
                          border: '1px solid var(--primary-border)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          fontFamily: 'var(--font-mono)',
                        }}
                      >
                        v{v.version_number}
                      </div>
                      <div>
                        <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Version {v.version_number}
                        </h4>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          {new Date(v.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    {isActive ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '2px 8px',
                          borderRadius: 4,
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          background: 'var(--color-pass-bg)',
                          color: 'var(--color-pass)',
                          border: '1px solid var(--color-pass-border)',
                        }}
                      >
                        <Check size={12} /> Active
                      </span>
                    ) : (
                      <button
                        onClick={() => onSelectVersion(v.id)}
                        className="btn btn-secondary"
                        style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                      >
                        Select
                      </button>
                    )}
                  </div>

                  {/* Task description */}
                  <p
                    style={{
                      fontSize: '0.85rem',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.5,
                      marginBottom: 14,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {v.task_description || 'Standard task description'}
                  </p>

                  {/* Badges strip */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: '0.72rem',
                        fontFamily: 'var(--font-mono)',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        padding: '2px 6px',
                        borderRadius: 4,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <Wrench size={12} /> {v.tool_count || v.tools?.length || 0} Tools
                    </span>

                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: '0.72rem',
                        fontFamily: 'var(--font-mono)',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        padding: '2px 6px',
                        borderRadius: 4,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <Compass size={12} /> {v.scenario_count || 0} Scenarios
                    </span>
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderTop: '1px solid var(--border-subtle)',
                    paddingTop: 12,
                  }}
                >
                  <button
                    onClick={() => setInspectVersion(v)}
                    className="btn btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '0.78rem', gap: 4 }}
                  >
                    <Eye size={13} />
                    <span>Inspect</span>
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      onClick={() => handleOpenCreate(v)}
                      className="btn btn-secondary"
                      style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                      title="Clone to new version"
                    >
                      <Copy size={13} />
                    </button>

                    <button
                      onClick={() => onRunEvaluation(v.id)}
                      className="btn btn-primary"
                      style={{ padding: '6px 12px', fontSize: '0.78rem', gap: 4 }}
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

      {/* Version Detail Modal */}
      {inspectVersion && (
        <VersionDetailModal
          isOpen={true}
          agent={agent}
          version={inspectVersion}
          isActive={selectedVersion?.id === inspectVersion.id}
          onSelectVersion={onSelectVersion}
          onClose={() => setInspectVersion(null)}
          onRunEvaluation={(vId) => {
            onRunEvaluation(vId);
            setInspectVersion(null);
          }}
          onOpenCreateModal={(base) => {
            setInspectVersion(null);
            handleOpenCreate(base);
          }}
          onOpenCompare={(vA, vB) => {
            setInspectVersion(null);
            onOpenCompare(vA, vB);
          }}
        />
      )}

      {/* Create Version Modal */}
      {isCreateOpen && (
        <CreateVersionModal
          isOpen={isCreateOpen}
          agent={agent}
          baseVersion={createBaseVersion}
          onClose={() => setIsCreateOpen(false)}
          onVersionCreated={(newV: AgentVersionModel) => {
            onVersionCreated(newV);
            setIsCreateOpen(false);
          }}
        />
      )}
    </div>
  );
};
