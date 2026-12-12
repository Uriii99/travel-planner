# Lịch sử lộ trình (chi tiết)

> Bản đầy đủ: task, checklist nghiệm thu và quyết định của từng giai đoạn. Bản tóm tắt trạng thái: [roadmap.vi.md](./roadmap.vi.md).

Chia theo giai đoạn, mỗi giai đoạn kết thúc bằng một bản **dùng được**. Thứ tự ưu tiên: lõi lập kế hoạch → đồng bộ → theo dõi hành trình → tiện ích → AI.

**Mốc quan trọng:** hết **Giai đoạn 3** là đủ để mang đi một chuyến thật. Nên đi thử một chuyến rồi mới làm tiếp, để biết cái gì thực sự cần.

---

## Tổng quan A → Z

> Danh sách dưới đây là bản ghi lịch sử, ô tick không còn được cập nhật. Trạng thái thật theo tag nằm ở [roadmap.vi.md](./roadmap.vi.md): GĐ 1 và 4–8 đã phát hành; tag `v0.9` thực tế là nâng cấp bản đồ, còn phần "GĐ 9. AI & Smart Import" bên dưới nay là GĐ 9A và 9B (chưa bắt đầu).

- [x] **Lên kế hoạch** — README, ROADMAP, mockup giao diện (local), khởi tạo git
- [x] **A. Chuẩn bị** — cài Node.js, tài khoản Cloudflare, repo GitHub *(bạn)*
- [x] **GĐ 0. Khởi tạo** — khung dự án, D1, deploy bản trống → tag `v0.0`
- [ ] **GĐ 1. Lõi lập kế hoạch** — lịch trình, kéo thả, bảng, bản đồ, Google Maps → tag `v0.1`
- [x] **GĐ 2. Đồng bộ & bảo mật** — đăng nhập mật khẩu, API + D1, offline/online → tag `v0.2`
- [x] **GĐ 3. Theo dõi hành trình** — màn Hôm nay, trạng thái, nhập chi tiêu, PWA → tag `v0.3`
- [ ] **Đi thử thực tế** — dùng app cho một chuyến thật, ghi lại góp ý *(bạn)*
- [ ] **GĐ 4. Chi tiêu & tiện ích** — tổng kết, báo cáo, đặt chỗ, hành lý → tag `v0.4`
- [ ] **GĐ 5. Nhập lịch trình** — Google Sheet / CSV / Excel, Word / txt / md / json — xử lý hoàn toàn trên trình duyệt → tag `v0.5` *(đọc ảnh/OCR: GĐ 9)*
- [ ] **GĐ 6. Nâng cấp giao diện (enhance)** — bản sắc "Sổ Tay Hành Trình" (sau là "Sổ Tay Kế Hoạch", nay là "Sổ Tay Chuyến Đi"), thao tác một tay trên mobile, Hôm nay, trạng thái đồng bộ rõ; 4 đợt UI-1…UI-4 theo `docs/UI_UX_SPEC.md` cũ (đọc lại: `git show v0.9.3:docs/UI_UX_SPEC.md`; thiết kế hiện tại: [ui_ux_design.vi.md](./ui_ux_design.vi.md)) → tag `v0.6` … `v0.6.3`
- [ ] **GĐ 7. Polish giao diện toàn diện** — gom tồn đọng UI của GĐ 6 + issue người dùng báo (đăng nhập, chọn giờ 24h, hộp thoại, tràn màn nhỏ, luồng nhập) trong một PR → tag `v0.7` *(chốt 01/12/2026: nội dung AI cũ của GĐ 7 gộp vào GĐ 9)*
- [ ] **GĐ 8. Nâng cấp UI/UX — phương án A "Hành trình trên bản đồ"** — chỉ lớp trình bày (token, trợ năng AA, dòng thời gian, màu theo ngày, chip lọc…), giữ nguyên tính năng/API/schema; 7 đợt UI-1…UI-7 theo `docs/ui-ux-plan/plan.md` (đã xóa, xem lịch sử git) → tag `v0.8` … `v0.8.6`
- [ ] **GĐ 9. AI & Smart Import + Mở rộng** — AI tạo lịch trình, AI hỗ trợ nhập văn bản không cấu trúc (dùng lại pipeline xem trước của GĐ 5); chia tiền nhóm, chia sẻ, in PDF, R2, đọc chữ từ ảnh (OCR)… → tag `v0.9` *(đổi số từ GĐ 8 ngày 04/12/2026)*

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
  - [x] **Issue #2 (03/12/2026):** link chia sẻ định dạng mới giải ra `?q=<tên, địa chỉ>&ftid=…`, không còn tọa độ → `/api/geo/resolve` tìm theo tên qua Photon ngay trong Worker (tên + thị xã → tên → đường + thị xã, dừng ở kết quả chắc chắn — `src/lib/mapsQuery.ts`), cache theo link 30 ngày; chắc → điền luôn, không chắc → gợi ý để chọn (ô Địa điểm và ô link ở xem trước nhập), không còn lỗi "Link này không có tọa độ". Link gốc luôn giữ trong `mapsUrl`. Link dài chỉ có `?q=` đi cùng đường.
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
- [x] Đăng ký đa người dùng: username (3–32 ký tự `[A-Za-z0-9._-]`; từ issue #34 **phân biệt hoa/thường**, không cho 2 tài khoản chỉ khác hoa/thường — trước đó lưu lowercase) + mật khẩu ≥ 12 ký tự + mã mời `INVITE_CODE` so constant-time; hash PBKDF2-SHA256 (≥ 600k vòng, salt 16 byte) lưu trong D1; trùng username → `409`; username không tồn tại vẫn băm giả chống timing attack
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
- [x] Từ thẻ hoạt động: nút "Ghi chi phí" điền sẵn danh mục + liên kết hoạt động *(làm ở GĐ 6 UI-2: nút "Chi phí" trên thẻ Lịch trình + nút trên thẻ "Tiếp theo" của Hôm nay)*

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
- [x] Biểu đồ theo danh mục + cột theo ngày — dùng CSS bars thuần, **đã gỡ Recharts** khỏi dependencies (0 KB thêm, đủ rõ trên mobile; xem docs/architecture.md)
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

## Giai đoạn 5 — Nhập lịch trình từ Google Sheet, Excel & Word

Mục tiêu: đã có plan ở Google Sheet / Excel / Word / văn bản → đưa vào app **dưới 2 phút, không gõ lại**. Toàn bộ đọc file chạy **trên trình duyệt** (không gửi file lên server, không API trả phí — vẫn 0đ/tháng), kết quả đi qua màn **Xem trước** rồi mới thành dữ liệu thật.

**Ngoài phạm vi** (ghi rõ để khỏi làm lan man): dán *link* Google Sheet (bắt sheet phải công khai + cần mở CSP/CORS tới Google → dùng "Tải xuống CSV/xlsx" hoặc copy-dán thay thế); `.xls`/`.doc` đời cũ (lưu lại thành `.xlsx`/`.docx`); PDF (`pdfjs-dist` ~36 MB — để sau); ảnh HEIC (trình duyệt không đọc được — chụp màn hình/đổi sang JPG); AI hiểu văn bản tự do (GĐ 9, trước là GĐ 7); **đọc chữ từ ảnh (OCR) — đã chuyển sang GĐ 9** (cần thêm `'wasm-unsafe-eval'` vào CSP và ~4–5 MB dữ liệu; nay có thể copy chữ trong ảnh bằng Google Lens / Live Text của điện thoại rồi dán vào ô "Dán nội dung").

**Thư viện đã chốt** (tra npm registry ngày 2026-11-29; cài với `--before=2026-11-22`; mọi gói chỉ tải khi mở tính năng Nhập). Kích thước **đo thật** sau build:

| Gói | Mục đích | Kích thước tải khi dùng | Đổi CSP? | Lý do chọn |
| :--- | :--- | :--- | :--- | :--- |
| `papaparse` 5.7.1 (11/11/2026) | CSV, TSV, **dán từ Google Sheet** | ┐ | Không | 0 dependency; xử lý đúng ngoặc kép, xuống dòng trong ô, tự nhận dấu phân cách |
| `fflate` 0.8.3 (16/5/2026) | Giải nén `.xlsx`/`.docx` **dạng stream đồng bộ**, đếm byte giải nén thật (chặn zip bomb) | ├ worker nhập **45,7 KB** (gồm bộ tách link) (≈16 KB gzip) | Không | 0 dependency; chỉ dùng API đồng bộ — API async của nó tạo worker `blob:` mà CSP chặn |
| `saxen` 11.2.0 (21/9/2026) | Đọc XML kiểu SAX (bảng tính, tài liệu Word) | ┘ | Không | 2,6 KB, 0 dependency, **chạy được trong Web Worker** (không có `DOMParser` ở đó); bỏ qua khai báo DTD/entity → không có XXE |
| `@types/papaparse` 5.5.2 (13/12/2025) — dev | Kiểu TS | 0 (không vào bundle) | Không | |

Đọc `.xlsx` là code của dự án (`sources/xlsx.ts`, ~200 dòng): shared/rich/inline strings, ô ngày/giờ theo định dạng số (built-in + tùy chỉnh), hệ ngày 1900 **và 1904** (Excel Mac), bỏ sheet ẩn, công thức lấy giá trị đã tính.

**Đã loại:**
- `xlsx` (SheetJS) 0.18.5 — bản cuối trên npm (2022) dính 2 lỗ hổng **high** (GHSA-4r6h-8v6p-xvw6 prototype pollution, GHSA-5pgg-2g8v-p4x9 ReDoS) → trượt cổng `npm audit --audit-level=high`; bản vá 0.20 chỉ có qua tarball CDN riêng (bỏ qua registry, `--before`, Dependabot).
- `read-excel-file` 9.3.20 — đã cài thử rồi **gỡ**: mọi entry của nó tạo Web Worker từ `blob:` URL (qua `worker-f`, và qua `unzip()` async của fflate khi file ≥ 512 KB) → bị CSP `worker-src 'self'` chặn trên production; cũng không cho đặt trần dung lượng giải nén.
- `exceljs` — 21 MB, phụ thuộc Node (`archiver`, `tmp`), bản cuối 2023. `mammoth` — kéo `jszip` + `underscore` + `xmldom`, sinh HTML (dễ dẫn tới `innerHTML`) trong khi ta chỉ cần chữ/bảng. `pdfjs-dist` — 36 MB, ngoài phạm vi.

**Hạ tầng & an toàn**
- [x] Mọi parser chạy trong **một Web Worker module riêng** (`src/lib/import/worker.ts`, Vite build thành file cùng origin — `worker-src 'self'` đủ; worker không tạo worker nào khác) → không treo giao diện; có nút Hủy (terminate worker) và timeout 30 s
- [x] Code nhập chỉ nạp bằng `import()`/`lazy()` khi mở hộp thoại; chunk mang tiền tố `assets/import-*`, **loại khỏi precache** PWA (`globIgnores`) và cache runtime CacheFirst sau lần dùng đầu. Đo thật so với tag `v0.4`: precache **14 entry, 2198,75 → 2200,70 KiB (+1,95 KiB = nút, `lazy()` và class CSS mới — không có thư viện nào)**; worker bản đồ MapLibre vẫn trong precache
- [x] CSP **không đổi** ở GĐ 5 (`'wasm-unsafe-eval'` chỉ cần khi làm OCR — GĐ 9)
- [x] Giới hạn đầu vào: bảng/tài liệu ≤ **5 MB** (kiểm trước khi đọc); `.docx`/`.xlsx` là file zip → chặn **zip bomb**: đếm byte giải nén **thật** (không tin header), tổng ≤ 50 MB, chỉ giải nén đúng các entry cần
- [x] Giới hạn nội dung: ≤ 2 000 dòng mỗi lần nhập, ≤ 20 sheet; mỗi ô cắt về giới hạn của `tripSchema` (tên 500, ghi chú 5 000…) kèm cảnh báo; số ngày ≤ 60, ≤ 200 hoạt động/ngày (`LIMITS`)
- [x] Mọi nội dung nhập coi là **không tin cậy**: chỉ render qua React text, không `dangerouslySetInnerHTML`; XML đọc bằng `saxen` chỉ lấy chữ trong `<w:t>`/`<v>`/`<t>` (bỏ chữ đã xóa, mã field); entity ngoài (`<!ENTITY … SYSTEM>`) không bao giờ được đọc — có test
- [x] Kiểm chứng trong **Chrome thật với đúng CSP của `public/_headers`**: worker build ra đọc được TSV dán, CSV, XLSX, XLSX 900 KB, DOCX; zip bomb 60 MB bị chặn; **0 vi phạm CSP**

**Đọc nguồn** (`src/lib/import/sources/*` — mỗi nguồn trả về *bảng* `string[][]` hoặc *các dòng văn bản*)
- [x] Dán từ Google Sheet / Excel (clipboard là TSV) và dán văn bản thường — nhận diện tự động
- [x] `.csv`/`.tsv`: UTF-8 (có/không BOM), UTF-16 (Excel "Unicode text"), tự fallback `windows-1258` (CSV Excel tiếng Việt đời cũ); mọi văn bản chuẩn hóa về NFC (windows-1258 và macOS ghi dấu dạng tổ hợp)
- [x] `.xlsx`: chọn sheet; ô ngày dạng số serial của Excel đổi đúng sang `YYYY-MM-DD` (cả hệ 1904)
- [x] `.docx`: lấy **bảng** (`w:tbl`) nếu có, không thì lấy đoạn văn (`w:p`) thành dòng
- [x] `.txt` / `.md`: bảng Markdown (`| … |`) → bảng; còn lại → dòng văn bản
- [x] `.json`: file sao lưu của app → dùng lại `importTripJson` (GĐ 4); mảng đối tượng `[{ngày, giờ, hoạt động…}]` → bảng
- [x] `.xls`, `.doc`, PDF, HEIC, ảnh → thông báo tiếng Việt chỉ cách đổi định dạng (ảnh: copy chữ bằng Google Lens / Live Text rồi dán)

**Chuẩn hóa** (`src/lib/import/*.ts` — hàm thuần, test đầy đủ)
- [x] Mô hình trung gian `ImportRow { date?, dayNumber?, startTime?, endTime?, title, placeText?, place?, note?, cost?, category, warnings[] }`
- [x] Tự đoán cột theo tiêu đề tiếng Việt/Anh, có/không dấu; bỏ qua dòng tựa đề phía trên tiêu đề; không có tiêu đề thì đoán theo nội dung cột; ô ngày trống thừa hưởng ngày của dòng trên (ô gộp)
- [x] Ngày: `10/03/2026`, `10/3`, `10-3-26`, `2026-03-10`, `5 tháng 3`, serial Excel, `Thứ 2 10/3`, `Ngày 1`/`Day 1`/`N1` (theo thứ tự so với ngày bắt đầu; `Ngày 15/3` là **ngày**, không phải "ngày thứ 15"); năm thiếu → lấy theo chuyến đích, kế hoạch vắt qua 31/12 tự sang năm sau
- [x] Giờ: `08:00`, `8h`, `8h30`, `8g30`, `8 giờ tối`, `8:30 sáng/chiều/tối`, `8pm`, `08:00–09:30`, `8h đến 10h`, `14h~16h`; `2:30 chiều - 4h` → 14:30–16:00; giờ lẻ (`25:00`) → cảnh báo
- [x] Tiền: `parseVnd` (`150k`, `1tr2`, `150.000đ`, cuối dòng `(50k)`); "miễn phí"/trống → không có; vượt trần/không hiểu → cảnh báo, không lưu số sai
- [x] Loại hoạt động đoán theo từ khóa (có/không dấu); cột "Loại" nếu có được ưu tiên; sai thì sửa ở Xem trước
- [x] Parser văn bản tự do theo dòng: tiêu đề ngày (`Ngày 1 – 10/3: Đà Lạt`, `Day 2`, `Thứ 7`, `10/3 – Hội An`) mở khối ngày; dòng `giờ + nội dung (+ chi phí)` thành hoạt động; dòng `+ …`, thụt lề, `(…)`, `Ghi chú: …` gộp vào ghi chú hoạt động trước; gạch đầu dòng chữ thường vẫn là hoạt động; chữ phía trên tiêu đề ngày đầu (tựa tài liệu) hiện nhưng bỏ chọn sẵn

**Bảng tính thực tế** (kiểm bằng 2 file mẫu thật của chủ dự án — 1 sheet Excel và 1 workbook Google Sheets 7 sheet; file mẫu **không commit**, test dựng lại cùng cấu trúc với dữ liệu giả trong `realSheets.test.ts`)
- [x] Nhiều sheet: mở sẵn sheet **giống lịch trình nhất** (có cột hoạt động + ngày/giờ), không mặc định sheet đầu; danh sách sheet ghi số dòng có nội dung thật (dòng chỉ có ô tick FALSE không tính)
- [x] Sheet thống kê theo tháng (`Cột 1 | Tháng 1…12 | Năm`) được nhận ra và chặn nhập kèm giải thích; dòng `Tổng…/Total/Cộng` bị đánh dấu "Dòng tổng cộng" và bỏ chọn sẵn; ô "Tổng" bên lề ngoài các cột đã ánh xạ không bao giờ bị đọc
- [x] Tiêu đề cột thực tế: `Thời gian bắt đầu/kết thúc`, `Hoạt động 2`/`Loại hoạt động`/`Danh mục` (→ Loại), `Vị trí`/`Mua ở` (→ Địa điểm), `Giá tiền`/`Thành tiền`/`Số tiền`, `Hạng mục`, `Đã thanh toán`/`Đã chốt`, `Thanh toán bằng`, `Link`; cột tên mơ hồ được đoán theo **nội dung** (cột toàn Ở / Di chuyển / Ăn uống → Loại; cột toàn TRUE/FALSE cạnh chi phí → Đã thanh toán)
- [x] Số kiểu Google Sheets (`3460000.0`, `2024.0`) đọc đúng; ô ngày-giờ (`2026-01-16 07:30`) cho cả ngày lẫn giờ của dòng; kết thúc khác ngày (ở 3 ngày 2 đêm) ghi chú "Đến 09/06"
- [x] Ngày: **chỉ cột Ngày** được thừa hưởng xuống các dòng dưới (ô ghi một lần mỗi khối / ô gộp); ngày lấy từ ô ngày-giờ chỉ áp cho chính dòng đó; ≥ 2 dòng trống kết thúc một khối ngày
- [x] Dòng chưa có ngày **trước** ngày đầu (đặt phòng, vé máy bay mua trước) giữ chọn và có nút **"Gán ngày"** cho cả loạt; dòng chưa có ngày **sau** lịch trình (danh sách quán muốn thử, đồ cần mang) bỏ chọn sẵn
- [x] Ô gộp (`<mergeCell>`) được trải giá trị xuống mọi ô của vùng gộp (bỏ qua vùng > 20 000 ô)
- [x] Link Google Maps trong cột Vị trí → link của hoạt động; "Khác"/"-" ở cột địa điểm không phải là địa điểm; ghi chú nhiều dòng giữ xuống dòng
- [x] **Link Google Maps đầy đủ** (`links.ts`, một đường cho mọi nguồn qua `withLinks`): hyperlink **ẩn** trong `.xlsx` (`<hyperlink r:id>` + `xl/worksheets/_rels/*.rels`, công thức `HYPERLINK("…")` của Google Sheets), cột riêng Link / Google Maps / Bản đồ / URL, link lẫn trong Vị trí / tên / ghi chú, dòng chỉ có link dưới một hoạt động (văn bản), và link ẩn khi **dán** từ Google Sheet/Excel (đọc bản HTML của clipboard bằng `DOMParser` — chỉ đọc chữ + `href`, không chèn vào trang). Link Google Maps được ưu tiên hơn link khác; link có tọa độ (`!3d…!4d…`, `?q=lat,lng`, `/@lat,lng`, kiểm phạm vi ±90/±180) → **gắn luôn tọa độ** (hiện ngay trên bản đồ, tên địa điểm lấy từ sheet); link rút gọn `maps.app.goo.gl` giữ nguyên, Xem trước có nút "Lấy tọa độ" (qua `/api/geo/resolve` sẵn có). Chỉ nhận `http(s)` có tên miền thật — `javascript:`/`data:`/có user:pass bị bỏ, cột link sai có cảnh báo
- [x] Xem trước: ô **Link Google Maps** từng dòng (xem/sửa/dán, nút Mở), trạng thái "có tọa độ" / "link rút gọn — chưa có tọa độ" / "link không chứa tọa độ"; dán link mới có tọa độ → đổi địa điểm theo
- [x] Đoán loại hoạt động trên chữ **có dấu** (không bỏ dấu thì "Bảy" = "bay", "khoai lang" = "lăng", "An House" = "ăn"); URL bị bỏ qua khi đoán; văn bản gõ không dấu chỉ dùng cụm nhiều chữ chắc chắn
- [x] **Ghi khoản đã thanh toán vào Chi tiêu** (mặc định bật khi sheet có cột Đã thanh toán): dòng có chi phí + "đã trả" → thêm Expense cùng ngày, liên kết hoạt động, hình thức thanh toán lấy từ cột "Thanh toán bằng" hoặc ghi chú ("chuyển khoản"); không ghi trùng khi nhập lại; khoản chưa trả chỉ là chi phí dự kiến. Kiểm trên file thật: tổng chi tiêu tạo ra **khớp đúng ô "Tổng"** của sheet

**Xem trước & ghi dữ liệu** (`src/features/import/*`)
- [x] Điểm vào: nút **Nhập** ở danh sách chuyến đi (thay nút nhập JSON cũ — file sao lưu vẫn nhận) và nút nhập trên header chuyến đi (gộp vào chuyến này)
- [x] Bước 1 chọn nguồn → Bước 2 ánh xạ cột (dropdown sửa được, chọn sheet, bật/tắt dòng tiêu đề, **nhớ lựa chọn theo bộ tiêu đề** — chỉ nhớ cột người dùng tự sửa, nên cột mới đoán được như Vị trí / Hoạt động 2 / Đã thanh toán không bị bộ nhớ cũ ghim về "Bỏ qua") → Bước 3 Xem trước → Bước 4 Lưu
- [x] Ô ngày **luôn hiện dd/mm/yyyy** (component `DateInput`: gõ `9/8/2026` hoặc chọn trên lịch) ở Ngày 1 là, Gán ngày, từng dòng xem trước, form chuyến đi và chi tiêu — `<input type="date">` gốc hiện theo ngôn ngữ trình duyệt (mm/dd/yyyy trên Chrome tiếng Anh)
- [x] Bảng xem trước cột rộng cố định (`table-fixed`), **Hoạt động** đứng đầu và rộng nhất, tên/địa điểm xuống 2 dòng, giờ bắt đầu/kết thúc xếp dọc, cuộn ngang thay vì bóp cột; "Gán ngày" chỉ áp cho dòng **đang chọn** chưa có ngày (danh sách quán muốn thử đã bỏ chọn giữ nguyên)
- [x] Xem trước: bảng sửa trực tiếp từng ô (ngày, giờ, tên, địa điểm, chi phí, loại, ghi chú), bỏ chọn dòng, nhãn cảnh báo (thiếu/không hiểu ngày, năm được đoán, giờ lạ, tiền không hiểu, trùng hoạt động đã có — bỏ chọn sẵn, ngoài khoảng ngày, bị cắt bớt), đếm số dòng sẽ nhập; hiện 200 dòng/lần
- [x] Đích: **chuyến mới** (tên + "Ngày 1 là" đoán từ dữ liệu, sửa được, kiểm `validateTripInput`) hoặc **gộp vào chuyến hiện có** (xếp theo ngày, chèn theo giờ; dòng ngoài khoảng ngày bị chặn hoặc tick "Nới ngày chuyến đi")
- [x] Địa điểm: tên dạng chữ → nút "Tìm tọa độ" từng dòng dùng Photon có sẵn (người dùng chọn kết quả — không tự đoán, không gửi hàng loạt); không tìm thì lưu thành dòng "Địa điểm: …" trong ghi chú
- [x] Ghi dữ liệu bằng hàm thuần `applyImport` (`src/lib/import/apply.ts`) → kiểm `tripSchema` + `LIMITS` + `validateTripInput` trước khi `insertTrip`/`updateTrip` → IndexedDB theo userId → hàng đợi sync D1 (không có đường ghi thứ hai)
- [x] **Hoàn tác lần nhập** ngay sau khi gộp (giữ bản trip trước đó trong bộ nhớ, một bước; khôi phục cũng được sync)

**Test** — `src/lib/import/normalize.test.ts`, `sources.test.ts`, `apply.test.ts`, `realSheets.test.ts` (workbook 7 sheet mô phỏng file thật), `links.test.ts` (hyperlink ẩn xlsx, `HYPERLINK()`, cột link riêng, `@lat,lng` / `?q=` / `!3d!4d`, link rút gọn, chặn `javascript:`/`data:`, dán HTML, dòng chỉ có link), `memory.test.ts` (ánh xạ đủ cột kiểu EXAMPLE, bộ nhớ chỉ giữ cột người dùng sửa, gán ngày hàng loạt), `src/features/import/PreviewTable.test.tsx`, `src/components/DateInput.test.tsx`, `src/store/sync.import.test.ts`
- [x] Unit test từng parser/chuẩn hóa với mẫu dựng trong bộ nhớ (xlsx/docx tạo bằng `fflate.zipSync` từ XML — không commit file nhị phân): TSV dán, CSV `;`, xlsx (rich text, ô ngày/giờ, 1904, sheet ẩn, công thức), docx có bảng / chỉ đoạn văn / chữ đã xóa / field code, Markdown, JSON
- [x] Edge: CSV `windows-1258` + UTF-16, chữ NFD, ô có xuống dòng/dấu phẩy, ngày serial Excel, năm vắt qua 31/12, zip bomb, XXE, file vượt cỡ, file giả đuôi, tiêu đề không dấu, dòng tựa đề, ô gộp
- [x] `applyImport` + `tripSchema`: kết quả luôn hợp lệ hoặc bị từ chối kèm lý do; gộp không đụng hoạt động có sẵn (cùng object); trùng bị bỏ; ≤ 60 ngày, ≤ 200/ngày; trip gốc không bị đổi (hoàn tác)
- [x] Sync: nhập khi offline → lưu IndexedDB đúng namespace userId → online tự đẩy lên; nhập thành chuyến mới sync như tạo mới (version 1); hoàn tác cũng được sync (engine thật)
- [x] Build: precache đo thật so với v0.4 (+1,95 KiB, không có thư viện); headless Chrome không có vi phạm CSP

**Nghiệm thu**
- [ ] Copy một vùng trong Google Sheet → dán → ra đúng ngày, giờ, hoạt động, chi phí
- [ ] Nhập `.xlsx` (Excel + Google Sheet tải về) và `.csv` tiếng Việt có dấu (UTF-8 và file Excel cũ) không lỗi font
- [ ] Nhập 2 file mẫu thật qua giao diện: đúng sheet mở sẵn, sheet thống kê bị chặn, đặt chỗ trước chuyến gán được ngày, danh sách quán muốn thử bỏ chọn sẵn, tổng Chi tiêu = ô "Tổng" của sheet
- [ ] Nhập `.docx` có bảng và `.docx` chỉ có đoạn văn; `.md`/`.txt` dạng "Ngày 1 … 08:00 …"
- [ ] Gộp vào chuyến có sẵn không làm mất/trùng hoạt động cũ; hoàn tác được
- [ ] Dữ liệu nhập lên được thiết bị khác qua sync; tài khoản khác không thấy
- [ ] Mở app lần đầu sau khi deploy: Network không tải code nhập (`assets/import-*`) cho tới khi bấm "Nhập"; file > 5 MB và file ảnh bị từ chối kèm thông báo tiếng Việt

---

## Giai đoạn 6 — Nâng cấp giao diện (UI/UX enhance)

Mục tiêu: không thêm tính năng dữ liệu — làm app **dễ dùng một tay khi đang đi**, nhất quán và đúng bản sắc "sổ tay hành trình + trạm điều phối thực địa". Thiết kế chi tiết, quy tắc màu/chữ/z-index và lý do từng điểm: [docs/ui_ux_design.md](./ui_ux_design.md) (tài liệu gốc — sửa spec trước khi đổi hướng).

**Ràng buộc:** không thêm gói, không font web, không ảnh nền; CSP giữ nguyên (không `unsafe-inline`); không đổi Worker/D1/schema; offline-first theo userId và luồng sync giữ nguyên; bản đồ giữ chuẩn chủ quyền Việt Nam (kiểm ảnh chụp vùng Biển Đông mỗi khi đụng bản đồ).

**Quy trình:** bắt đầu **sau khi PR `phase-5` đã merge** (có tag `v0.5`). Mỗi đợt một nhánh tạo từ `main` mới nhất (`phase-6-ui1` … `phase-6-ui4`), commit `phase-6: …`, **tiêu đề PR `phase-6: UI-N <tóm tắt>`** → `release.yml` tự gắn `v0.6`, rồi `v0.6.1`, `v0.6.2`, `v0.6.3` và deploy (đã chạy thử `scripts/release-tag.sh`; tránh tiêu đề `ui:` / `phase-6.1:` — merge xong không ra bản). Mô tả PR có ảnh chụp trước/sau (mobile 360×800 + desktop).

**UI-1 · Nền + Shell + Cửa ngõ & Danh sách** → `v0.6`
- [x] Token màu bằng `@theme` trong `src/index.css`: **`brand` = teal** (`brand-600` `#155e75`, theo mẫu đăng nhập — thay xanh `#2563eb` ở mọi nơi: class, marker, đường lộ trình, `theme-color`, icon PWA sinh lại) và `paper` (`#f6f3ee`); primitives `Toast` (+ Hoàn tác, `store/toast.ts`), `EmptyState`. *`Button`/`Chip`/`MoneyInput` để UI-3 khi làm lại các form — chưa có chỗ dùng mới ở UI-1*
- [x] `Z.bottomNav`, `Z.toast` trong `src/lib/z.ts`; banner xung đột/dữ liệu lỗi dùng `Z` thay `z-[45]`/`z-40` viết tay
- [x] Mobile: thanh tab chuyến đi xuống đáy (safe-area, `viewport-fit=cover`), FAB "+ Chi tiêu" ngay trên thanh, ẩn ở tab Chi tiêu và khi có xung đột; desktop giữ tab trên
- [x] Trạng thái đồng bộ chuyển vào header (`SyncStatus`), bấm được → lần đồng bộ xong + số chuyến chờ gửi + "Đồng bộ ngay" (`syncNow`, tắt khi offline kèm lý do); dải "Đang offline" đóng được. *Menu ⋯ ở header chuyến không cần: header chỉ còn ← · tên · Nhập · trạng thái · tài khoản*
- [x] Tên "Sổ Tay Hành Trình" (title, manifest `name`/`short_name` "Sổ Tay"); đăng nhập **theo mẫu của chủ dự án**: ảnh phong cảnh Hà Giang (Pexels, tự host `public/img/`, không precache) + la bàn + 3 chip, thẻ form tab gạch chân, "Chưa có tài khoản? Đăng ký ngay", nhãn "Bảo mật & Offline"; chỉ **tên đăng nhập** (không email); 429 nói rõ "tạm khóa khoảng 15 phút"; lời nhắc cài PWA từ lần mở thứ 2 (Android có nút cài, iOS hướng dẫn), đóng vĩnh viễn được
- [x] Danh sách chuyến nhóm Đang đi (Ngày N/M, việc tiếp theo, đã chi, "Mở Hôm nay") / Sắp tới (còn N ngày, hành lý x/y) / Đã qua (thu gọn, đã chi); rỗng có 2 lối Tạo / Nhập; hành động phụ vào menu ⋯; nhân bản có Hoàn tác
- [x] Test `src/components/ui1.test.tsx` (toast + hoàn tác, panel đồng bộ, dải offline, nhóm theo pha, menu ⋯, màn đăng nhập, lời nhắc cài); ảnh chụp 390 px + desktop đã kiểm; precache 14 entry, +26 KiB code (ảnh không vào precache)
- [ ] **Nghiệm thu:** một tay trên 360 px không gì bị che; chế độ máy bay hiện đúng trạng thái + số thay đổi chờ; người mới tạo/nhập chuyến đầu không cần hướng dẫn; tên PWA đúng trên máy cài mới (máy đã cài đổi chậm — Android vài giờ–vài ngày, iOS phải cài lại)

**UI-2 · Hôm nay + Lịch trình & Bản đồ** → `v0.6.1`
- [x] Hôm nay: thẻ "Tiếp theo" (`pickNext`: đang diễn ra → sắp tới theo giờ → không giờ "Trong ngày" → trễ; giờ lớn `tabular-nums`, "(còn X phút)"), nút Chỉ đường / Đã đi / Bỏ qua cao 48 px ở nửa dưới thẻ (Chỉ đường mở cả link rút gọn khi chưa có tọa độ), Đã đi / Bỏ qua có toast Hoàn tác, nút "Ghi chi phí cho …" (điền sẵn loại + liên kết — xong mục còn mở của GĐ 3); "Còn lại hôm nay" xếp theo giờ (không giờ xếp sau), "Đã xong" thu gọn; hết việc → một dòng "Xong ngày N — ngày mai bắt đầu HH:MM … · Đã chi hôm nay"
- [x] Lịch trình: thanh ngày có chấm hôm nay + tự cuộn (giữa) + "Trống" mờ; tay kéo ⋮⋮ 44×44 px (kéo chỉ từ tay kéo — đã đúng từ trước, giữ nguyên); ghi chú/nhật ký thu 1 dòng, "Xem thêm" mở; nút "Chi phí" trên thẻ; ngày trống dùng `EmptyState` (Thêm hoạt động / Nhập vào ngày này — mở hộp nhập với ô "Gán ngày" điền sẵn ngày đó); mobile có dòng "N/M điểm trên bản đồ · X chưa có tọa độ · Xem bản đồ →"; dưới bản đồ liệt kê điểm chưa có tọa độ với "Mở link" / "Tìm tọa độ" (mở form hoạt động có ô tìm địa điểm)
- [x] **Giữ công tắc Lịch trình ↔ Bản đồ trên mobile** (không nhúng bản đồ thu gọn — nuốt cuộn, tốn pin); code bản đồ (`src/features/map`, `lib/maps.ts`) **không đổi** ở UI-2
- [x] Test `src/features/today/ui2.test.tsx` (thứ tự/chọn "Tiếp theo"/đếm ngược/ngày mai, thẻ Tiếp theo + Hoàn tác + link rút gọn + xong ngày, thanh ngày, tay kéo + thu gọn ghi chú + Chi phí, tóm tắt bản đồ + điểm chưa tọa độ, ngày trống); hộp thoại có `aria-labelledby` theo tiêu đề (trình đọc màn hình đọc được tên); ảnh chụp 390 px + desktop đã kiểm; precache 14 entry
- [ ] **Nghiệm thu (tay):** kịch bản trước/đang/sau chuyến trên điện thoại; kéo thả không nhầm khi cuộn; ảnh chụp vùng Biển Đông trên bản đồ không đổi (cần đăng nhập — chưa chụp tự động)

**UI-3 · Chi tiêu + Đặt chỗ + Hành lý** → `v0.6.2`
- [x] Primitives `Button` (primary/secondary/ghost/danger, loading, focus ring — class gom về `components/ui.ts`), `Chip`, `MoneyInput` (`parseVnd` + "= 1.500.000đ" ngay dưới ô; dùng cho chi tiêu, ngân sách, giá đặt chỗ). `Sheet` không cần ở đợt này (form ghi chi là `Dialog` neo đáy sẵn) — vẫn ở T5
- [x] Chi tiêu: đầu tab chỉ 3 con số (Đã chi · Còn lại/Đã vượt · Hôm nay) + thanh ngân sách (vàng 80%, đỏ vượt — logic cũ) + nút "Ghi chi tiêu" (trước đây tab có khoản chi thì không còn nút thêm); báo cáo GĐ 4 thu vào "Xem báo cáo" (mở sẵn khi chuyến đã qua), số liệu từ đúng các hàm `expenseStats` cũ; form ghi chi: ô tiền đầu tiên tự focus (sửa thêm `Dialog` focus `data-autofocus` sau `showModal`), danh mục là hàng nút icon, nhớ hình thức trả, nút Lưu dính đáy sheet, toast "Đã ghi 50.000đ · Hoàn tác"; nhãn "từ file" (trường tùy chọn `Expense.source = 'import'` — thêm vào type + `tripSchema`, không migration, test worker xác nhận trip cũ vẫn hợp lệ)
- [x] Đặt chỗ: nhóm Sắp tới / Đã qua theo giờ Việt Nam (`splitBookings`, khách sạn đang ở vẫn là Sắp tới), thẻ cuống vé (giờ đi → đến cỡ lớn, khách sạn "Nhận phòng 14:00 · Trả 12:00 · N đêm"), mã đặt chỗ `font-mono` cỡ lớn + nút "Chép" 44 px (clipboard + fallback, báo "Đã chép" / hướng dẫn chép tay khi lỗi)
- [x] Hành lý: tiến độ "x/y" dính đầu khi cuộn; món đã tick xuống cuối nhóm + mờ; ô thêm dính đáy (mobile: cố định ngay trên thanh tab, `Z.dockedBar` dưới banner xung đột; FAB nâng lên trên ô; desktop: sticky), Enter/+ thêm tiếp không mất focus; áp mẫu báo "Thêm N món, M món đã có" + Hoàn tác; ô tick/xóa 44 px
- [x] Test `src/features/expenses/ui3.test.tsx` (13) + `worker/expenseSource.test.ts` (2); kiểm Chrome headless trên D1 local (user thử, xóa dữ liệu sau khi chạy): ghi 1 khoản = FAB · gõ "50k" · 1 loại · Ghi lại ≈ 1 s thao tác máy, ô tiền có focus ngay; chép mã ra clipboard thật; hit-test ô thêm / FAB / thanh tab không che nhau (390 + 1280 px); không tràn ngang ở 360 px; precache 14 entry, 2252 KiB (+14 KiB)
- [ ] **Nghiệm thu (tay):** ghi 1 khoản < 10 giây; số liệu khớp GĐ 4; chép mã đặt chỗ được trên điện thoại

**UI-4 · Nhập lịch trình trên mobile** → `v0.6.3`
- [x] Primitive `Sheet` (`src/components/Sheet.tsx`, đóng backlog T5): `Dialog` neo đáy + tay cầm phía trên tiêu đề (khe `top` mới của `Dialog`), kéo tay cầm xuống > 80 px thì đóng, kéo ngắn thì bật lại, nút ✕ giữ song song; chỉ tay cầm bắt cử chỉ nên cuộn nội dung không bị chiếm; độ dời đặt qua CSSOM (CSP không đổi)
- [x] Thanh bước `① Nguồn › ② Cột › ③ Xem trước` (`ImportSteps.tsx`): bước đã qua là nút quay lại, bước hiện tại `aria-current="step"`, bước sau chỉ là chữ (không nhảy tới); "② Cột" chỉ có với nguồn bảng — dán văn bản / Word đi thẳng ① → ③ (số giữ theo luồng đầy đủ). Quay lại ② giữ nguyên ánh xạ cột; sửa ở ③ sẽ tính lại khi xem trước lần nữa
- [x] Mobile (< `lg`): xem trước dạng thẻ (`PreviewCards.tsx`) — ô tick 44 px · tên đậm · thứ + `dd/mm/yyyy` · giờ · địa điểm + chip "có tọa độ" / "chưa có tọa độ" / "link Maps, chưa tọa độ" · chi phí + "đã trả" · loại · chip cảnh báo; bấm thẻ → Sheet "Sửa dòng" đủ trường (tên, ngày, giờ, địa điểm + Tìm tọa độ, link Maps, chi phí `MoneyInput` + đã trả, loại, ghi chú, nhập/không), Lưu áp dụng — ✕ / kéo xuống bỏ nháp. Desktop giữ nguyên `PreviewTable`; hai chế độ nhận cùng mảng rows và cùng `onChange(key, patch)`
- [x] Lọc nhanh "Tất cả N · Có cảnh báo M · Bỏ chọn K" (`Button` primary/secondary + `aria-pressed`), áp dụng cho cả thẻ lẫn bảng; lọc rỗng → "Xem tất cả"
- [x] Tóm tắt trước khi lưu (dính đáy dialog cùng nút Nhập): "Nhập 27 hoạt động vào 3 ngày · 24 khoản chi 5.055.000đ · 2 điểm có tọa độ" (+ "bỏ qua N dòng trùng/đầy ngày") — tính bằng **chạy thử chính `applyImport`** trên đúng rows/đích/tùy chọn (`features/import/summary.ts`), nên không thể lệch kết quả ghi; không ghi được thì hiện lý do và khóa nút. Parser (`src/lib/import/`) không đổi
- [x] Test `src/features/import/ui4.test.tsx` (12): thanh bước (quay lại ②/①, không nhảy tới, văn bản ① → ③), thẻ đủ trường, lọc đếm/lọc đúng, Sheet sửa + Lưu / ✕ bỏ nháp, tóm tắt = `applyImport`, desktop giữ bảng, "Nhập vào ngày này" vẫn neo đúng ngày (fix UI-2), Sheet kéo đóng / bật lại / ✕. Chrome headless trên D1 local với EXAMPLE.xlsx: 390 px **không cuộn ngang** (`scrollWidth` = `clientWidth` = 390, cả khi lọc), sửa 1 dòng bằng Sheet, dữ liệu ghi ra **giống hệt** lần nhập trên 1280 px (so từng hoạt động + khoản chi), tóm tắt khớp số đã ghi. Precache 14 entry, 2252,68 KiB (+0,3 KiB); `Sheet`/thẻ nằm trong chunk `import-ImportDialog` (49 → 62 KB, ngoài precache)
- [ ] **Nghiệm thu (tay):** nhập file EXAMPLE trên điện thoại không cuộn ngang; kết quả giống bản desktop

### Tồn đọng & bug ghi nhận trong GĐ 6 (chưa xếp đợt — fix ở phase/PR riêng)

Ghi lại khi làm UI-1…UI-4 để **không trộn vào đợt đang làm**. Khi xếp vào một đợt/phase thì chuyển mục đó sang checklist của đợt và gạch ở đây. Mã: **T** = tồn đọng (chưa làm), **B** = bug/nợ kỹ thuật.

**Tồn đọng (đã có trong spec nhưng chưa làm)**
- [x] **T1 · Bảng Lịch trình desktop cố định cột** (`ActivityTable`, `table-fixed`, cột tên rộng nhất — như bảng Xem trước GĐ 5). Spec §5.2 ⏳. Ưu tiên thấp: bảng hiện vẫn dùng được. — **✅ v0.7 (PR polish UI toàn diện):** `table-fixed` + `colgroup`, cột "Hoạt động" rộng nhất; 1280/1440 không cuộn ngang, 1024 cuộn trong khung bảng.
- [ ] **T2 · Ảnh chụp tự động vùng Biển Đông** để nghiệm thu bản đồ mỗi đợt. Hiện chỉ kiểm tay vì cần đăng nhập. Hướng làm: script tạo tài khoản thử trên D1 **local** (không đọc/ghi secret ra ngoài) + chụp headless — hoặc trang thử nội bộ chỉ nạp `TripMap` với style VN. Bắt buộc trước bất kỳ thay đổi nào ở `src/features/map`.
- [x] **T3 · Đếm ký tự mật khẩu "12/12 ✓"** ở Tạo tài khoản / Đặt lại mật khẩu thay cho gợi ý tĩnh (spec §3.1 ⏳, từ UI-1). — **✅ v0.7 (PR polish UI toàn diện):** "7/12" → "12/12 ✓" ở Tạo tài khoản / Đặt lại; luật chỉ ≥ 12 ký tự; lỗi 400 của máy chủ hiện ở đúng ô (issue #17).
- [x] **T4 · Trạng thái trước khi vào app** (spec §3.2, chưa thuộc đợt nào): máy chủ lỗi → nút "Mở dữ liệu trên máy" khi có phiên cache; skeleton danh sách chuyến lúc tải lần đầu; câu riêng khi phiên hết hạn (401) "thay đổi chưa đồng bộ vẫn còn, đăng nhập lại để gửi lên". — **✅ v0.7 (PR polish UI toàn diện):** máy chủ lỗi + có tài khoản trên máy → "Mở dữ liệu trên máy"; skeleton danh sách chuyến; 401 giữa chừng → câu riêng ở màn đăng nhập.
- [x] ~~**T5 · Primitive `Sheet`**~~ — xong ở UI-4 (`src/components/Sheet.tsx`, dùng cho "Sửa dòng" ở xem trước nhập trên mobile).

**Bug / nợ kỹ thuật**
- [ ] **B1 · Test `worker/auth.test.ts` "P2: junk attempts … never lock out a real user" timeout 5 s trên máy dev** (PBKDF2 600k vòng × nhiều lần). Có sẵn trên `main` (đã kiểm khi stash UI-2), không do GĐ 6; làm `npm run check` local đỏ. Hướng sửa: tăng timeout riêng cho test đó (`it(..., 30_000)`) hoặc giảm số lần thử trong test — **không** giảm số vòng PBKDF2 của code thật. PR riêng, tiêu đề **`test: …`** (chỉ test — không ra tag, không deploy; xem "Chia đợt" dưới). *Vẫn gặp khi chạy `npm run check` ở UI-3 (1 lỗi / 559 test, cùng test này) — không sửa trong đợt UI.*
- [x] ~~**B2 · Giả lập jsdom rải rác trong từng file test**~~ — xong ở UI-3: `src/test/jsdom.ts` (`stubMatchMedia`, `stubDialog`), dùng ở `ui2.test.tsx` và `ui3.test.tsx` (helper gọi trong `beforeEach`, không đổi cấu hình Vitest chung).
- [ ] **B3 · Bẫy khi viết test với `act()`**: `updateTrip` trả về Promise (ghi IndexedDB) — `act(() => undo())` trả Promise đó ra ngoài làm `act` bị coi là async không await, **mọi render sau trong file thành rỗng**. Luôn viết `act(() => { undo(); })`. Ghi vào tài liệu test (hoặc bọc `updateTrip` để không trả Promise ra UI).
- [x] **B4 · Màn Hôm nay pha "trước chuyến" còn gradient sky → indigo** (màu cũ), lệch token `brand` của GĐ 6. Đổi sang `from-brand-600 to-brand-800` như pha "đang đi". (Pha "sau chuyến" slate — giữ.) — **✅ v0.7 (PR polish UI toàn diện):** `from-brand-600 to-brand-800`, icon `text-brand-600`.
- [x] **B5 · Chữ tràn dòng trên màn 360–390 px** (thấy trong ảnh chụp UI-2): hàng nút của thẻ Lịch trình (Google Maps · Chỉ đường · Chi phí · Sửa) rớt "Sửa" xuống dòng 2; dòng tóm tắt bản đồ "N/M điểm… · X chưa có tọa độ" xuống 2 dòng. Không hỏng chức năng — gom lại khi làm polish (rút gọn nhãn / chỉ icon + `aria-label`). — **✅ v0.7 (PR polish UI toàn diện):** nút thẻ chỉ icon + `aria-label` dưới `sm` (vùng chạm 44 px), chi phí lên dòng đầu; tóm tắt bản đồ "N/M điểm · X chưa tọa độ" một dòng. Đo `scrollWidth` 360/390: không tràn.
- [ ] **B6 · Hai điểm mount `ImportDialog` trong `TripPage.tsx`** (review UI-2): nút FileUp ở header (không `defaultDate`) và nút "Nhập vào ngày này" ở ngày trống (có `defaultDate`) mỗi chỗ giữ một state `importing` riêng. Đúng chức năng, chỉ trùng lặp — gom về một state `importing: { defaultDate?: string } | null` khi đụng lại TripPage.
- [x] **B7 · `autoFocus` trong các hộp thoại khác có thể không ăn** (thấy khi làm UI-3): React gọi focus lúc `<dialog>` còn đóng, `showModal()` chạy sau. UI-3 đã thêm `data-autofocus` (Dialog focus sau `showModal`) và chỉ dùng cho ô tiền của form ghi chi. Chưa kiểm các form khác (tên chuyến, tên đặt chỗ, hoạt động…) — kiểm trên Chrome/Safari thật rồi gắn `data-autofocus` nếu cần. — **✅ v0.7 (PR polish UI toàn diện):** `data-autofocus` cho mọi hộp thoại (xác nhận, đặt chỗ, ngày, chuyến, hoạt động mới); kiểm 4 hộp trên Chrome headless.
- [x] **B8 · Toast che ô thêm món trên desktop ~5 s** sau khi áp mẫu hành lý (toast `lg:bottom-6` giữa màn trùng ô thêm dính đáy). Tạm thời, có nút ✕; có thể nâng toast trên desktop khi ở tab Hành lý. Ưu tiên thấp. — **✅ v0.7 (PR polish UI toàn diện):** toast nâng `lg:bottom-24` khi ở tab Hành lý (`raiseToasts`).
- [x] **B9 · Thanh lọc ở tab Chi tiêu hiện thanh cuộn ngang** trên 360–390 px (3 `select` tràn, `overflow-x-auto`). Có từ trước UI-3 — gom vào polish cùng B5. — **✅ v0.7 (PR polish UI toàn diện):** bộ lọc thành lưới 2 cột + "Xóa lọc", không cuộn ngang ở 360/390.
- [x] **B10 · Quay lại ② Cột / ① Nguồn từ ③ Xem trước bỏ các sửa đã làm ở xem trước** (thấy khi làm UI-4): rows được dựng lại khi bấm "Xem trước" lần nữa — đúng logic (ánh xạ cột có thể đã đổi) nhưng không báo trước. Polish: hỏi "Bỏ N chỗ đã sửa?" khi đã có sửa, hoặc giữ sửa theo `key` nếu ánh xạ không đổi. — **✅ v0.7 (PR polish UI toàn diện):** **giữ sửa** khi dựng lại ra y hệt (cùng nguồn + cùng ánh xạ cột, so nội dung theo vị trí vì `key` sinh mới mỗi lần); khác mà đã có sửa → hỏi "Bỏ N chỗ đã sửa?" (Hủy ở lại bước hiện tại — đặt lại cột như cũ là lấy lại sửa).
- [ ] **B11 · Tóm tắt trước khi lưu chạy thử `applyImport` (gồm `tripSchema.safeParse`) mỗi lần rows đổi** — gõ từng ký tự ở bảng desktop với file gần trần 2 000 dòng có thể khựng. Chưa đo được chậm với EXAMPLE (39 dòng); nếu có thì debounce hoặc tính khi rời ô.
- [ ] **B12 · `useMemo` của tóm tắt nhập tắt lint `exhaustive-deps`** (`ImportDialog.tsx`, review PR UI-4): phụ thuộc hiện đủ (`rows`, `targetKey`, `paidAsExpenses`), nhưng thêm trạng thái mới ảnh hưởng đích mà quên đưa vào `targetKey` thì tóm tắt lệch. Gom việc tạo `target` vào một `useMemo` riêng rồi bỏ dòng tắt lint (gộp được với B11).
- [x] **B13 · Chip "chưa có tọa độ" hiện cho mọi link** (`PreviewCards.tsx`, review PR UI-4), kể cả link không phải Google Maps (trang đặt phòng…), dễ hiểu nhầm là cần tìm tọa độ. Chỉ hiện chip khi có tên địa điểm hoặc link Maps. — **✅ v0.7 (PR polish UI toàn diện):** chip tọa độ chỉ khi có tên địa điểm hoặc link Maps.
- [x] **B14 · Đổi cỡ màn qua mốc `lg` khi đang xem trước nhập** (xoay máy, kéo cửa sổ) chuyển bảng ↔ thẻ: số đang gõ dở trong ô Chi phí của bảng (chưa rời ô) bị mất. Ít gặp (review PR UI-4). — **✅ v0.7 (PR polish UI toàn diện):** ô Chi phí gõ dở trong bảng được ghi (như rời ô) khi bảng bị gỡ lúc qua mốc `lg`.
- [x] **B15 · Bộ lọc "Bỏ chọn": tick lại một dòng thì dòng biến mất ngay khỏi danh sách** — đúng logic lọc nhưng gây bất ngờ (review PR UI-4). Polish: giữ dòng vừa đổi trong danh sách tới khi đổi bộ lọc, hoặc báo "Đã chọn lại · Hoàn tác". — **✅ v0.7 (PR polish UI toàn diện):** **giữ dòng vừa đổi** trong danh sách tới khi đổi bộ lọc (áp dụng cả "Có cảnh báo"); không dùng toast Hoàn tác — bớt UI, số đếm trên nút vẫn đúng.
- [x] **B16 · `npm audit` đỏ vì `cross-spawn` 7.0.6 (critical, GHSA-ghv9-86vm-4v8m)** — **xong 01/12/2026 ở PR #25** (`cross-spawn` 7.1.2, `chore(deps):` không tag; **ngoại lệ quy tắc 7 ngày** do chủ dự án chọn để gỡ chặn deploy). Ghi chú gốc: thấy khi làm fix #23 (01/12/2026), không do code: gói gián tiếp của `eslint` và `workbox-build → glob → foreground-child`, chỉ dùng lúc dev/build, không vào bundle production. Bản vá (7.1.2 / 8.0.0) phát hành 29/11/2026 — **chưa đủ 7 ngày** theo quy tắc `--before`. Từ **06/12/2026**: `npm update cross-spawn --before=2026-12-06` (hoặc `overrides`) trong PR riêng tiêu đề **`chore(deps): …`** (gói dev — không ra tag, không deploy), kiểm `npm ls cross-spawn` + `npm run check` + audit. Phải merge **trước** fix #23 (audit đỏ chặn deploy). Tới lúc đó CI audit đỏ trên mọi nhánh, kể cả `main`.
- [x] **Nghiệm thu fix #23** — **xong 01/12/2026 tại v0.7**: sau deploy v0.7, máy đang mở bản cũ hiện thanh "Có bản mới · Tải lại / Để sau" thay vì trắng trang (desktop, ảnh chụp xác nhận); "Tải lại" lên v0.7 mượt, prompt biến mất; PWA điện thoại kiểm chứng tương tự. Chủ dự án xác nhận test đạt. Hệ thống miễn nhiễm trắng-trang-sau-deploy từ đây.

- [x] **B17 · Sheet "Sửa dòng" (thẻ xem trước nhập) mất nháp khi qua mốc `lg`** (thấy khi làm B14): đang mở Sheet mà xoay máy tính bảng / kéo rộng cửa sổ thì thẻ → bảng, Sheet đóng, nháp mất (đúng nghĩa "chưa Lưu" nhưng bất ngờ). B14 chỉ xử lý ô Chi phí của bảng. Ít gặp. — **✅ v0.7 (PR polish UI toàn diện):** hộp nhập giữ trạng thái "đang sửa dòng nào"; Sheet đang mở thì giữ chế độ thẻ kể cả trên màn rộng, đóng Sheet mới chuyển sang bảng — nháp không mất.
- [x] **B18 · Sửa Chi phí trong bảng xem trước ghi cảnh báo của đích (`duplicate` / `out-of-range`) vào dòng gốc** (`PreviewTable.costPatch`, thấy khi làm B14; Sheet thẻ đã lọc từ review UI-4). Hậu quả đã thử: dòng trùng **không** bị nhập trùng (`applyImport` vẫn bỏ qua), nhưng tóm tắt đổi "bỏ chọn" → "bỏ qua dòng trùng" và cảnh báo bị ghim nếu sau đó đổi đích. Sửa: lọc 2 cảnh báo này như `PreviewCards`. Gom vào đợt polish import. — **✅ v0.7 (PR polish UI toàn diện):** `patchRow` lọc `duplicate` / `out-of-range` cho mọi trình sửa (bảng, thẻ, link) — dòng trùng sửa xong vẫn tự bỏ tick, đổi đích không còn cảnh báo cũ.
- [x] **B19 · Tên khoản chi trong danh sách Chi tiêu bị cắt ở 360 px** (có từ trước, thấy khi đo B9) — chỉ thấy phần đầu tên; cân nhắc xuống 2 dòng. — **✅ v0.7 (PR polish UI toàn diện):** dưới `sm` chip loại xuống dòng phụ (cạnh hình thức trả), tên tối đa 3 dòng (2 từ `sm`); đo 360 px: cột tên 57 → 134 px, tên 45 ký tự hiện đủ, không tràn.
- [x] **Kiểm "Chờ gửi" / "Xung đột phiên bản" thấy khi chạy QA tự động** (01/12/2026): **không phải lỗi app.** Tái hiện trên Chrome headless + D1 local: chuyến tạo qua API rồi chỉ mở xem, đổi Thẻ/Bảng, đổi tab → **0 request ghi**, version trên server giữ nguyên, badge "Đã lưu". Hiện tượng cũ do kịch bản QA PUT/DELETE thẳng lên server sau lưng app trong lúc app cũng sửa chính các chuyến đó (đổi giờ khi thử `TimeInput`) → 409/410 đúng thiết kế.
- [x] **B20 · `npm audit` đỏ vì `ws` ≤ 8.22.2 (high, GHSA-37g9-w4hg-h9qr)** — thấy 03/12/2026 khi làm PR kiểm soát phiên; advisory mới, không do code: gói gián tiếp của `wrangler` / `miniflare` / `@cloudflare/vite-plugin` (ghim cứng 8.21.0 / 8.22.0), chỉ dùng lúc dev/build. Chặn CI + bước audit của `deploy.yml` trên mọi nhánh. **Xong ở PR `chore(deps)` này:** `overrides` `ws` `^8.23.0` → 8.23.0 (phát hành 12/11 — **đủ 7 ngày**, cài bằng `--before=2026-11-26`, không cần ngoại lệ). Không dùng gợi ý của `npm audit fix --force` (hạ `@cloudflare/vite-plugin` xuống 0.1.1). Kèm workflow **Audit watch** (dưới) để lần sau biết trước khi deploy bị chặn.
- [x] **Audit watch** (`.github/workflows/audit-watch.yml` + `scripts/audit-report.mjs`): mỗi sáng 08:00 chạy đúng `npm audit --audit-level=high` như deploy; có high/critical → mở **một** issue nhãn `security-audit` (bảng gói · advisory · ai kéo vào · gợi ý sửa), danh sách đổi → cập nhật + comment, sạch → tự đóng. Chạy tay được ở Actions → Audit watch → Run workflow.

**Chia đợt sửa & số phiên bản (chốt 01/12/2026; sửa cùng ngày: đợt 4 ra `v0.7` theo quyết định chủ dự án, GĐ 7 cũ (AI) gộp vào GĐ 9)**. Chỉ PR người dùng thấy thay đổi mới ra tag; việc thuần test / gói dev / tài liệu dùng tiền tố không ra bản (`release-tag.sh`: chỉ `phase-N:` / `fix:` / `hotfix:` gắn tag và deploy).

| # | PR (tiêu đề) | Gồm | Tag |
| :--- | :--- | :--- | :--- |
| 1 | ✅ `chore(deps): bump cross-spawn` — PR #25, merge 01/12 (ngoại lệ 7 ngày) | B16 | — |
| 2 | ✅ `fix: white screen after deploy - prompt before activating new service worker` | issue #23 | **v0.6.4** |
| 3 | `test: …` (lúc nào cũng được) | B1, B3 (ghi chú `act()` vào tài liệu test) | — |
| 4 | `phase-7: comprehensive UI polish — login, time picker, dialogs, overflow & interaction fixes` | T1, T3, T4, B4, B5, B7, B8, B9 + import B10, B13, B14, B15, B17, B18 + B19 + issue #4, #5, #10, #11, #12, #16, #17, #19, #20 | **v0.7** — cũng là lần nghiệm thu fix #23 |
| 5 | `fix: polish import …` | B11, B12, B6 | **v0.7.1** |

- **Bằng chứng đợt 4 (nhánh `polish-ui-gd6`, 01/12/2026):** `npm run check` 671/671 test xanh (58 file); `npm audit --audit-level=high` qua (còn 4 moderate đã chấp nhận); precache 14 entry **2282,34 KiB** (+18,5 KiB so với 2263,86 sau v0.6.4 — `TimeInput`, kiểm form đăng nhập, skeleton); `import-ImportDialog` 62,5 KB (ngoài precache). Chrome headless 360/390/1280: không tràn ngang (đo `scrollWidth`), focus đầu hộp thoại, trống quay giờ bắt đúng hàng, hộp "Bỏ N chỗ đã sửa?" nằm trên hộp nhập.
- Gộp theo khu vực thay vì mỗi mục một bản: từ sau #23 mỗi lần deploy người dùng thấy thanh "Có bản mới" một lần.
- **Từ `v0.7` không dùng tiêu đề `phase-6:` / `phase-7:` cho việc sửa nữa** — `phase-6:` sẽ gắn `v0.6.N` lên commit mới hơn `v0.7` (số đảo thứ tự), `phase-7:` lại ra `v0.7.N` như `fix:`. Mọi bản sửa sau v0.7 (đợt 3, 5, các tồn đọng) dùng `fix: …` → `v0.7.x`, ghi "backlog GĐ 6/7" trong mô tả PR. GĐ 9 mở bằng `phase-9: …` → `v0.9`.
- Không đổi tên tag cũ (deploy / rollback / message Cloudflare dựa vào tên tag). `v1.0` để dành cho lúc nghiệm thu thật (script hiện chỉ biết `v0.*`).

---

### Kiểm soát phiên đăng nhập (chốt 03/12/2026 — một PR `fix: …`, ra v0.7.x)

Xuất phát từ quan sát của chủ dự án: lâu không vào app vẫn thấy đúng chỗ cũ, cảm giác "không bao giờ thoát". Phân tích: phiên 30 ngày **tự gia hạn khi còn dưới 7 ngày** (`RENEW_WITHIN_MS`) nên người dùng thường xuyên không bao giờ hết hạn — chỉ ai **30 ngày liền không mở app lúc có mạng** mới bị đưa về đăng nhập. Nguyên tắc then chốt của offline-first: **không bao giờ khóa dữ liệu local** — "hết phiên" chỉ nghĩa là ngừng đồng bộ, dữ liệu trên máy vẫn mở được (T4). Lớp khóa thật của máy cá nhân là khóa màn hình hệ điều hành.

- [x] **S1 · "Thoát trên các thiết bị khác"** trong menu tài khoản — ca nguy hiểm nhất: mất máy / quên thoát trên máy lạ. Tăng `token_version` (cơ chế sẵn có của đặt lại mật khẩu) và cấp lại cookie mang `tv` mới cho **chính phiên đang bấm** — máy đang dùng không bị đá. Máy khác về màn đăng nhập ở lần đồng bộ kế tiếp (máy đang offline: khi có mạng lại), dữ liệu chưa đồng bộ của chúng không mất (T4). — **✅ v0.7.x (PR này):** `POST /api/auth/logout-others` tăng `token_version` và cấp lại cookie (giữ lựa chọn ghi nhớ) cho chính phiên đang bấm — đúng một `Set-Cookie`; mục "Thoát trên các thiết bị khác" trong menu tài khoản (hỏi xác nhận, toast kết quả, tắt khi offline, lỗi không đăng xuất máy này). Kiểm trên D1 local: B → 401, cookie cũ của A → 401, cookie mới của A → 200.
- [x] **S2 · Ô "Ghi nhớ trên máy này"** ở form Đăng nhập, mặc định bật. Tắt (máy dùng chung): cookie không `Max-Age` (hết khi đóng trình duyệt), cờ `rm` trong token để **gia hạn trượt không biến phiên thành 30 ngày**, và tài khoản trên máy được đánh dấu "không ghi nhớ" → **không bao giờ mở offline / "Mở dữ liệu trên máy"** nếu chưa được máy chủ xác nhận phiên. Pin tài khoản vẫn ở `localStorage` (không dùng `sessionStorage`: theo từng tab, tab mới sẽ chạy namespace `anon` trong khi đã đăng nhập). — **✅ v0.7.x (PR này):** ô "Ghi nhớ trên máy này" (mặc định bật, chỉ ở Đăng nhập); `remember:false` → token `rm:false`, cookie không `Max-Age`, gia hạn và logout-others giữ nguyên; token cũ không `rm` vẫn là "ghi nhớ". Cờ `travel-planner:ephemeral` cạnh pin tài khoản (vẫn localStorage): không vào offline, không "Mở dữ liệu trên máy", 401 lúc mở → quên pin (IndexedDB không tự xóa). Chrome headless: không ghi nhớ + mất mạng + tải lại → màn đăng nhập "Đang không có mạng — cần mạng để đăng nhập."; có ghi nhớ → vào app.
- [x] **S3 · Quay lại sau lâu thì về trang phù hợp** — vắng mặt > 12 giờ mà đang ở `/trip/…`: đúng một chuyến đang diễn ra → mở chuyến đó (TripPage đã tự chọn tab Hôm nay cho chuyến đang đi), còn lại → danh sách chuyến. Áp dụng cả khi **tải lại** lẫn khi **PWA quay lại từ nền** (trường hợp hay gặp nhất trên điện thoại); bỏ qua nếu đang mở hộp thoại. Mở PWA từ icon vốn đã vào `/` (`start_url`). — **✅ v0.7.x (PR này):** `lib/freshStart.ts` (ngưỡng 12 giờ) + hook `useFreshStart` trong `App`: lúc mở (đọc mốc cũ trước khi ghi) và khi PWA quay lại từ nền; đúng một chuyến đang đi → chuyến đó, còn lại → danh sách; bỏ qua khi đang có hộp thoại mở. Mốc lưu theo user khi ẩn / `pagehide`.
- [ ] **S4 (tùy chọn, chưa làm) · Trần tuyệt đối của phiên** — ví dụ 90 ngày kể từ lần đăng nhập dù vẫn gia hạn đều, để phiên không sống vô hạn. Chỉ làm khi chủ dự án muốn chặt hơn sau khi có S1–S3.
- [x] **S5 · Xóa chú thích case-sensitive ở form auth** (chốt 03/12/2026; ✅ làm 04/12/2026 cùng đợt làm lại form đăng nhập — phần polish nút Thoát trong menu tài khoản xong ở đợt polish giao diện app cùng ngày): xóa hẳn hint "Phân biệt chữ hoa/thường — gõ đúng như lúc tạo tài khoản" ở form đăng nhập; xóa cụm "(phân biệt chữ hoa/thường)" ở hint tạo tài khoản (cụm này còn gây nhập nhằng vì dấu `-` cuối danh sách ký tự trông như gạch ngăn cách); KHÔNG giữ lại cả trong câu báo lỗi đăng nhập — chủ dự án chấp nhận đánh đổi ca "gõ đúng mà bị từ chối" không có gợi ý. Gom chung PR với polish màu nút Thoát trong menu tài khoản (đỏ/slate đang ngược mức nguy hiểm + chữ "trên máy này" rớt dòng — review v0.7.3).
- ✖ **Không làm: tự khóa app sau X phút không dùng** — offline sẽ không mở được lịch trình, phá lý do app tồn tại. Nếu sau này thật sự cần thì cân nhắc khóa PIN local kiểu Zalo ở GĐ 9.

---

### Đổi tên "Sổ Tay Kế Hoạch" (04/12/2026 — PR `fix: …`, ra v0.7.x)

Định vị lại từ "Sổ Tay Hành Trình" (thuần du lịch) sang **"Sổ Tay Kế Hoạch"** — mọi loại kế hoạch (du lịch, công việc, đời sống) kèm ngân sách/chi tiêu. Ràng buộc: 0đ/tháng, không gói mới, không font web, không đổi Worker/D1/schema, CSP giữ nguyên.

- [x] Tên mới ở `<title>` + `<meta name="description">`, manifest `name`/`description` (`short_name` "Sổ Tay" giữ), header danh sách, màn đăng nhập (tiêu đề, câu mô tả, icon sổ tay).
- [x] ~~Ảnh nền đăng nhập `public/img/login-planner.webp`~~ — **đã thay sau phase-8 bằng nền CSS thuần** (`.login-scene` trong `index.css`, xem `docs/ui_ux_design.md`); file ảnh đã xóa, app không còn ảnh nền nào (ảnh Hà Giang trước đó cũng đã xóa).
- [x] 3 chip: "Lịch & Việc Cần Làm" · "Quản Lý Ngân Sách" · "Hoạt Động Offline · Nhập Excel/Sheets".
- [x] **Biểu tượng mới** (chủ dự án chọn phương án A, kiểu minh họa): sổ việc cần làm (gáy cam, 2 ô đã tick xanh) + bút chì trên ô bo góc gradient teal. **Một file nguồn** `public/icons/brand-mark.svg` cho logo đăng nhập, header, favicon; `scripts/gen-icons.mjs` vẽ ra icon PWA (any / maskable thu vào vùng an toàn) và **`apple-touch-icon.png`** từ chính file đó bằng Chrome headless (nén lại không mất dữ liệu) → icon "Thêm vào MH chính" giống logo web. Màn đăng nhập đặt hình sổ + bút (`brand-glyph.svg`, sinh từ cùng file) trên ô kính mờ pha teal thay cho ô teal đặc. `index.html` thêm `apple-touch-icon` (trước đây thiếu — iPhone lấy ảnh chụp trang làm icon), favicon SVG, `apple-mobile-web-app-title` "Sổ Tay"; SVG vào precache để logo hiện khi offline.
- [x] Form đăng nhập (soát theo skill UI/UX, chỉ lucide-react): icon trang trí trong ô nhập (User / LockKeyhole / Ticket hoặc KeyRound), nút mắt 40×40 px có `aria-pressed`, vòng focus bàn phím cho tab/nút/link, hộp thông báo có icon (lỗi, mất mạng, hết phiên, đặt lại xong), icon trên nút chính (spinner thay icon khi đang gửi, tắt quay khi `prefers-reduced-motion`), gợi ý ô được gắn `aria-describedby`.
- [ ] **Còn lại (chưa làm, ngoài phạm vi đổi tên):** chữ trong app vẫn xoay quanh "chuyến đi" (danh sách "Chưa có chuyến đi nào", "Tạo chuyến đi", tab Hôm nay/Đặt chỗ/Hành lý…). Đổi sang từ chung ("kế hoạch") cần quyết định riêng — chạm nhiều màn và test. Máy đã cài PWA đổi tên chậm (Android) / phải cài lại (iOS) — §3.1 ui_ux_design.

### Polish giao diện app + bảng màu "Mực & giấy" (04/12/2026 — PR `fix: …`, ra v0.7.x)

Soát mọi màn sau đăng nhập theo skill UI/UX (ảnh chụp từng tab, desktop + 390 px).

- [x] Viền thẻ đen (Tailwind v4: `border` trơn = `currentColor`) → màu viền mặc định slate-200 trong `@layer base`.
- [x] Menu tài khoản: "Thoát" trung tính, chỉ "Thoát và xóa dữ liệu" màu đỏ; không rớt dòng; `z-[1200]` → `Z.accountMenu` (**phần polish nút Thoát đi kèm S5 — xong**).
- [x] Hôm nay: ngày đặt chỗ "Thứ 6 11/12 · 08:00" (không còn ISO thô); danh sách ngày đầu bỏ cột "—" khi chưa có giờ. Chi tiêu: không lặp danh mục khi không có ghi chú; nút sửa/xóa 36 px.
- [x] Tab chuyến trên desktop gạch chân (không còn khối đặc); ngày chưa có điểm nào có tọa độ hiện thẻ gợi ý thay bản đồ trống (không tải maplibre).
- [x] **Xóa hoạt động ngay trên thẻ** (và ở chế độ Bảng): xóa ngay + toast "Hoàn tác" (về đúng vị trí, nối lại khoản chi), không hỏi xác nhận; focus bàn phím chuyển sang nút "Xóa" kế tiếp. Hộp thoại Sửa vẫn có xóa kèm xác nhận.
- [x] Cả app nói **"kế hoạch"** thay "chuyến đi" (trừ từ khóa nhập `chuyến bay`).
- [x] **Bảng màu "Mực & giấy"** (chủ dự án chọn): xanh mực (brand), đỏ cà chua, vàng mù tạt (accent, FAB), xanh xô thơm trên giấy kem; khối phẳng thay gradient; logo + icon PWA đổi theo.
- [x] **Đổi sang bảng màu du lịch "Biển & hoàng hôn"** (chủ dự án chọn sau khi so 3 phương án chụp trên app thật — biển & hoàng hôn / phiêu lưu / trời & nắng): xanh biển (brand), cam san hô hoàng hôn, vàng cát (accent), xanh cây cọ trên nền cát kem; chỉ đổi token + logo/icon, không đổi bố cục.
- [ ] Còn lại: tab "Hành lý" vẫn mang nghĩa du lịch — đổi tên (vd "Chuẩn bị") là quyết định riêng.

---

## Giai đoạn 8 — Nâng cấp UI/UX (phương án A "Hành trình trên bản đồ")

Chốt 04/12/2026: chủ dự án chọn **phương án A** trong `docs/ui-ux-plan/plan.md` (đã xóa, xem lịch sử git) (audit 24 + 5 phát hiện gắn mã quy tắc skill `ui-ux-pro-max`, mockup, phase plan). Là tính năng lớn nên thành giai đoạn riêng; AI & Smart Import lùi thành GĐ 9.

**Ràng buộc (cả giai đoạn):** chỉ lớp trình bày — **giữ nguyên 100% tính năng**, không đổi route / API / schema D1 / data model, không thêm thư viện UI, không font web, không ảnh mới, CSP như cũ, overlay dùng `src/lib/z.ts`. Mọi E2E phải pass sau mỗi đợt (đổi selector thì sửa test, không xóa).

**Quy trình:** mỗi đợt một nhánh từ `main` mới nhất (`phase-8-ui1` … `phase-8-ui7`), **tiêu đề PR `phase-8: UI-N <tóm tắt>`** → `release.yml` gắn `v0.8`, `v0.8.1` … `v0.8.6`. Mô tả PR kèm ảnh trước/sau 360 / 390 / 1280 / ngang 844×390 (ảnh "trước" ở `docs/ui-ux-plan/before/`) và checklist §5 của plan.

- [x] **UI-1 · Token + trợ năng nền** (`v0.8`) — thang chữ 5 cấp, bo góc 4 mức, bóng, token chuyển động, màu theo ngày trong `@theme`; quy tắc `prefers-reduced-motion` chung (F21); chữ 9–11 px → `text-caption` 12 px (F3, L4); chữ/icon `slate-400` → `slate-500` (F4, L1, L2) và `slate-500` chỉnh thành `#5f6e82` (Tailwind gốc chỉ 4.498:1 trên nền giấy); viền control → token `field` `#808da1` (3.36:1 / 3.18:1 trên giấy; `slate-300` cũ 1.48:1 — F25, L3); chip loại hoạt động cặp `-50`/`-700` ≥ 4.88:1 (F1); món hành lý đã tick không còn mờ (F2); test `src/lib/contrast.test.ts` canh các cặp màu theo token thật.
- [x] **UI-2 · Thành phần cơ bản + khung** (`v0.8.1`) — áp token chữ/bo góc/bóng vào `Button`, `Chip`, thẻ, ô nhập, segmented; một kiểu "đang chọn" (F14); vùng chạm ≥ 24 px, nút chính ≥ 44 px (F6); khung gọn khi màn thấp/ngang (F19); `ConfirmDialog` cho Thoát (F20); áp thang chữ (F10) và bo góc (F11).
- [x] **UI-3 · Lịch trình** (`v0.8.2`) — dòng thời gian, 1 nút chính + menu ⋯ (F9), chấm màu ngày + mờ mép hàng ngày (F16), bản đồ dùng được bằng bàn phím + nhãn vùng (F5), độ rộng (F24).
- [x] **UI-4 · Danh sách kế hoạch** (`v0.8.3`) — cả thẻ "Đang đi" bấm được (F7), tiến độ ngày + dải lộ trình.
- [ ] **UI-5 · Hôm nay** (`v0.8.4`) — một thứ tự nút + một nút chính (F8), không rớt dòng ở 360 px (F18), chip giờ trung tính (F23).
- [ ] **UI-6 · Chi tiêu** (`v0.8.5`) — "còn lại" là số chính, một màu cho "ghi chi tiêu" (F13), chip lọc xuống dòng thay 3 select (F12), biểu đồ có nhãn + không chỉ dùng màu (F17).
- [ ] **UI-7 · Đặt chỗ, Hành lý, hộp thoại, 404** (`v0.8.6`) — bỏ nhãn lặp (F15), thanh bước nhập file, trang 404 (F22).

**Ngoài phạm vi GĐ 8 (đề xuất sau):** khung xương khi tải bản đồ/danh sách, hoàn tác khi xóa chi tiêu/đặt chỗ, khoảng cách/thời gian giữa các điểm, ảnh bìa thật, vuốt trên thẻ, dark mode, đổi tên tab "Hành lý" — xem §6 của plan.

---

### Xuất lịch trình ra Excel, mỗi ngày một màu (issue #94, 12/12/2026 — PR #96, [skip release])

- [ ] Nút "Xuất lịch trình (Excel)" trong header chuyến, cạnh "Nhập lịch trình": tải file `.xlsx` cả chuyến (ngày, hoạt động, đặt chỗ, booking ngoài kế hoạch) theo thứ tự màn hình; mỗi ngày một màu nhạt (4 màu ngày của app, lặp lại từ ngày 5); hàng tiêu đề in đậm và cố định; tên cột khớp bộ nhập; có link Google Maps, không có tọa độ. Bộ ghi XLSX tự viết bằng `fflate`, tải lazy khi bấm. Trên điện thoại (dưới `lg`), "Nhập" và "Xuất" gộp vào một nút menu ở header; từ `lg` là hai nút có chữ. Hộp thoại chọn định dạng là việc riêng.

## Giai đoạn 9 (phần A) — AI & Smart Import *(GĐ 7 cũ, gộp vào GĐ 8 ngày 01/12/2026 — số 7 đã dùng cho bản polish giao diện `v0.7`; **đổi thành GĐ 9 ngày 04/12/2026** khi đợt nâng cấp UI/UX lên GĐ 8)*

Dùng lại toàn bộ pipeline của GĐ 5 (đọc nguồn → `ImportRow` → Xem trước → `applyImport`); AI chỉ thay bước *chuẩn hóa* cho văn bản/ảnh không có cấu trúc mà parser thường không hiểu.

- [ ] Endpoint `/api/ai/generate`: điểm đến, số ngày, ngân sách, phong cách → `Trip` JSON (structured output theo schema)
- [ ] Endpoint `/api/ai/import`: văn bản/ảnh mà parser GĐ 5 không hiểu → `ImportRow[]` (structured output) → cùng màn Xem trước của GĐ 5
  - Excel/CSV/Word **không** gửi cho AI: đã đọc được ở client từ GĐ 5
- [ ] **Geocode lại** mọi địa điểm AI trả về bằng Photon/Nominatim — không tin tọa độ AI tự đoán
- [ ] Màn xem trước: dùng chung với GĐ 5, đánh dấu địa điểm chưa tìm được tọa độ, rồi mới lưu
- [ ] Tên model + API key đặt trong biến môi trường/secret của Worker
- [ ] Giới hạn kích thước file, nén ảnh trên client trước khi gửi
- [ ] Nội dung import là dữ liệu không tin cậy: prompt tách rõ chỉ dẫn và dữ liệu; output AI validate bằng Zod, bỏ trường lạ
- [ ] Giới hạn số lần gọi AI mỗi ngày (tránh tốn tiền nếu bị lạm dụng); đặt hạn mức chi tiêu trên Google Cloud

**Nghiệm thu**
- [ ] Tạo plan bằng AI cho một điểm đến → xem trước, sửa, lưu được
- [ ] Import thử văn bản tự do và ảnh chụp mà parser GĐ 5 không hiểu → AI ra đúng ngày và hoạt động
- [ ] Địa điểm sai/không tìm được tọa độ được đánh dấu rõ ở màn xem trước
- [ ] API key không xuất hiện trong mã nguồn frontend hay tab Network của trình duyệt

---

## Giai đoạn 9 (phần B) — Mở rộng (khi cần)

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

**Đọc chữ từ ảnh (OCR) — chuyển từ GĐ 5 (enhance)**

Dùng lại nguyên pipeline của GĐ 5: ảnh → dòng văn bản → `linesToRows` → Xem trước → `applyImport`. Chỉ thêm một bộ đọc; không đổi Worker, D1 hay luồng sync.

| Gói *(tra 2026-11-29 — tra lại ngày phát hành khi làm, giữ quy tắc ≥ 7 ngày)* | Kích thước ước tính | CSP | Ghi chú |
| :--- | :--- | :--- | :--- |
| `tesseract.js` 7.0.0 (15/12/2025) + `tesseract.js-core` 6.1.2 + `@tesseract.js-data/vie` 1.0.0 | JS ~60 KB + WASM ~3 MB + dữ liệu tiếng Việt ~1–2 MB, tải **một lần** rồi cache | Thêm `'wasm-unsafe-eval'` vào `script-src` (chỉ cho biên dịch WASM, không mở `eval` JS); tự host, `workerBlobURL: false` → không cần `blob:`, không thêm domain | Postinstall `opencollective-postinstall` chỉ in lời kêu gọi ủng hộ → **không** duyệt trong `allowScripts` |

**Thực tế cần biết:** chính xác tốt với ảnh chụp màn hình/bảng in rõ; kém với chữ viết tay, ảnh nghiêng/mờ, và **dấu tiếng Việt hay sai** (ờ/ở/ỡ, ư/u, ă/â) → kết quả luôn vào màn Xem trước để sửa, không bao giờ lưu thẳng. Trước khi làm, cân nhắc lại: Google Lens / Live Text trên điện thoại đã copy được chữ trong ảnh miễn phí và chính xác hơn, dán vào app là xong.

- [ ] `npm install tesseract.js @tesseract.js-data/vie --before=<hôm nay − 7 ngày>`; kiểm tra install script, `npm audit --audit-level=high`
- [ ] File OCR (`worker.min.js`, core WASM, `vie.traineddata.gz`) tự host dưới `/ocr/` (script copy lúc build), **không precache** (`globIgnores: ['ocr/**']`), cache runtime CacheFirst; `workerPath`/`corePath`/`langPath` về `/ocr/`, `workerBlobURL: false`, `cacheMethod` mặc định (IndexedDB chỉ chứa dữ liệu ngôn ngữ — không phải dữ liệu cá nhân); timeout 120 s, nút Hủy
- [ ] CSP: thêm `'wasm-unsafe-eval'` vào `script-src` trong **commit riêng**; kiểm lại bằng Chrome headless với đúng `public/_headers` (cách làm như GĐ 5) — 0 vi phạm khác
- [ ] Ảnh `.jpg/.png/.webp` ≤ 10 MB (thêm `IMPORT_LIMITS.imageBytes`, kiểm trong hộp thoại trước khi đọc); ảnh lớn hơn 2000 px tự thu nhỏ trước khi OCR; ngôn ngữ `vie`
- [ ] Bỏ ảnh khỏi danh sách "chưa hỗ trợ" trong `sources/index.ts`; thêm đuôi ảnh vào ô chọn file
- [ ] Test: ảnh mẫu tạo trong test (canvas/không commit nhị phân nếu được), timeout, hủy, ảnh quá cỡ; precache đo lại không đổi
- [ ] **Nghiệm thu:** ảnh chụp màn hình lịch trình → ra văn bản sửa được ở Xem trước; lần OCR thứ hai dùng được khi offline; Network không tải file OCR cho tới khi chọn ảnh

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
| AI | Giai đoạn 9 (gộp từ GĐ 7 cũ, 01/12/2026) | Lõi + theo dõi hành trình quan trọng hơn; nhập file có cấu trúc làm trước ở GĐ 5 không cần AI |
| Nhập lịch trình (GĐ 5) | Đọc file hoàn toàn ở client, trong Web Worker, thư viện lazy-load ngoài precache | 0đ, file không rời máy người dùng, app shell PWA không phình |
| Đọc Excel | Tự đọc bằng `fflate` (stream đồng bộ) + `saxen`; không SheetJS, không `read-excel-file` | SheetJS trên npm (0.18.5) dính lỗ hổng high; `read-excel-file` tạo worker `blob:` mà CSP chặn và không cho đặt trần giải nén |
| Đọc Word | `fflate` + `saxen` thay `mammoth` | Chỉ cần chữ + bảng; chạy được trong Web Worker (không có `DOMParser` ở đó); không kéo thêm 7 dependency, không sinh HTML |
| Nâng cấp giao diện | **GĐ 6** riêng (enhance), 4 đợt UI-1…UI-4, tag `v0.6`…`v0.6.4`; polish toàn diện là GĐ 7 (`v0.7`); AI + Mở rộng ở GĐ 9 | Dùng thật cần một tay + Hôm nay rõ trước khi thêm AI; tách khỏi GĐ 5 để PR GĐ 5 gọn và mỗi đợt UI có bản deploy riêng |
| Nâng cấp UI/UX theo skill | **GĐ 8** (chốt 04/12/2026): phương án A "Hành trình trên bản đồ" — 7 đợt `phase-8: UI-N` → `v0.8`…`v0.8.6`; AI + Mở rộng thành GĐ 9 (`v0.9`) | Tính năng lớn, cần giai đoạn riêng; số phiên bản vẫn đúng thứ tự thời gian |
| OCR ảnh | **Hoãn sang GĐ 9** (khi làm: `tesseract.js` tự host, chỉ tải khi dùng, CSP thêm `'wasm-unsafe-eval'`) | GĐ 5 chốt được mà không nới CSP, không thêm ~4–5 MB; tiếng Việt hay sai dấu, và Google Lens / Live Text trên điện thoại đã copy được chữ trong ảnh để dán vào app |
| Link Google Sheet | Không hỗ trợ — dùng copy-dán hoặc tải CSV/xlsx | Phải công khai sheet + mở CSP/CORS tới Google; dán đã đủ nhanh |
| Chi tiêu | Nhập nhanh ở GĐ3, tổng kết + báo cáo ở GĐ4 | Có dữ liệu thật từ chuyến đầu tiên rồi mới làm báo cáo |
| Lưu tiền | Số nguyên VND | Tránh lỗi làm tròn số thực |
| Chia tiền nhóm | Giai đoạn 9 | Chưa cần ngay; schema `Expense` mở rộng thêm trường được |
| Bản đồ trong app | MapLibre GL + bản đồ vector OpenFreeMap (style `bright`, trước là `positron` — PR #96), chỉnh style cho Việt Nam; bỏ Leaflet | Tile ảnh OSM vẽ đường tranh chấp và nhãn tiếng Trung ở Biển Đông, không sửa được. Vector cho phép bỏ mọi ranh giới tranh chấp/trên biển, nhãn tiếng Việt, ghi rõ Hoàng Sa/Trường Sa thuộc Việt Nam. Miễn phí, không key. Chỉ đường giao cho Google Maps |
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
