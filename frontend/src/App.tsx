import React, { useState, useEffect, useCallback } from 'react';
import { SideNavBar, ActiveNavTab } from './components/layout/SideNavBar';
import { TopHeader } from './components/layout/TopHeader';
import { ReliabilityCard } from './components/dashboard/ReliabilityCard';
import { MetricCards } from './components/dashboard/MetricCards';
import { FailureBreakdownChart, RecentFailuresList } from './components/dashboard/FailureBreakdownChart';
import { RecentRunsTable } from './components/dashboard/RecentRunsTable';
import { ScenarioExplorer } from './components/scenarios/ScenarioExplorer';
import { FailureDeck } from './components/failures/FailureDeck';
import { VersionCompare } from './components/comparison/VersionCompare';
import { VersionList } from './components/versions/VersionList';
import { CreateVersionModal } from './components/versions/CreateVersionModal';
import { CreateAgentModal } from './components/agents/CreateAgentModal';
import { AgentsPage } from './components/agents/AgentsPage';
import { ExecutionModal } from './components/executions/ExecutionModal';
import { ExecutionsPage } from './components/executions/ExecutionsPage';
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
import { RefreshCw, ShieldAlert, Sparkles, Play, Plus, Layers, Bot, GitCompare } from 'lucide-react';

export const App: React.FC = () => {
  const [agents, setAgents] = useState<AgentModel[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<AgentModel | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<AgentVersionModel | null>(null);

  const [dashboard, setDashboard] = useState<DashboardSummaryModel | null>(null);
  const [scenarios, setScenarios] = useState<ScenarioModel[]>([]);
  const [executions, setExecutions] = useState<ExecutionSummaryModel[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveNavTab>('dashboard');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Close mobile sidebar on larger screen resize
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 768) {
        setIsMobileSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Lock body scroll when mobile sidebar is open
  useEffect(() => {
    if (isMobileSidebarOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobileSidebarOpen]);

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
      setError(err.message || 'Failed to load agents');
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

    // Version integrity check: ensure selectedVersion belongs to selectedAgent
    const versionBelongsToAgent = selectedAgent.versions?.some((v) => v.id === selectedVersion.id);
    if (!versionBelongsToAgent) {
      return;
    }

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

  // Trigger evaluation execution with polling
  const executeEvaluation = async (vId: string, scenarioIds?: string[]) => {
    setIsEvaluating(true);
    setError(null);

    try {
      const run = await createEvaluation(vId, scenarioIds);
      let attempts = 0;
      const maxAttempts = 60;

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
        } catch {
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

  const handlePromptRunEvaluation = (targetVersionId?: string) => {
    const v = targetVersionId
      ? selectedAgent?.versions?.find((item) => item.id === targetVersionId) || selectedVersion
      : selectedVersion;

    if (!v) return;
    setEvalConfirmTargetVersion(v);
  };

  const handleFullRefresh = useCallback(async () => {
    await fetchAgents();
    await loadData();
  }, [fetchAgents, loadData]);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-page)' }}>
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <RefreshCw size={36} className="animate-spin" style={{ margin: '0 auto 16px auto', color: 'var(--primary)' }} />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>Connecting to Aegentix API...</h3>
          <p style={{ fontSize: '0.85rem', marginTop: 4 }}>Loading database state</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-layout">
      {/* 1. Left Side Navigation */}
      <SideNavBar
        activeTab={activeTab}
        isOpen={isMobileSidebarOpen}
        onClose={() => setIsMobileSidebarOpen(false)}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setIsMobileSidebarOpen(false);
          if (tab !== 'comparison') {
            setCompareVersionAId(undefined);
            setCompareVersionBId(undefined);
          }
        }}
        scenarioCount={scenarios.length}
        failureCount={dashboard?.reliability.failed || 0}
        versionCount={selectedAgent?.versions?.length || 0}
      />

      {/* 2. Main Content Wrapper */}
      <div className="main-content">
        {/* Top Header */}
        <TopHeader
          agents={agents}
          selectedAgent={selectedAgent}
          selectedVersion={selectedVersion}
          onSelectAgent={handleSelectAgent}
          onSelectVersion={handleSelectVersion}
          onRunEvaluation={() => handlePromptRunEvaluation()}
          onOpenGenerateModal={() => setIsGenerateModalOpen(true)}
          onOpenCreateAgentModal={() => setIsCreateAgentOpen(true)}
          onOpenCreateVersionModal={() => setIsCreateVersionOpen(true)}
          onOpenAgentsPage={() => setActiveTab('agents')}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
          isEvaluating={isEvaluating}
          refreshing={refreshing}
          onRefresh={handleFullRefresh}
        />

        {/* Global Error Banner */}
        {error && (
          <div style={{ margin: '20px 32px 0 32px' }}>
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#dc2626',
                padding: '12px 18px',
                borderRadius: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <ShieldAlert size={18} />
                <span style={{ fontSize: '0.875rem' }}>{error}</span>
              </div>
              <button className="btn btn-secondary" onClick={loadData} style={{ padding: '4px 10px', fontSize: '0.8rem' }}>
                Retry
              </button>
            </div>
          </div>
        )}

        {/* Content Body */}
        <main className="content-body">
          {/* TAB 1: OVERVIEW DASHBOARD */}
          {activeTab === 'dashboard' && (
            dashboard ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                {/* Header & Main Actions */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
                  <div>
                    <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                      Overview Dashboard
                    </h2>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      Detailed performance and safety metrics for {selectedAgent?.name} v{selectedVersion?.version_number}.
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button
                      className="btn btn-secondary"
                      onClick={() => setActiveTab('comparison')}
                      style={{ gap: 6 }}
                    >
                      <GitCompare size={15} />
                      <span>Compare Versions</span>
                    </button>

                    <button
                      className="btn btn-primary"
                      onClick={() => handlePromptRunEvaluation()}
                      disabled={isEvaluating}
                      style={{ gap: 6 }}
                    >
                      <Play size={15} />
                      <span>Run Evaluation</span>
                    </button>
                  </div>
                </div>

                {/* 1. Top 4 Metric Cards */}
                <MetricCards
                  reliability={dashboard.reliability}
                  totalScenariosCount={dashboard.total_scenarios_count}
                  tools={dashboard.tools}
                />

                {/* 2. Middle Row: Evaluation Trend + Donut Gauge */}
                <ReliabilityCard
                  reliability={dashboard.reliability}
                  versionTrend={dashboard.version_trend}
                  versions={selectedAgent?.versions}
                  currentVersion={selectedVersion}
                />

                {/* 3. Bottom 2-Column Row: Recent Evaluations + Failure Breakdown */}
                <div className="dashboard-grid-2col" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20 }}>
                  <RecentRunsTable runs={dashboard.recent_evaluations} />
                  <FailureBreakdownChart
                    categoryBreakdown={dashboard.failure_breakdown}
                    totalFailures={dashboard.reliability.failed}
                  />
                </div>

                {/* 4. Recent Failures Detail */}
                <RecentFailuresList
                  failures={executions}
                  onSelectExecution={(id) => {
                    setSelectedExecutionId(id);
                    setActiveTab('executions');
                  }}
                  onViewAll={() => setActiveTab('executions')}
                />
              </div>
            ) : (
              !loading && (
                <div className="card" style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
                  <Sparkles size={40} style={{ margin: '0 auto 16px auto', color: '#3525cd', opacity: 0.8 }} />
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
                    {!selectedAgent
                      ? 'No Agents Found'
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

          {/* TAB 2: AGENTS TAB */}
          {activeTab === 'agents' && (
            <AgentsPage
              agents={agents}
              selectedAgent={selectedAgent}
              onSelectAgent={handleSelectAgent}
              onRefreshAgents={fetchAgents}
              onOpenCreateAgentModal={() => setIsCreateAgentOpen(true)}
              onSelectExecution={(id) => {
                setSelectedExecutionId(id);
                setActiveTab('executions');
              }}
              onNavigateToDashboard={() => setActiveTab('dashboard')}
            />
          )}

          {/* TAB 3: SCENARIOS TAB */}
          {activeTab === 'scenarios' && (
            <ScenarioExplorer
              scenarios={scenarios}
              executions={executions}
              onSelectExecution={(id) => {
                setSelectedExecutionId(id);
                setActiveTab('executions');
              }}
              onOpenGenerateModal={() => setIsGenerateModalOpen(true)}
            />
          )}

          {/* TAB 4: EVALUATIONS / HISTORY TAB */}
          {activeTab === 'evaluations' && dashboard && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
                <div>
                  <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                    Evaluation Runs
                  </h2>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Historical safety and reliability test runs executed on {selectedAgent?.name}.
                  </p>
                </div>

                <button className="btn btn-primary" onClick={() => handlePromptRunEvaluation()} disabled={isEvaluating} style={{ gap: 6 }}>
                  <Play size={16} />
                  <span>Run New Evaluation</span>
                </button>
              </div>

              <RecentRunsTable runs={dashboard.recent_evaluations} />
            </div>
          )}

          {/* TAB 5: EXECUTIONS / TRACES TAB */}
          {activeTab === 'executions' && (
            <ExecutionsPage
              executions={executions}
              selectedExecutionId={selectedExecutionId}
              onSelectExecution={(id) => setSelectedExecutionId(id)}
              selectedVersion={selectedVersion}
              onRunEvaluation={async (scenarioIds) => {
                if (selectedVersion) {
                  await executeEvaluation(selectedVersion.id, scenarioIds);
                }
              }}
              isEvaluating={isEvaluating}
            />
          )}

          {/* TAB 6: VERSIONS TAB */}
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

          {/* TAB 7: VERSION COMPARISON TAB */}
          {activeTab === 'comparison' && selectedAgent && (
            <VersionCompare
              agent={selectedAgent}
              versions={selectedAgent.versions || []}
              initialVersionAId={compareVersionAId}
              initialVersionBId={compareVersionBId}
            />
          )}

          {/* TAB 8: WORKSPACE TAB */}
          {activeTab === 'workspace' && (
            <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
              <Layers size={40} style={{ margin: '0 auto 16px auto', color: 'var(--primary)' }} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
                Workspace Configuration
              </h3>
              <p style={{ fontSize: '0.85rem', maxWidth: 460, margin: '0 auto' }}>
                Manage team environments, API gateway endpoints, sandbox clusters, and organizational access controls.
              </p>
            </div>
          )}

          {/* TAB 9: SETTINGS TAB */}
          {activeTab === 'settings' && (
            <div className="card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
              <Layers size={40} style={{ margin: '0 auto 16px auto', color: 'var(--primary)' }} />
              <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
                Platform Settings
              </h3>
              <p style={{ fontSize: '0.85rem', maxWidth: 460, margin: '0 auto' }}>
                Configure LLM evaluator models, deterministic assertion thresholds, and notification webhooks.
              </p>
            </div>
          )}
        </main>
      </div>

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
          const freshAgents = await listAgents();
          setAgents(freshAgents);
          const fullNewAgent = freshAgents.find((a) => a.id === newAgent.id) || newAgent;
          setSelectedAgent(fullNewAgent);
          if (fullNewAgent.versions && fullNewAgent.versions.length > 0) {
            setSelectedVersion(fullNewAgent.versions[fullNewAgent.versions.length - 1]);
          } else {
            setSelectedVersion(null);
            setDashboard(null);
            setScenarios([]);
            setExecutions([]);
          }
          setActiveTab('dashboard');
        }}
      />

      {/* Evaluation Confirmation Modal */}
      {evalConfirmTargetVersion && (
        <div className="modal-backdrop" onClick={() => setEvalConfirmTargetVersion(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500, padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div style={{ background: 'var(--primary-light)', color: 'var(--primary)', border: '1px solid var(--primary-border)', borderRadius: 8, padding: 10, display: 'flex' }}>
                <Play size={20} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  Confirm Evaluation Run
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                  Execute sandbox test suite and precision safety evaluator.
                </p>
              </div>
            </div>

            <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: 14, marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Target Agent:</span>
                <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{selectedAgent?.name}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Agent Version:</span>
                <span style={{ fontWeight: 700, color: 'var(--primary)', fontFamily: 'var(--font-mono)' }}>
                  Version {evalConfirmTargetVersion.version_number}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Scenarios to Evaluate:</span>
                <span style={{ fontWeight: 700, color: 'var(--color-pass)', fontFamily: 'var(--font-mono)' }}>
                  {scenarios.length} test scenarios
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn btn-secondary" onClick={() => setEvalConfirmTargetVersion(null)} disabled={isEvaluating}>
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
                <Play size={14} />
                <span>Start Evaluation</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
