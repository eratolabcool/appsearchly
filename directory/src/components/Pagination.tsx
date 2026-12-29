import Link from 'next/link';

export function Pagination({
  page,
  totalPages,
  buildHref,
}: {
  page: number;
  totalPages: number;
  buildHref: (page: number) => string;
}) {
  if (totalPages <= 1) return null;

  const pages: number[] = [];
  for (let i = 1; i <= totalPages; i += 1) {
    if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) {
      pages.push(i);
    }
  }

  return (
    <nav
      className="mt-10 flex items-center justify-center gap-2"
      aria-label="Pagination"
    >
      {page > 1 ? (
        <Link
          href={buildHref(page - 1)}
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
        >
          Previous
        </Link>
      ) : (
        <span className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-300">
          Previous
        </span>
      )}

      {pages.map((p, idx) => {
        const prev = pages[idx - 1];
        const showEllipsis = prev !== undefined && p - prev > 1;
        return (
          <span key={p} className="inline-flex items-center gap-2">
            {showEllipsis ? <span className="px-1 text-slate-400">...</span> : null}
            <Link
              href={buildHref(p)}
              aria-current={p === page ? 'page' : undefined}
              className={`min-w-[2.25rem] rounded-lg px-3 py-2 text-center text-sm font-medium transition-colors ${
                p === page
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-600'
              }`}
            >
              {p}
            </Link>
          </span>
        );
      })}

      {page < totalPages ? (
        <Link
          href={buildHref(page + 1)}
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600"
        >
          Next
        </Link>
      ) : (
        <span className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-300">
          Next
        </span>
      )}
    </nav>
  );
}
