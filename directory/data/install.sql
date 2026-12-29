-- AppSearchly Directory schema (Supabase / Postgres)
-- Adapted from chatmcp/mcpso (navfast, Apache-2.0 License): users, projects, categories
-- Extended with review workflow, slug routing, and future monetization columns.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    uuid UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    nickname VARCHAR(255),
    avatar_url TEXT,
    locale VARCHAR(50),
    signin_type VARCHAR(50),
    signin_ip VARCHAR(255),
    signin_provider VARCHAR(50) NOT NULL DEFAULT 'email',
    signin_openid VARCHAR(255),
    UNIQUE (email, signin_provider)
);

CREATE TABLE IF NOT EXISTS categories (
    id SERIAL PRIMARY KEY,
    slug VARCHAR(120) UNIQUE NOT NULL,
    name VARCHAR(255) UNIQUE NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    icon VARCHAR(32),
    subcategories TEXT[] NOT NULL DEFAULT '{}',
    sort INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(50) NOT NULL DEFAULT 'published'
        CHECK (status IN ('published', 'hidden')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS projects (
    id SERIAL PRIMARY KEY,
    uuid UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
    slug VARCHAR(160) UNIQUE NOT NULL,
    name VARCHAR(255) UNIQUE NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    content TEXT,
    summary TEXT,
    avatar_url TEXT,
    img_url TEXT,
    icon VARCHAR(32),
    author_name VARCHAR(255),
    author_avatar_url TEXT,
    tags TEXT NOT NULL DEFAULT '',
    category VARCHAR(100) NOT NULL,
    subcategory VARCHAR(100),
    url TEXT NOT NULL,
    affiliate_url TEXT,
    target VARCHAR(50) NOT NULL DEFAULT '_blank',
    status VARCHAR(50) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'published', 'rejected')),
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    sort INTEGER NOT NULL DEFAULT 0,
    plan_tier VARCHAR(32) NOT NULL DEFAULT 'free'
        CHECK (plan_tier IN ('free', 'featured', 'sponsored')),
    paid_until TIMESTAMPTZ,
    submitted_email VARCHAR(255),
    reject_reason TEXT,
    reviewed_at TIMESTAMPTZ,
    pricing_model VARCHAR(50),
    rating NUMERIC(3, 2),
    review_count INTEGER NOT NULL DEFAULT 0,
    monthly_visits BIGINT NOT NULL DEFAULT 0,
    growth BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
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
