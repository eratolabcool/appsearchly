import Link from 'next/link';
import type { Category } from '@/lib/types';

export function CategoryPills({
  categories,
  activeSlug,
  baseHref = '/',
}: {
  categories: Category[];
  activeSlug?: string;
  baseHref?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Link
        href={baseHref}
        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
          !activeSlug
            ? 'bg-slate-900 text-white shadow-sm'
            : 'border border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700'
        }`}
      >
        <span>All Categories</span>
      </Link>

      {categories.map((cat) => {
        const isActive = activeSlug === cat.slug;
        const href =
          baseHref === '/'
            ? `/?category=${encodeURIComponent(cat.slug)}#directory`
            : `/category/${cat.slug}`;
        return (
          <Link
            key={cat.slug}
            href={href}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700'
            }`}
          >
            <span aria-hidden="true">{cat.icon}</span>
            <span>{cat.name}</span>
            <span
              className={`ml-0.5 rounded-full px-1.5 py-0.2 text-[11px] ${
                isActive ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {cat.project_count}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
