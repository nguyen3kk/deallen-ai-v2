# Design Document: marketplace-integration

## 1. Tổng quan

Tài liệu này thiết kế cách DealLen chuyển từ mảng sản phẩm cố định (`src/data/products.ts`) sang dữ liệu chuẩn hóa lấy qua một Route Handler phía máy chủ, theo `requirements.md` (12 yêu cầu).

Nguyên tắc thiết kế:

1. **Mở rộng, không viết lại.** `page.tsx`, `globals.css`, `Artworks.tsx` được giữ và chỉ chỉnh ở những chỗ yêu cầu bắt buộc. `src/data/products.ts` không bị sửa cho tới bước dọn dẹp cuối.
2. **Dữ liệu thiếu là `null`, không phải `0`.** Mọi tính toán phải xử lý `null` tường minh.
3. **Dữ liệu demo và dữ liệu thật tách biệt từ kiểu dữ liệu tới giao diện.**
4. **Không giả định API đã được cấp quyền.** Adapter Shopee và TikTok chỉ là khung có Authorization_Gate. Phần gọi API thật bị chặn tới khi có credential và tài liệu chính thức (xem nhóm công việc bị chặn trong `tasks.md`).
5. **Phần logic thuần (chuẩn hóa, nhóm, tính giá, sắp xếp) tách khỏi Next.js** để kiểm thử được bằng công cụ test thuần.

Ngoài phạm vi: các chức năng AI (xem Spec `ai-product-matching`), database, đăng nhập, deploy (Requirement 12.5).

## 2. Ràng buộc từ hiện trạng đã xác minh

| Mục | Hiện trạng | Hệ quả thiết kế |
|---|---|---|
| Next.js 16.4.6, React 19, TS strict | Đã kiểm tra bằng `tsc --noEmit` và `next build`, cả hai đạt. | Dùng App Router, Route Handler `GET`. Theo tài liệu đi kèm (`node_modules/next/dist/docs/.../15-route-handlers.md`), Route Handler không được cache mặc định. |
| Alias `@/*` | Có trong `tsconfig.json`. | Mã trong `src/lib/marketplace/**` dùng import tương đối để chạy được trong test thuần (xem D-TEST). Phần UI dùng `@/*`. |
| Node.js v26.13.0 | Có trên máy phát triển. | Node chạy được tệp `.ts` trực tiếp, nên test có thể không cần thư viện (xem D-TEST). |
| Chưa có `src/app/api`, test, lint, git | | Thêm mới. |
| `Offer.shipping`, `Offer.discount` là `number` bắt buộc | Dữ liệu demo luôn có số. | Demo_Adapter giữ nguyên các số này (nhãn demo). Kiểu chuẩn hóa cho phép `null`. |
| `Offer.trust` là điểm tự đặt | Đang dùng để xếp hạng "Tín hiệu đánh giá cao". | Bị loại khỏi mô hình chuẩn hóa (Requirement 5.9, 8.12). |
| `finalPrice`, `money`, `normalize` trong `products.ts` | `products.ts` không import gì. | Tái sử dụng nguyên vẹn (Requirement 12.1). |
| `Artworks.tsx` import type `ArtworkKind` từ `@/data/products` | | Không đổi, giữ nguồn type này tới bước dọn dẹp cuối. |

## 3. Kiến trúc

### 3.1. Sơ đồ thành phần

```mermaid
flowchart LR
  subgraph Browser["Trình duyệt (client components)"]
    UI["page.tsx + components"] --> Hook["useProductSearch"]
  end
  Hook -- "GET /api/search?q=" --> Route["src/app/api/search/route.ts"]
  subgraph Server["Máy chủ (server only)"]
    Route --> Val["Validate q + rate limit"]
    Val --> SS["searchService"]
    SS --> Cache["Cache TTL 300s"]
    SS --> Gate["Authorization_Gate + config"]
    Gate --> Demo["demoAdapter"]
    Gate --> Shopee["shopeeAdapter"]
    Gate --> Tiktok["tiktokAdapter"]
    Demo --> Norm["normalizer"]
    Shopee --> Norm
    Tiktok --> Norm
    Norm --> Grp["ProductGrouper (rule-based)"]
    Grp --> Price["pricing: estimatedCheckout, sort, spread"]
  end
  Shopee -. "HTTPS, chỉ khi được cấp quyền" .-> ShopeeAPI[("Shopee Affiliate Open API")]
  Tiktok -. "HTTPS, chỉ khi được cấp quyền" .-> TiktokAPI[("TikTok Shop API")]
```

Các đường nét đứt chỉ chạy khi đủ credential và khả năng đã được xác minh. Hiện tại không có đường nào trong hai đường này được chạy.

### 3.2. Cấu trúc thư mục đề xuất

```text
src/
  app/
    api/search/route.ts            Route Handler GET, mỏng: validate, gọi service, map lỗi
    page.tsx                       Giữ; chuyển sang dữ liệu từ hook, tách bớt component
  components/
    Artworks.tsx                   Giữ nguyên
    ProductCard.tsx                Tách từ page.tsx
    CompareModal.tsx               Tách từ page.tsx
    SourceStatusBar.tsx            Mới: trạng thái từng nguồn
    SearchStates.tsx               Mới: loading, error (Thử lại), empty
  hooks/
    useProductSearch.ts            Mới: fetch, AbortController, state loading/error/data
  lib/marketplace/                 Logic thuần, import tương đối, không import next/react
    types.ts                       Kiểu dữ liệu chuẩn hóa
    config.ts                      Danh sách tên miền, khả năng, tên biến môi trường (không đọc secret)
    normalizer.ts                  Raw -> MarketplaceListing/Seller/PriceObservation + dropReasons
    grouping.ts                    ProductGrouper rule-based
    pricing.ts                     estimatedCheckoutCost, sortOffers, priceSpread
    query.ts                       parseSearchQuery, foldVietnamese (dùng lại normalize)
    adapters/
      types.ts                     Interface MarketplaceAdapter, AdapterResult
      demoAdapter.ts
      shopeeAdapter.ts             Khung + gate, chưa gọi API
      tiktokAdapter.ts             Khung + gate, chưa gọi API
    server/                        Chỉ import từ server (có `import "server-only"`)
      env.ts                       Đọc biến môi trường, trả về { configured: boolean } cho UI, không lộ giá trị
      searchService.ts
      cache.ts
      rateLimit.ts
  data/
    products.ts                    Giữ nguyên tới bước dọn dẹp
    demoCatalog.ts                 Mới: thuộc tính có cấu trúc cho 6 sản phẩm demo (mục 6.1)
tests/                             Test thuần, đặt ngoài src để không bị Next đóng gói
```

Ghi chú: `import "server-only"` hoạt động trong Next mà không cần cài thêm gói. Việc này cần được xác minh bằng `next build` trong task tương ứng. Các tệp có `server-only` không được import vào test thuần. Vì vậy `searchService.ts` nhận `env`, `cache`, `clock` qua tham số (dependency injection) và chỉ có `route.ts` nối chúng lại.

## 4. Mô hình dữ liệu

Quy ước chung:

- Giá trị chưa biết là `null`. Không có giá trị mặc định `0`, `""` hay `"N/A"`.
- Thời gian là chuỗi ISO 8601 UTC (`2026-01-31T09:15:00.000Z`).
- Tiền tệ lưu bằng `{ amount: number; currency: string }`. Với `VND`, `amount` là **số nguyên đồng** (VND không có đơn vị nhỏ hơn đồng). Đây là cách hiểu Requirement 1.3 cho VND, xem mục 14 (S2). Với tiền tệ khác, đơn vị phải lấy từ tài liệu chính thức; hiện chỉ `VND` được hiển thị, các tiền tệ khác bị loại với lý do `unsupported-currency`.

### 4.1. Kiểu cơ bản

```ts
type Platform = "Shopee" | "TikTok Shop";
type SourceKind = "demo" | "shopee-affiliate-api" | "tiktok-shop-api";
type SourceStatus = "configured" | "unauthorized" | "unavailable" | "rate-limited" | "success";
type ItemCondition = "new" | "refurbished" | "used";

interface Money { amount: number; currency: string }      // VND: số nguyên đồng

interface Provenance {
  source: SourceKind;      // nơi dữ liệu thực sự đến từ
  fetchedAt: string;       // ISO 8601 UTC
  isDemo: boolean;         // true khi và chỉ khi source === "demo"
}
```

### 4.2. CanonicalProduct

Sản phẩm chuẩn hóa mà một nhóm listing cùng tham chiếu. Trong Spec này nó được tạo bằng **quy tắc**, không phải AI.

```ts
type VariantAttributes = Record<string, string | null>;   // ví dụ { color: "hồng", length: "1 m" }

interface CanonicalProduct {
  id: string;                         // ổn định, xem 6.3
  brand: string | null;
  baseModel: string | null;
  displayName: string;                // lấy từ nguồn, hiển thị dưới dạng văn bản đã thoát ký tự
  category: string | null;            // null với listing thật chưa có phân loại
  condition: ItemCondition | null;
  variant: VariantAttributes | null;  // null = nguồn không cung cấp biến thể
  variantStatus: "declared" | "unverified";
  identifiers: { gtin: string | null };   // chỉ điền khi nguồn cung cấp
  artwork: ArtworkKind | null;        // chỉ dữ liệu demo có; null -> hình minh họa trung tính
  isDemo: boolean;
}
```

Quy tắc `variantStatus`:

- `declared`: `variant` khác `null`, có ít nhất một thuộc tính và mọi giá trị đều khác `null`.
- `unverified`: các trường hợp còn lại. Giao diện hiển thị "Chưa xác minh biến thể" (Requirement 2.3, 2.4).

### 4.3. MarketplaceListing

```ts
interface MarketplaceListing {
  platform: Platform;
  listingId: string;                  // bắt buộc, duy nhất trong cùng platform
  title: string;                      // bắt buộc
  sellerKey: string;                  // `${platform}:${sellerId}`
  productUrl: string | null;          // đã qua allowlist, ngược lại null
  condition: ItemCondition | null;
  brand: string | null;
  baseModel: string | null;
  variant: VariantAttributes | null;
  listingPrice: Money;                // Listed_Price, bắt buộc, hữu hạn, > 0
  shippingFee: Money | null;          // null = chưa biết
  discount: Money | null;             // null = chưa biết; 0 chỉ khi nguồn khẳng định không có ưu đãi
  promoTerms: string | null;
  sourceNote: string | null;          // ghi chú tự do từ nguồn (chỉ hiển thị)
  provenance: Provenance;
}
```

Ghi chú: `sellerId` là trường bắt buộc trong Requirement 1.1. Listing mà nguồn không cung cấp `sellerId` bị loại với lý do `missing-seller-id`, vì không thể tạo Seller đúng nghĩa (Requirement 1.6).

`Final_Checkout_Price` không có trường nào trong mô hình (Requirement 1.5).

### 4.4. Seller

```ts
interface Seller {
  key: string;                        // `${platform}:${sellerId}`
  platform: Platform;
  sellerId: string;
  displayName: string;
  verificationEvidence: string | null;   // luôn null trong Spec này
}

interface SellerLink {                // liên kết "cùng người bán" giữa hai sàn
  a: string; b: string;               // seller key
  evidence: string;                   // bắt buộc, khác rỗng
}
```

- Hai Seller trùng `displayName` ở hai sàn vẫn là hai thực thể (Requirement 2.6).
- `SellerLink` chỉ được tạo khi có bằng chứng (Requirement 2.7). Spec này không có nguồn bằng chứng nào, nên danh sách `SellerLink` luôn rỗng. Giao diện không hiển thị câu "cùng người bán" ở bất kỳ đâu.
- Dữ liệu demo hiện có hai sàn dùng cùng tên người bán (ví dụ "Âm Thanh Bốn Mùa"). Chúng vẫn là hai Seller riêng. Ghi chú gốc "Chưa xác minh cùng chủ" được giữ ở `sourceNote` nếu có.

### 4.5. PriceObservation

```ts
interface PriceObservation {
  listingKey: string;                 // `${platform}:${listingId}`
  currency: string;
  rawPrice: number;                   // đúng giá trị nguồn trả về sau khi chuyển đơn vị theo tài liệu
  observedAt: string;                 // = fetchedAt của lần gọi
  source: SourceKind;
  promoTerms: string | null;
  shippingFee: number | null;
  discount: number | null;
}
```

Spec này **không lưu** PriceObservation (không có database). Chúng được tạo trong mỗi phản hồi để sau này có thể ghi lại. Vì chưa có dữ liệu lịch sử, không có chức năng nào được phép nói về xu hướng giá hoặc giảm giá bất thường.

### 4.6. Các khái niệm giá

| Khái niệm | Nơi lưu | Ghi chú |
|---|---|---|
| Listed_Price | `MarketplaceListing.listingPrice` | Giá nguồn trả về. |
| Observed_Price | `PriceObservation.rawPrice` tại `observedAt` | Cùng giá trị, kèm thời điểm. |
| Estimated_Checkout_Cost | Tính trong `pricing.ts`, trả về trong phản hồi, `null` khi thiếu | Không phải giá cuối. |
| Final_Checkout_Price | Không lưu | DealLen không biết. |

### 4.7. Kết quả trả về cho trình duyệt

```ts
interface OfferView {
  listing: MarketplaceListing;
  seller: Seller;
  estimatedCheckout: number | null;   // VND, null khi thiếu phí hoặc ưu đãi
  missing: Array<"shippingFee" | "discount">;
  isStale: boolean;                   // fetchedAt cũ hơn 24 giờ so với generatedAt
}

interface ProductGroup {
  product: CanonicalProduct;
  offers: OfferView[];                // đã sắp xếp theo mục 7.2
  comparableCount: number;            // số offer có estimatedCheckout khác null
  spread: { amount: number; percent: number } | null;   // null khi comparableCount < 2
}

interface SourceReport {
  platform: Platform | "demo";
  status: SourceStatus;
  fetchedAt: string | null;
  message: string;                    // tiếng Việt, không chứa dữ liệu thô
  droppedCount: number;
  dropReasons: Record<string, number>;
  servedFromCache: boolean;
}

interface SearchResponse {
  query: string;
  mode: "demo" | "live" | "fallback-demo";
  generatedAt: string;
  liveGroups: ProductGroup[];
  demoGroups: ProductGroup[];         // luôn tách khỏi liveGroups (Requirement 5.5)
  sources: SourceReport[];
  notice: string | null;              // ví dụ: dữ liệu là minh họa vì nguồn thật chưa khả dụng
}

interface ApiError { error: { code: "invalid_query" | "rate_limited" | "timeout" | "internal"; message: string } }
```

Phản hồi **không** chứa: phản hồi thô của sàn, header xác thực, chữ ký, token hay tên biến môi trường (Requirement 6.10).

## 5. Marketplace Adapter

### 5.1. Hợp đồng

```ts
interface AdapterContext { signal: AbortSignal; now: () => Date }

interface AdapterResult {
  platform: Platform | "demo";
  status: SourceStatus;
  listings: MarketplaceListing[];
  sellers: Seller[];
  observations: PriceObservation[];
  fetchedAt: string;
  message: string;
  droppedCount: number;
  dropReasons: Record<string, number>;
}

interface MarketplaceAdapter {
  id: "demo" | "shopee" | "tiktok";
  describe(): { configured: boolean; capabilities: CapabilityState[] };   // không gọi mạng
  search(query: string, ctx: AdapterContext): Promise<AdapterResult>;
}

interface CapabilityState { name: string; verified: boolean }  // "chưa xác minh" tới khi có kiểm thử live (Requirement 4.4)
```

### 5.2. Ánh xạ trạng thái

| Tình huống | `status` | `listings` |
|---|---|---|
| Thiếu biến môi trường bắt buộc (gate chặn, không gọi mạng) | `unauthorized` | `[]` |
| HTTP 401 hoặc 403 | `unauthorized` | `[]` |
| HTTP 429 | `rate-limited` | `[]` (service có thể thay bằng cache còn hạn, mục 8.4) |
| Hết 8 giây, HTTP 5xx, lỗi mạng | `unavailable` | `[]` |
| Phản hồi không phải JSON hoặc sai lược đồ | `unavailable` | `[]`, không chuyển dữ liệu cho Normalizer (Requirement 10.1) |
| Hợp lệ | `success` | các listing đã chuẩn hóa |
| Đã cấu hình credential nhưng chưa gọi (ví dụ chế độ `demo`) | `configured` | `[]` |

`configured` chỉ được `describe()` và chế độ `demo` báo cáo, vì nó có nghĩa là "có credential, chưa có lần gọi thành công nào" (Requirement 3.7).

### 5.3. Hành vi gọi mạng (chỉ áp dụng cho adapter thật)

- Timeout 8 giây mỗi lần gọi bằng `AbortSignal.timeout(8000)` kết hợp với signal tổng 15 giây của yêu cầu.
- Tối đa 2 lần thử lại cho `unavailable` và `rate-limited`, khoảng chờ tăng dần (500 ms, 1500 ms) hoặc `Retry-After` nếu có. **Chỉ thử lại khi thời gian còn lại của yêu cầu đủ**. Nhờ vậy giới hạn 15 giây (Requirement 10.4) luôn thắng, xem S3 ở mục 14.
- Tên miền gọi ra là hằng số trong `config.ts`. Không có đường nào nhận URL từ người dùng (Requirement 9.9).
- Không scraping, không vượt đăng nhập hay CAPTCHA (Requirement 3.10).

### 5.4. demoAdapter

- Không gọi mạng. Đọc `products.ts` và `demoCatalog.ts` rồi chuyển qua Normalizer.
- Gán `provenance.source = "demo"`, `isDemo = true`.
- Lọc theo truy vấn bằng `normalize()` có sẵn, trên cùng các trường như `page.tsx` đang dùng (tên, model, danh mục, mô tả) để giữ hành vi tìm kiếm quen thuộc.
- Giữ `shipping` và `discount` hiện có làm `shippingFee` và `discount` (nhãn demo). Giữ `notes` ở `sourceNote`. `promoTerms = null` vì dữ liệu gốc không có điều kiện ưu đãi có cấu trúc.
- Bỏ trường `trust`.
- `platform` giữ nguyên "Shopee" hoặc "TikTok Shop" của dữ liệu mẫu, vì đó là nhãn minh họa. Mọi hiển thị đều kèm nhãn "Dữ liệu minh họa" dựa trên `isDemo`.

### 5.5. shopeeAdapter và tiktokAdapter (khung)

- Cài đặt `describe()` và Authorization_Gate. `search()` hiện trả `unauthorized` kèm thông điệp tiếng Việt rõ ràng khi thiếu credential.
- **Chưa có ánh xạ trường, chữ ký hay endpoint**. Những phần đó phải lấy từ tài liệu chính thức hiện hành khi có quyền truy cập (Requirement 4.5, 4.6). Không đoán schema.
- Tên biến môi trường dự kiến (xác nhận khi đọc tài liệu chính thức):
  - Chung: `DEALLEN_DATA_MODE`
  - Shopee: `SHOPEE_APP_ID`, `SHOPEE_APP_SECRET`
  - TikTok Shop: `TIKTOK_APP_KEY`, `TIKTOK_APP_SECRET`, `TIKTOK_REDIRECT_URI`
- OAuth TikTok (Requirement 4.7, 4.8, 9.7) chỉ được thiết kế chi tiết khi xác nhận loại API và scope. Hiện nằm trong nhóm công việc bị chặn.

### 5.6. Authorization_Gate

```text
gate(adapter) =
  nếu thiếu biến môi trường bắt buộc  -> { allowed: false, status: "unauthorized" }
  nếu thao tác không nằm trong khả năng khai báo -> { allowed: false }
  ngược lại -> { allowed: true }
```

- Khả năng của từng nguồn khai báo trong `config.ts` với `verified: false` mặc định. Chỉ kết quả của bước kiểm tra live thủ công (Requirement 11.12) mới được đổi thành `true`, bằng một thay đổi mã có ghi nhận.
- Giao diện không gọi một nguồn là "đã tích hợp" nếu mọi khả năng của nó còn `verified: false` (Requirement 4.4).

## 6. Chuẩn hóa, nhóm sản phẩm, tính giá

### 6.1. Dữ liệu demo có cấu trúc (`demoCatalog.ts`)

Dữ liệu demo gốc không có thương hiệu, model hay biến thể dạng cấu trúc. `demoCatalog.ts` bổ sung chúng **chỉ bằng cách đọc lại các chuỗi đã có** trong `products.ts`, không thêm thông tin mới:

| id | brand | baseModel | variant (từ chuỗi gốc) | condition |
|---|---|---|---|---|
| buds-s2 | `null` | "Halo Buds" | `{ version: "S2" }` | `null` |
| volt20 | `null` | "Volt Mini" | `{ power: "20W", port: "USB-C" }` | `null` |
| loop-m1 | `null` | "Loop Mouse" | `{ model: "M1", color: "hồng" }` | `null` |
| flex100 | `null` | "Flex C-C" | `{ power: "100W", length: "1 m" }` | `null` |
| pebble68 | `null` | "Pebble Keys" | `{ layout: "68 phím" }` | `null` |
| auro-x | `null` | "Auro X" | `{ type: "chụp tai", anc: "chống ồn" }` | `null` |

`brand` và `condition` để `null` vì dữ liệu gốc không nêu. Điều này nhất quán với nguyên tắc không bịa thông tin. Khi so sánh, nhóm vẫn được hình thành vì `baseModel` và các thuộc tính biến thể đều đã khai báo.

Giá trị cụ thể trong bảng cần được người dùng rà soát một lần khi duyệt tài liệu này.

### 6.2. Normalizer

```ts
normalizeRaw(raw: unknown, platform: Platform, source: SourceKind, fetchedAt: string, rules: PlatformRules):
  { listing: MarketplaceListing; seller: Seller; observation: PriceObservation } | { dropped: DropReason }
```

Quy tắc loại bản ghi (Requirement 1.8, 1.9) với `DropReason`:

| Lý do | Điều kiện |
|---|---|
| `missing-listing-id` | `listingId` thiếu hoặc rỗng |
| `missing-title` | `title` thiếu hoặc rỗng |
| `missing-seller-id` | `sellerId` thiếu hoặc rỗng |
| `invalid-price` | `listingPrice` không phải số hữu hạn, bằng hoặc nhỏ hơn 0, hoặc không phải số nguyên đồng khi `VND` |
| `missing-price` | `listingPrice` thiếu |
| `unsupported-currency` | tiền tệ không phải `VND` |
| `malformed-record` | không phải đối tượng |

Quy tắc không loại bản ghi mà chỉ đặt `null`:

- `productUrl` không phải `https` thuộc tên miền cho phép của sàn -> `null` (Requirement 1.10). Phân tích bằng `new URL()` rồi so khớp `hostname` đúng bằng hoặc kết thúc bằng `.<domain>`. Không so khớp chuỗi con.
- `shippingFee`, `discount`, `condition`, `variant`, `brand`, `baseModel` thiếu -> `null`.
- Chuỗi văn bản được cắt khoảng trắng và giới hạn độ dài (title 300 ký tự, tên người bán 120 ký tự). Không lưu HTML. Mọi hiển thị đi qua JSX nên được thoát ký tự mặc định. Không dùng `dangerouslySetInnerHTML` ở bất cứ đâu (Requirement 9.10).

Tính chất: hàm thuần, kết quả xác định, giữ nguyên thứ tự đầu vào, bản ghi hợp lệ không bị ảnh hưởng bởi bản ghi lỗi bên cạnh (Requirement 10.2).

### 6.3. ProductGrouper (rule-based)

```ts
interface ProductGrouper { group(listings: MarketplaceListing[]): CanonicalProduct[] & membership }
```

`ProductGrouper` là **điểm cắm** cho Spec `ai-product-matching`. Bộ nhóm quy tắc trong Spec này là triển khai mặc định.

Khóa nhóm:

```text
key = [brand ?? "", baseModel, stableStringify(sortedVariantEntries), condition ?? ""].join("|")  // đã chuẩn hóa bằng normalize()
```

Quy tắc:

1. Listing có `baseModel = null` không được nhóm với ai. Mỗi cái là một nhóm riêng, `variantStatus = "unverified"`.
2. Hai listing chỉ cùng nhóm khi `baseModel`, `brand`, `condition` bằng nhau **và** tập thuộc tính `variant` bằng nhau với mọi giá trị khác `null` (Requirement 2.2).
3. Listing có `variant = null` hoặc có thuộc tính `null` -> nhóm riêng ở trạng thái `unverified` (Requirement 2.3). Giao diện hiển thị "Chưa xác minh biến thể" (Requirement 2.4).
4. `condition` khác nhau (mới, tân trang) -> nhóm khác nhau (Requirement 2.5). Hai listing cùng `baseModel` nhưng khác `condition = null` và `condition = "new"` cũng tách nhóm, vì chưa biết không bằng "mới".
5. Không bao giờ gộp listing `isDemo = true` với listing thật (Requirement 5.5). `isDemo` là một phần của khóa nhóm và nhóm được trả về trong hai mảng riêng.
6. Thứ tự đầu ra xác định: nhóm sắp theo khóa, offer trong nhóm sắp theo mục 7.2, hòa thì theo `listingKey` (Requirement 2.8).
7. Không dùng tên người bán, hình ảnh hay mô tả để suy ra cùng sản phẩm.

`CanonicalProduct.id` = `grp_` + băm ngắn ổn định của khóa nhóm (ví dụ 12 ký tự đầu của SHA-1 hex, tính bằng `node:crypto` ở server). Với nhóm demo, dùng `id` demo hiện có (`buds-s2`...) để chức năng Yêu thích và khóa React không đổi hành vi.

## 7. Tính giá

### 7.1. Estimated_Checkout_Cost

```ts
estimatedCheckoutCost(l: MarketplaceListing): number | null =
  l.shippingFee === null || l.discount === null || các đơn vị tiền khác nhau ? null
  : l.listingPrice.amount + l.shippingFee.amount - l.discount.amount
```

Kết quả âm bị chặn: nếu `price + ship - discount < 0` thì trả `null` (dữ liệu bất thường, không hiển thị số âm).

Phép tính tái sử dụng công thức của `finalPrice` hiện có, nhưng bản mới nhận `null` (Requirement 7.2, 7.3, 12.1). `finalPrice` cũ vẫn tồn tại cho tới bước dọn dẹp.

### 7.2. Thứ tự offer

Trong một nhóm: offer có `estimatedCheckout` khác `null` trước, tăng dần theo `estimatedCheckout`. Sau đó offer có `null`, tăng dần theo `listingPrice`. Hòa thì theo `listingKey` (Requirement 7.7).

### 7.3. Chênh lệch giá

- Chỉ tính trên offer có `estimatedCheckout` khác `null` trong cùng nhóm (Requirement 7.8).
- `spread.amount = max - min`, `spread.percent = round(100 * (max - min) / max)`.
- Nếu `comparableCount < 2` thì `spread = null` và giao diện hiển thị "Chưa đủ dữ liệu để so sánh" (Requirement 7.9).
- Số này luôn là chênh lệch **giữa các offer đang hiển thị**, không phải "mức giảm giá". Dấu `*` không chú thích trên thẻ hiện tại được bỏ.

### 7.4. Độ cũ dữ liệu

`isStale = generatedAt - fetchedAt > 24 giờ`. Với dữ liệu demo, `fetchedAt` là thời điểm tạo phản hồi nên không bao giờ cũ, nhưng nhãn "Dữ liệu minh họa" luôn hiển thị.

Lưu ý: `fetchedAt` của demo là thời điểm chạy, **không** phải thời điểm quan sát giá thật. Giao diện không hiển thị "cập nhật lúc ..." cho offer demo vì điều đó gây hiểu nhầm. Chỉ offer thật hiển thị thời điểm cập nhật.

## 8. Search Service và Search API

### 8.1. Chế độ dữ liệu

`DEALLEN_DATA_MODE`:

| Giá trị | Hành vi |
|---|---|
| `demo` (mặc định khi thiếu hoặc không hợp lệ) | Chỉ gọi demoAdapter. Không gọi mạng. `sources` có thêm mục Shopee và TikTok với `status` từ `describe()` (`configured` hoặc `unauthorized`) và thông điệp "Chưa gọi vì đang ở chế độ dữ liệu minh họa". |
| `live` | Gọi Shopee và TikTok song song. Không dùng demo. |
| `fallback-demo` | Gọi live. Nếu mọi nguồn thật có `status` khác `success` thì trả `demoGroups` kèm `notice` giải thích. |

Giá trị khác nhau của biến này chỉ do người vận hành đặt, không đến từ yêu cầu của người dùng.

### 8.2. Luồng xử lý `searchService.search(rawQuery)`

1. Nhận `query` đã được route validate.
2. Tính khóa cache `platform + normalize(query)` cho từng nguồn.
3. Với mỗi adapter của chế độ hiện tại: dùng cache còn hạn (TTL 300 giây) hoặc gọi `adapter.search()` song song bằng `Promise.allSettled`.
4. Adapter nào ném lỗi chưa xử lý -> `status = "unavailable"` cho nguồn đó, nguồn khác không bị ảnh hưởng (Requirement 10.3).
5. Gom listing -> nhóm -> tính giá -> sắp xếp.
6. Trả `SearchResponse`.

Toàn bộ chạy dưới một `AbortSignal.timeout(15000)` (Requirement 10.4). Khi hết hạn, nguồn chưa trả về được ghi là `unavailable` và các nguồn đã có vẫn được trả (kết quả một phần).

### 8.3. Route Handler `GET /api/search`

```text
GET /api/search?q=<chuỗi 1..100 ký tự sau khi cắt khoảng trắng>
200 SearchResponse
400 { error: { code: "invalid_query", message: "Vui lòng nhập từ khóa từ 1 đến 100 ký tự." } }
429 { error: { code: "rate_limited", message: "Bạn thao tác hơi nhanh, vui lòng thử lại sau ít phút." } } + Retry-After
500 { error: { code: "internal",     message: "Đã có lỗi xảy ra. Vui lòng thử lại." } }
```

- Chỉ phương thức `GET`. Các phương thức khác trả 405 theo mặc định của Next.
- Đặt `export const dynamic = "force-dynamic"` để không bị cache tĩnh.
- `q` được đọc từ `request.nextUrl.searchParams`, cắt khoảng trắng, kiểm tra độ dài theo ký tự (code point), loại ký tự điều khiển. Không dùng `q` ghép vào URL, đường dẫn hay lệnh. Adapter thật phải truyền `q` như tham số được mã hóa hoặc trường GraphQL biến, không nối chuỗi (Requirement 9.8).
- Nhật ký lỗi chỉ ghi mã lỗi, tên nguồn và thông điệp đã loại bỏ header hoặc secret. Không ghi `q` nguyên văn ở mức info (tránh thu thập dữ liệu người dùng không cần thiết).
- Header phản hồi: `Cache-Control: no-store`.

### 8.4. Cache

- Map trong bộ nhớ tiến trình, khóa `platform|normalize(query)`, TTL tối đa 300 giây, tối đa 200 khóa (loại khóa cũ nhất khi đầy).
- Lưu `AdapterResult` đã chuẩn hóa, không lưu phản hồi thô.
- Khi nguồn trả `rate-limited` và có bản cache còn hạn, trả bản cache kèm `fetchedAt` gốc và `servedFromCache = true` (Requirement 10.5). Vì chỉ giữ bản còn hạn TTL, nếu không có thì trả danh sách rỗng cho nguồn đó.
- Chỉ cache kết quả `success`. Không cache lỗi.
- Hạn chế đã biết: trên Vercel serverless, mỗi instance có bộ nhớ riêng và có thể bị thu hồi, nên cache chỉ có tác dụng cơ hội (best effort). Chấp nhận được ở mức contest, ghi rõ trong tài liệu (S4).
- Cache không lưu dữ liệu demo (không tốn kém, không cần).

### 8.5. Rate limit

- Cửa sổ cố định 60 giây, tối đa 30 yêu cầu mỗi khóa (Requirement 6.9).
- Khóa là IP đầu tiên của `x-forwarded-for`, nếu thiếu thì `x-real-ip`, nếu thiếu nữa thì `"unknown"`.
- Map có giới hạn kích thước (tối đa 5.000 khóa, dọn khóa hết hạn) để tránh phình bộ nhớ.
- Hạn chế: `x-forwarded-for` có thể bị giả mạo nếu không đứng sau proxy tin cậy, và giới hạn theo instance. Đây là biện pháp giảm thiểu chứ không phải chặn tuyệt đối (S4).

## 9. Giao diện

Nguyên tắc: giữ bố cục, màu hồng, Montserrat và các lớp CSS hiện có. Phần CSS mới nối vào cuối `globals.css`, dùng lại biến và kiểu nút, thẻ, viền hiện có.

### 9.1. Luồng dữ liệu phía client

`useProductSearch(query)` giữ trạng thái:

```ts
type SearchState =
  | { phase: "loading" }
  | { phase: "error"; message: string }             // tiếng Việt, không có stack hay mã nội bộ
  | { phase: "ready"; data: SearchResponse };
```

- Gửi `fetch("/api/search?q=...")` với `AbortController`, hủy yêu cầu cũ khi có yêu cầu mới (tránh kết quả về trễ ghi đè kết quả mới).
- Tìm kiếm chỉ chạy khi người dùng gửi biểu mẫu (hành vi hiện tại). Danh mục, sắp xếp, yêu thích vẫn lọc phía client trên dữ liệu đã tải.
- Khi người dùng chưa nhập từ khóa: xem S1 ở mục 14. Đề xuất: yêu cầu không có `q` ở chế độ hiệu lực `demo` trả danh mục demo, để trang chủ vẫn hiển thị sản phẩm như hiện tại.

### 9.2. Các trạng thái

| Trạng thái | Hiển thị |
|---|---|
| Đang tải | Vùng lưới sản phẩm có `aria-busy="true"` và dòng "Đang tìm deal..." (dùng lại kiểu `empty-state` hoặc thẻ khung xám cùng kích thước thẻ sản phẩm). Không có spinner trang trí rời rạc. |
| Lỗi | Hộp thông báo kiểu `empty-state` với nội dung "Chưa tải được dữ liệu. Vui lòng thử lại." và nút "Thử lại" gọi lại yêu cầu. Khi lỗi 429, nội dung "Bạn thao tác hơi nhanh, thử lại sau ít phút." Không hiển thị mã lỗi hay nội dung thô. |
| Rỗng (có nguồn, không có kết quả) | Giữ `empty-state` hiện có, với gợi ý tiếng Việt và nút "Xem toàn bộ deal" chỉ hiển thị khi thực sự có hành động đó (khi đang có bộ lọc). |
| Rỗng (không có nguồn nào thành công) | "Chưa lấy được dữ liệu từ sàn nào." kèm trạng thái từng nguồn bên dưới. |
| Kết quả một phần | Hiển thị kết quả có được và dải trạng thái nguồn nêu rõ nguồn nào lỗi. |

### 9.3. Dải trạng thái nguồn (`SourceStatusBar`)

Một dòng gọn dưới thanh bộ lọc, mỗi nguồn là một chip chỉ đọc (không phải nút):

| `status` | Nhãn tiếng Việt |
|---|---|
| `success` | "Đã lấy dữ liệu" |
| `configured` | "Đã cấu hình, chưa gọi" |
| `unauthorized` | "Chưa được cấp quyền" |
| `unavailable` | "Tạm thời không truy cập được" |
| `rate-limited` | "Đang bị giới hạn lượt gọi" |
| nguồn demo | "Dữ liệu minh họa" |

Nội dung dải và các nhãn "Dữ liệu minh họa" **chỉ** do `isDemo` và `status` quyết định, không viết cứng (Requirement 8.7). Khi `servedFromCache = true` thêm "dữ liệu lưu tạm, cập nhật lúc HH:mm dd/MM".

Hiển thị thời gian theo `Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })`. Do dữ liệu tải ở client sau khi hydrate, không có rủi ro lệch hydration.

### 9.4. Thẻ sản phẩm (`ProductCard`)

| Thành phần hiện tại | Thay đổi |
|---|---|
| "CHÊNH LỆCH GIÁ TỚI x%*" | Dùng `spread.percent` khi `spread` khác `null`. Ngược lại hiển thị "Chưa đủ dữ liệu để so sánh". Bỏ dấu `*` không có chú thích. |
| "Chi phí từ" + giá | Nếu nhóm có offer có `estimatedCheckout`: nhãn "Chi phí ước tính từ". Nếu không: nhãn "Giá niêm yết từ" và dùng `listingPrice` thấp nhất. |
| "{n} nơi bán · Demo" | `{n} nơi bán`, thêm nhãn "Dữ liệu minh họa" nếu `isDemo`. |
| Hình | `product.artwork` hiện có cho demo. Với listing thật không có hình được phép dùng: hình minh họa trung tính (Requirement 12.3), kèm không có nhãn nào gợi ý đó là sản phẩm thật. |
| Cảnh báo biến thể | Hiển thị "Chưa xác minh biến thể" khi `variantStatus = "unverified"`. |

Việc cần hình trung tính cho listing thật có thể cần thêm một biến thể `Artwork` mới. Việc này chỉ làm khi có listing thật đầu tiên (nhóm công việc bị chặn).

### 9.5. Hộp thoại so sánh (`CompareModal`)

Mỗi dòng offer hiển thị: sàn, tên người bán, giá niêm yết, nguồn dữ liệu, thời điểm cập nhật (chỉ offer thật), liên kết `productUrl` nếu khác `null`, điều kiện ưu đãi nếu có, và cảnh báo "Dữ liệu có thể đã cũ" nếu `isStale`.

- Dòng chi phí: nếu `estimatedCheckout` khác `null`, hiển thị `money(estimatedCheckout)` và công thức "giá + ship - ưu đãi". Nếu `null`: hiển thị giá niêm yết và với từng phần thiếu: "Phí vận chuyển: Chưa có dữ liệu" hoặc "Ưu đãi: Chưa có dữ liệu".
- Dòng cố định: "Chi phí là ước tính. Giá thanh toán cuối cùng cần được kiểm tra trên sàn." (Requirement 7.5)
- Liên kết: `<a target="_blank" rel="noopener noreferrer">`, chỉ khi `productUrl` khác `null`, kèm biểu tượng `external` có sẵn.
- Bỏ "Chỉ số đánh giá mẫu x/5". Không hiển thị điểm uy tín, số đánh giá hay nhận xét về người bán. Nếu cần chỗ cho thông tin này: "Đánh giá người bán: Chưa có dữ liệu".
- **Ưu tiên của bạn.** Tùy chọn "Tín hiệu đánh giá cao" dựa trên `trust` tự đặt nên bị bỏ (Requirement 5.9, 8.12). Thay bằng hai tùy chọn đều dựa trên dữ liệu có thật: "Chi phí ước tính thấp nhất" và "Giá niêm yết thấp nhất". Đây là thay đổi hành vi nhìn thấy được, cần người dùng duyệt (D-UI-1).
- **Gợi ý.** Khối "Gợi ý từ dữ liệu mẫu" đổi thành "Gợi ý theo quy tắc" kèm "Chưa dùng AI". Nội dung sinh từ các trường có thật (tên người bán, sàn, số tiền, các khoản còn thiếu). Nếu `comparableCount < 2` thì không đưa ra gợi ý và nêu lý do thiếu dữ liệu.
- Phần ghi chú cuối hộp thoại hiện hardcode "Dữ liệu và gian hàng trong bản thử nghiệm đều là ví dụ..." sẽ hiển thị có điều kiện theo `isDemo` và `status`.
- Giữ nguyên: đóng bằng Esc, `role="dialog"`, `aria-modal`, khóa cuộn nền.

### 9.6. Sắp xếp và lọc

- "Nổi bật": thứ tự trả về của service (xác định).
- "Giá thấp trước": theo `estimatedCheckout` thấp nhất của nhóm, nhóm không có giá ước tính sắp sau theo `listingPrice` thấp nhất.
- "Chênh lệch giá lớn": theo `spread.percent`, nhóm có `spread = null` ở cuối.
- Danh mục: chỉ lọc nhóm có `category`. Nhóm `category = null` xuất hiện ở "Tất cả".
- Yêu thích: lưu theo `product.id`, vẫn chỉ trong phiên (hành vi hiện tại).

### 9.7. Truy cập và thiết bị di động

- Mọi thành phần mới có `aria-label` hoặc văn bản hiển thị, dùng thẻ ngữ nghĩa (`button`, `a`, `section`).
- Vùng trạng thái dùng `role="status"` hoặc `aria-live="polite"` để người dùng trình đọc màn hình biết trạng thái thay đổi.
- Nút "Thử lại" có thể dùng bàn phím, có `:focus-visible` đã có trong CSS.
- Dải trạng thái nguồn cuộn ngang hoặc xuống dòng trên màn hình hẹp, không tràn.

## 10. Xử lý dữ liệu thiếu hoặc chưa xác minh (tổng hợp)

| Trường hợp | Mô hình | Hiển thị |
|---|---|---|
| Thiếu phí vận chuyển | `shippingFee = null`, `estimatedCheckout = null` | Giá niêm yết + "Phí vận chuyển: Chưa có dữ liệu" |
| Thiếu ưu đãi | `discount = null`, `estimatedCheckout = null` | Giá niêm yết + "Ưu đãi: Chưa có dữ liệu" |
| Không có ưu đãi (nguồn khẳng định) | `discount.amount = 0` | Tính bình thường |
| Biến thể không xác định | `variantStatus = "unverified"` | "Chưa xác minh biến thể" |
| Thiếu tình trạng hàng | `condition = null` | Không nói "hàng mới". Hiển thị "Chưa rõ tình trạng" |
| Thiếu liên kết sản phẩm | `productUrl = null` | Không hiển thị liên kết |
| Có ít hơn 2 offer so sánh được | `spread = null` | "Chưa đủ dữ liệu để so sánh" |
| Dữ liệu cũ hơn 24 giờ | `isStale = true` | "Dữ liệu có thể đã cũ" |
| Không có đánh giá thật | Không có trường | "Chưa có dữ liệu" |
| Nguồn không khả dụng | `SourceReport.status` | Nhãn trạng thái nguồn |
| Dữ liệu minh họa | `isDemo = true` | "Dữ liệu minh họa" |
| Không xác nhận cùng người bán | `SellerLink` rỗng | Không hiển thị |

## 11. Bảo mật

| Biện pháp | Chi tiết | Yêu cầu |
|---|---|---|
| Secret chỉ ở máy chủ | Biến môi trường không có tiền tố `NEXT_PUBLIC_`. Chỉ `server/env.ts` đọc `process.env`. Kết quả trả ra UI chỉ là `configured: boolean`. | 9.1, 9.2 |
| Adapter không lọt vào client | Mã adapter và `server/**` có `import "server-only"`. Thư mục `components/` và `hooks/` không import `lib/marketplace/server`. | 9.3 |
| `.env.example` | Chỉ tên biến, không giá trị. `.env.local` đã có trong `.gitignore`. | 9.4, 9.5 |
| Không ghi secret | Logger bao bọc loại header `Authorization`, trường `sign`, `token`, `secret`, `code`. | 9.6 |
| Validate đầu vào | `parseSearchQuery` ở route. | 6.5, 9.8 |
| SSRF | Không nhận URL từ người dùng. Tên miền API là hằng số. `productUrl` chỉ được hiển thị và không bao giờ được server tải về. | 9.9 |
| Dữ liệu không tin cậy | Tên, mô tả, người bán chỉ hiển thị dưới dạng text trong JSX. Không `dangerouslySetInnerHTML`. | 9.10 |
| Không lộ dữ liệu thô | Phản hồi chỉ chứa các trường của `SearchResponse`. | 6.10 |
| Header bảo vệ | `Cache-Control: no-store` trên API. Header bảo mật chung (CSP, ...) để giai đoạn deploy. | |

## 12. Chiến lược kiểm thử

### D-TEST: công cụ test

Requirement 12.4 cấm thêm phụ thuộc khi chưa được phê duyệt, nên cần chọn:

| Lựa chọn | Ưu điểm | Nhược điểm |
|---|---|---|
| **A (đề xuất): `node --test` có sẵn, không cài thêm** | Không thêm phụ thuộc. Node v26 chạy `.ts` trực tiếp. | Cần sửa `tsconfig.json` (`allowImportingTsExtensions`) và import tương đối có đuôi `.ts` trong `lib/marketplace`. Phải tự viết bộ sinh dữ liệu ngẫu nhiên có seed cho các thuộc tính "với mọi". Yêu cầu Node mới (đã ghi trong README). |
| B: Vitest (+ fast-check) | Quen thuộc, hỗ trợ alias, property-based sẵn. | Thêm devDependency, cần phê duyệt riêng. |

Thiết kế mặc định theo A. Nếu chọn B, chỉ phần "cấu hình" của task 2 thay đổi, các test và logic không đổi.

Lệnh dự kiến:

```text
npm.cmd run typecheck   ->  tsc --noEmit --incremental false
npm.cmd run test        ->  node --test tests/
npm.cmd run build       ->  next build
```

### Phân loại test và ánh xạ Requirement 11

| Nhóm | Nội dung | Req |
|---|---|---|
| Normalizer | thiếu `listingId`, giá 0, giá âm, giá không phải số, `productUrl` ngoài allowlist (kể cả `evil-shopee.vn.example.com`, `http://`, `javascript:`), `shippingFee`/`discount` `null` | 11.2 |
| Thuộc tính round-trip | `JSON.parse(JSON.stringify(listing))` tương đương listing, với 200+ listing ngẫu nhiên có seed cố định | 11.3 |
| Thuộc tính null | `estimatedCheckout === null` khi và chỉ khi `shippingFee` hoặc `discount` là `null` | 11.4 |
| Thuộc tính thứ tự | Sau sắp xếp: không giảm, mọi `null` đứng sau mọi giá trị | 11.5 |
| Tính xác định | chạy hai lần cho cùng đầu vào cho cùng đầu ra, kể cả khi đảo thứ tự đầu vào | 11.6, 2.8 |
| Adapter | phản hồi mô phỏng cho `unauthorized`, `unavailable`, `rate-limited`, `success`, JSON hỏng, sai lược đồ | 11.7, 10.1 |
| Service | một nguồn lỗi, một nguồn thành công -> kết quả một phần. Adapter ném lỗi -> `unavailable`. Rate-limited + cache. Tổng thời gian 15 giây (dùng đồng hồ giả). | 11.8, 10.3-10.5 |
| Grouping | phản ví dụ: khác dung lượng, khác kích thước, tân trang vs mới, gói bán kèm, `variant` thiếu, demo vs thật | 11.9 |
| Không lộ secret | đặt giá trị secret giả vào môi trường trong test, kiểm tra phản hồi API không chứa nó. Quét `.next/static` sau build tìm giá trị giả. | 11.10 |
| Nhãn mock | mọi test dùng phản hồi mô phỏng nằm dưới `tests/mock/` và tên suite có tiền tố `[mock]`. Báo cáo kiểm thử không được ghi "live". | 11.11 |
| Live thủ công | script `scripts/live-check.ts` chạy theo yêu cầu, chỉ khi có credential. Là bằng chứng duy nhất để đổi `verified: true`. | 11.12 |
| UI | danh sách kiểm tra thủ công (mục 12.1). Chưa có test UI tự động trong Spec này. | 8.x |

### 12.1. Danh sách kiểm tra thủ công cho UI

1. Trang chủ tải với dải trạng thái hiển thị "Dữ liệu minh họa" và Shopee/TikTok ở trạng thái đúng với cấu hình.
2. Tìm "tai nghe", "cap", "sạc", từ khóa không có kết quả, từ khóa 101 ký tự.
3. Giả lập lỗi (đổi `q` hợp lệ nhưng làm API trả 500 trong môi trường dev) và kiểm tra thông báo cùng nút "Thử lại".
4. Chuyển danh mục, sắp xếp, yêu thích, hộp thoại so sánh, nút Esc.
5. Màn hình 360 px, 768 px, 1280 px. Điều hướng bằng bàn phím.
6. Không có nút nào không có hành động.
7. Trình duyệt DevTools: không có biến môi trường nào xuất hiện trong gói JavaScript.

## 13. Thuộc tính đúng đắn

1. **Không `0` cho chưa biết.** Với mọi listing, `estimatedCheckout = null` khi `shippingFee = null` hoặc `discount = null`.
2. **Không trộn demo và thật.** Không nhóm nào chứa cả offer `isDemo = true` và `isDemo = false`.
3. **Chỉ nhóm khi đủ bằng chứng.** Hai listing cùng nhóm kéo theo cùng `baseModel`, `brand`, `condition` và cùng biến thể với mọi giá trị khác `null`.
4. **Sắp xếp ổn định.** Với mọi đầu vào, thứ tự đầu ra không giảm theo `estimatedCheckout`, và `null` đứng sau.
5. **Nguồn lỗi không làm hỏng nguồn khác.**
6. **Không rò rỉ secret** trong phản hồi API, nhật ký hay gói client.
7. **Chuẩn hóa là hàm thuần và xác định.**
8. **Nhãn demo và trạng thái nguồn suy ra từ dữ liệu**, không viết cứng.

## 14. Điểm cần làm rõ hoặc sửa đổi `requirements.md`

Tôi chưa sửa `requirements.md`. Các điểm dưới đây được phát hiện khi thiết kế. Những điểm có đánh dấu **[cần sửa]** làm Spec hiện tại không thực hiện đúng được. Chúng sẽ được áp dụng khi bạn duyệt (task 1).

| Mã | Mức | Vấn đề | Đề xuất |
|---|---|---|---|
| S1 | **[cần sửa]** | Requirement 6.5, 6.6 buộc `q` có 1 đến 100 ký tự, thiếu thì trả 400. Nhưng Requirement 8.1 và 8.2 yêu cầu trang chủ vẫn hiển thị danh sách sản phẩm khi chưa tìm kiếm. Hai yêu cầu mâu thuẫn. | Thêm: khi `q` thiếu hoặc rỗng và chế độ hiệu lực là `demo`, API trả danh mục demo đầy đủ. Ở chế độ `live` hoặc `fallback-demo` mà `q` rỗng thì trả 400, giao diện hiển thị "Nhập tên sản phẩm để tìm deal". Chế độ `fallback-demo` với `q` rỗng cũng trả 400 vì không thể duyệt toàn bộ danh mục của sàn. |
| S2 | Làm rõ | Requirement 1.3: "đơn vị nhỏ nhất của tiền tệ". VND không có đơn vị nhỏ hơn đồng. | Ghi: với VND, `amount` là số nguyên đồng. Với tiền tệ khác, theo tài liệu nguồn. Hiện chỉ hỗ trợ VND. |
| S3 | Làm rõ | Requirement 3.8, 3.9 (8 giây mỗi lần, 2 lần thử lại) có thể vượt 15 giây của Requirement 10.4. | Ghi: giới hạn 15 giây là giới hạn tổng cho cả yêu cầu, thử lại chỉ khi thời gian còn đủ. |
| S4 | Làm rõ | Requirement 6.8, 6.9: cache và rate limit trong bộ nhớ chỉ đúng trong một instance trên Vercel serverless. | Ghi: các cơ chế này là best effort theo instance. Lưu trữ dùng chung (KV) là việc của giai đoạn sau. |
| S5 | Làm rõ | Requirement 11.1 cần công cụ test. Requirement 12.4 cấm thêm phụ thuộc khi chưa phê duyệt. | Ghi quyết định D-TEST (mục 12). |
| S6 | Làm rõ | Requirement 2.2, 2.3 chưa nói rõ thế nào là "Variant bằng `null`" khi `variant` là đối tượng. | Ghi định nghĩa `variantStatus` (mục 4.2) và khóa nhóm (mục 6.3). |
| S7 | Làm rõ | Requirement 7.2 và 7.3 không phân biệt "chưa biết ưu đãi" với "không có ưu đãi". | Ghi: `discount = 0` chỉ khi nguồn khẳng định không có ưu đãi. Nếu không, `null`. |
| S8 | Làm rõ | Requirement 1.1 liệt kê `sellerId` nhưng không nêu hành vi khi nguồn thiếu `sellerId`. | Ghi: loại với lý do `missing-seller-id`. |
| S9 | Làm rõ | Requirement 5.4, 8.7 cùng hiện nhãn "Dữ liệu minh họa". Cần chốt nơi duy nhất quyết định nhãn. | Ghi: nhãn suy ra từ `isDemo`. |
| S10 | Ghi chú | Spec tham chiếu `project-status.md` không tồn tại. | Bỏ dòng tham chiếu này. |

Không tìm thấy sai sót nào khác. Các Requirement 1 đến 12 còn lại nhất quán với hiện trạng và với Steering.

## 15. Quyết định cần bạn duyệt

| Mã | Nội dung | Đề xuất |
|---|---|---|
| D-TEST | Công cụ test (mục 12) | A: `node --test`, không thêm phụ thuộc |
| D-UI-1 | Thay tùy chọn "Tín hiệu đánh giá cao" bằng "Giá niêm yết thấp nhất". Đổi nhãn "Gợi ý từ dữ liệu mẫu" thành "Gợi ý theo quy tắc". Đây là các thay đổi nhìn thấy được, nhưng bắt buộc theo Requirement 5.9, 8.12 và quy tắc không dùng điểm trust giả. | Đồng ý |
| D-DEMO | Bảng thuộc tính demo ở mục 6.1 (`brand = null`, `condition = null`) | Đồng ý hoặc chỉnh |
| D-MODE | Chế độ mặc định `demo` khi chưa đặt biến môi trường | Đồng ý (đúng với Requirement 5.8) |
| D-S | Áp dụng sửa đổi S1 tới S10 vào `requirements.md` | Đồng ý |
| D-GIT | Tạo git repository và commit mốc trước khi viết mã | Đồng ý (xem báo cáo an toàn) |

## 16. Rủi ro

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Không được cấp quyền Shopee hoặc TikTok | Cao | Toàn bộ luồng chạy được với dữ liệu demo có nhãn. Adapter thật là nhóm công việc riêng, bị chặn. |
| Schema API thật khác với suy đoán | Trung bình | Không viết ánh xạ trường trước khi đọc tài liệu chính thức. Normalizer có lược đồ `PlatformRules` riêng cho từng sàn. |
| `page.tsx` quá lớn, khó thêm trạng thái | Trung bình | Tách `ProductCard`, `CompareModal` ra tệp riêng trước khi đổi logic. Không đổi hành vi ở bước tách. |
| Hồi quy giao diện khi tách và đổi nguồn dữ liệu | Trung bình | Chụp ảnh màn hình trước/sau theo danh sách thủ công mục 12.1. Làm từng bước nhỏ, chạy `build` sau mỗi bước. |
| `Math.min` trên mảng rỗng khi nhóm không có offer so sánh được | Thấp | Mọi tính toán nằm trong `pricing.ts` với test. |
| Cache và rate limit không bền trên serverless | Thấp ở mức contest | Ghi rõ là best effort (S4). |
| Chi phí hoặc độ trễ khi có nhiều nguồn | Thấp | Gọi song song, timeout, cache. |

## 17. Truy vết Requirement -> thành phần

| Requirement | Thành phần |
|---|---|
| 1 | `types.ts`, `normalizer.ts`, `config.ts` (allowlist) |
| 2 | `grouping.ts`, `demoCatalog.ts`, `CompareModal`/`ProductCard` (cảnh báo biến thể) |
| 3 | `adapters/types.ts`, `adapters/*`, `server/env.ts` |
| 4 | `config.ts` (capabilities), `server/env.ts` (gate), nhóm công việc bị chặn (OAuth) |
| 5 | `demoAdapter.ts`, `searchService.ts` (mode), `SourceStatusBar`, nhãn theo `isDemo` |
| 6 | `route.ts`, `searchService.ts`, `cache.ts`, `rateLimit.ts`, `query.ts` |
| 7 | `pricing.ts`, `CompareModal`, `ProductCard` |
| 8 | `useProductSearch.ts`, `SearchStates.tsx`, `SourceStatusBar.tsx`, `page.tsx`, `globals.css` |
| 9 | `server/**` (server-only), `.env.example`, `.gitignore`, `route.ts` |
| 10 | `searchService.ts`, `normalizer.ts`, `SearchStates.tsx` |
| 11 | `tests/**`, `package.json` (scripts), `scripts/live-check.ts`, README |
| 12 | Toàn bộ thiết kế (mở rộng, không viết lại) |
