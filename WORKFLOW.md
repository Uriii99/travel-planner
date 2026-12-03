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
 Hết giai đoạn: PR "phase-N: …" → Squash and merge vào main
      │
      ▼
 release.yml TỰ gắn tag v0.N lên commit vừa merge
      │
      ▼
 → gọi deploy.yml TỰ deploy production (check + audit + migrate D1 + wrangler)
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
chỉ chạy code của một tag `v*`. Từ GĐ 4 tag được **gắn tự động khi merge vào main**:

| Tiêu đề commit squash trên main (= tiêu đề PR) | `release.yml` làm gì |
| :--- | :--- |
| `phase-N: …` | gắn tag `v0.N` (nếu `v0.N` đã có → `v0.N.1`, `v0.N.2`…) rồi deploy |
| `fix: …` / `hotfix: …` | gắn bản vá của tag mới nhất (`v0.4` → `v0.4.1`) rồi deploy |
| `docs:`, `ci:`, `chore:`… hoặc có `[skip release]` | không gắn tag, không deploy |

Quy tắc nằm trong `scripts/release-tag.sh` (chạy thử: `bash scripts/release-tag.sh "phase-4: x"`),
test ở `scripts/release-plan.test.sh` (CI chạy mỗi lần push).

- **Cách merge nào cũng được:** Squash (khuyến nghị) lấy tiêu đề commit; "Create a merge commit"
  lấy tiêu đề PR trong thân merge commit. Nên bật *chỉ cho Squash* ở Settings → General →
  Pull Requests cho lịch sử main gọn.
- **Không sót bản release:** mỗi lần chạy, `release-plan.sh` gắn tag cho **mọi** commit release
  chưa có tag kể từ tag gần nhất (theo thứ tự), rồi deploy tag mới nhất. GitHub chỉ giữ 1
  lần chạy đang chờ — nếu một lần bị bỏ, lần sau tự bù; hoặc Actions → Release → Run workflow.
Tag message = tiêu đề PR, nên **tiêu đề PR phải ghi rõ nội dung chính của mốc**.
`release.yml` gọi thẳng `deploy.yml` (tag do bot tạo không tự kích hoạt workflow khác),
`deploy.yml` chạy check + audit + build + migrate D1 + `wrangler deploy --message <tag>`.

Thứ tự kết thúc giai đoạn:

1. `npm audit --audit-level=high` và `npm run check` sạch trên nhánh phase.
2. Rà soát bảo mật (checklist trong ROADMAP).
3. Merge qua PR (squash, như dưới) — tag + deploy tự chạy; xem tiến trình ở tab **Actions → Release**.
4. Nghiệm thu trên **laptop** và **điện thoại** trên production theo mục "Nghiệm thu".
   Nếu fail: rollback (mục 8) rồi sửa — xem như giai đoạn chưa xong.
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
   5. Không cần gắn tag tay: Actions → **Release** tự gắn `v0.N` và deploy. Kiểm tra:
      ```powershell
      git switch main && git pull --tags
      git tag --points-at HEAD        # phải thấy v0.N
      ```
      Muốn merge mà **chưa** deploy: thêm `[skip release]` vào tiêu đề PR, sau này gắn tag
      tay (`git tag -a v0.N -m "..."; git push origin v0.N` — tag push tay vẫn kích hoạt deploy).

   **Về cấm cứng push trực tiếp lên main**: GitHub chỉ enforce ruleset trên private repo
   khi trả phí (Pro/Team) — tài khoản free chỉ enforce trên repo public. Hiện tại dự án
   chạy bằng **kỷ luật quy trình**: không ai (kể cả AI) push trực tiếp lên main, mọi thay
   đổi đi qua PR có CI xanh. **Lưu ý từ khi có auto-release:** push thẳng lên main một
   commit `phase-N:`/`fix:` SẼ deploy production (deploy vẫn chạy lại check + audit, lỗi
   thì dừng trước khi đụng D1). Commit `docs:`/`ci:`/`chore:` thì không deploy.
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
| `npm run test:e2e` | E2E bằng Playwright (`e2e/`): tự tạo `.dev.vars` ngẫu nhiên nếu chưa có, migrate D1 local, chạy dev server (hoặc dùng lại cái đang chạy), đăng ký một user E2E qua UI, chạy luồng chính, xoá user đó khi xong. Lần đầu cần `npx playwright install chromium`. Trên máy không lưu trace/screenshot (chúng ghi lại mã mời local); cần thì `$env:E2E_DEBUG=1; npm run test:e2e` (PowerShell) và đừng chia sẻ `test-results/` |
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
| CI xanh, bản minor/patch **gói npm** | **Tự merge** bởi workflow *Dependabot auto-merge* (squash, có comment ghi lý do) khi: tác giả là app Dependabot, PR từ chính repo, base `main`, CI xanh đúng commit đầu PR, mọi commit của Dependabot, đọc được phiên bản của **đủ** mọi gói PR nêu ("with N updates"; nội dung bị cắt thì thôi) và không gói nào lên major. Không thỏa một điều kiện → PR chờ người; log của lần chạy ghi lý do. Sau đó `git pull` trên máy. Lưu ý: merge bằng `GITHUB_TOKEN` không chạy lại CI trên `main` — CI đã xanh trên PR, và `deploy.yml` luôn kiểm lại trước khi lên production |
| PR nâng **GitHub Actions** (`dependabot/github_actions/…`) | **Luôn để người duyệt** (không tự merge): action chạy cạnh secret deploy Cloudflare. Xem changelog, kiểm SHA mới khớp tag, CI xanh → Merge |
| CI đỏ | Mở log trong tab Actions; không merge. Gửi log cho Devin nếu không rõ |
| Bản **major** | Không merge vội — đọc hướng dẫn nâng cấp, làm riêng trên nhánh, kiểm tra kỹ |
| Không tương thích (vd TypeScript 7 với typescript-eslint) | Close PR + thêm `ignore` vào `.github/dependabot.yml` kèm lý do |
| PR bản vá bảo mật | Ưu tiên merge sớm khi CI xanh |

Không bao giờ dùng `--force` / `--legacy-peer-deps` để "chữa" lỗi phụ thuộc.

### Issue `security-audit` (workflow Audit watch)

Advisory mới có thể làm `npm audit --audit-level=high` đỏ mà không ai push gì — deploy sau
đó dừng ở bước audit. Workflow **Audit watch** chạy đúng lệnh đó mỗi sáng 08:00 (chạy tay:
Actions → Audit watch → Run workflow) và giữ **một** issue nhãn `security-audit`:

| Thấy | Làm gì |
| :--- | :--- |
| Issue `🔴 npm audit: N gói high/critical chặn deploy` | Đọc bảng trong issue → PR riêng `chore(deps): …`: gói gián tiếp bị ghim → `overrides` lên bản đã vá; cài với `--before` (7 ngày, mục trên) |
| Cột "Bản sửa" ghi "đổi major" | Đó là gợi ý của `npm audit fix --force` (thường là **hạ** gói) — đừng chạy; dùng `overrides` |
| Issue tự đóng "đã sạch" | Không cần làm gì |

---

## 8. Deploy & quay lại bản cũ

Production chỉ chạy code của tag `v*`, deploy bằng `deploy.yml`, theo 3 đường:

- **Merge vào main** (bình thường): `release.yml` tự gắn tag rồi gọi `deploy.yml` (mục 3.3).
- **Push tag tay** `git push origin v0.N` (dự phòng khi auto-release bị bỏ qua).
- **Actions → Deploy → Run workflow**, nhập một tag đã có (vd `v0.3`) → deploy lại / quay về bản đó.
  Chỉ nhận đúng dạng `vX.Y` hoặc `vX.Y.Z`.

Cần 2 GitHub secrets (tạo một lần, xem mục 6): `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
Mỗi bản deploy trên Cloudflare mang message là tên tag (`wrangler deployments list` thấy ngay).

```powershell
npx wrangler deployments list          # xem 10 lần deploy gần nhất
npx wrangler rollback                  # quay lại bản trước đó (khẩn cấp, chạy từ máy)
npx wrangler tail                      # xem log production trực tiếp
npm run deploy                         # CHỈ khẩn cấp/khôi phục — deploy tay từ máy
```

- Rollback qua CI: Actions → **Deploy** → **Run workflow** → nhập tag cũ (vd `v0.3`) —
  production quay về đúng nội dung tag đó. Hoặc `npx wrangler rollback` cho nhanh.
- Rollback chỉ quay lại **code**, không quay lại **database** — đổi DB thì dùng Time Travel (mục 5).
- Sau deploy, kiểm tra nhanh: mở app, `/api/health` trả `{"ok":true}`.
- `npm run deploy` tay chỉ dùng khi GitHub Actions hỏng hoặc cần vá khẩn — và phải đứng
  đúng tag/release tương ứng, không deploy từ working tree bẩn.
- **Deploy tay phải đặt `RELEASE` = tag đang đứng**, nếu không app hiện phiên bản `dev` trên
  production (góc trái dưới desktop, menu tài khoản, màn đăng nhập) — đúng lúc khẩn cấp lại
  không biết đang chạy bản nào:
  ```powershell
  git switch --detach v0.7.1                 # đứng đúng tag cần deploy
  $env:RELEASE = 'v0.7.1'; npm run deploy; Remove-Item Env:RELEASE
  ```
  CI (`deploy.yml`) tự đặt `RELEASE` cho mọi đường deploy khác. Không gọi
  `npx wrangler deploy` trần: nó đẩy `dist/` đang có (build cũ, có thể mang version khác).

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
| 5 | Nhập lịch trình: Google Sheet/CSV/Excel, Word/txt/md/json — xử lý ở client — `v0.5` | Code xong, chờ nghiệm thu |
| 6 | Nâng cấp giao diện (UI/UX) theo `docs/UI_UX_SPEC.md` — `v0.6` | Tiếp theo (sau khi GĐ 5 merge) |
| 7 | Polish giao diện toàn diện (tồn đọng GĐ 6 + issue người dùng) — `v0.7` | Code xong, chờ merge |
| 8 | AI & Smart Import (GĐ 7 cũ) + Mở rộng: chia tiền nhóm, chia sẻ, in PDF, đọc chữ từ ảnh (OCR)… — `v0.8` | |

Chi tiết từng task và tiêu chí nghiệm thu: [ROADMAP.md](./ROADMAP.md).
