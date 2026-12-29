import Link from 'next/link';
import { Sparkles, ArrowRight } from 'lucide-react';
import { CategoryPills } from '@/components/CategoryPills';
import { Pagination } from '@/components/Pagination';
import { ProjectCard } from '@/components/ProjectCard';
import { SearchBar } from '@/components/SearchBar';
import { getDirectoryRepository } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; page?: string }>;
}) {
  const params = await searchParams;
  const activeCategorySlug = params.category?.trim() || undefined;
  const page = Math.max(1, Number.parseInt(params.page || '1', 10) || 1);

  const repo = await getDirectoryRepository();
  const [stats, categories, featured, listing] = await Promise.all([
    repo.getStats(),
    repo.listCategories(),
    repo.getFeaturedProjects(8),
    repo.listPublishedProjects({
      category: activeCategorySlug,
      page,
      pageSize: 24,
    }),
  ]);

  const activeCategory = activeCategorySlug
    ? categories.find((c) => c.slug === activeCategorySlug)
    : undefined;

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-white bg-grid-subtle">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1 text-xs font-semibold text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Apps · Tools · Games Directory</span>
            </div>

            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
              Discover the best
              <span className="mt-1 block bg-gradient-to-r from-indigo-600 to-blue-500 bg-clip-text text-transparent">
                AI apps &amp; tools
              </span>
            </h1>

            <p className="mt-4 text-lg leading-relaxed text-slate-600">
              {stats.publishedCount > 0 ? (
                <>
                  Explore{' '}
                  <span className="font-bold text-slate-900">{stats.publishedCount}</span> curated
                  products across{' '}
                  <span className="font-bold text-slate-900">{stats.categoryCount}</span> categories
                  — vetted for quality, usefulness, and discovery.
                </>
              ) : (
                <>
                  A fresh curated directory across{' '}
                  <span className="font-bold text-slate-900">{stats.categoryCount}</span> categories
                  — now open for founding tool submissions.
                </>
              )}
            </p>

            <div className="mt-8">
              <SearchBar />
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
              <Link
                href="/categories"
                className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-indigo-600 transition-colors"
              >
                Browse categories <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <span className="text-slate-300">·</span>
              <Link
                href="/trending"
                className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-indigo-600 transition-colors"
              >
                See trending <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <span className="text-slate-300">·</span>
              <Link
                href="/submit"
                className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-700 transition-colors"
              >
                Submit your tool <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Strip */}
      {!activeCategorySlug && page === 1 && featured.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">Featured Picks</h2>
              <p className="mt-1 text-sm text-slate-500">
                Top-traffic and editorially highlighted tools across AppSearchly.
              </p>
            </div>
            <Link
              href="/trending"
              className="hidden sm:inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-700"
            >
              View trending <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((project) => (
              <ProjectCard key={project.slug} project={project} />
            ))}
          </div>
        </section>
      )}

      {/* Category Filter Pills & Directory Grid */}
      <section
        id="directory"
        className="mx-auto max-w-7xl scroll-mt-20 px-4 pt-14 sm:px-6 lg:px-8"
      >
        <div className="mb-6 text-center">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {activeCategory ? `${activeCategory.icon} ${activeCategory.name}` : 'All Tools & Apps'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {activeCategory
              ? activeCategory.description
              : `Showing ${listing.items.length} of ${listing.total} published listings.`}
          </p>
        </div>

        <div className="mb-8">
          <CategoryPills categories={categories} activeSlug={activeCategorySlug} />
        </div>

        {listing.items.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {listing.items.map((project) => (
              <ProjectCard key={project.slug} project={project} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
              <Sparkles className="h-6 w-6" />
            </div>
            <p className="mt-4 text-lg font-semibold text-slate-900">
              {activeCategory
                ? `No published listings in ${activeCategory.name} yet.`
                : 'No tools published yet — be the first!'}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
              {activeCategory
                ? 'Know a great product that fits this category? Submit it for editorial review.'
                : 'AppSearchly starts clean with curated categories. Submit your AI app, tool, or game to appear on the homepage once reviewed.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/submit"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
              >
                <span>Submit Your Tool</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              {activeCategory ? (
                <Link
                  href="/"
                  className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:border-indigo-300 transition-colors"
                >
                  View all categories
                </Link>
              ) : null}
            </div>
          </div>
        )}

        <Pagination
          page={listing.page}
          totalPages={listing.totalPages}
          buildHref={(nextPage) => {
            const sp = new URLSearchParams();
            if (activeCategorySlug) sp.set('category', activeCategorySlug);
            if (nextPage > 1) sp.set('page', String(nextPage));
            const qs = sp.toString();
            return qs ? `/?${qs}#directory` : '/#directory';
          }}
        />
      </section>
    </div>
  );
}
