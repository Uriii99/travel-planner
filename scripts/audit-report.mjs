#!/usr/bin/env node
// Turns `npm audit --json` into the body of the "security-audit" issue (audit-watch.yml).
//
//   node scripts/audit-report.mjs audit.json            → Markdown body on stdout
//   node scripts/audit-report.mjs audit.json --count    → number of high/critical packages
//
// Only high/critical count: that is the level deploy.yml blocks on (--audit-level=high).
// The body is deterministic (no dates, no run ids) so an unchanged audit never re-edits
// the issue. Exits 2 when the input is not an npm audit report (e.g. the registry was
// unreachable) — the workflow run then fails loudly instead of closing the issue.
import { readFileSync } from 'node:fs';

const BLOCKING = new Set(['high', 'critical']);

function blockingPackages(report) {
  const vulns = report?.vulnerabilities;
  if (!vulns || typeof vulns !== 'object') throw new Error('not an npm audit --json report');
  return Object.values(vulns)
    .filter((v) => BLOCKING.has(v.severity))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Advisories behind a package — `via` mixes advisory objects and names of other packages. */
const advisoriesOf = (v) => v.via.filter((x) => typeof x === 'object');

function renderBody(report) {
  const pkgs = blockingPackages(report);
  const counts = report.metadata?.vulnerabilities ?? {};
  const lines = [
    `\`npm audit --audit-level=high\` đang **đỏ** trên \`main\` — **CI và deploy (\`deploy.yml\`) sẽ dừng ở bước audit** cho tới khi sửa xong.`,
    '',
    `Tổng: ${counts.critical ?? 0} critical · ${counts.high ?? 0} high · ${counts.moderate ?? 0} moderate · ${counts.low ?? 0} low.`,
    '',
    '| Gói | Mức | Lỗ hổng | Bị kéo vào bởi | Bản sửa |',
    '| :--- | :--- | :--- | :--- | :--- |',
  ];
  for (const v of pkgs) {
    const advisories = advisoriesOf(v);
    const what = advisories.length
      ? advisories.map((a) => `[${a.title}](${a.url}) (\`${a.range}\`)`).join('<br>')
      : `qua ${v.via.join(', ')}`;
    const by = v.effects?.length ? v.effects.map((e) => `\`${e}\``).join(', ') : '— (trực tiếp)';
    // npm's own suggestion can be a breaking DOWNGRADE (03/12/2026: @cloudflare/vite-plugin
    // 0.1.1 to fix ws) — flag it instead of presenting it as the fix.
    const fix =
      v.fixAvailable === true
        ? '`npm audit fix`'
        : v.fixAvailable && typeof v.fixAvailable === 'object'
          ? v.fixAvailable.isSemVerMajor
            ? `npm gợi ý \`${v.fixAvailable.name}@${v.fixAvailable.version}\` (đổi major — **không** chạy \`npm audit fix --force\`; ưu tiên \`overrides\`)`
            : `\`${v.fixAvailable.name}@${v.fixAvailable.version}\``
          : 'chưa có';
    lines.push(`| \`${v.name}\` | ${v.severity} | ${what} | ${by} | ${fix} |`);
  }
  lines.push(
    '',
    '**Cách sửa** (WORKFLOW §7): PR riêng tiêu đề `chore(deps): …` (không ra tag, không deploy).',
    '- Gói gián tiếp bị ghim cứng phiên bản: thêm `overrides` trong `package.json` lên bản đã vá.',
    '- Cài với `--before=<ngày cách đây 7 ngày>`; bản vá mới hơn 7 ngày thì chủ dự án quyết định ngoại lệ.',
    '- Kiểm `npm ls <gói>`, `npm run check`, `npm audit --audit-level=high` trước khi merge.',
    '',
    '_Issue này do workflow **Audit watch** (`.github/workflows/audit-watch.yml`) mở và tự cập nhật; nó tự đóng khi audit sạch._',
  );
  return lines.join('\n') + '\n';
}

const [file, flag] = process.argv.slice(2);
let report;
try {
  report = JSON.parse(readFileSync(file, 'utf8'));
  blockingPackages(report);
} catch (err) {
  console.error(`audit-report: ${err.message}`);
  process.exit(2);
}
process.stdout.write(
  flag === '--count' ? `${blockingPackages(report).length}\n` : renderBody(report),
);
