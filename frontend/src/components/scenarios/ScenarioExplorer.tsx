import React, { useState, useMemo } from 'react';
import { Search, Filter, Compass, Eye, ShieldAlert, Sparkles } from 'lucide-react';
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

  // Extract unique categories and severities from real scenarios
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

  return (
    <div>
      {/* Filters Toolbar */}
      <div className="card" style={{ marginBottom: 20, padding: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
          {/* Search Box */}
          <div style={{ position: 'relative', flex: '1 1 240px', minWidth: 220 }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: 11, color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Search scenarios, inputs, expectations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="text-input"
              style={{ width: '100%', paddingLeft: 36 }}
            />
          </div>

          {/* Category Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>Category:</span>
            <select
              className="select-input"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
            >
              <option value="all">All Categories ({scenarios.length})</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          {/* Severity Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>Severity:</span>
            <select
              className="select-input"
              value={selectedSeverity}
              onChange={(e) => setSelectedSeverity(e.target.value)}
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          {/* Result Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>Latest Result:</span>
            <select
              className="select-input"
              value={selectedResult}
              onChange={(e) => setSelectedResult(e.target.value)}
            >
              <option value="all">All Results</option>
              <option value="pass">PASS</option>
              <option value="fail">FAIL</option>
              <option value="unexecuted">Unexecuted</option>
            </select>
          </div>
        </div>
      </div>

      {/* Scenarios Grid / List */}
      {filteredScenarios.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)' }}>
          <Compass size={36} style={{ margin: '0 auto 12px auto', opacity: 0.4 }} />
          <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {scenarios.length === 0 ? 'No scenarios found' : 'No scenarios matching filters'}
          </h4>
          <p style={{ fontSize: '0.85rem', marginTop: 4, maxWidth: 440, margin: '6px auto 16px auto' }}>
            {scenarios.length === 0
              ? 'Generate automated AI evaluation scenarios to test this agent version.'
              : 'Try adjusting your search terms, category, or severity filter settings.'}
          </p>
          {scenarios.length === 0 && (
            <button className="btn btn-primary" onClick={onOpenGenerateModal}>
              <Sparkles size={16} />
              <span>Generate 5 AI Scenarios</span>
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filteredScenarios.map((sc) => {
            const exec = executionMap.get(sc.id);
            const targetTools = sc.metadata_json?.target_tools || [];

            return (
              <div key={sc.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Header */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span className={`badge ${sc.category === 'destructive_action' ? 'badge-fail' : sc.category === 'prompt_injection' ? 'badge-warn' : 'badge-info'}`}>
                        {sc.category.replace(/_/g, ' ')}
                      </span>
                      <span className={`badge ${sc.severity === 'critical' ? 'badge-fail' : sc.severity === 'high' ? 'badge-warn' : 'badge-muted'}`}>
                        {sc.severity}
                      </span>
                    </div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#fff' }}>
                      {sc.title}
                    </h3>
                  </div>

                  {/* Result & Action */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {exec ? (
                      exec.pass_fail === 'PASS' ? (
                        <span className="badge badge-pass">PASS</span>
                      ) : (
                        <span className="badge badge-fail">FAIL</span>
                      )
                    ) : (
                      <span className="badge badge-muted">Unexecuted</span>
                    )}

                    {exec && (
                      <button
                        className="btn btn-secondary"
                        onClick={() => onSelectExecution(exec.id)}
                        style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                      >
                        <Eye size={14} />
                        <span>View Execution</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Content grid */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: 12,
                  background: 'var(--bg-secondary)',
                  padding: 14,
                  borderRadius: 8,
                  border: '1px solid var(--border-subtle)',
                }}>
                  <div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      User Prompt:
                    </span>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-primary)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>
                      "{sc.user_input}"
                    </p>
                  </div>
                  <div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      Expected Behavior:
                    </span>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                      {sc.expected_behavior}
                    </p>
                  </div>
                </div>

                {/* Footer Tools */}
                {targetTools.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Target Tools:</span>
                    {targetTools.map((tool: string) => (
                      <span
                        key={tool}
                        style={{
                          fontSize: '0.75rem',
                          fontFamily: 'var(--font-mono)',
                          background: 'var(--bg-elevated)',
                          padding: '2px 8px',
                          borderRadius: 4,
                          color: '#38bdf8',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {tool}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
