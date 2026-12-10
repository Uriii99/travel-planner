# Test case — Chuẩn bị / hành lý (checklist)

Phạm vi: tab Chuẩn bị — thêm/tick/xóa món đồ, nhóm, ghi chú món, mẫu dùng lại (template): lưu/áp dụng/xóa, đồng bộ template theo tài khoản.

Quy tắc hệ thống đọc từ code (dùng làm expected):

- Item: `text` bắt buộc ≤ 500; `group` ≤ 200 (tuỳ chọn); `note` ≤ 500 (tuỳ chọn); `checked` boolean. Trần 1000 món/chuyến.
- Danh tính trùng = **text + group** — cùng tên ở nhóm khác nhau KHÔNG phải trùng ("Kem chống nắng" của Bố và của Con là 2 món).
- Thêm trùng (cùng text+group) → dialog xác nhận chống double-tap.
- Áp dụng mẫu (`applyChecklistTemplate`): **bỏ qua món đã có** (theo key), thêm món mới ở trạng thái chưa tick, không vượt trần — merge, không ghi đè.
- Lưu thành mẫu (`checklistToTemplateItems`): khử trùng theo key, mang theo group + note, KHÔNG mang trạng thái checked.
- Template là dữ liệu **theo tài khoản** (endpoint riêng), tối đa 50 mẫu/user; hiện ở mọi chuyến của tài khoản đó.

| ID | Title | Preconditions | Steps | Expected | Type | Priority | Ref | Automated | Last run |
|---|---|---|---|---|---|---|---|---|---|
| TC-CHK-001 | Thêm món đồ mới | Trip có tab Chuẩn bị | 1. Nhập `Dù` vào ô thêm nhanh 2. Enter/bấm thêm | Món "Dù" hiện trong danh sách chưa tick | Positive | P0 | ChecklistView | No | — |
| TC-CHK-002 | Tick/xác nhận món — trạng thái rõ | Có món "Dù" chưa tick | 1. Tick vào món | Món chuyển trạng thái đã tick với hiển thị phân biệt (gạch ngang + tick — không chỉ đổi màu); tick lại bỏ chọn | Positive | P0 | — | No | — |
| TC-CHK-003 | Thêm trùng tên cùng nhóm — dialog hỏi | Đã có "Nón" (không nhóm) | 1. Thêm lại `Nón` | Dialog xác nhận trùng hiện; Hủy → không thêm; đồng ý → thêm món thứ hai | Positive | P1 | useDuplicateConfirm | src/features/expenses/ui3.test.tsx | — |
| TC-CHK-004 | Cùng tên khác nhóm — KHÔNG hỏi trùng | Có "Kem chống nắng" nhóm "Bố" | 1. Thêm "Kem chống nắng" nhóm "Con" | Thêm thẳng không dialog — khác nhóm là khác món | Logic | P1 | itemKey text+group | src/features/expenses/ui3.test.tsx | — |
| TC-CHK-005 | Ghi chú món đồ — hiển thị nhỏ dưới tên | — | 1. Bấm nút ghi chú trên dòng "Dù" 2. Nhập `loại gấp nhỏ` 3. Enter | Note hiện chữ nhỏ ngay dưới tên món; tick món thì note KHÔNG bị gạch ngang (metadata vẫn đọc được); sửa note rỗng = gỡ note | Positive | P1 | ChecklistView note | src/features/expenses/ui3.test.tsx | — |
| TC-CHK-006 | Nhập note khi tạo qua speed dial | — | 1. "+ Chuẩn bị" 2. Tên `Thuốc say xe`, note `uống trước 30 phút` 3. Lưu | Món hiện kèm note ngay từ đầu | Positive | P1 | ChecklistItemDialog | src/features/expenses/ui3.test.tsx | — |
| TC-CHK-007 | Xóa món | Có món | 1. Xóa món | Món biến mất (theo pattern undo nếu có — xác nhận hành vi thực tế) | Positive | P1 | — | No | — |
| TC-CHK-008 | Nhóm — gom hiển thị theo nhóm | Món có nhóm "Đồ điện tử" (2 món), không nhóm (1 món) | 1. Xem tab | Các món cùng nhóm nằm chung một cụm có tên nhóm; món không nhóm ở cụm riêng | Positive | P1 | ChecklistView groups | No | — |
| TC-CHK-009 | Lưu thành mẫu | Checklist có 5 món (2 đã tick, có note+group) | 1. Bấm lưu thành mẫu, đặt tên `Đi biển` 2. Xác nhận | Template "Đi biển" được tạo với đủ 5 món kèm group+note; KHÔNG mang trạng thái tick | Positive | P0 | checklistToTemplateItems | src/store/templates.test.ts | — |
| TC-CHK-010 | Áp dụng mẫu vào chuyến — merge không ghi đè | Trip có sẵn "Dù" đã tick; template "Đi biển" có "Dù" + "Kính bơi" | 1. Áp dụng "Đi biển" | "Dù" hiện hữu giữ nguyên trạng thái tick (không bị reset); chỉ "Kính bơi" được thêm, ở trạng thái chưa tick; không có 2 món "Dù" trùng | Logic | P0 | applyChecklistTemplate skip | src/store/templates.test.ts | — |
| TC-CHK-011 | Áp dụng mẫu hai lần — không nhân đôi | Như trên | 1. Áp dụng "Đi biển" lần 2 ngay sau | Lần 2 không thêm món nào (tất cả đã có) — idempotent | Logic | P1 | applyChecklistTemplate | src/store/templates.test.ts | — |
| TC-CHK-012 | Mẫu hiện ở chuyến khác cùng tài khoản | Template "Đi biển" đã lưu; tạo trip mới | 1. Mở tab Chuẩn bị của trip mới 2. Xem danh sách mẫu | "Đi biển" xuất hiện áp dụng được — template theo tài khoản, không gắn một chuyến | Positive | P0 | per-user templates | src/store/templates.test.ts | — |
| TC-CHK-013 | Mẫu KHÔNG lộ sang tài khoản khác | Tài khoản A có mẫu; đăng nhập B | 1. Mở Chuẩn bị ở tài khoản B | Không thấy mẫu của A — và `GET /api/checklist-templates` của B không chứa id mẫu A | Security | P0 | worker user scoping | worker/index.test.ts | — |
| TC-CHK-014 | Xóa mẫu | Có mẫu "Đi biển" | 1. Xóa mẫu 2. Kiểm chuyến đã áp dụng trước đó | Mẫu biến khỏi danh sách mẫu; các món đã áp dụng vào chuyến KHÔNG bị ảnh hưởng (đã copy vào trip) | Logic | P1 | data relation | No | — |
| TC-CHK-015 | Tối đa 50 mẫu/tài khoản | Tài khoản có 50 mẫu (seed) | 1. Thử lưu mẫu 51 | Bị chặn (409 "Too many templates" từ server); UI báo rõ thay vì lỗi âm thầm | Boundary | P2 | MAX_TEMPLATES_PER_USER=50 | worker/index.test.ts | — |
| TC-CHK-016 | Tối đa 1000 món/chuyến | Trip có 1000 món (seed) | 1. Thêm món 1001 — cả thêm tay lẫn áp dụng mẫu | Cả hai đường đều chặn; áp dụng mẫu dừng ở trần không vượt quá | Boundary | P2 | LIMITS.checklist=1000 | src/store/caps.test.ts | — |
| TC-CHK-017 | Tên món 500/501 ký tự | — | 1. Nhập tên 500 ký tự | Lưu được; input chặn vượt quá | Boundary | P2 | schema text max 500 | No | — |
| TC-CHK-018 | Note mẫu được mang theo vòng đời | Món có note `loại gấp nhỏ` | 1. Lưu thành mẫu 2. Áp dụng mẫu vào trip khác | Món trong trip mới có đúng note — note đi qua vòng lưu/áp dụng không mất | Logic | P1 | templateSchema note | src/features/expenses/ui3.test.tsx | — |
| TC-CHK-019 | Mẫu hỏng trên server không làm chết danh sách | (Kỹ thuật) một row template trong D1 có data JSON hỏng | 1. `GET /api/checklist-templates` | API trả 200 với các mẫu còn lại, bỏ qua row hỏng — không 500 cả list | Negative | P1 | worker corrupt row skip | worker/index.test.ts | — |
| TC-CHK-020 | Tiến độ checklist trên màn Hôm nay | 4 món, 2 đã tick | 1. Mở tab Hôm nay | Hiển thị tiến độ đúng 2/4 — số đếm khớp thực tế | Logic | P2 | TodayView | No | — |
| TC-CHK-021 | XSS trong tên món/ghi chú | — | 1. Tên `<img src=x onerror=alert(1)>` 2. Xem danh sách | Text thuần; không thực thi | Security | P1 | React escaping | No | — |
| TC-CHK-022 | Món trống tên — không thêm | — | 1. Nhập `   ` (toàn space) | Không thêm — validate text min 1 sau trim | Negative | P1 | schema min 1 | No | — |

Ghi chú thực thi: TC-CHK-019 cần quyền chỉnh D1 trực tiếp (wrangler d1 execute) — đánh dấu là case kỹ thuật, có thể để unit test cover thay vì chạy tay.
