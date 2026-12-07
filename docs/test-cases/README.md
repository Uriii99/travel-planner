# Bộ test case QA — Sổ Tay Kế Hoạch

Tài liệu test tay cho toàn bộ tính năng, viết từ code thật tại commit:

```
6199192929ddea5c534092d89e0ebd8fae58c49d — chore: rename Worker to app (#62) — 2026-12-07
```

## Cách dùng

- Mỗi module một file `*.md`; mỗi case một dòng bảng: ID · Title · Preconditions · Steps · Expected · Type · Priority · Ref · Automated.
- **Steps** ghi giá trị input cụ thể để chạy lại y hệt; **Expected** kiểm chứng được — các case tính tiền/ngày đã TÍNH TAY sẵn kết quả trong chính case (không lấy con số app hiển thị làm expected).
- **Priority**: P0 = core (hỏng = app vô dụng) · P1 = quan trọng · P2 = edge case.
- **Type**: Positive / Negative / Boundary / Regression / Security / Logic.
- **Automated**: đã có test tự động cover (đối chiếu thật với `src/**/*.test.*` và `e2e/`) — case vẫn nằm trong bộ tay vì automated test không thay thế kiểm chứng end-to-end trên thiết bị thật; `No` = chưa có gì cover.
- Case **Regression** gắn Ref là issue GitHub đã đóng — bug từng xảy ra là nơi dễ hỏng lại nhất.

## Coverage matrix

| Module | File | Số case | P0 | P1 | P2 | Đã automated (một phần) |
|---|---|---|---|---|---|---|
| Xác thực & tài khoản | [auth.md](auth.md) | 35 | 14 | 15 | 6 | 8 |
| Chuyến & vòng đời | [trips.md](trips.md) | 30 | 7 | 17 | 6 | 13 |
| Lịch trình | [itinerary.md](itinerary.md) | 36 | 14 | 15 | 7 | 15 |
| Chi tiêu & báo cáo | [expenses.md](expenses.md) | 32 | 14 | 11 | 7 | 20 |
| Đặt chỗ | [bookings.md](bookings.md) | 25 | 5 | 14 | 6 | 12 |
| Chuẩn bị | [checklist.md](checklist.md) | 22 | 6 | 11 | 5 | 10 |
| Bản đồ & địa điểm | [map-places.md](map-places.md) | 25 | 5 | 13 | 7 | 14 |
| Nhập lịch trình | [import.md](import.md) | 27 | 7 | 14 | 6 | 19 |
| Màn Hôm nay | [today.md](today.md) | 23 | 9 | 10 | 4 | 13 |
| Đồng bộ & offline | [sync-offline.md](sync-offline.md) | 25 | 12 | 9 | 4 | 15 |
| PWA & shell | [pwa-shell.md](pwa-shell.md) | 21 | 3 | 12 | 6 | 8 |
| **Tổng** | | **301** | **96** | **141** | **64** | **147** |

("Đã automated" = số case có ít nhất một unit/E2E test cover phần cốt lõi — chi tiết ở cột Automated từng case.)

## Phân bố theo type (toàn bộ)

| Type | Số case |
|---|---|
| Positive | 105 |
| Logic | 74 |
| Negative | 46 |
| Regression | 34 |
| Boundary | 28 |
| Security | 14 |

## Phân bố coverage tự động hiện có (đọc từ repo)

- **E2E** (`e2e/`): login + ghi nhớ (`login.spec.ts`), happy path tạo trip/hoạt động/chi tiêu có verify server (`trip-flow.spec.ts`), conflict 2 tab issue #43 (`two-tabs.spec.ts`), load màn đăng nhập không lỗi console (`home.spec.ts`).
- **Unit/integration** (87 file, ~1186 test): parse tiền (`money.test.ts`), thống kê chi tiêu (`expenseStats.test.ts`), logic ngày Hôm nay (`todayLogic.test.ts`), đồng bộ (`syncLogic` + gia đình `sync.*.test.ts` gồm 400/conflict/first-pull/tab-conflict), merge tab (`tabMerge.test.ts`), trần dữ liệu (`caps.test.ts`), worker API + auth + rate limit (`worker/*.test.ts`), import pipeline (`import/normalize/realSheets/apply/links/memory`), timeline booking (`bookingTimeline.test.ts`), spiderfy/bản đồ (`spiderfy/tripMap/bookingMarkers`), ngoài khoảng ngày (`outsideRange.test.tsx`), PlaceField (`placeField*.test.tsx`), hội nhóm UI (`ui2/ui3/ui4/ui7/ui8` families), dates/time/geo/maps/tripValidation/tripPhase…

## Đề xuất unit test bổ sung (logic thuần khó cover qua UI)

Các nhánh logic sau hiện cover mỏng hoặc chưa có — nên viết unit test thay vì ép thành UI test case:

1. **`endMinutesOf` wrap nửa đêm** (`todayLogic.ts`): endTime ≤ startTime → +1440 — hiện test có nhưng thiếu case đúng 00:00 biên.
2. **`shiftTripDates` khi khoảng ngày mới chồng lấn một phần**: day-index mapping giữ hoạt động theo vị trí — nên có test chốt hành vi "theo vị trí ngày" để khỏi bị coi là bug về sau.
3. **`applyChecklistTemplate` khi room < số món mẫu**: cắt đúng ở trần, món nào vào món nào không — hiện có caps.test.ts nhưng chưa case thứ tự ưu tiên.
4. **`plannedVsActualByDay` với booking cost ở ngày NGOÀI chuyến**: cost rơi vào ngày không có trong `days` — xác nhận có hiện cột hay bị nuốt.
5. **`pushOrder` thứ tự queue hỗn hợp** (tạo + sửa + xóa nhiều trip xen kẽ) — syncLogic.test.ts có case đơn lẻ, nên thêm case tổ hợp.
6. **`parseVnd` các biến thể viết hoa/khoảng trắng** (`50K`, `1 TR 2`, `2.500K`) — money.test.ts cover phần lớn; bổ sung biên case trống/ chỉ đơn vị.
7. **`splitBookings` đúng biên T23:59 date-only** — hiện test có case trong ngày; thiếu case 23:59:59 vs 00:00:01 ngày hôm sau.
8. **`reconcileTabs` khi cả hai tab cùng xóa** — tabMerge.test.ts có nhiều nhánh, nên chốt thêm case đồng-thuận-xóa không thành conflict.

## Issue cũ thiếu thông tin — không viết được regression case

Các issue đã đóng nhưng mô tả không đủ steps/điều kiện reproduce cụ thể (chủ yếu issue UI cảm tính), nên KHÔNG viết regression case riêng — hành vi đúng đã nằm trong case positive tương ứng:

- **#3** — "Hiển thị trên điện thoại chưa ổn, kích thước lộn xộn" (mô tả chung chung; phần zoom input đã tách thành #11 có case)
- **#4** — "Đã chọn địa điểm xong vẫn hiện thêm ô nhập trống" (không rõ bước reproduce; hành vi hiện tại được cover trong TC-MAP-006/007)
- **#12** — "câu chữ nút Mở màn Hôm nay không tự nhiên" (thuần copy, không có tiêu chí pass đo được)
- **#10** — thứ tự tab (đã có case TC-PWA-011 nhưng vẫn liệt kê vì quyết định cuối cùng nằm trong code chứ không nêu rõ trong issue — đã viết được case, xếp đây để minh bạch)

## Module/khu vực thiếu coverage tay

- **Hiệu năng** (thời gian load, kích thước bundle, FPS kéo thả): chưa có case — cần định ngưỡng đo được trước.
- **Screen reader end-to-end** (NVDA/VoiceOver thật): mới có case focus/contrast rời; thiếu kịch bản đọc màn hình trọn vẹn.
- **Đa trình duyệt**: case viết trung lập nhưng ma trận thực thi (Safari iOS / Chrome Android / Firefox desktop) cần lập lịch riêng — một số case ghi chú thiết bị thật bắt buộc.
