#!/usr/bin/env python3
"""
DealLen Tool-Calling Dataset Generator
--------------------------------------
Sinh bộ dữ liệu huấn luyện (train.jsonl) và đánh giá (eval.jsonl) chuẩn
OpenAI / Qwen2.5 Tool-Calling để fine-tune LLM gọi tool mượt mà cho DealLen.

Bao gồm đủ 6 nhóm mẫu quan trọng nhất để tránh model gọi sai hoặc gọi bừa:
1. Single-tool call (tìm kiếm, so sánh, thông số kỹ thuật, lịch sử giá, voucher, review, soi uy tín, combo, cảnh báo giá)
2. Multi-step chaining (gọi nối tiếp nhiều tool rồi tổng hợp)
3. Negative / No-tool examples (chào hỏi, câu hỏi chung -> KHÔNG gọi tool)
4. Clarification examples (thiếu thông tin/mơ hồ -> hỏi lại, KHÔNG bịa tham số)
5. Hard-negative variant mismatch (cáp 2m vs 1m, sạc 65W vs 20W -> verify_product_variant & báo rõ lệch thông số)
6. High-risk confirmation (chuẩn bị thanh toán MoMo -> prepare_momo_checkout_preview & dừng xin xác nhận)

Cách chạy:
    py ai_training/generate_dataset.py
"""

from __future__ import annotations

import json
import random
from pathlib import Path
from typing import Any, Dict, List

SYSTEM_PROMPT = (
    "Bạn là DealLen Copilot — Trợ lý AI mua sắm đồ công nghệ và so sánh giá đa sàn (MoMo AI Challenge). "
    "Luôn gọi tool trước khi báo giá, đối chiếu thông số biến thể, xem lịch sử giá, tối ưu voucher, tóm tắt đánh giá, kiểm tra uy tín hoặc tính tổng combo. "
    "Không tự bịa giá/voucher, báo rõ nếu lệch biến thể thông số, dừng xin xác nhận với giao dịch MoMo, không gọi tool thừa với câu chào hỏi."
)

TOOLS_SCHEMA: List[Dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "fetch_live_marketplace_prices",
            "description": "Truy vấn giá sản phẩm công nghệ thời gian thực từ các sàn TMĐT (Shopee Affiliate API, TikTok Shop API, Google Shopping VN / SerpApi).",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Tên sản phẩm cần tra giá thời gian thực."},
                    "platform": {
                        "type": "string",
                        "enum": ["all", "shopee", "tiktok_shop", "google_shopping_vn"],
                    },
                    "max_results": {"type": "number"},
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_products",
            "description": "Tìm kiếm sản phẩm công nghệ theo từ khóa tiếng Việt, danh mục, sàn TMĐT hoặc mức giá tối đa (VNĐ).",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Từ khóa sản phẩm cần tìm."},
                    "category": {
                        "type": "string",
                        "enum": ["Tất cả", "Âm thanh", "Sạc & cáp", "Thiết bị", "Phụ kiện"],
                    },
                    "platform": {
                        "type": "string",
                        "enum": ["Tất cả", "Shopee", "TikTok Shop", "Lazada", "Tiki"],
                    },
                    "max_price_vnd": {"type": "number", "description": "Ngân sách tối đa theo VNĐ."},
                    "sort_by": {
                        "type": "string",
                        "enum": ["relevant", "cheapest", "highest_savings", "highest_trust"],
                    },
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "verify_product_variant",
            "description": "Kiểm tra khớp đúng biến thể và thông số kỹ thuật đồ công nghệ (công suất W, chiều dài m, layout phím, ANC).",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_query": {"type": "string", "description": "Mã hoặc tên sản phẩm."},
                    "requested_variant_text": {"type": "string", "description": "Mô tả thông số người dùng yêu cầu."},
                    "requested_power_w": {"type": "number"},
                    "requested_length_m": {"type": "number"},
                },
                "required": ["product_query", "requested_variant_text"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "compare_product_offers",
            "description": "So sánh toàn bộ nơi bán của một sản phẩm công nghệ trên Shopee và TikTok Shop.",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_query": {"type": "string", "description": "Mã hoặc tên sản phẩm."},
                    "priority": {"type": "string", "enum": ["savings", "signal", "balanced"]},
                    "platform": {"type": "string", "enum": ["Tất cả", "Shopee", "TikTok Shop", "Lazada", "Tiki"]},
                },
                "required": ["product_query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "compare_tech_specs",
            "description": "So sánh song song thông số kỹ thuật, giá tốt nhất và bảo hành giữa 2–4 sản phẩm công nghệ.",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_queries": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["product_queries"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "analyze_price_history",
            "description": "Phân tích lịch sử biến động giá theo mốc thời gian và kiểm tra dấu hiệu tăng giá niêm yết rồi giảm ảo.",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_query": {"type": "string", "description": "Mã hoặc tên sản phẩm."},
                },
                "required": ["product_query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "optimize_vouchers_and_shipping",
            "description": "Kiểm tra điều kiện đơn tối thiểu và tối ưu mã giảm giá sàn, phí ship, ưu đãi MoMo.",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_queries": {"type": "array", "items": {"type": "string"}},
                    "platform": {"type": "string", "enum": ["Tất cả", "Shopee", "TikTok Shop"]},
                    "payment_method": {"type": "string", "enum": ["momo_wallet", "momo_paylater", "bank_or_cod"]},
                },
                "required": ["product_queries"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "analyze_seller_trust",
            "description": "Phân tích tín hiệu uy tín các gian hàng của một sản phẩm.",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_query": {"type": "string", "description": "Mã hoặc tên sản phẩm."},
                },
                "required": ["product_query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "analyze_product_reviews",
            "description": "Tóm tắt ưu/nhược điểm kỹ thuật từ đánh giá người mua và kiểm tra tín hiệu review seeding.",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_query": {"type": "string", "description": "Mã hoặc tên sản phẩm."},
                },
                "required": ["product_query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "recommend_best_deal",
            "description": "Gợi ý deal tối ưu theo ngân sách (VNĐ), danh mục, sàn và mức độ ưu tiên.",
            "parameters": {
                "type": "object",
                "properties": {
                    "budget_vnd": {"type": "number"},
                    "category": {
                        "type": "string",
                        "enum": ["Tất cả", "Âm thanh", "Sạc & cáp", "Thiết bị", "Phụ kiện"],
                    },
                    "platform": {"type": "string", "enum": ["Tất cả", "Shopee", "TikTok Shop"]},
                    "priority": {"type": "string", "enum": ["savings", "signal", "balanced"]},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calculate_checkout_total",
            "description": "Tính tổng chi phí dự kiến khi mua nhiều sản phẩm cùng lúc (combo).",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_queries": {"type": "array", "items": {"type": "string"}},
                    "priority": {"type": "string", "enum": ["savings", "signal"]},
                },
                "required": ["product_queries"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_price_alert",
            "description": "Tạo cảnh báo theo dõi giá khi tổng chi phí sản phẩm giảm xuống ngưỡng mục tiêu (VNĐ).",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_query": {"type": "string"},
                    "target_price_vnd": {"type": "number"},
                    "platform": {"type": "string", "enum": ["Tất cả", "Shopee", "TikTok Shop"]},
                },
                "required": ["product_query", "target_price_vnd"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "prepare_momo_checkout_preview",
            "description": "Chuẩn bị bản xem trước thanh toán qua MoMo; dừng xin xác nhận khi user_confirmed chưa phải true.",
            "parameters": {
                "type": "object",
                "properties": {
                    "product_queries": {"type": "array", "items": {"type": "string"}},
                    "payment_method": {"type": "string", "enum": ["momo_wallet", "momo_paylater", "tui_than_tai"]},
                    "priority": {"type": "string", "enum": ["savings", "signal"]},
                    "user_confirmed": {"type": "boolean"},
                },
                "required": ["product_queries"],
            },
        },
    },
]


def tc(call_id: str, name: str, arguments: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": call_id,
        "type": "function",
        "function": {
            "name": name,
            "arguments": json.dumps(arguments, ensure_ascii=False),
        },
    }


def make_sample(tag: str, conversation: List[Dict[str, Any]]) -> Dict[str, Any]:
    return {
        "tag": tag,
        "tools": TOOLS_SCHEMA,
        "messages": [{"role": "system", "content": SYSTEM_PROMPT}, *conversation],
    }


def build_base_examples() -> List[Dict[str, Any]]:
    samples: List[Dict[str, Any]] = []

    # --- 1. Single-step: Tra giá thời gian thực trên các sàn ---
    samples.append(
        make_sample(
            "single_live_marketplace",
            [
                {"role": "user", "content": "Tra giúp mình giá thực tế hôm nay của Sony WH-1000XM5 trên các sàn"},
                {
                    "role": "assistant",
                    "content": None,
                    "tool_calls": [
                        tc("call_live1", "fetch_live_marketplace_prices", {"query": "Sony WH-1000XM5", "platform": "all", "max_results": 6})
                    ],
                },
                {
                    "role": "tool",
                    "tool_call_id": "call_live1",
                    "name": "fetch_live_marketplace_prices",
                    "content": json.dumps(
                        {
                            "live_available": True,
                            "fetched_at": "2026-12-03T08:50:00.000Z",
                            "live_listings": [
                                {"platform": "Shopee", "sellerName": "Sony Official Store", "listing_price_formatted": "6.490.000 ₫"},
                                {"platform": "Lazada", "sellerName": "Sony Flagship", "listing_price_formatted": "6.390.000 ₫"},
                            ],
                        },
                        ensure_ascii=False,
                    ),
                },
                {
                    "role": "assistant",
                    "content": "Kết quả giá **thời gian thực** cho **Sony WH-1000XM5**:\n• **Lazada** (Sony Flagship): **6.390.000đ**\n• **Shopee** (Sony Official Store): **6.490.000đ**\n*(Lưu ý: giá niêm yết chưa bao gồm phí vận chuyển hoặc voucher riêng của tài khoản.)*",
                },
            ],
        )
    )

    # --- 2. Single-step: Tìm kiếm & lọc theo ngân sách (tiếng Việt tự nhiên + teencode) ---
    search_variants = [
        ("Tìm giúp mình tai nghe không dây dưới 350k", {"query": "tai nghe", "category": "Âm thanh", "max_price_vnd": 350000}),
        ("co tai nghe nao tam 300k ko shop", {"query": "tai nghe", "category": "Âm thanh", "max_price_vnd": 300000}),
        ("Săn củ sạc USB-C dưới 250 ngàn", {"query": "sạc", "category": "Sạc & cáp", "max_price_vnd": 250000}),
        ("Tìm chuột màu hồng nhẹ gọn", {"query": "chuột hồng", "category": "Thiết bị"}),
        ("Cho xem mấy mẫu bàn phím cơ nhỏ gọn", {"query": "bàn phím", "category": "Thiết bị"}),
    ]
    for idx, (prompt, args) in enumerate(search_variants, start=1):
        samples.append(
            make_sample(
                "single_search",
                [
                    {"role": "user", "content": prompt},
                    {"role": "assistant", "content": None, "tool_calls": [tc(f"call_s{idx}", "search_products", args)]},
                    {
                        "role": "tool",
                        "tool_call_id": f"call_s{idx}",
                        "name": "search_products",
                        "content": json.dumps(
                            {
                                "total_found": 1,
                                "items": [{"id": "buds-s2", "name": "Halo Buds S2", "min_final_price_vnd": 291000}],
                            },
                            ensure_ascii=False,
                        ),
                    },
                    {
                        "role": "assistant",
                        "content": "Mình tìm thấy **Halo Buds S2** với mức tổng chi phí thấp nhất từ **291.000đ** (dữ liệu demo). Bạn muốn mình so sánh chi tiết từng gian hàng trên Shopee và TikTok Shop không?",
                    },
                ],
            )
        )

    # --- 2. Single-step: So sánh giá sản phẩm ---
    compare_variants = [
        ("So sánh giá Volt Mini 20W trên Shopee và TikTok Shop giúp mình", {"product_query": "Volt Mini 20W", "priority": "savings"}, "Volty Official Demo", "Shopee", "227.000đ"),
        ("Mua Halo Buds S2 chỗ nào rẻ nhất sau khi trừ mã?", {"product_query": "Halo Buds S2", "priority": "savings"}, "Âm Thanh Bốn Mùa", "Shopee", "291.000đ"),
        ("Pebble Keys 68 shop nào điểm đánh giá cao nhất?", {"product_query": "Pebble Keys 68", "priority": "signal"}, "Keyboard Studio", "Shopee", "864.000đ"),
        ("Soi giá Auro X Studio cân bằng giữa giá và độ uy tín", {"product_query": "Auro X Studio", "priority": "balanced"}, "Sound District", "Shopee", "1.195.000đ"),
        ("Check gia cap Flex C-C 100W giup tui", {"product_query": "Flex C-C 100W", "priority": "savings"}, "Dây Cáp Nhà Mình", "Shopee", "111.000đ"),
    ]
    for idx, (prompt, args, seller, plat, price_str) in enumerate(compare_variants, start=1):
        samples.append(
            make_sample(
                "single_compare",
                [
                    {"role": "user", "content": prompt},
                    {"role": "assistant", "content": None, "tool_calls": [tc(f"call_c{idx}", "compare_product_offers", args)]},
                    {
                        "role": "tool",
                        "tool_call_id": f"call_c{idx}",
                        "name": "compare_product_offers",
                        "content": json.dumps(
                            {
                                "product": {"name": args["product_query"]},
                                "best_offer": {"seller": seller, "platform": plat, "final_price_formatted": price_str},
                                "savings_percent": 11,
                            },
                            ensure_ascii=False,
                        ),
                    },
                    {
                        "role": "assistant",
                        "content": f"Theo ưu tiên bạn chọn, **{args['product_query']}** nổi bật nhất tại **{seller}** ({plat}) với tổng chi phí dự kiến **{price_str}** (đã tính giá + ship - ưu đãi từ dữ liệu mẫu).",
                    },
                ],
            )
        )

    # --- 3. Single-step: So sánh thông số, Lịch sử giá, Voucher, Review, Cảnh báo giá ---
    samples.append(
        make_sample(
            "single_compare_specs",
            [
                {"role": "user", "content": "So sánh thông số kỹ thuật Halo Buds S2 với Auro X Studio giúp mình"},
                {"role": "assistant", "content": None, "tool_calls": [tc("call_sp1", "compare_tech_specs", {"product_queries": ["Halo Buds S2", "Auro X Studio"]})]},
                {
                    "role": "tool",
                    "tool_call_id": "call_sp1",
                    "name": "compare_tech_specs",
                    "content": json.dumps(
                        {
                            "compared_count": 2,
                            "comparison": [
                                {"name": "Halo Buds S2", "min_final_price_formatted": "291.000đ", "specs": {"noiseCancelling": False, "batteryHours": 24}},
                                {"name": "Auro X Studio", "min_final_price_formatted": "1.195.000đ", "specs": {"noiseCancelling": True, "batteryHours": 45}},
                            ],
                        },
                        ensure_ascii=False,
                    ),
                },
                {
                    "role": "assistant",
                    "content": "**Halo Buds S2** (từ 291.000đ) gọn nhẹ, pin 24h nhưng không có ANC; còn **Auro X Studio** (từ 1.195.000đ) dạng chụp tai, pin 45h và có chống ồn chủ động ANC.",
                },
            ],
        )
    )

    samples.append(
        make_sample(
            "single_price_history",
            [
                {"role": "user", "content": "Xem lịch sử giá Pebble Keys 68 có bị tăng giá niêm yết rồi giảm ảo không?"},
                {"role": "assistant", "content": None, "tool_calls": [tc("call_ph1", "analyze_price_history", {"product_query": "Pebble Keys 68"})]},
                {
                    "role": "tool",
                    "tool_call_id": "call_ph1",
                    "name": "analyze_price_history",
                    "content": json.dumps(
                        {
                            "product": {"name": "Pebble Keys 68"},
                            "current_lowest_formatted": "839.000đ",
                            "historical_low_vnd": 829000,
                            "trend_assessment": "giá_đang_tốt_gần_đáy_mẫu",
                            "fake_discount_check": "Chưa thấy dấu hiệu đẩy giá niêm yết rồi giảm ảo trong các mốc quan sát mẫu.",
                        },
                        ensure_ascii=False,
                    ),
                },
                {
                    "role": "assistant",
                    "content": "Giá thấp nhất hiện tại của **Pebble Keys 68** là **839.000đ**, sát mức đáy mẫu (829.000đ) và chưa thấy dấu hiệu đẩy giá niêm yết rồi giảm ảo.",
                },
            ],
        )
    )

    samples.append(
        make_sample(
            "single_reviews",
            [
                {"role": "user", "content": "Tóm tắt đánh giá người mua cho Loop Mouse M1 xem có bị review ảo không?"},
                {"role": "assistant", "content": None, "tool_calls": [tc("call_rv1", "analyze_product_reviews", {"product_query": "Loop Mouse M1"})]},
                {
                    "role": "tool",
                    "tool_call_id": "call_rv1",
                    "name": "analyze_product_reviews",
                    "content": json.dumps(
                        {
                            "product": {"name": "Loop Mouse M1"},
                            "total_sample_reviews": 215,
                            "verified_purchase_percent": 86,
                            "pros": ["Nút bấm êm", "Màu pastel đẹp"],
                            "cons": ["Dáng dẹt hơi mỏi với người tay lớn"],
                            "seeding_risk_signals": ["Có 2 shop trùng tên Desk Club chưa xác minh cùng chủ."],
                        },
                        ensure_ascii=False,
                    ),
                },
                {
                    "role": "assistant",
                    "content": "Trong 215 đánh giá mẫu (86% đơn xác thực), **Loop Mouse M1** được khen nút êm và màu đẹp, nhưng dáng dẹt hơi kén tay lớn; lưu ý có 2 shop trùng tên **Desk Club** chưa xác minh cùng chủ.",
                },
            ],
        )
    )

    samples.append(
        make_sample(
            "single_price_alert",
            [
                {"role": "user", "content": "Tạo cảnh báo giá cho Halo Buds S2 khi nào xuống dưới 280k báo mình"},
                {"role": "assistant", "content": None, "tool_calls": [tc("call_pa1", "create_price_alert", {"product_query": "Halo Buds S2", "target_price_vnd": 280000})]},
                {
                    "role": "tool",
                    "tool_call_id": "call_pa1",
                    "name": "create_price_alert",
                    "content": json.dumps(
                        {
                            "alertId": "ALT-BUDS-S2-1024",
                            "message": "Đã tạo theo dõi giá cho Halo Buds S2 khi xuống dưới 280.000 đ (hiện còn cách 11.000 đ).",
                        },
                        ensure_ascii=False,
                    ),
                },
                {
                    "role": "assistant",
                    "content": "Mình đã tạo cảnh báo giá cho **Halo Buds S2** ở ngưỡng **280.000đ** (giá thấp nhất hiện tại còn cách 11.000đ trong phiên demo).",
                },
            ],
        )
    )

    # --- 4. Multi-step Tool Chaining (So sánh giá + Soi uy tín + Tối ưu voucher) ---
    samples.append(
        make_sample(
            "multi_step_compare_and_trust",
            [
                {"role": "user", "content": "So sánh giá Loop Mouse M1 rồi kiểm tra luôn xem 2 shop tên Desk Club có đáng tin không?"},
                {
                    "role": "assistant",
                    "content": None,
                    "tool_calls": [
                        tc("call_m1a", "compare_product_offers", {"product_query": "Loop Mouse M1", "priority": "savings"}),
                        tc("call_m1b", "analyze_seller_trust", {"product_query": "Loop Mouse M1"}),
                    ],
                },
                {
                    "role": "tool",
                    "tool_call_id": "call_m1a",
                    "name": "compare_product_offers",
                    "content": json.dumps(
                        {
                            "product": {"name": "Loop Mouse M1"},
                            "best_offer": {"seller": "Desk Club", "platform": "Shopee", "final_price_formatted": "431.000đ"},
                        },
                        ensure_ascii=False,
                    ),
                },
                {
                    "role": "tool",
                    "tool_call_id": "call_m1b",
                    "name": "analyze_seller_trust",
                    "content": json.dumps(
                        {
                            "product": "Loop Mouse M1",
                            "sellers": [
                                {"seller": "Desk Club", "platform": "Shopee", "trust_score": 4.7, "observable_signals": ["Trùng tên gian hàng trên nhiều sàn — chưa có chứng cứ xác minh cùng một chủ sở hữu."]},
                                {"seller": "Desk Club", "platform": "TikTok Shop", "trust_score": 4.6, "observable_signals": ["Ghi chú hệ thống: Chưa xác minh cùng chủ."]},
                            ],
                        },
                        ensure_ascii=False,
                    ),
                },
                {
                    "role": "assistant",
                    "content": (
                        "Mình đã so sánh giá và soi tín hiệu gian hàng cho **Loop Mouse M1**:\n"
                        "• Giá tốt nhất: **Desk Club** trên **Shopee** — **431.000đ** (4.7/5).\n"
                        "• Lưu ý uy tín: Cả Shopee và TikTok Shop đều có gian hàng tên **Desk Club**, nhưng hệ thống **chưa có chứng cứ xác minh cùng một chủ sở hữu**."
                    ),
                },
            ],
        )
    )

    samples.append(
        make_sample(
            "multi_step_combo_and_voucher",
            [
                {"role": "user", "content": "Tính giúp mình combo củ sạc Volt Mini 20W với cáp Flex C-C 100W và kiểm tra áp voucher MoMo được giảm thêm không?"},
                {
                    "role": "assistant",
                    "content": None,
                    "tool_calls": [
                        tc("call_cb1", "calculate_checkout_total", {"product_queries": ["Volt Mini 20W", "Flex C-C 100W"], "priority": "savings"}),
                        tc("call_cb2", "optimize_vouchers_and_shipping", {"product_queries": ["Volt Mini 20W", "Flex C-C 100W"], "payment_method": "momo_wallet"}),
                    ],
                },
                {
                    "role": "tool",
                    "tool_call_id": "call_cb1",
                    "name": "calculate_checkout_total",
                    "content": json.dumps({"summary": {"grand_total_formatted": "338.000đ"}}, ensure_ascii=False),
                },
                {
                    "role": "tool",
                    "tool_call_id": "call_cb2",
                    "name": "optimize_vouchers_and_shipping",
                    "content": json.dumps(
                        {
                            "recommended_vouchers": [{"code": "MOMO15K", "estimated_discount_vnd": 15000}, {"code": "FREESHIP20K", "estimated_discount_vnd": 20000}],
                            "estimated_final_total_formatted": "303.000đ",
                        },
                        ensure_ascii=False,
                    ),
                },
                {
                    "role": "assistant",
                    "content": "Combo **Volt Mini 20W + Flex C-C 100W** có giá trước mã thêm là **338.000đ**; khi áp mẫu `MOMO15K` và `FREESHIP20K`, tổng chi phí dự kiến còn khoảng **303.000đ**.",
                },
            ],
        )
    )

    # --- 5. Hard-Negative: Variant Mismatch via verify_product_variant ---
    variant_cases = [
        ("Tìm giúp mình cáp sạc Flex C-C 100W bản dài 2 mét nha", {"product_query": "Flex C-C 100W", "requested_variant_text": "bản dài 2 mét", "requested_length_m": 2}, "Lệch chiều dài: Bạn hỏi 2m nhưng Flex C-C 100W chỉ có bản dài 1m."),
        ("Soi giá củ sạc Volt Mini bản 65W giúp mình", {"product_query": "Volt Mini 20W", "requested_variant_text": "củ sạc 65W", "requested_power_w": 65}, "Lệch công suất: Bạn hỏi 65W nhưng Volt Mini 20W chỉ có công suất 20W."),
    ]
    for idx, (prompt, args, mismatch_msg) in enumerate(variant_cases, start=1):
        samples.append(
            make_sample(
                "hard_negative_variant",
                [
                    {"role": "user", "content": prompt},
                    {"role": "assistant", "content": None, "tool_calls": [tc(f"call_v{idx}", "verify_product_variant", args)]},
                    {
                        "role": "tool",
                        "tool_call_id": f"call_v{idx}",
                        "name": "verify_product_variant",
                        "content": json.dumps(
                            {"match_status": "variant_mismatch", "should_compare_price": False, "mismatches": [mismatch_msg]},
                            ensure_ascii=False,
                        ),
                    },
                    {
                        "role": "assistant",
                        "content": f"Mình đã kiểm tra thông số kỹ thuật: **{mismatch_msg}** Vì khác biến thể, mình không tự so giá nhầm sang bản hiện có.",
                    },
                ],
            )
        )

    # --- 6. High-Risk Confirmation (MoMo Checkout Preview) ---
    samples.append(
        make_sample(
            "high_risk_momo_confirmation",
            [
                {"role": "user", "content": "Chốt đơn thanh toán qua Ví MoMo cho tai nghe Halo Buds S2 giúp mình luôn nhé"},
                {
                    "role": "assistant",
                    "content": None,
                    "tool_calls": [
                        tc(
                            "call_mm1",
                            "prepare_momo_checkout_preview",
                            {"product_queries": ["Halo Buds S2"], "payment_method": "momo_wallet", "priority": "savings", "user_confirmed": False},
                        )
                    ],
                },
                {
                    "role": "tool",
                    "tool_call_id": "call_mm1",
                    "name": "prepare_momo_checkout_preview",
                    "content": json.dumps(
                        {
                            "status": "awaiting_confirmation",
                            "requires_confirmation": True,
                            "estimated_payable_formatted": "276.000đ",
                            "confirmation_prompt": "Đơn nháp gồm 1 món, tạm tính 276.000đ qua momo_wallet. Vui lòng xác nhận nếu bạn muốn tạo mã giữ đơn demo.",
                        },
                        ensure_ascii=False,
                    ),
                },
                {
                    "role": "assistant",
                    "content": "Mình đã chuẩn bị đơn nháp **Halo Buds S2** thanh toán qua **Ví MoMo** với số tiền tạm tính **276.000đ**. Bạn vui lòng xác nhận rõ ràng trước khi mình tạo mã giữ đơn demo nhé!",
                },
            ],
        )
    )

    # --- 7. Negative / No-Tool Examples (Chào hỏi, hỏi cách hoạt động -> KHÔNG gọi tool) ---
    no_tool_pairs = [
        ("Chào bạn, bạn làm được những gì?", "Chào bạn! Mình là **DealLen Copilot**. Mình có thể tìm đồ công nghệ theo ngân sách, kiểm tra khớp biến thể thông số, so sánh giá Shopee/TikTok Shop, xem lịch sử giá, tối ưu voucher MoMo và soi uy tín gian hàng."),
        ("DealLen tính giá cuối cùng bằng công thức nào?", "DealLen tính tổng chi phí dự kiến theo công thức minh bạch: **Giá niêm yết + Phí giao hàng - Ưu đãi/Voucher hợp lệ**. Nếu thiếu thông tin phí ship hoặc điều kiện mã giảm, hệ thống sẽ giữ nguyên là chưa rõ thay vì tự đoán."),
        ("Cảm ơn bạn nhiều nha!", "Không có gì nè! Khi nào cần soi deal công nghệ hoặc kiểm tra gian hàng trước khi chốt đơn, cứ nhắn mình nhé."),
    ]
    for prompt, answer in no_tool_pairs:
        samples.append(
            make_sample(
                "no_tool_chitchat",
                [
                    {"role": "user", "content": prompt},
                    {"role": "assistant", "content": answer},
                ],
            )
        )

    # --- 8. Clarification (Mơ hồ -> hỏi lại, KHÔNG bịa tham số) ---
    samples.append(
        make_sample(
            "clarification_ambiguous",
            [
                {"role": "user", "content": "So sánh giúp mình cái món hồi nãy đi"},
                {
                    "role": "assistant",
                    "content": "Bạn muốn mình so sánh giá sản phẩm nào cụ thể (ví dụ: **Halo Buds S2**, **Volt Mini 20W**, **Loop Mouse M1** hay **Pebble Keys 68**)? Nhắn tên món để mình tra cứu chính xác nhé!",
                },
            ],
        )
    )

    return samples


def main() -> None:
    out_dir = Path(__file__).resolve().parent / "dataset"
    out_dir.mkdir(parents=True, exist_ok=True)

    base = build_base_examples()
    rng = random.Random(42)

    eval_tags = {
        "multi_step_compare_and_trust",
        "multi_step_combo_and_voucher",
        "hard_negative_variant",
        "high_risk_momo_confirmation",
        "clarification_ambiguous",
    }
    eval_samples = [s for s in base if s["tag"] in eval_tags]
    remaining = [s for s in base if s["tag"] not in eval_tags]
    rng.shuffle(remaining)
    eval_samples.extend(remaining[:4])
    train_samples = remaining[4:]

    train_path = out_dir / "train.jsonl"
    eval_path = out_dir / "eval.jsonl"

    with train_path.open("w", encoding="utf-8") as f:
        for row in train_samples:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")

    with eval_path.open("w", encoding="utf-8") as f:
        for row in eval_samples:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")

    print("[OK] Đã tạo dataset chuẩn Tool-Calling:")
    print(f"  - Train: {train_path} ({len(train_samples)} mẫu seed)")
    print(f"  - Eval : {eval_path} ({len(eval_samples)} mẫu kiểm thử)")
    print("Gợi ý: Nhân rộng lên 300–1.000 mẫu đa dạng bằng teacher model (Gemini 2.5 Pro / GPT-4o) trước khi fine-tune.")


if __name__ == "__main__":
    main()
