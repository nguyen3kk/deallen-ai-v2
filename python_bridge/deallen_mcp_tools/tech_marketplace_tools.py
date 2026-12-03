"""DealLen Python MCP Tools — Công cụ chuyên biệt cho web mua sắm đồ công nghệ & so sánh giá đa sàn."""

from __future__ import annotations

import re
from typing import Any, Dict, List, Literal
from urllib.parse import urlparse

ALLOWED_MARKETPLACE_DOMAINS = {
    "shopee.vn": "Shopee",
    "www.shopee.vn": "Shopee",
    "vt.tiktok.com": "TikTok Shop",
    "shop.tiktok.com": "TikTok Shop",
    "www.tiktok.com": "TikTok Shop",
    "lazada.vn": "Lazada",
    "www.lazada.vn": "Lazada",
    "tiki.vn": "Tiki",
    "www.tiki.vn": "Tiki",
}


def parse_tech_product_url(url: str) -> Dict[str, Any]:
    """Chuẩn hóa và kiểm tra an toàn URL sản phẩm công nghệ từ Shopee, TikTok Shop, Lazada hoặc Tiki (chống SSRF)."""
    raw = (url or "").strip()
    if not raw:
        return {"ok": False, "error": "URL trống."}

    parsed = urlparse(raw)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return {"ok": False, "error": "URL không đúng định dạng http/https."}

    host = parsed.netloc.lower().split(":")[0]
    platform = ALLOWED_MARKETPLACE_DOMAINS.get(host)
    if not platform:
        return {
            "ok": False,
            "allowed": False,
            "host": host,
            "error": "Domain chưa nằm trong allowlist sàn TMĐT được hỗ trợ (Shopee, TikTok Shop, Lazada, Tiki).",
        }

    clean_url = f"https://{host}{parsed.path}"
    ids: Dict[str, Any] = {}
    if platform == "Shopee":
        m = re.search(r"-i\.(\d+)\.(\d+)", parsed.path)
        if m:
            ids = {"shop_id": m.group(1), "item_id": m.group(2)}
    elif platform == "Tiki":
        m = re.search(r"-p(\d+)\.html", parsed.path)
        if m:
            ids = {"product_id": m.group(1)}
    elif platform == "Lazada":
        m = re.search(r"-i(\d+)(?:-s(\d+))?\.html", parsed.path)
        if m:
            ids = {"item_id": m.group(1), "sku_id": m.group(2)}

    return {
        "ok": True,
        "allowed": True,
        "platform": platform,
        "normalized_url": clean_url,
        "extracted_ids": ids,
        "note": "Chỉ phân tích cấu trúc URL hợp lệ, không tự ý crawl/scrape trái điều khoản sàn.",
    }


def check_marketplace_api_status(
    platform: Literal["all", "shopee", "tiktok_shop", "lazada", "tiki"] = "all",
) -> Dict[str, Any]:
    """Kiểm tra trạng thái cấu hình API chính thức của các sàn thương mại điện tử."""
    connectors = [
        {
            "platform": "Shopee",
            "api": "Shopee Affiliate Open API (GraphQL)",
            "status": "unauthorized_or_demo",
            "detail": "Chế độ demo nội bộ; cần AppID & Secret hợp lệ phía server để truy vấn offer thật.",
        },
        {
            "platform": "TikTok Shop",
            "api": "TikTok Shop Partner / Affiliate API",
            "status": "pending_authorization",
            "detail": "Chế độ demo nội bộ; cần hoàn tất cấp scope và OAuth server-side.",
        },
        {
            "platform": "Lazada",
            "api": "Lazada Open Platform",
            "status": "not_configured",
            "detail": "Chưa cấu hình connector Lazada trong môi trường hiện tại.",
        },
        {
            "platform": "Tiki",
            "api": "Tiki Open API",
            "status": "not_configured",
            "detail": "Chưa cấu hình connector Tiki trong môi trường hiện tại.",
        },
    ]

    if platform != "all":
        key_map = {
            "shopee": "Shopee",
            "tiktok_shop": "TikTok Shop",
            "lazada": "Lazada",
            "tiki": "Tiki",
        }
        target = key_map.get(platform, "")
        connectors = [c for c in connectors if c["platform"] == target]

    return {
        "ok": True,
        "mode": "demo_safe",
        "connectors": connectors,
    }


def estimate_installment_momo_paylater(
    order_total_vnd: int,
    months: Literal[3, 6, 9, 12] = 3,
) -> Dict[str, Any]:
    """Ước tính lịch trả góp tham khảo qua Ví Trả Sau MoMo cho thiết bị công nghệ."""
    if order_total_vnd <= 0:
        return {"ok": False, "error": "Giá trị đơn hàng phải lớn hơn 0 VNĐ."}

    fee_rate_by_months = {3: 0.0, 6: 0.015, 9: 0.025, 12: 0.035}
    monthly_fee_rate = fee_rate_by_months.get(months, 0.02)
    total_fee = round(order_total_vnd * monthly_fee_rate * months)
    total_payable = order_total_vnd + total_fee
    per_month = round(total_payable / months)

    return {
        "ok": True,
        "disclaimer": "Số liệu ước tính tham khảo cho giao diện demo; biểu phí thực tế phụ thuộc hạn mức và chính sách Ví Trả Sau MoMo.",
        "order_total_vnd": order_total_vnd,
        "tenor_months": months,
        "estimated_monthly_fee_rate_percent": round(monthly_fee_rate * 100, 2),
        "estimated_total_fee_vnd": total_fee,
        "estimated_total_payable_vnd": total_payable,
        "estimated_per_month_vnd": per_month,
    }


def evaluate_tech_warranty_policy(
    product_category: Literal["audio", "charger_cable", "peripheral"],
    seller_type: Literal["official_mall", "regular_shop", "cross_border"],
) -> Dict[str, Any]:
    """Đánh giá tiêu chí bảo hành & đổi trả đồ công nghệ theo nhóm thiết bị và loại gian hàng."""
    profiles = {
        "official_mall": {
            "return_window_days": 15,
            "typical_warranty_months": 12 if product_category != "charger_cable" else 18,
            "checklist": [
                "Ưu tiên kiểm tra tem phân phối chính hãng và hóa đơn điện tử VAT.",
                "Quay video mở hộp (unbox) liền mạch để đối chiếu khi phát sinh lỗi NSX.",
            ],
            "risk_note": "Mức độ minh bạch bảo hành cao nhất trong dữ liệu tham khảo.",
        },
        "regular_shop": {
            "return_window_days": 7,
            "typical_warranty_months": 6,
            "checklist": [
                "Xác nhận rõ bảo hành qua shop hay qua trung tâm bảo hành hãng.",
                "Giữ nguyên hộp, seal và phụ kiện trong thời gian đổi trả đầu tiên.",
            ],
            "risk_note": "Cần kiểm tra kỹ điều kiện đổi mới 1-1 và chi phí gửi bảo hành.",
        },
        "cross_border": {
            "return_window_days": 7,
            "typical_warranty_months": 3,
            "checklist": [
                "Kiểm tra chi phí vận chuyển chiều gửi bảo hành (thường khó bảo hành chính hãng tại VN).",
                "Đối chiếu đúng chuẩn chân cắm (US/EU/VN) và điện áp hỗ trợ.",
            ],
            "risk_note": "Rủi ro thời gian chờ bảo hành lâu và chi phí đổi trả cao hơn gian hàng nội địa.",
        },
    }

    profile = profiles[seller_type]
    return {
        "ok": True,
        "product_category": product_category,
        "seller_type": seller_type,
        **profile,
    }


def score_cross_platform_deal_bundle(
    items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """So sánh chi phí khi gom mua chung 1 sàn (tối ưu freeship) so với tách mua ở sàn rẻ nhất từng món."""
    if not items:
        return {"ok": False, "error": "Danh sách items không được rỗng."}

    split_total = 0
    by_platform: Dict[str, int] = {}

    for item in items:
        price = int(item.get("price_vnd", 0))
        ship = int(item.get("shipping_vnd", 0))
        disc = int(item.get("discount_vnd", 0))
        plat = str(item.get("platform", "Shopee"))
        net = max(0, price + ship - disc)
        split_total += net
        by_platform[plat] = by_platform.get(plat, 0) + net

    return {
        "ok": True,
        "item_count": len(items),
        "split_strategy_total_vnd": split_total,
        "platform_subtotals_vnd": by_platform,
        "advice": "Nếu mua nhiều món cùng một gian hàng trên cùng sàn, bạn có thể tiết kiệm thêm phí giao hàng gộp đơn và dễ đạt ngưỡng đơn tối thiểu cho voucher sàn/MoMo.",
    }
