import Link from 'next/link';
import { ArrowUpRight, Sparkles, Star } from 'lucide-react';
import type { PublicProject } from '@/lib/types';
import { formatCompactNumber } from '@/lib/seo';
import { normalizeSlug } from '@/lib/validation';

export function ProjectCard({
  project,
  rank,
}: {
  project: PublicProject;
  rank?: number;
}) {
  const categorySlug = normalizeSlug(project.category);

  return (
    <article className="group relative flex h-full flex-col rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md">
      <div className="flex items-start gap-3.5">
        <Link
          href={`/tools/${project.slug}`}
          className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-slate-50 text-2xl"
          aria-label={project.name}
        >
          {project.avatar_url ? (
            <img
              src={project.avatar_url}
              alt={`${project.name} icon`}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <span aria-hidden="true">{project.icon || '✨'}</span>
          )}
        </Link>

        <div className="min-w-0 flex-1">
          <Link
            href={`/tools/${project.slug}`}
            className="block truncate text-base font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors"
            title={project.name}
          >
            {rank ? <span className="mr-1.5 text-slate-400">#{rank}</span> : null}
            {project.name}
          </Link>

          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Link
              href={`/category/${categorySlug}`}
              className="inline-block truncate text-xs font-medium text-slate-500 hover:text-indigo-600 transition-colors"
            >
              {project.category}
            </Link>

            {project.plan_tier === 'sponsored' ? (
              <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                Sponsored
              </span>
            ) : project.plan_tier === 'featured' || project.is_featured ? (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                <Sparkles className="h-2.5 w-2.5" />
                Featured
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <Link href={`/tools/${project.slug}`} className="mt-3.5 block flex-1">
        <p className="line-clamp-3 text-sm leading-relaxed text-slate-600">
          {project.description}
        </p>
      </Link>

      {project.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {project.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
        <div className="flex items-center gap-3">
          {project.rating !== null && project.rating > 0 ? (
            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {project.rating.toFixed(1)}
            </span>
          ) : null}
          {project.monthly_visits > 0 ? (
            <span>{formatCompactNumber(project.monthly_visits)} visits/mo</span>
          ) : (
            <span className="capitalize">{project.pricing_model || 'Web'}</span>
          )}
        </div>

        <Link
          href={`/tools/${project.slug}`}
          className="inline-flex items-center gap-0.5 font-medium text-indigo-600 hover:text-indigo-700"
        >
          <span>Details</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </article>
  );
}
