# Lộ trình

🌐 [English](roadmap.md) · **Tiếng Việt**

Trang này cho biết trạng thái từng giai đoạn. Chi tiết mỗi bản phát hành nằm ở [changelog](changelog.vi.md). Lịch sử đầy đủ của từng giai đoạn (task, checklist nghiệm thu, quyết định) giữ trong [roadmap-history.md](roadmap-history.md).

Trạng thái tính đến **12/12/2026**. "Đã phát hành" nghĩa là đã có tag `v*` và production đang chạy đúng code đó.

## Các giai đoạn

| Giai đoạn | Nội dung | Bản phát hành | Trạng thái |
| :--- | :--- | :--- | :--- |
| A | Chuẩn bị: Node.js, tài khoản Cloudflare, repository GitHub | — | Xong |
| 0 | Khởi tạo dự án, nền tảng bảo mật, deploy đầu tiên | `v0.0` | Đã phát hành |
| 1 | Lập lịch trình: ngày, hoạt động, kéo thả, dạng bảng, bản đồ, link Google Maps | `v0.1` | Đã phát hành |
| 2 | Đăng nhập, API và đồng bộ D1, xử lý offline và online | `v0.2` | Đã phát hành |
| 3 | Theo dõi hành trình: màn "Hôm nay", trạng thái hoạt động, chi tiêu nhanh, PWA | `v0.3` | Đã phát hành |
| — | Dùng app trong một chuyến đi thật và ghi góp ý | — | Chờ chủ dự án |
| 4 | Tổng kết chi tiêu, đặt chỗ, hành lý, nhân bản và sao lưu JSON | `v0.4` | Đã phát hành |
| 5 | Nhập lịch trình từ Sheets, Excel, Word, CSV, văn bản và JSON | `v0.5` | Đã phát hành |
| 6 | Nâng cấp giao diện: khung thương hiệu teal, thanh tab dưới, luồng nhập trên điện thoại | `v0.6` – `v0.6.4` | Đã phát hành |
| 7 | Hoàn thiện giao diện: đăng nhập, chọn giờ, hộp thoại, điều khiển phiên, sửa lỗi | `v0.7` – `v0.7.9` | Đã phát hành |
| 8 | Thiết kế lại giao diện "Hành trình trên bản đồ": token thiết kế, dòng thời gian, màu theo ngày, trợ năng | `v0.8` – `v0.8.12` | Đã phát hành |
| 9 (bản đồ) | Nâng cấp bản đồ và địa điểm: tra cứu VietMap và Goong, chọn điểm, kéo ghim | `v0.9` – `v0.9.4` | Đã phát hành |
| 9 (xuất) | Xuất lịch trình ra Excel, mỗi ngày một màu | `v0.9.2` | Đã phát hành |
| 10 | Gợi ý lịch trình bằng AI, nhập văn bản không cấu trúc bằng AI | — | Chưa bắt đầu |
| 12 | Chia tiền nhóm, link chia sẻ, xuất PDF, đính kèm file (R2), đọc chữ từ ảnh (OCR) | — | Chưa bắt đầu |
| 11 | Mở rộng đăng ký và mật khẩu: đăng nhập Google, Cloudflare Turnstile cho mọi cách đăng ký, giới hạn đăng ký theo ngày và tổng số, đặt hoặc đổi mật khẩu (cần duyệt thiết kế trước) | — | Chưa bắt đầu |

## Việc tiếp theo

1. Dùng app trong một chuyến đi thật và ghi lại các vấn đề gặp phải.
2. Các giai đoạn 10, 11 và 12 được lên kế hoạch sau phản hồi đó. Phạm vi chốt khi bắt đầu làm.

## Nguyên tắc làm việc

- Mỗi giai đoạn kết thúc bằng một bản phát hành dùng được.
- Mọi thay đổi đi qua pull request có CI xanh. Không push thẳng lên `main`.
- Thứ tự ưu tiên: lõi lập kế hoạch → đồng bộ → theo dõi hành trình → tiện ích → AI.
