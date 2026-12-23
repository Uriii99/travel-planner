# Test case — PWA, shell & điều hướng chung

Phạm vi: service worker/cập nhật phiên bản, cài đặt PWA, trạng thái shell (offline/error boundary/404/chunk load), responsive mobile, accessibility cơ bản, speed dial chung.

Quy tắc hệ thống đọc từ code (dùng làm expected):

- SW generateSW (workbox) precache app shell; có bản mới → prompt "Có bản mới" **trong cả khi đang dùng app** (không chỉ màn đăng nhập — issue #41); tải chunk cũ sau deploy không còn trắng trang nhờ chunkReload (issue #23).
- SPA route không khớp → trang 404 thân thiện.
- Input font-size ≥ 16px trên mobile (chống auto-zoom iOS — issue #11/#3).
- Undo thay vì hỏi trước cho thao tác xóa (spec §1.2 rule 5).
- Speed dial "Thêm nhanh" góc phải dưới mọi tab chuyến: + Chi tiêu / + Hoạt động / + Đặt chỗ / + Chuẩn bị.

| ID | Title | Preconditions | Steps | Expected | Type | Priority | Ref | Automated | Last run |
|---|---|---|---|---|---|---|---|---|---|
| TC-PWA-001 | Thanh "Có bản mới" hiện khi đang dùng app | Deploy bản mới trong khi app đang mở | 1. Giữ app mở qua một lần deploy 2. Chờ SW phát hiện | Thanh cập nhật xuất hiện trong app (không chỉ ở màn đăng nhập); bấm cập nhật → reload lên bản mới | Regression | P1 | issue #41 | src/components/updatePrompt.test.tsx | — |
| TC-PWA-002 | Không trắng trang sau deploy (race SW) | App đã cache bản cũ, vừa deploy bản mới | 1. Mở app ngay sau deploy (không hard refresh) 2. Bấm các chức năng | App hoạt động bình thường hoặc tự reload một lần về bản mới — TUYỆT ĐỐI không trắng trang chỉ còn nền paper | Regression | P0 | issue #23 | src/lib/chunkReload.test.tsx | — |
| TC-PWA-003 | Chunk cũ 404 sau deploy — tự reload | Mở app bản cũ, deploy, rồi điều hướng tới màn lazy-load | 1. Vào tab cần lazy chunk (bản đồ/nhập) | Lỗi tải chunk được bắt → app tự reload cập nhật thay vì crash error boundary | Regression | P1 | chunkReload | src/lib/chunkReload.test.tsx | — |
| TC-PWA-004 | Cài đặt PWA trên điện thoại | HTTPS production | 1. Mở menu trình duyệt → Cài đặt/Add to Home Screen 2. Mở từ icon | App chạy standalone fullscreen không thanh địa chỉ; icon/màu splash đúng manifest | Positive | P1 | manifest.webmanifest | No | — |
| TC-PWA-005 | Offline mở app đã cài — shell vẫn vào được | Đã cài/dùng app trước, có dữ liệu local | 1. Tắt mạng 2. Mở app | App shell load được từ precache; dữ liệu local hiện; chỉ báo Offline | Positive | P0 | PWA precache | No | — |
| TC-PWA-006 | Offline lần đầu tiên (chưa từng mở) — lỗi mềm | Trình duyệt chưa từng tải app | 1. Offline mở URL app lần đầu | Không có shell để hiện — hành vi trình duyệt; khi online lần đầu load xong thì các lần sau offline được như TC-PWA-005 | Boundary | P2 | precache nature | No | — |
| TC-PWA-007 | Route không tồn tại — 404 thân thiện | — | 1. Vào `/duong-dan-bat-ky` | Trang 404 có nội dung + đường về trang chính; không trắng, không lỗi console | Negative | P1 | NotFound | No | — |
| TC-PWA-008 | Error boundary — lỗi render không trắng app | (Kỹ thuật) ép một component throw | 1. Gây lỗi render trong một section | Section boundary hiển thị trạng thái lỗi có nút thử lại; phần còn lại của app không chết theo | Negative | P1 | SectionBoundary | src/components/sectionBoundary.test.tsx | — |
| TC-PWA-009 | Mobile không tự zoom khi chạm input | iPhone Safari thật | 1. Chạm vào ô nhập bất kỳ (tên, tiền, ghi chú) | Trang KHÔNG tự phóng to — input font-size ≥ 16px | Regression | P1 | issue #11/#3 | No | — |
| TC-PWA-010 | Màn đăng nhập mobile — bố cục không vỡ | Mobile 375px | 1. Mở màn đăng nhập 2. Xoay ngang/dọc | Khu vực brand không bị nén mất chip; form đủ rộng dùng được; qua breakpoint 1024px đổi bố cục mượt | Regression | P1 | issue #16 | No | — |
| TC-PWA-011 | Tab order trong trang chuyến — Lịch trình trước Hôm nay | — | 1. Xem thanh tab chuyến | Thứ tự tab theo quyết định UI-1 (Lịch trình là tab chính); điều hướng bằng bàn phím qua được tất cả tab | Regression | P2 | issue #10 | No | — |
| TC-PWA-012 | Speed dial — mở/đóng và 4 hành động | Đang ở tab bất kỳ của chuyến | 1. Bấm FAB "Thêm nhanh" 2. Bấm scrim/Escape 3. Bấm từng mục | Mở ra 4 mục có nhãn chữ (không chỉ icon); + xoay thành ×; scrim/Escape đóng; mỗi mục mở đúng form tương ứng | Positive | P1 | SpeedDial | src/features tests (ui family) | — |
| TC-PWA-013 | Speed dial — cả hàng là vùng bấm, không chỉ vòng tròn | — | 1. Bấm vào phần chữ nhãn của mục | Hành động kích hoạt — vùng bấm gồm cả label | Positive | P2 | SpeedDial comment | No | — |
| TC-PWA-014 | Hiển thị version trong app | — | 1. Tìm version stamp (menu/footer) | Version hiện khớp tag release hiện tại (vd v0.8.7) — hỗ trợ báo bug | Positive | P2 | VersionStamp | src/lib/version.test.ts | — |
| TC-PWA-015 | Tương phản màu đạt AA | — | 1. Kiểm các text chính trên nền brand/paper bằng DevTools contrast checker | Text đạt ≥ 4.5:1 — theo bộ token đã audit | Positive | P1 | UI_UX_SPEC §1.3 | src/lib/contrast.test.ts | — |
| TC-PWA-016 | Focus visible khi dùng bàn phím | Desktop | 1. Tab qua các nút/chip/form | Mọi phần tử tương tác có vòng focus nhìn thấy (ring) — không outline:none trần | Positive | P1 | UI_UX_SPEC §7 | No | — |
| TC-PWA-017 | Trạng thái không chỉ bằng màu | — | 1. Xem chip trạng thái/cảnh báo/active tab ở chế độ grayscale mô phỏng | Mọi trạng thái còn phân biệt nhờ icon/chữ/hình dạng | Positive | P1 | spec color-alone rule | No | — |
| TC-PWA-018 | Install hint hiện đúng lúc | Android Chrome chưa cài | 1. Dùng app một thời gian | Gợi ý cài đặt (nếu có) hiện không che chắn thao tác chính và đóng được vĩnh viễn | Positive | P2 | InstallHint | No | — |
| TC-PWA-019 | Reload giữ tab hiện tại | Đang ở tab Chi tiêu của trip X | 1. Reload trang | Về đúng trip X (URL giữ), ngữ cảnh không mất | Positive | P1 | router | src/lib/router.test.ts | — |
| TC-PWA-020 | Deep link tới trip — điều hướng đúng | Có link `/trip/<id>` | 1. Mở link trong tab mới đã đăng nhập | Vào thẳng trip đó; chưa đăng nhập → màn đăng nhập trước rồi vào | Positive | P1 | router | No | — |
| TC-PWA-021 | Back/forward trình duyệt hoạt động | Đi danh sách → trip → tab khác | 1. Bấm Back trình duyệt | Quay lại đúng màn trước theo lịch sử điều hướng — không văng khỏi app | Positive | P2 | router | No | — |

Ghi chú thực thi: TC-PWA-001/002/003 cần môi trường production (hoặc `npm run deploy` local preview) vì dev server không có SW; TC-PWA-009/010 bắt buộc thiết bị thật — mô phỏng không reproduce auto-zoom iOS.

## Bổ sung sau commit 39324651 (issue #74)

| ID | Title | Preconditions | Steps | Expected | Type | Priority | Ref | Automated | Last run |
|---|---|---|---|---|---|---|---|---|---|
| TC-PWA-022 | Cập nhật khi chưa có bản chờ và không có controller mới — báo chưa tải được | App bản cũ; không có worker mới | 1. Bấm "Cập nhật" | Thông báo "Chưa tải được bản mới — kiểm tra mạng rồi thử lại sau ít phút" | Negative | P2 | #74 | src/components/updatePrompt.test.tsx | — |
| TC-PWA-023 | Thanh "Có bản mới" bình thường vẫn có "Để sau" và "Tải lại" | Có worker chờ, không bị 426 | 1. Quan sát thanh | Có "Để sau" (ẩn thanh) và "Tải lại" | Regression | P1 | #41 | src/components/updatePrompt.test.tsx | — |
