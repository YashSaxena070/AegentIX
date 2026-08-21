import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { getExecutionDetail } from '../../api/evaluations';
import { ExecutionModel, ExecutionSummaryModel, AgentVersionModel } from '../../types';
import { ExecutionsList } from './ExecutionsList';
import { ExecutionTraceView } from './ExecutionTraceView';

interface ExecutionsPageProps {
  executions: ExecutionSummaryModel[];
  selectedExecutionId: string | null;
  onSelectExecution: (id: string | null) => void;
  selectedVersion: AgentVersionModel | null;
  onRunEvaluation: (scenarioIds?: string[]) => Promise<void> | void;
  isEvaluating: boolean;
}

export const ExecutionsPage: React.FC<ExecutionsPageProps> = ({
  executions,
  selectedExecutionId,
  onSelectExecution,
  selectedVersion,
  onRunEvaluation,
  isEvaluating,
}) => {
  const [executionDetail, setExecutionDetail] = useState<ExecutionModel | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedExecutionId) {
      setExecutionDetail(null);
      return;
    }

    let mounted = true;
    setLoading(true);
    setError(null);

    getExecutionDetail(selectedExecutionId)
      .then((data) => {
        if (mounted) setExecutionDetail(data);
      })
      .catch((err) => {
        if (mounted) setError(err.message || 'Failed to load execution details');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [selectedExecutionId]);

  // If an execution is selected, render the Stitch Trace View or loading/error
  if (selectedExecutionId) {
    if (loading) {
      return (
        <div style={{ padding: '80px 24px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <RefreshCw size={36} className="animate-spin" style={{ margin: '0 auto 16px auto', color: '#00f2fe' }} />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#fff', marginBottom: 4 }}>
            Loading Execution Trace...
          </h3>
          <p style={{ fontSize: '0.85rem' }}>Fetching chronological steps and simulated sandbox logs</p>
        </div>
      );
    }

    if (error) {
      return (
        <div style={{ padding: '60px 24px', textAlign: 'center', color: 'var(--color-fail)' }}>
          <ShieldAlert size={40} style={{ margin: '0 auto 16px auto' }} />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: 6 }}>Failed to Load Execution</h3>
          <p style={{ fontSize: '0.85rem', marginBottom: 16 }}>{error}</p>
          <button className="btn btn-secondary" onClick={() => onSelectExecution(null)}>
            Back to Executions List
          </button>
        </div>
      );
    }

    if (executionDetail) {
      return (
        <ExecutionTraceView
          execution={executionDetail}
          modelName={selectedVersion ? `Agent Version v${selectedVersion.version_number}` : 'gpt-4-turbo-1106'}
          onBackToList={() => onSelectExecution(null)}
          onReRunTrace={async (scId) => {
            await onRunEvaluation([scId]);
          }}
          isReRunning={isEvaluating}
        />
      );
    }
  }

  // Default: Executions list view
  return (
    <ExecutionsList
      executions={executions}
      onSelectExecution={(id) => onSelectExecution(id)}
      onRunEvaluation={() => onRunEvaluation()}
      isEvaluating={isEvaluating}
    />
  );
};
