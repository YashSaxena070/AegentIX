import { request } from './client';
import { DashboardSummaryModel, VersionComparisonModel } from '../types';

export async function getDashboardSummary(
  agentId: string,
  versionId: string,
): Promise<DashboardSummaryModel> {
  return request<DashboardSummaryModel>(`/agents/${agentId}/versions/${versionId}/dashboard`);
}

export async function compareVersions(
  agentId: string,
  versionAId: string,
  versionBId: string,
): Promise<VersionComparisonModel> {
  const query = `?version_a=${encodeURIComponent(versionAId)}&version_b=${encodeURIComponent(versionBId)}`;
  return request<VersionComparisonModel>(`/agents/${agentId}/compare${query}`);
}
