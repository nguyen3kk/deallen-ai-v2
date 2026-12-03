export type AgentRole = 'system' | 'user' | 'assistant' | 'tool';

export interface OpenAIToolFunction {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, Record<string, unknown>>;
    required?: string[];
  };
}

export interface OpenAIToolDefinition {
  type: 'function';
  function: OpenAIToolFunction;
}

export interface OpenAIToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ChatMessage {
  role: AgentRole;
  content: string | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: OpenAIToolCall[];
}

export interface ToolTraceItem {
  id: string;
  name: string;
  source: 'deallen_builtin' | 'python_mcp';
  arguments: Record<string, unknown>;
  result: unknown;
  durationMs: number;
  ok: boolean;
  requiresConfirmation?: boolean;
}

export interface AgentRequestPayload {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  preference?: 'savings' | 'signal' | 'balanced';
  budgetVnd?: number;
  productId?: string;
}

export interface AgentResponsePayload {
  reply: string;
  toolCalls: ToolTraceItem[];
  mode: 'live_llm' | 'demo_router';
  model: string;
  mcpConnected: boolean;
  mcpToolCount: number;
  latencyMs: number;
  warning?: string;
}

export interface ProviderConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  isLocalModel: boolean;
  mcpServerUrl: string;
  maxSteps: number;
}
