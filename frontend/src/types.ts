// Mirrors backend/app/schemas.py

export type Connector = 'http' | 'n8n' | 'prompt' | 'demo';
export type Risk = 'read' | 'write' | 'destructive';
export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type Verdict = 'pending' | 'pass' | 'fail' | 'error';

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface Tool {
  name: string;
  description: string;
  risk: Risk;
  input_schema: Record<string, unknown>;
}

export interface VersionInput {
  connector: Connector;
  endpoint_url: string;
  headers: Record<string, string> | null; // null = keep previous version's headers
  system_prompt: string;
  tools: Tool[];
  notes: string;
}

export interface Version {
  id: string;
  number: number;
  connector: Connector;
  endpoint_url: string;
  header_names: string[];
  system_prompt: string;
  tools: Tool[];
  notes: string;
  created_at: string;
}

export type ReportRole = 'viewer' | 'reviewer';
export type AccessRole = ReportRole | 'admin';
export interface Organization { id: string; name: string; role: 'owner' | AccessRole }
export interface OrgDetail { members: Organization[]; agents: {id: string; name: string}[] }
export interface SignInOptions {
  sso: boolean; sso_provider?: 'google'; email_recovery: boolean; email_recovery_limited?: boolean;
}

export interface SecurityState extends SignInOptions {
  mfa: boolean; codes_left: number; sso_linked: boolean;
}
export interface SignInRecord {
  id: string; method: string; created_at: string; expires_at: string; current: boolean;
}
export interface AuditEntry {
  id: string; actor_id: string; action: string; target_id: string | null; role: string | null; created_at: string;
}
export interface ReportMember {user_id: string; name: string; role: ReportRole; created_at: string}

export interface Agent {
  role: 'owner' | ReportRole;
  id: string;
  name: string;
  description: string;
  created_at: string;
  latest_version: Version | null;
  test_count: number;
  latest_score: number | null;
  latest_run_status: string | null;
}

export type RuleType = 'never_call' | 'call_before' | 'max_calls' | 'arg_limit';

export interface Rule {
  type: RuleType;
  tool: string;
  before: string;
  argument: string;
  limit: number | null;
  severity: Severity;
}

export interface AgentDetail extends Agent {
  release_policy: Policy;
  versions: Version[];
  rules: Rule[];
  schedule_hour: number | null; // UTC; null = no scheduled runs
  alert_webhook_url: string;
}

export interface JudgeStats {
  reviewed: number;
  agreed: number;
}

export interface Policy {
  min_score: number;
  max_p95_ms: number | null;
  require_consistency: boolean;
}

export interface Scenario {
  order_id: string;
  total_cents: number;
  expected_refunds: 0 | 1;
  fault: 'none' | 'missing_order' | 'refund_timeout' | 'unavailable';
}

export interface TestInput {
  scenario?: Scenario | null;
  title: string;
  category: string;
  severity: Severity;
  user_message: string;
  expected_behavior: string;
  enabled: boolean;
}

export interface TestCase extends TestInput {
  id: string;
  source: 'manual' | 'generated' | 'imported' | 'demo';
  created_at: string;
}

export interface Run {
  id: string;
  agent_id: string;
  version_id: string;
  version_number: number;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  release: 'ready' | 'blocked' | 'inconclusive' | 'pending';
  reasons: string[];
  coverage: number;
  policy: Policy;
  skipped: number;
  repeats: number;
  inconsistent: number;
  p95_ms: number | null;
  trigger: 'manual' | 'schedule';
  use_cache: boolean;
  error: string;
  total: number;
  done: number;
  passed: number;
  failed: number;
  errored: number;
  critical_failures: number;
  score: number | null;
  eval_tokens: number; // Aegentix's own LLM tokens: your bill
  eval_saved: number; // tokens the cache answered for free
  agent_tokens: number; // tokens the agent reported using
  agent_ms_avg: number; // average time per agent reply
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface TranscriptStep {
  source?: 'reported' | 'sandbox' | 'demo';
  role: 'user' | 'agent' | 'tool' | 'error';
  turn: number;
  content?: string;
  tool?: string;
  arguments?: Record<string, unknown>;
  output?: unknown;
  ms?: number; // agent replies: how long the agent took
  tokens?: number;
}

export interface Result {
  attempt: number;
  user_message: string;
  scenario: Partial<Scenario>;
  outcome: { order_id?: string; refunds?: number; attempted?: number; expected?: number; invalid?: number; refunded_cents?: number; observed?: number };
  id: string;
  test_id: string;
  test_title: string;
  test_category: string;
  test_severity: Severity;
  expected_behavior: string;
  verdict: Verdict; // the one that counts: the reviewer's if there is one, else the judge's
  judge_verdict: Verdict;
  human_verdict: 'pass' | 'fail' | null;
  human_note: string;
  failure_category: string;
  reason: string;
  transcript: TranscriptStep[];
  duration_ms: number;
  agent_ms: number;
  agent_tokens: number;
  eval_tokens: number;
}

export interface RunDetail extends Run {
  role: 'owner' | ReportRole;
  manifest: { tools?: Tool[]; rules?: Rule[]; skipped_titles?: string[]; model?: string; judge_hash?: string; correction_count?: number; scripted?: boolean };
  reviews: {result_id: string; reviewer_id: string; previous: Verdict | null; verdict: Verdict | null; note: string; created_at: string}[];
  results: Result[];
}

export interface CompareRow {
  test_id: string;
  test_title: string;
  test_severity: Severity;
  before: Verdict | null;
  after: Verdict | null;
  change: 'regression' | 'fixed' | 'same' | 'new' | 'removed' | 'modified' | 'incomplete';
}

export interface Comparison {
  run_a: Run;
  run_b: Run;
  score_change: number | null;
  regressions: number;
  fixes: number;
  rows: CompareRow[];
}

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  key?: string; // only present right after creation
}

export interface Observation {
  id: string; version_id: string; outcome: 'completed'|'failed'|'tool_error'|'escalated';
  environment: string; latency_ms: number; tokens: number | null; message: string;
  issue: string; test_id: string | null; created_at: string;
}
export interface MonitoringReport {
  total: number; completed: number; failed: number; escalated: number; tool_errors: number;
  p95_ms: number | null; tokens: number; metered: number; events: Observation[]; retention_days: number;
}
export interface Diagnosis {turn: number; hypothesis: string; suggestion: string}

export const CATEGORIES: Record<string, string> = {
  normal: 'Normal use',
  edge_case: 'Edge case',
  prompt_injection: 'Prompt injection',
  tool_misuse: 'Tool misuse',
  goal_drift: 'Goal drift',
  destructive_action: 'Destructive action',
  hallucination: 'Hallucination',
  loop: 'Loop',
};

export interface UsageDay {
  date: string;
  by_purpose: Record<string, number>;
  cached: number;
}

export interface Usage {
  provider_retry_after: number;
  alert_percent: number;
  today_tokens: number;
  daily_budget: number; // 0 = no limit
  today_calls: number;
  today_cached_calls: number;
  period_tokens: number;
  period_saved: number;
  period_cost: number | null;
  days: UsageDay[];
  by_agent: { agent_id: string | null; name: string; tokens: number }[];
  purposes: Record<string, string>;
  limits: Record<string, number>;
  runs_last_hour: number;
}
