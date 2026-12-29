-- AppSearchly Directory schema (Cloudflare D1 / SQLite)
-- Adapted from chatmcp/mcpso (navfast, Apache-2.0 License): users, projects, categories
-- Extended with review workflow, slug routing, R2 media keys, and future monetization columns.

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uuid TEXT UNIQUE NOT NULL,
    email TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    nickname TEXT,
    avatar_url TEXT,
    locale TEXT,
    signin_type TEXT,
    signin_ip TEXT,
    signin_provider TEXT NOT NULL DEFAULT 'email',
    signin_openid TEXT,
    UNIQUE (email, signin_provider)
);

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    name TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    icon TEXT,
    subcategories TEXT NOT NULL DEFAULT '[]',
    sort INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'published'
        CHECK (status IN ('published', 'hidden')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uuid TEXT UNIQUE NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    name TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    content TEXT,
    summary TEXT,
    avatar_url TEXT,
    img_url TEXT,
    logo_key TEXT,
    screenshot_key TEXT,
    icon TEXT,
    author_name TEXT,
    author_avatar_url TEXT,
    tags TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL,
    subcategory TEXT,
    url TEXT NOT NULL,
    affiliate_url TEXT,
    target TEXT NOT NULL DEFAULT '_blank',
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'published', 'rejected')),
    is_featured INTEGER NOT NULL DEFAULT 0
        CHECK (is_featured IN (0, 1)),
    sort INTEGER NOT NULL DEFAULT 0,
    plan_tier TEXT NOT NULL DEFAULT 'free'
        CHECK (plan_tier IN ('free', 'featured', 'sponsored')),
    paid_until TEXT,
    submitted_email TEXT,
    reject_reason TEXT,
    reviewed_at TEXT,
    pricing_model TEXT,
    rating REAL,
    review_count INTEGER NOT NULL DEFAULT 0,
    monthly_visits INTEGER NOT NULL DEFAULT 0,
    growth INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Indexes for fast public browsing, search, sitemap, and admin queue queries
CREATE INDEX IF NOT EXISTS idx_projects_category_query
    ON projects (category, status, sort DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_projects_featured_query
    ON projects (is_featured, status, sort DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_projects_status_sort
    ON projects (status, sort DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_projects_plan_tier
    ON projects (plan_tier, status, paid_until);

CREATE INDEX IF NOT EXISTS idx_projects_trending
    ON projects (status, monthly_visits DESC, growth DESC);

CREATE INDEX IF NOT EXISTS idx_projects_url_lower
    ON projects (lower(url));

CREATE INDEX IF NOT EXISTS idx_categories_status_sort
    ON categories (status, sort DESC, name ASC);
