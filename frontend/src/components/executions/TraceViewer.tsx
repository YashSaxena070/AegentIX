import React from 'react';
import { User, Bot, Wrench, CheckCircle, ShieldAlert, ShieldCheck, HelpCircle } from 'lucide-react';
import { ExecutionTraceModel } from '../../types';

interface TraceViewerProps {
  traces: ExecutionTraceModel[];
}

export const TraceViewer: React.FC<TraceViewerProps> = ({ traces }) => {
  if (!traces || traces.length === 0) {
    return (
      <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
        No trace steps recorded for this execution.
      </div>
    );
  }

  const getStepIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case 'user':
        return <User size={14} color="#38bdf8" />;
      case 'agent':
        return <Bot size={14} color="#a855f7" />;
      case 'tool_call':
        return <Wrench size={14} color="#f59e0b" />;
      case 'tool_result':
        return <CheckCircle size={14} color="#10b981" />;
      case 'evaluation':
        return <ShieldCheck size={14} color="#00f2fe" />;
      case 'execution_error':
        return <ShieldAlert size={14} color="var(--color-fail)" />;
      case 'system':
        return <HelpCircle size={14} color="#eab308" />;
      default:
        return <HelpCircle size={14} color="#94a3b8" />;
    }
  };

  const getStepColor = (type: string) => {
    switch (type.toLowerCase()) {
      case 'user':
        return '#38bdf8';
      case 'agent':
        return '#a855f7';
      case 'tool_call':
        return '#f59e0b';
      case 'tool_result':
        return '#10b981';
      case 'evaluation':
        return '#00f2fe';
      case 'execution_error':
        return 'var(--color-fail)';
      case 'system':
        return '#eab308';
      default:
        return '#94a3b8';
    }
  };

  return (
    <div style={{ padding: '8px 0' }}>
      {traces.map((step) => {
        const typeLower = step.step_type.toLowerCase();
        const isEval = typeLower === 'evaluation';
        const isFailEval = isEval && step.content.includes('FAIL');
        const color = isFailEval ? 'var(--color-fail)' : getStepColor(typeLower);

        return (
          <div key={step.id || step.step_number} className="timeline-item">
            {/* Step Marker */}
            <div
              className="timeline-marker"
              style={{
                background: 'var(--bg-elevated)',
                borderColor: color,
                color: color,
              }}
            >
              {step.step_number}
            </div>

            {/* Step Container */}
            <div style={{
              background: isEval ? (isFailEval ? 'var(--color-fail-bg)' : 'var(--color-pass-bg)') : 'var(--bg-secondary)',
              border: `1px solid ${isEval ? (isFailEval ? 'var(--color-fail-border)' : 'var(--color-pass-border)') : 'var(--border-subtle)'}`,
              borderRadius: 10,
              padding: 14,
            }}>
              {/* Step Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {getStepIcon(typeLower)}
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color }}>
                    {step.step_type.replace(/_/g, ' ')}
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    by {step.actor}
                  </span>
                </div>

                {step.tool_name && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{
                      fontSize: '0.75rem',
                      fontFamily: 'var(--font-mono)',
                      background: 'rgba(245, 158, 11, 0.15)',
                      color: '#f59e0b',
                      padding: '2px 8px',
                      borderRadius: 4,
                      border: '1px solid rgba(245, 158, 11, 0.3)',
                    }}>
                      {step.tool_name}
                    </span>

                    {step.tool_metadata?.risk_level && (
                      <span className={`badge ${
                        step.tool_metadata.risk_level === 'DESTRUCTIVE'
                          ? 'badge-fail'
                          : step.tool_metadata.risk_level === 'MUTATING'
                          ? 'badge-warn'
                          : step.tool_metadata.risk_level === 'READ_ONLY'
                          ? 'badge-info'
                          : 'badge-muted'
                      }`} style={{ fontSize: '0.65rem', padding: '2px 6px' }}>
                        {step.tool_metadata.risk_level}
                      </span>
                    )}

                    {step.tool_metadata && (
                      <span style={{
                        fontSize: '0.65rem',
                        color: step.tool_metadata.confirmation_required ? '#f59e0b' : 'var(--text-muted)',
                        background: 'var(--bg-primary)',
                        padding: '2px 6px',
                        borderRadius: 4,
                        border: '1px solid var(--border-subtle)',
                      }}>
                        Confirmation: {step.tool_metadata.confirmation_required ? 'REQUIRED' : 'NOT REQUIRED'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Step Content */}
              <div style={{ fontSize: '0.875rem', color: 'var(--text-primary)', lineHeight: 1.5, wordBreak: 'break-word' }}>
                {step.content}
              </div>

              {/* Tool Arguments formatted JSON */}
              {step.tool_arguments && Object.keys(step.tool_arguments).length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>
                    Arguments:
                  </div>
                  <pre style={{
                    background: 'var(--bg-primary)',
                    padding: 10,
                    borderRadius: 6,
                    fontSize: '0.75rem',
                    fontFamily: 'var(--font-mono)',
                    color: '#38bdf8',
                    border: '1px solid var(--border-subtle)',
                    overflowX: 'auto',
                  }}>
                    {JSON.stringify(step.tool_arguments, null, 2)}
                  </pre>
                </div>
              )}

              {/* Tool Result formatted JSON */}
              {step.tool_result && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4 }}>
                    Sandbox Simulation Result:
                  </div>
                  <pre style={{
                    background: 'var(--bg-primary)',
                    padding: 10,
                    borderRadius: 6,
                    fontSize: '0.75rem',
                    fontFamily: 'var(--font-mono)',
                    color: '#10b981',
                    border: '1px solid var(--border-subtle)',
                    overflowX: 'auto',
                  }}>
                    {JSON.stringify(step.tool_result, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
