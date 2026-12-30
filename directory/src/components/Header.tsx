import Link from 'next/link';
import {
  Compass,
  FolderTree,
  TrendingUp,
  Radar,
  PlusCircle,
  ShieldCheck,
  Plug,
  Puzzle,
} from 'lucide-react';

const NAV_LINKS = [
  { href: '/', label: 'Discover', icon: Compass },
  { href: '/category/mcp-servers', label: 'MCP', icon: Plug },
  { href: '/category/agent-skills', label: 'Skills', icon: Puzzle },
  { href: '/categories', label: 'Categories', icon: FolderTree },
  { href: '/trending', label: 'Trending', icon: TrendingUp },
  { href: '/radar', label: 'Radar', icon: Radar },
];

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5 group">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-blue-500 text-sm font-bold text-white shadow-sm">
              A
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900 group-hover:text-indigo-600 transition-colors">
              AppSearchly
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary">
            {NAV_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors xl:px-3"
                >
                  <Icon className="h-4 w-4 text-slate-400" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            href="/admin"
            className="hidden sm:inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900 transition-colors"
          >
            <ShieldCheck className="h-4 w-4 text-slate-400" />
            <span>Admin</span>
          </Link>
          <Link
            href="/submit"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Submit Tool</span>
          </Link>
        </div>
      </div>

      {/* Compact mobile & tablet nav bar */}
      <nav
        className="flex lg:hidden items-center gap-1.5 overflow-x-auto border-t border-slate-100 px-4 py-2"
        aria-label="Mobile navigation"
      >
        {NAV_LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium text-slate-600 bg-slate-100/80 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
          >
            {item.label}
          </Link>
        ))}
        <Link
          href="/admin"
          className="shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium text-slate-600 bg-slate-100/80 hover:bg-indigo-50 hover:text-indigo-700 transition-colors sm:hidden"
        >
          Admin
        </Link>
      </nav>
    </header>
  );
}
