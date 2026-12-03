#!/usr/bin/env python3
"""
DealLen Python MCP HTTP Bridge
------------------------------
Cầu nối HTTP + JSON-RPC 2.0 không cần thư viện ngoài (chỉ dùng Python stdlib),
giúp Next.js (`src/lib/agent/mcpBridge.ts`) gọi trực tiếp thư mục tool Python
của bạn (`momo_mcp_agent_tools`, `python_bridge/deallen_mcp_tools` hoặc bất kỳ
thư mục tool Python nào).

Cách chạy trên Windows PowerShell:
    py python_bridge/tool_http_server.py --tools-dir ../momo_mcp_agent_tools --port 8001
    # hoặc dùng bộ tool công nghệ DealLen dựng sẵn:
    py python_bridge/tool_http_server.py --tools-dir python_bridge/deallen_mcp_tools --port 8001

Sau đó thêm vào file `.env.local` của DealLen:
    MCP_TOOL_SERVER_URL=http://127.0.0.1:8001
"""

from __future__ import annotations

import argparse
import importlib
import inspect
import json
import sys
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple


class DynamicToolAdapter:
    """Tự động phát hiện và nạp tool từ thư mục Python của người dùng."""

    def __init__(self, tools_dir: Path, role: Optional[str] = None) -> None:
        self.tools_dir = tools_dir.resolve()
        self.role = role
        self.schemas: List[Dict[str, Any]] = []
        self.executors: Dict[str, Callable[..., Any]] = {}
        self.confirmation_tools: set[str] = set()
        self.mode = "uninitialized"
        self._global_executor: Optional[Callable[..., Any]] = None
        self._global_executor_takes_kwargs = True
        self._load()

    def _detect_kwargs_style(self, fn: Callable[..., Any]) -> bool:
        sig = inspect.signature(fn)
        return any(p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values())

    def _collect_confirmation_flags(self, mod: Any) -> None:
        registry = getattr(mod, "TOOL_REGISTRY", None)
        if not isinstance(registry, dict):
            return
        for tool_name, fn in registry.items():
            if getattr(fn, "_requires_confirmation", False):
                self.confirmation_tools.add(tool_name)
            mcp_schema = getattr(fn, "_mcp_schema", None)
            if isinstance(mcp_schema, dict):
                ann = mcp_schema.get("annotations") or {}
                if ann.get("confirmationRequired") or ann.get("destructiveHint"):
                    self.confirmation_tools.add(tool_name)

    def _load(self) -> None:
        if not self.tools_dir.exists():
            print(f"[WARN] Không tìm thấy thư mục tool: {self.tools_dir}")
            self.mode = "empty"
            return

        parent_dir = str(self.tools_dir.parent)
        tools_dir_str = str(self.tools_dir)
        for p in (tools_dir_str, parent_dir):
            if p not in sys.path:
                sys.path.insert(0, p)

        # Chiến lược 1: Nạp chuẩn momo_mcp_agent_tools (get_all_llm_schemas) hoặc deallen_mcp_tools (get_tool_schemas)
        pkg_name = self.tools_dir.name
        for candidate in (pkg_name, "registry", "mcp_server"):
            try:
                mod = importlib.import_module(candidate)
            except Exception:
                continue

            if hasattr(mod, "get_all_llm_schemas") and hasattr(mod, "execute_tool"):
                raw_schemas = (
                    mod.get_all_llm_schemas(role=self.role)
                    if self.role
                    else mod.get_all_llm_schemas()
                )
                self.schemas = self._normalize_schemas(raw_schemas)
                self._global_executor = mod.execute_tool
                self._global_executor_takes_kwargs = self._detect_kwargs_style(mod.execute_tool)
                self._collect_confirmation_flags(mod)
                self.mode = f"momo_mcp:{candidate}" + (f":{self.role}" if self.role else "")
                print(f"[OK] Đã nạp {len(self.schemas)} tool từ {candidate} (get_all_llm_schemas/execute_tool).")
                return

            if hasattr(mod, "get_tool_schemas") and hasattr(mod, "execute_tool"):
                raw_schemas = mod.get_tool_schemas()
                self.schemas = self._normalize_schemas(raw_schemas)
                self._global_executor = mod.execute_tool
                self._global_executor_takes_kwargs = self._detect_kwargs_style(mod.execute_tool)
                self._collect_confirmation_flags(mod)
                self.mode = f"module:{candidate}"
                print(f"[OK] Đã nạp {len(self.schemas)} tool từ {candidate} (get_tool_schemas/execute_tool).")
                return

            if hasattr(mod, "TOOL_REGISTRY") and isinstance(mod.TOOL_REGISTRY, dict):
                for tool_name, fn in mod.TOOL_REGISTRY.items():
                    if callable(fn):
                        self.executors[tool_name] = fn
                        self.schemas.append(getattr(fn, "_tool_schema", None) or self._schema_from_callable(tool_name, fn))
                self._collect_confirmation_flags(mod)
                if self.schemas:
                    self.mode = f"registry:{candidate}"
                    print(f"[OK] Đã nạp {len(self.schemas)} tool từ {candidate}.TOOL_REGISTRY.")
                    return

        # Chiến lược 2: Quét các file .py trong thư mục tool tìm các hàm public
        for py_file in sorted(self.tools_dir.glob("*.py")):
            if py_file.name.startswith("_") or py_file.name in {"test_tools.py", "test_suite.py", "run_tests.py"}:
                continue
            try:
                mod = importlib.import_module(py_file.stem)
            except Exception as exc:
                print(f"[SKIP] Không nạp được {py_file.name}: {exc}")
                continue

            for fn_name, fn in inspect.getmembers(mod, inspect.isfunction):
                if fn_name.startswith("_") or fn.__module__ != mod.__name__:
                    continue
                if fn_name in self.executors:
                    continue
                self.executors[fn_name] = fn
                self.schemas.append(self._schema_from_callable(fn_name, fn))

        self.mode = f"scan:{self.tools_dir.name}"
        print(f"[OK] Đã quét tự động {len(self.schemas)} hàm tool từ {self.tools_dir}.")

    def _normalize_schemas(self, raw_list: Any) -> List[Dict[str, Any]]:
        result: List[Dict[str, Any]] = []
        if not isinstance(raw_list, list):
            return result
        for item in raw_list:
            if not isinstance(item, dict):
                continue
            if item.get("type") == "function" and isinstance(item.get("function"), dict):
                result.append(item)
            elif "name" in item:
                result.append(
                    {
                        "type": "function",
                        "function": {
                            "name": item["name"],
                            "description": item.get("description", ""),
                            "parameters": item.get("inputSchema")
                            or item.get("parameters")
                            or {
                                "type": "object",
                                "properties": {},
                                "required": [],
                            },
                        },
                    }
                )
        return result

    def _schema_from_callable(self, name: str, fn: Callable[..., Any]) -> Dict[str, Any]:
        sig = inspect.signature(fn)
        doc = (inspect.getdoc(fn) or f"Thực thi công cụ {name}.").splitlines()[0]
        props: Dict[str, Any] = {}
        required: List[str] = []
        type_map = {str: "string", int: "integer", float: "number", bool: "boolean", list: "array", dict: "object"}

        for param_name, param in sig.parameters.items():
            if param_name in {"self", "cls"}:
                continue
            json_type = type_map.get(param.annotation, "string")
            props[param_name] = {"type": json_type, "description": f"Tham số {param_name}"}
            if param.default is inspect.Parameter.empty:
                required.append(param_name)

        return {
            "type": "function",
            "function": {
                "name": name,
                "description": doc,
                "parameters": {"type": "object", "properties": props, "required": required},
            },
        }

    def execute(self, name: str, arguments: Dict[str, Any]) -> Tuple[bool, Any]:
        try:
            if self._global_executor is not None:
                if self._global_executor_takes_kwargs:
                    raw = self._global_executor(name, **arguments)
                else:
                    raw = self._global_executor(name, arguments)
            else:
                fn = self.executors.get(name)
                if not fn:
                    return False, {"error": f"Không tìm thấy tool '{name}' trong {self.tools_dir.name}."}
                raw = fn(**arguments)

            if isinstance(raw, dict):
                needs_confirm = (
                    name in self.confirmation_tools
                    or raw.get("error_code") == "CONFIRMATION_REQUIRED"
                    or raw.get("requires_confirmation") is True
                )
                if needs_confirm and "requires_confirmation" not in raw:
                    raw = {**raw, "requires_confirmation": True}
            return True, raw
        except Exception as exc:
            return False, {"error": str(exc), "trace": traceback.format_exc(limit=3)}


def make_handler(adapter: DynamicToolAdapter):
    class BridgeHandler(BaseHTTPRequestHandler):
        def _send_json(self, status: int, payload: Any) -> None:
            raw = json.dumps(payload, ensure_ascii=False, default=str).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.end_headers()
            self.wfile.write(raw)

        def do_OPTIONS(self) -> None:  # noqa: N802
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.end_headers()

        def do_GET(self) -> None:  # noqa: N802
            if self.path == "/health":
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "mode": adapter.mode,
                        "tools_dir": str(adapter.tools_dir),
                        "tool_count": len(adapter.schemas),
                    },
                )
                return
            if self.path == "/tools":
                self._send_json(200, {"tools": adapter.schemas})
                return
            self._send_json(404, {"error": "Not found"})

        def do_POST(self) -> None:  # noqa: N802
            length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(length) if length > 0 else b"{}"
            try:
                body = json.loads(raw_body.decode("utf-8"))
            except json.JSONDecodeError:
                self._send_json(400, {"error": "JSON không hợp lệ"})
                return

            if self.path == "/execute":
                name = str(body.get("name", ""))
                args = body.get("arguments") if isinstance(body.get("arguments"), dict) else {}
                ok, result = adapter.execute(name, args)
                self._send_json(200 if ok else 400, {"ok": ok, "name": name, "result": result})
                return

            if self.path == "/mcp":
                rpc_id = body.get("id", 1)
                method = body.get("method", "")
                params = body.get("params") if isinstance(body.get("params"), dict) else {}
                if method == "tools/list":
                    mcp_tools = [
                        {
                            "name": t["function"]["name"],
                            "description": t["function"]["description"],
                            "inputSchema": t["function"]["parameters"],
                        }
                        for t in adapter.schemas
                    ]
                    self._send_json(200, {"jsonrpc": "2.0", "id": rpc_id, "result": {"tools": mcp_tools}})
                    return
                if method == "tools/call":
                    ok, result = adapter.execute(str(params.get("name", "")), params.get("arguments", {}))
                    self._send_json(
                        200,
                        {
                            "jsonrpc": "2.0",
                            "id": rpc_id,
                            "result": {
                                "isError": not ok,
                                "content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False, default=str)}],
                            },
                        },
                    )
                    return
                self._send_json(400, {"jsonrpc": "2.0", "id": rpc_id, "error": {"code": -32601, "message": "Method not found"}})
                return

            self._send_json(404, {"error": "Not found"})

        def log_message(self, format: str, *args: Any) -> None:
            print(f"[MCP-Bridge] {self.address_string()} - {format % args}")

    return BridgeHandler


def main() -> None:
    parser = argparse.ArgumentParser(description="Chạy HTTP/MCP Bridge cho thư mục tool Python của DealLen.")
    parser.add_argument("--tools-dir", required=True, help="Đường dẫn tới thư mục tool Python (vd: ../momo_mcp_agent_tools)")
    parser.add_argument("--role", default=None, help="Lọc vai trò tool nếu dùng momo_mcp_agent_tools (shopping/payment/sales/finance/personal)")
    parser.add_argument("--host", default="127.0.0.1", help="Host lắng nghe (mặc định 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8001, help="Port lắng nghe (mặc định 8001)")
    args = parser.parse_args()

    adapter = DynamicToolAdapter(Path(args.tools_dir), role=args.role)
    server = ThreadingHTTPServer((args.host, args.port), make_handler(adapter))
    print(f"DealLen Python MCP Bridge đang chạy tại http://{args.host}:{args.port} ({len(adapter.schemas)} tools, mode={adapter.mode})")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nĐã dừng Python MCP Bridge.")


if __name__ == "__main__":
    main()
