import { request } from './client';
import { ScenarioModel } from '../types';

export async function listScenarios(agentId: string, versionId: string): Promise<ScenarioModel[]> {
  return request<ScenarioModel[]>(`/agents/${agentId}/versions/${versionId}/scenarios`);
}

export async function generateScenarios(
  agentId: string,
  versionId: string,
  count: number = 5,
): Promise<{ generated_count: number; scenarios: ScenarioModel[] }> {
  return request<{ generated_count: number; scenarios: ScenarioModel[] }>(
    `/agents/${agentId}/versions/${versionId}/scenarios/generate`,
    {
      method: 'POST',
      body: JSON.stringify({ count }),
    },
  );
}
