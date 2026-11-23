# Dữ liệu luyện tập

Câu hỏi nằm trong `public/data/catalog.json`, độc lập với mã giao diện. Dùng mục **Dữ liệu** trong ứng dụng để nhập file JSON hoặc CSV, tải file mẫu và xuất bản sao JSON. Mỗi file tối đa **8 MB**, tối đa **50.000 câu hỏi**. Dùng mã hóa **UTF-8** để giữ tiếng Việt.

## Nhập thêm hoặc cập nhật

Ứng dụng ghép dữ liệu theo **ID ổn định**. Dùng lại ID của môn, chương, bộ đề và câu hỏi để cập nhật đúng mục; dùng ID mới để thêm mục. Các câu và bộ đề khác được giữ lại. Giữ nguyên ID câu khi sửa đề để tiến độ vẫn gắn với câu đó. ID chỉ dùng chữ không dấu, số và các dấu `- _ . :`; không đưa ngày sửa vào ID.

Một file được kiểm tra toàn bộ trước khi ghép. Mỗi câu cần ít nhất hai phương án, đáp án phải thuộc phương án hiện có, mỗi câu bắt buộc có giải thích. Không chấp nhận ID câu hoặc ID bộ đề trùng trong toàn bộ file (kể cả khác môn/chương), đáp án lặp, số câu trùng trong một bộ đề hoặc dữ liệu có khóa đối tượng không an toàn. File chỉ chứa dữ liệu; không chạy công thức hoặc mã lập trình.

## JSON có phân cấp

File mẫu `public/data/example-import.json` thêm một chương và một bộ bài tập vào môn Nguyên lý kế toán. Cấu trúc:

```text
Catalog (schemaVersion: 1, id, title, updatedAt)
└── subjects[] (id, title, description?, color?, icon?)
    └── chapters[] (id, title, description?)
        └── sets[] (id, title, description?, kind?, sourceUrl?, timeLimitMinutes, questions[])
            └── Question
```

Mỗi câu hỏi:

```json
{
  "id": "mon-chuong-de-q01",
  "number": 1,
  "prompt": "Nội dung câu hỏi",
  "options": [{"id": "A", "text": "Phương án A"}, {"id": "B", "text": "Phương án B"}],
  "correctAnswers": ["A"],
  "sourceAnswers": ["B"],
  "explanation": "Giải thích vì sao phương án A đúng.",
  "note": "Key gốc B đã được rà soát lại.",
  "tags": ["Tổng quan"],
  "status": "corrected",
  "sourcePage": 2
}
```

- `correctAnswers`: mảng ID đáp án được dùng khi chấm, hỗ trợ nhiều đáp án. Cho phép `[]` riêng khi `status: "ambiguous"`, để không gán đáp án phỏng đoán.
- `sourceAnswers`: tùy chọn, mảng đáp án gốc để đối chiếu; không dùng chấm điểm.
- `status`: `verified` (có đáp án dùng chấm; xem mô tả nguồn để biết là key tài liệu hay lời giải tự biên soạn), `corrected` (đã sửa key), hoặc `ambiguous` (cần thảo luận, không chấm trong thi thử). Nếu bỏ qua, mặc định là `verified`.
- `tags`: nhãn giúp ôn theo chủ đề, có thể bỏ qua để nhận mảng rỗng.
- `note`, `sourcePage`: tùy chọn. `number` và `sourcePage` là số nguyên dương.
- `updatedAt`: chuỗi ngày theo ISO 8601, ví dụ `2026-10-24T10:00:00.000Z`.
- `timeLimitMinutes`: số phút từ 1 đến 600, mặc định 45.

## CSV dễ soạn bằng Excel hoặc Google Sheets

Tải mẫu `public/data/example-import.csv`, chỉnh nội dung rồi lưu CSV UTF-8. Mỗi hàng là một câu hỏi. Tên cột phân biệt chữ hoa/thường.

| Cột | Nội dung |
| --- | --- |
| `subjectId`, `subject` | ID và tên môn; mặc định `mon-hoc-moi`, “Môn học mới”. |
| `chapterId`, `chapter` | ID và tên chương; mặc định chương tổng hợp thuộc môn. |
| `setId`, `set` | ID và tên bộ đề; mặc định một bộ đề thuộc chương. |
| `questionId`, `number` | ID và số thứ tự; nếu bỏ qua, tự sinh từ bộ đề và thứ tự dòng. Nên cung cấp ID khi cập nhật. |
| `prompt` | **Bắt buộc.** Nội dung câu hỏi. |
| `A`, `B` | **Bắt buộc.** Nội dung hai phương án đầu. |
| `C`, `D` | Hai phương án bổ sung, có thể để trống. |
| `correctAnswers` | **Bắt buộc.** Ví dụ `A`; nhiều đáp án ghi `A|C` hoặc `"A,C"`. |
| `sourceAnswers` | Đáp án gốc, tùy chọn; cùng định dạng với `correctAnswers`. |
| `explanation` | **Bắt buộc.** Lời giải đầy đủ. |
| `note` | Ghi chú nguồn hoặc sự mơ hồ. |
| `status` | `verified`, `corrected`, `ambiguous`; mặc định `verified`. |
| `tags` | Nhiều nhãn phân cách bằng `|` hoặc `;`. |
| `timeLimitMinutes` | Thời gian thi của bộ đề, mặc định 45. Các dòng trong cùng bộ đề phải thống nhất. |

Đặt ô chứa dấu phẩy hoặc xuống dòng trong dấu nháy kép. Dấu nháy kép bên trong ô được viết hai lần: `"Đáp án ""A"" đúng."`. Excel/Sheets thường tự xử lý các dấu này khi xuất CSV.

## Bộ đề kế toán ban đầu

Thư viện gồm đề **101, 102, 103, 104**, mỗi đề 40 câu, tổng **160 câu**, giữ toàn bộ nội dung, đáp án gốc, lời giải, ghi chú và số trang **2–40** từ bộ tài liệu đã số hóa. ID catalog là `accounting-2023`, môn `nguyen-ly-ke-toan`, chương `tong-on`, bộ đề `nlkt-101` đến `nlkt-104`. Ví dụ ID câu đầu: `nlkt-101-q01`.

**16 câu có vấn đề về cách diễn đạt hoặc đáp án duy nhất** được gắn `ambiguous`: 101/12, 13, 19, 30; 103/5, 20, 22, 25, 27, 33, 35; 104/20, 27, 28, 36, 38. Các câu này vẫn xuất hiện trong luyện tập để đọc phân tích, nhưng được loại khỏi chấm điểm thi thử. Bản rà soát là tài liệu hỗ trợ học; đối chiếu giảng viên khi cần xác nhận key chính thức.

## Nâng cấp đồng bộ tài khoản

Schema phiên bản 1 tách ngân hàng đề khỏi tiến độ học. Khi thêm tài khoản, giữ nguyên `Question.id` và chuyển lưu trữ sang một adapter từ xa; định danh tiến độ bằng `(userId, questionId)`. Có thể lưu một phiên bản câu hỏi trên máy chủ, bổ sung `revision` và `updatedAt` khi cần quản lý lịch sử. Xuất JSON hiện tại giúp sao lưu ngân hàng đề trước khi đồng bộ; tiến độ được sao lưu riêng trong ứng dụng.

## Học liệu và hình gốc

`public/data/knowledge.json` chứa kiến thức theo môn/chương: mục tiêu, phần giải thích, công thức, ví dụ, lỗi hay nhầm, nguồn và câu hỏi tự biên soạn. `src/lib/knowledge.ts` chuyển câu hỏi thành các bộ `kind: "concept"`. Mục Luyện đề chỉ nhận bộ không có kind hoặc `kind: "exam"`. Các câu tự biên soạn vẫn dùng cùng cơ chế tiến độ, câu sai và sao lưu.

Câu hỏi có thể thêm `image: "/resources/duong-dan-anh.jpg"`; bộ đề có thể thêm `sourceUrl: "/resources/tai-lieu.pdf"`. Chỉ cho phép đường dẫn cục bộ trong resources, không có `..`, không tải ảnh từ nguồn ngoài khi nhập file. Tệp hình/PDF phải được thêm vào mã nguồn rồi xuất bản; chức năng nhập JSON/CSV trên máy không tự upload tệp đính kèm.

Bản cập nhật giữ ID và định dạng lưu cũ. Cỡ chữ được lưu riêng trong `nhip-hoc:reading-size:v1`, độc lập với điểm và không nằm trong bản sao lưu tiến độ. Nguồn web/đề sưu tầm được gắn nhãn, không được tự nhận là đề thi chính thức UEH.

### Đề mục kiến thức chi tiết

Mỗi section trong knowledge.json có thể thêm `importance` (core/application/extension), `points` (ý chính), `steps` (quy trình), `comparison` (headers/rows của bảng), `exampleSteps` (lời giải từng bước) và `takeaway` (điểm chốt). `body` có thể ngắt đoạn bằng hai ký tự xuống dòng. Giữ section.id cũ khi mở rộng nội dung. Giao diện đọc từng chương mặc định và có mục lục con, lọc mức độ, tìm không dấu. Các câu hỏi vẫn là trường questions riêng của chapter, không nhúng vào mã giao diện.
