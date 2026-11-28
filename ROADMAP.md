# Roadmap

Chia theo giai đoạn, mỗi giai đoạn kết thúc bằng một bản **dùng được**. Thứ tự ưu tiên: lõi lập kế hoạch → đồng bộ → theo dõi hành trình → tiện ích → AI.

**Mốc quan trọng:** hết **Giai đoạn 3** là đủ để mang đi một chuyến thật. Nên đi thử một chuyến rồi mới làm tiếp, để biết cái gì thực sự cần.

---

## Giai đoạn 0 — Khởi tạo dự án

- [ ] Tạo dự án Vite + React + TypeScript
- [ ] Cài Tailwind CSS, Lucide Icons
- [ ] Thêm Worker Hono, cấu hình `wrangler.jsonc` dùng Static Assets (SPA fallback về `index.html`)
- [ ] Tạo D1 database, viết migration đầu tiên (`trips`)
- [ ] Endpoint `GET /api/health` chạy được cả local (`wrangler dev`) lẫn khi deploy
- [ ] ESLint + Prettier, script `dev` / `build` / `deploy` / `typecheck`
- [ ] Deploy bản trống lên Cloudflare

**Xong khi:** mở URL production thấy trang trống và `/api/health` trả về OK.

---

## Giai đoạn 1 — Lõi lập kế hoạch (chỉ lưu local)

Mục tiêu: lên được một lịch trình hoàn chỉnh có bản đồ, dữ liệu lưu trong IndexedDB.

**Dữ liệu & state**
- [ ] Định nghĩa types (`Trip`, `Day`, `Activity`, `Place`...) trong `src/types`
- [ ] Zustand store + persist vào IndexedDB
- [ ] Hàm tiện ích: sinh danh sách ngày từ `startDate`–`endDate`, format VND, format giờ

**Chuyến đi**
- [ ] Trang danh sách chuyến đi: tạo / đổi tên / xóa
- [ ] Đổi ngày chuyến đi → thêm/bớt ngày (cảnh báo nếu ngày bị xóa còn hoạt động)

**Lịch trình**
- [ ] Tab/danh sách ngày, thẻ hoạt động (giờ, tên, loại, chi phí, ghi chú)
- [ ] Form thêm/sửa hoạt động
- [ ] Kéo thả trong ngày và sang ngày khác (`@dnd-kit`)
- [ ] Sắp xếp tự động theo giờ (tùy chọn)
- [ ] Chế độ xem **dạng bảng** (desktop): cột Giờ | Hoạt động | Địa điểm | Loại | Chi phí | Ghi chú | Google Maps; nút chuyển Thẻ ↔ Bảng

**Địa điểm & bản đồ**
- [ ] Ô tìm địa điểm: Photon autocomplete (debounce ~300ms, ưu tiên khu vực Việt Nam)
- [ ] Dán link Google Maps → lấy tọa độ (link dài parse ở client; link rút gọn `maps.app.goo.gl` resolve qua `/api/geo/resolve`)
- [ ] Chọn điểm bằng cách click trên bản đồ
- [ ] Bản đồ: marker đánh số theo ngày đang chọn, polyline nối các điểm, tự fit bounds
- [ ] Click thẻ ↔ highlight marker và ngược lại
- [ ] **Link Google Maps** cho từng hoạt động (icon trên thẻ và cột trong bảng), hàm `googleMapsUrl(place)` chọn theo thứ tự:
  1. `place.mapsUrl` nếu người dùng đã dán link
  2. Có tọa độ → `https://www.google.com/maps/search/?api=1&query=<lat>,<lng>`
  3. Chỉ có tên → `https://www.google.com/maps/search/?api=1&query=<tên + địa chỉ>`
- [ ] Nút "Chỉ đường" → `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>`
- [ ] Nút **"Mở lộ trình cả ngày"**: link `dir` với `origin`, `destination` và `waypoints` theo thứ tự hoạt động (tối đa ~9 điểm dừng mỗi link; nhiều hơn thì tách link)
- [ ] Mở tab mới (`target="_blank"`); trên điện thoại hệ điều hành tự mở app Google Maps

**Giao diện**
- [ ] Desktop: 2 cột (lịch trình | bản đồ). Mobile: tab chuyển giữa lịch trình và bản đồ

**Xong khi:** lên được trọn một chuyến 3 ngày có bản đồ, reload trang không mất dữ liệu.

---

## Giai đoạn 2 — Đồng bộ & bảo mật

Mục tiêu: sửa trên laptop, mở điện thoại thấy ngay.

**Backend**
- [ ] API với Hono + Zod:
  - `GET /api/trips` — danh sách (id, tên, ngày, updatedAt)
  - `GET /api/trips/:id`
  - `PUT /api/trips/:id` — kèm `version`; trả `409` nếu version cũ
  - `DELETE /api/trips/:id` — xóa mềm (`deleted_at`)
- [ ] Middleware kiểm tra JWT của Cloudflare Access (`Cf-Access-Jwt-Assertion`), bỏ qua khi chạy local

**Cloudflare Access**
- [ ] Bật Zero Trust (gói Free), tạo Application bảo vệ domain của app
- [ ] Policy: chỉ cho phép email của bạn, đăng nhập bằng OTP qua email

**Đồng bộ ở client**
- [ ] Khi mở app: hiện ngay dữ liệu từ IndexedDB, sau đó tải bản mới từ server
- [ ] Khi sửa: đánh dấu `dirty`, debounce ~1–2s rồi `PUT`
- [ ] Offline: giữ hàng đợi, đẩy lên khi có sự kiện `online`
- [ ] Xử lý `409`: tải bản server về, báo cho người dùng
- [ ] Chỉ báo trạng thái: Đã lưu / Đang lưu / Offline / Lỗi

**Xong khi:** sửa trên 2 thiết bị luân phiên không mất dữ liệu; người lạ mở URL bị chặn ở màn đăng nhập.

---

## Giai đoạn 3 — Theo dõi hành trình (quan trọng nhất)

Mục tiêu: dùng thực tế trong chuyến đi.

**Màn hình "Hôm nay"** — chạy theo đồng hồ thiết bị, múi giờ `Asia/Ho_Chi_Minh`, không cần mạng
- [ ] Hàm `getTripPhase(trip, now)` → `before` / `during` (kèm chỉ số ngày) / `after`, có unit test
- [ ] Tự cập nhật mỗi phút (không cần reload) và khi app được mở lại từ nền (`visibilitychange`)
- [ ] Nếu hôm nay nằm trong chuyến đi → mặc định mở màn này
- [ ] **Trước chuyến:** đếm ngược số ngày, đặt chỗ sắp tới, tiến độ checklist hành lý, xem trước lịch trình ngày 1
- [ ] **Đang đi:** hoạt động tiếp theo theo giờ, danh sách còn lại trong ngày, đặt chỗ + chi tiêu hôm nay
  - Nút lớn: Chỉ đường, Đánh dấu đã đi, Bỏ qua
  - Quá giờ mà chưa đánh dấu → vẫn hiện, ghi "trễ X phút" để bấm Đã đi / Bỏ qua
- [ ] **Sau chuyến:** tóm tắt (số điểm đã đi/bỏ qua, tổng chi so với ngân sách) + link sang báo cáo chi tiêu

**Trạng thái & điều chỉnh**
- [ ] Trạng thái `planned` / `done` / `skipped`, hiển thị khác nhau trên thẻ và marker
- [ ] "Dời sang ngày khác" cho hoạt động bị bỏ qua
- [ ] Ô nhật ký (`journal`) cho từng hoạt động

**Chi tiêu — nhập nhanh**
- [ ] Tab **Chi tiêu**: danh sách khoản chi nhóm theo ngày, tổng mỗi ngày, sửa/xóa
- [ ] Nút nổi "+ Chi tiêu" có mặt ở mọi màn hình — tối ưu thao tác một tay trên điện thoại
- [ ] Ô nhập tiền hiểu cách gõ kiểu Việt (`parseVnd`), có unit test:
  - `50k` → 50.000 · `1tr2` → 1.200.000 · `1.5tr` → 1.500.000 · `2m` → 2.000.000 · `150.000` / `150000` → 150.000
  - Hiện số đã hiểu ngay dưới ô nhập (ví dụ "= 1.200.000đ") để tránh nhập nhầm
- [ ] Chọn danh mục bằng nút bấm: Ăn uống, Di chuyển, Lưu trú, Vé tham quan, Mua sắm, Khác
- [ ] Hình thức thanh toán: Tiền mặt / Chuyển khoản / Thẻ (nhớ lựa chọn lần trước)
- [ ] Ngày mặc định là hôm nay, ghi chú tùy chọn, gắn với hoạt động tùy chọn
- [ ] Từ thẻ hoạt động: nút "Ghi chi phí" điền sẵn danh mục + liên kết hoạt động

**PWA & offline**
- [ ] `vite-plugin-pwa`: manifest, icon, cài lên màn hình chính
- [ ] Cache app shell; cache tile bản đồ đã xem (runtime cache, có giới hạn dung lượng)
- [ ] Kiểm tra: bật chế độ máy bay → vẫn mở app, xem lịch trình, đánh dấu, ghi chi phí; tắt máy bay → tự đồng bộ

**Xong khi:** đi thử một chuyến thật chỉ dùng app này.

---

## Giai đoạn 4 — Tổng kết chi tiêu, đặt chỗ, hành lý

**Đặt chỗ**
- [ ] CRUD booking (xe/tàu/máy bay/khách sạn): thời gian, mã đặt chỗ, địa điểm, giá
- [ ] Hiện booking trong ngày tương ứng và trên màn "Hôm nay"
- [ ] Nút sao chép mã đặt chỗ

**Ngân sách & tổng kết chi tiêu**
- [ ] Đặt ngân sách tổng cho chuyến đi (tùy chọn: ngân sách theo danh mục)
- [ ] Các con số chính: tổng đã chi, còn lại so với ngân sách, trung bình/ngày, khoản chi lớn nhất
- [ ] Thanh tiến độ ngân sách, đổi màu khi > 80% và khi vượt
- [ ] So sánh dự kiến (từ hoạt động + booking) vs thực tế (từ expenses), theo ngày và theo danh mục
- [ ] Biểu đồ (Recharts): tròn theo danh mục, cột theo ngày
- [ ] Tổng theo hình thức thanh toán (tiền mặt / chuyển khoản / thẻ) — biết cần rút bao nhiêu tiền mặt
- [ ] Lọc danh sách chi tiêu theo ngày / danh mục / hình thức thanh toán

**Báo cáo cuối chuyến**
- [ ] Trang tổng kết: tổng chi, so với ngân sách, theo danh mục, theo ngày, top khoản chi
- [ ] Nút "Sao chép tóm tắt" ra text gọn để dán vào Zalo/Messenger
- [ ] Xuất CSV danh sách khoản chi (UTF-8 có BOM để Excel đọc đúng tiếng Việt)

**Checklist hành lý**
- [ ] CRUD item, nhóm theo loại, tick đã chuẩn bị
- [ ] Lưu thành mẫu (`checklist_templates`) và áp dụng mẫu cho chuyến mới

**Tiện ích**
- [ ] Nhân bản chuyến đi (dùng lại plan cũ)
- [ ] Xuất/nhập JSON để sao lưu

---

## Giai đoạn 5 — AI & Smart Import

- [ ] Endpoint `/api/ai/generate`: điểm đến, số ngày, ngân sách, phong cách → `Trip` JSON (structured output theo schema)
- [ ] Endpoint `/api/ai/import`, nhận:
  - Văn bản dán vào
  - Ảnh chụp / PDF (gửi thẳng cho Gemini dạng multimodal)
  - Excel/CSV (đọc bằng SheetJS ở client → chuyển sang text)
- [ ] **Geocode lại** mọi địa điểm AI trả về bằng Photon/Nominatim — không tin tọa độ AI tự đoán
- [ ] Màn xem trước: sửa/xóa từng hoạt động, đánh dấu địa điểm chưa tìm được tọa độ, rồi mới lưu
- [ ] Tên model + API key đặt trong biến môi trường/secret của Worker
- [ ] Giới hạn kích thước file, nén ảnh trên client trước khi gửi

---

## Giai đoạn 6 — Mở rộng (khi cần)

- [ ] **Chia tiền nhóm:**
  - Danh sách thành viên của chuyến đi
  - Mỗi khoản chi có thêm: ai trả (`paidBy`), chia cho ai (`splitAmong`), chia đều hoặc theo số tiền
  - Tổng kết ai đã trả bao nhiêu, phần của mỗi người, và gợi ý chuyển khoản tối thiểu "A trả B x đồng"
- [ ] Link chia sẻ chỉ-xem: token ngẫu nhiên, route `/s/:token` không qua Access, có thể thu hồi
- [ ] In / xuất PDF bằng `@media print`
- [ ] Đường đi thực tế + thời gian di chuyển giữa các điểm (OSRM / OpenRouteService)
- [ ] Đính kèm file vé, voucher (R2)
- [ ] Thời tiết theo ngày cho điểm đến
- [ ] Đa tiền tệ & múi giờ nếu bắt đầu đi nước ngoài

---

## Quyết định đã chốt

| Vấn đề | Quyết định | Lý do |
| :--- | :--- | :--- |
| Hosting | Workers + Static Assets | Hướng Cloudflare khuyến nghị cho dự án mới; một Worker phục vụ cả frontend và API |
| Nguồn dữ liệu chính | D1, IndexedDB làm bản sao offline | Dùng nhiều thiết bị cần đồng bộ, không chỉ chia sẻ |
| Đăng nhập | Cloudflare Access | Miễn phí, không phải tự viết auth |
| Lưu trữ | Mỗi trip một JSON | Một người dùng, đơn giản, đổi schema dễ |
| Xung đột | Kiểm tra `version`, trả 409 | Đủ cho 1 người, tránh ghi đè ngầm |
| Phạm vi | Trong nước, VND, `Asia/Ho_Chi_Minh` | Đúng nhu cầu hiện tại, giảm độ phức tạp |
| AI | Giai đoạn 5 | Lõi + theo dõi hành trình quan trọng hơn |
| Chi tiêu | Nhập nhanh ở GĐ3, tổng kết + báo cáo ở GĐ4 | Có dữ liệu thật từ chuyến đầu tiên rồi mới làm báo cáo |
| Lưu tiền | Số nguyên VND | Tránh lỗi làm tròn số thực |
| Chia tiền nhóm | Giai đoạn 6 | Chưa cần ngay; schema `Expense` mở rộng thêm trường được |
