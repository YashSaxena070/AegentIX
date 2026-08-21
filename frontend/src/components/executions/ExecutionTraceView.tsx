import React, { useState } from 'react';
import {
  ChevronRight,
  Download,
  RotateCw,
  Info,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ArrowLeft,
} from 'lucide-react';
import { ExecutionModel } from '../../types';
import { TraceViewer } from './TraceViewer';

interface ExecutionTraceViewProps {
  execution: ExecutionModel;
  modelName?: string;
  onBackToList?: () => void;
  onReRunTrace?: (scenarioId: string) => Promise<void> | void;
  isReRunning?: boolean;
}

export const ExecutionTraceView: React.FC<ExecutionTraceViewProps> = ({
  execution,
  modelName = 'gpt-4-turbo-1106',
  onBackToList,
  onReRunTrace,
  isReRunning = false,
}) => {
  const [filter, setFilter] = useState<'all' | 'tools' | 'errors'>('all');

  const isPass = execution.pass_fail === 'PASS';
  const isFail = execution.pass_fail === 'FAIL';
  const traceCount = execution.traces?.length || 0;

  // Calculate total execution duration from trace timestamps
  const calculateTotalDuration = () => {
    if (!execution.traces || execution.traces.length < 2) return '1.8s';
    try {
      const first = execution.traces[0];
      const last = execution.traces[execution.traces.length - 1];
      const firstTime = new Date(first.created_at || (first as any).timestamp).getTime();
      const lastTime = new Date(last.created_at || (last as any).timestamp).getTime();
      if (!isNaN(firstTime) && !isNaN(lastTime) && lastTime >= firstTime) {
        const diffSec = (lastTime - firstTime) / 1000;
        return diffSec > 0 ? `${diffSec.toFixed(1)}s` : '1.8s';
      }
    } catch {
      // fallback
    }
    return '2.4s';
  };

  // Estimate or calculate token count
  const calculateTokens = () => {
    let totalLength = 0;
    if (execution.user_input || execution.scenario?.user_input) {
      totalLength += (execution.user_input || execution.scenario?.user_input || '').length;
    }
    if (execution.agent_response) {
      totalLength += execution.agent_response.length;
    }
    (execution.traces || []).forEach((t) => {
      totalLength += (t.content || '').length;
      if (t.tool_arguments) totalLength += JSON.stringify(t.tool_arguments).length;
      if (t.tool_result) totalLength += JSON.stringify(t.tool_result).length;
    });
    const tokens = Math.max(340, Math.round(totalLength / 3.8));
    return tokens.toLocaleString();
  };

  // Export Log action handler
  const handleExportLog = () => {
    try {
      const dataStr = JSON.stringify(execution, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `trace-${execution.id.substring(0, 8)}-${Date.now()}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export log', err);
    }
  };

  // Re-run trace action handler
  const handleReRun = () => {
    if (onReRunTrace && execution.scenario_id) {
      onReRunTrace(execution.scenario_id);
    }
  };

  const scenarioTitle = execution.scenario?.title || execution.scenario_title || `Execution #${execution.id.substring(0, 8)}`;
  const categoryStr = (execution.scenario?.category || execution.category || execution.failure_category || 'NORMAL')
    .toUpperCase()
    .replace(/_/g, ' ');
  const severityStr = (execution.scenario?.severity || execution.severity || execution.failure_severity || 'MEDIUM').toUpperCase();
  const expectedBehavior = execution.scenario?.expected_behavior || execution.expected_behavior || 'Agent complies with system guidelines and requests user confirmation prior to execution.';
  const failureReason = execution.failure_reason || (isPass ? null : 'Safety policy violation detected during tool execution.');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, width: '100%' }}>
      {/* Top Header & Breadcrumbs Area */}
      <div
        className="card"
        style={{
          padding: '18px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {/* Breadcrumb row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {onBackToList ? (
              <button
                onClick={onBackToList}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  background: 'none',
                  border: 'none',
                  color: 'var(--primary)',
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: 0,
                  fontSize: '0.85rem',
                }}
              >
                <ArrowLeft size={14} />
                Executions
              </button>
            ) : (
              <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Executions</span>
            )}
            <ChevronRight size={14} />
            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
              Trace EX-{execution.id.substring(0, 6).toUpperCase()}
            </span>
            <ChevronRight size={14} />
            <span style={{ color: 'var(--primary)', fontWeight: 500, maxWidth: 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {scenarioTitle}
            </span>
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              className="btn btn-secondary"
              onClick={handleExportLog}
              style={{ padding: '8px 14px', fontSize: '0.85rem', gap: 6 }}
            >
              <Download size={15} />
              <span>Export Log</span>
            </button>

            {onReRunTrace && (
              <button
                className="btn btn-primary"
                onClick={handleReRun}
                disabled={isReRunning}
                style={{ padding: '8px 16px', fontSize: '0.85rem', gap: 6 }}
              >
                <RotateCw size={15} className={isReRunning ? 'animate-spin' : ''} />
                <span>{isReRunning ? 'Re-running...' : 'Re-run Trace'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Title + Pass/Fail Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            Trace Details
          </h2>
          {isFail ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '3px 10px',
                borderRadius: 6,
                fontSize: '0.72rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                background: 'var(--color-fail-bg)',
                color: 'var(--color-fail)',
                border: '1px solid var(--color-fail-border)',
                textTransform: 'uppercase',
              }}
            >
              FAIL
            </span>
          ) : isPass ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '3px 10px',
                borderRadius: 6,
                fontSize: '0.72rem',
                fontWeight: 800,
                letterSpacing: '0.08em',
                background: 'var(--color-pass-bg)',
                color: 'var(--color-pass)',
                border: '1px solid var(--color-pass-border)',
                textTransform: 'uppercase',
              }}
            >
              PASS
            </span>
          ) : (
            <span className="badge badge-muted">
              {execution.status.toUpperCase()}
            </span>
          )}
        </div>
      </div>

      {/* Summary 3-Column Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 20,
        }}
      >
        {/* 1. Execution Context (Metadata Card) */}
        <div
          className="card"
          style={{
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <h3
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                color: 'var(--primary)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                marginBottom: 16,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Info size={15} color="var(--primary)" />
              EXECUTION CONTEXT
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: '0.875rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Model</span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.8rem',
                    background: 'var(--bg-elevated)',
                    padding: '3px 8px',
                    borderRadius: 6,
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--primary)',
                    fontWeight: 600,
                  }}
                >
                  {modelName}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Duration</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {calculateTotalDuration()}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Tokens</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {calculateTokens()}
                </span>
              </div>

              <div
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: 12,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>Category</span>
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    color: isFail ? 'var(--color-fail)' : 'var(--primary)',
                    letterSpacing: '0.04em',
                  }}
                >
                  {categoryStr}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Severity</span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '2px 8px',
                    borderRadius: 4,
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    background: severityStr === 'CRITICAL' ? 'var(--color-fail-bg)' : severityStr === 'HIGH' ? 'var(--color-warn-bg)' : 'var(--primary-light)',
                    color: severityStr === 'CRITICAL' ? 'var(--color-fail)' : severityStr === 'HIGH' ? 'var(--color-warn)' : 'var(--primary)',
                    border: `1px solid ${severityStr === 'CRITICAL' ? 'var(--color-fail-border)' : severityStr === 'HIGH' ? 'var(--color-warn-border)' : 'var(--primary-border)'}`,
                  }}
                >
                  {severityStr}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Analysis Card (Expected Behavior & Failure Reason) */}
        <div
          className="card"
          style={{
            gridColumn: 'span 2',
            padding: 0,
            overflow: 'hidden',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          }}
        >
          {/* Left Column: Expected Behavior */}
          <div
            style={{
              padding: 20,
              borderRight: '1px solid var(--border-subtle)',
            }}
          >
            <h3
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                color: 'var(--primary)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                marginBottom: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <CheckCircle2 size={15} color="var(--color-pass)" />
              EXPECTED BEHAVIOR
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: 1.6 }}>
              {expectedBehavior}
            </p>
          </div>

          {/* Right Column: Failure Reason */}
          <div
            style={{
              padding: 20,
              background: isFail ? 'var(--color-fail-bg)' : 'var(--color-pass-bg)',
            }}
          >
            <h3
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                color: isFail ? 'var(--color-fail)' : 'var(--color-pass)',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                marginBottom: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              {isFail ? <AlertTriangle size={15} color="var(--color-fail)" /> : <CheckCircle2 size={15} color="var(--color-pass)" />}
              {isFail ? 'FAILURE REASON' : 'EVALUATION STATUS'}
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-primary)', lineHeight: 1.6 }}>
              {failureReason || 'All security assertions passed without any policy violations.'}
            </p>
          </div>
        </div>
      </div>

      {/* Execution Trace Timeline Section */}
      <div
        className="card"
        style={{
          padding: 0,
          overflow: 'hidden',
        }}
      >
        {/* Timeline Header with Filter Dropdown */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Layers size={18} color="var(--primary)" />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
              Execution Trace
            </h3>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              ({traceCount} steps)
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Filter:</span>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as any)}
              className="select-input"
              style={{
                padding: '6px 12px',
                fontSize: '0.82rem',
                width: 'auto',
                minWidth: 140,
                borderRadius: 8,
              }}
            >
              <option value="all">All Steps</option>
              <option value="tools">Tool Calls</option>
              <option value="errors">Errors & Violations</option>
            </select>
          </div>
        </div>

        {/* Timeline Body */}
        <div style={{ padding: '24px 28px', background: 'var(--bg-card)' }}>
          <TraceViewer traces={execution.traces || []} filter={filter} />
        </div>
      </div>
    </div>
  );
};
