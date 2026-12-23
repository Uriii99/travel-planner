# Test case — Màn Hôm nay (today)

Phạm vi: tab Hôm nay — thẻ "Tiếp theo", danh sách còn lại/đã xong theo giờ, tiến độ ngày, trạng thái done/skipped, dời ngày, dòng đặt chỗ, dải đặt chỗ sắp tới, chi tiêu hôm nay.

Quy tắc hệ thống đọc từ code (dùng làm expected — mọi giờ đều giờ Việt Nam):

- `todayOrder`: hoạt động có giờ xếp theo giờ bắt đầu (hòa → theo thứ tự trong ngày); không giờ xếp SAU cùng theo thứ tự gốc.
- `endMinutesOf`: không endTime → mặc định 60 phút; endTime ≤ startTime → cộng 1440 (hoạt động qua nửa đêm).
- `pickNext` theo thứ tự ưu tiên: **now** (đang trong khung start–end) → **next** (timed sắp tới, có countdown `minutesUntil`) → **anytime** (planned không giờ) → **late** (quá end nhưng chưa tick); hết planned → null.
- `formatCountdown`: `<60` → "còn X phút"; có giờ lẻ → "còn H giờ M phút". `formatLate` tương tự với "Trễ …".
- Đặt chỗ trên Hôm nay: xếp theo giờ trong danh sách nhưng **không tick được, không tính tiến độ, không bao giờ thành "Tiếp theo", không xuống "Đã xong"**.
- Dải đặt chỗ sắp tới không kéo theo booking ngày sau khi chuyến kết thúc (review 1.6).

| ID | Title | Preconditions | Steps | Expected | Type | Priority | Ref | Automated | Last run |
|---|---|---|---|---|---|---|---|---|---|
| TC-TOD-001 | "Tiếp theo" đúng loại next + countdown | Hôm nay 10:00; hoạt động "A" 14:00 planned | 1. Mở Hôm nay | Thẻ Tiếp theo là "A" kind next, hiển thị "còn 4 giờ" (240 phút → đúng formatCountdown) — tính tay trước | Logic | P0 | pickNext/formatCountdown | src/lib/todayLogic.test.ts | — |
| TC-TOD-002 | Đang trong khung giờ — kind now | Hôm nay 10:30; "A" 10:00–11:00 planned | 1. Mở Hôm nay | "A" là Tiếp theo kind now (đang diễn ra) — không phải next, không countdown | Logic | P0 | currentIndex | src/lib/todayLogic.test.ts | — |
| TC-TOD-003 | Không endTime — mặc định 60 phút | Hôm nay 10:45; "A" chỉ startTime 10:00 | 1. Xem | "A" vẫn kind now (10:00+60=11:00 chưa qua); đến 11:01 thì không còn now | Boundary | P1 | endMinutesOf +60 | src/lib/todayLogic.test.ts | — |
| TC-TOD-004 | Hoạt động qua nửa đêm | "A" 23:00–01:00 trong danh sách NGÀY N; xem lúc 23:30 cùng ngày N | 1. Mở Hôm nay ở 23:30 ngày N | 23:30 ngày N: "A" là kind now (endMinutesOf cộng 1440 nên 23:30 nằm trong khung 23:00–01:00). 2. Mở Hôm nay lúc 00:30 ngày N+1: danh sách là của ngày N+1 nên "A" KHÔNG hiện là kind now (thiết kế theo từng ngày, todayLogic.ts) | Logic | P0 | endMinutesOf wrap; QA report 2026-12-10 | src/lib/todayLogic.test.ts | — |
| TC-TOD-005 | Trễ — kind late + "Trễ X" | Hôm nay 15:00; "A" 10:00–11:00 vẫn planned | 1. Mở Hôm nay | "A" rơi kind late khi không còn lựa chọn tốt hơn, hiển thị "Trễ 4 giờ" (240 phút, formatLate) | Logic | P1 | lateMinutes/formatLate | src/lib/todayLogic.test.ts | — |
| TC-TOD-006 | Không giờ — kind anytime | Chỉ còn hoạt động planned không giờ | 1. Mở Hôm nay | Thẻ Tiếp theo kind anytime — không có countdown, không "trễ" | Logic | P1 | pickNext anytime | src/lib/todayLogic.test.ts | — |
| TC-TOD-007 | Hết planned — không còn Tiếp theo | Tất cả hoạt động done/skipped | 1. Mở Hôm nay | Không có thẻ Tiếp theo (null); tiến độ đầy; không crash | Boundary | P1 | pickNext null | src/lib/todayLogic.test.ts | — |
| TC-TOD-008 | Thứ tự danh sách — có giờ trước, không giờ sau | Hoạt động: X(09:00), Y(08:00), Z(không giờ) | 1. Xem thứ tự | Y(08:00) → X(09:00) → Z — không giờ xuống cuối, không lẫn theo thứ tự tạo | Logic | P0 | todayOrder | src/lib/todayLogic.test.ts | — |
| TC-TOD-009 | Tiến độ ngày — đếm đúng | 5 hoạt động: 2 done, 1 skipped, 2 planned | 1. Xem tiến độ | Hiển thị đúng số đã xong/tổng theo thiết kế (tính tay: done=2; skipped không phải planned) — đối chiếu thanh tiến độ và con số | Logic | P0 | activitySummary | src/lib/todayLogic.test.ts | — |
| TC-TOD-010 | Booking không tính tiến độ, không thành Tiếp theo | Hôm nay chỉ có booking bay 08:00 + 1 hoạt động planned không giờ | 1. Mở Hôm nay | Dòng booking hiện đúng vị trí theo giờ nhưng: không có tick, Tiếp theo là hoạt động (không phải booking), tiến độ chỉ tính hoạt động | Logic | P0 | TodayView comment | src/features/today/ui2.test.tsx | — |
| TC-TOD-011 | Tick done — chuyển xuống "Đã xong" | "A" planned | 1. Tick done "A" | "A" rời danh sách còn lại xuống nhóm Đã xong; Tiếp theo chuyển sang mục kế; toast có Hoàn tác | Positive | P0 | — | src/features/today/ui2.test.tsx | — |
| TC-TOD-012 | Tick mục muộn khi mục sớm chưa xong — hỏi dồn | X(08:00 planned), Y(10:00 planned) | 1. Tick Y done trước | Hệ thống hỏi xử lý X (cùng ngày, sớm hơn) — một chạm thêm rõ ràng, không âm thầm đánh dấu hàng loạt | Logic | P0 | settle flow | src/features/today/ui2.test.tsx | — |
| TC-TOD-013 | Hoàn tác tick — chỉ hoàn cái chưa bị đổi tiếp | — | 1. Tick done A+B qua settle 2. Đổi tay B thành skipped 3. Hoàn tác batch | A về planned; B giữ skipped (undo không ghi đè thay đổi mới hơn) | Logic | P1 | undo guard | src/features/today/ui2.test.tsx | — |
| TC-TOD-014 | Dời hoạt động sang ngày khác | Hôm nay có "A" | 1. Dropdown "Dời sang ngày khác" → chọn ngày mai | "A" biến khỏi hôm nay, xuất hiện ngày mai trong Lịch trình | Positive | P1 | moveActivityToDay | src/store/todayOps.test.ts | — |
| TC-TOD-015 | Dropdown dời ngày — số thứ tự ngày đúng | Trip nhiều ngày, hôm nay giữa chuyến (ngày đầu đã qua) | 1. Mở dropdown | Option đánh "Ngày" theo số thật của chuyến — không đánh lại từ 1 sau khi lọc ngày đã qua | Regression | P0 | issue #19 | No | — |
| TC-TOD-016 | Ghi chi nhanh từ Hôm nay gắn hoạt động | Hoạt động "A" có trong hôm nay | 1. Nút ghi chi trên thẻ "A" 2. Ghi 50k | Expense tạo ra có activityId của "A"; hiện trong Chi tiêu đúng ngày hôm nay | Positive | P1 | activityId link | src/store/todayOps.test.ts | — |
| TC-TOD-017 | Ngày không có dữ liệu — trạng thái trống | Hôm nay không hoạt động/booking | 1. Mở Hôm nay | Hiện "Không có dữ liệu ngày hôm nay." thay vì trắng/crash | Boundary | P2 | TodayView | No | — |
| TC-TOD-018 | Ngoài khoảng chuyến — hôm nay không thuộc ngày nào | Trip đã kết thúc/chưa bắt đầu | 1. Mở tab Hôm nay | Hành vi có chủ đích (hiện ngày gần nhất hoặc trạng thái phù hợp) — kiểm chứng không crash, không hiện nhầm ngày | Negative | P1 | tripPhase | src/lib/tripPhase.test.ts | — |
| TC-TOD-019 | Dải đặt chỗ sắp tới — không gồm booking sau kết thúc chuyến | Trip 07–11/12; booking 15/12 | 1. Mở Hôm nay ngày trong chuyến | Booking 15/12 KHÔNG xuất hiện trong dải sắp tới của Hôm nay (review 1.6) — nó thuộc "Ngoài kế hoạch" bên Lịch trình | Regression | P1 | TodayView review 1.6 | No | — |
| TC-TOD-020 | Tổng chi hôm nay trên Hôm nay | Hôm nay chi 50k + 100k; hôm qua chi 200k | 1. Xem con số chi tiêu hôm nay | Hiển thị đúng 150.000đ (chỉ ngày hôm nay — expensesOn lọc theo date, tính tay trước) | Logic | P1 | expensesOn/sumExpenses | src/lib/todayLogic.test.ts | — |
| TC-TOD-021 | Countdown đổi theo thời gian thực | "A" 60 phút nữa tới | 1. Xem countdown, đợi 2 phút | Hiển thị cập nhật theo phút ("còn 58 phút") — không đứng im con số lúc mở tab | Positive | P2 | — | No | — |
| TC-TOD-022 | Múi giờ — mọi logic theo giờ Việt Nam | Đổi timezone máy sang UTC+0 | 1. 07:00 VN (00:00 UTC) mở Hôm nay | "Hôm nay" và now-minutes tính theo giờ Việt Nam (vietnamMinutes) — ngày không bị lệch khi máy ở múi giờ khác | Logic | P1 | vietnamMinutes | src/lib/todayLogic.test.ts | — |
| TC-TOD-023 | 29/2 năm nhuận trong chuyến | Trip 28/02–01/03/2028 (nhuận) | 1. Xem các ngày chuyến + Hôm nay ngày 29/02 | Ngày 29/02 tồn tại và xử lý bình thường; chuyến qua tháng không vỡ | Boundary | P1 | dates utils | src/lib/dates.test.ts | — |

Ghi chú thực thi: các case phụ thuộc "bây giờ" (TC-TOD-001…007, 021) nên seed giờ hoạt động theo giờ hiện tại của máy chạy test (tính offset động) thay vì giờ cứng.
