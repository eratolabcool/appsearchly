# `appsearchly.com` Launch & Cutover Checklist

Zero-downtime launch runbook for shipping the new `directory/` frontend (PR #33) while preserving all three scheduled jobs (daily acquisition, `0 2 * * *` Game Opportunity Radar + Feishu digest, weekly AI article) via the standalone [`workers/radar-cron/`](../workers/radar-cron/README.md) Worker.

> **Public repository notice:** Never paste real Supabase keys, connection strings, Hyperdrive IDs, webhook URLs, or admin tokens into commits, issues, or PRs. Use placeholders in docs and store secrets only in Cloudflare Worker secrets, Vercel/Pages environment variables, or local untracked files.

---

## 1. Hosting Options for `directory/`

Both options deploy the Next.js 15 app located at `directory/` (note: neither platform runs Cloudflare Worker `scheduled` Cron Triggers, which is why `appsearchly-cron` **must** run separately):

| Option | Status | Notes |
| :--- | :--- | :--- |
| **Vercel** | Recommended (GitHub connected) | Create a **dedicated Vercel project** pointing **Root Directory** to `directory/` (the existing root `vercel.json` `ignoreCommand` skips builds for Cloudflare Workers). Next.js 15 + `directory/next.config.mjs` 301 redirects and headers work cleanly once Supabase env vars are configured. |
| **Cloudflare Pages / Workers** | Alternative | Keeps DNS, Workers, and frontend in a single Cloudflare account and enables a direct Worker Route on `appsearchly.com/radar*` pointing to the existing SvelteKit/Radar Worker. **Prefer OpenNext (`@opennextjs/cloudflare`) over `@cloudflare/next-on-pages`** because `directory/` routes use the Node.js runtime (`node:crypto`). |

> **Storage requirement (both hosts):** `local-seed` relies on `node:fs` and `../data/*.json`, which are not persistent in serverless runtimes. Production deployments **must** run in Supabase mode (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`).

---

## 2. Pre-Launch Owner Inputs Required

Before starting cutover, confirm the following inputs (deliver securely outside git):

| Input | Where Used | Notes |
| :--- | :--- | :--- |
| `SUPABASE_URL` | `directory/` runtime | Project URL from Supabase Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | `directory/` runtime (server-only) | Never expose with `NEXT_PUBLIC_` prefix |
| `ADMIN_TOKEN` | `directory/` (`/admin`, `/api/admin/submissions`) | Strong random token (≥ 32 chars, e.g. `openssl rand -hex 32`) |
| `ADMIN_API_TOKEN` | `workers/radar-cron/` (`POST /trigger`) | Strong random token (≥ 32 chars); fails closed with `503` if unset |
| `CLOUDFLARE_HYPERDRIVE_ID` | `workers/radar-cron/wrangler.jsonc` | Existing production Hyperdrive ID (32 hex chars) backing `radar_*` tables |
| `LARK_WEBHOOK_URL` | `workers/radar-cron/` secret | Confirm active Feishu bot webhook URL for daily/radar/weekly digests |
| Chosen frontend host | Cutover DNS / routing | Confirm **Vercel** or **Cloudflare Pages** |
| `/radar` routing choice | Cutover routing | Option A: Cloudflare Worker Route `appsearchly.com/radar*` → existing SvelteKit Worker (recommended); Option B: `directory/src/app/radar/page.tsx` bridge page (returns `200`) |

---

## 3. Zero-Downtime Cutover Sequence

### Step 1 — Deploy Standalone `appsearchly-cron` Worker (First!)

Do **not** touch the legacy `appsearchly` Worker crons yet.

1. Follow [`workers/radar-cron/README.md`](../workers/radar-cron/README.md):
   ```bash
   cd workers/radar-cron
   cp wrangler.example.jsonc wrangler.jsonc
   # Uncomment hyperdrive block and insert <YOUR_CLOUDFLARE_HYPERDRIVE_ID>
   npx wrangler secret put LARK_WEBHOOK_URL --config wrangler.jsonc
   npx wrangler secret put ADMIN_API_TOKEN --config wrangler.jsonc
   npx wrangler deploy --dry-run --config wrangler.jsonc --outdir dist
   npx wrangler deploy --config wrangler.jsonc
   ```
2. Verify `/health`:
   ```bash
   curl -fsS https://appsearchly-cron.<YOUR_SUBDOMAIN>.workers.dev/health
   ```
3. Wait for (or manually trigger via `POST /trigger` with `{"job":"radar"}`) the next `0 2 * * *` UTC run and confirm:
   - Feishu receives the daily radar digest.
   - New rows appear in `radar_snapshots` and `radar_reports` in Postgres.
   - Check `npx wrangler tail appsearchly-cron` for `"event":"cron.completed"`.
4. **Only after** step 3 succeeds, pause/remove `triggers.crons` from the legacy `appsearchly` Worker to avoid duplicate Feishu digests.

> **Known bug in legacy root `scripts/write-worker-entry.mjs`:** On `origin/main`, `write-worker-entry.mjs` passes `{ env }` instead of `env` to `runDailyCron` and `runWeeklyArticleCron` (only `runRadarCron(env)` received raw `env`). `workers/radar-cron/src/index.ts` fixes this by passing `env` directly to all three handlers. Verify the first `0 0 * * *` and `30 0 * * 1` runs after cutover as well.

### Step 2 — Provision Supabase & Seed Directory Data

1. Create or select the production Supabase Postgres database.
2. Apply schema from `directory/data/install.sql` (via Supabase SQL Editor or `psql "$SUPABASE_DB_URL" -f directory/data/install.sql`).
3. Import **94 tools** (`data/apps.json`) and **8 categories** (`data/categories.json`: `Productivity`, `Design & Creative`, `Music & Audio`, `Video & Animation`, `Entertainment`, `Search & Discovery`, `Health & Wellness`, `Development & Coding`).
4. **Legacy data cleanup during import (required before marking published):**
   - **HTML entities (`&#x27;`):** Decode HTML entities in descriptions before insert — known affected records in `data/apps.json`:
     - `digen-ai` (`app_447099`)
     - `qrbtf` (`app_acquired_1786534495768_10`)
   - **Aggregator `toolify.ai` URLs:** Replace `toolify.ai` links with canonical vendor URLs before launch — `data/apps.json` currently has **27** records whose `websiteUrl` points to `https://www.toolify.ai/tool/...` (including `lovart` / `app_446173`), and 77 records that reference `toolify.ai` in any field (including `privacyPolicy` / `termsOfService`).
5. Sanity-check counts in Supabase:
   ```sql
   SELECT status, count(*) FROM projects GROUP BY status;
   SELECT status, count(*) FROM categories GROUP BY status;
   SELECT slug, url FROM projects WHERE url ILIKE '%toolify.ai%';
   SELECT slug FROM projects WHERE description LIKE '%&#%';
   ```

### Step 3 — Deploy `directory/` With Production Environment Variables

Deploy `directory/` using a **dedicated Vercel project** (Root Directory = `directory/`, bypassing root `vercel.json`'s `ignoreCommand`) or Cloudflare with **OpenNext (`@opennextjs/cloudflare`)**.

Configure these environment variables (required — `local-seed` uses `node:fs` + `../data/*.json` and is not persistent in serverless runtimes):

- `SUPABASE_URL=<YOUR_SUPABASE_URL>`
- `SUPABASE_SERVICE_ROLE_KEY=<YOUR_SUPABASE_SERVICE_ROLE_KEY>` (server-only / encrypted)
- `NEXT_PUBLIC_WEB_URL=https://appsearchly.com`
- `ADMIN_TOKEN=<YOUR_ADMIN_TOKEN>` (≥ 32 chars)

Deploy to the preview/staging URL first (do not switch `appsearchly.com` DNS until Step 4 passes).

### Step 4 — Pre-Cutover Smoke Tests

Replace `BASE_URL` with the preview URL before cutover, then re-run against `https://appsearchly.com` immediately after cutover:

```bash
BASE_URL="https://<PREVIEW_OR_PROD_ORIGIN>"

# Core public routes (expect HTTP 200)
for path in "/" "/categories" "/trending" "/search" "/submit" "/admin" "/radar" "/sitemap.xml" "/robots.txt"; do
  echo -n "$path -> "; curl -s -o /dev/null -w "%{http_code}\n" "$BASE_URL$path"
done

# Tool detail route (expect HTTP 200)
curl -s -o /dev/null -w "/tools/lovart -> %{http_code}\n" "$BASE_URL/tools/lovart"

# Legacy 301 redirects (expect HTTP 301 -> /tools/lovart)
curl -sI "$BASE_URL/tool/lovart" | grep -iE "^(HTTP/|location:)"
curl -sI "$BASE_URL/app/lovart"  | grep -iE "^(HTTP/|location:)"

# Outbound redirect (expect HTTP 302/307 to canonical vendor URL, NOT toolify.ai)
curl -sI "$BASE_URL/go/lovart" | grep -iE "^(HTTP/|location:)"
```

Verify interactively:
- Submitting a test entry on `/submit` lands in `pending` state in Supabase.
- `/admin` rejects missing/wrong `ADMIN_TOKEN` and lets you approve/reject the test entry (then delete the test row).
- `/radar` returns HTTP 200 — either serving live SvelteKit radar data (Option A Worker Route) or the clean bridge page (Option B).
- `/sitemap.xml` emits `https://appsearchly.com/tools/...` canonical URLs.

### Step 5 — Cut Over `appsearchly.com` Traffic

1. Lower DNS TTL briefly if using external DNS, or attach custom domain `appsearchly.com` (and `www.appsearchly.com` redirect if used) to the chosen host:
   - **Vercel:** Project → Settings → Domains → add `appsearchly.com`; update Cloudflare DNS records as instructed (keep `appsearchly.com/radar*` Worker Route proxied if using Option A).
   - **Cloudflare Pages:** Pages Project → Custom domains → add `appsearchly.com`; add Worker Route `appsearchly.com/radar*` → existing SvelteKit Worker if using Option A.
2. Re-run the Step 4 smoke checks against `https://appsearchly.com`.
3. Confirm the next scheduled `0 0 * * *` and `0 2 * * *` UTC cron runs succeed via `appsearchly-cron` logs and Feishu.

---

## 4. Rollback Plan

### Frontend Rollback (minutes)
- **Vercel / Cloudflare Pages:** Point `appsearchly.com` DNS/route back to the legacy SvelteKit Cloudflare Worker (`appsearchly`). All legacy Postgres data remains untouched because `directory/` uses Supabase.
- Do **not** drop legacy Postgres tables (`tools`, `submissions`, `radar_*`) during launch week.

### Cron Worker Rollback
1. Pause or remove cron triggers on `appsearchly-cron` (or `npx wrangler rollback --name appsearchly-cron`).
2. Re-enable `triggers.crons` (`0 0 * * *`, `0 2 * * *`, `30 0 * * 1`) on the legacy `appsearchly` Worker.
3. Confirm `npx wrangler tail` shows the next `0 2 * * *` run completing and delivering the Feishu digest.
