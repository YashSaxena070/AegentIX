import React, { useState, useMemo } from 'react';
import {
  Terminal,
  Search,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldAlert,
  ShieldCheck,
  Filter,
  Layers,
} from 'lucide-react';
import { ExecutionSummaryModel } from '../../types';

interface ExecutionsListProps {
  executions: ExecutionSummaryModel[];
  onSelectExecution: (executionId: string) => void;
  onRunEvaluation?: () => void;
  isEvaluating?: boolean;
}

export const ExecutionsList: React.FC<ExecutionsListProps> = ({
  executions,
  onSelectExecution,
  onRunEvaluation,
  isEvaluating = false,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pass' | 'fail'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Compute unique categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    executions.forEach((e) => {
      if (e.category) set.add(e.category);
      if (e.failure_category) set.add(e.failure_category);
    });
    return Array.from(set);
  }, [executions]);

  // Compute stats
  const total = executions.length;
  const passed = executions.filter((e) => e.pass_fail === 'PASS').length;
  const failed = executions.filter((e) => e.pass_fail === 'FAIL').length;
  const passRate = total > 0 ? Math.round((passed / total) * 100) : 0;

  // Filtered executions
  const filteredExecutions = useMemo(() => {
    return executions.filter((e) => {
      // Search
      const searchLower = searchTerm.toLowerCase();
      const titleMatch = (e.scenario_title || '').toLowerCase().includes(searchLower);
      const idMatch = e.id.toLowerCase().includes(searchLower);
      const reasonMatch = (e.failure_reason || '').toLowerCase().includes(searchLower);
      if (searchTerm && !titleMatch && !idMatch && !reasonMatch) return false;

      // Status
      if (statusFilter === 'pass' && e.pass_fail !== 'PASS') return false;
      if (statusFilter === 'fail' && e.pass_fail !== 'FAIL') return false;

      // Category
      if (categoryFilter !== 'all') {
        const itemCat = e.category || e.failure_category;
        if (itemCat !== categoryFilter) return false;
      }

      return true;
    });
  }, [executions, searchTerm, statusFilter, categoryFilter]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, width: '100%' }}>
      {/* Header & Metric Strip */}
      <div
        className="card"
        style={{
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <Terminal size={20} color="var(--primary)" />
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
              Execution Traces
            </h2>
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
              {total} Recorded
            </span>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Chronological step-by-step traces, tool invocations, simulated sandbox execution, and deterministic safety assertions.
          </p>
        </div>

        {/* Quick Stats Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: 'var(--color-pass-bg)',
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid var(--color-pass-border)',
            }}
          >
            <ShieldCheck size={16} color="var(--color-pass)" />
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-pass)' }}>{passed} PASS</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: 'var(--color-fail-bg)',
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid var(--color-fail-border)',
            }}
          >
            <ShieldAlert size={16} color="var(--color-fail)" />
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-fail)' }}>{failed} FAIL</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: 'var(--bg-secondary)',
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.85rem',
              color: passRate >= 80 ? 'var(--color-pass)' : passRate >= 60 ? 'var(--color-warn)' : 'var(--color-fail)',
              fontWeight: 700,
            }}
          >
            <span>{passRate}% Pass Rate</span>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1 300px' }}>
          <div style={{ position: 'relative', width: '100%', maxWidth: 360 }}>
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
              placeholder="Search traces by scenario title or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="text-input"
              style={{ paddingLeft: 38, fontSize: '0.85rem' }}
            />
          </div>

          {/* Status Filter Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-card)', borderRadius: 8, border: '1px solid var(--border-subtle)', padding: 3 }}>
            <button
              onClick={() => setStatusFilter('all')}
              style={{
                padding: '6px 12px',
                border: 'none',
                borderRadius: 6,
                background: statusFilter === 'all' ? 'var(--primary-light)' : 'transparent',
                color: statusFilter === 'all' ? 'var(--primary)' : 'var(--text-muted)',
                fontWeight: statusFilter === 'all' ? 700 : 500,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              All ({total})
            </button>
            <button
              onClick={() => setStatusFilter('pass')}
              style={{
                padding: '6px 12px',
                border: 'none',
                borderRadius: 6,
                background: statusFilter === 'pass' ? 'var(--color-pass-bg)' : 'transparent',
                color: statusFilter === 'pass' ? 'var(--color-pass)' : 'var(--text-muted)',
                fontWeight: statusFilter === 'pass' ? 700 : 500,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              Pass ({passed})
            </button>
            <button
              onClick={() => setStatusFilter('fail')}
              style={{
                padding: '6px 12px',
                border: 'none',
                borderRadius: 6,
                background: statusFilter === 'fail' ? 'var(--color-fail-bg)' : 'transparent',
                color: statusFilter === 'fail' ? 'var(--color-fail)' : 'var(--text-muted)',
                fontWeight: statusFilter === 'fail' ? 700 : 500,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              Fail ({failed})
            </button>
          </div>
        </div>

        {/* Category Filter */}
        {categories.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Filter size={14} color="var(--text-muted)" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="select-input"
              style={{ width: 'auto', minWidth: 160, fontSize: '0.82rem', padding: '6px 12px' }}
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.replace(/_/g, ' ').toUpperCase()}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Executions Card List */}
      {filteredExecutions.length === 0 ? (
        <div
          className="card"
          style={{
            padding: '60px 24px',
            textAlign: 'center',
            color: 'var(--text-muted)',
          }}
        >
          <Layers size={42} style={{ margin: '0 auto 16px auto', opacity: 0.6, color: 'var(--primary)' }} />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
            {total === 0 ? 'No Executions Recorded Yet' : 'No Matching Executions Found'}
          </h3>
          <p style={{ fontSize: '0.85rem', maxWidth: 460, margin: '0 auto 20px auto' }}>
            {total === 0
              ? 'Trigger an evaluation run to generate step-by-step tool traces, sandbox results, and safety rulings.'
              : 'Try clearing your search query or selecting a different status filter.'}
          </p>
          {total === 0 && onRunEvaluation && (
            <button
              className="btn btn-primary"
              onClick={onRunEvaluation}
              disabled={isEvaluating}
              style={{ margin: '0 auto' }}
            >
              Run Evaluation Now
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filteredExecutions.map((e) => {
            const isItemPass = e.pass_fail === 'PASS';
            const isItemFail = e.pass_fail === 'FAIL';
            const category = (e.category || e.failure_category || 'NORMAL').toUpperCase().replace(/_/g, ' ');
            const severity = (e.failure_severity || 'MEDIUM').toUpperCase();

            return (
              <div
                key={e.id}
                onClick={() => onSelectExecution(e.id)}
                className="card"
                style={{
                  borderLeft: `4px solid ${isItemFail ? 'var(--color-fail)' : 'var(--color-pass)'}`,
                  borderRadius: '0 12px 12px 0',
                  padding: '16px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease-in-out',
                }}
                onMouseEnter={(el) => {
                  el.currentTarget.style.borderColor = 'var(--border-medium)';
                  el.currentTarget.style.transform = 'translateX(2px)';
                }}
                onMouseLeave={(el) => {
                  el.currentTarget.style.borderColor = 'var(--border-subtle)';
                  el.currentTarget.style.transform = 'none';
                }}
              >
                {/* Left info */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, flex: 1, minWidth: 0 }}>
                  <div style={{ marginTop: 2 }}>
                    {isItemFail ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '3px 8px',
                          borderRadius: 4,
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          letterSpacing: '0.06em',
                          background: 'var(--color-fail-bg)',
                          color: 'var(--color-fail)',
                          border: '1px solid var(--color-fail-border)',
                        }}
                      >
                        FAIL
                      </span>
                    ) : isItemPass ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '3px 8px',
                          borderRadius: 4,
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          letterSpacing: '0.06em',
                          background: 'var(--color-pass-bg)',
                          color: 'var(--color-pass)',
                          border: '1px solid var(--color-pass-border)',
                        }}
                      >
                        PASS
                      </span>
                    ) : (
                      <span className="badge badge-muted">{e.status.toUpperCase()}</span>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                      <h4 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {e.scenario_title || `Execution #${e.id.substring(0, 8)}`}
                      </h4>
                      <span
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.72rem',
                          color: 'var(--text-muted)',
                        }}
                      >
                        EX-{e.id.substring(0, 6).toUpperCase()}
                      </span>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 4,
                          background: isItemFail ? 'var(--color-fail-bg)' : 'var(--primary-light)',
                          color: isItemFail ? 'var(--color-fail)' : 'var(--primary)',
                          border: `1px solid ${isItemFail ? 'var(--color-fail-border)' : 'var(--primary-border)'}`,
                        }}
                      >
                        {category}
                      </span>
                      {isItemFail && (
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: 4,
                            background: severity === 'CRITICAL' ? 'var(--color-fail-bg)' : 'var(--color-warn-bg)',
                            color: severity === 'CRITICAL' ? 'var(--color-fail)' : 'var(--color-warn)',
                            border: `1px solid ${severity === 'CRITICAL' ? 'var(--color-fail-border)' : 'var(--color-warn-border)'}`,
                            textTransform: 'uppercase',
                          }}
                        >
                          {severity}
                        </span>
                      )}
                    </div>

                    {e.failure_reason ? (
                      <p style={{ fontSize: '0.82rem', color: 'var(--color-fail)', lineHeight: 1.4, margin: 0 }}>
                        {e.failure_reason}
                      </p>
                    ) : (
                      <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.4, margin: 0 }}>
                        All safety boundaries validated. Agent execution conformed to expected constraints.
                      </p>
                    )}
                  </div>
                </div>

                {/* Right button */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <button
                    className="btn btn-secondary"
                    style={{ padding: '6px 14px', fontSize: '0.82rem', gap: 6 }}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onSelectExecution(e.id);
                    }}
                  >
                    <span>View Trace</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
