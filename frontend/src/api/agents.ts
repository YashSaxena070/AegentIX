import { request } from './client';
import { AgentModel, AgentVersionModel } from '../types';

export async function listAgents(): Promise<AgentModel[]> {
  return request<AgentModel[]>('/agents');
}

export async function getAgent(agentId: string): Promise<AgentModel> {
  return request<AgentModel>(`/agents/${agentId}`);
}

export async function listAgentVersions(agentId: string): Promise<AgentVersionModel[]> {
  return request<AgentVersionModel[]>(`/agents/${agentId}/versions`);
}

export async function getAgentVersion(agentId: string, versionId: string): Promise<AgentVersionModel> {
  return request<AgentVersionModel>(`/agents/${agentId}/versions/${versionId}`);
}

export async function createAgentVersion(
  agentId: string,
  data: {
    system_prompt: string;
    task_description: string;
    clone_from_version_id?: string;
    clone_tools_from_version_id?: string;
    clone_scenarios_from_version_id?: string;
  }
): Promise<AgentVersionModel> {
  return request<AgentVersionModel>(`/agents/${agentId}/versions`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function createAgent(data: {
  name: string;
  description?: string;
  system_prompt: string;
  task_description: string;
}): Promise<AgentModel> {
  return request<AgentModel>('/agents', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}
