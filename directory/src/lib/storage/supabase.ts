import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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

interface DbProjectRow {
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
  is_featured: boolean;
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

interface DbCategoryRow {
  slug: string;
  name: string;
  title: string;
  description: string | null;
  icon: string | null;
  subcategories: string[] | null;
  sort: number | null;
}

function mapRow(row: DbProjectRow): Project {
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
    content: row.content,
    summary: row.summary,
    avatar_url: row.avatar_url,
    img_url: row.img_url,
    icon: row.icon,
    author_name: row.author_name,
    author_avatar_url: row.author_avatar_url,
    tags: parseTags(row.tags),
    category: row.category,
    subcategory: row.subcategory,
    url: row.url,
    affiliate_url: row.affiliate_url,
    target: row.target || '_blank',
    status,
    is_featured: Boolean(row.is_featured),
    sort: Number(row.sort ?? 0),
    plan_tier: planTier,
    paid_until: row.paid_until,
    submitted_email: row.submitted_email,
    reject_reason: row.reject_reason,
    reviewed_at: row.reviewed_at,
    pricing_model: row.pricing_model,
    rating: row.rating !== null ? Number(row.rating) : null,
    review_count: Number(row.review_count ?? 0),
    monthly_visits: Number(row.monthly_visits ?? 0),
    growth: Number(row.growth ?? 0),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function isPostgresUniqueError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === '23505';
}

function sanitizePostgrestLike(input: string): string {
  return input.replace(/[%_,()]/g, ' ').trim();
}

export function createSupabaseRepository(url: string, key: string): DirectoryRepository {
  const supabase: SupabaseClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  function paginateMeta(total: number, page: number, pageSize: number) {
    const safePageSize = Math.max(1, Math.min(100, Math.floor(pageSize)));
    const totalPages = Math.max(1, Math.ceil(total / safePageSize));
    const safePage = Math.max(1, Math.min(totalPages, Math.floor(page)));
    return { safePage, safePageSize, totalPages };
  }

  return {
    mode: 'supabase',

    async listCategories(): Promise<Category[]> {
      const [{ data: cats, error: catErr }, { data: projects }] = await Promise.all([
        supabase
          .from('categories')
          .select('slug,name,title,description,icon,subcategories,sort')
          .eq('status', 'published')
          .order('sort', { ascending: false })
          .order('name', { ascending: true }),
        supabase.from('projects').select('category').eq('status', 'published'),
      ]);

      if (catErr || !cats) return [];
      const counts = new Map<string, number>();
      for (const row of projects ?? []) {
        counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
      }

      return (cats as DbCategoryRow[]).map((c) => ({
        slug: c.slug || normalizeSlug(c.name),
        name: c.name,
        title: c.title || c.name,
        description: c.description || '',
        icon: c.icon || '✨',
        subcategories: Array.isArray(c.subcategories) ? c.subcategories : [],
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
      const page = options.page ?? 1;
      const pageSize = options.pageSize ?? 24;
      const safePageSize = Math.max(1, Math.min(100, Math.floor(pageSize)));
      const safePage = Math.max(1, Math.floor(page));
      const from = (safePage - 1) * safePageSize;
      const to = from + safePageSize - 1;

      let query = supabase
        .from('projects')
        .select('*', { count: 'exact' })
        .eq('status', 'published');

      if (options.category) {
        query = query.eq('category', options.category);
      }
      if (options.featuredOnly) {
        query = query.eq('is_featured', true);
      }

      const { data, count, error } = await query
        .order('is_featured', { ascending: false })
        .order('sort', { ascending: false })
        .order('monthly_visits', { ascending: false })
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error || !data) {
        return { items: [], total: 0, page: 1, pageSize: safePageSize, totalPages: 1 };
      }

      const total = count ?? data.length;
      const meta = paginateMeta(total, safePage, safePageSize);
      return {
        items: (data as DbProjectRow[]).map(mapRow).map(toPublicProject),
        total,
        page: meta.safePage,
        pageSize: meta.safePageSize,
        totalPages: meta.totalPages,
      };
    },

    async getFeaturedProjects(limit = 8): Promise<PublicProject[]> {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('status', 'published')
        .eq('is_featured', true)
        .order('sort', { ascending: false })
        .order('monthly_visits', { ascending: false })
        .limit(limit);

      if (error || !data) return [];
      return (data as DbProjectRow[]).map(mapRow).map(toPublicProject);
    },

    async getTrendingProjects(limit = 30): Promise<PublicProject[]> {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('status', 'published')
        .order('monthly_visits', { ascending: false })
        .order('growth', { ascending: false })
        .limit(limit);

      if (error || !data) return [];
      return (data as DbProjectRow[]).map(mapRow).map(toPublicProject);
    },

    async searchPublishedProjects(options: SearchOptions): Promise<PaginatedResult<PublicProject>> {
      const pageSize = Math.max(1, Math.min(100, Math.floor(options.pageSize ?? 24)));
      const page = Math.max(1, Math.floor(options.page ?? 1));
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      const cleaned = sanitizePostgrestLike(options.query);

      let query = supabase
        .from('projects')
        .select('*', { count: 'exact' })
        .eq('status', 'published');

      if (options.category) {
        query = query.eq('category', options.category);
      }

      if (cleaned.length > 0) {
        query = query.or(
          `name.ilike.%${cleaned}%,title.ilike.%${cleaned}%,description.ilike.%${cleaned}%,tags.ilike.%${cleaned}%`
        );
      }

      const { data, count, error } = await query
        .order('is_featured', { ascending: false })
        .order('sort', { ascending: false })
        .order('monthly_visits', { ascending: false })
        .range(from, to);

      if (error || !data) {
        return { items: [], total: 0, page: 1, pageSize, totalPages: 1 };
      }

      const total = count ?? data.length;
      const meta = paginateMeta(total, page, pageSize);
      return {
        items: (data as DbProjectRow[]).map(mapRow).map(toPublicProject),
        total,
        page: meta.safePage,
        pageSize: meta.safePageSize,
        totalPages: meta.totalPages,
      };
    },

    async getPublishedProjectBySlug(slug: string): Promise<PublicProject | null> {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('slug', slug)
        .eq('status', 'published')
        .maybeSingle();

      if (error || !data) return null;
      return toPublicProject(mapRow(data as DbProjectRow));
    },

    async getRelatedProjects(project: PublicProject, limit = 6): Promise<PublicProject[]> {
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('status', 'published')
        .eq('category', project.category)
        .neq('slug', project.slug)
        .order('is_featured', { ascending: false })
        .order('sort', { ascending: false })
        .limit(limit);

      if (error || !data) return [];
      return (data as DbProjectRow[]).map(mapRow).map(toPublicProject);
    },

    async listAllPublishedForSitemap(): Promise<Array<{ slug: string; updated_at: string }>> {
      const { data, error } = await supabase
        .from('projects')
        .select('slug,updated_at')
        .eq('status', 'published')
        .order('updated_at', { ascending: false });

      if (error || !data) return [];
      return data as Array<{ slug: string; updated_at: string }>;
    },

    async listAllProjectsForAdmin(status: ProjectStatus | 'all' = 'all'): Promise<Project[]> {
      let query = supabase.from('projects').select('*');
      if (status !== 'all') {
        query = query.eq('status', status);
      }
      const { data, error } = await query
        .order('created_at', { ascending: false })
        .limit(500);

      if (error || !data) return [];
      return (data as DbProjectRow[]).map(mapRow);
    },

    async createPendingSubmission(
      payload: SubmissionPayload,
      slug: string
    ): Promise<CreateSubmissionResult> {
      const { data: slugMatch } = await supabase
        .from('projects')
        .select('slug')
        .eq('slug', slug)
        .maybeSingle();
      if (slugMatch) {
        return {
          ok: false,
          reason: 'duplicate_slug',
          existingSlug: slugMatch.slug,
          error: `A listing with slug "${slug}" already exists.`,
        };
      }

      const comparable = normalizeComparableUrl(payload.url);
      const { data: urlCandidates } = await supabase
        .from('projects')
        .select('slug,url')
        .ilike('url', `%${new URL(payload.url).hostname.replace(/^www\./, '')}%`)
        .limit(50);

      const dupUrl = (urlCandidates ?? []).find(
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
      const { data, error } = await supabase
        .from('projects')
        .insert({
          uuid: randomUUID(),
          slug,
          name: payload.name,
          title: payload.title,
          description: payload.description,
          avatar_url: payload.avatar_url,
          img_url: payload.img_url,
          icon: '🚀',
          author_name: payload.name,
          author_avatar_url: payload.avatar_url,
          tags: payload.tags.join(','),
          category: payload.category,
          url: payload.url,
          target: '_blank',
          status: 'pending',
          is_featured: false,
          sort: 0,
          plan_tier: 'free',
          submitted_email: payload.submitted_email,
          created_at: now,
          updated_at: now,
        })
        .select('*')
        .single();

      if (error || !data) {
        if (isPostgresUniqueError(error)) {
          return {
            ok: false,
            reason: 'duplicate_slug',
            existingSlug: slug,
            error: `A listing with slug "${slug}" or name "${payload.name}" already exists.`,
          };
        }
        throw error || new Error('Failed to create pending submission.');
      }

      return { ok: true, project: mapRow(data as DbProjectRow) };
    },

    async updateProjectAdmin(patch: AdminUpdatePayload): Promise<AdminUpdateResult> {
      const now = new Date().toISOString();
      const updates: Record<string, unknown> = { updated_at: now };
      if (patch.status !== undefined) {
        updates.status = patch.status;
        updates.reviewed_at = now;
        if (patch.status === 'published') updates.reject_reason = null;
      }
      if (patch.reject_reason !== undefined) updates.reject_reason = patch.reject_reason;
      if (patch.is_featured !== undefined) updates.is_featured = patch.is_featured;
      if (patch.plan_tier !== undefined) updates.plan_tier = patch.plan_tier;
      if (patch.sort !== undefined && Number.isFinite(patch.sort)) {
        updates.sort = Math.floor(patch.sort);
      }

      const numericId = /^\d+$/.test(patch.id) ? Number(patch.id) : null;
      const query = supabase.from('projects').update(updates);
      const { data, error } = await (numericId !== null
        ? query.eq('id', numericId)
        : query.eq('slug', patch.id)
      )
        .select('*')
        .maybeSingle();

      if (error || !data) {
        return {
          ok: false,
          reason: 'not_found',
          error: `Listing "${patch.id}" was not found.`,
        };
      }

      return { ok: true, project: mapRow(data as DbProjectRow) };
    },

    async getStats(): Promise<DirectoryStats> {
      const [{ count: publishedCount }, { count: featuredCount }, { count: categoryCount }] =
        await Promise.all([
          supabase.from('projects').select('id', { count: 'exact', head: true }).eq('status', 'published'),
          supabase
            .from('projects')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'published')
            .eq('is_featured', true),
          supabase.from('categories').select('id', { count: 'exact', head: true }).eq('status', 'published'),
        ]);

      return {
        publishedCount: publishedCount ?? 0,
        featuredCount: featuredCount ?? 0,
        categoryCount: categoryCount ?? 0,
      };
    },
  };
}
