# DealLen - Web giao diện Next.js (Demo)

Bản giao diện mẫu để bạn tiếp tục phát triển dự án **DealLen** trong VS Code / AWS Kiro. Thiết kế theo tinh thần một thương hiệu shopping trẻ trung, màu hồng, không dùng dashboard AI rập khuôn.

## Chạy trên máy Windows

1. Cài Node.js 20.9 trở lên: https://nodejs.org/
2. Giải nén thư mục này.
3. Mở VS Code -> **File > Open Folder** -> chọn thư mục `deallen-nextjs`.
4. Trong VS Code, mở Terminal -> New Terminal và chạy:

```powershell
npm.cmd install
npm.cmd run dev
```

5. Truy cập http://localhost:3000

**Lưu ý:** Nếu đã tải ZIP và dùng bộ code này, **không cần chạy `create-next-app` thêm lần nữa**. Chỉ `npm.cmd install` và `npm.cmd run dev` nếu VS Code đang dùng PowerShell (tránh lỗi chặn npm.ps1).

## Thiết kế cập nhật

- Font **Montserrat** trên toàn website (Next.js tự tối ưu font, không kèm tệp font trong ZIP).
- Giữ tông hồng chủ đạo; bỏ ticker, chữ tiếng Anh trang trí, số trang giả, nhãn thừa ở các góc và mũi tên không thể nhấn.
- Nút/đường dẫn hiển thị đều có hành động thật: tìm kiếm, chọn danh mục, sắp xếp, yêu thích, so sánh, chọn ưu tiên, điều hướng, đóng hộp thoại.
- Không tạo nút giả cho những tính năng AI chưa xây dựng; luôn thông báo rõ dữ liệu demo.

## Giao diện và chức năng có sẵn

- Trang chủ thương hiệu DealLen với màu hồng chủ đạo và bố cục editorial.
- Ô tìm kiếm, bộ lọc danh mục, sắp xếp theo giá / chênh lệch.
- Sáu sản phẩm **giả lập** và nhiều mức giá mẫu từ hai sàn.
- Chọn yêu thích (trong bộ nhớ phiên hiện tại).
- Bảng so sánh chi phí và tùy chọn ưu tiên giá hoặc tín hiệu đánh giá.
- Giải thích đề xuất dựa trên **quy tắc demo**.
- Giao diện responsive cho máy tính và điện thoại.

## Cực kỳ quan trọng

Đây là **UI prototype**, không phải ứng dụng AI hoàn chỉnh:
- Chưa kết nối API Shopee, TikTok Shop, bất kỳ LLM hay mô hình AI nào.
- Tên sản phẩm, tên gian hàng, giá, ưu đãi, chỉ số đánh giá là **dữ liệu mô phỏng**.
- Chưa có xác minh người bán hoặc dự đoán hàng chính hãng.
- Chưa có đăng nhập, cơ sở dữ liệu, máy chủ thực và các chức năng AI đã đề xuất.
- Muốn nộp cuộc thi, cần triển khai tính năng AI cốt lõi và dữ liệu có nguồn hợp lệ.

## Cấu trúc

```text
src/
  app/
    page.tsx       # Toàn bộ UI tương tác
    layout.tsx     # Metadata & layout
    globals.css    # Hệ thống giao diện tùy biến
  components/
    Artworks.tsx   # Minh họa sản phẩm vẽ bằng SVG
  data/
    products.ts    # Dữ liệu giả định, tính giá
```

## Triển khai trên Vercel

Khi hoàn thiện, đẩy project lên GitHub rồi vào https://vercel.com/new để import repo. Đây là một dự án Next.js chuẩn App Router; nên để Vercel tự nhận cấu hình. Đọc kỹ điều khoản gói Hobby đối với mục đích sử dụng.
