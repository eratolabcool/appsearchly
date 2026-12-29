# AppSearchly Directory (`directory/`)

A standalone Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS directory app for **`appsearchly.com`**, modeled after the clean directory UX and schema patterns of [`chatmcp/mcpso`](https://github.com/chatmcp/mcpso) (`navfast`, Apache-2.0).

This app lives strictly inside `directory/` so the existing root SvelteKit site and Cloudflare Worker Feishu radar cron remain 100% untouched until cutover is approved.

## Features

- **Public Directory Pages**:
  - `/` — Hero, search bar, featured strip (`is_featured`), category filter pills, responsive card grid, and pagination.
  - `/tools/[slug]` — SEO detail page with overview, category/tags, outbound CTA via `/go/[slug]` (`rel="nofollow sponsored noopener noreferrer"` for paid/affiliate items, `rel="noopener noreferrer"` otherwise), related tools, canonical URL, and safely escaped JSON-LD (`SoftwareApplication` + `BreadcrumbList`).
  - `/categories`, `/category/[slug]`, `/trending`, `/search`.
  - `/radar` — Bridge page preserving the `/radar` route without spoofing remote `radar_snapshots` data.
  - `/sitemap.xml` & `/robots.txt` — Dynamic XML sitemap listing published tools & categories under `https://appsearchly.com`.
- **Legacy 301 Redirects** (`next.config.mjs`):
  - `/tool/:slug` → `/tools/:slug` (HTTP `301`)
  - `/app/:slug` → `/tools/:slug` (HTTP `301`)
- **Hardened Outbound Redirect (`/go/[slug]`)**:
  - Uses `affiliate_url` when valid, else `url`.
  - Strictly allows `http:` and `https:` only — blocks `javascript:`, `data:`, `vbscript:`, `file:`, protocol-relative `//...`, backslashes, control chars, and embedded credentials.
- **Submission Flow (`/submit` + `POST /api/submit`)**:
  - Name, URL, Title/Tagline, Description, Category, Tags, Contact Email, optional Logo & Screenshot URLs.
  - Plan tier preview: `Free` selectable; `Featured` and `Sponsored` labeled *"Coming Soon — paid plans activate after DR target"* (no payment integration; server always forces `free`).
  - Server-side validation, slug normalization, duplicate slug/URL detection, honeypot spam trap, and per-IP rate limiting.
  - Stores submissions with `status = 'pending'`.
- **Fail-Closed Admin Queue (`/admin` + `/api/admin/submissions`)**:
  - Protected by `ADMIN_TOKEN` using constant-time SHA-256 comparison (`timingSafeEqual`).
  - Returns `503` if `ADMIN_TOKEN` is unset/blank and `401` if missing/wrong — no default password or fallback token.
  - Filter by `pending`, `published`, `rejected`, or `all`.
  - Approve (`published`), Reject (with `reject_reason`), Toggle `is_featured`, Change `plan_tier`, Update `sort`.

## Local Setup

```bash
cd directory
npm install
cp .env.example .env.local
# Edit .env.local and set a strong ADMIN_TOKEN (e.g. openssl rand -hex 32)
npm run dev
```

Open `http://localhost:3000`.

### Environment Variables

See [`.env.example`](./.env.example):

| Variable | Description |
| :--- | :--- |
| `NEXT_PUBLIC_WEB_URL` | Canonical origin (default `https://appsearchly.com`). |
| `DIRECTORY_STORAGE_MODE` | `local-seed` or `supabase`. In `NODE_ENV=production`, fails closed if neither Supabase keys nor explicit `local-seed` is set. |
| `DIRECTORY_LOCAL_DATA_PATH` | Optional override for runtime local-seed JSON file (defaults to `.local-data/directory-store.json`, gitignored). |
| `SUPABASE_URL` | Supabase project URL for Postgres mode. |
| `SUPABASE_ANON_KEY` | Supabase anon key (fallback when service role key is unset). |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase service role key (preferred for admin mutations). |
| `ADMIN_TOKEN` | Required token for `/admin` and `/api/admin/submissions`. Fail-closed when unset. |

## Storage Modes

### 1. Local Seed Mode (`DIRECTORY_STORAGE_MODE=local-seed`)
- Reads **read-only** from the repository root `../data/apps.json` (94 tools) and `../data/categories.json` (8 categories).
- **Never modifies** root `data/*.json`.
- Persists runtime submissions and admin overrides in `.local-data/directory-store.json` (gitignored).

### 2. Supabase / Postgres Mode
1. Create a Supabase project (or use an existing Postgres database).
2. Run [`data/install.sql`](./data/install.sql) in the SQL editor to create `users`, `categories`, `projects`, and indexes.
3. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (server-only) and omit `DIRECTORY_STORAGE_MODE` (or set `DIRECTORY_STORAGE_MODE=supabase`).

## Verification Commands

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint . --max-warnings=0
npm test            # node --import tsx --test tests/*.test.ts
npm run build       # next build
```

## Cloudflare Pages Deployment Note

This standalone Next.js 15 app can be deployed to Cloudflare Pages using `@cloudflare/next-on-pages` or OpenNext for Cloudflare once cutover is approved. Because Cloudflare Pages cannot run Worker `scheduled` cron triggers, **do not retire the existing Cron Worker** — follow [`docs/RADAR_DECOUPLING.md`](./docs/RADAR_DECOUPLING.md) first.

## Attribution & License

The directory layout patterns, table schema foundation (`users`, `projects`, `categories`), and Next.js 15 + Supabase architecture in `directory/` are inspired by and adapted from:

- **Repository**: [`chatmcp/mcpso`](https://github.com/chatmcp/mcpso) (`navfast` v0.1.0)
- **License**: Apache License 2.0 (`http://www.apache.org/licenses/LICENSE-2.0`)

No `mcp.so` branding, credentials, or external links were copied into the AppSearchly application UI.
