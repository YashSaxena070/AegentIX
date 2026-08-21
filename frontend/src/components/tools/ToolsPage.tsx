import React, { useState, useEffect } from 'react';
import {
  Wrench,
  Plus,
  Search,
  Trash2,
  AlertCircle,
  Code,
  ChevronDown,
  ChevronUp,
  Shield,
  ShieldAlert,
  Bot,
  RefreshCw,
} from 'lucide-react';
import { listAllTools, deleteGlobalTool } from '../../api/tools';
import { ToolModel } from '../../types';
import { CreateToolModal } from './CreateToolModal';

export const ToolsPage: React.FC = () => {
  const [tools, setTools] = useState<ToolModel[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedRisk, setSelectedRisk] = useState('All');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [expandedSchemas, setExpandedSchemas] = useState<Set<string>>(new Set());
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    loadTools();
  }, []);

  const loadTools = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listAllTools();
      setTools(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load tools from database');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteTool = async (toolId: string, toolName: string) => {
    if (!window.confirm(`Are you sure you want to delete the tool '${toolName}'? This will unassign it from all agents.`)) {
      return;
    }
    setDeletingId(toolId);
    try {
      await deleteGlobalTool(toolId);
      setTools(tools.filter((t) => t.id !== toolId));
    } catch (err: any) {
      alert('Failed to delete tool: ' + (err.message || 'Unknown error'));
    } finally {
      setDeletingId(null);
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

  // Categories list
  const categories = ['All', ...Array.from(new Set(tools.map((t) => t.category || 'General')))];

  // Filtered tools
  const filteredTools = tools.filter((t) => {
    const matchesSearch =
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.description.toLowerCase().includes(search.toLowerCase());
    const matchesCategory =
      selectedCategory === 'All' || (t.category || 'General').toLowerCase() === selectedCategory.toLowerCase();
    const risk = (t.risk_level || (t.is_destructive ? 'DESTRUCTIVE' : 'READ_ONLY')).toUpperCase();
    const matchesRisk = selectedRisk === 'All' || risk === selectedRisk;
    return matchesSearch && matchesCategory && matchesRisk;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Top Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em', margin: 0 }}>
            Tools Catalog ({tools.length})
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
            Reusable tools and functions across Kubernetes, cloud infrastructure, customer support, and databases.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="btn btn-outline" onClick={loadTools} disabled={loading} title="Refresh tools">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>

          <button className="btn btn-primary" onClick={() => setIsCreateOpen(true)} style={{ gap: 6 }}>
            <Plus size={16} />
            <span>Create Tool</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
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
            placeholder="Search tools by name or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: '100%', paddingLeft: 36 }}
          />
        </div>

        {/* Risk Level Filter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            Risk:
          </span>
          <select
            className="select-input"
            value={selectedRisk}
            onChange={(e) => setSelectedRisk(e.target.value)}
            style={{ fontSize: '0.78rem', padding: '6px 10px' }}
          >
            <option value="All">All Risk Levels</option>
            <option value="READ_ONLY">Read-Only</option>
            <option value="MUTATING">Mutating</option>
            <option value="DESTRUCTIVE">Destructive</option>
          </select>
        </div>
      </div>

      {/* Category Pills */}
      {categories.length > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
          {categories.map((cat) => {
            const isSelected = selectedCategory.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                style={{
                  padding: '5px 12px',
                  borderRadius: 20,
                  fontSize: '0.75rem',
                  fontWeight: isSelected ? 700 : 500,
                  background: isSelected ? 'var(--primary-light)' : 'var(--bg-elevated)',
                  color: isSelected ? 'var(--primary)' : 'var(--text-secondary)',
                  border: `1px solid ${isSelected ? 'var(--primary-border)' : 'var(--border-subtle)'}`,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.12s ease',
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>
      )}

      {/* Tools Grid */}
      {error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 16px',
            background: 'var(--color-fail-bg)',
            border: '1px solid var(--color-fail-border)',
            borderRadius: 8,
            color: 'var(--color-fail)',
          }}
        >
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-muted)' }}>
          Loading tools catalog from database...
        </div>
      ) : filteredTools.length === 0 ? (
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
            <Wrench size={28} />
          </div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
            No tools found
          </h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', maxWidth: 400, marginBottom: 18 }}>
            {search || selectedCategory !== 'All' || selectedRisk !== 'All'
              ? 'No tools matched your current filters.'
              : 'Create your first reusable tool to attach to agents.'}
          </p>
          <button className="btn btn-primary" onClick={() => setIsCreateOpen(true)} style={{ gap: 6 }}>
            <Plus size={16} />
            <span>Create Tool</span>
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: 18 }}>
          {filteredTools.map((tool) => {
            const isDestructive = tool.is_destructive || tool.risk_level === 'DESTRUCTIVE';
            const isReadOnly = tool.risk_level === 'READ_ONLY';
            const isSchemaOpen = expandedSchemas.has(tool.id);
            const isDeleting = deletingId === tool.id;

            return (
              <div
                key={tool.id}
                className="card"
                style={{
                  padding: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 14,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  {/* Top Badges & Delete */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 4,
                          background: 'var(--bg-elevated)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {tool.category || 'General'}
                      </span>

                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '2px 8px',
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

                    <button
                      onClick={() => handleDeleteTool(tool.id, tool.name)}
                      disabled={isDeleting}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: 4,
                        borderRadius: 4,
                        display: 'flex',
                        alignItems: 'center',
                      }}
                      title="Delete tool from database"
                    >
                      <Trash2 size={15} color="var(--color-fail)" />
                    </button>
                  </div>

                  {/* Tool Name */}
                  <h3
                    style={{
                      fontSize: '1.05rem',
                      fontWeight: 800,
                      color: 'var(--text-primary)',
                      fontFamily: 'var(--font-mono)',
                      margin: '0 0 6px 0',
                    }}
                  >
                    {tool.name}
                  </h3>

                  {/* Description */}
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
                    {tool.description}
                  </p>
                </div>

                {/* Schema & Agent Usage */}
                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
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
                      <span>{isSchemaOpen ? 'Hide Parameters' : 'View Parameters'}</span>
                      {isSchemaOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      <Bot size={13} />
                      <span>Used by {tool.assigned_agent_count || 0} agent(s)</span>
                    </div>
                  </div>

                  {isSchemaOpen && (
                    <pre
                      style={{
                        margin: 0,
                        padding: '10px 12px',
                        background: 'var(--bg-elevated)',
                        borderRadius: 6,
                        border: '1px solid var(--border-subtle)',
                        fontSize: '0.75rem',
                        fontFamily: 'var(--font-mono)',
                        color: 'var(--text-secondary)',
                        overflowX: 'auto',
                        maxHeight: 140,
                      }}
                    >
                      {JSON.stringify(tool.input_schema || {}, null, 2)}
                    </pre>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Tool Modal */}
      <CreateToolModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onToolCreated={(newTool) => {
          setTools([newTool, ...tools]);
        }}
      />
    </div>
  );
};
