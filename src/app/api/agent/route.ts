import { NextResponse } from 'next/server';
import { getProviderConfig, runAgentTurn } from '@/lib/agent/orchestrator';
import { BUILTIN_TOOL_DEFINITIONS } from '@/lib/agent/tools';
import { discoverMcpTools } from '@/lib/agent/mcpBridge';
import { getMarketplaceConfigSummary } from '@/lib/marketplace/liveAdapters';
import type { AgentRequestPayload } from '@/lib/agent/types';

export const runtime = 'nodejs';

export async function GET() {
  const config = getProviderConfig();
  const mcp = await discoverMcpTools(config.mcpServerUrl);
  const liveMarketplaces = getMarketplaceConfigSummary();

  return NextResponse.json({
    ok: true,
    mode: config.apiKey || config.isLocalModel ? 'live_llm' : 'demo_router',
    model: config.apiKey || config.isLocalModel ? config.model : 'deallen-demo-router',
    baseUrl: config.baseUrl,
    builtinToolCount: BUILTIN_TOOL_DEFINITIONS.length,
    builtinTools: BUILTIN_TOOL_DEFINITIONS.map((t) => t.function.name),
    mcpConnected: mcp.connected,
    mcpToolCount: mcp.tools.length,
    mcpTools: mcp.tools.map((t) => t.function.name),
    mcpError: mcp.error ?? null,
    liveMarketplaces,
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<AgentRequestPayload>;
    const messages = Array.isArray(body.messages)
      ? body.messages
          .filter(
            (m): m is { role: 'user' | 'assistant'; content: string } =>
              Boolean(m) &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string' &&
              m.content.trim().length > 0
          )
          .slice(-16)
      : [];

    if (messages.length === 0) {
      return NextResponse.json(
        { error: 'Thiếu nội dung tin nhắn (messages).' },
        { status: 400 }
      );
    }

    const result = await runAgentTurn({
      messages,
      preference: body.preference,
      budgetVnd: typeof body.budgetVnd === 'number' ? body.budgetVnd : undefined,
      productId: typeof body.productId === 'string' ? body.productId : undefined,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi xử lý AI Agent.' },
      { status: 500 }
    );
  }
}
