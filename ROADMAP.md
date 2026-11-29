# Roadmap

Chia theo giai đoạn, mỗi giai đoạn kết thúc bằng một bản **dùng được**. Thứ tự ưu tiên: lõi lập kế hoạch → đồng bộ → theo dõi hành trình → tiện ích → AI.

**Mốc quan trọng:** hết **Giai đoạn 3** là đủ để mang đi một chuyến thật. Nên đi thử một chuyến rồi mới làm tiếp, để biết cái gì thực sự cần.

---

## Tổng quan A → Z

- [x] **Lên kế hoạch** — README, ROADMAP, mockup giao diện (local), khởi tạo git
- [x] **A. Chuẩn bị** — cài Node.js, tài khoản Cloudflare, repo GitHub *(bạn)*
- [x] **GĐ 0. Khởi tạo** — khung dự án, D1, deploy bản trống → tag `v0.0`
- [ ] **GĐ 1. Lõi lập kế hoạch** — lịch trình, kéo thả, bảng, bản đồ, Google Maps → tag `v0.1`
- [x] **GĐ 2. Đồng bộ & bảo mật** — đăng nhập mật khẩu, API + D1, offline/online → tag `v0.2`
- [x] **GĐ 3. Theo dõi hành trình** — màn Hôm nay, trạng thái, nhập chi tiêu, PWA → tag `v0.3`
- [ ] **Đi thử thực tế** — dùng app cho một chuyến thật, ghi lại góp ý *(bạn)*
- [ ] **GĐ 4. Chi tiêu & tiện ích** — tổng kết, báo cáo, đặt chỗ, hành lý → tag `v0.4`
- [ ] **GĐ 5. AI & Smart Import** → tag `v0.5`
- [ ] **GĐ 6. Mở rộng** — chia tiền nhóm, chia sẻ, in PDF, R2… (làm khi cần)

---

## A. Chuẩn bị (làm một lần, trước Giai đoạn 0)

- [x] Cài **Node.js** bản LTS mới nhất từ nodejs.org (kèm `npm`) — v26.13.1
- [x] Mở terminal mới, kiểm tra `node -v` và `npm -v` chạy được
- [x] Tạo tài khoản **Cloudflare** (gói Free) — không bắt buộc mua domain, dùng subdomain `*.workers.dev`
- [x] *(Khuyến nghị)* Tạo repo **GitHub Private** (để trống) và gắn `origin`
- [ ] *(Tùy chọn)* VS Code extensions: ESLint, Prettier, Tailwind CSS IntelliSense
- [ ] Chọn một chuyến đi thật sắp tới làm dữ liệu thử xuyên suốt

---

## Checklist lặp lại cho mỗi giai đoạn

**Bắt đầu**
- [ ] `main` sạch (không có thay đổi chưa commit), tạo nhánh `phase-<n>`
- [ ] Đọc lại task của giai đoạn, bỏ/hoãn task không còn cần

**Trong khi làm**
- [ ] Mỗi task một commit nhỏ, lời nhắn rõ ràng
- [ ] Hàm thuần có unit test (Vitest): `parseVnd`, `getTripPhase`, `googleMapsUrl`, tổng kết chi tiêu, logic đồng bộ…
- [ ] `npm run typecheck`, `npm run lint`, `npm test` đều qua trước khi commit
- [ ] *(Từ GĐ 2)* Trước khi đổi schema/migration D1: xuất JSON sao lưu dữ liệu thật
- [ ] Thêm thư viện mới: chỉ bản phát hành ≥ 7 ngày, kiểm tra install script trước khi `approve`

**Kết thúc**
- [ ] Đánh dấu xong các task trong file này
- [ ] **Rà soát bảo mật:** `npm audit` không còn lỗi high/critical; không có secret trong diff; API mới có validate input + kiểm tra quyền; CSP vẫn chặt (chỉ mở thêm domain thật sự cần)
- [ ] Deploy (`npm run deploy`, hoặc Workers Builds khi đã nối GitHub)
- [ ] Test tay trên **laptop** theo mục "Nghiệm thu"
- [ ] Test tay trên **điện thoại** theo mục "Nghiệm thu"
- [ ] Merge `phase-<n>` vào `main`, gắn tag `v0.<n>`, push lên GitHub
- [ ] Cập nhật bảng "Quyết định đã chốt" nếu có thay đổi kỹ thuật

---

## Giai đoạn 0 — Khởi tạo dự án

- [x] Tạo dự án Vite + React + TypeScript kèm `@cloudflare/vite-plugin` (chạy frontend và Worker chung một lệnh `npm run dev`)
- [x] Cài Tailwind CSS, Lucide Icons
- [x] Thêm Worker Hono, cấu hình `wrangler.jsonc` dùng Static Assets (SPA fallback về `index.html`)
- [x] `wrangler login`, viết migration đầu tiên (`trips`), chạy migration local
- [x] Tạo D1 database thật (`travel-planner`, APAC), chạy migration remote
- [x] Endpoint `GET /api/health` (đọc thử D1) chạy được cả local lẫn khi deploy
- [x] Thư mục `src/types` dùng chung giữa frontend và Worker
- [x] ESLint + Prettier + Vitest, script `dev` / `build` / `deploy` / `typecheck` / `test` / `lint`
- [x] `npm run check` gộp typecheck + lint + format + test; `deploy` tự chạy `check` + `npm audit` trước
- [x] Test cho Worker: health OK / DB lỗi (không lộ chi tiết), 404, security headers, không bật CORS
- [x] CI GitHub Actions: `check` + `audit` + `build` mỗi lần push (action ghim theo SHA, quyền chỉ đọc)
- [x] Ràng buộc dữ liệu D1: `json_valid(data)`, `version >= 1`
- [x] Deploy bản trống lên Cloudflare — https://travel-planner.nhut-tran-hoang0308.workers.dev

**Bảo mật nền tảng**
- [x] Security headers cho trang (`public/_headers`): CSP chặt, HSTS, `nosniff`, chặn iframe, `Referrer-Policy`, `Permissions-Policy`, `noindex`
- [x] Security headers cho API (`hono/secure-headers`), `Cache-Control: no-store`, lỗi trả thông báo chung chung
- [x] `/api/health` không lộ dữ liệu (không trả số lượng chuyến đi)
- [x] Tắt preview URLs (`preview_urls: false`)
- [x] Dependabot cập nhật thư viện hàng tuần, cooldown 7 ngày (`.github/dependabot.yml`)
- [x] `npm audit`: 0 lỗ hổng; chỉ duyệt install script của `esbuild`, `workerd`
- [x] Chấp nhận để app công khai tạm thời vì chưa có dữ liệu; **bắt buộc có đăng nhập trước khi lưu dữ liệu thật** (GĐ 2)
- [ ] GitHub: xác nhận repo **Private**, bật Dependabot alerts, Secret scanning + Push protection *(bạn, Settings → Security)*

**Nghiệm thu**
- [x] `npm run dev` chạy được frontend + API trên máy
- [x] Mở URL `*.workers.dev` thấy trang
- [x] `/api/health` trả về OK và đọc được D1
- [x] Response có đủ security headers, giao diện chạy được dưới CSP (không có vi phạm)
- [x] `typecheck`, `lint`, `test` đều qua

---

## Giai đoạn 1 — Lõi lập kế hoạch (chỉ lưu local)

Mục tiêu: lên được một lịch trình hoàn chỉnh có bản đồ, dữ liệu lưu trong IndexedDB.

**Dữ liệu & state**
- [x] Định nghĩa types (`Trip`, `Day`, `Activity`, `Place`...) trong `src/types`
- [x] Zustand store + persist vào IndexedDB
- [x] Hàm tiện ích: sinh danh sách ngày từ `startDate`–`endDate`, format VND, format giờ

**Chuyến đi**
- [x] Trang danh sách chuyến đi: tạo / đổi tên / xóa
- [x] Đổi ngày chuyến đi → thêm/bớt ngày (cảnh báo nếu ngày bị xóa còn hoạt động)

**Lịch trình**
- [x] Tab/danh sách ngày, thẻ hoạt động (giờ, tên, loại, chi phí, ghi chú)
- [x] Form thêm/sửa hoạt động
- [x] Kéo thả trong ngày và sang ngày khác (`@dnd-kit`)
- [x] Sắp xếp tự động theo giờ (tùy chọn)
- [x] Chế độ xem **dạng bảng** (desktop): cột Giờ | Hoạt động | Địa điểm | Loại | Chi phí | Ghi chú | Google Maps; nút chuyển Thẻ ↔ Bảng

**Địa điểm & bản đồ**
- [x] Ô tìm địa điểm: Photon autocomplete (debounce ~300ms, ưu tiên khu vực Việt Nam)
- [x] Dán link Google Maps → lấy tọa độ (link dài parse ở client; link rút gọn `maps.app.goo.gl` resolve qua `/api/geo/resolve`)
- [x] Chọn điểm bằng cách click trên bản đồ
- [x] Bản đồ: marker đánh số theo ngày đang chọn, polyline nối các điểm, tự fit bounds
- [x] Click thẻ ↔ highlight marker và ngược lại
- [x] **Link Google Maps** cho từng hoạt động (icon trên thẻ và cột trong bảng), hàm `googleMapsUrl(place)` chọn theo thứ tự:
  1. `place.mapsUrl` nếu người dùng đã dán link
  2. Có tọa độ → `https://www.google.com/maps/search/?api=1&query=<lat>,<lng>`
  3. Chỉ có tên → `https://www.google.com/maps/search/?api=1&query=<tên + địa chỉ>`
- [x] Nút "Chỉ đường" → `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>`
- [x] Nút **"Mở lộ trình cả ngày"**: link `dir` với `origin`, `destination` và `waypoints` theo thứ tự hoạt động (tối đa ~9 điểm dừng mỗi link; nhiều hơn thì tách link)
- [x] Mở tab mới (`target="_blank"`); trên điện thoại hệ điều hành tự mở app Google Maps

**Giao diện**
- [x] Desktop: 2 cột (lịch trình | bản đồ). Mobile: tab chuyển giữa lịch trình và bản đồ

**Nghiệm thu**
- [ ] Nhập trọn plan chuyến đi thật (≥ 3 ngày) chỉ bằng app
- [ ] Kéo thả đổi thứ tự và chuyển ngày hoạt động được, bản đồ cập nhật theo
- [ ] Mọi link Google Maps / Chỉ đường / Lộ trình cả ngày mở đúng chỗ (trên điện thoại mở app Google Maps)
- [ ] Reload trang không mất dữ liệu
- [ ] Dùng được trên màn hình điện thoại (tab Lịch trình ↔ Bản đồ)

---

## Giai đoạn 2 — Đồng bộ & bảo mật

Mục tiêu: sửa trên laptop, mở điện thoại thấy ngay.

**Backend**
- [x] API với Hono + Zod:
  - `GET /api/trips` — danh sách (id, tên, ngày, updatedAt)
  - `GET /api/trips/:id`
  - `PUT /api/trips/:id` — kèm `version`; trả `409` nếu version cũ
  - `DELETE /api/trips/:id` — xóa mềm (`deleted_at`)
- [x] Validate mọi body/params bằng Zod, trả `400` khi sai; giới hạn kích thước body (vd 1 MB)
- [x] Chỉ dùng prepared statement `.bind()` với D1, không nối chuỗi SQL
- [x] Chỉ cho phép request cùng origin (không bật CORS); `POST`/`PUT`/`DELETE` kiểm tra header `Origin`

**Đăng nhập (làm đầu tiên, trước API dữ liệu)**
- [x] Đăng ký đa người dùng: username (3–32 ký tự `[a-z0-9._-]`, lowercase) + mật khẩu ≥ 12 ký tự + mã mời `INVITE_CODE` so constant-time; hash PBKDF2-SHA256 (≥ 600k vòng, salt 16 byte) lưu trong D1; trùng username → `409`; username không tồn tại vẫn băm giả chống timing attack
- [x] Secrets: `INVITE_CODE` (mã mời đăng ký, sinh ngẫu nhiên ≥ 20 ký tự), `RESET_CODE` (mã khôi phục — chỉ chủ sở hữu biết), `SESSION_SECRET` (≥ 32 byte ngẫu nhiên) qua `wrangler secret put` (script `npm run auth:setup`); local dùng `.dev.vars` (đã gitignore)
- [x] `POST /api/auth/register` + `POST /api/auth/login` → cookie `__Host-session` chứa `{ userId, username, tv, exp }` (HMAC-SHA256, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, 30 ngày); mọi query trips lọc `user_id` của phiên (chống IDOR); IndexedDB client namespaced theo userId
- [x] `POST /api/auth/logout` xóa cookie; `GET /api/auth/me` cho frontend biết đã đăng nhập chưa
- [x] Chống dò mật khẩu: bảng `login_attempts` trong D1, upsert nguyên tử chống race + dọn rác; 20 lần sai / 15 phút mỗi IP (đủ cho gia đình chung NAT) **và** 5 lần / 15 phút mỗi username → `429`; áp cho cả login, register (chống dò mã mời) và reset-password; thông báo lỗi giống nhau cho mọi trường hợp. ~~Khóa toàn hệ thống~~ — bỏ vì 20 request rác có thể khóa chéo cả gia đình
- [x] Middleware bắt buộc phiên hợp lệ cho mọi `/api/*` trừ `/api/auth/login`, `/api/auth/register`, `/api/auth/reset-password`, `/api/auth/logout` (luôn xóa được cookie kể cả phiên đã chết), `/api/health`; header `X-User-Id` phải khớp phiên (chống tab cũ đẩy nhầm tài khoản)
- [x] `POST /api/auth/reset-password`: đặt lại mật khẩu bằng `RESET_CODE` (admin-only, tách khỏi mã mời); `token_version` trong payload phiên kiểm tra với D1 mỗi request → đổi/reset mật khẩu vô hiệu mọi phiên cũ ngay lập tức; phiên tự gia hạn khi còn dưới 7 ngày
- [x] Màn hình đăng nhập ở frontend; hết phiên (`401`) → quay về màn đăng nhập, không mất dữ liệu đang chờ đồng bộ
- [x] Test: sai mật khẩu → `401`; cookie bị sửa / hết hạn / ký bằng khóa khác → `401`; vượt giới hạn → `429`; không có cookie gọi `/api/trips` → `401`; body sai schema → `400`; `Origin` lạ → `403`
- [x] Ghi lại cách đổi mật khẩu và thu hồi mọi phiên (đổi `SESSION_SECRET`) trong README

**Đồng bộ ở client**
- [x] Khi mở app: hiện ngay dữ liệu từ IndexedDB, sau đó tải bản mới từ server
- [x] Khi sửa: đánh dấu `dirty`, debounce ~1–2s rồi `PUT`
- [x] Offline: giữ hàng đợi, đẩy lên khi có sự kiện `online`
- [x] Xử lý `409`: tải bản server về, báo cho người dùng chọn bản (kể cả khi `current` null); `410` (trip đã xóa trên server) hỏi "khôi phục hay bỏ" — khôi phục tạo bản sao id mới
- [x] Sửa trong lúc đang `PUT` không bị đánh dấu sạch nhầm; hàng đợi tự chạy lại khi có sửa đổi giữa chừng; một trip lỗi 5xx không chặn các trip khác
- [x] Mở app khi mất mạng: vào chế độ offline với dữ liệu local (có phiên cache) thay vì bị đá về màn đăng nhập; lỗi máy chủ có màn hình riêng kèm nút thử lại
- [x] Đa tab: leader election qua Web Locks — chỉ một tab sync, không còn xung đột giả; tab cũ tự reload khi tài khoản thay đổi ở tab khác
- [x] Menu tài khoản (avatar góc phải): thoát, tùy chọn xóa dữ liệu local trên máy dùng chung kèm cảnh báo thay đổi chưa đồng bộ
- [x] Chỉ báo trạng thái: Đã lưu / Đang lưu / Offline / Lỗi

**Nghiệm thu**
- [x] Sửa trên laptop → mở điện thoại thấy thay đổi
- [x] Sửa luân phiên trên 2 thiết bị không mất dữ liệu; xung đột có thông báo
- [x] Tắt mạng sửa → bật mạng tự đồng bộ
- [x] Mở URL bằng trình duyệt ẩn danh → chỉ thấy màn đăng nhập, không thấy dữ liệu
- [x] Gọi thẳng `/api/trips` khi chưa đăng nhập → `401`
- [x] Nhập sai mật khẩu 5 lần → bị khóa tạm (`429`)
- [x] Đăng xuất → gọi API bị từ chối; đổi `SESSION_SECRET` → mọi thiết bị phải đăng nhập lại

---

## Giai đoạn 3 — Theo dõi hành trình (quan trọng nhất)

Mục tiêu: dùng thực tế trong chuyến đi.

**Màn hình "Hôm nay"** — chạy theo đồng hồ thiết bị, múi giờ `Asia/Ho_Chi_Minh`, không cần mạng
- [x] Hàm `getTripPhase(trip, now)` → `before` / `during` (kèm chỉ số ngày) / `after`, có unit test
- [x] Tự cập nhật mỗi phút (không cần reload) và khi app được mở lại từ nền (`visibilitychange`)
- [x] Nếu hôm nay nằm trong chuyến đi → mặc định mở màn này
- [x] **Trước chuyến:** đếm ngược số ngày, đặt chỗ sắp tới, tiến độ checklist hành lý, xem trước lịch trình ngày 1 *(khối đặt chỗ/checklist hiển thị khi có dữ liệu — nhập liệu ở GĐ4)*
- [x] **Đang đi:** hoạt động tiếp theo theo giờ, danh sách còn lại trong ngày, đặt chỗ + chi tiêu hôm nay
  - Nút lớn: Chỉ đường, Đánh dấu đã đi, Bỏ qua
  - Quá giờ mà chưa đánh dấu → vẫn hiện, ghi "trễ X phút" để bấm Đã đi / Bỏ qua
- [x] **Sau chuyến:** tóm tắt (số điểm đã đi/bỏ qua, tổng chi so với ngân sách) + link sang báo cáo chi tiêu

**Trạng thái & điều chỉnh**
- [x] Trạng thái `planned` / `done` / `skipped`, hiển thị khác nhau trên thẻ và marker *(quy ước: hoạt động skipped ẩn khỏi bản đồ — không còn trong kế hoạch ngày)*
- [x] "Dời sang ngày khác" cho hoạt động bị bỏ qua
- [x] Ô nhật ký (`journal`) cho từng hoạt động

**Chi tiêu — nhập nhanh**
- [x] Tab **Chi tiêu**: danh sách khoản chi nhóm theo ngày, tổng mỗi ngày, sửa/xóa
- [x] Nút nổi "+ Chi tiêu" có mặt ở mọi màn hình — tối ưu thao tác một tay trên điện thoại
- [x] Ô nhập tiền hiểu cách gõ kiểu Việt (`parseVnd`), có unit test:
  - `50k` → 50.000 · `1tr2` → 1.200.000 · `1.5tr` → 1.500.000 · `2m` → 2.000.000 · `150.000` / `150000` → 150.000
  - Hiện số đã hiểu ngay dưới ô nhập (ví dụ "= 1.200.000đ") để tránh nhập nhầm
- [x] Chọn danh mục bằng nút bấm: Ăn uống, Di chuyển, Lưu trú, Vé tham quan, Mua sắm, Khác
- [x] Hình thức thanh toán: Tiền mặt / Chuyển khoản / Thẻ (nhớ lựa chọn lần trước)
- [x] Ngày mặc định là hôm nay, ghi chú tùy chọn, gắn với hoạt động tùy chọn
- [ ] Từ thẻ hoạt động: nút "Ghi chi phí" điền sẵn danh mục + liên kết hoạt động

**PWA & offline**
- [x] `vite-plugin-pwa`: manifest, icon, cài lên màn hình chính
- [x] Cache app shell; cache tile bản đồ đã xem (runtime cache, giới hạn **số lượng** entry + purgeOnQuotaError)
- [ ] Kiểm tra: bật chế độ máy bay → vẫn mở app, xem lịch trình, đánh dấu, ghi chi phí; tắt máy bay → tự đồng bộ

**Nghiệm thu**
- [ ] Giả lập các mốc trước / đang / sau chuyến → màn Hôm nay hiển thị đúng
- [ ] Đánh dấu Đã đi / Bỏ qua / Dời ngày hoạt động được, bản đồ đổi màu theo
- [ ] Nhập chi tiêu `50k`, `1tr2` đúng số tiền, mất < 10 giây mỗi khoản
- [ ] Cài app ra màn hình chính điện thoại (Android + iPhone nếu có)
- [ ] Chế độ máy bay: mở app, xem lịch trình, đánh dấu, ghi chi tiêu được; tắt máy bay → tự đồng bộ

---

## Đi thử thực tế

- [ ] Trước khi đi: plan, đặt chỗ, ngân sách đã nằm đủ trong app
- [ ] Cài app trên điện thoại, đăng nhập sẵn, mở thử khi tắt mạng
- [ ] Trong chuyến: chỉ dùng app để xem lịch trình và ghi chi tiêu
- [ ] Ghi lại ngay những chỗ bất tiện / thiếu / lỗi (ghi chú điện thoại hoặc nhật ký trong app)
- [ ] Sau chuyến: xem lại tổng chi, đối chiếu với thực tế
- [ ] Gom góp ý thành task, cập nhật Giai đoạn 4 trở đi (thêm, bỏ, đổi thứ tự)

---

## Giai đoạn 4 — Tổng kết chi tiêu, đặt chỗ, hành lý

> **Phạm vi:** Cloudflare R2 (đính kèm file vé/voucher) đã **tách sang nhánh riêng**, không làm trong GĐ4. GĐ4 chỉ dùng D1 + IndexedDB, không thêm binding/dịch vụ trả phí nào (vẫn 0đ/tháng).

**Đặt chỗ**
- [x] CRUD booking (xe/tàu/máy bay/khách sạn): thời gian, mã đặt chỗ, địa điểm (`PlaceField` dùng chung với hoạt động → mở Google Maps), giá gõ kiểu Việt (`parseVnd`)
- [x] Validate: giờ `YYYY-MM-DD[THH:MM]` là ngày thật, kết thúc không trước bắt đầu — cùng một quy tắc ở form (`validateBooking`) và Zod của Worker
- [x] Hiện booking trong ngày tương ứng và trên màn "Hôm nay"
- [x] Nút sao chép mã đặt chỗ

**Ngân sách & tổng kết chi tiêu**
- [x] Đặt ngân sách tổng cho chuyến đi (gõ `5tr`, có preview; giá trị sai chặn lưu thay vì âm thầm xóa ngân sách). *Ngân sách theo danh mục: hoãn — chưa cần trước chuyến thử*
- [x] Các con số chính: tổng đã chi, còn lại so với ngân sách, trung bình/ngày, khoản chi lớn nhất
- [x] Thanh tiến độ ngân sách, đổi màu từ 80% và khi vượt (`budgetLevel` tính trên số nguyên chính xác — 100,4% vẫn là "vượt")
- [x] So sánh dự kiến (từ hoạt động + booking) vs thực tế (từ expenses), theo ngày và theo danh mục
- [x] Biểu đồ theo danh mục + cột theo ngày — dùng CSS bars thuần, **đã gỡ Recharts** khỏi dependencies (0 KB thêm, đủ rõ trên mobile; xem ARCHITECTURE.md)
- [x] Tổng theo hình thức thanh toán (tiền mặt / chuyển khoản / thẻ) — biết cần rút bao nhiêu tiền mặt
- [x] Lọc danh sách chi tiêu theo ngày / danh mục / hình thức thanh toán (thanh lọc luôn hiện khi có chi tiêu, có "Xóa lọc" kể cả khi lọc ra rỗng)

**Báo cáo cuối chuyến**
- [x] Trang tổng kết (đầu tab Chi tiêu): tổng chi, so với ngân sách, theo danh mục, theo ngày, top 5 khoản chi
- [x] Nút "Sao chép tóm tắt" ra text gọn để dán vào Zalo/Messenger
- [x] Xuất CSV danh sách khoản chi (UTF-8 có BOM để Excel đọc đúng tiếng Việt; chặn chèn công thức `=`/`+`/`-`/`@`; thêm cột hoạt động)

**Checklist hành lý**
- [x] CRUD item, nhóm theo loại (gợi ý tên nhóm đã có), tick đã chuẩn bị
- [x] Lưu thành mẫu (`checklist_templates`, theo `user_id`, ≤ 50 mẫu/tài khoản, ≤ 200 món/mẫu) và áp dụng mẫu cho chuyến mới — áp mẫu **gộp** (chỉ thêm món còn thiếu), không xóa món đã tick
- [x] Mẫu cache trong IndexedDB theo userId → áp mẫu được khi offline; lưu/xóa mẫu cần mạng và báo lỗi rõ ràng

**Tiện ích**
- [x] Nhân bản chuyến đi (dùng lại plan cũ: id mới, trạng thái về "chưa đi", bỏ nhật ký + chi tiêu, bỏ tick hành lý)
- [x] Xuất/nhập JSON để sao lưu — nhập kiểm tra bằng **cùng Zod schema với Worker**, giữ nguyên toàn bộ nội dung (kể cả chi tiêu/trạng thái/nhật ký), gán id mới để không ghi đè bản gốc; file > 1 MB bị từ chối

**Test GĐ4** — `phase4Ops.test.ts`, `phase4Lib.test.ts`, `expenseStats.test.ts`, `sync.phase4.test.ts` (engine sync thật: sửa offline → đẩy lên khi online, nhân bản = chuyến mới), `worker/templates.test.ts` (401/403, cô lập user, giới hạn 50 mẫu, trùng id người khác → 404, validate booking/ngân sách khi PUT trip)

**Nghiệm thu** (trên production sau khi tag `v0.4`, laptop + điện thoại)
- [ ] Số liệu tổng kết khớp với tính tay trên dữ liệu chuyến đi thử (tổng, còn lại, TB/ngày, theo danh mục, theo hình thức)
- [ ] Thanh ngân sách đổi màu đúng ở mốc 80% (vàng) và khi vượt 100% (đỏ, có dòng "Đã vượt ngân sách")
- [ ] CSV mở bằng Excel hiển thị đúng tiếng Việt; ghi chú bắt đầu bằng `=` không thành công thức; tóm tắt dán vào Zalo gọn, dễ đọc
- [ ] Booking hiện đúng ngày trên lịch trình và màn Hôm nay; sao chép mã đặt chỗ được (cả trên điện thoại); mở địa điểm khách sạn bằng Google Maps
- [ ] Form đặt chỗ chặn được giờ kết thúc trước giờ bắt đầu; giá `1tr5` hiện "= 1.500.000đ"
- [ ] Tạo chuyến mới từ mẫu checklist / nhân bản chuyến cũ được; áp mẫu lần 2 không nhân đôi món
- [ ] Mẫu lưu trên laptop hiện trên điện thoại; tài khoản khác không thấy mẫu đó
- [ ] Xuất JSON rồi nhập lại ra đúng chuyến đi (đủ chi tiêu, đặt chỗ, hành lý), bản gốc không bị đổi; nhập file sai báo lỗi tiếng Việt
- [ ] Chế độ máy bay: thêm đặt chỗ / tick hành lý / ghi chi tiêu / áp mẫu đã cache → tắt máy bay → tự đồng bộ, thiết bị kia thấy đủ
- [ ] Đăng nhập tài khoản thứ hai trên cùng trình duyệt: không thấy chuyến đi, chi tiêu hay mẫu của tài khoản đầu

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
- [ ] Nội dung import là dữ liệu không tin cậy: prompt tách rõ chỉ dẫn và dữ liệu; output AI validate bằng Zod, bỏ trường lạ
- [ ] Giới hạn số lần gọi AI mỗi ngày (tránh tốn tiền nếu bị lạm dụng); đặt hạn mức chi tiêu trên Google Cloud

**Nghiệm thu**
- [ ] Tạo plan bằng AI cho một điểm đến → xem trước, sửa, lưu được
- [ ] Import thử 3 nguồn: đoạn text dán, ảnh chụp plan, file Excel → ra đúng ngày và hoạt động
- [ ] Địa điểm sai/không tìm được tọa độ được đánh dấu rõ ở màn xem trước
- [ ] API key không xuất hiện trong mã nguồn frontend hay tab Network của trình duyệt

---

## Giai đoạn 6 — Mở rộng (khi cần)

- [ ] **Chia tiền nhóm:**
  - Danh sách thành viên của chuyến đi
  - Mỗi khoản chi có thêm: ai trả (`paidBy`), chia cho ai (`splitAmong`), chia đều hoặc theo số tiền
  - Tổng kết ai đã trả bao nhiêu, phần của mỗi người, và gợi ý chuyển khoản tối thiểu "A trả B x đồng"
- [ ] Link chia sẻ chỉ-xem: token ngẫu nhiên, route `/s/:token` không cần đăng nhập nhưng chỉ đọc đúng chuyến được chia sẻ, có thể thu hồi
- [ ] In / xuất PDF bằng `@media print`
- [ ] Đường đi thực tế + thời gian di chuyển giữa các điểm (OSRM / OpenRouteService)
- [ ] Đính kèm file vé, voucher (R2) — **đang làm trên nhánh riêng**, tách khỏi GĐ4
- [ ] Thời tiết theo ngày cho điểm đến
- [ ] Đa tiền tệ & múi giờ nếu bắt đầu đi nước ngoài

---

## Quyết định đã chốt

| Vấn đề | Quyết định | Lý do |
| :--- | :--- | :--- |
| Hosting | Workers + Static Assets | Hướng Cloudflare khuyến nghị cho dự án mới; một Worker phục vụ cả frontend và API |
| Nguồn dữ liệu chính | D1, IndexedDB làm bản sao offline | Dùng nhiều thiết bị cần đồng bộ, không chỉ chia sẻ |
| Đăng nhập | Tự làm: mật khẩu (PBKDF2) + cookie phiên ký HMAC | Không cần thiết lập Zero Trust; một người dùng nên đủ đơn giản để tự làm đúng chuẩn OWASP |
| Truy cập GĐ 0–1 | Để công khai tạm thời | Chưa có dữ liệu; đăng nhập bắt buộc trước khi lưu dữ liệu thật (GĐ 2) |
| Lưu trữ | Mỗi trip một JSON | Một người dùng, đơn giản, đổi schema dễ |
| Xung đột | Kiểm tra `version`, trả 409 | Đủ cho 1 người, tránh ghi đè ngầm |
| Phạm vi | Trong nước, VND, `Asia/Ho_Chi_Minh` | Đúng nhu cầu hiện tại, giảm độ phức tạp |
| AI | Giai đoạn 5 | Lõi + theo dõi hành trình quan trọng hơn |
| Chi tiêu | Nhập nhanh ở GĐ3, tổng kết + báo cáo ở GĐ4 | Có dữ liệu thật từ chuyến đầu tiên rồi mới làm báo cáo |
| Lưu tiền | Số nguyên VND | Tránh lỗi làm tròn số thực |
| Chia tiền nhóm | Giai đoạn 6 | Chưa cần ngay; schema `Expense` mở rộng thêm trường được |
| Bản đồ trong app | MapLibre GL + bản đồ vector OpenFreeMap (style `positron`), chỉnh style cho Việt Nam; bỏ Leaflet | Tile ảnh OSM vẽ đường tranh chấp và nhãn tiếng Trung ở Biển Đông, không sửa được. Vector cho phép bỏ mọi ranh giới tranh chấp/trên biển, nhãn tiếng Việt, ghi rõ Hoàng Sa/Trường Sa thuộc Việt Nam. Miễn phí, không key. Chỉ đường giao cho Google Maps |
| Nguồn bản đồ chuẩn (Vietmap) | Để sau | Có key + chưa rõ phí sau 2 tháng miễn phí; khi tích hợp sẽ có dự phòng quay về OpenFreeMap |
| Tìm địa điểm | Photon `lang=default` + `bbox` Việt Nam; địa chỉ ghi theo 2 cấp (phường/xã, tỉnh/thành) từ 1/7/2025 | Photon không hỗ trợ `lang=vi` (trả 400); `default` cho tên tiếng Việt ở VN |
| Router | Tự viết (History API + `useSyncExternalStore`) | Chỉ 2 route, không cần thêm thư viện |
| Đổi ngày chuyến đi | Mặc định dời cả lịch trình (Ngày N giữ nguyên); có lựa chọn giữ theo ngày lịch | Lùi/tiến chuyến đi là trường hợp thường gặp, không được làm mất kế hoạch |
| Biểu đồ chi tiêu | CSS bars thuần, gỡ Recharts | Đủ cho thanh/cột đơn giản, 0 KB thêm vào bundle, chạy offline, ít phụ thuộc hơn |
| Đặt chỗ, chi tiêu, hành lý | Nằm trong JSON của trip (không bảng riêng) | Thừa hưởng nguyên offline + hàng đợi sync + khóa `version`/409 của trip |
| Mẫu hành lý | Bảng `checklist_templates` theo `user_id`, online-first + cache IndexedDB | Mẫu dùng xuyên chuyến/thiết bị nên không thuộc một trip; là tiện ích nên không cần hàng đợi offline riêng |
| Áp mẫu hành lý | Gộp (thêm món còn thiếu) | Thay thế cả danh sách làm mất các món đã tick |
| Nhập JSON | Luôn tạo chuyến mới (id mới, version 1) | Không bao giờ ghi đè/va chạm bản gốc trên server |
| R2 (đính kèm file) | Tách nhánh riêng, ngoài GĐ4 | Thêm binding + quota + quyền truy cập file — tách để GĐ4 nghiệm thu gọn |
