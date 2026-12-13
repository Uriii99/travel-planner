# Phát triển

🌐 [English](development.md) · **Tiếng Việt**

Cách cài đặt, làm việc, kiểm thử, phát hành và vận hành ứng dụng. Cách hệ thống chạy xem [kiến trúc](architecture.vi.md). Kế hoạch xem [lộ trình](roadmap.vi.md).

## 1. Yêu cầu

- Node.js 24 trở lên (CI chạy Node 26).
- Git.
- Tài khoản Cloudflare, chỉ cần khi deploy.
- Tài khoản GitHub có quyền vào repository, chỉ cần khi tạo pull request và phát hành.

## 2. Cài đặt

```powershell
git clone https://github.com/Uriii99/travel-planner.git
cd travel-planner
npm ci                      # cài đúng phiên bản trong package-lock.json
npm run db:migrate:local    # tạo cơ sở dữ liệu D1 cục bộ
npm run dev                 # http://localhost:5173
```

Secret cục bộ đặt trong `.dev.vars`, file này bị git bỏ qua. Xem [mục 6](#6-bí-mật-secrets).

Lần đầu chạy test đầu cuối:

```powershell
npx playwright install chromium
```

## 3. Lệnh

| Lệnh | Mục đích |
| :--- | :--- |
| `npm run dev` | Chạy app trên máy: giao diện, API và D1 cục bộ |
| `npm run check` | Kiểm tra kiểu, lint, định dạng và unit test. Chạy trước mỗi commit |
| `npm test` | Chạy unit test một lần. `npm run test:watch` chạy lại khi sửa code |
| `npm run test:e2e` | Test đầu cuối Playwright trên môi trường cục bộ |
| `npm run format` | Định dạng code |
| `npm run build` | Build production vào `dist/` |
| `npm run deploy` | Kiểm tra, audit, build và deploy lên Cloudflare (chỉ khẩn cấp, xem mục 8) |
| `npm run cf-typegen` | Sinh lại kiểu `Env` sau khi sửa `wrangler.jsonc` |
| `npm run db:migrate:local` | Áp migration cho D1 cục bộ |
| `npm run db:migrate:remote` | Áp migration cho D1 production |

### Test đầu cuối

`npm run test:e2e` tự tạo `.dev.vars` ngẫu nhiên nếu chưa có, áp migration cục bộ, khởi động dev server (hoặc dùng server đang chạy), đăng ký một người dùng thử qua giao diện, chạy các luồng chính, rồi xóa người dùng đó.

Trace và ảnh chụp có thể chứa mã mời cục bộ, nên mặc định tắt. Để bật khi gỡ lỗi, chạy `$env:E2E_DEBUG=1; npm run test:e2e` trong PowerShell, và không chia sẻ thư mục `test-results/`.

## 4. Làm việc hằng ngày

### 4.1 Bắt đầu một thay đổi

```powershell
git switch main
git pull
git status                  # phải sạch
git switch -c phase-<n>     # hoặc fix/<tên-ngắn>, docs/<tên-ngắn>
```

### 4.2 Làm một việc

1. Chạy `npm run dev` và giữ nó chạy. Lưu file là trang tự tải lại.
2. Viết code và test cho phần logic (hàm thuần, route API).
3. Chạy `npm run check` và bảo đảm đạt.
4. Commit với thông điệp tiếng Anh ngắn, thể mệnh lệnh:

   ```powershell
   git add -A
   git commit -m "phase-1: add day tabs and activity cards"
   ```

   - Tiền tố: `phase-N:` cho việc trong lộ trình, `fix:` cho sửa lỗi, `docs:` cho tài liệu, `ci:` hoặc `chore:` cho công cụ.
   - Không thêm dòng `Co-Authored-By` hay `Generated with`.

5. Đẩy lên: lần đầu `git push -u origin <nhánh>`, sau đó `git push`. CI chạy mỗi lần push.

### 4.3 Quy tắc commit và nhánh

- `main` không được push trực tiếp. Mọi thay đổi đi qua pull request có CI xanh.
- Các thư mục và file chỉ ở trên máy, không bao giờ commit: `.dev.vars`, `backups/`, `mockup/`, `dist/`, `.wrangler/`, `test-results/`.

## 5. Pull request và phát hành

### 5.1 Quy tắc phát hành

Merge pull request vào `main` có thể tạo bản phát hành. Quy tắc dựa vào **tiêu đề của commit squash**, bằng với tiêu đề pull request:

| Tiêu đề bắt đầu bằng | Việc xảy ra |
| :--- | :--- |
| `phase-N:` | Gắn tag `v0.N` (hoặc `v0.N.1`, `v0.N.2`… nếu đã có), rồi deploy |
| `fix:` hoặc `hotfix:` | Gắn bản vá của tag mới nhất (`v0.4` → `v0.4.1`), rồi deploy |
| `docs:`, `ci:`, `chore:`, hoặc tiêu đề chứa `[skip release]` | Không gắn tag, không deploy |

Quy tắc nằm trong `scripts/release-tag.sh`, test trong `scripts/release-plan.test.sh` và chạy trên CI.

### 5.2 Các bước

1. Bảo đảm nhánh đã đẩy lên và CI xanh.
2. Mở pull request vào `main`. Tiêu đề theo quy tắc trên, vì nó trở thành thông điệp phát hành. Mô tả nêu bằng chứng (test và đã kiểm tra gì), quyết định kỹ thuật quan trọng và việc còn mở.
3. Review. CI trên pull request phải xanh.
4. Dùng **Squash and merge**. Không dùng cách merge khác: merge commit đưa nhiễu của nhánh vào `main`, còn rebase viết lại commit có thể đã deploy.
5. Workflow **Release** gắn tag cho commit và gọi workflow **Deploy**. Theo dõi trong **Actions**.
6. Kiểm tra kết quả:

   ```powershell
   git switch main; git pull --tags
   git tag --points-at HEAD      # hiện tag mới
   ```

7. Nghiệm thu trên laptop và điện thoại trên production. Nếu lỗi, rollback (mục 8) rồi sửa trên nhánh mới.

Muốn merge mà **không** deploy, thêm `[skip release]` vào tiêu đề pull request. Gắn tag sau bằng tay: `git tag -a v0.N -m "…"` rồi `git push origin v0.N`.

### 5.3 Giữ nhánh cập nhật

Nếu `main` thay đổi trong lúc nhánh đang mở, merge `origin/main` vào nhánh và giải quyết xung đột tại đó. Không rebase nhánh đã push hoặc đã deploy. Chạy `npm run check` trước khi merge ngược về.

### 5.4 Dọn nhánh

```powershell
git branch -d phase-1
git push origin --delete phase-1
```

## 6. Bí mật (secrets)

| Nơi | Dùng cho | Ví dụ |
| :--- | :--- | :--- |
| `.dev.vars` (git bỏ qua) | Phát triển cục bộ | `SESSION_SECRET=…` |
| `npx wrangler secret put <TÊN>` | Worker production | `npx wrangler secret put SESSION_SECRET` |
| `GITHUB_FEEDBACK_TOKEN` (secret Worker, không bắt buộc) | "Góp ý / Báo lỗi" → issue GitHub (issue #99). Token fine-grained: chỉ repo này, quyền Issues đọc và ghi, không gì khác. Tạo từ tài khoản có quyền ghi vào repo — nếu không GitHub lặng lẽ bỏ nhãn; kiểm tra báo cáo thật đầu tiên có nhãn `User-report`. Không đặt hoặc bị từ chối: hộp thoại báo tính năng góp ý chưa được bật | Để trống khi chạy cục bộ; test giả lập GitHub |
| GitHub → Settings → Secrets → Actions | Chỉ CI: deploy, xuất D1 và kiểm tra hạn mức | `CLOUDFLARE_API_TOKEN` (deploy và xuất), `CLOUDFLARE_ACCOUNT_ID` (deploy, xuất và kiểm tra hạn mức), `CF_ANALYTICS_TOKEN` (chỉ đọc analytics và D1, kiểm tra hạn mức) |
| GitHub → Settings → Variables → Actions | Chỉ CI: khóa công khai mã hóa bản sao lưu (không bí mật) | `BACKUP_AGE_RECIPIENT` (khóa công khai `age1…`), `HEALTH_URL` (không bắt buộc: địa chỉ `/api/health` cần theo dõi, chỉ đặt khi địa chỉ đổi) |

Quy tắc:

- Không bao giờ đưa secret vào code, `wrangler.jsonc`, commit, ảnh chụp màn hình hay tin nhắn.
- Sau khi thêm secret cho Worker, chạy `npm run cf-typegen`.
- Nếu secret của Worker bị lộ, thay ngay bằng `wrangler secret put`. Thay `SESSION_SECRET` sẽ đăng xuất mọi người.
- Nếu token CI (`CLOUDFLARE_API_TOKEN` hoặc `CF_ANALYTICS_TOKEN`) bị lộ, thu hồi ngay trong dashboard Cloudflare (*My Profile → API Tokens*) và tạo token mới. Sau đó lưu giá trị mới bằng `gh secret set <TÊN> --repo Uriii99/travel-planner`. `wrangler secret put` không đổi secret GitHub, và chỉ xóa secret trên GitHub thì token cũ vẫn còn hiệu lực.
- Nếu khóa riêng `age` bị lộ, tạo cặp khóa mới, đặt khóa công khai mới bằng `gh variable set BACKUP_AGE_RECIPIENT`, và coi mọi bản sao lưu mã hóa bằng khóa cũ là đã lộ. Xóa ngay các artifact `d1-backup-*` đang có (Actions → từng lần chạy → Artifacts; trước khi bị xóa hoặc hết hạn sau 15 ngày, chúng vẫn đọc được bằng khóa cũ), rồi chạy **Backup D1** thủ công để có bản sao lưu bằng khóa mới. Nếu repo là public, hoặc có người ngoài chủ repo có thể đã tải artifact, hãy coi dữ liệu là đã lộ: đổi `SESSION_SECRET` (việc này đăng xuất mọi người), đặt lại mật khẩu của từng người dùng, và báo cho người dùng biết.
- Hai secret GitHub `CLOUDFLARE_API_TOKEN` và `CF_ANALYTICS_TOKEN` chỉ dùng cho CI, không phải secret của Worker. `BACKUP_AGE_RECIPIENT` là khóa công khai đặt làm biến, không phải secret.

Tạo API token Cloudflare tại *My Profile → API Tokens*, với quyền Workers Scripts (edit) và D1 (edit), giới hạn trong tài khoản.

**Token chỉ đọc cho CI (`CF_ANALYTICS_TOKEN`)** để kiểm tra hạn mức. Tạo tại *My Profile → API Tokens → Create Token → Create Custom Token* chỉ với *Account → Analytics → Read* và *Account → D1 → Read*, giới hạn trong tài khoản này, hết hạn sau 90 ngày, không lọc IP. Lưu bằng `gh secret set CF_ANALYTICS_TOKEN --repo Uriii99/travel-planner` rồi dán giá trị khi được hỏi. Không bao giờ dán vào chat hay file.

**Cặp khóa `age`** cho sao lưu hằng tuần. Trước hết cài age: `winget install FiloSottile.age` trên Windows, `brew install age` trên macOS, hoặc `sudo apt install age` trên Debian/Ubuntu, rồi mở terminal mới. Chạy lệnh tạo khóa ngoài thư mục repo, ví dụ trong thư mục home: `age-keygen -o backup-key.txt`. Kiểm tra `age-keygen -y backup-key.txt` in ra đúng dòng `age1…` bạn sẽ lưu làm biến. Giữ `backup-key.txt` trong trình quản lý mật khẩu hoặc lưu trữ ngoại tuyến, không bao giờ để trên GitHub hay trong repo. Chỉ lưu dòng khóa công khai (`age1…`) làm biến của repo: `gh variable set BACKUP_AGE_RECIPIENT --repo Uriii99/travel-planner --body "age1…"`. Không có khóa riêng thì không đọc được bản sao lưu. Thử giải mã một lần sau lần sao lưu đầu tiên, và lặp lại sau mỗi lần đổi khóa: chạy Backup D1 thủ công, tải artifact về và giải mã trên máy: tạo thư mục một lần (`mkdir backups`), rồi chạy `age -d -i <đường dẫn tới backup-key.txt> -o backups/backup.sql backup.sql.age`, dùng đường dẫn nơi bạn lưu khóa (không sao chép khóa vào repo).

## 7. Cơ sở dữ liệu

### 7.1 Đổi cấu trúc

1. Thêm một file đánh số trong `migrations/`, ví dụ `0008_add_something.sql`. **Không bao giờ sửa migration đã chạy trên production.**
2. Áp dụng cục bộ: `npm run db:migrate:local`. Test bằng `npm run dev`.
3. Nếu production có dữ liệu thật, sao lưu trước (mục 7.2).
4. Merge PR release. `deploy.yml` chạy `npm run db:migrate:remote` trước `wrangler deploy`, nên cấu trúc mới có trước code dùng nó. Chỉ chạy tay khi deploy khẩn cấp từ máy (mục 8).

Migration phải **chỉ thêm và chạy lại được (idempotent)**: thêm bảng, cột hoặc index, không xóa hay đổi tên. Bản cũ vẫn chạy tới khi deploy xong, nên phải còn chạy được trên cấu trúc mới. Thay đổi phá hủy cần kế hoạch riêng (sao lưu, một bản ngừng dùng cột cũ, rồi mới tới migration sau).

### 7.2 Sao lưu

```powershell
npx wrangler d1 export travel-planner --remote --output backups/travel-planner-YYYY-MM-DD.sql
```

- Sao lưu trước mỗi migration và trước mỗi chuyến đi.
- Thư mục `backups/` bị git bỏ qua. Không commit bản sao lưu vì chứa dữ liệu cá nhân.

### 7.3 Khôi phục

- Về một thời điểm trong quá khứ (D1 Time Travel: 7 ngày gần nhất với gói Workers Free, 30 ngày với gói Paid). Dữ liệu cũ hơn cửa sổ đó chỉ còn trong bản sao lưu đã mã hóa (mục 10), và artifact chỉ giữ 15 ngày, nên phải sửa ngay khi sao lưu hằng tuần lỗi:

  ```powershell
  npx wrangler d1 time-travel info travel-planner
  npx wrangler d1 time-travel restore travel-planner --timestamp 2026-11-28T08:00:00+07:00
  ```

- Từ file sao lưu: `npx wrangler d1 execute travel-planner --remote --file backups/<file>.sql`. Chỉ dùng cho cơ sở dữ liệu trống, và hỏi lại trước.

## 8. Deploy và quay lại bản cũ

Production chỉ chạy code của tag `v*`. Có ba cách deploy:

- **Merge vào `main`** (đường bình thường): workflow Release gắn tag và deploy (mục 5).
- **Đẩy tag bằng tay:** `git push origin v0.N`.
- **Chạy workflow Deploy bằng tay:** Actions → Deploy → Run workflow, nhập tag đã có như `v0.3`. Đây cũng là cách quay lại bản cũ.

Sau mỗi lần deploy, mở app và kiểm tra `/api/health` trả về `{"ok":true}`.

Quay lại bản cũ:

- **Nên dùng:** chạy workflow Deploy với tag cũ. Production khớp đúng tag đó.
- **Nhanh, từ máy:** `npx wrangler rollback` quay về phiên bản Worker trước. Không đổi cơ sở dữ liệu.
- Quay lại code không quay lại dữ liệu. Muốn khôi phục dữ liệu, dùng Time Travel (mục 7.3).

Lệnh hữu ích:

```powershell
npx wrangler deployments list     # các lần deploy gần đây
npx wrangler tail                 # xem log production trực tiếp
```

Deploy tay (`npm run deploy`) chỉ dùng khi khẩn cấp. Khi deploy tay, đặt `RELEASE` bằng tag đang đứng, nếu không app sẽ hiện phiên bản `dev`:

```powershell
git switch --detach v0.7.1
$env:RELEASE = 'v0.7.1'; npm run deploy; Remove-Item Env:RELEASE
```

Không chạy `npx wrangler deploy` trần. Lệnh này đẩy những gì đang có trong `dist/`, có thể là bản build cũ.

## 9. Thư viện

### 9.1 Thêm thư viện

```powershell
npm install <tên> --before=<ngày cách đây 7 ngày>
npm install -D <tên> --before=<ngày cách đây 7 ngày>
```

- Chỉ dùng bản phát hành ít nhất 7 ngày tuổi.
- Nếu npm báo `install scripts not yet covered by allowScripts`, kiểm tra gói đó làm gì (`npm install-scripts ls`). Chỉ duyệt khi đó là gói chính chủ và thật sự cần.
- Không bao giờ dùng `--force` hay `--legacy-peer-deps` để sửa lỗi phụ thuộc.

### 9.2 Pull request của Dependabot

| Trường hợp | Cách xử lý |
| :--- | :--- |
| Cập nhật minor hoặc patch của gói npm, CI xanh | Workflow *Dependabot auto-merge* tự merge khi đủ mọi điều kiện. Nếu không, PR chờ người duyệt và log ghi lý do |
| Cập nhật GitHub Actions | Luôn có người duyệt. Action chạy cạnh secret deploy Cloudflare. Kiểm tra changelog và SHA khớp tag |
| CI đỏ | Đọc log trong Actions. Không merge |
| Bản major | Đọc hướng dẫn nâng cấp, làm trên nhánh riêng, kiểm tra kỹ |
| Không tương thích | Đóng PR và thêm mục `ignore` vào `.github/dependabot.yml`, kèm lý do |
| Bản vá bảo mật | Merge sớm khi CI xanh |

### 9.3 Kiểm tra bảo mật

Workflow **Audit watch** chạy `npm audit --audit-level=high` mỗi sáng 08:00 (chạy tay: Actions → Audit watch → Run workflow). Nếu có cảnh báo high hoặc critical, nó giữ một issue nhãn `security-audit`.

- Sửa bằng pull request tên `chore(deps): …`. Với gói gián tiếp, ghim bản đã vá bằng `overrides`, cài với `--before`.
- Không chạy `npm audit fix --force` khi gợi ý là đổi major. Lệnh này thường hạ phiên bản gói.
- Issue tự đóng khi audit sạch.

## 10. Theo dõi vận hành

Có ba workflow chạy theo lịch trên GitHub Actions. Mỗi loại sự cố giữ một issue có nhãn `ops-alert` đang mở khi sự cố còn, và đóng khi sự cố hết. GitHub gửi email cho chủ repo khi issue được mở. Lần chạy theo lịch có thể bắt đầu trễ nhiều giờ trên GitHub, nên các mốc giờ dưới đây là mục tiêu, không phải cam kết. Nếu cần biết ngay khi dịch vụ sập, hãy thêm dịch vụ giám sát bên ngoài (uptime monitor). Với repo public, GitHub tự tắt workflow theo lịch sau 60 ngày không có hoạt động trong repo; khi đó không có lần kiểm tra nào và không có cảnh báo, nên hãy xem tab Actions sau một thời gian dài không có commit.

| Tiêu đề issue | Mở khi | Đóng khi |
| :--- | :--- | :--- |
| 🟡 / 🔴 / ⛔ `Quota D1: đạt mức …` | Hôm qua hoặc hôm nay (UTC) đạt 50% hạn mức miễn phí trong ngày | Cả hôm qua và hôm nay đều dưới 50% |
| 🔴 `Quota watch không chạy được` | Một lần chạy quota không hoàn tất: đọc số liệu, cập nhật issue, hoặc hết thời gian | Một lần chạy sau đọc được số liệu |
| 🔴 `/api/health lỗi` | Cả ba lần thử trong một lần chạy đều lỗi | `/api/health` trả ok |
| 🔴 `Bản sao lưu cũ hơn 8 ngày` | Không có lần sao lưu thành công trong 8 ngày | Có một lần sao lưu thành công |
| 🔴 `Sao lưu D1 thất bại` | Một lần sao lưu không thành công | Lần sao lưu kế tiếp thành công |
| 🔴 `Health watch không chạy được` | Một lần chạy health không hoàn tất: gọi `/api/health`, tra cứu issue, kiểm tra sao lưu, hoặc hết thời gian | Lần chạy health sau hoàn tất |

Địa chỉ kiểm tra health là địa chỉ production. Nếu Worker hoặc subdomain workers.dev đổi, đặt biến repo `HEALTH_URL` (Settings → Secrets and variables → Actions → Variables) thành địa chỉ `/api/health` mới; nếu không, lịch này vẫn kiểm tra địa chỉ cũ.

| Workflow | Khi nào | Kiểm tra gì |
| :--- | :--- | :--- |
| `quota-watch.yml` | Mỗi 4 giờ (07:30, 11:30, 15:30, 19:30, 23:30, 03:30 giờ Việt Nam) và lúc 06:50 giờ Việt Nam (mục tiêu) | Số hàng D1 đọc và ghi hôm qua và hôm nay (UTC), so với hạn mức gói miễn phí của Workers (5 000 000 và 100 000). Mở issue khi đạt 50%, nâng mức khi đạt 80%. |
| `health-watch.yml` | Mỗi 3 giờ (mục tiêu) | `GET /api/health` phải trả về `{"ok":true}`. Mỗi lần chạy thử ba lần; chỉ mở issue khi cả ba lần đều lỗi, và ghi lại HTTP status cùng nội dung phản hồi gần nhất. Lịch này cũng kiểm tra có bản sao lưu thành công trong 8 ngày gần nhất. |
| `backup-d1.yml` | Hằng tuần, mục tiêu thứ Hai 02:23 giờ Việt Nam (có thể trễ nhiều giờ) | Xuất D1 production, mã hóa bằng `age`, tải bản đã mã hóa lên làm artifact giữ 15 ngày, và khôi phục bản rõ vào một file SQLite tạm để kiểm tra. Lỗi ở bất kỳ bước nào sẽ mở issue. |

Bản sao lưu là artifact đã mã hóa của lần chạy workflow (Actions → lần chạy → Artifacts). Bản xuất chứa dữ liệu cá nhân và băm mật khẩu, nên được mã hóa bằng khóa công khai trước khi tải lên; khóa riêng do chủ repo giữ và không bao giờ lưu trên GitHub. Để đọc bản sao lưu: tạo thư mục một lần (`mkdir backups`), rồi chạy `age -d -i <file khóa riêng> -o backups/backup.sql backup.sql.age`. Không bao giờ được commit. Repo này là public, nên runner tiêu chuẩn không tính vào giới hạn 2 000 phút mỗi tháng. Nếu repo được chuyển lại thành private, GitHub Free giới hạn 2 000 phút mỗi tháng; ba lịch chạy này dùng khoảng 460–710 phút mỗi tháng (quota khoảng 210, health khoảng 240–480 kể cả thử lại, sao lưu khoảng 5 phút mỗi tuần).

Secret và biến dùng: `CF_ANALYTICS_TOKEN` (chỉ đọc analytics và D1, cho việc kiểm tra hạn mức), `CLOUDFLARE_API_TOKEN` (chỉ cho việc xuất) và `CLOUDFLARE_ACCOUNT_ID` (cho việc xuất và kiểm tra hạn mức), và các biến `BACKUP_AGE_RECIPIENT` (khóa công khai) và `HEALTH_URL` (không bắt buộc). `CLOUDFLARE_API_TOKEN` chỉ được truyền cho bước xuất; `CF_ANALYTICS_TOKEN` được truyền cho cả job kiểm tra hạn mức. Chạy thử từng workflow bằng tay: Actions → workflow → **Run workflow**.

## 11. Xử lý sự cố

| Triệu chứng | Nguyên nhân và cách xử lý |
| :--- | :--- |
| `npm` hoặc `node` không được nhận diện | Terminal mở trước khi cài Node. Khởi động lại terminal hoặc editor; nếu vẫn lỗi thì khởi động lại máy |
| `Port 5173 is in use` | Đang có `npm run dev` khác. Tắt bằng Ctrl+C, hoặc dùng cổng Vite gợi ý |
| CI lỗi ở `npm ci` với `ERESOLVE` | Xung đột phụ thuộc. Không dùng `--force`; xem mục 9 |
| CI lỗi ở `npm run check` | Chạy `npm run check` trên máy, sửa rồi push lại |
| `no such table` khi chạy cục bộ | Chưa áp migration. Chạy `npm run db:migrate:local` |
| Kiểu `Env` thiếu binding hoặc secret | Chạy `npm run cf-typegen` |
| Lỗi SSL ngay sau lần deploy đầu | Chứng chỉ `workers.dev` cần vài phút. Chờ rồi thử lại |
| `wrangler` báo chưa đăng nhập | Chạy `npx wrangler login` |
| Production hiện phiên bản `dev` | Deploy tay không đặt `RELEASE`. Deploy lại từ tag (mục 8) |
