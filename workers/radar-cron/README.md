# `appsearchly-cron` — Standalone Scheduled Cron Worker

Decoupled Cloudflare Worker that runs all three AppSearchly scheduled jobs independently of the web frontend (`directory/` on Vercel or Cloudflare Pages):

| Schedule (UTC) | Job | Repo Handler | Purpose |
| :--- | :--- | :--- | :--- |
| `0 0 * * *` | `daily` | `runDailyCron(env)` | Daily tool discovery, auto-approval, metrics, and Feishu digest |
| `0 2 * * *` | `radar` | `runRadarCron(env)` | Multi-source Game Opportunity Radar (Steam, Roblox, itch.io, Cocrea, Playhop) → `radar_snapshots` + Feishu digest |
| `30 0 * * 1` | `weekly` | `runWeeklyArticleCron(env)` | Weekly AI-generated editorial draft (`AI` binding) + Feishu notice |

> **Important fix included:** Legacy `scripts/write-worker-entry.mjs` passes `{ env }` instead of `env` to `runDailyCron` and `runWeeklyArticleCron`. This standalone Worker passes raw `env` directly to all three handlers (`runDailyCron(env)`, `runRadarCron(env)`, `runWeeklyArticleCron(env)`).

## HTTP Endpoints

- `GET /` or `GET /health` → `200 OK` `{ "ok": true, "service": "appsearchly-cron", "schedules": [...] }`
- `POST /trigger` (alias `POST /admin/cron`) with `{"job": "daily" | "radar" | "weekly"}` or `?job=radar`:
  - Protected by constant-time `Authorization: Bearer <ADMIN_API_TOKEN>` check.
  - **Fail closed:** returns `503` if `ADMIN_API_TOKEN` is unset or shorter than 32 characters; returns `401` if header is missing/wrong.
- All other routes → `404 Not Found`.

## Local Verification (No Cloudflare Login Required)

Run from `workers/radar-cron/` (uses the root repo's `node_modules`):

```bash
cd workers/radar-cron
npm run typecheck
npm run test
npm run dry-run
```

## Production Setup & Deploy

Never commit real Hyperdrive IDs, tokens, connection strings, or webhook URLs. This repository is **public**.

### 1. Create a local untracked Wrangler config

```bash
cd workers/radar-cron
cp wrangler.example.jsonc wrangler.jsonc
```

Edit `workers/radar-cron/wrangler.jsonc` and uncomment the `hyperdrive` block with the **existing** production Hyperdrive ID (so `radar_games`, `radar_snapshots`, `radar_reports`, and `radar_events` preserve their 35-day rolling history):

```jsonc
"hyperdrive": [
  {
    "binding": "HYPERDRIVE",
    "id": "<YOUR_CLOUDFLARE_HYPERDRIVE_ID>"
  }
]
```

> Verify `workers/radar-cron/wrangler.jsonc` is **not** staged in git before committing anything (`git status`).

### 2. Set Worker secrets

```bash
cd workers/radar-cron
npx wrangler secret put LARK_WEBHOOK_URL --config wrangler.jsonc
npx wrangler secret put ADMIN_API_TOKEN --config wrangler.jsonc
```

Generate a strong `ADMIN_API_TOKEN` (minimum 32 characters), e.g.:

```bash
openssl rand -hex 32
```

Optional secrets (only if an external AI extractor is configured):

```bash
npx wrangler secret put AI_EXTRACTOR_ENDPOINT --config wrangler.jsonc
npx wrangler secret put AI_EXTRACTOR_API_KEY --config wrangler.jsonc
```

### 3. Dry-run & Deploy

```bash
cd workers/radar-cron
npx wrangler deploy --dry-run --config wrangler.jsonc --outdir dist
npx wrangler deploy --config wrangler.jsonc
```

### 4. Post-deploy verification

```bash
# Health check
curl -fsS https://appsearchly-cron.<YOUR_SUBDOMAIN>.workers.dev/health

# Optional manual smoke run for the radar job (uses your ADMIN_API_TOKEN)
curl -fsS -X POST https://appsearchly-cron.<YOUR_SUBDOMAIN>.workers.dev/trigger \
  -H "Authorization: Bearer $ADMIN_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"job":"radar"}'

# Tail live logs during the next scheduled 02:00 UTC window
npx wrangler tail appsearchly-cron
```

Confirm:
1. Feishu receives the daily radar digest after `0 2 * * *` UTC.
2. New rows land in `radar_snapshots` and `radar_reports` in Postgres.
3. Only **after** both checks pass, remove/pause `triggers.crons` on the legacy `appsearchly` Worker.

## Rollback

If `appsearchly-cron` fails after cutover:

1. Re-enable `triggers.crons` on the legacy `appsearchly` Worker (or roll back the Worker version via Cloudflare Dashboard → Workers & Pages → `appsearchly` → Deployments → Rollback).
2. Remove or pause cron triggers on `appsearchly-cron` to prevent duplicate Feishu digests while investigating:
   ```bash
   npx wrangler deployments list --name appsearchly-cron
   npx wrangler rollback --name appsearchly-cron
   ```
3. Inspect failure logs with `npx wrangler tail appsearchly-cron` (structured JSON events: `cron.started`, `cron.completed`, `cron.failed`, `cron.unknown_schedule`, `manual_trigger.rejected`).
