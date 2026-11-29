# Workflow — làm gì, làm thế nào

Tài liệu này mô tả **cách làm việc hằng ngày** với dự án, từ lúc cài máy tới lúc deploy và xử lý sự cố.

- **Làm gì** (danh sách task, tiến độ): [ROADMAP.md](./ROADMAP.md)
- **Là gì** (tính năng, kiến trúc, dữ liệu, bảo mật): [README.md](./README.md)
- **Chạy thế nào** (luồng dev/build/deploy/request): [ARCHITECTURE.md](./ARCHITECTURE.md)

---

## 1. Bức tranh tổng thể

```
 Ý tưởng / góp ý
      │
      ▼
 ROADMAP.md  ──  chọn giai đoạn, task
      │
      ▼
 Nhánh phase-<n>  ──  code ── npm run dev (xem trên máy)
      │                  └── npm run check (typecheck + lint + format + test)
      ▼
 git commit  (mỗi task 1 commit)  ──  git push
      │                                   │
      │                                   ▼
      │                         GitHub Actions CI tự chạy check + audit + build
      ▼
 Hết giai đoạn: merge squash vào main, gắn tag v0.<n>, push tag
      │
      ▼
 GitHub Actions deploy.yml TỰ deploy production (check + audit + migrate D1 + wrangler)
      │                                   │
      ▼                                   ▼
 Nghiệm thu trên laptop + điện thoại   https://travel-planner.nhut-tran-hoang0308.workers.dev
      │              └── nghiệm thu fail → rollback (mục 8), sửa trên nhánh hotfix
      ▼
 tick ROADMAP  ──►  giai đoạn tiếp theo
```


---

## 2. Cài đặt lần đầu (máy mới)

Yêu cầu: Node.js ≥ 24 (đang dùng 26 LTS), Git.

```powershell
git clone https://github.com/Uriii99/travel-planner.git
cd travel-planner
npm ci                      # cài đúng phiên bản trong package-lock.json
npm run db:migrate:local    # tạo database D1 local
npm run dev                 # mở http://localhost:5173
```

- Lần đầu deploy từ máy mới: `npx wrangler login` (mở trình duyệt, bấm Allow).
- Từ GĐ 2: tạo file `.dev.vars` (không commit) chứa secret dùng khi chạy local — xem mục 6.

---

## 3. Vòng làm việc của một giai đoạn

### 3.1 Bắt đầu

```powershell
git switch main
git pull
git status                  # phải sạch
git switch -c phase-1       # thay 1 bằng số giai đoạn
```

Đọc lại task của giai đoạn trong ROADMAP, bỏ/hoãn task không còn cần.

### 3.2 Làm từng task

1. Chạy `npm run dev`, mở http://localhost:5173 — sửa code là trang tự cập nhật.
2. Viết code + test cho phần logic (hàm thuần, API).
3. Trước khi commit:
   ```powershell
   npm run check            # phải qua hết
   ```
4. Commit:
   ```powershell
   git add -A
   git commit -m "phase-1: add day tabs and activity cards"
   ```
   - Lời nhắn tiếng Anh, thể mệnh lệnh, ngắn gọn, nói **vì sao/cái gì**.
   - Luôn có tiền tố: `phase-N:` cho task trong giai đoạn, `docs:` cho tài liệu, `fix:` cho sửa lỗi.
   - Không thêm dòng `Generated with` / `Co-Authored-By`.
5. Tick task trong ROADMAP.
6. `git push -u origin phase-1` (lần đầu), sau đó `git push` — CI tự chạy.

### 3.3 Kết thúc giai đoạn

**Nhánh phase không bao giờ deploy production** — chỉ test local + CI check. Production
chỉ thay đổi khi một tag `v*` được push: workflow `deploy.yml` tự chạy check + audit +
build + migrate D1 + `wrangler deploy`. Vì vậy thứ tự kết thúc giai đoạn là:

1. `npm audit --audit-level=high` và `npm run check` sạch trên nhánh phase.
2. Rà soát bảo mật (checklist trong ROADMAP).
3. Merge qua PR (squash) + tag + push tag (như dưới) — CI tự deploy ngay khi tag lên GitHub.
4. Nghiệm thu trên **laptop** và **điện thoại** trên production theo mục "Nghiệm thu".
   Nếu fail: rollback (mục 8) rồi sửa — xem như giai đoạn chưa xong.

   Tag message cũng ghi nội dung chính của mốc, không để trống.
   **Quy trình Pull Request (bắt buộc từ GĐ 3)** — không push/merge trực tiếp lên main:
   1. Đảm bảo nhánh phase đã push hết (`git push`), CI trên nhánh xanh.
   2. Tạo PR `phase-N` → `main` trên GitHub. **Tiêu đề PR** theo format
      `phase-N: <tóm tắt tính năng>` vì nó sẽ trở thành message của commit squash.
      **Mô tả PR** phải đủ 3 phần: chứng cứ (số test, đã kiểm chứng gì) — quyết định
      kỹ thuật quan trọng — tồn đọng còn mở. Đây là tài liệu của giai đoạn, đọc lại
      sau này không cần mở từng commit con.
   3. Review (bạn đọc, hoặc nhờ AI review như GĐ 2). CI trên PR phải xanh.
   4. Bấm **Squash and merge** — toàn bộ commit nhiễu của quá trình phát triển gộp
      thành đúng 1 commit sạch trên main. Không dùng "Create a merge commit"
      (lôi cả commit nhiễu vào main) hay "Rebase" (mất cấu trúc).
   5. Tag và deploy:
      ```powershell
      git switch main && git pull
      git tag -a v0.N -m "Phase N: <nội dung chính>"
      git push origin v0.N            # tag pushed → deploy.yml TỰ deploy production
      ```

   **Về cấm cứng push trực tiếp lên main**: GitHub chỉ enforce ruleset trên private repo
   khi trả phí (Pro/Team) — tài khoản free chỉ enforce trên repo public. Hiện tại dự án
   chạy bằng **kỷ luật quy trình**: không ai (kể cả AI) push trực tiếp lên main, mọi thay
   đổi đi qua PR có CI xanh. Rủi ro còn lại chấp nhận được vì production đã được khóa
   riêng bởi cơ chế deploy-on-tag — push nhầm lên main không ảnh hưởng production.
   Ruleset (require PR + check `check`) đã cấu hình sẵn trong repo settings và sẽ TỰ có
   hiệu lực nếu sau này repo chuyển public hoặc nâng Pro — không cần làm lại.
   **Nếu `main` đã chạy trước** (vd hotfix/PR khác merge vào main khi nhánh giai đoạn chưa xong): dùng **merge-forward** — `git merge origin/main` vào nhánh giai đoạn, resolve conflict trên nhánh đó rồi `npm run check` trước khi merge ngược về main. **Không rebase** nhánh đã push + đã deploy production, vì rebase viết lại commit mà production đang chạy → mất truy vết "bản production build từ commit nào".

5. Xóa nhánh giai đoạn (đã merge, cấu trúc vẫn hiển thị trong đồ thị):
   ```powershell
   git branch -d phase-1
   git push origin --delete phase-1
   ```
6. Tick giai đoạn trong mục "Tổng quan A → Z" của ROADMAP.

---

## 4. Các lệnh thường dùng

| Lệnh | Dùng để |
| :--- | :--- |
| `npm run dev` | Chạy app trên máy (giao diện + API + D1 local) |
| `npm run check` | Typecheck + lint + format + test — chạy trước mỗi commit |
| `npm test` / `npm run test:watch` | Chạy test một lần / chạy liên tục khi sửa code |
| `npm run format` | Tự format code |
| `npm run build` | Build vào `dist/` |
| `npm run deploy` | Kiểm tra + build + deploy lên Cloudflare |
| `npm run cf-typegen` | Sinh lại kiểu `Env` sau khi sửa `wrangler.jsonc` |
| `npm run db:migrate:local` | Chạy migration cho D1 local |
| `npm run db:migrate:remote` | Chạy migration cho D1 production |

---

## 5. Database (D1)

### Thêm / đổi cấu trúc bảng

1. Tạo file mới trong `migrations/`, đánh số tiếp theo: `0002_add_login_attempts.sql`.
   **Không sửa** file migration đã chạy trên production.
2. Chạy local: `npm run db:migrate:local`, test bằng `npm run dev`.
3. Có dữ liệu thật rồi → **sao lưu trước** (mục dưới).
4. Chạy production: `npm run db:migrate:remote`.
5. Deploy code dùng cấu trúc mới.

### Sao lưu

```powershell
npx wrangler d1 export travel-planner --remote --output backups/travel-planner-2026-11-28.sql
```

- Thư mục `backups/` đã được gitignore — **không commit** vì chứa dữ liệu cá nhân.
- Nên sao lưu trước mỗi migration và trước mỗi chuyến đi.

### Khôi phục

- Về một thời điểm trong quá khứ (D1 Time Travel, tối đa 30 ngày):
  ```powershell
  npx wrangler d1 time-travel info travel-planner
  npx wrangler d1 time-travel restore travel-planner --timestamp 2026-11-28T08:00:00+07:00
  ```
- Từ file sao lưu: `npx wrangler d1 execute travel-planner --remote --file backups/<file>.sql`
  (chỉ dùng cho database trống — hỏi lại trước khi chạy).

---

## 6. Bí mật (secrets)

| Nơi | Dùng khi | Ví dụ |
| :--- | :--- | :--- |
| `.dev.vars` (gitignore) | Chạy local `npm run dev` | `SESSION_SECRET=...` |
| `npx wrangler secret put <TÊN>` | Production | `npx wrangler secret put SESSION_SECRET` |

- **Không bao giờ** để secret trong code, `wrangler.jsonc`, commit, ảnh chụp màn hình hay chat.
- Sau khi thêm secret mới: `npm run cf-typegen` để có kiểu trong `Env`.
- Hai secret khác sống ở **GitHub repo → Settings → Secrets → Actions** cho CI deploy:
  `CLOUDFLARE_API_TOKEN` (tạo ở Cloudflare → My Profile → API Tokens — quyền Workers Scripts:Edit,
  D1:Edit, Account của bạn) và `CLOUDFLARE_ACCOUNT_ID` (`bc81bbc74267bb2a78390bc239718e5c`).
  Chúng KHÔNG nằm trong Cloudflare Worker secrets — chỉ dùng để CI đăng nhập deploy.
- Lộ secret → tạo giá trị mới bằng `wrangler secret put` ngay (với `SESSION_SECRET` = đăng xuất mọi thiết bị).

---

## 7. Thư viện & Dependabot

### Thêm thư viện mới

```powershell
npm install <tên> --before=<ngày cách đây 7 ngày>       # vd --before=2026-11-21
npm install -D <tên> --before=<ngày cách đây 7 ngày>    # thư viện dev
```

- Chỉ dùng bản phát hành ≥ 7 ngày (tránh bản bị chèn mã độc mới phát hiện).
- npm báo `install scripts not yet covered by allowScripts` → xem gói đó là gì
  (`npm install-scripts ls`), chỉ `approve` khi là gói chính chủ và thật sự cần.

### Xử lý PR của Dependabot

| Tình huống | Làm gì |
| :--- | :--- |
| CI xanh, bản minor/patch | Đọc nhanh changelog → **Merge** → `git pull` trên máy |
| CI đỏ | Mở log trong tab Actions; không merge. Gửi log cho Devin nếu không rõ |
| Bản **major** | Không merge vội — đọc hướng dẫn nâng cấp, làm riêng trên nhánh, kiểm tra kỹ |
| Không tương thích (vd TypeScript 7 với typescript-eslint) | Close PR + thêm `ignore` vào `.github/dependabot.yml` kèm lý do |
| PR bản vá bảo mật | Ưu tiên merge sớm khi CI xanh |

Không bao giờ dùng `--force` / `--legacy-peer-deps` để "chữa" lỗi phụ thuộc.

---

## 8. Deploy & quay lại bản cũ

Production deploy **tự động** khi push tag `v*` (workflow `deploy.yml`) — đó là đường
duy nhất thay đổi production trong điều kiện bình thường. Cần 2 GitHub secrets (tạo một
lần, xem mục 6): `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.

```powershell
npx wrangler deployments list          # xem 10 lần deploy gần nhất
npx wrangler rollback                  # quay lại bản trước đó (khẩn cấp, chạy từ máy)
npx wrangler tail                      # xem log production trực tiếp
npm run deploy                         # CHỈ khẩn cấp/khôi phục — deploy tay từ máy
```

- Rollback của CI: vào GitHub Actions → workflow Deploy của **tag cũ** → Re-run jobs —
  production quay về đúng nội dung tag đó. Hoặc `npx wrangler rollback` cho nhanh.
- Rollback chỉ quay lại **code**, không quay lại **database** — đổi DB thì dùng Time Travel (mục 5).
- Sau deploy, kiểm tra nhanh: mở app, `/api/health` trả `{"ok":true}`.
- `npm run deploy` tay chỉ dùng khi GitHub Actions hỏng hoặc cần vá khẩn — và phải đứng
  đúng tag/release tương ứng, không deploy từ working tree bẩn.

---

## 9. Sự cố thường gặp

| Triệu chứng | Nguyên nhân / cách xử lý |
| :--- | :--- |
| `npm` / `node` is not recognized | Terminal mở trước khi cài Node → đóng hẳn terminal / VS Code / Devin Desktop rồi mở lại; vẫn lỗi thì khởi động lại máy |
| `Port 5173 is in use` | Đang có `npm run dev` khác chạy → tắt nó (Ctrl + C) hoặc dùng cổng Vite gợi ý |
| CI đỏ ở bước `npm ci` với `ERESOLVE` | Xung đột phiên bản giữa các thư viện → không dùng `--force`; xem mục 7 |
| CI đỏ ở `npm run check` | Chạy `npm run check` trên máy để thấy lỗi, sửa rồi push lại |
| `no such table` khi chạy local | Chưa chạy migration → `npm run db:migrate:local` |
| Kiểu `Env` thiếu binding/secret | `npm run cf-typegen` |
| Deploy xong mở trang bị lỗi SSL | Subdomain `workers.dev` mới cần vài phút để cấp chứng chỉ — đợi rồi thử lại |
| `wrangler` báo chưa đăng nhập / hết hạn | `npx wrangler login` |

---

## 10. Lộ trình

| Giai đoạn | Nội dung | Trạng thái |
| :--- | :--- | :--- |
| A | Chuẩn bị: Node.js, Cloudflare, GitHub | Xong |
| 0 | Khởi tạo, bảo mật nền tảng, deploy đầu tiên — `v0.0` | Xong |
| 1 | Lõi lập kế hoạch: lịch trình, kéo thả, bảng, bản đồ, Google Maps | Tiếp theo |
| 2 | Đăng nhập mật khẩu, API + đồng bộ D1, offline/online — `v0.2` | Xong |
| 3 | Theo dõi hành trình: màn Hôm nay, chi tiêu nhanh, PWA — `v0.3` | Xong |
| — | Đi thử một chuyến thật, gom góp ý | |
| 4 | Tổng kết chi tiêu, đặt chỗ, hành lý (R2 tách nhánh riêng) — `v0.4` | Code xong, chờ nghiệm thu |
| 5 | AI & Smart Import | |
| 6 | Mở rộng: chia tiền nhóm, chia sẻ, in PDF… | |

Chi tiết từng task và tiêu chí nghiệm thu: [ROADMAP.md](./ROADMAP.md).
