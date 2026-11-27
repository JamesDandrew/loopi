# Loopi — bản nâng cấp 23/11/2026

Website mới: https://loopi-hoc-cung-nhau.cloudybasket8.chatgpt.site/.
Website này được tạo trong tài khoản hiện tại, dùng mã nguồn khôi phục và các bản cập nhật đã kiểm tra.

## Nội dung mới

- Đề 321: 50 câu, 75 phút, trong Nguyên lý kế toán.
- 123 kết môn: Đề 01 và Đề 02, mỗi đề 40 câu, giữ nguyên lời giải và ghi chú. Thi thử mặc định 60 phút vì tệp nguồn không quy định thời gian.
- Bốn câu thiếu dữ kiện được giữ để tham khảo và không chấm điểm. Ba câu có nhiều phương án tương đương chấp nhận chọn một phương án bất kỳ trong danh sách, không yêu cầu chọn tất cả.
- Thư viện phát hành chung có thêm 130 câu. Quản trị có thể nhập thêm đề vào thư viện chung trên mạng; người học thường chỉ nhập vào thư viện cá nhân.
- Đăng ký, đăng nhập bằng tên/mật khẩu, đổi mật khẩu, tiến độ và thư viện riêng theo tài khoản.
- Đồng bộ có phiên bản, chống gửi lặp, chờ gửi khi ngoại tuyến và lựa chọn rõ ràng khi hai thiết bị xung đột.

## Chạy và kiểm tra

Yêu cầu Node.js 22.13+ và pnpm 11.25.0; bản cục bộ được kiểm tra với Node.js 26 và Next.js 16.4.6.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
pnpm preview
```

Build tạo giao diện trong out/, Worker tại dist/server/index.js và tài nguyên trong dist/client/. Preview chạy tại http://127.0.0.1:5179 với SQLite riêng trong .sites-runtime/. Không đưa dữ liệu xem thử lên hosting.
pnpm dev chỉ chạy giao diện Next.js; dùng preview sau khi build để kiểm tra cả API.

Codex Windows hiện hạn chế pipe giữa tiến trình con. Trong lần kiểm tra này, esbuild CLI biên dịch tests/*.test.ts sang ESM trong cùng thư mục, rồi chạy node --test --test-isolation=none tests/*.compiled.mjs. Các tệp biên dịch không được đưa vào mã nguồn.

## Phát hành và thiết lập chủ web

Project ID của Site mới nằm trong .openai/hosting.json. Không sử dụng ID hoặc kho nguồn của website cũ.

Sites quản lý cơ sở dữ liệu D1 (binding DB), migration drizzle/0000_accounts.sql và phát hành Worker. Mã nguồn phải được đẩy đúng commit trước khi lưu phiên bản và phát hành. Không đưa .sites-runtime/ hoặc SQLite xem thử lên hosting.

Địa chỉ thiết lập quản trị: https://loopi-hoc-cung-nhau.cloudybasket8.chatgpt.site/?setup=1.
Chủ web xác nhận bằng tài khoản ChatGPT đã tạo Site, rồi tự đặt tên và mật khẩu Loopi. ADMIN_OWNER_EMAIL được cấu hình dưới dạng secret runtime, không chứa trong mã nguồn hoặc client. Máy chủ dùng danh tính do Sites cung cấp để kiểm tra lần thiết lập đầu; danh tính nền tảng được lưu cùng bản ghi chủ web. Endpoint chỉ tạo một quản trị ban đầu, không tự nâng tài khoản đăng ký công khai đầu tiên thành quản trị. Người học bình thường chỉ cần tên đăng nhập và mật khẩu Loopi.

ADMIN_SETUP_TOKEN là phương án thiết lập thay thế khi chạy riêng, không được cấu hình trong bản phát hành này. Không lưu secret thực trong Git, tệp, URL hoặc client.

Các lần sửa tiếp theo dùng Sites source workflow, giữ nguyên project_id và audience công khai của Site mới.

## Dữ liệu và quyền

- public/data/catalog.json: đề đi kèm bản phát hành; de-321.json và de-123.json là hai tệp mới có thể nhập độc lập.
- public/data/knowledge.json: kiến thức và luyện theo chương.
- D1 shared_library: đề bổ sung chung, chỉ quản trị được ghi.
- D1 learner_progress: tiến độ và thư viện riêng; máy chủ lấy chủ dữ liệu từ phiên đăng nhập, không từ user ID do máy khách gửi.
- sync_receipts chống ghi lặp sau khi mất phản hồi; revision ngăn bản cũ âm thầm ghi đè bản mới.
- Mật khẩu băm scrypt với salt riêng; token ngẫu nhiên chỉ lưu hash trên máy chủ. Cookie HttpOnly, Secure, SameSite; API kiểm tra nguồn yêu cầu và giới hạn lần thử đăng nhập.
- Bản đồng bộ hoặc phần thư viện bổ sung tối đa 1,8 MB JSON gọn để phù hợp giới hạn dòng D1. Đề đi kèm bản phát hành không thuộc giới hạn này.
- Dữ liệu khách vẫn ở khóa localStorage cũ và chỉ chuyển lên tài khoản khi người học xác nhận. Bản chờ gửi được tách theo ID tài khoản.
- Xung đột giữ thêm bản trên thiết bị ở khóa loopi:account:<id>:v1:before-conflict; có nút tải sao lưu trước khi chọn thay bản.
- Đây là công cụ tự học, chưa có đặt lại mật khẩu qua email hoặc thi có giám sát. Người học cần giữ tên và mật khẩu.

## Xác minh

39 kiểm thử đạt; TypeScript đạt; build Next.js 16.4.6 + Worker đạt. Đã kiểm tra tạo tài khoản mẫu, trạng thái đồng bộ, hai bộ đề 123 và bố cục tài khoản ở độ rộng điện thoại 390 px trong trình duyệt cục bộ.
SQLite xem thử và D1 production là hai cơ sở dữ liệu riêng. Kết quả phát hành và kiểm tra production được lưu trong báo cáo đầu ra của cuộc trò chuyện.
Các tài liệu cũ trong docs/ mô tả phiên bản trước; README này mô tả thay đổi hiện tại.

## Giao diện đã duyệt — 23/11/2026

- Áp dụng storyboard gọn: sidebar đen, nền sáng, viền mảnh, bo góc 16px; dùng hệ chữ sans hiện có.
- Màu nhấn #9CDE71; #FE5C64 cho trả lời sai và cảnh báo.
- Tổng quan dùng tiến độ thật và biểu đồ cột 7 ngày. Thư viện là danh sách có tìm kiếm, luyện tập và thi thử.
- Tài khoản & đồng bộ có trang riêng; đường dẫn ?setup=1 mở đúng luồng thiết lập quản trị cũ.
- Logo gốc được giữ nguyên trong public/brand/loopi-original.svg. Hai bản monochrome dùng cùng ảnh và vùng cắt, chỉ chuyển màu nét bằng bộ lọc SVG; không vẽ lại hình logo. Bản trắng dùng trên sidebar, bản gốc dùng trên đầu trang điện thoại.
- Giữ nguyên dữ liệu đề, kho kiến thức, API, phiên đăng nhập và cấu trúc lưu tiến độ.

## Khôi phục đầy đủ nội dung — 27/11/2026

Khôi phục toàn bộ các màn hình và nội dung trang chủ từ phiên bản trước khi đổi giao diện, gồm KnowledgeHub cho cả đọc kiến thức và luyện theo chương. Đã đối chiếu dữ liệu gốc: 2 môn, 48 bộ đề/lượt kiến thức, 1.339 câu hỏi; 20 chương kiến thức và 147 đề mục. Tài khoản/đồng bộ ở trang Dữ liệu & sao lưu như bản gốc. Mã nguồn công khai tải tại /downloads/loopi-source.zip; đọc HUONG-DAN-CLAUDE-CODE.md để sử dụng.
