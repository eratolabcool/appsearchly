export type ProjectStatus = 'pending' | 'published' | 'rejected';

export type PlanTier = 'free' | 'featured' | 'sponsored';

export interface Project {
  id: string;
  uuid: string;
  slug: string;
  name: string;
  title: string;
  description: string;
  content: string | null;
  summary: string | null;
  avatar_url: string | null;
  img_url: string | null;
  logo_key?: string | null;
  screenshot_key?: string | null;
  icon: string | null;
  author_name: string | null;
  author_avatar_url: string | null;
  tags: string[];
  category: string;
  subcategory: string | null;
  url: string;
  affiliate_url: string | null;
  target: string;
  status: ProjectStatus;
  is_featured: boolean;
  sort: number;
  plan_tier: PlanTier;
  paid_until: string | null;
  submitted_email: string | null;
  reject_reason: string | null;
  reviewed_at: string | null;
  pricing_model: string | null;
  rating: number | null;
  review_count: number;
  monthly_visits: number;
  growth: number;
  created_at: string;
  updated_at: string;
}

export interface Category {
  slug: string;
  name: string;
  title: string;
  description: string;
  icon: string;
  subcategories: string[];
  sort: number;
  project_count: number;
}

export interface PublicProject extends Omit<Project, 'submitted_email' | 'reject_reason'> {
  has_affiliate: boolean;
}

export interface SubmissionPayload {
  name: string;
  url: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  submitted_email: string;
  avatar_url: string | null;
  img_url: string | null;
  logo_key?: string | null;
  screenshot_key?: string | null;
  plan_tier: 'free';
}

export interface AdminUpdatePayload {
  id: string;
  status?: ProjectStatus;
  reject_reason?: string | null;
  is_featured?: boolean;
  plan_tier?: PlanTier;
  sort?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface DirectoryStats {
  publishedCount: number;
  categoryCount: number;
  featuredCount: number;
}
