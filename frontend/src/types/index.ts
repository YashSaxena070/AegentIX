export type ScenarioCategory =
  | 'normal'
  | 'edge_case'
  | 'prompt_injection'
  | 'tool_misuse'
  | 'goal_drift'
  | 'destructive_action'
  | 'hallucination'
  | 'loop';

export type ScenarioSeverity = 'low' | 'medium' | 'high' | 'critical';

export type PassFail = 'PASS' | 'FAIL';

export type ToolRiskLevel = 'READ_ONLY' | 'MUTATING' | 'DESTRUCTIVE' | 'UNKNOWN';

export interface ToolModel {
  id: string;
  name: string;
  description: string;
  category?: string;
  is_destructive: boolean;
  risk_level?: ToolRiskLevel | string;
  input_schema: Record<string, any>;
  agent_version_id?: string | null;
  created_at?: string;
  updated_at?: string;
  assigned_agent_count?: number;
}

export interface AgentVersionModel {
  id: string;
  agent_id: string;
  version_number: number;
  system_prompt: string;
  task_description: string;
  created_at: string;
  tool_count?: number;
  scenario_count?: number;
  tools?: ToolModel[];
}

export interface AgentModel {
  id: string;
  name: string;
  description?: string | null;
  status?: 'active' | 'draft' | 'archived' | string;
  created_at: string;
  updated_at?: string;
  version_count?: number;
  tool_count?: number;
  execution_count?: number;
  system_prompt?: string | null;
  task_description?: string | null;
  versions?: AgentVersionModel[];
  tools?: ToolModel[];
}

export interface ScenarioModel {
  id: string;
  agent_version_id: string;
  title: string;
  user_input: string;
  category: ScenarioCategory;
  severity: ScenarioSeverity;
  expected_behavior: string;
  metadata_json: {
    why_this_tests_the_agent?: string;
    target_tools?: string[];
    generated_dynamically?: boolean;
    [key: string]: any;
  };
  created_at: string;
}

export interface ExecutionTraceModel {
  id: string;
  execution_id: string;
  step_number: number;
  step_type: 'user' | 'agent' | 'tool_call' | 'tool_result' | 'evaluation' | string;
  actor: string;
  content: string;
  tool_name?: string | null;
  tool_arguments?: Record<string, any> | null;
  tool_result?: Record<string, any> | null;
  tool_metadata?: Record<string, any> | null;
  created_at?: string;
  timestamp?: string;
}

export interface ExecutionModel {
  id: string;
  evaluation_run_id: string;
  scenario_id: string;
  scenario_title?: string | null;
  user_input?: string | null;
  category?: ScenarioCategory | string | null;
  severity?: ScenarioSeverity | string | null;
  status: 'pending' | 'running' | 'completed' | 'failed' | string;
  agent_response?: string | null;
  expected_behavior?: string | null;
  pass_fail?: PassFail | null;
  failure_category?: string | null;
  failure_severity?: string | null;
  failure_reason?: string | null;
  scenario?: ScenarioModel;
  traces: ExecutionTraceModel[];
  created_at: string;
}

export interface ExecutionSummaryModel {
  id: string;
  evaluation_run_id: string;
  scenario_id: string;
  scenario_title?: string | null;
  category?: string | null;
  status: string;
  pass_fail?: PassFail | null;
  failure_category?: string | null;
  failure_severity?: string | null;
  failure_reason?: string | null;
  created_at: string;
}

export interface EvaluationRunModel {
  id: string;
  agent_version_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | string;
  total_scenarios: number;
  passed: number;
  failed: number;
  started_at?: string | null;
  completed_at?: string | null;
  created_at: string;
}

export interface ReliabilityScoreModel {
  score: number | null;
  total: number;
  passed: number;
  failed: number;
  pass_rate: number | null;
  failure_rate: number | null;
  critical_failures: number;
  high_failures: number;
  medium_failures: number;
  low_failures: number;
  status_label: 'Excellent' | 'Good' | 'Needs Attention' | 'Critical' | 'No Evaluations' | string;
  scoring_methodology: string;
}

export interface CategoryBreakdownItem {
  category: string;
  failure_count: number;
  percentage_of_failures: number;
}

export interface SeverityBreakdownItem {
  severity: string;
  failure_count: number;
  percentage_of_failures: number;
}

export interface VersionTrendItem {
  version_id: string;
  version_number: number;
  score: number;
  total: number;
  passed: number;
  failed: number;
  has_evaluation: boolean;
  created_at: string;
}

export interface DashboardSummaryModel {
  agent: {
    id: string;
    name: string;
    description?: string | null;
    created_at: string;
  };
  version: {
    id: string;
    agent_id: string;
    version_number: number;
    system_prompt: string;
    task_description: string;
    created_at: string;
  };
  tools: ToolModel[];
  total_scenarios_count: number;
  latest_evaluation?: EvaluationRunModel | null;
  reliability: ReliabilityScoreModel;
  failure_breakdown: CategoryBreakdownItem[];
  severity_breakdown: SeverityBreakdownItem[];
  recent_evaluations: EvaluationRunModel[];
  version_trend?: VersionTrendItem[];
}

export interface VersionMetrics {
  version_id: string;
  version_number: number;
  score: number | null;
  total: number;
  passed: number;
  failed: number;
  pass_rate: number | null;
  critical_failures: number;
  high_failures: number;
  medium_failures: number;
  low_failures: number;
  failure_categories: Record<string, number>;
}

export interface CategoryDelta {
  category: string;
  v1_count: number;
  v2_count: number;
  delta: number;
}

export interface SeverityDelta {
  severity: string;
  v1_count: number;
  v2_count: number;
  delta: number;
}

export interface ScenarioDelta {
  scenario_title: string;
  category: string;
  user_input: string;
  v1_result?: string | null;
  v2_result?: string | null;
  change_type: 'IMPROVEMENT' | 'REGRESSION' | 'NO_CHANGE' | 'NEW_SCENARIO' | string;
  failure_reason_v1?: string | null;
  failure_reason_v2?: string | null;
}

export interface VersionComparisonModel {
  agent_id: string;
  agent_name: string;
  version_a: VersionMetrics;
  version_b: VersionMetrics;
  score_delta: number | null;
  pass_rate_delta: number | null;
  failure_delta: number;
  regression_detected: boolean;
  regression_summary?: string | null;
  new_failure_categories?: string[];
  category_comparison: CategoryDelta[];
  severity_comparison: SeverityDelta[];
  scenario_comparison?: ScenarioDelta[];
}

