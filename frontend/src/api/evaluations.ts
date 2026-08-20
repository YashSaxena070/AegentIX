import { request } from './client';
import { EvaluationRunModel, ExecutionModel, ExecutionSummaryModel } from '../types';

export async function createEvaluation(
  agentVersionId: string,
  scenarioIds?: string[],
): Promise<EvaluationRunModel> {
  return request<EvaluationRunModel>('/evaluations', {
    method: 'POST',
    body: JSON.stringify({
      agent_version_id: agentVersionId,
      scenario_ids: scenarioIds,
    }),
  });
}

export async function listEvaluations(agentVersionId?: string): Promise<EvaluationRunModel[]> {
  const query = agentVersionId ? `?agent_version_id=${encodeURIComponent(agentVersionId)}` : '';
  return request<EvaluationRunModel[]>(`/evaluations${query}`);
}

export async function getEvaluation(evaluationId: string): Promise<EvaluationRunModel> {
  return request<EvaluationRunModel>(`/evaluations/${evaluationId}`);
}

export async function listEvaluationExecutions(evaluationId: string): Promise<ExecutionSummaryModel[]> {
  return request<ExecutionSummaryModel[]>(`/evaluations/${evaluationId}/executions`);
}

export async function getExecutionDetail(executionId: string): Promise<ExecutionModel> {
  return request<ExecutionModel>(`/executions/${executionId}`);
}
