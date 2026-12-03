import crypto from 'node:crypto';
import type {
  LiveListing,
  MarketplaceAdapterResult,
  MarketplaceConfigSummary,
} from './types';

const API_TIMEOUT_MS = 8000;

const ALLOWED_HTTPS_HOSTS = [
  'shopee.vn',
  'tiktok.com',
  'lazada.vn',
  'tiki.vn',
  'cellphones.com.vn',
  'thegioididong.com',
  'fptshop.com.vn',
  'gearvn.com',
  'hacom.vn',
  'anphatpc.com.vn',
  'phongvu.vn',
  'google.com',
  'google.com.vn',
];

function sanitizeMarketplaceUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    const allowed = ALLOWED_HTTPS_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
    return allowed ? parsed.toString() : null;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

export function getMarketplaceConfigSummary(): MarketplaceConfigSummary {
  const shopeeConfigured = Boolean(
    process.env.SHOPEE_APP_ID?.trim() && process.env.SHOPEE_APP_SECRET?.trim()
  );
  const tiktokConfigured = Boolean(
    process.env.TIKTOK_APP_KEY?.trim() &&
      process.env.TIKTOK_APP_SECRET?.trim() &&
      process.env.TIKTOK_ACCESS_TOKEN?.trim()
  );
  const serpApiConfigured = Boolean(process.env.SERPAPI_API_KEY?.trim());
  return {
    shopeeConfigured,
    tiktokConfigured,
    serpApiConfigured,
    anyLiveConfigured: shopeeConfigured || tiktokConfigured || serpApiConfigured,
  };
}

/**
 * Shopee Affiliate Open API (GraphQL)
 * Docs: https://affiliate.shopee.vn/open_api
 */
export async function fetchShopeeAffiliateLive(
  keyword: string,
  limit = 5
): Promise<MarketplaceAdapterResult> {
  const fetchedAt = new Date().toISOString();
  const appId = process.env.SHOPEE_APP_ID?.trim();
  const appSecret = process.env.SHOPEE_APP_SECRET?.trim();

  if (!appId || !appSecret) {
    return {
      platform: 'Shopee',
      status: 'unauthorized',
      listings: [],
      fetchedAt,
      message: 'Thiếu SHOPEE_APP_ID hoặc SHOPEE_APP_SECRET trong .env.local.',
    };
  }

  const endpoint = process.env.SHOPEE_AFFILIATE_ENDPOINT?.trim() || 'https://open-api.affiliate.shopee.vn/graphql';
  const safeLimit = Math.min(Math.max(limit, 1), 20);
  const payloadObj = {
    query: `query ($keyword: String, $limit: Int) {
      productOfferV2(keyword: $keyword, limit: $limit, sortType: 2) {
        nodes {
          itemId
          productName
          priceMin
          priceMax
          sales
          ratingStar
          shopName
          shopId
          offerLink
          productLink
        }
      }
    }`,
    variables: { keyword, limit: safeLimit },
  };
  const payloadStr = JSON.stringify(payloadObj);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = crypto
    .createHash('sha256')
    .update(`${appId}${timestamp}${payloadStr}${appSecret}`)
    .digest('hex');

  try {
    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
      },
      body: payloadStr,
    });

    if (res.status === 401 || res.status === 403) {
      return {
        platform: 'Shopee',
        status: 'unauthorized',
        listings: [],
        fetchedAt,
        message: `Shopee Affiliate Open API từ chối quyền truy cập (HTTP ${res.status}).`,
      };
    }
    if (res.status === 429) {
      return {
        platform: 'Shopee',
        status: 'rate-limited',
        listings: [],
        fetchedAt,
        message: 'Shopee Affiliate Open API đang giới hạn tần suất (HTTP 429).',
      };
    }
    if (!res.ok) {
      return {
        platform: 'Shopee',
        status: 'unavailable',
        listings: [],
        fetchedAt,
        message: `Shopee Affiliate Open API lỗi HTTP ${res.status}.`,
      };
    }

    const json = (await res.json()) as {
      errors?: Array<{ message?: string }>;
      data?: { productOfferV2?: { nodes?: Array<Record<string, unknown>> } };
    };
    if (Array.isArray(json.errors) && json.errors.length > 0) {
      return {
        platform: 'Shopee',
        status: 'unavailable',
        listings: [],
        fetchedAt,
        message: `Shopee GraphQL lỗi: ${json.errors[0]?.message ?? 'unknown'}`,
      };
    }

    const nodes = json.data?.productOfferV2?.nodes ?? [];
    const listings: LiveListing[] = [];
    for (const node of nodes) {
      const price = Number(node.priceMin ?? node.priceMax ?? 0);
      const title = typeof node.productName === 'string' ? node.productName.trim() : '';
      const listingId = String(node.itemId ?? '');
      if (!listingId || !title || !Number.isFinite(price) || price <= 0) continue;

      listings.push({
        platform: 'Shopee',
        listingId,
        title,
        sellerId: String(node.shopId ?? 'shopee_unknown'),
        sellerName: typeof node.shopName === 'string' ? node.shopName : 'Gian hàng Shopee',
        productUrl: sanitizeMarketplaceUrl(node.offerLink ?? node.productLink),
        listingPrice: Math.round(price),
        currency: 'VND',
        shippingFee: null,
        discount: null,
        rating: Number.isFinite(Number(node.ratingStar)) ? Number(node.ratingStar) : null,
        soldCount: Number.isFinite(Number(node.sales)) ? Number(node.sales) : null,
        source: 'shopee_affiliate_open_api',
        fetchedAt,
        isDemo: false,
      });
    }

    return {
      platform: 'Shopee',
      status: 'success',
      listings,
      fetchedAt,
      message: `Đã lấy ${listings.length} sản phẩm thời gian thực từ Shopee Affiliate Open API.`,
    };
  } catch (err) {
    return {
      platform: 'Shopee',
      status: 'unavailable',
      listings: [],
      fetchedAt,
      message: err instanceof Error ? err.message : 'Lỗi kết nối Shopee Affiliate Open API.',
    };
  }
}

/**
 * TikTok Shop Partner / Affiliate Open API
 */
export async function fetchTikTokShopLive(
  keyword: string,
  limit = 5
): Promise<MarketplaceAdapterResult> {
  const fetchedAt = new Date().toISOString();
  const appKey = process.env.TIKTOK_APP_KEY?.trim();
  const appSecret = process.env.TIKTOK_APP_SECRET?.trim();
  const accessToken = process.env.TIKTOK_ACCESS_TOKEN?.trim();

  if (!appKey || !appSecret || !accessToken) {
    return {
      platform: 'TikTok Shop',
      status: 'unauthorized',
      listings: [],
      fetchedAt,
      message: 'Thiếu TIKTOK_APP_KEY, TIKTOK_APP_SECRET hoặc TIKTOK_ACCESS_TOKEN trong .env.local.',
    };
  }

  const baseUrl = (process.env.TIKTOK_API_BASE_URL?.trim() || 'https://open-api.tiktokglobalshop.com').replace(/\/+$/, '');
  const apiPath = process.env.TIKTOK_SEARCH_PATH?.trim() || '/affiliate_creator/202405/products/search';
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const queryParams: Record<string, string> = {
    app_key: appKey,
    timestamp,
    page_size: String(Math.min(Math.max(limit, 1), 20)),
  };
  const bodyStr = JSON.stringify({ title_keyword: keyword });

  const sortedParamStr = Object.keys(queryParams)
    .sort()
    .map((k) => `${k}${queryParams[k]}`)
    .join('');
  const signBase = `${appSecret}${apiPath}${sortedParamStr}${bodyStr}${appSecret}`;
  const sign = crypto.createHmac('sha256', appSecret).update(signBase).digest('hex');

  const url = new URL(`${baseUrl}${apiPath}`);
  for (const [k, v] of Object.entries(queryParams)) {
    url.searchParams.set(k, v);
  }
  url.searchParams.set('sign', sign);

  try {
    const res = await fetchWithTimeout(url.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tts-access-token': accessToken,
      },
      body: bodyStr,
    });

    if (res.status === 401 || res.status === 403) {
      return {
        platform: 'TikTok Shop',
        status: 'unauthorized',
        listings: [],
        fetchedAt,
        message: `TikTok Shop API từ chối quyền (HTTP ${res.status}).`,
      };
    }
    if (res.status === 429) {
      return {
        platform: 'TikTok Shop',
        status: 'rate-limited',
        listings: [],
        fetchedAt,
        message: 'TikTok Shop API đang giới hạn tần suất (HTTP 429).',
      };
    }
    if (!res.ok) {
      return {
        platform: 'TikTok Shop',
        status: 'unavailable',
        listings: [],
        fetchedAt,
        message: `TikTok Shop API lỗi HTTP ${res.status}.`,
      };
    }

    const json = (await res.json()) as {
      code?: number;
      message?: string;
      data?: { products?: Array<Record<string, unknown>> };
    };
    if (json.code && json.code !== 0) {
      return {
        platform: 'TikTok Shop',
        status: json.code === 105002 || json.code === 105004 ? 'unauthorized' : 'unavailable',
        listings: [],
        fetchedAt,
        message: `TikTok Shop API trả mã ${json.code}: ${json.message ?? ''}`.trim(),
      };
    }

    const items = json.data?.products ?? [];
    const listings: LiveListing[] = [];
    for (const item of items) {
      const id = String(item.id ?? item.product_id ?? '');
      const title = typeof item.title === 'string' ? item.title : '';
      const priceObj = item.sale_price ?? item.price;
      const rawAmount =
        typeof priceObj === 'object' && priceObj !== null
          ? Number((priceObj as Record<string, unknown>).amount ?? 0)
          : Number(priceObj ?? 0);
      if (!id || !title || !Number.isFinite(rawAmount) || rawAmount <= 0) continue;

      const shop = (item.shop ?? {}) as Record<string, unknown>;
      listings.push({
        platform: 'TikTok Shop',
        listingId: id,
        title,
        sellerId: String(shop.id ?? 'tiktok_unknown'),
        sellerName: typeof shop.name === 'string' ? shop.name : 'TikTok Shop Seller',
        productUrl: sanitizeMarketplaceUrl(item.product_url ?? item.share_url),
        listingPrice: Math.round(rawAmount),
        currency: 'VND',
        shippingFee: null,
        discount: null,
        rating: Number.isFinite(Number(item.rating)) ? Number(item.rating) : null,
        soldCount: Number.isFinite(Number(item.sold_count)) ? Number(item.sold_count) : null,
        source: 'tiktok_shop_open_api',
        fetchedAt,
        isDemo: false,
      });
    }

    return {
      platform: 'TikTok Shop',
      status: 'success',
      listings,
      fetchedAt,
      message: `Đã lấy ${listings.length} sản phẩm thời gian thực từ TikTok Shop API.`,
    };
  } catch (err) {
    return {
      platform: 'TikTok Shop',
      status: 'unavailable',
      listings: [],
      fetchedAt,
      message: err instanceof Error ? err.message : 'Lỗi kết nối TikTok Shop API.',
    };
  }
}

/**
 * Google Shopping Vietnam via SerpApi (Hợp pháp, lấy giá thực tế đa sàn Shopee/Lazada/Tiki/CellphoneS...)
 */
export async function fetchGoogleShoppingVnLive(
  keyword: string,
  limit = 6
): Promise<MarketplaceAdapterResult> {
  const fetchedAt = new Date().toISOString();
  const apiKey = process.env.SERPAPI_API_KEY?.trim();

  if (!apiKey) {
    return {
      platform: 'Google Shopping VN',
      status: 'unauthorized',
      listings: [],
      fetchedAt,
      message: 'Thiếu SERPAPI_API_KEY trong .env.local (dùng để lấy giá thực tế đa sàn qua Google Shopping VN).',
    };
  }

  const url = new URL('https://serpapi.com/search.json');
  url.searchParams.set('engine', 'google_shopping');
  url.searchParams.set('q', keyword);
  url.searchParams.set('gl', 'vn');
  url.searchParams.set('hl', 'vi');
  url.searchParams.set('num', String(Math.min(Math.max(limit, 1), 15)));
  url.searchParams.set('api_key', apiKey);

  try {
    const res = await fetchWithTimeout(url.toString(), { method: 'GET' });
    if (res.status === 401 || res.status === 403) {
      return {
        platform: 'Google Shopping VN',
        status: 'unauthorized',
        listings: [],
        fetchedAt,
        message: 'SERPAPI_API_KEY không hợp lệ hoặc đã hết quyền.',
      };
    }
    if (res.status === 429) {
      return {
        platform: 'Google Shopping VN',
        status: 'rate-limited',
        listings: [],
        fetchedAt,
        message: 'SerpApi đã chạm giới hạn lượt gọi (HTTP 429).',
      };
    }
    if (!res.ok) {
      return {
        platform: 'Google Shopping VN',
        status: 'unavailable',
        listings: [],
        fetchedAt,
        message: `SerpApi lỗi HTTP ${res.status}.`,
      };
    }

    const json = (await res.json()) as {
      error?: string;
      shopping_results?: Array<Record<string, unknown>>;
    };
    if (json.error) {
      return {
        platform: 'Google Shopping VN',
        status: 'unavailable',
        listings: [],
        fetchedAt,
        message: `SerpApi báo lỗi: ${json.error}`,
      };
    }

    const rows = json.shopping_results ?? [];
    const listings: LiveListing[] = [];
    for (const row of rows.slice(0, limit)) {
      const title = typeof row.title === 'string' ? row.title.trim() : '';
      const price = Number(row.extracted_price ?? 0);
      const sellerName = typeof row.source === 'string' ? row.source.trim() : 'Nhà bán lẻ VN';
      if (!title || !Number.isFinite(price) || price <= 0) continue;

      const lowerSeller = sellerName.toLowerCase();
      const detectedPlatform = lowerSeller.includes('shopee')
        ? 'Shopee'
        : lowerSeller.includes('tiktok')
          ? 'TikTok Shop'
          : lowerSeller.includes('lazada')
            ? 'Lazada'
            : lowerSeller.includes('tiki')
              ? 'Tiki'
              : sellerName;

      listings.push({
        platform: detectedPlatform,
        listingId: String(row.product_id ?? row.position ?? listings.length + 1),
        title,
        sellerId: sellerName.toLowerCase().replace(/\s+/g, '_'),
        sellerName,
        productUrl: sanitizeMarketplaceUrl(row.product_link ?? row.link),
        listingPrice: Math.round(price),
        currency: 'VND',
        shippingFee: null,
        discount: null,
        rating: Number.isFinite(Number(row.rating)) ? Number(row.rating) : null,
        soldCount: Number.isFinite(Number(row.reviews)) ? Number(row.reviews) : null,
        source: 'serpapi_google_shopping_vn',
        fetchedAt,
        isDemo: false,
      });
    }

    return {
      platform: 'Google Shopping VN',
      status: 'success',
      listings,
      fetchedAt,
      message: `Đã lấy ${listings.length} mức giá thời gian thực tại Việt Nam qua Google Shopping API.`,
    };
  } catch (err) {
    return {
      platform: 'Google Shopping VN',
      status: 'unavailable',
      listings: [],
      fetchedAt,
      message: err instanceof Error ? err.message : 'Lỗi kết nối SerpApi Google Shopping.',
    };
  }
}

export async function queryAllLiveMarketplaces(
  keyword: string,
  platformFilter: 'all' | 'shopee' | 'tiktok_shop' | 'google_shopping_vn' = 'all',
  limit = 6
): Promise<{
  adapters: MarketplaceAdapterResult[];
  listings: LiveListing[];
}> {
  const tasks: Array<Promise<MarketplaceAdapterResult>> = [];
  if (platformFilter === 'all' || platformFilter === 'shopee') {
    tasks.push(fetchShopeeAffiliateLive(keyword, limit));
  }
  if (platformFilter === 'all' || platformFilter === 'tiktok_shop') {
    tasks.push(fetchTikTokShopLive(keyword, limit));
  }
  if (platformFilter === 'all' || platformFilter === 'google_shopping_vn') {
    tasks.push(fetchGoogleShoppingVnLive(keyword, limit));
  }

  const adapters = await Promise.all(tasks);
  const listings = adapters
    .flatMap((a) => a.listings)
    .sort((a, b) => a.listingPrice - b.listingPrice);

  return { adapters, listings };
}
