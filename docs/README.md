# Loopi

Web luyện đề tiếng Việt, thiết kế cho điện thoại, xây dựng bằng **Next.js + TypeScript + Tailwind CSS + shadcn/ui**. Không cần phát hành qua App Store hay Google Play. Website dùng được trực tiếp bằng đường dẫn; trình duyệt tương thích còn có thể thêm biểu tượng vào màn hình chính.

## Chạy và kiểm tra

Yêu cầu Node.js 20.9 trở lên và pnpm. Từ thư mục `sites/nhip-hoc`:

```sh
pnpm install
pnpm dev
```

Mở `http://localhost:3000`. Kiểm tra trước khi phát hành:

```sh
pnpm typecheck
pnpm test
pnpm build
```

Ứng dụng xuất website tĩnh vào `out/`. Có thể đặt thư mục này trên dịch vụ hosting hỗ trợ HTTPS; toàn bộ tương tác luyện học chạy trong trình duyệt. Để kiểm tra PWA và ngoại tuyến, phục vụ **bản build production** bằng HTTPS hoặc localhost. Service worker được tắt trong chế độ phát triển.

## Luồng học và cách chấm

- Cấu trúc dữ liệu: **Môn học → Chương → Bộ đề → Câu hỏi**. Một đề tổng hợp có thể nằm trong chương “Ôn tập tổng hợp”; thẻ kiến thức trên câu hỏi bổ sung cách tìm chủ đề.
- Luyện tập: xác nhận đáp án, xem giải thích, đánh dấu câu cần nhớ và tiếp tục. Câu có nhiều đáp án yêu cầu chọn đủ tập đáp án đúng.
- Thi thử: có đồng hồ và điều hướng câu hỏi; giải thích xuất hiện sau khi nộp. Đồng hồ dựa trên mốc thời gian kết thúc, nên đóng hoặc tải lại trang không tạo thêm thời gian.
- Ôn câu sai: câu trả lời sai vào hàng đợi ôn; hai lần đúng liên tiếp giúp ra khỏi hàng đợi sai. Lịch ôn kiến thức đúng tăng dần theo các khoảng 1, 3, 7, 14, 30 và 60 ngày; câu sai được đề nghị ôn sau 10 phút.
- Câu `ambiguous` có ghi chú thẩm định, vẫn đọc được trong luyện tập và **không tính điểm**; thi thử bỏ qua các câu này. `corrected` cho biết đáp án đã được rà soát khác đáp án nguồn.
- Điểm thi theo thang 10; câu chưa trả lời không được tính đúng. Mục tiêu và chuỗi ngày dùng ngày trên thiết bị người học.

Lịch ôn là quy tắc đơn giản của bản đầu, không phải một mô hình dự đoán khả năng ghi nhớ.

## Thêm môn, chương hoặc câu hỏi từ file

Nhập file **JSON hoặc CSV UTF-8**, tối đa **8 MB** mỗi lần. Dữ liệu nằm trong file riêng, không nằm trong mã giao diện. Thư viện mẫu ban đầu gồm đề 101–104 của môn Nguyên lý kế toán; nội dung nguồn, đáp án nguồn và kết quả rà soát được tách riêng để kiểm tra.

Các ID nên dùng chữ không dấu, số và `- _ . :`. Giữ ID ổn định khi sửa nội dung để nối đúng với tiến độ đã có. Mỗi câu hỏi cần ID duy nhất trên toàn thư viện; số thứ tự câu cần duy nhất trong bộ đề. Một câu nhiều đáp án dùng danh sách đầy đủ trong `correctAnswers`.

### JSON

Ví dụ một môn mới, một chương, một bộ đề và một câu hỏi:

```json
{
  "schemaVersion": 1,
  "id": "thu-vien-cua-toi",
  "title": "Thư viện học tập",
  "updatedAt": "2026-10-24T00:00:00Z",
  "subjects": [{
    "id": "nguyen-ly-ke-toan",
    "title": "Nguyên lý kế toán",
    "chapters": [{
      "id": "nguyen-ly-ke-toan-chuong-1",
      "title": "Chương 1 · Tổng quan",
      "sets": [{
        "id": "nguyen-ly-ke-toan-chuong-1-bo-1",
        "title": "Củng cố phương trình kế toán",
        "timeLimitMinutes": 15,
        "questions": [{
          "id": "nguyen-ly-ke-toan-chuong-1-bo-1-q01",
          "number": 1,
          "prompt": "Phương trình kế toán cơ bản là gì?",
          "options": [
            {"id": "A", "text": "Tài sản = Nợ phải trả + Vốn chủ sở hữu"},
            {"id": "B", "text": "Tài sản = Doanh thu + Chi phí"}
          ],
          "correctAnswers": ["A"],
          "explanation": "Tài sản được hình thành từ các khoản nợ phải trả và vốn chủ sở hữu.",
          "tags": ["Phương trình kế toán"],
          "status": "verified"
        }]
      }]
    }]
  }]
}
```

Trường tùy chọn của câu hỏi: `sourceAnswers` (đáp án nguồn), `note` (ghi chú), `sourcePage` (trang nguồn). Trạng thái nhận `verified`, `corrected`, `ambiguous`. `correctAnswers` phải trỏ đến ID có trong `options`; phần giải thích cần có nội dung. Ví dụ trên để hướng dẫn định dạng, không thuộc bốn đề gốc.

### CSV

Mỗi dòng là một câu. Cột bắt buộc: `prompt,A,B,correctAnswers,explanation`. Nên điền thêm thông tin phân cấp và ID để dữ liệu không bị gộp nhầm:

```csv
subjectId,subject,chapterId,chapter,setId,set,questionId,number,prompt,A,B,C,D,correctAnswers,explanation,status,tags,timeLimitMinutes
mon-moi,Môn học mới,mon-moi-chuong-1,Chương 1,mon-moi-de-1,Đề luyện 1,mon-moi-de-1-q01,1,Câu hỏi ví dụ,Phương án A,Phương án B,,,A,Giải thích đáp án,verified,Kỹ năng 1,30
```

Các cột bổ sung: `sourceAnswers`, `note`. Đáp án nhiều lựa chọn viết `A;C`; thẻ kiến thức cũng phân tách bằng `;` hoặc `|`. Ô có dấu phẩy, xuống dòng hoặc dấu nháy cần được đặt trong dấu nháy kép theo chuẩn CSV; dấu nháy trong ô viết thành `""`. Tất cả các dòng cùng một bộ đề phải dùng cùng thời gian thi. Nếu dùng Excel, xuất “CSV UTF-8” để giữ dấu tiếng Việt.

Khi nhập, ứng dụng kiểm tra toàn bộ trước khi áp dụng. ID mới được thêm; dữ liệu trùng ID được cập nhật trong đúng môn/chương/bộ đề. Việc nhập không xóa tự động các câu khác. Không dùng lại ID của một câu cũ cho một nội dung hoàn toàn khác; hãy tạo ID mới để lịch sử trả lời vẫn có ý nghĩa.

## Lưu tiến độ, sao lưu và tính riêng tư

Phiên bản này **chưa có đăng nhập hoặc đồng bộ đám mây**. Câu đã trả lời, bài đang làm, lịch sử tối đa 100 phiên gần nhất, đánh dấu, mục tiêu và thư viện nhập thêm được lưu bằng `localStorage` trên trình duyệt hiện tại:

- `nhip-hoc:study:v1`: tiến độ và phiên học.
- `nhip-hoc:catalog:v1`: thư viện tùy chỉnh.

File nhập thêm và tiến độ không được gửi lên máy chủ bởi tính năng nhập file. Chúng thuộc cùng trình duyệt và tên miền hiện tại; không tự xuất hiện trên điện thoại, trình duyệt hay tên miền khác. Chế độ riêng tư, xóa dữ liệu website, đổi thiết bị hoặc hết dung lượng có thể làm dữ liệu không còn khả dụng. Khi ghi thất bại, giao diện báo lỗi thay vì giả vờ đã lưu.

Dùng chức năng **Xuất sao lưu** để tải JSON gồm cả thư viện và tiến độ. Khi chuyển máy, mở đúng website trên thiết bị mới rồi **Khôi phục sao lưu**. Kiểm tra file trước khi thay thế dữ liệu hiện tại. Giữ một bản sao lưu trước khi cập nhật nhiều nội dung hoặc xóa dữ liệu trình duyệt. Không công khai file sao lưu có lịch sử học cá nhân.

**Phân biệt dữ liệu phát hành và dữ liệu cá nhân:** các file trong `public/`, bao gồm thư viện câu hỏi đi kèm bản phát hành, được phục vụ cho người có quyền truy cập website. Khi website được đặt công khai, các file đó cũng có thể được tải công khai; đây không phải kho lưu trữ bí mật. File người học tự nhập và tiến độ cục bộ không được ghi ngược vào thư mục này.

## PWA và ngoại tuyến

`manifest.webmanifest` và `sw.js` cung cấp tên, biểu tượng và hỗ trợ ngoại tuyến. Sau lần truy cập có mạng hoàn tất và nội dung được lưu, ứng dụng có thể mở lại các nội dung đã có khi mất mạng. Chức năng cần xác thực của nền tảng hosting hoặc nội dung chưa tải vẫn có thể yêu cầu mạng. Nên kiểm tra bằng cách mở trang, chờ tải xong, tải lại một lần rồi thử chế độ máy bay.

- Trình duyệt hỗ trợ cài PWA: nút thêm vào màn hình chỉ hiện khi trình duyệt thực sự phát sự kiện cài đặt.
- Safari trên iPhone/iPad: hướng dẫn dùng **Chia sẻ → Thêm vào Màn hình chính**; các trình duyệt không hỗ trợ sẽ không có nút cài giả.
- Bản cập nhật: người học chọn tải lại khi có service worker mới; dữ liệu học trong `localStorage` không bị xóa bởi cập nhật cache.
- Cache chỉ nhận tài nguyên cùng tên miền, các file giao diện tĩnh và thư viện JSON. Không can thiệp yêu cầu ghi, đường dẫn xác thực/API hay phản hồi App Router RSC. Cache được giới hạn và phiên bản cũ được dọn khi kích hoạt.

Đổi phiên bản `VERSION` trong `public/sw.js` khi phát hành thay đổi cần thay toàn bộ bộ nhớ đệm. Để bảo đảm cập nhật nhanh, cấu hình hosting không cache lâu `/sw.js` và HTML; các tài nguyên có hash trong `/_next/static/` có thể cache dài.

## Cấu trúc kỹ thuật

```text
src/app/                     Trang, metadata và theme
src/components/              Trải nghiệm học và PWA
src/components/ui/           Component shadcn/ui, Radix và Tailwind
src/lib/types.ts             Hợp đồng dữ liệu phiên bản 1
src/lib/catalog.ts           Kiểm tra, duyệt và hợp nhất thư viện
src/lib/importer.ts          Đọc JSON/CSV, kiểm tra giới hạn file
src/lib/engine.ts            Chấm điểm, phiên học, câu sai, lịch ôn
src/lib/storage.ts           Lưu/đọc cục bộ, sao lưu và repository adapter
public/data/                 Dữ liệu đi kèm bản phát hành
public/manifest.webmanifest  Khai báo PWA
public/sw.js                 Ngoại tuyến và cập nhật có lựa chọn
tests/                       Kiểm tra nghiệp vụ và dữ liệu
```

Không thực thi HTML, công thức hay mã trong file nhập. Văn bản được hiển thị bằng React; bộ đọc dữ liệu kiểm tra kiểu, ID, cấu trúc phân cấp, đáp án và giới hạn dung lượng. Các component đối thoại dùng Radix để xử lý bàn phím, focus và Escape; hiệu ứng tôn trọng lựa chọn giảm chuyển động của hệ điều hành.

## Đường nâng cấp lên tài khoản

`StudyRepository` trong `storage.ts` có các phương thức bất đồng bộ cho tiến độ và thư viện. Có thể bổ sung adapter API mà không thay quy tắc chấm điểm trong `engine.ts`:

1. Thêm đăng nhập và lưu quan hệ `userId → studyState/catalog`; giữ chế độ khách đang có.
2. Chuyển lịch sử trả lời sang bản ghi sự kiện có ID ổn định, thời gian máy chủ và phiên bản thư viện; đặt ràng buộc chống ghi trùng.
3. Khi đăng nhập lần đầu, cho xem bản tóm tắt rồi hợp nhất tiến độ cục bộ với dữ liệu tài khoản. Xử lý xung đột theo từng câu/phiên; không ghi đè toàn bộ thiết bị bằng lần ghi mới nhất một cách im lặng.
4. Bổ sung hàng đợi thay đổi khi ngoại tuyến, đồng bộ khi có mạng và chỉ báo trạng thái; giữ xuất/khôi phục file độc lập.
5. Nếu thêm thư viện dùng chung, tách quyền biên soạn khỏi quyền học, lưu phiên bản câu hỏi và người rà soát. Đổi nguồn dữ liệu sang API có phân quyền khi cần bảo vệ nội dung, thay vì đặt trong `public/`.

Các bước này là thiết kế mở rộng, chưa phải tính năng được triển khai ở bản đầu.

## Bản cập nhật 26/10/2026

- Kiến thức cần nhớ: 20 chương của Vi mô và Nguyên lý kế toán; 60 phần kiến thức có công thức/ví dụ/lỗi dễ nhầm, nguồn đối chiếu ngay trong môn.
- Luyện theo kiến thức: 120 câu tự biên soạn, thêm 2 câu chuyển thể từ tự luận OTHK2024; hỗ trợ các bộ kindconcept nhập thêm.
- Luyện đề: giữ 160 câu kế toán101–104; thêm 925 câu từ bốn tệp đính kèm (800vi mô sưu tầm,45vi mô2024,40vi môK49,40kế toánOTHK16), và trích đoạn2câu từ nguồn K48công khai. Nguồn ngoài có liên kết để đối chiếu bản đầy đủ.
- Tổng ngân hàng hiện tại: 1.209 câu, gồm 126 câu tham khảo không chấm. Điểm được tính trên số câu đủ điều kiện; không tự gán đáp án cho câu chưa xác định.
- Chữ Vừa / Lớn / Rất lớn ở thanh đầu trang, cũng có trong Của bạn. Bản lưu tiến độ cũ tiếp tục dùng được.

Mô tả học phần UEH dùng để đối chiếu phạm vi nền tảng; không xác nhận cấu trúc hay tỷ trọng đề thi hiện tại. Các bản OTHK/khóa trước là nguồn sưu tầm hoặc do người học cung cấp, không tự nhận là đề thi chính thức.

## Bản kiến thức chi tiết 27/10/2026

Kiến thức cần nhớ hiện có 147 đề mục trong 20 chương: Vi mô77, Nguyên lý kế toán70. Mỗi chương có quy trình và ví dụ giải từng bước; các đề mục được phân mức Trọng tâm, Vận dụng, Mở rộng khi phù hợp. Mục lục con đi đến từng đề mục, tìm kiếm hỗ trợ tiếng Việt không dấu và các bảng có thể cuộn ngang trên điện thoại. Thanh đầu trang giữ logo và cỡ chữ khi đọc dài.

Hình người dùng cung cấp được dùng cho logo, favicon và biểu tượng cài web. Giữ nguyên các câu trắc nghiệm, ID chương/câu và các phần kiến thức cũ để không đổi tiến độ.
