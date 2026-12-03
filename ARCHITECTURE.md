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
Đăng nhập: users theo username (phân biệt hoa/thường, khớp đúng như lúc tạo — issue #34; không có 2 tài khoản chỉ khác hoa/thường: unique index `lower(username)`) → verify constant-time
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

## 6.6. Luồng dữ liệu Giai đoạn 4 (đặt chỗ, chi tiêu, hành lý, sao lưu)

```
Đặt chỗ / chi tiêu / ngân sách / món hành lý
          → đều là trường trong JSON của trip (bookings, expenses, budget, checklist)
          → sửa = hàm thuần trong store/tripOps.ts → updateTrip → IndexedDB
            (travel-planner:trips:<userId>) → hàng đợi sync → PUT /api/trips/:id
          → dùng chung khóa version / 409 / offline của GĐ2 — không có đường ghi thứ hai
          → form kiểm tra trước bằng cùng quy tắc với Zod của Worker
            (validateBooking, parseVnd ≤ 10¹², isValidBookingTime) nên dữ liệu sai
            không bao giờ vào hàng đợi

Mẫu hành lý (dùng xuyên chuyến, xuyên thiết bị → không nằm trong trip)
          → bảng checklist_templates (id, user_id, name, data)
          → GET/PUT/DELETE /api/checklist-templates/:id — phiên bắt buộc, Origin check,
            mọi câu lệnh lọc user_id; PUT là MỘT câu upsert nguyên tử:
              INSERT … SELECT … WHERE (số mẫu < 50 OR id đã là của mình)
              ON CONFLICT(id) DO UPDATE … WHERE user_id = của mình
            → trùng id của người khác: không đổi gì, trả 404; đủ 50 mẫu: 409
          → client (store/templates.ts) cache danh sách vào IndexedDB
            (travel-planner:templates:<userId>) → áp mẫu được khi offline;
            lưu/xóa mẫu cần mạng (báo lỗi rõ, không âm thầm bỏ qua)
          → áp mẫu = applyChecklistTemplate: GỘP, chỉ thêm món chưa có (so text+nhóm,
            không phân biệt hoa thường) — một trip edit bình thường, tự sync

Báo cáo chi tiêu (tab Chi tiêu)
          → lib/expenseStats.ts (tổng, theo danh mục/ngày/hình thức, dự kiến vs thực tế,
            top khoản chi, budgetLevel 80%/100%) + lib/expenseReport.ts (tóm tắt Zalo, CSV)
            — hàm thuần, có unit test; biểu đồ là thanh CSS, không thư viện
          → CSV: BOM UTF-8, CRLF, mọi ô có ngoặc kép, ô bắt đầu bằng = + - @ thêm '

Sao lưu JSON
          Xuất: JSON.stringify(trip) → file <ten-chuyen-di>.json (tải về ở client)
          Nhập: ≤ 1 MB → JSON.parse → tripSchema (CÙNG schema với Worker)
                → rekeyTrip: id mới cho trip/ngày/hoạt động/đặt chỗ/chi tiêu/món,
                  version 1, giữ nguyên nội dung, link chi tiêu → hoạt động đổi theo id mới
                → insertTrip → sync như chuyến mới, bản gốc không bị đụng tới
          Nhân bản: duplicateTrip = rekeyTrip + làm mới kế hoạch (trạng thái planned,
                bỏ nhật ký, bỏ chi tiêu, bỏ tick hành lý)

Ngoài phạm vi GĐ4: R2 (đính kèm file vé) — làm trên nhánh riêng, GĐ4 không thêm binding.
```

---

## 6.7. Luồng nhập lịch trình (Giai đoạn 5 — bảng/văn bản/Word; đọc ảnh/OCR hoãn sang GĐ 8)

File **không bao giờ rời trình duyệt**: không endpoint mới, không API ngoài, Worker và D1
không thay đổi. Kết quả nhập chỉ là một lần sửa trip bình thường.

```
Nút "Nhập"  (danh sách chuyến → chuyến mới · nút trên header chuyến → gộp vào chuyến này)
   │  lazy(): lần đầu nạp chunk assets/import-ImportDialog-*.js (KHÔNG có trong precache)
   ▼
Bước 1 — Nguồn            kiểm cỡ trước khi đọc: bảng/tài liệu ≤ 5 MB, ảnh ≤ 10 MB
   │  dán (TSV từ Google Sheet / văn bản) · .csv/.tsv · .xlsx · .docx · .txt · .md · .json
   ▼
Web Worker nhập (lib/import/worker.ts → assets/import-worker-*.js, module worker cùng origin;
   │             client.ts: timeout 30 s, Hủy = terminate; không có Worker → chạy inline)
   │  sources/index.ts  chọn bộ đọc theo đuôi file; .xls/.doc/PDF/HEIC/ảnh → hướng dẫn tiếng Việt
   │  sources/text.ts   papaparse (CSV/TSV/dán); decode UTF-8/BOM/UTF-16, fallback windows-1258,
   │                    luôn NFC; bảng Markdown; JSON (sao lưu → tripJson · mảng → bảng)
   │  sources/zip.ts    fflate Unzip + UnzipInflate ĐỒNG BỘ, đếm byte giải nén thật, trần 50 MB,
   │                    chỉ inflate entry cần (async API của fflate tạo worker blob: — CSP chặn)
   │  sources/xml.ts    saxen (SAX, chạy được trong worker — không có DOMParser ở đó), bỏ prefix
   │                    namespace, entity ngoài không bao giờ được đọc
   │  sources/xlsx.ts   workbook/rels/sharedStrings/styles/worksheets → bảng mỗi sheet hiện;
   │                    ô ngày/giờ theo numFmt (built-in + tùy chỉnh), hệ 1900/1904; số nguyên
   │                    viết gọn ("3460000.0" → "3460000"); trải ô gộp <mergeCell>; ảnh/biểu
   │                    đồ không bao giờ được giải nén; hyperlink ẩn (<hyperlink r:id> + rels
   │                    của sheet, =HYPERLINK("…")) → URL ghi thêm sau chữ của ô (chỉ http/https)
   │  sources/docx.ts   bảng w:tbl (nếu có bảng thật) hoặc đoạn w:p; chỉ chữ trong <w:t>
   │  (OCR ảnh — GĐ 8: tesseract.js worker riêng, /ocr/*, workerBlobURL: false → ra dòng văn bản)
   │  → SourceResult: bảng string[][] theo sheet | dòng string[] | tripJson
   ▼
Bước 2 — Ánh xạ cột (chỉ với bảng; lib/import/pipeline.ts + columns.ts)
   │  bỏ dòng trống/tựa đề phía trên tiêu đề · đoán cột theo tiêu đề VN/EN có/không dấu
   │  (không tiêu đề → theo nội dung) · người dùng sửa, chọn sheet · memory.ts nhớ theo bộ tiêu đề
   │  (chỉ các cột NGƯỜI DÙNG đã sửa, đè lên đoán mới — không ghim "Bỏ qua" của lần đoán cũ)
   │  pipeline.describeSheets: điểm từng sheet → mở sẵn sheet giống lịch trình nhất;
   │  columns.isSummaryTable: bảng "Tháng 1…12" → chặn; fillByContent: cột tên mơ hồ
   │  đoán theo nội dung (Loại, Đã thanh toán)
   ▼
Chuẩn hóa (hàm thuần): rows.ts (bảng → ImportRow[]: chỉ cột Ngày được thừa hưởng xuống,
   │  ô ngày-giờ cho ngày của chính dòng, ≥ 2 dòng trống kết thúc khối, dòng "Tổng…"
   │  bỏ chọn, link Maps tách khỏi Vị trí, payment.ts đọc Đã thanh toán / Thanh toán bằng) ·
   │  lines.ts (văn bản → ImportRow[] theo khối ngày, dòng nối → ghi chú) · dates.ts · times.ts ·
   │  category.ts · tiền = parseVnd · cắt chữ về trần tripSchema · fixYearRollover (31/12 → 1/1)
   │  · links.ts + rows.withLinks (mọi nguồn): URL ở cột link/Vị trí/tên/ghi chú → 1 link
   │    (Google Maps ưu tiên); có tọa độ → Place (maps.ts); cleanUrl chỉ nhận http(s)
   │  (dán: paste.ts đọc text/html của clipboard bằng DOMParser trên main thread → TSV có link)
   ▼
Bước 3 — Xem trước  desktop: PreviewTable.tsx (bảng) · điện thoại: PreviewCards.tsx (thẻ + Sheet
   │  "Sửa dòng") — cùng rows, cùng onChange; lọc Tất cả / Có cảnh báo / Bỏ chọn; thanh bước
   │  ImportSteps.tsx; tóm tắt trước khi lưu = summary.ts chạy thử applyImport (không lệch kết quả)
   │  sửa ô, bỏ dòng, xem cảnh báo, chọn đích;
   │  annotateForTarget: trùng hoạt động đã có (bỏ chọn sẵn), ngoài ngày chuyến;
   │  "Tìm tọa độ" từng dòng bằng Photon có sẵn (người dùng chọn — không gửi hàng loạt)
   ▼
Bước 4 — applyImport (lib/import/apply.ts, hàm thuần)
   │  ImportRow[] + đích → Trip mới (createTrip) hoặc Trip cũ đã gộp (theo ngày, chèn theo giờ,
   │  có thể nới ngày bằng updateTripInfo) — hoạt động có sẵn giữ nguyên object
   │  · tùy chọn paidAsExpenses: dòng "đã trả" có chi phí → thêm Expense (cùng ngày,
   │    activityId, không trùng ngày+số tiền+mô tả, ≤ LIMITS.expenses)
   │  → validateTripInput + tripSchema.safeParse + LIMITS — sai thì KHÔNG ghi, báo lý do
   ▼
insertTrip / updateTrip → IndexedDB (travel-planner:trips:<userId>) → hàng đợi sync
   → PUT /api/trips/:id (cùng version/409/offline như mọi lần sửa khác)
   → "Hoàn tác lần nhập": đặt lại trip trước khi gộp (updatedAt mới → cũng được sync)
```

**Lazy-load & PWA** — `vite-plugin-pwa` mặc định precache *mọi* `**/*.{js,css,html}`, kể cả
chunk lazy (đó là lý do bản đồ dùng được offline). Code nhập ít dùng nên KHÔNG vào precache.
`vite.config.ts` đặt tiền tố `import-` cho mọi chunk chứa `src/features/import/` hoặc
`src/lib/import/` (xét cả `facadeModuleId` — chunk facade của `import()` không có module riêng)
và **chỉ** cho worker nhập — worker của MapLibre đi qua cùng cấu hình worker nên phải giữ tên
cũ, nếu không bản đồ mất precache.

| Phần | Cách nạp | Precache | Cache sau lần dùng đầu |
| :--- | :--- | :--- | :--- |
| Hộp thoại + chuẩn hóa (`import-ImportDialog-*`, ~12 KB gzip) | `lazy()` khi bấm "Nhập" | `globIgnores: ['**/assets/import-*']` | runtime CacheFirst `import-code` |
| Worker nhập: papaparse + fflate + saxen + bộ đọc (`import-worker-*`, 45,7 KB) | `new Worker` khi đọc | như trên | như trên |
| Bộ đọc chạy inline khi không có Worker (`import-sources-*`) | `import()` dự phòng | như trên | như trên |
| OCR *(GĐ 8, chưa làm)*: `worker.min.js`, core WASM, `vie.traineddata.gz` | tải khi bấm "Đọc ảnh"; script build copy vào `dist/client/ocr/` | `globIgnores: ['ocr/**']` | runtime CacheFirst `/ocr/` + IndexedDB của tesseract (chỉ dữ liệu ngôn ngữ) |

Đo thật so với tag `v0.4`: precache 14 entry, **2198,75 → 2200,70 KiB** (+1,95 KiB: nút, `lazy()`
và class CSS mới; không có thư viện nào).

**CSP (`public/_headers`)** — phần bảng/văn bản/Word **không đổi CSP** (đã kiểm trong Chrome
headless với đúng chính sách production: 0 vi phạm). Chỉ khi làm OCR (GĐ 8) mới đổi, trong commit riêng:
`script-src 'self' 'wasm-unsafe-eval'` — chỉ cho biên dịch WebAssembly, **không** mở
`eval()`/`new Function()` của JS; không thêm domain (mọi file tự host), không cần `blob:`
(`workerBlobURL: false`).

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
| `src/store/tripOps.ts` | Mọi thay đổi dữ liệu trip là hàm thuần (hoạt động, đặt chỗ, chi tiêu, hành lý, nhân bản, `rekeyTrip`) |
| `src/store/templates.ts` | Mẫu hành lý: tải từ server, cache IndexedDB theo user |
| `src/lib/expenseStats.ts`, `expenseReport.ts` | Số liệu báo cáo chi tiêu, tóm tắt Zalo, CSV |
| `src/lib/tripBackup.ts`, `download.ts` | Xuất/nhập JSON (validate bằng `tripSchema`), tải file, tên file an toàn |
| `src/types/tripSchema.ts`, `templateSchema.ts` | Zod dùng chung client + Worker — một nguồn quy tắc validate |
| `src/lib/import/` *(GĐ 5)* | `sources/` đọc từng định dạng (zip/xml/xlsx/docx/text), các file chuẩn hóa (`columns`, `dates`, `times`, `rows`, `lines`, `category`), `pipeline.ts`, `apply.ts` (`applyImport`), `worker.ts` + `client.ts` (parser ngoài main thread) |
| `src/features/import/` *(GĐ 5)* | `ImportDialog.tsx` (nguồn → ánh xạ cột → xem trước → lưu → hoàn tác), `PreviewTable.tsx` |
| `src/types/limits.ts` | Giới hạn mảng của trip dùng chung client + Worker (`LIMITS`) |
| `dist/` | Kết quả build — thứ thực sự được upload (không commit) |
| `.wrangler/state/` | D1 local — dữ liệu test trên máy (không commit) |
| `package.json` | Định nghĩa mọi lệnh `npm run …` và danh sách thư viện |
| `.github/workflows/ci.yml` | GitHub tự chạy check + audit + build mỗi lần push |

---

## 8. Tóm gọn một câu

> **Code của bạn là một React app (chạy trong trình duyệt) và một hàm Hono (chạy trong workerd). `wrangler.jsonc` nối chúng với nhau và với database D1. Vite + workerd mô phỏng trọn vẹn hệ thống đó trên máy bạn khi dev; `wrangler deploy` chuyển đúng hệ thống đó lên mạng toàn cầu của Cloudflare — không cần cài hay vận hành server nào.**


## Service worker (PWA, từ v0.3)
- `vite-plugin-pwa` generateSW, **registerType `prompt`** (từ fix #23; trước đó `autoUpdate`); precache app shell (~2MB).
- **Cập nhật bản mới (fix #23):** SW mới cài ngầm rồi **chờ** — tab đang mở vẫn chạy bản cũ với precache cũ (offline vẫn trọn vẹn), không còn `skipWaiting`/`clientsClaim` tự động giữa phiên (nguyên nhân trắng trang: SW mới kích hoạt + `cleanupOutdatedCaches` xóa chunk mà `index.html` cũ còn trỏ tới). `src/components/UpdatePrompt.tsx` (`useRegisterSW` của `virtual:pwa-register/react`, cũng là chỗ đăng ký SW — không còn `registerSW.js`, thay bằng chunk `workbox-window` trong precache) hiện thanh "Có bản mới · Tải lại / Để sau" (`Z.updatePrompt`) khi `needRefresh`; "Tải lại" gửi `SKIP_WAITING` rồi reload (5 s không thấy SW mới nắm quyền thì vẫn reload); đóng hết tab thì SW mới tự lên ở lần mở sau. Kiểm bản mới mỗi giờ khi online (một lịch mỗi trang). Vẫn bật `clientsClaim` (chỉ chiếm trang chưa có SW — lần cài đầu được điều khiển ngay, cache tile/chunk nhập từ phiên đầu); `skipWaiting` chỉ chạy khi nhận tin `SKIP_WAITING`.
- **Chunk tải lỗi (fix #23, lớp 2):** `vite:preloadError` (mọi `import()` động đi qua preload helper của Vite) → `src/lib/chunkReload.ts` reload **đúng một lần** mỗi phiên tab (cờ `sessionStorage` đặt trước khi reload, xóa sau 15 s chạy ổn), kích hoạt SW đang chờ trước nếu có; offline thì không reload. `AppErrorBoundary` thay trang trắng bằng "Đang tải lại bản mới…" hoặc "Tải không được — thử đóng và mở lại app." + nút Tải lại. Bản đồ (`TripMap`, `PickMap`) có `SectionBoundary` riêng: chunk bản đồ lỗi chỉ làm ô bản đồ báo "Không tải được bản đồ." + Tải lại, lịch trình xung quanh vẫn dùng được.
- Runtime cache: tile có phiên bản `/planet/<8 chữ số>…` → CacheFirst (maxEntries 400/30 ngày, statuses [200], purgeOnQuotaError); style/font/sprite/TileJSON không phiên bản → StaleWhileRevalidate; photon search → NetworkOnly (không lưu lịch sử tìm kiếm).
- `navigateFallbackDenylist: [/^\/api\//]` — API không bao giờ trả về app shell.
- *(GĐ 5)* Chunk nhập (`assets/import-*`, gồm worker nhập) bị loại khỏi precache, chỉ cache runtime (`import-code`) sau lần dùng đầu; file OCR (`/ocr/*`, GĐ 8) sẽ làm giống vậy — xem mục 6.7.
- Đồng bộ xung đột/invalid: banner ở SyncBadge; FAB ẩn khi có xung đột.

## Z-index (src/lib/z.ts)
cardMenu 20 < dockedBar 30 (ô thêm món dính đáy, cố ý dưới banner) < conflictBanner 40 < invalidBanner 45 < stickyBar 900 = bottomNav 900 < header 1000 < fab 1100 < updatePrompt 1150 (thanh "Có bản mới") < toast 1200 < modal 1300
