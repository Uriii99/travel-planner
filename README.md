# Travel Planner

Ứng dụng web cá nhân để **lên kế hoạch du lịch** và **theo dõi hành trình trong lúc đi**. Lên plan trên laptop, mở trên điện thoại khi đi, dữ liệu luôn đồng bộ và vẫn xem được khi mất mạng.

Chạy hoàn toàn trên **Cloudflare (Workers + Static Assets + D1)**, chi phí 0đ với quy mô dùng cá nhân.

> Lộ trình phát triển chi tiết: xem [ROADMAP.md](./ROADMAP.md) · Cách làm việc, lệnh, deploy, sự cố: xem [WORKFLOW.md](./WORKFLOW.md) · Cách hệ thống chạy (các luồng dev/build/deploy/request): xem [ARCHITECTURE.md](./ARCHITECTURE.md) · Thiết kế giao diện: xem [docs/UI_UX_SPEC.md](./docs/UI_UX_SPEC.md)

---

## Mục đích

- **Một nơi cho cả chuyến đi:** lịch trình theo ngày, bản đồ, đặt chỗ, chi phí, hành lý — thay cho Sheets + Google Maps + ghi chú điện thoại.
- **Kiểm tra cung đường trực quan:** nhìn bản đồ theo ngày để biết có đi vòng vèo, ngược đường không.
- **Dùng tốt trong lúc đi:** mở app là thấy ngay việc tiếp theo, đánh dấu đã đi/bỏ qua, ghi chi phí phát sinh, hoạt động cả khi offline.
- **Gọn nhẹ, miễn phí:** không server, không tự viết hệ thống đăng nhập.

Phạm vi: **dùng cá nhân, du lịch trong nước** (tiền tệ VND, múi giờ `Asia/Ho_Chi_Minh`).

---

## Tính năng

### Lên kế hoạch (trước chuyến đi)
| Tính năng | Chi tiết |
| :--- | :--- |
| Chuyến đi | Tạo/sửa/xóa chuyến đi; chọn ngày bắt đầu–kết thúc, tự sinh danh sách ngày. |
| Lịch trình theo ngày | Thêm/sửa/xóa hoạt động (giờ, địa điểm, loại, chi phí dự kiến, ghi chú, link). Kéo thả đổi thứ tự hoặc chuyển sang ngày khác. |
| Dạng bảng | Xem lịch trình dạng bảng (Giờ, Hoạt động, Địa điểm, Loại, Chi phí, Ghi chú, **Google Maps**) bên cạnh dạng thẻ. Trên mobile hiện dạng thẻ có nút Google Maps. |
| Link Google Maps | Mỗi hoạt động có nút mở Google Maps (trên điện thoại mở thẳng app); nút "Mở lộ trình cả ngày" chứa toàn bộ điểm theo thứ tự. Miễn phí, không cần API key. |
| Tìm địa điểm | Gợi ý khi gõ (Photon/OSM), hoặc dán link Google Maps để lấy tọa độ, hoặc chọn trực tiếp trên bản đồ. |
| Bản đồ lộ trình | Marker đánh số theo thứ tự trong ngày, đường nối giữa các điểm, click đồng bộ giữa thẻ hoạt động và bản đồ. |
| Đặt chỗ | Lưu vé xe/tàu/máy bay, khách sạn, thuê xe: giờ đi–đến (nhận–trả phòng, nhận–trả xe), mã đặt chỗ (bấm để sao chép), địa điểm (mở Google Maps), giá gõ kiểu `1tr5`. Hiện đúng ngày trên lịch trình và màn Hôm nay. Giá khách sạn / thuê xe khi ghi chi được chia theo từng đêm / ngày trong báo cáo (thuê xe có giờ nhận–trả: đếm theo khối 24 giờ); sửa đặt chỗ thì khoản chi đi theo; xóa đặt chỗ thì khoản chi vẫn giữ (có "Xóa luôn"). |
| Ngân sách | Đặt ngân sách khi tạo/sửa chuyến (gõ `5tr`), xem chi phí dự kiến của hoạt động trong từng ngày trên lịch trình. |
| Checklist hành lý | Danh sách đồ mang theo, nhóm theo loại, tick đã chuẩn bị. **Mẫu** lưu theo tài khoản (dùng được trên mọi thiết bị); áp mẫu chỉ **thêm món còn thiếu**, không xóa món đã có. |
| Nhân bản / sao lưu | Nhân bản chuyến cũ thành kế hoạch mới (trạng thái, nhật ký, chi tiêu được làm mới). Xuất chuyến đi ra file JSON và nhập lại (khôi phục đầy đủ, kể cả chi tiêu). |

### Theo dõi hành trình (trong chuyến đi)
| Tính năng | Chi tiết |
| :--- | :--- |
| Màn hình "Hôm nay" | Hiện hoạt động hiện tại/tiếp theo, đặt chỗ trong ngày, nút chỉ đường Google Maps. |
| Trạng thái hoạt động | `Chưa đi` / `Đã đi` / `Bỏ qua`; dời nhanh hoạt động bị bỏ sang ngày khác. |
| Nhật ký | Ghi chú cảm nhận sau mỗi điểm đến. |
| Offline | Cài như app (PWA), xem và chỉnh sửa khi mất mạng, tự đồng bộ khi có mạng lại. |

### Quản lý chi tiêu
| Tính năng | Chi tiết |
| :--- | :--- |
| Nhập nhanh | Nút "+ Chi tiêu" ở mọi màn hình; gõ tiền kiểu Việt `50k`, `1tr2`, `1.5tr` → tự đổi thành số; chọn danh mục bằng nút bấm. |
| Thông tin khoản chi | Số tiền, danh mục (Ăn uống, Di chuyển, Lưu trú, Vé tham quan, Mua sắm, Khác), hình thức thanh toán (Tiền mặt / Chuyển khoản / Thẻ), ngày, ghi chú, gắn với hoạt động (tùy chọn). |
| Tổng kết | Tổng đã chi, còn lại so với ngân sách, trung bình/ngày, 5 khoản chi lớn nhất; chia theo danh mục (cả chuyến và từng ngày), theo hình thức thanh toán. Lọc danh sách chi theo danh mục / hình thức / ngày. |
| Biểu đồ | Thanh ngang theo danh mục (cả chuyến và từng ngày), thanh tiến độ ngân sách: vàng từ 80%, đỏ khi vượt. Vẽ bằng CSS thuần — không thư viện biểu đồ, chạy cả khi offline. |
| Báo cáo cuối chuyến | Ở đầu tab Chi tiêu: sao chép tóm tắt dạng text để gửi Zalo/Messenger, xuất CSV (UTF-8 có BOM) mở bằng Excel — có cột "Nhóm" và phần "TỔNG KẾT" cuối file. Chi tiêu chia 3 nhóm: **Cố định** (từ Đặt chỗ hoặc tick "Khoản cố định"), **Phát sinh**, **Ngoài kế hoạch**; "Phát sinh mỗi ngày" chỉ tính nhóm Phát sinh. |
| *(Sau)* Chia tiền nhóm | Ai trả, chia cho ai, cuối chuyến tính ai cần chuyển cho ai bao nhiêu. |

### Nhập lịch trình *(Giai đoạn 5)*
| Tính năng | Chi tiết |
| :--- | :--- |
| Nguồn hỗ trợ | **Dán** vùng copy từ Google Sheet/Excel hoặc văn bản; file `.csv`/`.tsv`, `.xlsx` (Excel, Google Sheet tải về), `.docx`, `.txt`, `.md`, `.json` (file sao lưu của app hoặc danh sách dòng). Mở bằng nút **Nhập** ở danh sách chuyến đi, hoặc nút nhập trên đầu trang một chuyến đi để gộp vào chuyến đó. |
| Tự nhận diện | Cột Ngày / Giờ / Hoạt động / Địa điểm / Ghi chú / Chi phí theo tiêu đề tiếng Việt hoặc Anh; ngày kiểu `10/3`, `Thứ 2`, `Ngày 1`; giờ kiểu `8h30`, `08:00–09:30`; tiền kiểu `150k`, `1tr2`. |
| Bảng tính thực tế | Workbook nhiều sheet: tự mở sheet giống lịch trình nhất, nhận ra và chặn sheet thống kê theo tháng; bỏ qua dòng trống, dòng "Tổng…", ô tổng bên lề; ô ngày chỉ ghi ở dòng đầu mỗi khối (hoặc ô gộp) được trải xuống; đặt chỗ trước chuyến chưa có ngày → **gán ngày** một lần cho cả loạt; danh sách "quán muốn thử" dưới lịch trình bỏ chọn sẵn; đọc cột Loại hoạt động, Vị trí (kể cả link Google Maps), Đã thanh toán, Thanh toán bằng. |
| Link Google Maps | Lấy cả link **ẩn** (tên địa điểm được gắn hyperlink trong Excel/Google Sheets, kể cả khi copy-dán), cột Link/Bản đồ riêng hoặc link lẫn trong Vị trí/ghi chú. Link có tọa độ → hoạt động có địa điểm trên bản đồ ngay; link rút gọn `maps.app.goo.gl` được giữ để mở chỉ đường và lấy tọa độ bằng một nút ở Xem trước. Chỉ nhận `http(s)`. |
| Chi tiêu từ file | Dòng có chi phí và **Đã thanh toán** → tùy chọn ghi luôn vào Chi tiêu (cùng ngày, gắn với hoạt động, không ghi trùng khi nhập lại); khoản chưa trả giữ là chi phí dự kiến. |
| Xem trước | Luôn có bước xem trước: sửa từng ô (cả "đã trả"), bỏ dòng lỗi, xem cảnh báo, chọn **tạo chuyến mới** hoặc **gộp vào chuyến có sẵn**; tìm tọa độ địa điểm từng dòng; hoàn tác lần nhập. |
| Riêng tư & chi phí | File được đọc **ngay trên trình duyệt**, không gửi lên server hay dịch vụ ngoài — 0đ. Kết quả lưu như mọi lần sửa khác (offline được, tự đồng bộ). |
| Giới hạn | File ≤ 5 MB, ≤ 2 000 dòng mỗi lần. Không hỗ trợ link Google Sheet (dùng copy-dán hoặc tải CSV/xlsx), `.xls`/`.doc` đời cũ, PDF. **Chưa đọc chữ từ ảnh** — copy chữ trong ảnh bằng Google Lens / Live Text trên điện thoại rồi dán vào ô "Dán nội dung" (OCR trong app để Giai đoạn 9). |

### Giai đoạn sau
- **GĐ 6 — Nâng cấp giao diện:** bản sắc "Sổ Tay Hành Trình" (đổi thành **"Sổ Tay Kế Hoạch"** ngày 04/12/2026 — mọi loại kế hoạch, không chỉ du lịch), thanh tab đáy dùng một tay, màn Hôm nay và trạng thái đồng bộ rõ hơn — thiết kế ở [docs/UI_UX_SPEC.md](./docs/UI_UX_SPEC.md).
- *(GĐ 9)* AI gợi ý lịch trình và **Smart Import** bằng AI cho văn bản/ảnh không có cấu trúc (dùng chung màn xem trước của Giai đoạn 5).
- Link chia sẻ chỉ-xem, in/xuất PDF, đường đi thực tế + thời gian di chuyển.
- Đính kèm file vé/voucher (Cloudflare R2): **làm trên nhánh riêng**, không thuộc Giai đoạn 4 — GĐ4 không dùng R2 và không thêm binding nào ngoài D1.

---

## Kiến trúc

```
Trình duyệt (React PWA)
  ├─ Zustand store  ──persist──>  IndexedDB (bản sao offline + hàng đợi đồng bộ)
  └─ fetch /api/*
        │   (cookie phiên đăng nhập — chỉ bạn mới gọi được)
        ▼
Cloudflare Worker (Hono)
  ├─ Static Assets: phục vụ frontend đã build
  ├─ /api/auth/*         đăng nhập / đăng xuất / kiểm tra phiên
  ├─ /api/trips/*        CRUD chuyến đi (đặt chỗ, chi tiêu, hành lý nằm trong JSON chuyến đi)
  ├─ /api/checklist-templates/*  mẫu hành lý theo tài khoản
  ├─ /api/geo/*          proxy tìm địa điểm, giải link Google Maps rút gọn
  └─ D1 (SQLite)         lưu chuyến đi dạng JSON + mẫu hành lý
```

**Nguyên tắc lưu trữ:**
- **D1 là nguồn dữ liệu chính.** IndexedDB chỉ là bản sao để mở nhanh và dùng offline.
- Mỗi lần sửa: cập nhật store → lưu IndexedDB → đẩy lên server (debounce). Offline thì xếp hàng, có mạng lại thì đẩy lên.
- Xung đột: mỗi chuyến đi có `version`; server từ chối nếu version cũ, client tải bản mới về (đủ cho 1 người dùng nhiều thiết bị).

**Bảo mật:** nhiều tài khoản (đăng ký bằng mã mời), mật khẩu tự làm trong Worker, không dùng Zero Trust. Mật khẩu chỉ lưu dạng hash PBKDF2 trong D1; đăng nhập xong nhận cookie phiên có chữ ký. Mọi `/api/*` (trừ đăng nhập/đăng ký/đặt lại/đăng xuất và health) bắt buộc có phiên hợp lệ, mọi dữ liệu lọc theo `user_id`. Chi tiết ở mục [Bảo mật](#bảo-mật).

---

## Mô hình dữ liệu

Mỗi chuyến đi lưu thành một tài liệu JSON:

```ts
type Trip = {
  id: string;
  name: string;
  startDate: string;          // YYYY-MM-DD
  endDate: string;
  budget?: number;            // VND
  days: Day[];
  bookings: Booking[];
  expenses: Expense[];
  checklist: ChecklistItem[];
  version: number;
  updatedAt: string;
};

type Day = { id: string; date: string; title?: string; activities: Activity[] };

type Activity = {
  id: string;
  title: string;
  startTime?: string;         // HH:mm
  endTime?: string;
  place?: Place;
  category: 'sight' | 'food' | 'move' | 'stay' | 'shopping' | 'other';
  plannedCost?: number;
  status: 'planned' | 'done' | 'skipped';
  note?: string;              // ghi chú khi lên plan
  journal?: string;           // nhật ký sau khi đi
  link?: string;
};

type Place = {
  name: string;
  lat: number;
  lng: number;
  address?: string;
  mapsUrl?: string;           // link Google Maps người dùng dán vào (ưu tiên dùng khi mở Google Maps)
};

type Booking = {
  id: string;
  type: 'flight' | 'train' | 'bus' | 'hotel' | 'rental' | 'other';  // rental = thuê xe
  title: string;
  start: string;              // ISO datetime
  end?: string;
  code?: string;              // mã đặt chỗ
  place?: Place;
  cost?: number;
  note?: string;
};

type Expense = {
  id: string;
  date: string;               // YYYY-MM-DD
  amount: number;             // số nguyên VND
  category: ExpenseCategory;
  paymentMethod: 'cash' | 'transfer' | 'card';
  note?: string;
  activityId?: string;
  source?: 'import';          // khoản tạo từ nhập lịch trình ("đã thanh toán") — nhãn "từ file"
  bookingId?: string;         // ghi từ đặt chỗ ("Ghi chi") — đi theo giá / ngày / loại của đặt chỗ
  spreadDays?: number;        // 2–60: một lần trả, báo cáo chia đều cho N ngày / đêm
  fixed?: boolean;            // khoản cố định; không có = cố định khi còn bookingId
  createdAt: string;
};

type ExpenseCategory = 'food' | 'transport' | 'stay' | 'ticket' | 'shopping' | 'other';

type ChecklistItem = { id: string; text: string; group?: string; checked: boolean };
```

Bảng D1:

```sql
CREATE TABLE trips (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,      -- chủ sở hữu (migration 0003)
  data        TEXT NOT NULL,      -- JSON của Trip
  version     INTEGER NOT NULL,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);

CREATE TABLE checklist_templates (
  id       TEXT PRIMARY KEY,
  user_id  TEXT NOT NULL,       -- mẫu thuộc về một tài khoản; tối đa 50 mẫu/tài khoản
  name     TEXT NOT NULL,
  data     TEXT NOT NULL        -- JSON: { text, group? }[] (≤ 200 món)
);
```

---

## Tech Stack

| Phần | Công nghệ |
| :--- | :--- |
| Hạ tầng | Cloudflare Workers + Static Assets, D1; `wrangler` để dev/deploy |
| Đăng nhập | Tự làm: PBKDF2 (WebCrypto) + cookie phiên ký HMAC, không thư viện ngoài |
| API | Hono (+ Zod để validate dữ liệu) |
| Frontend | React + TypeScript + Vite |
| UI | Tailwind CSS, Lucide Icons; 2 cột trên desktop, tab trên mobile |
| State & offline | Zustand + IndexedDB (`idb-keyval`), `vite-plugin-pwa` |
| Kéo thả | `@dnd-kit/core`, `@dnd-kit/sortable` |
| Bản đồ | MapLibre GL + bản đồ vector OpenFreeMap (dữ liệu OSM, miễn phí, không cần key), chỉnh style cho Việt Nam: bỏ mọi đường ranh giới tranh chấp/trên biển (không có “đường lưỡi bò”), nhãn tiếng Việt, ghi rõ Quần đảo Hoàng Sa / Trường Sa (Việt Nam) |
| Biểu đồ chi tiêu | CSS thuần (Tailwind) — không dùng thư viện biểu đồ |
| Test | Vitest (ưu tiên các hàm thuần: `parseVnd`, tính tổng kết) |
| Tìm địa điểm | Photon (autocomplete), parse link Google Maps; Nominatim chỉ là phương án dự phòng (≤ 1 req/s, chưa dùng) |
| *(GĐ 5)* Nhập lịch trình | Chạy trên trình duyệt, trong Web Worker, chỉ tải khi dùng: `papaparse` (CSV/TSV/dán), `fflate` (giải nén `.xlsx`/`.docx`, đồng bộ, có trần) + `saxen` (đọc XML trong worker) — bộ đọc `.xlsx`/`.docx` là code của dự án. *(GĐ 9)* `tesseract.js` tự host cho OCR ảnh. Không dùng SheetJS (bản trên npm có lỗ hổng high) hay `read-excel-file` (tạo worker `blob:` mà CSP chặn) |
| *(GĐ 9)* AI | Gemini API — tên model đặt trong biến môi trường, không hard-code |

---

## Cấu trúc thư mục (dự kiến)

```
.
├─ src/                 # Frontend React
│  ├─ features/         # trips, itinerary, map, today, expenses, bookings, checklist, import (GĐ 5)
│  ├─ store/            # Zustand store, persist, sync
│  ├─ lib/              # geo, date, money (parseVnd, formatVnd), expense summary, import/ (GĐ 5: sources, chuẩn hóa, apply, worker)
│  └─ types/            # kiểu dữ liệu dùng chung với worker
├─ worker/              # Hono API chạy trên Cloudflare Worker
│  ├─ routes/
│  └─ index.ts
├─ migrations/          # SQL migration cho D1
├─ wrangler.jsonc
└─ vite.config.ts
```

---

## Bảo mật

Dựa trên OWASP ASVS / OWASP Top 10, áp dụng ở mức phù hợp cho app cá nhân.

| Lớp | Biện pháp |
| :--- | :--- |
| Đăng nhập | Nhiều tài khoản (username + mật khẩu ≥ 12 ký tự), đăng ký cần **mã mời** (`INVITE_CODE` trong secret, so sánh thời gian hằng). Hash PBKDF2-SHA256 (≥ 600k vòng, salt ngẫu nhiên) trong D1; username không tồn tại vẫn băm giả chống timing attack. |
| Phiên | Cookie `__Host-session` chứa `{ userId, username, tv, exp }` ký HMAC-SHA256 (khóa trong secret), `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, hết hạn sau 30 ngày; `tv` (token_version) kiểm tra với D1 mỗi request nên đặt lại mật khẩu vô hiệu mọi phiên cũ; đổi khóa = thu hồi mọi phiên. Có đăng xuất. |
| Chống dò mật khẩu | Giới hạn 20 lần sai / 15 phút mỗi IP **và** 5 lần / 15 phút mỗi username (đếm nguyên tử trong D1), áp cho đăng nhập, đăng ký và đặt lại mật khẩu; không có khóa toàn hệ thống (tránh bị khóa chéo cả gia đình); thông báo lỗi giống nhau cho mọi trường hợp sai. |
| Phân quyền API | Middleware bắt buộc phiên hợp lệ cho mọi `/api/*` trừ `/api/auth/login`, `/api/auth/register`, `/api/auth/reset-password`, `/api/auth/logout` (luôn xóa được cookie kể cả khi phiên đã chết) và `/api/health`; thiếu/sai → `401`. Mọi truy vấn trips lọc theo `user_id` của phiên — user này không đọc/sửa/xóa được dữ liệu user khác (chống IDOR). Request ghi dữ liệu kiểm tra header `Origin`. Tắt preview URLs. |
| Dữ liệu vào | Mọi body/params của API validate bằng Zod; giới hạn kích thước request (1 MB); chỉ dùng prepared statement (`.bind()`) với D1, không nối chuỗi SQL. Tiền là số nguyên VND ≤ 10¹², ngày phải là ngày lịch thật, giờ đặt chỗ đúng dạng `YYYY-MM-DDTHH:MM` và giờ kết thúc không trước giờ bắt đầu, chuỗi/mảng đều có giới hạn độ dài. Client kiểm tra **cùng một schema** trước khi lưu và khi nhập file JSON, nên dữ liệu không hợp lệ không bao giờ vào hàng đợi đồng bộ. |
| Mẫu hành lý | Mọi truy vấn lọc theo `user_id` của phiên; upsert một câu lệnh nguyên tử chỉ ghi khi bản ghi thuộc chính user (trùng id của người khác → `404`); tối đa 50 mẫu/tài khoản (`409`). |
| Xuất file | CSV chặn chèn công thức Excel (ô bắt đầu bằng `=`, `+`, `-`, `@` được thêm `'`); tên file chỉ gồm `[a-z0-9-]`. |
| Trình duyệt | CSP chặt (`default-src 'self'`, chỉ mở đúng domain cần như tile bản đồ), HSTS, `nosniff`, chặn nhúng iframe, `Referrer-Policy`, `Permissions-Policy`; render text người dùng nhập qua React (không dùng `dangerouslySetInnerHTML`). *(GĐ 9, nếu làm OCR)* thêm `'wasm-unsafe-eval'` vào `script-src` — chỉ cho biên dịch WebAssembly, không mở `eval` JS, không thêm domain. |
| Nhập file *(GĐ 5)* | Đọc hoàn toàn ở client, file không rời máy; giới hạn cỡ (5 MB), chặn zip bomb cho `.docx`/`.xlsx` (đếm byte giải nén thật, ≤ 50 MB), ≤ 2 000 dòng; nội dung coi là không tin cậy (XML đọc bằng `saxen` chỉ lấy chữ, không đọc entity ngoài → không XXE; hiển thị chỉ qua React text); kết quả phải qua `tripSchema` + giới hạn mảng trước khi lưu. Không cần đổi CSP — đã kiểm trong Chrome với đúng CSP production. |
| Bí mật | API key chỉ nằm trong Worker secrets (`wrangler secret put`) và `.dev.vars` local (đã gitignore); không bao giờ gửi xuống trình duyệt hay ghi log. |
| Lỗi & log | Trả thông báo lỗi chung chung, chi tiết chỉ ghi log phía server; không log dữ liệu chuyến đi hay token. |
| Chia sẻ *(sau)* | Token ngẫu nhiên ≥ 128 bit, chỉ-xem, thu hồi được, `noindex`. |
| AI *(GĐ 9)* | Nội dung gửi AI coi là dữ liệu không tin cậy; output AI validate bằng Zod trước khi dùng; giới hạn kích thước file và số lần gọi. |
| Phụ thuộc | Chỉ cài bản phát hành ≥ 7 ngày; `npm audit` trước mỗi lần deploy; Dependabot (cooldown 7 ngày); chỉ cho phép install script của gói đã duyệt (`allowScripts`). |
| Mã nguồn | Repo GitHub Private; bật secret scanning + push protection; không commit `.env`, `.dev.vars`, token. |
| Sao lưu | Xuất JSON trước mỗi migration; D1 Time Travel cho phép khôi phục về thời điểm trước. |
### Vận hành tài khoản & phiên

**Thêm người dùng mới:** người đó tự mở app → tab **Tạo tài khoản** → nhập username, mật khẩu (≥ 12 ký tự) và **mã mời**. Không có cách đăng ký khi không có mã mời.

**Đổi mã mời** (khi nghi bị lộ — mã mời CHỈ dùng để đăng ký tài khoản mới, không ảnh hưởng tài khoản đã tạo và **không** dùng được để đặt lại mật khẩu):

```bash
npx wrangler secret put INVITE_CODE   # nhập mã mới khi được hỏi
npm run deploy
```

**Quên/đặt lại mật khẩu:** màn đăng nhập → **Quên mật khẩu?** → nhập username, **mã khôi phục** (`RESET_CODE`) và mật khẩu mới. Mã khôi phục là secret **chỉ chủ sở hữu biết** — khác hoàn toàn mã mời: ai biết mã khôi phục đặt lại được mật khẩu của BẤT KỲ tài khoản nào, nên tuyệt đối không đưa cho người thân; người thân quên mật khẩu thì nhờ chủ sở hữu thực hiện hộ. Sau khi đặt lại, mọi phiên đăng nhập cũ của tài khoản đó lập tức vô hiệu (cơ chế `token_version`) — bắt buộc đăng nhập lại bằng mật khẩu mới. Đặt/cập nhật mã khôi phục: `npx wrangler secret put RESET_CODE` rồi `npm run deploy` (không ảnh hưởng phiên đang đăng nhập).

**Giám sát CPU:** các endpoint auth tốn CPU cho PBKDF2 (600k vòng chained, giới hạn workerd 100k vòng/lần derive). Đường sai mã khôi phục/mật khẩu dùng DUMMY_HASH nên rẻ hơn, nhưng khi nghi bị tấn công brute-force hãy xem CPU thực tế tại Cloudflare Dashboard → Workers → travel-planner → Observability — nếu vượt ngân sách gói Free, nâng cấp paid plan hoặc thêm Turnstile.

**Thu hồi mọi phiên đăng nhập** (mọi thiết bị phải đăng nhập lại — dùng khi nghi lộ mật khẩu/mất thiết bị):

```bash
npm run auth:setup   # script sinh SESSION_SECRET mới (và đặt lại cả INVITE/RESET — ghi lại chúng)
npm run deploy
```

Vì cookie phiên được ký bằng `SESSION_SECRET`, đổi khóa làm mọi cookie cũ không còn hợp lệ.

**Tìm địa điểm từ link Google không có tọa độ (issue #91):** Worker hỏi VietMap → Goong → Photon. Hai key là tùy chọn — thiếu key thì bỏ qua nguồn đó, vẫn chạy bằng Photon. Photon chỉ được gửi khi sau 0,5 s VietMap/Goong chưa chắc chắn, và bị hủy ngay khi đã có kết quả chắc. VietMap/Goong chỉ được gọi sau khi trang Google trả lời mà không có sẵn pin — link có pin không tốn lượt nào. Cả hai bị chặn trần cứng trong code (`worker/geo/providers.ts`, tính theo giờ Việt Nam): VietMap `VIETMAP_DAILY_CAP` = 500 request/ngày (mỗi lần tra tính 2: tìm + lấy tọa độ, giữ chỗ cả 2 trước khi gửi — còn đúng 1 chỗ thì không tra, nên thực tế dừng ở 499–500), Goong `GOONG_DAILY_CAP` / `GOONG_MONTHLY_CAP` vì tính phí sau phần miễn phí. Mọi request đã gửi đi đều bị tính vào trần, dù kết quả là gì (hết giờ, lỗi 4xx/5xx, dữ liệu hỏng) — chỉ hoàn lượt cho request chưa gửi, nên số request gửi đi không bao giờ vượt trần, bất kể nhà cung cấp tính phí request lỗi hay không. **Chạy migration 0007 (bảng `geo_quota`) trước khi deploy bản có key**; thiếu bảng (không đếm được) thì cả VietMap và Goong đều không được gọi, chạy bằng Photon, không lỗi 500, kết quả chưa chắc chỉ cache 1 ngày; log Worker ghi `geo_quota unavailable` (một lần mỗi isolate) để dễ nhận ra. Nên đặt thêm cảnh báo/giới hạn chi tiêu trên dashboard của hai nhà cung cấp làm chốt chặn cuối.

```bash
npm run db:migrate:remote              # áp migration 0007_geo_quota
npx wrangler secret put VIETMAP_API_KEY
npx wrangler secret put GOONG_API_KEY
npm run deploy
```

---

## Lưu ý khi dùng dịch vụ miễn phí

- **Nominatim:** tối đa 1 request/giây, không dùng cho autocomplete, phải gửi User-Agent → dùng Photon cho gợi ý khi gõ.
- **Tile bản đồ (OpenFreeMap):** không tải trước hàng loạt; khi offline bản đồ chỉ hiện vùng đã xem (cache), danh sách lịch trình vẫn dùng bình thường.
- **Đường nối trên bản đồ là đường thẳng**, đủ để kiểm tra thứ tự; đường đi thực tế (OSRM/OpenRouteService) để giai đoạn sau.
