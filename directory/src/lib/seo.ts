import { getSiteUrl } from './config';
import type { PublicProject } from './types';
import { escapeXml, normalizeSlug } from './validation';

export function buildCanonicalUrl(pathname: string): string {
  const base = getSiteUrl();
  const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${base}${normalized}`;
}

export function buildSoftwareApplicationJsonLd(project: PublicProject) {
  const canonical = buildCanonicalUrl(`/tools/${project.slug}`);
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: project.name,
    headline: project.title,
    description: project.description,
    url: canonical,
    applicationCategory: project.category,
    operatingSystem: 'Web',
    offers: {
      '@type': 'Offer',
      price: project.pricing_model === 'paid' ? undefined : '0',
      priceCurrency: 'USD',
    },
  };

  if (project.rating !== null && project.review_count > 0) {
    data.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: project.rating,
      ratingCount: project.review_count,
    };
  }

  if (project.img_url || project.avatar_url) {
    const rawImg = project.img_url || project.avatar_url;
    data.image = rawImg && rawImg.startsWith('/') ? buildCanonicalUrl(rawImg) : rawImg;
  }

  return data;
}

export function buildBreadcrumbJsonLd(project: PublicProject) {
  const categorySlug = normalizeSlug(project.category);
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: buildCanonicalUrl('/'),
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: project.category,
        item: buildCanonicalUrl(`/category/${categorySlug}`),
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: project.name,
        item: buildCanonicalUrl(`/tools/${project.slug}`),
      },
    ],
  };
}

export function buildSitemapXml(
  categories: Array<{ slug: string }>,
  tools: Array<{ slug: string; updated_at: string }>
): string {
  const staticPaths = ['/', '/categories', '/trending', '/radar', '/submit'];
  const urls: string[] = [];

  for (const path of staticPaths) {
    urls.push(
      `  <url>\n    <loc>${escapeXml(buildCanonicalUrl(path))}</loc>\n    <changefreq>${path === '/' ? 'daily' : 'weekly'}</changefreq>\n    <priority>${path === '/' ? '1.0' : '0.8'}</priority>\n  </url>`
    );
  }

  for (const cat of categories) {
    urls.push(
      `  <url>\n    <loc>${escapeXml(buildCanonicalUrl(`/category/${cat.slug}`))}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>`
    );
  }

  for (const tool of tools) {
    const lastmod = tool.updated_at ? tool.updated_at.slice(0, 10) : '';
    const lastmodTag = lastmod ? `\n    <lastmod>${escapeXml(lastmod)}</lastmod>` : '';
    urls.push(
      `  <url>\n    <loc>${escapeXml(buildCanonicalUrl(`/tools/${tool.slug}`))}</loc>${lastmodTag}\n    <changefreq>weekly</changefreq>\n    <priority>0.6</priority>\n  </url>`
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '—';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(value));
}
