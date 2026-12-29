import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, TrendingUp } from 'lucide-react';
import { ProjectCard } from '@/components/ProjectCard';
import { buildCanonicalUrl } from '@/lib/seo';
import { getDirectoryRepository } from '@/lib/storage';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Trending Tools',
  description: 'Top AI apps and software ranked by monthly visits and growth momentum.',
  alternates: { canonical: buildCanonicalUrl('/trending') },
};

export default async function TrendingPage() {
  const repo = await getDirectoryRepository();
  const trending = await repo.getTrendingProjects(30);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-10 max-w-2xl">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
          <TrendingUp className="h-3.5 w-3.5" />
          <span>Momentum Ranking</span>
        </div>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Trending Apps &amp; Tools
        </h1>
        <p className="mt-3 text-base text-slate-600">
          Top 30 published tools ranked by estimated monthly traffic, growth velocity, and ratings.
        </p>
      </div>

      {trending.length > 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {trending.map((project, index) => (
            <ProjectCard key={project.slug} project={project} rank={index + 1} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <TrendingUp className="h-6 w-6" />
          </div>
          <p className="mt-4 text-lg font-semibold text-slate-900">No trending tools yet.</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
            Rankings populate once published tools join the directory. Submit yours to claim an
            early spot.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/submit"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
            >
              <span>Submit Your Tool</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/categories"
              className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:border-indigo-300 transition-colors"
            >
              Browse Categories
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
