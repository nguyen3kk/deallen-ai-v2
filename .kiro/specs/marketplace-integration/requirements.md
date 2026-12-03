# Requirements Document

## Introduction

Tính năng `marketplace-integration` bổ sung lớp tích hợp và chuẩn hóa dữ liệu sản phẩm từ Shopee và TikTok Shop cho DealLen, phục vụ tìm kiếm và so sánh giá. Tính năng chuyển giao diện hiện tại (`src/app/page.tsx`) từ dữ liệu cố định trong `src/data/products.ts` sang dữ liệu chuẩn hóa lấy qua Route Handler phía máy chủ.

Hiện trạng đã xác minh trong workspace `D:\dealLen\deallen-nextjs`:

- Next.js 16.4.6, React 19, TypeScript strict, alias `@/*` trỏ tới `./src/*`, CSS tùy biến trong `src/app/globals.css`, không dùng Tailwind.
- Chưa có thư mục `src/app/api`, chưa có script lint hoặc test, chưa có git.
- `src/data/products.ts` chứa 6 sản phẩm và 18 offer minh họa. Kiểu `Offer` có `shipping` và `discount` là `number` bắt buộc, `trust` là điểm tự đặt, `seller` là chuỗi, và không có `listingId`, `productUrl`, `fetchedAt`, `source`, `isDemo`. Các hàm `finalPrice`, `money`, `normalize` đã tồn tại và được tái sử dụng.
- Trạng thái quyền truy cập (theo Steering `marketplace-api.md`, là bằng chứng lịch sử cần kiểm tra lại): Shopee Affiliate Open API từng chưa có quyền và đã gửi yêu cầu; TikTok Shop Partner đang đăng ký dang dở, chưa chứng minh scope. Vì vậy mọi yêu cầu bên dưới không giả định API đã hoạt động.
- Tệp `project-status.md` được nhắc tới trong yêu cầu không tồn tại trong `D:\.kiro\steering`; tài liệu này dựa trên các tệp Steering còn lại.

Phạm vi gồm: tích hợp adapter, chuẩn hóa dữ liệu, tìm kiếm, so sánh giá, dữ liệu demo có nhãn, bảo mật thông tin xác thực phía máy chủ, xử lý lỗi, kiểm thử và chuyển UI sang dữ liệu chuẩn hóa với giao diện hồng, font Montserrat.

Phạm vi không gồm: các chức năng AI (matching AI, seller AI, price intelligence, trust, review, fraud), cơ sở dữ liệu lưu lịch sử, đăng nhập, triển khai (deploy).

## Glossary

- **DealLen**: Ứng dụng web Next.js so sánh giá sản phẩm giữa các sàn.
- **Marketplace_Adapter**: Module phía máy chủ kết nối một nguồn cụ thể (Shopee hoặc TikTok Shop) và trả về danh sách `MarketplaceListing` cùng trạng thái nguồn.
- **Shopee_Adapter**: Marketplace_Adapter cho Shopee Affiliate Open API.
- **TikTok_Adapter**: Marketplace_Adapter cho TikTok Shop Partner hoặc Affiliate API.
- **Demo_Adapter**: Marketplace_Adapter đọc dữ liệu minh họa có nhãn, không gọi mạng.
- **Search_Service**: Module phía máy chủ nhận truy vấn, gọi các Marketplace_Adapter, tổng hợp kết quả và trạng thái từng nguồn.
- **Search_API**: Route Handler của Next.js phơi bày Search_Service cho giao diện qua HTTP.
- **Normalizer**: Module chuyển dữ liệu thô của nguồn thành các thực thể chuẩn hóa.
- **MarketplaceListing**: Thực thể gồm `platform`, `listingId`, `title`, `sellerId`, `productUrl`, `condition`, `variant`, `listingPrice`, `currency`, `source`, `fetchedAt`, `isDemo`.
- **Seller**: Thực thể người bán gắn với một sàn, gồm `platform`, `sellerId`, `displayName` và `verificationEvidence` (có thể `null`).
- **Variant**: Tập thuộc tính phân biệt biến thể của một sản phẩm (ví dụ dung lượng, màu, độ dài, công suất).
- **PriceObservation**: Bản ghi một lần quan sát giá gồm `listingId`, `currency`, `rawPrice`, `observedAt`, `source`, `promoTerms`, `shippingFee`.
- **Unknown_Value**: Giá trị chưa biết, biểu diễn bằng `null`, không bao giờ biểu diễn bằng `0`.
- **Listed_Price**: Giá niêm yết do nguồn trả về.
- **Observed_Price**: Giá ghi nhận tại `observedAt` cho một listing.
- **Estimated_Checkout_Cost**: Chi phí thanh toán ước tính do DealLen tính từ Listed_Price, phí vận chuyển và ưu đãi đã biết.
- **Final_Checkout_Price**: Giá thanh toán cuối cùng trên sàn; DealLen không biết giá trị này.
- **Source_Status**: Một trong năm giá trị `configured`, `unauthorized`, `unavailable`, `rate-limited`, `success`.
- **Demo_Data**: Dữ liệu minh họa do DealLen tạo, mang cờ `isDemo = true` và nhãn hiển thị "Dữ liệu minh họa".
- **Live_Data**: Dữ liệu lấy từ API chính thức của sàn trong một yêu cầu thực.
- **Authorization_Gate**: Cơ chế kiểm tra thông tin xác thực và quyền đã được cấp trước khi Marketplace_Adapter gọi API thật.
- **Server_Secret**: Giá trị bí mật gồm App Key, App Secret, Access Token, Refresh Token, chữ ký.
- **Product_Group**: Nhóm các MarketplaceListing được xác nhận là cùng sản phẩm và cùng Variant dựa trên thuộc tính hiển thị được, không dựa trên AI.
- **Comparison_View**: Hộp thoại so sánh giá trong `src/app/page.tsx`.
- **UI**: Giao diện khách hàng của DealLen.

## Requirements

### Requirement 1: Mô hình dữ liệu chuẩn hóa và nguồn gốc dữ liệu

**User Story:** As a developer, I want a normalized data model with provenance, so that offers from different marketplaces can be compared on a consistent and honest basis.

#### Acceptance Criteria

1. THE Normalizer SHALL tạo mỗi MarketplaceListing với các trường `platform`, `listingId`, `title`, `sellerId`, `productUrl`, `variant`, `listingPrice`, `currency`, `source`, `fetchedAt` và `isDemo`.
2. THE Normalizer SHALL biểu diễn giá trị chưa biết của `shippingFee`, `discount`, `condition`, `variant` và `productUrl` bằng `null`.
3. THE Normalizer SHALL lưu `currency` là mã ISO 4217 và đơn vị giá là đơn vị nhỏ nhất của tiền tệ đó theo tài liệu chính thức của nguồn.
4. THE Normalizer SHALL lưu `fetchedAt` là chuỗi thời điểm ISO 8601 UTC.
5. THE Normalizer SHALL tách Listed_Price, Observed_Price, Estimated_Checkout_Cost và Final_Checkout_Price thành các trường hoặc khái niệm riêng biệt, và DealLen SHALL không lưu giá trị cho Final_Checkout_Price.
6. THE Normalizer SHALL tạo Seller riêng cho mỗi cặp `platform` và `sellerId`.
7. THE Normalizer SHALL tạo PriceObservation chứa `promoTerms` và `shippingFee` cho mỗi listing có dữ liệu giá.
8. IF một bản ghi thô thiếu `listingId`, `title` hoặc `listingPrice`, THEN THE Normalizer SHALL loại bản ghi đó và ghi nhận lý do loại vào kết quả của nguồn.
9. IF `listingPrice` của bản ghi thô không phải số hữu hạn lớn hơn 0, THEN THE Normalizer SHALL loại bản ghi đó và ghi nhận lý do loại.
10. IF `productUrl` của bản ghi thô không phải URL `https` thuộc danh sách tên miền cho phép của sàn tương ứng, THEN THE Normalizer SHALL đặt `productUrl` bằng `null`.

### Requirement 2: Chuẩn hóa tên sản phẩm, biến thể và nhóm sản phẩm

**User Story:** As a shopper, I want listings grouped only when they are the same product and variant, so that price comparison does not mix different items.

#### Acceptance Criteria

1. THE Normalizer SHALL trích xuất `brand`, `baseModel` và các thuộc tính Variant từ trường có cấu trúc của nguồn khi nguồn cung cấp trường đó.
2. WHEN hai MarketplaceListing có cùng `baseModel` và mọi thuộc tính Variant đều khác `null` và bằng nhau, THE Normalizer SHALL xếp hai listing vào cùng một Product_Group.
3. WHEN một MarketplaceListing có thuộc tính Variant bằng `null`, THE Normalizer SHALL đặt Product_Group của listing đó ở trạng thái "chưa xác minh biến thể".
4. THE Comparison_View SHALL hiển thị cảnh báo "Chưa xác minh biến thể" cho mỗi Product_Group ở trạng thái chưa xác minh biến thể.
5. THE Normalizer SHALL phân biệt tình trạng mới và tân trang là hai giá trị `condition` khác nhau khi nguồn cung cấp thông tin tình trạng.
6. WHEN hai listing thuộc hai Seller khác nhau có `displayName` giống nhau, THE Normalizer SHALL giữ hai Seller là hai thực thể riêng.
7. THE Normalizer SHALL xác lập liên kết "cùng người bán" giữa hai Seller khác sàn chỉ khi có `verificationEvidence` khác `null` cho liên kết đó.
8. THE Normalizer SHALL tạo kết quả có thứ tự xác định khi nhận cùng một đầu vào nhiều lần (tính xác định).

### Requirement 3: Hợp đồng Marketplace_Adapter và Source_Status

**User Story:** As a developer, I want every marketplace adapter to follow one contract with explicit statuses, so that the application can reason about each source honestly.

#### Acceptance Criteria

1. THE Marketplace_Adapter SHALL trả về một đối tượng gồm `platform`, `status`, `listings`, `fetchedAt` và `message`.
2. THE Marketplace_Adapter SHALL đặt `status` là một trong năm giá trị của Source_Status.
3. WHEN Authorization_Gate cho phép và API trả về dữ liệu hợp lệ, THE Marketplace_Adapter SHALL đặt `status` là `success`.
4. WHEN API trả về mã HTTP 401 hoặc 403, THE Marketplace_Adapter SHALL đặt `status` là `unauthorized` và `listings` là mảng rỗng.
5. WHEN API trả về mã HTTP 429, THE Marketplace_Adapter SHALL đặt `status` là `rate-limited`.
6. IF API hết thời gian chờ, trả về mã HTTP 5xx hoặc lỗi mạng, THEN THE Marketplace_Adapter SHALL đặt `status` là `unavailable`.
7. THE Marketplace_Adapter SHALL đặt `status` là `configured` chỉ khi thông tin xác thực đã được cấu hình và chưa có lần gọi API thành công nào trong tiến trình hiện tại.
8. THE Marketplace_Adapter SHALL đặt thời gian chờ tối đa 8 giây cho mỗi lần gọi API.
9. THE Marketplace_Adapter SHALL thực hiện tối đa 2 lần thử lại cho mỗi yêu cầu bị `unavailable` hoặc `rate-limited`, với khoảng chờ tăng dần và tôn trọng tiêu đề `Retry-After` khi có.
10. THE Marketplace_Adapter SHALL gọi API chính thức của sàn và SHALL không truy cập trang web của sàn bằng cách vượt đăng nhập, vượt CAPTCHA hoặc thu thập dữ liệu trái điều khoản sử dụng.

### Requirement 4: Cổng kiểm tra quyền (Authorization_Gate)

**User Story:** As a project owner, I want API calls to happen only for permissions actually granted, so that DealLen never claims or attempts an integration that is not authorized.

#### Acceptance Criteria

1. WHEN Marketplace_Adapter được khởi tạo, THE Authorization_Gate SHALL kiểm tra sự tồn tại của các biến môi trường bắt buộc của nguồn đó.
2. IF thiếu bất kỳ biến môi trường bắt buộc nào của một nguồn, THEN THE Authorization_Gate SHALL chặn lệnh gọi API thật của nguồn đó và đặt `status` là `unauthorized`.
3. THE Authorization_Gate SHALL chỉ cho phép các thao tác API nằm trong danh sách khả năng đã khai báo cho nguồn đó trong cấu hình.
4. WHERE một khả năng của nguồn chưa có bằng chứng kiểm thử end-to-end thành công, THE DealLen SHALL gắn trạng thái khả năng đó là "chưa xác minh" và không hiển thị nguồn đó là đã tích hợp.
5. THE Shopee_Adapter SHALL sử dụng tên trường, cách ký yêu cầu, đơn vị tiền và hạn mức lấy từ tài liệu chính thức hiện hành của Shopee đã được kiểm tra tại thời điểm triển khai.
6. THE TikTok_Adapter SHALL sử dụng các scope và loại API đã được xác minh qua tài liệu chính thức hoặc Partner Center, và SHALL không giả định rằng API quản lý người bán có thể tìm kiếm mọi listing công khai.
7. WHERE TikTok_Adapter cần OAuth, THE TikTok_Adapter SHALL kiểm tra tham số `state` ngẫu nhiên gắn với phiên, dùng redirect URI khớp chính xác với URI đã đăng ký, và thực hiện đổi `code` lấy token ở máy chủ.
8. IF tham số `state` của lệnh gọi lại OAuth thiếu hoặc không khớp, THEN THE TikTok_Adapter SHALL từ chối yêu cầu và SHALL không đổi `code` lấy token.

### Requirement 5: Dữ liệu demo có nhãn và đường chạy offline

**User Story:** As a developer, I want a labeled demo data path, so that the application works before API permissions exist without presenting fake data as real.

#### Acceptance Criteria

1. THE Demo_Adapter SHALL tái sử dụng nội dung hiện có của `src/data/products.ts` làm nguồn dữ liệu minh họa và chuyển sang mô hình chuẩn hóa qua Normalizer.
2. THE Demo_Adapter SHALL đặt `isDemo = true` và `source = "demo"` cho mọi listing do Demo_Adapter tạo.
3. THE Demo_Adapter SHALL đặt `shippingFee` và `discount` bằng `null` khi dữ liệu minh họa gốc không có giá trị đó.
4. THE UI SHALL hiển thị nhãn "Dữ liệu minh họa" trên mỗi sản phẩm và mỗi offer có `isDemo = true`.
5. WHEN Search_Service nhận kết quả từ nguồn thật và Demo_Adapter trong cùng một yêu cầu, THE Search_Service SHALL trả về hai tập kết quả tách biệt, không gộp Live_Data và Demo_Data vào cùng một Product_Group.
6. WHILE biến môi trường `DEALLEN_DATA_MODE` có giá trị `demo`, THE Search_Service SHALL chỉ gọi Demo_Adapter và SHALL không thực hiện bất kỳ lệnh gọi mạng nào tới sàn.
7. IF mọi nguồn thật đều có `status` khác `success` và `DEALLEN_DATA_MODE` có giá trị `fallback-demo`, THEN THE Search_Service SHALL trả về Demo_Data kèm thông báo rằng dữ liệu là minh họa và nguồn thật chưa khả dụng.
8. IF `DEALLEN_DATA_MODE` thiếu hoặc có giá trị không hợp lệ, THEN THE Search_Service SHALL dùng chế độ `demo`.
9. THE UI SHALL không dùng trường `trust` tự đặt từ dữ liệu minh họa làm điểm uy tín hoặc đánh giá thật, và SHALL hiển thị "Chưa có dữ liệu" khi không có dữ liệu đánh giá thật.

### Requirement 6: Search_API và Search_Service

**User Story:** As a shopper, I want to search products across marketplaces and still get partial results when one source fails, so that I can compare prices without depending on every source being available.

#### Acceptance Criteria

1. THE Search_API SHALL cung cấp một Route Handler `GET` dưới `src/app/api` nhận tham số truy vấn `q` và trả về JSON.
2. WHEN Search_API nhận truy vấn hợp lệ, THE Search_Service SHALL gọi các Marketplace_Adapter của chế độ dữ liệu hiện tại song song.
3. THE Search_API SHALL trả về trong phản hồi danh sách Product_Group, và với mỗi nguồn một đối tượng gồm `platform`, `status`, `fetchedAt` và `message`.
4. IF ít nhất một nguồn có `status` `success` và ít nhất một nguồn khác có `status` khác `success`, THEN THE Search_Service SHALL trả về kết quả của nguồn thành công kèm trạng thái của nguồn lỗi.
5. THE Search_API SHALL kiểm tra tham số `q` là chuỗi có độ dài từ 1 đến 100 ký tự sau khi cắt khoảng trắng đầu và cuối.
6. IF tham số `q` thiếu, rỗng sau khi cắt khoảng trắng hoặc dài hơn 100 ký tự, THEN THE Search_API SHALL trả về mã HTTP 400 và mô tả lỗi bằng tiếng Việt.
7. THE Search_Service SHALL dùng lại hàm `normalize` trong `src/data/products.ts` để so khớp truy vấn không phân biệt dấu và chữ hoa thường.
8. THE Search_Service SHALL lưu bộ nhớ đệm phía máy chủ theo khóa gồm `platform` và truy vấn đã chuẩn hóa, với thời gian sống tối đa 300 giây và không dài hơn mức điều khoản dữ liệu của sàn cho phép.
9. WHEN số yêu cầu từ một địa chỉ khách vượt 30 yêu cầu trong 60 giây, THE Search_API SHALL trả về mã HTTP 429.
10. THE Search_API SHALL không đưa Server_Secret, tiêu đề xác thực, chữ ký hoặc dữ liệu phản hồi thô của sàn vào phản hồi gửi cho trình duyệt.
11. IF Search_Service gặp lỗi không dự đoán được, THEN THE Search_API SHALL trả về mã HTTP 500 với thông điệp chung bằng tiếng Việt và SHALL ghi chi tiết lỗi vào nhật ký máy chủ không chứa Server_Secret.

### Requirement 7: So sánh giá và chi phí ước tính

**User Story:** As a shopper, I want transparent estimated costs with their sources and timestamps, so that I can judge each offer without hidden assumptions.

#### Acceptance Criteria

1. THE Comparison_View SHALL hiển thị cho mỗi offer: sàn, tên người bán, Listed_Price, nguồn (`source`), thời điểm cập nhật (`fetchedAt`) và liên kết `productUrl` khi `productUrl` khác `null`.
2. THE Search_Service SHALL tính Estimated_Checkout_Cost bằng Listed_Price cộng `shippingFee` trừ `discount` chỉ khi `shippingFee` và `discount` đều khác `null`.
3. IF `shippingFee` hoặc `discount` của một offer bằng `null`, THEN THE Search_Service SHALL đặt Estimated_Checkout_Cost của offer đó là `null`.
4. WHEN Estimated_Checkout_Cost của một offer là `null`, THE Comparison_View SHALL hiển thị Listed_Price và dòng "Chưa có dữ liệu" cho phần phí hoặc ưu đãi còn thiếu.
5. THE Comparison_View SHALL ghi rõ rằng Estimated_Checkout_Cost là ước tính và giá thanh toán cuối cùng phải được kiểm tra trên sàn.
6. THE Comparison_View SHALL hiển thị điều kiện của ưu đãi (`promoTerms`) khi nguồn cung cấp điều kiện đó.
7. THE Search_Service SHALL sắp xếp các offer trong một Product_Group theo Estimated_Checkout_Cost tăng dần, và đặt các offer có Estimated_Checkout_Cost là `null` sau các offer có giá trị, sắp xếp nhóm cuối theo Listed_Price tăng dần.
8. THE Search_Service SHALL chỉ tính mức chênh lệch giá giữa các offer có Estimated_Checkout_Cost khác `null` trong cùng Product_Group.
9. IF một Product_Group có ít hơn hai offer có Estimated_Checkout_Cost khác `null`, THEN THE UI SHALL hiển thị "Chưa đủ dữ liệu để so sánh" thay cho mức chênh lệch giá.
10. WHEN `fetchedAt` của một offer cũ hơn 24 giờ so với thời điểm hiện tại, THE UI SHALL hiển thị cảnh báo "Dữ liệu có thể đã cũ" cho offer đó.
11. THE UI SHALL định dạng giá VND bằng hàm `money` hiện có trong `src/data/products.ts`.

### Requirement 8: Chuyển UI hiện tại sang dữ liệu chuẩn hóa

**User Story:** As a shopper, I want the existing search, filter, sort and comparison UI to work on normalized data, so that I keep the familiar experience while seeing honest information.

#### Acceptance Criteria

1. THE UI SHALL lấy danh sách sản phẩm qua Search_API thay cho việc nhập trực tiếp mảng `products` từ `src/data/products.ts` trong `src/app/page.tsx`.
2. THE UI SHALL giữ nguyên các chức năng đang có: tìm kiếm, lọc theo danh mục, sắp xếp, yêu thích và Comparison_View.
3. WHILE yêu cầu tới Search_API đang chờ, THE UI SHALL hiển thị trạng thái đang tải.
4. IF Search_API trả về lỗi hoặc không phản hồi, THEN THE UI SHALL hiển thị thông báo lỗi bằng tiếng Việt và nút "Thử lại" thực hiện gửi lại yêu cầu.
5. IF Search_API trả về danh sách rỗng, THEN THE UI SHALL hiển thị trạng thái rỗng với nội dung gợi ý bằng tiếng Việt.
6. THE UI SHALL hiển thị trạng thái của từng nguồn (`configured`, `unauthorized`, `unavailable`, `rate-limited`, `success`) bằng nội dung tiếng Việt dễ hiểu.
7. THE UI SHALL không hiển thị thông tin "Chưa kết nối sàn" hoặc nhãn "Dữ liệu minh họa" tĩnh; nhãn này SHALL được quyết định bởi cờ `isDemo` và `status` của dữ liệu thực tế.
8. THE UI SHALL không hiển thị nút hoặc liên kết không có hành động thật; chức năng chưa khả dụng SHALL bị vô hiệu hóa rõ ràng hoặc bị bỏ qua.
9. THE UI SHALL dùng liên kết `productUrl` mở trong tab mới với `rel="noopener noreferrer"` chỉ khi `productUrl` khác `null`.
10. THE UI SHALL giữ phối màu hồng hiện có và font Montserrat cho mọi thành phần mới, bằng cách mở rộng `src/app/globals.css` thay cho việc thêm hệ thống style mới.
11. THE UI SHALL hiển thị mọi thành phần mới đúng bố cục trên màn hình di động và máy tính, có nhãn truy cập (`aria-label`) và thao tác được bằng bàn phím.
12. THE Comparison_View SHALL không hiển thị điểm uy tín, số đánh giá hoặc nhận định về người bán nếu không có dữ liệu thật từ nguồn.

### Requirement 9: Bảo mật thông tin xác thực

**User Story:** As a project owner, I want all credentials kept on the server, so that secrets never reach browsers, logs or the repository.

#### Acceptance Criteria

1. THE DealLen SHALL đọc Server_Secret chỉ từ biến môi trường phía máy chủ trong mã chạy ở máy chủ.
2. THE DealLen SHALL đặt tên biến môi trường chứa Server_Secret không bắt đầu bằng `NEXT_PUBLIC_`.
3. THE Marketplace_Adapter SHALL được nhập chỉ từ mã phía máy chủ và SHALL không được nhập từ component có chỉ thị `"use client"`.
4. THE DealLen SHALL cung cấp tệp `.env.example` liệt kê chỉ tên biến môi trường, không chứa giá trị thật.
5. THE DealLen SHALL liệt kê `.env.local` trong `.gitignore` của dự án.
6. THE DealLen SHALL không ghi Server_Secret, chữ ký, mã `code` OAuth hoặc tiêu đề `Authorization` vào nhật ký, thông báo lỗi hoặc phản hồi gửi trình duyệt.
7. WHEN Access Token của TikTok_Adapter sắp hết hạn hoặc đã hết hạn, THE TikTok_Adapter SHALL làm mới token ở máy chủ bằng Refresh Token trước khi gọi API.
8. THE Search_API SHALL kiểm tra và làm sạch mọi tham số đầu vào trước khi truyền vào Marketplace_Adapter.
9. THE Search_Service SHALL không thực hiện lệnh gọi mạng tới URL do người dùng cung cấp, và THE Marketplace_Adapter SHALL chỉ gọi tên miền API chính thức đã khai báo trong cấu hình.
10. THE DealLen SHALL coi mọi chuỗi mô tả sản phẩm và tên người bán từ nguồn là dữ liệu không tin cậy và SHALL hiển thị chúng dưới dạng văn bản đã được thoát ký tự.

### Requirement 10: Xử lý lỗi và dữ liệu phản hồi không hợp lệ

**User Story:** As a shopper, I want failures to be handled gracefully with clear messages, so that a broken source does not break the whole experience.

#### Acceptance Criteria

1. IF phản hồi của sàn không phải JSON hợp lệ hoặc không khớp lược đồ mong đợi, THEN THE Marketplace_Adapter SHALL đặt `status` là `unavailable` và SHALL không chuyển dữ liệu phản hồi đó cho Normalizer.
2. IF một nguồn trả về nhiều bản ghi trong đó một phần bản ghi không hợp lệ, THEN THE Normalizer SHALL giữ các bản ghi hợp lệ và loại các bản ghi không hợp lệ kèm số lượng đã loại trong kết quả của nguồn.
3. WHEN một Marketplace_Adapter ném lỗi chưa được xử lý, THE Search_Service SHALL bắt lỗi đó và đặt `status` của nguồn đó là `unavailable` mà không làm hỏng kết quả của nguồn khác.
4. THE Search_Service SHALL giới hạn thời gian xử lý tổng cộng của một yêu cầu tìm kiếm ở 15 giây.
5. WHEN `status` của một nguồn là `rate-limited`, THE Search_Service SHALL trả về dữ liệu đệm còn hiệu lực của nguồn đó kèm `fetchedAt` gốc khi dữ liệu đệm tồn tại.
6. THE UI SHALL hiển thị mọi thông báo lỗi bằng tiếng Việt và SHALL không hiển thị dấu vết ngăn xếp, mã lỗi nội bộ hoặc nội dung phản hồi thô.

### Requirement 11: Kiểm thử và phân biệt mock với live

**User Story:** As a developer, I want tests that distinguish mocked from live results, so that DealLen never reports a successful live integration based on mock data.

#### Acceptance Criteria

1. THE DealLen SHALL bổ sung script `test` vào `package.json` có thể chạy một lần không ở chế độ theo dõi, và script `typecheck` chạy trình biên dịch TypeScript không phát sinh tệp.
2. THE test suite SHALL kiểm tra Normalizer với các ca: thiếu `listingId`, giá bằng 0, giá âm, giá không phải số, `productUrl` ngoài danh sách cho phép, và `shippingFee` hoặc `discount` bằng `null`.
3. FOR ALL MarketplaceListing hợp lệ, THE test suite SHALL kiểm tra tính chất vòng tròn: tuần tự hóa sang JSON rồi phân tích lại SHALL tạo ra đối tượng tương đương (round-trip).
4. FOR ALL tập listing đầu vào, THE test suite SHALL kiểm tra rằng Estimated_Checkout_Cost bằng `null` khi và chỉ khi `shippingFee` hoặc `discount` bằng `null`.
5. FOR ALL tập offer đầu vào, THE test suite SHALL kiểm tra rằng thứ tự sắp xếp theo Estimated_Checkout_Cost là không giảm và các offer có giá trị `null` đứng sau (tính bất biến).
6. THE test suite SHALL kiểm tra rằng chạy Normalizer hai lần trên cùng một đầu vào cho kết quả giống nhau.
7. THE test suite SHALL kiểm tra mỗi Marketplace_Adapter với phản hồi mô phỏng cho các trạng thái `unauthorized`, `unavailable`, `rate-limited` và `success`.
8. THE test suite SHALL kiểm tra rằng Search_Service trả về kết quả một phần khi một nguồn lỗi và nguồn kia thành công.
9. THE test suite SHALL kiểm tra rằng Product_Group không gộp hai listing khác Variant hoặc khác `condition`, bao gồm các ca phản ví dụ về dung lượng, kích thước, bản tân trang so với bản mới, và gói bán kèm.
10. THE test suite SHALL kiểm tra rằng không có Server_Secret nào xuất hiện trong phản hồi của Search_API hoặc trong gói JavaScript phía trình duyệt.
11. THE test suite SHALL đánh dấu mọi kết quả dùng phản hồi mô phỏng là `mock` và SHALL không báo cáo chúng là kiểm thử live.
12. WHERE thông tin xác thực thật của một sàn có sẵn, THE DealLen SHALL cung cấp một bước kiểm tra thủ công tách biệt có thể chạy theo yêu cầu, và kết quả bước đó là bằng chứng duy nhất để chuyển khả năng của nguồn sang trạng thái đã xác minh.
13. THE DealLen SHALL tài liệu hóa tên biến môi trường và các bước tái hiện thủ công cho kiểm tra live trong README của dự án.
14. WHEN các script `typecheck`, `test` và `build` được chạy, THE DealLen SHALL hoàn thành cả ba mà không có lỗi trước khi tính năng được coi là hoàn tất.

### Requirement 12: Tái sử dụng mã hiện có và giới hạn thay đổi

**User Story:** As a maintainer, I want the integration to extend existing code instead of rewriting it, so that working behavior and the visual identity are preserved.

#### Acceptance Criteria

1. THE DealLen SHALL tái sử dụng các hàm `finalPrice`, `money` và `normalize` hiện có, hoặc di chuyển chúng sang module dùng chung mà vẫn giữ nguyên hành vi đã quan sát được.
2. THE DealLen SHALL tái sử dụng `src/components/Artworks.tsx` cho hình minh họa sản phẩm trong dữ liệu minh họa.
3. WHERE một listing từ nguồn thật không có hình ảnh được phép sử dụng, THE UI SHALL hiển thị hình minh họa trung tính và SHALL không hiển thị hình sản phẩm khác không liên quan thay thế.
4. THE DealLen SHALL không thay thế framework, nâng cấp phụ thuộc chính hoặc thêm hệ thống style mới nếu không có phê duyệt riêng.
5. THE DealLen SHALL không thêm cơ sở dữ liệu, đăng nhập, chức năng AI hoặc cấu hình triển khai trong phạm vi tính năng này.
6. THE DealLen SHALL thêm mã mới theo cấu trúc thư mục dưới `src/`, với kiểu dữ liệu TypeScript strict và alias `@/*`.
