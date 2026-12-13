# Development

🌐 **English** · [Tiếng Việt](development.vi.md)

How to set up, work on, test, release and operate the application. For how the system works see [architecture](architecture.md). For what is planned see the [roadmap](roadmap.md).

## 1. Prerequisites

- Node.js 24 or newer (the project is tested on the current LTS line).
- Git.
- A Cloudflare account, only for deployment.
- A GitHub account with access to the repository, only for pull requests and releases.

## 2. Setup

```powershell
git clone https://github.com/Uriii99/travel-planner.git
cd travel-planner
npm ci                      # install the exact versions in package-lock.json
npm run db:migrate:local    # create the local D1 database
npm run dev                 # http://localhost:5173
```

Local secrets go in `.dev.vars`, which is ignored by git. See [§6](#6-secrets).

To run end-to-end tests for the first time:

```powershell
npx playwright install chromium
```

## 3. Commands

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Run the app locally: UI, API and local D1 |
| `npm run check` | Typecheck, lint, format check and unit tests. Run before every commit |
| `npm test` | Unit tests once. `npm run test:watch` re-runs them on change |
| `npm run test:e2e` | Playwright end-to-end tests against the local stack |
| `npm run format` | Format the code |
| `npm run build` | Production build into `dist/` |
| `npm run deploy` | Check, audit, build and deploy to Cloudflare (emergency use, see §8) |
| `npm run cf-typegen` | Regenerate the `Env` type after changing `wrangler.jsonc` |
| `npm run db:migrate:local` | Apply migrations to the local database |
| `npm run db:migrate:remote` | Apply migrations to the production database |

### End-to-end tests

`npm run test:e2e` creates a random `.dev.vars` if none exists, applies local migrations, starts the dev server (or reuses a running one), registers one test user through the UI, runs the main flows, and deletes the user at the end.

Traces and screenshots can contain the local invite code, so they are off by default. To enable them for debugging, run `$env:E2E_DEBUG=1; npm run test:e2e` in PowerShell, and do not share the `test-results/` folder.

## 4. Daily workflow

### 4.1 Start a change

```powershell
git switch main
git pull
git status                  # must be clean
git switch -c phase-<n>     # or fix/<short-name>, docs/<short-name>
```

### 4.2 Work on a task

1. Run `npm run dev` and keep it running. Saving a file refreshes the page.
2. Add code and tests for pure logic (functions, API routes).
3. Run `npm run check` and make sure it passes.
4. Commit with a short English message in the imperative mood:

   ```powershell
   git add -A
   git commit -m "phase-1: add day tabs and activity cards"
   ```

   - Prefixes: `phase-N:` for roadmap work, `fix:` for bug fixes, `docs:` for documentation, `ci:` or `chore:` for tooling.
   - Do not add `Co-Authored-By` or `Generated with` trailers.

5. Push: `git push -u origin <branch>` the first time, `git push` after that. CI runs on every push.

### 4.3 Commit and branch rules

- `main` is protected by process: nothing is pushed to it directly. Changes arrive through pull requests with green CI.
- Files that stay local and are never committed: `.dev.vars`, `backups/`, `mockup/`, `dist/`, `.wrangler/`, `test-results/`.

## 5. Pull requests and releases

### 5.1 Release rules

Merging a pull request into `main` can create a release. The rule depends on the **title of the squash commit**, which equals the pull request title:

| Title starts with | What happens |
| :--- | :--- |
| `phase-N:` | Tag `v0.N` (or `v0.N.1`, `v0.N.2` … if it exists), then deploy |
| `fix:` or `hotfix:` | Patch tag of the latest release (`v0.4` → `v0.4.1`), then deploy |
| `docs:`, `ci:`, `chore:`, or the title contains `[skip release]` | No tag, no deploy |

The rule lives in `scripts/release-tag.sh`, and its tests in `scripts/release-plan.test.sh` run in CI.

### 5.2 Steps

1. Make sure the branch is pushed and CI is green.
2. Open a pull request into `main`. The title follows the rule above, because it becomes the release message. The description states the evidence (tests and what was verified), key technical decisions, and open issues.
3. Review. CI on the pull request must be green.
4. Use **Squash and merge**. Other merge methods are not used: a merge commit brings the noise of the branch into `main`, and rebasing rewrites commits that may already be deployed.
5. The **Release** workflow tags the commit and calls the **Deploy** workflow. Follow it under **Actions**.
6. Check the result:

   ```powershell
   git switch main; git pull --tags
   git tag --points-at HEAD      # shows the new tag
   ```

7. Test on a laptop and on a phone against production. If something fails, roll back (§8) and fix it on a new branch.

To merge without deploying, add `[skip release]` to the pull request title. Tag later by hand with `git tag -a v0.N -m "…"` and `git push origin v0.N`.

### 5.3 Keeping branches up to date

If `main` moves while a branch is open, merge `origin/main` into the branch and resolve conflicts there. Do not rebase a branch that has been pushed or deployed. Run `npm run check` before merging back.

### 5.4 Branch clean-up

```powershell
git branch -d phase-1
git push origin --delete phase-1
```

## 6. Secrets

| Where | Used for | Example |
| :--- | :--- | :--- |
| `.dev.vars` (ignored by git) | Local development | `SESSION_SECRET=…` |
| `npx wrangler secret put <NAME>` | Production Worker | `npx wrangler secret put SESSION_SECRET` |
| `GITHUB_FEEDBACK_TOKEN` (Worker secret, optional) | "Góp ý / Báo lỗi" → GitHub issue (issue #99). Fine-grained token: this repo only, Issues read and write, nothing else. Create it from an account with write access to the repo — GitHub silently drops the labels otherwise; check that the first real report carries `User-report`. Unset or rejected: the dialog says feedback is not enabled | Leave unset locally; tests mock GitHub |
| GitHub → Settings → Secrets → Actions | CI only: deployment, D1 export and quota check | `CLOUDFLARE_API_TOKEN` (deploy and export), `CLOUDFLARE_ACCOUNT_ID` (deploy, export and quota check), `CF_ANALYTICS_TOKEN` (read-only analytics and D1, quota check) |
| GitHub → Settings → Variables → Actions | CI only: public key for backup encryption (not secret) | `BACKUP_AGE_RECIPIENT` (an `age1…` public key), `HEALTH_URL` (optional: the `/api/health` address to watch, set only when it changes) |

Rules:

- Never put a secret in code, `wrangler.jsonc`, a commit, a screenshot or a chat message.
- After adding a Worker secret, run `npm run cf-typegen`.
- If a Worker secret leaks, replace it at once with `wrangler secret put`. Replacing `SESSION_SECRET` signs everyone out.
- If a CI token leaks (`CLOUDFLARE_API_TOKEN` or `CF_ANALYTICS_TOKEN`), revoke it at once in the Cloudflare dashboard (*My Profile → API Tokens*) and create a new one. Then store the new value with `gh secret set <NAME> --repo Uriii99/travel-planner`. `wrangler secret put` does not change GitHub secrets, and deleting the GitHub secret alone does not stop the old token from working.
- If the `age` private key leaks, create a new key pair, set the new public key with `gh variable set BACKUP_AGE_RECIPIENT`, and treat every backup encrypted with the old key as exposed. Delete the existing `d1-backup-*` artifacts at once (Actions → each run → Artifacts; they stay readable with the old key until deleted or expired after 15 days), then run **Backup D1** manually so a backup exists with the new key. If the repository is public, or anyone outside the owner may have downloaded an artifact, treat the data as disclosed: change `SESSION_SECRET` (this signs everyone out), reset every user's password, and tell the users.
- The GitHub secrets `CLOUDFLARE_API_TOKEN` and `CF_ANALYTICS_TOKEN` are for CI only. They are not Worker secrets. `BACKUP_AGE_RECIPIENT` is a public key kept as a variable, not a secret.

Create the Cloudflare API token under *My Profile → API Tokens* with permissions for Workers Scripts (edit) and D1 (edit), limited to the account.

**Read-only CI token (`CF_ANALYTICS_TOKEN`)** for the quota check. Create it under *My Profile → API Tokens → Create Token → Create Custom Token* with only *Account → Analytics → Read* and *Account → D1 → Read*, limited to this account, expiry 90 days, no IP filter. Store it with `gh secret set CF_ANALYTICS_TOKEN --repo Uriii99/travel-planner` and paste the value when asked. Never paste it into a chat or a file.

**Backup key pair (`age`)** for the weekly backup. First install age: `winget install FiloSottile.age` on Windows, `brew install age` on macOS, or `sudo apt install age` on Debian/Ubuntu, then open a new terminal. Run the key generation outside the repository folder, for example in your home directory: `age-keygen -o backup-key.txt`. Check that `age-keygen -y backup-key.txt` prints the same `age1…` line you store as the variable. Keep `backup-key.txt` in a password manager or offline storage, never in GitHub or the repo. Store only the public line (`age1…`) as a repository variable: `gh variable set BACKUP_AGE_RECIPIENT --repo Uriii99/travel-planner --body "age1…"`. Without the private key a backup cannot be read. Test decryption once after the first backup run, and again after every key change: run Backup D1 manually, download the artifact and decrypt it on your machine: create the folder once (`mkdir backups`), then run `age -d -i <path to backup-key.txt> -o backups/backup.sql backup.sql.age`, with the path where you saved the key (do not copy the key into the repository).

## 7. Database

### 7.1 Changing the schema

1. Add a new numbered file in `migrations/`, for example `0008_add_something.sql`. **Never edit a migration that has run in production.**
2. Apply it locally: `npm run db:migrate:local`. Test with `npm run dev`.
3. Back up production first if it holds real data (§7.2).
4. Merge the release pull request. `deploy.yml` runs `npm run db:migrate:remote` before `wrangler deploy`, so the schema is in place before the code that uses it. Run it by hand only for an emergency deploy from your machine (§8).

Migrations must be **additive-only and idempotent**: add tables, columns or indexes, never drop or rename. The previous release keeps running until the deploy finishes, so it must still work on the new schema. A destructive change needs its own plan (backup, a release that stops using the old column, then a later migration).

### 7.2 Backup

```powershell
npx wrangler d1 export travel-planner --remote --output backups/travel-planner-YYYY-MM-DD.sql
```

- Back up before every migration and before a trip.
- The `backups/` folder is ignored by git. Do not commit backups; they contain personal data.

### 7.3 Restore

- To a point in time (D1 Time Travel: the last 7 days on the Workers Free plan, 30 days on Paid). Data older than that window exists only in the encrypted weekly backups (§10), which are kept 15 days, so a failing backup must be fixed the same week:

  ```powershell
  npx wrangler d1 time-travel info travel-planner
  npx wrangler d1 time-travel restore travel-planner --timestamp 2026-11-28T08:00:00+07:00
  ```

- From a backup file: `npx wrangler d1 execute travel-planner --remote --file backups/<file>.sql`. Use only on an empty database, and confirm first.

## 8. Deploy and rollback

Production runs only code from a `v*` tag. There are three ways to deploy:

- **Merge to `main`** (normal path): the Release workflow tags and deploys (§5).
- **Push a tag by hand:** `git push origin v0.N`.
- **Run the Deploy workflow by hand:** Actions → Deploy → Run workflow, with an existing tag such as `v0.3`. This is also the way to roll back.

After every deploy, open the app and check that `/api/health` returns `{"ok":true}`.

Rollback:

- **Preferred:** run the Deploy workflow with an older tag. Production matches that tag exactly.
- **Quick, from a machine:** `npx wrangler rollback` returns to the previous Worker version. It does not change the database.
- Rolling back the code does not roll back the database. For data, use Time Travel (§7.3).

Useful commands:

```powershell
npx wrangler deployments list     # last deployments
npx wrangler tail                 # live production logs
```

Manual deploy (`npm run deploy`) is for emergencies only. When deploying by hand, set `RELEASE` to the tag you are on, otherwise the app shows the version `dev`:

```powershell
git switch --detach v0.7.1
$env:RELEASE = 'v0.7.1'; npm run deploy; Remove-Item Env:RELEASE
```

Do not run `npx wrangler deploy` on its own. It uploads whatever is in `dist/`, which may be an old build.

## 9. Dependencies

### 9.1 Adding a package

```powershell
npm install <name> --before=<date 7 days ago>
npm install -D <name> --before=<date 7 days ago>
```

- Only use releases at least 7 days old.
- If npm reports `install scripts not yet covered by allowScripts`, check what the package does (`npm install-scripts ls`). Approve it only when it is the official package and it is needed.
- Never use `--force` or `--legacy-peer-deps` to work around a dependency error.

### 9.2 Dependabot pull requests

| Case | Action |
| :--- | :--- |
| Minor or patch update of an npm package, CI green | Merged automatically by the *Dependabot auto-merge* workflow when every condition holds. Otherwise it waits for a reviewer, and the workflow log says why |
| GitHub Actions update | Always reviewed by a person. Actions run next to the Cloudflare deployment secrets. Check the changelog and that the new SHA matches the tag |
| CI red | Read the log in Actions. Do not merge |
| Major version | Read the upgrade guide, make the change on its own branch, test carefully |
| Incompatible update | Close the pull request and add an `ignore` entry in `.github/dependabot.yml`, with the reason |
| Security fix | Merge early once CI is green |

### 9.3 Security audit

The **Audit watch** workflow runs `npm audit --audit-level=high` every morning at 08:00 (Actions → Audit watch → Run workflow manually to check now). If it finds a high or critical advisory, it keeps one issue labelled `security-audit`.

- Fix with a pull request titled `chore(deps): …`. For a transitive dependency, pin the fixed version with `overrides`, install with `--before`.
- Do not run `npm audit fix --force` when the advice is a major change. It often downgrades a package.
- The issue closes itself when the audit is clean.

## 10. Operations watch

Three scheduled workflows run on GitHub Actions. Each kind of problem keeps one issue labelled `ops-alert` open while it lasts, and closes it when it is gone. GitHub emails the repository owner when an issue opens. Scheduled runs can start hours late on GitHub, so the times below are targets, not guarantees. If you need to know at once when the service is down, add an external uptime monitor. In a public repository GitHub turns off scheduled workflows after 60 days without repository activity; then no check runs and no alert is sent, so look at the Actions tab after a long pause.

| Issue title | Opened when | Closed when |
| :--- | :--- | :--- |
| 🟡 / 🔴 / ⛔ `Quota D1: đạt mức …` | Yesterday or today (UTC) reaches 50% of a free daily limit | Both yesterday and today are below 50% |
| 🔴 `Quota watch không chạy được` | A quota run does not finish: reading usage, updating the issue, or the time limit | A later run reads usage again |
| 🔴 `/api/health lỗi` | All three attempts in a run fail | `/api/health` answers ok |
| 🔴 `Bản sao lưu cũ hơn 8 ngày` | No backup has succeeded in the last 8 days | A backup succeeds |
| 🔴 `Sao lưu D1 thất bại` | A backup run does not succeed | The next backup succeeds |
| 🔴 `Health watch không chạy được` | A health run does not finish: calling `/api/health`, looking up issues, checking the backup, or the time limit | A later health run finishes cleanly |

The health check URL is the production address. If the Worker or its workers.dev subdomain changes, set the repository variable `HEALTH_URL` (Settings → Secrets and variables → Actions → Variables) to the new `/api/health` address; otherwise the watch keeps checking the old host.

| Workflow | When | What it checks |
| :--- | :--- | :--- |
| `quota-watch.yml` | Every 4 hours (07:30, 11:30, 15:30, 19:30, 23:30, 03:30 Vietnam time) and at 06:50 Vietnam time (targets) | D1 rows read and written yesterday and today (UTC), against the Workers Free limits (5 000 000 and 100 000). Opens an issue at 50% and escalates at 80%. |
| `health-watch.yml` | Every 3 hours (target) | `GET /api/health` must return `{"ok":true}`. Three attempts per run; the issue opens only when all three fail, and records the last HTTP status and body. It also checks that a weekly backup succeeded in the last 8 days. |
| `backup-d1.yml` | Weekly, target Monday 02:23 Vietnam time (can start hours late) | Exports the production D1 database, encrypts it with `age`, uploads the encrypted dump as an artifact kept 15 days, and restores the plaintext dump into a scratch SQLite file as a check. Any failure opens an issue. |

The backup is an encrypted artifact of the workflow run (Actions → the run → Artifacts). The dump holds personal data and password hashes, so it is encrypted to a public key before upload; the private key stays with the owner and is never stored on GitHub. To read a backup: create the folder once (`mkdir backups`), then run `age -d -i <private key file> -o backups/backup.sql backup.sql.age`. It is never committed. This repository is public, so standard runners do not use the 2 000-minute monthly allowance. If it becomes private again, GitHub Free allows 2 000 minutes a month, and the three watches use roughly 460–710 of them a month (quota about 210, health about 240–480 with retries, backup about 5 a week).

Secrets and variables used: `CF_ANALYTICS_TOKEN` (read-only analytics and D1, for the quota check), `CLOUDFLARE_API_TOKEN` (export only) and `CLOUDFLARE_ACCOUNT_ID` (export and quota check), and the variables `BACKUP_AGE_RECIPIENT` (public key) and `HEALTH_URL` (optional). `CLOUDFLARE_API_TOKEN` is passed only to the export step; `CF_ANALYTICS_TOKEN` is passed to the whole quota job. Test any workflow by hand with Actions → the workflow → **Run workflow**.

## 11. Troubleshooting

| Symptom | Cause and fix |
| :--- | :--- |
| `npm` or `node` is not recognised | The terminal was opened before Node was installed. Restart the terminal or editor, then restart the machine if needed |
| `Port 5173 is in use` | Another `npm run dev` is running. Stop it with Ctrl+C, or use the port Vite suggests |
| CI fails at `npm ci` with `ERESOLVE` | A dependency conflict. Do not use `--force`; see §9 |
| CI fails at `npm run check` | Run `npm run check` locally, fix, and push again |
| `no such table` locally | Migrations not applied. Run `npm run db:migrate:local` |
| `Env` type is missing a binding or secret | Run `npm run cf-typegen` |
| SSL error right after the first deploy | The `workers.dev` certificate can take a few minutes. Wait and retry |
| `wrangler` says you are not logged in | Run `npx wrangler login` |
| The app shows version `dev` in production | A manual deploy without `RELEASE`. Redeploy from the tag (§8) |
