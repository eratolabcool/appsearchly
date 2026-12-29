# AppSearchly Directory (`directory/`)

A standalone Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS directory app for **`appsearchly.com`**, deployed on **Cloudflare Workers via OpenNext (`@opennextjs/cloudflare`)**, backed by **Cloudflare D1** (SQLite) and **Cloudflare R2** (media uploads).

The directory UX and base schema are modeled after [`chatmcp/mcpso`](https://github.com/chatmcp/mcpso) (`navfast`, Apache-2.0).

This app lives strictly inside `directory/` so the existing root SvelteKit site and standalone `appsearchly-cron` Worker (`workers/radar-cron/`) remain untouched until cutover is approved.

## Features

- **Public Directory Pages (with clean empty states for fresh D1 launch)**:
  - `/` — Hero, search bar, featured strip (`is_featured`), category filter pills, responsive card grid, pagination, and a polished empty state with `/submit` CTA when `0` tools are published.
  - `/tools/[slug]` — SEO detail page with overview, category/tags, outbound CTA via `/go/[slug]` (`rel="nofollow sponsored noopener noreferrer"` for paid/affiliate items, `rel="noopener noreferrer"` otherwise), related tools, canonical URL, and safely escaped JSON-LD (`SoftwareApplication` + `BreadcrumbList`).
  - `/categories`, `/category/[slug]`, `/trending`, `/search` — All handle fresh empty launch state cleanly.
  - `/radar` — Bridge page preserving the `/radar` route (legacy Worker / `appsearchly-cron` continues serving live `/radar*` data).
  - `/sitemap.xml` & `/robots.txt` — Dynamic XML sitemap emitting static routes, published categories, and published tools under `https://appsearchly.com`.
- **Legacy 301 Redirects** (`next.config.mjs`):
  - `/tool/:slug` → `/tools/:slug` (HTTP `301`)
  - `/app/:slug` → `/tools/:slug` (HTTP `301`)
- **Hardened Outbound Redirect (`/go/[slug]`)**:
  - Uses `affiliate_url` when valid, else `url`.
  - Strictly allows `http:` and `https:` only — blocks `javascript:`, `data:`, `vbscript:`, `file:`, protocol-relative `//...`, backslashes, control chars, and embedded credentials.
- **Submission Flow (`/submit` + `POST /api/submit`)**:
  - Name, URL, Title/Tagline, Description, Category, Tags, Contact Email, plus **upload to R2 OR paste external `https://` URL** for logo and screenshot.
  - Plan tier preview: `Free` selectable; `Featured` and `Sponsored` labeled *"Coming Soon — paid plans activate after DR target"* (server always forces `free`).
  - Server-side validation, slug normalization, duplicate slug/URL detection (`409` including D1 `UNIQUE` and Postgres `23505` races), honeypot spam trap, and per-IP rate limiting.
  - Stores submissions with `status = 'pending'`.
- **R2 Media Upload & Serving**:
  - `POST /api/upload` — Accepts `multipart/form-data` with field `file`. Allowlists `image/png`, `image/jpeg`, `image/webp` ONLY (**SVG strictly rejected**), verifies magic bytes match declared MIME, enforces `2 MB` max size, per-IP rate limit, and honeypot trap. Stores under `submissions/<yyyy-mm>/<uuid>.<ext>`.
  - `GET /api/media/[...key]` — Strict traversal rejection (blocks `..`, encoded slashes, backslashes, null bytes, non-matching keys), `X-Content-Type-Options: nosniff`, `Cache-Control: public, max-age=31536000, immutable`, `404` when missing, `503` if `MEDIA_BUCKET` binding is unset.
- **Fail-Closed Admin Queue (`/admin` + `/api/admin/submissions`)**:
  - Protected by `ADMIN_TOKEN` using constant-time SHA-256 comparison (`timingSafeEqual`).
  - Returns `503` if `ADMIN_TOKEN` is unset/blank and `401` if missing/wrong — no default password or fallback token.
  - `AdminQueue.tsx` validates `item.url` via `validateSafeHttpUrl` before rendering `<a href=...>` (unsafe URLs are blocked).
  - Filter by `pending`, `published`, `rejected`, or `all`; approve, reject (with `reject_reason`), toggle `is_featured`, change `plan_tier`, update `sort`.

## Local Setup

```bash
cd directory
npm install
cp .env.example .env.local
# Edit .env.local and set a strong ADMIN_TOKEN (e.g. openssl rand -hex 32)
npm run dev
```

Open `http://localhost:3000`.

### Environment Variables & Bindings

See [`.env.example`](./.env.example) and [`wrangler.example.jsonc`](./wrangler.example.jsonc):

| Name | Type | Description |
| :--- | :--- | :--- |
| `DB` | D1 binding | Cloudflare D1 database (production default storage backend). |
| `MEDIA_BUCKET` | R2 binding | Cloudflare R2 bucket for uploaded logos & screenshots. |
| `NEXT_PUBLIC_WEB_URL` | Var | Canonical origin (default `https://appsearchly.com`). |
| `DIRECTORY_STORAGE_MODE` | Var | `d1`, `local-seed`, or optional `supabase`. In `NODE_ENV=production`, fails closed if unconfigured. |
| `NEXT_PUBLIC_R2_PUBLIC_URL` | Var (optional) | Public custom-domain base URL for R2 media. When unset, images serve via `/api/media/[...key]`. |
| `DIRECTORY_LOCAL_DATA_PATH` | Var (optional) | Override path for local-seed JSON file (default `.local-data/directory-store.json`, gitignored). |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Var/Secret (optional) | Only needed if opting into Postgres/Supabase mode. |
| `ADMIN_TOKEN` | Secret | Required token for `/admin` and `/api/admin/submissions`. Fail-closed when unset. |

## Storage Modes

### 1. Cloudflare D1 Mode (`DIRECTORY_STORAGE_MODE=d1`, production default)
- Production starts **completely clean**: schema + **8 categories ONLY**, **0 legacy projects**.
- Schema: [`data/d1-schema.sql`](./data/d1-schema.sql)
- Clean categories seed: [`data/d1-categories-seed.sql`](./data/d1-categories-seed.sql)
- Regenerate seed: `npm run d1:seed:generate`
- Optional legacy test seed (decodes HTML entities like `&#x27;` and reports 27 `toolify.ai` URLs without inventing replacements — **do NOT apply to production**):
  ```bash
  node scripts/generate-d1-seed.mjs --include-legacy-apps
  ```

### 2. Local Seed Mode (`DIRECTORY_STORAGE_MODE=local-seed`)
- Reads **read-only** from repository root `../data/apps.json` (94 tools) and `../data/categories.json` (8 categories).
- **Never modifies** root `data/*.json`.
- Persists runtime submissions and admin overrides in `.local-data/directory-store.json` (gitignored).

### 3. Optional Supabase / Postgres Mode (`DIRECTORY_STORAGE_MODE=supabase`)
- Apply [`data/install.sql`](./data/install.sql), configure `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, and set `DIRECTORY_STORAGE_MODE=supabase`.

## Cloudflare Workers (OpenNext) Setup

1. Copy [`wrangler.example.jsonc`](./wrangler.example.jsonc) to `wrangler.jsonc` (gitignored — never commit real IDs).
2. Create D1 database and R2 bucket, fill in `database_id` and `bucket_name`, and apply schema + clean categories seed.
3. Build & preview locally:
   ```bash
   npm run cf:build
   npm run cf:preview
   ```
4. Keep the standalone Cron Worker (`workers/radar-cron/`, `appsearchly-cron`) running separately for scheduled jobs and `/radar*` — see [`docs/RADAR_DECOUPLING.md`](./docs/RADAR_DECOUPLING.md) and [`../docs/LAUNCH_CHECKLIST.md`](../docs/LAUNCH_CHECKLIST.md).

## Verification Commands

```bash
npm run typecheck         # tsc --noEmit
npm run lint              # eslint . --max-warnings=0
npm test                  # node --import tsx --test tests/*.test.ts
npm run build             # next build
npm run cf:build          # opennextjs-cloudflare build
npm run d1:seed:generate  # regenerate clean data/d1-categories-seed.sql
```

## Attribution & License

The directory layout patterns, base table schema (`users`, `projects`, `categories`), and Next.js 15 directory architecture in `directory/` are inspired by and adapted from:

- **Repository**: [`chatmcp/mcpso`](https://github.com/chatmcp/mcpso) (`navfast` v0.1.0)
- **License**: Apache License 2.0 (`http://www.apache.org/licenses/LICENSE-2.0`)

No `mcp.so` branding, credentials, or external links were copied into the AppSearchly application UI.
