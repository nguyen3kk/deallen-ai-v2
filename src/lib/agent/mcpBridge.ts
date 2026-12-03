import type { OpenAIToolDefinition } from './types';

interface McpDiscoveryResult {
  connected: boolean;
  tools: OpenAIToolDefinition[];
  error?: string;
}

const DEFAULT_TIMEOUT_MS = 3500;

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tự động khám phá danh sách tool từ Python MCP HTTP Bridge (thư mục momo_mcp_agent_tools).
 * Hỗ trợ cả REST endpoint GET /tools và JSON-RPC 2.0 POST /mcp (method: tools/list).
 */
export async function discoverMcpTools(mcpServerUrl: string): Promise<McpDiscoveryResult> {
  const baseUrl = mcpServerUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return { connected: false, tools: [] };
  }

  try {
    const res = await fetchWithTimeout(`${baseUrl}/tools`, { method: 'GET' });
    if (res.ok) {
      const payload = (await res.json()) as { tools?: unknown[] };
      const normalized = normalizeExternalTools(payload.tools ?? []);
      return { connected: true, tools: normalized };
    }
  } catch {
    // Fallback sang chuẩn JSON-RPC 2.0 /mcp
  }

  try {
    const rpcRes = await fetchWithTimeout(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    if (!rpcRes.ok) {
      return { connected: false, tools: [], error: `HTTP ${rpcRes.status}` };
    }
    const rpcData = (await rpcRes.json()) as { result?: { tools?: unknown[] } };
    const normalized = normalizeExternalTools(rpcData.result?.tools ?? []);
    return { connected: true, tools: normalized };
  } catch (err) {
    return {
      connected: false,
      tools: [],
      error: err instanceof Error ? err.message : 'Không thể kết nối Python MCP Bridge',
    };
  }
}

/**
 * Thực thi 1 tool thuộc thư mục Python tool (momo_mcp_agent_tools) qua HTTP Bridge.
 */
export async function executeMcpTool(
  mcpServerUrl: string,
  name: string,
  args: Record<string, unknown>
): Promise<{ ok: boolean; data: unknown; requiresConfirmation?: boolean }> {
  const baseUrl = mcpServerUrl.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return { ok: false, data: { error: 'MCP_TOOL_SERVER_URL chưa được cấu hình.' } };
  }

  try {
    const res = await fetchWithTimeout(
      `${baseUrl}/execute`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, arguments: args }),
      },
      12000
    );

    const payload = (await res.json()) as Record<string, unknown>;
    if (!res.ok) {
      return { ok: false, data: payload };
    }

    const resultData = (payload.result ?? payload) as Record<string, unknown>;
    const requiresConfirmation = Boolean(
      resultData && typeof resultData === 'object' && resultData.requires_confirmation === true
    );
    return { ok: true, data: resultData, requiresConfirmation };
  } catch (err) {
    return {
      ok: false,
      data: {
        error: err instanceof Error ? err.message : 'Lỗi gọi tool từ Python MCP Bridge',
      },
    };
  }
}

function normalizeExternalTools(rawTools: unknown[]): OpenAIToolDefinition[] {
  const result: OpenAIToolDefinition[] = [];
  for (const item of rawTools) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;

    if (obj.type === 'function' && obj.function && typeof obj.function === 'object') {
      const fn = obj.function as Record<string, unknown>;
      if (typeof fn.name === 'string') {
        result.push({
          type: 'function',
          function: {
            name: fn.name,
            description: String(fn.description ?? 'External MCP tool'),
            parameters: normalizeSchema(fn.parameters),
          },
        });
      }
      continue;
    }

    if (typeof obj.name === 'string') {
      result.push({
        type: 'function',
        function: {
          name: obj.name,
          description: String(obj.description ?? 'External MCP tool'),
          parameters: normalizeSchema(obj.inputSchema ?? obj.parameters),
        },
      });
    }
  }
  return result;
}

function normalizeSchema(schema: unknown): OpenAIToolDefinition['function']['parameters'] {
  if (schema && typeof schema === 'object') {
    const s = schema as Record<string, unknown>;
    return {
      type: 'object',
      properties: (s.properties && typeof s.properties === 'object'
        ? s.properties
        : {}) as Record<string, Record<string, unknown>>,
      required: Array.isArray(s.required) ? s.required.map(String) : [],
    };
  }
  return { type: 'object', properties: {}, required: [] };
}
