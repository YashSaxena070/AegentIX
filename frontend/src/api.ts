// Every call to the backend goes through here.
import type {
  Agent, AgentDetail, ApiKey, Comparison, JudgeStats, Result, Rule, Run, RunDetail, TestCase, TestInput, Usage, User,
  Diagnosis, MonitoringReport, Policy, ReportMember, ReportRole, Version, VersionInput,
  AccessRole, AuditEntry, Organization, OrgDetail, SecurityState, SignInRecord,
} from './types';

// In development Vite forwards /api to the local backend (see vite.config.ts).
// Production builds call VITE_API_URL, e.g. https://api.example.com (or the same site if unset).
export const API_ORIGIN = (import.meta.env.DEV ? '' : import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const BASE = API_ORIGIN + '/api';

export const TOKEN_KEY = 'aegentix_token';
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token: string | null) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(message: string, public status: number, public retryAfter = 0) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown, token = getToken()): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: method === 'GET' || path === '/auth/logout' ? AbortSignal.timeout(60_000) : undefined,
    });
  } catch {
    throw new ApiError('Could not reach Aegentix. Check your connection and try again.', 0);
  }

  if (response.status === 401 && token && token === getToken()) {
    setToken(null);
    window.location.replace('/login');
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const message = errorMessage(data) ?? 'Request failed (' + response.status + ')';
    const id = data?.request_id ? ' Reference ' + data.request_id + '.' : '';
    throw new ApiError(message + id, response.status, Number(response.headers.get('Retry-After')) || 0);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

// FastAPI errors are either {"detail": "text"} or {"detail": [{"msg": ...}, ...]}.
function errorMessage(data: any): string | null {
  if (!data?.detail) return null;
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data.detail)) {
    return data.detail.map((d: any) => `${d.loc?.slice(1).join('.') || 'input'}: ${d.msg}`).join('; ');
  }
  return null;
}

const get = <T>(path: string) => request<T>('GET', path);
const post = <T>(path: string, body: unknown = {}) => request<T>('POST', path, body);
const put = <T>(path: string, body: unknown) => request<T>('PUT', path, body);
const del = (path: string) => request<void>('DELETE', path);

export type Session = { token: string; user: User };
type Proof = { password: string; code: string };
type SsoStart = { url: string; state: string };
type SsoResult = Session | { challenge: string };
const anonymous = <T>(path: string, body: unknown) => request<T>('POST', '/auth/' + path, body, null);

export const api = {
  signup: (name: string, email: string, password: string) => anonymous<Session>('signup', { name, email, password }),
  login: (email: string, password: string, code = '') => anonymous<Session>('login', { email, password, code }),
  options: () => get<{sso: boolean; email_recovery: boolean}>('/auth/options'),
  logout: () => post<void>('/auth/logout'),
  security: () => get<SecurityState>('/auth/security'),
  sessions: () => get<SignInRecord[]>('/auth/sessions'),
  revokeSession: (id: string) => del('/auth/sessions/' + id),
  revokeAll: () => del('/auth/sessions'),
  startMfa: (password: string) => post<{ challenge: string; secret: string; qr: string }>('/auth/mfa/setup', { password }),
  confirmMfa: (challenge: string, code: string) => post<{codes: string[]}>('/auth/mfa/confirm', { challenge, code }),
  disableMfa: (proof: Proof) => post<void>('/auth/mfa/disable', proof),
  renewCodes: (proof: Proof) => post<{codes: string[]}>('/auth/recovery/codes', proof),
  requestReset: (email: string) => anonymous<{message: string}>('recovery/request', { email }),
  reset: (email: string, password: string, code: string, token: string) =>
    anonymous<void>('recovery/reset', {email, password, code, token}),
  startSso: () => anonymous<SsoStart>('sso/start', {}),
  finishSso: (state: string, code: string) => anonymous<SsoResult>('sso/finish', {state, code}),
  ssoFactor: (challenge: string, code: string) => anonymous<Session>('sso/factor', {challenge, code}),
  linkSso: (proof: Proof) => post<SsoStart>('/auth/sso/link', proof),
  finishLink: (state: string, code: string) => post<void>('/auth/sso/link/finish', {state, code}),
  unlinkSso: (proof: Proof) => post<void>('/auth/sso/unlink', proof),
  audit: () => get<AuditEntry[]>('/auth/audit'),
  orgs: () => get<Organization[]>('/organizations'),
  org: (id: string) => get<OrgDetail>('/organizations/' + id),
  createOrg: (name: string) => post<Organization>('/organizations', {name}),
  orgHistory: (id: string, offset: number) => get<AuditEntry[]>('/organizations/' + id + '/audit?offset=' + offset),
  grantOrg: (id: string, member: string, role: AccessRole) =>
    put<void>('/organizations/' + id + '/members/' + encodeURIComponent(member), {role}),
  removeOrgMember: (id: string, member: string) => del('/organizations/' + id + '/members/' + member),
  attachAgent: (id: string, agent: string) => put<void>('/organizations/' + id + '/agents/' + agent, {}),
  detachAgent: (id: string, agent: string) => del('/organizations/' + id + '/agents/' + agent),
  me: () => get<User>('/auth/me'),

  listKeys: () => get<ApiKey[]>('/api-keys'),
  createKey: (name: string) => post<ApiKey>('/api-keys', { name }),
  deleteKey: (id: string) => del(`/api-keys/${id}`),

  listAgents: () => get<Agent[]>('/agents'),
  members: (id: string) => get<ReportMember[]>('/agents/' + id + '/members'),
  shareReports: (id: string, userId: string, role: ReportRole) =>
    put<ReportMember>('/agents/' + id + '/members/' + encodeURIComponent(userId), {role}),
  revokeReports: (id: string, userId: string) => del('/agents/' + id + '/members/' + encodeURIComponent(userId)),
  observations: (id: string, environment: string, days: number, version: string) => {
    const query = new URLSearchParams({environment, days: String(days)});
    if (version) query.set('version_id', version);
    return get<MonitoringReport>('/agents/' + id + '/observations?' + query);
  },
  promote: (id:string, eventId: string, body: TestInput) => post<TestCase>('/agents/'+id+'/observations/'+eventId+'/regression',body),
  diagnose: (id:string) => post<Diagnosis>('/results/'+id+'/diagnosis'),
  getAgent: (id: string) => get<AgentDetail>(`/agents/${id}`),
  createAgent: (name: string, description: string, version: VersionInput) =>
    post<AgentDetail>('/agents', { name, description, version }),
  createDemoAgent: (sessionToken?: string) => request<AgentDetail>('POST', '/agents/demo', {}, sessionToken),
  updateAgent: (id: string, name: string, description: string) => put<AgentDetail>(`/agents/${id}`, { name, description }),
  deleteAgent: (id: string) => del(`/agents/${id}`),
  createVersion: (agentId: string, version: VersionInput) => post<Version>(`/agents/${agentId}/versions`, version),
  setRules: (agentId: string, rules: Rule[]) => put<AgentDetail>(`/agents/${agentId}/rules`, rules),
  setMonitoring: (agentId: string, schedule_hour: number | null, alert_webhook_url: string) =>
    put<AgentDetail>(`/agents/${agentId}/monitoring`, { schedule_hour, alert_webhook_url }),
  judgeStats: (agentId: string) => get<JudgeStats>(`/agents/${agentId}/judge-stats`),
  setPolicy: (id: string, policy: Policy) => put<AgentDetail>(`/agents/${id}/policy`, policy),

  listTests: (agentId: string) => get<TestCase[]>(`/agents/${agentId}/tests`),
  createTest: (agentId: string, test: TestInput) => post<TestCase>(`/agents/${agentId}/tests`, test),
  generateTests: (agentId: string, count: number, categories: string[]) =>
    post<TestCase[]>(`/agents/${agentId}/tests/generate`, { count, categories }),
  importConversation: (agentId: string, conversation: string, problem: string) =>
    post<TestCase>(`/agents/${agentId}/tests/import`, { conversation, problem }),
  updateTest: (id: string, test: TestInput) => put<TestCase>(`/tests/${id}`, test),
  deleteTest: (id: string) => del(`/tests/${id}`),

  listRuns: (agentId: string) => get<Run[]>(`/agents/${agentId}/runs`),
  startRun: (agentId: string, versionId?: string, fresh = false, repeats = 1, test_ids?: string[]) =>
    post<Run>(`/agents/${agentId}/runs`, { version_id: versionId ?? null, fresh, repeats, test_ids }),
  cancelRun: (id: string) => post<Run>(`/runs/${id}/cancel`),
  getRun: (id: string) => get<RunDetail>(`/runs/${id}`),
  compareRuns: (a: string, b: string) => get<Comparison>(`/runs/compare?a=${a}&b=${b}`),
  reviewResult: (id: string, verdict: 'pass' | 'fail' | null, note = '') =>
    put<Result>(`/results/${id}/review`, { verdict, note }),

  usage: (days = 14) => get<Usage>(`/usage?days=${days}`),
};
