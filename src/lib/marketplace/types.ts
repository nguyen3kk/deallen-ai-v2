export type MarketplacePlatform = 'Shopee' | 'TikTok Shop' | 'Google Shopping VN';

export type SourceStatus =
  | 'configured'
  | 'unauthorized'
  | 'unavailable'
  | 'rate-limited'
  | 'success';

export interface LiveListing {
  platform: string;
  listingId: string;
  title: string;
  sellerId: string;
  sellerName: string;
  productUrl: string | null;
  listingPrice: number;
  currency: 'VND';
  shippingFee: number | null;
  discount: number | null;
  rating: number | null;
  soldCount: number | null;
  source: string;
  fetchedAt: string;
  isDemo: false;
}

export interface MarketplaceAdapterResult {
  platform: MarketplacePlatform;
  status: SourceStatus;
  listings: LiveListing[];
  fetchedAt: string;
  message: string;
}

export interface MarketplaceConfigSummary {
  shopeeConfigured: boolean;
  tiktokConfigured: boolean;
  serpApiConfigured: boolean;
  anyLiveConfigured: boolean;
}
