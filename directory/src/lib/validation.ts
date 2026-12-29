import { isValidMediaKey } from './storage/r2';
import type { PlanTier, Project, ProjectStatus, PublicProject, SubmissionPayload } from './types';

const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeSlug(input: string): string {
  const slug = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return slug;
}

export function validateSafeHttpUrl(
  raw: string | null | undefined
): { ok: true; url: string } | { ok: false; reason: string } {
  if (typeof raw !== 'string') {
    return { ok: false, reason: 'URL is required.' };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, reason: 'URL cannot be empty.' };
  }

  if (CONTROL_CHAR_RE.test(trimmed)) {
    return { ok: false, reason: 'URL contains invalid control characters.' };
  }

  // Explicitly block protocol-relative URLs (e.g. //evil.com) and backslash tricks
  if (trimmed.startsWith('//') || trimmed.includes('\\')) {
    return { ok: false, reason: 'Only absolute http:// or https:// URLs are allowed.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'URL is malformed.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: `Unsupported URL scheme "${parsed.protocol}". Only http and https are allowed.` };
  }

  if (!parsed.hostname || !parsed.hostname.includes('.') && parsed.hostname !== 'localhost') {
    return { ok: false, reason: 'URL must contain a valid hostname.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'URLs with embedded credentials are not allowed.' };
  }

  return { ok: true, url: parsed.toString() };
}

export function validateSafeImageUrl(
  raw: string | null | undefined
): { ok: true; url: string } | { ok: false; reason: string } {
  if (typeof raw !== 'string') {
    return { ok: false, reason: 'Image URL is required.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, reason: 'Image URL cannot be empty.' };
  }
  if (trimmed.startsWith('/api/media/')) {
    const key = trimmed.slice('/api/media/'.length);
    if (isValidMediaKey(key)) {
      return { ok: true, url: `/api/media/${key}` };
    }
    return { ok: false, reason: 'Uploaded media URL path is invalid.' };
  }
  return validateSafeHttpUrl(trimmed);
}

export function normalizeComparableUrl(raw: string): string {
  const checked = validateSafeHttpUrl(raw);
  if (!checked.ok) return raw.trim().toLowerCase();

  const parsed = new URL(checked.url);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const port = parsed.port && parsed.port !== '80' && parsed.port !== '443' ? `:${parsed.port}` : '';
  const path = parsed.pathname.replace(/\/+$/, '') || '';

  // Strip common tracking parameters for duplicate comparison
  const keptParams: string[] = [];
  parsed.searchParams.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (!lower.startsWith('utm_') && lower !== 'ref' && lower !== 'fbclid' && lower !== 'gclid') {
      keptParams.push(`${encodeURIComponent(lower)}=${encodeURIComponent(value)}`);
    }
  });
  keptParams.sort();
  const query = keptParams.length > 0 ? `?${keptParams.join('&')}` : '';

  return `${host}${port}${path.toLowerCase()}${query}`;
}

export function parseTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(
        raw
          .map((item) => (typeof item === 'string' ? item.trim() : ''))
          .filter((item) => item.length > 0 && item.length <= 40)
      )
    ).slice(0, 12);
  }
  if (typeof raw === 'string') {
    return Array.from(
      new Set(
        raw
          .split(',')
          .map((item) => item.trim())
          .filter((item) => item.length > 0 && item.length <= 40)
      )
    ).slice(0, 12);
  }
  return [];
}

export interface SubmissionValidationResult {
  ok: true;
  data: SubmissionPayload;
  slug: string;
}

export interface SubmissionValidationFailure {
  ok: false;
  error: string;
  isSpam?: boolean;
  fieldErrors?: Record<string, string>;
}

export function validateSubmission(
  input: unknown,
  validCategories: string[]
): SubmissionValidationResult | SubmissionValidationFailure {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Invalid request body.' };
  }

  const body = input as Record<string, unknown>;

  // Honeypot trap — silently reject bots
  const honeypot =
    (typeof body.website_confirm === 'string' ? body.website_confirm.trim() : '') ||
    (typeof body.company_fax === 'string' ? body.company_fax.trim() : '');
  if (honeypot.length > 0) {
    return { ok: false, error: 'Submission rejected.', isSpam: true };
  }

  const fieldErrors: Record<string, string> = {};

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length < 2 || name.length > 100) {
    fieldErrors.name = 'Name must be between 2 and 100 characters.';
  }

  const urlCheck = validateSafeHttpUrl(typeof body.url === 'string' ? body.url : '');
  if (!urlCheck.ok) {
    fieldErrors.url = urlCheck.reason;
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (title.length < 4 || title.length > 160) {
    fieldErrors.title = 'Title / tagline must be between 4 and 160 characters.';
  }

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length < 20 || description.length > 3000) {
    fieldErrors.description = 'Description must be between 20 and 3000 characters.';
  }

  const category = typeof body.category === 'string' ? body.category.trim() : '';
  if (!category || (validCategories.length > 0 && !validCategories.includes(category))) {
    fieldErrors.category = 'Please choose a valid category.';
  }

  const email = typeof body.submitted_email === 'string' ? body.submitted_email.trim() : '';
  if (!EMAIL_RE.test(email) || email.length > 255) {
    fieldErrors.submitted_email = 'Please enter a valid contact email address.';
  }

  let avatar_url: string | null = null;
  if (typeof body.avatar_url === 'string' && body.avatar_url.trim().length > 0) {
    const check = validateSafeImageUrl(body.avatar_url);
    if (!check.ok) {
      fieldErrors.avatar_url = `Logo URL invalid: ${check.reason}`;
    } else {
      avatar_url = check.url;
    }
  }

  let img_url: string | null = null;
  if (typeof body.img_url === 'string' && body.img_url.trim().length > 0) {
    const check = validateSafeImageUrl(body.img_url);
    if (!check.ok) {
      fieldErrors.img_url = `Screenshot URL invalid: ${check.reason}`;
    } else {
      img_url = check.url;
    }
  }

  let logo_key: string | null = null;
  if (typeof body.logo_key === 'string' && body.logo_key.trim().length > 0) {
    const trimmedKey = body.logo_key.trim();
    if (!isValidMediaKey(trimmedKey)) {
      fieldErrors.avatar_url = 'Uploaded logo key is invalid.';
    } else {
      logo_key = trimmedKey;
    }
  }

  let screenshot_key: string | null = null;
  if (typeof body.screenshot_key === 'string' && body.screenshot_key.trim().length > 0) {
    const trimmedKey = body.screenshot_key.trim();
    if (!isValidMediaKey(trimmedKey)) {
      fieldErrors.img_url = 'Uploaded screenshot key is invalid.';
    } else {
      screenshot_key = trimmedKey;
    }
  }

  const slug = normalizeSlug(name);
  if (!slug) {
    fieldErrors.name = 'Name must contain at least one letter or number.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: Object.values(fieldErrors)[0],
      fieldErrors,
    };
  }

  // Paid tiers are preview-only until payment integration is enabled.
  // Always persist user submissions on the free tier.
  return {
    ok: true,
    slug,
    data: {
      name,
      url: urlCheck.ok ? urlCheck.url : '',
      title,
      description,
      category,
      tags: parseTags(body.tags),
      submitted_email: email.toLowerCase(),
      avatar_url,
      img_url,
      logo_key,
      screenshot_key,
      plan_tier: 'free',
    },
  };
}

export function resolveOutboundTarget(project: {
  affiliate_url?: string | null;
  url?: string | null;
  plan_tier?: PlanTier | string | null;
}): { url: string; isAffiliate: boolean; isPaid: boolean; rel: string } | null {
  const isPaid = project.plan_tier === 'featured' || project.plan_tier === 'sponsored';

  if (project.affiliate_url && project.affiliate_url.trim().length > 0) {
    const affCheck = validateSafeHttpUrl(project.affiliate_url);
    if (affCheck.ok) {
      return {
        url: affCheck.url,
        isAffiliate: true,
        isPaid,
        rel: 'nofollow sponsored noopener noreferrer',
      };
    }
  }

  const urlCheck = validateSafeHttpUrl(project.url);
  if (!urlCheck.ok) {
    return null;
  }

  return {
    url: urlCheck.url,
    isAffiliate: false,
    isPaid,
    rel: isPaid ? 'nofollow sponsored noopener noreferrer' : 'noopener noreferrer',
  };
}

export function toPublicProject(project: Project): PublicProject {
  const { submitted_email: _email, reject_reason: _reason, ...rest } = project;
  void _email;
  void _reason;
  const hasAffiliate = Boolean(
    project.affiliate_url && validateSafeHttpUrl(project.affiliate_url).ok
  );
  return {
    ...rest,
    has_affiliate: hasAffiliate,
  };
}

export function isValidProjectStatus(value: unknown): value is ProjectStatus {
  return value === 'pending' || value === 'published' || value === 'rejected';
}

export function isValidPlanTier(value: unknown): value is PlanTier {
  return value === 'free' || value === 'featured' || value === 'sponsored';
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
