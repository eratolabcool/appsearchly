import type {
  AdminUpdatePayload,
  Category,
  DirectoryStats,
  PaginatedResult,
  PlanTier,
  Project,
  ProjectStatus,
  PublicProject,
  SubmissionPayload,
} from '../types';
import { normalizeComparableUrl, normalizeSlug, parseTags, toPublicProject } from '../validation';
import type {
  AdminUpdateResult,
  CreateSubmissionResult,
  DirectoryRepository,
  ListPublishedOptions,
  SearchOptions,
} from './interface';

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run<T = Record<string, unknown>>(): Promise<{
    success?: boolean;
    meta?: { changes?: number; last_row_id?: number };
    results?: T[];
  }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

interface D1ProjectRow {
  id: number | string;
  uuid: string;
  slug: string;
  name: string;
  title: string;
  description: string | null;
  content: string | null;
  summary: string | null;
  avatar_url: string | null;
  img_url: string | null;
  logo_key: string | null;
  screenshot_key: string | null;
  icon: string | null;
  author_name: string | null;
  author_avatar_url: string | null;
  tags: string | null;
  category: string;
  subcategory: string | null;
  url: string;
  affiliate_url: string | null;
  target: string | null;
  status: string;
  is_featured: number | boolean;
  sort: number | null;
  plan_tier: string | null;
  paid_until: string | null;
  submitted_email: string | null;
  reject_reason: string | null;
  reviewed_at: string | null;
  pricing_model: string | null;
  rating: number | null;
  review_count: number | null;
  monthly_visits: number | null;
  growth: number | null;
  created_at: string;
  updated_at: string;
}

interface D1CategoryRow {
  slug: string;
  name: string;
  title: string;
  description: string | null;
  icon: string | null;
  subcategories: string | null;
  sort: number | null;
}

function parseSubcategories(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
    }
  } catch {
    // Fall back to empty array on malformed JSON
  }
  return [];
}

function mapRow(row: D1ProjectRow): Project {
  const status: ProjectStatus =
    row.status === 'published' || row.status === 'rejected' ? row.status : 'pending';
  const planTier: PlanTier =
    row.plan_tier === 'featured' || row.plan_tier === 'sponsored' ? row.plan_tier : 'free';

  return {
    id: String(row.id),
    uuid: row.uuid,
    slug: row.slug,
    name: row.name,
    title: row.title,
    description: row.description ?? '',
    content: row.content ?? null,
    summary: row.summary ?? null,
    avatar_url: row.avatar_url ?? null,
    img_url: row.img_url ?? null,
    logo_key: row.logo_key ?? null,
    screenshot_key: row.screenshot_key ?? null,
    icon: row.icon ?? null,
    author_name: row.author_name ?? null,
    author_avatar_url: row.author_avatar_url ?? null,
    tags: parseTags(row.tags),
    category: row.category,
    subcategory: row.subcategory ?? null,
    url: row.url,
    affiliate_url: row.affiliate_url ?? null,
    target: row.target || '_blank',
    status,
    is_featured: Boolean(row.is_featured),
    sort: Number(row.sort ?? 0),
    plan_tier: planTier,
    paid_until: row.paid_until ?? null,
    submitted_email: row.submitted_email ?? null,
    reject_reason: row.reject_reason ?? null,
    reviewed_at: row.reviewed_at ?? null,
    pricing_model: row.pricing_model ?? null,
    rating: row.rating !== null && row.rating !== undefined ? Number(row.rating) : null,
    review_count: Number(row.review_count ?? 0),
    monthly_visits: Number(row.monthly_visits ?? 0),
    growth: Number(row.growth ?? 0),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function isUniqueConstraintError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err ?? '');
  return /UNIQUE constraint failed/i.test(message);
}

function paginateMeta(total: number, page: number, pageSize: number) {
  const safePageSize = Math.max(1, Math.min(100, Math.floor(pageSize)));
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.max(1, Math.min(totalPages, Math.floor(page)));
  return { safePage, safePageSize, totalPages };
}

export function createD1Repository(db: D1DatabaseLike): DirectoryRepository {
  async function resolveCategoryName(rawCategory: string): Promise<string> {
    const trimmed = rawCategory.trim();
    const byName = await db
      .prepare('SELECT name FROM categories WHERE lower(name) = lower(?) OR slug = ? LIMIT 1')
      .bind(trimmed, trimmed.toLowerCase())
      .first<{ name: string }>();
    return byName?.name ?? trimmed;
  }

  return {
    mode: 'd1',

    async listCategories(): Promise<Category[]> {
      const [catsRes, countsRes] = await Promise.all([
        db
          .prepare(
            `SELECT slug, name, title, description, icon, subcategories, sort
             FROM categories
             WHERE status = ?
             ORDER BY sort DESC, name ASC`
          )
          .bind('published')
          .all<D1CategoryRow>(),
        db
          .prepare(
            `SELECT category, COUNT(*) AS cnt
             FROM projects
             WHERE status = ?
             GROUP BY category`
          )
          .bind('published')
          .all<{ category: string; cnt: number }>(),
      ]);

      const counts = new Map<string, number>();
      for (const row of countsRes.results ?? []) {
        counts.set(row.category, Number(row.cnt ?? 0));
      }

      return (catsRes.results ?? []).map((c) => ({
        slug: c.slug || normalizeSlug(c.name),
        name: c.name,
        title: c.title || c.name,
        description: c.description || '',
        icon: c.icon || '✨',
        subcategories: parseSubcategories(c.subcategories),
        sort: Number(c.sort ?? 0),
        project_count: counts.get(c.name) ?? 0,
      }));
    },

    async getCategoryBySlug(slug: string): Promise<Category | null> {
      const cats = await this.listCategories();
      return cats.find((c) => c.slug === slug) ?? null;
    },

    async listPublishedProjects(
      options: ListPublishedOptions = {}
    ): Promise<PaginatedResult<PublicProject>> {
      const safePageSize = Math.max(1, Math.min(100, Math.floor(options.pageSize ?? 24)));
      const requestedPage = Math.max(1, Math.floor(options.page ?? 1));

      const whereClauses: string[] = ['status = ?'];
      const bindings: unknown[] = ['published'];

      if (options.category) {
        const categoryName = await resolveCategoryName(options.category);
        whereClauses.push('lower(category) = lower(?)');
        bindings.push(categoryName);
      }

      if (options.featuredOnly) {
        whereClauses.push('is_featured = ?');
        bindings.push(1);
      }

      const whereSql = whereClauses.join(' AND ');
      const countRow = await db
        .prepare(`SELECT COUNT(*) AS cnt FROM projects WHERE ${whereSql}`)
        .bind(...bindings)
        .first<{ cnt: number }>();

      const total = Number(countRow?.cnt ?? 0);
      const meta = paginateMeta(total, requestedPage, safePageSize);
      const offset = (meta.safePage - 1) * meta.safePageSize;

      const rowsRes = await db
        .prepare(
          `SELECT * FROM projects
           WHERE ${whereSql}
           ORDER BY is_featured DESC, sort DESC, monthly_visits DESC, created_at DESC
           LIMIT ? OFFSET ?`
        )
        .bind(...bindings, meta.safePageSize, offset)
        .all<D1ProjectRow>();

      return {
        items: (rowsRes.results ?? []).map(mapRow).map(toPublicProject),
        total,
        page: meta.safePage,
        pageSize: meta.safePageSize,
        totalPages: meta.totalPages,
      };
    },

    async getFeaturedProjects(limit = 8): Promise<PublicProject[]> {
      const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
      const rowsRes = await db
        .prepare(
          `SELECT * FROM projects
           WHERE status = ? AND is_featured = ?
           ORDER BY sort DESC, monthly_visits DESC, created_at DESC
           LIMIT ?`
        )
        .bind('published', 1, safeLimit)
        .all<D1ProjectRow>();

      return (rowsRes.results ?? []).map(mapRow).map(toPublicProject);
    },

    async getTrendingProjects(limit = 30): Promise<PublicProject[]> {
      const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
      const rowsRes = await db
        .prepare(
          `SELECT * FROM projects
           WHERE status = ?
           ORDER BY monthly_visits DESC, growth DESC, created_at DESC
           LIMIT ?`
        )
        .bind('published', safeLimit)
        .all<D1ProjectRow>();

      return (rowsRes.results ?? []).map(mapRow).map(toPublicProject);
    },

    async searchPublishedProjects(options: SearchOptions): Promise<PaginatedResult<PublicProject>> {
      const safePageSize = Math.max(1, Math.min(100, Math.floor(options.pageSize ?? 24)));
      const requestedPage = Math.max(1, Math.floor(options.page ?? 1));
      const trimmedQuery = options.query.trim().toLowerCase();

      const whereClauses: string[] = ['status = ?'];
      const bindings: unknown[] = ['published'];

      if (options.category) {
        const categoryName = await resolveCategoryName(options.category);
        whereClauses.push('lower(category) = lower(?)');
        bindings.push(categoryName);
      }

      if (trimmedQuery.length > 0) {
        const likePattern = `%${escapeLike(trimmedQuery)}%`;
        whereClauses.push(
          `(lower(name) LIKE ? ESCAPE '\\' OR lower(title) LIKE ? ESCAPE '\\' OR lower(description) LIKE ? ESCAPE '\\' OR lower(tags) LIKE ? ESCAPE '\\' OR lower(category) LIKE ? ESCAPE '\\')`
        );
        bindings.push(likePattern, likePattern, likePattern, likePattern, likePattern);
      }

      const whereSql = whereClauses.join(' AND ');
      const countRow = await db
        .prepare(`SELECT COUNT(*) AS cnt FROM projects WHERE ${whereSql}`)
        .bind(...bindings)
        .first<{ cnt: number }>();

      const total = Number(countRow?.cnt ?? 0);
      const meta = paginateMeta(total, requestedPage, safePageSize);
      const offset = (meta.safePage - 1) * meta.safePageSize;

      const rowsRes = await db
        .prepare(
          `SELECT * FROM projects
           WHERE ${whereSql}
           ORDER BY is_featured DESC, sort DESC, monthly_visits DESC, created_at DESC
           LIMIT ? OFFSET ?`
        )
        .bind(...bindings, meta.safePageSize, offset)
        .all<D1ProjectRow>();

      return {
        items: (rowsRes.results ?? []).map(mapRow).map(toPublicProject),
        total,
        page: meta.safePage,
        pageSize: meta.safePageSize,
        totalPages: meta.totalPages,
      };
    },

    async getPublishedProjectBySlug(slug: string): Promise<PublicProject | null> {
      const row = await db
        .prepare('SELECT * FROM projects WHERE slug = ? AND status = ? LIMIT 1')
        .bind(slug, 'published')
        .first<D1ProjectRow>();
      return row ? toPublicProject(mapRow(row)) : null;
    },

    async getRelatedProjects(project: PublicProject, limit = 6): Promise<PublicProject[]> {
      const safeLimit = Math.max(1, Math.min(24, Math.floor(limit)));
      const rowsRes = await db
        .prepare(
          `SELECT * FROM projects
           WHERE status = ? AND category = ? AND slug != ?
           ORDER BY is_featured DESC, sort DESC, monthly_visits DESC
           LIMIT ?`
        )
        .bind('published', project.category, project.slug, safeLimit)
        .all<D1ProjectRow>();

      return (rowsRes.results ?? []).map(mapRow).map(toPublicProject);
    },

    async listAllPublishedForSitemap(): Promise<Array<{ slug: string; updated_at: string }>> {
      const rowsRes = await db
        .prepare(
          `SELECT slug, updated_at FROM projects
           WHERE status = ?
           ORDER BY updated_at DESC`
        )
        .bind('published')
        .all<{ slug: string; updated_at: string }>();

      return (rowsRes.results ?? []).map((row) => ({
        slug: row.slug,
        updated_at: row.updated_at,
      }));
    },

    async listAllProjectsForAdmin(status: ProjectStatus | 'all' = 'all'): Promise<Project[]> {
      if (status === 'all') {
        const rowsRes = await db
          .prepare(
            `SELECT * FROM projects
             ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC
             LIMIT 500`
          )
          .all<D1ProjectRow>();
        return (rowsRes.results ?? []).map(mapRow);
      }

      const rowsRes = await db
        .prepare(
          `SELECT * FROM projects
           WHERE status = ?
           ORDER BY created_at DESC
           LIMIT 500`
        )
        .bind(status)
        .all<D1ProjectRow>();
      return (rowsRes.results ?? []).map(mapRow);
    },

    async createPendingSubmission(
      payload: SubmissionPayload,
      slug: string
    ): Promise<CreateSubmissionResult> {
      const slugMatch = await db
        .prepare('SELECT slug FROM projects WHERE slug = ? LIMIT 1')
        .bind(slug)
        .first<{ slug: string }>();

      if (slugMatch) {
        return {
          ok: false,
          reason: 'duplicate_slug',
          existingSlug: slugMatch.slug,
          error: `A listing with slug "${slug}" already exists.`,
        };
      }

      const nameMatch = await db
        .prepare('SELECT slug FROM projects WHERE name = ? LIMIT 1')
        .bind(payload.name)
        .first<{ slug: string }>();

      if (nameMatch) {
        return {
          ok: false,
          reason: 'duplicate_slug',
          existingSlug: nameMatch.slug,
          error: `A listing named "${payload.name}" already exists.`,
        };
      }

      const comparable = normalizeComparableUrl(payload.url);
      const hostname = new URL(payload.url).hostname.toLowerCase().replace(/^www\./, '');
      const urlCandidates = await db
        .prepare(`SELECT slug, url FROM projects WHERE lower(url) LIKE ? ESCAPE '\\' LIMIT 100`)
        .bind(`%${escapeLike(hostname)}%`)
        .all<{ slug: string; url: string }>();

      const dupUrl = (urlCandidates.results ?? []).find(
        (row) => normalizeComparableUrl(row.url) === comparable
      );
      if (dupUrl) {
        return {
          ok: false,
          reason: 'duplicate_url',
          existingSlug: dupUrl.slug,
          error: 'This URL has already been submitted to AppSearchly.',
        };
      }

      const now = new Date().toISOString();
      const uuid = crypto.randomUUID();

      try {
        await db
          .prepare(
            `INSERT INTO projects (
               uuid, slug, name, title, description, avatar_url, img_url,
               logo_key, screenshot_key, icon, author_name, author_avatar_url,
               tags, category, url, target, status, is_featured, sort,
               plan_tier, submitted_email, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            uuid,
            slug,
            payload.name,
            payload.title,
            payload.description,
            payload.avatar_url,
            payload.img_url,
            payload.logo_key ?? null,
            payload.screenshot_key ?? null,
            '🚀',
            payload.name,
            payload.avatar_url,
            payload.tags.join(','),
            payload.category,
            payload.url,
            '_blank',
            'pending',
            0,
            0,
            'free',
            payload.submitted_email,
            now,
            now
          )
          .run();
      } catch (err) {
        if (isUniqueConstraintError(err)) {
          return {
            ok: false,
            reason: 'duplicate_slug',
            existingSlug: slug,
            error: `A listing with slug "${slug}" or name "${payload.name}" already exists.`,
          };
        }
        throw err;
      }

      const created = await db
        .prepare('SELECT * FROM projects WHERE uuid = ? LIMIT 1')
        .bind(uuid)
        .first<D1ProjectRow>();

      if (!created) {
        throw new Error('Failed to load newly created pending submission from D1.');
      }

      return { ok: true, project: mapRow(created) };
    },

    async updateProjectAdmin(patch: AdminUpdatePayload): Promise<AdminUpdateResult> {
      const now = new Date().toISOString();
      const sets: string[] = ['updated_at = ?'];
      const bindings: unknown[] = [now];

      if (patch.status !== undefined) {
        sets.push('status = ?', 'reviewed_at = ?');
        bindings.push(patch.status, now);
        if (patch.status === 'published') {
          sets.push('reject_reason = ?');
          bindings.push(null);
        }
      }
      if (patch.reject_reason !== undefined) {
        sets.push('reject_reason = ?');
        bindings.push(patch.reject_reason);
      }
      if (patch.is_featured !== undefined) {
        sets.push('is_featured = ?');
        bindings.push(patch.is_featured ? 1 : 0);
      }
      if (patch.plan_tier !== undefined) {
        sets.push('plan_tier = ?');
        bindings.push(patch.plan_tier);
      }
      if (patch.sort !== undefined && Number.isFinite(patch.sort)) {
        sets.push('sort = ?');
        bindings.push(Math.floor(patch.sort));
      }

      const isNumericId = /^\d+$/.test(patch.id);
      const whereClause = isNumericId ? 'id = ?' : 'slug = ?';
      const whereValue = isNumericId ? Number(patch.id) : patch.id;

      await db
        .prepare(`UPDATE projects SET ${sets.join(', ')} WHERE ${whereClause}`)
        .bind(...bindings, whereValue)
        .run();

      const updated = await db
        .prepare(`SELECT * FROM projects WHERE ${whereClause} LIMIT 1`)
        .bind(whereValue)
        .first<D1ProjectRow>();

      if (!updated) {
        return {
          ok: false,
          reason: 'not_found',
          error: `Listing "${patch.id}" was not found.`,
        };
      }

      return { ok: true, project: mapRow(updated) };
    },

    async getStats(): Promise<DirectoryStats> {
      const [publishedRow, featuredRow, categoryRow] = await Promise.all([
        db
          .prepare('SELECT COUNT(*) AS cnt FROM projects WHERE status = ?')
          .bind('published')
          .first<{ cnt: number }>(),
        db
          .prepare('SELECT COUNT(*) AS cnt FROM projects WHERE status = ? AND is_featured = ?')
          .bind('published', 1)
          .first<{ cnt: number }>(),
        db
          .prepare('SELECT COUNT(*) AS cnt FROM categories WHERE status = ?')
          .bind('published')
          .first<{ cnt: number }>(),
      ]);

      return {
        publishedCount: Number(publishedRow?.cnt ?? 0),
        featuredCount: Number(featuredRow?.cnt ?? 0),
        categoryCount: Number(categoryRow?.cnt ?? 0),
      };
    },
  };
}
