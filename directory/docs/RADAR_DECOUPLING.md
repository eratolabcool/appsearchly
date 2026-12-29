# Radar & Cron Decoupling Runbook (`appsearchly.com`)

This document describes how to safely move the public directory frontend to **Cloudflare Pages** (serving `directory/`) while keeping the existing **Game Opportunity Radar** and scheduled cron pipelines running without interruption.

## 1. Why Decouple?

Cloudflare Pages (whether built via `@cloudflare/next-on-pages` or OpenNext) only handles HTTP `fetch` requests — **Cloudflare Pages projects cannot execute `scheduled` Cron Triggers**.

Today, the root SvelteKit deployment generates `worker-entry.mjs` via `scripts/write-worker-entry.mjs` and attaches three cron triggers in `wrangler.jsonc`:

| Cron (UTC) | Handler | Purpose |
| :--- | :--- | :--- |
| `0 0 * * *` | `runDailyCron({ env })` | Daily directory health checks, alerts, and moderation summary |
| `0 2 * * *` | `runRadarCron(env)` | Multi-source Game Opportunity Radar (Steam, Roblox, itch.io, Cocrea, Playhop) -> `radar_snapshots` (35-day rolling retention) + Feishu daily digest |
| `30 0 * * 1` | `runWeeklyArticleCron({ env })` | Weekly editorial article generation (`AI` binding) |

Moving the web frontend to Cloudflare Pages without keeping a standalone Cron Worker would silently stop all three scheduled jobs and break `radar_snapshots` velocity continuity.

## 2. Target Architecture

```
                         appsearchly.com
                                │
          ┌─────────────────────┴─────────────────────┐
          │                                           │
   Cloudflare Pages                       Cloudflare Worker (Cron-only)
   directory/ (Next.js 15)                appsearchly-cron
   - /, /tools/[slug]                     - Triggers:
   - /categories, /category/[slug]            0 0 * * *  (daily checks)
   - /trending, /search                       0 2 * * *  (radar)
   - /go/[slug], /submit, /admin              30 0 * * 1 (weekly article)
   - /sitemap.xml, /robots.txt            - Optional route: /radar*
          │                               - Bindings:
          ▼                                   HYPERDRIVE (existing Postgres)
   Supabase / Postgres                        AI (for weekly articles)
   (users, projects, categories)          - Secrets:
                                              LARK_WEBHOOK_URL
                                              ADMIN_API_TOKEN
```

## 3. Extracting the Standalone Cron Worker

Do **not** modify `worker-entry.mjs` or `wrangler.jsonc` until cutover is approved. When ready to split:

1. Create a minimal Worker entry (e.g. `cron-worker/src/index.ts`) that re-exports only `scheduled`:
   ```ts
   import { runDailyCron, runWeeklyArticleCron } from '../../src/lib/server/cron';
   import { runRadarCron } from '../../src/lib/server/radar/pipeline';

   export default {
     async fetch() {
       return new Response('appsearchly-cron worker (scheduled jobs only)', { status: 200 });
     },
     scheduled(controller, env, context) {
       context.waitUntil(
         (async () => {
           if (controller.cron === '30 0 * * 1') return runWeeklyArticleCron({ env });
           if (controller.cron === '0 2 * * *') return runRadarCron(env);
           return runDailyCron({ env });
         })()
       );
     },
   };
   ```
2. Preserve all required bindings and secrets on `appsearchly-cron`:
   - `HYPERDRIVE` — **same** Hyperdrive ID pointing to the existing Postgres database so `radar_games`, `radar_snapshots`, `radar_reports`, and `radar_events` retain full 35-day history.
   - `AI` — Workers AI binding required for `runWeeklyArticleCron`.
   - `LARK_WEBHOOK_URL` — Feishu bot webhook secret (never commit to git).
   - `ADMIN_API_TOKEN` — kept for parity if `/api/admin/cron` remains exposed.
   - Vars: `APP_ENV`, `DATA_SOURCE_MODE`, `ARTICLE_MODEL`, `ARTICLE_TOP_N`, `AUTO_APPROVE_MIN_SCORE`, `PENDING_ALERT_THRESHOLD`, `AUTO_APPROVE_MAX_PER_DAY`.
3. Remove `triggers.crons` from the old SvelteKit Worker **only after** `appsearchly-cron` has completed at least one verified `0 2 * * *` run (confirm new rows in `radar_snapshots` and Feishu digest delivered).

## 4. Routing `/radar` During and After Cutover

`directory/src/app/radar/page.tsx` ships as a **clean bridge page** that keeps `/radar` returning HTTP 200 without spoofing live remote data. Choose one of two options during cutover:

- **Option A (Recommended zero-code continuity):** Add a Cloudflare Worker Route on `appsearchly.com/radar*` pointing to the existing SvelteKit/Radar Worker (leaving all other paths on the Pages project serving `directory/`).
- **Option B (Unified Pages app):** Add a read-only API endpoint on the Radar Worker (or connect `directory/` to the existing Postgres database via Hyperdrive/Supabase) to render live `radar_reports` and `radar_games` inside `directory/src/app/radar/page.tsx`.

## 5. Safe Cutover Checklist for `appsearchly.com`

1. Provision Supabase/Postgres tables using `directory/data/install.sql` and import the 94 tools + 8 categories (verify row counts match).
2. Configure Cloudflare Pages env vars for `directory/`:
   - `NEXT_PUBLIC_WEB_URL=https://appsearchly.com`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (secret, server-only)
   - `ADMIN_TOKEN` (secret, `openssl rand -hex 32`)
   - Leave `DIRECTORY_STORAGE_MODE` unset (or set `supabase`).
3. Deploy `directory/` to a **preview** URL first and smoke-check `/`, `/tools/<slug>`, `/tool/<slug>` (301), `/app/<slug>` (301), `/go/<slug>` (302), `/submit`, `/admin`, `/sitemap.xml`, and `/robots.txt`.
4. Stand up `appsearchly-cron` with `HYPERDRIVE`, `AI`, and `LARK_WEBHOOK_URL` and verify one dry-run / scheduled `0 2 * * *` radar execution writes to `radar_snapshots`.
5. Switch `appsearchly.com` DNS/custom domain to the new Pages project while keeping the `/radar*` route mapped to the Radar Worker (Option A).
6. Disable `triggers.crons` on the legacy Worker so jobs do not double-fire.
7. Monitor Feishu daily digests, 404 logs, and Google Search Console crawl stats for 7 days. Keep the legacy Worker deployable for instant rollback.

## 6. Rollback Plan

If any issue arises after DNS switchover:
1. Point `appsearchly.com` back to the legacy SvelteKit Worker route.
2. Re-enable `triggers.crons` on the legacy Worker only if `appsearchly-cron` is paused (never run both sets of crons concurrently to avoid duplicate Feishu alerts and duplicate `radar_reports`).
