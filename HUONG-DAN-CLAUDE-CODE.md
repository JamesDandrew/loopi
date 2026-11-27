# Sửa Loopi bằng Claude Code

Website để chia sẻ: https://loopi-hoc-cung-nhau.cloudybasket8.chatgpt.site/

Mã nguồn đầy đủ: https://loopi-hoc-cung-nhau.cloudybasket8.chatgpt.site/downloads/loopi-source.zip

## Mở và chạy

1. Giải nén loopi-source.zip vào một thư mục riêng.
2. Cài Node.js 22.13+ và pnpm 11.25.0.
3. Mở terminal trong thư mục đã giải nén, chạy:

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
pnpm preview
```

Preview mặc định ở http://127.0.0.1:5179/. Địa chỉ 127.0.0.1 chỉ hoạt động trên máy đang chạy server; dùng link website ở đầu tài liệu để gửi cho bạn bè.

## Làm việc trong Claude Code

Mở thư mục này trong Claude Code, hoặc chạy lệnh `claude` trong terminal nếu đã cài Claude Code CLI. File CLAUDE.md ghi quy tắc giữ nội dung, dữ liệu và cách kiểm tra.

Ví dụ yêu cầu: “Chỉ sửa giao diện trang chủ. Giữ nguyên toàn bộ nội dung, học liệu, câu hỏi, lời giải, ID và chức năng đồng bộ. Đọc CLAUDE.md trước khi sửa.”

Sau khi sửa, chạy lại kiểm tra và mở thử cả Kiến thức cần nhớ và Luyện theo kiến thức cho hai môn. Preview dùng cơ sở dữ liệu riêng; không chứa tài khoản hoặc tiến độ thật của người học trên mạng.

## Đưa thay đổi lên mạng

Sửa code cục bộ không tự cập nhật website đang chạy. Bản hiện tại được phát hành qua Sites; cần quyền chủ website và luồng lưu mã nguồn/phát hành Sites để cập nhật đúng link này. Có thể đưa source lên Git của bạn để quản lý phiên bản và dùng với Claude Code. Gói tải xuống không tự cấp quyền vào tài khoản hosting.

Không có mật khẩu người học, dữ liệu cá nhân hoặc secret production trong gói mã nguồn.
