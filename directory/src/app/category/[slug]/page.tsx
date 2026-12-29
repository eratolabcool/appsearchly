import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { Pagination } from '@/components/Pagination';
import { ProjectCard } from '@/components/ProjectCard';
import { SearchBar } from '@/components/SearchBar';
import { buildCanonicalUrl } from '@/lib/seo';
import { getDirectoryRepository } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const repo = await getDirectoryRepository();
  const category = await repo.getCategoryBySlug(slug);
  if (!category) {
    return { title: 'Category Not Found', robots: { index: false, follow: false } };
  }
  return {
    title: `${category.name} Tools`,
    description: category.description,
    alternates: { canonical: buildCanonicalUrl(`/category/${category.slug}`) },
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page || '1', 10) || 1);

  const repo = await getDirectoryRepository();
  const category = await repo.getCategoryBySlug(slug);
  if (!category) {
    notFound();
  }

  const listing = await repo.listPublishedProjects({
    category: category.name,
    page,
    pageSize: 24,
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-1.5 text-sm text-slate-500">
        <Link href="/" className="hover:text-indigo-600">
          Home
        </Link>
        <ChevronRight className="h-4 w-4 text-slate-300" />
        <Link href="/categories" className="hover:text-indigo-600">
          Categories
        </Link>
        <ChevronRight className="h-4 w-4 text-slate-300" />
        <span className="font-medium text-slate-900">{category.name}</span>
      </nav>

      <div className="mb-8 flex flex-col gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-50 text-2xl">
              {category.icon}
            </span>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
                {category.name}
              </h1>
              <p className="text-sm font-medium text-indigo-600">
                {listing.total} published {listing.total === 1 ? 'listing' : 'listings'}
              </p>
            </div>
          </div>
          <p className="mt-3 max-w-2xl text-base text-slate-600">{category.description}</p>
        </div>

        <SearchBar category={category.slug} placeholder={`Search in ${category.name}...`} compact />
      </div>

      {listing.items.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listing.items.map((project) => (
            <ProjectCard key={project.slug} project={project} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <p className="text-base font-semibold text-slate-700">
            No tools published in {category.name} yet.
          </p>
          <Link
            href="/submit"
            className="mt-3 inline-block text-sm font-semibold text-indigo-600 hover:underline"
          >
            Submit the first tool &rarr;
          </Link>
        </div>
      )}

      <Pagination
        page={listing.page}
        totalPages={listing.totalPages}
        buildHref={(nextPage) =>
          nextPage > 1 ? `/category/${category.slug}?page=${nextPage}` : `/category/${category.slug}`
        }
      />
    </div>
  );
}
