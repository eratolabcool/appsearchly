import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, ChevronRight, Plug, Puzzle } from 'lucide-react';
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

      {category.slug === 'mcp-servers' ? (
        <section className="mb-8 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-6 sm:p-7">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
              <Plug className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold text-slate-900">About MCP Servers</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                The Model Context Protocol (MCP) is an open standard that lets AI assistants and
                coding agents connect safely to external tools, databases, APIs, and local
                filesystems. Every server listed here is reviewed for clear documentation, active
                maintenance, and direct source links.
              </p>
              <div className="mt-4 grid gap-4 border-t border-indigo-100/80 pt-4 text-xs text-slate-600 sm:grid-cols-2">
                <div>
                  <p className="font-semibold text-slate-800">How do I pick a server?</p>
                  <p className="mt-1 leading-relaxed">
                    Open a listing to inspect its repository link, tags, and supported workflow
                    before adding it to your MCP client configuration.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-800">Built an open-source MCP server?</p>
                  <p className="mt-1 leading-relaxed">
                    Share it via our submission queue and select the{' '}
                    <span className="font-semibold text-slate-800">MCP Servers</span> category.{' '}
                    <Link
                      href="/submit"
                      className="font-semibold text-indigo-600 hover:underline"
                    >
                      Submit a server &rarr;
                    </Link>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {category.slug === 'agent-skills' ? (
        <section className="mb-8 rounded-2xl border border-slate-200 bg-slate-50/80 p-6 sm:p-7">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200">
              <Puzzle className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold text-slate-900">Curated Agent Skills</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Agent Skills are reusable instruction packs, workflow playbooks, and focused tool
                guides that help AI coding and research agents deliver consistent results. We add
                entries gradually to keep this collection high-signal and practical.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {listing.items.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listing.items.map((project) => (
            <ProjectCard key={project.slug} project={project} />
          ))}
        </div>
      ) : category.slug === 'agent-skills' ? (
        <div className="rounded-2xl border border-dashed border-indigo-200 bg-white px-6 py-16 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Puzzle className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-slate-900">
            Building our curated Agent Skills shelf
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
            We are adding verified, high-quality skills one by one rather than bulk-importing
            untested lists. Have a standout skill or workflow pack to recommend?
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/submit"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
            >
              <span>Submit a Skill</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/category/mcp-servers"
              className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:border-indigo-300 transition-colors"
            >
              Browse MCP Servers
            </Link>
          </div>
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
