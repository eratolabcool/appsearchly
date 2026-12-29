import type { Metadata } from 'next';
import { TrendingUp } from 'lucide-react';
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
  const repo = getDirectoryRepository();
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

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {trending.map((project, index) => (
          <ProjectCard key={project.slug} project={project} rank={index + 1} />
        ))}
      </div>
    </div>
  );
}
