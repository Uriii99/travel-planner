#!/usr/bin/env node
// Local secrets for `npm run dev` / the E2E run: SESSION_SECRET, INVITE_CODE, RESET_CODE,
// each 32 random bytes in base64 (same as `openssl rand -base64 32`, but works on Windows).
//
// - Never overwrites an existing .dev.vars (a developer's own local secrets stay).
// - Never prints a value — only "created" / "kept".
// - LOCAL ONLY: production secrets live in Cloudflare (`wrangler secret put`, via
//   `npm run auth:setup`) and are never touched here. .dev.vars is gitignored.
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

const FILE = '.dev.vars';
if (existsSync(FILE)) {
  console.log(`${FILE} already exists — kept as is.`);
} else {
  const secret = () => randomBytes(32).toString('base64');
  const body = ['SESSION_SECRET', 'INVITE_CODE', 'RESET_CODE']
    .map((k) => `${k}=${secret()}`)
    .join('\n');
  writeFileSync(FILE, `${body}\n`, { mode: 0o600 });
  console.log(`${FILE} created with random local secrets.`);
}
