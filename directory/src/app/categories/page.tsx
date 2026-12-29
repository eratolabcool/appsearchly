import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { buildCanonicalUrl } from '@/lib/seo';
import { getDirectoryRepository } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Categories',
  description: 'Browse AI apps, creative software, and developer tools organized by category.',
  alternates: { canonical: buildCanonicalUrl('/categories') },
};

export default async function CategoriesPage() {
  const repo = getDirectoryRepository();
  const categories = await repo.listCategories();

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-10 max-w-2xl">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Browse by Category
        </h1>
        <p className="mt-3 text-base text-slate-600">
          Explore every category across AppSearchly, from productivity assistants and creative
          studios to coding agents.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map((cat) => (
          <Link
            key={cat.slug}
            href={`/category/${cat.slug}`}
            className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-50 text-2xl">
                {cat.icon}
              </span>
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {cat.project_count} tools
              </span>
            </div>

            <h2 className="mt-4 text-lg font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
              {cat.name}
            </h2>
            <p className="mt-1.5 flex-1 text-sm leading-relaxed text-slate-500">
              {cat.description}
            </p>

            {cat.subcategories.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {cat.subcategories.slice(0, 3).map((sub) => (
                  <span
                    key={sub}
                    className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                  >
                    {sub}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
              <span>Explore category</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
