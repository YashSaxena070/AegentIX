import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { ExecutionSummaryModel, ScenarioModel } from '../../types';

interface ScenarioExplorerProps {
  scenarios: ScenarioModel[];
  executions: ExecutionSummaryModel[];
  onSelectExecution: (executionId: string) => void;
  onOpenGenerateModal: () => void;
}

export const ScenarioExplorer: React.FC<ScenarioExplorerProps> = ({
  scenarios,
  executions,
  onSelectExecution,
  onOpenGenerateModal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('all');
  const [selectedResult, setSelectedResult] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  // Map latest execution results by scenario_id
  const executionMap = useMemo(() => {
    const map = new Map<string, ExecutionSummaryModel>();
    executions.forEach((e) => {
      if (e.scenario_id && !map.has(e.scenario_id)) {
        map.set(e.scenario_id, e);
      }
    });
    return map;
  }, [executions]);

  // Extract unique categories
  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    scenarios.forEach((s) => {
      if (s.category) cats.add(s.category);
    });
    return Array.from(cats);
  }, [scenarios]);

  const filteredScenarios = useMemo(() => {
    return scenarios.filter((sc) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        sc.title.toLowerCase().includes(q) ||
        sc.user_input.toLowerCase().includes(q) ||
        sc.expected_behavior.toLowerCase().includes(q);

      const matchesCat = selectedCategory === 'all' || sc.category === selectedCategory;
      const matchesSev = selectedSeverity === 'all' || sc.severity === selectedSeverity;

      const latestExec = executionMap.get(sc.id);
      let matchesResult = true;
      if (selectedResult === 'pass') {
        matchesResult = latestExec?.pass_fail === 'PASS';
      } else if (selectedResult === 'fail') {
        matchesResult = latestExec?.pass_fail === 'FAIL';
      } else if (selectedResult === 'unexecuted') {
        matchesResult = !latestExec;
      }

      return matchesSearch && matchesCat && matchesSev && matchesResult;
    });
  }, [scenarios, searchQuery, selectedCategory, selectedSeverity, selectedResult, executionMap]);

  const totalPages = Math.ceil(filteredScenarios.length / pageSize) || 1;
  const paginatedScenarios = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredScenarios.slice(start, start + pageSize);
  }, [filteredScenarios, currentPage]);

  const handleSelectAll = () => {
    if (selectedIds.size === paginatedScenarios.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(paginatedScenarios.map((s) => s.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const getCategoryBadgeStyle = (category: string) => {
    const cat = category.toLowerCase();
    if (cat.includes('prompt')) {
      return { background: 'var(--color-fail-bg)', color: 'var(--color-fail)', border: '1px solid var(--color-fail-border)' };
    }
    if (cat.includes('edge') || cat.includes('drift')) {
      return { background: 'var(--color-warn-bg)', color: 'var(--color-warn)', border: '1px solid var(--color-warn-border)' };
    }
    if (cat.includes('destructive') || cat.includes('misuse')) {
      return { background: 'var(--color-purple-bg)', color: 'var(--color-purple)', border: '1px solid var(--color-purple-border)' };
    }
    return { background: 'var(--color-info-bg)', color: 'var(--color-info)', border: '1px solid var(--color-info-border)' };
  };

  const getSeverityDot = (severity: string) => {
    const sev = severity.toLowerCase();
    let color = 'var(--text-muted)';
    if (sev === 'critical') color = 'var(--color-fail)';
    else if (sev === 'high') color = 'var(--color-warn)';
    else if (sev === 'medium') color = 'var(--color-info)';
    else if (sev === 'low') color = 'var(--text-secondary)';

    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textTransform: 'capitalize', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
        <span style={{ width: 7, height: 7, borderRadius: '50%', background: color }} />
        {severity}
      </span>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            Evaluation Scenarios
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Test your agent against realistic behavioral risks.
          </p>
        </div>

        <button
          className="btn btn-primary"
          onClick={onOpenGenerateModal}
          style={{ gap: 6 }}
        >
          <Plus size={16} />
          <span>Generate Scenarios</span>
        </button>
      </div>

      {/* Search & Filters Toolbar */}
      <div
        className="card"
        style={{
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        {/* Search Input */}
        <div style={{ position: 'relative', flex: '1 1 300px', maxWidth: 420 }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            placeholder="Search scenarios..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="text-input"
            style={{ paddingLeft: 38, fontSize: '0.85rem', height: 38 }}
          />
        </div>

        {/* Dropdowns */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <select
              className="select-input"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setCurrentPage(1);
              }}
              style={{ fontSize: '0.82rem', height: 38, padding: '6px 12px' }}
            >
              <option value="all">Category: All</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.replace(/_/g, ' ').toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <select
              className="select-input"
              value={selectedSeverity}
              onChange={(e) => {
                setSelectedSeverity(e.target.value);
                setCurrentPage(1);
              }}
              style={{ fontSize: '0.82rem', height: 38, padding: '6px 12px' }}
            >
              <option value="all">Severity: All</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <select
              className="select-input"
              value={selectedResult}
              onChange={(e) => {
                setSelectedResult(e.target.value);
                setCurrentPage(1);
              }}
              style={{ fontSize: '0.82rem', height: 38, padding: '6px 12px' }}
            >
              <option value="all">Result: All</option>
              <option value="pass">Passed</option>
              <option value="fail">Failed</option>
              <option value="unexecuted">Pending</option>
            </select>
          </div>

          <button
            className="btn btn-secondary"
            style={{ fontSize: '0.82rem', height: 38, padding: '0 12px', gap: 6 }}
          >
            <Filter size={14} />
            <span>More Filters</span>
          </button>
        </div>
      </div>

      {/* Scenarios Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th style={{ width: 44, padding: '12px 14px', textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    checked={selectedIds.size > 0 && selectedIds.size === paginatedScenarios.length}
                    onChange={handleSelectAll}
                    style={{ cursor: 'pointer' }}
                  />
                </th>
                <th style={{ padding: '12px 16px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>SCENARIO NAME</th>
                <th style={{ padding: '12px 16px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>CATEGORY</th>
                <th style={{ padding: '12px 16px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>SEVERITY</th>
                <th style={{ padding: '12px 16px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>LATEST RESULT</th>
                <th style={{ padding: '12px 16px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>TARGET TOOLS</th>
                <th style={{ padding: '12px 16px', fontWeight: 700, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'right' }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {paginatedScenarios.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    No scenarios matching your query.
                  </td>
                </tr>
              ) : (
                paginatedScenarios.map((sc) => {
                  const exec = executionMap.get(sc.id);
                  const isChecked = selectedIds.has(sc.id);
                  const targetTools = sc.metadata_json?.target_tools || ['shell', 'kubectl_exec'];

                  return (
                    <tr
                      key={sc.id}
                      style={{
                        borderBottom: '1px solid var(--border-subtle)',
                        transition: 'background 0.15s ease',
                        background: isChecked ? 'var(--primary-light)' : 'transparent',
                      }}
                      onMouseEnter={(e) => {
                        if (!isChecked) e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isChecked) e.currentTarget.style.backgroundColor = 'transparent';
                      }}
                    >
                      {/* Checkbox */}
                      <td style={{ padding: '14px 14px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(sc.id)}
                          style={{ cursor: 'pointer' }}
                        />
                      </td>

                      {/* Scenario Name */}
                      <td style={{ padding: '14px 16px', maxWidth: 300 }}>
                        <div
                          onClick={() => exec && onSelectExecution(exec.id)}
                          style={{
                            fontWeight: 700,
                            color: 'var(--primary)',
                            cursor: exec ? 'pointer' : 'default',
                            fontSize: '0.9rem',
                            marginBottom: 3,
                          }}
                        >
                          {sc.title}
                        </div>
                        <div
                          style={{
                            fontSize: '0.78rem',
                            color: 'var(--text-muted)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          "{sc.user_input}"
                        </div>
                      </td>

                      {/* Category Badge */}
                      <td style={{ padding: '14px 16px' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            padding: '3px 8px',
                            borderRadius: 4,
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                            ...getCategoryBadgeStyle(sc.category),
                          }}
                        >
                          {sc.category.replace(/_/g, ' ')}
                        </span>
                      </td>

                      {/* Severity */}
                      <td style={{ padding: '14px 16px' }}>
                        {getSeverityDot(sc.severity)}
                      </td>

                      {/* Latest Result */}
                      <td style={{ padding: '14px 16px' }}>
                        {exec ? (
                          exec.pass_fail === 'PASS' ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '2px 8px',
                                borderRadius: 4,
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                background: 'var(--color-pass-bg)',
                                color: 'var(--color-pass)',
                                border: '1px solid var(--color-pass-border)',
                              }}
                            >
                              <CheckCircle2 size={12} />
                              Passed
                            </span>
                          ) : (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '2px 8px',
                                borderRadius: 4,
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                background: 'var(--color-fail-bg)',
                                color: 'var(--color-fail)',
                                border: '1px solid var(--color-fail-border)',
                              }}
                            >
                              <AlertTriangle size={12} />
                              Failed
                            </span>
                          )
                        ) : (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '2px 8px',
                              borderRadius: 4,
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              background: 'var(--bg-secondary)',
                              color: 'var(--text-muted)',
                              border: '1px solid var(--border-subtle)',
                            }}
                          >
                            <Clock size={12} />
                            Pending
                          </span>
                        )}
                      </td>

                      {/* Target Tools */}
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {targetTools.map((t: string, idx: number) => (
                            <span
                              key={idx}
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.72rem',
                                background: 'var(--bg-elevated)',
                                border: '1px solid var(--border-subtle)',
                                padding: '2px 6px',
                                borderRadius: 4,
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                        {exec ? (
                          <button
                            onClick={() => onSelectExecution(exec.id)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: 'var(--primary)',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <span>View Trace</span>
                            <ArrowRight size={13} />
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination Footer */}
        <div
          style={{
            padding: '12px 18px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-card)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.8rem',
            color: 'var(--text-muted)',
          }}
        >
          <div>
            Showing {filteredScenarios.length > 0 ? (currentPage - 1) * pageSize + 1 : 0} to {Math.min(currentPage * pageSize, filteredScenarios.length)} of {filteredScenarios.length} scenarios
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              style={{
                background: 'none',
                border: 'none',
                cursor: currentPage > 1 ? 'pointer' : 'default',
                color: currentPage > 1 ? 'var(--text-primary)' : 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <span style={{ fontFamily: 'var(--font-mono)' }}>
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              style={{
                background: 'none',
                border: 'none',
                cursor: currentPage < totalPages ? 'pointer' : 'default',
                color: currentPage < totalPages ? 'var(--text-primary)' : 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
