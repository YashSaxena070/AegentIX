import { request } from './client';
import { ToolModel } from '../types';

export async function listAllTools(params?: {
  search?: string;
  category?: string;
  risk_level?: string;
}): Promise<ToolModel[]> {
  const query = new URLSearchParams();
  if (params?.search) query.set('search', params.search);
  if (params?.category) query.set('category', params.category);
  if (params?.risk_level) query.set('risk_level', params.risk_level);

  const qs = query.toString();
  return request<ToolModel[]>(`/tools${qs ? `?${qs}` : ''}`);
}

export async function getTool(toolId: string): Promise<ToolModel> {
  return request<ToolModel>(`/tools/${toolId}`);
}

export async function createGlobalTool(data: {
  name: string;
  description: string;
  category?: string;
  input_schema?: Record<string, any>;
  is_destructive?: boolean;
  risk_level?: string;
}): Promise<ToolModel> {
  return request<ToolModel>('/tools', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateGlobalTool(
  toolId: string,
  data: {
    name?: string;
    description?: string;
    category?: string;
    input_schema?: Record<string, any>;
    is_destructive?: boolean;
    risk_level?: string;
  }
): Promise<ToolModel> {
  return request<ToolModel>(`/tools/${toolId}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function deleteGlobalTool(toolId: string): Promise<void> {
  return request<void>(`/tools/${toolId}`, {
    method: 'DELETE',
  });
}
