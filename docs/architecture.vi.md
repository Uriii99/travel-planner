# Kiến trúc

🌐 [English](architecture.md) · **Tiếng Việt**

Tài liệu này mô tả hệ thống được xây dựng thế nào và một request đi qua những đâu, cả trên máy lập trình lẫn trên Cloudflare. Tính năng và phạm vi sản phẩm xem [README](../README.vi.md). Lệnh và quy trình phát hành xem [phát triển](development.vi.md).

## 1. Tổng quan

Ứng dụng có ba phần, chạy ở ba nơi khác nhau.

| Phần | Chạy ở | Mã nguồn | Vai trò |
| :--- | :--- | :--- | :--- |
| Client | Trình duyệt | `src/` | Giao diện (React), trạng thái (Zustand), bản sao offline (IndexedDB), hàng đợi đồng bộ |
| API | Cloudflare Worker (`workerd`) | `worker/` | Xác thực, kiểm tra dữ liệu, truy cập dữ liệu (Hono + Zod) |
| Cơ sở dữ liệu | Cloudflare D1 (SQLite) | `migrations/` | Nguồn dữ liệu chính |

Không có máy chủ chạy liên tục. Worker chỉ chạy khi đang xử lý một request. Tệp tĩnh do Cloudflare phục vụ từ cùng tên miền với API, nên trình duyệt gửi cookie mà không cần CORS.

`wrangler.jsonc` mô tả tên Worker, điểm vào, route `/api/*`, binding D1 và chế độ single-page-app. Môi trường phát triển và production đọc cùng một file, nên hoạt động giống nhau.

## 2. Thành phần

```
Trình duyệt (React PWA)
├─ Giao diện ─────── src/features/*, src/components/*
├─ Trạng thái ────── src/store/* (Zustand, lưu vào IndexedDB)
├─ Đồng bộ ───────── src/store/sync.ts (hàng đợi, kiểm tra phiên bản, xung đột)
├─ Nhập file ─────── src/lib/import/* (đọc trong Web Worker)
└─ Bản đồ ────────── src/features/map/* (MapLibre GL)
        │  fetch('/api/…')  cùng nguồn, phiên bằng cookie
        ▼
Worker (Hono)  worker/index.ts
├─ Middleware ────── header bảo mật, kiểm tra Origin, giới hạn kích thước, kiểm tra phiên
├─ Xác thực ──────── worker/auth/* (mật khẩu, phiên, giới hạn truy cập)
├─ Route ─────────── chuyến đi, mẫu hành lý, tra cứu địa điểm, góp ý, health
        │  env.DB.prepare(…).bind(…)
        ▼
D1 (SQLite)  migrations/0001…0007
```

Mã dùng chung nằm trong `src/types/` (kiểu dữ liệu và schema Zod). Client và Worker kiểm tra bằng cùng một schema, nên dữ liệu mà server sẽ từ chối không bao giờ được xếp vào hàng đợi trên client.

## 3. Đường đi của request

### 3.1 Phát triển (`npm run dev`)

1. `vite` khởi động với ba plugin: React, Tailwind và `@cloudflare/vite-plugin`.
2. Plugin Cloudflare chạy Worker trong `workerd`, cùng runtime với production, dùng một D1 cục bộ trong `.wrangler/state/`.
3. Request tới `/api/*` đi tới Worker. Mọi request khác đi tới Vite, phục vụ ứng dụng React và tự cập nhật khi sửa code.

Cả hai phần dùng chung một cổng (`localhost:5173`), nên hành vi cookie và origin giống production.

### 3.2 Production

1. Request tới trung tâm dữ liệu Cloudflare gần người dùng nhất.
2. `wrangler.jsonc` quyết định theo đường dẫn:
   - `/api/*` chạy Worker trước.
   - Tệp tĩnh (JavaScript, CSS, icon) trả về trực tiếp từ kho tệp, không chạy Worker.
   - Đường dẫn khác trả về `index.html`, và router của React hiển thị trang.
3. Worker đọc cookie phiên, truy vấn D1 bằng câu lệnh đã chuẩn bị và trả về JSON.

### 3.3 Kiểm thử

- **Test Worker** gọi `app.request('/api/…')` trên ứng dụng Hono với một `DB` giả. Không có mạng, không có cơ sở dữ liệu thật. Các trường hợp lỗi (ví dụ cơ sở dữ liệu hỏng) dễ mô phỏng.
- **Test client** là unit test Vitest cho hàm thuần (phân tích, định dạng, tổng chi tiêu, logic đồng bộ) và React Testing Library cho thành phần giao diện.
- **Test đầu cuối** chạy Playwright trên môi trường dev thật (Vite, Worker và D1 cục bộ).

### 3.4 Build và deploy

- `npm run build` chạy `tsc -b` rồi `vite build`. Kết quả vào `dist/`. Tên tệp có hash theo nội dung, nên code thay đổi là có tên tệp mới.
- `npm run deploy` chạy `check`, `npm audit` và `build` trước, rồi `wrangler deploy`. Workflow CI `deploy.yml` làm tương tự, và đặt giá trị `RELEASE` bằng git tag để app hiển thị đúng phiên bản.

## 4. Xác thực và phiên

| Nội dung | Cách hoạt động |
| :--- | :--- |
| Đăng ký | Tên đăng nhập, mật khẩu tối thiểu 12 ký tự, và mã mời so sánh theo thời gian hằng số với secret `INVITE_CODE`. |
| Mật khẩu | PBKDF2-SHA256 tổng cộng 600.000 vòng, chạy thành sáu bước nối tiếp mỗi bước 100.000 vòng, vì runtime Workers giới hạn một lần dẫn xuất ở 100.000 vòng. Lưu trong bảng `users`. |
| Đăng nhập | Tên đăng nhập phân biệt hoa thường: lưu và so khớp đúng như khi gõ (`WHERE username = ?`). Unique index trên `lower(username)` chỉ chặn hai tài khoản khác nhau mỗi chữ hoa thường. Tài khoản không tồn tại vẫn chạy băm với giá trị giả, để không lộ tài khoản nào có tồn tại. |
| Giới hạn truy cập | 20 lần sai / 15 phút theo IP, và 5 lần / 15 phút theo tên đăng nhập (không phân biệt hoa thường). Bộ đếm nguyên tử trong D1. Áp dụng cho đăng nhập, đăng ký và đặt lại mật khẩu. |
| Phiên | Cookie `__Host-session`: payload base64 gồm `sid` (id dòng phiên), id người dùng, tên đăng nhập, `tv` (token version), hạn dùng và `rm` (có ghi nhớ hay không), ký HMAC-SHA256 bằng `SESSION_SECRET`. `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`. Cookie sống 30 ngày (`SESSION_TTL_MS`); phiên không ghi nhớ trên máy thì không có `Max-Age`. |
| Thu hồi | Mỗi request đọc dòng `sessions` theo `sid` cùng `tv` của người dùng trong D1. Đăng xuất xóa dòng đó, nên cookie hết hiệu lực cả phía server. Đặt lại mật khẩu hoặc "thoát trên các thiết bị khác" tăng `tv` và xóa các dòng phiên (mọi dòng khi đặt lại mật khẩu, các dòng của thiết bị khác khi thoát thiết bị khác), vô hiệu hóa mọi phiên cũ ngay lập tức. |
| Gia hạn | Khi còn dưới 7 ngày, cookie được cấp lại tối đa thêm 30 ngày, nhưng không vượt hạn tuyệt đối của dòng phiên: 90 ngày kể từ lúc đăng nhập (`SESSION_MAX_MS`). |
| Truy cập dữ liệu | Mọi câu truy vấn lọc theo `user_id` lấy từ phiên, chặn truy cập dữ liệu người khác (IDOR). |

## 5. Mô hình dữ liệu và đồng bộ

### 5.1 Lưu trữ

- **D1** là nguồn dữ liệu chính. Mỗi chuyến đi là một tài liệu JSON trong bảng `trips`, có cột `version` và `user_id`. Ràng buộc schema gồm `json_valid(data)` và `version >= 1`.
- **Mẫu hành lý** lưu trong `checklist_templates`, theo người dùng, không thuộc chuyến đi nào.
- **IndexedDB** giữ bản sao để mở nhanh và dùng offline. Dữ liệu tách theo người dùng (`travel-planner:trips:<userId>`), nên đổi tài khoản trên cùng trình duyệt không lẫn dữ liệu.

### 5.2 Ghi dữ liệu

1. Hành động của người dùng thay đổi chuyến đi qua một hàm thuần trong `src/store/tripOps.ts`.
2. Kết quả được lưu vào IndexedDB và xếp vào hàng đợi đồng bộ.
3. Bộ đồng bộ gửi `PUT /api/trips/:id` kèm `version` của chuyến.
4. Nếu server có phiên bản mới hơn, request trả `409` và client báo xung đột. Người dùng chọn giữ bản nào.
5. Ghi thành công thì `version` tăng lên.

Các thay đổi khi offline nằm trong hàng đợi và được gửi khi có mạng lại. Đăng nhập và đăng xuất tải lại trang, nên mỗi phiên bắt đầu từ trạng thái sạch.

### 5.3 Nhập, xuất và sao lưu

- **Nhập** (Excel, Sheets, Word, CSV, văn bản, JSON) chạy trong trình duyệt, trong Web Worker. File không rời thiết bị. Kết quả được xem trước rồi lưu như một lần sửa chuyến đi thông thường. Chi tiết ở mục 6.
- **Xuất** là JSON để sao lưu đầy đủ, hoặc CSV và Excel để đọc. File CSV chi tiêu dùng UTF-8 có BOM và kết thúc dòng CRLF. Mọi ô đều đặt trong dấu ngoặc kép, và ô bắt đầu bằng `=`, `+`, `-`, `@`, tab hoặc CR được thêm dấu nháy đơn phía trước, để phần mềm bảng tính không chạy nó như công thức (`csvCell` trong `src/lib/expenseReport.ts`). File Excel được ghi thủ công (SpreadsheetML trong file zip, dùng `fflate`), mỗi ngày một màu.
- **Khôi phục** kiểm tra JSON bằng schema Zod dùng chung, và cấp id mới cho mọi bản ghi trước khi lưu, nên chuyến gốc không bị ghi đè.

## 6. Đường nhập dữ liệu

```
Nguồn  ──►  Bộ đọc (worker)  ──►  Ánh xạ cột  ──►  Chuẩn hóa  ──►  Xem trước  ──►  Áp dụng
 file/dán    chọn theo đuôi file:    đoán + người dùng   hàm thuần        sửa, bỏ dòng,    hàm thuần,
             văn bản, CSV, XLSX,     sửa                (ngày, giờ,      kiểm tra trùng   rồi lưu chuyến
             DOCX, JSON; giới hạn                       tiền, link)
             kích thước
```

- Bộ đọc nằm trong `src/lib/import/sources/`. XLSX và DOCX là file zip, đọc bằng `fflate`, giới hạn 50 MB dung lượng giải nén (chặn zip bomb). XML phân tích bằng `saxen`. Thực thể bên ngoài không bao giờ được đọc.
- Worker được tạo khi cần, và mã nhập không nằm trong precache của service worker. Lần đầu mở hộp thoại nhập mới được tải về.
- Áp dụng nhập dùng cùng bước kiểm tra như một lần sửa thông thường. Dòng không hợp lệ chặn việc lưu và được báo lại.

## 7. Offline và PWA

- `vite-plugin-pwa` sinh service worker ở chế độ `generateSW` và precache phần khung ứng dụng.
- Cập nhật theo chiến lược `prompt`. Service worker mới chờ tới khi người dùng chọn "Tải lại". Cách này tránh màn hình trắng khi các chunk cũ bị xóa trong lúc một `index.html` cũ còn mở.
- Sau khi tải lại, lần mở đầu tiên trên một bản phát hành mới hơn hiện thông báo "Đã cập nhật lên vX.Y.Z" một lần (`src/lib/updatedNote.ts`). Bản đã mở gần nhất được lưu theo thiết bị trong `localStorage` (`travel-planner:seen-version`). Lần chạy đầu trên máy, bản `dev` và khi rollback về tag cũ hơn thì không hiện gì.
- Tile bản đồ dùng `CacheFirst` (chỉ tile có phiên bản). Tệp kiểu và font dùng `StaleWhileRevalidate`. Tìm địa điểm không bao giờ được lưu cache.
- `/api/*` bị loại khỏi fallback điều hướng, nên API không bao giờ trả về khung ứng dụng.
- Nếu một chunk lazy không tải được (ví dụ sau khi deploy), app tự tải lại một lần và hiện thông báo thử lại. Bản đồ có error boundary riêng, nên lỗi bản đồ không che mất lịch trình.

## 8. Kiểm soát bảo mật

| Lớp | Biện pháp |
| :--- | :--- |
| Truyền tải | Chỉ HTTPS, HSTS, `Referrer-Policy`, `Permissions-Policy`. |
| Trình duyệt | CSP chặt (`default-src 'self'`), `X-Content-Type-Options: nosniff`, chặn iframe, không dùng `dangerouslySetInnerHTML`. |
| API | Zod kiểm tra mọi body và tham số, giới hạn kích thước body (1 MB), chỉ câu lệnh đã chuẩn bị, chỉ cùng nguồn (không CORS), `Cache-Control: no-store`, thông báo lỗi chung. |
| Xác thực | Xem mục 4. |
| Phụ thuộc | Chỉ dùng bản phát hành ít nhất 7 ngày tuổi. `npm audit` trong CI và trước mỗi lần deploy. Dependabot với thời gian chờ 7 ngày. Install script chỉ cho phép gói đã duyệt. |
| Bí mật | `.dev.vars` trên máy (không commit). Secret production đặt bằng `wrangler secret put`. CI dùng hai secret GitHub chỉ để deploy. |
| Góp ý | `POST /api/feedback` ("Góp ý / Báo lỗi", issue #99): chỉ người đã đăng nhập, kiểm tra bằng Zod (mô tả ≤ 2.000 ký tự), 5 báo cáo mỗi người mỗi giờ (bộ đếm `feedback:<userId>` trong `login_attempts`, hàm dọn giữ đủ 1 giờ). Worker tạo issue GitHub trong repo private này bằng `GITHUB_FEEDBACK_TOKEN`, token fine-grained chỉ có quyền Issues trên repo này. Chữ người dùng nằm trong khối code, nên không hiển thị Markdown, HTML hay @mention. Không bao giờ đọc dữ liệu chuyến đi; đường dẫn được che (`/trip/…`), phần trong dấu nháy của dòng lỗi được che. Thiếu token hoặc GitHub từ chối token (401/403/404) → 503; GitHub lỗi 4xx khác, kể cả giới hạn tần suất → 502; cả hai đều trả lại lượt đã đếm. GitHub lỗi 5xx hoặc không có phản hồi (quá 8 giây, mất kết nối) → 504 "có thể đã gửi", lượt vẫn tính. |

## 9. Thang z-index

Mọi lớp nổi lấy giá trị từ `src/lib/z.ts`. Thang đầy đủ theo thứ tự, kèm ghi chú, nằm ở [ui_ux_design.vi.md §10](./ui_ux_design.vi.md#10-thang-z-index).

## 10. Vị trí các thành phần

| Đường dẫn | Vai trò |
| :--- | :--- |
| `wrangler.jsonc` | Tên Worker, điểm vào, route, binding D1, chế độ SPA |
| `vite.config.ts` | Plugin của dev server và build, cấu hình PWA |
| `worker/index.ts` | Ứng dụng Hono: middleware, route, xử lý lỗi |
| `worker/auth/` | Băm mật khẩu, phiên, giới hạn truy cập |
| `migrations/` | Migration SQL đánh số, chạy theo thứ tự, không sửa sau khi phát hành |
| `src/store/` | Store Zustand, bộ đồng bộ, thao tác chuyến đi thuần |
| `src/features/` | Màn hình và thành phần theo tính năng |
| `src/lib/` | Hàm thuần: ngày, tiền, bản đồ, thống kê chi tiêu, đường nhập dữ liệu |
| `src/types/` | Kiểu và schema Zod dùng chung giữa client và Worker |
| `src/lib/z.ts` | Thang z-index |
| `e2e/` | Test đầu cuối Playwright |
| `docs/` | Tài liệu (thư mục này) |
