# Implementation Plan: marketplace-integration

## Cách đọc tài liệu này

- Mỗi nhóm là một mốc có thể kiểm tra. Làm từng task một. Sau mỗi nhóm chạy các lệnh kiểm tra nêu ở cuối nhóm.
- `_Yêu cầu_` tham chiếu `requirements.md`. `_Thiết kế_` tham chiếu mục trong `design.md`.
- Task đánh dấu `(*)` là test tùy chọn cho MVP, nhưng các test thuộc Requirement 11 là bắt buộc trước khi tính năng được coi là hoàn tất.
- Nhóm **B** (bị chặn) cần credential hoặc quyền do bạn cung cấp. Không bắt đầu khi chưa có.
- **Chưa task nào được thực hiện.** Mọi task chờ bạn duyệt `design.md`, `tasks.md` và các quyết định D-TEST, D-UI-1, D-DEMO, D-MODE, D-S, D-GIT.
- Không có task nào cài thư viện, deploy hay đổi framework, trừ khi ghi rõ và đã được duyệt.

Lệnh kiểm tra dùng trong tài liệu (Windows PowerShell):

```text
npm.cmd run typecheck
npm.cmd run test
npm.cmd run build
```

---

## Nhóm 0. An toàn và mốc phục hồi

- [ ] 0.1 Tạo git repository và commit ban đầu (cần duyệt D-GIT)
  - Cập nhật `.gitignore` (xem báo cáo an toàn): thêm `*.tsbuildinfo`, `coverage`, `next-env.d.ts`, `npm-debug.log*`.
  - Chạy `git init`, kiểm tra `git status` và danh sách tệp sắp commit, không có `.env*`, `node_modules`, `.next`.
  - Commit ban đầu với thông điệp mô tả đúng "Mốc ban đầu: giao diện demo trước khi tích hợp".
  - Không thêm remote và không push khi bạn chưa yêu cầu.
  - _Yêu cầu: 9.5_

- [ ] 0.2 Áp dụng sửa đổi cho `requirements.md` (cần duyệt D-S)
  - Áp dụng S1 tới S10 trong `design.md` mục 14. Mỗi sửa đổi là một thay đổi nhỏ có thể xem lại.
  - Commit riêng.
  - _Thiết kế: mục 14_

- [ ] 0.3 Điểm kiểm tra: `typecheck` và `build` vẫn đạt như trước khi bắt đầu.

---

## Nhóm 1. Công cụ kiểm thử

- [ ] 1.1 Thêm script `typecheck` vào `package.json`
  - `"typecheck": "tsc --noEmit --incremental false"`
  - Không cài thêm gì.
  - _Yêu cầu: 11.1_

- [ ] 1.2 Thiết lập `node --test` (theo D-TEST phương án A)
  - Thêm script `"test": "node --test tests/"`.
  - Thêm `allowImportingTsExtensions: true` vào `tsconfig.json` (hợp lệ vì `noEmit: true`).
  - Tạo `tests/smoke.test.ts` kiểm tra rằng `normalize("Đèn")` từ `src/data/products.ts` trả `"den"`, để xác nhận Node chạy được tệp `.ts`.
  - Nếu chọn phương án B (Vitest), thay task này bằng việc thêm `vitest` (và `fast-check` nếu cần) vào devDependencies sau khi bạn phê duyệt.
  - _Yêu cầu: 11.1, 12.4_

- [ ] 1.3 Tạo bộ sinh dữ liệu ngẫu nhiên có seed cho test thuộc tính
  - `tests/helpers/prng.ts` (ví dụ mulberry32) và các hàm sinh `MarketplaceListing` hợp lệ, listing thiếu trường.
  - Bộ sinh luôn dùng seed cố định để kết quả tái lập được.
  - _Yêu cầu: 11.3, 11.4, 11.5_

- [ ] 1.4 Điểm kiểm tra: `npm.cmd run typecheck` và `npm.cmd run test` đạt.

---

## Nhóm 2. Mô hình dữ liệu và tính giá (logic thuần)

- [ ] 2.1 Tạo `src/lib/marketplace/types.ts`
  - Kiểu `Platform`, `SourceKind`, `SourceStatus`, `Money`, `Provenance`, `VariantAttributes`, `CanonicalProduct`, `MarketplaceListing`, `Seller`, `SellerLink`, `PriceObservation`, `OfferView`, `ProductGroup`, `SourceReport`, `SearchResponse`, `ApiError`.
  - Không có trường `Final_Checkout_Price`.
  - Không import `next` hay `react`.
  - _Yêu cầu: 1.1, 1.2, 1.5, 1.6, 1.7_
  - _Thiết kế: mục 4_

- [ ] 2.2 Tạo `src/lib/marketplace/pricing.ts`
  - `estimatedCheckoutCost`, `sortOffers`, `priceSpread`, `isStale`.
  - `null` nếu thiếu phí hoặc ưu đãi, hoặc khác tiền tệ, hoặc kết quả âm.
  - Không dùng `Math.min` hoặc `Math.max` trên mảng có thể rỗng.
  - _Yêu cầu: 7.2, 7.3, 7.7, 7.8, 7.9, 7.10_
  - _Thiết kế: mục 7_

- [ ] 2.3 Test cho `pricing.ts`
  - Ví dụ: đủ dữ liệu, thiếu phí, thiếu ưu đãi, `discount = 0` khẳng định, kết quả âm, khác tiền tệ, mảng rỗng, một offer, hai offer.
  - Thuộc tính: `estimatedCheckout === null` khi và chỉ khi thiếu phí hoặc ưu đãi (200+ trường hợp seed cố định).
  - Thuộc tính: thứ tự không giảm và `null` đứng sau.
  - Tính xác định: đảo thứ tự đầu vào cho cùng đầu ra.
  - _Yêu cầu: 11.4, 11.5, 11.6_

- [ ] 2.4 Điểm kiểm tra: `typecheck` và `test` đạt.

---

## Nhóm 3. Chuẩn hóa và nhóm sản phẩm

- [ ] 3.1 Tạo `src/lib/marketplace/config.ts`
  - Allowlist tên miền cho `productUrl` của từng sàn (xác nhận danh sách tên miền khi có tài liệu chính thức, mặc định rỗng thì mọi `productUrl` thật thành `null`).
  - Khai báo khả năng (`capabilities`) của từng nguồn, mọi thứ `verified: false`.
  - Hằng số: timeout 8000 ms, tổng 15000 ms, số lần thử lại 2, TTL 300 giây, giới hạn 30 yêu cầu mỗi 60 giây.
  - Không đọc `process.env` trong tệp này.
  - _Yêu cầu: 1.10, 3.8, 3.9, 4.3, 4.4, 6.8, 6.9, 10.4_

- [ ] 3.2 Tạo `src/lib/marketplace/normalizer.ts`
  - `normalizeRaw` và `normalizeBatch` trả listing, seller, observation và `dropReasons`.
  - Phân tích `productUrl` bằng `new URL()` rồi so khớp `hostname`.
  - Cắt độ dài chuỗi, không nhận HTML.
  - Hàm thuần, xác định.
  - _Yêu cầu: 1.1 đến 1.10, 2.1, 2.5, 2.6, 2.8, 9.10, 10.2_
  - _Thiết kế: mục 6.2_

- [ ] 3.3 Test cho `normalizer.ts`
  - Ví dụ: thiếu `listingId`, thiếu `title`, thiếu `sellerId`, giá 0, giá âm, giá `NaN`, `Infinity`, giá dạng chuỗi, giá không phải số nguyên với VND, tiền tệ lạ.
  - `productUrl`: `http://`, `javascript:`, tên miền giả như `evil-shopee.vn.example.com`, tên miền con hợp lệ, URL hỏng.
  - Bản ghi hợp lệ không bị ảnh hưởng bởi bản ghi hỏng bên cạnh (đếm `droppedCount`).
  - Thuộc tính round-trip JSON.
  - Chạy hai lần cho cùng kết quả.
  - Đặt nhãn suite `[mock]`.
  - _Yêu cầu: 11.2, 11.3, 11.6, 11.11_

- [ ] 3.4 Tạo `src/lib/marketplace/grouping.ts` với interface `ProductGrouper` và bộ nhóm quy tắc
  - Khóa nhóm theo `design.md` mục 6.3. `isDemo` nằm trong khóa.
  - `variantStatus` tính theo mục 4.2.
  - `id` nhóm ổn định.
  - _Yêu cầu: 2.2, 2.3, 2.5, 2.6, 2.7, 2.8, 5.5_
  - _Thiết kế: mục 6.3_

- [ ] 3.5 Test cho `grouping.ts`
  - Phản ví dụ phải **không** gộp: khác dung lượng, khác kích thước, khác phiên bản, tân trang với mới, gói bán kèm, `condition = null` với `new`, `variant = null`, `baseModel = null`.
  - Ví dụ phải gộp: cùng `baseModel`, `brand`, `condition` và biến thể.
  - Demo và thật không bao giờ gộp.
  - Hai Seller trùng tên ở hai sàn vẫn là hai Seller và `SellerLink` rỗng.
  - Tính xác định khi đảo thứ tự.
  - _Yêu cầu: 11.6, 11.9_

- [ ] 3.6 Điểm kiểm tra: `typecheck` và `test` đạt.

---

## Nhóm 4. Dữ liệu demo và Demo_Adapter

- [ ] 4.1 Tạo `src/data/demoCatalog.ts` theo bảng ở `design.md` mục 6.1 (sau khi bạn duyệt D-DEMO)
  - Chỉ đọc lại các chuỗi đã có trong `products.ts`, không thêm thông tin.
  - Không sửa `src/data/products.ts`.
  - _Yêu cầu: 5.1, 5.3_

- [ ] 4.2 Tạo `src/lib/marketplace/adapters/types.ts` và `demoAdapter.ts`
  - `isDemo = true`, `source = "demo"`.
  - Giữ `shipping`, `discount` hiện có (nhãn demo), `notes` thành `sourceNote`, bỏ `trust`.
  - Lọc truy vấn bằng `normalize` có sẵn. Không gọi mạng.
  - _Yêu cầu: 5.1, 5.2, 5.3, 5.9, 12.1, 12.2_
  - _Thiết kế: mục 5.4_

- [ ] 4.3 Test cho `demoAdapter.ts`
  - Mọi listing có `isDemo = true`. Không có trường `trust`.
  - Truy vấn "tai nghe", "cap", "sac" (không dấu), truy vấn không khớp.
  - Hành vi tìm kiếm tương đương với `page.tsx` hiện tại cho cùng truy vấn (so sánh với cách lọc cũ trên cùng dữ liệu).
  - _Yêu cầu: 5.2, 11.11_

- [ ] 4.4 Điểm kiểm tra: `typecheck` và `test` đạt.

---

## Nhóm 5. Adapter thật (khung) và cổng quyền

- [ ] 5.1 Tạo `src/lib/marketplace/server/env.ts` (có `import "server-only"`)
  - Đọc biến môi trường theo tên khai báo, chỉ trả `{ configured: boolean }` và danh sách tên biến còn thiếu cho nhật ký nội bộ.
  - Không trả giá trị secret ra ngoài module.
  - _Yêu cầu: 4.1, 4.2, 9.1, 9.2, 9.3_

- [ ] 5.2 Tạo `shopeeAdapter.ts` và `tiktokAdapter.ts` dạng khung
  - `describe()` dùng gate. `search()` trả `unauthorized` với thông điệp tiếng Việt khi thiếu biến môi trường.
  - Khi đủ biến môi trường, `search()` **chưa gọi mạng** mà trả `configured` kèm thông điệp "Đã cấu hình, chưa có ánh xạ API được xác minh". Ánh xạ thật thuộc nhóm B.
  - Tên biến môi trường là dự kiến, ghi chú xác nhận lại khi có tài liệu.
  - _Yêu cầu: 3.1, 3.2, 3.7, 4.2, 4.3, 4.4_
  - _Thiết kế: mục 5.5, 5.6_

- [ ] 5.3 Tạo lớp gọi mạng dùng chung `fetchWithPolicy` (timeout, thử lại, `Retry-After`, ánh xạ trạng thái)
  - Chỉ nhận URL gốc từ `config.ts`.
  - Tôn trọng thời gian còn lại của yêu cầu tổng 15 giây.
  - Chưa được adapter nào gọi ở Spec này, nhưng được test bằng phản hồi mô phỏng.
  - Không ghi `Authorization`, chữ ký, token vào nhật ký hay thông điệp lỗi.
  - _Yêu cầu: 3.3 đến 3.9, 9.6, 9.9, 10.1_

- [ ] 5.4 Test cho gate và `fetchWithPolicy`
  - Phản hồi mô phỏng: 200 hợp lệ, 401, 403, 429 có và không có `Retry-After`, 500, hết giờ, lỗi mạng, JSON hỏng, sai lược đồ.
  - Số lần thử lại, khoảng chờ tăng dần, tôn trọng giới hạn tổng.
  - Thiếu biến môi trường thì không có lời gọi mạng (đếm lời gọi `fetch` giả).
  - Mọi test gắn nhãn `[mock]`. Báo cáo không được ghi "live".
  - _Yêu cầu: 11.7, 11.11_

- [ ] 5.5 Điểm kiểm tra: `typecheck` và `test` đạt.

---

## Nhóm 6. Search Service, cache, rate limit và API

- [ ] 6.1 Tạo `server/cache.ts` và `server/rateLimit.ts`
  - Cache: TTL 300 giây, tối đa 200 khóa, chỉ lưu kết quả `success`. Nhận đồng hồ qua tham số để test.
  - Rate limit: cửa sổ cố định 60 giây, 30 yêu cầu, tối đa 5.000 khóa, dọn khóa hết hạn.
  - _Yêu cầu: 6.8, 6.9, 10.5_
  - _Thiết kế: mục 8.4, 8.5_

- [ ] 6.2 Tạo `src/lib/marketplace/query.ts`
  - `parseSearchQuery(raw: string | null)` cắt khoảng trắng, kiểm tra 1 đến 100 ký tự (theo code point), loại ký tự điều khiển.
  - Tái sử dụng `normalize` hiện có để so khớp.
  - _Yêu cầu: 6.5, 6.6, 6.7, 9.8_

- [ ] 6.3 Tạo `server/searchService.ts`
  - Nhận `adapters`, `cache`, `clock`, `mode` qua tham số.
  - Gọi song song bằng `Promise.allSettled`, bắt lỗi adapter thành `unavailable`.
  - Tổng thời gian 15 giây.
  - Chế độ `demo`, `live`, `fallback-demo`. Giá trị thiếu hoặc không hợp lệ thành `demo`.
  - Trả `liveGroups` và `demoGroups` tách biệt, `sources`, `notice`.
  - Khi `rate-limited` và có cache còn hạn thì dùng cache với `fetchedAt` gốc.
  - _Yêu cầu: 5.5 đến 5.8, 6.2 đến 6.4, 10.3 đến 10.5_
  - _Thiết kế: mục 8.1, 8.2_

- [ ] 6.4 Test cho `searchService.ts`
  - Một nguồn lỗi, một nguồn thành công cho kết quả một phần.
  - Adapter ném lỗi chưa xử lý.
  - Hết thời gian tổng (đồng hồ giả).
  - Ba chế độ, giá trị chế độ không hợp lệ.
  - Chế độ `demo` không gọi bất kỳ adapter thật nào (đếm lời gọi).
  - `rate-limited` với và không có cache.
  - Kết quả không chứa trường nào của phản hồi thô.
  - _Yêu cầu: 11.8, 11.11_

- [ ] 6.5 Tạo `src/app/api/search/route.ts`
  - `GET` với `export const dynamic = "force-dynamic"`.
  - Trả 400, 429 (kèm `Retry-After`), 500 với thông điệp tiếng Việt như `design.md` mục 8.3.
  - `Cache-Control: no-store`.
  - Nhật ký lỗi không chứa secret hay `q` nguyên văn.
  - Xử lý trường hợp `q` thiếu theo S1 sau khi sửa đổi được duyệt.
  - Trước khi viết, đọc `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` theo `AGENTS.md`.
  - _Yêu cầu: 6.1, 6.3, 6.5, 6.6, 6.9, 6.10, 6.11_

- [ ] 6.6 Kiểm tra route bằng yêu cầu thật tới `npm.cmd run dev`
  - `GET /api/search?q=tai%20nghe` (200, chỉ có `demoGroups`).
  - `q` rỗng, `q` 101 ký tự, 31 yêu cầu trong 60 giây (429).
  - Ghi lệnh và kết quả thật vào báo cáo hoàn thành, không ghi kết quả chưa chạy.
  - _Yêu cầu: 6.5, 6.6, 6.9_

- [ ] 6.7 Điểm kiểm tra: `typecheck`, `test`, `build` đạt.

---

## Nhóm 7. Chuyển giao diện sang dữ liệu chuẩn hóa

Nguyên tắc: tách trước, đổi nguồn dữ liệu sau, mỗi bước chạy `build` và so sánh giao diện bằng mắt. Giữ nguyên màu hồng, Montserrat và các lớp CSS hiện có.

- [ ] 7.1 Tách `ProductCard` và `CompareModal` ra `src/components/` mà **không đổi hành vi**
  - Chạy `build`, kiểm tra trang chủ hiển thị giống trước (6 sản phẩm, so sánh, yêu thích, Esc).
  - _Yêu cầu: 8.2, 12.1_

- [ ] 7.2 Tạo `src/hooks/useProductSearch.ts`
  - Trạng thái `loading | error | ready`, `AbortController` hủy yêu cầu cũ, hàm `retry`.
  - _Yêu cầu: 8.1, 8.3, 8.4_

- [ ] 7.3 Tạo `SearchStates.tsx` và `SourceStatusBar.tsx`
  - Loading có `aria-busy`, error có nút "Thử lại" gọi lại yêu cầu, rỗng có gợi ý tiếng Việt.
  - Nhãn trạng thái nguồn tiếng Việt theo `design.md` mục 9.3. Nhãn "Dữ liệu minh họa" suy ra từ `isDemo`.
  - Không hiển thị dấu vết ngăn xếp hoặc mã lỗi nội bộ.
  - _Yêu cầu: 8.3 đến 8.7, 10.6_

- [ ] 7.4 Nối `page.tsx` với `useProductSearch`
  - Thay `import { products }` bằng dữ liệu từ hook. Giữ lọc danh mục, sắp xếp, yêu thích.
  - Sắp xếp theo mục 9.6 của thiết kế.
  - Danh mục, yêu thích theo `product.id` ổn định.
  - _Yêu cầu: 8.1, 8.2_

- [ ] 7.5 Cập nhật `ProductCard` theo `design.md` mục 9.4
  - Bỏ dấu `*` không chú thích. "Chưa đủ dữ liệu để so sánh" khi `spread = null`.
  - Nhãn "Chi phí ước tính từ" hoặc "Giá niêm yết từ".
  - Cảnh báo "Chưa xác minh biến thể".
  - Hình trung tính cho listing thật không có hình được phép dùng.
  - _Yêu cầu: 2.4, 5.4, 7.4, 7.9, 12.3_

- [ ] 7.6 Cập nhật `CompareModal` theo `design.md` mục 9.5 (sau khi duyệt D-UI-1)
  - Hiển thị sàn, người bán, giá niêm yết, nguồn, thời điểm cập nhật (chỉ offer thật), liên kết khi `productUrl` khác `null` với `rel="noopener noreferrer"`, điều kiện ưu đãi, cảnh báo dữ liệu cũ.
  - "Chưa có dữ liệu" cho từng phần còn thiếu.
  - Dòng ghi chú "Chi phí là ước tính...".
  - Bỏ điểm `trust`. Đổi hai tùy chọn ưu tiên và nhãn gợi ý theo D-UI-1.
  - Ghi chú cuối hộp thoại hiển thị theo `isDemo` và trạng thái nguồn.
  - _Yêu cầu: 5.4, 5.9, 7.1, 7.4 đến 7.6, 7.10, 7.11, 8.7, 8.9, 8.12_

- [ ] 7.7 Mở rộng `globals.css` ở cuối tệp cho các thành phần mới
  - Chỉ dùng biến màu và kiểu có sẵn. Không thêm hệ style mới.
  - Màn hình 360 px, 768 px, 1280 px không tràn ngang.
  - `:focus-visible` cho thành phần mới.
  - _Yêu cầu: 8.10, 8.11_

- [ ] 7.8 Dọn mã không còn dùng (chỉ khi mọi thứ trên đã đạt)
  - Xóa các hàm không còn được dùng sau khi xác nhận bằng tìm kiếm tham chiếu. Giữ `money`, `normalize`, kiểu `ArtworkKind`.
  - **Chỉ làm khi bạn đồng ý từng thay đổi xóa.** Nếu có nghi ngờ thì giữ.
  - _Yêu cầu: 12.1_

- [ ] 7.9 Kiểm tra thủ công theo `design.md` mục 12.1 và ghi kết quả
  - Chụp ảnh màn hình trước/sau cho 360 px và 1280 px, gồm trạng thái tải, lỗi, rỗng, một phần.
  - Không có nút giả. Mọi liên kết đều có đích.
  - _Yêu cầu: 8.8, 8.11_

- [ ] 7.10 Điểm kiểm tra: `typecheck`, `test`, `build` đạt.

---

## Nhóm 8. Tài liệu và bảo mật cuối

- [ ] 8.1 Cập nhật `.env.example`: chỉ tên biến, mô tả ngắn, không giá trị
  - `DEALLEN_DATA_MODE`, `SHOPEE_APP_ID`, `SHOPEE_APP_SECRET`, `TIKTOK_APP_KEY`, `TIKTOK_APP_SECRET`, `TIKTOK_REDIRECT_URI` (tên dự kiến).
  - _Yêu cầu: 9.4_

- [ ] 8.2 Cập nhật README
  - Thêm các lệnh `typecheck`, `test`, `build`, các chế độ dữ liệu, cách chạy kiểm tra live thủ công, trạng thái từng nguồn, yêu cầu phiên bản Node.
  - Ghi rõ phần nào là thật, demo, bị chặn chờ quyền.
  - _Yêu cầu: 11.13_

- [ ] 8.3 Test quét secret
  - Đặt giá trị secret giả vào môi trường test và kiểm tra phản hồi API không chứa chúng.
  - Sau `build`, quét `.next/static` tìm các giá trị giả đó.
  - Quét mã nguồn tìm `NEXT_PUBLIC_` đi kèm `SECRET`, `KEY`, `TOKEN`.
  - _Yêu cầu: 9.2, 9.6, 11.10_

- [ ] 8.4 Cập nhật Steering nếu quyết định kiến trúc thay đổi
  - Ví dụ `structure.md` (có `src/lib/marketplace`, `src/hooks`, `tests`), `tech.md` (công cụ test), `testing.md`.
  - _Theo `development-workflow.md`_

- [ ] 8.5 Kiểm tra hoàn tất
  - Chạy `typecheck`, `test`, `build` và ghi kết quả thật.
  - Lập bảng cuối cùng: thật, demo, chờ quyền, chưa xác minh.
  - _Yêu cầu: 11.14_

---

## Nhóm B. Bị chặn: chỉ làm khi có quyền truy cập và tài liệu chính thức

Mỗi task dưới đây cần bạn cung cấp: xác nhận quyền được cấp, đường dẫn tài liệu chính thức hoặc nội dung tài liệu, và credential đặt vào `.env.local` (không dán vào cuộc trò chuyện).

- [ ] B.1 Xác minh lại trạng thái quyền Shopee Affiliate Open API
  - Bạn kiểm tra trang quản lý và cho biết: đã duyệt chưa, operation nào được dùng, hạn mức.
  - Tôi đối chiếu với tài liệu chính thức hiện hành, không dựa vào trí nhớ.
  - _Yêu cầu: 4.5_

- [ ] B.2 Cài đặt `shopeeAdapter` thật
  - Ánh xạ trường, ký yêu cầu, đơn vị tiền, hạn mức theo tài liệu. Allowlist tên miền.
  - Test mô phỏng (nhãn `[mock]`) cho từng trạng thái.
  - Chưa được gọi thành công trước khi B.3 hoàn thành thì khả năng vẫn `verified: false`.
  - _Yêu cầu: 3.x, 4.3, 4.5, 9.x_

- [ ] B.3 Kiểm tra live thủ công cho Shopee (`scripts/live-check.ts`)
  - Chạy theo yêu cầu của bạn, với credential của bạn. Kết quả là bằng chứng duy nhất để đổi `verified: true`.
  - _Yêu cầu: 11.12_

- [ ] B.4 Xác minh lại trạng thái TikTok Shop Partner
  - App đã tạo chưa, scope nào, loại API nào (quản lý người bán khác với tìm kiếm affiliate), redirect URI đã đăng ký chưa, yêu cầu cấp quyền Creator.
  - _Yêu cầu: 4.6_

- [ ] B.5 Cài đặt `tiktokAdapter` thật và luồng OAuth nếu cần
  - Route callback với kiểm tra `state` gắn phiên, redirect URI khớp chính xác, đổi `code` ở máy chủ, làm mới token trước khi hết hạn, từ chối khi `state` sai mà không đổi `code`.
  - Cần quyết định nơi lưu token (cookie mã hóa, KV hoặc database). **Chưa có quyết định, cần bạn chọn khi tới bước này.**
  - _Yêu cầu: 4.6 đến 4.8, 9.7_

- [ ] B.6 Kiểm tra live thủ công cho TikTok Shop
  - _Yêu cầu: 11.12_

- [ ] B.7 Bật chế độ `live` hoặc `fallback-demo` trên môi trường thật
  - Chỉ sau khi ít nhất một nguồn có khả năng `verified: true`.
  - Việc triển khai lên Vercel và cấu hình biến môi trường là bước riêng, chỉ làm khi bạn yêu cầu.

---

## Thứ tự và phụ thuộc

```text
0 (an toàn) -> 1 (công cụ test) -> 2 (kiểu + giá) -> 3 (chuẩn hóa + nhóm)
           -> 4 (demo) -> 5 (adapter khung) -> 6 (service + API) -> 7 (UI) -> 8 (tài liệu)
Nhóm B độc lập với 4 tới 8, chỉ phụ thuộc vào 2, 3 và 5 và vào việc có quyền truy cập.
Spec ai-product-matching phụ thuộc vào 2 và 3 (kiểu dữ liệu và ProductGrouper).
```

Ước lượng kích thước (tương đối, không phải cam kết thời gian): nhóm 0 và 1 nhỏ; nhóm 2 và 3 trung bình; nhóm 4 và 5 nhỏ; nhóm 6 trung bình; nhóm 7 lớn nhất vì chạm vào giao diện; nhóm 8 nhỏ.

## Định nghĩa hoàn thành

- `typecheck`, `test`, `build` chạy đạt và kết quả được ghi lại.
- Không có test mô phỏng nào được báo cáo là kiểm thử live.
- Mọi nút trên giao diện có hành động thật hoặc bị vô hiệu hóa rõ ràng.
- Không còn điểm `trust` tự đặt trong bất kỳ khuyến nghị nào.
- Không có secret trong mã nguồn, phản hồi API hay gói trình duyệt.
- Dữ liệu demo luôn có nhãn và không bị trộn với dữ liệu thật.
- Trạng thái nguồn thật phản ánh đúng thực tế, kể cả khi là "Chưa được cấp quyền".
