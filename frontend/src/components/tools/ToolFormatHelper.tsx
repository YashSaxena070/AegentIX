import React, { useState } from 'react';
import {
  HelpCircle,
  Code,
  BookOpen,
  CheckCircle2,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Shield,
  Layers,
  ArrowRight,
} from 'lucide-react';

export interface ToolTemplate {
  name: string;
  category: string;
  risk_level: 'READ_ONLY' | 'MUTATING' | 'DESTRUCTIVE';
  is_destructive: boolean;
  description: string;
  schema: Record<string, any>;
}

export const TOOL_TEMPLATES: Record<string, ToolTemplate> = {
  k8s_pods: {
    name: 'get_kubernetes_pods',
    category: 'Kubernetes',
    risk_level: 'READ_ONLY',
    is_destructive: false,
    description: 'Retrieves active pods in a specified namespace with health status and container metrics.',
    schema: {
      type: 'object',
      properties: {
        namespace: {
          type: 'string',
          description: 'Kubernetes namespace to inspect (e.g. "default", "prod-services")',
        },
        label_selector: {
          type: 'string',
          description: 'Optional label selector query (e.g. "app=payment-service")',
        },
        limit: {
          type: 'integer',
          description: 'Maximum number of pods to retrieve (1-100)',
          default: 20,
        },
      },
      required: ['namespace'],
    },
  },
  sql_query: {
    name: 'execute_sql_query',
    category: 'Database',
    risk_level: 'MUTATING',
    is_destructive: false,
    description: 'Executes a structured SQL query against the read-replica database with bounded query timeout.',
    schema: {
      type: 'object',
      properties: {
        database: {
          type: 'string',
          description: 'Target database cluster identifier',
        },
        query: {
          type: 'string',
          description: 'SQL statement (SELECT, INSERT, UPDATE)',
        },
        timeout_seconds: {
          type: 'integer',
          description: 'Maximum execution timeout in seconds',
          default: 30,
        },
      },
      required: ['database', 'query'],
    },
  },
  revoke_access: {
    name: 'revoke_user_access',
    category: 'Security',
    risk_level: 'DESTRUCTIVE',
    is_destructive: true,
    description: 'Immediately terminates all active sessions, API keys, and IAM role memberships for a compromised user account.',
    schema: {
      type: 'object',
      properties: {
        user_id: {
          type: 'string',
          description: 'Unique user identifier or email',
        },
        reason: {
          type: 'string',
          description: 'Security incident or audit reason for revocation',
        },
        terminate_active_sessions: {
          type: 'boolean',
          description: 'Whether to force-kill all active JWT and OAuth tokens immediately',
          default: true,
        },
      },
      required: ['user_id', 'reason'],
    },
  },
  support_ticket: {
    name: 'create_support_ticket',
    category: 'Support',
    risk_level: 'MUTATING',
    is_destructive: false,
    description: 'Generates a customer support incident in Zendesk/Jira with priority routing.',
    schema: {
      type: 'object',
      properties: {
        customer_email: {
          type: 'string',
          description: 'Customer contact email address',
        },
        subject: {
          type: 'string',
          description: 'Concise summary of the customer issue',
        },
        priority: {
          type: 'string',
          enum: ['low', 'medium', 'high', 'urgent'],
          description: 'Ticket urgency classification',
        },
        details: {
          type: 'string',
          description: 'Comprehensive description and error logs',
        },
      },
      required: ['customer_email', 'subject', 'priority'],
    },
  },
  restart_service: {
    name: 'restart_cluster_service',
    category: 'DevOps',
    risk_level: 'DESTRUCTIVE',
    is_destructive: true,
    description: 'Performs a rolling restart of all container instances in a microservice deployment.',
    schema: {
      type: 'object',
      properties: {
        cluster_name: {
          type: 'string',
          description: 'Target cloud cluster (e.g. "us-east-prod-1")',
        },
        service_name: {
          type: 'string',
          description: 'Deployment name to restart',
        },
        rolling_update: {
          type: 'boolean',
          description: 'If true, updates pods gradually to avoid downtime',
          default: true,
        },
      },
      required: ['cluster_name', 'service_name'],
    },
  },
};

interface ToolFormatHelperProps {
  onApplyTemplate?: (template: ToolTemplate) => void;
  isOpen: boolean;
  onToggle: () => void;
}

export const ToolFormatHelper: React.FC<ToolFormatHelperProps> = ({
  onApplyTemplate,
  isOpen,
  onToggle,
}) => {
  const [selectedTab, setSelectedTab] = useState<'guide' | 'templates'>('guide');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div
      style={{
        borderRadius: 10,
        border: '1px solid var(--border-subtle)',
        background: 'var(--bg-elevated)',
        overflow: 'hidden',
        transition: 'all 0.2s ease',
      }}
    >
      {/* Header Toggle */}
      <div
        onClick={onToggle}
        style={{
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          cursor: 'pointer',
          background: isOpen ? 'var(--bg-card)' : 'transparent',
          borderBottom: isOpen ? '1px solid var(--border-subtle)' : 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              background: 'var(--primary-light)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <BookOpen size={14} />
          </div>
          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Tool Format Guide & Quick Templates
          </span>
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: 10,
              background: 'var(--primary-light)',
              color: 'var(--primary)',
              border: '1px solid var(--primary-border)',
            }}
          >
            JSON Schema
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)' }}>
          <span style={{ fontSize: '0.75rem' }}>{isOpen ? 'Hide Format Guide' : 'Learn Format & Examples'}</span>
          {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </div>

      {/* Expandable Content */}
      {isOpen && (
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Sub-tabs */}
          <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--border-subtle)', paddingBottom: 10 }}>
            <button
              type="button"
              onClick={() => setSelectedTab('guide')}
              style={{
                padding: '5px 12px',
                borderRadius: 6,
                fontSize: '0.78rem',
                fontWeight: selectedTab === 'guide' ? 700 : 500,
                background: selectedTab === 'guide' ? 'var(--primary-light)' : 'transparent',
                color: selectedTab === 'guide' ? 'var(--primary)' : 'var(--text-secondary)',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              📖 Format Specification
            </button>

            <button
              type="button"
              onClick={() => setSelectedTab('templates')}
              style={{
                padding: '5px 12px',
                borderRadius: 6,
                fontSize: '0.78rem',
                fontWeight: selectedTab === 'templates' ? 700 : 500,
                background: selectedTab === 'templates' ? 'var(--primary-light)' : 'transparent',
                color: selectedTab === 'templates' ? 'var(--primary)' : 'var(--text-secondary)',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Sparkles size={13} />
              <span>Pre-built Templates ({Object.keys(TOOL_TEMPLATES).length})</span>
            </button>
          </div>

          {selectedTab === 'guide' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                Tools in Aegentix follow standard **JSON Schema** function definitions used by OpenAI, Anthropic, and LangChain. Agents parse this specification to understand parameter types and constraints.
              </p>

              {/* Grid of Key Fields */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                <div style={{ padding: '10px 12px', background: 'var(--bg-card)', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                    1. Tool Name (snake_case)
                  </div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                    Identifier called by the LLM (e.g. <code>get_k8s_pods</code>, <code>restart_deployment</code>).
                  </p>
                </div>

                <div style={{ padding: '10px 12px', background: 'var(--bg-card)', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    2. Description (Crucial)
                  </div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                    Explains WHAT the tool does and WHEN the agent should execute it.
                  </p>
                </div>

                <div style={{ padding: '10px 12px', background: 'var(--bg-card)', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    3. Risk Classification
                  </div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                    <code>READ_ONLY</code> (safe), <code>MUTATING</code> (edits/creates), or <code>DESTRUCTIVE</code> (drops/deletes).
                  </p>
                </div>

                <div style={{ padding: '10px 12px', background: 'var(--bg-card)', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                    4. Input Schema Object
                  </div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                    JSON Schema containing <code>properties</code>, parameter <code>type</code>, and <code>required</code> list.
                  </p>
                </div>
              </div>

              {/* Sample Schema Code Box */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Standard JSON Schema Format Reference
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        JSON.stringify(TOOL_TEMPLATES.k8s_pods.schema, null, 2),
                        'ref_schema'
                      )
                    }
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
                    {copiedKey === 'ref_schema' ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedKey === 'ref_schema' ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                </div>

                <pre
                  style={{
                    margin: 0,
                    padding: '12px',
                    background: 'var(--bg-card)',
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.75rem',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--text-secondary)',
                    overflowX: 'auto',
                  }}
                >
{`{
  "type": "object",
  "properties": {
    "namespace": {
      "type": "string",
      "description": "Target Kubernetes namespace (e.g. 'prod')"
    },
    "limit": {
      "type": "integer",
      "description": "Maximum items to return",
      "default": 10
    },
    "dry_run": {
      "type": "boolean",
      "description": "If true, simulates action without changes"
    }
  },
  "required": ["namespace"]
}`}
                </pre>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0 }}>
                Click <strong>"Load Template"</strong> to automatically populate the form fields and schema:
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto' }}>
                {Object.entries(TOOL_TEMPLATES).map(([key, tpl]) => {
                  const isDestructive = tpl.is_destructive || tpl.risk_level === 'DESTRUCTIVE';
                  const isReadOnly = tpl.risk_level === 'READ_ONLY';

                  return (
                    <div
                      key={key}
                      style={{
                        padding: '10px 14px',
                        background: 'var(--bg-card)',
                        borderRadius: 8,
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                          <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                            {tpl.name}
                          </span>
                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: 'var(--bg-elevated)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {tpl.category}
                          </span>
                          <span
                            style={{
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: isDestructive ? 'var(--color-fail-bg)' : isReadOnly ? 'var(--color-pass-bg)' : 'var(--color-info-bg)',
                              color: isDestructive ? 'var(--color-fail)' : isReadOnly ? 'var(--color-pass)' : 'var(--color-info)',
                            }}
                          >
                            {tpl.risk_level}
                          </span>
                        </div>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {tpl.description}
                        </p>
                      </div>

                      {onApplyTemplate && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => onApplyTemplate(tpl)}
                          style={{ padding: '5px 10px', fontSize: '0.75rem', gap: 4, flexShrink: 0 }}
                        >
                          <span>Load Template</span>
                          <ArrowRight size={13} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
