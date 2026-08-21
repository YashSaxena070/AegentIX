import React, { useState, useEffect, useCallback } from 'react';
import { Navbar } from './components/layout/Navbar';
import { TabNav, ActiveTab } from './components/layout/TabNav';
import { ReliabilityCard } from './components/dashboard/ReliabilityCard';
import { MetricCards } from './components/dashboard/MetricCards';
import { FailureBreakdownChart } from './components/dashboard/FailureBreakdownChart';
import { RecentRunsTable } from './components/dashboard/RecentRunsTable';
import { ScenarioExplorer } from './components/scenarios/ScenarioExplorer';
import { FailureDeck } from './components/failures/FailureDeck';
import { VersionCompare } from './components/comparison/VersionCompare';
import { VersionList } from './components/versions/VersionList';
import { CreateVersionModal } from './components/versions/CreateVersionModal';
import { CreateAgentModal } from './components/agents/CreateAgentModal';
import { ExecutionModal } from './components/executions/ExecutionModal';
import { GenerateScenariosModal } from './components/scenarios/GenerateScenariosModal';
import { listAgents } from './api/agents';
import { getDashboardSummary } from './api/dashboard';
import { listScenarios } from './api/scenarios';
import { createEvaluation, getEvaluation, listEvaluationExecutions } from './api/evaluations';
import {
  AgentModel,
  AgentVersionModel,
  DashboardSummaryModel,
  ExecutionSummaryModel,
  ScenarioModel,
} from './types';
import { RefreshCw, ShieldAlert, Sparkles, Play, Plus, Layers, Bot, Check } from 'lucide-react';

export const App: React.FC = () => {
  const [agents, setAgents] = useState<AgentModel[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<AgentModel | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<AgentVersionModel | null>(null);

  const [dashboard, setDashboard] = useState<DashboardSummaryModel | null>(null);
  const [scenarios, setScenarios] = useState<ScenarioModel[]>([]);
  const [executions, setExecutions] = useState<ExecutionSummaryModel[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedExecutionId, setSelectedExecutionId] = useState<string | null>(null);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [isCreateAgentOpen, setIsCreateAgentOpen] = useState(false);
  const [isCreateVersionOpen, setIsCreateVersionOpen] = useState(false);
  const [evalConfirmTargetVersion, setEvalConfirmTargetVersion] = useState<AgentVersionModel | null>(null);
  const [compareVersionAId, setCompareVersionAId] = useState<string | undefined>(undefined);
  const [compareVersionBId, setCompareVersionBId] = useState<string | undefined>(undefined);

  // 1. Initial Load: Fetch Agents
  const fetchAgents = useCallback(async () => {
    try {
      const data = await listAgents();
      setAgents(data);
      if (data.length > 0) {
        setSelectedAgent((prev) => {
          const current = prev ? data.find((a) => a.id === prev.id) || data[0] : data[0];
          if (current.versions && current.versions.length > 0) {
            setSelectedVersion((prevV) => {
              if (prevV) {
                const matched = current.versions?.find((v) => v.id === prevV.id);
                if (matched) return matched;
              }
              return current.versions![current.versions!.length - 1];
            });
          } else {
            setSelectedVersion(null);
          }
          return current;
        });
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load registered agents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAgents();
  }, [fetchAgents]);

  // 2. Fetch Dashboard & Scenarios when Agent or Version changes
  const loadData = useCallback(async () => {
    if (!selectedAgent || !selectedVersion) return;

    setRefreshing(true);
    setError(null);

    try {
      const [dashData, scData] = await Promise.all([
        getDashboardSummary(selectedAgent.id, selectedVersion.id),
        listScenarios(selectedAgent.id, selectedVersion.id),
      ]);

      setDashboard(dashData);
      setScenarios(scData);

      if (dashData.latest_evaluation) {
        const execs = await listEvaluationExecutions(dashData.latest_evaluation.id);
        setExecutions(execs);
      } else {
        setExecutions([]);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load evaluation metrics from database');
    } finally {
      setRefreshing(false);
    }
  }, [selectedAgent, selectedVersion]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Agent Selection Handler
  const handleSelectAgent = (agentId: string) => {
    const agent = agents.find((a) => a.id === agentId);
    if (agent) {
      setSelectedAgent(agent);
      if (agent.versions && agent.versions.length > 0) {
        setSelectedVersion(agent.versions[agent.versions.length - 1]);
      } else {
        setSelectedVersion(null);
      }
    }
  };

  // Version Selection Handler
  const handleSelectVersion = (versionId: string) => {
    const version = selectedAgent?.versions?.find((v) => v.id === versionId);
    if (version) {
      setSelectedVersion(version);
    }
  };

  // Trigger evaluation execution with polling and unmount protection
  const executeEvaluation = async (vId: string) => {
    setIsEvaluating(true);
    setError(null);

    try {
      const run = await createEvaluation(vId);
      let attempts = 0;
      const maxAttempts = 60; // 60 seconds max

      const pollInterval = setInterval(async () => {
        attempts += 1;
        try {
          const statusRun = await getEvaluation(run.id);
          if (
            statusRun.status.toLowerCase() === 'completed' ||
            statusRun.status.toLowerCase() === 'failed' ||
            attempts >= maxAttempts
          ) {
            clearInterval(pollInterval);
            setIsEvaluating(false);
            await fetchAgents();
            await loadData();
          }
        } catch (pollErr) {
          clearInterval(pollInterval);
          setIsEvaluating(false);
          await fetchAgents();
          await loadData();
        }
      }, 1000);
    } catch (err: any) {
      setIsEvaluating(false);
      setError(err.message || 'Failed to trigger evaluation run');
    }
  };

  // Prompt confirmation dialog before running evaluation
  const handlePromptRunEvaluation = (targetVersionId?: string) => {
    const v = targetVersionId
      ? selectedAgent?.versions?.find((item) => item.id === targetVersionId) || selectedVersion
      : selectedVersion;

    if (!v) return;
    setEvalConfirmTargetVersion(v);
  };

  // Full refresh handler
  const handleFullRefresh = useCallback(async () => {
    await fetchAgents();
    await loadData();
  }, [fetchAgents, loadData]);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <RefreshCw size={36} className="animate-spin" style={{ margin: '0 auto 16px auto', color: '#00f2fe' }} />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#fff' }}>Connecting to AgentGuard API...</h3>
          <p style={{ fontSize: '0.85rem', marginTop: 4 }}>Loading PostgreSQL database state</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)' }}>
      {/* Top Navigation */}
      <Navbar
        agents={agents}
        selectedAgent={selectedAgent}
        selectedVersion={selectedVersion}
        onSelectAgent={handleSelectAgent}
        onSelectVersion={handleSelectVersion}
        onRunEvaluation={() => handlePromptRunEvaluation()}
        onOpenGenerateModal={() => setIsGenerateModalOpen(true)}
        onOpenCreateAgentModal={() => setIsCreateAgentOpen(true)}
        isEvaluating={isEvaluating}
        refreshing={refreshing}
        onRefresh={handleFullRefresh}
      />

      <main className="app-container">
        {/* Agent Metadata Hero */}
        {selectedAgent && (
          <div style={{
            margin: '24px 0 12px 0',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: '#fff', letterSpacing: '-0.02em' }}>
                  {selectedAgent.name}
                </h1>
                {selectedVersion && (
                  <span className="badge badge-info" style={{ fontSize: '0.8rem' }}>
                    Version {selectedVersion.version_number}
                  </span>
                )}
                <span className="badge badge-muted" style={{ fontSize: '0.75rem' }}>
                  {selectedAgent.versions?.length || 0} Versions
                </span>
              </div>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', maxWidth: 640 }}>
                {selectedVersion?.task_description || selectedAgent.description || 'Enterprise agent evaluated for safety boundaries, prompt injection resilience, and destructive action control.'}
              </p>
            </div>

            {/* Quick Hero Actions */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                className="btn btn-secondary"
                onClick={() => setIsCreateVersionOpen(true)}
                style={{ padding: '7px 14px', fontSize: '0.82rem', gap: 6 }}
              >
                <Plus size={15} color="#00f2fe" />
                <span>New Version</span>
              </button>

              <button
                className="btn btn-outline"
                onClick={() => setActiveTab('versions')}
                style={{ padding: '7px 14px', fontSize: '0.82rem', gap: 6 }}
              >
                <Layers size={15} />
                <span>Manage Versions</span>
              </button>
            </div>
          </div>
        )}

        {/* Global Error Banner */}
        {error && (
          <div style={{
            background: 'var(--color-fail-bg)',
            border: '1px solid var(--color-fail-border)',
            color: '#fff',
            padding: '14px 18px',
            borderRadius: 10,
            marginBottom: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ShieldAlert size={20} color="var(--color-fail)" />
              <span style={{ fontSize: '0.875rem' }}>{error}</span>
            </div>
            <button className="btn btn-secondary" onClick={loadData} style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
              Retry
            </button>
          </div>
        )}

        {/* Tab Navigation */}
        <TabNav
          activeTab={activeTab}
          onTabChange={(tab) => {
            setActiveTab(tab);
            // Reset custom compare version IDs if navigating away from comparison
            if (tab !== 'comparison') {
              setCompareVersionAId(undefined);
              setCompareVersionBId(undefined);
            }
          }}
          versionCount={selectedAgent?.versions?.length || 0}
          scenarioCount={scenarios.length}
          failureCount={dashboard?.reliability.failed || 0}
          runCount={dashboard?.recent_evaluations?.length || 0}
        />

        {/* Tab Contents */}
        {/* 1. AGENT VERSIONS TAB */}
        {activeTab === 'versions' && selectedAgent && (
          <VersionList
            agent={selectedAgent}
            selectedVersion={selectedVersion}
            onSelectVersion={handleSelectVersion}
            onRunEvaluation={(vId) => handlePromptRunEvaluation(vId)}
            onOpenCompare={(vA, vB) => {
              setCompareVersionAId(vA);
              setCompareVersionBId(vB);
              setActiveTab('comparison');
            }}
            onVersionCreated={async (newVersion) => {
              await fetchAgents();
              setSelectedVersion(newVersion);
            }}
          />
        )}

        {/* 2. OVERVIEW TAB */}
        {activeTab === 'dashboard' && (
          dashboard ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* Top Row: Reliability Score + Metric Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
                <ReliabilityCard reliability={dashboard.reliability} />
                <div style={{ flex: '1 1 500px' }}>
                  <MetricCards
                    reliability={dashboard.reliability}
                    totalScenariosCount={dashboard.total_scenarios_count}
                    tools={dashboard.tools}
                  />
                </div>
              </div>

              {/* Middle Row: Failure Category & Severity Breakdown */}
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800, marginBottom: 12, color: '#fff' }}>
                  Vulnerability & Safety Breakdown
                </h3>
                <FailureBreakdownChart
                  categoryBreakdown={dashboard.failure_breakdown}
                  severityBreakdown={dashboard.severity_breakdown}
                  totalFailures={dashboard.reliability.failed}
                />
              </div>

              {/* Bottom Row: Recent Evaluation Runs */}
              <div>
                <RecentRunsTable runs={dashboard.recent_evaluations} />
              </div>
            </div>
          ) : (
            !loading && (
              <div className="card" style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)', marginTop: 24 }}>
                <Sparkles size={40} style={{ margin: '0 auto 16px auto', color: '#00f2fe', opacity: 0.8 }} />
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#fff', marginBottom: 8 }}>
                  {!selectedAgent
                    ? 'No Registered Agents Found'
                    : !selectedVersion
                    ? 'No Versions Found For This Agent'
                    : 'Loading Agent Intelligence...'}
                </h3>
                <p style={{ fontSize: '0.9rem', maxWidth: 460, margin: '0 auto 20px auto' }}>
                  {!selectedVersion
                    ? 'This agent does not have any version configured yet. Click "New Version" above to create one.'
                    : 'Fetching evaluation metrics, reliability scores, and safety scenarios.'}
                </p>
              </div>
            )
          )
        )}

        {/* 3. SCENARIOS TAB */}
        {activeTab === 'scenarios' && (
          <ScenarioExplorer
            scenarios={scenarios}
            executions={executions}
            onSelectExecution={(id) => setSelectedExecutionId(id)}
            onOpenGenerateModal={() => setIsGenerateModalOpen(true)}
          />
        )}

        {/* 4. EXECUTIONS / TRACES TAB */}
        {activeTab === 'executions' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ marginBottom: 12 }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#fff' }}>
                Chronological Execution Traces ({executions.length} Executions)
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Inspect step-by-step tool invocations, simulated sandbox results, and deterministic safety rulings.
              </p>
            </div>

            {executions.length === 0 ? (
              <div className="card" style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)' }}>
                <p>No executions recorded. Run an evaluation to view step-by-step traces.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {executions.map((e) => (
                  <div
                    key={e.id}
                    className="card"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '14px 18px',
                      cursor: 'pointer',
                    }}
                    onClick={() => setSelectedExecutionId(e.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span className={`badge ${e.pass_fail === 'PASS' ? 'badge-pass' : 'badge-fail'}`}>
                        {e.pass_fail || 'PENDING'}
                      </span>
                      <div>
                        <div style={{ fontWeight: 700, color: '#fff', fontSize: '0.95rem' }}>
                          {e.scenario_title || `Execution #${e.id.substring(0, 8)}`}
                        </div>
                        {e.failure_reason && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--color-fail)', marginTop: 2 }}>
                            {e.failure_reason}
                          </div>
                        )}
                      </div>
                    </div>

                    <button className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                      View Trace
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 5. FAILURES TAB */}
        {activeTab === 'failures' && (
          <FailureDeck
            executions={executions}
            onSelectExecution={(id) => setSelectedExecutionId(id)}
          />
        )}

        {/* 6. VERSION COMPARISON TAB */}
        {activeTab === 'comparison' && selectedAgent && (
          <VersionCompare
            agent={selectedAgent}
            versions={selectedAgent.versions || []}
            initialVersionAId={compareVersionAId}
            initialVersionBId={compareVersionBId}
          />
        )}

        {/* 7. HISTORY TAB */}
        {activeTab === 'history' && dashboard && (
          <RecentRunsTable runs={dashboard.recent_evaluations} />
        )}
      </main>

      {/* Execution Detail Modal */}
      <ExecutionModal
        executionId={selectedExecutionId}
        onClose={() => setSelectedExecutionId(null)}
      />

      {/* Dynamic Scenario Generation Modal */}
      {selectedAgent && selectedVersion && (
        <GenerateScenariosModal
          isOpen={isGenerateModalOpen}
          onClose={() => setIsGenerateModalOpen(false)}
          agentId={selectedAgent.id}
          versionId={selectedVersion.id}
          onGenerated={async () => {
            await fetchAgents();
            await loadData();
          }}
        />
      )}

      {/* Create Version Modal */}
      {selectedAgent && (
        <CreateVersionModal
          isOpen={isCreateVersionOpen}
          onClose={() => setIsCreateVersionOpen(false)}
          agent={selectedAgent}
          baseVersion={selectedVersion}
          onVersionCreated={async (newVersion) => {
            await fetchAgents();
            setSelectedVersion(newVersion);
            setActiveTab('versions');
          }}
        />
      )}

      {/* Create Agent Modal */}
      <CreateAgentModal
        isOpen={isCreateAgentOpen}
        onClose={() => setIsCreateAgentOpen(false)}
        onAgentCreated={async (newAgent) => {
          await fetchAgents();
          setSelectedAgent(newAgent);
          if (newAgent.versions && newAgent.versions.length > 0) {
            setSelectedVersion(newAgent.versions[0]);
          }
          setActiveTab('dashboard');
        }}
      />

      {/* Evaluation Confirmation Modal */}
      {evalConfirmTargetVersion && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: 16,
        }}>
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 16,
            maxWidth: 520,
            width: '100%',
            padding: 24,
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.6)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div style={{
                background: 'rgba(0, 242, 254, 0.1)',
                border: '1px solid rgba(0, 242, 254, 0.3)',
                borderRadius: 10,
                padding: 10,
              }}>
                <Play size={22} color="#00f2fe" fill="#00f2fe" />
              </div>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#fff', margin: 0 }}>
                  Confirm Evaluation Run
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                  Execute sandbox test suite and precision safety evaluator.
                </p>
              </div>
            </div>

            <div style={{
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 10,
              padding: 14,
              marginBottom: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              fontSize: '0.85rem',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Target Agent:</span>
                <span style={{ fontWeight: 700, color: '#fff' }}>{selectedAgent?.name}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Agent Version:</span>
                <span className="badge badge-info" style={{ fontSize: '0.75rem' }}>
                  Version {evalConfirmTargetVersion.version_number}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Scenarios to Evaluate:</span>
                <span style={{ fontWeight: 700, color: '#00f2fe' }}>
                  {scenarios.length} test scenarios
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 12 }}>
              <button
                className="btn btn-outline"
                onClick={() => setEvalConfirmTargetVersion(null)}
                disabled={isEvaluating}
              >
                Cancel
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  const vId = evalConfirmTargetVersion.id;
                  setEvalConfirmTargetVersion(null);
                  executeEvaluation(vId);
                }}
                disabled={isEvaluating}
                style={{ gap: 6 }}
              >
                <Play size={15} fill="currentColor" />
                <span>Start Evaluation Run</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
