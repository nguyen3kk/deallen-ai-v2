"""DealLen Python MCP Tech Marketplace Tools Package.

Cung cấp `get_tool_schemas()` và `execute_tool(name, **kwargs)` chuẩn để chạy ngay
với `python_bridge/tool_http_server.py --tools-dir python_bridge/deallen_mcp_tools --port 8001`.
"""

from __future__ import annotations

from typing import Any, Callable, Dict, List

from .tech_marketplace_tools import (
    check_marketplace_api_status,
    estimate_installment_momo_paylater,
    evaluate_tech_warranty_policy,
    parse_tech_product_url,
    score_cross_platform_deal_bundle,
)

TOOL_REGISTRY: Dict[str, Callable[..., Any]] = {
    "parse_tech_product_url": parse_tech_product_url,
    "check_marketplace_api_status": check_marketplace_api_status,
    "estimate_installment_momo_paylater": estimate_installment_momo_paylater,
    "evaluate_tech_warranty_policy": evaluate_tech_warranty_policy,
    "score_cross_platform_deal_bundle": score_cross_platform_deal_bundle,
}

_SCHEMAS: List[Dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "parse_tech_product_url",
            "description": "Chuẩn hóa và kiểm tra an toàn URL sản phẩm công nghệ (Shopee, TikTok Shop, Lazada, Tiki), trích xuất mã shop/sản phẩm.",
            "parameters": {
                "type": "object",
                "properties": {
                    "url": {"type": "string", "description": "Đường dẫn sản phẩm cần kiểm tra."},
                },
                "required": ["url"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "check_marketplace_api_status",
            "description": "Kiểm tra trạng thái kết nối API chính thức của Shopee, TikTok Shop, Lazada, Tiki trong DealLen.",
            "parameters": {
                "type": "object",
                "properties": {
                    "platform": {
                        "type": "string",
                        "enum": ["all", "shopee", "tiktok_shop", "lazada", "tiki"],
                        "description": "Sàn TMĐT cần kiểm tra trạng thái.",
                    },
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "estimate_installment_momo_paylater",
            "description": "Ước tính lịch trả góp tham khảo qua Ví Trả Sau MoMo (3, 6, 9, 12 kỳ) cho đơn hàng đồ công nghệ.",
            "parameters": {
                "type": "object",
                "properties": {
                    "order_total_vnd": {"type": "integer", "description": "Tổng giá trị đơn hàng (VNĐ)."},
                    "months": {
                        "type": "integer",
                        "enum": [3, 6, 9, 12],
                        "description": "Số kỳ trả góp dự kiến.",
                    },
                },
                "required": ["order_total_vnd"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "evaluate_tech_warranty_policy",
            "description": "Đánh giá tiêu chí bảo hành & đổi trả đồ công nghệ theo loại sản phẩm và nhóm gian hàng.",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_category": {
                        "type": "string",
                        "enum": ["audio", "charger_cable", "peripheral"],
                        "description": "Nhóm thiết bị công nghệ.",
                    },
                    "seller_type": {
                        "type": "string",
                        "enum": ["official_mall", "regular_shop", "cross_border"],
                        "description": "Loại gian hàng bán sản phẩm.",
                    },
                },
                "required": ["product_category", "seller_type"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "score_cross_platform_deal_bundle",
            "description": "So sánh tổng chi phí khi gộp đơn trên 1 sàn so với tách đơn nhiều sàn cho giỏ hàng công nghệ.",
            "parameters": {
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "name": {"type": "string"},
                                "platform": {"type": "string"},
                                "price_vnd": {"type": "number"},
                                "shipping_vnd": {"type": "number"},
                                "discount_vnd": {"type": "number"},
                            },
                        },
                        "description": "Danh sách các món đồ kèm sàn, giá, phí ship và ưu đãi.",
                    },
                },
                "required": ["items"],
            },
        },
    },
]


def get_tool_schemas() -> List[Dict[str, Any]]:
    return _SCHEMAS


def execute_tool(tool_name: str, **kwargs: Any) -> Dict[str, Any]:
    fn = TOOL_REGISTRY.get(tool_name)
    if not fn:
        return {"ok": False, "error": f"Unknown tool: {tool_name}"}
    return fn(**kwargs)
