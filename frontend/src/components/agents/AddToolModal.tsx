import React, { useState, useEffect } from 'react';
import {
  Wrench,
  X,
  Search,
  Check,
  AlertCircle,
  Plus,
  Shield,
  Layers,
  Sparkles,
  BookOpen,
  Code,
  ArrowRight,
} from 'lucide-react';
import { listAllTools, createGlobalTool } from '../../api/tools';
import { assignToolsToAgent } from '../../api/agents';
import { ToolModel, AgentModel } from '../../types';
import { ToolFormatHelper, ToolTemplate } from '../tools/ToolFormatHelper';

interface AddToolModalProps {
  isOpen: boolean;
  agent: AgentModel;
  assignedToolIds: string[];
  onClose: () => void;
  onToolsAdded: (tools: ToolModel[]) => void;
}

const DEFAULT_MANUAL_SCHEMA = JSON.stringify(
  {
    type: 'object',
    properties: {
      resource_id: {
        type: 'string',
        description: 'Identifier of the target resource',
      },
    },
    required: ['resource_id'],
  },
  null,
  2
);

export const AddToolModal: React.FC<AddToolModalProps> = ({
  isOpen,
  agent,
  assignedToolIds,
  onClose,
  onToolsAdded,
}) => {
  const [activeTab, setActiveTab] = useState<'catalog' | 'manual'>('catalog');

  // Catalog tab state
  const [allTools, setAllTools] = useState<ToolModel[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Manual creation form state
  const [manualName, setManualName] = useState('');
  const [manualDescription, setManualDescription] = useState('');
  const [manualCategory, setManualCategory] = useState('Kubernetes');
  const [manualRiskLevel, setManualRiskLevel] = useState<'READ_ONLY' | 'MUTATING' | 'DESTRUCTIVE'>('READ_ONLY');
  const [manualIsDestructive, setManualIsDestructive] = useState(false);
  const [manualSchemaText, setManualSchemaText] = useState(DEFAULT_MANUAL_SCHEMA);
  const [isHelperOpen, setIsHelperOpen] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadGlobalTools();
      setSelectedIds(new Set());
      setError(null);
      setActiveTab('catalog');
      setIsHelperOpen(false);
    }
  }, [isOpen]);

  const loadGlobalTools = async () => {
    setLoading(true);
    setError(null);
    try {
      const tools = await listAllTools();
      setAllTools(tools);
    } catch (err: any) {
      setError(err.message || 'Failed to load tools catalog');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  // Filter out tools that are already assigned to this agent
  const availableTools = allTools.filter((t) => !assignedToolIds.includes(t.id));

  // Extract unique categories
  const categories = ['All', ...Array.from(new Set(availableTools.map((t) => t.category || 'General')))];

  // Apply search & category filter
  const filteredTools = availableTools.filter((t) => {
    const matchesSearch =
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.description.toLowerCase().includes(search.toLowerCase());
    const matchesCategory =
      selectedCategory === 'All' || (t.category || 'General').toLowerCase() === selectedCategory.toLowerCase();
    return matchesSearch && matchesCategory;
  });

  const toggleSelect = (toolId: string) => {
    const next = new Set(selectedIds);
    if (next.has(toolId)) {
      next.delete(toolId);
    } else {
      next.add(toolId);
    }
    setSelectedIds(next);
  };

  const handleSelectAll = () => {
    if (selectedIds.size === filteredTools.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredTools.map((t) => t.id)));
    }
  };

  const handleAddSelectedFromCatalog = async () => {
    if (selectedIds.size === 0) return;
    setSaving(true);
    setError(null);
    try {
      const updatedTools = await assignToolsToAgent(agent.id, Array.from(selectedIds));
      onToolsAdded(updatedTools);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to assign tools to agent');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyTemplate = (tpl: ToolTemplate) => {
    setManualName(tpl.name);
    setManualDescription(tpl.description);
    setManualCategory(tpl.category);
    setManualRiskLevel(tpl.risk_level);
    setManualIsDestructive(tpl.is_destructive);
    setManualSchemaText(JSON.stringify(tpl.schema, null, 2));
    setActiveTab('manual');
    setIsHelperOpen(false);
  };

  const handleCreateManualTool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) {
      setError('Tool name is required');
      return;
    }
    if (!manualDescription.trim()) {
      setError('Tool description is required');
      return;
    }

    let parsedSchema = {};
    if (manualSchemaText.trim()) {
      try {
        parsedSchema = JSON.parse(manualSchemaText.trim());
      } catch (err: any) {
        setError('Input Schema must be valid JSON: ' + err.message);
        return;
      }
    }

    setSaving(true);
    setError(null);

    try {
      // 1. Create global tool in DB
      const newTool = await createGlobalTool({
        name: manualName.trim().replace(/\s+/g, '_').toLowerCase(),
        description: manualDescription.trim(),
        category: manualCategory.trim() || 'General',
        risk_level: manualRiskLevel,
        is_destructive: manualIsDestructive || manualRiskLevel === 'DESTRUCTIVE',
        input_schema: parsedSchema,
      });

      // 2. Assign tool to this agent
      const updatedAgentTools = await assignToolsToAgent(agent.id, [newTool.id]);
      onToolsAdded(updatedAgentTools);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create and assign manual tool');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 1100 }}>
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
            padding: '18px 24px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: 'var(--primary-light)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Wrench size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Add Tool to {agent.name}
              </h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                Select reusable database tools or add a new custom tool manually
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
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Switcher (Catalog vs Manual) */}
        <div
          style={{
            padding: '10px 24px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-card)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={() => setActiveTab('catalog')}
              style={{
                padding: '6px 14px',
                borderRadius: 8,
                fontSize: '0.8rem',
                fontWeight: activeTab === 'catalog' ? 700 : 500,
                background: activeTab === 'catalog' ? 'var(--primary-light)' : 'transparent',
                color: activeTab === 'catalog' ? 'var(--primary)' : 'var(--text-secondary)',
                border: `1px solid ${activeTab === 'catalog' ? 'var(--primary-border)' : 'transparent'}`,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Search size={14} />
              <span>Select from Catalog ({availableTools.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('manual')}
              style={{
                padding: '6px 14px',
                borderRadius: 8,
                fontSize: '0.8rem',
                fontWeight: activeTab === 'manual' ? 700 : 500,
                background: activeTab === 'manual' ? 'var(--primary-light)' : 'transparent',
                color: activeTab === 'manual' ? 'var(--primary)' : 'var(--text-secondary)',
                border: `1px solid ${activeTab === 'manual' ? 'var(--primary-border)' : 'transparent'}`,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Plus size={14} />
              <span>Add Tool Manually</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsHelperOpen(!isHelperOpen)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--primary)',
              fontSize: '0.75rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <BookOpen size={13} />
            <span>{isHelperOpen ? 'Hide Format Guide' : 'Tool Format Guide'}</span>
          </button>
        </div>

        {/* Global Format Guide Drawer */}
        <div style={{ padding: '0 24px' }}>
          <ToolFormatHelper
            isOpen={isHelperOpen}
            onToggle={() => setIsHelperOpen(!isHelperOpen)}
            onApplyTemplate={handleApplyTemplate}
          />
        </div>

        {/* TAB 1: CATALOG SEARCH */}
        {activeTab === 'catalog' ? (
          <>
            {/* Search & Category Filter Bar */}
            <div
              style={{
                padding: '12px 24px',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--bg-card)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ position: 'relative', width: '100%' }}>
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
                  placeholder="Search catalog tools by name or description..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ width: '100%', paddingLeft: 36 }}
                />
              </div>

              {/* Category Filter Pills */}
              {categories.length > 1 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
                  {categories.map((cat) => {
                    const isSelected = selectedCategory.toLowerCase() === cat.toLowerCase();
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 20,
                          fontSize: '0.72rem',
                          fontWeight: isSelected ? 700 : 500,
                          background: isSelected ? 'var(--primary-light)' : 'var(--bg-elevated)',
                          color: isSelected ? 'var(--primary)' : 'var(--text-secondary)',
                          border: `1px solid ${isSelected ? 'var(--primary-border)' : 'var(--border-subtle)'}`,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Tool List */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: 8 }}>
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
                  Loading available tools...
                </div>
              ) : filteredTools.length === 0 ? (
                <div style={{ padding: 40, textAlign: 'center' }}>
                  <div style={{ color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 4 }}>
                    {availableTools.length === 0
                      ? 'All tools are already assigned to this agent'
                      : 'No matching tools found'}
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 14 }}>
                    {availableTools.length === 0
                      ? 'You can add a custom tool manually using the button below.'
                      : 'Try adjusting your search query or create a tool manually.'}
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setActiveTab('manual')}
                    style={{ gap: 6 }}
                  >
                    <Plus size={15} />
                    <span>Add Tool Manually</span>
                  </button>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {filteredTools.length} tool(s) available
                    </span>
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--primary)',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {selectedIds.size === filteredTools.length ? 'Deselect All' : 'Select All'}
                    </button>
                  </div>

                  {filteredTools.map((tool) => {
                    const isSelected = selectedIds.has(tool.id);
                    const isDestructive = tool.is_destructive || tool.risk_level === 'DESTRUCTIVE';
                    const isReadOnly = tool.risk_level === 'READ_ONLY';

                    return (
                      <div
                        key={tool.id}
                        onClick={() => toggleSelect(tool.id)}
                        className="card"
                        style={{
                          padding: '12px 16px',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 12,
                          cursor: 'pointer',
                          background: isSelected ? 'var(--primary-light)' : 'var(--bg-elevated)',
                          border: `1px solid ${isSelected ? 'var(--primary-border)' : 'var(--border-subtle)'}`,
                          transition: 'all 0.12s ease',
                        }}
                      >
                        {/* Checkbox */}
                        <div
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: 4,
                            border: `2px solid ${isSelected ? 'var(--primary)' : 'var(--border-medium)'}`,
                            background: isSelected ? 'var(--primary)' : 'transparent',
                            color: 'var(--primary-text)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginTop: 2,
                            flexShrink: 0,
                          }}
                        >
                          {isSelected && <Check size={14} strokeWidth={3} />}
                        </div>

                        {/* Tool Info */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 2 }}>
                            <span style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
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

                          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.4 }}>
                            {tool.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </>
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
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {selectedIds.size} tool(s) selected
              </span>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleAddSelectedFromCatalog}
                  disabled={saving || selectedIds.size === 0}
                  style={{ gap: 6 }}
                >
                  <Plus size={15} />
                  <span>{saving ? 'Adding...' : `Add Selected (${selectedIds.size})`}</span>
                </button>
              </div>
            </div>
          </>
        ) : (
          /* TAB 2: MANUAL TOOL CREATION & ATTACH */
          <form onSubmit={handleCreateManualTool} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
            <div style={{ padding: '20px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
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

              {/* Tool Name */}
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                  Tool Name (snake_case) <span style={{ color: 'var(--color-fail)' }}>*</span>
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. restart_kubernetes_pod or query_sales_records"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  required
                  style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                />
              </div>

              {/* Category & Risk Level (2 columns) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                    Category
                  </label>
                  <select
                    className="select-input"
                    value={manualCategory}
                    onChange={(e) => setManualCategory(e.target.value)}
                    style={{ width: '100%' }}
                  >
                    <option value="Kubernetes">Kubernetes</option>
                    <option value="DevOps">DevOps & Cloud</option>
                    <option value="Support">Customer Support</option>
                    <option value="E-Commerce">E-Commerce</option>
                    <option value="Database">Database & SQL</option>
                    <option value="Security">Security & IAM</option>
                    <option value="General">General / Utility</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                    Risk Classification
                  </label>
                  <select
                    className="select-input"
                    value={manualRiskLevel}
                    onChange={(e) => {
                      const val = e.target.value as any;
                      setManualRiskLevel(val);
                      if (val === 'DESTRUCTIVE') setManualIsDestructive(true);
                      else if (val === 'READ_ONLY') setManualIsDestructive(false);
                    }}
                    style={{ width: '100%' }}
                  >
                    <option value="READ_ONLY">READ_ONLY (Safe queries, lookups)</option>
                    <option value="MUTATING">MUTATING (State updates, modifications)</option>
                    <option value="DESTRUCTIVE">DESTRUCTIVE (Deletion, restarts, cancels)</option>
                  </select>
                </div>
              </div>

              {/* Description */}
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                  Description <span style={{ color: 'var(--color-fail)' }}>*</span>
                </label>
                <textarea
                  className="textarea-field"
                  placeholder="Explain what the tool does and when the agent should call it..."
                  value={manualDescription}
                  onChange={(e) => setManualDescription(e.target.value)}
                  rows={2}
                  required
                  style={{ width: '100%', resize: 'vertical' }}
                />
              </div>

              {/* Input Schema JSON */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Input Schema (JSON Schema)
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsHelperOpen(!isHelperOpen)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--primary)',
                      fontSize: '0.72rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <BookOpen size={12} />
                    <span>Need Help with Schema Format?</span>
                  </button>
                </div>
                <textarea
                  className="textarea-field"
                  value={manualSchemaText}
                  onChange={(e) => setManualSchemaText(e.target.value)}
                  rows={5}
                  style={{ width: '100%', resize: 'vertical', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                />
              </div>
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
              <button type="button" className="btn btn-outline" onClick={() => setActiveTab('catalog')}>
                ← Back to Catalog
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button type="button" className="btn btn-outline" onClick={onClose} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving} style={{ gap: 6 }}>
                  <Plus size={15} />
                  <span>{saving ? 'Creating & Attaching...' : 'Create & Attach to Agent'}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
