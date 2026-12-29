import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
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
import { normalizeComparableUrl, normalizeSlug, toPublicProject } from '../validation';
import type {
  AdminUpdateResult,
  CreateSubmissionResult,
  DirectoryRepository,
  ListPublishedOptions,
  SearchOptions,
} from './interface';

interface RawSeedApp {
  id?: string;
  appName: string;
  description: string;
  category: string;
  subcategory?: string;
  icon?: string;
  screenshots?: string[];
  developerName?: string;
  developerEmail?: string;
  websiteUrl: string;
  pricingModel?: string;
  rating?: number | null;
  reviewCount?: number | null;
  monthlyVisits?: number | null;
  growth?: number | null;
  tags?: string[];
  status?: string;
  seo?: {
    slug?: string;
    title?: string;
    description?: string;
  };
  submittedAt?: string;
  lastUpdated?: string;
}

interface RawSeedCategory {
  name: string;
  description?: string;
  icon?: string;
  subcategories?: Record<string, { name?: string }>;
}

interface RawCategoriesFile {
  categories?: Record<string, RawSeedCategory>;
}

interface ProjectOverride {
  status?: ProjectStatus;
  reject_reason?: string | null;
  is_featured?: boolean;
  plan_tier?: PlanTier;
  sort?: number;
  reviewed_at?: string | null;
  updated_at?: string;
}

interface LocalOverlayStore {
  version: 1;
  submissions: Project[];
  overrides: Record<string, ProjectOverride>;
}

export interface LocalSeedOptions {
  seedAppsPath?: string;
  seedCategoriesPath?: string;
  storePath?: string;
}

function toIsoDate(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed.toISOString();
}

function findDirectoryRoot(): string {
  const cwd = process.cwd();
  if (existsSync(path.join(cwd, 'data', 'install.sql'))) {
    return cwd;
  }
  const nested = path.join(cwd, 'directory');
  if (existsSync(path.join(nested, 'data', 'install.sql'))) {
    return nested;
  }
  return cwd;
}

function defaultSeedPath(filename: string): string {
  const dirRoot = findDirectoryRoot();
  const parentPath = path.resolve(dirRoot, '..', 'data', filename);
  if (existsSync(parentPath)) return parentPath;
  const directPath = path.resolve(process.cwd(), 'data', filename);
  return directPath;
}

function sortProjects(a: Project, b: Project): number {
  if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
  if (b.sort !== a.sort) return b.sort - a.sort;
  if (b.monthly_visits !== a.monthly_visits) return b.monthly_visits - a.monthly_visits;
  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
}

function makeShortTitle(name: string, description: string): string {
  const firstSentence = description.split(/(?<=[.!?])\s+/)[0]?.trim() ?? '';
  if (firstSentence.length >= 12 && firstSentence.length <= 120) {
    return firstSentence;
  }
  return description.length > 110 ? `${description.slice(0, 107).trim()}...` : description || name;
}

function loadSeedData(appsPath: string, categoriesPath: string): {
  projects: Project[];
  categories: Omit<Category, 'project_count'>[];
} {
  const rawCats = JSON.parse(readFileSync(categoriesPath, 'utf8')) as RawCategoriesFile;
  const catMap = rawCats.categories ?? {};
  const categories = Object.entries(catMap).map(([key, cat], index) => {
    const name = cat.name || key;
    return {
      slug: normalizeSlug(name),
      name,
      title: name,
      description: cat.description || `Curated ${name} tools and apps.`,
      icon: cat.icon || '✨',
      subcategories: Object.keys(cat.subcategories ?? {}),
      sort: 100 - index,
    };
  });

  const rawApps = JSON.parse(readFileSync(appsPath, 'utf8')) as RawSeedApp[];
  const rankedByVisits = [...rawApps]
    .sort((a, b) => (b.monthlyVisits ?? 0) - (a.monthlyVisits ?? 0))
    .slice(0, 8);
  const featuredIds = new Set(rankedByVisits.map((app) => app.id ?? app.appName));

  const fallbackDate = '2025-12-01T00:00:00.000Z';
  const projects: Project[] = rawApps.map((app, index) => {
    const slug = normalizeSlug(app.seo?.slug || app.appName);
    const createdAt = toIsoDate(app.submittedAt, fallbackDate);
    const updatedAt = toIsoDate(app.lastUpdated, createdAt);
    const id = app.id || `seed_${index + 1}`;
    const isFeatured = featuredIds.has(app.id ?? app.appName);
    const visits = typeof app.monthlyVisits === 'number' && Number.isFinite(app.monthlyVisits) ? app.monthlyVisits : 0;
    const growth = typeof app.growth === 'number' && Number.isFinite(app.growth) ? app.growth : 0;
    const rating = typeof app.rating === 'number' && Number.isFinite(app.rating) ? app.rating : null;
    const reviewCount = typeof app.reviewCount === 'number' && Number.isFinite(app.reviewCount) ? app.reviewCount : 0;
    const sortScore = isFeatured ? 100 + Math.round(visits / 100000) : Math.round(visits / 200000);

    return {
      id,
      uuid: id,
      slug,
      name: app.appName,
      title: makeShortTitle(app.appName, app.description || ''),
      description: app.description || '',
      content: null,
      summary: null,
      avatar_url: null,
      img_url: app.screenshots?.[0] ?? null,
      icon: app.icon || '✨',
      author_name: app.developerName || `${app.appName} Team`,
      author_avatar_url: null,
      tags: Array.isArray(app.tags) ? app.tags.filter((t) => typeof t === 'string' && t.trim().length > 0) : [],
      category: app.category || 'Productivity',
      subcategory: app.subcategory || null,
      url: app.websiteUrl,
      affiliate_url: null,
      target: '_blank',
      status: 'published',
      is_featured: isFeatured,
      sort: sortScore,
      plan_tier: 'free',
      paid_until: null,
      submitted_email: app.developerEmail || null,
      reject_reason: null,
      reviewed_at: updatedAt,
      pricing_model: app.pricingModel || 'freemium',
      rating,
      review_count: reviewCount,
      monthly_visits: visits,
      growth,
      created_at: createdAt,
      updated_at: updatedAt,
    };
  });

  return { projects, categories };
}

function emptyOverlay(): LocalOverlayStore {
  return { version: 1, submissions: [], overrides: {} };
}

export function createLocalSeedRepository(options: LocalSeedOptions = {}): DirectoryRepository {
  const dirRoot = findDirectoryRoot();
  const appsPath = options.seedAppsPath || defaultSeedPath('apps.json');
  const categoriesPath = options.seedCategoriesPath || defaultSeedPath('categories.json');
  const storePath =
    options.storePath ||
    process.env.DIRECTORY_LOCAL_DATA_PATH?.trim() ||
    path.join(dirRoot, '.local-data', 'directory-store.json');

  const { projects: seedProjects, categories: seedCategories } = loadSeedData(
    appsPath,
    categoriesPath
  );

  let cachedMtime = -1;
  let cachedOverlay: LocalOverlayStore = emptyOverlay();

  function readOverlay(): LocalOverlayStore {
    if (!existsSync(storePath)) {
      cachedMtime = -1;
      cachedOverlay = emptyOverlay();
      return cachedOverlay;
    }
    try {
      const mtime = statSync(storePath).mtimeMs;
      if (mtime === cachedMtime) {
        return cachedOverlay;
      }
      const parsed = JSON.parse(readFileSync(storePath, 'utf8')) as Partial<LocalOverlayStore>;
      cachedOverlay = {
        version: 1,
        submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
        overrides: parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
      };
      cachedMtime = mtime;
      return cachedOverlay;
    } catch {
      return emptyOverlay();
    }
  }

  function writeOverlay(overlay: LocalOverlayStore): void {
    const dir = path.dirname(storePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${storePath}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmpPath, `${JSON.stringify(overlay, null, 2)}\n`, 'utf8');
    renameSync(tmpPath, storePath);
    try {
      cachedMtime = statSync(storePath).mtimeMs;
    } catch {
      cachedMtime = -1;
    }
    cachedOverlay = overlay;
  }

  function getAllProjects(): Project[] {
    const overlay = readOverlay();
    const combined = [...seedProjects, ...overlay.submissions];
    return combined.map((project) => {
      const override = overlay.overrides[project.id] ?? overlay.overrides[project.slug];
      if (!override) return project;
      return {
        ...project,
        ...(override.status !== undefined ? { status: override.status } : {}),
        ...(override.reject_reason !== undefined ? { reject_reason: override.reject_reason } : {}),
        ...(override.is_featured !== undefined ? { is_featured: override.is_featured } : {}),
        ...(override.plan_tier !== undefined ? { plan_tier: override.plan_tier } : {}),
        ...(override.sort !== undefined ? { sort: override.sort } : {}),
        ...(override.reviewed_at !== undefined ? { reviewed_at: override.reviewed_at } : {}),
        ...(override.updated_at !== undefined ? { updated_at: override.updated_at } : {}),
      };
    });
  }

  function getPublishedProjects(): Project[] {
    return getAllProjects()
      .filter((p) => p.status === 'published')
      .sort(sortProjects);
  }

  function paginate<T>(items: T[], page = 1, pageSize = 24): PaginatedResult<T> {
    const safePageSize = Math.max(1, Math.min(100, Math.floor(pageSize)));
    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / safePageSize));
    const safePage = Math.max(1, Math.min(totalPages, Math.floor(page)));
    const start = (safePage - 1) * safePageSize;
    return {
      items: items.slice(start, start + safePageSize),
      total,
      page: safePage,
      pageSize: safePageSize,
      totalPages,
    };
  }

  return {
    mode: 'local-seed',

    async listCategories(): Promise<Category[]> {
      const published = getPublishedProjects();
      const counts = new Map<string, number>();
      for (const p of published) {
        counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
      }
      return seedCategories.map((cat) => ({
        ...cat,
        project_count: counts.get(cat.name) ?? 0,
      }));
    },

    async getCategoryBySlug(slug: string): Promise<Category | null> {
      const cats = await this.listCategories();
      return cats.find((c) => c.slug === slug) ?? null;
    },

    async listPublishedProjects(options: ListPublishedOptions = {}): Promise<PaginatedResult<PublicProject>> {
      let list = getPublishedProjects();
      if (options.category) {
        const target = options.category.toLowerCase();
        list = list.filter(
          (p) =>
            p.category.toLowerCase() === target ||
            normalizeSlug(p.category) === target
        );
      }
      if (options.featuredOnly) {
        list = list.filter((p) => p.is_featured);
      }
      return paginate(list.map(toPublicProject), options.page ?? 1, options.pageSize ?? 24);
    },

    async getFeaturedProjects(limit = 8): Promise<PublicProject[]> {
      return getPublishedProjects()
        .filter((p) => p.is_featured)
        .slice(0, limit)
        .map(toPublicProject);
    },

    async getTrendingProjects(limit = 30): Promise<PublicProject[]> {
      return getPublishedProjects()
        .sort((a, b) => {
          if (b.monthly_visits !== a.monthly_visits) return b.monthly_visits - a.monthly_visits;
          if (b.growth !== a.growth) return b.growth - a.growth;
          return (b.rating ?? 0) - (a.rating ?? 0);
        })
        .slice(0, limit)
        .map(toPublicProject);
    },

    async searchPublishedProjects(options: SearchOptions): Promise<PaginatedResult<PublicProject>> {
      const q = options.query.trim().toLowerCase();
      let list = getPublishedProjects();

      if (options.category) {
        const target = options.category.toLowerCase();
        list = list.filter(
          (p) =>
            p.category.toLowerCase() === target ||
            normalizeSlug(p.category) === target
        );
      }

      if (q.length > 0) {
        list = list
          .map((project) => {
            const nameMatch = project.name.toLowerCase().includes(q) ? 5 : 0;
            const titleMatch = project.title.toLowerCase().includes(q) ? 3 : 0;
            const tagMatch = project.tags.some((t) => t.toLowerCase().includes(q)) ? 3 : 0;
            const catMatch = project.category.toLowerCase().includes(q) ? 2 : 0;
            const descMatch = project.description.toLowerCase().includes(q) ? 1 : 0;
            const score = nameMatch + titleMatch + tagMatch + catMatch + descMatch;
            return { project, score };
          })
          .filter((entry) => entry.score > 0)
          .sort((a, b) => (b.score !== a.score ? b.score - a.score : sortProjects(a.project, b.project)))
          .map((entry) => entry.project);
      }

      return paginate(list.map(toPublicProject), options.page ?? 1, options.pageSize ?? 24);
    },

    async getPublishedProjectBySlug(slug: string): Promise<PublicProject | null> {
      const found = getPublishedProjects().find((p) => p.slug === slug);
      return found ? toPublicProject(found) : null;
    },

    async getRelatedProjects(project: PublicProject, limit = 6): Promise<PublicProject[]> {
      return getPublishedProjects()
        .filter((p) => p.slug !== project.slug && p.category === project.category)
        .slice(0, limit)
        .map(toPublicProject);
    },

    async listAllPublishedForSitemap(): Promise<Array<{ slug: string; updated_at: string }>> {
      return getPublishedProjects().map((p) => ({
        slug: p.slug,
        updated_at: p.updated_at,
      }));
    },

    async listAllProjectsForAdmin(status: ProjectStatus | 'all' = 'all'): Promise<Project[]> {
      const all = getAllProjects();
      const filtered = status === 'all' ? all : all.filter((p) => p.status === status);
      return filtered.sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (b.status === 'pending' && a.status !== 'pending') return 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
    },

    async createPendingSubmission(
      payload: SubmissionPayload,
      slug: string
    ): Promise<CreateSubmissionResult> {
      const existing = getAllProjects();
      const dupSlug = existing.find((p) => p.slug === slug);
      if (dupSlug) {
        return {
          ok: false,
          reason: 'duplicate_slug',
          existingSlug: dupSlug.slug,
          error: `A listing with slug "${slug}" already exists.`,
        };
      }

      const targetComparable = normalizeComparableUrl(payload.url);
      const dupUrl = existing.find((p) => normalizeComparableUrl(p.url) === targetComparable);
      if (dupUrl) {
        return {
          ok: false,
          reason: 'duplicate_url',
          existingSlug: dupUrl.slug,
          error: 'This URL has already been submitted to AppSearchly.',
        };
      }

      const now = new Date().toISOString();
      const uuid = randomUUID();
      const project: Project = {
        id: `sub_${uuid.slice(0, 12)}`,
        uuid,
        slug,
        name: payload.name,
        title: payload.title,
        description: payload.description,
        content: null,
        summary: null,
        avatar_url: payload.avatar_url,
        img_url: payload.img_url,
        logo_key: payload.logo_key ?? null,
        screenshot_key: payload.screenshot_key ?? null,
        icon: '🚀',
        author_name: payload.name,
        author_avatar_url: payload.avatar_url,
        tags: payload.tags,
        category: payload.category,
        subcategory: null,
        url: payload.url,
        affiliate_url: null,
        target: '_blank',
        status: 'pending',
        is_featured: false,
        sort: 0,
        plan_tier: 'free',
        paid_until: null,
        submitted_email: payload.submitted_email,
        reject_reason: null,
        reviewed_at: null,
        pricing_model: 'freemium',
        rating: null,
        review_count: 0,
        monthly_visits: 0,
        growth: 0,
        created_at: now,
        updated_at: now,
      };

      const overlay = readOverlay();
      overlay.submissions.push(project);
      writeOverlay(overlay);

      return { ok: true, project };
    },

    async updateProjectAdmin(patch: AdminUpdatePayload): Promise<AdminUpdateResult> {
      const all = getAllProjects();
      const existing = all.find((p) => p.id === patch.id || p.slug === patch.id);
      if (!existing) {
        return {
          ok: false,
          reason: 'not_found',
          error: `Listing "${patch.id}" was not found.`,
        };
      }

      const now = new Date().toISOString();
      const overlay = readOverlay();
      const prev = overlay.overrides[existing.id] ?? {};
      const nextOverride: ProjectOverride = {
        ...prev,
        updated_at: now,
      };

      if (patch.status !== undefined) {
        nextOverride.status = patch.status;
        nextOverride.reviewed_at = now;
        if (patch.status === 'published') {
          nextOverride.reject_reason = null;
        }
      }
      if (patch.reject_reason !== undefined) {
        nextOverride.reject_reason = patch.reject_reason;
      }
      if (patch.is_featured !== undefined) {
        nextOverride.is_featured = patch.is_featured;
      }
      if (patch.plan_tier !== undefined) {
        nextOverride.plan_tier = patch.plan_tier;
      }
      if (patch.sort !== undefined && Number.isFinite(patch.sort)) {
        nextOverride.sort = Math.floor(patch.sort);
      }

      overlay.overrides[existing.id] = nextOverride;
      writeOverlay(overlay);

      const updated: Project = {
        ...existing,
        ...nextOverride,
      };
      return { ok: true, project: updated };
    },

    async getStats(): Promise<DirectoryStats> {
      const published = getPublishedProjects();
      return {
        publishedCount: published.length,
        categoryCount: seedCategories.length,
        featuredCount: published.filter((p) => p.is_featured).length,
      };
    },
  };
}
