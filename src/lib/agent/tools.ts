import {
  demoVouchers,
  finalPrice,
  money,
  normalize,
  products,
  type DemoVoucher,
  type Offer,
  type Product,
} from '@/data/products';
import { queryAllLiveMarketplaces } from '@/lib/marketplace/liveAdapters';
import type { OpenAIToolDefinition } from './types';

type PriorityMode = 'savings' | 'signal' | 'balanced';

interface PriceAlertRecord {
  alertId: string;
  productId: string;
  productName: string;
  targetPriceVnd: number;
  currentLowestVnd: number;
  platform: string;
  triggeredNow: boolean;
  createdAt: string;
}

const sessionPriceAlerts = new Map<string, PriceAlertRecord>();

export const BUILTIN_TOOL_DEFINITIONS: OpenAIToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'fetch_live_marketplace_prices',
      description:
        'Truy vấn giá sản phẩm công nghệ THỜI GIAN THỰC từ các sàn TMĐT (Shopee Affiliate API, TikTok Shop API, Google Shopping VN / SerpApi). Luôn ưu tiên gọi tool này khi người dùng hỏi giá thực tế hôm nay hoặc hỏi sản phẩm ngoài 6 món demo.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Tên sản phẩm công nghệ cần tra giá thời gian thực (vd: "Sony WH-1000XM5", "Anker 20W", "Logitech MX Master 3S").',
          },
          platform: {
            type: 'string',
            enum: ['all', 'shopee', 'tiktok_shop', 'google_shopping_vn'],
            description: 'Nguồn dữ liệu thời gian thực cần truy vấn.',
          },
          max_results: {
            type: 'number',
            description: 'Số lượng kết quả tối đa mỗi nguồn (mặc định 6).',
          },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_products',
      description:
        'Tìm kiếm sản phẩm công nghệ trong danh mục DealLen theo từ khóa tiếng Việt (có dấu/không dấu/teencode), danh mục, sàn TMĐT hoặc ngân sách trần (VNĐ). Luôn gọi tool này trước khi khẳng định sản phẩm có tồn tại hay không.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Từ khóa sản phẩm cần tìm (vd: "tai nghe", "sac 20w", "chuot hong", "cap 100w", "ban phim").',
          },
          category: {
            type: 'string',
            enum: ['Tất cả', 'Âm thanh', 'Sạc & cáp', 'Thiết bị', 'Phụ kiện'],
            description: 'Danh mục sản phẩm để lọc (tùy chọn).',
          },
          platform: {
            type: 'string',
            enum: ['Tất cả', 'Shopee', 'TikTok Shop', 'Lazada', 'Tiki'],
            description: 'Sàn thương mại điện tử muốn lọc (tùy chọn).',
          },
          max_price_vnd: {
            type: 'number',
            description: 'Ngân sách tối đa theo VNĐ (tính theo tổng chi phí thấp nhất sau ship và ưu đãi).',
          },
          sort_by: {
            type: 'string',
            enum: ['relevant', 'cheapest', 'highest_savings', 'highest_trust'],
            description: 'Cách sắp xếp kết quả tìm kiếm.',
          },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'verify_product_variant',
      description:
        'Kiểm tra khớp đúng biến thể và thông số kỹ thuật đồ công nghệ (công suất W, chiều dài cáp m, layout phím, chuẩn kết nối, chống ồn ANC) để tránh so nhầm hai sản phẩm khác biến thể.',
      parameters: {
        type: 'object',
        properties: {
          product_query: {
            type: 'string',
            description: 'Mã hoặc tên sản phẩm trong DealLen (vd: "Volt Mini 20W", "Flex C-C 100W", "Pebble Keys 68").',
          },
          requested_variant_text: {
            type: 'string',
            description: 'Mô tả biến thể/thông số người dùng yêu cầu (vd: "cáp dài 2m", "sạc 65W", "bàn phím fullsize 104 phím", "tai nghe chống ồn").',
          },
          requested_power_w: {
            type: 'number',
            description: 'Công suất mong muốn tính bằng Watt nếu có (vd: 20, 65, 100).',
          },
          requested_length_m: {
            type: 'number',
            description: 'Chiều dài cáp mong muốn tính bằng mét nếu có (vd: 1, 2).',
          },
        },
        required: ['product_query', 'requested_variant_text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'compare_product_offers',
      description:
        'So sánh chi tiết toàn bộ nơi bán của một sản phẩm công nghệ cụ thể trên các sàn (Shopee, TikTok Shop...), tính rõ tổng chi phí = giá niêm yết + phí ship - ưu đãi và mức chênh lệch tiết kiệm.',
      parameters: {
        type: 'object',
        properties: {
          product_query: {
            type: 'string',
            description: 'Mã sản phẩm (vd: "buds-s2", "volt20") hoặc tên sản phẩm (vd: "Halo Buds S2", "Volt Mini 20W").',
          },
          priority: {
            type: 'string',
            enum: ['savings', 'signal', 'balanced'],
            description: 'Tiêu chí ưu tiên: "savings" (rẻ nhất), "signal" (điểm đánh giá cao nhất), hoặc "balanced" (cân bằng giá và uy tín).',
          },
          platform: {
            type: 'string',
            enum: ['Tất cả', 'Shopee', 'TikTok Shop', 'Lazada', 'Tiki'],
            description: 'Chỉ lọc nơi bán thuộc một sàn cụ thể (mặc định "Tất cả").',
          },
        },
        required: ['product_query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'compare_tech_specs',
      description:
        'So sánh song song thông số kỹ thuật, giá thấp nhất, thời hạn bảo hành và điểm nổi bật giữa 2 đến 4 sản phẩm công nghệ để giúp người mua chọn đúng nhu cầu.',
      parameters: {
        type: 'object',
        properties: {
          product_queries: {
            type: 'array',
            items: { type: 'string' },
            description: 'Danh sách tên hoặc mã của 2–4 sản phẩm cần đặt lên bàn cân (vd: ["Halo Buds S2", "Auro X Studio"]).',
          },
        },
        required: ['product_queries'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'analyze_price_history',
      description:
        'Phân tích lịch sử biến động giá theo mốc thời gian quan sát được của một sản phẩm công nghệ, đánh giá mức giá hiện tại so với đáy/trung bình và kiểm tra dấu hiệu tăng giá niêm yết rồi giảm ảo.',
      parameters: {
        type: 'object',
        properties: {
          product_query: {
            type: 'string',
            description: 'Mã hoặc tên sản phẩm cần xem lịch sử giá.',
          },
        },
        required: ['product_query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'optimize_vouchers_and_shipping',
      description:
        'Kiểm tra điều kiện đơn tối thiểu và tính phương án áp mã giảm giá sàn, hỗ trợ phí ship và ưu đãi ví MoMo tối ưu nhất cho danh sách sản phẩm muốn mua.',
      parameters: {
        type: 'object',
        properties: {
          product_queries: {
            type: 'array',
            items: { type: 'string' },
            description: 'Danh sách tên hoặc mã sản phẩm dự kiến mua (vd: ["Volt Mini 20W", "Flex C-C 100W"]).',
          },
          platform: {
            type: 'string',
            enum: ['Tất cả', 'Shopee', 'TikTok Shop'],
            description: 'Sàn ưu tiên để lọc voucher phù hợp.',
          },
          payment_method: {
            type: 'string',
            enum: ['momo_wallet', 'momo_paylater', 'bank_or_cod'],
            description: 'Phương thức thanh toán dự kiến để kiểm tra ưu đãi MoMo.',
          },
        },
        required: ['product_queries'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'analyze_seller_trust',
      description:
        'Phân tích tín hiệu uy tín gian hàng, chính sách đổi trả/bảo hành, cảnh báo mức giảm bất thường hoặc gian hàng trùng tên đa sàn chưa xác minh cùng chủ sở hữu.',
      parameters: {
        type: 'object',
        properties: {
          product_query: {
            type: 'string',
            description: 'Mã hoặc tên sản phẩm cần soi uy tín các gian hàng.',
          },
        },
        required: ['product_query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'analyze_product_reviews',
      description:
        'Tóm tắt ưu/nhược điểm kỹ thuật từ đánh giá người mua, tỉ lệ đơn xác thực, tỉ lệ review có ảnh/video và tín hiệu nghi ngờ review seeding.',
      parameters: {
        type: 'object',
        properties: {
          product_query: {
            type: 'string',
            description: 'Mã hoặc tên sản phẩm cần tóm tắt đánh giá.',
          },
        },
        required: ['product_query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'recommend_best_deal',
      description:
        'Gợi ý deal công nghệ tối ưu nhất theo ngân sách (VNĐ), danh mục, sàn và mức độ ưu tiên (tiết kiệm / cân bằng / đánh giá cao), kèm căn cứ minh bạch.',
      parameters: {
        type: 'object',
        properties: {
          budget_vnd: {
            type: 'number',
            description: 'Ngân sách tối đa người dùng muốn chi (VNĐ).',
          },
          category: {
            type: 'string',
            enum: ['Tất cả', 'Âm thanh', 'Sạc & cáp', 'Thiết bị', 'Phụ kiện'],
            description: 'Danh mục ưu tiên (tùy chọn).',
          },
          platform: {
            type: 'string',
            enum: ['Tất cả', 'Shopee', 'TikTok Shop'],
            description: 'Sàn ưu tiên (tùy chọn).',
          },
          priority: {
            type: 'string',
            enum: ['savings', 'signal', 'balanced'],
            description: 'Ưu tiên xếp hạng.',
          },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'calculate_checkout_total',
      description:
        'Tính tổng chi phí thanh toán dự kiến khi người dùng muốn mua nhiều sản phẩm cùng lúc (combo), tự động chọn offer tối ưu cho từng món theo tiêu chí.',
      parameters: {
        type: 'object',
        properties: {
          product_queries: {
            type: 'array',
            items: { type: 'string' },
            description: 'Danh sách tên hoặc mã các sản phẩm trong giỏ (vd: ["Volt Mini 20W", "Flex C-C 100W"]).',
          },
          priority: {
            type: 'string',
            enum: ['savings', 'signal'],
            description: 'Tiêu chí chọn nơi bán cho từng món.',
          },
        },
        required: ['product_queries'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_price_alert',
      description:
        'Tạo theo dõi & cảnh báo giá cho một sản phẩm công nghệ khi tổng chi phí dự kiến giảm xuống bằng hoặc dưới mức giá mục tiêu (VNĐ).',
      parameters: {
        type: 'object',
        properties: {
          product_query: {
            type: 'string',
            description: 'Mã hoặc tên sản phẩm muốn theo dõi giá.',
          },
          target_price_vnd: {
            type: 'number',
            description: 'Mức giá mục tiêu mong muốn (VNĐ).',
          },
          platform: {
            type: 'string',
            enum: ['Tất cả', 'Shopee', 'TikTok Shop'],
            description: 'Sàn cần theo dõi giá (mặc định "Tất cả").',
          },
        },
        required: ['product_query', 'target_price_vnd'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'prepare_momo_checkout_preview',
      description:
        'Chuẩn bị bản xem trước thanh toán qua MoMo cho 1 hoặc nhiều sản phẩm đã chọn. Nếu user_confirmed chưa phải true, tool trả về requires_confirmation=true để Agent dừng lại xin người dùng xác nhận rõ ràng.',
      parameters: {
        type: 'object',
        properties: {
          product_queries: {
            type: 'array',
            items: { type: 'string' },
            description: 'Danh sách sản phẩm dự kiến chốt đơn.',
          },
          payment_method: {
            type: 'string',
            enum: ['momo_wallet', 'momo_paylater', 'tui_than_tai'],
            description: 'Nguồn thanh toán MoMo dự kiến.',
          },
          priority: {
            type: 'string',
            enum: ['savings', 'signal'],
            description: 'Tiêu chí chọn nơi bán cho từng sản phẩm.',
          },
          user_confirmed: {
            type: 'boolean',
            description: 'Chỉ đặt true sau khi người dùng đã xác nhận rõ ràng ở lượt hội thoại trước.',
          },
        },
        required: ['product_queries'],
      },
    },
  },
];

function findProductByQuery(query: string): Product | undefined {
  const q = normalize(query.trim());
  if (!q) return undefined;

  const exactId = products.find((p) => normalize(p.id) === q);
  if (exactId) return exactId;

  const exactName = products.find((p) => normalize(p.name) === q);
  if (exactName) return exactName;

  const aliasMap: Record<string, string> = {
    'sac 20w': 'volt20',
    'cu sac': 'volt20',
    'volt 20w': 'volt20',
    'cap 100w': 'flex100',
    'day cap': 'flex100',
    'cap c to c': 'flex100',
    'chuot hong': 'loop-m1',
    'chuot khong day': 'loop-m1',
    'ban phim co': 'pebble68',
    'ban phim 68': 'pebble68',
    'tai nghe chup tai': 'auro-x',
    'tai nghe chong on': 'auro-x',
    'tai nghe nhet tai': 'buds-s2',
    'tai nghe khong day': 'buds-s2',
  };
  for (const [alias, id] of Object.entries(aliasMap)) {
    if (q.includes(alias)) {
      const hit = products.find((p) => p.id === id);
      if (hit) return hit;
    }
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  let bestMatch: { product: Product; score: number } | undefined;

  for (const product of products) {
    const haystack = normalize(
      `${product.id} ${product.name} ${product.brand} ${product.model} ${product.category} ${product.description} ${product.specs.connectivity}`
    );
    if (haystack.includes(q)) {
      return product;
    }
    const matchedTokens = tokens.filter((t) => haystack.includes(t)).length;
    const score = matchedTokens / Math.max(tokens.length, 1);
    if (matchedTokens > 0 && (!bestMatch || score > bestMatch.score)) {
      bestMatch = { product, score };
    }
  }

  return bestMatch && bestMatch.score >= 0.4 ? bestMatch.product : undefined;
}

function scoreOffer(offer: Offer, allOffers: Offer[], priority: PriorityMode): number {
  const minPrice = Math.min(...allOffers.map(finalPrice));
  const maxPrice = Math.max(...allOffers.map(finalPrice));
  const priceNorm = maxPrice === minPrice ? 1 : 1 - (finalPrice(offer) - minPrice) / (maxPrice - minPrice);
  const trustNorm = Math.min(Math.max((offer.trust - 3.5) / 1.5, 0), 1);

  if (priority === 'savings') return priceNorm * 0.9 + trustNorm * 0.1;
  if (priority === 'signal') return trustNorm * 0.85 + priceNorm * 0.15;
  return priceNorm * 0.55 + trustNorm * 0.45;
}

function rankOffers(offers: Offer[], priority: PriorityMode): Offer[] {
  return [...offers].sort((a, b) => {
    if (priority === 'savings') return finalPrice(a) - finalPrice(b);
    if (priority === 'signal') return b.trust - a.trust || finalPrice(a) - finalPrice(b);
    return scoreOffer(b, offers, 'balanced') - scoreOffer(a, offers, 'balanced');
  });
}

function serializeOffer(offer: Offer) {
  return {
    id: offer.id,
    platform: offer.platform,
    seller: offer.seller,
    listed_price_vnd: offer.price,
    shipping_vnd: offer.shipping,
    discount_vnd: offer.discount,
    final_price_vnd: finalPrice(offer),
    final_price_formatted: money(finalPrice(offer)),
    trust_score: offer.trust,
    warranty_months: offer.warrantyMonths ?? null,
    return_days: offer.returnDays ?? null,
    official_badge_demo: Boolean(offer.officialBadgeDemo),
    observed_at: offer.observedAt ?? null,
    notes: offer.notes,
  };
}

function detectQueryVariantWarnings(normQuery: string, matchedProducts: Product[]): string[] {
  const warnings: string[] = [];
  if (!normQuery) return warnings;

  if (/\b(1\.5m|2m|2 met|3m|3 met)\b/.test(normQuery)) {
    warnings.push('Lưu ý biến thể: Cáp Flex C-C 100W trong danh mục chỉ có bản dài đúng 1 mét, chưa có bản 1.5m/2m/3m.');
  }
  if (/\b(30w|33w|45w|65w|67w)\b/.test(normQuery) && (normQuery.includes('sac') || normQuery.includes('volt') || normQuery.includes('cu'))) {
    warnings.push('Lưu ý biến thể: Củ sạc Volt Mini hiện chỉ có công suất 20W, chưa có bản 30W/45W/65W.');
  }
  if (/\b(87 phim|tkl|104 phim|108 phim|fullsize|full size|numpad)\b/.test(normQuery)) {
    warnings.push('Lưu ý biến thể: Bàn phím Pebble Keys 68 chỉ có layout 68 phím nhỏ gọn, không có hàng F/Numpad.');
  }
  if ((normQuery.includes('chong on') || normQuery.includes('anc')) && matchedProducts.some((p) => p.id === 'buds-s2')) {
    warnings.push('Lưu ý biến thể: Halo Buds S2 không có chống ồn chủ động ANC (chỉ Auro X Studio chụp tai mới có ANC).');
  }
  return warnings;
}

function calculateVoucherDiscount(voucher: DemoVoucher, subtotalVnd: number, shippingVnd: number): number {
  if (subtotalVnd < voucher.minSpendVnd) return 0;
  if (voucher.type === 'shipping') return Math.min(voucher.value, shippingVnd);
  if (voucher.type === 'fixed') return Math.min(voucher.value, subtotalVnd);
  const pctDiscount = Math.round((subtotalVnd * voucher.value) / 100);
  return voucher.maxDiscountVnd ? Math.min(pctDiscount, voucher.maxDiscountVnd) : pctDiscount;
}

export async function executeBuiltinTool(
  name: string,
  args: Record<string, unknown>
): Promise<{ ok: boolean; data: unknown; requiresConfirmation?: boolean }> {
  switch (name) {
    case 'fetch_live_marketplace_prices': {
      const query = typeof args.query === 'string' ? args.query.trim() : '';
      if (!query) {
        return { ok: false, data: { error: 'Thiếu từ khóa sản phẩm (query) để tra giá thời gian thực.' } };
      }
      const platform =
        args.platform === 'shopee' || args.platform === 'tiktok_shop' || args.platform === 'google_shopping_vn'
          ? args.platform
          : 'all';
      const maxResults =
        typeof args.max_results === 'number' && Number.isFinite(args.max_results)
          ? Math.min(Math.max(Math.round(args.max_results), 1), 15)
          : 6;

      const { adapters, listings } = await queryAllLiveMarketplaces(query, platform, maxResults);
      const anySuccess = adapters.some((a) => a.status === 'success');
      const demoFallback = findProductByQuery(query);

      return {
        ok: true,
        data: {
          query,
          live_available: anySuccess,
          fetched_at: new Date().toISOString(),
          adapter_statuses: adapters.map((a) => ({
            platform: a.platform,
            status: a.status,
            count: a.listings.length,
            message: a.message,
          })),
          live_listings: listings.slice(0, maxResults).map((item) => ({
            ...item,
            listing_price_formatted: money(item.listingPrice),
          })),
          demo_fallback_product:
            !anySuccess && demoFallback
              ? {
                  isDemo: true,
                  id: demoFallback.id,
                  name: demoFallback.name,
                  best_demo_offer: serializeOffer(rankOffers(demoFallback.offers, 'savings')[0]),
                }
              : null,
        },
      };
    }

    case 'search_products': {
      const rawQuery = typeof args.query === 'string' ? args.query.trim() : '';
      const category = typeof args.category === 'string' ? args.category : 'Tất cả';
      const platform = typeof args.platform === 'string' ? args.platform : 'Tất cả';
      const sortBy = typeof args.sort_by === 'string' ? args.sort_by : 'relevant';
      const maxPrice =
        typeof args.max_price_vnd === 'number' && Number.isFinite(args.max_price_vnd)
          ? args.max_price_vnd
          : undefined;

      const normQuery = normalize(rawQuery);
      const queryTokens = normQuery.split(/\s+/).filter((t) => t.length >= 2);

      const matched = products.filter((p) => {
        if (category !== 'Tất cả' && p.category !== category) return false;
        const platformOffers =
          platform === 'Tất cả' ? p.offers : p.offers.filter((o) => o.platform === platform);
        if (platformOffers.length === 0) return false;

        const bestCost = Math.min(...platformOffers.map(finalPrice));
        if (maxPrice !== undefined && bestCost > maxPrice) return false;
        if (!normQuery) return true;

        const haystack = normalize(
          `${p.id} ${p.name} ${p.brand} ${p.model} ${p.category} ${p.description} ${p.specs.connectivity} ${p.specs.highlights.join(' ')}`
        );
        if (haystack.includes(normQuery)) return true;

        const synonyms: Record<string, string[]> = {
          'sac': ['volt', 'cu sac', 'cap', '20w'],
          'tai nghe': ['buds', 'auro', 'am thanh'],
          'k day': ['khong day', 'bluetooth'],
          'chuot': ['mouse', 'loop'],
          'ban phim': ['pebble', 'keyboard', 'phim'],
          'cap': ['flex', 'day cap', 'usb-c'],
          'chong on': ['auro', 'anc'],
        };
        for (const [key, alts] of Object.entries(synonyms)) {
          if (normQuery.includes(key) && alts.some((a) => haystack.includes(a))) {
            return true;
          }
        }
        return queryTokens.length > 0 && queryTokens.some((t) => haystack.includes(t));
      });

      const items = matched.map((p) => {
        const scopedOffers = platform === 'Tất cả' ? p.offers : p.offers.filter((o) => o.platform === platform);
        const prices = scopedOffers.map(finalPrice);
        const minP = Math.min(...prices);
        const maxP = Math.max(...prices);
        const maxTrust = Math.max(...scopedOffers.map((o) => o.trust));
        return {
          id: p.id,
          name: p.name,
          brand: p.brand,
          model: p.model,
          category: p.category,
          description: p.description,
          specs_summary: {
            connectivity: p.specs.connectivity,
            power_w: p.specs.powerW ?? null,
            length_m: p.specs.lengthM ?? null,
            noise_cancelling: p.specs.noiseCancelling ?? null,
            warranty_months: p.specs.warrantyMonths,
          },
          min_final_price_vnd: minP,
          max_final_price_vnd: maxP,
          savings_percent: maxP > 0 ? Math.round((1 - minP / maxP) * 100) : 0,
          max_trust_score: maxTrust,
          offer_count: scopedOffers.length,
        };
      });

      if (sortBy === 'cheapest') items.sort((a, b) => a.min_final_price_vnd - b.min_final_price_vnd);
      if (sortBy === 'highest_savings') items.sort((a, b) => b.savings_percent - a.savings_percent);
      if (sortBy === 'highest_trust') items.sort((a, b) => b.max_trust_score - a.max_trust_score);

      const variantWarnings = detectQueryVariantWarnings(normQuery, matched);

      return {
        ok: true,
        data: {
          source_notice:
            platform === 'Lazada' || platform === 'Tiki'
              ? `Dữ liệu mẫu DealLen hiện chỉ có Shopee & TikTok Shop, chưa kết nối API ${platform}.`
              : 'Dữ liệu sản phẩm công nghệ demo tại DealLen (chưa kết nối trực tiếp API sàn thật).',
          total_found: items.length,
          platform_filter: platform,
          variant_warnings: variantWarnings,
          items,
        },
      };
    }

    case 'verify_product_variant': {
      const productQuery = String(args.product_query ?? '');
      const requestedText = String(args.requested_variant_text ?? '');
      const requestedPowerW =
        typeof args.requested_power_w === 'number' && Number.isFinite(args.requested_power_w)
          ? args.requested_power_w
          : undefined;
      const requestedLengthM =
        typeof args.requested_length_m === 'number' && Number.isFinite(args.requested_length_m)
          ? args.requested_length_m
          : undefined;

      const product = findProductByQuery(productQuery);
      if (!product) {
        return {
          ok: false,
          data: {
            error: `Không tìm thấy sản phẩm khớp với "${productQuery}" để đối chiếu biến thể.`,
            available_products: products.map((p) => `${p.name} (${p.model})`),
          },
        };
      }

      const normReq = normalize(requestedText);
      const mismatches: string[] = [];

      const powerMatch = normReq.match(/(\d+)\s*w\b/);
      const askedPower = requestedPowerW ?? (powerMatch ? Number(powerMatch[1]) : undefined);
      if (askedPower !== undefined && product.specs.powerW !== undefined && askedPower !== product.specs.powerW) {
        mismatches.push(
          `Lệch công suất: Bạn hỏi ${askedPower}W nhưng ${product.name} chỉ có công suất ${product.specs.powerW}W.`
        );
      }

      const lengthMatch = normReq.match(/(\d+(?:[.,]\d+)?)\s*(?:m|met)\b/);
      const askedLength = requestedLengthM ?? (lengthMatch ? Number(lengthMatch[1].replace(',', '.')) : undefined);
      if (askedLength !== undefined && product.specs.lengthM !== undefined && askedLength !== product.specs.lengthM) {
        mismatches.push(
          `Lệch chiều dài: Bạn hỏi ${askedLength}m nhưng ${product.name} chỉ có bản dài ${product.specs.lengthM}m.`
        );
      }

      if (
        (normReq.includes('anc') || normReq.includes('chong on')) &&
        product.specs.noiseCancelling === false
      ) {
        mismatches.push(`${product.name} KHÔNG có chống ồn chủ động (ANC).`);
      }

      if (
        (normReq.includes('fullsize') || normReq.includes('104') || normReq.includes('numpad') || normReq.includes('tkl') || normReq.includes('87')) &&
        product.specs.layoutKeys !== undefined
      ) {
        mismatches.push(`${product.name} chỉ có layout ${product.specs.layoutKeys} phím, không có bản TKL/Fullsize hay Numpad.`);
      }

      if (normReq.includes('lightning') && normalize(product.specs.connectivity).includes('usb-c')) {
        mismatches.push(`${product.name} dùng cổng ${product.specs.connectivity}, không hỗ trợ đầu Lightning.`);
      }

      return {
        ok: true,
        data: {
          product: { id: product.id, name: product.name, model: product.model, brand: product.brand },
          requested_variant_text: requestedText,
          match_status: mismatches.length > 0 ? 'variant_mismatch' : 'exact_match',
          should_compare_price: mismatches.length === 0,
          mismatches,
          actual_specs: product.specs,
          unavailable_variants: product.specs.unavailableVariants,
        },
      };
    }

    case 'compare_product_offers': {
      const query = String(args.product_query ?? '');
      const priority: PriorityMode =
        args.priority === 'signal' || args.priority === 'balanced' ? args.priority : 'savings';
      const platform = typeof args.platform === 'string' ? args.platform : 'Tất cả';

      const product = findProductByQuery(query);
      if (!product) {
        return {
          ok: false,
          data: {
            error: `Không tìm thấy sản phẩm khớp với "${query}".`,
            available_products: products.map((p) => `${p.name} (${p.id})`),
          },
        };
      }

      const scopedOffers =
        platform === 'Tất cả' ? product.offers : product.offers.filter((o) => o.platform === platform);

      if (scopedOffers.length === 0) {
        return {
          ok: true,
          data: {
            source_notice: `Chưa có dữ liệu gian hàng trên sàn ${platform} cho ${product.name} trong bản demo (hiện có Shopee và TikTok Shop).`,
            product: { id: product.id, name: product.name, model: product.model, category: product.category },
            ranked_offers: [],
          },
        };
      }

      const ranked = rankOffers(scopedOffers, priority);
      const cheapest = Math.min(...scopedOffers.map(finalPrice));
      const highest = Math.max(...scopedOffers.map(finalPrice));

      return {
        ok: true,
        data: {
          source_notice: 'Dữ liệu demo nội bộ DealLen; chi phí dự kiến = giá niêm yết + ship - ưu đãi.',
          formula: 'final_price = listed_price + shipping - discount',
          product: {
            id: product.id,
            name: product.name,
            brand: product.brand,
            model: product.model,
            category: product.category,
          },
          platform_filter: platform,
          priority_used: priority,
          best_offer: serializeOffer(ranked[0]),
          price_spread_vnd: highest - cheapest,
          savings_percent: highest > 0 ? Math.round((1 - cheapest / highest) * 100) : 0,
          ranked_offers: ranked.map(serializeOffer),
        },
      };
    }

    case 'compare_tech_specs': {
      const queries = Array.isArray(args.product_queries) ? args.product_queries.map(String).slice(0, 4) : [];
      const found: Product[] = [];
      const missing: string[] = [];

      for (const q of queries) {
        const p = findProductByQuery(q);
        if (p && !found.some((x) => x.id === p.id)) found.push(p);
        else if (!p) missing.push(q);
      }

      if (found.length === 0) {
        return {
          ok: false,
          data: {
            error: 'Không tìm thấy sản phẩm nào khớp để so sánh thông số kỹ thuật.',
            available_products: products.map((p) => p.name),
          },
        };
      }

      return {
        ok: true,
        data: {
          source_notice: 'Thông số kỹ thuật mẫu từ danh mục công nghệ DealLen.',
          missing_queries: missing,
          compared_count: found.length,
          comparison: found.map((p) => {
            const best = rankOffers(p.offers, 'savings')[0];
            return {
              id: p.id,
              name: p.name,
              brand: p.brand,
              category: p.category,
              model: p.model,
              min_final_price_vnd: finalPrice(best),
              min_final_price_formatted: money(finalPrice(best)),
              best_seller: `${best.seller} (${best.platform})`,
              specs: p.specs,
              pros_summary: p.reviewSignals.pros.slice(0, 2),
              cons_summary: p.reviewSignals.cons.slice(0, 2),
            };
          }),
        },
      };
    }

    case 'analyze_price_history': {
      const query = String(args.product_query ?? '');
      const product = findProductByQuery(query);
      if (!product) {
        return {
          ok: false,
          data: {
            error: `Không tìm thấy sản phẩm "${query}" để phân tích lịch sử giá.`,
            available_products: products.map((p) => p.name),
          },
        };
      }

      const history = product.priceHistory;
      const currentLowest = Math.min(...product.offers.map(finalPrice));
      const historicalLow = Math.min(...history.map((h) => h.lowestFinalPriceVnd));
      const historicalHigh = Math.max(...history.map((h) => h.lowestFinalPriceVnd));
      const avgLowest = Math.round(
        history.reduce((sum, h) => sum + h.lowestFinalPriceVnd, 0) / Math.max(history.length, 1)
      );
      const diffPctVsAvg = avgLowest > 0 ? Math.round(((currentLowest - avgLowest) / avgLowest) * 100) : 0;

      const firstAvgListed = history[0]?.avgListedPriceVnd ?? 0;
      const lastAvgListed = history[history.length - 1]?.avgListedPriceVnd ?? 0;
      const fakeDiscountRisk =
        lastAvgListed > firstAvgListed * 1.08 && currentLowest >= history[0]?.lowestFinalPriceVnd
          ? 'Có dấu hiệu giá niêm yết tăng lên trước khi gắn mã giảm.'
          : 'Chưa thấy dấu hiệu đẩy giá niêm yết rồi giảm ảo trong các mốc quan sát mẫu.';

      return {
        ok: true,
        data: {
          source_notice:
            'Dữ liệu lịch sử giá gồm 3 mốc quan sát demo; chưa đủ chuỗi thời gian thực để dự báo giá tương lai.',
          product: { id: product.id, name: product.name, model: product.model },
          current_lowest_vnd: currentLowest,
          current_lowest_formatted: money(currentLowest),
          historical_low_vnd: historicalLow,
          historical_high_vnd: historicalHigh,
          historical_avg_vnd: avgLowest,
          vs_avg_percent: diffPctVsAvg,
          trend_assessment:
            currentLowest <= historicalLow * 1.03
              ? 'giá_đang_tốt_gần_đáy_mẫu'
              : diffPctVsAvg <= 0
                ? 'thấp_hơn_trung_bình_mẫu'
                : 'cao_hơn_trung_bình_mẫu',
          fake_discount_check: fakeDiscountRisk,
          observations: history,
        },
      };
    }

    case 'optimize_vouchers_and_shipping': {
      const queries = Array.isArray(args.product_queries) ? args.product_queries.map(String) : [];
      const platform = typeof args.platform === 'string' ? args.platform : 'Tất cả';
      const paymentMethod =
        args.payment_method === 'momo_wallet' || args.payment_method === 'momo_paylater'
          ? args.payment_method
          : 'bank_or_cod';

      const selectedItems: Array<{ product: Product; offer: Offer }> = [];
      const missing: string[] = [];

      for (const q of queries) {
        const product = findProductByQuery(q);
        if (!product) {
          missing.push(q);
          continue;
        }
        const candidates =
          platform === 'Tất cả' ? product.offers : product.offers.filter((o) => o.platform === platform);
        const pool = candidates.length > 0 ? candidates : product.offers;
        const best = rankOffers(pool, 'savings')[0];
        selectedItems.push({ product, offer: best });
      }

      if (selectedItems.length === 0) {
        return {
          ok: false,
          data: { error: 'Chưa khớp được sản phẩm nào để tính tối ưu voucher.', missing_queries: missing },
        };
      }

      const subtotalAfterShopDiscount = selectedItems.reduce(
        (sum, x) => sum + (x.offer.price - x.offer.discount),
        0
      );
      const totalShipping = selectedItems.reduce((sum, x) => sum + x.offer.shipping, 0);
      const beforeExtraVoucher = subtotalAfterShopDiscount + totalShipping;

      const eligibleVouchers: Array<Record<string, unknown>> = [];
      const ineligibleVouchers: Array<Record<string, unknown>> = [];

      for (const v of demoVouchers) {
        const platformMatch =
          v.platform === 'Tất cả' ||
          platform === v.platform ||
          selectedItems.some((item) => item.offer.platform === v.platform);
        const paymentMatch = v.paymentMethod === 'all' || v.paymentMethod === paymentMethod;

        if (!platformMatch || !paymentMatch) continue;

        const discount = calculateVoucherDiscount(v, subtotalAfterShopDiscount, totalShipping);
        if (discount > 0) {
          eligibleVouchers.push({
            code: v.code,
            type: v.type,
            platform: v.platform,
            payment_method: v.paymentMethod,
            estimated_discount_vnd: discount,
            condition: v.condition,
          });
        } else {
          ineligibleVouchers.push({
            code: v.code,
            min_spend_vnd: v.minSpendVnd,
            missing_spend_vnd: Math.max(0, v.minSpendVnd - subtotalAfterShopDiscount),
            condition: v.condition,
          });
        }
      }

      const bestShippingVoucher = eligibleVouchers
        .filter((v) => v.type === 'shipping')
        .sort((a, b) => Number(b.estimated_discount_vnd) - Number(a.estimated_discount_vnd))[0];
      const bestOrderVoucher = eligibleVouchers
        .filter((v) => v.type !== 'shipping')
        .sort((a, b) => Number(b.estimated_discount_vnd) - Number(a.estimated_discount_vnd))[0];

      const extraSavings =
        (bestShippingVoucher ? Number(bestShippingVoucher.estimated_discount_vnd) : 0) +
        (bestOrderVoucher ? Number(bestOrderVoucher.estimated_discount_vnd) : 0);
      const finalEstimated = Math.max(0, beforeExtraVoucher - extraSavings);

      return {
        ok: true,
        data: {
          source_notice: 'Tính toán voucher mẫu (demo); điều kiện áp mã thực tế phụ thuộc từng tài khoản trên sàn và MoMo.',
          missing_queries: missing,
          payment_method: paymentMethod,
          items: selectedItems.map((x) => ({
            product: x.product.name,
            platform: x.offer.platform,
            seller: x.offer.seller,
            base_final_vnd: finalPrice(x.offer),
          })),
          base_total_before_extra_voucher_vnd: beforeExtraVoucher,
          recommended_vouchers: [bestOrderVoucher, bestShippingVoucher].filter(Boolean),
          extra_savings_vnd: extraSavings,
          estimated_final_total_vnd: finalEstimated,
          estimated_final_total_formatted: money(finalEstimated),
          ineligible_vouchers: ineligibleVouchers,
        },
      };
    }

    case 'analyze_seller_trust': {
      const query = String(args.product_query ?? '');
      const product = findProductByQuery(query);
      if (!product) {
        return {
          ok: false,
          data: {
            error: `Không tìm thấy sản phẩm "${query}" để phân tích gian hàng.`,
            available_products: products.map((p) => p.name),
          },
        };
      }

      const sellerCount = new Map<string, Offer[]>();
      for (const offer of product.offers) {
        const list = sellerCount.get(offer.seller) ?? [];
        list.push(offer);
        sellerCount.set(offer.seller, list);
      }

      const signals = product.offers.map((offer) => {
        const flags: string[] = [];
        const sameNameOffers = sellerCount.get(offer.seller) ?? [];
        if (sameNameOffers.length > 1) {
          flags.push('Trùng tên gian hàng trên nhiều sàn — chưa có chứng cứ xác minh cùng một chủ sở hữu.');
        }
        if (offer.trust < 4.5) {
          flags.push(
            `Điểm đánh giá mẫu (${offer.trust}/5) thấp hơn mức 4.5/5, cần xem kỹ review thực tế và chính sách đổi trả.`
          );
        }
        if (offer.notes.toLowerCase().includes('chưa xác minh')) {
          flags.push(`Ghi chú hệ thống: ${offer.notes}.`);
        }
        if (offer.discount / offer.price >= 0.15) {
          flags.push(
            `Mức giảm giá khá cao (${Math.round((offer.discount / offer.price) * 100)}%), cần kiểm tra điều kiện áp mã thực tế trên sàn.`
          );
        }
        if ((offer.returnDays ?? 15) <= 7) {
          flags.push(`Thời gian đổi trả mẫu ngắn (${offer.returnDays} ngày).`);
        }

        return {
          seller: offer.seller,
          platform: offer.platform,
          trust_score: offer.trust,
          final_price_vnd: finalPrice(offer),
          official_badge_demo: Boolean(offer.officialBadgeDemo),
          warranty_months: offer.warrantyMonths ?? null,
          return_days: offer.returnDays ?? null,
          risk_level: offer.trust < 4.5 ? 'cần_cân_nhắc' : flags.length > 0 ? 'theo_dõi' : 'tín_hiệu_tích_cực',
          observable_signals: flags.length > 0 ? flags : ['Chưa ghi nhận tín hiệu bất thường trong dữ liệu mẫu.'],
        };
      });

      return {
        ok: true,
        data: {
          disclaimer:
            'Phân tích chỉ dựa trên tín hiệu quan sát được từ dữ liệu mẫu, không phải xác nhận hàng chính hãng hoặc kết luận gian lận.',
          product: product.name,
          sellers: signals,
        },
      };
    }

    case 'analyze_product_reviews': {
      const query = String(args.product_query ?? '');
      const product = findProductByQuery(query);
      if (!product) {
        return {
          ok: false,
          data: {
            error: `Không tìm thấy sản phẩm "${query}" để phân tích đánh giá.`,
            available_products: products.map((p) => p.name),
          },
        };
      }

      return {
        ok: true,
        data: {
          disclaimer: 'Tóm tắt dựa trên bộ đánh giá mẫu của DealLen (không thu thập trái phép dữ liệu sàn thật).',
          product: { id: product.id, name: product.name, model: product.model },
          total_sample_reviews: product.reviewSignals.totalSampleReviews,
          verified_purchase_percent: Math.round(product.reviewSignals.verifiedPurchaseRatio * 100),
          media_review_percent: Math.round(product.reviewSignals.mediaReviewRatio * 100),
          pros: product.reviewSignals.pros,
          cons: product.reviewSignals.cons,
          seeding_risk_signals: product.reviewSignals.seedingSignals,
        },
      };
    }

    case 'recommend_best_deal': {
      const budget =
        typeof args.budget_vnd === 'number' && Number.isFinite(args.budget_vnd) ? args.budget_vnd : undefined;
      const category = typeof args.category === 'string' ? args.category : 'Tất cả';
      const platform = typeof args.platform === 'string' ? args.platform : 'Tất cả';
      const priority: PriorityMode =
        args.priority === 'signal' || args.priority === 'balanced' ? args.priority : 'savings';

      const candidates = products
        .filter((p) => category === 'Tất cả' || p.category === category)
        .flatMap((p) =>
          p.offers
            .filter((o) => platform === 'Tất cả' || o.platform === platform)
            .map((offer) => ({
              product: p,
              offer,
              total: finalPrice(offer),
              score: scoreOffer(offer, p.offers, priority),
            }))
        )
        .filter((c) => budget === undefined || c.total <= budget);

      candidates.sort((a, b) => {
        if (priority === 'savings') return a.total - b.total;
        if (priority === 'signal') return b.offer.trust - a.offer.trust || a.total - b.total;
        return b.score - a.score || a.total - b.total;
      });

      const top = candidates.slice(0, 3).map((c) => ({
        product_id: c.product.id,
        product_name: c.product.name,
        brand: c.product.brand,
        model: c.product.model,
        category: c.product.category,
        offer: serializeOffer(c.offer),
      }));

      return {
        ok: true,
        data: {
          budget_vnd: budget ?? null,
          category,
          platform,
          priority,
          matched_count: candidates.length,
          recommendations: top,
        },
      };
    }

    case 'calculate_checkout_total': {
      const queries = Array.isArray(args.product_queries) ? args.product_queries.map(String) : [];
      const priority = args.priority === 'signal' ? 'signal' : 'savings';

      const breakdown: Array<Record<string, unknown>> = [];
      const missing: string[] = [];
      let totalListed = 0;
      let totalShipping = 0;
      let totalDiscount = 0;
      let grandTotal = 0;

      for (const q of queries) {
        const product = findProductByQuery(q);
        if (!product) {
          missing.push(q);
          continue;
        }
        const best = rankOffers(product.offers, priority)[0];
        const cost = finalPrice(best);
        totalListed += best.price;
        totalShipping += best.shipping;
        totalDiscount += best.discount;
        grandTotal += cost;
        breakdown.push({
          product: product.name,
          chosen_seller: best.seller,
          platform: best.platform,
          final_price_vnd: cost,
          trust_score: best.trust,
        });
      }

      return {
        ok: true,
        data: {
          priority,
          items_count: breakdown.length,
          missing_queries: missing,
          breakdown,
          summary: {
            total_listed_vnd: totalListed,
            total_shipping_vnd: totalShipping,
            total_discount_vnd: totalDiscount,
            grand_total_vnd: grandTotal,
            grand_total_formatted: money(grandTotal),
          },
        },
      };
    }

    case 'create_price_alert': {
      const productQuery = String(args.product_query ?? '');
      const targetPrice =
        typeof args.target_price_vnd === 'number' && Number.isFinite(args.target_price_vnd)
          ? Math.round(args.target_price_vnd)
          : undefined;
      const platform = typeof args.platform === 'string' ? args.platform : 'Tất cả';

      const product = findProductByQuery(productQuery);
      if (!product) {
        return {
          ok: false,
          data: {
            error: `Không tìm thấy sản phẩm "${productQuery}" để đặt cảnh báo giá.`,
            available_products: products.map((p) => p.name),
          },
        };
      }
      if (!targetPrice || targetPrice <= 0) {
        return {
          ok: false,
          data: { error: 'Mức giá mục tiêu (target_price_vnd) phải lớn hơn 0 VNĐ.' },
        };
      }

      const scopedOffers =
        platform === 'Tất cả' ? product.offers : product.offers.filter((o) => o.platform === platform);
      const currentLowest = Math.min(...(scopedOffers.length > 0 ? scopedOffers : product.offers).map(finalPrice));
      const triggeredNow = currentLowest <= targetPrice;

      if (sessionPriceAlerts.size >= 50) {
        const firstKey = sessionPriceAlerts.keys().next().value;
        if (firstKey) sessionPriceAlerts.delete(firstKey);
      }

      const record: PriceAlertRecord = {
        alertId: `ALT-${product.id.toUpperCase()}-${Date.now().toString().slice(-4)}`,
        productId: product.id,
        productName: product.name,
        targetPriceVnd: targetPrice,
        currentLowestVnd: currentLowest,
        platform,
        triggeredNow,
        createdAt: new Date().toISOString(),
      };
      sessionPriceAlerts.set(record.alertId, record);

      return {
        ok: true,
        data: {
          session_notice: 'Cảnh báo giá được lưu tạm trong phiên demo hiện tại (chưa kết nối push notification thật).',
          ...record,
          gap_vnd: Math.max(0, currentLowest - targetPrice),
          message: triggeredNow
            ? `Giá thấp nhất hiện tại (${money(currentLowest)}) ĐÃ đạt mức mục tiêu ${money(targetPrice)}!`
            : `Đã tạo theo dõi giá cho ${product.name} khi xuống dưới ${money(targetPrice)} (hiện còn cách ${money(currentLowest - targetPrice)}).`,
        },
      };
    }

    case 'prepare_momo_checkout_preview': {
      const queries = Array.isArray(args.product_queries) ? args.product_queries.map(String) : [];
      const paymentMethod =
        args.payment_method === 'momo_paylater' || args.payment_method === 'tui_than_tai'
          ? args.payment_method
          : 'momo_wallet';
      const priority = args.priority === 'signal' ? 'signal' : 'savings';
      const userConfirmed = args.user_confirmed === true;

      const items: Array<Record<string, unknown>> = [];
      const missing: string[] = [];
      let totalVnd = 0;

      for (const q of queries) {
        const product = findProductByQuery(q);
        if (!product) {
          missing.push(q);
          continue;
        }
        const best = rankOffers(product.offers, priority)[0];
        const cost = finalPrice(best);
        totalVnd += cost;
        items.push({
          product_id: product.id,
          product_name: product.name,
          seller: best.seller,
          platform: best.platform,
          final_price_vnd: cost,
          final_price_formatted: money(cost),
        });
      }

      if (items.length === 0) {
        return {
          ok: false,
          data: {
            error: 'Chưa có sản phẩm hợp lệ để chuẩn bị bản xem trước thanh toán MoMo.',
            missing_queries: missing,
          },
        };
      }

      const eligibleMomoVoucher = demoVouchers.find(
        (v) =>
          (v.paymentMethod === paymentMethod || (paymentMethod === 'tui_than_tai' && v.paymentMethod === 'momo_wallet')) &&
          totalVnd >= v.minSpendVnd
      );
      const momoDiscount = eligibleMomoVoucher ? calculateVoucherDiscount(eligibleMomoVoucher, totalVnd, 0) : 0;
      const estimatedPayable = Math.max(0, totalVnd - momoDiscount);

      if (!userConfirmed) {
        return {
          ok: true,
          requiresConfirmation: true,
          data: {
            status: 'awaiting_confirmation',
            requires_confirmation: true,
            payment_method: paymentMethod,
            items,
            missing_queries: missing,
            subtotal_vnd: totalVnd,
            momo_voucher_applied: eligibleMomoVoucher?.code ?? null,
            momo_discount_vnd: momoDiscount,
            estimated_payable_vnd: estimatedPayable,
            estimated_payable_formatted: money(estimatedPayable),
            confirmation_prompt: `Đơn nháp gồm ${items.length} món, tạm tính ${money(estimatedPayable)} qua ${paymentMethod}. Vui lòng xác nhận nếu bạn muốn tạo mã giữ đơn demo (DealLen không tự trừ tiền thật).`,
          },
        };
      }

      return {
        ok: true,
        requiresConfirmation: false,
        data: {
          status: 'draft_ready_demo',
          requires_confirmation: false,
          draft_order_id: `DL-MOMO-${Date.now().toString().slice(-6)}`,
          payment_method: paymentMethod,
          items,
          estimated_payable_vnd: estimatedPayable,
          estimated_payable_formatted: money(estimatedPayable),
          notice: 'Đây là mã giữ đơn mô phỏng cho demo; DealLen không thực hiện giao dịch tài chính thật hoặc yêu cầu OTP.',
        },
      };
    }

    default:
      return { ok: false, data: { error: `Unknown built-in tool: ${name}` } };
  }
}

export function isBuiltinTool(name: string): boolean {
  return BUILTIN_TOOL_DEFINITIONS.some((t) => t.function.name === name);
}
