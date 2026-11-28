/**
 * One-touch production secrets setup for the multi-user deployment:
 *  - invite code: auto-generated strong random (24+ chars), or custom min 20 chars
 *  - RESET_CODE: admin-only, always random — shown ONCE, save it in a password manager
 *  - SESSION_SECRET: fresh random (rotating it revokes every session)
 * and pipes them into `wrangler secret put` — values never touch the shell history,
 * the chat, or any file.
 *
 * Usage: npm run auth:setup   (run interactively in a real terminal)
 */
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import readline from 'node:readline';

function askHidden(prompt) {
  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const origWrite = rl._writeToOutput;
    rl._writeToOutput = function (chunk) {
      if (chunk.includes(prompt)) origWrite.call(rl, chunk);
    };
    rl.question(prompt, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
    rl.on('error', reject);
  });
}

function ask(prompt) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) =>
    rl.question(prompt, (a) => {
      rl.close();
      resolve(a);
    }),
  );
}

function putSecret(name, value) {
  const res = spawnSync('npx', ['wrangler', 'secret', 'put', name], {
    input: value,
    shell: true,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  return res.status === 0;
}

// Review 2.1: invite guessing is rate-limited now, but a strong code is still the wall —
// 8 human-typed characters fall in hours. Auto-generate 18 random bytes (24 chars) or
// require a custom one to be at least 20 characters.
const auto = randomBytes(18).toString('base64url');
console.log('Mã mời nên là chuỗi ngẫu nhiên khó đoán.');
const choice = (await ask(`Dùng mã tự sinh "${auto}"? (Y/n): `)).trim().toLowerCase();
let invite = auto;
if (choice === 'n') {
  invite = await askHidden('Nhập mã mời của bạn (tối thiểu 20 ký tự): ');
  if (invite.length < 20) {
    console.error('Mã mời tự đặt phải có ít nhất 20 ký tự — đây là chìa khóa tạo tài khoản.');
    process.exit(1);
  }
  const again = await askHidden('Nhập lại lần nữa: ');
  if (invite !== again) {
    console.error('Hai lần nhập không khớp.');
    process.exit(1);
  }
}

// Review 2.2: the reset code is an ADMIN-ONLY secret, separate from the family invite —
// knowing the invite must never be enough to take over someone's account.
const resetCode = randomBytes(18).toString('base64url');
const sessionSecret = randomBytes(32).toString('base64');

console.log('\nĐang đặt secrets lên Cloudflare…');
for (const [name, value] of [
  ['INVITE_CODE', invite],
  ['RESET_CODE', resetCode],
  ['SESSION_SECRET', sessionSecret],
]) {
  if (!putSecret(name, value)) {
    console.error(`Đặt ${name} thất bại.`);
    process.exit(1);
  }
}

const report = [
  '',
  'Xong. LƯU NGAY hai mã này vào nơi an toàn (ví dụ trình quản lý mật khẩu) — Cloudflare',
  'không bao giờ hiển thị lại:',
  '',
  `  Mã mời (đưa cho người thân khi họ tạo tài khoản):  ${invite}`,
  `  Mã khôi phục (CHỈ bạn biết — đặt lại mật khẩu):    ${resetCode}`,
  '',
  'Lưu ý: SESSION_SECRET mới sẽ đăng xuất mọi thiết bị đang đăng nhập.',
  '',
].join('\n');
console.log(report);
