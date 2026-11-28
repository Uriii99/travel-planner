# Cách hệ thống hoạt động — các luồng chạy

Tài liệu này giải thích **app chạy như thế nào**: chuyện gì xảy ra từ lúc gõ lệnh tới lúc trang web hiện lên, cả trên máy bạn lẫn trên Cloudflare.

- **Là gì** (tính năng, kiến trúc, dữ liệu): [README.md](./README.md)
- **Làm gì** (task, tiến độ): [ROADMAP.md](./ROADMAP.md) · **Làm thế nào** (lệnh, deploy, sự cố): [WORKFLOW.md](./WORKFLOW.md)

---

## 0. Ba mảnh ghép

```
┌──────────────────────────────────────────────────────┐
│  TRÌNH DUYỆT — React app (src/)                      │
│  Giao diện chạy hoàn toàn trong trình duyệt          │
└───────────────┬──────────────────────────────────────┘
                │  fetch('/api/...')
                ▼
┌──────────────────────────────────────────────────────┐
│  WORKER — worker/index.ts (Hono)                     │
│  Hàm JavaScript xử lý request /api/*, trả JSON       │
└───────────────┬──────────────────────────────────────┘
                │  env.DB.prepare('SELECT ...')
                ▼
┌──────────────────────────────────────────────────────┐
│  D1 — database SQLite                                │
└──────────────────────────────────────────────────────┘
```

Không có "server chạy 24/7". Worker chỉ là code — được đánh thức khi có request, chạy vài mili-giây rồi ngủ. Đó là lý do miễn phí: không phải thuê máy chủ.

Một file duy nhất — **`wrangler.jsonc`** — mô tả cách nối 3 mảnh này, và file đó được dùng chung cho **cả hai môi trường**: chạy trên máy (local) và chạy trên Cloudflare (production). Nhờ vậy hành vi hai nơi giống nhau.

---

## 1. Luồng `npm run dev` — chạy trên máy

### 1.1. Khi gõ lệnh, chuyện gì xảy ra

```
npm run dev
   │
   ▼
package.json:  "dev": "vite"          ──► khởi động Vite
   │
   ▼
vite.config.ts:  plugins: [react(), tailwindcss(), cloudflare()]
   │
   ├─ react()         biên dịch TSX → JS cho trình duyệt, hỗ trợ hot reload
   ├─ tailwindcss()   xử lý CSS
   └─ cloudflare()    KHỞI ĐỘNG workerd — runtime thật của Cloudflare,
                      chạy ngay trên máy bạn:
                        • nạp worker/index.ts
                        • tạo D1 local (file SQLite trong .wrangler/state/)
                        • đọc wrangler.jsonc để biết binding DB, route /api/*
   │
   ▼
Một tiến trình duy nhất phục vụ http://localhost:5173
```

**`workerd` là gì?** Là chính phần mềm Cloudflare dùng tại datacenter, được phát hành mã nguồn mở. Chạy local tức là chạy đúng môi trường production — không phải mô phỏng "gần giống". Đây là lý do test trên máy xong, deploy là chạy.

### 1.2. Truy vết một request thật: mở trang chủ

```
1. Trình duyệt ──GET /──► localhost:5173
2. Plugin cloudflare() xem xét: đường dẫn có khớp /api/* không?
      └─ KHÔNG → nhường cho Vite
3. Vite trả index.html → trình duyệt tải tiếp src/main.tsx
4. Plugin react() biên dịch main.tsx → App.tsx (TSX → JS) ngay khi được hỏi
5. React khởi động trong trình duyệt, render giao diện "Đang kiểm tra…"
6. useEffect trong App.tsx chạy ──fetch('/api/health')──► localhost:5173
7. Plugin cloudflare() xem xét: khớp /api/*  → CÓ
      └─ chuyển request sang workerd
8. Worker (Hono) nhận request:
      • middleware secureHeaders chạy
      • route GET /api/health khớp
      • env.DB.prepare('SELECT 1 FROM trips LIMIT 1') ──► D1 local
        (file SQLite trong .wrangler/state/v3/d1/)
9.  D1 trả kết quả → Worker trả JSON: {"ok":true,"time":"..."}
      kèm security headers (CSP, nosniff, no-store…)
10. Trình duyệt nhận JSON → React setState → hiện "API và database hoạt động"
```

### 1.3. Khi sửa code

- Sửa file trong `src/` → Vite chỉ gửi phần thay đổi xuống trình duyệt (**hot reload**), trang không load lại từ đầu, state được giữ khi có thể.
- Sửa file trong `worker/` → workerd nạp lại Worker, request tiếp theo dùng code mới.
- Sửa `wrangler.jsonc` → phải tắt (`Ctrl+C`) và chạy lại `npm run dev`.

---

## 2. Luồng `npm test` — test chạy thế nào

Không cần server thật, không cần database thật:

```
vitest chạy worker/index.test.ts
   │
   ▼
import app từ worker/index.ts  (Hono app chỉ là một object)
   │
   ▼
app.request('/api/health', {}, mockEnv)
   │      gọi thẳng hàm xử lý như một request thật,
   │      nhưng hoàn toàn trong bộ nhớ — không qua mạng
   ▼
mockEnv cung cấp DB giả (object có hàm prepare() trả kết quả mình muốn)
   → test được cả trường hợp DB lỗi mà không cần làm hỏng database thật
   ▼
expect(...) kiểm tra status, body JSON, security headers
```

Test của frontend (vd `parseVnd`, `formatVnd`) là test hàm thuần: truyền input, so sánh output.

---

## 3. Luồng `npm run build` — đóng gói production

```
npm run build  =  tsc -b  +  vite build
   │
   ├─ tsc -b     kiểm tra kiểu toàn dự án (src/, worker/), có lỗi → dừng
   │
   └─ vite build
        • biên dịch + nén React app thành HTML/CSS/JS tĩnh
        • tên file kèm hash nội dung (assets/index-a1b2c3.js)
          → đổi code là đổi tên file → trình duyệt không dùng nhầm cache cũ
        • output vào dist/
```

---

## 4. Luồng `npm run deploy` — đưa lên Cloudflare

```
npm run deploy
   │
   ├─ npm run check          typecheck + lint + format + test — lỗi thì dừng
   ├─ npm audit              có lỗ hổng high/critical thì dừng
   ├─ npm run build          tạo dist/
   │
   └─ wrangler deploy
        1. đọc wrangler.jsonc
        2. đóng gói worker/index.ts (+ thư viện) thành một bundle
        3. upload bundle Worker + toàn bộ dist/ lên Cloudflare
        4. Cloudflare liên kết Worker với D1 thật theo database_id
        5. vài giây sau, bản mới hoạt động tại *.workers.dev
```

Không có bước "cài đặt server" nào — Cloudflare nhận code và vận hành thay.

---

## 5. Luồng production — một request trên Cloudflare

Người dùng mở `https://travel-planner.nhut-tran-hoang0308.workers.dev/`:

```
1. Request tới datacenter Cloudflare GẦN NGƯỜI DÙNG NHẤT (mạng toàn cầu)
2. Bộ định tuyến xem đường dẫn, theo wrangler.jsonc:

   ├─ /api/*         "run_worker_first" → đánh thức Worker
   │                   │
   │                   ├─ /api/health → query D1 thật → JSON {"ok":true}
   │                   └─ đường dẫn API lạ → JSON 404 {"error":"Not found"}
   │
   ├─ /assets/*.js, favicon… → file tĩnh có sẵn → trả NGAY,
   │                            không cần Worker chạy (nhanh, rẻ)
   │
   └─ đường dẫn khác (/trip/abc, /hom-nay…) → "single-page-application"
                            → trả index.html → React khởi động trong
                              trình duyệt và tự hiển thị đúng trang
3. D1 thật là SQLite do Cloudflare vận hành — cùng loại database với
   bản local nên code không cần khác biệt gì
```

So sánh hai môi trường:

| | Local (`npm run dev`) | Production (Cloudflare) |
| :--- | :--- | :--- |
| Ai chạy Worker | `workerd` trên máy bạn | `workerd` tại datacenter Cloudflare |
| Frontend | Vite biên dịch TSX khi được hỏi | File tĩnh đã build sẵn trong `dist/` |
| Database | File SQLite trong `.wrangler/state/` | D1 thật (binding `DB` trỏ theo `database_id`) |
| URL | `localhost:5173` | `travel-planner.nhut-tran-hoang0308.workers.dev` |
| Bản thiết kế | `wrangler.jsonc` | **`wrangler.jsonc` — cùng một file** |

---

## 6. Luồng migration — thay đổi cấu trúc database

```
migrations/0001_init.sql ──┐
migrations/0002_xxx.sql ───┤  đánh số thứ tự, KHÔNG sửa file đã chạy
                           ▼
        wrangler d1 migrations apply travel-planner --local|--remote
                           │
                           ▼
        D1 có bảng d1_migrations ghi lại file nào đã chạy
        → chỉ chạy file MỚI, không chạy lại file cũ
        → local và production chạy cùng một bộ file nên cấu trúc giống nhau
```

---

## 6.5. Luồng đăng nhập & đồng bộ đa người dùng

```
Đăng ký:  username + password (≥ 12 ký tự) + mã mời
          → server so mã mời với INVITE_CODE (constant-time)
          → hash PBKDF2-SHA256 600k (chained: 6 đoạn 100k nối tiếp — workerd giới hạn
            cứng 100k vòng/lần deriveBits trên production, local miniflare KHÔNG giới hạn
            nên test local không bao giờ phát hiện — nhớ khi nâng số vòng), lưu vào users
Đăng nhập: users theo username (lowercase) → verify constant-time
          → user không tồn tại vẫn băm giả (DUMMY_HASH) chống timing attack
          → rate-limit: 5 lần/15 phút mỗi IP và mỗi username, 20 lần/giờ toàn hệ thống
Phiên:    cookie __Host-session = b64({userId, username, tv, exp}) + chữ ký HMAC — tv là token_version của user, kiểm tra với D1 mỗi request nên đổi/đặt lại mật khẩu vô hiệu mọi phiên cũ ngay lập tức; phiên tự gia hạn khi còn dưới 7 ngày
          → mọi /api/* đọc userId từ phiên, mọi query trips lọc user_id đó (chống IDOR)

Client:   IndexedDB namespaced theo userId (travel-planner:trips:<userId>)
          → đổi tài khoản trên cùng trình duyệt không lẫn dữ liệu
          → login/logout reload trang để chuyển namespace sạch sẽ
          → user đầu tiên đăng nhập trên máy nhận luôn dữ liệu legacy (không namespace)
Server:   user đầu tiên đăng ký nhận luôn trips cũ user_id = '' (thời một tài khoản)
```

---

## 7. File nào làm gì

| File / thư mục | Vai trò trong luồng chạy |
| :--- | :--- |
| `wrangler.jsonc` | **Bản thiết kế trung tâm**: tên Worker, file khởi đầu, route `/api/*`, binding D1, chế độ SPA |
| `vite.config.ts` | Cấu hình dev server và build: 3 plugin react / tailwind / cloudflare |
| `src/main.tsx` | Điểm khởi đầu của React trong trình duyệt |
| `src/App.tsx` | Component gốc — hiện nay gọi `/api/health` và hiển thị trạng thái |
| `src/types/` | Kiểu TypeScript dùng chung cho cả frontend lẫn Worker |
| `worker/index.ts` | Toàn bộ API hiện tại: middleware bảo mật, `/api/health`, 404/500 |
| `worker/index.test.ts` | Test API: gọi thẳng `app.request()` với DB giả |
| `migrations/` | SQL tạo cấu trúc D1, chạy một lần mỗi file |
| `dist/` | Kết quả build — thứ thực sự được upload (không commit) |
| `.wrangler/state/` | D1 local — dữ liệu test trên máy (không commit) |
| `package.json` | Định nghĩa mọi lệnh `npm run …` và danh sách thư viện |
| `.github/workflows/ci.yml` | GitHub tự chạy check + audit + build mỗi lần push |

---

## 8. Tóm gọn một câu

> **Code của bạn là một React app (chạy trong trình duyệt) và một hàm Hono (chạy trong workerd). `wrangler.jsonc` nối chúng với nhau và với database D1. Vite + workerd mô phỏng trọn vẹn hệ thống đó trên máy bạn khi dev; `wrangler deploy` chuyển đúng hệ thống đó lên mạng toàn cầu của Cloudflare — không cần cài hay vận hành server nào.**


## Service worker (PWA, từ v0.3)
- `vite-plugin-pwa` generateSW, registerType autoUpdate; precache app shell (~2MB).
- Runtime cache: tile có phiên bản `/planet/<8 chữ số>…` → CacheFirst (maxEntries 400/30 ngày, statuses [200], purgeOnQuotaError); style/font/sprite/TileJSON không phiên bản → StaleWhileRevalidate; photon search → NetworkOnly (không lưu lịch sử tìm kiếm).
- `navigateFallbackDenylist: [/^\/api\//]` — API không bao giờ trả về app shell.
- Deploy bản mới: `vite:preloadError` → reload tự động tránh lỗi chunk cũ.
- Đồng bộ xung đột/invalid: banner ở SyncBadge; FAB ẩn khi có xung đột.

## Z-index (src/lib/z.ts)
conflictBanner 40 < invalidBanner 45 < stickyBar 900 < header 1000 < fab 1100 < modal 1300
