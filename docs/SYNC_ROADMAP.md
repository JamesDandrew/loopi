# Lưu tiến độ và đường nâng cấp đồng bộ

## Bản đầu

- Giao diện đọc câu hỏi từ catalog JSON, tách hoàn toàn khỏi thành phần hiển thị.
- `StudyState.version = 1` và `Catalog.schemaVersion = 1` cho phép bổ sung migration sau này.
- Tiến độ và catalog bổ sung lưu riêng trên trình duyệt bằng `localStorage`. Dữ liệu thuộc thiết bị/trình duyệt; xóa dữ liệu duyệt web sẽ xóa bản lưu. Dùng xuất/nhập bản sao lưu để chuyển thiết bị.
- `storage.ts` kiểm tra cấu trúc, giới hạn kích thước, ID trùng, đáp án hợp lệ và trạng thái học trước khi nhập. Không chạy mã hay HTML từ dữ liệu nhập. Tệp lỗi không tự động xóa dữ liệu hiện có.
- Ghi từng khóa là thao tác nguyên tử của `localStorage`: hết dung lượng không ghi đè giá trị cũ. Giao diện cần bắt lỗi và cho phép xuất sao lưu. Khi nhập cả hai khóa, giao diện kiểm tra toàn bộ tệp trước, giữ bản cũ để khôi phục nếu một trong hai thao tác ghi thất bại.

## Quy tắc học

- Luyện tập/ôn sai/hằng ngày chỉ ghi nhận lần trả lời đầu trong một lượt; câu đó có thể làm lại trong lượt mới.
- Thi thử cho phép sửa đáp án trước khi nộp. Câu trả lời đang làm là bản nháp; chỉ nộp bài mới ghi tiến độ và hoạt động. Nộp lại cùng ID không cộng trùng.
- Đồng hồ thi là thời điểm kết thúc tuyệt đối, đã lưu trong lượt làm. Đóng trang hoặc quay lại không cấp thêm thời gian. Không nhận sửa đáp án sau hạn; bài nộp chấm các đáp án đã lưu.
- Câu chưa trả lời tính vào mẫu số điểm nhưng không tạo lượt sai giả trong tiến độ.
- Câu nguồn còn mơ hồ được hiển thị để tham khảo trong luyện tập, không chấm và không đưa vào hàng đợi sai/đến hạn. Thi thử loại các câu này và báo số câu bị loại.
- Câu sai quay lại hàng đợi cho đến khi đúng hai lần liên tiếp trong hai lượt. Trả lời sai đặt lịch ôn sau 10 phút; chuỗi đúng có lịch 1, 3, 7, 14, 30, 60 ngày. Đây là lịch ôn đơn giản, không phải mô hình thích nghi đã được hiệu chuẩn.
- Chuỗi ngày và mục tiêu hằng ngày dùng ngày lịch trên thiết bị. Lịch sử giữ tối đa 100 lượt; tiến độ tổng hợp tiếp tục giữ.

## Đồng bộ tài khoản

`StudyRepository` là giao diện bất đồng bộ với `load`, `save`, `loadCatalog`, `saveCatalog`. `localStudyRepository` bọc bộ lưu trình duyệt hiện tại. Chuyển lớp truy cập dữ liệu của giao diện sang repository này trước khi thêm nhà cung cấp đồng bộ; giao diện câu hỏi và hàm chấm không phải thay đổi.

Lộ trình đề xuất:

1. Thêm đăng nhập, cơ sở dữ liệu quản lý và phân quyền theo tài khoản. Mỗi bản ghi có `userId`; kiểm tra quyền ở máy chủ, không tin ID do trình duyệt gửi.
2. Tách catalog thành `subjects`, `chapters`, `question_sets`, `questions` có revision và ID ổn định. Catalog chung chỉ đọc; catalog cá nhân có owner. Cập nhật câu hỏi không đổi ID vô cớ.
3. Ghi nhận đáp án bằng sự kiện bất biến: `eventId`, `sessionId`, `questionId`, `catalogRevision`, `selected`, `answeredAt`, `mode`. Máy chủ kiểm tra và tự chấm; không tin cờ `correct` từ máy khách. Tạo ràng buộc duy nhất cho sự kiện để retry không cộng trùng.
4. Đồng bộ theo con trỏ và hàng đợi gửi lại. Xung đột tiến độ phải gộp từ sự kiện, không lấy tổng lớn nhất hoặc bản mới nhất vì hai thiết bị có thể cùng học. Đồng bộ lượt thi đang làm cần khóa phiên hoặc revision để tránh hai bản nháp ghi đè nhau.
5. Máy chủ cấp hạn thi và dùng thời gian máy chủ khi có chế độ thi cần độ tin cậy. Đồng hồ bản đầu dựa trên thiết bị, phù hợp tự luyện, không phù hợp giám sát thi chính thức.
6. Thêm migration có kiểm thử cho v2, nhập bản v1, sao lưu, xóa tài khoản và xuất dữ liệu. Chỉ thông báo đã đồng bộ khi máy chủ xác nhận; khi mất mạng thể hiện trạng thái chờ gửi.

Không đưa khóa bí mật quản trị vào JavaScript gửi tới trình duyệt. Bản sao lưu là dữ liệu cá nhân người dùng chủ động tải về; không tự gửi tới dịch vụ khác.
