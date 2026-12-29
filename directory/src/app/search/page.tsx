import type { Metadata } from 'next';
import Link from 'next/link';
import { Pagination } from '@/components/Pagination';
import { ProjectCard } from '@/components/ProjectCard';
import { SearchBar } from '@/components/SearchBar';
import { buildCanonicalUrl } from '@/lib/seo';
import { getDirectoryRepository } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Search Directory',
  description: 'Search curated AI apps, tools, and categories on AppSearchly.',
  alternates: { canonical: buildCanonicalUrl('/search') },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; page?: string }>;
}) {
  const params = await searchParams;
  const query = params.q?.trim() ?? '';
  const category = params.category?.trim() || undefined;
  const page = Math.max(1, Number.parseInt(params.page || '1', 10) || 1);

  const repo = await getDirectoryRepository();
  const [categories, results] = await Promise.all([
    repo.listCategories(),
    repo.searchPublishedProjects({
      query,
      category,
      page,
      pageSize: 24,
    }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Search AppSearchly
        </h1>
        <p className="mt-2 text-base text-slate-600">
          Find apps, workflows, and developer tools by name, description, or tag.
        </p>
        <div className="mt-6">
          <SearchBar defaultValue={query} category={category} />
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Link
          href={query ? `/search?q=${encodeURIComponent(query)}` : '/search'}
          className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
            !category
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300'
          }`}
        >
          All Categories
        </Link>
        {categories.map((cat) => {
          const sp = new URLSearchParams();
          if (query) sp.set('q', query);
          sp.set('category', cat.slug);
          const isActive = category === cat.slug || category?.toLowerCase() === cat.name.toLowerCase();
          return (
            <Link
              key={cat.slug}
              href={`/search?${sp.toString()}`}
              className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300'
              }`}
            >
              {cat.icon} {cat.name}
            </Link>
          );
        })}
      </div>

      <div className="mt-10">
        <p className="mb-5 text-sm text-slate-500">
          {query ? (
            <>
              Found <span className="font-semibold text-slate-900">{results.total}</span> matching{' '}
              {results.total === 1 ? 'listing' : 'listings'} for{' '}
              <span className="font-semibold text-slate-900">&ldquo;{query}&rdquo;</span>
            </>
          ) : (
            <>
              Showing <span className="font-semibold text-slate-900">{results.total}</span>{' '}
              published listings
            </>
          )}
        </p>

        {results.items.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {results.items.map((project) => (
              <ProjectCard key={project.slug} project={project} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <p className="text-lg font-semibold text-slate-900">
              {query ? 'No matching tools found.' : 'No tools published yet.'}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
              {query
                ? 'Try a broader keyword, browse categories, or submit the tool you were looking for.'
                : 'Be among the first products indexed on AppSearchly by submitting your tool for review.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/submit"
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
              >
                Submit Your Tool
              </Link>
              <Link
                href="/categories"
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:border-indigo-300 transition-colors"
              >
                Browse Categories
              </Link>
            </div>
          </div>
        )}

        <Pagination
          page={results.page}
          totalPages={results.totalPages}
          buildHref={(nextPage) => {
            const sp = new URLSearchParams();
            if (query) sp.set('q', query);
            if (category) sp.set('category', category);
            if (nextPage > 1) sp.set('page', String(nextPage));
            return `/search?${sp.toString()}`;
          }}
        />
      </div>
    </div>
  );
}
