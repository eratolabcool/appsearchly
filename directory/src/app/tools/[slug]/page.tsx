import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  Folder,
  Sparkles,
  Star,
  Tag,
  TrendingUp,
} from 'lucide-react';
import { ProjectCard } from '@/components/ProjectCard';
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildSoftwareApplicationJsonLd,
  formatCompactNumber,
} from '@/lib/seo';
import { getDirectoryRepository } from '@/lib/storage';
import { normalizeSlug, resolveOutboundTarget, safeJsonLd } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const repo = await getDirectoryRepository();
  const project = await repo.getPublishedProjectBySlug(slug);

  if (!project) {
    return {
      title: 'Tool Not Found',
      robots: { index: false, follow: false },
    };
  }

  const canonical = buildCanonicalUrl(`/tools/${project.slug}`);
  return {
    title: `${project.name} — ${project.category}`,
    description: project.description.slice(0, 160),
    alternates: {
      canonical,
    },
    openGraph: {
      title: `${project.name} | AppSearchly`,
      description: project.description.slice(0, 160),
      url: canonical,
      type: 'website',
    },
  };
}

export default async function ToolDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const repo = await getDirectoryRepository();
  const project = await repo.getPublishedProjectBySlug(slug);

  if (!project) {
    notFound();
  }

  const related = await repo.getRelatedProjects(project, 6);
  const categorySlug = normalizeSlug(project.category);
  const outbound = resolveOutboundTarget(project);
  const isSponsoredOrAffiliate =
    project.plan_tier === 'featured' ||
    project.plan_tier === 'sponsored' ||
    project.has_affiliate;
  const outboundRel = isSponsoredOrAffiliate
    ? 'nofollow sponsored noopener noreferrer'
    : 'noopener noreferrer';

  const softwareJsonLd = buildSoftwareApplicationJsonLd(project);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(project);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Structured data for SEO (safely escaped) */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(softwareJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />

      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-slate-500">
        <Link href="/" className="hover:text-indigo-600 transition-colors">
          Home
        </Link>
        <ChevronRight className="h-4 w-4 text-slate-300" />
        <Link href={`/category/${categorySlug}`} className="hover:text-indigo-600 transition-colors">
          {project.category}
        </Link>
        <ChevronRight className="h-4 w-4 text-slate-300" />
        <span className="font-medium text-slate-900">{project.name}</span>
      </nav>

      {/* Main Content Card */}
      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-100 bg-slate-50 text-4xl shadow-sm">
                {project.avatar_url ? (
                  <img
                    src={project.avatar_url}
                    alt={`${project.name} logo`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span aria-hidden="true">{project.icon || '✨'}</span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
                    {project.name}
                  </h1>
                  {project.plan_tier === 'sponsored' ? (
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                      Sponsored
                    </span>
                  ) : project.plan_tier === 'featured' || project.is_featured ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                      <Sparkles className="h-3 w-3" />
                      Featured
                    </span>
                  ) : null}
                </div>

                <p className="mt-2 text-base font-medium text-slate-600">{project.title}</p>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {outbound ? (
                    <a
                      href={`/go/${project.slug}`}
                      target="_blank"
                      rel={outboundRel}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
                    >
                      <span>Visit {project.name}</span>
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  ) : null}

                  <Link
                    href={`/category/${categorySlug}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition-colors"
                  >
                    <Folder className="h-4 w-4 text-slate-400" />
                    <span>{project.category}</span>
                  </Link>
                </div>
              </div>
            </div>

            {project.img_url ? (
              <div className="mt-8 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <img
                  src={project.img_url}
                  alt={`${project.name} preview`}
                  className="max-h-[420px] w-full object-cover"
                />
              </div>
            ) : null}

            <div className="mt-8 border-t border-slate-100 pt-6">
              <h2 className="text-lg font-bold text-slate-900">Overview</h2>
              <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-slate-700">
                {project.description}
              </p>
              {project.content ? (
                <p className="mt-4 whitespace-pre-line text-base leading-relaxed text-slate-700">
                  {project.content}
                </p>
              ) : null}
            </div>

            {project.tags.length > 0 ? (
              <div className="mt-8 border-t border-slate-100 pt-6">
                <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-500">
                  <Tag className="h-4 w-4" />
                  <span>Tags</span>
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {project.tags.map((tag) => (
                    <Link
                      key={tag}
                      href={`/search?q=${encodeURIComponent(tag)}`}
                      className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
                    >
                      {tag}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Metadata Sidebar */}
        <aside className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
              Listing Details
            </h2>
            <dl className="mt-4 space-y-3.5 text-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <dt className="text-slate-500">Category</dt>
                <dd className="font-medium text-slate-900">
                  <Link href={`/category/${categorySlug}`} className="hover:text-indigo-600">
                    {project.category}
                  </Link>
                </dd>
              </div>
              {project.subcategory ? (
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <dt className="text-slate-500">Subcategory</dt>
                  <dd className="font-medium text-slate-900">{project.subcategory}</dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <dt className="text-slate-500">Pricing</dt>
                <dd className="font-medium capitalize text-slate-900">
                  {project.pricing_model || 'Freemium'}
                </dd>
              </div>
              {project.rating !== null && project.rating > 0 ? (
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <dt className="text-slate-500">Rating</dt>
                  <dd className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                    {project.rating.toFixed(1)}
                    {project.review_count > 0 ? (
                      <span className="text-xs font-normal text-slate-400">
                        ({formatCompactNumber(project.review_count)})
                      </span>
                    ) : null}
                  </dd>
                </div>
              ) : null}
              {project.monthly_visits > 0 ? (
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <dt className="text-slate-500">Monthly Visits</dt>
                  <dd className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    <TrendingUp className="h-4 w-4 text-emerald-500" />
                    {formatCompactNumber(project.monthly_visits)}
                  </dd>
                </div>
              ) : null}
              {project.author_name ? (
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <dt className="text-slate-500">Maker</dt>
                  <dd className="max-w-[170px] truncate font-medium text-slate-900">
                    {project.author_name}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Updated</dt>
                <dd className="font-medium text-slate-900">{project.updated_at.slice(0, 10)}</dd>
              </div>
            </dl>

            {outbound ? (
              <a
                href={`/go/${project.slug}`}
                target="_blank"
                rel={outboundRel}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
              >
                <span>Open Official Site</span>
                <ExternalLink className="h-4 w-4" />
              </a>
            ) : null}
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-indigo-600 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to all tools</span>
          </Link>
        </aside>
      </div>

      {/* Related Tools */}
      {related.length > 0 ? (
        <section className="mt-14">
          <div className="mb-6 flex items-end justify-between">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Related in {project.category}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Explore similar tools curated in this category.
              </p>
            </div>
            <Link
              href={`/category/${categorySlug}`}
              className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
            >
              View all &rarr;
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <ProjectCard key={item.slug} project={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
