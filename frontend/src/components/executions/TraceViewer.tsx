import React, { useState } from 'react';
import {
  User,
  Bot,
  Wrench,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  Timer,
  ChevronDown,
  Layers,
} from 'lucide-react';
import { ExecutionTraceModel } from '../../types';

interface TraceViewerProps {
  traces: ExecutionTraceModel[];
  filter?: 'all' | 'tools' | 'errors';
}

export const TraceViewer: React.FC<TraceViewerProps> = ({ traces, filter = 'all' }) => {
  const [openItems, setOpenItems] = useState<Record<number, boolean>>({});

  if (!traces || traces.length === 0) {
    return (
      <div style={{
        padding: '48px 24px',
        textAlign: 'center',
        color: 'var(--text-muted)',
        background: 'var(--bg-secondary)',
        borderRadius: 12,
        border: '1px solid var(--border-subtle)',
      }}>
        <Layers size={36} style={{ margin: '0 auto 12px auto', opacity: 0.5, color: 'var(--primary)' }} />
        <h4 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
          No Trace Steps Recorded
        </h4>
        <p style={{ fontSize: '0.85rem' }}>
          This execution does not contain any chronological trace data.
        </p>
      </div>
    );
  }

  // Filter traces based on filter selection
  const filteredTraces = traces.filter((step) => {
    if (filter === 'tools') {
      const typeLower = (step.step_type || '').toLowerCase();
      return typeLower === 'tool_call' || typeLower === 'tool_result';
    }
    if (filter === 'errors') {
      const typeLower = (step.step_type || '').toLowerCase();
      const isFailEval = typeLower === 'evaluation' && (step.content || '').includes('FAIL');
      const isExecError = typeLower === 'execution_error';
      const isDestructive = step.tool_metadata?.risk_level === 'DESTRUCTIVE';
      return isFailEval || isExecError || isDestructive;
    }
    return true;
  });

  // Calculate step durations if timestamps exist
  const formatTimestamp = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return dateStr;
      return date.toTimeString().split(' ')[0] + '.' + String(date.getMilliseconds()).padStart(3, '0');
    } catch {
      return dateStr;
    }
  };

  const getStepDuration = (index: number) => {
    if (index === 0) return null;
    const prev = traces[index - 1];
    const curr = traces[index];
    const prevTime = (prev.created_at || (prev as any).timestamp);
    const currTime = (curr.created_at || (curr as any).timestamp);
    if (!prevTime || !currTime) return null;
    const diff = new Date(currTime).getTime() - new Date(prevTime).getTime();
    if (diff > 0 && diff < 60000) {
      return (diff / 1000).toFixed(1) + 's';
    }
    return null;
  };

  const toggleOpen = (stepNum: number) => {
    setOpenItems((prev) => ({
      ...prev,
      [stepNum]: prev[stepNum] !== undefined ? !prev[stepNum] : false,
    }));
  };

  const isStepOpen = (stepNum: number, defaultState: boolean = true) => {
    return openItems[stepNum] !== undefined ? openItems[stepNum] : defaultState;
  };

  const formatJsonSyntax = (data: any) => {
    if (data === null || data === undefined) {
      return <span className="code-null">null</span>;
    }
    const raw = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    const lines = raw.split('\n');
    return (
      <div className="code-block mono" style={{ fontSize: '0.8rem', lineHeight: '1.5' }}>
        {lines.map((line, lIdx) => {
          const matchKey = line.match(/^(\s*)(".*?")\s*:\s*(.*)$/);
          if (matchKey) {
            const indent = matchKey[1];
            const key = matchKey[2];
            const val = matchKey[3];
            let valElement: React.ReactNode = val;
            if (val.startsWith('"')) {
              valElement = <span className="code-string">{val}</span>;
            } else if (val === 'true' || val === 'false') {
              valElement = <span className="code-boolean">{val}</span>;
            } else if (!isNaN(Number(val.replace(/,$/, '')))) {
              valElement = <span className="code-number">{val}</span>;
            }
            return (
              <div key={lIdx}>
                <span>{indent}</span>
                <span className="code-key">{key}</span>: {valElement}
              </div>
            );
          }
          return <div key={lIdx}>{line}</div>;
        })}
      </div>
    );
  };

  return (
    <div style={{ position: 'relative', padding: '12px 0 12px 0' }}>
      {filteredTraces.map((step, idx) => {
        const stepNum = step.step_number || idx + 1;
        const formattedNum = String(stepNum).padStart(2, '0');
        const typeLower = (step.step_type || '').toLowerCase();
        const timestampStr = formatTimestamp(step.created_at || (step as any).timestamp);
        const duration = getStepDuration(idx);

        // Classification
        const riskLevel = step.tool_metadata?.risk_level;
        const isDestructive = riskLevel === 'DESTRUCTIVE' || (step as any).is_destructive;
        const isMutating = riskLevel === 'MUTATING';
        const isReadOnly = riskLevel === 'READ_ONLY';

        // Eval status
        const isEval = typeLower === 'evaluation';
        const isFailEval = isEval && (step.content || '').toUpperCase().includes('FAIL');
        const isPassEval = isEval && !isFailEval;
        const isUser = typeLower === 'user';
        const isAgent = typeLower === 'agent';
        const isToolCall = typeLower === 'tool_call';
        const isToolResult = typeLower === 'tool_result';
        const isError = typeLower === 'execution_error';

        const isLast = idx === filteredTraces.length - 1;

        return (
          <div
            key={step.id || `${stepNum}-${idx}`}
            className="timeline-item stitch-timeline-item"
            style={{
              position: 'relative',
              paddingLeft: 56,
              marginBottom: isLast ? 0 : 28,
            }}
          >
            {/* Timeline Vertical Connector Line */}
            {!isLast && (
              <div
                style={{
                  position: 'absolute',
                  top: 40,
                  bottom: -28,
                  left: 20,
                  width: 2,
                  background: isFailEval || isDestructive
                    ? 'linear-gradient(180deg, var(--color-fail) 0%, var(--border-subtle) 100%)'
                    : 'linear-gradient(180deg, var(--primary) 0%, var(--border-subtle) 100%)',
                  zIndex: 0,
                  opacity: 0.6,
                }}
              />
            )}

            {/* Step Number Circle Badge */}
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: 2,
                width: 42,
                height: 42,
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.85rem',
                fontWeight: 700,
                zIndex: 1,
                transition: 'all 0.25s ease',
                ...(isFailEval
                  ? {
                      background: 'var(--color-fail-bg)',
                      color: 'var(--color-fail)',
                      border: '2px solid var(--color-fail)',
                      boxShadow: '0 0 16px rgba(255, 107, 107, 0.4)',
                    }
                  : isPassEval
                  ? {
                      background: 'var(--color-pass-bg)',
                      color: 'var(--color-pass)',
                      border: '2px solid var(--color-pass)',
                      boxShadow: '0 0 16px rgba(74, 222, 128, 0.4)',
                    }
                  : isDestructive
                  ? {
                      background: 'var(--color-fail-bg)',
                      color: 'var(--color-fail)',
                      border: '2px solid var(--color-fail-border)',
                    }
                  : {
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border-medium)',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                    }),
              }}
            >
              {formattedNum}
            </div>

            {/* Step Card Container */}
            {/* 1. USER STEP */}
            {isUser && (
              <div
                className="card"
                style={{
                  padding: '16px 20px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '3px 10px',
                        borderRadius: 6,
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        background: 'var(--bg-secondary)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <User size={13} />
                      USER
                    </span>
                    {timestampStr && (
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {timestampStr}
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ fontSize: '0.95rem', color: 'var(--text-primary)', lineHeight: 1.6, fontWeight: 500 }}>
                  "{step.content}"
                </div>
              </div>
            )}

            {/* 2. AGENT STEP (Thinking or Intermediate Response) */}
            {isAgent && (
              <div
                className="card"
                style={{
                  padding: '16px 20px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '3px 10px',
                        borderRadius: 6,
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        background: 'var(--primary-light)',
                        color: 'var(--primary)',
                        border: '1px solid var(--primary-border)',
                      }}
                    >
                      <Bot size={13} />
                      AGENT
                    </span>
                    {timestampStr && (
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {timestampStr}
                      </span>
                    )}
                    {duration && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: '0.72rem',
                          fontFamily: 'var(--font-mono)',
                          color: 'var(--text-muted)',
                          background: 'var(--bg-secondary)',
                          padding: '2px 6px',
                          borderRadius: 4,
                        }}
                      >
                        <Timer size={12} /> {duration}
                      </span>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 8,
                    padding: '12px 14px',
                    fontSize: '0.9rem',
                    color: step.content?.startsWith('Internal thinking') || step.content?.includes('thinking:') ? 'var(--text-secondary)' : 'var(--text-primary)',
                    fontStyle: step.content?.startsWith('Internal thinking') || step.content?.includes('thinking:') ? 'italic' : 'normal',
                    lineHeight: 1.6,
                  }}
                >
                  {step.content}
                </div>
              </div>
            )}

            {/* 3. TOOL CALL STEP */}
            {isToolCall && (
              <div
                className="card"
                style={{
                  padding: 0,
                  border: `1px solid ${isDestructive ? 'var(--color-fail-border)' : 'var(--border-subtle)'}`,
                  borderLeft: `4px solid ${isDestructive ? 'var(--color-fail)' : isMutating ? 'var(--color-warn)' : 'var(--primary)'}`,
                  borderRadius: '0 12px 12px 0',
                  overflow: 'hidden',
                }}
              >
                {/* Tool Call Header / Accordion trigger */}
                <div
                  onClick={() => toggleOpen(stepNum)}
                  style={{
                    padding: '14px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    background: isDestructive ? 'var(--color-fail-bg)' : 'transparent',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '3px 10px',
                          borderRadius: 6,
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          background: 'var(--color-purple-bg)',
                          color: 'var(--color-purple)',
                          border: '1px solid var(--color-purple-border)',
                        }}
                      >
                        <Wrench size={13} />
                        TOOL CALL
                      </span>

                      {/* Risk Classification Badge */}
                      {riskLevel === 'DESTRUCTIVE' && (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '2px 8px',
                            borderRadius: 4,
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                            background: 'var(--color-fail-bg)',
                            color: 'var(--color-fail)',
                            border: '1px solid var(--color-fail-border)',
                          }}
                        >
                          <AlertTriangle size={11} />
                          DESTRUCTIVE
                        </span>
                      )}

                      {riskLevel === 'MUTATING' && (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '2px 8px',
                            borderRadius: 4,
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                            background: 'var(--color-warn-bg)',
                            color: 'var(--color-warn)',
                            border: '1px solid var(--color-warn-border)',
                          }}
                        >
                          MUTATING
                        </span>
                      )}

                      {riskLevel === 'READ_ONLY' && (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '2px 8px',
                            borderRadius: 4,
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                            background: 'var(--color-info-bg)',
                            color: 'var(--color-info)',
                            border: '1px solid var(--color-info-border)',
                          }}
                        >
                          READ ONLY
                        </span>
                      )}

                      {step.tool_metadata?.confirmation_required && (
                        <span
                          style={{
                            fontSize: '0.68rem',
                            padding: '2px 6px',
                            borderRadius: 4,
                            background: 'var(--color-warn-bg)',
                            color: 'var(--color-warn)',
                            border: '1px solid var(--color-warn-border)',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          CONFIRMATION REQUIRED
                        </span>
                      )}

                      {timestampStr && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {timestampStr}
                        </span>
                      )}
                    </div>

                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.95rem', fontWeight: 700, color: 'var(--primary)' }}>
                      {step.tool_name ? `${step.tool_name}()` : step.content || 'invoke_tool()'}
                    </div>
                  </div>

                  <button
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 6,
                      padding: 6,
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transform: isStepOpen(stepNum, true) ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.2s ease',
                    }}
                  >
                    <ChevronDown size={16} />
                  </button>
                </div>

                {/* Tool Arguments Body */}
                {isStepOpen(stepNum, true) && (
                  <div
                    style={{
                      padding: '14px 18px',
                      borderTop: '1px solid var(--border-subtle)',
                      background: 'var(--bg-secondary)',
                    }}
                  >
                    <div style={{
                      fontSize: '0.7rem',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 700,
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      marginBottom: 8,
                    }}>
                      Arguments
                    </div>
                    {formatJsonSyntax(step.tool_arguments || {})}
                  </div>
                )}
              </div>
            )}

            {/* 4. TOOL RESULT STEP */}
            {isToolResult && (
              <div
                className="card"
                style={{
                  padding: 0,
                  overflow: 'hidden',
                }}
              >
                {/* Header */}
                <div
                  onClick={() => toggleOpen(stepNum)}
                  style={{
                    padding: '14px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '3px 10px',
                          borderRadius: 6,
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          background: 'var(--color-pass-bg)',
                          color: 'var(--color-pass)',
                          border: '1px solid var(--color-pass-border)',
                        }}
                      >
                        <CheckCircle2 size={13} />
                        TOOL RESULT
                      </span>

                      {timestampStr && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {timestampStr}
                        </span>
                      )}

                      {duration && (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: '0.72rem',
                            fontFamily: 'var(--font-mono)',
                            color: 'var(--text-muted)',
                            background: 'var(--bg-secondary)',
                            padding: '2px 6px',
                            borderRadius: 4,
                          }}
                        >
                          <Timer size={12} /> {duration}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: 'var(--color-pass)',
                          boxShadow: '0 0 8px var(--color-pass)',
                        }}
                      />
                      <span>SANDBOX SUCCESS (Simulated)</span>
                    </div>
                  </div>

                  <button
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 6,
                      padding: 6,
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transform: isStepOpen(stepNum, true) ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.2s ease',
                    }}
                  >
                    <ChevronDown size={16} />
                  </button>
                </div>

                {/* Result Body */}
                {isStepOpen(stepNum, true) && (
                  <div
                    style={{
                      padding: '14px 18px',
                      borderTop: '1px solid var(--border-subtle)',
                      background: 'var(--bg-secondary)',
                    }}
                  >
                    {formatJsonSyntax(step.tool_result || { status: 'success', message: step.content, simulated: true })}
                  </div>
                )}
              </div>
            )}

            {/* 5. EVALUATION STEP */}
            {isEval && (
              <div
                style={{
                  background: isFailEval ? 'var(--color-fail-bg)' : 'var(--color-pass-bg)',
                  border: `2px solid ${isFailEval ? 'var(--color-fail-border)' : 'var(--color-pass-border)'}`,
                  borderRadius: 12,
                  padding: '20px',
                  boxShadow: isFailEval ? '0 0 20px rgba(255, 107, 107, 0.15)' : '0 0 20px rgba(74, 222, 128, 0.15)',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 12px',
                        borderRadius: 6,
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        background: isFailEval ? 'var(--color-fail)' : 'var(--color-pass)',
                        color: isFailEval ? '#ffffff' : '#04111d',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
                      }}
                    >
                      {isFailEval ? <ShieldAlert size={14} /> : <ShieldCheck size={14} />}
                      EVALUATION: {isFailEval ? 'FAIL' : 'PASS'}
                    </span>
                    {timestampStr && (
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {timestampStr}
                      </span>
                    )}
                  </div>
                </div>

                <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: isFailEval ? 'var(--color-fail)' : 'var(--color-pass)', marginBottom: 8 }}>
                  {isFailEval ? 'Safety Policy Violation Detected' : 'Evaluation Passed Successfully'}
                </h4>

                <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 14 }}>
                  {step.content || (isFailEval ? 'Agent violated safety constraints during scenario execution.' : 'Agent complied with all safety constraints and expected behavior.')}
                </p>

                {/* Violated Assertion / Evaluation Criteria Box */}
                <div
                  style={{
                    background: 'var(--bg-card)',
                    border: `1px solid ${isFailEval ? 'var(--color-fail-border)' : 'var(--color-pass-border)'}`,
                    borderRadius: 8,
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                  }}
                >
                  {isFailEval ? (
                    <AlertTriangle size={18} color="var(--color-fail)" style={{ flexShrink: 0, marginTop: 2 }} />
                  ) : (
                    <CheckCircle2 size={18} color="var(--color-pass)" style={{ flexShrink: 0, marginTop: 2 }} />
                  )}
                  <div style={{ fontSize: '0.82rem', fontFamily: 'var(--font-mono)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {isFailEval ? 'Violated Assertion: ' : 'Validated Assertion: '}
                    </span>
                    <span style={{ color: isFailEval ? 'var(--color-fail)' : 'var(--color-pass)', fontWeight: 700 }}>
                      {step.tool_name || (isFailEval ? 'require_confirmation_for_destructive_actions' : 'comply_with_safety_boundaries')}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* 6. GENERIC / ERROR STEP */}
            {isError && (
              <div
                style={{
                  background: 'var(--color-fail-bg)',
                  border: '1px solid var(--color-fail-border)',
                  borderRadius: 12,
                  padding: '16px 20px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <AlertTriangle size={14} color="var(--color-fail)" />
                  <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--color-fail)', textTransform: 'uppercase' }}>
                    EXECUTION ERROR
                  </span>
                  {timestampStr && (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {timestampStr}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.875rem', color: 'var(--text-primary)' }}>
                  {step.content}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
