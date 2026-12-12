# Lịch sử phát hành

🌐 [English](changelog.md) · **Tiếng Việt**

Lịch sử các bản phát hành, bản mới nhất ở trên. Mỗi phiên bản là một git tag `v*`; production chạy code của tag mới nhất. Ngày là lúc tag được tạo. Tên giai đoạn khớp với [lộ trình](roadmap.vi.md).

## v0.9

- **12/12/2026 · v0.9.5** — "Góp ý / Báo lỗi" ngay trong app, từ menu tài khoản và màn lỗi: báo cáo kèm thông tin kỹ thuật (tùy chọn, không có nội dung chuyến đi) được gửi thành issue GitHub (5 lần mỗi người mỗi giờ). ([#99](https://github.com/Uriii99/travel-planner/issues/99))
- **12/12/2026 · v0.9.4** — Câu mô tả ở màn đăng nhập, trang và app nói rõ app làm gì cho chuyến đi: lên kế hoạch, ghi lại đặt chỗ, theo dõi chi tiêu. Rollback về bản cũ không còn báo "Đã cập nhật lên …". Sắp xếp lại tài liệu trong `docs/`, viết lại README, thêm giấy phép GPL-3.0. ([#97](https://github.com/Uriii99/travel-planner/pull/97))
- **12/12/2026 · v0.9.3** — Đổi tên app thành *Sổ Tay Chuyến Đi*. Chip tính năng ở màn đăng nhập rõ hơn. App xác nhận khi có bản cập nhật: sau khi bản mới tải xong, hiện "Đã cập nhật lên vX.Y.Z" một lần. ([#98](https://github.com/Uriii99/travel-planner/pull/98))
- **12/12/2026 · v0.9.2** — Form đặt chỗ: nhãn bắt đầu và kết thúc trung tính cho loại "Khác". Kéo ghim địa điểm đã chọn trên bản đồ mà không mất tên, địa chỉ hoặc link. Xuất lịch trình ra Excel (`.xlsx`), mỗi ngày một màu. Tag được tạo trên commit của [#96](https://github.com/Uriii99/travel-planner/pull/96), PR này có `[skip release]`. ([#93](https://github.com/Uriii99/travel-planner/issues/93), [#94](https://github.com/Uriii99/travel-planner/issues/94), [#95](https://github.com/Uriii99/travel-planner/issues/95))
- **11/12/2026 · v0.9.1** — Link chia sẻ Google Maps được tra cứu qua VietMap và Goong trước, sau đó mới tới Photon. ([#91](https://github.com/Uriii99/travel-planner/issues/91), [#92](https://github.com/Uriii99/travel-planner/pull/92))
- **11/12/2026 · v0.9** — Nâng cấp bản đồ: kiểu bản đồ mới, tìm và chọn địa điểm. ([#90](https://github.com/Uriii99/travel-planner/pull/90))

## v0.8

- **10/12/2026 · v0.8.12** — Sửa bố cục và màu của thông báo nhỏ. Thêm phương thức thanh toán cho khoản chi đặt chỗ. ([#79–#82](https://github.com/Uriii99/travel-planner/pull/82))
- **10/12/2026 · v0.8.11** — Dòng ngày trống giữ hai nút cùng hàng khi xuống dòng. ([#77](https://github.com/Uriii99/travel-planner/pull/78))
- **10/12/2026 · v0.8.10** — Bố cục ngày chỉ có đặt chỗ, chặn ngày không hợp lệ, không trùng khoản chi của chuyến nhân bản, chặn bản cũ khi cập nhật. ([#71–#74](https://github.com/Uriii99/travel-planner/pull/75))
- **09/12/2026 · v0.8.9** — Sửa link chuyến cũ, trạng thái thanh ngân sách, gộp khoản chi theo giai đoạn. ([#66, #68, #69](https://github.com/Uriii99/travel-planner/pull/70))
- **08/12/2026 · v0.8.8** — Đơn giản hóa báo cáo chi tiêu: tổng ngân sách, trung bình sau chuyến đi. ([#64](https://github.com/Uriii99/travel-planner/pull/64))
- **07/12/2026 · v0.8.7** — Bộ chọn ngày trên iOS, ngày không có dấu phân cách, link Google Maps ưu tiên địa chỉ. ([#57–#59](https://github.com/Uriii99/travel-planner/pull/60))
- **06/12/2026 · v0.8.6** — UI-7: hoàn thiện giao diện, đăng nhập chỉ dùng CSS, hoàn tác khi xóa, khung chờ khi đồng bộ lần đầu. ([#55](https://github.com/Uriii99/travel-planner/pull/55))
- **06/12/2026 · v0.8.5** — UI-6: chi tiêu và nút thêm nhanh với form tại chỗ. ([#54](https://github.com/Uriii99/travel-planner/pull/54))
- **05/12/2026 · v0.8.4** — UI-5: màn Hôm nay với một hành động chính và thanh tiến độ ngày chính xác. ([#51](https://github.com/Uriii99/travel-planner/pull/51))
- **05/12/2026 · v0.8.3** — UI-4: danh sách chuyến dạng thẻ, đổi màu biển. ([#50](https://github.com/Uriii99/travel-planner/pull/50))
- **05/12/2026 · v0.8.2** — UI-3: dòng thời gian lịch trình, màu theo ngày, thao tác bản đồ bằng bàn phím. ([#49](https://github.com/Uriii99/travel-planner/pull/49))
- **05/12/2026 · v0.8.1** — UI-2: thành phần giao diện nền và khung. ([#48](https://github.com/Uriii99/travel-planner/pull/48))
- **05/12/2026 · v0.8** — UI-1: token thiết kế và nền trợ năng. ([#47](https://github.com/Uriii99/travel-planner/pull/47))

## v0.7

- **05/12/2026 · v0.7.9** — Sửa mất dữ liệu khi mở nhiều tab, thu hồi phiên, xóa tài khoản, độ rộng bảng, kiểm tra cập nhật PWA. ([#46](https://github.com/Uriii99/travel-planner/pull/46))
- **04/12/2026 · v0.7.8** — Bảng màu "Biển & hoàng hôn". ([#39](https://github.com/Uriii99/travel-planner/pull/39))
- **04/12/2026 · v0.7.7** — Dùng từ "kế hoạch" và bảng màu "Mực & giấy". ([#38](https://github.com/Uriii99/travel-planner/pull/38))
- **04/12/2026 · v0.7.6** — Đổi thương hiệu thành *Sổ Tay Kế Hoạch*: màn đăng nhập, logo và icon màn hình chính mới. ([#37](https://github.com/Uriii99/travel-planner/pull/37))
- **03/12/2026 · v0.7.5** — Tên đăng nhập phân biệt hoa thường. ([#35](https://github.com/Uriii99/travel-planner/pull/35))
- **03/12/2026 · v0.7.4** — Tra cứu link Google Maps chia sẻ mà không cần tọa độ. ([#31](https://github.com/Uriii99/travel-planner/pull/31))
- **03/12/2026 · v0.7.3** — Điều khiển phiên: đăng xuất các thiết bị khác, ghi nhớ đăng nhập, làm mới sau thời gian dài không dùng. ([#29](https://github.com/Uriii99/travel-planner/pull/29))
- **01/12/2026 · v0.7.2** — Chuyển vị trí số phiên bản ở màn đăng nhập. ([#28](https://github.com/Uriii99/travel-planner/pull/28))
- **01/12/2026 · v0.7.1** — Hiện số phiên bản trong giao diện. ([#27](https://github.com/Uriii99/travel-planner/pull/27))
- **01/12/2026 · v0.7** — Giai đoạn hoàn thiện giao diện: đăng nhập, chọn giờ, hộp thoại, sửa lỗi tràn và tương tác. ([#26](https://github.com/Uriii99/travel-planner/pull/26))

## v0.6

- **01/12/2026 · v0.6.4** — Sửa màn hình trắng sau khi deploy: app hỏi trước khi kích hoạt service worker mới. ([#23](https://github.com/Uriii99/travel-planner/pull/24))
- **30/11/2026 · v0.6.3** — Nhập lịch trình trên điện thoại: thanh bước, xem trước dạng thẻ, bộ lọc nhanh, tóm tắt trước khi lưu. ([#22](https://github.com/Uriii99/travel-planner/pull/22))
- **30/11/2026 · v0.6.2** — Form chi tiêu nhanh, phần vé đặt chỗ, thêm món hành lý. ([#21](https://github.com/Uriii99/travel-planner/pull/21))
- **30/11/2026 · v0.6.1** — Thẻ "việc tiếp theo" ở màn Hôm nay và chỉnh lịch trình. ([#18](https://github.com/Uriii99/travel-planner/pull/18))
- **29/11/2026 · v0.6** — Khung thương hiệu teal, đăng nhập bằng ảnh, chuyến đi nhóm theo giai đoạn, thanh tab dưới, trạng thái đồng bộ.

## v0.5

- **29/11/2026 · v0.5** — Nhập lịch trình từ Excel, Sheets, Word và CSV, có xem trước và ánh xạ cột. Lấy được link Google Maps.

## v0.4

- **29/11/2026 · v0.4** — Đặt chỗ, danh sách hành lý có mẫu, báo cáo ngân sách, nhân bản chuyến đi và sao lưu JSON.

## v0.3

- **29/11/2026 · v0.3** — Theo dõi hành trình: màn Hôm nay, trạng thái hoạt động, PWA.

## v0.2

- **28/11/2026 · v0.2** — Đăng nhập nhiều người dùng, đồng bộ máy chủ qua D1, hoạt động offline trên nhiều tab, tăng cường bảo mật (giới hạn đăng nhập nguyên tử, mã khôi phục, token phiên).

## v0.1

- **28/11/2026 · v0.1** — Lập lịch trình hoạt động offline trước.

## v0.0

- **28/11/2026 · v0.0** — Khung dự án và deploy đầu tiên.
