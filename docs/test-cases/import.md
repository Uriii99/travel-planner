# Test case — Nhập lịch trình (import)

Phạm vi: hộp thoại Nhập — file `.xlsx/.csv/.docx/.txt/.md/.json` hoặc dán text, wizard theo bước (nguồn → cột → xem trước → áp dụng), gợi ý/định vị địa điểm cho từng dòng, tạo chuyến mới hoặc gộp vào chuyến có sẵn, undo sau import, khôi phục file backup `.json` (chi tiết vòng backup ở trips.md).

Quy tắc hệ thống đọc từ code (dùng làm expected):

- Gộp vào chuyến có sẵn (`existing`) có tùy chọn `extend` nới ngày chuyến cho vừa dòng ngoài khoảng.
- Dòng không có ngày thật mà có "Ngày N" → neo theo ngày bắt đầu: `addDays(startDate, N-1)`.
- `fixYearRollover`: chuỗi ngày không-năm qua năm mới (vd 28/12 → 02/01) tự tăng năm.
- `applyImport` có `undoImport` — import là một thao tác hoàn tác được.
- Mọi dòng cuối cùng phải qua `tripSchema` trước khi vào trip (server sẽ 400 nếu vi phạm).
- File backup `.json` của app được nhận diện riêng → khôi phục trip (không qua preview thường).

| ID | Title | Preconditions | Steps | Expected | Type | Priority | Ref | Automated |
|---|---|---|---|---|---|---|---|---|
| TC-IMP-001 | Import CSV đúng chuẩn tạo chuyến mới | File `dl.csv` có cột ngày/giờ/tên/địa điểm, 5 dòng hợp lệ | 1. Mở Nhập → chọn file 2. Qua các bước xác nhận cột 3. Xem trước 4. Áp dụng tạo chuyến mới | Trip mới xuất hiện với đúng 5 hoạt động đúng ngày/giờ/tên; không dòng nào mất | Positive | P0 | pipeline | src/lib/import/normalize.test.ts |
| TC-IMP-002 | Import Excel .xlsx nhiều sheet — chọn sheet đúng | File xlsx 3 sheet, sheet 2 chứa lịch trình | 1. Nhập file 2. Xem chọn sheet | Hệ thống gợi ý sheet tốt nhất (bestSheet); đổi sheet tay được; dữ liệu đọc đúng sheet chọn | Positive | P1 | describeSheets/bestSheet | src/lib/import/realSheets.test.ts |
| TC-IMP-003 | Dán text thay vì file | — | 1. Mở Nhập → dán đoạn text lịch trình tự do có ngày/giờ/tên 2. Qua wizard | Parse được các dòng hợp lý; dòng không parse được có cảnh báo rõ (RowWarning) chứ không im lặng bỏ | Positive | P1 | paste/text source | src/lib/import/sources.test.ts |
| TC-IMP-004 | File .docx lịch trình Word | File docx bảng lịch trình | 1. Nhập file | Đọc được bảng trong docx; các dòng hiện trong preview | Positive | P1 | sources/docx.ts | src/lib/import/sources.test.ts |
| TC-IMP-005 | File rỗng / không nội dung bảng | File csv 0 byte hoặc txt 1 dòng lung tung | 1. Nhập file | Báo không tìm thấy dữ liệu dạng bảng rõ ràng; stepper ẩn bước cột khi không phải bảng; không crash | Negative | P1 | firstDataRow | src/lib/import/normalize.test.ts |
| TC-IMP-006 | Dòng thiếu cột dữ liệu | CSV có dòng chỉ 2/5 cột | 1. Nhập 2. Xem preview | Dòng thiếu hiện cảnh báo/thông tin thiếu thay vì crash; user chọn bỏ hoặc sửa trước khi áp dụng | Negative | P1 | RowWarning | src/lib/import/normalize.test.ts |
| TC-IMP-007 | Encoding lạ — tiếng Việt không vỡ | File CSV encoding Windows-1258/UTF-8-BOM có chữ "Ăn sáng bún bò Huế" | 1. Nhập file | Ký tự tiếng Việt hiển thị đúng trong preview — không thành mojibake | Negative | P1 | sources encoding | src/lib/import/sources.test.ts |
| TC-IMP-008 | File lớn | File xlsx vài nghìn dòng | 1. Nhập file | Đọc trong thời gian chấp nhận được hoặc có giới hạn rõ; UI không đơ (import chạy worker riêng) | Boundary | P2 | import-worker chunk | No |
| TC-IMP-009 | Dòng "Ngày 2" không ngày thật — neo đúng | Text có mục "Ngày 1", "Ngày 2" không kèm ngày dương; chuyến neo bắt đầu 20/12 | 1. Import với startDate 20/12/2026 | Tính tay: Ngày 1 → 20/12, Ngày 2 → 21/12 (`addDays(start, N-1)`) — hoạt động vào đúng ngày | Logic | P0 | rowDate | src/lib/import/apply.test.ts |
| TC-IMP-010 | Qua năm mới — fixYearRollover | Dữ liệu 28/12, 30/12, 02/01 (không năm) | 1. Import | Tính tay: 28/12/2026 → 30/12/2026 → **02/01/2027** (năm tự tăng sau rollover) — không thành 02/01/2026 đứng trước 30/12 | Logic | P0 | fixYearRollover | src/lib/import/apply.test.ts |
| TC-IMP-011 | Gộp vào chuyến có sẵn — không mất dữ liệu cũ | Trip đang có 3 hoạt động | 1. Import file có 2 hoạt động chọn "gộp vào chuyến hiện tại" | 3 hoạt động cũ nguyên vẹn + 2 mới thêm vào đúng ngày; không ghi đè | Positive | P0 | ImportTarget existing | src/lib/import/apply.test.ts |
| TC-IMP-012 | Gộp có extend — nới ngày chuyến | Trip 20–22/12; file có hoạt động ngày 24/12 | 1. Import chọn extend | endDate chuyến nới tới 24/12, hoạt động nằm ngày mới; nếu KHÔNG extend: dòng ngoài khoảng được xử lý theo thiết kế (cảnh báo/bỏ — kiểm chứng hành vi) | Logic | P1 | inferRange/extend | src/lib/import/apply.test.ts |
| TC-IMP-013 | Undo sau import | Vừa import xong 5 hoạt động | 1. Bấm Hoàn tác (toast sau import) | Toàn bộ 5 hoạt động của đợt import rút lại — trip về trạng thái trước import; không chừa sót | Logic | P0 | undoImport | src/lib/import/apply.test.ts |
| TC-IMP-014 | Import trùng lặp — cùng file import 2 lần | — | 1. Import file X 2. Import lại file X | Lần 2 tạo trùng — kiểm chứng hành vi: hoặc có cảnh báo/dedupe hoặc user tự quyết; ghi nhận hành vi thực tế, nếu nhân đôi âm thầm cần file bug | Logic | P1 | yêu cầu nghiệp vụ | No |
| TC-IMP-015 | Preview hiển thị đúng trước khi áp dụng | File 5 dòng | 1. Đến bước xem trước 2. So với file gốc | Preview hiện đủ 5 dòng đúng ngày/giờ/tên/tiền; dòng có link địa điểm hiện trạng thái resolve | Positive | P0 | PreviewTable | src/features/import/PreviewTable.test.tsx |
| TC-IMP-016 | Ô link Google Maps trong preview — resolve | Dòng có link maps.app.goo.gl | 1. Xem ô link trong preview | Link được resolve qua /geo/resolve; hiện địa điểm/tọa độ hoặc trạng thái không lấy được — không spinner vô hạn (timeout ~10s phía client) | Positive | P1 | linkCell | src/features/import/linkCell.test.tsx |
| TC-IMP-017 | Áp dụng với dòng chưa resolve xong địa điểm | Preview có dòng đang loading địa điểm | 1. Bấm áp dụng ngay | Hoạt động vẫn được tạo (địa điểm đến sau hoặc không có) — không chặn cả đợt import vì một ô chậm | Negative | P1 | linkCell | src/features/import/linkCell.test.tsx |
| TC-IMP-018 | File .json backup — đi đường khôi phục riêng | File json xuất từ app | 1. Nhập qua hộp thoại Nhập | Được nhận diện là backup → khôi phục trip trực tiếp, KHÔNG parse như bảng lịch trình | Positive | P0 | importTripJson path | src/lib/import/sources.test.ts |
| TC-IMP-019 | File đuôi đúng nhưng nội dung hỏng | File `.xlsx` thật ra là text thường | 1. Nhập file | Báo không đọc được rõ ràng; app không crash; dialog còn dùng tiếp được | Negative | P1 | sources error | No |
| TC-IMP-020 | Đuôi file không hỗ trợ | File `.pdf`, `.png` | 1. Chọn file | Bộ chọn file lọc đúng accept extensions; nếu ép chọn: báo không hỗ trợ rõ | Negative | P2 | ACCEPTED_EXTENSIONS | No |
| TC-IMP-021 | Giá tiền trong dữ liệu import | CSV có cột tiền `1tr5`, `500k` | 1. Import | Chi phí dự kiến parse đúng theo parseVnd — tính tay tổng plannedCost sau import và đối chiếu báo cáo | Logic | P1 | payment.ts | src/lib/import/normalize.test.ts |
| TC-IMP-022 | Hoạt động import vào đúng thứ tự trong ngày | File có giờ 09:00 rồi 08:00 cùng ngày | 1. Import 2. Xem timeline | Thứ tự trong ngày theo insertionIndex (giờ) — 08:00 trước 09:00, không theo thứ tự file mù quáng | Logic | P1 | insertionIndex | src/lib/import/apply.test.ts |
| TC-IMP-023 | Chuyến mới từ import vượt 60 ngày — chặn | File có ngày trải 70 ngày | 1. Import tạo chuyến mới | Bị chặn/cảnh báo theo MAX_TRIP_DAYS — không tạo chuyến vỡ rule app | Boundary | P1 | validateTripInput in apply | src/lib/import/apply.test.ts |
| TC-IMP-024 | Trần hoạt động — import vượt 200/ngày | File có 210 hoạt động cùng ngày | 1. Import | Không vượt trần schema — chặn hoặc cảnh báo rõ phần dư; server không bao giờ nhận payload vi phạm | Boundary | P1 | LIMITS in apply | src/lib/import/apply.test.ts |
| TC-IMP-025 | Stepper — quay lại bước trước giữ dữ liệu | Đang ở bước xem trước | 1. Bấm lại "Bước 1: Nguồn (xong)" 2. Chọn file khác 3. Đi tiếp | Quay lại được không mất trạng thái bất thường; file mới thay thế nhất quán; các bước đã xong hiện ✓ và bấm được | Positive | P2 | ImportSteps | src/features/import/ui4.test.tsx |
| TC-IMP-026 | Ghi nhớ mapping cột lần sau | Đã import file cột kiểu X một lần | 1. Import file cùng cấu trúc lần 2 | Mapping cột được đề xuất sẵn theo trí nhớ (memory) — ít thao tác hơn lần đầu | Positive | P2 | import/memory | src/lib/import/memory.test.ts |
| TC-IMP-027 | Danh mục/hình thức suy từ text | Dòng có chữ "ăn trưa", "taxi" | 1. Import | Hoạt động được gán loại hợp lý (food/move…) theo từ khóa — kiểm chứng mapping category/payment của pipeline | Logic | P2 | category.ts/payment.ts | src/lib/import/normalize.test.ts |

Ghi chú thực thi: nguồn file mẫu nên dựng sẵn trong `docs/test-cases/fixtures/` khi thực thi (session này chưa tạo — ghi trong kế hoạch chạy). TC-IMP-014/012 là case kiểm chứng hành vi: hành vi đúng cần đối chiếu spec, nếu thấy mất/mất oan dữ liệu thì file bug.
