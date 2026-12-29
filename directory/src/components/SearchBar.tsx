import { Search } from 'lucide-react';

export function SearchBar({
  defaultValue = '',
  placeholder = 'Search AI apps, developer tools, creative software, tags...',
  category,
  compact = false,
}: {
  defaultValue?: string;
  placeholder?: string;
  category?: string;
  compact?: boolean;
}) {
  return (
    <form
      action="/search"
      method="GET"
      className={`relative flex w-full items-center ${compact ? 'max-w-xl' : 'mx-auto max-w-2xl'}`}
      role="search"
    >
      <Search className="pointer-events-none absolute left-4 h-5 w-5 text-slate-400" />
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder={placeholder}
        aria-label="Search tools"
        className={`w-full rounded-2xl border border-slate-200 bg-white pl-12 pr-28 text-slate-900 shadow-sm outline-none transition-all placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 ${
          compact ? 'py-2.5 text-sm' : 'py-4 text-base'
        }`}
      />
      {category ? <input type="hidden" name="category" value={category} /> : null}
      <button
        type="submit"
        className={`absolute right-2 rounded-xl bg-indigo-600 font-semibold text-white transition-colors hover:bg-indigo-700 ${
          compact ? 'px-3.5 py-1.5 text-xs' : 'px-5 py-2.5 text-sm'
        }`}
      >
        Search
      </button>
    </form>
  );
}
