"use client";

import { useEffect, useRef, useState } from "react";
import type { AgentResponsePayload, ToolTraceItem } from "@/lib/agent/types";

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolTraceItem[];
  mode?: "live_llm" | "demo_router";
  model?: string;
  latencyMs?: number;
  warning?: string;
}

interface AgentHealth {
  mode: "live_llm" | "demo_router";
  model: string;
  builtinToolCount: number;
  mcpConnected: boolean;
  mcpToolCount: number;
  liveMarketplaces?: {
    shopeeConfigured: boolean;
    tiktokConfigured: boolean;
    serpApiConfigured: boolean;
    anyLiveConfigured: boolean;
  };
}

const QUICK_PROMPTS = [
  "Tra giá thực tế Sony WH-1000XM5 trên các sàn",
  "Tìm sản phẩm dưới 350k",
  "So sánh giá Volt Mini 20W",
  "So sánh thông số Halo Buds S2 vs Auro X Studio",
  "Đánh giá uy tín người bán và chọn deal tốt nhất",
  "Tính combo sạc 20W + cáp 100W & tối ưu voucher MoMo",
];

function renderFormattedText(text: string) {
  return text.split("\n").map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <p key={lineIdx} className="agent-line">
        {parts.map((part, idx) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            return <strong key={idx}>{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith("`") && part.endsWith("`")) {
            return <code key={idx}>{part.slice(1, -1)}</code>;
          }
          return <span key={idx}>{part}</span>;
        })}
      </p>
    );
  });
}

export function AiAgentDrawer({
  open,
  onClose,
  initialPrompt,
  productContextId,
  onConsumeInitialPrompt,
}: {
  open: boolean;
  onClose: () => void;
  initialPrompt?: string;
  productContextId?: string;
  onConsumeInitialPrompt?: () => void;
}) {
  const [messages, setMessages] = useState<UiMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Chào bạn! Mình là **DealLen Copilot** — AI Agent hỗ trợ tìm deal, so sánh tổng chi phí (giá + ship - mã giảm), soi uy tín gian hàng và kết nối bộ tool MCP Python. Bạn muốn soi món nào hôm nay?",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [health, setHealth] = useState<AgentHealth | null>(null);
  const [expandedTrace, setExpandedTrace] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    fetch("/api/agent")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setHealth(data as AgentHealth);
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const sendMessage = async (text: string, overrideProductId?: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: UiMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory
            .filter((m) => m.id !== "welcome")
            .map((m) => ({ role: m.role, content: m.content })),
          productId: overrideProductId || productContextId,
        }),
      });

      const data = (await res.json()) as AgentResponsePayload & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Không nhận được phản hồi từ AI Agent.");
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          content: data.reply,
          toolCalls: data.toolCalls,
          mode: data.mode,
          model: data.model,
          latencyMs: data.latencyMs,
          warning: data.warning,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: "assistant",
          content: `Có lỗi kết nối tới AI Agent: ${err instanceof Error ? err.message : "Vui lòng thử lại."}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && initialPrompt) {
      void sendMessage(initialPrompt, productContextId);
      onConsumeInitialPrompt?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPrompt]);

  if (!open) return null;

  return (
    <div className="agent-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="agent-drawer" role="dialog" aria-modal="true" aria-label="DealLen AI Agent Copilot">
        <header className="agent-header">
          <div>
            <span className="agent-kicker">MOMO AI CHALLENGE · TOOL-CALLING AGENT</span>
            <h3>DealLen <em>Copilot</em></h3>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="Đóng trợ lý AI">✕</button>
        </header>

        <div className="agent-status-bar">
          <span className={`status-pill ${health?.mode === "live_llm" ? "live" : "demo"}`}>
            {health?.mode === "live_llm" ? `LLM: ${health.model}` : "Chế độ Demo Router (chưa có AI_API_KEY)"}
          </span>
          <span className={`status-pill ${health?.liveMarketplaces?.anyLiveConfigured ? "live" : "mcp-off"}`}>
            {health?.liveMarketplaces?.anyLiveConfigured ? "Live Giá Sàn: Bật" : "Giá mẫu Demo"}
          </span>
          <span className={`status-pill ${health?.mcpConnected ? "mcp-on" : "mcp-off"}`}>
            {health?.mcpConnected
              ? `MCP Python: +${health.mcpToolCount} tool`
              : `Built-in: ${health?.builtinToolCount ?? 13} tool`}
          </span>
        </div>

        <div className="agent-messages" ref={scrollRef}>
          {messages.map((msg) => (
            <div key={msg.id} className={`agent-bubble ${msg.role}`}>
              <div className="agent-bubble-body">{renderFormattedText(msg.content)}</div>

              {msg.warning && <div className="agent-warning">{msg.warning}</div>}

              {msg.toolCalls && msg.toolCalls.length > 0 && (
                <div className="agent-trace-wrap">
                  <button
                    type="button"
                    className="agent-trace-toggle"
                    onClick={() =>
                      setExpandedTrace((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                    }
                  >
                    <span>
                      ⚙ Đã gọi {msg.toolCalls.length} tool ({msg.latencyMs ?? 0}ms)
                    </span>
                    <span>{expandedTrace[msg.id] ? "Ẩn" : "Xem chi tiết"}</span>
                  </button>

                  {expandedTrace[msg.id] && (
                    <div className="agent-trace-list">
                      {msg.toolCalls.map((tc) => (
                        <div key={tc.id} className="agent-trace-item">
                          <div className="agent-trace-head">
                            <strong>{tc.name}</strong>
                            <span className="trace-badge">
                              {tc.source === "python_mcp" ? "MCP Python" : "DealLen"} · {tc.durationMs}ms
                              {tc.requiresConfirmation ? " · Cần xác nhận" : ""}
                            </span>
                          </div>
                          <pre className="agent-trace-json">
                            {JSON.stringify({ args: tc.arguments, ok: tc.ok }, null, 2)}
                          </pre>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="agent-bubble assistant loading">
              <span>Đang phân tích và gọi tool...</span>
            </div>
          )}
        </div>

        <div className="agent-quick-row">
          {QUICK_PROMPTS.map((q) => (
            <button key={q} type="button" onClick={() => void sendMessage(q)} disabled={loading}>
              {q}
            </button>
          ))}
        </div>

        <form
          className="agent-input-form"
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Hỏi AI: tìm tai nghe dưới 350k, so sánh giá..."
            disabled={loading}
          />
          <button type="submit" disabled={loading || !input.trim()}>
            Gửi
          </button>
        </form>
      </aside>
    </div>
  );
}
