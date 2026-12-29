import type {
  AdminUpdatePayload,
  Category,
  DirectoryStats,
  PaginatedResult,
  Project,
  ProjectStatus,
  PublicProject,
  SubmissionPayload,
} from '../types';

export interface ListPublishedOptions {
  category?: string;
  featuredOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export interface SearchOptions {
  query: string;
  category?: string;
  page?: number;
  pageSize?: number;
}

export type CreateSubmissionResult =
  | { ok: true; project: Project }
  | { ok: false; reason: 'duplicate_slug' | 'duplicate_url'; existingSlug: string; error: string };

export type AdminUpdateResult =
  | { ok: true; project: Project }
  | { ok: false; reason: 'not_found'; error: string };

export interface DirectoryRepository {
  readonly mode: 'd1' | 'local-seed' | 'supabase';
  listCategories(): Promise<Category[]>;
  getCategoryBySlug(slug: string): Promise<Category | null>;
  listPublishedProjects(options?: ListPublishedOptions): Promise<PaginatedResult<PublicProject>>;
  getFeaturedProjects(limit?: number): Promise<PublicProject[]>;
  getTrendingProjects(limit?: number): Promise<PublicProject[]>;
  searchPublishedProjects(options: SearchOptions): Promise<PaginatedResult<PublicProject>>;
  getPublishedProjectBySlug(slug: string): Promise<PublicProject | null>;
  getRelatedProjects(project: PublicProject, limit?: number): Promise<PublicProject[]>;
  listAllPublishedForSitemap(): Promise<Array<{ slug: string; updated_at: string }>>;
  listAllProjectsForAdmin(status?: ProjectStatus | 'all'): Promise<Project[]>;
  createPendingSubmission(payload: SubmissionPayload, slug: string): Promise<CreateSubmissionResult>;
  updateProjectAdmin(patch: AdminUpdatePayload): Promise<AdminUpdateResult>;
  getStats(): Promise<DirectoryStats>;
}
