import React, { useState } from 'react';
import { Wrench, X, Plus, AlertCircle, Check, Code, BookOpen } from 'lucide-react';
import { createGlobalTool } from '../../api/tools';
import { ToolModel } from '../../types';
import { ToolFormatHelper, ToolTemplate } from './ToolFormatHelper';

interface CreateToolModalProps {
  isOpen: boolean;
  onClose: () => void;
  onToolCreated: (tool: ToolModel) => void;
}

const DEFAULT_SCHEMA_TEMPLATE = JSON.stringify(
  {
    type: 'object',
    properties: {
      resource_name: {
        type: 'string',
        description: 'Target resource identifier or name',
      },
    },
    required: ['resource_name'],
  },
  null,
  2
);

export const CreateToolModal: React.FC<CreateToolModalProps> = ({
  isOpen,
  onClose,
  onToolCreated,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Kubernetes');
  const [riskLevel, setRiskLevel] = useState<'READ_ONLY' | 'MUTATING' | 'DESTRUCTIVE'>('READ_ONLY');
  const [isDestructive, setIsDestructive] = useState(false);
  const [schemaText, setSchemaText] = useState(DEFAULT_SCHEMA_TEMPLATE);
  const [isHelperOpen, setIsHelperOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleRiskChange = (val: 'READ_ONLY' | 'MUTATING' | 'DESTRUCTIVE') => {
    setRiskLevel(val);
    if (val === 'DESTRUCTIVE') {
      setIsDestructive(true);
    } else if (val === 'READ_ONLY') {
      setIsDestructive(false);
    }
  };

  const handleApplyTemplate = (tpl: ToolTemplate) => {
    setName(tpl.name);
    setDescription(tpl.description);
    setCategory(tpl.category);
    setRiskLevel(tpl.risk_level);
    setIsDestructive(tpl.is_destructive);
    setSchemaText(JSON.stringify(tpl.schema, null, 2));
    setIsHelperOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Tool name is required');
      return;
    }
    if (!description.trim()) {
      setError('Tool description is required');
      return;
    }

    let parsedSchema = {};
    if (schemaText.trim()) {
      try {
        parsedSchema = JSON.parse(schemaText.trim());
      } catch (err: any) {
        setError('Input Schema must be valid JSON: ' + err.message);
        return;
      }
    }

    setLoading(true);
    setError(null);

    try {
      const tool = await createGlobalTool({
        name: name.trim().replace(/\s+/g, '_').toLowerCase(),
        description: description.trim(),
        category: category.trim() || 'General',
        risk_level: riskLevel,
        is_destructive: isDestructive || riskLevel === 'DESTRUCTIVE',
        input_schema: parsedSchema,
      });
      onToolCreated(tool);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create tool');
    } finally {
      setLoading(false);
    }
  };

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
                width: 38,
                height: 38,
                borderRadius: 8,
                background: 'var(--primary-light)',
                color: 'var(--primary)',
                border: '1px solid var(--primary-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Wrench size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Create Reusable Tool
              </h2>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                Register a new tool in the catalog to attach across multiple agents
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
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
              <span>{isHelperOpen ? 'Hide Format Guide' : 'Format Guide'}</span>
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
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Global Format Guide Drawer */}
        <div style={{ padding: '0 24px' }}>
          <ToolFormatHelper
            isOpen={isHelperOpen}
            onToggle={() => setIsHelperOpen(!isHelperOpen)}
            onApplyTemplate={handleApplyTemplate}
          />
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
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
                placeholder="e.g. get_kubernetes_pods or restart_service"
                value={name}
                onChange={(e) => setName(e.target.value)}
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
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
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
                  value={riskLevel}
                  onChange={(e) => handleRiskChange(e.target.value as any)}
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
                placeholder="Describe what the tool does and when the agent should call it..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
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
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  Parameters format required by the agent
                </span>
              </div>
              <textarea
                className="textarea-field"
                value={schemaText}
                onChange={(e) => setSchemaText(e.target.value)}
                rows={5}
                style={{ width: '100%', resize: 'vertical', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
              />
            </div>
          </div>

          {/* Footer */}
          <div
            style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--bg-elevated)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 12,
            }}
          >
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading} style={{ gap: 6 }}>
              <Plus size={15} />
              <span>{loading ? 'Creating...' : 'Create Tool'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
