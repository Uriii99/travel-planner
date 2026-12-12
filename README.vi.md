# ✈️ Sổ Tay Chuyến Đi

🌐 **Tiếng Việt** · [English](README.md)

**Lên kế hoạch, ghi lại đặt chỗ và theo dõi chi tiêu cho mỗi chuyến đi.**
Lịch trình theo ngày, bản đồ, đặt chỗ, chi phí và hành lý — thay cho Sheets + Google Maps + ghi chú rời rạc.
Dữ liệu tự đồng bộ, vẫn xem và sửa được khi mất mạng.

[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg)](LICENSE)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1-f38020)
![React](https://img.shields.io/badge/React-19-61dafb)
![Chi phí](https://img.shields.io/badge/chi%20phí-0đ%20(quy%20mô%20cá%20nhân)-success)

<p align="center">
  <img src="docs/screenshots/login-desktop.webp" alt="Màn hình đăng nhập trên máy tính" width="720">
</p>
<p align="center">
  <img src="docs/screenshots/login-mobile.webp" alt="Màn hình đăng nhập trên điện thoại" width="260">
</p>

> Lộ trình chi tiết: [Lộ trình](./docs/roadmap.vi.md) · Cách làm việc: [Hướng dẫn phát triển](./docs/development.vi.md) · Kiến trúc: [Kiến trúc](./docs/architecture.vi.md) · Thiết kế giao diện: [docs/ui_ux_design.md](./docs/ui_ux_design.vi.md)

---

## 🧭 Giới thiệu

| | |
| :--- | :--- |
| **Cho ai** | Người đi du lịch cá nhân hoặc theo nhóm nhỏ, chủ yếu trong nước. |
| **Giải quyết gì** | Lịch trình rải rác ở nhiều nơi, không thấy cung đường, quên đặt chỗ, khó theo dõi chi tiêu khi đang đi. |
| **Khác biệt** | Bản đồ theo ngày, đặt chỗ hiện đúng ngày, chi tiêu gắn với hoạt động, và chạy offline trên điện thoại. |
| **Phạm vi** | Dùng cá nhân. Tiền tệ VND, múi giờ `Asia/Ho_Chi_Minh`. |

---

## ✨ Tính năng

### 🗓️ Lên kế hoạch
- **Chuyến đi & lịch trình theo ngày:** tạo chuyến, tự sinh danh sách ngày, thêm hoạt động có giờ, địa điểm, loại, chi phí dự kiến. Kéo thả để đổi thứ tự hoặc chuyển ngày.
- **Bản đồ lộ trình:** marker đánh số theo thứ tự trong ngày, đường nối các điểm, bấm thẻ hoặc marker là đồng bộ hai bên.
- **Tìm địa điểm 3 cách:** gõ tên, dán link Google Maps (lấy tọa độ tự động), hoặc chọn trực tiếp trên bản đồ.
- **Đặt chỗ:** vé xe/tàu/máy bay, khách sạn, thuê xe — có giờ đi–đến, mã đặt chỗ (bấm để sao chép), địa điểm, giá. Hiện đúng ngày trên lịch trình.
- **Hành lý:** checklist nhóm theo loại, lưu mẫu để dùng lại trên mọi thiết bị.
- **Nhân bản & sao lưu:** nhân bản chuyến cũ, xuất/nhập JSON đầy đủ.

### 🧳 Theo dõi hành trình
- **Màn "Hôm nay":** việc tiếp theo, đặt chỗ trong ngày, nút chỉ đường Google Maps.
- **Trạng thái:** Chưa đi · Đã đi · Bỏ qua; dời nhanh hoạt động bị bỏ sang ngày khác.
- **Nhật ký:** ghi cảm nhận sau mỗi điểm đến.
- **Offline:** cài như app (PWA), xem và sửa khi mất mạng, tự đồng bộ khi có mạng.
- **Cập nhật:** sau khi app được cập nhật, hiện thông báo "Đã cập nhật lên vX.Y.Z" một lần.

### 💸 Chi tiêu
- **Nhập nhanh:** gõ `50k`, `1tr2`, `1.5tr` → tự đổi thành số.
- **Tổng kết:** đã chi, còn lại so với ngân sách, trung bình mỗi ngày, khoản lớn nhất; chia theo danh mục và hình thức thanh toán.
- **Biểu đồ:** thanh tiến độ ngân sách (vàng từ 80%, đỏ khi vượt), vẽ bằng CSS thuần.
- **Báo cáo:** sao chép tóm tắt để gửi Zalo, hoặc xuất CSV mở được bằng Excel.

### 📥 Nhập lịch trình có sẵn
- Dán từ Google Sheet/Excel, hoặc mở file `.csv`, `.xlsx`, `.docx`, `.txt`, `.md`, `.json`.
- Tự nhận cột Ngày / Giờ / Hoạt động / Địa điểm / Chi phí; luôn có bước **xem trước** trước khi lưu.
- File được đọc **ngay trên trình duyệt**, không gửi lên máy chủ hay dịch vụ ngoài.
- Giới hạn: file ≤ 5 MB, ≤ 2 000 dòng. Chưa đọc chữ từ ảnh (copy bằng Google Lens rồi dán).

---

## 📱 Nền tảng

| Nền tảng | Cách dùng | Ghi chú |
| :--- | :--- | :--- |
| 💻 Máy tính | Mở trình duyệt, đăng nhập | Hai cột: lịch trình + bản đồ |
| 📱 Điện thoại | Mở trình duyệt, **Cài lên màn hình chính** | Thanh tab dưới, dùng một tay |
| 🌐 Offline | Tự động sau khi đã mở một lần | Sửa khi mất mạng, đồng bộ lại sau |

Không cần cài đặt từ cửa hàng ứng dụng. Chạy trên Cloudflare, không có máy chủ riêng để bảo trì.

---

## 🔄 Luồng sử dụng

```mermaid
flowchart LR
    A[Tạo chuyến đi] --> B[Lên lịch trình theo ngày]
    B --> C[Thêm đặt chỗ & hành lý]
    B --> D[Xem bản đồ & cung đường]
    C --> E{Đi du lịch}
    D --> E
    E --> F[Hôm nay: việc tiếp theo]
    F --> G[Đánh dấu Đã đi / Bỏ qua]
    F --> H[Ghi chi tiêu & nhật ký]
    H --> I[Tổng kết & xuất báo cáo]
    G --> I
```

Nhập sẵn lịch trình từ file: **Nhập → xem trước → gộp vào chuyến mới hoặc chuyến có sẵn**.

---

## 📖 Hướng dẫn sử dụng

Hướng dẫn từng bước cho các chức năng chính (đăng ký, chuyến đi, lịch trình, đặt chỗ, màn Hôm nay, chi tiêu, nhập và xuất file) nằm trong [docs/user-guide.vi.md](./docs/user-guide.vi.md).

## 🏗️ Kiến trúc

```mermaid
flowchart TB
    subgraph Browser["Trình duyệt (React PWA)"]
        UI[Giao diện React] --> Store[Zustand]
        Store --> IDB[(IndexedDB<br/>bản sao offline)]
    end
    subgraph Cloudflare["Cloudflare"]
        Worker[Worker · Hono + Zod] --> D1[(D1 · SQLite<br/>nguồn dữ liệu chính)]
        Assets[Static Assets]
    end
    Store -- "đồng bộ" --> Worker
    Browser -. "tile bản đồ" .-> OFM[OpenFreeMap]
    Browser -. "gợi ý địa điểm" .-> Photon[Photon / OSM]
    Worker -. "tra link Google Maps<br/>(/api/geo/resolve)" .-> Geo[VietMap → Goong → Photon]
```

- **D1 là nguồn dữ liệu chính.** IndexedDB chỉ là bản sao để mở nhanh và dùng offline.
- Giao diện và API cùng một domain, phiên đăng nhập bằng cookie.

---

## 🛠️ Công nghệ

| Lớp | Công nghệ |
| :--- | :--- |
| Hạ tầng | Cloudflare Workers + Static Assets, D1 (`wrangler`) |
| API | Hono, Zod |
| Giao diện | React, TypeScript, Vite, Tailwind CSS, Lucide Icons |
| Trạng thái & offline | Zustand, IndexedDB (`idb-keyval`), `vite-plugin-pwa` |
| Bản đồ | MapLibre GL, OpenFreeMap (dữ liệu OSM, miễn phí, không cần key) |
| Tìm địa điểm | Photon (OSM) trên trình duyệt; tra link Google Maps ở Worker: VietMap → Goong (khi có key) → Photon |
| Nhập file | `papaparse`, `fflate`, `saxen` (chạy trong trình duyệt) |
| Kéo thả | `@dnd-kit` |
| Kiểm thử | Vitest, Playwright (e2e) |

Không thêm web font, không dùng thư viện biểu đồ: biểu đồ vẽ bằng CSS.

---

## 🚀 Bắt đầu nhanh

```bash
npm ci                    # cài phụ thuộc (cần Node 24 trở lên)
npm run db:migrate:local  # tạo cơ sở dữ liệu local
npm run dev               # chạy app tại http://localhost:5173
```

Kiểm tra trước khi đẩy code:

```bash
npm run check      # typecheck + lint + format + unit test
npm run test:e2e   # kiểm thử end-to-end (Playwright)
npm run build      # build production
```

Cấu hình secret (`.dev.vars` cho local, `wrangler secret put` cho production) và quy trình deploy: xem [Hướng dẫn phát triển](./docs/development.vi.md).

---

## 🔐 Bảo mật

| Khía cạnh | Cách làm |
| :--- | :--- |
| Đăng nhập | Nhiều tài khoản, đăng ký cần **mã mời**. Mật khẩu ≥ 12 ký tự, băm PBKDF2-SHA256 (600k vòng) trong D1. |
| Phiên | Cookie `__Host-session` ký HMAC, `HttpOnly`, `Secure`, `SameSite=Strict`, 30 ngày. Đặt lại mật khẩu vô hiệu mọi phiên cũ. |
| Chống dò mật khẩu | Giới hạn theo IP và theo tên đăng nhập; thông báo lỗi giống nhau cho mọi trường hợp sai. |
| Dữ liệu | Mọi API validate bằng Zod, truy vấn dùng prepared statement, dữ liệu lọc theo `user_id`. |
| Trình duyệt | CSP chặt (`default-src 'self'`), HSTS, chặn iframe. |
| File nhập | Đọc hoàn toàn ở client, giới hạn kích thước, chặn zip bomb và XXE. |

Chi tiết và cách vận hành (mã mời, mã khôi phục, giám sát): xem phần bảo mật trong [Kiến trúc](./docs/architecture.vi.md).

---

## 🗺️ Trạng thái & lộ trình

- ✅ Lập kế hoạch, lịch trình, đặt chỗ, chi tiêu, hành lý, offline, nhập file từ Sheets/Excel/Word.
- ✅ Làm lại giao diện (giai đoạn 8), nâng cấp bản đồ và xuất Excel (giai đoạn 9), xem [thiết kế UI/UX](./docs/ui_ux_design.vi.md).
- 🚧 Tiếp theo: dùng app cho một chuyến đi thật và ghi nhận góp ý.
- 🔜 Chia tiền nhóm, link chia sẻ chỉ-xem, xuất PDF, đường đi thực tế, AI gợi ý và nhập bằng AI.

Chi tiết từng giai đoạn: [Lộ trình](./docs/roadmap.vi.md).

---

## 📄 License

Dự án phát hành theo [GNU General Public License v3.0 trở lên](LICENSE) (`GPL-3.0-or-later`). Dữ liệu bản đồ © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
