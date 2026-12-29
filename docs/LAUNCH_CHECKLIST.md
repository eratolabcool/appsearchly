# `appsearchly.com` Launch & Cutover Checklist

Zero-downtime launch runbook for shipping the new `directory/` frontend on **Cloudflare Workers (OpenNext) + Cloudflare D1 + Cloudflare R2** (clean production start: 8 categories, 0 legacy projects) while preserving all three scheduled jobs (daily acquisition, `0 2 * * *` Game Opportunity Radar + Feishu digest, weekly AI article) via the standalone [`workers/radar-cron/`](../workers/radar-cron/README.md) Worker and keeping `/radar*` served by the legacy Worker.

> **Public repository notice:** Never paste real D1 database IDs, R2 credentials, Hyperdrive IDs, webhook URLs, API keys, or admin tokens into commits, issues, or PRs. Use placeholders in docs and keep real values only in untracked local `wrangler.jsonc`, Cloudflare Worker secrets, or dashboard settings.

---

## 1. Confirmed Production Architecture

| Component | Service / Runtime | Notes |
| :--- | :--- | :--- |
| **Directory frontend (`directory/`)** | **Cloudflare Workers via OpenNext (`@opennextjs/cloudflare`)** | Next.js 15 + `nodejs_compat`, `DIRECTORY_STORAGE_MODE=d1`, `NEXT_PUBLIC_WEB_URL=https://appsearchly.com` |
| **Directory database** | **Cloudflare D1** (binding `DB`) | **Clean start**: schema (`directory/data/d1-schema.sql`) + 8 categories ONLY (`directory/data/d1-categories-seed.sql`), **0 legacy `projects`** |
| **Directory media uploads** | **Cloudflare R2** (binding `MEDIA_BUCKET`) | PNG/JPEG/WebP only (NO SVG), magic-byte validation, max `2 MB`, key `submissions/<yyyy-mm>/<uuid>.<ext>`, served via `/api/media/[...key]` (`nosniff`, immutable cache) or optional `NEXT_PUBLIC_R2_PUBLIC_URL` |
| **`/radar*` live routes** | **Legacy `appsearchly` Worker** | Route `appsearchly.com/radar*` (or a subdomain) to the legacy Worker so live `radar_*` snapshots keep working; `directory/src/app/radar/page.tsx` also provides a `200` bridge page |
| **Scheduled crons** | **Standalone `appsearchly-cron` Worker** (`workers/radar-cron/`) | Preserves `0 0 * * *`, `0 2 * * *` (Game Opportunity Radar + Feishu digest), and `30 0 * * 1` via existing Hyperdrive + Postgres |

> **Why not `local-seed` in production?** `local-seed` relies on `node:fs` and read-only `../data/*.json`. Production runs in `d1` mode and fails closed if binding `DB` is missing when `NODE_ENV=production`.

---

## 2. Pre-Launch Owner Inputs & Secrets

| Item | Where Configured | Notes |
| :--- | :--- | :--- |
| D1 database (`appsearchly-directory`) | `directory/wrangler.jsonc` (untracked) | Copy from `directory/wrangler.example.jsonc`, paste `<YOUR_D1_DATABASE_ID>` |
| R2 bucket (`appsearchly-media`) | `directory/wrangler.jsonc` (untracked) | Binding name `MEDIA_BUCKET` |
| `ADMIN_TOKEN` | `wrangler secret put ADMIN_TOKEN` (in `directory/`) | Strong random token (≥ 32 chars, e.g. `openssl rand -hex 32`); `/admin` fails closed with `503` if unset |
| `NEXT_PUBLIC_R2_PUBLIC_URL` (optional) | `directory/wrangler.jsonc` `vars` | Only if attaching a custom domain like `https://media.appsearchly.com`; otherwise omit to serve via `/api/media/[...key]` |
| `CLOUDFLARE_HYPERDRIVE_ID` | `workers/radar-cron/wrangler.jsonc` (untracked) | Existing production Hyperdrive ID (32 hex chars) backing `radar_*` tables |
| `LARK_WEBHOOK_URL` | `wrangler secret put LARK_WEBHOOK_URL` (in `workers/radar-cron/`) | Active Feishu bot webhook URL |
| `ADMIN_API_TOKEN` | `wrangler secret put ADMIN_API_TOKEN` (in `workers/radar-cron/`) | Strong random token (≥ 32 chars) protecting `POST /trigger` |

---

## 3. Exact Copy-Paste Cutover Commands

### Step 1 — Deploy Standalone `appsearchly-cron` Worker (First!)

Do **not** remove `triggers.crons` from the legacy `appsearchly` Worker until step 1.3 succeeds.

```bash
cd workers/radar-cron
cp wrangler.example.jsonc wrangler.jsonc
# Edit wrangler.jsonc: uncomment the hyperdrive block and set <YOUR_CLOUDFLARE_HYPERDRIVE_ID>

npx wrangler secret put LARK_WEBHOOK_URL --config wrangler.jsonc
npx wrangler secret put ADMIN_API_TOKEN --config wrangler.jsonc
npx wrangler deploy --dry-run --config wrangler.jsonc --outdir dist
npx wrangler deploy --config wrangler.jsonc

# Verify health endpoint
curl -fsS https://appsearchly-cron.<YOUR_SUBDOMAIN>.workers.dev/health
```

Wait for (or manually trigger via `POST /trigger` with `{"job":"radar"}`) the next `0 2 * * *` UTC run and confirm:
- Feishu receives the daily radar digest.
- New rows appear in `radar_snapshots` and `radar_reports` in Postgres.
- `npx wrangler tail appsearchly-cron` shows `"event":"cron.completed"`.

Only **after** verifying `appsearchly-cron`, remove/pause `triggers.crons` on the legacy `appsearchly` Worker to avoid duplicate digests.

> **Known bug in legacy root `scripts/write-worker-entry.mjs`:** On `origin/main`, `write-worker-entry.mjs` passes `{ env }` instead of `env` to `runDailyCron` and `runWeeklyArticleCron`. `workers/radar-cron/src/index.ts` fixes this by passing `env` directly to all three handlers. Verify the first `0 0 * * *` and `30 0 * * 1` runs after cutover as well.

### Step 2 — Create D1 Database & R2 Bucket (Clean Production Start)

```bash
cd directory

# 1. Create D1 database and note the printed database_id
npx wrangler d1 create appsearchly-directory

# 2. Create R2 bucket for user-submitted logos and screenshots
npx wrangler r2 bucket create appsearchly-media

# 3. Copy wrangler template (gitignored) and uncomment d1_databases + r2_buckets
cp wrangler.example.jsonc wrangler.jsonc
# Paste your real database_id into wrangler.jsonc (never commit wrangler.jsonc)

# 4. Apply D1 schema and clean 8-category seed (0 legacy projects!)
npx wrangler d1 execute appsearchly-directory --remote --file=./data/d1-schema.sql --config wrangler.jsonc
npx wrangler d1 execute appsearchly-directory --remote --file=./data/d1-categories-seed.sql --config wrangler.jsonc

# 5. Sanity-check counts (expect categories=8, projects=0)
npx wrangler d1 execute appsearchly-directory --remote --command "SELECT count(*) AS categories FROM categories; SELECT count(*) AS projects FROM projects;" --config wrangler.jsonc
```

> **Note on legacy data:** Production intentionally starts clean (`0` legacy `projects`). If you ever want to inspect or test legacy data locally (with HTML entities decoded and 27 `toolify.ai` URLs reported — never applied to prod), run:
> ```bash
> node scripts/generate-d1-seed.mjs --include-legacy-apps
> ```

### Step 3 — Build, Set Secrets, and Deploy `directory/` via OpenNext

```bash
cd directory

# Build Next.js + OpenNext Cloudflare bundle
npm run typecheck
npm run lint
npm test
npm run cf:build

# Set fail-closed admin token (generate with: openssl rand -hex 32)
npx wrangler secret put ADMIN_TOKEN --config wrangler.jsonc

# Optional dry-run check before live deploy
npx wrangler deploy --dry-run --config wrangler.jsonc

# Deploy to Cloudflare Workers (workers.dev preview first)
npx wrangler deploy --config wrangler.jsonc
```

### Step 4 — Pre-Cutover Smoke Tests

Run against the deployed `workers.dev` preview URL first, then re-run against `https://appsearchly.com` after attaching the custom domain:

```bash
BASE_URL="https://<PREVIEW_OR_PROD_ORIGIN>"

# Core public routes (expect HTTP 200 with clean empty states)
for path in "/" "/categories" "/trending" "/search" "/submit" "/admin" "/radar" "/sitemap.xml" "/robots.txt"; do
  echo -n "$path -> "; curl -s -o /dev/null -w "%{http_code}\n" "$BASE_URL$path"
done

# Legacy 301 redirects (expect HTTP 301 -> /tools/example-slug)
curl -sI "$BASE_URL/tool/example-slug" | grep -iE "^(HTTP/|location:)"
curl -sI "$BASE_URL/app/example-slug"  | grep -iE "^(HTTP/|location:)"

# R2 media traversal protection (expect HTTP 400)
curl -s -o /dev/null -w "traversal -> %{http_code}\n" "$BASE_URL/api/media/..%2F..%2Fsecret.png"

# Admin API fail-closed check (expect HTTP 401 without valid token)
curl -s -o /dev/null -w "admin-unauth -> %{http_code}\n" "$BASE_URL/api/admin/submissions"

# Sitemap should list static routes + 8 categories and 0 /tools/ URLs initially
curl -fsS "$BASE_URL/sitemap.xml" | grep -c "<loc>"
```

Verify interactively:
- Upload a small PNG logo on `/submit` (confirm `/api/upload` returns `201` and `/api/media/submissions/...` serves with `X-Content-Type-Options: nosniff`).
- Confirm SVG upload is rejected (`415`).
- Submit a test tool → lands in `pending` state in D1 (not visible publicly yet).
- Open `/admin`, unlock with `ADMIN_TOKEN`, approve the test tool → confirm it appears on `/`, `/category/<slug>`, `/tools/<slug>`, and `/sitemap.xml`.
- Delete the test row and test R2 object before announcing launch:
  ```bash
  npx wrangler d1 execute appsearchly-directory --remote --command "DELETE FROM projects WHERE slug = '<TEST_SLUG>';" --config wrangler.jsonc
  ```

### Step 5 — Route `appsearchly.com` (and Preserve `/radar*` on Legacy Worker)

In Cloudflare Dashboard → `appsearchly.com` → **Workers Routes** (or Custom Domains):
1. Attach route `appsearchly.com/radar*` → **legacy `appsearchly` Worker** (most-specific route wins, preserving live radar pages).
2. Attach route `appsearchly.com/*` (or Custom Domain `appsearchly.com`) → **`appsearchly-directory` Worker**.
3. Optionally route `www.appsearchly.com/*` with a redirect rule to `https://appsearchly.com`.
4. Re-run Step 4 smoke checks against `https://appsearchly.com`.
5. Confirm `appsearchly-cron` continues completing `0 0 * * *`, `0 2 * * *`, and `30 0 * * 1` runs.

---

## 4. Rollback Plan

### Frontend Rollback (minutes)
- Switch the `appsearchly.com/*` route back to the legacy `appsearchly` Worker in Cloudflare Dashboard.
- Legacy Postgres tables (`tools`, `submissions`, `radar_*`) are completely untouched because `appsearchly-directory` writes only to D1 + R2.

### Cron Worker Rollback
1. Pause or remove `triggers.crons` on `appsearchly-cron` (or `npx wrangler rollback --name appsearchly-cron`).
2. Re-enable `triggers.crons` (`0 0 * * *`, `0 2 * * *`, `30 0 * * 1`) on the legacy `appsearchly` Worker.
3. Confirm `npx wrangler tail` shows the next `0 2 * * *` run completing and delivering the Feishu digest.
