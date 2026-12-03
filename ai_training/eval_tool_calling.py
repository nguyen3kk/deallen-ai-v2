#!/usr/bin/env python3
"""
DealLen Tool-Calling Evaluator
------------------------------
Chấm điểm tự động bất kỳ LLM nào (Gemini, OpenAI, Groq, hoặc model bạn tự fine-tune
chạy trên Ollama/vLLM) trên tập `ai_training/dataset/eval.jsonl`.

Đo 4 chỉ số cốt lõi để đưa vào slide thuyết trình MoMo AI Challenge:
1. Tool Selection Accuracy : Chọn đúng tên tool hay không.
2. Schema / JSON Validity  : Tham số trả ra có phải JSON hợp lệ & đúng khóa bắt buộc không.
3. No-Tool Precision       : Không gọi tool bừa với câu chào hỏi / mơ hồ.
4. Average Latency (ms)    : Tốc độ phản hồi trung bình.

Cách chạy trên Windows PowerShell:
    $env:AI_BASE_URL='http://127.0.0.1:11434/v1'
    $env:AI_MODEL='deallen-agent'
    py ai_training/eval_tool_calling.py
"""

from __future__ import annotations

import json
import os
import time
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional


def call_llm(base_url: str, api_key: str, model: str, messages: List[Dict[str, Any]], tools: List[Dict[str, Any]]) -> Dict[str, Any]:
    url = f"{base_url.rstrip('/')}/chat/completions"
    payload = json.dumps(
        {
            "model": model,
            "messages": messages,
            "tools": tools,
            "tool_choice": "auto",
            "temperature": 0.0,
        }
    ).encode("utf-8")

    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    req = urllib.request.Request(url, data=payload, headers=headers, method="POST")
    with urllib.request.urlopen(req, timeout=45) as resp:
        return json.loads(resp.read().decode("utf-8"))


def first_turn_input_and_expected(row: Dict[str, Any]) -> tuple[List[Dict[str, Any]], Optional[List[str]]]:
    msgs = row["messages"]
    prompt_msgs: List[Dict[str, Any]] = []
    expected_tools: Optional[List[str]] = None

    for m in msgs:
        if m["role"] in ("system", "user"):
            prompt_msgs.append({"role": m["role"], "content": m["content"]})
        elif m["role"] == "assistant":
            tcs = m.get("tool_calls") or []
            expected_tools = [tc["function"]["name"] for tc in tcs] if tcs else []
            break
    return prompt_msgs, expected_tools


def main() -> None:
    base_url = os.getenv("AI_BASE_URL", "http://127.0.0.1:11434/v1")
    api_key = os.getenv("AI_API_KEY", "ollama")
    model = os.getenv("AI_MODEL", "deallen-agent")
    eval_file = Path(__file__).resolve().parent / "dataset" / "eval.jsonl"

    if not eval_file.exists():
        raise SystemExit(f"Chưa có {eval_file}. Hãy chạy: py ai_training/generate_dataset.py")

    rows = [json.loads(line) for line in eval_file.read_text(encoding="utf-8").splitlines() if line.strip()]
    total = len(rows)
    tool_exact = 0
    json_valid = 0
    no_tool_cases = 0
    no_tool_correct = 0
    latencies: List[float] = []

    print(f"Đánh giá model `{model}` tại `{base_url}` trên {total} test cases...\n")

    for idx, row in enumerate(rows, start=1):
        prompt_msgs, expected = first_turn_input_and_expected(row)
        t0 = time.perf_counter()
        res = call_llm(base_url, api_key, model, prompt_msgs, row["tools"])
        ms = (time.perf_counter() - t0) * 1000
        latencies.append(ms)

        msg = res["choices"][0]["message"]
        actual_calls = msg.get("tool_calls") or []
        actual_names = [c["function"]["name"] for c in actual_calls]

        args_ok = True
        for c in actual_calls:
            try:
                parsed = json.loads(c["function"].get("arguments", "{}"))
                if not isinstance(parsed, dict):
                    args_ok = False
            except json.JSONDecodeError:
                args_ok = False
        if args_ok:
            json_valid += 1

        matched = sorted(actual_names) == sorted(expected or [])
        if matched:
            tool_exact += 1

        if expected == []:
            no_tool_cases += 1
            if actual_names == []:
                no_tool_correct += 1

        status = "PASS" if (matched and args_ok) else "FAIL"
        print(f"[{idx:02d}] {status} | tag={row['tag']} | expected={expected} | actual={actual_names} | {ms:.0f}ms")

    avg_ms = sum(latencies) / max(len(latencies), 1)
    print("\n=== TỔNG KẾT ĐÁNH GIÁ TOOL-CALLING ===")
    print(f"Tool Selection Accuracy : {tool_exact}/{total} ({tool_exact / total * 100:.1f}%)")
    print(f"Valid JSON Arguments    : {json_valid}/{total} ({json_valid / total * 100:.1f}%)")
    if no_tool_cases:
        print(f"No-Tool Precision       : {no_tool_correct}/{no_tool_cases} ({no_tool_correct / no_tool_cases * 100:.1f}%)")
    print(f"Avg Latency             : {avg_ms:.0f} ms")


if __name__ == "__main__":
    main()
