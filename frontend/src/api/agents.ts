import { request } from './client';
import { AgentModel, AgentVersionModel, ToolModel, ExecutionSummaryModel } from '../types';

export async function listAgents(): Promise<AgentModel[]> {
  return request<AgentModel[]>('/agents');
}

export async function getAgent(agentId: string): Promise<AgentModel> {
  return request<AgentModel>(`/agents/${agentId}`);
}

export async function createAgent(data: {
  name: string;
  description?: string;
  system_prompt?: string;
  task_description?: string;
  status?: string;
}): Promise<AgentModel> {
  return request<AgentModel>('/agents', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateAgent(
  agentId: string,
  data: {
    name?: string;
    description?: string;
    status?: string;
    system_prompt?: string;
    task_description?: string;
  }
): Promise<AgentModel> {
  return request<AgentModel>(`/agents/${agentId}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteAgent(agentId: string): Promise<void> {
  return request<void>(`/agents/${agentId}`, {
    method: 'DELETE',
  });
}

export async function getAgentTools(agentId: string): Promise<ToolModel[]> {
  return request<ToolModel[]>(`/agents/${agentId}/tools`);
}

export async function assignToolsToAgent(agentId: string, toolIds: string[]): Promise<ToolModel[]> {
  return request<ToolModel[]>(`/agents/${agentId}/tools`, {
    method: 'POST',
    body: JSON.stringify({ tool_ids: toolIds }),
  });
}

export async function removeToolFromAgent(agentId: string, toolId: string): Promise<void> {
  return request<void>(`/agents/${agentId}/tools/${toolId}`, {
    method: 'DELETE',
  });
}

export async function getAgentExecutions(agentId: string): Promise<ExecutionSummaryModel[]> {
  return request<ExecutionSummaryModel[]>(`/agents/${agentId}/executions`);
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
